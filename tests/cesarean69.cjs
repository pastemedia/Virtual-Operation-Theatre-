// Omega Virtual OT 6.9 — OB/GYN Emergency Cesarean Section & PPH Control + Attending Benchmark Replay + 10-Specialty Curriculum Suite
'use strict';

const assert = require('node:assert/strict');
const { CESAREAN_CASES, CESAREAN_WHO_ITEMS, CESAREAN_TOOLS, CesareanCase } = require('../apps/theatre/core/cesarean.js');
const { evaluateOSATS, buildOperativeNote } = require('../apps/theatre/core/osats.js');
const { ATTENDING_BENCHMARKS, benchmarkPathMm, analyzeKinematics } = require('../apps/theatre/core/replay.js');
const { computeProgression } = require('../apps/theatre/core/curriculum.js');
const { DEFAULT_OSCE_PRESETS, evaluateOSCE } = require('../apps/theatre/core/exam.js');

function holdUntilCleared(sim, site, maxTicks = 85) {
  sim.moveRight(site.pos[0], site.pos[1]);
  sim.rightActive = true;
  for (let i = 0; i < maxTicks && !site.cleared; i++) sim.step();
  sim.rightActive = false;
  assert.ok(site.cleared, `Expected site ${site.id} to clear`);
}

// 1. Clean Attending-Ready STAT Category-III Emergency Cesarean Section
{
  assert.equal(Object.keys(CESAREAN_CASES).length, 3);
  assert.equal(CESAREAN_WHO_ITEMS.length, 5);
  assert.equal(CESAREAN_TOOLS.length, 6);

  const sim = new CesareanCase('fetal_distress_stat');
  assert.equal(sim.phase, 'briefing');
  assert.equal(sim.fhrBpm, 82);

  sim.markCTReviewed();
  assert.ok(sim.completeWhoTimeOut());
  assert.equal(sim.phase, 'abdominal_bladder_flap');

  // Lock Doyen bladder blade retractor inferiorly
  sim.autoRetractOptimal();
  assert.ok(sim.tractionOptimal);

  // Phase 2: Vesicouterine Bladder Flap Mobilization (3/3)
  sim.selectTool('dissector');
  for (const s of sim.anatomy.bladderFlapSites) holdUntilCleared(sim, s);
  assert.equal(sim.phase, 'kerr_hysterotomy');

  // Phase 3: Kerr Low-Transverse Hysterotomy (3/3)
  sim.selectTool('hook');
  for (const s of sim.anatomy.hysterotomySites) holdUntilCleared(sim, s);
  assert.ok(sim.cvsCriteria.allMet, 'Expected Safe Hysterotomy & Bladder View criteria met');
  assert.ok(sim.confirmCVS(), 'Expected Safe Hysterotomy confirmation');
  assert.equal(sim.phase, 'delivery_cord');

  // Phase 4: Deliver Neonate (Decision-to-Delivery + APGAR) & Sweep Placenta (3/3)
  assert.ok(sim.deliverNeonate(), 'Expected neonatal delivery to succeed');
  assert.equal(sim.neonateDelivered, true);
  assert.ok(sim.apgar5Min >= 9, `Expected vigorous 5-min APGAR >= 9, got ${sim.apgar5Min}`);

  sim.selectTool('suction');
  for (const s of sim.anatomy.placentaSites) holdUntilCleared(sim, s);
  assert.equal(sim.phase, 'hysterotomy_closure');

  // Phase 5: 4x Running-Locking 0-Vicryl Hysterotomy Closure Bites
  sim.selectTool('clipper');
  for (const site of sim.anatomy.closureSites) {
    sim.moveRight(site.pos[0], site.pos[1]);
    const res = sim.performDiscreteAction();
    assert.ok(res.ok, `Expected 0-Vicryl suture at ${site.id}`);
    for (let i = 0; i < 6; i++) sim.step();
  }
  assert.equal(sim.phase, 'pph_uterotonic');

  // Phase 6: Oxytocin + TXA Firm Fundal Tone Verification
  assert.ok(sim.confirmUterineTone(), 'Expected uterotonic tone confirmation to succeed');
  for (let i = 0; i < 20; i++) sim.step();
  assert.ok(sim.readyToFinish, 'Expected cesarean case readyToFinish');

  const record = sim.finishCase();
  assert.ok(record.completed);
  assert.equal(record.procedureType, 'cesarean');
  assert.ok(record.replayFrames.length >= 10, 'Expected 5 Hz kinematic replay frames');

  const assessment = evaluateOSATS(record);
  assert.ok(assessment.verified, `Verification errors: ${assessment.verificationErrors.join('; ')}`);
  assert.ok(assessment.cvsConfirmedBeforeClipping);
  assert.ok(assessment.compositeScore >= 94, `Expected >= 94 OSATS score, got ${assessment.compositeScore}`);
  assert.equal(assessment.tier, 'Attending Ready');
  assert.equal(assessment.criticalSafetyEvents.length, 0);

  const note = buildOperativeNote(record, { name: 'Dr. A. Sharma', role: 'PGY-3 Resident', institution: 'Sim Lab' });
  assert.match(note.version, /^[6789]\./);
  assert.equal(note.procedure.type, 'cesarean');
  assert.ok(note.safetyChecklist.criticalViewOfSafety.confirmed);
  assert.match(note.operativeFindings.uterineToneAndUterotonics, /Oxytocin \+ TXA/);

  const kin = analyzeKinematics(record);
  assert.ok(kin.benchmarkPathMm > 0, `Expected positive benchmarkPathMm, got ${kin.benchmarkPathMm}`);
  assert.ok(kin.pathEconomyPct > 0 && kin.pathEconomyPct <= 100, `Unexpected pathEconomyPct: ${kin.pathEconomyPct}`);
  assert.ok(kin.cues.some((c) => c.type === 'hysterotomy_safe_confirmed'));
  assert.ok(kin.cues.some((c) => c.type === 'neonate_delivered'));
  assert.ok(kin.cues.some((c) => c.type === 'uterine_tone_confirmed'));
}

