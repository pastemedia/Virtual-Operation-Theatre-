# Omega Virtual OT 1.6 | Field clearance and anatomy inspection

## First run

Open **evidence/dashboard.html** on a desktop with WebGL enabled. For the standalone download, open **Omega-Virtual-OT-1.6.html**. The file includes the synthetic exercises and recorded example. Running the optional live host requires separately provisioned SOFA and Pulse installations. The ZIP omits the Windows lab installer and vendor runtimes.

1. Expand **Scenario settings**, choose **Links 3 + 7 · suction required** and optionally enable **Manual tool exchange**. Start **Kidney** or **Liver**.
2. Select **Inspect anatomy**. The exercise pauses and its surface, targets and tools disappear. Use the angle slider to rotate the procedural mesh by up to 85° either way. Zoom, pan or roll the scope as needed. **Return to exercise** restores the model orientation and the prior pause state. Use **Centre** to reset the scope.
3. Drag the mint tab up to its guide. Use **Shears** to click the amber links in sequence. The drill triggers a leak after links 3 and 7. In manual mode choose **Pressure pad** or **Bipolar** and hold the matching control. In assisted mode the button selects the tool. These are simulation rules only.
4. A mint ring marks pooled fluid after flow stops. Select **Suction** and hold the suction button until the pool empties. Alternatively move the tip with the arrow keys and hold Q inside the ring. Releasing the button, pausing, swapping tools or moving away interrupts removal. Suction alone leaves the leak active.
5. Switch back to **Shears** and continue. After the ninth link and both recoveries, tap the mint tab to release it. **End & save** opens the session report. Export JSON to preserve individual events and CSV from **Instructor review** to compare local runs.

The simpler scenarios allow a residual pool. This two-stage drill blocks further cuts and completion until the pool empties after each leak. Other vessel contacts may trigger additional recoveries. A tip contact rejects the requested move and records a review flag. Move the instruments apart to reset the warning.

## Model boundaries

The organ meshes are procedural teaching shapes. The kidney includes a central recess, vessels, collecting branches and an outlet. The liver has a sculpted groove, separate lobe, tapered sac and branching ducts. The interactive membrane is a separate surface. Neither mesh comes from patient imaging. Contact detection uses two discs in the shared instrument plane with 2.6 model mm minimum separation. Pointer clicks test their destination. Free cuts also test intermediate points. This does not detect shaft contact or continuous collisions during a pointer jump.

The local fluid index tracks inflow, removal and overflow at 50 simulated steps per second. The current pool is capped at five index units. Additional inflow goes to spill. Starting a different leak moves any old residual to spill because the model tracks one location. Tests check that cumulative inflow equals remaining pool plus evacuated amount plus spill. Index units have no conversion to mL. Pulse supplies a separate synthetic loss signal in live mode. Suction has no effect on cumulative Pulse loss.

In **Suture & loop**, the 11 nodes per stitch now have three position and velocity components. Spring extension, node separation and tangential damping use spatial distance. A floor constrains depth. The optional guide allows axial sliding. Each completed turn contributes a path to a constrained knot with two alternating crossings. The holding test uses take-up, measured gesture angles and crossing separation. The model imposes the crossing layout and checks node contacts within a stitch. It cannot establish free-form knot topology, knot strength or tissue safety. Use the [1.5 exercise sequence](Compatibility-15.md) for a deliberate slip and retry.

## Reproduction

From the extracted source root, run these checks with Python 3 and Node.js.

```sh
python apps/dashboard/build.py evidence rebuilt.html
node tests/anatomy.cjs
node tests/skills.cjs
node tests/elasticity.cjs
node tests/scenarios.cjs
node tests/clearance.cjs
node tests/physics_bench.cjs
```

For the Linux Playwright tests, copy evidence to out/results16. The tests use Chromium at /usr/bin/chromium with a routed local test origin. Local file storage policies can vary. Run tests/clearance_browser.py for the two-stage scenario. The live bridge test also requires the configured native worker environment.

## Engineering review

I used 3D Slicer's separation of model visibility and scene navigation, SOFA's separation of mechanics and visualization, and ParaView's inspection of simulation state as reference points. This was a subjective engineering review. No external organization assessed the build.

| Area, up to two points each | First integration | After revision |
|---|---:|---:|
| Visibility of organ geometry | 0.5 | 1.5 |
| Interaction and recovery guidance | 1.5 | 2 |
| Fluid and spatial model checks | 1.5 | 1.5 |
| Repeatable browser coverage | 1 | 2 |
| Windows deployment evidence | 1 | 1 |
| **Total** | **5.5/10** | **8/10** |

The membrane obscured the organ detail during the first review. A separate camera layer now exposes the underlying mesh while pausing the exercise. Reviewing the rotated kidney revealed an extra tan tube and disconnected branches. I removed the extra tube and adjusted the branch junctions. The inspection test verifies that the simulation clock stays still during rotation. Updated guidance distinguishes flow control from suction. The spatial solver now enforces the floor after contact projection.

The first legacy browser run timed out reading history during an interrupted session reload. The test now waits for recording to start before reloading. The isolated rerun passed. See first-browser.txt and browser.txt. The checks use software WebGL on Linux. They do not establish frame rate on a Windows GPU.

The two anatomy models passed tests for blocked tip movement, continuous flow accounting, missed suction contact, tool exchange and both clearance stages. The thread tests exercise depth separation, lift and alternating crossings. See model.txt, clearance.txt, clearance.json and inspect.png. The 34 Python tests, portable C++ coordinator, PowerShell syntax checks and Godot dashboard ran separately. See tests.txt. The files scenarios.txt and skills.txt cover the earlier gesture, slip, bridge and snag drills.

## Live integration and deployment checks

The recorded kidney run completed both recoveries with six tool changes. The test removed all 8.72 accumulated index units with zero spill. In the separate Linux live test, the browser recorded 111 consecutive frames. The final Pulse vector matched the exported session. The free cut removed 488 membrane faces and Pulse recorded 2.36 mL synthetic loss. See bridge.txt, trial.json and frames.jsonl.

The Node.js benchmark updated a grid and four threads over 300 measured steps per preset. The p95 values were 0.695 ms for practice pad, 1.823 ms for liver-like and 2.945 ms for kidney-like. The benchmark excludes display, input and engine integration. See bench.txt.

The unsigned Windows lab MSI was rehearsed in a fresh network-isolated Wine prefix. Setup warned that the 32-bit rundll32 executable was missing. The x64 installation, both engine probes, Godot dashboard, 100-window live run, two 40-window anatomy runs and CSV export passed. All 1,452 files matched their staged hashes before and after execution. Uninstall preserved user records and removed application files. See staging.txt, msi.txt and wine.txt.

Godot measured 95 ms p95 during concurrent browser tests and 34 ms p95 in the subsequent staged-kit run under Wine. Both short runs met the 100 ms engineering target. The variation warrants sustained testing on the target hardware. See repeat.txt. Native Windows 11 qualification, W01–W04 sign-off, release signing and clinical validation remain open.
