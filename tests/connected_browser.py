"""End-to-end loopback test with real SOFA and Pulse. Run in a network namespace."""
from pathlib import Path
import subprocess
import sys
import signal
import json
from playwright.sync_api import sync_playwright

out=Path('out/results52')
records=Path('out/anatomy')
existing=set(records.glob('*/frames.jsonl'))
host=subprocess.Popen([sys.executable,'-u','build/scripts/anatomy.py'],stdout=subprocess.PIPE,text=True)
try:
    url=host.stdout.readline().strip()
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True,
            args=['--disable-dev-shm-usage','--enable-unsafe-swiftshader'])
        page=browser.new_page(viewport={'width':1320,'height':1040})
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('console',lambda msg:print(msg.text[:200]) if msg.type=='error' else None)
        page.goto(url)
        assert page.request.post(url,data={'op':'start','mode':'liver'}).status==403
        page.click('#setup summary')
        page.select_option('#course','recheck')
        page.check('#manual')
        page.click('#renal')
        page.locator('iframe').wait_for(timeout=65000)
        frame=page.frames[1]
        frame.get_by_text('SOFA ',exact=False).first.wait_for(timeout=30000)
        def until(expr):
            for _ in range(500):
                if frame.evaluate(expr):
                    return
                assert not errors and 'stopped' not in frame.inner_text('#engine'),errors
                page.wait_for_timeout(120)
            raise AssertionError((expr,frame.inner_text('#task'),frame.inner_text('#courseStatus')))
        print('Connected',frame.inner_text('#engine'))
        frame.select_option('#bite','1')
        frame.evaluate('lab.grasp();lab.move(0,...lab.guide);lab.equip("shears");lab.move(1,...lab.target);lab.cut()')
        until('lab.stats.depthStops===1')
        assert frame.evaluate('lab.seam.cut===1 && !lab.count')
        page.screenshot(path=out/'depth.png')
        frame.select_option('#bite','3')
        for link in range(1,10):
            frame.evaluate('lab.equip("shears");lab.move(1,...lab.target);lab.cut()')
            until(f'lab.count==={link}')
            print('Released',link)
            if link!=4:
                continue
            for cycle in range(2):
                until('lab.wound && lab.volume>0')
                if cycle:
                    page.screenshot(path=out/'return.png')
                frame.evaluate('lab.equip("pad");lab.move(1,...lab.wound);lab.pressing=true')
                until('lab.stabilized')
                frame.evaluate('lab.equip("bipolar");lab.energy=true')
                until('!lab.wound')
                frame.evaluate('lab.equip("suction");lab.aspirate()')
                until('lab.stats.recurrences===1' if not cycle else 'lab.stats.verified===1')
                print('Recovery',cycle+1,frame.inner_text('#engine'))
        until("document.querySelector('canvas').dataset.separated==='162'")
        frame.evaluate('lab.grasp()')
        until('lab.done && lab.stats.completed')
        page.click('#finish')
        assert 'Bonds 162/162' in page.inner_text('#details')
        with page.expect_download() as event:
            page.click('#download')
        event.value.save_as(out/'renal-recheck.json')
        assert not errors,errors
        browser.close()
finally:
    host.send_signal(signal.SIGINT)
    host.wait(timeout=20)
record, = set(records.glob('*/frames.jsonl')) - existing
frames=[json.loads(line) for line in record.read_text().splitlines()]
stats=json.loads((out/'renal-recheck.json').read_text())['anatomy']
assert stats['monitorSource']=='Pulse' and stats['separated']==162 and stats['seals']==2
assert stats['recurrences']==stats['verified']==stats['depthStops']==1
assert all(f['tick']==i+1 and len(f['um'])==187 for i,f in enumerate(frames))
assert frames[stats['live']['tick']-1]['pulse']==stats['live']['pulse']
for t,sys_bp,dia,*_ in stats['flowTrace']:
    assert frames[round(t*50)-1]['pulse'][2:4]==[sys_bp,dia]
bursts=sum(f['level']>0 and frames[i-1]['level']==0 for i,f in enumerate(frames) if i)
assert bursts==2 and stats['live']['lossML']>0
(out/'frames.jsonl').write_bytes(record.read_bytes())
print('PASS two connected bleeding episodes, 162 bonds and',len(frames),'frames')
