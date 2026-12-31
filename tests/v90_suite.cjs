// Omega Virtual OT 9.0 — Real-Time 1,008-Vertex Deformable Soft-Tissue Cut & Suture,
// Volumetric Multi-Slice DICOM + RLE Lossless Decompressor + 3-Plane/MIP + HU Probe,
// WebXR Bridge, Dual-Rumble Haptics, PerfMonitor & Procedure Specs Test Suite.
'use strict';

const assert = require('node:assert/strict');
const { DeformableTissueField } = require('../apps/theatre/core/deformable.js');
const {
  HU_WINDOWS,
  classifyHU,
  decodeDicomRle,
  parseDicomAdvanced,
  buildVolumeFromDicomFiles,
  buildSyntheticVolume,
  sampleVolumeHU,
} = require('../apps/theatre/core/dicom_volume.js');
const {
  HAPTIC_PROFILES,
  HapticFeedbackEngine,
  WebXRBridge,
  PerfMonitor,
} = require('../apps/theatre/core/xr_haptics.js');
const { CLINICAL_REFERENCE } = require('../apps/theatre/core/procedure_specs.js');

// === Helper: synthesize a valid binary DICOM Part-10 file (uncompressed or RLE Lossless) ===
function buildSyntheticDicomBuffer({ cols = 16, rows = 16, instanceNumber = 1, sliceLocation = 0.0, rle = false, fillHu = 1040 }) {
  const parts = [];
  const pushU16 = (v) => { const b = Buffer.alloc(2); b.writeUInt16LE(v, 0); parts.push(b); };
  const pushU32 = (v) => { const b = Buffer.alloc(4); b.writeUInt32LE(v, 0); parts.push(b); };
  const pushTag = (g, e, vr, payload) => {
    const buf = Buffer.isBuffer(payload) ? payload : Buffer.from(payload, 'ascii');
    const padded = buf.length % 2 === 1 ? Buffer.concat([buf, Buffer.from([vr === 'UI' ? 0 : 0x20])]) : buf;
    pushU16(g);
    pushU16(e);
    parts.push(Buffer.from(vr, 'ascii'));
    if (['OB', 'OW', 'SQ', 'UN'].includes(vr)) {
      pushU16(0);
      pushU32(padded.length);
    } else {
      pushU16(padded.length);
    }
    parts.push(padded);
  };

  parts.push(Buffer.alloc(128, 0));
  parts.push(Buffer.from('DICM', 'ascii'));

  // Transfer Syntax UID (0002,0010)
  const tsUid = rle ? '1.2.840.10008.1.2.5' : '1.2.840.10008.1.2.1';
  pushTag(0x0002, 0x0010, 'UI', tsUid);
  pushTag(0x0008, 0x0060, 'CS', 'CT');
  pushTag(0x0010, 0x0010, 'PN', 'TEST^VOLUMETRIC');
  pushTag(0x0020, 0x0013, 'IS', String(instanceNumber));
  pushTag(0x0020, 0x1041, 'DS', String(sliceLocation));

  const rowsBuf = Buffer.alloc(2); rowsBuf.writeUInt16LE(rows, 0);
  const colsBuf = Buffer.alloc(2); colsBuf.writeUInt16LE(cols, 0);
  const bitsBuf = Buffer.alloc(2); bitsBuf.writeUInt16LE(16, 0);
  pushTag(0x0028, 0x0010, 'US', rowsBuf);
  pushTag(0x0028, 0x0011, 'US', colsBuf);
  pushTag(0x0028, 0x0100, 'US', bitsBuf);
  pushTag(0x0028, 0x1050, 'DS', '40');
  pushTag(0x0028, 0x1051, 'DS', '400');
  pushTag(0x0028, 0x1052, 'DS', '-1000');
  pushTag(0x0028, 0x1053, 'DS', '1');

  const n = cols * rows;
  const rawPixels = new Uint16Array(n);
  for (let i = 0; i < n; i++) {
    rawPixels[i] = fillHu + (i % 4);
  }

  if (!rle) {
    const px = Buffer.alloc(n * 2);
    for (let i = 0; i < n; i++) px.writeUInt16LE(rawPixels[i], i * 2);
    pushTag(0x7fe0, 0x0010, 'OW', px);
  } else {
    // Encode 2 PackBits segments (high byte segment 0, low byte segment 1) per DICOM Part 5 Annex G
    const encodePackBits = (bytes) => {
      const out = [];
      let idx = 0;
      while (idx < bytes.length) {
        const chunk = Math.min(128, bytes.length - idx);
        out.push(chunk - 1);
        for (let k = 0; k < chunk; k++) out.push(bytes[idx + k]);
        idx += chunk;
      }
      return Buffer.from(out);
    };
    const hi = new Uint8Array(n);
    const lo = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      hi[i] = (rawPixels[i] >> 8) & 0xff;
      lo[i] = rawPixels[i] & 0xff;
    }
    const seg0 = encodePackBits(hi);
    const seg1 = encodePackBits(lo);
    const header = Buffer.alloc(64, 0);
    header.writeUInt32LE(2, 0);
    header.writeUInt32LE(64, 4);
    header.writeUInt32LE(64 + seg0.length, 8);
    const frame = Buffer.concat([header, seg0, seg1]);
    const paddedFrame = frame.length % 2 === 1 ? Buffer.concat([frame, Buffer.from([0])]) : frame;

    // Encapsulated Pixel Data (7FE0,0010) with Undefined Length 0xFFFFFFFF + Basic Offset Table + Frame Item + Seq Delimiter
    pushU16(0x7fe0); pushU16(0x0010);
    parts.push(Buffer.from('OB', 'ascii'));
    pushU16(0); pushU32(0xffffffff);
    // Empty Basic Offset Table item (FFFE,E000, len=0)
    pushU16(0xfffe); pushU16(0xe000); pushU32(0);
    // Encapsulated RLE frame item (FFFE,E000)
    pushU16(0xfffe); pushU16(0xe000); pushU32(paddedFrame.length);
    parts.push(paddedFrame);
    // Sequence delimitation item (FFFE,E0DD, len=0)
    pushU16(0xfffe); pushU16(0xe0dd); pushU32(0);
  }

  const full = Buffer.concat(parts);
  return full.buffer.slice(full.byteOffset, full.byteOffset + full.byteLength);
}

