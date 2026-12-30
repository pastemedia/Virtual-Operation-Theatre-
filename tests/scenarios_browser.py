"""Manual instrument exchange, course progression, and a failed and repeated load check."""
import math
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
    page.select_option('#leak', '3')
    page.check('#proof')
    page.click('#liver')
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

    move(-12, 9)
    page.mouse.down()
    move(-12, 20)
    page.mouse.up()
    sites = frame.evaluate('lab.sites')
    for site in sites[:3]:
        click(*site)
    frame.locator('#pressure').wait_for()
    frame.click('#pressure')
    assert frame.evaluate('lab.stats.wrongTool===1 && lab.press===0')
    frame.select_option('#tool', 'pad')
    frame.hover('#pressure')
    page.mouse.down()
    frame.locator('#pressure').wait_for(state='hidden')
    page.mouse.up()
    click(*sites[3])
    assert frame.evaluate('lab.count===3 && lab.stats.wrongTool===2')
    frame.select_option('#tool', 'shears')
    for site in sites[3:]:
        click(*site)
    click(-12, 20)
    assert frame.evaluate('lab.done && lab.stats.induced===1')
    page.click('#finish')
    assert '2 wrong tool' in page.inner_text('#details')
    page.click('#nextRun')
    page.frame_locator('iframe').locator('#depth').wait_for()
    page.click('#finish')
    page.click('#close')
    print('PASS manual interlocks, recovery, next exercise')
    page.click('#closure')
    frame = page.frames[1]
    frame.get_by_text('Place stitch 1').wait_for()
    rect = frame.locator('canvas').bounding_box()
    for x in (-18, -6, 6, 18):
        for y in (6, -6):
            click(x, y, 96)
    for i, sign in enumerate([1, -1, -1]):
        move(10, 0, 96)
        page.mouse.down()
        for j in range(1, 15):
            a = j*sign*math.pi/7
            move(10*math.cos(a), 10*math.sin(a), 96)
        move(19, 0, 96)
        page.mouse.up()
        if i:
            frame.eval_on_selector('#takeup', "(e,v)=>{e.value=v;e.dispatchEvent(new Event('input'))}", 60)
            frame.eval_on_selector('#balance', "(e,v)=>{e.value=v;e.dispatchEvent(new Event('input'))}", 90 if i==1 else 50)
            if i==1:
                page.wait_for_timeout(450)
                page.screenshot(path=out/'tails.png')
            frame.click('#proof')
            if i == 1:
                assert 'Slip' in frame.inner_text('#info')
                page.screenshot(path=out/'slip.png')
    assert frame.inner_text('#phase') == 'COMPLETE'
    page.click('#finish')
    assert 'Load checks 2 · slips 1' in page.inner_text('#details')
    page.click('#close')
    page.click('#instructor')
    page.select_option('#limit', '30')
    assert 'slip' in page.inner_text('#summary') and 'tool' in page.inner_text('#summary')
    page.locator('#summary').screenshot(path=out/'assessment.png')
    with page.expect_download() as export:
        page.click('#courseCSV')
    export.value.save_as(out/'scenarios.csv')
    assert not errors, errors
    print('PASS slip, retry, instructor flags and CSV')
    browser.close()
