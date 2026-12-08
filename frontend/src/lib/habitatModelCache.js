/**
 * habitatModelCache.js
 * Shared singleton downloader, Draco parser, and combined assembly helper for
 * `/Habitat%20Demonstration%20Unit%20(part%201).glb` and
 * `/Habitat%20Demonstration%20Unit%20(part%202).glb`.
 *
 * Combining both parts into a single unified NASA Habitat Demonstration Unit (HDU):
 * 1. Equalizes the per-part Blender export node scales (0.3116 vs 0.5381) so Part 1
 *    snaps concentrically onto Part 2's truss deck, side cradle, and stairs.
 * 2. Resets the accidental `KHR_materials_transmission` (`transmissionFactor: 1`)
 *    flag on `lambert2SG` / `lambert3SG` so opaque painted metal & yellow stairs
 *    render solidly with proper PBR shading and crisp surface shadows.
 * 3. Scales uniformly to scene-proportioned habitat dimensions (8.48 m core, 12.14 m tall)
 *    and grounds footpads flush at y = 0.
 */

import * as THREE from 'three';
import { cloneGltfAsset, createGlbModelCache } from './glbModelCache.js';

export const HABITAT_PART1_URL = '/Habitat%20Demonstration%20Unit%20(part%201).glb';
export const HABITAT_PART2_URL = '/Habitat%20Demonstration%20Unit%20(part%202).glb';
export const KNOWN_HABITAT_PART1_BYTES = 516748;
export const KNOWN_HABITAT_PART2_BYTES = 710988;
export const DEFAULT_HABITAT_METRIC_SCALE = 0.0165;

const part1Cache = createGlbModelCache({
  globalKey: '__pyrosHabitatPart1Cache',
  url: HABITAT_PART1_URL,
  knownBytes: KNOWN_HABITAT_PART1_BYTES,
  label: 'NASA HDU Part 1',
  useDraco: true,
});

const part2Cache = createGlbModelCache({
  globalKey: '__pyrosHabitatPart2Cache',
  url: HABITAT_PART2_URL,
  knownBytes: KNOWN_HABITAT_PART2_BYTES,
  label: 'NASA HDU Part 2',
  useDraco: true,
});

function normalizeHabitatMaterial(mat, anisotropy) {
  if (!mat || !mat.isMaterial) return mat;

  // Replace MeshPhysicalMaterial transmission artifact (Blender Maya-lambert export sets transmission = 1)
  if ('transmission' in mat) mat.transmission = 0;
  if ('thickness' in mat) mat.thickness = 0;
  if ('ior' in mat) mat.ior = 1.5;
  if ('specularIntensity' in mat) mat.specularIntensity = 0.35;

  mat.transparent = false;
  mat.opacity = 1.0;
  mat.depthWrite = true;
  mat.side = THREE.DoubleSide;

  if ('roughness' in mat) mat.roughness = 0.58;
  if ('metalness' in mat) mat.metalness = 0.16;
  if ('envMapIntensity' in mat) mat.envMapIntensity = 0.78;

  if (mat.map) {
    mat.map.colorSpace = THREE.SRGBColorSpace;
    mat.map.anisotropy = anisotropy;
    mat.map.needsUpdate = true;
  }

  mat.needsUpdate = true;
  return mat;
}

function normalizeHabitatPartTree(partScene, anisotropy) {
  partScene.scale.set(1, 1, 1);

  partScene.traverse((node) => {
    // Both parts share identical +90deg X rotation and raw centimeter geometry,
    // but were exported with mismatched node scales (0.3116 vs 0.5381).
    if (node.isMesh || (node.name && node.name.startsWith('HDU_'))) {
      node.scale.set(1, 1, 1);
    }

    if (node.isMesh) {
      node.castShadow = true;
      node.receiveShadow = true;

      if (Array.isArray(node.material)) {
        node.material = node.material.map((m) => normalizeHabitatMaterial(m, anisotropy));
      } else if (node.material) {
        node.material = normalizeHabitatMaterial(node.material, anisotropy);
      }
    }
  });
}

/**
 * Combines cloned Part 1 and Part 2 GLTF scenes into one grounded, scaled,
 * opaque PBR Habitat Demonstration Unit group ready for Three.js insertion.
 */