// 1. Real-Time 1,008-Vertex Deformable Soft-Tissue Engine
{
  const field = new DeformableTissueField({ cols: 36, rows: 28, width: 34, height: 24 });
  assert.equal(field.count, 1008);
  assert.equal(field.posZ.length, 1008);
  assert.equal(field.colors.length, 1008 * 3);

  // Indentation & elastic spring-damper rebound
  const centerIdx = Math.floor(28 / 2) * 36 + Math.floor(36 / 2);
  const restZ = field.restZ[centerIdx];
  for (let i = 0; i < 10; i++) {
    field.applyContact(0, 0, 6.0, { toolId: 'dissector', active: false, dt: 0.02 });
    field.step(0.02);
  }
  const depressedZ = field.posZ[centerIdx];
  assert.ok(depressedZ < restZ - 0.15, `Expected indentation Z < ${restZ - 0.15}, got ${depressedZ}`);
  for (let i = 0; i < 45; i++) field.step(0.02);
  const reboundedZ = field.posZ[centerIdx];
  assert.ok(reboundedZ > depressedZ + 0.12, 'Spring-damper should rebound toward rest surface');

  // Continuous freehand scalpel incision & cautery eschar splitting
  for (let step = 0; step <= 24; step++) {
    const x = -10 + (20 * step) / 24;
    const toolId = step > 12 ? 'hook' : 'dissector';
    for (let k = 0; k < 4; k++) {
      field.applyContact(x, 0, 5.5, { toolId, active: true, dt: 0.03 });
      field.step(0.02);
    }
  }
  const afterCut = field.getMetrics();
  assert.equal(afterCut.vertexCount, 1008);
  assert.ok(afterCut.incisedVertices >= 20, `Expected >= 20 incised vertices, got ${afterCut.incisedVertices}`);
  assert.ok(afterCut.maxDepthMm >= 2.0, `Expected incision depth >= 2.0mm, got ${afterCut.maxDepthMm}`);
  assert.ok(afterCut.meanWoundGapMm > 0.3, `Expected dermal lip parting > 0.3mm, got ${afterCut.meanWoundGapMm}`);
  assert.ok(afterCut.charredVertices > 0, 'Expected cautery charred vertices > 0');

  // 3D braided suture placement pulls parted dermal lips back together
  const gapBefore = afterCut.meanWoundGapMm;
  assert.equal(field.addSuture(-8, -3.5, -8, 3.5).ok, true);
  assert.equal(field.addSuture(-2, -3.5, -2, 3.5).ok, true);
  assert.equal(field.addSuture(4, -3.5, 4, 3.5).ok, true);
  assert.equal(field.addSuture(8, -3.5, 8, 3.5).ok, true);
  for (let i = 0; i < 40; i++) field.step(0.02);
  const afterSuture = field.getMetrics();
  assert.equal(afterSuture.sutureCount, 4);
  assert.ok(afterSuture.meanWoundGapMm < gapBefore, 'Sutures should approximate wound edges and reduce gap');
  assert.ok(afterSuture.closedGapPct > 25, `Expected closedGapPct > 25%, got ${afterSuture.closedGapPct}`);

  // Reset restores pristine state
  field.reset();
  assert.equal(field.getMetrics().incisedVertices, 0);
  assert.equal(field.getMetrics().sutureCount, 0);
}

