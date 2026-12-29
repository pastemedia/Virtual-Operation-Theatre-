"""Exercise the theatre camera, tension tearing and manual needle control."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path('out/results52')
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium', headless=True,
                                 args=['--disable-dev-shm-usage', '--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width': 1320, 'height': 960})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('**/*', lambda route: route.fulfill(path=out/'dashboard.html', content_type='text/html')
               if route.request.url=='https://omega.test/' else route.abort())
    page.goto('https://omega.test/')
    page.click('#setup summary')
    page.check('#manual')
    page.check('#constrained')
    page.select_option('#leak', '37')
    page.click('#renal')
    frame = page.frames[1]
    frame.locator('canvas[data-renders]').wait_for()
    page.wait_for_timeout(750)
    draws = frame.locator('canvas').get_attribute('data-renders')
    page.wait_for_timeout(450)
    assert draws == frame.locator('canvas').get_attribute('data-renders')
    print('Static scene held at draw', draws)
    rect = frame.locator('canvas').bounding_box()

    def move(x, y, width=94):
        page.mouse.move(rect['x'] + (.5 + x/width)*rect['width'],
                        rect['y'] + (.5 - y/60)*rect['height'])

    def click(x, y, width=94):
        move(x, y, width)
        page.mouse.down()
        page.mouse.up()

    frame.click('#room')
    frame.locator('#orbit').wait_for()
    tick = frame.evaluate('lab.tick')
    page.wait_for_timeout(950)
    assert not errors, errors
    page.screenshot(path=out/'theatre.png')
    frame.eval_on_selector('#orbit', "(s)=>{s.value=-20;s.dispatchEvent(new Event('input'))}")
    page.wait_for_timeout(550)
    assert frame.evaluate('lab.tick') > tick
    assert frame.inner_text('#source') == 'DEMO SIGNALS'
    frame.click('#pause')
    frozen = frame.evaluate('lab.tick')
    page.wait_for_timeout(450)
    assert frame.evaluate('lab.tick') == frozen
    frame.click('#pause')
    frame.click('#room')
    rect = frame.locator('canvas').bounding_box()
    move(-12, 9)
    page.mouse.down()
    move(-12, 23)
    page.mouse.up()
    click(-34, 20)
    assert frame.evaluate('lab.stats.stops===1 && lab.tips[1][0]>-34')
    frame.click('#free')
    click(-8, 3)
    for _ in range(60):
        if frame.evaluate('lab.stats.tearMM > 1 && lab.stats.removedFaces > 0'):
            break
        page.wait_for_timeout(180)
    else:
        raise AssertionError(frame.evaluate('lab.stats'))
    print('PASS live room switch and pause, surface tear and shift', frame.evaluate('lab.stats.peakShift'))
    frame.click('#free')
    frame.click('#inspect')
    page.wait_for_timeout(550)
    assert frame.evaluate('lab.organShift > 1')
    frame.click('#inspect')
    page.click('#finish')
    assert 'tear' in page.inner_text('#details')
    page.click('#close')
    page.click('#closure')
    frame = page.frames[1]
    frame.check('#manualDepth')
    rect = frame.locator('canvas').bounding_box()
    frame.eval_on_selector('#needle', "(s)=>{s.value=6;s.dispatchEvent(new Event('input'))}")
    click(-18, 6, 96)
    assert 'Depth miss' in frame.inner_text('#info')
    page.screenshot(path=out/'needle.png')
    for x, value in zip((-18, -6, 6, 18), (2, 4, 6, 3)):
        frame.eval_on_selector('#needle', "(s,v)=>{s.value=v;s.dispatchEvent(new Event('input'))}", value)
        click(x, 6, 96)
        click(x, -6, 96)
    assert 'Loop 1' in frame.inner_text('#task')
    page.click('#finish')
    assert '1 depth misses' in page.inner_text('#details')
    with page.expect_download() as export:
        page.click('#download')
    export.value.save_as(out/'depth-session.json')
    stats = json.loads((out/'depth-session.json').read_text())['anatomy']
    assert stats['depths'] == [2,2,4,4,6,6,3,3]
    assert not errors, errors
    print('PASS rejected depth, eight manual placements and report')
    browser.close()
