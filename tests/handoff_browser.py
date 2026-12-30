"""Landmark selection, fitted voxel transfer, deformation, release and separation."""
import argparse
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path('out/results55')
parser=argparse.ArgumentParser()
parser.add_argument('--fine',action='store_true')
fine=parser.parse_args().fine
prefix='fine-' if fine else ''
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium', headless=True,
        args=['--disable-dev-shm-usage', '--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width':1360, 'height':1000})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('**/*', lambda route: route.fulfill(path=out/'dashboard.html', content_type='text/html')
               if route.request.url=='https://omega.test/' else route.abort())
    page.goto('https://omega.test/')
    if fine:
        page.click('#setup summary')
        page.check('#fine')
    page.click('#renal')
    f=page.frames[1]
    f.locator('canvas[data-renders]').wait_for()
    def until(expr):
        for _ in range(400):
            if f.evaluate(expr):
                return
            page.wait_for_timeout(100)
        raise AssertionError(expr)
    f.click('#inspect')
    def move(x,y,width=94):
        r=f.locator('canvas').bounding_box()
        page.mouse.move(r['x']+(.5+x/width)*r['width'],r['y']+(.5-y/60)*r['height'])
    for x,y in [(31,-19),(39,0),(39,6)]:
        move(x,y)
        page.mouse.down()
        page.mouse.up()
        print(f.inner_text('#targetLabel'),f.inner_text('#pickResult'),errors)
    assert f.evaluate('lab.stats.landmarks.found')==3
    page.screenshot(path=out/(prefix+'landmarks.png'))
    f.set_input_files('#surfaceFile',out/'kidney.obj')
    f.click('#transferMesh')
    page.frame_locator('iframe').locator('#probe').wait_for()
    f=page.frames[1]
    assert 'FITTED' in f.inner_text('#tag')
    f.click('#probe')
    move(-12,0,96)
    page.mouse.down()
    until("parseFloat(document.querySelector('#nowMM').textContent)>0.5")
    page.screenshot(path=out/(prefix+'probe.png'))
    page.mouse.up()
    until("parseFloat(document.querySelector('#nowMM').textContent)===0")
    f.click('#blade')
    f.eval_on_selector('#depth', "(e)=>{e.value=16;e.dispatchEvent(new Event('input'))}")
    move(0,-22,96)
    page.mouse.down()
    move(0,22,96)
    page.mouse.up()
    print(f.inner_text('#info'))
    assert 'Move a piece' in f.inner_text('#task')
    move(12,0,96)
    page.mouse.down()
    move(22,0,96)
    page.mouse.up()
    assert f.inner_text('#phase')=='COMPLETE'
    page.screenshot(path=out/(prefix+'split.png'))
    page.click('#finish')
    with page.expect_download() as event:
        page.click('#download')
    event.value.save_as(out/(prefix+'handoff.json'))
    saved=(out/(prefix+'handoff.json')).read_text()
    a=json.loads(saved)['anatomy']
    assert 'kidney.obj' not in saved and 'vertices' not in saved and 'cells' not in saved
    assert a['layerMM']==(.5 if fine else 1)
    assert a['imported'] and a['completed'] and a['pieces']==2 and a['peakIndent']>.5
    assert not errors,errors
    print('PASS landmarks, conversion, recoil, split and report',a['initial'],a['removed'])
    page.click('#close')
    page.click('#liver')
    f=page.frames[1]
    f.locator('canvas[data-renders]').wait_for()
    f.click('#inspect')
    for x,y in [(29,-19),(35,7),(-20,4)]:
        move(x,y)
        page.mouse.down()
        page.mouse.up()
        print(f.inner_text('#targetLabel'),f.inner_text('#pickResult'))
    assert f.evaluate('lab.stats.landmarks.found')==3
    assert not errors,errors
    print('PASS three liver landmarks')
    browser.close()
