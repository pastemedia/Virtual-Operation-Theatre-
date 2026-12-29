# Omega Virtual OT 2.7 | Progressive cutting and bleed recovery

Open **Omega-Virtual-OT-2.7.html** in a desktop WebGL browser. The release ZIP includes the same page as **evidence/dashboard.html**, source code and test evidence. If browser settings restrict local files, serve the evidence directory from the extracted project root and open [the dashboard](http://127.0.0.1:8190/dashboard.html).

```sh
python -m http.server 8190 --bind 127.0.0.1 --directory evidence
```

The controls and thresholds below are invented simulator rules. The anatomy and bleeding model have no clinical or credentialing validation. Keep patient information out of local sessions. The standalone HTML uses local models. Live SOFA and Pulse feedback requires the separately configured engine host.

## Start a recovery exercise

Choose a trainee slot. Expand **Scenario settings** and choose **Progressive cut · bleed recovery** under **Anatomy course**. The course sets its own leak schedule and disables the ordinary schedule selector. Select manual exchange to reproduce the tests. Start with the baseline monitor and leave the optional additional branch and two-hand layer exercise off.

| Course | Target path | Uninterrupted shears hold | Scheduled leak |
|---|---|---:|---|
| Kidney | Curved | 18 ticks, 0.36 simulated seconds | After link 4 |
| Liver | Linear | 24 ticks, 0.48 simulated seconds | After link 6 |

The guided path has nine links. Other courses retain their earlier click-to-cut controls. Free cutting is disabled for this exercise.

1. Drag the mint grasper to the upper guide. The grasper stays engaged after mouse release.
2. Select **Shears** and hold the amber ring. Watch the progress label and the opening edges. An early release, loss of traction, tool change or movement off target interrupts the cut. Start that link again.
3. At the simulated leak, select **Pressure pad** and hold the pressure control for 30 consecutive simulation ticks. The flow index drops. Pressure alone cannot finish the new exercise.
4. Select **Bipolar** and hold the simulated cautery control for 40 ticks. Trying it before completing pressure records an early activation and leaves the leak open.
5. Select **Suction** and hold the suction control until the local pool is empty. The model then checks for an empty field without an active leak for 25 ticks. Further cuts stay blocked during verification.
6. Return to **Shears**, complete the remaining links, tap the grasper to release and choose **End & save**.

Clicking the control buttons moves the simulated right tip to the relevant site when clearance permits. Keyboard controls include WASD for the grasper, E to grasp or release, arrows for the right tip and Enter to operate the selected cutting tool. P, C and Q hold pressure, simulated cautery and suction at the current tip location. Space pauses.

## Scope clearance and lighting

The **Insertion** slider represents the last part of a synthetic scope approach. At 8 model mm the scope enters the instrument plane. The yellow ring marks the 3.4 mm exclusion radius and briefly turns red after a blocked movement. Insertion beyond 10 mm hits a fixed tissue clearance limit. The model rejects an obstructed move and leaves the previous pose intact. Retract below 8 mm before crossing an instrument or repositioning through the ring. **Centre** restores the home view.

Pan with a right drag. Use the separate zoom and roll controls to frame the target. **Scope light** varies the point light attached to the viewing axis. The orthographic view keeps its scale during insertion. The light moves closer as insertion increases.

This is a swept, planar instrument-clearance test with a fixed depth stop. It checks sampled shaft and distal jaw axes as well as scope movement, including wrist rotation. It does not perform full optical or deformable-mesh collision detection. The optional shaft-overlap guard remains independent.

## Read the instructor record

Download the individual JSON or choose **Instructor review → Export course CSV**. Reports include interrupted cuts, scope stops, peak insertion, premature energy and verified fields. Nearby repeated clearance stops are grouped over a 15-tick window. The examples deliberately exercise errors and recovery. An error flag can therefore accompany completion. The last 20 records share local browser storage across slots. Export before changing profile or server address.

A damped spring drives partial opening and recoil in the displayed membrane. A completed link opens a persistent seam. This is a local surface approximation. Volume cutting remains in the separate volume lab. The recovery flow index incorporates pressure and simulated energy. Retained pool, spill and suction totals use synthetic units. The live Pulse worker keeps its own simulated loss record. The pressure stage and recovery timing have no clinical interpretation.

## Performance and deployment

The anatomy host retains every validated tick. The browser skips unnecessary WebGL work when the live surface and relevant visual state are unchanged. Vital signs and recording continue. Godot treats incoming data as a liveness signal and checks the child process after a quiet interval. Headless automated checks skip button refresh and redraw requests. The live coordinator still commits ordered simulation windows.

The temporary Windows test kit uses the explicit **--link-godot** and **--link-worker** switches to reuse trusted local binaries on the same filesystem. Default staging copies both. Hard-linked kits are only for short-lived local tests with immutable inputs. Never distribute a hard-linked working kit. The ZIP excludes engine binaries and installers.

Native Windows 11 x64 qualification and W01–W04 remain open. Use the signed package, independent inventory hashes and standard-user acceptance VM procedure in the [2.6 guide](Compatibility-26.md). Preserve clean install, upgrade, removal and rendered soak evidence. Functional success in Wine is insufficient for release approval.

## Reproduction and evidence

From the extracted project root, use Python, Node.js and PowerShell. Browser tests require Playwright and Chromium at **/usr/bin/chromium**. The live bridge test needs the configured local SOFA and Pulse installation, baseline and compiled workers.

```sh
mkdir -p out/results27
python apps/dashboard/build.py evidence out/results27/dashboard.html
cmp evidence/dashboard.html out/results27/dashboard.html
node tests/recovery.cjs
node tests/flow.cjs
node tests/wire.cjs
pwsh -NoProfile -File tests/live_timing.ps1
python tests/recovery_browser.py renal
python tests/recovery_browser.py liver
python tests/bridge_browser.py
```

To reparse the captured Windows timing logs, run the following in PowerShell.

```powershell
./tests/profile_series.ps1 -Logs @('evidence/repeat.txt','evidence/loaded.txt') -Expected 5
```

| Evidence files | Coverage |
|---|---|
| model.txt and clearance-sweep.txt | Recovery and earlier courses, interrupted contact, timed division, recoil, clearance, wrist rollback, swept movement and fluid balance |
| recovery.txt and renal-recovery.csv | Kidney path, scheduled leak at 4, premature energy and successful retry |
| liver.txt and liver-recovery.csv | Liver path, scheduled leak at 6 and scope indicator |
| tests.txt and windows.txt | 37 Python tests, portable C++ coordinator, PowerShell syntax, Godot dashboard and timing gates |
| bridge.txt, trial.json and frames.jsonl | Live browser, mechanical feedback, simulated loss, sealed wound, review, replay and 108 reconstructed responses |
| concurrent-timeout.txt | First concurrent browser run timed out during a hold. This failure is retained for diagnosis |
| staging.txt, repeat.txt, loaded.txt and summary.json | Windows kit inventory, individual profiles and combined gate status |

The live browser test first shared the software renderer with the offline kidney exercise. The default 30-second wait expired at 65% of the simulated seal action. A separate run using a 120-second test timeout completed with 11 trend samples and a matching final Pulse value. The simulation hold requirements stayed unchanged. Across the successful trace, 53 mesh patches included 38 unchanged surfaces. Response bodies used 52,425 bytes against 78,861 bytes for full compact frames. Replay and frame reconstruction passed. This result is evidence of functional communication. It does not establish interactive speed under concurrent load.

## Self-review

The review drew on 3D Slicer’s spatial cues, SOFA’s separation of physical models and visualization, and Perfetto’s separation of timing stages. These scores reflect engineering judgment, with two points available per criterion.

| Criterion | First pass | Revised | Review finding |
|---|---:|---:|---|
| Scope clearance | 1 | 1.5 | Added a visible exclusion ring, bounds checks and swept-path tests. The depth limit remains fixed |
| Recovery and feedback | 1.5 | 2 | Clarified the pressure prerequisite and verified that interrupted contact resets each stage |
| Cutting and recoil | 1.5 | 1.5 | Tested two cut durations and partial release. The spring is a surface approximation |
| Integration evidence | 1 | 1.5 | Preserved the concurrent failure and checked every frame in the isolated rerun |
| Platform qualification | 1 | 1 | Windows evidence remains limited to Wine |
| **Total** | **6/10** | **7.5/10** | Engineering self-assessment only |

## Windows timing trials

The unsigned temporary kit ran in network-isolated Wine. The two shared CPU trials allowed the engine and two software-rendered theatre views to use CPUs 0–4. The split trials assigned CPUs 0–1 to Chromium and 2–3 to the engine. Each run covered 100 windows. Each stage has a separate p95. Other time includes scheduling, transport, encoding and polling. The values cannot be summed to recover the response p95.

| Workload | p50 ms | p95 ms | p99 ms | SOFA p95 | Pulse p95 | Record p95 | Other p95 | Wall seconds |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Isolated | 42 | 98 | 148 | 22.8 | 33.0 | 23.2 | 40.8 | 5.005 |
| Shared 1 | 35 | 131 | 190 | 21.6 | 45.7 | 17.3 | 58.9 | 5.344 |
| Shared 2 | 45 | 198 | 328 | 30.6 | 64.5 | 28.0 | 153.3 | 7.099 |
| Split 1 | 29 | 60 | 74 | 16.6 | 25.5 | 8.7 | 25.0 | 3.356 |
| Split 2 | 35 | 103 | 141 | 16.7 | 32.5 | 12.8 | 66.2 | 4.407 |

All five trials passed the functional check. Two met the p95 target below 100 ms. None finished within two wall seconds, so all five missed the combined target. The isolated run took 5.005 seconds compared with 5.096 seconds in the prior build. Its p95 was 98 ms compared with 83 ms previously. These short shared-host tests cannot establish a reliable speed improvement. The next measurement should separate scheduling delay from pipe transport time on native Windows.
