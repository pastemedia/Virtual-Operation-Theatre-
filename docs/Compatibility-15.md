# Omega Virtual OT 1.5 | Instrument exchange and loop testing

## Run a scenario

Open **evidence/dashboard.html** in a desktop browser with WebGL enabled. The offline file includes the renderer, exercises and recorded trial. The optional loopback anatomy host requires separately provisioned SOFA and Pulse installations. The source archive omits third-party engine binaries and the unsigned lab installer.

Open **Scenario settings** before starting. Configuration applies to subsequent runs in this page until changed or reloaded. Defaults retain assisted tool selection and contact-triggered leaks. The [previous guide](Compatibility-14.md) covers camera controls, bridge and snag drills, synthetic materials and the OBJ import.

1. Choose **Manual tool exchange** and **After link 3**. Start **Liver** or **Kidney**. Drag the mint tab to its guide. Select **Shears** and click the amber links in order.
2. When the scenario triggers a leak, select **Pressure pad** or **Bipolar**. Hold the matching control through the simulated countdown. These controls position the tip automatically. For manual targeting, place the tip at the leak and hold P or C. Switching tools resets a hold. The display records a blocked attempt if the selected tool does not match the action.
3. Return to **Shears**. Finish the links and tap the mint tab to release it. **End & save** opens the replay. Use **Next** to start the first unfinished exercise in the four-part course. Completed exercises are tracked in the most recent 20 saved runs.
4. For a separate drill, enable **Closure guides & load check** and start **Suture & loop**. Place the eight targets and trace the two indicated turns. Set take-up to 35% and select **Test loops**. The second turn slips. Repeat that turn and try 60%. The timed tension trace and the instantaneous load check measure different aspects of the model.

## What the measurements mean

The anatomy surfaces have procedural branching marks, bump shading and a raised red interactive vessel. Surface markings have no collision geometry. The offline renderer caches membrane shape between traction or link changes and skips unchanged views. Interaction, simulation time and path sampling continue. Live mode consumes new surface data from SOFA. The live host uses Pulse for synthetic signals. Local volume and suture mechanics remain independent of both engines.

Each stitch uses an 11-node chain in its own plane. Non-neighbouring interior nodes use a 0.58 model mm separation constraint. The optional central guide enforces a 1.25 model mm centre distance. Each contact removes closing velocity and limits tangential damping by the normal correction. Contact counts measure solver corrections, including repeated contact over multiple substeps. The approximation allows segment crossings between nodes and has no inter-stitch collision or three-dimensional knot topology.

The illustrative holding index is the take-up fraction multiplied by exp(0.18 × π × turns). A test requires both turns and an index of at least 1.45. It uses the requested slider value directly. The spring trace instead samples the chain as it settles. Neither index predicts knot security, tissue damage or any clinical result.

In **Instructor review**, choose a simulated time limit. The dashboard recalculates flags and includes the limit in CSV exports. It distinguishes scheduled leaks from vessel contact. A partial or interrupted run, time over the limit, unresolved complication, missed target, slip, wrong instrument or vessel contact can trigger review. Completed runs contribute to the median time and mean travel even if flagged. Results are local, unverified and unauthenticated. Use **Export JSON** to keep individual sessions. Imported files are for review only. The flags have no credentialing or treatment use.

## Reproduction

From the extracted project root, run the following commands with Python 3 and Node.js available.

```sh
python apps/dashboard/build.py evidence rebuilt.html
node tests/anatomy.cjs
node tests/skills.cjs
node tests/elasticity.cjs
node tests/scenarios.cjs
node tests/physics_bench.cjs
```

The development browser tests use Playwright and Chromium at /usr/bin/chromium. Copy evidence to out/results15 before running tests/anatomy_browser.py, tests/skills_browser.py and tests/scenarios_browser.py. The bridge test also needs the native Linux worker environment. The browser tests use a routed test origin for offline assets. Direct file navigation was blocked by the test machine's Chromium policy. Browser storage behaviour for local files may differ.

## Review and corrections

The design review used 3D Slicer's stable viewport interaction, SOFA's separation of display and mechanical models, and the distinction between task completion and errors in Fundamentals of Laparoscopic Surgery exercises as benchmarks. No comparison trial or external assessment was performed.

| Engineering review, 2 points per area | First integration | Revised |
|---|---:|---:|
| Target stability and recovery controls | 1 | 2 |
| Response to input and idle rendering | 1 | 1.5 |
| Scenario progression and review coverage | 1.5 | 2 |
| Model realism and numerical checks | 1.5 | 1.5 |
| Windows deployment evidence | 1 | 1 |
| **Subjective total** | **6/10** | **8/10** |

During the first browser run, expanding the recovery panel shifted the centred canvas. The original pointer then missed the leak and the pressure timer remained at zero. The revised layout anchors the field and the regression checks the exact bounding box before and after the leak. The new scenario test also verifies that an idle view performs no additional draws over 450 ms, then drives actual pointer input through the manual exchange, scheduled leak, recovery, exercise transition, failed load check and successful retry. See scenarios.txt and scenarios.csv. The intentional slip and two wrong-tool attempts appear as separate review flags. The induced leak alone does not flag vessel contact.

The Linux anatomy test recorded 120 consecutive SOFA and Pulse updates. The final Pulse vector matched the exported trial. The run removed 490 surface triangles during free cutting and recorded 2.40 mL of synthetic loss before simulated sealing. See bridge.txt, trial.json and frames.jsonl. These observations describe one scripted run. The model checks, 34 Python tests, portable C++ coordinator, Godot dashboard, PowerShell syntax checks and browser regression results are in model.txt, tests.txt, offline.txt, browser.txt and skills.txt.

## Timing and deployment

The Node benchmark measured a grid and four chains over 300 steps per material after warm-up. The p95 costs in bench.txt were 1.014 ms for practice pad, 2.992 ms for liver-like and 1.736 ms for kidney-like. These are higher than the previous release's sample. The new contact calculations add work, and the runs were not controlled for host load. The rendering optimisation affects a different path. No overall frame-rate improvement has been established.

The unsigned x64 lab MSI was installed in a fresh network-isolated Wine prefix. Wine reported a missing 32-bit rundll32 at setup. The 64-bit diagnostics passed, as did the Godot live and dashboard checks, two 40-window anatomy worker tests and CSV export. All 1,452 installed files matched the staged inventory before and after execution. Uninstall removed application files and preserved the user evidence hashes.

The 100-window Godot live test reported 45 ms p95 installed and 48 ms p95 in a separate staged-kit repeat. Both were below the 100 ms engineering target in those short tests. See staging.txt, msi.txt, wine.txt and repeat.txt. Native Windows 11 performance, W01–W04 sign-off, signing, release distribution and clinical validation remain open.
