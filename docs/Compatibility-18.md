# Omega Virtual OT 1.8 | Live theatre and load controls

Open **evidence/dashboard.html** from the extracted ZIP, or open **Omega-Virtual-OT-1.8.html** in a desktop WebGL browser. Both contain the same offline application. The optional live anatomy host requires separately provisioned SOFA and Pulse runtimes. The archive excludes vendor binaries and the unsigned lab installer. These are synthetic engineering exercises with no clinical or credentialing use.

## Run an exercise

### Switch views while the clock runs

Start **Kidney** or **Liver**. Choose **Theatre** to see the scope display and wall monitor. Change the viewing angle, then select **Return to table**. The simulation clock, organ response and any active leak continue during the room view. Switching cancels held actions and suspends instrument input. **Pause** freezes the running exercise in either view. The separate **Inspect anatomy** control still pauses automatically. These controls supersede the room behaviour in the 1.7 guide.

The vital signs strip shows heart rate, systolic and diastolic pressure, respiratory rate and oxygen saturation. The graph is a 12-second heart-rate trend. Its vertical scale adjusts to the displayed samples, with a minimum span of 5 bpm. The strip labels the source.

- **DEMO SIGNALS** uses illustrative oscillations and a bounded response to the local loss index. It cannot predict physiological changes.
- **PULSE** uses the five observations from the connected physiology worker. Saturation is displayed as a percentage. The separate synthetic loss signal remains in the live engine readout. Loss and locally evacuated fluid have different units.

The session JSON stores the most recent 600 trend samples at approximately five samples per simulated second, plus the last available observation. Each row contains simulated seconds, heart rate per minute, breaths per minute, systolic and diastolic pressure in mmHg, and oxygen saturation in percent. The course CSV includes final heart rate and saturation. Stopping a failed live host requires a restart. The offline signal generator does not replace a failed live connection.

### Test shaft constraints

Before starting, open **Scenario settings** and enable **Block shaft overlap**. Drag the mint tab to the upper guide, then try placing the right instrument far to the upper left across the other shaft. A blocked motion leaves the previous pose intact. Approach from another direction. A wrist change that would intersect the other shaft also reverts. The exercise records stops separately from actual contacts. The default setting preserves the existing warning mode.

The guard checks two centreline segments with a combined clearance of 2.24 model mm. It samples motion at intervals of at most 0.5 model mm and wrist changes at intervals of at most 0.05 radians. Repeated blocks within 15 simulation ticks count as one episode. The guard is a shared-plane motion constraint with no impact impulse, friction, force feedback or certified continuous collision detection.

### Fracture a partially cut block

1. Choose **Cut & separate** and the default practice pad. Set cut depth to **6 mm**.
2. Drag along the dashed centre line from outside the top edge to outside the bottom edge. The 10 mm block should remain joined.
3. Set **Tensile load** to 5% and hold **Hold to stretch**. Observe the response. Release to unload. Repeat at 100% until forceps are selected.
4. Drag one of the two large pieces at least 6 model mm outward. Choose **End & save**. In this repeatable setup the blade removes 408 cubic model mm and fracture removes the remaining 136 along the failure section. The reported total includes both.

The tensile solver updates lateral displacement and velocity in occupied voxels and couples neighbouring cells across intact faces. The existing normal deflection solver remains active independently. Opposing loads act on the two halves. Every five loaded ticks the model checks the exposed layer of the pre-cut centre plane. Cells fail above a material-dependent displacement difference. The solver rescans six-neighbour connectivity and stops loading after separation. A surface reconstruction exposes removed cells. **Peak spread** is the largest simultaneous difference between maximum and minimum lateral displacement. It excludes the final forceps movement.

This is a prescribed fracture plane. Off-centre cuts, discontinuous strokes and imported shapes may leave connected regions. Use the blade to finish any remaining bridges. This exercise cannot simulate arbitrary tissue fracture or predict failure loads.

### Adjust knot balance

Enable **Closure guides & load check** in **Scenario settings** before opening **Suture & loop**. Place all eight targets and make both loop gestures. Leave take-up at 60%. The **Tail pull** slider distributes the pull between the left and right tails.

Try a 90 / 10 split, then press **Test loops**. A slip releases the second turn. Repeat that turn and try a 50 / 50 split. The slider moves the rendered knot, changes both free tail lengths and reduces the effective wrap as imbalance increases. The holding index remains dimensionless. The prescribed crossing pattern and synthetic friction rule do not establish knot security. The JSON event list records tail adjustments and test outcomes.

## Reproduce the checks

