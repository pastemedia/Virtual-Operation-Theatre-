"""Two-driver running suture with a missed catch, pause, parking and exports."""
import csv
import json
import math
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path('out/results53')
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium', headless=True,
        args=['--disable-dev-shm-usage','--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width':1320,'height':1040})
    page.set_default_timeout(45000)
    errors = []
    page.on('pageerror',lambda error: errors.append(str(error)))
    page.route('**/*',lambda route:route.fulfill(path=out/'dashboard.html',content_type='text/html')
               if route.request.url=='https://omega.test/' else route.abort())
    page.goto('https://omega.test/')
    page.click('#closure')
    frame = page.frames[1]
    frame.click('#runningSuture')
    key = page.keyboard.press
    def move(x,y):
        rect=frame.locator('canvas').bounding_box()
        page.mouse.move(rect['x']+(x+48)/96*rect['width'],rect['y']+(30-y)/60*rect['height'])
    def left(dx,dy):
        for d,keys in [(dx,'ad'),(dy,'sw')]:
            for _ in range(abs(d)//3):
                key('Shift+'+keys[d>0])
    def task(expected):
        actual=frame.inner_text('#task')
        assert expected in actual,(actual,frame.inner_text('#runRead'),errors)
    for index,x in enumerate([-18,-6,6,18]):
        task('Needle arc')
        move(x,6)
        page.mouse.down()
        for i in range(1,13):
            move(x+6*math.sin(i*math.pi/12),6*math.cos(i*math.pi/12))
            if index==2 and i==6:
                page.screenshot(path=out/'drive.png')
        page.mouse.up()
        task('Catch')
        if index==0:
            key('f')
            task('Catch')
            frame.click('#pause')
            key('Shift+d')
            frame.click('#pause')
            move(x,-6)
        left(*((6,6) if index==0 else (0,-12)))
        key('f')
        print(index,frame.inner_text('#task'),frame.inner_text('#runRead'),errors)
        if index<3:
            task('Return')
            left(12,12)
            move(x+12,6)
            if index==1:
                page.screenshot(path=out/'transfer.png')
            key('f')
        else:
            task('Park')
            move(10,0)
            page.mouse.down()
            page.mouse.up()
            task('Park')
            left(6,-6)
            key('f')
    for sign in (1,-1):
        task('Loop')
        move(10,0)
        page.mouse.down()
        for i in range(1,15):
            move(10*math.cos(i*sign*math.pi/7),10*math.sin(i*sign*math.pi/7))
        task('Tighten')
        move(19,0)
        page.mouse.up()
    assert frame.inner_text('#phase')=='COMPLETE'
    page.screenshot(path=out/'running.png')
    page.click('#finish')
    assert 'Running suture' in page.inner_text('#details')
    with page.expect_download() as download:
        page.click('#download')
    download.value.save_as(out/'running.json')
    page.click('#close')
    page.click('#instructor')
    with page.expect_download() as download:
        page.click('#courseCSV')
    download.value.save_as(out/'running.csv')
    a=json.loads((out/'running.json').read_text())['anatomy']
    with (out/'running.csv').open() as stream:
        row,=csv.DictReader(stream)
    assert a['leftPeakIndex']>0 and a['rightPeakIndex']>0
    assert a['completed'] and a['parked'] and not errors,errors
    assert [int(row[k]) for k in ('needle_catches','needle_returns','transfer_misses','needle_parked')]==[4,3,1,1]
    assert float(row['connector_peak'])==a['peakLinkLoad']>0
    print('PASS handoffs, parking, continuous suture, loops and instructor exports')
    browser.close()
