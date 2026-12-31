# Omega Virtual OT • Multi-Specialty Surgical Simulation & Diagnostics 9.0

This repository implements the Omega Virtual OT desktop-first multi-specialty surgical training workstation and Windows 11 x64 compatibility suite. The diagnostic runner launches the real SOFA and Pulse engines separately. Synthetic simulation models and training rubrics have no clinical validation or credentialing approval.

## 9.0 Multi-Specialty Operating Theatre (Real Medical Data Hub · Lofted 3D Anatomy · 1,008-Vertex Deformable Cut & Suture · Volumetric DICOM/NIfTI/RLE MPR+MIP & HU Probe · WebXR + Haptics)

Launch the desktop-first surgical workstation with the **Universal Real Patient Medical Data Hub (100% local in-memory import for real CT & MRI scans via DICOM Part 10 `.dcm` or NIfTI-1 `.nii`/`.nii.gz`, X-Ray & Ultrasound images with Brightness/Contrast/MONOCHROME1 Invert, real multi-lead/Apple Watch/Kardia/HL7-aECG waveforms streamed live onto the OR anesthesia monitor with QRS R-peak HR/HRV analysis, and Lab/Clinical/PDF reports via HL7 FHIR R4 JSON, HL7 v2 `.hl7`, Lab CSV, TXT, and native inline PDF viewer)**, **Continuous Lofted Sculpted Full-Body 3D Supine Patient & Complete Operating Room Suite (smooth multi-ring lofted torso/pelvis/extremity geometry, patient-matched gravid/bariatric/ortho morphs, procedure-aware fenestrated sterile drapes, anesthesia ventilator, IV pole w/ LR+PRBC bags, Mayo stand, surgical light booms, C-arm arch & free 360° 3D camera orbit)**, **Real-Time 1,008-Vertex 3D Spring-Mass Deformable Soft-Tissue Engine (live Gaussian tool indentation, continuous freehand scalpel/cautery incision splitting with multi-layer dermal/subcutis/fascia/eschar vertex shading, and 3D braided suture wound-edge apposition directly inside the WebGL OR)**, **True 3D Volumetric Multi-Slice DICOM Series Loader + Part-5 Annex-G DICOM RLE Lossless (`1.2.840.10008.1.2.5`) Decompressor + Synchronized 3-Plane/MIP MPR & Live Hounsfield Unit (HU) Cursor Probe**, **Stereoscopic WebXR VR Bridge + HTML5 Gamepad & XR Dual-Rumble Haptic Force Feedback**, **Live WebGL Performance HUD (FPS, draw calls, triangles) with Pooled Geometry**, **SQLite Freehand Lab & Local Medical Record Attachment Persistence (`POST/GET /api/lab-scores`, `/api/medical-records`) & De-Identified Academic Research JSON Export (`GET /api/export/research-json`)**, **PK/Ventilator Physiology & Complication Cascades**, **Role-Based Attending PIN Auth & Multi-Role Live OR Team Sync**, **Visual Case Authoring Studio**, **6-Axis OSATS Radar & Automated Attending Coach**, and **Printable 12-Specialty Competency Transcript (`GET /api/transcript`)** ([9.0 guide](docs/Compatibility-90.md)):

- **Windows**: Run `Theatre.cmd` (or click **Operating Theatre · 9.0** inside the Godot 4 `Dashboard.cmd` desktop shell).
- **Linux / macOS**: Run `python3 build/scripts/theatre_server.py --port 8760` and open `http://127.0.0.1:8760/`.
- **Standalone offline HTML**: Run `python3 build/scripts/build_theatre.py` (uses SHA-256-verified vendored `three@0.160.0` with no external `evidence/` folder required).

