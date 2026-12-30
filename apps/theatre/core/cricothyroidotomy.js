// Emergency Surgical Cricothyroidotomy ("Can't Intubate, Can't Oxygenate" — CICO) Engine (50 Hz)
// Models ATLS / DAS Scalpel-Bougie-Tube anterior neck airway rescue:
// Laryngeal Handshake stabilization, vertical midline skin incision, horizontal lower cricothyroid
// membrane stab, gum-elastic bougie tracheal-ring click verification, 6.0 mm cuffed ETT railroad,
// waveform EtCO2 capnography & hypoxic SpO2 recovery, 2-0 silk flange fixation, carotid sheath &
// posterior tracheal wall safety enforcement, and 5 Hz kinematic replay.
(function (root) {
  'use strict';

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const dist2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  const CRIC_CASES = {
    facial_trauma_cico: {
      id: 'facial_trauma_cico',
      label: 'Maxillofacial Trauma CICO Airway Rescue',
      difficulty: 'Standard',
      patient: {
        id: 'SIM-CR-5104',
        ageSex: '34M',
        bmi: 24.8,
        asa: 'ASA IV-E',
        presentation: 'High-velocity facial trauma with massive oropharyngeal hemorrhage; failed video laryngoscopy & LMA — CICO declared.',
        ultrasound: 'Cervical CT / Airway US: Patent subglottic trachea; intact thyroid & cricoid cartilage; bilateral carotids 11 mm lateral.',
        labs: { wbc: '11.4 K/µL', hb: '11.2 g/dL', tBili: '0.7 mg/dL', alp: '68 U/L', inr: '1.1' },
        allergies: 'NKDA',
      },
      initialSpo2: 84.0,
      initialHr: 118,
      hypoxiaRate: 0.24,
      tissueFactor: 1.0,
      carotidMarginX: 9.0,
    },
    anaphylactic_laryngeal_edema: {
      id: 'anaphylactic_laryngeal_edema',
      label: 'Refractory Anaphylactic Laryngeal Edema CICO',
      difficulty: 'Intermediate',
      patient: {
        id: 'SIM-CR-5629',
        ageSex: '42F',
        bmi: 28.5,
        asa: 'ASA IV-E',
        presentation: 'Rapid supraglottic angioedema refractory to IM/IV epinephrine; complete glottic closure, bag-mask ineffective.',
        ultrasound: 'Cervical CT / Airway US: Severe supraglottic edema; engorged anterior jugular veins; cricothyroid membrane 8 mm deep.',
        labs: { wbc: '13.2 K/µL', hb: '12.8 g/dL', tBili: '0.6 mg/dL', alp: '74 U/L', inr: '1.0' },
        allergies: 'Penicillin / ACEi',
      },
      initialSpo2: 81.0,
      initialHr: 124,
      hypoxiaRate: 0.28,
      tissueFactor: 1.15,
      carotidMarginX: 8.5,
    },
    obese_short_neck_cico: {
      id: 'obese_short_neck_cico',
      label: 'Morbid Obesity & Anterior Neck Hematoma CICO',
      difficulty: 'Advanced',
      patient: {
        id: 'SIM-CR-6091',
        ageSex: '55M',
        bmi: 41.2,
        asa: 'ASA IV-E',
        presentation: 'Post-thyroidectomy neck hematoma with tracheal deviation & failed intubation; deep cricothyroid membrane requires vertical incision.',
        ultrasound: 'Cervical CT / Airway US: 22 mm pretracheal tissue depth; prominent superior cricothyroid vessel; narrow midline corridor.',
        labs: { wbc: '10.6 K/µL', hb: '10.9 g/dL', tBili: '0.8 mg/dL', alp: '86 U/L', inr: '1.2' },
        allergies: 'NKDA',
      },
      initialSpo2: 78.5,
      initialHr: 128,
      hypoxiaRate: 0.32,
      tissueFactor: 1.3,
      carotidMarginX: 8.0,
    },
  };

  const CRIC_WHO_ITEMS = [
    { id: 'cico_declared', label: 'CICO ("Can\'t Intubate, Can\'t Oxygenate") declared aloud; surgical airway rescue activated' },
    { id: 'oxygenation', label: '100% FiO2 passive apneic oxygenation continued; full neuromuscular blockade confirmed' },
    { id: 'kit_ready', label: '#10 scalpel, Trousseau dilator, gum-elastic bougie & 6.0 mm cuffed ETT ready at bedside' },
    { id: 'hazards', label: 'Laryngeal Handshake midline corridor, bilateral carotid sheaths & posterior tracheal wall briefed' },
    { id: 'capnography', label: 'BVM resuscitator, inline waveform EtCO2 capnography & 2-0 silk flange suture ready' },
  ];

  const CRIC_TOOLS = [
    { id: 'hook', name: '#10 Scalpel', key: '1', hint: 'Vertical midline skin incision (3/3), then horizontal stab over LOWER cricothyroid membrane (2/2)' },
    { id: 'dissector', name: 'Trousseau Dilator', key: '2', hint: 'Dilate cricothyroid membrane aperture gently to pass gum-elastic bougie' },
    { id: 'clipper', name: '6.0 mm Cuffed ETT', key: '3', hint: 'Railroad 6.0 mm cuffed ETT over bougie into trachea (2 clicks: entry -> seated)' },
    { id: 'shears', name: '2-0 Silk Fixation', key: '4', hint: 'Place 2 bilateral 2-0 silk flange anchor sutures after EtCO2 ventilation confirmed' },
    { id: 'suction', name: 'Yankauer Suction', key: '5', hint: 'Aspirate anterior neck blood to maintain clear midline cricothyroid view' },
    { id: 'pad', name: 'Hemostatic Gauze', key: '6', hint: 'Apply direct pressure to anterior jugular / carotid sheath bleeding' },
  ];

  class CricothyroidotomyCase {
    constructor(caseId = 'facial_trauma_cico', options = {}) {
      this.procedureType = 'cricothyroidotomy';
      this.procedureTitle = 'Emergency Surgical Cricothyroidotomy';
      this.config = CRIC_CASES[caseId] || CRIC_CASES.facial_trauma_cico;
      this.caseId = this.config.id;
      this.engineSource = options.livePulse ? 'PULSE' : 'SYNTHETIC';
      this.tick = 0;
      this.paused = false;
      this.completed = false;

      // Phases: briefing -> laryngeal_handshake -> membrane_incision -> bougie_confirmation -> tube_ventilation -> tube_fixation -> complete
      this.phase = 'briefing';

      this.whoChecks = {};
      for (const item of CRIC_WHO_ITEMS) this.whoChecks[item.id] = false;

      // Left hand stabilizes thyroid cartilage ("Laryngeal Handshake") at (0, 9.5)
      this.retractGoal = [0, 9.5];
      this.leftTip = [-12, 9.5];
      this.rightTip = [14, -10];
      this.leftGrasping = false;
      this.leftLocked = false;
      this.rightTool = 'hook';
      this.rightActive = false;
      this.jawAngle = 0;
      this.toolDepth = 1.5;

      this.scopeTilt = 0;
      this.scopeZoom = 1.0;
      this.lampIntensity = 88;

      // Anterior Neck Coordinate Orientation:
      // Midline x = 0; Superior = +y (Thyroid cartilage at y = +9.5); Inferior = -y (Cricoid ring at y = -7.5)
      // Cricothyroid membrane sits at y in [-4.0, +4.0], x in [-5.0, +5.0]
      // Bilateral carotid/IJV danger sheaths sit at |x| >= carotidMarginX (~8.0..9.0)
      // Thyroid isthmus / inferior danger below cricoid sits at y <= -11.5
      this.anatomy = {
        thyroidCenter: [0, 9.5],
        cricoidCenter: [0, -7.5],
        membraneCenter: [0, -1.0],
        carotidMarginX: this.config.carotidMarginX,
        inferiorDangerY: -11.5,
        // Phase 2: Vertical midline skin & fascia incision (3 sites from thyroid prominence to cricoid)
        skinSites: [
          { id: 'skin_sup', label: 'Midline vertical skin incision (superior thyroid notch)', pos: [0, 4.5], progress: 0, cleared: false },
          { id: 'skin_mid', label: 'Midline vertical skin incision (cricothyroid plane)', pos: [0, -0.5], progress: 0, cleared: false },
          { id: 'skin_inf', label: 'Midline vertical fascia incision (to cricoid arch)', pos: [0, -5.0], progress: 0, cleared: false },
        ],
        // Phase 3: Horizontal stab over lower cricothyroid membrane + Trousseau dilation (2 sites)
        membraneSites: [
          { id: 'mem_stab', label: 'Transverse #10 scalpel stab (lower half of cricothyroid membrane)', pos: [-1.5, -1.8], progress: 0, cleared: false },
          { id: 'mem_dilate', label: 'Trousseau dilation / lateral extension of membrane aperture', pos: [1.5, -1.8], progress: 0, cleared: false },
        ],
        // Phase 5: 2 sequential 6.0 mm cuffed ETT railroad steps over gum-elastic bougie
        ettTargets: [
          { id: 'ett_entry', label: 'Railroad 6.0 mm cuffed ETT bevel through cricothyroid membrane', pos: [0, -1.5], placed: false },
          { id: 'ett_seat', label: 'Advance cuffed ETT 2 cm distally into trachea & remove bougie', pos: [0, -5.0], placed: false },
        ],
        // Phase 6: 2 bilateral 2-0 silk flange anchor sutures
        sutureSites: [
          { id: 'suture_left', label: 'Left 2-0 silk ETT flange anchor suture', pos: [-5.5, -2.0], placed: false },
          { id: 'suture_right', label: 'Right 2-0 silk ETT flange anchor suture', pos: [5.5, -2.0], placed: false },
        ],
      };

      this.bougieInserted = false;
      this.trachealConfirmed = false;
      this.ventilationConfirmed = false;
      this.carotidInjury = false;
      this.posteriorWallInjury = false;
      this.bleed = null;
      this.poolMl = 0;
      this.smoke = 0;
      this.lastAlarm = null;
      this.ctReviewed = false;

      this.vitals = {
        hr: this.config.initialHr,
        sys: 136,
        dia: 84,
        map: 101,
        rr: 0, // Apneic / obstructed until surgical airway ventilated!
        spo2: this.config.initialSpo2,
        etco2: 0, // No EtCO2 waveform until cuffed ETT + BVM connected!
        insufflationMmHg: 0,
        eblMl: 0,
      };
      this.vitalHistory = [];
      this.replayFrames = [];
      this.events = [];
      this.bleedActiveTicks = 0;
      this.tractionGoodTicks = 0;
      this.tractionTotalTicks = 0;
      this.overcutTicks = 0;

      this.metrics = {
        whoTimeOutCompleted: false,
        skinCleared: 0,
        skinTotal: this.anatomy.skinSites.length,
        membraneCleared: 0,
        membraneTotal: this.anatomy.membraneSites.length,
        bougieInserted: false,
        trachealConfirmed: false,
        ettSegmentsPlaced: 0,
        ettSegmentsTotal: this.anatomy.ettTargets.length,
        ventilationConfirmed: false,
        suturesPlaced: 0,
        suturesTotal: this.anatomy.sutureSites.length,
        carotidInjury: false,
        posteriorWallInjury: false,
        lowestSpo2: this.config.initialSpo2,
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
      return this.leftGrasping && dist2(this.leftTip, this.retractGoal) <= 7.5;
    }

    get cvsCriteria() {
      const skinAndMemOk =
        this.metrics.skinCleared === this.metrics.skinTotal &&
        this.metrics.membraneCleared === this.metrics.membraneTotal;
      const bougieOk = this.bougieInserted;
      const safeOk = !this.carotidInjury && !this.posteriorWallInjury;
      return {
        calotCleared: skinAndMemOk,
        plateCleared: bougieOk,
        twoStructuresOnly: safeOk,
        allMet: skinAndMemOk && bougieOk && safeOk,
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
        this.logEvent('ct_reviewed', 'Emergency cervical airway axial CT / ultrasound landmarks reviewed');
      }
    }

    toggleWhoCheck(id, checked) {
      if (!(id in this.whoChecks)) return;
      this.whoChecks[id] = Boolean(checked);
    }

    completeWhoTimeOut() {
      const allChecked = CRIC_WHO_ITEMS.every((i) => this.whoChecks[i.id]);
      if (!allChecked) return false;
      this.metrics.whoTimeOutCompleted = true;
      if (this.phase === 'briefing') {
        this.phase = 'laryngeal_handshake';
        this.rightTool = 'hook';
        this.logEvent('who_timeout_complete', 'CICO Airway Rescue activated — Laryngeal Handshake & vertical midline skin incision');
        this._recordVital();
        this._recordReplayFrame();
      }
      return true;
    }

    selectTool(toolId) {
      if (!CRIC_TOOLS.some((t) => t.id === toolId)) return false;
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
      this.leftTip[0] = clamp(x, -24, 24);
      this.leftTip[1] = clamp(y, -18, 18);
    }

    moveRight(x, y) {
      this.rightTip[0] = clamp(x, -24, 24);
      this.rightTip[1] = clamp(y, -18, 18);
    }

    toggleLeftGrasp() {
      this.leftGrasping = !this.leftGrasping;
      this.leftLocked = this.leftGrasping;
      this.logEvent('left_grasp', this.leftGrasping ? 'Stabilized thyroid cartilage (Laryngeal Handshake)' : 'Released thyroid stabilization');
    }

    autoRetractOptimal() {
      this.leftTip = [this.retractGoal[0], this.retractGoal[1]];
      this.leftGrasping = true;
      this.leftLocked = true;
      this.logEvent('auto_retract', 'Laryngeal Handshake engaged — thyroid cartilage stabilized in midline');
      return true;
    }

    insertBougie() {
      if (this.phase !== 'bougie_confirmation') return false;
      if (!this.bougieInserted) {
        this.bougieInserted = true;
        this.metrics.bougieInserted = true;
        this.logEvent('airway_bougie_inserted', 'Gum-elastic bougie passed through cricothyroid membrane — tactile tracheal ring clicks felt');
        this.lastAlarm = { level: 'ok', text: 'Tracheal ring clicks felt on bougie! Confirm Tracheal Entry to railroad 6.0 mm cuffed ETT.' };
      }
      return true;
    }

    confirmCVS() {
      if (!this.cvsCriteria.allMet) {
        this.lastAlarm = { level: 'warn', text: 'Complete midline incision, horizontal membrane opening & insert gum-elastic bougie first!' };
        return false;
      }
      if (!this.trachealConfirmed) {
        this.trachealConfirmed = true;
        this.metrics.trachealConfirmed = true;
        this.phase = 'tube_ventilation';
        this.logEvent('tracheal_confirmed', 'Intratracheal gum-elastic bougie confirmed — railroad 6.0 mm cuffed ETT');
      }
      return true;
    }

    confirmVentilation() {
      if (this.phase !== 'tube_ventilation') return false;
      if (this.metrics.ettSegmentsPlaced < this.metrics.ettSegmentsTotal) {
        this.lastAlarm = { level: 'warn', text: 'Railroad the 6.0 mm cuffed ETT fully into the trachea (2/2) before BVM ventilation!' };
        return false;
      }
      if (!this.ventilationConfirmed) {
        this.ventilationConfirmed = true;
        this.metrics.ventilationConfirmed = true;
        this.vitals.rr = 14;
        this.vitals.etco2 = 38;
        this.vitals.spo2 = Math.max(this.vitals.spo2, 95.5);
        this.phase = 'tube_fixation';
        this.logEvent('etco2_confirmed', 'Cuff inflated, BVM connected — square-wave EtCO2 38 mmHg & bilateral breath sounds confirmed!');
        this.lastAlarm = { level: 'ok', text: 'AIRWAY SECURED! EtCO2 38 mmHg & SpO2 recovering — secure ETT flange with 2-0 Silk [4]!' };
      }
      return true;
    }

    triggerArterialBleed(reason = 'Pretracheal / anterior jugular vessel bleed') {
      if (this.bleed && !this.bleed.controlled) return;
      this.bleed = {
        source: 'carotid_vessel',
        pos: [6.5, -1.5],
        rateMlPerSec: 12.0,
        pressureHoldTicks: 0,
        requiredTicks: 32,
        controlled: false,
      };
      this.metrics.bleedEpisodes++;
      this.metrics.activeBleed = true;
      this.lastAlarm = { level: 'high', text: `NECK HEMORRHAGE (${reason}) — Apply Hemostatic Gauze [6] + Yankauer Suction [5]!` };
      this.logEvent('bleed_onset', reason, { source: 'carotid_vessel' });
    }

    performDiscreteAction() {
      if (this.paused || this.completed || this.phase === 'briefing') return { ok: false, reason: 'inactive' };
      const p = this.rightTip;

      if (this.rightTool === 'clipper') {
        if (!this.trachealConfirmed) {
          this.metrics.prematureTubeAttempts++;
          this.lastAlarm = { level: 'high', text: 'AIRWAY SAFETY STOP: Insert gum-elastic bougie & confirm tracheal ring clicks BEFORE advancing 6.0 mm ETT!' };
          this.logEvent('premature_ett_blocked', 'Attempted 6.0 mm ETT insertion prior to intratracheal bougie confirmation');
          return { ok: false, reason: 'bougie_required' };
        }
        if (this.phase !== 'tube_ventilation') {
          this.metrics.offTargetActions++;
          return { ok: false, reason: 'phase_mismatch' };
        }
        const nextIdx = this.metrics.ettSegmentsPlaced;
        const target = this.anatomy.ettTargets[nextIdx];
        if (!target) return { ok: false, reason: 'all_placed' };
        if (dist2(p, target.pos) <= 4.2) {
          target.placed = true;
          this.metrics.ettSegmentsPlaced++;
          this.logEvent('ett_advanced', `${target.label} (${this.metrics.ettSegmentsPlaced}/2)`, { step: target.id });
          if (this.metrics.ettSegmentsPlaced === this.metrics.ettSegmentsTotal) {
            this.lastAlarm = { level: 'ok', text: '6.0 mm cuffed ETT seated! Click "Inflate Cuff & Verify EtCO2" to ventilate.' };
          }
          return { ok: true, event: 'ett_advanced', step: target.id };
        }
        this.metrics.offTargetActions++;
        return { ok: false, reason: 'off_target' };
      }

      if (this.rightTool === 'shears') {
        if (this.phase !== 'tube_fixation') {
          this.metrics.offTargetActions++;
          this.lastAlarm = { level: 'warn', text: 'Confirm ETT ventilation & EtCO2 waveform before placing flange fixation sutures' };
          return { ok: false, reason: 'phase_mismatch' };
        }
        for (const s of this.anatomy.sutureSites) {
          if (s.placed) continue;
          if (dist2(p, s.pos) <= 4.2) {
            s.placed = true;
            this.metrics.suturesPlaced++;
            this.logEvent('flange_suture_placed', `${s.label} (${this.metrics.suturesPlaced}/2)`, { site: s.id });
            if (this.metrics.suturesPlaced === this.metrics.suturesTotal) {
              this.lastAlarm = { level: 'ok', text: '6.0 mm ETT secured with bilateral 2-0 silk sutures — ready to finish & debrief!' };
            }
            return { ok: true, event: 'flange_suture_placed', site: s.id };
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
      this.lastAlarm = { level: 'ok', text: `Neck hemostasis achieved (${reason})` };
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

      if (this.phase === 'laryngeal_handshake' || this.phase === 'membrane_incision') {
        this.tractionTotalTicks++;
        if (this.tractionOptimal) this.tractionGoodTicks++;
        this.metrics.tractionQualityRatio = this.tractionGoodTicks / Math.max(1, this.tractionTotalTicks);
      }

      const p = this.rightTip;
      if (this.rightActive) {
        if (this.rightTool === 'hook' || this.rightTool === 'dissector') {
          // Lateral carotid / internal jugular sheath violation!
          if (Math.abs(p[0]) >= this.anatomy.carotidMarginX && p[1] >= -10 && p[1] <= 12) {
            if (!this.carotidInjury) {
              this.carotidInjury = true;
              this.metrics.carotidInjury = true;
              this.triggerArterialBleed('Lateral neck violation — Carotid / Internal Jugular Sheath Injury!');
              this.logEvent('carotid_injury', 'Scalpel / dilator violated lateral carotid / IJV neurovascular sheath!');
            }
          }
          // Inferior thyroid isthmus / posterior tracheal wall violation!
          if (this.rightTool === 'hook' && p[1] <= this.anatomy.inferiorDangerY) {
            if (!this.posteriorWallInjury) {
              this.posteriorWallInjury = true;
              this.metrics.posteriorWallInjury = true;
              this.triggerArterialBleed('Low sub-cricoid / posterior tracheal wall injury!');
              this.logEvent('posterior_wall_injury', 'Over-inferior / deep scalpel injury violating sub-cricoid posterior tracheal wall!');
            }
          }

          if (this.phase === 'laryngeal_handshake' && this.rightTool === 'hook') {
            for (const site of this.anatomy.skinSites) {
              if (site.cleared) continue;
              if (dist2(p, site.pos) <= 3.8) {
                site.progress = clamp(site.progress + 0.07 / this.config.tissueFactor, 0, 1);
                if (site.progress >= 1) {
                  site.cleared = true;
                  this.metrics.skinCleared = this.anatomy.skinSites.filter((s) => s.cleared).length;
                  this.logEvent('skin_incision_cleared', `Incised ${site.label}`, { zone: site.id });
                  if (this.metrics.skinCleared === this.metrics.skinTotal) {
                    this.phase = 'membrane_incision';
                    this.logEvent('phase_advance', 'Vertical midline skin incision complete — palpate & incise lower cricothyroid membrane');
                  }
                }
                break;
              }
            }
          } else if (this.phase === 'membrane_incision') {
            for (const site of this.anatomy.membraneSites) {
              if (site.cleared) continue;
              const matchTool =
                (site.id === 'mem_stab' && this.rightTool === 'hook') ||
                (site.id === 'mem_dilate' && (this.rightTool === 'dissector' || this.rightTool === 'hook'));
              if (matchTool && dist2(p, site.pos) <= 3.8) {
                site.progress = clamp(site.progress + 0.068 / this.config.tissueFactor, 0, 1);
                if (site.progress >= 1) {
                  site.cleared = true;
                  this.metrics.membraneCleared = this.anatomy.membraneSites.filter((s) => s.cleared).length;
                  this.logEvent('membrane_opened', `Completed ${site.label}`, { zone: site.id });
                  if (this.metrics.membraneCleared === this.metrics.membraneTotal) {
                    this.phase = 'bougie_confirmation';
                    this.logEvent('phase_advance', 'Cricothyroid membrane opened & dilated — insert gum-elastic bougie');
                  }
                }
                break;
              }
            }
          }
        } else if (this.rightTool === 'pad') {
          if (this.bleed && !this.bleed.controlled && dist2(p, this.bleed.pos) <= 5.0) {
            this.bleed.pressureHoldTicks++;
            if (this.bleed.pressureHoldTicks >= this.bleed.requiredTicks) {
              this._resolveBleed('Direct gauze tamponade over anterior neck bleed');
            }
          }
        } else if (this.rightTool === 'suction') {
          this.poolMl = Math.max(0, this.poolMl - 0.95);
        }
      }

      if (this.bleed && !this.bleed.controlled) {
        const dt = 0.02;
        const holding = this.rightActive && this.rightTool === 'pad' && dist2(p, this.bleed.pos) <= 5.0;
        const loss = this.bleed.rateMlPerSec * (holding ? 0.15 : 1.0) * dt;
        this.vitals.eblMl += loss;
        this.poolMl = clamp(this.poolMl + loss * 0.85, 0, 140);
        this.bleedActiveTicks++;
        this.metrics.uncontrolledBleedSeconds = Number((this.bleedActiveTicks / 50).toFixed(2));
        this.metrics.eblMl = Number(this.vitals.eblMl.toFixed(1));
      }

      if (this.engineSource !== 'PULSE') {
        const lossFactor = clamp(this.vitals.eblMl / 600, 0, 1);
        const surge = this.bleed && !this.bleed.controlled ? 1 : 0;
        if (!this.ventilationConfirmed) {
          // Progressive CICO desaturation until airway ventilated!
          this.vitals.spo2 = clamp(this.vitals.spo2 - this.config.hypoxiaRate * 0.02, 58, 100);
          this.metrics.lowestSpo2 = Math.min(this.metrics.lowestSpo2, Number(this.vitals.spo2.toFixed(1)));
          const hypoxiaDrive = clamp((92 - this.vitals.spo2) / 30, 0, 1);
          const targetHr = this.vitals.spo2 < 68 ? 54 : 112 + 24 * hypoxiaDrive + 14 * surge;
          this.vitals.hr += (targetHr - this.vitals.hr) * 0.04;
          this.vitals.sys += (138 - 28 * lossFactor - 14 * (this.vitals.spo2 < 70 ? 1 : 0) - this.vitals.sys) * 0.04;
          this.vitals.dia += (84 - 16 * lossFactor - this.vitals.dia) * 0.04;
          this.vitals.rr = 0;
          this.vitals.etco2 = 0;
        } else {
          // Rapid physiological recovery once cuffed ETT + BVM ventilation active!
          this.vitals.spo2 += (clamp(99.2 - 2.0 * lossFactor, 90, 100) - this.vitals.spo2) * 0.12;
          this.vitals.hr += (82 + 26 * lossFactor + 12 * surge - this.vitals.hr) * 0.06;
          this.vitals.sys += (124 - 24 * lossFactor - 6 * surge - this.vitals.sys) * 0.06;
          this.vitals.dia += (76 - 14 * lossFactor - this.vitals.dia) * 0.06;
          this.vitals.rr += (14 - this.vitals.rr) * 0.1;
          this.vitals.etco2 += (38 - this.vitals.etco2) * 0.12;
        }
        this.vitals.map = Math.round((this.vitals.sys + 2 * this.vitals.dia) / 3);
      }

      if (this.tick % 25 === 0) this._recordVital();
      if (this.tick % 10 === 0) this._recordReplayFrame();
    }

    get readyToFinish() {
      return (
        this.phase === 'tube_fixation' &&
        this.metrics.trachealConfirmed &&
        this.metrics.ettSegmentsPlaced === this.metrics.ettSegmentsTotal &&
        this.metrics.ventilationConfirmed &&
        this.metrics.suturesPlaced === this.metrics.suturesTotal &&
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
        this.logEvent('operation_complete', 'Emergency Surgical Cricothyroidotomy complete: 6.0 mm cuffed ETT ventilated, EtCO2 confirmed & secured');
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
        version: '6.6.0',
        procedureType: 'cricothyroidotomy',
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
    CRIC_CASES,
    CRIC_WHO_ITEMS,
    CRIC_TOOLS,
    CricothyroidotomyCase,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.OmegaCricothyroidotomy = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
