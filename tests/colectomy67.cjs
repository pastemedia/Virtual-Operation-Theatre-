'use strict';

const assert = require('node:assert/strict');
const {
  COLECTOMY_CASES,
  COLECTOMY_WHO_ITEMS,
  ColectomyCase,
} = require('../apps/theatre/core/colectomy.js');
const {
  verifyColectomyTimeline,
  evaluateOSATS,
  buildOperativeNote,
} = require('../apps/theatre/core/osats.js');
const { analyzeKinematics } = require('../apps/theatre/core/replay.js');
const { computeProgression } = require('../apps/theatre/core/curriculum.js');

function runCleanColectomy(caseId) {
  const sim = new ColectomyCase(caseId);
  sim.markCTReviewed();
  for (const item of COLECTOMY_WHO_ITEMS) sim.toggleWhoCheck(item.id, true);
  assert.equal(sim.completeWhoTimeOut(), true);
  assert.equal(sim.phase, 'medial_mobilization');

  sim.autoRetractOptimal();
  sim.selectTool('hook');
  for (const site of sim.anatomy.medialSites) {
    sim.moveRight(site.pos[0], site.pos[1]);
    sim.rightActive = true;
    for (let i = 0; i < 60 && !site.cleared; i++) sim.step();
    sim.rightActive = false;
    assert.equal(site.cleared, true, `${caseId} medial site ${site.id} should clear`);
  }
  assert.equal(sim.phase, 'pedicle_control');

  sim.selectTool('clipper');
  for (const c of sim.anatomy.pedicleClips) {
    sim.moveRight(c.pos[0], c.pos[1]);
    assert.equal(sim.performDiscreteAction().ok, true);
    for (let i = 0; i < 8; i++) sim.step();
  }
  assert.equal(sim.cvsCriteria.allMet, true);
  assert.equal(sim.confirmCVS(), true);
  assert.equal(sim.phase, 'lateral_flexure');

  // Divide clipped ileocolic pedicle & mobilize lateral White Line / hepatic flexure
  sim.selectTool('shears');
  sim.moveRight(sim.anatomy.pedicleDivideSite.pos[0], sim.anatomy.pedicleDivideSite.pos[1]);
  assert.equal(sim.performDiscreteAction().ok, true);

  sim.selectTool('hook');
  for (const site of sim.anatomy.lateralSites) {
    sim.moveRight(site.pos[0], site.pos[1]);
    sim.rightActive = true;
    for (let i = 0; i < 60 && !site.cleared; i++) sim.step();
    sim.rightActive = false;
    assert.equal(site.cleared, true, `${caseId} lateral site ${site.id} should clear`);
  }
  assert.equal(sim.phase, 'resection_anastomosis');

  // Fire 3 EndoGIA loads: distal ileum, proximal transverse colon, side-to-side ileocolic anastomosis
  sim.selectTool('clipper');
  for (const st of sim.anatomy.stapleTargets) {
    sim.moveRight(st.pos[0], st.pos[1]);
    assert.equal(sim.performDiscreteAction().ok, true);
    for (let i = 0; i < 10; i++) sim.step();
  }
  assert.equal(sim.phase, 'icg_extraction');

  // Cannot extract specimen before ICG NIR perfusion check
  assert.equal(sim.extractSpecimen(), false);
  assert.equal(sim.verifyICGPerfusion(), true);
  assert.equal(sim.icgActive, true);
  assert.equal(sim.extractSpecimen(), true);
  assert.equal(sim.readyToFinish, true);
  return sim.finishCase();
}

// 1. Clean runs across all 3 colorectal oncology cases
for (const caseId of Object.keys(COLECTOMY_CASES)) {
  const record = runCleanColectomy(caseId);
  assert.equal(record.completed, true);
  assert.equal(record.version, '6.7.0');
  assert.equal(record.procedureType, 'colectomy');
  assert.ok(record.replayFrames.length >= 12);

  const v = verifyColectomyTimeline(record);
  assert.equal(v.valid, true, `Timeline errors for ${caseId}: ${v.errors.join('; ')}`);

  const evalRes = evaluateOSATS(record);
  assert.equal(evalRes.verified, true);
  assert.ok(evalRes.compositeScore >= 90, `${caseId} clean run should score >= 90, got ${evalRes.compositeScore}`);
  assert.equal(evalRes.tier, 'Attending Ready');
  assert.equal(evalRes.criticalSafetyEvents.length, 0);

  const note = buildOperativeNote(record, { name: 'Dr. A. Sharma', role: 'PGY-3 Resident', institution: 'Sim Lab' });
  assert.match(note.version, /^[6789]\./);
  assert.equal(note.procedure.type, 'colectomy');
  assert.equal(note.safetyChecklist.criticalViewOfSafety.confirmed, true);
  assert.equal(note.operativeFindings.icgPerfusionVerified, true);
  assert.equal(note.operativeFindings.specimenExtracted, true);
  assert.equal(note.operativeFindings.smvInjury, false);
  assert.equal(note.operativeFindings.duodenumUreterInjury, false);

  const kin = analyzeKinematics(record);
  assert.ok(kin.cues.some((c) => c.type === 'retroperitoneal_confirmed'));
  assert.ok(kin.cues.some((c) => c.type === 'pedicle_divided'));
  assert.ok(kin.cues.some((c) => c.type === 'icg_verified'));
  assert.ok(kin.cues.some((c) => c.type === 'specimen_extracted'));
}

