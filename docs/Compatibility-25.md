# Omega Virtual OT 2.5 | Two-layer dissection and vessel clips

Open **Omega-Virtual-OT-2.5.html** in a desktop WebGL browser. The ZIP contains the same simulator at **evidence/dashboard.html**, the source tree, test logs and example records. If the browser restricts local files, run the following command in the extracted project root and open [the local simulator](http://127.0.0.1:8190/dashboard.html).

```sh
python -m http.server 8190 --bind 127.0.0.1 --directory evidence
```

All geometry, depths, clip positions and success criteria are synthetic exercise settings. This prototype has no clinical, procedural or credentialing validation. Keep patient information out of the simulator and its local reports. The HTML runs independently. Live engines require a separate installation.

## Choose a course

Open **Scenario settings** and select an **Anatomy course** before starting **Liver** or **Kidney**. Both new courses enable two-hand dissection automatically and use guided targets. Free cutting stays available in standard exercises without two-hand dissection.

| Course | Sites requiring two clips | Completion requirement |
|---|---|---|
| Standard | None | Original guided exercise or optional single-layer exercise |
| Clip pairs · links 3 and 6 | 3, 6 | 9 surface lifts, 9 deep exposures, 4 clips, 9 releases |
| Clip pairs · links 2, 5 and 8 | 2, 5, 8 | 9 surface lifts, 9 deep exposures, 6 clips, 9 releases |

For the recorded example choose the first clip course, **Manual tool exchange**, **Contact only** and **Kidney**. The optional Assessment branch and scheduled leaks are separate hazards. Clip placement at a course target does not cancel those events.

## Complete the exercise

1. Drag the mint grasper ring into the white guide. The grasper stays engaged after you release the mouse. Move it again after links 3 and 6. The right tool only progresses while the left grip stays in range.
2. Select **Soft probe**. Set travel to 1 mm and hold the ivory ring for 0.4 simulated seconds. Release. The surface band accepts 0.5–1.5 mm.
3. Set travel to 2.5 mm and repeat at the blue ring. The deep band accepts 2–3 mm. If contact breaks, restart the current hold. An exposed surface stays exposed.
4. At a highlighted vessel, select **Clip applier**. Click both mint targets in either order. The metal markers show which sides are secured. The counter records each side once. Duplicate attempts, missed targets and placement without steady traction are recorded as clip errors.
5. Select **Shears** and click the amber ring. A premature attempt on a link requiring clips is blocked and logged. Once divided, the two ends remain visible under the clips. Continue through all nine links, then tap the left grasper to release it.
6. Choose **End & save**. Inspect the summary and export JSON. Open **Instructor review → Export course CSV** for a group review. The browser keeps the last 20 runs across its local slots. Export before changing profile or origin.

The keyboard controls also support two-hand input. Use WASD for the grasper, E to grasp or release, arrow keys for the right tip, Enter to act with the selected tool and X to swap tools. Space pauses. Return focus to the exercise after changing a setting.

### Read the report

A perfect series of 18 holds takes 7.2 simulated seconds of paired contact. A partial hold can add time without opening a layer. The CSV separates surface lifts, deep layers, paired time, seated clips, clip errors, unsecured cuts, probe depth errors and contact breaks. The JSON includes the link, side and simulation tick of each clip. A negative side is below the link in model coordinates and a positive side is above it.

The included **course.csv** and **course.json** show a deliberately blocked cut followed by successful recovery. A completed session can retain error flags. Progress comparisons separate standard, two-pair and three-pair courses. Earlier records default to standard. The scoring model checks target proximity, depth and timing. It does not calculate clip compression, vessel patency or blood flow through the clipped link.

## Integration changes

The browser host now issues the SOFA and Pulse requests for one simulation sample before waiting for either response. The two worker processes have independent inputs for that sample. Each permits one pending request. The host checks the tick, correlation, mesh and physiology values and publishes a frame only after both replies pass. A worker error closes the session. **frames.jsonl** includes combined worker time and the residual wait after SOFA returned. Residual wait is only part of the Pulse response time.

The Godot coordinator keeps its ordered clock and full SQLite commits. A 100-window test now emits a **STAGES** record alongside the existing **TIMING** record. Each value is a separate p95 in milliseconds.

| Field | Measurement |
|---|---|
| sofa_p95 | Mechanical planning, clock request and worker round trip |
| pulse_p95 | Physiology request, worker round trip and clock validation |
| record_p95 | State updates, database commit and final clock query |
| other_p95 | Remaining Godot round-trip time, including scheduling, encoding, transport and polling |

The residual is clamped at zero because Godot times replies in whole milliseconds. Percentiles come from different windows and cannot be added to recover the end-to-end p95. These measurements do not isolate kernel queue time or solver-only time.

## Native Windows 11 preparation

**build/scripts/Test-Installed.ps1** now requires a timing profile for every installed 2.5 trial. The parser still accepts older logs for historical analysis. It rejects duplicated profiles, wrong sessions, invalid counts and out-of-range component values. The native test still requires a disconnected Windows 11 x64 VM, a standard user account, a signed installed MSI, the expected signing certificate and independently recorded package and inventory hashes. Supply verified values from that build.

```powershell
./build/scripts/Test-Installed.ps1 -Inventory $inventory -InventorySha256 $inventoryHash -Msi $msi -MsiSha256 $packageHash -Certificate $certificate -TrialCount 5
```

Preserve the installation inventory, OS details, trial logs, session reports and timing summary. Complete clean install, upgrade, removal and sustained rendering checks on native hardware. W01–W04 remain open. The release ZIP excludes the Windows installer and engine binaries.

## Reproduce the checks

From the extracted project root, use Python, Node.js and PowerShell. Browser tests additionally use Playwright and Chromium at **/usr/bin/chromium** on Linux. The bridge and dispatch tests require the configured Linux SOFA and Pulse environment, the reference baseline and a compiled Pulse worker.

```sh
mkdir -p out/results25
python apps/dashboard/build.py evidence out/results25/dashboard.html
cmp evidence/dashboard.html out/results25/dashboard.html
node tests/course.cjs
node tests/dissection.cjs
node tests/assessment.cjs
pwsh -NoProfile -File tests/live_timing.ps1
python tests/course_browser.py
python tests/bridge_browser.py
python tests/overlap_live.py
```

To verify the five captured profiles from PowerShell, run the following command.

```powershell
./tests/profile_series.ps1 -Logs @('evidence/repeat.txt','evidence/loaded.txt') -Expected 5
```

### Evidence index

| File in evidence | What it checks |
|---|---|
| model.txt and course-model.txt | Both organs and both courses, depth errors, interrupted holds, manual tools, duplicate clips, scheduled leaks, control and matching |
| course.txt, clip.png and secured.png | Chromium interaction across nine links, a blocked cut, two pairs, completion, JSON and CSV |
| bridge.txt and frames.jsonl | 116 consecutive live frames, 12 Pulse trend samples, final observation, simulated cautery and replay |
| tests.txt and windows.txt | 35 Python tests, portable C++ coordinator, script parsing, Godot dashboard, timing parser and summary |
| staging.txt | Verified 1,452-file Windows inventory and byte-identical dashboard. A temporary hard link reused Godot to conserve disk space |
| overlap.txt | Ordered and overlapping Linux anatomy worker requests with the same inputs |
| repeat.txt, loaded.txt and summary.json | Windows engine trial logs under Wine and parsed results |

### Self-review

The rubric draws on 3D Slicer’s explicit spatial units, SOFA’s separation of model and solver behavior and Perfetto’s practice of separating timing components. These are design references. The scores are my engineering judgment for this iteration.

| Criterion | First pass | Revised | Evidence or limitation |
|---|---:|---:|---|
| Interaction clarity | 1/2 | 1.5/2 | Kept both divided ends visible and added guidance for out-of-band travel. Geometry remains schematic |
| Recovery and scoring | 1/2 | 2/2 | Added interrupted-hold accounting, early cut accuracy and checks for missed and repeated clips |
| Live correctness | 1.5/2 | 2/2 | Compared complete frame outputs and rejected overlapping requests on the same worker |
| Performance evidence | 1/2 | 1.5/2 | Alternated dispatch order, validated component profiles and retained all measured runs. Host scheduling remains variable |
| Platform qualification | 1/2 | 1/2 | Reproducible Wine checks. Native acceptance is outstanding |
| **Total** | **5.5/10** | **8/10** | Engineering assessment only |

## Timing results

### Godot Windows builds under Wine

All five tests used a temporary, unsigned kit in a network-isolated Wine environment. Each trial covered 100 windows and two simulated seconds. Shared trials used CPUs 0–4 for both the engine and two Chromium theatre views. Split trials assigned CPUs 0–1 to the views and 2–3 to engine launch. All values are milliseconds except wall time.

| Workload | p50 | p95 | p99 | SOFA p95 | Pulse p95 | Record p95 | Other p95 | Wall seconds |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Isolated | 35 | 84 | 104 | 20.3 | 26.8 | 8.3 | 43.1 | 4.178 |
| Shared 1 | 63 | 215 | 550 | 42.4 | 58.1 | 22.4 | 137.6 | 9.278 |
| Shared 2 | 41 | 157 | 265 | 27.9 | 42.4 | 13.7 | 78.7 | 6.152 |
| Split 1 | 28 | 63 | 105 | 15.4 | 25.5 | 10.2 | 33.3 | 3.730 |
| Split 2 | 29 | 113 | 181 | 16.5 | 27.5 | 20.0 | 66.9 | 4.215 |

All five completed the functional test. 3 of 5 missed the p95 target below 100 ms. 0 of 5 finished in two wall seconds or less. The first shared trial had a particularly large residual. The next investigation should time transport and polling independently under a reproducible workload. These data do not establish sustained real-time operation.

### Linux anatomy host

The comparison used two 100-window runs per strategy per organ. Each set used ordered, overlapping, overlapping and ordered dispatch in sequence. Both strategies used the same frame validation and file logging. Times cover the host step and exclude HTTP and browser rendering. The table uses the 200 individual measurements per strategy.

| Organ | Dispatch | Median ms | p95 ms |
|---|---|---:|---:|
| renal | ordered | 40.492 | 74.96 |
| renal | overlap | 35.542 | 57.69 |
| liver | ordered | 43.165 | 77.22 |
| liver | overlap | 27.745 | 54.332 |

All four traces per organ matched on every returned frame. These are short measurements on a shared Linux host. The Windows Godot trial uses a different coordinator and workload.
