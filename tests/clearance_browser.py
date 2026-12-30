"""Check field clearance and anatomy inspection with pointer events."""
import json
from pathlib import Path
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
    page.click('#setup summary')
    page.check('#manual')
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

    frame.click('#inspect')
    tick = frame.evaluate('lab.tick')
    frame.eval_on_selector('#yaw', "(s)=>{s.value=-22;s.dispatchEvent(new Event('input'))}")
    page.wait_for_timeout(600)
    page.screenshot(path=out/'inspect.png')
    assert frame.evaluate('lab.tick') == tick
    frame.click('#inspect')
    move(-12, 9)
    page.mouse.down()
    move(-12, 20)
    page.mouse.up()

    def hold(button):
        frame.hover(button)
        page.mouse.down()
        frame.locator(button).wait_for(state='hidden', timeout=45000)
        page.mouse.up()

    for i, point in enumerate(frame.evaluate('lab.sites'), 1):
        click(*point)
        assert frame.evaluate('lab.count') == i
        if i in (3, 7):
            frame.locator('#seal').wait_for()
            frame.select_option('#tool', 'bipolar')
            hold('#seal')
            assert frame.evaluate('lab.clearing')
            frame.select_option('#tool', 'suction')
            if i == 3:
                page.screenshot(path=out/'suction.png')
            hold('#aspirate')
            frame.select_option('#tool', 'shears')
            print('PASS cleared after link', i)
    click(-12, 20)
    assert frame.evaluate('lab.done')
    page.click('#finish')
    assert '2 cleared' in page.inner_text('#details')
    with page.expect_download() as d:
        page.click('#download')
    d.value.save_as(out/'clearance.json')
    stats = json.loads((out/'clearance.json').read_text())['anatomy']
    assert stats['pool'] == 0 and stats['evacuated'] > 0 and stats['clears'] == 2
    assert abs(stats['evacuated'] + stats['spill'] - stats['lossIndex']) < 1e-7
    assert not errors, errors
    print('PASS paused inspection, two stages, pool balance and export')
    browser.close()
