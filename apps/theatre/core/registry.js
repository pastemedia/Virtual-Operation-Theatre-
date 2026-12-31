// Omega Virtual OT 8.0 — Centralized 12-Specialty Registry
// Consolidates procedure catalog metadata to reduce cross-file 12-way branching.
(function (root) {
  'use strict';

  const SPECIALTY_CATALOG = [
    { id: 'cholecystectomy', shortLabel: 'Chole', title: 'Laparoscopic Cholecystectomy', region: 'RUQ Hepatobiliary', supportsFulcrum: true, modality: 'CT' },
    { id: 'appendectomy', shortLabel: 'Append', title: 'Laparoscopic Appendectomy', region: 'RLQ McBurney', supportsFulcrum: true, modality: 'CT' },
    { id: 'vascular', shortLabel: 'Vascular', title: 'Vascular Trauma & Arterial Repair', region: 'Femoral Triangle', supportsFulcrum: false, modality: 'CTA' },
    { id: 'hernia', shortLabel: 'Hernia', title: 'Laparoscopic Inguinal Hernia (TAPP)', region: 'Inguinal MPO', supportsFulcrum: true, modality: 'CT' },
    { id: 'thoracostomy', shortLabel: 'Chest Tube', title: 'Emergency Tube Thoracostomy', region: 'Right 5th ICS', supportsFulcrum: false, modality: 'CT' },
    { id: 'gastrectomy', shortLabel: 'Sleeve', title: 'Laparoscopic Sleeve Gastrectomy', region: 'Upper GI / Bariatric', supportsFulcrum: true, modality: 'CT' },
    { id: 'cricothyroidotomy', shortLabel: 'Airway', title: 'Emergency Cricothyroidotomy (CICO)', region: 'Anterior Neck', supportsFulcrum: false, modality: 'CT' },
    { id: 'colectomy', shortLabel: 'Colon', title: 'Laparoscopic Right Hemicolectomy (CME)', region: 'Right Colon / SMV', supportsFulcrum: true, modality: 'CT' },
    { id: 'craniotomy', shortLabel: 'Neuro', title: 'Burr Hole Craniotomy & Acute EDH', region: 'Temporal Pterion', supportsFulcrum: false, modality: 'Head CT' },
    { id: 'cesarean', shortLabel: 'OB/GYN', title: 'Emergency Cesarean Section & PPH', region: 'Suprapubic Pfannenstiel', supportsFulcrum: false, modality: 'OB Ultrasound' },
    { id: 'orthopedics', shortLabel: 'Ortho', title: 'Intramedullary Femoral Nailing (ORIF)', region: 'Right Femoral Shaft', supportsFulcrum: false, modality: 'C-Arm Fluoro' },
    { id: 'cabg', shortLabel: 'Cardiac', title: 'Off-Pump CABG (LIMA-to-LAD)', region: 'Median Sternotomy', supportsFulcrum: false, modality: 'Coronary Angio' },
  ];

  function getSpecialty(id) {
    return SPECIALTY_CATALOG.find((s) => s.id === id) || SPECIALTY_CATALOG[0];
  }

  function listSpecialtyIds() {
    return SPECIALTY_CATALOG.map((s) => s.id);
  }

  const api = { SPECIALTY_CATALOG, getSpecialty, listSpecialtyIds };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.OmegaRegistry = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
