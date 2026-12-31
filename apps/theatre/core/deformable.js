// Omega Virtual OT 9.0 — Real-Time 3D Spring-Mass Deformable Soft-Tissue Engine
// Supports live vertex palpation/indentation, continuous freehand 3D scalpel/cautery incision
// splitting (revealing epidermis -> dermis -> subcutaneous adipose -> deep fascia), thermal
// electrocautery eschar charring, and 3D curved-needle suture wound-edge apposition.
// Works both headlessly in Node.js unit tests and directly bound to a persistent Three.js BufferGeometry.
(function (root) {
  'use strict';

  class DeformableTissueField {
    constructor(opts = {}) {
      this.cols = opts.cols || 36;
      this.rows = opts.rows || 28;
      this.width = opts.width || 44;
      this.height = opts.height || 32;
      this.baseZ = opts.baseZ ?? -1.2;

      const count = this.cols * this.rows;
      this.count = count;
      this.restX = new Float32Array(count);
      this.restY = new Float32Array(count);
      this.restZ = new Float32Array(count);

      this.posX = new Float32Array(count);
      this.posY = new Float32Array(count);
      this.posZ = new Float32Array(count);
      this.velZ = new Float32Array(count);

      this.cutDepth = new Float32Array(count);      // 0..1 incision depth
      this.lateralSplit = new Float32Array(count);  // signed wound lip parting (mm)
      this.charLevel = new Float32Array(count);     // 0..1 cautery thermal eschar
      this.sutured = new Float32Array(count);       // 0..1 suture closure pull

      this.colors = new Float32Array(count * 3);
      this.sutures = [];
      this.cutPoints = [];
      this.lastTip = null;
      this.threeMesh = null;
      this.sutureGroup = null;
      this._dirtyGeom = true;

      this.reset();
    }

    reset() {
      const { cols, rows, width, height, baseZ } = this;
      let idx = 0;
      for (let r = 0; r < rows; r++) {
        const v = r / (rows - 1);
        const y = (0.5 - v) * height;
        for (let c = 0; c < cols; c++) {
          const u = c / (cols - 1);
          const x = (u - 0.5) * width;
          // Subtle anatomical dome contour so the tissue bed catches overhead OR specular highlights
          const dome = 1.15 * Math.cos((u - 0.5) * Math.PI * 0.85) * Math.cos((v - 0.5) * Math.PI * 0.85);
          const z = baseZ + dome;
          this.restX[idx] = x;
          this.restY[idx] = y;
          this.restZ[idx] = z;
          this.posX[idx] = x;
          this.posY[idx] = y;
          this.posZ[idx] = z;
          this.velZ[idx] = 0;
          this.cutDepth[idx] = 0;
          this.lateralSplit[idx] = 0;
          this.charLevel[idx] = 0;
          this.sutured[idx] = 0;
          idx++;
        }
      }
      this.sutures = [];
      this.cutPoints = [];
      this.lastTip = null;
      this._updateVertexColors();
      this._dirtyGeom = true;
    }

    /** Apply live 3D tool indentation, freehand scalpel/cautery incision splitting, or thermal charring. */
    applyContact(x, y, depthMm = 2.0, opts = {}) {
      const radius = opts.radius || 4.8;
      const toolId = opts.toolId || 'dissector';
      const active = Boolean(opts.active);
      const dt = Math.min(0.05, opts.dt || 0.016);
      const r2 = radius * radius;
      const cutRadius = toolId === 'hook' ? 2.7 : 2.3;
      const cutR2 = cutRadius * cutRadius;
      const isCuttingTool = active && ['hook', 'dissector', 'shears'].includes(toolId);

      // Estimate blade tangent direction for realistic perpendicular wound lip parting
      let nx = 0;
      let ny = 1;
      if (this.lastTip) {
        const vx = x - this.lastTip[0];
        const vy = y - this.lastTip[1];
        const len = Math.hypot(vx, vy);
        if (len > 0.15) {
          nx = -vy / len;
          ny = vx / len;
        }
      }
      if (isCuttingTool) {
        if (!this.lastTip || Math.hypot(x - this.lastTip[0], y - this.lastTip[1]) > 0.45) {
          this.cutPoints.push([x, y]);
          if (this.cutPoints.length > 420) this.cutPoints.shift();
        }
      }
      this.lastTip = [x, y];

      const pushForce = Math.max(0, (depthMm + 2.5) * 0.28);
      for (let i = 0; i < this.count; i++) {
        const dx = this.restX[i] - x;
        const dy = this.restY[i] - y;
        const d2 = dx * dx + dy * dy;
        if (d2 > r2) continue;

        const w = Math.exp(-d2 / (r2 * 0.36));
        // Elastic radial indentation under tool tip
        const targetIndent = pushForce * w * (active ? 1.45 : 0.72);
        this.velZ[i] -= targetIndent * 24 * dt;

        // Freehand continuous incision & lateral dermal tension parting
        if (isCuttingTool && d2 <= cutR2) {
          const cw = 1 - Math.sqrt(d2) / cutRadius;
          const incRate = toolId === 'hook' ? 2.6 : 2.1;
          this.cutDepth[i] = Math.min(1.0, this.cutDepth[i] + cw * incRate * dt * 2.2);

          // Part opposing wound edges perpendicularly to blade travel under dermal skin tension
          const sideSign = dx * nx + dy * ny >= 0 ? 1 : -1;
          const targetSplit = sideSign * 1.85 * this.cutDepth[i] * (1 - this.sutured[i] * 0.78);
          this.lateralSplit[i] += (targetSplit - this.lateralSplit[i]) * Math.min(1, dt * 10);

          if (toolId === 'hook') {
            this.charLevel[i] = Math.min(1.0, this.charLevel[i] + cw * dt * 1.6);
          }
        }
      }
      this._dirtyGeom = true;
    }

    /** Place a 3D curved-needle suture pulling opposing incised wound lips back together. */
    addSuture(entryX, entryY, exitX, exitY) {
      const mx = (entryX + exitX) * 0.5;
      const my = (entryY + exitY) * 0.5;
      const span = Math.hypot(exitX - entryX, exitY - entryY);
      if (span < 1.2) return { ok: false, reason: 'Suture bite too narrow' };

      const suture = {
        entry: [entryX, entryY],
        exit: [exitX, exitY],
        mid: [mx, my],
        spanMm: Number(span.toFixed(2)),
      };
      this.sutures.push(suture);

      // Pull vertices near the suture seam back toward rest alignment (real wound apposition!)
      const pullR = Math.max(4.5, span * 0.75);
      const pullR2 = pullR * pullR;
      for (let i = 0; i < this.count; i++) {
        const dx = this.restX[i] - mx;
        const dy = this.restY[i] - my;
        const d2 = dx * dx + dy * dy;
        if (d2 > pullR2) continue;
        const w = 1 - Math.sqrt(d2) / pullR;
        this.sutured[i] = Math.min(1.0, this.sutured[i] + w * 0.92);
        this.lateralSplit[i] *= 1 - w * 0.78;
        this.cutDepth[i] *= 1 - w * 0.35;
      }
      this._dirtyGeom = true;
      return { ok: true, suture, totalSutures: this.sutures.length };
    }

    /** Advance spring-mass elastic soft-tissue rebound & update anatomical layer colors. */
    step(dt = 0.016) {
      const h = Math.min(0.033, Math.max(0.004, dt));
      const stiffness = 42.0;
      const damping = 9.5;
      let moved = this._dirtyGeom;

      for (let i = 0; i < this.count; i++) {
        const incisedDrop = this.cutDepth[i] * 2.35 * (1 - this.sutured[i] * 0.65);
        const eqZ = this.restZ[i] - incisedDrop;
        const disp = this.posZ[i] - eqZ;
        const acc = -stiffness * disp - damping * this.velZ[i];
        this.velZ[i] += acc * h;
        this.posZ[i] += this.velZ[i] * h;
        if (Math.abs(this.velZ[i]) > 0.002 || Math.abs(disp) > 0.002) moved = true;

        // Lateral skin parting along Y/X under dermal tension
        const split = this.lateralSplit[i];
        this.posX[i] = this.restX[i];
        this.posY[i] = this.restY[i] + split;
      }

      if (moved) {
        this._updateVertexColors();
        this._dirtyGeom = true;
      }
    }

    _updateVertexColors() {
      // Multi-layer tissue shading:
      // 0.0 = Epidermis (#dca286), 0.35 = Dermis (#c7545a), 0.65 = Subcutaneous Adipose (#e3bd64),
      // 1.0 = Deep Muscular Fascia (#7d1824), plus electrocautery thermal eschar (#2c1a16)
      for (let i = 0; i < this.count; i++) {
        const cd = this.cutDepth[i];
        const ch = this.charLevel[i];
        const sut = this.sutured[i];

        let r = 0.78;
        let g = 0.54;
        let b = 0.43;

        if (cd > 0.02) {
          if (cd < 0.38) {
            const t = cd / 0.38;
            r = 0.78 + (0.72 - 0.78) * t;
            g = 0.54 + (0.24 - 0.54) * t;
            b = 0.43 + (0.26 - 0.43) * t;
          } else if (cd < 0.72) {
            const t = (cd - 0.38) / 0.34;
            r = 0.72 + (0.84 - 0.72) * t;
            g = 0.24 + (0.65 - 0.24) * t;
            b = 0.26 + (0.30 - 0.26) * t;
          } else {
            const t = Math.min(1, (cd - 0.72) / 0.28);
            r = 0.84 + (0.44 - 0.84) * t;
            g = 0.65 + (0.07 - 0.65) * t;
            b = 0.30 + (0.10 - 0.30) * t;
          }
        }
        // Subtle pink hyperemic healing margin along closed sutured wound
        if (sut > 0.1 && cd > 0.05) {
          r = r * (1 - sut * 0.25) + 0.84 * (sut * 0.25);
          g = g * (1 - sut * 0.25) + 0.56 * (sut * 0.25);
          b = b * (1 - sut * 0.25) + 0.50 * (sut * 0.25);
        }
        // Thermal cautery eschar darkening
        if (ch > 0.02) {
          const cf = Math.min(0.82, ch * 0.85);
          r = r * (1 - cf) + 0.17 * cf;
          g = g * (1 - cf) + 0.10 * cf;
          b = b * (1 - cf) + 0.08 * cf;
        }
        const k = i * 3;
        this.colors[k] = r;
        this.colors[k + 1] = g;
        this.colors[k + 2] = b;
      }
    }

    getMetrics() {
      let incisedVertices = 0;
      let charredVertices = 0;
      let maxCut = 0;
      let gapSum = 0;
      let closedSum = 0;

      for (let i = 0; i < this.count; i++) {
        if (this.cutDepth[i] > 0.15) {
          incisedVertices++;
          if (this.cutDepth[i] > maxCut) maxCut = this.cutDepth[i];
          gapSum += Math.abs(this.lateralSplit[i]) * 2.0;
          closedSum += this.sutured[i];
        }
        if (this.charLevel[i] > 0.25) charredVertices++;
      }
      const meanWoundGapMm = incisedVertices ? Number((gapSum / incisedVertices).toFixed(2)) : 0;
      const closedGapPct = incisedVertices ? Math.round((closedSum / incisedVertices) * 100) : 0;
      return {
        vertexCount: this.count,
        incisedVertices,
        charredVertices,
        maxDepthMm: Number((maxCut * 8.5).toFixed(1)),
        meanWoundGapMm,
        closedGapPct,
        sutureCount: this.sutures.length,
      };
    }

    /** Create persistent Three.js BufferGeometry mesh (updated in-place without per-frame allocation!). */
    createThreeObjects(THREE, bumpMap, pbrTextures = null) {
      const geo = new THREE.BufferGeometry();
      const positions = new Float32Array(this.count * 3);
      const uvs = new Float32Array(this.count * 2);
      const indices = [];
      let ui = 0;
      for (let r = 0; r < this.rows; r++) {
        const v = r / (this.rows - 1);
        for (let c = 0; c < this.cols; c++) {
          uvs[ui++] = (c / (this.cols - 1)) * 2.5;
          uvs[ui++] = v * 2.0;
        }
      }
      for (let r = 0; r < this.rows - 1; r++) {
        for (let c = 0; c < this.cols - 1; c++) {
          const a = r * this.cols + c;
          const b = a + 1;
          const d = a + this.cols;
          const e = d + 1;
          indices.push(a, d, b, b, d, e);
        }
      }
      geo.setIndex(indices);
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      geo.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));

      const MatCtor = THREE.MeshPhysicalMaterial || THREE.MeshStandardMaterial;
      const matOpts = {
        vertexColors: true,
        roughness: 0.46,
        metalness: 0.02,
        bumpMap: pbrTextures?.skinBump || bumpMap || null,
        bumpScale: 0.22,
        roughnessMap: pbrTextures?.skinRoughness || null,
        envMapIntensity: 0.78,
        side: THREE.DoubleSide,
      };
      if (THREE.MeshPhysicalMaterial) {
        matOpts.clearcoat = 0.32;
        matOpts.clearcoatRoughness = 0.28;
        matOpts.sheen = 0.32;
        matOpts.sheenRoughness = 0.62;
        matOpts.sheenColor = new THREE.Color(0xff8070);
      }
      const mat = new MatCtor(matOpts);
      mat.__pbrUpgraded = true;

      this.threeMesh = new THREE.Mesh(geo, mat);
      this.threeMesh.castShadow = true;
      this.threeMesh.receiveShadow = true;
      this.sutureGroup = new THREE.Group();
      this.syncThreeObjects(THREE);

      const container = new THREE.Group();
      container.add(this.threeMesh, this.sutureGroup);
      this.container = container;
      return container;
    }

    syncThreeObjects(THREE) {
      if (!this.threeMesh || !this._dirtyGeom) return;
      const posAttr = this.threeMesh.geometry.attributes.position;
      const arr = posAttr.array;
      for (let i = 0; i < this.count; i++) {
        const k = i * 3;
        arr[k] = this.posX[i];
        arr[k + 1] = this.posY[i];
        arr[k + 2] = this.posZ[i];
      }
      posAttr.needsUpdate = true;
      this.threeMesh.geometry.attributes.color.needsUpdate = true;
      this.threeMesh.geometry.computeVertexNormals();

      // Sync 3D braided suture loops on top of deformed tissue
      if (this.sutureGroup && THREE && this.sutureGroup.children.length !== this.sutures.length * 2) {
        while (this.sutureGroup.children.length > 0) {
          const obj = this.sutureGroup.children[0];
          if (obj.geometry) obj.geometry.dispose();
          this.sutureGroup.remove(obj);
        }
        const threadMat =
          this._threadMat ||
          (this._threadMat = new THREE.MeshStandardMaterial({
            color: 0x5ef2d6,
            roughness: 0.3,
            metalness: 0.15,
            emissive: 0x104a42,
            emissiveIntensity: 0.35,
          }));
        const knotMat =
          this._knotMat ||
          (this._knotMat = new THREE.MeshStandardMaterial({
            color: 0xeaf8ff,
            roughness: 0.25,
            metalness: 0.2,
          }));
        for (const s of this.sutures) {
          const p0 = new THREE.Vector3(s.entry[0], s.entry[1], this.baseZ + 0.9);
          const pMid = new THREE.Vector3(s.mid[0], s.mid[1], this.baseZ + 1.85);
          const p1 = new THREE.Vector3(s.exit[0], s.exit[1], this.baseZ + 0.9);
          const curve = new THREE.CatmullRomCurve3([p0, pMid, p1]);
          const loop = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.22, 8, false), threadMat);
          const knot = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), knotMat);
          knot.position.set(s.mid[0] + 0.4, s.mid[1] + 0.2, this.baseZ + 1.75);
          this.sutureGroup.add(loop, knot);
        }
      }
      this._dirtyGeom = false;
    }
  }

  const api = { DeformableTissueField };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.OmegaDeformable = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
