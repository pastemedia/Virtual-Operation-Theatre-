'use strict';
const assert = require('node:assert/strict');
const { ThoracostomyCase, THORACOSTOMY_CASES, THORACOSTOMY_WHO_ITEMS } = require('../apps/theatre/core/thoracostomy.js');
const { evaluateOSATS, buildOperativeNote, verifyThoracostomyTimeline } = require('../apps/theatre/core/osats.js');
const { analyzeKinematics, coachingCues } = require('../apps/theatre/core/replay.js');
const { computeProgression, inferSpecialty } = require('../apps/theatre/core/curriculum.js');

// 1. Clean completion across all 3 Thoracostomy clinical scenarios + physiological shock recovery
for (const caseId of Object.keys(THORACOSTOMY_CASES)) {
  const sim = new ThoracostomyCase(caseId);
  const initialSys = sim.vitals.sys;
  const initialSpo2 = sim.vitals.spo2;

  sim.markCTReviewed();
  for (const item of THORACOSTOMY_WHO_ITEMS) sim.toggleWhoCheck(item.id, true);
  assert.equal(sim.completeWhoTimeOut(), true);
  assert.equal(sim.phase, 'landmark_incision');

  sim.autoRetractOptimal();

  // Phase 2: Skin incision over superior border of 5th rib (2 zones)
  sim.selectTool('hook');
  for (const site of sim.anatomy.incisionSites) {
    sim.moveRight(site.pos[0], site.pos[1]);
    sim.rightActive = true;
    for (let i = 0; i < 45 && !site.cleared; i++) sim.step();
    sim.rightActive = false;
    assert.equal(site.cleared, true, `Incision ${site.id} should clear`);
  }
  assert.equal(sim.phase, 'blunt_dissection');

  // Phase 3: Blunt Kelly Hemostat tunnel + parietal pleura pop (3 layers)
  sim.selectTool('dissector');
  for (const site of sim.anatomy.dissectionSites) {
    sim.moveRight(site.pos[0], site.pos[1]);
    sim.rightActive = true;
    for (let i = 0; i < 65 && !site.cleared; i++) sim.step();
    sim.rightActive = false;
    assert.equal(site.cleared, true, `Kelly layer ${site.id} should clear`);
  }
  assert.equal(sim.pleuralDecompressed, true);
  assert.equal(sim.phase, 'finger_sweep');

  // Phase 4: 360-degree Finger Thoracostomy Sweep (2 quadrants)
  sim.selectTool('pad');
  for (const site of sim.anatomy.sweepSites) {
    sim.moveRight(site.pos[0], site.pos[1]);
    sim.rightActive = true;
    for (let i = 0; i < 65 && !site.cleared; i++) sim.step();
    sim.rightActive = false;
    assert.equal(site.cleared, true, `Sweep ${site.id} should clear`);
  }
  assert.equal(sim.cvsCriteria.allMet, true);
  assert.equal(sim.confirmCVS(), true);
  assert.equal(sim.phase, 'tube_insertion');

  // Phase 5: Advance 32 Fr Chest Tube apically (2 targets) + Water-Seal Suction lung re-expansion
  sim.selectTool('clipper');
  for (const t of sim.anatomy.tubeTargets) {
    sim.moveRight(t.pos[0], t.pos[1]);
    const res = sim.performDiscreteAction();
    assert.equal(res.ok, true, `Tube target ${t.id} should succeed`);
    for (let i = 0; i < 10; i++) sim.step();
  }
  sim.selectTool('suction');
  sim.rightActive = true;
  for (let i = 0; i < 120 && sim.phase === 'tube_insertion'; i++) sim.step();
  sim.rightActive = false;
  assert.equal(sim.phase, 'secure_verify');
  assert.equal(sim.lungExpansionPct, 100);

  // Allow physiology 60 ticks to settle after re-expansion
  for (let i = 0; i < 60; i++) sim.step();
  assert.ok(sim.vitals.spo2 > initialSpo2 + 5, `${caseId} SpO2 should recover after decompression`);
  assert.ok(sim.vitals.sys > initialSys + 8, `${caseId} systolic BP should recover after decompression`);

  // Phase 6: 2 0-Silk stay sutures + Water-Seal Tidaling confirmation
  sim.selectTool('shears');
  for (const s of sim.anatomy.sutureSites) {
    sim.moveRight(s.pos[0], s.pos[1]);
    assert.equal(sim.performDiscreteAction().ok, true);
    for (let i = 0; i < 10; i++) sim.step();
  }
  assert.equal(sim.verifyWaterSeal(), true);

  const record = sim.finishCase();
  assert.equal(record.completed, true);
  assert.equal(record.version, '6.4.0');
  assert.equal(record.procedureType, 'thoracostomy');
  assert.ok(record.replayFrames.length >= 15);

  const v = verifyThoracostomyTimeline(record);
  assert.equal(v.valid, true, `Timeline errors: ${v.errors.join('; ')}`);

  const evalRes = evaluateOSATS(record);
  assert.equal(evalRes.verified, true);
  assert.ok(evalRes.compositeScore >= 90, `${caseId} clean run should score >= 90, got ${evalRes.compositeScore}`);
  assert.equal(evalRes.tier, 'Attending Ready');
  assert.equal(evalRes.criticalSafetyEvents.length, 0);

  const note = buildOperativeNote(record, { name: 'Dr. A. Sharma', role: 'PGY-3 Resident', institution: 'Sim Lab' });
  assert.match(note.version, /^[6789]\./);
  assert.equal(note.procedure.type, 'thoracostomy');
  assert.equal(note.safetyChecklist.criticalViewOfSafety.confirmed, true);
  assert.equal(note.operativeFindings.waterSealVerified, true);
  assert.equal(note.operativeFindings.lungExpansionPct, 100);

  const kin = analyzeKinematics(record);
  assert.ok(kin.cues.some((c) => c.type === 'pleural_entry_confirmed'));
  assert.ok(kin.cues.some((c) => c.type === 'lung_reexpanded'));
  assert.ok(kin.cues.some((c) => c.type === 'water_seal_confirmed'));
}

