"""Exercise changing traction, nine layer separations and a leak on the offline model."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path('out/results55')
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
    page.check('#layered')
    page.select_option('#scenario','loss')
    page.click('#renal')
    frame=page.frames[1]
    frame.locator('canvas[data-renders]').wait_for()
    def move(x,y):
        r=frame.locator('canvas').bounding_box()
        page.mouse.move(r['x']+r['width']*(.5+x/94),r['y']+r['height']*(.5-y/60))
    def until(condition):
        for _ in range(300):
            if frame.evaluate(condition):
                return
            page.wait_for_timeout(100)
        raise AssertionError(condition)
    for i,site in enumerate(frame.evaluate('lab.sites')):
        if i%3==0:
            move(*frame.evaluate('lab.held ? lab.tips[0] : lab.anchor'))
            page.mouse.down()
            move(*frame.evaluate('lab.guide'))
            page.mouse.up()
            assert frame.evaluate('lab.ready')
        frame.select_option('#tool','probe')
        move(*site)
        page.mouse.down()
        until(f'lab.stats.layers === {i+1}')
        page.mouse.up()
        frame.select_option('#tool','shears')
        move(*site)
        page.mouse.down()
        page.mouse.up()
        assert frame.evaluate('lab.count')==i+1
        print('Opened and cut',i+1)
        if i==2:
            until('lab.stats.alarms.length===2')
            frame.get_by_text('High HR · active',exact=True).wait_for()
            assert 'Low systolic' in frame.inner_text('#warning')
            page.screenshot(path=out/'complication.png')
            frame.click('#ack')
            frame.click('#ack')
            frame.locator('#seal').hover()
            page.mouse.down()
            until('!lab.wound')
            page.mouse.up()
            until('lab.stats.alarms.every(a=>a.end!==null)')
        if i==5:
            page.screenshot(path=out/'dissection.png')
    move(*frame.evaluate('lab.tips[0]'))
    page.mouse.down()
    page.mouse.up()
    assert frame.evaluate('lab.done')
    page.click('#finish')
    assert 'Layers opened 9/9' in page.inner_text('#details')
    with page.expect_download() as event:
        page.click('#download')
    event.value.save_as(out/'dissection.json')
    with (out/'dissection.json').open() as file:
        s=json.load(file)['anatomy']
    assert s['completed'] and s['layers']==9 and s['pairedTicks']==180
    assert all(a['end']>a['ack'] for a in s['alarms'])
    page.click('#close')
    page.click('#instructor')
    with page.expect_download() as event:
        page.click('#courseCSV')
    event.value.save_as(out/'review.csv')
    import csv
    with (out/'review.csv').open() as file:
        row=next(csv.DictReader(file))
    assert row['layers_opened']=='9' and row['paired_seconds']=='3.6'
    assert row['alarms']=='2' and row['unacknowledged']=='0'
    assert not errors,errors
    print('PASS bimanual drill, leak, recovery and report')
    browser.close()
