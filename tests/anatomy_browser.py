"""Exercise both 3D phantoms through real pointer events in a local browser."""
from pathlib import Path
import json
import math
from playwright.sync_api import sync_playwright

out = Path('out/results53')
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True,
        args=['--disable-dev-shm-usage','--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width':1280,'height':940})
    page.set_default_timeout(12000)
    errors = []
    page.on('pageerror',lambda err: errors.append(str(err)))
    page.route('**/*',lambda route: route.fulfill(path=out/'dashboard.html',content_type='text/html')
               if route.request.url=='https://omega.test/' else route.abort())
    page.goto('https://omega.test/')
    page.screenshot(path=out/'library.png')
    for mode in ('liver','renal'):
        page.click('#'+mode)
        page.wait_for_timeout(1200)
        assert not errors, errors
        frame=page.frames[1]
        canvas=frame.locator('canvas')
        angle=math.radians(16) if mode=='liver' else 0
        zoom=1.2 if mode=='liver' else 1
        if angle:
            frame.click('#in')
            for selector,deg in (('#roll',16),('#wrist',32)):
                frame.eval_on_selector(selector,"(e,d)=>{e.value=d;e.dispatchEvent(new Event('input'))}",deg)
            page.wait_for_timeout(350)
        rect=canvas.bounding_box()
        def xy(x,y):
            x,y=zoom*(x*math.cos(angle)+y*math.sin(angle)),zoom*(-x*math.sin(angle)+y*math.cos(angle))
            return rect['x']+(x+47)*rect['width']/94, rect['y']+(30-y)*rect['height']/60
        def click(x,y):
            page.mouse.click(*xy(x,y))
            page.wait_for_timeout(100)
        page.mouse.move(*xy(-12,9))
        page.mouse.down()
        page.mouse.move(*xy(-12,20),steps=3)
        page.mouse.up()
        page.wait_for_timeout(500)
        print(mode,frame.inner_text('#task'),errors)
        assert frame.evaluate('lab.ready')
        if mode=='liver':
            canvas.screenshot(path=out/'preview.png')
            click(0,5)
            click(-4,-8)
            assert frame.evaluate('!!lab.wound')
            page.screenshot(path=out/'bleeding.png')
            assert canvas.bounding_box() == rect
            page.mouse.down()
            frame.locator('#pressure').wait_for(state='hidden', timeout=60000)
            page.mouse.up()
        for x,y in frame.evaluate('lab.sites'):
            click(x,y)
        page.wait_for_timeout(300)
        page.screenshot(path=out/(mode+'.png'))
        click(-12,20)
        assert frame.evaluate('lab.done'),frame.evaluate('lab.stats')
        page.click('#finish')
        assert 'Completed' in page.inner_text('#details')
        if mode=='liver':
            page.locator('dialog').screenshot(path=out/'report.png')
        with page.expect_download() as event:
            page.click('#download')
        dest=out/(mode+'.json')
        event.value.save_as(dest)
        r=json.loads(dest.read_text())
        a=r['anatomy']
        assert a['completed'] and a['cuts']==9 and a['controls']==a['bleeds']==int(mode=='liver')
        assert a['offTarget']==int(mode=='liver') and r['mm'][0]>=10
        print(mode,a['accuracy'],a['lossIndex'],a['cuts'],r['mm'])
        page.click('#close')
    page.reload()
    assert page.locator('#history button').count()==2
    assert not errors,errors
    print('PASS anatomy history, pressure, cutting, release and exports')
    browser.close()
