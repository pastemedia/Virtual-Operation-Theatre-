// Laparoscopic Inguinal Hernia Repair (TAPP) Deterministic Simulation Engine (50 Hz)
// Models right myopectineal orifice anatomy, inferior epigastric vessels, Cooper's ligament,
// vas deferens & spermatic vessels, Triangle of Doom (iliac vessels), Triangle of Pain (nerves),
// peritoneal flap creation, hernia sac reduction, CV-MPO verification, 15x10 cm mesh placement,
// safe superior tack fixation, peritoneal flap closure, and 5 Hz kinematic replay capture.
(function (root) {
  'use strict';

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const dist2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  function pointInTriangle(p, a, b, c) {
    const sign = (p1, p2, p3) => (p1[0] - p3[0]) * (p2[1] - p3[1]) - (p2[0] - p3[0]) * (p1[1] - p3[1]);
    const d1 = sign(p, a, b);
    const d2 = sign(p, b, c);
    const d3 = sign(p, c, a);
    const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
    const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
    return !(hasNeg && hasPos);
  }

  const HERNIA_CASES = {
    indirect_inguinal: {
      id: 'indirect_inguinal',
      label: 'Right Indirect Inguinal Hernia (Nyhus Type II)',
      difficulty: 'Standard',
      patient: {
        id: 'SIM-HN-4410',
        ageSex: '48M',
        bmi: 25.4,
        asa: 'ASA I',
        presentation: '6-month reducible right groin bulge lateral to pubic tubercle; aching on standing/lifting.',
        ultrasound: 'Pelvic CT/US: Indirect right inguinal hernia sac lateral to inferior epigastric vessels; intact floor.',
        labs: { wbc: '6.9 K/µL', hb: '14.5 g/dL', tBili: '0.7 mg/dL', alp: '74 U/L', inr: '1.0' },
        allergies: 'NKDA',
      },
      defectType: 'indirect',
      adhesionFactor: 1.0,
      maxTractionPull: 18.0,
    },
    direct_inguinal: {
      id: 'direct_inguinal',
      label: 'Right Direct Inguinal Hernia (Hesselbach Triangle)',
      difficulty: 'Intermediate',
      patient: {
        id: 'SIM-HN-5521',
        ageSex: '61M',
        bmi: 28.6,
        asa: 'ASA II',
        presentation: 'Progressive medial right groin bulge through Hesselbach triangle; requires wide Cooper overlap.',
        ultrasound: 'Pelvic CT: 3.2 cm direct defect medial to inferior epigastric vessels; bladder edge near Retzius space.',
        labs: { wbc: '7.6 K/µL', hb: '13.9 g/dL', tBili: '0.8 mg/dL', alp: '81 U/L', inr: '1.0' },
        allergies: 'Aspirin (GI upset)',
      },
      defectType: 'direct',
      adhesionFactor: 1.15,
      maxTractionPull: 17.0,
    },
    sliding_inguinal: {
      id: 'sliding_inguinal',
      label: 'Large Scrotal / Sliding Inguinal Hernia (Dense Cord Adhesions)',
      difficulty: 'Advanced',
      patient: {
        id: 'SIM-HN-6632',
        ageSex: '55M',
        bmi: 30.2,
        asa: 'ASA II',
        presentation: 'Large chronic right inguinoscrotal hernia with dense cord adhesions & elevated neuralgia risk.',
        ultrasound: 'Pelvic CT: Wide internal ring (3.8 cm) with adherent peritoneal sac closely overlying iliac vessels & nerves.',
        labs: { wbc: '8.2 K/µL', hb: '14.1 g/dL', tBili: '0.9 mg/dL', alp: '88 U/L', inr: '1.0' },
        allergies: 'NKDA',
      },
      defectType: 'indirect',
      adhesionFactor: 1.35,
      maxTractionPull: 15.0,
    },
  };

  const HERNIA_WHO_ITEMS = [
    { id: 'identity', label: 'Patient identity, consent, and RIGHT inguinal laparoscopic TAPP side verified' },
    { id: 'antibiotic', label: 'Peri-operative Cefazolin 2g IV & Foley bladder decompression verified' },
    { id: 'imaging', label: 'Pre-op pelvic axial CT & direct vs. indirect defect anatomy reviewed' },
    { id: 'critical_steps', label: 'Critical View of MPO, Triangle of Doom (vessels) & Triangle of Pain (nerves) no-tack zones briefed' },
    { id: 'equipment', label: '15×10 cm macroporous polypropylene mesh, absorbable tacker, 30° scope & closure sutures ready' },
  ];

  const HERNIA_TOOLS = [
    { id: 'dissector', name: 'Maryland Dissector', key: '1', hint: 'Bluntly dissect space of Retzius/Bogros & reduce hernia sac off cord' },
    { id: 'hook', name: 'L-Hook Cautery', key: '2', hint: 'Incise peritoneal flap superiorly (keep away from Triangle of Doom/Pain!)' },
    { id: 'clipper', name: 'Mesh Tacker', key: '3', hint: 'Deploy 4 absorbable tacks in SAFE superior zones & Cooper ligament ONLY' },
    { id: 'shears', name: 'Flap Suture Driver', key: '4', hint: 'Close peritoneal flap (3 stitches) after mesh fixation so zero mesh contacts bowel' },
    { id: 'suction', name: 'Suction / Irrigator', key: '5', hint: 'Clear smoke plume and any minor venous ooze in space of Retzius' },
    { id: 'pad', name: 'Tamponade Gauze', key: '6', hint: 'Apply direct pressure to iliac/epigastric bleed if vascular injury occurs' },
  ];

  class HerniaTAPPCase {
    constructor(caseId = 'indirect_inguinal', options = {}) {
      this.procedureType = 'hernia';
      this.procedureTitle = 'Laparoscopic Inguinal Hernia Repair (TAPP)';
      this.config = HERNIA_CASES[caseId] || HERNIA_CASES.indirect_inguinal;
      this.caseId = this.config.id;
      this.engineSource = options.livePulse ? 'PULSE' : 'SYNTHETIC';
      this.tick = 0;
      this.paused = false;
      this.completed = false;

      // Phases: briefing -> peritoneal_flap -> sac_reduction -> mpo_verification -> mesh_fixation -> peritoneal_closure -> complete
      this.phase = 'briefing';

      this.whoChecks = {};
      for (const item of HERNIA_WHO_ITEMS) this.whoChecks[item.id] = false;

      this.retractGoal = [-18, 12];
      this.leftTip = [-14, 8];
      this.rightTip = [20, -4];
      this.leftGrasping = false;
      this.leftLocked = false;
      this.rightTool = 'hook';
      this.rightActive = false;
      this.jawAngle = 0;
      this.toolDepth = 2.0;

      this.scopeTilt = 0;
      this.scopeZoom = 1.0;
      this.lampIntensity = 82;

      // Right Myopectineal Orifice (internal laparoscopic view):
      // Medial (pubic symphysis / Cooper's ligament) is on LEFT (x < 0)
      // Lateral (ASIS / Triangle of Pain) is on RIGHT (x > 0)
      // Iliopubic tract runs horizontally along y = -1
      // Inferior Epigastric Vessels ascend at x ~ -2, y = -1 -> +22
      // Vas Deferens descends medially from internal ring (2, -1) to (-10, -20)
      // Spermatic Vessels descend laterally from internal ring (2, -1) to (14, -20)
      // Triangle of Doom: between Vas Deferens & Spermatic Vessels (inferior to internal ring) -> External Iliac Vessels!
      // Triangle of Pain: lateral to Spermatic Vessels & inferior to Iliopubic Tract -> LFCN & Genitofemoral Nerves!
      this.anatomy = {
        inferiorEpigastric: [
          [-2, -2],
          [-2.5, 8],
          [-3.5, 20],
        ],
        cooperLigament: [
          [-24, -5],
          [-14, -4],
          [-5, -3],
        ],
        vasDeferens: [
          [2, -1],
          [-4, -10],
          [-11, -20],
        ],
        spermaticVessels: [
          [2, -1],
          [8, -10],
          [14, -20],
        ],
        iliacArtery: [
          [-2, -3],
          [-1, -12],
          [1, -21],
        ],
        iliacVein: [
          [-6, -4],
          [-5, -13],
          [-4, -21],
        ],
        triangleOfDoom: [
          [2, -1],
          [-11, -20],
          [14, -20],
        ],
        triangleOfPain: [
          [2, -1],
          [14, -20],
          [32, -2],
        ],
        // Phase 2: 3 peritoneal flap incision/peel zones (superior above internal ring)
        flapSites: [
          { id: 'flap_med', label: 'Medial peritoneal flap (Retzius entry)', pos: [-12, 11], progress: 0, cleared: false },
          { id: 'flap_mid', label: 'Central peritoneal incision above epigastrics', pos: [0, 13], progress: 0, cleared: false },
          { id: 'flap_lat', label: 'Lateral peritoneal flap (Bogros entry)', pos: [14, 11], progress: 0, cleared: false },
        ],
        // Phase 3: 3 hernia sac reduction & cord parietalization zones
        sacSites: [
          { id: 'sac_cooper', label: 'Expose Cooper ligament & Retzius space', pos: [-13, -3.5], progress: 0, cleared: false },
          { id: 'sac_ring', label: 'Reduce hernia sac from internal/direct defect', pos: [this.config.defectType === 'direct' ? -7 : 3, 2], progress: 0, cleared: false },
          { id: 'sac_cord', label: 'Parietalize vas deferens & spermatic vessels', pos: [7, 4], progress: 0, cleared: false },
        ],
        // Phase 5: 4 SAFE mesh fixation tack targets (Cooper's ligament + superior abdominal wall ABOVE iliopubic tract)
        tackTargets: [
          { id: 'tack_cooper', label: 'Cooper ligament (medial)', pos: [-15, -3.2], tacked: false },
          { id: 'tack_sup_med', label: 'Superior medial rectus', pos: [-11, 10.5], tacked: false },
          { id: 'tack_sup_mid', label: 'Superior central wall (medial to epigastrics)', pos: [-5, 12.5], tacked: false },
          { id: 'tack_sup_lat', label: 'Superior lateral wall (above iliopubic tract)', pos: [14, 9.5], tacked: false },
        ],
        // Phase 6: 3 peritoneal flap closure sutures
        closureSites: [
          { id: 'close_1', pos: [-10, 12.5], closed: false },
          { id: 'close_2', pos: [1, 13.5], closed: false },
          { id: 'close_3', pos: [12, 12.0], closed: false },
        ],
      };

      this.mpoConfirmed = false;
      this.meshDeployed = false;
      this.doomViolation = false;
      this.painViolation = false;
      this.bleed = null;
      this.poolMl = 0;
      this.smoke = 0;
      this.lastAlarm = null;
      this.ctReviewed = false;

      this.vitals = {
        hr: 72,
        sys: 122,
        dia: 74,
        map: 90,
        rr: 14,
        spo2: 99.0,
        etco2: 36,
        insufflationMmHg: 12,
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
        flapCleared: 0,
        flapTotal: this.anatomy.flapSites.length,
        sacCleared: 0,
        sacTotal: this.anatomy.sacSites.length,
        mpoConfirmed: false,
        meshDeployed: false,
        tacksPlaced: 0,
        tacksTotal: this.anatomy.tackTargets.length,
        closurePlaced: 0,
        closureTotal: this.anatomy.closureSites.length,
        doomViolation: false,
        painViolation: false,
        eblMl: 0,
        activeBleed: false,
        bleedEpisodes: 0,
        bleedsControlled: 0,
        uncontrolledBleedSeconds: 0,
        offTargetActions: 0,
        wrongToolAttempts: 0,
        toolExchanges: 0,
        instrumentCollisions: 0,
        prematureTackAttempts: 0,
        tractionSlips: 0,
        tractionTears: 0,
        tractionQualityRatio: 1,
      };

      this._recordVital();
      this._recordReplayFrame();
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
        this.logEvent('ct_reviewed', 'Pre-operative pelvic axial CT reviewed');
      }
    }

    toggleWhoCheck(id, value) {
      if (!Object.prototype.hasOwnProperty.call(this.whoChecks, id)) return false;
      this.whoChecks[id] = value === undefined ? !this.whoChecks[id] : !!value;
      return this.whoChecks[id];
    }

    completeWhoTimeOut() {
      const allChecked = HERNIA_WHO_ITEMS.every((item) => this.whoChecks[item.id]);
      if (!allChecked) return false;
      if (!this.metrics.whoTimeOutCompleted) {
        this.metrics.whoTimeOutCompleted = true;
        this.phase = 'peritoneal_flap';
        this.logEvent('who_timeout_complete', 'WHO TAPP Time-Out verified; 12 mmHg pneumoperitoneum established');
      }
      return true;
    }

    selectTool(toolId) {
      if (this.completed || !HERNIA_TOOLS.some((t) => t.id === toolId)) return false;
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
      return true;
    }

    toggleLeftGrasp() {
      if (this.phase === 'briefing' || this.completed) return false;
      this.leftGrasping = !this.leftGrasping;
      this.logEvent(this.leftGrasping ? 'flap_retracted' : 'flap_released',
        this.leftGrasping ? 'Left grasper retracting peritoneal flap' : 'Left grasper released');
      return this.leftGrasping;
    }

    autoRetractOptimal() {
      if (this.phase === 'briefing' || this.completed) return false;
      this.leftTip = this.retractGoal.slice();
      this.leftGrasping = true;
      this.leftLocked = true;
      this.logEvent('flap_retracted', 'Peritoneal flap retracted cleanly to expose myopectineal orifice');
      return true;
    }

    get tractionOptimal() {
      return this.leftGrasping && dist2(this.leftTip, this.retractGoal) <= 9.0;
    }

    get cvsCriteria() {
      const flapDone = this.anatomy.flapSites.every((s) => s.cleared);
      const sacDone = this.anatomy.sacSites.every((s) => s.cleared);
      const safeZonesIntact = flapDone && sacDone && !this.doomViolation && !this.painViolation;
      return {
        calotCleared: flapDone,
        plateCleared: sacDone,
        twoStructuresOnly: safeZonesIntact,
        allMet: flapDone && sacDone && safeZonesIntact,
      };
    }

    confirmCVS() {
      const c = this.cvsCriteria;
      if (!c.allMet) {
        this.metrics.offTargetActions++;
        this.lastAlarm = { level: 'warn', text: 'Critical View of MPO incomplete — finish peritoneal flap and all 3 sac/Cooper zones' };
        return false;
      }
      if (!this.mpoConfirmed) {
        this.mpoConfirmed = true;
        this.metrics.mpoConfirmed = true;
        if (this.phase === 'sac_reduction' || this.phase === 'mpo_verification') {
          this.phase = 'mesh_fixation';
        }
        this.logEvent('mpo_confirmed', 'Critical View of Myopectineal Orifice (CV-MPO) confirmed');
      }
      return true;
    }

    deployMesh() {
      if (!this.mpoConfirmed) {
        this.metrics.prematureTackAttempts++;
        this.lastAlarm = { level: 'high', text: 'SAFETY STOP: Confirm Critical View of MPO before deploying 15×10 cm mesh!' };
        return false;
      }
      if (!this.meshDeployed) {
        this.meshDeployed = true;
        this.metrics.meshDeployed = true;
        this.logEvent('mesh_deployed', '15×10 cm macroporous polypropylene mesh positioned across entire myopectineal orifice');
      }
      return true;
    }

    triggerArterialBleed(reason = 'External iliac vascular injury (Triangle of Doom)') {
      if (this.bleed && !this.bleed.controlled) return;
      this.bleed = {
        source: 'iliac_vessel',
        pos: [0, -10],
        rateMlPerSec: 26.0,
        pressureHoldTicks: 0,
        requiredTicks: 35,
        controlled: false,
      };
      this.metrics.bleedEpisodes++;
      this.metrics.activeBleed = true;
      this.lastAlarm = { level: 'high', text: `CRITICAL VASCULAR BLEED (${reason}) — Apply Tamponade Gauze [6] + Suction [5]!` };
      this.logEvent('bleed_onset', reason, { source: 'iliac_vessel' });
    }

    performDiscreteAction() {
      if (this.paused || this.completed || this.phase === 'briefing') return { ok: false, reason: 'inactive' };
      const p = this.rightTip;

      if (this.rightTool === 'clipper') {
        // Check Triangle of Doom & Triangle of Pain NO-TACK zones!
        if (pointInTriangle(p, ...this.anatomy.triangleOfDoom)) {
          this.doomViolation = true;
          this.metrics.doomViolation = true;
          this.triggerArterialBleed('Tack fired inside Triangle of Doom (External Iliac Vessels!)');
          this.logEvent('doom_violation', 'Tack violated Triangle of Doom — external iliac vessel injury!');
          return { ok: false, reason: 'doom_violation' };
        }
        if (pointInTriangle(p, ...this.anatomy.triangleOfPain)) {
          this.painViolation = true;
          this.metrics.painViolation = true;
          this.lastAlarm = { level: 'high', text: 'CRITICAL SAFETY EVENT: Tack fired inside Triangle of Pain — Lateral Femoral Cutaneous / Genitofemoral Nerve entrapment!' };
          this.logEvent('pain_violation', 'Tack violated Triangle of Pain — nerve injury!');
          return { ok: false, reason: 'pain_violation' };
        }

        if (!this.mpoConfirmed || !this.meshDeployed) {
          this.metrics.prematureTackAttempts++;
          this.lastAlarm = { level: 'high', text: 'SAFETY STOP: Confirm CV-MPO and deploy 15×10 cm mesh BEFORE firing fixation tacks!' };
          this.logEvent('premature_tack_blocked', 'Attempted tacking prior to CV-MPO & mesh deployment');
          return { ok: false, reason: 'mesh_required' };
        }

        for (const t of this.anatomy.tackTargets) {
          if (t.tacked) continue;
          if (dist2(p, t.pos) <= 3.6) {
            t.tacked = true;
            this.metrics.tacksPlaced++;
            this.logEvent('tack_placed', `Absorbable tack seated safely at ${t.label} (${this.metrics.tacksPlaced}/4)`, { tackId: t.id });
            if (this.metrics.tacksPlaced === this.metrics.tacksTotal && this.phase === 'mesh_fixation') {
              this.phase = 'peritoneal_closure';
              this.logEvent('phase_advance', '4/4 safe mesh tacks placed — close peritoneal flap to isolate mesh from bowel');
            }
            return { ok: true, event: 'tack_placed', tackId: t.id };
          }
        }
        this.metrics.offTargetActions++;
        return { ok: false, reason: 'off_target' };
      }

      if (this.rightTool === 'shears') {
        if (this.phase !== 'peritoneal_closure') {
          this.metrics.offTargetActions++;
          this.lastAlarm = { level: 'warn', text: 'Complete mesh fixation (4/4 safe tacks) before closing the peritoneal flap' };
          return { ok: false, reason: 'phase_mismatch' };
        }
        for (const c of this.anatomy.closureSites) {
          if (c.closed) continue;
          if (dist2(p, c.pos) <= 3.6) {
            c.closed = true;
            this.metrics.closurePlaced++;
            this.logEvent('flap_sutured', `Peritoneal flap closure stitch ${this.metrics.closurePlaced}/3 secured`, { site: c.id });
            return { ok: true, event: 'flap_sutured', site: c.id };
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
      this.lastAlarm = { level: 'ok', text: `Hemostasis achieved (${reason})` };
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

      if (this.phase === 'peritoneal_flap' || this.phase === 'sac_reduction') {
        this.tractionTotalTicks++;
        if (this.tractionOptimal) this.tractionGoodTicks++;
        this.metrics.tractionQualityRatio = this.tractionGoodTicks / Math.max(1, this.tractionTotalTicks);
      }

      const p = this.rightTip;
      if (this.rightActive) {
        if (this.rightTool === 'hook' || this.rightTool === 'dissector') {
          if (this.rightTool === 'hook') {
            this.smoke = clamp(this.smoke + 0.0075, 0, 1);
            if (pointInTriangle(p, ...this.anatomy.triangleOfDoom) && !this.doomViolation) {
              this.doomViolation = true;
              this.metrics.doomViolation = true;
              this.triggerArterialBleed('Monopolar cautery inside Triangle of Doom');
            }
          }

          if (this.phase === 'peritoneal_flap') {
            for (const site of this.anatomy.flapSites) {
              if (site.cleared) continue;
              if (dist2(p, site.pos) <= 4.0) {
                site.progress = clamp(site.progress + 0.058 / this.config.adhesionFactor, 0, 1);
                if (site.progress >= 1) {
                  site.cleared = true;
                  this.metrics.flapCleared = this.anatomy.flapSites.filter((s) => s.cleared).length;
                  this.logEvent('flap_zone_cleared', `Opened ${site.label}`, { zone: site.id });
                  if (this.metrics.flapCleared === this.metrics.flapTotal) {
                    this.phase = 'sac_reduction';
                    this.logEvent('phase_advance', 'Peritoneal flap opened — reduce hernia sac & expose Cooper ligament');
                  }
                }
                break;
              }
            }
          } else if (this.phase === 'sac_reduction' || this.phase === 'mpo_verification') {
            for (const site of this.anatomy.sacSites) {
              if (site.cleared) continue;
              if (dist2(p, site.pos) <= 4.0) {
                site.progress = clamp(site.progress + 0.055 / this.config.adhesionFactor, 0, 1);
                if (site.progress >= 1) {
                  site.cleared = true;
                  this.metrics.sacCleared = this.anatomy.sacSites.filter((s) => s.cleared).length;
                  this.logEvent('sac_zone_cleared', `Completed ${site.label}`, { zone: site.id });
                  if (this.cvsCriteria.allMet && this.phase === 'sac_reduction') {
                    this.phase = 'mpo_verification';
                    this.logEvent('mpo_ready', 'All Critical View of MPO criteria met — confirm CV-MPO before mesh deployment');
                  }
                }
                break;
              }
            }
          }
        } else if (this.rightTool === 'pad') {
          if (this.bleed && !this.bleed.controlled && dist2(p, this.bleed.pos) <= 6.0) {
            this.bleed.pressureHoldTicks++;
            if (this.bleed.pressureHoldTicks >= this.bleed.requiredTicks) {
              this._resolveBleed('Direct gauze tamponade');
            }
          }
        } else if (this.rightTool === 'suction') {
          this.smoke = clamp(this.smoke - 0.048, 0, 1);
          if (this.poolMl > 0) this.poolMl = Math.max(0, this.poolMl - 1.6);
        }
      }

      this.smoke = Math.max(0, this.smoke - 0.0015);
      if (this.bleed && !this.bleed.controlled) {
        this.bleedActiveTicks++;
        this.metrics.uncontrolledBleedSeconds = Number((this.bleedActiveTicks / 50).toFixed(2));
        const deltaMl = this.bleed.rateMlPerSec * 0.02;
        this.vitals.eblMl += deltaMl;
        this.metrics.eblMl = Number(this.vitals.eblMl.toFixed(1));
        this.poolMl = Math.min(140, this.poolMl + deltaMl);
      }

      if (this.engineSource !== 'PULSE') {
        const lossFactor = clamp(this.vitals.eblMl / 450, 0, 1.2);
        const bleedSurge = this.bleed && !this.bleed.controlled ? 1 : 0;
        this.vitals.hr += (72 + 34 * lossFactor + 10 * bleedSurge - this.vitals.hr) * 0.04;
        this.vitals.sys += (122 - 32 * lossFactor - 6 * bleedSurge - this.vitals.sys) * 0.04;
        this.vitals.dia += (74 - 16 * lossFactor - 3 * bleedSurge - this.vitals.dia) * 0.04;
        this.vitals.map = Math.round((this.vitals.sys + 2 * this.vitals.dia) / 3);
        this.vitals.rr += (14 + 6 * lossFactor - this.vitals.rr) * 0.04;
        this.vitals.spo2 += (clamp(99.0 - 2.6 * lossFactor, 88, 100) - this.vitals.spo2) * 0.04;
      }

      if (this.tick % 25 === 0) this._recordVital();
      if (this.tick % 10 === 0) this._recordReplayFrame();
    }

    get readyToFinish() {
      return (
        this.phase === 'peritoneal_closure' &&
        this.metrics.meshDeployed &&
        this.metrics.tacksPlaced === this.metrics.tacksTotal &&
        this.metrics.closurePlaced === this.metrics.closureTotal &&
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
        this.logEvent('operation_complete', 'TAPP repair complete: 15×10 cm mesh secured above iliopubic tract & peritoneal flap closed');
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
        procedureType: 'hernia',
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
    HERNIA_CASES,
    HERNIA_WHO_ITEMS,
    HERNIA_TOOLS,
    HerniaTAPPCase,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.OmegaHernia = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