export function assembleCombinedHabitatUnit(part1Asset, part2Asset, options = {}) {
  const targetScale = options.targetScale ?? DEFAULT_HABITAT_METRIC_SCALE;
  const anisotropy = options.anisotropy ?? 8;

  const root = new THREE.Group();
  root.name = 'NASA_Habitat_Demonstration_Unit';

  const scaledHolder = new THREE.Group();
  scaledHolder.name = 'HDU_Metric_Assembly';

  const p1Scene = part1Asset.scene;
  const p2Scene = part2Asset.scene;
  p1Scene.name = 'HDU_Part1';
  p2Scene.name = 'HDU_Part2';

  normalizeHabitatPartTree(p1Scene, anisotropy);
  normalizeHabitatPartTree(p2Scene, anisotropy);

  scaledHolder.add(p2Scene);
  scaledHolder.add(p1Scene);
  scaledHolder.scale.setScalar(targetScale);
  scaledHolder.updateMatrixWorld(true);

  const initialBox = new THREE.Box3().setFromObject(scaledHolder);
  if (Number.isFinite(initialBox.min.y)) {
    scaledHolder.position.y = -initialBox.min.y;
  }

  root.add(scaledHolder);
  root.updateMatrixWorld(true);

  const finalBox = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  finalBox.getSize(size);
  finalBox.getCenter(center);

  root.userData.bounds = {
    min: finalBox.min.clone(),
    max: finalBox.max.clone(),
    size,
    center,
    topY: finalBox.max.y,
  };

  return root;
}

export function getHabitatUnitCacheStatus() {
  const s1 = part1Cache.getStatus();
  const s2 = part2Cache.getStatus();
  const pct = Math.round((s1.progressPct + s2.progressPct) * 0.5);

  if (s1.status === 'ready' && s2.status === 'ready') {
    return { status: 'ready', progressPct: 100 };
  }
  if (s1.status === 'error' || s2.status === 'error') {
    return { status: 'error', progressPct: pct };
  }
  if (s1.status === 'loading' || s2.status === 'loading') {
    return { status: 'loading', progressPct: pct };
  }
  return { status: 'idle', progressPct: pct };
}

export function getCachedCombinedHabitatUnit(options = {}) {
  const p1 = part1Cache.getCachedInstance();
  const p2 = part2Cache.getCachedInstance();
  if (!p1 || !p2) return null;
  return assembleCombinedHabitatUnit(p1, p2, options);
}

export async function preloadHabitatUnitModel(options = {}) {
  const part1Opts = options.part1Options || options;
  const part2Opts = options.part2Options || options;
  await Promise.all([
    part1Cache.preload(part1Opts),
    part2Cache.preload(part2Opts),
  ]);
}

export async function loadCombinedHabitatUnitCached(options = {}) {
  const { onProgress, forceRetry = false, targetScale, anisotropy, part1Options, part2Options } = options;
  let pct1 = 0;
  let pct2 = 0;

  const emitCombined = () => {
    if (typeof onProgress === 'function') {
      onProgress(Math.round((pct1 + pct2) * 0.5));
    }
  };

  const [p1, p2] = await Promise.all([
    part1Cache.loadCached({
      ...(part1Options || {}),
      forceRetry,
      onProgress: (p) => {
        pct1 = p;
        emitCombined();
      },
    }),
    part2Cache.loadCached({
      ...(part2Options || {}),
      forceRetry,
      onProgress: (p) => {
        pct2 = p;
        emitCombined();
      },
    }),
  ]);

  return assembleCombinedHabitatUnit(p1, p2, { targetScale, anisotropy });
}

export function disposeHabitatModelTree(root) {
  if (!root) return;
  root.traverse((obj) => {
    if (obj.geometry) {
      obj.geometry.dispose();
    }
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => {
        if (!m) return;
        for (const key of Object.keys(m)) {
          const val = m[key];
          if (val && typeof val === 'object' && val.isTexture) {
            val.dispose();
          }
        }
        if (typeof m.dispose === 'function') {
          m.dispose();
        }
      });
    }
  });
}

export const cloneHabitatAsset = cloneGltfAsset;

export function resetHabitatModelCacheForTests() {
  part1Cache.resetForTests();
  part2Cache.resetForTests();
}
