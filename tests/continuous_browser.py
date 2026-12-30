"""One iframe, one clock, one repaired organ per procedure."""
import math
import json
from pathlib import Path
from playwright.sync_api import sync_playwright


def until(frame, condition):
    for _ in range(500):
        if frame.evaluate(condition):
            return
        frame.page.wait_for_timeout(150)
    raise AssertionError((condition, frame.inner_text('#engine')))


out=Path('out/results55')
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True,
        args=['--disable-dev-shm-usage','--enable-unsafe-swiftshader'])
    page=browser.new_page(viewport={'width':1320,'height':960})
    page.set_default_timeout(45000)
    errors=[]
    page.on('pageerror',lambda err: (errors.append(str(err)),print(err)))
    page.route('**/*',lambda route: route.fulfill(path=out/'dashboard.html',content_type='text/html') if route.request.url=='https://omega.test/' else route.abort())
    page.goto('https://omega.test/')
    for mode,targets in [('renal',[(31,-19),(39,0),(39,6)]),('liver',[(29,-19),(35,7),(-20,4)])]:
        page.select_option('#caseOrgan',mode)
        page.click('#continuous')
        f=page.frames[1]
        canvas=f.locator('canvas[data-renders]')
        canvas.wait_for()
        rect=canvas.bounding_box()
        def xy(x,y):
            return rect['x']+(x+47)*rect['width']/94,rect['y']+(30-y)*rect['height']/60
        def stroke(points):
            page.mouse.move(*xy(*points[0]))
            page.mouse.down()
            for pt in points[1:]:
                page.mouse.move(*xy(*pt))
            page.mouse.up()
        for p in targets:
            page.mouse.click(*xy(*p))
        assert f.evaluate('lab.stats.landmarks.found')==3
        f.click('#inspect')
        rect=canvas.bounding_box()
        stroke([(-12,9),(-12,20)])
        assert f.evaluate('lab.ready')
        for p in f.evaluate('lab.sites'):
            page.mouse.click(*xy(*p))
        page.mouse.click(*xy(-12,20))
        assert f.evaluate('lab.repair.active && !lab.done')
        print(mode,'released')
        def arc(x):
            for i in range(13):
                u=x+6*math.sin(i*math.pi/12)
                yield u,6*math.cos(i*math.pi/12)+(3.5*math.sin(u/7) if mode=='renal' else 0)
        stroke(list(arc(-18))[:4])
        assert f.evaluate('lab.repair.data.retries===1 && !lab.repair.data.paths.length')
        if mode=='renal':
            depth=f.locator('#biteDepth')
            depth.focus()
            for _ in range(3):
                depth.press('ArrowRight')
            assert depth.input_value()=='3.5'
            stroke(list(arc(-18)))
            assert f.evaluate('!!lab.wound && lab.stats.repair.tissue.hits.length===1')
            until(f,"lab.stats.circulation.burden>.68")
            assert f.inner_text('#bloodState')=='Active loss'
            page.screenshot(path=out/'contact.png')
            for name in ['pressure','aspirate']:
                control=f.locator('#'+name)
                control.hover()
                page.mouse.down()
                control.wait_for(state='hidden',timeout=60000)
                page.mouse.up()
            assert depth.input_value()=='2'
            assert f.evaluate('!lab.wound && !lab.volume && lab.stats.repair.tissue.recovered===1')
            print('PASS vessel contact, pressure, evacuation and depth reset')
        for i,x in enumerate([-18,-6,6,18]):
            points=list(arc(x))
            if i==2:
                page.mouse.move(*xy(*points[0]))
                page.mouse.down()
                for pt in points[1:7]:
                    page.mouse.move(*xy(*pt))
                page.wait_for_timeout(300)
                assert 'Depth 6.0' in f.inner_text('#layerLoad')
                page.screenshot(path=out/(mode+'-depth.png'))
                for pt in points[7:]:
                    page.mouse.move(*xy(*pt))
                page.mouse.up()
            else:
                stroke(points)
            assert f.evaluate('lab.repair.data.paths.length')==i+1,errors
            if i==1:
                page.wait_for_timeout(400)
                page.screenshot(path=out/(mode+'-repair.png'))
                if mode=='renal':
                    before=f.evaluate('lab.repair.data.gaps')
                    page.click('#finish')
                    page.click('#close')
                    page.reload()
                    page.select_option('#slot','B')
                    assert page.is_hidden('#resumeOrgan')
                    page.select_option('#slot','A')
                    page.click('#resumeOrgan')
                    f=page.frames[1]
                    canvas=f.locator('canvas[data-renders]')
                    canvas.wait_for()
                    rect=canvas.bounding_box()
                    assert f.evaluate('lab.sites.map(([x])=>2*lab.gap(x))')==before
                    assert f.evaluate('lab.stats.repair.tissue.hits.length===1')
                    print('PASS offline checkpoint and slot isolation')
            print(mode,'stitch',i+1)
        for sign in (1,-1):
            stroke([(10*math.cos(i*math.pi/7),sign*10*math.sin(i*math.pi/7)) for i in range(15)]+[(18,0)])
        assert f.evaluate('lab.done'),errors
        page.wait_for_timeout(400)
        page.screenshot(path=out/(mode+'-closed.png'))
        page.click('#finish')
        assert 'Direct closure' in page.inner_text('#details')
        assert 'Demo loss index' in page.inner_text('#details')
        with page.expect_download() as dl:
            page.click('#download')
        file=out/(mode+'-repair.json')
        dl.value.save_as(file)
        a=json.loads(file.read_text())['anatomy']
        assert a['completed'] and a['cuts']==9 and a['repair']['loops']==2
        assert not errors,errors
        print('PASS',mode,a['repair']['history'])
        page.click('#close')
    browser.close()
