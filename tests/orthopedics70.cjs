// Omega Virtual OT 7.0 — Orthopedic Trauma Femoral IM Nailing (C-Arm) + Polytrauma Board Circuit + 11-Specialty Curriculum Suite
'use strict';

const assert = require('node:assert/strict');
const { ORTHO_CASES, ORTHO_WHO_ITEMS, ORTHO_TOOLS, OrthopedicsCase } = require('../apps/theatre/core/orthopedics.js');
const { evaluateOSATS, buildOperativeNote } = require('../apps/theatre/core/osats.js');
const { ATTENDING_BENCHMARKS, benchmarkPathMm, analyzeKinematics } = require('../apps/theatre/core/replay.js');
const { computeProgression } = require('../apps/theatre/core/curriculum.js');
const { DEFAULT_OSCE_PRESETS, DEFAULT_OSCE_CIRCUITS, evaluateOSCE, evaluateOSCECircuit } = require('../apps/theatre/core/exam.js');

function holdUntilCleared(sim, site, maxTicks = 85) {
  sim.moveRight(site.pos[0], site.pos[1]);
  sim.rightActive = true;
  for (let i = 0; i < maxTicks && !site.cleared; i++) sim.step();
  sim.rightActive = false;
  assert.ok(site.cleared, `Expected site ${site.id} to clear`);
}

// 1. Clean Attending-Ready AO/OTA 32-A3 Midshaft Femoral Shaft IM Nailing w/ Live C-Arm
{
  assert.equal(Object.keys(ORTHO_CASES).length, 3);
  assert.equal(ORTHO_WHO_ITEMS.length, 5);
  assert.equal(ORTHO_TOOLS.length, 6);

  const sim = new OrthopedicsCase('midshaft_transverse_femur');
  assert.equal(sim.phase, 'briefing');
  assert.equal(sim.shorteningMm, 24);
  assert.equal(sim.varusDeg, 14);

  sim.markCTReviewed();
  assert.ok(sim.completeWhoTimeOut());
  assert.equal(sim.phase, 'fracture_reduction');

  // Lock axial fracture-table traction & toggle live C-Arm fluoroscopy
  sim.autoRetractOptimal();
  assert.ok(sim.tractionOptimal);
  assert.equal(sim.toggleFluoroOverlay(), true);
  assert.equal(sim.fluoroShots, 1);

  // Phase 2: 3-Axis Closed Fracture Reduction
  sim.selectTool('dissector');
  for (const s of sim.anatomy.reductionSites) holdUntilCleared(sim, s);
  assert.equal(sim.phase, 'entry_guidewire');
  assert.equal(sim.shorteningMm, 0);
  assert.equal(sim.varusDeg, 0);

  // Phase 3: Trochanteric Entry & Central Ball-Tip Guidewire (3/3)
  sim.selectTool('hook');
  for (const s of sim.anatomy.guidewireSites) holdUntilCleared(sim, s);
  assert.ok(sim.cvsCriteria.allMet, 'Expected C-Arm Reduction & Guidewire Safety View criteria met');
  assert.ok(sim.confirmCVS(), 'Expected C-Arm Reduction & Guidewire confirmation');
  assert.equal(sim.phase, 'canal_reaming');

  // Phase 4: Sequential Flexible IM Canal Reaming (3/3)
  sim.selectTool('suction');
  for (const s of sim.anatomy.reamingSites) holdUntilCleared(sim, s);
  assert.equal(sim.phase, 'nail_interlock');

  // Phase 5: 4x Titanium IM Nail Interlocking Bolts (2 proximal + 2 distal)
  sim.selectTool('clipper');
  for (const site of sim.anatomy.interlockSites) {
    sim.moveRight(site.pos[0], site.pos[1]);
    const res = sim.performDiscreteAction();
    assert.ok(res.ok, `Expected interlocking bolt seated at ${site.id}`);
    for (let i = 0; i < 6; i++) sim.step();
  }
  assert.equal(sim.phase, 'fluoro_verify');

  // Phase 6: Final AP/Lateral C-Arm Verification Shot
  assert.ok(sim.takeFluoroShot(), 'Expected final AP/Lat C-Arm verification to succeed');
  assert.equal(sim.fluoroConfirmed, true);
  for (let i = 0; i < 20; i++) sim.step();
  assert.ok(sim.readyToFinish, 'Expected orthopedics case readyToFinish');

  const record = sim.finishCase();
  assert.ok(record.completed);
  assert.equal(record.procedureType, 'orthopedics');
  assert.ok(record.replayFrames.length >= 10, 'Expected 5 Hz kinematic replay frames');

  const assessment = evaluateOSATS(record);
  assert.ok(assessment.verified, `Verification errors: ${assessment.verificationErrors.join('; ')}`);
  assert.ok(assessment.cvsConfirmedBeforeClipping);
  assert.ok(assessment.compositeScore >= 94, `Expected >= 94 OSATS score, got ${assessment.compositeScore}`);
  assert.equal(assessment.tier, 'Attending Ready');
  assert.equal(assessment.criticalSafetyEvents.length, 0);

  const note = buildOperativeNote(record, { name: 'Dr. A. Sharma', role: 'PGY-3 Resident', institution: 'Sim Lab' });
  assert.match(note.version, /^[789]\./);
  assert.equal(note.procedure.type, 'orthopedics');
  assert.ok(note.safetyChecklist.criticalViewOfSafety.confirmed);
  assert.match(note.operativeFindings.cArmFluoroscopyAlara, /Confirmed/);

  const kin = analyzeKinematics(record);
  assert.ok(kin.benchmarkPathMm > 0);
  assert.ok(kin.pathEconomyPct > 0 && kin.pathEconomyPct <= 100);
  assert.ok(kin.cues.some((c) => c.type === 'reduction_guidewire_confirmed'));
  assert.ok(kin.cues.some((c) => c.type === 'fluoro_final_verified'));
}

