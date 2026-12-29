"""Headless 3D skills integration test with browser pointer events."""
import json
import csv
import math
from pathlib import Path
from playwright.sync_api import sync_playwright

out=Path('out/results52')
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True,
        args=['--disable-dev-shm-usage','--enable-unsafe-swiftshader'])
    page=browser.new_page(viewport={'width':1320,'height':960})
    page.set_default_timeout(75000)
    errors=[]
    page.on('pageerror',lambda err:errors.append(str(err)))
    page.route('**/*',lambda route:route.fulfill(path=out/'dashboard.html',content_type='text/html')
               if route.request.url=='https://omega.test/' else route.abort())
    page.goto('https://omega.test/')
    page.screenshot(path=out/'library.png')
    for mode in ('volume','closure'):
        page.click('#'+mode)
        page.wait_for_timeout(1200)
        assert not errors,errors
        f=page.frames[1]
        f.select_option('#material','hepatic' if mode=='volume' else 'renal')
        f.check('#drill')
        f.click('#in')
        assert f.inner_text('#zoom')=='1.2×'
        f.eval_on_selector('#roll',"(e)=>{e.value=25;e.dispatchEvent(new Event('input'))}")
        f.eval_on_selector('#wrist',"(e)=>{e.value=-35;e.dispatchEvent(new Event('input'))}")
        f.click('#home')
        assert f.inner_text('#zoom')=='1.0×'
        rect=f.locator('canvas').bounding_box()
        def move(x,y):
            page.mouse.move(rect['x']+(x+48)/96*rect['width'],rect['y']+(30-y)/60*rect['height'])
        def drag(a,b):
            move(*a)
            page.mouse.down()
            if a[0]==0:
                move(0,0)
            page.wait_for_timeout(450)
            move(*b)
            page.mouse.up()
        def click(x,y):
            move(x,y)
            page.mouse.down()
            page.mouse.up()
        print(mode,f.inner_text('#task'))
        if mode=='volume':
            f.set_input_files('#file',{'name':'bad.obj','mimeType':'text/plain','buffer':b'f 1 2 3'})
            f.get_by_text('Use triangulated',exact=False).wait_for()
            f.set_input_files('#file',out/'kidney.obj')
            f.get_by_text('Fitted to the grid',exact=False).wait_for()
            f.eval_on_selector('#depth',"(e)=>{e.value=16;e.dispatchEvent(new Event('input'))}")
            drag((0,20),(0,-20))
            assert 'Retained bridge' in f.inner_text('#alert')
            page.screenshot(path=out/'bridge.png')
            assert 'Still joined' in f.inner_text('#info')
            f.eval_on_selector('#depth',"(e)=>{e.value=16;e.dispatchEvent(new Event('input'))}")
            drag((0,20),(0,-20))
            assert 'Move a piece' in f.inner_text('#task'),f.inner_text('#stats')
            drag((15,0),(23,0))
        else:
            click(0,0)
            for x in (-18,-6,6,18):
                click(x,6)
                click(x,-6)
                if x==-6:
                    assert 'snag' in f.inner_text('#task')
                    page.wait_for_timeout(900)
                    page.screenshot(path=out/'snag.png')
                    f.eval_on_selector('#takeup',"(e)=>{e.value=35;e.dispatchEvent(new Event('input'))}")
                    f.get_by_text('Recovery recorded').wait_for()
            for sign in (1,-1):
                move(10,0)
                page.mouse.down()
                for i in range(1,15):
                    move(10*math.cos(i*sign*math.pi/7),10*math.sin(i*sign*math.pi/7))
                assert 'Tighten' in f.inner_text('#task'),f.inner_text('#task')
                if sign==1:
                    page.wait_for_timeout(350)
                    page.screenshot(path=out/'loop.png')
                move(19,0)
                page.mouse.up()
        assert f.inner_text('#phase')=='COMPLETE',f.inner_text('#stats')
        page.wait_for_timeout(450)
        page.screenshot(path=out/(mode+'.png'))
        page.click('#finish')
        assert page.is_visible('#plot') and page.get_attribute('#series','d')
        if mode=='closure':
            page.locator('dialog').screenshot(path=out/'response.png')
        with page.expect_download() as d:
            page.click('#download')
        dest=out/(mode+'.json')
        d.value.save_as(dest)
        a=json.loads(dest.read_text())['anatomy']
        assert a['completed'] and a['recovered'] and a['physics']
        assert a['peakIndent']>0 if mode=='volume' else a['peakLoad']>2.3
        if mode=='volume':
            assert a['imported'] and a['pieces']==2 and a['moved']>=6
        else:
            assert a['loops']==2 and a['passes']==8 and a['misses']==1
        print(mode,'PASS',page.inner_text('#details'))
        page.click('#close')
    page.reload()
    assert '2/4' in page.inner_text('#progress')
    page.click('#instructor')
    assert 'Median' in page.inner_text('#summary')
    with page.expect_download() as dl:
        page.click('#courseCSV')
    dl.value.save_as(out/'course.csv')
    with (out/'course.csv').open() as csvfile:
        rows=list(csv.DictReader(csvfile))
    assert len(rows)==2 and rows[0]['loops']=='2' and rows[1]['components']=='2'
    assert rows[0]['material']=='renal' and rows[1]['recovery']=='cleared'
    assert not rows[1]['loops'] and not rows[0]['components']
    page.click('#summary .row >> nth=0')
    assert page.is_visible('#playRun')
    assert not errors,errors
    print('PASS course progress and instructor measurements')
    browser.close()
