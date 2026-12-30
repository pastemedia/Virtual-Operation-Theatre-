'use strict';
const assert = require('node:assert/strict');
const {
  VASCULAR_CASES,
  VASCULAR_WHO_ITEMS,
  VascularCase,
} = require('../apps/theatre/core/vascular.js');
const {
  verifyVascularTimeline,
  evaluateOSATS,
  buildOperativeNote,
} = require('../apps/theatre/core/osats.js');

function runCleanVascular(caseId) {
  const sim = new VascularCase(caseId);
  assert.equal(sim.phase, 'briefing');
  assert.equal(sim.completeWhoTimeOut(), false, 'Should block start prior to Trauma Time-Out');

  sim.markCTReviewed();
  for (const item of VASCULAR_WHO_ITEMS) sim.toggleWhoCheck(item.id, true);
  assert.equal(sim.completeWhoTimeOut(), true);
  assert.equal(sim.phase, 'control');
  assert.equal(sim.metrics.activeBleed, true);

  // Apply proximal & distal vascular clamps to arrest hemorrhage
  sim.selectTool('clipper');
  sim.setJawAngle(0);
  for (const side of ['proximal', 'distal']) {
    const c = sim.anatomy.clamps[side];
    sim.moveRight(c.pos[0], c.pos[1]);
    assert.equal(sim.performDiscreteAction().ok, true, `${side} clamp should apply`);
    sim.step();
  }
  assert.equal(sim.metrics.activeBleed, false);
  assert.equal(sim.phase, 'debride_prepare');

  // Premature suturing before intimal edge confirmation must be blocked
  sim.selectTool('hook');
  sim.moveRight(sim.anatomy.sutureSites[0].pos[0], sim.anatomy.sutureSites[0].pos[1]);
  const prem = sim.performDiscreteAction();
  assert.equal(prem.ok, false);
  assert.equal(prem.reason, 'prep_required');

  // Evacuate hematoma with cell-saver suction
  sim.selectTool('suction');
  sim.rightActive = true;
  for (let i = 0; i < 40; i++) sim.step();
  sim.rightActive = false;

  // Debride all 3 arteriotomy thrombus zones
  sim.selectTool('dissector');
  for (const site of sim.anatomy.debrideSites) {
    sim.moveRight(site.pos[0], site.pos[1]);
    sim.rightActive = true;
    for (let i = 0; i < 30 && !site.cleared; i++) sim.step();
    sim.rightActive = false;
    assert.equal(site.cleared, true);
  }

  // Stabilize vessel wall & confirm intimal prep
  sim.autoRetractOptimal();
  assert.equal(sim.cvsCriteria.allMet, true);
  assert.equal(sim.confirmCVS(), true);
  assert.equal(sim.phase, 'anastomosis');

  // Place all 6 continuous 5-0 Prolene arterial sutures
  sim.selectTool('hook');
  sim.setJawAngle(0);
  for (const s of sim.anatomy.sutureSites) {
    sim.moveRight(s.pos[0], s.pos[1]);
    assert.equal(sim.performDiscreteAction().ok, true, `Suture ${s.id} should seat`);
    sim.step();
  }
  assert.equal(sim.phase, 'unclamp_flow');

  // Release DISTAL clamp first (de-air), then PROXIMAL clamp
  sim.selectTool('clipper');
  for (const side of ['distal', 'proximal']) {
    const c = sim.anatomy.clamps[side];
    sim.moveRight(c.pos[0], c.pos[1]);
    assert.equal(sim.performDiscreteAction().ok, true, `Release ${side} clamp should succeed`);
    sim.step();
  }
  assert.equal(sim.metrics.distalUnclampedFirst, true);
  assert.equal(sim.phase, 'doppler_check');

  // Control needle-hole suture ooze with tamponade gauze + suction
  if (sim.bleed && !sim.bleed.controlled) {
    sim.selectTool('pad');
    sim.moveRight(sim.bleed.pos[0], sim.bleed.pos[1]);
    sim.rightActive = true;
    for (let i = 0; i < 30 && !sim.bleed.controlled; i++) sim.step();
    sim.rightActive = false;
    assert.equal(sim.bleed.controlled, true);
  }
  sim.selectTool('suction');
  sim.rightActive = true;
  for (let i = 0; i < 30; i++) sim.step();
  sim.rightActive = false;

  // Verify distal triphasic arterial Doppler flow
  sim.selectTool('shears');
  sim.moveRight(sim.anatomy.dopplerSite.pos[0], sim.anatomy.dopplerSite.pos[1]);
  const dop = sim.performDiscreteAction();
  assert.equal(dop.ok, true);
  assert.equal(dop.event, 'doppler_confirmed');

  assert.equal(sim.readyToFinish, true);
  const record = sim.finishCase();
  assert.equal(record.completed, true);

  const check = verifyVascularTimeline(record);
  assert.equal(check.valid, true, `Vascular timeline should verify: ${check.errors.join(', ')}`);
  assert.equal(check.cvsConfirmedBeforeClipping, true);

  const evalRes = evaluateOSATS(record);
  assert.equal(evalRes.verified, true);
  assert(evalRes.compositeScore >= 75 && evalRes.compositeScore <= 100);

  const note = buildOperativeNote(record, { name: 'Dr. Vascular Fellow', role: 'Vascular Fellow' });
  assert.equal(note.procedure.type, 'vascular');
  assert.equal(note.operativeFindings.dopplerVerified, true);
  return { record, evalRes };
}

