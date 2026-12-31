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

                # 1. Verify Full-Body 3D Supine Patient Rendering, Pre-Op CT scrubber & WHO Time-Out
                page.wait_for_timeout(180)
                initial_cam_mode = page.evaluate("() => window.__omegaTheatre.getScene()?.cameraMode")
                assert initial_cam_mode == "full_body", f"Expected full_body default camera mode, got {initial_cam_mode}"
                full_body_pins = page.locator("#anatomyOverlay .anat-pin").count()
                assert full_body_pins >= 3, f"Expected full-body clinical landmarks, got {full_body_pins}"

                page.locator("#ctSlice").fill("13")
                page.locator("#ctSlice").dispatch_event("input")
                if screenshot_dir:
                    page.screenshot(path=str(screenshot_dir / "01_briefing_ct_who.png"))
                    page.screenshot(path=str(screenshot_dir / "37_full_body_supine_patient.png"))

                # Verify Translucent Internal Anatomy & Procedure-Aware Fenestrated Sterile Drapes + 3-Plane MPR
                page.select_option("#bodyModeSelect", "translucent")
                page.wait_for_timeout(160)
                assert page.evaluate("() => window.__omegaTheatre.getScene()?.bodyMode") == "translucent"
                if screenshot_dir:
                    page.screenshot(path=str(screenshot_dir / "38_full_body_translucent_anatomy.png"))

                page.select_option("#bodyModeSelect", "draped")
                page.click("#planeCoronalBtn")
                page.wait_for_timeout(160)
                assert page.evaluate("() => window.__omegaTheatre.getScene()?.bodyMode") == "draped"
                if screenshot_dir:
                    page.screenshot(path=str(screenshot_dir / "39_full_body_or_suite_draped.png"))
                page.click("#planeAxialBtn")
                page.select_option("#bodyModeSelect", "full")
                page.wait_for_timeout(100)

                # Verify Interactive Freehand Incision & Suturing Lab Modal
                page.click("#sutureLabBtn")
                page.wait_for_selector("#sutureLabDialog[open]")
                page.evaluate(
                    """() => {
                      const c = document.getElementById('sutureLabCanvas');
                      const r = c.getBoundingClientRect();
                      const fire = (type, fx, fy) => c.dispatchEvent(new PointerEvent(type, { clientX: r.left + r.width * fx, clientY: r.top + r.height * fy, bubbles: true }));
                      fire('pointerdown', 0.14, 0.5);
                      for (let i = 1; i <= 14; i++) fire('pointermove', 0.14 + (i / 14) * 0.72, 0.5);
                      fire('pointerup', 0.86, 0.5);
                    }"""
                )
                page.click("#labGradeBtn")
                lab_head = page.locator("#labResultHeading").text_content() or ""
                assert "/100" in lab_head, f"Expected graded freehand incision score, got: {lab_head}"
                if screenshot_dir:
                    page.screenshot(path=str(screenshot_dir / "40_freehand_suture_lab.png"))
                page.click("#closeSutureLabBtn")

                # Verify 3D Z-Depth & Laparoscopic Fulcrum toggle
                page.evaluate("() => window.__omegaTheatre.setInstrumentDepth(6)")
                assert "6 mm" in (page.locator("#depthVal").text_content() or "")
                page.evaluate("() => window.__omegaTheatre.setInstrumentDepth(0)")
                page.click("#fulcrumBtn")
                assert "ON" in (page.locator("#fulcrumBtn").text_content() or "")
                page.click("#fulcrumBtn")

                # === Omega Virtual OT 9.0 Verification ===
                # A. Volumetric 3D MPR + MIP + live HU cursor probe on #ctCanvas
                page.click("#volumetricMprBtn")
                page.wait_for_timeout(120)
                page.click("#planeMipBtn")
                page.wait_for_timeout(120)
                page.evaluate("() => window.__omegaTheatre.updateHuProbeReadout(0.38, 0.42)")
                page.evaluate("() => window.__omegaTheatre.setMprPlane('axial')")
                page.wait_for_timeout(120)
                hu_text = page.locator("#ctHuProbe").text_content() or ""
                assert "HU:" in hu_text, f"Expected live HU probe readout, got: {hu_text}"
                if screenshot_dir:
                    page.screenshot(path=str(screenshot_dir / "43_v9_volumetric_mpr_hu_probe.png"))
                page.click("#volumetricMprBtn")

                # B. Sculpted Lofted Full-Body 3D OR + Live WebGL Performance Telemetry HUD
                page.evaluate("() => { window.scrollTo(0, 0); window.__omegaTheatre.setCameraMode('full_body'); window.__omegaTheatre.setBodyMode('full'); }")
                page.wait_for_timeout(350)
                perf_snap = page.evaluate("() => window.__omegaTheatre.getPerfSnapshot()")
                assert perf_snap and perf_snap["drawCalls"] > 0 and perf_snap["triangles"] > 500, f"Expected live WebGL perf telemetry, got: {perf_snap}"
                if screenshot_dir:
                    page.screenshot(path=str(screenshot_dir / "41_v9_sculpted_full_body_or.png"))

                page.click("#checkAllWho")
                page.click("#startOpBtn")
                page.wait_for_selector("#operativePane:not([hidden])")
                op_cam_mode = page.evaluate("() => window.__omegaTheatre.getScene()?.cameraMode")
                assert op_cam_mode == "operate", f"Expected operate camera mode after startOpBtn, got {op_cam_mode}"

                # C. Real-Time 1,008-Vertex 3D Deformable Soft-Tissue Cut, Cautery & 3D Braided Suturing
                page.click("#deformableModeBtn")
                assert "ON" in (page.locator("#deformableModeBtn").text_content() or "")
                page.evaluate(
                    """() => {
                      const sc = window.__omegaTheatre.getScene();
                      const df = sc.deformableField;
                      for (let s = 0; s <= 24; s++) {
                        const x = -11 + (22 * s) / 24;
                        const toolId = s > 13 ? 'hook' : 'dissector';
                        for (let k = 0; k < 5; k++) {
                          df.applyContact(x, 0, 5.5, { toolId, active: true, dt: 0.03 });
                          df.step(0.02);
                        }
                      }
                      window.__omegaTheatre.addDeformableSuture(-7, 0);
                      window.__omegaTheatre.addDeformableSuture(-1, 0);
                      window.__omegaTheatre.addDeformableSuture(5, 0);
                      for (let i = 0; i < 15; i++) df.step(0.02);
                      sc.render(window.__omegaTheatre.getSim(), 0.016);
                    }"""
                )
                page.wait_for_timeout(150)
                def_metrics = page.evaluate("() => window.__omegaTheatre.getScene().getDeformableMetrics()")
                assert def_metrics["vertexCount"] == 1008, f"Expected 1008 deformable vertices, got {def_metrics}"
                assert def_metrics["incisedVertices"] > 10 and def_metrics["sutureCount"] == 3, f"Unexpected deformable metrics: {def_metrics}"
                if screenshot_dir:
                    page.screenshot(path=str(screenshot_dir / "42_v9_3d_deformable_cut_suture.png"))
                page.click("#deformableModeBtn")
                assert "OFF" in (page.locator("#deformableModeBtn").text_content() or "")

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
                page.click("#closeDebriefBtn")

                # 9. Switch Procedure -> Laparoscopic Inguinal Hernia Repair (TAPP) + Interactive Kinematic Replay
                page.select_option("#procedureSelect", "hernia")
                page.select_option("#caseSelect", "indirect_inguinal")
                page.locator("#ctSlice").fill("14")
                page.locator("#ctSlice").dispatch_event("input")
                page.wait_for_timeout(120)
                if screenshot_dir:
                    page.screenshot(path=str(screenshot_dir / "09_hernia_mpo_ct.png"))

                page.click("#checkAllWho")
                page.click("#startOpBtn")
                page.evaluate(
                    """() => {
                      const sim = window.__omegaTheatre.getSim();
                      sim.autoRetractOptimal();
                      sim.selectTool('hook');
                      for (const site of sim.anatomy.flapSites) {
                        sim.moveRight(site.pos[0], site.pos[1]);
                        sim.rightActive = true;
                        for (let i = 0; i < 60 && !site.cleared; i++) sim.step();
                        sim.rightActive = false;
                      }
                      sim.selectTool('dissector');
                      for (const site of sim.anatomy.sacSites) {
                        sim.moveRight(site.pos[0], site.pos[1]);
                        sim.rightActive = true;
                        for (let i = 0; i < 70 && !site.cleared; i++) sim.step();
                        sim.rightActive = false;
                      }
                      window.__omegaTheatre.updateHud();
                    }"""
                )
                page.click("#confirmCvsBtn")
                page.click("#deployMeshBtn")
                page.evaluate(
                    """() => {
                      const sim = window.__omegaTheatre.getSim();
                      sim.selectTool('clipper');
                      for (const t of sim.anatomy.tackTargets) {
                        sim.moveRight(t.pos[0], t.pos[1]);
                        sim.performDiscreteAction();
                        for (let i = 0; i < 12; i++) sim.step();
                      }
                      window.__omegaTheatre.updateHud();
                    }"""
                )
                page.wait_for_timeout(140)
                if screenshot_dir:
                    page.screenshot(path=str(screenshot_dir / "10_hernia_mesh_tacks.png"))

                page.evaluate(
                    """() => {
                      const sim = window.__omegaTheatre.getSim();
                      sim.selectTool('shears');
                      for (const c of sim.anatomy.closureSites) {
                        sim.moveRight(c.pos[0], c.pos[1]);
                        sim.performDiscreteAction();
                        for (let i = 0; i < 12; i++) sim.step();
                      }
                      window.__omegaTheatre.updateHud();
                    }"""
                )
                page.click("#finishOpBtn")
                page.wait_for_selector("#debriefDialog[open]")
                page.wait_for_function("() => document.getElementById('saveStatus').textContent.includes('SQLite')")
                hernia_score = page.locator("#debriefScore").text_content()
                hernia_tier = page.locator("#debriefTier").text_content()
                assert "/100" in hernia_score, f"Unexpected Hernia OSATS score: {hernia_score}"

                # Launch Interactive Operative Kinematic Replay directly from Debrief
                page.click("#openReplayBtn")
                page.wait_for_selector("#replayDialog[open]")
                cue_count = page.locator("#replayCueChips .cue-chip").count()
                assert cue_count >= 3, f"Expected >= 3 coaching cue chips in Replay, got {cue_count}"
                page.locator("#replayCueChips .cue-chip").nth(1).click()
                page.wait_for_timeout(140)
                if screenshot_dir:
                    page.screenshot(path=str(screenshot_dir / "11_operative_replay.png"))
                page.click("#closeReplayBtn")
                page.click("#closeDebriefBtn")

                # Verify Replay button inside SQLite Faculty Portfolio loads persisted replayFrames via /api/cases/<id>
                page.click("#portfolioBtn")
                page.wait_for_selector("#portfolioDialog[open]")
                page.locator("#portfolioRows button[data-replay]").first.click()
                page.wait_for_selector("#replayDialog[open]")
                replay_meta = page.locator("#replayMeta").text_content()
                assert "telemetry frames @ 5 Hz" in replay_meta, f"Unexpected replay meta: {replay_meta}"
                page.click("#closeReplayBtn")
                page.click("#closePortfolioBtn")

                # 10. Switch Procedure -> Emergency Tube Thoracostomy (Right Tension Pneumothorax) + 5-Specialty Curriculum Progression
                page.select_option("#procedureSelect", "thoracostomy")
                page.select_option("#caseSelect", "tension_pneumothorax")
                page.locator("#ctSlice").fill("12")
                page.locator("#ctSlice").dispatch_event("input")
                page.wait_for_timeout(120)
                if screenshot_dir:
                    page.screenshot(path=str(screenshot_dir / "12_thoracostomy_ct_ribs.png"))

                page.click("#checkAllWho")
                page.click("#startOpBtn")
                page.evaluate(
                    """() => {
                      const sim = window.__omegaTheatre.getSim();
                      sim.autoRetractOptimal();
                      sim.selectTool('hook');
                      for (const site of sim.anatomy.incisionSites) {
                        sim.moveRight(site.pos[0], site.pos[1]);
                        sim.rightActive = true;
                        for (let i = 0; i < 45 && !site.cleared; i++) sim.step();
                        sim.rightActive = false;
                      }
                      sim.selectTool('dissector');
                      for (const site of sim.anatomy.dissectionSites) {
                        sim.moveRight(site.pos[0], site.pos[1]);
                        sim.rightActive = true;
                        for (let i = 0; i < 65 && !site.cleared; i++) sim.step();
                        sim.rightActive = false;
                      }
                      sim.selectTool('pad');
                      for (const site of sim.anatomy.sweepSites) {
                        sim.moveRight(site.pos[0], site.pos[1]);
                        sim.rightActive = true;
                        for (let i = 0; i < 65 && !site.cleared; i++) sim.step();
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
                      for (const t of sim.anatomy.tubeTargets) {
                        sim.moveRight(t.pos[0], t.pos[1]);
                        sim.performDiscreteAction();
                        for (let i = 0; i < 10; i++) sim.step();
                      }
                      sim.selectTool('suction');
                      sim.rightActive = true;
                      for (let i = 0; i < 120 && sim.phase === 'tube_insertion'; i++) sim.step();
                      sim.rightActive = false;
                      for (let i = 0; i < 50; i++) sim.step();
                      sim.selectTool('shears');
                      for (const s of sim.anatomy.sutureSites) {
                        sim.moveRight(s.pos[0], s.pos[1]);
                        sim.performDiscreteAction();
                        for (let i = 0; i < 10; i++) sim.step();
                      }
                      window.__omegaTheatre.updateHud();
                    }"""
                )
                page.click("#verifyWaterSealBtn")
                page.wait_for_timeout(140)
                if screenshot_dir:
                    page.screenshot(path=str(screenshot_dir / "13_thoracostomy_reexpanded.png"))

                page.click("#finishOpBtn")
                page.wait_for_selector("#debriefDialog[open]")
                page.wait_for_function("() => document.getElementById('saveStatus').textContent.includes('SQLite')")
                thor_score = page.locator("#debriefScore").text_content()
                thor_tier = page.locator("#debriefTier").text_content()
                assert "/100" in thor_score, f"Unexpected Thoracostomy OSATS score: {thor_score}"
                page.click("#closeDebriefBtn")

                # Open Surgeon Log & Curriculum and verify 5/12 Specialties Autonomous before completing Sleeve, Airway, Colon, Neuro, OB/GYN, Ortho & CABG
                page.click("#portfolioBtn")
                page.wait_for_selector("#portfolioDialog[open]")
                curr_badge_5 = page.locator("#curriculumCompletionBadge").text_content()
                assert "42% Autonomous (5/12 Specialties)" in curr_badge_5, f"Unexpected 5/12 curriculum badge: {curr_badge_5}"
                page.wait_for_timeout(120)
                if screenshot_dir:
                    page.screenshot(path=str(screenshot_dir / "14_curriculum_progression.png"))
                page.click("#closePortfolioBtn")

                # 11. Timed OSCE Examination Mode & Custom Scenario Builder -> Laparoscopic Sleeve Gastrectomy (6th specialty)
                page.click("#examBtn")
                page.wait_for_selector("#examDialog[open]")
                page.fill("#customTitle", "PGY-4 Blind Sleeve Gastrectomy OSCE")
                page.select_option("#customProcedure", "gastrectomy")
                page.select_option("#customCase", "standard_obesity")
                page.fill("#customTimeLimit", "240")
                page.fill("#customPassingScore", "85")
                page.fill("#customCrisisAt", "0")
                page.check("#customBlindMode")
                page.wait_for_timeout(120)
                if screenshot_dir:
                    page.screenshot(path=str(screenshot_dir / "15_osce_builder.png"))

                # Save scenario to SQLite & launch Blind Timed OSCE Exam
                page.click("#saveScenarioBtn")
                page.wait_for_function("() => !document.getElementById('examDialog').open")
                page.wait_for_function("() => !document.getElementById('osceTimerBox').hidden")
                assert "Guides: OFF" in (page.locator("#toggleGuides").text_content() or ""), "Blind OSCE must lock Guides OFF"
                assert page.locator("#autoRetractBtn").is_disabled(), "Blind OSCE must disable Auto-Retract"

                page.click("#checkAllWho")
                page.click("#startOpBtn")
                page.evaluate(
                    """() => {
                      const sim = window.__omegaTheatre.getSim();
                      // Manual lateral traction (since Auto-Retract is locked in Blind OSCE)
                      sim.moveLeft(10, 4);
                      sim.toggleLeftGrasp();
                      sim.selectTool('hook');
                      for (const site of sim.anatomy.mobilizationSites) {
                        sim.moveRight(site.pos[0], site.pos[1]);
                        sim.rightActive = true;
                        for (let i = 0; i < 60 && !site.cleared; i++) sim.step();
                        sim.rightActive = false;
                      }
                      window.__omegaTheatre.updateHud();
                    }"""
                )
                page.click("#insertBougieBtn")
                page.click("#confirmCvsBtn")
                page.evaluate(
                    """() => {
                      const sim = window.__omegaTheatre.getSim();
                      sim.selectTool('clipper');
                      for (const t of sim.anatomy.stapleTargets) {
                        sim.moveRight(t.pos[0], t.pos[1]);
                        sim.performDiscreteAction();
                        for (let i = 0; i < 10; i++) sim.step();
                      }
                      window.__omegaTheatre.updateHud();
                    }"""
                )
                page.wait_for_timeout(140)
                if screenshot_dir:
                    page.screenshot(path=str(screenshot_dir / "16_gastrectomy_bougie_stapler.png"))

                page.evaluate(
                    """() => {
                      const sim = window.__omegaTheatre.getSim();
                      sim.selectTool('shears');
                      for (const leak of sim.anatomy.leakSites) {
                        sim.moveRight(leak.pos[0], leak.pos[1]);
                        sim.performDiscreteAction();
                        for (let i = 0; i < 10; i++) sim.step();
                      }
                      window.__omegaTheatre.updateHud();
                    }"""
                )
                page.click("#extractRemnantBtn")
                page.click("#finishOpBtn")
                page.wait_for_selector("#debriefDialog[open]")
                page.wait_for_function("() => document.getElementById('saveStatus').textContent.includes('SQLite')")
                gast_score = page.locator("#debriefScore").text_content()
                gast_tier = page.locator("#debriefTier").text_content()
                osce_verdict = page.locator("#debriefOsceBanner").text_content() or ""
                assert "/100" in gast_score, f"Unexpected Sleeve Gastrectomy OSATS score: {gast_score}"
                assert "OSCE PASS" in osce_verdict, f"Expected OSCE PASS verdict banner, got: {osce_verdict}"
                page.click("#closeDebriefBtn")

                # 12. Multi-Station Board OSCE Circuit -> Station 1/3: Emergency Surgical Cricothyroidotomy (7th specialty)
                page.click("#examBtn")
                page.wait_for_selector("#examDialog[open]")
                page.locator("#osceCircuitList button").first.click()
                page.wait_for_function("() => !document.getElementById('examDialog').open")
                circuit_lbl = page.locator("#osceTimerLabel").text_content() or ""
                assert "CIRCUIT 1/3" in circuit_lbl, f"Expected CIRCUIT 1/3 label, got: {circuit_lbl}"

                page.locator("#ctSlice").fill("10")
                page.locator("#ctSlice").dispatch_event("input")
                page.click("#checkAllWho")
                page.click("#startOpBtn")
                page.evaluate(
                    """() => {
                      const sim = window.__omegaTheatre.getSim();
                      sim.moveLeft(0, 9.5);
                      sim.toggleLeftGrasp();
                      sim.selectTool('hook');
                      for (const site of sim.anatomy.skinSites) {
                        sim.moveRight(site.pos[0], site.pos[1]);
                        sim.rightActive = true;
                        for (let i = 0; i < 45 && !site.cleared; i++) sim.step();
                        sim.rightActive = false;
                      }
                      const stab = sim.anatomy.membraneSites[0];
                      sim.moveRight(stab.pos[0], stab.pos[1]);
                      sim.rightActive = true;
                      for (let i = 0; i < 45 && !stab.cleared; i++) sim.step();
                      sim.rightActive = false;
                      sim.selectTool('dissector');
                      const dilate = sim.anatomy.membraneSites[1];
                      sim.moveRight(dilate.pos[0], dilate.pos[1]);
                      sim.rightActive = true;
                      for (let i = 0; i < 45 && !dilate.cleared; i++) sim.step();
                      sim.rightActive = false;
                      window.__omegaTheatre.updateHud();
                    }"""
                )
                page.click("#insertAirwayBougieBtn")
                page.click("#confirmCvsBtn")
                page.evaluate(
                    """() => {
                      const sim = window.__omegaTheatre.getSim();
                      sim.selectTool('clipper');
                      for (const t of sim.anatomy.ettTargets) {
                        sim.moveRight(t.pos[0], t.pos[1]);
                        sim.performDiscreteAction();
                        for (let i = 0; i < 8; i++) sim.step();
                      }
                      window.__omegaTheatre.updateHud();
                    }"""
                )
                page.click("#confirmVentilationBtn")
                page.evaluate(
                    """() => {
                      const sim = window.__omegaTheatre.getSim();
                      for (let i = 0; i < 45; i++) sim.step();
                      sim.selectTool('shears');
                      for (const s of sim.anatomy.sutureSites) {
                        sim.moveRight(s.pos[0], s.pos[1]);
                        sim.performDiscreteAction();
                        for (let i = 0; i < 8; i++) sim.step();
                      }
                      window.__omegaTheatre.updateHud();
                    }"""
                )
                page.wait_for_timeout(140)
                if screenshot_dir:
                    page.screenshot(path=str(screenshot_dir / "18_cricothyroidotomy_airway.png"))

                page.click("#finishOpBtn")
                page.wait_for_selector("#debriefDialog[open]")
                page.wait_for_function("() => document.getElementById('saveStatus').textContent.includes('SQLite')")
                cric_score = page.locator("#debriefScore").text_content()
                cric_tier = page.locator("#debriefTier").text_content()
                cric_osce = page.locator("#debriefOsceBanner").text_content() or ""
                assert "/100" in cric_score, f"Unexpected Cricothyroidotomy OSATS score: {cric_score}"
                assert "OSCE PASS" in cric_osce, f"Expected OSCE PASS for Cricothyroidotomy, got: {cric_osce}"
                assert page.locator("#nextCircuitBtn").is_visible(), "Expected Next OSCE Station button in Board Circuit"
                assert "Next OSCE Station (2/3)" in (page.locator("#nextCircuitBtn").text_content() or "")
                page.click("#closeDebriefBtn")

                # Verify JSON Case Import Replay loader works directly on exported record object
                imported_ok = page.evaluate(
                    """() => {
                      const sim = window.__omegaTheatre.getSim();
                      const rec = sim.exportRecord();
                      return window.__omegaTheatre.importCaseJsonObject({ record: rec });
                    }"""
                )
                assert imported_ok is True, "importCaseJsonObject should open Replay modal for valid exported JSON"
                page.wait_for_selector("#replayDialog[open]")
                page.click("#closeReplayBtn")

                # 13. Procedure #8 -> Laparoscopic Right Hemicolectomy (CME + ICG NIR Fluorescence + Camera Presets)
                page.evaluate("() => window.__omegaTheatre.exitOsceExam()")
                page.select_option("#procedureSelect", "colectomy")
                page.select_option("#caseSelect", "cecal_adenocarcinoma")
                page.click("#checkAllWho")
                page.click("#startOpBtn")
                # Verify 3D Camera Angle Presets work live
                page.click("#camCloseupBtn")
                page.click("#camOverviewBtn")
                page.evaluate(
                    """() => {
                      const sim = window.__omegaTheatre.getSim();
                      sim.autoRetractOptimal();
                      sim.selectTool('hook');
                      for (const site of sim.anatomy.medialSites) {
                        sim.moveRight(site.pos[0], site.pos[1]);
                        sim.rightActive = true;
                        for (let i = 0; i < 60 && !site.cleared; i++) sim.step();
                        sim.rightActive = false;
                      }
                      sim.selectTool('clipper');
                      for (const c of sim.anatomy.pedicleClips) {
                        sim.moveRight(c.pos[0], c.pos[1]);
                        sim.performDiscreteAction();
                        for (let i = 0; i < 8; i++) sim.step();
                      }
                      window.__omegaTheatre.updateHud();
                    }"""
                )
                page.click("#confirmCvsBtn")
                page.evaluate(
                    """() => {
                      const sim = window.__omegaTheatre.getSim();
                      sim.selectTool('shears');
                      sim.moveRight(sim.anatomy.pedicleDivideSite.pos[0], sim.anatomy.pedicleDivideSite.pos[1]);
                      sim.performDiscreteAction();
                      sim.selectTool('hook');
                      for (const site of sim.anatomy.lateralSites) {
                        sim.moveRight(site.pos[0], site.pos[1]);
                        sim.rightActive = true;
                        for (let i = 0; i < 60 && !site.cleared; i++) sim.step();
                        sim.rightActive = false;
                      }
                      sim.selectTool('clipper');
                      for (const st of sim.anatomy.stapleTargets) {
                        sim.moveRight(st.pos[0], st.pos[1]);
                        sim.performDiscreteAction();
                        for (let i = 0; i < 10; i++) sim.step();
                      }
                      window.__omegaTheatre.updateHud();
                    }"""
                )
                # Activate Near-Infrared ICG Fluorescence Perfusion Mode & capture screenshot!
                page.click("#verifyIcgBtn")
                page.wait_for_timeout(140)
                if screenshot_dir:
                    page.screenshot(path=str(screenshot_dir / "20_colectomy_icg_nir.png"))

                page.click("#extractColonBtn")
                page.click("#finishOpBtn")
                page.wait_for_selector("#debriefDialog[open]")
                page.wait_for_function("() => document.getElementById('saveStatus').textContent.includes('SQLite')")
                col_score = page.locator("#debriefScore").text_content()
                col_tier = page.locator("#debriefTier").text_content()
                assert "/100" in col_score, f"Unexpected Right Hemicolectomy OSATS score: {col_score}"
                page.click("#closeDebriefBtn")

                # 14. Procedure #9 -> Neurosurgery: Emergency Burr Hole Craniotomy (Acute EDH) + Clinical Reference Modal
                page.select_option("#procedureSelect", "craniotomy")
                page.select_option("#caseSelect", "temporal_edh_lucid")
                page.wait_for_timeout(120)
                if screenshot_dir:
                    page.screenshot(path=str(screenshot_dir / "22_craniotomy_head_ct_edh.png"))

                # Open Clinical Reference & Keyboard Shortcuts modal for Craniotomy & verify content
                page.click("#referenceBtn")
                page.wait_for_selector("#referenceDialog[open]")
                ref_title = page.locator("#refTitle").text_content() or ""
                assert "Burr Hole Craniotomy" in ref_title, f"Unexpected Reference title: {ref_title}"
                page.wait_for_timeout(120)
                if screenshot_dir:
                    page.screenshot(path=str(screenshot_dir / "23_clinical_reference_modal.png"))
                page.click("#closeRefBtn")

                page.click("#checkAllWho")
                page.click("#startOpBtn")
                page.evaluate(
                    """() => {
                      const sim = window.__omegaTheatre.getSim();
                      sim.autoRetractOptimal();
                      sim.selectTool('dissector');
                      for (const site of sim.anatomy.exposureSites) {
                        sim.moveRight(site.pos[0], site.pos[1]);
                        sim.rightActive = true;
                        for (let i = 0; i < 60 && !site.cleared; i++) sim.step();
                        sim.rightActive = false;
                      }
                      sim.selectTool('hook');
                      for (const site of sim.anatomy.burrSites) {
                        sim.moveRight(site.pos[0], site.pos[1]);
                        sim.rightActive = true;
                        for (let i = 0; i < 70 && !site.cleared; i++) sim.step();
                        sim.rightActive = false;
                      }
                      sim.selectTool('suction');
                      for (const site of sim.anatomy.clotSites) {
                        sim.moveRight(site.pos[0], site.pos[1]);
                        sim.rightActive = true;
                        for (let i = 0; i < 70 && !site.cleared; i++) sim.step();
                        sim.rightActive = false;
                      }
                      sim.selectTool('clipper');
                      for (const site of sim.anatomy.mmaSites) {
                        sim.moveRight(site.pos[0], site.pos[1]);
                        sim.performDiscreteAction();
                        for (let i = 0; i < 8; i++) sim.step();
                      }
                      window.__omegaTheatre.updateHud();
                    }"""
                )
                page.click("#confirmCvsBtn")
                page.evaluate(
                    """() => {
                      const sim = window.__omegaTheatre.getSim();
                      sim.selectTool('shears');
                      for (const site of sim.anatomy.tackupSites) {
                        sim.moveRight(site.pos[0], site.pos[1]);
                        sim.performDiscreteAction();
                        for (let i = 0; i < 8; i++) sim.step();
                      }
                      window.__omegaTheatre.updateHud();
                    }"""
                )
                page.click("#verifyDecompressionBtn")
                page.wait_for_timeout(140)
                if screenshot_dir:
                    page.screenshot(path=str(screenshot_dir / "24_craniotomy_decompressed_field.png"))

                page.click("#finishOpBtn")
                page.wait_for_selector("#debriefDialog[open]")
                page.wait_for_function("() => document.getElementById('saveStatus').textContent.includes('SQLite')")
                neuro_score = page.locator("#debriefScore").text_content()
                neuro_tier = page.locator("#debriefTier").text_content()
                assert "/100" in neuro_score, f"Unexpected Craniotomy OSATS score: {neuro_score}"
                page.click("#closeDebriefBtn")

                # 15. Procedure #10 -> OB/GYN & Maternal-Fetal Emergency: Emergency Cesarean Section & PPH Control
                page.select_option("#procedureSelect", "cesarean")
                page.select_option("#caseSelect", "fetal_distress_stat")
                page.wait_for_timeout(120)
                if screenshot_dir:
                    page.screenshot(path=str(screenshot_dir / "26_cesarean_ob_ultrasound.png"))

                page.click("#checkAllWho")
                page.click("#startOpBtn")
                page.evaluate(
                    """() => {
                      const sim = window.__omegaTheatre.getSim();
                      sim.autoRetractOptimal();
                      sim.selectTool('dissector');
                      for (const site of sim.anatomy.bladderFlapSites) {
                        sim.moveRight(site.pos[0], site.pos[1]);
                        sim.rightActive = true;
                        for (let i = 0; i < 65 && !site.cleared; i++) sim.step();
                        sim.rightActive = false;
                      }
                      sim.selectTool('hook');
                      for (const site of sim.anatomy.hysterotomySites) {
                        sim.moveRight(site.pos[0], site.pos[1]);
                        sim.rightActive = true;
                        for (let i = 0; i < 65 && !site.cleared; i++) sim.step();
                        sim.rightActive = false;
                      }
                      window.__omegaTheatre.updateHud();
                    }"""
                )
                page.click("#confirmCvsBtn")
                page.click("#deliverNeonateBtn")
                page.evaluate(
                    """() => {
                      const sim = window.__omegaTheatre.getSim();
                      sim.selectTool('suction');
                      for (const site of sim.anatomy.placentaSites) {
                        sim.moveRight(site.pos[0], site.pos[1]);
                        sim.rightActive = true;
                        for (let i = 0; i < 65 && !site.cleared; i++) sim.step();
                        sim.rightActive = false;
                      }
                      sim.selectTool('clipper');
                      for (const site of sim.anatomy.closureSites) {
                        sim.moveRight(site.pos[0], site.pos[1]);
                        sim.performDiscreteAction();
                        for (let i = 0; i < 8; i++) sim.step();
                      }
                      window.__omegaTheatre.updateHud();
                    }"""
                )
                page.click("#confirmToneBtn")
                page.wait_for_timeout(140)
                if screenshot_dir:
                    page.screenshot(path=str(screenshot_dir / "27_cesarean_kerr_closure_tone.png"))

                page.click("#finishOpBtn")
                page.wait_for_selector("#debriefDialog[open]")
                page.wait_for_function("() => document.getElementById('saveStatus').textContent.includes('SQLite')")
                ob_score = page.locator("#debriefScore").text_content()
                ob_tier = page.locator("#debriefTier").text_content()
                assert "/100" in ob_score, f"Unexpected Cesarean OSATS score: {ob_score}"

                # Open Operative Replay directly from Debrief to verify Attending Benchmark Overlay & Path Economy %
                page.click("#openReplayBtn")
                page.wait_for_selector("#replayDialog[open]")
                replay_stats_text = page.locator("#replayStats").text_content() or ""
                assert "Path Economy" in replay_stats_text, f"Missing Path Economy KPI in Replay: {replay_stats_text}"
                assert page.locator("#replayBenchmarkToggle").is_checked(), "Attending Benchmark overlay should default ON"
                page.wait_for_timeout(140)
                if screenshot_dir:
                    page.screenshot(path=str(screenshot_dir / "28_replay_attending_benchmark.png"))
                page.click("#closeReplayBtn")
                page.click("#closeDebriefBtn")

                # 16. Procedure #11 -> Orthopedic Trauma: Intramedullary Femoral Shaft Nailing (ORIF w/ Live C-Arm + Anesthesia Drugs)
                page.select_option("#procedureSelect", "orthopedics")
                page.select_option("#caseSelect", "midshaft_transverse_femur")
                page.wait_for_timeout(120)
                if screenshot_dir:
                    page.screenshot(path=str(screenshot_dir / "30_ortho_carm_fluoro_preop.png"))

                page.click("#checkAllWho")
                page.click("#startOpBtn")
                # Administer Intra-Operative Anesthesia Resuscitation Drugs (500 mL LR + IV TXA 1g)
                page.click("#drugBolusBtn")
                page.click("#drugTxaBtn")
                anesthesia_txt = page.locator("#anesthesiaStatus").text_content() or ""
                assert "TXA" in anesthesia_txt, f"Expected TXA status confirmation, got: {anesthesia_txt}"

                # Toggle Live 3D C-Arm X-Ray Fluoroscopy Mode ON & perform reduction + guidewire + reaming + 4 interlocking bolts
                page.click("#fluoroToggleBtn")
                page.evaluate(
                    """() => {
                      const sim = window.__omegaTheatre.getSim();
                      sim.autoRetractOptimal();
                      sim.selectTool('dissector');
                      for (const site of sim.anatomy.reductionSites) {
                        sim.moveRight(site.pos[0], site.pos[1]);
                        sim.rightActive = true;
                        for (let i = 0; i < 65 && !site.cleared; i++) sim.step();
                        sim.rightActive = false;
                      }
                      sim.selectTool('hook');
                      for (const site of sim.anatomy.guidewireSites) {
                        sim.moveRight(site.pos[0], site.pos[1]);
                        sim.rightActive = true;
                        for (let i = 0; i < 65 && !site.cleared; i++) sim.step();
                        sim.rightActive = false;
                      }
                      window.__omegaTheatre.updateHud();
                    }"""
                )
                page.click("#confirmCvsBtn")
                page.evaluate(
                    """() => {
                      const sim = window.__omegaTheatre.getSim();
                      sim.selectTool('suction');
                      for (const site of sim.anatomy.reamingSites) {
                        sim.moveRight(site.pos[0], site.pos[1]);
                        sim.rightActive = true;
                        for (let i = 0; i < 65 && !site.cleared; i++) sim.step();
                        sim.rightActive = false;
                      }
                      sim.selectTool('clipper');
                      for (const site of sim.anatomy.interlockSites) {
                        sim.moveRight(site.pos[0], site.pos[1]);
                        sim.performDiscreteAction();
                        for (let i = 0; i < 8; i++) sim.step();
                      }
                      window.__omegaTheatre.updateHud();
                    }"""
                )
                page.click("#fluoroShotBtn")
                page.wait_for_timeout(140)
                if screenshot_dir:
                    page.screenshot(path=str(screenshot_dir / "31_ortho_live_carm_nail_bolts.png"))

                page.click("#finishOpBtn")
                page.wait_for_selector("#debriefDialog[open]")
                page.wait_for_function("() => document.getElementById('saveStatus').textContent.includes('SQLite')")
                ortho_score = page.locator("#debriefScore").text_content()
                ortho_tier = page.locator("#debriefTier").text_content()
                assert "/100" in ortho_score, f"Unexpected Ortho OSATS score: {ortho_score}"
                page.click("#closeDebriefBtn")

                # 17. Procedure #12 -> Cardiothoracic Surgery: Off-Pump CABG (LIMA-to-LAD w/ Octopus Stabilizer & TTFM)
                page.select_option("#procedureSelect", "cabg")
                page.select_option("#caseSelect", "proximal_lad_stenosis")
                page.wait_for_timeout(120)
                if screenshot_dir:
                    page.screenshot(path=str(screenshot_dir / "33_cabg_coronary_angiogram.png"))

                page.click("#checkAllWho")
                page.click("#startOpBtn")
                page.evaluate(
                    """() => {
                      const sim = window.__omegaTheatre.getSim();
                      sim.autoRetractOptimal();
                      sim.selectTool('dissector');
                      for (const site of sim.anatomy.epicardialSites) {
                        sim.moveRight(site.pos[0], site.pos[1]);
                        sim.rightActive = true;
                        for (let i = 0; i < 65 && !site.cleared; i++) sim.step();
                        sim.rightActive = false;
                      }
                      sim.selectTool('hook');
                      for (const site of sim.anatomy.arteriotomySites) {
                        sim.moveRight(site.pos[0], site.pos[1]);
                        sim.rightActive = true;
                        for (let i = 0; i < 65 && !site.cleared; i++) sim.step();
                        sim.rightActive = false;
                      }
                      sim.selectTool('suction');
                      for (const site of sim.anatomy.shuntSites) {
                        sim.moveRight(site.pos[0], site.pos[1]);
                        sim.rightActive = true;
                        for (let i = 0; i < 65 && !site.cleared; i++) sim.step();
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
                      for (const site of sim.anatomy.anastomosisSites) {
                        sim.moveRight(site.pos[0], site.pos[1]);
                        sim.performDiscreteAction();
                        for (let i = 0; i < 8; i++) sim.step();
                      }
                      window.__omegaTheatre.updateHud();
                    }"""
                )
                page.click("#verifyTtfmBtn")
                page.wait_for_timeout(140)
                callout_count = page.locator("#anatomyOverlay .anat-pin").count()
                assert callout_count >= 3, f"Expected >= 3 live 3D anatomy callout pins on CABG field, got {callout_count}"
                if screenshot_dir:
                    page.screenshot(path=str(screenshot_dir / "34_cabg_beating_heart_ttfm.png"))

                page.click("#finishOpBtn")
                page.wait_for_selector("#debriefDialog[open]")
                page.wait_for_function("() => document.getElementById('saveStatus').textContent.includes('SQLite')")
                cabg_score = page.locator("#debriefScore").text_content()
                cabg_tier = page.locator("#debriefTier").text_content()
                assert "/100" in cabg_score, f"Unexpected CABG OSATS score: {cabg_score}"
                coach_summary = page.locator("#coachSummary").text_content() or ""
                assert len(coach_summary) > 15, f"Expected Attending Coach summary in Debrief, got: {coach_summary}"
                assert page.locator("#launchRecommendedDrillBtn").is_visible(), "Expected 1-Click Launch Next Drill button"
                page.wait_for_timeout(140)
                if screenshot_dir:
                    page.screenshot(path=str(screenshot_dir / "36_debrief_radar_coach.png"))
                page.click("#closeDebriefBtn")

                # Verify Surgeon Log & Curriculum now shows 100% Autonomous (12/12 Specialties) + Cohort Leaderboard + Print Transcript!
                page.click("#portfolioBtn")
                page.wait_for_selector("#portfolioDialog[open]")
                curr_badge = page.locator("#curriculumCompletionBadge").text_content()
                assert "100% Autonomous (12/12 Specialties)" in curr_badge, f"Unexpected 12/12 curriculum badge: {curr_badge}"
                assert page.locator("#printTranscriptBtn").is_visible(), "Expected Print Transcript button visible in Portfolio"
                lb_rows = page.locator("#cohortLeaderboardBody tr").count()
                assert lb_rows >= 2, f"Expected >= 2 surgeons in Cohort Leaderboard, got {lb_rows}"
                page.wait_for_timeout(140)
                if screenshot_dir:
                    page.screenshot(path=str(screenshot_dir / "35_curriculum_12_specialties.png"))
                page.click("#closePortfolioBtn")

                # Verify GET /api/transcript returns HTTP 200 HTML with 100% (12 / 12) readiness
                tr_status = page.evaluate(
                    """async () => {
                      const r = await fetch('/api/transcript');
                      const txt = await r.text();
                      return { ok: r.ok, status: r.status, hasTitle: txt.includes('12-Specialty Competency Transcript'), hasTwelve: txt.includes('12 / 12') };
                    }"""
                )
                assert tr_status["ok"] and tr_status["hasTitle"] and tr_status["hasTwelve"], f"Transcript check failed: {tr_status}"

                browser.close()
        finally:
            server.shutdown()
            server.server_close()

        assert not errors, f"Browser console/page errors: {errors}"
        print(
            f"PASS Omega Virtual OT 7.2 Playwright E2E -> Chole {score_text} + Append {app_score} + "
            f"Vascular {vasc_score} + Hernia {hernia_score} + Thoracostomy {thor_score} + "
            f"Sleeve {gast_score} + Cric {cric_score} + Colon {col_score} + Neuro {neuro_score} + "
            f"OB/GYN {ob_score} + Ortho {ortho_score} + CABG {cabg_score} ({cabg_tier}) + "
            f"3D Callouts ({callout_count}) + OSATS Radar/Coach + Leaderboard ({lb_rows}) + "
            f"Transcript + Curriculum ({curr_badge}), SQLite verified"
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
