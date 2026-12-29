"""Exercise the branching network, continuous contact, recovery and replay."""
from pathlib import Path
import json, sys, os
url=os.environ.get("OMEGA_TEST_URL")
organ=sys.argv[1] if len(sys.argv)>1 else "renal"
name="kidney" if organ=="renal" else "liver"
from playwright.sync_api import sync_playwright

out = Path('out/results50')
if url:name='live-'+name
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium', headless=True,
                                 args=['--disable-dev-shm-usage', '--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width': 1320, 'height': 960})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    if url:
        page.goto(url)
    else:
        page.route('**/*', lambda route: route.fulfill(path=out/'dashboard.html', content_type='text/html')
                   if route.request.url=='https://omega.test/' else route.abort())
        page.goto('https://omega.test/')
    page.click('#setup summary')
    page.select_option('#organLab',organ)
    page.click('#volume')
    page.locator('iframe').wait_for(timeout=75000)
    frame=page.frames[1]
    canvas=frame.locator('canvas')
    canvas.wait_for()
    if url:frame.get_by_text('PULSE HR',exact=False).first.wait_for(timeout=30000)
    import math
    def slider(key,n):
        frame.eval_on_selector('#'+key,"(e,v)=>{e.value=v;e.dispatchEvent(new Event('input'))}",n)
    slider('lamp',80)
    slider('leftJoint',25)
    slider('wrist',-20)
    slider('tilt',20)
    pitch=math.radians(20)
    def move(x,y):
        rect=canvas.bounding_box()
        page.mouse.move(rect['x']+(.5+x/96)*rect['width'],rect['y']+(.5-y/60)*rect['height'])
    def drag(a,b):
        move(*a)
        page.mouse.down()
        move(*b)
        page.mouse.up()
    def depth(n):
        frame.eval_on_selector('#depth',"(e,v)=>{e.value=v;e.dispatchEvent(new Event('input'))}",n)
    page.screenshot(path=out/(name+'.png'))
    depth(12)
    drag((0,-21),(0,21))
    print('After division',frame.inner_text('#flow'),errors)
    assert 'Open 2' in frame.inner_text('#flow') and frame.is_disabled('#grip')
    frame.click('#sealSite')
    rect=canvas.bounding_box()
    move(0,3.5)
    page.mouse.down()
    page.mouse.move(rect['x']+.6*rect['width'],rect['y']+.44*rect['height'])
    page.mouse.up()
    assert 'Open 2' in frame.inner_text('#flow'),frame.inner_text('#flow')
    page.screenshot(path=out/(name+'-injury.png'))
    for y,n in [(3.5,1),(-3.5,0)]:
        move(0,y)
        page.mouse.down()
        try:
            frame.get_by_text('Open '+str(n)+' · Flow').wait_for(timeout=65000)
        finally:
            page.mouse.up()
        print('Hold',frame.inner_text('#flow'),frame.inner_text('#monitor'))
    assert frame.is_disabled('#grip')
    frame.click('#wipe')
    frame.click('#irrigate')
    move(-.5,3.5*math.cos(pitch)+2.2*math.sin(pitch))
    page.mouse.down()
    page.mouse.up()
    assert 'Rinse 0.75' in frame.inner_text('#visibility')
    page.screenshot(path=out/(name+'-rinse.png'))
    frame.click('#drain')
    assert frame.locator('#controls .on').all_text_contents()==['Suction']
    page.screenshot(path=out/(name+'-suction.png'))
    for y,n in [(3.5,1),(-3.5,0)]:
        move(0,y)
        page.mouse.down()
        try:
            frame.locator(f'#thermal[data-pools="{n}"]').wait_for(timeout=85000)
        finally:
            page.mouse.up()
        print('Suction',frame.inner_text('#thermal'))
    frame.get_by_text('Move a piece outward').wait_for(timeout=65000)
    assert not frame.is_disabled('#grip')
    drag((10,0),(20,0))
    assert frame.inner_text('#phase')=='COMPLETE',errors
    page.click('#finish')
    with page.expect_download() as export:
        page.click('#download')
    export.value.save_as(out/(name+'.json'))
    a=json.loads((out/(name+'.json')).read_text())['anatomy']
    assert a['organ']==organ and a['completed'] and a['recoveries']==1
    assert a['interruptions']==1 and a['vesselSeals']==2 and (bool(a.get('live')) if url else a['minBP']<118 and a['peakHR']>72)
    if url:assert 'Pulse loss' in page.inner_text('#details')
    assert ('Pulse HR' if url else 'Demo HR') in page.inner_text('#flowReadout')
    assert a['residual']==0 and abs(a['drained']-a['padLoss'])<1e-7
    assert a['irrigant']==.75 and abs(a['irrigantOut']-.75)<1e-7 and a['peakSmoke']>0 and a['hazeTicks']>0
    assert 'NaN' not in page.inner_text('#details')
    assert a['maxTilt']==20 and a['lamp']==80 and a['gripWrist']==25
    assert a['peakLens']>=.34 and a['lensWipes']==1
    assert a['peakHeat']>=1 and a['thermalDamage']>0
    page.click('#nextCue')
    page.click('#nextCue')
    assert 'Coagulation interrupted' in page.inner_text('#feedbackCue')
    for _ in range(4):
        page.click('#nextCue')
    assert 'Irrigation pulse' in page.inner_text('#feedbackCue')
    assert 'Rinse 0.75' in page.inner_text('#flowReadout')
    page.locator('#report').screenshot(path=out/(name+'-review.png'))
    page.click('#close')
    page.click('#instructor')
    with page.expect_download() as export:
        page.click('#courseCSV')
    export.value.save_as(out/(name+'.csv'))
    import csv
    with (out/(name+'.csv')).open() as stream:
        row,=csv.DictReader(stream)
    assert row['recoveries']=='1' and float(row['pulse_peak_hr' if url else 'demo_peak_hr'])==a['peakHR']
    assert float(row['irrigant_added'])==.75 and abs(float(row['irrigant_removed'])-.75)<1e-7
    assert row['lens_wipes']=='1'
    assert not errors,errors
    print('PASS branch injury, interrupted contact, two holds, recovery, separation, replay and CSV')
    browser.close()
