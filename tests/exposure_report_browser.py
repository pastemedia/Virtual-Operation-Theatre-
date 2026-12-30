"""Review the completed exposure fixture recorded by recovery_browser.py."""
from pathlib import Path
import csv
from playwright.sync_api import sync_playwright

out=Path('out/results54')
with (out/'renal-exposure.csv').open() as stream:
    score=next(csv.DictReader(stream))['practice_score']
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True)
    page=browser.new_page(viewport={'width':1360,'height':1040})
    page.route('**/*',lambda route:route.fulfill(path=out/'dashboard.html',content_type='text/html')
               if route.request.url=='https://omega.test/' else route.abort())
    page.goto('https://omega.test/')
    page.set_input_files('#runFile',out/'renal-exposure.json')
    page.locator('#report').wait_for()
    assert page.locator("#report").evaluate("e=>e.scrollTop") == 0
    details=page.inner_text('#details')
    assert 'Leak at link 4' in details and 'Links 3 + 7' not in details
    assert 'Practice score '+score+'/100' in details
    assert '/40 · field ' in details and '/30 · handling ' in details
    page.locator('#report').screenshot(path=out/'score.png')
    print('PASS instructor breakdown matches CSV and imported JSON',score)
    browser.close()
