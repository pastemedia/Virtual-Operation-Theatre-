# Omega Virtual OT 3.8 | Branch preparation and lens cleaning

Open **Omega-Virtual-OT-3.8.html** in a desktop WebGL browser. The archive includes the same page at **evidence/dashboard.html**. If local file restrictions interfere, run this command from the extracted project, then open [the local dashboard](http://127.0.0.1:8190/dashboard.html).

```sh
python -m http.server 8190 --bind 127.0.0.1 --directory evidence
```

**DEMO** generates local signals. For **PULSE**, run `python build/scripts/anatomy.py` with SOFA and Pulse configured and open the printed loopback address. The archive omits third-party engine runtimes. These synthetic exercises have no clinical or credentialing validation.

## Try a protected division

1. In **Scenario settings**, select Kidney or Liver under **Volume anatomy**. Enable **Kidney and liver · 0.25 mm layers**. This option takes precedence over 0.5 mm for these two models. In-plane spacing stays at 1 mm. Leave the balanced separation and complication drills off.
2. Open **Cut & separate**. Select **Clip prep** before the first blade stroke with traction released. Click an amber ring to remove the simulated surface layer. Click the mint ring to place a clip. Repeat for the four sites.
3. Select **Blade**, set 12 model mm and draw a vertical stroke through the center. Each branch needs a pair of clips around the cut. A single clip leaves that branch vulnerable. Cutting beyond a pair can still cause bleeding.
4. When the two major pieces separate, the forceps activate. Drag one outward at least 6 model mm. Choose **End & save**. Look for four clips, two protected branches and zero loss. Clip markers hide during piece movement.

## Compare with an injury

Start a fresh run and skip preparation. The same division opens two branches. Select **Coagulate** and hold on each amber ring until closed. Moving away interrupts contact. The scope overlay accumulates droplets with flow and smoke. **Clean lens** clears those droplets while leaving pools, loss and smoke unchanged. Smoke can cloud the lens again.

After flow stops, select **Irrigate** and click a blue ring. Use **Suction** over each pool. Wait for verification and move a piece outward. The recorded examples used 20° tilt, 80% lamp and a deliberate interruption.

## Inspect the evidence

In **Practice history**, choose **Import report**. Compare **kidney-clips.json** or **liver-clips.json** with **live-kidney.json** or **live-liver.json** from the evidence folder. Advance the cues to **Lens cleaned**. The sampled replay shows tool travel and readings. It does not reconstruct the 3D scene. New trace rows append lens obstruction from 0 to 1, total clips and cleaning count. Earlier trace formats remain readable.

Run from the extracted project with Node.js and Python 3.

```sh
node tests/clips.cjs
node tests/benchmark_clips.cjs
python tests/verify_branch.py evidence
```

The connected injury runs matched 62 Pulse samples against 302 worker frames on Linux. The protected runs used the offline model. The synthetic chamber is visual. The browser handles voxel removal and clip rules while the SOFA worker retains fixed topology. The clip rule suppresses openings between sites on the same branch. It does not model vessel compression or downstream circulation changes.

## Performance and deployment

The benchmark measures four exposures, four clip placements, a central cut and component scans in Node.js. It excludes model initialization, display, export and worker latency. Each combination has five warmups and 40 timed trials. See **benchmark.csv** for the median and nearest-rank 95th percentile. **benchmark-busy.csv** records the first run with competing tests.

With browser tests finished, the 0.25 mm kidney run measured 18.92 ms median and 28.90 ms p95. The liver run measured 18.20 ms median and 24.89 ms p95. These are model timings on the Linux test host.

The unsigned Windows preflight checked 1,453 files and rejected an extra file. Structural checks rejected missing clip, wipe and lens controls. Native Windows 11 installation, signing, physical GPU timings and W01–W04 remain open.

## Self-review

I used SOFA's separation of visual and mechanical state and Perfetto's timestamped traces as qualitative references. My initial rating was **7/10**. Checking a button after cleaning was unreliable because smoke could already have returned. The revised verifier checks the exact cleaning sample, fluid balance and both protected exports. Model tests cover incomplete pairs and cuts on both sides of a pair. My revised rating is **8/10**. Fixed clip sites and the absence of native hardware measurements limit the result.
