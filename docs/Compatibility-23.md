# Omega Virtual OT 2.3 | Imported volumes and practice history

Open **Omega-Virtual-OT-2.3.html** in a desktop WebGL browser. The extracted ZIP contains the same page as **evidence/dashboard.html**. All examples use synthetic geometry. This engineering prototype has no clinical, diagnostic or credentialing validation.

If local file navigation is restricted, put just the downloaded HTML in an empty directory. In that directory, run the following with Python installed.

```sh
python -m http.server 8190 --bind 127.0.0.1
```

Open [the simulator](http://127.0.0.1:8190/Omega-Virtual-OT-2.3.html). Stop the server with Ctrl+C. Export sessions before changing the browser profile or address. The local server serves the offline exercise. Live SOFA and Pulse workers require a separately configured host.

## Inspect landmarks

Choose a trainee slot, then **Kidney** or **Liver**. Choose **Inspect anatomy** to pause the clock. Read the prompt under **Landmark check**. Rotate the model as needed and click the visible structure. The first surface hit determines the answer. Clicking empty space does not count. The report records attempts and correct selections. The check is available for the built-in exterior models only. It does not identify anatomy automatically on an uploaded surface.

## Turn an OBJ surface into a practice volume

1. In offline inspection, choose **Choose de-identified OBJ** and select the included synthetic **kidney.obj**. The teal surface can be rotated and sectioned. The fit check runs before enabling the transfer.
2. Choose **Save run & open volume lab**. This ends the anatomy run, records it in the current slot and starts a separate volume exercise. The transfer uses the original mesh orientation, independent of the inspection camera. A failed fit leaves inspection available.
3. Choose a synthetic material. **Practice pad** is the default even for a kidney-shaped mesh. Choose **Probe** and hold over the solid. Move across the surface to see the deformation. Release and watch **Current deflection** return to zero. Peak deflection retains the maximum.
4. Choose **Blade**. For the sample mesh, select **16 mm** and drag along the vertical dashed line from just beyond one edge to beyond the opposite edge. The simulation removes intersected voxels and checks connectivity. A shallow pass can leave a bridge.
5. When forceps become available, drag a substantial piece outward at least 6 model mm. Choose **End & save**. Review the fitted volume, material removed, path and peak deflection.

The same importer is available through **Cut & separate**. It accepts closed triangular OBJ surfaces up to 2 MB with at most 20,000 vertices and 30,000 faces. Use only authorized, de-identified data. The application cannot remove identifying details or validate anatomy. Metadata and material references are ignored.

The fit preserves aspect ratio within a 72 × 44 × 16 grid. Thin solids, unpaired intersections or disconnected volumes can fail the fit. At least 100 connected voxels must remain. Dimensions are normalized. The visual surface and fitted solid have different resolutions. The mechanical model combines scalar elastic displacement and directional tensile loading. It does not infer patient tissue properties or simulate cutting blood vessels inside imported anatomy. The transfer passes a temporary voxel copy in memory. The original file, name, vertices and voxel array are excluded from saved reports.

## Fluid response

Anatomy exercises now use cyclic inflow driven by the previous simulated heart-rate sample. Pressure and accumulated simulated energy reduce inflow. The outer pool gradually receives a share of retained fluid. Its index is already included in the pool total. Suction efficiency decreases with distance from the source within the existing contact zone.

For a balance check, add retained pool, spill and evacuated fluid. Their sum should match the cumulative loss index. These are exercise indices. The live Pulse worker reports its own simulated loss in mL. The local animation does not solve fluid dynamics or replace that measurement.

## Compare completed exercises

**Trainee slot** A–D filters the current browser's history, course progress and CSV. Previous unassigned runs appear in A. Slots share the last 20 stored runs and are accessible to anyone using the same browser profile. They provide no account security. The selected slot defaults to A on reload.

**Instructor review** shows aggregate completion counts and, when enough matching data exists, a change in seconds and total travel. It compares the latest two eligible completions in the most recent group with at least two matching runs. Negative values mean a shorter duration or path. A shorter run alone is not evidence of greater skill.

The comparison separates exercise, engine mode, monitor drill, grip and tool settings, leak schedule, material, complication, closure controls and plane. It excludes incomplete sessions, imported solids, free cuts with recorded travel and instructor-triggered events. The ordinary course totals can therefore include more sessions than the comparison.

## Verification and reproduction

From the extracted project directory, rebuild and check the exercise with Python, Node.js and PowerShell.

```sh
python apps/dashboard/build.py evidence rebuilt.html
node tests/progress.cjs evidence/kidney.obj
node tests/clearance.cjs
node tests/elasticity.cjs
pwsh -NoProfile -File tests/live_timing.ps1
```

For browser checks, create **out/results23**, copy **evidence/kidney.obj** to it and build the dashboard there as **dashboard.html**. Run **tests/handoff_browser.py** and **tests/progress_browser.py** with Python, Playwright and Chromium at **/usr/bin/chromium**. The bridge test requires separately configured engines. Local browser tests used Playwright fixtures or the loopback host.

### Saved evidence

- **extended.txt** records all six landmark selections across both built-in models. **handoff.txt**, **handoff.json**, **probe.png** and **split.png** document the kidney example. The fitted solid contained 17,097 voxels. A full-depth stroke removed 658 and left two major pieces. The test checked that the JSON omitted the source filename and geometry.
- **model.txt** covers ten probe-and-recoil cycles, conservation after cutting, prior mechanics and 90,000 model ticks per organ with 30 leak-control cycles each. This is 30 simulated minutes per organ. The test runs without rendering or live workers. **progress.txt** checks slot filtering and matching with mock history.
- **events.txt** and **review.csv** cover a partial instructor-event drill. **bridge.txt**, **trial.json** and **frames.jsonl** cover 114 consecutive live frames on Linux. All 12 trend samples and the final observation matched Pulse. The live trial recorded 483 removed membrane faces and 2.32 mL simulated loss at sealing.
- **tests.txt** records 34 Python tests, the portable C++ coordinator, PowerShell parsing and a 30-row Godot check. **windows.txt** covers the timing parser and series summary. **staging.txt** records 1,452 verified Windows files and a byte match of the dashboard.

### Windows-engine timing

| Workload in Wine | Trial | p50 ms | p95 ms | p99 ms | Wall time |
|---|---:|---:|---:|---:|---:|
| Isolated | 1 | 21 | 34 | 41 | 2.474 s |
| Shared CPUs | 1 | 34 | 85 | 208 | 4.843 s |
| Shared CPUs | 2 | 20 | 28 | 39 | 2.286 s |
| Separate CPU sets | 1 | 21 | 36 | 48 | 2.522 s |
| Separate CPU sets | 2 | 21 | 28 | 42 | 2.385 s |

All five p95 readings were below the 100 ms target. None of the five trials finished within two wall seconds. The first shared run's 208 ms p99 shows that some responses still took much longer.

Each trial covered 100 response windows and two simulated seconds. The shared workload allowed Chromium and Wine to use CPUs 0–4 on a Linux host with a four-CPU quota. In the separate workload the browsers used CPUs 0–1 and the engine launch used 2–3. Two SwiftShader theatre views stayed active across each pair. **repeat.txt**, **loaded.txt** and **summary.json** contain the results.

The temporary lab kit used **--link-godot** to reuse the same local Godot executable because the workspace had limited free space. The regular kit builder still copies it. This option is only for short-lived local tests on one filesystem. Engine binaries and installers are excluded from this archive.

Windows 11 x64 qualification and W01–W04 approval are still open. The native installed-package script accepts 2–20 trials. Preserve the per-session logs, installation inventory and host report. Check a signed package, clean installation, upgrade and removal on native hardware. A continuous rendered soak remains necessary before claiming sustained real-time performance.

## Self-review

The review used 3D Slicer's model and landmark inspection, SOFA's separation of simulation from rendering and ParaView's time-series comparisons as qualitative references. These are my engineering ratings for the first and revised 2.3 integrations.

| Area, two points each | First | Revised | Review outcome |
|---|---:|---:|---|
| Mesh transfer and interaction | 1 | 1.5 | Fit checked before saving the original run. Probe tip and displacement readout corrected. Voxel resolution remains limited. |
| Landmark guidance | 1 | 1.5 | Tested visible-surface selection on the built-in models. No patient landmark inference. |
| Fluid behavior | 1 | 1.5 | Tested cumulative balance and outer-pool bounds over repeated cycles. The model is illustrative. |
| Progress tracking | 1.5 | 2 | Verified slot filtering, comparable-run exclusions and CSV scope with controlled fixtures. |
| Platform evidence | 1 | 1 | Wine timing and inventory checks only. Native tests remain outstanding. |
| **Total** | **5.5/10** | **7.5/10** | |
