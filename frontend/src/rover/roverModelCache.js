/**
 * roverModelCache.js
 * Shared singleton downloader, parser, and safe-cloning cache for `/nasa_curiosity_clean.glb`.
 *
 * Allows RootLayout to quietly fetch and pre-parse Curiosity in the background
 * on first website load while allowing `/rover` to either attach seamlessly to an
 * in-flight transfer (without duplicate requests) or instantiate a cached clone
 * synchronously on mount.
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export const ROVER_GLB_URL = '/nasa_curiosity_clean.glb';
export const KNOWN_ROVER_GLB_BYTES = 8758380;

const CACHE_GLOBAL_KEY = '__pyrosRoverModelCache';

function createInitialState() {
  return {
    status: 'idle', // 'idle' | 'loading' | 'ready' | 'error'
    progressPct: 0,
    isForeground: false,
    parsedAsset: null, // { scene: THREE.Group, animations: THREE.AnimationClip[] }
    promise: null,
    error: null,
    progressListeners: new Set(),
    resolveIdleGate: null,
  };
}

function getCacheState() {
  if (typeof globalThis !== 'undefined') {
    if (!globalThis[CACHE_GLOBAL_KEY]) {
      globalThis[CACHE_GLOBAL_KEY] = createInitialState();
    }
    return globalThis[CACHE_GLOBAL_KEY];
  }
  return fallbackState;
}

const fallbackState = createInitialState();

function emitProgress(state, pct) {
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  if (clamped <= state.progressPct && clamped !== 100) return;
  state.progressPct = clamped;
  state.progressListeners.forEach((listener) => {
    try {
      listener(clamped);
    } catch {
      // Ignore listener errors
    }
  });
}

function promoteIdleGate(state) {
  if (typeof state.resolveIdleGate === 'function') {
    const release = state.resolveIdleGate;
    state.resolveIdleGate = null;
    release();
  }
}

function waitForIdleOrPromotion(state) {
  if (state.isForeground) return Promise.resolve();

  return new Promise((resolve) => {
    let settled = false;
    let idleHandle = null;
    let timeoutHandle = null;

    const finish = () => {
      if (settled) return;
      settled = true;
      state.resolveIdleGate = null;
      if (idleHandle !== null && typeof globalThis.cancelIdleCallback === 'function') {
        globalThis.cancelIdleCallback(idleHandle);
      }
      if (timeoutHandle !== null) {
        globalThis.clearTimeout(timeoutHandle);
      }
      resolve();
    };

    state.resolveIdleGate = finish;

    if (typeof globalThis.requestIdleCallback === 'function') {
      idleHandle = globalThis.requestIdleCallback(finish, { timeout: 600 });
    } else {
      timeoutHandle = globalThis.setTimeout(finish, 60);
    }
  });
}

async function fetchGlbArrayBuffer(url, state, fetchFn) {
  const fetchOptions = {
    credentials: 'same-origin',
    priority: state.isForeground ? 'high' : 'low',
  };

  const response = await fetchFn(url, fetchOptions);
  if (!response || !response.ok) {
    const statusText = response ? `HTTP ${response.status}` : 'Network error';
    throw new Error(`Unable to fetch ${url} (${statusText})`);
  }

  const headerLength = response.headers?.get?.('content-length');
  const parsedLength = headerLength ? Number.parseInt(headerLength, 10) : 0;
  const hasExactLength = Number.isFinite(parsedLength) && parsedLength > 0;
  const expectedBytes = hasExactLength ? parsedLength : KNOWN_ROVER_GLB_BYTES;

  if (response.body && typeof response.body.getReader === 'function') {
    const reader = response.body.getReader();
    const chunks = [];
    let receivedBytes = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;

      chunks.push(value);
      receivedBytes += value.byteLength;

      const denominator = Math.max(expectedBytes, receivedBytes);
      const rawRatio = receivedBytes / denominator;
      const cappedRatio = hasExactLength ? Math.min(1, rawRatio) : Math.min(0.98, rawRatio);
      emitProgress(state, Math.max(1, Math.round(cappedRatio * 90)));
    }

    emitProgress(state, 90);

    const combined = new Uint8Array(receivedBytes);
    let offset = 0;
    for (const chunk of chunks) {
      combined.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return combined.buffer;
  }

  emitProgress(state, Math.max(state.progressPct, 45));
  const arrayBuffer = await response.arrayBuffer();
  emitProgress(state, 90);
  return arrayBuffer;
}

function defaultParseGltf(arrayBuffer, resourcePath) {
  const loader = new GLTFLoader();
  return new Promise((resolve, reject) => {
    loader.parse(arrayBuffer, resourcePath, resolve, reject);
  });
}

/**
 * Clones a parsed GLTF template so each scene instance receives isolated node
 * transforms, materials, and texture wrappers while safely reusing decoded
 * ImageBitmap sources and read-only geometry buffers / animation clips.
 *
 * @param {{ scene: THREE.Object3D, animations?: THREE.AnimationClip[] }} parsedAsset
 * @returns {{ scene: THREE.Object3D, animations: THREE.AnimationClip[] }}
 */