Switch seamlessly across **12 surgical specialties (36 clinical cases)** inside one 3D WebGL workstation, manage active OR hemodynamics with the **Anesthesia & Crisis Resuscitation Panel**, launch blind timed **OSCE Exams** or **3-Station Board Circuits** (or author/delete custom SQLite-persisted crisis scenarios), inspect procedure-specific anatomy & hazard pearls via **`Ref (?)`**, review or import any exported JSON run in the **Interactive Kinematic Replay** (with toggleable gold dashed **Attending Benchmark Trajectory Overlay** and **Path Economy %**), and track or print ACGME/OSATS-style entrustment progression (`Not Started` → `Supervised` → `Proficient` → `Autonomous`) in **Surgeon Log & Curriculum** (**Print Transcript**):
- **Laparoscopic Cholecystectomy** — RUQ axial CT, Strasberg Critical View of Safety, 2+1 clipping, CBD protection, liver-bed hemostasis ([6.0 guide](docs/Compatibility-60.md)).
- **Laparoscopic Appendectomy** — RLQ axial CT, retrocecal mobilization, right ureter protection, mesoappendix artery control, 2+1 base ligation, RLQ purulent lavage & Endobag retrieval ([6.1 guide](docs/Compatibility-61.md)).
- **Vascular Trauma & Arterial Repair** — Arterial CTA w/ extravasation blush, proximal/distal bulldog clamping, ischemia clamp timer, 6-bite 5-0 Prolene repair, distal-first de-air unclamping, companion vein/nerve protection & triphasic handheld Doppler check ([6.2 guide](docs/Compatibility-62.md)).
- **Laparoscopic Inguinal Hernia Repair (TAPP)** — Pelvic/groin axial CT, peritoneal flap & sac reduction, Critical View of Myopectineal Orifice (CV-MPO), 15×10 cm macroporous polypropylene mesh, Triangle of Doom (iliac vessels) & Triangle of Pain (nerves) no-tack enforcement, and peritoneal flap closure ([6.3 guide](docs/Compatibility-63.md)).
- **Emergency Tube Thoracostomy (Chest Tube Insertion)** — Thoracic axial CT (mediastinal shift, collapsed right lung, hemothorax meniscus), ATLS Triangle of Safety 5th ICS superior rib border incision, Intercostal Neurovascular Bundle (VAN) & diaphragm protection, blunt Kelly pleura pop, 360° finger thoracostomy sweep, 32 Fr apical chest tube placement, Water-Seal Pleur-evac lung re-expansion & shock recovery, and 0-silk stay sutures ([6.4 guide](docs/Compatibility-64.md)).
- **Laparoscopic Sleeve Gastrectomy (Bariatric / Upper GI)** — Upper GI axial CT, greater curvature & short gastric Harmonic division with splenic hilum protection, 36 Fr calibration bougie & incisura angularis stricture safety, 5 sequential 60 mm linear EndoGIA staple fires, intra-operative methylene-blue leak test & excluded remnant extraction ([6.5 guide](docs/Compatibility-65.md)).
- **Emergency Surgical Cricothyroidotomy (CICO Airway Rescue)** — Cervical airway axial CT, Laryngeal Handshake vertical midline skin incision, horizontal lower cricothyroid membrane stab & Trousseau dilation, bilateral carotid sheath & posterior tracheal wall protection, gum-elastic bougie tracheal-ring click confirmation, 6.0 mm cuffed ETT railroad, BVM square-wave EtCO₂ capnography & SpO₂ hypoxia recovery, and 2-0 silk flange fixation ([6.6 guide](docs/Compatibility-66.md)).
- **Laparoscopic Right Hemicolectomy (Colorectal Oncology CME)** — Staging abdominal-pelvic CT, medial-to-lateral Toldt fascia mobilization, SMV root & retroperitoneal 2nd-portion duodenum/right ureter protection, high ileocolic ligation (Hem-o-lok), lateral White Line & hepatic flexure takedown, 60 mm EndoGIA bowel resection & side-to-side ileocolic anastomosis, **Near-Infrared ICG Fluorescence perfusion check**, and en-bloc specimen extraction ([6.7 guide](docs/Compatibility-67.md)).
- **Emergency Burr Hole Craniotomy & Acute Epidural Hematoma (EDH) Evacuation (Neurosurgery)** — Non-contrast Traumatic Head CT (biconvex lentiform acute EDH, midline shift, ventricular effacement & temporal skull fracture), Weitlaner pterional exposure, controlled perforator burr hole craniotomy, Superior Sagittal Sinus & temporal cortex drill-plunge protection, Frazier suction hematoma evacuation, live ICP / CPP / midline-shift & Cushing's triad reversal, bipolar Middle Meningeal Artery (MMA) hemostasis, Cranial Hemostasis Safety View, and 4-0 Nurolon dural tack-up sutures ([6.8 guide](docs/Compatibility-68.md)).
- **Emergency Cesarean Section & Postpartum Hemorrhage (PPH) Control (OB/GYN & Maternal-Fetal Emergency)** — 3.5 MHz transabdominal OB ultrasound sector scan (fetal vertex, amniotic fluid, anterior/previa placenta mapping & bladder dome), Doyen bladder retraction, vesicouterine bladder flap mobilization, Kerr low-transverse hysterotomy with bladder dome & bilateral uterine artery protection, Safe Hysterotomy View, Decision-to-Delivery neonate extraction & APGAR scoring, placental sweep, running 0-Vicryl hysterotomy closure, uterine atony/PPH bimanual tamponade, and Oxytocin 20 IU + TXA 1 g firm uterine tone confirmation ([6.9 guide](docs/Compatibility-69.md)).
- **Intramedullary Femoral Shaft Nailing (ORIF w/ Live C-Arm Fluoroscopy — Orthopedic Trauma)** — AP/Lateral C-Arm Fluoroscopy viewer, fracture table axial traction, 3-axis closed fracture reduction (length/varus/rotation), greater-trochanteric entry awl & central ball-tip guidewire with Medial Femoral Neurovascular & Posterior Sciatic/Cortex protection, **Live 3D C-Arm X-Ray Fluoroscopy View & ALARA radiation dose tracker (mGy)**, sequential 9→12 mm flexible IM canal reaming, titanium IM nail seating with 4 proximal/distal interlocking bolts, and final AP/Lat C-Arm verification ([7.0 guide](docs/Compatibility-70.md)).
- **Off-Pump Coronary Artery Bypass Grafting — LIMA-to-LAD (Cardiothoracic Surgery)** — LAO Cranial Coronary Angiography viewer, Octopus beating-heart suction stabilizer (dampening live 3D myocardial contractility), mid-LAD epicardial unroofing, proximal silastic snare & 6 mm longitudinal LAD arteriotomy, CO₂ blower-mister & 1.75 mm intracoronary shunt seating, LV free-wall / 1st diagonal & left phrenic / LIMA pedicle protection, LIMA Free-Flow Safety View, 6-bite continuous 8-0 Prolene Castaneda parachute anastomosis, and **Transit-Time Flowmetry (TTFM mL/min, Pulsatility Index PI & ST-segment normalization)** ([7.1 guide](docs/Compatibility-71.md)).

