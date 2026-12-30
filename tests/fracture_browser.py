"""Check the surface and component update after loading a partially cut solid."""
from pathlib import Path
import json
from playwright.sync_api import sync_playwright

out = Path('out/results55')
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium', headless=True,
                                 args=['--disable-dev-shm-usage', '--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width': 1320, 'height': 960})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('**/*', lambda route: route.fulfill(path=out/'dashboard.html', content_type='text/html')
               if route.request.url=='https://omega.test/' else route.abort())
    page.goto('https://omega.test/')
    page.click('#volume')
    frame = page.frames[1]
    frame.get_by_text('Divide the solid').wait_for()
    rect = frame.locator('canvas').bounding_box()

    def move(x, y):
        page.mouse.move(rect['x'] + (.5+x/96)*rect['width'], rect['y'] + (.5-y/60)*rect['height'])

    frame.select_option('#plane', '90')
    assert frame.is_disabled('#stress')
    frame.eval_on_selector('#depth', "(e)=>{e.value=6;e.dispatchEvent(new Event('input'))}")
    move(-33,0)
    page.mouse.down()
    move(0,0)
    move(33,0)
    page.mouse.up()
    assert 'Still joined' in frame.inner_text('#info')
    frame.hover('#stress')
    page.mouse.down()
    frame.get_by_text('Move a piece outward').wait_for()
    page.mouse.up()
    page.screenshot(path=out/'fracture.png')
    move(0,10)
    page.mouse.down()
    move(0,18)
    page.mouse.up()
    assert frame.inner_text('#phase') == 'COMPLETE'
    page.click('#finish')
    with page.expect_download() as export:
        page.click('#download')
    export.value.save_as(out/'fracture.json')
    a = json.loads((out/'fracture.json').read_text())['anatomy']
    assert a['completed'] and a['pieces']==2 and a['plane']==90 and a['fractured']==240 and a['spread']>0
    assert not errors,errors
    print('PASS partial cut, tensile fracture, separation and export',a['fractured'],a['spread'])
    browser.close()
