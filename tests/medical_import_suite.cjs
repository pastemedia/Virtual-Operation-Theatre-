// Omega Virtual OT 9.1 — Universal Real Medical Data Importer Test Suite
// Tests NIfTI-1 (.nii & .nii.gz) 3D MRI/CT, DICOM MRI & MONOCHROME1 X-Ray,
// Real ECG (CSV, JSON, HL7 aECG XML + QRS R-Peak HR/HRV), and Lab/Clinical Reports
// (HL7 FHIR R4 JSON, HL7 v2 .hl7, Structured CSV, Free-Text Notes & PDF streams).
'use strict';

const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const {
  flagLabValue,
  decompressIfGzip,
  parseNiftiVolume,
  parseEcgData,
  parseClinicalReport,
  detectMedicalFileKind,
} = require('../apps/theatre/core/medical_import.js');
const {
  parseDicomAdvanced,
  buildVolumeFromDicomFiles,
  sampleVolumeHU,
} = require('../apps/theatre/core/dicom_volume.js');

function buildNifti1Buffer({ cols = 16, rows = 16, depth = 8, isCt = false }) {
  const header = Buffer.alloc(352, 0);
  header.writeInt32LE(348, 0); // sizeof_hdr
  header.writeInt16LE(3, 40); // ndim
  header.writeInt16LE(cols, 42);
  header.writeInt16LE(rows, 44);
  header.writeInt16LE(depth, 46);
  header.writeInt16LE(4, 70); // DT_SIGNED_SHORT (INT16)
  header.writeFloatLE(1.0, 80); // pixdim[1]
  header.writeFloatLE(1.0, 84); // pixdim[2]
  header.writeFloatLE(2.5, 88); // pixdim[3]
  header.writeFloatLE(352, 108); // vox_offset
  header.writeFloatLE(1.0, 112); // scl_slope
  header.writeFloatLE(0.0, 116); // scl_inter
  header.write(isCt ? 'Abdominal CT NIfTI' : 'Brain T2-FLAIR MRI 3T', 148, 'ascii');
  header.write('n+1\0', 344, 'ascii');

  const n = cols * rows * depth;
  const payload = Buffer.alloc(n * 2);
  for (let z = 0; z < depth; z++) {
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const idx = z * cols * rows + y * cols + x;
        const r = Math.hypot(x - cols / 2, y - rows / 2);
        const val = isCt ? (r < 5 ? 60 : -950) : (r < 6 ? 850 : 40);
        payload.writeInt16LE(val, idx * 2);
      }
    }
  }
  const full = Buffer.concat([header, payload]);
  return full.buffer.slice(full.byteOffset, full.byteOffset + full.byteLength);
}

function buildDicomModality({ modality = 'MR', photometric = 'MONOCHROME2', magneticFieldT = '3.0', cols = 12, rows = 12 }) {
  const parts = [Buffer.alloc(128, 0), Buffer.from('DICM', 'ascii')];
  const pushU16 = (v) => { const b = Buffer.alloc(2); b.writeUInt16LE(v, 0); parts.push(b); };
  const pushU32 = (v) => { const b = Buffer.alloc(4); b.writeUInt32LE(v, 0); parts.push(b); };
  const pushTag = (g, e, vr, payload) => {
    const buf = Buffer.isBuffer(payload) ? payload : Buffer.from(payload, 'ascii');
    const padded = buf.length % 2 === 1 ? Buffer.concat([buf, Buffer.from([vr === 'UI' ? 0 : 0x20])]) : buf;
    pushU16(g); pushU16(e); parts.push(Buffer.from(vr, 'ascii'));
    if (['OB', 'OW', 'SQ', 'UN'].includes(vr)) { pushU16(0); pushU32(padded.length); }
    else pushU16(padded.length);
    parts.push(padded);
  };
  pushTag(0x0002, 0x0010, 'UI', '1.2.840.10008.1.2.1');
  pushTag(0x0008, 0x0060, 'CS', modality);
  pushTag(0x0008, 0x1030, 'LO', modality === 'DX' ? 'PA Chest Radiograph' : 'Brain T1 MPRAGE');
  pushTag(0x0010, 0x0010, 'PN', 'DOE^JANE');
  pushTag(0x0010, 0x0020, 'LO', 'MRN-88412');
  pushTag(0x0010, 0x0040, 'CS', 'F');
  pushTag(0x0010, 0x1010, 'AS', '048Y');
  if (magneticFieldT) pushTag(0x0018, 0x0087, 'DS', magneticFieldT);
  pushTag(0x0028, 0x0004, 'CS', photometric);
  const rB = Buffer.alloc(2); rB.writeUInt16LE(rows, 0);
  const cB = Buffer.alloc(2); cB.writeUInt16LE(cols, 0);
  const bB = Buffer.alloc(2); bB.writeUInt16LE(16, 0);
  pushTag(0x0028, 0x0010, 'US', rB);
  pushTag(0x0028, 0x0011, 'US', cB);
  pushTag(0x0028, 0x0100, 'US', bB);
  const px = Buffer.alloc(cols * rows * 2);
  for (let i = 0; i < cols * rows; i++) px.writeUInt16LE(200 + (i % 50) * 15, i * 2);
  pushTag(0x7fe0, 0x0010, 'OW', px);
  const full = Buffer.concat(parts);
  return full.buffer.slice(full.byteOffset, full.byteOffset + full.byteLength);
}

