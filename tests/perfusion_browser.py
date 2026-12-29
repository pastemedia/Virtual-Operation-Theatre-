"""Exercise a perfused synthetic pad using real pointer actions."""
from pathlib import Path
import json
from playwright.sync_api import sync_playwright

out = Path('out/results50')
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium', headless=True,
                                 args=['--disable-dev-shm-usage', '--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width': 1320, 'height': 960})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('**/*', lambda route: route.fulfill(path=out/'dashboard.html', content_type='text/html')
               if route.request.url=='https://omega.test/' else route.abort())
    page.goto('https://omega.test/')
    page.click('#setup summary')
    page.check('#perfused')
    page.click('#volume')
    frame=page.frames[1]
    canvas=frame.locator('canvas')
    canvas.wait_for()
    def move(x,y):
        rect=canvas.bounding_box()
        page.mouse.move(rect['x']+(.5+x/96)*rect['width'],rect['y']+(.5-y/60)*rect['height'])
    def drag(a,b):
        move(*a)
        page.mouse.down()
        move(*b)
        page.mouse.up()
    def depth(n):
        frame.eval_on_selector('#depth',"(e,v)=>{e.value=v;e.dispatchEvent(new Event('input'))}",n)
    frame.click('#pull')
    drag((-9,4),(-13,4))
    assert frame.inner_text('#pull')=='Release',errors
    depth(2)
    move(-20,12)
    page.mouse.down()
    move(-14,10)
    page.mouse.wheel(0,90)
    page.wait_for_timeout(500)
    move(-6,12)
    page.mouse.up()
    assert frame.input_value('#depth')=='3',errors
    assert frame.is_disabled('#sealSite')
    page.screenshot(path=out/'traction.png')
    depth(10)
    drag((0,-19),(0,19))
    assert not frame.is_disabled('#sealSite') and frame.is_disabled('#grip'),errors
    frame.click('#sealSite')
    move(0,0)
    page.mouse.down()
    page.mouse.up()
    page.wait_for_timeout(700)
    page.screenshot(path=out/'bleeding.png')
    builds=canvas.get_attribute('data-builds')
    for y in (6,-6):
        move(0,y)
        page.mouse.down()
        page.mouse.up()
    assert frame.is_disabled('#sealSite') and not frame.is_disabled('#grip'),errors
    assert canvas.get_attribute('data-builds')==builds
    drag((10,0),(19,0))
    assert frame.inner_text('#phase')=='COMPLETE',errors
    page.click('#finish')
    assert 'vessels 2 · sealed 2 · misses 1' in page.inner_text('#details')
    with page.expect_download() as export:
        page.click('#download')
    export.value.save_as(out/'perfused.json')
    a=json.loads((out/'perfused.json').read_text())['anatomy']
    assert a['completed'] and a['depthChanges']==1 and a['padLoss']>0 and not a['activeBleed']
    assert 3.8<a['traction']<4.2 and a['pieces']==2
    assert len([e for e in a['events'] if e['name'].startswith('Channel opened')])==2
    assert 'Open channels 0' in page.inner_text('#flowReadout')
    page.click('#nextCue')
    assert 'Open channels 2' in page.inner_text('#flowReadout')
    page.click('#nextCue')
    assert 'Seal missed' in page.inner_text('#feedbackCue')
    page.locator('#report').screenshot(path=out/'report.png')
    page.click('#close')
    page.click('#instructor')
    with page.expect_download() as export:
        page.click('#courseCSV')
    export.value.save_as(out/'perfused.csv')
    import csv
    with (out/'perfused.csv').open() as f:
        row,=csv.DictReader(f)
    assert row['vessel_hits']==row['vessel_seals']=='2' and float(row['loss_index'])==a['padLoss']
    assert not errors,errors
    print('PASS curved cut, traction, scroll depth, two channels, missed seal, stable builds, separation, JSON and CSV')
    browser.close()
