"""Exercise offline emergency controls, pause, repeat loss, saved reports and exports."""
import csv
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path('out/results55')
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium', headless=True,
                                 args=['--enable-unsafe-swiftshader', '--disable-dev-shm-usage'])
    page = browser.new_page(viewport={'width': 1360, 'height': 1060}, device_scale_factor=.65)
    page.set_default_timeout(15000)
    errors = []
    page.on('pageerror', lambda err: errors.append(str(err)[:180]))
    page.route('**/*', lambda route: route.fulfill(path=out/'dashboard.html', content_type='text/html')
               if route.request.url == 'https://omega.test/' else route.abort())
    page.goto('https://omega.test/')
    for mode in ('renal', 'liver'):
        page.select_option('#caseOrgan', mode)
        page.click('#emergency')
        f = page.frames[1]
        f.locator('canvas[data-renders]').wait_for()
        def wait(expr):
            for _ in range(90):
                if f.evaluate(expr):
                    return
                page.wait_for_timeout(130)
            raise AssertionError((expr, errors, f.evaluate('lab.stats.emergency')))
        def hold(name, expr):
            for _ in range(4):
                f.locator('#'+name).hover()
                page.mouse.down()
                try:
                    active = 'lab.pressing' if name == 'pressure' else 'lab.suction'
                    if f.evaluate(f'({expr}) || {active}'):
                        wait(expr)
                        print(mode, name, f.evaluate('lab.tick'))
                        return
                finally:
                    page.mouse.up()
            raise AssertionError(name)
        f.click('#trigger')
        if mode == 'renal':
            f.click('#escalate')
            f.click('#defer')
            f.click('#pause')
            tick = f.evaluate('lab.tick')
            page.wait_for_timeout(320)
            assert f.evaluate('lab.tick') == tick and f.is_disabled('#callTeam')
            f.click('#pause')
            wait('lab.stats.emergency.oxygen>.7')
            page.screenshot(path=out/'emergency.png')
        if mode == 'liver':
            f.eval_on_selector('#callTeam', 'button=>button.click()')
        else:
            f.click('#callTeam')
        hold('pressure', '!lab.wound')
        escalated = f.evaluate('!!lab.stats.emergency.escalation')
        if escalated:
            wait('lab.stats.emergency.returned!==null')
            hold('pressure', '!lab.wound')
        hold('aspirate', '!lab.volume')
        wait('lab.done')
        page.click('#finish')
        assert 'Stable for 2 s' in page.inner_text('#details'), errors
        page.screenshot(path=out/(mode+'-response.png'))
        with page.expect_download() as download:
            page.click('#download')
        path = out/(mode+'-response.json')
        download.value.save_as(path)
        run = json.loads(path.read_text())
        e = run['anatomy']['emergency']
        assert len(e['controlled']) == (2 if escalated else 1)
        assert e['stable'] == 100 and e['score'] is not None and not run['anatomy']['completed']
        print('PASS', mode, e['score'], e['decisions'])
        page.click('#close')
    page.reload()
    page.click('#instructor')
    with page.expect_download() as download:
        page.click('#courseCSV')
    download.value.save_as(out/'emergency.csv')
    with (out/'emergency.csv').open() as stream:
        rows = list(csv.DictReader(stream))
    assert len(rows) == 2 and all(row['emergency_status'] == 'stable' for row in rows)
    assert not errors, errors
    print('PASS persisted instructor CSV')
    browser.close()
