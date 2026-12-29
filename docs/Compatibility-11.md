# Omega Virtual OT 1.1 | Anatomy lab

## Run an exercise

Open **evidence/dashboard.html** in a desktop browser with WebGL. The file includes Three.js, scenery, controls and the earlier exercises. No server or network is needed. In a staged Windows kit use Dashboard.cmd and select **Anatomy · Browser**. The default HTML file association must point to a browser.

Choose the liver and gallbladder for a straight release line or the kidney for a curved line. Both use stylized geometry and a synthetic membrane. The visible anatomical shapes provide spatial context. The tab, seam and simulated vessel define the interactive area. These are simulator controls and arbitrary targets for a coordination exercise. They have no clinical interpretation.

| Phase | Pointer | Keyboard |
|---|---|---|
| Grasp | Press the lower mint ring | Move the left tool with WASD and press E at the tab |
| Tension | Drag up to the guide and let go to keep the tab locked | Hold W to lift the tab |
| Cut | Click the amber link, then follow the next highlight | Move with arrows and press Enter once per cut |
| Leak recovery | Hold on the leak or use the assisted pressure button | Move the shears to the leak and hold P |
| Release | Tap the locked ring after all nine links open | Press E again |
| Review | Select End & save | Use Tab to focus the button and activate it |

Use Pause or Space to pause. A focus change also pauses the exercise. If the grasper slips, return to the original tab. The pull must reach 7 model mm upward and stay within 15 mm total displacement for cutting. Pulling past 18 mm detaches it. The pressure target requires 75 consecutive 20 ms simulation ticks. Moving away resets the hold. The assisted button places the tool at the leak automatically, so compare runs made with similar input methods.

## Mechanics and assessment

The WebGL scene uses an orthographic camera and two separate deforming mesh strips. Grasper displacement drives local vertex displacement. Each of nine links releases once in order. Cut edges separate locally and stay open on release. Cuts elsewhere on the membrane leave visual marks. Cutting the modeled vessel creates a pulsating pool and locks further cutting until recovery. The bleeding index integrates 1 arbitrary unit per simulated second while active and 0.18 while pressure is applied. The index never decreases. It is unrelated to blood volume, pressure or Pulse physiology.

This is a constrained, kinematic exercise with a prescribed seam. It has no free-form cutting, tissue fracture solver, organ injury model, haptics or calibrated forces. The two exercises run locally in JavaScript. The separate live Godot scenes retain their own SOFA and Pulse integrations.

**End & save** records a completed or partial run. Reports also distinguish interruptions. Accuracy is the number of released links divided by eligible cuts, including mistakes and vessel contacts. Blocked attempts are listed separately. Stable traction measures the fraction of held ticks in the usable range. Reports include peak pull, slips, leak count, recovery count, bleeding time, cumulative index and a top view of both instrument paths. Pointer jumps contribute straight segments between sampled simulation positions. Tool travel describes the model, not physical hand motion. There is no composite grade.

Export JSON to retain the report, sampled coordinates and up to 500 timed events. The chart uses the same sampling and storage rules as [1.0](Compatibility-10.md). The browser retains up to 20 runs when local storage is available. File URL storage varies across browsers. Export before moving the file. Browser records do not enter the desktop SQLite journal or CSV.

## Reproduce from the source archive

Use Python 3, Node.js and Playwright with Chromium. The browser test expects /usr/bin/chromium. Use trusted input pages from the archive. The packer verifies the embedded Three.js r160 digest.

```sh
mkdir -p out/results11
python apps/dashboard/build.py evidence out/results11/dashboard.html
node tests/anatomy.cjs
python tests/anatomy_browser.py
python tests/dashboard_browser.py out/results11/dashboard.html /usr/bin/chromium out/results11/legacy.png
```

The first browser test drives the grasper and shears with pointer events, causes a deliberate miss and leak on the liver, controls it, releases all nine links on each model and checks exported JSON and history. The second covers the earlier exercises. Both use an intercepted Chromium test origin. Direct file associations and native Windows 11 remain unverified. The Windows kit copies evidence/dashboard.html or the repository build at out/results11/dashboard.html. Keep the page current before staging.

## Review

My subjective assessment for this specific exercise rose from **5/10 on the first prototype to 8/10**. I used SOFA's separation of mechanics and visualization, 3D Slicer's distinguishable anatomical structures and the explicit task metrics in laparoscopic practice simulators as reference points. This was a design comparison without clinical benchmarking. On a two-point scale per category, model legibility improved from 1 to 1.5, interaction fidelity from 0.5 to 1, guidance from 1 to 1.5, measurement clarity from 1.5 to 2 and regression coverage from 1 to 2. Review corrected premature seam separation, rounded the membrane edges, added surface texture, distinguished partial runs and verified interrupted pressure, slips and clean and error-containing trials. Clinical validation and W01–W04 remain open.

## Evidence in this download

The liver test completed nine links in eleven eligible attempts, with one misplaced cut and one controlled leak. The kidney test completed nine in nine. These are automated test cases. See evidence/liver.json, renal.json and report.png. The mechanics checks and browser logs are in mechanics.txt, anatomy.txt and browser.txt. After a final wording edit, the report was rendered again from the liver export. The 34 Python tests, coordinator, Godot headless dashboard and PowerShell syntax results are in tests.txt. Staging and lab MSI build records are in staging.txt and msi.txt. The unsigned MSI is excluded from the download. No 1.1 installer execution or Windows acceptance is claimed.
