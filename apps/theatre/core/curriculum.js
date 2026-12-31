// Longitudinal Surgical Curriculum & Competency Progression Analytics (v6.4)
// Computes ACGME/OSATS-style milestone entrustment across all 5 surgical specialties
// and renders specialty mastery bars + longitudinal OSATS score trend charts.
(function (root) {
  'use strict';

  const SPECIALTIES = [
    { id: 'cholecystectomy', short: 'Chole', label: 'Lap. Cholecystectomy', casePrefixes: ['standard_cholelithiasis', 'acute_cholecystitis', 'short_cystic_duct'] },
    { id: 'appendectomy', short: 'Append', label: 'Lap. Appendectomy', casePrefixes: ['uncomplicated_appendicitis', 'retrocecal_appendicitis', 'perforated_appendicitis'] },
    { id: 'vascular', short: 'Vascular', label: 'Vascular Trauma', casePrefixes: ['femoral_laceration', 'iliac_avulsion', 'carotid_patch'] },
    { id: 'hernia', short: 'Hernia', label: 'Inguinal Hernia (TAPP)', casePrefixes: ['indirect_inguinal', 'direct_inguinal', 'sliding_inguinal'] },
    { id: 'thoracostomy', short: 'Chest Tube', label: 'Tube Thoracostomy', casePrefixes: ['tension_pneumothorax', 'massive_hemothorax', 'empyema_loculated'] },
    { id: 'gastrectomy', short: 'Sleeve', label: 'Sleeve Gastrectomy', casePrefixes: ['standard_obesity', 'hiatal_hernia_gerd', 'revisional_band_sleeve'] },
    { id: 'cricothyroidotomy', short: 'Airway', label: 'Cricothyroidotomy', casePrefixes: ['facial_trauma_cico', 'anaphylactic_laryngeal_edema', 'obese_short_neck_cico'] },
    { id: 'colectomy', short: 'Colon', label: 'Right Hemicolectomy', casePrefixes: ['cecal_adenocarcinoma', 'ascending_colon_mass', 'hepatic_flexure_tumor'] },
    { id: 'craniotomy', short: 'Neuro', label: 'Burr Hole Craniotomy', casePrefixes: ['temporal_edh_lucid', 'high_icp_herniation', 'sinus_adjacent_edh'] },
    { id: 'cesarean', short: 'OB/GYN', label: 'Emergency C-Section', casePrefixes: ['fetal_distress_stat', 'placenta_previa_pph', 'repeat_csection_adhesions'] },
    { id: 'orthopedics', short: 'Ortho', label: 'Femur IM Nail (ORIF)', casePrefixes: ['midshaft_transverse_femur', 'comminuted_polytrauma_femur', 'subtrochanteric_proximal_femur'] },
    { id: 'cabg', short: 'Cardiac', label: 'Off-Pump CABG (LAD)', casePrefixes: ['proximal_lad_stenosis', 'left_main_triple_vessel', 'calcified_intramyocardial_lad'] },
  ];

  function inferSpecialty(caseRow) {
    const cid = String(caseRow?.caseId || '').toLowerCase();
    const lbl = String(caseRow?.caseLabel || '').toLowerCase();
    for (const sp of SPECIALTIES) {
      if (sp.casePrefixes.includes(cid)) return sp.id;
    }
    if (lbl.includes('cabg') || lbl.includes('lima') || lbl.includes('lad') || lbl.includes('left main') || lbl.includes('coronary')) return 'cabg';
    if (lbl.includes('fracture') || lbl.includes('femur') || lbl.includes('subtrochanteric') || lbl.includes('nail') || lbl.includes('orif')) return 'orthopedics';
    if (lbl.includes('append')) return 'appendectomy';
    if (lbl.includes('femoral') || lbl.includes('iliac') || lbl.includes('carotid') || lbl.includes('arterial')) return 'vascular';
    if (lbl.includes('hernia') || lbl.includes('inguinal') || lbl.includes('tapp')) return 'hernia';
    if (lbl.includes('pneumothorax') || lbl.includes('hemothorax') || lbl.includes('empyema') || lbl.includes('thoracostomy')) return 'thoracostomy';
    if (lbl.includes('sleeve') || lbl.includes('gastrectomy') || lbl.includes('obesity') || lbl.includes('bariatric')) return 'gastrectomy';
    if (lbl.includes('cico') || lbl.includes('cricothyroid') || lbl.includes('airway') || lbl.includes('laryngeal')) return 'cricothyroidotomy';
    if (lbl.includes('cecal') || lbl.includes('colon') || lbl.includes('colectomy') || lbl.includes('hepatic flexure')) return 'colectomy';
    if (lbl.includes('edh') || lbl.includes('epidural') || lbl.includes('craniotomy') || lbl.includes('burr hole') || lbl.includes('herniation')) return 'craniotomy';
    if (lbl.includes('cesarean') || lbl.includes('c-section') || lbl.includes('placenta') || lbl.includes('fetal') || lbl.includes('pph')) return 'cesarean';
    return 'cholecystectomy';
  }

  function entrustmentLevel(stats) {
    if (stats.completedCount === 0) return 'Not Started';
    if (stats.criticalCount > 0 && stats.cleanAttendingCount === 0) return 'Remediation';
    if (stats.cleanAttendingCount >= 2 || (stats.bestScore >= 92 && stats.safetyRate >= 100 && stats.criticalCount === 0)) {
      return 'Autonomous';
    }
    if (stats.meanScore >= 82 && stats.safetyRate >= 80) return 'Proficient';
    return 'Supervised';
  }

  function computeProgression(cases, surgeonId = null) {
    const filtered = (Array.isArray(cases) ? cases : []).filter(
      (c) => !surgeonId || surgeonId === 'ALL' || String(c.surgeonId) === String(surgeonId)
    );

    const bySpecialty = SPECIALTIES.map((sp) => {
      const rows = filtered.filter((c) => inferSpecialty(c) === sp.id);
      const completed = rows.filter((c) => c.completed && Number.isFinite(c.compositeScore));
      const scores = completed.map((c) => Number(c.compositeScore));
      const meanScore = scores.length ? Number((scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1)) : 0;
      const bestScore = scores.length ? Math.max(...scores) : 0;
      const safetyCount = rows.filter((c) => c.cvsConfirmed).length;
      const safetyRate = rows.length ? Math.round((safetyCount / rows.length) * 100) : 0;
      const criticalCount = rows.filter((c) => c.cbdInjury).length;
      const cleanAttendingCount = completed.filter((c) => c.compositeScore >= 90 && !c.cbdInjury && c.cvsConfirmed).length;

      const summary = {
        id: sp.id,
        short: sp.short,
        label: sp.label,
        totalCases: rows.length,
        completedCount: completed.length,
        meanScore,
        bestScore,
        safetyRate,
        criticalCount,
        cleanAttendingCount,
      };
      summary.entrustment = entrustmentLevel(summary);
      return summary;
    });

    const chronological = filtered
      .filter((c) => c.completed && Number.isFinite(c.compositeScore))
      .slice()
      .sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));

    const trendPoints = chronological.map((c, idx) => ({
      index: idx + 1,
      score: Number(c.compositeScore),
      specialty: inferSpecialty(c),
      caseLabel: c.caseLabel || c.caseId,
      tier: c.tier || '',
      critical: !!c.cbdInjury,
    }));

    const autonomousCount = bySpecialty.filter((s) => s.entrustment === 'Autonomous').length;
    const specialtiesPracticed = bySpecialty.filter((s) => s.totalCases > 0).length;
    const overallMean = trendPoints.length
      ? Number((trendPoints.reduce((a, p) => a + p.score, 0) / trendPoints.length).toFixed(1))
      : 0;

    return {
      totalCases: filtered.length,
      completedCases: trendPoints.length,
      specialtiesPracticed,
      totalSpecialties: SPECIALTIES.length,
      autonomousCount,
      curriculumCompletionPct: Math.round((autonomousCount / SPECIALTIES.length) * 100),
      overallMean,
      bySpecialty,
      trendPoints,
    };
  }

  function renderCurriculumCharts(canvas, progression) {
    if (!canvas || !canvas.getContext || !progression) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;

    ctx.fillStyle = '#08131e';
    ctx.fillRect(0, 0, w, h);

    // Left half: 5-Specialty OSATS Mastery Bar Chart
    const splitX = Math.round(w * 0.52);
    ctx.strokeStyle = 'rgba(120,168,200,0.18)';
    ctx.beginPath();
    ctx.moveTo(splitX, 14);
    ctx.lineTo(splitX, h - 14);
    ctx.stroke();

    ctx.fillStyle = '#63f0d8';
    ctx.font = '700 11px ui-monospace, monospace';
    ctx.fillText('SPECIALTY MASTERY (BEST OSATS)', 16, 22);

    const bars = progression.bySpecialty || [];
    const barTop = 36;
    const rowH = Math.floor((h - 48) / Math.max(1, bars.length));
    const maxBarW = splitX - 150;

    bars.forEach((sp, i) => {
      const y = barTop + i * rowH;
      ctx.fillStyle = '#cfe5f4';
      ctx.font = '600 11px system-ui, sans-serif';
      ctx.fillText(sp.short, 16, y + 14);

      const bx = 94;
      const bw = Math.max(40, maxBarW);
      ctx.fillStyle = '#122638';
      ctx.fillRect(bx, y + 4, bw, 13);

      const fillW = Math.round((Math.min(100, sp.bestScore) / 100) * bw);
      const color =
        sp.entrustment === 'Autonomous'
          ? '#4ef2b8'
          : sp.entrustment === 'Proficient'
            ? '#57c8ff'
            : sp.entrustment === 'Remediation'
              ? '#ff6070'
              : sp.totalCases > 0
                ? '#ffbe55'
                : '#2c485e';
      ctx.fillStyle = color;
      ctx.fillRect(bx, y + 4, fillW, 13);

      ctx.fillStyle = '#dcebf7';
      ctx.font = '600 10.5px ui-monospace, monospace';
      ctx.fillText(sp.completedCount > 0 ? `${sp.bestScore}` : '—', bx + bw + 8, y + 14);
    });

    // Right half: Longitudinal OSATS Learning Curve
    const rx = splitX + 18;
    const rw = w - rx - 18;
    const rt = 36;
    const rh = h - 62;

    ctx.fillStyle = '#63f0d8';
    ctx.font = '700 11px ui-monospace, monospace';
    ctx.fillText('LONGITUDINAL OSATS LEARNING CURVE', rx, 22);

    // Reference grid lines (100, 80 Proficient, 60)
    for (const val of [100, 90, 80, 60, 40]) {
      const gy = rt + rh - ((val - 20) / 80) * rh;
      ctx.strokeStyle = val === 90 ? 'rgba(78,242,184,0.28)' : 'rgba(130,175,208,0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(rx, gy);
      ctx.lineTo(rx + rw, gy);
      ctx.stroke();
      ctx.fillStyle = '#7ea1b8';
      ctx.font = '9.5px ui-monospace, monospace';
      ctx.fillText(String(val), rx + rw - 20, gy - 2);
    }

    const pts = progression.trendPoints || [];
    if (!pts.length) {
      ctx.fillStyle = '#8aa7bc';
      ctx.font = '12px system-ui, sans-serif';
      ctx.fillText('Complete cases to plot learning curve.', rx + 12, rt + rh / 2);
      return;
    }

    const toX = (i) => (pts.length === 1 ? rx + rw / 2 : rx + 8 + (i / (pts.length - 1)) * (rw - 36));
    const toY = (score) => rt + rh - ((Math.max(20, Math.min(100, score)) - 20) / 80) * rh;

    if (pts.length >= 2) {
      ctx.strokeStyle = '#57d4ff';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      pts.forEach((p, idx) => {
        const px = toX(idx);
        const py = toY(p.score);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
    }

    pts.forEach((p, idx) => {
      const px = toX(idx);
      const py = toY(p.score);
      ctx.beginPath();
      ctx.arc(px, py, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = p.critical ? '#ff5964' : p.score >= 90 ? '#4ef2b8' : '#ffbe55';
      ctx.fill();
      ctx.strokeStyle = '#08131e';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });
  }

  const api = {
    SPECIALTIES,
    inferSpecialty,
    computeProgression,
    renderCurriculumCharts,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.OmegaCurriculum = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
