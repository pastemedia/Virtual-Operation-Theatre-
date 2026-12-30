"""Precision handling, tilted needle, drops from both drivers and recovery."""
import csv
import json
import math
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path('out/results55')
mechanical='--mechanical' in sys.argv
spatial=mechanical or '--spatial' in sys.argv
name='mechanical' if mechanical else 'spatial' if spatial else 'precision'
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
    frame.click('#mechanicalNeedle' if mechanical else '#spatialNeedle' if spatial else '#precisionNeedle')
    key = page.keyboard.press
    def move(x,y):
        rect=frame.locator('canvas').bounding_box()
        page.mouse.move(rect['x']+(x+48)/96*rect['width'],rect['y']+(30-y)/60*rect['height'])
    jaw=[-24,-12]
    def left(x,y):
        for i,keys in enumerate(['ad','sw']):
            d=round([x,y][i])-jaw[i]
            for _ in range(abs(d)//3):
                key('Shift+'+keys[d>0])
            for _ in range(abs(d)%3):
                key(keys[d>0])
            jaw[i]+=d
    def offset(angle,grip):
        a=math.radians(angle)
        b=math.radians(.9*grip)
        return 4*(math.sin(a+b)-math.sin(a)),4*(math.cos(a)-math.cos(a+b))
    def task(expected):
        actual=frame.inner_text('#task')
        assert expected in actual,(actual,frame.inner_text('#runRead'),errors)
    def height(k,n=5):
        for _ in range(n):
            key(k)
    if spatial:
        move(-24,-12)
        if mechanical:
            assert 'Stops 1' in frame.inner_text('#poseRead')
            for code in '1jku2lio':
                key(code)
        else:
            assert 'Contacts 1' in frame.inner_text('#jawDepth')
        page.screenshot(path=out/(name+'-contact.png'))
        move(-15,7)
    key('e')
    key('e')
    key('x')
    move(-15,7)
    if mechanical:
        page.wait_for_timeout(1000)
    key('g')
    if mechanical:
        frame.get_by_text('Recover the needle',exact=True).wait_for()
    task('Recover')
    move(0,0)
    key('f')
    task('Recover')
    page.screenshot(path=out/(name+'-drop.png'))
    move(-15,7)
    if spatial:
        key('f')
        task('Recover')
        height('b')
        page.screenshot(path=out/(name+'-recovery.png'))
    key('f')
    if spatial:
        task('Needle arc')
        page.mouse.down()
        page.mouse.up()
        height('t')
    for index,x in enumerate([-18,-6,6,18]):
        task('Needle arc')
        if index:
            key('q')
        angle=10-5*index
        dx,dy=offset(angle,35 if not index else 15)
        move(x+dx,6+dy)
        page.mouse.down()
        if mechanical:
            print('entry',frame.inner_text('#task'),errors)
            frame.get_by_text('Drive the arc',exact=True).wait_for()
        for i in range(1,13):
            move(x+dx+6*math.sin(i*math.pi/12),dy+6*math.cos(i*math.pi/12))
            if index==2 and i==6:
                page.screenshot(path=out/(name+'-drive.png'))
        page.mouse.up()
        task('Catch')
        if index==0:
            key('f')
            task('Catch')
        u,v=offset(angle,85)
        left(x+u,-6+v)
        if spatial and not index:
            key('r')
            key('f')
            task('Catch')
            key('v')
        key('f')
        print(index,frame.inner_text('#task'),frame.inner_text('#runRead'),errors)
        if index<3:
            task('Return')
            if index==0:
                if mechanical:
                    page.wait_for_timeout(1000)
                key('g')
                if mechanical:
                    frame.get_by_text('Recover the needle',exact=True).wait_for()
                task('Recover')
                frame.click('#pause')
                key('f')
                frame.click('#pause')
                task('Recover')
                key('Shift+d')
                key('Shift+a')
                if spatial:
                    height('v')
                key('f')
                if spatial:
                    height('r')
                task('Return')
            left(x+12+u,6+v)
            r,t=offset(angle,15)
            move(jaw[0]-u+r,jaw[1]-v+t)
            if index==1:
                page.screenshot(path=out/(name+'-transfer.png'))
            key('f')
        else:
            task('Park')
            left(24+u,-12+v)
            if spatial:
                height('v')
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
    page.screenshot(path=out/(name+'.png'))
    page.click('#finish')
    assert 'Precision needle' in page.inner_text('#details')
    with page.expect_download() as download:
        page.click('#download')
    download.value.save_as(out/(name+'.json'))
    page.click('#close')
    page.click('#instructor')
    with page.expect_download() as download:
        page.click('#courseCSV')
    download.value.save_as(out/(name+'.csv'))
    a=json.loads((out/(name+'.json')).read_text())['anatomy']
    with (out/(name+'.csv')).open() as stream:
        row,=csv.DictReader(stream)
    assert a['leftPeakIndex']>0 and a['rightPeakIndex']>0
    assert a['completed'] and a['parked'] and not errors,errors
    assert [int(row[k]) for k in ('needle_catches','needle_returns','transfer_misses','needle_parked')]==[4,3,1+int(spatial),1]
    assert float(row['connector_peak'])==a['peakLinkLoad']>0
    assert [int(row[k]) for k in ('needle_drops','needle_recoveries','pickup_misses')]==[2,2,1+int(spatial)]
    assert [p['angle'] for p in a['drivePoses']]==[10,5,0,355]
    if spatial:
        assert a['heightErrors']==4 and len(a['heightMoves'])==27
        assert int(row['needle_contacts'])==len(a['needleContacts'])
        if mechanical:
            assert a['contactStops'] and len(a['presses'])==4 and len(a['needleFalls'])==2
            assert all(p['pierced'] and p['ok'] for p in a['presses'])
        else:
            assert a['needleContacts']
        assert int(row['height_errors'])==4
    print('PASS handoffs, parking, continuous suture, loops and instructor exports')
    browser.close()
