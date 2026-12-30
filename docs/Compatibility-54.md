# Omega Virtual OT 5.4 | Assessed organ cases

Open the standalone HTML or the ZIP's `evidence/dashboard.html` in a WebGL browser. Choose the trainee slot and model. Select **Start assessed case** for a fixed route. **Start continuous procedure** retains the earlier practice mode.

| Model | Three zones in order | Clip pairs at links | Scheduled leak after link |
| --- | --- | --- | --- |
| Kidney | Lateral exposure, curved vessel bed, medial margin | 3, 6 | 3 |
| Liver | Left margin, central vessel bed, right margin | 2, 5, 8 | 6 |

## Controls

1. Select the three requested landmarks and begin release. Drag the mint tab to the traction guide. Reposition it at each new zone.
2. Use the probe on the next marker. Hold at 1 model mm for the surface and 2.5 for the deep layer. Each hold needs 20 consecutive simulation ticks.
3. At a vessel marker, select the clip applier. Set the displayed jaw angle within five degrees. Hold each mint ring for 25 ticks and keep traction through the 15-tick flow check. Use shears on the marker. An unsecured attempt is blocked and recorded.
4. At the simulated leak, hold the pressure control until flow stops. Hold suction to clear the pool and wait for the half-second field check. The clock uses 50 ticks per simulated second. Instructor events are disabled in assessed mode to keep the scheduled challenge consistent.
5. After the ninth cut, tap the grasper to release. Follow the four guided needle arcs on the retained opening and finish two loops in opposite directions. Choose **End & save** to review the result.

Offline, end and save between passes to pause closure. Select the same slot and organ and choose **Resume saved closure**. This uses the latest compatible continuous case for that slot and organ. An active bleed, unresolved injury, inconsistent cut history or live session prevents resumption. Browser storage is local and limited to recent runs. Export the JSON for durable review.

## How the score works

Each skill starts at 20. Deductions stop at zero. The total stays incomplete until the case is finished and its ordered cut, clip and recovery records pass consistency checks. These checks cannot establish the authenticity of an imported file.

| Skill | Deductions in points |
| --- | --- |
| Identification | 5 per highlight and 3 per attempt beyond three |
| Dissection | 2 per depth error, interruption or slip, 4 per early cut and 3 per off-target cut |
| Vessel control | 5 per unsecured attempt and 2 per clip error, jaw angle error or interrupted hold |
| Leak recovery | 5 per additional unintended leak, plus twice the spill index rounded up to a maximum spill penalty of 10 |
| Direct closure | 2 per retry |

The scheduled leak has no automatic penalty. Clearance time measures simulated seconds from leak onset to verified clearance. It is shown separately from the grade. Use **Export JSON** for per-link ticks, clip positions, events, repair paths and stage scores. Instructor CSV includes the organ, total and clearance time.

## Verification

From the extracted source root run the following commands.

```sh
python apps/dashboard/build.py evidence rebuilt.html
node tests/procedure54.cjs
python tests/verify_assessed.py evidence
```

The Node test exercises both models and seven inconsistent histories per organ. The Python verifier independently checks the two bundled scripted runs against their events and CSV. Kidney earned 95 after one intentionally blocked cut. Liver earned 100. These are software fixtures.

For fresh Linux browser runs with Python Playwright and Chromium installed at `/usr/bin/chromium`, copy the evidence folder to `out/results54`, rebuild its dashboard, then run `python tests/assessed_browser.py`, `python tests/score_browser.py` and `python tests/verify_assessed.py`. Recorded timings vary with rendering speed.

## Scope and review

The phantoms, vessel paths, circulation display and scoring rules are synthetic. This version does not model a complete clinical operation or establish clinical competence. The standalone runs use demo signals. Linux engine regressions and unsigned staging checks do not establish native Windows 11 compatibility. W01–W04 still require evidence from the target workstation.

Engineering self-review used the discrete tasks in Fundamentals of Laparoscopic Surgery and the ordered event traces in Perfetto as qualitative references. The first version scored 7/10 for reviewability because matching totals could hide an inconsistent sequence and the report omitted deduction reasons. The revised version scores 8/10 after adding timeline checks, deduction details and independent export verification. These are internal judgments. External assessor agreement and native workstation validation remain open.
