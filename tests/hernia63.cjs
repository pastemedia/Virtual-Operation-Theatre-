'use strict';
const assert = require('node:assert/strict');
const { HerniaTAPPCase, HERNIA_CASES, HERNIA_WHO_ITEMS } = require('../apps/theatre/core/hernia.js');
const { CholecystectomyCase } = require('../apps/theatre/core/cholecystectomy.js');
const { AppendectomyCase } = require('../apps/theatre/core/appendectomy.js');
const { VascularCase } = require('../apps/theatre/core/vascular.js');
const { evaluateOSATS, buildOperativeNote, verifyHerniaTimeline } = require('../apps/theatre/core/osats.js');
const { analyzeKinematics, coachingCues, frameAtTime } = require('../apps/theatre/core/replay.js');

function runCleanHerniaCase(caseId) {
  const sim = new HerniaTAPPCase(caseId);
  sim.markCTReviewed();
  for (const item of HERNIA_WHO_ITEMS) sim.toggleWhoCheck(item.id, true);
  assert.equal(sim.completeWhoTimeOut(), true);
  assert.equal(sim.phase, 'peritoneal_flap');

  sim.autoRetractOptimal();

  // Phase 2: Incise peritoneal flap (3 zones) with L-Hook
  sim.selectTool('hook');
  for (const site of sim.anatomy.flapSites) {
    sim.moveRight(site.pos[0], site.pos[1]);
    sim.rightActive = true;
    for (let i = 0; i < 60 && !site.cleared; i++) sim.step();
    sim.rightActive = false;
    assert.equal(site.cleared, true, `Flap site ${site.id} should clear`);
  }
  assert.equal(sim.phase, 'sac_reduction');

  // Phase 3: Reduce hernia sac & parietalize cord (3 zones) with Dissector
  sim.selectTool('dissector');
  for (const site of sim.anatomy.sacSites) {
    sim.moveRight(site.pos[0], site.pos[1]);
    sim.rightActive = true;
    for (let i = 0; i < 70 && !site.cleared; i++) sim.step();
    sim.rightActive = false;
    assert.equal(site.cleared, true, `Sac site ${site.id} should clear`);
  }
  assert.equal(sim.phase, 'mpo_verification');
  assert.equal(sim.cvsCriteria.allMet, true);

  // Premature tack attempt BEFORE CV-MPO must be blocked
  sim.selectTool('clipper');
  sim.moveRight(sim.anatomy.tackTargets[0].pos[0], sim.anatomy.tackTargets[0].pos[1]);
  const blocked = sim.performDiscreteAction();
  assert.equal(blocked.ok, false);
  assert.equal(sim.metrics.prematureTackAttempts, 1);

  // Reset premature counter on fresh clean run for clean Attending Ready check — wait: test premature separately!
  assert.equal(sim.confirmCVS(), true);
  assert.equal(sim.phase, 'mesh_fixation');

  // Deploy 15x10 cm polypropylene mesh
  assert.equal(sim.deployMesh(), true);
  assert.equal(sim.meshDeployed, true);

  // Place 4 SAFE tacks (Cooper + superior abdominal wall)
  sim.selectTool('clipper');
  for (const t of sim.anatomy.tackTargets) {
    sim.moveRight(t.pos[0], t.pos[1]);
    const res = sim.performDiscreteAction();
    assert.equal(res.ok, true, `Safe tack ${t.id} should succeed`);
    for (let i = 0; i < 12; i++) sim.step();
  }
  assert.equal(sim.phase, 'peritoneal_closure');

  // Close peritoneal flap with 3 stitches
  sim.selectTool('shears');
  for (const c of sim.anatomy.closureSites) {
    sim.moveRight(c.pos[0], c.pos[1]);
    const res = sim.performDiscreteAction();
    assert.equal(res.ok, true, `Closure stitch ${c.id} should succeed`);
    for (let i = 0; i < 12; i++) sim.step();
  }

  return sim.finishCase();
}