// 2. Premature chest tube insertion prior to 360-degree finger sweep is blocked
{
  const sim = new ThoracostomyCase('tension_pneumothorax');
  for (const item of THORACOSTOMY_WHO_ITEMS) sim.toggleWhoCheck(item.id, true);
  sim.completeWhoTimeOut();
  sim.selectTool('clipper');
  sim.moveRight(0, 0.8);
  const blocked = sim.performDiscreteAction();
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reason, 'finger_sweep_required');
  assert.equal(sim.metrics.prematureTubeAttempts, 1);
}

// 3. Intercostal Neurovascular Bundle (VAN) Injury along inferior 4th rib margin -> Bleed + Remediation Cap (<= 45)
{
  const sim = new ThoracostomyCase('tension_pneumothorax');
  for (const item of THORACOSTOMY_WHO_ITEMS) sim.toggleWhoCheck(item.id, true);
  sim.completeWhoTimeOut();
  sim.selectTool('hook');
  sim.moveRight(0, 6.8); // Directly into VAN bundle under 4th rib!
  sim.rightActive = true;
  sim.step();
  sim.rightActive = false;
  assert.equal(sim.vanInjury, true);
  assert.ok(sim.bleed && !sim.bleed.controlled && sim.bleed.source === 'intercostal_artery');

  // Tamponade bleed & suction blood pool, then finish cleanly to test OSATS Remediation cap
  sim.selectTool('pad');
  sim.moveRight(sim.bleed.pos[0], sim.bleed.pos[1]);
  sim.rightActive = true;
  for (let i = 0; i < 60 && !sim.bleed.controlled; i++) sim.step();
  sim.rightActive = false;

  sim.selectTool('suction');
  sim.rightActive = true;
  for (let i = 0; i < 50 && sim.poolMl > 1; i++) sim.step();
  sim.rightActive = false;

  sim.selectTool('hook');
  for (const site of sim.anatomy.incisionSites) {
    sim.moveRight(site.pos[0], site.pos[1]);
    sim.rightActive = true;
    for (let i = 0; i < 45 && !site.cleared; i++) sim.step();
    sim.rightActive = false;
  }
  sim.selectTool('dissector');
  for (const site of sim.anatomy.dissectionSites) {
    sim.moveRight(site.pos[0], site.pos[1]);
    sim.rightActive = true;
    for (let i = 0; i < 65 && !site.cleared; i++) sim.step();
    sim.rightActive = false;
  }
  sim.selectTool('pad');
  for (const site of sim.anatomy.sweepSites) {
    sim.moveRight(site.pos[0], site.pos[1]);
    sim.rightActive = true;
    for (let i = 0; i < 65 && !site.cleared; i++) sim.step();
    sim.rightActive = false;
  }
  // Because vanInjury is true, cvsCriteria.twoStructuresOnly is false, so record ends early OR manual evaluation caps <= 45
  const forgedComplete = sim.exportRecord();
  forgedComplete.completed = true;
  const ev = evaluateOSATS(forgedComplete);
  assert.ok(ev.compositeScore <= 45, `VAN injury must cap score <= 45, got ${ev.compositeScore}`);
  assert.equal(ev.tier, 'Remediation Required');
  assert.ok(coachingCues(forgedComplete).some((c) => c.type === 'van_injury' && c.severity === 'critical'));
}

