'use strict';
const assert = require('node:assert/strict');
const {
  CLINICAL_CASES,
  WHO_CHECKLIST_ITEMS,
  CholecystectomyCase,
} = require('../apps/theatre/core/cholecystectomy.js');
const {
  verifyCholecystectomyTimeline,
  evaluateOSATS,
  buildOperativeNote,
} = require('../apps/theatre/core/osats.js');

function runCleanProcedure(caseId) {
  const sim = new CholecystectomyCase(caseId);
  assert.equal(sim.phase, 'briefing');
  assert.equal(sim.completeWhoTimeOut(), false, 'Should block start before all WHO items verified');

  sim.markCTReviewed();
  for (const item of WHO_CHECKLIST_ITEMS) sim.toggleWhoCheck(item.id, true);
  assert.equal(sim.completeWhoTimeOut(), true);
  assert.equal(sim.phase, 'exposure');

  // Retract Hartmann's pouch to expose Calot's triangle
  assert.equal(sim.autoRetractOptimal(), true);
  assert.equal(sim.phase, 'calot_dissection');
  assert.equal(sim.tractionOptimal, true);

  // Premature clipping before CVS must be blocked and recorded
  sim.selectTool('clipper');
  const premature = sim.performDiscreteAction();
  assert.equal(premature.ok, false);
  assert.equal(premature.reason, 'cvs_required');
  assert.equal(sim.metrics.prematureClipAttempts, 1);

  // Dissect all 6 hepatocystic zones with Maryland dissector
  sim.selectTool('dissector');
  for (const site of sim.anatomy.dissectionSites) {
    sim.moveRight(site.pos[0], site.pos[1]);
    sim.rightActive = true;
    for (let i = 0; i < 45 && !site.cleared; i++) sim.step();
    sim.rightActive = false;
    assert.equal(site.cleared, true, `Dissection site ${site.id} should clear`);
  }
  assert.equal(sim.cvsCriteria.allMet, true);
  assert.equal(sim.phase, 'cvs_verification');

  // Confirm Critical View of Safety
  assert.equal(sim.confirmCVS(), true);
  assert.equal(sim.phase, 'clip_divide');

  // Clip 2 proximal + 1 distal on both cystic artery and cystic duct
  sim.selectTool('clipper');
  for (const structure of ['cystic_artery', 'cystic_duct']) {
    for (const target of sim.anatomy.clipTargets[structure]) {
      sim.moveRight(target.pos[0], target.pos[1]);
      sim.setJawAngle(target.targetAngle);
      const res = sim.performDiscreteAction();
      assert.equal(res.ok, true, `Clip ${target.id} should succeed`);
      sim.step();
    }
  }
  assert.equal(sim.metrics.arteryClips, 3);
  assert.equal(sim.metrics.ductClips, 3);

  // Divide artery and duct cleanly with shears
  sim.selectTool('shears');
  for (const structure of ['cystic_artery', 'cystic_duct']) {
    const div = sim.anatomy.divisionSites[structure];
    sim.moveRight(div.pos[0], div.pos[1]);
    const res = sim.performDiscreteAction();
    assert.equal(res.ok, true, `Division of ${structure} should succeed`);
    sim.step();
  }
  assert.equal(sim.phase, 'bed_hemostasis');

  // Dissect 5 gallbladder liver-bed sites and handle scheduled venous ooze
  sim.selectTool('hook');
  for (const site of sim.anatomy.bedSites) {
    sim.moveRight(site.pos[0], site.pos[1]);
    sim.rightActive = true;
    for (let i = 0; i < 40 && !site.cleared; i++) sim.step();
    sim.rightActive = false;
    assert.equal(site.cleared, true);
    if (sim.bleed && !sim.bleed.controlled) {
      sim.moveRight(sim.bleed.pos[0], sim.bleed.pos[1]);
      sim.rightActive = true;
      for (let i = 0; i < 40 && !sim.bleed.controlled; i++) sim.step();
      sim.rightActive = false;
      assert.equal(sim.bleed.controlled, true, 'Bed ooze should coagulate');
    }
  }

  // Clear residual blood pool and smoke with suction
  sim.selectTool('suction');
  sim.rightActive = true;
  for (let i = 0; i < 50; i++) sim.step();
  sim.rightActive = false;

  assert.equal(sim.readyToFinish, true);
  const record = sim.finishCase();
  assert.equal(record.completed, true);

  const check = verifyCholecystectomyTimeline(record);
  assert.equal(check.valid, true, `Timeline should verify: ${check.errors.join(', ')}`);
  assert.equal(check.cvsConfirmedBeforeClipping, true);

  const evalRes = evaluateOSATS(record);
  assert.equal(evalRes.verified, true);
  assert(evalRes.compositeScore >= 75 && evalRes.compositeScore <= 100);
  assert.equal(evalRes.domains.length, 6);

  const note = buildOperativeNote(record, { name: 'Dr. Test Surgeon', role: 'PGY-4 Resident' });
  assert.equal(note.safetyChecklist.criticalViewOfSafety.confirmed, true);
  return { record, evalRes };
}

for (const caseId of Object.keys(CLINICAL_CASES)) {
  const { evalRes } = runCleanProcedure(caseId);
  console.log(`PASS ${caseId} clean procedure -> OSATS ${evalRes.compositeScore}/100 (${evalRes.tier})`);
}

// Test CBD injury safety penalty & arterial hemorrhage tamponade
{
  const sim = new CholecystectomyCase('short_cystic_duct');
  for (const item of WHO_CHECKLIST_ITEMS) sim.toggleWhoCheck(item.id, true);
  sim.completeWhoTimeOut();
  sim.autoRetractOptimal();

  // Trigger crisis arterial hemorrhage and resolve with gauze tamponade + suction
  sim.triggerArterialBleed('Crisis drill');
  assert.equal(sim.metrics.activeBleed, true);
  sim.selectTool('pad');
  sim.moveRight(sim.bleed.pos[0], sim.bleed.pos[1]);
  sim.rightActive = true;
  for (let i = 0; i < 45; i++) sim.step();
  sim.rightActive = false;
  assert.equal(sim.bleed.controlled, true);
  assert(sim.metrics.eblMl > 0);

  // Trigger CBD mechanical injury with shears inside CBD zone
  sim.selectTool('shears');
  sim.moveRight(12.2, 0);
  const cbdHit = sim.performDiscreteAction();
  assert.equal(cbdHit.reason, 'cbd_injury');
  assert.equal(sim.metrics.cbdInjury, true);

  // Simulate completed record with CBD injury -> must cap score <= 45 and require remediation
  const rec = sim.exportRecord();
  rec.completed = true;
  const evalCbd = evaluateOSATS(rec);
  assert(evalCbd.compositeScore <= 45, 'CBD injury must cap OSATS composite score');
  assert.equal(evalCbd.tier, 'Remediation Required');
  console.log('PASS crisis hemorrhage tamponade, CBD injury detection & Remediation cap');
}

// Test tamper-resistant timeline verification
{
  const { record } = runCleanProcedure('standard_cholelithiasis');
  const tampered = JSON.parse(JSON.stringify(record));
  tampered.events = tampered.events.filter((e) => e.type !== 'cvs_confirmed');
  const res = verifyCholecystectomyTimeline(tampered);
  assert.equal(res.valid, false, 'Missing CVS confirmation must fail timeline verification');
  console.log('PASS tamper-resistant OSATS timeline verification');
}
