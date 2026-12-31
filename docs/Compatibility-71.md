# Omega Virtual OT 7.1 — Cardiothoracic Off-Pump CABG (12th Specialty) & Printable 12-Specialty Competency Transcript

## Overview

Version **7.1.0** completes the **12-Specialty / 36-Clinical-Case** milestone with a balanced 6×2 competency curriculum grid and introduces two major clinical training capabilities:

1. **Procedure #12 — Cardiothoracic Surgery: Off-Pump Coronary Artery Bypass Grafting (`cabg`)**
   - **3 Clinical Scenarios** (`apps/theatre/core/cabg.js`):
     - `proximal_lad_stenosis` — Proximal 95% LAD Critical Stenosis (Standard Off-Pump OPCAB).
     - `left_main_triple_vessel` — Left Main Equivalent Triple-Vessel CAD (Borderline EF, elevated ST baseline).
     - `calcified_intramyocardial_lad` — Heavily Calcified Intramyocardial LAD (Reduced exposure speed, tighter TTFM flow envelope).
   - **Pre-Op LAO Cranial Coronary Angiography (`apps/theatre/core/ct_slices.js`)**: Renders JL4 catheter engagement, Left Main, LCx, focal proximal LAD critical stenosis, 1st diagonal branch, and planned pedicled LIMA bypass trajectory.
   - **Live 3D Beating-Heart Myocardium & Octopus Stabilizer (`apps/theatre/scene.js`)**: Synchronizes anterior myocardial contractility to live cardiac pulse phase and visibly dampens excursion once the Octopus suction stabilizer is locked flanking mid-LAD.
   - **6 Operative Phases & Microsurgical Instrument Tray**:
     1. Cardiothoracic WHO Time-Out (`briefing`)
     2. Epicardial Mid-LAD Exposure (`epicardial_exposure`) — Micro-Dissector / Beaver `[1]`
     3. Proximal Silastic Snare & 6 mm LAD Arteriotomy (`lad_arteriotomy`) — Potts Micro-Scissors & Snare `[2]`
     4. CO₂ Blower-Mister & 1.75 mm Intracoronary Shunt Seating (`shunt_prep`) — CO₂ Blower / IC Shunt `[3]` + **LIMA Free-Flow & LAD Safety View** gate
     5. 6-Bite Continuous 8-0 Prolene Parachute Anastomosis (`lima_anastomosis`) — 8-0 Prolene Castaneda `[4]`
     6. Transit-Time Flowmetry Verification (`ttfm_verify`) — Verify TTFM Graft Flow (≥ 40 mL/min, PI < 2.0, diastolic dominance, ECG ST normalization)
   - **Critical Safety Guardrails (`apps/theatre/core/osats.js`)**:
     - Blocks premature 8-0 Prolene bites prior to LIMA Free-Flow & LAD Safety View confirmation.
     - Left Ventricular Free-Wall / 1st Diagonal laceration caps OSATS composite score at `<= 30` (`Remediation Required`) and triggers high-pressure epicardial hemorrhage (tamponade via Surgicel Pack `[6]`).
     - Left Phrenic Nerve / LIMA Pedicle injury caps OSATS composite score at `<= 34` (`Remediation Required`).
   - **OSCE Station 9 (`osce_cardiac_cabg`) & Attending Benchmark Replay**: Added to `apps/theatre/core/exam.js` and `apps/theatre/core/replay.js`.

2. **Printable 12-Specialty ACGME/OSATS Competency Transcript (`GET /api/transcript`)**
   - Server-rendered print/PDF HTML competency transcript (`build/scripts/theatre_server.py`) supporting cohort-wide or single-trainee filtering (`?surgeon_id=...`), displaying curriculum readiness %, autonomous specialty count (`N / 12`), completed cases, mean OSATS score, full 12-specialty entrustment matrix (`Autonomous` / `Indirect Supervision` / `Direct Supervision` / `Not Started`), safety view rate, mean EBL, and recent signed cases.
   - Accessible directly via **Print Transcript** inside **Surgeon Log & Curriculum** (`apps/theatre/index.html`, `apps/theatre/app.js`), with an automatic offline fallback when running the standalone HTML bundle.

## Verification

- `npm run test:core` — runs all 17 Node deterministic engine suites including `tests/cabg71.cjs`.
- `python3 -m unittest tests/test_theatre_server.py ...` — verifies v7.1.0 API status (12 procedures), CABG operative note HTML, and `GET /api/transcript` HTML generation.
- `python3 tests/theatre_v6_browser.py` — full 12-specialty headless Chromium WebGL E2E walkthrough including CABG coronary angiogram, beating-heart TTFM sign-off, 100% Autonomous (12/12 Specialties) 6×2 grid, and `/api/transcript` verification.

## Clinical Disclaimer

All anatomical geometries, coronary hemodynamics, TTFM measurements, and OSATS/STS rubrics are synthetic training simulations and have no clinical validation or credentialing approval.