// 2. Volumetric Multi-Slice DICOM Loader + DICOM RLE Lossless Decompressor + 3D Synthetic HU Volume
{
  assert.ok(HU_WINDOWS.soft && HU_WINDOWS.liver && HU_WINDOWS.stone && HU_WINDOWS.lung);
  assert.match(classifyHU(-950), /Air/i);
  assert.match(classifyHU(-80), /Adipose/i);
  assert.match(classifyHU(55), /Soft Tissue/i);
  assert.match(classifyHU(850), /Bone/i);

  // Direct PackBits RLE decompressor check
  const seg = new Uint8Array([0xfe, 0x42, 0x01, 0x10, 0x20]); // 3x 0x42, then 0x10, 0x20 => 5 bytes
  const header = new Uint8Array(64 + seg.length);
  const dv = new DataView(header.buffer);
  dv.setUint32(0, 1, true);
  dv.setUint32(4, 64, true);
  header.set(seg, 64);
  const decoded = decodeDicomRle(header, 5, 1);
  assert.equal(decoded.ok, true);
  assert.deepEqual(Array.from(decoded.raw), [0x42, 0x42, 0x42, 0x10, 0x20]);

  // Real binary RLE Lossless (1.2.840.10008.1.2.5) DICOM file parsing
  const rleBuf = buildSyntheticDicomBuffer({ cols: 16, rows: 16, instanceNumber: 2, sliceLocation: 2.5, rle: true, fillHu: 1080 });
  const parsedRle = parseDicomAdvanced(rleBuf);
  assert.equal(parsedRle.ok, true);
  assert.equal(parsedRle.rleCompressed, true);
  assert.equal(parsedRle.cols, 16);
  assert.equal(parsedRle.rows, 16);
  assert.equal(parsedRle.pixels[0], 80); // 1080 + (-1000)

  // Multi-slice DICOM series sorting by InstanceNumber / SliceLocation
  const s3 = buildSyntheticDicomBuffer({ cols: 16, rows: 16, instanceNumber: 3, sliceLocation: 5.0, rle: false, fillHu: 1300 });
  const s1 = buildSyntheticDicomBuffer({ cols: 16, rows: 16, instanceNumber: 1, sliceLocation: 0.0, rle: false, fillHu: 1040 });
  const s2 = buildSyntheticDicomBuffer({ cols: 16, rows: 16, instanceNumber: 2, sliceLocation: 2.5, rle: true, fillHu: 1120 });
  const vol = buildVolumeFromDicomFiles([s3, s1, s2]);
  assert.equal(vol.ok, true);
  assert.equal(vol.source, 'dicom_series');
  assert.equal(vol.depth, 3);
  assert.equal(vol.rleCompressed, true);
  // Slice 0 must be instance 1 (HU +40), Slice 1 instance 2 (+120), Slice 2 instance 3 (+300)
  assert.equal(sampleVolumeHU(vol, 'axial', 0.0, 0, 0).hu, 40);
  assert.equal(sampleVolumeHU(vol, 'axial', 0.4, 0, 0).hu, 120);
  assert.equal(sampleVolumeHU(vol, 'axial', 0.9, 0, 0).hu, 300);

  // Synthetic 3D HU Volume across all 12 specialties + 3-plane sampling
  const specialties = [
    'cholecystectomy', 'appendectomy', 'vascular', 'hernia', 'thoracostomy', 'gastrectomy',
    'cricothyroidotomy', 'colectomy', 'craniotomy', 'cesarean', 'orthopedics', 'cabg',
  ];
  for (const sp of specialties) {
    const sv = buildSyntheticVolume(sp);
    assert.equal(sv.ok, true);
    assert.equal(sv.voxels.length, 64 * 64 * 32);
    const pAx = sampleVolumeHU(sv, 'axial', 0.5, 0.5, 0.5);
    const pCor = sampleVolumeHU(sv, 'coronal', 0.5, 0.5, 0.5);
    const pSag = sampleVolumeHU(sv, 'sagittal', 0.5, 0.5, 0.5);
    assert.ok(Number.isFinite(pAx.hu) && typeof pAx.tissueLabel === 'string');
    assert.ok(Number.isFinite(pCor.hu) && Number.isFinite(pSag.hu));
  }
}

