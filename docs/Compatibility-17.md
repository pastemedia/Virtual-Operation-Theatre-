# Omega Virtual OT 1.7 | Theatre and instrument control

Open **evidence/dashboard.html** from the extracted ZIP, or the standalone **Omega-Virtual-OT-1.7.html** download, using a desktop WebGL browser. The offline file includes the renderer and synthetic exercises. Optional live operation requires a separately configured SOFA and Pulse host. The source package omits vendor binaries and the unsigned lab installer.

## Three exercises to try

### Explore the room

Select **Kidney** or **Liver**, then **Theatre**. Use **View angle** to orbit the training table up to 45° in either direction. The scope cart displays the current exercise image. The wall monitor shows the task, released links and elapsed simulation time. The room includes training instruments, a supply trolley, cabinets and two overhead lamps. Its equipment is illustrative. The exercise clock pauses while you explore. Choose **Return to table** to restore the prior pause state.

### Compare traction and tearing

Drag the mint tab straight up to the guide. Choose **Free cut**. Draw a short cut inside the membrane near the middle, away from the raised red vessel. Increase the displayed pull to 14 model mm while keeping the tab above the guide. The incision extends under sustained tension. Return the tab to the guide to stop propagation. Choose **Back to guide** to resume the nine-link task. The membrane retains removed faces.

**Organ shift / tear** displays the current displacement coefficient and accumulated tear length. Select **Inspect anatomy** to view the underlying model under load. Releasing traction allows recoil. Shaft contact turns the instrument shafts orange. Move them apart to clear the warning. **End & save** records contact episodes, total time in contact, peak shift and tear length. Instructor review flags contact and tearing. These flags are prompts for reviewing the recording.

### Practise needle depth

Select **Suture & loop**. Choose **Manual needle depth** before the first attempt. Set the needle slider, then click the amber ring. The outer arc shows the selected fraction of the 0–8 model mm slider range. Its colour indicates whether depth is within 0.5 mm of the target. The numerical readout repeats the selection and target. The simulator accepts both ends of the tolerance interval.

| Stitch pair | Upper and lower target |
|---|---:|
| 1 | 2 mm |
| 2 | 4 mm |
| 3 | 6 mm |
| 4 | 3 mm |

Try 6 mm for the first ring. The simulator records a depth miss and keeps the same target. Set 2 mm and retry. After the eight placements, complete both loop gestures. The default assisted setting follows target depth automatically. The session JSON stores each accepted depth. CSV includes assistance mode and depth misses. Depth misses are a subset of all misses. A click outside the ring counts as a position miss first.

## Engineering scope

- The local organ response uses a damped scalar updated at 50 Hz. Each organ has a different gain. A spatial weight around the tab distributes the displacement across the front of the primary mesh. As links release, the gain decreases. Peak shift reports the scalar amplitude. This approximation has no patient calibration. In live mode the separate membrane also uses SOFA surface samples.
- Shaft distance uses the same articulated joints and ports as the rendered tools. A shared-plane centreline distance below 2.24 model mm starts a contact episode. The simulator samples contact once per tick. It warns and logs without physically resolving the shafts. The existing tip guard still rejects overlapping tip destinations. Fast crossings between samples and out-of-plane collisions are outside this model.
- The tear rule extends the last free cut toward positive X in 0.45 mm horizontal increments every ten loaded ticks. Its slope depends on pull direction. It requires an elevated tab, at least 13 mm pull, free-cut mode and a clear field. A vessel encounter stops propagation and triggers recovery. A new incision can seed another tear. The cut and tear share a 1,500-point cap. The method removes membrane triangles and uses a prescribed propagation rule. It does not model volumetric fracture.
- Needle depth changes the displayed needle arc and placement acceptance. It does not simulate puncture forces or a subsurface needle path. The [1.6 guide](Compatibility-16.md) describes the three-dimensional thread solver, knot constraints and two-stage suction exercise.

All measurements and thresholds are synthetic exercise settings. They have no clinical, diagnostic or credentialing use.

## Reproduction

Run from the extracted project directory with Python 3 and Node.js.

```sh
python apps/dashboard/build.py evidence rebuilt.html
node tests/anatomy.cjs
node tests/skills.cjs
node tests/elasticity.cjs
node tests/scenarios.cjs
node tests/clearance.cjs
node tests/theatre.cjs
node tests/physics_bench.cjs
```

For the Linux browser checks, copy evidence to out/results17 and run tests/theatre_browser.py with Playwright and Chromium at /usr/bin/chromium. The offline tests serve the bundled file at an intercepted test origin. Storage policies differ between browsers and local file URLs. The live test requires the configured native engine environment.

## Self-review and improvements

I used 3D Slicer's separation of scene inspection and editing, SOFA's separation of mechanical and display models, and ParaView's time-aware inspection as design benchmarks. The scores below are subjective engineering judgments. No external review or clinical assessment took place.

| Area, up to two points each | Initial integration | Revised |
|---|---:|---:|
| Room composition and monitor visibility | 1 | 1.5 |
| Task feedback and depth targeting | 1.5 | 2 |
| Interaction model and edge cases | 1 | 1.5 |
| Repeatable browser checks | 1 | 2 |
| Deployment evidence | 1 | 1 |
| **Total** | **5.5/10** | **8/10** |

The initial camera placed a lamp over the scope cart. I adjusted the lamp spacing, monitor height and initial angle, then added floor contact shadows and checked the rendered scene. The first test tried to poll using dynamic evaluation, which the offline security policy blocks. I changed the test to read the model directly, retaining the security policy. The revised test verifies the paused clock, camera interaction, growing incision, displaced organ, one rejected depth, eight accepted placements and exported values. The sample depth run ends before the loop gestures so that its report isolates placement data. See theatre.txt, theatre.png, needle.png and depth-session.json.

Review also exposed a possible repeat encounter at the same tear front. After the tear reaches the vessel, propagation now remains stopped until a new incision. A regression test holds traction through and beyond recovery and verifies only one encounter. See model.txt for this check, joint geometry, episode counting, recoil, depth limits and previous model regressions.

## Integration and qualification

All 34 Python tests passed. The portable C++ coordinator, Godot dashboard and PowerShell syntax checks passed. The browser checks covered both anatomy exercises, the two-stage suction drill, legacy history and replay, the imported volume, the bridge and snag challenges, and assisted placement. See tests.txt, offline.txt, clearance.txt, browser.txt and skills.txt.

The live Linux trial recorded 117 consecutive SOFA and Pulse frames. The last Pulse sample matched the downloaded report. The free incision removed 491 triangles and Pulse recorded 2.52 mL synthetic loss. The sample ends after simulated sealing. See bridge.txt, frames.jsonl and trial.json.

An unsigned Windows lab MSI was installed into a fresh, network-isolated Wine prefix. Setup warned about the missing 32-bit rundll32 executable. The x64 engine probes, live Godot check, dashboard, both 40-window anatomy worker checks and CSV export passed. All 1,452 files matched the staged inventory before and after execution. Removing the installer payload preserved user evidence. See staging.txt, msi.txt and wine.txt.

The 100-window Godot run under Wine measured 85 ms p95 and 166 ms p99 while software browser tests were active. After those tests ended, the staged kit measured 42 ms p95 and 55 ms p99. Both short trials met the 100 ms p95 engineering target. The difference warrants sustained testing under representative loads. See repeat.txt. The separate Node benchmark measured p95 of 0.993–1.941 ms across presets for one grid and four threads, excluding rendering and engine integration. See bench.txt.

Native Windows 11 qualification, W01–W04 sign-off, release signing and clinical validation remain open.
