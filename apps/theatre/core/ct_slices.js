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
    ctx.fillText(`AXIAL CT · SLICE ${String(z + 1).padStart(2, '0')}/24 · Z=${(-40 - z * 5).toFixed(0)} mm`, 10, 16);
    ctx.fillStyle = '#8faec2';
    ctx.fillText('R', 8, cy);
    ctx.fillText('L', w - 16, cy);
    ctx.fillText(win.label, 10, h - 8);
    ctx.restore();
  }

  const api = { WINDOWS, drawCTSlice };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.OmegaCT = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
