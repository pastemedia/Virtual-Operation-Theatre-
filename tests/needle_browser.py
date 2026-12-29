"""Headless 3D skills integration test with browser pointer events."""
import json
import math
from pathlib import Path
from playwright.sync_api import sync_playwright

out=Path('out/results50')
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
    page.check('#adaptive')
    page.click('#closure')
    f=page.frames[1]
    rect=f.locator('canvas').bounding_box()
    def move(x,y):
        page.mouse.move(rect['x']+(x+48)/96*rect['width'],rect['y']+(30-y)/60*rect['height'])
    def click(x,y):
        move(x,y)
        page.mouse.down()
        page.mouse.up()
    for i,angle in enumerate((20,-20,-30,30,35,-35,-20,20)):
        assert f'Level 1 · bite {i+1}' in f.inner_text('#task')
        f.eval_on_selector('#rotation',"(e,v)=>{e.value=v;e.dispatchEvent(new Event('input'))}",angle)
        click(-18+12*(i//2),6 if i%2==0 else -6)
        if i==3:
            page.screenshot(path=out/'needle.png')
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
    event.value.save_as(out/'needle.json')
    a=json.loads((out/'needle.json').read_text())['anatomy']
    assert a['rotations']==[20,-20,-30,30,35,-35,-20,20]
    page.click('#close')
    page.click('#closure')
    f=page.frames[1]
    assert 'Level 2' in f.inner_text('#task')
    click(-18,6)
    assert 'Rotate' in f.inner_text('#info')
    assert not errors,errors
    print('PASS adaptive advance, eight rotations, loops, feedback and export')
    browser.close()
