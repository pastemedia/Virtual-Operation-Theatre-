// Omega Virtual OT 7.2 — Attending Coaching Engine, 6-Axis OSATS Radar & Cohort Leaderboard
// Generates targeted operative prescriptions, 1-click next-drill recommendations, hexagonal
// OSATS competency radar visualizations, and multi-surgeon cohort benchmarking tables.
(function (root) {
  'use strict';

  const ESCALATION_LADDER = {
    cholecystectomy: ['standard_cholelithiasis', 'acute_cholecystitis', 'short_cystic_duct'],
    appendectomy: ['uncomplicated_appendicitis', 'retrocecal_appendicitis', 'perforated_appendicitis'],
    vascular: ['femoral_laceration', 'iliac_avulsion', 'carotid_patch'],
    hernia: ['indirect_inguinal', 'direct_inguinal', 'incarcerated_inguinal'],
    thoracostomy: ['tension_pneumothorax', 'traumatic_hemothorax', 'empyema_loculated'],
    gastrectomy: ['standard_obesity', 'short_gastric_adhesions', 'revisional_band_sleeve'],
    cricothyroidotomy: ['facial_trauma_cico', 'edematous_anaphylaxis_cico', 'hematoma_neck_cico'],
    colectomy: ['cecal_adenocarcinoma', 'hepatic_flexure_tumor', 'obstructing_ascending_mass'],
    craniotomy: ['temporal_edh_lucid', 'herniating_edh_blown_pupil', 'fracture_sinus_adjacent_edh'],
    cesarean: ['fetal_distress_stat', 'arrest_of_descent_repeat', 'placenta_previa_pph'],
    orthopedics: ['midshaft_transverse_femur', 'comminuted_polytrauma_femur', 'subtrochanteric_proximal_femur'],
    cabg: ['proximal_lad_stenosis', 'left_main_triple_vessel', 'calcified_intramyocardial_lad'],
  };

  const PROCEDURE_PEARLS = {
    cholecystectomy: 'Establish all 3 Strasberg Critical View of Safety criteria and orient clip jaws perpendicular (~-20°) before dividing cystic artery or duct.',
    appendectomy: 'Elevate the appendix cleanly, secure the appendiceal artery in the mesoappendix, and stay well anterior to the retroperitoneal right ureter.',
    vascular: 'Gain rapid proximal & distal clamp control first, complete 6 even 5-0 Prolene bites, and ALWAYS release the distal clamp before the proximal clamp to de-air.',
    hernia: 'Maintain wide preperitoneal Retzius/Bogros exposure and fire absorbable tacks strictly superiorly & on Cooper ligament — never inside Triangle of Doom or Pain.',
    thoracostomy: 'Incise and perform blunt Kelly dissection strictly over the SUPERIOR border of the 5th rib to protect the subcostal 4th rib VAN neurovascular bundle.',
    gastrectomy: 'Seat the 36 Fr calibration bougie snugly along the lesser curvature and keep all 5 EndoGIA loads strictly lateral to prevent incisura angularis stricture.',
    cricothyroidotomy: 'Keep the vertical midline incision strictly centered between carotid sheaths and confirm tactile tracheal-ring clicks on the bougie before railroading the 6.0 mm ETT.',
    colectomy: 'Sweep Toldt fascia cleanly anterior to the 2nd-portion duodenum and right ureter, ligate the ileocolic pedicle 1 cm off the SMV root, and verify green ICG perfusion.',
    craniotomy: 'Control perforator burr-hole depth at the pterion away from the Superior Sagittal Sinus, evacuate all 3 EDH clot quadrants, and bipolar all 3 MMA branches.',
    cesarean: 'Reflect the vesicouterine bladder flap inferiorly behind the Doyen blade, stay strictly medial to bilateral uterine artery pedicles, and verify firm fundus tone.',
    orthopedics: 'Achieve 0 mm shortening & 0° varus on closed traction before passing the central ball-tip guidewire, keep C-Arm ALARA dose < 18 mGy, and protect the medial femoral NV bundle.',
    cabg: 'Lock the Octopus stabilizer flanking mid-LAD, verify brisk LIMA free-flow before 8-0 Prolene suturing, protect the LV free wall & phrenic pedicle, and confirm TTFM >= 40 mL/min (PI < 2.0).',
  };

  const SHORT_AXIS_LABELS = {
    depth_perception: 'Precision',
    bimanual_dexterity: 'Bimanual',
    efficiency: 'Flow/Time',
    tissue_handling: 'Safety',
    cvs_mastery: 'Anatomy',
    appendix_mastery: 'Anatomy',
    vascular_mastery: 'Repair',
    hernia_mastery: 'CV-MPO',
    thoracic_mastery: 'Pleural',
    bariatric_mastery: 'Sleeve',
    airway_mastery: 'Airway',
    colorectal_mastery: 'CME/ICG',
    neuro_mastery: 'Cranial',
    ob_mastery: 'OB/Kerr',
    ortho_mastery: 'IM Nail',
    cardiac_mastery: 'LIMA/TTFM',
    hemostasis: 'Hemostasis',
  };

  function generateCoachingPlan(record, assessment, kinematics) {
    const proc = record?.procedureType || 'cholecystectomy';
    const caseId = record?.caseId || (ESCALATION_LADDER[proc] ? ESCALATION_LADDER[proc][0] : 'standard_cholelithiasis');
    const domains = Array.isArray(assessment?.domains) ? assessment.domains : [];
    const safetyEvents = Array.isArray(assessment?.criticalSafetyEvents) ? assessment.criticalSafetyEvents : [];
    const score = Number.isFinite(assessment?.compositeScore) ? assessment.compositeScore : 0;
    const pathEcon = Number.isFinite(kinematics?.pathEconomyPct) ? kinematics.pathEconomyPct : null;
    const m = record?.metrics || {};

    const sortedDomains = domains.slice().sort((a, b) => a.score - b.score);
    const weakest = sortedDomains[0] || null;
    const strongest = sortedDomains[sortedDomains.length - 1] || null;

    const strengths = [];
    for (const d of domains) {
      if (d.score >= 4.7) {
        strengths.push(`${d.name} (${d.score.toFixed(1)}/5.0)`);
      }
    }
    if (safetyEvents.length === 0 && record?.completed) {
      strengths.push('Zero critical anatomical safety violations');
    }
    if (pathEcon !== null && pathEcon >= 80) {
      strengths.push(`High bimanual path economy (${pathEcon}% vs Attending Benchmark)`);
    }
    if (!strengths.length && strongest) {
      strengths.push(`Relative strength in ${strongest.name} (${strongest.score.toFixed(1)}/5.0)`);
    }

    const prescriptions = [];
    if (!record?.completed) {
      prescriptions.push(`Case ended prior to full procedural completion — complete all operative phases and final safety verification. ${PROCEDURE_PEARLS[proc] || ''}`);
    }
    if (safetyEvents.length > 0) {
      prescriptions.push(`Address Critical Safety Event immediately: ${safetyEvents[0]}. Review anatomical danger-zone boundaries in Ref (?) before repeating.`);
    }
    if (weakest && weakest.score < 4.5) {
      prescriptions.push(`Priority domain focus: ${weakest.name} (${weakest.score.toFixed(1)}/5.0 — ${weakest.detail}).`);
    }
    if ((m.wrongToolAttempts || 0) > 0 || (m.offTargetActions || 0) >= 2) {
      prescriptions.push(`Tighten instrument economy (${m.wrongToolAttempts || 0} wrong-tool attempts, ${m.offTargetActions || 0} off-target actions) using keyboard shortcuts [1]–[6].`);
    }
    if (pathEcon !== null && pathEcon < 70) {
      prescriptions.push(`Reduce redundant tip travel (Path Economy ${pathEcon}% vs benchmark) — inspect Operative Replay with the gold Attending Benchmark overlay.`);
    }
    if ((m.eblMl || 0) > 250) {
      prescriptions.push(`Earlier hemorrhage control recommended (EBL ${Math.round(m.eblMl)} mL) — pair hemostatic packing [6] with Anesthesia IV TXA 1g & 500 mL LR bolus.`);
    }
    if (!prescriptions.length) {
      prescriptions.push(`Attending-level execution (${score}/100). Challenge yourself next with Guides OFF (Blind OSCE Mode) or a higher-acuity pathology variant.`);
      prescriptions.push(`Key clinical pearl reinforced: ${PROCEDURE_PEARLS[proc] || 'Maintain deliberate bimanual economy and clear anatomical safety views.'}`);
    }

    const ladder = ESCALATION_LADDER[proc] || [caseId];
    const idx = ladder.indexOf(caseId);
    let recommendedDrill;
    let readinessBadge;
    if (!record?.completed || safetyEvents.length > 0 || score < 80) {
      readinessBadge = 'Focused Skill Remediation';
      recommendedDrill = {
        label: `Repeat Guided Remediation (${proc})`,
        procedureType: proc,
        caseId,
        mode: 'guided',
        rationale: safetyEvents.length
          ? 'Repeat with 3D anatomy callout guides ON to eliminate critical safety violations.'
          : 'Re-run with guided overlays to reach >= 85/100 before blind OSCE testing.',
      };
    } else if (idx >= 0 && idx < ladder.length - 1) {
      const nextCase = ladder[idx + 1];
      readinessBadge = 'Advance to Complex Variant';
      recommendedDrill = {
        label: `Escalate Pathology -> ${nextCase.replace(/_/g, ' ')}`,
        procedureType: proc,
        caseId: nextCase,
        mode: 'escalation',
        rationale: `Scored ${score}/100 (${assessment?.tier}). Ready for higher-complexity case variant.`,
      };
    } else {
      readinessBadge = 'Ready for Blind OSCE';
      recommendedDrill = {
        label: `Launch Blind Timed OSCE (${proc})`,
        procedureType: proc,
        caseId,
        mode: 'blind_osce',
        rationale: `Mastered highest pathology variant (${score}/100). Validate autonomy with Guides OFF & countdown timer.`,
      };
    }

    const summary = !record?.completed
      ? `Incomplete operative run — focus on completing all procedural phases with zero safety violations.`
      : safetyEvents.length > 0
        ? `Remediation required due to ${safetyEvents.length} critical safety event(s); composite score capped at ${score}/100.`
        : score >= 90
          ? `Attending-ready performance (${score}/100)${pathEcon !== null ? ` with ${pathEcon}% path economy` : ''} — ready for escalation or blind OSCE.`
          : `Solid operative progress (${score}/100); refine ${weakest ? weakest.name : 'precision & flow'} to reach Attending Ready (>= 90).`;

    return {
      summary,
      readinessBadge,
      strengths: strengths.slice(0, 3),
      prescriptions: prescriptions.slice(0, 3),
      recommendedDrill,
    };
  }

  function renderOsatsRadarCanvas(canvas, assessment) {
    if (!canvas || !canvas.getContext) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = '#081622';
    ctx.fillRect(0, 0, w, h);

    const domains = Array.isArray(assessment?.domains) && assessment.domains.length ? assessment.domains : [];
    if (domains.length < 3) return;

    const cx = w * 0.5;
    const cy = h * 0.54;
    const maxR = Math.min(w * 0.23, h * 0.30);
    const n = domains.length;
    const angleFor = (i) => -Math.PI / 2 + (i * Math.PI * 2) / n;

    // Header
    ctx.fillStyle = '#62ebd3';
    ctx.font = '700 10.5px ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.fillText('6-AXIS OSATS RADAR', 10, 16);
    ctx.fillStyle = '#ffcf6e';
    ctx.textAlign = 'right';
    ctx.fillText('--- Attending 4.5', w - 10, 16);

    // Concentric rings (1..5)
    for (let lvl = 1; lvl <= 5; lvl++) {
      const r = (lvl / 5) * maxR;
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const a = angleFor(i);
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.strokeStyle = lvl === 5 ? 'rgba(92,158,194,0.42)' : 'rgba(62,108,138,0.28)';
      ctx.lineWidth = lvl === 5 ? 1.2 : 1;
      ctx.stroke();
    }

    // Spokes
    for (let i = 0; i < n; i++) {
      const a = angleFor(i);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * maxR, cy + Math.sin(a) * maxR);
      ctx.strokeStyle = 'rgba(72,126,158,0.34)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Attending Threshold polygon at 4.5 / 5.0 (gold dashed)
    const threshR = (4.5 / 5) * maxR;
    ctx.save();
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = angleFor(i);
      const x = cx + Math.cos(a) * threshR;
      const y = cy + Math.sin(a) * threshR;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = 'rgba(255,204,96,0.75)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();

    // Trainee OSATS polygon
    const score = assessment?.compositeScore ?? 0;
    const strokeCol = score >= 90 ? '#4de8cf' : score >= 75 ? '#ffbe5c' : '#ff6474';
    const fillCol = score >= 90 ? 'rgba(77,232,207,0.26)' : score >= 75 ? 'rgba(255,190,92,0.24)' : 'rgba(255,100,116,0.26)';
    ctx.beginPath();
    const pts = [];
    for (let i = 0; i < n; i++) {
      const val = Math.max(0.5, Math.min(5, Number(domains[i].score) || 1));
      const r = (val / 5) * maxR;
      const a = angleFor(i);
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      pts.push([x, y, val, domains[i]]);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = fillCol;
    ctx.fill();
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Vertices + Unclipped Labels
    ctx.font = '600 9.5px system-ui, sans-serif';
    for (let i = 0; i < pts.length; i++) {
      const [x, y, val, d] = pts[i];
      ctx.beginPath();
      ctx.arc(x, y, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = strokeCol;
      ctx.fill();

      const a = angleFor(i);
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);
      const lx = Math.max(6, Math.min(w - 6, cx + cosA * (maxR + 10)));
      const ly = cy + sinA * (maxR + 14);
      ctx.textAlign = Math.abs(cosA) < 0.25 ? 'center' : cosA > 0 ? 'left' : 'right';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#d6e9f7';
      const shortLbl = SHORT_AXIS_LABELS[d.id] || d.name.split(' ')[0];
      ctx.fillText(`${shortLbl} ${val.toFixed(1)}`, lx, ly);
    }
  }

  function computeCohortLeaderboard(surgeons, cases, computeProgressionFn) {
    const list = Array.isArray(surgeons) ? surgeons : [];
    const allCases = Array.isArray(cases) ? cases : [];
    const rows = list.map((s) => {
      const mine = allCases.filter((c) => c.surgeonId === s.id);
      const completed = mine.filter((c) => c.completed && Number.isFinite(c.compositeScore));
      const meanScore = completed.length
        ? Number((completed.reduce((acc, c) => acc + c.compositeScore, 0) / completed.length).toFixed(1))
        : null;
      const safetyRatePct = mine.length
        ? Math.round((mine.filter((c) => c.cvsConfirmed).length / mine.length) * 100)
        : null;
      const meanEblMl = mine.length
        ? Math.round(mine.reduce((acc, c) => acc + (Number(c.eblMl) || 0), 0) / mine.length)
        : null;
      const prog = typeof computeProgressionFn === 'function' ? computeProgressionFn(allCases, s.id) : null;
      return {
        id: s.id,
        name: s.name,
        role: s.role,
        institution: s.institution || 'Surgical Simulation Center',
        totalCases: mine.length,
        completedCount: completed.length,
        autonomousCount: prog ? prog.autonomousCount : 0,
        totalSpecialties: prog ? prog.totalSpecialties : 12,
        curriculumPct: prog ? prog.curriculumCompletionPct : 0,
        meanScore,
        safetyRatePct,
        meanEblMl,
      };
    });
    rows.sort((a, b) => {
      if (b.autonomousCount !== a.autonomousCount) return b.autonomousCount - a.autonomousCount;
      if ((b.meanScore ?? -1) !== (a.meanScore ?? -1)) return (b.meanScore ?? -1) - (a.meanScore ?? -1);
      return b.completedCount - a.completedCount;
    });
    return rows;
  }

  const api = {
    ESCALATION_LADDER,
    PROCEDURE_PEARLS,
    generateCoachingPlan,
    renderOsatsRadarCanvas,
    computeCohortLeaderboard,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.OmegaCoach = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
