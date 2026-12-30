"""Assessed two-layer dissection, flow checks, leak recovery and direct closure."""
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


out=Path('out/results54')
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True,
        args=['--disable-dev-shm-usage','--enable-unsafe-swiftshader'])
    page=browser.new_page(device_scale_factor=.8,viewport={'width':1320,'height':960})
    page.set_default_timeout(45000)
    errors=[]
    page.on('pageerror',lambda err: (errors.append(str(err)),print(str(err)[:180])))
    page.route('**/*',lambda route: route.fulfill(path=out/'dashboard.html',content_type='text/html') if route.request.url=='https://omega.test/' else route.abort())
    page.goto('https://omega.test/')
    for mode,targets in [('renal',[(31,-19),(39,0),(39,6)]),('liver',[(29,-19),(35,7),(-20,4)])]:
        page.select_option('#caseOrgan',mode)
        page.click('#assessed')
        f=page.frames[1]
        canvas=f.locator('canvas[data-renders]')
        canvas.wait_for()
        rect=canvas.bounding_box()
        def xy(x,y):
            rect=canvas.bounding_box()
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
        def move(pt):
            page.mouse.move(*xy(*pt))
        def hold(pt, condition):
            move(pt)
            page.mouse.down()
            until(f,condition)
            page.mouse.up()
        def set_value(selector,value):
            f.eval_on_selector(selector,"(e,v)=>{e.value=v;e.dispatchEvent(new Event('input'))}",value)
        for i,pt in enumerate(f.evaluate('lab.sites'),1):
            if i in [1,4,7]:
                move(f.evaluate('lab.held?lab.tips[0]:lab.anchor'))
                page.mouse.down()
                move(f.evaluate('lab.guide'))
                page.mouse.up()
                assert f.evaluate('lab.ready')
            f.select_option('#tool','probe')
            for key,depth in [('surfaceLayers',1),('layers',2.5)]:
                set_value('#travel',depth)
                hold(pt,f'lab.stats.{key}==={i}')
            if f.evaluate('lab.clipRequired'):
                if mode=='renal' and i==3:
                    f.select_option('#tool','shears')
                    page.mouse.click(*xy(*pt))
                    assert f.evaluate('lab.stats.unsecuredCuts===1 && lab.count===2')
                f.select_option('#tool','clip')
                set_value('#jaw',f.evaluate('lab.targetAngle'))
                if i in [2,3]:
                    page.screenshot(path=out/(mode+'-clip.png'))
                for side in [-1,1]:
                    hold(f.evaluate(f'lab.clipPoint(lab.count,{side})'),f'!lab.pendingClips.includes({side})')
                until(f,'!lab.checking')
            f.select_option('#tool','shears')
            page.mouse.click(*xy(*pt))
            assert f.evaluate('lab.count')==i,errors
            print(mode,'link',i)
            if i==(3 if mode=='renal' else 6):
                until(f,'lab.volume>0')
                for name in ['pressure','aspirate']:
                    button=f.locator('#'+name)
                    button.hover()
                    page.mouse.down()
                    button.wait_for(state='hidden',timeout=90000)
                    page.mouse.up()
                until(f,'!lab.clearing')
                assert f.evaluate('lab.stats.verified===1')
                print('PASS verified field')
        page.mouse.click(*xy(*f.evaluate('lab.tips[0]')))
        assert f.evaluate('lab.repair.active && !lab.done')
        print(mode,'released')
        def arc(x):
            for i in range(13):
                u=x+6*math.sin(i*math.pi/12)
                yield u,6*math.cos(i*math.pi/12)+(3.5*math.sin(u/7) if mode=='renal' else 0)
        for i,x in enumerate([-18,-6,6,18]):
            points=list(arc(x))
            if i==2:
                page.mouse.move(*xy(*points[0]))
                page.mouse.down()
                for pt in points[1:7]:
                    page.mouse.move(*xy(*pt))
                page.wait_for_timeout(300)
                assert 'Depth 6.0' in f.inner_text('#layerLoad')
                page.screenshot(path=out/(mode+'-assessed-depth.png'))
                for pt in points[7:]:
                    page.mouse.move(*xy(*pt))
                page.mouse.up()
            else:
                stroke(points)
            assert f.evaluate('lab.repair.data.paths.length')==i+1,errors
            if i==1:
                page.wait_for_timeout(400)
                page.screenshot(path=out/(mode+'-assessed-repair.png'))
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
                    assert f.evaluate('lab.stats.procedure.divisions.length===9')
                    print('PASS offline checkpoint and slot isolation')
            print(mode,'stitch',i+1)
        for sign in (1,-1):
            stroke([(10*math.cos(i*math.pi/7),sign*10*math.sin(i*math.pi/7)) for i in range(15)]+[(18,0)])
        assert f.evaluate('lab.done'),errors
        page.wait_for_timeout(400)
        page.screenshot(path=out/(mode+'-assessed-closed.png'))
        page.click('#finish')
        assert 'Direct closure' in page.inner_text('#details')
        assert 'Demo loss index' in page.inner_text('#details')
        with page.expect_download() as dl:
            page.click('#download')
        file=out/(mode+'-assessed.json')
        dl.value.save_as(file)
        a=json.loads(file.read_text())['anatomy']
        assert a['completed'] and a['cuts']==9 and a['repair']['loops']==2
        result=json.loads(file.read_text())['assessment']
        assert result['score'] is not None and len(result['stages'])==5
        assert str(result['score'])+'/100' in page.inner_text('#scorecard')
        page.eval_on_selector("#report","e=>e.scrollTop=0")
        page.screenshot(path=out/(mode+'-score.png'))
        assert not errors,errors
        print('PASS',mode,a['repair']['history'])
        page.click('#close')
    page.click('#instructor')
    with page.expect_download() as dl:
        page.click('#courseCSV')
    dl.value.save_as(out/'assessed.csv')
    browser.close()
