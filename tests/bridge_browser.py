"""End-to-end loopback test with real SOFA and Pulse. Run in a network namespace."""
from pathlib import Path
import subprocess
import sys
import signal
import json
from playwright.sync_api import sync_playwright

out=Path('out/results51')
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
        page.add_init_script('''const originalFetch=window.fetch;
            window.wire=[];
            window.fetch=async (...args)=>{
                const response=await originalFetch(...args);
                if(response.ok && args[1]?.method==='POST'){
                    const data=await response.clone().text();
                    if(JSON.parse(data).tick)window.wire.push(data);
                }
                return response;
            }''')
        page.goto(url)
        assert page.request.post(url,data={'op':'start','mode':'liver'}).status==403
        assert page.locator('#scenario').is_disabled()
        page.click('#liver')
        page.locator('iframe').wait_for(timeout=65000)
        frame=page.frames[1]
        frame.get_by_text('SOFA ',exact=False).first.wait_for(timeout=30000)
        assert not frame.is_visible('#events') and not frame.evaluate("lab.inject('combined')")
        print('Connected',frame.inner_text('#engine'),errors)
        rect=frame.locator('canvas').bounding_box()
        def xy(x,y):
            return rect['x']+(x+47)*rect['width']/94,rect['y']+(30-y)*rect['height']/60
        def drag(a,b):
            page.mouse.move(*xy(*a))
            page.mouse.down()
            page.mouse.move(*xy(*b),steps=5)
            page.mouse.up()
        drag((-12,9),(-12,20))
        frame.click('#free')
        drag((-7,6),(13,6))
        page.wait_for_timeout(750)
        print('Free cut',frame.evaluate('lab.stats.removedFaces'))
        assert frame.evaluate('lab.stats.removedFaces>10')
        page.mouse.click(*xy(-4,-8))
        frame.locator('#seal').wait_for()
        page.wait_for_timeout(650)
        page.screenshot(path=out/'live.png')
        frame.locator('#seal').hover()
        page.mouse.down()
        frame.locator('#seal').wait_for(state='hidden',timeout=120000)
        page.mouse.up()
        page.wait_for_timeout(500)
        print('Sealed',frame.inner_text('#engine'))
        page.click('#finish')
        with page.expect_download() as event:
            page.click('#download')
        event.value.save_as(out/'trial.json')
        stats=json.loads((out/'trial.json').read_text())['anatomy']
        assert stats['monitorSource']=='Pulse' and len(stats['vitals']) > 1
        assert stats['lastVitals'][1:5] == stats['live']['pulse'][:4]
        assert stats['lastVitals'][5] == stats['live']['pulse'][4]*100
        assert stats['seals']==1 and stats['live']['lossML']>0 and stats['live']['peakN']>0
        page.click('#close')
        page.click('#instructor')
        page.click('#summary button.row')
        page.click('#playRun')
        page.wait_for_timeout(350)
        assert 0<float(page.input_value('#seekRun'))<1.5
        page.click('#playRun')
        page.eval_on_selector('#seekRun',"(s)=>{s.value=s.max;s.dispatchEvent(new Event('input'))}")
        assert page.get_attribute('#incision','d')
        page.locator('dialog').screenshot(path=out/'replay.png')
        page.click('#close')
        page.set_input_files('#runFile',out/'trial.json')
        page.get_by_text('Liver · Linear release · Imported').wait_for()
        assert not errors,errors
        print('PASS host, cutting, FEM feedback, blood loss, cautery, instructor review and replay')
        wire=page.evaluate('window.wire')
        browser.close()
finally:
    host.send_signal(signal.SIGINT)
    host.wait(timeout=20)

# Compare against the worker log from this run, including the unsampled final tick.
record, = set(records.glob('*/frames.jsonl')) - existing
frames=[json.loads(line) for line in record.read_text().splitlines()]
assert all(row['tick']==i+1 and len(row['um'])==187 for i,row in enumerate(frames))
assert stats['scenario']=='none'
assert frames[stats['live']['tick']-1]['pulse']==stats['live']['pulse']
for sample in stats['vitals']+[stats['lastVitals']]:
    tick=round(sample[0]*50)
    assert 1<=tick<=len(frames)
    pulse=frames[tick-1]['pulse']
    assert pulse[:4]==sample[1:5] and pulse[4]*100==sample[5]
(out/'frames.jsonl').write_bytes(record.read_bytes())
print('PASS',len(frames),'consecutive frames,',len(stats['vitals']),'trend samples and final Pulse reading')

assert len(wire)==len(frames)
patches=unchanged=raw=0
heights=None
for data,frame in zip(wire,frames):
    msg=json.loads(data)
    assert msg['tick']==frame['tick']
    if 'patch' in msg:
        assert msg.pop('base')==frame['tick']-1
        patch=msg.pop('patch')
        patches+=1
        unchanged+=int(not patch)
        for i,v in zip(patch[::2],patch[1::2]):
            heights[i]=v
        msg['um']=heights
    else:
        heights=msg['um']
    assert all(frame[k]==v for k,v in msg.items())
    raw+=len(json.dumps(msg,separators=(',',':')))
assert patches and unchanged
print('PASS wire reconstruction',patches,'patches',unchanged,'unchanged',sum(map(len,wire)),'bytes vs',raw,'compact full bytes')