export function cloneCuriosityAsset(parsedAsset) {
  const clonedScene = parsedAsset.scene.clone(true);
  const materialMap = new Map();
  const textureMap = new Map();

  const cloneTexture = (tex) => {
    if (!tex || !tex.isTexture) return tex;
    if (textureMap.has(tex)) return textureMap.get(tex);
    const cloned = tex.clone();
    textureMap.set(tex, cloned);
    return cloned;
  };

  const cloneMaterial = (mat) => {
    if (!mat || !mat.isMaterial) return mat;
    if (materialMap.has(mat)) return materialMap.get(mat);
    const cloned = mat.clone();
    for (const key of Object.keys(cloned)) {
      const val = cloned[key];
      if (val && typeof val === 'object' && val.isTexture) {
        cloned[key] = cloneTexture(val);
      }
    }
    materialMap.set(mat, cloned);
    return cloned;
  };

  clonedScene.traverse((node) => {
    if (!node.isMesh || !node.material) return;
    if (Array.isArray(node.material)) {
      node.material = node.material.map(cloneMaterial);
    } else {
      node.material = cloneMaterial(node.material);
    }
  });

  return {
    scene: clonedScene,
    animations: parsedAsset.animations || [],
  };
}

function runLoadPipeline(state, { fetchFn, parseGltfFn }) {
  state.status = 'loading';
  state.progressPct = 0;
  state.error = null;

  const pipeline = (async () => {
    try {
      const arrayBuffer = await fetchGlbArrayBuffer(ROVER_GLB_URL, state, fetchFn);

      if (!state.isForeground) {
        await waitForIdleOrPromotion(state);
      }

      emitProgress(state, 92);
      const gltf = await parseGltfFn(arrayBuffer, '/');
      if (!gltf || !gltf.scene) {
        throw new Error('Parsed Curiosity GLTF is missing root scene');
      }

      state.parsedAsset = {
        scene: gltf.scene,
        animations: gltf.animations || [],
      };
      state.status = 'ready';
      state.error = null;
      emitProgress(state, 100);
      return state.parsedAsset;
    } catch (err) {
      const normalizedErr = err instanceof Error ? err : new Error(String(err || 'Failed to load Curiosity GLB'));
      state.promise = null;
      promoteIdleGate(state);

      if (state.isForeground) {
        state.status = 'error';
        state.error = normalizedErr;
        throw normalizedErr;
      }

      // Silent recovery for background preloads so opening /rover later starts cleanly
      state.status = 'idle';
      state.progressPct = 0;
      state.error = null;
      return null;
    }
  })();

  state.promise = pipeline;
  return pipeline;
}

/**
 * Returns the current cache readiness & percentage progress.
 */
