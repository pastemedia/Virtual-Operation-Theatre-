// Omega Virtual OT 9.0 — Multi-Specialty Operating Theatre Controller
// Supports 12 Specialties (36 Clinical Cases) with Lofted Sculpted Full-Body 3D OR,
// Real-Time 1,008-Vertex Deformable Soft-Tissue Cut & Suture, Volumetric DICOM/RLE MPR+MIP & HU Probe,
// WebXR Stereoscopic VR + Dual-Rumble Haptics, Live Perf HUD, PK/Ventilator Physiology & Team Sync.
(function () {
  'use strict';

  const { CLINICAL_CASES, WHO_CHECKLIST_ITEMS, TOOLS, CholecystectomyCase } = window.OmegaCholecystectomy;
  const { APPENDECTOMY_CASES, APPENDECTOMY_WHO_ITEMS, APPENDECTOMY_TOOLS, AppendectomyCase } = window.OmegaAppendectomy;
  const { VASCULAR_CASES, VASCULAR_WHO_ITEMS, VASCULAR_TOOLS, VascularCase } = window.OmegaVascular;
  const { HERNIA_CASES, HERNIA_WHO_ITEMS, HERNIA_TOOLS, HerniaTAPPCase } = window.OmegaHernia;
  const { THORACOSTOMY_CASES, THORACOSTOMY_WHO_ITEMS, THORACOSTOMY_TOOLS, ThoracostomyCase } = window.OmegaThoracostomy;
  const { GASTRECTOMY_CASES, GASTRECTOMY_WHO_ITEMS, GASTRECTOMY_TOOLS, GastrectomyCase } = window.OmegaGastrectomy;
  const { CRIC_CASES, CRIC_WHO_ITEMS, CRIC_TOOLS, CricothyroidotomyCase } = window.OmegaCricothyroidotomy;
  const { COLECTOMY_CASES, COLECTOMY_WHO_ITEMS, COLECTOMY_TOOLS, ColectomyCase } = window.OmegaColectomy;
  const { CRANIOTOMY_CASES, CRANIOTOMY_WHO_ITEMS, CRANIOTOMY_TOOLS, CraniotomyCase } = window.OmegaCraniotomy;
  const { CESAREAN_CASES, CESAREAN_WHO_ITEMS, CESAREAN_TOOLS, CesareanCase } = window.OmegaCesarean;
  const { ORTHO_CASES, ORTHO_WHO_ITEMS, ORTHO_TOOLS, OrthopedicsCase } = window.OmegaOrthopedics;
  const { CABG_CASES, CABG_WHO_ITEMS, CABG_TOOLS, CabgCase } = window.OmegaCabg;
  const { evaluateOSATS, buildOperativeNote } = window.OmegaOSATS;
  const { analyzeKinematics, renderKinematicFrame, renderVitalsChart } = window.OmegaReplay;
  const { computeProgression, renderCurriculumCharts } = window.OmegaCurriculum;
  const { generateCoachingPlan, renderOsatsRadarCanvas, computeCohortLeaderboard } = window.OmegaCoach;
  const {
    classifyTissueDepth,
    applyFulcrumMapping,
    AnesthesiaPKEngine,
    evaluateFreehandIncision,
    evaluateFreehandSuturing,
    validateCustomAnatomyCase,
  } = window.OmegaMechanics80;
  const { CLINICAL_REFERENCE } = window.OmegaProcedureSpecs;
  const {
    buildVolumeFromDicomFiles,
    buildVolumeFromDicomFilesAsync,
    buildSyntheticVolume,
    sampleVolumeHU,
    renderVolumeMpr,
  } = window.OmegaDicomVolume;
  const {
    decompressIfGzip,
    parseNiftiVolume,
    parseEcgData,
    renderEcgPaperCanvas,
    parseClinicalReport,
    parseClinicalReportAsync,
    renderRadiographImage,
    detectMedicalFileKind,
  } = window.OmegaMedicalImport;
  const { HapticFeedbackEngine, WebXRBridge, ORVoiceAssistant } = window.OmegaXRHaptics;
  const { DEFAULT_OSCE_PRESETS, DEFAULT_OSCE_CIRCUITS, normalizeScenario, evaluateOSCE, evaluateOSCECircuit } = window.OmegaExam;
  const { ORAudioEngine } = window.OmegaAudio;
  const { drawCTSlice, parseDicomSlice } = window.OmegaCT;
  const { LaparoscopicScene } = window.OmegaScene;

  const $ = (id) => document.getElementById(id);
  const STORAGE_KEY_SURGEONS = 'omega.v6.surgeons';
  const STORAGE_KEY_CASES = 'omega.v6.cases';
  const STORAGE_KEY_SCENARIOS = 'omega.v6.scenarios';

  const pkEngine = new AnesthesiaPKEngine();
  const haptics = new HapticFeedbackEngine();
  const webxr = new WebXRBridge();
  const voiceAssistant = new ORVoiceAssistant();
  let activeIsoPreset = 'auto';
  let activeMprPlane = 'axial';
  let volumetricMode = false;
  let activeVolume = null;
  let mprCursor = { u: 0.5, v: 0.5 };
  let lastHuProbe = null;
  let importedDicom = null;
  let importedMedical = {
    volume: null,
    imageRecord: null,
    ecg: null,
    report: null,
    pdfUrl: null,
    applied: false,
    invertGrayscale: false,
    imgBright: 1.0,
    imgContrast: 1.0,
    streamEcgLive: true,
    ecgScrollIdx: 0,
    savedRecords: [],
  };
  let deformableSutureIdx = 0;
  let attendingPin = '';
  let attendingUnlocked = false;
  let teamRole = 'surgeon';
  let teamLastSeq = 0;
  let orbitDragActive = false;
  let orbitLastX = 0;
  let orbitLastY = 0;
  let authorMapState = { lesionX: 0, lesionY: 0, dangerX: 8, dangerY: -6 };
  let sutureLabState = {
    mode: 'incision', // 'incision' | 'suture'
    drawing: false,
    stroke: [],
    bites: [],
    pendingEntry: null,
    knots: [],
    depthMm: 5.5,
  };

  const PROCEDURES = {
    cholecystectomy: {
      title: 'Laparoscopic Cholecystectomy',
      cases: CLINICAL_CASES,
      whoItems: WHO_CHECKLIST_ITEMS,
      tools: TOOLS,
      ctHeading: 'Pre-Op Hepatobiliary Axial CT (RUQ)',
      safetyHeading: 'Strasberg Critical View of Safety',
      retractLabel: 'Lock Hartmann Retraction',
      defaultCase: 'standard_cholelithiasis',
      phases: [
        { id: 'briefing', label: '1. WHO Time-Out' },
        { id: 'exposure', label: '2. Exposure' },
        { id: 'calot_dissection', label: '3. Calot Dissect' },
        { id: 'cvs_verification', label: '4. CVS Verify' },
        { id: 'clip_divide', label: '5. Clip & Divide' },
        { id: 'bed_hemostasis', label: '6. Bed & Check' },
      ],
      create: (caseId) => new CholecystectomyCase(caseId),
    },
    appendectomy: {
      title: 'Laparoscopic Appendectomy',
      cases: APPENDECTOMY_CASES,
      whoItems: APPENDECTOMY_WHO_ITEMS,
      tools: APPENDECTOMY_TOOLS,
      ctHeading: 'Pre-Op RLQ / Pelvic Axial CT',
      safetyHeading: 'Cecal-Appendiceal Base & Ureter View',
      retractLabel: 'Lock Appendix Elevation',
      defaultCase: 'uncomplicated_appendicitis',
      phases: [
        { id: 'briefing', label: '1. WHO Time-Out' },
        { id: 'exposure', label: '2. Elevation' },
        { id: 'mesoappendix', label: '3. Mesoappendix' },
        { id: 'base_ligation', label: '4. Base Ligation' },
        { id: 'division', label: '5. Divide Base' },
        { id: 'stump_lavage', label: '6. Lavage & Bag' },
      ],
      create: (caseId) => new AppendectomyCase(caseId),
    },
    vascular: {
      title: 'Vascular Trauma & Arterial Repair',
      cases: VASCULAR_CASES,
      whoItems: VASCULAR_WHO_ITEMS,
      tools: VASCULAR_TOOLS,
      ctHeading: 'Pre-Op Arterial CT Angiography (CTA)',
      safetyHeading: 'Vascular Control & Intimal Prep',
      retractLabel: 'Stabilize Vessel Wall',
      defaultCase: 'femoral_laceration',
      phases: [
        { id: 'briefing', label: '1. Trauma Time-Out' },
        { id: 'control', label: '2. Clamp Control' },
        { id: 'debride_prepare', label: '3. Debride & Prep' },
        { id: 'anastomosis', label: '4. 5-0 Prolene' },
        { id: 'unclamp_flow', label: '5. Unclamp Flow' },
        { id: 'doppler_check', label: '6. Doppler Check' },
      ],
      create: (caseId) => new VascularCase(caseId),
    },
    hernia: {
      title: 'Laparoscopic Inguinal Hernia Repair (TAPP)',
      cases: HERNIA_CASES,
      whoItems: HERNIA_WHO_ITEMS,
      tools: HERNIA_TOOLS,
      ctHeading: 'Pre-Op Pelvic / Inguinal Axial CT',
      safetyHeading: 'Critical View of Myopectineal Orifice (CV-MPO)',
      retractLabel: 'Retract Peritoneal Flap',
      defaultCase: 'indirect_inguinal',
      phases: [
        { id: 'briefing', label: '1. WHO Time-Out' },
        { id: 'peritoneal_flap', label: '2. Peritoneal Flap' },
        { id: 'sac_reduction', label: '3. Sac & Cord' },
        { id: 'mpo_verification', label: '4. CV-MPO Verify' },
        { id: 'mesh_fixation', label: '5. Mesh & Tacks' },
        { id: 'peritoneal_closure', label: '6. Flap Closure' },
      ],
      create: (caseId) => new HerniaTAPPCase(caseId),
    },
    thoracostomy: {
      title: 'Emergency Tube Thoracostomy',
      cases: THORACOSTOMY_CASES,
      whoItems: THORACOSTOMY_WHO_ITEMS,
      tools: THORACOSTOMY_TOOLS,
      ctHeading: 'Pre-Op Thoracic Axial CT (Right Chest)',
      safetyHeading: '360° Finger Thoracostomy & Pleural Safety',
      retractLabel: 'Stabilize 5th ICS Wall',
      defaultCase: 'tension_pneumothorax',
      phases: [
        { id: 'briefing', label: '1. ATLS Time-Out' },
        { id: 'landmark_incision', label: '2. 5th Rib Incision' },
        { id: 'blunt_dissection', label: '3. Kelly Pleura Pop' },
        { id: 'finger_sweep', label: '4. 360° Finger Sweep' },
        { id: 'tube_insertion', label: '5. 32 Fr & Re-Expand' },
        { id: 'secure_verify', label: '6. Silk & Tidaling' },
      ],
      create: (caseId) => new ThoracostomyCase(caseId),
    },
    gastrectomy: {
      title: 'Laparoscopic Sleeve Gastrectomy',
      cases: GASTRECTOMY_CASES,
      whoItems: GASTRECTOMY_WHO_ITEMS,
      tools: GASTRECTOMY_TOOLS,
      ctHeading: 'Pre-Op Upper GI Bariatric Axial CT',
      safetyHeading: '36 Fr Bougie & Incisura Calibration View',
      retractLabel: 'Retract Greater Curvature',
      defaultCase: 'standard_obesity',
      phases: [
        { id: 'briefing', label: '1. Bariatric Time-Out' },
        { id: 'greater_curve', label: '2. Short Gastrics' },
        { id: 'bougie_calibration', label: '3. 36 Fr Bougie' },
        { id: 'staple_transection', label: '4. 5× EndoGIA' },
        { id: 'hemostasis_leak', label: '5. Leak Test' },
        { id: 'specimen_extract', label: '6. Extract Remnant' },
      ],
      create: (caseId) => new GastrectomyCase(caseId),
    },
    cricothyroidotomy: {
      title: 'Emergency Surgical Cricothyroidotomy',
      cases: CRIC_CASES,
      whoItems: CRIC_WHO_ITEMS,
      tools: CRIC_TOOLS,
      ctHeading: 'Emergency Cervical Airway Axial CT (CICO)',
      safetyHeading: 'Laryngeal Handshake & Intratracheal Bougie',
      retractLabel: 'Laryngeal Handshake (Thyroid)',
      defaultCase: 'facial_trauma_cico',
      phases: [
        { id: 'briefing', label: '1. CICO Declared' },
        { id: 'laryngeal_handshake', label: '2. Vertical Skin' },
        { id: 'membrane_incision', label: '3. Membrane Stab' },
        { id: 'bougie_confirmation', label: '4. Bougie Clicks' },
        { id: 'tube_ventilation', label: '5. 6.0 ETT & EtCO2' },
        { id: 'tube_fixation', label: '6. 2-0 Silk Fix' },
      ],
      create: (caseId) => new CricothyroidotomyCase(caseId),
    },
    colectomy: {
      title: 'Laparoscopic Right Hemicolectomy',
      cases: COLECTOMY_CASES,
      whoItems: COLECTOMY_WHO_ITEMS,
      tools: COLECTOMY_TOOLS,
      ctHeading: 'Pre-Op Colorectal Staging Axial CT (CME)',
      safetyHeading: 'Retroperitoneal Duodenum, Ureter & SMV View',
      retractLabel: 'Bowstring Ileocolic Pedicle',
      defaultCase: 'cecal_adenocarcinoma',
      phases: [
        { id: 'briefing', label: '1. Oncology Time-Out' },
        { id: 'medial_mobilization', label: '2. Medial Toldt' },
        { id: 'pedicle_control', label: '3. High Ligation' },
        { id: 'lateral_flexure', label: '4. Flexure & Divide' },
        { id: 'resection_anastomosis', label: '5. Stapled Anast.' },
        { id: 'icg_extraction', label: '6. ICG & Extract' },
      ],
      create: (caseId) => new ColectomyCase(caseId),
    },
    craniotomy: {
      title: 'Emergency Burr Hole Craniotomy (EDH)',
      cases: CRANIOTOMY_CASES,
      whoItems: CRANIOTOMY_WHO_ITEMS,
      tools: CRANIOTOMY_TOOLS,
      ctHeading: 'Emergency Non-Contrast Traumatic Head CT (EDH)',
      safetyHeading: 'Cranial Hemostasis Safety View (EDH & MMA)',
      retractLabel: 'Lock Weitlaner Scalp Retractor',
      defaultCase: 'temporal_edh_lucid',
      phases: [
        { id: 'briefing', label: '1. Neuro Time-Out' },
        { id: 'scalp_exposure', label: '2. Pterion Expose' },
        { id: 'burr_craniotomy', label: '3. Burr Hole' },
        { id: 'clot_evacuation', label: '4. EDH Evacuate' },
        { id: 'mma_hemostasis', label: '5. MMA Bipolar' },
        { id: 'tackup_closure', label: '6. Tack-Up & ICP' },
      ],
      create: (caseId) => new CraniotomyCase(caseId),
    },
    cesarean: {
      title: 'Emergency Cesarean Section & PPH Control',
      cases: CESAREAN_CASES,
      whoItems: CESAREAN_WHO_ITEMS,
      tools: CESAREAN_TOOLS,
      ctHeading: 'Pre-Op Obstetric Transabdominal Ultrasound (OB/GYN)',
      safetyHeading: 'Safe Kerr Hysterotomy & Urinary Bladder View',
      retractLabel: 'Lock Doyen Bladder Blade',
      defaultCase: 'fetal_distress_stat',
      phases: [
        { id: 'briefing', label: '1. OB Time-Out' },
        { id: 'abdominal_bladder_flap', label: '2. Bladder Flap' },
        { id: 'kerr_hysterotomy', label: '3. Kerr Smile' },
        { id: 'delivery_cord', label: '4. Delivery & Plac.' },
        { id: 'hysterotomy_closure', label: '5. 0-Vicryl Close' },
        { id: 'pph_uterotonic', label: '6. Oxytocin & Tone' },
      ],
      create: (caseId) => new CesareanCase(caseId),
    },
    orthopedics: {
      title: 'Intramedullary Femoral Shaft Nailing (ORIF)',
      cases: ORTHO_CASES,
      whoItems: ORTHO_WHO_ITEMS,
      tools: ORTHO_TOOLS,
      ctHeading: 'Pre-Op AP / Lateral Femur C-Arm Fluoroscopy',
      safetyHeading: 'Anatomic Reduction & Central Guidewire C-Arm View',
      retractLabel: 'Lock Fracture Table Traction',
      defaultCase: 'midshaft_transverse_femur',
      phases: [
        { id: 'briefing', label: '1. Ortho Time-Out' },
        { id: 'fracture_reduction', label: '2. Closed Reduce' },
        { id: 'entry_guidewire', label: '3. Entry & Wire' },
        { id: 'canal_reaming', label: '4. IM Reaming' },
        { id: 'nail_interlock', label: '5. Nail & 4 Bolts' },
        { id: 'fluoro_verify', label: '6. Final C-Arm' },
      ],
      create: (caseId) => new OrthopedicsCase(caseId),
    },
    cabg: {
      title: 'Off-Pump CABG (LIMA-to-LAD)',
      cases: CABG_CASES,
      whoItems: CABG_WHO_ITEMS,
      tools: CABG_TOOLS,
      ctHeading: 'Pre-Op Coronary Angiography (LAO Cranial)',
      safetyHeading: 'Brisk LIMA Free-Flow & Clean Mid-LAD Safety View',
      retractLabel: 'Lock Octopus Heart Stabilizer',
      defaultCase: 'proximal_lad_stenosis',
      phases: [
        { id: 'briefing', label: '1. Cardiac Time-Out' },
        { id: 'epicardial_exposure', label: '2. LAD Expose' },
        { id: 'lad_arteriotomy', label: '3. Arteriotomy' },
        { id: 'shunt_prep', label: '4. IC Shunt & LIMA' },
        { id: 'lima_anastomosis', label: '5. 8-0 Prolene' },
        { id: 'ttfm_verify', label: '6. TTFM Verify' },
      ],
      create: (caseId) => new CabgCase(caseId),
    },
  };

  const DEFAULT_SURGEONS = [
    { id: 'surg_1', name: 'Dr. A. Sharma', role: 'PGY-3 Resident', specialty: 'General Surgery', institution: 'Surgical Simulation Center' },
    { id: 'surg_2', name: 'Dr. E. Chen', role: 'MIS Fellow', specialty: 'Minimally Invasive Surgery', institution: 'Surgical Simulation Center' },
  ];

  let apiOnline = false;
  let surgeons = [];
  let savedCases = [];
  let customScenarios = [];
  let activeExam = null;
  let activeCircuit = null; // { circuit, index, results: [] }
  let examCrisisTriggered = false;
  let anesthesiaState = { bolusCount: 0, txaGiven: false, pressorCount: 0 };
  let activeSurgeonId = 'surg_1';
  let activeProcedure = 'cholecystectomy';
  let sim = PROCEDURES.cholecystectomy.create('standard_cholelithiasis');
  let scene = null;
  const audio = new ORAudioEngine();
  let lastDebriefRecord = null;
  let lastSavedCaseId = null;
  let reviewingCaseId = null;
  let replayState = { record: null, timeS: 0, maxS: 1, playing: false, speed: 1 };
  let ecgPhase = 0;
  let alarmTimeout = null;
  let lastAlarmText = '';
  const keysDown = new Set();

  const procMeta = () => PROCEDURES[activeProcedure] || PROCEDURES.cholecystectomy;

  // --- Backend Storage Adapter ---
  async function initBackend() {
    try {
      const res = await fetch('/api/status', { cache: 'no-store' });
      if (res.ok) {
        const status = await res.json();
        apiOnline = true;
        const badge = $('engineBadge');
        if (status.livePulse) {
          badge.textContent = 'PULSE LIVE + SQLITE';
          badge.className = 'badge live';
        } else {
          badge.textContent = 'DESKTOP SQLITE · OFFLINE ENGINE';
          badge.className = 'badge';
        }
        await loadSurgeonsAndCases();
        return;
      }
    } catch {
      apiOnline = false;
    }
    $('engineBadge').textContent = 'STANDALONE · LOCAL STORAGE';
    loadLocalState();
    renderSurgeonSelector();
  }

  function loadLocalState() {
    try {
      surgeons = JSON.parse(localStorage.getItem(STORAGE_KEY_SURGEONS) || 'null') || DEFAULT_SURGEONS.slice();
      savedCases = JSON.parse(localStorage.getItem(STORAGE_KEY_CASES) || '[]');
      customScenarios = JSON.parse(localStorage.getItem(STORAGE_KEY_SCENARIOS) || '[]');
    } catch {
      surgeons = DEFAULT_SURGEONS.slice();
      savedCases = [];
      customScenarios = [];
    }
    if (!surgeons.length) surgeons = DEFAULT_SURGEONS.slice();
    activeSurgeonId = surgeons[0].id;
  }

  function persistLocalState() {
    try {
      localStorage.setItem(STORAGE_KEY_SURGEONS, JSON.stringify(surgeons));
      localStorage.setItem(STORAGE_KEY_CASES, JSON.stringify(savedCases.slice(0, 100)));
      localStorage.setItem(STORAGE_KEY_SCENARIOS, JSON.stringify(customScenarios.slice(0, 50)));
    } catch {}
  }

  async function loadSurgeonsAndCases() {
    if (!apiOnline) {
      loadLocalState();
      renderSurgeonSelector();
      return;
    }
    try {
      const [sRes, cRes, scRes] = await Promise.all([fetch('/api/surgeons'), fetch('/api/cases'), fetch('/api/scenarios')]);
      if (sRes.ok) surgeons = await sRes.json();
      if (cRes.ok) savedCases = await cRes.json();
      if (scRes.ok) customScenarios = await scRes.json();
      if (!surgeons.length) surgeons = DEFAULT_SURGEONS.slice();
      if (!surgeons.some((s) => s.id === activeSurgeonId)) activeSurgeonId = surgeons[0].id;
      renderSurgeonSelector();
    } catch {
      loadLocalState();
      renderSurgeonSelector();
    }
  }

  async function saveCustomScenario(raw) {
    const scenario = normalizeScenario(raw);
    if (apiOnline) {
      try {
        const res = await fetch('/api/scenarios', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(scenario),
        });
        if (res.ok) {
          const saved = await res.json();
          await loadSurgeonsAndCases();
          return saved;
        }
      } catch {}
    }
    customScenarios.unshift(scenario);
    persistLocalState();
    return scenario;
  }

  async function deleteCustomScenario(scenarioId) {
    if (!scenarioId) return false;
    if (apiOnline) {
      try {
        const headers = attendingPin ? { 'X-Attending-Pin': attendingPin } : {};
        const res = await fetch(`/api/scenarios/${encodeURIComponent(scenarioId)}`, { method: 'DELETE', headers });
        if (res.ok) {
          await loadSurgeonsAndCases();
          return true;
        }
      } catch {}
    }
    customScenarios = customScenarios.filter((s) => String(s.id) !== String(scenarioId));
    persistLocalState();
    return true;
  }

  async function createSurgeonProfile(name, role, institution) {
    const cleanName = name.trim();
    if (!cleanName) return;
    if (apiOnline) {
      const res = await fetch('/api/surgeons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: cleanName, role, specialty: 'General Surgery', institution }),
      });
      if (res.ok) {
        const created = await res.json();
        await loadSurgeonsAndCases();
        activeSurgeonId = created.id;
        renderSurgeonSelector();
        renderPortfolioTable();
        return;
      }
    }
    const created = {
      id: 'surg_' + Date.now(),
      name: cleanName,
      role,
      specialty: 'General Surgery',
      institution: institution || 'Simulation Center',
    };
    surgeons.push(created);
    activeSurgeonId = created.id;
    persistLocalState();
    renderSurgeonSelector();
    renderPortfolioTable();
  }

  async function saveCompletedCase(record) {
    const surgeon = surgeons.find((s) => s.id === activeSurgeonId) || surgeons[0];
    const assessment = evaluateOSATS(record);
    const note = buildOperativeNote(record, surgeon);
    const payload = {
      surgeonId: surgeon.id,
      surgeonName: surgeon.name,
      surgeonRole: surgeon.role,
      record,
      assessment,
      note,
    };

    if (apiOnline) {
      try {
        const res = await fetch('/api/cases', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (res.ok) {
          const saved = await res.json();
          lastSavedCaseId = saved.id;
          $('saveStatus').textContent = `Saved to SQLite database (Case #${saved.id})`;
          await loadSurgeonsAndCases();
          return;
        }
      } catch {}
    }

    const entry = {
      id: 'local_' + Date.now(),
      createdAt: new Date().toISOString(),
      surgeonId: surgeon.id,
      surgeonName: surgeon.name,
      surgeonRole: surgeon.role,
      caseId: record.caseId,
      caseLabel: record.caseLabel,
      completed: record.completed,
      compositeScore: assessment.compositeScore,
      tier: assessment.tier,
      cvsConfirmed: !!(record.metrics.cvsConfirmed || record.metrics.baseViewConfirmed || record.metrics.edgesConfirmed || record.metrics.mpoConfirmed || record.metrics.pleuralEntryConfirmed || record.metrics.bougieConfirmed || record.metrics.trachealConfirmed || record.metrics.retroperitonealConfirmed || record.metrics.cranialSafetyConfirmed || record.metrics.hysterotomySafeConfirmed || record.metrics.reductionSafeConfirmed || record.metrics.limaSafeConfirmed),
      eblMl: record.metrics.eblMl,
      durationS: record.durationS,
      facultyVerdict: null,
      facultyReviewer: null,
      facultyNotes: null,
      note,
      record,
    };
    savedCases.unshift(entry);
    lastSavedCaseId = entry.id;
    persistLocalState();
    $('saveStatus').textContent = 'Saved to local browser storage';
  }

  // --- UI Rendering ---
  function renderSurgeonSelector() {
    const sel = $('surgeonSelect');
    sel.innerHTML = '';
    for (const s of surgeons) {
      const opt = document.createElement('option');
      opt.value = s.id;
      opt.textContent = `${s.name} (${s.role})`;
      sel.appendChild(opt);
    }
    sel.value = activeSurgeonId;
  }

  function renderCaseSelector() {
    const sel = $('caseSelect');
    sel.innerHTML = '';
    for (const c of Object.values(procMeta().cases)) {
      const opt = document.createElement('option');
      opt.value = c.id;
      opt.textContent = `${c.label} · ${c.difficulty}`;
      sel.appendChild(opt);
    }
    sel.value = sim.caseId;
  }

  function renderToolTray() {
    const tray = $('trayBar');
    tray.innerHTML = '';
    for (const t of procMeta().tools) {
      const btn = document.createElement('button');
      btn.className = 'tool-btn' + (sim.rightTool === t.id ? ' active' : '');
      btn.dataset.tool = t.id;
      btn.title = t.hint;
      btn.innerHTML = `<span class="t-key">[${t.key}]</span><span class="t-name">${t.name}</span>`;
      btn.addEventListener('click', () => {
        sim.selectTool(t.id);
        renderToolTray();
        updateHud();
      });
      tray.appendChild(btn);
    }
  }

  function renderBriefing() {
    const meta = procMeta();
    const p = sim.config.patient;
    $('ctHeading').textContent = meta.ctHeading;
    $('safetyViewHeading').textContent = meta.safetyHeading;
    $('autoRetractBtn').textContent = meta.retractLabel;
    $('patientSummary').innerHTML = `
      <span>Patient ID</span><b>${p.id} (${p.ageSex})</b>
      <span>ASA / BMI</span><b>${p.asa} · BMI ${p.bmi}</b>
      <span>WBC / Hb</span><b>${p.labs.wbc} · ${p.labs.hb}</b>
      <span>T.Bili / ALP</span><b>${p.labs.tBili} · ${p.labs.alp}</b>
      <span>Allergies</span><b>${p.allergies}</b>
    `;
    $('patientClinical').textContent = `HPI: ${p.presentation}`;
    $('patientUS').textContent = `US/Imaging: ${p.ultrasound}`;

    const list = $('whoList');
    list.innerHTML = '';
    for (const item of meta.whoItems) {
      const label = document.createElement('label');
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = !!sim.whoChecks[item.id];
      cb.addEventListener('change', () => {
        sim.toggleWhoCheck(item.id, cb.checked);
        updateWhoButton();
      });
      const txt = document.createElement('span');
      txt.textContent = item.label;
      label.append(cb, txt);
      list.appendChild(label);
    }
    updateWhoButton();
    renderCT();
  }

  function updateWhoButton() {
    const allChecked = procMeta().whoItems.every((i) => sim.whoChecks[i.id]);
    $('startOpBtn').disabled = !allChecked || sim.phase !== 'briefing';
    $('startOpBtn').textContent = sim.phase === 'briefing' ? 'Begin Operation →' : 'Time-Out Verified ✓';
  }

  function isImportedVolume(vol) {
    return vol?.source === 'dicom_series' || vol?.source === 'nifti_volume';
  }

  function ensureActiveVolume() {
    if (isImportedVolume(activeVolume)) return activeVolume;
    if (!activeVolume || activeVolume.procedureType !== activeProcedure) {
      activeVolume = buildSyntheticVolume(activeProcedure);
    }
    return activeVolume;
  }

  function updateHuProbeReadout(u, v) {
    mprCursor = {
      u: Math.max(0, Math.min(1, u)),
      v: Math.max(0, Math.min(1, v)),
    };
    if (importedMedical.imageRecord) {
      if ($('ctHuProbe')) {
        const px = Math.round(mprCursor.u * (importedMedical.imageRecord.width || 100));
        const py = Math.round(mprCursor.v * (importedMedical.imageRecord.height || 100));
        $('ctHuProbe').textContent = `${importedMedical.imageRecord.modality || 'X-RAY'} · Cursor (${px}, ${py}) · ${importedMedical.imageRecord.filename}`;
      }
      return null;
    }
    const slice = Number($('ctSlice')?.value || 11);
    const vol = ensureActiveVolume();
    const probePlane = activeMprPlane === 'mip' ? 'axial' : activeMprPlane;
    lastHuProbe = sampleVolumeHU(vol, probePlane, slice / 23, mprCursor.u, mprCursor.v);
    if ($('ctHuProbe') && lastHuProbe) {
      const unitTag = lastHuProbe.isHounsfield === false ? 'SIG' : 'HU';
      const sign = unitTag === 'HU' && lastHuProbe.hu >= 0 ? '+' : '';
      const vx = lastHuProbe.voxel ? ` [${lastHuProbe.voxel.join(',')}]` : '';
      $('ctHuProbe').textContent = `${unitTag}: ${sign}${lastHuProbe.hu} · ${lastHuProbe.tissueLabel}${vx}`;
    }
    return lastHuProbe;
  }

  function renderCT() {
    const slice = Number($('ctSlice').value);
    $('ctSliceVal').textContent = String(slice + 1).padStart(2, '0');
    if (importedMedical.imageRecord) {
      renderRadiographImage($('ctCanvas'), importedMedical.imageRecord, {
        brightness: importedMedical.imgBright,
        contrast: importedMedical.imgContrast,
        invert: importedMedical.invertGrayscale,
        showLabels: $('ctLabels').checked,
      });
      return;
    }
    const useVol = volumetricMode || activeMprPlane === 'mip' || isImportedVolume(activeVolume);
    if (useVol) {
      const vol = ensureActiveVolume();
      const probe = updateHuProbeReadout(mprCursor.u, mprCursor.v);
      renderVolumeMpr($('ctCanvas'), vol, {
        plane: activeMprPlane,
        sliceFrac: slice / 23,
        windowPreset: $('ctWindow').value,
        showLabels: $('ctLabels').checked,
        cursorU: mprCursor.u,
        cursorV: mprCursor.v,
        invert: importedMedical.invertGrayscale,
        probe,
      });
      return;
    }
    drawCTSlice($('ctCanvas'), slice, {
      procedureType: activeProcedure,
      windowPreset: $('ctWindow').value,
      caseId: sim.caseId,
      showLabels: $('ctLabels').checked,
      plane: activeMprPlane,
      dicom: importedDicom,
    });
  }

  function setVolumetricMpr(enabled) {
    volumetricMode = Boolean(enabled);
    if ($('volumetricMprBtn')) $('volumetricMprBtn').classList.toggle('active-pill', volumetricMode);
    sim.markCTReviewed();
    renderCT();
  }

  function setMprPlane(plane) {
    activeMprPlane = ['axial', 'coronal', 'sagittal', 'mip'].includes(plane) ? plane : 'axial';
    if (activeMprPlane === 'mip') {
      volumetricMode = true;
      if ($('volumetricMprBtn')) $('volumetricMprBtn').classList.add('active-pill');
    }
    if (!isImportedVolume(activeVolume) && !importedMedical.imageRecord) {
      importedDicom = null;
      if ($('clearDicomBtn')) $('clearDicomBtn').hidden = true;
    }
    if ($('planeAxialBtn')) $('planeAxialBtn').classList.toggle('active-pill', activeMprPlane === 'axial');
    if ($('planeCoronalBtn')) $('planeCoronalBtn').classList.toggle('active-pill', activeMprPlane === 'coronal');
    if ($('planeSagittalBtn')) $('planeSagittalBtn').classList.toggle('active-pill', activeMprPlane === 'sagittal');
    if ($('planeMipBtn')) $('planeMipBtn').classList.toggle('active-pill', activeMprPlane === 'mip');
    sim.markCTReviewed();
    renderCT();
  }

  function switchSidebarTab(tab) {
    const isBrief = tab === 'briefing';
    $('briefingPane').hidden = !isBrief;
    $('operativePane').hidden = isBrief;
    $('tabBriefing').classList.toggle('active-pill', isBrief);
    $('tabOperative').classList.toggle('active-pill', !isBrief);
  }

  function renderPhaseStepper() {
    const phases = procMeta().phases;
    const order = phases.map((p) => p.id);
    const currentIdx = sim.phase === 'complete' ? order.length : order.indexOf(sim.phase);
    const el = $('phaseStepper');
    el.innerHTML = '';
    phases.forEach((p, idx) => {
      const div = document.createElement('div');
      div.className = 'step-pill' + (idx < currentIdx ? ' done' : idx === currentIdx ? ' current' : '');
      div.textContent = p.label;
      el.appendChild(div);
    });
  }

  function phaseGuidanceText() {
    if (activeProcedure === 'cabg') {
      switch (sim.phase) {
        case 'briefing':
          return ['Cardiothoracic WHO Time-Out', 'Review LAO Cranial Coronary Angiography (proximal LAD stenosis, LIMA runoff, LV ejection fraction) and complete all 5 Cardiothoracic WHO checks.'];
        case 'epicardial_exposure':
          return ['Octopus Stabilizer & Mid-LAD Epicardial Exposure', 'Lock the Octopus beating-heart suction stabilizer (WASD+G or Lock Octopus button) and unroof all 3 cyan epicardial LAD zones with Micro-Dissector [1]. Avoid the right-lateral LV Free Wall & upper-left Phrenic/LIMA Pedicle!'];
        case 'lad_arteriotomy':
          return ['Proximal Silastic Snare & 6 mm LAD Arteriotomy', 'Select Potts Micro-Scissors & Snare [2] and complete all 3 amber LAD arteriotomy targets (proximal snare, anterior beaver nick, 6 mm longitudinal extension).'];
        case 'shunt_prep':
          return sim.metrics.shuntCleared < 3
            ? ['CO₂ Blower-Mister & Intracoronary Shunt Seating', 'Select CO₂ Blower / IC Shunt [3] and clear all 3 sky-blue luminal targets to seat the 1.75 mm intracoronary shunt for beating-heart distal perfusion.']
            : ['Confirm LIMA Free-Flow & Clean LAD Safety View', 'Intracoronary shunt seated & pulsatile LIMA graft ready! Click "Confirm LIMA & LAD Safety View" before placing 8-0 Prolene sutures.'];
        case 'lima_anastomosis':
          return ['6-Bite Continuous 8-0 Prolene LIMA-to-LAD Parachute', 'Select 8-0 Prolene Castaneda Driver [4] and click all 6 cyan heel/lateral/toe/medial anastomosis suture bites around the LIMA-to-LAD arteriotomy.'];
        case 'ttfm_verify':
          return !sim.ttfmVerified
            ? ['Transit-Time Flowmetry (TTFM) Graft Patency Check', '6/6 8-0 Prolene anastomosis complete! Control any anastomotic ooze with Surgicel Pack [6], then click "Verify TTFM Graft Flow" below the viewport to confirm ≥ 40 mL/min flow & PI < 2.0.']
            : ['Off-Pump LIMA-to-LAD CABG Complete', 'Brisk TTFM graft flow confirmed with diastolic dominance and ST-segment normalization! Click "End Operation & OSATS Debrief".'];
        default:
          return ['Off-Pump LIMA-to-LAD CABG Complete', 'Patent pedicled LIMA-to-LAD anastomosis verified by Transit-Time Flowmetry with intact LV free wall & phrenic nerve.'];
      }
    }
    if (activeProcedure === 'orthopedics') {
      switch (sim.phase) {
        case 'briefing':
          return ['Orthopedic Trauma WHO Time-Out', 'Review AP/Lateral Femur C-Arm Fluoroscopy (fracture pattern, shortening, varus angulation, canal diameter) and complete all 5 Orthopedic WHO checks.'];
        case 'fracture_reduction':
          return ['Closed Fracture Table Reduction (3 Axes)', 'Lock Fracture Table Traction (WASD+G or Lock Traction button) and align all 3 cyan reduction targets (length, varus/valgus, rotation) using Reduction Clamp [1]. Toggle Live C-Arm X-Ray anytime!'];
        case 'entry_guidewire':
          return sim.metrics.guidewireCleared < 3
            ? ['Trochanteric Entry Portal & Ball-Tip Guidewire', 'Select Entry Awl & Guidewire [2] and pass all 3 amber central-canal stations cleanly across the fracture line. Stay clear of Medial Femoral NV Bundle & Posterior Sciatic Nerve!']
            : ['Confirm Anatomic Reduction & Guidewire C-Arm View', '0 mm shortening, 0° varus & center-center ball-tip guidewire achieved! Click "Confirm Reduction & Guidewire View" before reaming & nailing.'];
        case 'canal_reaming':
          return ['Sequential Flexible Intramedullary Canal Reaming', 'Select Flexible IM Reamer [3] and ream all 3 sky-blue medullary zones (9 → 11 → 12 mm) to prepare the diaphyseal isthmus for the titanium IM nail.'];
        case 'nail_interlock':
          return ['Titanium IM Nail Seating & 4 Interlocking Bolts', 'Select IM Nail & Lock Drill [4] and click all 4 cyan proximal & distal interlocking bolt targets (2 proximal + 2 distal freehand perfect-circle screws).'];
        case 'fluoro_verify':
          return !sim.fluoroConfirmed
            ? ['Final AP / Lateral C-Arm Fluoroscopy Verification', '4/4 interlocking bolts seated! Click "Final C-Arm AP/Lat Shot" below the viewport to confirm anatomic length, rotation & bicortical bolt seating.']
            : ['Femoral Shaft IM Nailing Complete', 'Anatomic reduction, 4/4 interlocking bolts & final C-Arm verification complete! Click "End Operation & OSATS Debrief".'];
        default:
          return ['Femoral Shaft IM Nailing Complete', 'Anatomic ORIF fixation verified on AP/Lat C-Arm fluoroscopy with intact neurovascular structures.'];
      }
    }
    if (activeProcedure === 'cesarean') {
      switch (sim.phase) {
        case 'briefing':
          return ['OB/GYN Emergency WHO Time-Out', 'Review 3.5 MHz Obstetric Ultrasound (fetal vertex presentation, placental location, bladder reflection) and complete all 5 OB/GYN Time-Out checks.'];
        case 'abdominal_bladder_flap':
          return ['Vesicouterine Peritoneal Reflection & Bladder Flap', 'Lock the Doyen Bladder Blade (WASD+G or Lock Doyen button) and reflect all 3 cyan vesicouterine peritoneal zones with Metzenbaum [1] to protect the blue Urinary Bladder Dome inferiorly!'];
        case 'kerr_hysterotomy':
          return sim.metrics.hysterotomyCleared < 3
            ? ['Kerr Low-Transverse Lower-Segment Hysterotomy', 'Select #10 Scalpel / Bandage Scissors [2] and open all 3 amber Kerr low-transverse hysterotomy segments. Stay strictly MEDIAL to both crimson Uterine Artery Pedicles!']
            : ['Confirm Safe Hysterotomy & Bladder Flap View', '3/3 Kerr hysterotomy opened & bladder safely displaced! Click "Confirm Safe Hysterotomy View" before delivering the neonate.'];
        case 'delivery_cord':
          return !sim.neonateDelivered
            ? ['Stat Neonatal Vertex Delivery & Cord Clamping', 'Safe hysterotomy confirmed! Click "Deliver Neonate & Clamp Cord" below the viewport for atraumatic vertex extraction & NICU APGAR handoff.']
            : ['Placental Delivery & Uterine Cavity Sweep', 'Neonate delivered to NICU ✓! Select Poole Suction / Placenta [3] and sweep all 3 sky-blue placental zones cleanly out of the uterine cavity.'];
        case 'hysterotomy_closure':
          return ['0-Vicryl Running-Locking Kerr Hysterotomy Closure', 'Control any PPH atony immediately with Laparotomy Sponge [6], then select 0-Vicryl Needle Driver [4] and place all 4 cyan hysterotomy closure bites across the lower segment.'];
        case 'pph_uterotonic':
          return !sim.uterineToneFirm
            ? ['IV Oxytocin + 1g TXA & Uterine Tone Check', '4/4 Kerr hysterotomy closed! Click "Administer Oxytocin + TXA & Check Tone" below the viewport to confirm firm uterine fundus tone & hemostasis.']
            : ['Emergency Cesarean Section Complete', 'Neonate delivered, 4/4 0-Vicryl closure intact & firm uterotonic hemostasis verified! Click "End Operation & OSATS Debrief".'];
        default:
          return ['Emergency Cesarean Section Complete', 'Atraumatic delivery with secure Kerr low-transverse closure and firm uterine tone.'];
      }
    }
    if (activeProcedure === 'craniotomy') {
      switch (sim.phase) {
        case 'briefing':
          return ['Neurotrauma Emergency Time-Out', 'Review Non-Contrast Head CT (right temporal biconvex EDH, midline shift, pterion fracture crossing MMA) and complete all 5 Neurotrauma WHO checks.'];
        case 'scalp_exposure':
          return ['Pterion Scalp & Pericranium Exposure', 'Lock the Weitlaner retractor (WASD+G or Lock Weitlaner button) and strip all 3 cyan pericranium zones over the right pterion with Periosteal Elevator [1]. Avoid the blue Superior Sagittal Sinus!'];
        case 'burr_craniotomy':
          return ['Controlled Perforator Burr Hole Craniotomy', 'Select Perforator Drill [2] and drill all 3 amber concentric pterional bone zones to open the craniotomy window for acute ICP decompression. Avoid Superior Sagittal Sinus & Cortex Plunge margin!'];
        case 'clot_evacuation':
          return ['Frazier Suction Epidural Hematoma Evacuation', 'Burr hole decompressed! Select Frazier Suction [3] and aspirate all 3 sky-blue biconvex epidural clot quadrants to normalize ICP, midline shift & Cushing triad.'];
        case 'mma_hemostasis':
          return sim.metrics.mmaCoagulated < 3
            ? ['Bipolar Coagulation of Middle Meningeal Artery', 'EDH evacuated! Select Bipolar Forceps [4] and click all 3 crimson lacerated Middle Meningeal Artery branches on the dura to secure arterial hemostasis.']
            : ['Confirm Cranial Hemostasis Safety View', '3/3 MMA branches coagulated & clot evacuated! Verify the dura, sinus & cortex are safe, then click "Confirm Cranial Safety View".'];
        case 'tackup_closure':
          return sim.metrics.tackupsPlaced < 3
            ? ['Place 4-0 Nurolon Dural Tack-Up Sutures', 'Select 4-0 Nurolon Driver [5] and place all 3 violet dural tenting/tack-up sutures along the craniotomy rim to obliterate epidural dead space.']
            : !sim.decompressionVerified
              ? ['Verify Final ICP / CPP Decompression', '3/3 dural tack-up sutures seated! Click "Verify ICP Decompression" below the viewport to sign off normalized ICP (<15 mmHg), CPP >60 mmHg & reactive pupil.']
              : ['Emergency Burr Hole Craniotomy Complete', 'EDH evacuated, MMA coagulated, 3/3 dural tack-up sutures secured & ICP normalized! Click "End Operation & OSATS Debrief".'];
        default:
          return ['Emergency Burr Hole Craniotomy Complete', 'Acute epidural hematoma evacuated with normalized ICP/CPP and intact venous sinus.'];
      }
    }
    if (activeProcedure === 'colectomy') {
      switch (sim.phase) {
        case 'briefing':
          return ['Colorectal Oncology WHO Time-Out', 'Review staging CT (cecal/ascending mass, SMV/SMA vascular root, 2nd-portion duodenum, right ureter) and complete all 5 Oncology WHO checks.'];
        case 'medial_mobilization':
          return ['Medial-to-Lateral Toldt Fascia Mobilization', 'Bowstring the ileocolic pedicle anteriorly and sweep all 3 amber medial zones off Toldt fascia with Harmonic [2] or Dissector [1]. Protect the SMV root (crimson ring) & retroperitoneal duodenum!'];
        case 'pedicle_control':
          return sim.metrics.pedicleClipsApplied < 3
            ? ['High Ligation of Ileocolic Vascular Pedicle', 'Select Clips / 60mm Stapler [3] and apply all 3 violet Hem-o-lok clips (2 proximal 1 cm off SMV + 1 distal) across the ileocolic pedicle.']
            : ['Confirm Retroperitoneal Duodenum & Ureter Safety View', '3/3 Hem-o-lok clips seated! Verify the 2nd-portion duodenum, right ureter & SMV are protected, then click "Confirm Retroperitoneal View".'];
        case 'lateral_flexure':
          return !sim.metrics.pedicleDivided
            ? ['Divide Clipped Ileocolic Pedicle & Mobilize Flexure', 'Use Laparoscopic Shears [4] to divide the clipped ileocolic pedicle at the amber ring, then switch to Harmonic [2] to take down the 3 lateral White Line & hepatic flexure bands.']
            : ['Take Down White Line of Toldt & Hepatic Flexure', 'Ileocolic pedicle divided cleanly! Use Harmonic [2] across the remaining cyan lateral paracolic & hepatocolic flexure attachments.'];
        case 'resection_anastomosis':
          return ['Oncologic Resection & Stapled Ileocolic Anastomosis', 'Select Clips / 60mm Stapler [3] and fire 3 sequential cyan 60 mm EndoGIA loads: distal terminal ileum → proximal transverse colon → side-to-side ileocolic anastomosis.'];
        case 'icg_extraction':
          return !sim.icgVerified
            ? ['Near-Infrared ICG Fluorescence Perfusion Check', 'Side-to-side ileocolic anastomosis complete! Click "Verify ICG Perfusion" below the viewport to confirm brisk green NIR arterial perfusion across both bowel limbs.']
            : !sim.specimenExtracted
              ? ['Extract En-Bloc Right Hemicolectomy Specimen', 'ICG fluorescence confirmed brisk green perfusion across the anastomosis ✓! Click "Extract Colon Specimen" to retrieve the resected right colon via wound protector.']
              : ['Laparoscopic Right Hemicolectomy Ready to Finalize', 'CME high ligation, ICG-verified ileocolic anastomosis & en-bloc specimen extraction complete! Click "End Operation & OSATS Debrief".'];
        default:
          return ['Laparoscopic Right Hemicolectomy Complete', 'Oncologic CME high ligation with ICG-perfused side-to-side ileocolic anastomosis.'];
      }
    }
    if (activeProcedure === 'cricothyroidotomy') {
      switch (sim.phase) {
        case 'briefing':
          return ['CICO Airway Rescue Declaration', 'Review Cervical Airway CT (thyroid/cricoid cartilage, carotid sheaths, tracheal lumen) and complete all 5 rapid CICO airway checks to begin immediately.'];
        case 'laryngeal_handshake':
          return ['Laryngeal Handshake & Vertical Midline Incision', 'Stabilize thyroid cartilage with Left Hand (WASD+G or Laryngeal Handshake) and incise all 3 amber midline skin zones with #10 Scalpel [1]. Stay strictly MIDLINE away from bilateral carotid sheaths!'];
        case 'membrane_incision':
          return ['Horizontal Lower Cricothyroid Membrane Stab & Dilate', 'Make a controlled horizontal stab across the lower cricothyroid membrane with #10 Scalpel [1] (avoid sub-cricoid posterior wall!) and spread with Trousseau Dilator [2].'];
        case 'bougie_confirmation':
          return sim.bougieInserted
            ? ['Confirm Tracheal Ring Clicks on Bougie', 'Gum-elastic bougie passed with tactile tracheal ring clicks! Click "Confirm Tracheal Entry" to railroad the 6.0 mm cuffed ETT.']
            : ['Insert Gum-Elastic Bougie', 'Click "Insert Airway Bougie" below the viewport to pass the coudé bougie into the trachea and verify ring clicks before tube advancement.'];
        case 'tube_ventilation':
          return sim.metrics.ettSegmentsPlaced < 2
            ? ['Railroad 6.0 mm Cuffed ETT Over Bougie', 'Select 6.0 mm Cuffed ETT [3] and click both cyan tracheal entry/seating targets to railroad the tube into the lumen.']
            : ['Inflate Cuff, Connect BVM & Verify Waveform EtCO2', '6.0 mm cuffed ETT seated! Click "Inflate Cuff & Verify EtCO2" below the viewport to confirm square-wave EtCO2 38 mmHg and reverse CICO hypoxemia!'];
        case 'tube_fixation':
          return sim.metrics.suturesPlaced < 2
            ? ['Secure ETT Flange with 2-0 Silk Sutures', 'Airway oxygenated (EtCO2 confirmed)! Select 2-0 Silk Fixation [4] and place both bilateral violet flange anchor sutures.']
            : ['Emergency Surgical Airway Complete', '6.0 mm cuffed ETT ventilated and secured with bilateral 2-0 silk sutures! Click "End Operation & OSATS Debrief".'];
        default:
          return ['Emergency Surgical Airway Complete', 'Patent surgical airway established with waveform EtCO2 and full SpO2 recovery.'];
      }
    }
    if (activeProcedure === 'gastrectomy') {
      switch (sim.phase) {
        case 'briefing':
          return ['Bariatric WHO Time-Out', 'Review Upper GI axial CT (fundus, spleen, short gastrics, left lobe) and complete all 5 Bariatric WHO Time-Out checks before mobilization.'];
        case 'greater_curve':
          return ['Mobilize Greater Curvature & Short Gastrics', 'Use Harmonic Scalpel [2] across all 4 amber zones from 5 cm proximal to pylorus up to the left crus. Stay strictly MEDIAL to the crimson Splenic Hilum danger ring!'];
        case 'bougie_calibration':
          return sim.bougieInserted
            ? ['Confirm 36 Fr Bougie & Incisura Calibration', '36 Fr calibration bougie is seated snugly along the lesser curvature! Verify incisura patency and click "Confirm Bougie Calibration".']
            : ['Insert 36 Fr Calibration Bougie', 'Click "Insert 36 Fr Bougie" below the viewport so anesthesia advances the calibration tube along the lesser curvature before stapling.'];
        case 'staple_transection':
          return ['Sequential 60 mm Linear EndoGIA Stapling (5 Loads)', 'Select 60 mm Linear Stapler [3] and fire 5 sequential cyan loads strictly LATERAL to the 36 Fr bougie from antrum to Angle of His. Never fire medially across the incisura!'];
        case 'hemostasis_leak':
          return ['Staple-Line Hemostasis & Methylene-Blue Leak Test', 'Control any bleeding with Hemostatic Clip/Gauze [6] + Suction [5], then select Leak Test [4] and check both blue staple-line zones (Incisura & Angle of His).'];
        case 'specimen_extract':
          return sim.specimenExtracted
            ? ['Sleeve Gastrectomy Ready to Finalize', 'Excluded gastric remnant extracted cleanly via 15 mm port! Click "End Operation & OSATS Debrief".']
            : ['Extract Excluded Gastric Remnant', 'Methylene-blue leak test is negative! Click "Extract Gastric Remnant" below the viewport, then finish for your OSATS debrief.'];
        default:
          return ['Laparoscopic Sleeve Gastrectomy Complete', '36 Fr calibrated sleeve with negative leak test and dry hemostasis.'];
      }
    }
    if (activeProcedure === 'thoracostomy') {
      switch (sim.phase) {
        case 'briefing':
          return ['ATLS Thoracic Trauma Time-Out', 'Review thoracic axial CT (mediastinal shift, collapsed right lung, fluid level) and verify all 5 ATLS Safety Time-Out checks before incision.'];
        case 'landmark_incision':
          return ['Skin Incision Over Superior 5th Rib Border', 'Use #10 Scalpel [2] over the 2 amber incision zones strictly along the SUPERIOR border of the 5th rib. NEVER incise under the 4th rib (red VAN neurovascular bundle)!'];
        case 'blunt_dissection':
          return ['Blunt Kelly Dissection & Parietal Pleura Pop', 'Switch to Kelly Hemostat [1] and bluntly dissect the 3 cyan tissue layers over the superior 5th rib border until you pop cleanly through the parietal pleura to decompress tension!'];
        case 'finger_sweep':
          return ['360° Finger Thoracostomy Sweep', 'Switch to Finger Sweep [6] and hold across both cyan intrapleural zones to confirm pleural entry & release adhesions, then click "Confirm Pleural Entry".'];
        case 'tube_insertion':
          return sim.metrics.tubeSegmentsPlaced < 2
            ? ['Advance 32 Fr Chest Tube Apically', 'Select 32 Fr Chest Tube [3] and click the entry tract then the apical-posterior cyan target so the sentinel drainage hole sits inside the pleural cavity.']
            : ['Water-Seal Pleur-evac Lung Re-Expansion', 'Hold Water-Seal Suction [5] (-20 cmH₂O) to evacuate pleural air/hemothorax fluid and watch the right lung re-expand to 100% with hemodynamic recovery!'];
        case 'secure_verify':
          return sim.metrics.suturesPlaced < 2
            ? ['Anchor Chest Tube with 0-Silk Stay Sutures', 'Select 0-Silk Suture [4] and place both violet stay sutures around the skin incision to prevent accidental tube dislodgement.']
            : ['Verify Water-Seal Tidaling & Finalize', 'Both 0-silk stay sutures are secure! Click "Confirm Water-Seal Tidaling" below the viewport, then finish for your ATLS OSATS debrief.'];
        default:
          return ['Emergency Tube Thoracostomy Complete', '32 Fr apical chest tube secured with 100% lung re-expansion and confirmed water-seal tidaling.'];
      }
    }
    if (activeProcedure === 'hernia') {
      switch (sim.phase) {
        case 'briefing':
          return ['Pre-Operative Inguinal Time-Out', 'Review pelvic axial CT (direct vs. indirect defect relative to inferior epigastric vessels) and complete all 5 WHO Safety Time-Out checks.'];
        case 'peritoneal_flap':
          return ['Incise & Develop Peritoneal Flap', 'Use L-Hook Cautery [2] or Maryland Dissector [1] across the 3 superior amber flap zones (above the internal ring) to enter the preperitoneal spaces of Retzius and Bogros.'];
        case 'sac_reduction':
          return ['Reduce Hernia Sac & Parietalize Cord', 'Use Maryland Dissector [1] on the 3 cyan zones to expose Cooper ligament, reduce the hernia sac, and parietalize the vas deferens & spermatic vessels. Never cauterize inside Triangle of Doom/Pain!'];
        case 'mpo_verification':
          return ['Verify Critical View of Myopectineal Orifice', 'All 3 CV-MPO criteria are satisfied! Confirm Cooper ligament, inferior epigastrics, and both no-tack triangles are identified, then click "Confirm CV-MPO".'];
        case 'mesh_fixation':
          return sim.meshDeployed
            ? ['Safe Superior & Cooper Mesh Fixation', 'Select Mesh Tacker [3] and fire 4 absorbable tacks ONLY in the 4 cyan SAFE superior/Cooper targets. NEVER tack below the iliopubic tract (Triangle of Doom = iliac bleed; Triangle of Pain = chronic neuralgia)!']
            : ['Deploy 15×10 cm Polypropylene Mesh', 'Click "Deploy 15×10 cm Mesh" below the viewport to unroll wide macroporous mesh over Cooper ligament, Hesselbach triangle, and internal ring.'];
        case 'peritoneal_closure':
          return ['Close Peritoneal Flap Over Mesh', 'Select Flap Suture Driver [4] and place all 3 violet peritoneal closure stitches so zero synthetic mesh remains exposed to bowel.'];
        default:
          return ['Inguinal Hernia TAPP Complete', '15×10 cm mesh secured exclusively in safe zones with complete peritoneal reperitonealization. Review your OSATS debrief & Replay.'];
      }
    }
    if (activeProcedure === 'vascular') {
      switch (sim.phase) {
        case 'briefing':
          return ['Trauma Bay Time-Out', 'Review CTA extravasation & hemorrhagic shock vitals, verify MTP/Heparin readiness, and complete all 5 WHO Trauma Time-Out checks.'];
        case 'control':
          return ['Arrest Hemorrhage — Proximal & Distal Clamps', 'Active arterial hemorrhage! Select Vascular Clamps [3] (jaw ~0°) and clamp BOTH amber proximal & distal targets immediately (or hold Gauze [6] to slow bleeding).'];
        case 'debride_prepare':
          return ['Evacuate Hematoma & Prepare Intimal Edges', 'Use Cell-Saver Suction [5] to clear pooled blood, then Fine Dissector [1] across the 3 cyan arteriotomy zones. Stay off the blue companion vein & nerve! Confirm Intimal Prep when ready.'];
        case 'anastomosis':
          return ['6-Bite Continuous 5-0 Prolene Repair', 'Select 5-0 Prolene Driver [2] (angle ~0°), stabilize the vessel wall, and click all 6 cyan arterial suture bites sequentially to close the arteriotomy.'];
        case 'unclamp_flow':
          return ['De-Air & Sequential Unclamping', 'Select Vascular Clamps [3] and release the DISTAL clamp FIRST (back-bleeding de-air), then release the PROXIMAL clamp to restore pulsatile antegrade flow!'];
        case 'doppler_check':
          return ['Hemostasis & Distal Doppler Patency', 'Control any needle-hole suture ooze with Tamponade Gauze [6] + Suction [5], then select Handheld Doppler [4] and click the distal cyan arterial target to verify triphasic flow.'];
        default:
          return ['Arterial Repair Complete', 'Hemostatic repair with verified distal triphasic Doppler flow. Review your Vascular OSATS debrief.'];
      }
    }
    if (activeProcedure === 'appendectomy') {
      switch (sim.phase) {
        case 'briefing':
          return ['Pre-Operative RLQ Time-Out', 'Review the patient chart and RLQ axial CT slices, then complete all 5 WHO Safety Time-Out checks.'];
        case 'exposure':
          return ['Elevate Appendix & Cecum', 'Use WASD + G (or click "Lock Appendix Elevation") to elevate the appendix tip anterolaterally into the blue target ring.'];
        case 'mesoappendix':
          return ['Mobilize Mesoappendix & Control Artery', 'Dissect all 4 cyan zones with Dissector [1] or L-Hook [2] (stay clear of Right Ureter!). Secure the appendiceal artery with Clip [3] (jaw ~-30°) or Bipolar [6], divide it with Shears [4], then confirm Base View.'];
        case 'base_ligation':
          return ['2+1 Cecal Base Ligation', 'Select Endoloop / Clips [3], align jaw angle near +15°, and seat 2 proximal + 1 distal ligatures across the healthy appendiceal base.'];
        case 'division':
          return ['Divide Appendix Between Ligatures', 'Select Laparoscopic Shears [4] and divide the appendix cleanly at the amber marker between the proximal and distal ligatures.'];
        case 'stump_lavage':
          return ['Stump Check, RLQ Lavage & Endobag', 'Aspirate any purulent fluid or blood with Suction [5] until clear, click "Extract in Endobag", then finish for your OSATS debrief.'];
        default:
          return ['Appendectomy Complete', 'Appendix retrieved cleanly in Endobag with secure cecal stump and dry RLQ hemostasis.'];
      }
    }
    switch (sim.phase) {
      case 'briefing':
        return ['Pre-Operative Safety Time-Out', 'Review the patient chart and axial CT slices, then complete all 5 WHO Surgical Safety Time-Out checks to begin.'];
      case 'exposure':
        return ["Expose Calot's Triangle", "Use WASD + G (or click \"Lock Hartmann Retraction\") to retract Hartmann's pouch inferolaterally into the blue target ring."];
      case 'calot_dissection':
        return ['Dissect Hepatocystic Triangle', 'Select Maryland Dissector [1] or L-Hook [2]. Hold mouse click over all 6 cyan dissection zones to clear fat, anterior/posterior windows, and lower 1/3 off the cystic plate. Stay clear of the Common Bile Duct!'];
      case 'cvs_verification':
        return ['Verify Strasberg Critical View of Safety', 'All 3 Critical View of Safety criteria are met! Inspect the two structures entering the gallbladder, then click "Confirm Critical View of Safety".'];
      case 'clip_divide':
        return ['2+1 Clipping & Division', 'Select Clip Applier [3], match Jaw Angle (~-20° to -25° using Q/E or slider), and place 3 clips (2 proximal, 1 distal) on BOTH Cystic Artery & Cystic Duct. Then switch to Shears [4] to divide between clips.'];
      case 'bed_hemostasis':
        return ['Gallbladder Bed Dissection & Hemostasis', 'Use L-Hook [2] to separate the 5 amber liver-bed attachments. Coagulate any venous ooze, clear smoke/blood with Suction [5], then click "End Operation & OSATS Debrief".'];
      default:
        return ['Operation Complete', 'Gallbladder excised and subhepatic hemostasis verified. Review your OSATS/GOALS debrief.'];
    }
  }

  function showAlarm(alarm) {
    if (!alarm || alarm.text === lastAlarmText) return;
    lastAlarmText = alarm.text;
    const el = $('alarmBanner');
    el.textContent = alarm.text;
    el.className = 'alarm-banner' + (alarm.level === 'warn' ? ' warn' : alarm.level === 'ok' ? ' ok' : '');
    el.hidden = false;
    audio.playAlarm(alarm.level);
    clearTimeout(alarmTimeout);
    alarmTimeout = setTimeout(() => {
      el.hidden = true;
      lastAlarmText = '';
    }, 4500);
  }

  function updateHud() {
    renderPhaseStepper();
    const isApp = activeProcedure === 'appendectomy';
    const isVasc = activeProcedure === 'vascular';
    const isHernia = activeProcedure === 'hernia';
    const isThor = activeProcedure === 'thoracostomy';
    const isGast = activeProcedure === 'gastrectomy';
    const isCric = activeProcedure === 'cricothyroidotomy';
    const isCol = activeProcedure === 'colectomy';
    const isCranio = activeProcedure === 'craniotomy';
    const isCesarean = activeProcedure === 'cesarean';
    const isOrtho = activeProcedure === 'orthopedics';
    const isCabg = activeProcedure === 'cabg';
    const [title, guide] = phaseGuidanceText();
    const toolName = procMeta().tools.find((t) => t.id === sim.rightTool)?.name || '';
    const examPrefix = activeCircuit
      ? `[CIRCUIT ${activeCircuit.index + 1}/${activeCircuit.circuit.stations.length}] `
      : activeExam
        ? '[OSCE] '
        : '';
    $('hudPhase').textContent = `${examPrefix}${title.toUpperCase()} · ${toolName}`;
    $('opPhaseTitle').textContent = title;
    $('opGuidance').textContent = guide;

    $('valHr').textContent = Math.round(sim.vitals.hr);
    $('valBp').textContent = `${Math.round(sim.vitals.sys)}/${Math.round(sim.vitals.dia)}`;
    $('valSpo2').textContent = sim.vitals.spo2.toFixed(0);
    $('valRr').textContent = Math.round(sim.vitals.rr);
    $('valCo2').textContent = isCabg
      ? `${Math.round(sim.vitals.etco2)} / ST +${sim.stElevMm.toFixed(1)}`
      : isOrtho
        ? `${Math.round(sim.vitals.etco2)} / ${sim.fluoroDoseMgy.toFixed(1)} mGy`
        : isCesarean
          ? `${Math.round(sim.vitals.etco2)} / FHR ${Math.round(sim.fhrBpm)}`
          : isCranio
            ? `${Math.round(sim.vitals.etco2)} / ${Math.round(sim.icpMmHg)} ICP`
            : isCric
              ? `${Math.round(sim.vitals.etco2)} / ${sim.ventilationConfirmed ? 'BVM' : 'CICO'}`
              : isVasc
                ? `${sim.vitals.etco2} / OPEN`
                : isThor
                  ? `${sim.vitals.etco2} / ${sim.vitals.insufflationMmHg > 0 ? '+' : ''}${sim.vitals.insufflationMmHg} IPP`
                  : `${sim.vitals.etco2} / ${sim.vitals.insufflationMmHg}`;
    $('valEbl').textContent = sim.vitals.eblMl.toFixed(0);

    const mins = Math.floor(sim.elapsedSeconds / 60);
    const secs = Math.floor(sim.elapsedSeconds % 60);
    $('valTimer').textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

    const osceBox = $('osceTimerBox');
    if (activeExam) {
      osceBox.hidden = false;
      const rem = Math.max(0, activeExam.timeLimitS - sim.elapsedSeconds);
      const rm = Math.floor(rem / 60);
      const rs = Math.floor(rem % 60);
      $('osceTimerLabel').textContent = activeCircuit
        ? `CIRCUIT ${activeCircuit.index + 1}/${activeCircuit.circuit.stations.length}`
        : 'OSCE EXAM';
      $('valOsceTimer').textContent = `${String(rm).padStart(2, '0')}:${String(rs).padStart(2, '0')}`;
      $('valOsceTimer').style.color = rem <= 30 ? '#ff6470' : '#ffbe55';
      $('examBtn').classList.add('active-pill');
      $('examBtn').textContent = activeCircuit
        ? `CIRCUIT ${activeCircuit.index + 1}/${activeCircuit.circuit.stations.length}`
        : 'OSCE: ACTIVE';
    } else {
      osceBox.hidden = true;
      $('examBtn').classList.remove('active-pill');
      $('examBtn').textContent = 'OSCE Exam';
    }
    $('autoRetractBtn').disabled = Boolean(activeExam && !activeExam.autoRetractAllowed);

    if (isCabg) {
      $('hudTelemetry').textContent = `OFF-PUMP BEATING HEART · OCTOPUS ${sim.tractionOptimal ? 'LOCKED' : 'FREE'} · ST +${sim.stElevMm.toFixed(1)}mm · TTFM ${sim.ttfmVerified ? `${sim.graftFlowMlMin} mL/min (PI ${sim.graftPi})` : 'PENDING'}`;
    } else if (isOrtho) {
      $('hudTelemetry').textContent = `${sim.fluoroMode ? 'LIVE C-ARM X-RAY' : 'AP ORTHO VIEW'} · SHORT ${sim.shorteningMm.toFixed(0)}mm · VARUS ${sim.varusDeg.toFixed(0)}° · ${sim.fluoroShots} SHOTS (${sim.fluoroDoseMgy.toFixed(1)} mGy)`;
    } else if (isCesarean) {
      $('hudTelemetry').textContent = `PFANNENSTIEL · ${sim.neonateDelivered ? `APGAR ${sim.apgar1Min}/${sim.apgar5Min}` : `FHR ${Math.round(sim.fhrBpm)} bpm`} · TONE ${sim.uterineToneLabel.toUpperCase()} · KERR ${sim.metrics.closurePlaced}/4`;
    } else if (isCranio) {
      $('hudTelemetry').textContent = `PTERION · ICP ${sim.icpMmHg.toFixed(1)} mmHg · CPP ${Math.round(sim.vitals.cppMmHg)} mmHg · SHIFT ${sim.midlineShiftMm.toFixed(1)} mm · PUPIL ${sim.pupilMm.toFixed(1)} mm`;
    } else if (isCol) {
      $('hudTelemetry').textContent = `30° SCOPE · ${sim.icgActive ? 'NIR ICG ACTIVE' : 'WHITE LIGHT'} · CLIPS ${sim.metrics.pedicleClipsApplied}/3 · STAPLES ${sim.metrics.staplesFired}/3`;
    } else if (isCric) {
      $('hudTelemetry').textContent = `CICO AIRWAY · SpO₂ ${sim.vitals.spo2.toFixed(0)}% · EtCO₂ ${Math.round(sim.vitals.etco2)} mmHg · ETT ${sim.metrics.ettSegmentsPlaced}/2`;
    } else if (isGast) {
      $('hudTelemetry').textContent = `30° SCOPE · CO₂ 15 mmHg · 36 Fr ${sim.bougieInserted ? 'IN' : 'OUT'} · LOADS ${sim.metrics.staplesFired}/5`;
    } else if (isThor) {
      $('hudTelemetry').textContent = `5TH ICS · LUNG ${Math.round(sim.lungExpansionPct)}% · PLEURAL AIR ${Math.round(sim.pleuralAirPct)}% · FLUID ${Math.round(sim.pleuralBloodMl)} mL`;
    } else if (isVasc) {
      $('hudTelemetry').textContent = `CLAMP ${sim.clampTimeSeconds.toFixed(1)}s / ${sim.config.maxIschemiaS}s · POOL ${sim.poolMl.toFixed(0)} mL · ${sim.flowRestored ? 'FLOW RESTORED' : sim.vesselsClamped ? 'CLAMPED' : 'OPEN BLEED'}`;
    } else if (isHernia) {
      $('hudTelemetry').textContent = `30° SCOPE · CO₂ 12 mmHg · MESH ${sim.meshDeployed ? 'DEPLOYED' : 'PENDING'} · TACKS ${sim.metrics.tacksPlaced}/${sim.metrics.tacksTotal}`;
    } else {
      const fluidLabel = isApp ? `RLQ ${(sim.poolMl + (sim.purulentMl || 0)).toFixed(0)} mL` : `POOL ${sim.poolMl.toFixed(0)} mL`;
      $('hudTelemetry').textContent = `30° SCOPE · TILT ${sim.scopeTilt}° · SMOKE ${Math.round(sim.smoke * 100)}% · ${fluidLabel}`;
    }
    if (scene && scene.cameraMode === 'full_body') {
      const bodyLabel = scene.bodyMode === 'translucent' ? 'TRANSLUCENT ANATOMY' : scene.bodyMode === 'draped' ? 'STERILE DRAPED' : 'FULL SKIN';
      $('hudTelemetry').textContent = `FULL-BODY OR VIEW (${bodyLabel}) · ${$('hudTelemetry').textContent}`;
    }

    const cvs = sim.cvsCriteria;
    const items = isCabg
      ? [
          ['1. Mid-LAD epicardial groove unroofed (3/3) & 6 mm arteriotomy opened (3/3)', cvs.calotCleared],
          ['2. Intracoronary shunt seated & brisk pulsatile LIMA free-flow (3/3)', cvs.plateCleared],
          ['3. LV free-wall / 1st diagonal & left phrenic / LIMA pedicle intact', cvs.twoStructuresOnly],
        ]
      : isOrtho
        ? [
            ['1. Closed traction reduction achieved across 3 axes (0 mm / 0°)', cvs.calotCleared],
            ['2. Ball-tip guidewire center-center across fracture (3/3)', cvs.plateCleared],
            ['3. Medial femoral NV bundle & posterior sciatic cortex intact', cvs.twoStructuresOnly],
          ]
        : isCesarean
          ? [
              ['1. Vesicouterine peritoneal bladder flap reflected inferiorly (3/3)', cvs.calotCleared],
              ['2. Kerr low-transverse hysterotomy opened safely across LUS (3/3)', cvs.plateCleared],
              ['3. Urinary bladder dome & bilateral uterine arteries intact', cvs.twoStructuresOnly],
            ]
          : isCranio
            ? [
                ['1. Pterional burr hole opened (3/3) & EDH clot evacuated (3/3)', cvs.calotCleared],
                ['2. All 3 lacerated Middle Meningeal Artery branches coagulated', cvs.plateCleared],
                ['3. Superior Sagittal Sinus & temporal cortex intact', cvs.twoStructuresOnly],
              ]
            : isCol
              ? [
                  ['1. Medial-to-lateral Toldt fascia swept off retroperitoneum (3/3)', cvs.calotCleared],
                  ['2. High ileocolic pedicle ligated w/ 3 Hem-o-lok clips off SMV', cvs.plateCleared],
                  ['3. SMV root, 2nd-portion duodenum & right ureter preserved', cvs.twoStructuresOnly],
                ]
              : isCric
                ? [
                    ['1. Midline vertical skin (3/3) & lower membrane opening (2/2)', cvs.calotCleared],
                    ['2. Gum-elastic bougie passed w/ tracheal ring clicks', cvs.plateCleared],
                    ['3. Bilateral carotid sheaths & posterior tracheal wall intact', cvs.twoStructuresOnly],
                  ]
                : isGast
                  ? [
                      ['1. Greater curvature & short gastrics mobilized to left crus (4/4)', cvs.calotCleared],
                      ['2. 36 Fr calibration bougie seated along lesser curvature', cvs.plateCleared],
                      ['3. Splenic hilum & incisura angularis preserved', cvs.twoStructuresOnly],
                    ]
                  : isThor
                    ? [
                        ['1. Skin incised strictly over superior 5th rib border (2/2)', cvs.calotCleared],
                        ['2. Blunt Kelly pleura pop (3/3) & 360° finger sweep (2/2)', cvs.plateCleared],
                        ['3. Intercostal VAN bundle & lung/diaphragm preserved', cvs.twoStructuresOnly],
                      ]
                    : isHernia
                      ? [
                          ['1. Peritoneal flap raised across Retzius & Bogros (3/3)', cvs.calotCleared],
                          ['2. Cooper ligament exposed & hernia sac reduced/parietalized', cvs.plateCleared],
                          ['3. Triangle of Doom (vessels) & Pain (nerves) spared', cvs.twoStructuresOnly],
                        ]
                      : isVasc
                        ? [
                            ['1. Proximal & distal vascular clamps secured', cvs.calotCleared],
                            ['2. Intimal edges debrided & thrombus cleared (3/3)', cvs.plateCleared],
                            ['3. Hematoma evacuated; vein & nerve preserved', cvs.twoStructuresOnly],
                          ]
                        : isApp
                          ? [
                              ['1. Mesoappendix & retrocecal attachments cleared', cvs.calotCleared],
                              ['2. Appendiceal artery secured & mesoappendix divided', cvs.plateCleared],
                              ['3. Healthy cecal-appendiceal junction clear of ureter', cvs.twoStructuresOnly],
                            ]
                          : [
                              ['1. Calot triangle cleared of fat & fibrous tissue', cvs.calotCleared],
                              ['2. Lower 1/3 gallbladder off liver cystic plate', cvs.plateCleared],
                              ['3. Exactly 2 structures entering gallbladder (no CBD risk)', cvs.twoStructuresOnly],
                            ];
    $('cvsList').innerHTML = items
      .map(([lbl, met]) => `<div class="cvs-item ${met ? 'met' : ''}"><span>${lbl}</span><b>${met ? '✓ MET' : 'PENDING'}</b></div>`)
      .join('');

    const confirmed = isCabg
      ? sim.limaSafeConfirmed
      : isOrtho
        ? sim.reductionSafeConfirmed
        : isCesarean
          ? sim.hysterotomySafeConfirmed
          : isCranio
            ? sim.cranialSafetyConfirmed
            : isCol
              ? sim.retroperitonealConfirmed
              : isCric
                ? sim.trachealConfirmed
                : isGast
                  ? sim.bougieConfirmed
                  : isThor
                    ? sim.pleuralEntryConfirmed
                    : isHernia
                      ? sim.mpoConfirmed
                      : isVasc
                        ? sim.edgesConfirmed
                        : isApp
                          ? sim.baseViewConfirmed
                          : sim.cvsConfirmed;
    const cvsBtn = $('confirmCvsBtn');
    cvsBtn.disabled = !cvs.allMet || confirmed;
    cvsBtn.textContent = isCabg
      ? confirmed
        ? 'LIMA Free-Flow & LAD View Confirmed ✓'
        : 'Confirm LIMA & LAD Safety View'
      : isOrtho
        ? confirmed
          ? 'C-Arm Reduction & Guidewire Confirmed ✓'
          : 'Confirm Reduction & Guidewire View'
        : isCesarean
          ? confirmed
            ? 'Safe Hysterotomy & Bladder View Confirmed ✓'
            : 'Confirm Safe Hysterotomy View'
          : isCranio
            ? confirmed
              ? 'Cranial Hemostasis Safety View Confirmed ✓'
              : 'Confirm Cranial Safety View'
            : isCol
              ? confirmed
                ? 'Retroperitoneal Safety View Confirmed ✓'
                : 'Confirm Retroperitoneal View'
              : isCric
                ? confirmed
                  ? 'Tracheal Bougie Confirmed ✓'
                  : 'Confirm Tracheal Entry'
                : isGast
                  ? confirmed
                    ? 'Bougie Calibration Confirmed ✓'
                    : 'Confirm Bougie Calibration'
                  : isThor
                    ? confirmed
                      ? 'Pleural Entry Confirmed ✓'
                      : 'Confirm Pleural Entry'
                    : isHernia
                      ? confirmed
                        ? 'CV-MPO Confirmed ✓'
                        : 'Confirm CV-MPO'
                      : isVasc
                        ? confirmed
                          ? 'Intimal Prep Confirmed ✓'
                          : 'Confirm Intimal Edge Prep'
                        : isApp
                          ? confirmed
                            ? 'Cecal Base View Confirmed ✓'
                            : 'Confirm Cecal Base View'
                          : confirmed
                            ? 'Critical View of Safety Confirmed ✓'
                            : 'Confirm Critical View of Safety';

    $('bagSpecimenBtn').hidden = !(isApp && sim.phase === 'stump_lavage' && !sim.specimenBagged);
    $('deployMeshBtn').hidden = !(isHernia && sim.phase === 'mesh_fixation' && !sim.meshDeployed);
    $('verifyWaterSealBtn').hidden = !(isThor && sim.phase === 'secure_verify' && sim.metrics.suturesPlaced >= sim.metrics.suturesTotal && !sim.waterSealVerified);
    $('insertBougieBtn').hidden = !(isGast && sim.phase === 'bougie_calibration' && !sim.bougieInserted);
    $('extractRemnantBtn').hidden = !(isGast && sim.phase === 'specimen_extract' && !sim.specimenExtracted);
    $('insertAirwayBougieBtn').hidden = !(isCric && sim.phase === 'bougie_confirmation' && !sim.bougieInserted);
    $('confirmVentilationBtn').hidden = !(isCric && sim.phase === 'tube_ventilation' && sim.metrics.ettSegmentsPlaced >= sim.metrics.ettSegmentsTotal && !sim.ventilationConfirmed);
    $('verifyIcgBtn').hidden = !(isCol && sim.phase === 'icg_extraction' && !sim.icgVerified);
    $('extractColonBtn').hidden = !(isCol && sim.phase === 'icg_extraction' && sim.icgVerified && !sim.specimenExtracted);
    $('verifyDecompressionBtn').hidden = !(isCranio && sim.phase === 'tackup_closure' && sim.metrics.tackupsPlaced >= sim.metrics.tackupsTotal && !sim.decompressionVerified);
    $('deliverNeonateBtn').hidden = !(isCesarean && sim.phase === 'delivery_cord' && !sim.neonateDelivered);
    $('confirmToneBtn').hidden = !(isCesarean && sim.phase === 'pph_uterotonic' && !sim.uterineToneFirm);
    $('fluoroToggleBtn').hidden = !(isOrtho && sim.phase !== 'briefing');
    if (isOrtho) {
      $('fluoroToggleBtn').textContent = `C-Arm X-Ray: ${sim.fluoroMode ? 'ON' : 'OFF'}`;
      $('fluoroToggleBtn').classList.toggle('active-pill', !!sim.fluoroMode);
    }
    $('fluoroShotBtn').hidden = !(isOrtho && sim.phase === 'fluoro_verify' && !sim.fluoroConfirmed);
    $('verifyTtfmBtn').hidden = !(isCabg && sim.phase === 'ttfm_verify' && !sim.ttfmVerified);
    if ($('drugTxaBtn')) $('drugTxaBtn').disabled = anesthesiaState.txaGiven || sim.phase === 'briefing';
    if ($('drugBolusBtn')) $('drugBolusBtn').disabled = sim.phase === 'briefing';
    if ($('drugPressorBtn')) $('drugPressorBtn').disabled = sim.phase === 'briefing';

    const m = sim.metrics;
    if (isCabg) {
      $('opMetrics').innerHTML = `
        <span>LAD Expose / Open</span><b>${m.epicardialCleared}/3 · ${m.arteriotomyCleared}/3</b>
        <span>IC Shunt / LIMA View</span><b>${m.shuntCleared}/3 · ${m.limaSafeConfirmed ? 'Confirmed ✓' : 'Pending'}</b>
        <span>8-0 Prolene Parachute</span><b>${m.anastomosisPlaced} / ${m.anastomosisTotal} bites</b>
        <span>TTFM Graft Flow / PI</span><b style="color:${m.ttfmVerified ? '#65f0d8' : '#ffbe5c'}">${m.ttfmVerified ? `${m.graftFlowMlMin} mL/min · PI ${m.graftPi} ✓` : 'Pending'}</b>
        <span>ECG Anterior ST</span><b style="color:${sim.stElevMm <= 0.3 ? '#65f0d8' : '#ffbe5c'}">+${sim.stElevMm.toFixed(1)} mm</b>
        <span>LV Wall / Phrenic</span><b style="color:${m.lvWallInjury || m.phrenicInjury ? '#ff6a78' : '#65f0d8'}">${m.lvWallInjury ? 'LV WALL INJURY!' : m.phrenicInjury ? 'PHRENIC INJURY!' : 'Protected ✓'}</b>
      `;
    } else if (isOrtho) {
      $('opMetrics').innerHTML = `
        <span>Reduction / Wire</span><b>${m.reductionCleared}/3 · ${m.guidewireCleared}/3</b>
        <span>Shortening / Varus</span><b style="color:${sim.shorteningMm <= 1 ? '#65f0d8' : '#ffbe5c'}">${sim.shorteningMm.toFixed(0)} mm · ${sim.varusDeg.toFixed(0)}°</b>
        <span>IM Canal Reaming</span><b>${m.reamingCleared} / ${m.reamingTotal} (12 mm)</b>
        <span>Interlocking Bolts</span><b>${m.interlocksPlaced} / ${m.interlocksTotal}</b>
        <span>C-Arm ALARA Dose</span><b style="color:${m.fluoroConfirmed ? '#65f0d8' : '#9ad8ff'}">${m.fluoroShots} shots · ${m.fluoroDoseMgy.toFixed(1)} mGy</b>
        <span>Femoral NV / Sciatic</span><b style="color:${m.femoralVascularInjury || m.sciaticCortexInjury ? '#ff6a78' : '#65f0d8'}">${m.femoralVascularInjury ? 'FEMORAL NV INJURY!' : m.sciaticCortexInjury ? 'SCIATIC/CORTEX!' : 'Protected ✓'}</b>
      `;
    } else if (isCesarean) {
      $('opMetrics').innerHTML = `
        <span>Bladder Flap / Kerr</span><b>${m.flapCleared}/3 · ${m.hysterotomyCleared}/3</b>
        <span>Neonate / APGAR</span><b style="color:${m.neonateDelivered ? '#65f0d8' : '#ffbe5c'}">${m.neonateDelivered ? `Delivered @ ${m.deliveryTimeS}s (${sim.apgar1Min}/${sim.apgar5Min}) ✓` : `FHR ${Math.round(sim.fhrBpm)} bpm`}</b>
        <span>Placenta Sweep</span><b>${m.placentaCleared} / ${m.placentaTotal}</b>
        <span>0-Vicryl Closure</span><b>${m.closurePlaced} / ${m.closureTotal} bites</b>
        <span>Uterine Tone</span><b style="color:${m.uterineToneFirm ? '#65f0d8' : '#ffbe5c'}">${sim.uterineToneLabel}</b>
        <span>Bladder / Arteries</span><b style="color:${m.bladderInjury || m.uterineArteryInjury ? '#ff6a78' : '#65f0d8'}">${m.bladderInjury ? 'CYSTOTOMY!' : m.uterineArteryInjury ? 'UTERINE ARTERY!' : 'Protected ✓'}</b>
      `;
    } else if (isCranio) {
      $('opMetrics').innerHTML = `
        <span>Pterion / Burr Hole</span><b>${m.exposureCleared}/3 · ${m.burrCleared}/3</b>
        <span>EDH Clot Evacuated</span><b>${m.clotCleared}/3 · ${sim.clotVolumeMl.toFixed(0)} mL left</b>
        <span>MMA Bipolar Control</span><b>${m.mmaCoagulated} / ${m.mmaTotal} branches</b>
        <span>4-0 Nurolon Tack-Ups</span><b>${m.tackupsPlaced} / ${m.tackupsTotal}</b>
        <span>ICP / CPP / Shift</span><b style="color:${sim.icpMmHg <= 15 ? '#65f0d8' : '#ff6a78'}">${sim.icpMmHg.toFixed(1)} / ${Math.round(sim.vitals.cppMmHg)} · ${sim.midlineShiftMm.toFixed(1)}mm</b>
        <span>Sinus / Cortex</span><b style="color:${m.sinusInjury || m.corticalPlunge ? '#ff6a78' : '#65f0d8'}">${m.sinusInjury ? 'SINUS INJURY!' : m.corticalPlunge ? 'CORTICAL PLUNGE!' : 'Protected ✓'}</b>
      `;
    } else if (isCol) {
      $('opMetrics').innerHTML = `
        <span>Medial / Flexure</span><b>${m.medialCleared}/3 · ${m.lateralCleared}/3</b>
        <span>Ileocolic Pedicle</span><b>${m.pedicleClipsApplied}/3 clips · ${m.pedicleDivided ? 'Divided ✓' : 'Intact'}</b>
        <span>EndoGIA Anastomosis</span><b>${m.staplesFired} / ${m.staplesTotal} loads</b>
        <span>ICG NIR Perfusion</span><b style="color:${m.icgVerified ? '#65f0d8' : '#ffbe5c'}">${m.icgVerified ? 'Brisk Green ✓' : 'Pending'}</b>
        <span>En-Bloc Specimen</span><b>${m.specimenExtracted ? 'Extracted ✓' : 'Pending'}</b>
        <span>SMV / Duodenum</span><b style="color:${m.smvInjury || m.duodenumUreterInjury ? '#ff6a78' : '#65f0d8'}">${m.smvInjury ? 'SMV INJURY!' : m.duodenumUreterInjury ? 'DUODENUM/URETER!' : 'Protected ✓'}</b>
      `;
    } else if (isCric) {
      $('opMetrics').innerHTML = `
        <span>Skin / Membrane</span><b>${m.skinCleared}/3 · ${m.membraneCleared}/2</b>
        <span>Airway Bougie</span><b style="color:${m.trachealConfirmed ? '#65f0d8' : '#ffbe5c'}">${m.trachealConfirmed ? 'Ring Clicks ✓' : m.bougieInserted ? 'Inserted' : 'Pending'}</b>
        <span>6.0 mm Cuffed ETT</span><b>${m.ettSegmentsPlaced} / ${m.ettSegmentsTotal} seated</b>
        <span>EtCO₂ / SpO₂</span><b style="color:${m.ventilationConfirmed ? '#65f0d8' : '#ff6a78'}">${m.ventilationConfirmed ? `38 mmHg · ${sim.vitals.spo2.toFixed(0)}% ✓` : `APNEIC · ${sim.vitals.spo2.toFixed(0)}%`}</b>
        <span>2-0 Silk Flange</span><b>${m.suturesPlaced} / ${m.suturesTotal}</b>
        <span>Carotid / Trachea</span><b style="color:${m.carotidInjury || m.posteriorWallInjury ? '#ff6a78' : '#65f0d8'}">${m.carotidInjury ? 'CAROTID INJURY!' : m.posteriorWallInjury ? 'POST. WALL INJURY!' : 'Protected ✓'}</b>
      `;
    } else if (isGast) {
      $('opMetrics').innerHTML = `
        <span>Short Gastrics</span><b>${m.mobilizationCleared} / ${m.mobilizationTotal}</b>
        <span>36 Fr Bougie</span><b style="color:${m.bougieConfirmed ? '#65f0d8' : '#ffbe5c'}">${m.bougieConfirmed ? 'Calibrated ✓' : m.bougieInserted ? 'Inserted' : 'Pending'}</b>
        <span>60 mm EndoGIA</span><b>${m.staplesFired} / ${m.staplesTotal} loads</b>
        <span>Methylene Leak Test</span><b>${m.leakChecksPassed} / ${m.leakChecksTotal} Neg</b>
        <span>Remnant Extraction</span><b>${m.specimenExtracted ? 'Extracted ✓' : 'Pending'}</b>
        <span>Spleen / Incisura</span><b style="color:${m.spleenInjury || m.strictureInjury ? '#ff6a78' : '#65f0d8'}">${m.spleenInjury ? 'SPLEEN INJURY!' : m.strictureInjury ? 'STRICTURED!' : 'Protected ✓'}</b>
      `;
    } else if (isThor) {
      $('opMetrics').innerHTML = `
        <span>Incision / Kelly</span><b>${m.incisionCleared}/2 · ${m.dissectionCleared}/3 layers</b>
        <span>360° Finger Sweep</span><b>${m.sweepCleared}/2 · ${m.pleuralEntryConfirmed ? 'Confirmed ✓' : 'Pending'}</b>
        <span>32 Fr Chest Tube</span><b>${m.tubeSegmentsPlaced} / ${m.tubeSegmentsTotal} apical</b>
        <span>Lung Expansion</span><b style="color:${m.lungExpansionPct >= 92 ? '#65f0d8' : '#ffbe5c'}">${Math.round(m.lungExpansionPct)}%</b>
        <span>0-Silk / Tidaling</span><b>${m.suturesPlaced}/2 · ${m.waterSealVerified ? 'Tidaling ✓' : 'Pending'}</b>
        <span>VAN / Diaphragm</span><b style="color:${m.vanInjury || m.organInjury ? '#ff6a78' : '#65f0d8'}">${m.vanInjury ? 'VAN INJURY!' : m.organInjury ? 'ORGAN INJURY!' : 'Protected ✓'}</b>
      `;
    } else if (isHernia) {
      $('opMetrics').innerHTML = `
        <span>Peritoneal Flap</span><b>${m.flapCleared} / ${m.flapTotal}</b>
        <span>Sac &amp; Cord Prep</span><b>${m.sacCleared} / ${m.sacTotal}</b>
        <span>15×10 cm Mesh</span><b style="color:${m.meshDeployed ? '#65f0d8' : '#ffbe5c'}">${m.meshDeployed ? 'Deployed ✓' : 'Pending'}</b>
        <span>Safe Tacks</span><b>${m.tacksPlaced} / ${m.tacksTotal}</b>
        <span>Flap Closure</span><b>${m.closurePlaced} / ${m.closureTotal}</b>
        <span>Doom / Pain Zones</span><b style="color:${m.doomViolation || m.painViolation ? '#ff6a78' : '#65f0d8'}">${m.doomViolation ? 'DOOM VIOLATION!' : m.painViolation ? 'PAIN VIOLATION!' : 'Protected ✓'}</b>
      `;
    } else if (isVasc) {
      $('opMetrics').innerHTML = `
        <span>Vascular Control</span><b>Prox ${m.proximalClamped ? (m.proximalReleased ? 'Released' : 'Clamped') : 'Open'} · Dist ${m.distalClamped ? (m.distalReleased ? 'Released' : 'Clamped') : 'Open'}</b>
        <span>Clamp Ischemia</span><b>${sim.clampTimeSeconds.toFixed(1)} s / ${m.maxIschemiaS} s</b>
        <span>5-0 Prolene Sutures</span><b>${m.suturesPlaced} / ${m.suturesTotal}</b>
        <span>De-Air Sequence</span><b>${m.distalUnclampedFirst ? 'Distal First ✓' : 'Pending'}</b>
        <span>Distal Doppler</span><b style="color:${m.dopplerVerified ? '#65f0d8' : '#ffbe5c'}">${m.dopplerVerified ? 'Triphasic ✓' : 'Not checked'}</b>
        <span>Vein / Nerve</span><b style="color:${m.nerveVeinInjury ? '#ff6a78' : '#65f0d8'}">${m.nerveVeinInjury ? 'INJURY!' : 'Intact ✓'}</b>
      `;
    } else if (isApp) {
      $('opMetrics').innerHTML = `
        <span>Mesoappendix Zones</span><b>${m.dissectionCleared} / ${m.dissectionTotal}</b>
        <span>Appendiceal Artery</span><b>${m.arteryControlled ? 'Secured' : 'Open'} · ${m.mesoDivided ? 'Divided ✓' : 'Intact'}</b>
        <span>Base Ligatures</span><b>${m.baseLigatures}/3 · ${m.appendixDivided ? 'Divided ✓' : 'Intact'}</b>
        <span>RLQ Purulent Fluid</span><b>${(sim.purulentMl || 0).toFixed(0)} mL</b>
        <span>Right Ureter</span><b style="color:${m.ureterInjury ? '#ff6a78' : '#65f0d8'}">${m.ureterInjury ? 'INJURY!' : 'Intact ✓'}</b>
        <span>Endobag Retrieval</span><b>${m.specimenBagged ? 'Bagged ✓' : 'Pending'}</b>
      `;
    } else {
      $('opMetrics').innerHTML = `
        <span>Dissection Zones</span><b>${m.dissectionCleared} / ${m.dissectionTotal}</b>
        <span>Cystic Artery</span><b>${m.arteryClips}/3 clips · ${m.arteryDivided ? 'Divided ✓' : 'Intact'}</b>
        <span>Cystic Duct</span><b>${m.ductClips}/3 clips · ${m.ductDivided ? 'Divided ✓' : 'Intact'}</b>
        <span>Liver Bed</span><b>${m.bedCleared} / ${m.bedTotal}</b>
        <span>CBD Safety</span><b style="color:${m.cbdInjury ? '#ff6a78' : '#65f0d8'}">${m.cbdInjury ? 'INJURY!' : 'Intact ✓'}</b>
        <span>Hemostasis</span><b style="color:${m.activeBleed ? '#ff6a78' : '#65f0d8'}">${m.activeBleed ? 'ACTIVE BLEED' : sim.poolMl > 8 ? 'Suction pool' : 'Dry ✓'}</b>
      `;
    }

    const feed = $('eventFeed');
    const recent = sim.events.slice(-8).reverse();
    feed.innerHTML = recent.length
      ? recent.map((e) => `<div><b>${e.s.toFixed(1)}s</b> · ${e.detail || e.type}</div>`).join('')
      : '<div>No operative events recorded yet.</div>';

    $('jawAngle').value = sim.jawAngle;
    $('jawAngleVal').textContent = `${sim.jawAngle}°`;
    $('scopeTilt').value = sim.scopeTilt;
    $('scopeTiltVal').textContent = `${sim.scopeTilt}°`;

    if (sim.lastAlarm) {
      showAlarm(sim.lastAlarm);
      sim.lastAlarm = null;
    }
  }

  function drawEcgStrip(dt) {
    const c = $('ecgCanvas');
    const ctx = c.getContext('2d');
    const w = c.width;
    const h = c.height;
    ecgPhase = (ecgPhase + dt * (sim.vitals.hr / 60)) % 1;

    ctx.fillStyle = '#03080d';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#0f2534';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.5);
    ctx.lineTo(w, h * 0.5);
    ctx.stroke();

    ctx.strokeStyle = '#4af29b';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    const realEcg = importedMedical.applied && importedMedical.streamEcgLive && importedMedical.ecg?.ok ? importedMedical.ecg : null;
    if (realEcg) {
      const leadSel = $('medEcgLeadSelect')?.value;
      const samples = (leadSel && realEcg.leads[leadSel]) || realEcg.leads[realEcg.primaryLead] || [];
      const n = samples.length;
      if (n >= 20) {
        importedMedical.ecgScrollIdx = (importedMedical.ecgScrollIdx + dt * realEcg.sampleRateHz) % n;
        const spanSamples = Math.min(n, Math.max(80, Math.round(realEcg.sampleRateHz * 3.0)));
        let maxAbs = 0.5;
        for (let k = 0; k < Math.min(n, 600); k++) {
          const a = Math.abs(samples[k]);
          if (a > maxAbs) maxAbs = a;
        }
        for (let x = 0; x < w; x++) {
          const idx = Math.floor(importedMedical.ecgScrollIdx + (x / w) * spanSamples) % n;
          const py = 18 - (samples[idx] / maxAbs) * 14;
          if (x === 0) ctx.moveTo(x, py);
          else ctx.lineTo(x, py);
        }
      }
    } else {
      for (let x = 0; x < w; x++) {
        const p = (x / 72 + ecgPhase) % 1;
        let y = 0;
        if (p > 0.1 && p < 0.18) y = -2.5 * Math.sin(((p - 0.1) / 0.08) * Math.PI);
        else if (p > 0.24 && p < 0.27) y = 2.5;
        else if (p >= 0.27 && p < 0.31) y = -14 * Math.sin(((p - 0.27) / 0.04) * Math.PI);
        else if (p >= 0.31 && p < 0.35) y = 4;
        else if (p > 0.45 && p < 0.62) y = -3.8 * Math.sin(((p - 0.45) / 0.17) * Math.PI);
        const py = 18 + y;
        if (x === 0) ctx.moveTo(x, py);
        else ctx.lineTo(x, py);
      }
    }
    ctx.stroke();

    ctx.strokeStyle = '#57d4ff';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let x = 0; x < w; x++) {
      const p = (x / 72 + ecgPhase + 0.72) % 1;
      const amp = Math.sin(p * Math.PI) ** 2 + 0.28 * Math.exp(-(((p - 0.58) / 0.1) ** 2));
      const py = 38 - amp * 9.5;
      if (x === 0) ctx.moveTo(x, py);
      else ctx.lineTo(x, py);
    }
    ctx.stroke();
  }

  let lastCoachingPlan = null;

  async function openDebrief() {
    const record = sim.finishCase();
    lastDebriefRecord = record;
    const surgeon = surgeons.find((s) => s.id === activeSurgeonId) || surgeons[0];
    const assessment = evaluateOSATS(record);
    const kin = analyzeKinematics(record);
    const coaching = generateCoachingPlan(record, assessment, kin);
    lastCoachingPlan = coaching;
    const note = buildOperativeNote(record, surgeon);
    note.attendingCoaching = coaching;

    $('debriefTitle').textContent = `${note.procedure.title}: ${record.caseLabel} (${record.patient.ageSex})`;
    $('debriefMeta').textContent = `Surgeon: ${surgeon.name} (${surgeon.role}) · Operative Time: ${record.durationS.toFixed(1)} s · EBL: ${record.metrics.eblMl.toFixed(0)} mL · Path Economy: ${kin.pathEconomyPct}% · Timeline: ${assessment.verified ? 'Verified ✓' : 'Check warnings'}`;
    $('debriefScore').textContent = assessment.compositeScore !== null ? `${assessment.compositeScore}/100` : 'INCOMPLETE';

    const tierEl = $('debriefTier');
    tierEl.textContent = assessment.tier;
    tierEl.className = 'badge ' + (assessment.tier === 'Attending Ready' || assessment.tier === 'Proficient' ? 'live' : assessment.tier === 'Developing' ? 'warn' : 'critical');

    // Render 6-Axis OSATS Competency Radar & Automated Attending Coaching Prescriptions
    renderOsatsRadarCanvas($('debriefRadarCanvas'), assessment);
    if ($('coachReadinessBadge')) {
      $('coachReadinessBadge').textContent = coaching.readinessBadge;
      $('coachReadinessBadge').className =
        'badge ' + (coaching.recommendedDrill.mode === 'guided' ? 'warn' : 'live');
    }
    if ($('coachSummary')) $('coachSummary').textContent = coaching.summary;
    if ($('coachStrengths')) {
      $('coachStrengths').innerHTML = coaching.strengths.map((s) => `<li>${s}</li>`).join('');
    }
    if ($('coachPrescriptions')) {
      $('coachPrescriptions').innerHTML = coaching.prescriptions.map((p) => `<li>${p}</li>`).join('');
    }
    if ($('coachDrillRationale')) $('coachDrillRationale').textContent = coaching.recommendedDrill.rationale;
    if ($('launchRecommendedDrillBtn')) {
      $('launchRecommendedDrillBtn').textContent = `${coaching.recommendedDrill.label} →`;
    }

    const osceBanner = $('debriefOsceBanner');
    const nextBtn = $('nextCircuitBtn');
    nextBtn.hidden = true;

    if (activeExam) {
      const osceRes = evaluateOSCE(record, assessment, activeExam);
      note.osceExam = osceRes;
      osceBanner.hidden = false;
      osceBanner.style.borderColor = osceRes.passed ? '#2f8b67' : '#b53545';
      osceBanner.style.background = osceRes.passed ? '#0b2621' : '#2b1017';

      let circuitSummaryHtml = '';
      if (activeCircuit) {
        activeCircuit.results[activeCircuit.index] = osceRes;
        const hasNext = activeCircuit.index + 1 < activeCircuit.circuit.stations.length;
        if (hasNext) {
          nextBtn.hidden = false;
          nextBtn.textContent = `Next OSCE Station (${activeCircuit.index + 2}/${activeCircuit.circuit.stations.length}) →`;
        } else {
          const summary = evaluateOSCECircuit(activeCircuit.circuit, activeCircuit.results);
          circuitSummaryHtml = `<div style="margin-top:8px;padding-top:8px;border-top:1px solid rgba(120,210,190,0.28);font-size:12px;color:${summary.passed ? '#65f2d6' : '#ff98a3'}">
            <b>${summary.verdict} — ${summary.title}:</b> ${summary.passedCount}/${summary.totalStations} stations passed · Mean OSATS ${summary.meanScore}/100 · Total time ${summary.totalDurationS}s
          </div>`;
        }
      }

      osceBanner.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px">
        <div><h3 style="margin:0;color:${osceRes.passed ? '#65f2d6' : '#ff8b97'}">${osceRes.verdict} — ${osceRes.title}</h3>
        <div style="font-size:12px;color:#cfe4f2;margin-top:3px">${osceRes.reasons.join(' · ')}</div></div>
        <span class="badge ${osceRes.passed ? 'live' : 'critical'}">${osceRes.durationS}s / ${osceRes.timeLimitS}s</span>
      </div>${circuitSummaryHtml}`;
    } else {
      osceBanner.hidden = true;
    }

    if (assessment.criticalSafetyEvents.length) {
      $('debriefSafety').hidden = false;
      $('debriefSafetyList').innerHTML = assessment.criticalSafetyEvents.map((e) => `<li>${e}</li>`).join('');
    } else {
      $('debriefSafety').hidden = true;
    }

    $('debriefDomains').innerHTML = assessment.domains
      .map(
        (d) => `
      <div class="domain-card">
        <div style="display:flex;justify-content:space-between;font-weight:700;font-size:13px">
          <span>${d.name}</span><span style="color:#63f0d8">${d.score.toFixed(1)} / 5.0</span>
        </div>
        <div class="domain-bar"><i style="width:${(d.score / 5) * 100}%"></i></div>
        <div style="font-size:11.5px;color:#9bb6c9">${d.detail}</div>
      </div>`
      )
      .join('');

    $('opNotePreview').textContent = formatOperativeNoteText(note);
    $('saveStatus').textContent = 'Saving...';
    $('debriefDialog').showModal();
    $('debriefDialog').scrollTop = 0;
    await saveCompletedCase(record);
    updateHud();
  }

  function formatOperativeNoteText(note) {
    const pType = note.procedure.type;
    const f = note.operativeFindings;
    const findingsLines =
      pType === 'appendectomy'
        ? [
            `  Appendiceal Artery:      ${f.arteryControlled ? 'Secured' : 'Uncontrolled'} · Mesoappendix ${f.mesoappendixDivided ? 'Divided' : 'Intact'}`,
            `  Cecal Base Ligatures:    ${f.baseLigaturesApplied}/3 · Appendix ${f.appendixDivided ? 'Divided' : 'Intact'}`,
            `  Specimen Retrieval:      ${f.specimenBagged ? 'Retrieved via Endobag' : 'Pending'}`,
            `  Residual RLQ Fluid:      ${f.residualPurulentMl} mL`,
          ]
        : pType === 'vascular'
          ? [
              `  Vascular Control:        Proximal ${f.proximalClamped ? 'Clamped' : 'Open'} · Distal ${f.distalClamped ? 'Clamped' : 'Open'}`,
              `  Arterial Repair:         ${f.suturesPlaced}/6 continuous 5-0 Prolene sutures`,
              `  Clamp Ischemia Time:     ${f.clampTimeS} s · De-Air Order: ${f.distalUnclampedFirst ? 'Distal First ✓' : 'Non-standard'}`,
              `  Distal Doppler Flow:     ${f.dopplerVerified ? 'Triphasic Confirmed ✓' : 'Not confirmed'}`,
            ]
          : pType === 'hernia'
            ? [
                `  Peritoneal Flap / Sac:   Flap ${f.peritonealFlapCleared} · Sac/Cord ${f.sacReducedAndParietalized}`,
                `  15x10 cm Mesh & Tacks:   ${f.meshDeployed ? 'Deployed' : 'Not deployed'} · Safe Tacks ${f.safeTacksPlaced}`,
                `  Peritoneal Flap Closure: ${f.peritonealClosureStitches} stitches`,
                `  No-Tack Danger Zones:    Doom ${f.triangleOfDoomViolation ? 'VIOLATED!' : 'Spared ✓'} · Pain ${f.triangleOfPainViolation ? 'VIOLATED!' : 'Spared ✓'}`,
              ]
            : pType === 'thoracostomy'
              ? [
                  `  5th ICS Entry / Kelly:   ${f.skinIncisionAndKellyLayers}`,
                  `  Chest Tube Placement:    ${f.chestTubeAdvancement} · 0-Silk ${f.silkStaySutures}`,
                  `  Lung Expansion / Seal:   ${f.lungExpansionPct}% expanded · Water-Seal ${f.waterSealVerified ? 'Tidaling Confirmed ✓' : 'Pending'}`,
                  `  VAN / Diaphragm Safety:  VAN ${f.vanInjury ? 'INJURY!' : 'Intact ✓'} · Organ ${f.organInjury ? 'INJURY!' : 'Intact ✓'}`,
                ]
              : pType === 'gastrectomy'
                ? [
                    `  Greater Curve / Short G: ${f.greaterCurvatureMobilized} · 36 Fr Bougie ${f.bougieCalibrated ? 'Calibrated ✓' : 'Pending'}`,
                    `  Linear EndoGIA Stapler:  ${f.stapleLoadsFired}`,
                    `  Methylene-Blue Leak:     ${f.methyleneBlueLeakTest} · Remnant ${f.specimenExtracted ? 'Extracted ✓' : 'Pending'}`,
                    `  Spleen / Incisura Safe:  Spleen ${f.spleenInjury ? 'INJURY!' : 'Intact ✓'} · Incisura ${f.strictureInjury ? 'STRICTURED!' : 'Patent ✓'}`,
                  ]
                : pType === 'cricothyroidotomy'
                  ? [
                      `  Midline Skin / Membrane: ${f.midlineIncisionAndMembrane} · Bougie ${f.bougieConfirmed ? 'Ring Clicks ✓' : 'Pending'}`,
                      `  Airway Tube & Fixation:  ${f.ettPlacement} · Flange ${f.flangeFixationSutures}`,
                      `  BVM Ventilation / EtCO2: ${f.ventilationEtCO2Confirmed ? 'Square-Wave EtCO2 38 mmHg ✓' : 'Unconfirmed'} · Final SpO2 ${f.finalSpo2Pct}%`,
                      `  Carotid / Post. Trachea: Carotids ${f.carotidInjury ? 'INJURY!' : 'Intact ✓'} · Post. Wall ${f.posteriorWallInjury ? 'INJURY!' : 'Intact ✓'}`,
                    ]
                  : pType === 'colectomy'
                    ? [
                        `  Medial / Flexure Sweep:  ${f.medialAndLateralMobilization} · Pedicle ${f.ileocolicPedicleControl}`,
                        `  Resection / Anastomosis: ${f.stapledResectionAnastomosis}`,
                        `  ICG NIR Perfusion Check: ${f.icgPerfusionVerified ? 'Brisk Green Perfusion Confirmed ✓' : 'Pending'} · Specimen ${f.specimenExtracted ? 'Extracted ✓' : 'Pending'}`,
                        `  SMV / Duodenum / Ureter: SMV ${f.smvInjury ? 'INJURY!' : 'Intact ✓'} · Retroperitoneum ${f.duodenumUreterInjury ? 'INJURY!' : 'Safe ✓'}`,
                      ]
                    : pType === 'craniotomy'
                      ? [
                          `  Pterion / Burr Hole:     ${f.pterionExposureAndBurrHole} · Clot ${f.epiduralClotEvacuation}`,
                          `  MMA Bipolar / Tack-Ups:  ${f.mmaBipolarHemostasis} · Sutures ${f.duralTackUpSutures}`,
                          `  Neuro-Physiology:        ${f.finalIcpAndCppMmHg} · Decompression ${f.decompressionVerified ? 'Verified ✓' : 'Pending'}`,
                          `  Sinus / Cortex Safety:   Sinus ${f.sinusInjury ? 'INJURY!' : 'Intact ✓'} · Cortex ${f.corticalPlunge ? 'PLUNGE!' : 'Intact ✓'}`,
                        ]
                      : pType === 'cesarean'
                        ? [
                            `  Bladder Flap / Kerr:     ${f.bladderFlapAndKerrHysterotomy}`,
                            `  Delivery & APGAR:        ${f.neonatalDeliveryAndApgar}`,
                            `  Placenta & 0-Vicryl:     ${f.placentaAndHysterotomyClosure}`,
                            `  Uterine Tone / Safety:   ${f.uterineToneAndUterotonics} · Bladder ${f.bladderInjury ? 'INJURY!' : 'Intact ✓'} · Arteries ${f.uterineArteryInjury ? 'INJURY!' : 'Intact ✓'}`,
                          ]
                        : pType === 'orthopedics'
                          ? [
                              `  Reduction & Guidewire:   ${f.reductionAndGuidewire}`,
                              `  Reaming & Interlocks:    ${f.canalReamingAndInterlocks}`,
                              `  C-Arm Fluoroscopy ALARA: ${f.cArmFluoroscopyAlara}`,
                              `  Femoral NV / Sciatic:    Femoral NV ${f.femoralVascularInjury ? 'INJURY!' : 'Intact ✓'} · Sciatic ${f.sciaticCortexInjury ? 'INJURY!' : 'Intact ✓'}`,
                            ]
                          : pType === 'cabg'
                            ? [
                                `  LAD Expose & IC Shunt:   ${f.ladExposureAndArteriotomy}`,
                                `  LIMA-to-LAD Anastomosis: ${f.limaToLadAnastomosis}`,
                                `  TTFM Graft Flowmetry:    ${f.ttfmGraftFlowmetry}`,
                                `  LV Wall / Phrenic Safe:  LV Wall ${f.lvWallInjury ? 'INJURY!' : 'Intact ✓'} · Phrenic/LIMA ${f.phrenicInjury ? 'INJURY!' : 'Intact ✓'}`,
                              ]
                            : [
                                `  Cystic Artery:           ${f.arteryClipsApplied}/3 clips · ${f.arteryDivided ? 'Divided' : 'Intact'}`,
                                `  Cystic Duct:             ${f.ductClipsApplied}/3 clips · ${f.ductDivided ? 'Divided' : 'Intact'}`,
                                `  Liver Bed Separation:    ${f.gallbladderBedCleared}`,
                              ];
    return [
      `================================================================`,
      `OMEGA VIRTUAL OT 9.0 — SIMULATED OPERATIVE NOTE`,
      `================================================================`,
      `Date (UTC):       ${note.generatedUtc}`,
      `Surgeon:          ${note.surgeon.name} (${note.surgeon.role})`,
      `Institution:      ${note.surgeon.institution}`,
      `Patient:          ${note.patient.id || 'N/A'} (${note.patient.ageSex || ''}, ${note.patient.asa || ''})`,
      `Procedure:        ${note.procedure.title} — ${note.procedure.caseLabel}`,
      `Simulation Mode:  ${note.procedure.engineSource} · Duration: ${note.procedure.durationS} s`,
      ``,
      `SAFETY CHECKLIST`,
      `  WHO Time-Out:            ${note.safetyChecklist.whoTimeOutCompleted ? 'COMPLETED' : 'INCOMPLETE'}`,
      `  Safety View Confirmed:   ${note.safetyChecklist.criticalViewOfSafety.confirmed ? 'YES' : 'NO'} (${note.safetyChecklist.criticalViewOfSafety.label})`,
      ``,
      `OPERATIVE FINDINGS & HEMOSTASIS`,
      ...findingsLines,
      `  Estimated Blood Loss:    ${f.estimatedBloodLossMl} mL`,
      `  Complications:           ${f.complications.join('; ')}`,
      ``,
      `OSATS / GOALS ASSESSMENT`,
      `  Composite Score:         ${note.assessment.compositeScore ?? 'Incomplete'} / 100 (${note.assessment.tier})`,
      ...note.assessment.domains.map((d) => `  - ${d.name.padEnd(36)} ${d.score.toFixed(1)}/5.0  (${d.detail})`),
      ``,
      `DISCLAIMER: ${note.disclaimer}`,
    ].join('\n');
  }

  function printOperativeNote(note, caseId) {
    if (apiOnline && caseId && !String(caseId).startsWith('local_')) {
      window.open(`/api/cases/${encodeURIComponent(caseId)}/operative-note`, '_blank', 'noopener');
      return;
    }
    const w = window.open('', '_blank', 'width=840,height=920');
    if (!w) return;
    w.document.write(`<!doctype html><html><head><title>Operative Note — ${note.patient.id}</title>
      <style>body{font:13px/1.55 Georgia,serif;color:#111;max-width:760px;margin:28px auto;padding:0 18px}
      pre{font:12px/1.5 ui-monospace,monospace;white-space:pre-wrap;background:#f5f7f9;padding:16px;border:1px solid #d2dbe2}
      @media print{button{display:none}}</style></head>
      <body><button onclick="window.print()">Print / Save as PDF</button>
      <pre>${formatOperativeNoteText(note).replace(/</g, '&lt;')}</pre></body></html>`);
    w.document.close();
  }

  function printCurriculumTranscript() {
    const filterId = $('curriculumSurgeonFilter')?.value || 'ALL';
    if (apiOnline) {
      const qs = filterId && filterId !== 'ALL' ? `?surgeon_id=${encodeURIComponent(filterId)}` : '';
      window.open(`/api/transcript${qs}`, '_blank', 'noopener');
      return;
    }
    const prog = computeProgression(savedCases, filterId);
    const surgeonObj = filterId !== 'ALL' ? surgeons.find((s) => s.id === filterId) : null;
    const title = surgeonObj ? `${surgeonObj.name} (${surgeonObj.role})` : 'All Cohort Surgeons';
    const rows = prog.bySpecialty
      .map(
        (sp) =>
          `<tr><td>${sp.label}</td><td><b>${sp.entrustment}</b></td><td>${sp.completedCount}</td><td>${sp.completedCount ? sp.bestScore : '—'}</td><td>${sp.completedCount ? sp.meanScore : '—'}</td><td>${sp.completedCount ? sp.safetyRatePct + '%' : '—'}</td></tr>`
      )
      .join('');
    const w = window.open('', '_blank', 'width=900,height=920');
    if (!w) return;
    w.document.write(`<!doctype html><html><head><title>Omega Virtual OT 9.0 — 12-Specialty Competency Transcript</title>
      <style>body{font:13px/1.5 system-ui,sans-serif;color:#11202c;max-width:860px;margin:24px auto;padding:0 20px}
      h1{margin:0;color:#092536}table{width:100%;border-collapse:collapse;margin-top:12px}
      th,td{border:1px solid #cfdbe4;padding:7px 9px;text-align:left}th{background:#ebf2f7}
      @media print{button{display:none}}</style></head>
      <body><button onclick="window.print()" style="float:right;padding:7px 14px">Print / Save PDF</button>
      <h1>Omega Virtual OT 9.0 — 12-Specialty Competency Transcript</h1>
      <p><b>Trainee / Cohort:</b> ${title} · <b>Autonomous Readiness:</b> ${prog.curriculumCompletionPct}% (${prog.autonomousCount}/${prog.totalSpecialties} Specialties) · <b>Logged Cases:</b> ${prog.totalCases}</p>
      <table><thead><tr><th>Surgical Specialty</th><th>Entrustment Level</th><th>Completed</th><th>Best OSATS</th><th>Mean OSATS</th><th>Safety View %</th></tr></thead><tbody>${rows}</tbody></table>
      <p style="margin-top:18px;font-size:11px;color:#546e80">Synthetic surgical training simulation transcript. Not validated for clinical credentialing or patient care.</p>
      </body></html>`);
    w.document.close();
  }

  function renderReplayDisplay() {
    if (!replayState.record) return;
    const t = Math.max(0, Math.min(replayState.maxS, replayState.timeS));
    replayState.timeS = t;
    $('replayScrubber').value = t.toFixed(2);
    $('replayTimeLabel').textContent = `${t.toFixed(1)}s / ${replayState.maxS.toFixed(1)}s`;
    const showBenchmark = $('replayBenchmarkToggle') ? $('replayBenchmarkToggle').checked : true;
    renderKinematicFrame($('replayKinematicCanvas'), replayState.record, t, { showBenchmark });
    renderVitalsChart($('replayVitalsCanvas'), replayState.record, t);
  }

  function openReplay(record) {
    if (!record) return;
    const stats = analyzeKinematics(record);
    const maxS = Math.max(0.2, stats.durationS);
    replayState = {
      record,
      timeS: maxS,
      maxS,
      playing: false,
      speed: Number($('replaySpeedSelect').value) || 1,
    };

    $('replayTitle').textContent = `${record.procedureTitle || 'Operative Replay'} — ${record.caseLabel || record.caseId}`;
    $('replayMeta').textContent = `Patient ${record.patient?.id || 'N/A'} (${record.patient?.ageSex || ''}) · ${stats.frameCount} telemetry frames @ 5 Hz · Duration ${stats.durationS.toFixed(1)} s · Attending Benchmark ${stats.benchmarkPathCm.toFixed(1)} cm`;

    const econColor = stats.pathEconomyPct >= 85 ? '#65f0d8' : stats.pathEconomyPct >= 65 ? '#ffbe55' : '#ff6a78';
    $('replayStats').innerHTML = `
      <div class="vital-cell"><span class="vital-label">Path Economy</span><span class="vital-val" style="color:${econColor}">${stats.pathEconomyPct}%</span></div>
      <div class="vital-cell"><span class="vital-label">Right / Bench</span><span class="vital-val v-bp">${stats.rightPathCm.toFixed(0)}/${stats.benchmarkPathCm.toFixed(0)}cm</span></div>
      <div class="vital-cell"><span class="vital-label">Tool Changes</span><span class="vital-val" style="color:#e9f4fc">${stats.toolExchanges}</span></div>
      <div class="vital-cell"><span class="vital-label">Peak HR / Min SYS</span><span class="vital-val v-hr">${stats.peakHr} / ${stats.minSys}</span></div>
      <div class="vital-cell"><span class="vital-label">Final EBL</span><span class="vital-val v-ebl">${stats.finalEblMl.toFixed(0)} mL</span></div>
      <div class="vital-cell"><span class="vital-label">Coaching Cues</span><span class="vital-val" style="color:${stats.criticalCueCount ? '#ff6a78' : '#65f0d8'}">${stats.cues.length} (${stats.criticalCueCount} crit)</span></div>
    `;

    const scrubber = $('replayScrubber');
    scrubber.min = '0';
    scrubber.max = maxS.toFixed(2);
    scrubber.step = '0.05';
    scrubber.value = maxS.toFixed(2);
    $('replayPlayBtn').textContent = 'Play';

    const chips = $('replayCueChips');
    chips.innerHTML = '';
    if (!stats.cues.length) {
      chips.innerHTML = '<span style="font-size:12px;color:#8ba7bc">No coaching cues captured for this run.</span>';
    } else {
      for (const cue of stats.cues) {
        const btn = document.createElement('button');
        btn.className = `cue-chip ${cue.severity}`;
        btn.textContent = `${cue.s.toFixed(1)}s · ${cue.label}`;
        btn.title = cue.detail;
        btn.addEventListener('click', () => {
          replayState.playing = false;
          $('replayPlayBtn').textContent = 'Play';
          replayState.timeS = cue.s;
          renderReplayDisplay();
        });
        chips.appendChild(btn);
      }
    }

    if (!$('replayDialog').open) $('replayDialog').showModal();
    renderReplayDisplay();
  }

  function renderCurriculumDashboard() {
    const sel = $('curriculumSurgeonFilter');
    const prevVal = sel.value || 'ALL';
    sel.innerHTML = '<option value="ALL">All Cohort Surgeons</option>';
    for (const s of surgeons) {
      const opt = document.createElement('option');
      opt.value = s.id;
      opt.textContent = `${s.name} (${s.role})`;
      sel.appendChild(opt);
    }
    sel.value = Array.from(sel.options).some((o) => o.value === prevVal) ? prevVal : 'ALL';

    const prog = computeProgression(savedCases, sel.value);
    $('curriculumCompletionBadge').textContent = `${prog.curriculumCompletionPct}% Autonomous (${prog.autonomousCount}/${prog.totalSpecialties} Specialties)`;
    renderCurriculumCharts($('curriculumChartCanvas'), prog);

    $('curriculumGrid').innerHTML = prog.bySpecialty
      .map((sp) => {
        const cls = sp.entrustment.replace(/\s+/g, '');
        return `<div class="milestone-card">
          <div class="m-title">${sp.short}</div>
          <span class="m-level ${cls}">${sp.entrustment}</span>
          <div style="color:#9ab6ca">${sp.completedCount} done · Best ${sp.completedCount ? sp.bestScore : '—'}</div>
        </div>`;
      })
      .join('');
  }

  function renderCohortLeaderboard() {
    const tbody = $('cohortLeaderboardBody');
    if (!tbody) return;
    const ranked = computeCohortLeaderboard(surgeons, savedCases, computeProgression);
    tbody.innerHTML = ranked
      .map(
        (r, idx) => `<tr>
        <td><b>#${idx + 1}</b></td>
        <td><b>${r.name}</b></td>
        <td>${r.role}</td>
        <td><b style="color:${r.autonomousCount > 0 ? '#65f2d6' : '#92afc4'}">${r.autonomousCount}/${r.totalSpecialties}</b> (${r.curriculumPct}%)</td>
        <td>${r.completedCount}</td>
        <td><b>${r.meanScore !== null ? r.meanScore : '—'}</b></td>
        <td>${r.safetyRatePct !== null ? r.safetyRatePct + '%' : '—'}</td>
        <td>${r.meanEblMl !== null ? r.meanEblMl + ' mL' : '—'}</td>
      </tr>`
      )
      .join('');
  }

  function renderPortfolioTable() {
    renderCurriculumDashboard();
    renderCohortLeaderboard();
    const completed = savedCases.filter((c) => c.completed && Number.isFinite(c.compositeScore));
    const avgScore = completed.length
      ? (completed.reduce((s, c) => s + c.compositeScore, 0) / completed.length).toFixed(1)
      : '—';
    const cvsRate = savedCases.length
      ? Math.round((savedCases.filter((c) => c.cvsConfirmed).length / savedCases.length) * 100) + '%'
      : '—';
    const avgEbl = savedCases.length
      ? (savedCases.reduce((s, c) => s + (c.eblMl || 0), 0) / savedCases.length).toFixed(0) + ' mL'
      : '—';

    $('portfolioStats').innerHTML = `
      <div class="vital-cell"><span class="vital-label">Total Logged Cases</span><span class="vital-val" style="color:#e9f4fc">${savedCases.length}</span></div>
      <div class="vital-cell"><span class="vital-label">Mean OSATS Score</span><span class="vital-val v-hr">${avgScore}</span></div>
      <div class="vital-cell"><span class="vital-label">Safety View Rate</span><span class="vital-val v-spo2">${cvsRate}</span></div>
      <div class="vital-cell"><span class="vital-label">Mean EBL</span><span class="vital-val v-bp">${avgEbl}</span></div>
    `;

    const tbody = $('portfolioRows');
    if (!savedCases.length) {
      tbody.innerHTML = '<tr><td colspan="9" style="color:#8ba7bc;text-align:center;padding:18px">No cases recorded yet. Complete an operation to populate the log.</td></tr>';
      return;
    }

    tbody.innerHTML = '';
    for (const c of savedCases) {
      const tr = document.createElement('tr');
      const dateStr = c.createdAt ? new Date(c.createdAt).toLocaleString() : '—';
      tr.innerHTML = `
        <td>${dateStr}</td>
        <td><b>${c.surgeonName || '—'}</b><br><span style="font-size:11px;color:#8ba7bc">${c.surgeonRole || ''}</span></td>
        <td>${c.caseLabel || c.caseId}</td>
        <td><b>${c.compositeScore ?? 'Inc.'}</b></td>
        <td>${c.tier || '—'}</td>
        <td>${c.cvsConfirmed ? '✓' : '✗'}</td>
        <td>${Number(c.eblMl || 0).toFixed(0)} mL</td>
        <td>${c.facultyVerdict ? `<b>${c.facultyVerdict}</b><br><span style="font-size:11px;color:#8ba7bc">${c.facultyReviewer || ''}</span>` : '<span style="color:#8ba7bc">Pending</span>'}</td>
        <td style="white-space:nowrap">
          <button data-replay="${c.id}" style="padding:4px 8px;font-size:11.5px">Replay</button>
          <button data-review="${c.id}" style="padding:4px 8px;font-size:11.5px">Review</button>
          <button data-note="${c.id}" style="padding:4px 8px;font-size:11.5px">Note</button>
        </td>
      `;
      tbody.appendChild(tr);
    }

    tbody.querySelectorAll('[data-replay]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.replay;
        const item = savedCases.find((x) => String(x.id) === String(id));
        if (apiOnline && !String(id).startsWith('local_')) {
          try {
            const res = await fetch(`/api/cases/${encodeURIComponent(id)}`);
            if (res.ok) {
              const full = await res.json();
              if (full.record) {
                openReplay(full.record);
                return;
              }
            }
          } catch {}
        }
        if (item?.record) openReplay(item.record);
      });
    });

    tbody.querySelectorAll('[data-review]').forEach((btn) => {
      btn.addEventListener('click', () => {
        reviewingCaseId = btn.dataset.review;
        const item = savedCases.find((x) => String(x.id) === String(reviewingCaseId));
        $('facultyCaseHeading').textContent = `Faculty Sign-off · Case #${reviewingCaseId} (${item?.surgeonName || ''})`;
        $('facultyReviewer').value = item?.facultyReviewer || '';
        $('facultyVerdict').value = item?.facultyVerdict || 'Approved';
        $('facultyNotes').value = item?.facultyNotes || '';
        $('facultyReviewBox').hidden = false;
      });
    });

    tbody.querySelectorAll('[data-note]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.note;
        const item = savedCases.find((x) => String(x.id) === String(id));
        if (item?.note) printOperativeNote(item.note, id);
        else if (apiOnline) window.open(`/api/cases/${encodeURIComponent(id)}/operative-note`, '_blank', 'noopener');
      });
    });
  }

  async function saveFacultyReview() {
    if (!reviewingCaseId) return;
    const reviewer = $('facultyReviewer').value.trim() || 'Attending Faculty';
    const verdict = $('facultyVerdict').value;
    const notes = $('facultyNotes').value.trim();

    if (apiOnline && !String(reviewingCaseId).startsWith('local_')) {
      const headers = { 'Content-Type': 'application/json' };
      if (attendingPin) headers['X-Attending-Pin'] = attendingPin;
      const res = await fetch(`/api/cases/${encodeURIComponent(reviewingCaseId)}/review`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ reviewer, verdict, notes }),
      });
      if (res.ok) {
        await loadSurgeonsAndCases();
        $('facultyReviewBox').hidden = true;
        renderPortfolioTable();
        return;
      }
    }
    const item = savedCases.find((x) => String(x.id) === String(reviewingCaseId));
    if (item) {
      item.facultyReviewer = reviewer;
      item.facultyVerdict = verdict;
      item.facultyNotes = notes;
      persistLocalState();
    }
    $('facultyReviewBox').hidden = true;
    renderPortfolioTable();
  }

  function updateVentVitalsLine() {
    if ($('ventVitalsLine')) {
      $('ventVitalsLine').textContent = `Hb ${pkEngine.hbGdL.toFixed(1)} g/dL · Temp ${pkEngine.tempC.toFixed(1)}°C · Pressor ${pkEngine.pressorPlasma.toFixed(1)}×`;
    }
  }

  async function broadcastTeamAction(action, payload = {}) {
    if (!apiOnline) return;
    try {
      const surgeon = surgeons.find((s) => s.id === activeSurgeonId) || surgeons[0];
      await fetch('/api/team/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: teamRole,
          sender: surgeon?.name || 'OR Team',
          action,
          payload,
        }),
      });
    } catch {}
  }

  function administerAnesthesiaDrug(drugId, fromTeam = false) {
    if (!sim || sim.phase === 'briefing' || sim.completed) return false;
    if (drugId === 'txa' && anesthesiaState.txaGiven) return false;
    const res = pkEngine.administer(drugId, sim);
    if (!res.ok) return false;
    if (drugId === 'bolus') anesthesiaState.bolusCount++;
    if (drugId === 'txa') anesthesiaState.txaGiven = true;
    if (drugId === 'pressor') anesthesiaState.pressorCount++;
    sim.vitals.map = Math.round((sim.vitals.sys + 2 * sim.vitals.dia) / 3);
    if (typeof sim.logEvent === 'function') {
      sim.logEvent(`anesthesia_${drugId}`, `Anesthesia: ${res.message}`);
    }
    if ($('anesthesiaStatus')) {
      $('anesthesiaStatus').textContent = `${res.message} · BP ${Math.round(sim.vitals.sys)}/${Math.round(sim.vitals.dia)}`;
    }
    updateVentVitalsLine();
    showAlarm({ level: 'ok', text: `Anesthesia: ${res.message}` });
    if (!fromTeam) broadcastTeamAction('drug', { drugId });
    updateHud();
    return true;
  }

  function triggerComplicationCascade(type) {
    if (!sim || sim.phase === 'briefing' || sim.completed) return false;
    const res = pkEngine.triggerComplication(type, sim);
    if (!res.ok) return false;
    if (typeof sim.logEvent === 'function') {
      sim.logEvent(`complication_${type}`, res.message);
    }
    updateVentVitalsLine();
    showAlarm({ level: res.level || 'warn', text: res.message });
    broadcastTeamAction('complication', { type });
    updateHud();
    return true;
  }

  function setInstrumentDepth(mm) {
    const clean = Math.max(-10, Math.min(12, Math.round(Number(mm) || 0)));
    if (scene) scene.setInstrumentDepth(clean);
    if ($('depthSlider')) $('depthSlider').value = clean;
    if ($('depthVal')) $('depthVal').textContent = `${clean} mm`;
    const info = classifyTissueDepth(clean);
    if ($('depthLayerBadge')) {
      $('depthLayerBadge').textContent = info.layer.split(' ')[0];
      $('depthLayerBadge').title = `${info.layer} (Resistance ${Math.round(info.resistance * 100)}%)`;
      $('depthLayerBadge').classList.toggle('hazard', !info.safe);
    }
    if (!info.safe && sim && sim.phase !== 'briefing') {
      haptics.pulse('hazard_thump', 1.0, webxr.activeSession);
      showAlarm({ level: 'high', text: `3D DEPTH WARNING (${clean} mm): ${info.layer} — retract immediately!` });
    }
  }

  function setFulcrumMode(enabled) {
    const on = Boolean(enabled);
    if (scene) scene.setFulcrumEnabled(on);
    if ($('fulcrumBtn')) {
      $('fulcrumBtn').textContent = `Fulcrum: ${on ? 'ON' : 'OFF'}`;
      $('fulcrumBtn').classList.toggle('active-pill', on);
    }
  }

  function setDeformableMode(enabled) {
    const on = Boolean(enabled);
    if (on && scene?.volumeMeshMode) {
      setVolumeMeshMode(false);
    }
    if (scene) {
      scene.setDeformableMode(on);
      if (on && scene.cameraMode === 'full_body') {
        setCameraPreset(0, 1.0, 'operate');
      }
      scene.render(sim, 0);
      renderAnatomyCallouts(true);
    }
    if ($('deformableModeBtn')) {
      $('deformableModeBtn').textContent = `3D Soft Tissue: ${on ? 'ON' : 'OFF'}`;
      $('deformableModeBtn').classList.toggle('active-pill', on);
    }
    if ($('deformableSutureBtn')) $('deformableSutureBtn').hidden = !on;
    if ($('deformableResetBtn')) $('deformableResetBtn').hidden = !on;
    if (on) {
      showAlarm({
        level: 'ok',
        text: '3D Deformable Soft-Tissue active (1,008 verts): Hold Drag with Dissector/Hook to incise & char; click 3D Suture Stitch (or Clipper) to approximate wound edges.',
      });
    }
    updateHud();
  }

  function rebuildVolumeMesh(presetKey = activeIsoPreset) {
    activeIsoPreset = presetKey || 'auto';
    if ($('isoPresetSelect')) $('isoPresetSelect').value = activeIsoPreset;
    const vol =
      importedMedical.volume?.ok
        ? importedMedical.volume
        : activeVolume?.ok
          ? activeVolume
          : buildSyntheticVolume(activeProcedure);
    activeVolume = vol;
    if (!scene) return { ok: false, error: 'Scene not initialized.' };
    const res = scene.buildPatientVolumeMesh(vol, activeIsoPreset);
    if (res.ok) {
      scene.render(sim, 0);
      renderAnatomyCallouts(true);
    }
    return res;
  }

  function setVolumeMeshMode(enabled, presetKey = activeIsoPreset) {
    const on = Boolean(enabled);
    if (on && scene?.deformableMode) {
      setDeformableMode(false);
    }
    if (on) {
      const built = rebuildVolumeMesh(presetKey);
      if (!built.ok) {
        showAlarm({ level: 'warn', text: `3D Scan Mesh error: ${built.error || 'No volumetric CT/MRI data.'}` });
        return built;
      }
      if (scene) {
        scene.setVolumeMeshMode(true);
        if (scene.cameraMode === 'full_body') {
          setCameraPreset(0, 1.0, 'operate');
        }
        scene.render(sim, 0);
        renderAnatomyCallouts(true);
      }
      if ($('volumeMeshBtn')) {
        $('volumeMeshBtn').textContent = '3D Scan Mesh: ON';
        $('volumeMeshBtn').classList.add('active-pill');
      }
      if ($('isoPresetSelect')) $('isoPresetSelect').hidden = false;
      const s = built.summary;
      showAlarm({
        level: 'ok',
        text: `3D Patient Scan Mesh active (${s.modality} · ${s.triangleCount.toLocaleString()} tris${s.hasLesionOverlay ? ' · Dual-Shell Cortex + Glowing Lesion' : ''}) — Right-Drag for 360° Orbit!`,
      });
      updateHud();
      return built;
    } else {
      if (scene) {
        scene.setVolumeMeshMode(false);
        scene.render(sim, 0);
        renderAnatomyCallouts(true);
      }
      if ($('volumeMeshBtn')) {
        $('volumeMeshBtn').textContent = '3D Scan Mesh: OFF';
        $('volumeMeshBtn').classList.remove('active-pill');
      }
      if ($('isoPresetSelect')) $('isoPresetSelect').hidden = true;
      updateHud();
      return { ok: true, active: false };
    }
  }

  function executeVoiceCommand(transcript) {
    const cmd = voiceAssistant.parseCommand(transcript);
    if (!cmd.matched) {
      showAlarm({ level: 'warn', text: cmd.label });
      return cmd;
    }
    if (cmd.action === 'anesthesia') {
      const map = { fluid: 'bolus', vasopressor: 'pressor', epinephrine: 'pressor', blood: 'prbc', fio2: 'fio2' };
      if (cmd.arg === 'fio2') {
        pkEngine.setVentilator({ fio2Pct: 100 });
        if ($('ventFio2')) $('ventFio2').value = 100;
        if ($('ventFio2Val')) $('ventFio2Val').textContent = '100%';
        updateVentVitalsLine();
      } else {
        const applied = administerAnesthesiaDrug(map[cmd.arg] || 'bolus');
        if (!applied && sim?.vitals) {
          // Even during pre-op briefing, acknowledge order cleanly on monitor status
          if ($('anesthesiaStatus')) $('anesthesiaStatus').textContent = `${cmd.label} queued for induction`;
        }
      }
    } else if (cmd.action === 'body') {
      if (cmd.arg === 'field') setCameraPreset(0, 1.0, 'operate');
      else {
        setCameraPreset(0, 1.0, 'full_body');
        setBodyMode(cmd.arg === 'xray' ? 'translucent' : cmd.arg);
      }
    } else if (cmd.action === 'camera') {
      if (cmd.arg === 'wide') setCameraPreset(0, 1.0, 'full_body');
      else if (cmd.arg === 'macro') setCameraPreset(0, 1.4, 'operate');
      else if (cmd.arg === 'overhead') { setCameraPreset(0, 1.0, 'operate'); scene?.adjustOrbit(0, -0.35); }
      else if (cmd.arg === 'reset') scene?.resetOrbit();
    } else if (cmd.action === 'volume3d') {
      setVolumeMeshMode(!scene?.volumeMeshMode);
    } else if (cmd.action === 'deformable') {
      setDeformableMode(!scene?.deformableMode);
    } else if (cmd.action === 'pbr') {
      $('pbrQualityBtn')?.click();
    } else if (cmd.action === 'tool') {
      const tMap = { cautery: 'hook', clip: 'clipper', scissors: 'shears', suction: 'suction', suture: 'clipper', grasper: 'dissector' };
      const targetId = tMap[cmd.arg] || 'dissector';
      if (typeof sim?.selectTool === 'function') {
        sim.selectTool(targetId);
        renderToolTray();
      }
    } else if (cmd.action === 'workflow') {
      if (cmd.arg === 'who') {
        $('checkAllWho')?.click();
      } else if (cmd.arg === 'cvs') {
        $('confirmCvsBtn')?.click();
      }
    } else if (cmd.action === 'ui' && cmd.arg === 'medical_data') {
      $('medicalDataBtn')?.click();
    } else if (cmd.action === 'sim') {
      if (cmd.arg === 'pause' && !sim.paused) togglePause();
      if (cmd.arg === 'resume' && sim.paused) togglePause();
    }
    showAlarm({ level: 'ok', text: `OR Voice Executed: ${cmd.label}` });
    updateHud();
    return cmd;
  }

  function addDeformableSuture(x, y) {
    if (!scene || !scene.deformableField) return null;
    const presetXs = [-10, -4, 2, 8, -7, -1, 5, 11];
    const sx = Number.isFinite(x) ? x : presetXs[deformableSutureIdx % presetXs.length];
    const sy = Number.isFinite(y) ? y : 0;
    deformableSutureIdx++;
    const stitch = scene.addDeformableSuture(sx, sy - 3.6, sx, sy + 3.6);
    if (stitch && stitch.ok) {
      audio.playClip();
      haptics.pulse('suture_knot', 1.0, webxr.activeSession);
      const m = scene.getDeformableMetrics();
      showAlarm({
        level: 'ok',
        text: `3D Braided Suture #${m.sutureCount} tied · Depth ${m.maxDepthMm} mm · Wound Gap ${m.meanWoundGapMm} mm (${m.closedGapPct}% closed)`,
      });
      scene.render(sim, 0);
      renderAnatomyCallouts(true);
    }
    return stitch;
  }

  function syncCameraButtons() {
    const isFull = scene?.cameraMode === 'full_body';
    if ($('camFullBodyBtn')) $('camFullBodyBtn').classList.toggle('active-pill', isFull);
    if ($('camOverviewBtn')) $('camOverviewBtn').classList.toggle('active-pill', !isFull && (sim?.scopeZoom || 1) < 1.25);
    if ($('camCloseupBtn')) $('camCloseupBtn').classList.toggle('active-pill', !isFull && (sim?.scopeZoom || 1) >= 1.25);
  }

  function setCameraPreset(tilt, zoom, mode) {
    if (scene && mode) {
      scene.setCameraMode(mode);
    }
    sim.scopeTilt = tilt;
    sim.scopeZoom = zoom;
    $('scopeTilt').value = tilt;
    $('scopeTiltVal').textContent = `${tilt}°`;
    $('scopeZoom').value = zoom;
    syncCameraButtons();
    renderAnatomyCallouts(true);
    updateHud();
  }

  function setBodyMode(mode) {
    const clean = ['full', 'translucent', 'draped'].includes(mode) ? mode : 'full';
    if ($('bodyModeSelect')) $('bodyModeSelect').value = clean;
    if (scene) {
      scene.setBodyMode(clean);
      scene.render(sim, 0);
      renderAnatomyCallouts(true);
    }
    updateHud();
  }

  function startNewCase(caseId, procedureId) {
    if (procedureId && PROCEDURES[procedureId]) {
      activeProcedure = procedureId;
      $('procedureSelect').value = activeProcedure;
    }
    if (activeVolume?.source !== 'dicom_series') {
      activeVolume = null;
    }
    const meta = procMeta();
    const targetCase = caseId && meta.cases[caseId] ? caseId : meta.defaultCase;
    sim = meta.create(targetCase);
    anesthesiaState = { bolusCount: 0, txaGiven: false, pressorCount: 0 };
    pkEngine.reset();
    if ($('ventFio2')) { $('ventFio2').value = 50; $('ventFio2Val').textContent = '50%'; }
    if ($('ventPeep')) { $('ventPeep').value = 5; $('ventPeepVal').textContent = '5'; }
    if ($('ventSevo')) { $('ventSevo').value = 1.0; $('ventSevoVal').textContent = '1.0'; }
    updateVentVitalsLine();
    if ($('anesthesiaStatus')) {
      $('anesthesiaStatus').textContent = 'Anesthesia standby · Crystalloid, PRBC, TXA, Dantrolene & ventilator ready';
    }
    lastDebriefRecord = null;
    lastSavedCaseId = null;
    audio.setCautery(false);
    audio.setSuction(false);
    $('alarmBanner').hidden = true;
    $('pauseBtn').textContent = 'Pause';
    setInstrumentDepth(0);
    if (scene) {
      scene.resetOrbit();
      scene.setCameraMode('full_body');
      syncCameraButtons();
      scene.render(sim, 0);
      renderAnatomyCallouts(true);
    }
    renderCaseSelector();
    renderBriefing();
    renderToolTray();
    switchSidebarTab('briefing');
    updateHud();
  }

  function bindInputs() {
    const canvas = $('scopeCanvas');

    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    canvas.addEventListener('pointermove', (e) => {
      if (!scene) return;
      if (orbitDragActive) {
        const dx = e.clientX - orbitLastX;
        const dy = e.clientY - orbitLastY;
        orbitLastX = e.clientX;
        orbitLastY = e.clientY;
        scene.adjustOrbit(dx * 0.0085, -dy * 0.0085);
        renderAnatomyCallouts(true);
        return;
      }
      if (sim.paused || sim.completed) return;
      const [rx, ry] = scene.screenToModel(e.clientX, e.clientY);
      const [x, y] = applyFulcrumMapping(rx, ry, scene.fulcrumEnabled);
      sim.moveRight(x, y);
    });

    canvas.addEventListener(
      'wheel',
      (e) => {
        if (!scene) return;
        e.preventDefault();
        if (e.shiftKey) {
          setInstrumentDepth((scene.instrumentDepthMm || 0) + (e.deltaY > 0 ? 1 : -1));
        } else {
          const nextZoom = Math.max(0.65, Math.min(1.65, Number(((sim.scopeZoom || 1) + (e.deltaY < 0 ? 0.08 : -0.08)).toFixed(2))));
          sim.scopeZoom = nextZoom;
          if ($('scopeZoom')) $('scopeZoom').value = nextZoom;
          syncCameraButtons();
          renderAnatomyCallouts(true);
        }
      },
      { passive: false }
    );

    canvas.addEventListener('dblclick', () => {
      if (!scene) return;
      if (scene.cameraMode === 'full_body') {
        setCameraPreset(0, 1.0, 'operate');
      } else {
        scene.resetOrbit();
      }
    });

    const isDiscreteTool = () =>
      sim.rightTool === 'clipper' ||
      sim.rightTool === 'shears' ||
      (activeProcedure === 'vascular' && sim.rightTool === 'hook');

    const triggerDiscrete = () => {
      const res = sim.performDiscreteAction();
      if (res.ok) {
        if (res.event === 'doppler_confirmed') audio.playDopplerTriphasic();
        else if (sim.rightTool === 'clipper' || sim.rightTool === 'hook') {
          audio.playClip();
          haptics.pulse('clip_snap', 1.0, webxr.activeSession);
        } else if (sim.rightTool === 'shears') {
          audio.playShear();
          haptics.pulse('clip_snap', 0.75, webxr.activeSession);
        }
      }
      updateHud();
    };

    canvas.addEventListener('pointerdown', (e) => {
      if (!scene) return;
      if (e.button === 2 || e.shiftKey) {
        orbitDragActive = true;
        orbitLastX = e.clientX;
        orbitLastY = e.clientY;
        return;
      }
      if (scene.cameraMode === 'full_body' && sim.phase !== 'briefing' && scene.isNearActiveSite(e.clientX, e.clientY)) {
        setCameraPreset(0, 1.0, 'operate');
        return;
      }
      if (sim.paused || sim.completed || sim.phase === 'briefing') return;
      audio.ensureContext();
      const [rx, ry] = scene.screenToModel(e.clientX, e.clientY);
      const [x, y] = applyFulcrumMapping(rx, ry, scene.fulcrumEnabled);
      sim.moveRight(x, y);
      if (scene.deformableMode && sim.rightTool === 'clipper') {
        addDeformableSuture(x, y);
        return;
      }
      if (isDiscreteTool()) triggerDiscrete();
      else sim.rightActive = true;
    });

    window.addEventListener('pointerup', () => {
      orbitDragActive = false;
      sim.rightActive = false;
      audio.setCautery(false);
      audio.setSuction(false);
    });

    window.addEventListener('keydown', (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      keysDown.add(e.code);
      if (e.key >= '1' && e.key <= '6') {
        const tool = procMeta().tools[Number(e.key) - 1];
        if (tool) {
          sim.selectTool(tool.id);
          renderToolTray();
          updateHud();
        }
      } else if (e.code === 'KeyG') {
        sim.toggleLeftGrasp();
        updateHud();
      } else if (e.code === 'KeyQ') {
        sim.setJawAngle(sim.jawAngle - 5);
        updateHud();
      } else if (e.code === 'KeyE') {
        sim.setJawAngle(sim.jawAngle + 5);
        updateHud();
      } else if (e.code === 'KeyZ') {
        setInstrumentDepth((scene?.instrumentDepthMm || 0) - 1);
      } else if (e.code === 'KeyX') {
        setInstrumentDepth((scene?.instrumentDepthMm || 0) + 1);
      } else if (e.code === 'KeyR') {
        if (scene) {
          scene.resetOrbit();
          renderAnatomyCallouts(true);
        }
      } else if (e.code === 'KeyB') {
        setCameraPreset(0, 1.0, scene?.cameraMode === 'full_body' ? 'operate' : 'full_body');
      } else if (e.code === 'KeyP') {
        togglePause();
      } else if (e.code === 'KeyM') {
        toggleAudio();
      } else if (e.key === '?') {
        e.preventDefault();
        if ($('referenceDialog').open) $('referenceDialog').close();
        else openReferenceModal();
      } else if (e.code === 'Space' && sim.phase !== 'briefing') {
        e.preventDefault();
        if (isDiscreteTool()) triggerDiscrete();
        else sim.rightActive = true;
      }
    });

    window.addEventListener('keyup', (e) => {
      keysDown.delete(e.code);
      if (e.code === 'Space') {
        sim.rightActive = false;
        audio.setCautery(false);
        audio.setSuction(false);
      }
    });

    $('surgeonSelect').addEventListener('change', (e) => { activeSurgeonId = e.target.value; });
    $('procedureSelect').addEventListener('change', (e) => startNewCase(null, e.target.value));
    $('caseSelect').addEventListener('change', (e) => startNewCase(e.target.value));
    $('resetCaseBtn').addEventListener('click', () => startNewCase($('caseSelect').value));

    $('tabBriefing').addEventListener('click', () => switchSidebarTab('briefing'));
    $('tabOperative').addEventListener('click', () => switchSidebarTab('operative'));

    $('ctSlice').addEventListener('input', () => { sim.markCTReviewed(); renderCT(); });
    $('ctWindow').addEventListener('change', () => { sim.markCTReviewed(); renderCT(); });
    $('ctLabels').addEventListener('change', renderCT);

    $('checkAllWho').addEventListener('click', () => {
      sim.markCTReviewed();
      for (const item of procMeta().whoItems) sim.toggleWhoCheck(item.id, true);
      renderBriefing();
    });

    $('startOpBtn').addEventListener('click', () => {
      audio.ensureContext();
      if (sim.completeWhoTimeOut()) {
        audio.playAlarm('ok');
        setCameraPreset(0, 1.0, 'operate');
        switchSidebarTab('operative');
        updateHud();
      }
    });

    $('autoRetractBtn').addEventListener('click', () => {
      if (sim.autoRetractOptimal()) updateHud();
    });
    $('leftGraspBtn').addEventListener('click', () => {
      sim.toggleLeftGrasp();
      updateHud();
    });
    $('bagSpecimenBtn').addEventListener('click', () => {
      if (typeof sim.extractSpecimen === 'function' && sim.extractSpecimen()) {
        audio.playAlarm('ok');
        updateHud();
      }
    });
    $('deployMeshBtn').addEventListener('click', () => {
      if (typeof sim.deployMesh === 'function' && sim.deployMesh()) {
        audio.playAlarm('ok');
        sim.selectTool('clipper');
        renderToolTray();
        updateHud();
      }
    });
    $('verifyWaterSealBtn').addEventListener('click', () => {
      if (typeof sim.verifyWaterSeal === 'function' && sim.verifyWaterSeal()) {
        audio.playAlarm('ok');
        updateHud();
      }
    });
    $('insertBougieBtn').addEventListener('click', () => {
      if (typeof sim.insertBougie === 'function' && sim.insertBougie()) {
        audio.playAlarm('ok');
        updateHud();
      }
    });
    $('extractRemnantBtn').addEventListener('click', () => {
      if (typeof sim.extractSpecimen === 'function' && sim.extractSpecimen()) {
        audio.playAlarm('ok');
        updateHud();
      }
    });
    $('insertAirwayBougieBtn').addEventListener('click', () => {
      if (typeof sim.insertBougie === 'function' && sim.insertBougie()) {
        audio.playAlarm('ok');
        updateHud();
      }
    });
    $('confirmVentilationBtn').addEventListener('click', () => {
      if (typeof sim.confirmVentilation === 'function' && sim.confirmVentilation()) {
        audio.playAlarm('ok');
        sim.selectTool('shears');
        renderToolTray();
        updateHud();
      }
    });
    $('verifyIcgBtn').addEventListener('click', () => {
      if (typeof sim.verifyICGPerfusion === 'function' && sim.verifyICGPerfusion()) {
        audio.playAlarm('ok');
        updateHud();
      }
    });
    $('extractColonBtn').addEventListener('click', () => {
      if (typeof sim.extractSpecimen === 'function' && sim.extractSpecimen()) {
        audio.playAlarm('ok');
        updateHud();
      }
    });
    $('verifyDecompressionBtn').addEventListener('click', () => {
      if (typeof sim.verifyDecompression === 'function' && sim.verifyDecompression()) {
        audio.playAlarm('ok');
        updateHud();
      }
    });
    $('deliverNeonateBtn').addEventListener('click', () => {
      if (typeof sim.deliverNeonate === 'function' && sim.deliverNeonate()) {
        audio.playAlarm('ok');
        sim.selectTool('suction');
        renderToolTray();
        updateHud();
      }
    });
    $('confirmToneBtn').addEventListener('click', () => {
      if (typeof sim.confirmUterineTone === 'function' && sim.confirmUterineTone()) {
        audio.playAlarm('ok');
        updateHud();
      }
    });
    $('fluoroToggleBtn').addEventListener('click', () => {
      if (typeof sim.toggleFluoroOverlay === 'function') {
        sim.toggleFluoroOverlay();
        audio.playClip();
        updateHud();
      }
    });
    $('fluoroShotBtn').addEventListener('click', () => {
      if (typeof sim.takeFluoroShot === 'function' && sim.takeFluoroShot()) {
        audio.playAlarm('ok');
        updateHud();
      }
    });
    $('verifyTtfmBtn').addEventListener('click', () => {
      if (typeof sim.verifyGraftFlow === 'function' && sim.verifyGraftFlow()) {
        audio.playDopplerTriphasic();
        updateHud();
      }
    });
    $('drugBolusBtn').addEventListener('click', () => administerAnesthesiaDrug('bolus'));
    $('drugTxaBtn').addEventListener('click', () => administerAnesthesiaDrug('txa'));
    $('drugPressorBtn').addEventListener('click', () => administerAnesthesiaDrug('pressor'));

    $('jawAngle').addEventListener('input', (e) => {
      sim.setJawAngle(Number(e.target.value));
      $('jawAngleVal').textContent = `${sim.jawAngle}°`;
    });
    $('scopeTilt').addEventListener('input', (e) => {
      sim.scopeTilt = Number(e.target.value);
      $('scopeTiltVal').textContent = `${sim.scopeTilt}°`;
    });
    $('scopeZoom').addEventListener('input', (e) => {
      sim.scopeZoom = Number(e.target.value);
    });
    if ($('camFullBodyBtn')) {
      $('camFullBodyBtn').addEventListener('click', () => setCameraPreset(0, 1.0, 'full_body'));
    }
    $('camOverviewBtn').addEventListener('click', () => setCameraPreset(0, 1.0, 'operate'));
    $('camCloseupBtn').addEventListener('click', () => setCameraPreset(0, 1.4, 'operate'));
    $('camAngledBtn').addEventListener('click', () =>
      setCameraPreset(sim.scopeTilt <= 0 ? 20 : -20, 1.15, scene ? scene.cameraMode : 'operate')
    );
    if ($('bodyModeSelect')) {
      $('bodyModeSelect').addEventListener('change', (e) => setBodyMode(e.target.value));
    }

    $('confirmCvsBtn').addEventListener('click', () => {
      if (sim.confirmCVS()) {
        audio.playAlarm('ok');
        if (activeProcedure === 'vascular') {
          sim.selectTool('hook');
          sim.setJawAngle(0);
        } else if (activeProcedure === 'cesarean' || activeProcedure === 'orthopedics') {
          sim.selectTool('suction');
          sim.setJawAngle(0);
        } else if (activeProcedure === 'colectomy' || activeProcedure === 'craniotomy') {
          sim.selectTool('shears');
          sim.setJawAngle(0);
        } else if (
          activeProcedure === 'hernia' ||
          activeProcedure === 'thoracostomy' ||
          activeProcedure === 'gastrectomy' ||
          activeProcedure === 'cricothyroidotomy' ||
          activeProcedure === 'cabg'
        ) {
          sim.selectTool('clipper');
          sim.setJawAngle(0);
        } else {
          sim.selectTool('clipper');
          sim.setJawAngle(activeProcedure === 'appendectomy' ? 15 : -20);
        }
        renderToolTray();
        updateHud();
      }
    });

    $('referenceBtn').addEventListener('click', openReferenceModal);
    $('closeRefBtn').addEventListener('click', () => $('referenceDialog').close());

    $('triggerBleedBtn').addEventListener('click', () => {
      if (sim.phase === 'briefing') return;
      sim.triggerArterialBleed('Instructor crisis drill');
      updateHud();
    });

    $('toggleGuides').addEventListener('click', () => {
      if (!scene) return;
      if (activeExam && !activeExam.guidesAllowed) {
        showAlarm({ level: 'warn', text: 'Guides are locked OFF during Blind OSCE Examination mode!' });
        return;
      }
      scene.showGuides = !scene.showGuides;
      $('toggleGuides').textContent = `Guides: ${scene.showGuides ? 'ON' : 'OFF'}`;
      $('toggleGuides').classList.toggle('active-pill', scene.showGuides);
      renderAnatomyCallouts(true);
    });

    $('toggleAudio').addEventListener('click', toggleAudio);
    $('pauseBtn').addEventListener('click', togglePause);
    $('finishOpBtn').addEventListener('click', openDebrief);

    $('closeDebriefBtn').addEventListener('click', () => $('debriefDialog').close());
    if ($('launchRecommendedDrillBtn')) {
      $('launchRecommendedDrillBtn').addEventListener('click', () => {
        if (!lastCoachingPlan?.recommendedDrill) return;
        const drill = lastCoachingPlan.recommendedDrill;
        $('debriefDialog').close();
        if (drill.mode === 'blind_osce') {
          launchOsceExam({
            id: 'coach_osce_' + Date.now(),
            title: `Attending Coach Blind OSCE — ${PROCEDURES[drill.procedureType]?.title || drill.procedureType}`,
            procedureType: drill.procedureType,
            caseId: drill.caseId,
            timeLimitS: 210,
            passingScore: 85,
            guidesAllowed: false,
            autoRetractAllowed: false,
            crisisAtS: 0,
            author: 'Attending Coach',
          });
        } else {
          exitOsceExam();
          startNewCase(drill.caseId, drill.procedureType);
          showAlarm({ level: 'ok', text: `Attending Coach launched: ${drill.label}` });
        }
      });
    }
    $('nextCircuitBtn').addEventListener('click', () => {
      if (!activeCircuit) return;
      const nextIdx = activeCircuit.index + 1;
      if (nextIdx < activeCircuit.circuit.stations.length) {
        activeCircuit.index = nextIdx;
        $('debriefDialog').close();
        launchOsceExam(activeCircuit.circuit.stations[nextIdx], true);
      }
    });
    $('openReplayBtn').addEventListener('click', () => {
      if (!lastDebriefRecord) return;
      openReplay(lastDebriefRecord);
    });
    $('closeReplayBtn').addEventListener('click', () => {
      replayState.playing = false;
      $('replayDialog').close();
    });
    $('replayPlayBtn').addEventListener('click', () => {
      if (!replayState.record) return;
      if (!replayState.playing && replayState.timeS >= replayState.maxS - 0.02) {
        replayState.timeS = 0;
      }
      replayState.playing = !replayState.playing;
      $('replayPlayBtn').textContent = replayState.playing ? 'Pause' : 'Play';
      renderReplayDisplay();
    });
    $('replaySpeedSelect').addEventListener('change', (e) => {
      replayState.speed = Number(e.target.value) || 1;
    });
    if ($('replayBenchmarkToggle')) {
      $('replayBenchmarkToggle').addEventListener('change', () => {
        renderReplayDisplay();
      });
    }
    $('replayScrubber').addEventListener('input', (e) => {
      replayState.playing = false;
      $('replayPlayBtn').textContent = 'Play';
      replayState.timeS = Number(e.target.value) || 0;
      renderReplayDisplay();
    });

    $('printNoteBtn').addEventListener('click', () => {
      if (!lastDebriefRecord) return;
      const surgeon = surgeons.find((s) => s.id === activeSurgeonId) || surgeons[0];
      printOperativeNote(buildOperativeNote(lastDebriefRecord, surgeon), lastSavedCaseId);
    });
    $('exportJsonBtn').addEventListener('click', () => {
      if (!lastDebriefRecord) return;
      const surgeon = surgeons.find((s) => s.id === activeSurgeonId) || surgeons[0];
      const payload = {
        ...buildOperativeNote(lastDebriefRecord, surgeon),
        record: lastDebriefRecord,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `omega-${activeProcedure}-${lastDebriefRecord.caseId}-${Date.now()}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    });

    $('examBtn').addEventListener('click', async () => {
      await loadSurgeonsAndCases();
      populateCustomCases($('customProcedure').value);
      renderExamDialog();
      $('examDialog').showModal();
    });
    $('closeExamBtn').addEventListener('click', () => $('examDialog').close());
    $('exitOsceBtn').addEventListener('click', () => {
      exitOsceExam();
      $('examDialog').close();
    });
    $('customProcedure').addEventListener('change', (e) => populateCustomCases(e.target.value));
    $('saveScenarioBtn').addEventListener('click', async () => {
      const proc = $('customProcedure').value;
      const title = $('customTitle').value.trim() || `Custom ${PROCEDURES[proc]?.title || proc} OSCE`;
      const created = await saveCustomScenario({
        title,
        procedureType: proc,
        caseId: $('customCase').value,
        timeLimitS: Number($('customTimeLimit').value) || 240,
        passingScore: Number($('customPassingScore').value) || 85,
        crisisAtS: Number($('customCrisisAt').value) || 0,
        guidesAllowed: !$('customBlindMode').checked,
        autoRetractAllowed: !$('customBlindMode').checked,
        author: (surgeons.find((s) => s.id === activeSurgeonId) || surgeons[0])?.name || 'Attending Instructor',
      });
      $('customTitle').value = '';
      launchOsceExam(created);
      $('examDialog').close();
    });

    $('portfolioBtn').addEventListener('click', async () => {
      await loadSurgeonsAndCases();
      $('facultyReviewBox').hidden = true;
      renderPortfolioTable();
      $('portfolioDialog').showModal();
    });
    $('importCaseJsonBtn').addEventListener('click', () => $('importCaseFile').click());
    $('importCaseFile').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        importCaseJsonObject(parsed);
      } catch (err) {
        showAlarm({ level: 'high', text: `Invalid Case JSON file: ${err.message}` });
      }
      e.target.value = '';
    });
    $('printTranscriptBtn').addEventListener('click', printCurriculumTranscript);
    $('curriculumSurgeonFilter').addEventListener('change', renderCurriculumDashboard);
    $('closePortfolioBtn').addEventListener('click', () => $('portfolioDialog').close());
    $('addSurgeonBtn').addEventListener('click', () => {
      createSurgeonProfile($('newSurgeonName').value, $('newSurgeonRole').value, $('newSurgeonInst').value);
      $('newSurgeonName').value = '';
    });
    $('cancelFacultyBtn').addEventListener('click', () => { $('facultyReviewBox').hidden = true; });
    $('saveFacultyBtn').addEventListener('click', saveFacultyReview);
    $('exportCsvBtn').addEventListener('click', () => {
      if (apiOnline) {
        window.location.href = '/api/export/csv';
        return;
      }
      const header = 'date,surgeon,role,case,score,tier,safety_view,ebl_ml,duration_s,faculty_verdict';
      const rows = savedCases.map((c) =>
        [c.createdAt, c.surgeonName, c.surgeonRole, c.caseLabel, c.compositeScore ?? '', c.tier, c.cvsConfirmed, c.eblMl, c.durationS, c.facultyVerdict || '']
          .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
          .join(',')
      );
      const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'omega-cohort-cases.csv';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    });
    if ($('exportResearchBtn')) {
      $('exportResearchBtn').addEventListener('click', () => {
        if (apiOnline) {
          window.location.href = '/api/export/research-json';
          return;
        }
        const payload = {
          schemaVersion: 'omega-research-9.0',
          anonymized: true,
          generatedAt: new Date().toISOString(),
          caseCount: savedCases.length,
          cases: savedCases.map((c, idx) => ({
            subjectCode: `SUBJ-${String(idx + 1).padStart(3, '0')}`,
            trainingLevel: c.surgeonRole,
            caseId: c.caseId,
            completed: Boolean(c.completed),
            osatsScore: c.compositeScore,
            tier: c.tier,
            safetyViewConfirmed: Boolean(c.cvsConfirmed),
            eblMl: c.eblMl,
            durationS: c.durationS,
          })),
        };
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'omega-research-dataset-v9.json';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      });
    }

    // === Omega Virtual OT 8.0 / 9.0 Interactive Controls ===
    if ($('depthSlider')) {
      $('depthSlider').addEventListener('input', (e) => setInstrumentDepth(Number(e.target.value)));
    }
    if ($('fulcrumBtn')) {
      $('fulcrumBtn').addEventListener('click', () => setFulcrumMode(!scene?.fulcrumEnabled));
    }
    if ($('deformableModeBtn')) {
      $('deformableModeBtn').addEventListener('click', () => setDeformableMode(!scene?.deformableMode));
    }
    if ($('deformableSutureBtn')) {
      $('deformableSutureBtn').addEventListener('click', () => addDeformableSuture());
    }
    if ($('deformableResetBtn')) {
      $('deformableResetBtn').addEventListener('click', () => {
        if (scene) {
          deformableSutureIdx = 0;
          scene.resetDeformableTissue();
          scene.render(sim, 0);
          renderAnatomyCallouts(true);
          showAlarm({ level: 'ok', text: '3D Deformable Soft-Tissue reset to intact 1,008-vertex epidermis.' });
        }
      });
    }
    if ($('pbrQualityBtn')) {
      $('pbrQualityBtn').addEventListener('click', () => {
        if (!scene) return;
        const next = !scene.photoPbrEnabled;
        scene.setPhotoPbr(next);
        $('pbrQualityBtn').textContent = `Photo PBR: ${next ? 'ON' : 'FAST'}`;
        $('pbrQualityBtn').classList.toggle('active-pill', next);
        showAlarm({ level: 'ok', text: next ? 'Photorealistic PBR enabled (OR IBL, wet serosal clearcoat, ACES filmic & soft shadows).' : 'Fast WebGL shading mode enabled.' });
      });
    }
    if ($('webxrBtn')) {
      $('webxrBtn').addEventListener('click', async () => {
        const res = await webxr.toggleSession(scene?.renderer);
        $('webxrBtn').classList.toggle('active-pill', Boolean(res.active));
        $('webxrBtn').textContent = res.active ? 'Exit WebXR' : webxr.supported ? 'WebXR VR: Ready' : 'WebXR VR';
        showAlarm({ level: res.active ? 'ok' : 'warn', text: res.message });
      });
    }
    if ($('resetOrbitBtn')) {
      $('resetOrbitBtn').addEventListener('click', () => {
        if (scene) {
          scene.resetOrbit();
          renderAnatomyCallouts(true);
        }
      });
    }
    if ($('triggerComplicationBtn')) {
      $('triggerComplicationBtn').addEventListener('click', () => {
        triggerComplicationCascade($('complicationSelect')?.value || 'aberrant_anatomy');
      });
    }

    // 3-Plane + Volumetric MIP MPR, Live HU Probe & Real Client-Side Multi-Slice DICOM/RLE (.dcm) Import
    if ($('planeAxialBtn')) $('planeAxialBtn').addEventListener('click', () => setMprPlane('axial'));
    if ($('planeCoronalBtn')) $('planeCoronalBtn').addEventListener('click', () => setMprPlane('coronal'));
    if ($('planeSagittalBtn')) $('planeSagittalBtn').addEventListener('click', () => setMprPlane('sagittal'));
    if ($('planeMipBtn')) $('planeMipBtn').addEventListener('click', () => setMprPlane('mip'));
    if ($('volumetricMprBtn')) $('volumetricMprBtn').addEventListener('click', () => setVolumetricMpr(!volumetricMode));
    if ($('ctCanvas')) {
      $('ctCanvas').addEventListener('pointermove', (e) => {
        const rect = e.target.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const u = (e.clientX - rect.left) / rect.width;
        const v = (e.clientY - rect.top) / rect.height;
        updateHuProbeReadout(u, v);
        if (volumetricMode || activeMprPlane === 'mip' || activeVolume?.source === 'dicom_series') {
          renderCT();
        }
      });
    }
    if ($('invertImgBtn')) {
      $('invertImgBtn').addEventListener('click', () => {
        importedMedical.invertGrayscale = !importedMedical.invertGrayscale;
        $('invertImgBtn').classList.toggle('active-pill', importedMedical.invertGrayscale);
        if ($('medImgInvert')) $('medImgInvert').checked = importedMedical.invertGrayscale;
        renderCT();
        renderMedicalDataHub();
      });
    }
    if ($('importDicomBtn')) $('importDicomBtn').addEventListener('click', () => $('importDicomFile')?.click());
    if ($('clearDicomBtn')) {
      $('clearDicomBtn').addEventListener('click', () => {
        importedDicom = null;
        if (isImportedVolume(activeVolume)) activeVolume = null;
        if (importedMedical.imageRecord?.objectUrl) {
          URL.revokeObjectURL(importedMedical.imageRecord.objectUrl);
        }
        importedMedical.imageRecord = null;
        importedMedical.volume = null;
        $('clearDicomBtn').hidden = true;
        renderCT();
        renderMedicalDataHub();
      });
    }
    if ($('importDicomFile')) {
      $('importDicomFile').addEventListener('change', async (e) => {
        const files = Array.from(e.target.files || []);
        if (!files.length) return;
        await importMedicalFiles(files);
        e.target.value = '';
      });
    }

    // === Universal Real Medical Data Hub (CT / MRI / X-Ray / ECG / Labs / FHIR / HL7 / PDF) ===
    if ($('medicalDataBtn')) {
      $('medicalDataBtn').addEventListener('click', () => {
        loadSavedMedicalRecords();
        renderMedicalDataHub();
        $('medicalDataDialog')?.showModal();
      });
    }
    if ($('closeMedDataBtn')) $('closeMedDataBtn').addEventListener('click', () => $('medicalDataDialog')?.close());
    if ($('applyMedDataBtn')) $('applyMedDataBtn').addEventListener('click', () => applyImportedMedicalData());
    if ($('clearMedDataBtn')) $('clearMedDataBtn').addEventListener('click', () => clearImportedMedicalData());

    if ($('medPickVolumeBtn')) $('medPickVolumeBtn').addEventListener('click', (e) => { e.stopPropagation(); $('medVolumeInput')?.click(); });
    if ($('medPickXrayBtn')) $('medPickXrayBtn').addEventListener('click', (e) => { e.stopPropagation(); $('medXrayInput')?.click(); });
    if ($('medPickEcgBtn')) $('medPickEcgBtn').addEventListener('click', (e) => { e.stopPropagation(); $('medEcgInput')?.click(); });
    if ($('medPickReportBtn')) $('medPickReportBtn').addEventListener('click', (e) => { e.stopPropagation(); $('medReportInput')?.click(); });

    if ($('medDropZone')) {
      const dz = $('medDropZone');
      dz.addEventListener('click', () => $('medMultiFileInput')?.click());
      dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('dragover'); });
      dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
      dz.addEventListener('drop', async (e) => {
        e.preventDefault();
        dz.classList.remove('dragover');
        const files = Array.from(e.dataTransfer?.files || []);
        if (files.length) await importMedicalFiles(files);
      });
    }
    if ($('medMultiFileInput')) {
      $('medMultiFileInput').addEventListener('change', async (e) => {
        const files = Array.from(e.target.files || []);
        if (files.length) await importMedicalFiles(files);
        e.target.value = '';
      });
    }
    if ($('medVolumeInput')) {
      $('medVolumeInput').addEventListener('change', async (e) => {
        const files = Array.from(e.target.files || []);
        if (files.length) await importMedicalFiles(files, 'volume');
        e.target.value = '';
      });
    }
    if ($('medXrayInput')) {
      $('medXrayInput').addEventListener('change', async (e) => {
        const files = Array.from(e.target.files || []);
        if (files.length) await importMedicalFiles(files, 'image');
        e.target.value = '';
      });
    }
    if ($('medEcgInput')) {
      $('medEcgInput').addEventListener('change', async (e) => {
        const files = Array.from(e.target.files || []);
        if (files.length) await importMedicalFiles(files, 'ecg');
        e.target.value = '';
      });
    }
    if ($('medReportInput')) {
      $('medReportInput').addEventListener('change', async (e) => {
        const files = Array.from(e.target.files || []);
        if (files.length) await importMedicalFiles(files, 'report');
        e.target.value = '';
      });
    }
    if ($('medImgBright')) {
      $('medImgBright').addEventListener('input', (e) => {
        importedMedical.imgBright = Number(e.target.value);
        renderCT();
        renderMedicalDataHub();
      });
    }
    if ($('medImgContrast')) {
      $('medImgContrast').addEventListener('input', (e) => {
        importedMedical.imgContrast = Number(e.target.value);
        renderCT();
        renderMedicalDataHub();
      });
    }
    if ($('medImgInvert')) {
      $('medImgInvert').addEventListener('change', (e) => {
        importedMedical.invertGrayscale = Boolean(e.target.checked);
        if ($('invertImgBtn')) $('invertImgBtn').classList.toggle('active-pill', importedMedical.invertGrayscale);
        renderCT();
        renderMedicalDataHub();
      });
    }
    if ($('medEcgLeadSelect')) {
      $('medEcgLeadSelect').addEventListener('change', () => renderMedicalDataHub());
    }
    if ($('medStreamEcgCheck')) {
      $('medStreamEcgCheck').addEventListener('change', (e) => {
        importedMedical.streamEcgLive = Boolean(e.target.checked);
      });
    }
    if ($('medReconstruct3dBtn')) {
      $('medReconstruct3dBtn').addEventListener('click', () => {
        if ($('medicalDataDialog')?.open) $('medicalDataDialog').close();
        setVolumeMeshMode(true, activeIsoPreset);
      });
    }
    if ($('volumeMeshBtn')) {
      $('volumeMeshBtn').addEventListener('click', () => {
        setVolumeMeshMode(!scene?.volumeMeshMode, activeIsoPreset);
      });
    }
    if ($('isoPresetSelect')) {
      $('isoPresetSelect').addEventListener('change', (e) => {
        activeIsoPreset = e.target.value || 'auto';
        if (scene?.volumeMeshMode) {
          setVolumeMeshMode(true, activeIsoPreset);
        }
      });
    }
    if ($('voiceCmdBtn')) {
      $('voiceCmdBtn').addEventListener('click', () => {
        voiceAssistant.toggle(
          (cmd, transcript) => {
            executeVoiceCommand(transcript);
          },
          (st) => {
            $('voiceCmdBtn').classList.toggle('active-pill', Boolean(st.listening));
            $('voiceCmdBtn').textContent = st.listening ? 'Voice OR: ON' : 'Voice OR';
            if (st.message) showAlarm({ level: st.listening ? 'ok' : 'warn', text: st.message });
          }
        );
      });
    }

    // Pharmacokinetic Blood Bank, MH Rescue & Ventilator Controls
    if ($('drugPrbcBtn')) $('drugPrbcBtn').addEventListener('click', () => administerAnesthesiaDrug('prbc'));
    if ($('drugDantroleneBtn')) $('drugDantroleneBtn').addEventListener('click', () => administerAnesthesiaDrug('dantrolene'));
    if ($('syncTeamPingBtn')) {
      $('syncTeamPingBtn').addEventListener('click', () => {
        broadcastTeamAction('ventilator', {
          fio2Pct: pkEngine.fio2Pct,
          peepCmH2O: pkEngine.peepCmH2O,
          sevoMac: pkEngine.sevoMac,
        });
        showAlarm({ level: 'ok', text: `Synced OR Team (${teamRole}): FiO₂ ${pkEngine.fio2Pct}% · PEEP ${pkEngine.peepCmH2O} · Sevo ${pkEngine.sevoMac} MAC` });
      });
    }
    if ($('ventFio2')) {
      $('ventFio2').addEventListener('input', (e) => {
        pkEngine.setVentilator({ fio2Pct: Number(e.target.value) });
        $('ventFio2Val').textContent = `${pkEngine.fio2Pct}%`;
        updateVentVitalsLine();
      });
    }
    if ($('ventPeep')) {
      $('ventPeep').addEventListener('input', (e) => {
        pkEngine.setVentilator({ peepCmH2O: Number(e.target.value) });
        $('ventPeepVal').textContent = `${pkEngine.peepCmH2O}`;
        updateVentVitalsLine();
      });
    }
    if ($('ventSevo')) {
      $('ventSevo').addEventListener('input', (e) => {
        pkEngine.setVentilator({ sevoMac: Number(e.target.value) });
        $('ventSevoVal').textContent = `${pkEngine.sevoMac.toFixed(1)}`;
        updateVentVitalsLine();
      });
    }
    if ($('teamRoleSelect')) {
      $('teamRoleSelect').addEventListener('change', (e) => {
        teamRole = e.target.value;
        showAlarm({ level: 'ok', text: `Active OR Team Role switched to: ${teamRole.toUpperCase()}` });
      });
    }
    if ($('attendingAuthBtn')) {
      $('attendingAuthBtn').addEventListener('click', async () => {
        if (attendingUnlocked) {
          attendingUnlocked = false;
          attendingPin = '';
          $('attendingAuthBtn').textContent = 'Role: Resident';
          $('attendingAuthBtn').classList.remove('active-pill');
          return;
        }
        const pin = window.prompt('Enter Attending Instructor PIN (default: 2026):', '2026');
        if (pin === null) return;
        let ok = pin === '2026';
        if (apiOnline) {
          try {
            const resp = await fetch('/api/auth/verify', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ pin }),
            });
            ok = resp.ok;
          } catch {}
        }
        if (ok) {
          attendingUnlocked = true;
          attendingPin = pin;
          $('attendingAuthBtn').textContent = 'Attending ✓';
          $('attendingAuthBtn').classList.add('active-pill');
          showAlarm({ level: 'ok', text: 'Attending Instructor mode unlocked for signed faculty evaluations & OSCE authoring.' });
        } else {
          showAlarm({ level: 'high', text: 'Invalid Attending Instructor PIN.' });
        }
      });
    }

    // Visual Case Authoring Studio Canvas (inside OSCE Dialog)
    const renderAuthorMap = () => {
      const c = $('authorMapCanvas');
      if (!c) return;
      const ctx = c.getContext('2d');
      const w = c.width;
      const h = c.height;
      ctx.fillStyle = '#091622';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(72,126,158,0.28)';
      ctx.beginPath();
      ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h);
      ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2);
      ctx.stroke();

      const toPx = (mx, my) => [w / 2 + (mx / 18) * (w * 0.44), h / 2 - (my / 14) * (h * 0.42)];
      const [lx, ly] = toPx(authorMapState.lesionX, authorMapState.lesionY);
      const [dx, dy] = toPx(authorMapState.dangerX, authorMapState.dangerY);

      ctx.strokeStyle = '#ff5a6e';
      ctx.fillStyle = 'rgba(255,90,110,0.22)';
      ctx.beginPath(); ctx.arc(dx, dy, 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ff9ea8'; ctx.font = '700 9.5px ui-monospace, monospace'; ctx.fillText('HAZARD', dx - 18, dy - 16);

      ctx.strokeStyle = '#4de8cf';
      ctx.fillStyle = 'rgba(77,232,207,0.26)';
      ctx.beginPath(); ctx.arc(lx, ly, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#65f2d6'; ctx.fillText('TARGET', lx - 18, ly - 14);

      const v = validateCustomAnatomyCase({ ...authorMapState, procedureType: $('customProcedure')?.value });
      if ($('authorSepBadge')) {
        $('authorSepBadge').textContent = `Target (${v.lesionPos[0]}, ${v.lesionPos[1]}) · Hazard (${v.dangerPos[0]}, ${v.dangerPos[1]}) · Separation ${v.separationMm} mm ${v.valid ? '✓' : '⚠ Too close'}`;
      }
    };
    if ($('authorMapCanvas')) {
      $('authorMapCanvas').addEventListener('click', (e) => {
        const rect = e.target.getBoundingClientRect();
        const nx = ((e.clientX - rect.left) / rect.width - 0.5) / 0.44;
        const ny = (0.5 - (e.clientY - rect.top) / rect.height) / 0.42;
        const mx = Math.round(Math.max(-18, Math.min(18, nx * 18)));
        const my = Math.round(Math.max(-14, Math.min(14, ny * 14)));
        if (e.shiftKey) {
          authorMapState.dangerX = mx;
          authorMapState.dangerY = my;
        } else {
          authorMapState.lesionX = mx;
          authorMapState.lesionY = my;
        }
        renderAuthorMap();
      });
      $('examBtn').addEventListener('click', () => setTimeout(renderAuthorMap, 30));
    }

    // Interactive Freehand Multi-Layer Incision & Curved-Needle Suturing Lab
    const drawSutureLab = () => {
      const c = $('sutureLabCanvas');
      if (!c) return;
      const ctx = c.getContext('2d');
      const w = c.width;
      const h = c.height;
      // Dermal tissue bed
      ctx.fillStyle = '#c88d76';
      ctx.fillRect(0, 0, w, h);
      // Subcutaneous shading gradient
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(20,10,8,0.22)');
      g.addColorStop(0.5, 'rgba(255,220,200,0.06)');
      g.addColorStop(1, 'rgba(20,10,8,0.26)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      const midY = h * 0.5;
      if (sutureLabState.mode === 'incision') {
        // Marked anatomical Langer's incision line
        ctx.strokeStyle = '#1b4f72';
        ctx.lineWidth = 2;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.moveTo(70, midY);
        ctx.lineTo(w - 70, midY);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#092338';
        ctx.font = '700 11px ui-monospace, monospace';
        ctx.fillText('MARKED LANGER LINE (Target Depth: 5.5 mm)', 74, midY - 14);

        if (sutureLabState.stroke.length > 1) {
          // Opened dermal-to-fascial wound groove
          ctx.strokeStyle = '#6c101b';
          ctx.lineWidth = 7;
          ctx.lineCap = 'round';
          ctx.beginPath();
          sutureLabState.stroke.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
          ctx.stroke();
          ctx.strokeStyle = '#df3648';
          ctx.lineWidth = 2.4;
          ctx.stroke();
        }
      } else {
        // Open incised wound channel for curved-needle suturing
        ctx.fillStyle = '#5e111b';
        ctx.fillRect(70, midY - 7, w - 140, 14);
        ctx.strokeStyle = '#a83440';
        ctx.lineWidth = 2;
        ctx.strokeRect(70, midY - 7, w - 140, 14);
        ctx.fillStyle = '#102432';
        ctx.font = '700 11px ui-monospace, monospace';
        ctx.fillText('DRAG CURVED NEEDLE ACROSS WOUND EDGES (Superior → Inferior) + TIE SQUARE KNOT', 54, 24);

        for (const b of sutureLabState.bites) {
          ctx.strokeStyle = '#5ef2d6';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(b.entryX, b.entryY);
          ctx.quadraticCurveTo((b.entryX + b.exitX) * 0.5 + 8, midY, b.exitX, b.exitY);
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(b.entryX, b.entryY, 3.2, 0, Math.PI * 2);
          ctx.arc(b.exitX, b.exitY, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
        if (sutureLabState.pendingEntry) {
          ctx.fillStyle = '#ffcf5c';
          ctx.beginPath();
          ctx.arc(sutureLabState.pendingEntry.x, sutureLabState.pendingEntry.y, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    const setLabMode = (mode) => {
      sutureLabState.mode = mode;
      sutureLabState.pendingEntry = null;
      if ($('labModeIncisionBtn')) $('labModeIncisionBtn').classList.toggle('active-pill', mode === 'incision');
      if ($('labModeSutureBtn')) $('labModeSutureBtn').classList.toggle('active-pill', mode === 'suture');
      if ($('labKnotControls')) $('labKnotControls').hidden = mode !== 'suture';
      drawSutureLab();
    };

    if ($('sutureLabBtn')) {
      $('sutureLabBtn').addEventListener('click', () => {
        drawSutureLab();
        $('sutureLabDialog').showModal();
      });
    }
    if ($('closeSutureLabBtn')) $('closeSutureLabBtn').addEventListener('click', () => $('sutureLabDialog').close());
    if ($('labModeIncisionBtn')) $('labModeIncisionBtn').addEventListener('click', () => setLabMode('incision'));
    if ($('labModeSutureBtn')) $('labModeSutureBtn').addEventListener('click', () => setLabMode('suture'));
    if ($('labDepthSlider')) {
      $('labDepthSlider').addEventListener('input', (e) => {
        sutureLabState.depthMm = Number(e.target.value);
        $('labDepthVal').textContent = `${sutureLabState.depthMm.toFixed(1)} mm`;
      });
    }
    if ($('labClearBtn')) {
      $('labClearBtn').addEventListener('click', () => {
        sutureLabState.stroke = [];
        sutureLabState.bites = [];
        sutureLabState.knots = [];
        sutureLabState.pendingEntry = null;
        if ($('labKnotSeq')) $('labKnotSeq').textContent = 'Knots: none';
        drawSutureLab();
      });
    }
    if ($('labThrowLeftBtn')) {
      $('labThrowLeftBtn').addEventListener('click', () => {
        sutureLabState.knots.push('L');
        $('labKnotSeq').textContent = `Knots: ${sutureLabState.knots.join(' → ')}`;
      });
    }
    if ($('labThrowRightBtn')) {
      $('labThrowRightBtn').addEventListener('click', () => {
        sutureLabState.knots.push('R');
        $('labKnotSeq').textContent = `Knots: ${sutureLabState.knots.join(' → ')}`;
      });
    }
    if ($('labGradeBtn')) {
      $('labGradeBtn').addEventListener('click', async () => {
        const c = $('sutureLabCanvas');
        let res;
        if (sutureLabState.mode === 'incision') {
          res = evaluateFreehandIncision(sutureLabState.stroke, { x0: 70, x1: c.width - 70, y: c.height * 0.5, targetDepthMm: 5.5 });
          $('labResultHeading').textContent = `Freehand Scalpel Incision: ${res.score}/100 (${res.grade})`;
          $('labResultBody').textContent = `RMSE ${res.rmseMm} mm · Length Coverage ${res.coveragePct}% · Depth Consistency ${res.depthConsistencyPct}% · Smoothness ${res.smoothPct}% — ${res.feedback.join(' ')}`;
        } else {
          res = evaluateFreehandSuturing(sutureLabState.bites, c.height * 0.5, sutureLabState.knots);
          $('labResultHeading').textContent = `Curved-Needle Suturing & Knot: ${res.score}/100 (${res.grade})`;
          $('labResultBody').textContent = `Bites ${sutureLabState.bites.length} · Edge Asymmetry ${res.symmetryMm} mm · Spacing CV ${res.spacingCvPct}% · Square Knot ${res.squareKnotValid ? 'LOCKED ✓' : 'INCOMPLETE'} — ${res.feedback.join(' ')}`;
        }
        haptics.pulse('suture_knot', 0.85, webxr.activeSession);
        if (apiOnline && res) {
          try {
            const s = activeSurgeon();
            const resp = await fetch('/api/lab-scores', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                surgeonId: s.id,
                surgeonName: s.name,
                mode: sutureLabState.mode,
                score: res.score,
                grade: res.grade,
                metrics: res,
              }),
            });
            if (resp.ok) {
              $('labResultBody').textContent += ' · Saved to SQLite ✓';
            }
          } catch {}
        }
      });
    }
    if ($('sutureLabCanvas')) {
      const labPos = (e) => {
        const rect = e.target.getBoundingClientRect();
        return {
          x: ((e.clientX - rect.left) / rect.width) * e.target.width,
          y: ((e.clientY - rect.top) / rect.height) * e.target.height,
        };
      };
      $('sutureLabCanvas').addEventListener('pointerdown', (e) => {
        const p = labPos(e);
        if (sutureLabState.mode === 'incision') {
          sutureLabState.drawing = true;
          sutureLabState.stroke = [{ ...p, depthMm: sutureLabState.depthMm }];
        } else {
          sutureLabState.pendingEntry = p;
        }
        drawSutureLab();
      });
      $('sutureLabCanvas').addEventListener('pointermove', (e) => {
        if (!sutureLabState.drawing || sutureLabState.mode !== 'incision') return;
        const p = labPos(e);
        sutureLabState.stroke.push({ ...p, depthMm: sutureLabState.depthMm });
        drawSutureLab();
      });
      $('sutureLabCanvas').addEventListener('pointerup', (e) => {
        if (sutureLabState.mode === 'incision') {
          sutureLabState.drawing = false;
        } else if (sutureLabState.pendingEntry) {
          const exit = labPos(e);
          if (Math.hypot(exit.x - sutureLabState.pendingEntry.x, exit.y - sutureLabState.pendingEntry.y) > 8) {
            sutureLabState.bites.push({
              entryX: sutureLabState.pendingEntry.x,
              entryY: sutureLabState.pendingEntry.y,
              exitX: exit.x,
              exitY: exit.y,
            });
          }
          sutureLabState.pendingEntry = null;
          drawSutureLab();
        }
      });
    }

    window.addEventListener('resize', () => scene && scene.resize());
  }

  function importCaseJsonObject(parsed) {
    const rec = parsed?.record && Array.isArray(parsed.record.replayFrames)
      ? parsed.record
      : Array.isArray(parsed?.replayFrames)
        ? parsed
        : null;
    if (!rec) {
      showAlarm({ level: 'warn', text: 'Imported JSON does not contain 5 Hz replayFrames telemetry.' });
      return false;
    }
    if ($('portfolioDialog').open) $('portfolioDialog').close();
    openReplay(rec);
    return true;
  }

  function populateCustomCases(procId) {
    const sel = $('customCase');
    const meta = PROCEDURES[procId] || PROCEDURES.cricothyroidotomy;
    sel.innerHTML = '';
    for (const c of Object.values(meta.cases)) {
      const opt = document.createElement('option');
      opt.value = c.id;
      opt.textContent = `${c.label} (${c.difficulty})`;
      sel.appendChild(opt);
    }
  }

  function launchOsceExam(scenario, keepCircuit = false) {
    if (!keepCircuit) activeCircuit = null;
    const cfg = normalizeScenario(scenario);
    activeExam = cfg;
    examCrisisTriggered = false;
    startNewCase(cfg.caseId, cfg.procedureType);
    if (scene) {
      scene.showGuides = !!cfg.guidesAllowed;
      $('toggleGuides').textContent = `Guides: ${scene.showGuides ? 'ON' : 'OFF'}`;
      $('toggleGuides').classList.toggle('active-pill', scene.showGuides);
    }
    showAlarm({
      level: 'warn',
      text: `OSCE EXAM STARTED: ${cfg.title} (${cfg.timeLimitS}s limit · Pass ≥ ${cfg.passingScore}${cfg.guidesAllowed ? '' : ' · Blind Mode'})`,
    });
    updateHud();
  }

  function launchOsceCircuit(circuit) {
    if (!circuit || !Array.isArray(circuit.stations) || !circuit.stations.length) return;
    activeCircuit = { circuit, index: 0, results: [] };
    launchOsceExam(circuit.stations[0], true);
  }

  function exitOsceExam() {
    activeExam = null;
    activeCircuit = null;
    examCrisisTriggered = false;
    if (scene) {
      scene.showGuides = true;
      $('toggleGuides').textContent = 'Guides: ON';
      $('toggleGuides').classList.add('active-pill');
    }
    updateHud();
  }

  // CLINICAL_REFERENCE is imported from window.OmegaProcedureSpecs (apps/theatre/core/procedure_specs.js).

  function openReferenceModal() {
    const meta = procMeta();
    const ref = CLINICAL_REFERENCE[activeProcedure] || CLINICAL_REFERENCE.cholecystectomy;
    $('refTitle').textContent = `${meta.title} — Clinical Pearls & Shortcuts`;
    $('refLandmarks').innerHTML = ref.landmarks.map((s) => `<li>${s}</li>`).join('');
    $('refHazards').innerHTML = ref.hazards.map((s) => `<li>${s}</li>`).join('');
    $('referenceDialog').showModal();
  }

  function renderExamDialog() {
    $('exitOsceBtn').hidden = !activeExam;

    const circBox = $('osceCircuitList');
    if (circBox) {
      circBox.innerHTML = '';
      for (const circ of DEFAULT_OSCE_CIRCUITS) {
        const card = document.createElement('div');
        card.className = 'domain-card';
        card.innerHTML = `
          <div style="font-weight:700;font-size:12.5px;color:#65f2d6">${circ.title}</div>
          <div style="font-size:11px;color:#93b3c8;margin:4px 0 8px">${circ.description}</div>
          <button class="primary" style="width:100%;padding:5px 8px;font-size:11.5px">Start 3-Station Board Circuit</button>
        `;
        card.querySelector('button').addEventListener('click', () => {
          launchOsceCircuit(circ);
          $('examDialog').close();
        });
        circBox.appendChild(card);
      }
    }

    const customIds = new Set(customScenarios.map((s) => String(s.id)));
    const allScenarios = [...customScenarios, ...DEFAULT_OSCE_PRESETS];
    const box = $('oscePresetList');
    box.innerHTML = '';
    for (const sc of allScenarios) {
      const isCustom = customIds.has(String(sc.id));
      const card = document.createElement('div');
      card.className = 'domain-card';
      card.innerHTML = `
        <div style="font-weight:700;font-size:12.5px;color:#e4f2fb">${sc.title}</div>
        <div style="font-size:11px;color:#93b3c8;margin:4px 0 8px">
          ${PROCEDURES[sc.procedureType]?.title || sc.procedureType} · ${sc.timeLimitS}s · Pass ≥ ${sc.passingScore} · ${sc.guidesAllowed ? 'Guided' : 'Blind Exam'}${sc.crisisAtS > 0 ? ` · Crisis @ ${sc.crisisAtS}s` : ''}
        </div>
        <div style="display:flex;gap:6px">
          <button class="primary launch-btn" style="flex:1;padding:5px 8px;font-size:11.5px">Launch OSCE Station</button>
          ${isCustom ? '<button class="danger del-btn" style="padding:5px 8px;font-size:11.5px" title="Delete custom scenario">Delete</button>' : ''}
        </div>
      `;
      card.querySelector('.launch-btn').addEventListener('click', () => {
        launchOsceExam(sc);
        $('examDialog').close();
      });
      const delBtn = card.querySelector('.del-btn');
      if (delBtn) {
        delBtn.addEventListener('click', async () => {
          await deleteCustomScenario(sc.id);
          renderExamDialog();
        });
      }
      box.appendChild(card);
    }
  }

  function togglePause() {
    sim.paused = !sim.paused;
    $('pauseBtn').textContent = sim.paused ? 'Resume' : 'Pause';
    if (sim.paused) {
      audio.setCautery(false);
      audio.setSuction(false);
    }
  }

  function toggleAudio() {
    audio.setMuted(!audio.muted);
    $('toggleAudio').textContent = `Audio: ${audio.muted ? 'OFF' : 'ON'}`;
    $('toggleAudio').classList.toggle('active-pill', !audio.muted);
  }

  let lastFrameMs = performance.now();
  let accumulator = 0;
  let hudTick = 0;
  let lastCalloutKey = '';

  function renderAnatomyCallouts(force = false) {
    const overlay = $('anatomyOverlay');
    if (!overlay || !scene) return;
    const callouts = scene.getAnatomyCallouts(sim);
    const key = callouts
      .map((c) => `${c.text}:${c.kind}:${c.xPct.toFixed(1)},${c.yPct.toFixed(1)}`)
      .join('|');
    if (!force && key === lastCalloutKey) return;
    lastCalloutKey = key;
    if (!callouts.length) {
      overlay.innerHTML = '';
      return;
    }
    overlay.innerHTML = callouts
      .map(
        (c) =>
          `<span class="anat-pin ${c.kind}" style="left:${c.xPct.toFixed(1)}%;top:${c.yPct.toFixed(1)}%">${c.text}</span>`
      )
      .join('');
  }

  let gpPrevR2 = false;
  let gpPrevL2 = false;

  function pollGamepad(dt) {
    if (!navigator.getGamepads) return;
    const pads = navigator.getGamepads();
    const gp = pads && Array.from(pads).find((p) => p && p.connected);
    if ($('gamepadBadge')) $('gamepadBadge').hidden = !gp;
    if (!gp || sim.paused || sim.completed || sim.phase === 'briefing') return;

    const dz = (v) => (Math.abs(v) > 0.14 ? v : 0);
    const lx = dz(gp.axes[0] || 0);
    const ly = dz(gp.axes[1] || 0);
    const rx = dz(gp.axes[2] || 0);
    const ry = dz(gp.axes[3] || 0);
    const spd = 22 * dt;
    if (lx || ly) sim.moveLeft(sim.leftTip[0] + lx * spd, sim.leftTip[1] - ly * spd);
    if (rx || ry) {
      const [nx, ny] = applyFulcrumMapping(sim.rightTip[0] + rx * spd, sim.rightTip[1] - ry * spd, scene?.fulcrumEnabled);
      sim.moveRight(nx, ny);
    }
    const l2 = Boolean(gp.buttons[6]?.pressed);
    const r2 = Boolean(gp.buttons[7]?.pressed);
    if (l2 && !gpPrevL2) sim.toggleLeftGrasp();
    if (r2 && !gpPrevR2 && (sim.rightTool === 'clipper' || sim.rightTool === 'shears')) {
      sim.performDiscreteAction();
    } else {
      sim.rightActive = r2;
    }
    if (gp.buttons[4]?.pressed) sim.setJawAngle(sim.jawAngle - 2);
    if (gp.buttons[5]?.pressed) sim.setJawAngle(sim.jawAngle + 2);
    gpPrevL2 = l2;
    gpPrevR2 = r2;
  }

  async function pollTeamEvents() {
    if (!apiOnline) return;
    try {
      const resp = await fetch(`/api/team/events?since=${teamLastSeq}`);
      if (!resp.ok) return;
      const data = await resp.json();
      if (Number.isFinite(data.latestSeq)) teamLastSeq = Math.max(teamLastSeq, data.latestSeq);
      for (const evt of data.events || []) {
        if (evt.role === teamRole) continue;
        if (evt.action === 'drug' && evt.payload?.drugId) {
          administerAnesthesiaDrug(evt.payload.drugId, true);
        } else if (evt.action === 'ventilator' && evt.payload) {
          pkEngine.setVentilator(evt.payload);
          updateVentVitalsLine();
          showAlarm({ level: 'ok', text: `Team Sync (${evt.role}): Ventilator FiO₂ ${pkEngine.fio2Pct}% · PEEP ${pkEngine.peepCmH2O}` });
        }
      }
    } catch {}
  }

  function animate(nowMs) {
    const dt = Math.min(0.05, (nowMs - lastFrameMs) / 1000);
    lastFrameMs = nowMs;

    if (!sim.paused && !sim.completed && sim.phase !== 'briefing') {
      const speed = 18 * dt;
      let dx = 0;
      let dy = 0;
      if (keysDown.has('KeyA')) dx -= speed;
      if (keysDown.has('KeyD')) dx += speed;
      if (keysDown.has('KeyW')) dy += speed;
      if (keysDown.has('KeyS')) dy -= speed;
      if (dx || dy) sim.moveLeft(sim.leftTip[0] + dx, sim.leftTip[1] + dy);

      pollGamepad(dt);
      if (webxr.activeSession) {
        webxr.pollXRControllers(scene?.renderer, sim, haptics);
      }

      accumulator += dt;
      while (accumulator >= 0.02) {
        sim.step();
        accumulator -= 0.02;
      }
      pkEngine.step(dt, sim);

      if (activeExam && activeExam.crisisAtS > 0 && !examCrisisTriggered && sim.elapsedSeconds >= activeExam.crisisAtS) {
        examCrisisTriggered = true;
        sim.triggerArterialBleed(`OSCE Scheduled Crisis @ ${activeExam.crisisAtS}s`);
      }

      audio.tickMonitor(sim.vitals.hr, sim.vitals.spo2, nowMs);
      const cauteryOn = !['vascular', 'thoracostomy', 'cricothyroidotomy', 'craniotomy', 'cesarean', 'orthopedics', 'cabg'].includes(activeProcedure) && sim.rightActive && sim.rightTool === 'hook';
      audio.setCautery(cauteryOn);
      audio.setSuction(sim.rightActive && sim.rightTool === 'suction');
      if (cauteryOn && hudTick % 6 === 0) {
        haptics.pulse('cautery_buzz', 0.85, webxr.activeSession);
      }
    }

    if (replayState.playing && replayState.record && $('replayDialog').open) {
      replayState.timeS += dt * replayState.speed;
      if (replayState.timeS >= replayState.maxS) {
        replayState.timeS = replayState.maxS;
        replayState.playing = false;
        $('replayPlayBtn').textContent = 'Play';
      }
      renderReplayDisplay();
    }

    drawEcgStrip(dt);
    if (scene) {
      scene.render(sim, dt);
      if (hudTick % 4 === 0) renderAnatomyCallouts();
      if (hudTick % 18 === 0 && scene.perfMonitor && $('perfChip')) {
        $('perfChip').textContent = scene.perfMonitor.formatChip();
      }
    }

    hudTick++;
    if (hudTick % 6 === 0) {
      updateVentVitalsLine();
      updateHud();
    }

    requestAnimationFrame(animate);
  }

  function _escHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  function _loadImageFile(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => resolve({ img, url });
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error(`Unable to decode image ${file.name}`));
      };
      img.src = url;
    });
  }

  async function importMedicalFiles(fileList, forcedKind = null) {
    const files = Array.from(fileList || []);
    if (!files.length) return { ok: false, imported: [] };

    const dicomBuffers = [];
    const dicomNames = [];
    const summary = [];
    const errors = [];

    for (const file of files) {
      try {
        const lower = (file.name || '').toLowerCase();
        const kind = forcedKind === 'volume'
          ? (lower.endsWith('.nii') || lower.endsWith('.nii.gz') ? 'nifti' : 'dicom')
          : forcedKind || detectMedicalFileKind(file.name);

        if (kind === 'dicom') {
          dicomBuffers.push(await file.arrayBuffer());
          dicomNames.push(file.name);
        } else if (kind === 'nifti') {
          const rawBuf = await file.arrayBuffer();
          const buf = await decompressIfGzip(rawBuf);
          const vol = parseNiftiVolume(buf, file.name);
          if (!vol.ok) {
            errors.push(`${file.name}: ${vol.error}`);
          } else {
            if (importedMedical.imageRecord?.objectUrl) URL.revokeObjectURL(importedMedical.imageRecord.objectUrl);
            importedMedical.imageRecord = null;
            importedMedical.volume = vol;
            activeVolume = vol;
            importedDicom = null;
            volumetricMode = true;
            if ($('volumetricMprBtn')) $('volumetricMprBtn').classList.add('active-pill');
            if ($('clearDicomBtn')) $('clearDicomBtn').hidden = false;
            sim.markCTReviewed();
            summary.push(`NIfTI-1 ${vol.modality} (${vol.cols}×${vol.rows}×${vol.depth})`);
          }
        } else if (kind === 'image') {
          const { img, url } = await _loadImageFile(file);
          if (importedMedical.imageRecord?.objectUrl) URL.revokeObjectURL(importedMedical.imageRecord.objectUrl);
          const mod = /mri|mr\b/i.test(file.name) ? 'MRI' : /\bct\b/i.test(file.name) ? 'CT' : /\bus\b|ultrasound|echo/i.test(file.name) ? 'ULTRASOUND' : 'X-RAY';
          importedMedical.imageRecord = {
            ok: true,
            modality: mod,
            filename: file.name,
            width: img.naturalWidth || img.width,
            height: img.naturalHeight || img.height,
            image: img,
            objectUrl: url,
          };
          importedMedical.volume = null;
          if ($('clearDicomBtn')) $('clearDicomBtn').hidden = false;
          sim.markCTReviewed();
          summary.push(`${mod} Image (${importedMedical.imageRecord.width}×${importedMedical.imageRecord.height})`);
        } else if (kind === 'pdf') {
          const buf = await file.arrayBuffer();
          const parsed = await parseClinicalReportAsync(buf, file.name);
          if (importedMedical.pdfUrl) URL.revokeObjectURL(importedMedical.pdfUrl);
          importedMedical.pdfUrl = URL.createObjectURL(new Blob([buf], { type: 'application/pdf' }));
          importedMedical.report = parsed;
          summary.push(`PDF Report (${file.name}${parsed.labs.length ? ` · ${parsed.labs.length} labs` : ''})`);
        } else if (kind === 'ecg') {
          const txt = await file.text();
          const ecg = parseEcgData(txt, file.name);
          if (!ecg.ok) errors.push(`${file.name}: ${ecg.error}`);
          else {
            importedMedical.ecg = ecg;
            importedMedical.ecgScrollIdx = 0;
            summary.push(`ECG ${ecg.hrBpm} BPM (${ecg.leadNames.length} lead${ecg.leadNames.length > 1 ? 's' : ''})`);
          }
        } else if (kind === 'ecg_or_report') {
          const txt = await file.text();
          const looksLikeEcg =
            /ecg|ekg|lead|mdc_ecg|sample\s*rate/i.test(`${file.name} ${txt.slice(0, 400)}`) &&
            !/"resourceType"|^MSH\||^OBX\|/m.test(txt.slice(0, 400));
          if (looksLikeEcg) {
            const ecg = parseEcgData(txt, file.name);
            if (ecg.ok) {
              importedMedical.ecg = ecg;
              importedMedical.ecgScrollIdx = 0;
              summary.push(`ECG ${ecg.hrBpm} BPM (${ecg.leadNames.length} lead${ecg.leadNames.length > 1 ? 's' : ''})`);
              continue;
            }
          }
          const rep = parseClinicalReport(txt, file.name);
          if (rep.ok) {
            importedMedical.report = rep;
            summary.push(`${rep.reportFormat} (${rep.labs.length} labs)`);
          } else {
            errors.push(`${file.name}: ${rep.error}`);
          }
        } else {
          const txt = await file.text();
          const rep = parseClinicalReport(txt, file.name);
          if (rep.ok) {
            importedMedical.report = rep;
            summary.push(`${rep.reportFormat} (${rep.labs.length} labs)`);
          }
        }
      } catch (err) {
        errors.push(`${file.name}: ${err.message}`);
      }
    }

    if (dicomBuffers.length) {
      const volRes = await buildVolumeFromDicomFilesAsync(dicomBuffers);
      if (volRes.ok) {
        if (importedMedical.imageRecord?.objectUrl) URL.revokeObjectURL(importedMedical.imageRecord.objectUrl);
        importedMedical.imageRecord = null;
        importedMedical.volume = volRes;
        activeVolume = volRes;
        importedDicom = null;
        volumetricMode = true;
        if ($('volumetricMprBtn')) $('volumetricMprBtn').classList.add('active-pill');
        if ($('clearDicomBtn')) $('clearDicomBtn').hidden = false;
        sim.markCTReviewed();
        const codecTag = volRes.rleCompressed ? ' · RLE' : volRes.jpegCompressed ? ' · JPEG' : '';
        summary.push(
          `DICOM ${volRes.modality} (${volRes.cols}×${volRes.rows}×${volRes.depth}${codecTag})`
        );
      } else {
        const parsed = parseDicomSlice(dicomBuffers[0]);
        if (parsed.ok) {
          importedDicom = parsed;
          if ($('clearDicomBtn')) $('clearDicomBtn').hidden = false;
          sim.markCTReviewed();
          summary.push(`DICOM ${parsed.modality} (${parsed.cols}×${parsed.rows})`);
        } else {
          errors.push(`${dicomNames[0]}: ${volRes.error || parsed.error}`);
        }
      }
    }

    renderCT();
    renderMedicalDataHub();

    const msg = summary.length
      ? `Imported locally: ${summary.join(' · ')}${errors.length ? ` (Warnings: ${errors.join('; ')})` : ''}`
      : `Import issue: ${errors.join('; ') || 'No supported medical data detected.'}`;
    if ($('medImportStatus')) $('medImportStatus').textContent = msg;
    showAlarm({ level: summary.length ? 'ok' : 'warn', text: msg });
    return { ok: summary.length > 0, imported: summary, errors };
  }

  function renderMedicalDataHub() {
    // 1. Imaging preview (CT / MRI / X-Ray)
    const imgCanvas = $('medImgPreview');
    if (imgCanvas) {
      const ctx = imgCanvas.getContext('2d');
      ctx.fillStyle = '#050b10';
      ctx.fillRect(0, 0, imgCanvas.width, imgCanvas.height);
      if (importedMedical.imageRecord) {
        renderRadiographImage(imgCanvas, importedMedical.imageRecord, {
          brightness: importedMedical.imgBright,
          contrast: importedMedical.imgContrast,
          invert: importedMedical.invertGrayscale,
          showLabels: true,
        });
        if ($('medImgMeta')) {
          $('medImgMeta').textContent = `${importedMedical.imageRecord.modality} · ${importedMedical.imageRecord.filename} (${importedMedical.imageRecord.width}×${importedMedical.imageRecord.height})`;
        }
      } else if (importedMedical.volume?.ok) {
        const v = importedMedical.volume;
        renderVolumeMpr(imgCanvas, v, {
          plane: activeMprPlane,
          sliceFrac: Number($('ctSlice')?.value || 11) / 23,
          windowPreset: $('ctWindow')?.value || 'soft',
          showLabels: true,
          invert: importedMedical.invertGrayscale,
        });
        if ($('medImgMeta')) {
          const extra = [
            v.patientName && v.patientName !== 'ANONYMIZED' ? v.patientName : '',
            v.magneticFieldT ? `${v.magneticFieldT}T` : '',
            v.kvp ? `${v.kvp} kVp` : '',
            v.studyDescription || '',
          ].filter(Boolean).join(' · ');
          $('medImgMeta').textContent = `${v.modality} (${v.cols}×${v.rows}×${v.depth})${extra ? ' — ' + extra : ''}`;
        }
      } else if ($('medImgMeta')) {
        $('medImgMeta').textContent = 'No real imaging study loaded yet (supports DICOM Part 10 CT/MR/DX/CR/US, NIfTI-1 .nii/.nii.gz 3D MRI/CT, and PNG/JPG X-Rays).';
      }
    }

    // 2. Real ECG preview
    const ecgCanvas = $('medEcgCanvas');
    const leadSel = $('medEcgLeadSelect');
    if (importedMedical.ecg?.ok) {
      const ecg = importedMedical.ecg;
      if (leadSel && leadSel.dataset.src !== ecg.filename) {
        leadSel.innerHTML = ecg.leadNames.map((n) => `<option value="${_escHtml(n)}">${_escHtml(n)}</option>`).join('');
        leadSel.value = ecg.primaryLead;
        leadSel.dataset.src = ecg.filename;
      }
      if ($('medEcgMeta')) {
        $('medEcgMeta').textContent = `${ecg.filename} (${ecg.format}) · HR ${ecg.hrBpm} BPM · RR ${ecg.meanRrMs} ms · RMSSD ${ecg.rmssdMs} ms · ${ecg.rhythm}`;
      }
      if (ecgCanvas) {
        renderEcgPaperCanvas(ecgCanvas, ecg, { lead: leadSel?.value || ecg.primaryLead });
      }
    } else {
      if (leadSel) { leadSel.innerHTML = ''; delete leadSel.dataset.src; }
      if ($('medEcgMeta')) {
        $('medEcgMeta').textContent = 'No real ECG waveform loaded yet (supports multi-lead/Apple Watch/Kardia CSV, JSON, and HL7 aECG XML with live R-peak HR/HRV detection).';
      }
      if (ecgCanvas) {
        const ctx = ecgCanvas.getContext('2d');
        ctx.fillStyle = '#fff5f6';
        ctx.fillRect(0, 0, ecgCanvas.width, ecgCanvas.height);
        ctx.fillStyle = '#8b4d58';
        ctx.font = '600 11.5px system-ui, sans-serif';
        ctx.fillText('Import an ECG CSV / JSON / HL7 aECG XML file to display calibrated 25 mm/s rhythm strip', 14, 78);
      }
    }

    // 3. Clinical / Lab / PDF Report preview
    const rep = importedMedical.report;
    if (rep?.ok) {
      if ($('medReportMeta')) {
        const ptTag = [rep.patient.name, rep.patient.id, rep.patient.ageSex].filter(Boolean).join(' · ');
        $('medReportMeta').textContent = `${rep.reportFormat} (${rep.filename})${ptTag ? ' — ' + ptTag : ''} · ${rep.labs.length} lab values (${rep.abnormalCount} abnormal, ${rep.criticalCount} critical)`;
      }
      if ($('medReportImpression')) {
        $('medReportImpression').hidden = false;
        $('medReportImpression').innerHTML = `<b>Clinical Impression / Summary:</b> ${_escHtml(rep.impression)}`;
      }
      if ($('medLabTableWrap') && $('medLabTableBody')) {
        $('medLabTableWrap').hidden = !rep.labs.length;
        $('medLabTableBody').innerHTML = rep.labs
          .map(
            (l) =>
              `<tr><td><b>${_escHtml(l.name)}</b></td><td>${_escHtml(l.value)}</td><td>${_escHtml(l.unit)}</td><td>${_escHtml(l.refRange || '—')}</td><td><span class="med-flag ${_escHtml(l.flag)}">${_escHtml(l.flag)}</span></td></tr>`
          )
          .join('');
      }
      if ($('medPdfViewer')) {
        if (importedMedical.pdfUrl) {
          $('medPdfViewer').hidden = false;
          if ($('medPdfViewer').src !== importedMedical.pdfUrl) $('medPdfViewer').src = importedMedical.pdfUrl;
        } else {
          $('medPdfViewer').hidden = true;
          $('medPdfViewer').removeAttribute('src');
        }
      }
    } else {
      if ($('medReportMeta')) {
        $('medReportMeta').textContent = 'No clinical or lab report loaded yet (supports HL7 FHIR R4 JSON, HL7 v2 .hl7, Lab CSV, Radiology/Discharge TXT, and native inline PDF viewing).';
      }
      if ($('medReportImpression')) $('medReportImpression').hidden = true;
      if ($('medLabTableWrap')) $('medLabTableWrap').hidden = true;
      if ($('medPdfViewer')) { $('medPdfViewer').hidden = true; $('medPdfViewer').removeAttribute('src'); }
    }

    // 4. Local SQLite saved attachments list
    if ($('medSavedList')) {
      if (!importedMedical.savedRecords.length) {
        $('medSavedList').textContent = 'No saved local attachments yet. Click "Apply to OR Chart & Monitor" to attach summary metadata locally.';
      } else {
        $('medSavedList').innerHTML = importedMedical.savedRecords
          .slice(0, 8)
          .map(
            (r) =>
              `<div style="display:flex;justify-content:space-between;align-items:center;padding:4px 0;border-bottom:1px solid #1d364a"><span><b>${_escHtml(r.modality)}</b> · ${_escHtml(r.title)} <span style="color:#7899b0">(${_escHtml(String(r.createdAt || '').slice(0, 16).replace('T', ' '))})</span></span><span class="badge">${_escHtml(r.patientLabel || 'Local')}</span></div>`
          )
          .join('');
      }
    }
  }

  async function loadSavedMedicalRecords() {
    if (!apiOnline) return;
    try {
      const resp = await fetch('/api/medical-records');
      if (resp.ok) {
        importedMedical.savedRecords = await resp.json();
        renderMedicalDataHub();
      }
    } catch {}
  }

  async function applyImportedMedicalData() {
    const hasAnything = Boolean(importedMedical.volume || importedMedical.imageRecord || importedMedical.ecg || importedMedical.report);
    if (!hasAnything) {
      showAlarm({ level: 'warn', text: 'Import at least one CT/MRI, X-Ray, ECG, or Lab/PDF report first.' });
      return false;
    }
    importedMedical.applied = true;
    if ($('importedDataBadge')) $('importedDataBadge').hidden = false;

    const rep = importedMedical.report;
    const vol = importedMedical.volume;
    const img = importedMedical.imageRecord;
    const ecg = importedMedical.ecg;

    // 1. Update OR Patient Chart briefing with real patient demographics, labs & impression
    const p = sim.config.patient;
    const ptId = rep?.patient?.id || vol?.patientId || p.id;
    const ptName = rep?.patient?.name || (vol?.patientName && vol.patientName !== 'ANONYMIZED' ? vol.patientName : '');
    const ptAgeSex = rep?.patient?.ageSex || [vol?.patientAge, vol?.patientSex].filter(Boolean).join('') || p.ageSex;
    const wbcVal = rep?.labMap?.wbc || p.labs.wbc;
    const hbVal = rep?.labMap?.hb || p.labs.hb;
    const biliVal = rep?.labMap?.tBili || rep?.labMap?.creatinine || p.labs.tBili;
    const alpVal = rep?.labMap?.alp || rep?.labMap?.inr || p.labs.alp;
    const allergies = rep?.patient?.allergies || p.allergies;

    if ($('patientSummary')) {
      $('patientSummary').innerHTML = `
        <span>Patient (Imported)</span><b>${_escHtml(ptName ? `${ptName} (${ptId})` : ptId)} · ${_escHtml(ptAgeSex)}</b>
        <span>ASA / Status</span><b>LOCAL IMPORTED RECORD</b>
        <span>WBC / Hb</span><b>${_escHtml(wbcVal)} · ${_escHtml(hbVal)}</b>
        <span>Labs / Panel</span><b>${_escHtml(biliVal)} · ${_escHtml(alpVal)}</b>
        <span>Allergies</span><b>${_escHtml(allergies)}</b>
      `;
    }
    if ($('patientClinical') && rep?.impression) {
      $('patientClinical').textContent = `Imported Report (${rep.reportFormat}): ${rep.impression}`;
    }
    if ($('patientUS')) {
      const imgSummary = [
        vol ? `${vol.modality} ${vol.cols}×${vol.rows}×${vol.depth} (${vol.studyDescription})` : '',
        img ? `${img.modality} ${img.filename} (${img.width}×${img.height})` : '',
        ecg ? `ECG ${ecg.hrBpm} BPM (${ecg.rhythm})` : '',
      ].filter(Boolean).join(' · ');
      if (imgSummary) $('patientUS').textContent = `Imported Diagnostics: ${imgSummary}`;
    }
    if ($('ctHeading') && (vol || img)) {
      $('ctHeading').textContent = vol
        ? `Imported ${vol.modality} Volume · ${vol.studyDescription}`
        : `Imported ${img.modality} · ${img.filename}`;
    }

    // 2. Sync real ECG HR and report vitals onto live OR Anesthesia Monitor
    if (ecg?.ok) {
      sim.vitals.hr = ecg.hrBpm;
      importedMedical.ecgScrollIdx = 0;
    } else if (rep?.vitals?.hr) {
      sim.vitals.hr = rep.vitals.hr;
    }
    if (rep?.vitals?.sys) sim.vitals.sys = rep.vitals.sys;
    if (rep?.vitals?.dia) sim.vitals.dia = rep.vitals.dia;
    if (rep?.vitals?.spo2) sim.vitals.spo2 = rep.vitals.spo2;

    renderCT();
    updateHud();

    // 3. Persist local summary record metadata in SQLite
    if (apiOnline) {
      try {
        const modTags = [vol?.modality, img?.modality, ecg ? 'ECG' : '', rep ? rep.reportFormat : ''].filter(Boolean).join('+');
        const resp = await fetch('/api/medical-records', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            modality: modTags || 'MULTI-MODAL',
            title: vol?.studyDescription || img?.filename || ecg?.filename || rep?.filename || 'Imported Patient Record',
            patientLabel: ptName || ptId || 'Local Patient',
            summary: {
              imaging: vol ? { modality: vol.modality, dims: [vol.cols, vol.rows, vol.depth] } : img ? { modality: img.modality, filename: img.filename } : null,
              ecg: ecg ? { hrBpm: ecg.hrBpm, rhythm: ecg.rhythm, leads: ecg.leadNames } : null,
              labCount: rep?.labs?.length || 0,
              abnormalCount: rep?.abnormalCount || 0,
              impression: rep?.impression || '',
            },
          }),
        });
        if (resp.ok) await loadSavedMedicalRecords();
      } catch {}
    }

    showAlarm({ level: 'ok', text: 'Applied Real Patient Medical Data to Active OR Chart, Imaging Panel & Anesthesia Monitor (Local Only).' });
    return true;
  }

  function clearImportedMedicalData() {
    if (importedMedical.imageRecord?.objectUrl) URL.revokeObjectURL(importedMedical.imageRecord.objectUrl);
    if (importedMedical.pdfUrl) URL.revokeObjectURL(importedMedical.pdfUrl);
    importedMedical.volume = null;
    importedMedical.imageRecord = null;
    importedMedical.ecg = null;
    importedMedical.report = null;
    importedMedical.pdfUrl = null;
    importedMedical.applied = false;
    importedMedical.invertGrayscale = false;
    importedMedical.imgBright = 1.0;
    importedMedical.imgContrast = 1.0;
    importedDicom = null;
    if (isImportedVolume(activeVolume)) activeVolume = null;
    if ($('importedDataBadge')) $('importedDataBadge').hidden = true;
    if ($('clearDicomBtn')) $('clearDicomBtn').hidden = true;
    if ($('invertImgBtn')) $('invertImgBtn').classList.remove('active-pill');
    if ($('medImgInvert')) $('medImgInvert').checked = false;
    if ($('medImgBright')) $('medImgBright').value = 1.0;
    if ($('medImgContrast')) $('medImgContrast').value = 1.0;
    renderBriefing();
    renderCT();
    renderMedicalDataHub();
    showAlarm({ level: 'ok', text: 'Cleared imported patient records — restored synthetic surgical training case.' });
  }

  window.__omegaTheatre = {
    getSim: () => sim,
    getScene: () => scene,
    getPkEngine: () => pkEngine,
    getHaptics: () => haptics,
    getWebXR: () => webxr,
    getVoiceAssistant: () => voiceAssistant,
    getPerfSnapshot: () => (scene ? scene.getPerfSnapshot() : null),
    getImportedMedical: () => importedMedical,
    importMedicalFiles,
    applyImportedMedicalData,
    clearImportedMedicalData,
    startNewCase,
    setCameraMode: (m) => setCameraPreset(0, 1.0, m),
    setBodyMode,
    setInstrumentDepth,
    setFulcrumMode,
    setDeformableMode,
    setVolumeMeshMode,
    rebuildVolumeMesh,
    executeVoiceCommand,
    addDeformableSuture,
    setMprPlane,
    setVolumetricMpr,
    updateHuProbeReadout,
    triggerComplicationCascade,
    openDebrief,
    openReplay,
    openReferenceModal,
    launchOsceExam,
    launchOsceCircuit,
    importCaseJsonObject,
    exitOsceExam,
    administerAnesthesiaDrug,
    printCurriculumTranscript,
    updateHud,
  };

  bindInputs();
  scene = new LaparoscopicScene($('scopeCanvas'));
  startNewCase('standard_cholelithiasis', 'cholecystectomy');
  initBackend();
  webxr.probeSupport().then((supported) => {
    if ($('webxrBtn')) {
      $('webxrBtn').textContent = supported ? 'WebXR VR: Ready' : 'WebXR VR';
    }
  });
  setInterval(pollTeamEvents, 3000);
  requestAnimationFrame(animate);
})();
