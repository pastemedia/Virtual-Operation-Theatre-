// Omega Virtual OT 6.8 — Emergency Burr Hole Craniotomy (Acute EDH) + Acute Care Board Circuit + 9-Specialty Curriculum Test Suite
'use strict';

const assert = require('node:assert/strict');
const { CRANIOTOMY_CASES, CRANIOTOMY_WHO_ITEMS, CRANIOTOMY_TOOLS, CraniotomyCase } = require('../apps/theatre/core/craniotomy.js');
const { evaluateOSATS, buildOperativeNote } = require('../apps/theatre/core/osats.js');
const { analyzeKinematics } = require('../apps/theatre/core/replay.js');
const { computeProgression } = require('../apps/theatre/core/curriculum.js');
const { DEFAULT_OSCE_CIRCUITS, evaluateOSCE, evaluateOSCECircuit } = require('../apps/theatre/core/exam.js');

function holdUntilCleared(sim, site, maxTicks = 80) {
  sim.moveRight(site.pos[0], site.pos[1]);
  sim.rightActive = true;
  for (let i = 0; i < maxTicks && !site.cleared; i++) sim.step();
  sim.rightActive = false;
  assert.ok(site.cleared, `Expected site ${site.id} to clear`);
}

// 1. Clean Attending-Ready Emergency Burr Hole Craniotomy (Acute Temporal EDH)
{
  assert.equal(Object.keys(CRANIOTOMY_CASES).length, 3);
  assert.equal(CRANIOTOMY_WHO_ITEMS.length, 5);
  assert.equal(CRANIOTOMY_TOOLS.length, 6);

  const sim = new CraniotomyCase('temporal_edh_lucid');
  assert.equal(sim.phase, 'briefing');
  assert.equal(sim.icpMmHg, 34);
  assert.ok(sim.vitals.sys >= 170 && sim.vitals.hr <= 60, 'Expected Cushing reflex vitals on presentation');

  sim.markCTReviewed();
  assert.ok(sim.completeWhoTimeOut());
  assert.equal(sim.phase, 'scalp_exposure');

  // Lock self-retaining Weitlaner retractor
  sim.autoRetractOptimal();
  assert.ok(sim.tractionOptimal);

  // Phase 2: Pterion Scalp & Pericranium Exposure (3/3)
  sim.selectTool('dissector');
  for (const s of sim.anatomy.exposureSites) holdUntilCleared(sim, s);
  assert.equal(sim.phase, 'burr_craniotomy');

  // Phase 3: Controlled Perforator Burr Hole Craniotomy (3/3)
  sim.selectTool('hook');
  for (const s of sim.anatomy.burrSites) holdUntilCleared(sim, s);
  assert.equal(sim.phase, 'clot_evacuation');
  assert.ok(sim.icpMmHg < 30, 'Burr hole craniotomy should immediately relieve partial ICP');

  // Phase 4: Frazier Suction EDH Clot Evacuation (3/3)
  sim.selectTool('suction');
  for (const s of sim.anatomy.clotSites) holdUntilCleared(sim, s);
  assert.equal(sim.phase, 'mma_hemostasis');
  assert.equal(sim.clotVolumeMl, 0);
  assert.ok(sim.icpMmHg <= 15, `Expected normalized ICP <= 15 mmHg after clot evacuation, got ${sim.icpMmHg}`);
  assert.ok(sim.midlineShiftMm <= 2.0, `Expected midline shift resolved <= 2 mm, got ${sim.midlineShiftMm}`);

  // Phase 5: Bipolar Coagulation of all 3 Middle Meningeal Artery branches
  sim.selectTool('clipper');
  for (const site of sim.anatomy.mmaSites) {
    sim.moveRight(site.pos[0], site.pos[1]);
    const res = sim.performDiscreteAction();
    assert.ok(res.ok, `Expected MMA coagulation at ${site.id}`);
    for (let i = 0; i < 6; i++) sim.step();
  }
  assert.ok(sim.cvsCriteria.allMet, 'Expected Cranial Hemostasis Safety View criteria met');
  assert.ok(sim.confirmCVS(), 'Expected Cranial Hemostasis Safety View confirmed');
  assert.equal(sim.phase, 'tackup_closure');

  // Phase 6: Place 3x 4-0 Nurolon Dural Tack-Up Sutures + Verify ICP Decompression
  sim.selectTool('shears');
  for (const site of sim.anatomy.tackupSites) {
    sim.moveRight(site.pos[0], site.pos[1]);
    const res = sim.performDiscreteAction();
    assert.ok(res.ok, `Expected dural tack-up suture at ${site.id}`);
    for (let i = 0; i < 6; i++) sim.step();
  }
  assert.ok(sim.verifyDecompression(), 'Expected ICP decompression verification to succeed');
  for (let i = 0; i < 20; i++) sim.step();
  assert.ok(sim.readyToFinish, 'Expected craniotomy case readyToFinish');

  const record = sim.finishCase();
  assert.ok(record.completed);
  assert.equal(record.procedureType, 'craniotomy');
  assert.ok(record.replayFrames.length >= 10, 'Expected 5 Hz kinematic replay frames');

  const assessment = evaluateOSATS(record);
  assert.ok(assessment.verified, `Verification errors: ${assessment.verificationErrors.join('; ')}`);
  assert.ok(assessment.cvsConfirmedBeforeClipping);
  assert.ok(assessment.compositeScore >= 94, `Expected >= 94 OSATS score, got ${assessment.compositeScore}`);
  assert.equal(assessment.tier, 'Attending Ready');
  assert.equal(assessment.criticalSafetyEvents.length, 0);

  const note = buildOperativeNote(record, { name: 'Dr. A. Sharma', role: 'PGY-3 Resident', institution: 'Sim Lab' });
  assert.match(note.version, /^[6789]\./);
  assert.equal(note.procedure.type, 'craniotomy');
  assert.ok(note.safetyChecklist.criticalViewOfSafety.confirmed);
  assert.equal(note.operativeFindings.decompressionVerified, true);

  const kin = analyzeKinematics(record);
  assert.ok(kin.cues.some((c) => c.type === 'craniotomy_decompressed'));
  assert.ok(kin.cues.some((c) => c.type === 'cranial_safety_confirmed'));
  assert.ok(kin.cues.some((c) => c.type === 'icp_decompression_verified'));
}

