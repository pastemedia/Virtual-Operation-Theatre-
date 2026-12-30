// Laparoscopic Cholecystectomy Deterministic Simulation Engine (50 Hz)
// Models hepatobiliary anatomy, Calot's triangle dissection, Strasberg Critical View of Safety,
// 2+1 titanium clipping, division, liver bed hemostasis, complications, and hemodynamics.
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

  const CLINICAL_CASES = {
    standard_cholelithiasis: {
      id: 'standard_cholelithiasis',
      label: 'Symptomatic Cholelithiasis',
      difficulty: 'Standard',
      patient: {
        id: 'SIM-CH-1042',
        ageSex: '52F',
        bmi: 26.8,
        asa: 'ASA II',
        presentation: 'Recurrent RUQ postprandial biliary colic × 4 months; negative Murphy sign.',
        ultrasound: 'Multiple mobile gallstones (6–11 mm), normal wall thickness (2.4 mm), CBD 4.5 mm.',
        labs: { wbc: '7.4 K/µL', hb: '13.1 g/dL', tBili: '0.8 mg/dL', alp: '84 U/L', inr: '1.0' },
        allergies: 'NKDA',
      },
      wallThicknessMm: 2.4,
      cbdDangerRadius: 3.8,
      ductOffsetY: 0,
      maxTractionPull: 18.0,
      bedOozeAtSite: 2,
      adhesionFactor: 1.0,
    },
    acute_cholecystitis: {
      id: 'acute_cholecystitis',
      label: 'Acute Calculous Cholecystitis',
      difficulty: 'Intermediate',
      patient: {
        id: 'SIM-CH-2089',
        ageSex: '64M',
        bmi: 31.4,
        asa: 'ASA III',
        presentation: '36 hours constant RUQ pain, fever 38.4°C, positive Murphy sign, mild leukocytosis.',
        ultrasound: 'Impacted neck stone (14 mm), edematous wall (4.8 mm), pericholecystic fluid, CBD 5.2 mm.',
        labs: { wbc: '14.8 K/µL', hb: '13.8 g/dL', tBili: '1.4 mg/dL', alp: '118 U/L', inr: '1.1' },
        allergies: 'Penicillin (rash)',
      },
      wallThicknessMm: 4.8,
      cbdDangerRadius: 4.2,
      ductOffsetY: -0.6,
      maxTractionPull: 15.5,
      bedOozeAtSite: 1,
      adhesionFactor: 1.35,
    },
    short_cystic_duct: {
      id: 'short_cystic_duct',
      label: 'Short Cystic Duct Variant (High CBD Risk)',
      difficulty: 'Advanced',
      patient: {
        id: 'SIM-CH-3175',
        ageSex: '41F',
        bmi: 24.2,
        asa: 'ASA I',
        presentation: 'Intermittent biliary colic with prior mild gallstone pancreatitis (resolved).',
        ultrasound: 'Solitary 12 mm infundibular stone, short low-inserting cystic duct closely paralleling CBD.',
        labs: { wbc: '6.8 K/µL', hb: '12.4 g/dL', tBili: '1.1 mg/dL', alp: '96 U/L', inr: '1.0' },
        allergies: 'NKDA',
      },
      wallThicknessMm: 3.1,
      cbdDangerRadius: 4.6,
      ductOffsetY: -2.2,
      maxTractionPull: 16.5,
      bedOozeAtSite: 3,
      adhesionFactor: 1.2,
    },
  };

  const WHO_CHECKLIST_ITEMS = [
    { id: 'identity', label: 'Patient identity, consent, and RUQ laparoscopic site confirmed' },
    { id: 'antibiotic', label: 'Prophylactic antibiotic (Cefazolin 2g IV / alternate) administered within 60 min' },
    { id: 'imaging', label: 'Pre-operative RUQ ultrasound & hepatobiliary axial CT slices reviewed' },
    { id: 'critical_steps', label: 'Critical View of Safety protocol & anticipated blood loss / conversion plan briefed' },
    { id: 'equipment', label: 'CO₂ insufflator (12 mmHg), 30° laparoscope, titanium clips & suction verified' },
  ];

  const TOOLS = [
    { id: 'dissector', name: 'Maryland Dissector', key: '1', hint: 'Blunt spread & clear peritoneum/fat in Calot triangle' },
    { id: 'hook', name: 'L-Hook Cautery', key: '2', hint: 'Monopolar dissection of cystic plate & liver bed hemostasis' },
    { id: 'clipper', name: 'Clip Applier', key: '3', hint: 'Apply 2 proximal + 1 distal titanium clips (align jaw angle)' },
    { id: 'shears', name: 'Laparoscopic Shears', key: '4', hint: 'Divide clipped cystic artery & duct between distal and proximal clips' },
    { id: 'suction', name: 'Suction / Irrigator', key: '5', hint: 'Clear blood pool, bile, and electrosurgical smoke plume' },
    { id: 'pad', name: 'Gauze / Bipolar', key: '6', hint: 'Apply direct tamponade pressure & bipolar control to arterial bleed' },
  ];

  class CholecystectomyCase {
    constructor(caseId = 'standard_cholelithiasis', options = {}) {
      this.config = CLINICAL_CASES[caseId] || CLINICAL_CASES.standard_cholelithiasis;
      this.caseId = this.config.id;
      this.engineSource = options.livePulse ? 'PULSE' : 'SYNTHETIC';
      this.tick = 0;
      this.paused = false;
      this.completed = false;

      // Phases: briefing -> exposure -> calot_dissection -> cvs_verification -> clip_divide -> bed_hemostasis -> complete
      this.phase = 'briefing';

      // WHO Surgical Safety Checklist
      this.whoChecks = {};
      for (const item of WHO_CHECKLIST_ITEMS) {
        this.whoChecks[item.id] = false;
      }

      // Instruments: left hand (atraumatic grasper on Hartmann's pouch), right hand (active tool)
      this.hartmannRest = [-8, 5];
      this.retractGoal = [-21, -2];
      this.leftTip = [-14, 7];
      this.rightTip = [22, -6];
      this.leftGrasping = false;
      this.leftLocked = false;
      this.rightTool = 'dissector';
      this.rightActive = false;
      this.jawAngle = 0; // degrees [-45, 45]
      this.toolDepth = 2.0; // model mm [0, 8]

      // Camera / Scope
      this.scopeTilt = 0; // degrees [-25, 25]
      this.scopeZoom = 1.0; // [0.85, 1.8]
      this.lampIntensity = 80; // [20, 100]

      const dy = this.config.ductOffsetY;
      // Key anatomical splines (model mm in laparoscopic view)
      this.anatomy = {
        cbd: [
          [13.5, 18],
          [12.5, 6],
          [12.0, -5],
          [13.5, -18],
        ],
        cysticDuct: [
          [-6, 3 + dy],
          [2, -1 + dy],
          [12.0, -4.2 + dy],
        ],
        cysticArtery: [
          [-4, 9 + dy * 0.5],
          [2.5, 5.5 + dy * 0.5],
          [11.8, 3.8 + dy * 0.5],
        ],
        // 6 dissection pockets clearing Calot's triangle + lower third of cystic plate
        dissectionSites: [
          { id: 'ant_lat', label: 'Anterior peritoneum (lateral)', pos: [-3.5, 5.5 + dy * 0.5], layer: 'anterior', progress: 0, cleared: false },
          { id: 'ant_med', label: 'Anterior peritoneum (medial)', pos: [2.5, 3.0 + dy * 0.5], layer: 'anterior', progress: 0, cleared: false },
          { id: 'calot_fat', label: 'Hepatocystic triangle fat', pos: [0.5, 0.5 + dy * 0.7], layer: 'anterior', progress: 0, cleared: false },
          { id: 'post_window_1', label: 'Posterior hepatocystic window', pos: [-1.0, 4.2 + dy * 0.5], layer: 'posterior', progress: 0, cleared: false },
          { id: 'post_window_2', label: 'Posterior duct-artery sulcus', pos: [3.2, 1.2 + dy * 0.7], layer: 'posterior', progress: 0, cleared: false },
          { id: 'cystic_plate', label: 'Lower 1/3 gallbladder off cystic plate', pos: [-7.5, 11.0], layer: 'plate', progress: 0, cleared: false },
        ],
        // 2+1 Clip targets on cystic artery and cystic duct
        clipTargets: {
          cystic_artery: [
            { id: 'ca_prox1', role: 'proximal', pos: [5.4, 4.7 + dy * 0.5], targetAngle: -20, clipped: false },
            { id: 'ca_prox2', role: 'proximal', pos: [3.4, 5.2 + dy * 0.5], targetAngle: -20, clipped: false },
            { id: 'ca_dist1', role: 'distal', pos: [-0.8, 7.2 + dy * 0.5], targetAngle: -20, clipped: false },
          ],
          cystic_duct: [
            { id: 'cd_prox1', role: 'proximal', pos: [5.8, -2.6 + dy], targetAngle: -25, clipped: false },
            { id: 'cd_prox2', role: 'proximal', pos: [3.6, -1.8 + dy], targetAngle: -25, clipped: false },
            { id: 'cd_dist1', role: 'distal', pos: [-1.8, 0.8 + dy], targetAngle: -25, clipped: false },
          ],
        },
        divisionSites: {
          cystic_artery: { pos: [1.3, 6.2 + dy * 0.5], divided: false },
          cystic_duct: { pos: [0.9, -0.5 + dy], divided: false },
        },
        // 5 gallbladder liver-bed dissection attachments
        bedSites: [
          { id: 'bed_1', pos: [-10, 14.5], progress: 0, cleared: false },
          { id: 'bed_2', pos: [-14, 17.5], progress: 0, cleared: false },
          { id: 'bed_3', pos: [-18, 19.5], progress: 0, cleared: false },
          { id: 'bed_4', pos: [-22, 18.0], progress: 0, cleared: false },
          { id: 'bed_5', pos: [-24, 14.5], progress: 0, cleared: false },
        ],
      };

      // Dynamic intra-op state
      this.cvsConfirmed = false;
      this.bleed = null; // { source, pos, rateMlPerSec, pressureHoldTicks, controlled }
      this.poolMl = 0;
      this.smoke = 0; // 0..1
      this.cbdHeat = 0; // 0..1
      this.cbdInjury = false;
      this.bilePool = 0;
      this.bedOozeTriggered = false;
      this.lastAlarm = null;
      this.ctReviewed = false;

      // Hemodynamics & Anesthesia Monitor
      this.vitals = {
        hr: 74,
        sys: 120,
        dia: 74,
        map: 89,
        rr: 14,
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
      this.cbdWarnCooldown = 0;
      this.smokeWarnCooldown = 0;

      // Metrics tracked for OSATS/GOALS evaluation
      this.metrics = {
        whoTimeOutCompleted: false,
        dissectionCleared: 0,
        dissectionTotal: this.anatomy.dissectionSites.length,
        cysticPlateCleared: false,
        twoStructuresVerified: false,
        cvsConfirmed: false,
        arteryClips: 0,
        ductClips: 0,
        arteryDivided: false,
        ductDivided: false,
        bedCleared: 0,
        bedTotal: this.anatomy.bedSites.length,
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
        prematureClipAttempts: 0,
        tractionSlips: 0,
        tractionTears: 0,
        tractionQualityRatio: 1,
        thermalWarnings: 0,
        cbdProximityWarnings: 0,
        cbdInjury: false,
        liverBedTrauma: 0,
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
        this.logEvent('ct_reviewed', 'Pre-operative hepatobiliary axial CT reviewed');
      }
    }

    toggleWhoCheck(id, value) {
      if (!Object.prototype.hasOwnProperty.call(this.whoChecks, id)) return false;
      this.whoChecks[id] = value === undefined ? !this.whoChecks[id] : !!value;
      return this.whoChecks[id];
    }

    completeWhoTimeOut() {
      const allChecked = WHO_CHECKLIST_ITEMS.every((item) => this.whoChecks[item.id]);
      if (!allChecked) return false;
      if (!this.metrics.whoTimeOutCompleted) {
        this.metrics.whoTimeOutCompleted = true;
        this.phase = 'exposure';
        this.logEvent('who_timeout_complete', 'WHO Surgical Safety Time-Out verified; pneumoperitoneum established at 12 mmHg');
      }
      return true;
    }

    selectTool(toolId) {
      if (this.completed || !TOOLS.some((t) => t.id === toolId)) return false;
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

    setToolDepth(mm) {
      this.toolDepth = clamp(Number(mm), 0, 8);
    }

    moveRight(x, y) {
      const next = [clamp(x, -44, 44), clamp(y, -26, 26)];
      if (dist2(next, this.leftTip) < 2.2) {
        this.metrics.instrumentCollisions++;
        this.lastAlarm = { level: 'warn', text: 'Instrument shaft/tip collision — maintain triangulation' };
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
          this.lastAlarm = { level: 'high', text: 'Excessive infundibular traction — serosal tear risk!' };
          this.logEvent('traction_tear', `Pull ${this.pullDistance.toFixed(1)} mm exceeded safe limit`);
        }
      }
      return true;
    }

    toggleLeftGrasp() {
      if (this.phase === 'briefing' || this.completed) return false;
      if (this.leftGrasping) {
        this.leftGrasping = false;
        this.leftLocked = false;
        if (this.phase === 'calot_dissection' || this.phase === 'clip_divide') {
          this.metrics.tractionSlips++;
          this.logEvent('traction_released', 'Hartmann pouch retraction released mid-dissection');
        }
        return false;
      }
      // Allow grasping Hartmann's pouch within generous reach
      const pouchPos = this.hartmannPosition;
      if (dist2(this.leftTip, pouchPos) <= 8.5) {
        this.leftGrasping = true;
        this.leftLocked = false;
        this.logEvent('grasper_attached', 'Atraumatic grasper secured on Hartmann pouch');
        return true;
      }
      this.metrics.offTargetActions++;
      return false;
    }

    /** Convenience helper: snap/guide left grasper onto Hartmann's pouch and into optimal traction */
    autoRetractOptimal() {
      if (this.phase === 'briefing' || this.completed) return false;
      this.leftTip = this.retractGoal.slice();
      this.leftGrasping = true;
      this.leftLocked = true;
      if (this.phase === 'exposure') {
        this.phase = 'calot_dissection';
      }
      this.logEvent('optimal_exposure', 'Hartmann pouch retracted inferolaterally — Calot triangle exposed');
      return true;
    }

    get hartmannPosition() {
      if (!this.leftGrasping) return this.hartmannRest.slice();
      const dx = this.leftTip[0] - this.hartmannRest[0];
      const dy = this.leftTip[1] - this.hartmannRest[1];
      const pull = Math.hypot(dx, dy);
      const scale = pull > 0 ? Math.min(1, 14 / pull) : 1;
      return [this.hartmannRest[0] + dx * 0.72 * scale, this.hartmannRest[1] + dy * 0.72 * scale];
    }

    get pullDistance() {
      if (!this.leftGrasping) return 0;
      return dist2(this.hartmannRest, this.leftTip);
    }

    get tractionOptimal() {
      if (!this.leftGrasping) return false;
      return dist2(this.leftTip, this.retractGoal) <= 6.5 && this.pullDistance <= this.config.maxTractionPull;
    }

    get cvsCriteria() {
      const calotSites = this.anatomy.dissectionSites.filter((s) => s.layer !== 'plate');
      const plateSite = this.anatomy.dissectionSites.find((s) => s.layer === 'plate');
      const calotCleared = calotSites.every((s) => s.cleared);
      const plateCleared = !!(plateSite && plateSite.cleared);
      const twoStructuresOnly = calotCleared && plateCleared && this.tractionOptimal && !this.cbdInjury;
      return {
        calotCleared,
        plateCleared,
        twoStructuresOnly,
        allMet: calotCleared && plateCleared && twoStructuresOnly,
      };
    }

    confirmCVS() {
      const criteria = this.cvsCriteria;
      if (!criteria.allMet) {
        this.metrics.offTargetActions++;
        this.lastAlarm = {
          level: 'warn',
          text: 'Critical View of Safety NOT yet achieved — clear all 6 zones and maintain lateral traction',
        };
        return false;
      }
      if (!this.cvsConfirmed) {
        this.cvsConfirmed = true;
        this.metrics.cvsConfirmed = true;
        this.metrics.twoStructuresVerified = true;
        if (this.phase === 'calot_dissection' || this.phase === 'cvs_verification') {
          this.phase = 'clip_divide';
        }
        this.logEvent('cvs_confirmed', 'Strasberg Critical View of Safety (3/3 criteria) verified');
      }
      return true;
    }

    /** Trigger a controlled intra-operative arterial bleed for crisis rehearsal or accidental vessel injury */
    triggerArterialBleed(reason = 'Cystic artery injury') {
      if (this.bleed && !this.bleed.controlled) return;
      const pos = this.anatomy.divisionSites.cystic_artery.pos.slice();
      this.bleed = {
        source: 'cystic_artery',
        pos,
        rateMlPerSec: 18.0,
        pressureHoldTicks: 0,
        requiredTicks: 35,
        controlled: false,
      };
      this.metrics.bleedEpisodes++;
      this.metrics.activeBleed = true;
      this.lastAlarm = { level: 'high', text: `ACTIVE ARTERIAL HEMORRHAGE (${reason}) — Apply gauze pressure or clip + suction!` };
      this.logEvent('bleed_onset', reason, { source: 'cystic_artery' });
    }

    triggerBedOoze(pos) {
      if (this.bleed && !this.bleed.controlled) return;
      this.bleed = {
        source: 'liver_bed',
        pos: pos.slice(),
        rateMlPerSec: 7.5,
        pressureHoldTicks: 0,
        requiredTicks: 25,
        controlled: false,
      };
      this.metrics.bleedEpisodes++;
      this.metrics.activeBleed = true;
      this.lastAlarm = { level: 'warn', text: 'Liver bed venous ooze — coagulate with L-Hook or apply pressure + suction' };
      this.logEvent('bleed_onset', 'Gallbladder liver bed venous ooze', { source: 'liver_bed' });
    }

    /** Apply a discrete tool action (clip or shear click) at current rightTip */
    performDiscreteAction() {
      if (this.paused || this.completed || this.phase === 'briefing') return { ok: false, reason: 'inactive' };
      const p = this.rightTip;

      // CBD safety check
      const cbdDist = minDistToPolyline(p, this.anatomy.cbd);
      if (cbdDist < this.config.cbdDangerRadius && (this.rightTool === 'clipper' || this.rightTool === 'shears')) {
        this.cbdInjury = true;
        this.metrics.cbdInjury = true;
        this.bilePool = Math.min(1, this.bilePool + 0.55);
        this.lastAlarm = {
          level: 'high',
          text: 'CRITICAL EVENT: Common Bile Duct injury detected! Abort clipping and inspect anatomy.',
        };
        this.logEvent('cbd_injury', `Instrument (${this.rightTool}) violated Common Bile Duct (${cbdDist.toFixed(1)} mm)`);
        return { ok: false, reason: 'cbd_injury' };
      }

      if (this.rightTool === 'clipper') {
        if (!this.cvsConfirmed) {
          this.metrics.prematureClipAttempts++;
          this.lastAlarm = {
            level: 'high',
            text: 'SAFETY STOP: Confirm Critical View of Safety (3/3 criteria) BEFORE applying clips!',
          };
          this.logEvent('premature_clip_blocked', 'Attempted clipping before CVS verification');
          return { ok: false, reason: 'cvs_required' };
        }
        // Check all clip targets
        for (const structure of ['cystic_artery', 'cystic_duct']) {
          const targets = this.anatomy.clipTargets[structure];
          for (const target of targets) {
            if (target.clipped) continue;
            if (dist2(p, target.pos) <= 3.0) {
              if (Math.abs(this.jawAngle - target.targetAngle) > 14) {
                this.metrics.clipAngleErrors++;
                this.lastAlarm = {
                  level: 'warn',
                  text: `Align clip applier jaw toward ${target.targetAngle}° (currently ${this.jawAngle}°)`,
                };
                return { ok: false, reason: 'jaw_angle' };
              }
              target.clipped = true;
              if (structure === 'cystic_artery') this.metrics.arteryClips++;
              else this.metrics.ductClips++;
              // Clipping proximal cystic artery also controls cystic artery bleed!
              if (structure === 'cystic_artery' && target.role === 'proximal' && this.bleed?.source === 'cystic_artery' && !this.bleed.controlled) {
                this._resolveBleed('Proximal cystic artery clip secured hemostasis');
              }
              this.logEvent('clip_applied', `Titanium clip (${target.role}) seated on ${structure.replace('_', ' ')}`, {
                structure,
                clipId: target.id,
                angle: this.jawAngle,
              });
              return { ok: true, event: 'clip_applied', structure, clipId: target.id };
            }
          }
        }
        this.metrics.offTargetActions++;
        return { ok: false, reason: 'off_target' };
      }

      if (this.rightTool === 'shears') {
        if (!this.cvsConfirmed) {
          this.metrics.prematureClipAttempts++;
          this.lastAlarm = { level: 'high', text: 'SAFETY STOP: Never divide structures before Critical View of Safety!' };
          this.logEvent('premature_cut_blocked', 'Attempted division before CVS verification');
          return { ok: false, reason: 'cvs_required' };
        }
        for (const structure of ['cystic_artery', 'cystic_duct']) {
          const div = this.anatomy.divisionSites[structure];
          if (div.divided) continue;
          if (dist2(p, div.pos) <= 3.2) {
            const clips = this.anatomy.clipTargets[structure];
            const allClipped = clips.every((c) => c.clipped);
            if (!allClipped) {
              if (structure === 'cystic_artery') {
                this.triggerArterialBleed('Divided unclipped cystic artery');
              } else {
                this.bilePool = Math.min(1, this.bilePool + 0.4);
                this.lastAlarm = { level: 'high', text: 'BILE LEAK: Cystic duct cut without full 2+1 clip control!' };
                this.logEvent('bile_leak', 'Attempted division of unclipped cystic duct');
              }
              this.metrics.offTargetActions++;
              return { ok: false, reason: 'unclipped_structure' };
            }
            div.divided = true;
            if (structure === 'cystic_artery') this.metrics.arteryDivided = true;
            else this.metrics.ductDivided = true;
            this.logEvent('structure_divided', `Divided ${structure.replace('_', ' ')} cleanly between distal and proximal clips`, {
              structure,
            });
            if (this.metrics.arteryDivided && this.metrics.ductDivided) {
              this.phase = 'bed_hemostasis';
              this.logEvent('phase_advance', 'Entered gallbladder liver-bed dissection & hemostasis');
            }
            return { ok: true, event: 'structure_divided', structure };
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
      this.lastAlarm = { level: 'ok', text: `Hemostasis achieved (${reason}) — suction residual blood pool` };
      this.logEvent('bleed_controlled', reason, { source: this.bleed.source });
    }

    /** Override synthetic vitals with real Pulse 4.4.1 observation when connected to desktop live host */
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

    /** Advance simulation by 1 tick (20 ms / 50 Hz) */
    step() {
      if (this.paused || this.completed || this.phase === 'briefing') return;
      this.tick++;
      if (this.overPullCooldown > 0) this.overPullCooldown--;
      if (this.cbdWarnCooldown > 0) this.cbdWarnCooldown--;
      if (this.smokeWarnCooldown > 0) this.smokeWarnCooldown--;

      // Track exposure -> calot_dissection transition
      if (this.phase === 'exposure' && this.tractionOptimal) {
        this.leftLocked = true;
        this.phase = 'calot_dissection';
        this.logEvent('exposure_achieved', 'Hartmann pouch retracted — Calot triangle opened');
      }

      if (this.phase === 'calot_dissection' || this.phase === 'clip_divide') {
        this.tractionTotalTicks++;
        if (this.tractionOptimal) this.tractionGoodTicks++;
        this.metrics.tractionQualityRatio = this.tractionGoodTicks / Math.max(1, this.tractionTotalTicks);
      }

      const p = this.rightTip;
      const cbdDist = minDistToPolyline(p, this.anatomy.cbd);

      // Handle continuous active tool interactions
      if (this.rightActive) {
        if (this.rightTool === 'dissector' || this.rightTool === 'hook') {
          if (this.rightTool === 'hook') {
            this.smoke = clamp(this.smoke + 0.0085, 0, 1);
            if (this.smoke > 0.65 && this.smokeWarnCooldown === 0) {
              this.metrics.smokeHazeWarnings++;
              this.smokeWarnCooldown = 120;
              this.lastAlarm = { level: 'warn', text: 'Electrosurgical smoke plume obscuring field — use Suction/Irrigator' };
            }
            // Thermal danger near CBD!
            if (cbdDist < this.config.cbdDangerRadius + 1.5) {
              this.cbdHeat = clamp(this.cbdHeat + 0.032, 0, 1);
              if (this.cbdWarnCooldown === 0) {
                this.metrics.thermalWarnings++;
                this.metrics.cbdProximityWarnings++;
                this.cbdWarnCooldown = 50;
                this.lastAlarm = {
                  level: 'high',
                  text: `THERMAL WARNING: L-Hook ${cbdDist.toFixed(1)} mm from Common Bile Duct!`,
                };
              }
              if (this.cbdHeat >= 0.98 && !this.cbdInjury) {
                this.cbdInjury = true;
                this.metrics.cbdInjury = true;
                this.bilePool = Math.min(1, this.bilePool + 0.45);
                this.logEvent('cbd_injury', 'Thermal injury to Common Bile Duct from monopolar L-Hook');
              }
            }
            // Accidental cautery on unclipped cystic artery
            const caDist = minDistToPolyline(p, this.anatomy.cysticArtery);
            if (caDist < 1.6 && !this.metrics.arteryDivided && this.metrics.arteryClips < 2 && this.tick % 35 === 0) {
              this.triggerArterialBleed('Monopolar thermal injury to cystic artery');
            }
          }

          // Calot's triangle dissection
          if (this.phase === 'calot_dissection' || this.phase === 'cvs_verification') {
            for (const site of this.anatomy.dissectionSites) {
              if (site.cleared) continue;
              if (dist2(p, site.pos) <= 3.8) {
                // Plate prefers hook or dissector; both work, traction helps speed
                const rate = (this.tractionOptimal ? 0.055 : 0.028) / this.config.adhesionFactor;
                site.progress = clamp(site.progress + rate, 0, 1);
                if (site.progress >= 1) {
                  site.cleared = true;
                  this.metrics.dissectionCleared = this.anatomy.dissectionSites.filter((s) => s.cleared).length;
                  if (site.layer === 'plate') this.metrics.cysticPlateCleared = true;
                  this.logEvent('dissection_zone_cleared', `Cleared ${site.label}`, { zone: site.id });
                  if (this.cvsCriteria.allMet && this.phase === 'calot_dissection') {
                    this.phase = 'cvs_verification';
                    this.logEvent('cvs_ready', 'All 3 Strasberg CVS criteria met — ready for surgeon confirmation');
                  }
                }
                break;
              }
            }
          }

          // Gallbladder liver bed dissection (phase === 'bed_hemostasis')
          if (this.phase === 'bed_hemostasis') {
            if (this.bleed && !this.bleed.controlled && this.bleed.source === 'liver_bed' && this.rightTool === 'hook') {
              if (dist2(p, this.bleed.pos) <= 4.2) {
                this.bleed.pressureHoldTicks++;
                if (this.bleed.pressureHoldTicks >= this.bleed.requiredTicks) {
                  this._resolveBleed('L-Hook monopolar coagulation');
                }
              }
            }
            for (let idx = 0; idx < this.anatomy.bedSites.length; idx++) {
              const site = this.anatomy.bedSites[idx];
              if (site.cleared) continue;
              if (dist2(p, site.pos) <= 4.0) {
                const rate = this.rightTool === 'hook' ? 0.06 : 0.03;
                site.progress = clamp(site.progress + rate, 0, 1);
                if (site.progress >= 1) {
                  site.cleared = true;
                  this.metrics.bedCleared = this.anatomy.bedSites.filter((s) => s.cleared).length;
                  this.logEvent('bed_zone_cleared', `Separated gallbladder bed attachment ${idx + 1}/5`, { site: site.id });
                  if (idx === this.config.bedOozeAtSite && !this.bedOozeTriggered) {
                    this.bedOozeTriggered = true;
                    this.triggerBedOoze(site.pos);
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
              this._resolveBleed('Direct gauze tamponade / bipolar hemostasis');
            }
          }
        } else if (this.rightTool === 'suction') {
          this.smoke = clamp(this.smoke - 0.045, 0, 1);
          if (this.poolMl > 0) {
            this.poolMl = Math.max(0, this.poolMl - 1.4);
          }
          if (this.bilePool > 0) {
            this.bilePool = Math.max(0, this.bilePool - 0.03);
          }
        }
      }

      // Passive cooling and smoke dissipation
      this.cbdHeat = Math.max(0, this.cbdHeat - 0.012);
      this.smoke = Math.max(0, this.smoke - 0.0015);

      // Bleeding physics
      if (this.bleed && !this.bleed.controlled) {
        this.bleedActiveTicks++;
        this.metrics.uncontrolledBleedSeconds = Number((this.bleedActiveTicks / 50).toFixed(2));
        const deltaMl = this.bleed.rateMlPerSec * 0.02;
        this.vitals.eblMl += deltaMl;
        this.metrics.eblMl = Number(this.vitals.eblMl.toFixed(1));
        this.poolMl = Math.min(140, this.poolMl + deltaMl * 1.1);
      }

      // Update synthetic hemodynamics when not driven by live Pulse 4.4.1
      if (this.engineSource !== 'PULSE') {
        const lossFactor = clamp(this.vitals.eblMl / 450, 0, 1.2);
        const bleedSurge = this.bleed && !this.bleed.controlled ? 1 : 0;
        const targetHr = 74 + 34 * lossFactor + 10 * bleedSurge;
        const targetSys = 120 - 32 * lossFactor - 6 * bleedSurge;
        const targetDia = 74 - 16 * lossFactor - 3 * bleedSurge;
        const targetRr = 14 + 6 * lossFactor + 2 * bleedSurge;
        const targetSpo2 = clamp(99.0 - 2.8 * lossFactor - 0.5 * bleedSurge, 88, 100);
        const alpha = 0.04;
        this.vitals.hr += (targetHr - this.vitals.hr) * alpha;
        this.vitals.sys += (targetSys - this.vitals.sys) * alpha;
        this.vitals.dia += (targetDia - this.vitals.dia) * alpha;
        this.vitals.map = Math.round((this.vitals.sys + 2 * this.vitals.dia) / 3);
        this.vitals.rr += (targetRr - this.vitals.rr) * alpha;
        this.vitals.spo2 += (targetSpo2 - this.vitals.spo2) * alpha;
      }

      // Sample vitals at 2 Hz
      if (this.tick % 25 === 0) {
        this._recordVital();
      }
      if (this.tick % 10 === 0) {
        this._recordReplayFrame();
      }
    }

    get readyToFinish() {
      return (
        this.phase === 'bed_hemostasis' &&
        this.metrics.bedCleared === this.metrics.bedTotal &&
        this.metrics.arteryDivided &&
        this.metrics.ductDivided &&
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
        this.logEvent('operation_complete', 'Gallbladder excised, subhepatic hemostasis & clip security confirmed');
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
        procedureType: 'cholecystectomy',
        procedureTitle: 'Laparoscopic Cholecystectomy',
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
    CLINICAL_CASES,
    WHO_CHECKLIST_ITEMS,
    TOOLS,
    CholecystectomyCase,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.OmegaCholecystectomy = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
