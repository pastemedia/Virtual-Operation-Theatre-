# Changelog

All notable changes to **Omega Virtual OT** are documented in this file.

## [9.5.0] - 2026-12-31

### Added
- **Patient-Specific 3D CT/MRI Iso-Surface Reconstruction (`apps/theatre/core/volume_mesh3d.js`)**: Real-time voxel downsampling, outward-oriented surface meshing, multi-pass Laplacian smoothing, CT tissue presets (`bone`, `vessels`, `organs`, `airway`), and **Dual-Shell Brain MRI Reconstruction** (translucent cerebral cortex + glowing golden hyperintense lesion core) directly inside the 360° WebGL Operating Theatre (`3D Scan Mesh` toggle, iso-surface selector, and Medical Data Hub `Reconstruct 3D Mesh in OR` button).
- **Photorealistic PBR & Operating Room IBL (`apps/theatre/core/pbr_materials.js`)**: Procedural OR PMREM environment map, ACES filmic tone mapping, PCF soft shadows, 12 procedural PBR maps (skin mottling/pores/sheen, capillary-veined wet viscera clearcoat, woven sterile drapes, brushed steel, carbon-fiber table, hospital terrazzo floor), automatic 12-specialty PBR upgrade pass, and `Photo PBR: ON/FAST` toggle.
- **Universal Real Patient Medical Data Hub (`apps/theatre/core/medical_import.js`)**: 100% local in-memory multi-modal importer for CT & MRI (`.dcm`, RLE Lossless, Encapsulated JPEG-in-DICOM `1.2.840.10008.1.2.4.*`, NIfTI-1 `.nii`/`.nii.gz`), X-Ray/US images (`.png`/`.jpg`/`.webp` with Brightness/Contrast/MONOCHROME1 Invert), real ECG waveforms (CSV/JSON/HL7-aECG XML with QRS R-peak HR/HRV, calibrated 25 mm/s pink-grid paper strip, and live OR monitor streaming), and Lab/Clinical/PDF reports (HL7 FHIR R4 JSON, HL7 v2 `.hl7`, Lab CSV, TXT, inline PDF viewer, and **FlateDecode compressed hospital PDF stream extraction** via `DecompressionStream` / `zlib`).
- **True 6-DOF WebXR Controller Tracking & Hands-Free OR Voice Assistant (`apps/theatre/core/xr_haptics.js`)**: Live 6-DOF left/right XR controller pose, trigger, and grip haptic polling (`pollXRControllers`), plus hands-free sterile **`Voice OR`** Web Speech API assistant (`ORVoiceAssistant`) for anesthesia orders, body/drape modes, camera presets, tools, 3D scan reconstruction, and WHO/CVS safety actions.
- **Security & API Hardening (`build/scripts/theatre_server.py`)**: Timing-safe PIN comparison (`hmac.compare_digest`), HTTP `429` brute-force rate limiting on `/api/auth/verify` (8 attempts / 60s), `GET /api/medical-records/<id>`, and HTTP security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: no-referrer`).

### Optimized
- **Zero-Churn Shared PBR Material Cache**: Shared `MeshPhysicalMaterial` cache in `OmegaPBR.applyPhotorealismPass` eliminates per-frame shader recompilation and material allocation churn across all 12 specialties.
- **Recursive GPU Buffer Disposal & Full-Body Fast Path (`apps/theatre/scene.js`)**: Recursive `traverse()` disposal in `_clearGroup` eliminates nested WebGL geometry/material leaks on 3D scan rebuilds, and full-body briefing/translucent mode now skips invisible operative field rebuilds.

### Verification
- 22/22 Node.js simulation, medical import & v9.5 suites passing (`npm run test:core`)
- 44/44 Python server, diagnostics & circulation tests passing
- C++20 portable coordinator CMake build & CTest passing
- Chromium WebGL Playwright E2E verified with zero console/page errors

## [9.0.0] - 2026-12-30
- Lofted continuous full-body 3D supine patient & complete OR suite, real-time 1,008-vertex 3D spring-mass deformable soft-tissue cut/char/suture, volumetric multi-slice DICOM + RLE Lossless (`1.2.840.10008.1.2.5`) + 3-plane/MIP MPR & live HU probe, WebXR bridge + dual-rumble haptics, live WebGL Perf HUD, SQLite `lab_scores`, and SHA-256 de-identified research JSON export.

## [8.0.0] - 2026-12-30
- Full-body patient morphs, procedure-aware sterile drapes, 360° orbit, Z-depth layers, laparoscopic trocar fulcrum inversion, PK/ventilator physiology, complication cascades, freehand scalpel/suture lab, visual case authoring studio, attending PIN auth, and multi-role live OR team sync.

## [6.0.0 - 7.2.0] - 2026-12-30
- Complete 12-specialty (36-case) multi-specialty surgical curriculum: Cholecystectomy, Appendectomy, Vascular Trauma, Inguinal Hernia (TAPP), Tube Thoracostomy, Sleeve Gastrectomy, Surgical Cricothyroidotomy, Right Hemicolectomy (ICG NIR), Burr Hole Craniotomy (EDH), Emergency Cesarean & PPH, Orthopedic Femur IM Nailing (C-Arm), and Off-Pump CABG (LIMA-to-LAD + TTFM) with tamper-resistant OSATS/GOALS scoring, 6-axis radar, Attending Coach, timed OSCE circuits, and printable 12-specialty competency transcripts.
