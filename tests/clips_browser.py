"""Exercise the four-site preparation and protected division."""
from pathlib import Path
import json, sys
organ=sys.argv[1] if len(sys.argv)>1 else "renal"
name="kidney" if organ=="renal" else "liver"
from playwright.sync_api import sync_playwright

out = Path('out/results53')
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium', headless=True,
                                 args=['--disable-dev-shm-usage', '--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width': 1320, 'height': 960})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('**/*', lambda route: route.fulfill(path=out/'dashboard.html', content_type='text/html')
               if route.request.url=='https://omega.test/' else route.abort())
    page.goto('https://omega.test/')
    page.click('#setup summary')
    page.select_option('#organLab',organ)
    page.check('#manual')
    page.check('#detail')
    page.click('#volume')
    page.locator('iframe').wait_for(timeout=75000)
    frame=page.frames[1]
    canvas=frame.locator('canvas')
    canvas.wait_for()
    def slider(key,n):
        frame.eval_on_selector('#'+key,"(e,v)=>{e.value=v;e.dispatchEvent(new Event('input'))}",n)
    slider('lamp',80)
    slider('leftJoint',25)
    slider('wrist',-20)
    slider('tilt',0)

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
    frame.click('#prepare')
    assert 'Withdraw' in frame.inner_text('#info')
    frame.click('#withdraw')
    assert 'Empty port' in frame.inner_text('#clearance')
    frame.click('#prepare')
    for sign in [1,-1]:
        for x in [-5.75,2.6]:
            move(x,sign*6*(x+10)/17)
            for expected in ['Exposed','Clip placed']:
                page.mouse.down()
                page.mouse.up()
                assert expected in frame.inner_text('#info'),(frame.inner_text('#info'),errors)
    assert '4 / 4' in frame.inner_text('#bottom')
    page.screenshot(path=out/(name+'-clips.png'))
    frame.click('#withdraw')
    frame.click('#blade')
    depth(12)
    frame.click('#pull')
    drag((12,0),(16,2))
    assert 'Release' in frame.inner_text('#pull')
    frame.click('#blade')
    drag((16,-21),(16,21))
    assert 'Stops 1' in frame.inner_text('#strain'),frame.inner_text('#strain')
    assert 'Open 0' in frame.inner_text('#flow')
    page.screenshot(path=out/(name+'-guard.png'))
    frame.click('#pull')
    drag((0,-21),(0,21))
    print(frame.inner_text('#flow'),frame.inner_text('#guide'),errors)
    assert 'Open 0' in frame.inner_text('#flow')
    drag((10,0),(20,0))
    assert frame.inner_text('#phase')=='COMPLETE',errors
    page.click('#finish')
    with page.expect_download() as export:
        page.click('#download')
    path=out/(name+'-clips.json')
    export.value.save_as(path)
    a=json.loads(path.read_text())['anatomy']
    assert a['layerMM']==.25 and a['completed'] and a['organ']==organ
    assert a['vascularClips']==a['exposedSites']==4 and not a['prepMisses']
    assert a['protectedBranches']==2 and a['padLoss']==a['vesselHits']==0
    assert a['manual'] and a['exchanges']==2 and a['wrongTool']==1
    assert a['collisions']==1 and a['contacts3D'][0]['kind']=='blade' and a['peakFlowChange']>0
    assert a['peakStrain']>0 and a['bladeStops']==1
    for branch,x,y in a['clipSites']:
        assert min(abs(x+5.75),abs(x-2.6))<.2 and branch in (1,2)
    assert not errors,errors
    print('PASS',name,'four clips, protected division and zero loss')
    browser.close()
