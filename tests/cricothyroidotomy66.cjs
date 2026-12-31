'use strict';

const assert = require('node:assert/strict');
const {
  CRIC_CASES,
  CRIC_WHO_ITEMS,
  CricothyroidotomyCase,
} = require('../apps/theatre/core/cricothyroidotomy.js');
const {
  verifyCricothyroidotomyTimeline,
  evaluateOSATS,
  buildOperativeNote,
} = require('../apps/theatre/core/osats.js');
const { analyzeKinematics } = require('../apps/theatre/core/replay.js');
const { computeProgression } = require('../apps/theatre/core/curriculum.js');
const {
  DEFAULT_OSCE_CIRCUITS,
  evaluateOSCE,
  evaluateOSCECircuit,
} = require('../apps/theatre/core/exam.js');

function runCleanCric(caseId) {
  const sim = new CricothyroidotomyCase(caseId);
  const startSpo2 = sim.vitals.spo2;
  sim.markCTReviewed();
  for (const item of CRIC_WHO_ITEMS) sim.toggleWhoCheck(item.id, true);
  assert.equal(sim.completeWhoTimeOut(), true);
  assert.equal(sim.phase, 'laryngeal_handshake');

  sim.autoRetractOptimal();
  sim.selectTool('hook');
  for (const site of sim.anatomy.skinSites) {
    sim.moveRight(site.pos[0], site.pos[1]);
    sim.rightActive = true;
    for (let i = 0; i < 45 && !site.cleared; i++) sim.step();
    sim.rightActive = false;
    assert.equal(site.cleared, true, `${caseId} skin site ${site.id} should clear`);
  }
  assert.equal(sim.phase, 'membrane_incision');

  // Stab lower membrane with #10 scalpel then dilate with Trousseau dilator
  const stab = sim.anatomy.membraneSites[0];
  sim.moveRight(stab.pos[0], stab.pos[1]);
  sim.rightActive = true;
  for (let i = 0; i < 45 && !stab.cleared; i++) sim.step();
  sim.rightActive = false;
  assert.equal(stab.cleared, true);

  sim.selectTool('dissector');
  const dilate = sim.anatomy.membraneSites[1];
  sim.moveRight(dilate.pos[0], dilate.pos[1]);
  sim.rightActive = true;
  for (let i = 0; i < 45 && !dilate.cleared; i++) sim.step();
  sim.rightActive = false;
  assert.equal(dilate.cleared, true);
  assert.equal(sim.phase, 'bougie_confirmation');

  // Verify CICO hypoxemia progressed while apneic
  assert.ok(sim.vitals.spo2 < startSpo2, 'SpO2 should drop during apneic CICO phase');

  assert.equal(sim.insertBougie(), true);
  assert.equal(sim.cvsCriteria.allMet, true);
  assert.equal(sim.confirmCVS(), true);
  assert.equal(sim.phase, 'tube_ventilation');

  sim.selectTool('clipper');
  for (const target of sim.anatomy.ettTargets) {
    sim.moveRight(target.pos[0], target.pos[1]);
    assert.equal(sim.performDiscreteAction().ok, true);
    for (let i = 0; i < 8; i++) sim.step();
  }
  assert.equal(sim.confirmVentilation(), true);
  assert.equal(sim.phase, 'tube_fixation');
  for (let i = 0; i < 40; i++) sim.step();
  assert.ok(sim.vitals.spo2 >= 96, `SpO2 should rebound >= 96% after BVM ventilation, got ${sim.vitals.spo2}`);
  assert.ok(sim.vitals.etco2 >= 35, `EtCO2 should normalize >= 35 mmHg, got ${sim.vitals.etco2}`);

  sim.selectTool('shears');
  for (const s of sim.anatomy.sutureSites) {
    sim.moveRight(s.pos[0], s.pos[1]);
    assert.equal(sim.performDiscreteAction().ok, true);
    for (let i = 0; i < 8; i++) sim.step();
  }
  assert.equal(sim.readyToFinish, true);
  return sim.finishCase();
}

