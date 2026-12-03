import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import {
  KNOWN_ROVER_GLB_BYTES,
  getCachedCuriosityInstance,
  getCuriosityCacheStatus,
  loadCuriosityModelCached,
  preloadCuriosityModel,
  resetRoverModelCacheForTests,
} from '../src/rover/roverModelCache.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REAL_GLB_PATH = path.resolve(__dirname, '..', 'public', 'nasa_curiosity_clean.glb');

function createStreamingResponse(chunks, { status = 200, contentLength = null } = {}) {
  const headers = new Map();
  if (contentLength !== null) {
    headers.set('content-length', String(contentLength));
  }

  let index = 0;
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (name) => headers.get(name.toLowerCase()) ?? null,
    },
    body: {
      getReader() {
        return {
          async read() {
            if (index >= chunks.length) {
              return { done: true, value: undefined };
            }
            const value = chunks[index++];
            return { done: false, value };
          },
        };
      },
    },
  };
}

function createMockGltfScene() {
  const root = new THREE.Group();
  root.name = 'CuriosityRoot';

  const body = new THREE.Group();
  body.name = 'body';

  const geo = new THREE.BoxGeometry(1, 1, 1);
  const fakeImage = { width: 64, height: 64, tag: 'curiosity-tex' };
  const tex = new THREE.Texture(fakeImage);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;

  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.6,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'wheel_fl';
  body.add(mesh);
  root.add(body);

  const clip = new THREE.AnimationClip('Take 01', 20.67, []);
  return { scene: root, animations: [clip] };
}

test.beforeEach(() => {
  resetRoverModelCacheForTests();
});

test('deduplicates concurrent preload and foreground load into a single fetch', async () => {
  let fetchCalls = 0;
  let parseCalls = 0;
  let releaseFirstChunk;
  const firstChunkGate = new Promise((resolve) => {
    releaseFirstChunk = resolve;
  });

  const chunkA = new Uint8Array([1, 2, 3, 4]);
  const chunkB = new Uint8Array([5, 6, 7, 8]);

  const fetchFn = async (_url, init) => {
    fetchCalls++;
    assert.equal(init.priority, 'low');
    await firstChunkGate;
    return createStreamingResponse([chunkA, chunkB], { contentLength: 8 });
  };

  const parseGltfFn = async (buf) => {
    parseCalls++;
    assert.equal(buf.byteLength, 8);
    return createMockGltfScene();
  };

  const preloadPromise = preloadCuriosityModel({ fetchFn, parseGltfFn });

  const fgProgress = [];
  const fgPromise = loadCuriosityModelCached({
    fetchFn,
    parseGltfFn,
    onProgress: (pct) => fgProgress.push(pct),
  });

  releaseFirstChunk();
  const [_, fgAsset] = await Promise.all([preloadPromise, fgPromise]);

  assert.equal(fetchCalls, 1);
  assert.equal(parseCalls, 1);
  assert.equal(getCuriosityCacheStatus().status, 'ready');
  assert.equal(getCuriosityCacheStatus().progressPct, 100);
  assert.equal(fgAsset.animations.length, 1);
  assert.ok(fgProgress.includes(45));
  assert.ok(fgProgress.includes(90));
  assert.ok(fgProgress.includes(92));
  assert.equal(fgProgress[fgProgress.length - 1], 100);

  // Subsequent instant lookup hits cache with zero extra fetch/parse
  const instant = getCachedCuriosityInstance();
  assert.ok(instant);
  assert.equal(fetchCalls, 1);
  assert.equal(parseCalls, 1);
});

test('streams numeric progress cleanly when Content-Length header is absent', async () => {
  const halfKnown = new Uint8Array(Math.floor(KNOWN_ROVER_GLB_BYTES / 2));
  const restKnown = new Uint8Array(KNOWN_ROVER_GLB_BYTES - halfKnown.length);

  const progressEvents = [];
  const fetchFn = async (_url, init) => {
    assert.equal(init.priority, 'high');
    return createStreamingResponse([halfKnown, restKnown], { contentLength: null });
  };

  const asset = await loadCuriosityModelCached({
    fetchFn,
    parseGltfFn: async () => createMockGltfScene(),
    onProgress: (pct) => progressEvents.push(pct),
  });

  assert.ok(asset.scene);
  assert.ok(progressEvents.some((p) => p >= 40 && p <= 50), `Expected mid-download progress, got ${progressEvents}`);
  assert.equal(progressEvents[progressEvents.length - 1], 100);
});

