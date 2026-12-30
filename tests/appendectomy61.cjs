'use strict';
const assert = require('node:assert/strict');
const {
  APPENDECTOMY_CASES,
  APPENDECTOMY_WHO_ITEMS,
  AppendectomyCase,
} = require('../apps/theatre/core/appendectomy.js');
const {
  verifyAppendectomyTimeline,
  evaluateOSATS,
  buildOperativeNote,
} = require('../apps/theatre/core/osats.js');

function runCleanAppendectomy(caseId) {
  const sim = new AppendectomyCase(caseId);
  assert.equal(sim.phase, 'briefing');
  assert.equal(sim.completeWhoTimeOut(), false, 'Should block start prior to WHO Time-Out');

  sim.markCTReviewed();
  for (const item of APPENDECTOMY_WHO_ITEMS) sim.toggleWhoCheck(item.id, true);
  assert.equal(sim.completeWhoTimeOut(), true);
  assert.equal(sim.phase, 'exposure');

  // Elevate appendix & expose mesoappendix
  assert.equal(sim.autoRetractOptimal(), true);
  assert.equal(sim.phase, 'mesoappendix');

  // Premature base ligation before base view must be blocked
  sim.selectTool('clipper');
  sim.moveRight(sim.anatomy.baseLigatures[0].pos[0], sim.anatomy.baseLigatures[0].pos[1]);
  const prem = sim.performDiscreteAction();
  assert.equal(prem.ok, false);
  assert.equal(prem.reason, 'base_view_required');
  assert.equal(sim.metrics.prematureLigationAttempts, 1);

  // Dissect all 4 mesoappendix & retrocecal zones
  sim.selectTool('dissector');
  for (const site of sim.anatomy.dissectionSites) {
    sim.moveRight(site.pos[0], site.pos[1]);
    sim.rightActive = true;
    for (let i = 0; i < 45 && !site.cleared; i++) sim.step();
    sim.rightActive = false;
    assert.equal(site.cleared, true, `Mesoappendix site ${site.id} should clear`);
  }

  // Control appendiceal artery with clip and divide mesoappendix
  sim.selectTool('clipper');
  sim.moveRight(sim.anatomy.arteryTarget.pos[0], sim.anatomy.arteryTarget.pos[1]);
  sim.setJawAngle(sim.anatomy.arteryTarget.targetAngle);
  assert.equal(sim.performDiscreteAction().ok, true);
  sim.step();

  sim.selectTool('shears');
  sim.moveRight(sim.anatomy.arteryTarget.pos[0], sim.anatomy.arteryTarget.pos[1]);
  assert.equal(sim.performDiscreteAction().ok, true);
  sim.step();

  // Coagulate any mesoappendiceal ooze
  if (sim.bleed && !sim.bleed.controlled) {
    sim.selectTool('pad');
    sim.moveRight(sim.bleed.pos[0], sim.bleed.pos[1]);
    sim.rightActive = true;
    for (let i = 0; i < 35 && !sim.bleed.controlled; i++) sim.step();
    sim.rightActive = false;
    assert.equal(sim.bleed.controlled, true);
  }

  // Confirm cecal-appendiceal base view
  assert.equal(sim.cvsCriteria.allMet, true);
  assert.equal(sim.confirmCVS(), true);
  assert.equal(sim.phase, 'base_ligation');

  // Seat 2 proximal + 1 distal base ligatures
  sim.selectTool('clipper');
  for (const lig of sim.anatomy.baseLigatures) {
    sim.moveRight(lig.pos[0], lig.pos[1]);
    sim.setJawAngle(lig.targetAngle);
    assert.equal(sim.performDiscreteAction().ok, true, `Ligature ${lig.id} should seat`);
    sim.step();
  }
  assert.equal(sim.phase, 'division');

  // Divide appendix cleanly between ligatures
  sim.selectTool('shears');
  sim.moveRight(sim.anatomy.divisionSite.pos[0], sim.anatomy.divisionSite.pos[1]);
  assert.equal(sim.performDiscreteAction().ok, true);
  assert.equal(sim.phase, 'stump_lavage');

  // Suction purulent RLQ collection & blood pool
  sim.selectTool('suction');
  sim.rightActive = true;
  for (let i = 0; i < 65; i++) sim.step();
  sim.rightActive = false;

  assert.equal(sim.extractSpecimen(), true);
  assert.equal(sim.readyToFinish, true);
  const record = sim.finishCase();
  assert.equal(record.completed, true);

  const check = verifyAppendectomyTimeline(record);
  assert.equal(check.valid, true, `Timeline should verify: ${check.errors.join(', ')}`);
  assert.equal(check.cvsConfirmedBeforeClipping, true);

  const evalRes = evaluateOSATS(record);
  assert.equal(evalRes.verified, true);
  assert(evalRes.compositeScore >= 75 && evalRes.compositeScore <= 100);
  const note = buildOperativeNote(record, { name: 'Dr. Test Surgeon', role: 'PGY-3 Resident' });
  assert.equal(note.procedure.type, 'appendectomy');
  assert.equal(note.operativeFindings.specimenBagged, true);
  return { record, evalRes };
}

for (const caseId of Object.keys(APPENDECTOMY_CASES)) {
  const { evalRes } = runCleanAppendectomy(caseId);
  console.log(`PASS ${caseId} clean appendectomy -> OSATS ${evalRes.compositeScore}/100 (${evalRes.tier})`);
}

// Test unligated fecal spill, arterial bleed tamponade, and right ureter injury safety cap
{
  const sim = new AppendectomyCase('retrocecal_appendicitis');
  for (const item of APPENDECTOMY_WHO_ITEMS) sim.toggleWhoCheck(item.id, true);
  sim.completeWhoTimeOut();
  sim.autoRetractOptimal();

  // Trigger appendiceal artery hemorrhage & control via bipolar/gauze
  sim.triggerArterialBleed('Crisis drill');
  sim.selectTool('pad');
  sim.moveRight(sim.bleed.pos[0], sim.bleed.pos[1]);
  sim.rightActive = true;
  for (let i = 0; i < 40; i++) sim.step();
  sim.rightActive = false;
  assert.equal(sim.bleed.controlled, true);

  // Attempt unligated division -> fecal spill critical event
  sim.selectTool('shears');
  sim.moveRight(sim.anatomy.divisionSite.pos[0], sim.anatomy.divisionSite.pos[1]);
  const spillRes = sim.performDiscreteAction();
  assert.equal(spillRes.reason, 'unligated_base');
  assert.equal(sim.metrics.contaminationSpill, true);

  // Violate Right Ureter corridor -> critical ureter injury cap <= 45
  sim.moveRight(14.5, 0);
  const uRes = sim.performDiscreteAction();
  assert.equal(uRes.reason, 'ureter_injury');
  assert.equal(sim.metrics.ureterInjury, true);

  const rec = sim.exportRecord();
  rec.completed = true;
  const ev = evaluateOSATS(rec);
  assert(ev.compositeScore <= 45);
  assert.equal(ev.tier, 'Remediation Required');
  console.log('PASS appendectomy arterial hemostasis, fecal spill detection & ureter safety cap');
}

// Test tamper-resistant appendectomy timeline verification
{
  const { record } = runCleanAppendectomy('uncomplicated_appendicitis');
  const tampered = JSON.parse(JSON.stringify(record));
  tampered.events = tampered.events.filter((e) => e.type !== 'artery_controlled');
  const res = verifyAppendectomyTimeline(tampered);
  assert.equal(res.valid, false, 'Missing artery control must fail verification');
  console.log('PASS tamper-resistant appendectomy OSATS timeline verification');
}
