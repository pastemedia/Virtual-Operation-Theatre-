"""Exercise concurrent keyboard traction and pointer cutting in the offline renderer."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path('out/results51')
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium', headless=True,
                                 args=['--disable-dev-shm-usage', '--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width':1320,'height':960})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('**/*', lambda r: r.fulfill(path=out/'dashboard.html', content_type='text/html')
               if r.request.url=='https://omega.test/' else r.abort())
    page.goto('https://omega.test/')
    page.click('#setup summary')
    page.select_option('#organLab','renal')
    page.click('#volume')
    frame=page.frame_locator('iframe')
    canvas=frame.locator('canvas')
    canvas.wait_for(timeout=75000)
    def move(x,y):
        rect=canvas.bounding_box()
        page.mouse.move(rect['x']+(.5+x/96)*rect['width'],rect['y']+(.5-y/60)*rect['height'])
    frame.locator('#depth').evaluate("e=>{e.value=4;e.dispatchEvent(new Event('input'))}")
    frame.locator('#pull').click()
    move(-6,3)
    page.mouse.down()
    page.mouse.up()
    assert 'Release' in frame.locator('#pull').inner_text()
    page.keyboard.press('f')
    assert 'grip' in frame.locator('#leftHand').inner_text()
    page.keyboard.press('f')
    assert 'release' in frame.locator('#leftHand').inner_text()
    move(0,2)
    page.mouse.down()
    page.keyboard.press('w')
    page.keyboard.press('s')
    move(0,6)
    page.mouse.up()
    assert 'Open 0' in frame.locator('#flow').inner_text()
    page.keyboard.press('Shift+a')
    page.keyboard.press('Shift+a')
    frame.get_by_text('Open 1 · Flow').wait_for(timeout=85000)
    assert 'Tear' in frame.locator('#leftHand').inner_text()
    page.screenshot(path=out/'bimanual.png')
    page.click('#finish')
    with page.expect_download() as export:
        page.click('#download')
    path=out/'bimanual.json'
    export.value.save_as(path)
    a=json.loads(path.read_text())['anatomy']
    assert a['leftMoves']==4 and a['dualMoves']==2
    assert a['tearVolume']>0 and a['tearSteps']==1 and a['vesselHits']==1
    assert not errors, errors
    print('PASS left grip, simultaneous movement, tear and injury',a['tearVolume'])
    browser.close()
