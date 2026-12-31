// Cardiothoracic Surgery — Off-Pump Coronary Artery Bypass Grafting (LIMA-to-LAD) Engine (50 Hz)
// Models median sternotomy exposure, Octopus beating-heart myocardial stabilizer, pedicled LIMA
// graft preparation, epicardial LAD dissection, Left Ventricular free-wall & Phrenic nerve protection,
// proximal silastic snare & longitudinal LAD arteriotomy, CO2 blower-mister / intracoronary shunt,
// LIMA Free-Flow & LAD Arteriotomy Safety View, 6-bite running 8-0 Prolene anastomosis,
// Transit-Time Flowmetry (TTFM mL/min & PI) verification & 5 Hz kinematic replay.
(function (root) {
  'use strict';

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const dist2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  const CABG_CASES = {
    proximal_lad_stenosis: {
      id: 'proximal_lad_stenosis',
      label: '90% Proximal LAD Stenosis (Off-Pump LIMA-to-LAD)',
      difficulty: 'Standard',
      patient: {
        id: 'SIM-CT-1201',
        ageSex: '62M',
        bmi: 27.2,
        asa: 'ASA III',
        presentation: 'CCS Class III exertional angina; coronary angiogram shows critical 90% proximal LAD stenosis with preserved LVEF 55%.',
        ultrasound: 'Coronary Angiogram (LAO Cranial): 90% focal proximal LAD narrowing, good 2.2 mm distal target & patent LIMA conduit.',
        labs: { wbc: '7.4 K/µL', hb: '13.4 g/dL', tBili: '0.6 mg/dL', alp: '78 U/L', inr: '1.0' },
        allergies: 'NKDA',
      },
      lvDangerRadius: 5.0,
      phrenicDangerRadius: 5.0,
      initialStElevMm: 1.8,
      calcificationFactor: 1.0,
    },
    left_main_triple_vessel: {
      id: 'left_main_triple_vessel',
      label: 'Critical 80% Distal Left Main + LAD Disease (EF 42%)',
      difficulty: 'Intermediate',
      patient: {
        id: 'SIM-CT-1244',
        ageSex: '68M',
        bmi: 28.9,
        asa: 'ASA IV',
        presentation: 'NSTEMI with critical 80% distal Left Main & proximal LAD disease, LVEF 42%, dynamic anterior ST elevation (2.6 mm).',
        ultrasound: 'Coronary Angiogram: High-grade distal LM bifurcation disease; immediate LIMA-to-LAD revascularization indicated.',
        labs: { wbc: '9.8 K/µL', hb: '12.1 g/dL', tBili: '0.8 mg/dL', alp: '84 U/L', inr: '1.1' },
        allergies: 'Aspirin (desensitized)',
      },
      lvDangerRadius: 5.4,
      phrenicDangerRadius: 5.3,
      initialStElevMm: 2.6,
      calcificationFactor: 1.15,
    },
    calcified_intramyocardial_lad: {
      id: 'calcified_intramyocardial_lad',
      label: 'Diffuse Calcified Intramyocardial LAD (Diabetic 1.6 mm Target)',
      difficulty: 'Advanced',
      patient: {
        id: 'SIM-CT-1290',
        ageSex: '71F',
        bmi: 30.1,
        asa: 'ASA IV',
        presentation: 'Insulin-dependent diabetic with diffuse calcified, intramyocardial mid-LAD occlusion; delicate epicardial unroofing required.',
        ultrasound: 'Coronary Angiogram: Calcified 1.6 mm intramyocardial LAD target closely bounded by 1st diagonal & LV free wall.',
        labs: { wbc: '8.1 K/µL', hb: '11.5 g/dL', tBili: '0.7 mg/dL', alp: '92 U/L', inr: '1.0' },
        allergies: 'Contrast Dye (premed)',
      },
      lvDangerRadius: 5.9,
      phrenicDangerRadius: 5.6,
      initialStElevMm: 2.2,
      calcificationFactor: 1.32,
    },
  };

  const CABG_WHO_ITEMS = [
    { id: 'identity', label: 'Patient identity, CABG consent, coronary angiogram target (LAD) & blood bank crossmatch confirmed' },
    { id: 'heparin_act', label: 'Systemic IV Heparin administered (ACT > 300 s), TEE probe placed & cardiopulmonary bypass standby ready' },
    { id: 'stabilizer', label: 'Octopus beating-heart tissue stabilizer, silastic snare, CO2 blower-mister & intracoronary shunts ready' },
    { id: 'hazards', label: 'Left ventricular free-wall myocardium, diagonal branches & left phrenic nerve/LIMA pedicle boundaries briefed' },
    { id: 'micro_suture', label: 'Castaneda micro-driver, 8-0 Prolene double-armed sutures, Potts micro-scissors & TTFM flow probe calibrated' },
  ];

  const CABG_TOOLS = [
    { id: 'dissector', name: 'Micro-Dissector / Beaver', key: '1', hint: 'Expose anterior LAD epicardial groove & prepare pedicled LIMA bevel (3/3) clear of LV free wall' },
    { id: 'hook', name: 'Potts Micro-Scis & Snare', key: '2', hint: 'Place proximal silastic snare & create 6 mm longitudinal LAD arteriotomy (3/3)' },
    { id: 'suction', name: 'CO₂ Blower / IC Shunt', key: '3', hint: 'Clear epicardial micro-bleeding & seat intracoronary shunt across arteriotomy (3/3)' },
    { id: 'clipper', name: '8-0 Prolene Castaneda', key: '4', hint: 'Place 6 running-parachute 8-0 Prolene LIMA-to-LAD anastomotic bites after Safety View' },
    { id: 'shears', name: 'TTFM Flow Probe / Trim', key: '5', hint: 'Measure Transit-Time Flowmetry (mL/min & PI) over distal LIMA-LAD graft & trim suture' },
    { id: 'pad', name: 'Surgicel / Epicard. Pack', key: '6', hint: 'Tamponade active epicardial or coronary anastomotic bleeding with Surgicel compression' },
  ];

  class CabgCase {
    constructor(caseId = 'proximal_lad_stenosis', options = {}) {
      this.procedureType = 'cabg';
      this.procedureTitle = 'Off-Pump CABG (LIMA-to-LAD Anastomosis)';
      this.config = CABG_CASES[caseId] || CABG_CASES.proximal_lad_stenosis;
      this.caseId = this.config.id;
      this.engineSource = options.livePulse ? 'PULSE' : 'SYNTHETIC';
      this.tick = 0;
      this.paused = false;
      this.completed = false;

      // Phases: briefing -> epicardial_exposure -> lad_arteriotomy -> shunt_prep -> lima_anastomosis -> ttfm_verify -> complete
      this.phase = 'briefing';

      this.whoChecks = {};
      for (const item of CABG_WHO_ITEMS) this.whoChecks[item.id] = false;

      // Left hand locks Octopus suction tissue stabilizer pods flanking the mid-LAD at (-7.5, 2.0)
      this.retractGoal = [-7.5, 2.0];
      this.leftTip = [-16, -10];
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

      // Sternotomy Anterior Cardiac Orientation:
      // Mid-LAD courses vertically/diagonally down the interventricular groove from (-2, 11) -> (0, 0) -> (2, -11)
      // Pedicled LIMA sweeps in from Left-Superior (-14, 12) toward mid-LAD target (0, 0)
      // Left Ventricular Free Wall & 1st Diagonal Branch danger zone sits right-lateral at (13.5, -2.0)
      // Left Phrenic Nerve / LIMA Pedicle Avulsion danger zone sits superior-left at (-14.5, 9.5)
      this.anatomy = {
        lvFreeWallCenter: [13.5, -2.0],
        phrenicPedicleCenter: [-14.5, 9.5],
        // Phase 2: Epicardial LAD Unroofing & LIMA Bevel Prep (3 sites)
        epicardialSites: [
          { id: 'epi_prox', label: 'Unroof proximal mid-LAD epicardial fat pad', pos: [-1.0, 5.0], progress: 0, cleared: false },
          { id: 'epi_mid', label: 'Expose anterior LAD adventitial target window', pos: [0.0, 0.0], progress: 0, cleared: false },
          { id: 'epi_dist', label: 'Clear distal LAD epicardium & bevel LIMA graft tip', pos: [1.0, -5.0], progress: 0, cleared: false },
        ],
        // Phase 3: Proximal Silastic Snare & 6 mm Longitudinal LAD Arteriotomy (3 sites)
        arteriotomySites: [
          { id: 'art_snare', label: 'Seat atraumatic proximal LAD silastic vessel snare', pos: [-1.2, 6.2], progress: 0, cleared: false },
          { id: 'art_incise', label: 'Beaver blade anterior LAD arteriotomy entry', pos: [0.0, 0.8], progress: 0, cleared: false },
          { id: 'art_potts', label: 'Extend 6 mm longitudinal arteriotomy with Potts scissors', pos: [0.5, -3.2], progress: 0, cleared: false },
        ],
        // Phase 4: CO2 Blower-Mister & Intracoronary Shunt Insertion (3 sites)
        shuntSites: [
          { id: 'shunt_blow', label: 'CO2 blower-mister clearance of LAD arteriotomy lumen', pos: [0.0, 0.5], progress: 0, cleared: false },
          { id: 'shunt_prox', label: 'Advance proximal intracoronary shunt limb into LAD', pos: [-0.6, 3.2], progress: 0, cleared: false },
          { id: 'shunt_dist', label: 'Seat distal intracoronary shunt limb for beating perfusion', pos: [0.6, -2.8], progress: 0, cleared: false },
        ],
        // Phase 5: 6-Bite Running 8-0 Prolene LIMA-to-LAD Parachute Anastomosis
        anastomosisSites: [
          { id: 'prol_heel', label: '8-0 Prolene LIMA-to-LAD heel parachute anchor', pos: [-0.8, 3.2], placed: false },
          { id: 'prol_lat1', label: '8-0 Prolene proximal lateral wall bite', pos: [2.0, 1.4], placed: false },
          { id: 'prol_lat2', label: '8-0 Prolene distal lateral wall bite', pos: [2.2, -1.4], placed: false },
          { id: 'prol_toe', label: '8-0 Prolene distal LAD toe-apex precision bite (intima-to-intima)', pos: [0.8, -3.4], placed: false },
          { id: 'prol_med2', label: '8-0 Prolene distal medial wall running bite', pos: [-1.8, -1.2], placed: false },
          { id: 'prol_med1', label: '8-0 Prolene proximal medial wall closing tie', pos: [-1.8, 1.6], placed: false },
        ],
      };

      this.limaSafeConfirmed = false;
      this.ttfmVerified = false;
      this.graftFlowMlMin = 0;
      this.graftPi = 0;
      this.stElevMm = this.config.initialStElevMm;
      this.lvWallInjury = false;
      this.phrenicInjury = false;
      this.bleed = null;
      this.poolMl = 0;
      this.smoke = 0;
      this.lastAlarm = null;
      this.ctReviewed = false;

      // Beating-Heart Cardiac Physiology
      this.vitals = {
        hr: this.caseId === 'left_main_triple_vessel' ? 86 : 72,
        sys: this.caseId === 'left_main_triple_vessel' ? 104 : 114,
        dia: this.caseId === 'left_main_triple_vessel' ? 62 : 68,
        map: this.caseId === 'left_main_triple_vessel' ? 76 : 83,
        rr: 14,
        spo2: 99.0,
        etco2: 35,
        insufflationMmHg: 0,
        eblMl: 45,
      };
      this.vitalHistory = [];
      this.replayFrames = [];
      this.events = [];
      this.bleedActiveTicks = 0;
      this.tractionGoodTicks = 0;
      this.tractionTotalTicks = 0;

      this.metrics = {
        whoTimeOutCompleted: false,
        epicardialCleared: 0,
        epicardialTotal: this.anatomy.epicardialSites.length,
        arteriotomyCleared: 0,
        arteriotomyTotal: this.anatomy.arteriotomySites.length,
        shuntCleared: 0,
        shuntTotal: this.anatomy.shuntSites.length,
        limaSafeConfirmed: false,
        anastomosisPlaced: 0,
        anastomosisTotal: this.anatomy.anastomosisSites.length,
        ttfmVerified: false,
        graftFlowMlMin: 0,
        graftPi: 0,
        finalStElevMm: this.stElevMm,
        lvWallInjury: false,
        phrenicInjury: false,
        eblMl: this.vitals.eblMl,
        activeBleed: false,
        bleedEpisodes: 0,
        bleedsControlled: 0,
        uncontrolledBleedSeconds: 0,
        offTargetActions: 0,
        wrongToolAttempts: 0,
        toolExchanges: 0,
        instrumentCollisions: 0,
        prematureAnastomosisAttempts: 0,
        tractionSlips: 0,
        tractionTears: 0,
        tractionQualityRatio: 1,
      };

      this.logEvent('case_loaded', `Loaded ${this.config.label} (${this.config.patient.id}) — Anterior ST +${this.stElevMm} mm`);
    }

    get elapsedSeconds() {
      return this.tick / 50;
    }

    get tractionOptimal() {
      return this.leftGrasping && dist2(this.leftTip, this.retractGoal) <= 9.0;
    }

    get cvsCriteria() {
      const epiOk = this.metrics.epicardialCleared === this.metrics.epicardialTotal;
      const artOk = this.metrics.arteriotomyCleared === this.metrics.arteriotomyTotal && this.metrics.shuntCleared === this.metrics.shuntTotal;
      const safeOk = !this.lvWallInjury && !this.phrenicInjury;
      return {
        calotCleared: epiOk,
        plateCleared: artOk,
        twoStructuresOnly: safeOk,
        allMet: epiOk && artOk && safeOk,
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
        this.logEvent('ct_reviewed', 'Coronary angiogram reviewed — proximal LAD stenosis & distal target mapped');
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
        this.phase = 'epicardial_exposure';
        this.rightTool = 'dissector';
        this.logEvent('who_timeout_complete', 'Cardiothoracic WHO Time-Out complete (ACT > 300 s) — lock Octopus stabilizer & expose LAD');
        this._recordVital();
        this._recordReplayFrame();
      }
      return true;
    }

    selectTool(toolId) {
      if (!CABG_TOOLS.some((t) => t.id === toolId)) return false;
      if (this.rightTool !== toolId) {
        this.rightTool = toolId;
        this.rightActive = false;
        this.metrics.toolExchanges++;
        this.logEvent('tool_change', `Selected ${CABG_TOOLS.find((t) => t.id === toolId).name}`, { tool: toolId });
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
      this.logEvent('left_grasp', this.leftGrasping ? 'Engaged Octopus beating-heart myocardial suction stabilizer' : 'Released Octopus stabilizer');
    }

    autoRetractOptimal() {
      this.leftTip = [this.retractGoal[0], this.retractGoal[1]];
      this.leftGrasping = true;
      this.leftLocked = true;
      this.logEvent('retraction_set', 'Octopus beating-heart suction stabilizer locked cleanly flanking mid-LAD');
      return true;
    }

    confirmCVS() {
      if (!this.cvsCriteria.allMet) {
        this.lastAlarm = { level: 'warn', text: 'Complete epicardial LAD exposure (3/3), arteriotomy (3/3) & intracoronary shunt (3/3) first!' };
        return false;
      }
      if (!this.limaSafeConfirmed) {
        this.limaSafeConfirmed = true;
        this.metrics.limaSafeConfirmed = true;
        if (this.phase === 'shunt_prep') this.phase = 'lima_anastomosis';
        this.lastAlarm = { level: 'ok', text: 'LIMA Free-Flow & LAD Arteriotomy Safety View confirmed ✓ — begin 6-bite 8-0 Prolene anastomosis [4]!' };
        this.logEvent('lima_safety_confirmed', 'Brisk pulsatile LIMA free-flow & clean intimal LAD arteriotomy confirmed');
      }
      return true;
    }

    verifyGraftFlow() {
      if (this.phase !== 'ttfm_verify') return false;
      if (this.bleed && !this.bleed.controlled) {
        this.lastAlarm = { level: 'high', text: 'Control active epicardial/anastomotic bleeding with Surgicel Pack [6] before TTFM sign-off!' };
        return false;
      }
      this.ttfmVerified = true;
      this.graftFlowMlMin = this.caseId === 'calcified_intramyocardial_lad' ? 42 : 54;
      this.graftPi = this.caseId === 'calcified_intramyocardial_lad' ? 1.8 : 1.4;
      this.stElevMm = 0.1;
      this.metrics.ttfmVerified = true;
      this.metrics.graftFlowMlMin = this.graftFlowMlMin;
      this.metrics.graftPi = this.graftPi;
      this.metrics.finalStElevMm = this.stElevMm;
      this.lastAlarm = {
        level: 'ok',
        text: `TTFM Graft Flow Verified ✓ — ${this.graftFlowMlMin} mL/min · PI ${this.graftPi} · Diastolic dominant · ST normalized!`,
      };
      this.logEvent('ttfm_flow_verified', `Transit-Time Flowmetry confirmed LIMA-to-LAD flow ${this.graftFlowMlMin} mL/min (PI ${this.graftPi}) & ST resolution`);
      return true;
    }

    triggerArterialBleed(origin = 'LIMA-to-LAD Anastomotic Heel Jet / Epicardial Branch Bleed') {
      if (this.bleed && !this.bleed.controlled) return;
      this.bleed = {
        pos: [1.5, 0.5],
        source: 'coronary_vessel',
        origin,
        rateMlPerSec: 13.5,
        pressureHoldTicks: 0,
        requiredTicks: 30,
        controlled: false,
      };
      this.metrics.activeBleed = true;
      this.metrics.bleedEpisodes++;
      this.lastAlarm = { level: 'high', text: `CORONARY HEMORRHAGE: ${origin} — apply Surgicel / Epicardial Pack [6]!` };
      this.logEvent('bleed_onset', origin);
    }

    _resolveBleed(method) {
      if (!this.bleed || this.bleed.controlled) return;
      this.bleed.controlled = true;
      this.metrics.activeBleed = false;
      this.metrics.bleedsControlled++;
      this.lastAlarm = { level: 'ok', text: `Epicardial hemostasis achieved via ${method} ✓` };
      this.logEvent('bleed_controlled', `Coronary hemostasis achieved via ${method}`);
    }

    performDiscreteAction() {
      if (this.paused || this.completed || this.phase === 'briefing') return { ok: false, reason: 'inactive' };
      const p = this.rightTip;

      if (dist2(p, this.anatomy.lvFreeWallCenter) <= this.config.lvDangerRadius) {
        if (!this.lvWallInjury) {
          this.lvWallInjury = true;
          this.metrics.lvWallInjury = true;
          this.lastAlarm = { level: 'high', text: 'CRITICAL SAFETY EVENT: Left Ventricular Free-Wall / Diagonal Branch Laceration!' };
          this.logEvent('lv_wall_injury', 'Iatrogenic laceration of LV free wall / 1st diagonal coronary artery');
          this.triggerArterialBleed('Left ventricular epicardial diagonal laceration');
        }
        return { ok: false, reason: 'lv_wall_injury' };
      }

      if (dist2(p, this.anatomy.phrenicPedicleCenter) <= this.config.phrenicDangerRadius) {
        if (!this.phrenicInjury) {
          this.phrenicInjury = true;
          this.metrics.phrenicInjury = true;
          this.lastAlarm = { level: 'high', text: 'CRITICAL SAFETY EVENT: Left Phrenic Nerve / LIMA Pedicle Thermal or Avulsion Injury!' };
          this.logEvent('phrenic_injury', 'Iatrogenic left phrenic nerve / LIMA pedicle injury');
        }
        return { ok: false, reason: 'phrenic_injury' };
      }

      if (this.rightTool === 'clipper') {
        if (!this.limaSafeConfirmed) {
          this.metrics.prematureAnastomosisAttempts++;
          this.lastAlarm = { level: 'high', text: 'SAFETY STOP: Confirm LIMA Free-Flow & LAD Arteriotomy Safety View before 8-0 Prolene suturing!' };
          this.logEvent('premature_cabg_blocked', 'Blocked 8-0 Prolene anastomosis prior to LIMA & LAD Safety View confirmation');
          return { ok: false, reason: 'safety_unconfirmed' };
        }
        if (this.phase === 'lima_anastomosis') {
          for (const site of this.anatomy.anastomosisSites) {
            if (!site.placed && dist2(p, site.pos) <= 4.0) {
              site.placed = true;
              this.metrics.anastomosisPlaced = this.anatomy.anastomosisSites.filter((s) => s.placed).length;
              this.logEvent('cabg_prolene_bite', `Placed ${site.label}`, { zone: site.id });
              if (this.metrics.anastomosisPlaced === this.metrics.anastomosisTotal) {
                this.phase = 'ttfm_verify';
                this.lastAlarm = { level: 'ok', text: '6/6 8-0 Prolene LIMA-to-LAD anastomosis complete ✓ — click "Verify TTFM Graft Flow"!' };
                this.logEvent('phase_advance', 'Completed 8-0 Prolene parachute anastomosis — release snare & verify TTFM flowmetry');
              }
              return { ok: true, action: 'cabg_prolene_bite', zone: site.id };
            }
          }
          this.metrics.offTargetActions++;
          this.lastAlarm = { level: 'warn', text: 'Place 8-0 Prolene intima-to-intima bites on the 6 cyan heel/lateral/toe/medial LAD markers.' };
          return { ok: false, reason: 'off_target' };
        }
        this.metrics.wrongToolAttempts++;
        this.lastAlarm = { level: 'warn', text: '8-0 Prolene Castaneda [4] is used during LIMA-to-LAD Anastomosis after shunt placement.' };
        return { ok: false, reason: 'wrong_phase' };
      }

      if (this.rightTool === 'shears') {
        if (this.phase === 'ttfm_verify') {
          const ok = this.verifyGraftFlow();
          return { ok, event: ok ? 'doppler_confirmed' : 'blocked' };
        }
        this.logEvent('suture_trimmed', 'Trimmed 8-0 Prolene micro-suture tails cleanly');
        return { ok: true, action: 'suture_trimmed' };
      }

      this.metrics.wrongToolAttempts++;
      this.lastAlarm = { level: 'warn', text: 'Hold Click/Space for Epicardial Dissector [1], Potts/Snare [2], CO2 Blower/Shunt [3], or Surgicel Pack [6].' };
      return { ok: false, reason: 'wrong_tool' };
    }

    step() {
      if (this.paused || this.completed || this.phase === 'briefing') return;
      this.tick++;

      const p = this.rightTip;
      if (dist2(this.leftTip, p) < 2.0 && this.rightActive) {
        if (this.tick % 25 === 0) this.metrics.instrumentCollisions++;
      }

      if (this.phase === 'epicardial_exposure' || this.phase === 'lad_arteriotomy' || this.phase === 'shunt_prep') {
        this.tractionTotalTicks++;
        if (this.tractionOptimal) this.tractionGoodTicks++;
        this.metrics.tractionQualityRatio = Number(
          (this.tractionGoodTicks / Math.max(1, this.tractionTotalTicks)).toFixed(3)
        );
      }

      if (this.rightActive) {
        if (this.rightTool === 'dissector' || this.rightTool === 'hook' || this.rightTool === 'suction') {
          if (dist2(p, this.anatomy.lvFreeWallCenter) <= this.config.lvDangerRadius) {
            if (!this.lvWallInjury) {
              this.lvWallInjury = true;
              this.metrics.lvWallInjury = true;
              this.lastAlarm = { level: 'high', text: 'CRITICAL SAFETY EVENT: Left Ventricular Free-Wall / Diagonal Laceration!' };
              this.logEvent('lv_wall_injury', 'Iatrogenic LV free wall myocardium / diagonal branch laceration');
              this.triggerArterialBleed('Left ventricular free-wall laceration');
            }
          }
          if (dist2(p, this.anatomy.phrenicPedicleCenter) <= this.config.phrenicDangerRadius) {
            if (!this.phrenicInjury) {
              this.phrenicInjury = true;
              this.metrics.phrenicInjury = true;
              this.lastAlarm = { level: 'high', text: 'CRITICAL SAFETY EVENT: Left Phrenic Nerve / LIMA Pedicle Injury!' };
              this.logEvent('phrenic_injury', 'Iatrogenic left phrenic nerve / LIMA pedicle injury');
            }
          }
        }

        // Phase 2: Epicardial LAD Exposure & LIMA Bevel Prep (3/3)
        if (this.rightTool === 'dissector' && this.phase === 'epicardial_exposure') {
          const speed = (this.tractionOptimal ? 0.064 : 0.036) / this.config.calcificationFactor;
          for (const site of this.anatomy.epicardialSites) {
            if (!site.cleared && dist2(p, site.pos) <= 4.2) {
              site.progress = clamp(site.progress + speed, 0, 1);
              if (site.progress >= 1) {
                site.cleared = true;
                this.metrics.epicardialCleared = this.anatomy.epicardialSites.filter((s) => s.cleared).length;
                this.logEvent('epicardial_cleared', `Completed ${site.label}`, { zone: site.id });
                if (this.metrics.epicardialCleared === this.metrics.epicardialTotal) {
                  this.phase = 'lad_arteriotomy';
                  this.lastAlarm = { level: 'ok', text: 'LAD epicardial groove unroofed ✓ — snare & open 6 mm LAD arteriotomy with Potts [2]!' };
                  this.logEvent('phase_advance', 'LAD epicardial exposure complete — proceed to silastic snare & arteriotomy');
                }
              }
            }
          }
        }

        // Phase 3: Proximal Silastic Snare & Longitudinal LAD Arteriotomy (3/3)
        if (this.rightTool === 'hook' && this.phase === 'lad_arteriotomy') {
          const speed = 0.062 / this.config.calcificationFactor;
          for (const site of this.anatomy.arteriotomySites) {
            if (!site.cleared && dist2(p, site.pos) <= 4.2) {
              site.progress = clamp(site.progress + speed, 0, 1);
              if (site.progress >= 1) {
                site.cleared = true;
                this.metrics.arteriotomyCleared = this.anatomy.arteriotomySites.filter((s) => s.cleared).length;
                this.logEvent('lad_arteriotomy_step', `Completed ${site.label}`, { zone: site.id });
                if (this.metrics.arteriotomyCleared === this.metrics.arteriotomyTotal) {
                  this.phase = 'shunt_prep';
                  this.lastAlarm = { level: 'ok', text: '6 mm LAD arteriotomy opened ✓ — clear lumen & seat Intracoronary Shunt with CO2 Blower [3]!' };
                  this.logEvent('phase_advance', 'LAD arteriotomy created — seat intracoronary shunt for beating-heart perfusion');
                }
              }
            }
          }
        }

        // Phase 4: CO2 Blower-Mister & Intracoronary Shunt Prep (3/3)
        if (this.rightTool === 'suction' && this.phase === 'shunt_prep') {
          const speed = 0.062 / this.config.calcificationFactor;
          for (const site of this.anatomy.shuntSites) {
            if (!site.cleared && dist2(p, site.pos) <= 4.3) {
              site.progress = clamp(site.progress + speed, 0, 1);
              if (site.progress >= 1) {
                site.cleared = true;
                this.metrics.shuntCleared = this.anatomy.shuntSites.filter((s) => s.cleared).length;
                this.logEvent('ic_shunt_step', `Completed ${site.label}`, { zone: site.id });
                if (this.metrics.shuntCleared === this.metrics.shuntTotal) {
                  this.stElevMm = Number(Math.max(0.6, this.stElevMm - 0.8).toFixed(1));
                  this.metrics.finalStElevMm = this.stElevMm;
                  this.lastAlarm = { level: 'ok', text: 'Intracoronary shunt seated ✓ — confirm LIMA Free-Flow & LAD Safety View!' };
                }
              }
            }
          }
        }

        // Surgicel / Epicardial Hemostatic Pack [6]
        if (this.rightTool === 'pad' && this.bleed && !this.bleed.controlled) {
          if (dist2(p, this.bleed.pos) <= 7.0) {
            this.bleed.pressureHoldTicks++;
            if (this.bleed.pressureHoldTicks >= this.bleed.requiredTicks) {
              this._resolveBleed('Surgicel epicardial tamponade');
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
        this.poolMl = clamp(this.poolMl + lossStep * 0.35, 0, 85);
      }

      const shock = clamp((this.vitals.eblMl - 120) / 700, 0, 1);
      const baseHr = this.ttfmVerified ? 68 : this.caseId === 'left_main_triple_vessel' ? 84 : 72;
      const baseSys = this.ttfmVerified ? 118 : this.caseId === 'left_main_triple_vessel' ? 104 : 114;
      const targetHr = baseHr + shock * 34 + (this.bleed && !this.bleed.controlled ? 14 : 0);
      const targetSys = baseSys - shock * 32 - (this.bleed && !this.bleed.controlled ? 12 : 0);
      const targetDia = 68 - shock * 16;
      this.vitals.hr = Number((this.vitals.hr + (targetHr - this.vitals.hr) * 0.04).toFixed(0));
      this.vitals.sys = Number((this.vitals.sys + (targetSys - this.vitals.sys) * 0.04).toFixed(0));
      this.vitals.dia = Number((this.vitals.dia + (targetDia - this.vitals.dia) * 0.04).toFixed(0));
      this.vitals.map = Math.round((this.vitals.sys + 2 * this.vitals.dia) / 3);
      this.vitals.spo2 = Number(clamp(99.0 - shock * 2.5, 92, 99.5).toFixed(1));

      if (this.tick % 10 === 0) this._recordReplayFrame();
      if (this.tick % 50 === 0) this._recordVital();
    }

    get readyToFinish() {
      return (
        this.phase === 'ttfm_verify' &&
        this.ttfmVerified &&
        this.metrics.anastomosisPlaced === this.metrics.anastomosisTotal &&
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
        this.logEvent('operation_complete', 'Off-pump LIMA-to-LAD coronary bypass completed with verified TTFM diastolic graft flow');
      } else {
        this.logEvent('case_ended_early', `Case terminated in phase: ${this.phase}`);
      }
      this._recordVital();
      this._recordReplayFrame();
      return this.exportRecord();
    }

    exportRecord() {
      return {
        version: '7.1.0',
        procedureType: 'cabg',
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
    CABG_CASES,
    CABG_WHO_ITEMS,
    CABG_TOOLS,
    CabgCase,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.OmegaCabg = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
