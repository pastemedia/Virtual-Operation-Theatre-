# Omega Virtual OT 1.0 RC

This engineering release combines the synthetic exercises from 0.7–0.9. It provides no patient model validation, clinical assessment or proficiency score.

## Offline practice

Open **evidence/dashboard.html** in a desktop browser. The standalone HTML contains both models, trial data and Three.js. Use a keyboard and enable WebGL for depth or replay. Click inside the exercise if the keyboard focus moves.

| Scenario | Controls | Saved measurements |
|---|---|---|
| Depth and transfer | WASD and arrows move the tips. Q/Z and U/J change height. Hold E and Enter to grip. Drag to orbit, scroll to zoom, C for section, Space to pause. | Simulated time, path length for each tip, blocked movement episodes, final placements and peak pad indentation |
| Two-hand alignment | WASD and E control the left tip. Arrows and Enter control the right. Dwell on each pair for 0.2 s and release at the bottom. | Time, paths, blocks, final placements and aligned pairs |
| Force and deformation | Play or scrub a two-second trial. Drag to inspect the recorded surface. | Read-only SOFA and independent Pulse measurements from 0.9. Replay creates no practice entry. |

**End & save** opens the report. Export JSON for a permanent copy. Movement totals use every physics step, with coordinates in mm. The chart projects X and Z. The JSON samples begin at 10 Hz and are thinned by half at 1,200 points. A blocked episode begins when either tip enters a blocked state. Both tips must clear before another episode begins. Time reflects simulated steps, which may lag wall time. A saved exercise can have zero placements.

Up to 20 sessions share a browser storage key. A run is marked interrupted until ended. Checkpoints occur at startup, every five simulated seconds and on page exit when available. An abrupt shutdown may lose recent steps. Browser policies for local files, private windows, clearing storage and moving the file may affect retention. Use one tab at a time. Export before closing when storage is unavailable.

## Live desktop

Build and stage the full runtime following [Windows.md](Windows.md). Open **Dashboard.cmd** in that kit. On configured Linux systems set OMEGA_PYTHON to the absolute interpreter path and run `godot --path apps/godot dashboard.tscn`. Launch one exercise at a time. Depth practice runs locally without a desktop journal. Live transfer and live FEM write to the existing SQLite recording system. Close the exercise and click **Refresh**. The dashboard lists the 30 most recently modified journals. **Export all CSV** replaces sessions.csv under %LOCALAPPDATA%/Omega/VirtualOT on Windows or out on Linux.

The summary reads schemas 4 and 5. It checks the session identifier and 20 ms window progression. Pause and resume consume command IDs without advancing time. The report gives the final placement count or the maximum individual tip force in synthetic newtons. Worker p95 excludes database commit and rendering. Incomplete runs remain labelled. Use verify_live.py and verify_fem.py for independent qualification checks. Summary rows alone cannot establish correctness.

## Rebuild and test

From the extracted package root, use the supplied trusted evidence files as inputs. The browser build embeds executable scene code.

```sh
python apps/dashboard/build.py evidence dashboard.html
python tests/dashboard_browser.py dashboard.html /usr/bin/chromium library.png
python -m unittest discover -s tests
```

The Playwright test serves the packaged bytes through an intercepted local test origin, aborting other requests. It checks keyboard motion, stationary endpoints, JSON downloads, history after reload, interrupted runs and replay isolation. Direct opening behaviour depends on local browser policy. See evidence/browser.txt and evidence/tests.txt. The earlier [FEM evidence](Compatibility-09.md) describes the source trial.

## Deployment decision

The Wine rehearsal uses a distinct unsigned lab MSI. See evidence/msi.txt and evidence/wine.txt. The source archive contains build scripts and evidence. It excludes vendor binaries, patient baseline files and the lab installer. No signed installer has been produced. Native Windows 11, independent review and W01–W04 are open. Follow [the Windows gates](Windows.md) and [installed checks](Compatibility-05.md). Test-Installed.ps1 now requires the dashboard to find the freshly verified FEM session. Only syntax was checked here for that PowerShell workflow.

## Self-review

I used the Godot Project Manager's single-screen launch workflow, ParaView's explicit separation of data inspection and manipulation, and the Windows Installer lifecycle as design benchmarks. My subjective rating for this release brief rose from **4/10 to 8/10**. Scenario access improved from 0.5 to 2, mode clarity from 1.5 to 2, practice history from 0 to 1.5, report usability from 1 to 1.5 and deployment readiness stayed at 1 out of 2. The review led to corrected pause handling, explicit endpoint markers, cleaner previews and an installed history check. Separate desktop and browser histories, browser storage limitations and pending native qualification constrain the score.