## 5.5 offline emergency response

Choose a trainee slot and organ, then **Open emergency drill**. The instructor starts the scenario, can queue a secondary leak and reviews the timed response after **End & save**. The exercise uses synthetic signals and keeps emergency scores separate from organ case completions. See the [emergency guide](docs/Compatibility-55.md) for controls, timing, grading and verification.

## 5.4 assessed kidney and liver cases

Select a trainee slot and organ, then **Start assessed case**. Follow the route from identification through nine two-layer sites, paired clips, a simulated leak and direct closure on the same phantom. **End & save** opens the five-part scorecard. [Controls, assessment rules and verification](docs/Compatibility-54.md) cover both routes. These are synthetic engineering exercises. Native Windows 11 qualification remains open.

## 5.3 circulation during continuous procedures

The continuous kidney and liver exercises track bleeding, pressure, vital signs and recovery. The local host uses SOFA contact to qualify pressure before reducing the Pulse loss input. Offline exercises use a labeled demonstration response. See the [5.3 guide](docs/Compatibility-53.md) for the source distinction, controls, replay and independent checks.

## 5.2 tissue layers and needle depth

Use **Start continuous procedure** for a synthetic three-layer surface, adjustable needle depth, projected branch contact and a bleeding recovery exercise. The [5.2 guide](docs/Compatibility-52.md) covers the controls, offline checkpoint rules and verification. The standalone archive includes the evidence needed to rebuild the dashboard.

## 5.1 continuous organ repair

Select **Start continuous procedure** to identify landmarks, release nine links and close the same synthetic tissue with four guided passes and two loops. The [5.1 guide](docs/Compatibility-51.md) covers offline checkpoints, measurements, limitations and verification. The standalone release archive includes the dashboard build inputs. A source-only Git checkout requires the separate evidence directory to rebuild the offline page.

## 5.0 guided training cases

Open the [guided case instructions](docs/Compatibility-50.md) for kidney and liver practice. The dashboard links a three-landmark check, nine-link release and a separate closure pad. It saves stage progress by trainee slot and exports a combined review. These synthetic practice goals have no clinical validation.

## 4.9 mechanical needle

