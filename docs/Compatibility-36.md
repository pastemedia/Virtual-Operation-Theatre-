# Omega Virtual OT 3.6 | Thermal response and suction

Open **Omega-Virtual-OT-3.6.html** in a desktop WebGL browser for offline practice. The ZIP includes the same page at **evidence/dashboard.html**. If local file restrictions interfere, run the following command in the extracted project and open [the dashboard](http://127.0.0.1:8190/dashboard.html).

```sh
python -m http.server 8190 --bind 127.0.0.1 --directory evidence
```

## Choose a signal source

**DEMO** uses the standalone simulator's illustrative heart rate and pressure. **PULSE** requires the configured local anatomy host, the SOFA and Pulse workers, and their runtime data. Start the host with `python build/scripts/anatomy.py` from that environment and open the loopback address it prints. The source ZIP omits those third-party runtimes. The connected mode stops on engine failure.

For both sources, open **Scenario settings**, choose **Kidney** or **Liver** under **Volume anatomy**, then **Cut & separate**. Leave balanced separation and the complication drill off for the sample exercise.

## Try the recorded exercise

1. Set the blade depth to 12 model mm. Draw a single vertical stroke through the center, starting above the tissue and ending below it. The two middle branches open.
2. Select **Coagulate**. Hold inside an amber ring. Move off the ring once to see the continuous hold reset. Residual heat decays over time. Repeat the hold until closure, then close the other open site.
3. Watch the blue rings. Flow can reach zero while the field still contains pooled fluid. Select **Suction** and hold over each blue ring until it disappears. The accumulated loss stays recorded as the pool shrinks.
4. After clearance and verification, drag one major piece outward at least 6 mm with the forceps. Choose **End & save**.

## Review and verify

Under **Practice history**, select **Import report** and open **evidence/live-kidney.json** or **evidence/live-liver.json**. The corresponding offline sessions are **kidney.json** and **liver.json**. Use **Next** twice to inspect the interrupted hold. Review the flow, heat, damage and drainage readings through the two suction events. The CSV separates Pulse and demo HR and systolic pressure columns.

Run these checks in the extracted project. They use the recorded evidence without starting the workers.

```sh
node tests/branch.cjs
node tests/thermal.cjs
python tests/verify_branch.py evidence
```

For new connected recordings, copy the evidence contents to out/results36 in a fresh extraction. On the configured Linux engine host with Playwright and Chromium installed, run `python tests/live_volume.py renal` and `python tests/live_volume.py hepatic` sequentially. Each test identifies the new worker log generated during its run.

## How to interpret the readings

The local voxel solids have a raised, textured surface and a predefined seven-segment vascular tree. An uninterrupted 30-step contact plus a heat threshold closes a simulated branch. A local heat index cools between contacts and spreads to nearby segments. Exposure above a model threshold increases a cumulative damage index. Suction removes fluid only near its nozzle. The local loss index equals pooled plus drained fluid, subject to rounding.

Pulse receives discrete simulated bleeding levels. Its systolic pressure scales local flow. The connected report includes the worker's separate loss measurement in mL and SOFA peak force in N. The local fluid index has no calibrated conversion to Pulse mL. A verified field indicates no remaining pool and at least 25 flow-free steps in connected mode. It does not establish physiological recovery. SOFA retains a fixed mechanical mesh. The local exercise handles cutting and thermal effects. These engineering models have no clinical or credentialing validation.

## Windows handoff

The unsigned preflight verified 1,453 staged files, matched the dashboard and rejected an extra file. The dashboard check requires the suction control, thermal readout and engine bridge. Native Windows 11 W01–W04, signing, installation and physical GPU throughput remain open. Linux browser tests establish functional behavior only.

## Self-review

I used SOFA's separation of local and engine state and Perfetto's synchronized event traces as qualitative benchmarks. I rated the first version **7/10** for engineering readiness. The blade remained highlighted alongside suction, and the report needed clearer separation of worker readings from local indices. The revised browser tests check that suction is the only active tool and verify the connected report. The independent verifier compares the traces with both worker logs and checks fluid conservation. I rate the revision **8/10**. Patient-specific fidelity, thermal calibration and native hardware timing remain unverified.
