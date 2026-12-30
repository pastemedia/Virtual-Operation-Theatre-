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
                page.click("#closePortfolioBtn")

                # 7. Switch Procedure -> Laparoscopic Appendectomy (Perforated case w/ RLQ CT + purulent lavage)
                page.select_option("#procedureSelect", "appendectomy")
                page.select_option("#caseSelect", "perforated_appendicitis")
                page.locator("#ctSlice").fill("12")
                page.locator("#ctSlice").dispatch_event("input")
                page.wait_for_timeout(120)
                if screenshot_dir:
                    page.screenshot(path=str(screenshot_dir / "05_appendectomy_rlq_ct.png"))

                page.click("#checkAllWho")
                page.click("#startOpBtn")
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
                      sim.selectTool('clipper');
                      sim.moveRight(sim.anatomy.arteryTarget.pos[0], sim.anatomy.arteryTarget.pos[1]);
                      sim.setJawAngle(sim.anatomy.arteryTarget.targetAngle);
                      sim.performDiscreteAction();
                      sim.step();
                      sim.selectTool('shears');
                      sim.moveRight(sim.anatomy.arteryTarget.pos[0], sim.anatomy.arteryTarget.pos[1]);
                      sim.performDiscreteAction();
                      sim.step();
                      if (sim.bleed && !sim.bleed.controlled) {
                        sim.selectTool('pad');
                        sim.moveRight(sim.bleed.pos[0], sim.bleed.pos[1]);
                        sim.rightActive = true;
                        for (let i = 0; i < 35 && !sim.bleed.controlled; i++) sim.step();
                        sim.rightActive = false;
                      }
                      window.__omegaTheatre.updateHud();
                    }"""
                )
                page.click("#confirmCvsBtn")
                page.evaluate(
                    """() => {
                      const sim = window.__omegaTheatre.getSim();
                      sim.selectTool('clipper');
                      for (const lig of sim.anatomy.baseLigatures) {
                        sim.moveRight(lig.pos[0], lig.pos[1]);
                        sim.setJawAngle(lig.targetAngle);
                        sim.performDiscreteAction();
                        sim.step();
                      }
                      sim.selectTool('shears');
                      sim.moveRight(sim.anatomy.divisionSite.pos[0], sim.anatomy.divisionSite.pos[1]);
                      sim.performDiscreteAction();
                      sim.selectTool('suction');
                      sim.rightActive = true;
                      for (let i = 0; i < 70; i++) sim.step();
                      sim.rightActive = false;
                      window.__omegaTheatre.updateHud();
                    }"""
                )
                page.wait_for_timeout(120)
                if screenshot_dir:
                    page.screenshot(path=str(screenshot_dir / "06_appendectomy_stump_lavage.png"))
                page.click("#bagSpecimenBtn")
                page.click("#finishOpBtn")
                page.wait_for_selector("#debriefDialog[open]")
                page.wait_for_function("() => document.getElementById('saveStatus').textContent.includes('SQLite')")
                app_score = page.locator("#debriefScore").text_content()
                app_tier = page.locator("#debriefTier").text_content()
                assert "/100" in app_score, f"Unexpected Appendectomy OSATS score: {app_score}"
                page.click("#closeDebriefBtn")

                # 8. Switch Procedure -> Vascular Trauma & Arterial Repair (Carotid Injury w/ Arterial CTA + Doppler)
                page.select_option("#procedureSelect", "vascular")
                page.select_option("#caseSelect", "carotid_patch")
                page.locator("#ctSlice").fill("12")
                page.locator("#ctSlice").dispatch_event("input")
                page.wait_for_timeout(120)
                if screenshot_dir:
                    page.screenshot(path=str(screenshot_dir / "07_vascular_cta_bleed.png"))

                page.click("#checkAllWho")
                page.click("#startOpBtn")
                page.evaluate(
                    """() => {
                      const sim = window.__omegaTheatre.getSim();
                      sim.selectTool('clipper');
                      sim.setJawAngle(0);
                      for (const side of ['proximal', 'distal']) {
                        const c = sim.anatomy.clamps[side];
                        sim.moveRight(c.pos[0], c.pos[1]);
                        sim.performDiscreteAction();
                        sim.step();
                      }
                      sim.selectTool('suction');
                      sim.rightActive = true;
                      for (let i = 0; i < 40; i++) sim.step();
                      sim.rightActive = false;
                      sim.selectTool('dissector');
                      for (const site of sim.anatomy.debrideSites) {
                        sim.moveRight(site.pos[0], site.pos[1]);
                        sim.rightActive = true;
                        for (let i = 0; i < 30 && !site.cleared; i++) sim.step();
                        sim.rightActive = false;
                      }
                      sim.autoRetractOptimal();
                      window.__omegaTheatre.updateHud();
                    }"""
                )
                page.click("#confirmCvsBtn")
                page.evaluate(
                    """() => {
                      const sim = window.__omegaTheatre.getSim();
                      sim.selectTool('hook');
                      sim.setJawAngle(0);
                      for (const s of sim.anatomy.sutureSites) {
                        sim.moveRight(s.pos[0], s.pos[1]);
                        sim.performDiscreteAction();
                        sim.step();
                      }
                      sim.selectTool('clipper');
                      for (const side of ['distal', 'proximal']) {
                        const c = sim.anatomy.clamps[side];
                        sim.moveRight(c.pos[0], c.pos[1]);
                        sim.performDiscreteAction();
                        sim.step();
                      }
                      if (sim.bleed && !sim.bleed.controlled) {
                        sim.selectTool('pad');
                        sim.moveRight(sim.bleed.pos[0], sim.bleed.pos[1]);
                        sim.rightActive = true;
                        for (let i = 0; i < 30 && !sim.bleed.controlled; i++) sim.step();
                        sim.rightActive = false;
                      }
                      sim.selectTool('suction');
                      sim.rightActive = true;
                      for (let i = 0; i < 30; i++) sim.step();
                      sim.rightActive = false;
                      sim.selectTool('shears');
                      sim.moveRight(sim.anatomy.dopplerSite.pos[0], sim.anatomy.dopplerSite.pos[1]);
                      sim.performDiscreteAction();
                      window.__omegaTheatre.updateHud();
                    }"""
                )
                page.wait_for_timeout(120)
                if screenshot_dir:
                    page.screenshot(path=str(screenshot_dir / "08_vascular_repaired_doppler.png"))
                page.click("#finishOpBtn")
                page.wait_for_selector("#debriefDialog[open]")
                page.wait_for_function("() => document.getElementById('saveStatus').textContent.includes('SQLite')")
                vasc_score = page.locator("#debriefScore").text_content()
                vasc_tier = page.locator("#debriefTier").text_content()
                assert "/100" in vasc_score, f"Unexpected Vascular OSATS score: {vasc_score}"

                browser.close()
        finally:
            server.shutdown()
            server.server_close()

        assert not errors, f"Browser console/page errors: {errors}"
        print(
            f"PASS Omega Virtual OT 6.2 Playwright E2E -> Chole {score_text} ({tier_text}) + "
            f"Appendectomy {app_score} ({app_tier}) + Vascular {vasc_score} ({vasc_tier}), SQLite + Faculty verified"
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
