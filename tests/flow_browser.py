"""Exercise changing traction, dual layers and clip pairs on the offline model."""
import json
import argparse
from pathlib import Path
from playwright.sync_api import sync_playwright

parser=argparse.ArgumentParser()
parser.add_argument('--liver', action='store_true')
liver=parser.parse_args().liver
prefix='liver-' if liver else ''
links=(1,4,7) if liver else (2,5)
out = Path('out/results54')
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
    page.select_option('#course','flow')
    page.check('#manual')
    page.click('#liver' if liver else '#renal')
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
        if i in links:
            until('lab.pendingClips.length===2')
            if i==links[0]:
                frame.select_option('#tool','shears')
                move(*site)
                page.mouse.down()
                page.mouse.up()
                assert frame.evaluate('lab.stats.unsecuredCuts===1 && lab.count===lab.clipLinks[0]-1')
            frame.select_option('#tool','clip')
            for side in [-1,1]:
                if side==-1:
                    move(site[0],site[1]-2.6)
                    page.mouse.down()
                    page.mouse.up()
                    assert frame.evaluate('lab.stats.angleErrors')>0
                    angle=frame.evaluate('lab.targetAngle')
                    frame.eval_on_selector('#jaw',"(e,v)=>{e.value=v;e.dispatchEvent(new Event('input'))}",angle)
                move(site[0],site[1]+2.6*side)
                page.mouse.down()
                if i==links[0] and side==-1:
                    until('lab.hold>1')
                    page.mouse.up()
                    until('lab.stats.releases===1 && lab.perfusion===1')
                    page.mouse.down()
                until('lab.squeezing===0')
                page.mouse.up()
                if i==links[0] and side==-1:
                    assert frame.evaluate('lab.perfusion===0.5')
                    page.wait_for_timeout(400)
                    assert frame.inner_text('#flowValue')=='50%'
                    page.screenshot(path=out/(prefix+'compression.png'))
            until('lab.pendingClips.length===0 && !lab.checking')
            assert frame.inner_text('#flowValue')=='0%'
            if i==links[0]:
                page.wait_for_timeout(350)
                page.screenshot(path=out/(prefix+'sealed.png'))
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
    event.value.save_as(out/(prefix+'flow.json'))
    with (out/(prefix+'flow.json')).open() as file:
        s=json.load(file)['anatomy']
    assert s['completed'] and s['layers']==9 and s['pairedTicks']==360
    assert len(s['clips'])==2*len(links) and s['unsecuredCuts']==1 and s['surfaceLayers']==9
    page.click('#close')
    page.click('#instructor')
    with page.expect_download() as event:
        page.click('#courseCSV')
    event.value.save_as(out/(prefix+'flow.csv'))
    import csv
    with (out/(prefix+'flow.csv')).open() as file:
        row=next(csv.DictReader(file))
    assert int(row['clips'])==2*len(links) and row['paired_seconds']=='7.2' and row['course']=='flow'
    assert int(row['flow_checks'])==len(links) and int(row['jaw_errors'])==len(links) and row['grip_releases']=='1'
    assert 'unsecured cut' in row['flags']
    assert not errors,errors
    print('PASS flow control, secured vessels, premature cut blocked, JSON and CSV')
    browser.close()
