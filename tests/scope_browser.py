"""Optional Chromium smoke test with Playwright and software WebGL."""
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=sys.argv[2], headless=True,
                                 args=['--disable-dev-shm-usage','--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width':1340,'height':900})
    errors = []
    page.on('pageerror',lambda e: errors.append(str(e)))
    def wait(condition):
        for _ in range(120):
            if page.evaluate(condition):
                return
            page.wait_for_timeout(75)
        raise AssertionError(condition)
    page.set_content(Path(sys.argv[1]).read_text(encoding="utf-8"))
    wait("typeof lab !== 'undefined' && lab.tick>1")
    page.mouse.move(440,360)
    page.mouse.down()
    page.mouse.move(380,392)
    page.mouse.up()
    page.mouse.wheel(0,-80)
    wait('orbit.r < 172 && orbit.yaw>.1 && orbit.tilt>.6')
    page.screenshot(path=sys.argv[3])
    page.keyboard.down('Shift')
    page.mouse.down()
    page.mouse.move(435,365)
    page.mouse.up()
    page.keyboard.up('Shift')
    assert page.evaluate('orbit.x!==0 && orbit.z!==0')
    page.click('#home')
    assert page.evaluate('orbit.x===0 && orbit.z===0 && orbit.r===172 && orbit.yaw===0')
    page.click('#slice')
    assert page.is_visible('#cross')
    page.keyboard.down('z')
    wait('lab.tips[0].y <= -5 && lab.pad.interior>.3')
    assert page.evaluate("document.getElementById('slice2').getAttribute('d').includes('L')")
    page.screenshot(path=str(Path(sys.argv[3]).with_name('section08.png')))
    page.keyboard.up('z')
    page.keyboard.press('Space')
    assert page.evaluate('paused && lab.tips[1].y===12')
    page.click('#reset')
    assert page.evaluate('!paused && lab.tips[0].y===12')
    # Deterministically exercise the real key mapping independent of frame rate.
    page.evaluate("""() => {
      function drive(n,keysDown){
        keys.clear();for(const key of keysDown) keys.add(key);
        for(let i=0;i<n;i++)lab.step(input())
      }
      drive(72,['KeyZ','KeyJ','KeyE','Enter']);
      drive(104,['KeyQ','KeyU','KeyE','Enter']);
      drive(210,['KeyS','ArrowDown','KeyE','Enter']);
      drive(110,[]);draw()
    }""")
    assert page.inner_text('#goal')=='Transfer complete'
    assert not errors,errors
    print("WebGL camera, pan, zoom, keyboard depth, pause, reset and two-bead transfer passed")
    browser.close()
