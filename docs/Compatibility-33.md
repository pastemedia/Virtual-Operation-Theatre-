# Omega Virtual OT 3.3 | Depth-limited shears and connected recovery

Open **Omega-Virtual-OT-3.3.html** in a desktop WebGL browser. The ZIP contains the same page at **evidence/dashboard.html**. If needed, serve the extracted evidence folder with the command below and open [the dashboard](http://127.0.0.1:8190/dashboard.html).

```sh
python -m http.server 8190 --bind 127.0.0.1 --directory evidence
```

The standalone page uses synthetic signals. Live operation requires a separately configured SOFA and Pulse host. This engineering exercise has no clinical or credentialing validation. Use synthetic data only.

## Try a depth stop

1. Expand **Scenario settings**, choose **Progressive division & recurrent flow** and enable **Manual tool exchange**. Choose Kidney or Liver.
2. Drag the mint grasper to the upper guide. Select Shears and set **Shear depth** to **1 mm**. Hold on the highlighted ring. The first bond separates and the lower layers remain attached. Release the pointer.
3. Repeat at **2 mm**, then **3 mm · full**. The cut resumes at the first intact layer. Keep the full setting for the remaining links. Watch the bond and strip counters. Each link has six strips with three bonds per strip.
4. Flow begins at link 4 on Kidney or 6 on Liver. In the exercise, hold Pressure pad until the cue changes, use Bipolar to seal, then clear the pool with Suction. Wait for the return cue and repeat the sequence. After verification, finish all nine links and release the grasper. Choose **End & save**.

A deliberate depth stop counts as an interrupted cut. Use a separate full-depth run to attempt the uninterrupted practice goal.

## Review the connected example

Choose **Import report** under **Practice history** and open **evidence/renal-recheck.json**. Select **Next** until **Flow returned**, then **Replay moment**. The top view replays sampled instrument motion. Pressure, flow, strip and bond readings update from saved observations. Older six-value flow samples remain readable. The instructor CSV records separated_bonds, depth_stops, peak_gap_mm and return_response_s.

The Linux browser test drove simulated tools through the model controls. All 399 worker frames were recorded over 7.98 simulated seconds. The first active interval covered ticks 90–162 and the second covered 195–272. The test driver began the second pressure response after eight ticks, or 0.16 simulated seconds. These timings describe automated input. Software rendering ran slower than real time.

## Engineering limits

The local seam consists of 324 solid half-blocks. Dividing a bond permits lateral motion under traction, with damping and coupling between neighboring depth layers. The drawn gap is bounded at 5 model mm. This is a reduced model with a predefined cut path. SOFA retains its fixed FEM topology. The bridge sends tool positions, including shear depth during cutting, and bleeding levels to the workers. Pulse observations modulate subsequent local flow.

The Godot probe renders a red cube followed by a green cube and checks center and background pixels. Linux software OpenGL passed both readbacks. A headless run returned failure as expected. The unsigned Windows preflight verified 1,453 staged files and rejected an extra file. On a native installed run, Test-Installed.ps1 records the adapter, driver, API and readbacks in workstation.json and preserves renderer.log. Software adapters require review. Native Windows 11 W01–W04, signing, installation and physical GPU timing remain open.

## Repeat the checks

From the extracted project, run the independent checks below using the bundled evidence.

```sh
node tests/layers.cjs
node tests/recheck.cjs evidence/frames.jsonl
python tests/verify_recovery.py evidence
```

To record a fresh connected session, use a configured Linux engine host with Chromium and Playwright. Create a fresh out/results33 directory, copy the evidence files there and run tests/connected_browser.py followed by tests/coaching_browser.py and tests/verify_recovery.py out/results33 with Python. Keep the original evidence separate.

## Self-review

I used SOFA's separation of mechanical and visual state and Perfetto's event alignment as qualitative benchmarks. My initial engineering-readiness score was **7/10**. Counting two bleeding episodes could miss a shifted boundary. The upgraded verifier checks each worker level against the start and seal events, compares the export and rejects a deliberately missing recurrence sample. I rate the revised build **8/10**. Free-form volume cutting, native hardware and real-time throughput remain unverified.
