# Omega Virtual OT 1.2 | Free cutting and live anatomy

## Choose a runtime

**Offline.** Open evidence/dashboard.html on a desktop with WebGL. The single file includes the two procedural anatomy models, the prior practice scenes and recorded FEM trial. Anatomy uses local deformation and an arbitrary bleeding index. Godot's Anatomy · Browser button opens this edition.

**Live.** Use a freshly built lab kit including the 1.2 Pulse worker. Start Anatomy.cmd on Windows or run the following in a configured Linux development environment with SOFA_ROOT, OMEGA_DATA and OMEGA_BASELINE set as for the existing live tests. Rebuild out/pulse/PulseWorker against Pulse 4.4.1 first. The source archive excludes the engine runtimes and baseline.

```sh
cmake --build out/pulse --target PulseWorker
python -I -B build/scripts/anatomy.py
```

Open the printed loopback URL in a desktop browser. Keep the terminal running. Look for **Live anatomy** on the library, then choose an organ. One trial can run at a time. End the trial before changing scenarios. Stop the host with Ctrl+C. The host uses a random port, a private URL, an origin check and a per-run identifier. Leave the service on loopback and keep the URL private. If a trial stalls or is left paused for over three minutes, end it and start another. Host restarts can change the browser storage origin. Export before closing.

## Exercise

1. Drag the mint ring up to the guide and release the pointer to keep the tab locked. The earlier nine-link exercise remains available.
2. Choose **Free cut** and drag the shears across the membrane. The grasper must maintain stable traction. Each stroke samples the path at intervals up to 0.45 model mm. A run accepts up to 1,500 incision samples. Keyboard Enter in this mode makes a point cut.
3. Contact with the red branch stops the incision. Hold either recovery button. The buttons position the tip automatically. Alternatively position the tip and hold P or C. Moving away interrupts the simulated timer. These game controls have no real-world timing or energy interpretation.
4. **Back to guide** returns to the ordered seam. Free incisions remain visible but do not count as guided links. Release the tab after all nine links to complete the guided task. Standalone free exploration is recorded as partial.
5. Select **End & save**. Replay shows a sampled top view of the two tools, the drawn incision in red and the latest timestamped event. Use the slider to scrub. The path view is a reconstruction of the recorded coordinates, without a second physics run or video capture.

**Instructor review** groups up to 20 browser runs by organ with status, mode, duration, links, free stroke length and leak count. Use **Import report** to open a local anatomy JSON export under 1 MB for read-only review. Imported records are unverified and do not enter history. The instructor view is local and has no account system or remote monitoring. Never enter patient identifiers.

## Model boundaries

The updated procedural surfaces add texture, curvature and finer tessellation. Each synthetic patch half has 168 × 42 cells. Free strokes remove intersecting surface triangles using a centroid distance test in deformed coordinates. Removed triangles stay absent. The free-length metric measures traversed path, including retracing. The guided links, protected vessel and tab remain scripted features. The organs are stylized shapes. No scans or measured material constants were used.

Live steps couple the controls to a separate 748-node SOFA contact pad. Grasp displacement and shears activity map to synthetic normal indentation. The browser interpolates 187 returned surface displacements and displays tool force. Topology removal is limited to the browser membrane. The volumetric solver retains its original tetrahedra. This is a contact proxy without volumetric fracture, thermal damage or tissue-specific force calibration.

The optional Pulse worker applies a synthetic external hemorrhage action to the selected liver or left kidney compartment. Active, pressure and stopped states select fixed fixture inputs. Simulated cautery uses a contact timer and sends the stopped state when complete. Pulse supplies heart rate, respiratory rate, arterial pressures, oxygen saturation and cumulative modeled loss. The local index and Pulse mL are separate measurements. Both workers must acknowledge the same 20 ms window. The interactive clock can run more slowly than wall time. Results have no clinical or proficiency interpretation.

Engine frames are retained under out/anatomy on Linux or %LOCALAPPDATA%/Omega/VirtualOT/anatomy on Windows. Each frames.jsonl row includes the two mapped tip positions, leak state, 187 vertical offsets in micrometres, minimum element volume ratio, two normal forces and six Pulse channels. These recordings are separate from the existing Godot SQLite sessions.

## Reproduction and review

From the extracted source root with Python, Node, Chromium and Playwright installed, use the trusted evidence pages included with this build.

```sh
mkdir -p out/results12
python apps/dashboard/build.py evidence out/results12/dashboard.html
node tests/anatomy.cjs
python tests/anatomy_browser.py
python tests/dashboard_browser.py out/results12/dashboard.html /usr/bin/chromium out/results12/legacy.png
# With configured native dependencies
python tests/anatomy_live.py
python tests/bridge_browser.py
```

The offline browser tests use an intercepted test origin. The bridge test runs an actual local server. Evidence includes live.txt for the two 40-window engine trials, bridge.txt for interactive coupling, frames.jsonl and trial.json from a scripted partial liver run, plus offline.txt, browser.txt, mechanics.txt, staging.txt and tests.txt. The integrated run is a single test case. Its readings are not performance targets. Native Windows 11 qualification, signed release, independent review and W01–W04 remain open.

My subjective assessment of the initial integrated prototype was **5.5/10**, rising to **8/10** after review. I used SOFA's distinction between mechanical and visual topology and ParaView's time navigation as design references. On a two-point scale per category, incision clarity rose from 1 to 1.5, feedback from 1 to 1.5, review from 1 to 2, integration evidence from 1.5 to 2 and anatomical fidelity stayed at 1. I refined jagged edges, interpolated the contact surface, added an incision trace and import, then repeated the browser and engine checks. The score is a design judgment.

The staged Windows executables also completed both direct 40-window trials under network-isolated Wine. See evidence/wine.txt. The browser-to-host test ran on Linux. The Windows browser launch, installer and native operating system were outside this verification.
