// Omega Virtual OT 9.5 — Verification Suite:
// 1. 3D Patient CT/MRI Iso-Surface Mesh Reconstruction (OmegaVolume3D: Bone, Vessels, Dual-Shell MRI Cortex + Hyperintense Lesion)
// 2. FlateDecode Compressed Hospital PDF Stream Extraction (zlib deflate -> BT..ET text -> clinical labs/vitals)
// 3. Encapsulated JPEG-in-DICOM Transfer Syntax (1.2.840.10008.1.2.4.50) Bitstream Detection & Extraction
// 4. Shared PBR Physical Material Caching (ZERO per-frame shader/material churn on repeated applyPhotorealismPass calls)
// 5. Hands-Free Sterile OR Voice Assistant (ORVoiceAssistant deterministic command parsing)
// 6. True 6-DOF WebXR Surgical Instrument Pose, Trigger & Grip Haptic Polling (WebXRBridge.pollXRControllers)
'use strict';

const assert = require('assert');
const zlib = require('zlib');

const Volume3D = require('../apps/theatre/core/volume_mesh3d.js');
const DicomVol = require('../apps/theatre/core/dicom_volume.js');
const MedImport = require('../apps/theatre/core/medical_import.js');
const PBR = require('../apps/theatre/core/pbr_materials.js');
const XRHaptics = require('../apps/theatre/core/xr_haptics.js');

function buildFlateDecodePdf(textLines) {
  const btBody =
    'BT\n/F1 12 Tf\n72 720 Td\n' +
    textLines.map((line) => `(${line.replace(/[()\\]/g, '\\$&')}) Tj 0 -16 Td`).join('\n') +
    '\nET\n';
  const compressed = zlib.deflateSync(Buffer.from(btBody, 'latin1'));
  const head = Buffer.from(
    `%PDF-1.4\n1 0 obj << /Length ${compressed.length} /Filter /FlateDecode >>\nstream\n`,
    'latin1'
  );
  const tail = Buffer.from('\nendstream\nendobj\n%%EOF\n', 'latin1');
  const full = Buffer.concat([head, compressed, tail]);
  return full.buffer.slice(full.byteOffset, full.byteOffset + full.byteLength);
}

function buildEncapsulatedJpegDicom(rows = 16, cols = 16) {
  const chunks = [];
  chunks.push(Buffer.alloc(128, 0));
  chunks.push(Buffer.from('DICM', 'ascii'));

  const pushTag = (group, elem, vr, valBuf) => {
    const padded = valBuf.length % 2 === 1 ? Buffer.concat([valBuf, Buffer.from([0])]) : valBuf;
    const isLong = ['OB', 'OW', 'SQ', 'UN', 'UT'].includes(vr);
    const hdr = Buffer.alloc(isLong ? 12 : 8);
    hdr.writeUInt16LE(group, 0);
    hdr.writeUInt16LE(elem, 2);
    hdr.write(vr, 4, 2, 'ascii');
    if (isLong) {
      hdr.writeUInt16LE(0, 6);
      hdr.writeUInt32LE(padded.length, 8);
    } else {
      hdr.writeUInt16LE(padded.length, 6);
    }
    chunks.push(hdr, padded);
  };

  pushTag(0x0002, 0x0010, 'UI', Buffer.from('1.2.840.10008.1.2.4.50', 'ascii')); // JPEG Baseline Process 1
  pushTag(0x0008, 0x0060, 'CS', Buffer.from('DX', 'ascii'));
  pushTag(0x0010, 0x0010, 'PN', Buffer.from('JPEG^PATIENT', 'ascii'));
  const u16 = (v) => { const b = Buffer.alloc(2); b.writeUInt16LE(v, 0); return b; };
  pushTag(0x0028, 0x0010, 'US', u16(rows));
  pushTag(0x0028, 0x0011, 'US', u16(cols));
  pushTag(0x0028, 0x0100, 'US', u16(8));

  // Encapsulated PixelData (7FE0,0010) with undefined length 0xFFFFFFFF
  const pxHdr = Buffer.alloc(12);
  pxHdr.writeUInt16LE(0x7fe0, 0);
  pxHdr.writeUInt16LE(0x0010, 2);
  pxHdr.write('OB', 4, 2, 'ascii');
  pxHdr.writeUInt16LE(0, 6);
  pxHdr.writeUInt32LE(0xffffffff, 8);
  chunks.push(pxHdr);

  // Empty Basic Offset Table (FFFE,E000, len=0)
  const bot = Buffer.alloc(8);
  bot.writeUInt16LE(0xfffe, 0);
  bot.writeUInt16LE(0xe000, 2);
  bot.writeUInt32LE(0, 4);
  chunks.push(bot);

  // Encapsulated JPEG fragment item containing SOI (FF D8) ... EOI (FF D9)
  const fakeJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xff, 0xd9]);
  const itemHdr = Buffer.alloc(8);
  itemHdr.writeUInt16LE(0xfffe, 0);
  itemHdr.writeUInt16LE(0xe000, 2);
  itemHdr.writeUInt32LE(fakeJpeg.length, 4);
  chunks.push(itemHdr, fakeJpeg);

  // Sequence Delimitation Item (FFFE,E0DD, len=0)
  const seqEnd = Buffer.alloc(8);
  seqEnd.writeUInt16LE(0xfffe, 0);
  seqEnd.writeUInt16LE(0xe0dd, 2);
  seqEnd.writeUInt32LE(0, 4);
  chunks.push(seqEnd);

  const full = Buffer.concat(chunks);
  return full.buffer.slice(full.byteOffset, full.byteOffset + full.byteLength);
}

