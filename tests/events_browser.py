"""Check section geometry, pause, instructor controls and recovery."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path('out/results53')
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium', headless=True,
        args=['--disable-dev-shm-usage', '--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width':1360, 'height':1000})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('**/*', lambda route: route.fulfill(path=out/'dashboard.html', content_type='text/html')
               if route.request.url=='https://omega.test/' else route.abort())
    page.goto('https://omega.test/')
    page.click('#renal')
    f=page.frames[1]
    f.locator('canvas[data-renders]').wait_for()
    def until(expr):
        for _ in range(400):
            if f.evaluate(expr):
                return
            page.wait_for_timeout(100)
        raise AssertionError(expr)
    f.click('#inspect')
    frozen=f.evaluate('lab.tick')
    f.check('#sectionMode')
    page.wait_for_timeout(700)
    print('Section paths',f.locator('#slice path[fill-rule]').count(),errors)
    until("document.querySelectorAll('#slice path[fill-rule]').length>1")
    page.screenshot(path=out/'section.png')
    first=f.inner_html('#slice')
    for control,value in [('sectionDepth',2.25),('yaw',26)]:
        f.eval_on_selector('#'+control,'(e,v)=>{e.value=v;e.dispatchEvent(new Event("input"))}',value)
        page.wait_for_timeout(600)
        assert f.inner_html('#slice')!=first
        first=f.inner_html('#slice')
    assert frozen==f.evaluate('lab.tick')
    f.click('#inspect')
    assert not f.is_visible('#slice')
    print('PASS section geometry, depth, rotation and paused clock')
    f.click('#events summary')
    f.click('#combinedEvent')
    until('lab.stats.alarms.length===3')
    assert f.is_disabled('#leakEvent')
    f.click('#pause')
    page.screenshot(path=out/'events.png')
    assert f.is_disabled('#ack')
    f.click('#pause')
    for _ in range(3):
        f.click('#ack')
    f.locator('#seal').hover()
    page.mouse.down()
    until('!lab.wound')
    page.mouse.up()
    until('!lab.challenge && lab.stats.alarms.every(a=>a.end!==null)')
    page.click('#finish')
    assert 'Instructor · combined' in page.inner_text('#details')
    with page.expect_download() as event:
        page.click('#download')
    event.value.save_as(out/'events.json')
    page.click('#close')
    page.click('#instructor')
    with page.expect_download() as event:
        page.click('#courseCSV')
    event.value.save_as(out/'review.csv')
    assert not errors,errors
    import csv
    with (out/'review.csv').open() as file:
        row=next(csv.DictReader(file))
    assert [row[key] for key in ('sections','instructor_events','alarms','unacknowledged')]==['1','1','3','0']
    print('PASS combined event, three alerts, recovery and exports')
    browser.close()
