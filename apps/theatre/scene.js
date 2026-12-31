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
      this.cameraMode = 'full_body'; // 'full_body' | 'operate'
      this.bodyMode = 'full'; // 'full' | 'translucent' | 'draped'
      this.orbitYaw = 0;
      this.orbitPitch = 0;
      this.instrumentDepthMm = 0; // -10 (shallow) .. +12 (deep plunge)
      this.fulcrumEnabled = false;
      this._matCache = new Map();
      this.clock = 0;
      const T = root.THREE;
      if (!T) {
        throw new Error('Three.js r160 is required for LaparoscopicScene');
      }
      this.T = T;
      this.scene = new T.Scene();
      this.scene.background = new T.Color(0x061018);
      this.scene.fog = new T.FogExp2(0x061018, 0.00095);

      this.camera = new T.PerspectiveCamera(38, 16 / 10, 1, 620);
      this.camera.position.set(0, -14, 195);
      this.camera.lookAt(0, 0, -10);

      this.renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      if (T.SRGBColorSpace) this.renderer.outputColorSpace = T.SRGBColorSpace;
      this.renderer.toneMapping = T.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.12;
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = T.PCFSoftShadowMap;

      // Procedural Photorealistic Operating Room PBR Texture Library & PMREM IBL Environment Map
      this.photoPbrEnabled = true;
      this.pbrTextures = root.OmegaPBR ? root.OmegaPBR.createPBRTextures(T) : null;
      this.envMap = root.OmegaPBR ? root.OmegaPBR.createOREnvironmentMap(T, this.renderer) : null;
      if (this.envMap) this.scene.environment = this.envMap;

      // Overhead OR dual surgical scialytic LED lamps + endoscopic xenon headlamp + rim contour + cavity bounce
      this.scopeLight = new T.PointLight(0xfff5ea, 2.5, 250, 1.0);
      this.scopeLight.position.set(0, -2, 76);
      this.keyLight = new T.DirectionalLight(0xfff2e4, 1.52);
      this.keyLight.position.set(-26, 36, 118);
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.width = 1024;
      this.keyLight.shadow.mapSize.height = 1024;
      this.keyLight.shadow.camera.near = 20;
      this.keyLight.shadow.camera.far = 260;
      this.keyLight.shadow.camera.left = -90;
      this.keyLight.shadow.camera.right = 90;
      this.keyLight.shadow.camera.top = 90;
      this.keyLight.shadow.camera.bottom = -90;
      this.keyLight.shadow.bias = -0.0006;
      this.orFillLight = new T.DirectionalLight(0xd4eeff, 0.72);
      this.orFillLight.position.set(34, -26, 130);
      this.rimLight = new T.DirectionalLight(0x9bd6ff, 0.55);
      this.rimLight.position.set(0, 68, -28);
      this.hemiLight = new T.HemisphereLight(0xeef6ff, 0x2a181c, 0.86);
      this.scene.add(this.scopeLight, this.keyLight, this.orFillLight, this.rimLight, this.hemiLight);

      // Procedural organic micro-relief texture for wet tissue sheen
      this.tissueBump = this.pbrTextures?.visceraBump || this._createTissueTexture();
      this.smokeTexture = this._createSmokeTexture();

      // Full-Body 3D Supine Patient & Operating Room Table Rig (always present behind/around operative site!)
      this.bodyRig = root.OmegaBody3D ? new root.OmegaBody3D.FullBodyPatientRig(T, this.tissueBump, this.pbrTextures) : null;
      if (this.bodyRig) {
        this.scene.add(this.bodyRig.root);
      }

      this.operativeGroup = new T.Group();
      this.anatomyGroup = new T.Group();
      this.dynamicGroup = new T.Group();
      this.guidesGroup = new T.Group();
      this.toolsGroup = new T.Group();
      this.fxGroup = new T.Group();
      this._geoCache = new Map();
      this.deformableMode = false;
      this.deformableField = root.OmegaDeformable
        ? new root.OmegaDeformable.DeformableTissueField({ cols: 36, rows: 28, width: 42, height: 30, baseZ: -0.6 })
        : null;
      this.deformableGroup = this.deformableField ? this.deformableField.createThreeObjects(T, this.tissueBump, this.pbrTextures) : new T.Group();
      this.deformableGroup.visible = false;
      this.volumeMeshMode = false;
      this.volumeMeshSummary = null;
      this.volumeMeshGroup = new T.Group();
      this.volumeMeshGroup.visible = false;
      this.perfMonitor = root.OmegaXRHaptics ? new root.OmegaXRHaptics.PerfMonitor() : null;

      this.operativeGroup.add(
        this.anatomyGroup,
        this.dynamicGroup,
        this.deformableGroup,
        this.volumeMeshGroup,
        this.guidesGroup,
        this.toolsGroup,
        this.fxGroup
      );
      this.scene.add(this.operativeGroup);

      this._buildCavityBackdrop();
      this._buildStaticLiverAndCBD();
      this._buildFxPool();

      this.dissectionMeshes = [];
      this.bedMeshes = [];
      this.clipMeshes = new Map();
      this.lastCaseId = null;

      this.resize();
    }

    setPhotoPbr(enabled) {
      this.photoPbrEnabled = Boolean(enabled);
      this.scene.environment = this.photoPbrEnabled ? this.envMap : null;
      this.renderer.shadowMap.enabled = this.photoPbrEnabled;
      this.keyLight.castShadow = this.photoPbrEnabled;
      this.renderer.toneMappingExposure = this.photoPbrEnabled ? 1.12 : 1.05;
    }

    setCameraMode(mode) {
      this.cameraMode = mode === 'full_body' ? 'full_body' : 'operate';
    }

    setBodyMode(mode) {
      this.bodyMode = ['full', 'translucent', 'draped'].includes(mode) ? mode : 'full';
      if (this.bodyRig) this.bodyRig.applyMode(this.bodyMode);
    }

    setDeformableMode(flag) {
      this.deformableMode = Boolean(flag);
      if (this.deformableMode) {
        this.volumeMeshMode = false;
        this.volumeMeshGroup.visible = false;
      }
      if (this.deformableMode && this.cameraMode === 'full_body') {
        this.cameraMode = 'operate';
      }
    }

    setVolumeMeshMode(flag) {
      this.volumeMeshMode = Boolean(flag);
      if (this.volumeMeshMode) {
        this.deformableMode = false;
        this.deformableGroup.visible = false;
        if (this.cameraMode === 'full_body') this.cameraMode = 'operate';
      }
      this.volumeMeshGroup.visible = this.volumeMeshMode && this.volumeMeshGroup.children.length > 0;
    }

    buildPatientVolumeMesh(volume, presetKey = 'auto') {
      if (!root.OmegaVolume3D || !volume?.ok) {
        return { ok: false, error: '3D Volume reconstruction engine or volume unavailable.' };
      }
      this._clearGroup(this.volumeMeshGroup);
      const res = root.OmegaVolume3D.buildThreeVolumeMesh(
        this.T,
        volume,
        { preset: presetKey, scale: 28, smoothPasses: 2 },
        this.pbrTextures
      );
      if (!res.ok) {
        this.volumeMeshSummary = null;
        return res;
      }
      this.volumeMeshGroup.add(res.group);
      this.volumeMeshSummary = {
        ...res.summary,
        modality: volume.modality || 'CT',
        studyDescription: volume.studyDescription || '',
        dims: `${volume.cols}×${volume.rows}×${volume.depth}`,
      };
      this.volumeMeshGroup.visible = this.volumeMeshMode;
      return { ok: true, summary: this.volumeMeshSummary };
    }

    getVolumeMeshSummary() {
      return this.volumeMeshSummary;
    }

    resetDeformableTissue() {
      if (this.deformableField) {
        this.deformableField.reset();
        this.deformableField.syncThreeObjects(this.T);
      }
    }

    addDeformableSuture(x0, y0, x1, y1) {
      if (!this.deformableField) return { ok: false };
      const res = this.deformableField.addSuture(x0, y0, x1, y1);
      if (res.ok) {
        this.deformableField.step(0.016);
        this.deformableField.syncThreeObjects(this.T);
      }
      return res;
    }

    getDeformableMetrics() {
      return this.deformableField ? this.deformableField.getMetrics() : null;
    }

    getPerfSnapshot() {
      return this.perfMonitor ? this.perfMonitor.snapshot() : null;
    }

    adjustOrbit(dYaw, dPitch) {
      this.orbitYaw = Math.max(-1.25, Math.min(1.25, this.orbitYaw + dYaw));
      this.orbitPitch = Math.max(-0.85, Math.min(0.85, this.orbitPitch + dPitch));
    }

    resetOrbit() {
      this.orbitYaw = 0;
      this.orbitPitch = 0;
    }

    setInstrumentDepth(mm) {
      this.instrumentDepthMm = Math.max(-10, Math.min(12, Number(mm) || 0));
    }

    setFulcrumEnabled(flag) {
      this.fulcrumEnabled = Boolean(flag);
    }

    isNearActiveSite(clientX, clientY) {
      const [x, y] = this.screenToModel(clientX, clientY);
      return Math.hypot(x, y) <= 22;
    }

    _getCachedMat(key, factory) {
      if (this._matCache.has(key)) return this._matCache.get(key);
      const mat = factory();
      mat.__cached = true;
      this._matCache.set(key, mat);
      return mat;
    }

    _getCachedGeo(key, factory) {
      if (this._geoCache.has(key)) return this._geoCache.get(key);
      const geo = factory();
      geo.__cached = true;
      this._geoCache.set(key, geo);
      return geo;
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
      // Recessed circular surgical cavity backdrop (wet glistening serosal peritoneum!)
      const wall = new T.CircleGeometry(21.5, 48);
      const mat = root.OmegaPBR
        ? root.OmegaPBR.createWetOrganMaterial(T, this.pbrTextures, 0x45151b, {
            roughness: 0.42,
            clearcoat: 0.72,
            clearcoatRoughness: 0.16,
            bumpScale: 0.30,
          })
        : new T.MeshStandardMaterial({
            color: 0x3b1318,
            roughness: 0.54,
            metalness: 0.04,
            bumpMap: this.tissueBump,
            bumpScale: 0.28,
          });
      this.cavityBackdropMesh = new T.Mesh(wall, mat);
      this.cavityBackdropMesh.position.set(0, 0, -5.6);
      this.cavityBackdropMesh.receiveShadow = true;
      this.operativeGroup.add(this.cavityBackdropMesh);
    }

    _buildStaticLiverAndCBD() {
      const T = this.T;
      // Right hepatic lobe & cystic plate superiorly (glistening Glisson's capsule!)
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
      const liverMat = root.OmegaPBR
        ? root.OmegaPBR.createWetOrganMaterial(T, this.pbrTextures, 0x731d22, {
            roughness: 0.22,
            clearcoat: 0.96,
            clearcoatRoughness: 0.08,
            bumpScale: 0.24,
            envMapIntensity: 1.55,
          })
        : new T.MeshStandardMaterial({
            color: 0x6f1f24,
            roughness: 0.26,
            metalness: 0.06,
            bumpMap: this.tissueBump,
            bumpScale: 0.22,
          });
      const liver = new T.Mesh(liverGeo, liverMat);
      liver.position.set(-14, 24, -9.5);
      liver.castShadow = true;
      liver.receiveShadow = true;
      this.anatomyGroup.add(liver);

      // Duodenum / hepatoduodenal ligament cushion inferiorly
      const duoGeo = new T.CapsuleGeometry(7.5, 26, 12, 24);
      duoGeo.rotateZ(Math.PI * 0.44);
      const duoMat = root.OmegaPBR
        ? root.OmegaPBR.createWetOrganMaterial(T, this.pbrTextures, 0xc27f78, {
            roughness: 0.30,
            clearcoat: 0.85,
            clearcoatRoughness: 0.12,
            bumpScale: 0.20,
          })
        : new T.MeshStandardMaterial({
            color: 0xb97a74,
            roughness: 0.38,
            bumpMap: this.tissueBump,
            bumpScale: 0.18,
          });
      const duo = new T.Mesh(duoGeo, duoMat);
      duo.position.set(14, -22, -7);
      duo.receiveShadow = true;
      this.anatomyGroup.add(duo);
    }

    _buildFxPool() {
      const T = this.T;
      // Subhepatic mirror-wet blood pool
      const poolGeo = new T.CircleGeometry(14, 36);
      const poolMat = root.OmegaPBR
        ? root.OmegaPBR.createWetOrganMaterial(T, this.pbrTextures, 0x7a0611, {
            useAlbedoMap: false,
            roughness: 0.06,
            metalness: 0.12,
            clearcoat: 1.0,
            clearcoatRoughness: 0.04,
            envMapIntensity: 1.8,
            transparent: true,
            opacity: 0,
          })
        : new T.MeshStandardMaterial({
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
        roughness: 0.14,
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
        if (typeof obj.traverse === 'function') {
          obj.traverse((child) => {
            if (child.geometry && !child.geometry.__cached) child.geometry.dispose();
            if (child.material) {
              if (Array.isArray(child.material)) child.material.forEach((m) => !m.__cached && m.dispose());
              else if (!child.material.__cached) child.material.dispose();
            }
          });
        } else {
          if (obj.geometry && !obj.geometry.__cached) obj.geometry.dispose();
          if (obj.material) {
            if (Array.isArray(obj.material)) obj.material.forEach((m) => !m.__cached && m.dispose());
            else if (!obj.material.__cached) obj.material.dispose();
          }
        }
        group.remove(obj);
      }
    }

    _makeTube(pts, radius, color, options = {}) {
      const T = this.T;
      const vecs = pts.map((p) => new T.Vector3(p[0], p[1], p[2] ?? 0));
      const curve = new T.CatmullRomCurve3(vecs);
      const geo = new T.TubeGeometry(curve, options.segments || 28, radius, options.radial || 12, false);
      const rgh = options.roughness ?? 0.3;
      const met = options.metalness ?? 0.05;
      const em = options.emissive ?? 0x000000;
      const emi = options.emissiveIntensity ?? 0;
      const tr = !!options.transparent;
      const op = options.opacity ?? 1;
      const key = `std:${color}:${rgh}:${met}:${em}:${emi}:${tr ? 1 : 0}:${op.toFixed(2)}`;
      const mat = this._getCachedMat(
        key,
        () =>
          new T.MeshStandardMaterial({
            color,
            roughness: rgh,
            metalness: met,
            emissive: em,
            emissiveIntensity: emi,
            transparent: tr,
            opacity: op,
          })
      );
      return new T.Mesh(geo, mat);
    }

    _makeRing(x, y, z, rInner, rOuter, color, opacity = 0.9) {
      const T = this.T;
      const gKey = `ringGeo:${rInner.toFixed(2)}:${rOuter.toFixed(2)}`;
      const geo = this._getCachedGeo(gKey, () => new T.RingGeometry(rInner, rOuter, 36));
      const key = `ring:${color}:${opacity.toFixed(2)}`;
      const mat = this._getCachedMat(
        key,
        () => new T.MeshBasicMaterial({ color, transparent: true, opacity, side: T.DoubleSide })
      );
      const m = new T.Mesh(geo, mat);
      m.position.set(x, y, z);
      return m;
    }

    render(sim, dt = 0.016) {
      this.clock += dt;
      const T = this.T;
      const pulsePhase = Math.sin(this.clock * ((sim.vitals.hr || 74) / 60) * Math.PI * 2);
      const isFullBody = this.cameraMode === 'full_body';

      // Update Full-Body Supine Human Patient & OR Table Rig
      if (this.bodyRig) {
        this.bodyRig.update(sim, this.clock, pulsePhase, isFullBody);
      }

      // Keep Full-Body view anatomically pristine during pre-op briefing & Translucent internal-anatomy inspection,
      // and show a compact inset operative window when toggling Full-Body mid-operation
      const hideOpInFullBody = isFullBody && (sim.phase === 'briefing' || this.bodyMode === 'translucent');
      this.operativeGroup.visible = !hideOpInFullBody;
      if (isFullBody) {
        this.operativeGroup.scale.setScalar(0.26);
        this.operativeGroup.position.set(0, 0, -4.6);
      } else {
        this.operativeGroup.scale.setScalar(1.0);
        this.operativeGroup.position.set(0, 0, 0);
      }

      // Update camera from mode, scope tilt, zoom & free 3D spherical orbit (right-drag / Shift+drag)
      const tiltRad = (sim.scopeTilt * Math.PI) / 180;
      const zoom = sim.scopeZoom || 1;
      const yaw = this.orbitYaw + tiltRad * 0.45;
      const pitch = this.orbitPitch;
      if (isFullBody && this.bodyRig) {
        const c = this.bodyRig.getBodyCenterWorld();
        const isHorizontal = Math.abs(c.rotZ) > 0.1;
        const baseDist = isHorizontal ? 154 : 196;
        const dist = baseDist / Math.max(0.55, Math.min(1.65, zoom));
        const ox = Math.sin(yaw) * Math.cos(pitch) * dist;
        const oy = Math.sin(pitch) * dist - 16;
        const oz = Math.cos(yaw) * Math.cos(pitch) * dist;
        this.camera.position.set(c.x + ox, c.y + oy, Math.max(30, oz));
        this.camera.lookAt(c.x, c.y + 1, -10);
      } else {
        const dist = 84 / zoom;
        const ox = Math.sin(yaw * 0.7) * Math.cos(pitch * 0.6) * dist * 0.45;
        const oy = Math.sin(pitch * 0.6) * dist * 0.45 - 4;
        const oz = Math.cos(yaw * 0.7) * Math.cos(pitch * 0.6) * dist;
        this.camera.position.set(ox, oy, Math.max(24, oz));
        this.camera.lookAt(0, 2, 0);
      }
      this.scopeLight.intensity = 1.6 + (sim.lampIntensity / 100) * 2.2;

      // Rebuild dynamic anatomical structures only when the operative window is visible!
      if (hideOpInFullBody) {
        if (this.dynamicGroup.children.length) this._clearGroup(this.dynamicGroup);
        if (this.guidesGroup.children.length) this._clearGroup(this.guidesGroup);
        if (this.toolsGroup.children.length) this._clearGroup(this.toolsGroup);
        this.sparkLight.intensity = 0;
      } else {
        this._clearGroup(this.dynamicGroup);
        this._clearGroup(this.guidesGroup);
        this._clearGroup(this.toolsGroup);

        const useVolumeMesh = this.volumeMeshMode && !isFullBody && this.volumeMeshGroup.children.length > 0;
        const useDeformable = !useVolumeMesh && this.deformableMode && this.deformableField && !isFullBody;
        this.volumeMeshGroup.visible = useVolumeMesh;
        this.deformableGroup.visible = useDeformable;
        this.dynamicGroup.visible = !useDeformable && !useVolumeMesh;

        const isLaparoscopicAbd = !['vascular', 'thoracostomy', 'cricothyroidotomy', 'craniotomy', 'cesarean', 'orthopedics', 'cabg'].includes(sim.procedureType);
        if (this.cavityBackdropMesh) {
          this.cavityBackdropMesh.visible = isLaparoscopicAbd && !isFullBody && !useDeformable && !useVolumeMesh;
        }
        this.anatomyGroup.visible = !isFullBody && !useDeformable && !useVolumeMesh && !['appendectomy', 'vascular', 'hernia', 'thoracostomy', 'gastrectomy', 'cricothyroidotomy', 'colectomy', 'craniotomy', 'cesarean', 'orthopedics', 'cabg'].includes(sim.procedureType);

        if (useVolumeMesh) {
          // Patient-Specific 3D CT/MRI Iso-Surface Reconstruction Mode (full 360° orbit + PBR dual-shell lesion glow!)
          this.volumeMeshGroup.rotation.y = Math.sin(this.clock * 0.28) * 0.14;
        } else if (useDeformable) {
          // Real-time 3D Spring-Mass Deformable Soft-Tissue Mode (vertex indentation, freehand cutting, charring & suturing!)
          if (sim.rightTip) {
            this.deformableField.applyContact(sim.rightTip[0], sim.rightTip[1], this.instrumentDepthMm + 2.5, {
              toolId: sim.rightTool,
              active: sim.rightActive,
              dt,
            });
          }
          this.deformableField.step(dt);
          this.deformableField.syncThreeObjects(T);
          if (this.showGuides) {
            // Subtle anatomical Langer's incision guide bar across the 3D deformable dermal surface
            this.guidesGroup.add(
              this._makeTube([[-15, 0, 1.0], [0, 0, 1.15], [15, 0, 1.0]], 0.14, 0x4de8cf, {
                transparent: true,
                opacity: 0.65,
                segments: 12,
                radial: 6,
              })
            );
          }
        } else if (sim.procedureType === 'appendectomy') {
          this._renderAppendectomyField(sim, pulsePhase);
        } else if (sim.procedureType === 'vascular') {
          this._renderVascularField(sim, pulsePhase);
        } else if (sim.procedureType === 'hernia') {
          this._renderHerniaField(sim, pulsePhase);
        } else if (sim.procedureType === 'thoracostomy') {
          this._renderThoracostomyField(sim, pulsePhase);
        } else if (sim.procedureType === 'gastrectomy') {
          this._renderGastrectomyField(sim, pulsePhase);
        } else if (sim.procedureType === 'cricothyroidotomy') {
          this._renderCricothyroidotomyField(sim, pulsePhase);
        } else if (sim.procedureType === 'colectomy') {
          this._renderColectomyField(sim, pulsePhase);
        } else if (sim.procedureType === 'craniotomy') {
          this._renderCraniotomyField(sim, pulsePhase);
        } else if (sim.procedureType === 'cesarean') {
          this._renderCesareanField(sim, pulsePhase);
        } else if (sim.procedureType === 'orthopedics') {
          this._renderOrthopedicsField(sim, pulsePhase);
        } else if (sim.procedureType === 'cabg') {
          this._renderCabgField(sim, pulsePhase);
        } else {
          this._renderCholecystectomyField(sim, pulsePhase);
        }

        // 9. Active bleed visual stream + blood/bile/purulent pools + smoke
        if (!useDeformable && !useVolumeMesh && sim.bleed && !sim.bleed.controlled) {
          const bp = sim.bleed.pos;
          const jetLen = 3.5 + 1.8 * Math.abs(pulsePhase);
          const arterial = ['cystic_artery', 'appendiceal_artery', 'primary_artery', 'suture_line', 'iliac_vessel', 'intercostal_artery', 'splenic_vessel', 'carotid_vessel', 'mesocolic_vessel', 'uterine_vessel', 'femoral_perforator', 'coronary_vessel'].includes(sim.bleed.source) || sim.procedureType === 'craniotomy';
          const jet = this._makeTube(
            [
              [bp[0], bp[1], 0.8],
              [bp[0] + 1.4, bp[1] - jetLen * 0.5, 1.6],
              [bp[0] + 2.4, bp[1] - jetLen, -2.5],
            ],
            arterial ? 0.62 : 0.35,
            0xdf1528,
            { emissive: 0x6b040c, emissiveIntensity: 0.75 }
          );
          this.dynamicGroup.add(jet);
          this.guidesGroup.add(this._makeRing(bp[0], bp[1], 3.0, 2.6, 3.3, 0xff3b4e, 0.95));
        }

        const poolRatio = useDeformable || useVolumeMesh ? 0 : Math.min(1, sim.poolMl / 80);
        this.bloodPoolMesh.material.opacity = poolRatio * 0.82;
        this.bloodPoolMesh.scale.setScalar(0.35 + 0.85 * poolRatio);

        const secondPool = useDeformable || useVolumeMesh ? 0 : sim.procedureType === 'appendectomy' ? Math.min(1, (sim.purulentMl || 0) / 55) : Math.min(1, sim.bilePool || 0);
        this.bilePoolMesh.material.color.setHex(sim.procedureType === 'appendectomy' ? 0xc7be68 : 0x8ea818);
        this.bilePoolMesh.material.opacity = Math.min(0.75, secondPool);
        this.bilePoolMesh.scale.setScalar(0.4 + 0.75 * secondPool);

        for (let i = 0; i < this.smokeSprites.length; i++) {
          const sp = this.smokeSprites[i];
          sp.material.opacity = useVolumeMesh ? 0 : sim.smoke * (0.28 + 0.14 * Math.sin(this.clock * 1.4 + i));
          sp.position.y = ((this.clock * 3.2 + i * 5) % 34) - 14;
        }

        // 10. Articulated Surgical Instruments (hidden in Full-Body panorama & 3D Scan Reconstruction so anatomy is unobstructed!)
        this.toolsGroup.visible = !isFullBody && !useVolumeMesh;
        if (!isFullBody && !useVolumeMesh) {
          this._renderLeftGrasper(sim.leftTip, sim.leftGrasping);
          this._renderRightTool(sim.rightTip, sim.rightTool, sim.rightActive, sim.jawAngle);
        }

        // Cautery spark glow
        if (!isFullBody && !useVolumeMesh && sim.rightActive && sim.rightTool === 'hook' && (useDeformable || !['vascular', 'thoracostomy', 'cricothyroidotomy', 'craniotomy', 'cesarean', 'orthopedics', 'cabg'].includes(sim.procedureType))) {
          this.sparkLight.position.set(sim.rightTip[0], sim.rightTip[1], 4);
          this.sparkLight.intensity = 2.6 + Math.random() * 1.8;
        } else {
          this.sparkLight.intensity = 0;
        }

        if (root.OmegaPBR && this.photoPbrEnabled) {
          root.OmegaPBR.applyPhotorealismPass(this.operativeGroup, T, this.pbrTextures, true);
        }
      }

      this.renderer.render(this.scene, this.camera);
      if (this.perfMonitor) {
        this.perfMonitor.sample(dt, this.renderer, {
          cachedMaterials: this._matCache.size + (root.OmegaPBR?.getCachedMaterialCount?.() || 0),
          deformableVerts: this.deformableField ? this.deformableField.count : 0,
        });
      }
    }

    _renderCabgField(sim, pulsePhase) {
      const T = this.T;
      // Beating-heart systolic/diastolic epicardial motion (dampened cleanly when Octopus stabilizer is locked!)
      const beatAmp = sim.tractionOptimal ? 0.018 : 0.055;
      const heartScale = 1.0 + pulsePhase * beatAmp;
      const artFrac = sim.anatomy.arteriotomySites.reduce((a, s) => a + s.progress, 0) / Math.max(1, sim.anatomy.arteriotomySites.length);
      const shuntFrac = sim.anatomy.shuntSites.reduce((a, s) => a + s.progress, 0) / Math.max(1, sim.anatomy.shuntSites.length);

      // 1. Recessed Median Sternotomy Pericardial Well & Stainless Steel Sternal Retractor Blades
      const well = new T.Mesh(
        new T.CircleGeometry(21.5, 42),
        new T.MeshStandardMaterial({ color: 0x160910, roughness: 0.82 })
      );
      well.position.set(0, 0, -5.2);
      this.dynamicGroup.add(well);

      for (const sx of [-23, 23]) {
        const blade = new T.Mesh(
          new T.BoxGeometry(3.4, 34, 2.2),
          new T.MeshStandardMaterial({ color: 0xc8d8e6, metalness: 0.85, roughness: 0.22 })
        );
        blade.position.set(sx, 0, -1.6);
        this.dynamicGroup.add(blade);
      }

      // 2. Beating Anterior Cardiac Myocardium (Left & Right Ventricles — front surface sits cleanly at z ≈ -0.64)
      const heartGeo = new T.SphereGeometry(16.5, 32, 24);
      heartGeo.scale(1.08 * heartScale, 1.12 * heartScale, 0.24);
      const heart = new T.Mesh(
        heartGeo,
        new T.MeshStandardMaterial({ color: 0x9e2c38, roughness: 0.34, metalness: 0.06, bumpMap: this.tissueBump, bumpScale: 0.18 })
      );
      heart.position.set(1.0, -0.5, -4.6);
      this.dynamicGroup.add(heart);

      // Epicardial Anterior Interventricular Fat Groove (hugs anterior epicardial surface at z ≈ -0.45)
      const groove = new T.Mesh(
        new T.CapsuleGeometry(3.1, 22, 8, 16),
        new T.MeshStandardMaterial({ color: 0xe6c770, roughness: 0.52, transparent: true, opacity: 0.58 })
      );
      groove.scale.set(1.0, 1.0, 0.22);
      groove.rotation.z = -0.1;
      groove.position.set(0, 0, -0.55);
      this.dynamicGroup.add(groove);

      // 3. Octopus Beating-Heart Suction Tissue Stabilizer Pods flanking mid-LAD (when engaged!)
      if (sim.leftGrasping) {
        const podMat = new T.MeshStandardMaterial({ color: 0x56d8f2, metalness: 0.38, roughness: 0.28, emissive: 0x0b3a4a, emissiveIntensity: 0.35 });
        for (const ox of [-4.2, 4.2]) {
          const pod = new T.Mesh(new T.CapsuleGeometry(0.9, 9.5, 8, 14), podMat);
          pod.position.set(ox, 0.2, 0.65);
          this.dynamicGroup.add(pod);
        }
      }

      // 4. Left Anterior Descending (LAD) Coronary Artery + Focal Proximal Stenotic Plaque
      const ladPts = [[-2.0, 13.5, 0.2], [-1.0, 6.0, 0.65], [0.0, 0.0, 0.8], [1.0, -6.5, 0.65], [2.4, -13.5, 0.1]];
      this.dynamicGroup.add(this._makeTube(ladPts, 1.05 + 0.08 * pulsePhase, 0xe42238, { roughness: 0.2 }));

      // Proximal Calcified Stenotic Plaque Collar
      const plaque = new T.Mesh(
        new T.TorusGeometry(1.25, 0.42, 10, 18),
        new T.MeshStandardMaterial({ color: 0xf4e3a0, roughness: 0.44 })
      );
      plaque.rotation.x = Math.PI / 2;
      plaque.position.set(-1.3, 8.2, 0.78);
      this.dynamicGroup.add(plaque);

      // 1st Diagonal Branch & LV Free Wall Danger Zone (right-lateral) + Phrenic/LIMA Pedicle Danger Zone (superior-left)
      const lv = sim.anatomy.lvFreeWallCenter;
      const phr = sim.anatomy.phrenicPedicleCenter;
      this.dynamicGroup.add(
        this._makeTube([[0.2, 1.5, 0.65], [7.5, -0.5, 0.45], [lv[0], lv[1], 0.1], [18, -5.5, -0.5]], 0.72, sim.lvWallInjury ? 0xff1e38 : 0xc82436),
        this._makeTube([[-17, 16, -0.4], [phr[0], phr[1], 0.1], [-12.5, 2.0, -0.6]], 0.75, sim.phrenicInjury ? 0xff2842 : 0xefe098)
      );
      if (this.showGuides || sim.lvWallInjury) {
        this.guidesGroup.add(this._makeRing(lv[0], lv[1], 1.8, sim.config.lvDangerRadius - 0.5, sim.config.lvDangerRadius, 0xff3b52, sim.lvWallInjury ? 0.92 : 0.48));
      }
      if (this.showGuides || sim.phrenicInjury) {
        this.guidesGroup.add(this._makeRing(phr[0], phr[1], 1.8, sim.config.phrenicDangerRadius - 0.5, sim.config.phrenicDangerRadius, 0xffbe55, sim.phrenicInjury ? 0.92 : 0.48));
      }

      // 5. Pedicled LIMA Arterial Conduit (swings directly into LAD anastomosis once sutures begin!)
      const limaTip = sim.metrics.anastomosisPlaced > 0 || sim.phase === 'ttfm_verify' || sim.phase === 'complete' ? [0.0, 0.4, 1.35] : [-8.5, 4.5, 1.2];
      const limaColor = sim.ttfmVerified ? 0x3ef0a8 : 0xe42c42;
      this.dynamicGroup.add(
        this._makeTube([[-18.0, 15.0, 1.0], [-11.5, 9.5, 1.4], limaTip], 1.12 + 0.14 * pulsePhase, limaColor, {
          roughness: 0.2,
          emissive: sim.ttfmVerified ? 0x106b48 : 0x000000,
          emissiveIntensity: sim.ttfmVerified ? 0.6 : 0,
        })
      );

      // 6. Epicardial Fat Dissection Pads (Phase 2)
      for (const s of sim.anatomy.epicardialSites) {
        if (s.cleared) continue;
        const remain = 1 - s.progress;
        const pad = new T.Mesh(
          new T.IcosahedronGeometry(2.6 * (0.45 + 0.55 * remain), 2),
          new T.MeshStandardMaterial({ color: 0xebd184, roughness: 0.52, transparent: true, opacity: 0.55 + 0.35 * remain })
        );
        pad.scale.set(1.1, 0.9, 0.35);
        pad.position.set(s.pos[0], s.pos[1], 1.25);
        this.dynamicGroup.add(pad);
        if (this.showGuides && sim.phase === 'epicardial_exposure') {
          this.guidesGroup.add(this._makeRing(s.pos[0], s.pos[1], 2.4, 1.9, 2.45, 0x62f2d8, 0.9));
        }
      }

      // 7. LAD Longitudinal Arteriotomy Slit & Intracoronary Shunt (Phases 3-4)
      if (artFrac > 0.2 && sim.metrics.anastomosisPlaced < 6) {
        const slit = new T.Mesh(
          new T.BoxGeometry(0.65, 5.8 * artFrac, 0.5),
          new T.MeshStandardMaterial({ color: 0x2a0408, roughness: 0.15 })
        );
        slit.position.set(0.0, 0.0, 1.35);
        this.dynamicGroup.add(slit);
      }
      if (shuntFrac > 0.3 && sim.metrics.anastomosisPlaced < 6) {
        const shunt = new T.Mesh(
          new T.CylinderGeometry(0.32, 0.32, 5.4, 12),
          new T.MeshStandardMaterial({ color: 0x86e8ff, roughness: 0.2, transparent: true, opacity: 0.85 })
        );
        shunt.position.set(0.0, 0.0, 1.5);
        this.dynamicGroup.add(shunt);
      }

      if (this.showGuides && sim.phase === 'lad_arteriotomy') {
        for (const s of sim.anatomy.arteriotomySites) {
          if (!s.cleared) this.guidesGroup.add(this._makeRing(s.pos[0], s.pos[1], 2.5, 1.8, 2.35, 0xffbe55, 0.92));
        }
      }
      if (this.showGuides && sim.phase === 'shunt_prep') {
        for (const s of sim.anatomy.shuntSites) {
          if (!s.cleared) this.guidesGroup.add(this._makeRing(s.pos[0], s.pos[1], 2.5, 1.8, 2.35, 0x57c8ff, 0.92));
        }
      }

      // 8. 6 Micro 8-0 Prolene Parachute Anastomotic Stitches (bright monofilament cyan-blue)
      for (const site of sim.anatomy.anastomosisSites) {
        if (site.placed) {
          const stitch = new T.Mesh(
            new T.TorusGeometry(0.75, 0.14, 8, 18),
            new T.MeshStandardMaterial({ color: 0x45c8ff, emissive: 0x0b3a66, roughness: 0.2 })
          );
          stitch.position.set(site.pos[0], site.pos[1], 1.75);
          this.dynamicGroup.add(stitch);
        } else if (this.showGuides && sim.phase === 'lima_anastomosis') {
          this.guidesGroup.add(this._makeRing(site.pos[0], site.pos[1], 2.6, 1.35, 1.85, 0x62f2d8, 0.95));
        }
      }

      // Live Green TTFM Doppler Flow Halo once graft patency is verified!
      if (sim.ttfmVerified) {
        this.guidesGroup.add(this._makeRing(0.0, 0.0, 2.4, 3.6 + 0.35 * pulsePhase, 4.3 + 0.35 * pulsePhase, 0x4ef2b8, 0.88));
      }

      if (this.showGuides && !sim.tractionOptimal && (sim.phase === 'epicardial_exposure' || sim.phase === 'lad_arteriotomy')) {
        const rg = sim.retractGoal;
        this.guidesGroup.add(this._makeRing(rg[0], rg[1], 2.6, 2.8, 3.4, 0x58c7ff, 0.85));
      }
    }

    _renderOrthopedicsField(sim, pulsePhase) {
      const T = this.T;
      const fluoro = !!sim.fluoroMode;
      const redFrac = sim.anatomy.reductionSites.reduce((a, s) => a + s.progress, 0) / Math.max(1, sim.anatomy.reductionSites.length);
      const gwFrac = sim.anatomy.guidewireSites.reduce((a, s) => a + s.progress, 0) / Math.max(1, sim.anatomy.guidewireSites.length);
      const reamFrac = sim.anatomy.reamingSites.reduce((a, s) => a + s.progress, 0) / Math.max(1, sim.anatomy.reamingSites.length);
      const disp = 1 - redFrac; // 1 = shortened/varus displaced; 0 = anatomically reduced

      // 1. Circular C-Arm Image Intensifier Backdrop (only in Live C-Arm X-Ray mode; otherwise full human leg & body show through!)
      if (fluoro) {
        const intensifier = new T.Mesh(
          new T.CircleGeometry(24.5, 48),
          new T.MeshStandardMaterial({ color: 0x050a10, roughness: 0.88 })
        );
        intensifier.position.set(0, 0, -5.0);
        this.dynamicGroup.add(intensifier);
      }

      // Soft-tissue thigh envelope (semi-translucent radiograph shadow in C-Arm mode)
      const thighGeo = new T.CapsuleGeometry(13.5, 42, 12, 24);
      const thigh = new T.Mesh(
        thighGeo,
        new T.MeshStandardMaterial({
          color: fluoro ? 0x1c2c3c : 0x994a48,
          roughness: fluoro ? 0.9 : 0.56,
          transparent: true,
          opacity: fluoro ? 0.28 : 0.62,
          depthWrite: false,
        })
      );
      thigh.rotation.z = Math.PI / 2;
      thigh.position.set(0, 0, -3.6);
      thigh.renderOrder = 1;
      this.dynamicGroup.add(thigh);

      // C-Arm Circular Collimator Ring when Live Fluoroscopy is active
      if (fluoro) {
        this.guidesGroup.add(this._makeRing(0, 0, 2.8, 20.6, 21.3, 0x62f2d8, 0.72));
      }

      // 2. Proximal Femur Fragment (Femoral Head, Neck, Greater Trochanter & Proximal Shaft)
      const boneColor = fluoro ? 0xd8ebff : 0xe9e1ce;
      const boneMat = new T.MeshStandardMaterial({
        color: boneColor,
        roughness: fluoro ? 0.24 : 0.44,
        emissive: fluoro ? 0x456b8a : 0x000000,
        emissiveIntensity: fluoro ? 0.65 : 0,
        transparent: fluoro,
        opacity: fluoro ? 0.42 : 1.0,
        depthWrite: !fluoro,
      });

      const proxShiftY = disp * 1.6;
      const proxTilt = disp * 0.14;
      const proxGroup = new T.Group();
      proxGroup.position.set(-8.5 + disp * 0.8, proxShiftY, -0.8);
      proxGroup.rotation.z = proxTilt;

      const head = new T.Mesh(new T.SphereGeometry(3.5, 22, 18), boneMat);
      head.position.set(-10.2, 4.8, 0);
      head.renderOrder = 2;
      const neck = this._makeTube([[-9.8, 4.4, 0], [-5.2, 1.4, 0]], 2.1, boneColor, {
        roughness: 0.4,
        transparent: fluoro,
        opacity: fluoro ? 0.42 : 1.0,
        depthWrite: !fluoro,
      });
      neck.renderOrder = 2;
      const trochanter = new T.Mesh(new T.SphereGeometry(3.2, 18, 14), boneMat);
      trochanter.scale.set(1.15, 0.95, 0.9);
      trochanter.position.set(-4.8, 0.8, 0);
      trochanter.renderOrder = 2;
      const proxShaft = new T.Mesh(new T.CylinderGeometry(2.55, 2.45, 13.5, 20), boneMat);
      proxShaft.rotation.z = Math.PI / 2;
      proxShaft.position.set(1.8, 0, 0);
      proxShaft.renderOrder = 2;
      proxGroup.add(head, neck, trochanter, proxShaft);
      this.dynamicGroup.add(proxGroup);

      // 3. Distal Femur Fragment (Distal Diaphysis + Femoral Condyles — slides into anatomic alignment as reduced!)
      const distGroup = new T.Group();
      distGroup.position.set(8.5 - disp * 1.4, -disp * 2.2, -0.8);
      distGroup.rotation.z = -disp * 0.16;

      const distShaft = new T.Mesh(new T.CylinderGeometry(2.45, 2.65, 14.5, 20), boneMat);
      distShaft.rotation.z = Math.PI / 2;
      distShaft.position.set(-1.6, 0, 0);
      distShaft.renderOrder = 2;
      const condyleUp = new T.Mesh(new T.SphereGeometry(3.2, 18, 14), boneMat);
      condyleUp.position.set(6.2, 1.6, 0);
      condyleUp.renderOrder = 2;
      const condyleDn = new T.Mesh(new T.SphereGeometry(3.2, 18, 14), boneMat);
      condyleDn.position.set(6.2, -1.6, 0);
      condyleDn.renderOrder = 2;
      distGroup.add(distShaft, condyleUp, condyleDn);
      this.dynamicGroup.add(distGroup);

      // Fracture Gap Hematoma (shrinks to thin cortical line once reduced!)
      if (disp > 0.08) {
        const gap = new T.Mesh(
          new T.BoxGeometry(1.4 * disp + 0.35, 6.2, 3.2),
          new T.MeshStandardMaterial({ color: fluoro ? 0x09131c : 0x5c0c18, roughness: 0.4, transparent: true, opacity: 0.85 })
        );
        gap.position.set(0, 0, -0.4);
        this.dynamicGroup.add(gap);
      }

      // 4. Medial Femoral Neurovascular Bundle (Inferior Red/Yellow Danger Zone) & Posterior Sciatic Nerve (Superior)
      const nv = sim.anatomy.femoralVascularCenter;
      const sc = sim.anatomy.sciaticNerveCenter;
      this.dynamicGroup.add(
        this._makeTube([[-22, nv[1], -1.6], [nv[0], nv[1], -1.2], [22, nv[1], -1.6]], 1.2 + 0.14 * pulsePhase, sim.femoralVascularInjury ? 0xff1c36 : fluoro ? 0x623a44 : 0xd22238, { roughness: 0.24 }),
        this._makeTube([[-22, sc[1], -1.8], [sc[0], sc[1], -1.4], [18, sc[1] + 0.8, -1.8]], 1.0, sim.sciaticCortexInjury ? 0xff2842 : fluoro ? 0x5e5a40 : 0xead488, { roughness: 0.35 })
      );
      if (this.showGuides || sim.femoralVascularInjury) {
        this.guidesGroup.add(this._makeRing(nv[0], nv[1], 1.8, sim.config.vascularDangerRadius - 0.5, sim.config.vascularDangerRadius, 0xff3b52, sim.femoralVascularInjury ? 0.92 : 0.45));
      }
      if (this.showGuides || sim.sciaticCortexInjury) {
        this.guidesGroup.add(this._makeRing(sc[0], sc[1], 1.8, sim.config.sciaticDangerRadius - 0.5, sim.config.sciaticDangerRadius, 0xffbe55, sim.sciaticCortexInjury ? 0.92 : 0.45));
      }

      // 5. Ball-Tip Intramedullary Guidewire (advances along central canal in Phase 3)
      if (gwFrac > 0.05 && sim.phase !== 'nail_interlock' && sim.phase !== 'fluoro_verify' && sim.phase !== 'complete') {
        const endX = -12.5 + gwFrac * 24.5;
        this.dynamicGroup.add(
          this._makeTube([[-14.5, 0.4, 0.6], [endX, 0.0, 0.6]], 0.35, 0x76f5de, { metalness: 0.9, roughness: 0.14, emissive: fluoro ? 0x3ef0d0 : 0x104a40 })
        );
        const ball = new T.Mesh(
          new T.SphereGeometry(0.65, 14, 12),
          new T.MeshStandardMaterial({ color: 0xaafcf0, metalness: 0.9, roughness: 0.12 })
        );
        ball.position.set(endX, 0.0, 0.6);
        this.dynamicGroup.add(ball);
      }

      // 6. Titanium Intramedullary Nail (appears once reaming completes / during interlocking & final C-Arm!)
      if (reamFrac >= 0.99 || sim.phase === 'nail_interlock' || sim.phase === 'fluoro_verify' || sim.phase === 'complete') {
        const nail = new T.Mesh(
          new T.CylinderGeometry(1.15, 1.05, 25.0, 20),
          new T.MeshStandardMaterial({
            color: fluoro ? 0xffffff : 0xbdd4e8,
            metalness: fluoro ? 0.3 : 0.88,
            roughness: 0.16,
            emissive: fluoro ? 0x8ad6ff : 0x142838,
            emissiveIntensity: fluoro ? 0.75 : 0.25,
          })
        );
        nail.rotation.z = Math.PI / 2;
        nail.position.set(-0.6, 0.0, 0.65);
        this.dynamicGroup.add(nail);
      }

      // 7. Phase Guide Targets (Reduction, Guidewire, Reaming, 4 Interlocking Bolts)
      if (this.showGuides && sim.phase === 'fracture_reduction') {
        for (const s of sim.anatomy.reductionSites) {
          if (!s.cleared) this.guidesGroup.add(this._makeRing(s.pos[0], s.pos[1], 2.5, 2.0, 2.6, 0x62f2d8, 0.9));
        }
      }
      if (this.showGuides && sim.phase === 'entry_guidewire') {
        for (const s of sim.anatomy.guidewireSites) {
          if (!s.cleared) this.guidesGroup.add(this._makeRing(s.pos[0], s.pos[1], 2.5, 1.9, 2.5, 0xffbe55, 0.92));
        }
      }
      if (this.showGuides && sim.phase === 'canal_reaming') {
        for (const s of sim.anatomy.reamingSites) {
          if (!s.cleared) this.guidesGroup.add(this._makeRing(s.pos[0], s.pos[1], 2.5, 2.0, 2.6, 0x57c8ff, 0.92));
        }
      }
      for (const bolt of sim.anatomy.interlockSites) {
        if (bolt.placed) {
          const screw = new T.Mesh(
            new T.CylinderGeometry(0.45, 0.45, 4.4, 14),
            new T.MeshStandardMaterial({
              color: fluoro ? 0xffffff : 0x72f0dc,
              metalness: 0.85,
              roughness: 0.16,
              emissive: fluoro ? 0x65f2d6 : 0x0b3a34,
              emissiveIntensity: fluoro ? 0.8 : 0.35,
            })
          );
          screw.position.set(bolt.pos[0], bolt.pos[1], 1.35);
          this.dynamicGroup.add(screw);
        } else if (this.showGuides && sim.phase === 'nail_interlock') {
          this.guidesGroup.add(this._makeRing(bolt.pos[0], bolt.pos[1], 2.6, 1.5, 2.1, 0x62f2d8, 0.95));
        }
      }

      if (this.showGuides && !sim.tractionOptimal && (sim.phase === 'fracture_reduction' || sim.phase === 'entry_guidewire')) {
        const rg = sim.retractGoal;
        this.guidesGroup.add(this._makeRing(rg[0], rg[1], 2.6, 2.8, 3.4, 0x58c7ff, 0.85));
      }
    }

    _renderCesareanField(sim, pulsePhase) {
      const T = this.T;
      const hystFrac = sim.anatomy.hysterotomySites.reduce((a, s) => a + s.progress, 0) / Math.max(1, sim.anatomy.hysterotomySites.length);
      const flapFrac = sim.anatomy.bladderFlapSites.reduce((a, s) => a + s.progress, 0) / Math.max(1, sim.anatomy.bladderFlapSites.length);
      const uterusScale = sim.uterineToneFirm ? 0.76 : sim.neonateDelivered ? 0.88 : 1.0;

      // 1. Recessed Pfannenstiel Pelvic Surgical Cavity & Retracted Abdominal Wall Ring
      const cavity = new T.Mesh(
        new T.CircleGeometry(21.0, 42),
        new T.MeshStandardMaterial({ color: 0x260c14, roughness: 0.78 })
      );
      cavity.position.set(0, 0, -4.6);
      this.dynamicGroup.add(cavity);

      const pfannenstiel = new T.Mesh(
        new T.TorusGeometry(20.5, 3.2, 16, 42),
        new T.MeshStandardMaterial({ color: 0xc88d7c, roughness: 0.5, bumpMap: this.tissueBump, bumpScale: 0.18 })
      );
      pfannenstiel.scale.set(1.18, 0.88, 1);
      pfannenstiel.position.set(0, 0, -1.6);
      this.dynamicGroup.add(pfannenstiel);

      // 2. Gravid / Postpartum Uterus (smooth myometrial dome; contracts firmer & smaller after delivery + Oxytocin!)
      const utGeo = new T.SphereGeometry(14.8 * uterusScale, 32, 24);
      utGeo.scale(1.15, 0.96, 0.42);
      const utColor = sim.uterineToneFirm ? 0xb84c5c : sim.bleed && !sim.bleed.controlled ? 0x8e2438 : 0xc65a6b;
      const uterus = new T.Mesh(
        utGeo,
        new T.MeshStandardMaterial({ color: utColor, roughness: 0.3, metalness: 0.05, bumpMap: this.tissueBump, bumpScale: 0.16 })
      );
      uterus.position.set(0, 3.5, -2.2);
      this.dynamicGroup.add(uterus);

      // 3. Bilateral Uterine Artery Pedicles (pulsatile crimson lateral vascular bundles)
      for (const center of [sim.anatomy.leftUterineCenter, sim.anatomy.rightUterineCenter]) {
        const sx = Math.sign(center[0]);
        this.dynamicGroup.add(
          this._makeTube(
            [
              [center[0] + sx * 1.2, -13.5, -1.8],
              [center[0], center[1], -1.0],
              [center[0] - sx * 1.5, 11.5, -1.6],
            ],
            1.15 + 0.14 * pulsePhase,
            sim.uterineArteryInjury ? 0xff1e38 : 0xd22238,
            { roughness: 0.22 }
          )
        );
        if (this.showGuides || sim.uterineArteryInjury) {
          this.guidesGroup.add(
            this._makeRing(center[0], center[1], 1.8, sim.config.arteryDangerRadius - 0.5, sim.config.arteryDangerRadius, 0xff3b52, sim.uterineArteryInjury ? 0.92 : 0.42)
          );
        }
      }

      // 4. Urinary Bladder Dome inferiorly (shifts slightly inferiorly as bladder flap is reflected!)
      const blad = sim.anatomy.bladderCenter;
      const bladGeo = new T.SphereGeometry(5.6, 22, 16);
      bladGeo.scale(1.45, 0.72, 0.45);
      const bladder = new T.Mesh(
        bladGeo,
        new T.MeshStandardMaterial({ color: sim.bladderInjury ? 0xd93848 : 0xd99e7e, roughness: 0.36 })
      );
      bladder.position.set(blad[0], blad[1] - flapFrac * 1.4, -1.2);
      this.dynamicGroup.add(bladder);
      if (this.showGuides || sim.bladderInjury) {
        this.guidesGroup.add(
          this._makeRing(blad[0], blad[1], 1.8, sim.config.bladderDangerRadius - 0.5, sim.config.bladderDangerRadius, sim.bladderInjury ? 0xff2842 : 0x5ca8ff, sim.bladderInjury ? 0.92 : 0.45)
        );
      }

      // 5. Vesicouterine Peritoneal Bladder Flap Pads (Phase 2 — clear as Metzenbaum sweeps bladder down!)
      for (const site of sim.anatomy.bladderFlapSites) {
        if (site.cleared) continue;
        const remain = 1 - site.progress;
        const padGeo = new T.IcosahedronGeometry(3.4 * (0.45 + 0.55 * remain), 2);
        padGeo.scale(1.3, 0.65, 0.32);
        const pad = new T.Mesh(
          padGeo,
          new T.MeshStandardMaterial({ color: 0xe6c8b8, roughness: 0.45, transparent: true, opacity: 0.55 + 0.36 * remain })
        );
        pad.position.set(site.pos[0], site.pos[1], -0.4);
        this.dynamicGroup.add(pad);
        if (this.showGuides && sim.phase === 'abdominal_bladder_flap') {
          this.guidesGroup.add(this._makeRing(site.pos[0], site.pos[1], 2.2, 1.8, 2.35, 0x62f2d8, 0.92));
        }
      }

      // 6. Kerr Low-Transverse Hysterotomy Smile Opening (expands dynamically as opened, closes cleanly with 0-Vicryl!)
      const closedFrac = sim.metrics.closurePlaced / Math.max(1, sim.metrics.closureTotal);
      if (hystFrac > 0.1) {
        const openingWidth = Math.max(0.35, (1 - closedFrac * 0.82) * 1.45 * hystFrac);
        this.dynamicGroup.add(
          this._makeTube(
            [
              [-6.8, -0.5, -0.55],
              [-2.2, -1.7, -0.45],
              [2.2, -1.7, -0.45],
              [6.8, -0.5, -0.55],
            ],
            openingWidth,
            closedFrac >= 1 ? 0x9c3244 : 0x3b0812,
            { roughness: 0.4 }
          )
        );
      }
      for (const site of sim.anatomy.hysterotomySites) {
        if (site.cleared) continue;
        if (this.showGuides && sim.phase === 'kerr_hysterotomy') {
          this.guidesGroup.add(this._makeRing(site.pos[0], site.pos[1], 2.2, 1.7, 2.25, 0xffbe55, 0.95));
        }
      }

      // 7. Placental Cotyledons / Cavity Sweep Lobes (visible during delivery_cord after neonate delivered)
      if (sim.neonateDelivered) {
        for (const site of sim.anatomy.placentaSites) {
          if (site.cleared) continue;
          const remain = 1 - site.progress;
          const pGeo = new T.SphereGeometry(3.5 * (0.4 + 0.6 * remain), 18, 14);
          pGeo.scale(1.15, 0.85, 0.42);
          const pMesh = new T.Mesh(
            pGeo,
            new T.MeshStandardMaterial({ color: 0x7a1a28, roughness: 0.25, transparent: true, opacity: 0.65 + 0.32 * remain })
          );
          pMesh.position.set(site.pos[0], site.pos[1], -0.4);
          this.dynamicGroup.add(pMesh);
          if (this.showGuides && sim.phase === 'delivery_cord') {
            this.guidesGroup.add(this._makeRing(site.pos[0], site.pos[1], 2.2, 1.8, 2.35, 0x58c7ff, 0.92));
          }
        }
      }

      // 8. 0-Vicryl Running-Locking Hysterotomy Closure Sutures (Phase 5)
      for (const site of sim.anatomy.closureSites) {
        if (site.placed) {
          const stitch = new T.Mesh(
            new T.TorusGeometry(1.05, 0.22, 10, 20),
            new T.MeshStandardMaterial({ color: 0x8a7bff, roughness: 0.28, metalness: 0.14 })
          );
          stitch.position.set(site.pos[0], site.pos[1], 0.1);
          this.dynamicGroup.add(stitch);
        } else if (this.showGuides && sim.phase === 'hysterotomy_closure') {
          this.guidesGroup.add(this._makeRing(site.pos[0], site.pos[1], 2.3, 1.5, 2.05, 0x62f2d8, 0.95));
        }
      }

      // 9. Doyen Bladder Blade Retraction Goal
      if (this.showGuides && (sim.phase === 'abdominal_bladder_flap' || !sim.tractionOptimal)) {
        const rg = sim.retractGoal;
        this.guidesGroup.add(this._makeRing(rg[0], rg[1], 2.5, 3.0, 3.6, sim.tractionOptimal ? 0x5ef2d6 : 0x58c7ff, 0.85));
      }
    }

    _renderCraniotomyField(sim, pulsePhase) {
      const T = this.T;
      const burrFrac = sim.anatomy.burrSites.reduce((a, s) => a + s.progress, 0) / Math.max(1, sim.anatomy.burrSites.length);
      const clotFrac = sim.anatomy.clotSites.reduce((a, s) => a + s.progress, 0) / Math.max(1, sim.anatomy.clotSites.length);
      const icpPulse = 0.08 * pulsePhase * (sim.icpMmHg > 22 ? 0.3 : 1.0);

      // 1. Recessed Neurosurgical Sterile Window & Retracted Temporal Scalp Margin
      const drape = new T.Mesh(
        new T.CircleGeometry(20.0, 42),
        new T.MeshStandardMaterial({ color: 0x0e3346, roughness: 0.78 })
      );
      drape.position.set(0, 0, -4.6);
      this.dynamicGroup.add(drape);

      const scalpRing = new T.Mesh(
        new T.TorusGeometry(19.5, 3.6, 16, 40),
        new T.MeshStandardMaterial({ color: 0xc28a74, roughness: 0.52, bumpMap: this.tissueBump, bumpScale: 0.2 })
      );
      scalpRing.position.set(0, 0, -1.8);
      this.dynamicGroup.add(scalpRing);

      // 2. Pearlescent Dura Mater Bed deep inside craniotomy (visible once burr hole opens & clot evacuates)
      const dura = new T.Mesh(
        new T.CircleGeometry(13.5, 36),
        new T.MeshStandardMaterial({
          color: sim.decompressionVerified ? 0xe4e2f0 : 0xd5cfe0,
          roughness: 0.28,
          metalness: 0.05,
        })
      );
      dura.position.set(0, 0, -2.5 + icpPulse);
      this.dynamicGroup.add(dura);

      // 3. Ivory Cranial Vault / Pterion Calvarium (with dynamic craniotomy opening!)
      const craniotomyRadius = burrFrac > 0.05 ? 2.4 + 6.8 * burrFrac : 0.01;
      const skullOuter = new T.Mesh(
        new T.RingGeometry(craniotomyRadius, 18.2, 40),
        new T.MeshStandardMaterial({
          color: 0xe8dec9,
          roughness: 0.38,
          metalness: 0.04,
          side: T.DoubleSide,
        })
      );
      skullOuter.position.set(0, 0, -1.2);
      this.dynamicGroup.add(skullOuter);

      // Beveled diploic bone margin ring once craniotomy opens
      if (burrFrac > 0.15) {
        const boneRim = new T.Mesh(
          new T.TorusGeometry(craniotomyRadius + 0.35, 0.55, 10, 36),
          new T.MeshStandardMaterial({ color: 0xc99c8e, roughness: 0.45 })
        );
        boneRim.position.set(0, 0, -1.1);
        this.dynamicGroup.add(boneRim);
      }

      // Linear temporal skull fracture line crossing the pterion (visible before full craniotomy widening)
      if (burrFrac < 0.85) {
        this.dynamicGroup.add(
          this._makeTube(
            [
              [-9.5, 6.2, -0.95],
              [-2.2, 1.8, -0.92],
              [1.2, -0.8, -0.92],
              [7.5, -5.2, -0.95],
            ],
            0.24,
            0x6a141c,
            { roughness: 0.6 }
          )
        );
      }

      // 4. Superior Sagittal Sinus & Venous Lakes Danger Zone (superior-left)
      const sss = sim.anatomy.sinusCenter;
      this.dynamicGroup.add(
        this._makeTube(
          [
            [sss[0] - 8, sss[1] + 5, -0.6],
            [sss[0], sss[1], -0.4],
            [sss[0] + 9, sss[1] - 4, -0.6],
          ],
          1.75,
          sim.sinusInjury ? 0xff1e38 : 0x2c5fb8,
          { roughness: 0.25 }
        )
      );
      if (this.showGuides || sim.sinusInjury) {
        this.guidesGroup.add(
          this._makeRing(sss[0], sss[1], 1.8, sim.config.sinusDangerRadius - 0.5, sim.config.sinusDangerRadius, sim.sinusInjury ? 0xff2842 : 0x5ca8ff, sim.sinusInjury ? 0.92 : 0.45)
        );
      }

      // 5. Temporal Cortex Plunge Hazard Margin (inferior-right)
      const ctxP = sim.anatomy.cortexCenter;
      if (this.showGuides || sim.corticalPlunge) {
        this.guidesGroup.add(
          this._makeRing(ctxP[0], ctxP[1], 1.8, sim.config.cortexDangerRadius - 0.5, sim.config.cortexDangerRadius, 0xff4c62, sim.corticalPlunge ? 0.92 : 0.42)
        );
      }

      // 6. Pericranium / Temporalis Muscle Exposure Pads (Phase 2 — clear as Periosteal Elevator strips pterion)
      for (const site of sim.anatomy.exposureSites) {
        if (site.cleared) continue;
        const remain = 1 - site.progress;
        const padGeo = new T.IcosahedronGeometry(3.8 * (0.45 + 0.55 * remain), 2);
        padGeo.scale(1.2, 0.9, 0.38);
        const pad = new T.Mesh(
          padGeo,
          new T.MeshStandardMaterial({ color: 0xb85852, roughness: 0.55, transparent: true, opacity: 0.58 + 0.36 * remain })
        );
        pad.position.set(site.pos[0], site.pos[1], -0.4);
        this.dynamicGroup.add(pad);
        if (this.showGuides && sim.phase === 'scalp_exposure') {
          this.guidesGroup.add(this._makeRing(site.pos[0], site.pos[1], 2.2, 1.9, 2.45, 0x62f2d8, 0.92));
        }
      }

      // 7. Perforator Burr Hole Drill Guides (Phase 3)
      for (const site of sim.anatomy.burrSites) {
        if (site.cleared) continue;
        if (this.showGuides && sim.phase === 'burr_craniotomy') {
          this.guidesGroup.add(this._makeRing(site.pos[0], site.pos[1], 2.2, 1.7, 2.25, 0xffbe55, 0.95));
        }
      }

      // 8. Tense Dark-Red Biconvex Epidural Hematoma Clot Lobes (visible after burr hole opens; shrink as aspirated!)
      if (burrFrac > 0.25) {
        for (const site of sim.anatomy.clotSites) {
          if (site.cleared) continue;
          const remain = 1 - site.progress;
          const clotGeo = new T.SphereGeometry(3.9 * (0.38 + 0.62 * remain), 20, 14);
          clotGeo.scale(1.15, 0.95, 0.42);
          const clotMesh = new T.Mesh(
            clotGeo,
            new T.MeshStandardMaterial({
              color: 0x640e18,
              roughness: 0.18,
              metalness: 0.08,
              transparent: true,
              opacity: 0.65 + 0.32 * remain,
            })
          );
          clotMesh.position.set(site.pos[0], site.pos[1], -1.65);
          this.dynamicGroup.add(clotMesh);
          if (this.showGuides && sim.phase === 'clot_evacuation') {
            this.guidesGroup.add(this._makeRing(site.pos[0], site.pos[1], 2.2, 1.8, 2.35, 0x58c7ff, 0.92));
          }
        }
      }

      // 9. Lacerated Middle Meningeal Artery (MMA) Tree on Dura (visible as clot clears!)
      if (clotFrac > 0.35 || sim.phase === 'mma_hemostasis' || sim.phase === 'tackup_closure' || sim.phase === 'complete') {
        const mma = sim.anatomy.mmaSites;
        const mmaColor = (s) => (s.coagulated ? 0x6a5b52 : 0xde1c32);
        const mmaRad = (s) => (s.coagulated ? 0.38 : 0.65 + 0.09 * pulsePhase);
        this.dynamicGroup.add(
          this._makeTube([[-7.2, -3.5, -2.2], [mma[0].pos[0], mma[0].pos[1], -2.0], [mma[1].pos[0], mma[1].pos[1], -2.0]], mmaRad(mma[0]), mmaColor(mma[0]), { roughness: 0.22 }),
          this._makeTube([[mma[0].pos[0], mma[0].pos[1], -2.0], [mma[2].pos[0], mma[2].pos[1], -2.0], [7.2, -0.5, -2.2]], mmaRad(mma[2]), mmaColor(mma[2]), { roughness: 0.22 })
        );
        for (const site of mma) {
          if (site.coagulated) {
            const charBead = new T.Mesh(
              new T.SphereGeometry(0.9, 12, 10),
              new T.MeshStandardMaterial({ color: 0x807266, roughness: 0.65, metalness: 0.25 })
            );
            charBead.position.set(site.pos[0], site.pos[1], -1.8);
            this.dynamicGroup.add(charBead);
          } else if (this.showGuides && sim.phase === 'mma_hemostasis') {
            this.guidesGroup.add(this._makeRing(site.pos[0], site.pos[1], 2.2, 1.5, 2.05, 0xff7e88, 0.95));
          }
        }
      }

      // 10. 4-0 Nurolon Dural Tack-Up (Tenting) Sutures (Phase 6)
      for (const site of sim.anatomy.tackupSites) {
        if (site.placed) {
          const stitch = new T.Mesh(
            new T.TorusGeometry(1.15, 0.24, 10, 20),
            new T.MeshStandardMaterial({ color: 0x7b74ff, roughness: 0.3, metalness: 0.15 })
          );
          stitch.position.set(site.pos[0], site.pos[1], -0.75);
          this.dynamicGroup.add(stitch);
        } else if (this.showGuides && sim.phase === 'tackup_closure') {
          this.guidesGroup.add(this._makeRing(site.pos[0], site.pos[1], 2.3, 1.5, 2.05, 0x9b8cff, 0.95));
        }
      }

      // 11. Weitlaner Self-Retaining Retractor Goal
      if (this.showGuides && (sim.phase === 'scalp_exposure' || !sim.tractionOptimal)) {
        const rg = sim.retractGoal;
        this.guidesGroup.add(this._makeRing(rg[0], rg[1], 2.5, 3.0, 3.6, sim.tractionOptimal ? 0x5ef2d6 : 0x58c7ff, 0.85));
      }
    }

    _renderColectomyField(sim, pulsePhase) {
      const T = this.T;
      const icg = Boolean(sim.icgActive);
      const stapled = sim.metrics.staplesFired;
      const driftX = stapled >= 2 ? 3.2 : 0;

      // 1. Recessed Retroperitoneal Fascia Bed (darkens dramatically under Near-Infrared ICG Fluorescence mode!)
      const retroBed = new T.Mesh(
        new T.CircleGeometry(21.5, 42),
        new T.MeshStandardMaterial({
          color: icg ? 0x0b1714 : 0x69343b,
          roughness: 0.56,
          bumpMap: this.tissueBump,
          bumpScale: 0.22,
        })
      );
      retroBed.position.set(0, 0, -5.2);
      this.dynamicGroup.add(retroBed);

      // 2. Retroperitoneal 2nd-Portion Duodenum (C-loop) & Right Ureter (must be preserved!)
      const duodPts = [[-11, 12, -3.4], [-7.5, 7.5, -2.9], [-9.5, 2.5, -3.4]];
      this.dynamicGroup.add(
        this._makeTube(duodPts, 2.6, sim.duodenumUreterInjury ? 0xd93838 : icg ? 0x1e5c42 : 0xd6b09a, { roughness: 0.36 })
      );
      const uretPts = [[1.5, 4, -3.8], [2.0, -7, -3.5], [2.4, -17, -3.8]];
      this.dynamicGroup.add(
        this._makeTube(uretPts, 0.88, sim.duodenumUreterInjury ? 0xff283e : icg ? 0x2a6650 : 0xe5dcb8, { roughness: 0.32 })
      );

      // 3. Central Superior Mesenteric Vein (SMV) & Artery (SMA) Vascular Trunk (LEFT medial danger zone!)
      this.dynamicGroup.add(
        this._makeTube([[-15.5, 16, -2.0], [-14.5, 4, -1.6], [-13.5, -14, -2.0]], 2.05, sim.smvInjury ? 0xff1e38 : icg ? 0x145044 : 0x35508f, { roughness: 0.26 }),
        this._makeTube([[-17.8, 16, -2.3], [-16.8, 4, -1.9], [-15.8, -14, -2.3]], 1.45 + 0.14 * pulsePhase, icg ? 0x22a86b : 0xc42032, { roughness: 0.22 })
      );
      if (this.showGuides || sim.smvInjury) {
        this.guidesGroup.add(this._makeRing(sim.anatomy.smvCenter[0], sim.anatomy.smvCenter[1], 1.6, 3.8, 4.7, 0xff3b4e, sim.smvInjury ? 0.96 : 0.48));
        this.guidesGroup.add(this._makeRing(sim.anatomy.duodenumCenter[0], sim.anatomy.duodenumCenter[1], 1.4, 3.2, 3.9, 0xffb347, 0.38));
      }

      // 4. Ileocolic Vascular Pedicle (runs from SMV root -> cecum; splits cleanly once divided!)
      if (!sim.metrics.pedicleDivided) {
        this.dynamicGroup.add(
          this._makeTube([[-13.5, 2.2, -1.0], [-5.5, -0.8, 0.1], [2.5, -4.0, 0.2], [10.0, -7.2, -0.2]], 1.05 + 0.08 * pulsePhase, icg ? 0x30f296 : 0xcf2638, {
            roughness: 0.22,
            emissive: icg ? 0x128f4d : 0x000000,
            emissiveIntensity: icg ? 0.75 : 0,
          })
        );
      } else {
        // Clipped central stump near SMV + ligated distal specimen stump
        this.dynamicGroup.add(
          this._makeTube([[-13.5, 2.2, -1.0], [-5.0, -1.0, 0.1]], 1.0, icg ? 0x30f296 : 0xcf2638, { roughness: 0.24 }),
          this._makeTube([[-1.2 + driftX * 0.4, -2.8, 0.1], [10.0 + driftX, -7.2, -0.2]], 0.95, icg ? 0x192924 : 0x8f3842, { roughness: 0.36 })
        );
      }

      // 5. Hem-o-lok Polymer Clips along Ileocolic Pedicle (purple surgical clips!)
      for (const c of sim.anatomy.pedicleClips) {
        if (c.applied) {
          const clip = new T.Mesh(
            new T.BoxGeometry(0.95, 2.4, 0.95),
            new T.MeshStandardMaterial({ color: 0x8c56ff, roughness: 0.25, metalness: 0.25 })
          );
          clip.position.set(c.pos[0], c.pos[1], 0.9);
          clip.rotation.z = 0.4;
          this.dynamicGroup.add(clip);
        } else if (this.showGuides && sim.phase === 'pedicle_control') {
          this.guidesGroup.add(this._makeRing(c.pos[0], c.pos[1], 2.2, 1.5, 2.0, 0x9f7aff, 0.94));
        }
      }
      if (this.showGuides && sim.phase === 'lateral_flexure' && !sim.metrics.pedicleDivided) {
        const dp = sim.anatomy.pedicleDivideSite.pos;
        this.guidesGroup.add(this._makeRing(dp[0], dp[1], 2.3, 1.8, 2.4, 0xffbe55, 0.96));
      }

      // 6. Perfused Terminal Ileum & Proximal Transverse Colon (glows bright emerald-green under ICG NIR fluorescence!)
      const perfusedColor = icg ? 0x26f598 : 0xc87f78;
      const perfusedOpts = {
        roughness: 0.32,
        emissive: icg ? 0x0ea85b : 0x000000,
        emissiveIntensity: icg ? 0.85 : 0,
      };
      // Terminal ileum entering from bottom-left
      this.dynamicGroup.add(
        this._makeTube([[-12, -16, -1.6], [-2, -13, -1.0], [6.0, -10.5, -0.5]], 2.6, perfusedColor, perfusedOpts),
        // Proximal transverse colon heading upper-left
        this._makeTube([[-14, 15.5, -1.2], [-4, 14.2, -0.6], [1.5, 12.5, -0.2]], 3.3, perfusedColor, perfusedOpts)
      );

      // 7. Resected Right Colon Specimen (Cecum + Ascending Colon + Hepatic Flexure + Dark-Plum Tumor Mass!)
      if (!sim.specimenExtracted) {
        const specColor = icg ? 0x1a2c26 : 0xb86d68; // Devascularized dark under ICG!
        this.dynamicGroup.add(
          this._makeTube(
            [
              [10.5 + driftX, -11.5, -0.4],
              [14.5 + driftX, -6.0, 0.2],
              [15.2 + driftX, 3.0, 0.4],
              [12.0 + driftX, 11.2, 0.1],
              [3.8 + driftX, 12.5, -0.1],
            ],
            3.9,
            specColor,
            { roughness: 0.36 }
          )
        );
        // Visible oncologic tumor mass bulge (cecum / ascending / hepatic flexure by case!)
        const tumorPos =
          sim.caseId === 'hepatic_flexure_tumor'
            ? [11.5 + driftX, 10.2, 2.2]
            : sim.caseId === 'ascending_colon_mass'
              ? [14.8 + driftX, 1.5, 2.4]
              : [12.5 + driftX, -8.5, 2.4];
        const tumor = new T.Mesh(
          new T.DodecahedronGeometry(3.1, 1),
          new T.MeshStandardMaterial({ color: icg ? 0x1c1420 : 0x5c1f35, roughness: 0.42 })
        );
        tumor.position.set(tumorPos[0], tumorPos[1], tumorPos[2]);
        this.dynamicGroup.add(tumor);
      }

      // 8. Side-to-Side Stapled Ileocolic Anastomosis (appears once 3rd EndoGIA load fires; glows vibrant ICG green!)
      if (stapled >= 3) {
        this.dynamicGroup.add(
          this._makeTube([[-4, -12, -0.6], [-0.5, -3, 0.6], [0.0, 3.5, 0.9], [-2.5, 13.0, -0.2]], 3.2, perfusedColor, perfusedOpts)
        );
        const stapleBar = new T.Mesh(
          new T.BoxGeometry(0.9, 6.2, 0.9),
          new T.MeshStandardMaterial({ color: 0xdce7f2, metalness: 0.88, roughness: 0.18 })
        );
        stapleBar.position.set(0.0, 3.5, 3.5);
        this.dynamicGroup.add(stapleBar);
      }

      // 9. Medial Mesocolic Toldt Sites (Phase 2) & Lateral White Line / Flexure Sites (Phase 4)
      for (const site of sim.anatomy.medialSites) {
        if (site.cleared) continue;
        const remain = 1 - site.progress;
        const pad = new T.Mesh(
          new T.IcosahedronGeometry(2.6 * (0.45 + 0.55 * remain), 2),
          new T.MeshStandardMaterial({ color: 0xd6b86a, roughness: 0.55, transparent: true, opacity: 0.55 + 0.35 * remain })
        );
        pad.scale.set(1.2, 0.85, 0.4);
        pad.position.set(site.pos[0], site.pos[1], 0.4);
        this.dynamicGroup.add(pad);
        if (this.showGuides && sim.phase === 'medial_mobilization') {
          this.guidesGroup.add(this._makeRing(site.pos[0], site.pos[1], 2.2, 1.8, 2.35, 0xffbe55, 0.94));
        }
      }
      for (const site of sim.anatomy.lateralSites) {
        if (site.cleared) continue;
        const remain = 1 - site.progress;
        const band = new T.Mesh(
          new T.BoxGeometry(3.2 * (0.4 + 0.6 * remain), 4.6, 0.65),
          new T.MeshStandardMaterial({ color: 0xdec8a2, roughness: 0.5, transparent: true, opacity: 0.5 + 0.35 * remain })
        );
        band.position.set(site.pos[0], site.pos[1], 0.6);
        this.dynamicGroup.add(band);
        if (this.showGuides && sim.phase === 'lateral_flexure') {
          this.guidesGroup.add(this._makeRing(site.pos[0], site.pos[1], 2.2, 1.9, 2.45, 0x62f2d8, 0.94));
        }
      }

      // 10. 60 mm Linear EndoGIA Resection & Anastomosis Guides (Phase 5)
      if (this.showGuides && sim.phase === 'resection_anastomosis') {
        const nextS = sim.anatomy.stapleTargets[stapled];
        if (nextS) {
          this.guidesGroup.add(this._makeRing(nextS.pos[0], nextS.pos[1], 2.6, 2.1, 2.75, 0x5ef2d6, 0.96));
        }
      }
    }

    _renderCricothyroidotomyField(sim, pulsePhase) {
      const T = this.T;
      const carX = sim.anatomy.carotidMarginX;

      // 1. Draped anterior neck surgical field (sterile surgical teal drape borders + deep strap muscle fascia)
      for (const side of [-1, 1]) {
        const drape = new T.Mesh(
          new T.PlaneGeometry(24, 52),
          new T.MeshStandardMaterial({ color: 0x0f3b4a, roughness: 0.72 })
        );
        drape.position.set(side * 25, 0, -2.5);
        this.dynamicGroup.add(drape);
      }

      // Deep pretracheal muscular bed
      const neckBed = new T.Mesh(
        new T.PlaneGeometry(28, 42, 8, 8),
        new T.MeshStandardMaterial({ color: 0x8e3c44, roughness: 0.5, bumpMap: this.tissueBump, bumpScale: 0.22 })
      );
      neckBed.position.set(0, 0, -3.8);
      this.dynamicGroup.add(neckBed);

      // 2. Bilateral Carotid Artery & Internal Jugular Vein Danger Sheaths
      for (const side of [-1, 1]) {
        const xC = side * (carX + 2.2);
        const xV = side * (carX + 4.4);
        this.dynamicGroup.add(
          this._makeTube([[xC, 18, -1.6], [xC, 0, -1.2], [xC, -18, -1.6]], 1.45 + 0.14 * pulsePhase, sim.carotidInjury ? 0xff1e38 : 0xc62032, { roughness: 0.22 }),
          this._makeTube([[xV, 18, -2.2], [xV, 0, -1.9], [xV, -18, -2.2]], 1.85, 0x354d8c, { roughness: 0.3 })
        );
        if (this.showGuides || sim.carotidInjury) {
          const dangerBand = new T.Mesh(
            new T.PlaneGeometry(4.5, 28),
            new T.MeshBasicMaterial({ color: 0xff3048, transparent: true, opacity: sim.carotidInjury ? 0.36 : 0.14, side: T.DoubleSide })
          );
          dangerBand.position.set(side * (carX + 1.8), 1, 0.8);
          this.guidesGroup.add(dangerBand);
        }
      }

      // 3. Tracheal Cartilage Rings inferiorly (below cricoid) + dark patent subglottic airway lumen
      const lumen = new T.Mesh(
        new T.CylinderGeometry(3.8, 3.8, 12, 20),
        new T.MeshStandardMaterial({ color: 0x160a10, roughness: 0.85 })
      );
      lumen.position.set(0, -1.5, -2.4);
      this.dynamicGroup.add(lumen);

      for (const yRing of [-11.5, -14.2, -16.8]) {
        const ring = new T.Mesh(
          new T.TorusGeometry(4.6, 0.72, 10, 24, Math.PI),
          new T.MeshStandardMaterial({ color: 0xd9d2c5, roughness: 0.36 })
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.set(0, yRing, -2.2);
        this.dynamicGroup.add(ring);
      }

      // 4. Prominent Pearly-Ivory Thyroid Cartilage (Adam's apple) superiorly & Cricoid Cartilage Ring inferiorly
      const thyroidGeo = new T.SphereGeometry(7.2, 24, 18);
      thyroidGeo.scale(1.18, 0.82, 0.48);
      const thyroid = new T.Mesh(
        thyroidGeo,
        new T.MeshStandardMaterial({ color: 0xebe4d4, roughness: 0.32, metalness: 0.04 })
      );
      thyroid.position.set(0, 9.5, -0.6);
      this.dynamicGroup.add(thyroid);

      const cricoid = new T.Mesh(
        new T.TorusGeometry(5.2, 1.35, 12, 26, Math.PI),
        new T.MeshStandardMaterial({ color: 0xe6dfd0, roughness: 0.34, metalness: 0.04 })
      );
      cricoid.rotation.x = Math.PI / 2;
      cricoid.position.set(0, -7.2, -0.8);
      this.dynamicGroup.add(cricoid);

      // 5. Cricothyroid Membrane (pale fibrous sheet spanning between thyroid & cricoid; opens as incised!)
      const memOpen = sim.metrics.membraneCleared / Math.max(1, sim.metrics.membraneTotal);
      const membrane = new T.Mesh(
        new T.PlaneGeometry(9.6, 7.6),
        new T.MeshStandardMaterial({
          color: 0xd8c3b2,
          roughness: 0.44,
          transparent: true,
          opacity: Math.max(0.22, 0.92 - 0.65 * memOpen),
        })
      );
      membrane.position.set(0, -0.8, -0.5);
      this.dynamicGroup.add(membrane);

      // Transverse dark stoma opening in lower cricothyroid membrane once incised
      if (memOpen > 0.1) {
        const stoma = new T.Mesh(
          new T.EllipseCurve ? new T.CircleGeometry(2.4 * memOpen + 0.6, 20) : new T.CircleGeometry(2.4 * memOpen + 0.6, 20),
          new T.MeshBasicMaterial({ color: 0x090408 })
        );
        stoma.scale.set(1.35, 0.65, 1);
        stoma.position.set(0, -1.8, -0.35);
        this.dynamicGroup.add(stoma);
      }

      // Superior cricothyroid arterial arcade (stay in lower half of membrane!)
      this.dynamicGroup.add(
        this._makeTube([[-6.2, 3.2, -0.2], [0, 3.5, 0.1], [6.2, 3.2, -0.2]], 0.36 + 0.06 * pulsePhase, 0xc82436, { roughness: 0.22 })
      );

      // 6. Midline Skin & Subcutaneous Fascia Layer (Phase 2 — separates laterally as vertical incision clears!)
      for (const site of sim.anatomy.skinSites) {
        if (site.cleared) continue;
        const remain = 1 - site.progress;
        const skinPad = new T.Mesh(
          new T.BoxGeometry(11.5 * (0.35 + 0.65 * remain), 4.6, 0.75),
          new T.MeshStandardMaterial({ color: 0xdba58c, roughness: 0.52, transparent: true, opacity: 0.58 + 0.38 * remain })
        );
        skinPad.position.set(site.pos[0], site.pos[1], 0.9);
        this.dynamicGroup.add(skinPad);
        if (this.showGuides && sim.phase === 'laryngeal_handshake') {
          this.guidesGroup.add(this._makeRing(site.pos[0], site.pos[1], 2.2, 1.8, 2.35, 0xffbe55, 0.94));
        }
      }

      // Phase 3: Cricothyroid Membrane incision & Trousseau dilation guides
      for (const site of sim.anatomy.membraneSites) {
        if (site.cleared) continue;
        if (this.showGuides && sim.phase === 'membrane_incision') {
          this.guidesGroup.add(this._makeRing(site.pos[0], site.pos[1], 2.2, 1.6, 2.15, 0x62f2d8, 0.94));
        }
      }

      // 7. Gum-Elastic Bougie (vibrant sky-blue coudé introducer passing into trachea!)
      if (sim.bougieInserted && !sim.ventilationConfirmed) {
        const bougiePts = [
          [7.5, 4.5, 5.2],
          [1.8, -0.2, 2.2],
          [0, -1.8, 0.1],
          [0, -7.5, -1.6],
          [0, -14.5, -2.0],
        ];
        this.dynamicGroup.add(this._makeTube(bougiePts, 0.55, 0x38b6ff, { roughness: 0.22, metalness: 0.12 }));
      }

      // 8. 6.0 mm Cuffed Endotracheal Tube (translucent PVC tube + inflated cuff + emerald EtCO2 capnography ring!)
      const ettSeated = sim.metrics.ettSegmentsPlaced;
      if (ettSeated >= 1) {
        const ettPts =
          ettSeated >= 2
            ? [
                [0, 3.0, 6.2],
                [0, -1.0, 2.5],
                [0, -2.4, 0.2],
                [0, -7.8, -1.5],
                [0, -12.8, -1.9],
              ]
            : [
                [0, 3.5, 6.5],
                [0, -0.8, 2.8],
                [0, -2.0, 0.4],
              ];
        this.dynamicGroup.add(
          this._makeTube(ettPts, 1.55, 0xc9effc, { transparent: true, opacity: 0.78, roughness: 0.16, metalness: 0.1 }),
          this._makeTube(ettPts.map((p) => [p[0] + 0.55, p[1], p[2] + 0.25]), 0.2, 0x3ca8ff, { roughness: 0.2 })
        );
        // ETT flange plate at skin entry
        const flange = new T.Mesh(
          new T.BoxGeometry(11.5, 2.2, 0.65),
          new T.MeshStandardMaterial({ color: 0xdfe9f2, roughness: 0.25, metalness: 0.15 })
        );
        flange.position.set(0, -1.8, 1.8);
        this.dynamicGroup.add(flange);

        // Inflated cuff & glowing emerald EtCO2 capnography adapter once ventilated!
        if (sim.ventilationConfirmed) {
          const etRing = new T.Mesh(
            new T.TorusGeometry(2.1, 0.36, 12, 24),
            new T.MeshStandardMaterial({ color: 0x3df0a8, emissive: 0x168058, emissiveIntensity: 0.9, roughness: 0.2 })
          );
          etRing.position.set(0, 2.8, 6.0);
          this.dynamicGroup.add(etRing);
        }
      }
      if (this.showGuides && sim.phase === 'tube_ventilation') {
        const nextE = sim.anatomy.ettTargets[ettSeated];
        if (nextE) {
          this.guidesGroup.add(this._makeRing(nextE.pos[0], nextE.pos[1], 2.6, 2.0, 2.65, 0x5ef2d6, 0.96));
        }
      }

      // 9. Bilateral 2-0 Silk ETT Flange Fixation Sutures (Phase 6)
      for (const s of sim.anatomy.sutureSites) {
        if (s.placed) {
          const knot = new T.Mesh(
            new T.TorusGeometry(0.95, 0.24, 10, 18),
            new T.MeshStandardMaterial({ color: 0x182636, metalness: 0.25, roughness: 0.38 })
          );
          knot.position.set(s.pos[0], s.pos[1], 2.25);
          this.dynamicGroup.add(knot);
        } else if (this.showGuides && sim.phase === 'tube_fixation') {
          this.guidesGroup.add(this._makeRing(s.pos[0], s.pos[1], 2.6, 1.7, 2.25, 0xa892ff, 0.95));
        }
      }
    }

    _renderGastrectomyField(sim, pulsePhase) {
      const T = this.T;
      const stapleFrac = sim.metrics.staplesFired / Math.max(1, sim.metrics.staplesTotal);

      // 1. Retracted Left Hepatic Lobe (superior-medial warm reddish-brown)
      const liverGeo = new T.SphereGeometry(16, 28, 22);
      liverGeo.scale(1.35, 0.58, 0.5);
      const liver = new T.Mesh(
        liverGeo,
        new T.MeshStandardMaterial({ color: 0x7d322c, roughness: 0.34, bumpMap: this.tissueBump, bumpScale: 0.16 })
      );
      liver.position.set(-16, 19, -4.5);
      this.dynamicGroup.add(liver);

      // 2. Spleen & Splenic Hilum Danger Zone (upper-right lateral deep burgundy!)
      const spCenter = sim.anatomy.spleenCenter;
      const spleenGeo = new T.SphereGeometry(6.2, 26, 20);
      spleenGeo.scale(0.95, 1.35, 0.65);
      const spleen = new T.Mesh(
        spleenGeo,
        new T.MeshStandardMaterial({ color: sim.spleenInjury ? 0xc4182a : 0x5c1926, roughness: 0.25, bumpMap: this.tissueBump, bumpScale: 0.18 })
      );
      spleen.position.set(spCenter[0], spCenter[1], -1.8);
      this.dynamicGroup.add(spleen);
      if (this.showGuides || sim.spleenInjury) {
        this.guidesGroup.add(
          this._makeRing(spCenter[0], spCenter[1], 1.2, sim.config.spleenDangerRadius - 0.5, sim.config.spleenDangerRadius, 0xff3b4e, sim.spleenInjury ? 0.72 : 0.28)
        );
      }

      // 3. Calibrated Tubular Gastric Sleeve (medial lesser curvature)
      const sleevePts = [
        [-9.2, 16.5, -0.5],
        [-9.0, 8.0, 0.1],
        [-8.4, -1.0, 0.2],
        [-6.2, -10.0, 0.0],
        [-1.0, -16.5, -0.6],
      ];
      this.dynamicGroup.add(
        this._makeTube(sleevePts, 3.6, sim.strictureInjury ? 0xa33240 : 0xd07c86, {
          roughness: 0.28,
          bumpMap: this.tissueBump,
          bumpScale: 0.15,
        })
      );

      // 4. Lateral Excluded Gastric Fundus & Greater Curvature Remnant (drifts laterally once divided & vanishes when extracted!)
      if (!sim.specimenExtracted) {
        const sepX = stapleFrac * 5.2;
        const remnantGeo = new T.SphereGeometry(9.2, 28, 22);
        remnantGeo.scale(0.88, 1.55, 0.55);
        const remnant = new T.Mesh(
          remnantGeo,
          new T.MeshStandardMaterial({
            color: stapleFrac >= 1 ? 0xa8606c : 0xc9737e,
            roughness: 0.3,
            bumpMap: this.tissueBump,
            bumpScale: 0.18,
          })
        );
        remnant.position.set(2.5 + sepX, 1.5, -0.8);
        this.dynamicGroup.add(remnant);
      }

      // 5. 36 Fr Calibration Bougie (translucent glowing cyan tube visible along lesser curvature once inserted!)
      if (sim.bougieInserted) {
        const bPts = sim.anatomy.bougiePath.map((p) => [p[0], p[1], 1.85]);
        this.dynamicGroup.add(
          this._makeTube(bPts, 1.25, 0x56f0dc, { transparent: true, opacity: 0.62, roughness: 0.2 })
        );
      }

      // 6. Gastrocolic Ligament & Short Gastric Vascular Pedicles (Phase 2 — shrink & dissolve as Harmonic divides them!)
      for (const site of sim.anatomy.mobilizationSites) {
        if (site.cleared) continue;
        const remain = 1 - site.progress;
        const pedicle = this._makeTube(
          [
            [site.pos[0] - 3.0, site.pos[1], -0.2],
            [site.pos[0] + 3.5, site.pos[1] + 0.8, -0.5],
          ],
          0.65 * remain + 0.22 + 0.05 * pulsePhase,
          site.id === 'mob_shortg' ? 0xc82638 : 0xdebe72,
          { roughness: 0.32 }
        );
        this.dynamicGroup.add(pedicle);
        if (this.showGuides && sim.phase === 'greater_curve') {
          this.guidesGroup.add(this._makeRing(site.pos[0], site.pos[1], 2.5, 2.1, 2.65, 0xffbe55, 0.94));
        }
      }

      // 7. 5 Sequential 60 mm EndoGIA Linear Triple-Row Titanium Staple Loads (Phase 4)
      for (let i = 0; i < sim.anatomy.stapleTargets.length; i++) {
        const t = sim.anatomy.stapleTargets[i];
        if (t.fired) {
          const stapleBar = new T.Mesh(
            new T.BoxGeometry(0.85, 5.4, 0.75),
            new T.MeshStandardMaterial({ color: 0xe2eef8, metalness: 0.88, roughness: 0.18 })
          );
          stapleBar.position.set(t.pos[0], t.pos[1], 1.65);
          this.dynamicGroup.add(stapleBar);
        } else if (this.showGuides && sim.phase === 'staple_transection' && i === sim.metrics.staplesFired) {
          this.guidesGroup.add(this._makeRing(t.pos[0], t.pos[1], 2.6, 1.8, 2.35, 0x5ef2d6, 0.96));
        }
      }

      // 8. Methylene-Blue / Saline Leak Test Checkpoints (Phase 5)
      for (const ls of sim.anatomy.leakSites) {
        if (ls.checked) {
          const glow = new T.Mesh(
            new T.RingGeometry(0.8, 1.65, 24),
            new T.MeshBasicMaterial({ color: 0x3ba8ff, transparent: true, opacity: 0.78, side: T.DoubleSide })
          );
          glow.position.set(ls.pos[0], ls.pos[1], 2.2);
          this.dynamicGroup.add(glow);
        } else if (this.showGuides && sim.phase === 'hemostasis_leak') {
          this.guidesGroup.add(this._makeRing(ls.pos[0], ls.pos[1], 2.6, 1.8, 2.35, 0x57b8ff, 0.96));
        }
      }
    }

    _renderThoracostomyField(sim, pulsePhase) {
      const T = this.T;
      const breath = Math.sin(this.clock * 1.8) * 0.45;
      const expandFrac = Math.max(0.22, Math.min(1.0, (sim.lungExpansionPct || 30) / 100));

      // 1. Recessed Intrathoracic Pleural Cavity Window
      const cavity = new T.Mesh(
        new T.CircleGeometry(20.5, 42),
        new T.MeshStandardMaterial({ color: 0x1e0e14, roughness: 0.72 })
      );
      cavity.position.set(0, 0, -9.5);
      this.dynamicGroup.add(cavity);

      // 2. Right Lung Parenchyma (visibly inflates smoothly from collapsed state to 100% re-expansion!)
      const lungGeo = new T.SphereGeometry(14.5, 32, 24);
      lungGeo.scale(0.85 + 0.95 * expandFrac, 0.7 + 0.65 * expandFrac + breath * 0.03, 0.45);
      const lungMesh = new T.Mesh(
        lungGeo,
        new T.MeshStandardMaterial({
          color: expandFrac > 0.75 ? 0xd07484 : 0x9b5466,
          roughness: 0.28,
          bumpMap: this.tissueBump,
          bumpScale: 0.18,
        })
      );
      lungMesh.position.set(-14 + 10 * expandFrac, 5 - 3 * (1 - expandFrac), -5.8);
      this.dynamicGroup.add(lungMesh);

      // 3. Dependent Hemothorax / Empyema Fluid Layer inside Pleural Cavity (drains during Water-Seal Suction)
      if ((sim.pleuralBloodMl || 0) > 15) {
        const fluidRatio = Math.min(1, sim.pleuralBloodMl / 950);
        const fluid = new T.Mesh(
          new T.PlaneGeometry(34, 18 * fluidRatio + 3),
          new T.MeshStandardMaterial({
            color: sim.config.pathology === 'empyema' ? 0xb5aa5c : 0x7a0b17,
            roughness: 0.15,
            transparent: true,
            opacity: 0.55 + 0.3 * fluidRatio,
          })
        );
        fluid.position.set(0, -11 + 4 * fluidRatio, -4.6);
        this.dynamicGroup.add(fluid);
      }

      // 4. Thoracic Chest Wall Fascia (superior & inferior muscular border around 5th ICS)
      for (const [yPos, hWall] of [[15, 11], [-14.5, 11]]) {
        const wall = new T.Mesh(
          new T.PlaneGeometry(36, hWall, 8, 4),
          new T.MeshStandardMaterial({
            color: 0x8d414a,
            roughness: 0.48,
            bumpMap: this.tissueBump,
            bumpScale: 0.22,
          })
        );
        wall.position.set(0, yPos, -1.6);
        this.dynamicGroup.add(wall);
      }

      // 5. Curved Bone 4th Rib (y = +9.5) and 5th Rib (y = -5.5)
      for (const ribY of [sim.anatomy.rib4Y, sim.anatomy.rib5Y]) {
        const ribPts = [
          [-34, ribY - 1.2, -1.0],
          [-14, ribY + 0.4, 0.2],
          [0, ribY + 0.6, 0.4],
          [14, ribY + 0.2, 0.2],
          [34, ribY - 1.4, -1.0],
        ];
        this.dynamicGroup.add(this._makeTube(ribPts, 2.05, 0xeee6d4, { roughness: 0.34, metalness: 0.04 }));
      }

      // 6. Intercostal Neurovascular Bundle (VAN: Vein, Artery, Nerve tucked strictly UNDER 4th rib!)
      const vanY = sim.anatomy.vanY;
      const vanPts = [
        [-30, vanY - 0.8, 0.2],
        [0, vanY, 0.85],
        [30, vanY - 0.8, 0.2],
      ];
      this.dynamicGroup.add(
        this._makeTube(vanPts.map((p) => [p[0], p[1] + 0.45, p[2]]), 0.55, 0x3b4e8f, { roughness: 0.28 }),
        this._makeTube(vanPts, 0.62 + 0.08 * pulsePhase, sim.vanInjury ? 0xff1e38 : 0xd02032, { roughness: 0.22 }),
        this._makeTube(vanPts.map((p) => [p[0], p[1] - 0.48, p[2]]), 0.45, 0xf0df96, { roughness: 0.32 })
      );
      if (this.showGuides || sim.vanInjury) {
        const dangerStrip = new T.Mesh(
          new T.PlaneGeometry(36, 3.4),
          new T.MeshBasicMaterial({ color: 0xff3048, transparent: true, opacity: sim.vanInjury ? 0.36 : 0.14, side: T.DoubleSide })
        );
        dangerStrip.position.set(0, vanY, 1.0);
        this.guidesGroup.add(dangerStrip);
      }

      // 7. Diaphragm / Hepatic Dome Floor (inferior danger boundary)
      const diaph = this._makeTube(
        [
          [-30, sim.anatomy.diaphragmY - 1.5, -1.5],
          [0, sim.anatomy.diaphragmY + 0.8, -1.0],
          [30, sim.anatomy.diaphragmY - 1.5, -1.5],
        ],
        2.6,
        sim.organInjury ? 0xff3848 : 0x7d2930,
        { roughness: 0.45 }
      );
      this.dynamicGroup.add(diaph);

      // 8. Skin & Intercostal Muscle Layers (dissolve as scalpel incises & Kelly dissects!)
      for (const site of sim.anatomy.incisionSites) {
        if (site.cleared) continue;
        const remain = 1 - site.progress;
        const pad = new T.Mesh(
          new T.BoxGeometry(8.5 * (0.4 + 0.6 * remain), 4.2, 0.7),
          new T.MeshStandardMaterial({ color: 0xdca58c, roughness: 0.52, transparent: true, opacity: 0.65 + 0.3 * remain })
        );
        pad.position.set(site.pos[0], site.pos[1], 1.3);
        this.dynamicGroup.add(pad);
        if (this.showGuides && sim.phase === 'landmark_incision') {
          this.guidesGroup.add(this._makeRing(site.pos[0], site.pos[1], 2.5, 2.0, 2.55, 0xffbe55, 0.94));
        }
      }

      for (const site of sim.anatomy.dissectionSites) {
        if (site.cleared) continue;
        const remain = 1 - site.progress;
        const geo = new T.IcosahedronGeometry(3.2 * (0.45 + 0.55 * remain), 2);
        geo.scale(1.2, 0.85, 0.45);
        const pad = new T.Mesh(
          geo,
          new T.MeshStandardMaterial({ color: 0xb95c62, roughness: 0.5, transparent: true, opacity: 0.58 + 0.34 * remain })
        );
        pad.position.set(site.pos[0], site.pos[1], 0.9);
        this.dynamicGroup.add(pad);
        if (this.showGuides && sim.phase === 'blunt_dissection') {
          this.guidesGroup.add(this._makeRing(site.pos[0], site.pos[1], 2.5, 1.9, 2.45, 0x62f2d8, 0.92));
        }
      }

      // 9. 360-Degree Finger Thoracostomy Sweep Guides (Phase 4)
      for (const site of sim.anatomy.sweepSites) {
        if (this.showGuides && sim.phase === 'finger_sweep' && !site.cleared) {
          this.guidesGroup.add(this._makeRing(site.pos[0], site.pos[1], 2.5, 2.2, 2.8, 0x62f2d8, 0.94));
        }
      }

      // 10. 32 Fr Chest Tube (PVC translucent tube + white radiopaque sentinel stripe!)
      const seated = sim.metrics.tubeSegmentsPlaced;
      if (seated >= 1) {
        const tubePts =
          seated >= 2
            ? [
                [18, -11, 2.6],
                [5, -2.5, 1.8],
                [0, 0.8, 0.6],
                [-6, 6.2, -1.8],
                [-11.5, 11.5, -3.2],
              ]
            : [
                [18, -11, 2.6],
                [6, -3.0, 1.8],
                [0, 0.8, 0.6],
              ];
        this.dynamicGroup.add(
          this._makeTube(tubePts, 1.35, 0xbfe8f8, { transparent: true, opacity: 0.72, roughness: 0.18, metalness: 0.1 }),
          this._makeTube(tubePts.map((p) => [p[0] + 0.55, p[1], p[2] + 0.3]), 0.22, 0xffffff, { roughness: 0.2 })
        );
      }
      if (this.showGuides && sim.phase === 'tube_insertion') {
        const nextT = sim.anatomy.tubeTargets[seated];
        if (nextT) {
          this.guidesGroup.add(this._makeRing(nextT.pos[0], nextT.pos[1], 2.6, 2.2, 2.85, 0x5ef2d6, 0.96));
        }
      }

      // 11. 0-Silk Stay Sutures (Phase 6)
      for (const s of sim.anatomy.sutureSites) {
        if (s.sutured) {
          const knot = new T.Mesh(
            new T.TorusGeometry(0.9, 0.24, 10, 18),
            new T.MeshStandardMaterial({ color: 0x1a2634, metalness: 0.25, roughness: 0.4 })
          );
          knot.position.set(s.pos[0], s.pos[1], 2.1);
          this.dynamicGroup.add(knot);
        } else if (this.showGuides && sim.phase === 'secure_verify') {
          this.guidesGroup.add(this._makeRing(s.pos[0], s.pos[1], 2.6, 1.7, 2.25, 0xa892ff, 0.95));
        }
      }
    }

    _renderHerniaField(sim, pulsePhase) {
      const T = this.T;

      // 1. Preperitoneal abdominal wall (superior) & pelvic retroperitoneum (inferior) bounded inside groin window
      const supWall = new T.Mesh(
        new T.PlaneGeometry(38, 19, 8, 4),
        new T.MeshStandardMaterial({
          color: 0x8f3f48,
          roughness: 0.46,
          bumpMap: this.tissueBump,
          bumpScale: 0.22,
        })
      );
      supWall.position.set(0, 10.5, -3.4);
      this.dynamicGroup.add(supWall);

      const infBed = new T.Mesh(
        new T.PlaneGeometry(38, 18, 8, 4),
        new T.MeshStandardMaterial({
          color: 0x73303a,
          roughness: 0.52,
          bumpMap: this.tissueBump,
          bumpScale: 0.24,
        })
      );
      infBed.position.set(0, -10.5, -3.8);
      this.dynamicGroup.add(infBed);

      // Iliopubic tract (pearly white fibrous horizontal landmark at y = -1)
      this.dynamicGroup.add(
        this._makeTube(
          [
            [-28, -1, -1.6],
            [2, -1, -1.3],
            [34, -1.6, -1.6],
          ],
          0.92,
          0xe9e3d2,
          { roughness: 0.34 }
        )
      );

      // 2. Cooper's Ligament (bright ivory pectineal ligament along superior pubic ramus)
      const cooperPts = sim.anatomy.cooperLigament.map((p) => [p[0], p[1], -0.9]);
      this.dynamicGroup.add(this._makeTube(cooperPts, 1.55, 0xf2ece0, { roughness: 0.32 }));

      // 3. Inferior Epigastric Vessels (pulsatile crimson artery + blue companion vein)
      const iePts = sim.anatomy.inferiorEpigastric.map((p) => [p[0], p[1], -0.4]);
      const ieVeinPts = sim.anatomy.inferiorEpigastric.map((p) => [p[0] + 1.1, p[1], -0.55]);
      this.dynamicGroup.add(
        this._makeTube(iePts, 0.9 + 0.08 * pulsePhase, 0xd12232, { roughness: 0.2 }),
        this._makeTube(ieVeinPts, 0.72, 0x3b4d8a, { roughness: 0.28 })
      );

      // 4. Deep External Iliac Artery & Vein inside Triangle of Doom
      const iaPts = sim.anatomy.iliacArtery.map((p) => [p[0], p[1], -1.8]);
      const ivPts = sim.anatomy.iliacVein.map((p) => [p[0], p[1], -2.1]);
      this.dynamicGroup.add(
        this._makeTube(iaPts, 2.05 + 0.16 * pulsePhase, sim.doomViolation ? 0xff2238 : 0xc21e30, { roughness: 0.22 }),
        this._makeTube(ivPts, 2.35, 0x354682, { roughness: 0.28 })
      );

      // 5. Vas Deferens (medial ivory duct) & Spermatic Vessels (lateral gonadal plexus)
      const vasPts = sim.anatomy.vasDeferens.map((p) => [p[0], p[1], -0.5]);
      const sperPts = sim.anatomy.spermaticVessels.map((p) => [p[0], p[1], -0.5]);
      const sperVeinPts = sim.anatomy.spermaticVessels.map((p) => [p[0] + 0.9, p[1] - 0.3, -0.65]);
      this.dynamicGroup.add(
        this._makeTube(vasPts, 0.85, 0xf0e8c8, { roughness: 0.32 }),
        this._makeTube(sperPts, 0.88 + 0.06 * pulsePhase, 0xc72939, { roughness: 0.24 }),
        this._makeTube(sperVeinPts, 0.72, 0x455898, { roughness: 0.3 })
      );

      // 6. Triangle of Doom (Vessels) & Triangle of Pain (Nerves) Translucent No-Tack Overlays
      const makeTriMesh = (pts, color, opacity, z) => {
        const shape = new T.Shape();
        shape.moveTo(pts[0][0], pts[0][1]);
        shape.lineTo(pts[1][0], pts[1][1]);
        shape.lineTo(pts[2][0], pts[2][1]);
        shape.closePath();
        const mesh = new T.Mesh(
          new T.ShapeGeometry(shape),
          new T.MeshBasicMaterial({ color, transparent: true, opacity, side: T.DoubleSide })
        );
        mesh.position.z = z;
        return mesh;
      };
      if (this.showGuides || sim.doomViolation) {
        this.guidesGroup.add(
          makeTriMesh(sim.anatomy.triangleOfDoom, 0xff2f45, sim.doomViolation ? 0.42 : 0.18, 0.2)
        );
      }
      if (this.showGuides || sim.painViolation) {
        this.guidesGroup.add(
          makeTriMesh(sim.anatomy.triangleOfPain, 0xffb845, sim.painViolation ? 0.42 : 0.16, 0.2)
        );
      }

      // 7. Hernia Defect Ring (Direct Hesselbach medial vs Indirect internal ring lateral)
      const defectX = sim.config.defectType === 'direct' ? -7.2 : 3.2;
      const defectY = 2.0;
      const sacRatio = 1 - sim.metrics.sacCleared / Math.max(1, sim.metrics.sacTotal);
      const defectRing = new T.Mesh(
        new T.RingGeometry(0.4, 3.0 + sacRatio * 1.1, 28),
        new T.MeshStandardMaterial({ color: 0x26080d, roughness: 0.7, side: T.DoubleSide })
      );
      defectRing.position.set(defectX, defectY, -2.2);
      this.dynamicGroup.add(defectRing);

      // 8. Peritoneal Flap Pads (Phase 2)
      for (const site of sim.anatomy.flapSites) {
        if (site.cleared) continue;
        const remain = 1 - site.progress;
        const geo = new T.IcosahedronGeometry(3.8 * (0.45 + 0.55 * remain), 2);
        geo.scale(1.35, 0.72, 0.35);
        const pad = new T.Mesh(
          geo,
          new T.MeshStandardMaterial({
            color: 0xdca596,
            roughness: 0.42,
            transparent: true,
            opacity: 0.52 + 0.35 * remain,
          })
        );
        pad.position.set(site.pos[0], site.pos[1], 1.2);
        this.dynamicGroup.add(pad);
        if (this.showGuides && sim.phase === 'peritoneal_flap') {
          this.guidesGroup.add(this._makeRing(site.pos[0], site.pos[1], 2.5, 2.3, 2.85, 0xffbe55, 0.92));
        }
      }

      // 9. Hernia Sac & Retzius/Bogros Dissection Pads (Phase 3)
      for (const site of sim.anatomy.sacSites) {
        if (site.cleared) continue;
        const remain = 1 - site.progress;
        const geo = new T.IcosahedronGeometry(3.4 * (0.42 + 0.58 * remain), 2);
        geo.scale(1.15, 0.85, 0.5);
        const pad = new T.Mesh(
          geo,
          new T.MeshStandardMaterial({
            color: 0xe3c382,
            roughness: 0.5,
            transparent: true,
            opacity: 0.54 + 0.34 * remain,
          })
        );
        pad.position.set(site.pos[0], site.pos[1], 0.95);
        this.dynamicGroup.add(pad);
        if (this.showGuides && sim.phase === 'sac_reduction') {
          this.guidesGroup.add(this._makeRing(site.pos[0], site.pos[1], 2.5, 2.2, 2.75, 0x62f2d8, 0.9));
        }
      }

      // 10. 15x10 cm Macroporous Polypropylene Mesh (Phase 5 & 6 once deployed)
      if (sim.meshDeployed) {
        const meshGeo = new T.PlaneGeometry(34, 20, 16, 10);
        const meshSolid = new T.Mesh(
          meshGeo,
          new T.MeshStandardMaterial({
            color: 0xdff5ff,
            roughness: 0.45,
            metalness: 0.1,
            transparent: true,
            opacity: 0.32,
            side: T.DoubleSide,
          })
        );
        meshSolid.position.set(-0.5, 3.8, 1.55);
        const meshGrid = new T.Mesh(
          meshGeo,
          new T.MeshBasicMaterial({ color: 0x9ce3ff, wireframe: true, transparent: true, opacity: 0.52 })
        );
        meshGrid.position.set(-0.5, 3.8, 1.62);
        this.dynamicGroup.add(meshSolid, meshGrid);
      }

      // 11. Absorbable Spiral Mesh Tacks (ONLY on safe superior / Cooper zones)
      for (const t of sim.anatomy.tackTargets) {
        if (t.tacked) {
          const coil = new T.Mesh(
            new T.TorusGeometry(0.95, 0.24, 10, 20),
            new T.MeshStandardMaterial({ color: 0xc8f4ff, metalness: 0.72, roughness: 0.2 })
          );
          coil.position.set(t.pos[0], t.pos[1], 1.85);
          this.dynamicGroup.add(coil);
        } else if (this.showGuides && sim.phase === 'mesh_fixation' && sim.meshDeployed) {
          this.guidesGroup.add(this._makeRing(t.pos[0], t.pos[1], 2.5, 1.6, 2.15, 0x5ef2d6, 0.95));
        }
      }

      // 12. Peritoneal Flap Closure Stitches (Phase 6)
      const closeRatio = sim.metrics.closurePlaced / Math.max(1, sim.metrics.closureTotal);
      if (closeRatio > 0) {
        const flapCurtain = new T.Mesh(
          new T.PlaneGeometry(36, 12 * closeRatio, 8, 4),
          new T.MeshStandardMaterial({
            color: 0xd79a8e,
            roughness: 0.4,
            transparent: true,
            opacity: 0.42 + 0.28 * closeRatio,
            side: T.DoubleSide,
          })
        );
        flapCurtain.position.set(0, 14.5 - 4.2 * closeRatio, 2.05);
        this.dynamicGroup.add(flapCurtain);
      }
      for (const c of sim.anatomy.closureSites) {
        if (c.closed) {
          const knot = new T.Mesh(
            new T.TorusGeometry(0.85, 0.22, 10, 18),
            new T.MeshStandardMaterial({ color: 0x7c9eff, metalness: 0.35, roughness: 0.28 })
          );
          knot.position.set(c.pos[0], c.pos[1], 2.35);
          this.dynamicGroup.add(knot);
        } else if (this.showGuides && sim.phase === 'peritoneal_closure') {
          this.guidesGroup.add(this._makeRing(c.pos[0], c.pos[1], 2.7, 1.7, 2.25, 0xa892ff, 0.95));
        }
      }
    }

    _renderVascularField(sim, pulsePhase) {
      const T = this.T;
      const proxClamped = sim.anatomy.clamps.proximal.applied && !sim.anatomy.clamps.proximal.released;
      const distalFlow = !proxClamped;

      // 1. Deep muscular fascia bed & retracted wound edges
      for (const yEdge of [16, -21]) {
        const edge = new T.Mesh(
          new T.CapsuleGeometry(4.5, 58, 10, 20),
          new T.MeshStandardMaterial({ color: 0x7c2a30, roughness: 0.48, bumpMap: this.tissueBump, bumpScale: 0.25 })
        );
        edge.rotation.z = Math.PI / 2;
        edge.position.set(0, yEdge, -4.5);
        this.dynamicGroup.add(edge);
      }

      // 2. Main Artery (proximal segment pulses always; distal segment flattens while clamped, resumes when unclamped!)
      const proxRad = 3.2 + 0.22 * pulsePhase;
      const distRad = distalFlow ? 3.2 + 0.22 * pulsePhase : 2.55;
      this.dynamicGroup.add(
        this._makeTube([[-36, 2, -0.5], [-16, 2, 0]], proxRad, 0xc4202f, { roughness: 0.2 }),
        this._makeTube([[-16, 2, 0], [0, 2, 0.2], [16, 2, 0], [36, 2, -0.5]], distRad, distalFlow ? 0xc4202f : 0x9c2632, { roughness: 0.24 })
      );

      // Longitudinal Arteriotomy Tear (shrinks as the 6 Prolene sutures close it!)
      const openRatio = 1 - sim.metrics.suturesPlaced / Math.max(1, sim.metrics.suturesTotal);
      if (openRatio > 0.05) {
        const slit = new T.Mesh(
          new T.BoxGeometry(16 * openRatio + 2, 1.35 * openRatio + 0.25, 0.9),
          new T.MeshStandardMaterial({ color: 0x3b040a, roughness: 0.12 })
        );
        slit.position.set(0, 2, 3.0);
        this.dynamicGroup.add(slit);
      }

      // 3. Companion Vein (deep venous blue-purple) & Adjacent Nerve (pale ivory-gold)
      const veinPts = sim.anatomy.vein.map((p) => [p[0], p[1], -1.6]);
      const nervePts = sim.anatomy.nerve.map((p) => [p[0], p[1], -2.0]);
      this.dynamicGroup.add(
        this._makeTube(veinPts, 3.5, sim.veinInjury ? 0xa3162b : 0x384b86, { roughness: 0.28 }),
        this._makeTube(nervePts, 1.35, sim.nerveInjury ? 0xd93838 : 0xe8d9a8, { roughness: 0.34 })
      );
      if (this.showGuides) {
        this.guidesGroup.add(
          this._makeTube(nervePts, sim.config.nerveDangerRadius, 0xff9b54, { transparent: true, opacity: 0.12, roughness: 0.9 })
        );
      }

      // 4. Proximal & Distal DeBakey Bulldog Vascular Clamps
      for (const side of ['proximal', 'distal']) {
        const c = sim.anatomy.clamps[side];
        if (c.applied && !c.released) {
          const jawMat = new T.MeshStandardMaterial({ color: 0xdbe6f2, metalness: 0.9, roughness: 0.16 });
          const handleMat = new T.MeshStandardMaterial({ color: side === 'proximal' ? 0xffb854 : 0x62e8cf, metalness: 0.65, roughness: 0.25 });
          const clampJaw = new T.Mesh(new T.BoxGeometry(1.1, 8.6, 2.2), jawMat);
          clampJaw.position.set(c.pos[0], c.pos[1], 2.2);
          const clampHandle = new T.Mesh(new T.BoxGeometry(1.4, 3.4, 1.4), handleMat);
          clampHandle.position.set(c.pos[0], c.pos[1] + 5.6, 3.2);
          this.dynamicGroup.add(clampJaw, clampHandle);
        }
        if (this.showGuides) {
          if (sim.phase === 'control' && !c.applied) {
            this.guidesGroup.add(this._makeRing(c.pos[0], c.pos[1], 3.8, 2.6, 3.3, 0xffbe55, 0.95));
          } else if (sim.phase === 'unclamp_flow' && c.applied && !c.released) {
            const isNext = side === 'distal' || sim.anatomy.clamps.distal.released;
            this.guidesGroup.add(this._makeRing(c.pos[0], c.pos[1], 3.8, 2.6, 3.3, isNext ? 0x5ef2d6 : 0x89a8c0, isNext ? 0.95 : 0.45));
          }
        }
      }

      // 5. Thrombus / Adventitial Debris Pads (dissolve during debride_prepare)
      for (const site of sim.anatomy.debrideSites) {
        if (site.cleared) continue;
        const remain = 1 - site.progress;
        const clot = new T.Mesh(
          new T.IcosahedronGeometry(2.6 * (0.4 + 0.6 * remain), 2),
          new T.MeshStandardMaterial({ color: 0x590a14, roughness: 0.35, transparent: true, opacity: 0.72 * remain + 0.2 })
        );
        clot.scale.set(1.2, 0.75, 0.45);
        clot.position.set(site.pos[0], site.pos[1], 3.2);
        this.dynamicGroup.add(clot);
        if (this.showGuides && sim.phase === 'debride_prepare') {
          this.guidesGroup.add(this._makeRing(site.pos[0], site.pos[1], 3.8, 2.1, 2.65, 0x62f2d8, 0.9));
        }
      }

      // 6. 6 Continuous 5-0 Prolene Arterial Suture Stitches (bright surgical monofilament blue!)
      for (const site of sim.anatomy.sutureSites) {
        if (site.placed) {
          const stitch = new T.Mesh(
            new T.TorusGeometry(1.15, 0.16, 8, 20, Math.PI),
            new T.MeshStandardMaterial({ color: 0x3eb8ff, emissive: 0x0b3a66, roughness: 0.2 })
          );
          stitch.position.set(site.pos[0], site.pos[1], 3.1);
          stitch.rotation.y = Math.PI / 2;
          this.dynamicGroup.add(stitch);
        } else if (this.showGuides && sim.phase === 'anastomosis') {
          this.guidesGroup.add(this._makeRing(site.pos[0], site.pos[1], 3.8, 1.1, 1.55, 0x57d4ff, 0.92));
        }
      }

      // 7. Distal Doppler Patency Target (pulses green once confirmed!)
      const dp = sim.anatomy.dopplerSite;
      if (this.showGuides && sim.phase === 'doppler_check') {
        const ringCol = dp.verified ? 0x46f0a5 : 0x57d4ff;
        const rPulse = dp.verified ? 0.5 * Math.abs(pulsePhase) : 0;
        this.guidesGroup.add(this._makeRing(dp.pos[0], dp.pos[1], 3.9, 2.5 + rPulse, 3.2 + rPulse, ringCol, 0.95));
      }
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
      const zShift = -(this.instrumentDepthMm || 0) * 0.22;
      const port = this.fulcrumEnabled ? [26, -18, 20] : [48, -28, 22];
      const wrist = [tip[0] + 4.4, tip[1] - 2.8, 4.6 + zShift];
      const collarTip = [tip[0] + 2.6, tip[1] - 1.6, 3.4 + zShift];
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
        this._makeTube([wrist, collarTip], 1.08, collarColors[toolId] || 0x89c2ff, {
          roughness: 0.35,
        })
      );

      // Trocar fulcrum cannula collar visible when laparoscopic fulcrum inversion is active
      if (this.fulcrumEnabled) {
        const trocar = new T.Mesh(
          new T.TorusGeometry(2.2, 0.55, 10, 22),
          this._getCachedMat('trocar', () => new T.MeshStandardMaterial({ color: 0x4de8cf, metalness: 0.75, roughness: 0.25 }))
        );
        trocar.position.set(port[0], port[1], port[2]);
        this.toolsGroup.add(trocar);
      }

      // Live 3D Z-depth contact reticle on tissue plane (amber/red when plunging deep!)
      if (Math.abs(this.instrumentDepthMm || 0) > 0.4) {
        const deepWarn = (this.instrumentDepthMm || 0) > 9.0;
        const depthColor = deepWarn ? 0xff4659 : (this.instrumentDepthMm || 0) >= 0 ? 0x5be3c8 : 0x76b8e8;
        const rDepth = Math.max(0.9, 2.2 - (this.instrumentDepthMm || 0) * 0.1);
        this.toolsGroup.add(this._makeRing(tip[0], tip[1], 1.85, rDepth, rDepth + 0.35, depthColor, 0.78));
      }

      if (toolId === 'hook') {
        const hookTip = this._makeTube(
          [
            collarTip,
            [tip[0] + 0.4, tip[1] - 0.3, 2.2 + zShift],
            [tip[0] - 0.9, tip[1] + 0.9, 2.0 + zShift],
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

    projectToScreen(x, y, z = 0) {
      const T = this.T;
      const v = new T.Vector3(x, y, z);
      v.project(this.camera);
      if (v.z > 1) return null;
      return {
        xPct: (v.x * 0.5 + 0.5) * 100,
        yPct: (-v.y * 0.5 + 0.5) * 100,
      };
    }

    getAnatomyCallouts(sim) {
      if (!this.showGuides || !sim) return [];
      const p = sim.procedureType || 'cholecystectomy';
      const a = sim.anatomy || {};
      let raw = [];

      if (this.volumeMeshMode && this.volumeMeshSummary && this.cameraMode !== 'full_body') {
        const s = this.volumeMeshSummary;
        const lesionTag = s.hasLesionOverlay ? ' + HYPERINTENSE LESION CORE' : '';
        raw = [
          {
            text: `3D PATIENT SCAN MESH · ${String(s.modality || 'CT').toUpperCase()} (${s.triangleCount.toLocaleString()} TRIS)`,
            pos: [0, 12.2, 2.0],
            kind: 'target',
          },
          {
            text: `${String(s.label || s.preset).toUpperCase()}${lesionTag} · ${s.dims} · RIGHT-DRAG 360° ORBIT`,
            pos: [0, -12.2, 2.0],
            kind: 'landmark',
          },
        ];
        const out = [];
        for (const item of raw) {
          const pt = this.projectToScreen(item.pos[0], item.pos[1], item.pos[2]);
          if (pt && pt.xPct >= 4 && pt.xPct <= 96 && pt.yPct >= 8 && pt.yPct <= 91) {
            out.push({ text: item.text, kind: item.kind, xPct: pt.xPct, yPct: pt.yPct });
          }
        }
        return out;
      }

      if (this.deformableMode && this.deformableField && this.cameraMode !== 'full_body') {
        const m = this.deformableField.getMetrics();
        raw = [
          { text: `3D DEFORMABLE TISSUE (${m.vertexCount} VERTS · MAX ${m.maxDepthMm}mm)`, pos: [0, 10.5, 1.5], kind: 'target' },
          { text: `LANGER LINE · GAP ${m.meanWoundGapMm}mm · ${m.sutureCount} SUTURES (${m.closedGapPct}% CLOSED)`, pos: [0, -10.5, 1.5], kind: 'landmark' },
        ];
        const out = [];
        for (const item of raw) {
          const pt = this.projectToScreen(item.pos[0], item.pos[1], item.pos[2]);
          if (pt && pt.xPct >= 4 && pt.xPct <= 96 && pt.yPct >= 8 && pt.yPct <= 91) {
            out.push({ text: item.text, kind: item.kind, xPct: pt.xPct, yPct: pt.yPct });
          }
        }
        return out;
      }

      if (this.cameraMode === 'full_body' && this.bodyRig) {
        const T = this.T;
        this.bodyRig.bodyPivot.updateMatrixWorld(true);
        const toWorld = (lx, ly, lz) => {
          const v = new T.Vector3(lx, ly, lz);
          this.bodyRig.bodyPivot.localToWorld(v);
          return [v.x, v.y, v.z];
        };
        const siteLabel = this.bodyRig.getSiteLabel ? this.bodyRig.getSiteLabel(p) : p.toUpperCase();
        const bodyModeTag =
          this.bodyMode === 'translucent'
            ? 'TRANSLUCENT ANATOMY'
            : this.bodyMode === 'draped'
              ? 'STERILE DRAPED'
              : 'THORAX / 3-LEAD ECG';
        raw = [
          { text: `ACTIVE SITE: ${siteLabel.toUpperCase()}`, pos: [0, 0, -2.5], kind: 'target' },
          { text: 'AIRWAY / ETT', pos: toWorld(0, 46, -4), kind: 'landmark' },
          { text: 'NIBP CUFF', pos: toWorld(-28, 22, -8), kind: 'landmark' },
          { text: '18G IV + SpO₂', pos: toWorld(36, 17, -8), kind: 'landmark' },
          { text: bodyModeTag, pos: toWorld(0, 22, -5), kind: 'landmark' },
        ];
        const out = [];
        for (const item of raw) {
          const pt = this.projectToScreen(item.pos[0], item.pos[1], item.pos[2]);
          if (pt && pt.xPct >= 4 && pt.xPct <= 96 && pt.yPct >= 8 && pt.yPct <= 91) {
            out.push({ text: item.text, kind: item.kind, xPct: pt.xPct, yPct: pt.yPct });
          }
        }
        return out;
      }

      if (p === 'cabg') {
        raw = [
          { text: 'MID-LAD TARGET', pos: [0.0, 2.8, 1.5], kind: 'target' },
          { text: 'PEDICLED LIMA', pos: [-11.5, 11.2, 1.8], kind: 'landmark' },
          { text: 'LV FREE WALL / D1', pos: [a.lvFreeWallCenter?.[0] ?? 13.5, (a.lvFreeWallCenter?.[1] ?? -2.0) + 4.4, 2.0], kind: 'danger' },
          { text: 'PHRENIC / PEDICLE', pos: [a.phrenicPedicleCenter?.[0] ?? -14.5, (a.phrenicPedicleCenter?.[1] ?? 9.5) + 4.8, 2.0], kind: 'danger' },
        ];
      } else if (p === 'orthopedics') {
        raw = [
          { text: 'FEMORAL SHAFT / IM AXIS', pos: [0, 4.2, 1.6], kind: 'target' },
          { text: 'GT ENTRY PORTAL', pos: [-13.5, 4.6, 1.6], kind: 'landmark' },
          { text: 'MEDIAL FEMORAL NV', pos: [a.femoralVascularCenter?.[0] ?? 0, (a.femoralVascularCenter?.[1] ?? -11.5) - 3.6, 2.0], kind: 'danger' },
          { text: 'SCIATIC / POST. CORTEX', pos: [a.sciaticNerveCenter?.[0] ?? -3.5, (a.sciaticNerveCenter?.[1] ?? 11.5) + 3.8, 2.0], kind: 'danger' },
        ];
      } else if (p === 'cesarean') {
        raw = [
          { text: 'KERR LUS HYSTEROTOMY', pos: [0, 1.8, 1.8], kind: 'target' },
          { text: 'BLADDER DOME', pos: [0, -10.8, 1.8], kind: 'danger' },
          { text: 'L. UTERINE ARTERY', pos: [-12.5, -1.2, 1.8], kind: 'danger' },
          { text: 'R. UTERINE ARTERY', pos: [12.5, -1.2, 1.8], kind: 'danger' },
        ];
      } else if (p === 'craniotomy') {
        raw = [
          { text: 'PTERION / EDH WINDOW', pos: [0, 0.8, 1.8], kind: 'target' },
          { text: 'SUP. SAGITTAL SINUS', pos: [a.sinusCenter?.[0] ?? -12.5, (a.sinusCenter?.[1] ?? 11.5) + 3.5, 2.0], kind: 'danger' },
          { text: 'TEMPORAL CORTEX RIM', pos: [a.cortexCenter?.[0] ?? 12.5, (a.cortexCenter?.[1] ?? -10.5) - 3.2, 2.0], kind: 'danger' },
          { text: 'MMA BRANCHES', pos: [2.2, -5.0, 1.6], kind: 'landmark' },
        ];
      } else if (p === 'colectomy') {
        raw = [
          { text: 'ILEOCOLIC PEDICLE', pos: [-2.0, 2.2, 1.8], kind: 'target' },
          { text: 'SMV / SMA ROOT', pos: [a.smvCenter?.[0] ?? -13.5, (a.smvCenter?.[1] ?? 7.0) + 4.0, 2.0], kind: 'danger' },
          { text: 'DUODENUM / R. URETER', pos: [a.duodenumCenter?.[0] ?? -1.5, (a.duodenumCenter?.[1] ?? -11.5) - 3.4, 2.0], kind: 'danger' },
          { text: 'ASCENDING COLON', pos: [12.5, 4.5, 1.6], kind: 'landmark' },
        ];
      } else if (p === 'cricothyroidotomy') {
        raw = [
          { text: 'THYROID CARTILAGE', pos: [0, 11.2, 1.4], kind: 'landmark' },
          { text: 'CRICOTHYROID MEMBRANE', pos: [0, -1.6, 1.8], kind: 'target' },
          { text: 'L. CAROTID SHEATH', pos: [-11.8, 1.0, 1.8], kind: 'danger' },
          { text: 'R. CAROTID SHEATH', pos: [11.8, 1.0, 1.8], kind: 'danger' },
        ];
      } else if (p === 'gastrectomy') {
        raw = [
          { text: '36 Fr BOUGIE AXIS', pos: [-4.5, 4.2, 1.8], kind: 'target' },
          { text: 'SPLENIC HILUM', pos: [a.spleenCenter?.[0] ?? 15.0, (a.spleenCenter?.[1] ?? 8.0) + 4.0, 2.0], kind: 'danger' },
          { text: 'INCISURA ANGULARIS', pos: [a.incisuraCenter?.[0] ?? -10.0, (a.incisuraCenter?.[1] ?? -6.5) - 3.2, 2.0], kind: 'danger' },
          { text: 'GREATER CURVATURE', pos: [7.5, -5.5, 1.6], kind: 'landmark' },
        ];
      } else if (p === 'thoracostomy') {
        raw = [
          { text: 'SUP. 5TH RIB (SAFE)', pos: [0, -1.8, 1.8], kind: 'target' },
          { text: '4TH RIB VAN BUNDLE', pos: [0, 8.2, 2.0], kind: 'danger' },
          { text: 'DIAPHRAGM / LIVER', pos: [0, -12.2, 2.0], kind: 'danger' },
        ];
      } else if (p === 'hernia') {
        raw = [
          { text: 'COOPER LIGAMENT', pos: [-5.5, 6.2, 1.8], kind: 'target' },
          { text: 'INF. EPIGASTRIC VESSELS', pos: [0.5, 11.2, 1.6], kind: 'landmark' },
          { text: 'TRIANGLE OF DOOM', pos: [-5.2, -9.8, 2.0], kind: 'danger' },
          { text: 'TRIANGLE OF PAIN', pos: [9.5, -9.8, 2.0], kind: 'danger' },
        ];
      } else if (p === 'vascular') {
        raw = [
          { text: 'ARTERIOTOMY REPAIR', pos: [0, 2.2, 1.8], kind: 'target' },
          { text: 'PROXIMAL CLAMP', pos: [-11.5, 4.5, 1.6], kind: 'landmark' },
          { text: 'DISTAL CLAMP', pos: [11.5, 4.5, 1.6], kind: 'landmark' },
          { text: 'COMPANION VEIN / NERVE', pos: [0, -9.5, 2.0], kind: 'danger' },
        ];
      } else if (p === 'appendectomy') {
        raw = [
          { text: 'CECUM', pos: [-14.5, 8.5, 1.6], kind: 'landmark' },
          { text: 'APPENDICEAL BASE', pos: [-4.5, 1.8, 1.8], kind: 'target' },
          { text: 'RIGHT URETER', pos: [-9.5, -10.5, 2.0], kind: 'danger' },
        ];
      } else {
        raw = [
          { text: 'GALLBLADDER', pos: [-13.5, 11.8, 1.8], kind: 'landmark' },
          { text: "CALOT'S TRIANGLE", pos: [0.5, 1.5, 1.8], kind: 'target' },
          { text: 'COMMON BILE DUCT', pos: [13.5, -6.5, 2.0], kind: 'danger' },
        ];
      }

      const out = [];
      for (const item of raw) {
        const pt = this.projectToScreen(item.pos[0], item.pos[1], item.pos[2]);
        if (pt && pt.xPct >= 3 && pt.xPct <= 97 && pt.yPct >= 8 && pt.yPct <= 90) {
          out.push({ text: item.text, kind: item.kind, xPct: pt.xPct, yPct: pt.yPct });
        }
      }
      return out;
    }
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { LaparoscopicScene };
  } else {
    root.OmegaScene = { LaparoscopicScene };
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
