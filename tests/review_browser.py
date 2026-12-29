"""Read exported v1.9 trial fixtures into a fresh local browser profile and check the course CSV."""
import csv
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path('out/results52')
cases = ['monitor', 'fracture', 'closure', 'clearance', 'trial']
runs = [json.loads((out / (name+'.json')).read_text()) for name in cases]
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium', headless=True)
    page = browser.new_page()
    page.route('**/*', lambda route: route.fulfill(path=out/'dashboard.html', content_type='text/html')
               if route.request.url == 'https://omega.test/' else route.abort())
    page.goto('https://omega.test/')
    page.evaluate("runs => localStorage.setItem('omega.practice.v1',JSON.stringify(runs))", runs)
    page.reload()
    page.click('#instructor')
    with page.expect_download() as event:
        page.click('#courseCSV')
    event.value.save_as(out/'review.csv')
    browser.close()

with (out/'review.csv').open() as file:
    rows = list(csv.DictReader(file))
assert len(rows) == len(cases)
assert all(None not in row and None not in row.values() for row in rows)
assert float(rows[0]['probe_peak_mm']) > 2 and float(rows[0]['probe_seconds']) > 0
assert rows[0]['alarms'] == '1' and rows[0]['unacknowledged'] == '0'
assert rows[1]['plane_deg'] == '90' and rows[1]['fractured_mm3'] == '240'
assert rows[-1]['runtime'] == 'live'
print('PASS five trial exports, alert counts, probe travel, cut plane and runtime')