for (const caseId of Object.keys(VASCULAR_CASES)) {
  const { evalRes } = runCleanVascular(caseId);
  console.log(`PASS ${caseId} clean vascular repair -> OSATS ${evalRes.compositeScore}/100 (${evalRes.tier})`);
}

// Test premature unclamp suture blowout + nerve/vein injury safety cap
{
  const sim = new VascularCase('carotid_patch');
  for (const item of VASCULAR_WHO_ITEMS) sim.toggleWhoCheck(item.id, true);
  sim.completeWhoTimeOut();

  // Clamp both sides
  sim.selectTool('clipper');
  for (const side of ['proximal', 'distal']) {
    const c = sim.anatomy.clamps[side];
    sim.moveRight(c.pos[0], c.pos[1]);
    sim.performDiscreteAction();
  }
  // Release proximal clamp BEFORE placing sutures -> catastrophic blowout!
  sim.moveRight(sim.anatomy.clamps.proximal.pos[0], sim.anatomy.clamps.proximal.pos[1]);
  const blowout = sim.performDiscreteAction();
  assert.equal(blowout.reason, 'incomplete_suture');
  assert.equal(sim.metrics.sutureBlowout, true);

  // Hit vagus nerve (y = -14.5) with clamp -> critical nerve injury!
  sim.moveRight(0, -14.5);
  const nerveHit = sim.performDiscreteAction();
  assert.equal(nerveHit.reason, 'nerve_vein_injury');
  assert.equal(sim.metrics.nerveVeinInjury, true);

  const rec = sim.exportRecord();
  rec.completed = true;
  const ev = evaluateOSATS(rec);
  assert(ev.compositeScore <= 45);
  assert.equal(ev.tier, 'Remediation Required');
  console.log('PASS vascular blowout detection, nerve/vein protection & Remediation cap');
}

// Test tamper-resistant vascular timeline verification
{
  const { record } = runCleanVascular('femoral_laceration');
  const tampered = JSON.parse(JSON.stringify(record));
  tampered.events = tampered.events.filter((e) => e.type !== 'doppler_confirmed');
  const res = verifyVascularTimeline(tampered);
  assert.equal(res.valid, false, 'Missing Doppler confirmation must fail verification');
  console.log('PASS tamper-resistant vascular OSATS timeline verification');
}
