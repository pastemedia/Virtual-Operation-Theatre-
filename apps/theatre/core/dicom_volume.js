// Omega Virtual OT 9.0 — 3D Volumetric DICOM Series Loader, DICOM RLE Lossless Decompressor,
// Synchronized 3-Plane MPR (Axial/Coronal/Sagittal), MIP Projection & Live Hounsfield Unit Probe.
(function (root) {
  'use strict';

  const HU_WINDOWS = {
    soft: { width: 400, level: 40, label: 'Soft Tissue (W400/L40)' },
    liver: { width: 150, level: 60, label: 'Parenchyma / Liver (W150/L60)' },
    stone: { width: 1500, level: 300, label: 'Bone / Calculus (W1500/L300)' },
    lung: { width: 1500, level: -600, label: 'Lung / Airway (W1500/L-600)' },
  };

  function classifyHU(hu) {
    if (hu < -700) return 'Air / Gas';
    if (hu < -200) return 'Lung Parenchyma';
    if (hu < -30) return 'Adipose / Fat';
    if (hu < 20) return 'Fluid / Bile / CSF';
    if (hu < 85) return 'Soft Tissue / Organ / Clot';
    if (hu < 320) return 'Contrast Vessel / Cartilage';
    return 'Cortical Bone / Calculus / Metal';
  }

  /** Decode DICOM Part 5 Annex G PackBits RLE Lossless byte-plane segments into raw pixels. */
  function decodeDicomRle(rleBytes, expectedPixels, bytesPerSample = 2) {
    if (!rleBytes || rleBytes.byteLength < 64) {
      return { ok: false, error: 'RLE segment header smaller than 64 bytes.' };
    }
    const u8 = rleBytes instanceof Uint8Array ? rleBytes : new Uint8Array(rleBytes);
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    const numSegments = dv.getUint32(0, true);
    if (numSegments < 1 || numSegments > 15 || numSegments < bytesPerSample) {
      return { ok: false, error: `Invalid DICOM RLE segment count: ${numSegments}` };
    }

    const offsets = [];
    for (let i = 0; i < numSegments; i++) {
      offsets.push(dv.getUint32(4 + i * 4, true));
    }

    const planes = [];
    for (let s = 0; s < bytesPerSample; s++) {
      const start = offsets[s];
      const end = s + 1 < numSegments ? offsets[s + 1] : u8.length;
      if (start >= u8.length || end > u8.length || start >= end) {
        return { ok: false, error: `Corrupt RLE segment bounds [${start}, ${end}]` };
      }
      const out = new Uint8Array(expectedPixels);
      let inIdx = start;
      let outIdx = 0;
      while (inIdx < end && outIdx < expectedPixels) {
        const hdr = u8[inIdx++];
        if (hdr <= 127) {
          const run = hdr + 1;
          for (let k = 0; k < run && inIdx < end && outIdx < expectedPixels; k++) {
            out[outIdx++] = u8[inIdx++];
          }
        } else if (hdr >= 129) {
          const run = 257 - hdr;
          const val = inIdx < end ? u8[inIdx++] : 0;
          for (let k = 0; k < run && outIdx < expectedPixels; k++) {
            out[outIdx++] = val;
          }
        }
        // hdr === 128 is PackBits no-op
      }
      planes.push(out);
    }

    const raw = new Uint16Array(expectedPixels);
    if (bytesPerSample === 1) {
      for (let i = 0; i < expectedPixels; i++) raw[i] = planes[0][i];
    } else {
      // DICOM RLE stores MSB plane first (segment 0), LSB plane second (segment 1)
      const msb = planes[0];
      const lsb = planes[1];
      for (let i = 0; i < expectedPixels; i++) {
        raw[i] = (msb[i] << 8) | lsb[i];
      }
    }
    return { ok: true, raw };
  }

  /** Parse one DICOM Part 10 slice (Uncompressed Explicit/Implicit VR OR RLE Lossless 1.2.840.10008.1.2.5). */
  function parseDicomAdvanced(arrayBuffer) {
    if (!arrayBuffer || arrayBuffer.byteLength < 136) {
      return { ok: false, error: 'File too small to be a DICOM slice.' };
    }
    const bytes = new Uint8Array(arrayBuffer);
    const dv = new DataView(arrayBuffer);
    const magic = String.fromCharCode(bytes[128], bytes[129], bytes[130], bytes[131]);
    let offset = magic === 'DICM' ? 132 : 0;

    let rows = 0;
    let cols = 0;
    let bitsAllocated = 16;
    let pixelRep = 0;
    let windowCenter = null;
    let windowWidth = null;
    let rescaleSlope = 1;
    let rescaleIntercept = 0;
    let instanceNumber = 0;
    let sliceLocation = 0;
    let transferSyntax = '';
    let modality = 'CT';
    let patientName = 'ANONYMIZED';
    let patientId = '';
    let patientSex = '';
    let patientAge = '';
    let studyDescription = '';
    let seriesDescription = '';
    let photometric = 'MONOCHROME2';
    let magneticFieldT = '';
    let kvp = '';
    let pixelOffset = -1;
    let pixelLen = 0;
    let isEncapsulatedRle = false;
    let isEncapsulatedJpeg = false;
    let jpegBytes = null;

    const EXPLICIT_LONG = new Set(['OB', 'OD', 'OF', 'OL', 'OW', 'SQ', 'UC', 'UN', 'UR', 'UT']);
    const VALID_VR = new Set([
      'AE', 'AS', 'AT', 'CS', 'DA', 'DS', 'DT', 'FL', 'FD', 'IS', 'LO', 'LT',
      'OB', 'OD', 'OF', 'OL', 'OW', 'PN', 'SH', 'SL', 'SQ', 'SS', 'ST', 'TM',
      'UC', 'UI', 'UL', 'UN', 'UR', 'US', 'UT',
    ]);
    const readStr = (s, l) => {
      let out = '';
      const end = Math.min(bytes.length, s + l);
      for (let i = s; i < end; i++) {
        if (bytes[i] === 0) break;
        out += String.fromCharCode(bytes[i]);
      }
      return out.trim();
    };

    let guard = 0;
    while (offset + 8 <= bytes.length && guard++ < 4096) {
      const group = dv.getUint16(offset, true);
      const elem = dv.getUint16(offset + 2, true);
      const vr = String.fromCharCode(bytes[offset + 4], bytes[offset + 5]);
      let vl = 0;
      let valStart = offset + 8;

      if (VALID_VR.has(vr)) {
        if (EXPLICIT_LONG.has(vr)) {
          if (offset + 12 > bytes.length) break;
          vl = dv.getUint32(offset + 8, true);
          valStart = offset + 12;
        } else {
          vl = dv.getUint16(offset + 6, true);
          valStart = offset + 8;
        }
      } else {
        vl = dv.getUint32(offset + 4, true);
        valStart = offset + 8;
      }

      if (group === 0x7fe0 && elem === 0x0010) {
        if (vl === 0xffffffff) {
          let pos = valStart;
          if (pos + 8 <= bytes.length && dv.getUint16(pos, true) === 0xfffe && dv.getUint16(pos + 2, true) === 0xe000) {
            const botLen = dv.getUint32(pos + 4, true);
            pos += 8 + botLen;
          }
          if (transferSyntax.includes('1.2.840.10008.1.2.5')) {
            if (pos + 8 <= bytes.length && dv.getUint16(pos, true) === 0xfffe && dv.getUint16(pos + 2, true) === 0xe000) {
              const fragLen = dv.getUint32(pos + 4, true);
              pixelOffset = pos + 8;
              pixelLen = Math.min(fragLen, bytes.length - pixelOffset);
              isEncapsulatedRle = true;
            }
            break;
          }
          // Encapsulated JPEG / JPEG-Baseline / JPEG-Extended (1.2.840.10008.1.2.4.50 / .51 / .57 / .70)
          const extractedJpeg = extractEncapsulatedJpegBytes(bytes, dv, valStart);
          if (extractedJpeg) {
            jpegBytes = extractedJpeg;
            isEncapsulatedJpeg = true;
            pixelOffset = pos;
            pixelLen = extractedJpeg.byteLength;
          }
          break;
        }
        if (vl !== 0xffffffff) {
          pixelOffset = valStart;
          pixelLen = vl;
          isEncapsulatedRle = transferSyntax.includes('1.2.840.10008.1.2.5');
        }
        break;
      }

      if (vl === 0xffffffff || valStart + vl > bytes.length) break;

      if (group === 0x0002 && elem === 0x0010) transferSyntax = readStr(valStart, vl);
      else if (group === 0x0008 && elem === 0x0060) modality = readStr(valStart, vl) || modality;
      else if (group === 0x0008 && elem === 0x1030) studyDescription = readStr(valStart, vl) || studyDescription;
      else if (group === 0x0008 && elem === 0x103e) seriesDescription = readStr(valStart, vl) || seriesDescription;
      else if (group === 0x0010 && elem === 0x0010) patientName = readStr(valStart, vl) || patientName;
      else if (group === 0x0010 && elem === 0x0020) patientId = readStr(valStart, vl) || patientId;
      else if (group === 0x0010 && elem === 0x0040) patientSex = readStr(valStart, vl) || patientSex;
      else if (group === 0x0010 && elem === 0x1010) patientAge = readStr(valStart, vl) || patientAge;
      else if (group === 0x0018 && elem === 0x0060) kvp = readStr(valStart, vl) || kvp;
      else if (group === 0x0018 && elem === 0x0087) magneticFieldT = readStr(valStart, vl) || magneticFieldT;
      else if (group === 0x0020 && elem === 0x0013) {
        const n = parseInt(readStr(valStart, vl), 10);
        if (Number.isFinite(n)) instanceNumber = n;
      } else if (group === 0x0020 && elem === 0x1041) {
        const v = parseFloat(readStr(valStart, vl));
        if (Number.isFinite(v)) sliceLocation = v;
      } else if (group === 0x0028 && elem === 0x0004) photometric = readStr(valStart, vl) || photometric;
      else if (group === 0x0028 && elem === 0x0010 && vl >= 2) rows = dv.getUint16(valStart, true);
      else if (group === 0x0028 && elem === 0x0011 && vl >= 2) cols = dv.getUint16(valStart, true);
      else if (group === 0x0028 && elem === 0x0100 && vl >= 2) bitsAllocated = dv.getUint16(valStart, true);
      else if (group === 0x0028 && elem === 0x0103 && vl >= 2) pixelRep = dv.getUint16(valStart, true);
      else if (group === 0x0028 && elem === 0x1050) {
        const v = parseFloat(readStr(valStart, vl).split('\\')[0]);
        if (Number.isFinite(v)) windowCenter = v;
      } else if (group === 0x0028 && elem === 0x1051) {
        const v = parseFloat(readStr(valStart, vl).split('\\')[0]);
        if (Number.isFinite(v) && v > 0) windowWidth = v;
      } else if (group === 0x0028 && elem === 0x1052) {
        const v = parseFloat(readStr(valStart, vl));
        if (Number.isFinite(v)) rescaleIntercept = v;
      } else if (group === 0x0028 && elem === 0x1053) {
        const v = parseFloat(readStr(valStart, vl));
        if (Number.isFinite(v) && v !== 0) rescaleSlope = v;
      }
      offset = valStart + vl;
    }

    if (!rows || !cols || (pixelOffset < 0 && !isEncapsulatedJpeg)) {
      return { ok: false, error: 'Missing PixelData (7FE0,0010) or Rows/Columns tags.' };
    }
    const count = rows * cols;
    const pixels = new Float32Array(count);

    if (isEncapsulatedJpeg) {
      // Encapsulated JPEG frame bytes extracted; sync parser flags jpegCompressed for parseDicomAsync decoding
      const modUpper = modality.toUpperCase();
      return {
        ok: true,
        rows,
        cols,
        bitsAllocated,
        instanceNumber,
        sliceLocation,
        modality: modUpper,
        transferSyntax,
        patientName,
        patientId,
        patientSex,
        patientAge,
        studyDescription,
        seriesDescription,
        photometric,
        invertGrayscale: photometric.toUpperCase() === 'MONOCHROME1',
        magneticFieldT,
        kvp,
        isHounsfield: modUpper === 'CT',
        windowCenter: Number.isFinite(windowCenter) ? windowCenter : 128,
        windowWidth: Number.isFinite(windowWidth) && windowWidth > 0 ? windowWidth : 255,
        rescaleSlope,
        rescaleIntercept,
        rleCompressed: false,
        jpegCompressed: true,
        jpegBytes,
        pixels,
      };
    }

    if (isEncapsulatedRle) {
      const bps = bitsAllocated <= 8 ? 1 : 2;
      const rleRes = decodeDicomRle(bytes.subarray(pixelOffset, pixelOffset + pixelLen), count, bps);
      if (!rleRes.ok) return rleRes;
      for (let i = 0; i < count; i++) {
        let raw = rleRes.raw[i];
        if (bps === 2 && pixelRep === 1 && raw >= 32768) raw -= 65536;
        pixels[i] = raw * rescaleSlope + rescaleIntercept;
      }
    } else if (bitsAllocated === 8 && pixelLen >= count) {
      for (let i = 0; i < count; i++) pixels[i] = bytes[pixelOffset + i] * rescaleSlope + rescaleIntercept;
    } else if (bitsAllocated === 16 && pixelLen >= count * 2) {
      for (let i = 0; i < count; i++) {
        const raw = pixelRep === 1 ? dv.getInt16(pixelOffset + i * 2, true) : dv.getUint16(pixelOffset + i * 2, true);
        pixels[i] = raw * rescaleSlope + rescaleIntercept;
      }
    } else {
      return { ok: false, error: `Unsupported BitsAllocated=${bitsAllocated} or truncated PixelData.` };
    }

    let minP = Infinity;
    let maxP = -Infinity;
    for (let i = 0; i < count; i++) {
      if (pixels[i] < minP) minP = pixels[i];
      if (pixels[i] > maxP) maxP = pixels[i];
    }
    const modUpper = modality.toUpperCase();
    const isCt = modUpper === 'CT';
    if (!Number.isFinite(windowCenter) || !Number.isFinite(windowWidth) || windowWidth <= 0) {
      if (isCt) {
        windowCenter = 40;
        windowWidth = 400;
      } else {
        const span = Math.max(1, maxP - minP);
        windowCenter = Number((minP + span * 0.5).toFixed(1));
        windowWidth = Number(span.toFixed(1));
      }
    }

    return {
      ok: true,
      rows,
      cols,
      bitsAllocated,
      instanceNumber,
      sliceLocation,
      modality: modUpper,
      transferSyntax,
      patientName,
      patientId,
      patientSex,
      patientAge,
      studyDescription,
      seriesDescription,
      photometric,
      invertGrayscale: photometric.toUpperCase() === 'MONOCHROME1',
      magneticFieldT,
      kvp,
      isHounsfield: isCt,
      windowCenter,
      windowWidth,
      rleCompressed: isEncapsulatedRle,
      jpegCompressed: false,
      pixels,
    };
  }

  /** Extract concatenated encapsulated JPEG bitstream (0xFF 0xD8 ... 0xFF 0xD9) from DICOM PixelData items. */
  function extractEncapsulatedJpegBytes(bytes, dv, valStart) {
    let pos = valStart;
    // Skip Basic Offset Table (FFFE,E000)
    if (pos + 8 <= bytes.length && dv.getUint16(pos, true) === 0xfffe && dv.getUint16(pos + 2, true) === 0xe000) {
      const botLen = dv.getUint32(pos + 4, true);
      pos += 8 + botLen;
    }
    const frags = [];
    let total = 0;
    let guard = 0;
    while (pos + 8 <= bytes.length && guard++ < 256) {
      const g = dv.getUint16(pos, true);
      const e = dv.getUint16(pos + 2, true);
      const len = dv.getUint32(pos + 4, true);
      if (g === 0xfffe && e === 0xe0dd) break; // Sequence Delimitation Item
      if (g !== 0xfffe || e !== 0xe000) break;
      const start = pos + 8;
      const end = Math.min(bytes.length, start + len);
      if (end > start) {
        frags.push(bytes.subarray(start, end));
        total += end - start;
      }
      pos = end;
    }
    if (!total) return null;
    const combined = new Uint8Array(total);
    let off = 0;
    for (const f of frags) {
      combined.set(f, off);
      off += f.length;
    }
    // Verify JPEG Start-Of-Image marker (FF D8)
    for (let i = 0; i < Math.min(16, combined.length - 1); i++) {
      if (combined[i] === 0xff && combined[i + 1] === 0xd8) {
        return i === 0 ? combined : combined.subarray(i);
      }
    }
    return null;
  }

  /** Async DICOM slice parser that also decodes encapsulated JPEG-Baseline/Extended frames in browser. */
  async function parseDicomAsync(arrayBuffer) {
    const parsed = parseDicomAdvanced(arrayBuffer);
    if (!parsed.ok || !parsed.jpegCompressed || !parsed.jpegBytes) return parsed;

    if (typeof createImageBitmap === 'function' && typeof document !== 'undefined') {
      try {
        const blob = new Blob([parsed.jpegBytes], { type: 'image/jpeg' });
        const bmp = await createImageBitmap(blob);
        const canvas = document.createElement('canvas');
        canvas.width = parsed.cols;
        canvas.height = parsed.rows;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(bmp, 0, 0, parsed.cols, parsed.rows);
        if (typeof bmp.close === 'function') bmp.close();
        const imgData = ctx.getImageData(0, 0, parsed.cols, parsed.rows).data;
        const slope = parsed.rescaleSlope ?? 1;
        const intercept = parsed.rescaleIntercept ?? 0;
        const count = parsed.cols * parsed.rows;
        let minP = Infinity;
        let maxP = -Infinity;
        for (let i = 0; i < count; i++) {
          const lum = 0.299 * imgData[i * 4] + 0.587 * imgData[i * 4 + 1] + 0.114 * imgData[i * 4 + 2];
          const val = lum * slope + intercept;
          parsed.pixels[i] = val;
          if (val < minP) minP = val;
          if (val > maxP) maxP = val;
        }
        const span = Math.max(1, maxP - minP);
        parsed.windowCenter = Number((minP + span * 0.5).toFixed(1));
        parsed.windowWidth = Number(span.toFixed(1));
        parsed.jpegDecoded = true;
      } catch (err) {
        return { ok: false, error: `Encapsulated JPEG DICOM decode failed: ${err.message}` };
      }
    }
    return parsed;
  }

  function assembleSlicesToVolume(slices) {
    if (!slices.length) return { ok: false, error: 'No valid DICOM slices found.' };
    slices.sort((a, b) => (a.instanceNumber - b.instanceNumber) || (a.sliceLocation - b.sliceLocation));
    const cols = slices[0].cols;
    const rows = slices[0].rows;
    const compatible = slices.filter((s) => s.cols === cols && s.rows === rows);
    const first = compatible[0];
    const depth = compatible.length;
    const voxels = new Float32Array(cols * rows * depth);

    for (let z = 0; z < depth; z++) {
      voxels.set(compatible[z].pixels, z * cols * rows);
    }
    return {
      ok: true,
      source: 'dicom_series',
      cols,
      rows,
      depth,
      modality: first.modality,
      patientName: first.patientName,
      patientId: first.patientId,
      patientSex: first.patientSex,
      patientAge: first.patientAge,
      studyDescription: first.studyDescription || first.seriesDescription || `${first.modality} DICOM Study`,
      photometric: first.photometric,
      invertGrayscale: first.invertGrayscale,
      magneticFieldT: first.magneticFieldT,
      kvp: first.kvp,
      isHounsfield: first.isHounsfield,
      windowCenter: first.windowCenter,
      windowWidth: first.windowWidth,
      rleCompressed: compatible.some((s) => s.rleCompressed),
      jpegCompressed: compatible.some((s) => s.jpegCompressed),
      voxels,
    };
  }

  /** Assemble a sorted 3D HU/MRI/X-Ray voxel volume from one or more DICOM Part 10 files (sync). */
  function buildVolumeFromDicomFiles(arrayBuffers) {
    const slices = [];
    for (const buf of arrayBuffers || []) {
      const s = parseDicomAdvanced(buf);
      if (s.ok) slices.push(s);
    }
    return assembleSlicesToVolume(slices);
  }

  /** Async DICOM series loader supporting Uncompressed, RLE Lossless, AND Encapsulated JPEG frames. */
  async function buildVolumeFromDicomFilesAsync(arrayBuffers) {
    const slices = [];
    for (const buf of arrayBuffers || []) {
      const s = await parseDicomAsync(buf);
      if (s.ok) slices.push(s);
    }
    return assembleSlicesToVolume(slices);
  }

  /** Generate a true 3D anatomical HU voxel volume (64x64x32) for synchronized 3-plane MPR & MIP. */
  function buildSyntheticVolume(procedureType = 'cholecystectomy') {
    const cols = 64;
    const rows = 64;
    const depth = 32;
    const voxels = new Float32Array(cols * rows * depth);
    voxels.fill(-980); // Surrounding OR air

    const isHead = procedureType === 'craniotomy';
    const isNeck = procedureType === 'cricothyroidotomy';
    const isChest = procedureType === 'cabg' || procedureType === 'thoracostomy';
    const isThigh = procedureType === 'orthopedics' || procedureType === 'vascular';

    const putEllipsoid = (cx, cy, cz, rx, ry, rz, hu) => {
      const x0 = Math.max(0, Math.floor(cx - rx));
      const x1 = Math.min(cols - 1, Math.ceil(cx + rx));
      const y0 = Math.max(0, Math.floor(cy - ry));
      const y1 = Math.min(rows - 1, Math.ceil(cy + ry));
      const z0 = Math.max(0, Math.floor(cz - rz));
      const z1 = Math.min(depth - 1, Math.ceil(cz + rz));
      for (let z = z0; z <= z1; z++) {
        const dz = (z - cz) / rz;
        for (let y = y0; y <= y1; y++) {
          const dy = (y - cy) / ry;
          for (let x = x0; x <= x1; x++) {
            const dx = (x - cx) / rx;
            if (dx * dx + dy * dy + dz * dz <= 1.0) {
              voxels[z * cols * rows + y * cols + x] = hu;
            }
          }
        }
      }
    };

    if (isHead) {
      putEllipsoid(32, 32, 16, 22, 26, 13, 820);  // Cranial vault bone
      putEllipsoid(32, 32, 16, 19, 23, 11, 36);   // Brain parenchyma
      putEllipsoid(32, 32, 16, 4.5, 8.0, 5.5, 6); // Lateral ventricles (CSF)
      putEllipsoid(16, 30, 16, 5.2, 9.5, 6.0, 74); // Biconvex Acute Epidural Hematoma (EDH)
    } else if (isNeck) {
      putEllipsoid(32, 32, 16, 18, 17, 15, 42);   // Cervical soft tissue
      putEllipsoid(32, 42, 16, 5.5, 5.0, 15, 680); // Cervical vertebral body
      putEllipsoid(32, 25, 16, 4.2, 4.2, 15, -960); // Tracheal airway lumen
      putEllipsoid(22, 32, 16, 2.5, 2.5, 15, 210); // Right carotid sheath
      putEllipsoid(42, 32, 16, 2.5, 2.5, 15, 210); // Left carotid sheath
    } else if (isChest) {
      putEllipsoid(32, 32, 16, 26, 20, 15, -65);  // Subcutaneous thoracic wall
      putEllipsoid(32, 32, 16, 23, 17, 15, 44);   // Thoracic musculature
      putEllipsoid(21, 32, 16, 9.5, 11.5, 14, -790); // Right lung
      putEllipsoid(43, 32, 16, 9.5, 11.5, 14, -790); // Left lung
      putEllipsoid(34, 28, 16, 8.0, 8.2, 9.0, 185);  // Contrast cardiac silhouette
      putEllipsoid(32, 46, 16, 5.0, 4.5, 15, 690);   // Thoracic spine
      if (procedureType === 'thoracostomy') {
        putEllipsoid(17, 36, 18, 7.5, 8.5, 10, 58);  // Right hemothorax collection
      }
    } else if (isThigh) {
      putEllipsoid(32, 32, 16, 20, 20, 15, -75);  // Thigh adipose
      putEllipsoid(32, 32, 16, 16, 16, 15, 48);   // Quadriceps / hamstring musculature
      putEllipsoid(32, 32, 16, 4.8, 4.8, 15, 880); // Cortical femoral shaft
      putEllipsoid(32, 32, 16, 2.2, 2.2, 15, -20); // Intramedullary canal
      putEllipsoid(23, 28, 16, 2.6, 2.6, 15, 240); // Superficial femoral artery (CTA contrast)
    } else {
      // Abdominal / Pelvic volume (Chole, Append, Hernia, Sleeve, Colon, Cesarean)
      putEllipsoid(32, 32, 16, 26, 21, 15, -80);  // Subcutaneous abdominal wall fat
      putEllipsoid(32, 32, 16, 23, 18, 15, 42);   // Intra-abdominal viscera
      putEllipsoid(32, 45, 16, 5.2, 4.8, 15, 720); // Lumbar spine
      putEllipsoid(30, 38, 16, 2.4, 2.4, 15, 225); // Abdominal Aorta
      putEllipsoid(22, 26, 13, 10.5, 8.5, 8.5, 58); // Liver (RUQ)
      putEllipsoid(24, 22, 15, 3.6, 3.2, 3.6, 12);  // Gallbladder lumen (bile)
      if (procedureType === 'cholecystectomy') {
        putEllipsoid(24, 22, 15, 1.8, 1.8, 1.8, 660); // Calcified gallstone
      } else if (procedureType === 'appendectomy') {
        putEllipsoid(20, 26, 22, 2.5, 2.5, 3.2, 520); // RLQ appendicolith
      } else if (procedureType === 'cesarean') {
        putEllipsoid(32, 25, 20, 12.5, 10.0, 9.5, 14); // Gravid uterus + amniotic fluid
        putEllipsoid(32, 24, 20, 5.5, 5.0, 5.0, 420);  // Fetal cranial vertex
      }
    }

    return {
      ok: true,
      source: 'synthetic_3d_volume',
      procedureType,
      cols,
      rows,
      depth,
      modality: isHead ? 'HEAD CT' : isChest ? 'CHEST CT' : isThigh ? 'EXTREMITY CTA' : 'ABD/PELVIS CT',
      patientName: `VOL-${procedureType.toUpperCase().slice(0, 6)}`,
      windowCenter: 40,
      windowWidth: 400,
      voxels,
    };
  }

  /** Sample exact Hounsfield Unit & anatomical tissue label at normalized (u, v) on any MPR plane. */
  function sampleVolumeHU(volume, plane = 'axial', sliceFrac = 0.5, u = 0.5, v = 0.5) {
    if (!volume?.ok) return { hu: 0, tissueLabel: 'No Volume' };
    const { cols, rows, depth, voxels } = volume;
    const clamp = (val, max) => Math.max(0, Math.min(max - 1, Math.floor(val)));
    let x = 0;
    let y = 0;
    let z = 0;

    if (plane === 'coronal') {
      x = clamp(u * cols, cols);
      y = clamp(sliceFrac * rows, rows);
      z = clamp(v * depth, depth);
    } else if (plane === 'sagittal') {
      x = clamp(sliceFrac * cols, cols);
      y = clamp(u * rows, rows);
      z = clamp(v * depth, depth);
    } else {
      x = clamp(u * cols, cols);
      y = clamp(v * rows, rows);
      z = clamp(sliceFrac * depth, depth);
    }

    const hu = Math.round(voxels[z * cols * rows + y * cols + x]);
    const isHu = volume.isHounsfield !== false;
    return {
      hu,
      voxel: [x, y, z],
      isHounsfield: isHu,
      tissueLabel: isHu ? classifyHU(hu) : `${volume.modality || 'MR'} Signal Intensity`,
    };
  }

  /** Render true 3D volumetric Axial, Coronal, Sagittal, or MIP slice onto a 2D canvas. */
  function renderVolumeMpr(canvas, volume, opts = {}) {
    if (!canvas || !volume?.ok) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const plane = opts.plane || 'axial'; // 'axial' | 'coronal' | 'sagittal' | 'mip'
    const sliceFrac = Math.max(0, Math.min(1, opts.sliceFrac ?? 0.5));
    const winKey = opts.windowPreset || 'soft';
    const win = HU_WINDOWS[winKey] || HU_WINDOWS.soft;
    const useNativeWindow =
      volume.isHounsfield === false ||
      (winKey === 'soft' && (volume.source === 'dicom_series' || volume.source === 'nifti_volume'));
    const ww = Math.max(1, useNativeWindow ? (volume.windowWidth || 400) : win.width);
    const wl = useNativeWindow ? (volume.windowCenter ?? 40) : win.level;
    const lo = wl - ww * 0.5;
    const invert = Boolean(opts.invert) !== Boolean(volume.invertGrayscale);

    const { cols, rows, depth, voxels } = volume;
    const img = ctx.createImageData(w, h);
    const data = img.data;
    const zIdx = Math.min(depth - 1, Math.floor(sliceFrac * depth));
    const yIdx = Math.min(rows - 1, Math.floor(sliceFrac * rows));
    const xIdx = Math.min(cols - 1, Math.floor(sliceFrac * cols));

    for (let py = 0; py < h; py++) {
      const fv = py / h;
      for (let px = 0; px < w; px++) {
        const fu = px / w;
        let hu = -1000;

        if (plane === 'mip') {
          const sx = Math.min(cols - 1, Math.floor(fu * cols));
          const sy = Math.min(rows - 1, Math.floor(fv * rows));
          let maxHu = -Infinity;
          for (let kz = 0; kz < depth; kz++) {
            const val = voxels[kz * cols * rows + sy * cols + sx];
            if (val > maxHu) maxHu = val;
          }
          hu = maxHu;
        } else if (plane === 'coronal') {
          const sx = Math.min(cols - 1, Math.floor(fu * cols));
          const sz = Math.min(depth - 1, Math.floor(fv * depth));
          hu = voxels[sz * cols * rows + yIdx * cols + sx];
        } else if (plane === 'sagittal') {
          const sy = Math.min(rows - 1, Math.floor(fu * rows));
          const sz = Math.min(depth - 1, Math.floor(fv * depth));
          hu = voxels[sz * cols * rows + sy * cols + xIdx];
        } else {
          const sx = Math.min(cols - 1, Math.floor(fu * cols));
          const sy = Math.min(rows - 1, Math.floor(fv * rows));
          hu = voxels[zIdx * cols * rows + sy * cols + sx];
        }

        let norm = Math.max(0, Math.min(1, (hu - lo) / ww));
        if (invert) norm = 1 - norm;
        const g = Math.round(norm * 255);
        const k = 4 * (py * w + px);
        data[k] = g;
        data[k + 1] = g;
        data[k + 2] = g;
        data[k + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    // Synchronized 3-plane MPR crosshair + HU/Intensity probe overlay
    const cx = (opts.cursorU ?? 0.5) * w;
    const cy = (opts.cursorV ?? 0.5) * h;
    ctx.save();
    ctx.strokeStyle = 'rgba(77, 232, 207, 0.55)';
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, cy); ctx.lineTo(w, cy);
    ctx.moveTo(cx, 0); ctx.lineTo(cx, h);
    ctx.stroke();
    ctx.setLineDash([]);

    if (opts.showLabels !== false) {
      ctx.fillStyle = '#65f2d6';
      ctx.font = '700 10px ui-monospace, monospace';
      const srcTag =
        volume.source === 'dicom_series'
          ? `DICOM ${volume.modality} (${depth} sl${volume.rleCompressed ? ' · RLE' : ''})`
          : volume.source === 'nifti_volume'
            ? `NIFTI-1 ${volume.modality} (${depth} sl)`
            : '3D VOLUMETRIC MPR';
      ctx.fillText(`${srcTag} · ${plane.toUpperCase()}`, 8, 14);
      ctx.fillStyle = '#ffcf70';
      if (opts.probe) {
        const unitTag = volume.isHounsfield === false ? 'SIG' : 'HU';
        const sign = unitTag === 'HU' && opts.probe.hu >= 0 ? '+' : '';
        ctx.fillText(`${unitTag}: ${sign}${opts.probe.hu} (${opts.probe.tissueLabel})`, 8, h - 20);
      }
      ctx.fillStyle = '#9bb6c9';
      ctx.fillText(`${volume.modality} · W${Math.round(ww)}/L${Math.round(wl)} · ${cols}×${rows}×${depth}`, 8, h - 7);
    }
    ctx.restore();
  }

  const api = {
    HU_WINDOWS,
    classifyHU,
    decodeDicomRle,
    extractEncapsulatedJpegBytes,
    parseDicomAdvanced,
    parseDicomAsync,
    buildVolumeFromDicomFiles,
    buildVolumeFromDicomFilesAsync,
    buildSyntheticVolume,
    sampleVolumeHU,
    renderVolumeMpr,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.OmegaDicomVolume = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