// 1. Test all 3 clinical cases complete cleanly with high OSATS and replay telemetry
for (const caseId of Object.keys(HERNIA_CASES)) {
  const sim = new HerniaTAPPCase(caseId);
  sim.markCTReviewed();
  for (const item of HERNIA_WHO_ITEMS) sim.toggleWhoCheck(item.id, true);
  assert.equal(sim.completeWhoTimeOut(), true);
  sim.autoRetractOptimal();

  sim.selectTool('hook');
  for (const site of sim.anatomy.flapSites) {
    sim.moveRight(site.pos[0], site.pos[1]);
    sim.rightActive = true;
    for (let i = 0; i < 60 && !site.cleared; i++) sim.step();
    sim.rightActive = false;
  }
  sim.selectTool('dissector');
  for (const site of sim.anatomy.sacSites) {
    sim.moveRight(site.pos[0], site.pos[1]);
    sim.rightActive = true;
    for (let i = 0; i < 70 && !site.cleared; i++) sim.step();
    sim.rightActive = false;
  }
  assert.equal(sim.confirmCVS(), true);
  assert.equal(sim.deployMesh(), true);
  sim.selectTool('clipper');
  for (const t of sim.anatomy.tackTargets) {
    sim.moveRight(t.pos[0], t.pos[1]);
    assert.equal(sim.performDiscreteAction().ok, true);
    for (let i = 0; i < 12; i++) sim.step();
  }
  sim.selectTool('shears');
  for (const c of sim.anatomy.closureSites) {
    sim.moveRight(c.pos[0], c.pos[1]);
    assert.equal(sim.performDiscreteAction().ok, true);
    for (let i = 0; i < 12; i++) sim.step();
  }

  const record = sim.finishCase();
  assert.equal(record.completed, true, `${caseId} must be completed`);
  assert.equal(record.procedureType, 'hernia');
  assert.equal(record.version, '6.3.0');
  assert.ok(record.replayFrames.length >= 10, `${caseId} must record 5 Hz replay frames`);

  const verification = verifyHerniaTimeline(record);
  assert.equal(verification.valid, true, `Timeline verification errors: ${verification.errors.join('; ')}`);

  const evalResult = evaluateOSATS(record);
  assert.equal(evalResult.verified, true);
  assert.ok(evalResult.compositeScore >= 90, `${caseId} clean run should score >= 90, got ${evalResult.compositeScore}`);
  assert.equal(evalResult.tier, 'Attending Ready');
  assert.equal(evalResult.criticalSafetyEvents.length, 0);

  const note = buildOperativeNote(record, { name: 'Dr. S. Kulkarni', role: 'MIS Fellow', institution: 'Test Lab' });
  assert.match(note.version, /^[6789]\./);
  assert.equal(note.procedure.type, 'hernia');
  assert.equal(note.safetyChecklist.criticalViewOfSafety.confirmed, true);
  assert.equal(note.operativeFindings.meshDeployed, true);
  assert.equal(note.operativeFindings.safeTacksPlaced, '4/4');
  assert.equal(note.operativeFindings.triangleOfDoomViolation, false);
  assert.equal(note.operativeFindings.triangleOfPainViolation, false);

  // Verify OmegaReplay kinematic analysis
  const kin = analyzeKinematics(record);
  assert.equal(kin.frameCount, record.replayFrames.length);
  assert.ok(kin.rightPathCm > 5, `Expected positive right-hand path travel, got ${kin.rightPathCm}`);
  assert.equal(kin.criticalCueCount, 0);
  const cueTypes = kin.cues.map((c) => c.type);
  assert.ok(cueTypes.includes('who_timeout_complete'));
  assert.ok(cueTypes.includes('mpo_confirmed'));
  assert.ok(cueTypes.includes('mesh_deployed'));
  assert.ok(cueTypes.includes('operation_complete'));
  const mid = frameAtTime(record, record.durationS / 2);
  assert.ok(mid.frame !== null && mid.index >= 0);
}

// 2. Premature tack block prior to CV-MPO
const premRecord = runCleanHerniaCase('indirect_inguinal');
const premEval = evaluateOSATS(premRecord);
assert.ok(premEval.criticalSafetyEvents.some((e) => e.includes('CV-MPO')));

// 3. Triangle of Doom violation -> Iliac hemorrhage + Remediation cap (<= 45)
{
  const sim = new HerniaTAPPCase('indirect_inguinal');
  for (const item of HERNIA_WHO_ITEMS) sim.toggleWhoCheck(item.id, true);
  sim.completeWhoTimeOut();
  sim.autoRetractOptimal();
  sim.selectTool('hook');
  for (const site of sim.anatomy.flapSites) {
    sim.moveRight(site.pos[0], site.pos[1]);
    sim.rightActive = true;
    for (let i = 0; i < 60 && !site.cleared; i++) sim.step();
    sim.rightActive = false;
  }
  sim.selectTool('dissector');
  for (const site of sim.anatomy.sacSites) {
    sim.moveRight(site.pos[0], site.pos[1]);
    sim.rightActive = true;
    for (let i = 0; i < 70 && !site.cleared; i++) sim.step();
    sim.rightActive = false;
  }
  sim.confirmCVS();
  sim.deployMesh();

  // Fire tacker directly inside Triangle of Doom (1, -12) -> Iliac Vascular Injury!
  sim.selectTool('clipper');
  sim.moveRight(1, -12);
  const badTack = sim.performDiscreteAction();
  assert.equal(badTack.ok, false);
  assert.equal(badTack.reason, 'doom_violation');
  assert.equal(sim.doomViolation, true);
  assert.ok(sim.bleed && !sim.bleed.controlled && sim.bleed.source === 'iliac_vessel');

  // Tamponade bleed & suction blood pool, then finish safe tacks & closure
  sim.selectTool('pad');
  sim.moveRight(sim.bleed.pos[0], sim.bleed.pos[1]);
  sim.rightActive = true;
  for (let i = 0; i < 80 && !sim.bleed.controlled; i++) sim.step();
  sim.rightActive = false;

  sim.selectTool('suction');
  sim.rightActive = true;
  for (let i = 0; i < 80 && sim.poolMl > 1; i++) sim.step();
  sim.rightActive = false;

  sim.selectTool('clipper');
  for (const t of sim.anatomy.tackTargets) {
    sim.moveRight(t.pos[0], t.pos[1]);
    sim.performDiscreteAction();
  }
  sim.selectTool('shears');
  for (const c of sim.anatomy.closureSites) {
    sim.moveRight(c.pos[0], c.pos[1]);
    sim.performDiscreteAction();
  }
  const rec = sim.finishCase();
  assert.equal(rec.completed, true);
  const ev = evaluateOSATS(rec);
  assert.ok(ev.compositeScore <= 45, `Doom violation must cap score <= 45, got ${ev.compositeScore}`);
  assert.equal(ev.tier, 'Remediation Required');
  assert.ok(coachingCues(rec).some((c) => c.type === 'doom_violation' && c.severity === 'critical'));
}

