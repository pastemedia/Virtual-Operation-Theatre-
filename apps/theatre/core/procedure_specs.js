// Omega Virtual OT 9.0 — Extracted 12-Specialty Clinical Reference & Hazard Specifications
// Keeps clinical pearls, critical safety view checklists, and hazard protocols cleanly separated from UI controller logic.
(function (root) {
  'use strict';

  const CLINICAL_REFERENCE = {
    cholecystectomy: {
      landmarks: [
        'Strasberg Critical View of Safety (CVS): (1) Hepatocystic triangle cleared of fat/fibrous tissue, (2) Lower 1/3 of gallbladder separated from cystic plate, (3) Exactly 2 structures entering gallbladder.',
        'Retract Hartmann pouch inferolaterally to open the angle between cystic duct and common bile duct (CBD).',
        'Apply 2 proximal + 1 distal titanium clips perpendicular to both cystic artery and cystic duct before dividing.',
      ],
      hazards: [
        'Common Bile Duct (CBD) injury or thermal lateral spread — keep L-Hook cautery well clear of CBD halo.',
        'Cystic artery hemorrhage — tamponade immediately with Hemostatic Gauze [6] or clip the proximal stump.',
      ],
    },
    appendectomy: {
      landmarks: [
        'Trace taenia coli to cecal-appendiceal junction to confirm healthy base before ligating.',
        'Secure appendiceal artery in the mesoappendix first, divide cleanly, then seat 2+1 base ligatures.',
        'Retrieve specimen in Endobag and aspirate purulent RLQ fluid prior to completion.',
      ],
      hazards: [
        'Right ureter & iliac vessels run retroperitoneally beneath the cecal base — avoid deep thermal spread.',
        'Dividing an unligated appendix causes fecal/appendicolith contamination spill.',
      ],
    },
    vascular: {
      landmarks: [
        'Gain rapid proximal & distal vascular clamp control first to arrest active arterial hemorrhage.',
        'Evacuate hematoma, debride ragged intimal edges (3/3), and complete 6 continuous 5-0 Prolene bites.',
        'ALWAYS release DISTAL clamp first (back-bleeding de-air), then PROXIMAL clamp, then confirm triphasic Doppler.',
      ],
      hazards: [
        'Companion vein & femoral/vagus nerve run immediately adjacent to arterial trunk.',
        'Releasing proximal clamp before distal clamp risks distal air/thrombus embolization; prolonged clamp time risks ischemia.',
      ],
    },
    hernia: {
      landmarks: [
        'Critical View of Myopectineal Orifice (CV-MPO): dissect Retzius & Bogros spaces, expose Cooper ligament, reduce sac & parietalize cord.',
        'Deploy wide 15×10 cm macroporous mesh covering indirect, direct & femoral spaces; fixate ONLY superiorly & on Cooper ligament.',
        'Close the peritoneal flap completely with 3 closure sutures so bowel never contacts bare mesh.',
      ],
      hazards: [
        'Triangle of Doom (external iliac artery & vein) — NEVER tack or cauterize medial-inferior below iliopubic tract.',
        'Triangle of Pain (lateral femoral cutaneous & genitofemoral nerves) — NEVER tack lateral-inferior.',
      ],
    },
    thoracostomy: {
      landmarks: [
        'Safe Triangle: 5th intercostal space, anterior-to-mid-axillary line, strictly over the SUPERIOR border of the 5th rib.',
        'Blunt Kelly dissection until parietal pleura pops, followed by 360° finger thoracostomy sweep to clear adhesions.',
        'Advance 32 Fr chest tube apically-posteriorly, re-expand lung on -20 cmH₂O suction, anchor with 0-silk & verify water-seal tidaling.',
      ],
      hazards: [
        'Intercostal neurovascular bundle (VAN) travels along the INFERIOR margin of the 4th rib — stay low over the 5th rib.',
        'Inferior diaphragm / liver / lung parenchyma injury if dissecting too low or advancing forcefully without finger sweep.',
      ],
    },
    gastrectomy: {
      landmarks: [
        'Mobilize greater curvature & short gastric vessels with Harmonic Scalpel from 5 cm proximal to pylorus up to left diaphragmatic crus.',
        'Insert 36 Fr calibration bougie snugly along lesser curvature before firing 5 sequential 60 mm EndoGIA loads.',
        'Perform methylene-blue leak test at incisura angularis & Angle of His, then extract gastric remnant.',
      ],
      hazards: [
        'Splenic hilum & short gastric avulsion — stay medial to the crimson splenic danger margin.',
        'Narrowing/stricture at incisura angularis — always keep stapler strictly lateral to the 36 Fr bougie.',
      ],
    },
    cricothyroidotomy: {
      landmarks: [
        'Laryngeal Handshake: stabilize thyroid cartilage with non-dominant hand; vertical midline skin incision over cricothyroid membrane.',
        'Horizontal stab across the LOWER half of cricothyroid membrane, dilate with Trousseau, pass gum-elastic bougie feeling tracheal ring clicks.',
        'Railroad 6.0 mm cuffed ETT over bougie, inflate cuff, confirm square-wave EtCO₂ capnography & secure flange with 2-0 silk.',
      ],
      hazards: [
        'Bilateral carotid sheaths & internal jugular veins lie laterally — stay strictly in midline.',
        'Posterior tracheal wall / esophageal perforation — avoid deep vertical plunge below cricoid.',
      ],
    },
    colectomy: {
      landmarks: [
        'Medial-to-lateral CME: bowstring ileocolic pedicle, incise sub-ileocolic groove & sweep Toldt fascia anterior to 2nd-portion duodenum & right ureter.',
        'High ligation of ileocolic pedicle 1 cm off SMV with 3 Hem-o-lok clips, then divide & mobilize lateral White Line / hepatic flexure.',
        'Fire 3× 60 mm EndoGIA loads for resection & side-to-side ileocolic anastomosis, then confirm brisk green Near-Infrared ICG perfusion.',
      ],
      hazards: [
        'SMV / SMA central vascular root — massive venous hemorrhage if clipped or dissected too proximally.',
        'Retroperitoneal 2nd-portion duodenum & right ureter — confirm Retroperitoneal Safety View before pedicle division.',
      ],
    },
    craniotomy: {
      landmarks: [
        'Pterion surface landmark: 2 cm superior and 2 cm anterior to the tragus, directly overlying the temporal fracture & MMA.',
        'Controlled perforator burr hole & craniotomy widening (3/3) yields immediate partial ICP relief, followed by Frazier suction clot evacuation (3/3).',
        'Coagulate all 3 lacerated Middle Meningeal Artery branches with Bipolar [4], confirm Cranial Hemostasis Safety View, place 3× 4-0 Nurolon dural tack-up sutures & verify ICP <15 / CPP >60 mmHg.',
      ],
      hazards: [
        'Superior Sagittal Sinus & venous lakes (superior-medial blue channel) — laceration causes catastrophic venous hemorrhage (tamponade with Bone Wax/Gelfoam [6]).',
        'Perforator drill plunge into temporal dura/cortex — maintain clutch-stop depth control inside pterional window.',
      ],
    },
    cesarean: {
      landmarks: [
        'Pfannenstiel entry & Doyen retractor sweep (Left Forceps / Auto-Retract) reflects the bladder inferiorly before mobilizing the vesicouterine peritoneum (3/3).',
        'Perform a controlled Kerr low-transverse hysterotomy (3/3) in the avascular lower uterine segment, confirm Safe Hysterotomy View, deliver neonate (target Decision-to-Delivery < 120s), and sweep placenta (3/3).',
        'Close hysterotomy with 4 running 0-Vicryl bites [4], tamponade uterine atony/PPH with bimanual Lap Sponge [6] if triggered, and confirm Firm Fundus (Oxytocin 20 IU + TXA 1 g).',
      ],
      hazards: [
        'Bladder dome (inferior midline at y ≤ -6.0 mm) — always retract with Doyen blade and sweep bladder flap before scalpel incision.',
        'Bilateral uterine arteries & lateral venous plexuses (x ≤ -9.0 or x ≥ +9.0 mm) — avoid lateral extension of the low-transverse hysterotomy.',
      ],
    },
    orthopedics: {
      landmarks: [
        'Lock fracture-table axial traction & reduce all 3 alignment axes (length, varus/valgus, rotation) using Reduction Clamp [1] while monitoring Live C-Arm X-Ray.',
        'Open trochanteric portal & pass central ball-tip guidewire [2] across reduced fracture (3/3), confirm Reduction & Guidewire View on C-Arm, then sequentially ream IM canal (9→12 mm) [3].',
        'Seat locked Titanium IM Nail & place 2 proximal + 2 distal interlocking bolts [4], then acquire Final AP/Lateral C-Arm verification (keeping ALARA dose < 18 mGy).',
      ],
      hazards: [
        'Medial femoral artery / neurovascular bundle (inferior thigh margin) — errant medial drill/wire plunge causes severe hemorrhage (pack with [6] & give IV TXA 1 g).',
        'Posterior femoral cortex blowout & sciatic nerve (superior-posterior zone) — maintain central AP/Lateral C-Arm trajectory.',
      ],
    },
    cabg: {
      landmarks: [
        'Lock Octopus beating-heart suction stabilizer flanking mid-LAD (WASD+G or Auto-Retract), unroof epicardial fat (3/3), place proximal silastic snare & open a clean 6 mm anterior LAD arteriotomy (3/3).',
        'Clear lumen with CO₂ blower-mister & seat 1.75 mm intracoronary shunt (3/3), confirm brisk pulsatile LIMA Free-Flow & Clean LAD Safety View, then complete 6-bite continuous 8-0 Prolene parachute anastomosis [4].',
        'Release proximal snare, control anastomotic ooze with Surgicel Pack [6] if needed, and verify Transit-Time Flowmetry (TTFM ≥ 40 mL/min, PI < 2.0, diastolic dominant) & ST normalization.',
      ],
      hazards: [
        'Left ventricular free-wall / 1st diagonal coronary artery (right-lateral margin) — laceration triggers high-pressure epicardial bleeding.',
        'Left phrenic nerve & LIMA vascular pedicle (upper-left pleural margin) — thermal or traction avulsion risks diaphragmatic palsy or graft loss.',
      ],
    },
  };

  const api = { CLINICAL_REFERENCE };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.OmegaProcedureSpecs = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
