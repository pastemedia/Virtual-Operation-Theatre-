"""Headless 3D skills integration test with browser pointer events."""
import json
import math
from pathlib import Path
from playwright.sync_api import sync_playwright

out=Path('out/results54')
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True,
        args=['--disable-dev-shm-usage','--enable-unsafe-swiftshader'])
    page=browser.new_page(viewport={'width':1320,'height':960})
    page.set_default_timeout(60000)
    errors=[]
    page.on('pageerror',lambda err:errors.append(str(err)))
    page.route('**/*',lambda route:route.fulfill(path=out/'dashboard.html',content_type='text/html')
               if route.request.url=='https://omega.test/' else route.abort())
    page.goto('https://omega.test/')
    page.click('#caseStart')
    f=page.frames[1]
    f.locator('#landmarkHint').wait_for()
    assert f.is_disabled('#inspect') and not f.is_visible('#chooseSurface')
    page.click('#finish')
    page.click('#nextRun')
    f=page.frames[1]
    f.locator('canvas[data-renders]').wait_for()
    f.click('#landmarkHint')
    assert f.evaluate('lab.stats.landmarks.hints')==1,errors
    page.wait_for_timeout(400)
    page.screenshot(path=out/'case-highlight.png')
    def xy(x,y):
        rect=f.locator('canvas').bounding_box()
        return rect['x']+(x+47)*rect['width']/94, rect['y']+(30-y)*rect['height']/60
    for x,y in [(31,-19),(39,0),(39,6)]:
        page.mouse.click(*xy(x,y))
        print(f.inner_text('#pickResult'),errors,flush=True)
    assert f.evaluate('lab.stats.landmarks.found')==3
    f.click('#inspect')
    page.mouse.move(*xy(-12,9))
    page.mouse.down()
    page.mouse.move(*xy(-12,20),steps=3)
    page.mouse.up()
    page.wait_for_timeout(500)
    assert f.evaluate('lab.ready'),errors
    for x,y in f.evaluate('lab.sites'):
        page.mouse.click(*xy(x,y))
        page.wait_for_timeout(100)
    page.mouse.click(*xy(-12,20))
    assert f.evaluate('lab.done'),errors
    page.click('#finish')
    assert 'Continue' in page.inner_text('#nextRun')
    page.reload()
    page.select_option('#slot','B')
    assert 'Start guided' in page.inner_text('#caseStart')
    page.select_option('#slot','A')
    assert 'Continue' in page.inner_text('#caseStart')
    page.click('#caseStart')
    f=page.frames[1]
    assert f.is_disabled('#manualDepth')
    rect=f.locator('canvas').bounding_box()
    def move(x,y):
        page.mouse.move(rect['x']+(x+48)/96*rect['width'],rect['y']+(30-y)/60*rect['height'])
    for x in [-18,-6,6,18]:
        move(x,6)
        page.mouse.down()
        for i in range(1,13):
            move(x+6*math.sin(i*math.pi/12),6*math.cos(i*math.pi/12))
            if i==6:
                assert float(f.inner_text('#arcRead').split()[0])==[2,4,6,3][(x+18)//12]
            if x==-6 and i==8:
                page.wait_for_timeout(400)
                page.screenshot(path=out/'case-arc.png')
        page.mouse.up()
        print('Arc',x,f.inner_text('#task'))
    for sign in (1,-1):
        move(10,0)
        page.mouse.down()
        for i in range(1,15):
            move(10*math.cos(i*sign*math.pi/7),10*math.sin(i*sign*math.pi/7))
        assert 'Tighten' in f.inner_text('#task')
        move(19,0)
        page.mouse.up()
    assert f.inner_text('#phase')=='COMPLETE'
    page.wait_for_timeout(300)
    page.click('#finish')
    print(page.inner_text('#details'))
    assert 'Practice goals 3/3' in page.inner_text('#details')
    page.click('#nextRun')
    print(page.inner_text('#guided'))
    assert 'Case complete' in page.inner_text('#caseTitle')
    page.screenshot(path=out/'case-review.png')
    with page.expect_download() as event:
        page.click('#caseExport')
    event.value.save_as(out/'case.json')
    case=json.loads((out/'case.json').read_text())
    assert len(case['attempts'])==3 and case['next'] is None
    assert [passed for _,passed in case['goals']]==[False,True,True]
    page.select_option('#caseOrgan','liver')
    assert 'Start guided' in page.inner_text('#caseStart')
    page.click('#caseStart')
    f=page.frames[1]
    f.locator('canvas[data-renders]').wait_for()
    for i,(x,y) in enumerate([(29,-19),(35,7),(-20,4)]):
        f.click('#landmarkHint')
        assert f.evaluate('lab.stats.landmarks.hints')==i+1
        page.mouse.click(*xy(x,y))
    assert f.evaluate('lab.stats.landmarks.found')==3
    f.click('#inspect')
    page.mouse.move(*xy(-12,9))
    page.mouse.down()
    page.mouse.move(*xy(-12,20),steps=3)
    page.mouse.up()
    page.wait_for_timeout(500)
    assert f.evaluate('lab.ready'),errors
    for x,y in f.evaluate('lab.sites'):
        page.mouse.click(*xy(x,y))
        page.wait_for_timeout(100)
    page.mouse.click(*xy(-12,20))
    assert f.evaluate('lab.done'),errors
    page.click('#finish')
    assert 'Continue' in page.inner_text('#nextRun')
    page.reload()
    assert page.input_value('#caseOrgan')=='liver'
    assert 'Continue' in page.inner_text('#caseStart')
    page.select_option('#caseOrgan','renal')
    assert 'Case complete' in page.inner_text('#caseTitle')
    assert not errors,errors
    print('PASS guided case, retry, highlights, slot isolation, resume and export')
    browser.close()