// 2. Premature pedicle division prior to retroperitoneal safety confirmation is blocked
{
  const sim = new ColectomyCase('cecal_adenocarcinoma');
  for (const item of COLECTOMY_WHO_ITEMS) sim.toggleWhoCheck(item.id, true);
  sim.completeWhoTimeOut();
  sim.selectTool('shears');
  sim.moveRight(-3.0, -1.9);
  const res = sim.performDiscreteAction();
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'retroperitoneal_required');
  assert.equal(sim.metrics.prematureDivideAttempts, 1);
}

// 3. SMV central root injury triggers hemorrhage & caps OSATS <= 45
{
  const sim = new ColectomyCase('ascending_colon_mass');
  for (const item of COLECTOMY_WHO_ITEMS) sim.toggleWhoCheck(item.id, true);
  sim.completeWhoTimeOut();
  sim.selectTool('hook');
  sim.moveRight(-14.5, 4.0); // SMV root violation!
  sim.rightActive = true;
  sim.step();
  sim.rightActive = false;
  assert.equal(sim.smvInjury, true);
  assert.equal(sim.metrics.activeBleed, true);

  sim.selectTool('pad');
  sim.moveRight(sim.bleed.pos[0], sim.bleed.pos[1]);
  sim.rightActive = true;
  for (let i = 0; i < 45 && sim.metrics.activeBleed; i++) sim.step();
  sim.rightActive = false;
  assert.equal(sim.metrics.activeBleed, false);

  const rec = sim.exportRecord();
  rec.completed = true;
  const ev = evaluateOSATS(rec);
  assert.ok(ev.compositeScore <= 45);
  assert.equal(ev.tier, 'Remediation Required');
  assert.ok(ev.criticalSafetyEvents.some((e) => e.toLowerCase().includes('smv')));
}

// 4. Retroperitoneal 2nd-portion duodenum thermal injury caps OSATS <= 45
{
  const sim = new ColectomyCase('hepatic_flexure_tumor');
  for (const item of COLECTOMY_WHO_ITEMS) sim.toggleWhoCheck(item.id, true);
  sim.completeWhoTimeOut();
  sim.selectTool('hook');
  sim.moveRight(-7.5, 7.5); // 2nd-portion duodenum thermal violation!
  sim.rightActive = true;
  sim.step();
  sim.rightActive = false;
  assert.equal(sim.duodenumUreterInjury, true);
  const rec = sim.exportRecord();
  rec.completed = true;
  const ev = evaluateOSATS(rec);
  assert.ok(ev.compositeScore <= 45);
  assert.equal(ev.tier, 'Remediation Required');
  assert.ok(ev.criticalSafetyEvents.some((e) => e.toLowerCase().includes('duodenum')));
}

// 5. 8-Specialty Competency Curriculum Progression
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
      { surgeonId: 'surg_1', caseId: 'cecal_adenocarcinoma', completed: true, compositeScore: 97, cvsConfirmed: true },
    ],
    'surg_1'
  );
  assert.ok(prog.totalSpecialties >= 8);
  assert.equal(prog.autonomousCount, 8);
  assert.equal(prog.curriculumCompletionPct, Math.round((8 / prog.totalSpecialties) * 100));
  const colon = prog.bySpecialty.find((s) => s.id === 'colectomy');
  assert.ok(colon);
  assert.equal(colon.entrustment, 'Autonomous');
  assert.equal(colon.bestScore, 97);
}

console.log('PASS colectomy67: 3 colorectal CME cases, SMV/duodenum/ureter safety, ICG NIR perfusion & 8-specialty curriculum verified');
