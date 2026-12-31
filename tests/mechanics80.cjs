// Omega Virtual OT 8.0 — Z-Depth, Laparoscopic Fulcrum, PK/Ventilator, Complications,
// Freehand Incision/Suturing, Visual Case Authoring, Specialty Registry & Binary DICOM Part 10 Suite.
'use strict';

const assert = require('node:assert/strict');
const {
  classifyTissueDepth,
  applyFulcrumMapping,
  AnesthesiaPKEngine,
  evaluateFreehandIncision,
  evaluateFreehandSuturing,
  validateCustomAnatomyCase,
} = require('../apps/theatre/core/mechanics80.js');
const { SPECIALTY_CATALOG, getSpecialty, listSpecialtyIds } = require('../apps/theatre/core/registry.js');
const { parseDicomSlice } = require('../apps/theatre/core/ct_slices.js');

// 1. Centralized 12-Specialty Registry
{
  assert.equal(SPECIALTY_CATALOG.length, 12);
  assert.equal(listSpecialtyIds().length, 12);
  assert.equal(getSpecialty('cabg').modality, 'Coronary Angio');
  assert.equal(getSpecialty('cholecystectomy').supportsFulcrum, true);
}

// 2. 3D Z-Depth Layer Classification & Laparoscopic Fulcrum Kinematics
{
  assert.equal(classifyTissueDepth(-4).zone, 'air');
  assert.equal(classifyTissueDepth(1.5).zone, 'skin');
  assert.equal(classifyTissueDepth(4.5).zone, 'subcutis');
  assert.equal(classifyTissueDepth(7.5).zone, 'fascia');
  assert.equal(classifyTissueDepth(9.5).zone, 'cavity');
  const hazard = classifyTissueDepth(11.5);
  assert.equal(hazard.zone, 'hazard');
  assert.equal(hazard.safe, false);

  assert.deepEqual(applyFulcrumMapping(8, -5, false), [8, -5]);
  assert.deepEqual(applyFulcrumMapping(8, -5, true), [-8, 5]);
}

// 3. Pharmacokinetic Anesthesia, Ventilator & Complication Cascades
{
  const pk = new AnesthesiaPKEngine();
  const sim = { vitals: { sys: 96, dia: 58, hr: 102, spo2: 92, etco2: 38, eblMl: 450, insufflationMmHg: 12 }, bleed: { controlled: false, rateMlPerSec: 10 } };

  assert.equal(pk.administer('prbc', sim).ok, true);
  assert.equal(pk.prbcUnits, 1);
  assert.ok(sim.vitals.sys >= 108);

  assert.equal(pk.administer('txa', sim).ok, true);
  assert.equal(sim.bleed.rateMlPerSec, 6.5);

  assert.equal(pk.administer('pressor', sim).ok, true);
  const sysAfterPressor = sim.vitals.sys;
  pk.step(30, sim);
  assert.ok(pk.pressorPlasma < 1.0 && pk.pressorPlasma > 0.5, 'Expected phenylephrine exponential half-life decay');
  assert.ok(sim.vitals.sys < sysAfterPressor);

  // Malignant Hyperthermia -> Dantrolene reversal
  assert.equal(pk.triggerComplication('malignant_hyperthermia', sim).ok, true);
  assert.equal(pk.activeComplication, 'malignant_hyperthermia');
  assert.ok(pk.tempC >= 39.0);
  assert.equal(pk.administer('dantrolene', sim).ok, true);
  assert.equal(pk.activeComplication, null);
  assert.equal(pk.fio2Pct, 100);
  assert.equal(pk.sevoMac, 0);

  // Open conversion releases pneumoperitoneum
  assert.equal(pk.triggerComplication('convert_open', sim).ok, true);
  assert.equal(sim.vitals.insufflationMmHg, 0);
}

// 4. Freehand Multi-Layer Scalpel Incision & Curved-Needle Suturing Graders
{
  const cleanStroke = [];
  for (let x = 70; x <= 450; x += 12) cleanStroke.push({ x, y: 120.5, depthMm: 5.5 });
  const goodInc = evaluateFreehandIncision(cleanStroke);
  assert.ok(goodInc.score >= 92, `Expected clean incision >= 92, got ${goodInc.score}`);

  const badStroke = [];
  for (let x = 150; x <= 260; x += 10) badStroke.push({ x, y: 120 + (x % 20 === 0 ? 18 : -16), depthMm: 9.8 });
  const badInc = evaluateFreehandIncision(badStroke);
  assert.ok(badInc.score < 60, `Expected jagged drifted incision < 60, got ${badInc.score}`);

  const goodBites = [
    { entryX: 120, entryY: 96, exitX: 120, exitY: 144 },
    { entryX: 170, entryY: 96, exitX: 170, exitY: 144 },
    { entryX: 220, entryY: 96, exitX: 220, exitY: 144 },
    { entryX: 270, entryY: 96, exitX: 270, exitY: 144 },
  ];
  const goodSut = evaluateFreehandSuturing(goodBites, 120, ['L', 'R', 'L']);
  assert.equal(goodSut.squareKnotValid, true);
  assert.ok(goodSut.score >= 95, `Expected clean suturing >= 95, got ${goodSut.score}`);

  const grannySut = evaluateFreehandSuturing(goodBites, 120, ['L', 'L', 'L']);
  assert.equal(grannySut.squareKnotValid, false);
  assert.ok(grannySut.score < goodSut.score);
}

