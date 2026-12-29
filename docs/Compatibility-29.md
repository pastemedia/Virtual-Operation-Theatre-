# Omega Virtual OT 2.9 | Directional rinse and adaptive suturing

Open **Omega-Virtual-OT-2.9.html** in a desktop WebGL browser. The ZIP contains the same simulator in **evidence/dashboard.html** along with the project source and test evidence. If your browser restricts local files, run the command below from the extracted project, then open [the dashboard](http://127.0.0.1:8190/dashboard.html).

```sh
python -m http.server 8190 --bind 127.0.0.1 --directory evidence
```

The standalone page uses local models. Live SOFA and Pulse require a configured engine host. Use synthetic or de-identified data. The controls, thresholds and scores describe an engineering exercise. They have no clinical, safety or credentialing validation.

## Directional rinse and drainage

Choose a trainee slot. Expand **Scenario settings**, select **Directional rinse & drainage** under **Anatomy course** and start **Kidney** or **Liver**. Enable manual exchange to reproduce the browser example. Leave the additional layer exercise off for a first run.

1. Drag the mint tab to the guide. Hold Shears at each link until release. A simulated leak starts at link 4 on Kidney or 6 on Liver.
2. Choose Pressure pad and hold pressure until the prompt changes. Select Bipolar and hold simulated cautery to complete the seal.
3. Select Suction. Hold the suction control until the red pool is empty and haze falls to 20% or lower. The nozzle control appears in the right panel.
4. Match the swivel to −30°, 0° and +30° in sequence. Each sector accepts a 5° error. A mint guide indicates alignment. Hold the rinse button for 15 simulated ticks per sector. Release between sectors. A partial dose is retained when you stop. An off-target press records an aim miss.
5. Hold **Drain rinse** until the blue pool empties. Allow 0.5 simulated seconds for verification, then switch back to Shears, finish all nine links and release the tab. Use **End & save**.

The swivel changes spray direction independently of the wrist. Each tick adds 0.04 synthetic units, for a total of 1.8 per sweep. Drainage removes up to 0.055 per tick. Rinse and blood have separate balances. Rinsing does not increase the blood-loss signal sent to the live host. The nozzle animation and pool are simplified visual models. The nozzle has no separate rigid-body collision solver.

The three goals cover all sectors without an aiming miss, complete drainage with verification, and continuous cuts with pressure before energy. A new instructor leak requires a fresh sweep. Sector count covers the latest sweep. Fluid totals and error counts accumulate across the session.

## Adaptive suturing

Enable **Adaptive needle rotation** and choose **Suture & loop**. Match the roll slider to the mint line at each amber ring. Check depth when manual control is enabled. Place four pairs of bites. Complete the two alternating loops, pulling to the outer target at the end of each turn. Additional load checks apply when enabled.

| Level | Target radius | Roll tolerance | Depth |
|---|---:|---:|---|
| 1 | 2.5 mm | ±15° | Assisted or manual |
| 2 | 2.0 mm | ±10° | Assisted or manual |
| 3 | 1.5 mm | ±5° | Manual |

The first session starts at level 1. The next session uses the latest completed adaptive closure in that slot. Zero misses and knot slips advances one level. One or two combined errors retain the level. Three or more reduce it by one. Levels stay between 1 and 3. Partial and review-only imported runs do not set the next level. The dashboard stores up to 20 recent runs across slots.

Practice goals cover eight placements without roll errors, eight placements with no misses and at most 1 mm mean offset, and two loops without a slip. A placement can miss because of position, depth or rotation. Each attempt counts once, in that order. The exercise models a curved needle and discrete placement checks. It does not model continuous needle penetration.

## Damage and review

In ordinary **Free cut** mode, accumulated overload reduces the delay between tear increments from 10 to as few as 4 simulation ticks and increases the modeled width from 1.2 to 2 mm. Reducing traction below 13 model mm stops growth. In the scripted 90-tick test, fresh material tore 4.05 mm and previously overloaded material tore 4.95 mm for both organ presets. These values reflect synthetic parameters.

**Instructor review** compares eligible completions with matching settings, including needle level. The newest result minus the previous result gives changes in time, travel, goals and errors. Error totals include missed placements, grip retries, nozzle misses, partial cuts, premature energy and knot slips. Rotation errors already count as placement misses. The CSV adds needle level, rotation misses, sector and aim counts, rinse totals and peak tear width. JSON retains successful roll angles.

## Reproduce the checks

From the extracted source directory, run the following with Python and Node.js.

```sh
python apps/dashboard/build.py evidence rebuilt.html
node tests/precision.cjs
node tests/curriculum.cjs
node tests/progress.cjs evidence/kidney.obj
```

For browser tests on Linux, copy evidence to out/results29 in a fresh extraction. With Playwright and /usr/bin/chromium installed, run the following.

```sh
python tests/needle_browser.py
python tests/recovery_browser.py renal lavage
python tests/progress_browser.py
```

The suite includes 20 JavaScript test programs, 37 Python tests, portable CTest, PowerShell syntax and timing fixtures, and a headless Godot dashboard check. The Windows staging check verified 1,452 manifest entries and a byte-identical dashboard. Native Windows 11 and Wine timing were not run for 2.9. W01–W04 remain open.

The Linux browser test connected to the real SOFA and Pulse workers, captured 110 consecutive frames, verified the final Pulse reading and replayed the recorded incision. The adaptive example completed eight placements and both loops, earned all three goals and advanced to level 2. The rinse example includes a deliberate partial cut, premature energy and an off-target swivel press.

## Self-review

I used the explicit measurement units in 3D Slicer, SOFA's separation of mechanics and rendering, and the practice of isolating measured work in Perfetto as qualitative design references. These are review criteria, not independent ratings.

I scored the first build **7/10** for interaction clarity, model accounting and verification. The rinse marker overlapped inactive seam targets, alignment was difficult to read and fluid changes triggered unnecessary surface deformation. The revised build scores **8/10**. It hides inactive markers during clearance, draws the spray direction, reports alignment in text and separates rinse updates from tissue deformation. Remaining gaps include native Windows evidence, hardware feedback and independent validation of the exercise parameters.
