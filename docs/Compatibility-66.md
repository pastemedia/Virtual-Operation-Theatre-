# Omega Virtual OT 6.6 Compatibility & Release Notes

## Additions in 6.6.0
- **Procedure #7 — Emergency Surgical Cricothyroidotomy (CICO Airway Rescue)** (`apps/theatre/core/cricothyroidotomy.js`):
  - Expands the multi-specialty suite to **7 surgical specialties / 21 clinical cases**.
  - 3 realistic CICO clinical scenarios (`facial_trauma_cico`, `anaphylactic_laryngeal_edema`, `obese_short_neck_cico`) with progressive apneic desaturation (`SpO2` drop) and dramatic physiological rebound upon cuffed ETT ventilation & square-wave `EtCO2` capnography confirmation.
  - 6 ATLS / DAS Scalpel-Bougie-Tube phases (`briefing` → `laryngeal_handshake` → `membrane_incision` → `bougie_confirmation` → `tube_ventilation` → `tube_fixation` → `complete`).
  - Hard safety gates: blocks premature 6.0 mm ETT advancement prior to intratracheal gum-elastic bougie ring-click confirmation (`bougie_required`), and enforces ≤ 45 Remediation caps on **lateral carotid / IJV sheath injury** or **sub-cricoid / posterior tracheal wall perforation**.
  - Dedicated 3D anterior neck surgical field (`_renderCricothyroidotomyField` in `apps/theatre/scene.js`) and cervical airway axial CT generator (`drawCricothyroidotomyCTSlice` in `apps/theatre/core/ct_slices.js`).
- **Multi-Station Residency Board OSCE Circuits** (`apps/theatre/core/exam.js`, `apps/theatre/app.js`, `apps/theatre/index.html`):
  - Sequential 3-station blind board examination playlists (*Trauma & ATLS Board Circuit* and *MIS & General Surgery Board Circuit*) with live `CIRCUIT N/3` HUD tracking, **Next OSCE Station →** progression directly from the OSATS debrief modal, and aggregate **BOARD CIRCUIT PASS/FAIL** certification summary.
- **External Case JSON Import for Kinematic Replay & Audit**:
  - Exported JSON operative notes now embed the full 5 Hz `replayFrames` record, and **Surgeon Log & Curriculum** adds an **Import Case JSON** loader that immediately opens any exported case in the Interactive Operative Kinematic Replay & Coaching Scrubber.
- **7-Specialty Competency Curriculum Progression**:
  - Expands `apps/theatre/core/curriculum.js` and `.curriculum-grid` to track ACGME/OSATS entrustment milestones across all 7 specialties (`Chole`, `Append`, `Vascular`, `Hernia`, `Chest Tube`, `Sleeve`, `Airway`).

## Backwards Compatibility
- Preserves all v5.1–v6.5 simulation engines, SQLite schemas (`surgeons`, `cases`, `custom_scenarios`), REST endpoints (`/api/status`, `/api/surgeons`, `/api/cases`, `/api/scenarios`, `/api/live/pulse/step`), C++20 `ClockTests`, and Godot 4 dashboard compatibility.
- Strictly non-clinical synthetic surgical training software; never mocks absent SOFA or Pulse binaries.