function buildSyntheticMriVolume() {
  const cols = 32;
  const rows = 32;
  const depth = 20;
  const voxels = new Float32Array(cols * rows * depth);
  for (let z = 0; z < depth; z++) {
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const dx = (x - 16) / 11;
        const dy = (y - 16) / 12;
        const dz = (z - 10) / 7;
        const rBrain = dx * dx + dy * dy + dz * dz;
        let val = 0;
        if (rBrain <= 1.0) val = 480; // Cerebral cortex parenchyma
        const lx = (x - 11) / 3.2;
        const ly = (y - 14) / 3.5;
        const lz = (z - 10) / 2.6;
        if (lx * lx + ly * ly + lz * lz <= 1.0) val = 1050; // Hyperintense T2-FLAIR tumor core
        voxels[z * cols * rows + y * cols + x] = val;
      }
    }
  }
  return {
    ok: true,
    source: 'nifti_volume',
    cols,
    rows,
    depth,
    modality: 'MRI',
    isHounsfield: false,
    studyDescription: 'Brain T2-FLAIR 3T MRI',
    voxels,
  };
}

function makeMockThree() {
  class Color {
    constructor(hex = 0xffffff) { this.hex = typeof hex === 'number' ? hex : 0xffffff; }
    getHex() { return this.hex; }
    clone() { return new Color(this.hex); }
    getHSL(target) {
      const r = ((this.hex >> 16) & 255) / 255;
      const g = ((this.hex >> 8) & 255) / 255;
      const b = (this.hex & 255) / 255;
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const d = max - min;
      target.l = (max + min) / 2;
      target.s = d === 0 ? 0 : d / (1 - Math.abs(2 * target.l - 1));
      if (d === 0) target.h = 0;
      else if (max === r) target.h = (((g - b) / d) % 6) / 6;
      else if (max === g) target.h = ((b - r) / d + 2) / 6;
      else target.h = ((r - g) / d + 4) / 6;
      if (target.h < 0) target.h += 1;
      return target;
    }
  }
  class BufferAttribute { constructor(arr, itemSize) { this.array = arr; this.itemSize = itemSize; } }
  class BufferGeometry {
    constructor() { this.attributes = {}; this.index = null; }
    setAttribute(k, v) { this.attributes[k] = v; }
    setIndex(idx) { this.index = idx; }
    computeVertexNormals() { this.normalsComputed = true; }
    computeBoundingSphere() { this.boundingSphereComputed = true; }
  }
  class MeshStandardMaterial {
    constructor(opts = {}) {
      Object.assign(this, opts);
      this.isMeshStandardMaterial = true;
      this.color = opts.color instanceof Color ? opts.color : new Color(opts.color ?? 0xffffff);
      this.emissive = opts.emissive instanceof Color ? opts.emissive : new Color(opts.emissive ?? 0x000000);
      this.disposed = false;
    }
    dispose() { this.disposed = true; }
  }
  class MeshPhysicalMaterial extends MeshStandardMaterial {
    constructor(opts = {}) {
      super(opts);
      this.isMeshPhysicalMaterial = true;
    }
  }
  class Mesh {
    constructor(geo, mat) {
      this.geometry = geo;
      this.material = mat;
      this.isMesh = true;
      this.position = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
      this.rotation = { x: 0, y: 0, z: 0 };
      this.castShadow = false;
      this.receiveShadow = false;
    }
  }
  class Group {
    constructor() {
      this.children = [];
      this.position = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
      this.rotation = { x: 0, y: 0, z: 0 };
    }
    add(...items) { this.children.push(...items); }
    traverse(fn) {
      fn(this);
      for (const c of this.children) {
        if (typeof c.traverse === 'function') c.traverse(fn);
        else fn(c);
      }
    }
  }
  return {
    Color,
    BufferAttribute,
    BufferGeometry,
    MeshStandardMaterial,
    MeshPhysicalMaterial,
    Mesh,
    Group,
    DoubleSide: 2,
    FrontSide: 0,
  };
}

