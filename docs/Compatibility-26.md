# Omega Virtual OT 2.6 | Articulated clips and flow control

Open **Omega-Virtual-OT-2.6.html** in a desktop WebGL browser. The ZIP contains the same page at **evidence/dashboard.html**, source code, synthetic examples and test logs. If the browser restricts local files, run the following command from the extracted project directory and open [the dashboard](http://127.0.0.1:8190/dashboard.html).

```sh
python -m http.server 8190 --bind 127.0.0.1 --directory evidence
```

The clip targets, angles, time limits and flow values are invented for this simulator. They have no clinical or credentialing validation. The exercises use synthetic anatomy. Keep patient identifiers and clinical data out of the application.

## Choose the exercise

Select a trainee slot and expand **Scenario settings**. Under **Anatomy course**, choose **Flow control · articulated clips**. Start with contact-only leaks and the baseline monitor. Choose manual exchange to reproduce the recorded exercise. The course enables two-hand dissection. Other course settings remain available for historical comparisons.

| Exercise | Path | Clip links | Jaw angle targets in order | Goal |
|---|---|---|---|---|
| Kidney | Curved | 3 and 6 | +20°, −20° | 4 clips and 2 flow checks |
| Liver | Linear | 2, 5 and 8 | −15°, +15°, −15° | 6 clips and 3 flow checks |

Both courses contain nine links. The left guide moves after the third and sixth releases. The active organ determines the links and jaw targets. The **Assessment** option adds a separate branch hazard. Scheduled leaks and simulated alarms can still be enabled.

## Operate the synthetic instruments

1. Drag the mint left grasper into the white guide and release the mouse. The grip stays engaged. Reposition it whenever the guide moves.
2. Choose **Soft probe**. Hold the ivory target with 1 mm of simulated travel. After the surface lifts, release, select 2.5 mm and hold the blue target. Each layer requires 0.4 simulated seconds of contact. The accepted bands are 0.5–1.5 and 2–3 model mm.
3. At an ordinary link, select **Shears** and click the amber target. At a vessel, choose **Clip applier**. Use **Jaw angle** to roll the jaws around the tool axis. Match the displayed target within 5°. The targets turn mint when aligned.
4. Hold one target for 0.5 simulated seconds, then release and hold the other. Either order works. The vessel narrows as the jaws close and the membrane indents locally. An early release or lost grip restores the unsealed side. A seated clip stays visible.
5. Maintain traction through the 0.3-second zero-flow check. An early cut is blocked. After confirmation, use **Shears** on the amber ring. Repeat through all nine links. Tap the grasper to finish.
6. Choose **End & save**. Review the flow checks, angle errors, interrupted holds and premature cuts. Export JSON for clip positions, jaw angles and simulation ticks. **Instructor review → Export course CSV** provides the aggregate record.

The keyboard supports WASD for the left grasper, E to grasp or release, arrows for the right tip, Enter to hold or act, X to swap tools and Space to pause. Return focus to the exercise after changing a slider.

## Interpret the flow meter

The exposed link has two independent simulated inflows, each worth half the starting index. Each contribution is proportional to the fourth power of its remaining opening fraction. The first sealed end leaves 50%. Sealing both gives 0%. Positive readings below 1% display as **<1%**. Holding the left guide out of range resets an unfinished zero-flow check.

This local index is independent of simulated bleeding, pressure and Pulse loss. Clips on a course link cannot stop a scheduled leak or injury to another vessel. No patient flow, clotting or vessel integrity can be inferred. Texture fibres, visible squeeze and local indentation are graphical approximations. The SOFA worker does not solve the clip or vessel mechanics.

The included course examples deliberately include failed attempts and recovery. A completion can carry flags. The comparison logic groups runs by organ, course and settings. The browser shares its last 20 sessions across four local slots. Export before switching origin or browser profile.

## Live mesh transport and rendering

The standalone page runs offline. A separate loopback host is needed for live SOFA and Pulse feedback. The host continues to record all 187 signed surface heights on every tick. The browser requests updates relative to its previous tick. Missing or incompatible references get a full surface. When the changed index and height pairs are short enough, the host sends a patch. The decoder checks tick order, array length, index order, duplicate indices and signed height bounds.

An empty patch preserves the previous height array. The renderer can then reuse membrane geometry if the local traction, compression, indentation and layer state are unchanged. Vital signs, recording and simulation time continue. The original worker data stay in **frames.jsonl**.

In the Linux loopback test, the browser received 112 consecutive responses, including 58 patches and 42 unchanged surfaces. Reconstructing them against recorded frames produced identical data. The JSON response bodies totalled 52,780 bytes, compared with 80,624 bytes for compact full responses. That is a 34.5% reduction for this trace. HTTP headers, requests, rendering time and latency are outside this measurement. Twelve trend samples and the final Pulse observation also matched.

## Windows readiness

The installed-package script now reports how many sessions met **both** timing targets and lists sessions that exceeded two wall seconds. A 100-window trial must finish in at most 2,000 ms and have a p95 response below 100 ms. Both conditions must hold in the same session. Exactly 100 ms misses the latency target. A successful functional run can still miss either goal.

Run the installed checks as a standard user on a disconnected Windows 11 x64 acceptance VM. The package must already be installed. Supply the verified signing certificate and the independently recorded MSI and inventory hashes for that build.

```powershell
./build/scripts/Test-Installed.ps1 -Inventory $inventory -InventorySha256 $inventoryHash -Msi $msi -MsiSha256 $packageHash -Certificate $certificate -TrialCount 5
```

Inspect **live-host.json**, each session log, inventory and the machine report. Retain signed package, clean installation, upgrade, removal and sustained rendering evidence. Native Windows 11 qualification and W01–W04 approval remain open. This ZIP excludes engine binaries and the Windows installer.

## Reproduce the checks

Use Python, Node.js and PowerShell from the extracted project directory. The Chromium scripts use Playwright and **/usr/bin/chromium**. Live integration tests additionally require the external workers, baseline, engine libraries and configuration.

```sh
mkdir -p out/results26
python apps/dashboard/build.py evidence out/results26/dashboard.html
cmp evidence/dashboard.html out/results26/dashboard.html
node tests/flow.cjs
node tests/course.cjs
node tests/wire.cjs
python -m unittest discover -s tests -p 'test_surface_wire.py'
pwsh -NoProfile -File tests/live_timing.ps1
python tests/flow_browser.py
python tests/flow_browser.py --liver
python tests/bridge_browser.py
```

In PowerShell, reparse the two captured trial logs and compare the output with **evidence/summary.json**.

```powershell
./tests/profile_series.ps1 -Logs @('evidence/repeat.txt','evidence/loaded.txt') -Expected 5
```

| Evidence | Coverage |
|---|---|
| flow.txt, flow.json, flow.csv | Kidney exercise, angle errors, early release, blocked cut and completion |
| liver-flow.txt, liver-flow.json, liver-flow.csv | Liver exercise, three clip pairs, half-flow and zero-flow readouts |
| model.txt | Model regressions, both organ paths, compression and recovery, invalid mesh updates |
| tests.txt and windows.txt | Python, portable coordinator, Windows script syntax, headless Godot dashboard and timing boundaries |
| bridge.txt, trial.json and frames.jsonl | Real Linux SOFA and Pulse session, wire reconstruction, recovery and replay |
| staging.txt | 1,452 checked Windows files and dashboard byte comparison |
| repeat.txt, loaded.txt and summary.json | Five Windows engine trials under Wine with stage profiles |

## Engineering self-review

The review used 3D Slicer’s explicit measurement labels, SOFA’s distinction between visual and physical models and Perfetto’s timing breakdowns as design references. These are subjective engineering scores for the first implementation and the revised release. They do not rate clinical accuracy.

| Criterion | First pass | Revised | What changed or remains open |
|---|---:|---:|---|
| Instrument control | 1 | 1.5 | Corrected off-axis jaw movement to rotate around the longitudinal axis. Contact remains a tip-distance test |
| Flow feedback | 1 | 2 | Reserved zero for sealed ends and prevented a second activation during a hold |
| Live data integrity | 1.5 | 2 | Checked every response against full records and tested stale, malformed and duplicate patches |
| Performance evidence | 1 | 1.5 | Separated byte reduction from latency and combined duration and p95 per trial. Measurements remain host-dependent |
| Platform readiness | 1 | 1 | Wine inventory and integration checks available. Native qualification remains outstanding |
| **Total** | **5.5/10** | **8/10** | Engineering review only |

## Windows timing results

The temporary Windows kit ran under network-isolated Wine on Linux. The isolated trial used Godot alone. The loaded tests also ran two Chromium theatre views with software rendering. Shared trials used CPUs 0–4 for both workloads. Split trials assigned CPUs 0–1 to Chromium and 2–3 to engine launch. Each trial covered 100 windows. Stage p95 values are independent percentiles and cannot be summed. Other includes encoding, transport, scheduling and polling.

| Trial | p95 ms | p99 ms | SOFA p95 | Pulse p95 | Record p95 | Other p95 | Wall seconds |
|---|---:|---:|---:|---:|---:|---:|---:|
| Isolated | 83 | 110 | 17.4 | 25.5 | 10.8 | 46.9 | 5.096 |
| Shared 1 | 123 | 186 | 17.3 | 25.7 | 22.3 | 53.7 | 5.047 |
| Shared 2 | 235 | 354 | 53.9 | 55.3 | 21.0 | 153.5 | 7.983 |
| Split 1 | 80 | 117 | 13.7 | 24.1 | 8.3 | 47.2 | 3.985 |
| Split 2 | 117 | 289 | 26.3 | 35.5 | 22.4 | 62.3 | 5.642 |

All five trials passed the functional checks, including pause and resume. Two met the latency target and none completed within two wall seconds. The combined timing gate therefore remains open. The largest component in the slowest trial was the residual outside the measured worker and recording stages. These data do not establish a particular cause. The mesh payload test covers the browser host, which is a separate path from the Godot Windows coordinator.

The temporary kit reused a local Godot executable through a hard link to conserve disk space. The kit inventory and dashboard matched before execution. The inventory was checked again after the runs. The kidney browser test preceded two final adjustments to the sub-1% meter display and duplicate hold prevention. The liver browser check used the revised dashboard.