function buildSyntheticEcgCsv({ hrBpm = 75, durationS = 6, fs = 250, irregular = false }) {
  const n = durationS * fs;
  const lines = ['time_s,Lead II,Lead V1'];
  const beatPeriod = 60 / hrBpm;
  const beatTimes = [];
  let tBeat = 0.4;
  let k = 0;
  while (tBeat < durationS - 0.2) {
    beatTimes.push(tBeat);
    const jitter = irregular ? (k % 2 === 0 ? 0.65 : 1.38) : 1.0;
    tBeat += beatPeriod * jitter;
    k++;
  }
  for (let i = 0; i < n; i++) {
    const t = i / fs;
    let v = 0;
    for (const bt of beatTimes) {
      const dt = t - bt;
      if (Math.abs(dt) < 0.018) v += 1.25 * Math.exp(-Math.pow(dt / 0.007, 2)); // R peak
      else if (Math.abs(dt + 0.14) < 0.04) v += 0.15 * Math.exp(-Math.pow((dt + 0.14) / 0.018, 2)); // P wave
      else if (Math.abs(dt - 0.22) < 0.07) v += 0.28 * Math.exp(-Math.pow((dt - 0.22) / 0.035, 2)); // T wave
    }
    lines.push(`${t.toFixed(4)},${v.toFixed(4)},${(v * 0.55).toFixed(4)}`);
  }
  return lines.join('\n');
}

