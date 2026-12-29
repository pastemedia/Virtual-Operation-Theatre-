# Omega Virtual OT 1.9 | Interaction and monitor drills

Open **Omega-Virtual-OT-1.9.html** in a desktop browser with WebGL enabled. The same simulator is in **evidence/dashboard.html** in the source ZIP. Download the HTML before opening it. The offline exercise runs locally. Connecting to SOFA and Pulse requires a separate host and provisioned engines. The archive excludes the unsigned lab MSI and engine binaries.

The models, monitor drills and measurements are synthetic engineering demonstrations. They have no clinical, diagnostic or credentialing use.

### Local launch option

The test machine's managed Chromium blocked direct file navigation. Browser tests served the bundled HTML from a local Playwright fixture or the loopback engine host. If your browser permits local web apps and you have Python installed, copy only the downloaded HTML into an empty folder. In that folder run the following command.

```sh
python -m http.server 8190 --bind 127.0.0.1
```

Open [the local simulator](http://127.0.0.1:8190/Omega-Virtual-OT-1.9.html). Use Ctrl+C in the terminal when finished. The local server serves the offline page only. Save your JSON reports before changing browser profiles or launch addresses because history is local to the browser origin.

## Try a monitor drill

1. Open **Scenario settings**. Under **Offline monitor drill**, select **Oxygen dip** or **Heart rate rise**. **Baseline** leaves the scripted event off.
2. Start **Kidney** or **Liver**. Watch the source label and the numeric observations. The graph tracks heart rate only. The drill ramps up from simulated second 2 to 4, holds through second 12 and returns to baseline at second 14.
3. Choose **Acknowledge**. An acknowledged active alert remains visible until recovery. If the event ends first, its notice stays available for acknowledgement. The oldest pending alert appears first. Pausing stops simulated time.
4. Choose **End & save**. Review the onset and acknowledgement delay. The JSON includes the scenario and up to 100 alert records with start, acknowledgement and end times in simulated seconds. A null time means the corresponding action or recovery had yet to occur. The report shows the first five events. The CSV includes total alerts and unacknowledged counts.

The visual flags use illustrative thresholds of HR ≥110 bpm and SpO₂ <92%. The live host disables the scripted selector and applies the flags to received Pulse samples. These thresholds and timing are software test inputs. There is no audible warning or validated monitoring function.

## Explore compliance and articulation

Select **Soft probe** as the right tool. Set **Probe travel** between 0 and 4 mm. Press and drag on the membrane away from the open seam, then release. At full travel the steady indentation reaches 3.04 model mm for Kidney or 4 for Liver. The report includes peak indentation and time in contact. Switch back to the task tool to continue. The surface uses a local, smoothed indentation with preset response factors. It does not measure pressure or solve probe forces in SOFA.

Use **Left wrist** and **Right wrist** independently within ±55°. With **Block shaft overlap** enabled, a blocked wrist sweep preserves the previous pose. The check uses projected shaft segments. See the [1.8 guide](Compatibility-18.md) for the clearance limits, theatre controls and monitor units.

## Load a partial cut

Open **Cut & separate**. Choose a vertical, horizontal or diagonal **Cut guide** before the first stroke. Trace a 6 mm deep cut across the default pad along the dashed line. Use **Hold to stretch** to apply load perpendicular to the guide. Release to unload, then move a separated piece. The guide locks after the first stroke. The report records its angle from vertical.

The solver checks exposed interfaces every five loaded steps. It removes failing voxels and rescans the remaining connected pieces. Fracture follows one selected plane. Branching cracks and arbitrary propagation through measured tissue are outside this model. In the default pad test, all four directions split each of three material presets into two major pieces. The horizontal case fractured 240 additional voxels and the other directions fractured 136 each. The initial count equalled all retained plus removed voxels in each test.

## Performance and reproducibility

The 3D views reduce each drawing-buffer dimension in 20 percentage-point steps down to 60% after repeated slow frames. Sustained fast frames restore the resolution. This can soften the picture under load. The CSS size, pointer mapping and simulation step remain fixed. The surface update reuses work arrays. Godot reads the response pipe every frame and queries process health every 250 ms. This can delay detection of an exited worker by one polling interval. Step acknowledgements still follow recording.

From the extracted project root, run the following with Python and Node.js installed.

```sh
python apps/dashboard/build.py evidence rebuilt.html
node tests/interaction.cjs
node tests/dynamics.cjs
node tests/tensile_bench.cjs
node tests/physics_bench.cjs
```

For the browser tests, build the page into **out/results19/dashboard.html** using the same evidence directory as input. The Python scripts use Playwright with Chromium at **/usr/bin/chromium**. Run **tests/monitor_browser.py** and **tests/fracture_browser.py** for the new controls. The separate **tests/bridge_browser.py** requires the configured live host environment. Run it with no other local anatomy trials starting during the test so it can identify the new frame log.

## Evidence from this build

All paths below refer to **evidence/** in the archive.

- **tests.txt** records 34 passing Python tests, the portable C++ coordinator test, PowerShell parsing and a 30-row Godot dashboard check. **model.txt** includes the four-direction material matrix, volume accounting, recoil, wrist limits, alarms, live sample isolation and rendering resolution recovery.
- **monitor.png** and **monitor.json** show the oxygen drill with the renal probe. **fracture.json** captures a horizontal split. The browser checks also covered pressure, shaft stops, theatre pause, needle depth, two-stage clearance, tool exchange, slip recovery, imported geometry, course history and replay.
- **review.csv** contains five test sessions, including two partial sessions. The browser check in **review.txt** verified the row structure, probe contact duration, alert counts, 90° guide, fracture volume and live runtime label. **interaction.txt** records the additional left wrist sweep rollback and recovery test.
- **bridge.txt**, **trial.json** and **frames.jsonl** document the Linux loopback run. All 116 SOFA and Pulse frames had consecutive ticks and 187 displacement values each. All 12 trend samples and the final observation matched their corresponding Pulse fields, including saturation conversion. The session recorded 490 removed faces during the free cut and 2.52 mL of simulated loss at sealing.
- **staging.txt**, **msi.txt** and **wine.txt** cover an unsigned Windows lab installation in network-isolated Wine with retained earlier data. All 1,452 installed files matched the staged inventory before and after execution. Both engine probes, Godot dashboard, five-channel transfer with pause and resume, and two 40-window anatomy checks passed. Uninstall removed the application files and preserved user evidence, including 68 earlier files. The aggregate CSV was regenerated. Clean installation on Windows and in-place upgrade remain untested.
- **bench.txt** and **tensile.txt** contain Node.js measurements across the three presets, 300 steps each. The combined model benchmark measured 1.273–2.254 ms p95. Low-load tensile updates measured 0.693–1.058 ms p95. These exclude rendering and interprocess overhead.

### Live communication timing

The engineering target is 100 ms p95 per response. Each short run covers 100 windows and two simulated seconds. Separate the functional pass from the timing result. The loaded installed-kit run overlapped changing browser tests and is unsuitable for a controlled release-to-release comparison.

| Wine workload | p50 ms | p95 ms | p99 ms | Evidence |
|---|---:|---:|---:|---|
| Installed kit during mixed browser tests | 75 | 303 | 640 | wine.txt |
| Staged kit in isolation | 22 | 54 | 89 | repeat.txt |
| Two active theatre views, shared CPUs | 94 | 375 | 471 | loaded.txt |
| Two active theatre views, separate CPU sets | 26 | 42 | 55 | loaded.txt |

The Linux host exposed five logical CPUs with a four-CPU quota. **tests/load_browser.py** opened two Chromium instances using SwiftShader, one for each organ. The shared run allowed CPUs 0–4. The separate run assigned CPUs 0–1 to the browsers and 2–3 to the Wine launch. Both views kept redrawing. The counts cover different process lifetimes, so they cannot establish a frame-rate improvement. The post-run file inventory matched.

CPU separation met the p95 target in this one short test. It is an experimental option for the Linux test harness only. The application leaves CPU placement to the operating system. The shared runs missed the target, and even the separate run took 2.854 wall seconds for two simulated seconds. Repeat with alternating run order, measured frame rate and the intended Windows hardware before drawing sustained real-time conclusions.

## Self-review and changes

I used 3D Slicer's explicit scene controls, SOFA's separation of mechanics and visualization, and ParaView's inspectable time series as qualitative benchmarks. These are my ratings for the 1.9 engineering tasks, comparing the first integration with the revised build. They do not measure clinical realism or constitute independent validation.

| Area, two points each | First integration | Revised | Evidence and remaining limitation |
|---|---:|---:|---|
| Directional mechanics | 1 | 1.5 | Corrected the diagonal strain projection after a stiff sample stayed connected. All 12 splits now conserve voxel counts. Only four planes are available. |
| Interaction and recovery | 1 | 1.5 | Verified probe recoil, blocked wrist rollback and recovery on both sides. Shaft constraints remain planar. |
| Monitor traceability | 1.5 | 2 | Verified acknowledgement before and after recovery, live signal isolation, each exported trend sample and the review CSV. |
| Rendering and latency | 1 | 1.5 | Verified the resolution floor and recovery and added concurrent timing tests. The loaded target remains open. |
| Platform qualification | 1 | 1 | Wine installation and evidence retention passed. A native Windows 11 host is still required. |
| **Total** | **5.5/10** | **7.5/10** | |

### Remaining qualification work

Run the Windows compatibility and installed-package scripts on a native Windows 11 x64 test machine with the intended GPU, drivers and runtime versions. Collect the W01–W04 evidence, repeat loaded timing over sustained sessions, test clean installation and in-place upgrade, and verify signing and redistribution rights before release. The unsigned MSI is confined to the test environment.
