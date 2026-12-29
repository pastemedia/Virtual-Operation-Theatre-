# Omega Virtual OT 0.9 | Finite-element contact and live monitoring

## Choose a mode

**Offline review.** Open evidence/fem.html in a WebGL desktop browser. Play or scrub the two-second compression and sliding trial. Drag to orbit, Shift-drag to pan and scroll to zoom. The graph shows each tip's normal reaction in newtons. The cross-section follows the row closest to tip A. Pulse observations come from the same simulation timestamps. Local practice switches to the separate 0.8 spring model and hides the recordings.

**Live desktop lab.** Launch FEM.cmd in the staged Windows kit or run the Godot scene below with a configured Linux runtime. Use WASD, Q/Z and E for left motion, height and grip. Use the arrow keys, U/J and Enter on the right. Hold the grip to carry the matching bead. Lift above 13 mm to cross the bridge. To test compression move clear of the beads, then lower below zero. The gauges show normal reaction from zero to 0.35 N with numeric values alongside. C toggles the section, Space pauses and closing the window ends the session. Relaunch to reset. Loss of focus pauses the interactive run. Idle sessions expire after five minutes.

Live.cmd retains the 2D integration. Depth.cmd retains the local spring exercise. This source archive includes a working HTML replay and local practice but omits the desktop runtimes, compiled executables, baseline and installer.

## Implementation and boundaries

SOFA 26.06 runs its native TetrahedronFEMForceField in large-displacement mode through SofaPython3. A 128 × 80 × 24 mm pad contains 748 nodes and 2,880 tetrahedra. The lower 187 nodes are fixed. The synthetic parameters are 1,800 Pa Young's modulus, 0.32 Poisson ratio and 0.246 kg total mass. The explicit symplectic solver takes twenty 1 ms steps per window. The contact model interpolates both tip positions, evaluates a rounded penalty surface at the upper nodes, adds rate-dependent damping and limits sliding friction to 22% of the normal load. Each gauge reports the summed last-substep normal load. These are computed, uncalibrated values. There is no haptic hardware output.

The native coordinator advances Pulse 4.4.1 one 20 ms step per window independently of contact. HR, respiratory rate, systolic and diastolic pressure and oxygen saturation are read from a synthetic state. No loading action changes physiology. This is a numerical demonstration with no patient data, tissue calibration, damage model, cutting, clinical scoring or treatment guidance. Bead motion and bridge constraints are kinematic. The protocol records tip positions, mesh, forces and monitor values. It does not record all bead, grip or camera states. The replay exporter accepts the scripted test only.

The adapter validates session, sequence, clocks and finite values. It commits a schema 5 SQLite window before publishing the geometry and observations to the Godot client. Mesh offsets are signed little-endian micrometres in node order. The validator independently calculates all signed volume ratios using scalar triple products and checks the basal constraint, indentation and recovery, contact timing and platform-specific reference. Its checks do not independently establish force accuracy.

## Test results

| Evidence folder | Platform | Worker pair p95 |
|---|---|---:|
| linux | Linux headless | 67.11 ms |
| linux-repeat | Linux headless repeat | 90.94 ms |
| rendered | Linux Mesa software renderer | 76.15 ms |
| windows | Windows x64 under isolated Wine | 147.22 ms |
| windows-repeat | Windows x64 under isolated Wine repeat | 42.58 ms |

The first Windows run overlapped a software render. The second ran separately. These short measurements exclude the database commit and Godot rendering. They do not establish the cause of the variation or sustained real-time performance. Each run paused and resumed at 700 ms, completed 100 frames and returned to rest to within the 1 µm recording resolution. Force peaks were 0.20934 and 0.20987 N. Maximum indentation was 4.70 mm. Minimum signed volume ratio was 0.71934 at the recorded window boundaries. The five Pulse values matched their standalone references exactly. The references in evidence/probes and evidence/wine were retained from 0.5. The repeat sessions include the final camera and visibility changes.

The test suite passed 31 Python tests, the C++ coordinator test and the prior 2D and 3D smoke checks. Chromium checked 100 recorded surface frames, playback and switching to practice using the HTML injected in memory. Windows embedded Python also verified the repeat journal under Wine. The actual native Windows 11 host, signing certificate, clinical review and **W01–W04 closure remain outstanding**. The Windows qualification script was syntax-checked only.

## Reproduce

Use the [Windows staging guide](Windows.md) and [installed test procedure](Compatibility-05.md) with a fresh build. The updated lock includes both projective constraints and the elastic FEM DLL in the 1,345-file mechanics inventory. The installed test now requires a fresh completed FEM session. Keep all scripts and runtime files on matching revisions.

For Linux use the environment in [the earlier runbook](Compatibility-04.md). From the repository root run the following with the matching external baseline. The verifier uses NumPy. The HTML builder accepts a local npm three@0.160.0 package directory and verifies its renderer hash. Use the packaged HTML directly if those inputs are unavailable.

```sh
godot --path apps/godot fem.tscn
godot --headless --path apps/godot fem.tscn -- --fem-check
python -I build/scripts/verify_fem.py evidence/linux/*/live.sqlite evidence/probes/pulse1.csv "$OMEGA_BASELINE" --frames frames.json
python apps/scope/build.py out/three/package fem.html frames.json
python tests/fem_browser.py fem.html /usr/bin/chromium review.png
```

## Self-review

For this integration brief my assessment rose from 3/10 to 8/10. On a two-point scale per category the before and after ratings were 0 to 2 for native 3D FEM, 1 to 1.5 for contact mechanics, 0 to 1.5 for visual force feedback, 1 to 2 for live synchronization and 1 to 1 for release readiness. The comparison uses SOFA mechanics conventions, independently checked traces and the original latency and offline deployment goals. The 0.8 score for its own depth exercise used different criteria. The current rating is subjective and provides no scientific or Windows certification.
