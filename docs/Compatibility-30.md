# Omega Virtual OT 3.0 | Theatre coordination and needle paths

Open **Omega-Virtual-OT-3.0.html** in a desktop WebGL browser with a mouse and keyboard. The ZIP includes the same simulator in **evidence/dashboard.html**. If local file restrictions interfere, run the command below from the extracted project and open [the dashboard](http://127.0.0.1:8190/dashboard.html).

```sh
python -m http.server 8190 --bind 127.0.0.1 --directory evidence
```

The standalone page runs synthetic models locally. Live SOFA and Pulse require a separately configured host. Use synthetic or de-identified data. The exercise parameters and practice scores have no clinical or credentialing validation.

## Theatre coordination

Choose a trainee slot, expand **Scenario settings** and select **Theatre · three-plane dissection** under **Anatomy course**. Choose **Kidney** for the curved path or **Liver** for the straight path. Start with manual tool exchange enabled and no scheduled leaks to match the browser example.

1. Open **Theatre**. Inspect the scope feed and wall monitor. Use **Camera distance** and **View angle** to move around the room. Review the zone, select **Confirm zone** and return to the table.
2. Drag the mint tab into the white guide. The left instrument stays there. Select **Soft probe**. Hold **left Shift** to brace while pressing the right tool on the highlighted link with the mouse.
3. Use the travel slider to open the three planes in sequence. Keep the tip in the ring and the left grip aligned for 0.4 simulated seconds per plane. Release the mouse between holds. Releasing support early resets the current hold. Completed planes stay open.

| Plane | Probe travel in model mm | Suggested setting |
|---|---:|---:|
| Surface | 0.5–1.0 | 1.0 |
| Fascia | 1.5–2.0 | 2.0 |
| Deep | 2.5–3.25 | 2.5 |

4. Select **Shears** and click the exposed link. After links 3 and 6 return to Theatre for the next zone. Move the grasper to the new guide and repeat.
5. After link 9 tap the mint tab to release it. Select **End & save**.

The goals cover all three briefings, all 27 planes without a depth error, and completion without interrupted holds or premature cuts. Plane state controls the local gap and the visible layers. The model represents the layers with synthetic geometry. The left-hand control is a keyboard hold, with no physical haptic output.

## Continuous needle path

Enable **Closure · continuous needle path** in Scenario settings and choose **Suture & loop**. This mode takes precedence over adaptive rotation. Standard closure remains available by clearing the checkbox.

- Press inside the upper amber ring. Drag right along the semicircle, then down and back toward the lower mint ring. Release there. Use a smooth sweep with several pointer samples. A straight jump, reversal or early release leaves both placements uncommitted.
- The side view shows modeled tip depth. Assisted depth sets the target for each pair. In manual mode set 2, 4, 6 and 3 model mm respectively, within 0.5 mm. Depth varies with the sine of the sweep angle. The on-screen path drives the simulated depth. It is not measured by a physical tracker.
- Complete four sweeps and two alternating loops. Follow the take-up prompts if load checks are enabled. The three goals cover four arcs, zero failed paths and two loops without a recorded slip.

The model checks radial error against a 6 mm guide with a 1.25 mm tolerance. It rejects forward jumps above 0.55 radians and reversals above 0.12 radians between samples. Each committed path stores up to 61 ordered samples in JSON. The simulator uses a geometric model of a curved pass. It does not resolve needle contact forces inside tissue.

## Instructor review

Select **End & save** for the goal breakdown. Instructor review and CSV include briefings, fascia layers, support breaks, continuous mode, completed arcs, failed attempts and peak radial error for successful paths. Support breaks are included in interruptions and count once. Needle path failures count as misses.

For the most recent comparable group, review compares the latest completion to the prior completion. With at least two earlier matching completions it also compares time against their median. A negative difference means a faster run. This benchmark uses only the selected slot and matching settings in retained history. Fitted meshes, free cuts, instructor interventions and incomplete runs are excluded. The dashboard retains up to 20 sessions across slots.

## Verification and deployment

The release includes 21 JavaScript test programs exercised for regression, 37 Python test results, portable CTest, PowerShell syntax and timing fixtures, and the headless Godot dashboard check. Chromium completed the renal theatre and continuous closure exercises. Model tests cover both organs, support loss, invalid depth, shortcuts and median calculations. The Linux live test checked 99 consecutive frames with SOFA and Pulse, final monitor readings, incision replay and mesh updates.

Use the following commands in the extracted source directory.

```sh
python apps/dashboard/build.py evidence rebuilt.html
node tests/integrated.cjs
node tests/progress.cjs evidence/kidney.obj
pwsh -NoProfile -File tests/dashboard_structure.ps1 -Page evidence/dashboard.html
```

For browser tests in a fresh Linux extraction, copy evidence to out/results30. With Playwright and /usr/bin/chromium installed, run tests/team_browser.py, tests/arc_browser.py and tests/progress_browser.py with Python.

Windows staging and installed acceptance now call **build/scripts/Test-Dashboard.ps1**. This checks the version, final page boundary, embedded scene decoding and exercise markers. Installed acceptance records dashboard-structure.json. Retain the existing signed package and inventory checks. A separate cross-platform staging run verified all 1,452 Windows kit manifest entries and matched the dashboard byte for byte. No native Windows 11 or Wine timing run was performed for 3.0. W01–W04 remain open. The ZIP is source and evidence, with no signed Windows installer.

## Self-review

I used the explicit measurement units in 3D Slicer, the separation of rendering and mechanics in SOFA and the comparison practices in Perfetto as qualitative references. My initial score was **7/10** for exercise feedback and verification. The top view obscured depth, and the first package check accepted a truncated page. I added a synchronized depth profile and tightened the final page check. The updated browser test checks all four peak depths. The deployment test rejects stale versions, corrupt encoding, missing scenes and truncation. My revised score is **8/10**. Hardware testing and independent validation remain outstanding.
