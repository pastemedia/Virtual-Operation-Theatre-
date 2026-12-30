// Vascular Trauma & Arterial Repair Deterministic Simulation Engine (50 Hz)
// Models penetrating/blunt arterial hemorrhage, proximal & distal bulldog clamping,
// ischemia clamp timer, adventitial debridement, 6-bite continuous Prolene suturing,
// sequential distal-then-proximal unclamping, nerve/vein protection, and Doppler patency check.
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

  const VASCULAR_CASES = {
    femoral_laceration: {
      id: 'femoral_laceration',
      label: 'Superficial Femoral Artery Laceration (Zone II)',
      difficulty: 'Standard',
      patient: {
        id: 'SIM-VA-7104',
        ageSex: '31M',
        bmi: 24.8,
        asa: 'ASA IIIE',
        presentation: 'Penetrating right medial thigh injury; pulsatile bright red hemorrhage, diminished pedal pulse (ABI 0.45).',
        ultrasound: 'CTA: 12 mm longitudinal SFA laceration with active contrast extravasation; intact femoral vein & saphenous nerve.',
        labs: { wbc: '11.2 K/µL', hb: '10.6 g/dL', tBili: '0.6 mg/dL', alp: '70 U/L', inr: '1.1' },
        allergies: 'NKDA',
      },
      nerveDangerRadius: 3.8,
      baseBleedRate: 24.0,
      maxIschemiaS: 180,
      initialHr: 112,
      initialSys: 98,
      initialDia: 60,
      initialEbl: 180,
      sutureOoze: true,
    },
    iliac_avulsion: {
      id: 'iliac_avulsion',
      label: 'External Iliac Artery Trauma (Class III Shock)',
      difficulty: 'Intermediate',
      patient: {
        id: 'SIM-VA-8215',
        ageSex: '44F',
        bmi: 26.4,
        asa: 'ASA IVE',
        presentation: 'High-velocity pelvic trauma; expanding retroperitoneal hematoma, hypotensive (Class III shock), MTP active.',
        ultrasound: 'CTA: External iliac arterial defect with brisk extravasation closely adjacent to external iliac vein & femoral nerve.',
        labs: { wbc: '13.9 K/µL', hb: '8.9 g/dL', tBili: '0.8 mg/dL', alp: '78 U/L', inr: '1.3' },
        allergies: 'Iodine (mild)',
      },
      nerveDangerRadius: 4.4,
      baseBleedRate: 34.0,
      maxIschemiaS: 150,
      initialHr: 124,
      initialSys: 88,
      initialDia: 54,
      initialEbl: 320,
      sutureOoze: true,
    },
    carotid_patch: {
      id: 'carotid_patch',
      label: 'Common Carotid Artery Injury (CN X & Brain Ischemia)',
      difficulty: 'Advanced',
      patient: {
        id: 'SIM-VA-9320',
        ageSex: '62M',
        bmi: 27.9,
        asa: 'ASA IVE',
        presentation: 'Zone II penetrating neck trauma; pulsatile hematoma, intact neuro exam; urgent carotid repair with strict clamp time.',
        ultrasound: 'CTA: 10 mm anterior common carotid defect immediately adjacent to internal jugular vein and vagus nerve (CN X).',
        labs: { wbc: '10.4 K/µL', hb: '10.2 g/dL', tBili: '0.7 mg/dL', alp: '84 U/L', inr: '1.2' },
        allergies: 'NKDA',
      },
      nerveDangerRadius: 4.7,
      baseBleedRate: 30.0,
      maxIschemiaS: 90,
      initialHr: 118,
      initialSys: 94,
      initialDia: 58,
      initialEbl: 240,
      sutureOoze: true,
    },
  };

  const VASCULAR_WHO_ITEMS = [
    { id: 'identity', label: 'Trauma patient ID, cross-matched blood products (MTP) & IV access confirmed' },
    { id: 'antibiotic', label: 'IV Cefazolin 2g & systemic Heparin (50–100 U/kg) readiness verified with anesthesia' },
    { id: 'imaging', label: 'Pre-op CT Angiography (CTA) extravasation site & companion vein/nerve anatomy reviewed' },
    { id: 'critical_steps', label: 'Proximal/distal vascular control, ischemia time limit & distal-first de-airing plan briefed' },
    { id: 'equipment', label: 'DeBakey bulldog clamps, 5-0 Prolene needle driver, vascular suction & handheld Doppler ready' },
  ];

  const VASCULAR_TOOLS = [
    { id: 'dissector', name: 'Fine Dissector', key: '1', hint: 'Debride thrombus/adventitia & expose clean arterial intimal edges' },
    { id: 'hook', name: '5-0 Prolene Driver', key: '2', hint: 'Place 6 precision continuous arterial suture bites (align needle angle ~0°)' },
    { id: 'clipper', name: 'Vascular Clamps', key: '3', hint: 'Apply/release proximal & distal bulldog clamps (align perpendicular ~0°)' },
    { id: 'shears', name: 'Doppler / Potts', key: '4', hint: 'Check distal triphasic arterial Doppler flow after unclamping' },
    { id: 'suction', name: 'Cell-Saver Suction', key: '5', hint: 'Evacuate arterial hematoma pool & maintain clear intimal view' },
    { id: 'pad', name: 'Tamponade Gauze', key: '6', hint: 'Apply direct digital/gauze tamponade to active arterial bleed or suture ooze' },
  ];

  class VascularCase {
    constructor(caseId = 'femoral_laceration', options = {}) {
      this.procedureType = 'vascular';
      this.procedureTitle = 'Vascular Trauma & Arterial Repair';
      this.config = VASCULAR_CASES[caseId] || VASCULAR_CASES.femoral_laceration;
      this.caseId = this.config.id;
      this.engineSource = options.livePulse ? 'PULSE' : 'SYNTHETIC';
      this.tick = 0;
      this.paused = false;
      this.completed = false;

      // Phases: briefing -> control -> debride_prepare -> anastomosis -> unclamp_flow -> doppler_check -> complete
      this.phase = 'briefing';

      this.whoChecks = {};
      for (const item of VASCULAR_WHO_ITEMS) this.whoChecks[item.id] = false;

      // Left hand: atraumatic vascular forceps stabilizing arterial wall; right hand: working tool
      this.stabilizeRest = [-10, 6];
      this.retractGoal = [-14, 9];
      this.leftTip = [-16, 10];
      this.rightTip = [22, -6];
      this.leftGrasping = false;
      this.leftLocked = false;
      this.rightTool = 'clipper';
      this.rightActive = false;
      this.jawAngle = 0;
      this.toolDepth = 2.0;

      this.scopeTilt = 0;
      this.scopeZoom = 1.0;
      this.lampIntensity = 85;

      // Vascular bundle runs horizontally left (proximal) -> right (distal):
      // Main Artery at y = 2; Companion Vein at y = -9.5; Nerve bundle at y = -14.5
      this.anatomy = {
        artery: [
          [-34, 2],
          [-16, 2],
          [0, 2],
          [16, 2],
          [34, 2],
        ],
        vein: [
          [-34, -9.5],
          [-14, -9.5],
          [0, -9.5],
          [14, -9.5],
          [34, -9.5],
        ],
        nerve: [
          [-34, -14.5],
          [-12, -14.5],
          [0, -14.5],
          [12, -14.5],
          [34, -14.5],
        ],
        clamps: {
          proximal: { id: 'prox_clamp', label: 'Proximal Clamp', pos: [-16, 2], targetAngle: 0, applied: false, released: false },
          distal: { id: 'dist_clamp', label: 'Distal Clamp', pos: [16, 2], targetAngle: 0, applied: false, released: false },
        },
        // 3 thrombus / adventitial prep sites along the arteriotomy
        debrideSites: [
          { id: 'deb_prox', label: 'Proximal intimal edge & clot', pos: [-6.5, 2.0], progress: 0, cleared: false },
          { id: 'deb_mid', label: 'Central arteriotomy thrombus', pos: [0.0, 2.0], progress: 0, cleared: false },
          { id: 'deb_dist', label: 'Distal intimal edge & heparin flush', pos: [6.5, 2.0], progress: 0, cleared: false },
        ],
        // 6 continuous 5-0 Prolene suture bites across the arteriotomy
        sutureSites: [
          { id: 'sut_1', index: 1, pos: [-7.5, 2.0], targetAngle: 0, placed: false },
          { id: 'sut_2', index: 2, pos: [-4.5, 2.0], targetAngle: 0, placed: false },
          { id: 'sut_3', index: 3, pos: [-1.5, 2.0], targetAngle: 0, placed: false },
          { id: 'sut_4', index: 4, pos: [1.5, 2.0], targetAngle: 0, placed: false },
          { id: 'sut_5', index: 5, pos: [4.5, 2.0], targetAngle: 0, placed: false },
          { id: 'sut_6', index: 6, pos: [7.5, 2.0], targetAngle: 0, placed: false },
        ],
        dopplerSite: { pos: [23, 2.0], verified: false },
      };

      this.edgesConfirmed = false;
      this.unclampOrderCorrect = true;
      this.distalUnclampedFirst = false;
      this.dopplerVerified = false;
      this.clampTicks = 0;
      this.tamponadeActive = false;

      // Active arterial laceration hemorrhage starts immediately once WHO Time-Out finishes!
      this.bleed = {
        source: 'primary_artery',
        pos: [0, 2],
        rateMlPerSec: this.config.baseBleedRate,
        pressureHoldTicks: 0,
        requiredTicks: 25,
        controlled: false,
      };
      this.poolMl = 35;
      this.smoke = 0;
      this.nerveInjury = false;
      this.veinInjury = false;
      this.sutureBlowout = false;
      this.lastAlarm = null;
      this.ctReviewed = false;

      this.vitals = {
        hr: this.config.initialHr,
        sys: this.config.initialSys,
        dia: this.config.initialDia,
        map: Math.round((this.config.initialSys + 2 * this.config.initialDia) / 3),
        rr: 20,
        spo2: 97.5,
        etco2: 33,
        insufflationMmHg: 0, // Open vascular trauma exposure (ambient)
        eblMl: this.config.initialEbl,
      };
      this.vitalHistory = [];
      this.replayFrames = [];
      this.events = [];
      this.bleedActiveTicks = 0;
      this.tractionGoodTicks = 0;
      this.tractionTotalTicks = 0;

      this.metrics = {
        whoTimeOutCompleted: false,
        proximalClamped: false,
        distalClamped: false,
        debrideCleared: 0,
        debrideTotal: this.anatomy.debrideSites.length,
        edgesConfirmed: false,
        suturesPlaced: 0,
        suturesTotal: this.anatomy.sutureSites.length,
        proximalReleased: false,
        distalReleased: false,
        distalUnclampedFirst: false,
        dopplerVerified: false,
        clampTimeS: 0,
        maxIschemiaS: this.config.maxIschemiaS,
        eblMl: this.config.initialEbl,
        initialEblMl: this.config.initialEbl,
        activeBleed: true,
        bleedEpisodes: 1,
        bleedsControlled: 0,
        uncontrolledBleedSeconds: 0,
        offTargetActions: 0,
        wrongToolAttempts: 0,
        toolExchanges: 0,
        instrumentCollisions: 0,
        clipAngleErrors: 0,
        prematureSutureAttempts: 0,
        sutureBlowout: false,
        nerveVeinInjury: false,
        tractionSlips: 0,
        tractionTears: 0,
        tractionQualityRatio: 1,
      };

      this._recordVital();
    }

    get elapsedSeconds() {
      return this.tick / 50;
    }

    get clampTimeSeconds() {
      return Number((this.clampTicks / 50).toFixed(1));
    }

    get vesselsClamped() {
      return this.anatomy.clamps.proximal.applied && this.anatomy.clamps.distal.applied &&
        !this.anatomy.clamps.proximal.released && !this.anatomy.clamps.distal.released;
    }

    get flowRestored() {
      return this.anatomy.clamps.proximal.released && this.anatomy.clamps.distal.released && !this.sutureBlowout;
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
        this.logEvent('ct_reviewed', 'Pre-operative CT Angiography (CTA) reviewed');
      }
    }

    toggleWhoCheck(id, value) {
      if (!Object.prototype.hasOwnProperty.call(this.whoChecks, id)) return false;
      this.whoChecks[id] = value === undefined ? !this.whoChecks[id] : !!value;
      return this.whoChecks[id];
    }

    completeWhoTimeOut() {
      const allChecked = VASCULAR_WHO_ITEMS.every((item) => this.whoChecks[item.id]);
      if (!allChecked) return false;
      if (!this.metrics.whoTimeOutCompleted) {
        this.metrics.whoTimeOutCompleted = true;
        this.phase = 'control';
        this.logEvent('who_timeout_complete', 'Trauma Time-Out verified; active arterial hemorrhage — obtain proximal & distal clamp control');
        this.lastAlarm = { level: 'high', text: 'ACTIVE ARTERIAL HEMORRHAGE — Apply Proximal & Distal Vascular Clamps [3] immediately!' };
      }
      return true;
    }

    selectTool(toolId) {
      if (this.completed || !VASCULAR_TOOLS.some((t) => t.id === toolId)) return false;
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
      this.logEvent(this.leftGrasping ? 'forceps_stabilized' : 'forceps_released',
        this.leftGrasping ? 'Vascular forceps stabilizing arterial adventitia' : 'Left vascular forceps released');
      return this.leftGrasping;
    }

    autoRetractOptimal() {
      if (this.phase === 'briefing' || this.completed) return false;
      this.leftTip = this.retractGoal.slice();
      this.leftGrasping = true;
      this.leftLocked = true;
      this.logEvent('vessel_stabilized', 'Atraumatic vascular forceps positioned to stabilize arterial wall');
      return true;
    }

    get tractionOptimal() {
      return this.leftGrasping && dist2(this.leftTip, this.retractGoal) <= 9.0;
    }

    get cvsCriteria() {
      const clamped = this.metrics.proximalClamped && this.metrics.distalClamped;
      const debrided = this.anatomy.debrideSites.every((s) => s.cleared);
      const clearField = this.poolMl <= 12 && !this.nerveInjury && !this.veinInjury;
      return {
        calotCleared: clamped,
        plateCleared: debrided,
        twoStructuresOnly: clearField,
        allMet: clamped && debrided && clearField,
      };
    }

    confirmCVS() {
      const c = this.cvsCriteria;
      if (!c.allMet) {
        this.metrics.offTargetActions++;
        this.lastAlarm = { level: 'warn', text: 'Vessel prep incomplete — secure both clamps, debride all 3 intimal zones, and suction hematoma' };
        return false;
      }
      if (!this.edgesConfirmed) {
        this.edgesConfirmed = true;
        this.metrics.edgesConfirmed = true;
        if (this.phase === 'debride_prepare') this.phase = 'anastomosis';
        this.logEvent('intimal_edges_confirmed', 'Clean arterial intimal edges & proximal/distal clamp control verified');
      }
      return true;
    }

    triggerArterialBleed(reason = 'Suture-line arterial leak') {
      if (this.bleed && !this.bleed.controlled) return;
      this.bleed = {
        source: 'suture_line',
        pos: [2, 2],
        rateMlPerSec: 12.0,
        pressureHoldTicks: 0,
        requiredTicks: 28,
        controlled: false,
      };
      this.metrics.bleedEpisodes++;
      this.metrics.activeBleed = true;
      this.lastAlarm = { level: 'high', text: `ACTIVE SUTURE-LINE BLEED (${reason}) — Apply Tamponade Gauze [6] + Cell-Saver Suction [5]!` };
      this.logEvent('bleed_onset', reason, { source: 'suture_line' });
    }

    performDiscreteAction() {
      if (this.paused || this.completed || this.phase === 'briefing') return { ok: false, reason: 'inactive' };
      const p = this.rightTip;

      // Companion Vein / Nerve corridor safety check
      const veinDist = minDistToPolyline(p, this.anatomy.vein);
      const nerveDist = minDistToPolyline(p, this.anatomy.nerve);
      if (
        (veinDist < this.config.nerveDangerRadius || nerveDist < this.config.nerveDangerRadius) &&
        (this.rightTool === 'clipper' || this.rightTool === 'hook')
      ) {
        this.nerveInjury = nerveDist < veinDist;
        this.veinInjury = veinDist <= nerveDist;
        this.metrics.nerveVeinInjury = true;
        this.lastAlarm = {
          level: 'high',
          text: `CRITICAL EVENT: ${this.nerveInjury ? 'Adjacent Nerve' : 'Companion Vein'} injured by ${this.rightTool}! Keep instruments strictly on arterial plane.`,
        };
        this.logEvent('nerve_vein_injury', `Iatrogenic injury to ${this.nerveInjury ? 'adjacent nerve' : 'companion vein'}`);
        return { ok: false, reason: 'nerve_vein_injury' };
      }

      // 1. Vascular Clamps [3]: Apply proximal & distal clamps OR release sequentially after suturing
      if (this.rightTool === 'clipper') {
        for (const side of ['proximal', 'distal']) {
          const c = this.anatomy.clamps[side];
          if (dist2(p, c.pos) <= 4.2) {
            if (!c.applied) {
              if (Math.abs(this.jawAngle - c.targetAngle) > 18) {
                this.metrics.clipAngleErrors++;
                this.lastAlarm = { level: 'warn', text: `Align vascular clamp perpendicular (0°, currently ${this.jawAngle}°)` };
                return { ok: false, reason: 'jaw_angle' };
              }
              c.applied = true;
              if (side === 'proximal') this.metrics.proximalClamped = true;
              else this.metrics.distalClamped = true;
              this.logEvent('clamp_applied', `${c.label} applied cleanly across artery`, { side });

              if (this.anatomy.clamps.proximal.applied && this.anatomy.clamps.distal.applied) {
                if (this.bleed && !this.bleed.controlled && this.bleed.source === 'primary_artery') {
                  this._resolveBleed('Proximal & distal vascular clamps');
                }
                if (this.phase === 'control') {
                  this.phase = 'debride_prepare';
                  this.logEvent('phase_advance', 'Vascular hemorrhage arrested — suction hematoma and prepare intimal edges');
                }
              }
              return { ok: true, event: 'clamp_applied', side };
            } else if (!c.released) {
              // Attempting to unclamp!
              if (this.metrics.suturesPlaced < this.metrics.suturesTotal) {
                this.sutureBlowout = true;
                this.metrics.sutureBlowout = true;
                this.bleed = {
                  source: 'primary_artery',
                  pos: [0, 2],
                  rateMlPerSec: this.config.baseBleedRate * 1.2,
                  pressureHoldTicks: 0,
                  requiredTicks: 30,
                  controlled: false,
                };
                this.metrics.activeBleed = true;
                this.metrics.bleedEpisodes++;
                this.lastAlarm = { level: 'high', text: 'BLOWOUT: Unclamped before all 6 Prolene sutures were completed!' };
                this.logEvent('suture_blowout', `Premature release of ${c.label} with incomplete repair`);
                return { ok: false, reason: 'incomplete_suture' };
              }
              // Check sequential distal-first de-airing order
              if (side === 'distal' && !this.anatomy.clamps.proximal.released) {
                this.distalUnclampedFirst = true;
                this.metrics.distalUnclampedFirst = true;
              } else if (side === 'proximal' && !this.anatomy.clamps.distal.released) {
                this.unclampOrderCorrect = false;
                this.lastAlarm = { level: 'warn', text: 'Release DISTAL clamp first to back-bleed & de-air before proximal clamp!' };
              }
              c.released = true;
              if (side === 'proximal') this.metrics.proximalReleased = true;
              else this.metrics.distalReleased = true;
              this.logEvent('clamp_released', `${c.label} released`, { side });

              if (this.anatomy.clamps.proximal.released && this.anatomy.clamps.distal.released) {
                this.phase = 'doppler_check';
                this.logEvent('flow_restored', `Antegrade arterial flow restored after ${this.clampTimeSeconds} s clamp time`);
                if (this.config.sutureOoze) {
                  this.bleed = {
                    source: 'suture_ooze',
                    pos: [1.5, 2.0],
                    rateMlPerSec: 5.5,
                    pressureHoldTicks: 0,
                    requiredTicks: 22,
                    controlled: false,
                  };
                  this.metrics.bleedEpisodes++;
                  this.metrics.activeBleed = true;
                  this.lastAlarm = { level: 'warn', text: 'Minor needle-hole suture ooze — hold Tamponade Gauze [6] briefly, then verify Doppler [4]' };
                  this.logEvent('bleed_onset', 'Needle-hole suture line ooze', { source: 'suture_ooze' });
                }
              }
              return { ok: true, event: 'clamp_released', side };
            }
          }
        }
        this.metrics.offTargetActions++;
        return { ok: false, reason: 'off_target' };
      }

      // 2. 5-0 Prolene Needle Driver [2]: Place 6 sequential suture bites
      if (this.rightTool === 'hook') {
        if (!this.edgesConfirmed) {
          this.metrics.prematureSutureAttempts++;
          this.lastAlarm = { level: 'high', text: 'SAFETY STOP: Confirm intimal edge prep & clamp control BEFORE suturing!' };
          this.logEvent('premature_suture_blocked', 'Attempted suturing before vessel preparation confirmed');
          return { ok: false, reason: 'prep_required' };
        }
        for (const site of this.anatomy.sutureSites) {
          if (site.placed) continue;
          if (dist2(p, site.pos) <= 2.6) {
            if (Math.abs(this.jawAngle - site.targetAngle) > 18) {
              this.metrics.clipAngleErrors++;
              this.lastAlarm = { level: 'warn', text: `Align needle driver near 0° perpendicular to arteriotomy (now ${this.jawAngle}°)` };
              return { ok: false, reason: 'jaw_angle' };
            }
            site.placed = true;
            this.metrics.suturesPlaced++;
            this.logEvent('suture_placed', `Placed 5-0 Prolene arterial bite ${this.metrics.suturesPlaced}/6`, { bite: site.index });
            if (this.metrics.suturesPlaced === this.metrics.suturesTotal && this.phase === 'anastomosis') {
              this.phase = 'unclamp_flow';
              this.logEvent('phase_advance', '6/6 Prolene sutures tied — release DISTAL clamp first to de-air, then PROXIMAL clamp');
            }
            return { ok: true, event: 'suture_placed', bite: site.index };
          }
        }
        this.metrics.offTargetActions++;
        return { ok: false, reason: 'off_target' };
      }

      // 3. Handheld Doppler [4]: Verify triphasic distal arterial flow after unclamping
      if (this.rightTool === 'shears') {
        if (!this.flowRestored) {
          this.lastAlarm = { level: 'warn', text: 'No distal Doppler signal — release both distal & proximal clamps first!' };
          return { ok: false, reason: 'clamped' };
        }
        if (dist2(p, this.anatomy.dopplerSite.pos) <= 5.5) {
          this.anatomy.dopplerSite.verified = true;
          this.dopplerVerified = true;
          this.metrics.dopplerVerified = true;
          this.lastAlarm = { level: 'ok', text: 'TRIPHASIC DOPPLER CONFIRMED — Strong distal arterial perfusion verified!' };
          this.logEvent('doppler_confirmed', 'Strong triphasic distal arterial Doppler signal verified');
          return { ok: true, event: 'doppler_confirmed' };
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

      // Track vascular clamp ischemia time
      if (this.anatomy.clamps.proximal.applied && !this.anatomy.clamps.proximal.released) {
        this.clampTicks++;
        this.metrics.clampTimeS = this.clampTimeSeconds;
      }

      if (this.phase === 'anastomosis') {
        this.tractionTotalTicks++;
        if (this.tractionOptimal) this.tractionGoodTicks++;
        this.metrics.tractionQualityRatio = this.tractionGoodTicks / Math.max(1, this.tractionTotalTicks);
      }

      const p = this.rightTip;
      this.tamponadeActive = false;

      if (this.rightActive) {
        if (this.rightTool === 'dissector' && this.phase === 'debride_prepare') {
          for (const site of this.anatomy.debrideSites) {
            if (site.cleared) continue;
            if (dist2(p, site.pos) <= 4.0) {
              site.progress = clamp(site.progress + 0.06, 0, 1);
              if (site.progress >= 1) {
                site.cleared = true;
                this.metrics.debrideCleared = this.anatomy.debrideSites.filter((s) => s.cleared).length;
                this.logEvent('debride_cleared', `Prepared ${site.label}`, { zone: site.id });
              }
              break;
            }
          }
        } else if (this.rightTool === 'suction') {
          if (this.poolMl > 0) this.poolMl = Math.max(0, this.poolMl - 1.8);
        } else if (this.rightTool === 'pad') {
          if (this.bleed && !this.bleed.controlled && dist2(p, this.bleed.pos) <= 5.5) {
            this.tamponadeActive = true;
            if (this.bleed.source !== 'primary_artery') {
              this.bleed.pressureHoldTicks++;
              if (this.bleed.pressureHoldTicks >= this.bleed.requiredTicks) {
                this._resolveBleed('Direct gauze tamponade');
              }
            }
          }
        }
      }

      // Hemorrhage accounting (tamponade reduces primary arterial bleed rate by 80% while waiting for clamps)
      if (this.bleed && !this.bleed.controlled) {
        this.bleedActiveTicks++;
        this.metrics.uncontrolledBleedSeconds = Number((this.bleedActiveTicks / 50).toFixed(2));
        const scale = this.tamponadeActive ? 0.2 : 1.0;
        const deltaMl = this.bleed.rateMlPerSec * 0.02 * scale;
        this.vitals.eblMl += deltaMl;
        this.metrics.eblMl = Number(this.vitals.eblMl.toFixed(1));
        this.poolMl = Math.min(140, this.poolMl + deltaMl * 0.9);
      }

      if (this.engineSource !== 'PULSE') {
        const extraLoss = Math.max(0, this.vitals.eblMl - this.config.initialEbl);
        const shockFactor = clamp(extraLoss / 500, 0, 1.3);
        const bleedSurge = this.bleed && !this.bleed.controlled ? 1 : 0;
        const recovered = this.flowRestored && !this.metrics.activeBleed ? 1 : 0;
        const targetHr = this.config.initialHr + 28 * shockFactor + 8 * bleedSurge - 14 * recovered;
        const targetSys = this.config.initialSys - 26 * shockFactor - 6 * bleedSurge + 14 * recovered;
        const targetDia = this.config.initialDia - 14 * shockFactor - 3 * bleedSurge + 8 * recovered;
        this.vitals.hr += (targetHr - this.vitals.hr) * 0.04;
        this.vitals.sys += (targetSys - this.vitals.sys) * 0.04;
        this.vitals.dia += (targetDia - this.vitals.dia) * 0.04;
        this.vitals.map = Math.round((this.vitals.sys + 2 * this.vitals.dia) / 3);
        this.vitals.rr += (20 + 6 * shockFactor - 4 * recovered - this.vitals.rr) * 0.04;
        this.vitals.spo2 += (clamp(98.5 - 3.0 * shockFactor, 86, 100) - this.vitals.spo2) * 0.04;
      }

      if (this.tick % 25 === 0) this._recordVital();
      if (this.tick % 10 === 0) this._recordReplayFrame();
    }

    get readyToFinish() {
      return (
        this.phase === 'doppler_check' &&
        this.metrics.suturesPlaced === this.metrics.suturesTotal &&
        this.flowRestored &&
        this.metrics.dopplerVerified &&
        !this.metrics.activeBleed &&
        this.poolMl <= 10
      );
    }

    finishCase() {
      if (this.completed) return this.exportRecord();
      const completeOk = this.readyToFinish;
      this.completed = completeOk;
      if (completeOk) {
        this.phase = 'complete';
        this.logEvent('operation_complete', 'Arterial repair hemostatic with confirmed triphasic distal Doppler flow');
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
        procedureType: 'vascular',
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
    VASCULAR_CASES,
    VASCULAR_WHO_ITEMS,
    VASCULAR_TOOLS,
    VascularCase,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.OmegaVascular = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
