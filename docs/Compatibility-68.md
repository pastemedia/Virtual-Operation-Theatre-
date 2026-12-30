# Omega Virtual OT 6.8 — Emergency Burr Hole Craniotomy (Acute EDH), Clinical Reference Modal & SQLite Scenario Management

## Overview
Omega Virtual OT 6.8 adds **Procedure #9 — Neurosurgery: Emergency Burr Hole Craniotomy & Acute Epidural Hematoma (EDH) Evacuation** (bringing the workstation to **9 surgical specialties / 27 clinical cases**), a live **Clinical Anatomy Reference & Keyboard Shortcuts Modal (`Ref (?)`)**, **SQLite Custom OSCE Scenario Deletion (`DELETE /api/scenarios/<id>`)**, a **3×3 9-Specialty Competency Curriculum Grid**, and a 3rd multi-station board exam (**Acute Care & Neurotrauma Board Circuit**).

## Clinical Cases (`apps/theatre/core/craniotomy.js`)
1. **Acute Temporal Epidural Hematoma (Lucid Interval)** (`temporal_edh_lucid`) — 26M blunt right temporal trauma, GCS 9, 48 mL biconvex lentiform EDH, 9 mm midline shift, ICP 34 mmHg, Cushing's reflex (HR 56, BP 174/96).
2. **Expanding EDH w/ Uncal Herniation & Cushing Triad** (`high_icp_herniation`) — 38F motorcycle crash, GCS 6, blown 7.0 mm right pupil, 66 mL EDH, 13 mm midline shift, ICP 44 mmHg.
3. **Fronto-Parietal EDH Adjacent to Superior Sagittal Sinus** (`sinus_adjacent_edh`) — 51M scaffolding fall, 56 mL high parietal-temporal EDH tightly apposed to the Superior Sagittal Sinus.

## Operative Sequence & Safety Gates
1. **Neurotrauma WHO Time-Out** + **Non-Contrast Traumatic Head CT** review (biconvex hyperdense EDH, shifted falx, effaced ipsilateral ventricle, pterion fracture).
2. **Pterion Scalp & Pericranium Exposure** — Lock Weitlaner retractor (`autoRetractOptimal()` / `WASD+G`) and clear 3 pericranial zones with **Periosteal Elevator [1]**.
3. **Perforator Burr Hole Craniotomy** — Drill 3 concentric pterional passes with **Perforator Drill [2]** while staying clear of the **Superior Sagittal Sinus** (score cap 28) and **Temporal Cortex Plunge** margin (score cap 35). Triggers acute partial ICP decompression.
4. **Epidural Clot Evacuation** — Aspirate 3 hematoma quadrants with **Frazier Suction [3]**, normalizing ICP (`< 15 mmHg`), midline shift (`< 2 mm`), pupil size (`3.0–3.5 mm`), and Cushing's reflex.
5. **Middle Meningeal Artery (MMA) Bipolar Hemostasis & Cranial Hemostasis Safety View** — Coagulate all 3 lacerated MMA branches with **Bipolar Forceps [4]**, then confirm **Cranial Hemostasis Safety View** (blocks premature dural tack-up sutures).
6. **4-0 Nurolon Dural Tack-Up Sutures & ICP Verification** — Place 3 tenting sutures (`shears` [5]) around the craniotomy margin and verify final ICP/CPP decompression (`Verify ICP Decompression`).

## Workstation Upgrades in 6.8
- **Clinical Reference & Keyboard Shortcuts (`Ref (?)` / `?` key)**: Displays active procedure anatomical landmarks, Critical Safety View criteria, hazard rescue protocols, and full bimanual key bindings.
- **SQLite Custom OSCE Scenario Deletion**: `DELETE /api/scenarios/<id>` with inline **Delete** button on custom scenarios inside the OSCE Exam Builder.
- **Acute Care & Neurotrauma Board Circuit**: 3-station blind exam (`Tube Thoracostomy → Surgical Cricothyroidotomy → Burr Hole Craniotomy`).

## Verification
- `python3 build/scripts/build_theatre.py`
- `npm run test:core` (includes `tests/craniotomy68.cjs`)
- `python3 -m unittest tests/test_theatre_server.py ...` (covers `DELETE /api/scenarios/<id>` and craniotomy operative notes)
- `python3 tests/theatre_v6_browser.py` (9-specialty headless Chromium WebGL E2E + `100% Autonomous (9/9 Specialties)`).

> Disclaimer: Synthetic surgical training simulation only — not cleared for clinical diagnosis, patient care, or credentialing.
