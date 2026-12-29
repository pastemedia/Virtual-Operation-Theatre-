"""Exercise changing traction, dual layers and clip pairs on the offline model."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path('out/results53')
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium', headless=True,
        args=['--disable-dev-shm-usage', '--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width':1360, 'height':1000})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('**/*', lambda route: route.fulfill(path=out/'dashboard.html', content_type='text/html')
               if route.request.url=='https://omega.test/' else route.abort())
    page.goto('https://omega.test/')
    page.click('#setup summary')
    page.select_option('#course','paired')
    page.check('#manual')
    page.click('#renal')
    frame=page.frames[1]
    frame.locator('canvas[data-renders]').wait_for()
    def move(x,y):
        r=frame.locator('canvas').bounding_box()
        page.mouse.move(r['x']+r['width']*(.5+x/94),r['y']+r['height']*(.5-y/60))
    def until(condition):
        for _ in range(300):
            if frame.evaluate(condition):
                return
            page.wait_for_timeout(100)
        raise AssertionError(condition)
    for i,site in enumerate(frame.evaluate('lab.sites')):
        if i%3==0:
            move(*frame.evaluate('lab.held ? lab.tips[0] : lab.anchor'))
            page.mouse.down()
            move(*frame.evaluate('lab.guide'))
            page.mouse.up()
            assert frame.evaluate('lab.ready')
        frame.select_option('#tool','probe')
        for key,depth in [('surfaceLayers',1),('layers',2.5)]:
            frame.eval_on_selector('#travel',"(e,v)=>{e.value=v;e.dispatchEvent(new Event('input'))}",depth)
            move(*site)
            page.mouse.down()
            until(f'lab.stats.{key} === {i+1}')
            page.mouse.up()
        if i in (2,5):
            until('lab.pendingClips.length===2')
            if i==2:
                frame.select_option('#tool','shears')
                move(*site)
                page.mouse.down()
                page.mouse.up()
                assert frame.evaluate('lab.stats.unsecuredCuts===1 && lab.count===2')
            frame.select_option('#tool','clip')
            for side in [-1,1]:
                move(site[0],site[1]+2.6*side)
                page.mouse.down()
                page.mouse.up()
                if i==2 and side==-1:
                    until('lab.pendingClips.length===1')
                    page.wait_for_timeout(350)
                    page.screenshot(path=out/'clip.png')
            until('lab.pendingClips.length===0')
            if i==2:
                page.wait_for_timeout(400)
                page.screenshot(path=out/'secured.png')
        frame.select_option('#tool','shears')
        move(*site)
        page.mouse.down()
        page.mouse.up()
        assert frame.evaluate('lab.count')==i+1
        print('Opened and cut',i+1)
    move(*frame.evaluate('lab.tips[0]'))
    page.mouse.down()
    page.mouse.up()
    assert frame.evaluate('lab.done')
    page.click('#finish')
    assert 'Layers opened 9/9' in page.inner_text('#details')
    with page.expect_download() as event:
        page.click('#download')
    event.value.save_as(out/'course.json')
    with (out/'course.json').open() as file:
        s=json.load(file)['anatomy']
    assert s['completed'] and s['layers']==9 and s['pairedTicks']==360
    assert len(s['clips'])==4 and s['unsecuredCuts']==1 and s['surfaceLayers']==9
    page.click('#close')
    page.click('#instructor')
    with page.expect_download() as event:
        page.click('#courseCSV')
    event.value.save_as(out/'course.csv')
    import csv
    with (out/'course.csv').open() as file:
        row=next(csv.DictReader(file))
    assert row['clips']=='4' and row['paired_seconds']=='7.2' and row['course']=='paired'
    assert 'unsecured cut' in row['flags']
    assert not errors,errors
    print('PASS nine double layers, two secured vessels, premature cut blocked, JSON and CSV')
    browser.close()
