// Omega Virtual OT 8.0 — 3D Z-Depth Layer Mechanics, Laparoscopic Fulcrum Kinematics,
// Pharmacokinetic Anesthesia/Ventilator Engine, Complication Cascades, Freehand Incision/Suture Grader
// & Visual Case Authoring Validator.
(function (root) {
  'use strict';

  function classifyTissueDepth(depthMm) {
    const d = Number(depthMm) || 0;
    if (d < 0) return { layer: 'Above Surface (Air)', safe: true, resistance: 0.0, zone: 'air' };
    if (d < 3) return { layer: 'Epidermis & Dermis', safe: true, resistance: 0.25, zone: 'skin' };
    if (d < 6) return { layer: 'Subcutaneous Adipose', safe: true, resistance: 0.35, zone: 'subcutis' };
    if (d < 9) return { layer: 'Muscle & Deep Fascia', safe: true, resistance: 0.62, zone: 'fascia' };
    if (d <= 10.2) return { layer: 'Target Cavity / Operative Plane', safe: true, resistance: 0.45, zone: 'cavity' };
    return { layer: 'Deep Hazard Plunge (>10 mm)', safe: false, resistance: 0.92, zone: 'hazard' };
  }

  function applyFulcrumMapping(rawX, rawY, enabled, pivot = [0, 0]) {
    if (!enabled) return [rawX, rawY];
    const px = pivot[0] || 0;
    const py = pivot[1] || 0;
    const invX = Math.max(-24, Math.min(24, px - (rawX - px)));
    const invY = Math.max(-18, Math.min(18, py - (rawY - py)));
    return [invX, invY];
  }

  class AnesthesiaPKEngine {
    constructor() {
      this.reset();
    }

    reset() {
      this.fio2Pct = 50;
      this.peepCmH2O = 5;
      this.sevoMac = 1.0;
      this.hbGdL = 13.0;
      this.tempC = 36.8;
      this.pressorPlasma = 0; // decays exponentially (t1/2 ~ 45s)
      this.crystalloidMl = 0;
      this.prbcUnits = 0;
      this.txaActive = false;
      this.dantroleneGiven = false;
      this.activeComplication = null; // null | 'aberrant_anatomy' | 'malignant_hyperthermia' | 'co2_embolism' | 'open_conversion'
      this.convertedToOpen = false;
      this.log = [];
    }

    setVentilator({ fio2Pct, peepCmH2O, sevoMac }) {
      if (fio2Pct !== undefined) this.fio2Pct = Math.max(21, Math.min(100, Number(fio2Pct) || 50));
      if (peepCmH2O !== undefined) this.peepCmH2O = Math.max(0, Math.min(16, Number(peepCmH2O) || 5));
      if (sevoMac !== undefined) this.sevoMac = Math.max(0, Math.min(2.2, Number(sevoMac) || 0));
    }

    administer(drugId, sim) {
      if (!sim || !sim.vitals) return { ok: false, message: 'No active simulation' };
      if (drugId === 'bolus') {
        this.crystalloidMl += 500;
        sim.vitals.sys = Math.min(148, Math.round((sim.vitals.sys || 110) + 8));
        sim.vitals.dia = Math.min(92, Math.round((sim.vitals.dia || 68) + 4));
        sim.vitals.hr = Math.max(58, Math.round((sim.vitals.hr || 82) - 4));
        this.hbGdL = Math.max(6.0, Number((this.hbGdL - 0.25).toFixed(1)));
        const msg = `500 mL LR Bolus (Total ${this.crystalloidMl} mL) · Hb ${this.hbGdL} g/dL`;
        this.log.push(msg);
        return { ok: true, message: msg };
      }
      if (drugId === 'txa') {
        this.txaActive = true;
        if (sim.bleed && !sim.bleed.controlled && typeof sim.bleed.rateMlPerSec === 'number') {
          sim.bleed.rateMlPerSec = Math.max(1.5, Number((sim.bleed.rateMlPerSec * 0.65).toFixed(2)));
        }
        const msg = 'IV Tranexamic Acid (TXA) 1 g infused (-35% bleed rate)';
        this.log.push(msg);
        return { ok: true, message: msg };
      }
      if (drugId === 'pressor') {
        this.pressorPlasma = Math.min(3.0, this.pressorPlasma + 1.0);
        sim.vitals.sys = Math.min(160, Math.round((sim.vitals.sys || 110) + 14));
        sim.vitals.dia = Math.min(98, Math.round((sim.vitals.dia || 68) + 8));
        sim.vitals.hr = Math.max(52, Math.round((sim.vitals.hr || 82) - 5));
        const msg = `Phenylephrine 100 µg IV (plasma ${this.pressorPlasma.toFixed(1)}× · t½ 45s)`;
        this.log.push(msg);
        return { ok: true, message: msg };
      }
      if (drugId === 'prbc') {
        this.prbcUnits += 1;
        this.hbGdL = Math.min(15.5, Number((this.hbGdL + 1.1).toFixed(1)));
        sim.vitals.sys = Math.min(150, Math.round((sim.vitals.sys || 105) + 12));
        sim.vitals.dia = Math.min(92, Math.round((sim.vitals.dia || 64) + 6));
        sim.vitals.spo2 = Math.min(100, (sim.vitals.spo2 || 96) + 2);
        const msg = `Transfused 1U Cross-Matched PRBC (#${this.prbcUnits}) · Hb ${this.hbGdL} g/dL`;
        this.log.push(msg);
        return { ok: true, message: msg };
      }
      if (drugId === 'dantrolene') {
        this.dantroleneGiven = true;
        this.sevoMac = 0;
        this.fio2Pct = 100;
        if (this.activeComplication === 'malignant_hyperthermia') {
          this.activeComplication = null;
          this.tempC = Math.max(37.2, Number((this.tempC - 1.2).toFixed(1)));
          sim.vitals.etco2 = Math.max(36, Math.round((sim.vitals.etco2 || 62) - 22));
          sim.vitals.hr = Math.max(76, Math.round((sim.vitals.hr || 128) - 34));
        }
        const msg = 'IV Dantrolene 2.5 mg/kg given + Sevoflurane OFF + 100% FiO₂ — MH Crisis Reversing!';
        this.log.push(msg);
        return { ok: true, message: msg };
      }
      return { ok: false, message: `Unknown drug: ${drugId}` };
    }

    triggerComplication(type, sim) {
      if (!sim || !sim.vitals) return { ok: false, message: 'No active simulation' };
      if (type === 'aberrant_anatomy') {
        this.activeComplication = 'aberrant_anatomy';
        const msg = 'ABERRANT ANATOMY ALERT: Variant arterial branch / accessory duct identified — verify anatomy before clipping/cutting!';
        this.log.push(msg);
        return { ok: true, level: 'warn', message: msg };
      }
      if (type === 'malignant_hyperthermia') {
        this.activeComplication = 'malignant_hyperthermia';
        this.dantroleneGiven = false;
        this.tempC = 39.4;
        sim.vitals.etco2 = Math.min(78, Math.round((sim.vitals.etco2 || 38) + 26));
        sim.vitals.hr = Math.min(148, Math.round((sim.vitals.hr || 80) + 46));
        const msg = 'CRISIS: MALIGNANT HYPERTHERMIA! EtCO₂ surging, Temp 39.4°C, Tachycardia — Stop Sevoflurane, 100% FiO₂ & give IV Dantrolene!';
        this.log.push(msg);
        return { ok: true, level: 'high', message: msg };
      }
      if (type === 'co2_embolism') {
        this.activeComplication = 'co2_embolism';
        sim.vitals.etco2 = Math.max(14, Math.round((sim.vitals.etco2 || 36) - 18));
        sim.vitals.sys = Math.max(66, Math.round((sim.vitals.sys || 114) - 34));
        sim.vitals.spo2 = Math.max(82, Math.round((sim.vitals.spo2 || 98) - 11));
        const msg = 'CRISIS: VENOUS CO₂ EMBOLISM! Sudden EtCO₂ drop + hypotension — Desufflate, 100% FiO₂, LR Bolus & Phenylephrine!';
        this.log.push(msg);
        return { ok: true, level: 'high', message: msg };
      }
      if (type === 'convert_open') {
        this.convertedToOpen = true;
        this.activeComplication = 'open_conversion';
        if (typeof sim.vitals.insufflationMmHg === 'number') sim.vitals.insufflationMmHg = 0;
        const msg = 'CONVERSION TO OPEN LAPAROTOMY: Pneumoperitoneum released for direct open exposure & vascular control.';
        this.log.push(msg);
        return { ok: true, level: 'warn', message: msg };
      }
      return { ok: false, message: `Unknown complication: ${type}` };
    }

    step(dt, sim) {
      if (!sim || !sim.vitals || dt <= 0) return;
      // Exponential phenylephrine decay (t1/2 = 45s)
      if (this.pressorPlasma > 0.01) {
        const decay = Math.pow(0.5, dt / 45);
        const lost = this.pressorPlasma * (1 - decay);
        this.pressorPlasma *= decay;
        sim.vitals.sys = Math.max(68, sim.vitals.sys - lost * 9.5);
      }
      // Volatile anesthetic vasodilation above 1.2 MAC
      if (this.sevoMac > 1.2) {
        sim.vitals.sys = Math.max(72, sim.vitals.sys - (this.sevoMac - 1.2) * dt * 1.4);
      }
      // Oxygenation support from FiO2 & PEEP
      const oxyDrive = (this.fio2Pct - 40) * 0.015 + (this.peepCmH2O - 5) * 0.04;
      if (oxyDrive > 0 && sim.vitals.spo2 < 100) {
        sim.vitals.spo2 = Math.min(100, sim.vitals.spo2 + oxyDrive * dt * 1.2);
      }
      // Active MH escalation if untreated
      if (this.activeComplication === 'malignant_hyperthermia' && !this.dantroleneGiven) {
        this.tempC = Math.min(41.5, Number((this.tempC + dt * 0.04).toFixed(2)));
        sim.vitals.etco2 = Math.min(86, sim.vitals.etco2 + dt * 0.45);
        sim.vitals.hr = Math.min(158, sim.vitals.hr + dt * 0.4);
      }
      // Blood loss drops Hemoglobin realistically
      const ebl = Number(sim.vitals.eblMl || 0);
      const expectedHb = Math.max(5.5, 13.0 - ebl / 380 + this.prbcUnits * 1.1 - this.crystalloidMl / 2200);
      this.hbGdL = Number(expectedHb.toFixed(1));
      sim.vitals.map = Math.round((sim.vitals.sys + 2 * sim.vitals.dia) / 3);
    }
  }

  /** Grade continuous freehand scalpel incision path along Langer's line. */
  function evaluateFreehandIncision(points, targetLine = { x0: 70, x1: 450, y: 120, targetDepthMm: 5.5 }) {
    const pts = Array.isArray(points) ? points : [];
    if (pts.length < 6) {
      return {
        score: 0,
        rmseMm: 99,
        coveragePct: 0,
        depthConsistencyPct: 0,
        smoothPct: 0,
        grade: 'Incomplete',
        feedback: ['Draw a continuous smooth scalpel stroke across the full marked Langer line.'],
      };
    }

    const pxPerMm = 4.0;
    let sqErrSum = 0;
    let minX = Infinity;
    let maxX = -Infinity;
    let depthErrSum = 0;
    let jaggedCount = 0;

    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const errMm = Math.abs(p.y - targetLine.y) / pxPerMm;
      sqErrSum += errMm * errMm;
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      const dMm = Number.isFinite(p.depthMm) ? p.depthMm : targetLine.targetDepthMm;
      depthErrSum += Math.abs(dMm - targetLine.targetDepthMm);
      if (i >= 2) {
        const dy1 = pts[i - 1].y - pts[i - 2].y;
        const dy2 = p.y - pts[i - 1].y;
        if (dy1 * dy2 < -6) jaggedCount++;
      }
    }

    const rmseMm = Number(Math.sqrt(sqErrSum / pts.length).toFixed(2));
    const targetSpan = Math.max(1, targetLine.x1 - targetLine.x0);
    const coveredSpan = Math.max(0, Math.min(targetLine.x1, maxX) - Math.max(targetLine.x0, minX));
    const coveragePct = Math.round((coveredSpan / targetSpan) * 100);
    const meanDepthErr = depthErrSum / pts.length;
    const depthConsistencyPct = Math.max(0, Math.min(100, Math.round(100 - meanDepthErr * 18)));
    const smoothPct = Math.max(0, Math.min(100, Math.round(100 - (jaggedCount / pts.length) * 260)));

    const accuracyScore = Math.max(0, 100 - rmseMm * 14);
    const score = Math.max(
      0,
      Math.min(100, Math.round(accuracyScore * 0.45 + coveragePct * 0.25 + depthConsistencyPct * 0.15 + smoothPct * 0.15))
    );
    const grade = score >= 90 ? 'Attending Precision' : score >= 75 ? 'Proficient' : score >= 55 ? 'Developing' : 'Needs Remediation';
    const feedback = [];
    if (rmseMm > 2.2) feedback.push(`Lateral drift ${rmseMm} mm off Langer line — keep belly of #10 blade perpendicular.`);
    if (coveragePct < 80) feedback.push(`Incision length covered ${coveragePct}% of marked zone — complete full sweep without tailing.`);
    if (smoothPct < 80) feedback.push('Detected jagged beveling — maintain steady single-pass pressure.');
    if (!feedback.length) feedback.push('Clean, perpendicular, single-pass dermal-to-fascial incision.');

    return { score, rmseMm, coveragePct, depthConsistencyPct, smoothPct, grade, feedback };
  }

  /** Grade continuous curved-needle interrupted/running sutures + surgeon's square knot throws. */
  function evaluateFreehandSuturing(bites, woundY = 120, knotThrows = []) {
    const list = Array.isArray(bites) ? bites : [];
    const throws = Array.isArray(knotThrows) ? knotThrows : [];
    if (list.length < 3) {
      return {
        score: 0,
        symmetryMm: 99,
        spacingCvPct: 100,
        squareKnotValid: false,
        grade: 'Incomplete',
        feedback: ['Place at least 3 opposing bites across the wound edges and tie alternating square knot throws.'],
      };
    }

    const pxPerMm = 4.0;
    let asymSum = 0;
    let validCrossings = 0;
    const xs = [];
    for (const b of list) {
      const topDist = Math.abs(woundY - Math.min(b.entryY, b.exitY)) / pxPerMm;
      const botDist = Math.abs(Math.max(b.entryY, b.exitY) - woundY) / pxPerMm;
      if ((b.entryY < woundY && b.exitY > woundY) || (b.entryY > woundY && b.exitY < woundY)) {
        validCrossings++;
      }
      asymSum += Math.abs(topDist - botDist);
      xs.push((b.entryX + b.exitX) * 0.5);
    }

    xs.sort((a, b) => a - b);
    const gaps = [];
    for (let i = 1; i < xs.length; i++) gaps.push(Math.max(1, (xs[i] - xs[i - 1]) / pxPerMm));
    const meanGap = gaps.reduce((a, g) => a + g, 0) / Math.max(1, gaps.length);
    const stdGap = Math.sqrt(gaps.reduce((a, g) => a + (g - meanGap) * (g - meanGap), 0) / Math.max(1, gaps.length));
    const spacingCvPct = Math.round((stdGap / Math.max(0.5, meanGap)) * 100);
    const symmetryMm = Number((asymSum / list.length).toFixed(2));

    // Valid square knot requires >= 3 throws with alternating directions (e.g. L -> R -> L or R -> L -> R)
    let alternating = throws.length >= 3;
    for (let i = 1; i < throws.length; i++) {
      if (throws[i] === throws[i - 1]) alternating = false;
    }
    const squareKnotValid = alternating;

    const crossRatio = validCrossings / list.length;
    const symScore = Math.max(0, 100 - symmetryMm * 16);
    const spaceScore = Math.max(0, 100 - spacingCvPct * 1.1);
    const knotScore = squareKnotValid ? 100 : throws.length >= 2 ? 55 : 15;
    const score = Math.max(
      0,
      Math.min(100, Math.round(crossRatio * 25 + symScore * 0.3 + spaceScore * 0.25 + knotScore * 0.2))
    );
    const grade = score >= 90 ? 'Attending Closure' : score >= 75 ? 'Proficient' : score >= 55 ? 'Developing' : 'Needs Remediation';
    const feedback = [];
    if (crossRatio < 1) feedback.push('Every needle pass must cross cleanly from superior to inferior dermal edge.');
    if (symmetryMm > 2.0) feedback.push(`Bite edge asymmetry ${symmetryMm} mm — match entry/exit distance from wound margin.`);
    if (spacingCvPct > 28) feedback.push(`Uneven stitch spacing (CV ${spacingCvPct}%) — aim for equal intervals.`);
    if (!squareKnotValid) feedback.push('Tie at least 3 alternating throws (Left → Right → Left) to avoid a slip/granny knot.');
    if (!feedback.length) feedback.push('Symmetric dermal bites, even tension spacing, and locked flat square knot.');

    return { score, symmetryMm, spacingCvPct, squareKnotValid, grade, feedback };
  }

  function validateCustomAnatomyCase(cfg) {
    const c = cfg || {};
    const title = String(c.title || 'Custom Anatomical Case').trim().slice(0, 80);
    const procedureType = String(c.procedureType || 'cholecystectomy');
    const lesionX = Math.max(-18, Math.min(18, Number(c.lesionX) || 0));
    const lesionY = Math.max(-14, Math.min(14, Number(c.lesionY) || 0));
    const dangerX = Math.max(-18, Math.min(18, Number(c.dangerX) || 8));
    const dangerY = Math.max(-14, Math.min(14, Number(c.dangerY) || -6));
    const separationMm = Number(Math.hypot(lesionX - dangerX, lesionY - dangerY).toFixed(1));
    const timeLimitS = Math.max(60, Math.min(600, Number(c.timeLimitS) || 210));
    const passingScore = Math.max(60, Math.min(100, Number(c.passingScore) || 85));
    return {
      valid: separationMm >= 3.0,
      title,
      procedureType,
      lesionPos: [lesionX, lesionY],
      dangerPos: [dangerX, dangerY],
      separationMm,
      timeLimitS,
      passingScore,
      crisisAtS: Math.max(0, Math.min(timeLimitS - 15, Number(c.crisisAtS) || 0)),
      guidesAllowed: c.guidesAllowed !== false,
      autoRetractAllowed: c.autoRetractAllowed !== false,
    };
  }

  const api = {
    classifyTissueDepth,
    applyFulcrumMapping,
    AnesthesiaPKEngine,
    evaluateFreehandIncision,
    evaluateFreehandSuturing,
    validateCustomAnatomyCase,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.OmegaMechanics80 = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
