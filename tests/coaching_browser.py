"""Use the recurrent-flow export from connected_browser.py or recovery_browser.py renal recheck."""
from pathlib import Path
import json, csv
from playwright.sync_api import sync_playwright, expect

out=Path('out/results54')
source=out/'renal-recheck.json'
session=json.loads(source.read_text())
events=session['anatomy']['events']
at=next(e['s'] for e in events if e['name']=='Flow returned')
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True)
    page=browser.new_page(viewport={'width':1360,'height':1040})
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('**/*',lambda route:route.fulfill(path=out/'dashboard.html',content_type='text/html')
               if route.request.url=='https://omega.test/' else route.abort())
    page.goto('https://omega.test/')
    page.set_input_files('#runFile',source)
    page.locator('#report').wait_for()
    assert 'Strips 54/54' in page.inner_text('#details')
    assert page.is_disabled('#previousCue')
    for _ in range(20):
        if 'Flow returned' in page.inner_text('#feedbackCue'):
            break
        page.click('#nextCue')
    else:
        raise AssertionError('missing return cue')
    assert abs(float(page.input_value('#seekRun'))-at)<.021
    assert 'strips 24/54' in page.inner_text('#flowReadout')
    assert 'bonds 72/162' in page.inner_text('#flowReadout')
    page.click('#previousCue')
    assert float(page.input_value('#seekRun'))<at
    page.click('#nextCue')
    page.select_option('#speedRun','2')
    page.click('#reviewCue')
    assert float(page.input_value('#seekRun'))<at
    expect(page.locator("#playRun")).to_have_text("Play")
    assert abs(float(page.input_value('#seekRun'))-at-1.5)<.021
    page.locator('#report').screenshot(path=out/'coaching.png')
    # Exercise instructor export with the same run in an isolated practice slot.
    page.evaluate("r=>localStorage.setItem('omega.practice.v1',JSON.stringify([r]))",session)
    page.reload()
    page.click('#instructor')
    with page.expect_download() as download:
        page.click('#courseCSV')
    path=out/'renal-recheck.csv'
    download.value.save_as(path)
    with path.open() as stream:
        row,=csv.DictReader(stream)
    stats=session['anatomy']
    assert row['separated_bonds']=='162' and row['depth_stops']==str(stats['depthStops'])
    assert float(row['peak_gap_mm'])==stats['peakGap']
    assert float(row['return_response_s'])==stats['responseTicks']/50
    print('PASS synchronized instructor CSV',row['runtime'],row['separated_bonds'],row['return_response_s'])
    assert not errors,errors
    print('PASS previous, next, replay at double speed, three-second stop and synchronized strip count')
    browser.close()