// 2. Placenta Previa Auto-PPH Uterine Atony Crisis & Bimanual Laparotomy Sponge Tamponade
{
  const sim = new CesareanCase('placenta_previa_pph');
  sim.completeWhoTimeOut();
  sim.autoRetractOptimal();
  sim.selectTool('dissector');
  for (const s of sim.anatomy.bladderFlapSites) holdUntilCleared(sim, s);
  sim.selectTool('hook');
  for (const s of sim.anatomy.hysterotomySites) holdUntilCleared(sim, s);
  assert.ok(sim.confirmCVS());
  assert.ok(sim.deliverNeonate());
  sim.selectTool('suction');
  for (const s of sim.anatomy.placentaSites) holdUntilCleared(sim, s);

  // Placenta previa must automatically trigger uterine atony PPH!
  assert.equal(sim.metrics.activeBleed, true, 'Expected placenta_previa_pph to auto-trigger acute PPH');

  // Close hysterotomy while PPH is active -> confirmUterineTone must be blocked until tamponaded
  sim.selectTool('clipper');
  for (const site of sim.anatomy.closureSites) {
    sim.moveRight(site.pos[0], site.pos[1]);
    assert.ok(sim.performDiscreteAction().ok);
  }
  assert.equal(sim.phase, 'pph_uterotonic');
  assert.equal(sim.confirmUterineTone(), false, 'Uterine tone confirmation must block during active PPH');

  // Tamponade with Laparotomy Sponge [6]
  sim.selectTool('pad');
  sim.moveRight(sim.bleed.pos[0], sim.bleed.pos[1]);
  sim.rightActive = true;
  for (let i = 0; i < 60 && sim.metrics.activeBleed; i++) sim.step();
  sim.rightActive = false;
  assert.equal(sim.metrics.activeBleed, false, 'Laparotomy sponge tamponade should control PPH');
  assert.ok(sim.confirmUterineTone(), 'Uterine tone confirmation should succeed once PPH controlled');
}

