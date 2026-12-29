"""Exercise offline library, instrument inputs, history and download without a server."""
import json
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=sys.argv[2], headless=True,
        args=['--disable-dev-shm-usage','--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={"width":1240,"height":830})
    page.set_default_timeout(30000)
    errors = []
    page.on('pageerror',lambda err: errors.append(str(err)))
    page.on('console',lambda msg: print(msg.text[:160]) if msg.type=='error' else None)
    page.route('**/*', lambda route: route.fulfill(path=sys.argv[1], content_type='text/html')
               if route.request.url=='https://omega.test/' else route.abort())
    page.goto('https://omega.test/')
    page.screenshot(path=sys.argv[3])
    for mode in ['transfer','depth','review']:
        page.click('#'+mode)
        # Wait for scene readiness before sending keys, including on software WebGL.
        if mode=='review':
            page.frame_locator('iframe').locator('#play').wait_for()
        else:
            page.locator('#status').filter(has_text='Recording locally').wait_for()
        print(mode, page.inner_text('#status'), errors)
        assert not errors, errors
        if mode=='review':
            assert page.frames[1].evaluate('record.length')==100
            page.click('#finish')
            break
        page.keyboard.down('d')
        page.wait_for_timeout(650)
        page.keyboard.up('d')
        page.click('#finish')
        assert page.is_visible('dialog')
        assert page.locator("dialog circle").nth(1).get_attribute("cx") is not None
        with page.expect_download() as event:
            page.click('#download')
        r = json.loads(Path(event.value.path()).read_text())
        assert r['mode']==mode and r['ended'] and r['mm'][0]>0 and r['mm'][1]==0, str(r)[:260]
        print(mode,r['seconds'],r['mm'])
        page.click('#close')
    page.reload()
    assert page.locator('#history button').count()==2
    page.click('#transfer')
    page.locator('#status').filter(has_text='Recording locally').wait_for()
    page.reload()
    assert 'Interrupted' in page.inner_text('#history')
    assert not errors, errors
    print('PASS history, interruption, downloads, movement and replay isolation')
    browser.close()