Under default settings, choose **Suture & loop → Mechanical needle**. Select a wrist with **1** or **2**, then adjust yaw, pitch and roll with **J/L**, **K/I** and **U/O**. Hold at entry until the prompt changes to **Drive the arc**. The [4.9 guide](docs/Compatibility-49.md) covers collision stops, release dynamics, material resistance and verification.

## 4.8 spatial needle

Choose **Suture & loop → Spatial needle** under default settings. Use **R/V** to raise or lower the left jaw and **T/B** for the right. The [4.8 guide](docs/Compatibility-48.md) explains the height gauges, contact detection, three-dimensional pickup checks and recorded exercises.

## 4.7 precision needle

Open **Suture & loop → Precision needle** with the default settings. Use **Q/E** for angle, **Z/X** for grasp position, **G** to release and **F** to recover or transfer. The [4.7 guide](docs/Compatibility-47.md) covers the two paths, handoff geometry and drop recovery.

## 4.6 running suture

Choose **Suture & loop → Running suture** under default settings. Drive each curved pass with the mouse, move the left jaw with **WASD** and transfer the needle with **F**. Park the needle after the fourth pass, then tie the two loops. The [4.6 guide](docs/Compatibility-46.md) explains the controls, continuous strand, practice goals and evidence.

## 4.5 dynamic closure

Open **Suture & loop** with default settings and select **Dynamic closure**. Tilt and light the view, place four pairs, replace torn anchors and seat two alternating loops. The [4.5 guide](docs/Compatibility-45.md) explains contact, scoring, the recorded tear and knot retry, and Windows qualification limits.

## 4.4 depth-aware suturing and stitch replacement

In **Suture & loop → Free placement**, a crossing can clear if the buried strands have enough separation. Before the first loop, reduce take-up to 35% or less to remove a damaged pair and place another away from the red rings. The assessment retains damage from removed pairs. See the [4.4 guide](docs/Compatibility-44.md) for the recorded exercise and qualification limits.

## 4.3 free-placement suturing

Open **Suture & loop** with the default settings. Choose **Free placement** before the first pass. Hold inside each highlighted band until the needle indicator fills, then release. The [4.3 guide](docs/Compatibility-43.md) covers thread crossings, tension damage and the practice score.

## 4.2 supported closure and instrument loads

Open **Suture & loop** with the default settings. Select **Two-hand closure** before placing a stitch. Press **F** to support the upper edge and **S** or **W** to adjust its position. The [4.2 guide](docs/Compatibility-42.md) explains the recorded closure, the left and right load indicators, animated bleeding and the limits of the Windows preflight.

## 4.1 independent forceps and traction tears

In **Cut & separate**, choose a Kidney or Liver exercise and focus the field. Use **WASD** to move the left instrument and **F** to grip or release while the mouse operates the right instrument. The [4.1 guide](docs/Compatibility-41.md) covers the recorded tear, continuous contact checks and deployment evidence.

## 4.0 instrument exchange, 3D contact and tissue response

Select Kidney or Liver in **Scenario settings**. Enable **Manual tool exchange** to require withdrawal before selecting a different right-hand instrument in **Cut & separate**. See the [4.0 guide](docs/Compatibility-40.md) for traction-dependent flow, material relaxation, the 3D contact test and Windows preflight limits.

## 3.9 free clip placement and forceps clearance

Choose Kidney or Liver in **Scenario settings** and open **Cut & separate**. The amber rings in **Clip prep** now suggest positions along the two middle branches. The [3.9 guide](docs/Compatibility-39.md) describes how to place an offset pair, test the blade guard during traction and read the recorded vessel length change.

## 3.8 branch preparation and lens cleaning

Under **Scenario settings**, select Kidney or Liver and optionally enable 0.25 mm layers. In **Cut & separate**, choose **Clip prep** before the first blade stroke. The [3.8 guide](docs/Compatibility-38.md) covers both protected and bleeding exercises, linked engine playback, timing evidence and Windows qualification limits.

## 3.7 scope controls, smoke and irrigation

Choose **Kidney** or **Liver** under **Volume anatomy** in **Scenario settings**, then open **Cut & separate**. The [3.7 guide](docs/Compatibility-37.md) covers tilted scope controls, lighting, articulated instruments, smoke, irrigation and replay. Windows 11 W01–W04 remain open.

## 3.6 thermal response, suction and connected volume practice

In **Scenario settings**, choose **Kidney** or **Liver** under **Volume anatomy** and open **Cut & separate**. The [3.6 guide](docs/Compatibility-36.md) explains tissue heating, fluid clearance, demo signals, connected Pulse readings and replay. Native Windows 11 W01–W04 remain open.

