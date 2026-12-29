"""Exercise free bites, snag recovery, overload, two alternating loops and exports."""
import csv, json, math, re, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path('out/results52')
clean='--clean' in sys.argv
dynamic='--dynamic' in sys.argv
repair=dynamic or '--repair' in sys.argv
name='dynamic' if dynamic else 'repair' if repair else 'clean' if clean else 'free'
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True,
        args=['--disable-dev-shm-usage','--enable-unsafe-swiftshader'])
    page=browser.new_page(viewport={'width':1280,'height':960})
    page.set_default_timeout(75000)
    errors=[]
    page.on('pageerror',lambda err:errors.append(str(err)))
    page.route('**/*',lambda route:route.fulfill(path=out/'dashboard.html',content_type='text/html')
               if route.request.url=='https://omega.test/' else route.abort())
    page.goto('https://omega.test/')
    page.click('#closure')
    page.locator('iframe').wait_for()
    f=page.frames[1]
    f.click('#dynamicClosure' if dynamic else '#freePlace')
    rect=f.locator('canvas').bounding_box()
    def move(x,y):
        page.mouse.move(rect['x']+(x+48)/96*rect['width'],rect['y']+(30-y)/60*rect['height'])
    def bite(x,y):
        move(x,y)
        page.mouse.down()
        try:
            f.get_by_text('Release now',exact=False).first.wait_for()
        finally:
            page.mouse.up()
    def tension(n):
        f.eval_on_selector('#takeup',"(e,v)=>{e.value=v;e.dispatchEvent(new Event('input'))}",n)
    if repair:
        bite(-22,6)
        bite(-22,-6)
        tension(100)
        f.get_by_text(re.compile(r"Damage (?!0[.]00)")).first.wait_for()
        if dynamic:
            f.get_by_text('Tears 1',exact=False).first.wait_for()
            assert f.inner_text('#task')=='Replace torn pair'
            move(5,6)
            page.mouse.click(rect['x']+rect['width']/2,rect['y']+.4*rect['height'])
            assert f.inner_text('#task')=='Replace torn pair'
            page.screenshot(path=out/'tear.png')
            print('Tear',f.inner_text('#dynamicRead'))
        assert f.is_disabled('#replacePair')
        tension(25)
        f.click('#replacePair')
        assert 'Upper' in f.inner_text('#task')
        tension(55)
        bite(-15,6)
        bite(-15,-6)
        bite(-12.5,6)
        bite(-17.5,-6)
        assert '3D contact' in f.inner_text('#strandGap')
        tension(35)
        f.click('#untangle')
        f.eval_on_selector('#needle',"(e)=>{e.value=8;e.dispatchEvent(new Event('input'))}")
        bite(-17.5,-6)
        assert 'clear crossing' in f.inner_text('#strandGap'),f.inner_text('#strandGap')
        if dynamic:
            f.eval_on_selector('#tilt',"(e)=>{e.value=20;e.dispatchEvent(new Event('input'))}")
            page.screenshot(path=out/'oblique.png')
            f.click('#home')
            rect=f.locator('canvas').bounding_box()
        else:
            page.screenshot(path=out/'repair.png')
        f.eval_on_selector('#needle',"(e)=>{e.value=4;e.dispatchEvent(new Event('input'))}")
        tension(55)
        for x in [6,18]:
            bite(x,6)
            bite(x,-6)
    elif clean:
        for x in [-18,-6,6,18]:
            bite(x,6)
            bite(x,-6)
        page.screenshot(path=out/'clean.png')
    else:
        move(0,0)
        page.mouse.down()
        page.mouse.up()
        bite(-19,6)
        bite(-19,-6)
        print('First pair',f.inner_text('#stats'),errors)
        bite(-5,6)
        bite(-23,-6)
        assert 'Crossed' in f.inner_text('#task') and f.is_disabled('#untangle')
        page.screenshot(path=out/'crossing.png')
        tension(35)
        f.click('#untangle')
        tension(60)
        bite(-6,-6)
        for x in [7,18]:
            bite(x,6)
            bite(x,-6)
        print('Four pairs',f.inner_text('#stats'),errors)
        tension(100)
        f.get_by_text(re.compile(r"Damage (?!0[.]00)")).first.wait_for()
        tension(55)
        page.screenshot(path=out/'free.png')
    if dynamic:
        tension(25)
    for attempt,sign in enumerate((1,-1,-1) if dynamic else (1,-1)):
        if attempt==2:
            assert 'Slip' in f.inner_text('#dynamicRead')
            page.screenshot(path=out/'slip.png')
            tension(58)
        rect=f.locator('canvas').bounding_box()
        move(10,0)
        page.mouse.down()
        for i in range(1,15):
            move(10*math.cos(i*sign*math.pi/7),10*math.sin(i*sign*math.pi/7))
        assert 'Tighten' in f.inner_text('#task'),f.inner_text('#task')
        move(19,0)
        page.mouse.up()
    assert f.inner_text('#phase')=='COMPLETE'
    page.screenshot(path=out/(name+'-finish.png'))
    page.click('#finish')
    with page.expect_download() as d:page.click('#download')
    path=out/(name+'.json')
    d.value.save_as(path)
    a=json.loads(path.read_text())['anatomy']
    assert a['completed'] and a['passes']==8 and a['loops']==2
    assert a['freePlacement'] and len(a['bites'])==8 and a['penetrationPeak']>0
    if dynamic:
        print(a['knotAttempts'],a['contactTicks'],a['tears'])
        assert a['dynamic'] and a['tornPairs']==a['knotSlips']==1
        assert a['maxTilt']==20 and a['contactTicks']>0
        assert [k['held'] for k in a['knotAttempts']]==[False,True]
        assert a['freeScore']['handling']==12 and a['freeScore']['tissue']==0
    if repair:
        assert len(a['repairs'])==len(a['clearances'])==1 and a['clearances'][0]['distance']>.58
        assert a['tissueDamage']==a['repairs'][0]['damage']>0 and not any(a['siteDamage'])
        assert a['freeScore']['tissue']<20 and a['freeScore']['needle']==21
    elif clean:
        assert a['freeScore']['total']==100 and a['tissueDamage']==0,a
    else:
        assert a['entanglements']==1 and a['needleRetries']==1 and a['tissueDamage']>0
        assert a['freeScore']['handling']==15 and a['freeScore']['needle']==22
    assert 'Closure score' in page.inner_text('#details') and not errors,errors
    page.click('#close')
    page.click('#instructor')
    with page.expect_download() as d:page.click('#courseCSV')
    d.value.save_as(out/(name+'.csv'))
    with (out/(name+'.csv')).open() as stream:
        row,=csv.DictReader(stream)
    assert int(row['closure_score'])==a['freeScore']['total'] and int(row['crossings'])==int(not clean)
    assert int(row['removed_pairs'])==int(row['clear_crossings'])==int(repair)
    if dynamic:
        assert float(row['surface_contact_s'])==a['contactTicks']/50
        assert float(row['seating_index'])==a['capacity']
        assert int(row['slipped_knots'])==int(row['torn_pairs'])==1
    print('PASS free placement',a['freeScore'])
    browser.close()