test('background preload failure recovers silently and foreground retry succeeds', async () => {
  let attempt = 0;
  const fetchFn = async () => {
    attempt++;
    if (attempt === 1) {
      return createStreamingResponse([], { status: 503 });
    }
    if (attempt === 2) {
      throw new Error('Temporary offline');
    }
    return createStreamingResponse([new Uint8Array(16)], { contentLength: 16 });
  };

  // Attempt 1: quiet background failure must not reject
  await preloadCuriosityModel({
    fetchFn,
    parseGltfFn: async () => createMockGltfScene(),
  });
  assert.equal(getCuriosityCacheStatus().status, 'idle');
  assert.equal(getCuriosityCacheStatus().progressPct, 0);

  // Attempt 2: foreground load surfaces error
  await assert.rejects(
    loadCuriosityModelCached({
      fetchFn,
      parseGltfFn: async () => createMockGltfScene(),
    }),
    /Temporary offline/,
  );
  assert.equal(getCuriosityCacheStatus().status, 'error');

  // Attempt 3: forceRetry recovers cleanly
  const recovered = await loadCuriosityModelCached({
    forceRetry: true,
    fetchFn,
    parseGltfFn: async () => createMockGltfScene(),
  });
  assert.ok(recovered.scene);
  assert.equal(getCuriosityCacheStatus().status, 'ready');
});

test('cloned instances isolate transforms, materials, and texture disposal from template', async () => {
  await preloadCuriosityModel({
    fetchFn: async () => createStreamingResponse([new Uint8Array(16)], { contentLength: 16 }),
    parseGltfFn: async () => createMockGltfScene(),
  });

  const instance1 = await loadCuriosityModelCached();
  const instance2 = await loadCuriosityModelCached();
  assert.notEqual(instance1.scene, instance2.scene);

  const mesh1 = instance1.scene.getObjectByName('wheel_fl');
  const mesh2 = instance2.scene.getObjectByName('wheel_fl');
  assert.ok(mesh1 && mesh2);
  assert.notEqual(mesh1.material, mesh2.material);
  assert.notEqual(mesh1.material.map, mesh2.material.map);
  assert.equal(mesh1.material.map.source, mesh2.material.map.source);
  assert.equal(mesh1.material.map.flipY, false);

  // Mutate and dispose instance1 as if navigating away from /rover
  instance1.scene.position.y = 0.012;
  mesh1.material.envMapIntensity = 0.85;
  mesh1.material.map.anisotropy = 4;
  let disposedMat = false;
  let disposedTex = false;
  mesh1.material.addEventListener('dispose', () => {
    disposedMat = true;
  });
  mesh1.material.map.addEventListener('dispose', () => {
    disposedTex = true;
  });
  mesh1.material.dispose();
  mesh1.material.map.dispose();

  assert.equal(disposedMat, true);
  assert.equal(disposedTex, true);

  // Instance 2 and subsequent clones remain pristine
  assert.equal(instance2.scene.position.y, 0);
  assert.notEqual(mesh2.material.map.anisotropy, 4);
  assert.equal(mesh2.material.map.image.tag, 'curiosity-tex');

  const instance3 = getCachedCuriosityInstance();
  assert.ok(instance3);
  assert.equal(instance3.scene.position.y, 0);
  assert.equal(instance3.scene.getObjectByName('wheel_fl').material.map.image.tag, 'curiosity-tex');
});

test('promotes pending background idle parse immediately when foreground load requests it', async () => {
  const originalRequestIdleCallback = globalThis.requestIdleCallback;
  const originalCancelIdleCallback = globalThis.cancelIdleCallback;

  let idleScheduled = false;
  let idleCancelled = false;
  let parseCalls = 0;

  globalThis.requestIdleCallback = () => {
    idleScheduled = true;
    return 999;
  };
  globalThis.cancelIdleCallback = (id) => {
    if (id === 999) idleCancelled = true;
  };

  try {
    const preloadPromise = preloadCuriosityModel({
      fetchFn: async () => createStreamingResponse([new Uint8Array(8)], { contentLength: 8 }),
      parseGltfFn: async () => {
        parseCalls++;
        return createMockGltfScene();
      },
    });

    // Let fetch finish and pause at the idle gate
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(idleScheduled, true);
    assert.equal(parseCalls, 0);

    // Foreground load must immediately cancel the idle gate and parse without waiting
    const fgAsset = await loadCuriosityModelCached();
    await preloadPromise;

    assert.equal(idleCancelled, true);
    assert.equal(parseCalls, 1);
    assert.ok(fgAsset.scene);
  } finally {
    globalThis.requestIdleCallback = originalRequestIdleCallback;
    globalThis.cancelIdleCallback = originalCancelIdleCallback;
  }
});

