"""Run with Playwright, a packed replay path, Chromium path and output PNG."""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=sys.argv[2],headless=True,
        args=['--disable-dev-shm-usage','--enable-unsafe-swiftshader'])
    page=browser.new_page(viewport={"width":1360,"height":950})
    errors=[]
    page.on('pageerror',lambda err: errors.append(str(err)))
    page.set_content(Path(sys.argv[1]).read_text(encoding="utf8"))
    page.wait_for_timeout(1500)
    assert not errors,errors
    page.screenshot(path=sys.argv[3])
    assert page.evaluate("""()=>{
        for(let i=0;i<100;i++){
            player.seek(i)
            const a=lab.pad.p.slice(561).map(p=>-p.y);
            if(Math.abs(Math.max(...a)-record[i][3])>.0001)return false;
        }
        return record.length===100
    }""")
    page.click('#play')
    page.wait_for_timeout(500)
    assert page.evaluate('player.i<99')
    page.get_by_text("Local practice",exact=True).click()
    assert page.is_visible('#goal') and not page.is_visible('#hr')
    page.get_by_text("FEM replay",exact=True).click()
    assert page.is_visible('#hr') and not page.is_visible('#goal')
    assert not errors,errors
    print("WebGL verified 100 recorded surface frames, playback and practice isolation")
    browser.close()
