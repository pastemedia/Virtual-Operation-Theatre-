'use strict';

const assert = require('node:assert/strict');
const {
  GASTRECTOMY_CASES,
  GASTRECTOMY_WHO_ITEMS,
  GastrectomyCase,
} = require('../apps/theatre/core/gastrectomy.js');
const {
  verifyGastrectomyTimeline,
  evaluateOSATS,
  buildOperativeNote,
} = require('../apps/theatre/core/osats.js');
const { analyzeKinematics } = require('../apps/theatre/core/replay.js');
const { computeProgression } = require('../apps/theatre/core/curriculum.js');
const {
  DEFAULT_OSCE_PRESETS,
  normalizeScenario,
  evaluateOSCE,
} = require('../apps/theatre/core/exam.js');

function runCleanGastrectomy(caseId) {
  const sim = new GastrectomyCase(caseId);
  sim.markCTReviewed();
  for (const item of GASTRECTOMY_WHO_ITEMS) sim.toggleWhoCheck(item.id, true);
  assert.equal(sim.completeWhoTimeOut(), true);
  assert.equal(sim.phase, 'greater_curve');

  sim.autoRetractOptimal();
  sim.selectTool('hook');
  for (const site of sim.anatomy.mobilizationSites) {
    sim.moveRight(site.pos[0], site.pos[1]);
    sim.rightActive = true;
    for (let i = 0; i < 60 && !site.cleared; i++) sim.step();
    sim.rightActive = false;
    assert.equal(site.cleared, true, `${caseId} site ${site.id} should clear`);
  }
  assert.equal(sim.phase, 'bougie_calibration');

  assert.equal(sim.insertBougie(), true);
  assert.equal(sim.cvsCriteria.allMet, true);
  assert.equal(sim.confirmCVS(), true);
  assert.equal(sim.phase, 'staple_transection');

  sim.selectTool('clipper');
  for (const target of sim.anatomy.stapleTargets) {
    sim.moveRight(target.pos[0], target.pos[1]);
    const res = sim.performDiscreteAction();
    assert.equal(res.ok, true, `${caseId} staple ${target.id} should fire cleanly`);
    for (let i = 0; i < 10; i++) sim.step();
  }
  assert.equal(sim.phase, 'hemostasis_leak');

  sim.selectTool('shears');
  for (const leak of sim.anatomy.leakSites) {
    sim.moveRight(leak.pos[0], leak.pos[1]);
    const res = sim.performDiscreteAction();
    assert.equal(res.ok, true, `${caseId} leak check ${leak.id} should pass`);
    for (let i = 0; i < 10; i++) sim.step();
  }
  assert.equal(sim.phase, 'specimen_extract');
  assert.equal(sim.extractSpecimen(), true);
  assert.equal(sim.readyToFinish, true);

  return sim.finishCase();
}

// 1. Clean runs across all 3 bariatric Sleeve Gastrectomy cases
let cleanRecord = null;
let cleanEval = null;
for (const caseId of Object.keys(GASTRECTOMY_CASES)) {
  const record = runCleanGastrectomy(caseId);
  assert.equal(record.completed, true);
  assert.equal(record.version, '6.5.0');
  assert.equal(record.procedureType, 'gastrectomy');
  assert.ok(record.replayFrames.length >= 12);

  const v = verifyGastrectomyTimeline(record);
  assert.equal(v.valid, true, `Timeline errors for ${caseId}: ${v.errors.join('; ')}`);

  const evalRes = evaluateOSATS(record);
  assert.equal(evalRes.verified, true);
  assert.ok(evalRes.compositeScore >= 90, `${caseId} clean run should score >= 90, got ${evalRes.compositeScore}`);
  assert.equal(evalRes.tier, 'Attending Ready');
  assert.equal(evalRes.criticalSafetyEvents.length, 0);

  const note = buildOperativeNote(record, { name: 'Dr. A. Sharma', role: 'PGY-3 Resident', institution: 'Sim Lab' });
  assert.match(note.version, /^[6789]\./);
  assert.equal(note.procedure.type, 'gastrectomy');
  assert.equal(note.safetyChecklist.criticalViewOfSafety.confirmed, true);
  assert.equal(note.operativeFindings.bougieCalibrated, true);
  assert.equal(note.operativeFindings.specimenExtracted, true);
  assert.equal(note.operativeFindings.spleenInjury, false);
  assert.equal(note.operativeFindings.strictureInjury, false);

  const kin = analyzeKinematics(record);
  assert.ok(kin.cues.some((c) => c.type === 'bougie_inserted'));
  assert.ok(kin.cues.some((c) => c.type === 'bougie_confirmed'));
  assert.ok(kin.cues.some((c) => c.type === 'leak_test_passed'));
  assert.ok(kin.cues.some((c) => c.type === 'specimen_extracted'));

  if (caseId === 'standard_obesity') {
    cleanRecord = record;
    cleanEval = evalRes;
  }
}

