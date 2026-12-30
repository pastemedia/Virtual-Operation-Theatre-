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
  ];

  function normalizeScenario(raw) {
    const validProcs = ['cholecystectomy', 'appendectomy', 'vascular', 'hernia', 'thoracostomy', 'gastrectomy'];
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

  const api = {
    DEFAULT_OSCE_PRESETS,
    normalizeScenario,
    evaluateOSCE,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.OmegaExam = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
