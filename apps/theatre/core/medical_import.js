// Omega Virtual OT 9.1 — Universal Real Medical Data Importer
// Zero-dependency client-side parsers for:
//   1. NIfTI-1 3D MRI & CT Volumes (.nii / .nii.gz)
//   2. Real ECG / EKG Waveforms (CSV, TSV, JSON, HL7 aECG XML) + QRS R-Peak HR/HRV Analyzer + 25mm/s Paper Strip Renderer
//   3. Real Lab Reports, Radiology Notes, HL7 FHIR R4 JSON, HL7 v2 (.hl7) & PDF Medical Reports
//   4. Radiographs / X-Ray / Ultrasound / MRI / CT Images (PNG, JPEG, WebP) w/ Brightness/Contrast/Invert
// Privacy-first: all parsing runs 100% locally in memory; no patient data is transmitted to any external server.
(function (root) {
  'use strict';

  const LAB_RANGES = {
    wbc: { label: 'WBC', unit: 'K/µL', low: 4.0, high: 11.0, critHigh: 20.0 },
    hb: { label: 'Hemoglobin', unit: 'g/dL', low: 12.0, high: 17.5, critLow: 7.0 },
    plt: { label: 'Platelets', unit: 'K/µL', low: 150, high: 450, critLow: 50 },
    inr: { label: 'INR', unit: '', low: 0.8, high: 1.2, critHigh: 3.5 },
    creatinine: { label: 'Creatinine', unit: 'mg/dL', low: 0.6, high: 1.3, critHigh: 4.0 },
    potassium: { label: 'Potassium (K⁺)', unit: 'mEq/L', low: 3.5, high: 5.1, critLow: 2.8, critHigh: 6.0 },
    sodium: { label: 'Sodium (Na⁺)', unit: 'mEq/L', low: 135, high: 145, critLow: 120, critHigh: 158 },
    tBili: { label: 'Total Bilirubin', unit: 'mg/dL', low: 0.1, high: 1.2, critHigh: 5.0 },
    alp: { label: 'ALP', unit: 'U/L', low: 44, high: 147, critHigh: 400 },
    ast: { label: 'AST', unit: 'U/L', low: 10, high: 40, critHigh: 300 },
    alt: { label: 'ALT', unit: 'U/L', low: 7, high: 56, critHigh: 300 },
    lactate: { label: 'Lactate', unit: 'mmol/L', low: 0.5, high: 2.0, critHigh: 4.0 },
    troponin: { label: 'Troponin I', unit: 'ng/mL', low: 0.0, high: 0.04, critHigh: 0.4 },
    glucose: { label: 'Glucose', unit: 'mg/dL', low: 70, high: 140, critLow: 50, critHigh: 350 },
  };

  function flagLabValue(key, val) {
    const num = Number(val);
    const ref = LAB_RANGES[key];
    if (!ref || !Number.isFinite(num)) return 'NORMAL';
    if ((ref.critLow !== undefined && num <= ref.critLow) || (ref.critHigh !== undefined && num >= ref.critHigh)) {
      return 'CRITICAL';
    }
    if (num < ref.low) return 'LOW';
    if (num > ref.high) return 'HIGH';
    return 'NORMAL';
  }

  /** Detect gzip magic header (0x1f 0x8b) and decompress using browser DecompressionStream or Node zlib. */
  async function decompressIfGzip(arrayBuffer) {
    const u8 = new Uint8Array(arrayBuffer);
    if (u8.length >= 2 && u8[0] === 0x1f && u8[1] === 0x8b) {
      if (typeof DecompressionStream === 'function') {
        const ds = new DecompressionStream('gzip');
        const stream = new Blob([u8]).stream().pipeThrough(ds);
        return await new Response(stream).arrayBuffer();
      }
      if (typeof require === 'function') {
        const zlib = require('node:zlib');
        const out = zlib.gunzipSync(Buffer.from(u8));
        return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
      }
      throw new Error('Gzip decompression unavailable in this runtime.');
    }
    return arrayBuffer;
  }

  /** Parse real NIfTI-1 (.nii / decompressed .nii.gz) 3D MRI or CT volume into Omega 3D MPR volume format. */
  function parseNiftiVolume(arrayBuffer, filename = 'volume.nii') {
    if (!arrayBuffer || arrayBuffer.byteLength < 352) {
      return { ok: false, error: 'File too small to be a valid NIfTI-1 (.nii) volume.' };
    }
    const dv = new DataView(arrayBuffer);
    const leSize = dv.getInt32(0, true);
    const beSize = dv.getInt32(0, false);
    let littleEndian = true;
    if (leSize === 348) littleEndian = true;
    else if (beSize === 348) littleEndian = false;
    else {
      return { ok: false, error: 'Invalid NIfTI-1 header (sizeof_hdr != 348).' };
    }

    const ndim = dv.getInt16(40, littleEndian);
    const cols = dv.getInt16(42, littleEndian);
    const rows = dv.getInt16(44, littleEndian);
    const depth = Math.max(1, dv.getInt16(46, littleEndian));
    const datatype = dv.getInt16(70, littleEndian);
    const voxOffsetRaw = dv.getFloat32(108, littleEndian);
    const voxOffset = Number.isFinite(voxOffsetRaw) && voxOffsetRaw >= 348 ? Math.floor(voxOffsetRaw) : 352;
    let sclSlope = dv.getFloat32(112, littleEndian);
    let sclInter = dv.getFloat32(116, littleEndian);
    if (!Number.isFinite(sclSlope) || sclSlope === 0) sclSlope = 1;
    if (!Number.isFinite(sclInter)) sclInter = 0;

    const pixX = dv.getFloat32(80, littleEndian) || 1;
    const pixY = dv.getFloat32(84, littleEndian) || 1;
    const pixZ = dv.getFloat32(88, littleEndian) || 1;

    const bytes = new Uint8Array(arrayBuffer);
    let descrip = '';
    for (let i = 148; i < 228 && i < bytes.length; i++) {
      if (bytes[i] === 0) break;
      if (bytes[i] >= 32 && bytes[i] < 127) descrip += String.fromCharCode(bytes[i]);
    }
    descrip = descrip.trim();

    if (ndim < 2 || cols <= 0 || rows <= 0 || cols * rows * depth > 64 * 1024 * 1024) {
      return { ok: false, error: `Unsupported NIfTI dimensions: ${cols}x${rows}x${depth}.` };
    }

    const total = cols * rows * depth;
    const voxels = new Float32Array(total);
    const bppMap = { 2: 1, 4: 2, 8: 4, 16: 4, 64: 8, 256: 1, 512: 2, 768: 4 };
    const bpp = bppMap[datatype];
    if (!bpp) {
      return { ok: false, error: `Unsupported NIfTI datatype code: ${datatype}.` };
    }
    if (voxOffset + total * bpp > arrayBuffer.byteLength) {
      return { ok: false, error: 'Truncated NIfTI voxel payload.' };
    }

    let minVal = Infinity;
    let maxVal = -Infinity;
    for (let i = 0; i < total; i++) {
      const off = voxOffset + i * bpp;
      let raw = 0;
      switch (datatype) {
        case 2: raw = dv.getUint8(off); break;
        case 256: raw = dv.getInt8(off); break;
        case 4: raw = dv.getInt16(off, littleEndian); break;
        case 512: raw = dv.getUint16(off, littleEndian); break;
        case 8: raw = dv.getInt32(off, littleEndian); break;
        case 768: raw = dv.getUint32(off, littleEndian); break;
        case 16: raw = dv.getFloat32(off, littleEndian); break;
        case 64: raw = dv.getFloat64(off, littleEndian); break;
      }
      const val = Number.isFinite(raw) ? raw * sclSlope + sclInter : 0;
      voxels[i] = val;
      if (val < minVal) minVal = val;
      if (val > maxVal) maxVal = val;
    }

    // Heuristic modality detection: CT typically spans negative HU (<-200), MRI intensities are >= 0
    const isCtLike = minVal <= -200 || /\bct\b/i.test(`${filename} ${descrip}`);
    const modality = isCtLike ? 'CT' : 'MR';
    const span = Math.max(1, maxVal - minVal);
    const windowCenter = isCtLike ? 40 : Number((minVal + span * 0.45).toFixed(1));
    const windowWidth = isCtLike ? 400 : Number(Math.max(1, span * 0.85).toFixed(1));

    return {
      ok: true,
      source: 'nifti_volume',
      modality,
      filename,
      patientName: filename.replace(/\.nii(\.gz)?$/i, '').slice(0, 40) || 'NIFTI-STUDY',
      studyDescription: descrip || `${modality} 3D NIfTI-1 Volume`,
      cols,
      rows,
      depth,
      voxelSpacingMm: [Number(pixX.toFixed(2)), Number(pixY.toFixed(2)), Number(pixZ.toFixed(2))],
      minVal: Number(minVal.toFixed(1)),
      maxVal: Number(maxVal.toFixed(1)),
      windowCenter,
      windowWidth,
      isHounsfield: isCtLike,
      voxels,
    };
  }

  /** Parse real ECG / EKG data from CSV, TSV, JSON, or HL7 aECG XML and compute QRS HR/HRV metrics. */
  function parseEcgData(text, filename = 'ecg.csv') {
    const clean = String(text || '').trim();
    if (!clean) return { ok: false, error: 'Empty ECG file.' };

    let sampleRateHz = 250;
    const leads = {};
    let metaNotes = [];

    // 1. HL7 aECG XML (<digits>...</digits> + <increment value="0.002"/>)
    if (clean.startsWith('<')) {
      const incMatch = clean.match(/increment[^>]*value=["']([0-9.eE+-]+)["']/i);
      if (incMatch) {
        const inc = parseFloat(incMatch[1]);
        if (inc > 0 && inc < 1) sampleRateHz = Math.round(1 / inc);
      }
      const seqRegex = /<component[^>]*>[\s\S]*?<\/component>/gi;
      const blocks = clean.match(seqRegex) || [clean];
      let leadIdx = 1;
      for (const blk of blocks) {
        const dig = blk.match(/<digits[^>]*>([\s\S]*?)<\/digits>/i);
        if (!dig) continue;
        const vals = dig[1].trim().split(/\s+/).map(Number).filter(Number.isFinite);
        if (vals.length < 20) continue;
        const codeM = blk.match(/MDC_ECG_LEAD_([A-Z0-9]+)/i);
        const leadName = codeM ? `Lead ${codeM[1]}` : `Lead ${leadIdx++}`;
        const scaleM = blk.match(/scale[^>]*value=["']([0-9.eE+-]+)["']/i);
        const scale = scaleM ? parseFloat(scaleM[1]) : 0.001;
        leads[leadName] = vals.map((v) => v * scale);
      }
      if (!Object.keys(leads).length) {
        const rawDig = clean.match(/<digits[^>]*>([\s\S]*?)<\/digits>/i);
        if (rawDig) {
          const vals = rawDig[1].trim().split(/\s+/).map(Number).filter(Number.isFinite);
          if (vals.length >= 20) leads['Lead II'] = vals;
        }
      }
      metaNotes.push('HL7 aECG XML');
    } else if (clean.startsWith('{') || clean.startsWith('[')) {
      // 2. JSON ECG waveform export
      try {
        const obj = JSON.parse(clean);
        if (Array.isArray(obj)) {
          leads['Lead II'] = obj.map(Number).filter(Number.isFinite);
        } else if (obj && typeof obj === 'object') {
          if (Number(obj.sampleRateHz || obj.sampleRate || obj.fs) > 20) {
            sampleRateHz = Number(obj.sampleRateHz || obj.sampleRate || obj.fs);
          }
          if (obj.leads && typeof obj.leads === 'object') {
            for (const [k, arr] of Object.entries(obj.leads)) {
              if (Array.isArray(arr) && arr.length >= 20) {
                leads[k] = arr.map(Number).filter(Number.isFinite);
              }
            }
          } else if (Array.isArray(obj.samples)) {
            leads[obj.lead || 'Lead II'] = obj.samples.map(Number).filter(Number.isFinite);
          } else if (Array.isArray(obj.waveform)) {
            leads[obj.lead || 'Lead II'] = obj.waveform.map(Number).filter(Number.isFinite);
          }
        }
        metaNotes.push('JSON ECG');
      } catch (err) {
        return { ok: false, error: `Invalid JSON ECG: ${err.message}` };
      }
    } else {
      // 3. CSV / TSV / Apple Watch / KardiaMobile / PhysioNet / MUSE text export
      const lines = clean.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const srHeader = clean.match(/sample\s*rate[^0-9]*([0-9]+(?:\.[0-9]+)?)\s*hz/i);
      if (srHeader) {
        const sr = parseFloat(srHeader[1]);
        if (sr >= 50 && sr <= 2000) sampleRateHz = Math.round(sr);
      }

      let headers = null;
      const cols = [];
      let timeCol = -1;
      for (const line of lines) {
        if (line.startsWith('#')) continue;
        const parts = line.split(/[,\t;]+/).map((p) => p.trim());
        const nums = parts.map((p) => (p === '' ? NaN : Number(p)));
        const numericCount = nums.filter(Number.isFinite).length;

        if (numericCount === 0) {
          // Potential metadata or column header row
          if (parts.length >= 1 && /lead|ecg|ekg|mv|uv|time|sec|ms|ii|v1|avf/i.test(line)) {
            headers = parts;
            timeCol = parts.findIndex((h) => /^t(ime)?$|^sec|^ms|^sample/i.test(h));
          }
          continue;
        }
        if (numericCount < parts.length * 0.5) continue;
        for (let c = 0; c < nums.length; c++) {
          if (!cols[c]) cols[c] = [];
          if (Number.isFinite(nums[c])) cols[c].push(nums[c]);
        }
      }

      // Infer sampling rate from monotonic time column if present
      if (cols.length >= 2) {
        if (timeCol < 0) {
          // Auto-detect monotonic ascending column 0 as time
          const c0 = cols[0];
          if (c0.length >= 20 && c0[c0.length - 1] > c0[0] && c0[1] > c0[0] && c0[2] > c0[1]) {
            timeCol = 0;
          }
        }
        if (timeCol >= 0 && cols[timeCol] && cols[timeCol].length >= 20) {
          const dt = (cols[timeCol][cols[timeCol].length - 1] - cols[timeCol][0]) / (cols[timeCol].length - 1);
          if (dt > 0.0004 && dt < 0.05) sampleRateHz = Math.round(1 / dt); // seconds
          else if (dt >= 0.4 && dt <= 50) sampleRateHz = Math.round(1000 / dt); // milliseconds
        }
      }

      let idxLead = 1;
      for (let c = 0; c < cols.length; c++) {
        if (c === timeCol) continue;
        if (!cols[c] || cols[c].length < 20) continue;
        const name = (headers && headers[c]) ? headers[c] : (cols.length <= 2 ? 'Lead I / II' : `Lead ${idxLead++}`);
        leads[name] = cols[c];
      }
      metaNotes.push('CSV/TXT ECG');
    }

    const leadNames = Object.keys(leads);
    if (!leadNames.length) {
      return { ok: false, error: 'Could not extract numeric ECG voltage samples (need >= 20 samples).' };
    }

    // Normalize microvolts / ADC counts to millivolts (mV) and remove DC baseline wander
    const primaryName = leadNames.find((n) => /\bii\b/i.test(n)) || leadNames[0];
    for (const k of leadNames) {
      const arr = leads[k];
      let mean = 0;
      for (let i = 0; i < arr.length; i++) mean += arr[i];
      mean /= arr.length;
      let maxAbs = 0;
      for (let i = 0; i < arr.length; i++) {
        arr[i] -= mean;
        if (Math.abs(arr[i]) > maxAbs) maxAbs = Math.abs(arr[i]);
      }
      // If values look like µV (> 15) convert to mV
      if (maxAbs > 15) {
        const scale = maxAbs > 200 ? 0.001 : 0.01;
        for (let i = 0; i < arr.length; i++) arr[i] *= scale;
      }
    }

    const sig = leads[primaryName];
    const durationS = Number((sig.length / sampleRateHz).toFixed(2));

    // Adaptive R-Peak QRS detector (refractory >= 260 ms)
    let peakVal = 0;
    for (let i = 0; i < sig.length; i++) {
      if (sig[i] > peakVal) peakVal = sig[i];
    }
    const thresh = Math.max(0.15, peakVal * 0.52);
    const minRefractory = Math.max(5, Math.round(sampleRateHz * 0.26));
    const rPeaks = [];
    for (let i = 2; i < sig.length - 2; i++) {
      if (
        sig[i] >= thresh &&
        sig[i] >= sig[i - 1] &&
        sig[i] >= sig[i + 1] &&
        sig[i] >= sig[i - 2] &&
        sig[i] >= sig[i + 2]
      ) {
        if (!rPeaks.length || i - rPeaks[rPeaks.length - 1] >= minRefractory) {
          rPeaks.push(i);
        } else if (sig[i] > sig[rPeaks[rPeaks.length - 1]]) {
          rPeaks[rPeaks.length - 1] = i;
        }
      }
    }

    const rrMs = [];
    for (let i = 1; i < rPeaks.length; i++) {
      rrMs.push(((rPeaks[i] - rPeaks[i - 1]) / sampleRateHz) * 1000);
    }
    let hrBpm = 72;
    let meanRrMs = 833;
    let rmssdMs = 0;
    let cvPct = 0;
    if (rrMs.length >= 1) {
      meanRrMs = rrMs.reduce((a, b) => a + b, 0) / rrMs.length;
      hrBpm = Math.max(25, Math.min(240, Math.round(60000 / meanRrMs)));
      if (rrMs.length >= 2) {
        let diffSq = 0;
        let varSum = 0;
        for (let i = 0; i < rrMs.length; i++) {
          varSum += Math.pow(rrMs[i] - meanRrMs, 2);
          if (i > 0) diffSq += Math.pow(rrMs[i] - rrMs[i - 1], 2);
        }
        rmssdMs = Number(Math.sqrt(diffSq / (rrMs.length - 1)).toFixed(1));
        cvPct = Number(((Math.sqrt(varSum / rrMs.length) / meanRrMs) * 100).toFixed(1));
      }
    }

    let rhythm = 'Regular Sinus Rhythm';
    if (cvPct >= 14) rhythm = 'Irregularly Irregular Rhythm (Suspect AFib / Ectopy)';
    else if (hrBpm > 100) rhythm = 'Sinus / Narrow-Complex Tachycardia';
    else if (hrBpm < 55) rhythm = 'Sinus Bradycardia';

    return {
      ok: true,
      kind: 'ecg',
      filename,
      format: metaNotes[0] || 'ECG',
      sampleRateHz,
      durationS,
      leadNames,
      primaryLead: primaryName,
      leads,
      rPeakCount: rPeaks.length,
      rPeaks,
      hrBpm,
      meanRrMs: Math.round(meanRrMs),
      rmssdMs,
      rrCvPct: cvPct,
      rhythm,
    };
  }

  /** Render an authentic 25 mm/s pink-grid medical ECG rhythm strip with R-peak markers. */
  function renderEcgPaperCanvas(canvas, ecg, opts = {}) {
    if (!canvas || !ecg?.ok) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const leadName = opts.lead && ecg.leads[opts.lead] ? opts.lead : ecg.primaryLead;
    const samples = ecg.leads[leadName] || [];

    // Warm pink ECG thermal paper background + 1mm / 5mm calibrated grid
    ctx.fillStyle = '#fff5f6';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(226, 128, 140, 0.25)';
    ctx.lineWidth = 0.7;
    for (let x = 0; x < w; x += 8) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 0; y < h; y += 8) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }

    ctx.strokeStyle = 'rgba(214, 82, 98, 0.45)';
    ctx.lineWidth = 1.1;
    for (let x = 0; x < w; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 0; y < h; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }

    if (!samples.length) return;
    // Display up to 6 seconds of strip starting at offsetSec
    const windowSamples = Math.min(samples.length, Math.max(80, Math.round(ecg.sampleRateHz * (opts.windowS || 5))));
    const startIdx = Math.max(0, Math.min(samples.length - windowSamples, Math.round((opts.offsetS || 0) * ecg.sampleRateHz)));
    let peak = 0.5;
    for (let i = startIdx; i < startIdx + windowSamples; i++) {
      if (Math.abs(samples[i]) > peak) peak = Math.abs(samples[i]);
    }
    const midY = h * 0.54;
    const gainY = (h * 0.34) / peak;

    // 1 mV calibration pulse on left margin
    ctx.strokeStyle = '#111820';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(8, midY);
    ctx.lineTo(14, midY);
    ctx.lineTo(14, midY - Math.min(h * 0.28, gainY));
    ctx.lineTo(24, midY - Math.min(h * 0.28, gainY));
    ctx.lineTo(24, midY);
    ctx.lineTo(30, midY);
    ctx.stroke();

    // Main ECG ink trace
    ctx.beginPath();
    const plotX0 = 34;
    const plotW = w - plotX0 - 8;
    for (let k = 0; k < windowSamples; k++) {
      const px = plotX0 + (k / Math.max(1, windowSamples - 1)) * plotW;
      const py = midY - samples[startIdx + k] * gainY;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // R-peak cyan markers
    ctx.fillStyle = '#0d7a6f';
    for (const rp of ecg.rPeaks || []) {
      if (rp < startIdx || rp >= startIdx + windowSamples) continue;
      const px = plotX0 + ((rp - startIdx) / Math.max(1, windowSamples - 1)) * plotW;
      const py = midY - samples[rp] * gainY;
      ctx.beginPath();
      ctx.arc(px, Math.max(12, py - 4), 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Clinical header stamp
    ctx.fillStyle = '#20141c';
    ctx.font = '700 10.5px ui-monospace, monospace';
    ctx.fillText(
      `${leadName} · ${ecg.hrBpm} BPM · RR ${ecg.meanRrMs}ms · RMSSD ${ecg.rmssdMs}ms · ${ecg.sampleRateHz}Hz · ${ecg.rhythm}`,
      8,
      14
    );
  }

  /** Decompress a PDF FlateDecode (zlib / raw deflate) byte stream in Browser or Node.js. */
  async function inflatePdfStream(uint8) {
    if (!uint8 || uint8.length < 2) return null;
    if (typeof DecompressionStream !== 'undefined') {
      for (const fmt of ['deflate', 'deflate-raw']) {
        try {
          const ds = new DecompressionStream(fmt);
          const stream = new Blob([uint8]).stream().pipeThrough(ds);
          const ab = await new Response(stream).arrayBuffer();
          if (ab && ab.byteLength > 0) return new Uint8Array(ab);
        } catch {
          // Try next deflate format
        }
      }
    }
    if (typeof require === 'function') {
      try {
        const zlib = require('zlib');
        try {
          const out = zlib.inflateSync(Buffer.from(uint8.buffer, uint8.byteOffset, uint8.byteLength));
          return new Uint8Array(out.buffer, out.byteOffset, out.byteLength);
        } catch {
          const out = zlib.inflateRawSync(Buffer.from(uint8.buffer, uint8.byteOffset, uint8.byteLength));
          return new Uint8Array(out.buffer, out.byteOffset, out.byteLength);
        }
      } catch {
        return null;
      }
    }
    return null;
  }

  function extractPdfTextTokens(raw) {
    const chunks = [];
    const unescapePdf = (s) =>
      s
        .replace(/\\n/g, ' ')
        .replace(/\\r/g, ' ')
        .replace(/\\t/g, ' ')
        .replace(/\\([()\\])/g, '$1')
        .trim();

    const btRe = /BT([\s\S]{1,12000}?)ET/g;
    let m;
    while ((m = btRe.exec(raw)) !== null) {
      const inner = m[1];
      const strRe = /\(([^()\\]*(?:\\.[^()\\]*)*)\)/g;
      let sm;
      while ((sm = strRe.exec(inner)) !== null) {
        const cleaned = unescapePdf(sm[1]);
        if (cleaned.length >= 1) chunks.push(cleaned);
      }
    }
    return chunks.join('\n').replace(/[ \t]+/g, ' ').trim();
  }

  function bytesToAsciiPrintable(bytes, maxLen = 450_000) {
    const len = Math.min(bytes.length, maxLen);
    let raw = '';
    for (let i = 0; i < len; i++) {
      const c = bytes[i];
      raw += (c >= 32 && c <= 126) || c === 10 || c === 13 ? String.fromCharCode(c) : ' ';
    }
    return raw;
  }

  /** Extract readable text from an uncompressed PDF stream (sync fallback). */
  function extractPdfPlainText(arrayBuffer) {
    const bytes = arrayBuffer instanceof Uint8Array ? arrayBuffer : new Uint8Array(arrayBuffer);
    return extractPdfTextTokens(bytesToAsciiPrintable(bytes));
  }

  /**
   * Async PDF text extractor supporting BOTH uncompressed streams and FlateDecode-compressed
   * hospital EHR / radiology / lab PDF streams (via browser DecompressionStream or Node zlib).
   */
  async function extractPdfPlainTextAsync(arrayBuffer) {
    const bytes = arrayBuffer instanceof Uint8Array ? arrayBuffer : new Uint8Array(arrayBuffer);
    const extracted = [];

    // 1. Direct uncompressed BT...ET text
    const direct = extractPdfTextTokens(bytesToAsciiPrintable(bytes));
    if (direct) extracted.push(direct);

    // 2. Scan PDF stream ... endstream blocks for FlateDecode compressed content streams
    const binStr = Array.from(bytes.subarray(0, Math.min(bytes.length, 2_500_000)), (b) => String.fromCharCode(b)).join('');
    let cursor = 0;
    let streamCount = 0;
    while (cursor < binStr.length && streamCount < 64) {
      const sIdx = binStr.indexOf('stream', cursor);
      if (sIdx < 0) break;
      const eIdx = binStr.indexOf('endstream', sIdx + 6);
      if (eIdx < 0) break;
      streamCount++;

      // Skip CRLF or LF after 'stream'
      let dataStart = sIdx + 6;
      if (bytes[dataStart] === 13 && bytes[dataStart + 1] === 10) dataStart += 2;
      else if (bytes[dataStart] === 10 || bytes[dataStart] === 13) dataStart += 1;

      // Trim trailing newline before 'endstream'
      let dataEnd = eIdx;
      while (dataEnd > dataStart && (bytes[dataEnd - 1] === 10 || bytes[dataEnd - 1] === 13)) dataEnd--;

      const headerWindow = binStr.slice(Math.max(0, sIdx - 320), sIdx);
      const isFlate = /\/FlateDecode/i.test(headerWindow) || (dataEnd - dataStart >= 2 && bytes[dataStart] === 0x78);

      if (isFlate && dataEnd > dataStart && dataEnd - dataStart <= 1_500_000) {
        const inflated = await inflatePdfStream(bytes.subarray(dataStart, dataEnd));
        if (inflated && inflated.length > 0) {
          const textFromStream = extractPdfTextTokens(bytesToAsciiPrintable(inflated, 600_000));
          if (textFromStream) extracted.push(textFromStream);
        }
      }
      cursor = eIdx + 9;
    }

    return extracted.join('\n').replace(/\n+/g, '\n').trim();
  }

  /** Async wrapper around parseClinicalReport that also decompresses FlateDecode hospital PDFs. */
  async function parseClinicalReportAsync(content, filename = 'report.txt', opts = {}) {
    const lower = String(filename || '').toLowerCase();
    const isBinaryPdf = content instanceof ArrayBuffer || content instanceof Uint8Array;
    if (isBinaryPdf || lower.endsWith('.pdf')) {
      const pdfText = isBinaryPdf ? await extractPdfPlainTextAsync(content) : String(content || '');
      const parsed = parseClinicalReport(pdfText, filename, { ...opts, forcePdf: true });
      parsed.kind = 'pdf_report';
      parsed.isPdf = true;
      parsed.reportFormat = pdfText ? 'PDF Medical Report (FlateDecode Text)' : 'PDF Medical Report';
      return parsed;
    }
    return parseClinicalReport(content, filename, opts);
  }

  /** Parse real clinical reports: HL7 FHIR R4 JSON, HL7 v2 (.hl7), Lab CSV/TSV, Free-Text Notes, or PDF text. */
  function parseClinicalReport(content, filename = 'report.txt', opts = {}) {
    const lower = filename.toLowerCase();
    const isBinaryPdf = content instanceof ArrayBuffer || content instanceof Uint8Array;
    const text = isBinaryPdf ? extractPdfPlainText(content) : String(content || '');

    const patient = {
      id: '',
      name: '',
      ageSex: '',
      allergies: '',
    };
    const vitals = {};
    const labs = [];
    const labMap = {};
    let reportFormat = lower.endsWith('.pdf') || opts.forcePdf ? 'PDF Medical Report' : 'Clinical Text Report';
    let impression = '';

    const pushLab = (key, name, value, unit = '', refRange = '', explicitFlag = '') => {
      const num = parseFloat(String(value).replace(/,/g, ''));
      const flag = explicitFlag || (key && Number.isFinite(num) ? flagLabValue(key, num) : 'NORMAL');
      const item = {
        key: key || name.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
        name: name || (LAB_RANGES[key]?.label || key),
        value: String(value).trim(),
        unit: unit || (LAB_RANGES[key]?.unit || ''),
        refRange: refRange || (LAB_RANGES[key] ? `${LAB_RANGES[key].low}–${LAB_RANGES[key].high}` : ''),
        flag,
      };
      labs.push(item);
      if (key) labMap[key] = `${item.value}${item.unit ? ' ' + item.unit : ''}`;
    };

    const matchLabKey = (label) => {
      const s = String(label || '').toLowerCase();
      if (/\bwbc\b|white\s*blood|leukocyt/i.test(s)) return 'wbc';
      if (/\bhgb\b|\bhb\b|hemoglobin|haemoglobin/i.test(s)) return 'hb';
      if (/\bplt\b|platelet/i.test(s)) return 'plt';
      if (/\binr\b/i.test(s)) return 'inr';
      if (/creatinin|\bcr\b/i.test(s)) return 'creatinine';
      if (/potassium|\bk\+\b|\bserum\s+k\b/i.test(s)) return 'potassium';
      if (/sodium|\bna\+?\b/i.test(s)) return 'sodium';
      if (/total\s*bili|\bt\.?\s*bili\b|bilirubin/i.test(s)) return 'tBili';
      if (/\balp\b|alkaline\s*phos/i.test(s)) return 'alp';
      if (/\bast\b|sgot/i.test(s)) return 'ast';
      if (/\balt\b|sgpt/i.test(s)) return 'alt';
      if (/lactate/i.test(s)) return 'lactate';
      if (/troponin/i.test(s)) return 'troponin';
      if (/glucose|blood\s*sugar/i.test(s)) return 'glucose';
      return null;
    };

    const trimmed = text.trim();

    // 1. HL7 FHIR R4 JSON (Bundle / Patient / Observation / DiagnosticReport)
    if (trimmed.startsWith('{') && (lower.endsWith('.json') || trimmed.includes('"resourceType"'))) {
      try {
        const doc = JSON.parse(trimmed);
        reportFormat = 'HL7 FHIR R4 JSON';
        const resources = doc.resourceType === 'Bundle' && Array.isArray(doc.entry)
          ? doc.entry.map((e) => e.resource).filter(Boolean)
          : [doc];

        for (const r of resources) {
          if (r.resourceType === 'Patient') {
            patient.id = r.id || r.identifier?.[0]?.value || patient.id;
            const nm = r.name?.[0];
            if (nm) {
              patient.name = nm.text || [...(nm.given || []), nm.family].filter(Boolean).join(' ');
            }
            const sex = r.gender ? r.gender[0].toUpperCase() : '';
            let age = '';
            if (r.birthDate) {
              const yr = parseInt(String(r.birthDate).slice(0, 4), 10);
              if (yr > 1900 && yr <= 2026) age = String(2026 - yr);
            }
            patient.ageSex = `${age}${sex}` || patient.ageSex;
          } else if (r.resourceType === 'Observation') {
            const label = r.code?.text || r.code?.coding?.[0]?.display || 'Observation';
            const valQ = r.valueQuantity;
            if (valQ && valQ.value !== undefined) {
              const k = matchLabKey(label);
              if (/heart\s*rate|\bhr\b/i.test(label)) vitals.hr = Number(valQ.value);
              else if (/spo2|oxygen\s*sat/i.test(label)) vitals.spo2 = Number(valQ.value);
              else pushLab(k, label, valQ.value, valQ.unit || '');
            } else if (Array.isArray(r.component)) {
              for (const comp of r.component) {
                const cl = comp.code?.text || comp.code?.coding?.[0]?.display || '';
                if (/systolic/i.test(cl) && comp.valueQuantity) vitals.sys = Number(comp.valueQuantity.value);
                if (/diastolic/i.test(cl) && comp.valueQuantity) vitals.dia = Number(comp.valueQuantity.value);
              }
            }
          } else if (r.resourceType === 'DiagnosticReport') {
            impression = r.conclusion || r.code?.text || impression;
          } else if (r.resourceType === 'AllergyIntolerance') {
            const al = r.code?.text || r.code?.coding?.[0]?.display;
            if (al) patient.allergies = patient.allergies ? `${patient.allergies}, ${al}` : al;
          }
        }
      } catch {
        // Fall through to text parser
      }
    } else if (/^MSH\|/m.test(trimmed) || /^OBX\|/m.test(trimmed)) {
      // 2. HL7 v2 Pipe-Delimited Clinical Report (.hl7)
      reportFormat = 'HL7 v2 Clinical Message';
      for (const line of trimmed.split(/\r?\n/)) {
        const f = line.split('|');
        if (f[0] === 'PID') {
          patient.id = (f[3] || '').split('^')[0] || patient.id;
          patient.name = (f[5] || '').replace(/\^+/g, ' ').trim() || patient.name;
          const dob = (f[7] || '').slice(0, 4);
          const sex = (f[8] || '').trim().toUpperCase().slice(0, 1);
          const age = dob && /^\d{4}$/.test(dob) ? String(2026 - Number(dob)) : '';
          patient.ageSex = `${age}${sex}` || patient.ageSex;
        } else if (f[0] === 'OBX') {
          const obxName = (f[3] || '').split('^')[1] || (f[3] || '').split('^')[0] || 'Lab';
          const obxVal = (f[5] || '').trim();
          const obxUnit = (f[6] || '').split('^')[0] || '';
          const obxRef = (f[7] || '').trim();
          const rawFlag = (f[8] || '').trim().toUpperCase();
          const flag = rawFlag === 'HH' || rawFlag === 'LL' ? 'CRITICAL' : rawFlag === 'H' ? 'HIGH' : rawFlag === 'L' ? 'LOW' : '';
          if (obxVal) {
            const k = matchLabKey(obxName);
            pushLab(k, obxName, obxVal, obxUnit, obxRef, flag);
          }
        } else if (f[0] === 'NTE' && f[3]) {
          impression = impression ? `${impression} ${f[3].trim()}` : f[3].trim();
        }
      }
    } else if (lower.endsWith('.csv') || lower.endsWith('.tsv')) {
      // 3. Structured Lab CSV / TSV Table
      reportFormat = 'Structured Lab CSV';
      const lines = trimmed.split(/\r?\n/).filter(Boolean);
      for (let i = 0; i < lines.length; i++) {
        const parts = lines[i].split(/[,\t;]+/).map((s) => s.trim().replace(/^"|"$/g, ''));
        if (parts.length < 2) continue;
        if (i === 0 && /test|analyte|parameter|name/i.test(parts[0])) continue;
        const val = parseFloat(parts[1]);
        if (!Number.isFinite(val)) continue;
        const k = matchLabKey(parts[0]);
        pushLab(k, parts[0], parts[1], parts[2] || '', parts[3] || '');
      }
    }

    // 4. Clinical Regex Extraction (works on free-text notes, radiology reports & extracted PDF text)
    if (trimmed) {
      if (!patient.name) {
        const nm = trimmed.match(/(?:Patient(?:\s*Name)?|Name)\s*[:\-]\s*([A-Za-z][A-Za-z .,'-]{1,40})/i);
        if (nm) patient.name = nm[1].trim();
      }
      if (!patient.id) {
        const idm = trimmed.match(/(?:MRN|Patient\s*ID|UHID)\s*[:\-#]\s*([A-Za-z0-9-]{3,24})/i);
        if (idm) patient.id = idm[1].trim();
      }
      if (!patient.ageSex) {
        const asm = trimmed.match(/\b(\d{1,3})\s*(?:y\/?o|yo|yr|year[- ]old)?\s*(male|female|[MF])\b/i);
        if (asm) patient.ageSex = `${asm[1]}${asm[2][0].toUpperCase()}`;
      }
      if (!patient.allergies) {
        const alm = trimmed.match(/Allerg(?:y|ies)\s*[:\-]\s*([^\n.;]{2,60})/i);
        if (alm) patient.allergies = alm[1].trim();
      }

      const bpM = trimmed.match(/\b(?:BP|NIBP|Blood\s*Pressure)\s*[:\-]?\s*(\d{2,3})\s*\/\s*(\d{2,3})/i);
      if (bpM && !vitals.sys) { vitals.sys = Number(bpM[1]); vitals.dia = Number(bpM[2]); }
      const hrM = trimmed.match(/\b(?:HR|Heart\s*Rate|Pulse)\s*[:\-]?\s*(\d{2,3})\s*(?:bpm)?/i);
      if (hrM && !vitals.hr) vitals.hr = Number(hrM[1]);
      const spoM = trimmed.match(/\b(?:SpO2|O2\s*Sat)\s*[:\-]?\s*(\d{2,3})\s*%/i);
      if (spoM && !vitals.spo2) vitals.spo2 = Number(spoM[1]);

      const regexLabs = [
        ['wbc', /\b(?:WBC|White\s*Blood\s*Cells?)\s*[:=\-]?\s*(\d+(?:\.\d+)?)/i],
        ['hb', /\b(?:Hemoglobin|Haemoglobin|Hgb|Hb)\s*[:=\-]?\s*(\d+(?:\.\d+)?)/i],
        ['plt', /\b(?:Platelets?|Plt)\s*[:=\-]?\s*(\d+(?:\.\d+)?)/i],
        ['inr', /\bINR\s*[:=\-]?\s*(\d+(?:\.\d+)?)/i],
        ['creatinine', /\b(?:Creatinine|Sr\.?\s*Cr)\s*[:=\-]?\s*(\d+(?:\.\d+)?)/i],
        ['potassium', /\b(?:Potassium|K\+)\s*[:=\-]?\s*(\d+(?:\.\d+)?)/i],
        ['sodium', /\b(?:Sodium|Na\+?)\s*[:=\-]?\s*(\d+(?:\.\d+)?)/i],
        ['tBili', /\b(?:Total\s*Bilirubin|T\.?\s*Bili)\s*[:=\-]?\s*(\d+(?:\.\d+)?)/i],
        ['alp', /\b(?:ALP|Alkaline\s*Phosphatase)\s*[:=\-]?\s*(\d+(?:\.\d+)?)/i],
        ['ast', /\bAST\s*[:=\-]?\s*(\d+(?:\.\d+)?)/i],
        ['alt', /\bALT\s*[:=\-]?\s*(\d+(?:\.\d+)?)/i],
        ['lactate', /\bLactate\s*[:=\-]?\s*(\d+(?:\.\d+)?)/i],
        ['troponin', /\bTroponin(?:\s*[IT])?\s*[:=\-]?\s*(\d+(?:\.\d+)?)/i],
        ['glucose', /\bGlucose\s*[:=\-]?\s*(\d+(?:\.\d+)?)/i],
      ];
      for (const [key, re] of regexLabs) {
        if (labMap[key]) continue;
        const m = trimmed.match(re);
        if (m) pushLab(key, LAB_RANGES[key].label, m[1], LAB_RANGES[key].unit);
      }

      if (!impression) {
        const impM = trimmed.match(/(?:Impression|Assessment|Conclusion|Diagnosis|Findings)\s*[:\-]\s*([^\n]{8,360})/i);
        if (impM) impression = impM[1].trim();
        else if (trimmed.length > 0) impression = trimmed.slice(0, 260).replace(/\s+/g, ' ');
      }
    }

    const abnormalCount = labs.filter((l) => l.flag !== 'NORMAL').length;
    const criticalCount = labs.filter((l) => l.flag === 'CRITICAL').length;

    return {
      ok: true,
      kind: lower.endsWith('.pdf') ? 'pdf_report' : 'clinical_report',
      filename,
      reportFormat,
      patient,
      vitals,
      labs,
      labMap,
      abnormalCount,
      criticalCount,
      impression: impression || (lower.endsWith('.pdf') ? 'PDF medical document attached locally (view inline below).' : 'Clinical document imported.'),
      rawTextPreview: trimmed.slice(0, 1200),
      isPdf: lower.endsWith('.pdf'),
    };
  }

  /** Render an imported X-Ray / CT / MRI / Ultrasound 2D image onto a canvas with Window/Level & Invert. */
  function renderRadiographImage(canvas, imgRecord, opts = {}) {
    if (!canvas || !imgRecord?.image) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const brightness = opts.brightness ?? 1.0; // 0.4..2.0
    const contrast = opts.contrast ?? 1.0;     // 0.4..2.5
    const invert = Boolean(opts.invert);

    ctx.save();
    ctx.fillStyle = '#050b10';
    ctx.fillRect(0, 0, w, h);

    const img = imgRecord.image;
    const iw = img.naturalWidth || img.width || w;
    const ih = img.naturalHeight || img.height || h;
    const scale = Math.min(w / iw, h / ih);
    const dw = Math.round(iw * scale);
    const dh = Math.round(ih * scale);
    const dx = Math.floor((w - dw) / 2);
    const dy = Math.floor((h - dh) / 2);

    ctx.filter = `brightness(${Math.round(brightness * 100)}%) contrast(${Math.round(contrast * 100)}%)${invert ? ' invert(100%)' : ''}`;
    ctx.drawImage(img, dx, dy, dw, dh);
    ctx.filter = 'none';

    if (opts.showLabels !== false) {
      ctx.fillStyle = '#65f2d6';
      ctx.font = '700 10px ui-monospace, monospace';
      ctx.fillText(`IMPORTED ${imgRecord.modality || 'X-RAY / IMG'} · ${iw}×${ih}${invert ? ' · INVERTED' : ''}`, 8, 14);
      ctx.fillStyle = '#9ec4d9';
      ctx.fillText(`${imgRecord.filename || 'Medical Image'} · B:${Math.round(brightness * 100)}% C:${Math.round(contrast * 100)}%`, 8, h - 8);
    }
    ctx.restore();
  }

  /** Classify an uploaded medical file by extension and magic bytes. */
  function detectMedicalFileKind(filename = '', headerBytes = null) {
    const lower = String(filename).toLowerCase();
    if (lower.endsWith('.nii') || lower.endsWith('.nii.gz')) return 'nifti';
    if (lower.endsWith('.dcm') || lower.endsWith('.dicom')) return 'dicom';
    if (/\.(png|jpe?g|webp|bmp|gif)$/.test(lower)) return 'image';
    if (lower.endsWith('.pdf')) return 'pdf';
    if (lower.endsWith('.hl7')) return 'report';
    if (/\.(xml)$/.test(lower)) return 'ecg_or_report';
    if (/\.(csv|tsv)$/.test(lower)) return 'ecg_or_report';
    if (/\.(json|txt|md)$/.test(lower)) return 'ecg_or_report';

    if (headerBytes && headerBytes.length >= 132) {
      const dicm = String.fromCharCode(headerBytes[128], headerBytes[129], headerBytes[130], headerBytes[131]);
      if (dicm === 'DICM') return 'dicom';
    }
    if (headerBytes && headerBytes.length >= 4) {
      const pdf = String.fromCharCode(headerBytes[0], headerBytes[1], headerBytes[2], headerBytes[3]);
      if (pdf === '%PDF') return 'pdf';
    }
    return 'report';
  }

  const api = {
    LAB_RANGES,
    flagLabValue,
    decompressIfGzip,
    parseNiftiVolume,
    parseEcgData,
    renderEcgPaperCanvas,
    inflatePdfStream,
    extractPdfPlainText,
    extractPdfPlainTextAsync,
    parseClinicalReport,
    parseClinicalReportAsync,
    renderRadiographImage,
    detectMedicalFileKind,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.OmegaMedicalImport = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
