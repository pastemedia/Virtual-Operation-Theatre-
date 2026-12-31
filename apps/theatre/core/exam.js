// Timed OSCE Surgical Examination Mode & Instructor Custom Scenario Engine (v6.5)
// Manages OSCE blind-exam constraints (guides OFF, auto-retract locked, countdown timer,
// scheduled intra-operative crisis injection) and evaluates OSCE Pass/Fail certification criteria.
(function (root) {
  'use strict';

  const DEFAULT_OSCE_PRESETS = [
    {
      id: 'osce_chole_crisis',
      title: 'OSCE Station 1 — Acute Cholecystitis w/ Cystic Artery Bleed',
      procedureType: 'cholecystectomy',
      caseId: 'acute_cholecystitis',
      timeLimitS: 240,
      guidesAllowed: false,
      autoRetractAllowed: false,
      crisisAtS: 18,
      passingScore: 85,
      author: 'Surgical Residency Program',
    },
    {
      id: 'osce_vascular_trauma',
      title: 'OSCE Station 2 — Carotid Trauma Control & 5-0 Prolene Repair',
      procedureType: 'vascular',
      caseId: 'carotid_patch',
      timeLimitS: 210,
      guidesAllowed: false,
      autoRetractAllowed: false,
      crisisAtS: 0,
      passingScore: 85,
      author: 'Trauma & Vascular Faculty',
    },
    {
      id: 'osce_sleeve_bariatric',
      title: 'OSCE Station 3 — Revisional Sleeve Gastrectomy Calibration',
      procedureType: 'gastrectomy',
      caseId: 'revisional_band_sleeve',
      timeLimitS: 240,
      guidesAllowed: false,
      autoRetractAllowed: false,
      crisisAtS: 0,
      passingScore: 85,
      author: 'MIS / Bariatric Fellowship',
    },
    {
      id: 'osce_cico_airway',
      title: 'OSCE Station 4 — Maxillofacial Trauma CICO Airway Rescue',
      procedureType: 'cricothyroidotomy',
      caseId: 'facial_trauma_cico',
      timeLimitS: 150,
      guidesAllowed: false,
      autoRetractAllowed: false,
      crisisAtS: 0,
      passingScore: 85,
      author: 'ATLS / Emergency Airway Faculty',
    },
    {
      id: 'osce_right_colectomy',
      title: 'OSCE Station 5 — Stage II Cecal Adenocarcinoma CME & ICG',
      procedureType: 'colectomy',
      caseId: 'cecal_adenocarcinoma',
      timeLimitS: 260,
      guidesAllowed: false,
      autoRetractAllowed: false,
      crisisAtS: 0,
      passingScore: 85,
      author: 'Colorectal Oncology Fellowship',
    },
    {
      id: 'osce_neuro_edh',
      title: 'OSCE Station 6 — Acute Temporal EDH Burr Hole Craniotomy',
      procedureType: 'craniotomy',
      caseId: 'temporal_edh_lucid',
      timeLimitS: 210,
      guidesAllowed: false,
      autoRetractAllowed: false,
      crisisAtS: 0,
      passingScore: 85,
      author: 'Neurotrauma & Neurosurgery Faculty',
    },
    {
      id: 'osce_obgyn_csection',
      title: 'OSCE Station 7 — Stat Cesarean Section & Placenta Previa PPH',
      procedureType: 'cesarean',
      caseId: 'placenta_previa_pph',
      timeLimitS: 220,
      guidesAllowed: false,
      autoRetractAllowed: false,
      crisisAtS: 0,
      passingScore: 85,
      author: 'OB/GYN & Maternal-Fetal Medicine',
    },
    {
      id: 'osce_ortho_femur',
      title: 'OSCE Station 8 — Comminuted Femoral Shaft IM Nailing & C-Arm',
      procedureType: 'orthopedics',
      caseId: 'comminuted_polytrauma_femur',
      timeLimitS: 220,
      guidesAllowed: false,
      autoRetractAllowed: false,
      crisisAtS: 0,
      passingScore: 85,
      author: 'Orthopedic Trauma Fellowship',
    },
    {
      id: 'osce_cardiac_cabg',
      title: 'OSCE Station 9 — Off-Pump LIMA-to-LAD CABG & TTFM Verification',
      procedureType: 'cabg',
      caseId: 'left_main_triple_vessel',
      timeLimitS: 240,
      guidesAllowed: false,
      autoRetractAllowed: false,
      crisisAtS: 0,
      passingScore: 85,
      author: 'Cardiothoracic Surgery Fellowship',
    },
  ];

  const DEFAULT_OSCE_CIRCUITS = [
    {
      id: 'circuit_trauma_atls',
      title: 'Trauma & ATLS Board Circuit (3 Stations)',
      description: 'Sequential blind resuscitation circuit: CICO Surgical Airway → Tension Pneumothorax Chest Tube → Femoral Vascular Control.',
      stations: [
        {
          id: 'trauma_st1_cico',
          title: 'Station 1/3 — Maxillofacial Trauma CICO Airway Rescue',
          procedureType: 'cricothyroidotomy',
          caseId: 'facial_trauma_cico',
          timeLimitS: 150,
          guidesAllowed: false,
          autoRetractAllowed: false,
          crisisAtS: 0,
          passingScore: 85,
          author: 'ATLS Board Circuit',
        },
        {
          id: 'trauma_st2_thoracostomy',
          title: 'Station 2/3 — Right Tension Pneumothorax Chest Tube',
          procedureType: 'thoracostomy',
          caseId: 'tension_pneumothorax',
          timeLimitS: 180,
          guidesAllowed: false,
          autoRetractAllowed: false,
          crisisAtS: 0,
          passingScore: 85,
          author: 'ATLS Board Circuit',
        },
        {
          id: 'trauma_st3_vascular',
          title: 'Station 3/3 — Femoral Arterial Laceration & 5-0 Prolene Repair',
          procedureType: 'vascular',
          caseId: 'femoral_laceration',
          timeLimitS: 210,
          guidesAllowed: false,
          autoRetractAllowed: false,
          crisisAtS: 0,
          passingScore: 85,
          author: 'ATLS Board Circuit',
        },
      ],
    },
    {
      id: 'circuit_mis_board',
      title: 'MIS & Colorectal Oncology Board Circuit (3 Stations)',
      description: 'Sequential laparoscopic mastery circuit: Acute Cholecystitis → Sleeve Gastrectomy → Right Hemicolectomy CME.',
      stations: [
        {
          id: 'mis_st1_chole',
          title: 'Station 1/3 — Acute Cholecystitis (CVS Verification)',
          procedureType: 'cholecystectomy',
          caseId: 'acute_cholecystitis',
          timeLimitS: 240,
          guidesAllowed: false,
          autoRetractAllowed: false,
          crisisAtS: 0,
          passingScore: 85,
          author: 'MIS Board Circuit',
        },
        {
          id: 'mis_st2_sleeve',
          title: 'Station 2/3 — Laparoscopic Sleeve Gastrectomy',
          procedureType: 'gastrectomy',
          caseId: 'standard_obesity',
          timeLimitS: 240,
          guidesAllowed: false,
          autoRetractAllowed: false,
          crisisAtS: 0,
          passingScore: 85,
          author: 'MIS Board Circuit',
        },
        {
          id: 'mis_st3_colectomy',
          title: 'Station 3/3 — Stage II Cecal Adenocarcinoma CME & ICG',
          procedureType: 'colectomy',
          caseId: 'cecal_adenocarcinoma',
          timeLimitS: 260,
          guidesAllowed: false,
          autoRetractAllowed: false,
          crisisAtS: 0,
          passingScore: 85,
          author: 'MIS Board Circuit',
        },
      ],
    },
    {
      id: 'circuit_neuro_acute',
      title: 'Acute Care & Neurotrauma Board Circuit (3 Stations)',
      description: 'High-acuity polytrauma decompression circuit: Tension Pneumothorax → CICO Surgical Airway → Acute EDH Burr Hole Craniotomy.',
      stations: [
        {
          id: 'neuro_st1_thoracostomy',
          title: 'Station 1/3 — Tension Pneumothorax Tube Thoracostomy',
          procedureType: 'thoracostomy',
          caseId: 'tension_pneumothorax',
          timeLimitS: 180,
          guidesAllowed: false,
          autoRetractAllowed: false,
          crisisAtS: 0,
          passingScore: 85,
          author: 'Neurotrauma Board Circuit',
        },
        {
          id: 'neuro_st2_cico',
          title: 'Station 2/3 — Maxillofacial Trauma CICO Airway Rescue',
          procedureType: 'cricothyroidotomy',
          caseId: 'facial_trauma_cico',
          timeLimitS: 150,
          guidesAllowed: false,
          autoRetractAllowed: false,
          crisisAtS: 0,
          passingScore: 85,
          author: 'Neurotrauma Board Circuit',
        },
        {
          id: 'neuro_st3_edh',
          title: 'Station 3/3 — Acute Temporal EDH Burr Hole Craniotomy',
          procedureType: 'craniotomy',
          caseId: 'temporal_edh_lucid',
          timeLimitS: 210,
          guidesAllowed: false,
          autoRetractAllowed: false,
          crisisAtS: 0,
          passingScore: 85,
          author: 'Neurotrauma Board Circuit',
        },
      ],
    },
    {
      id: 'circuit_polytrauma_ortho',
      title: 'Polytrauma & Orthopedic Salvage Circuit (3 Stations)',
      description: 'Multi-system trauma operative circuit: Femoral Vascular Repair → Acute EDH Craniotomy → Femoral Shaft IM Nailing (C-Arm).',
      stations: [
        {
          id: 'poly_st1_vascular',
          title: 'Station 1/3 — Femoral Arterial Laceration Repair',
          procedureType: 'vascular',
          caseId: 'femoral_laceration',
          timeLimitS: 210,
          guidesAllowed: false,
          autoRetractAllowed: false,
          crisisAtS: 0,
          passingScore: 85,
          author: 'Polytrauma Board Circuit',
        },
        {
          id: 'poly_st2_neuro',
          title: 'Station 2/3 — Acute Temporal EDH Burr Hole Craniotomy',
          procedureType: 'craniotomy',
          caseId: 'temporal_edh_lucid',
          timeLimitS: 210,
          guidesAllowed: false,
          autoRetractAllowed: false,
          crisisAtS: 0,
          passingScore: 85,
          author: 'Polytrauma Board Circuit',
        },
        {
          id: 'poly_st3_ortho',
          title: 'Station 3/3 — AO 32-A3 Femoral Shaft IM Nailing (C-Arm)',
          procedureType: 'orthopedics',
          caseId: 'midshaft_transverse_femur',
          timeLimitS: 220,
          guidesAllowed: false,
          autoRetractAllowed: false,
          crisisAtS: 0,
          passingScore: 85,
          author: 'Polytrauma Board Circuit',
        },
      ],
    },
    {
      id: 'circuit_cardiothoracic_icu',
      title: 'Cardiothoracic & Critical Care Circuit (3 Stations)',
      description: 'High-stakes thoracic & coronary mastery circuit: CICO Airway Rescue → Tension Pneumothorax Chest Tube → Off-Pump LIMA-to-LAD CABG.',
      stations: [
        {
          id: 'ct_st1_cico',
          title: 'Station 1/3 — Maxillofacial Trauma CICO Airway Rescue',
          procedureType: 'cricothyroidotomy',
          caseId: 'facial_trauma_cico',
          timeLimitS: 150,
          guidesAllowed: false,
          autoRetractAllowed: false,
          crisisAtS: 0,
          passingScore: 85,
          author: 'Cardiothoracic Board Circuit',
        },
        {
          id: 'ct_st2_thoracostomy',
          title: 'Station 2/3 — Traumatic Hemothorax Tube Thoracostomy',
          procedureType: 'thoracostomy',
          caseId: 'traumatic_hemothorax',
          timeLimitS: 180,
          guidesAllowed: false,
          autoRetractAllowed: false,
          crisisAtS: 0,
          passingScore: 85,
          author: 'Cardiothoracic Board Circuit',
        },
        {
          id: 'ct_st3_cabg',
          title: 'Station 3/3 — Off-Pump LIMA-to-LAD CABG & TTFM Verification',
          procedureType: 'cabg',
          caseId: 'proximal_lad_stenosis',
          timeLimitS: 240,
          guidesAllowed: false,
          autoRetractAllowed: false,
          crisisAtS: 0,
          passingScore: 85,
          author: 'Cardiothoracic Board Circuit',
        },
      ],
    },
  ];

  function normalizeScenario(raw) {
    const validProcs = [
      'cholecystectomy',
      'appendectomy',
      'vascular',
      'hernia',
      'thoracostomy',
      'gastrectomy',
      'cricothyroidotomy',
      'colectomy',
      'craniotomy',
      'cesarean',
      'orthopedics',
      'cabg',
    ];
    const procedureType = validProcs.includes(raw?.procedureType) ? raw.procedureType : 'cholecystectomy';
    return {
      id: String(raw?.id || 'custom_' + Date.now()),
      title: String(raw?.title || 'Custom Surgical OSCE Station').trim().slice(0, 120),
      procedureType,
      caseId: String(raw?.caseId || '').trim(),
      timeLimitS: Math.max(30, Math.min(900, Math.round(Number(raw?.timeLimitS) || 240))),
      guidesAllowed: Boolean(raw?.guidesAllowed),
      autoRetractAllowed: Boolean(raw?.autoRetractAllowed),
      crisisAtS: Math.max(0, Math.min(600, Math.round(Number(raw?.crisisAtS) || 0))),
      passingScore: Math.max(60, Math.min(100, Math.round(Number(raw?.passingScore) || 85))),
      author: String(raw?.author || 'Attending Instructor').trim().slice(0, 80),
    };
  }

  function evaluateOSCE(record, assessment, examConfig) {
    if (!examConfig) return null;
    const cfg = normalizeScenario(examConfig);
    const durationS = Number(record?.durationS) || 0;
    const withinTime = durationS <= cfg.timeLimitS;
    const score = Number.isFinite(assessment?.compositeScore) ? assessment.compositeScore : 0;
    const noCritical = (assessment?.criticalSafetyEvents || []).length === 0;
    const verified = Boolean(assessment?.verified);
    const completed = Boolean(record?.completed);
    const passed = completed && verified && noCritical && withinTime && score >= cfg.passingScore;

    const reasons = [];
    if (!completed) reasons.push('Operation incomplete');
    if (!verified) reasons.push('Safety timeline verification failed');
    if (!withinTime) reasons.push(`Exceeded OSCE time limit (${durationS.toFixed(1)}s > ${cfg.timeLimitS}s)`);
    if (score < cfg.passingScore) reasons.push(`OSATS score ${score} below passing threshold (${cfg.passingScore})`);
    if (!noCritical) reasons.push('Critical safety event occurred');

    return {
      scenarioId: cfg.id,
      title: cfg.title,
      passed,
      verdict: passed ? 'OSCE PASS' : 'OSCE FAIL',
      passingScore: cfg.passingScore,
      achievedScore: completed ? score : null,
      timeLimitS: cfg.timeLimitS,
      durationS: Number(durationS.toFixed(1)),
      withinTime,
      blindMode: !cfg.guidesAllowed,
      reasons: passed ? ['All OSCE technical, safety & timing criteria met'] : reasons,
    };
  }

  function evaluateOSCECircuit(circuit, stationResults) {
    const stations = Array.isArray(circuit?.stations) ? circuit.stations : [];
    const results = Array.isArray(stationResults) ? stationResults : [];
    const totalStations = stations.length;
    const completedStations = results.length;
    const passedCount = results.filter((r) => r && r.passed).length;
    const scores = results.map((r) => (Number.isFinite(r?.achievedScore) ? r.achievedScore : 0));
    const meanScore = scores.length ? Number((scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1)) : 0;
    const totalDurationS = Number(results.reduce((a, r) => a + (Number(r?.durationS) || 0), 0).toFixed(1));
    const allPassed = totalStations > 0 && completedStations === totalStations && passedCount === totalStations;

    return {
      circuitId: circuit?.id || 'custom_circuit',
      title: circuit?.title || 'Multi-Station OSCE Circuit',
      totalStations,
      completedStations,
      passedCount,
      meanScore,
      totalDurationS,
      passed: allPassed,
      verdict: allPassed ? 'BOARD CIRCUIT PASS' : 'BOARD CIRCUIT INCOMPLETE / FAIL',
      results,
    };
  }

  const api = {
    DEFAULT_OSCE_PRESETS,
    DEFAULT_OSCE_CIRCUITS,
    normalizeScenario,
    evaluateOSCE,
    evaluateOSCECircuit,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.OmegaExam = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