export function getCuriosityCacheStatus() {
  const state = getCacheState();
  return {
    status: state.status,
    progressPct: state.progressPct,
  };
}

/**
 * Synchronously returns a freshly cloned Curiosity asset if background preloading
 * has already finished parsing, or null otherwise.
 */
export function getCachedCuriosityInstance() {
  const state = getCacheState();
  if (state.status !== 'ready' || !state.parsedAsset) return null;
  return cloneCuriosityAsset(state.parsedAsset);
}

/**
 * Quietly preloads and pre-parses `/nasa_curiosity_clean.glb` in the background.
 * Never rejects; transient network failures reset cleanly so `/rover` can retry.
 *
 * @param {Object} [options]
 * @param {typeof fetch} [options.fetchFn]
 * @param {(buf: ArrayBuffer, path: string) => Promise<any>} [options.parseGltfFn]
 * @returns {Promise<void>}
 */
export async function preloadCuriosityModel(options = {}) {
  const state = getCacheState();
  if (state.status === 'ready' && state.parsedAsset) return;
  if (state.status === 'loading' && state.promise) {
    await state.promise.catch(() => {});
    return;
  }

  const fetchFn = options.fetchFn || globalThis.fetch?.bind(globalThis);
  if (typeof fetchFn !== 'function') return;
  const parseGltfFn = options.parseGltfFn || defaultParseGltf;

  state.isForeground = false;
  await runLoadPipeline(state, { fetchFn, parseGltfFn }).catch(() => {});
}

/**
 * Loads `/nasa_curiosity_clean.glb` for active rendering on `/rover`, reusing any
 * cached parse result or joining an in-flight background download/parse with live
 * progress updates.
 *
 * @param {Object} [options]
 * @param {(progressPct: number) => void} [options.onProgress]
 * @param {boolean} [options.forceRetry]
 * @param {typeof fetch} [options.fetchFn]
 * @param {(buf: ArrayBuffer, path: string) => Promise<any>} [options.parseGltfFn]
 * @returns {Promise<{ scene: THREE.Object3D, animations: THREE.AnimationClip[] }>}
 */
export async function loadCuriosityModelCached(options = {}) {
  const { onProgress, forceRetry = false } = options;
  const state = getCacheState();

  if (forceRetry) {
    promoteIdleGate(state);
    state.status = 'idle';
    state.progressPct = 0;
    state.parsedAsset = null;
    state.promise = null;
    state.error = null;
  }

  if (state.status === 'ready' && state.parsedAsset) {
    if (typeof onProgress === 'function') onProgress(100);
    return cloneCuriosityAsset(state.parsedAsset);
  }

  state.isForeground = true;
  promoteIdleGate(state);

  let listener = null;
  if (typeof onProgress === 'function') {
    listener = onProgress;
    state.progressListeners.add(listener);
    if (state.progressPct > 0) {
      onProgress(state.progressPct);
    }
  }

  try {
    let activePromise = state.status === 'loading' ? state.promise : null;
    if (!activePromise) {
      const fetchFn = options.fetchFn || globalThis.fetch?.bind(globalThis);
      if (typeof fetchFn !== 'function') {
        throw new Error('Fetch API is unavailable in this environment');
      }
      const parseGltfFn = options.parseGltfFn || defaultParseGltf;
      activePromise = runLoadPipeline(state, { fetchFn, parseGltfFn });
    }

    const parsedAsset = await activePromise;
    if (!parsedAsset) {
      throw new Error('Failed to load Curiosity GLB');
    }
    return cloneCuriosityAsset(parsedAsset);
  } finally {
    if (listener) {
      state.progressListeners.delete(listener);
    }
  }
}

/**
 * Resets singleton cache state (intended strictly for automated unit tests).
 */
export function resetRoverModelCacheForTests() {
  const fresh = createInitialState();
  if (typeof globalThis !== 'undefined') {
    globalThis[CACHE_GLOBAL_KEY] = fresh;
  }
}