## 3.5 branching flow and monitor recovery

In **Scenario settings**, select Kidney or Liver under **Volume anatomy** and open **Cut & separate**. The [3.5 guide](docs/Compatibility-35.md) covers the vessel tree, continuous coagulation control, recovery monitor, replay and Windows checks. Native Windows 11 W01–W04 remain open.

## 3.4 perfused volume lab

In **Scenario settings** enable **Volume lab · perfused pad and traction** and choose **Cut & separate**. The [3.4 guide](docs/Compatibility-34.md) covers freehand cuts under traction, simulated channel flow, replay and Windows renderer timing. Native Windows 11 W01–W04 remain open.

## 3.3 depth-limited shears and connected recovery

Choose **Progressive division & recurrent flow** in **Scenario settings**. Try **Shear depth** at 1 mm, then resume at 3 mm. The [3.3 guide](docs/Compatibility-33.md) explains the layered seam, connected replay and Godot framebuffer test. Native Windows 11 W01–W04 remain open.

## 3.2 progressive division and recurrent flow

Open **evidence/dashboard.html** and choose **Progressive division & recurrent flow** in **Scenario settings**. The [3.2 guide](docs/Compatibility-32.md) covers interrupted cuts, the second recovery, replay coaching and Windows workstation checks. Native Windows 11 W01–W04 remain open.

## 3.1 retraction and mixed flow

Open **evidence/dashboard.html**. In **Scenario settings**, choose **Retraction & mixed flow** under **Anatomy course**, then choose Kidney or Liver. The [3.1 guide](docs/Compatibility-31.md) covers controls, practice scoring, instructor trends and the Windows installer preflight. Native Windows 11 W01–W04 remain open.

## 3.0 integrated theatre and continuous needle paths

Open **evidence/dashboard.html** in the release ZIP. Under **Scenario settings**, choose **Theatre · three-plane dissection** for Kidney or Liver, or enable **Closure · continuous needle path** for Suture & loop. See the [3.0 guide](docs/Compatibility-30.md) for controls, practice goals, benchmark definitions and deployment checks. Native Windows 11 W01–W04 remain open.

## 2.9 directional rinse and adaptive suturing

Open **evidence/dashboard.html** from the release ZIP. In **Scenario settings**, choose **Directional rinse & drainage** for Kidney or Liver, or enable **Adaptive needle rotation** and start **Suture & loop**. See the [2.9 guide](docs/Compatibility-29.md) for the control sequence, practice rubric, test evidence and remaining Windows checks.

## 2.8 balanced separation and field visibility

Open **evidence/dashboard.html** from the release ZIP. Under **Scenario settings**, enable **Volume lab · balanced separation** or select **Smoke & field clearance** for an anatomy exercise. The [2.8 guide](docs/Compatibility-28.md) covers practice goals, controls, profiling, evidence and limits. Native Windows 11 W01–W04 remain open.

## 2.7 progressive cutting, bleed recovery and scope clearance

Open **evidence/dashboard.html** in the extracted release. Select **Scenario settings → Anatomy course → Progressive cut · bleed recovery**, then choose **Kidney** or **Liver**. Hold the shears at each target. The course schedules a leak at link 4 for Kidney and link 6 for Liver. The right panel guides recovery and records interruptions.

Read the [2.7 guide](docs/Compatibility-27.md) for scope insertion, lighting, synthetic mechanics, instructor reports and platform evidence. Native Windows 11 W01–W04 remain open.

## 2.6 articulated clip and flow-control exercises

Open **evidence/dashboard.html** from the release ZIP. In **Scenario settings → Anatomy course**, choose **Flow control · articulated clips**. Start **Kidney** for a curved two-vessel exercise or **Liver** for a three-vessel exercise. The new course is optional.

The [2.6 guide](docs/Compatibility-26.md) explains the flow index, jaw control, mesh transport, performance measurements and outstanding Windows 11 checks. The offline page uses synthetic local mechanics. The optional live mode requires separately configured SOFA and Pulse workers.

## 2.5 two-layer dissection and vessel clips

Open **evidence/dashboard.html** from the extracted ZIP. Choose **Scenario settings → Anatomy course → Clip pairs** and start **Kidney** or **Liver**. Align the left grasper, use the two probe depths and secure both targets at each highlighted vessel. The default course keeps the earlier controls.

