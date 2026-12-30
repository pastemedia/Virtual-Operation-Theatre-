"""Replay a previously exported live run with no running engines."""
from pathlib import Path
import json
from playwright.sync_api import sync_playwright

out=Path('out/results55')
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True,
        args=['--disable-dev-shm-usage','--enable-unsafe-swiftshader'])
    page=browser.new_page(viewport={'width':1320,'height':960})
    errors=[]
    page.on('pageerror',lambda err:errors.append(str(err)))
    page.route('**/*',lambda r:r.fulfill(path=out/'dashboard.html',content_type='text/html')
               if r.request.url=='https://omega.test/' else r.abort())
    page.goto('https://omega.test/')
    file=out/'live-run.json'
    page.set_input_files('#runFile',file)
    page.locator('#report').wait_for()
    rows=json.loads(file.read_text())['anatomy']['circulation']['trace']
    for t,level,force,loss,*rest in rows:
        page.eval_on_selector('#seekRun',"(e,t)=>{e.value=t;e.dispatchEvent(new Event('input'))}",t)
        s=page.inner_text('#flowReadout')
        assert ['Closed','Pressure','Open'][level] in s
        assert f'{loss:.2f} mL' in s and f'{force:.3f} N' in s,s
    assert not errors,errors
    print('PASS offline playback matched',len(rows),'live observations')
    browser.close()
