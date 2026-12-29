# Omega Virtual OT 2.8 | Balanced separation and field visibility

Open **Omega-Virtual-OT-2.8.html** in a desktop browser with WebGL. The ZIP contains the same page at **evidence/dashboard.html**. If local file restrictions interfere, run the following from the extracted project and open [the dashboard](http://127.0.0.1:8190/dashboard.html).

```sh
python -m http.server 8190 --bind 127.0.0.1 --directory evidence
```

The standalone page runs synthetic models locally. Live SOFA and Pulse require a separately configured host. Use synthetic or de-identified assets only. All targets below are exercise rules. The models and scores have no clinical or credentialing validation.

## Divide the pad evenly

1. Choose a trainee slot, expand **Scenario settings**, enable **Volume lab · balanced separation** and open **Cut & separate**. For the included example also enable 0.5 mm layers.
2. Set the blade to 12 mm and drag vertically through the centre, beginning and ending outside the pad. Release. The model checks face-connected voxels and switches to forceps after separation.
3. Grip one large piece. Pull away from the other until the field reads **Release**. If it reads **Ease back**, move inward before releasing. A missed release resets the pieces and records a retry. Choose **End & save** to review the attempt.

Each major piece must contain at least 10% of the original solid. Tiny fragments are excluded from the two-piece ratio. Restart if more than two major pieces remain. Each large piece translates by the other piece's share of the combined volume. This preserves their common centre of mass under the equal-density assumption. The travel readout measures the added gap along the axis between their centres. A 9 mm pull on equal halves translates each by 4.5 mm.

The three independent goals are exactly two major pieces, a 45–55% split and a first release between 8 and 10 mm inclusive. Finishing after an overshoot still earns credit for the first two goals. The standard exercise retains its single-piece 6 mm threshold.

## Restore visibility

Select **Anatomy course → Smoke & field clearance**, then **Kidney** or **Liver**. Enable manual tool exchange to follow the example. Keep other drills off for the first run.

1. Drag the mint tab to its guide. Hold Shears on each marked link until it releases. A partial cut recoils.
2. The simulation introduces a leak at link 4 for Kidney or 6 for Liver. Choose Pressure pad and hold the pressure button until the prompt changes. Switch to Bipolar and hold simulated cautery until the seal completes.
3. Select Suction. Keep holding its button until the fluid is gone and haze reaches 20% or less. Allow 0.5 simulated seconds for verification. Return to Shears, finish all nine links and release the tab.

Goals cover uninterrupted cuts across all nine links, sealing without premature energy and verified clearance with active suction of smoke. Passive decay can also restore visibility. The L and R meters show smoothed, dimensionless traction and contact resistance. They supply visual feedback only. There is no physical haptic output. Smoke is a local particle effect with a scalar decay model. Pool ripples are visual effects independent of fluid accounting.

## Review a session

Select **End & save** for the three goals and retry guidance. Instructor review includes goal counts, flags and a course CSV. Exports retain raw values even when the dashboard rounds them. In the CSV, moved_mm is relative travel for balanced runs, peak_haze is a fraction, haze_s counts simulated time above 20% and vent_s measures suction time with smoke present. Left and right peaks are unitless. Comparison groups keep balanced and ordinary runs separate. Fitted mesh runs remain excluded from paired comparisons.

The volume overlay shows geometry builds, vertex updates and average CPU-side build duration. The CSV records cumulative build_ms. These exclude GPU frame time. On narrow screens use the export. The renderer reuses per-vertex movement weights while the forceps move. Connectivity scans reuse the label and queue buffers.

## Verification

- The fine pad test removed 680 mm³ and left two 9,660 mm³ pieces. Chromium exercised an 11 mm overshoot and 9 mm retry. Each pull produced 39 vertex updates with zero additional mesh builds between grip and release in the recorded run. Frame counts vary by host.
- Both organ models spent 2.72 simulated seconds above 20% haze with continuous suction versus 10.50 seconds when suction stopped just after liquid removal. These deterministic cases use the same scripted inputs across organs. Browser timing and user actions differ.
- The renal browser example deliberately interrupted a cut and attempted early energy. The report correctly credited only the clearance goal. See evidence/renal-visibility.csv and evidence/balanced.csv.
- The scan benchmark alternates 2.7 and 2.8 after two warmups, checks identical component summaries and reports nine samples of 100 scans each. Shared-host timings vary. See evidence/scans.txt. Use tests/scan_benchmark.cjs with a path to the earlier model for comparison.
- After browser tests finished, median CPU time per 100 scans dropped from 115.7 to 86.2 ms for 1 mm layers and from 262.4 to 180.1 ms for 0.5 mm layers. See evidence/scans-idle.txt. These measurements cover connectivity only.
- The Linux loopback browser test recorded 94 consecutive frames from the live SOFA and Pulse integration. It verified seal state, monitor values, replay and mesh reconstruction. The separate OBJ test checked landmark selection, deformation, splitting and report export.
- Linux checks include 19 JavaScript suites, 37 Python tests, portable CTest, Godot headless dashboard, PowerShell syntax and timing fixtures. Staging verified 1,452 Windows kit manifest entries and compared the embedded dashboard byte for byte. No native Windows 11 or Wine timing run was performed for 2.8. W01–W04 remain open.

### Reproduce from the extracted ZIP

```sh
python apps/dashboard/build.py evidence rebuilt.html
node tests/curriculum.cjs
node tests/recovery.cjs
node tests/progress.cjs evidence/kidney.obj
```

For the browser checks on Linux, install Playwright and Chromium at /usr/bin/chromium. Copy the evidence directory to out/results28 in a fresh extraction. Run python tests/curriculum_browser.py and python tests/recovery_browser.py renal visibility. The bridge test additionally requires the configured SOFA and Pulse workers.

## Self-review

I used three reference practices for a design review. 3D Slicer reports explicit volume units, SOFA separates mechanics from rendering, and Perfetto distinguishes measurements by scope. The comparison is qualitative. No equivalent simulation or speed was claimed.

I rated the initial 2.8 build **7/10** for practice usability and engineering evidence. The pull target could scroll off screen, displacement was ambiguous and profiling data required inspecting an export. The revised build scores **8/10** on the same criteria. The field now shows live pull guidance and build counters. Reports separate relative travel from fragment volumes. Browser tests check both sides of the release decision and the saved score. Remaining gaps include hardware measurements and independent validation of the synthetic models.
