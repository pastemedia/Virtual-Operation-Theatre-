"""Drive a real browser and both Linux workers through the loopback anatomy host."""
from http.server import HTTPServer
import json
from pathlib import Path
import secrets
import sys
from threading import Thread

from playwright.sync_api import sync_playwright


def until(frame, condition):
    for _ in range(500):
        if frame.evaluate(condition):
            return
        frame.page.wait_for_timeout(150)
    raise AssertionError((condition, frame.inner_text('#engine')))


root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root/'build/scripts'))
from anatomy import Handler

out = root/'out/results53'
with HTTPServer(('127.0.0.1', 0), Handler) as host, sync_playwright() as pw:
    host.host = '127.0.0.1:'+str(host.server_port)
    host.path = '/'+secrets.token_urlsafe(24)
    host.page = (out/'dashboard.html').read_bytes()
    host.trial = None
    thread = Thread(target=host.serve_forever, daemon=True)
    thread.start()
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True,
        args=['--disable-dev-shm-usage','--enable-unsafe-swiftshader'])
    try:
        page = browser.new_page(viewport={'width':1320,'height':960})
        errors = []
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.set_default_timeout(90000)
        page.goto('http://'+host.host+host.path)
        page.click('#continuous')
        page.frame_locator('iframe').locator('#landmarkHint').wait_for()
        frame = page.frames[1]
        folder = host.trial.folder
        def xy(x,y):
            box = frame.locator('canvas').bounding_box()
            return box['x']+(x+47)*box['width']/94,box['y']+(30-y)*box['height']/60
        for p in [(31,-19),(39,0),(39,6)]:
            page.mouse.click(*xy(*p))
        frame.click('#inspect')
        until(frame,"lab.stats.monitorSource==='Pulse'")
        page.mouse.move(*xy(-12,9))
        page.mouse.down()
        page.mouse.move(*xy(-12,20))
        page.mouse.up()
        assert frame.evaluate('lab.ready')
        page.mouse.click(*xy(13,9))
        until(frame,"lab.stats.circulation.phase==='Active loss' && lab.stats.live.lossML>.08")
        print('PASS browser observed live leak')
        frame.locator('#pressure').hover()
        page.mouse.down()
        until(frame,"lab.stats.circulation.phase==='Pressure'")
        until(frame,"lab.press>=15")
        assert frame.inner_text('#bloodState')=='Pressure'
        page.screenshot(path=out/'live-pressure.png')
        frame.locator('#pressure').wait_for(state='hidden')
        page.mouse.up()
        until(frame,"lab.stats.circulation.phase==='Source closed'")
        until(frame,"lab.stats.circulation.trace.filter(p=>p[1]===0 && p[3]>0).length>=3")
        frame.click('#pause')
        assert not errors,errors
        page.click('#finish')
        assert 'Pulse loss' in page.inner_text('#details')
        with page.expect_download() as dl:
            page.click('#download')
        dl.value.save_as(out/'live-run.json')
        run=json.loads((out/'live-run.json').read_text())
        rows=[json.loads(row) for row in (folder/'frames.jsonl').read_text().splitlines()]
        # Retain only the channels needed to audit the monitor and compression gate.
        keys=['tick','requested','applied','force','tips','pulse']
        audit=[{k:r[k] for k in keys} for r in rows]
        (out/'live-observations.json').write_text(json.dumps(audit))
        assert run['anatomy']['circulation']['source']=='Pulse'
        print('PASS real SOFA and Pulse',len(rows),'windows',rows[-1]['pulse'][-1],'mL')
    finally:
        browser.close()
        host.shutdown()
        thread.join()
        if host.trial:
            host.trial.close()
