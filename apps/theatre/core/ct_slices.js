// Procedural Pre-Operative Hepatobiliary Axial CT Slice Renderer
// Renders 24 anatomically ordered cross-sections (liver dome -> gallbladder/stones -> portal triad/CBD)
// with clinical window/level presets and toggleable surgical landmark annotations.
(function (root) {
  'use strict';

  const WINDOWS = {
    soft: { label: 'Abdomen Soft Tissue (W400 / L40)', gain: 1.0, bias: 0 },
    liver: { label: 'Liver Parenchyma (W150 / L60)', gain: 1.35, bias: -12 },
    stone: { label: 'Calcified Stones / Bone (W1500 / L300)', gain: 0.72, bias: 18 },
  };

  function drawCTSlice(canvas, sliceIndex, options = {}) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const z = Math.max(0, Math.min(23, Number(sliceIndex) || 0));
    const t = z / 23; // 0 = superior (T10 liver dome), 1 = inferior (L2 head of pancreas)
    const win = WINDOWS[options.windowPreset] || WINDOWS.soft;
    const caseId = options.caseId || 'standard_cholelithiasis';
    const showLabels = options.showLabels !== false;

    const shade = (huBase) => {
      const v = Math.max(0, Math.min(255, Math.round(huBase * win.gain + win.bias)));
      return `rgb(${v},${v},${v})`;
    };

    ctx.fillStyle = '#04070b';
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.52;

    // Abdominal wall / subcutaneous fat & musculature
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, cy, w * 0.43, h * 0.37, 0, 0, Math.PI * 2);
    ctx.fillStyle = shade(28);
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = shade(78);
    ctx.stroke();

    // Inner peritoneal cavity
    ctx.beginPath();
    ctx.ellipse(cx, cy, w * 0.37, h * 0.31, 0, 0, Math.PI * 2);
    ctx.fillStyle = shade(20);
    ctx.fill();

    // Vertebral body (posterior midline)
    ctx.fillStyle = shade(225);
    ctx.beginPath();
    ctx.ellipse(cx, cy + h * 0.21, w * 0.068, h * 0.055, 0, 0, Math.PI * 2);
    ctx.fill();
    // Spinal canal
    ctx.fillStyle = shade(40);
    ctx.beginPath();
    ctx.ellipse(cx, cy + h * 0.26, w * 0.025, h * 0.02, 0, 0, Math.PI * 2);
    ctx.fill();

    // Ribs (lateral arcs)
    ctx.fillStyle = shade(210);
    for (const side of [-1, 1]) {
      for (const ang of [-0.5, 0.1, 0.7]) {
        const rx = cx + side * w * 0.39 * Math.cos(ang);
        const ry = cy + h * 0.32 * Math.sin(ang);
        ctx.beginPath();
        ctx.ellipse(rx, ry, 5, 3, side * ang, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Abdominal Aorta & IVC (anterior to spine)
    ctx.fillStyle = shade(165);
    ctx.beginPath();
    ctx.arc(cx + w * 0.035, cy + h * 0.12, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = shade(142);
    ctx.beginPath();
    ctx.ellipse(cx - w * 0.045, cy + h * 0.11, 11, 8.5, -0.2, 0, Math.PI * 2);
    ctx.fill();

    // Liver (radiological convention: patient RIGHT is on image LEFT)
    const liverScale = Math.max(0.25, 1.08 - t * 0.65);
    ctx.fillStyle = shade(106);
    ctx.beginPath();
    ctx.ellipse(cx - w * 0.15, cy - h * 0.04 + t * 14, w * 0.17 * liverScale, h * 0.19 * liverScale, -0.25, 0, Math.PI * 2);
    ctx.fill();

    // Spleen (image right posterior)
    if (t < 0.75) {
      ctx.fillStyle = shade(102);
      ctx.beginPath();
      ctx.ellipse(cx + w * 0.23, cy + h * 0.08, w * 0.07, h * 0.1, 0.35, 0, Math.PI * 2);
      ctx.fill();
    }

    // Stomach / Antrum (image right anterior)
    ctx.fillStyle = shade(34);
    ctx.beginPath();
    ctx.ellipse(cx + w * 0.14, cy - h * 0.08, w * 0.1, h * 0.085, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = shade(90);
    ctx.lineWidth = 2;
    ctx.stroke();

    // Gallbladder (slices 7..18)
    const showGb = z >= 6 && z <= 19;
    const gbX = cx - w * 0.11;
    const gbY = cy - h * 0.12 + (z - 12) * 1.4;
    if (showGb) {
      const gbPhase = Math.sin(((z - 6) / 13) * Math.PI);
      const gbRx = 18 * (0.45 + 0.55 * gbPhase);
      const gbRy = 15 * (0.45 + 0.55 * gbPhase);
      // Pericholecystic fluid halo for acute cholecystitis
      if (caseId === 'acute_cholecystitis') {
        ctx.fillStyle = shade(46);
        ctx.beginPath();
        ctx.ellipse(gbX, gbY, gbRx + 6, gbRy + 6, -0.2, 0, Math.PI * 2);
        ctx.fill();
      }
      // Gallbladder wall
      ctx.fillStyle = shade(48);
      ctx.beginPath();
      ctx.ellipse(gbX, gbY, gbRx, gbRy, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = caseId === 'acute_cholecystitis' ? 4.2 : 1.8;
      ctx.strokeStyle = shade(caseId === 'acute_cholecystitis' ? 148 : 112);
      ctx.stroke();

      // Calcified gallstones
      if (z >= 10 && z <= 15) {
        ctx.fillStyle = shade(242);
        ctx.beginPath();
        ctx.arc(gbX - 3, gbY + 4, caseId === 'acute_cholecystitis' ? 5.2 : 3.6, 0, Math.PI * 2);
        ctx.fill();
        if (caseId === 'standard_cholelithiasis') {
          ctx.beginPath();
          ctx.arc(gbX + 5, gbY + 2, 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Portal Triad & Common Bile Duct (slices 9..20)
    const showTriad = z >= 8 && z <= 21;
    const cbdX = cx - w * 0.045;
    const cbdY = cy - h * 0.01 + (caseId === 'short_cystic_duct' ? -5 : 0);
    if (showTriad) {
      // Portal vein
      ctx.fillStyle = shade(152);
      ctx.beginPath();
      ctx.ellipse(cbdX + 6, cbdY + 7, 8, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
      // Hepatic artery
      ctx.fillStyle = shade(178);
      ctx.beginPath();
      ctx.arc(cbdX + 10, cbdY - 1, 3.2, 0, Math.PI * 2);
      ctx.fill();
      // Common Bile Duct (hypodense fluid lumen)
      ctx.fillStyle = shade(32);
      ctx.beginPath();
      ctx.arc(cbdX, cbdY, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = shade(132);
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Annotations overlay
    if (showLabels) {
      ctx.font = '600 10.5px system-ui, sans-serif';
      const annotate = (x, y, tx, ty, text, color, alignRight = false) => {
        const tw = ctx.measureText(text).width;
        const textX = alignRight ? Math.max(8, tx - tw - 4) : Math.min(w - tw - 8, tx + 4);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.fillText(text, textX, ty + 3);
      };
      annotate(cx - w * 0.21, cy - h * 0.06, 10, 34, 'Liver (R)', '#8fe6d6', false);
      if (showGb) {
        annotate(gbX, gbY, 10, 52, caseId === 'acute_cholecystitis' ? 'GB (thick + stone)' : 'Gallbladder + stone', '#ffd17a', false);
      }
      if (showTriad) {
        annotate(cbdX, cbdY, w - 10, 44, 'CBD / Portal Triad', '#ff7b89', true);
      }
      annotate(cx + w * 0.035, cy + h * 0.12, w - 10, h - 22, 'Aorta / IVC', '#8eb6d8', true);
    }

    // DICOM-style corner telemetry
    ctx.fillStyle = '#73e4d0';
    ctx.font = '600 11px ui-monospace, monospace';
    ctx.fillText(`RUQ AXIAL CT · SLICE ${String(z + 1).padStart(2, '0')}/24 · Z=${(-40 - z * 5).toFixed(0)} mm`, 10, 16);
    ctx.fillStyle = '#8faec2';
    ctx.fillText('R', 8, cy);
    ctx.fillText('L', w - 16, cy);
    ctx.fillText(win.label, 10, h - 8);
    ctx.restore();
  }

  function drawRLQCTSlice(canvas, sliceIndex, options = {}) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const z = Math.max(0, Math.min(23, Number(sliceIndex) || 0));
    const t = z / 23; // 0 = L4 iliac crest, 1 = pelvic brim
    const win = WINDOWS[options.windowPreset] || WINDOWS.soft;
    const caseId = options.caseId || 'uncomplicated_appendicitis';
    const showLabels = options.showLabels !== false;

    const shade = (huBase) => {
      const v = Math.max(0, Math.min(255, Math.round(huBase * win.gain + win.bias)));
      return `rgb(${v},${v},${v})`;
    };

    ctx.fillStyle = '#04070b';
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.52;

    ctx.save();
    // Lower abdominal / pelvic wall
    ctx.beginPath();
    ctx.ellipse(cx, cy, w * 0.42, h * 0.35, 0, 0, Math.PI * 2);
    ctx.fillStyle = shade(30);
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = shade(76);
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(cx, cy, w * 0.36, h * 0.29, 0, 0, Math.PI * 2);
    ctx.fillStyle = shade(22);
    ctx.fill();

    // Sacrum / L5 vertebral body & bilateral iliac wings
    ctx.fillStyle = shade(225);
    ctx.beginPath();
    ctx.ellipse(cx, cy + h * 0.19, w * 0.075, h * 0.055, 0, 0, Math.PI * 2);
    ctx.fill();
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(cx + side * w * 0.24, cy + h * 0.14, w * 0.065, h * 0.025, side * -0.55, 0, Math.PI * 2);
      ctx.fill();
      // Psoas muscles
      ctx.fillStyle = shade(94);
      ctx.beginPath();
      ctx.ellipse(cx + side * w * 0.11, cy + h * 0.11, w * 0.055, h * 0.05, side * 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = shade(225);
    }

    // Bilateral Iliac Vessels & Right Ureter (radiological R = image LEFT)
    const iliacX = cx - w * 0.11;
    const iliacY = cy + h * 0.03;
    ctx.fillStyle = shade(162);
    ctx.beginPath();
    ctx.arc(iliacX, iliacY, 6.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx + w * 0.11, iliacY, 6.2, 0, Math.PI * 2);
    ctx.fill();
    // Right ureter anterior to right psoas
    const ureterX = iliacX - 7;
    const ureterY = iliacY + 4;
    ctx.fillStyle = shade(188);
    ctx.beginPath();
    ctx.arc(ureterX, ureterY, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Small bowel loops (midline / left)
    for (const [ox, oy, rx, ry] of [[0.06, -0.08, 0.09, 0.07], [0.16, -0.03, 0.08, 0.06], [0.02, -0.16, 0.07, 0.05]]) {
      ctx.fillStyle = shade(38);
      ctx.beginPath();
      ctx.ellipse(cx + w * ox, cy + h * oy, w * rx, h * ry, 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = shade(88);
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    // Cecum (RLQ — image LEFT anterior)
    const cecumX = cx - w * 0.19;
    const cecumY = cy - h * 0.05 + t * 8;
    ctx.fillStyle = shade(32);
    ctx.beginPath();
    ctx.ellipse(cecumX, cecumY, w * 0.085, h * 0.095, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = shade(100);
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Inflamed Appendix (slices 6..19)
    const showApp = z >= 6 && z <= 19;
    const retro = caseId === 'retrocecal_appendicitis';
    const perf = caseId === 'perforated_appendicitis';
    const appX = retro ? cecumX + 2 : cecumX + 24;
    const appY = retro ? cecumY + 28 : cecumY + 14 + (z - 12) * 1.1;

    if (showApp) {
      if (perf) {
        // RLQ free purulent collection + fat stranding
        ctx.fillStyle = shade(52);
        ctx.beginPath();
        ctx.ellipse(appX + 5, appY + 4, 24, 17, 0.25, 0, Math.PI * 2);
        ctx.fill();
      }
      const r = perf ? 9.5 : 7.8;
      ctx.fillStyle = shade(46);
      ctx.beginPath();
      ctx.ellipse(appX, appY, r, r * 0.85, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = perf ? 3.8 : 2.8;
      ctx.strokeStyle = shade(146);
      ctx.stroke();

      // Calcified appendicolith
      if (z >= 10 && z <= 14) {
        ctx.fillStyle = shade(244);
        ctx.beginPath();
        ctx.arc(appX, appY, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (showLabels) {
      ctx.font = '600 10.5px system-ui, sans-serif';
      const annotate = (x, y, tx, ty, text, color, alignRight = false) => {
        const tw = ctx.measureText(text).width;
        const textX = alignRight ? Math.max(8, tx - tw - 4) : Math.min(w - tw - 8, tx + 4);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.fillText(text, textX, ty + 3);
      };
      annotate(cecumX, cecumY, 10, 34, 'Cecum (RLQ)', '#8fe6d6', false);
      if (showApp) {
        annotate(appX, appY, 10, 52, perf ? 'Perforated appendix + fluid' : retro ? 'Retrocecal appendix' : 'Appendix + appendicolith', '#ffd17a', false);
      }
      annotate(ureterX, ureterY, w - 10, 44, 'R. Ureter / Iliac Vessels', '#ff7b89', true);
      annotate(cx, cy + h * 0.19, w - 10, h - 22, 'L5 / Psoas', '#8eb6d8', true);
    }

    ctx.fillStyle = '#73e4d0';
    ctx.font = '600 11px ui-monospace, monospace';
    ctx.fillText(`RLQ AXIAL CT · SLICE ${String(z + 1).padStart(2, '0')}/24 · Z=${(-180 - z * 5).toFixed(0)} mm`, 10, 16);
    ctx.fillStyle = '#8faec2';
    ctx.fillText('R', 8, cy);
    ctx.fillText('L', w - 16, cy);
    ctx.fillText(win.label, 10, h - 8);
    ctx.restore();
  }

  function drawVascularCTASlice(canvas, sliceIndex, options = {}) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const z = Math.max(0, Math.min(23, Number(sliceIndex) || 0));
    const win = WINDOWS[options.windowPreset] || WINDOWS.soft;
    const caseId = options.caseId || 'femoral_laceration';
    const showLabels = options.showLabels !== false;

    const shade = (huBase) => {
      const v = Math.max(0, Math.min(255, Math.round(huBase * win.gain + win.bias)));
      return `rgb(${v},${v},${v})`;
    };

    ctx.fillStyle = '#04070b';
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.52;
    ctx.save();

    // Soft tissue limb/pelvis/neck contour
    const rx = caseId === 'carotid_patch' ? w * 0.28 : w * 0.36;
    const ry = caseId === 'carotid_patch' ? h * 0.32 : h * 0.34;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = shade(46);
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = shade(82);
    ctx.stroke();

    // Muscular compartments
    ctx.fillStyle = shade(76);
    ctx.beginPath();
    ctx.ellipse(cx + 8, cy + 6, rx * 0.78, ry * 0.75, 0, 0, Math.PI * 2);
    ctx.fill();

    // Bone landmark (Femur / Pelvic wing / Cervical vertebra)
    ctx.fillStyle = shade(235);
    ctx.beginPath();
    if (caseId === 'carotid_patch') {
      ctx.ellipse(cx, cy + h * 0.08, 18, 15, 0, 0, Math.PI * 2);
    } else {
      ctx.arc(cx + 12, cy + 12, 22, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.fillStyle = shade(52);
    ctx.beginPath();
    ctx.arc(caseId === 'carotid_patch' ? cx : cx + 12, caseId === 'carotid_patch' ? cy + h * 0.08 : cy + 12, 8, 0, Math.PI * 2);
    ctx.fill();

    // Expanding peri-arterial hematoma around injury slices (slices 8..16)
    const artX = cx - 28;
    const artY = cy - 16;
    const injuredSlice = z >= 8 && z <= 16;
    if (injuredSlice) {
      const intensity = Math.sin(((z - 8) / 8) * Math.PI);
      ctx.fillStyle = shade(66);
      ctx.beginPath();
      ctx.ellipse(artX - 8, artY - 4, 24 + 10 * intensity, 18 + 8 * intensity, -0.3, 0, Math.PI * 2);
      ctx.fill();
      // Active bright arterial contrast extravasation blush!
      ctx.fillStyle = shade(248);
      ctx.beginPath();
      ctx.ellipse(artX - 10, artY - 7, 7 * intensity + 2, 4.5 * intensity + 1.5, -0.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bright IV-contrast arterial lumen
    ctx.fillStyle = shade(245);
    ctx.beginPath();
    ctx.arc(artX, artY, 7.2, 0, Math.PI * 2);
    ctx.fill();

    // Companion Vein (moderate contrast)
    const veinX = artX + 14;
    const veinY = artY + 12;
    ctx.fillStyle = shade(155);
    ctx.beginPath();
    ctx.ellipse(veinX, veinY, 9, 6.5, 0.3, 0, Math.PI * 2);
    ctx.fill();

    // Adjacent Nerve (CN X / Femoral / Saphenous)
    const nerveX = artX + 6;
    const nerveY = artY + 24;
    ctx.fillStyle = shade(128);
    ctx.beginPath();
    ctx.arc(nerveX, nerveY, 3.2, 0, Math.PI * 2);
    ctx.fill();

    if (showLabels) {
      ctx.font = '600 10.5px system-ui, sans-serif';
      const annotate = (x, y, tx, ty, text, color, alignRight = false) => {
        const tw = ctx.measureText(text).width;
        const textX = alignRight ? Math.max(8, tx - tw - 4) : Math.min(w - tw - 8, tx + 4);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.fillText(text, textX, ty + 3);
      };
      const artLabel = caseId === 'carotid_patch' ? 'Common Carotid' : caseId === 'iliac_avulsion' ? 'Ext. Iliac Artery' : 'Sup. Femoral Artery';
      annotate(artX, artY, 10, 36, injuredSlice ? `${artLabel} + blush` : artLabel, '#ff7b89', false);
      annotate(veinX, veinY, w - 10, 44, caseId === 'carotid_patch' ? 'Int. Jugular Vein' : 'Companion Vein', '#7ac8ff', true);
      annotate(nerveX, nerveY, 10, h - 24, caseId === 'carotid_patch' ? 'Vagus Nerve (CN X)' : 'Adjacent Nerve', '#ffd17a', false);
    }

    ctx.fillStyle = '#73e4d0';
    ctx.font = '600 11px ui-monospace, monospace';
    ctx.fillText(`ARTERIAL CTA · SLICE ${String(z + 1).padStart(2, '0')}/24 · IV CONTRAST`, 10, 16);
    ctx.fillStyle = '#8faec2';
    ctx.fillText('R', 8, cy);
    ctx.fillText('L', w - 16, cy);
    ctx.fillText(win.label, 10, h - 8);
    ctx.restore();
  }

  function drawHerniaCTSlice(canvas, sliceIndex, options = {}) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const z = Math.max(0, Math.min(23, Number(sliceIndex) || 0));
    const win = WINDOWS[options.windowPreset] || WINDOWS.soft;
    const caseId = options.caseId || 'indirect_inguinal';
    const showLabels = options.showLabels !== false;
    const isDirect = caseId === 'direct_inguinal';

    const shade = (huBase) => {
      const v = Math.max(0, Math.min(255, Math.round(huBase * win.gain + win.bias)));
      return `rgb(${v},${v},${v})`;
    };

    ctx.fillStyle = '#04070b';
    ctx.fillRect(0, 0, w, h);
    const cx = w * 0.5;
    const cy = h * 0.54;
    ctx.save();

    // Pelvic contour
    ctx.beginPath();
    ctx.ellipse(cx, cy, w * 0.42, h * 0.33, 0, 0, Math.PI * 2);
    ctx.fillStyle = shade(32);
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = shade(78);
    ctx.stroke();

    // Bilateral femoral heads & pubic symphysis
    ctx.fillStyle = shade(235);
    ctx.beginPath();
    ctx.arc(cx - w * 0.24, cy + 8, 17, 0, Math.PI * 2);
    ctx.arc(cx + w * 0.24, cy + 8, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx, cy - h * 0.21, 14, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Urinary bladder (midline anterior)
    ctx.fillStyle = shade(46);
    ctx.beginPath();
    ctx.ellipse(cx, cy - h * 0.08, 28, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = shade(100);
    ctx.lineWidth = 2;
    ctx.stroke();

    // Right External Iliac Vessels & Inferior Epigastric Vessels (image LEFT = patient RIGHT)
    const iliacX = cx - w * 0.14;
    const iliacY = cy - h * 0.11;
    ctx.fillStyle = shade(175);
    ctx.beginPath();
    ctx.arc(iliacX, iliacY, 5.5, 0, Math.PI * 2);
    ctx.fill();
    const epiX = cx - w * 0.09;
    const epiY = cy - h * 0.22;
    ctx.fillStyle = shade(205);
    ctx.beginPath();
    ctx.arc(epiX, epiY, 3.0, 0, Math.PI * 2);
    ctx.fill();

    // Right Inguinal Hernia Sac (protruding anterior-right: lateral to epigastrics if indirect, medial if direct!)
    const showSac = z >= 6 && z <= 19;
    const sacX = isDirect ? epiX + 12 : epiX - 18;
    const sacY = cy - h * 0.28;
    if (showSac) {
      const sz = 0.55 + 0.45 * Math.sin(((z - 6) / 13) * Math.PI);
      const rx = (caseId === 'sliding_inguinal' ? 22 : 16) * sz;
      const ry = (caseId === 'sliding_inguinal' ? 14 : 11) * sz;
      ctx.fillStyle = shade(54);
      ctx.beginPath();
      ctx.ellipse(sacX, sacY, rx, ry, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = shade(142);
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }

    if (showLabels) {
      ctx.font = '600 10.5px system-ui, sans-serif';
      const annotate = (x, y, tx, ty, text, color, alignRight = false) => {
        const tw = ctx.measureText(text).width;
        const textX = alignRight ? Math.max(8, tx - tw - 4) : Math.min(w - tw - 8, tx + 4);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.fillText(text, textX, ty + 3);
      };
      if (showSac) {
        annotate(sacX, sacY, 10, 34, isDirect ? 'Direct Hernia (Medial)' : 'Indirect Hernia Sac', '#ffd17a', false);
      }
      annotate(epiX, epiY, w - 10, 36, 'Inf. Epigastric Vessels', '#ff7b89', true);
      annotate(iliacX, iliacY, 10, h - 24, 'Ext. Iliac (Triangle of Doom)', '#ff8fa3', false);
      annotate(cx, cy - h * 0.08, w - 10, h - 24, 'Bladder / Retzius', '#8fe6d6', true);
    }

    ctx.fillStyle = '#73e4d0';
    ctx.font = '600 11px ui-monospace, monospace';
    ctx.fillText(`PELVIC AXIAL CT · SLICE ${String(z + 1).padStart(2, '0')}/24 · GROIN`, 10, 16);
    ctx.fillStyle = '#8faec2';
    ctx.fillText('R', 8, cy);
    ctx.fillText('L', w - 16, cy);
    ctx.fillText(win.label, 10, h - 8);
    ctx.restore();
  }

  function drawThoracostomyCTSlice(canvas, sliceIndex, options = {}) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const z = Math.max(0, Math.min(23, Number(sliceIndex) || 0));
    const win = WINDOWS[options.windowPreset] || WINDOWS.soft;
    const caseId = options.caseId || 'tension_pneumothorax';
    const showLabels = options.showLabels !== false;
    const isPneumo = caseId === 'tension_pneumothorax';
    const isHemo = caseId === 'massive_hemothorax';
    const isEmpyema = caseId === 'empyema_loculated';

    const shade = (huBase) => {
      const v = Math.max(0, Math.min(255, Math.round(huBase * win.gain + win.bias)));
      return `rgb(${v},${v},${v})`;
    };

    ctx.fillStyle = '#04070b';
    ctx.fillRect(0, 0, w, h);
    const cx = w * 0.5;
    const cy = h * 0.53;
    ctx.save();

    // Thoracic chest wall contour + rib cage
    ctx.beginPath();
    ctx.ellipse(cx, cy, w * 0.42, h * 0.34, 0, 0, Math.PI * 2);
    ctx.fillStyle = shade(42);
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = shade(84);
    ctx.stroke();

    // Thoracic vertebra (posterior) & sternum (anterior)
    ctx.fillStyle = shade(235);
    ctx.beginPath();
    ctx.ellipse(cx, cy + h * 0.22, 16, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx, cy - h * 0.29, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Bilateral thoracic cavities (image LEFT = patient RIGHT hemithorax!)
    const shiftX = isPneumo ? 14 : isHemo ? 7 : 3;

    // Patient LEFT normal lung (image RIGHT)
    ctx.fillStyle = '#0c131a';
    ctx.beginPath();
    ctx.ellipse(cx + w * 0.19 + shiftX * 0.3, cy + 2, w * 0.16, h * 0.24, 0.1, 0, Math.PI * 2);
    ctx.fill();

    // Patient RIGHT hemithorax (image LEFT) — dark air (pneumothorax) or fluid-filled (hemothorax / empyema)
    ctx.fillStyle = isPneumo ? '#05080c' : '#101820';
    ctx.beginPath();
    ctx.ellipse(cx - w * 0.19, cy + 2, w * 0.18, h * 0.25, -0.1, 0, Math.PI * 2);
    ctx.fill();

    // Dependent hemothorax blood meniscus or loculated empyema pocket
    if (isHemo || isEmpyema) {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx - w * 0.19, cy + 2, w * 0.18, h * 0.25, -0.1, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = isHemo ? shade(98) : shade(74);
      ctx.fillRect(cx - w * 0.4, cy - 8, w * 0.42, h * 0.4);
      if (isEmpyema) {
        // Thickened enhancing "split pleura" rim + septations
        ctx.strokeStyle = shade(185);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(cx - w * 0.22, cy + 12, 30, 22, -0.2, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Collapsed RIGHT lung medially compressed against hilum
    const lungR = isPneumo ? 14 : isHemo ? 20 : 24;
    const rightLungX = cx - w * 0.09 + shiftX * 0.4;
    const rightLungY = cy - 4;
    ctx.fillStyle = shade(68);
    ctx.beginPath();
    ctx.ellipse(rightLungX, rightLungY, lungR, lungR * 1.15, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = shade(145);
    ctx.lineWidth = 2;
    ctx.stroke();

    // Heart & Mediastinum (shifted contralaterally in tension pneumothorax!)
    const heartX = cx + 6 + shiftX;
    const heartY = cy - 6;
    ctx.fillStyle = shade(118);
    ctx.beginPath();
    ctx.ellipse(heartX, heartY, 24, 27, 0.25, 0, Math.PI * 2);
    ctx.fill();

    // Triangle of Safety 5th ICS lateral entry arrow (image FAR LEFT)
    const entryX = cx - w * 0.39;
    const entryY = cy - 2;
    ctx.strokeStyle = '#5ef2d6';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(entryX - 10, entryY);
    ctx.lineTo(entryX + 10, entryY);
    ctx.stroke();

    if (showLabels) {
      ctx.font = '600 10.5px system-ui, sans-serif';
      const annotate = (x, y, tx, ty, text, color, alignRight = false) => {
        const tw = ctx.measureText(text).width;
        const textX = alignRight ? Math.max(8, tx - tw - 4) : Math.min(w - tw - 8, tx + 4);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.fillText(text, textX, ty + 3);
      };
      annotate(cx - w * 0.26, cy - 16, 10, 34, isPneumo ? 'Tension Pneumothorax' : isHemo ? 'Massive Hemothorax' : 'Loculated Empyema', '#ffd17a', false);
      annotate(rightLungX, rightLungY, 10, h - 24, 'Collapsed R. Lung', '#8fe6d6', false);
      annotate(heartX, heartY, w - 10, 36, isPneumo ? 'Shifted Mediastinum' : 'Heart / Mediastinum', '#ff7b89', true);
      annotate(entryX, entryY, 10, 52, '5th ICS Entry', '#5ef2d6', false);
    }

    ctx.fillStyle = '#73e4d0';
    ctx.font = '600 11px ui-monospace, monospace';
    ctx.fillText(`THORACIC AXIAL CT · SLICE ${String(z + 1).padStart(2, '0')}/24 · CHEST`, 10, 16);
    ctx.fillStyle = '#8faec2';
    ctx.fillText('R', 8, cy);
    ctx.fillText('L', w - 16, cy);
    ctx.fillText(win.label, 10, h - 8);
    ctx.restore();
  }

  function drawGastrectomyCTSlice(canvas, sliceIndex, options = {}) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const z = Math.max(0, Math.min(23, Number(sliceIndex) || 0));
    const win = WINDOWS[options.windowPreset] || WINDOWS.soft;
    const caseId = options.caseId || 'standard_obesity';
    const showLabels = options.showLabels !== false;
    const isRev = caseId === 'revisional_band_sleeve';

    const shade = (huBase) => {
      const v = Math.max(0, Math.min(255, Math.round(huBase * win.gain + win.bias)));
      return `rgb(${v},${v},${v})`;
    };

    ctx.fillStyle = '#04070b';
    ctx.fillRect(0, 0, w, h);
    const cx = w * 0.5;
    const cy = h * 0.54;
    ctx.save();

    // Thickened bariatric abdominal wall & subcutaneous fat
    ctx.beginPath();
    ctx.ellipse(cx, cy, w * 0.45, h * 0.36, 0, 0, Math.PI * 2);
    ctx.fillStyle = shade(28);
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = shade(72);
    ctx.stroke();

    // Peritoneal cavity boundary
    ctx.beginPath();
    ctx.ellipse(cx, cy, w * 0.36, h * 0.27, 0, 0, Math.PI * 2);
    ctx.fillStyle = shade(42);
    ctx.fill();

    // Spine & Aorta
    ctx.fillStyle = shade(235);
    ctx.beginPath();
    ctx.ellipse(cx, cy + h * 0.17, 15, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = shade(175);
    ctx.beginPath();
    ctx.arc(cx + 6, cy + h * 0.08, 6.5, 0, Math.PI * 2);
    ctx.fill();

    // Enlarged fatty left & right hepatic lobes (image LEFT anterior)
    ctx.fillStyle = shade(88);
    ctx.beginPath();
    ctx.ellipse(cx - w * 0.16, cy - h * 0.06, w * 0.17, h * 0.15, -0.2, 0, Math.PI * 2);
    ctx.fill();

    // Distended Stomach (Fundus / Body — image RIGHT anterior)
    const stomX = cx + w * 0.09;
    const stomY = cy - h * 0.08 + (z - 12) * 0.5;
    ctx.fillStyle = '#111920';
    ctx.beginPath();
    ctx.ellipse(stomX, stomY, 32, 23, 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = isRev ? shade(172) : shade(120);
    ctx.lineWidth = isRev ? 3.5 : 2.2;
    ctx.stroke();

    // Spleen & Splenic Hilum (image FAR RIGHT posterior)
    const splX = cx + w * 0.25;
    const splY = cy + h * 0.06;
    ctx.fillStyle = shade(112);
    ctx.beginPath();
    ctx.ellipse(splX, splY, 20, 14, 0.6, 0, Math.PI * 2);
    ctx.fill();

    // Short gastric vascular arcade between stomach fundus and spleen
    ctx.strokeStyle = '#ff7b89';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(stomX + 22, stomY + 8);
    ctx.lineTo(splX - 12, splY - 6);
    ctx.stroke();

    if (showLabels) {
      ctx.font = '600 10.5px system-ui, sans-serif';
      const annotate = (x, y, tx, ty, text, color, alignRight = false) => {
        const tw = ctx.measureText(text).width;
        const textX = alignRight ? Math.max(8, tx - tw - 4) : Math.min(w - tw - 8, tx + 4);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.fillText(text, textX, ty + 3);
      };
      annotate(cx - w * 0.16, cy - h * 0.06, 10, 36, 'Steatotic Liver', '#8fe6d6', false);
      annotate(stomX, stomY, w - 10, 34, isRev ? 'Fibrotic Gastric Fundus' : 'Gastric Fundus / Body', '#ffd17a', true);
      annotate(splX, splY, w - 10, h - 24, 'Spleen / Short Gastrics', '#ff7b89', true);
      annotate(cx + 6, cy + h * 0.08, 10, h - 24, 'Aorta / Left Crus', '#8eb6d8', false);
    }

    ctx.fillStyle = '#73e4d0';
    ctx.font = '600 11px ui-monospace, monospace';
    ctx.fillText(`UPPER GI AXIAL CT · SLICE ${String(z + 1).padStart(2, '0')}/24 · BARIATRIC`, 10, 16);
    ctx.fillStyle = '#8faec2';
    ctx.fillText('R', 8, cy);
    ctx.fillText('L', w - 16, cy);
    ctx.fillText(win.label, 10, h - 8);
    ctx.restore();
  }

  function drawCricothyroidotomyCTSlice(canvas, sliceIndex, options = {}) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const z = Math.max(0, Math.min(23, Number(sliceIndex) || 0));
    const win = WINDOWS[options.windowPreset] || WINDOWS.soft;
    const caseId = options.caseId || 'facial_trauma_cico';
    const showLabels = options.showLabels !== false;

    const shade = (huBase) => {
      const v = Math.max(0, Math.min(255, Math.round(huBase * win.gain + win.bias)));
      return `rgb(${v},${v},${v})`;
    };

    ctx.fillStyle = '#04070b';
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.52;
    const isObese = caseId === 'obese_short_neck_cico';
    const isEdema = caseId === 'anaphylactic_laryngeal_edema';
    ctx.save();

    // Anterior neck soft-tissue contour (thicker subcutaneous adipose in obese CICO)
    const rx = isObese ? w * 0.36 : w * 0.29;
    const ry = isObese ? h * 0.38 : h * 0.32;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = shade(isObese ? 32 : 44);
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = shade(78);
    ctx.stroke();

    // Deep cervical strap & sternocleidomastoid muscles
    ctx.fillStyle = shade(74);
    ctx.beginPath();
    ctx.ellipse(cx, cy + 4, rx * 0.74, ry * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cervical vertebra (C5/C6) + spinal canal posteriorly
    ctx.fillStyle = shade(235);
    ctx.beginPath();
    ctx.ellipse(cx, cy + h * 0.12, 20, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = shade(52);
    ctx.beginPath();
    ctx.arc(cx, cy + h * 0.14, 7, 0, Math.PI * 2);
    ctx.fill();

    // Esophagus immediately posterior to trachea
    ctx.fillStyle = shade(60);
    ctx.beginPath();
    ctx.ellipse(cx, cy - h * 0.02, 11, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Thyroid / Cricoid cartilage ring & tracheal lumen anteriorly
    const airwayY = cy - h * 0.12;
    const isMembraneSlice = z >= 8 && z <= 14;
    const lumenRx = isEdema && z < 8 ? 5.5 : 13;
    const lumenRy = isEdema && z < 8 ? 4.5 : 11;
    // Calcified cartilage ring (absent anteriorly at cricothyroid membrane slices 8..14!)
    ctx.strokeStyle = shade(210);
    ctx.lineWidth = isMembraneSlice ? 2.5 : 4.5;
    ctx.beginPath();
    ctx.ellipse(cx, airwayY, 16, 13, 0, isMembraneSlice ? 0.25 : 0, isMembraneSlice ? Math.PI - 0.25 : Math.PI * 2);
    ctx.stroke();
    // Airway lumen (air = dark HU)
    ctx.fillStyle = '#070c12';
    ctx.beginPath();
    ctx.ellipse(cx, airwayY, lumenRx, lumenRy, 0, 0, Math.PI * 2);
    ctx.fill();

    // Anterior neck hematoma in obese/hematoma case
    if (isObese && z >= 6 && z <= 16) {
      ctx.fillStyle = shade(94);
      ctx.beginPath();
      ctx.ellipse(cx + 8, airwayY - 18, 22, 9, 0.15, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bilateral Carotid Arteries (bright contrast) & Internal Jugular Veins
    const carOffset = isObese ? 32 : 34;
    for (const side of [-1, 1]) {
      ctx.fillStyle = shade(242);
      ctx.beginPath();
      ctx.arc(cx + side * carOffset, cy - 4, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = shade(152);
      ctx.beginPath();
      ctx.ellipse(cx + side * (carOffset + 12), cy - 2, 7.5, 5.5, side * 0.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Dashed green midline scalpel-bougie corridor on cricothyroid membrane slices
    if (isMembraneSlice) {
      ctx.strokeStyle = '#4ef0d0';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(cx, cy - ry - 4);
      ctx.lineTo(cx, airwayY - 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (showLabels) {
      ctx.font = '600 10.5px system-ui, sans-serif';
      const annotate = (x, y, tx, ty, text, color, alignRight = false) => {
        const tw = ctx.measureText(text).width;
        const textX = alignRight ? Math.max(8, tx - tw - 4) : Math.min(w - tw - 8, tx + 4);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.fillText(text, textX, ty + 3);
      };
      annotate(cx, airwayY - 12, 10, 34, isMembraneSlice ? 'Cricothyroid Membrane' : 'Thyroid / Cricoid Ring', '#57f2d6', false);
      annotate(cx + carOffset, cy - 4, w - 10, 38, 'Carotid / IJV Sheath', '#ff7b89', true);
      annotate(cx, cy - h * 0.02, 10, h - 24, 'Post. Tracheal Wall / Esoph.', '#ffd17a', false);
      annotate(cx, cy + h * 0.12, w - 10, h - 24, 'C5-C6 Vertebra', '#8eb6d8', true);
    }

    ctx.fillStyle = '#73e4d0';
    ctx.font = '600 11px ui-monospace, monospace';
    ctx.fillText(`CERVICAL AIRWAY CT · SLICE ${String(z + 1).padStart(2, '0')}/24 · CICO`, 10, 16);
    ctx.fillStyle = '#8faec2';
    ctx.fillText('R', 8, cy);
    ctx.fillText('L', w - 16, cy);
    ctx.fillText(win.label, 10, h - 8);
    ctx.restore();
  }

  function drawColectomyCTSlice(canvas, sliceIndex, options = {}) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const z = Math.max(0, Math.min(23, Number(sliceIndex) || 0));
    const win = WINDOWS[options.windowPreset] || WINDOWS.soft;
    const caseId = options.caseId || 'cecal_adenocarcinoma';
    const showLabels = options.showLabels !== false;

    const shade = (huBase) => {
      const v = Math.max(0, Math.min(255, Math.round(huBase * win.gain + win.bias)));
      return `rgb(${v},${v},${v})`;
    };

    ctx.fillStyle = '#04070b';
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.53;
    const isFlexure = caseId === 'hepatic_flexure_tumor';
    ctx.save();

    // Abdominal wall contour
    ctx.beginPath();
    ctx.ellipse(cx, cy, w * 0.43, h * 0.36, 0, 0, Math.PI * 2);
    ctx.fillStyle = shade(42);
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = shade(78);
    ctx.stroke();

    // Lumbar vertebra (L3/L4) & psoas muscles posteriorly
    ctx.fillStyle = shade(235);
    ctx.beginPath();
    ctx.ellipse(cx, cy + h * 0.14, 22, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = shade(84);
    ctx.beginPath();
    ctx.ellipse(cx - 28, cy + h * 0.14, 14, 11, 0.2, 0, Math.PI * 2);
    ctx.ellipse(cx + 28, cy + h * 0.14, 14, 11, -0.2, 0, Math.PI * 2);
    ctx.fill();

    // Aorta / IVC + SMV/SMA vascular root centrally
    ctx.fillStyle = shade(235);
    ctx.beginPath();
    ctx.arc(cx + 6, cy + h * 0.03, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = shade(165);
    ctx.beginPath();
    ctx.ellipse(cx - 10, cy + h * 0.03, 9, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // SMV / SMA anterior root
    const smvX = cx - 4;
    const smvY = cy - h * 0.08;
    ctx.fillStyle = shade(190);
    ctx.beginPath();
    ctx.arc(smvX - 5, smvY, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = shade(244);
    ctx.beginPath();
    ctx.arc(smvX + 6, smvY + 2, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Retroperitoneal 2nd-portion duodenum (right of SMV/IVC)
    const duodX = cx - w * 0.13;
    const duodY = cy - h * 0.04;
    ctx.fillStyle = shade(95);
    ctx.beginPath();
    ctx.ellipse(duodX, duodY, 12, 9, 0.2, 0, Math.PI * 2);
    ctx.fill();

    // Right Kidney & Right Ureter posteriorly on patient's right (viewer left!)
    const uretX = cx - w * 0.18;
    const uretY = cy + h * 0.09;
    if (z < 14) {
      ctx.fillStyle = shade(128);
      ctx.beginPath();
      ctx.ellipse(cx - w * 0.22, cy + h * 0.11, 18, 13, -0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = shade(220);
    ctx.beginPath();
    ctx.arc(uretX, uretY, 3.0, 0, Math.PI * 2);
    ctx.fill();

    // Cecum / Ascending Colon with concentric hyperdense tumor mass (viewer left = patient right!)
    const colonX = cx - w * 0.27;
    const colonY = cy - h * 0.06;
    const tumorSlice = isFlexure ? z >= 4 && z <= 12 : z >= 9 && z <= 18;
    ctx.fillStyle = shade(tumorSlice ? 124 : 76);
    ctx.beginPath();
    ctx.ellipse(colonX, colonY, tumorSlice ? 23 : 18, tumorSlice ? 20 : 15, 0.15, 0, Math.PI * 2);
    ctx.fill();
    // Narrowed intraluminal air ("apple-core" wall thickening on tumor slices)
    ctx.fillStyle = '#080c12';
    ctx.beginPath();
    ctx.ellipse(colonX + 2, colonY, tumorSlice ? 7 : 12, tumorSlice ? 5.5 : 10, 0.1, 0, Math.PI * 2);
    ctx.fill();

    // Small bowel loops on patient's left (viewer right)
    ctx.fillStyle = shade(66);
    for (const [bx, by] of [[cx + w * 0.18, cy - 10], [cx + w * 0.24, cy + 12], [cx + w * 0.1, cy - 26]]) {
      ctx.beginPath();
      ctx.ellipse(bx, by, 14, 10, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }

    if (showLabels) {
      ctx.font = '600 10.5px system-ui, sans-serif';
      const annotate = (x, y, tx, ty, text, color, alignRight = false) => {
        const tw = ctx.measureText(text).width;
        const textX = alignRight ? Math.max(8, tx - tw - 4) : Math.min(w - tw - 8, tx + 4);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.fillText(text, textX, ty + 3);
      };
      annotate(colonX, colonY - 12, 10, 34, tumorSlice ? 'R. Colon Tumor Mass' : 'Ascending Colon', '#ffd17a', false);
      annotate(smvX, smvY - 4, w - 10, 36, 'SMV / SMA Root', '#ff7b89', true);
      annotate(duodX, duodY, w - 10, h - 42, '2nd-Portion Duodenum', '#8fe6d6', true);
      annotate(uretX, uretY, 10, h - 24, 'R. Ureter / Toldt Plane', '#8eb6d8', false);
    }

    ctx.fillStyle = '#73e4d0';
    ctx.font = '600 11px ui-monospace, monospace';
    ctx.fillText(`COLORECTAL STAGING CT · SLICE ${String(z + 1).padStart(2, '0')}/24 · CME`, 10, 16);
    ctx.fillStyle = '#8faec2';
    ctx.fillText('R', 8, cy);
    ctx.fillText('L', w - 16, cy);
    ctx.fillText(win.label, 10, h - 8);
    ctx.restore();
  }

  function drawCraniotomyCTSlice(canvas, sliceIndex, options = {}) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const z = Math.max(0, Math.min(23, Number(sliceIndex) || 0));
    const t = z / 23; // 0 = vertex / superior sagittal sinus, 1 = skull base / temporal fossa
    const win = WINDOWS[options.windowPreset] || WINDOWS.soft;
    const caseId = options.caseId || 'temporal_edh_lucid';
    const showLabels = options.showLabels !== false;
    const isHerniation = caseId === 'high_icp_herniation';
    const isSinusAdj = caseId === 'sinus_adjacent_edh';

    const shade = (huBase) => {
      const v = Math.max(0, Math.min(255, Math.round(huBase * win.gain + win.bias)));
      return `rgb(${v},${v},${v})`;
    };

    ctx.fillStyle = '#04070b';
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.52;
    const skullRx = w * (0.31 - Math.abs(t - 0.5) * 0.09);
    const skullRy = h * (0.38 - Math.abs(t - 0.5) * 0.09);

    ctx.save();
    // Scalp soft tissue envelope
    ctx.beginPath();
    ctx.ellipse(cx, cy, skullRx + 9, skullRy + 9, 0, 0, Math.PI * 2);
    ctx.fillStyle = shade(42);
    ctx.fill();

    // Cranial vault (dense white calvarium bone)
    ctx.beginPath();
    ctx.ellipse(cx, cy, skullRx + 4, skullRy + 4, 0, 0, Math.PI * 2);
    ctx.fillStyle = shade(244);
    ctx.fill();

    // Brain parenchyma (cerebral hemispheres)
    ctx.beginPath();
    ctx.ellipse(cx, cy, skullRx - 3, skullRy - 3, 0, 0, Math.PI * 2);
    ctx.fillStyle = shade(84);
    ctx.fill();

    // Subtle cortical gyri shading
    ctx.strokeStyle = shade(62);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(cx, cy, skullRx - 9, skullRy - 9, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Midline shift toward patient's LEFT (viewer RIGHT!)
    const shiftPx = isHerniation ? 16 : isSinusAdj ? 13 : 10;
    const sliceWeight = Math.sin(Math.max(0.05, Math.min(0.95, t)) * Math.PI);
    const curShift = shiftPx * sliceWeight;

    // Shifted Falx Cerebri / Interhemispheric fissure
    ctx.strokeStyle = shade(128);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx, cy - skullRy + 4);
    ctx.quadraticCurveTo(cx + curShift * 1.15, cy, cx, cy + skullRy - 4);
    ctx.stroke();

    // Lateral ventricles (right effaced/compressed, left displaced rightwards)
    if (z >= 6 && z <= 18) {
      ctx.fillStyle = shade(16);
      // Left ventricle (viewer right, dilated/trapped)
      ctx.beginPath();
      ctx.ellipse(cx + curShift + 13, cy - 3, 6.5, 22 * sliceWeight, 0.14, 0, Math.PI * 2);
      ctx.fill();
      // Right ventricle (viewer left, severely effaced by EDH mass effect)
      ctx.beginPath();
      ctx.ellipse(cx + curShift - 6, cy - 2, isHerniation ? 1.8 : 3.0, 14 * sliceWeight, -0.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Hyperdense Biconvex (Lentiform) Acute Epidural Hematoma on patient's RIGHT (viewer LEFT!)
    const edhVisible = isSinusAdj ? z >= 3 && z <= 16 : z >= 5 && z <= 20;
    const edhThickness = (isHerniation ? 29 : isSinusAdj ? 25 : 22) * sliceWeight;
    const edhCy = isSinusAdj ? cy - 16 : cy + 4;
    if (edhVisible && edhThickness > 4) {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, cy, skullRx - 3, skullRy - 3, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = shade(205); // Acute clotted blood ~65-75 HU bright hyperdense lens
      ctx.beginPath();
      ctx.ellipse(cx - skullRx + 3, edhCy, edhThickness, skullRy * 0.56 * sliceWeight, isSinusAdj ? 0.18 : 0.05, 0, Math.PI * 2);
      ctx.fill();
      // Subtle swirl sign (active MMA arterial bleeding hypodensity inside EDH)
      ctx.fillStyle = shade(132);
      ctx.beginPath();
      ctx.ellipse(cx - skullRx + edhThickness * 0.45, edhCy + 3, edhThickness * 0.22, 6, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Linear temporal skull fracture notch over right pterion (viewer left)
    ctx.strokeStyle = '#ff6b78';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(cx - skullRx - 6, edhCy - 4);
    ctx.lineTo(cx - skullRx + 2, edhCy + 2);
    ctx.stroke();

    // Superior Sagittal Sinus marker posteriorly / superiorly
    const sssX = cx;
    const sssY = cy - skullRy + 5;
    ctx.fillStyle = '#4e9aff';
    ctx.beginPath();
    ctx.arc(sssX, sssY, 4.2, 0, Math.PI * 2);
    ctx.fill();

    if (showLabels) {
      ctx.font = '600 10.5px system-ui, sans-serif';
      const annotate = (x, y, tx, ty, text, color, alignRight = false) => {
        const tw = ctx.measureText(text).width;
        const textX = alignRight ? Math.max(8, tx - tw - 4) : Math.min(w - tw - 8, tx + 4);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.fillText(text, textX, ty + 3);
      };
      annotate(cx - skullRx + 10, edhCy - 6, 8, 34, 'Biconvex Acute EDH', '#ffd17a', false);
      annotate(cx + curShift, cy + 4, w - 8, 36, `Midline Shift (${isHerniation ? '13' : isSinusAdj ? '11' : '9'}mm)`, '#ff7b89', true);
      annotate(sssX, sssY, w - 8, h - 42, 'Sup. Sagittal Sinus', '#66b5ff', true);
      annotate(cx - skullRx - 2, edhCy + 4, 8, h - 24, 'Pterion Fracture / MMA', '#8fe6d6', false);
    }

    ctx.fillStyle = '#73e4d0';
    ctx.font = '600 11px ui-monospace, monospace';
    ctx.fillText(`TRAUMATIC HEAD CT · SLICE ${String(z + 1).padStart(2, '0')}/24 · EDH`, 10, 16);
    ctx.fillStyle = '#8faec2';
    ctx.fillText('R', 8, cy);
    ctx.fillText('L', w - 16, cy);
    ctx.fillText(win.label, 10, h - 8);
    ctx.restore();
  }

  function drawCesareanUltrasoundSlice(canvas, sliceIndex, options = {}) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const z = Math.max(0, Math.min(23, Number(sliceIndex) || 0));
    const t = z / 23; // sweep from maternal fundus (0) to lower uterine segment / bladder (1)
    const win = WINDOWS[options.windowPreset] || WINDOWS.soft;
    const caseId = options.caseId || 'fetal_distress_stat';
    const showLabels = options.showLabels !== false;
    const isPrevia = caseId === 'placenta_previa_pph';
    const isRepeat = caseId === 'repeat_csection_adhesions';

    const shade = (huBase) => {
      const v = Math.max(0, Math.min(255, Math.round(huBase * win.gain + win.bias)));
      return `rgb(${v},${v},${v})`;
    };

    ctx.fillStyle = '#03060a';
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const apexY = 26;

    ctx.save();
    // Curvilinear 3.5 MHz OB Transabdominal Ultrasound Sector Fan
    ctx.beginPath();
    ctx.moveTo(cx - 46, apexY);
    ctx.arc(cx, apexY - 22, h * 0.96, 0.32 * Math.PI, 0.68 * Math.PI);
    ctx.lineTo(cx + 46, apexY);
    ctx.closePath();
    ctx.save();
    ctx.clip();

    // Maternal abdominal wall & myometrial echogenic background
    const grad = ctx.createRadialGradient(cx, apexY, 18, cx, apexY + 80, h * 0.95);
    grad.addColorStop(0, shade(82));
    grad.addColorStop(0.22, shade(62));
    grad.addColorStop(0.75, shade(40));
    grad.addColorStop(1, shade(24));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle ultrasound speckle grain arcs
    ctx.strokeStyle = 'rgba(200,220,235,0.06)';
    ctx.lineWidth = 1;
    for (let r = 36; r < h; r += 16) {
      ctx.beginPath();
      ctx.arc(cx, apexY - 12, r, 0.25 * Math.PI, 0.75 * Math.PI);
      ctx.stroke();
    }

    // Anechoic (dark black) Amniotic Fluid Cavity inside Gravid Uterus
    const cavCy = h * 0.53;
    const cavRx = w * (0.29 - Math.abs(t - 0.5) * 0.05);
    const cavRy = h * 0.27;
    ctx.fillStyle = '#090e14';
    ctx.beginPath();
    ctx.ellipse(cx, cavCy, cavRx, cavRy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = shade(118);
    ctx.lineWidth = 4.0;
    ctx.stroke();

    // Placenta (hyperechoic homogeneous crescent: covers lower os in previa, posterior-fundal otherwise)
    ctx.fillStyle = shade(146);
    if (isPrevia) {
      // Complete anterior/lower-segment placenta previa covering internal cervical os!
      ctx.beginPath();
      ctx.ellipse(cx, cavCy + cavRy - 10, cavRx * 0.82, 16, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Posterior-superior fundal placenta
      ctx.beginPath();
      ctx.ellipse(cx + 12, cavCy - cavRy + 14, cavRx * 0.68, 13, 0.14, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fetal Cephalic Vertex (echogenic cranium ring + midline falx on lower slices; trunk/spine on upper slices)
    const headX = cx - 8 + (t - 0.5) * 16;
    const headY = cavCy + 4;
    if (z >= 7 && z <= 19) {
      ctx.fillStyle = shade(52);
      ctx.beginPath();
      ctx.ellipse(headX, headY, 27, 23, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = shade(232); // Bright calvarial bone echo
      ctx.lineWidth = 3.2;
      ctx.stroke();
      // Midline cerebral echo
      ctx.strokeStyle = shade(160);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(headX - 18, headY - 4);
      ctx.lineTo(headX + 18, headY + 4);
      ctx.stroke();
    } else {
      // Fetal thorax / spine echogenic arcs
      ctx.fillStyle = shade(88);
      ctx.beginPath();
      ctx.ellipse(headX + 14, headY - 6, 22, 16, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = shade(210);
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.arc(headX + 14 + i * 6, headY - 12, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Urinary Bladder Dome anteriorly/inferiorly (higher & adherent in repeat C-section!)
    const bladX = cx - w * 0.16;
    const bladY = isRepeat ? cavCy + cavRy - 2 : cavCy + cavRy + 12;
    ctx.fillStyle = '#060a10';
    ctx.beginPath();
    ctx.ellipse(bladX, bladY, 24, isRepeat ? 13 : 11, -0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = shade(isRepeat ? 195 : 138);
    ctx.lineWidth = isRepeat ? 2.6 : 1.6;
    ctx.stroke();

    ctx.restore(); // end sector clip

    // Sector outline
    ctx.strokeStyle = 'rgba(115,228,208,0.28)';
    ctx.lineWidth = 1;
    ctx.stroke();

    if (showLabels) {
      ctx.font = '600 10.5px system-ui, sans-serif';
      const annotate = (x, y, tx, ty, text, color, alignRight = false) => {
        const tw = ctx.measureText(text).width;
        const textX = alignRight ? Math.max(8, tx - tw - 4) : Math.min(w - tw - 8, tx + 4);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.fillText(text, textX, ty + 3);
      };
      annotate(headX - 8, headY - 12, 8, 42, 'Fetal Vertex (BPD)', '#8fe6d6', false);
      annotate(
        cx + 12,
        isPrevia ? cavCy + cavRy - 10 : cavCy - cavRy + 14,
        w - 8,
        44,
        isPrevia ? 'Complete Placenta Previa' : 'Fundal Placenta',
        isPrevia ? '#ff7b89' : '#ffd17a',
        true
      );
      annotate(bladX, bladY, 8, h - 24, isRepeat ? 'Adherent Bladder Dome' : 'Bladder Reflection', '#66b5ff', false);
      annotate(cx + 28, cavCy + 26, w - 8, h - 24, 'Lower Uterine Segment', '#c9dfee', true);
    }

    ctx.fillStyle = '#73e4d0';
    ctx.font = '600 11px ui-monospace, monospace';
    ctx.fillText(`OB ULTRASOUND 3.5 MHz · PLANE ${String(z + 1).padStart(2, '0')}/24 · OB/GYN`, 10, 16);
    ctx.fillStyle = '#8faec2';
    ctx.fillText(win.label, 10, h - 8);
    ctx.restore();
  }

  function drawFemurFluoroscopySlice(canvas, sliceIndex, options = {}) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const z = Math.max(0, Math.min(23, Number(sliceIndex) || 0));
    const win = WINDOWS[options.windowPreset] || WINDOWS.soft;
    const caseId = options.caseId || 'midshaft_transverse_femur';
    const showLabels = options.showLabels !== false;

    const shade = (huBase) => {
      const v = Math.max(0, Math.min(255, Math.round(huBase * win.gain + win.bias)));
      return `rgb(${v},${v},${v})`;
    };

    ctx.fillStyle = '#03060a';
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.53;
    const r = Math.min(w, h) * 0.43;
    const isLateral = z >= 12;
    const isSubtroch = caseId === 'subtrochanteric_proximal_femur';
    const isComminuted = caseId === 'comminuted_polytrauma_femur';

    ctx.save();
    // Circular C-Arm Image Intensifier Field-of-View
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#0e161f';
    ctx.fill();
    ctx.save();
    ctx.clip();

    // Soft-tissue thigh envelope
    ctx.fillStyle = shade(48);
    ctx.fillRect(cx - r, cy - 52, r * 2, 104);

    // Proximal Femur Fragment (Left -> Fracture line)
    const fxX = isSubtroch ? cx - 34 : cx - 4;
    const varusOffset = isSubtroch ? -14 : -9;

    // Femoral Head, Neck & Greater Trochanter on Left
    ctx.fillStyle = shade(225);
    ctx.beginPath();
    ctx.arc(cx - r + 24, cy - 22, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = shade(235);
    ctx.lineWidth = 18;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - r + 26, cy - 20);
    ctx.lineTo(cx - r + 52, cy - 4);
    ctx.stroke();

    // Proximal cortical shaft (bright white bone cortices + darker medullary canal)
    ctx.fillStyle = shade(232);
    ctx.fillRect(cx - r + 42, cy - 16 + varusOffset * 0.35, fxX - (cx - r + 42), 26);
    ctx.fillStyle = shade(105);
    ctx.fillRect(cx - r + 48, cy - 9 + varusOffset * 0.35, fxX - (cx - r + 48), 12);

    // Distal Femoral Shaft Fragment (displaced inferiorly/varus & shortened pre-op)
    const distStart = fxX + 8;
    const distY = cy - 16 - varusOffset * 0.65;
    ctx.fillStyle = shade(232);
    ctx.fillRect(distStart, distY, cx + r - 18 - distStart, 26);
    ctx.fillStyle = shade(105);
    ctx.fillRect(distStart, distY + 7, cx + r - 24 - distStart, 12);

    // Butterfly comminuted fragment in Winquist III case
    if (isComminuted) {
      ctx.fillStyle = shade(218);
      ctx.beginPath();
      ctx.moveTo(fxX - 8, cy + 12);
      ctx.lineTo(fxX + 18, cy + 20);
      ctx.lineTo(fxX + 10, cy + 32);
      ctx.lineTo(fxX - 12, cy + 24);
      ctx.closePath();
      ctx.fill();
    }

    // Radiolucent fracture gap line (jagged dark cortical break)
    ctx.strokeStyle = '#ff6d7a';
    ctx.lineWidth = 2.0;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(fxX + 2, cy - 28);
    ctx.lineTo(fxX + 6, cy + 34);
    ctx.stroke();
    ctx.setLineDash([]);

    // Planned ideal intramedullary nail axis (subtle mint centerline)
    ctx.strokeStyle = 'rgba(96,242,214,0.65)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(cx - r + 44, cy - 3);
    ctx.lineTo(cx + r - 16, cy - 3);
    ctx.stroke();
    ctx.setLineDash([]);

    // C-Arm Crosshair Reticle
    ctx.strokeStyle = 'rgba(130,210,245,0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - r, cy);
    ctx.lineTo(cx + r, cy);
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx, cy + r);
    ctx.stroke();

    ctx.restore(); // end C-Arm circular clip

    // C-Arm collimator ring
    ctx.strokeStyle = 'rgba(115,228,208,0.42)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    if (showLabels) {
      ctx.font = '600 10.5px system-ui, sans-serif';
      const annotate = (x, y, tx, ty, text, color, alignRight = false) => {
        const tw = ctx.measureText(text).width;
        const textX = alignRight ? Math.max(8, tx - tw - 4) : Math.min(w - tw - 8, tx + 4);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.fillText(text, textX, ty + 3);
      };
      annotate(cx - r + 48, cy - 16, 8, 38, 'Trochanteric Entry', '#60f2d6', false);
      annotate(fxX + 4, cy - 12, w - 8, 40, isComminuted ? 'Winquist III Fracture' : isSubtroch ? 'Subtrochanteric Fx' : 'AO 32-A3 Fracture', '#ff7b89', true);
      annotate(cx - 8, cy + 36, 8, h - 24, 'Medial Femoral NV Zone', '#ffd17a', false);
      annotate(cx + 42, distY + 13, w - 8, h - 24, 'IM Canal (12 mm)', '#8eb6d8', true);
    }

    ctx.fillStyle = '#73e4d0';
    ctx.font = '600 11px ui-monospace, monospace';
    ctx.fillText(`C-ARM FLUOROSCOPY · ${isLateral ? 'LATERAL' : 'AP VIEW'} · FRAME ${String(z + 1).padStart(2, '0')}/24`, 10, 16);
    ctx.fillStyle = '#8faec2';
    ctx.fillText(win.label, 10, h - 8);
    ctx.restore();
  }

  function drawCoronaryAngiogramSlice(canvas, sliceIndex, options = {}) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const z = Math.max(0, Math.min(23, Number(sliceIndex) || 0));
    const win = WINDOWS[options.windowPreset] || WINDOWS.soft;
    const caseId = options.caseId || 'proximal_lad_stenosis';
    const showLabels = options.showLabels !== false;

    const shade = (huBase) => {
      const v = Math.max(0, Math.min(255, Math.round(huBase * win.gain + win.bias)));
      return `rgb(${v},${v},${v})`;
    };

    ctx.fillStyle = '#04080e';
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.53;
    const r = Math.min(w, h) * 0.43;
    const isLm = caseId === 'left_main_triple_vessel';
    const isCalc = caseId === 'calcified_intramyocardial_lad';
    const cardiacBeat = Math.sin((z / 24) * Math.PI * 4) * 3.5;

    ctx.save();
    // Circular Cath-Lab Image Intensifier Frame
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = shade(145);
    ctx.fill();
    ctx.save();
    ctx.clip();

    // Cardiac silhouette shadow (subtle radiographic grey density)
    ctx.fillStyle = shade(118);
    ctx.beginPath();
    ctx.ellipse(cx + 8, cy + 12 + cardiacBeat * 0.4, r * 0.72, r * 0.64, -0.25, 0, Math.PI * 2);
    ctx.fill();

    // Judkins Left (JL4) Catheter entering Left Main Ostium from superior-right
    ctx.strokeStyle = '#1b2632';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx + 28, cy - r);
    ctx.quadraticCurveTo(cx + 16, cy - 42, cx - 2, cy - 36);
    ctx.stroke();

    // Left Main Coronary Artery (dark iodinated contrast on bright angiogram background!)
    ctx.strokeStyle = '#141e28';
    ctx.lineWidth = isLm ? 3.2 : 6.2;
    ctx.beginPath();
    ctx.moveTo(cx - 2, cy - 36);
    ctx.lineTo(cx - 18, cy - 26);
    ctx.stroke();

    // Left Circumflex (LCx) coursing right-inferiorly
    ctx.strokeStyle = '#1d2b38';
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.moveTo(cx - 18, cy - 26);
    ctx.quadraticCurveTo(cx + 22, cy - 10, cx + 44, cy + 48);
    ctx.stroke();

    // Left Anterior Descending (LAD) Artery coursing toward apex (focal critical stenosis!)
    ctx.strokeStyle = '#101820';
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(cx - 18, cy - 26);
    ctx.lineTo(cx - 22, cy - 10);
    ctx.stroke();

    // Critical 90% Stenotic Pinch Segment (highlighted by crimson pulse bracket)
    ctx.strokeStyle = '#101820';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(cx - 22, cy - 10);
    ctx.lineTo(cx - 20, cy + 4);
    ctx.stroke();

    // Distal LAD target segment (bright turquoise planned LIMA graft landing zone)
    ctx.strokeStyle = '#182430';
    ctx.lineWidth = isCalc ? 2.8 : 3.8;
    ctx.beginPath();
    ctx.moveTo(cx - 20, cy + 4);
    ctx.quadraticCurveTo(cx - 12 + cardiacBeat * 0.5, cy + 38, cx + 8, cy + 72);
    ctx.stroke();

    // 1st Diagonal Branch (D1) branching laterally
    ctx.strokeStyle = '#243444';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(cx - 20, cy + 12);
    ctx.quadraticCurveTo(cx + 6, cy + 26, cx + 32, cy + 46);
    ctx.stroke();

    // Red circle highlighting critical LAD / Left Main stenosis
    const stenX = isLm ? cx - 10 : cx - 21;
    const stenY = isLm ? cy - 31 : cy - 3;
    ctx.strokeStyle = '#ff4b5c';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(stenX, stenY, 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Planned LIMA-to-LAD pedicle graft trajectory (mint dashed curve from superior-left)
    ctx.strokeStyle = '#0ea58a';
    ctx.lineWidth = 2.0;
    ctx.setLineDash([5, 3]);
    ctx.beginPath();
    ctx.moveTo(cx - 56, cy - 68);
    ctx.quadraticCurveTo(cx - 46, cy - 8, cx - 16, cy + 28);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore(); // end circular clip

    ctx.strokeStyle = 'rgba(115,228,208,0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    if (showLabels) {
      ctx.font = '600 10.5px system-ui, sans-serif';
      const annotate = (x, y, tx, ty, text, color, alignRight = false) => {
        const tw = ctx.measureText(text).width;
        const textX = alignRight ? Math.max(8, tx - tw - 4) : Math.min(w - tw - 8, tx + 4);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.fillText(text, textX, ty + 3);
      };
      annotate(cx - 46, cy - 36, 8, 38, 'Planned LIMA Graft', '#57f2d6', false);
      annotate(stenX + 10, stenY, w - 8, 40, isLm ? '80% Left Main + LAD' : isCalc ? 'Calcified Mid-LAD' : '90% Prox. LAD Stenosis', '#ff7b89', true);
      annotate(cx - 16, cy + 32, 8, h - 24, 'LAD Anastomosis Target', '#66e8d4', false);
      annotate(cx + 22, cy + 36, w - 8, h - 24, 'D1 / LV Free Wall', '#ffd17a', true);
    }

    ctx.fillStyle = '#73e4d0';
    ctx.font = '600 11px ui-monospace, monospace';
    ctx.fillText(`CORONARY ANGIOGRAM · LAO CRANIAL · CINE ${String(z + 1).padStart(2, '0')}/24`, 10, 16);
    ctx.fillStyle = '#8faec2';
    ctx.fillText(win.label, 10, h - 8);
    ctx.restore();
  }

  /** Zero-dependency DICOM Part 10 Little-Endian uncompressed grayscale slice parser. */
  function parseDicomSlice(arrayBuffer) {
    if (!arrayBuffer || arrayBuffer.byteLength < 136) {
      return { ok: false, error: 'File too small to be a valid DICOM Part 10 slice.' };
    }
    const bytes = new Uint8Array(arrayBuffer);
    const dv = new DataView(arrayBuffer);
    const magic = String.fromCharCode(bytes[128], bytes[129], bytes[130], bytes[131]);
    let offset = magic === 'DICM' ? 132 : 0;

    let rows = 0;
    let cols = 0;
    let bitsAllocated = 16;
    let pixelRep = 0;
    let windowCenter = 40;
    let windowWidth = 400;
    let rescaleSlope = 1;
    let rescaleIntercept = 0;
    let modality = 'CT';
    let patientName = 'ANONYMIZED';
    let pixelOffset = -1;
    let pixelLen = 0;

    const EXPLICIT_LONG_VRS = new Set(['OB', 'OD', 'OF', 'OL', 'OW', 'SQ', 'UC', 'UN', 'UR', 'UT']);
    const VALID_VRS = new Set([
      'AE', 'AS', 'AT', 'CS', 'DA', 'DS', 'DT', 'FL', 'FD', 'IS', 'LO', 'LT',
      'OB', 'OD', 'OF', 'OL', 'OW', 'PN', 'SH', 'SL', 'SQ', 'SS', 'ST', 'TM',
      'UC', 'UI', 'UL', 'UN', 'UR', 'US', 'UT',
    ]);

    const readStr = (start, len) => {
      let s = '';
      const end = Math.min(bytes.length, start + len);
      for (let i = start; i < end; i++) {
        if (bytes[i] === 0) break;
        s += String.fromCharCode(bytes[i]);
      }
      return s.trim();
    };

    let guard = 0;
    while (offset + 8 <= bytes.length && guard++ < 4096) {
      const group = dv.getUint16(offset, true);
      const elem = dv.getUint16(offset + 2, true);
      const vrCandidate = String.fromCharCode(bytes[offset + 4], bytes[offset + 5]);
      let vl = 0;
      let valStart = offset + 8;

      if (VALID_VRS.has(vrCandidate)) {
        if (EXPLICIT_LONG_VRS.has(vrCandidate)) {
          if (offset + 12 > bytes.length) break;
          vl = dv.getUint32(offset + 8, true);
          valStart = offset + 12;
        } else {
          vl = dv.getUint16(offset + 6, true);
          valStart = offset + 8;
        }
      } else {
        // Implicit VR Little Endian
        vl = dv.getUint32(offset + 4, true);
        valStart = offset + 8;
      }

      if (vl === 0xffffffff) break; // Encapsulated / undefined length sequences not decoded in pure-JS fallback
      if (valStart + vl > bytes.length) break;

      if (group === 0x0028 && elem === 0x0010 && vl >= 2) rows = dv.getUint16(valStart, true);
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
      } else if (group === 0x0008 && elem === 0x0060) {
        modality = readStr(valStart, vl) || modality;
      } else if (group === 0x0010 && elem === 0x0010) {
        patientName = readStr(valStart, vl) || patientName;
      } else if (group === 0x7fe0 && elem === 0x0010) {
        pixelOffset = valStart;
        pixelLen = vl;
        break;
      }
      offset = valStart + vl;
    }

    if (!rows || !cols || pixelOffset < 0) {
      return { ok: false, error: 'Missing uncompressed PixelData (7FE0,0010) or Rows/Columns tags.' };
    }
    const count = rows * cols;
    const pixels = new Float32Array(count);
    if (bitsAllocated === 8 && pixelLen >= count) {
      for (let i = 0; i < count; i++) {
        pixels[i] = bytes[pixelOffset + i] * rescaleSlope + rescaleIntercept;
      }
    } else if (bitsAllocated === 16 && pixelLen >= count * 2) {
      for (let i = 0; i < count; i++) {
        const raw = pixelRep === 1 ? dv.getInt16(pixelOffset + i * 2, true) : dv.getUint16(pixelOffset + i * 2, true);
        pixels[i] = raw * rescaleSlope + rescaleIntercept;
      }
    } else {
      return { ok: false, error: `Unsupported BitsAllocated=${bitsAllocated} or truncated PixelData.` };
    }

    return {
      ok: true,
      rows,
      cols,
      bitsAllocated,
      modality,
      patientName,
      windowCenter,
      windowWidth,
      pixels,
    };
  }

  function drawDicomSlice(canvas, dicom, options = {}) {
    if (!canvas || !dicom?.ok) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const winKey = options.windowPreset || 'soft';
    const win = WINDOWS[winKey] || { width: dicom.windowWidth, level: dicom.windowCenter, label: `DICOM W${Math.round(dicom.windowWidth)}/L${Math.round(dicom.windowCenter)}` };
    const ww = Math.max(1, winKey === 'soft' && dicom.windowWidth ? dicom.windowWidth : win.width);
    const wl = winKey === 'soft' && Number.isFinite(dicom.windowCenter) ? dicom.windowCenter : win.level;

    ctx.fillStyle = '#04080e';
    ctx.fillRect(0, 0, w, h);

    const img = ctx.createImageData(w, h);
    const data = img.data;
    const lo = wl - ww * 0.5;
    for (let py = 0; py < h; py++) {
      const sy = Math.min(dicom.rows - 1, Math.floor((py / h) * dicom.rows));
      for (let px = 0; px < w; px++) {
        const sx = Math.min(dicom.cols - 1, Math.floor((px / w) * dicom.cols));
        const hu = dicom.pixels[sy * dicom.cols + sx];
        const norm = Math.max(0, Math.min(1, (hu - lo) / ww));
        const g = Math.round(norm * 255);
        const k = 4 * (py * w + px);
        data[k] = g;
        data[k + 1] = g;
        data[k + 2] = g;
        data[k + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    if (options.showLabels !== false) {
      ctx.fillStyle = '#65f2d6';
      ctx.font = '700 10px ui-monospace, monospace';
      ctx.fillText(`IMPORTED DICOM · ${dicom.modality} (${dicom.cols}×${dicom.rows})`, 10, 15);
      ctx.fillStyle = '#a8cbe0';
      ctx.fillText(`PT: ${dicom.patientName.slice(0, 22)} · W${Math.round(ww)}/L${Math.round(wl)}`, 10, h - 8);
    }
  }

  function drawMprCoronalSagittal(canvas, sliceIndex, options = {}) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const plane = options.plane === 'sagittal' ? 'sagittal' : 'coronal';
    const proc = options.procedureType || 'cholecystectomy';
    const win = WINDOWS[options.windowPreset] || WINDOWS.soft;
    const frac = Math.max(0, Math.min(1, (Number(sliceIndex) || 11) / 23));

    ctx.fillStyle = '#050b12';
    ctx.fillRect(0, 0, w, h);

    // Body silhouette contour (Coronal = AP front view; Sagittal = lateral profile)
    ctx.save();
    ctx.fillStyle = '#25313d';
    ctx.beginPath();
    if (plane === 'coronal') {
      ctx.ellipse(w * 0.5, h * 0.52, w * 0.34, h * 0.44, 0, 0, Math.PI * 2);
    } else {
      ctx.ellipse(w * 0.5, h * 0.52, w * 0.24, h * 0.44, 0, 0, Math.PI * 2);
    }
    ctx.fill();

    // Vertebral column & rib / skull / pelvic landmarks
    ctx.fillStyle = '#b9c8d6';
    const spineX = plane === 'coronal' ? w * 0.5 : w * 0.62;
    for (let i = 0; i < 11; i++) {
      const vy = h * 0.16 + i * (h * 0.068);
      ctx.fillRect(spineX - 7, vy, 14, 10);
    }
    if (plane === 'coronal') {
      // Bilateral lung fields + diaphragm + liver + target highlight
      ctx.fillStyle = '#0b141e';
      ctx.beginPath();
      ctx.ellipse(w * 0.38, h * 0.34, 24, 34, 0, 0, Math.PI * 2);
      ctx.ellipse(w * 0.62, h * 0.34, 24, 34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#536270';
      ctx.beginPath();
      ctx.ellipse(w * 0.41, h * 0.56, 28, 18, -0.15, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Sagittal sternum, diaphragm dome, heart, bowel silhouette
      ctx.fillStyle = '#9aaab8';
      ctx.fillRect(w * 0.34, h * 0.22, 6, 54);
      ctx.fillStyle = '#4f5e6c';
      ctx.beginPath();
      ctx.ellipse(w * 0.46, h * 0.44, 22, 16, 0.2, 0, Math.PI * 2);
      ctx.ellipse(w * 0.46, h * 0.66, 24, 28, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Target anatomical crosshair modulated by procedure & slice
    const procYMap = {
      craniotomy: 0.16,
      cricothyroidotomy: 0.24,
      cabg: 0.38,
      thoracostomy: 0.42,
      cholecystectomy: 0.54,
      gastrectomy: 0.52,
      colectomy: 0.62,
      appendectomy: 0.68,
      cesarean: 0.74,
      hernia: 0.78,
      vascular: 0.82,
      orthopedics: 0.86,
    };
    const tx = plane === 'coronal' ? w * (0.42 + (frac - 0.5) * 0.16) : w * (0.45 + (frac - 0.5) * 0.14);
    const ty = h * (procYMap[proc] || 0.54);

    ctx.strokeStyle = 'rgba(77, 232, 207, 0.68)';
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(16, ty);
    ctx.lineTo(w - 16, ty);
    ctx.moveTo(tx, 22);
    ctx.lineTo(tx, h - 18);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = '#ffbe55';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(tx, ty, 11, 0, Math.PI * 2);
    ctx.stroke();

    if (options.showLabels !== false) {
      ctx.fillStyle = '#65f2d6';
      ctx.font = '700 10px ui-monospace, monospace';
      ctx.fillText(`MPR ${plane.toUpperCase()} · ${proc.toUpperCase()} · SLICE ${sliceIndex + 1}/24`, 10, 15);
      ctx.fillStyle = '#ffcf70';
      ctx.fillText(plane === 'coronal' ? 'S' : 'S', w * 0.5 - 3, 28);
      ctx.fillText(plane === 'coronal' ? 'R' : 'A', 10, h * 0.5);
      ctx.fillText(plane === 'coronal' ? 'L' : 'P', w - 18, h * 0.5);
      ctx.fillStyle = '#9bb6c9';
      ctx.fillText(`${win.label} · Target Crosshair`, 10, h - 8);
    }
    ctx.restore();
  }

  function renderSlice(canvas, sliceIndex, options = {}) {
    if (!canvas) return;
    if (options.dicom && options.dicom.ok) {
      return drawDicomSlice(canvas, options.dicom, options);
    }
    if (options.plane === 'coronal' || options.plane === 'sagittal') {
      return drawMprCoronalSagittal(canvas, sliceIndex, options);
    }
    if (options.procedureType === 'appendectomy') {
      return drawRLQCTSlice(canvas, sliceIndex, options);
    }
    if (options.procedureType === 'vascular') {
      return drawVascularCTASlice(canvas, sliceIndex, options);
    }
    if (options.procedureType === 'hernia') {
      return drawHerniaCTSlice(canvas, sliceIndex, options);
    }
    if (options.procedureType === 'thoracostomy') {
      return drawThoracostomyCTSlice(canvas, sliceIndex, options);
    }
    if (options.procedureType === 'gastrectomy') {
      return drawGastrectomyCTSlice(canvas, sliceIndex, options);
    }
    if (options.procedureType === 'cricothyroidotomy') {
      return drawCricothyroidotomyCTSlice(canvas, sliceIndex, options);
    }
    if (options.procedureType === 'colectomy') {
      return drawColectomyCTSlice(canvas, sliceIndex, options);
    }
    if (options.procedureType === 'craniotomy') {
      return drawCraniotomyCTSlice(canvas, sliceIndex, options);
    }
    if (options.procedureType === 'cesarean') {
      return drawCesareanUltrasoundSlice(canvas, sliceIndex, options);
    }
    if (options.procedureType === 'orthopedics') {
      return drawFemurFluoroscopySlice(canvas, sliceIndex, options);
    }
    if (options.procedureType === 'cabg') {
      return drawCoronaryAngiogramSlice(canvas, sliceIndex, options);
    }
    return drawCTSlice(canvas, sliceIndex, options);
  }

  const api = {
    WINDOWS,
    drawCTSlice: renderSlice,
    parseDicomSlice,
    drawDicomSlice,
    drawMprCoronalSagittal,
    drawRLQCTSlice,
    drawVascularCTASlice,
    drawHerniaCTSlice,
    drawThoracostomyCTSlice,
    drawGastrectomyCTSlice,
    drawCricothyroidotomyCTSlice,
    drawColectomyCTSlice,
    drawCraniotomyCTSlice,
    drawCesareanUltrasoundSlice,
    drawFemurFluoroscopySlice,
    drawCoronaryAngiogramSlice,
  };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.OmegaCT = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
