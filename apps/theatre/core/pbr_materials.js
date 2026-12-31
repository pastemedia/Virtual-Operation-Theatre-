// Omega Virtual OT 9.2 — Procedural Photorealistic PBR Material, Micro-Vasculature Texture
// & Operating Theatre PMREM Image-Based Lighting (IBL) Engine.
// 100% offline zero-dependency synthesis for Three.js r160:
//   - Procedural Operating Theatre IBL Environment Map (dual scialytic LED lamp domes + sterile room bounce)
//   - Human Epidermal Skin PBR (subsurface mottling, Langer pore relief, sebaceous roughness & warm sheen)
//   - Wet Visceral Serosa PBR (recursive sub-serosal capillary network + high-gloss wet peritoneal clearcoat)
//   - Woven Spunlace Sterile Surgical Drape PBR
//   - Brushed Surgical Stainless Steel & Carbon-Fiber OR Table PBR
//   - Seamless Hospital Terrazzo OR Floor PBR
(function (root) {
  'use strict';

  function _mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function _makeCanvas(w, h) {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  /** Build a procedural Operating Room HDR-like reflection environment via PMREMGenerator. */
  function createOREnvironmentMap(T, renderer) {
    if (!T || !renderer || typeof T.PMREMGenerator !== 'function') return null;
    try {
      const pmrem = new T.PMREMGenerator(renderer);
      pmrem.compileEquirectangularShader();

      const envScene = new T.Scene();
      envScene.background = new T.Color(0x0b1722);

      // Sterile OR enclosure walls (subtle cool clinical bounce)
      const roomGeo = new T.BoxGeometry(80, 80, 80);
      const roomMat = new T.MeshBasicMaterial({ color: 0x162938, side: T.BackSide });
      envScene.add(new T.Mesh(roomGeo, roomMat));

      // Primary Dual Overhead Scialytic Surgical LED Lamp Domes (bright warm-white reflections on wet tissue & steel!)
      const lampMainMat = new T.MeshBasicMaterial({ color: 0xfff8ee });
      const lampCoolMat = new T.MeshBasicMaterial({ color: 0xdff2ff });
      const lamp1 = new T.Mesh(new T.CircleGeometry(14, 32), lampMainMat);
      lamp1.position.set(-12, 10, 36);
      lamp1.lookAt(0, 0, 0);
      const lamp2 = new T.Mesh(new T.CircleGeometry(11, 32), lampCoolMat);
      lamp2.position.set(16, -6, 36);
      lamp2.lookAt(0, 0, 0);
      envScene.add(lamp1, lamp2);

      // Ring of 8 surgical LED pods inside the primary dome for crisp specular catchlights
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const pod = new T.Mesh(new T.CircleGeometry(2.4, 16), new T.MeshBasicMaterial({ color: 0xffffff }));
        pod.position.set(Math.cos(a) * 18, Math.sin(a) * 18, 34);
        pod.lookAt(0, 0, 0);
        envScene.add(pod);
      }

      // Linear sterile ceiling troffer strips (elongated specular reflections on cylindrical instruments & vessels!)
      const stripMat = new T.MeshBasicMaterial({ color: 0xbce6ff });
      for (const sx of [-28, 28]) {
        const strip = new T.Mesh(new T.PlaneGeometry(4.5, 42), stripMat);
        strip.position.set(sx, 0, 30);
        strip.lookAt(0, 0, 0);
        envScene.add(strip);
      }

      // Subtle warm visceral bounce light panel from below-side (mimics deep tissue subsurface scatter bounce)
      const warmBounce = new T.Mesh(new T.PlaneGeometry(36, 36), new T.MeshBasicMaterial({ color: 0x451a1d }));
      warmBounce.position.set(0, -28, -10);
      warmBounce.lookAt(0, 0, 0);
      envScene.add(warmBounce);

      const envRT = pmrem.fromScene(envScene, 0.035);
      pmrem.dispose();
      return envRT.texture;
    } catch {
      return null;
    }
  }

  /** Synthesize reusable 256x256 procedural PBR texture library once per WebGL context. */
  function createPBRTextures(T) {
    const out = {};
    const makeTex = (canvas, repeatX = 2, repeatY = 2, isColor = false) => {
      if (!canvas) return null;
      const tex = new T.CanvasTexture(canvas);
      tex.wrapS = tex.wrapT = T.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
      if (isColor && T.SRGBColorSpace) tex.colorSpace = T.SRGBColorSpace;
      tex.needsUpdate = true;
      return tex;
    };

    // 1. Human Epidermal Skin PBR (subtle warm mottling + fine dermal pore/Langer relief + sebaceous roughness)
    const skinAlbedoC = _makeCanvas(256, 256);
    const skinBumpC = _makeCanvas(256, 256);
    const skinRoughC = _makeCanvas(256, 256);
    if (skinAlbedoC && skinBumpC && skinRoughC) {
      const rand = _mulberry32(4201);
      const aCtx = skinAlbedoC.getContext('2d');
      const bCtx = skinBumpC.getContext('2d');
      const rCtx = skinRoughC.getContext('2d');

      aCtx.fillStyle = '#e7b59a';
      aCtx.fillRect(0, 0, 256, 256);
      bCtx.fillStyle = '#828282';
      bCtx.fillRect(0, 0, 256, 256);
      rCtx.fillStyle = '#8e8e8e';
      rCtx.fillRect(0, 0, 256, 256);

      // Soft subsurface vascular & melanin mottling patches
      for (let i = 0; i < 120; i++) {
        const x = rand() * 256;
        const y = rand() * 256;
        const r = 10 + rand() * 28;
        const g = aCtx.createRadialGradient(x, y, 1, x, y, r);
        const warm = rand() > 0.45;
        g.addColorStop(0, warm ? 'rgba(210, 128, 108, 0.11)' : 'rgba(248, 212, 188, 0.10)');
        g.addColorStop(1, 'rgba(231, 181, 154, 0)');
        aCtx.fillStyle = g;
        aCtx.beginPath();
        aCtx.arc(x, y, r, 0, Math.PI * 2);
        aCtx.fill();

        const rg = rCtx.createRadialGradient(x, y, 1, x, y, r);
        rg.addColorStop(0, warm ? 'rgba(110, 110, 110, 0.25)' : 'rgba(165, 165, 165, 0.22)');
        rg.addColorStop(1, 'rgba(142, 142, 142, 0)');
        rCtx.fillStyle = rg;
        rCtx.beginPath();
        rCtx.arc(x, y, r, 0, Math.PI * 2);
        rCtx.fill();
      }

      // Fine Langer skin micro-lines & dermal pores
      bCtx.strokeStyle = 'rgba(72, 72, 72, 0.24)';
      bCtx.lineWidth = 0.7;
      for (let i = 0; i < 90; i++) {
        const y = rand() * 256;
        bCtx.beginPath();
        bCtx.moveTo(0, y);
        bCtx.bezierCurveTo(85, y + (rand() - 0.5) * 8, 170, y + (rand() - 0.5) * 8, 256, y);
        bCtx.stroke();
      }
      for (let i = 0; i < 1600; i++) {
        const x = rand() * 256;
        const y = rand() * 256;
        const dark = 92 + Math.floor(rand() * 44);
        bCtx.fillStyle = `rgb(${dark},${dark},${dark})`;
        bCtx.fillRect(x, y, 1.4, 1.4);
      }

      out.skinAlbedo = makeTex(skinAlbedoC, 2, 3, true);
      out.skinBump = makeTex(skinBumpC, 3, 4, false);
      out.skinRoughness = makeTex(skinRoughC, 2, 3, false);
    }

    // 2. Wet Visceral Tissue & Sub-Serosal Capillary Network PBR
    const viscAlbedoC = _makeCanvas(256, 256);
    const viscBumpC = _makeCanvas(256, 256);
    const viscRoughC = _makeCanvas(256, 256);
    if (viscAlbedoC && viscBumpC && viscRoughC) {
      const rand = _mulberry32(9907);
      const aCtx = viscAlbedoC.getContext('2d');
      const bCtx = viscBumpC.getContext('2d');
      const rCtx = viscRoughC.getContext('2d');

      // Neutral-tinted wet base (multiplies cleanly with each organ's base MeshPhysicalMaterial color!)
      aCtx.fillStyle = '#ede0df';
      aCtx.fillRect(0, 0, 256, 256);
      bCtx.fillStyle = '#808080';
      bCtx.fillRect(0, 0, 256, 256);
      rCtx.fillStyle = '#484848'; // glossy wet serosa baseline
      rCtx.fillRect(0, 0, 256, 256);

      // Cellular lobules & subtle adipose marbling
      for (let i = 0; i < 220; i++) {
        const x = rand() * 256;
        const y = rand() * 256;
        const r = 4 + rand() * 14;
        const bg = bCtx.createRadialGradient(x, y, 0.5, x, y, r);
        bg.addColorStop(0, 'rgba(210, 210, 210, 0.32)');
        bg.addColorStop(1, 'rgba(128, 128, 128, 0)');
        bCtx.fillStyle = bg;
        bCtx.beginPath();
        bCtx.arc(x, y, r, 0, Math.PI * 2);
        bCtx.fill();

        const ag = aCtx.createRadialGradient(x, y, 0.5, x, y, r);
        ag.addColorStop(0, rand() > 0.35 ? 'rgba(255, 232, 226, 0.14)' : 'rgba(170, 96, 98, 0.12)');
        ag.addColorStop(1, 'rgba(237, 224, 223, 0)');
        aCtx.fillStyle = ag;
        aCtx.beginPath();
        aCtx.arc(x, y, r, 0, Math.PI * 2);
        aCtx.fill();
      }

      // Recursive branching sub-serosal arterial/venous micro-capillaries
      const drawVessel = (x, y, angle, len, width, depth) => {
        if (depth <= 0 || len < 4) return;
        const x2 = x + Math.cos(angle) * len;
        const y2 = y + Math.sin(angle) * len;
        const cx = (x + x2) * 0.5 + (rand() - 0.5) * len * 0.35;
        const cy = (y + y2) * 0.5 + (rand() - 0.5) * len * 0.35;

        aCtx.strokeStyle = `rgba(148, 22, 32, ${0.14 + depth * 0.06})`;
        aCtx.lineWidth = width;
        aCtx.beginPath();
        aCtx.moveTo(x, y);
        aCtx.quadraticCurveTo(cx, cy, x2, y2);
        aCtx.stroke();

        bCtx.strokeStyle = `rgba(218, 218, 218, ${0.18 + depth * 0.06})`;
        bCtx.lineWidth = width * 1.1;
        bCtx.beginPath();
        bCtx.moveTo(x, y);
        bCtx.quadraticCurveTo(cx, cy, x2, y2);
        bCtx.stroke();

        drawVessel(x2, y2, angle + (rand() - 0.5) * 0.75, len * 0.72, width * 0.72, depth - 1);
        if (rand() > 0.35) {
          drawVessel(x2, y2, angle + (rand() > 0.5 ? 0.55 : -0.55) + (rand() - 0.5) * 0.3, len * 0.62, width * 0.65, depth - 1);
        }
      };

      for (let i = 0; i < 16; i++) {
        drawVessel(rand() * 256, rand() * 256, rand() * Math.PI * 2, 18 + rand() * 18, 1.45, 4);
      }

      // Specular moisture pools in roughness map (darker = wetter/glossier!)
      for (let i = 0; i < 65; i++) {
        const x = rand() * 256;
        const y = rand() * 256;
        const r = 8 + rand() * 24;
        const rg = rCtx.createRadialGradient(x, y, 1, x, y, r);
        rg.addColorStop(0, 'rgba(22, 22, 22, 0.55)');
        rg.addColorStop(1, 'rgba(72, 72, 72, 0)');
        rCtx.fillStyle = rg;
        rCtx.beginPath();
        rCtx.arc(x, y, r, 0, Math.PI * 2);
        rCtx.fill();
      }

      out.visceraAlbedo = makeTex(viscAlbedoC, 2, 2, true);
      out.visceraBump = makeTex(viscBumpC, 3, 3, false);
      out.visceraRoughness = makeTex(viscRoughC, 2, 2, false);
    }

    // 3. Woven Sterile Spunlace Surgical Drape Fabric PBR
    const drapeAlbedoC = _makeCanvas(128, 128);
    const drapeBumpC = _makeCanvas(128, 128);
    if (drapeAlbedoC && drapeBumpC) {
      const aCtx = drapeAlbedoC.getContext('2d');
      const bCtx = drapeBumpC.getContext('2d');
      aCtx.fillStyle = '#0e587a';
      aCtx.fillRect(0, 0, 128, 128);
      bCtx.fillStyle = '#7e7e7e';
      bCtx.fillRect(0, 0, 128, 128);
      for (let y = 0; y < 128; y += 4) {
        aCtx.fillStyle = y % 8 === 0 ? 'rgba(22, 118, 152, 0.22)' : 'rgba(6, 36, 54, 0.18)';
        aCtx.fillRect(0, y, 128, 2);
        bCtx.fillStyle = y % 8 === 0 ? '#9e9e9e' : '#646464';
        bCtx.fillRect(0, y, 128, 2);
      }
      for (let x = 0; x < 128; x += 4) {
        aCtx.fillStyle = x % 8 === 0 ? 'rgba(28, 128, 162, 0.18)' : 'rgba(6, 36, 54, 0.16)';
        aCtx.fillRect(x, 0, 2, 128);
        bCtx.fillStyle = x % 8 === 0 ? 'rgba(175,175,175,0.55)' : 'rgba(90,90,90,0.55)';
        bCtx.fillRect(x, 0, 2, 128);
      }
      out.drapeAlbedo = makeTex(drapeAlbedoC, 8, 12, true);
      out.drapeBump = makeTex(drapeBumpC, 10, 14, false);
    }

    // 4. Brushed Surgical Stainless Steel PBR
    const steelBumpC = _makeCanvas(128, 128);
    if (steelBumpC) {
      const rand = _mulberry32(7711);
      const ctx = steelBumpC.getContext('2d');
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, 128, 128);
      for (let y = 0; y < 128; y++) {
        const shade = 112 + Math.floor(rand() * 32);
        ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
        ctx.fillRect(0, y, 128, 1);
      }
      out.steelBump = makeTex(steelBumpC, 2, 4, false);
    }

    // 5. Seamless Hospital Operating Room Terrazzo Floor PBR
    const floorAlbedoC = _makeCanvas(256, 256);
    const floorRoughC = _makeCanvas(256, 256);
    if (floorAlbedoC && floorRoughC) {
      const rand = _mulberry32(3105);
      const aCtx = floorAlbedoC.getContext('2d');
      const rCtx = floorRoughC.getContext('2d');
      aCtx.fillStyle = '#0a1824';
      aCtx.fillRect(0, 0, 256, 256);
      rCtx.fillStyle = '#747474';
      rCtx.fillRect(0, 0, 256, 256);

      // Subtle architectural seamless hospital tile grid
      aCtx.strokeStyle = 'rgba(32, 72, 98, 0.28)';
      aCtx.lineWidth = 1.5;
      aCtx.strokeRect(0.75, 0.75, 254.5, 254.5);
      aCtx.beginPath();
      aCtx.moveTo(128, 0); aCtx.lineTo(128, 256);
      aCtx.moveTo(0, 128); aCtx.lineTo(256, 128);
      aCtx.stroke();

      // Fine mineral terrazzo speckles
      for (let i = 0; i < 420; i++) {
        const x = rand() * 256;
        const y = rand() * 256;
        const s = 1 + rand() * 2.2;
        aCtx.fillStyle = rand() > 0.5 ? 'rgba(42, 86, 114, 0.24)' : 'rgba(6, 14, 22, 0.35)';
        aCtx.fillRect(x, y, s, s);
        const rShade = 95 + Math.floor(rand() * 45);
        rCtx.fillStyle = `rgb(${rShade},${rShade},${rShade})`;
        rCtx.fillRect(x, y, s * 1.5, s * 1.5);
      }

      out.floorAlbedo = makeTex(floorAlbedoC, 8, 8, true);
      out.floorRoughness = makeTex(floorRoughC, 8, 8, false);
    }

    // 6. Carbon-Fiber Radiolucent OR Table Mattress Weave
    const carbonBumpC = _makeCanvas(64, 64);
    if (carbonBumpC) {
      const ctx = carbonBumpC.getContext('2d');
      ctx.fillStyle = '#606060';
      ctx.fillRect(0, 0, 64, 64);
      for (let y = 0; y < 64; y += 8) {
        for (let x = 0; x < 64; x += 8) {
          ctx.fillStyle = (x + y) % 16 === 0 ? '#9c9c9c' : '#4a4a4a';
          ctx.fillRect(x, y, 6, 4);
        }
      }
      out.carbonBump = makeTex(carbonBumpC, 12, 36, false);
    }

    return out;
  }

  /** Create a photorealistic subsurface-sheen human skin MeshPhysicalMaterial. */
  function createSkinMaterial(T, textures, colorHex = 0xe0a689) {
    const MatCtor = T.MeshPhysicalMaterial || T.MeshStandardMaterial;
    const opts = {
      color: colorHex,
      map: textures?.skinAlbedo || null,
      bumpMap: textures?.skinBump || null,
      bumpScale: 0.14,
      roughnessMap: textures?.skinRoughness || null,
      roughness: 0.56,
      metalness: 0.02,
      envMapIntensity: 0.72,
      transparent: false,
      opacity: 1.0,
    };
    if (T.MeshPhysicalMaterial) {
      opts.clearcoat = 0.16;
      opts.clearcoatRoughness = 0.52;
      opts.sheen = 0.42;
      opts.sheenRoughness = 0.65;
      opts.sheenColor = new T.Color(0xff8e72);
    }
    return new MatCtor(opts);
  }

  /** Create a photorealistic glistening wet visceral/organ MeshPhysicalMaterial. */
  function createWetOrganMaterial(T, textures, colorHex = 0x8f2228, extra = {}) {
    const MatCtor = T.MeshPhysicalMaterial || T.MeshStandardMaterial;
    const opts = {
      color: colorHex,
      map: extra.useAlbedoMap !== false ? (textures?.visceraAlbedo || null) : null,
      bumpMap: textures?.visceraBump || null,
      bumpScale: extra.bumpScale ?? 0.24,
      roughnessMap: textures?.visceraRoughness || null,
      roughness: extra.roughness ?? 0.30,
      metalness: extra.metalness ?? 0.04,
      envMapIntensity: extra.envMapIntensity ?? 1.45,
      transparent: Boolean(extra.transparent),
      opacity: extra.opacity ?? 1.0,
    };
    if (T.MeshPhysicalMaterial) {
      opts.clearcoat = extra.clearcoat ?? 0.90;
      opts.clearcoatRoughness = extra.clearcoatRoughness ?? 0.11;
      opts.sheen = extra.sheen ?? 0.28;
      opts.sheenRoughness = 0.5;
      opts.sheenColor = new T.Color(extra.sheenColor ?? 0xff7070);
    }
    if (extra.side !== undefined) opts.side = extra.side;
    return new MatCtor(opts);
  }

  /** Create a woven sterile blue-teal surgical drape MeshPhysicalMaterial. */
  function createDrapeMaterial(T, textures) {
    const MatCtor = T.MeshPhysicalMaterial || T.MeshStandardMaterial;
    const opts = {
      color: 0xffffff,
      map: textures?.drapeAlbedo || null,
      bumpMap: textures?.drapeBump || null,
      bumpScale: 0.18,
      roughness: 0.84,
      metalness: 0.02,
      envMapIntensity: 0.45,
    };
    if (T.MeshPhysicalMaterial) {
      opts.sheen = 0.35;
      opts.sheenRoughness = 0.82;
      opts.sheenColor = new T.Color(0x5ab7d8);
    }
    return new MatCtor(opts);
  }

  /** Create a brushed surgical stainless steel / titanium MeshPhysicalMaterial. */
  function createSteelMaterial(T, textures, colorHex = 0xcad8e2) {
    const MatCtor = T.MeshPhysicalMaterial || T.MeshStandardMaterial;
    const opts = {
      color: colorHex,
      bumpMap: textures?.steelBump || null,
      bumpScale: 0.06,
      roughness: 0.21,
      metalness: 0.92,
      envMapIntensity: 1.65,
    };
    if (T.MeshPhysicalMaterial) {
      opts.clearcoat = 0.3;
      opts.clearcoatRoughness = 0.18;
    }
    return new MatCtor(opts);
  }

  /** Create a realistic hospital terrazzo OR floor MeshStandardMaterial. */
  function createORFloorMaterial(T, textures) {
    return new T.MeshStandardMaterial({
      color: 0xffffff,
      map: textures?.floorAlbedo || null,
      roughnessMap: textures?.floorRoughness || null,
      roughness: 0.48,
      metalness: 0.14,
      envMapIntensity: 0.85,
    });
  }

  const _physCache = new Map();

  /**
   * Automatically upgrade biological/metallic MeshStandardMaterials inside an operative 3D group
   * into high-gloss wet MeshPhysicalMaterials with capillary micro-relief and IBL clearcoat.
   * Uses a shared material cache keyed by visual signature for ZERO per-frame shader churn!
   */
  function applyPhotorealismPass(group, T, textures, enabled = true) {
    if (!group || !T || !T.MeshPhysicalMaterial || !enabled) return;
    group.traverse((obj) => {
      if (!obj || !obj.isMesh || !obj.material) return;
      const mat = obj.material;
      if (mat.__pbrUpgraded || mat.isMeshBasicMaterial || mat.isShaderMaterial) return;
      if (!mat.isMeshStandardMaterial || mat.isMeshPhysicalMaterial) return;

      const isMetal = (mat.metalness || 0) >= 0.55;
      const isTransparentGuide = Boolean(mat.transparent) && (mat.opacity ?? 1) < 0.5;
      if (isTransparentGuide) {
        mat.__pbrUpgraded = true;
        return;
      }

      const colorHex = mat.color ? mat.color.getHex() : 0xffffff;
      const emHex = mat.emissive ? mat.emissive.getHex() : 0x000000;
      const emInt = Number((mat.emissiveIntensity || 0).toFixed(2));
      const op = Number((mat.opacity ?? 1).toFixed(2));
      const cacheKey = `${colorHex}|${emHex}|${emInt}|${Number((mat.roughness ?? 0.5).toFixed(2))}|${isMetal ? 1 : 0}|${mat.transparent ? 1 : 0}|${op}|${mat.side}|${mat.vertexColors ? 1 : 0}|${mat.map ? 'm' : ''}`;

      let phys = _physCache.get(cacheKey);
      if (!phys) {
        const c = mat.color ? mat.color.clone() : new T.Color(0xffffff);
        const hsl = { h: 0, s: 0, l: 0 };
        c.getHSL(hsl);
        const isBiological = !isMetal && (hsl.h < 0.19 || hsl.h > 0.82) && hsl.s > 0.16;

        phys = new T.MeshPhysicalMaterial({
          color: c,
          roughness: isMetal ? Math.min(mat.roughness, 0.24) : isBiological ? Math.min(mat.roughness, 0.34) : mat.roughness,
          metalness: isMetal ? Math.max(mat.metalness, 0.88) : mat.metalness,
          transparent: mat.transparent,
          opacity: mat.opacity,
          emissive: mat.emissive ? mat.emissive.clone() : new T.Color(0x000000),
          emissiveIntensity: mat.emissiveIntensity || 0,
          side: mat.side,
          vertexColors: mat.vertexColors,
          map: mat.map || (isBiological && !mat.vertexColors ? textures?.visceraAlbedo || null : null),
          bumpMap: mat.bumpMap || (isMetal ? textures?.steelBump : isBiological ? textures?.visceraBump : null),
          bumpScale: isMetal ? 0.05 : isBiological ? 0.20 : mat.bumpScale || 0.1,
          roughnessMap: isBiological ? textures?.visceraRoughness || null : mat.roughnessMap || null,
          clearcoat: isBiological ? 0.88 : isMetal ? 0.28 : 0.12,
          clearcoatRoughness: isBiological ? 0.11 : 0.22,
          sheen: isBiological ? 0.26 : 0.0,
          sheenRoughness: 0.55,
          sheenColor: isBiological ? new T.Color(0xff7872) : new T.Color(0xffffff),
          envMapIntensity: isMetal ? 1.65 : isBiological ? 1.42 : 0.85,
        });
        phys.__pbrUpgraded = true;
        phys.__cached = true;
        if (_physCache.size > 400) _physCache.clear();
        _physCache.set(cacheKey, phys);
      }

      if (!mat.__cached && typeof mat.dispose === 'function') mat.dispose();
      obj.material = phys;
    });
  }

  function getCachedMaterialCount() {
    return _physCache.size;
  }

  const api = {
    createOREnvironmentMap,
    createPBRTextures,
    createSkinMaterial,
    createWetOrganMaterial,
    createDrapeMaterial,
    createSteelMaterial,
    createORFloorMaterial,
    applyPhotorealismPass,
    getCachedMaterialCount,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.OmegaPBR = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