// 2. Safety Enforcement: Premature Dural Tack-Up Suture Blocked Prior to Cranial Hemostasis Safety View
{
  const sim = new CraniotomyCase('temporal_edh_lucid');
  sim.completeWhoTimeOut();
  sim.selectTool('shears');
  sim.moveRight(sim.anatomy.tackupSites[0].pos[0], sim.anatomy.tackupSites[0].pos[1]);
  const blocked = sim.performDiscreteAction();
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reason, 'safety_unconfirmed');
  assert.equal(sim.metrics.prematureTackupAttempts, 1);
}

// 3. Hazard Cap: Superior Sagittal Sinus Laceration caps OSATS <= 28 & triggers Remediation Required
{
  const sim = new CraniotomyCase('sinus_adjacent_edh');
  sim.completeWhoTimeOut();
  sim.autoRetractOptimal();
  sim.selectTool('dissector');
  for (const s of sim.anatomy.exposureSites) holdUntilCleared(sim, s);
  sim.selectTool('hook');
  // Violate Superior Sagittal Sinus
  sim.moveRight(sim.anatomy.sinusCenter[0], sim.anatomy.sinusCenter[1]);
  sim.rightActive = true;
  sim.step();
  sim.rightActive = false;
  assert.equal(sim.sinusInjury, true);
  assert.equal(sim.metrics.activeBleed, true);

  // Control bleed with Bone Wax / Gelfoam [6]
  sim.selectTool('pad');
  sim.moveRight(sim.bleed.pos[0], sim.bleed.pos[1]);
  sim.rightActive = true;
  for (let i = 0; i < 40 && sim.metrics.activeBleed; i++) sim.step();
  sim.rightActive = false;
  assert.equal(sim.metrics.activeBleed, false);

  // Complete rest of procedure to check hard OSATS safety cap
  sim.selectTool('hook');
  for (const s of sim.anatomy.burrSites) holdUntilCleared(sim, s);
  sim.selectTool('suction');
  for (const s of sim.anatomy.clotSites) holdUntilCleared(sim, s);
  // Suction residual pool if any
  sim.rightActive = true;
  for (let i = 0; i < 40 && sim.poolMl > 4; i++) sim.step();
  sim.rightActive = false;
  sim.selectTool('clipper');
  for (const site of sim.anatomy.mmaSites) {
    sim.moveRight(site.pos[0], site.pos[1]);
    sim.performDiscreteAction();
  }
  const rec = sim.finishCase();
  // Simulate completed record with sinus injury to verify strict cap <= 28
  rec.completed = true;
  const assessment = evaluateOSATS(rec);
  assert.ok(assessment.compositeScore <= 28, `Expected sinus injury cap <= 28, got ${assessment.compositeScore}`);
  assert.equal(assessment.tier, 'Remediation Required');
  assert.ok(assessment.criticalSafetyEvents.some((e) => e.includes('Sagittal Sinus')));
}

