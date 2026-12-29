# Omega Virtual OT 1.4 | Elastic response and complication drills

## Run the exercises

Open **evidence/dashboard.html** in a desktop WebGL browser. The standalone file needs no server. Each of the four curriculum exercises supports wheel zoom or the + and − controls, right-drag panning, scope roll and a wrist angle for the right instrument. Centre restores the view and leaves the instrument wrist unchanged. The view is orthographic. The wrist changes the articulated tool orientation about its working tip. The tip remains the pointer target. The wrist does not change the width of the cutting footprint.

In **Cut & separate** and **Suture & loop**, select Practice pad, Liver-like or Kidney-like before starting. Each changes the synthetic elastic response. The names describe the intended contrast in feel. The presets have no measured tissue calibration. Select **Complication drill** for an additional task. Leaving this box unchecked retains the standard exercise.

| Exercise | Normal control | Optional complication |
|---|---|---|
| Cut & separate | Drag along the guide and adjust blade depth. The default pad is ten model mm thick. Use the forceps to move a separated part. | The first stroke has a depth limit in a narrow central band. A full-depth central pass leaves a bridge. Recut through that band until two major components separate. |
| Suture & loop | Click alternating targets, adjust take-up and observe the thread and pad edges. Finish both alternating loop gestures. | The second paired pass sets take-up to 100%. Further placement pauses. Set take-up to 25–40% and let the index settle below 1.50 for 0.4 simulated seconds. |

These are exercise rules. The thresholds have no medical interpretation. For a reproducible import, choose **evidence/kidney.obj** before cutting and use a centre line through the full height at depth 16. If an imported shape lies outside the central band, the challenge may not create a bridge. The scenario assumes a centre cut through a sufficiently thick solid. See [the OBJ constraints and baseline exercise](Compatibility-13.md).

## What the model computes

**Sutures.** Each completed pair creates a chain of eleven moving points and ten tension-only elastic links. Two spring-mounted anchors couple the thread to local edge displacement. Damped integration takes ten substeps per 20 ms model tick while settling. Take-up shortens the links' rest lengths. The displayed index is the maximum across stitches of the mean tensile response of their links. Compression creates slack. The two alternating loop gestures remain coordination tests. This system has no knot friction, puncture mechanics, thread breakage, self-contact or validated force units.

**Cut volume.** One scalar displacement and velocity per occupied cell describe motion along the depth axis. A damped spring network couples face neighbours, fixes the lowest grid plane and drives exposed cells under the blade or forceps. Material removal immediately removes those connections. Averaging nearby cell offsets moves the rendered boundary. The contact response decays after release. Cuts use original material coordinates and a fixed-depth footprint. Separation uses the earlier voxel connectivity check and the final piece move is rigid. The grid is not an elastic fracture or remeshing implementation for SOFA.

**Engine boundaries.** Both skills solvers run locally. Liver and Kidney retain the independent live SOFA contact pad and Pulse actions when using [the optional host](Compatibility-12.md). Changing the two skills presets does not alter the live physiology or engine constants. The current host uses evidence/dashboard.html or out/results14/dashboard.html. Windows staging still requires separately built engine runtimes and the approved synthetic baseline.

## Review and interpretation

**End & save** shows the sampled tool path and a time plot for the two skills exercises. The plot is cumulative peak model deflection for volume or current tension index for closure. The dashed line marks the synthetic high-index threshold of 2.30. The cursor follows the replay time. Plot points are recorded every 0.2 simulated seconds for up to 120 seconds. The peak and high-duration counters operate at the finer model step, so narrow peaks may exceed the plotted readings. After 120 seconds, the trace stops and the last sampled reading remains available. Exported JSON includes events and response samples. **Instructor review → Export course CSV** includes material, peak values, seconds at high tension, challenge selection and recovery status. Inspect the material and exercise before comparing trials. Earlier reports may lack those fields.