// 3. Safety Gate: Premature Neonatal Delivery Blocked Prior to Safe Hysterotomy View
{
  const sim = new CesareanCase('fetal_distress_stat');
  sim.completeWhoTimeOut();
  assert.equal(sim.deliverNeonate(), false);
  assert.equal(sim.metrics.prematureDeliveryAttempts, 1);
}

// 4. Hazard Cap: Urinary Bladder Dome Injury caps OSATS <= 38 & Remediation Required
{
  const sim = new CesareanCase('repeat_csection_adhesions');
  sim.completeWhoTimeOut();
  sim.autoRetractOptimal();
  sim.selectTool('dissector');
  sim.moveRight(sim.anatomy.bladderCenter[0], sim.anatomy.bladderCenter[1]);
  sim.rightActive = true;
  sim.step();
  sim.rightActive = false;
  assert.equal(sim.bladderInjury, true);

  const rec = sim.finishCase();
  rec.completed = true;
  const assessment = evaluateOSATS(rec);
  assert.ok(assessment.compositeScore <= 38, `Expected bladder injury cap <= 38, got ${assessment.compositeScore}`);
  assert.equal(assessment.tier, 'Remediation Required');
  assert.ok(assessment.criticalSafetyEvents.some((e) => e.includes('Cystotomy')));
}

// 5. Hazard Cap: Uterine Artery Pedicle Laceration caps OSATS <= 32 & Remediation Required
{
  const sim = new CesareanCase('fetal_distress_stat');
  sim.completeWhoTimeOut();
  sim.autoRetractOptimal();
  sim.selectTool('hook');
  sim.moveRight(sim.anatomy.rightUterineCenter[0], sim.anatomy.rightUterineCenter[1]);
  sim.rightActive = true;
  sim.step();
  sim.rightActive = false;
  assert.equal(sim.uterineArteryInjury, true);
  assert.equal(sim.metrics.activeBleed, true);

  const rec = sim.finishCase();
  rec.completed = true;
  const assessment = evaluateOSATS(rec);
  assert.ok(assessment.compositeScore <= 32, `Expected uterine artery injury cap <= 32, got ${assessment.compositeScore}`);
  assert.equal(assessment.tier, 'Remediation Required');
  assert.ok(assessment.criticalSafetyEvents.some((e) => e.includes('Uterine Artery')));
}

// 6. Attending Benchmark Replay Coverage (All 10 Specialties) + OB/GYN OSCE Station + 10-Specialty Curriculum
{
  const allTenProcs = [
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
  ];
  for (const proc of allTenProcs) {
    assert.ok(Array.isArray(ATTENDING_BENCHMARKS[proc]) && ATTENDING_BENCHMARKS[proc].length >= 4, `Missing Attending Benchmark path for ${proc}`);
    assert.ok(benchmarkPathMm(proc) > 15, `Expected benchmarkPathMm(${proc}) > 15 mm`);
  }

  const obgynOsce = DEFAULT_OSCE_PRESETS.find((s) => s.id === 'osce_obgyn_csection');
  assert.ok(obgynOsce, 'Expected Station 7 OB/GYN C-Section OSCE preset');
  assert.equal(obgynOsce.procedureType, 'cesarean');
  const osceRes = evaluateOSCE({ completed: true, durationS: 52.0 }, { verified: true, compositeScore: 96, criticalSafetyEvents: [] }, obgynOsce);
  assert.equal(osceRes.verdict, 'OSCE PASS');

  const allTenCases = [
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
  ].map((caseId, i) => ({
    surgeonId: 'surg_1',
    caseId,
    completed: true,
    compositeScore: 96,
    cvsConfirmed: true,
    cbdInjury: false,
    createdAt: `2026-12-30T11:0${i}:00Z`,
  }));
  const prog = computeProgression(allTenCases, 'surg_1');
  assert.ok(prog.totalSpecialties >= 10, `Expected >= 10 specialties, got ${prog.totalSpecialties}`);
  assert.equal(prog.autonomousCount, 10);
  assert.equal(prog.curriculumCompletionPct, Math.round((10 / prog.totalSpecialties) * 100));
}

console.log('PASS Omega Virtual OT 6.9 OB/GYN C-Section & PPH + Attending Benchmark Replay + 10-Specialty Curriculum Suite');
