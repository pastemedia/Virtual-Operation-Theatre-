// Omega Virtual OT 8.0 — Sculpted 3D Full-Body Supine Patient, Patient Morphing,
// Procedure-Aware Fenestrated Sterile Drapes & Full Operating Room Suite Rig.
(function (root) {
  'use strict';

  const BODY_ANCHORS = {
    cholecystectomy: { x: -5.5, y: 6.5, rotZ: 0, label: 'Right Upper Quadrant (Hepatobiliary)', prepRx: 14, prepRy: 11, winW: 20, winH: 18 },
    appendectomy: { x: -6.5, y: -5.5, rotZ: 0, label: 'Right Lower Quadrant (McBurney)', prepRx: 13, prepRy: 11, winW: 19, winH: 17 },
    vascular: { x: -7.2, y: -21.0, rotZ: Math.PI / 2, label: 'Right Femoral Triangle (Vascular)', prepRx: 13, prepRy: 10, winW: 18, winH: 20 },
    hernia: { x: -5.8, y: -13.0, rotZ: 0, label: 'Right Inguinal / Myopectineal Region', prepRx: 14, prepRy: 11, winW: 20, winH: 17 },
    thoracostomy: { x: -11.0, y: 18.0, rotZ: 0, label: 'Right 5th ICS (ATLS Safe Triangle)', prepRx: 13, prepRy: 12, winW: 19, winH: 19 },
    gastrectomy: { x: 3.5, y: 8.5, rotZ: 0, label: 'Upper Abdomen / Greater Curvature', prepRx: 15, prepRy: 12, winW: 22, winH: 19 },
    cricothyroidotomy: { x: 0.0, y: 37.5, rotZ: 0, label: 'Anterior Cervical Airway', prepRx: 10, prepRy: 9, winW: 16, winH: 14 },
    colectomy: { x: -7.0, y: 0.5, rotZ: 0, label: 'Right Hemicolectomy Field (CME)', prepRx: 15, prepRy: 12, winW: 22, winH: 20 },
    craniotomy: { x: -3.5, y: 49.0, rotZ: 0, label: 'Right Temporal Pterion (Neuro)', prepRx: 11, prepRy: 11, winW: 17, winH: 17 },
    cesarean: { x: 0.0, y: -10.5, rotZ: 0, label: 'Pfannenstiel Suprapubic Lower Abdomen', prepRx: 16, prepRy: 11, winW: 23, winH: 17 },
    orthopedics: { x: -7.2, y: -30.5, rotZ: Math.PI / 2, label: 'Right Femoral Shaft (Traction Table)', prepRx: 16, prepRy: 10, winW: 18, winH: 24 },
    cabg: { x: 1.0, y: 20.5, rotZ: 0, label: 'Anterior Median Sternotomy (Mid-LAD)', prepRx: 14, prepRy: 14, winW: 20, winH: 24 },
  };

  class FullBodyPatientRig {
    constructor(THREE, tissueBump, pbrTextures = null) {
      this.T = THREE;
      this.tissueBump = tissueBump;
      this.pbrTextures = pbrTextures;
      this.mode = 'full'; // 'full' | 'translucent' | 'draped'
      this.currentProc = 'cholecystectomy';
      this.currentCaseKey = '';
      this.root = new THREE.Group();
      this.bodyPivot = new THREE.Group();
      this.root.add(this.bodyPivot);

      this.skinMaterials = [];
      this.internalGroup = new THREE.Group();
      this.drapesGroup = new THREE.Group();
      this.orSuiteGroup = new THREE.Group();
      this.chestBreathGroup = new THREE.Group();
      this.abdomenMesh = null;
      this.gravidBellyMesh = null;
      this.pelvisMesh = null;
      this.rightThighGroup = null;
      this.internalHeart = null;
      this.internalLungs = [];
      this.bouffantCap = null;
      this.pulseOxLed = null;
      this.ventBellows = null;
      this.cArmProp = null;
      this.siteHalo = null;
      this.prepPatch = null;
      this.drapePanels = {};

      this._buildORTable();
      this._buildORSuite();
      this._buildHumanBody();
      this._buildInternalAnatomy();
      this._buildSterileDrapes();
      this._buildSiteIndicators();

      // Enable soft shadows across the supine patient body & OR hardware
      this.bodyPivot.traverse((obj) => {
        if (obj && obj.isMesh && obj.material && !obj.material.transparent) {
          obj.castShadow = true;
          obj.receiveShadow = true;
        }
      });

      this.applyMode(this.mode);
      this.alignToProcedure('cholecystectomy');
    }

    _skinMat(color = 0xe0a689) {
      const mat = root.OmegaPBR
        ? root.OmegaPBR.createSkinMaterial(this.T, this.pbrTextures, color)
        : new this.T.MeshStandardMaterial({
            color,
            roughness: 0.52,
            metalness: 0.04,
            bumpMap: this.tissueBump || null,
            bumpScale: 0.07,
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

      // Clinical seamless terrazzo OR theatre floor far below (catches soft surgical shadows & light pools)
      const floor = new T.Mesh(
        new T.PlaneGeometry(420, 420),
        root.OmegaPBR
          ? root.OmegaPBR.createORFloorMaterial(T, this.pbrTextures)
          : new T.MeshStandardMaterial({ color: 0x07131d, roughness: 0.86, metalness: 0.08 })
      );
      floor.position.set(0, 0, -28);
      floor.receiveShadow = true;
      table.add(floor);

      // Subtle surgical suite floor zone rings
      const floorRing = new T.Mesh(
        new T.RingGeometry(74, 75.5, 64),
        new T.MeshBasicMaterial({ color: 0x16384d, transparent: true, opacity: 0.45, side: T.DoubleSide })
      );
      floorRing.position.set(0, 0, -27.6);
      table.add(floorRing);

      // Main carbon-fiber radiolucent OR operating table pad + brushed stainless steel rails
      const padMat = new T.MeshStandardMaterial({
        color: 0x172430,
        roughness: 0.62,
        metalness: 0.16,
        bumpMap: this.pbrTextures?.carbonBump || null,
        bumpScale: 0.12,
      });
      const railMat = root.OmegaPBR
        ? root.OmegaPBR.createSteelMaterial(T, this.pbrTextures, 0xcad8e4)
        : new T.MeshStandardMaterial({ color: 0xb6cad8, roughness: 0.22, metalness: 0.85 });

      const pedestal = new T.Mesh(
        new T.BoxGeometry(22, 34, 9),
        new T.MeshStandardMaterial({ color: 0x0d1a24, roughness: 0.55, metalness: 0.5 })
      );
      pedestal.position.set(0, -4, -23.5);
      table.add(pedestal);

      const mattress = new T.Mesh(new T.BoxGeometry(36, 134, 4.2), padMat);
      mattress.position.set(0, -1, -17.8);
      table.add(mattress);

      // Sterile woven blue table sheet skirt border
      const sheet = new T.Mesh(
        new T.BoxGeometry(37.4, 135.4, 1.0),
        root.OmegaPBR
          ? root.OmegaPBR.createDrapeMaterial(T, this.pbrTextures)
          : new T.MeshStandardMaterial({ color: 0x114866, roughness: 0.76 })
      );
      sheet.position.set(0, -1, -15.4);
      table.add(sheet);

      // Stainless steel bilateral OR side accessory rails + mounting clamps
      for (const sx of [-19.4, 19.4]) {
        const rail = new T.Mesh(new T.BoxGeometry(1.1, 128, 1.4), railMat);
        rail.position.set(sx, -1, -16.8);
        table.add(rail);
      }

      // Gel donut headrest pillow under occiput
      const pillow = new T.Mesh(
        new T.TorusGeometry(6.8, 1.8, 12, 28),
        new T.MeshStandardMaterial({ color: 0x1d5d7a, roughness: 0.36, metalness: 0.06 })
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
      const arch = this._tube([[-20, 62, -14], [-18, 66, -4], [0, 68, -2], [18, 66, -4], [20, 62, -14]], 0.75, 0xcad8e4, {
        metalness: 0.9,
        roughness: 0.2,
      });
      table.add(arch);

      this.bodyPivot.add(table);
    }

    _buildORSuite() {
      const T = this.T;
      const suite = this.orSuiteGroup;
      const steel = root.OmegaPBR
        ? root.OmegaPBR.createSteelMaterial(T, this.pbrTextures, 0xc2d3e0)
        : new T.MeshStandardMaterial({ color: 0xaabcc8, roughness: 0.25, metalness: 0.82 });
      const chassis = new T.MeshStandardMaterial({ color: 0x1b2d3c, roughness: 0.42, metalness: 0.38 });

      // 1. Anesthesia Workstation & Live Ventilator Bellows at Head of Table
      const anes = new T.Group();
      anes.position.set(34, 68, -17);
      const cart = new T.Mesh(new T.BoxGeometry(20, 14, 18), chassis);
      const topTray = new T.Mesh(new T.BoxGeometry(21, 15, 1.4), steel);
      topTray.position.set(0, 0, 9.5);
      const monitorBezel = new T.Mesh(new T.BoxGeometry(11, 2.2, 8.5), chassis);
      monitorBezel.position.set(-4, -3, 14);
      const monitorGlow = new T.Mesh(
        new T.PlaneGeometry(9.6, 6.8),
        new T.MeshBasicMaterial({ color: 0x123b4a })
      );
      monitorGlow.position.set(-4, -4.15, 14);
      monitorGlow.rotation.x = Math.PI / 2;

      // Live ventilator bellows dome (pumps smoothly with respiratory rate!)
      const bellowsGlass = new T.Mesh(
        new T.CylinderGeometry(2.6, 2.6, 6.8, 16),
        new T.MeshStandardMaterial({ color: 0xa8dcf0, transparent: true, opacity: 0.28, roughness: 0.15 })
      );
      bellowsGlass.rotation.x = Math.PI / 2;
      bellowsGlass.position.set(5.5, -1, 13.5);
      this.ventBellows = new T.Mesh(
        new T.CylinderGeometry(2.1, 2.1, 4.6, 16),
        new T.MeshStandardMaterial({ color: 0x5be3c8, roughness: 0.4, emissive: 0x114d43, emissiveIntensity: 0.35 })
      );
      this.ventBellows.rotation.x = Math.PI / 2;
      this.ventBellows.position.set(5.5, -1, 12.6);

      // Vaporizer & O2/Air/Sevo cylinders
      const vapCols = [0x22c55e, 0xeab308, 0x38bdf8];
      vapCols.forEach((col, idx) => {
        const cyl = new T.Mesh(
          new T.CylinderGeometry(1.1, 1.1, 4.2, 12),
          new T.MeshStandardMaterial({ color: col, roughness: 0.35, metalness: 0.25 })
        );
        cyl.rotation.x = Math.PI / 2;
        cyl.position.set(-7 + idx * 3.0, 4.2, 12);
        anes.add(cyl);
      });
      anes.add(cart, topTray, monitorBezel, monitorGlow, bellowsGlass, this.ventBellows);
      suite.add(anes);

      // 2. IV Drip Pole with 1000 mL Crystalloid Bag + PRBC Blood Unit beside Left Armboard
      const ivPole = new T.Group();
      ivPole.position.set(44, 34, -17);
      const poleBase = new T.Mesh(new T.CylinderGeometry(5.5, 6.2, 1.0, 14), steel);
      poleBase.rotation.x = Math.PI / 2;
      poleBase.position.set(0, 0, -9.5);
      const poleShaft = new T.Mesh(new T.CylinderGeometry(0.6, 0.6, 28, 10), steel);
      poleShaft.rotation.x = Math.PI / 2;
      poleShaft.position.set(0, 0, 4);
      const crossBar = new T.Mesh(new T.BoxGeometry(10, 0.7, 0.7), steel);
      crossBar.position.set(0, 0, 17.5);
      const lrBag = new T.Mesh(
        new T.BoxGeometry(3.4, 1.6, 5.4),
        new T.MeshStandardMaterial({ color: 0x8be2ff, transparent: true, opacity: 0.72, roughness: 0.2 })
      );
      lrBag.position.set(-3.4, 0, 14.0);
      const prbcBag = new T.Mesh(
        new T.BoxGeometry(3.2, 1.6, 5.0),
        new T.MeshStandardMaterial({ color: 0x9b1124, transparent: true, opacity: 0.88, roughness: 0.22 })
      );
      prbcBag.position.set(3.4, 0, 14.2);
      ivPole.add(poleBase, poleShaft, crossBar, lrBag, prbcBag);
      suite.add(ivPole);

      // 3. Mayo Stainless Surgical Instrument Stand beside Lower Right Table
      const mayo = new T.Group();
      mayo.position.set(-40, -24, -14);
      const mayoTray = new T.Mesh(new T.BoxGeometry(22, 15, 1.0), steel);
      const mayoDrape = new T.Mesh(
        new T.BoxGeometry(20.6, 13.6, 0.4),
        new T.MeshStandardMaterial({ color: 0x0f5174, roughness: 0.72 })
      );
      mayoDrape.position.set(0, 0, 0.7);
      for (let i = 0; i < 5; i++) {
        const inst = new T.Mesh(new T.CylinderGeometry(0.28, 0.22, 10.5, 8), steel);
        inst.position.set(-7 + i * 3.4, 0, 1.25);
        mayo.add(inst);
      }
      mayo.add(mayoTray, mayoDrape);
      suite.add(mayo);

      // 4. Dual Overhead LED Surgical Lamp Ring Silhouettes (subtle framing above perimeter)
      for (const [lx, ly] of [[-48, 36], [48, -32]]) {
        const lampHousing = new T.Mesh(
          new T.TorusGeometry(9.5, 1.3, 10, 28),
          new T.MeshStandardMaterial({ color: 0x203546, roughness: 0.35, metalness: 0.6, emissive: 0x1a3f52, emissiveIntensity: 0.35 })
        );
        lampHousing.position.set(lx, ly, -16);
        suite.add(lampHousing);
      }

      // 5. Mobile C-Arm Fluoroscopy Arch (shown automatically during Orthopedic procedures!)
      const cArm = new T.Group();
      cArm.position.set(-28, -30, -14);
      const cArch = new T.Mesh(
        new T.TorusGeometry(20, 1.8, 12, 28, Math.PI * 1.15),
        new T.MeshStandardMaterial({ color: 0xd0dee8, roughness: 0.28, metalness: 0.65 })
      );
      cArch.rotation.y = Math.PI / 2;
      cArch.rotation.x = Math.PI * 0.42;
      const detector = new T.Mesh(
        new T.CylinderGeometry(6.2, 6.2, 2.4, 18),
        new T.MeshStandardMaterial({ color: 0x1c2f3f, roughness: 0.45, metalness: 0.4 })
      );
      detector.rotation.x = Math.PI / 2;
      detector.position.set(16, 0, 12);
      cArm.add(cArch, detector);
      cArm.visible = false;
      this.cArmProp = cArm;
      suite.add(cArm);

      this.bodyPivot.add(suite);
    }

    /** Build a smooth continuous multi-ring anatomical lofted BufferGeometry from cross-section specs. */
    _buildLoftedAnatomy(sections, radialSegs = 28) {
      const T = this.T;
      const rings = sections.length;
      const positions = [];
      const uvs = [];
      const indices = [];

      for (let i = 0; i < rings; i++) {
        const s = sections[i];
        const v = i / Math.max(1, rings - 1);
        for (let j = 0; j <= radialSegs; j++) {
          const u = j / radialSegs;
          const theta = u * Math.PI * 2;
          const cosT = Math.cos(theta);
          const sinT = Math.sin(theta);
          // Anterior/posterior anatomical asymmetry (flatter back against OR mattress, contoured anterior chest/abdomen)
          const zRad = sinT >= 0 ? s.rzAnt : s.rzPost;
          // Subtle midline sternal / linea alba groove along anterior surface
          const groove = sinT > 0.65 && s.groove ? -s.groove * Math.pow(sinT, 4) * (1 - Math.abs(cosT)) : 0;
          const px = (s.cx || 0) + cosT * s.rx;
          const py = s.y;
          const pz = (s.cz ?? -11.4) + sinT * zRad + groove;
          positions.push(px, py, pz);
          uvs.push(u * 2, v * 3);
        }
      }
      const stride = radialSegs + 1;
      const ascendingY = sections.length > 1 && sections[sections.length - 1].y >= sections[0].y;
      for (let i = 0; i < rings - 1; i++) {
        for (let j = 0; j < radialSegs; j++) {
          const a = i * stride + j;
          const b = a + 1;
          const c = a + stride;
          const d = c + 1;
          if (ascendingY) {
            indices.push(a, c, b, b, c, d);
          } else {
            indices.push(a, b, c, b, d, c);
          }
        }
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      return geo;
    }

    _buildHumanBody() {
      const T = this.T;
      const body = new T.Group();
      const skin = this._skinMat(0xdca486);
      const skinShade = this._skinMat(0xcf9374);
      const lipMat = this._skinMat(0xb86f64);
      const browMat = new T.MeshStandardMaterial({ color: 0x3b2c26, roughness: 0.85 });

      // 1. Sculpted Head, Cranium, Face, Brow, Eyelids, Nose, Lips, Jaw & Ears
      const headGeo = new T.SphereGeometry(6.9, 32, 24);
      headGeo.scale(0.90, 1.18, 0.84);
      const head = new T.Mesh(headGeo, skin);
      head.position.set(0, 49.6, -9.8);
      body.add(head);

      const chin = new T.Mesh(new T.SphereGeometry(3.4, 16, 12), skinShade);
      chin.scale.set(1.05, 0.72, 0.72);
      chin.position.set(0, 43.2, -7.8);
      body.add(chin);

      for (const sx of [-3.1, 3.1]) {
        const cheek = new T.Mesh(new T.SphereGeometry(2.1, 14, 10), skin);
        cheek.scale.set(1.0, 0.8, 0.65);
        cheek.position.set(sx, 47.8, -5.6);
        body.add(cheek);
      }

      for (const sx of [-2.3, 2.3]) {
        const brow = new T.Mesh(new T.BoxGeometry(2.2, 0.42, 0.4), browMat);
        brow.position.set(sx, 51.0, -4.7);
        brow.rotation.z = sx < 0 ? 0.12 : -0.12;
        const eyelid = new T.Mesh(new T.SphereGeometry(1.15, 12, 8), skinShade);
        eyelid.scale.set(1.15, 0.52, 0.42);
        eyelid.position.set(sx, 49.7, -4.85);
        const lash = new T.Mesh(new T.BoxGeometry(1.9, 0.18, 0.25), browMat);
        lash.position.set(sx, 49.55, -4.45);
        body.add(brow, eyelid, lash);
      }

      const noseBridge = new T.CapsuleGeometry(0.68, 2.2, 8, 12);
      const noseBridgeMesh = new T.Mesh(noseBridge, skinShade);
      noseBridgeMesh.rotation.x = 0.28;
      noseBridgeMesh.position.set(0, 48.4, -4.3);
      const noseTip = new T.Mesh(new T.SphereGeometry(0.95, 12, 10), skinShade);
      noseTip.scale.set(1.15, 0.85, 0.85);
      noseTip.position.set(0, 47.0, -3.7);
      body.add(noseBridgeMesh, noseTip);

      const mouth = new T.Mesh(new T.CapsuleGeometry(0.42, 2.1, 6, 10), lipMat);
      mouth.rotation.z = Math.PI / 2;
      mouth.position.set(0, 45.1, -4.8);
      const ettTape = new T.Mesh(
        new T.BoxGeometry(5.6, 1.1, 0.35),
        new T.MeshStandardMaterial({ color: 0xeaf2f8, roughness: 0.75 })
      );
      ettTape.position.set(0, 45.3, -4.35);
      body.add(mouth, ettTape);

      for (const sx of [-6.2, 6.2]) {
        const ear = new T.Mesh(new T.SphereGeometry(1.35, 12, 10), skinShade);
        ear.scale.set(0.45, 1.25, 0.72);
        ear.position.set(sx, 49.2, -9.8);
        body.add(ear);
      }

      const capGeo = new T.SphereGeometry(7.1, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.52);
      capGeo.scale(0.95, 1.16, 0.84);
      this.bouffantCap = new T.Mesh(
        capGeo,
        new T.MeshStandardMaterial({ color: 0x2a8fb8, roughness: 0.65, side: T.DoubleSide })
      );
      this.bouffantCap.position.set(0, 50.3, -9.9);
      body.add(this.bouffantCap);

      body.add(
        this._tube([[0, 45.0, -4.6], [5.5, 45.8, -3.5], [16.5, 56.0, -5.2], [32.0, 66.0, -5.0]], 0.72, 0x72c8f0, {
          roughness: 0.3,
          transparent: true,
          opacity: 0.9,
        }),
        this._tube([[1.2, 44.8, -4.6], [6.8, 46.2, -4.0], [18.5, 55.5, -5.6], [34.5, 65.5, -5.4]], 0.68, 0x4ca6d4, {
          roughness: 0.34,
          transparent: true,
          opacity: 0.86,
        })
      );

      // 2. Sculpted Continuous Lofted Neck -> Shoulders -> Thorax -> Ribcage (animated with breathing!)
      const upperTorsoGeo = this._buildLoftedAnatomy([
        { y: 42.8, rx: 3.4, rzAnt: 3.3, rzPost: 2.9, cz: -10.8 },
        { y: 38.5, rx: 3.8, rzAnt: 3.6, rzPost: 3.0, cz: -10.9 },
        { y: 34.2, rx: 6.2, rzAnt: 4.3, rzPost: 3.3, cz: -11.2 },
        { y: 31.2, rx: 14.2, rzAnt: 5.4, rzPost: 3.7, cz: -11.4, groove: 0.6 },
        { y: 26.5, rx: 15.6, rzAnt: 6.1, rzPost: 3.9, cz: -11.4, groove: 0.85 },
        { y: 21.0, rx: 14.9, rzAnt: 5.9, rzPost: 3.8, cz: -11.4, groove: 0.7 },
        { y: 15.0, rx: 13.8, rzAnt: 5.5, rzPost: 3.7, cz: -11.4, groove: 0.45 },
        { y: 10.0, rx: 12.6, rzAnt: 5.1, rzPost: 3.6, cz: -11.5, groove: 0.35 },
      ], 32);
      const upperTorso = new T.Mesh(upperTorsoGeo, skin);
      this.chestBreathGroup.add(upperTorso);

      // SCM muscles, clavicles & smooth deltoid shoulder caps
      const larynx = new T.Mesh(new T.SphereGeometry(1.35, 12, 10), skinShade);
      larynx.scale.set(1.0, 1.2, 0.7);
      larynx.position.set(0, 38.6, -7.2);
      body.add(larynx);

      for (const side of [-1, 1]) {
        const scm = new T.Mesh(new T.CapsuleGeometry(0.92, 6.0, 8, 12), skinShade);
        scm.rotation.z = side * 0.24;
        scm.position.set(side * 2.2, 38.2, -8.1);
        const clavicle = new T.Mesh(new T.CapsuleGeometry(0.78, 9.0, 8, 12), skinShade);
        clavicle.rotation.z = Math.PI / 2 - side * 0.14;
        clavicle.position.set(side * 6.8, 32.8, -7.1);
        body.add(scm, clavicle);

        const shoulder = new T.Mesh(new T.SphereGeometry(5.2, 18, 14), skin);
        shoulder.scale.set(1.0, 0.96, 0.78);
        shoulder.position.set(side * 15.2, 28.4, -11.5);
        this.chestBreathGroup.add(shoulder);
      }

      // 3-Lead Anesthesia ECG Electrodes
      const ecgSpecs = [
        [-11.5, 29.0, 0xf2f6fa],
        [11.5, 29.0, 0x26313c],
        [11.2, 10.0, 0xd83b4a],
      ];
      for (const [ex, ey, ecol] of ecgSpecs) {
        const pad = new T.Mesh(
          new T.CylinderGeometry(1.35, 1.35, 0.35, 14),
          new T.MeshStandardMaterial({ color: 0xeaf2f8, roughness: 0.45 })
        );
        pad.rotation.x = Math.PI / 2;
        pad.position.set(ex, ey, -5.85);
        const snap = new T.Mesh(
          new T.SphereGeometry(0.52, 10, 8),
          new T.MeshStandardMaterial({ color: ecol, roughness: 0.3 })
        );
        snap.position.set(ex, ey, -5.55);
        this.chestBreathGroup.add(pad, snap);
      }
      body.add(this.chestBreathGroup);

      // 3. Continuous Lofted Lower Abdomen -> Waist -> Iliac Crest -> Pelvis (morphs cleanly for BMI/Sex/Pregnancy!)
      const lowerTorsoGeo = this._buildLoftedAnatomy([
        { y: 11.2, rx: 12.8, rzAnt: 5.2, rzPost: 3.6, cz: -11.5, groove: 0.3 },
        { y: 5.5, rx: 11.9, rzAnt: 5.1, rzPost: 3.5, cz: -11.5, groove: 0.32 },
        { y: -1.0, rx: 12.5, rzAnt: 5.3, rzPost: 3.6, cz: -11.5, groove: 0.25 },
        { y: -7.5, rx: 13.8, rzAnt: 5.5, rzPost: 3.8, cz: -11.5 },
        { y: -13.5, rx: 14.2, rzAnt: 5.4, rzPost: 3.9, cz: -11.5 },
        { y: -18.5, rx: 12.4, rzAnt: 4.4, rzPost: 3.4, cz: -11.5 },
        { y: -21.2, rx: 4.8, rzAnt: 2.8, rzPost: 2.6, cz: -11.5 },
      ], 32);
      this.abdomenMesh = new T.Mesh(lowerTorsoGeo, skin);
      body.add(this.abdomenMesh);

      const umbilicus = new T.Mesh(new T.SphereGeometry(0.82, 10, 8), skinShade);
      umbilicus.scale.set(1.0, 1.15, 0.35);
      umbilicus.position.set(0, -1.2, -6.25);
      body.add(umbilicus);

      // Gravid 38-week uterus contour (visible on Cesarean Section cases!)
      const gravidGeo = new T.SphereGeometry(11.2, 26, 20);
      gravidGeo.scale(1.05, 1.12, 0.62);
      this.gravidBellyMesh = new T.Mesh(gravidGeo, skin);
      this.gravidBellyMesh.position.set(0, -3.5, -7.8);
      this.gravidBellyMesh.visible = false;
      body.add(this.gravidBellyMesh);

      // Subtle iliac crest / pelvic bone reference group for sex-based morph scaling
      this.pelvisMesh = new T.Group();
      body.add(this.pelvisMesh);

      // 4. Sculpted Continuous Lofted Arms on Padded OR Armboards (+ 5 digits + thumb, NIBP, IV, SpO2)
      for (const side of [-1, 1]) {
        const armGroup = new T.Group();
        armGroup.position.set(side * 15.8, 28.0, -11.4);
        armGroup.rotation.z = side * -0.48;

        const armLoft = this._buildLoftedAnatomy([
          { y: 0.0, rx: 3.4, rzAnt: 3.1, rzPost: 2.8, cz: 0 },
          { y: 6.5, rx: 3.1, rzAnt: 2.9, rzPost: 2.6, cz: 0 },
          { y: 13.0, rx: 2.75, rzAnt: 2.5, rzPost: 2.3, cz: 0.1 },
          { y: 19.0, rx: 2.6, rzAnt: 2.35, rzPost: 2.1, cz: 0.2 },
          { y: 25.0, rx: 2.05, rzAnt: 1.7, rzPost: 1.6, cz: 0.25 },
        ], 20);
        const armMesh = new T.Mesh(armLoft, skin);
        armMesh.rotation.z = side === 1 ? -Math.PI / 2 : Math.PI / 2;
        armGroup.add(armMesh);

        const hand = new T.Mesh(new T.SphereGeometry(2.55, 14, 12), skinShade);
        hand.scale.set(1.35, 0.90, 0.48);
        hand.position.set(side * 27.2, 0, 0.3);
        armGroup.add(hand);

        for (let f = -1.5; f <= 1.5; f += 1) {
          const finger = new T.Mesh(new T.CapsuleGeometry(0.40, 2.35, 6, 8), skinShade);
          finger.rotation.z = Math.PI / 2;
          finger.position.set(side * 30.3, f * 0.88, 0.2);
          armGroup.add(finger);
        }
        const thumb = new T.Mesh(new T.CapsuleGeometry(0.44, 1.85, 6, 8), skinShade);
        thumb.rotation.z = side * 0.72;
        thumb.position.set(side * 28.0, 2.25, 0.25);
        armGroup.add(thumb);

        if (side === -1) {
          const cuff = new T.Mesh(
            new T.CylinderGeometry(3.45, 3.35, 7.2, 20),
            new T.MeshStandardMaterial({ color: 0x1b3f5e, roughness: 0.65 })
          );
          cuff.rotation.z = Math.PI / 2;
          cuff.position.set(-7.5, 0, 0);
          armGroup.add(cuff);
        } else {
          const ivPatch = new T.Mesh(
            new T.BoxGeometry(3.4, 2.6, 0.4),
            new T.MeshStandardMaterial({ color: 0xd9f2ff, transparent: true, opacity: 0.72, roughness: 0.2 })
          );
          ivPatch.position.set(19.5, 0.4, 2.55);
          armGroup.add(ivPatch);

          armGroup.add(
            this._tube([[19.5, 0.4, 2.6], [23.0, 6.5, 4.2], [28.0, 17.0, 5.5]], 0.32, 0x72e6ff, {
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

      // 5. Sculpted Continuous Lofted Lower Limbs (Quadriceps Thigh -> Patella -> Gastrocnemius TED Calf -> Foot)
      const tedMat = new T.MeshStandardMaterial({ color: 0xdbe6ef, roughness: 0.72 });
      for (const side of [-1, 1]) {
        const legGroup = new T.Group();
        const lx = side * 7.2;
        legGroup.position.set(lx, -18.5, -11.4);

        const thighLoft = this._buildLoftedAnatomy([
          { y: 1.5, rx: 5.5, rzAnt: 4.3, rzPost: 3.6, cz: 0 },
          { y: -5.5, rx: 5.4, rzAnt: 4.2, rzPost: 3.5, cz: 0 },
          { y: -13.5, rx: 4.6, rzAnt: 3.6, rzPost: 3.1, cz: 0.1 },
          { y: -20.5, rx: 3.9, rzAnt: 3.1, rzPost: 2.7, cz: 0.2 },
          { y: -23.5, rx: 3.7, rzAnt: 2.9, rzPost: 2.6, cz: 0.15 },
        ], 22);
        legGroup.add(new T.Mesh(thighLoft, skin));

        const calfLoft = this._buildLoftedAnatomy([
          { y: -23.0, rx: 3.75, rzAnt: 2.9, rzPost: 2.6, cz: 0.1 },
          { y: -29.0, rx: 4.1, rzAnt: 3.2, rzPost: 3.1, cz: -0.1 },
          { y: -36.5, rx: 3.1, rzAnt: 2.5, rzPost: 2.3, cz: -0.2 },
          { y: -41.5, rx: 2.55, rzAnt: 2.2, rzPost: 2.0, cz: -0.2 },
        ], 20);
        legGroup.add(new T.Mesh(calfLoft, tedMat));

        const foot = new T.Mesh(new T.SphereGeometry(3.1, 14, 10), tedMat);
        foot.scale.set(0.85, 1.48, 0.72);
        foot.position.set(side * 0.6, -43.5, 0.6);
        legGroup.add(foot);

        if (side === -1) this.rightThighGroup = legGroup;
        body.add(legGroup);
      }

      this.bodyPivot.add(body);
    }

    _buildInternalAnatomy() {
      const T = this.T;
      const g = this.internalGroup;
      const boneMat = new T.MeshStandardMaterial({ color: 0xe6decb, roughness: 0.42, metalness: 0.05 });

      const skull = new T.Mesh(new T.SphereGeometry(5.6, 18, 14), boneMat);
      skull.scale.set(0.9, 1.12, 0.78);
      skull.position.set(0, 49.8, -10.2);
      g.add(skull);

      for (let vy = 39; vy >= -11; vy -= 3.4) {
        const vert = new T.Mesh(new T.CylinderGeometry(1.75, 1.85, 2.2, 12), boneMat);
        vert.position.set(0, vy, -13.2);
        g.add(vert);
      }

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

      const lungMat = new T.MeshStandardMaterial({ color: 0xe38492, roughness: 0.45, transparent: true, opacity: 0.65 });
      for (const side of [-1, 1]) {
        const lung = new T.Mesh(new T.SphereGeometry(6.0, 18, 14), lungMat);
        lung.scale.set(0.86, 1.55, 0.48);
        lung.position.set(side * 6.2, 22.0, -10.8);
        this.internalLungs.push(lung);
        g.add(lung);
      }

      this.internalHeart = new T.Mesh(
        new T.SphereGeometry(4.2, 18, 14),
        new T.MeshStandardMaterial({ color: 0xb82436, roughness: 0.3, emissive: 0x3b0810, emissiveIntensity: 0.35 })
      );
      this.internalHeart.scale.set(0.95, 1.15, 0.68);
      this.internalHeart.position.set(1.8, 20.5, -9.8);
      g.add(this.internalHeart);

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
      const drapeMat = root.OmegaPBR
        ? root.OmegaPBR.createDrapeMaterial(T, this.pbrTextures)
        : new T.MeshStandardMaterial({
            color: 0x0f5174,
            roughness: 0.78,
            metalness: 0.04,
          });
      const iobanMat = new T.MeshBasicMaterial({
        color: 0xd18a2e,
        transparent: true,
        opacity: 0.55,
        side: T.DoubleSide,
      });

      // 4 dynamically positioned fenestrated sterile surgical drape panels around the active surgical anchor!
      this.drapePanels.top = new T.Mesh(new T.BoxGeometry(58, 1, 1.8), drapeMat);
      this.drapePanels.bottom = new T.Mesh(new T.BoxGeometry(58, 1, 1.8), drapeMat);
      this.drapePanels.left = new T.Mesh(new T.BoxGeometry(1, 1, 1.8), drapeMat);
      this.drapePanels.right = new T.Mesh(new T.BoxGeometry(1, 1, 1.8), drapeMat);
      this.drapePanels.iobanFrame = new T.Mesh(new T.RingGeometry(10.5, 12.2, 40), iobanMat);

      g.add(
        this.drapePanels.top,
        this.drapePanels.bottom,
        this.drapePanels.left,
        this.drapePanels.right,
        this.drapePanels.iobanFrame
      );
      this.bodyPivot.add(g);
    }

    _updateDrapesForProcedure(anchor) {
      const halfW = (anchor.winW || 20) * 0.5;
      const halfH = (anchor.winH || 18) * 0.5;
      const zDrape = -4.5;

      const bodyTop = 64;
      const bodyBottom = -66;
      const bodyLeft = -29;
      const bodyRight = 29;

      const winTop = Math.min(bodyTop - 2, anchor.y + halfH);
      const winBottom = Math.max(bodyBottom + 2, anchor.y - halfH);
      const winLeft = Math.max(bodyLeft + 2, anchor.x - halfW);
      const winRight = Math.min(bodyRight - 2, anchor.x + halfW);

      const topH = Math.max(2, bodyTop - winTop);
      this.drapePanels.top.scale.set(1, topH, 1);
      this.drapePanels.top.position.set(0, winTop + topH * 0.5, zDrape);

      const botH = Math.max(2, winBottom - bodyBottom);
      this.drapePanels.bottom.scale.set(1, botH, 1);
      this.drapePanels.bottom.position.set(0, bodyBottom + botH * 0.5, zDrape);

      const midH = Math.max(2, winTop - winBottom);
      const leftW = Math.max(2, winLeft - bodyLeft);
      this.drapePanels.left.scale.set(leftW, midH, 1);
      this.drapePanels.left.position.set(bodyLeft + leftW * 0.5, (winTop + winBottom) * 0.5, zDrape);

      const rightW = Math.max(2, bodyRight - winRight);
      this.drapePanels.right.scale.set(rightW, midH, 1);
      this.drapePanels.right.position.set(winRight + rightW * 0.5, (winTop + winBottom) * 0.5, zDrape);

      this.drapePanels.iobanFrame.position.set(anchor.x, anchor.y, zDrape + 0.98);
      this.drapePanels.iobanFrame.scale.set(halfW / 10.5, halfH / 10.5, 1);
    }

    _buildSiteIndicators() {
      const T = this.T;
      this.prepPatch = new T.Mesh(
        new T.RingGeometry(13.5, 18.0, 44),
        new T.MeshBasicMaterial({ color: 0xb86d24, transparent: true, opacity: 0.34, side: T.DoubleSide })
      );
      this.prepPatch.position.set(0, 0, -5.45);
      this.root.add(this.prepPatch);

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

    applyPatientProfile(sim) {
      const proc = sim?.procedureType || this.currentProc;
      const ageSex = String(sim?.config?.patient?.ageSex || '');
      const isFemale = /F/i.test(ageSex) || proc === 'cesarean';
      const isBariatric = proc === 'gastrectomy';
      const isPregnant = proc === 'cesarean';

      if (this.abdomenMesh) {
        const sx = isBariatric ? 1.24 : isFemale ? 1.04 : 1.08;
        const sz = isBariatric ? 1.28 : 1.0;
        this.abdomenMesh.scale.set(sx, 1.0, sz);
      }
      if (this.pelvisMesh) {
        this.pelvisMesh.scale.set(isFemale ? 1.08 : 0.96, 1.0, 1.0);
      }
      if (this.gravidBellyMesh) {
        this.gravidBellyMesh.visible = isPregnant;
        const postDelivery = Boolean(sim?.neonateDelivered);
        this.gravidBellyMesh.scale.set(1.0, postDelivery ? 0.72 : 1.0, postDelivery ? 0.55 : 1.0);
      }
      if (this.cArmProp) {
        this.cArmProp.visible = proc === 'orthopedics';
      }
      if (this.rightThighGroup) {
        if (proc === 'orthopedics') {
          const varusRad = ((sim?.varusDeg ?? 14) * Math.PI) / 180;
          const shortOffset = ((sim?.shorteningMm ?? 24) / 24) * 2.2;
          this.rightThighGroup.rotation.z = -varusRad * 0.45;
          this.rightThighGroup.position.y = -18.5 + shortOffset;
        } else {
          this.rightThighGroup.rotation.z = 0;
          this.rightThighGroup.position.y = -18.5;
        }
      }
    }

    alignToProcedure(procedureType) {
      this.currentProc = BODY_ANCHORS[procedureType] ? procedureType : 'cholecystectomy';
      const anchor = BODY_ANCHORS[this.currentProc];

      this.bodyPivot.rotation.set(0, 0, anchor.rotZ);
      const cos = Math.cos(anchor.rotZ);
      const sin = Math.sin(anchor.rotZ);
      const rx = anchor.x * cos - anchor.y * sin;
      const ry = anchor.x * sin + anchor.y * cos;
      this.bodyPivot.position.set(-rx, -ry, 0);

      this._updateDrapesForProcedure(anchor);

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

    getBodyCenterWorld() {
      const anchor = BODY_ANCHORS[this.currentProc] || BODY_ANCHORS.cholecystectomy;
      const cos = Math.cos(anchor.rotZ);
      const sin = Math.sin(anchor.rotZ);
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
      this.applyPatientProfile(sim);

      const rr = sim?.vitals?.rr || 14;
      const breathPhase = Math.sin(clock * (rr / 60) * Math.PI * 2);
      this.chestBreathGroup.position.z = breathPhase * 0.42;
      this.chestBreathGroup.scale.set(1 + breathPhase * 0.014, 1, 1 + breathPhase * 0.035);

      if (this.ventBellows) {
        this.ventBellows.scale.y = 0.72 + 0.34 * (0.5 + 0.5 * breathPhase);
      }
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
