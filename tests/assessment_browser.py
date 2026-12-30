"""Paired inspection, vessel interaction, half-depth resolution and staged holds."""
import csv
import math
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path('out/results54')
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
    page.check('#fine')
    page.check('#assessment')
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

    frame.click('#inspect')
    frame.click('#pair')
    page.wait_for_timeout(500)
    page.screenshot(path=out/'paired.png')
    for x in (-22,22,-22):
        click(x,0)
    print(frame.inner_text('#pairPrompt'),errors)
    assert frame.evaluate('lab.stats.organsIdentified===2 && lab.stats.organAttempts===3')
    frame.click('#inspect')
    move(-12,9)
    page.mouse.down()
    move(-12,20)
    page.mouse.up()
    click(7,-4)
    assert frame.evaluate('lab.stats.branchHits===1 && lab.stats.accuracy===0 && lab.stats.activeBleed')
    page.click('#finish')
    assert 'Branch contacts 1' in page.inner_text('#details')
    page.click('#close')
    page.click('#volume')
    frame=page.frames[1]
    frame.locator('#depth').wait_for()
    assert '0.5 mm' in frame.inner_text('#tag')
    assert frame.is_visible('#deflection')
    frame.eval_on_selector('#depth', "(e)=>{e.value=5.5;e.dispatchEvent(new Event('input'))}")
    assert frame.inner_text('#amount')=='5.5 mm'
    rect=frame.locator('canvas').bounding_box()
    move(0,-22,96)
    page.mouse.down()
    move(0,22,96)
    page.mouse.up()
    page.click('#finish')
    assert '374 of 20000 mm³' in page.inner_text('#details')
    page.click('#close')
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
            frame.eval_on_selector('#takeup', "(e,v)=>{e.value=v;e.dispatchEvent(new Event('input'))}", 60 if i==1 else 70)
            for stage in ('1.10','1.45','1.90'):
                assert not frame.is_visible('#deflection')
                assert stage in frame.inner_text('#proof')
                if i==2 and stage=='1.90':
                    page.screenshot(path=out/'stages.png')
                frame.click('#proof')
            if i==1:
                assert 'Slip' in frame.inner_text('#info')
    assert frame.inner_text('#phase') == 'COMPLETE'
    page.click('#finish')
    assert 'Load checks 6 · slips 1' in page.inner_text('#details')
    page.click('#close')
    page.click('#instructor')
    with page.expect_download() as export:
        page.click('#courseCSV')
    export.value.save_as(out/'advanced.csv')
    with (out/'advanced.csv').open() as f:
        rows=list(csv.DictReader(f))
    assert any(r['branch_hits']=='1' and r['organs_identified']=='2' for r in rows)
    assert any(r['layer_mm']=='0.5' and float(r['removed_mm3'])>0 for r in rows)
    assert any(r['stages_passed']=='3' and r['loop_slips']=='1' for r in rows)
    assert not errors,errors
    print('PASS paired anatomy, branch contact, half layers, staged slip and recovery, CSV')
    browser.close()
