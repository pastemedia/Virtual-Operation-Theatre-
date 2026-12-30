"""Verify local surface isolation, variable cuts, instrument exchange and replay."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path('out/results55')
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium', headless=True,
        args=['--disable-dev-shm-usage', '--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width':1360, 'height':1000})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('**/*', lambda route: route.fulfill(path=out/'dashboard.html', content_type='text/html')
               if route.request.url=='https://omega.test/' else route.abort())
    page.goto('https://omega.test/')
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
    f.set_input_files('#surfaceFile',out/'kidney.obj')
    f.get_by_text('triangles · normalized',exact=False).wait_for()
    page.wait_for_timeout(500)
    page.screenshot(path=out/'surface.png')
    f.check('#sectionMode')
    until("document.querySelectorAll('#slice path[fill-rule]').length===1")
    f.set_input_files('#surfaceFile',{'name':'bad.obj','mimeType':'text/plain','buffer':b'v 0 0 0'})
    f.get_by_text('closed triangular',exact=False).wait_for()
    assert f.is_visible('#resetMesh')
    f.click('#inspect')
    assert not f.is_visible('#slice')
    print('PASS surface view, section and invalid replacement')
    def point(x,y):
        r=f.locator('canvas').bounding_box()
        return r['x']+r['width']*(.5+x/94),r['y']+r['height']*(.5-y/60)
    def drag(a,b):
        page.mouse.move(*point(*a))
        page.mouse.down()
        page.mouse.move(*point(*b),steps=5)
        page.mouse.up()
    drag((-12,9),(-5,20))
    until('lab.stats.peakLateral>1')
    f.click('#swap')
    assert f.input_value('#tool')=='probe'
    f.locator('canvas').press('x')
    until("lab.stats.tool==='shears'")
    f.click('#free')
    f.select_option('#blade','3')
    drag((-8,-5),(10,-5))
    until('lab.stats.removedFaces>10')
    until('lab.stats.tearMM>0')
    page.screenshot(path=out/'retraction.png')
    page.click('#finish')
    f=page.main_frame
    page.select_option('#jumpRun',index=1)
    page.select_option('#speedRun','2')
    page.click('#playRun')
    page.wait_for_timeout(250)
    assert 'Lateral' in page.inner_text('#readout')
    page.eval_on_selector('#seekRun',"(s)=>{s.value=s.max;s.dispatchEvent(new Event('input'))}")
    assert page.get_attribute('#bladeMarks [stroke-width="3"]','d')
    assert page.get_attribute('#bladeMarks [stroke-width="1.2"]','d')
    page.locator('dialog').screenshot(path=out/'timeline.png')
    with page.expect_download() as event:
        page.click('#download')
    event.value.save_as(out/'surface.json')
    raw=(out/'surface.json').read_text()
    assert 'kidney.obj' not in raw and 'vertices' not in raw
    a=json.loads(raw)['anatomy']
    assert a['exchanges']==2 and a['peakLateral']>1
    assert set(a['widths'])=={1.2,3} and len(a['widths'])==len(a['strokes'])
    assert not errors,errors
    print('PASS swap, wide cut, lateral response and timeline',a['removedFaces'])
    browser.close()
