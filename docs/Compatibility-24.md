# Omega Virtual OT 2.4 | Paired anatomy and staged assessment

Open **Omega-Virtual-OT-2.4.html** in a desktop browser with WebGL enabled. The release ZIP includes the identical **evidence/dashboard.html**, source code, test results and synthetic kidney model. If your browser restricts local files, serve the extracted evidence folder with the following command and open [the dashboard](http://127.0.0.1:8190/dashboard.html).

```sh
python -m http.server 8190 --bind 127.0.0.1 --directory evidence
```

Use synthetic or de-identified meshes only. The exercises use normalized dimensions and illustrative mechanics. They have no clinical or credentialing validation. The HTML runs locally. Live SOFA and Pulse feedback requires a separately configured host.

## Set up a practice session

Choose a trainee slot and open **Scenario settings** before starting. Slots A–D share a local history of 20 sessions. Export results before changing the browser profile or server address. Anyone using the profile can change settings and read its history.

| Setting | Exercises affected | Effect |
|---|---|---|
| Assessment | Liver and kidney | Adds a narrow raised branch and checks the blade width |
| Assessment | Suture & loop | Enables closure guides and requires three successive holds |
| Volume lab · 0.5 mm layers | Cut & separate | Doubles the number of depth layers in the pad and fitted OBJ |
| Closure guides & load check alone | Suture & loop | Keeps the single 1.45 hold test |

Both new options start off. Assessment takes precedence over the single load check. For a comparable repeat, keep the same material, tool settings, scenario, depth resolution and slot. The instructor can also select manual tool exchange, an induced leak schedule or an offline monitor drill.

## Identify both organs

Start **Liver** or **Kidney**. Choose **Inspect anatomy → Compare liver and kidney**. Exercise time pauses. Use the angle slider to rotate both models, then select the requested organ. Clicking a wrong organ records a retry. Empty space has no effect. The exercise ends after both correct selections. These models are positioned side by side for comparison and have no shared anatomical coordinate system.

Use **Single organ** to return to individual landmarks, sections and surface import. Remove a fitted mesh to re-enable comparison. **Return to exercise** restores the original layout. The report and CSV separate organ selections from landmark selections.

## Check vessel contact

In Assessment, keep the full simulated blade clear of the raised red paths while releasing the nine links. A contact interrupts cutting. Use the pressure or simulated energy controls to resolve the leak. Manual exchange requires selecting the matching tool. A triggered leak remains separate from an instrument contact.

The model samples free strokes at intervals up to 0.45 model mm. It compares the distance to each path segment with the vessel radius plus half the selected blade width. The main path takes precedence at junctions. A tear uses a 1 mm contact width. Branch inflow uses 55% of the main path's local index until control. The curved rendered tube approximates the collision polyline. These values are synthetic. Live Pulse loss is recorded separately.

## Check volume and depth

Choose **Cut & separate**. With fine layers enabled, make a 5.5 mm pass through the middle from one edge of the pad to the other. The 10 mm pad stays joined. Repeat at the same depth to confirm the cut does not deepen. Increase to 10 mm and cut along the same line. Drag one separated piece outward with the forceps.

The grid has 72 × 44 in-plane cells and either 16 or 32 depth layers. In-plane spacing stays at 1 model mm. Each fine voxel counts as 0.5 mm³. Initial, removed and fractured volumes use the same units. Mesh normals sample a consistent physical depth. The original surface is cached per column so a repeated cut starts at the same height.

For the fitted model, open **Kidney → Inspect anatomy**, choose **evidence/kidney.obj**, then **Save run & open volume lab**. Probe and release the model. Select the blade and use 16 mm to cut through its depth. Imported dimensions are normalized. Sampling changes the fitted boundary slightly. Extra layers increase memory and solver work and do not establish greater mechanical accuracy.

## Test a knot and review a retry

1. Start **Suture & loop** with Assessment selected. Place the four highlighted pairs of needle passes and follow the two opposing loop prompts.
2. Balance the tails and set take-up. Choose **Test loops** at each displayed demand. The dimensionless targets are 1.10, 1.45 and 1.90.
3. A slip releases the second loop and resets the stage count. Repeat that loop and start the series again. Watch the tension warning as you adjust take-up. Passing the last test completes the exercise.
4. Choose **End & save**. Review checks, slips and stages passed. Download the JSON for individual demands, capacity, take-up and tail balance. Up to 500 load results are retained per session.

Capacity is calculated from take-up and seated wrap with a tail imbalance penalty. Each test evaluates current slider settings. It does not model fatigue or enforce a sustained hold. In the automated example, balanced tails at 60% take-up slipped on the last test. After re-looping, 70% passed all three. The test recorded six checks and one slip.

## Instructor review

**Export course CSV** adds assessment mode, branch and trunk contacts, correct organ identifications, organ attempts, layer thickness and current stages passed. Compare **evidence/advanced.csv** with **evidence/scenarios.csv**. The example includes intentionally partial anatomy and pad runs. An incomplete run remains flagged even when a subtask succeeds.

Progress comparisons separate assessment mode, layer thickness and whether paired identification was attempted. Prior records without a layer value default to 1 mm. Imported volumes, incomplete runs, free cuts and runs with instructor interventions remain excluded. These fields support coaching and review. They do not establish proficiency.

## Verification

From the extracted project root, use Python and Node.js to reproduce the dashboard and deterministic checks. The browser scripts use Playwright and Chromium at **/usr/bin/chromium** on Linux.

```sh
mkdir -p out/results24
cp evidence/kidney.obj out/results24/
python apps/dashboard/build.py evidence out/results24/dashboard.html
cmp evidence/dashboard.html out/results24/dashboard.html
node tests/assessment.cjs
node tests/progress.cjs evidence/kidney.obj
node tests/cut_benchmark.cjs
python tests/assessment_browser.py
python tests/handoff_browser.py
python tests/handoff_browser.py --fine
```

- **assessment.txt** covers a wrong organ selection, both correct selections, branch injury, a half-step cut, staged failure, retry and CSV verification. The browser checks 374 mm³ removed from a 20,000 mm³ pad.
- **model.txt** covers both resolutions, repeated cuts, connectivity, two-organ contact and control, force and fluid tests, and progress matching. The long model checks cover 90,000 ticks and 30 flow cycles per organ without rendering.
- **handoff.txt** covers all six single-organ landmarks, kidney transfer, indentation, recoil, separation and report export at 1 mm. The fitted kidney started at 17,097 mm³ and the cut removed 658 mm³.
- **fine.txt** repeats the kidney transfer in half-millimetre mode. The fitted volume was 17,112.5 mm³ and the cut removed 665 mm³. Both resolutions yielded two pieces.
- **bridge.txt** covers a Linux browser session with live SOFA feedback, Pulse loss, simulated cautery and replay. The test verified 114 consecutive frames, 12 trend samples and the final Pulse observation.
- **tests.txt** records 34 Python tests, the portable C++ coordinator, PowerShell parsing and a 30-row headless Godot check. **windows.txt** covers timing parser and summary tests.

### Repeated-cut benchmark

**cut.txt** compares the 2.3 model at commit d0da4f1 with 2.4 in Node.js. The test alternates model order, discards two warm-up trials per model and records nine timed samples each. It uses 3,000 repeated 5 mm strokes on the same pad and checks that exactly 340 mm³ was removed. Median elapsed time fell from 45.90 to 35.17 ms, a 23% reduction. Sample times varied widely on this shared host. The test excludes mesh generation, solver steps, rendering, communication and cache construction. It measures only the repeated-cut operation.

In a checkout with the prior commit available, reproduce the comparison with the following commands.

```sh
git show d0da4f1:apps/skills/model.js >out/previous.cjs
node tests/cut_benchmark.cjs out/previous.cjs
```

### Engineering self-review

The scores are a judgment of this iteration against reference practices from 3D Slicer for spatial units, ParaView for linked inspection and SOFA for explicit model and solver boundaries. Each criterion is worth two points. The first column rates the initial 2.4 implementation before review. These tools were reference examples and did not certify the work.

| Criterion | First pass | Revised | Change or remaining limit |
|---|---:|---:|---|
| Spatial units and accounting | 1 | 2 | Corrected the initial volume denominator and asserted the exact review text |
| Visual consistency | 1 | 1.5 | Matched surface texture, removed the practice bed in paired mode and adjusted depth sampling for normals. Geometry remains schematic |
| Feedback and recovery | 1.5 | 2 | Hid the deflection readout during closure and checked immediate accuracy after contact and recovery after a slip |
| Regression and performance evidence | 1 | 2 | Added physical-unit tests, staged browser assertions and a repeatable microbenchmark |
| Platform qualification | 1 | 1 | Native Windows and continuous real-time evidence remain open |
| **Total** | **5.5 / 10** | **8.5 / 10** | Engineering self-assessment only |

## Windows integration and timing

The unsigned temporary kit ran in network-isolated Wine on Linux. Each Godot live test used 100 response windows over two simulated seconds. Two software-rendered Chromium theatre views ran during each loaded trial. Shared runs allowed processors 0–4. Separate runs used 0–1 for the browsers and 2–3 for engine launch. All five sessions completed the five-channel and pause/resume checks and passed post-run inventory verification.

| Workload | Trial | p50 ms | p95 ms | p99 ms | Wall seconds |
|---|---:|---:|---:|---:|---:|
| Isolated | 1 | 35 | 74 | 115 | 4.237 |
| Shared CPUs | 1 | 33 | 70 | 145 | 3.940 |
| Shared CPUs | 2 | 89 | 430 | 740 | 17.220 |
| Separate CPU sets | 1 | 30 | 169 | 235 | 4.595 |
| Separate CPU sets | 2 | 35 | 126 | 172 | 5.569 |

**Three trials missed the p95 target of under 100 ms.** None completed within two wall seconds. The shared workload showed the largest variation. The sample is too small to recommend a CPU affinity policy. The next performance investigation should capture per-worker queue time and solver time in the same trials, then repeat under a controlled native workload. The local cut benchmark cannot predict this timing.

**repeat.txt**, **loaded.txt** and **summary.json** preserve individual results. The Windows timing and Linux live tests preceded a final browser-only fix for contact accuracy and a guard against late mesh reads during paired inspection. The engine code stayed unchanged. The two dashboard digests are in **timing-build.txt** and **release-build.txt**. **staging.txt** and **final-staging.txt** record the kit inventories. A temporary hard link reused the Godot executable to conserve space. The distributed ZIP excludes engine binaries and installers.

Native Windows 11 x64 qualification and W01–W04 approval remain open. They require actual Windows evidence, including installation, signed package checks, upgrade, removal and sustained rendered operation. Wine cannot close these checks.