test('preloads, parses, clones, animates, and safely disposes real nasa_curiosity_clean.glb', async () => {
  const fileBuf = fs.readFileSync(REAL_GLB_PATH);
  assert.equal(fileBuf.byteLength, KNOWN_ROVER_GLB_BYTES);

  const origSelf = globalThis.self;
  const origCreateImageBitmap = globalThis.createImageBitmap;
  const origFetch = globalThis.fetch;

  const glbBytes = new Uint8Array(fileBuf.buffer, fileBuf.byteOffset, fileBuf.byteLength);
  const chunkSize = 1024 * 1024;
  const glbChunks = [];
  for (let i = 0; i < glbBytes.byteLength; i += chunkSize) {
    glbChunks.push(glbBytes.subarray(i, Math.min(i + chunkSize, glbBytes.byteLength)));
  }

  let glbFetchCount = 0;
  globalThis.self = globalThis;
  globalThis.createImageBitmap = async (blob) => ({ width: 256, height: 256, close() {}, size: blob.size });
  globalThis.fetch = async (url, init) => {
    const strUrl = String(url);
    if (strUrl.startsWith('blob:')) {
      return new Response(new Uint8Array([137, 80, 78, 71]), { status: 200 });
    }
    if (strUrl.includes('nasa_curiosity_clean.glb')) {
      glbFetchCount++;
      assert.equal(init.priority, 'low');
      return createStreamingResponse(glbChunks, { contentLength: glbBytes.byteLength });
    }
    return origFetch(url, init);
  };

  try {
    await preloadCuriosityModel();
    assert.equal(glbFetchCount, 1);
    assert.equal(getCuriosityCacheStatus().status, 'ready');
    assert.equal(getCuriosityCacheStatus().progressPct, 100);

    // First simulated /rover mount: instant clone with zero extra network fetch
    const visit1 = await loadCuriosityModelCached();
    assert.equal(glbFetchCount, 1);

    let meshCount = 0;
    let wheelCount = 0;
    visit1.scene.traverse((node) => {
      if (node.isMesh) {
        meshCount++;
        if (node.name && node.name.toLowerCase().includes('wheel')) wheelCount++;
      }
    });
    assert.equal(meshCount, 102);
    assert.equal(wheelCount, 6);
    assert.ok(visit1.scene.getObjectByName('body'));

    const clip = visit1.animations.find((c) => c.name === 'Take 01');
    assert.ok(clip);
    const mixer1 = new THREE.AnimationMixer(visit1.scene);
    const action1 = mixer1.clipAction(clip);
    action1.play();
    action1.time = 10.0;
    mixer1.update(0);
    visit1.scene.updateMatrixWorld(true);

    // Dispose visit1 as if leaving /rover
    mixer1.stopAllAction();
    visit1.scene.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => {
          for (const key of Object.keys(m)) {
            if (m[key] && typeof m[key] === 'object' && m[key].isTexture) {
              m[key].dispose();
            }
          }
          m.dispose();
        });
      }
    });

    // Second simulated /rover mount: synchronous clone still works and animates cleanly
    const visit2 = getCachedCuriosityInstance();
    assert.ok(visit2);
    assert.equal(glbFetchCount, 1);
    const mixer2 = new THREE.AnimationMixer(visit2.scene);
    const action2 = mixer2.clipAction(clip);
    action2.play();
    action2.time = 10.0;
    mixer2.update(0);
    assert.ok(visit2.scene.getObjectByName('body'));
  } finally {
    globalThis.self = origSelf;
    globalThis.createImageBitmap = origCreateImageBitmap;
    globalThis.fetch = origFetch;
  }
});
