// Omega Virtual OT 7.2 — Procedural 3D Full-Body Supine Patient & Operating Room Table Rig
// Renders a complete anatomically proportioned supine human patient on an OR table
// (head, face, airway circuit, neck, breathing thorax, ECG leads, abducted arms on armboards
// with NIBP cuff, IV line & pulse-ox, abdomen, pelvis, legs & TED stockings, plus optional
// translucent full-body skeleton/viscera and sterile fenestrated OR drapes) aligned to all 12 specialties.
(function (root) {
  'use strict';

  const BODY_ANCHORS = {
    cholecystectomy: { x: -5.5, y: 6.5, rotZ: 0, label: 'Right Upper Quadrant (Hepatobiliary)', prepRx: 14, prepRy: 11 },
    appendectomy: { x: -6.5, y: -5.5, rotZ: 0, label: 'Right Lower Quadrant (McBurney)', prepRx: 13, prepRy: 11 },
    vascular: { x: -7.2, y: -21.0, rotZ: Math.PI / 2, label: 'Right Femoral Triangle (Vascular)', prepRx: 13, prepRy: 10 },
    hernia: { x: -5.8, y: -13.0, rotZ: 0, label: 'Right Inguinal / Myopectineal Region', prepRx: 14, prepRy: 11 },
    thoracostomy: { x: -11.0, y: 18.0, rotZ: 0, label: 'Right 5th ICS (ATLS Safe Triangle)', prepRx: 13, prepRy: 12 },
    gastrectomy: { x: 3.5, y: 8.5, rotZ: 0, label: 'Upper Abdomen / Greater Curvature', prepRx: 15, prepRy: 12 },
    cricothyroidotomy: { x: 0.0, y: 37.5, rotZ: 0, label: 'Anterior Cervical Airway', prepRx: 10, prepRy: 9 },
    colectomy: { x: -7.0, y: 0.5, rotZ: 0, label: 'Right Hemicolectomy Field (CME)', prepRx: 15, prepRy: 12 },
    craniotomy: { x: -3.5, y: 49.0, rotZ: 0, label: 'Right Temporal Pterion (Neuro)', prepRx: 11, prepRy: 11 },
    cesarean: { x: 0.0, y: -10.5, rotZ: 0, label: 'Pfannenstiel Suprapubic Lower Abdomen', prepRx: 16, prepRy: 11 },
    orthopedics: { x: -7.2, y: -30.5, rotZ: Math.PI / 2, label: 'Right Femoral Shaft (Traction Table)', prepRx: 16, prepRy: 10 },
    cabg: { x: 1.0, y: 20.5, rotZ: 0, label: 'Anterior Median Sternotomy (Mid-LAD)', prepRx: 14, prepRy: 14 },
  };

  class FullBodyPatientRig {
    constructor(THREE, tissueBump) {
      this.T = THREE;
      this.tissueBump = tissueBump;
      this.mode = 'full'; // 'full' | 'translucent' | 'draped'
      this.currentProc = 'cholecystectomy';
      this.root = new THREE.Group();
      this.bodyPivot = new THREE.Group();
      this.root.add(this.bodyPivot);

      this.skinMaterials = [];
      this.internalGroup = new THREE.Group();
      this.drapesGroup = new THREE.Group();
      this.chestBreathGroup = new THREE.Group();
      this.internalHeart = null;
      this.internalLungs = [];
      this.bouffantCap = null;
      this.pulseOxLed = null;
      this.siteHalo = null;
      this.prepPatch = null;

      this._buildORTable();
      this._buildHumanBody();
      this._buildInternalAnatomy();
      this._buildSterileDrapes();
      this._buildSiteIndicators();

      this.applyMode(this.mode);
      this.alignToProcedure('cholecystectomy');
    }

    _skinMat(color = 0xdba487) {
      const mat = new this.T.MeshStandardMaterial({
        color,
        roughness: 0.56,
        metalness: 0.04,
        bumpMap: this.tissueBump || null,
        bumpScale: 0.08,
        transparent: false,
        opacity: 1.0,
      });
      this.skinMaterials.push(mat);
      return mat;
    }

    _tube(pts, r, color, opts = {}) {
      const T = this.T;
      const curve = new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(p[0], p[1], p[2])));
      const geo = new T.TubeGeometry(curve, opts.segments || 20, r, opts.radial || 10, false);
      const mat = new T.MeshStandardMaterial({
        color,
        roughness: opts.roughness ?? 0.35,
        metalness: opts.metalness ?? 0.08,
        transparent: !!opts.transparent,
        opacity: opts.opacity ?? 1,
        emissive: opts.emissive ?? 0x000000,
        emissiveIntensity: opts.emissiveIntensity ?? 0,
      });
      return new T.Mesh(geo, mat);
    }

    _buildORTable() {
      const T = this.T;
      const table = new T.Group();

      // Clinical OR theatre floor far below
      const floor = new T.Mesh(
        new T.PlaneGeometry(340, 340),
        new T.MeshStandardMaterial({ color: 0x07131d, roughness: 0.86, metalness: 0.08 })
      );
      floor.position.set(0, 0, -28);
      table.add(floor);

      // Subtle surgical suite floor grid rings
      const floorRing = new T.Mesh(
        new T.RingGeometry(74, 75.5, 64),
        new T.MeshBasicMaterial({ color: 0x16384d, transparent: true, opacity: 0.45, side: T.DoubleSide })
      );
      floorRing.position.set(0, 0, -27.6);
      table.add(floorRing);

      // Main carbon-fiber radiolucent OR operating table pad
      const padMat = new T.MeshStandardMaterial({ color: 0x16222d, roughness: 0.72, metalness: 0.12 });
      const railMat = new T.MeshStandardMaterial({ color: 0xa6bac9, roughness: 0.24, metalness: 0.82 });

      const mattress = new T.Mesh(new T.BoxGeometry(36, 134, 4.2), padMat);
      mattress.position.set(0, -1, -17.8);
      table.add(mattress);

      // Sterile blue table sheet skirt border
      const sheet = new T.Mesh(
        new T.BoxGeometry(37.4, 135.4, 1.0),
        new T.MeshStandardMaterial({ color: 0x114866, roughness: 0.76 })
      );
      sheet.position.set(0, -1, -15.4);
      table.add(sheet);

      // Stainless steel bilateral OR side accessory rails
      for (const sx of [-19.4, 19.4]) {
        const rail = new T.Mesh(new T.BoxGeometry(1.1, 128, 1.4), railMat);
        rail.position.set(sx, -1, -16.8);
        table.add(rail);
      }

      // Gel donut headrest pillow under occiput
      const pillow = new T.Mesh(
        new T.TorusGeometry(6.8, 1.8, 12, 28),
        new T.MeshStandardMaterial({ color: 0x1d5d7a, roughness: 0.5 })
      );
      pillow.position.set(0, 49, -14.2);
      table.add(pillow);

      // Bilateral Padded Armboards angled out for IV access & NIBP monitoring
      for (const side of [-1, 1]) {
        const board = new T.Group();
        board.position.set(side * 18.5, 27, -15.6);
        board.rotation.z = side * -0.48;
        const armPad = new T.Mesh(new T.BoxGeometry(30, 8.8, 2.2), padMat);
        armPad.position.set(side * 14, 0, 0);
        const strap = new T.Mesh(
          new T.BoxGeometry(3.2, 9.2, 2.5),
          new T.MeshStandardMaterial({ color: 0x1e5c78, roughness: 0.6 })
        );
        strap.position.set(side * 17, 0, 0.2);
        board.add(armPad, strap);
        table.add(board);
      }

      // Anesthesia ether screen stainless arch above head
      const arch = this._tube([[-20, 62, -14], [-18, 66, -4], [0, 68, -2], [18, 66, -4], [20, 62, -14]], 0.75, 0xb8cbd9, {
        metalness: 0.85,
        roughness: 0.22,
      });
      table.add(arch);

      this.bodyPivot.add(table);
    }

    _buildHumanBody() {
      const T = this.T;
      const body = new T.Group();
      const skin = this._skinMat(0xdba588);
      const skinShade = this._skinMat(0xcf9679);

      // 1. Head, Face, Ears & Surgical Bouffant Cap
      const headGeo = new T.SphereGeometry(6.8, 26, 20);
      headGeo.scale(0.92, 1.18, 0.82);
      const head = new T.Mesh(headGeo, skin);
      head.position.set(0, 49.5, -9.8);
      body.add(head);

      // Subtle nose ridge & chin contour
      const nose = new T.Mesh(new T.ConeGeometry(1.15, 3.0, 10), skinShade);
      nose.rotation.x = Math.PI / 2;
      nose.position.set(0, 48.2, -4.1);
      body.add(nose);

      for (const sx of [-6.2, 6.2]) {
        const ear = new T.Mesh(new T.SphereGeometry(1.3, 12, 10), skinShade);
        ear.scale.set(0.45, 1.2, 0.7);
        ear.position.set(sx, 49.2, -10.0);
        body.add(ear);
      }

      // Blue surgical bouffant cap covering crown (hidden for craniotomy)
      const capGeo = new T.SphereGeometry(7.05, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.52);
      capGeo.scale(0.95, 1.16, 0.84);
      this.bouffantCap = new T.Mesh(
        capGeo,
        new T.MeshStandardMaterial({ color: 0x2a8fb8, roughness: 0.65, side: T.DoubleSide })
      );
      this.bouffantCap.position.set(0, 50.2, -9.9);
      this.bouffantCap.rotation.z = 0;
      body.add(this.bouffantCap);

      // Endotracheal anesthesia tube & corrugated ventilator hose
      body.add(
        this._tube([[0, 44.8, -5.2], [4.5, 45.2, -3.8], [14.0, 54.0, -5.5], [22.0, 68.0, -8.0]], 0.72, 0x72c8f0, {
          roughness: 0.3,
          transparent: true,
          opacity: 0.88,
        }),
        this._tube([[1.2, 44.6, -5.2], [5.8, 45.6, -4.2], [16.5, 53.5, -6.0], [25.0, 68.0, -8.2]], 0.68, 0x4ca6d4, {
          roughness: 0.34,
          transparent: true,
          opacity: 0.85,
        })
      );

      // 2. Neck & Clavicles
      const neck = new T.Mesh(new T.CylinderGeometry(3.5, 4.3, 8.6, 18), skin);
      neck.position.set(0, 38.2, -10.8);
      body.add(neck);

      // 3. Thorax (animated with live respiratory excursion!)
      const thoraxGeo = new T.CapsuleGeometry(13.2, 13.5, 14, 24);
      thoraxGeo.scale(1.12, 1.0, 0.44);
      const thorax = new T.Mesh(thoraxGeo, skin);
      thorax.position.set(0, 21.0, -11.4);
      this.chestBreathGroup.add(thorax);

      // Bilateral shoulder deltoid caps
      for (const sx of [-14.8, 14.8]) {
        const shoulder = new T.Mesh(new T.SphereGeometry(5.6, 18, 14), skin);
        shoulder.scale.set(1.0, 0.95, 0.75);
        shoulder.position.set(sx, 28.5, -11.5);
        this.chestBreathGroup.add(shoulder);
      }

      // 3-Lead Anesthesia ECG Electrodes on shoulders & left lower rib
      const ecgSpecs = [
        [-11.5, 29.0, 0xf2f6fa],
        [11.5, 29.0, 0x26313c],
        [11.2, 10.0, 0xd83b4a],
      ];
      for (const [ex, ey, ecol] of ecgSpecs) {
        const pad = new T.Mesh(
          new T.CylinderGeometry(1.4, 1.4, 0.35, 14),
          new T.MeshStandardMaterial({ color: 0xeaf2f8, roughness: 0.45 })
        );
        pad.rotation.x = Math.PI / 2;
        pad.position.set(ex, ey, -5.9);
        const snap = new T.Mesh(
          new T.SphereGeometry(0.55, 10, 8),
          new T.MeshStandardMaterial({ color: ecol, roughness: 0.3 })
        );
        snap.position.set(ex, ey, -5.6);
        this.chestBreathGroup.add(pad, snap);
      }

      body.add(this.chestBreathGroup);

      // 4. Abdomen & Pelvis
      const abdGeo = new T.CapsuleGeometry(11.8, 16.5, 14, 24);
      abdGeo.scale(1.12, 1.0, 0.44);
      const abdomen = new T.Mesh(abdGeo, skin);
      abdomen.position.set(0, 1.0, -11.5);
      body.add(abdomen);

      const pelvisGeo = new T.SphereGeometry(12.6, 24, 18);
      pelvisGeo.scale(1.14, 0.84, 0.46);
      const pelvis = new T.Mesh(pelvisGeo, skinShade);
      pelvis.position.set(0, -13.5, -11.5);
      body.add(pelvis);

      // Clinical surgical modesty brief / pelvic under-drape (hidden during groin/cesarean procedures)
      // Keep skin continuous so all surgical sites (hernia, cesarean, vascular) look anatomically seamless.

      // 5. Bilateral Arms on Padded OR Armboards (+ Right NIBP Cuff, Left IV Line & SpO2 Pulse-Ox!)
      for (const side of [-1, 1]) {
        const armGroup = new T.Group();
        armGroup.position.set(side * 15.8, 28.0, -11.4);
        armGroup.rotation.z = side * -0.48;

        const upperArm = new T.Mesh(new T.CapsuleGeometry(3.2, 11.5, 10, 16), skin);
        upperArm.rotation.z = Math.PI / 2;
        upperArm.position.set(side * 7.2, 0, 0);
        armGroup.add(upperArm);

        const forearm = new T.Mesh(new T.CapsuleGeometry(2.6, 11.0, 10, 16), skin);
        forearm.rotation.z = Math.PI / 2;
        forearm.position.set(side * 19.2, 0, 0.2);
        armGroup.add(forearm);

        const hand = new T.Mesh(new T.SphereGeometry(2.6, 14, 12), skinShade);
        hand.scale.set(1.35, 0.88, 0.5);
        hand.position.set(side * 27.2, 0, 0.3);
        armGroup.add(hand);

        // Fingers silhouette
        for (let f = -1.5; f <= 1.5; f += 1) {
          const finger = new T.Mesh(new T.CapsuleGeometry(0.42, 2.2, 6, 8), skinShade);
          finger.rotation.z = Math.PI / 2;
          finger.position.set(side * 30.2, f * 0.88, 0.2);
          armGroup.add(finger);
        }

        if (side === -1) {
          // Patient's Right Upper Arm: Navy NIBP Blood Pressure Cuff
          const cuff = new T.Mesh(
            new T.CylinderGeometry(3.55, 3.55, 7.2, 18),
            new T.MeshStandardMaterial({ color: 0x1b3f5e, roughness: 0.65 })
          );
          cuff.rotation.z = Math.PI / 2;
          cuff.position.set(-7.5, 0, 0);
          armGroup.add(cuff);
        } else {
          // Patient's Left Forearm: 18G IV Catheter + Crystalloid Line + Red SpO2 Pulse-Ox Clip
          const ivPatch = new T.Mesh(
            new T.BoxGeometry(3.4, 2.6, 0.4),
            new T.MeshStandardMaterial({ color: 0xd9f2ff, transparent: true, opacity: 0.72, roughness: 0.2 })
          );
          ivPatch.position.set(19.5, 0.4, 2.75);
          armGroup.add(ivPatch);

          armGroup.add(
            this._tube([[19.5, 0.4, 2.8], [23.0, 5.5, 3.5], [27.0, 14.0, 2.5]], 0.32, 0x72e6ff, {
              transparent: true,
              opacity: 0.85,
            })
          );

          const oxClip = new T.Mesh(
            new T.BoxGeometry(2.4, 1.3, 1.3),
            new T.MeshStandardMaterial({ color: 0x263544, roughness: 0.4 })
          );
          oxClip.position.set(30.6, 0.85, 0.3);
          const oxLed = new T.Mesh(
            new T.SphereGeometry(0.42, 8, 8),
            new T.MeshStandardMaterial({ color: 0xff2842, emissive: 0xff1e38, emissiveIntensity: 1.4 })
          );
          oxLed.position.set(30.8, 0.85, 1.0);
          this.pulseOxLed = oxLed;
          armGroup.add(oxClip, oxLed);
        }

        body.add(armGroup);
      }

      // 6. Bilateral Lower Limbs (Thighs, Knees, Calves w/ White TED Stockings & Feet)
      const tedMat = new T.MeshStandardMaterial({ color: 0xdbe6ef, roughness: 0.72 });
      for (const side of [-1, 1]) {
        const lx = side * 7.2;

        // Thigh
        const thigh = new T.Mesh(new T.CapsuleGeometry(5.1, 16.5, 12, 18), skin);
        thigh.scale.set(1.0, 1.0, 0.72);
        thigh.position.set(lx, -28.5, -11.4);
        body.add(thigh);

        // Knee / Patella
        const knee = new T.Mesh(new T.SphereGeometry(4.0, 16, 12), skinShade);
        knee.scale.set(0.96, 1.08, 0.76);
        knee.position.set(lx, -40.5, -11.2);
        body.add(knee);

        // Lower Leg / Calf (wearing anti-embolism TED stockings)
        const calf = new T.Mesh(new T.CapsuleGeometry(3.6, 15.5, 10, 16), tedMat);
        calf.scale.set(0.95, 1.0, 0.78);
        calf.position.set(lx, -51.5, -11.6);
        body.add(calf);

        // Foot
        const foot = new T.Mesh(new T.SphereGeometry(3.1, 14, 10), tedMat);
        foot.scale.set(0.85, 1.45, 0.72);
        foot.position.set(lx + side * 0.6, -61.8, -10.8);
        body.add(foot);
      }

      this.bodyPivot.add(body);
    }

    _buildInternalAnatomy() {
      const T = this.T;
      const g = this.internalGroup;
      const boneMat = new T.MeshStandardMaterial({ color: 0xe6decb, roughness: 0.42, metalness: 0.05 });

      // Skull vault
      const skull = new T.Mesh(new T.SphereGeometry(5.6, 18, 14), boneMat);
      skull.scale.set(0.9, 1.12, 0.78);
      skull.position.set(0, 49.8, -10.2);
      g.add(skull);

      // Cervical + Thoracic + Lumbar Spine
      for (let vy = 39; vy >= -11; vy -= 3.4) {
        const vert = new T.Mesh(new T.CylinderGeometry(1.75, 1.85, 2.2, 12), boneMat);
        vert.position.set(0, vy, -13.2);
        g.add(vert);
      }

      // Thoracic Ribcage (7 pairs of costal arches + sternum)
      const sternum = new T.Mesh(new T.BoxGeometry(2.8, 16.5, 1.1), boneMat);
      sternum.position.set(0, 22.0, -7.8);
      g.add(sternum);

      for (let i = 0; i < 7; i++) {
        const ry = 29.0 - i * 2.5;
        const rw = 10.2 + Math.sin((i / 6) * Math.PI) * 2.4;
        const rib = new T.Mesh(new T.TorusGeometry(rw, 0.48, 8, 28, Math.PI), boneMat);
        rib.rotation.x = Math.PI / 2;
        rib.scale.set(1.0, 0.46, 1.0);
        rib.position.set(0, ry, -11.4);
        g.add(rib);
      }

      // Translucent Lungs (left & right — animate with respiratory cycle!)
      const lungMat = new T.MeshStandardMaterial({ color: 0xe38492, roughness: 0.45, transparent: true, opacity: 0.65 });
      for (const side of [-1, 1]) {
        const lung = new T.Mesh(new T.SphereGeometry(6.0, 18, 14), lungMat);
        lung.scale.set(0.86, 1.55, 0.48);
        lung.position.set(side * 6.2, 22.0, -10.8);
        this.internalLungs.push(lung);
        g.add(lung);
      }

      // Pulsing Heart in anterior left mediastinum
      this.internalHeart = new T.Mesh(
        new T.SphereGeometry(4.2, 18, 14),
        new T.MeshStandardMaterial({ color: 0xb82436, roughness: 0.3, emissive: 0x3b0810, emissiveIntensity: 0.35 })
      );
      this.internalHeart.scale.set(0.95, 1.15, 0.68);
      this.internalHeart.position.set(1.8, 20.5, -9.8);
      g.add(this.internalHeart);

      // Liver (RUQ), Stomach (LUQ), and Bowel Silhouette
      const liver = new T.Mesh(
        new T.SphereGeometry(6.2, 16, 12),
        new T.MeshStandardMaterial({ color: 0x7d282d, roughness: 0.35, transparent: true, opacity: 0.78 })
      );
      liver.scale.set(1.25, 0.72, 0.5);
      liver.position.set(-4.8, 8.8, -10.6);
      g.add(liver);

      const stomach = new T.Mesh(
        new T.SphereGeometry(4.2, 14, 12),
        new T.MeshStandardMaterial({ color: 0xd07a72, roughness: 0.42, transparent: true, opacity: 0.72 })
      );
      stomach.scale.set(0.9, 1.25, 0.5);
      stomach.position.set(4.8, 8.0, -10.8);
      g.add(stomach);

      const bowel = new T.Mesh(
        new T.TorusGeometry(6.8, 2.2, 10, 24),
        new T.MeshStandardMaterial({ color: 0xc88b82, roughness: 0.48, transparent: true, opacity: 0.66 })
      );
      bowel.scale.set(1.05, 0.92, 0.45);
      bowel.position.set(0, -3.5, -11.2);
      g.add(bowel);

      // Pelvic Ring & Bilateral Femurs + Tibias
      const iliac = new T.Mesh(new T.TorusGeometry(8.8, 1.6, 10, 24), boneMat);
      iliac.scale.set(1.15, 0.65, 0.55);
      iliac.position.set(0, -13.8, -11.8);
      g.add(iliac);

      for (const side of [-1, 1]) {
        const femur = new T.Mesh(new T.CylinderGeometry(1.45, 1.35, 22.5, 12), boneMat);
        femur.position.set(side * 7.2, -28.5, -11.6);
        const tibia = new T.Mesh(new T.CylinderGeometry(1.2, 1.0, 20.0, 12), boneMat);
        tibia.position.set(side * 7.2, -51.0, -11.6);
        g.add(femur, tibia);
      }

      this.bodyPivot.add(g);
    }

    _buildSterileDrapes() {
      const T = this.T;
      const g = this.drapesGroup;
      const drapeMat = new T.MeshStandardMaterial({
        color: 0x0f5174,
        roughness: 0.78,
        metalness: 0.04,
      });

      // Lower-body sterile blue surgical drape sheet
      const lowerSheet = new T.Mesh(new T.BoxGeometry(36, 56, 3.2), drapeMat);
      lowerSheet.position.set(0, -39, -9.2);
      g.add(lowerSheet);

      // Upper-body / anesthesia barrier drape
      const upperSheet = new T.Mesh(new T.BoxGeometry(40, 24, 3.0), drapeMat);
      upperSheet.position.set(0, 48, -7.8);
      g.add(upperSheet);

      // Lateral sterile armboard drape wings
      for (const side of [-1, 1]) {
        const wing = new T.Mesh(new T.BoxGeometry(14, 78, 2.2), drapeMat);
        wing.position.set(side * 22, -4, -9.8);
        g.add(wing);
      }

      this.bodyPivot.add(g);
    }

    _buildSiteIndicators() {
      const T = this.T;
      // Warm amber chlorhexidine/betadine surgical skin prep halo around active operative site
      this.prepPatch = new T.Mesh(
        new T.RingGeometry(13.5, 18.0, 44),
        new T.MeshBasicMaterial({ color: 0xb86d24, transparent: true, opacity: 0.34, side: T.DoubleSide })
      );
      this.prepPatch.position.set(0, 0, -5.45);
      this.root.add(this.prepPatch);

      // Subtle glowing cyan operative locator ring (prominent in Full Body mode!)
      this.siteHalo = new T.Mesh(
        new T.RingGeometry(16.8, 18.4, 48),
        new T.MeshBasicMaterial({ color: 0x4de8cf, transparent: true, opacity: 0.72, side: T.DoubleSide })
      );
      this.siteHalo.position.set(0, 0, -5.2);
      this.root.add(this.siteHalo);
    }

    applyMode(mode) {
      this.mode = ['full', 'translucent', 'draped'].includes(mode) ? mode : 'full';
      const isTranslucent = this.mode === 'translucent';
      const isDraped = this.mode === 'draped';

      for (const mat of this.skinMaterials) {
        mat.transparent = isTranslucent;
        mat.opacity = isTranslucent ? 0.36 : 1.0;
        mat.depthWrite = !isTranslucent;
        mat.needsUpdate = true;
      }
      this.internalGroup.visible = isTranslucent;
      this.drapesGroup.visible = isDraped;
    }

    alignToProcedure(procedureType) {
      this.currentProc = BODY_ANCHORS[procedureType] ? procedureType : 'cholecystectomy';
      const anchor = BODY_ANCHORS[this.currentProc];

      // Position bodyPivot so the active anatomical anchor sits cleanly at world (0, 0)
      this.bodyPivot.rotation.set(0, 0, anchor.rotZ);
      const cos = Math.cos(anchor.rotZ);
      const sin = Math.sin(anchor.rotZ);
      const rx = anchor.x * cos - anchor.y * sin;
      const ry = anchor.x * sin + anchor.y * cos;
      this.bodyPivot.position.set(-rx, -ry, 0);

      if (this.bouffantCap) {
        this.bouffantCap.visible = this.currentProc !== 'craniotomy';
      }
      if (this.prepPatch) {
        this.prepPatch.scale.set(anchor.prepRx / 15, anchor.prepRy / 15, 1);
      }
      if (this.siteHalo) {
        this.siteHalo.scale.set((anchor.prepRx + 2.5) / 17.5, (anchor.prepRy + 2.5) / 17.5, 1);
      }
    }

    /** Returns the world-space center of the full human body (for Full-Body camera framing). */
    getBodyCenterWorld() {
      const anchor = BODY_ANCHORS[this.currentProc] || BODY_ANCHORS.cholecystectomy;
      const cos = Math.cos(anchor.rotZ);
      const sin = Math.sin(anchor.rotZ);
      // Patient body midpoint is near y = -4 in local body coordinates
      const lx = -anchor.x;
      const ly = -4 - anchor.y;
      return {
        x: lx * cos - ly * sin,
        y: lx * sin + ly * cos,
        rotZ: anchor.rotZ,
        siteLabel: anchor.label,
      };
    }

    getSiteLabel(procedureType) {
      return (BODY_ANCHORS[procedureType] || BODY_ANCHORS.cholecystectomy).label;
    }

    update(sim, clock, pulsePhase, isFullBodyView) {
      if (sim?.procedureType && sim.procedureType !== this.currentProc) {
        this.alignToProcedure(sim.procedureType);
      }
      const rr = sim?.vitals?.rr || 14;
      const breathPhase = Math.sin(clock * (rr / 60) * Math.PI * 2);
      // Live chest wall respiratory rise & fall
      this.chestBreathGroup.position.z = breathPhase * 0.42;
      this.chestBreathGroup.scale.set(1 + breathPhase * 0.014, 1, 1 + breathPhase * 0.035);

      if (this.internalHeart) {
        const hs = 1 + pulsePhase * 0.055;
        this.internalHeart.scale.set(0.95 * hs, 1.15 * hs, 0.68 * hs);
      }
      for (const lung of this.internalLungs) {
        lung.scale.set(0.86 + breathPhase * 0.04, 1.55 + breathPhase * 0.03, 0.48 + breathPhase * 0.04);
      }
      if (this.pulseOxLed) {
        this.pulseOxLed.material.emissiveIntensity = 0.7 + 0.9 * Math.max(0, pulsePhase);
      }
      if (this.siteHalo) {
        this.siteHalo.visible = !!isFullBodyView;
        this.siteHalo.material.opacity = 0.45 + 0.35 * Math.abs(pulsePhase);
      }
      if (this.prepPatch) {
        this.prepPatch.visible = !(sim?.procedureType === 'orthopedics' && sim?.fluoroMode);
      }
    }
  }

  const api = {
    BODY_ANCHORS,
    FullBodyPatientRig,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.OmegaBody3D = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