// 2. Premature EndoGIA stapler fire prior to 36 Fr bougie calibration is blocked
{
  const sim = new GastrectomyCase('standard_obesity');
  for (const item of GASTRECTOMY_WHO_ITEMS) sim.toggleWhoCheck(item.id, true);
  sim.completeWhoTimeOut();
  sim.selectTool('clipper');
  sim.moveRight(-1.0, -12.0);
  const res = sim.performDiscreteAction();
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'bougie_required');
  assert.equal(sim.metrics.prematureStapleAttempts, 1);
}

// 3. Splenic hilum injury triggers hemorrhage, caps OSATS <= 45, requires Remediation
{
  const sim = new GastrectomyCase('hiatal_hernia_gerd');
  for (const item of GASTRECTOMY_WHO_ITEMS) sim.toggleWhoCheck(item.id, true);
  sim.completeWhoTimeOut();
  sim.autoRetractOptimal();
  sim.selectTool('hook');
  // Touch splenic hilum danger zone at (21, 12)
  sim.moveRight(20.5, 11.5);
  sim.rightActive = true;
  sim.step();
  sim.rightActive = false;
  assert.equal(sim.spleenInjury, true);
  assert.equal(sim.metrics.activeBleed, true);

  // Control splenic vessel bleed with pad + suction
  sim.selectTool('pad');
  sim.moveRight(sim.bleed.pos[0], sim.bleed.pos[1]);
  sim.rightActive = true;
  for (let i = 0; i < 45 && sim.metrics.activeBleed; i++) sim.step();
  sim.rightActive = false;
  assert.equal(sim.metrics.activeBleed, false);

  sim.selectTool('suction');
  sim.rightActive = true;
  for (let i = 0; i < 60 && sim.poolMl > 0; i++) sim.step();
  sim.rightActive = false;

  // Finish the remaining procedural steps
  sim.selectTool('hook');
  for (const site of sim.anatomy.mobilizationSites) {
    sim.moveRight(site.pos[0], site.pos[1]);
    sim.rightActive = true;
    for (let i = 0; i < 60 && !site.cleared; i++) sim.step();
    sim.rightActive = false;
  }
  sim.insertBougie();
  // Because spleenInjury occurred, cvsCriteria.twoStructuresOnly is false, so confirmCVS returns false;
  // verify record finishes as incomplete/remediation with spleenInjury flagged.
  assert.equal(sim.cvsCriteria.allMet, false);
  const rec = sim.finishCase();
  assert.equal(rec.metrics.spleenInjury, true);
  const evalInjury = evaluateOSATS({ ...rec, completed: true });
  assert.ok(evalInjury.compositeScore <= 45, `Spleen injury should cap score <= 45, got ${evalInjury.compositeScore}`);
  assert.equal(evalInjury.tier, 'Remediation Required');
  assert.ok(evalInjury.criticalSafetyEvents.some((e) => e.toLowerCase().includes('splenic')));
}

// 4. Incisura angularis stricture / bougie entrapment firing stapler medial to 36 Fr bougie
{
  const sim = new GastrectomyCase('revisional_band_sleeve');
  for (const item of GASTRECTOMY_WHO_ITEMS) sim.toggleWhoCheck(item.id, true);
  sim.completeWhoTimeOut();
  sim.autoRetractOptimal();
  sim.selectTool('hook');
  for (const site of sim.anatomy.mobilizationSites) {
    sim.moveRight(site.pos[0], site.pos[1]);
    sim.rightActive = true;
    for (let i = 0; i < 60 && !site.cleared; i++) sim.step();
    sim.rightActive = false;
  }
  assert.equal(sim.insertBougie(), true);
  assert.equal(sim.confirmCVS(), true);
  sim.selectTool('clipper');
  // Fire medially at x = -9.0, y = -1.0 (incisura stricture zone!)
  sim.moveRight(-9.0, -1.0);
  const bad = sim.performDiscreteAction();
  assert.equal(bad.ok, false);
  assert.equal(bad.reason, 'stricture_injury');
  assert.equal(sim.strictureInjury, true);

  // Complete rest of procedure to check Remediation cap
  for (const target of sim.anatomy.stapleTargets) {
    sim.moveRight(target.pos[0], target.pos[1]);
    assert.equal(sim.performDiscreteAction().ok, true);
    for (let i = 0; i < 8; i++) sim.step();
  }
  sim.selectTool('shears');
  for (const leak of sim.anatomy.leakSites) {
    sim.moveRight(leak.pos[0], leak.pos[1]);
    assert.equal(sim.performDiscreteAction().ok, true);
    for (let i = 0; i < 8; i++) sim.step();
  }
  assert.equal(sim.extractSpecimen(), true);
  const rec = sim.finishCase();
  const evalStricture = evaluateOSATS(rec);
  assert.ok(evalStricture.compositeScore <= 45, `Stricture should cap <= 45, got ${evalStricture.compositeScore}`);
  assert.equal(evalStricture.tier, 'Remediation Required');
  assert.ok(evalStricture.criticalSafetyEvents.some((e) => e.toLowerCase().includes('incisura')));
}

