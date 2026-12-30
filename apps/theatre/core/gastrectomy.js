// Laparoscopic Sleeve Gastrectomy Deterministic Simulation Engine (50 Hz)
// Models bariatric upper GI anatomy: greater curvature & short gastric vessels,
// splenic hilum danger zone, left diaphragmatic crus / Angle of His, 36 Fr bougie calibration,
// incisura angularis stricture danger zone, 5 sequential 60 mm linear EndoGIA staple fires,
// intra-operative methylene-blue leak test, specimen extraction, and 5 Hz kinematic replay.
(function (root) {
  'use strict';

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const dist2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  const GASTRECTOMY_CASES = {
    standard_obesity: {
      id: 'standard_obesity',
      label: 'Class III Obesity Sleeve Gastrectomy (BMI 44.2)',
      difficulty: 'Standard',
      patient: {
        id: 'SIM-SG-8410',
        ageSex: '39F',
        bmi: 44.2,
        asa: 'ASA III',
        presentation: 'Class III obesity with OSA & type 2 diabetes; cleared by multidisciplinary bariatric board.',
        ultrasound: 'Upper GI CT / EGD: Normal gastric mucosa, wide fundus, intact pylorus, hepatomegaly (steatosis).',
        labs: { wbc: '7.4 K/µL', hb: '13.4 g/dL', tBili: '0.6 mg/dL', alp: '76 U/L', inr: '1.0' },
        allergies: 'NKDA',
      },
      adhesionFactor: 1.0,
      spleenDangerRadius: 6.2,
      stapleOozeChance: 0.25,
    },
    hiatal_hernia_gerd: {
      id: 'hiatal_hernia_gerd',
      label: 'Sleeve Gastrectomy w/ Dense Short Gastric Adhesions',
      difficulty: 'Intermediate',
      patient: {
        id: 'SIM-SG-9124',
        ageSex: '47M',
        bmi: 46.8,
        asa: 'ASA III',
        presentation: 'Severe obesity with sliding hiatal widening and posterior fundic adhesions near splenic hilum.',
        ultrasound: 'Upper GI CT: Prominent splenic polar vessels abutting gastric fundus; short gastric pedicles dense.',
        labs: { wbc: '8.1 K/µL', hb: '14.2 g/dL', tBili: '0.8 mg/dL', alp: '84 U/L', inr: '1.0' },
        allergies: 'Latex',
      },
      adhesionFactor: 1.2,
      spleenDangerRadius: 7.0,
      stapleOozeChance: 0.45,
    },
    revisional_band_sleeve: {
      id: 'revisional_band_sleeve',
      label: 'Revisional Gastric Band Capsule to Sleeve Gastrectomy',
      difficulty: 'Advanced',
      patient: {
        id: 'SIM-SG-9855',
        ageSex: '51F',
        bmi: 41.6,
        asa: 'ASA III',
        presentation: 'Prior laparoscopic adjustable gastric band removal; fibrotic proximal capsule & incisura scarring.',
        ultrasound: 'Upper GI CT: Thickened proximal gastric wall at Angle of His; high incisura narrowing risk.',
        labs: { wbc: '7.9 K/µL', hb: '12.6 g/dL', tBili: '0.7 mg/dL', alp: '92 U/L', inr: '1.0' },
        allergies: 'Sulfa',
      },
      adhesionFactor: 1.35,
      spleenDangerRadius: 7.2,
      stapleOozeChance: 0.6,
    },
  };

  const GASTRECTOMY_WHO_ITEMS = [
    { id: 'identity', label: 'Patient identity, bariatric consent & VTE chemoprophylaxis/SCDs verified' },
    { id: 'antibiotic', label: 'Weight-based Cefazolin 3g IV administered prior to skin incision' },
    { id: 'bougie', label: 'Anesthesia 36 Fr calibration bougie & methylene-blue leak-test syringe ready' },
    { id: 'critical_steps', label: 'Splenic hilum short-gastric safety, incisura angularis stricture avoidance & Angle of His margin briefed' },
    { id: 'equipment', label: 'Harmonic scalpel, 60 mm linear EndoGIA loads (green/gold/blue), clips & 15 mm specimen port ready' },
  ];

  const GASTRECTOMY_TOOLS = [
    { id: 'dissector', name: 'Atraumatic Dissector', key: '1', hint: 'Expose gastrocolic window & posterior fundic adhesions safely off spleen' },
    { id: 'hook', name: 'Harmonic Scalpel', key: '2', hint: 'Seal & divide greater curvature gastrocolic ligament & short gastric vessels (4/4)' },
    { id: 'clipper', name: '60 mm Linear Stapler', key: '3', hint: 'Fire 5 sequential EndoGIA loads LATERAL to 36 Fr bougie (antrum -> Angle of His)' },
    { id: 'shears', name: 'Leak Test / Oversew', key: '4', hint: 'Inspect staple line & verify negative methylene-blue leak test at Incisura & Angle of His' },
    { id: 'suction', name: 'Suction / Irrigator', key: '5', hint: 'Aspirate staple-line ooze or irrigant and clear ultrasonic mist' },
    { id: 'pad', name: 'Hemostatic Clip / Gauze', key: '6', hint: 'Tamponade splenic hilum or staple-line bleeding immediately if hemorrhage occurs' },
  ];

  class GastrectomyCase {
    constructor(caseId = 'standard_obesity', options = {}) {
      this.procedureType = 'gastrectomy';
      this.procedureTitle = 'Laparoscopic Sleeve Gastrectomy';
      this.config = GASTRECTOMY_CASES[caseId] || GASTRECTOMY_CASES.standard_obesity;
      this.caseId = this.config.id;
      this.engineSource = options.livePulse ? 'PULSE' : 'SYNTHETIC';
      this.tick = 0;
      this.paused = false;
      this.completed = false;

      // Phases: briefing -> greater_curve -> bougie_calibration -> staple_transection -> hemostasis_leak -> specimen_extract -> complete
      this.phase = 'briefing';

      this.whoChecks = {};
      for (const item of GASTRECTOMY_WHO_ITEMS) this.whoChecks[item.id] = false;

      this.retractGoal = [10, 4];
      this.leftTip = [14, 0];
      this.rightTip = [-18, -8];
      this.leftGrasping = false;
      this.leftLocked = false;
      this.rightTool = 'hook';
      this.rightActive = false;
      this.jawAngle = 0;
      this.toolDepth = 2.0;

      this.scopeTilt = 0;
      this.scopeZoom = 1.0;
      this.lampIntensity = 84;

      // Upper GI Laparoscopic Orientation:
      // Lesser curvature & 36 Fr bougie lie MEDIALLY (LEFT of viewport: x ~ -12 to -8)
      // Staple transection plane runs vertically along x ~ -3 to -1 from Antrum (y = -13) -> Angle of His (y = +14)
      // Greater curvature & fundus extend LATERALLY (RIGHT of viewport: x ~ +6 to +16)
      // Spleen & Splenic Hilum Danger Zone sits upper-right lateral at (20, 12)
      // Incisura Angularis medial stricture danger zone sits at x <= -7.5, y in [-5, +3]
      this.anatomy = {
        spleenCenter: [21, 12],
        incisuraStrictureZone: [-9.5, -1.0],
        bougiePath: [
          [-10, 17],
          [-10.5, 8],
          [-10.0, -1],
          [-7.5, -10],
          [-2.0, -16],
        ],
        // Phase 2: 4 greater curvature & short gastric mobilization zones (antrum -> left crus)
        mobilizationSites: [
          { id: 'mob_antrum', label: 'Gastrocolic entry 5 cm proximal to pylorus', pos: [7, -11], progress: 0, cleared: false },
          { id: 'mob_body', label: 'Mid greater curvature gastroepiploic arcade', pos: [11, -3], progress: 0, cleared: false },
          { id: 'mob_shortg', label: 'Short gastric vessels (stay medial to splenic hilum!)', pos: [12, 6], progress: 0, cleared: false },
          { id: 'mob_crus', label: 'Posterior fundus & left diaphragmatic crus (Angle of His)', pos: [6, 13], progress: 0, cleared: false },
        ],
        // Phase 4: 5 sequential 60 mm EndoGIA linear stapler loads (strictly lateral to 36 Fr bougie!)
        stapleTargets: [
          { id: 'staple_1', label: 'Load 1 (Green) — 5 cm proximal to pylorus', pos: [-1.0, -12.0], fired: false },
          { id: 'staple_2', label: 'Load 2 (Gold) — Lateral to incisura angularis (no narrowing!)', pos: [-2.8, -5.5], fired: false },
          { id: 'staple_3', label: 'Load 3 (Blue) — Mid gastric body along 36 Fr bougie', pos: [-3.2, 1.5], fired: false },
          { id: 'staple_4', label: 'Load 4 (Blue) — Upper gastric body', pos: [-2.8, 8.0], fired: false },
          { id: 'staple_5', label: 'Load 5 (Blue) — 1 cm lateral to Angle of His', pos: [-2.2, 13.5], fired: false },
        ],
        // Phase 5: 2 intra-operative methylene-blue / leak-test inspection sites
        leakSites: [
          { id: 'leak_incisura', label: 'Methylene-blue leak check: Incisura staple junction', pos: [-2.8, -3.5], checked: false },
          { id: 'leak_his', label: 'Methylene-blue leak check: Angle of His apex', pos: [-2.2, 12.5], checked: false },
        ],
      };

      this.bougieInserted = false;
      this.bougieConfirmed = false;
      this.specimenExtracted = false;
      this.spleenInjury = false;
      this.strictureInjury = false;
      this.bleed = null;
      this.poolMl = 0;
      this.smoke = 0;
      this.lastAlarm = null;
      this.ctReviewed = false;

      this.vitals = {
        hr: 76,
        sys: 126,
        dia: 78,
        map: 94,
        rr: 14,
        spo2: 99.0,
        etco2: 37,
        insufflationMmHg: 15,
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
        mobilizationCleared: 0,
        mobilizationTotal: this.anatomy.mobilizationSites.length,
        bougieInserted: false,
        bougieConfirmed: false,
        staplesFired: 0,
        staplesTotal: this.anatomy.stapleTargets.length,
        leakChecksPassed: 0,
        leakChecksTotal: this.anatomy.leakSites.length,
        specimenExtracted: false,
        spleenInjury: false,
        strictureInjury: false,
        eblMl: 0,
        activeBleed: false,
        bleedEpisodes: 0,
        bleedsControlled: 0,
        uncontrolledBleedSeconds: 0,
        offTargetActions: 0,
        wrongToolAttempts: 0,
        toolExchanges: 0,
        instrumentCollisions: 0,
        prematureStapleAttempts: 0,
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
      const mobOk = this.metrics.mobilizationCleared === this.metrics.mobilizationTotal;
      const bougieOk = this.bougieInserted;
      const safeOk = !this.spleenInjury && !this.strictureInjury;
      return {
        calotCleared: mobOk,
        plateCleared: bougieOk,
        twoStructuresOnly: safeOk,
        allMet: mobOk && bougieOk && safeOk,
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
        this.logEvent('ct_reviewed', 'Pre-operative Upper GI bariatric axial CT reviewed');
      }
    }

    toggleWhoCheck(id, checked) {
      if (!(id in this.whoChecks)) return;
      this.whoChecks[id] = Boolean(checked);
    }

    completeWhoTimeOut() {
      const allChecked = GASTRECTOMY_WHO_ITEMS.every((i) => this.whoChecks[i.id]);
      if (!allChecked) return false;
      this.metrics.whoTimeOutCompleted = true;
      if (this.phase === 'briefing') {
        this.phase = 'greater_curve';
        this.rightTool = 'hook';
        this.logEvent('who_timeout_complete', 'Bariatric WHO Time-Out verified — mobilize greater curvature & short gastrics');
        this._recordVital();
        this._recordReplayFrame();
      }
      return true;
    }

    selectTool(toolId) {
      if (!GASTRECTOMY_TOOLS.some((t) => t.id === toolId)) return false;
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
      this.leftTip[0] = clamp(x, -26, 28);
      this.leftTip[1] = clamp(y, -18, 18);
    }

    moveRight(x, y) {
      this.rightTip[0] = clamp(x, -26, 28);
      this.rightTip[1] = clamp(y, -18, 18);
    }

    toggleLeftGrasp() {
      this.leftGrasping = !this.leftGrasping;
      this.leftLocked = this.leftGrasping;
      this.logEvent('left_grasp', this.leftGrasping ? 'Retracted greater curvature laterally' : 'Released lateral traction');
    }

    autoRetractOptimal() {
      this.leftTip = [this.retractGoal[0], this.retractGoal[1]];
      this.leftGrasping = true;
      this.leftLocked = true;
      this.logEvent('auto_retract', 'Greater curvature retracted laterally for calibrated sleeve alignment');
      return true;
    }

    insertBougie() {
      if (this.phase !== 'bougie_calibration') return false;
      if (!this.bougieInserted) {
        this.bougieInserted = true;
        this.metrics.bougieInserted = true;
        this.logEvent('bougie_inserted', 'Anesthesia advanced 36 Fr calibration bougie snugly along lesser curvature');
        this.lastAlarm = { level: 'ok', text: '36 Fr bougie seated along lesser curvature — confirm Calibration View to fire linear stapler!' };
      }
      return true;
    }

    confirmCVS() {
      if (!this.cvsCriteria.allMet) {
        this.lastAlarm = { level: 'warn', text: 'Complete greater curvature mobilization (4/4) & insert 36 Fr bougie first!' };
        return false;
      }
      if (!this.bougieConfirmed) {
        this.bougieConfirmed = true;
        this.metrics.bougieConfirmed = true;
        this.phase = 'staple_transection';
        this.logEvent('bougie_confirmed', '36 Fr bougie & incisura angularis calibration verified — begin sequential 60 mm stapling');
      }
      return true;
    }

    extractSpecimen() {
      if (this.phase !== 'specimen_extract') return false;
      if (this.metrics.activeBleed || this.poolMl > 10) {
        this.lastAlarm = { level: 'warn', text: 'Achieve staple-line hemostasis & clear pooled blood before extracting specimen' };
        return false;
      }
      if (!this.specimenExtracted) {
        this.specimenExtracted = true;
        this.metrics.specimenExtracted = true;
        this.logEvent('specimen_extracted', 'Excluded gastric fundus & greater-curvature specimen extracted via 15 mm port');
      }
      return true;
    }

    triggerArterialBleed(reason = 'Short gastric / splenic polar vessel bleed') {
      if (this.bleed && !this.bleed.controlled) return;
      this.bleed = {
        source: 'splenic_vessel',
        pos: [15.5, 9.5],
        rateMlPerSec: 13.0,
        pressureHoldTicks: 0,
        requiredTicks: 35,
        controlled: false,
      };
      this.metrics.bleedEpisodes++;
      this.metrics.activeBleed = true;
      this.lastAlarm = { level: 'high', text: `ACTIVE HEMORRHAGE (${reason}) — Apply Hemostatic Clip/Gauze [6] + Suction [5]!` };
      this.logEvent('bleed_onset', reason, { source: 'splenic_vessel' });
    }

    performDiscreteAction() {
      if (this.paused || this.completed || this.phase === 'briefing') return { ok: false, reason: 'inactive' };
      const p = this.rightTip;

      if (this.rightTool === 'clipper') {
        if (!this.bougieConfirmed) {
          this.metrics.prematureStapleAttempts++;
          this.lastAlarm = { level: 'high', text: 'BARIATRIC SAFETY STOP: Insert 36 Fr bougie & confirm calibration BEFORE firing EndoGIA stapler!' };
          this.logEvent('premature_staple_blocked', 'Attempted linear stapler firing prior to 36 Fr bougie calibration');
          return { ok: false, reason: 'bougie_required' };
        }
        // Check medial Incisura Angularis stricture / bougie transection danger zone!
        if (p[0] <= -7.2 && p[1] >= -7 && p[1] <= 10) {
          this.strictureInjury = true;
          this.metrics.strictureInjury = true;
          this.lastAlarm = { level: 'high', text: 'CRITICAL SAFETY EVENT: Stapler fired medial to 36 Fr bougie — Incisura Angularis Stricture / Bougie Entrapment!' };
          this.logEvent('stricture_injury', 'Linear stapler violated lesser-curvature bougie plane at incisura angularis!');
          return { ok: false, reason: 'stricture_injury' };
        }
        if (this.phase !== 'staple_transection') {
          this.metrics.offTargetActions++;
          return { ok: false, reason: 'phase_mismatch' };
        }
        const nextIdx = this.metrics.staplesFired;
        const target = this.anatomy.stapleTargets[nextIdx];
        if (!target) return { ok: false, reason: 'all_fired' };
        if (dist2(p, target.pos) <= 4.0) {
          target.fired = true;
          this.metrics.staplesFired++;
          this.logEvent('staple_fired', `60 mm EndoGIA ${target.label} fired cleanly (${this.metrics.staplesFired}/5)`, { load: target.id });
          if (this.metrics.staplesFired === this.metrics.staplesTotal) {
            this.phase = 'hemostasis_leak';
            this.logEvent('phase_advance', '5/5 EndoGIA loads complete — perform methylene-blue leak test & inspect staple line');
            this.lastAlarm = { level: 'ok', text: 'Sleeve transection complete! Switch to Leak Test [4] to verify Incisura & Angle of His.' };
          }
          return { ok: true, event: 'staple_fired', load: target.id };
        }
        this.metrics.offTargetActions++;
        return { ok: false, reason: 'off_target' };
      }

      if (this.rightTool === 'shears') {
        if (this.phase !== 'hemostasis_leak') {
          this.metrics.offTargetActions++;
          this.lastAlarm = { level: 'warn', text: 'Complete all 5 EndoGIA staple fires before performing the methylene-blue leak test' };
          return { ok: false, reason: 'phase_mismatch' };
        }
        for (const site of this.anatomy.leakSites) {
          if (site.checked) continue;
          if (dist2(p, site.pos) <= 4.2) {
            site.checked = true;
            this.metrics.leakChecksPassed++;
            this.logEvent('leak_test_passed', `${site.label} — Negative for leak (${this.metrics.leakChecksPassed}/2)`, { site: site.id });
            if (this.metrics.leakChecksPassed === this.metrics.leakChecksTotal) {
              this.phase = 'specimen_extract';
              this.logEvent('phase_advance', 'Methylene-blue leak test negative — click "Extract Gastric Remnant" to finalize');
              this.lastAlarm = { level: 'ok', text: 'Methylene-blue leak test NEGATIVE ✓ — click "Extract Gastric Remnant"!' };
            }
            return { ok: true, event: 'leak_test_passed', site: site.id };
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

      if (this.phase === 'greater_curve' || this.phase === 'staple_transection') {
        this.tractionTotalTicks++;
        if (this.tractionOptimal) this.tractionGoodTicks++;
        this.metrics.tractionQualityRatio = this.tractionGoodTicks / Math.max(1, this.tractionTotalTicks);
      }

      const p = this.rightTip;
      if (this.rightActive) {
        if (this.rightTool === 'hook' || this.rightTool === 'dissector') {
          if (this.rightTool === 'hook') this.smoke = clamp(this.smoke + 0.006, 0, 1);

          // Splenic hilum thermal / mechanical injury check!
          if (dist2(p, this.anatomy.spleenCenter) <= this.config.spleenDangerRadius) {
            if (!this.spleenInjury) {
              this.spleenInjury = true;
              this.metrics.spleenInjury = true;
              this.triggerArterialBleed('Harmonic / dissector injured splenic hilum!');
              this.logEvent('spleen_injury', 'Splenic hilum laceration during short gastric vessel division!');
            }
          }

          if (this.phase === 'greater_curve') {
            for (const site of this.anatomy.mobilizationSites) {
              if (site.cleared) continue;
              if (dist2(p, site.pos) <= 4.0) {
                site.progress = clamp(site.progress + 0.058 / this.config.adhesionFactor, 0, 1);
                if (site.progress >= 1) {
                  site.cleared = true;
                  this.metrics.mobilizationCleared = this.anatomy.mobilizationSites.filter((s) => s.cleared).length;
                  this.logEvent('greater_curve_cleared', `Divided ${site.label}`, { zone: site.id });
                  if (this.metrics.mobilizationCleared === this.metrics.mobilizationTotal) {
                    this.phase = 'bougie_calibration';
                    this.logEvent('phase_advance', 'Greater curvature & left crus mobilized — insert 36 Fr calibration bougie');
                  }
                }
                break;
              }
            }
          }
        } else if (this.rightTool === 'pad') {
          if (this.bleed && !this.bleed.controlled && dist2(p, this.bleed.pos) <= 4.8) {
            this.bleed.pressureHoldTicks++;
            if (this.bleed.pressureHoldTicks >= this.bleed.requiredTicks) {
              this._resolveBleed('Hemostatic clip & gauze tamponade');
            }
          }
        } else if (this.rightTool === 'suction') {
          this.poolMl = Math.max(0, this.poolMl - 0.9);
          this.smoke = Math.max(0, this.smoke - 0.04);
        }
      } else {
        this.smoke = Math.max(0, this.smoke - 0.004);
      }

      if (this.bleed && !this.bleed.controlled) {
        const dt = 0.02;
        const holding = this.rightActive && this.rightTool === 'pad' && dist2(p, this.bleed.pos) <= 4.8;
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
        this.vitals.hr += (76 + 38 * lossFactor + 12 * surge - this.vitals.hr) * 0.04;
        this.vitals.sys += (126 - 34 * lossFactor - 7 * surge - this.vitals.sys) * 0.04;
        this.vitals.dia += (78 - 18 * lossFactor - 3 * surge - this.vitals.dia) * 0.04;
        this.vitals.map = Math.round((this.vitals.sys + 2 * this.vitals.dia) / 3);
        this.vitals.rr += (14 + 6 * lossFactor - this.vitals.rr) * 0.04;
        this.vitals.spo2 += (clamp(99.0 - 2.8 * lossFactor, 88, 100) - this.vitals.spo2) * 0.04;
      }

      if (this.tick % 25 === 0) this._recordVital();
      if (this.tick % 10 === 0) this._recordReplayFrame();
    }

    get readyToFinish() {
      return (
        this.phase === 'specimen_extract' &&
        this.metrics.bougieConfirmed &&
        this.metrics.staplesFired === this.metrics.staplesTotal &&
        this.metrics.leakChecksPassed === this.metrics.leakChecksTotal &&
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
        this.logEvent('operation_complete', 'Sleeve gastrectomy complete: 36 Fr calibrated sleeve, negative leak test & remnant extracted');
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
        version: '6.5.0',
        procedureType: 'gastrectomy',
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
    GASTRECTOMY_CASES,
    GASTRECTOMY_WHO_ITEMS,
    GASTRECTOMY_TOOLS,
    GastrectomyCase,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.OmegaGastrectomy = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
