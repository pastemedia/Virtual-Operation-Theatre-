# Omega Virtual OT 3.1 | Retraction and mixed flow

Open **Omega-Virtual-OT-3.1.html** in a desktop WebGL browser. The ZIP includes the same page at **evidence/dashboard.html** with the source and verification results. If local file restrictions interfere, run the following from the extracted project, then open [the dashboard](http://127.0.0.1:8190/dashboard.html).

```sh
python -m http.server 8190 --bind 127.0.0.1 --directory evidence
```

The standalone simulator uses local models. Live SOFA and Pulse require a configured engine host. The anatomy, fluid units, timing, thresholds and scores are synthetic. This exercise has no clinical or credentialing validation. Use only synthetic or de-identified data.

## Try a run

Select a trainee slot. Expand **Scenario settings**, choose **Retraction & mixed flow** under **Anatomy course** and enable manual exchanges. Leave other exercises off for a first run. Select **Kidney** or **Liver**.

1. Drag the mint grasper to the upper guide. The folds separate as exposure rises. Keep the grip within 2.5 model mm of the guide. Exposure must reach 80% before division begins.
2. Select Shears and hold the highlighted ring until each link releases. Reposition the grasper after links 3 and 6. Losing alignment interrupts an active cut. The guard checks the paths of both shafts, wrist sections and tips in the shared instrument plane. Adjust wrist angle or approach if a motion stops.
3. A simulated leak starts at link 4 for Kidney or link 6 for Liver. Select Suction and hold **Combined flush** to 100% for the practice goal. The exercise continues to simulate inflow during flushing.
4. Select Pressure pad and hold its control until the prompt changes. Select Bipolar and hold simulated cautery until sealed. Switch back to Suction and drain the remaining mixture. Wait for the haze check and field verification.
5. Finish nine links. Tap the mint tab to release it, then choose **End & save**.

The course adds contoured renal poles, a hepatic fissure, branching structures and moving folds. Only the designated model vessels respond to contact. Retraction uses a damped local opening. Collision checks sample planar tool motion. Neither the tissue geometry nor collision model has been validated against patient anatomy or hardware.

## Fluid accounting

The pool holds up to five synthetic units. Each 20 ms step adds the modeled blood inflow and, during combined flushing, 0.035 rinse units. Overflow and suction remove each component in proportion to its share. At full contact combined suction removes up to 0.075 units per step. Ordinary suction removes up to 0.05. Pool size reflects the total and color reflects dilution. Blood and rinse have separate balances. Only the existing bleed signal goes to the live host.

The included browser run added 2.52 rinse units, drained about 1.84 and spilled about 0.68. The independently recorded blood loss stays separate. See **evidence/renal-exposure.csv** for full precision.

## Read the instructor report

Completed runs in this course receive three practice subscores. Each category has a floor of zero.

| Category | Points | Rule |
|---|---:|---|
| Release | 40 | Deduct 5 per interrupted cut, loss of exposure or premature cut. |
| Field | 30 | Award 15 for 25 accumulated flush ticks and 15 for verified clearance with no active bleed or remaining mixture. |
| Handling | 30 | Deduct 5 per shaft stop, scope stop, tip collision, premature energy attempt or wrong tool attempt. |

The included run earned **80/100**. One interrupted cut yielded 35/40, flushing and clearance earned 30/30, and two scope stops plus one early energy attempt yielded 15/30. The three goal checks are stricter than the point totals. A single interruption can lose a goal while retaining partial credit. These are practice measures only.

Instructor review displays the latest five comparable scores in chronological order when at least two eligible runs exist. Comparison uses the selected slot and matching exercise settings. It excludes partial runs, imported surfaces, free cuts and instructor interventions. The time baseline is the median of earlier matching completions. The browser retains up to 20 recent sessions across slots. The trend screenshot in the evidence directory uses test fixtures. Imported reports are review-only.

## Installer readiness

The PowerShell installer script now offers a check-only mode. From the source root, supply the Windows stage, its inventory JSON and the independently reviewed inventory digest.

```powershell
./build/scripts/Build-Installer.ps1 -CheckOnly -Stage $Stage -Inventory $Inventory -InventorySha256 $InventorySha256
```

This verifies required files, inventory hashes, dashboard structure and agreement with the WiX package version. It exits before building or signing an MSI. The Linux staging test used a temporary Windows kit, converted the staged manifest to the expected inventory format and verified 1,452 entries. It also confirmed that an extra file fails preflight. That test demonstrates consistency within the generated kit. Independent trust review, signing, installation, native Windows 11 W01–W04 and timing qualification remain open. The ZIP contains source and evidence, with no signed installer.

## Verification

Linux checks included 22 JavaScript test programs, 37 Python tests, portable CTest, Godot headless dashboard, PowerShell timing fixtures and syntax checks. The live Chromium run verified SOFA and Pulse across 101 consecutive frames, including cutting, replay and mesh reconstruction. Both organ models passed component balance checks. Chromium completed the kidney mixed-flow exercise and checked the final report against its CSV and JSON.

```sh
python apps/dashboard/build.py evidence rebuilt.html
node tests/exposure.cjs
node tests/precision.cjs
node tests/progress.cjs evidence/kidney.obj
pwsh -NoProfile -File tests/dashboard_structure.ps1 -Page evidence/dashboard.html
```

For browser checks on Linux, copy evidence to out/results31 in a fresh extraction. With Playwright and /usr/bin/chromium installed, run the following in order.

```sh
python tests/recovery_browser.py renal exposure
python tests/exposure_report_browser.py
python tests/progress_browser.py
```

## Self-review

I used 3D Slicer's explicit units, SOFA's separation of physics and visualization, and Perfetto's comparison of equivalent runs as qualitative references. My initial rating was **7/10**. The first report opened below the score, displayed the wrong leak schedule and omitted category subtotals. The revised build opens at the heading, identifies the scheduled link and breaks the score into three categories. Browser checks verified those changes. I rate the result **8/10** for practice feedback and engineering evidence. Clinical fidelity and native hardware performance remain unverified.
