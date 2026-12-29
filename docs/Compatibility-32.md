# Omega Virtual OT 3.2 | Progressive division and recurrent flow

Open **Omega-Virtual-OT-3.2.html** in a desktop browser with WebGL. The ZIP contains the same page at **evidence/dashboard.html**. For a local server, run the command below from the extracted project and open [the dashboard](http://127.0.0.1:8190/dashboard.html).

```sh
python -m http.server 8190 --bind 127.0.0.1 --directory evidence
```

The standalone page runs synthetic exercises. Live SOFA and Pulse require a separately configured engine host. Use synthetic data only. The controls, timing and scores have no clinical or credentialing validation.

## Run the exercise

Choose a practice slot. Expand **Scenario settings**, choose **Progressive division & recurrent flow** under **Anatomy course** and enable **Manual tool exchange**. Select **Kidney** or **Liver**. Leave other exercises off for the first attempt.

1. Drag the mint grasper to its guide. Select Shears and hold the highlighted site. Each of nine links contains six strips. At 50 simulation steps per second, a full cut takes 18 steps for Kidney or 24 for Liver. Release halfway to see the divided strips remain open. Resume on the same site. The probe can depress the sides of the opening.
2. Watch for flow after link 4 on Kidney or link 6 on Liver. Select Pressure pad and hold pressure for 30 steps. Select Bipolar and hold the seal control for 40 steps. Using energy early records a mistake.
3. Select Suction and clear the pool. After 25 clear steps, flow returns once at the same site with a 0.65 multiplier. The response timer stops on the first valid pad contact. Repeat the pressure, seal and suction sequence. Wait for verification before continuing.
4. Complete all nine links, release the grasper and finish the run. The three goals track uninterrupted division of all 54 strips, two seals without early energy and verified recovery after recurrence. A completed exercise can miss a goal.

## Review a session

Use **Import report** under **Practice history** to load **evidence/renal-recheck.json**. The example deliberately interrupts a cut and attempts early energy. Use **Previous** and **Next** to locate events, then **Replay moment** to play up to 1.5 simulation seconds on either side of a cue. Playback speed changes wall time. The top view shows sampled tool paths. The readout shows the latest recorded pressure, flow index and strip count at the playhead. The flow history retains up to 1,200 samples at five per simulation second.

Export JSON for replay. The instructor CSV includes strips_divided, recurrent_leaks and return_response_s. An empty response time means the run recorded no valid response.

## Model and evidence

The visualization removes two bridge triangles per divided strip and repositions the edges. The SOFA volume keeps its original topology. In connected mode the latest observed heart rate sets the local pulse cadence. The pressure factor moves 15% toward (systolic + 2 × diastolic) / 262 per observation, bounded between 0.55 and 1.35. This synthetic feedback scales subsequent visual flow. The standalone page generates its own signals.

The Linux bridge exercised the standard course with real workers. A separate test fed its 106 recorded Pulse observations into the recurrent course at an open site. The new course ran end to end in Chromium with standalone signals. For a repeat check, copy evidence to out/results32, install Playwright with Chromium at /usr/bin/chromium and run from the project root.

```sh
node tests/recheck.cjs out/results32/frames.jsonl
python tests/recovery_browser.py renal recheck
python tests/coaching_browser.py
python tests/progress_browser.py
```

## Windows handoff

Test-Compatibility.ps1 and Test-Installed.ps1 now capture OS build, architecture, reported display modes, driver versions, free space and local file readback. Inspect workstation.json after the installed check. A missing active mode requires review. A reported mode alone leaves rendererTested false.

Linux PowerShell fixtures exercised missing modes, driver failure, an older OS and readback cleanup. Staging verified 1,452 files, matched the standalone dashboard and rejected a changed inventory. The unsigned preflight does not establish installation, GPU operation or timing on a Windows workstation. W01–W04 remain open pending native Windows 11 evidence.

## Self-review

I used SOFA's separation of model and rendering and Perfetto's time-aligned event inspection as qualitative benchmarks. I rated the initial implementation **7/10** for engineering readiness. It replaced mesh index buffers as cuts progressed and relied on fixed observations for the new pressure test. The revision reuses buffers, skips unchanged strip geometry and checks each recorded Pulse observation against the predicted flow. I rate the revision **8/10**. Native performance and a connected full recurrent exercise still need measurement.
