"""Check saved history in a new browser context, including a stale cached score."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path("out/results54")
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/chromium", headless=True, args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(viewport={"width": 1320, "height": 960})
    page.set_default_timeout(6000)
    page.route("**/*", lambda route: route.fulfill(path=out/"dashboard.html", content_type="text/html"))
    page.goto("https://omega.test/")
    for mode in ("renal", "liver"):
        run = json.loads((out/f"{mode}-assessed.json").read_text())
        for valid in (True, False):
            if not valid:
                run["anatomy"]["procedure"]["divisions"].reverse()
            page.evaluate("r=>localStorage.setItem('omega.practice.v1', JSON.stringify([r]))", run)
            page.reload()
            page.click("#history button")
            expected = str(run["assessment"]["score"])+"/100" if valid else "Incomplete"
            assert expected in page.inner_text("#scorecard")
            if valid:
                if mode == "renal":
                    assert "premature cut attempts 1" in page.inner_text("#scorecard")
                page.screenshot(path=out/f"{mode}-score.png")
        page.click("#close")
        page.select_option("#caseOrgan", mode)
        page.click("#assessed")
        frame = page.frames[1]
        frame.wait_for_selector("#caseRoute")
        assert frame.is_hidden("#events")
        assert frame.evaluate("lab.plan.leak") == (3 if mode == "renal" else 6)
        page.click("#finish")
        page.click("#close")
        print("PASS", mode, "saved score recomputed, invalid timeline withheld")
    browser.close()
