// Laparoscopic Right Hemicolectomy (Oncologic CME & Ileocolic Anastomosis) Engine (50 Hz)
// Models colorectal surgical oncology: medial-to-lateral Toldt's fascia mobilization,
// retroperitoneal duodenum & right ureter protection, SMV/SMA central root safety,
// high ligation of ileocolic vascular pedicle, lateral white line & hepatic flexure takedown,
// 60 mm linear EndoGIA bowel transection & side-to-side ileocolic anastomosis,
// Near-Infrared ICG fluorescence perfusion verification, specimen extraction & 5 Hz replay.
(function (root) {
  'use strict';

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const dist2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  const COLECTOMY_CASES = {
    cecal_adenocarcinoma: {
      id: 'cecal_adenocarcinoma',
      label: 'Stage II Cecal Adenocarcinoma (Oncologic CME)',
      difficulty: 'Standard',
      patient: {
        id: 'SIM-CO-7102',
        ageSex: '64M',
        bmi: 27.1,
        asa: 'ASA II',
        presentation: 'Iron-deficiency anemia; colonoscopy confirmed 3.8 cm cecal adenocarcinoma (T3N0M0), tattooed distally.',
        ultrasound: 'Staging CT Chest/Abd/Pelvis: Concentric cecal mass, clear fat plane off right ureter & duodenum; no liver metastases.',
        labs: { wbc: '6.8 K/µL', hb: '10.6 g/dL', tBili: '0.6 mg/dL', alp: '78 U/L', inr: '1.0' },
        allergies: 'NKDA',
      },
      adhesionFactor: 1.0,
      smvDangerRadius: 5.5,
      duodenumDangerRadius: 5.2,
    },
    ascending_colon_mass: {
      id: 'ascending_colon_mass',
      label: 'Ascending Colon Mass w/ Mesocolic Lymphadenopathy',
      difficulty: 'Intermediate',
      patient: {
        id: 'SIM-CO-7488',
        ageSex: '71F',
        bmi: 30.4,
        asa: 'ASA III',
        presentation: 'Right-sided obstructive symptoms; bulky mid-ascending adenocarcinoma with prominent ileocolic nodal basin.',
        ultrasound: 'Staging CT: Bulky ascending colon tumor abutting Gerota fascia; enlarged ileocolic nodes near SMV root.',
        labs: { wbc: '8.4 K/µL', hb: '9.8 g/dL', tBili: '0.7 mg/dL', alp: '92 U/L', inr: '1.1' },
        allergies: 'Penicillin',
      },
      adhesionFactor: 1.2,
      smvDangerRadius: 6.2,
      duodenumDangerRadius: 5.8,
    },
    hepatic_flexure_tumor: {
      id: 'hepatic_flexure_tumor',
      label: 'Hepatic Flexure Carcinoma (Duodenum & SMV Proximity)',
      difficulty: 'Advanced',
      patient: {
        id: 'SIM-CO-7930',
        ageSex: '68M',
        bmi: 32.2,
        asa: 'ASA III',
        presentation: 'Hepatic flexure neoplasm requiring extended right hemicolectomy with careful C-loop duodenal sweeping.',
        ultrasound: 'Staging CT: Hepatic flexure mass closely apposed to 2nd-portion duodenum & gastrocolic trunk of Henle.',
        labs: { wbc: '7.9 K/µL', hb: '10.2 g/dL', tBili: '0.9 mg/dL', alp: '104 U/L', inr: '1.0' },
        allergies: 'NKDA',
      },
      adhesionFactor: 1.35,
      smvDangerRadius: 6.6,
      duodenumDangerRadius: 6.2,
    },
  };

  const COLECTOMY_WHO_ITEMS = [
    { id: 'identity', label: 'Patient identity, colorectal oncology consent & colonoscopy tattoo location verified' },
    { id: 'prep_abx', label: 'Mechanical/oral bowel prep verified; IV Ertapenem/Cefazolin+Metronidazole & VTE prophylaxis given' },
    { id: 'oncologic_plan', label: 'CME high ileocolic ligation (≥12 nodes), ≥5 cm margins & ICG NIR fluorescence tower ready' },
    { id: 'retroperitoneum', label: 'Retroperitoneal 2nd-portion duodenum, right ureter & SMV/SMA vascular root hazards briefed' },
    { id: 'equipment', label: 'Harmonic scalpel, Hem-o-lok polymer clips, 60 mm linear EndoGIA staplers & wound protector ready' },
  ];

  const COLECTOMY_TOOLS = [
    { id: 'dissector', name: 'Atraumatic Dissector', key: '1', hint: 'Sweep Toldt fascia off retroperitoneal duodenum & right ureter medially' },
    { id: 'hook', name: 'Harmonic Scalpel', key: '2', hint: 'Open medial mesocolic window (3/3) & mobilize White Line / hepatic flexure (3/3)' },
    { id: 'clipper', name: 'Clips / 60mm Stapler', key: '3', hint: 'Place 3 Hem-o-lok clips on ileocolic pedicle, then fire 3 EndoGIA loads for resection & anastomosis' },
    { id: 'shears', name: 'Laparoscopic Shears', key: '4', hint: 'Divide clipped ileocolic vascular pedicle cleanly between proximal & distal Hem-o-lok clips' },
    { id: 'suction', name: 'Suction / Irrigator', key: '5', hint: 'Evacuate mesocolic blood/smoke & clear operative field' },
    { id: 'pad', name: 'Hemostatic Gauze', key: '6', hint: 'Tamponade SMV/ileocolic pedicle hemorrhage immediately if bleeding occurs' },
  ];

  class ColectomyCase {
    constructor(caseId = 'cecal_adenocarcinoma', options = {}) {
      this.procedureType = 'colectomy';
      this.procedureTitle = 'Laparoscopic Right Hemicolectomy';
      this.config = COLECTOMY_CASES[caseId] || COLECTOMY_CASES.cecal_adenocarcinoma;
      this.caseId = this.config.id;
      this.engineSource = options.livePulse ? 'PULSE' : 'SYNTHETIC';
      this.tick = 0;
      this.paused = false;
      this.completed = false;

      // Phases: briefing -> medial_mobilization -> pedicle_control -> lateral_flexure -> resection_anastomosis -> icg_extraction -> complete
      this.phase = 'briefing';

      this.whoChecks = {};
      for (const item of COLECTOMY_WHO_ITEMS) this.whoChecks[item.id] = false;

      // Left hand elevates ileocolic vascular pedicle tenting ("Bowstring" retraction) at (4, 2)
      this.retractGoal = [4, 2];
      this.leftTip = [12, -2];
      this.rightTip = [-16, -8];
      this.leftGrasping = false;
      this.leftLocked = false;
      this.rightTool = 'hook';
      this.rightActive = false;
      this.jawAngle = 0;
      this.toolDepth = 2.0;

      this.scopeTilt = 0;
      this.scopeZoom = 1.0;
      this.lampIntensity = 86;

      // Laparoscopic Colorectal Orientation (Right Abdominal Quadrant):
      // Medial midline SMV/SMA vascular root sits LEFT at (-14, 5) -> (-12, -8)
      // Retroperitoneal 2nd-portion duodenum sits deep-medial at (-7, 6)
      // Right ureter descends retroperitoneally at (2, -13)
      // Ileocolic vascular pedicle runs diagonally from SMV root (-11, 2) -> Cecum (10, -7)
      // Ascending colon & hepatic flexure ascend LATERALLY on the RIGHT from (14, -12) -> (14, 12) -> (-4, 14)
      this.anatomy = {
        smvCenter: [-14.5, 4.0],
        duodenumCenter: [-7.5, 7.5],
        ureterCenter: [2.0, -13.5],
        // Phase 2: Medial-to-lateral Toldt's fascia window & retroperitoneal sweep (3 sites)
        medialSites: [
          { id: 'med_groove', label: 'Sub-ileocolic peritoneal groove incision', pos: [-3.5, -5.5], progress: 0, cleared: false },
          { id: 'med_toldt', label: 'Toldt avascular plane sweep off retroperitoneum', pos: [2.5, -3.5], progress: 0, cleared: false },
          { id: 'med_duod', label: 'Sweep right mesocolon anterior to 2nd-portion duodenum', pos: [-1.0, 3.0], progress: 0, cleared: false },
        ],
        // Phase 3: High ligation of Ileocolic Pedicle (3 Hem-o-lok clips + division)
        pedicleClips: [
          { id: 'ic_prox_1', label: 'Proximal ileocolic root Hem-o-lok #1 (1 cm off SMV)', pos: [-6.5, -0.5], applied: false },
          { id: 'ic_prox_2', label: 'Proximal ileocolic root Hem-o-lok #2', pos: [-4.5, -1.3], applied: false },
          { id: 'ic_dist_1', label: 'Distal specimen-side Hem-o-lok', pos: [-1.5, -2.5], applied: false },
        ],
        pedicleDivideSite: { id: 'ic_divide', label: 'Divide ileocolic pedicle between Hem-o-lok clips', pos: [-3.0, -1.9], divided: false },
        // Phase 4: Lateral White Line of Toldt & Hepatic Flexure takedown (3 sites)
        lateralSites: [
          { id: 'lat_cecum', label: 'Lateral cecal peritoneal reflection (White Line of Toldt)', pos: [16.5, -8.5], progress: 0, cleared: false },
          { id: 'lat_asc', label: 'Right paracolic gutter mobilization', pos: [17.0, 1.5], progress: 0, cleared: false },
          { id: 'lat_flexure', label: 'Hepatocolic ligament & hepatic flexure takedown', pos: [12.5, 11.0], progress: 0, cleared: false },
        ],
        // Phase 5: 3 sequential 60 mm EndoGIA linear stapler fires (ileum, transverse colon, side-to-side anastomosis)
        stapleTargets: [
          { id: 'staple_ileum', label: '60 mm EndoGIA (Blue) — Distal terminal ileum transection', pos: [6.0, -10.5], fired: false },
          { id: 'staple_colon', label: '60 mm EndoGIA (Blue) — Proximal transverse colon transection', pos: [1.5, 12.5], fired: false },
          { id: 'staple_anast', label: '60 mm EndoGIA (Blue) — Side-to-side functional end-to-end ileocolic anastomosis', pos: [0.0, 3.5], fired: false },
        ],
      };

      this.retroperitonealConfirmed = false;
      this.icgActive = false;
      this.icgVerified = false;
      this.specimenExtracted = false;
      this.smvInjury = false;
      this.duodenumUreterInjury = false;
      this.bleed = null;
      this.poolMl = 0;
      this.smoke = 0;
      this.lastAlarm = null;
      this.ctReviewed = false;

      this.vitals = {
        hr: 74,
        sys: 122,
        dia: 74,
        map: 90,
        rr: 14,
        spo2: 99.0,
        etco2: 36,
        insufflationMmHg: 14,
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
        medialCleared: 0,
        medialTotal: this.anatomy.medialSites.length,
        pedicleClipsApplied: 0,
        pedicleClipsTotal: this.anatomy.pedicleClips.length,
        pedicleDivided: false,
        retroperitonealConfirmed: false,
        lateralCleared: 0,
        lateralTotal: this.anatomy.lateralSites.length,
        staplesFired: 0,
        staplesTotal: this.anatomy.stapleTargets.length,
        icgVerified: false,
        specimenExtracted: false,
        smvInjury: false,
        duodenumUreterInjury: false,
        eblMl: 0,
        activeBleed: false,
        bleedEpisodes: 0,
        bleedsControlled: 0,
        uncontrolledBleedSeconds: 0,
        offTargetActions: 0,
        wrongToolAttempts: 0,
        toolExchanges: 0,
        instrumentCollisions: 0,
        prematureDivideAttempts: 0,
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
      const medOk = this.metrics.medialCleared === this.metrics.medialTotal;
      const clipsOk = this.metrics.pedicleClipsApplied === this.metrics.pedicleClipsTotal;
      const safeOk = !this.smvInjury && !this.duodenumUreterInjury;
      return {
        calotCleared: medOk,
        plateCleared: clipsOk,
        twoStructuresOnly: safeOk,
        allMet: medOk && clipsOk && safeOk,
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
        this.logEvent('ct_reviewed', 'Pre-operative colorectal oncology staging axial CT reviewed');
      }
    }

    toggleWhoCheck(id, checked) {
      if (!(id in this.whoChecks)) return;
      this.whoChecks[id] = Boolean(checked);
    }

    completeWhoTimeOut() {
      const allChecked = COLECTOMY_WHO_ITEMS.every((i) => this.whoChecks[i.id]);
      if (!allChecked) return false;
      this.metrics.whoTimeOutCompleted = true;
      if (this.phase === 'briefing') {
        this.phase = 'medial_mobilization';
        this.rightTool = 'hook';
        this.logEvent('who_timeout_complete', 'Colorectal Oncology WHO Time-Out verified — begin medial-to-lateral Toldt mobilization');
        this._recordVital();
        this._recordReplayFrame();
      }
      return true;
    }

    selectTool(toolId) {
      if (!COLECTOMY_TOOLS.some((t) => t.id === toolId)) return false;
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
      this.leftTip[0] = clamp(x, -26, 26);
      this.leftTip[1] = clamp(y, -18, 18);
    }

    moveRight(x, y) {
      this.rightTip[0] = clamp(x, -26, 26);
      this.rightTip[1] = clamp(y, -18, 18);
    }

    toggleLeftGrasp() {
      this.leftGrasping = !this.leftGrasping;
      this.leftLocked = this.leftGrasping;
      this.logEvent('left_grasp', this.leftGrasping ? 'Elevated ileocolic vascular pedicle anteriorly' : 'Released pedicle tenting');
    }

    autoRetractOptimal() {
      this.leftTip = [this.retractGoal[0], this.retractGoal[1]];
      this.leftGrasping = true;
      this.leftLocked = true;
      this.logEvent('auto_retract', 'Ileocolic pedicle bowstringed anteriorly for CME medial-to-lateral exposure');
      return true;
    }

    confirmCVS() {
      if (!this.cvsCriteria.allMet) {
        this.lastAlarm = { level: 'warn', text: 'Complete medial Toldt sweep (3/3) & place all 3 ileocolic Hem-o-lok clips first!' };
        return false;
      }
      if (!this.retroperitonealConfirmed) {
        this.retroperitonealConfirmed = true;
        this.metrics.retroperitonealConfirmed = true;
        this.phase = 'lateral_flexure';
        this.logEvent('retroperitoneal_confirmed', 'Retroperitoneal 2nd-portion duodenum, right ureter & SMV root confirmed safe — divide pedicle & mobilize flexure');
      }
      return true;
    }

    verifyICGPerfusion() {
      if (this.phase !== 'icg_extraction') return false;
      this.icgActive = true;
      if (!this.icgVerified) {
        this.icgVerified = true;
        this.metrics.icgVerified = true;
        this.logEvent('icg_verified', 'Near-Infrared ICG fluorescence confirmed brisk arterial perfusion across ileocolic anastomosis');
        this.lastAlarm = { level: 'ok', text: 'ICG NIR Fluorescence: Brisk green perfusion across anastomosis ✓ — extract colon specimen!' };
      }
      return true;
    }

    extractSpecimen() {
      if (this.phase !== 'icg_extraction') return false;
      if (!this.icgVerified) {
        this.lastAlarm = { level: 'warn', text: 'Verify anastomotic perfusion with ICG NIR Fluorescence before specimen extraction!' };
        return false;
      }
      if (this.metrics.activeBleed || this.poolMl > 10) {
        this.lastAlarm = { level: 'warn', text: 'Achieve mesocolic hemostasis & clear pooled blood before extracting specimen' };
        return false;
      }
      if (!this.specimenExtracted) {
        this.specimenExtracted = true;
        this.metrics.specimenExtracted = true;
        this.logEvent('specimen_extracted', 'En-bloc right hemicolectomy specimen (cecum + ascending colon + mesocolon) extracted via wound protector');
      }
      return true;
    }

    triggerArterialBleed(reason = 'Ileocolic / SMV branch hemorrhage') {
      if (this.bleed && !this.bleed.controlled) return;
      this.bleed = {
        source: 'mesocolic_vessel',
        pos: [-8.5, 0.5],
        rateMlPerSec: 15.0,
        pressureHoldTicks: 0,
        requiredTicks: 35,
        controlled: false,
      };
      this.metrics.bleedEpisodes++;
      this.metrics.activeBleed = true;
      this.lastAlarm = { level: 'high', text: `MESOCOLIC HEMORRHAGE (${reason}) — Apply Hemostatic Gauze [6] + Suction [5]!` };
      this.logEvent('bleed_onset', reason, { source: 'mesocolic_vessel' });
    }

    performDiscreteAction() {
      if (this.paused || this.completed || this.phase === 'briefing') return { ok: false, reason: 'inactive' };
      const p = this.rightTip;

      if (this.rightTool === 'clipper') {
        if (this.phase === 'pedicle_control') {
          const nextIdx = this.metrics.pedicleClipsApplied;
          const target = this.anatomy.pedicleClips[nextIdx];
          if (!target) return { ok: false, reason: 'all_clipped' };
          if (dist2(p, target.pos) <= 4.0) {
            target.applied = true;
            this.metrics.pedicleClipsApplied++;
            this.logEvent('pedicle_clipped', `${target.label} (${this.metrics.pedicleClipsApplied}/3)`, { clip: target.id });
            if (this.metrics.pedicleClipsApplied === this.metrics.pedicleClipsTotal) {
              this.lastAlarm = { level: 'ok', text: '3/3 Hem-o-lok clips on ileocolic pedicle! Confirm Retroperitoneal Safety View to divide.' };
            }
            return { ok: true, event: 'pedicle_clipped', clip: target.id };
          }
          this.metrics.offTargetActions++;
          return { ok: false, reason: 'off_target' };
        }

        if (this.phase === 'resection_anastomosis') {
          if (!this.retroperitonealConfirmed) {
            this.metrics.prematureDivideAttempts++;
            this.logEvent('premature_colectomy_blocked', 'Attempted bowel stapling prior to retroperitoneal safety confirmation');
            return { ok: false, reason: 'retroperitoneal_required' };
          }
          const nextIdx = this.metrics.staplesFired;
          const target = this.anatomy.stapleTargets[nextIdx];
          if (!target) return { ok: false, reason: 'all_stapled' };
          if (dist2(p, target.pos) <= 4.5) {
            target.fired = true;
            this.metrics.staplesFired++;
            this.logEvent('colectomy_stapled', `${target.label} (${this.metrics.staplesFired}/3)`, { load: target.id });
            if (this.metrics.staplesFired === this.metrics.staplesTotal) {
              this.phase = 'icg_extraction';
              this.logEvent('phase_advance', 'Oncologic resection & side-to-side ileocolic anastomosis complete — verify ICG perfusion');
              this.lastAlarm = { level: 'ok', text: 'Ileocolic anastomosis complete! Click "Verify ICG Perfusion" to confirm green NIR vascular flow.' };
            }
            return { ok: true, event: 'colectomy_stapled', load: target.id };
          }
          this.metrics.offTargetActions++;
          return { ok: false, reason: 'off_target' };
        }

        this.metrics.prematureDivideAttempts++;
        this.lastAlarm = { level: 'warn', text: 'Complete medial mobilization before clipping pedicle, or flexure mobilization before stapling bowel!' };
        this.logEvent('premature_colectomy_blocked', `Clipper/stapler used out of sequence during ${this.phase}`);
        return { ok: false, reason: 'retroperitoneal_required' };
      }

      if (this.rightTool === 'shears') {
        if (!this.retroperitonealConfirmed) {
          this.metrics.prematureDivideAttempts++;
          this.lastAlarm = { level: 'high', text: 'COLORECTAL SAFETY STOP: Confirm Retroperitoneal Duodenum & Ureter Safety View BEFORE dividing ileocolic pedicle!' };
          this.logEvent('premature_colectomy_blocked', 'Attempted ileocolic pedicle division prior to retroperitoneal safety view');
          return { ok: false, reason: 'retroperitoneal_required' };
        }
        const div = this.anatomy.pedicleDivideSite;
        if (this.phase === 'lateral_flexure' && !div.divided && dist2(p, div.pos) <= 4.2) {
          div.divided = true;
          this.metrics.pedicleDivided = true;
          this.logEvent('pedicle_divided', 'Ileocolic vascular pedicle divided cleanly between proximal & distal Hem-o-lok clips');
          this._checkLateralDone();
          return { ok: true, event: 'pedicle_divided' };
        }
        this.metrics.offTargetActions++;
        return { ok: false, reason: 'off_target' };
      }

      this.metrics.wrongToolAttempts++;
      return { ok: false, reason: 'continuous_tool' };
    }

    _checkLateralDone() {
      if (this.metrics.pedicleDivided && this.metrics.lateralCleared === this.metrics.lateralTotal) {
        this.phase = 'resection_anastomosis';
        this.logEvent('phase_advance', 'Pedicle divided & hepatic flexure mobilized — fire 3 EndoGIA loads for resection & anastomosis');
        this.lastAlarm = { level: 'ok', text: 'Right colon fully mobilized! Switch to Clips/Stapler [3] to transect bowel & create anastomosis.' };
      }
    }

    _resolveBleed(reason) {
      if (!this.bleed || this.bleed.controlled) return;
      this.bleed.controlled = true;
      this.metrics.activeBleed = false;
      this.metrics.bleedsControlled++;
      this.lastAlarm = { level: 'ok', text: `Mesocolic hemostasis achieved (${reason})` };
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

      if (this.phase === 'medial_mobilization' || this.phase === 'pedicle_control') {
        this.tractionTotalTicks++;
        if (this.tractionOptimal) this.tractionGoodTicks++;
        this.metrics.tractionQualityRatio = this.tractionGoodTicks / Math.max(1, this.tractionTotalTicks);
      }

      const p = this.rightTip;
      if (this.rightActive) {
        if (this.rightTool === 'hook' || this.rightTool === 'dissector') {
          if (this.rightTool === 'hook') this.smoke = clamp(this.smoke + 0.006, 0, 1);

          // SMV / Superior Mesenteric Vein injury check!
          if (dist2(p, this.anatomy.smvCenter) <= this.config.smvDangerRadius) {
            if (!this.smvInjury) {
              this.smvInjury = true;
              this.metrics.smvInjury = true;
              this.triggerArterialBleed('Superior Mesenteric Vein (SMV) root laceration!');
              this.logEvent('smv_injury', 'Thermal/sharp injury to Superior Mesenteric Vein (SMV) central root!');
            }
          }
          // Retroperitoneal 2nd-portion duodenum or right ureter injury check!
          if (
            this.rightTool === 'hook' &&
            (dist2(p, this.anatomy.duodenumCenter) <= this.config.duodenumDangerRadius ||
              dist2(p, this.anatomy.ureterCenter) <= 4.2)
          ) {
            if (!this.duodenumUreterInjury) {
              this.duodenumUreterInjury = true;
              this.metrics.duodenumUreterInjury = true;
              this.lastAlarm = { level: 'high', text: 'CRITICAL SAFETY EVENT: Thermal injury to Retroperitoneal Duodenum / Right Ureter!' };
              this.logEvent('duodenum_ureter_injury', 'Harmonic thermal injury violated retroperitoneal 2nd-portion duodenum or right ureter!');
            }
          }

          if (this.phase === 'medial_mobilization') {
            for (const site of this.anatomy.medialSites) {
              if (site.cleared) continue;
              if (dist2(p, site.pos) <= 4.0) {
                site.progress = clamp(site.progress + 0.062 / this.config.adhesionFactor, 0, 1);
                if (site.progress >= 1) {
                  site.cleared = true;
                  this.metrics.medialCleared = this.anatomy.medialSites.filter((s) => s.cleared).length;
                  this.logEvent('medial_plane_cleared', `Cleared ${site.label}`, { zone: site.id });
                  if (this.metrics.medialCleared === this.metrics.medialTotal) {
                    this.phase = 'pedicle_control';
                    this.logEvent('phase_advance', 'Medial Toldt plane complete — apply 3 Hem-o-lok clips on ileocolic pedicle');
                  }
                }
                break;
              }
            }
          } else if (this.phase === 'lateral_flexure') {
            for (const site of this.anatomy.lateralSites) {
              if (site.cleared) continue;
              if (dist2(p, site.pos) <= 4.2) {
                site.progress = clamp(site.progress + 0.062 / this.config.adhesionFactor, 0, 1);
                if (site.progress >= 1) {
                  site.cleared = true;
                  this.metrics.lateralCleared = this.anatomy.lateralSites.filter((s) => s.cleared).length;
                  this.logEvent('lateral_flexure_cleared', `Mobilized ${site.label}`, { zone: site.id });
                  this._checkLateralDone();
                }
                break;
              }
            }
          }
        } else if (this.rightTool === 'pad') {
          if (this.bleed && !this.bleed.controlled && dist2(p, this.bleed.pos) <= 5.0) {
            this.bleed.pressureHoldTicks++;
            if (this.bleed.pressureHoldTicks >= this.bleed.requiredTicks) {
              this._resolveBleed('Hemostatic gauze tamponade over mesocolic root');
            }
          }
        } else if (this.rightTool === 'suction') {
          this.poolMl = Math.max(0, this.poolMl - 0.95);
          this.smoke = Math.max(0, this.smoke - 0.04);
        }
      } else {
        this.smoke = Math.max(0, this.smoke - 0.004);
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
        const lossFactor = clamp(this.vitals.eblMl / 650, 0, 1);
        const surge = this.bleed && !this.bleed.controlled ? 1 : 0;
        this.vitals.hr += (74 + 38 * lossFactor + 12 * surge - this.vitals.hr) * 0.04;
        this.vitals.sys += (122 - 34 * lossFactor - 7 * surge - this.vitals.sys) * 0.04;
        this.vitals.dia += (74 - 18 * lossFactor - 3 * surge - this.vitals.dia) * 0.04;
        this.vitals.map = Math.round((this.vitals.sys + 2 * this.vitals.dia) / 3);
        this.vitals.rr += (14 + 6 * lossFactor - this.vitals.rr) * 0.04;
        this.vitals.spo2 += (clamp(99.0 - 2.8 * lossFactor, 88, 100) - this.vitals.spo2) * 0.04;
      }

      if (this.tick % 25 === 0) this._recordVital();
      if (this.tick % 10 === 0) this._recordReplayFrame();
    }

    get readyToFinish() {
      return (
        this.phase === 'icg_extraction' &&
        this.metrics.retroperitonealConfirmed &&
        this.metrics.pedicleDivided &&
        this.metrics.staplesFired === this.metrics.staplesTotal &&
        this.metrics.icgVerified &&
        this.specimenExtracted &&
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
        this.logEvent('operation_complete', 'Right Hemicolectomy complete: CME high ligation, ICG-perfused ileocolic anastomosis & en-bloc specimen extracted');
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
        version: '6.7.0',
        procedureType: 'colectomy',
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
    COLECTOMY_CASES,
    COLECTOMY_WHO_ITEMS,
    COLECTOMY_TOOLS,
    ColectomyCase,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.OmegaColectomy = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