// 1. Clean runs across all 3 CICO Airway Rescue cases
let cleanRecord = null;
let cleanEval = null;
for (const caseId of Object.keys(CRIC_CASES)) {
  const record = runCleanCric(caseId);
  assert.equal(record.completed, true);
  assert.equal(record.version, '6.6.0');
  assert.equal(record.procedureType, 'cricothyroidotomy');
  assert.ok(record.replayFrames.length >= 12);

  const v = verifyCricothyroidotomyTimeline(record);
  assert.equal(v.valid, true, `Timeline errors for ${caseId}: ${v.errors.join('; ')}`);

  const evalRes = evaluateOSATS(record);
  assert.equal(evalRes.verified, true);
  assert.ok(evalRes.compositeScore >= 90, `${caseId} clean run should score >= 90, got ${evalRes.compositeScore}`);
  assert.equal(evalRes.tier, 'Attending Ready');
  assert.equal(evalRes.criticalSafetyEvents.length, 0);

  const note = buildOperativeNote(record, { name: 'Dr. A. Sharma', role: 'PGY-3 Resident', institution: 'Sim Lab' });
  assert.match(note.version, /^[6789]\./);
  assert.equal(note.procedure.type, 'cricothyroidotomy');
  assert.equal(note.safetyChecklist.criticalViewOfSafety.confirmed, true);
  assert.equal(note.operativeFindings.bougieConfirmed, true);
  assert.equal(note.operativeFindings.ventilationEtCO2Confirmed, true);
  assert.equal(note.operativeFindings.carotidInjury, false);
  assert.equal(note.operativeFindings.posteriorWallInjury, false);

  const kin = analyzeKinematics(record);
  assert.ok(kin.cues.some((c) => c.type === 'airway_bougie_inserted'));
  assert.ok(kin.cues.some((c) => c.type === 'tracheal_confirmed'));
  assert.ok(kin.cues.some((c) => c.type === 'etco2_confirmed'));
  assert.ok(kin.cues.some((c) => c.type === 'flange_suture_placed'));

  if (caseId === 'facial_trauma_cico') {
    cleanRecord = record;
    cleanEval = evalRes;
  }
}

// 2. Premature 6.0 mm ETT insertion prior to gum-elastic bougie confirmation is blocked
{
  const sim = new CricothyroidotomyCase('facial_trauma_cico');
  for (const item of CRIC_WHO_ITEMS) sim.toggleWhoCheck(item.id, true);
  sim.completeWhoTimeOut();
  sim.selectTool('clipper');
  sim.moveRight(0, -1.5);
  const res = sim.performDiscreteAction();
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'bougie_required');
  assert.equal(sim.metrics.prematureTubeAttempts, 1);
}

// 3. Lateral carotid / IJV sheath injury triggers hemorrhage & caps OSATS <= 45
{
  const sim = new CricothyroidotomyCase('anaphylactic_laryngeal_edema');
  for (const item of CRIC_WHO_ITEMS) sim.toggleWhoCheck(item.id, true);
  sim.completeWhoTimeOut();
  sim.selectTool('hook');
  sim.moveRight(10.5, 0); // Lateral carotid violation!
  sim.rightActive = true;
  sim.step();
  sim.rightActive = false;
  assert.equal(sim.carotidInjury, true);
  assert.equal(sim.metrics.activeBleed, true);

  // Tamponade bleeding
  sim.selectTool('pad');
  sim.moveRight(sim.bleed.pos[0], sim.bleed.pos[1]);
  sim.rightActive = true;
  for (let i = 0; i < 40 && sim.metrics.activeBleed; i++) sim.step();
  sim.rightActive = false;
  assert.equal(sim.metrics.activeBleed, false);

  const rec = sim.exportRecord();
  rec.completed = true;
  const ev = evaluateOSATS(rec);
  assert.ok(ev.compositeScore <= 45, `Carotid injury should cap <= 45, got ${ev.compositeScore}`);
  assert.equal(ev.tier, 'Remediation Required');
  assert.ok(ev.criticalSafetyEvents.some((e) => e.toLowerCase().includes('carotid')));
}

