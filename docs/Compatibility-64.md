# Omega Virtual OT 6.4 — Emergency Tube Thoracostomy & 5-Specialty Competency Curriculum Progression

Version 6.4 expands the Omega Virtual OT surgical workstation to **5 specialties / 15 clinical cases** and adds a longitudinal **Competency Curriculum & Entrustment Progression Dashboard** inside the SQLite-backed **Surgeon Log & Curriculum** portal.

## 1. Procedure #5: Emergency Tube Thoracostomy (Chest Tube Insertion)

- **Core engine**: [`apps/theatre/core/thoracostomy.js`](../apps/theatre/core/thoracostomy.js) (`ThoracostomyCase`, 50 Hz fixed-step).
- **Clinical cases (3)**:
  1. `tension_pneumothorax` — Right Tension Pneumothorax (Blunt Chest Trauma, obstructive shock HR 128 / BP 84/52 / SpO₂ 84% / +18 mmHg intrapleural tension)
  2. `massive_hemothorax` — Right Massive Hemothorax (Penetrating Thoracic Trauma, dependent 950 mL hemothorax & hemorrhagic shock)
  3. `empyema_loculated` — Loculated Parapneumonic Empyema (Dense pleural adhesions / "split pleura" sign)
- **Six-phase ATLS workflow**:
  1. `briefing` — Pre-op Thoracic Axial CT review (24 slices showing collapsed right lung, mediastinal shift, dependent hemothorax/empyema, and 5th ICS Triangle of Safety entry) + 5-item ATLS Trauma Time-Out.
  2. `landmark_incision` — Skin incision strictly over the **superior border of the 5th rib** (`2/2` zones), avoiding the **Intercostal Neurovascular Bundle (VAN)** tucked under the inferior border of the 4th rib and the diaphragm/liver dome inferiorly.
  3. `blunt_dissection` — Progressive blunt Kelly hemostat tunneling (`3/3` tissue layers) culminating in a controlled parietal pleura pop that immediately relieves tension physiology.
  4. `finger_sweep` — **360° Finger Thoracostomy Sweep** (`2/2` intrapleural quadrants) and explicit confirmation of safe pleural entry before chest tube insertion.
  5. `tube_insertion` — Sequential apical-posterior advancement of a **32 Fr Chest Tube** (`2/2` targets, sentinel hole intrapleural) followed by **Water-Seal Pleur-evac Suction (`-20 cmH₂O`)** evacuating pleural air/blood while visually re-expanding the right lung (`26% → 100%`) and normalizing vital signs.
  6. `secure_verify` — Placement of `2/2` **0-Silk stay sutures** and explicit **Water-Seal Tidaling Confirmation**.
- **Critical Safety Enforcement**:
  - Incising or dissecting the **Intercostal VAN Bundle** (`y ∈ [5.0, 8.8]`) triggers pulsatile intercostal arterial hemorrhage (`vanInjury = true`) and caps OSATS at `Remediation Required` (≤ 45/100).
  - Overly inferior sharp entry (`y ≤ -11.5`) lacerates the diaphragm/hepatic dome (`organInjury = true`) and caps OSATS at `Remediation Required` (≤ 45/100).
  - Attempting chest tube insertion prior to 360° finger sweep confirmation is blocked (`premature_tube_blocked`).

## 2. 5-Specialty Competency Curriculum & Longitudinal Learning Curve

- **Analytics engine**: [`apps/theatre/core/curriculum.js`](../apps/theatre/core/curriculum.js) (`OmegaCurriculum`).
- Computes per-surgeon and cohort **Entrustment Levels** (`Not Started`, `Supervised`, `Proficient`, `Autonomous`, `Remediation`) across all 5 specialties (`Cholecystectomy`, `Appendectomy`, `Vascular Trauma`, `Inguinal Hernia TAPP`, `Emergency Tube Thoracostomy`).
- Renders a dual-panel analytics canvas inside **Surgeon Log & Curriculum**:
  - **Left panel**: 5-Specialty Best OSATS Mastery bar chart color-coded by entrustment level.
  - **Right panel**: Longitudinal OSATS learning curve plotted chronologically with critical-event markers and `90` Attending Ready threshold line.

## 3. Verification

```bash
python3 build/scripts/build_theatre.py
npm run test:core
python3 -m unittest tests/test_theatre_server.py tests/test_circulation.py tests/test_diagnostics.py tests/test_live.py tests/test_mechanics.py tests/test_pulse.py tests/test_reports.py tests/test_surface_wire.py -v
cmake --preset portable && cmake --build --preset portable && ctest --preset portable
python3 tests/theatre_v6_browser.py
```

## 4. Engineering Honesty & Disclaimer

All anatomical geometries, thoracic axial CT slices, pleural fluid/re-expansion models, and ATLS/OSATS scores in Omega Virtual OT 6.4 are synthetic educational simulations. They carry no clinical validation, regulatory clearance, or credentialing authority.
