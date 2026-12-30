# Omega Virtual OT 6.2 | Vascular Trauma & Arterial Repair + Live Pulse Bridge + CI

Omega Virtual OT 6.2 adds a third distinct surgical specialty — **Vascular Trauma & Arterial Repair** — alongside Laparoscopic Cholecystectomy and Laparoscopic Appendectomy, wires an optional live **Pulse 4.4.1** physiological step bridge (`/api/live/pulse/step`) into the desktop SQLite server, and adds GitHub Actions CI (`.github/workflows/ci.yml`).

## New Specialty: Vascular Trauma & Arterial Repair

Select **Procedure → Vascular Trauma & Arterial Repair** to practice three acute arterial injury scenarios:

1. **Superficial Femoral Artery Laceration (Zone II)** (`femoral_laceration`, 31M) — active bright-red pulsatile hemorrhage, ABI 0.45, baseline vascular clamping & 6-bite 5-0 Prolene arterial repair.
2. **External Iliac Artery Trauma** (`iliac_avulsion`, 44F) — Class III hemorrhagic shock (BP 88/54, HR 124), high-flow bleeding (34 mL/s), adjacent external iliac vein & femoral nerve danger zone.
3. **Common Carotid Artery Injury** (`carotid_patch`, 62M) — tight 90 s cerebral ischemia clamp budget, adjacent internal jugular vein & Vagus Nerve (CN X) protection.

### Operative Workflow
1. **Trauma Bay Time-Out & Arterial CTA**: Scrub 24 procedural IV-contrast **CT Angiography (CTA)** slices showing the contrast-bright arterial lumen, active extravasation blush, expanding hematoma, companion vein, and adjacent nerve; verify all 5 Trauma Time-Out items.
2. **Proximal & Distal Vascular Control**: Arrest active hemorrhage immediately with **Vascular Clamps** (`[3]`, aligned perpendicular `~0°`) on both proximal and distal arterial segments (or hold Tamponade Gauze `[6]` to slow bleeding by 80%).
3. **Hematoma Evacuation & Intimal Edge Preparation**: Evacuate pooled blood with Cell-Saver Suction (`[5]`), debride all 3 thrombus/adventitial zones with Fine Dissector (`[1]`) while avoiding the blue companion vein & nerve, and click **Confirm Intimal Edge Prep**.
4. **6-Bite Continuous 5-0 Prolene Arterial Repair**: Place all 6 precision Prolene suture bites (`[2]`) sequentially across the arteriotomy.
5. **De-Air & Sequential Unclamping**: Release the **DISTAL clamp first** (back-bleeding de-airing check) followed by the **PROXIMAL clamp** (`[3]`). Unclamping before completing 6/6 sutures triggers a **Catastrophic Suture-Line Blowout**.
6. **Hemostasis & Handheld Doppler Verification**: Control minor needle-hole suture ooze with Tamponade Gauze (`[6]`) + Suction (`[5]`), then click the distal arterial segment with **Handheld Doppler** (`[4]`) to hear and verify strong **triphasic distal arterial flow**.

## Live Pulse 4.4.1 Server Endpoint & CI

- `POST /api/live/pulse/step` in `build/scripts/theatre_server.py` connects directly to a staged `workers/physiology/PulseWorker(.exe)` when present on a desktop workstation (returning HTTP `503` without mocking when absent).
- `.github/workflows/ci.yml` automatically verifies C++20 `ctest`, the standalone HTML build, all 8 Node.js simulation/OSATS suites, and the Python server/diagnostics suite on every push and pull request.

## Verification

```sh
npm run test:core
python3 -m unittest tests.test_theatre_server -v
python3 tests/theatre_v6_browser.py
```

## Scope & Limits

All surgical anatomy, CTA slices, Doppler synthesis, and OSATS rubrics are synthetic training fixtures without clinical validation or credentialing approval. Native Windows 11 workstation gates (`W01`–`W04`) and `W05`–`W16` remain open per `docs/Windows.md`.
