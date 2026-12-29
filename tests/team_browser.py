"""Exercise changing traction, three planes and theatre checks on the offline model."""
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path('out/results50')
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
    page.select_option('#course','team')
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
            assert frame.evaluate('lab.briefing')
            frame.click('#room')
            frame.locator('canvas[data-feeds]').wait_for()
            if i==0:
                page.screenshot(path=out/'theatre.png')
            frame.click('#brief')
            frame.click('#room')
            move(*frame.evaluate('lab.held ? lab.tips[0] : lab.anchor'))
            page.mouse.down()
            move(*frame.evaluate('lab.guide'))
            page.mouse.up()
            assert frame.evaluate('lab.ready')
        frame.select_option('#tool','probe')
        for key,depth in [('surfaceLayers',1),('middleLayers',2),('layers',2.5)]:
            frame.eval_on_selector('#travel',"(e,v)=>{e.value=v;e.dispatchEvent(new Event('input'))}",depth)
            move(*site)
            page.keyboard.down('ShiftLeft')
            page.mouse.down()
            assert frame.evaluate('lab.braced')
            until(f'lab.stats.{key} === {i+1}')
            page.mouse.up()
            page.keyboard.up('ShiftLeft')
            if i==0 and key=='surfaceLayers':
                page.screenshot(path=out/'planes.png')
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
    assert 'Practice goals 3/3' in page.inner_text('#details')
    with page.expect_download() as event:
        page.click('#download')
    event.value.save_as(out/'team.json')
    assert not errors,errors
    print('PASS three briefings, 27 layers, 9 cuts and instructor goals')
    browser.close()
