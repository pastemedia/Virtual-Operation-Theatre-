"""Headless 3D skills integration test with browser pointer events."""
import json
import math
from pathlib import Path
from playwright.sync_api import sync_playwright

out=Path('out/results55')
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True,
        args=['--disable-dev-shm-usage','--enable-unsafe-swiftshader'])
    page=browser.new_page(viewport={'width':1320,'height':960})
    page.set_default_timeout(16000)
    errors=[]
    page.on('pageerror',lambda err:errors.append(str(err)))
    page.route('**/*',lambda route:route.fulfill(path=out/'dashboard.html',content_type='text/html')
               if route.request.url=='https://omega.test/' else route.abort())
    page.goto('https://omega.test/')
    page.click('#setup summary')
    page.check('#arc')
    page.click('#closure')
    f=page.frames[1]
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
                page.screenshot(path=out/'arc.png')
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
    with page.expect_download() as event:
        page.click('#download')
    event.value.save_as(out/'arc.json')
    a=json.loads((out/'arc.json').read_text())['anatomy']
    assert a['arcs']==4 and len(a['paths'])==4 and min(p[2] for p in a['paths'][2]) < -5.9
    assert not errors,errors
    print('PASS four continuous sweeps, loops, 3D samples and report')
    browser.close()