// 5. Visual Case Authoring Studio Validator
{
  const okCase = validateCustomAnatomyCase({ lesionX: 0, lesionY: 0, dangerX: 9, dangerY: -6, procedureType: 'cabg' });
  assert.equal(okCase.valid, true);
  assert.ok(okCase.separationMm > 10);

  const badCase = validateCustomAnatomyCase({ lesionX: 2, lesionY: 2, dangerX: 3, dangerY: 2.5 });
  assert.equal(badCase.valid, false);
}

// 6. Real Binary Explicit-VR Little-Endian DICOM Part 10 Slice Parser
{
  const chunks = [];
  const preamble = new Uint8Array(132);
  preamble[128] = 68; preamble[129] = 73; preamble[130] = 67; preamble[131] = 77; // 'DICM'
  chunks.push(preamble);

  const addTagUS = (g, e, val) => {
    const b = new ArrayBuffer(10);
    const dv = new DataView(b);
    dv.setUint16(0, g, true); dv.setUint16(2, e, true);
    dv.setUint8(4, 85); dv.setUint8(5, 83); // 'US'
    dv.setUint16(6, 2, true); dv.setUint16(8, val, true);
    chunks.push(new Uint8Array(b));
  };
  const addTagStr = (g, e, vr, str) => {
    const padded = str.length % 2 === 1 ? str + ' ' : str;
    const b = new ArrayBuffer(8 + padded.length);
    const dv = new DataView(b);
    dv.setUint16(0, g, true); dv.setUint16(2, e, true);
    dv.setUint8(4, vr.charCodeAt(0)); dv.setUint8(5, vr.charCodeAt(1));
    dv.setUint16(6, padded.length, true);
    for (let i = 0; i < padded.length; i++) dv.setUint8(8 + i, padded.charCodeAt(i));
    chunks.push(new Uint8Array(b));
  };

  addTagStr(0x0008, 0x0060, 'CS', 'CT');
  addTagStr(0x0010, 0x0010, 'PN', 'DOE^JANE');
  addTagUS(0x0028, 0x0010, 8); // Rows
  addTagUS(0x0028, 0x0011, 8); // Columns
  addTagUS(0x0028, 0x0100, 16); // BitsAllocated
  addTagUS(0x0028, 0x0103, 0); // Unsigned
  addTagStr(0x0028, 0x1050, 'DS', '40');
  addTagStr(0x0028, 0x1051, 'DS', '400');
  addTagStr(0x0028, 0x1052, 'DS', '-1024');
  addTagStr(0x0028, 0x1053, 'DS', '1');

  // PixelData (7FE0, 0010) OW long VR
  const pixBuf = new ArrayBuffer(12 + 64 * 2);
  const pdv = new DataView(pixBuf);
  pdv.setUint16(0, 0x7fe0, true); pdv.setUint16(2, 0x0010, true);
  pdv.setUint8(4, 79); pdv.setUint8(5, 87); // 'OW'
  pdv.setUint16(6, 0, true);
  pdv.setUint32(8, 64 * 2, true);
  for (let i = 0; i < 64; i++) pdv.setUint16(12 + i * 2, 1024 + i * 10, true);
  chunks.push(new Uint8Array(pixBuf));

  const totalLen = chunks.reduce((s, c) => s + c.length, 0);
  const full = new Uint8Array(totalLen);
  let off = 0;
  for (const c of chunks) { full.set(c, off); off += c.length; }

  const parsed = parseDicomSlice(full.buffer);
  assert.equal(parsed.ok, true, `Expected DICOM parse OK, got: ${parsed.error}`);
  assert.equal(parsed.rows, 8);
  assert.equal(parsed.cols, 8);
  assert.equal(parsed.modality, 'CT');
  assert.equal(parsed.patientName, 'DOE^JANE');
  assert.equal(parsed.pixels[0], 0); // 1024 * 1 - 1024 = 0 HU
  assert.equal(parsed.pixels[10], 100); // 1124 - 1024 = +100 HU
}

console.log('PASS Omega Virtual OT 8.0 Z-Depth, Fulcrum, PK/Ventilator, Complications, Freehand Incision/Suture, Visual Authoring & DICOM Suite');
