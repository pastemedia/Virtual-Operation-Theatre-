// Laparoscopic Appendectomy Deterministic Simulation Engine (50 Hz)
// Models RLQ ileocecal/appendiceal anatomy, retrocecal mobilization, mesoappendix window
// & appendiceal artery control, 2+1 base ligation, clean division, RLQ lavage & Endobag retrieval,
// plus right ureter / iliac vessel safety corridor and hemodynamics.
(function (root) {
  'use strict';

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const dist2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  function distPointToSegment(p, a, b) {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const lenSq = dx * dx + dy * dy || 1e-9;
    const t = clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / lenSq, 0, 1);
    return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
  }

  function minDistToPolyline(p, pts) {
    let best = Infinity;
    for (let i = 1; i < pts.length; i++) {
      const d = distPointToSegment(p, pts[i - 1], pts[i]);
      if (d < best) best = d;
    }
    return best;
  }

  const APPENDECTOMY_CASES = {
    uncomplicated_appendicitis: {
      id: 'uncomplicated_appendicitis',
      label: 'Acute Uncomplicated Appendicitis',
      difficulty: 'Standard',
      patient: {
        id: 'SIM-AP-4108',
        ageSex: '24M',
        bmi: 23.6,
        asa: 'ASA I',
        presentation: '18 hours periumbilical pain migrating to RLQ; anorexia, McBurney rebound tenderness (Alvarado 8/10).',
        ultrasound: '9.5 mm non-compressible blind-ending tubular RLQ structure, 6 mm appendicolith, no free fluid.',
        labs: { wbc: '13.4 K/µL', hb: '14.6 g/dL', tBili: '0.7 mg/dL', alp: '76 U/L', inr: '1.0' },
        allergies: 'NKDA',
      },
      ureterDangerRadius: 3.8,
      retrocecalOffset: 0,
      maxTractionPull: 18.0,
      initialPurulentMl: 0,
      adhesionFactor: 1.0,
      mesoOoze: false,
    },
    retrocecal_appendicitis: {
      id: 'retrocecal_appendicitis',
      label: 'Retrocecal Appendicitis (Ureter Proximity)',
      difficulty: 'Intermediate',
      patient: {
        id: 'SIM-AP-5219',
        ageSex: '37F',
        bmi: 27.1,
        asa: 'ASA II',
        presentation: '28 hours right flank & RLQ pain, positive psoas sign, low-grade fever 38.1°C.',
        ultrasound: '11.2 mm retrocecal appendix tethered along white line of Toldt, overlying right psoas & ureter.',
        labs: { wbc: '15.2 K/µL', hb: '12.9 g/dL', tBili: '0.9 mg/dL', alp: '82 U/L', inr: '1.0' },
        allergies: 'Sulfa',
      },
      ureterDangerRadius: 4.5,
      retrocecalOffset: 2.0,
      maxTractionPull: 16.0,
      initialPurulentMl: 8,
      adhesionFactor: 1.25,
      mesoOoze: true,
    },
    perforated_appendicitis: {
      id: 'perforated_appendicitis',
      label: 'Perforated Appendicitis w/ Purulent Collection',
      difficulty: 'Advanced',
      patient: {
        id: 'SIM-AP-6340',
        ageSex: '56M',
        bmi: 29.8,
        asa: 'ASA III',
        presentation: '54 hours worsening RLQ pain, fever 39.0°C, localized RLQ guarding and tachycardia.',
        ultrasound: '13.4 mm gangrenous appendiceal tip with wall defect, 45 mL RLQ purulent collection, base preserved.',
        labs: { wbc: '19.4 K/µL', hb: '13.2 g/dL', tBili: '1.3 mg/dL', alp: '94 U/L', inr: '1.1' },
        allergies: 'NKDA',
      },
      ureterDangerRadius: 4.2,
      retrocecalOffset: 1.0,
      maxTractionPull: 14.5,
      initialPurulentMl: 45,
      adhesionFactor: 1.35,
      mesoOoze: true,
    },
  };

  const APPENDECTOMY_WHO_ITEMS = [
    { id: 'identity', label: 'Patient identity, consent, and RLQ laparoscopic appendectomy site confirmed' },
    { id: 'antibiotic', label: 'Broad-spectrum prophylaxis (Cefoxitin / Piperacillin-Tazobactam) given within 60 min' },
    { id: 'imaging', label: 'Pre-operative RLQ ultrasound & axial pelvic/RLQ CT slices reviewed' },
    { id: 'critical_steps', label: 'Mesoappendix artery control, 2+1 cecal base ligation & ureter safety plan briefed' },
    { id: 'equipment', label: 'CO₂ insufflator (12 mmHg), 30° scope, Endoloop/clips, suction & Endobag verified' },
  ];

  const APPENDECTOMY_TOOLS = [
    { id: 'dissector', name: 'Maryland Dissector', key: '1', hint: 'Create mesenteric window at appendiceal base & mobilize adhesions' },
    { id: 'hook', name: 'L-Hook Cautery', key: '2', hint: 'Divide retrocecal peritoneal attachments & coagulate mesoappendix' },
    { id: 'clipper', name: 'Endoloop / Clips', key: '3', hint: 'Control appendiceal artery & seat 2 proximal + 1 distal base ligatures' },
    { id: 'shears', name: 'Laparoscopic Shears', key: '4', hint: 'Divide controlled mesoappendix & ligated appendiceal base' },
    { id: 'suction', name: 'Suction / Irrigator', key: '5', hint: 'Aspirate RLQ purulent collection, blood pool & smoke plume' },
    { id: 'pad', name: 'Bipolar / Gauze', key: '6', hint: 'Coagulate appendiceal artery hemorrhage or mesoappendiceal ooze' },
  ];

  class AppendectomyCase {
    constructor(caseId = 'uncomplicated_appendicitis', options = {}) {
      this.procedureType = 'appendectomy';
      this.procedureTitle = 'Laparoscopic Appendectomy';
      this.config = APPENDECTOMY_CASES[caseId] || APPENDECTOMY_CASES.uncomplicated_appendicitis;
      this.caseId = this.config.id;
      this.engineSource = options.livePulse ? 'PULSE' : 'SYNTHETIC';
      this.tick = 0;
      this.paused = false;
      this.completed = false;

      // Phases: briefing -> exposure -> mesoappendix -> base_ligation -> division -> stump_lavage -> complete
      this.phase = 'briefing';

      this.whoChecks = {};
      for (const item of APPENDECTOMY_WHO_ITEMS) this.whoChecks[item.id] = false;

      // Left grasper holds appendix tip / mesoappendix; right hand works base & mesoappendix
      this.tipRest = [-6, 11];
      this.retractGoal = [-19, 17];
      this.leftTip = [-12, 13];
      this.rightTip = [22, -6];
      this.leftGrasping = false;
      this.leftLocked = false;
      this.rightTool = 'dissector';
      this.rightActive = false;
      this.jawAngle = 0;
      this.toolDepth = 2.0;

      this.scopeTilt = 0;
      this.scopeZoom = 1.0;
      this.lampIntensity = 80;

      const off = this.config.retrocecalOffset;
      // Model mm coordinates in RLQ laparoscopic view:
      // Cecum lies inferior-left ([-14, -14]); appendix rises superiorly toward [-6, 11];
      // Mesoappendix & appendiceal artery run on the medial (right) border of the appendix;
      // Right Ureter & Iliac Vessels course posteriorly on the far right (x ~ 14.5).
      this.anatomy = {
        cecumCenter: [-12, -13],
        ureter: [
          [16.0 - off * 0.5, 19],
          [15.0 - off * 0.5, 6],
          [14.5 - off * 0.5, -6],
          [16.0 - off * 0.5, -19],
        ],
        appendixBase: [-6.5, -6.5],
        appendixMid: [-5.5, 1.5],
        appendicealArtery: [
          [5.5, -3.5],
          [2.0, 1.5],
          [-2.0, 6.5],
        ],
        // 4 dissection sites: retrocecal attachments + mesoappendiceal window
        dissectionSites: [
          { id: 'toldt_lat', label: 'Lateral peritoneal fold (line of Toldt)', pos: [-11.5, 3.0], layer: 'peritoneum', progress: 0, cleared: false },
          { id: 'meso_ant', label: 'Anterior mesoappendix leaf', pos: [0.5, 2.5], layer: 'meso', progress: 0, cleared: false },
          { id: 'meso_post', label: 'Posterior mesoappendix leaf', pos: [2.5, -0.5], layer: 'meso', progress: 0, cleared: false },
          { id: 'base_window', label: 'Appendiceal base mesenteric window', pos: [-2.0, -4.0], layer: 'window', progress: 0, cleared: false },
        ],
        // Appendiceal artery control + 2+1 base ligatures
        arteryTarget: { id: 'aa_clip', pos: [2.4, 1.2], targetAngle: -30, controlled: false, divided: false },
        baseLigatures: [
          { id: 'base_prox1', role: 'proximal', pos: [-6.2, -5.2], targetAngle: 15, seated: false },
          { id: 'base_prox2', role: 'proximal', pos: [-5.9, -3.2], targetAngle: 15, seated: false },
          { id: 'base_dist1', role: 'distal', pos: [-5.5, 0.4], targetAngle: 15, seated: false },
        ],
        divisionSite: { pos: [-5.7, -1.4], divided: false },
      };

      this.baseViewConfirmed = false;
      this.specimenBagged = false;
      this.bleed = null;
      this.poolMl = 0;
      this.purulentMl = this.config.initialPurulentMl;
      this.contaminationSpill = false;
      this.smoke = 0;
      this.ureterHeat = 0;
      this.ureterInjury = false;
      this.lastAlarm = null;
      this.ctReviewed = false;

      this.vitals = {
        hr: caseId === 'perforated_appendicitis' ? 96 : 78,
        sys: caseId === 'perforated_appendicitis' ? 112 : 122,
        dia: caseId === 'perforated_appendicitis' ? 68 : 74,
        map: caseId === 'perforated_appendicitis' ? 83 : 90,
        rr: caseId === 'perforated_appendicitis' ? 18 : 14,
        spo2: 99.0,
        etco2: 36,
        insufflationMmHg: 12,
        eblMl: 0,
      };
      this.vitalHistory = [];
      this.replayFrames = [];
      this.events = [];
      this.tractionGoodTicks = 0;
      this.tractionTotalTicks = 0;
      this.bleedActiveTicks = 0;
      this.overPullCooldown = 0;
      this.ureterWarnCooldown = 0;
      this.smokeWarnCooldown = 0;

      this.metrics = {
        whoTimeOutCompleted: false,
        dissectionCleared: 0,
        dissectionTotal: this.anatomy.dissectionSites.length,
        arteryControlled: false,
        mesoDivided: false,
        baseViewConfirmed: false,
        baseLigatures: 0,
        appendixDivided: false,
        specimenBagged: false,
        initialPurulentMl: this.config.initialPurulentMl,
        residualPurulentMl: this.config.initialPurulentMl,
        contaminationSpill: false,
        eblMl: 0,
        activeBleed: false,
        bleedEpisodes: 0,
        bleedsControlled: 0,
        uncontrolledBleedSeconds: 0,
        offTargetActions: 0,
        wrongToolAttempts: 0,
        toolExchanges: 0,
        instrumentCollisions: 0,
        clipAngleErrors: 0,
        prematureLigationAttempts: 0,
        tractionSlips: 0,
        tractionTears: 0,
        tractionQualityRatio: 1,
        thermalWarnings: 0,
        ureterProximityWarnings: 0,
        ureterInjury: false,
        smokeHazeWarnings: 0,
      };

      this._recordVital();
    }

    get elapsedSeconds() {
      return this.tick / 50;
    }

    logEvent(type, detail = '', extra = {}) {
      if (this.events.length < 500) {
        this.events.push({
          tick: this.tick,
          s: Number(this.elapsedSeconds.toFixed(2)),
          type,
          detail,
          ...extra,
        });
      }
    }

    markCTReviewed() {
      if (!this.ctReviewed) {
        this.ctReviewed = true;
        this.logEvent('ct_reviewed', 'Pre-operative RLQ axial CT reviewed');
      }
    }

    toggleWhoCheck(id, value) {
      if (!Object.prototype.hasOwnProperty.call(this.whoChecks, id)) return false;
      this.whoChecks[id] = value === undefined ? !this.whoChecks[id] : !!value;
      return this.whoChecks[id];
    }

    completeWhoTimeOut() {
      const allChecked = APPENDECTOMY_WHO_ITEMS.every((item) => this.whoChecks[item.id]);
      if (!allChecked) return false;
      if (!this.metrics.whoTimeOutCompleted) {
        this.metrics.whoTimeOutCompleted = true;
        this.phase = 'exposure';
        this.logEvent('who_timeout_complete', 'WHO Time-Out verified; 3-port laparoscopic RLQ access established');
      }
      return true;
    }

    selectTool(toolId) {
      if (this.completed || !APPENDECTOMY_TOOLS.some((t) => t.id === toolId)) return false;
      if (this.rightTool === toolId) return true;
      this.rightTool = toolId;
      this.rightActive = false;
      this.metrics.toolExchanges++;
      this.logEvent('tool_change', `Selected ${toolId}`, { tool: toolId });
      return true;
    }

    setJawAngle(deg) {
      this.jawAngle = clamp(Math.round(deg), -45, 45);
    }

    moveRight(x, y) {
      const next = [clamp(x, -44, 44), clamp(y, -26, 26)];
      if (dist2(next, this.leftTip) < 2.2) {
        this.metrics.instrumentCollisions++;
        this.lastAlarm = { level: 'warn', text: 'Instrument collision — maintain RLQ triangulation' };
        return false;
      }
      this.rightTip = next;
      return true;
    }

    moveLeft(x, y) {
      const next = [clamp(x, -42, 42), clamp(y, -24, 24)];
      if (dist2(next, this.rightTip) < 2.2) {
        this.metrics.instrumentCollisions++;
        return false;
      }
      this.leftTip = next;
      if (this.leftGrasping && this.pullDistance > this.config.maxTractionPull) {
        if (this.overPullCooldown === 0) {
          this.metrics.tractionTears++;
          this.overPullCooldown = 40;
          this.lastAlarm = { level: 'high', text: 'Excessive traction on inflamed appendix — perforation risk!' };
          this.logEvent('traction_tear', `Appendiceal traction ${this.pullDistance.toFixed(1)} mm exceeded safe limit`);
        }
      }
      return true;
    }

    toggleLeftGrasp() {
      if (this.phase === 'briefing' || this.completed) return false;
      if (this.leftGrasping) {
        this.leftGrasping = false;
        this.leftLocked = false;
        if (this.phase === 'mesoappendix' || this.phase === 'base_ligation') {
          this.metrics.tractionSlips++;
          this.logEvent('traction_released', 'Appendiceal tip traction released mid-dissection');
        }
        return false;
      }
      if (dist2(this.leftTip, this.appendixTipPosition) <= 9.0) {
        this.leftGrasping = true;
        this.logEvent('grasper_attached', 'Atraumatic grasper secured on mesoappendix / appendiceal tip');
        return true;
      }
      this.metrics.offTargetActions++;
      return false;
    }

    autoRetractOptimal() {
      if (this.phase === 'briefing' || this.completed) return false;
      this.leftTip = this.retractGoal.slice();
      this.leftGrasping = true;
      this.leftLocked = true;
      if (this.phase === 'exposure') {
        this.phase = 'mesoappendix';
      }
      this.logEvent('optimal_exposure', 'Appendix elevated anterolaterally — mesoappendix & cecal base exposed');
      return true;
    }

    get appendixTipPosition() {
      if (!this.leftGrasping) return this.tipRest.slice();
      const dx = this.leftTip[0] - this.tipRest[0];
      const dy = this.leftTip[1] - this.tipRest[1];
      const pull = Math.hypot(dx, dy);
      const scale = pull > 0 ? Math.min(1, 14 / pull) : 1;
      return [this.tipRest[0] + dx * 0.72 * scale, this.tipRest[1] + dy * 0.72 * scale];
    }

    get pullDistance() {
      return this.leftGrasping ? dist2(this.tipRest, this.leftTip) : 0;
    }

    get tractionOptimal() {
      return this.leftGrasping && dist2(this.leftTip, this.retractGoal) <= 7.0 && this.pullDistance <= this.config.maxTractionPull;
    }

    /** Analogous 3-point safety view for Appendectomy: base window cleared, artery controlled, cecum-base junction clear */
    get cvsCriteria() {
      const windowCleared = this.anatomy.dissectionSites.every((s) => s.cleared);
      const arterySecured = this.anatomy.arteryTarget.controlled && this.anatomy.arteryTarget.divided;
      const baseJunctionClear = windowCleared && this.tractionOptimal && !this.ureterInjury;
      return {
        calotCleared: windowCleared,
        plateCleared: arterySecured,
        twoStructuresOnly: baseJunctionClear,
        allMet: windowCleared && arterySecured && baseJunctionClear,
      };
    }

    confirmCVS() {
      const criteria = this.cvsCriteria;
      if (!criteria.allMet) {
        this.metrics.offTargetActions++;
        this.lastAlarm = {
          level: 'warn',
          text: 'Cecal-appendiceal base view NOT ready — clear all 4 mesoappendix zones and secure/divide appendiceal artery first',
        };
        return false;
      }
      if (!this.baseViewConfirmed) {
        this.baseViewConfirmed = true;
        this.metrics.baseViewConfirmed = true;
        if (this.phase === 'mesoappendix') this.phase = 'base_ligation';
        this.logEvent('base_view_confirmed', 'Healthy cecal-appendiceal junction & retroperitoneal ureter safety confirmed');
      }
      return true;
    }

    triggerArterialBleed(reason = 'Appendiceal artery hemorrhage') {
      if (this.bleed && !this.bleed.controlled) return;
      this.bleed = {
        source: 'appendiceal_artery',
        pos: this.anatomy.arteryTarget.pos.slice(),
        rateMlPerSec: 15.0,
        pressureHoldTicks: 0,
        requiredTicks: 30,
        controlled: false,
      };
      this.metrics.bleedEpisodes++;
      this.metrics.activeBleed = true;
      this.lastAlarm = { level: 'high', text: `ACTIVE MESENTERIC BLEED (${reason}) — Apply Bipolar/Gauze [6] or Clip [3] + Suction [5]!` };
      this.logEvent('bleed_onset', reason, { source: 'appendiceal_artery' });
    }

    extractSpecimen() {
      if (this.phase !== 'stump_lavage' || !this.metrics.appendixDivided) return false;
      if (this.metrics.activeBleed || this.poolMl > 8 || this.purulentMl > 8) {
        this.lastAlarm = { level: 'warn', text: 'Complete hemostasis and suction RLQ fluid before Endobag extraction' };
        return false;
      }
      if (!this.specimenBagged) {
        this.specimenBagged = true;
        this.metrics.specimenBagged = true;
        this.logEvent('specimen_bagged', 'Appendix placed in laparoscopic Endobag and retrieved cleanly via umbilical port');
      }
      return true;
    }

    performDiscreteAction() {
      if (this.paused || this.completed || this.phase === 'briefing') return { ok: false, reason: 'inactive' };
      const p = this.rightTip;

      const ureterDist = minDistToPolyline(p, this.anatomy.ureter);
      if (ureterDist < this.config.ureterDangerRadius && (this.rightTool === 'clipper' || this.rightTool === 'shears')) {
        this.ureterInjury = true;
        this.metrics.ureterInjury = true;
        this.lastAlarm = { level: 'high', text: 'CRITICAL EVENT: Right ureter / iliac vessel injury! Abort retroperitoneal clipping.' };
        this.logEvent('ureter_injury', `Instrument (${this.rightTool}) violated right ureter corridor (${ureterDist.toFixed(1)} mm)`);
        return { ok: false, reason: 'ureter_injury' };
      }

      if (this.rightTool === 'clipper') {
        // 1. Appendiceal artery clip in mesoappendix phase
        const aa = this.anatomy.arteryTarget;
        if (!aa.controlled && dist2(p, aa.pos) <= 3.4) {
          if (Math.abs(this.jawAngle - aa.targetAngle) > 15) {
            this.metrics.clipAngleErrors++;
            this.lastAlarm = { level: 'warn', text: `Align jaw angle near ${aa.targetAngle}° for appendiceal artery (now ${this.jawAngle}°)` };
            return { ok: false, reason: 'jaw_angle' };
          }
          aa.controlled = true;
          this.metrics.arteryControlled = true;
          if (this.bleed && !this.bleed.controlled && this.bleed.source === 'appendiceal_artery') {
            this._resolveBleed('Clipped appendiceal artery');
          }
          this.logEvent('artery_controlled', 'Appendiceal artery secured with titanium clip', { structure: 'appendiceal_artery' });
          return { ok: true, event: 'artery_controlled' };
        }

        // 2. Cecal-appendiceal base Endoloop / clips (2 proximal + 1 distal)
        for (const lig of this.anatomy.baseLigatures) {
          if (lig.seated) continue;
          if (dist2(p, lig.pos) <= 3.0) {
            if (!this.baseViewConfirmed) {
              this.metrics.prematureLigationAttempts++;
              this.lastAlarm = { level: 'high', text: 'SAFETY STOP: Clear mesoappendix, secure appendiceal artery & confirm cecal base view BEFORE ligating!' };
              this.logEvent('premature_ligation_blocked', 'Attempted base ligation prior to base view confirmation');
              return { ok: false, reason: 'base_view_required' };
            }
            if (Math.abs(this.jawAngle - lig.targetAngle) > 15) {
              this.metrics.clipAngleErrors++;
              this.lastAlarm = { level: 'warn', text: `Align Endoloop/clip jaw near ${lig.targetAngle}° (currently ${this.jawAngle}°)` };
              return { ok: false, reason: 'jaw_angle' };
            }
            lig.seated = true;
            this.metrics.baseLigatures++;
            this.logEvent('ligature_applied', `Seated ${lig.role} base ligature (${this.metrics.baseLigatures}/3)`, {
              ligatureId: lig.id,
              role: lig.role,
            });
            if (this.metrics.baseLigatures === 3 && this.phase === 'base_ligation') {
              this.phase = 'division';
              this.logEvent('phase_advance', '2+1 cecal base ligatures secured — ready to divide appendix');
            }
            return { ok: true, event: 'ligature_applied', ligatureId: lig.id };
          }
        }

        this.metrics.offTargetActions++;
        return { ok: false, reason: 'off_target' };
      }

      if (this.rightTool === 'shears') {
        // 1. Divide controlled mesoappendix / appendiceal artery
        const aa = this.anatomy.arteryTarget;
        if (!aa.divided && dist2(p, aa.pos) <= 3.4) {
          if (!aa.controlled) {
            this.triggerArterialBleed('Divided uncontrolled appendiceal artery');
            this.metrics.offTargetActions++;
            return { ok: false, reason: 'uncontrolled_artery' };
          }
          aa.divided = true;
          this.metrics.mesoDivided = true;
          this.logEvent('mesoappendix_divided', 'Mesoappendix & controlled appendiceal artery divided cleanly');
          if (this.config.mesoOoze && !this.bleed) {
            this.bleed = {
              source: 'meso_ooze',
              pos: [aa.pos[0] + 0.6, aa.pos[1] - 0.8],
              rateMlPerSec: 6.5,
              pressureHoldTicks: 0,
              requiredTicks: 22,
              controlled: false,
            };
            this.metrics.bleedEpisodes++;
            this.metrics.activeBleed = true;
            this.lastAlarm = { level: 'warn', text: 'Small mesoappendiceal venous ooze — coagulate with Bipolar [6] or L-Hook [2]' };
            this.logEvent('bleed_onset', 'Mesoappendiceal bed venous ooze', { source: 'meso_ooze' });
          }
          return { ok: true, event: 'mesoappendix_divided' };
        }

        // 2. Divide appendiceal base between proximal and distal ligatures
        const div = this.anatomy.divisionSite;
        if (!div.divided && dist2(p, div.pos) <= 3.2) {
          if (this.metrics.baseLigatures < 3) {
            this.contaminationSpill = true;
            this.metrics.contaminationSpill = true;
            this.purulentMl = Math.min(100, this.purulentMl + 30);
            this.metrics.residualPurulentMl = Number(this.purulentMl.toFixed(1));
            this.lastAlarm = { level: 'high', text: 'CONTAMINATION SPILL: Divided appendix without 2+1 base ligatures!' };
            this.logEvent('fecal_spill', 'Attempted appendiceal division without full 2+1 base ligation');
            return { ok: false, reason: 'unligated_base' };
          }
          div.divided = true;
          this.metrics.appendixDivided = true;
          this.phase = 'stump_lavage';
          this.logEvent('appendix_divided', 'Appendix divided cleanly between distal and proximal cecal ligatures');
          return { ok: true, event: 'appendix_divided' };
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
      this.lastAlarm = { level: 'ok', text: `Hemostasis achieved (${reason}) — suction residual fluid` };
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
      if (this.overPullCooldown > 0) this.overPullCooldown--;
      if (this.ureterWarnCooldown > 0) this.ureterWarnCooldown--;
      if (this.smokeWarnCooldown > 0) this.smokeWarnCooldown--;

      if (this.phase === 'exposure' && this.tractionOptimal) {
        this.leftLocked = true;
        this.phase = 'mesoappendix';
        this.logEvent('exposure_achieved', 'Appendix elevated — mesoappendix & cecal base exposed');
      }

      if (this.phase === 'mesoappendix' || this.phase === 'base_ligation') {
        this.tractionTotalTicks++;
        if (this.tractionOptimal) this.tractionGoodTicks++;
        this.metrics.tractionQualityRatio = this.tractionGoodTicks / Math.max(1, this.tractionTotalTicks);
      }

      const p = this.rightTip;
      const ureterDist = minDistToPolyline(p, this.anatomy.ureter);

      if (this.rightActive) {
        if (this.rightTool === 'dissector' || this.rightTool === 'hook') {
          if (this.rightTool === 'hook') {
            this.smoke = clamp(this.smoke + 0.0085, 0, 1);
            if (this.smoke > 0.65 && this.smokeWarnCooldown === 0) {
              this.metrics.smokeHazeWarnings++;
              this.smokeWarnCooldown = 120;
              this.lastAlarm = { level: 'warn', text: 'Electrosurgical smoke haze — clear with Suction/Irrigator [5]' };
            }
            if (ureterDist < this.config.ureterDangerRadius + 1.4) {
              this.ureterHeat = clamp(this.ureterHeat + 0.035, 0, 1);
              if (this.ureterWarnCooldown === 0) {
                this.metrics.thermalWarnings++;
                this.metrics.ureterProximityWarnings++;
                this.ureterWarnCooldown = 50;
                this.lastAlarm = { level: 'high', text: `THERMAL WARNING: L-Hook ${ureterDist.toFixed(1)} mm from Right Ureter!` };
              }
              if (this.ureterHeat >= 0.98 && !this.ureterInjury) {
                this.ureterInjury = true;
                this.metrics.ureterInjury = true;
                this.logEvent('ureter_injury', 'Monopolar thermal injury to Right Ureter');
              }
            }
            if (this.bleed && !this.bleed.controlled && this.bleed.source === 'meso_ooze' && dist2(p, this.bleed.pos) <= 4.2) {
              this.bleed.pressureHoldTicks++;
              if (this.bleed.pressureHoldTicks >= this.bleed.requiredTicks) {
                this._resolveBleed('L-Hook coagulation');
              }
            }
          }

          if (this.phase === 'mesoappendix') {
            for (const site of this.anatomy.dissectionSites) {
              if (site.cleared) continue;
              if (dist2(p, site.pos) <= 3.8) {
                const rate = (this.tractionOptimal ? 0.058 : 0.028) / this.config.adhesionFactor;
                site.progress = clamp(site.progress + rate, 0, 1);
                if (site.progress >= 1) {
                  site.cleared = true;
                  this.metrics.dissectionCleared = this.anatomy.dissectionSites.filter((s) => s.cleared).length;
                  this.logEvent('dissection_zone_cleared', `Cleared ${site.label}`, { zone: site.id });
                }
                break;
              }
            }
          }
        } else if (this.rightTool === 'pad') {
          if (this.bleed && !this.bleed.controlled && dist2(p, this.bleed.pos) <= 5.0) {
            this.bleed.pressureHoldTicks++;
            if (this.bleed.pressureHoldTicks >= this.bleed.requiredTicks) {
              this._resolveBleed('Bipolar / gauze hemostasis');
            }
          }
          // Bipolar can also seal the appendiceal artery directly!
          const aa = this.anatomy.arteryTarget;
          if (!aa.controlled && dist2(p, aa.pos) <= 3.5) {
            aa.bipolarTicks = (aa.bipolarTicks || 0) + 1;
            if (aa.bipolarTicks >= 22) {
              aa.controlled = true;
              this.metrics.arteryControlled = true;
              this.logEvent('artery_controlled', 'Appendiceal artery sealed with bipolar energy', { structure: 'appendiceal_artery' });
            }
          }
        } else if (this.rightTool === 'suction') {
          this.smoke = clamp(this.smoke - 0.048, 0, 1);
          if (this.poolMl > 0) this.poolMl = Math.max(0, this.poolMl - 1.5);
          if (this.purulentMl > 0) {
            this.purulentMl = Math.max(0, this.purulentMl - 1.6);
            this.metrics.residualPurulentMl = Number(this.purulentMl.toFixed(1));
          }
        }
      }

      this.ureterHeat = Math.max(0, this.ureterHeat - 0.012);
      this.smoke = Math.max(0, this.smoke - 0.0015);

      if (this.bleed && !this.bleed.controlled) {
        this.bleedActiveTicks++;
        this.metrics.uncontrolledBleedSeconds = Number((this.bleedActiveTicks / 50).toFixed(2));
        const deltaMl = this.bleed.rateMlPerSec * 0.02;
        this.vitals.eblMl += deltaMl;
        this.metrics.eblMl = Number(this.vitals.eblMl.toFixed(1));
        this.poolMl = Math.min(140, this.poolMl + deltaMl * 1.1);
      }

      if (this.engineSource !== 'PULSE') {
        const baseHr = this.caseId === 'perforated_appendicitis' ? 96 : 78;
        const baseSys = this.caseId === 'perforated_appendicitis' ? 112 : 122;
        const lossFactor = clamp(this.vitals.eblMl / 450, 0, 1.2);
        const bleedSurge = this.bleed && !this.bleed.controlled ? 1 : 0;
        this.vitals.hr += (baseHr + 32 * lossFactor + 9 * bleedSurge - this.vitals.hr) * 0.04;
        this.vitals.sys += (baseSys - 30 * lossFactor - 6 * bleedSurge - this.vitals.sys) * 0.04;
        this.vitals.dia += (72 - 15 * lossFactor - 3 * bleedSurge - this.vitals.dia) * 0.04;
        this.vitals.map = Math.round((this.vitals.sys + 2 * this.vitals.dia) / 3);
        this.vitals.rr += (15 + 6 * lossFactor + 2 * bleedSurge - this.vitals.rr) * 0.04;
        this.vitals.spo2 += (clamp(99.0 - 2.6 * lossFactor - 0.5 * bleedSurge, 88, 100) - this.vitals.spo2) * 0.04;
      }

      if (this.tick % 25 === 0) this._recordVital();
      if (this.tick % 10 === 0) this._recordReplayFrame();
    }

    get readyToFinish() {
      return (
        this.phase === 'stump_lavage' &&
        this.metrics.appendixDivided &&
        this.metrics.baseLigatures === 3 &&
        this.metrics.arteryControlled &&
        this.metrics.mesoDivided &&
        !this.metrics.activeBleed &&
        this.poolMl <= 8 &&
        this.purulentMl <= 8
      );
    }

    finishCase() {
      if (this.completed) return this.exportRecord();
      if (this.readyToFinish && !this.specimenBagged) {
        this.extractSpecimen();
      }
      const completeOk = this.readyToFinish && this.specimenBagged;
      this.completed = completeOk;
      if (completeOk) {
        this.phase = 'complete';
        this.logEvent('operation_complete', 'Appendix excised in Endobag, cecal stump secure & RLQ lavage clear');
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
        version: '6.3.0',
        procedureType: 'appendectomy',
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
    APPENDECTOMY_CASES,
    APPENDECTOMY_WHO_ITEMS,
    APPENDECTOMY_TOOLS,
    AppendectomyCase,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.OmegaAppendectomy = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
