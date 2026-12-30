# Omega Virtual OT 6.5 — Laparoscopic Sleeve Gastrectomy & Timed OSCE Exam / Custom Scenario Builder

Version 6.5 expands the Omega Virtual OT surgical workstation to **6 surgical specialties / 18 clinical cases** and introduces **Timed OSCE Examination Mode** with a SQLite-persisted **Instructor Custom Scenario Builder**.

## 1. Procedure #6: Laparoscopic Sleeve Gastrectomy (Bariatric / Upper GI)

- **Core engine**: [`apps/theatre/core/gastrectomy.js`](../apps/theatre/core/gastrectomy.js) (`GastrectomyCase`, 50 Hz fixed-step).
- **Clinical cases (3)**:
  1. `standard_obesity` — Class III Obesity Sleeve Gastrectomy (BMI 44.2, Standard)
  2. `hiatal_hernia_gerd` — Sleeve Gastrectomy w/ Dense Short Gastric Adhesions near Splenic Hilum (Intermediate)
  3. `revisional_band_sleeve` — Revisional Gastric Band Capsule to Sleeve Gastrectomy (Advanced, heightened incisura stricture risk)
- **Six-phase Bariatric Workflow**:
  1. `briefing` — Pre-op Upper GI Bariatric Axial CT (24 slices showing steatotic hepatic lobes, distended gastric fundus, spleen/short gastric vessels, and aorta/left crus) + 5-item Bariatric WHO Time-Out.
  2. `greater_curve` — Harmonic scalpel division of gastrocolic ligament & short gastric vessels (`4/4` zones from 5 cm proximal to pylorus up to left diaphragmatic crus / Angle of His).
  3. `bougie_calibration` — Anesthesia advances a **36 Fr Calibration Bougie** along the lesser curvature followed by explicit **Bougie & Incisura Calibration Confirmation**.
  4. `staple_transection` — 5 sequential **60 mm EndoGIA linear staple loads** strictly lateral to the 36 Fr bougie (antrum → Angle of His).
  5. `hemostasis_leak` — Staple-line hemostasis inspection and **2-point Methylene-Blue Leak Test** (Incisura Angularis & Angle of His).
  6. `specimen_extract` — Extraction of the excluded gastric remnant via the 15 mm port.
- **Critical Safety Enforcement**:
  - Entering the **Splenic Hilum** triggers arterial hemorrhage (`spleenInjury = true`) and caps OSATS at `Remediation Required` (≤ 45/100).
  - Firing the linear stapler **medial to the 36 Fr bougie** causes an **Incisura Angularis Stricture** (`strictureInjury = true`) and caps OSATS at `Remediation Required` (≤ 45/100).
  - Attempting to fire the stapler prior to 36 Fr bougie confirmation is blocked (`premature_staple_blocked`).

## 2. Timed OSCE Exam Mode & Instructor Custom Scenario Builder

- **Exam engine**: [`apps/theatre/core/exam.js`](../apps/theatre/core/exam.js) (`OmegaExam`).
- **SQLite Persistence**: `custom_scenarios` table exposed via `GET /api/scenarios` and `POST /api/scenarios` in [`build/scripts/theatre_server.py`](../build/scripts/theatre_server.py).
- **OSCE Constraints**:
  - Live **OSCE Countdown Timer** in the anesthesia monitor strip.
  - **Blind Exam Mode**: locks anatomical overlays OFF (`Guides: OFF`) and disables auto-retract.
  - **Scheduled Intra-Op Crisis Injection**: instructors can configure automatic arterial hemorrhage at any elapsed second (`crisisAtS`).
  - Automatic **OSCE PASS / OSCE FAIL** verdict banner in the Post-Operative Debrief evaluating completion, verified safety timeline, zero critical safety events, OSATS threshold (default ≥ 85), and time-limit compliance.

## 3. 6-Specialty Competency Curriculum Progression

[`apps/theatre/core/curriculum.js`](../apps/theatre/core/curriculum.js) tracks ACGME/OSATS-style entrustment progression (`Not Started` → `Supervised` → `Proficient` → `Autonomous`) across all **6 specialties**: Cholecystectomy, Appendectomy, Vascular Trauma, Inguinal Hernia (TAPP), Emergency Tube Thoracostomy, and Laparoscopic Sleeve Gastrectomy.

## 4. Verification

```bash
python3 build/scripts/build_theatre.py
npm run test:core
python3 -m unittest tests/test_theatre_server.py tests/test_circulation.py tests/test_diagnostics.py tests/test_live.py tests/test_mechanics.py tests/test_pulse.py tests/test_reports.py tests/test_surface_wire.py -v
cmake --preset portable && cmake --build --preset portable && ctest --preset portable
python3 tests/theatre_v6_browser.py
```

## 5. Engineering Honesty & Disclaimer

All anatomical structures, axial CT slices, stapling/bougie models, OSCE pass/fail rubrics, and OSATS scores in Omega Virtual OT 6.5 are synthetic educational simulations. They carry no clinical validation, regulatory clearance, or credentialing authority.