// 4. Hazard Cap: Perforator Drill Plunge Into Temporal Cortex caps OSATS <= 35
{
  const sim = new CraniotomyCase('high_icp_herniation');
  sim.completeWhoTimeOut();
  sim.autoRetractOptimal();
  sim.selectTool('dissector');
  for (const s of sim.anatomy.exposureSites) holdUntilCleared(sim, s);
  sim.selectTool('hook');
  sim.moveRight(sim.anatomy.cortexCenter[0], sim.anatomy.cortexCenter[1]);
  sim.rightActive = true;
  sim.step();
  sim.rightActive = false;
  assert.equal(sim.corticalPlunge, true);
  const rec = sim.finishCase();
  rec.completed = true;
  const assessment = evaluateOSATS(rec);
  assert.ok(assessment.compositeScore <= 35, `Expected cortical plunge cap <= 35, got ${assessment.compositeScore}`);
  assert.equal(assessment.tier, 'Remediation Required');
}

// 5. Acute Care & Neurotrauma Board Circuit + 9-Specialty Curriculum Progression
{
  const neuroCircuit = DEFAULT_OSCE_CIRCUITS.find((c) => c.id === 'circuit_neuro_acute');
  assert.ok(neuroCircuit, 'Expected Acute Care & Neurotrauma Board Circuit');
  assert.equal(neuroCircuit.stations.length, 3);
  assert.equal(neuroCircuit.stations[2].procedureType, 'craniotomy');

  const stRes = neuroCircuit.stations.map((st) =>
    evaluateOSCE(
      { completed: true, durationS: 48.0 },
      { verified: true, compositeScore: 96, criticalSafetyEvents: [] },
      st
    )
  );
  const summary = evaluateOSCECircuit(neuroCircuit, stRes);
  assert.equal(summary.passed, true);
  assert.equal(summary.passedCount, 3);
  assert.equal(summary.verdict, 'BOARD CIRCUIT PASS');

  const allNine = [
    'standard_cholelithiasis',
    'uncomplicated_appendicitis',
    'femoral_laceration',
    'indirect_inguinal',
    'tension_pneumothorax',
    'standard_obesity',
    'facial_trauma_cico',
    'cecal_adenocarcinoma',
    'temporal_edh_lucid',
  ].map((caseId, i) => ({
    surgeonId: 'surg_1',
    caseId,
    completed: true,
    compositeScore: 96,
    cvsConfirmed: true,
    cbdInjury: false,
    createdAt: `2026-12-30T10:0${i}:00Z`,
  }));
  const prog = computeProgression(allNine, 'surg_1');
  assert.ok(prog.totalSpecialties >= 9, `Expected >= 9 specialties, got ${prog.totalSpecialties}`);
  assert.equal(prog.autonomousCount, 9);
  assert.equal(prog.curriculumCompletionPct, Math.round((9 / prog.totalSpecialties) * 100));
}

console.log('PASS Omega Virtual OT 6.8 Craniotomy (Acute EDH) + Acute Care Board Circuit + 9-Specialty Curriculum Suite');