Example reports are in **evidence/closure.json** and **evidence/volume.json**. Import them through the dashboard. The test selected a liver-like material for the imported kidney-shaped solid to check that geometry and material are independently selectable. The trial inputs are synthetic. Their outcomes are not proficiency targets.

## Reproduction

From the extracted source folder, use Node.js, Python 3, Playwright and Chromium. The build embeds the earlier trusted offline exercise pages and verifies the Three.js checksum.

```sh
mkdir -p out/results14
python apps/dashboard/build.py evidence out/results14/dashboard.html
python build/scripts/synthetic_mesh.py out/results14/kidney.obj
node tests/elasticity.cjs
node tests/skills.cjs
node tests/anatomy.cjs
node tests/physics_bench.cjs
python tests/skills_browser.py
python tests/anatomy_browser.py
python tests/dashboard_browser.py out/results14/dashboard.html /usr/bin/chromium out/results14/legacy.png
```

With the staged engine environment, run tests/bridge_browser.py. The standalone tests serve the packaged HTML via an intercepted test origin. The engine integration test uses an actual loopback server. Local file browser policy, direct file associations and native Windows graphics require separate host testing. No patient data, engine binaries, baseline files or unsigned installers are included in this archive.

## Review and measured outcomes

The design review used SOFA's separation of mechanical and display geometry, ParaView's time-series inspection and structured laparoscopic exercise feedback as reference points. My subjective score for the initial integrated build was **6/10** and the revised build **8/10**. On a two-point scale per category, physics checks rose from 1 to 1.5, feedback from 1 to 2, input accuracy coverage from 1 to 1.5, scenario integration stayed at 2 and deployment evidence stayed at 1. The review exposed a gauge limit below the recorded peak. The revision expanded the scale, added a synchronized plot, fixed high-tension duration counting after settling and tested targeting under zoom, roll and wrist rotation. These ratings do not indicate clinical accuracy or proficiency.

In the deterministic model checks the same contact deflected the three presets by 2.929, 1.798 and 1.157 model mm for liver-like, practice pad and kidney-like respectively. At 60% take-up the settled tension indices were 1.289, 1.677 and 2.145. The checks also confirmed recoil, anchoring and isolation between fully separated components. See physics.txt and model.txt.

The browser test cleared both scripted challenges. The separate anatomy host test recorded 113 paired engine frames. The test logs, sample JSON, course CSV, frames.jsonl, control screenshots and response.png are in evidence. The Python regression, portable C++ coordinator, Godot dashboard and PowerShell syntax results are in tests.txt. Syntax checks do not validate the Windows release workflow.

## Performance and deployment evidence

Two initial legacy browser regression attempts timed out on the Finish click during concurrent Wine work. One attempt sent input while the depth scene still showed its preparation message. The test now waits for scene readiness instead of a fixed 1.2-second delay, with a 30-second browser action timeout. The complete rerun passed. See first-browser.txt, second-browser.txt and browser.txt. These checks verify behaviour, not an interactive frame-rate target.

The isolated Node benchmark measured 300 combined steps per preset after 50 warm-up steps. Each step updates one occupied grid and four threads. The three p95 costs were 0.707 ms for the practice pad, 0.725 ms for liver-like and 0.728 ms for kidney-like. They exclude rendering, mesh rebuilding, input handling and the native engines. See bench.txt.

The unsigned lab MSI was rehearsed in a fresh, network-isolated Wine prefix. Wine reported a missing 32-bit rundll32 during setup. The 64-bit installation verified 1,452 files, passed the Godot live and dashboard checks and completed both 40-window worker tests. Uninstall preserved user evidence. See msi.txt, staging.txt and wine.txt. The initial 100-window Godot trial measured 117 ms p95 while software browser tests were active. This missed the 100 ms engineering goal. The journal's worker-only percentile covers a shorter interval.

After browser and installation tests ended, the separate staged-kit repeat measured 34 ms p95 and passed inventory verification. See repeat.txt. These short measurements show variability. They do not identify a cause or demonstrate sustained responsiveness. Native Windows 11 qualification, W01–W04 closure, signing and clinical validation remain open.