async function run() {
  const T = makeMockThree();

  // 1. 3D Patient CT Bone & Dual-Shell MRI Iso-Surface Reconstruction
  const headCt = DicomVol.buildSyntheticVolume('craniotomy');
  const ctMesh = Volume3D.extractIsoSurfaceMesh(headCt, { preset: 'bone', smoothPasses: 2 });
  assert.strictEqual(ctMesh.ok, true, 'CT cranial bone iso-surface must succeed');
  assert.ok(ctMesh.triangleCount > 200, `Expected >200 bone triangles, got ${ctMesh.triangleCount}`);
  assert.ok(ctMesh.vertexCount > 100, 'Expected smoothed vertices');

  const mriVol = buildSyntheticMriVolume();
  const mriThree = Volume3D.buildThreeVolumeMesh(T, mriVol, { preset: 'auto', scale: 28 });
  assert.strictEqual(mriThree.ok, true, 'MRI 3D dual-shell reconstruction must succeed');
  assert.strictEqual(mriThree.summary.hasLesionOverlay, true, 'MRI auto-reconstruction must overlay glowing hyperintense lesion');
  assert.ok(mriThree.summary.triangleCount > 200, `Expected >200 MRI triangles, got ${mriThree.summary.triangleCount}`);
  assert.strictEqual(mriThree.group.children.length, 2, 'MRI dual-shell group should contain cortex shell + lesion core');

  // 2. Real FlateDecode Compressed Hospital PDF Stream Extraction
  const pdfBuf = buildFlateDecodePdf([
    'Patient Name: Meera Krishnan',
    'MRN: HOSP-88412  Age: 47F',
    'BP: 118/72  HR: 78 bpm  SpO2: 99%',
    'WBC: 15.2  Hemoglobin: 10.4  INR: 1.9  Lactate: 3.1',
    'Impression: Acute gangrenous cholecystitis with impacted neck calculus.',
  ]);
  const extractedPdfText = await MedImport.extractPdfPlainTextAsync(pdfBuf);
  assert.ok(extractedPdfText.includes('Meera Krishnan'), 'FlateDecode PDF must extract patient name');
  assert.ok(extractedPdfText.includes('15.2'), 'FlateDecode PDF must extract WBC value');
  const rep = await MedImport.parseClinicalReportAsync(pdfBuf, 'hospital_labs_flate.pdf');
  assert.strictEqual(rep.ok, true);
  assert.strictEqual(rep.isPdf, true);
  assert.strictEqual(rep.patient.name, 'Meera Krishnan');
  assert.strictEqual(rep.vitals.sys, 118);
  assert.ok(rep.labs.length >= 4, `Expected >=4 extracted labs from FlateDecode PDF, got ${rep.labs.length}`);
  assert.ok(rep.abnormalCount >= 3, 'Abnormal flags must trigger on compressed PDF labs');

  // 3. Encapsulated JPEG-in-DICOM Transfer Syntax Detection & Frame Extraction
  const jpegDcmBuf = buildEncapsulatedJpegDicom(16, 16);
  const jpegParsed = DicomVol.parseDicomAdvanced(jpegDcmBuf);
  assert.strictEqual(jpegParsed.ok, true, 'Encapsulated JPEG DICOM must parse cleanly');
  assert.strictEqual(jpegParsed.jpegCompressed, true, 'Must flag jpegCompressed=true');
  assert.strictEqual(jpegParsed.transferSyntax, '1.2.840.10008.1.2.4.50');
  assert.ok(jpegParsed.jpegBytes && jpegParsed.jpegBytes[0] === 0xff && jpegParsed.jpegBytes[1] === 0xd8, 'Must extract SOI 0xFF 0xD8 JPEG bitstream');

  // 4. Shared PBR Physical Material Cache (ZERO per-frame shader churn!)
  const makeTestGroup = () => {
    const g = new T.Group();
    g.add(new T.Mesh(new T.BufferGeometry(), new T.MeshStandardMaterial({ color: 0xb83a3a, roughness: 0.45, metalness: 0.05 })));
    g.add(new T.Mesh(new T.BufferGeometry(), new T.MeshStandardMaterial({ color: 0xc8d8e4, roughness: 0.25, metalness: 0.85 })));
    return g;
  };
  const g1 = makeTestGroup();
  PBR.applyPhotorealismPass(g1, T, {}, true);
  const countAfterFirst = PBR.getCachedMaterialCount();
  assert.ok(countAfterFirst >= 2, 'Shared PBR cache should populate on first pass');
  const g2 = makeTestGroup();
  PBR.applyPhotorealismPass(g2, T, {}, true);
  assert.strictEqual(PBR.getCachedMaterialCount(), countAfterFirst, 'Repeated passes with same material signatures must reuse cache without growth');
  assert.strictEqual(g1.children[0].material, g2.children[0].material, 'Identical biological materials must share the exact cached MeshPhysicalMaterial instance');

  // 5. Hands-Free Sterile OR Voice Assistant Command Parsing
  const voice = new XRHaptics.ORVoiceAssistant(null);
  assert.strictEqual(voice.parseCommand('Anesthesia give fluid bolus now').arg, 'fluid');
  assert.strictEqual(voice.parseCommand('Switch to sterile drapes view').arg, 'draped');
  assert.strictEqual(voice.parseCommand('Reconstruct 3D patient scan mesh').action, 'volume3d');
  assert.strictEqual(voice.parseCommand('Select titanium clip applier').arg, 'clip');
  assert.strictEqual(voice.parseCommand('Confirm critical view of safety').arg, 'cvs');
  assert.strictEqual(voice.commandCount, 5);
  assert.strictEqual(voice.parseCommand('unintelligible background chatter').matched, false);

  // 6. True 6-DOF WebXR Surgical Controller Pose + Trigger + Grip Haptics Polling
  const xrBridge = new XRHaptics.WebXRBridge(null);
  let hapticPulses = 0;
  let discreteFired = 0;
  const mockSim = {
    left: { x: 0, y: 0, z: 0 },
    right: { x: 0, y: 0, z: 0 },
    leftGrasping: false,
    rightActive: false,
    moveLeft(x, y, z) { this.left = { x, y, z }; },
    moveRight(x, y, z) { this.right = { x, y, z }; },
    performDiscreteAction() { discreteFired++; return { ok: true }; },
  };
  const mockHaptics = { pulse() { hapticPulses++; return true; } };
  xrBridge.activeSession = {
    inputSources: [
      { handedness: 'left', position: { x: -0.15, y: 1.15, z: -0.4 }, gamepad: { buttons: [{ pressed: true, value: 1 }, { pressed: false, value: 0 }] } },
      { handedness: 'right', position: { x: 0.12, y: 1.0, z: -0.35 }, gamepad: { buttons: [{ pressed: true, value: 0.9 }, { pressed: true, value: 1 }] } },
    ],
  };
  const xrRes = xrBridge.pollXRControllers(null, mockSim, mockHaptics);
  assert.strictEqual(xrRes.active, true);
  assert.strictEqual(xrRes.leftTracked, true);
  assert.strictEqual(xrRes.rightTracked, true);
  assert.strictEqual(mockSim.leftGrasping, true);
  assert.strictEqual(mockSim.rightActive, true);
  assert.strictEqual(discreteFired, 1, 'Right controller grip press must fire discrete surgical action');
  assert.ok(hapticPulses >= 2, 'Triggers and grip action must fire WebXR haptics');
  assert.ok(mockSim.left.x < 0 && mockSim.right.x > 0, 'Left/right 6-DOF poses must map to surgical workspace');

  console.log(
    `PASS Omega Virtual OT 9.5 Suite -> CT 3D Bone (${ctMesh.triangleCount} tris) + ` +
      `MRI Dual-Shell Cortex+Lesion (${mriThree.summary.triangleCount} tris) + ` +
      `FlateDecode PDF (${rep.labs.length} labs) + JPEG-in-DICOM + PBR Cache (${countAfterFirst} shared mats) + ` +
      `Voice OR (${voice.commandCount} cmds) + 6-DOF WebXR Controllers verified`
  );
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