// 5. Timed OSCE Examination Engine & Custom Scenario Normalization
{
  assert.ok(DEFAULT_OSCE_PRESETS.length >= 3);
  const norm = normalizeScenario({
    title: '  PGY-4 Bariatric Sleeve OSCE  ',
    procedureType: 'gastrectomy',
    caseId: 'standard_obesity',
    timeLimitS: 10, // clamped to 30
    passingScore: 120, // clamped to 100
    crisisAtS: 15,
    guidesAllowed: false,
    autoRetractAllowed: false,
  });
  assert.equal(norm.timeLimitS, 30);
  assert.equal(norm.passingScore, 100);
  assert.equal(norm.guidesAllowed, false);

  const passRes = evaluateOSCE(cleanRecord, cleanEval, {
    id: 'osce_pass_test',
    title: 'Bariatric Sleeve OSCE',
    procedureType: 'gastrectomy',
    caseId: 'standard_obesity',
    timeLimitS: 180,
    passingScore: 85,
    guidesAllowed: false,
  });
  assert.equal(passRes.passed, true);
  assert.equal(passRes.verdict, 'OSCE PASS');
  assert.equal(passRes.blindMode, true);

  // Exceeding time limit fails OSCE
  const slowRecord = { ...cleanRecord, durationS: 225.4 };
  const timeFail = evaluateOSCE(slowRecord, cleanEval, {
    title: 'Timed OSCE',
    procedureType: 'gastrectomy',
    timeLimitS: 180,
    passingScore: 85,
  });
  assert.equal(timeFail.passed, false);
  assert.equal(timeFail.verdict, 'OSCE FAIL');
  assert.ok(timeFail.reasons.some((r) => r.includes('Exceeded OSCE time limit')));

  // Score below passing threshold fails OSCE
  const lowEval = { ...cleanEval, compositeScore: 78 };
  const scoreFail = evaluateOSCE(cleanRecord, lowEval, {
    title: 'High Bar OSCE',
    procedureType: 'gastrectomy',
    timeLimitS: 180,
    passingScore: 90,
  });
  assert.equal(scoreFail.passed, false);
  assert.ok(scoreFail.reasons.some((r) => r.includes('below passing threshold')));

  // Critical safety event fails OSCE
  const critEval = { ...cleanEval, criticalSafetyEvents: ['Incisura Angularis Stricture'] };
  const critFail = evaluateOSCE(cleanRecord, critEval, {
    title: 'Safety OSCE',
    procedureType: 'gastrectomy',
    timeLimitS: 180,
    passingScore: 85,
  });
  assert.equal(critFail.passed, false);
  assert.ok(critFail.reasons.some((r) => r.includes('Critical safety event')));
}

// 6. 6-Specialty Competency Curriculum Progression
{
  const prog = computeProgression(
    [
      { surgeonId: 'surg_1', caseId: 'standard_cholelithiasis', completed: true, compositeScore: 95, cvsConfirmed: true },
      { surgeonId: 'surg_1', caseId: 'uncomplicated_appendicitis', completed: true, compositeScore: 94, cvsConfirmed: true },
      { surgeonId: 'surg_1', caseId: 'femoral_laceration', completed: true, compositeScore: 96, cvsConfirmed: true },
      { surgeonId: 'surg_1', caseId: 'indirect_inguinal', completed: true, compositeScore: 92, cvsConfirmed: true },
      { surgeonId: 'surg_1', caseId: 'tension_pneumothorax', completed: true, compositeScore: 97, cvsConfirmed: true },
      { surgeonId: 'surg_1', caseId: 'standard_obesity', completed: true, compositeScore: 98, cvsConfirmed: true },
    ],
    'surg_1'
  );
  assert.ok(prog.totalSpecialties >= 6);
  assert.equal(prog.autonomousCount, 6);
  assert.equal(prog.curriculumCompletionPct, Math.round((6 / prog.totalSpecialties) * 100));
  const sleeve = prog.bySpecialty.find((s) => s.id === 'gastrectomy');
  assert.ok(sleeve);
  assert.equal(sleeve.entrustment, 'Autonomous');
  assert.equal(sleeve.bestScore, 98);
}

console.log('PASS gastrectomy65: 3 bariatric cases, bougie/splenic/incisura safety, OSCE Exam engine & 6-specialty curriculum verified');
