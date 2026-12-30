// Three.js 3D Laparoscopic Operating Field Renderer for Omega Virtual OT 6.0
// Renders wet serosal hepatobiliary anatomy, deformable gallbladder under traction,
// fibrofatty Calot's triangle dissection pads, pulsatile cystic artery, CBD danger zone,
// articulated laparoscopic tools, titanium clips, smoke plumes, and blood pooling.
(function (root) {
  'use strict';

  class LaparoscopicScene {
    constructor(canvas) {
      this.canvas = canvas;
      this.showGuides = true;
      this.clock = 0;
      const T = root.THREE;
      if (!T) {
        throw new Error('Three.js r160 is required for LaparoscopicScene');
      }
      this.T = T;
      this.scene = new T.Scene();
      this.scene.background = new T.Color(0x0b070a);
      this.scene.fog = new T.FogExp2(0x140b0e, 0.0045);

      this.camera = new T.PerspectiveCamera(36, 16 / 10, 1, 300);
      this.camera.position.set(0, -4, 78);
      this.camera.lookAt(0, 2, 0);

      this.renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.toneMapping = T.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.12;

      // Laparoscopic xenon headlamp + warm cavity ambient lighting
      this.scopeLight = new T.PointLight(0xfff4e8, 2.8, 160, 1.2);
      this.scopeLight.position.set(0, -2, 62);
      this.keyLight = new T.DirectionalLight(0xffead8, 1.25);
      this.keyLight.position.set(-22, 32, 55);
      this.hemiLight = new T.HemisphereLight(0xffdfe0, 0x3b1a22, 0.9);
      this.scene.add(this.scopeLight, this.keyLight, this.hemiLight);

      // Procedural organic micro-relief texture for wet tissue sheen
      this.tissueBump = this._createTissueTexture();
      this.smokeTexture = this._createSmokeTexture();

      this.anatomyGroup = new T.Group();
      this.dynamicGroup = new T.Group();
      this.guidesGroup = new T.Group();
      this.toolsGroup = new T.Group();
      this.fxGroup = new T.Group();
      this.scene.add(this.anatomyGroup, this.dynamicGroup, this.guidesGroup, this.toolsGroup, this.fxGroup);

      this._buildCavityBackdrop();
      this._buildStaticLiverAndCBD();
      this._buildFxPool();

      this.dissectionMeshes = [];
      this.bedMeshes = [];
      this.clipMeshes = new Map();
      this.lastCaseId = null;

      this.resize();
    }

    _createTissueTexture() {
      const T = this.T;
      const size = 128;
      const data = new Uint8Array(size * size * 4);
      let seed = 1337;
      for (let j = 0; j < size; j++) {
        for (let i = 0; i < size; i++) {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          const n = (seed >>> 24) / 255;
          const wave = 0.5 + 0.5 * Math.sin(i * 0.22 + Math.cos(j * 0.19) * 1.8);
          const v = Math.floor(110 + 90 * wave + 45 * n);
          const k = 4 * (i + j * size);
          data[k] = Math.min(255, v);
          data[k + 1] = Math.min(255, v);
          data[k + 2] = Math.min(255, v);
          data[k + 3] = 255;
        }
      }
      const tex = new T.DataTexture(data, size, size, T.RGBAFormat);
      tex.wrapS = tex.wrapT = T.RepeatWrapping;
      tex.repeat.set(3, 3);
      tex.needsUpdate = true;
      return tex;
    }

    _createSmokeTexture() {
      const T = this.T;
      const c = document.createElement('canvas');
      c.width = c.height = 96;
      const ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(48, 48, 4, 48, 48, 46);
      g.addColorStop(0, 'rgba(235,240,248,0.68)');
      g.addColorStop(0.5, 'rgba(210,220,232,0.32)');
      g.addColorStop(1, 'rgba(180,195,210,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 96, 96);
      return new T.CanvasTexture(c);
    }

    _buildCavityBackdrop() {
      const T = this.T;
      const wall = new T.PlaneGeometry(170, 120, 48, 36);
      const pos = wall.attributes.position;
      const colors = [];
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const r = Math.hypot(x * 0.72, y);
        const fold = Math.sin(r * 0.28 + x * 0.08) * 1.6 + Math.cos(y * 0.22 - x * 0.11) * 0.9;
        pos.setZ(i, -16 + Math.min(8, r * 0.12) + fold);
        const shade = 0.28 + 0.45 * Math.min(1, r / 65);
        colors.push(0.42 * shade, 0.13 * shade, 0.14 * shade);
      }
      wall.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
      wall.computeVertexNormals();
      const mat = new T.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.48,
        metalness: 0.04,
        bumpMap: this.tissueBump,
        bumpScale: 0.35,
      });
      this.scene.add(new T.Mesh(wall, mat));
    }

    _buildStaticLiverAndCBD() {
      const T = this.T;
      // Right hepatic lobe & cystic plate superiorly
      const liverGeo = new T.SphereGeometry(28, 36, 28);
      liverGeo.scale(1.45, 0.72, 0.56);
      const lp = liverGeo.attributes.position;
      for (let i = 0; i < lp.count; i++) {
        const x = lp.getX(i);
        const y = lp.getY(i);
        const z = lp.getZ(i);
        const lobe = 1.4 * Math.sin(x * 0.12) * Math.cos(y * 0.18);
        lp.setXYZ(i, x, y + (x > 5 ? -0.15 * x : 0), z + lobe);
      }
      liverGeo.computeVertexNormals();
      const liverMat = new T.MeshStandardMaterial({
        color: 0x6f1f24,
        roughness: 0.26,
        metalness: 0.06,
        bumpMap: this.tissueBump,
        bumpScale: 0.22,
      });
      const liver = new T.Mesh(liverGeo, liverMat);
      liver.position.set(-14, 24, -9.5);
      this.anatomyGroup.add(liver);

      // Duodenum / hepatoduodenal ligament cushion inferiorly
      const duoGeo = new T.CapsuleGeometry(7.5, 26, 12, 24);
      duoGeo.rotateZ(Math.PI * 0.44);
      const duoMat = new T.MeshStandardMaterial({
        color: 0xb97a74,
        roughness: 0.38,
        bumpMap: this.tissueBump,
        bumpScale: 0.18,
      });
      const duo = new T.Mesh(duoGeo, duoMat);
      duo.position.set(14, -22, -7);
      this.anatomyGroup.add(duo);
    }

    _buildFxPool() {
      const T = this.T;
      // Subhepatic blood pool
      const poolGeo = new T.CircleGeometry(14, 36);
      const poolMat = new T.MeshStandardMaterial({
        color: 0x7c0814,
        roughness: 0.12,
        metalness: 0.18,
        transparent: true,
        opacity: 0,
      });
      this.bloodPoolMesh = new T.Mesh(poolGeo, poolMat);
      this.bloodPoolMesh.position.set(2, -9, -4.5);
      this.fxGroup.add(this.bloodPoolMesh);

      // Bile staining pool (if CBD/duct injured)
      const bileGeo = new T.CircleGeometry(10, 32);
      const bileMat = new T.MeshStandardMaterial({
        color: 0x8ea818,
        roughness: 0.2,
        transparent: true,
        opacity: 0,
      });
      this.bilePoolMesh = new T.Mesh(bileGeo, bileMat);
      this.bilePoolMesh.position.set(7, -6, -4.2);
      this.fxGroup.add(this.bilePoolMesh);

      // Smoke plume sprites
      this.smokeSprites = [];
      for (let i = 0; i < 12; i++) {
        const spMat = new T.SpriteMaterial({
          map: this.smokeTexture,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        });
        const sp = new T.Sprite(spMat);
        sp.position.set((i - 5.5) * 4.5, (i % 3 - 1) * 6, 12 + (i % 4) * 2);
        sp.scale.set(22, 22, 1);
        this.fxGroup.add(sp);
        this.smokeSprites.push(sp);
      }

      // Cautery spark light
      this.sparkLight = new T.PointLight(0xffb84d, 0, 26);
      this.fxGroup.add(this.sparkLight);
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      const width = Math.max(320, Math.floor(rect.width || 800));
      const height = Math.max(200, Math.floor(rect.height || 500));
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(width, height, false);
    }

    /** Convert client pointer (x, y) into surgical plane model mm coordinates */
    screenToModel(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      const nx = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      const ny = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
      const T = this.T;
      const ray = new T.Raycaster();
      ray.setFromCamera(new T.Vector2(nx, ny), this.camera);
      const plane = new T.Plane(new T.Vector3(0, 0, 1), 0);
      const hit = new T.Vector3();
      if (ray.ray.intersectPlane(plane, hit)) {
        return [hit.x, hit.y];
      }
      return [0, 0];
    }

    _clearGroup(group) {
      while (group.children.length > 0) {
        const obj = group.children[0];
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
        group.remove(obj);
      }
    }

    _makeTube(pts, radius, color, options = {}) {
      const T = this.T;
      const vecs = pts.map((p) => new T.Vector3(p[0], p[1], p[2] ?? 0));
      const curve = new T.CatmullRomCurve3(vecs);
      const geo = new T.TubeGeometry(curve, options.segments || 28, radius, options.radial || 12, false);
      const mat = new T.MeshStandardMaterial({
        color,
        roughness: options.roughness ?? 0.3,
        metalness: options.metalness ?? 0.05,
        emissive: options.emissive ?? 0x000000,
        emissiveIntensity: options.emissiveIntensity ?? 0,
        transparent: !!options.transparent,
        opacity: options.opacity ?? 1,
      });
      return new T.Mesh(geo, mat);
    }

    _makeRing(x, y, z, rInner, rOuter, color, opacity = 0.9) {
      const T = this.T;
      const geo = new T.RingGeometry(rInner, rOuter, 40);
      const mat = new T.MeshBasicMaterial({ color, transparent: true, opacity, side: T.DoubleSide });
      const m = new T.Mesh(geo, mat);
      m.position.set(x, y, z);
      return m;
    }

    render(sim, dt = 0.016) {
      this.clock += dt;
      const T = this.T;

      // Update camera from scope tilt & zoom
      const tiltRad = (sim.scopeTilt * Math.PI) / 180;
      const dist = 78 / (sim.scopeZoom || 1);
      this.camera.position.set(Math.sin(tiltRad) * 14, -4 + Math.sin(tiltRad) * 4, dist);
      this.camera.lookAt(0, 2, 0);
      this.scopeLight.intensity = 1.6 + (sim.lampIntensity / 100) * 2.4;

      // Rebuild dynamic anatomical structures smoothly each frame
      this._clearGroup(this.dynamicGroup);
      this._clearGroup(this.guidesGroup);
      this._clearGroup(this.toolsGroup);

      const pulsePhase = Math.sin(this.clock * ((sim.vitals.hr || 74) / 60) * Math.PI * 2);
      this.anatomyGroup.visible = sim.procedureType !== 'appendectomy';
      if (sim.procedureType === 'appendectomy') {
        this._renderAppendectomyField(sim, pulsePhase);
      } else {
        this._renderCholecystectomyField(sim, pulsePhase);
      }

      // 9. Active bleed visual stream + blood/bile/purulent pools + smoke
      if (sim.bleed && !sim.bleed.controlled) {
        const bp = sim.bleed.pos;
        const jetLen = 3.5 + 1.8 * Math.abs(pulsePhase);
        const jet = this._makeTube(
          [
            [bp[0], bp[1], 0.8],
            [bp[0] + 1.4, bp[1] - jetLen * 0.5, 1.6],
            [bp[0] + 2.4, bp[1] - jetLen, -2.5],
          ],
          sim.bleed.source === 'cystic_artery' || sim.bleed.source === 'appendiceal_artery' ? 0.55 : 0.35,
          0xdf1528,
          { emissive: 0x6b040c, emissiveIntensity: 0.7 }
        );
        this.dynamicGroup.add(jet);
        this.guidesGroup.add(this._makeRing(bp[0], bp[1], 3.0, 2.6, 3.3, 0xff3b4e, 0.95));
      }

      const poolRatio = Math.min(1, sim.poolMl / 80);
      this.bloodPoolMesh.material.opacity = poolRatio * 0.82;
      this.bloodPoolMesh.scale.setScalar(0.35 + 0.85 * poolRatio);

      const secondPool = sim.procedureType === 'appendectomy' ? Math.min(1, (sim.purulentMl || 0) / 55) : Math.min(1, sim.bilePool || 0);
      this.bilePoolMesh.material.color.setHex(sim.procedureType === 'appendectomy' ? 0xc7be68 : 0x8ea818);
      this.bilePoolMesh.material.opacity = Math.min(0.75, secondPool);
      this.bilePoolMesh.scale.setScalar(0.4 + 0.75 * secondPool);

      for (let i = 0; i < this.smokeSprites.length; i++) {
        const sp = this.smokeSprites[i];
        sp.material.opacity = sim.smoke * (0.28 + 0.14 * Math.sin(this.clock * 1.4 + i));
        sp.position.y = ((this.clock * 3.2 + i * 5) % 34) - 14;
      }

      // 10. Articulated Laparoscopic Instruments (Left Grasper + Right Working Tool)
      this._renderLeftGrasper(sim.leftTip, sim.leftGrasping);
      this._renderRightTool(sim.rightTip, sim.rightTool, sim.rightActive, sim.jawAngle);

      // Cautery spark glow
      if (sim.rightActive && sim.rightTool === 'hook') {
        this.sparkLight.position.set(sim.rightTip[0], sim.rightTip[1], 4);
        this.sparkLight.intensity = 2.6 + Math.random() * 1.8;
      } else {
        this.sparkLight.intensity = 0;
      }

      this.renderer.render(this.scene, this.camera);
    }

    _renderAppendectomyField(sim, pulsePhase) {
      const T = this.T;
      const tip = sim.appendixTipPosition;
      const base = sim.anatomy.appendixBase;
      const perf = sim.caseId === 'perforated_appendicitis';

      // 1. Cecum (haustrated warm pink pouch inferior-left) + terminal ileum
      const cecumGeo = new T.SphereGeometry(12.5, 28, 22);
      cecumGeo.scale(1.18, 0.92, 0.75);
      const cecumMat = new T.MeshStandardMaterial({
        color: 0xc97b74,
        roughness: 0.34,
        metalness: 0.04,
        bumpMap: this.tissueBump,
        bumpScale: 0.24,
      });
      const cecum = new T.Mesh(cecumGeo, cecumMat);
      cecum.position.set(-13.5, -14.5, -2.5);
      this.dynamicGroup.add(cecum);

      // Terminal ileum entering medially
      this.dynamicGroup.add(
        this._makeTube([[-4, -15, -3], [6, -17, -4.5], [16, -20, -6]], 3.4, 0xc37670, { roughness: 0.36 })
      );

      // 2. Right Ureter & Iliac Vessels (posterior-right danger corridor)
      const uPts = sim.anatomy.ureter.map((p) => [p[0], p[1], -3.2]);
      this.dynamicGroup.add(
        this._makeTube(uPts, 1.15, sim.ureterInjury ? 0xd93838 : 0xe3d7b4, {
          roughness: 0.3,
          emissive: sim.ureterHeat > 0.12 ? 0xff4422 : 0x000000,
          emissiveIntensity: sim.ureterHeat * 1.4,
        })
      );
      if (this.showGuides || sim.ureterHeat > 0.08) {
        this.guidesGroup.add(
          this._makeTube(uPts, sim.config.ureterDangerRadius, sim.ureterHeat > 0.15 ? 0xff4242 : 0xff9b54, {
            transparent: true,
            opacity: sim.ureterHeat > 0.15 ? 0.34 : 0.13,
            roughness: 0.9,
          })
        );
      }

      // 3. Vermiform Appendix (rises from cecal base to tip; divides cleanly; hides when bagged)
      const appColor = perf ? 0x8f2d38 : 0xb54b52;
      const midPt = [(base[0] + tip[0]) * 0.5 + 1.2, (base[1] + tip[1]) * 0.5, 1.2];
      if (!sim.metrics.appendixDivided) {
        this.dynamicGroup.add(
          this._makeTube([[base[0], base[1], 0.4], midPt, [tip[0], tip[1], 2.0]], perf ? 2.1 : 1.7, appColor, { roughness: 0.24 })
        );
        const cap = new T.Mesh(
          new T.SphereGeometry(perf ? 2.3 : 1.8, 18, 14),
          new T.MeshStandardMaterial({ color: perf ? 0x621e28 : appColor, roughness: 0.24 })
        );
        cap.position.set(tip[0], tip[1], 2.0);
        this.dynamicGroup.add(cap);
      } else {
        const div = sim.anatomy.divisionSite.pos;
        // Ligated cecal stump remains intact
        this.dynamicGroup.add(
          this._makeTube([[base[0], base[1], 0.4], [div[0] - 0.3, div[1] - 1.1, 0.5]], 1.65, 0xb86666, { roughness: 0.28 })
        );
        if (!sim.specimenBagged) {
          this.dynamicGroup.add(
            this._makeTube([[div[0] + 0.3, div[1] + 1.8, 1.2], [tip[0], tip[1], 2.6]], perf ? 2.0 : 1.65, appColor, { roughness: 0.24 })
          );
        }
      }

      // 4. Appendiceal Artery & Mesoappendix
      const aa = sim.anatomy.appendicealArtery;
      const aaRad = 0.62 + 0.05 * pulsePhase;
      if (!sim.anatomy.arteryTarget.divided) {
        this.dynamicGroup.add(
          this._makeTube([[aa[0][0], aa[0][1], -0.4], [aa[1][0], aa[1][1], 0.4], [tip[0] + 3.2, tip[1] - 3.5, 1.0]], aaRad, 0xc82432, { roughness: 0.22 })
        );
      } else {
        const ap = sim.anatomy.arteryTarget.pos;
        this.dynamicGroup.add(
          this._makeTube([[aa[0][0], aa[0][1], -0.4], [ap[0] + 1.2, ap[1] - 1.0, 0.1]], aaRad, 0xc82432)
        );
      }

      // 5. Mesoappendix & retrocecal dissection pads (dissolve as cleared)
      for (const site of sim.anatomy.dissectionSites) {
        if (site.cleared) continue;
        const remain = 1 - site.progress;
        const geo = new T.IcosahedronGeometry(3.5 * (0.4 + 0.6 * remain), 2);
        geo.scale(1.15, 0.85, 0.45);
        const mat = new T.MeshStandardMaterial({
          color: site.layer === 'peritoneum' ? 0xd99b88 : 0xe4c472,
          roughness: 0.5,
          transparent: true,
          opacity: 0.55 + 0.35 * remain,
        });
        const pad = new T.Mesh(geo, mat);
        pad.position.set(site.pos[0], site.pos[1], 1.2);
        this.dynamicGroup.add(pad);
        if (this.showGuides && sim.phase === 'mesoappendix') {
          this.guidesGroup.add(this._makeRing(site.pos[0], site.pos[1], 2.5, 2.2, 2.75, 0x62f2d8, 0.88));
        }
      }

      // 6. Appendiceal Artery Clip & Division Guide
      const aaTarget = sim.anatomy.arteryTarget;
      if (aaTarget.controlled) {
        const clip = new T.Mesh(
          new T.BoxGeometry(0.65, 2.4, 0.85),
          new T.MeshStandardMaterial({ color: 0xe6f0fa, metalness: 0.88, roughness: 0.18 })
        );
        clip.position.set(aaTarget.pos[0], aaTarget.pos[1], 0.9);
        clip.rotation.z = (aaTarget.targetAngle * Math.PI) / 180;
        this.dynamicGroup.add(clip);
      }
      if (this.showGuides && sim.phase === 'mesoappendix') {
        if (!aaTarget.controlled) {
          this.guidesGroup.add(this._makeRing(aaTarget.pos[0], aaTarget.pos[1], 2.5, 1.5, 2.0, 0xff7e88, 0.92));
        } else if (!aaTarget.divided) {
          this.guidesGroup.add(this._makeRing(aaTarget.pos[0], aaTarget.pos[1], 2.6, 1.7, 2.2, 0xffc857, 0.95));
        }
      }

      // 7. 2+1 Base Ligatures (Endoloops / Clips) & Division Guide
      for (const lig of sim.anatomy.baseLigatures) {
        if (lig.seated) {
          const loop = new T.Mesh(
            new T.TorusGeometry(1.9, 0.28, 12, 28),
            new T.MeshStandardMaterial({ color: 0x7ef2ff, metalness: 0.35, roughness: 0.25 })
          );
          loop.position.set(lig.pos[0], lig.pos[1], 0.6);
          loop.rotation.x = Math.PI / 2;
          loop.rotation.y = (lig.targetAngle * Math.PI) / 180;
          this.dynamicGroup.add(loop);
        } else if (this.showGuides && sim.phase === 'base_ligation') {
          this.guidesGroup.add(this._makeRing(lig.pos[0], lig.pos[1], 2.5, 1.5, 2.0, 0x7df0c4, 0.92));
        }
      }
      if (this.showGuides && sim.phase === 'division' && !sim.anatomy.divisionSite.divided) {
        const d = sim.anatomy.divisionSite.pos;
        this.guidesGroup.add(this._makeRing(d[0], d[1], 2.7, 1.8, 2.35, 0xffc857, 0.95));
      }

      // 8. Retraction Goal
      if (this.showGuides && (sim.phase === 'exposure' || !sim.tractionOptimal)) {
        const rg = sim.retractGoal;
        this.guidesGroup.add(this._makeRing(rg[0], rg[1], 2.6, 3.2, 3.85, sim.tractionOptimal ? 0x5ef2d6 : 0x58c7ff, 0.85));
      }
    }

    _renderCholecystectomyField(sim, pulsePhase) {
      const T = this.T;
      const hp = sim.hartmannPosition;
      const inflamed = sim.caseId === 'acute_cholecystitis';

      // 1. Common Bile Duct (CBD) + hepatic duct
      const cbdPts = sim.anatomy.cbd.map((p) => [p[0], p[1], -1.2]);
      const cbdMesh = this._makeTube(cbdPts, 1.85, sim.cbdInjury ? 0xb59c24 : 0x5c8c58, {
        roughness: 0.28,
        emissive: sim.cbdHeat > 0.12 ? 0xff4422 : 0x000000,
        emissiveIntensity: sim.cbdHeat * 1.4,
      });
      this.dynamicGroup.add(cbdMesh);

      // CBD thermal/mechanical danger halo when guides enabled or heated
      if (this.showGuides || sim.cbdHeat > 0.08) {
        const halo = this._makeTube(cbdPts, sim.config.cbdDangerRadius, sim.cbdHeat > 0.15 ? 0xff4242 : 0xff9b54, {
          transparent: true,
          opacity: sim.cbdHeat > 0.15 ? 0.34 : 0.12,
          roughness: 0.9,
        });
        this.guidesGroup.add(halo);
      }

      // 2. Gallbladder (fundus -> body -> Hartmann's pouch) as a smooth organic LatheGeometry sac
      const bedClearedRatio = sim.metrics.bedCleared / Math.max(1, sim.metrics.bedTotal);
      const gbLift = bedClearedRatio * 5.5;
      const fundusVec = new T.Vector3(-23 - gbLift * 0.4, 17 + gbLift * 0.4, 3.6 + gbLift * 0.4);
      const neckVec = new T.Vector3(hp[0], hp[1], 2.2);
      const gbAxis = new T.Vector3().subVectors(neckVec, fundusVec);
      const gbLen = Math.max(12, gbAxis.length());
      const profile = [];
      const steps = 24;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps; // 0 = fundus dome (-y), 1 = infundibulum/neck (+y)
        const dome = Math.sin(Math.PI * Math.pow(u, 0.78));
        const pear = 0.72 + 0.52 * (1 - u);
        const r = Math.max(0.02, (5.8 * dome * pear) * (inflamed ? 1.16 : 1.0));
        profile.push(new T.Vector2(r, (u - 0.5) * gbLen));
      }
      const gbGeo = new T.LatheGeometry(profile, 36);
      gbGeo.computeVertexNormals();
      const gbMat = new T.MeshStandardMaterial({
        color: inflamed ? 0x9b4d3c : 0x4f845b,
        roughness: 0.22,
        metalness: 0.05,
        side: T.DoubleSide,
        bumpMap: this.tissueBump,
        bumpScale: 0.14,
      });
      const gbMesh = new T.Mesh(gbGeo, gbMat);
      gbMesh.position.copy(fundusVec).addScaledVector(gbAxis, 0.5);
      gbMesh.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), gbAxis.clone().normalize());
      this.dynamicGroup.add(gbMesh);

      // 3. Cystic Duct (connects Hartmann's pouch to CBD; splits cleanly when divided)
      const cd = sim.anatomy.cysticDuct;
      const cdStart = [hp[0] + 2.5, hp[1] - 1.5, 0.2];
      if (!sim.metrics.ductDivided) {
        const cdPts = [cdStart, [cd[1][0], cd[1][1], -0.2], [cd[2][0], cd[2][1], -1.0]];
        this.dynamicGroup.add(this._makeTube(cdPts, 1.15, 0x74a667, { roughness: 0.28 }));
      } else {
        const div = sim.anatomy.divisionSites.cystic_duct.pos;
        this.dynamicGroup.add(
          this._makeTube([cdStart, [div[0] - 1.8, div[1] + 0.9, 0.1]], 1.15, 0x74a667),
          this._makeTube([[div[0] + 1.8, div[1] - 0.8, -0.4], [cd[2][0], cd[2][1], -1.0]], 1.15, 0x74a667)
        );
      }

      // 4. Cystic Artery (pulsatile crimson vessel; splits cleanly when divided)
      const ca = sim.anatomy.cysticArtery;
      const caRadius = 0.72 + 0.06 * pulsePhase;
      const caStart = [hp[0] + 3.8, hp[1] + 3.2, 0.5];
      if (!sim.metrics.arteryDivided) {
        const caPts = [caStart, [ca[1][0], ca[1][1], 0.2], [ca[2][0], ca[2][1], -0.8]];
        this.dynamicGroup.add(this._makeTube(caPts, caRadius, 0xc82432, { roughness: 0.22 }));
      } else {
        const div = sim.anatomy.divisionSites.cystic_artery.pos;
        this.dynamicGroup.add(
          this._makeTube([caStart, [div[0] - 1.6, div[1] + 0.8, 0.3]], caRadius, 0xc82432),
          this._makeTube([[div[0] + 1.7, div[1] - 0.6, -0.3], [ca[2][0], ca[2][1], -0.8]], caRadius, 0xc82432)
        );
      }

      // 5. Hepatocystic Triangle Fibrofatty Peritoneum Pads (shrink & peel back as dissected!)
      for (const site of sim.anatomy.dissectionSites) {
        if (site.cleared) continue;
        const remain = 1 - site.progress;
        const radius = (site.layer === 'plate' ? 4.0 : 3.4) * (0.4 + 0.6 * remain);
        const geo = new T.IcosahedronGeometry(radius, 2);
        geo.scale(1.15, 0.82, 0.48);
        const mat = new T.MeshStandardMaterial({
          color: site.layer === 'plate' ? 0xd08d72 : site.layer === 'posterior' ? 0xd9b36c : 0xe5c87b,
          roughness: 0.52,
          transparent: true,
          opacity: 0.55 + 0.35 * remain,
        });
        const pad = new T.Mesh(geo, mat);
        pad.position.set(site.pos[0], site.pos[1], site.layer === 'posterior' ? -0.6 : 1.4);
        this.dynamicGroup.add(pad);

        if (this.showGuides && (sim.phase === 'calot_dissection' || sim.phase === 'cvs_verification')) {
          const ring = this._makeRing(site.pos[0], site.pos[1], 2.5, 2.3, 2.8, 0x62f2d8, 0.85);
          this.guidesGroup.add(ring);
        }
      }

      // 6. Liver Bed Fibrous Attachments (during bed_hemostasis)
      for (const site of sim.anatomy.bedSites) {
        if (site.cleared) continue;
        const remain = 1 - site.progress;
        const band = this._makeTube(
          [
            [site.pos[0], site.pos[1] - 2.2, 1.0],
            [site.pos[0] + 0.6, site.pos[1] + 2.4, -0.8],
          ],
          0.55 * remain + 0.15,
          0xd69b84,
          { transparent: true, opacity: 0.8 }
        );
        this.dynamicGroup.add(band);
        if (this.showGuides && sim.phase === 'bed_hemostasis') {
          this.guidesGroup.add(this._makeRing(site.pos[0], site.pos[1], 2.6, 2.2, 2.75, 0xffbe55, 0.9));
        }
      }

      // 7. Titanium Clips (rendered physically on clipped targets + guide rings when in clip_divide)
      for (const structure of ['cystic_artery', 'cystic_duct']) {
        for (const target of sim.anatomy.clipTargets[structure]) {
          if (target.clipped) {
            const clipGeo = new T.BoxGeometry(0.65, 2.5, 0.85);
            const clipMat = new T.MeshStandardMaterial({ color: 0xe6f0fa, metalness: 0.88, roughness: 0.18 });
            const clip = new T.Mesh(clipGeo, clipMat);
            clip.position.set(target.pos[0], target.pos[1], 0.8);
            clip.rotation.z = (target.targetAngle * Math.PI) / 180;
            this.dynamicGroup.add(clip);
          } else if (this.showGuides && sim.phase === 'clip_divide') {
            const col = structure === 'cystic_artery' ? 0xff7e88 : 0x7df0c4;
            this.guidesGroup.add(this._makeRing(target.pos[0], target.pos[1], 2.4, 1.4, 1.85, col, 0.92));
          }
        }
        // Division site guide once all 3 clips on that structure are seated
        const div = sim.anatomy.divisionSites[structure];
        const allClipped = sim.anatomy.clipTargets[structure].every((c) => c.clipped);
        if (this.showGuides && sim.phase === 'clip_divide' && allClipped && !div.divided) {
          this.guidesGroup.add(this._makeRing(div.pos[0], div.pos[1], 2.6, 1.7, 2.25, 0xffc857, 0.95));
        }
      }

      // 8. Retraction guide during exposure
      if (this.showGuides && (sim.phase === 'exposure' || !sim.tractionOptimal)) {
        const rg = sim.retractGoal;
        this.guidesGroup.add(this._makeRing(rg[0], rg[1], 2.6, 3.2, 3.85, sim.tractionOptimal ? 0x5ef2d6 : 0x58c7ff, 0.85));
      }
    }

    _renderLeftGrasper(tip, grasping) {
      const port = [-48, -28, 22];
      const wrist = [tip[0] - 4.2, tip[1] - 2.6, 4.4];
      this.toolsGroup.add(
        this._makeTube([port, wrist], 0.95, 0x5c7285, { metalness: 0.75, roughness: 0.28 }),
        this._makeTube([wrist, [tip[0] - 2.4, tip[1] - 1.4, 3.2]], 1.05, 0x4de6c8, { roughness: 0.4 })
      );
      const spread = grasping ? 0.35 : 1.35;
      for (const s of [-1, 1]) {
        this.toolsGroup.add(
          this._makeTube(
            [
              [tip[0] - 2.4, tip[1] - 1.4, 3.2],
              [tip[0], tip[1] + s * spread, 2.2],
            ],
            0.34,
            0xd7e6f2,
            { metalness: 0.85, roughness: 0.2 }
          )
        );
      }
    }

    _renderRightTool(tip, toolId, active, jawAngle) {
      const T = this.T;
      const port = [48, -28, 22];
      const wrist = [tip[0] + 4.4, tip[1] - 2.8, 4.6];
      const collarColors = {
        dissector: 0x62e5cf,
        hook: 0xffb347,
        clipper: 0x89c2ff,
        shears: 0xff8fa3,
        suction: 0x4fd1ff,
        pad: 0xf4f7fb,
      };
      this.toolsGroup.add(
        this._makeTube([port, wrist], 0.95, 0x687e91, { metalness: 0.78, roughness: 0.25 }),
        this._makeTube([wrist, [tip[0] + 2.6, tip[1] - 1.6, 3.4]], 1.08, collarColors[toolId] || 0x89c2ff, {
          roughness: 0.35,
        })
      );

      if (toolId === 'hook') {
        const hookTip = this._makeTube(
          [
            [tip[0] + 2.6, tip[1] - 1.6, 3.4],
            [tip[0] + 0.4, tip[1] - 0.3, 2.2],
            [tip[0] - 0.9, tip[1] + 0.9, 2.0],
          ],
          0.32,
          active ? 0xffe08a : 0xdce7f0,
          { metalness: 0.85, roughness: 0.18, emissive: active ? 0xff9d2e : 0x000000, emissiveIntensity: active ? 1.8 : 0 }
        );
        this.toolsGroup.add(hookTip);
      } else if (toolId === 'clipper') {
        const rad = (jawAngle * Math.PI) / 180;
        const dx = Math.cos(rad) * 1.6;
        const dy = Math.sin(rad) * 1.6;
        for (const s of [-1, 1]) {
          this.toolsGroup.add(
            this._makeTube(
              [
                [tip[0] + 2.6, tip[1] - 1.6, 3.4],
                [tip[0] + s * (-dy * 0.45), tip[1] + s * (dx * 0.45), 2.3],
              ],
              0.38,
              0xc9dff0,
              { metalness: 0.88, roughness: 0.18 }
            )
          );
        }
        // Loaded titanium clip preview + angle orientation bar
        const clip = new T.Mesh(
          new T.BoxGeometry(0.45, 2.2, 0.55),
          new T.MeshStandardMaterial({ color: 0xffffff, metalness: 0.9, roughness: 0.15 })
        );
        clip.position.set(tip[0], tip[1], 2.3);
        clip.rotation.z = rad;
        this.toolsGroup.add(clip);
      } else if (toolId === 'suction') {
        this.toolsGroup.add(
          this._makeTube(
            [
              [tip[0] + 2.6, tip[1] - 1.6, 3.4],
              [tip[0], tip[1], 2.0],
            ],
            0.68,
            active ? 0x76e4ff : 0xb8d4e3,
            { metalness: 0.75, roughness: 0.22 }
          )
        );
      } else if (toolId === 'pad') {
        const gauze = new T.Mesh(
          new T.BoxGeometry(4.2, 3.2, 1.4),
          new T.MeshStandardMaterial({ color: 0xf4f0ea, roughness: 0.92 })
        );
        gauze.position.set(tip[0], tip[1], 2.1);
        this.toolsGroup.add(gauze);
      } else {
        // Maryland Dissector or Laparoscopic Shears
        const spread = toolId === 'shears' ? (active ? 0.1 : 1.15) : active ? 1.4 : 0.45;
        for (const s of [-1, 1]) {
          this.toolsGroup.add(
            this._makeTube(
              [
                [tip[0] + 2.6, tip[1] - 1.6, 3.4],
                [tip[0], tip[1] + s * spread, 2.2],
              ],
              0.3,
              0xdce8f2,
              { metalness: 0.88, roughness: 0.16 }
            )
          );
        }
      }
    }
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { LaparoscopicScene };
  } else {
    root.OmegaScene = { LaparoscopicScene };
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