Run the following commands from the extracted package with Python 3 and Node.js.

```sh
python apps/dashboard/build.py evidence rebuilt.html
node tests/dynamics.cjs
node tests/theatre.cjs
node tests/anatomy.cjs
node tests/skills.cjs
node tests/elasticity.cjs
node tests/scenarios.cjs
node tests/clearance.cjs
node tests/physics_bench.cjs
node tests/tensile_bench.cjs
```

For Linux browser checks, copy evidence to out/results18. The tests use Playwright with Chromium at /usr/bin/chromium and serve the offline file from an intercepted test origin. Storage policy may differ for local files. Run tests/fracture_browser.py for tensile loading, tests/theatre_browser.py for switching and constraints, and tests/scenarios_browser.py for the two tail settings. The bridge test requires the Linux engine environment.

## Self-review

I used 3D Slicer's scene navigation, SOFA's separation of mechanical and visual models, and ParaView's time-series inspection as reference points. These are subjective engineering scores. There was no external or clinical evaluation.

| Area, up to two points each | First integration | Revised |
|---|---:|---:|
| Theatre controls and trend legibility | 1 | 1.5 |
| Mechanical measurements | 1 | 1.5 |
| Motion constraints and recovery coverage | 1 | 2 |
| Repeatable exercise checks | 1.5 | 2 |
| Native deployment evidence | 1 | 1 |
| **Total** | **5.5/10** | **8/10** |

The initial heart-rate chart used a fixed range without visible bounds. The revised chart labels its scale and rescales to the latest twelve seconds. The original spread estimate doubled the furthest displacement, which could overstate movement on asymmetric meshes. The updated solver measures both extremes in the same step. I added checks that a blocked wrist rotation keeps the prior pose and succeeds after the instrument moves away.

The three material presets passed intact stretch, recoil, low-load stability, high-load failure and volume conservation checks. In the browser test the block split into two major components, the user-controlled forceps moved one piece, and the exported record attributed 136 cubic model mm to fracture. The tails test used the same 60% take-up for both runs. The 90 / 10 split slipped and a 50 / 50 retry held. The theatre check verified advancing time, manual pause, blocked overlap, surface tearing and eight accepted depth targets. See dynamics.txt, model.txt, fracture.json, theatre.txt and scenarios.txt.

## Deployment evidence

The 34 Python tests, portable coordinator check, PowerShell syntax checks and Godot dashboard test passed. See tests.txt. The unsigned lab MSI was exercised in a network-isolated Wine prefix where 1.7 had previously been installed and removed. This tests installation over retained data. It does not test an in-place upgrade or a clean operating system.

All 1,452 installed files matched the staged inventory before and after execution. The Windows probes, Godot dashboard, live exercise and two 40-window anatomy tests passed. Report generation included both sessions. Removal left no application payload and preserved the current user evidence. A separate hash comparison confirmed that the 34 previous evidence files survived unchanged. The aggregate sessions.csv was regenerated as expected. See staging.txt, msi.txt and wine.txt.

The 100-window Godot run under Wine measured 199 ms p95 and 436 ms p99 with concurrent software-rendered browser tests. That run missed the 100 ms p95 engineering target. Functional checks and latency targets are assessed separately.

The Linux live trial recorded 107 consecutive SOFA and Pulse frames. All eleven stored trend rows and the last observation matched the corresponding Pulse fields, including the percent conversion. The session recorded 488 removed membrane triangles and a synthetic Pulse loss of 2.28 mL. See trial.json, frames.jsonl and bridge.txt. These samples are from the simulated exercise.

In the first offline anatomy test, the 12-second browser timeout expired while simulated pressure was 56% complete. The test now allows 60 seconds for the control to finish. The exercise timer was unchanged. Both anatomy runs and the legacy history and replay tests passed on rerun. See first-offline.txt, offline.txt and browser.txt. The observed delay means the running theatre view cannot guarantee wall-clock pacing on this host.

After browser testing, the isolated Node.js benchmark measured 1.252–2.421 ms p95 for 300 low-load tensile updates per material. The separate grid and four-thread benchmark measured 1.515–3.631 ms p95. The kidney-like preset reached 28.792 ms p99 in that combined benchmark. These measurements exclude rendering and native engine overhead. See tensile.txt and bench.txt.

A separate 100-window staged-kit run under Wine after browser work measured 67 ms p95 and 71 ms p99. The inventory check passed. This met the p95 target in isolation. It does not resolve the loaded result or establish sustained performance. See repeat.txt. Native Windows 11 qualification, W01–W04 closure, release signing and clinical validation remain open.
