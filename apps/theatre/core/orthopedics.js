// Orthopedic Trauma — Intramedullary Femoral Shaft Nailing (ORIF w/ Live C-Arm Fluoroscopy) Engine (50 Hz)
// Models closed fracture reduction on traction table, piriformis/greater-trochanteric entry & ball-tip guidewire,
// medial femoral neurovascular & posterior sciatic/cortex hazard protection, sequential IM canal reaming,
// Anatomic Reduction & Guidewire Safety View, 4-bolt titanium IM nail interlocking, ALARA C-Arm fluoroscopy
// verification, hemodynamic / fat-embolism vigilance & 5 Hz kinematic replay.
(function (root) {
  'use strict';

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const dist2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  const ORTHO_CASES = {
    midshaft_transverse_femur: {
      id: 'midshaft_transverse_femur',
      label: 'AO/OTA 32-A3 Midshaft Transverse Femoral Fracture',
      difficulty: 'Standard',
      patient: {
        id: 'SIM-OR-1102',
        ageSex: '31M',
        bmi: 25.4,
        asa: 'ASA IIE',
        presentation: 'High-speed motorcycle collision; closed shortened/varus right thigh deformity, intact dorsalis pedis pulse & soft compartments.',
        ultrasound: 'AP/Lat Femur X-Ray: Displaced midshaft transverse diaphyseal fracture (AO 32-A3) with 2.4 cm shortening & 14° varus.',
        labs: { wbc: '12.4 K/µL', hb: '11.6 g/dL', tBili: '0.7 mg/dL', alp: '96 U/L', inr: '1.0' },
        allergies: 'NKDA',
      },
      vascularDangerRadius: 5.0,
      sciaticDangerRadius: 5.0,
      initialShorteningMm: 24,
      initialVarusDeg: 14,
      densityFactor: 1.0,
    },
    comminuted_polytrauma_femur: {
      id: 'comminuted_polytrauma_femur',
      label: 'Winquist III Comminuted Polytrauma Femoral Shaft Fracture',
      difficulty: 'Intermediate',
      patient: {
        id: 'SIM-OR-1428',
        ageSex: '42M',
        bmi: 27.9,
        asa: 'ASA IIIE',
        presentation: 'Fall from scaffolding; Winquist III comminuted right femoral shaft fracture with 1.1 L occult thigh hematoma & tachycardia.',
        ultrasound: 'AP/Lat Femur X-Ray: Comminuted diaphyseal butterfly fragment, 3.2 cm shortening; strict rotational & length restoration required.',
        labs: { wbc: '14.2 K/µL', hb: '9.8 g/dL', tBili: '0.8 mg/dL', alp: '112 U/L', inr: '1.1' },
        allergies: 'Penicillin',
      },
      vascularDangerRadius: 5.4,
      sciaticDangerRadius: 5.4,
      initialShorteningMm: 32,
      initialVarusDeg: 18,
      densityFactor: 1.15,
    },
    subtrochanteric_proximal_femur: {
      id: 'subtrochanteric_proximal_femur',
      label: 'Unstable Subtrochanteric Proximal Femur Fracture (High Varus)',
      difficulty: 'Advanced',
      patient: {
        id: 'SIM-OR-1891',
        ageSex: '67F',
        bmi: 26.2,
        asa: 'ASA IIIE',
        presentation: 'High-energy fall with flexed/abducted proximal subtrochanteric fragment & high varus deforming force on anticoagulants.',
        ultrasound: 'AP/Lat Hip & Femur X-Ray: Unstable subtrochanteric fracture; exact medial trochanteric entry prevents varus malunion.',
        labs: { wbc: '10.1 K/µL', hb: '10.5 g/dL', tBili: '0.6 mg/dL', alp: '128 U/L', inr: '1.3' },
        allergies: 'Sulfa',
      },
      vascularDangerRadius: 6.0,
      sciaticDangerRadius: 5.6,
      initialShorteningMm: 28,
      initialVarusDeg: 22,
      densityFactor: 1.28,
    },
  };

  const ORTHO_WHO_ITEMS = [
    { id: 'identity', label: 'Patient identity, RIGHT FEMUR surgical site marking & signed ORIF consent confirmed' },
    { id: 'fluoro_lead', label: 'Fracture traction table locked, C-Arm fluoroscopy calibrated & team lead aprons/thyroid shields worn' },
    { id: 'abx_dvt', label: 'IV Cefazolin 2 g prophylaxis infused, TXA 1 g ready & distal pedal Doppler pulse documented' },
    { id: 'hazards', label: 'Medial femoral artery/nerve & posterior sciatic nerve / cortical blowout boundaries briefed' },
    { id: 'implants', label: '11–12 mm titanium IM nail, ball-tip guidewire, flexible reamers & proximal/distal locking bolts verified' },
  ];

  const ORTHO_TOOLS = [
    { id: 'dissector', name: 'Reduction Clamp / Crutch', key: '1', hint: 'Reduce fracture length, varus/valgus & rotation across 3 alignment axes on traction table' },
    { id: 'hook', name: 'Entry Awl & Guidewire', key: '2', hint: 'Open trochanteric portal & advance ball-tip guidewire down central canal (3/3) clear of hazards' },
    { id: 'suction', name: 'Flexible IM Reamer', key: '3', hint: 'Sequentially ream femoral canal (9→11→12 mm) across proximal, isthmus & distal zones (3/3)' },
    { id: 'clipper', name: 'IM Nail & Lock Drill', key: '4', hint: 'Seat titanium IM nail & place 2 proximal + 2 distal interlocking bolts (4/4) after Safety View' },
    { id: 'shears', name: 'Depth Gauge / Torque', key: '5', hint: 'Verify screw bicortical length & seat proximal nail end-cap cleanly' },
    { id: 'pad', name: 'Hemostatic Pack / Comp', key: '6', hint: 'Apply direct thigh compression & hemostatic packing for perforator or vascular hemorrhage' },
  ];

  class OrthopedicsCase {
    constructor(caseId = 'midshaft_transverse_femur', options = {}) {
      this.procedureType = 'orthopedics';
      this.procedureTitle = 'Intramedullary Femoral Shaft Nailing (ORIF)';
      this.config = ORTHO_CASES[caseId] || ORTHO_CASES.midshaft_transverse_femur;
      this.caseId = this.config.id;
      this.engineSource = options.livePulse ? 'PULSE' : 'SYNTHETIC';
      this.tick = 0;
      this.paused = false;
      this.completed = false;

      // Phases: briefing -> fracture_reduction -> entry_guidewire -> canal_reaming -> nail_interlock -> fluoro_verify -> complete
      this.phase = 'briefing';

      this.whoChecks = {};
      for (const item of ORTHO_WHO_ITEMS) this.whoChecks[item.id] = false;

      // Left hand applies axial traction counter-force via fracture boot / perineal post at (-12.5, -1.0)
      this.retractGoal = [-12.5, -1.0];
      this.leftTip = [-18, -10];
      this.rightTip = [16, 10];
      this.leftGrasping = false;
      this.leftLocked = false;
      this.rightTool = 'dissector';
      this.rightActive = false;
      this.jawAngle = 0;
      this.toolDepth = 2.0;

      this.scopeTilt = 0;
      this.scopeZoom = 1.0;
      this.lampIntensity = 90;

      // AP Right Femur Orientation (Horizontal Long-Axis Operative View):
      // Proximal greater trochanter & hip sit on Left (-14, 0); distal femoral condyles on Right (+14, 0)
      // Medial Femoral Neurovascular Bundle courses inferiorly (medial thigh) at (0.0, -11.5)
      // Posterior Sciatic Nerve / Posterior Cortex danger zone sits superiorly at (-3.5, 11.5)
      this.anatomy = {
        femoralVascularCenter: [0.0, -11.5],
        sciaticNerveCenter: [-3.5, 11.5],
        // Phase 2: Closed Fracture Reduction Alignment (3 axes)
        reductionSites: [
          { id: 'red_length', label: 'Restore femoral shaft length (distract 2.4+ cm shortening)', pos: [-4.0, 0.8], progress: 0, cleared: false },
          { id: 'red_varus', label: 'Correct varus/valgus cortical translation at fracture site', pos: [0.0, 0.0], progress: 0, cleared: false },
          { id: 'red_rotation', label: 'Align distal fragment rotational axis & lesser trochanter profile', pos: [4.5, -0.6], progress: 0, cleared: false },
        ],
        // Phase 3: Trochanteric Entry & Ball-Tip Guidewire Passage (3 canal stations)
        guidewireSites: [
          { id: 'gw_entry', label: 'Greater trochanter tip entry portal (central AP/Lat axis)', pos: [-11.5, 0.5], progress: 0, cleared: false },
          { id: 'gw_fracture', label: 'Pass ball-tip guidewire across reduced midshaft fracture line', pos: [0.0, 0.0], progress: 0, cleared: false },
          { id: 'gw_distal', label: 'Center guidewire tip in distal metaphyseal physeal scar', pos: [10.5, 0.0], progress: 0, cleared: false },
        ],
        // Phase 4: Sequential Flexible Intramedullary Canal Reaming (3 zones)
        reamingSites: [
          { id: 'ream_prox', label: 'Ream proximal metaphysis & subtrochanteric entry (9 mm)', pos: [-8.5, 0.2], progress: 0, cleared: false },
          { id: 'ream_isthmus', label: 'Ream narrow diaphyseal isthmus with cortical chatter (11 mm)', pos: [0.0, 0.0], progress: 0, cleared: false },
          { id: 'ream_distal', label: 'Ream distal diaphyseal-metaphyseal canal to 12 mm', pos: [8.5, 0.0], progress: 0, cleared: false },
        ],
        // Phase 5: Locked Titanium IM Nail + 4 Interlocking Bolts (2 proximal + 2 distal)
        interlockSites: [
          { id: 'bolt_prox_1', label: 'Proximal recon/cephalomedullary interlocking bolt #1', pos: [-10.0, 1.4], placed: false },
          { id: 'bolt_prox_2', label: 'Proximal transverse static locking bolt #2', pos: [-7.2, -1.0], placed: false },
          { id: 'bolt_dist_1', label: 'Distal freehand perfect-circle AP locking bolt #1', pos: [7.8, 1.0], placed: false },
          { id: 'bolt_dist_2', label: 'Distal freehand perfect-circle AP locking bolt #2', pos: [10.4, -1.0], placed: false },
        ],
      };

      this.reductionSafeConfirmed = false;
      this.fluoroMode = false;
      this.fluoroShots = 0;
      this.fluoroDoseMgy = 0.0;
      this.fluoroConfirmed = false;
      this.shorteningMm = this.config.initialShorteningMm;
      this.varusDeg = this.config.initialVarusDeg;
      this.femoralVascularInjury = false;
      this.sciaticCortexInjury = false;
      this.bleed = null;
      this.poolMl = 0;
      this.smoke = 0;
      this.lastAlarm = null;
      this.ctReviewed = false;

      // Orthopedic Trauma Hemodynamics
      this.vitals = {
        hr: this.caseId === 'comminuted_polytrauma_femur' ? 104 : 84,
        sys: this.caseId === 'comminuted_polytrauma_femur' ? 106 : 122,
        dia: this.caseId === 'comminuted_polytrauma_femur' ? 64 : 74,
        map: this.caseId === 'comminuted_polytrauma_femur' ? 78 : 90,
        rr: 16,
        spo2: 98.5,
        etco2: 36,
        insufflationMmHg: 0,
        eblMl: this.caseId === 'comminuted_polytrauma_femur' ? 190 : 55,
      };
      this.vitalHistory = [];
      this.replayFrames = [];
      this.events = [];
      this.bleedActiveTicks = 0;
      this.tractionGoodTicks = 0;
      this.tractionTotalTicks = 0;

      this.metrics = {
        whoTimeOutCompleted: false,
        reductionCleared: 0,
        reductionTotal: this.anatomy.reductionSites.length,
        guidewireCleared: 0,
        guidewireTotal: this.anatomy.guidewireSites.length,
        reductionSafeConfirmed: false,
        reamingCleared: 0,
        reamingTotal: this.anatomy.reamingSites.length,
        interlocksPlaced: 0,
        interlocksTotal: this.anatomy.interlockSites.length,
        fluoroShots: 0,
        fluoroDoseMgy: 0,
        fluoroConfirmed: false,
        finalShorteningMm: this.shorteningMm,
        finalVarusDeg: this.varusDeg,
        femoralVascularInjury: false,
        sciaticCortexInjury: false,
        eblMl: this.vitals.eblMl,
        activeBleed: false,
        bleedEpisodes: 0,
        bleedsControlled: 0,
        uncontrolledBleedSeconds: 0,
        offTargetActions: 0,
        wrongToolAttempts: 0,
        toolExchanges: 0,
        instrumentCollisions: 0,
        prematureNailAttempts: 0,
        tractionSlips: 0,
        tractionTears: 0,
        tractionQualityRatio: 1,
      };

      this.logEvent('case_loaded', `Loaded ${this.config.label} (${this.config.patient.id}) — Shortening ${this.shorteningMm} mm, Varus ${this.varusDeg}°`);
    }

    get elapsedSeconds() {
      return this.tick / 50;
    }

    get tractionOptimal() {
      return this.leftGrasping && dist2(this.leftTip, this.retractGoal) <= 9.0;
    }

    get cvsCriteria() {
      const redOk = this.metrics.reductionCleared === this.metrics.reductionTotal;
      const gwOk = this.metrics.guidewireCleared === this.metrics.guidewireTotal;
      const safeOk = !this.femoralVascularInjury && !this.sciaticCortexInjury;
      return {
        calotCleared: redOk,
        plateCleared: gwOk,
        twoStructuresOnly: safeOk,
        allMet: redOk && gwOk && safeOk,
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
        this.logEvent('ct_reviewed', 'AP/Lateral Femur radiographs & canal diameter template reviewed');
      }
    }

    toggleWhoCheck(id, checked) {
      if (!(id in this.whoChecks)) return;
      this.whoChecks[id] = Boolean(checked);
    }

    get whoComplete() {
      return Object.values(this.whoChecks).every(Boolean);
    }

    completeWhoTimeOut() {
      for (const k of Object.keys(this.whoChecks)) this.whoChecks[k] = true;
      this.metrics.whoTimeOutCompleted = true;
      if (this.phase === 'briefing') {
        this.phase = 'fracture_reduction';
        this.rightTool = 'dissector';
        this.logEvent('who_timeout_complete', 'Orthopedic Trauma WHO Time-Out complete — begin closed traction fracture reduction');
        this._recordVital();
        this._recordReplayFrame();
      }
      return true;
    }

    selectTool(toolId) {
      if (!ORTHO_TOOLS.some((t) => t.id === toolId)) return false;
      if (this.rightTool !== toolId) {
        this.rightTool = toolId;
        this.rightActive = false;
        this.metrics.toolExchanges++;
        this.logEvent('tool_change', `Selected ${ORTHO_TOOLS.find((t) => t.id === toolId).name}`, { tool: toolId });
      }
      return true;
    }

    setJawAngle(deg) {
      this.jawAngle = clamp(Math.round(Number(deg) || 0), -45, 45);
    }

    moveLeft(x, y) {
      this.leftTip[0] = clamp(x, -26, 26);
      this.leftTip[1] = clamp(y, -20, 20);
    }

    moveRight(x, y) {
      this.rightTip[0] = clamp(x, -26, 26);
      this.rightTip[1] = clamp(y, -20, 20);
    }

    toggleLeftGrasp() {
      this.leftGrasping = !this.leftGrasping;
      this.leftLocked = this.leftGrasping;
      this.logEvent('left_grasp', this.leftGrasping ? 'Locked axial fracture-table boot traction' : 'Released traction boot');
    }

    autoRetractOptimal() {
      this.leftTip = [this.retractGoal[0], this.retractGoal[1]];
      this.leftGrasping = true;
      this.leftLocked = true;
      this.logEvent('retraction_set', 'Fracture table axial traction & counter-post locked optimally');
      return true;
    }

    toggleFluoroOverlay() {
      this.fluoroMode = !this.fluoroMode;
      if (this.fluoroMode) {
        this.fluoroShots++;
        this.fluoroDoseMgy = Number((this.fluoroDoseMgy + 1.4).toFixed(1));
        this.metrics.fluoroShots = this.fluoroShots;
        this.metrics.fluoroDoseMgy = this.fluoroDoseMgy;
        this.logEvent('fluoro_shot', `Live C-Arm AP Fluoroscopy ON (Shot #${this.fluoroShots} · ${this.fluoroDoseMgy} mGy)`);
      }
      return this.fluoroMode;
    }

    confirmCVS() {
      if (!this.cvsCriteria.allMet) {
        this.lastAlarm = { level: 'warn', text: 'Achieve anatomic reduction (3/3) & central ball-tip guidewire (3/3) clear of neurovascular hazards first!' };
        return false;
      }
      if (!this.reductionSafeConfirmed) {
        this.reductionSafeConfirmed = true;
        this.metrics.reductionSafeConfirmed = true;
        this.fluoroShots++;
        this.fluoroDoseMgy = Number((this.fluoroDoseMgy + 1.4).toFixed(1));
        this.metrics.fluoroShots = this.fluoroShots;
        this.metrics.fluoroDoseMgy = this.fluoroDoseMgy;
        if (this.phase === 'entry_guidewire') this.phase = 'canal_reaming';
        this.lastAlarm = { level: 'ok', text: 'Anatomic Reduction & Central Guidewire confirmed on C-Arm ✓ — ream IM canal with Flexible Reamer [3]!' };
        this.logEvent('reduction_guidewire_confirmed', 'AP/Lat C-Arm confirmed anatomic alignment & center-center ball-tip guidewire');
      }
      return true;
    }

    takeFluoroShot() {
      this.fluoroMode = true;
      this.fluoroShots++;
      this.fluoroDoseMgy = Number((this.fluoroDoseMgy + 1.6).toFixed(1));
      this.metrics.fluoroShots = this.fluoroShots;
      this.metrics.fluoroDoseMgy = this.fluoroDoseMgy;
      if (this.phase === 'fluoro_verify') {
        if (this.bleed && !this.bleed.controlled) {
          this.lastAlarm = { level: 'high', text: 'Control active thigh hemorrhage with Hemostatic Pack [6] before final C-Arm sign-off!' };
          return false;
        }
        this.fluoroConfirmed = true;
        this.metrics.fluoroConfirmed = true;
        this.lastAlarm = {
          level: 'ok',
          text: `Final AP/Lat C-Arm Verified ✓ (Shot #${this.fluoroShots} · ${this.fluoroDoseMgy} mGy · 0 mm shortening · 0° varus)!`,
        };
        this.logEvent('fluoro_final_verified', `Final AP/Lateral C-Arm confirmed anatomic nail seating & 4/4 bicortical bolts (${this.fluoroDoseMgy} mGy)`);
        return true;
      }
      this.lastAlarm = {
        level: 'info',
        text: `C-Arm AP Fluoroscopy Shot #${this.fluoroShots} (${this.fluoroDoseMgy} mGy) — Shortening ${this.shorteningMm.toFixed(0)} mm, Varus ${this.varusDeg.toFixed(0)}°`,
      };
      this.logEvent('fluoro_shot', `Intra-op C-Arm AP check #${this.fluoroShots} (${this.fluoroDoseMgy} mGy)`);
      return true;
    }

    triggerArterialBleed(origin = 'Profunda Femoris Perforator Hemorrhage') {
      if (this.bleed && !this.bleed.controlled) return;
      this.bleed = {
        pos: [0.0, -5.5],
        source: 'femoral_perforator',
        origin,
        rateMlPerSec: 15.0,
        pressureHoldTicks: 0,
        requiredTicks: 30,
        controlled: false,
      };
      this.metrics.activeBleed = true;
      this.metrics.bleedEpisodes++;
      this.lastAlarm = { level: 'high', text: `VASCULAR HEMORRHAGE: ${origin} — apply direct Hemostatic Packing [6] immediately!` };
      this.logEvent('bleed_onset', origin);
    }

    _resolveBleed(method) {
      if (!this.bleed || this.bleed.controlled) return;
      this.bleed.controlled = true;
      this.metrics.activeBleed = false;
      this.metrics.bleedsControlled++;
      this.lastAlarm = { level: 'ok', text: `Thigh hemorrhage controlled via ${method} ✓` };
      this.logEvent('bleed_controlled', `Orthopedic hemorrhage controlled via ${method}`);
    }

    performDiscreteAction() {
      if (this.paused || this.completed || this.phase === 'briefing') return { ok: false, reason: 'inactive' };
      const p = this.rightTip;

      if (dist2(p, this.anatomy.femoralVascularCenter) <= this.config.vascularDangerRadius) {
        if (!this.femoralVascularInjury) {
          this.femoralVascularInjury = true;
          this.metrics.femoralVascularInjury = true;
          this.lastAlarm = { level: 'high', text: 'CRITICAL SAFETY EVENT: Medial Femoral Artery / Neurovascular Bundle Injury!' };
          this.logEvent('femoral_vascular_injury', 'Iatrogenic medial femoral artery/nerve injury during drill pass');
          this.triggerArterialBleed('Medial femoral artery laceration');
        }
        return { ok: false, reason: 'femoral_vascular_injury' };
      }

      if (dist2(p, this.anatomy.sciaticNerveCenter) <= this.config.sciaticDangerRadius) {
        if (!this.sciaticCortexInjury) {
          this.sciaticCortexInjury = true;
          this.metrics.sciaticCortexInjury = true;
          this.lastAlarm = { level: 'high', text: 'CRITICAL SAFETY EVENT: Posterior Cortex Blowout / Sciatic Nerve Injury!' };
          this.logEvent('sciatic_cortex_injury', 'Posterior cortical blowout endangering sciatic nerve');
        }
        return { ok: false, reason: 'sciatic_cortex_injury' };
      }

      if (this.rightTool === 'clipper') {
        if (!this.reductionSafeConfirmed) {
          this.metrics.prematureNailAttempts++;
          this.lastAlarm = { level: 'high', text: 'SAFETY STOP: Confirm Anatomic Reduction & Central Guidewire on C-Arm before locking IM nail!' };
          this.logEvent('premature_nail_blocked', 'Blocked IM nail interlocking prior to C-Arm reduction/guidewire verification');
          return { ok: false, reason: 'safety_unconfirmed' };
        }
        if (this.phase === 'nail_interlock') {
          for (const site of this.anatomy.interlockSites) {
            if (!site.placed && dist2(p, site.pos) <= 4.3) {
              site.placed = true;
              this.metrics.interlocksPlaced = this.anatomy.interlockSites.filter((s) => s.placed).length;
              this.logEvent('interlock_bolt_placed', `Seated ${site.label}`, { zone: site.id });
              if (this.metrics.interlocksPlaced === this.metrics.interlocksTotal) {
                this.phase = 'fluoro_verify';
                this.lastAlarm = { level: 'ok', text: '4/4 Titanium IM Nail Interlocking Bolts seated ✓ — click "Final C-Arm AP/Lat Shot"!' };
                this.logEvent('phase_advance', 'All 4 proximal/distal interlocking bolts seated — obtain final AP/Lat C-Arm verification');
              }
              return { ok: true, action: 'interlock_bolt_placed', zone: site.id };
            }
          }
          this.metrics.offTargetActions++;
          this.lastAlarm = { level: 'warn', text: 'Target the 4 cyan proximal & distal interlocking bolt circles along the IM nail.' };
          return { ok: false, reason: 'off_target' };
        }
        this.metrics.wrongToolAttempts++;
        this.lastAlarm = { level: 'warn', text: 'Complete IM Canal Reaming [3] before seating the IM Nail & Interlocking Bolts [4].' };
        return { ok: false, reason: 'wrong_phase' };
      }

      if (this.rightTool === 'shears') {
        this.logEvent('torque_verified', 'Verified bicortical interlocking screw torque & proximal nail end-cap');
        return { ok: true, action: 'torque_verified' };
      }

      this.metrics.wrongToolAttempts++;
      this.lastAlarm = { level: 'warn', text: 'Hold Click/Space for Reduction [1], Guidewire [2], Flexible Reamer [3], or Hemostatic Pack [6].' };
      return { ok: false, reason: 'wrong_tool' };
    }

    _updateAlignmentTelemetry() {
      const frac = this.metrics.reductionCleared / this.metrics.reductionTotal;
      this.shorteningMm = Number((this.config.initialShorteningMm * (1 - frac)).toFixed(1));
      this.varusDeg = Number((this.config.initialVarusDeg * (1 - frac)).toFixed(1));
      this.metrics.finalShorteningMm = this.shorteningMm;
      this.metrics.finalVarusDeg = this.varusDeg;
    }

    step() {
      if (this.paused || this.completed || this.phase === 'briefing') return;
      this.tick++;

      const p = this.rightTip;
      if (dist2(this.leftTip, p) < 2.0 && this.rightActive) {
        if (this.tick % 25 === 0) this.metrics.instrumentCollisions++;
      }

      if (this.phase === 'fracture_reduction' || this.phase === 'entry_guidewire') {
        this.tractionTotalTicks++;
        if (this.tractionOptimal) this.tractionGoodTicks++;
        this.metrics.tractionQualityRatio = Number(
          (this.tractionGoodTicks / Math.max(1, this.tractionTotalTicks)).toFixed(3)
        );
      }

      if (this.rightActive) {
        if (this.rightTool === 'dissector' || this.rightTool === 'hook' || this.rightTool === 'suction') {
          if (dist2(p, this.anatomy.femoralVascularCenter) <= this.config.vascularDangerRadius) {
            if (!this.femoralVascularInjury) {
              this.femoralVascularInjury = true;
              this.metrics.femoralVascularInjury = true;
              this.lastAlarm = { level: 'high', text: 'CRITICAL SAFETY EVENT: Medial Femoral Artery / Neurovascular Bundle Injury!' };
              this.logEvent('femoral_vascular_injury', 'Iatrogenic medial femoral neurovascular bundle injury');
              this.triggerArterialBleed('Medial femoral artery injury');
            }
          }
          if (dist2(p, this.anatomy.sciaticNerveCenter) <= this.config.sciaticDangerRadius) {
            if (!this.sciaticCortexInjury) {
              this.sciaticCortexInjury = true;
              this.metrics.sciaticCortexInjury = true;
              this.lastAlarm = { level: 'high', text: 'CRITICAL SAFETY EVENT: Posterior Cortex Blowout / Sciatic Nerve Injury!' };
              this.logEvent('sciatic_cortex_injury', 'Posterior cortical blowout & sciatic nerve contusion');
            }
          }
        }

        // Phase 2: Closed Fracture Reduction (3/3)
        if (this.rightTool === 'dissector' && this.phase === 'fracture_reduction') {
          const speed = (this.tractionOptimal ? 0.065 : 0.036) / this.config.densityFactor;
          for (const site of this.anatomy.reductionSites) {
            if (!site.cleared && dist2(p, site.pos) <= 4.3) {
              site.progress = clamp(site.progress + speed, 0, 1);
              if (site.progress >= 1) {
                site.cleared = true;
                this.metrics.reductionCleared = this.anatomy.reductionSites.filter((s) => s.cleared).length;
                this._updateAlignmentTelemetry();
                this.logEvent('fracture_reduced_axis', `Completed ${site.label}`, { zone: site.id });
                if (this.metrics.reductionCleared === this.metrics.reductionTotal) {
                  this.phase = 'entry_guidewire';
                  this.lastAlarm = { level: 'ok', text: 'Anatomic fracture reduction achieved (0 mm shortening) ✓ — pass Entry Awl & Guidewire [2]!' };
                  this.logEvent('phase_advance', 'Closed femoral shaft reduction complete — proceed to trochanteric entry & ball-tip guidewire');
                }
              }
            }
          }
        }

        // Phase 3: Greater-Trochanteric Entry & Ball-Tip Guidewire (3/3)
        if (this.rightTool === 'hook' && this.phase === 'entry_guidewire') {
          const speed = 0.062 / this.config.densityFactor;
          for (const site of this.anatomy.guidewireSites) {
            if (!site.cleared && dist2(p, site.pos) <= 4.3) {
              site.progress = clamp(site.progress + speed, 0, 1);
              if (site.progress >= 1) {
                site.cleared = true;
                this.metrics.guidewireCleared = this.anatomy.guidewireSites.filter((s) => s.cleared).length;
                this.logEvent('guidewire_station', `Passed ${site.label}`, { zone: site.id });
                if (this.metrics.guidewireCleared === this.metrics.guidewireTotal) {
                  this.lastAlarm = { level: 'ok', text: 'Ball-tip guidewire center-center across fracture ✓ — confirm Anatomic Reduction & Guidewire View!' };
                }
              }
            }
          }
        }

        // Phase 4: Sequential Flexible IM Canal Reaming (3/3)
        if (this.rightTool === 'suction' && this.phase === 'canal_reaming') {
          const speed = 0.06 / this.config.densityFactor;
          for (const site of this.anatomy.reamingSites) {
            if (!site.cleared && dist2(p, site.pos) <= 4.4) {
              site.progress = clamp(site.progress + speed, 0, 1);
              if (site.progress >= 1) {
                site.cleared = true;
                this.metrics.reamingCleared = this.anatomy.reamingSites.filter((s) => s.cleared).length;
                this.logEvent('canal_reamed', `Completed ${site.label}`, { zone: site.id });
                if (this.metrics.reamingCleared === this.metrics.reamingTotal) {
                  this.phase = 'nail_interlock';
                  this.lastAlarm = { level: 'ok', text: 'IM Canal reamed to 12 mm ✓ — select IM Nail & Lock Drill [4] to place 4 interlocking bolts!' };
                  this.logEvent('phase_advance', 'Sequential IM canal reaming complete — proceed to titanium nail insertion & interlocking');
                }
              }
            }
          }
        }

        // Hemostatic Packing / Compression [6]
        if (this.rightTool === 'pad' && this.bleed && !this.bleed.controlled) {
          if (dist2(p, this.bleed.pos) <= 7.0) {
            this.bleed.pressureHoldTicks++;
            if (this.bleed.pressureHoldTicks >= this.bleed.requiredTicks) {
              this._resolveBleed('direct hemostatic thigh packing');
            }
          }
        }
      }

      // Hemodynamic physiology
      if (this.bleed && !this.bleed.controlled) {
        this.bleedActiveTicks++;
        this.metrics.uncontrolledBleedSeconds = Number((this.bleedActiveTicks / 50).toFixed(1));
        const lossStep = this.bleed.rateMlPerSec * 0.02;
        this.vitals.eblMl = Number((this.vitals.eblMl + lossStep).toFixed(1));
        this.metrics.eblMl = this.vitals.eblMl;
        this.poolMl = clamp(this.poolMl + lossStep * 0.3, 0, 90);
      }

      const shock = clamp((this.vitals.eblMl - 200) / 850, 0, 1);
      const baseHr = this.caseId === 'comminuted_polytrauma_femur' ? 96 : 78;
      const baseSys = this.caseId === 'comminuted_polytrauma_femur' ? 112 : 122;
      const targetHr = baseHr + shock * 38 + (this.bleed && !this.bleed.controlled ? 14 : 0);
      const targetSys = baseSys - shock * 34 - (this.bleed && !this.bleed.controlled ? 12 : 0);
      const targetDia = 72 - shock * 18;
      this.vitals.hr = Number((this.vitals.hr + (targetHr - this.vitals.hr) * 0.04).toFixed(0));
      this.vitals.sys = Number((this.vitals.sys + (targetSys - this.vitals.sys) * 0.04).toFixed(0));
      this.vitals.dia = Number((this.vitals.dia + (targetDia - this.vitals.dia) * 0.04).toFixed(0));
      this.vitals.map = Math.round((this.vitals.sys + 2 * this.vitals.dia) / 3);
      this.vitals.spo2 = Number(clamp(98.5 - shock * 2.5, 91, 99.5).toFixed(1));

      if (this.tick % 10 === 0) this._recordReplayFrame();
      if (this.tick % 50 === 0) this._recordVital();
    }

    get readyToFinish() {
      return (
        this.phase === 'fluoro_verify' &&
        this.fluoroConfirmed &&
        this.metrics.interlocksPlaced === this.metrics.interlocksTotal &&
        !(this.bleed && !this.bleed.controlled)
      );
    }

    _recordVital() {
      this.vitalHistory.push({
        s: Number(this.elapsedSeconds.toFixed(1)),
        hr: this.vitals.hr,
        sys: this.vitals.sys,
        map: this.vitals.map,
        spo2: this.vitals.spo2,
        eblMl: this.vitals.eblMl,
      });
    }

    _recordReplayFrame() {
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

    finishCase() {
      if (this.readyToFinish) {
        this.phase = 'complete';
        this.completed = true;
        this.logEvent('operation_complete', 'Intramedullary femoral shaft nailing completed with anatomic AP/Lat C-Arm verification');
      } else {
        this.logEvent('case_ended_early', `Case terminated in phase: ${this.phase}`);
      }
      this._recordVital();
      this._recordReplayFrame();
      return this.exportRecord();
    }

    exportRecord() {
      return {
        version: '7.0.0',
        procedureType: 'orthopedics',
        procedureTitle: this.procedureTitle,
        caseId: this.caseId,
        caseLabel: this.config.label,
        difficulty: this.config.difficulty,
        patient: this.config.patient,
        engineSource: this.engineSource,
        completed: this.completed,
        phase: this.phase,
        durationS: Number(this.elapsedSeconds.toFixed(2)),
        metrics: { ...this.metrics },
        vitals: { ...this.vitals },
        vitalHistory: this.vitalHistory.slice(),
        replayFrames: this.replayFrames.slice(),
        events: this.events.slice(),
      };
    }
  }

  const api = {
    ORTHO_CASES,
    ORTHO_WHO_ITEMS,
    ORTHO_TOOLS,
    OrthopedicsCase,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.OmegaOrthopedics = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
