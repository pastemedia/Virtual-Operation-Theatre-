// Emergency Cesarean Section (Kerr Low-Transverse) & Postpartum Hemorrhage (PPH) Engine (50 Hz)
// Models high-acuity obstetric surgery: vesicouterine peritoneal bladder flap mobilization,
// urinary bladder dome & bilateral uterine artery pedicle protection, Kerr low-transverse hysterotomy,
// Safe Hysterotomy & Bladder View, decision-to-delivery neonatal extraction & APGAR scoring,
// placental delivery, acute uterine atony / PPH crisis control, 0-Vicryl hysterotomy closure,
// Oxytocin + TXA uterotonic tone verification, maternal-fetal physiology & 5 Hz kinematic replay.
(function (root) {
  'use strict';

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const dist2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  const CESAREAN_CASES = {
    fetal_distress_stat: {
      id: 'fetal_distress_stat',
      label: 'Category III Fetal Distress (Stat Low-Transverse C-Section)',
      difficulty: 'Standard',
      patient: {
        id: 'SIM-OB-9102',
        ageSex: '29F (G1P0 · 39w2d)',
        bmi: 27.8,
        asa: 'ASA IIE',
        presentation: 'Active labor @ 6 cm with recurrent late decelerations & sustained fetal bradycardia (FHR 82 bpm). Stat C-section called.',
        ultrasound: 'OB Ultrasound: Singleton cephalic vertex, posterior fundus placenta, normal AFI 11 cm, clear anterior bladder reflection.',
        labs: { wbc: '11.8 K/µL', hb: '11.9 g/dL', tBili: '0.5 mg/dL', alp: '142 U/L', inr: '0.9' },
        allergies: 'NKDA',
      },
      initialFhr: 82,
      adhesionFactor: 1.0,
      bladderDangerRadius: 5.2,
      arteryDangerRadius: 5.0,
      autoPphOnPlacenta: false,
    },
    placenta_previa_pph: {
      id: 'placenta_previa_pph',
      label: 'Complete Placenta Previa w/ Acute Uterine Atony & PPH',
      difficulty: 'Intermediate',
      patient: {
        id: 'SIM-OB-9415',
        ageSex: '34F (G3P2 · 37w0d)',
        bmi: 29.4,
        asa: 'ASA IIIE',
        presentation: 'Painless bright-red vaginal hemorrhage with complete anterior placenta previa; Type & Cross 4u PRBC, TXA & Bakri ready.',
        ultrasound: 'OB Ultrasound: Complete placenta previa covering internal os, hypervascular lower uterine segment, FHR 118 bpm.',
        labs: { wbc: '10.6 K/µL', hb: '10.4 g/dL', tBili: '0.6 mg/dL', alp: '158 U/L', inr: '1.0' },
        allergies: 'Penicillin',
      },
      initialFhr: 118,
      adhesionFactor: 1.12,
      bladderDangerRadius: 5.5,
      arteryDangerRadius: 5.4,
      autoPphOnPlacenta: true,
    },
    repeat_csection_adhesions: {
      id: 'repeat_csection_adhesions',
      label: 'Repeat C-Section w/ Dense Vesicouterine Bladder Adhesions',
      difficulty: 'Advanced',
      patient: {
        id: 'SIM-OB-9830',
        ageSex: '36F (G4P3 · 38w4d)',
        bmi: 31.6,
        asa: 'ASA IIIE',
        presentation: 'History of 2 prior cesarean deliveries with dense bladder-dome scar adherence to anterior lower uterine segment.',
        ultrasound: 'OB Ultrasound: Cephalic vertex, anterior high placenta, thinned lower segment & high-riding bladder reflection.',
        labs: { wbc: '9.9 K/µL', hb: '11.2 g/dL', tBili: '0.5 mg/dL', alp: '149 U/L', inr: '1.0' },
        allergies: 'NKDA',
      },
      initialFhr: 126,
      adhesionFactor: 1.32,
      bladderDangerRadius: 6.3,
      arteryDangerRadius: 5.6,
      autoPphOnPlacenta: false,
    },
  };

  const CESAREAN_WHO_ITEMS = [
    { id: 'identity', label: 'Maternal identity, obstetric consent, gestational age & pediatric NICU resuscitation team confirmed' },
    { id: 'abx_position', label: 'Left uterine displacement (15° tilt), IV Cefazolin + Azithromycin prophylaxis & Foley catheter draining' },
    { id: 'blood_pph', label: 'Type & Screen / Massive Transfusion Protocol, IV Oxytocin, Tranexamic Acid (1 g) & Methergine ready' },
    { id: 'hazards', label: 'Urinary bladder dome, bilateral uterine artery pedicles & ureters safety boundaries briefed' },
    { id: 'equipment', label: 'Bladder blade retractor, #10 scalpel, bandage scissors, Poole suction, ring clamps & 0-Vicryl sutures ready' },
  ];

  const CESAREAN_TOOLS = [
    { id: 'dissector', name: 'Metzenbaum / Bladder Flap', key: '1', hint: 'Reflect vesicouterine peritoneum & displace urinary bladder inferiorly (3/3) off lower uterine segment' },
    { id: 'hook', name: '#10 Scalpel / Bandage Scis', key: '2', hint: 'Create controlled Kerr low-transverse hysterotomy (3/3) strictly medial to uterine artery pedicles' },
    { id: 'suction', name: 'Poole Suction / Placenta', key: '3', hint: 'Evacuate amniotic fluid/blood & sweep placenta cleanly from uterine cavity (3/3) after delivery' },
    { id: 'clipper', name: '0-Vicryl Needle Driver', key: '4', hint: 'Place 4 running-locking hysterotomy closure sutures across lower uterine segment' },
    { id: 'shears', name: 'Uterine Suture Shears', key: '5', hint: 'Trim 0-Vicryl knot tails & inspect hysterotomy suture line hemostasis' },
    { id: 'pad', name: 'Laparotomy Sponge / Pack', key: '6', hint: 'Apply firm bimanual uterine massage / laparotomy sponge tamponade for acute PPH hemorrhage' },
  ];

  class CesareanCase {
    constructor(caseId = 'fetal_distress_stat', options = {}) {
      this.procedureType = 'cesarean';
      this.procedureTitle = 'Emergency Cesarean Section & PPH Control';
      this.config = CESAREAN_CASES[caseId] || CESAREAN_CASES.fetal_distress_stat;
      this.caseId = this.config.id;
      this.engineSource = options.livePulse ? 'PULSE' : 'SYNTHETIC';
      this.tick = 0;
      this.paused = false;
      this.completed = false;

      // Phases: briefing -> abdominal_bladder_flap -> kerr_hysterotomy -> delivery_cord -> hysterotomy_closure -> pph_uterotonic -> complete
      this.phase = 'briefing';

      this.whoChecks = {};
      for (const item of CESAREAN_WHO_ITEMS) this.whoChecks[item.id] = false;

      // Left hand holds suprapubic Doyen Bladder Blade Retractor inferiorly at (0, -8.5)
      this.retractGoal = [0, -8.5];
      this.leftTip = [-12, -12];
      this.rightTip = [14, 10];
      this.leftGrasping = false;
      this.leftLocked = false;
      this.rightTool = 'dissector';
      this.rightActive = false;
      this.jawAngle = 0;
      this.toolDepth = 2.0;

      this.scopeTilt = 0;
      this.scopeZoom = 1.0;
      this.lampIntensity = 90;

      // Obstetric Pelvic Orientation (Pfannenstiel Low-Transverse View):
      // Urinary Bladder Dome sits inferiorly at (0, -14.5)
      // Bilateral Uterine Artery Pedicles ascend along lateral margins at (-15.5, -2.0) and (15.5, -2.0)
      // Lower Uterine Segment Kerr smile spans horizontally from (-8, -1) -> (0, -3) -> (8, -1)
      this.anatomy = {
        bladderCenter: [0.0, -14.5],
        leftUterineCenter: [-15.5, -2.0],
        rightUterineCenter: [15.5, -2.0],
        // Phase 2: Vesicouterine Peritoneal Reflection & Bladder Flap Creation (3 sites)
        bladderFlapSites: [
          { id: 'flap_left', label: 'Incise left vesicouterine peritoneal reflection', pos: [-5.5, -6.5], progress: 0, cleared: false },
          { id: 'flap_mid', label: 'Dissect central bladder dome inferiorly off lower uterine segment', pos: [0.0, -7.2], progress: 0, cleared: false },
          { id: 'flap_right', label: 'Sweep right vesicouterine peritoneal fold safely inferiorly', pos: [5.5, -6.5], progress: 0, cleared: false },
        ],
        // Phase 3: Kerr Low-Transverse Hysterotomy (3 curved segments)
        hysterotomySites: [
          { id: 'hyst_center', label: 'Central transverse lower-segment myometrial entry', pos: [0.0, -1.8], progress: 0, cleared: false },
          { id: 'hyst_left', label: 'Curved superior-left blunt hysterotomy extension (medial to artery)', pos: [-6.0, -0.5], progress: 0, cleared: false },
          { id: 'hyst_right', label: 'Curved superior-right blunt hysterotomy extension (medial to artery)', pos: [6.0, -0.5], progress: 0, cleared: false },
        ],
        // Phase 4 (after neonate delivery): Placental Delivery & Uterine Cavity Sweep (3 sites)
        placentaSites: [
          { id: 'plac_left', label: 'Sweep left fundal placental cotyledons & membranes', pos: [-4.5, 4.0], progress: 0, cleared: false },
          { id: 'plac_center', label: 'Deliver intact placenta & suction uterine cavity', pos: [0.0, 5.2], progress: 0, cleared: false },
          { id: 'plac_right', label: 'Inspect right uterine horn for retained membranes', pos: [4.5, 4.0], progress: 0, cleared: false },
        ],
        // Phase 5: 0-Vicryl Running-Locking Hysterotomy Closure (4 bites)
        closureSites: [
          { id: 'close_l_angle', label: 'Left hysterotomy apex 0-Vicryl anchor stitch', pos: [-6.5, -0.6], placed: false },
          { id: 'close_l_mid', label: 'Left-central full-thickness myometrial bite', pos: [-2.2, -1.7], placed: false },
          { id: 'close_r_mid', label: 'Right-central full-thickness myometrial bite', pos: [2.2, -1.7], placed: false },
          { id: 'close_r_angle', label: 'Right hysterotomy apex 0-Vicryl locking stitch', pos: [6.5, -0.6], placed: false },
        ],
      };

      this.hysterotomySafeConfirmed = false;
      this.neonateDelivered = false;
      this.deliveryTimeS = null;
      this.apgar1Min = null;
      this.apgar5Min = null;
      this.uterineToneFirm = false;
      this.uterineToneLabel = 'Gravid';
      this.bladderInjury = false;
      this.uterineArteryInjury = false;
      this.bleed = null;
      this.poolMl = 0;
      this.smoke = 0;
      this.lastAlarm = null;
      this.ctReviewed = false;

      // Maternal-Fetal Physiology
      this.fhrBpm = this.config.initialFhr;
      this.vitals = {
        hr: this.caseId === 'placenta_previa_pph' ? 98 : 88,
        sys: this.caseId === 'placenta_previa_pph' ? 108 : 118,
        dia: this.caseId === 'placenta_previa_pph' ? 64 : 72,
        map: this.caseId === 'placenta_previa_pph' ? 79 : 87,
        rr: 16,
        spo2: 99.0,
        etco2: 32, // physiologic gestational respiratory alkalosis
        insufflationMmHg: this.fhrBpm, // HUD displays FHR / Tone cleanly
        fhrBpm: this.fhrBpm,
        eblMl: this.caseId === 'placenta_previa_pph' ? 180 : 40,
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
        flapTotal: this.anatomy.bladderFlapSites.length,
        hysterotomyCleared: 0,
        hysterotomyTotal: this.anatomy.hysterotomySites.length,
        hysterotomySafeConfirmed: false,
        neonateDelivered: false,
        deliveryTimeS: null,
        apgar5Min: null,
        placentaCleared: 0,
        placentaTotal: this.anatomy.placentaSites.length,
        closurePlaced: 0,
        closureTotal: this.anatomy.closureSites.length,
        uterineToneFirm: false,
        bladderInjury: false,
        uterineArteryInjury: false,
        eblMl: this.vitals.eblMl,
        activeBleed: false,
        bleedEpisodes: 0,
        bleedsControlled: 0,
        uncontrolledBleedSeconds: 0,
        offTargetActions: 0,
        wrongToolAttempts: 0,
        toolExchanges: 0,
        instrumentCollisions: 0,
        prematureDeliveryAttempts: 0,
        tractionSlips: 0,
        tractionTears: 0,
        tractionQualityRatio: 1,
      };

      this.logEvent('case_loaded', `Loaded ${this.config.label} (${this.config.patient.id}) — FHR ${this.fhrBpm} bpm`);
    }

    get elapsedSeconds() {
      return this.tick / 50;
    }

    get tractionOptimal() {
      return this.leftGrasping && dist2(this.leftTip, this.retractGoal) <= 9.0;
    }

    get cvsCriteria() {
      const flapOk = this.metrics.flapCleared === this.metrics.flapTotal;
      const hystOk = this.metrics.hysterotomyCleared === this.metrics.hysterotomyTotal;
      const safeOk = !this.bladderInjury && !this.uterineArteryInjury;
      return {
        calotCleared: flapOk,
        plateCleared: hystOk,
        twoStructuresOnly: safeOk,
        allMet: flapOk && hystOk && safeOk,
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
        this.logEvent('ct_reviewed', 'Obstetric transabdominal ultrasound reviewed — vertex presentation & placental location mapped');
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
        this.phase = 'abdominal_bladder_flap';
        this.rightTool = 'dissector';
        this.logEvent('who_timeout_complete', 'OB/GYN Emergency WHO Time-Out complete — begin vesicouterine bladder flap mobilization');
        this._recordVital();
        this._recordReplayFrame();
      }
      return true;
    }

    selectTool(toolId) {
      if (!CESAREAN_TOOLS.some((t) => t.id === toolId)) return false;
      if (this.rightTool !== toolId) {
        this.rightTool = toolId;
        this.rightActive = false;
        this.metrics.toolExchanges++;
        this.logEvent('tool_change', `Selected ${CESAREAN_TOOLS.find((t) => t.id === toolId).name}`, { tool: toolId });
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
      this.logEvent('left_grasp', this.leftGrasping ? 'Positioned Doyen bladder blade retractor inferiorly' : 'Released bladder blade');
    }

    autoRetractOptimal() {
      this.leftTip = [this.retractGoal[0], this.retractGoal[1]];
      this.leftGrasping = true;
      this.leftLocked = true;
      this.logEvent('retraction_set', 'Doyen bladder blade locked protecting urinary bladder dome inferiorly');
      return true;
    }

    confirmCVS() {
      if (!this.cvsCriteria.allMet) {
        this.lastAlarm = { level: 'warn', text: 'Reflect bladder flap (3/3) & open Kerr low-transverse hysterotomy (3/3) safely first!' };
        return false;
      }
      if (!this.hysterotomySafeConfirmed) {
        this.hysterotomySafeConfirmed = true;
        this.metrics.hysterotomySafeConfirmed = true;
        if (this.phase === 'kerr_hysterotomy') this.phase = 'delivery_cord';
        this.lastAlarm = { level: 'ok', text: 'Safe Hysterotomy & Bladder View confirmed ✓ — click "Deliver Neonate & Clamp Cord"!' };
        this.logEvent('hysterotomy_safe_confirmed', 'Safe Hysterotomy & Bladder Flap View confirmed — bladder displaced & uterine arteries intact');
      }
      return true;
    }

    deliverNeonate() {
      if (!this.hysterotomySafeConfirmed) {
        this.metrics.prematureDeliveryAttempts++;
        this.lastAlarm = { level: 'high', text: 'SAFETY STOP: Confirm Safe Hysterotomy & Bladder View before neonatal delivery!' };
        this.logEvent('premature_delivery_blocked', 'Blocked neonatal delivery prior to Safe Hysterotomy confirmation');
        return false;
      }
      if (this.phase !== 'delivery_cord' || this.neonateDelivered) return false;
      this.neonateDelivered = true;
      this.deliveryTimeS = Number(this.elapsedSeconds.toFixed(1));
      const fastDelivery = this.deliveryTimeS <= 90;
      this.apgar1Min = fastDelivery ? 8 : 7;
      this.apgar5Min = fastDelivery && !this.bladderInjury && !this.uterineArteryInjury ? 9 : 8;
      this.metrics.neonateDelivered = true;
      this.metrics.deliveryTimeS = this.deliveryTimeS;
      this.metrics.apgar5Min = this.apgar5Min;
      this.uterineToneLabel = this.config.autoPphOnPlacenta ? 'Boggy / Atonic' : 'Postpartum';
      this.fhrBpm = 148; // Vigorous crying neonate HR handed off to NICU
      this.vitals.fhrBpm = this.fhrBpm;
      this.lastAlarm = {
        level: 'ok',
        text: `Neonate delivered @ ${this.deliveryTimeS}s (APGAR ${this.apgar1Min}/${this.apgar5Min}) ✓ — sweep placenta with Poole Suction [3]!`,
      };
      this.logEvent('neonate_delivered', `Atraumatic vertex delivery @ ${this.deliveryTimeS}s — cord clamped, APGAR ${this.apgar1Min}/${this.apgar5Min} to NICU`);
      return true;
    }

    confirmUterineTone() {
      if (this.phase !== 'pph_uterotonic') return false;
      if (this.bleed && !this.bleed.controlled) {
        this.lastAlarm = { level: 'high', text: 'Tamponade active postpartum hemorrhage with Laparotomy Sponge [6] before uterotonic sign-off!' };
        return false;
      }
      this.uterineToneFirm = true;
      this.uterineToneLabel = 'Firm (Oxytocin+TXA ✓)';
      this.metrics.uterineToneFirm = true;
      this.lastAlarm = { level: 'ok', text: 'IV Oxytocin + 1g TXA administered — Uterus firm, dry hysterotomy hemostasis confirmed ✓!' };
      this.logEvent('uterine_tone_confirmed', 'IV Oxytocin + 1g TXA given; uterine fundus firm below umbilicus with hemostatic closure');
      return true;
    }

    triggerArterialBleed(origin = 'Acute Postpartum Uterine Atony / Placental Bed Hemorrhage') {
      if (this.bleed && !this.bleed.controlled) return;
      this.bleed = {
        pos: [0.0, 2.0],
        source: 'uterine_vessel',
        origin,
        rateMlPerSec: 18.0,
        pressureHoldTicks: 0,
        requiredTicks: 32,
        controlled: false,
      };
      this.uterineToneLabel = 'Atonic PPH!';
      this.metrics.activeBleed = true;
      this.metrics.bleedEpisodes++;
      this.lastAlarm = { level: 'high', text: `POSTPARTUM HEMORRHAGE: ${origin} — apply bimanual Laparotomy Sponge tamponade [6]!` };
      this.logEvent('bleed_onset', origin);
    }

    _resolveBleed(method) {
      if (!this.bleed || this.bleed.controlled) return;
      this.bleed.controlled = true;
      this.metrics.activeBleed = false;
      this.metrics.bleedsControlled++;
      this.uterineToneLabel = 'Controlled (Bimanual ✓)';
      this.lastAlarm = { level: 'ok', text: `Postpartum hemorrhage controlled via ${method} ✓` };
      this.logEvent('bleed_controlled', `Obstetric hemorrhage controlled via ${method}`);
    }

    performDiscreteAction() {
      if (this.paused || this.completed || this.phase === 'briefing') return { ok: false, reason: 'inactive' };
      const p = this.rightTip;

      if (
        dist2(p, this.anatomy.leftUterineCenter) <= this.config.arteryDangerRadius ||
        dist2(p, this.anatomy.rightUterineCenter) <= this.config.arteryDangerRadius
      ) {
        if (!this.uterineArteryInjury) {
          this.uterineArteryInjury = true;
          this.metrics.uterineArteryInjury = true;
          this.lastAlarm = { level: 'high', text: 'CRITICAL SAFETY EVENT: Lateral extension into Uterine Artery Pedicle! Tamponade [6] immediately!' };
          this.logEvent('uterine_artery_injury', 'Iatrogenic laceration of uterine artery pedicle');
          this.triggerArterialBleed('Uterine artery pedicle laceration');
        }
        return { ok: false, reason: 'uterine_artery_injury' };
      }

      if (this.rightTool === 'clipper') {
        if (this.phase === 'hysterotomy_closure') {
          for (const site of this.anatomy.closureSites) {
            if (!site.placed && dist2(p, site.pos) <= 4.3) {
              site.placed = true;
              this.metrics.closurePlaced = this.anatomy.closureSites.filter((s) => s.placed).length;
              this.logEvent('hysterotomy_stitch_placed', `Placed ${site.label}`, { zone: site.id });
              if (this.metrics.closurePlaced === this.metrics.closureTotal) {
                this.phase = 'pph_uterotonic';
                this.lastAlarm = { level: 'ok', text: '4/4 0-Vicryl hysterotomy closure complete ✓ — click "Administer Oxytocin + TXA & Check Tone"!' };
                this.logEvent('phase_advance', 'Kerr low-transverse hysterotomy closed hemostatically — proceed to Oxytocin/TXA tone check');
              }
              return { ok: true, action: 'hysterotomy_stitch_placed', zone: site.id };
            }
          }
          this.metrics.offTargetActions++;
          this.lastAlarm = { level: 'warn', text: 'Place 0-Vicryl closure bites across the 4 cyan Kerr hysterotomy margin targets.' };
          return { ok: false, reason: 'off_target' };
        }
        this.metrics.wrongToolAttempts++;
        this.lastAlarm = { level: 'warn', text: '0-Vicryl Needle Driver [4] is used during Hysterotomy Closure after placental delivery.' };
        return { ok: false, reason: 'wrong_phase' };
      }

      if (this.rightTool === 'shears') {
        this.logEvent('suture_trimmed', 'Trimmed 0-Vicryl suture tails & confirmed dry hysterotomy line');
        return { ok: true, action: 'suture_trimmed' };
      }

      this.metrics.wrongToolAttempts++;
      this.lastAlarm = { level: 'warn', text: 'Hold Click/Space for Bladder Flap [1], Kerr Scalpel [2], Poole Suction [3], or Tamponade Pack [6].' };
      return { ok: false, reason: 'wrong_tool' };
    }

    _checkFlapDone() {
      if (this.phase === 'abdominal_bladder_flap' && this.metrics.flapCleared === this.metrics.flapTotal) {
        this.phase = 'kerr_hysterotomy';
        this.lastAlarm = { level: 'ok', text: 'Bladder flap safely displaced ✓ — switch to #10 Scalpel / Bandage Scissors [2] for Kerr hysterotomy!' };
        this.logEvent('phase_advance', 'Vesicouterine bladder flap reflected — proceed to Kerr low-transverse hysterotomy');
      }
    }

    _checkPlacentaDone() {
      if (this.phase === 'delivery_cord' && this.metrics.placentaCleared === this.metrics.placentaTotal) {
        this.phase = 'hysterotomy_closure';
        this.logEvent('placenta_delivered', 'Intact placenta & membranes delivered; uterine cavity swept clear');
        if (this.config.autoPphOnPlacenta) {
          this.triggerArterialBleed('Complete Placenta Previa — Acute Lower-Segment Uterine Atony PPH');
        } else {
          this.lastAlarm = { level: 'ok', text: 'Placenta delivered intact ✓ — select 0-Vicryl Needle Driver [4] to close hysterotomy (4 bites)!' };
        }
      }
    }

    step() {
      if (this.paused || this.completed || this.phase === 'briefing') return;
      this.tick++;

      const p = this.rightTip;
      if (dist2(this.leftTip, p) < 2.0 && this.rightActive) {
        if (this.tick % 25 === 0) this.metrics.instrumentCollisions++;
      }

      if (this.phase === 'abdominal_bladder_flap' || this.phase === 'kerr_hysterotomy') {
        this.tractionTotalTicks++;
        if (this.tractionOptimal) this.tractionGoodTicks++;
        this.metrics.tractionQualityRatio = Number(
          (this.tractionGoodTicks / Math.max(1, this.tractionTotalTicks)).toFixed(3)
        );
      }

      if (this.rightActive) {
        // Bladder Dome & Bilateral Uterine Artery Pedicle Hazard Checks
        if (this.rightTool === 'dissector' || this.rightTool === 'hook') {
          if (dist2(p, this.anatomy.bladderCenter) <= this.config.bladderDangerRadius) {
            if (!this.bladderInjury) {
              this.bladderInjury = true;
              this.metrics.bladderInjury = true;
              this.lastAlarm = { level: 'high', text: 'CRITICAL SAFETY EVENT: Iatrogenic Cystotomy (Urinary Bladder Dome Laceration)!' };
              this.logEvent('bladder_injury', 'Iatrogenic cystotomy of urinary bladder dome');
            }
          }
          if (
            this.rightTool === 'hook' &&
            (dist2(p, this.anatomy.leftUterineCenter) <= this.config.arteryDangerRadius ||
              dist2(p, this.anatomy.rightUterineCenter) <= this.config.arteryDangerRadius)
          ) {
            if (!this.uterineArteryInjury) {
              this.uterineArteryInjury = true;
              this.metrics.uterineArteryInjury = true;
              this.lastAlarm = { level: 'high', text: 'CRITICAL SAFETY EVENT: Lateral hysterotomy lacerated Uterine Artery Pedicle!' };
              this.logEvent('uterine_artery_injury', 'Lateral hysterotomy extension lacerated uterine artery');
              this.triggerArterialBleed('Lateral uterine artery pedicle hemorrhage');
            }
          }
        }

        if (this.rightTool === 'dissector' && this.phase === 'abdominal_bladder_flap') {
          const factor = this.tractionOptimal ? 1.0 : 0.48;
          for (const site of this.anatomy.bladderFlapSites) {
            if (site.cleared) continue;
            if (dist2(p, site.pos) <= 4.3) {
              site.progress = clamp(site.progress + (0.068 * factor) / this.config.adhesionFactor, 0, 1);
              if (site.progress >= 1) {
                site.cleared = true;
                this.metrics.flapCleared = this.anatomy.bladderFlapSites.filter((s) => s.cleared).length;
                this.logEvent('bladder_flap_cleared', `Completed ${site.label}`, { zone: site.id });
                this._checkFlapDone();
              }
              break;
            }
          }
        } else if (this.rightTool === 'hook' && this.phase === 'kerr_hysterotomy') {
          for (const site of this.anatomy.hysterotomySites) {
            if (site.cleared) continue;
            if (dist2(p, site.pos) <= 4.3) {
              site.progress = clamp(site.progress + 0.065, 0, 1);
              if (site.progress >= 1) {
                site.cleared = true;
                this.metrics.hysterotomyCleared = this.anatomy.hysterotomySites.filter((s) => s.cleared).length;
                this.logEvent('hysterotomy_opened', `Completed ${site.label}`, { zone: site.id });
              }
              break;
            }
          }
        } else if (this.rightTool === 'suction') {
          this.poolMl = Math.max(0, this.poolMl - 1.2);
          if (this.phase === 'delivery_cord' && this.neonateDelivered) {
            for (const site of this.anatomy.placentaSites) {
              if (site.cleared) continue;
              if (dist2(p, site.pos) <= 4.6) {
                site.progress = clamp(site.progress + 0.065, 0, 1);
                if (site.progress >= 1) {
                  site.cleared = true;
                  this.metrics.placentaCleared = this.anatomy.placentaSites.filter((s) => s.cleared).length;
                  this.logEvent('placenta_swept', `Completed ${site.label}`, { zone: site.id });
                  this._checkPlacentaDone();
                }
                break;
              }
            }
          }
        } else if (this.rightTool === 'pad') {
          if (this.bleed && !this.bleed.controlled && dist2(p, this.bleed.pos) <= 6.0) {
            this.bleed.pressureHoldTicks++;
            if (this.bleed.pressureHoldTicks >= this.bleed.requiredTicks) {
              this._resolveBleed('Bimanual Uterine Compression & Laparotomy Sponge Tamponade');
            }
          }
        }
      }

      if (this.bleed && !this.bleed.controlled) {
        const dt = 0.02;
        const holding = this.rightActive && this.rightTool === 'pad' && dist2(p, this.bleed.pos) <= 6.0;
        const loss = this.bleed.rateMlPerSec * (holding ? 0.14 : 1.0) * dt;
        this.vitals.eblMl += loss;
        this.poolMl = clamp(this.poolMl + loss * 0.75, 0, 200);
        this.bleedActiveTicks++;
        this.metrics.uncontrolledBleedSeconds = Number((this.bleedActiveTicks / 50).toFixed(2));
        this.metrics.eblMl = Number(this.vitals.eblMl.toFixed(1));
      }

      if (this.engineSource !== 'PULSE') {
        const lossFactor = clamp((this.vitals.eblMl - 40) / 900, 0, 1);
        const surge = this.bleed && !this.bleed.controlled ? 1 : 0;
        const baseHr = this.uterineToneFirm ? 82 : 88;
        this.vitals.hr += (baseHr + 42 * lossFactor + 14 * surge - this.vitals.hr) * 0.04;
        this.vitals.sys += (118 - 38 * lossFactor - 8 * surge - this.vitals.sys) * 0.04;
        this.vitals.dia += (72 - 20 * lossFactor - 4 * surge - this.vitals.dia) * 0.04;
        this.vitals.map = Math.round((this.vitals.sys + 2 * this.vitals.dia) / 3);
        this.vitals.rr += (16 + 7 * lossFactor - this.vitals.rr) * 0.04;
        this.vitals.spo2 += (clamp(99.0 - 3.0 * lossFactor, 86, 100) - this.vitals.spo2) * 0.04;
        this.vitals.insufflationMmHg = this.fhrBpm;
      }

      if (this.tick % 25 === 0) this._recordVital();
      if (this.tick % 10 === 0) this._recordReplayFrame();
    }

    get readyToFinish() {
      return (
        this.phase === 'pph_uterotonic' &&
        this.metrics.hysterotomySafeConfirmed &&
        this.metrics.neonateDelivered &&
        this.metrics.placentaCleared === this.metrics.placentaTotal &&
        this.metrics.closurePlaced === this.metrics.closureTotal &&
        this.metrics.uterineToneFirm &&
        !this.metrics.activeBleed &&
        this.poolMl <= 12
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
          `Emergency Cesarean Section complete: Neonate delivered @ ${this.deliveryTimeS}s (APGAR ${this.apgar1Min}/${this.apgar5Min}), 4/4 Kerr closure, firm uterine tone & hemostasis`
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
        fhrBpm: this.fhrBpm,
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
        version: '6.9.0',
        procedureType: 'cesarean',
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
    CESAREAN_CASES,
    CESAREAN_WHO_ITEMS,
    CESAREAN_TOOLS,
    CesareanCase,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.OmegaCesarean = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
