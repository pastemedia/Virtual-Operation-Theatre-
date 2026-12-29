"""Test both articulated wrists, contact response, alert acknowledgement and export."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path('out/results52')
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium', headless=True,
        args=['--disable-dev-shm-usage', '--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width':1360, 'height':1000})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('**/*', lambda route: route.fulfill(path=out/'dashboard.html', content_type='text/html')
               if route.request.url=='https://omega.test/' else route.abort())
    page.goto('https://omega.test/')
    page.click('#setup summary')
    page.select_option('#scenario','oxygen')
    page.click('#renal')
    frame=page.frames[1]
    frame.locator('canvas[data-renders]').wait_for()
    for control,value in [('leftWrist',-27),('wrist',35)]:
        frame.eval_on_selector('#'+control,"(e,v)=>{e.value=v;e.dispatchEvent(new Event('input'))}",value)
    frame.select_option('#tool','probe')
    frame.eval_on_selector('#travel',"(e)=>{e.value=4;e.dispatchEvent(new Event('input'))}")
    rect=frame.locator('canvas').bounding_box()
    page.mouse.move(rect['x']+rect['width']*.52,rect['y']+rect['height']*.37)
    page.mouse.down()
    frame.locator('#ack').wait_for(timeout=60000)
    assert 'Low SpO₂' in frame.inner_text('#warning')
    page.screenshot(path=out/'monitor.png')
    page.mouse.up()
    frame.click('#ack')
    assert frame.evaluate('lab.stats.alarms[0].ack!==null')
    for _ in range(100):
        if frame.evaluate('lab.dent<.1'):
            break
        page.wait_for_timeout(100)
    assert frame.evaluate('lab.dent<.1')
    print('render scale',frame.locator('canvas').get_attribute('data-scale'))
    page.click('#finish')
    assert 'acknowledged after' in page.inner_text('#details')
    with page.expect_download() as export:
        page.click('#download')
    export.value.save_as(out/'monitor.json')
    a=json.loads((out/'monitor.json').read_text())['anatomy']
    assert a['peakDent']>2 and a['probeTicks']>0
    assert a['leftDegrees']==-27 and a['rightDegrees']==35 and a['scenario']=='oxygen'
    assert not errors,errors
    print('PASS wrists, indentation and recoil, demo alert, acknowledgement and export')
    browser.close()