// 4. Diaphragm / Subdiaphragmatic Organ Injury from overly inferior scalpel entry -> Remediation Cap
{
  const sim = new ThoracostomyCase('massive_hemothorax');
  for (const item of THORACOSTOMY_WHO_ITEMS) sim.toggleWhoCheck(item.id, true);
  sim.completeWhoTimeOut();
  sim.selectTool('hook');
  sim.moveRight(0, -13.0);
  sim.rightActive = true;
  sim.step();
  sim.rightActive = false;
  assert.equal(sim.organInjury, true);
  const rec = sim.exportRecord();
  rec.completed = true;
  const ev = evaluateOSATS(rec);
  assert.ok(ev.compositeScore <= 45);
  assert.equal(ev.tier, 'Remediation Required');
}

// 5. Verify OmegaCurriculum 5-Specialty Competency Progression & Entrustment calculations
{
  const sampleCases = [
    { surgeonId: 'surg_1', caseId: 'standard_cholelithiasis', completed: true, compositeScore: 98, cvsConfirmed: true, cbdInjury: false, createdAt: '2026-12-30T10:00:00Z' },
    { surgeonId: 'surg_1', caseId: 'retrocecal_appendicitis', completed: true, compositeScore: 96, cvsConfirmed: true, cbdInjury: false, createdAt: '2026-12-30T10:10:00Z' },
    { surgeonId: 'surg_1', caseId: 'carotid_patch', completed: true, compositeScore: 100, cvsConfirmed: true, cbdInjury: false, createdAt: '2026-12-30T10:20:00Z' },
    { surgeonId: 'surg_1', caseId: 'indirect_inguinal', completed: true, compositeScore: 95, cvsConfirmed: true, cbdInjury: false, createdAt: '2026-12-30T10:30:00Z' },
    { surgeonId: 'surg_1', caseId: 'tension_pneumothorax', completed: true, compositeScore: 100, cvsConfirmed: true, cbdInjury: false, createdAt: '2026-12-30T10:40:00Z' },
  ];
  assert.equal(inferSpecialty(sampleCases[4]), 'thoracostomy');
  const prog = computeProgression(sampleCases, 'surg_1');
  assert.ok(prog.totalSpecialties >= 5);
  assert.equal(prog.specialtiesPracticed, 5);
  assert.equal(prog.autonomousCount, 5);
  assert.equal(prog.curriculumCompletionPct, Math.round((5 / prog.totalSpecialties) * 100));
  assert.equal(prog.trendPoints.length, 5);

  // Check Remediation entrustment when critical injury occurred without clean recovery
  const remProg = computeProgression([
    { surgeonId: 'surg_2', caseId: 'tension_pneumothorax', completed: true, compositeScore: 42, cvsConfirmed: false, cbdInjury: true, createdAt: '2026-12-30T11:00:00Z' },
  ], 'surg_2');
  const thorStat = remProg.bySpecialty.find((s) => s.id === 'thoracostomy');
  assert.equal(thorStat.entrustment, 'Remediation');
}

console.log('PASS tests/thoracostomy64.cjs — 3 Thoracostomy cases, VAN/diaphragm safety caps, shock recovery & 5-Specialty Curriculum verified');
