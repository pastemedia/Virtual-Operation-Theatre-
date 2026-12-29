# Omega Virtual OT 4.1 | Independent forceps and traction tears

Open **Omega-Virtual-OT-4.1.html** in a desktop WebGL browser. The archive includes the same page at **evidence/dashboard.html**. If local files are restricted, run the following command from the extracted project and open [the dashboard](http://127.0.0.1:8190/dashboard.html).

```sh
python -m http.server 8190 --bind 127.0.0.1 --directory evidence
```

DEMO uses synthetic signals. For the connected PULSE mode, configure SOFA and Pulse separately, run `python build/scripts/anatomy.py` and open the printed loopback address. The ZIP excludes those engines. These synthetic exercises have no clinical or credentialing validation.

## Two-handed controls

Choose Kidney or Liver under **Scenario settings**, then select **Cut & separate**. Click a tool to focus the exercise. Use the mouse for the right instrument. You can still use **Traction** to place the left instrument directly on the organ.

| Control | Effect |
|---|---|
| W, A, S, D | Move the left forceps in model coordinates by 1 mm. W moves toward positive y. |
| Shift with a movement key | Move by 3 mm. The grip limits total traction to 6 mm. |
| F | Grip intact tissue or release without parking the left tool. |
| Mouse with Blade selected | Drag a cut while the keyboard remains available. |
| Release button | Let go and park the forceps. |

Independent motion is available before piece separation. After separation the mouse moves the selected piece. The [4.0 guide](Compatibility-40.md) covers manual right-hand instrument exchange, coagulation, fluid clearance and protected division.

## Reproduce the recorded tear

1. Start Kidney at the default 1 mm resolution and set the blade depth to 4 model mm. Leave manual exchange off.
2. Choose **Traction** and click intact tissue about 6 model mm left and 3 mm above the field center. Press F twice to release and grip again.
3. With the blade, press just above center at x = 0, y = 2. Keep the mouse down and press W followed by S. Drag the blade to y = 6 and release. Both middle branches should remain closed.
4. Press Shift+A twice to pull the tissue left. Hold the position. The exposed cut deepens and opens one simulated branch at 5 mm. The model releases traction on injury. The **Tear** readout records the extra removed volume.
5. The **bimanual.json** report intentionally ends at the injury. Import it from **Practice history** and locate **Tissue tear**. In your own session you can continue with coagulation, suction and verification.

The reference run records four keyboard moves, including two during a right-hand action, and 12 model mm³ lost to tearing out of 60 total. The JSON fields are `leftMoves`, `dualMoves`, `tearVolume` and `tearSteps`. CSV exports use `left_moves`, `dual_moves`, `tear_mm3` and `tear_steps`.

## What changed in the model

**Traction damage** accumulates in simulation ticks when a held pull exceeds the material threshold. It deepens blade-exposed columns within 10 model mm on the side opposite the pull, one depth layer per failure step. The process pauses during a blade stroke. Intact surfaces and clip-preparation sites alone cannot start a tear. The browser handles voxel loss and component scans. SOFA retains fixed topology. This is a simplified erosion model.

**Continuous contact checks** subdivide each commanded straight movement. The solver bounds the motion of capsule endpoints using travel and wrist rotation. It discards intervals whose bounds guarantee separation and conservatively stops within a 0.0001 model mm motion tolerance. It checks the moving instrument against the other instrument's current pose. Keyboard and mouse events are processed in order. The check covers right-hand sweeps against held forceps and keyboard travel against a mounted right tool. It does not solve simultaneous rigid-body dynamics, camera collisions, or motion between discrete placement clicks.

**Rendering** uses shaded vessel tubes with updated normals under traction, a glossier organ surface and depth-dependent shading on cut faces. These remain schematic anatomy models.

## Verification

From the extracted folder, use Node.js and Python 3.

```sh
node tests/traction41.cjs
node tests/mechanics40.cjs
node tests/clips.cjs
python tests/verify_branch.py evidence
node tests/benchmark_contact.cjs
node tests/benchmark_clips.cjs
```

**contact.csv** reports 200 timed 42 mm sweeps after 20 warmups per path. **benchmark.csv** reports 40 timed preparation and division trials after five warmups per resolution. These Linux model timings exclude rendering and communication.

Connected kidney and liver exercises matched 63 Pulse samples against 298 worker frames on Linux. The unsigned Windows preflight verified 1,453 files and rejected an extra file. Structural tests rejected the absence of the left-hand control. Native Windows 11 W01–W04, installation, signing and physical GPU qualification remain open.

## Self-review

I used conservative advancement in continuous collision detection and Perfetto's synchronized traces as qualitative benchmarks. I rated the previous fixed-step guard **7/10**. A narrow grazing contact could lie between samples. The revised solver passed tangent, grazing and clearance cases in both directions. The report verifier checks that the tear and injury occurred at the same tick and rejects altered movement counts, lost volume and injury counts. I rate this revision **8/10**. Sequential input handling and synthetic tissue mechanics limit fidelity.
