# Omega Virtual OT 2.2 | Surface inspection and instructor replay

Open **Omega-Virtual-OT-2.2.html** in a desktop WebGL browser, or extract the source archive and open **evidence/dashboard.html**. Both pages contain the offline exercise. The live SOFA and Pulse connection requires separately installed workers. The ZIP excludes the engine binaries and the unsigned lab installer.

If browser policy restricts opening files, place only the downloaded HTML in an empty directory and run the following command there with Python installed.

```sh
python -m http.server 8190 --bind 127.0.0.1
```

Open [the local simulator](http://127.0.0.1:8190/Omega-Virtual-OT-2.2.html). Stop the server with Ctrl+C. Session history is local to the browser profile and address. Export before switching either.

## Inspect a local surface

1. Open **Kidney** or **Liver**. Choose **Inspect anatomy** to pause the session.
2. Select **Choose de-identified OBJ**. Try the synthetic **evidence/kidney.obj** in the ZIP. The viewer counts the triangles and replaces the visible phantom with a teal surface.
3. Rotate the object. Check **Cross section** and adjust the offset. The plane starts at the fitted centre. A slice shows closed contours only. Select **Remove** to restore the built-in anatomy or **Return to exercise** to continue.

Use only authorized, de-identified surfaces. The importer accepts triangular OBJ files up to 2,000,000 bytes, 20,000 vertices and 30,000 faces. Faces must reference existing vertices using positive indices. Each edge must occur twice. Nonfinite coordinates, zero-area triangles and open seams are rejected. These checks cannot establish anatomical validity or exclude all self-intersections.

The file is read in the browser. Material references and metadata are ignored. The exercise report omits the filename and mesh. Closing inspection discards the loaded surface. A failed replacement keeps the previous valid surface visible. The software does not de-identify data.

The viewer scales all axes together to fit the model space. The scale bar and offsets refer to fitted model units. Patient-derived OBJ surfaces can be inspected, but the software does not segment scans, infer vessels, calibrate tissue mechanics or cut a patient-specific model. All interaction tests used synthetic geometry.

## Try the instrument controls

- In a standard anatomy run, drag the mint tab upward and then sideways. The affected organ region follows the lateral pull and returns when released. The report records peak absolute lateral displacement. The marker and vessel map remain in exercise coordinates.
- **Swap instrument** or **X** exchanges the current and previous right tools. The initial alternate is the soft probe. A change cancels the active tool action. The exercise records the exchange and time. Use the tool menu to choose a new alternate.
- Choose **Free cut** and **Shears**. Select a 1.2, 1.8 or 3.0 model mm width. Drag across the exposed membrane. Width controls the radius used to remove surface triangles. A cut under sustained traction of at least 13 model mm can propagate a separate 1.2 mm tear. Reduce traction or leave free cutting to stop propagation. Free cutting is disabled in the two-hand layer drill.
- Under **Instructor events**, trigger a leak. Animated droplets spread from the source, decrease under pressure and move toward active suction. The pool, spill and evacuated quantities are tracked separately. Droplets illustrate direction and activity. They are not a computational fluid dynamics solution, and the pool index is distinct from Pulse loss in mL.

## Review a session

Choose **End & save**. Use **Jump to event**, the time slider or **Play** at ½×, 1× or 2×. Changing speed pauses playback. The plan view shows sampled paths and the accumulated cut marks. The load graph shares a cursor with the numeric readout of load, pool, signed lateral displacement, heart rate and saturation. Older reports without these observations can still show their recorded paths and events.

The JSON trace contains simulated time followed by the five readout values. The first tick and every tenth tick are sampled, with up to 1,200 rows retained, about four simulated minutes. Older portions may have no retained readout. The widths array aligns with the free-cut stroke samples. The CSV includes peak lateral retraction. The example CSV is an intentionally partial instructor-event test.

## Verification and reproduction

From the extracted project directory, run the following checks with Python, Node.js and PowerShell installed.

```sh
python apps/dashboard/build.py evidence rebuilt.html
node tests/surface.cjs
node tests/events.cjs
node tests/skills.cjs
pwsh -NoProfile -File tests/live_timing.ps1
```

For the new browser check, create **out/results22**, copy **evidence/kidney.obj** into it, and build the page to **out/results22/dashboard.html**. Run **python tests/surface_browser.py** with Playwright and Chromium at **/usr/bin/chromium**. The live bridge check requires configured engines. Browser tests used local fixtures and a separate loopback host.

- **surface.txt** and **surface.json** cover the synthetic 2,208-triangle mesh, sectioning, invalid replacement, tool exchange, lateral pull and a mixed-width incision. The JSON omitted the filename and vertices. **timeline.png** shows the replay.
- **model.txt** checks input limits, closed meshes, exchange cancellation, cut widths, retraction and recoil, fluid balance and trace retention. **events.txt** covers an instructor event with three acknowledged alerts, recovery and CSV export.
- **bridge.txt**, **trial.json** and **frames.jsonl** record 113 consecutive Linux SOFA and Pulse frames. Twelve trend samples and the final reading matched the worker log. The test removed 483 membrane faces and recorded 2.40 mL of simulated loss at sealing.
- **tests.txt** records 34 Python tests, a portable C++ coordinator test and a 30-row Godot dashboard check. **windows.txt** covers PowerShell syntax and timing checks. **staging.txt** records 1,452 Windows kit file hashes and a byte comparison of the staged dashboard.

### Timing under Wine

| Windows kit workload | Trial | p50 ms | p95 ms | p99 ms | Wall time |
|---|---:|---:|---:|---:|---:|
| Isolated | 1 | 21 | 43 | 57 | 2.557 s |
| Two theatre views sharing CPUs | 1 | 28 | 69 | 100 | 3.656 s |
| Two theatre views sharing CPUs | 2 | 21 | 28 | 35 | 2.253 s |
| Separate CPU sets | 1 | 20 | 28 | 33 | 2.207 s |
| Separate CPU sets | 2 | 20 | 28 | 44 | 2.268 s |

Each trial ran 100 windows covering two simulated seconds. All five p95 values were below the 100 ms engineering target. None completed within two wall seconds. **repeat.txt** and **loaded.txt** contain the raw logs. **summary.json** records the timing range and count of trials within duration. These short independent runs cannot establish sustained pacing.

The Linux host exposed five logical CPUs with a four-CPU quota. Two SwiftShader Chromium instances stayed open across the two trials per workload. The shared run allowed CPUs 0–4. The separate run used 0–1 for browsers and 2–3 for Wine. To repeat this test with a prepared Wine environment use **python tests/load_browser.py KIT --repeat 2**.

### Remaining Windows qualification

**Test-Installed.ps1** now uses **Summarize-LiveTiming.ps1** alongside **Measure-LiveTiming.ps1** to reject repeat session IDs and report the range of p95 values, missed session IDs and wall-time results. Keep the scripts together. Its native **-TrialCount** accepts 2 to 20.

No native Windows host was available. W01–W04, installer signing, clean installation, upgrade, removal and sustained performance remain open. The simulator is an engineering prototype with no clinical or credentialing validation.

## Self-review

I compared the first and revised 2.2 implementations against 3D Slicer's explicit model inspection controls, SOFA's separation of simulation and visualization, and ParaView's time-series navigation. These are subjective engineering ratings.

| Area, two points each | First | Revised | Basis |
|---|---:|---:|---|
| Surface inspection | 1 | 1.5 | Replaced confusing file status and verified invalid replacement and export isolation. No anatomical validation. |
| Cutting and exchange | 1 | 1.5 | Verified that the chosen cut and the narrower tear retain different widths. The exercise is still a membrane model. |
| Replay | 1 | 2 | Corrected uniform-width replay and tested both marks, event seeking and synchronized measurements. |
| Fluid response | 1.5 | 1.5 | Checked balance across pool, spill and evacuation. Droplet paths remain illustrative. |
| Deployment evidence | 1 | 1 | Repeated workload checks passed under Wine. Native testing remains open. |
| **Total** | **5.5/10** | **7.5/10** | |