// 4. Inferior / Posterior tracheal wall perforation caps OSATS <= 45
{
  const sim = new CricothyroidotomyCase('obese_short_neck_cico');
  for (const item of CRIC_WHO_ITEMS) sim.toggleWhoCheck(item.id, true);
  sim.completeWhoTimeOut();
  sim.selectTool('hook');
  sim.moveRight(0, -13.0); // Below cricoid / posterior tracheal wall violation!
  sim.rightActive = true;
  sim.step();
  sim.rightActive = false;
  assert.equal(sim.posteriorWallInjury, true);
  const rec = sim.exportRecord();
  rec.completed = true;
  const ev = evaluateOSATS(rec);
  assert.ok(ev.compositeScore <= 45);
  assert.equal(ev.tier, 'Remediation Required');
  assert.ok(ev.criticalSafetyEvents.some((e) => e.toLowerCase().includes('posterior tracheal')));
}

// 5. Multi-Station Residency Board OSCE Circuit Evaluation
{
  assert.ok(DEFAULT_OSCE_CIRCUITS.length >= 2);
  const traumaCircuit = DEFAULT_OSCE_CIRCUITS[0];
  assert.equal(traumaCircuit.stations.length, 3);
  const st1 = evaluateOSCE(cleanRecord, cleanEval, traumaCircuit.stations[0]);
  assert.equal(st1.passed, true);
  const st2 = { ...st1, scenarioId: 'st2', passed: true, achievedScore: 95, durationS: 42.0 };
  const st3 = { ...st1, scenarioId: 'st3', passed: true, achievedScore: 97, durationS: 51.0 };
  const summaryPass = evaluateOSCECircuit(traumaCircuit, [st1, st2, st3]);
  assert.equal(summaryPass.passed, true);
  assert.equal(summaryPass.verdict, 'BOARD CIRCUIT PASS');
  assert.equal(summaryPass.passedCount, 3);

  const summaryFail = evaluateOSCECircuit(traumaCircuit, [st1, { ...st2, passed: false }, st3]);
  assert.equal(summaryFail.passed, false);
  assert.equal(summaryFail.passedCount, 2);
}

// 6. 7-Specialty Competency Curriculum Progression
{
  const prog = computeProgression(
    [
      { surgeonId: 'surg_1', caseId: 'standard_cholelithiasis', completed: true, compositeScore: 95, cvsConfirmed: true },
      { surgeonId: 'surg_1', caseId: 'uncomplicated_appendicitis', completed: true, compositeScore: 94, cvsConfirmed: true },
      { surgeonId: 'surg_1', caseId: 'femoral_laceration', completed: true, compositeScore: 96, cvsConfirmed: true },
      { surgeonId: 'surg_1', caseId: 'indirect_inguinal', completed: true, compositeScore: 93, cvsConfirmed: true },
      { surgeonId: 'surg_1', caseId: 'tension_pneumothorax', completed: true, compositeScore: 97, cvsConfirmed: true },
      { surgeonId: 'surg_1', caseId: 'standard_obesity', completed: true, compositeScore: 98, cvsConfirmed: true },
      { surgeonId: 'surg_1', caseId: 'facial_trauma_cico', completed: true, compositeScore: 99, cvsConfirmed: true },
    ],
    'surg_1'
  );
  assert.ok(prog.totalSpecialties >= 7);
  assert.equal(prog.autonomousCount, 7);
  assert.equal(prog.curriculumCompletionPct, Math.round((7 / prog.totalSpecialties) * 100));
  const airway = prog.bySpecialty.find((s) => s.id === 'cricothyroidotomy');
  assert.ok(airway);
  assert.equal(airway.entrustment, 'Autonomous');
  assert.equal(airway.bestScore, 99);
}

console.log('PASS cricothyroidotomy66: 3 CICO cases, bougie/carotid/posterior-wall safety, EtCO2 recovery, Board OSCE Circuits & 7-specialty curriculum verified');