The [2.5 guide](docs/Compatibility-25.md) covers the synthetic exercises, live dispatch comparison, Windows timing breakdown and qualification limits. Native Windows 11 W01–W04 remain open.

## 2.4 paired anatomy and staged assessment

Open **evidence/dashboard.html** in the release ZIP. In **Scenario settings**, choose **Assessment** for an extra vessel branch and three knot loads. Choose **Volume lab · 0.5 mm layers** independently. In either anatomy exercise, open **Inspect anatomy → Compare liver and kidney**. Both settings default to off.

The [2.4 guide](docs/Compatibility-24.md) covers the exercises, scoring limits, verification and outstanding Windows qualification. The offline exercises use synthetic models. Live engine hosting requires a separate installation.

## 2.3 imported volumes, landmark checks and trainee history

Open **evidence/dashboard.html** in the extracted ZIP, choose a trainee slot and start **Kidney**. Open **Inspect anatomy**. Select visible landmarks or load **evidence/kidney.obj**. When the mesh passes the fit check, choose **Save run & open volume lab**. Probe the fitted solid, release it and then choose **Blade** to cut it. The exercise uses normalized voxels and synthetic mechanical properties.

The [2.3 guide](docs/Compatibility-23.md) covers the transfer, fluid indices, progress comparisons and Windows testing. The earlier inspection-only limitation below describes 2.2.

## 2.2 mesh inspection, retraction and instructor replay

Open **evidence/dashboard.html** from the extracted ZIP. In **Kidney** or **Liver**, select **Inspect anatomy** and choose the synthetic **evidence/kidney.obj** sample. The viewer fits the surface and lets you rotate and section it. Returning to the exercise removes it. The interactive exercises retain their synthetic tissue and vessel geometry.

In **Free cut**, choose a width, use **X** to swap instruments and drag the grasped tab sideways to retract the phantom. Save a report to replay the paths and jump between recorded events. See the [2.2 guide](docs/Compatibility-22.md) for limitations and test results.

## 2.1 anatomy sections, loading and instructor events

Start **Liver** or **Kidney** from **evidence/dashboard.html**. Under **Inspect anatomy**, enable **Cross section** to move a plane through the synthetic organ. Return to the exercise for live clearance and load indicators. In the offline exercise, expand **Instructor events** below the instrument statistics to trigger a leak, an oxygen dip or both.

The [2.1 guide](docs/Compatibility-21.md) covers controls, measurement limits, test evidence and Windows acceptance. The instructor panel is local to the exercise.

## 2.0 two-hand dissection and leak response

Open **evidence/dashboard.html** from the extracted ZIP. Expand **Scenario settings**, enable **Two-hand dissection**, select **Leak response** and start **Kidney** or **Liver**. Drag the mint ring into the white guide. Hold the soft probe over the blue ring until it turns amber, then switch to shears. The guide moves after links three and six.

The [2.0 guide](docs/Compatibility-20.md) covers the new controls, demo physiology, exports, timing checks and remaining Windows acceptance work. Prior guides describe earlier releases.

## 1.9 probe response, directional cuts and monitor drills

Open **evidence/dashboard.html** in a WebGL browser. In **Scenario settings**, choose **Oxygen dip**, then start **Kidney**. Select **Soft probe**, set the travel and hold the pointer over the membrane. Release to watch the surface recover. Acknowledge the visual alert and choose **End & save** to inspect the response time.

In **Cut & separate**, choose the cut guide before the first stroke. The [1.9 guide](docs/Compatibility-19.md) explains the four directions, wrist controls, live signal checks and outstanding Windows qualification.

## 1.8 live theatre, tensile loading and tail control

Open **evidence/dashboard.html** in a desktop WebGL browser. In **Liver** or **Kidney**, choose **Theatre** to watch the running simulation. Press **Pause** to stop time. The monitor identifies illustrative offline signals and live Pulse data separately. Enable **Block shaft overlap** in Scenario settings to constrain movement.

In **Cut & separate**, make a 6 mm centre cut across the default pad and hold **Hold to stretch**. In **Suture & loop**, enable the closure load check before starting to vary the tail balance. The [1.8 guide](docs/Compatibility-18.md) covers measurements, limits and platform checks. The older guides describe historical behaviour. This synthetic prototype has no clinical or credentialing use.

## 1.7 theatre, traction and needle depth