// 3. WebXR Bridge, Dual-Rumble Haptic Force Feedback & PerfMonitor
{
  assert.ok(HAPTIC_PROFILES.clip_snap && HAPTIC_PROFILES.hazard_thump && HAPTIC_PROFILES.suture_knot);

  const effects = [];
  const mockNav = {
    getGamepads: () => [
      {
        connected: true,
        vibrationActuator: {
          playEffect: (type, params) => effects.push({ type, ...params }),
        },
      },
    ],
    xr: {
      isSessionSupported: async (mode) => mode === 'immersive-vr',
    },
  };

  const haptics = new HapticFeedbackEngine(mockNav);
  const fired = haptics.pulse('clip_snap', 1.0);
  assert.equal(fired, true);
  assert.equal(haptics.pulseCount, 1);
  assert.equal(effects.length, 1);
  assert.equal(effects[0].type, 'dual-rumble');
  assert.ok(effects[0].strongMagnitude > 0.5);

  const xr = new WebXRBridge(mockNav);
  xr.probeSupport().then((ok) => {
    assert.equal(ok, true);
  });

  const pm = new PerfMonitor();
  const mockRenderer = { info: { render: { calls: 42, triangles: 12800 } } };
  for (let i = 0; i < 30; i++) pm.sample(0.0166, mockRenderer, { cachedMaterials: 18, deformableVerts: 1008 });
  const snap = pm.snapshot();
  assert.ok(snap.fps >= 50 && snap.fps <= 70);
  assert.equal(snap.drawCalls, 42);
  assert.equal(snap.triangles, 12800);
  assert.equal(snap.deformableVerts, 1008);
  assert.match(pm.formatChip(), /FPS · 42 calls · 12\.8k tris/);
}

// 4. Extracted Clinical Procedure Specifications (all 12 specialties)
{
  const keys = Object.keys(CLINICAL_REFERENCE);
  assert.equal(keys.length, 12, `Expected 12 specialties in CLINICAL_REFERENCE, got ${keys.length}`);
  for (const k of keys) {
    assert.ok(Array.isArray(CLINICAL_REFERENCE[k].landmarks) && CLINICAL_REFERENCE[k].landmarks.length >= 3);
    assert.ok(Array.isArray(CLINICAL_REFERENCE[k].hazards) && CLINICAL_REFERENCE[k].hazards.length >= 2);
  }
}

console.log('PASS Omega Virtual OT 9.0 Deformable 3D Soft-Tissue, Volumetric DICOM/RLE MPR+HU, WebXR/Haptics, PerfMonitor & Procedure Specs Suite');
