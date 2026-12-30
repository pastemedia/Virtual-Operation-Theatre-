// Structured OSATS / GOALS Surgical Competency Evaluator & Verifiable Operative Note Engine
// All scores are deterministically recomputed from recorded tick timelines and operative metrics.
(function (root) {
  'use strict';

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  /**
   * Verify that a recorded Laparoscopic Cholecystectomy timeline is internally consistent.
   * Prevents spoofing cached totals on reload or JSON import.
   */
  function verifyCholecystectomyTimeline(record) {
    const errors = [];
    if (!record || typeof record !== 'object') {
      return { valid: false, errors: ['Missing case record'] };
    }
    const events = Array.isArray(record.events) ? record.events : [];
    const metrics = record.metrics || {};

    let prevTick = -1;
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (!ev || !Number.isSafeInteger(ev.tick) || ev.tick < prevTick || typeof ev.type !== 'string') {
        errors.push(`Invalid or out-of-order event at index ${i}`);
        break;
      }
      prevTick = ev.tick;
    }

    const firstOf = (type) => events.find((e) => e.type === type);
    const allOf = (type) => events.filter((e) => e.type === type);

    const timeoutEv = firstOf('who_timeout_complete');
    if (record.completed && !timeoutEv) {
      errors.push('Completed case missing WHO Surgical Safety Time-Out record');
    }

    const cvsEv = firstOf('cvs_confirmed');
    const clipEvs = allOf('clip_applied');
    const cutEvs = allOf('structure_divided');

    if (record.completed) {
      if (!cvsEv) {
        errors.push('Completed case missing Critical View of Safety confirmation');
      }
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

  /**
   * Compute structured OSATS / GOALS domain scores (1.0–5.0 each) and 0–100 composite score.
   */
  function evaluateOSATS(record) {
    const m = record?.metrics || {};
    const verification = verifyCholecystectomyTimeline(record);
    const durationS = Number.isFinite(record?.durationS) ? record.durationS : 0;

    // 1. Depth Perception & Spatial Control (1-5)
    const spatialPenalties =
      0.35 * (m.offTargetActions || 0) +
      0.45 * (m.instrumentCollisions || 0) +
      0.3 * (m.clipAngleErrors || 0);
    const depthPerception = clamp(Number((5.0 - spatialPenalties).toFixed(1)), 1.0, 5.0);

    // 2. Bimanual Dexterity & Retraction (1-5)
    const tractionRatio = Number.isFinite(m.tractionQualityRatio) ? m.tractionQualityRatio : 1;
    const bimanualPenalties =
      (1 - clamp(tractionRatio, 0, 1)) * 2.2 +
      0.35 * (m.tractionSlips || 0) +
      0.5 * (m.tractionTears || 0);
    const bimanualDexterity = clamp(Number((5.0 - bimanualPenalties).toFixed(1)), 1.0, 5.0);

    // 3. Efficiency & Operative Flow (1-5)
    const targetSeconds = record?.caseId === 'acute_cholecystitis' ? 300 : 240;
    const overtimePenalty = durationS > targetSeconds ? ((durationS - targetSeconds) / 90) * 0.7 : 0;
    const flowPenalties =
      overtimePenalty +
      0.25 * (m.wrongToolAttempts || 0) +
      0.15 * Math.max(0, (m.toolExchanges || 0) - 10);
    const efficiency = clamp(Number((5.0 - flowPenalties).toFixed(1)), 1.0, 5.0);

    // 4. Tissue Handling & Thermal Safety (1-5)
    const tissuePenalties =
      0.7 * (m.tractionTears || 0) +
      0.45 * (m.thermalWarnings || 0) +
      0.5 * (m.liverBedTrauma || 0) +
      (m.cbdInjury ? 3.5 : 0);
    const tissueHandling = clamp(Number((5.0 - tissuePenalties).toFixed(1)), 1.0, 5.0);

    // 5. Critical View of Safety & Anatomical Mastery (1-5)
    let cvsScore = 5.0;
    if (!m.cvsConfirmed) cvsScore -= 2.5;
    if (m.prematureClipAttempts > 0) cvsScore -= Math.min(2.0, 1.0 * m.prematureClipAttempts);
    if (m.cbdProximityWarnings > 0) cvsScore -= Math.min(1.5, 0.5 * m.cbdProximityWarnings);
    if (m.cbdInjury) cvsScore = 1.0;
    if ((m.arteryClips || 0) < 3 || (m.ductClips || 0) < 3) cvsScore -= 1.0;
    const anatomicalMastery = clamp(Number(cvsScore.toFixed(1)), 1.0, 5.0);

    // 6. Hemostasis & Crisis Management (1-5)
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
      {
        id: 'depth_perception',
        name: 'Depth Perception & Spatial Control',
        score: depthPerception,
        detail: `${m.offTargetActions || 0} off-target · ${m.clipAngleErrors || 0} jaw-angle errors`,
      },
      {
        id: 'bimanual_dexterity',
        name: 'Bimanual Dexterity & Retraction',
        score: bimanualDexterity,
        detail: `${Math.round(clamp(tractionRatio, 0, 1) * 100)}% stable traction · ${m.tractionSlips || 0} slips`,
      },
      {
        id: 'efficiency',
        name: 'Efficiency & Flow of Operation',
        score: efficiency,
        detail: `${durationS.toFixed(1)} s operative time · ${m.toolExchanges || 0} tool changes`,
      },
      {
        id: 'tissue_handling',
        name: 'Tissue Handling & Thermal Safety',
        score: tissueHandling,
        detail: `${m.tractionTears || 0} tears · ${m.thermalWarnings || 0} thermal alerts${m.cbdInjury ? ' · CBD INJURY' : ''}`,
      },
      {
        id: 'cvs_mastery',
        name: 'Critical View of Safety & Anatomy',
        score: anatomicalMastery,
        detail: `${m.cvsConfirmed ? 'CVS verified' : 'CVS NOT verified'} · ${m.arteryClips || 0}/3 artery clips · ${m.ductClips || 0}/3 duct clips`,
      },
      {
        id: 'hemostasis',
        name: 'Hemostasis & Complication Control',
        score: crisisManagement,
        detail: `EBL ${ebl.toFixed(0)} mL · ${m.bleedEpisodes || 0} bleed events · ${m.bleedsControlled || 0} controlled`,
      },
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
    if (!record?.completed) {
      composite = null;
    }

    let tier = 'Incomplete';
    if (record?.completed) {
      if (!verification.valid || m.cbdInjury) {
        tier = 'Remediation Required';
      } else if (composite >= 90 && criticalSafetyEvents.length === 0) {
        tier = 'Attending Ready';
      } else if (composite >= 80) {
        tier = 'Proficient';
      } else if (composite >= 65) {
        tier = 'Developing';
      } else {
        tier = 'Remediation Required';
      }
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

  /**
   * Build a structured clinical Operative Note for review, JSON archive, or print-to-PDF.
   */
  function buildOperativeNote(record, surgeon) {
    const evalResult = evaluateOSATS(record);
    const m = record?.metrics || {};
    const profile = surgeon || { name: 'Unspecified Trainee', role: 'Surgical Resident', institution: 'Simulation Center' };
    return {
      documentType: 'Simulated Operative Note (Non-Clinical Training Record)',
      version: '6.0.0',
      generatedUtc: new Date().toISOString(),
      surgeon: {
        name: profile.name,
        role: profile.role,
        specialty: profile.specialty || 'General Surgery',
        institution: profile.institution || 'Omega Simulation Lab',
      },
      patient: record?.patient || {},
      procedure: {
        title: 'Laparoscopic Cholecystectomy',
        caseId: record?.caseId || 'standard_cholelithiasis',
        caseLabel: record?.caseLabel || 'Symptomatic Cholelithiasis',
        engineSource: record?.engineSource || 'SYNTHETIC',
        completed: !!record?.completed,
        durationS: Number((record?.durationS || 0).toFixed(1)),
      },
      safetyChecklist: {
        whoTimeOutCompleted: !!m.whoTimeOutCompleted,
        criticalViewOfSafety: {
          confirmed: !!m.cvsConfirmed,
          criteria: {
            calotTriangleCleared: (m.dissectionCleared || 0) >= (m.dissectionTotal || 6),
            lowerThirdOffCysticPlate: !!m.cysticPlateCleared,
            twoStructuresOnly: !!m.twoStructuresVerified && !m.cbdInjury,
          },
          verifiedBeforeClipping: evalResult.cvsConfirmedBeforeClipping,
        },
      },
      operativeFindings: {
        arteryClipsApplied: m.arteryClips || 0,
        ductClipsApplied: m.ductClips || 0,
        arteryDivided: !!m.arteryDivided,
        ductDivided: !!m.ductDivided,
        gallbladderBedCleared: `${m.bedCleared || 0}/${m.bedTotal || 5}`,
        estimatedBloodLossMl: Number((m.eblMl || 0).toFixed(1)),
        complications: evalResult.criticalSafetyEvents.length
          ? evalResult.criticalSafetyEvents
          : ['None recorded'],
      },
      assessment: evalResult,
      timeline: (record?.events || []).slice(0, 200),
      disclaimer:
        'Synthetic surgical training simulation record. Not validated for clinical credentialing or patient care.',
    };
  }

  const api = {
    verifyCholecystectomyTimeline,
    evaluateOSATS,
    buildOperativeNote,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.OmegaOSATS = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