Open **evidence/dashboard.html** with desktop WebGL. Select **Kidney** or **Liver** and choose **Theatre** to inspect the room and scope monitor. Try **Free cut** with a sustained pull to see the synthetic membrane tear. In **Suture & loop**, check **Manual needle depth** before the first attempt to practise paired depth targets.

The [1.7 guide](docs/Compatibility-17.md) explains the interaction model, reports and test evidence. This prototype has no clinical or credentialing use. Native Windows 11 qualification remains open.

## 1.6 anatomy inspection and field clearance

Open **evidence/dashboard.html** with desktop WebGL. Under **Scenario settings**, choose **Links 3 + 7 · suction required**. Start **Kidney**, then choose **Inspect anatomy** to pause the drill and rotate the underlying model. Return to the exercise, follow the rings, control each simulated leak and clear the pool. **Suture & loop** now uses a three-dimensional stitch chain and a pair of alternating crossings.

The [1.6 guide](docs/Compatibility-16.md) covers controls, limitations and test evidence. These synthetic models have no clinical or credentialing use. Windows 11 qualification remains open.

## 1.5 instrument exchange and loop testing

Open **evidence/dashboard.html** in a desktop WebGL browser. Expand **Scenario settings**, choose manual exchange and a leak after link 3, then start **Liver**. To test loop recovery, enable **Closure guides & load check** and choose **Suture & loop**. **Instructor review** groups the last 20 local runs and exports a CSV with review flags.

The [1.5 guide](docs/Compatibility-15.md) explains the exercises, model limits and deployment evidence. This release uses synthetic training objects and dimensionless indices. Native Windows 11 qualification remains open.

## 1.4 elastic response and complication drills

Open **evidence/dashboard.html** on a desktop with WebGL. Try **Suture & loop**, select a material and enable **Complication drill** before placing a stitch. The slider changes thread take-up. In **Cut & separate**, cut through the pad or import **evidence/kidney.obj** before the first stroke. End & save opens tool replay, a mechanical response plot and JSON export. The instructor CSV includes the new measurements.

The [1.4 guide](docs/Compatibility-14.md) covers camera and wrist controls, the two recovery tasks, material assumptions and verification. This engineering prototype uses synthetic response indices and scripted challenges. It has no clinical or credentialing use.

## 1.3 skills curriculum

Open **evidence/dashboard.html** in a desktop WebGL browser. The library now tracks four exercises. In **Cut & separate**, use the layered pad or import **evidence/kidney.obj** before cutting. In **Suture & loop**, follow the highlighted targets and loop directions. Use **End & save**, then **Instructor review** to replay paths or download course measurements. See the [1.3 exercise guide and verification record](docs/Compatibility-13.md).

## 1.2 free cutting, live anatomy and review

Open **evidence/dashboard.html** in a desktop WebGL browser. Choose Liver or Kidney, drag the mint ring upward and select **Free cut**. Drag a path on the membrane. A simulated leak enables pressure and cautery controls. Choose **End & save** to replay the paths. **Instructor review** groups local runs. **Import report** opens an exported trial such as evidence/trial.json.

For engine feedback run **Anatomy.cmd** in a newly staged Windows kit or use the configured Linux host. The standalone HTML runs the local model. See [1.2 controls, live setup and limits](docs/Compatibility-12.md).

## 1.1 anatomy lab

Open **evidence/dashboard.html** and choose **Liver** or **Kidney**. Drag the mint tab up, click each amber link in order and tap the tab to release. Select **End & save** to view or export your measurements. Use a desktop WebGL browser. The [anatomy guide](docs/Compatibility-11.md) explains controls, model assumptions, tests and limitations. The Godot dashboard also opens this local page via **Anatomy · Browser**.

## Simulation library

Open **evidence/dashboard.html** from the extracted download in a desktop browser. Choose 3D or 2D practice, then **End & save** to see your paths and export JSON. Recorded replay is read-only. For live engines start **Dashboard.cmd** from a staged Windows kit. The source archive excludes engine runtimes. See [1.0 RC setup, evidence and open gates](docs/Compatibility-10.md).

## Live 3D finite-element lab

Open **evidence/fem.html** to review a recorded SOFA compression and sliding trial with synchronized Pulse measurements or select **Local practice** for the browser spring exercise. For live 3D engines launch **FEM.cmd** in the new Windows kit or run `godot --path apps/godot fem.tscn` with the Linux runtime configured. See [controls and evidence](docs/Compatibility-09.md). Normal forces are visual and synthetic. The monitor runs independently of contact.

