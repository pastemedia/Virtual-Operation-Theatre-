// Emergency Tube Thoracostomy (Chest Tube Insertion) Deterministic Simulation Engine (50 Hz)
// Models Right 5th Intercostal Space Triangle of Safety anatomy, 4th & 5th ribs,
// inferior-margin Intercostal Neurovascular Bundle (VAN danger zone), parietal pleura pop,
// 360-degree Finger Thoracostomy sweep, 32 Fr apical chest tube insertion, Water-Seal Pleur-evac
// lung re-expansion & obstructive/hemorrhagic shock physiology recovery, silk stay sutures,
// and 5 Hz kinematic replay capture.
(function (root) {
  'use strict';

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const dist2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  const THORACOSTOMY_CASES = {
    tension_pneumothorax: {
      id: 'tension_pneumothorax',
      label: 'Right Tension Pneumothorax (Blunt Chest Trauma)',
      difficulty: 'Standard',
      patient: {
        id: 'SIM-TH-7102',
        ageSex: '34M',
        bmi: 24.8,
        asa: 'ASA IV-E',
        presentation: 'High-speed MVC; severe dyspnea, absent right breath sounds, distended neck veins, obstructive shock.',
        ultrasound: 'Thoracic CT/eFAST: Complete right lung collapse, absent lung sliding, +18 mmHg intrapleural tension & left mediastinal shift.',
        labs: { wbc: '11.4 K/µL', hb: '13.6 g/dL', tBili: '0.8 mg/dL', alp: '78 U/L', inr: '1.0' },
        allergies: 'NKDA',
      },
      pathology: 'pneumothorax',
      initialPleuralAirPct: 95,
      initialPleuralBloodMl: 40,
      initialLungExpansionPct: 26,
      initialPressureMmHg: 18,
      baseHr: 128,
      baseSys: 84,
      baseDia: 52,
      baseSpo2: 84,
      adhesionFactor: 1.0,
    },
    massive_hemothorax: {
      id: 'massive_hemothorax',
      label: 'Right Massive Hemothorax (Penetrating Thoracic Trauma)',
      difficulty: 'Intermediate',
      patient: {
        id: 'SIM-TH-8215',
        ageSex: '41M',
        bmi: 26.2,
        asa: 'ASA IV-E',
        presentation: 'Right lateral stab wound; dullness to percussion, flat neck veins, hypotension & acute blood loss.',
        ultrasound: 'Thoracic CT: Large dependent right hemothorax (~1,200 mL) compressing right lower/middle lobes; active ooze.',
        labs: { wbc: '12.1 K/µL', hb: '9.4 g/dL', tBili: '0.7 mg/dL', alp: '72 U/L', inr: '1.2' },
        allergies: 'Penicillin (rash)',
      },
      pathology: 'hemothorax',
      initialPleuralAirPct: 30,
      initialPleuralBloodMl: 950,
      initialLungExpansionPct: 38,
      initialPressureMmHg: 10,
      baseHr: 124,
      baseSys: 88,
      baseDia: 56,
      baseSpo2: 89,
      adhesionFactor: 1.1,
    },
    empyema_loculated: {
      id: 'empyema_loculated',
      label: 'Loculated Parapneumonic Empyema (Dense Pleural Adhesions)',
      difficulty: 'Advanced',
      patient: {
        id: 'SIM-TH-9328',
        ageSex: '63F',
        bmi: 29.5,
        asa: 'ASA III',
        presentation: 'Persistent fever, pleuritic pain, and hypoxic respiratory distress despite IV antibiotics.',
        ultrasound: 'Thoracic CT: Thickened enhancing parietal pleura ("split pleura" sign) with septated pleural fluid pockets.',
        labs: { wbc: '19.8 K/µL', hb: '11.2 g/dL', tBili: '1.0 mg/dL', alp: '108 U/L', inr: '1.1' },
        allergies: 'NKDA',
      },
      pathology: 'empyema',
      initialPleuralAirPct: 20,
      initialPleuralBloodMl: 620,
      initialLungExpansionPct: 48,
      initialPressureMmHg: 7,
      baseHr: 112,
      baseSys: 104,
      baseDia: 64,
      baseSpo2: 90,
      adhesionFactor: 1.35,
    },
  };

  const THORACOSTOMY_WHO_ITEMS = [
    { id: 'identity', label: 'Patient identity, RIGHT hemithorax side, and ATLS indication verified' },
    { id: 'oxygen', label: 'High-flow O₂, pulse oximetry, ECG, IV access & blood products ready' },
    { id: 'imaging', label: 'Thoracic axial CT / eFAST reviewed (mediastinal shift, fluid level & diaphragm height)' },
    { id: 'landmarks', label: 'Triangle of Safety (5th ICS mid-axillary line) & superior 5th rib border (avoid VAN) marked' },
    { id: 'equipment', label: 'Chlorhexidine prep, 1% lidocaine, #10 scalpel, Kelly clamp, 32 Fr tube, 0-silk & Pleur-evac ready' },
  ];

  const THORACOSTOMY_TOOLS = [
    { id: 'dissector', name: 'Kelly Hemostat', key: '1', hint: 'Bluntly dissect over SUPERIOR border of 5th rib & pop parietal pleura (avoid VAN!)' },
    { id: 'hook', name: '#10 Scalpel', key: '2', hint: 'Perform 2–3 cm skin incision along SUPERIOR border of 5th rib (never incise under 4th rib!)' },
    { id: 'clipper', name: '32 Fr Chest Tube', key: '3', hint: 'Advance 32 Fr chest tube apically/posteriorly after 360° finger sweep confirmation' },
    { id: 'shears', name: '0-Silk Suture', key: '4', hint: 'Place 2 silk stay sutures around tube exit site to anchor & seal tract' },
    { id: 'suction', name: 'Water-Seal Suction', key: '5', hint: 'Connect Pleur-evac (-20 cmH₂O) to evacuate air/hemothorax & re-expand lung' },
    { id: 'pad', name: 'Finger Sweep / Gauze', key: '6', hint: 'Perform 360° digital finger thoracostomy sweep (Phase 4) or tamponade intercostal bleed' },
  ];

  class ThoracostomyCase {
    constructor(caseId = 'tension_pneumothorax', options = {}) {
      this.procedureType = 'thoracostomy';
      this.procedureTitle = 'Emergency Tube Thoracostomy';
      this.config = THORACOSTOMY_CASES[caseId] || THORACOSTOMY_CASES.tension_pneumothorax;
      this.caseId = this.config.id;
      this.engineSource = options.livePulse ? 'PULSE' : 'SYNTHETIC';
      this.tick = 0;
      this.paused = false;
      this.completed = false;

      // Phases: briefing -> landmark_incision -> blunt_dissection -> finger_sweep -> tube_insertion -> secure_verify -> complete
      this.phase = 'briefing';

      this.whoChecks = {};
      for (const item of THORACOSTOMY_WHO_ITEMS) this.whoChecks[item.id] = false;

      this.retractGoal = [-14, 1.5];
      this.leftTip = [-18, 6];
      this.rightTip = [18, -4];
      this.leftGrasping = false;
      this.leftLocked = false;
      this.rightTool = 'hook';
      this.rightActive = false;
      this.jawAngle = 0;
      this.toolDepth = 2.0;

      this.scopeTilt = 0;
      this.scopeZoom = 1.0;
      this.lampIntensity = 85;

      // Right 5th Intercostal Space (Mid-Axillary Line) coordinate system:
      // 4th Rib runs horizontally at y = +9.5; Intercostal Neurovascular Bundle (VAN) runs along its INFERIOR border at y = +6.8!
      // Safe Intercostal Corridor (over SUPERIOR border of 5th Rib): y = -1.5 to +2.0
      // 5th Rib runs horizontally at y = -5.5
      // Diaphragm / Liver Dome danger floor below y = -13.0
      // Lung Apex direction: superior-posterior toward (-16, +12)
      this.anatomy = {
        rib4Y: 9.5,
        vanY: 6.8,
        rib5Y: -5.5,
        diaphragmY: -13.0,
        vanDangerBand: [5.0, 8.8],
        // Phase 2: 2 skin incision zones strictly over superior border of 5th rib
        incisionSites: [
          { id: 'inc_ant', label: 'Anterior skin incision over superior 5th rib', pos: [-4.5, -1.2], progress: 0, cleared: false },
          { id: 'inc_post', label: 'Posterior skin incision over superior 5th rib', pos: [4.5, -1.2], progress: 0, cleared: false },
        ],
        // Phase 3: 3 progressive blunt Kelly hemostat tunnel layers
        dissectionSites: [
          { id: 'kelly_subq', label: 'Subcutaneous tunnel over 5th rib superior margin', pos: [-2.0, -0.5], progress: 0, cleared: false },
          { id: 'kelly_muscle', label: 'Spread intercostal muscle fibers bluntly', pos: [0.0, 0.4], progress: 0, cleared: false },
          { id: 'kelly_pleura', label: 'Controlled parietal pleura pop (decompression rush)', pos: [2.0, 0.8], progress: 0, cleared: false },
        ],
        // Phase 4: 360-degree Finger Thoracostomy Sweep checkpoints (superior & posterior pleural sweep)
        sweepSites: [
          { id: 'sweep_sup', label: '360° finger sweep — superior/anterior pleural confirmation', pos: [-3.5, 2.2], progress: 0, cleared: false },
          { id: 'sweep_post', label: '360° finger sweep — posterior/inferior adhesion release', pos: [3.5, 2.0], progress: 0, cleared: false },
        ],
        // Phase 5: 32 Fr Chest Tube sequential insertion path (entry -> apical-posterior target)
        tubeTargets: [
          { id: 'tube_entry', label: 'Pleural entry tract (5th ICS)', pos: [0, 0.8], seated: false },
          { id: 'tube_apex', label: 'Apical-posterior pleural seat (sentinel hole inside)', pos: [-11.5, 11.5], seated: false },
        ],
        // Phase 6: 2 0-Silk Stay Sutures around skin incision
        sutureSites: [
          { id: 'suture_ant', label: 'Anterior 0-silk mattress stay suture', pos: [-4.2, -1.0], sutured: false },
          { id: 'suture_post', label: 'Posterior 0-silk securing tie', pos: [4.2, -1.0], sutured: false },
        ],
      };

      this.pleuralAirPct = this.config.initialPleuralAirPct;
      this.pleuralBloodMl = this.config.initialPleuralBloodMl;
      this.lungExpansionPct = this.config.initialLungExpansionPct;
      this.intrapleuralPressureMmHg = this.config.initialPressureMmHg;
      this.pleuralDecompressed = false;
      this.pleuralEntryConfirmed = false;
      this.waterSealVerified = false;
      this.vanInjury = false;
      this.organInjury = false;
      this.bleed = null;
      this.poolMl = 0;
      this.smoke = 0;
      this.lastAlarm = null;
      this.ctReviewed = false;

      this.vitals = {
        hr: this.config.baseHr,
        sys: this.config.baseSys,
        dia: this.config.baseDia,
        map: Math.round((this.config.baseSys + 2 * this.config.baseDia) / 3),
        rr: 26,
        spo2: this.config.baseSpo2,
        etco2: 31,
        insufflationMmHg: this.config.initialPressureMmHg,
        eblMl: 0,
      };
      this.vitalHistory = [];
      this.replayFrames = [];
      this.events = [];
      this.bleedActiveTicks = 0;
      this.tractionGoodTicks = 0;
      this.tractionTotalTicks = 0;

      this.metrics = {
        whoTimeOutCompleted: false,
        incisionCleared: 0,
        incisionTotal: this.anatomy.incisionSites.length,
        dissectionCleared: 0,
        dissectionTotal: this.anatomy.dissectionSites.length,
        sweepCleared: 0,
        sweepTotal: this.anatomy.sweepSites.length,
        pleuralEntryConfirmed: false,
        tubeSegmentsPlaced: 0,
        tubeSegmentsTotal: this.anatomy.tubeTargets.length,
        suturesPlaced: 0,
        suturesTotal: this.anatomy.sutureSites.length,
        waterSealVerified: false,
        lungExpansionPct: this.lungExpansionPct,
        pleuralAirPct: this.pleuralAirPct,
        pleuralBloodMl: this.pleuralBloodMl,
        vanInjury: false,
        organInjury: false,
        eblMl: 0,
        activeBleed: false,
        bleedEpisodes: 0,
        bleedsControlled: 0,
        uncontrolledBleedSeconds: 0,
        offTargetActions: 0,
        wrongToolAttempts: 0,
        toolExchanges: 0,
        instrumentCollisions: 0,
        prematureTubeAttempts: 0,
        tractionSlips: 0,
        tractionTears: 0,
        tractionQualityRatio: 1,
      };

      this.logEvent('case_loaded', `Loaded ${this.config.label} (${this.config.patient.id})`);
    }

    get elapsedSeconds() {
      return this.tick / 50;
    }

    get tractionOptimal() {
      return this.leftGrasping && dist2(this.leftTip, this.retractGoal) <= 9.0;
    }

    get cvsCriteria() {
      const incOk = this.metrics.incisionCleared === this.metrics.incisionTotal;
      const entryOk =
        this.metrics.dissectionCleared === this.metrics.dissectionTotal &&
        this.metrics.sweepCleared === this.metrics.sweepTotal;
      const safeOk = !this.vanInjury && !this.organInjury;
      return {
        calotCleared: incOk,
        plateCleared: entryOk,
        twoStructuresOnly: safeOk,
        allMet: incOk && entryOk && safeOk,
      };
    }

    logEvent(type, detail, extra = {}) {
      this.events.push({
        tick: this.tick,
        s: Number(this.elapsedSeconds.toFixed(2)),
        type,
        detail,
        ...extra,
      });
    }

    markCTReviewed() {
      if (!this.ctReviewed) {
        this.ctReviewed = true;
        this.logEvent('ct_reviewed', 'Pre-operative thoracic axial CT / eFAST reviewed');
      }
    }

    toggleWhoCheck(id, checked) {
      if (!(id in this.whoChecks)) return;
      this.whoChecks[id] = Boolean(checked);
    }

    completeWhoTimeOut() {
      const allChecked = THORACOSTOMY_WHO_ITEMS.every((i) => this.whoChecks[i.id]);
      if (!allChecked) return false;
      this.metrics.whoTimeOutCompleted = true;
      if (this.phase === 'briefing') {
        this.phase = 'landmark_incision';
        this.rightTool = 'hook';
        this.logEvent('who_timeout_complete', 'ATLS Trauma Time-Out verified — incise over superior 5th rib border');
        this._recordVital();
        this._recordReplayFrame();
      }
      return true;
    }

    selectTool(toolId) {
      if (!THORACOSTOMY_TOOLS.some((t) => t.id === toolId)) return false;
      if (this.rightTool !== toolId) {
        this.rightTool = toolId;
        this.rightActive = false;
        this.metrics.toolExchanges++;
        this.logEvent('tool_select', `Selected ${toolId}`, { tool: toolId });
      }
      return true;
    }

    setJawAngle(deg) {
      this.jawAngle = clamp(Math.round(deg), -45, 45);
    }

    moveLeft(x, y) {
      this.leftTip[0] = clamp(x, -30, 20);
      this.leftTip[1] = clamp(y, -18, 18);
    }

    moveRight(x, y) {
      this.rightTip[0] = clamp(x, -26, 30);
      this.rightTip[1] = clamp(y, -18, 18);
    }

    toggleLeftGrasp() {
      this.leftGrasping = !this.leftGrasping;
      this.leftLocked = this.leftGrasping;
      this.logEvent('left_grasp', this.leftGrasping ? 'Stabilized chest wall skin traction' : 'Released skin traction');
    }

    autoRetractOptimal() {
      this.leftTip = [this.retractGoal[0], this.retractGoal[1]];
      this.leftGrasping = true;
      this.leftLocked = true;
      this.logEvent('auto_retract', 'Chest wall taut over 5th intercostal space (Triangle of Safety)');
      return true;
    }

    confirmCVS() {
      if (!this.cvsCriteria.allMet) {
        this.lastAlarm = { level: 'warn', text: 'Complete skin incision, Kelly pleura pop & 360° finger sweep first!' };
        return false;
      }
      if (!this.pleuralEntryConfirmed) {
        this.pleuralEntryConfirmed = true;
        this.metrics.pleuralEntryConfirmed = true;
        this.phase = 'tube_insertion';
        this.logEvent('pleural_entry_confirmed', '360° Finger Thoracostomy & intrapleural entry verified — advance 32 Fr Chest Tube');
      }
      return true;
    }

    verifyWaterSeal() {
      if (this.phase !== 'secure_verify') return false;
      if (this.metrics.suturesPlaced < this.metrics.suturesTotal) {
        this.lastAlarm = { level: 'warn', text: 'Place both 0-silk stay sutures before final water-seal confirmation' };
        return false;
      }
      if (this.lungExpansionPct < 90 || this.metrics.activeBleed) {
        this.lastAlarm = { level: 'warn', text: 'Ensure lung re-expansion (>= 90%) and hemostasis before finalizing' };
        return false;
      }
      if (!this.waterSealVerified) {
        this.waterSealVerified = true;
        this.metrics.waterSealVerified = true;
        this.logEvent('water_seal_confirmed', 'Water-seal tidaling confirmed, lung fully re-expanded, sentinel hole intrapleural');
      }
      return true;
    }

    triggerArterialBleed(reason = 'Intercostal artery injury (VAN bundle)') {
      if (this.bleed && !this.bleed.controlled) return;
      this.bleed = {
        source: 'intercostal_artery',
        pos: [0.5, this.anatomy.vanY],
        rateMlPerSec: 12.0,
        pressureHoldTicks: 0,
        requiredTicks: 35,
        controlled: false,
      };
      this.metrics.bleedEpisodes++;
      this.metrics.activeBleed = true;
      this.lastAlarm = { level: 'high', text: `INTERCOSTAL ARTERY BLEED (${reason}) — Apply Direct Pressure Gauze [6] + Suction [5]!` };
      this.logEvent('bleed_onset', reason, { source: 'intercostal_artery' });
    }

    performDiscreteAction() {
      if (this.paused || this.completed || this.phase === 'briefing') return { ok: false, reason: 'inactive' };
      const p = this.rightTip;

      if (this.rightTool === 'clipper') {
        if (!this.pleuralEntryConfirmed) {
          this.metrics.prematureTubeAttempts++;
          this.lastAlarm = { level: 'high', text: 'ATLS SAFETY STOP: Perform 360° Finger Sweep & confirm pleural entry BEFORE advancing chest tube!' };
          this.logEvent('premature_tube_blocked', 'Attempted chest tube insertion prior to 360° finger sweep confirmation');
          return { ok: false, reason: 'finger_sweep_required' };
        }
        if (this.phase !== 'tube_insertion') {
          this.metrics.offTargetActions++;
          return { ok: false, reason: 'phase_mismatch' };
        }
        const nextIdx = this.metrics.tubeSegmentsPlaced;
        const target = this.anatomy.tubeTargets[nextIdx];
        if (!target) return { ok: false, reason: 'already_placed' };
        if (dist2(p, target.pos) <= 4.5) {
          target.seated = true;
          this.metrics.tubeSegmentsPlaced++;
          this.logEvent('tube_advanced', `32 Fr chest tube seated at ${target.label} (${this.metrics.tubeSegmentsPlaced}/2)`, { target: target.id });
          if (this.metrics.tubeSegmentsPlaced === this.metrics.tubeSegmentsTotal) {
            this.lastAlarm = { level: 'ok', text: '32 Fr tube seated apically — hold Water-Seal Suction [5] to evacuate air/blood & re-expand lung!' };
          }
          return { ok: true, event: 'tube_advanced', target: target.id };
        }
        this.metrics.offTargetActions++;
        return { ok: false, reason: 'off_target' };
      }

      if (this.rightTool === 'shears') {
        if (this.phase !== 'secure_verify') {
          this.metrics.offTargetActions++;
          this.lastAlarm = { level: 'warn', text: 'Complete chest tube placement & lung re-expansion before securing with 0-silk sutures' };
          return { ok: false, reason: 'phase_mismatch' };
        }
        for (const s of this.anatomy.sutureSites) {
          if (s.sutured) continue;
          if (dist2(p, s.pos) <= 3.8) {
            s.sutured = true;
            this.metrics.suturesPlaced++;
            this.logEvent('stay_suture_placed', `0-Silk stay suture ${this.metrics.suturesPlaced}/2 tied securely`, { site: s.id });
            if (this.metrics.suturesPlaced === this.metrics.suturesTotal) {
              this.lastAlarm = { level: 'ok', text: '2/2 0-silk stay sutures tied — click "Confirm Water-Seal Tidaling" to complete!' };
            }
            return { ok: true, event: 'stay_suture_placed', site: s.id };
          }
        }
        this.metrics.offTargetActions++;
        return { ok: false, reason: 'off_target' };
      }

      this.metrics.wrongToolAttempts++;
      return { ok: false, reason: 'continuous_tool' };
    }

    _resolveBleed(reason) {
      if (!this.bleed || this.bleed.controlled) return;
      this.bleed.controlled = true;
      this.metrics.activeBleed = false;
      this.metrics.bleedsControlled++;
      this.lastAlarm = { level: 'ok', text: `Intercostal hemostasis achieved (${reason})` };
      this.logEvent('bleed_controlled', reason, { source: this.bleed.source });
    }

    applyLivePulse(obs) {
      if (!obs || !Number.isFinite(obs.hr)) return;
      this.engineSource = 'PULSE';
      this.vitals.hr = obs.hr;
      this.vitals.rr = obs.rr;
      this.vitals.sys = obs.sys;
      this.vitals.dia = obs.dia;
      this.vitals.map = Math.round((obs.sys + 2 * obs.dia) / 3);
      this.vitals.spo2 = clamp(obs.spo2 <= 1 ? obs.spo2 * 100 : obs.spo2, 50, 100);
      if (Number.isFinite(obs.eblMl)) {
        this.vitals.eblMl = Math.max(this.vitals.eblMl, obs.eblMl);
        this.metrics.eblMl = this.vitals.eblMl;
      }
    }

    step() {
      if (this.paused || this.completed || this.phase === 'briefing') return;
      this.tick++;

      if (this.phase === 'landmark_incision' || this.phase === 'blunt_dissection') {
        this.tractionTotalTicks++;
        if (this.tractionOptimal) this.tractionGoodTicks++;
        this.metrics.tractionQualityRatio = this.tractionGoodTicks / Math.max(1, this.tractionTotalTicks);
      }

      const p = this.rightTip;
      if (this.rightActive) {
        // Check Intercostal Neurovascular Bundle (VAN) along inferior margin of 4th rib!
        if ((this.rightTool === 'hook' || this.rightTool === 'dissector') && p[1] >= this.anatomy.vanDangerBand[0] && p[1] <= this.anatomy.vanDangerBand[1] && Math.abs(p[0]) <= 14) {
          if (!this.vanInjury) {
            this.vanInjury = true;
            this.metrics.vanInjury = true;
            this.triggerArterialBleed('Incised/dissected inferior margin of 4th rib (VAN neurovascular bundle!)');
            this.logEvent('van_injury', 'Intercostal Neurovascular Bundle (VAN) lacerated along inferior 4th rib border!');
          }
        }
        // Check Diaphragm / Hepatic Dome laceration if sharp scalpel goes too low!
        if (this.rightTool === 'hook' && p[1] <= this.anatomy.diaphragmY + 1.5 && Math.abs(p[0]) <= 14) {
          if (!this.organInjury) {
            this.organInjury = true;
            this.metrics.organInjury = true;
            this.lastAlarm = { level: 'high', text: 'CRITICAL SAFETY EVENT: Low incision below 6th ICS lacerated diaphragm / liver dome!' };
            this.logEvent('organ_injury', 'Diaphragmatic / subdiaphragmatic injury from overly inferior chest wall entry!');
          }
        }

        if (this.rightTool === 'hook' && this.phase === 'landmark_incision') {
          for (const site of this.anatomy.incisionSites) {
            if (site.cleared) continue;
            if (dist2(p, site.pos) <= 3.8) {
              site.progress = clamp(site.progress + 0.065, 0, 1);
              if (site.progress >= 1) {
                site.cleared = true;
                this.metrics.incisionCleared = this.anatomy.incisionSites.filter((s) => s.cleared).length;
                this.logEvent('incision_zone_cleared', `Completed ${site.label}`, { zone: site.id });
                if (this.metrics.incisionCleared === this.metrics.incisionTotal) {
                  this.phase = 'blunt_dissection';
                  this.logEvent('phase_advance', 'Skin incision complete over 5th rib — switch to Kelly Hemostat [1] for blunt dissection');
                }
              }
              break;
            }
          }
        } else if (this.rightTool === 'dissector' && this.phase === 'blunt_dissection') {
          for (const site of this.anatomy.dissectionSites) {
            if (site.cleared) continue;
            if (dist2(p, site.pos) <= 3.8) {
              site.progress = clamp(site.progress + 0.058 / this.config.adhesionFactor, 0, 1);
              if (site.progress >= 1) {
                site.cleared = true;
                this.metrics.dissectionCleared = this.anatomy.dissectionSites.filter((s) => s.cleared).length;
                this.logEvent('kelly_layer_cleared', `Cleared ${site.label}`, { zone: site.id });
                if (site.id === 'kelly_pleura') {
                  // Parietal pleura pop immediately relieves tension physiology!
                  this.pleuralDecompressed = true;
                  this.intrapleuralPressureMmHg = 0;
                  this.pleuralAirPct = Math.max(25, this.pleuralAirPct - 45);
                  this.lungExpansionPct = Math.min(72, this.lungExpansionPct + 26);
                  this.lastAlarm = { level: 'ok', text: 'PLEURAL POP! Rush of air/fluid — tension relieved! Perform 360° Finger Sweep [6].' };
                  this.logEvent('pleura_decompressed', 'Parietal pleura entered — intrapleural tension decompressed');
                }
                if (this.metrics.dissectionCleared === this.metrics.dissectionTotal) {
                  this.phase = 'finger_sweep';
                  this.logEvent('phase_advance', 'Pleural cavity entered — perform 360° Finger Sweep [6] to verify intrapleural space');
                }
              }
              break;
            }
          }
        } else if (this.rightTool === 'pad') {
          if (this.bleed && !this.bleed.controlled && dist2(p, this.bleed.pos) <= 4.5) {
            this.bleed.pressureHoldTicks++;
            if (this.bleed.pressureHoldTicks >= this.bleed.requiredTicks) {
              this._resolveBleed('Direct gauze tamponade over intercostal vessel');
            }
          } else if (this.phase === 'finger_sweep') {
            for (const site of this.anatomy.sweepSites) {
              if (site.cleared) continue;
              if (dist2(p, site.pos) <= 4.2) {
                site.progress = clamp(site.progress + 0.06 / this.config.adhesionFactor, 0, 1);
                if (site.progress >= 1) {
                  site.cleared = true;
                  this.metrics.sweepCleared = this.anatomy.sweepSites.filter((s) => s.cleared).length;
                  this.logEvent('finger_sweep_zone', `Verified ${site.label}`, { zone: site.id });
                  if (this.cvsCriteria.allMet) {
                    this.lastAlarm = { level: 'ok', text: '360° Finger Sweep complete — click "Confirm Pleural Entry" to advance 32 Fr Chest Tube!' };
                  }
                }
                break;
              }
            }
          }
        } else if (this.rightTool === 'suction') {
          this.poolMl = Math.max(0, this.poolMl - 0.9);
          if (this.phase === 'tube_insertion' && this.metrics.tubeSegmentsPlaced === this.metrics.tubeSegmentsTotal) {
            this.pleuralAirPct = Math.max(0, this.pleuralAirPct - 2.4);
            this.pleuralBloodMl = Math.max(0, this.pleuralBloodMl - 22.0);
            this.intrapleuralPressureMmHg = clamp(this.intrapleuralPressureMmHg - 0.2, -6, 18);
            const airFrac = 1 - this.pleuralAirPct / Math.max(1, this.config.initialPleuralAirPct);
            const bloodFrac = 1 - this.pleuralBloodMl / Math.max(1, this.config.initialPleuralBloodMl);
            this.lungExpansionPct = clamp(
              this.config.initialLungExpansionPct + (100 - this.config.initialLungExpansionPct) * (0.5 * airFrac + 0.5 * bloodFrac),
              this.lungExpansionPct,
              100
            );
            if (this.pleuralAirPct <= 2 && this.pleuralBloodMl <= 25) {
              this.pleuralAirPct = 0;
              this.pleuralBloodMl = 0;
              this.lungExpansionPct = 100;
              this.intrapleuralPressureMmHg = -5;
              this.phase = 'secure_verify';
              this.logEvent('lung_reexpanded', 'Water-seal Pleur-evac evacuated pleural cavity — right lung 100% re-expanded');
              this.lastAlarm = { level: 'ok', text: 'Lung re-expanded! Switch to 0-Silk Suture [4] to anchor chest tube.' };
            }
          }
        }
      }

      if (this.bleed && !this.bleed.controlled) {
        const dt = 0.02;
        const holding = this.rightActive && this.rightTool === 'pad' && dist2(p, this.bleed.pos) <= 4.5;
        const loss = this.bleed.rateMlPerSec * (holding ? 0.15 : 1.0) * dt;
        this.vitals.eblMl += loss;
        this.poolMl = clamp(this.poolMl + loss * 0.85, 0, 120);
        this.bleedActiveTicks++;
        this.metrics.uncontrolledBleedSeconds = Number((this.bleedActiveTicks / 50).toFixed(2));
        this.metrics.eblMl = Number(this.vitals.eblMl.toFixed(1));
      }

      this.metrics.lungExpansionPct = Number(this.lungExpansionPct.toFixed(1));
      this.metrics.pleuralAirPct = Number(this.pleuralAirPct.toFixed(1));
      this.metrics.pleuralBloodMl = Number(this.pleuralBloodMl.toFixed(1));
      this.vitals.insufflationMmHg = Math.round(this.intrapleuralPressureMmHg);

      // Physiology: Shock recovers smoothly as intrapleural tension drops & lung re-expands!
      if (this.engineSource !== 'PULSE') {
        const recovery = clamp((this.lungExpansionPct - this.config.initialLungExpansionPct) / Math.max(1, 100 - this.config.initialLungExpansionPct), 0, 1);
        const bleedLoss = clamp(this.vitals.eblMl / 600, 0, 1);
        const targetHr = this.config.baseHr - (this.config.baseHr - 78) * recovery + 26 * bleedLoss;
        const targetSys = this.config.baseSys + (120 - this.config.baseSys) * recovery - 28 * bleedLoss;
        const targetDia = this.config.baseDia + (74 - this.config.baseDia) * recovery - 14 * bleedLoss;
        const targetSpo2 = this.config.baseSpo2 + (99.0 - this.config.baseSpo2) * recovery - 3.0 * bleedLoss;
        const targetRr = 26 - 11 * recovery + 4 * bleedLoss;

        this.vitals.hr += (targetHr - this.vitals.hr) * 0.05;
        this.vitals.sys += (targetSys - this.vitals.sys) * 0.05;
        this.vitals.dia += (targetDia - this.vitals.dia) * 0.05;
        this.vitals.map = Math.round((this.vitals.sys + 2 * this.vitals.dia) / 3);
        this.vitals.rr += (targetRr - this.vitals.rr) * 0.05;
        this.vitals.spo2 += (clamp(targetSpo2, 75, 100) - this.vitals.spo2) * 0.05;
      }

      if (this.tick % 25 === 0) this._recordVital();
      if (this.tick % 10 === 0) this._recordReplayFrame();
    }

    get readyToFinish() {
      return (
        this.phase === 'secure_verify' &&
        this.metrics.tubeSegmentsPlaced === this.metrics.tubeSegmentsTotal &&
        this.metrics.suturesPlaced === this.metrics.suturesTotal &&
        this.waterSealVerified &&
        this.lungExpansionPct >= 90 &&
        !this.metrics.activeBleed &&
        this.poolMl <= 8
      );
    }

    finishCase() {
      if (this.completed) return this.exportRecord();
      const completeOk = this.readyToFinish;
      this.completed = completeOk;
      if (completeOk) {
        this.phase = 'complete';
        this.logEvent('operation_complete', 'Tube thoracostomy complete: 32 Fr apical chest tube secured, lung re-expanded & water-seal tidaling verified');
      } else {
        this.logEvent('operation_ended_early', `Ended early during phase: ${this.phase}`);
      }
      this._recordVital();
      this._recordReplayFrame();
      return this.exportRecord();
    }

    _recordVital() {
      if (this.vitalHistory.length >= 600) this.vitalHistory.shift();
      this.vitalHistory.push({
        s: Number(this.elapsedSeconds.toFixed(2)),
        hr: Number(this.vitals.hr.toFixed(1)),
        sys: Number(this.vitals.sys.toFixed(1)),
        dia: Number(this.vitals.dia.toFixed(1)),
        spo2: Number(this.vitals.spo2.toFixed(1)),
        eblMl: Number(this.vitals.eblMl.toFixed(1)),
      });
    }

    _recordReplayFrame() {
      if (this.replayFrames.length >= 1200) this.replayFrames.shift();
      this.replayFrames.push([
        Number(this.elapsedSeconds.toFixed(2)),
        Number(this.leftTip[0].toFixed(1)),
        Number(this.leftTip[1].toFixed(1)),
        Number(this.rightTip[0].toFixed(1)),
        Number(this.rightTip[1].toFixed(1)),
        this.rightTool,
        this.phase,
        Math.round(this.vitals.hr),
        Math.round(this.vitals.sys),
        Number(this.vitals.eblMl.toFixed(1)),
      ]);
    }

    exportRecord() {
      return {
        version: '6.4.0',
        procedureType: 'thoracostomy',
        procedureTitle: this.procedureTitle,
        caseId: this.caseId,
        caseLabel: this.config.label,
        difficulty: this.config.difficulty,
        patient: this.config.patient,
        engineSource: this.engineSource,
        completed: this.completed,
        phase: this.phase,
        durationS: Number(this.elapsedSeconds.toFixed(2)),
        ticks: this.tick,
        metrics: { ...this.metrics },
        vitals: { ...this.vitals },
        vitalHistory: this.vitalHistory.slice(),
        replayFrames: this.replayFrames.slice(),
        events: this.events.slice(),
      };
    }
  }

  const api = {
    THORACOSTOMY_CASES,
    THORACOSTOMY_WHO_ITEMS,
    THORACOSTOMY_TOOLS,
    ThoracostomyCase,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.OmegaThoracostomy = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
