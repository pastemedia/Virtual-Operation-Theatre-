// Structured OSATS / GOALS Surgical Competency Evaluator & Verifiable Operative Note Engine
// Supports both Laparoscopic Cholecystectomy and Laparoscopic Appendectomy.
// All scores are deterministically recomputed from recorded tick timelines and operative metrics.
(function (root) {
  'use strict';

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  function verifyMonotonicEvents(events, errors) {
    let prevTick = -1;
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (!ev || !Number.isSafeInteger(ev.tick) || ev.tick < prevTick || typeof ev.type !== 'string') {
        errors.push(`Invalid or out-of-order event at index ${i}`);
        return false;
      }
      prevTick = ev.tick;
    }
    return true;
  }

  function verifyCholecystectomyTimeline(record) {
    const errors = [];
    if (!record || typeof record !== 'object') {
      return { valid: false, errors: ['Missing case record'] };
    }
    const events = Array.isArray(record.events) ? record.events : [];
    const metrics = record.metrics || {};
    verifyMonotonicEvents(events, errors);

    const firstOf = (type) => events.find((e) => e.type === type);
    const allOf = (type) => events.filter((e) => e.type === type);

    const timeoutEv = firstOf('who_timeout_complete');
    const cvsEv = firstOf('cvs_confirmed');
    const clipEvs = allOf('clip_applied');
    const cutEvs = allOf('structure_divided');

    if (record.completed) {
      if (!timeoutEv) errors.push('Completed case missing WHO Surgical Safety Time-Out record');
      if (!cvsEv) errors.push('Completed case missing Critical View of Safety confirmation');
      const arteryClips = clipEvs.filter((e) => e.structure === 'cystic_artery');
      const ductClips = clipEvs.filter((e) => e.structure === 'cystic_duct');
      if (arteryClips.length < 3 || ductClips.length < 3) {
        errors.push('Completed case requires 3 clips (2 proximal, 1 distal) on both cystic artery and cystic duct');
      }
      const dividedArtery = cutEvs.find((e) => e.structure === 'cystic_artery');
      const dividedDuct = cutEvs.find((e) => e.structure === 'cystic_duct');
      if (!dividedArtery || !dividedDuct) {
        errors.push('Completed case missing division of cystic artery and cystic duct');
      } else {
        const lastArteryClip = arteryClips[arteryClips.length - 1];
        const lastDuctClip = ductClips[ductClips.length - 1];
        if (lastArteryClip && dividedArtery.tick < lastArteryClip.tick) {
          errors.push('Cystic artery divided prior to completing clip placement');
        }
        if (lastDuctClip && dividedDuct.tick < lastDuctClip.tick) {
          errors.push('Cystic duct divided prior to completing clip placement');
        }
      }
      if ((metrics.bedCleared || 0) < (metrics.bedTotal || 5)) {
        errors.push('Gallbladder liver bed dissection incomplete');
      }
      if (metrics.activeBleed) {
        errors.push('Case ended with active uncontrolled bleeding');
      }
    }

    return {
      valid: errors.length === 0,
      errors,
      cvsConfirmedBeforeClipping: !!(
        cvsEv &&
        clipEvs.length > 0 &&
        clipEvs.every((c) => c.tick >= cvsEv.tick)
      ),
    };
  }

  function verifyAppendectomyTimeline(record) {
    const errors = [];
    if (!record || typeof record !== 'object') {
      return { valid: false, errors: ['Missing case record'] };
    }
    const events = Array.isArray(record.events) ? record.events : [];
    const metrics = record.metrics || {};
    verifyMonotonicEvents(events, errors);

    const firstOf = (type) => events.find((e) => e.type === type);
    const allOf = (type) => events.filter((e) => e.type === type);

    const timeoutEv = firstOf('who_timeout_complete');
    const arteryEv = firstOf('artery_controlled');
    const mesoDivEv = firstOf('mesoappendix_divided');
    const baseViewEv = firstOf('base_view_confirmed');
    const ligEvs = allOf('ligature_applied');
    const divEv = firstOf('appendix_divided');

    if (record.completed) {
      if (!timeoutEv) errors.push('Completed appendectomy missing WHO Time-Out record');
      if (!arteryEv || !mesoDivEv) errors.push('Appendiceal artery control & mesoappendix division required');
      else if (mesoDivEv.tick < arteryEv.tick) errors.push('Mesoappendix divided prior to appendiceal artery control');
      if (!baseViewEv) errors.push('Cecal-appendiceal base view confirmation missing');
      if (ligEvs.length < 3) errors.push('Requires 3 base ligatures (2 proximal, 1 distal)');
      if (!divEv) errors.push('Appendiceal base division missing');
      else if (ligEvs.length >= 3 && divEv.tick < ligEvs[2].tick) {
        errors.push('Appendix divided prior to completing 2+1 base ligation');
      }
      if (!metrics.specimenBagged) errors.push('Specimen Endobag extraction incomplete');
      if (metrics.activeBleed) errors.push('Case ended with active bleeding');
    }

    return {
      valid: errors.length === 0,
      errors,
      cvsConfirmedBeforeClipping: !!(
        baseViewEv &&
        ligEvs.length > 0 &&
        ligEvs.every((l) => l.tick >= baseViewEv.tick)
      ),
    };
  }

  function evaluateAppendectomyOSATS(record) {
    const m = record?.metrics || {};
    const verification = verifyAppendectomyTimeline(record);
    const durationS = Number.isFinite(record?.durationS) ? record.durationS : 0;

    const depthPerception = clamp(
      Number((5.0 - 0.35 * (m.offTargetActions || 0) - 0.45 * (m.instrumentCollisions || 0) - 0.3 * (m.clipAngleErrors || 0)).toFixed(1)),
      1.0,
      5.0
    );

    const tractionRatio = Number.isFinite(m.tractionQualityRatio) ? m.tractionQualityRatio : 1;
    const bimanualDexterity = clamp(
      Number((5.0 - (1 - clamp(tractionRatio, 0, 1)) * 2.2 - 0.35 * (m.tractionSlips || 0) - 0.5 * (m.tractionTears || 0)).toFixed(1)),
      1.0,
      5.0
    );

    const targetSeconds = record?.caseId === 'perforated_appendicitis' ? 280 : 210;
    const overtimePenalty = durationS > targetSeconds ? ((durationS - targetSeconds) / 90) * 0.7 : 0;
    const efficiency = clamp(
      Number((5.0 - overtimePenalty - 0.25 * (m.wrongToolAttempts || 0) - 0.15 * Math.max(0, (m.toolExchanges || 0) - 10)).toFixed(1)),
      1.0,
      5.0
    );

    const tissueHandling = clamp(
      Number(
        (
          5.0 -
          0.7 * (m.tractionTears || 0) -
          0.45 * (m.thermalWarnings || 0) -
          (m.ureterInjury ? 3.5 : 0) -
          (m.contaminationSpill ? 1.8 : 0)
        ).toFixed(1)
      ),
      1.0,
      5.0
    );

    let safetyScore = 5.0;
    if (!m.baseViewConfirmed) safetyScore -= 2.2;
    if (m.prematureLigationAttempts > 0) safetyScore -= Math.min(2.0, 1.0 * m.prematureLigationAttempts);
    if (m.ureterProximityWarnings > 0) safetyScore -= Math.min(1.5, 0.5 * m.ureterProximityWarnings);
    if (m.ureterInjury || m.contaminationSpill) safetyScore = 1.0;
    if ((m.baseLigatures || 0) < 3) safetyScore -= 1.0;
    const anatomicalMastery = clamp(Number(safetyScore.toFixed(1)), 1.0, 5.0);

    const ebl = Number.isFinite(m.eblMl) ? m.eblMl : 0;
    let crisisScore = 5.0;
    if (ebl > 40) crisisScore -= Math.min(2.5, ((ebl - 40) / 100) * 1.2);
    if ((m.uncontrolledBleedSeconds || 0) > 8) crisisScore -= Math.min(1.5, ((m.uncontrolledBleedSeconds - 8) / 10) * 0.75);
    if ((m.residualPurulentMl || 0) > 8) crisisScore -= 1.0;
    if (m.activeBleed) crisisScore = 1.0;
    const crisisManagement = clamp(Number(crisisScore.toFixed(1)), 1.0, 5.0);

    const domains = [
      { id: 'depth_perception', name: 'Depth Perception & Spatial Control', score: depthPerception, detail: `${m.offTargetActions || 0} off-target · ${m.clipAngleErrors || 0} jaw-angle errors` },
      { id: 'bimanual_dexterity', name: 'Bimanual Dexterity & Retraction', score: bimanualDexterity, detail: `${Math.round(clamp(tractionRatio, 0, 1) * 100)}% stable elevation · ${m.tractionSlips || 0} slips` },
      { id: 'efficiency', name: 'Efficiency & Flow of Operation', score: efficiency, detail: `${durationS.toFixed(1)} s operative time · ${m.toolExchanges || 0} tool changes` },
      { id: 'tissue_handling', name: 'Tissue Handling & Ureter Safety', score: tissueHandling, detail: `${m.tractionTears || 0} tears · ${m.thermalWarnings || 0} thermal alerts${m.ureterInjury ? ' · URETER INJURY' : ''}` },
      { id: 'base_mastery', name: 'Mesoappendix Control & Base Ligation', score: anatomicalMastery, detail: `${m.baseViewConfirmed ? 'Base verified' : 'Base NOT verified'} · ${m.baseLigatures || 0}/3 ligatures · ${m.arteryControlled ? 'Artery secured' : 'Artery open'}` },
      { id: 'hemostasis', name: 'Hemostasis & Peritoneal Lavage', score: crisisManagement, detail: `EBL ${ebl.toFixed(0)} mL · residual RLQ fluid ${(m.residualPurulentMl || 0).toFixed(0)} mL` },
    ];

    const weights = [0.14, 0.16, 0.12, 0.18, 0.24, 0.16];
    const weightedAvg = domains.reduce((acc, d, idx) => acc + d.score * weights[idx], 0);
    let composite = Math.round(((weightedAvg - 1) / 4) * 100);

    const criticalSafetyEvents = [];
    if (m.ureterInjury) {
      criticalSafetyEvents.push('Right Ureter / Iliac Vessel Injury (Critical Safety Event)');
      composite = Math.min(composite, 45);
    }
    if (m.contaminationSpill) {
      criticalSafetyEvents.push('Intra-peritoneal Fecal / Appendicolith Spill (Unligated Division)');
      composite = Math.min(composite, 50);
    }
    if (m.prematureLigationAttempts > 0) {
      criticalSafetyEvents.push(`Attempted base ligation prior to clear base view (${m.prematureLigationAttempts}×)`);
    }
    if (!record?.completed) composite = null;

    let tier = 'Incomplete';
    if (record?.completed) {
      if (!verification.valid || m.ureterInjury || m.contaminationSpill) tier = 'Remediation Required';
      else if (composite >= 90 && criticalSafetyEvents.length === 0) tier = 'Attending Ready';
      else if (composite >= 80) tier = 'Proficient';
      else if (composite >= 65) tier = 'Developing';
      else tier = 'Remediation Required';
    }

    return {
      rubric: 'OSATS / GOALS (Synthetic Appendectomy Assessment)',
      completed: !!record?.completed,
      verified: verification.valid,
      verificationErrors: verification.errors,
      cvsConfirmedBeforeClipping: verification.cvsConfirmedBeforeClipping,
      compositeScore: composite,
      tier,
      criticalSafetyEvents,
      domains,
    };
  }

  function verifyVascularTimeline(record) {
    const errors = [];
    if (!record || typeof record !== 'object') {
      return { valid: false, errors: ['Missing case record'] };
    }
    const events = Array.isArray(record.events) ? record.events : [];
    const metrics = record.metrics || {};
    verifyMonotonicEvents(events, errors);

    const firstOf = (type) => events.find((e) => e.type === type);
    const allOf = (type) => events.filter((e) => e.type === type);

    const timeoutEv = firstOf('who_timeout_complete');
    const clampEvs = allOf('clamp_applied');
    const prepEv = firstOf('intimal_edges_confirmed');
    const sutureEvs = allOf('suture_placed');
    const releaseEvs = allOf('clamp_released');
    const dopplerEv = firstOf('doppler_confirmed');

    if (record.completed) {
      if (!timeoutEv) errors.push('Completed vascular repair missing WHO Trauma Time-Out');
      if (clampEvs.length < 2) errors.push('Requires both proximal and distal vascular clamp application');
      if (!prepEv) errors.push('Intimal edge preparation confirmation missing');
      if (sutureEvs.length < 6) errors.push('Requires 6 continuous Prolene arterial suture bites');
      if (releaseEvs.length < 2) errors.push('Both vascular clamps must be released to restore flow');
      else if (sutureEvs.length >= 6 && releaseEvs[0].tick < sutureEvs[5].tick) {
        errors.push('Vascular clamp released prior to completing 6/6 arterial sutures');
      }
      if (!dopplerEv) errors.push('Distal arterial Doppler patency confirmation missing');
      if (metrics.activeBleed) errors.push('Case ended with active arterial hemorrhage');
    }

    return {
      valid: errors.length === 0,
      errors,
      cvsConfirmedBeforeClipping: !!(
        prepEv &&
        sutureEvs.length > 0 &&
        sutureEvs.every((s) => s.tick >= prepEv.tick)
      ),
    };
  }

  function evaluateVascularOSATS(record) {
    const m = record?.metrics || {};
    const verification = verifyVascularTimeline(record);
    const durationS = Number.isFinite(record?.durationS) ? record.durationS : 0;

    const depthPerception = clamp(
      Number((5.0 - 0.35 * (m.offTargetActions || 0) - 0.45 * (m.instrumentCollisions || 0) - 0.3 * (m.clipAngleErrors || 0)).toFixed(1)),
      1.0,
      5.0
    );

    const tractionRatio = Number.isFinite(m.tractionQualityRatio) ? m.tractionQualityRatio : 1;
    const bimanualDexterity = clamp(
      Number((5.0 - (1 - clamp(tractionRatio, 0, 1)) * 2.0 - 0.35 * (m.tractionSlips || 0)).toFixed(1)),
      1.0,
      5.0
    );

    const clampS = Number.isFinite(m.clampTimeS) ? m.clampTimeS : 0;
    const maxIschemia = m.maxIschemiaS || 150;
    const ischemiaPenalty = clampS > maxIschemia ? ((clampS - maxIschemia) / 45) * 1.0 : 0;
    const efficiency = clamp(
      Number((5.0 - ischemiaPenalty - 0.25 * (m.wrongToolAttempts || 0) - 0.15 * Math.max(0, (m.toolExchanges || 0) - 10)).toFixed(1)),
      1.0,
      5.0
    );

    const tissueHandling = clamp(
      Number((5.0 - (m.nerveVeinInjury ? 3.5 : 0) - (m.sutureBlowout ? 2.5 : 0) - 0.5 * (m.prematureSutureAttempts || 0)).toFixed(1)),
      1.0,
      5.0
    );

    let vascularTech = 5.0;
    if (!m.edgesConfirmed) vascularTech -= 2.0;
    if ((m.suturesPlaced || 0) < 6) vascularTech -= 1.5;
    if (!m.distalUnclampedFirst) vascularTech -= 0.8;
    if (!m.dopplerVerified) vascularTech -= 1.2;
    if (m.sutureBlowout || m.nerveVeinInjury) vascularTech = 1.0;
    const anatomicalMastery = clamp(Number(vascularTech.toFixed(1)), 1.0, 5.0);

    const extraEbl = Math.max(0, (m.eblMl || 0) - (m.initialEblMl || 0));
    let crisisScore = 5.0;
    if (extraEbl > 120) crisisScore -= Math.min(2.5, ((extraEbl - 120) / 180) * 1.5);
    if ((m.uncontrolledBleedSeconds || 0) > 10) crisisScore -= Math.min(1.5, ((m.uncontrolledBleedSeconds - 10) / 12) * 0.8);
    if (m.activeBleed) crisisScore = 1.0;
    const crisisManagement = clamp(Number(crisisScore.toFixed(1)), 1.0, 5.0);

    const domains = [
      { id: 'depth_perception', name: 'Needle & Clamp Precision', score: depthPerception, detail: `${m.offTargetActions || 0} off-target · ${m.clipAngleErrors || 0} angle errors` },
      { id: 'bimanual_dexterity', name: 'Vessel Wall Stabilization', score: bimanualDexterity, detail: `${Math.round(clamp(tractionRatio, 0, 1) * 100)}% stabilized suturing` },
      { id: 'efficiency', name: 'Ischemia Clamp Time & Flow', score: efficiency, detail: `Clamp time ${clampS.toFixed(1)} s (limit ${maxIschemia} s) · ${durationS.toFixed(1)} s total` },
      { id: 'tissue_handling', name: 'Vein/Nerve Preservation & Intima', score: tissueHandling, detail: `${m.nerveVeinInjury ? 'NERVE/VEIN INJURY' : 'Vein & nerve intact'}${m.sutureBlowout ? ' · BLOWOUT' : ''}` },
      { id: 'vascular_mastery', name: 'Anastomosis, De-Airing & Doppler', score: anatomicalMastery, detail: `${m.suturesPlaced || 0}/6 sutures · ${m.distalUnclampedFirst ? 'Distal-first de-air ✓' : 'Proximal unclamped first'} · ${m.dopplerVerified ? 'Doppler ✓' : 'No Doppler'}` },
      { id: 'hemostasis', name: 'Hemorrhage Arrest & Resuscitation', score: crisisManagement, detail: `Intra-op EBL +${extraEbl.toFixed(0)} mL (Total ${(m.eblMl || 0).toFixed(0)} mL)` },
    ];

    const weights = [0.14, 0.12, 0.16, 0.18, 0.24, 0.16];
    const weightedAvg = domains.reduce((acc, d, idx) => acc + d.score * weights[idx], 0);
    let composite = Math.round(((weightedAvg - 1) / 4) * 100);

    const criticalSafetyEvents = [];
    if (m.nerveVeinInjury) {
      criticalSafetyEvents.push('Iatrogenic Companion Vein / Adjacent Nerve Injury');
      composite = Math.min(composite, 45);
    }
    if (m.sutureBlowout) {
      criticalSafetyEvents.push('Catastrophic Suture-Line Blowout (Unclamped Prior to 6/6 Sutures)');
      composite = Math.min(composite, 45);
    }
    if (!m.distalUnclampedFirst && m.proximalReleased) {
      criticalSafetyEvents.push('Released Proximal Clamp Before Distal De-Airing (Embolism Risk)');
    }
    if (!record?.completed) composite = null;

    let tier = 'Incomplete';
    if (record?.completed) {
      if (!verification.valid || m.nerveVeinInjury || m.sutureBlowout) tier = 'Remediation Required';
      else if (composite >= 90 && criticalSafetyEvents.length === 0) tier = 'Attending Ready';
      else if (composite >= 80) tier = 'Proficient';
      else if (composite >= 65) tier = 'Developing';
      else tier = 'Remediation Required';
    }

    return {
      rubric: 'OSATS / GOALS (Synthetic Vascular Trauma Assessment)',
      completed: !!record?.completed,
      verified: verification.valid,
      verificationErrors: verification.errors,
      cvsConfirmedBeforeClipping: verification.cvsConfirmedBeforeClipping,
      compositeScore: composite,
      tier,
      criticalSafetyEvents,
      domains,
    };
  }

  function verifyHerniaTimeline(record) {
    const errors = [];
    if (!record || typeof record !== 'object') {
      return { valid: false, errors: ['Missing case record'] };
    }
    const events = Array.isArray(record.events) ? record.events : [];
    const metrics = record.metrics || {};
    verifyMonotonicEvents(events, errors);

    const firstOf = (type) => events.find((e) => e.type === type);
    const allOf = (type) => events.filter((e) => e.type === type);

    const timeoutEv = firstOf('who_timeout_complete');
    const mpoEv = firstOf('mpo_confirmed');
    const meshEv = firstOf('mesh_deployed');
    const tackEvs = allOf('tack_placed');
    const closeEvs = allOf('flap_sutured');

    if (record.completed) {
      if (!timeoutEv) errors.push('Completed TAPP repair missing WHO Time-Out');
      if (!mpoEv) errors.push('Critical View of Myopectineal Orifice (CV-MPO) confirmation missing');
      if (!meshEv) errors.push('15x10 cm prosthetic mesh deployment missing');
      if (tackEvs.length < 4) errors.push('Requires 4 safe superior/Cooper mesh fixation tacks');
      if (closeEvs.length < 3) errors.push('Peritoneal flap closure incomplete (requires 3 closure stitches)');
      if (mpoEv && tackEvs.some((t) => t.tick < mpoEv.tick)) errors.push('Tack placed before CV-MPO confirmation');
      if (metrics.activeBleed) errors.push('Case ended with active bleeding');
    }

    return {
      valid: errors.length === 0,
      errors,
      cvsConfirmedBeforeClipping: !!(mpoEv && tackEvs.length > 0 && tackEvs.every((t) => t.tick >= mpoEv.tick)),
    };
  }

  function evaluateHerniaOSATS(record) {
    const m = record?.metrics || {};
    const verification = verifyHerniaTimeline(record);
    const durationS = Number.isFinite(record?.durationS) ? record.durationS : 0;

    const depthPerception = clamp(
      Number((5.0 - 0.35 * (m.offTargetActions || 0) - 0.45 * (m.instrumentCollisions || 0)).toFixed(1)),
      1.0,
      5.0
    );

    const tractionRatio = Number.isFinite(m.tractionQualityRatio) ? m.tractionQualityRatio : 1;
    const bimanualDexterity = clamp(
      Number((5.0 - (1 - clamp(tractionRatio, 0, 1)) * 2.0 - 0.35 * (m.tractionSlips || 0)).toFixed(1)),
      1.0,
      5.0
    );

    const targetSeconds = record?.caseId === 'sliding_inguinal' ? 280 : 220;
    const overtimePenalty = durationS > targetSeconds ? ((durationS - targetSeconds) / 90) * 0.7 : 0;
    const efficiency = clamp(
      Number((5.0 - overtimePenalty - 0.25 * (m.wrongToolAttempts || 0) - 0.15 * Math.max(0, (m.toolExchanges || 0) - 10)).toFixed(1)),
      1.0,
      5.0
    );

    const tissueHandling = clamp(
      Number((5.0 - (m.doomViolation ? 3.5 : 0) - (m.painViolation ? 3.2 : 0) - 0.6 * (m.prematureTackAttempts || 0)).toFixed(1)),
      1.0,
      5.0
    );

    let mpoScore = 5.0;
    if (!m.mpoConfirmed) mpoScore -= 2.2;
    if (!m.meshDeployed) mpoScore -= 1.5;
    if ((m.tacksPlaced || 0) < 4) mpoScore -= 1.0;
    if ((m.closurePlaced || 0) < 3) mpoScore -= 1.0;
    if (m.doomViolation || m.painViolation) mpoScore = 1.0;
    const anatomicalMastery = clamp(Number(mpoScore.toFixed(1)), 1.0, 5.0);

    const ebl = Number.isFinite(m.eblMl) ? m.eblMl : 0;
    let crisisScore = 5.0;
    if (ebl > 40) crisisScore -= Math.min(2.5, ((ebl - 40) / 100) * 1.2);
    if (m.activeBleed) crisisScore = 1.0;
    const crisisManagement = clamp(Number(crisisScore.toFixed(1)), 1.0, 5.0);

    const domains = [
      { id: 'depth_perception', name: 'Preperitoneal Spatial Control', score: depthPerception, detail: `${m.offTargetActions || 0} off-target · ${m.instrumentCollisions || 0} collisions` },
      { id: 'bimanual_dexterity', name: 'Flap & Sac Retraction', score: bimanualDexterity, detail: `${Math.round(clamp(tractionRatio, 0, 1) * 100)}% stable retraction` },
      { id: 'efficiency', name: 'Efficiency & Operative Flow', score: efficiency, detail: `${durationS.toFixed(1)} s operative time · ${m.toolExchanges || 0} tool changes` },
      { id: 'tissue_handling', name: 'Triangle of Doom & Pain Safety', score: tissueHandling, detail: `${m.doomViolation ? 'TRIANGLE OF DOOM VIOLATION' : 'Iliac vessels intact'} · ${m.painViolation ? 'NERVE VIOLATION' : 'Nerves intact'}` },
      { id: 'mpo_mastery', name: 'CV-MPO, Mesh Fixation & Flap Closure', score: anatomicalMastery, detail: `${m.mpoConfirmed ? 'CV-MPO ✓' : 'No CV-MPO'} · ${m.tacksPlaced || 0}/4 safe tacks · ${m.closurePlaced || 0}/3 flap stitches` },
      { id: 'hemostasis', name: 'Hemostasis & Peritoneal Isolation', score: crisisManagement, detail: `EBL ${ebl.toFixed(0)} mL · ${m.closurePlaced === 3 ? 'Mesh fully covered ✓' : 'Mesh exposed'}` },
    ];

    const weights = [0.14, 0.14, 0.12, 0.22, 0.24, 0.14];
    const weightedAvg = domains.reduce((acc, d, idx) => acc + d.score * weights[idx], 0);
    let composite = Math.round(((weightedAvg - 1) / 4) * 100);

    const criticalSafetyEvents = [];
    if (m.doomViolation) {
      criticalSafetyEvents.push('Triangle of Doom Violation (External Iliac Vascular Injury)');
      composite = Math.min(composite, 45);
    }
    if (m.painViolation) {
      criticalSafetyEvents.push('Triangle of Pain Violation (LFCN / Genitofemoral Nerve Entrapment)');
      composite = Math.min(composite, 45);
    }
    if (m.prematureTackAttempts > 0) {
      criticalSafetyEvents.push(`Attempted mesh tacking prior to CV-MPO verification (${m.prematureTackAttempts}×)`);
    }
    if (!record?.completed) composite = null;

    let tier = 'Incomplete';
    if (record?.completed) {
      if (!verification.valid || m.doomViolation || m.painViolation) tier = 'Remediation Required';
      else if (composite >= 90 && criticalSafetyEvents.length === 0) tier = 'Attending Ready';
      else if (composite >= 80) tier = 'Proficient';
      else if (composite >= 65) tier = 'Developing';
      else tier = 'Remediation Required';
    }

    return {
      rubric: 'OSATS / GOALS (Synthetic Inguinal Hernia TAPP Assessment)',
      completed: !!record?.completed,
      verified: verification.valid,
      verificationErrors: verification.errors,
      cvsConfirmedBeforeClipping: verification.cvsConfirmedBeforeClipping,
      compositeScore: composite,
      tier,
      criticalSafetyEvents,
      domains,
    };
  }

  function verifyThoracostomyTimeline(record) {
    const errors = [];
    if (!record || typeof record !== 'object') {
      return { valid: false, errors: ['Missing case record'] };
    }
    const events = Array.isArray(record.events) ? record.events : [];
    const metrics = record.metrics || {};
    verifyMonotonicEvents(events, errors);

    const firstOf = (type) => events.find((e) => e.type === type);
    const allOf = (type) => events.filter((e) => e.type === type);

    const timeoutEv = firstOf('who_timeout_complete');
    const entryEv = firstOf('pleural_entry_confirmed');
    const tubeEvs = allOf('tube_advanced');
    const sutureEvs = allOf('stay_suture_placed');
    const sealEv = firstOf('water_seal_confirmed');

    if (record.completed) {
      if (!timeoutEv) errors.push('Completed thoracostomy missing ATLS Time-Out');
      if (!entryEv) errors.push('360-degree Finger Thoracostomy pleural entry confirmation missing');
      if (tubeEvs.length < 2) errors.push('32 Fr chest tube apical advancement incomplete');
      if (entryEv && tubeEvs.some((t) => t.tick < entryEv.tick)) errors.push('Chest tube advanced prior to 360-degree finger sweep confirmation');
      if (sutureEvs.length < 2) errors.push('Chest tube fixation incomplete (requires 2 0-silk stay sutures)');
      if (!sealEv) errors.push('Water-seal tidaling & lung re-expansion check missing');
      if (metrics.activeBleed) errors.push('Case ended with active intercostal hemorrhage');
    }

    return {
      valid: errors.length === 0,
      errors,
      cvsConfirmedBeforeClipping: !!(entryEv && tubeEvs.length > 0 && tubeEvs.every((t) => t.tick >= entryEv.tick)),
    };
  }

  function evaluateThoracostomyOSATS(record) {
    const m = record?.metrics || {};
    const verification = verifyThoracostomyTimeline(record);
    const durationS = Number.isFinite(record?.durationS) ? record.durationS : 0;

    const depthPerception = clamp(
      Number((5.0 - 0.35 * (m.offTargetActions || 0) - 0.45 * (m.instrumentCollisions || 0)).toFixed(1)),
      1.0,
      5.0
    );

    const tractionRatio = Number.isFinite(m.tractionQualityRatio) ? m.tractionQualityRatio : 1;
    const bimanualDexterity = clamp(
      Number((5.0 - (1 - clamp(tractionRatio, 0, 1)) * 1.8 - 0.35 * (m.tractionSlips || 0)).toFixed(1)),
      1.0,
      5.0
    );

    let efficiency = 5.0;
    if (durationS > 180) efficiency -= Math.min(2.0, (durationS - 180) / 80);
    efficiency -= 0.15 * Math.max(0, (m.toolExchanges || 0) - 9);
    efficiency = clamp(Number(efficiency.toFixed(1)), 1.0, 5.0);

    let tissueSafety = 5.0;
    if (m.vanInjury) tissueSafety = 1.0;
    if (m.organInjury) tissueSafety = 1.0;
    tissueSafety -= 0.6 * (m.prematureTubeAttempts || 0);
    tissueSafety = clamp(Number(tissueSafety.toFixed(1)), 1.0, 5.0);

    let proceduralMastery = 1.0;
    if (m.whoTimeOutCompleted) proceduralMastery += 0.5;
    if (m.pleuralEntryConfirmed && verification.cvsConfirmedBeforeClipping) proceduralMastery += 1.5;
    if ((m.tubeSegmentsPlaced || 0) >= 2) proceduralMastery += 1.0;
    if ((m.suturesPlaced || 0) >= 2 && m.waterSealVerified) proceduralMastery += 1.0;
    if (!verification.valid) proceduralMastery = Math.min(proceduralMastery, 2.0);
    proceduralMastery = clamp(Number(proceduralMastery.toFixed(1)), 1.0, 5.0);

    const ebl = Number(m.eblMl || 0);
    const expansion = Number(m.lungExpansionPct || 0);
    let physiologyControl = 5.0;
    if (expansion < 90) physiologyControl -= 2.0;
    if (ebl > 60) physiologyControl -= Math.min(2.0, (ebl - 60) / 140);
    if (m.activeBleed) physiologyControl = 1.0;
    physiologyControl = clamp(Number(physiologyControl.toFixed(1)), 1.0, 5.0);

    const domains = [
      { id: 'depth_perception', name: 'Triangle of Safety Landmark Accuracy', score: depthPerception, detail: `${m.offTargetActions || 0} off-target · superior 5th rib corridor` },
      { id: 'bimanual_dexterity', name: 'Chest Wall Control & Blunt Tunneling', score: bimanualDexterity, detail: `Incision ${m.incisionCleared || 0}/2 · Kelly layers ${m.dissectionCleared || 0}/3` },
      { id: 'efficiency', name: 'ATLS Decompression Time & Flow', score: efficiency, detail: `${durationS.toFixed(1)} s · ${m.toolExchanges || 0} instrument transitions` },
      { id: 'neurovascular_safety', name: 'Intercostal VAN & Lung/Diaphragm Safety', score: tissueSafety, detail: `${m.vanInjury ? 'VAN ARTERY INJURY' : 'VAN intact ✓'} · ${m.organInjury ? 'DIAPHRAGM INJURY' : 'Organs safe ✓'}` },
      { id: 'thoracostomy_mastery', name: '360° Finger Sweep, 32 Fr Tube & Fixation', score: proceduralMastery, detail: `${m.pleuralEntryConfirmed ? 'Finger sweep ✓' : 'No sweep'} · Tube ${m.tubeSegmentsPlaced || 0}/2 · Silk ${m.suturesPlaced || 0}/2` },
      { id: 'physiology', name: 'Lung Re-Expansion & Water-Seal Tidaling', score: physiologyControl, detail: `Lung ${expansion.toFixed(0)}% expanded · ${m.waterSealVerified ? 'Water-seal ✓' : 'Unverified'} · EBL ${ebl.toFixed(0)} mL` },
    ];

    const weights = [0.14, 0.14, 0.12, 0.22, 0.22, 0.16];
    const weightedAvg = domains.reduce((acc, d, idx) => acc + d.score * weights[idx], 0);
    let composite = Math.round(((weightedAvg - 1) / 4) * 100);

    const criticalSafetyEvents = [];
    if (m.vanInjury) {
      criticalSafetyEvents.push('Intercostal Neurovascular Bundle (VAN) Injury along Inferior 4th Rib Margin');
      composite = Math.min(composite, 45);
    }
    if (m.organInjury) {
      criticalSafetyEvents.push('Subdiaphragmatic / Diaphragm Laceration from Overly Low Chest Wall Entry');
      composite = Math.min(composite, 45);
    }
    if (m.prematureTubeAttempts > 0) {
      criticalSafetyEvents.push(`Attempted chest tube advancement prior to 360° finger sweep (${m.prematureTubeAttempts}×)`);
    }
    if (!record?.completed) composite = null;

    let tier = 'Incomplete';
    if (record?.completed) {
      if (!verification.valid || m.vanInjury || m.organInjury) tier = 'Remediation Required';
      else if (composite >= 90 && criticalSafetyEvents.length === 0) tier = 'Attending Ready';
      else if (composite >= 80) tier = 'Proficient';
      else if (composite >= 65) tier = 'Developing';
      else tier = 'Remediation Required';
    }

    return {
      rubric: 'OSATS / ATLS (Synthetic Emergency Tube Thoracostomy Assessment)',
      completed: !!record?.completed,
      verified: verification.valid,
      verificationErrors: verification.errors,
      cvsConfirmedBeforeClipping: verification.cvsConfirmedBeforeClipping,
      compositeScore: composite,
      tier,
      criticalSafetyEvents,
      domains,
    };
  }

  function verifyGastrectomyTimeline(record) {
    const errors = [];
    if (!record || typeof record !== 'object') {
      return { valid: false, errors: ['Missing case record'] };
    }
    const events = Array.isArray(record.events) ? record.events : [];
    const metrics = record.metrics || {};
    verifyMonotonicEvents(events, errors);

    const firstOf = (type) => events.find((e) => e.type === type);
    const allOf = (type) => events.filter((e) => e.type === type);

    const timeoutEv = firstOf('who_timeout_complete');
    const bougieEv = firstOf('bougie_confirmed');
    const stapleEvs = allOf('staple_fired');
    const leakEvs = allOf('leak_test_passed');
    const extractEv = firstOf('specimen_extracted');

    if (record.completed) {
      if (!timeoutEv) errors.push('Completed sleeve gastrectomy missing Bariatric WHO Time-Out');
      if (!bougieEv) errors.push('36 Fr bougie & incisura angularis calibration confirmation missing');
      if (stapleEvs.length < 5) errors.push('Linear EndoGIA transection incomplete (requires 5 sequential loads)');
      if (bougieEv && stapleEvs.some((s) => s.tick < bougieEv.tick)) errors.push('Linear stapler fired prior to 36 Fr bougie confirmation');
      if (leakEvs.length < 2) errors.push('Intra-operative methylene-blue leak test incomplete (requires 2/2 zones)');
      if (!extractEv) errors.push('Excluded gastric remnant specimen extraction missing');
      if (metrics.activeBleed) errors.push('Case ended with active hemorrhage');
    }

    return {
      valid: errors.length === 0,
      errors,
      cvsConfirmedBeforeClipping: !!(bougieEv && stapleEvs.length > 0 && stapleEvs.every((s) => s.tick >= bougieEv.tick)),
    };
  }

  function evaluateGastrectomyOSATS(record) {
    const m = record?.metrics || {};
    const verification = verifyGastrectomyTimeline(record);
    const durationS = Number.isFinite(record?.durationS) ? record.durationS : 0;

    const depthPerception = clamp(
      Number((5.0 - 0.35 * (m.offTargetActions || 0) - 0.45 * (m.instrumentCollisions || 0)).toFixed(1)),
      1.0,
      5.0
    );

    const tractionRatio = Number.isFinite(m.tractionQualityRatio) ? m.tractionQualityRatio : 1;
    const bimanualDexterity = clamp(
      Number((5.0 - (1 - clamp(tractionRatio, 0, 1)) * 1.8 - 0.35 * (m.tractionSlips || 0)).toFixed(1)),
      1.0,
      5.0
    );

    let efficiency = 5.0;
    if (durationS > 240) efficiency -= Math.min(2.0, (durationS - 240) / 100);
    efficiency -= 0.15 * Math.max(0, (m.toolExchanges || 0) - 9);
    efficiency = clamp(Number(efficiency.toFixed(1)), 1.0, 5.0);

    let tissueSafety = 5.0;
    if (m.spleenInjury) tissueSafety = 1.0;
    if (m.strictureInjury) tissueSafety = 1.0;
    tissueSafety -= 0.6 * (m.prematureStapleAttempts || 0);
    tissueSafety = clamp(Number(tissueSafety.toFixed(1)), 1.0, 5.0);

    let sleeveMastery = 1.0;
    if (m.whoTimeOutCompleted) sleeveMastery += 0.5;
    if (m.bougieConfirmed && verification.cvsConfirmedBeforeClipping) sleeveMastery += 1.5;
    if ((m.staplesFired || 0) >= 5) sleeveMastery += 1.0;
    if ((m.leakChecksPassed || 0) >= 2 && m.specimenExtracted) sleeveMastery += 1.0;
    if (!verification.valid) sleeveMastery = Math.min(sleeveMastery, 2.0);
    sleeveMastery = clamp(Number(sleeveMastery.toFixed(1)), 1.0, 5.0);

    const ebl = Number(m.eblMl || 0);
    let hemostasis = 5.0;
    if (ebl > 50) hemostasis -= Math.min(2.2, (ebl - 50) / 140);
    if (m.activeBleed) hemostasis = 1.0;
    hemostasis = clamp(Number(hemostasis.toFixed(1)), 1.0, 5.0);

    const domains = [
      { id: 'depth_perception', name: 'Staple-Line Geometry & Bougie Alignment', score: depthPerception, detail: `${m.offTargetActions || 0} off-target · 36 Fr lateral border` },
      { id: 'bimanual_dexterity', name: 'Greater Curvature & Short Gastric Mobilization', score: bimanualDexterity, detail: `${m.mobilizationCleared || 0}/4 zones · ${Math.round(clamp(tractionRatio, 0, 1) * 100)}% lateral traction` },
      { id: 'efficiency', name: 'Bariatric Operative Efficiency', score: efficiency, detail: `${durationS.toFixed(1)} s · ${m.toolExchanges || 0} instrument transitions` },
      { id: 'spleen_incisura_safety', name: 'Splenic Hilum & Incisura Stricture Safety', score: tissueSafety, detail: `${m.spleenInjury ? 'SPLENIC INJURY' : 'Spleen intact ✓'} · ${m.strictureInjury ? 'INCISURA STRICTURE' : 'Incisura patent ✓'}` },
      { id: 'sleeve_mastery', name: '36 Fr Calibration, 5-Load Stapling & Leak Test', score: sleeveMastery, detail: `${m.bougieConfirmed ? 'Bougie ✓' : 'No bougie'} · ${m.staplesFired || 0}/5 loads · ${m.leakChecksPassed || 0}/2 leak neg` },
      { id: 'hemostasis', name: 'Hemostasis & Remnant Extraction', score: hemostasis, detail: `EBL ${ebl.toFixed(0)} mL · ${m.specimenExtracted ? 'Remnant extracted ✓' : 'Remnant pending'}` },
    ];

    const weights = [0.14, 0.14, 0.12, 0.22, 0.24, 0.14];
    const weightedAvg = domains.reduce((acc, d, idx) => acc + d.score * weights[idx], 0);
    let composite = Math.round(((weightedAvg - 1) / 4) * 100);

    const criticalSafetyEvents = [];
    if (m.spleenInjury) {
      criticalSafetyEvents.push('Splenic Hilum Injury During Short Gastric Division');
      composite = Math.min(composite, 45);
    }
    if (m.strictureInjury) {
      criticalSafetyEvents.push('Incisura Angularis Stricture / Medial Bougie Plane Violation');
      composite = Math.min(composite, 45);
    }
    if (m.prematureStapleAttempts > 0) {
      criticalSafetyEvents.push(`Attempted EndoGIA stapling prior to 36 Fr bougie calibration (${m.prematureStapleAttempts}×)`);
    }
    if (!record?.completed) composite = null;

    let tier = 'Incomplete';
    if (record?.completed) {
      if (!verification.valid || m.spleenInjury || m.strictureInjury) tier = 'Remediation Required';
      else if (composite >= 90 && criticalSafetyEvents.length === 0) tier = 'Attending Ready';
      else if (composite >= 80) tier = 'Proficient';
      else if (composite >= 65) tier = 'Developing';
      else tier = 'Remediation Required';
    }

    return {
      rubric: 'OSATS / GOALS (Synthetic Sleeve Gastrectomy Assessment)',
      completed: !!record?.completed,
      verified: verification.valid,
      verificationErrors: verification.errors,
      cvsConfirmedBeforeClipping: verification.cvsConfirmedBeforeClipping,
      compositeScore: composite,
      tier,
      criticalSafetyEvents,
      domains,
    };
  }

  function verifyCricothyroidotomyTimeline(record) {
    const errors = [];
    if (!record || typeof record !== 'object') {
      return { valid: false, errors: ['Missing case record'] };
    }
    const events = Array.isArray(record.events) ? record.events : [];
    const metrics = record.metrics || {};
    verifyMonotonicEvents(events, errors);

    const firstOf = (type) => events.find((e) => e.type === type);
    const allOf = (type) => events.filter((e) => e.type === type);

    const timeoutEv = firstOf('who_timeout_complete');
    const bougieEv = firstOf('airway_bougie_inserted');
    const trachEv = firstOf('tracheal_confirmed');
    const ettEvs = allOf('ett_advanced');
    const etco2Ev = firstOf('etco2_confirmed');
    const sutureEvs = allOf('flange_suture_placed');

    if (record.completed) {
      if (!timeoutEv) errors.push('Completed cricothyroidotomy missing CICO airway declaration');
      if (!bougieEv || !trachEv) errors.push('Intratracheal gum-elastic bougie confirmation missing');
      if (ettEvs.length < 2) errors.push('6.0 mm cuffed ETT railroad placement incomplete');
      if (trachEv && ettEvs.some((e) => e.tick < trachEv.tick)) {
        errors.push('6.0 mm ETT advanced prior to intratracheal bougie verification');
      }
      if (!etco2Ev) errors.push('BVM ventilation & waveform EtCO2 capnography confirmation missing');
      if (sutureEvs.length < 2) errors.push('2-0 silk flange fixation sutures incomplete (requires 2)');
      if (metrics.activeBleed) errors.push('Case ended with active neck hemorrhage');
    }

    return {
      valid: errors.length === 0,
      errors,
      cvsConfirmedBeforeClipping: !!(trachEv && ettEvs.length > 0 && ettEvs.every((e) => e.tick >= trachEv.tick)),
    };
  }

  function evaluateCricothyroidotomyOSATS(record) {
    const m = record?.metrics || {};
    const verification = verifyCricothyroidotomyTimeline(record);
    const durationS = Number.isFinite(record?.durationS) ? record.durationS : 0;

    const depthPerception = clamp(
      Number((5.0 - 0.35 * (m.offTargetActions || 0) - 0.45 * (m.instrumentCollisions || 0)).toFixed(1)),
      1.0,
      5.0
    );

    const tractionRatio = Number.isFinite(m.tractionQualityRatio) ? m.tractionQualityRatio : 1;
    const bimanualDexterity = clamp(
      Number((5.0 - (1 - clamp(tractionRatio, 0, 1)) * 1.8 - 0.35 * (m.tractionSlips || 0)).toFixed(1)),
      1.0,
      5.0
    );

    let efficiency = 5.0;
    if (durationS > 120) efficiency -= Math.min(2.2, (durationS - 120) / 50);
    efficiency -= 0.15 * Math.max(0, (m.toolExchanges || 0) - 9);
    efficiency = clamp(Number(efficiency.toFixed(1)), 1.0, 5.0);

    let neckSafety = 5.0;
    if (m.carotidInjury) neckSafety = 1.0;
    if (m.posteriorWallInjury) neckSafety = 1.0;
    neckSafety -= 0.6 * (m.prematureTubeAttempts || 0);
    neckSafety = clamp(Number(neckSafety.toFixed(1)), 1.0, 5.0);

    let airwayMastery = 1.0;
    if (m.whoTimeOutCompleted) airwayMastery += 0.5;
    if (m.trachealConfirmed && verification.cvsConfirmedBeforeClipping) airwayMastery += 1.5;
    if ((m.ettSegmentsPlaced || 0) >= 2 && m.ventilationConfirmed) airwayMastery += 1.2;
    if ((m.suturesPlaced || 0) >= 2) airwayMastery += 0.8;
    if (!verification.valid) airwayMastery = Math.min(airwayMastery, 2.0);
    airwayMastery = clamp(Number(airwayMastery.toFixed(1)), 1.0, 5.0);

    const ebl = Number(m.eblMl || 0);
    const finalSpo2 = Number(record?.vitals?.spo2 || 0);
    let oxygenationControl = 5.0;
    if (!m.ventilationConfirmed || finalSpo2 < 94) oxygenationControl -= 2.0;
    if (ebl > 60) oxygenationControl -= Math.min(2.0, (ebl - 60) / 140);
    if (m.activeBleed) oxygenationControl = 1.0;
    oxygenationControl = clamp(Number(oxygenationControl.toFixed(1)), 1.0, 5.0);

    const domains = [
      { id: 'depth_perception', name: 'Midline Anterior Neck Landmark Accuracy', score: depthPerception, detail: `${m.offTargetActions || 0} off-target · cricothyroid membrane corridor` },
      { id: 'bimanual_dexterity', name: 'Laryngeal Handshake & Controlled Incision', score: bimanualDexterity, detail: `Skin ${m.skinCleared || 0}/3 · Membrane ${m.membraneCleared || 0}/2` },
      { id: 'efficiency', name: 'CICO Airway Rescue Time & Flow', score: efficiency, detail: `${durationS.toFixed(1)} s · ${m.toolExchanges || 0} instrument transitions` },
      { id: 'neck_safety', name: 'Carotid Sheath & Posterior Tracheal Safety', score: neckSafety, detail: `${m.carotidInjury ? 'CAROTID INJURY' : 'Carotids intact ✓'} · ${m.posteriorWallInjury ? 'POST. WALL INJURY' : 'Trachea intact ✓'}` },
      { id: 'airway_mastery', name: 'Bougie Ring Click, 6.0 mm ETT & 2-0 Silk', score: airwayMastery, detail: `${m.trachealConfirmed ? 'Bougie confirmed ✓' : 'Unverified'} · ETT ${m.ettSegmentsPlaced || 0}/2 · Silk ${m.suturesPlaced || 0}/2` },
      { id: 'oxygenation', name: 'EtCO2 Capnography & SpO2 Recovery', score: oxygenationControl, detail: `${m.ventilationConfirmed ? 'EtCO2 38 mmHg ✓' : 'Apneic'} · SpO2 ${finalSpo2.toFixed(0)}% · EBL ${ebl.toFixed(0)} mL` },
    ];

    const weights = [0.14, 0.14, 0.14, 0.22, 0.20, 0.16];
    const weightedAvg = domains.reduce((acc, d, idx) => acc + d.score * weights[idx], 0);
    let composite = Math.round(((weightedAvg - 1) / 4) * 100);

    const criticalSafetyEvents = [];
    if (m.carotidInjury) {
      criticalSafetyEvents.push('Lateral Carotid / Internal Jugular Sheath Vascular Injury');
      composite = Math.min(composite, 45);
    }
    if (m.posteriorWallInjury) {
      criticalSafetyEvents.push('Posterior Tracheal Wall / Sub-Cricoid Perforation Injury');
      composite = Math.min(composite, 45);
    }
    if (m.prematureTubeAttempts > 0) {
      criticalSafetyEvents.push(`Attempted 6.0 mm ETT insertion prior to gum-elastic bougie verification (${m.prematureTubeAttempts}×)`);
    }
    if (!record?.completed) composite = null;

    let tier = 'Incomplete';
    if (record?.completed) {
      if (!verification.valid || m.carotidInjury || m.posteriorWallInjury) tier = 'Remediation Required';
      else if (composite >= 90 && criticalSafetyEvents.length === 0) tier = 'Attending Ready';
      else if (composite >= 80) tier = 'Proficient';
      else if (composite >= 65) tier = 'Developing';
      else tier = 'Remediation Required';
    }

    return {
      rubric: 'OSATS / DAS CICO (Synthetic Emergency Surgical Cricothyroidotomy Assessment)',
      completed: !!record?.completed,
      verified: verification.valid,
      verificationErrors: verification.errors,
      cvsConfirmedBeforeClipping: verification.cvsConfirmedBeforeClipping,
      compositeScore: composite,
      tier,
      criticalSafetyEvents,
      domains,
    };
  }

  function verifyColectomyTimeline(record) {
    const errors = [];
    if (!record || typeof record !== 'object') {
      return { valid: false, errors: ['Missing case record'] };
    }
    const events = Array.isArray(record.events) ? record.events : [];
    const metrics = record.metrics || {};
    verifyMonotonicEvents(events, errors);

    const firstOf = (type) => events.find((e) => e.type === type);
    const allOf = (type) => events.filter((e) => e.type === type);

    const timeoutEv = firstOf('who_timeout_complete');
    const retroEv = firstOf('retroperitoneal_confirmed');
    const divEv = firstOf('pedicle_divided');
    const stapleEvs = allOf('colectomy_stapled');
    const icgEv = firstOf('icg_verified');
    const specEv = firstOf('specimen_extracted');

    if (record.completed) {
      if (!timeoutEv) errors.push('Completed colectomy missing WHO oncology Time-Out');
      if (!retroEv) errors.push('Retroperitoneal duodenum & right ureter safety confirmation missing');
      if (!divEv) errors.push('Ileocolic vascular pedicle division missing');
      if (retroEv && divEv && divEv.tick < retroEv.tick) {
        errors.push('Ileocolic pedicle divided prior to retroperitoneal safety confirmation');
      }
      if (stapleEvs.length < 3) errors.push('Oncologic resection & side-to-side ileocolic anastomosis incomplete (requires 3 EndoGIA loads)');
      if (!icgEv) errors.push('Near-Infrared ICG anastomotic perfusion verification missing');
      if (!specEv) errors.push('En-bloc right colon specimen extraction missing');
      if (metrics.activeBleed) errors.push('Case ended with active mesocolic hemorrhage');
    }

    return {
      valid: errors.length === 0,
      errors,
      cvsConfirmedBeforeClipping: !!(retroEv && divEv && divEv.tick >= retroEv.tick),
    };
  }

  function evaluateColectomyOSATS(record) {
    const m = record?.metrics || {};
    const verification = verifyColectomyTimeline(record);
    const durationS = Number.isFinite(record?.durationS) ? record.durationS : 0;

    const depthPerception = clamp(
      Number((5.0 - 0.35 * (m.offTargetActions || 0) - 0.45 * (m.instrumentCollisions || 0)).toFixed(1)),
      1.0,
      5.0
    );

    const tractionRatio = Number.isFinite(m.tractionQualityRatio) ? m.tractionQualityRatio : 1;
    const bimanualDexterity = clamp(
      Number((5.0 - (1 - clamp(tractionRatio, 0, 1)) * 1.8 - 0.35 * (m.tractionSlips || 0)).toFixed(1)),
      1.0,
      5.0
    );

    let efficiency = 5.0;
    if (durationS > 240) efficiency -= Math.min(2.0, (durationS - 240) / 90);
    efficiency -= 0.15 * Math.max(0, (m.toolExchanges || 0) - 10);
    efficiency = clamp(Number(efficiency.toFixed(1)), 1.0, 5.0);

    let retroSafety = 5.0;
    if (m.smvInjury) retroSafety = 1.0;
    if (m.duodenumUreterInjury) retroSafety = 1.0;
    retroSafety -= 0.6 * (m.prematureDivideAttempts || 0);
    retroSafety = clamp(Number(retroSafety.toFixed(1)), 1.0, 5.0);

    let cmeMastery = 1.0;
    if (m.whoTimeOutCompleted) cmeMastery += 0.5;
    if (m.retroperitonealConfirmed && verification.cvsConfirmedBeforeClipping) cmeMastery += 1.5;
    if ((m.pedicleClipsApplied || 0) >= 3 && m.pedicleDivided) cmeMastery += 1.0;
    if ((m.staplesFired || 0) >= 3 && m.specimenExtracted) cmeMastery += 1.0;
    if (!verification.valid) cmeMastery = Math.min(cmeMastery, 2.0);
    cmeMastery = clamp(Number(cmeMastery.toFixed(1)), 1.0, 5.0);

    const ebl = Number(m.eblMl || 0);
    let perfusionControl = 5.0;
    if (!m.icgVerified) perfusionControl -= 2.0;
    if (ebl > 60) perfusionControl -= Math.min(2.0, (ebl - 60) / 140);
    if (m.activeBleed) perfusionControl = 1.0;
    perfusionControl = clamp(Number(perfusionControl.toFixed(1)), 1.0, 5.0);

    const domains = [
      { id: 'depth_perception', name: 'Toldt Avascular Plane & Pedicle Accuracy', score: depthPerception, detail: `${m.offTargetActions || 0} off-target · CME medial-to-lateral sweep` },
      { id: 'bimanual_dexterity', name: 'Bowstring Pedicle Retraction & Flexure Control', score: bimanualDexterity, detail: `Medial ${m.medialCleared || 0}/3 · Lateral/Flexure ${m.lateralCleared || 0}/3` },
      { id: 'efficiency', name: 'Oncologic Dissection Efficiency & Flow', score: efficiency, detail: `${durationS.toFixed(1)} s · ${m.toolExchanges || 0} tool transitions` },
      { id: 'retroperitoneal_safety', name: 'SMV Root, Duodenum & Right Ureter Protection', score: retroSafety, detail: `${m.smvInjury ? 'SMV ROOT INJURY' : 'SMV intact ✓'} · ${m.duodenumUreterInjury ? 'DUODENUM/URETER INJURY' : 'Retroperitoneum safe ✓'}` },
      { id: 'cme_mastery', name: 'High Ileocolic Ligation & Stapled Anastomosis', score: cmeMastery, detail: `Clips ${m.pedicleClipsApplied || 0}/3 · Stapler ${m.staplesFired || 0}/3 · ${m.specimenExtracted ? 'Specimen extracted ✓' : 'Pending'}` },
      { id: 'perfusion', name: 'ICG NIR Perfusion & Mesocolic Hemostasis', score: perfusionControl, detail: `${m.icgVerified ? 'ICG Perfusion Brisk ✓' : 'Unverified'} · EBL ${ebl.toFixed(0)} mL` },
    ];

    const weights = [0.14, 0.14, 0.12, 0.22, 0.22, 0.16];
    const weightedAvg = domains.reduce((acc, d, idx) => acc + d.score * weights[idx], 0);
    let composite = Math.round(((weightedAvg - 1) / 4) * 100);

    const criticalSafetyEvents = [];
    if (m.smvInjury) {
      criticalSafetyEvents.push('Superior Mesenteric Vein (SMV) Central Root Vascular Injury');
      composite = Math.min(composite, 45);
    }
    if (m.duodenumUreterInjury) {
      criticalSafetyEvents.push('Retroperitoneal 2nd-Portion Duodenum / Right Ureter Thermal Injury');
      composite = Math.min(composite, 45);
    }
    if (m.prematureDivideAttempts > 0) {
      criticalSafetyEvents.push(`Attempted pedicle/bowel division prior to retroperitoneal safety confirmation (${m.prematureDivideAttempts}×)`);
    }
    if (!record?.completed) composite = null;

    let tier = 'Incomplete';
    if (record?.completed) {
      if (!verification.valid || m.smvInjury || m.duodenumUreterInjury) tier = 'Remediation Required';
      else if (composite >= 90 && criticalSafetyEvents.length === 0) tier = 'Attending Ready';
      else if (composite >= 80) tier = 'Proficient';
      else if (composite >= 65) tier = 'Developing';
      else tier = 'Remediation Required';
    }

    return {
      rubric: 'OSATS / CME Oncology (Synthetic Laparoscopic Right Hemicolectomy Assessment)',
      completed: !!record?.completed,
      verified: verification.valid,
      verificationErrors: verification.errors,
      cvsConfirmedBeforeClipping: verification.cvsConfirmedBeforeClipping,
      compositeScore: composite,
      tier,
      criticalSafetyEvents,
      domains,
    };
  }

  function verifyCraniotomyTimeline(record) {
    const errors = [];
    if (!record || typeof record !== 'object') {
      return { valid: false, errors: ['Missing case record'] };
    }
    const events = Array.isArray(record.events) ? record.events : [];
    const metrics = record.metrics || {};
    verifyMonotonicEvents(events, errors);

    const firstOf = (type) => events.find((e) => e.type === type);
    const allOf = (type) => events.filter((e) => e.type === type);

    const timeoutEv = firstOf('who_timeout_complete');
    const burrEv = firstOf('craniotomy_decompressed');
    const clotEv = firstOf('clot_evacuated');
    const mmaEvs = allOf('mma_coagulated');
    const safetyEv = firstOf('cranial_safety_confirmed');
    const tackEvs = allOf('dural_tackup_placed');
    const icpEv = firstOf('icp_decompression_verified');

    if (record.completed) {
      if (!timeoutEv) errors.push('Completed craniotomy missing Neurotrauma WHO Time-Out record');
      if (!burrEv) errors.push('Pterional burr hole craniotomy decompression incomplete');
      if (!clotEv) errors.push('Epidural hematoma clot evacuation incomplete');
      if (mmaEvs.length < 3) errors.push('Requires bipolar coagulation of all 3 Middle Meningeal Artery branches');
      if (!safetyEv) errors.push('Cranial Hemostasis Safety View confirmation missing');
      if (tackEvs.length < 3) errors.push('Requires 3 dural tack-up sutures around craniotomy margin');
      else if (safetyEv && tackEvs[0].tick < safetyEv.tick) {
        errors.push('Dural tack-up sutures placed prior to Cranial Hemostasis Safety View confirmation');
      }
      if (!icpEv) errors.push('Final ICP / CPP decompression verification missing');
      if (metrics.activeBleed) errors.push('Case ended with active cranial hemorrhage');
    }

    return {
      valid: errors.length === 0,
      errors,
      cvsConfirmedBeforeClipping: !!(safetyEv && tackEvs.length > 0 && tackEvs.every((t) => t.tick >= safetyEv.tick)),
    };
  }

  function evaluateCraniotomyOSATS(record) {
    const m = record?.metrics || {};
    const verification = verifyCraniotomyTimeline(record);
    const durationS = Number.isFinite(record?.durationS) ? record.durationS : 0;

    const depthPerception = clamp(
      Number((5.0 - 0.35 * (m.offTargetActions || 0) - 0.45 * (m.instrumentCollisions || 0)).toFixed(1)),
      1.0,
      5.0
    );

    const tractionRatio = Number.isFinite(m.tractionQualityRatio) ? m.tractionQualityRatio : 1;
    const bimanualDexterity = clamp(
      Number((5.0 - (1 - clamp(tractionRatio, 0, 1)) * 2.0 - 0.35 * (m.tractionSlips || 0)).toFixed(1)),
      1.0,
      5.0
    );

    const targetSeconds = record?.caseId === 'high_icp_herniation' ? 180 : 220;
    const overtimePenalty = durationS > targetSeconds ? ((durationS - targetSeconds) / 70) * 0.8 : 0;
    const efficiency = clamp(
      Number((5.0 - overtimePenalty - 0.25 * (m.wrongToolAttempts || 0) - 0.15 * Math.max(0, (m.toolExchanges || 0) - 10)).toFixed(1)),
      1.0,
      5.0
    );

    const tissueHandling = clamp(
      Number((5.0 - (m.sinusInjury ? 4.0 : 0) - (m.corticalPlunge ? 3.5 : 0)).toFixed(1)),
      1.0,
      5.0
    );

    let neuroMastery = 5.0;
    if (!m.cranialSafetyConfirmed) neuroMastery -= 2.2;
    if ((m.burrCleared || 0) < 3 || (m.clotCleared || 0) < 3) neuroMastery -= 1.5;
    if ((m.mmaCoagulated || 0) < 3 || (m.tackupsPlaced || 0) < 3) neuroMastery -= 1.2;
    if (!m.decompressionVerified) neuroMastery -= 1.0;
    if (m.prematureTackupAttempts > 0) neuroMastery -= Math.min(2.0, 0.9 * m.prematureTackupAttempts);
    if (m.sinusInjury || m.corticalPlunge) neuroMastery = 1.0;
    const anatomicalMastery = clamp(Number(neuroMastery.toFixed(1)), 1.0, 5.0);

    const ebl = Number.isFinite(m.eblMl) ? m.eblMl : 0;
    const finalIcp = Number.isFinite(m.finalIcpMmHg) ? m.finalIcpMmHg : 35;
    let crisisScore = 5.0;
    if (ebl > 50) crisisScore -= Math.min(2.2, ((ebl - 50) / 100) * 1.2);
    if ((m.uncontrolledBleedSeconds || 0) > 6) crisisScore -= Math.min(1.5, ((m.uncontrolledBleedSeconds - 6) / 8) * 0.75);
    if (finalIcp > 18) crisisScore -= 1.5;
    if (m.activeBleed) crisisScore = 1.0;
    const crisisManagement = clamp(Number(crisisScore.toFixed(1)), 1.0, 5.0);

    const domains = [
      { id: 'depth_perception', name: 'Pterional Cranial Trajectory & Drill Control', score: depthPerception, detail: `${m.burrCleared || 0}/3 burr passes · ${m.offTargetActions || 0} off-target` },
      { id: 'bimanual_dexterity', name: 'Weitlaner Retraction & Bimanual Control', score: bimanualDexterity, detail: `${Math.round(clamp(tractionRatio, 0, 1) * 100)}% stable exposure · ${m.instrumentCollisions || 0} collisions` },
      { id: 'efficiency', name: 'Time to Cranial Decompression & Flow', score: efficiency, detail: `${durationS.toFixed(1)} s operative time · ${m.toolExchanges || 0} tool changes` },
      { id: 'tissue_handling', name: 'Venous Sinus & Cortical Protection', score: tissueHandling, detail: `${m.sinusInjury ? 'SAGITTAL SINUS INJURY' : 'Sinus intact'} · ${m.corticalPlunge ? 'CORTICAL PLUNGE' : 'Cortex intact'}` },
      { id: 'neuro_mastery', name: 'EDH Evacuation, MMA Bipolar & Tack-Up', score: anatomicalMastery, detail: `Clot ${m.clotCleared || 0}/3 · MMA ${m.mmaCoagulated || 0}/3 · Tack-ups ${m.tackupsPlaced || 0}/3` },
      { id: 'hemostasis', name: 'ICP Normalization & Hemostasis', score: crisisManagement, detail: `ICP ${finalIcp} mmHg · CPP ${m.finalCppMmHg || '--'} mmHg · EBL ${ebl.toFixed(0)} mL` },
    ];

    const weights = [0.14, 0.12, 0.14, 0.22, 0.22, 0.16];
    const weightedAvg = domains.reduce((acc, d, idx) => acc + d.score * weights[idx], 0);
    let composite = Math.round(((weightedAvg - 1) / 4) * 100);

    const criticalSafetyEvents = [];
    if (m.sinusInjury) {
      criticalSafetyEvents.push('Superior Sagittal Sinus Laceration (Catastrophic Venous Hemorrhage)');
      composite = Math.min(composite, 28);
    }
    if (m.corticalPlunge) {
      criticalSafetyEvents.push('Perforator Drill Plunge Into Temporal Cortex (Critical Neurologic Injury)');
      composite = Math.min(composite, 35);
    }
    if (m.prematureTackupAttempts > 0) {
      criticalSafetyEvents.push(`Attempted dural tack-up sutures prior to Cranial Hemostasis Safety View (${m.prematureTackupAttempts}×)`);
    }
    if (!record?.completed) composite = null;

    let tier = 'Incomplete';
    if (record?.completed) {
      if (!verification.valid || m.sinusInjury || m.corticalPlunge) tier = 'Remediation Required';
      else if (composite >= 90 && criticalSafetyEvents.length === 0) tier = 'Attending Ready';
      else if (composite >= 80) tier = 'Proficient';
      else if (composite >= 65) tier = 'Developing';
      else tier = 'Remediation Required';
    }

    return {
      rubric: 'OSATS / Neurotrauma Board Rubric (Synthetic Burr Hole Craniotomy Assessment)',
      completed: !!record?.completed,
      verified: verification.valid,
      verificationErrors: verification.errors,
      cvsConfirmedBeforeClipping: verification.cvsConfirmedBeforeClipping,
      compositeScore: composite,
      tier,
      criticalSafetyEvents,
      domains,
    };
  }

  function verifyCesareanTimeline(record) {
    const errors = [];
    if (!record || typeof record !== 'object') {
      return { valid: false, errors: ['Missing case record'] };
    }
    const events = Array.isArray(record.events) ? record.events : [];
    const metrics = record.metrics || {};
    verifyMonotonicEvents(events, errors);

    const firstOf = (type) => events.find((e) => e.type === type);
    const allOf = (type) => events.filter((e) => e.type === type);

    const timeoutEv = firstOf('who_timeout_complete');
    const safeEv = firstOf('hysterotomy_safe_confirmed');
    const delivEv = firstOf('neonate_delivered');
    const placEv = firstOf('placenta_delivered');
    const stitchEvs = allOf('hysterotomy_stitch_placed');
    const toneEv = firstOf('uterine_tone_confirmed');

    if (record.completed) {
      if (!timeoutEv) errors.push('Completed cesarean missing OB/GYN Emergency WHO Time-Out');
      if (!safeEv) errors.push('Safe Hysterotomy & Bladder Flap View confirmation missing');
      if (!delivEv) errors.push('Neonatal delivery & cord clamp record missing');
      else if (safeEv && delivEv.tick < safeEv.tick) {
        errors.push('Neonatal delivery attempted prior to Safe Hysterotomy confirmation');
      }
      if (!placEv) errors.push('Placental delivery & cavity inspection incomplete');
      if (stitchEvs.length < 4) errors.push('Requires 4 running-locking 0-Vicryl hysterotomy closure bites');
      if (!toneEv) errors.push('Postpartum Oxytocin/TXA uterotonic tone check missing');
      if (metrics.activeBleed) errors.push('Case ended with active uncontrolled postpartum hemorrhage');
    }

    return {
      valid: errors.length === 0,
      errors,
      cvsConfirmedBeforeClipping: !!(safeEv && delivEv && delivEv.tick >= safeEv.tick),
    };
  }

  function evaluateCesareanOSATS(record) {
    const m = record?.metrics || {};
    const verification = verifyCesareanTimeline(record);
    const durationS = Number.isFinite(record?.durationS) ? record.durationS : 0;

    const depthPerception = clamp(
      Number((5.0 - 0.35 * (m.offTargetActions || 0) - 0.45 * (m.instrumentCollisions || 0)).toFixed(1)),
      1.0,
      5.0
    );

    const tractionRatio = Number.isFinite(m.tractionQualityRatio) ? m.tractionQualityRatio : 1;
    const bimanualDexterity = clamp(
      Number((5.0 - (1 - clamp(tractionRatio, 0, 1)) * 2.0 - 0.35 * (m.tractionSlips || 0)).toFixed(1)),
      1.0,
      5.0
    );

    const targetSeconds = record?.caseId === 'fetal_distress_stat' ? 190 : 230;
    const overtimePenalty = durationS > targetSeconds ? ((durationS - targetSeconds) / 70) * 0.75 : 0;
    const efficiency = clamp(
      Number((5.0 - overtimePenalty - 0.25 * (m.wrongToolAttempts || 0) - 0.15 * Math.max(0, (m.toolExchanges || 0) - 10)).toFixed(1)),
      1.0,
      5.0
    );

    const tissueHandling = clamp(
      Number((5.0 - (m.bladderInjury ? 3.5 : 0) - (m.uterineArteryInjury ? 4.0 : 0)).toFixed(1)),
      1.0,
      5.0
    );

    let obMastery = 5.0;
    if (!m.hysterotomySafeConfirmed) obMastery -= 2.2;
    if (!m.neonateDelivered || (m.placentaCleared || 0) < 3) obMastery -= 1.5;
    if ((m.closurePlaced || 0) < 4 || !m.uterineToneFirm) obMastery -= 1.2;
    if (m.prematureDeliveryAttempts > 0) obMastery -= Math.min(2.0, 0.9 * m.prematureDeliveryAttempts);
    if (m.bladderInjury || m.uterineArteryInjury) obMastery = 1.0;
    const anatomicalMastery = clamp(Number(obMastery.toFixed(1)), 1.0, 5.0);

    const ebl = Number.isFinite(m.eblMl) ? m.eblMl : 0;
    let crisisScore = 5.0;
    const eblAllowance = record?.caseId === 'placenta_previa_pph' ? 500 : 350;
    if (ebl > eblAllowance) crisisScore -= Math.min(2.2, ((ebl - eblAllowance) / 350) * 1.2);
    if ((m.uncontrolledBleedSeconds || 0) > 8) crisisScore -= Math.min(1.5, ((m.uncontrolledBleedSeconds - 8) / 10) * 0.75);
    if (!m.uterineToneFirm) crisisScore -= 1.2;
    if (m.activeBleed) crisisScore = 1.0;
    const crisisManagement = clamp(Number(crisisScore.toFixed(1)), 1.0, 5.0);

    const domains = [
      { id: 'depth_perception', name: 'Kerr Hysterotomy Precision & Bladder Flap', score: depthPerception, detail: `Flap ${m.flapCleared || 0}/3 · Kerr ${m.hysterotomyCleared || 0}/3 · ${m.offTargetActions || 0} off-target` },
      { id: 'bimanual_dexterity', name: 'Doyen Bladder Blade & Pelvic Exposure', score: bimanualDexterity, detail: `${Math.round(clamp(tractionRatio, 0, 1) * 100)}% stable bladder protection · ${m.instrumentCollisions || 0} collisions` },
      { id: 'efficiency', name: 'Decision-to-Delivery Urgency & Flow', score: efficiency, detail: `Delivery @ ${m.deliveryTimeS ?? '--'}s · Total ${durationS.toFixed(1)}s · APGAR 5m: ${m.apgar5Min ?? '--'}` },
      { id: 'tissue_handling', name: 'Bladder Dome & Uterine Artery Protection', score: tissueHandling, detail: `${m.bladderInjury ? 'CYSTOTOMY INJURY' : 'Bladder intact'} · ${m.uterineArteryInjury ? 'UTERINE ARTERY TEAR' : 'Pedicles intact'}` },
      { id: 'ob_mastery', name: 'Delivery, Placenta & 0-Vicryl Kerr Closure', score: anatomicalMastery, detail: `Placenta ${m.placentaCleared || 0}/3 · Closure ${m.closurePlaced || 0}/4 · ${m.uterineToneFirm ? 'Fundus Firm ✓' : 'Atonic'}` },
      { id: 'hemostasis', name: 'PPH Resuscitation & Uterotonic Control', score: crisisManagement, detail: `EBL ${ebl.toFixed(0)} mL · ${m.bleedEpisodes || 0} PPH events · ${m.bleedsControlled || 0} controlled` },
    ];

    const weights = [0.14, 0.12, 0.16, 0.22, 0.20, 0.16];
    const weightedAvg = domains.reduce((acc, d, idx) => acc + d.score * weights[idx], 0);
    let composite = Math.round(((weightedAvg - 1) / 4) * 100);

    const criticalSafetyEvents = [];
    if (m.uterineArteryInjury) {
      criticalSafetyEvents.push('Lateral Hysterotomy Extension Into Uterine Artery Pedicle (Massive Obstetric Hemorrhage)');
      composite = Math.min(composite, 32);
    }
    if (m.bladderInjury) {
      criticalSafetyEvents.push('Iatrogenic Cystotomy / Urinary Bladder Dome Laceration (Critical Obstetric Safety Event)');
      composite = Math.min(composite, 38);
    }
    if (m.prematureDeliveryAttempts > 0) {
      criticalSafetyEvents.push(`Attempted neonatal delivery prior to Safe Hysterotomy confirmation (${m.prematureDeliveryAttempts}×)`);
    }
    if (!record?.completed) composite = null;

    let tier = 'Incomplete';
    if (record?.completed) {
      if (!verification.valid || m.bladderInjury || m.uterineArteryInjury) tier = 'Remediation Required';
      else if (composite >= 90 && criticalSafetyEvents.length === 0) tier = 'Attending Ready';
      else if (composite >= 80) tier = 'Proficient';
      else if (composite >= 65) tier = 'Developing';
      else tier = 'Remediation Required';
    }

    return {
      rubric: 'OSATS / ACOG Obstetric Surgery Rubric (Synthetic Emergency C-Section & PPH Assessment)',
      completed: !!record?.completed,
      verified: verification.valid,
      verificationErrors: verification.errors,
      cvsConfirmedBeforeClipping: verification.cvsConfirmedBeforeClipping,
      compositeScore: composite,
      tier,
      criticalSafetyEvents,
      domains,
    };
  }

  function verifyOrthopedicsTimeline(record) {
    const errors = [];
    if (!record || typeof record !== 'object') {
      return { valid: false, errors: ['Missing case record'] };
    }
    const events = Array.isArray(record.events) ? record.events : [];
    const metrics = record.metrics || {};
    verifyMonotonicEvents(events, errors);

    const firstOf = (type) => events.find((e) => e.type === type);
    const allOf = (type) => events.filter((e) => e.type === type);

    const timeoutEv = firstOf('who_timeout_complete');
    const safetyEv = firstOf('reduction_guidewire_confirmed');
    const reamEvs = allOf('canal_reamed');
    const boltEvs = allOf('interlock_bolt_placed');
    const fluoroEv = firstOf('fluoro_final_verified');

    if (record.completed) {
      if (!timeoutEv) errors.push('Completed ORIF missing Orthopedic Trauma WHO Time-Out record');
      if (!safetyEv) errors.push('Anatomic Reduction & Central Guidewire C-Arm verification missing');
      if (reamEvs.length < 3) errors.push('Sequential IM canal reaming incomplete (<3 zones)');
      if (boltEvs.length < 4) errors.push('Requires 4 proximal/distal interlocking bolts on titanium IM nail');
      else if (safetyEv && boltEvs[0].tick < safetyEv.tick) {
        errors.push('Interlocking bolts placed prior to C-Arm reduction & guidewire verification');
      }
      if (!fluoroEv) errors.push('Final AP/Lateral C-Arm implant verification missing');
      if (metrics.activeBleed) errors.push('Case ended with active thigh vascular hemorrhage');
    }

    return {
      valid: errors.length === 0,
      errors,
      cvsConfirmedBeforeClipping: !!(safetyEv && boltEvs.length > 0 && boltEvs.every((b) => b.tick >= safetyEv.tick)),
    };
  }

  function evaluateOrthopedicsOSATS(record) {
    const m = record?.metrics || {};
    const verification = verifyOrthopedicsTimeline(record);
    const durationS = Number.isFinite(record?.durationS) ? record.durationS : 0;

    const depthPerception = clamp(
      Number((5.0 - 0.35 * (m.offTargetActions || 0) - 0.45 * (m.instrumentCollisions || 0)).toFixed(1)),
      1.0,
      5.0
    );

    const tractionRatio = Number.isFinite(m.tractionQualityRatio) ? m.tractionQualityRatio : 1;
    const bimanualDexterity = clamp(
      Number((5.0 - (1 - clamp(tractionRatio, 0, 1)) * 2.0 - 0.35 * (m.tractionSlips || 0)).toFixed(1)),
      1.0,
      5.0
    );

    const targetSeconds = record?.caseId === 'subtrochanteric_proximal_femur' ? 240 : 210;
    const overtimePenalty = durationS > targetSeconds ? ((durationS - targetSeconds) / 70) * 0.7 : 0;
    const alaraPenalty = (m.fluoroDoseMgy || 0) > 18 ? 0.5 : 0;
    const efficiency = clamp(
      Number((5.0 - overtimePenalty - alaraPenalty - 0.25 * (m.wrongToolAttempts || 0) - 0.15 * Math.max(0, (m.toolExchanges || 0) - 10)).toFixed(1)),
      1.0,
      5.0
    );

    const tissueHandling = clamp(
      Number((5.0 - (m.femoralVascularInjury ? 4.0 : 0) - (m.sciaticCortexInjury ? 3.4 : 0)).toFixed(1)),
      1.0,
      5.0
    );

    let orthoMastery = 5.0;
    if (!m.reductionSafeConfirmed) orthoMastery -= 2.2;
    if ((m.reductionCleared || 0) < 3 || (m.guidewireCleared || 0) < 3) orthoMastery -= 1.4;
    if ((m.reamingCleared || 0) < 3 || (m.interlocksPlaced || 0) < 4) orthoMastery -= 1.2;
    if (!m.fluoroConfirmed) orthoMastery -= 1.0;
    if (m.prematureNailAttempts > 0) orthoMastery -= Math.min(2.0, 0.9 * m.prematureNailAttempts);
    if (m.femoralVascularInjury || m.sciaticCortexInjury) orthoMastery = 1.0;
    const anatomicalMastery = clamp(Number(orthoMastery.toFixed(1)), 1.0, 5.0);

    const ebl = Number.isFinite(m.eblMl) ? m.eblMl : 0;
    let crisisScore = 5.0;
    if (ebl > 300) crisisScore -= Math.min(2.2, ((ebl - 300) / 350) * 1.2);
    if ((m.uncontrolledBleedSeconds || 0) > 6) crisisScore -= Math.min(1.5, ((m.uncontrolledBleedSeconds - 6) / 8) * 0.75);
    if (m.activeBleed) crisisScore = 1.0;
    const crisisManagement = clamp(Number(crisisScore.toFixed(1)), 1.0, 5.0);

    const domains = [
      { id: 'depth_perception', name: 'Fracture Reduction & Entry Alignment', score: depthPerception, detail: `Shortening ${m.finalShorteningMm ?? 0} mm · Varus ${m.finalVarusDeg ?? 0}°` },
      { id: 'bimanual_dexterity', name: 'Traction Table Counter-Force & Control', score: bimanualDexterity, detail: `${Math.round(clamp(tractionRatio, 0, 1) * 100)}% stable traction · ${m.instrumentCollisions || 0} collisions` },
      { id: 'efficiency', name: 'Operative Flow & ALARA Fluoroscopy', score: efficiency, detail: `${durationS.toFixed(1)} s · ${m.fluoroShots || 0} C-Arm shots (${m.fluoroDoseMgy || 0} mGy)` },
      { id: 'tissue_handling', name: 'Femoral NV Bundle & Sciatic Protection', score: tissueHandling, detail: `${m.femoralVascularInjury ? 'FEMORAL NV INJURY' : 'Femoral NV intact'} · ${m.sciaticCortexInjury ? 'SCIATIC/CORTEX INJURY' : 'Sciatic intact'}` },
      { id: 'ortho_mastery', name: 'Guidewire, Reaming & 4-Bolt IM Nail', score: anatomicalMastery, detail: `Ream ${m.reamingCleared || 0}/3 · Bolts ${m.interlocksPlaced || 0}/4 · Final C-Arm ${m.fluoroConfirmed ? '✓' : 'Pending'}` },
      { id: 'hemostasis', name: 'Hemostasis & Trauma Resuscitation', score: crisisManagement, detail: `EBL ${ebl.toFixed(0)} mL · ${m.bleedsControlled || 0} bleeds controlled` },
    ];

    const weights = [0.14, 0.12, 0.14, 0.22, 0.24, 0.14];
    const weightedAvg = domains.reduce((acc, d, idx) => acc + d.score * weights[idx], 0);
    let composite = Math.round(((weightedAvg - 1) / 4) * 100);

    const criticalSafetyEvents = [];
    if (m.femoralVascularInjury) {
      criticalSafetyEvents.push('Medial Femoral Artery / Neurovascular Bundle Injury (Critical Vascular Event)');
      composite = Math.min(composite, 30);
    }
    if (m.sciaticCortexInjury) {
      criticalSafetyEvents.push('Posterior Cortical Blowout / Sciatic Nerve Injury (Critical Neurologic Event)');
      composite = Math.min(composite, 36);
    }
    if (m.prematureNailAttempts > 0) {
      criticalSafetyEvents.push(`Attempted IM nail interlocking prior to C-Arm Reduction & Guidewire verification (${m.prematureNailAttempts}×)`);
    }
    if (!record?.completed) composite = null;

    let tier = 'Incomplete';
    if (record?.completed) {
      if (!verification.valid || m.femoralVascularInjury || m.sciaticCortexInjury) tier = 'Remediation Required';
      else if (composite >= 90 && criticalSafetyEvents.length === 0) tier = 'Attending Ready';
      else if (composite >= 80) tier = 'Proficient';
      else if (composite >= 65) tier = 'Developing';
      else tier = 'Remediation Required';
    }

    return {
      rubric: 'OSATS / AO Orthopedic Trauma Rubric (Synthetic Femoral IM Nailing Assessment)',
      completed: !!record?.completed,
      verified: verification.valid,
      verificationErrors: verification.errors,
      cvsConfirmedBeforeClipping: verification.cvsConfirmedBeforeClipping,
      compositeScore: composite,
      tier,
      criticalSafetyEvents,
      domains,
    };
  }

  function verifyCabgTimeline(record) {
    const errors = [];
    if (!record || typeof record !== 'object') {
      return { valid: false, errors: ['Missing case record'] };
    }
    const events = Array.isArray(record.events) ? record.events : [];
    const metrics = record.metrics || {};
    verifyMonotonicEvents(events, errors);

    const firstOf = (type) => events.find((e) => e.type === type);
    const allOf = (type) => events.filter((e) => e.type === type);

    const timeoutEv = firstOf('who_timeout_complete');
    const safetyEv = firstOf('lima_safety_confirmed');
    const shuntEvs = allOf('ic_shunt_step');
    const biteEvs = allOf('cabg_prolene_bite');
    const ttfmEv = firstOf('ttfm_flow_verified');

    if (record.completed) {
      if (!timeoutEv) errors.push('Completed Off-Pump CABG missing Cardiothoracic WHO Time-Out record');
      if (!safetyEv) errors.push('LIMA Free-Flow & LAD Arteriotomy Safety View confirmation missing');
      if (shuntEvs.length < 3) errors.push('Intracoronary shunt & CO2 blower preparation incomplete (<3 steps)');
      if (biteEvs.length < 6) errors.push('Requires 6-bite 8-0 Prolene LIMA-to-LAD parachute anastomosis');
      else if (safetyEv && biteEvs[0].tick < safetyEv.tick) {
        errors.push('8-0 Prolene anastomosis sutures placed prior to LIMA & LAD Safety View confirmation');
      }
      if (!ttfmEv) errors.push('Transit-Time Flowmetry (TTFM) graft patency verification missing');
      if (metrics.activeBleed) errors.push('Case ended with active epicardial or anastomotic hemorrhage');
    }

    return {
      valid: errors.length === 0,
      errors,
      cvsConfirmedBeforeClipping: !!(safetyEv && biteEvs.length > 0 && biteEvs.every((b) => b.tick >= safetyEv.tick)),
    };
  }

  function evaluateCabgOSATS(record) {
    const m = record?.metrics || {};
    const verification = verifyCabgTimeline(record);
    const durationS = Number.isFinite(record?.durationS) ? record.durationS : 0;

    const depthPerception = clamp(
      Number((5.0 - 0.35 * (m.offTargetActions || 0) - 0.45 * (m.instrumentCollisions || 0)).toFixed(1)),
      1.0,
      5.0
    );

    const tractionRatio = Number.isFinite(m.tractionQualityRatio) ? m.tractionQualityRatio : 1;
    const bimanualDexterity = clamp(
      Number((5.0 - (1 - clamp(tractionRatio, 0, 1)) * 2.0 - 0.35 * (m.tractionSlips || 0)).toFixed(1)),
      1.0,
      5.0
    );

    const targetSeconds = record?.caseId === 'calcified_intramyocardial_lad' ? 250 : 220;
    const overtimePenalty = durationS > targetSeconds ? ((durationS - targetSeconds) / 70) * 0.7 : 0;
    const efficiency = clamp(
      Number((5.0 - overtimePenalty - 0.25 * (m.wrongToolAttempts || 0) - 0.15 * Math.max(0, (m.toolExchanges || 0) - 10)).toFixed(1)),
      1.0,
      5.0
    );

    const tissueHandling = clamp(
      Number((5.0 - (m.lvWallInjury ? 4.0 : 0) - (m.phrenicInjury ? 3.5 : 0)).toFixed(1)),
      1.0,
      5.0
    );

    let cardiacMastery = 5.0;
    if (!m.limaSafeConfirmed) cardiacMastery -= 2.2;
    if ((m.epicardialCleared || 0) < 3 || (m.arteriotomyCleared || 0) < 3) cardiacMastery -= 1.3;
    if ((m.shuntCleared || 0) < 3 || (m.anastomosisPlaced || 0) < 6) cardiacMastery -= 1.4;
    if (!m.ttfmVerified) cardiacMastery -= 1.0;
    if (m.prematureAnastomosisAttempts > 0) cardiacMastery -= Math.min(2.0, 0.9 * m.prematureAnastomosisAttempts);
    if (m.lvWallInjury || m.phrenicInjury) cardiacMastery = 1.0;
    const anatomicalMastery = clamp(Number(cardiacMastery.toFixed(1)), 1.0, 5.0);

    const ebl = Number.isFinite(m.eblMl) ? m.eblMl : 0;
    let crisisScore = 5.0;
    if (ebl > 220) crisisScore -= Math.min(2.2, ((ebl - 220) / 300) * 1.2);
    if ((m.uncontrolledBleedSeconds || 0) > 6) crisisScore -= Math.min(1.5, ((m.uncontrolledBleedSeconds - 6) / 8) * 0.75);
    if (m.activeBleed) crisisScore = 1.0;
    const crisisManagement = clamp(Number(crisisScore.toFixed(1)), 1.0, 5.0);

    const domains = [
      { id: 'depth_perception', name: 'Microsurgical Arteriotomy & Needle Geometry', score: depthPerception, detail: `Exposure ${m.epicardialCleared || 0}/3 · Arteriotomy ${m.arteriotomyCleared || 0}/3 · ${m.offTargetActions || 0} off-target` },
      { id: 'bimanual_dexterity', name: 'Octopus Beating-Heart Stabilization', score: bimanualDexterity, detail: `${Math.round(clamp(tractionRatio, 0, 1) * 100)}% stable suction platform · ${m.instrumentCollisions || 0} collisions` },
      { id: 'efficiency', name: 'Off-Pump Flow & Ischemic Time Discipline', score: efficiency, detail: `${durationS.toFixed(1)} s operative time · Final ST +${m.finalStElevMm ?? 0.1} mm` },
      { id: 'tissue_handling', name: 'LV Free-Wall & Phrenic/LIMA Pedicle Safety', score: tissueHandling, detail: `${m.lvWallInjury ? 'LV FREE-WALL INJURY' : 'LV/D1 intact'} · ${m.phrenicInjury ? 'PHRENIC/LIMA INJURY' : 'Phrenic intact'}` },
      { id: 'cardiac_mastery', name: 'IC Shunt, 8-0 Prolene Parachute & TTFM Flow', score: anatomicalMastery, detail: `Shunt ${m.shuntCleared || 0}/3 · 8-0 Prolene ${m.anastomosisPlaced || 0}/6 · TTFM ${m.ttfmVerified ? `${m.graftFlowMlMin || 0} mL/min (PI ${m.graftPi || '--'}) ✓` : 'Pending'}` },
      { id: 'hemostasis', name: 'Coronary Hemostasis & Perfusion Control', score: crisisManagement, detail: `EBL ${ebl.toFixed(0)} mL · ${m.bleedsControlled || 0} bleeds controlled` },
    ];

    const weights = [0.14, 0.14, 0.12, 0.22, 0.24, 0.14];
    const weightedAvg = domains.reduce((acc, d, idx) => acc + d.score * weights[idx], 0);
    let composite = Math.round(((weightedAvg - 1) / 4) * 100);

    const criticalSafetyEvents = [];
    if (m.lvWallInjury) {
      criticalSafetyEvents.push('Left Ventricular Free-Wall / Diagonal Coronary Laceration (Critical Cardiac Event)');
      composite = Math.min(composite, 30);
    }
    if (m.phrenicInjury) {
      criticalSafetyEvents.push('Left Phrenic Nerve / LIMA Pedicle Injury (Critical Cardiothoracic Safety Event)');
      composite = Math.min(composite, 34);
    }
    if (m.prematureAnastomosisAttempts > 0) {
      criticalSafetyEvents.push(`Attempted 8-0 Prolene anastomosis prior to LIMA & LAD Safety View confirmation (${m.prematureAnastomosisAttempts}×)`);
    }
    if (!record?.completed) composite = null;

    let tier = 'Incomplete';
    if (record?.completed) {
      if (!verification.valid || m.lvWallInjury || m.phrenicInjury) tier = 'Remediation Required';
      else if (composite >= 90 && criticalSafetyEvents.length === 0) tier = 'Attending Ready';
      else if (composite >= 80) tier = 'Proficient';
      else if (composite >= 65) tier = 'Developing';
      else tier = 'Remediation Required';
    }

    return {
      rubric: 'OSATS / STS Cardiothoracic Surgery Rubric (Synthetic Off-Pump CABG LIMA-to-LAD Assessment)',
      completed: !!record?.completed,
      verified: verification.valid,
      verificationErrors: verification.errors,
      cvsConfirmedBeforeClipping: verification.cvsConfirmedBeforeClipping,
      compositeScore: composite,
      tier,
      criticalSafetyEvents,
      domains,
    };
  }

  function evaluateOSATS(record) {
    if (record?.procedureType === 'appendectomy') {
      return evaluateAppendectomyOSATS(record);
    }
    if (record?.procedureType === 'vascular') {
      return evaluateVascularOSATS(record);
    }
    if (record?.procedureType === 'hernia') {
      return evaluateHerniaOSATS(record);
    }
    if (record?.procedureType === 'thoracostomy') {
      return evaluateThoracostomyOSATS(record);
    }
    if (record?.procedureType === 'gastrectomy') {
      return evaluateGastrectomyOSATS(record);
    }
    if (record?.procedureType === 'cricothyroidotomy') {
      return evaluateCricothyroidotomyOSATS(record);
    }
    if (record?.procedureType === 'colectomy') {
      return evaluateColectomyOSATS(record);
    }
    if (record?.procedureType === 'craniotomy') {
      return evaluateCraniotomyOSATS(record);
    }
    if (record?.procedureType === 'cesarean') {
      return evaluateCesareanOSATS(record);
    }
    if (record?.procedureType === 'orthopedics') {
      return evaluateOrthopedicsOSATS(record);
    }
    if (record?.procedureType === 'cabg') {
      return evaluateCabgOSATS(record);
    }
    const m = record?.metrics || {};
    const verification = verifyCholecystectomyTimeline(record);
    const durationS = Number.isFinite(record?.durationS) ? record.durationS : 0;

    const spatialPenalties =
      0.35 * (m.offTargetActions || 0) +
      0.45 * (m.instrumentCollisions || 0) +
      0.3 * (m.clipAngleErrors || 0);
    const depthPerception = clamp(Number((5.0 - spatialPenalties).toFixed(1)), 1.0, 5.0);

    const tractionRatio = Number.isFinite(m.tractionQualityRatio) ? m.tractionQualityRatio : 1;
    const bimanualPenalties =
      (1 - clamp(tractionRatio, 0, 1)) * 2.2 +
      0.35 * (m.tractionSlips || 0) +
      0.5 * (m.tractionTears || 0);
    const bimanualDexterity = clamp(Number((5.0 - bimanualPenalties).toFixed(1)), 1.0, 5.0);

    const targetSeconds = record?.caseId === 'acute_cholecystitis' ? 300 : 240;
    const overtimePenalty = durationS > targetSeconds ? ((durationS - targetSeconds) / 90) * 0.7 : 0;
    const flowPenalties =
      overtimePenalty +
      0.25 * (m.wrongToolAttempts || 0) +
      0.15 * Math.max(0, (m.toolExchanges || 0) - 10);
    const efficiency = clamp(Number((5.0 - flowPenalties).toFixed(1)), 1.0, 5.0);

    const tissuePenalties =
      0.7 * (m.tractionTears || 0) +
      0.45 * (m.thermalWarnings || 0) +
      0.5 * (m.liverBedTrauma || 0) +
      (m.cbdInjury ? 3.5 : 0);
    const tissueHandling = clamp(Number((5.0 - tissuePenalties).toFixed(1)), 1.0, 5.0);

    let cvsScore = 5.0;
    if (!m.cvsConfirmed) cvsScore -= 2.5;
    if (m.prematureClipAttempts > 0) cvsScore -= Math.min(2.0, 1.0 * m.prematureClipAttempts);
    if (m.cbdProximityWarnings > 0) cvsScore -= Math.min(1.5, 0.5 * m.cbdProximityWarnings);
    if (m.cbdInjury) cvsScore = 1.0;
    if ((m.arteryClips || 0) < 3 || (m.ductClips || 0) < 3) cvsScore -= 1.0;
    const anatomicalMastery = clamp(Number(cvsScore.toFixed(1)), 1.0, 5.0);

    const ebl = Number.isFinite(m.eblMl) ? m.eblMl : 0;
    let crisisScore = 5.0;
    if (ebl > 50) crisisScore -= Math.min(2.5, ((ebl - 50) / 100) * 1.2);
    if ((m.uncontrolledBleedSeconds || 0) > 8) {
      crisisScore -= Math.min(1.5, ((m.uncontrolledBleedSeconds - 8) / 10) * 0.75);
    }
    if ((m.smokeHazeWarnings || 0) > 2) crisisScore -= 0.4;
    if (m.activeBleed) crisisScore = 1.0;
    const crisisManagement = clamp(Number(crisisScore.toFixed(1)), 1.0, 5.0);

    const domains = [
      { id: 'depth_perception', name: 'Depth Perception & Spatial Control', score: depthPerception, detail: `${m.offTargetActions || 0} off-target · ${m.clipAngleErrors || 0} jaw-angle errors` },
      { id: 'bimanual_dexterity', name: 'Bimanual Dexterity & Retraction', score: bimanualDexterity, detail: `${Math.round(clamp(tractionRatio, 0, 1) * 100)}% stable traction · ${m.tractionSlips || 0} slips` },
      { id: 'efficiency', name: 'Efficiency & Flow of Operation', score: efficiency, detail: `${durationS.toFixed(1)} s operative time · ${m.toolExchanges || 0} tool changes` },
      { id: 'tissue_handling', name: 'Tissue Handling & Thermal Safety', score: tissueHandling, detail: `${m.tractionTears || 0} tears · ${m.thermalWarnings || 0} thermal alerts${m.cbdInjury ? ' · CBD INJURY' : ''}` },
      { id: 'cvs_mastery', name: 'Critical View of Safety & Anatomy', score: anatomicalMastery, detail: `${m.cvsConfirmed ? 'CVS verified' : 'CVS NOT verified'} · ${m.arteryClips || 0}/3 artery clips · ${m.ductClips || 0}/3 duct clips` },
      { id: 'hemostasis', name: 'Hemostasis & Complication Control', score: crisisManagement, detail: `EBL ${ebl.toFixed(0)} mL · ${m.bleedEpisodes || 0} bleed events · ${m.bleedsControlled || 0} controlled` },
    ];

    const weights = [0.14, 0.16, 0.12, 0.18, 0.24, 0.16];
    const weightedAvg = domains.reduce((acc, d, idx) => acc + d.score * weights[idx], 0);
    let composite = Math.round(((weightedAvg - 1) / 4) * 100);

    const criticalSafetyEvents = [];
    if (m.cbdInjury) {
      criticalSafetyEvents.push('Common Bile Duct Injury (Strasberg Critical Safety Event)');
      composite = Math.min(composite, 45);
    }
    if (m.prematureClipAttempts > 0) {
      criticalSafetyEvents.push(`Attempted clipping prior to Critical View of Safety (${m.prematureClipAttempts}×)`);
    }
    if (ebl >= 250) {
      criticalSafetyEvents.push(`Significant Intra-operative Hemorrhage (EBL ${ebl.toFixed(0)} mL)`);
    }
    if (!record?.completed) composite = null;

    let tier = 'Incomplete';
    if (record?.completed) {
      if (!verification.valid || m.cbdInjury) tier = 'Remediation Required';
      else if (composite >= 90 && criticalSafetyEvents.length === 0) tier = 'Attending Ready';
      else if (composite >= 80) tier = 'Proficient';
      else if (composite >= 65) tier = 'Developing';
      else tier = 'Remediation Required';
    }

    return {
      rubric: 'OSATS / GOALS (Synthetic Training Assessment)',
      completed: !!record?.completed,
      verified: verification.valid,
      verificationErrors: verification.errors,
      cvsConfirmedBeforeClipping: verification.cvsConfirmedBeforeClipping,
      compositeScore: composite,
      tier,
      criticalSafetyEvents,
      domains,
    };
  }

  function buildOperativeNote(record, surgeon) {
    const evalResult = evaluateOSATS(record);
    const m = record?.metrics || {};
    const profile = surgeon || { name: 'Unspecified Trainee', role: 'Surgical Resident', institution: 'Simulation Center' };
    const pType =
      record?.procedureType === 'appendectomy'
        ? 'appendectomy'
        : record?.procedureType === 'vascular'
          ? 'vascular'
          : record?.procedureType === 'hernia'
            ? 'hernia'
            : record?.procedureType === 'thoracostomy'
              ? 'thoracostomy'
              : record?.procedureType === 'gastrectomy'
                ? 'gastrectomy'
                : record?.procedureType === 'cricothyroidotomy'
                  ? 'cricothyroidotomy'
                  : record?.procedureType === 'colectomy'
                    ? 'colectomy'
                    : record?.procedureType === 'craniotomy'
                      ? 'craniotomy'
                      : record?.procedureType === 'cesarean'
                        ? 'cesarean'
                        : record?.procedureType === 'orthopedics'
                          ? 'orthopedics'
                          : record?.procedureType === 'cabg'
                            ? 'cabg'
                            : 'cholecystectomy';
    const titles = {
      cholecystectomy: 'Laparoscopic Cholecystectomy',
      appendectomy: 'Laparoscopic Appendectomy',
      vascular: 'Vascular Trauma & Arterial Repair',
      hernia: 'Laparoscopic Inguinal Hernia Repair (TAPP)',
      thoracostomy: 'Emergency Tube Thoracostomy',
      gastrectomy: 'Laparoscopic Sleeve Gastrectomy',
      cricothyroidotomy: 'Emergency Surgical Cricothyroidotomy',
      colectomy: 'Laparoscopic Right Hemicolectomy',
      craniotomy: 'Emergency Burr Hole Craniotomy (EDH)',
      cesarean: 'Emergency Cesarean Section & PPH Control',
      orthopedics: 'Intramedullary Femoral Shaft Nailing (ORIF)',
      cabg: 'Off-Pump Coronary Artery Bypass (LIMA-to-LAD)',
    };
    const safetyLabels = {
      cholecystectomy: 'Strasberg Critical View of Safety',
      appendectomy: 'Cecal-Appendiceal Base & Ureter Safety View',
      vascular: 'Vascular Control & Intimal Edge Preparation',
      hernia: 'Critical View of Myopectineal Orifice (CV-MPO)',
      thoracostomy: '360° Finger Thoracostomy & Pleural Entry Confirmation',
      gastrectomy: '36 Fr Bougie & Incisura Angularis Calibration View',
      cricothyroidotomy: 'Laryngeal Handshake & Intratracheal Bougie Ring-Click Confirmation',
      colectomy: 'Retroperitoneal Duodenum, Right Ureter & SMV Root Safety View',
      craniotomy: 'Cranial Hemostasis Safety View (EDH Evacuated, MMA Controlled, Sinus Intact)',
      cesarean: 'Safe Kerr Low-Transverse Hysterotomy & Urinary Bladder Flap View',
      orthopedics: 'Anatomic Fracture Reduction & Central Ball-Tip Guidewire C-Arm View',
      cabg: 'Brisk LIMA Free-Flow & Clean Mid-LAD Arteriotomy Safety View',
    };

    const findings =
      pType === 'appendectomy'
        ? {
            arteryControlled: !!m.arteryControlled,
            mesoappendixDivided: !!m.mesoDivided,
            baseLigaturesApplied: m.baseLigatures || 0,
            appendixDivided: !!m.appendixDivided,
            specimenBagged: !!m.specimenBagged,
            residualPurulentMl: Number((m.residualPurulentMl || 0).toFixed(1)),
            estimatedBloodLossMl: Number((m.eblMl || 0).toFixed(1)),
            complications: evalResult.criticalSafetyEvents.length ? evalResult.criticalSafetyEvents : ['None recorded'],
          }
        : pType === 'vascular'
          ? {
              proximalClamped: !!m.proximalClamped,
              distalClamped: !!m.distalClamped,
              suturesPlaced: m.suturesPlaced || 0,
              clampTimeS: Number((m.clampTimeS || 0).toFixed(1)),
              distalUnclampedFirst: !!m.distalUnclampedFirst,
              dopplerVerified: !!m.dopplerVerified,
              estimatedBloodLossMl: Number((m.eblMl || 0).toFixed(1)),
              complications: evalResult.criticalSafetyEvents.length ? evalResult.criticalSafetyEvents : ['None recorded'],
            }
          : pType === 'hernia'
            ? {
                peritonealFlapCleared: `${m.flapCleared || 0}/${m.flapTotal || 3}`,
                sacReducedAndParietalized: `${m.sacCleared || 0}/${m.sacTotal || 3}`,
                meshDeployed: !!m.meshDeployed,
                safeTacksPlaced: `${m.tacksPlaced || 0}/${m.tacksTotal || 4}`,
                peritonealClosureStitches: `${m.closurePlaced || 0}/${m.closureTotal || 3}`,
                triangleOfDoomViolation: !!m.doomViolation,
                triangleOfPainViolation: !!m.painViolation,
                estimatedBloodLossMl: Number((m.eblMl || 0).toFixed(1)),
                complications: evalResult.criticalSafetyEvents.length ? evalResult.criticalSafetyEvents : ['None recorded'],
              }
            : pType === 'thoracostomy'
              ? {
                  skinIncisionAndKellyLayers: `Incision ${m.incisionCleared || 0}/2 · Kelly ${m.dissectionCleared || 0}/3`,
                  chestTubeAdvancement: `${m.tubeSegmentsPlaced || 0}/${m.tubeSegmentsTotal || 2} (32 Fr Apical)`,
                  silkStaySutures: `${m.suturesPlaced || 0}/${m.suturesTotal || 2}`,
                  lungExpansionPct: Number((m.lungExpansionPct || 0).toFixed(0)),
                  waterSealVerified: !!m.waterSealVerified,
                  vanInjury: !!m.vanInjury,
                  organInjury: !!m.organInjury,
                  estimatedBloodLossMl: Number((m.eblMl || 0).toFixed(1)),
                  complications: evalResult.criticalSafetyEvents.length ? evalResult.criticalSafetyEvents : ['None recorded'],
                }
              : pType === 'gastrectomy'
                ? {
                    greaterCurvatureMobilized: `${m.mobilizationCleared || 0}/${m.mobilizationTotal || 4}`,
                    bougieCalibrated: !!m.bougieConfirmed,
                    stapleLoadsFired: `${m.staplesFired || 0}/${m.staplesTotal || 5} (60 mm EndoGIA)`,
                    methyleneBlueLeakTest: `${m.leakChecksPassed || 0}/${m.leakChecksTotal || 2} Negative`,
                    specimenExtracted: !!m.specimenExtracted,
                    spleenInjury: !!m.spleenInjury,
                    strictureInjury: !!m.strictureInjury,
                    estimatedBloodLossMl: Number((m.eblMl || 0).toFixed(1)),
                    complications: evalResult.criticalSafetyEvents.length ? evalResult.criticalSafetyEvents : ['None recorded'],
                  }
                : pType === 'cricothyroidotomy'
                  ? {
                      midlineIncisionAndMembrane: `Skin ${m.skinCleared || 0}/3 · Membrane ${m.membraneCleared || 0}/2`,
                      bougieConfirmed: !!m.trachealConfirmed,
                      ettPlacement: `${m.ettSegmentsPlaced || 0}/${m.ettSegmentsTotal || 2} (6.0 mm Cuffed ETT)`,
                      ventilationEtCO2Confirmed: !!m.ventilationConfirmed,
                      flangeFixationSutures: `${m.suturesPlaced || 0}/${m.suturesTotal || 2} (2-0 Silk)`,
                      finalSpo2Pct: Number((record?.vitals?.spo2 || 0).toFixed(0)),
                      carotidInjury: !!m.carotidInjury,
                      posteriorWallInjury: !!m.posteriorWallInjury,
                      estimatedBloodLossMl: Number((m.eblMl || 0).toFixed(1)),
                      complications: evalResult.criticalSafetyEvents.length ? evalResult.criticalSafetyEvents : ['None recorded'],
                    }
                  : pType === 'colectomy'
                    ? {
                        medialAndLateralMobilization: `Medial ${m.medialCleared || 0}/3 · Flexure ${m.lateralCleared || 0}/3`,
                        ileocolicPedicleControl: `${m.pedicleClipsApplied || 0}/3 Hem-o-lok · ${m.pedicleDivided ? 'Divided ✓' : 'Intact'}`,
                        stapledResectionAnastomosis: `${m.staplesFired || 0}/${m.staplesTotal || 3} (60 mm EndoGIA Ileocolic)`,
                        icgPerfusionVerified: !!m.icgVerified,
                        specimenExtracted: !!m.specimenExtracted,
                        smvInjury: !!m.smvInjury,
                        duodenumUreterInjury: !!m.duodenumUreterInjury,
                        estimatedBloodLossMl: Number((m.eblMl || 0).toFixed(1)),
                        complications: evalResult.criticalSafetyEvents.length ? evalResult.criticalSafetyEvents : ['None recorded'],
                      }
                    : pType === 'craniotomy'
                      ? {
                          pterionExposureAndBurrHole: `Exposure ${m.exposureCleared || 0}/3 · Burr Hole ${m.burrCleared || 0}/3`,
                          epiduralClotEvacuation: `${m.clotCleared || 0}/3 Quadrants · Remaining ${Number((m.clotRemainingMl || 0).toFixed(0))} mL`,
                          mmaBipolarHemostasis: `${m.mmaCoagulated || 0}/3 Branches Coagulated`,
                          duralTackUpSutures: `${m.tackupsPlaced || 0}/3 (4-0 Nurolon)`,
                          finalIcpAndCppMmHg: `ICP ${m.finalIcpMmHg || '--'} mmHg · CPP ${m.finalCppMmHg || '--'} mmHg · Shift ${m.finalMidlineShiftMm || '--'} mm`,
                          decompressionVerified: !!m.decompressionVerified,
                          sinusInjury: !!m.sinusInjury,
                          corticalPlunge: !!m.corticalPlunge,
                          estimatedBloodLossMl: Number((m.eblMl || 0).toFixed(1)),
                          complications: evalResult.criticalSafetyEvents.length ? evalResult.criticalSafetyEvents : ['None recorded'],
                        }
                      : pType === 'cesarean'
                        ? {
                            bladderFlapAndKerrHysterotomy: `Bladder Flap ${m.flapCleared || 0}/3 · Kerr Hysterotomy ${m.hysterotomyCleared || 0}/3`,
                            neonatalDeliveryAndApgar: m.neonateDelivered ? `Delivered @ ${m.deliveryTimeS ?? '--'}s · 5-min APGAR ${m.apgar5Min ?? '--'}` : 'Pending',
                            placentaAndHysterotomyClosure: `Placenta ${m.placentaCleared || 0}/3 · 0-Vicryl Closure ${m.closurePlaced || 0}/4`,
                            uterineToneAndUterotonics: m.uterineToneFirm ? 'Firm Fundus (Oxytocin + TXA ✓)' : 'Pending',
                            bladderInjury: !!m.bladderInjury,
                            uterineArteryInjury: !!m.uterineArteryInjury,
                            estimatedBloodLossMl: Number((m.eblMl || 0).toFixed(1)),
                            complications: evalResult.criticalSafetyEvents.length ? evalResult.criticalSafetyEvents : ['None recorded'],
                          }
                        : pType === 'orthopedics'
                          ? {
                              reductionAndGuidewire: `Reduction ${m.reductionCleared || 0}/3 (0 mm / 0°) · Guidewire ${m.guidewireCleared || 0}/3`,
                              canalReamingAndInterlocks: `Reamed ${m.reamingCleared || 0}/3 (12 mm) · Interlocking Bolts ${m.interlocksPlaced || 0}/4`,
                              cArmFluoroscopyAlara: `${m.fluoroShots || 0} shots (${m.fluoroDoseMgy || 0} mGy) · Final AP/Lat ${m.fluoroConfirmed ? 'Confirmed ✓' : 'Pending'}`,
                              femoralVascularInjury: !!m.femoralVascularInjury,
                              sciaticCortexInjury: !!m.sciaticCortexInjury,
                              estimatedBloodLossMl: Number((m.eblMl || 0).toFixed(1)),
                              complications: evalResult.criticalSafetyEvents.length ? evalResult.criticalSafetyEvents : ['None recorded'],
                            }
                          : pType === 'cabg'
                            ? {
                                ladExposureAndArteriotomy: `Epicardial ${m.epicardialCleared || 0}/3 · Arteriotomy ${m.arteriotomyCleared || 0}/3 · IC Shunt ${m.shuntCleared || 0}/3`,
                                limaToLadAnastomosis: `${m.anastomosisPlaced || 0}/6 Bites (8-0 Prolene Parachute)`,
                                ttfmGraftFlowmetry: m.ttfmVerified ? `${m.graftFlowMlMin || 0} mL/min · PI ${m.graftPi || '--'} · Final ST +${m.finalStElevMm ?? 0.1} mm ✓` : 'Pending',
                                lvWallInjury: !!m.lvWallInjury,
                                phrenicInjury: !!m.phrenicInjury,
                                estimatedBloodLossMl: Number((m.eblMl || 0).toFixed(1)),
                                complications: evalResult.criticalSafetyEvents.length ? evalResult.criticalSafetyEvents : ['None recorded'],
                              }
                            : {
                                arteryClipsApplied: m.arteryClips || 0,
                                ductClipsApplied: m.ductClips || 0,
                                arteryDivided: !!m.arteryDivided,
                                ductDivided: !!m.ductDivided,
                                gallbladderBedCleared: `${m.bedCleared || 0}/${m.bedTotal || 5}`,
                                estimatedBloodLossMl: Number((m.eblMl || 0).toFixed(1)),
                                complications: evalResult.criticalSafetyEvents.length ? evalResult.criticalSafetyEvents : ['None recorded'],
                              };

    return {
      documentType: 'Simulated Operative Note (Non-Clinical Training Record)',
      version: '9.0.0',
      generatedUtc: new Date().toISOString(),
      surgeon: {
        name: profile.name,
        role: profile.role,
        specialty: profile.specialty || 'General Surgery',
        institution: profile.institution || 'Omega Simulation Lab',
      },
      patient: record?.patient || {},
      procedure: {
        type: pType,
        title: titles[pType],
        caseId: record?.caseId || 'standard_cholelithiasis',
        caseLabel: record?.caseLabel || titles[pType],
        engineSource: record?.engineSource || 'SYNTHETIC',
        completed: !!record?.completed,
        durationS: Number((record?.durationS || 0).toFixed(1)),
      },
      safetyChecklist: {
        whoTimeOutCompleted: !!m.whoTimeOutCompleted,
        criticalViewOfSafety: {
          confirmed:
            pType === 'appendectomy'
              ? !!m.baseViewConfirmed
              : pType === 'vascular'
                ? !!m.edgesConfirmed
                : pType === 'hernia'
                  ? !!m.mpoConfirmed
                  : pType === 'thoracostomy'
                    ? !!m.pleuralEntryConfirmed
                    : pType === 'gastrectomy'
                      ? !!m.bougieConfirmed
                      : pType === 'cricothyroidotomy'
                        ? !!m.trachealConfirmed
                        : pType === 'colectomy'
                          ? !!m.retroperitonealConfirmed
                          : pType === 'craniotomy'
                            ? !!m.cranialSafetyConfirmed
                            : pType === 'cesarean'
                              ? !!m.hysterotomySafeConfirmed
                              : pType === 'orthopedics'
                                ? !!m.reductionSafeConfirmed
                                : pType === 'cabg'
                                  ? !!m.limaSafeConfirmed
                                  : !!m.cvsConfirmed,
          label: safetyLabels[pType],
          verifiedBeforeClipping: evalResult.cvsConfirmedBeforeClipping,
        },
      },
      operativeFindings: findings,
      assessment: evalResult,
      timeline: (record?.events || []).slice(0, 200),
      disclaimer:
        'Synthetic surgical training simulation record. Not validated for clinical credentialing or patient care.',
    };
  }

  const api = {
    verifyCholecystectomyTimeline,
    verifyAppendectomyTimeline,
    verifyVascularTimeline,
    verifyHerniaTimeline,
    verifyThoracostomyTimeline,
    verifyGastrectomyTimeline,
    verifyCricothyroidotomyTimeline,
    verifyColectomyTimeline,
    verifyCraniotomyTimeline,
    verifyCesareanTimeline,
    verifyOrthopedicsTimeline,
    verifyCabgTimeline,
    evaluateOSATS,
    buildOperativeNote,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.OmegaOSATS = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
