# Omega Virtual OT 6.7 Compatibility & Release Notes

## Additions in 6.7.0
- **Procedure #8 — Laparoscopic Right Hemicolectomy (Oncologic CME & Ileocolic Anastomosis)** (`apps/theatre/core/colectomy.js`):
  - Expands the multi-specialty suite to **8 surgical specialties / 24 clinical cases**.
  - 3 colorectal oncology cases (`cecal_adenocarcinoma`, `ascending_colon_mass`, `hepatic_flexure_tumor`).
  - 6 Complete Mesocolic Excision (CME) phases (`briefing` → `medial_mobilization` → `pedicle_control` → `lateral_flexure` → `resection_anastomosis` → `icg_extraction` → `complete`).
  - Hard safety enforcement: blocks premature ileocolic pedicle/bowel division prior to **Retroperitoneal Duodenum, Right Ureter & SMV Root Safety View** (`retroperitoneal_required`), and enforces ≤ 45 Remediation caps on **SMV vascular root injury** or **retroperitoneal 2nd-portion duodenum / right ureter thermal injury**.
  - **Near-Infrared Indocyanine Green (ICG) Fluorescence Perfusion Mode** in `apps/theatre/scene.js` (`_renderColectomyField`): illuminates perfused terminal ileum, transverse colon, and side-to-side stapled ileocolic anastomosis in vibrant emerald-green NIR fluorescence while leaving the devascularized excised right colon dark.
  - Dedicated colorectal oncology staging axial CT generator (`drawColectomyCTSlice` in `apps/theatre/core/ct_slices.js`).
- **Intra-Operative 3D Camera Angle Presets** (`Overview`, `Close-Up`, `30° Oblique`) across all 8 specialties in `apps/theatre/index.html` and `apps/theatre/app.js`.
- **8-Specialty Competency Curriculum Progression** (`Chole`, `Append`, `Vascular`, `Hernia`, `Chest Tube`, `Sleeve`, `Airway`, `Colon`) with responsive 4×2 milestone grid in `apps/theatre/core/curriculum.js` and `apps/theatre/styles.css`.
- **Colorectal Oncology OSCE Station #5** and updated **MIS & Colorectal Oncology Board Circuit** in `apps/theatre/core/exam.js`.

## Backwards Compatibility
- Preserves all v5.1–v6.6 simulation engines, SQLite schemas (`surgeons`, `cases`, `custom_scenarios`), REST endpoints (`/api/status`, `/api/surgeons`, `/api/cases`, `/api/scenarios`, `/api/live/pulse/step`), C++20 `ClockTests`, and Godot 4 dashboard compatibility.
- Strictly non-clinical synthetic surgical training software; never mocks absent SOFA or Pulse binaries.
