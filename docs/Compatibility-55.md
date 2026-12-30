# Omega Virtual OT 5.5 | Emergency response

Open the standalone HTML or `evidence/dashboard.html` in a WebGL browser. Choose a trainee slot and the kidney or liver model, then **Open emergency drill**. The participant and instructor share the same screen. This drill is offline only. The live host hides it to keep simulated changes separate from Pulse measurements.

## Run a drill

1. Select **Start emergency** in the instructor panel. The response timer starts at the first leak. **Pause** freezes the simulation and disables the scenario buttons.
2. Choose **Request support** or **Continue alone**. Each deferral is recorded. Support initiates recovery of the demo oxygen signal. Acknowledging a monitor alert leaves the underlying condition unchanged.
3. Hold the simulator's pressure button until the active leak stops. Hold suction to clear the pool. Either action can precede the support request. Watch the field for a secondary leak.
4. The instructor can choose **Add secondary leak** before clearance. The simulator also escalates automatically if support is still pending or the initial leak is active at eight simulated seconds. These triggers queue a single recurrence. It opens at a second location two simulated seconds after both escalation and initial control. Repeat the control and clearance exercise.
5. Wait for the clear field, support request and recovery of both demo response variables. The simulator requires another 100 consecutive stable ticks. Choose **End & save** to see the timeline. Ending early leaves the score incomplete.

All timing uses the 50 Hz simulation clock. Rendering speed can affect the elapsed wall time. The synthetic loss response depends on the flow index and changes heart rate, breathing rate and blood pressure. Oxygen saturation follows a separate bounded response. These are arbitrary software fixtures with no clinical meaning.

## Review and scoring

The maximum is 100 points with a floor of zero. Each of the following deductions is independent.

| Recorded action | Points lost |
| --- | ---: |
| Continue alone | 10 per selection, up to ten selections |
| Support requested after five seconds | 10 |
| First leak controlled after eight seconds | 15 |
| Secondary leak controlled more than eight seconds after its onset | 10 |

Instructor escalation carries no automatic deduction. Emergency results appear separately from completed procedures. **Instructor review** exports CSV with status, support time, first control time, escalation source, elapsed time to stable completion and score. **Export JSON** preserves the underlying ticks, decisions, monitor samples and controls. The report checks event order and recomputes the grade before displaying a saved result. Imported runs remain unverified.

## Reproduce the evidence

From the extracted source directory run the following commands.

```sh
python apps/dashboard/build.py evidence rebuilt.html
node tests/emergency.cjs
python tests/verify_emergency.py evidence
```

The Node test exercises prompt response, instructor escalation, delayed response and delayed support on both models. It also checks incomplete and inconsistent records. The independent Python check compares both browser exports to their event timelines and instructor CSV.

For fresh Linux browser evidence, install Python Playwright and Chromium at `/usr/bin/chromium`, create `out/results55`, build the dashboard there using `python apps/dashboard/build.py evidence out/results55/dashboard.html`, then run `python tests/emergency_browser.py` and `python tests/verify_emergency.py`. Hardware-dependent input timing may change the score or trigger escalation.

## Review and limits

The internal engineering review used TeamSTEPPS simulation debriefs as a reference for recording team decisions and Perfetto timelines for checking event order. The initial version scored 7/10 for reviewability because it trusted the cached score and mixed emergency runs into practice totals. The revision scored 8/10 after adding score recomputation, separate counts and independent timeline checks. These are subjective engineering ratings. External evaluator agreement, clinical validity and native Windows 11 qualification remain open. Linux regressions and unsigned installer preflight cannot close W01–W04.
