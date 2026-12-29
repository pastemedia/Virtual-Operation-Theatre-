# Omega Virtual OT 3.7 | Scope, smoke and irrigation

Open **Omega-Virtual-OT-3.7.html** in a desktop WebGL browser. The ZIP contains the same offline page under **evidence/dashboard.html**. If local file restrictions interfere, run the following from the extracted project and open [the dashboard](http://127.0.0.1:8190/dashboard.html).

```sh
python -m http.server 8190 --bind 127.0.0.1 --directory evidence
```

**DEMO** uses synthetic signals. For **PULSE**, run `python build/scripts/anatomy.py` in a configured local SOFA and Pulse environment and open the printed loopback address. The ZIP omits the third-party engine runtimes. The controls, time scales and thresholds are for this simulation only. The exercises have no clinical or credentialing validation.

## Reproduce the recorded exercise

1. Expand **Scenario settings**. Under **Volume anatomy**, select Kidney or Liver and open **Cut & separate**. Leave the optional balanced separation and complication drills off.
2. The recordings use 20° tilt, 80% lamp, 25° left wrist and −20° right wrist. Use the sliders to explore the view. Right-drag to pan and scroll to zoom. **Centre** resets pan, tilt, roll and zoom. Scrolling during a blade stroke adjusts depth.
3. Set depth to 12 model mm. Make one vertical stroke through the center from above the organ to below it. Both middle branches open.
4. Choose **Coagulate**. Hold the tool inside each amber ring until the jaws close. The recorded example breaks the first hold by moving away. Heat generates a local plume. Smoke fades and residual heat can accumulate during a retry.
5. Once flow stops, choose **Irrigate** and click a blue ring. Each click delivers 0.75 synthetic fluid units, with up to three pulses per site. The selected site cools, its smoke decreases and the mixture lightens. Irrigation is optional.
6. Select **Suction**. Hold over each blue ring until the pool clears. The tool removes the local mixture in proportion to its contents. After verification, use the forceps to drag a major piece outward by at least 6 mm. Choose **End & save**.

## Review a session

Under **Practice history**, select **Import report** and choose **evidence/live-kidney.json** or **evidence/live-liver.json**. Standalone recordings use **kidney.json** and **liver.json**. Step through the cues to **Irrigation pulse** and select **Replay moment**. The sampled top view shows tool travel. The readout includes smoke, remaining rinse, tilt and lamp output. It does not reconstruct the full 3D camera view.

Each CSV records irrigation totals, misses, peak smoke, time above 20% smoke, maximum absolute tilt, final lamp output and peak absolute left wrist angle. Cumulative local loss equals pooled plus drained simulated blood. Added rinse equals remaining plus drained rinse. Pulse loss in mL is a separate engine measurement.

## Verification and limits

The connected Linux browser tests recorded 151 kidney frames and 144 liver frames. All 62 saved HR and systolic pressure samples matched the worker logs. The standalone tests ran both shapes. Model checks exercise both layer resolutions, local cooling, off-target clicks, the dose cap and proportional suction. From the extracted project run the following checks.

```sh
node tests/irrigation.cjs
node tests/thermal.cjs
python tests/verify_branch.py evidence
```

The original surface normals are cached across cuts, and unchanged vessel paths reuse their geometry. The renderer uses textured voxel surfaces and translucent smoke sprites. These optimizations have no validated native frame-rate result. The organ shapes are synthetic. The SOFA worker keeps fixed topology while the local solid handles cutting. Heat, smoke and fluid mixing are simplified indices.

The unsigned Windows preflight verified 1,453 files. Separate negative checks rejected missing tilt, lamp, left wrist and irrigation controls in the embedded scene. Native Windows 11 installation, physical GPU performance, signing and W01–W04 remain open.

## Self-review

I used SOFA's distinction between mechanical and visual state and Perfetto's synchronized traces as qualitative benchmarks. I rated the initial build **7/10**. An exact floating-point assertion rejected a fully drained pool, and the report lacked a smoke-duration counter. The revision checks both fluid balances with a tolerance of 0.0000001, records duration and checks for invalid report values. I rate the revised engineering build **8/10**, with native hardware performance and model fidelity still open.
