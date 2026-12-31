// Omega Virtual OT 7.1 — Cardiothoracic Off-Pump CABG (LIMA-to-LAD + TTFM) + 12-Specialty Curriculum Suite
'use strict';

const assert = require('node:assert/strict');
const { CABG_CASES, CABG_WHO_ITEMS, CABG_TOOLS, CabgCase } = require('../apps/theatre/core/cabg.js');
const { evaluateOSATS, buildOperativeNote } = require('../apps/theatre/core/osats.js');
const { ATTENDING_BENCHMARKS, benchmarkPathMm, analyzeKinematics } = require('../apps/theatre/core/replay.js');
const { computeProgression } = require('../apps/theatre/core/curriculum.js');
const { DEFAULT_OSCE_PRESETS, evaluateOSCE } = require('../apps/theatre/core/exam.js');

function holdUntilCleared(sim, site, maxTicks = 95) {
  sim.moveRight(site.pos[0], site.pos[1]);
  sim.rightActive = true;
  for (let i = 0; i < maxTicks && !site.cleared; i++) sim.step();
  sim.rightActive = false;
  assert.ok(site.cleared, `Expected site ${site.id} to clear`);
}

// 1. Clean Attending-Ready Off-Pump CABG (LIMA-to-LAD w/ Octopus Stabilizer, IC Shunt, 6-Bite 8-0 Prolene & TTFM)
{
  assert.equal(Object.keys(CABG_CASES).length, 3);
  assert.equal(CABG_WHO_ITEMS.length, 5);
  assert.equal(CABG_TOOLS.length, 6);

  const sim = new CabgCase('proximal_lad_stenosis');
  assert.equal(sim.phase, 'briefing');
  assert.ok(sim.stElevMm >= 1.5);

  sim.markCTReviewed();
  assert.ok(sim.completeWhoTimeOut());
  assert.equal(sim.phase, 'epicardial_exposure');

  // Lock Octopus beating-heart suction stabilizer flanking mid-LAD
  sim.autoRetractOptimal();
  assert.ok(sim.tractionOptimal);

  // Phase 2: Epicardial Mid-LAD Exposure (3/3)
  sim.selectTool('dissector');
  for (const s of sim.anatomy.epicardialSites) holdUntilCleared(sim, s);
  assert.equal(sim.phase, 'lad_arteriotomy');

  // Phase 3: Proximal Silastic Snare & 6 mm Longitudinal LAD Arteriotomy (3/3)
  sim.selectTool('hook');
  for (const s of sim.anatomy.arteriotomySites) holdUntilCleared(sim, s);
  assert.equal(sim.phase, 'shunt_prep');

  // Phase 4: CO2 Blower & 1.75 mm Intracoronary Shunt Seating (3/3) + LIMA Free-Flow Safety View
  sim.selectTool('suction');
  for (const s of sim.anatomy.shuntSites) holdUntilCleared(sim, s);
  assert.ok(sim.cvsCriteria.allMet, 'Expected LIMA Free-Flow & Clean LAD Safety View criteria met');
  assert.ok(sim.confirmCVS(), 'Expected LIMA Free-Flow & LAD Safety View confirmation');
  assert.equal(sim.phase, 'lima_anastomosis');

  // Phase 5: 6-Bite Continuous 8-0 Prolene LIMA-to-LAD Parachute Anastomosis
  sim.selectTool('clipper');
  for (const site of sim.anatomy.anastomosisSites) {
    sim.moveRight(site.pos[0], site.pos[1]);
    const res = sim.performDiscreteAction();
    assert.ok(res.ok, `Expected 8-0 Prolene bite seated at ${site.id}`);
    for (let i = 0; i < 6; i++) sim.step();
  }
  assert.equal(sim.phase, 'ttfm_verify');

  // Phase 6: Transit-Time Flowmetry (TTFM) Patency Check & ST Normalization
  assert.ok(sim.verifyGraftFlow(), 'Expected TTFM graft flow verification to succeed');
  assert.equal(sim.ttfmVerified, true);
  assert.ok(sim.graftFlowMlMin >= 40, `Expected TTFM flow >= 40 mL/min, got ${sim.graftFlowMlMin}`);
  assert.ok(sim.graftPi <= 2.0, `Expected TTFM PI <= 2.0, got ${sim.graftPi}`);
  assert.ok(sim.stElevMm <= 0.2, `Expected ECG ST normalization <= 0.2 mm, got ${sim.stElevMm}`);
  for (let i = 0; i < 20; i++) sim.step();
  assert.ok(sim.readyToFinish, 'Expected CABG case readyToFinish');

  const record = sim.finishCase();
  assert.ok(record.completed);
  assert.equal(record.procedureType, 'cabg');
  assert.ok(record.replayFrames.length >= 10, 'Expected 5 Hz kinematic replay frames');

  const assessment = evaluateOSATS(record);
  assert.ok(assessment.verified, `Verification errors: ${assessment.verificationErrors.join('; ')}`);
  assert.ok(assessment.cvsConfirmedBeforeClipping);
  assert.ok(assessment.compositeScore >= 94, `Expected >= 94 OSATS score, got ${assessment.compositeScore}`);
  assert.equal(assessment.tier, 'Attending Ready');
  assert.equal(assessment.criticalSafetyEvents.length, 0);

  const note = buildOperativeNote(record, { name: 'Dr. A. Sharma', role: 'PGY-3 Resident', institution: 'Sim Lab' });
  assert.match(note.version, /^[789]\./);
  assert.equal(note.procedure.type, 'cabg');
  assert.ok(note.safetyChecklist.criticalViewOfSafety.confirmed);
  assert.match(note.operativeFindings.ttfmGraftFlowmetry, /mL\/min/);

  const kin = analyzeKinematics(record);
  assert.ok(kin.benchmarkPathMm > 0);
  assert.ok(kin.pathEconomyPct > 0 && kin.pathEconomyPct <= 100);
  assert.ok(kin.cues.some((c) => c.type === 'lima_safety_confirmed'));
  assert.ok(kin.cues.some((c) => c.type === 'ttfm_flow_verified'));
}