## 3D depth and transfer lab

Open **evidence/depth.html** for standalone offline WebGL practice. For Godot run `godot --path apps/godot scope.tscn` or start **Depth.cmd** in the assembled lab kit. Press C for the four-layer section. See [controls, test evidence and limitations](docs/Compatibility-08.md). The new 3D mode runs local mechanics. Live SOFA and Pulse remain available in the planar mode.

## Two-hand bead transfer in 0.7

Open **evidence/transfer.html** in a desktop browser and select **Try practice**. Use WASD and E on the left, arrow keys and Enter on the right. Carry the top beads through the middle pair and release them at the bottom. Replay shows a recorded engine run. Practice uses a separate local simulation.

For live SOFA and Pulse use **Live.cmd** in a prepared Windows kit. See [controls, test results and limitations](docs/Compatibility-07.md). Native Windows qualification remains open.

## Windows Pulse integration in 0.3

The x64 launcher runs the SOFA and Pulse 4.4.1 workers from one private tree. The new lab kit includes a Pulse runtime inventory, version and synthetic baseline checks, channel and unit validation, in-process DLL capture and a cross-run comparison utility. The separate --mechanics-only mode remains available.

See [the compatibility report](docs/Compatibility-03.md) for the installation results, the offline rehearsal and the limitations of Wine. The source delivery contains the builders and evidence. It omits the unsigned test MSI, third-party engine payloads and synthetic baseline pending distribution review.

## Review existing results

The delivery archive includes an evidence folder alongside the source tree. From the extracted project root run the following with Godot 4.7.2 available.

```powershell
godot --path apps/godot -- "$PWD/evidence/probes/report.json"
```

Alternatively open the project in Godot, run it and select **Open report**. Choose evidence/probes/report.json for Linux engine measurements or evidence/wine/report.json for both Windows engines under Wine. Select a series to inspect and scrub its recorded samples. The three SOFA series show left-point vertical position, vertical position during plane contact and horizontal position during two-point control. The five Pulse series use their own elapsed time. Playback shows 25 recorded samples per second. The report viewer plays independent traces. Use the live scene for synchronized interaction. Open only trusted diagnostic reports.

## Build and test

Portable prerequisites are CMake 3.22+, a C++20 compiler, Make and Python 3.12. Tests use no engine mocks for acceptance. Python 3.12 is required for runtime inventory checks. The portable preset builds the coordinator contract test and clock library.

```sh
cmake --preset portable
cmake --build --preset portable
ctest --preset portable
python -m unittest discover -s tests -v
```

On Windows use VS 2022 C++ Build Tools with a Windows SDK and the win64-release-offline configure preset, win64-release build preset and win64-contract test preset. See [Windows qualification](docs/Windows.md) for local engine and installer requirements. See [research reproduction](docs/Research.md) for the Linux build and actual engine runs.

## What the checks mean

- The isolated Python probe loads SofaPython3, requests the fixture plugins and records two independent runs of each fixture. S01 is symplectic free movement at 1 ms steps. S02 uses a penalty plane. S03 prescribes velocities and reverses them after 100 steps. These are engineering fixtures with simplified point masses.
- The C++ Pulse worker loads a synthetic state and advances 100 native steps. Each observation includes actual engine time, elapsed time, units in the column name and sample quality. A missing required measurement invalidates the probe.
- The Python harness checks progress and exact same-machine repetitions. The optional reference comparison uses Euclidean position error per point and exact event agreement. Only an independently approved reference and tolerance can support W03.
- The SQLite utility stores and re-reads four independent diagnostic timelines transactionally. A duplicate run ID or altered trace fails the import. The C++ clock contract tests are separate from these sequential probes.
- Exit code zero means local checks completed. Windows W01–W04 remain blocked until machine evidence and reviews are attached. W05–W16 are outstanding. The application deliberately does not promote local probe results to signed qualification.

## Outstanding release work

The complete dual-engine runtime and transitive dependency lock, Windows validation, independent numerical comparison, packaging review, signing and rights approvals precede M1 closure. The full interactive theatre, secure production IPC, content signing, training reports, session recovery, offline update/rollback and faculty review are later milestones. The Godot viewer reads files only. The launcher targets diagnostics only.

The original [engineering specification](docs/Omega_Virtual_OT_Windows_Integration_Implementation_Plan.md) describes the intended product. Its example APIs, release claims and performance goals are not verified results.
