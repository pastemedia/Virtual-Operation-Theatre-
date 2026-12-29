# Omega Virtual OT 2.0 | Two-hand dissection

Use this synthetic engineering prototype to explore instrument coordination, layer separation and monitor events. Its anatomical shapes, response curves and scoring have no clinical or credentialing validation.

## Open the simulator

Download **Omega-Virtual-OT-2.0.html** and open it in a desktop WebGL browser, or extract the source ZIP and open **evidence/dashboard.html**. The pages are identical. The offline page uses local models and illustrative monitor signals. Real SOFA and Pulse workers require the separate configured host. The source archive excludes the unsigned installer and vendor engine binaries.

Managed browsers may restrict file navigation. For a local web launch, place just the downloaded HTML in an empty directory. Run the following there if Python is available.

```sh
python -m http.server 8190 --bind 127.0.0.1
```

Open [the local simulator](http://127.0.0.1:8190/Omega-Virtual-OT-2.0.html). Press Ctrl+C in the terminal when finished. Browser history is local to the launch address and profile. Export reports before changing either.

## Run the coordinated drill

1. Expand **Scenario settings**. Check **Two-hand dissection** and choose **Leak response** under **Offline monitor drill**. Start **Kidney** for a curved seam or **Liver** for a straight seam.
2. Drag the mint tab into the white guide. The left grasper locks in place. The guide moves after the third and sixth cuts. Drag the tab again each time. A click without movement releases it.
3. Select **Soft probe** for the right tool. Set travel to at least 1 model mm and hold the blue target for 0.4 simulated seconds. The two membrane edges spread as the connecting band narrows. Releasing early or losing alignment resets unfinished progress.
4. When the target turns amber, switch to **Shears** and click it. The link disappears and the underlying branch becomes visible. Only the raised red vessel participates in the contact model. The deeper branches are visual landmarks. This guided exercise disables free cutting.
5. A leak starts at link three by default in this monitor drill. A specified leak schedule takes precedence. Observe the numeric pressure, heart rate trend and alerts. Acknowledge each alert by name. Use the simulator's on-screen hold controls to stop the synthetic flow. With **Manual tool exchange** enabled, select the matching instrument first. Suction removes pooled fluid separately. The two-leak exercise also requires the pool to be cleared.
6. After nine links, click the mint tab to release it. Choose **End & save**. Export the JSON report, or choose **Instructor review** and export the course CSV.

For simultaneous keyboard movement, use WASD for the left tool and arrows for the right. E toggles grasp. Hold Enter with the probe selected or press Enter with shears. Space pauses. Focus the exercise surface before using shortcuts. The simulator checks the two positions together at 50 simulation steps per second. It supports a locked left grip without requiring two physical controllers.

### What the measurements mean

- **layers_opened** counts completed separations. **paired_seconds** sums time with the grip aligned and probe actively separating the target, including partial attempts. Nine uninterrupted holds total 3.6 simulated seconds. **probe_seconds** separately measures contact with intact membrane, which excludes the opening gap.
- **early_cuts** counts attempts to cut a correctly targeted link while its layer remains attached. These attempts appear in the review flags. **peak_response** ranges from zero to one and measures the peak offline leak effect.
- The leak effect rises over two simulated seconds of active flow and recedes over four seconds from maximum after control. It changes demo pressure, heart rate and respiratory rate. The separate cumulative loss index can still affect baseline readings. The software flags systolic pressure below 90, heart rate at least 110 and saturation below 92%. These are exercise inputs. Acknowledgement records a response time and leaves active conditions visible.
- The live host disables the scripted monitor selector. It uses returned Pulse samples. The separation mechanic remains local, with no biomechanical calibration of the new branches or probe forces.

## Verification

The **evidence** directory in the ZIP contains the logs and session exports.

- **dissection.txt**, **dissection.json** and **review.csv** record a completed kidney run with nine opened layers, nine cuts, 3.6 seconds of paired contact, zero early cuts and two acknowledged alerts. **complication.png** shows the leak. **dissection.png** shows the next traction adjustment.
- **model.txt** covers both organ presets, interrupted separation, premature cutting, pressure and rate alerts, recovery, motion limits, fracture and previous exercise mechanics. **tests.txt** covers 34 Python tests, the portable C++ coordinator, PowerShell syntax and a Godot dashboard check. The browser suite used local Playwright fixtures and a separate loopback host.
- **bridge.txt**, **trial.json** and **frames.jsonl** cover 114 consecutive Linux SOFA and Pulse frames. The 12 saved trend rows and the last observation matched the worker log. The free-cut check recorded 487 removed mesh faces and 2.40 mL of synthetic loss at sealing. This was a separate live trial.
- **staging.txt** covers 1,452 Windows kit file hashes and a byte comparison of the staged dashboard. No native Windows 11 host was available. No 2.0 MSI installation or uninstall was tested.

### Timing results

| Staged Windows kit in Wine | p50 ms | p95 ms | p99 ms | Wall time |
|---|---:|---:|---:|---:|
| Isolated | 27 | 42 | 83 | 2.907 s |
| Two theatre views sharing CPUs | 41 | 130 | 159 | 5.627 s |
| Two theatre views on separate CPUs | 27 | 77 | 111 | 3.479 s |

The shared run missed the latency goal. Both theatre views rendered their static scope just once while the room redrew 170 and 174 times during the shared run and 79 and 80 times during the separate run. These counts cover different process lifetimes. All three runs took longer than the simulated duration.

Each trial spans 100 windows and two simulated seconds. The p95 engineering goal is below 100 ms. **repeat.txt** and **loaded.txt** are Wine results on Linux with a quota of four CPUs. The shared test permits processors 0–4 for both Chromium and Wine. The separate test restricts the two browsers to 0–1 and the Wine launch to 2–3. Processor allocation is a test setting only.

The room now renders the scope into a 384 × 240 WebGL texture. Offline static anatomy can reuse the texture while the room clock advances. Active wounds and live engine data trigger refreshes. The main exercise view keeps its separate adaptive resolution controls. A short run cannot establish sustained real-time performance or isolate the effect of this change from host load.

### Windows acceptance

**build/scripts/Test-Installed.ps1** now calls **Measure-LiveTiming.ps1** for each of two native transfer trials. Preserve both scripts together. The report in **live-host.json** retains the two sessions' median, p95, p99 and wall times plus a combined target flag. Functional checks can still pass when the timing goal is missed. **windows.txt** shows parser tests and application to a real Wine log.

On a native Windows 11 x64 host, collect the compatibility report with **Test-Compatibility.ps1**. Use the signed package, certificate, trusted package and inventory hashes, and disconnected standard-user test environment specified by **Test-Installed.ps1**. Review both timing records, GPU and OS details, worker shutdown, session journals and the W01–W04 checklist. Repeat under concurrent load and test clean install, upgrade and removal. Until that evidence is available, Windows qualification and release approval remain open.

### Rebuild from source

Run these checks from the extracted project directory. Python, Node.js and PowerShell are needed for the commands below.

```sh
python apps/dashboard/build.py evidence rebuilt.html
node tests/dissection.cjs
node tests/interaction.cjs
pwsh -NoProfile -File tests/live_timing.ps1
```

For the full browser drill, create **out/results20**, build the page to **out/results20/dashboard.html** and run **python tests/dissection_browser.py** with Playwright and Chromium at **/usr/bin/chromium**. **tests/load_browser.py** requires a prepared Wine environment and a staged Windows kit. **tests/bridge_browser.py** requires a separate live SOFA and Pulse host configuration.

## Self-review

I used 3D Slicer's explicit control states, SOFA's separation of mechanics from visualization and ParaView's trace inspection as qualitative benchmarks. The scores compare my first 2.0 integration with the revised build. They are subjective engineering ratings.

| Area, up to two points | First | Revised | Evidence and limitation |
|---|---:|---:|---|
| Layer interaction and motion | 1 | 1.5 | Two organ presets and interrupted holds tested. Geometry remains synthetic. |
| Guidance and alerts | 1 | 1.5 | White grip guide, visible simultaneous alerts and named acknowledgement. No clinical testing. |
| Assessment | 1.5 | 2 | The complete browser drill verifies the JSON and CSV values. |
| Performance evidence | 1 | 1.5 | Scope reuse, separate CPU workloads and isolated timing checked. Sustained pacing remains open. |
| Windows readiness | 1 | 1 | Timing validation improved. Native testing is outstanding. |
| **Total** | **5.5/10** | **7.5/10** | |
