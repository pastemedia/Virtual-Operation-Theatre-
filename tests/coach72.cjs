// Omega Virtual OT 7.2 — Attending Coaching Engine, Cohort Leaderboard & Cardiothoracic Board Circuit Suite
'use strict';

const assert = require('node:assert/strict');
const {
  ESCALATION_LADDER,
  PROCEDURE_PEARLS,
  generateCoachingPlan,
  computeCohortLeaderboard,
} = require('../apps/theatre/core/coach.js');
const { computeProgression } = require('../apps/theatre/core/curriculum.js');
const { DEFAULT_OSCE_CIRCUITS, evaluateOSCE, evaluateOSCECircuit } = require('../apps/theatre/core/exam.js');

// 1. Escalation Ladder & Clinical Pearls cover all 12 specialties
{
  const expectedProcs = [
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
  assert.equal(Object.keys(ESCALATION_LADDER).length, 12);
  for (const p of expectedProcs) {
    assert.equal(ESCALATION_LADDER[p].length, 3, `Expected 3-case ladder for ${p}`);
    assert.ok(typeof PROCEDURE_PEARLS[p] === 'string' && PROCEDURE_PEARLS[p].length > 30, `Missing pearl for ${p}`);
  }
}

// 2. Attending Coach: Escalation on Attending Ready standard case
{
  const plan = generateCoachingPlan(
    { procedureType: 'cabg', caseId: 'proximal_lad_stenosis', completed: true, durationS: 68, metrics: { eblMl: 95, wrongToolAttempts: 0, offTargetActions: 0 } },
    {
      compositeScore: 98,
      tier: 'Attending Ready',
      criticalSafetyEvents: [],
      domains: [
        { id: 'depth_perception', name: 'Microsurgical Arteriotomy', score: 5.0, detail: '3/3' },
        { id: 'bimanual_dexterity', name: 'Octopus Stabilization', score: 5.0, detail: '100%' },
        { id: 'efficiency', name: 'Off-Pump Flow', score: 4.8, detail: '68s' },
        { id: 'tissue_handling', name: 'LV Wall Safety', score: 5.0, detail: 'Intact' },
        { id: 'cardiac_mastery', name: '8-0 Prolene & TTFM', score: 5.0, detail: '54 mL/min' },
        { id: 'hemostasis', name: 'Coronary Hemostasis', score: 4.9, detail: '95 mL' },
      ],
    },
    { pathEconomyPct: 91 }
  );
  assert.equal(plan.readinessBadge, 'Advance to Complex Variant');
  assert.equal(plan.recommendedDrill.mode, 'escalation');
  assert.equal(plan.recommendedDrill.caseId, 'left_main_triple_vessel');
  assert.ok(plan.strengths.length >= 2);
  assert.ok(plan.prescriptions.length >= 1);
}

// 3. Attending Coach: Blind OSCE recommendation after mastering top complexity variant
{
  const plan = generateCoachingPlan(
    { procedureType: 'cabg', caseId: 'calcified_intramyocardial_lad', completed: true, durationS: 80, metrics: { eblMl: 110 } },
    {
      compositeScore: 95,
      tier: 'Attending Ready',
      criticalSafetyEvents: [],
      domains: [{ id: 'cardiac_mastery', name: '8-0 Prolene & TTFM', score: 4.9, detail: '42 mL/min' }],
    },
    { pathEconomyPct: 86 }
  );
  assert.equal(plan.readinessBadge, 'Ready for Blind OSCE');
  assert.equal(plan.recommendedDrill.mode, 'blind_osce');
}

// 4. Attending Coach: Guided Remediation recommendation on Critical Safety Event + low path economy
{
  const plan = generateCoachingPlan(
    { procedureType: 'orthopedics', caseId: 'midshaft_transverse_femur', completed: true, durationS: 190, metrics: { eblMl: 410, wrongToolAttempts: 3, offTargetActions: 4 } },
    {
      compositeScore: 30,
      tier: 'Remediation Required',
      criticalSafetyEvents: ['Medial Femoral Artery / Neurovascular Bundle Injury'],
      domains: [
        { id: 'depth_perception', name: 'Reduction Precision', score: 3.4, detail: '4 off-target' },
        { id: 'tissue_handling', name: 'Femoral NV Protection', score: 1.0, detail: 'INJURY' },
      ],
    },
    { pathEconomyPct: 52 }
  );
  assert.equal(plan.readinessBadge, 'Focused Skill Remediation');
  assert.equal(plan.recommendedDrill.mode, 'guided');
  assert.equal(plan.recommendedDrill.caseId, 'midshaft_transverse_femur');
  assert.ok(plan.prescriptions.some((p) => p.includes('Critical Safety Event')));
}

// 5. Multi-Surgeon Cohort Leaderboard ranking
{
  const surgeons = [
    { id: 's1', name: 'Dr. PGY-2', role: 'PGY-2 Resident' },
    { id: 's2', name: 'Dr. Fellow', role: 'MIS Fellow' },
    { id: 's3', name: 'Dr. PGY-4', role: 'PGY-4 Resident' },
  ];
  const cases = [
    { surgeonId: 's1', caseId: 'standard_cholelithiasis', completed: true, compositeScore: 84, cvsConfirmed: true, cbdInjury: false, eblMl: 45 },
    { surgeonId: 's2', caseId: 'standard_cholelithiasis', completed: true, compositeScore: 98, cvsConfirmed: true, cbdInjury: false, eblMl: 20 },
    { surgeonId: 's2', caseId: 'proximal_lad_stenosis', completed: true, compositeScore: 96, cvsConfirmed: true, cbdInjury: false, eblMl: 80 },
    { surgeonId: 's3', caseId: 'midshaft_transverse_femur', completed: true, compositeScore: 94, cvsConfirmed: true, cbdInjury: false, eblMl: 95 },
  ];
  const board = computeCohortLeaderboard(surgeons, cases, computeProgression);
  assert.equal(board.length, 3);
  assert.equal(board[0].id, 's2');
  assert.equal(board[0].autonomousCount, 2);
  assert.equal(board[0].meanScore, 97);
  assert.equal(board[1].id, 's3');
  assert.equal(board[1].autonomousCount, 1);
  assert.equal(board[2].id, 's1');
  assert.equal(board[2].autonomousCount, 0);
}

// 6. 5th Multi-Station Board Circuit: Cardiothoracic & Critical Care Circuit
{
  assert.equal(DEFAULT_OSCE_CIRCUITS.length, 5);
  const ctCirc = DEFAULT_OSCE_CIRCUITS.find((c) => c.id === 'circuit_cardiothoracic_icu');
  assert.ok(ctCirc && ctCirc.stations.length === 3);
  assert.equal(ctCirc.stations[2].procedureType, 'cabg');
  const results = ctCirc.stations.map((st) =>
    evaluateOSCE({ completed: true, durationS: 55 }, { verified: true, compositeScore: 96, criticalSafetyEvents: [] }, st)
  );
  const summary = evaluateOSCECircuit(ctCirc, results);
  assert.equal(summary.passed, true);
  assert.equal(summary.verdict, 'BOARD CIRCUIT PASS');
}

// 7. Full-Body 3D Supine Patient Rig anatomical anchors cover all 12 specialties
{
  const { BODY_ANCHORS } = require('../apps/theatre/core/body3d.js');
  const expectedProcs = Object.keys(ESCALATION_LADDER);
  assert.equal(Object.keys(BODY_ANCHORS).length, 12);
  for (const p of expectedProcs) {
    const a = BODY_ANCHORS[p];
    assert.ok(a, `Missing BODY_ANCHORS entry for ${p}`);
    assert.ok(Number.isFinite(a.x) && Number.isFinite(a.y) && Number.isFinite(a.rotZ), `Invalid anchor coords for ${p}`);
    assert.ok(typeof a.label === 'string' && a.label.length > 8, `Missing anatomical site label for ${p}`);
  }
}

console.log('PASS Omega Virtual OT 7.2 Full-Body 3D Patient Rig, Attending Coach, 6-Axis OSATS Radar, Cohort Leaderboard & Cardiothoracic Board Circuit Suite');