// 2. Safety Gate: Premature 8-0 Prolene Anastomosis Blocked Prior to LIMA & LAD Safety View
{
  const sim = new CabgCase('left_main_triple_vessel');
  sim.completeWhoTimeOut();
  sim.selectTool('clipper');
  sim.moveRight(sim.anatomy.anastomosisSites[0].pos[0], sim.anatomy.anastomosisSites[0].pos[1]);
  const blocked = sim.performDiscreteAction();
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reason, 'safety_unconfirmed');
  assert.equal(sim.metrics.prematureAnastomosisAttempts, 1);
}

// 3. Hazard Cap: LV Free-Wall / 1st Diagonal Laceration caps OSATS <= 30 & triggers Hemorrhage Control
{
  const sim = new CabgCase('calcified_intramyocardial_lad');
  sim.completeWhoTimeOut();
  sim.autoRetractOptimal();
  sim.selectTool('dissector');
  sim.moveRight(sim.anatomy.lvFreeWallCenter[0], sim.anatomy.lvFreeWallCenter[1]);
  sim.rightActive = true;
  sim.step();
  sim.rightActive = false;
  assert.equal(sim.lvWallInjury, true);
  assert.equal(sim.metrics.activeBleed, true);

  // Control bleed with Surgicel / Epicardial Pack [6]
  sim.selectTool('pad');
  sim.moveRight(sim.bleed.pos[0], sim.bleed.pos[1]);
  sim.rightActive = true;
  for (let i = 0; i < 50 && sim.metrics.activeBleed; i++) sim.step();
  sim.rightActive = false;
  assert.equal(sim.metrics.activeBleed, false);

  const rec = sim.finishCase();
  rec.completed = true;
  const assessment = evaluateOSATS(rec);
  assert.ok(assessment.compositeScore <= 30, `Expected LV free-wall injury cap <= 30, got ${assessment.compositeScore}`);
  assert.equal(assessment.tier, 'Remediation Required');
  assert.ok(assessment.criticalSafetyEvents.some((e) => e.includes('Left Ventricular Free-Wall')));
}

// 4. Hazard Cap: Left Phrenic Nerve / LIMA Pedicle Injury caps OSATS <= 34
{
  const sim = new CabgCase('proximal_lad_stenosis');
  sim.completeWhoTimeOut();
  sim.autoRetractOptimal();
  sim.selectTool('hook');
  sim.moveRight(sim.anatomy.phrenicPedicleCenter[0], sim.anatomy.phrenicPedicleCenter[1]);
  sim.rightActive = true;
  sim.step();
  sim.rightActive = false;
  assert.equal(sim.phrenicInjury, true);

  const rec = sim.finishCase();
  rec.completed = true;
  const assessment = evaluateOSATS(rec);
  assert.ok(assessment.compositeScore <= 34, `Expected phrenic/LIMA injury cap <= 34, got ${assessment.compositeScore}`);
  assert.equal(assessment.tier, 'Remediation Required');
}

// 5. All 12 Attending Benchmarks + Station 9 Cardiac OSCE + 12-Specialty Curriculum Progression
{
  const allTwelveProcs = [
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
  for (const proc of allTwelveProcs) {
    assert.ok(Array.isArray(ATTENDING_BENCHMARKS[proc]) && ATTENDING_BENCHMARKS[proc].length >= 4, `Missing benchmark for ${proc}`);
    assert.ok(benchmarkPathMm(proc) > 15, `Expected benchmarkPathMm(${proc}) > 15 mm`);
  }

  const cabgPreset = DEFAULT_OSCE_PRESETS.find((p) => p.id === 'osce_cardiac_cabg');
  assert.ok(cabgPreset, 'Expected Station 9 Cardiothoracic CABG OSCE preset');
  const osceRes = evaluateOSCE(
    { completed: true, durationS: 68 },
    { verified: true, compositeScore: 96, criticalSafetyEvents: [] },
    cabgPreset
  );
  assert.equal(osceRes.passed, true);
  assert.equal(osceRes.verdict, 'OSCE PASS');

  const allTwelveCases = [
    'standard_cholelithiasis',
    'uncomplicated_appendicitis',
    'femoral_laceration',
    'indirect_inguinal',
    'tension_pneumothorax',
    'standard_obesity',
    'facial_trauma_cico',
    'cecal_adenocarcinoma',
    'temporal_edh_lucid',
    'fetal_distress_stat',
    'midshaft_transverse_femur',
    'proximal_lad_stenosis',
  ].map((caseId, i) => ({
    surgeonId: 'surg_1',
    caseId,
    completed: true,
    compositeScore: 96,
    cvsConfirmed: true,
    cbdInjury: false,
    createdAt: `2026-12-30T15:${String(i).padStart(2, '0')}:00Z`,
  }));
  const prog = computeProgression(allTwelveCases, 'surg_1');
  assert.equal(prog.totalSpecialties, 12);
  assert.equal(prog.autonomousCount, 12);
  assert.equal(prog.curriculumCompletionPct, Math.round((12 / prog.totalSpecialties) * 100));
  assert.equal(prog.curriculumCompletionPct, 100);
}

console.log('PASS Omega Virtual OT 7.1 Cardiothoracic Off-Pump CABG (LIMA-to-LAD + TTFM) + 12-Specialty Curriculum Suite');
