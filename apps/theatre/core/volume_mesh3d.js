// Omega Virtual OT 9.5 — Real-Time 3D Patient-Specific CT/MRI Iso-Surface Reconstruction Engine
// Converts any imported DICOM (.dcm) series, NIfTI-1 (.nii/.nii.gz) MRI/CT volume, or built-in
// 3D HU volume into a smooth, shaded 3D anatomical surface mesh directly inside the WebGL OR!
// Uses fast Surface-Nets boundary extraction + Taubin/Laplacian vertex smoothing (100% offline).
(function (root) {
  'use strict';

  const ISO_PRESETS = {
    bone: { label: 'Cortical Bone / Skull / Spine', threshold: 260, mode: 'above', color: 0xe8dec6, roughness: 0.38, opacity: 1.0 },
    vessels: { label: 'Contrast Vessels / Bright Lesion', threshold: 165, mode: 'above', color: 0xd92b3a, roughness: 0.24, opacity: 0.96 },
    organs: { label: 'Soft Tissue / Parenchyma', threshold: 35, mode: 'above', color: 0xc26560, roughness: 0.28, opacity: 0.88 },
    airway: { label: 'Tracheal Airway / Lung Cast', threshold: -520, mode: 'below', color: 0x62d9f2, roughness: 0.32, opacity: 0.85 },
    mri_cortex: { label: 'MRI Cortex / Tissue (Auto 45%)', threshold: 0, mode: 'percentile', pct: 0.45, color: 0xd8a89a, roughness: 0.34, opacity: 0.92 },
    mri_lesion: { label: 'MRI Hyperintense Lesion (Auto 82%)', threshold: 0, mode: 'percentile', pct: 0.82, color: 0xffc845, roughness: 0.22, opacity: 0.98 },
  };

  /** Compute effective numeric threshold for any CT HU or MRI signal volume. */
  function resolveThreshold(volume, presetKey = 'bone', customThreshold = null) {
    if (Number.isFinite(customThreshold)) return customThreshold;
    const preset = ISO_PRESETS[presetKey] || ISO_PRESETS.bone;
    if (preset.mode === 'percentile' || volume?.isHounsfield === false) {
      let minV = Infinity;
      let maxV = -Infinity;
      const vox = volume?.voxels || [];
      for (let i = 0; i < vox.length; i++) {
        if (vox[i] < minV) minV = vox[i];
        if (vox[i] > maxV) maxV = vox[i];
      }
      if (!Number.isFinite(minV)) return 0;
      const pct = preset.pct ?? (presetKey === 'vessels' || presetKey === 'mri_lesion' ? 0.78 : 0.48);
      return minV + (maxV - minV) * pct;
    }
    return preset.threshold;
  }

  /**
   * Extract a smooth 3D anatomical surface mesh from a 3D voxel volume (CT or MRI).
   * Automatically downsamples huge volumes to <= 44^3 for real-time WebGL responsiveness,
   * extracts outward-oriented boundary quads (triangulated) via voxel face culling,
   * and applies 2 passes of Taubin/Laplacian vertex smoothing so the anatomy looks organic!
   */
  function extractIsoSurfaceMesh(volume, opts = {}) {
    if (!volume?.ok || !volume.voxels?.length) {
      return { ok: false, error: 'Valid 3D volume required for iso-surface reconstruction.' };
    }
    const presetKey = opts.preset || (volume.isHounsfield === false ? 'mri_cortex' : 'bone');
    const preset = ISO_PRESETS[presetKey] || ISO_PRESETS.bone;
    const threshold = resolveThreshold(volume, presetKey, opts.threshold);
    const belowMode = preset.mode === 'below';
    const maxDim = Math.max(12, Math.min(48, opts.maxDim || 36));
    const smoothIters = opts.smoothIterations ?? 2;

    const { cols, rows, depth, voxels } = volume;
    const sx = Math.min(cols, maxDim);
    const sy = Math.min(rows, maxDim);
    const sz = Math.min(depth, maxDim);

    // Resample into binary occupancy grid (1 = inside anatomical structure, 0 = outside)
    const occ = new Uint8Array(sx * sy * sz);
    let insideCount = 0;
    const idx3 = (x, y, z) => (z * sy + y) * sx + x;

    for (let z = 0; z < sz; z++) {
      const vz = Math.min(depth - 1, Math.floor((z / Math.max(1, sz - 1)) * (depth - 1)));
      for (let y = 0; y < sy; y++) {
        const vy = Math.min(rows - 1, Math.floor((y / Math.max(1, sy - 1)) * (rows - 1)));
        for (let x = 0; x < sx; x++) {
          const vx = Math.min(cols - 1, Math.floor((x / Math.max(1, sx - 1)) * (cols - 1)));
          const val = voxels[(vz * rows + vy) * cols + vx];
          const isIn = belowMode ? (val <= threshold && val > -940) : val >= threshold;
          if (isIn) {
            occ[idx3(x, y, z)] = 1;
            insideCount++;
          }
        }
      }
    }

    if (insideCount === 0) {
      return { ok: false, error: `No voxels matched threshold ${Math.round(threshold)}. Try lowering threshold or switching preset.` };
    }

    // Shared corner vertex lattice for fast deduplicated surface extraction & smooth shading
    const nx = sx + 1;
    const ny = sy + 1;
    const nz = sz + 1;
    const cornerMap = new Int32Array(nx * ny * nz).fill(-1);
    const positions = [];
    const indices = [];

    const scaleX = opts.worldWidth || 28;
    const scaleY = opts.worldHeight || 28;
    const scaleZ = opts.worldDepth || 18;

    const getCorner = (cx, cy, cz) => {
      const key = (cz * ny + cy) * nx + cx;
      const existing = cornerMap[key];
      if (existing >= 0) return existing;
      const id = positions.length / 3;
      cornerMap[key] = id;
      positions.push(
        ((cx / sx) - 0.5) * scaleX,
        (0.5 - (cy / sy)) * scaleY,
        ((cz / sz) - 0.5) * scaleZ
      );
      return id;
    };

    const addQuad = (a, b, c, d) => {
      indices.push(a, b, c, a, c, d);
    };

    const isSolid = (x, y, z) => {
      if (x < 0 || y < 0 || z < 0 || x >= sx || y >= sy || z >= sz) return 0;
      return occ[idx3(x, y, z)];
    };

    for (let z = 0; z < sz; z++) {
      for (let y = 0; y < sy; y++) {
        for (let x = 0; x < sx; x++) {
          if (!occ[idx3(x, y, z)]) continue;

          // +Z face (anterior/superior)
          if (!isSolid(x, y, z + 1)) {
            addQuad(getCorner(x, y, z + 1), getCorner(x, y + 1, z + 1), getCorner(x + 1, y + 1, z + 1), getCorner(x + 1, y, z + 1));
          }
          // -Z face
          if (!isSolid(x, y, z - 1)) {
            addQuad(getCorner(x, y, z), getCorner(x + 1, y, z), getCorner(x + 1, y + 1, z), getCorner(x, y + 1, z));
          }
          // +X face
          if (!isSolid(x + 1, y, z)) {
            addQuad(getCorner(x + 1, y, z), getCorner(x + 1, y, z + 1), getCorner(x + 1, y + 1, z + 1), getCorner(x + 1, y + 1, z));
          }
          // -X face
          if (!isSolid(x - 1, y, z)) {
            addQuad(getCorner(x, y, z), getCorner(x, y + 1, z), getCorner(x, y + 1, z + 1), getCorner(x, y, z + 1));
          }
          // +Y face (remember y maps downward in world Y!)
          if (!isSolid(x, y + 1, z)) {
            addQuad(getCorner(x, y + 1, z), getCorner(x + 1, y + 1, z), getCorner(x + 1, y + 1, z + 1), getCorner(x, y + 1, z + 1));
          }
          // -Y face
          if (!isSolid(x, y - 1, z)) {
            addQuad(getCorner(x, y, z), getCorner(x, y, z + 1), getCorner(x + 1, y, z + 1), getCorner(x + 1, y, z));
          }
        }
      }
    }

    const vertCount = positions.length / 3;
    const posArr = new Float32Array(positions);

    // Build adjacency list & apply Laplacian smoothing to convert blocky voxels into organic 3D anatomy!
    if (smoothIters > 0 && vertCount > 0) {
      const adj = Array.from({ length: vertCount }, () => []);
      for (let i = 0; i < indices.length; i += 3) {
        const a = indices[i];
        const b = indices[i + 1];
        const c = indices[i + 2];
        adj[a].push(b, c);
        adj[b].push(a, c);
        adj[c].push(a, b);
      }
      const scratch = new Float32Array(posArr.length);
      const lambda = 0.48;
      for (let iter = 0; iter < smoothIters; iter++) {
        for (let v = 0; v < vertCount; v++) {
          const nb = adj[v];
          if (!nb.length) {
            scratch[v * 3] = posArr[v * 3];
            scratch[v * 3 + 1] = posArr[v * 3 + 1];
            scratch[v * 3 + 2] = posArr[v * 3 + 2];
            continue;
          }
          let mx = 0;
          let my = 0;
          let mz = 0;
          for (let k = 0; k < nb.length; k++) {
            const ni = nb[k] * 3;
            mx += posArr[ni];
            my += posArr[ni + 1];
            mz += posArr[ni + 2];
          }
          const inv = 1 / nb.length;
          const vi = v * 3;
          scratch[vi] = posArr[vi] + lambda * (mx * inv - posArr[vi]);
          scratch[vi + 1] = posArr[vi + 1] + lambda * (my * inv - posArr[vi + 1]);
          scratch[vi + 2] = posArr[vi + 2] + lambda * (mz * inv - posArr[vi + 2]);
        }
        posArr.set(scratch);
      }
    }

    return {
      ok: true,
      presetKey,
      presetLabel: preset.label,
      threshold: Math.round(threshold),
      color: preset.color,
      roughness: preset.roughness,
      opacity: preset.opacity,
      vertexCount: vertCount,
      triangleCount: indices.length / 3,
      voxelOccupancy: insideCount,
      positions: posArr,
      indices: new Uint32Array(indices),
    };
  }

  /** Build a Three.js Group containing primary anatomy surface (+ optional MRI/CT bright lesion overlay!). */
  function buildThreeVolumeMesh(THREE, volume, opts = {}, pbrTextures = null) {
    const group = new THREE.Group();
    const mainPreset =
      opts.preset && opts.preset !== 'auto'
        ? opts.preset
        : volume.isHounsfield === false
          ? 'mri_cortex'
          : 'bone';
    const scale = opts.scale || 26;
    const main = extractIsoSurfaceMesh(volume, {
      preset: mainPreset,
      threshold: opts.threshold,
      maxDim: opts.maxDim || 34,
      smoothIterations: opts.smoothPasses ?? 3,
      worldWidth: scale,
      worldHeight: scale,
      worldDepth: Math.round(scale * 0.58),
    });
    if (!main.ok) return { ok: false, error: main.error, group };

    const makeMesh = (surf, customMatOpts = {}) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(surf.positions, 3));
      geo.setIndex(new THREE.BufferAttribute(surf.indices, 1));
      geo.computeVertexNormals();

      const MatCtor = THREE.MeshPhysicalMaterial || THREE.MeshStandardMaterial;
      const transparent = (customMatOpts.opacity ?? surf.opacity) < 0.99;
      const mOpts = {
        color: customMatOpts.color ?? surf.color,
        roughness: customMatOpts.roughness ?? surf.roughness,
        metalness: 0.05,
        bumpMap: pbrTextures?.visceraBump || null,
        bumpScale: 0.14,
        transparent,
        opacity: customMatOpts.opacity ?? surf.opacity,
        depthWrite: !transparent,
        side: THREE.DoubleSide,
        envMapIntensity: 1.35,
      };
      if (customMatOpts.emissive !== undefined) {
        mOpts.emissive = new THREE.Color(customMatOpts.emissive);
        mOpts.emissiveIntensity = customMatOpts.emissiveIntensity ?? 0.38;
      }
      if (THREE.MeshPhysicalMaterial) {
        mOpts.clearcoat = customMatOpts.clearcoat ?? 0.65;
        mOpts.clearcoatRoughness = 0.16;
      }
      const mat = new MatCtor(mOpts);
      mat.__pbrUpgraded = true;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = !transparent;
      mesh.receiveShadow = true;
      return mesh;
    };

    // For MRI Brain volumes in Cortex mode, render translucent cortex shell + bright glowing hyperintense lesion core!
    let lesionInfo = null;
    if (volume.isHounsfield === false && mainPreset === 'mri_cortex') {
      const lesion = extractIsoSurfaceMesh(volume, {
        preset: 'mri_lesion',
        maxDim: opts.maxDim || 34,
        smoothIterations: opts.smoothPasses ?? 3,
        worldWidth: scale,
        worldHeight: scale,
        worldDepth: Math.round(scale * 0.58),
      });
      if (lesion.ok && lesion.triangleCount > 12 && lesion.voxelOccupancy < main.voxelOccupancy * 0.45) {
        group.add(makeMesh(main, { opacity: 0.42, clearcoat: 0.35 }));
        group.add(
          makeMesh(lesion, {
            color: 0xffc13b,
            emissive: 0xd96b08,
            emissiveIntensity: 0.48,
            opacity: 0.98,
            clearcoat: 0.92,
            roughness: 0.18,
          })
        );
        lesionInfo = { triangles: lesion.triangleCount, threshold: lesion.threshold };
      } else {
        group.add(makeMesh(main));
      }
    } else {
      group.add(makeMesh(main));
    }

    return {
      ok: true,
      group,
      summary: {
        modality: volume.modality || 'CT',
        preset: mainPreset,
        presetKey: mainPreset,
        label: main.presetLabel,
        presetLabel: main.presetLabel,
        threshold: main.threshold,
        vertexCount: main.vertexCount,
        triangleCount: main.triangleCount + (lesionInfo?.triangles || 0),
        hasLesionOverlay: Boolean(lesionInfo),
      },
    };
  }

  const api = {
    ISO_PRESETS,
    resolveThreshold,
    extractIsoSurfaceMesh,
    buildThreeVolumeMesh,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.OmegaVolume3D = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
