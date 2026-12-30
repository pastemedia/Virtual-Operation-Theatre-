// Emergency Burr Hole Craniotomy & Acute Epidural Hematoma (EDH) Evacuation Engine (50 Hz)
// Models neurotrauma cranial decompression: pterional scalp/pericranium exposure,
// controlled perforator burr hole craniotomy, Superior Sagittal Sinus & temporal cortex safety,
// Frazier suction evacuation of biconvex epidural hematoma, bipolar Middle Meningeal Artery (MMA)
// hemostasis, Cranial Hemostasis Safety View, 4-0 Nurolon dural tack-up sutures,
// live ICP / CPP / midline shift / Cushing's reflex physiology & 5 Hz kinematic replay.
(function (root) {
  'use strict';

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const dist2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  const CRANIOTOMY_CASES = {
    temporal_edh_lucid: {
      id: 'temporal_edh_lucid',
      label: 'Acute Temporal Epidural Hematoma (Lucid Interval)',
      difficulty: 'Standard',
      patient: {
        id: 'SIM-NS-8104',
        ageSex: '26M',
        bmi: 24.6,
        asa: 'ASA IIIE',
        presentation: 'Blunt right temporal trauma; 35-min lucid interval then GCS 9 (E2V2M5), right pupil 6.0 mm sluggish.',
        ultrasound: 'Head CT (Non-Contrast): 48 mL biconvex lentiform right temporal EDH, 9 mm midline shift, temporal fracture crossing MMA.',
        labs: { wbc: '11.4 K/µL', hb: '13.8 g/dL', tBili: '0.7 mg/dL', alp: '74 U/L', inr: '1.0' },
        allergies: 'NKDA',
      },
      initialIcp: 34,
      initialShiftMm: 9.0,
      initialClotMl: 48,
      initialPupilMm: 6.0,
      boneDensity: 1.0,
      sinusDangerRadius: 5.4,
      cortexDangerRadius: 5.0,
    },
    high_icp_herniation: {
      id: 'high_icp_herniation',
      label: 'Expanding EDH w/ Uncal Herniation & Cushing Triad',
      difficulty: 'Intermediate',
      patient: {
        id: 'SIM-NS-8419',
        ageSex: '38F',
        bmi: 26.2,
        asa: 'ASA IVE',
        presentation: 'High-speed motorcycle collision; GCS 6 (E1V1M4), fixed blown right pupil 7.0 mm, bradycardia 48 & BP 192/104.',
        ultrasound: 'Head CT: 66 mL right fronto-temporal biconvex EDH, 13 mm midline shift, effaced ambient cisterns & uncal herniation.',
        labs: { wbc: '14.8 K/µL', hb: '12.2 g/dL', tBili: '0.8 mg/dL', alp: '86 U/L', inr: '1.1' },
        allergies: 'NKDA',
      },
      initialIcp: 44,
      initialShiftMm: 13.0,
      initialClotMl: 66,
      initialPupilMm: 7.0,
      boneDensity: 1.12,
      sinusDangerRadius: 5.8,
      cortexDangerRadius: 5.4,
    },
    sinus_adjacent_edh: {
      id: 'sinus_adjacent_edh',
      label: 'Fronto-Parietal EDH Adjacent to Superior Sagittal Sinus',
      difficulty: 'Advanced',
      patient: {
        id: 'SIM-NS-8892',
        ageSex: '51M',
        bmi: 28.9,
        asa: 'ASA IVE',
        presentation: 'Fall from scaffolding; GCS 8, linear parieto-temporal fracture extending toward midline venous lakes.',
        ultrasound: 'Head CT: 56 mL high right fronto-parietal EDH abutting superior sagittal sinus; 11 mm shift; high venous sinus risk.',
        labs: { wbc: '12.9 K/µL', hb: '12.9 g/dL', tBili: '0.9 mg/dL', alp: '90 U/L', inr: '1.1' },
        allergies: 'Sulfa',
      },
      initialIcp: 39,
      initialShiftMm: 11.0,
      initialClotMl: 56,
      initialPupilMm: 6.5,
      boneDensity: 1.25,
      sinusDangerRadius: 6.4,
      cortexDangerRadius: 5.8,
    },
  };

  const CRANIOTOMY_WHO_ITEMS = [
    { id: 'identity', label: 'Patient identity, right pterional craniotomy side marked & Head CT orientation verified' },
    { id: 'icp_bundle', label: 'HOB elevated 30°, IV Mannitol 1 g/kg / 3% Hypertonic Saline & Keppra seizure prophylaxis given' },
    { id: 'landmarks', label: 'Pterion landmarks (2 cm superior, 2 cm anterior to tragus) & MMA fracture trajectory confirmed' },
    { id: 'hazards', label: 'Superior sagittal sinus, transverse sinus & cortical drill-plunge safety boundaries briefed' },
    { id: 'equipment', label: 'Weitlaner retractor, perforator burr drill, Frazier suction, bipolar forceps & 4-0 Nurolon ready' },
  ];

  const CRANIOTOMY_TOOLS = [
    { id: 'dissector', name: 'Periosteal Elevator', key: '1', hint: 'Strip pericranium & expose pterion fracture line (3/3) while holding Weitlaner retraction' },
    { id: 'hook', name: 'Perforator Drill', key: '2', hint: 'Drill controlled pterional burr hole & widen craniotomy window (3/3) without plunging' },
    { id: 'suction', name: 'Frazier Suction', key: '3', hint: 'Evacuate dark-red biconvex epidural hematoma (3/3) & irrigate epidural space clear' },
    { id: 'clipper', name: 'Bipolar Forceps', key: '4', hint: 'Coagulate bleeding Middle Meningeal Artery branches (3/3) on dura mater' },
    { id: 'shears', name: '4-0 Nurolon Driver', key: '5', hint: 'Place 3 dural tack-up (tenting) sutures to craniotomy margin after Safety View confirmation' },
    { id: 'pad', name: 'Bone Wax / Gelfoam', key: '6', hint: 'Tamponade acute diploic bone edge or venous sinus bleeding immediately' },
  ];

  class CraniotomyCase {
    constructor(caseId = 'temporal_edh_lucid', options = {}) {
      this.procedureType = 'craniotomy';
      this.procedureTitle = 'Emergency Burr Hole Craniotomy (EDH)';
      this.config = CRANIOTOMY_CASES[caseId] || CRANIOTOMY_CASES.temporal_edh_lucid;
      this.caseId = this.config.id;
      this.engineSource = options.livePulse ? 'PULSE' : 'SYNTHETIC';
      this.tick = 0;
      this.paused = false;
      this.completed = false;

      // Phases: briefing -> scalp_exposure -> burr_craniotomy -> clot_evacuation -> mma_hemostasis -> tackup_closure -> complete
      this.phase = 'briefing';

      this.whoChecks = {};
      for (const item of CRANIOTOMY_WHO_ITEMS) this.whoChecks[item.id] = false;

      // Left hand holds self-retaining Weitlaner scalp/temporalis retractor at (6, 4)
      this.retractGoal = [6, 4];
      this.leftTip = [14, 10];
      this.rightTip = [-14, -10];
      this.leftGrasping = false;
      this.leftLocked = false;
      this.rightTool = 'dissector';
      this.rightActive = false;
      this.jawAngle = 0;
      this.toolDepth = 2.0;

      this.scopeTilt = 0;
      this.scopeZoom = 1.0;
      this.lampIntensity = 90;

      // Neurosurgical Right Pterional Craniotomy Field:
      // Superior Sagittal Sinus & Venous Lakes lie superior-medial at (-15, 11)
      // Unprotected Temporal Cortex Plunge Margin lies inferior-posterior at (14.5, -10.5)
      // Central Pterion Burr Hole & Craniotomy Window centered near (0, 0)
      this.anatomy = {
        sinusCenter: [-15.0, 11.0],
        cortexCenter: [14.5, -10.5],
        // Phase 2: Scalp & Pericranium Exposure over Pterion (3 sites)
        exposureSites: [
          { id: 'exp_incision', label: 'Retract right temporal scalp & split temporalis fascia', pos: [-4.5, 4.5], progress: 0, cleared: false },
          { id: 'exp_pterion', label: 'Elevate pericranium off pterion H-suture junction', pos: [0.5, 0.5], progress: 0, cleared: false },
          { id: 'exp_fracture', label: 'Expose linear temporal skull fracture crossing MMA groove', pos: [4.5, -3.5], progress: 0, cleared: false },
        ],
        // Phase 3: Controlled Perforator Burr Hole & Craniotomy Enlargement (3 concentric passes)
        burrSites: [
          { id: 'burr_outer', label: 'Perforator drill — outer cortical table & diploic bone at pterion', pos: [-1.5, 1.5], progress: 0, cleared: false },
          { id: 'burr_inner', label: 'Clutch-stop inner table penetration (epidural entry)', pos: [0.5, -0.5], progress: 0, cleared: false },
          { id: 'burr_enlarge', label: 'Kerrison rongeur widening of pterional craniotomy window', pos: [2.8, 1.8], progress: 0, cleared: false },
        ],
        // Phase 4: Frazier Suction Epidural Clot Evacuation (3 hematoma quadrants)
        clotSites: [
          { id: 'clot_ant', label: 'Evacuate anterior-inferior temporal epidural clot', pos: [-4.0, -3.0], progress: 0, cleared: false },
          { id: 'clot_mid', label: 'Evacuate central lentiform hematoma mass off dura', pos: [0.0, 0.0], progress: 0, cleared: false },
          { id: 'clot_post', label: 'Evacuate posterior-superior clot pocket with warm saline', pos: [4.0, 3.0], progress: 0, cleared: false },
        ],
        // Phase 5: Bipolar Coagulation of Lacerated Middle Meningeal Artery (3 sites)
        mmaSites: [
          { id: 'mma_main', label: 'Bipolar coagulate proximal MMA trunk at sphenoid ridge', pos: [-3.5, -1.5], coagulated: false },
          { id: 'mma_ant', label: 'Bipolar coagulate lacerated anterior frontal MMA branch', pos: [-0.5, 2.8], coagulated: false },
          { id: 'mma_post', label: 'Bipolar coagulate posterior parietal MMA bleeder', pos: [3.2, -1.0], coagulated: false },
        ],
        // Phase 6: 4-0 Nurolon Dural Tack-Up (Tenting) Sutures (3 sites)
        tackupSites: [
          { id: 'tack_sup', label: 'Superior craniotomy margin 4-0 Nurolon dural tack-up suture', pos: [-2.0, 6.5], placed: false },
          { id: 'tack_ant', label: 'Anterior pterional margin dural tenting suture', pos: [-6.5, -1.0], placed: false },
          { id: 'tack_inf', label: 'Inferior temporal margin dural tack-up suture', pos: [4.5, -5.5], placed: false },
        ],
      };

      this.cranialSafetyConfirmed = false;
      this.decompressionVerified = false;
      this.sinusInjury = false;
      this.corticalPlunge = false;
      this.bleed = null;
      this.poolMl = 0;
      this.smoke = 0;
      this.lastAlarm = null;
      this.ctReviewed = false;

      // Neuro-physiology state (Cushing's reflex when ICP elevated)
      this.icpMmHg = this.config.initialIcp;
      this.midlineShiftMm = this.config.initialShiftMm;
      this.clotVolumeMl = this.config.initialClotMl;
      this.pupilMm = this.config.initialPupilMm;

      const initSys = this.config.initialIcp >= 42 ? 192 : this.config.initialIcp >= 38 ? 184 : 174;
      const initDia = this.config.initialIcp >= 42 ? 104 : this.config.initialIcp >= 38 ? 100 : 96;
      const initHr = this.config.initialIcp >= 42 ? 48 : this.config.initialIcp >= 38 ? 52 : 56;
      const initMap = Math.round((initSys + 2 * initDia) / 3);

      this.vitals = {
        hr: initHr,
        sys: initSys,
        dia: initDia,
        map: initMap,
        rr: 10,
        spo2: 96.5,
        etco2: 33, // mild therapeutic hyperventilation target 32-35 mmHg
        insufflationMmHg: this.icpMmHg, // maps cleanly into Pressure HUD readout as ICP mmHg!
        icpMmHg: this.icpMmHg,
        cppMmHg: Math.max(20, initMap - this.icpMmHg),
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
        exposureCleared: 0,
        exposureTotal: this.anatomy.exposureSites.length,
        burrCleared: 0,
        burrTotal: this.anatomy.burrSites.length,
        clotCleared: 0,
        clotTotal: this.anatomy.clotSites.length,
        mmaCoagulated: 0,
        mmaTotal: this.anatomy.mmaSites.length,
        cranialSafetyConfirmed: false,
        tackupsPlaced: 0,
        tackupsTotal: this.anatomy.tackupSites.length,
        decompressionVerified: false,
        sinusInjury: false,
        corticalPlunge: false,
        finalIcpMmHg: this.icpMmHg,
        finalCppMmHg: this.vitals.cppMmHg,
        finalMidlineShiftMm: this.midlineShiftMm,
        clotRemainingMl: this.clotVolumeMl,
        eblMl: 0,
        activeBleed: false,
        bleedEpisodes: 0,
        bleedsControlled: 0,
        uncontrolledBleedSeconds: 0,
        offTargetActions: 0,
        wrongToolAttempts: 0,
        toolExchanges: 0,
        instrumentCollisions: 0,
        prematureTackupAttempts: 0,
        tractionSlips: 0,
        tractionTears: 0,
        tractionQualityRatio: 1,
      };

      this.logEvent('case_loaded', `Loaded ${this.config.label} (${this.config.patient.id}) — ICP ${this.icpMmHg} mmHg, Shift ${this.midlineShiftMm.toFixed(1)} mm`);
    }

    get elapsedSeconds() {
      return this.tick / 50;
    }

    get tractionOptimal() {
      return this.leftGrasping && dist2(this.leftTip, this.retractGoal) <= 9.0;
    }

    get cvsCriteria() {
      const burrOk = this.metrics.burrCleared === this.metrics.burrTotal;
      const clotOk = this.metrics.clotCleared === this.metrics.clotTotal;
      const mmaOk = this.metrics.mmaCoagulated === this.metrics.mmaTotal;
      const safeOk = !this.sinusInjury && !this.corticalPlunge;
      return {
        calotCleared: burrOk && clotOk,
        plateCleared: mmaOk,
        twoStructuresOnly: safeOk,
        allMet: burrOk && clotOk && mmaOk && safeOk,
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
        this.logEvent('ct_reviewed', 'Non-contrast Traumatic Head CT reviewed — biconvex temporal EDH & midline shift localized');
      }
    }

    toggleWhoCheck(id, checked) {
      if (!(id in this.whoChecks)) return;
      this.whoChecks[id] = Boolean(checked);
    }

    setWhoCheck(id, checked) {
      this.toggleWhoCheck(id, checked);
    }

    get whoComplete() {
      return Object.values(this.whoChecks).every(Boolean);
    }

    completeWhoTimeOut() {
      for (const k of Object.keys(this.whoChecks)) this.whoChecks[k] = true;
      this.metrics.whoTimeOutCompleted = true;
      if (this.phase === 'briefing') {
        this.phase = 'scalp_exposure';
        this.rightTool = 'dissector';
        this.logEvent('who_timeout_complete', 'Neurotrauma WHO Time-Out completed — right pterional scalp exposure begun');
        this._recordVital();
        this._recordReplayFrame();
      }
      return true;
    }

    selectTool(toolId) {
      if (!CRANIOTOMY_TOOLS.some((t) => t.id === toolId)) return false;
      if (this.rightTool !== toolId) {
        this.rightTool = toolId;
        this.rightActive = false;
        this.metrics.toolExchanges++;
        this.logEvent('tool_change', `Selected ${CRANIOTOMY_TOOLS.find((t) => t.id === toolId).name}`, { tool: toolId });
      }
      return true;
    }

    setJawAngle(deg) {
      this.jawAngle = clamp(Math.round(Number(deg) || 0), -45, 45);
    }

    setScope(tilt, zoom) {
      if (Number.isFinite(tilt)) this.scopeTilt = clamp(tilt, -25, 25);
      if (Number.isFinite(zoom)) this.scopeZoom = clamp(zoom, 0.85, 1.65);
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
      this.logEvent('left_grasp', this.leftGrasping ? 'Locked Weitlaner scalp/temporalis retractor' : 'Released Weitlaner retractor');
    }

    setLeftHand(x, y, grasping = this.leftGrasping) {
      this.moveLeft(x, y);
      if (grasping !== this.leftGrasping) {
        this.leftGrasping = !!grasping;
        if (!this.leftGrasping && this.leftLocked) this.leftLocked = false;
      }
    }

    autoRetractOptimal() {
      this.leftTip[0] = this.retractGoal[0];
      this.leftTip[1] = this.retractGoal[1];
      this.leftGrasping = true;
      this.leftLocked = true;
      this.logEvent('retraction_set', 'Self-retaining Weitlaner retractor locked exposing right pterion');
      return true;
    }

    autoPositionRetractor() {
      return this.autoRetractOptimal();
    }

    setRightHand(x, y, active = this.rightActive) {
      this.moveRight(x, y);
      this.rightActive = !!active;
    }

    confirmCVS() {
      return this.confirmCranialSafety();
    }

    confirmCranialSafety() {
      if (!this.cvsCriteria.allMet) {
        const msg = 'Complete burr hole craniotomy, evacuate EDH clot (3/3) & bipolar-coagulate all 3 MMA branches first.';
        this.lastAlarm = { level: 'warn', text: msg };
        this.logEvent('cranial_safety_rejected', msg);
        return false;
      }
      if (!this.cranialSafetyConfirmed) {
        this.cranialSafetyConfirmed = true;
        this.metrics.cranialSafetyConfirmed = true;
        if (this.phase === 'mma_hemostasis') this.phase = 'tackup_closure';
        this.lastAlarm = { level: 'ok', text: 'Cranial Hemostasis Safety View confirmed ✓ — place 3 dural tack-up sutures [5]!' };
        this.logEvent('cranial_safety_confirmed', 'Cranial Hemostasis Safety View confirmed — clot evacuated, MMA coagulated, dura & sinus intact');
      }
      return true;
    }

    verifyDecompression() {
      if (this.phase !== 'tackup_closure' || this.metrics.tackupsPlaced < this.metrics.tackupsTotal) {
        this.lastAlarm = { level: 'warn', text: 'Place all 3 dural tack-up sutures before final ICP decompression & hemostasis sign-off.' };
        return false;
      }
      if (this.bleed && !this.bleed.controlled) {
        this.lastAlarm = { level: 'high', text: 'Control active cranial hemorrhage before verifying intracranial decompression.' };
        return false;
      }
      this.decompressionVerified = true;
      this.metrics.decompressionVerified = true;
      this.icpMmHg = Math.min(this.icpMmHg, 11.5);
      this.midlineShiftMm = Math.min(this.midlineShiftMm, 1.0);
      this.pupilMm = 3.0;
      this.vitals.icpMmHg = Number(this.icpMmHg.toFixed(1));
      this.vitals.insufflationMmHg = Math.round(this.icpMmHg);
      this.vitals.cppMmHg = Math.max(60, Math.round(this.vitals.map - this.icpMmHg));
      this.metrics.finalIcpMmHg = this.vitals.icpMmHg;
      this.metrics.finalCppMmHg = this.vitals.cppMmHg;
      this.metrics.finalMidlineShiftMm = Number(this.midlineShiftMm.toFixed(1));
      this.lastAlarm = { level: 'ok', text: `ICP Decompression Verified ✓ (ICP ${this.vitals.icpMmHg} mmHg · CPP ${this.vitals.cppMmHg} mmHg · Pupil 3 mm reactive)` };
      this.logEvent('icp_decompression_verified', `Decompression verified: ICP ${this.vitals.icpMmHg} mmHg, CPP ${this.vitals.cppMmHg} mmHg, pupil 3.0 mm reactive`);
      return true;
    }

    triggerArterialBleed(origin = 'Lacerated Middle Meningeal Artery trunk hemorrhage') {
      if (this.bleed && !this.bleed.controlled) return;
      this.bleed = {
        pos: [-3.5, -1.5],
        source: 'mma_vessel',
        origin,
        rateMlPerSec: 11.0,
        pressureHoldTicks: 0,
        requiredTicks: 30,
        controlled: false,
      };
      this.metrics.activeBleed = true;
      this.metrics.bleedEpisodes++;
      this.lastAlarm = { level: 'high', text: `CRANIAL HEMORRHAGE: ${origin} — coagulate with Bipolar (4) or tamponade with Bone Wax/Gelfoam (6)!` };
      this.logEvent('bleed_onset', origin);
    }

    _resolveBleed(method) {
      if (!this.bleed || this.bleed.controlled) return;
      this.bleed.controlled = true;
      this.metrics.activeBleed = false;
      this.metrics.bleedsControlled++;
      this.lastAlarm = { level: 'ok', text: `Cranial hemorrhage controlled via ${method} ✓` };
      this.logEvent('bleed_controlled', `Cranial hemorrhage controlled via ${method}`);
    }

    performDiscreteAction() {
      if (this.paused || this.completed || this.phase === 'briefing') return { ok: false, reason: 'inactive' };
      const p = this.rightTip;

      // Hazard zone checks on discrete actions (bipolar/driver)
      if (dist2(p, this.anatomy.sinusCenter) <= this.config.sinusDangerRadius) {
        if (!this.sinusInjury) {
          this.sinusInjury = true;
          this.metrics.sinusInjury = true;
          this.lastAlarm = { level: 'high', text: 'CRITICAL SAFETY EVENT: Superior Sagittal Sinus laceration! Immediate Gelfoam tamponade required!' };
          this.logEvent('sinus_injury', 'Superior Sagittal Sinus venous laceration');
          this.triggerArterialBleed('Superior Sagittal Sinus laceration');
        }
        return { ok: false, reason: 'sinus_injury' };
      }

      if (this.rightTool === 'clipper') {
        // Control active MMA bleed with bipolar forceps
        if (this.bleed && !this.bleed.controlled && dist2(p, this.bleed.pos) <= 4.5) {
          this._resolveBleed('Bipolar coagulation');
          return { ok: true, action: 'bleed_coagulated' };
        }
        if (this.phase === 'mma_hemostasis') {
          for (const site of this.anatomy.mmaSites) {
            if (!site.coagulated && dist2(p, site.pos) <= 4.2) {
              site.coagulated = true;
              this.metrics.mmaCoagulated = this.anatomy.mmaSites.filter((s) => s.coagulated).length;
              this.smoke = clamp(this.smoke + 0.14, 0, 1);
              this.logEvent('mma_coagulated', `Coagulated ${site.label}`, { zone: site.id });
              return { ok: true, action: 'mma_coagulated', zone: site.id };
            }
          }
          this.metrics.offTargetActions++;
          this.lastAlarm = { level: 'warn', text: 'Position Bipolar Forceps directly over a bleeding Middle Meningeal Artery branch.' };
          return { ok: false, reason: 'off_target' };
        }
        this.metrics.wrongToolAttempts++;
        this.lastAlarm = { level: 'warn', text: 'Complete epidural clot evacuation before bipolar MMA coagulation.' };
        return { ok: false, reason: 'wrong_phase' };
      }

      if (this.rightTool === 'shears') {
        if (!this.cranialSafetyConfirmed) {
          this.metrics.prematureTackupAttempts++;
          this.lastAlarm = { level: 'high', text: 'SAFETY STOP: Confirm Cranial Hemostasis Safety View before placing dural tack-up sutures!' };
          this.logEvent('premature_tackup_blocked', 'Blocked dural tack-up sutures prior to Cranial Hemostasis Safety View');
          return { ok: false, reason: 'safety_unconfirmed' };
        }
        if (this.phase === 'tackup_closure') {
          for (const site of this.anatomy.tackupSites) {
            if (!site.placed && dist2(p, site.pos) <= 4.5) {
              site.placed = true;
              this.metrics.tackupsPlaced = this.anatomy.tackupSites.filter((s) => s.placed).length;
              this.logEvent('dural_tackup_placed', `Placed ${site.label}`, { zone: site.id });
              return { ok: true, action: 'dural_tackup_placed', zone: site.id };
            }
          }
          this.metrics.offTargetActions++;
          this.lastAlarm = { level: 'warn', text: 'Place 4-0 Nurolon dural tack-up sutures along the 3 craniotomy margin holes.' };
          return { ok: false, reason: 'off_target' };
        }
        this.metrics.wrongToolAttempts++;
        this.lastAlarm = { level: 'warn', text: '4-0 Nurolon Driver is used during Dural Tack-Up Closure after MMA hemostasis.' };
        return { ok: false, reason: 'wrong_phase' };
      }

      this.metrics.wrongToolAttempts++;
      this.lastAlarm = { level: 'warn', text: 'Use Hold-Action for Periosteal Elevator (1), Perforator Drill (2), Frazier Suction (3), or Bone Wax (6).' };
      return { ok: false, reason: 'wrong_tool' };
    }

    _checkExposureDone() {
      if (this.phase === 'scalp_exposure' && this.metrics.exposureCleared === this.metrics.exposureTotal) {
        this.phase = 'burr_craniotomy';
        this.lastAlarm = { level: 'ok', text: 'Pterion exposed ✓ — switch to Perforator Drill [2] for controlled burr hole craniotomy!' };
        this.logEvent('phase_advance', 'Pterion bone & fracture exposed — proceed to Perforator Burr Hole Craniotomy');
      }
    }

    _checkBurrDone() {
      if (this.phase === 'burr_craniotomy' && this.metrics.burrCleared === this.metrics.burrTotal) {
        this.phase = 'clot_evacuation';
        // Initial bony decompression relieves ~25% of intracranial hypertension immediately
        this.icpMmHg = Math.max(20, this.icpMmHg - 8);
        this.lastAlarm = { level: 'ok', text: `Burr hole open — ICP ${this.icpMmHg.toFixed(0)} mmHg! Switch to Frazier Suction [3] to evacuate EDH clot!` };
        this.logEvent('craniotomy_decompressed', `Pterional burr hole craniotomy open — acute decompression (ICP ${this.icpMmHg.toFixed(0)} mmHg)`);
      }
    }

    _checkClotDone() {
      if (this.phase === 'clot_evacuation' && this.metrics.clotCleared === this.metrics.clotTotal) {
        this.phase = 'mma_hemostasis';
        this.clotVolumeMl = 0;
        this.midlineShiftMm = 1.4;
        this.icpMmHg = 13.5;
        this.pupilMm = 3.5;
        this.metrics.clotRemainingMl = 0;
        this.metrics.finalMidlineShiftMm = 1.4;
        this.metrics.finalIcpMmHg = 13.5;
        this.lastAlarm = { level: 'ok', text: 'EDH Clot Evacuated ✓ (ICP 13.5 mmHg) — use Bipolar Forceps [4] on all 3 MMA bleeders!' };
        this.logEvent('clot_evacuated', 'Biconvex epidural hematoma evacuated — dura re-expanding, proceed to bipolar MMA hemostasis');
      }
    }

    step() {
      if (this.paused || this.completed || this.phase === 'briefing') return;
      this.tick++;

      const p = this.rightTip;
      if (dist2(this.leftTip, p) < 2.1 && this.rightActive) {
        if (this.tick % 25 === 0) this.metrics.instrumentCollisions++;
      }

      if (this.phase === 'scalp_exposure' || this.phase === 'burr_craniotomy') {
        this.tractionTotalTicks++;
        if (this.tractionOptimal) this.tractionGoodTicks++;
        this.metrics.tractionQualityRatio = Number(
          (this.tractionGoodTicks / Math.max(1, this.tractionTotalTicks)).toFixed(3)
        );
      }

      if (this.rightActive) {
        // Check Superior Sagittal Sinus & Temporal Cortex plunge hazard zones during active instrument use
        if (this.rightTool === 'hook' || this.rightTool === 'dissector') {
          if (dist2(p, this.anatomy.sinusCenter) <= this.config.sinusDangerRadius) {
            if (!this.sinusInjury) {
              this.sinusInjury = true;
              this.metrics.sinusInjury = true;
              this.lastAlarm = { level: 'high', text: 'CRITICAL SAFETY EVENT: Superior Sagittal Sinus laceration! Pack immediately with Gelfoam (6)!' };
              this.logEvent('sinus_injury', 'Superior Sagittal Sinus lacerated by drill/elevator');
              this.triggerArterialBleed('Superior Sagittal Sinus venous tear');
            }
          }
          if (this.rightTool === 'hook' && dist2(p, this.anatomy.cortexCenter) <= this.config.cortexDangerRadius) {
            if (!this.corticalPlunge) {
              this.corticalPlunge = true;
              this.metrics.corticalPlunge = true;
              this.lastAlarm = { level: 'high', text: 'CRITICAL SAFETY EVENT: Perforator drill plunge into temporal cortex!' };
              this.logEvent('cortical_plunge', 'Uncontrolled drill plunge injuring temporal dura & cortex');
              this.triggerArterialBleed('Cortical pial vessel injury from drill plunge');
            }
          }
        }

        if (this.rightTool === 'dissector' && this.phase === 'scalp_exposure') {
          const factor = this.tractionOptimal ? 1.0 : 0.45;
          for (const site of this.anatomy.exposureSites) {
            if (site.cleared) continue;
            if (dist2(p, site.pos) <= 4.3) {
              site.progress = clamp(site.progress + 0.068 * factor, 0, 1);
              if (site.progress >= 1) {
                site.cleared = true;
                this.metrics.exposureCleared = this.anatomy.exposureSites.filter((s) => s.cleared).length;
                this.logEvent('pterion_exposed', `Completed ${site.label}`, { zone: site.id });
                this._checkExposureDone();
              }
              break;
            }
          }
        } else if (this.rightTool === 'hook' && this.phase === 'burr_craniotomy') {
          for (const site of this.anatomy.burrSites) {
            if (site.cleared) continue;
            if (dist2(p, site.pos) <= 4.2) {
              site.progress = clamp(site.progress + 0.056 / this.config.boneDensity, 0, 1);
              if (site.progress >= 1) {
                site.cleared = true;
                this.metrics.burrCleared = this.anatomy.burrSites.filter((s) => s.cleared).length;
                this.logEvent('burr_pass_complete', `Completed ${site.label}`, { zone: site.id });
                this._checkBurrDone();
              }
              break;
            }
          }
        } else if (this.rightTool === 'suction') {
          this.poolMl = Math.max(0, this.poolMl - 1.1);
          this.smoke = Math.max(0, this.smoke - 0.04);
          if (this.phase === 'clot_evacuation') {
            for (const site of this.anatomy.clotSites) {
              if (site.cleared) continue;
              if (dist2(p, site.pos) <= 4.5) {
                site.progress = clamp(site.progress + 0.062, 0, 1);
                // Smooth real-time intracranial decompression as clot is aspirated
                const totalFrac =
                  this.anatomy.clotSites.reduce((a, s) => a + s.progress, 0) / this.anatomy.clotSites.length;
                this.clotVolumeMl = Number((this.config.initialClotMl * (1 - totalFrac)).toFixed(1));
                this.midlineShiftMm = Number((1.4 + (this.config.initialShiftMm - 1.4) * (1 - totalFrac)).toFixed(1));
                this.icpMmHg = Number((13.5 + (this.config.initialIcp - 8 - 13.5) * (1 - totalFrac)).toFixed(1));
                this.pupilMm = Number((3.5 + (this.config.initialPupilMm - 3.5) * (1 - totalFrac)).toFixed(1));
                this.metrics.clotRemainingMl = this.clotVolumeMl;
                this.metrics.finalMidlineShiftMm = this.midlineShiftMm;
                this.metrics.finalIcpMmHg = this.icpMmHg;
                if (site.progress >= 1) {
                  site.cleared = true;
                  this.metrics.clotCleared = this.anatomy.clotSites.filter((s) => s.cleared).length;
                  this.logEvent('clot_quadrant_cleared', `Completed ${site.label}`, { zone: site.id });
                  this._checkClotDone();
                }
                break;
              }
            }
          }
        } else if (this.rightTool === 'pad') {
          if (this.bleed && !this.bleed.controlled && dist2(p, this.bleed.pos) <= 5.2) {
            this.bleed.pressureHoldTicks++;
            if (this.bleed.pressureHoldTicks >= this.bleed.requiredTicks) {
              this._resolveBleed('Bone Wax & Gelfoam hemostatic tamponade');
            }
          }
        }
      } else {
        this.smoke = Math.max(0, this.smoke - 0.004);
      }

      if (this.bleed && !this.bleed.controlled) {
        const dt = 0.02;
        const holding = this.rightActive && this.rightTool === 'pad' && dist2(p, this.bleed.pos) <= 5.2;
        const loss = this.bleed.rateMlPerSec * (holding ? 0.14 : 1.0) * dt;
        this.vitals.eblMl += loss;
        this.poolMl = clamp(this.poolMl + loss * 0.8, 0, 140);
        this.bleedActiveTicks++;
        this.metrics.uncontrolledBleedSeconds = Number((this.bleedActiveTicks / 50).toFixed(2));
        this.metrics.eblMl = Number(this.vitals.eblMl.toFixed(1));
      }

      // Live Neuro-Physiology: Cushing's Reflex (HTN + Bradycardia when ICP > 22 mmHg) & CPP tracking
      if (this.engineSource !== 'PULSE') {
        const icpExcess = clamp((this.icpMmHg - 15) / 30, 0, 1.2);
        const lossFactor = clamp(this.vitals.eblMl / 600, 0, 1);
        const surge = this.bleed && !this.bleed.controlled ? 1 : 0;

        // Cushing's reflex pushes BP up & HR down during un-evacuated EDH, normalizing smoothly once decompressed!
        const targetHr = 74 - 24 * icpExcess + 36 * lossFactor + 10 * surge;
        const targetSys = 124 + 62 * icpExcess - 36 * lossFactor - 6 * surge;
        const targetDia = 76 + 26 * icpExcess - 18 * lossFactor - 3 * surge;
        const targetRr = 14 - 4 * icpExcess + 5 * lossFactor;
        const targetSpo2 = clamp(99.0 - 2.2 * icpExcess - 2.8 * lossFactor, 86, 100);

        this.vitals.hr += (targetHr - this.vitals.hr) * 0.04;
        this.vitals.sys += (targetSys - this.vitals.sys) * 0.04;
        this.vitals.dia += (targetDia - this.vitals.dia) * 0.04;
        this.vitals.map = Math.round((this.vitals.sys + 2 * this.vitals.dia) / 3);
        this.vitals.rr += (targetRr - this.vitals.rr) * 0.04;
        this.vitals.spo2 += (targetSpo2 - this.vitals.spo2) * 0.04;
        this.vitals.icpMmHg = Number(this.icpMmHg.toFixed(1));
        this.vitals.insufflationMmHg = Math.round(this.icpMmHg);
        this.vitals.cppMmHg = Math.max(15, Math.round(this.vitals.map - this.icpMmHg));
        this.metrics.finalIcpMmHg = this.vitals.icpMmHg;
        this.metrics.finalCppMmHg = this.vitals.cppMmHg;
      }

      if (this.tick % 25 === 0) this._recordVital();
      if (this.tick % 10 === 0) this._recordReplayFrame();
    }

    get readyToFinish() {
      return (
        this.phase === 'tackup_closure' &&
        this.metrics.cranialSafetyConfirmed &&
        this.metrics.tackupsPlaced === this.metrics.tackupsTotal &&
        this.metrics.decompressionVerified &&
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
        this.logEvent(
          'operation_complete',
          `Burr Hole Craniotomy complete: EDH evacuated, MMA coagulated, 3/3 dural tack-ups placed, ICP ${this.vitals.icpMmHg} mmHg / CPP ${this.vitals.cppMmHg} mmHg`
        );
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
        icpMmHg: Number(this.icpMmHg.toFixed(1)),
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
        version: '6.8.0',
        procedureType: 'craniotomy',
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
    CRANIOTOMY_CASES,
    CRANIOTOMY_WHO_ITEMS,
    CRANIOTOMY_TOOLS,
    CraniotomyCase,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.OmegaCraniotomy = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
