"""End-to-end Playwright Chromium verification for Omega Virtual OT 6.0 Operating Theatre."""
from pathlib import Path
import sys
import tempfile
import threading

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "build/scripts"))
import theatre_server


def main() -> int:
    screenshot_dir = Path(sys.argv[1]) if len(sys.argv) > 1 else None
    if screenshot_dir:
        screenshot_dir.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory() as tmp:
        db_path = Path(tmp) / "e2e_theatre.db"
        server = theatre_server.create_server("127.0.0.1", 0, db_path)
        port = server.server_address[1]
        base = f"http://127.0.0.1:{port}"
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()

        errors = []
        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(
                    executable_path="/usr/bin/google-chrome",
                    args=[
                        "--use-gl=angle",
                        "--use-angle=swiftshader",
                        "--enable-webgl",
                        "--ignore-gpu-blocklist",
                    ],
                )
                page = browser.new_page(viewport={"width": 1440, "height": 920})
                page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
                page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)

                page.goto(base + "/", wait_until="networkidle")
                page.wait_for_selector("#scopeCanvas")

                # 1. Verify Pre-Op CT scrubber & WHO Time-Out
                page.locator("#ctSlice").fill("13")
                page.locator("#ctSlice").dispatch_event("input")
                if screenshot_dir:
                    page.screenshot(path=str(screenshot_dir / "01_briefing_ct_who.png"))

                page.click("#checkAllWho")
                page.click("#startOpBtn")
                page.wait_for_selector("#operativePane:not([hidden])")

                # 2. Retract Hartmann's pouch & dissect all 6 Calot's triangle zones via UI + engine clock
                page.click("#autoRetractBtn")
                page.evaluate(
                    """() => {
                      const sim = window.__omegaTheatre.getSim();
                      sim.selectTool('dissector');
                      for (const site of sim.anatomy.dissectionSites) {
                        sim.moveRight(site.pos[0], site.pos[1]);
                        sim.rightActive = true;
                        for (let i = 0; i < 45 && !site.cleared; i++) sim.step();
                        sim.rightActive = false;
                      }
                      window.__omegaTheatre.updateHud();
                    }"""
                )
                page.wait_for_timeout(120)
                if screenshot_dir:
                    page.screenshot(path=str(screenshot_dir / "02_cvs_verified_field.png"))

                # 3. Confirm Critical View of Safety button enabled & clicked
                page.click("#confirmCvsBtn")

                # 4. Apply 2+1 clips on cystic artery & cystic duct, divide, dissect liver bed, suction
                page.evaluate(
                    """() => {
                      const sim = window.__omegaTheatre.getSim();
                      sim.selectTool('clipper');
                      for (const s of ['cystic_artery', 'cystic_duct']) {
                        for (const t of sim.anatomy.clipTargets[s]) {
                          sim.moveRight(t.pos[0], t.pos[1]);
                          sim.setJawAngle(t.targetAngle);
                          sim.performDiscreteAction();
                          sim.step();
                        }
                      }
                      sim.selectTool('shears');
                      for (const s of ['cystic_artery', 'cystic_duct']) {
                        const d = sim.anatomy.divisionSites[s];
                        sim.moveRight(d.pos[0], d.pos[1]);
                        sim.performDiscreteAction();
                        sim.step();
                      }
                      sim.selectTool('hook');
                      for (const site of sim.anatomy.bedSites) {
                        sim.moveRight(site.pos[0], site.pos[1]);
                        sim.rightActive = true;
                        for (let i = 0; i < 40 && !site.cleared; i++) sim.step();
                        sim.rightActive = false;
                        if (sim.bleed && !sim.bleed.controlled) {
                          sim.moveRight(sim.bleed.pos[0], sim.bleed.pos[1]);
                          sim.rightActive = true;
                          for (let i = 0; i < 40 && !sim.bleed.controlled; i++) sim.step();
                          sim.rightActive = false;
                        }
                      }
                      sim.selectTool('suction');
                      sim.rightActive = true;
                      for (let i = 0; i < 50; i++) sim.step();
                      sim.rightActive = false;
                      window.__omegaTheatre.updateHud();
                    }"""
                )
                page.wait_for_timeout(120)

                # 5. End operation and verify OSATS/GOALS Debrief & SQLite persistence
                page.click("#finishOpBtn")
                page.wait_for_selector("#debriefDialog[open]")
                page.wait_for_function("() => document.getElementById('saveStatus').textContent.includes('SQLite')")
                score_text = page.locator("#debriefScore").text_content()
                tier_text = page.locator("#debriefTier").text_content()
                assert "/100" in score_text, f"Unexpected OSATS score: {score_text}"
                if screenshot_dir:
                    page.screenshot(path=str(screenshot_dir / "03_osats_debrief.png"))

                page.click("#closeDebriefBtn")

                # 6. Open Surgeon Portfolio & submit Faculty Sign-Off
                page.click("#portfolioBtn")
                page.wait_for_selector("#portfolioDialog[open]")
                page.locator("#portfolioRows button[data-review]").first.click()
                page.fill("#facultyReviewer", "Dr. S. Kapoor, FACS")
                page.fill("#facultyNotes", "Exemplary Critical View of Safety and clean 2+1 clip placement.")
                page.click("#saveFacultyBtn")
                page.wait_for_function("() => document.getElementById('portfolioRows').textContent.includes('Approved')")
                if screenshot_dir:
                    page.screenshot(path=str(screenshot_dir / "04_faculty_portfolio.png"))

                browser.close()
        finally:
            server.shutdown()
            server.server_close()

        assert not errors, f"Browser console/page errors: {errors}"
        print(f"PASS Omega Virtual OT 6.0 Playwright E2E -> OSATS {score_text} ({tier_text}), SQLite + Faculty verified")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