// 2. Safety Gate: Premature IM Nail Interlocking Blocked Prior to C-Arm Reduction & Guidewire Verification
{
  const sim = new OrthopedicsCase('comminuted_polytrauma_femur');
  sim.completeWhoTimeOut();
  sim.selectTool('clipper');
  sim.moveRight(sim.anatomy.interlockSites[0].pos[0], sim.anatomy.interlockSites[0].pos[1]);
  const blocked = sim.performDiscreteAction();
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reason, 'safety_unconfirmed');
  assert.equal(sim.metrics.prematureNailAttempts, 1);
}

// 3. Hazard Cap: Medial Femoral Artery / NV Bundle Injury caps OSATS <= 30 & triggers Hemorrhage Control
{
  const sim = new OrthopedicsCase('subtrochanteric_proximal_femur');
  sim.completeWhoTimeOut();
  sim.autoRetractOptimal();
  sim.selectTool('hook');
  sim.moveRight(sim.anatomy.femoralVascularCenter[0], sim.anatomy.femoralVascularCenter[1]);
  sim.rightActive = true;
  sim.step();
  sim.rightActive = false;
  assert.equal(sim.femoralVascularInjury, true);
  assert.equal(sim.metrics.activeBleed, true);

  // Control bleed with Hemostatic Pack [6]
  sim.selectTool('pad');
  sim.moveRight(sim.bleed.pos[0], sim.bleed.pos[1]);
  sim.rightActive = true;
  for (let i = 0; i < 50 && sim.metrics.activeBleed; i++) sim.step();
  sim.rightActive = false;
  assert.equal(sim.metrics.activeBleed, false);

  const rec = sim.finishCase();
  rec.completed = true;
  const assessment = evaluateOSATS(rec);
  assert.ok(assessment.compositeScore <= 30, `Expected femoral vascular injury cap <= 30, got ${assessment.compositeScore}`);
  assert.equal(assessment.tier, 'Remediation Required');
  assert.ok(assessment.criticalSafetyEvents.some((e) => e.includes('Medial Femoral Artery')));
}

// 4. Hazard Cap: Posterior Cortex Blowout / Sciatic Nerve Injury caps OSATS <= 36
{
  const sim = new OrthopedicsCase('midshaft_transverse_femur');
  sim.completeWhoTimeOut();
  sim.autoRetractOptimal();
  sim.selectTool('hook');
  sim.moveRight(sim.anatomy.sciaticNerveCenter[0], sim.anatomy.sciaticNerveCenter[1]);
  sim.rightActive = true;
  sim.step();
  sim.rightActive = false;
  assert.equal(sim.sciaticCortexInjury, true);

  const rec = sim.finishCase();
  rec.completed = true;
  const assessment = evaluateOSATS(rec);
  assert.ok(assessment.compositeScore <= 36, `Expected sciatic/cortex injury cap <= 36, got ${assessment.compositeScore}`);
  assert.equal(assessment.tier, 'Remediation Required');
}

// 5. All 11 Attending Benchmarks + Polytrauma Board Circuit + 11-Specialty Curriculum Progression
{
  const allElevenProcs = [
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
  ];
  for (const proc of allElevenProcs) {
    assert.ok(Array.isArray(ATTENDING_BENCHMARKS[proc]) && ATTENDING_BENCHMARKS[proc].length >= 4, `Missing benchmark for ${proc}`);
    assert.ok(benchmarkPathMm(proc) > 15, `Expected benchmarkPathMm(${proc}) > 15 mm`);
  }

  const orthoPreset = DEFAULT_OSCE_PRESETS.find((p) => p.id === 'osce_ortho_femur');
  assert.ok(orthoPreset, 'Expected Station 8 Orthopedic OSCE preset');
  const polyCircuit = DEFAULT_OSCE_CIRCUITS.find((c) => c.id === 'circuit_polytrauma_ortho');
  assert.ok(polyCircuit && polyCircuit.stations.length === 3, 'Expected Polytrauma & Orthopedic Salvage Circuit');
  const stRes = polyCircuit.stations.map((st) =>
    evaluateOSCE({ completed: true, durationS: 50 }, { verified: true, compositeScore: 96, criticalSafetyEvents: [] }, st)
  );
  const summary = evaluateOSCECircuit(polyCircuit, stRes);
  assert.equal(summary.passed, true);
  assert.equal(summary.verdict, 'BOARD CIRCUIT PASS');

  const allElevenCases = [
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
  ].map((caseId, i) => ({
    surgeonId: 'surg_1',
    caseId,
    completed: true,
    compositeScore: 96,
    cvsConfirmed: true,
    cbdInjury: false,
    createdAt: `2026-12-30T14:${String(i).padStart(2, '0')}:00Z`,
  }));
  const prog = computeProgression(allElevenCases, 'surg_1');
  assert.ok(prog.totalSpecialties >= 11, `Expected >= 11 specialties, got ${prog.totalSpecialties}`);
  assert.equal(prog.autonomousCount, 11);
  assert.equal(prog.curriculumCompletionPct, Math.round((11 / prog.totalSpecialties) * 100));
}

console.log('PASS Omega Virtual OT 7.0 Orthopedic Femur IM Nail (C-Arm) + Polytrauma Board Circuit + 11-Specialty Curriculum Suite');
