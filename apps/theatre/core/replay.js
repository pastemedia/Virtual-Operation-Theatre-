// Interactive Operative Kinematic Replay & Coaching Analytics Engine (v6.3)
// Analyzes 5 Hz instrument trajectories, bimanual path economy, coaching event markers,
// and renders synchronized 2D top-down kinematic + hemodynamic playback canvases.
(function (root) {
  'use strict';

  const MM_PER_UNIT = 2.2;

  function parseFrame(f) {
    if (!Array.isArray(f) || f.length < 7) return null;
    return {
      s: Number(f[0]) || 0,
      lx: Number(f[1]) || 0,
      ly: Number(f[2]) || 0,
      rx: Number(f[3]) || 0,
      ry: Number(f[4]) || 0,
      tool: String(f[5] || 'dissector'),
      phase: String(f[6] || 'unknown'),
      hr: Number(f[7]) || 72,
      sys: Number(f[8]) || 120,
      eblMl: Number(f[9]) || 0,
    };
  }

  const CUE_CATALOG = {
    who_timeout_complete: { label: 'WHO Time-Out', severity: 'info' },
    cvs_confirmed: { label: 'CVS Verified', severity: 'good' },
    base_view_confirmed: { label: 'Base & Ureter View', severity: 'good' },
    intimal_edges_confirmed: { label: 'Intimal Edges Ready', severity: 'good' },
    mpo_confirmed: { label: 'CV-MPO Verified', severity: 'good' },
    pleural_entry_confirmed: { label: '360° Finger Sweep', severity: 'good' },
    pleura_decompressed: { label: 'Tension Decompressed', severity: 'good' },
    lung_reexpanded: { label: 'Lung 100% Re-Expanded', severity: 'good' },
    water_seal_confirmed: { label: 'Water-Seal Tidaling', severity: 'good' },
    bougie_inserted: { label: '36 Fr Bougie Inserted', severity: 'info' },
    bougie_confirmed: { label: 'Bougie Calibrated', severity: 'good' },
    leak_test_passed: { label: 'Leak Test Negative', severity: 'good' },
    specimen_extracted: { label: 'Remnant Extracted', severity: 'good' },
    airway_bougie_inserted: { label: 'Airway Bougie Passed', severity: 'info' },
    tracheal_confirmed: { label: 'Tracheal Rings Confirmed', severity: 'good' },
    etco2_confirmed: { label: 'EtCO2 & BVM Confirmed', severity: 'good' },
    flange_suture_placed: { label: 'ETT Flange Secured', severity: 'good' },
    retroperitoneal_confirmed: { label: 'Duodenum & Ureter Safe', severity: 'good' },
    pedicle_divided: { label: 'Ileocolic Pedicle Divided', severity: 'good' },
    colectomy_stapled: { label: 'EndoGIA Bowel Stapled', severity: 'info' },
    icg_verified: { label: 'ICG Perfusion Verified', severity: 'good' },
    craniotomy_decompressed: { label: 'Burr Hole Decompressed', severity: 'good' },
    clot_evacuated: { label: 'EDH Clot Evacuated', severity: 'good' },
    mma_coagulated: { label: 'MMA Coagulated', severity: 'info' },
    cranial_safety_confirmed: { label: 'Cranial Hemostasis Safe', severity: 'good' },
    dural_tackup_placed: { label: 'Dural Tack-Up Suture', severity: 'info' },
    icp_decompression_verified: { label: 'ICP / CPP Normalized', severity: 'good' },
    hysterotomy_safe_confirmed: { label: 'Safe Hysterotomy View', severity: 'good' },
    neonate_delivered: { label: 'Neonate Delivered & APGAR', severity: 'good' },
    placenta_delivered: { label: 'Placenta Delivered', severity: 'info' },
    hysterotomy_stitch_placed: { label: '0-Vicryl Kerr Suture', severity: 'info' },
    uterine_tone_confirmed: { label: 'Oxytocin+TXA Tone Firm', severity: 'good' },
    reduction_guidewire_confirmed: { label: 'C-Arm Reduction & Wire', severity: 'good' },
    canal_reamed: { label: 'IM Canal Reamed', severity: 'info' },
    interlock_bolt_placed: { label: 'IM Interlock Bolt Seated', severity: 'info' },
    fluoro_shot: { label: 'C-Arm Fluoro Shot', severity: 'info' },
    fluoro_final_verified: { label: 'Final AP/Lat C-Arm Verified', severity: 'good' },
    lima_safety_confirmed: { label: 'LIMA Flow & LAD View Safe', severity: 'good' },
    cabg_prolene_bite: { label: '8-0 Prolene LIMA-LAD Bite', severity: 'info' },
    ttfm_flow_verified: { label: 'TTFM Graft Flow Verified', severity: 'good' },
    anesthesia_bolus: { label: '500 mL LR Fluid Bolus', severity: 'info' },
    anesthesia_txa: { label: 'IV TXA 1 g Given', severity: 'good' },
    anesthesia_pressor: { label: 'Phenylephrine 100 µg', severity: 'info' },
    mesh_deployed: { label: 'Mesh Deployed', severity: 'good' },
    doppler_confirmed: { label: 'Doppler Confirmed', severity: 'good' },
    bleed_onset: { label: 'Hemorrhage Onset', severity: 'critical' },
    bleed_controlled: { label: 'Hemostasis Achieved', severity: 'good' },
    cbd_injury: { label: 'CBD Injury', severity: 'critical' },
    ureter_injury: { label: 'Ureter Injury', severity: 'critical' },
    nerve_vein_injury: { label: 'Nerve / Vein Injury', severity: 'critical' },
    doom_violation: { label: 'Triangle of Doom Violation', severity: 'critical' },
    pain_violation: { label: 'Triangle of Pain Violation', severity: 'critical' },
    van_injury: { label: 'Intercostal VAN Injury', severity: 'critical' },
    organ_injury: { label: 'Diaphragm / Organ Injury', severity: 'critical' },
    spleen_injury: { label: 'Splenic Hilum Injury', severity: 'critical' },
    stricture_injury: { label: 'Incisura Stricture / Bougie Violation', severity: 'critical' },
    carotid_injury: { label: 'Carotid / IJV Sheath Injury', severity: 'critical' },
    posterior_wall_injury: { label: 'Posterior Tracheal Wall Injury', severity: 'critical' },
    smv_injury: { label: 'SMV Vascular Root Injury', severity: 'critical' },
    duodenum_ureter_injury: { label: 'Duodenum / Ureter Injury', severity: 'critical' },
    sinus_injury: { label: 'Superior Sagittal Sinus Injury', severity: 'critical' },
    cortical_plunge: { label: 'Temporal Cortex Drill Plunge', severity: 'critical' },
    bladder_injury: { label: 'Iatrogenic Cystotomy (Bladder)', severity: 'critical' },
    uterine_artery_injury: { label: 'Uterine Artery Pedicle Tear', severity: 'critical' },
    femoral_vascular_injury: { label: 'Medial Femoral Artery Injury', severity: 'critical' },
    sciatic_cortex_injury: { label: 'Sciatic Nerve / Cortex Blowout', severity: 'critical' },
    lv_wall_injury: { label: 'LV Free-Wall / Diagonal Tear', severity: 'critical' },
    phrenic_injury: { label: 'Phrenic Nerve / LIMA Pedicle Injury', severity: 'critical' },
    suture_blowout: { label: 'Suture Line Blowout', severity: 'critical' },
    fecal_spill: { label: 'Fecal Contamination', severity: 'critical' },
    thermal_warning: { label: 'Thermal Proximity Alert', severity: 'warn' },
    premature_clip_attempt: { label: 'Premature Clip Block', severity: 'warn' },
    premature_tack_attempt: { label: 'Premature Tack Block', severity: 'warn' },
    premature_tack_blocked: { label: 'Premature Tack Block', severity: 'warn' },
    premature_tube_blocked: { label: 'Premature Tube Block', severity: 'warn' },
    premature_staple_blocked: { label: 'Premature Stapler Block', severity: 'warn' },
    premature_ett_blocked: { label: 'Premature ETT Block', severity: 'warn' },
    premature_colectomy_blocked: { label: 'Premature Colectomy Block', severity: 'warn' },
    premature_tackup_blocked: { label: 'Premature Tack-Up Block', severity: 'warn' },
    premature_delivery_blocked: { label: 'Premature Delivery Block', severity: 'warn' },
    premature_nail_blocked: { label: 'Premature IM Nail Block', severity: 'warn' },
    premature_cabg_blocked: { label: 'Premature 8-0 Prolene Block', severity: 'warn' },
    wrong_unclamp_order: { label: 'Proximal-First Unclamp', severity: 'warn' },
    traction_tear: { label: 'Excessive Traction Tear', severity: 'warn' },
    operation_complete: { label: 'Operation Complete', severity: 'good' },
  };

  // Attending ideal benchmark right-hand waypoint trajectories per specialty (in model coords)
  const ATTENDING_BENCHMARKS = {
    cholecystectomy: [[-10, 6], [-4, 2], [2, 3], [0, -2], [-2, 4], [-14, 10], [-18, 13]],
    appendectomy: [[8, -6], [4, -3], [1, 1], [-2, -2], [-5, -6], [0, -4]],
    vascular: [[-10, 0], [10, 0], [-4, 1], [0, 1], [4, 1], [10, 0], [-10, 0], [14, 0]],
    hernia: [[-10, 8], [0, 9], [10, 8], [-4, 1], [3, 2], [-8, 6], [6, 6], [0, 8]],
    thoracostomy: [[-5, -2], [4, -2], [0, -2], [2, 4], [10, 10], [-4, -4], [4, -4]],
    gastrectomy: [[-10, -8], [-12, 0], [-10, 8], [-4, -7], [-2, 0], [-1, 8], [-3, 12]],
    cricothyroidotomy: [[0, 6], [0, 1], [0, -3], [0, -1.8], [0, -6], [-4, -2], [4, -2]],
    colectomy: [[-3.5, -5.5], [2.5, -3.5], [-1, 3], [-6.5, -0.5], [-3, -1.9], [16.5, -8.5], [17, 1.5], [12.5, 11], [6, -10.5], [1.5, 12.5], [0, 3.5]],
    craniotomy: [[-4.5, 4.5], [0.5, 0.5], [4.5, -3.5], [-1.5, 1.5], [0.5, -0.5], [2.8, 1.8], [-4, -3], [0, 0], [4, 3], [-3.5, -1.5], [-0.5, 2.8], [3.2, -1], [-2, 6.5], [-6.5, -1], [4.5, -5.5]],
    cesarean: [[-5.5, -6.5], [0, -7.2], [5.5, -6.5], [0, -1.8], [-6, -0.5], [6, -0.5], [-4.5, 4], [0, 5.2], [4.5, 4], [-6.5, -0.6], [-2.2, -1.7], [2.2, -1.7], [6.5, -0.6]],
    orthopedics: [[-4, 0.8], [0, 0], [4.5, -0.6], [-11.5, 0.5], [0, 0], [10.5, 0], [-8.5, 0.2], [0, 0], [8.5, 0], [-10, 1.4], [-7.2, -1], [7.8, 1], [10.4, -1]],
    cabg: [[-1, 5], [0, 0], [1, -5], [-1.2, 6.2], [0, 0.8], [0.5, -3.2], [0, 0.5], [-0.6, 3.2], [0.6, -2.8], [-0.8, 3.2], [2, 1.4], [2.2, -1.4], [0.8, -3.4], [-1.8, -1.2], [-1.8, 1.6]],
  };

  function benchmarkPathMm(procedureType) {
    const pts = ATTENDING_BENCHMARKS[procedureType] || ATTENDING_BENCHMARKS.cholecystectomy;
    let units = 0;
    for (let i = 1; i < pts.length; i++) {
      units += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    }
    return Number((units * MM_PER_UNIT).toFixed(1));
  }

  function coachingCues(record) {
    const events = Array.isArray(record?.events) ? record.events : [];
    const cues = [];
    for (const ev of events) {
      const meta = CUE_CATALOG[ev.type];
      if (!meta) continue;
      cues.push({
        s: Number(ev.s) || 0,
        type: ev.type,
        label: meta.label,
        severity: meta.severity,
        detail: ev.detail || meta.label,
      });
    }
    return cues;
  }

  function analyzeKinematics(record) {
    const rawFrames = Array.isArray(record?.replayFrames) ? record.replayFrames : [];
    const frames = rawFrames.map(parseFrame).filter(Boolean);
    const cues = coachingCues(record);
    const durationS =
      Number(record?.durationS) ||
      (frames.length ? frames[frames.length - 1].s : 0);

    let leftUnits = 0;
    let rightUnits = 0;
    let toolSwitches = 0;
    let leftMovingSteps = 0;
    let rightMovingSteps = 0;
    let peakHr = frames.length ? frames[0].hr : Number(record?.vitals?.hr) || 72;
    let minSys = frames.length ? frames[0].sys : Number(record?.vitals?.sys) || 120;
    let finalEblMl = frames.length ? frames[frames.length - 1].eblMl : Number(record?.metrics?.eblMl) || 0;

    for (let i = 0; i < frames.length; i++) {
      const cur = frames[i];
      if (cur.hr > peakHr) peakHr = cur.hr;
      if (cur.sys < minSys) minSys = cur.sys;
      if (i === 0) continue;
      const prev = frames[i - 1];
      const dl = Math.hypot(cur.lx - prev.lx, cur.ly - prev.ly);
      const dr = Math.hypot(cur.rx - prev.rx, cur.ry - prev.ry);
      leftUnits += dl;
      rightUnits += dr;
      if (dl > 0.15) leftMovingSteps++;
      if (dr > 0.15) rightMovingSteps++;
      if (cur.tool !== prev.tool) toolSwitches++;
    }

    const leftPathMm = Number((leftUnits * MM_PER_UNIT).toFixed(1));
    const rightPathMm = Number((rightUnits * MM_PER_UNIT).toFixed(1));
    const totalPathMm = Number((leftPathMm + rightPathMm).toFixed(1));
    const effDuration = Math.max(0.2, durationS);
    const idealMm = benchmarkPathMm(record?.procedureType || 'cholecystectomy');
    // ICSAD-style Path Economy Efficiency % vs Attending Benchmark (100% when close to ideal; lower if excess path drift)
    const pathEconomyPct =
      rightPathMm <= 1
        ? 0
        : Math.round(Math.min(100, Math.max(20, (idealMm / Math.max(idealMm, rightPathMm)) * 100)));

    return {
      frameCount: frames.length,
      durationS: Number(durationS.toFixed(2)),
      leftPathMm,
      rightPathMm,
      totalPathMm,
      benchmarkPathMm: idealMm,
      benchmarkPathCm: Number((idealMm / 10).toFixed(1)),
      pathEconomyPct,
      leftPathCm: Number((leftPathMm / 10).toFixed(1)),
      rightPathCm: Number((rightPathMm / 10).toFixed(1)),
      totalPathCm: Number((totalPathMm / 10).toFixed(1)),
      leftMeanSpeedMmS: Number((leftPathMm / effDuration).toFixed(1)),
      rightMeanSpeedMmS: Number((rightPathMm / effDuration).toFixed(1)),
      bimanualActivityRatio:
        rightMovingSteps > 0 ? Number(Math.min(1, leftMovingSteps / rightMovingSteps).toFixed(2)) : 0,
      toolExchanges: Math.max(toolSwitches, Number(record?.metrics?.toolExchanges) || 0),
      peakHr: Math.round(peakHr),
      minSys: Math.round(minSys),
      finalEblMl: Number(finalEblMl.toFixed(1)),
      criticalCueCount: cues.filter((c) => c.severity === 'critical').length,
      warningCueCount: cues.filter((c) => c.severity === 'warn').length,
      cues,
    };
  }

  function frameAtTime(record, timeS) {
    const rawFrames = Array.isArray(record?.replayFrames) ? record.replayFrames : [];
    if (!rawFrames.length) return { index: -1, frame: null, frames: [] };
    const frames = rawFrames.map(parseFrame).filter(Boolean);
    if (!frames.length) return { index: -1, frame: null, frames: [] };
    const t = Math.max(0, Number(timeS) || 0);
    let idx = 0;
    for (let i = 0; i < frames.length; i++) {
      if (frames[i].s <= t) idx = i;
      else break;
    }
    return { index: idx, frame: frames[idx], frames };
  }

  function drawAnatomyBackdrop(ctx, pType, toX, toY) {
    ctx.save();
    if (pType === 'cesarean') {
      // Gravid Uterus lower-segment & fundus outline
      ctx.fillStyle = 'rgba(205,102,118,0.22)';
      ctx.strokeStyle = 'rgba(230,136,150,0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(toX(0), toY(3), 110, 74, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Urinary Bladder Dome inferior danger zone
      ctx.fillStyle = 'rgba(84,160,255,0.22)';
      ctx.strokeStyle = 'rgba(102,181,255,0.85)';
      ctx.beginPath();
      ctx.arc(toX(0), toY(-14.5), 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Bilateral Uterine Artery Pedicles (lateral crimson danger zones)
      ctx.fillStyle = 'rgba(255,65,88,0.18)';
      ctx.strokeStyle = 'rgba(255,95,112,0.82)';
      for (const sx of [-15.5, 15.5]) {
        ctx.beginPath();
        ctx.arc(toX(sx), toY(-2), 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Kerr low-transverse hysterotomy smile line
      ctx.strokeStyle = 'rgba(255,209,122,0.9)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(toX(-6.5), toY(-0.5));
      ctx.quadraticCurveTo(toX(0), toY(-2.5), toX(6.5), toY(-0.5));
      ctx.stroke();

      ctx.fillStyle = 'rgba(255,224,148,0.9)';
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.fillText('KERR LOW-TRANSVERSE', toX(-8), toY(1));
      ctx.fillStyle = 'rgba(110,185,255,0.92)';
      ctx.fillText('BLADDER DOME', toX(-5.5), toY(-17));
      ctx.fillStyle = 'rgba(255,118,132,0.9)';
      ctx.fillText('UTERINE ARTERY', toX(-24), toY(2));
      ctx.fillText('UTERINE ARTERY', toX(11), toY(2));
    } else if (pType === 'craniotomy') {
      // Superior Sagittal Sinus danger zone (superior-left)
      ctx.fillStyle = 'rgba(70,130,255,0.22)';
      ctx.strokeStyle = 'rgba(102,181,255,0.85)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(toX(-15), toY(11), 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Temporal cortex plunge hazard zone (inferior-right)
      ctx.fillStyle = 'rgba(255,65,88,0.18)';
      ctx.strokeStyle = 'rgba(255,100,118,0.8)';
      ctx.beginPath();
      ctx.arc(toX(14.5), toY(-10.5), 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Pterional craniotomy window & EDH center
      ctx.fillStyle = 'rgba(162,36,48,0.26)';
      ctx.strokeStyle = 'rgba(235,222,196,0.85)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(toX(0), toY(0), 42, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Middle Meningeal Artery branching line
      ctx.strokeStyle = 'rgba(255,78,94,0.9)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(toX(-3.5), toY(-1.5));
      ctx.lineTo(toX(-0.5), toY(2.8));
      ctx.moveTo(toX(-3.5), toY(-1.5));
      ctx.lineTo(toX(3.2), toY(-1.0));
      ctx.stroke();

      ctx.fillStyle = 'rgba(110,185,255,0.92)';
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.fillText('SUP. SAGITTAL SINUS', toX(-24), toY(16));
      ctx.fillStyle = 'rgba(255,224,148,0.9)';
      ctx.fillText('PTERION BURR HOLE / MMA', toX(-10), toY(-11));
      ctx.fillStyle = 'rgba(255,118,132,0.9)';
      ctx.fillText('CORTEX PLUNGE ZONE', toX(5), toY(-16));
    } else if (pType === 'colectomy') {
      // SMV/SMA vascular root (left crimson/blue danger zone)
      ctx.fillStyle = 'rgba(255,65,88,0.18)';
      ctx.strokeStyle = 'rgba(255,95,112,0.8)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(toX(-14.5), toY(4), 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Ascending colon & hepatic flexure curve (right side)
      ctx.strokeStyle = 'rgba(218,144,136,0.7)';
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.moveTo(toX(14), toY(-12));
      ctx.lineTo(toX(15), toY(8));
      ctx.lineTo(toX(-2), toY(14));
      ctx.stroke();

      // Ileocolic vascular pedicle diagonal
      ctx.strokeStyle = 'rgba(235,72,88,0.85)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(toX(-11), toY(2));
      ctx.lineTo(toX(10), toY(-7));
      ctx.stroke();

      ctx.fillStyle = 'rgba(255,118,132,0.9)';
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.fillText('SMV / DUODENUM', toX(-24), toY(11));
      ctx.fillStyle = 'rgba(95,240,218,0.9)';
      ctx.fillText('ILEOCOLIC PEDICLE', toX(-8), toY(-5));
      ctx.fillStyle = 'rgba(235,214,148,0.85)';
      ctx.fillText('ASCENDING COLON / FLEXURE', toX(3), toY(16));
    } else if (pType === 'cricothyroidotomy') {
      // Bilateral carotid/IJV danger zones
      ctx.fillStyle = 'rgba(255,65,88,0.18)';
      ctx.fillRect(toX(-24), toY(12), toX(-9) - toX(-24), toY(-10) - toY(12));
      ctx.fillRect(toX(9), toY(12), toX(24) - toX(9), toY(-10) - toY(12));
      // Thyroid cartilage superiorly
      ctx.fillStyle = 'rgba(230,236,245,0.28)';
      ctx.strokeStyle = 'rgba(220,232,245,0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(toX(0), toY(9.5), 44, 24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Cricothyroid membrane target window
      ctx.fillStyle = 'rgba(84,240,214,0.18)';
      ctx.strokeStyle = 'rgba(84,240,214,0.85)';
      ctx.fillRect(toX(-5), toY(3.5), toX(5) - toX(-5), toY(-4.0) - toY(3.5));
      ctx.strokeRect(toX(-5), toY(3.5), toX(5) - toX(-5), toY(-4.0) - toY(3.5));
      // Cricoid cartilage ring
      ctx.fillStyle = 'rgba(230,236,245,0.24)';
      ctx.strokeStyle = 'rgba(220,232,245,0.85)';
      ctx.beginPath();
      ctx.ellipse(toX(0), toY(-7.5), 36, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(95,240,218,0.9)';
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.fillText('CRICOTHYROID MEMBRANE', toX(-7), toY(-1.5));
      ctx.fillStyle = 'rgba(255,118,132,0.9)';
      ctx.fillText('CAROTID SHEATH', toX(-22), toY(14));
      ctx.fillText('CAROTID SHEATH', toX(11), toY(14));
    } else if (pType === 'gastrectomy') {
      // Gastric silhouette, 36 Fr Bougie line, Staple Transection Plane & Splenic Hilum danger zone
      ctx.fillStyle = 'rgba(218,128,136,0.16)';
      ctx.strokeStyle = 'rgba(225,148,154,0.5)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(toX(2), toY(0), 68, 92, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 36 Fr Calibration Bougie path (cyan)
      ctx.strokeStyle = 'rgba(90,235,215,0.78)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(toX(-10), toY(17));
      ctx.lineTo(toX(-10), toY(-1));
      ctx.lineTo(toX(-2), toY(-16));
      ctx.stroke();

      // Spleen danger zone (upper right)
      ctx.fillStyle = 'rgba(255,65,88,0.22)';
      ctx.strokeStyle = 'rgba(255,95,112,0.8)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(toX(21), toY(12), 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(95,240,218,0.85)';
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.fillText('36 Fr BOUGIE (LESSER CURVE)', toX(-27), toY(14));
      ctx.fillStyle = 'rgba(255,118,132,0.9)';
      ctx.fillText('SPLENIC HILUM', toX(15), toY(18.5));
      ctx.fillStyle = 'rgba(235,214,148,0.8)';
      ctx.fillText('STAPLE LINE', toX(-6), toY(-16));
    } else if (pType === 'thoracostomy') {
      // 4th Rib + VAN red neurovascular danger band
      ctx.fillStyle = 'rgba(255,70,88,0.18)';
      ctx.fillRect(toX(-24), toY(8.8), toX(24) - toX(-24), toY(5.0) - toY(8.8));
      ctx.strokeStyle = 'rgba(240,234,218,0.85)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(toX(-28), toY(9.5));
      ctx.lineTo(toX(28), toY(9.5));
      ctx.stroke();

      // 5th Rib (safe superior border corridor)
      ctx.beginPath();
      ctx.moveTo(toX(-28), toY(-5.5));
      ctx.lineTo(toX(28), toY(-5.5));
      ctx.stroke();

      // Diaphragm danger floor
      ctx.strokeStyle = 'rgba(255,150,90,0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(toX(-28), toY(-13));
      ctx.lineTo(toX(28), toY(-13));
      ctx.stroke();

      ctx.fillStyle = 'rgba(255,118,132,0.85)';
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.fillText('4TH RIB + VAN NEUROVASCULAR DANGER ZONE', toX(-14), toY(6.4));
      ctx.fillStyle = 'rgba(130,240,214,0.8)';
      ctx.fillText('SAFE 5TH ICS CORRIDOR (SUPERIOR 5TH RIB)', toX(-14), toY(-3.2));
      ctx.fillStyle = 'rgba(255,180,120,0.75)';
      ctx.fillText('DIAPHRAGM / LIVER DOME', toX(-10), toY(-15.5));
    } else if (pType === 'hernia') {
      // Triangle of Doom (crimson) & Triangle of Pain (amber)
      const fillTri = (pts, fill, stroke, label, lx, ly) => {
        ctx.beginPath();
        ctx.moveTo(toX(pts[0][0]), toY(pts[0][1]));
        ctx.lineTo(toX(pts[1][0]), toY(pts[1][1]));
        ctx.lineTo(toX(pts[2][0]), toY(pts[2][1]));
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = stroke;
        ctx.font = '600 10px ui-monospace, monospace';
        ctx.fillText(label, toX(lx), toY(ly));
      };
      fillTri([[2, -1], [-11, -20], [14, -20]], 'rgba(255,65,88,0.16)', 'rgba(255,95,112,0.75)', 'TRIANGLE OF DOOM', -6, -14);
      fillTri([[2, -1], [14, -20], [32, -2]], 'rgba(255,188,66,0.14)', 'rgba(255,204,96,0.75)', 'TRIANGLE OF PAIN', 14, -7);

      // Iliopubic tract & Cooper's ligament
      ctx.strokeStyle = 'rgba(240,235,215,0.6)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(toX(-26), toY(-1));
      ctx.lineTo(toX(32), toY(-1));
      ctx.stroke();

      ctx.strokeStyle = 'rgba(245,242,230,0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(toX(-24), toY(-5));
      ctx.lineTo(toX(-5), toY(-3));
      ctx.stroke();

      // Inferior epigastric vessels
      ctx.strokeStyle = 'rgba(230,68,84,0.8)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(toX(-2), toY(-2));
      ctx.lineTo(toX(-3.5), toY(20));
      ctx.stroke();

      ctx.fillStyle = 'rgba(220,236,248,0.65)';
      ctx.font = '10px ui-monospace, monospace';
      ctx.fillText("COOPER'S LIG", toX(-24), toY(-7));
      ctx.fillText('INF EPIGASTRIC', toX(-1.2), toY(18.5));
    } else if (pType === 'vascular') {
      // Main Artery + Vein + Nerve
      ctx.strokeStyle = 'rgba(220,56,70,0.72)';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(toX(-32), toY(2));
      ctx.lineTo(toX(32), toY(2));
      ctx.stroke();

      ctx.strokeStyle = 'rgba(72,102,190,0.52)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(toX(-32), toY(-7.5));
      ctx.lineTo(toX(32), toY(-7.5));
      ctx.stroke();

      ctx.strokeStyle = 'rgba(235,214,148,0.55)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(toX(-32), toY(-12.5));
      ctx.lineTo(toX(32), toY(-12.5));
      ctx.stroke();

      ctx.fillStyle = 'rgba(235,244,252,0.65)';
      ctx.font = '10px ui-monospace, monospace';
      ctx.fillText('ARTERIAL TRUNK (ARTERIOTOMY)', toX(-16), toY(6.5));
      ctx.fillText('COMPANION VEIN / NERVE', toX(-14), toY(-15));
    } else if (pType === 'appendectomy') {
      // Cecum & Appendix & Ureter
      ctx.fillStyle = 'rgba(205,132,126,0.18)';
      ctx.strokeStyle = 'rgba(218,150,142,0.5)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(toX(-16), toY(4), 38, 28, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = 'rgba(214,108,108,0.72)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(toX(-10), toY(3));
      ctx.lineTo(toX(2), toY(0));
      ctx.lineTo(toX(14), toY(-5));
      ctx.stroke();

      ctx.strokeStyle = 'rgba(240,218,128,0.6)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(toX(-8), toY(-20));
      ctx.lineTo(toX(-12), toY(20));
      ctx.stroke();

      ctx.fillStyle = 'rgba(220,236,248,0.65)';
      ctx.font = '10px ui-monospace, monospace';
      ctx.fillText('CECUM', toX(-22), toY(11));
      ctx.fillText('APPENDIX', toX(4), toY(3.5));
      ctx.fillText('URETER', toX(-18), toY(-17));
    } else if (pType === 'orthopedics') {
      // AP Right Femur Shaft, Fracture Zone, Medial Femoral NV Bundle & Posterior Sciatic Zone
      ctx.fillStyle = 'rgba(224,234,244,0.18)';
      ctx.strokeStyle = 'rgba(224,238,248,0.65)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.roundRect(toX(-16), toY(3.5), toX(15) - toX(-16), toY(-3.5) - toY(3.5), 8);
      ctx.fill();
      ctx.stroke();

      // Intramedullary canal line
      ctx.strokeStyle = 'rgba(116,232,214,0.45)';
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.moveTo(toX(-14), toY(0));
      ctx.lineTo(toX(14), toY(0));
      ctx.stroke();

      // Medial Femoral Neurovascular Hazard (inferior)
      ctx.fillStyle = 'rgba(235,58,76,0.2)';
      ctx.strokeStyle = 'rgba(255,104,120,0.85)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(toX(0), toY(-11.5), 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Sciatic Nerve / Posterior Cortex Hazard (superior)
      ctx.fillStyle = 'rgba(255,196,86,0.18)';
      ctx.strokeStyle = 'rgba(255,204,102,0.8)';
      ctx.beginPath();
      ctx.arc(toX(-3.5), toY(11.5), 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(232,244,252,0.72)';
      ctx.font = '10px ui-monospace, monospace';
      ctx.fillText('FEMORAL SHAFT / IM NAIL AXIS', toX(-14), toY(5.6));
      ctx.fillStyle = 'rgba(255,134,148,0.85)';
      ctx.fillText('MEDIAL FEMORAL NV BUNDLE', toX(-10), toY(-16.5));
      ctx.fillStyle = 'rgba(255,214,120,0.85)';
      ctx.fillText('SCIATIC / POST. CORTEX', toX(-12), toY(16.2));
    } else if (pType === 'cabg') {
      // Anterior Beating Myocardium, Mid-LAD Coronary Groove, Incoming Pedicled LIMA, LV Free Wall & Phrenic Hazards
      ctx.fillStyle = 'rgba(176,56,70,0.22)';
      ctx.strokeStyle = 'rgba(220,96,110,0.55)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(toX(0), toY(-1), 62, 74, -0.06, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Mid-LAD coronary artery longitudinal axis
      ctx.strokeStyle = 'rgba(228,68,84,0.85)';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(toX(-0.4), toY(16));
      ctx.lineTo(toX(0.4), toY(-15));
      ctx.stroke();

      // Incoming Pedicled LIMA Conduit
      ctx.strokeStyle = 'rgba(84,216,184,0.78)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(toX(-12), toY(15));
      ctx.quadraticCurveTo(toX(-5), toY(7), toX(-0.8), toY(2));
      ctx.stroke();

      // LV Free-Wall / 1st Diagonal Hazard (right lateral)
      ctx.fillStyle = 'rgba(235,58,76,0.22)';
      ctx.strokeStyle = 'rgba(255,104,120,0.85)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(toX(13.5), toY(-2.0), 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Left Phrenic Nerve / LIMA Pedicle Hazard (upper-left)
      ctx.fillStyle = 'rgba(255,196,86,0.18)';
      ctx.strokeStyle = 'rgba(255,204,102,0.8)';
      ctx.beginPath();
      ctx.arc(toX(-14.5), toY(9.5), 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(232,244,252,0.75)';
      ctx.font = '10px ui-monospace, monospace';
      ctx.fillText('MID-LAD / LIMA GRAFT', toX(-6), toY(17.5));
      ctx.fillStyle = 'rgba(255,134,148,0.85)';
      ctx.fillText('LV FREE WALL / D1', toX(9.5), toY(-7.8));
      ctx.fillStyle = 'rgba(255,214,120,0.85)';
      ctx.fillText('PHRENIC / PEDICLE', toX(-22), toY(15.2));
    } else {
      // Cholecystectomy: Gallbladder, Cystic Duct/Artery, CBD danger zone
      ctx.fillStyle = 'rgba(84,158,112,0.18)';
      ctx.strokeStyle = 'rgba(104,194,138,0.52)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(toX(-16), toY(10), 42, 24, -0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255,154,74,0.22)';
      ctx.lineWidth = 16;
      ctx.beginPath();
      ctx.moveTo(toX(12.5), toY(18));
      ctx.lineTo(toX(13.0), toY(-18));
      ctx.stroke();

      ctx.strokeStyle = 'rgba(116,178,108,0.85)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(toX(12.5), toY(18));
      ctx.lineTo(toX(13.0), toY(-18));
      ctx.stroke();

      ctx.fillStyle = 'rgba(220,236,248,0.65)';
      ctx.font = '10px ui-monospace, monospace';
      ctx.fillText('GALLBLADDER', toX(-24), toY(16));
      ctx.fillText('CBD DANGER ZONE', toX(15), toY(-15));
    }
    ctx.restore();
  }

  function renderKinematicFrame(canvas, record, timeS, options = {}) {
    if (!canvas || !canvas.getContext) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;

    ctx.fillStyle = '#07111a';
    ctx.fillRect(0, 0, w, h);

    // Coordinate transform: surgical world x in [-34, 34], y in [-22, 22]
    const padX = 28;
    const padY = 26;
    const toX = (wx) => padX + ((wx + 34) / 68) * (w - padX * 2);
    const toY = (wy) => h - padY - ((wy + 22) / 44) * (h - padY * 2);

    // Subtle millimeter grid
    ctx.strokeStyle = 'rgba(115, 165, 200, 0.09)';
    ctx.lineWidth = 1;
    for (let gx = -30; gx <= 30; gx += 10) {
      ctx.beginPath();
      ctx.moveTo(toX(gx), padY);
      ctx.lineTo(toX(gx), h - padY);
      ctx.stroke();
    }
    for (let gy = -20; gy <= 20; gy += 10) {
      ctx.beginPath();
      ctx.moveTo(padX, toY(gy));
      ctx.lineTo(w - padX, toY(gy));
      ctx.stroke();
    }

    const pType = record?.procedureType || 'cholecystectomy';
    drawAnatomyBackdrop(ctx, pType, toX, toY);

    // Optional Attending Ideal Benchmark Trajectory Overlay (gold dashed path)
    const showBenchmark = options.showBenchmark !== false;
    if (showBenchmark) {
      const pts = ATTENDING_BENCHMARKS[pType] || ATTENDING_BENCHMARKS.cholecystectomy;
      if (pts && pts.length >= 2) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 224, 112, 0.55)';
        ctx.lineWidth = 2.0;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        pts.forEach((pt, idx) => {
          const px = toX(pt[0]);
          const py = toY(pt[1]);
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.stroke();
        ctx.setLineDash([]);
        // Small diamond waypoints
        ctx.fillStyle = 'rgba(255, 224, 112, 0.72)';
        for (const pt of pts) {
          ctx.beginPath();
          ctx.arc(toX(pt[0]), toY(pt[1]), 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
        // Top-right Benchmark Legend Pill
        ctx.fillStyle = 'rgba(10, 22, 34, 0.84)';
        ctx.fillRect(w - 204, 8, 194, 24);
        ctx.strokeStyle = 'rgba(255, 224, 112, 0.85)';
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(w - 194, 20);
        ctx.lineTo(w - 170, 20);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#ffe070';
        ctx.font = '700 10.5px ui-monospace, monospace';
        ctx.fillText('ATTENDING BENCHMARK', w - 164, 24);
        ctx.restore();
      }
    }

    const { index, frame, frames } = frameAtTime(record, timeS);
    if (!frames.length || !frame) {
      ctx.fillStyle = '#8fa9be';
      ctx.font = '13px system-ui, sans-serif';
      ctx.fillText('No kinematic telemetry frames recorded for this case.', 28, h / 2);
      return;
    }

    // Draw Left-hand trajectory (mint) & Right-hand trajectory (amber) up to current playhead
    const drawTrail = (isLeft, strokeBase) => {
      for (let i = 1; i <= index; i++) {
        const a = frames[i - 1];
        const b = frames[i];
        const ageRatio = 0.22 + 0.78 * (i / Math.max(1, index));
        ctx.strokeStyle = strokeBase.replace('ALPHA', ageRatio.toFixed(2));
        ctx.lineWidth = isLeft ? 2.0 : 2.5;
        ctx.beginPath();
        ctx.moveTo(toX(isLeft ? a.lx : a.rx), toY(isLeft ? a.ly : a.ry));
        ctx.lineTo(toX(isLeft ? b.lx : b.rx), toY(isLeft ? b.ly : b.ry));
        ctx.stroke();
      }
    };
    drawTrail(true, 'rgba(94, 242, 214, ALPHA)');
    drawTrail(false, 'rgba(255, 190, 85, ALPHA)');

    // Mark coaching cues along the trajectory where they occurred
    const cues = coachingCues(record);
    for (const cue of cues) {
      if (cue.s > frame.s + 0.05) continue;
      const cueHit = frameAtTime(record, cue.s).frame;
      if (!cueHit) continue;
      const cx = toX(cueHit.rx);
      const cy = toY(cueHit.ry);
      ctx.beginPath();
      ctx.arc(cx, cy, cue.severity === 'critical' ? 6.5 : 4.5, 0, Math.PI * 2);
      ctx.fillStyle =
        cue.severity === 'critical'
          ? '#ff4d5c'
          : cue.severity === 'warn'
            ? '#ffb84d'
            : cue.severity === 'good'
              ? '#4ef2b8'
              : '#6bb8ff';
      ctx.fill();
      ctx.strokeStyle = '#07111a';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // Active Left Hand & Right Hand Tips
    const lx = toX(frame.lx);
    const ly = toY(frame.ly);
    const rx = toX(frame.rx);
    const ry = toY(frame.ry);

    ctx.beginPath();
    ctx.arc(lx, ly, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#5ef2d6';
    ctx.fill();
    ctx.strokeStyle = '#07111a';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(rx, ry, 8, 0, Math.PI * 2);
    ctx.fillStyle = '#ffbe55';
    ctx.fill();
    ctx.strokeStyle = '#07111a';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.font = '700 11px ui-monospace, monospace';
    ctx.fillStyle = '#5ef2d6';
    ctx.fillText('L-GRASP', Math.min(w - 72, lx + 10), Math.max(18, ly - 8));
    ctx.fillStyle = '#ffbe55';
    ctx.fillText(`R-${frame.tool.toUpperCase()}`, Math.min(w - 92, rx + 10), Math.max(18, ry - 8));

    // Top-left HUD strip
    ctx.fillStyle = 'rgba(10, 22, 34, 0.84)';
    ctx.fillRect(10, 8, 310, 24);
    ctx.fillStyle = '#dcebf7';
    ctx.font = '600 11px ui-monospace, monospace';
    ctx.fillText(
      `T=${frame.s.toFixed(1)}s · PHASE: ${frame.phase.replace(/_/g, ' ').toUpperCase()} · TOOL: ${frame.tool.toUpperCase()}`,
      16,
      24
    );
  }

  function renderVitalsChart(canvas, record, timeS) {
    if (!canvas || !canvas.getContext) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;

    ctx.fillStyle = '#08121c';
    ctx.fillRect(0, 0, w, h);

    const { frame, frames } = frameAtTime(record, timeS);
    const maxS = Math.max(1, Number(record?.durationS) || (frames.length ? frames[frames.length - 1].s : 1));
    const padL = 36;
    const padR = 14;
    const padT = 22;
    const padB = 20;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const toX = (s) => padL + (Math.min(maxS, Math.max(0, s)) / maxS) * plotW;

    // Horizontal reference lines
    ctx.strokeStyle = 'rgba(130, 175, 208, 0.14)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 3; i++) {
      const y = padT + (plotH * i) / 3;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(w - padR, y);
      ctx.stroke();
    }

    if (frames.length >= 2) {
      const drawSeries = (getter, minV, maxV, color) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        frames.forEach((f, idx) => {
          const v = Math.max(minV, Math.min(maxV, getter(f)));
          const x = toX(f.s);
          const y = padT + plotH - ((v - minV) / (maxV - minV)) * plotH;
          if (idx === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
      };
      drawSeries((f) => f.hr, 50, 150, '#4ef2a8');
      drawSeries((f) => f.sys, 60, 150, '#ffbe55');
      drawSeries((f) => f.eblMl, 0, Math.max(120, ...frames.map((f) => f.eblMl + 10)), '#ff5964');
    }

    // Coaching cue tick pins along top of chart
    for (const cue of coachingCues(record)) {
      const cx = toX(cue.s);
      ctx.strokeStyle =
        cue.severity === 'critical'
          ? 'rgba(255,77,92,0.75)'
          : cue.severity === 'warn'
            ? 'rgba(255,184,77,0.65)'
            : 'rgba(78,242,184,0.6)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(cx, padT);
      ctx.lineTo(cx, padT + 9);
      ctx.stroke();
    }

    // Playhead vertical line
    const px = toX(timeS);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(px, padT - 4);
    ctx.lineTo(px, h - padB);
    ctx.stroke();

    // Legend
    ctx.font = '600 10px ui-monospace, monospace';
    ctx.fillStyle = '#4ef2a8';
    ctx.fillText(`HR ${frame ? frame.hr : '--'} bpm`, padL, 14);
    ctx.fillStyle = '#ffbe55';
    ctx.fillText(`SYS ${frame ? frame.sys : '--'} mmHg`, padL + 105, 14);
    ctx.fillStyle = '#ff5964';
    ctx.fillText(`EBL ${frame ? frame.eblMl.toFixed(1) : '0.0'} mL`, padL + 225, 14);
  }

  const api = {
    ATTENDING_BENCHMARKS,
    benchmarkPathMm,
    parseFrame,
    coachingCues,
    analyzeKinematics,
    frameAtTime,
    renderKinematicFrame,
    renderVitalsChart,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.OmegaReplay = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
