# Omega Virtual OT 2.1 | Anatomy sections and instructor events

Download **Omega-Virtual-OT-2.1.html** and open it in a desktop WebGL browser. The extracted ZIP includes the same page at **evidence/dashboard.html**. The standalone page uses synthetic data. The optional live host needs separately provisioned SOFA and Pulse workers. The archive excludes the engine binaries and Windows installer.

If your browser restricts local files, place the downloaded HTML alone in an empty folder. From that folder run the following command with Python installed.

```sh
python -m http.server 8190 --bind 127.0.0.1
```

Open [the local simulator](http://127.0.0.1:8190/Omega-Virtual-OT-2.1.html). Stop the server with Ctrl+C. Export sessions before changing the browser profile or launch address.

## Inspect a section

Select **Kidney** or **Liver**, choose **Inspect anatomy** and check **Cross section**. Inspection pauses the exercise and restores the previous pause state on return. Change the angle to rotate the organ and move the plane offset to explore its interior. Uncheck the box to return to the 3D view.

The display intersects the current organ triangles with a plane parallel to the screen. The offset is measured along the viewing axis relative to the model pivot. Each grid square spans 5 model mm. The scale bar spans 10. Rose represents organ tissue, gold marks collecting structures and ducts, and red or blue marks vessels. A feature appears only where the plane forms a closed contour. Open ends, tangencies and minor branches may disappear. This is a synthetic mesh section with no patient images or validated anatomical dimensions.

## Read the instrument indicators

In the exercise view, the lower strip reports the projected shaft clearance, load index and damage percentage. The clearance subtracts 2.24 model mm for the two shafts. Tip contact, shaft contact or a blocked move replaces the clearance reading when relevant. **Block shaft overlap** in Scenario settings enables motion rejection.

The load index combines a nonlinear traction term with the probe indentation. Above 15 model mm of pull, overload accumulates according to excess travel and elapsed simulation time. The resulting bounded damage variable reduces elastic stiffness and increases displacement under the same traction. Releasing the tab allows recoil. Damage persists until a new session. Pulls above 18 mm can release the grip before another step is recorded.

These values describe the local model. The load index has no physical force unit and produces no hardware haptic feedback. The damage percentage is an exercise variable. It cannot estimate injury.

## Run a local instructor scenario

In an offline anatomy session, scroll below the right-hand statistics and expand **Instructor events**. These controls share the trainee's screen. They are unavailable in the live engine mode. Use **Baseline** in the monitor settings to isolate the instructor event.

| Control | What changes | When the event ends |
|---|---|---|
| Leak | A synthetic leak opens on the raised vessel. | The exercise records flow control. |
| Oxygen dip | Demo saturation falls and recovers over 10 simulated seconds. | The timed effect ends. |
| Combined | A leak starts with the oxygen dip. Demo pressure, heart rate and respiratory rate also respond to the leak. | The dip has ended and the leak is controlled. |

Only one instructor event runs at a time. The limit is 50 per session. A new leak cannot replace one that is active or awaiting required clearance. Pause freezes the simulation. The event can end before all readings have recovered. Alerts retain independent onset, acknowledgement and recovery times.

Choose **End & save** for JSON, or use **Instructor review** to export the course CSV. JSON includes each action's type and simulated start and end times. An unfinished event has a null end time. The CSV includes peak load index, damage percentage, seconds above the traction threshold, instructor event count and section activations. The sample CSV is a partial exercise devoted to testing the event controls.

## Reproduction

From the extracted project directory, use Python, Node.js and PowerShell for these checks.

```sh
python apps/dashboard/build.py evidence rebuilt.html
node tests/events.cjs
node tests/dissection.cjs
pwsh -NoProfile -File tests/live_timing.ps1
```

For browser checks, create **out/results21**, build the page there as **dashboard.html** and run **python tests/events_browser.py**. This needs Playwright and Chromium at **/usr/bin/chromium**. The separate **bridge_browser.py** check requires the configured Linux engine environment. For the Wine comparison, **tests/load_browser.py** takes a staged kit directory and requires the configured Wine loader.

## Evidence

The ZIP's **evidence** folder contains the following results.

- **model.txt** covers mesh intersections with known vertices, both organ presets, progressive damage, release and recoil, event interlocks and regression checks for earlier exercises.
- **events.txt**, **events.json** and **review.csv** show a kidney section, a combined event, three acknowledged alerts, recovery and export. The first view at −4 mm intersected only the organ body. Moving the starting plane to +4.5 mm exposed seven contours in the kidney example. The test changes both depth and angle and checks that the simulation remains paused.
- **bridge.txt**, **frames.jsonl** and **trial.json** cover 116 consecutive SOFA and Pulse frames on Linux. The instructor panel was hidden and direct injection rejected. All 12 exported trend rows and the final observation matched Pulse. The trial recorded 493 removed mesh faces during free cutting and 2.36 mL synthetic loss at sealing.
- **tests.txt** records 34 passing Python tests, the C++ coordinator check, PowerShell parsing and a 30-row Godot dashboard check. **theatre.txt** covers room switching, pause, traction tearing and manual needle placement. Browser checks used local Playwright fixtures and the loopback host.
- **staging.txt** records 1,452 Windows kit files verified against the staged manifest and a byte match of the dashboard. **windows.txt** records timing parser tests and PowerShell syntax checks.

### Deployment and self-review

The native acceptance script **build/scripts/Test-Installed.ps1** now accepts **-TrialCount** from 2 to 20, defaulting to two. The host report retains the first pair's **bothBelow100ms** flag and records **allBelow100ms** across the requested trials. Each trial starts a new Godot process. A continuous soak test is still needed.

The available system was Linux. Windows 11 x64 qualification, W01–W04 approval, signed installation, upgrade and removal remain open. Run the compatibility and installed-package checks on native hardware with the intended GPU and drivers, preserving both the logs and package inventory. Clinical evaluation is outside these checks.

I used 3D Slicer's section controls, SOFA's model and rendering separation and ParaView's trace inspection as qualitative references. These are subjective ratings of the first and revised 2.1 implementations.

| Area, two points each | First | Revised | Review finding |
|---|---:|---:|---|
| Anatomy inspection | 1 | 1.5 | Adjusted initial depth, moved the scale clear of the organ and hid irrelevant controls. Closed contours only. |
| Mechanical feedback | 1 | 1.5 | Verified dose accumulation, softening and recoil for both presets. No physical calibration. |
| Instructor controls and recording | 1.5 | 2 | Checked pause, event overlap, three alarms, export and rejection on a live connection. |
| Performance checks | 1 | 1.5 | Tested three workloads and reduced passive redraws. Sustained performance remains unqualified. |
| Native deployment | 1 | 1 | Repeated trial support added. No native execution. |
| **Total** | **5.5/10** | **7.5/10** | |

### Windows-engine timing under Wine

| Workload | p50 ms | p95 ms | p99 ms | Wall time |
|---|---:|---:|---:|---:|
| Isolated | 27 | 55 | 68 | 3.165 s |
| Two theatre views sharing CPUs | 21 | 75 | 127 | 3.470 s |
| Two theatre views with separate CPU sets | 20 | 38 | 48 | 2.373 s |

Each run covered 100 response windows and two simulated seconds. All met the engineering goal of p95 below 100 ms. All took longer than two seconds of wall time. **repeat.txt** and **loaded.txt** contain the measurements and post-run inventory checks.

Passive theatre views now wait at least 650 ms between automatic redraws and check the monitor clock every 20 simulation ticks. Direct controls, active leaks and live frames bypass this limit. The wall display can update less frequently. In the shared run, the two rooms redrew 29 and 28 times during the Godot process and each static scope rendered once. The two Chromium instances used SwiftShader. The Linux host exposed five logical CPUs under a four-CPU quota. The separate run assigned CPUs 0–1 to browsers and 2–3 to the Wine launch. These are single short comparisons, with no guarantee of repeatability or fixed speedup.