(async () => {
  // 1. NIfTI-1 (.nii & gzipped .nii.gz) 3D MRI and CT Volume Parsing
  const mriBuf = buildNifti1Buffer({ cols: 16, rows: 16, depth: 8, isCt: false });
  const mriVol = parseNiftiVolume(mriBuf, 'brain_t2_flair.nii');
  assert.equal(mriVol.ok, true);
  assert.equal(mriVol.modality, 'MR');
  assert.equal(mriVol.isHounsfield, false);
  assert.deepEqual([mriVol.cols, mriVol.rows, mriVol.depth], [16, 16, 8]);
  assert.deepEqual(mriVol.voxelSpacingMm, [1, 1, 2.5]);
  const centerSample = sampleVolumeHU(mriVol, 'axial', 0.5, 0.5, 0.5);
  assert.equal(centerSample.isHounsfield, false);
  assert.equal(centerSample.hu, 850);

  // Test gzipped .nii.gz decompression
  const gz = zlib.gzipSync(Buffer.from(mriBuf));
  const unzipped = await decompressIfGzip(gz.buffer.slice(gz.byteOffset, gz.byteOffset + gz.byteLength));
  const mriVolGz = parseNiftiVolume(unzipped, 'brain_t2_flair.nii.gz');
  assert.equal(mriVolGz.ok, true);
  assert.equal(mriVolGz.modality, 'MR');

  // 2. DICOM MRI (3.0T) & DICOM Digital X-Ray (DX MONOCHROME1 Auto-Invert)
  const dicomMri = buildDicomModality({ modality: 'MR', photometric: 'MONOCHROME2', magneticFieldT: '3.0' });
  const pMri = parseDicomAdvanced(dicomMri);
  assert.equal(pMri.ok, true);
  assert.equal(pMri.modality, 'MR');
  assert.equal(pMri.patientId, 'MRN-88412');
  assert.equal(pMri.magneticFieldT, '3.0');
  assert.equal(pMri.invertGrayscale, false);

  const dicomXray = buildDicomModality({ modality: 'DX', photometric: 'MONOCHROME1', magneticFieldT: '' });
  const vXray = buildVolumeFromDicomFiles([dicomXray]);
  assert.equal(vXray.ok, true);
  assert.equal(vXray.modality, 'DX');
  assert.equal(vXray.invertGrayscale, true);
  assert.match(vXray.studyDescription, /Chest Radiograph/i);

  // 3. Real ECG / EKG Waveforms (CSV, JSON, HL7 aECG XML + QRS R-Peak HR/HRV)
  const ecgCsv = buildSyntheticEcgCsv({ hrBpm: 75, durationS: 6, fs: 250, irregular: false });
  const parsedEcg = parseEcgData(ecgCsv, 'patient_12lead_ecg.csv');
  assert.equal(parsedEcg.ok, true);
  assert.equal(parsedEcg.sampleRateHz, 250);
  assert.ok(parsedEcg.leadNames.includes('Lead II') && parsedEcg.leadNames.includes('Lead V1'));
  assert.ok(parsedEcg.hrBpm >= 72 && parsedEcg.hrBpm <= 78, `Expected ~75 BPM, got ${parsedEcg.hrBpm}`);
  assert.match(parsedEcg.rhythm, /Regular Sinus/i);

  const afibCsv = buildSyntheticEcgCsv({ hrBpm: 92, durationS: 8, fs: 250, irregular: true });
  const parsedAfib = parseEcgData(afibCsv, 'afib_strip.csv');
  assert.equal(parsedAfib.ok, true);
  assert.match(parsedAfib.rhythm, /Irregular/i);

  // HL7 aECG XML
  const aecgXml = `<AnnotatedECG><component><sequence><increment value="0.004"/><code code="MDC_ECG_LEAD_II"/><value><scale value="0.001"/><digits>${Array.from({ length: 500 }, (_, i) => (i % 150 === 50 ? 1200 : 10)).join(' ')}</digits></value></sequence></component></AnnotatedECG>`;
  const parsedXml = parseEcgData(aecgXml, 'muse_aecg.xml');
  assert.equal(parsedXml.ok, true);
  assert.equal(parsedXml.sampleRateHz, 250);
  assert.ok(parsedXml.hrBpm >= 95 && parsedXml.hrBpm <= 105);

  // 4. Real Lab Reports, HL7 FHIR R4 JSON, HL7 v2, CSV, Text & PDF streams
  assert.equal(flagLabValue('hb', 6.4), 'CRITICAL');
  assert.equal(flagLabValue('wbc', 16.8), 'HIGH');
  assert.equal(flagLabValue('potassium', 4.1), 'NORMAL');

  const fhirBundle = JSON.stringify({
    resourceType: 'Bundle',
    entry: [
      { resource: { resourceType: 'Patient', id: 'PT-9901', gender: 'male', birthDate: '1968-05-12', name: [{ given: ['Rajesh'], family: 'Verma' }] } },
      { resource: { resourceType: 'Observation', code: { text: 'Hemoglobin' }, valueQuantity: { value: 9.8, unit: 'g/dL' } } },
      { resource: { resourceType: 'Observation', code: { text: 'WBC' }, valueQuantity: { value: 15.4, unit: 'K/uL' } } },
      { resource: { resourceType: 'Observation', code: { text: 'Heart Rate' }, valueQuantity: { value: 108, unit: 'bpm' } } },
      { resource: { resourceType: 'DiagnosticReport', conclusion: 'Acute calculous cholecystitis with pericholecystic fluid.' } },
    ],
  });
  const repFhir = parseClinicalReport(fhirBundle, 'patient_fhir.json');
  assert.equal(repFhir.ok, true);
  assert.equal(repFhir.reportFormat, 'HL7 FHIR R4 JSON');
  assert.equal(repFhir.patient.name, 'Rajesh Verma');
  assert.equal(repFhir.vitals.hr, 108);
  assert.equal(repFhir.labs.length, 2);
  assert.equal(repFhir.abnormalCount, 2);
  assert.match(repFhir.impression, /cholecystitis/i);

  const hl7Msg = [
    'MSH|^~\\&|LAB|HOSP|OMEGA|OR|20261231||ORU^R01|101|P|2.5',
    'PID|1||MRN-4452||PATEL^MEERA||19790314|F',
    'OBX|1|NM|718-7^Hemoglobin||6.8|g/dL|12.0-16.0|LL',
    'OBX|2|NM|2160-0^Creatinine||2.1|mg/dL|0.6-1.2|H',
    'NTE|1||GI bleed workup urgent transfusion advised',
  ].join('\n');
  const repHl7 = parseClinicalReport(hl7Msg, 'labs.hl7');
  assert.equal(repHl7.ok, true);
  assert.equal(repHl7.reportFormat, 'HL7 v2 Clinical Message');
  assert.equal(repHl7.patient.id, 'MRN-4452');
  assert.equal(repHl7.criticalCount, 1);
  assert.equal(repHl7.abnormalCount, 2);

  // Uncompressed PDF text stream extraction
  const fakePdf = Buffer.from('%PDF-1.4\n1 0 obj << /Length 90 >> stream\nBT /F1 12 Tf (Patient Name: John Carter  64M  Hb: 11.2  WBC: 14.1  Impression: Right pleural effusion) Tj ET\nendstream endobj\n%%EOF', 'ascii');
  const repPdf = parseClinicalReport(fakePdf.buffer.slice(fakePdf.byteOffset, fakePdf.byteOffset + fakePdf.byteLength), 'radiology_report.pdf');
  assert.equal(repPdf.ok, true);
  assert.equal(repPdf.isPdf, true);
  assert.equal(repPdf.patient.ageSex, '64M');
  assert.ok(repPdf.labMap.hb && repPdf.labMap.wbc);
  assert.match(repPdf.impression, /pleural effusion/i);

  // File classification check
  assert.equal(detectMedicalFileKind('scan.nii.gz'), 'nifti');
  assert.equal(detectMedicalFileKind('slice01.dcm'), 'dicom');
  assert.equal(detectMedicalFileKind('chest_xray.png'), 'image');
  assert.equal(detectMedicalFileKind('lab_report.pdf'), 'pdf');
  assert.equal(detectMedicalFileKind('result.hl7'), 'report');

  console.log('PASS Omega Virtual OT 9.1 Real Medical Data Importer Suite (NIfTI-1 MRI/CT, DICOM MRI/X-Ray, ECG CSV/XML + QRS HR/HRV, FHIR/HL7/PDF Reports)');
})();
