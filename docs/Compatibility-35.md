# Omega Virtual OT 3.5 | Branching flow and monitor recovery

Open **Omega-Virtual-OT-3.5.html** in a desktop browser with WebGL. The source ZIP includes the identical page under **evidence/dashboard.html**. If local file restrictions interfere, run the command below from the extracted project and open [the dashboard](http://127.0.0.1:8190/dashboard.html).

```sh
python -m http.server 8190 --bind 127.0.0.1 --directory evidence
```

## Run the volume exercise

1. Expand **Scenario settings**. In **Volume anatomy**, choose **Kidney · branching flow** or **Liver · branching flow**. Leave the optional balanced separation and complication drills off for the first run. Choose **Cut & separate**.
2. Select **Traction** and drag intact tissue if you want to test local displacement. Release the grip before following the center guide for the recorded example.
3. Set the blade to 12 model mm. Draw one vertical stroke from above the organ through the center to below it. The two middle branches open. Watch the amber rings, flow index, simulated heart rate and systolic pressure.
4. Select **Coagulate**. Hold the pointer inside one amber ring for 30 uninterrupted simulation steps, or 0.6 simulated seconds. Moving outside the ring, releasing early or pausing resets contact. Repeat for each remaining ring.
5. After flow reaches zero, wait for the simulated monitor to recover. The forceps become available when recovery is confirmed and the model has two major pieces. Drag a piece outward at least 6 mm. Choose **End & save**.

The three practice goals cover exposing a branch, completing coagulation without misses or interrupted holds, and separating the tissue after recovery. The examples include a deliberate interruption.

## Review and reproduce

Use **Import report** under **Practice history** to open **evidence/kidney.json** or **evidence/liver.json**. Choose **Next** twice to inspect the interruption, then **Replay moment**. The top view displays sampled tool paths. The readout includes open channels, flow, cumulative loss, synthetic HR and systolic pressure, and hold progress. The paired CSVs include peak HR, lowest pressure, interrupted holds, recovery count and downstream closures.

Run the independent model and export checks from the extracted directory.

```sh
node tests/branch.cjs
python tests/verify_branch.py evidence
```

To repeat the browser exercises, copy the evidence files into a fresh out/results35 directory. With Playwright and /usr/bin/chromium installed, run the following commands in sequence.

```sh
python tests/branch_browser.py renal
python tests/branch_browser.py hepatic
python tests/verify_branch.py out/results35
```

## Model boundaries

The synthetic kidney and liver shapes use a local voxel grid with variable thickness. A seven-segment tree has one parent at 7 mm, two branches at 5 mm and four smaller branches at 3 mm. Opening a parent reduces flow to its descendants. Closing a parent shuts that subtree. Contact progressively suppresses local flow. Synthetic loss drives a bounded stress signal that raises HR and lowers systolic pressure. After closure, stress decays and must remain below 0.1 for 25 steps before recovery. Cumulative loss stays recorded.

This exercise runs independently of SOFA and Pulse. Its shapes, pressure response, vessel depths and coagulation timing are illustrative engineering models. No thermal injury simulation, patient-specific anatomy or clinical validation is included.

## Windows and performance

The unsigned Windows staging preflight verified 1,453 files, matched the packaged dashboard and rejected an extra file. The installed renderer check now counts intervals over the 60 Hz and 30 Hz budgets. Native Windows installation, physical GPU performance, signing and W01–W04 remain open.

On Linux llvmpipe the Godot cube probe verified two framebuffer colors. Across 60 animated intervals, 31 exceeded 16.67 ms and six exceeded 33.33 ms. The 95th percentile was 47.044 ms. This software-rendered probe ran alongside other checks. It cannot establish full exercise throughput on a Windows workstation.

## Self-review

Using SOFA's separation of visual and mechanical state and Perfetto's synchronized event traces as qualitative references, I rated the first build **7/10**. The initial interruption test depended on a layout query during the hold. The revised test precomputes the pointer destination. Independent checks now compare both exported timelines with their CSVs and reject a deliberately reopened channel at recovery. Both organ runs passed. I rate the revised build **8/10** for engineering readiness, with native performance and model fidelity still unverified.
