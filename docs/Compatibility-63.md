# Omega Virtual OT 6.3 — Laparoscopic Inguinal Hernia Repair (TAPP) & Interactive Operative Kinematic Replay

Version 6.3 expands the Omega Virtual OT multi-specialty surgical workstation to **4 specialties / 12 clinical cases** and introduces a cross-procedure **Interactive Operative Kinematic Replay & Coaching Scrubber** backed by 5 Hz bimanual trajectory capture across every specialty.

## 1. Laparoscopic Inguinal Hernia Repair (TAPP)

- **Core engine**: [`apps/theatre/core/hernia.js`](../apps/theatre/core/hernia.js) (`HerniaTAPPCase`, 50 Hz fixed-step).
- **Clinical cases (3)**:
  1. `indirect_inguinal` — Right Indirect Inguinal Hernia (Nyhus Type II, Standard)
  2. `direct_inguinal` — Right Direct Inguinal Hernia (Hesselbach Triangle, Intermediate)
  3. `sliding_inguinal` — Large Scrotal / Sliding Inguinal Hernia with dense cord adhesions (Advanced)
- **Six-phase TAPP workflow**:
  1. `briefing` — Pelvic/groin axial CT review (24 slices distinguishing indirect vs. direct sac relative to the inferior epigastric vessels) + 5-item WHO Surgical Safety Time-Out.
  2. `peritoneal_flap` — Superior peritoneal flap incision (`3/3` zones above the internal ring) entering the preperitoneal spaces of Retzius and Bogros.
  3. `sac_reduction` — Blunt dissection exposing Cooper's ligament, reducing the hernia sac, and parietalizing the vas deferens & spermatic vessels.
  4. `mpo_verification` — Explicit confirmation of the **Critical View of Myopectineal Orifice (CV-MPO)** before mesh fixation is permitted.
  5. `mesh_fixation` — Deployment of a **15×10 cm macroporous polypropylene mesh** followed by 4 safe superior/Cooper absorbable spiral tacks.
  6. `peritoneal_closure` — Complete peritoneal flap closure (`3/3` stitches) to prevent bowel-to-mesh adhesion.
- **No-Tack Danger Zone Enforcement**:
  - **Triangle of Doom** (between vas deferens and spermatic vessels, overlying external iliac artery & vein): cautery or tacking triggers severe iliac vascular hemorrhage and caps the OSATS tier at `Remediation Required` (≤ 45/100).
  - **Triangle of Pain** (lateral to spermatic vessels and inferior to the iliopubic tract, containing the lateral femoral cutaneous & genitofemoral nerves): cautery or tacking triggers chronic inguinodynia nerve entrapment and caps OSATS at `Remediation Required` (≤ 45/100).

## 2. Interactive Operative Kinematic Replay & Coaching Scrubber

- **Analytics & renderer**: [`apps/theatre/core/replay.js`](../apps/theatre/core/replay.js) (`OmegaReplay`).
- **5 Hz Telemetry Capture**: All four surgical simulation engines (`cholecystectomy.js`, `appendectomy.js`, `vascular.js`, `hernia.js`) record compact `[s, leftX, leftY, rightX, rightY, tool, phase, hr, sys, eblMl]` frames during execution and persist them inside SQLite (`record_json`).
- **SQLite Replay Endpoint**: `GET /api/cases/<id>` returns the persisted case summary alongside full `record` (including `replayFrames` and `events`) and `note` payloads so faculty can replay historical cases directly from the **Surgeon Log & Faculty** portfolio table.
- **Replay Workspace (`#replayDialog`)**:
  - Top-down 2D surgical trajectory map showing procedure-specific landmarks, mint left-hand path, amber right-hand path, and coaching cue pins.
  - Synchronized hemodynamic timeline chart (HR, Systolic BP, EBL) with vertical playhead cursor.
  - `0.5×` / `1×` / `2×` / `4×` playback speed, timeline scrubber, bimanual path economy (`cm`), tool exchange count, and clickable **Jump to Coaching Event** chips.

## 3. Verification

```bash
python3 build/scripts/build_theatre.py
npm run test:core
python3 -m unittest tests/test_theatre_server.py tests/test_circulation.py tests/test_diagnostics.py tests/test_live.py tests/test_mechanics.py tests/test_pulse.py tests/test_reports.py tests/test_surface_wire.py -v
cmake --preset portable && cmake --build --preset portable && ctest --preset portable
python3 tests/theatre_v6_browser.py
```

## 4. Engineering Honesty & Disclaimer

All anatomical structures, axial CT slices, mesh mechanics, and OSATS/GOALS scores in Omega Virtual OT 6.3 are synthetic educational models. They have no clinical validation, regulatory clearance, or credentialing authority.
