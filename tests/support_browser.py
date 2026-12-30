"""Exercise edge support, thread settling, two alternating loops and exports."""
import csv, json, math
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path('out/results54')
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True,
        args=['--disable-dev-shm-usage','--enable-unsafe-swiftshader'])
    page=browser.new_page(viewport={'width':1280,'height':960})
    page.set_default_timeout(75000)
    errors=[]
    page.on('pageerror',lambda err:errors.append(str(err)))
    page.route('**/*',lambda route:route.fulfill(path=out/'dashboard.html',content_type='text/html')
               if route.request.url=='https://omega.test/' else route.abort())
    page.goto('https://omega.test/')
    page.click('#closure')
    page.locator('iframe').wait_for()
    f=page.frames[1]
    f.click('#support')
    rect=f.locator('canvas').bounding_box()
    def move(x,y):
        page.mouse.move(rect['x']+(x+48)/96*rect['width'],rect['y']+(30-y)/60*rect['height'])
    def click(x,y):
        move(x,y)
        page.mouse.down()
        page.mouse.up()
    def press(key,n=1):
        for _ in range(n):page.keyboard.press(key)
    assert '7.20 mm' in f.inner_text('#edgeGap')
    click(-18,6)
    assert 'F to grip' in f.inner_text('#guide')
    for x in (-18,-6,6,18):
        press('f')
        press('s',4)
        if x==-18:
            press('s',2)
            click(x,3)
            assert 'Ease' in f.inner_text('#guide')
            press('w',2)
        assert '2.0 mm' in f.inner_text('#edgeGap'),f.inner_text('#edgeGap')
        assert f.inner_text('#leftPct')=='64%'
        click(x,4)
        assert 'lower' in f.inner_text('#guide'),f.inner_text('#guide')
        if x==6:page.screenshot(path=out/'support.png')
        click(x,-6)
        print('Pair',x,f.inner_text('#edgeGap'),errors)
    for sign in (1,-1):
        move(10,0)
        page.mouse.down()
        for i in range(1,15):
            move(10*math.cos(i*sign*math.pi/7),10*math.sin(i*sign*math.pi/7))
        assert 'Tighten' in f.inner_text('#task'),f.inner_text('#task')
        move(19,0)
        page.mouse.up()
    assert f.inner_text('#phase')=='COMPLETE'
    page.screenshot(path=out/'supported-finish.png')
    page.click('#finish')
    with page.expect_download() as d:page.click('#download')
    path=out/'support.json'
    d.value.save_as(path)
    a=json.loads(path.read_text())['anatomy']
    assert a['completed'] and a['passes']==8 and a['loops']==2
    assert a['supportedPairs']==[2]*4 and a['supportErrors']==2
    assert a['meanGapMM']<7.2 and a['leftPeakIndex']>=.95 and a['rightPeakIndex']>0
    assert a['handLoads'] and not errors,errors
    page.click('#close')
    page.click('#instructor')
    with page.expect_download() as d:page.click('#courseCSV')
    d.value.save_as(out/'support.csv')
    with (out/'support.csv').open() as stream:
        row,=csv.DictReader(stream)
    assert int(row['supported_pairs'])==4 and float(row['mean_gap_mm'])==a['meanGapMM']
    print('PASS supported closure',a['meanGapMM'],a['leftPeakIndex'],a['rightPeakIndex'])
    browser.close()