// 4. Triangle of Pain violation -> Nerve Entrapment + Remediation cap (<= 45)
{
  const sim = new HerniaTAPPCase('direct_inguinal');
  for (const item of HERNIA_WHO_ITEMS) sim.toggleWhoCheck(item.id, true);
  sim.completeWhoTimeOut();
  sim.selectTool('hook');
  for (const site of sim.anatomy.flapSites) {
    sim.moveRight(site.pos[0], site.pos[1]);
    sim.rightActive = true;
    for (let i = 0; i < 65 && !site.cleared; i++) sim.step();
    sim.rightActive = false;
  }
  sim.selectTool('dissector');
  for (const site of sim.anatomy.sacSites) {
    sim.moveRight(site.pos[0], site.pos[1]);
    sim.rightActive = true;
    for (let i = 0; i < 75 && !site.cleared; i++) sim.step();
    sim.rightActive = false;
  }
  sim.confirmCVS();
  sim.deployMesh();

  // Fire tacker directly inside Triangle of Pain (18, -7) -> Lateral Femoral Cutaneous / Genitofemoral Nerve Entrapment!
  sim.selectTool('clipper');
  sim.moveRight(18, -7);
  const badTack = sim.performDiscreteAction();
  assert.equal(badTack.ok, false);
  assert.equal(badTack.reason, 'pain_violation');
  assert.equal(sim.painViolation, true);

  for (const t of sim.anatomy.tackTargets) {
    sim.moveRight(t.pos[0], t.pos[1]);
    sim.performDiscreteAction();
  }
  sim.selectTool('shears');
  for (const c of sim.anatomy.closureSites) {
    sim.moveRight(c.pos[0], c.pos[1]);
    sim.performDiscreteAction();
  }
  const rec = sim.finishCase();
  const ev = evaluateOSATS(rec);
  assert.ok(ev.compositeScore <= 45, `Pain violation must cap score <= 45, got ${ev.compositeScore}`);
  assert.equal(ev.tier, 'Remediation Required');
  assert.ok(coachingCues(rec).some((c) => c.type === 'pain_violation' && c.severity === 'critical'));
}

// 5. Tamper resistance: forged record missing mpo_confirmed event
{
  const forged = {
    procedureType: 'hernia',
    completed: true,
    durationS: 40,
    metrics: {
      whoTimeOutCompleted: true,
      flapCleared: 3,
      flapTotal: 3,
      sacCleared: 3,
      sacTotal: 3,
      mpoConfirmed: true,
      meshDeployed: true,
      tacksPlaced: 4,
      tacksTotal: 4,
      closurePlaced: 3,
      closureTotal: 3,
      eblMl: 0,
    },
    events: [{ s: 1, type: 'who_timeout_complete' }, { s: 40, type: 'operation_complete' }],
  };
  const ev = evaluateOSATS(forged);
  assert.equal(ev.verified, false);
  assert.equal(ev.tier, 'Remediation Required');
}

// 6. Verify 5 Hz replayFrames capture works across all 3 earlier specialties too
{
  for (const ctor of [CholecystectomyCase, AppendectomyCase, VascularCase]) {
    const s = new ctor();
    for (const key of Object.keys(s.whoChecks)) s.toggleWhoCheck(key, true);
    s.completeWhoTimeOut();
    s.moveRight(5, 5);
    for (let i = 0; i < 35; i++) s.step();
    const rec = s.exportRecord();
    assert.equal(rec.version, '6.3.0');
    assert.ok(Array.isArray(rec.replayFrames) && rec.replayFrames.length >= 3, `${rec.procedureType} must record replayFrames`);
    const stats = analyzeKinematics(rec);
    assert.equal(stats.frameCount, rec.replayFrames.length);
  }
}

console.log('PASS tests/hernia63.cjs — 3 Hernia TAPP cases, Doom/Pain no-tack zones, tamper resistance & 4-specialty Replay verified');
