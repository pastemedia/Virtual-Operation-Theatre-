# Omega Virtual OT 6.0 | Laparoscopic Operating Theatre & Cholecystectomy Suite

Omega Virtual OT 6.0 introduces a self-contained, modular 3D Laparoscopic Operating Theatre designed for desktop-first surgical training with persistent SQLite surgeon portfolios, structured OSATS/GOALS debriefs, and print-ready Operative Notes—while preserving full compatibility with the existing C++20 coordinator, Godot 4 desktop shell, and SOFA/Pulse live engineering runtimes.

## Quick Start

### Desktop Local Server (with SQLite Surgeon Portfolio & Operative Note Export)

On Windows:
```cmd
Theatre.cmd
```

On Linux / macOS:
```sh
python3 build/scripts/theatre_server.py --port 8760
```
Open `http://127.0.0.1:8760/` in any WebGL desktop browser (or launch directly via **Operating Theatre · 6.0** inside the Godot 4 `dashboard.tscn` shell).

### Standalone Offline HTML Build

```sh
python3 build/scripts/build_theatre.py out/theatre/omega-theatre.html
```
Builds a single self-contained offline HTML file using the SHA-256-verified `third_party/three/three.min.js` (Three.js r160, MIT). No external `evidence/` folder is required.

## Clinical Procedure: Laparoscopic Cholecystectomy

Three structured clinical scenarios are included:
1. **Symptomatic Cholelithiasis** (`standard_cholelithiasis`, 52F) — baseline Critical View of Safety training.
2. **Acute Calculous Cholecystitis** (`acute_cholecystitis`, 64M) — edematous wall (4.8 mm), dense hepatocystic adhesions, narrower traction margin, and liver-bed venous ooze.
3. **Short Cystic Duct Variant** (`short_cystic_duct`, 41F) — closely paralleling Common Bile Duct with expanded CBD thermal/mechanical danger zone.

### Full OR Clinical Workflow
1. **Pre-Op Chart & Axial CT Review**: Inspect patient HPI, labs, RUQ ultrasound, and scrub 24 procedural axial CT slices with Soft Tissue / Liver / Calcified Stone windows and toggleable landmark overlays.
2. **WHO Surgical Safety Time-Out**: Confirm all 5 checklist items before pneumoperitoneum insufflation (12 mmHg).
3. **Exposure & Retraction**: Position left atraumatic grasper (`WASD + G` or `Lock Hartmann Retraction`) to expose Calot's triangle without inducing a serosal tear.
4. **Calot's Triangle Dissection**: Clear all 6 anterior, posterior, and lower-third cystic plate dissection zones using the Maryland Dissector (`[1]`) or L-Hook Cautery (`[2]`) while keeping thermal clearance from the Common Bile Duct.
5. **Strasberg Critical View of Safety (CVS) Verification**: Explicitly confirm all 3 CVS criteria before applying any clips. Premature clipping or division is blocked and recorded as a critical safety violation.
6. **2+1 Titanium Clipping & Division**: Align clip applier jaws (`[3]`, `Q/E`) and seat 2 proximal + 1 distal titanium clips on both the cystic artery and cystic duct, then divide between clips with laparoscopic shears (`[4]`).
7. **Liver Bed Separation & Hemostasis**: Separate the 5 gallbladder bed attachments, control any venous ooze or instructor-triggered arterial hemorrhage (`[5]` Suction/Irrigator, `[6]` Gauze/Bipolar), and verify dry hemostasis.

## OSATS / GOALS Assessment & Faculty Review

Every completed operation is independently verified from its monotonic 50 Hz tick timeline and scored across six structured OSATS/GOALS domains (1.0–5.0 each, weighted 0–100 composite):
- Depth Perception & Spatial Control
- Bimanual Dexterity & Retraction
- Efficiency & Flow of Operation
- Tissue Handling & Thermal Safety
- Critical View of Safety & Anatomical Mastery
- Hemostasis & Complication Control

Cases are saved to SQLite (`%LOCALAPPDATA%\Omega\VirtualOT\theatre.db` on Windows or `out/theatre.db` on Linux) with surgeon profiles, faculty attending sign-off (`Approved` / `Supervised` / `Remediation`), cohort CSV export, JSON archive, and print-to-PDF Operative Notes.

## Verification

```sh
node tests/cholecystectomy60.cjs
python3 -m unittest tests.test_theatre_server -v
python3 tests/theatre_v6_browser.py
```

## Scope & Limits

All anatomical models, CT slices, and OSATS scoring rubrics are synthetic engineering/training fixtures and have no clinical validation or credentialing approval. Native Windows 11 workstation gates (`W01`–`W04`) and `W05`–`W16` remain open per `docs/Windows.md`.
