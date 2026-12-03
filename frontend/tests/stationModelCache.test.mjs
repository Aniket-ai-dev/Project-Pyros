import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import {
  KNOWN_STATION_GLB_BYTES,
  getCachedStationInstance,
  getStationCacheStatus,
  loadStationModelCached,
  preloadStationModel,
  resetStationModelCacheForTests,
} from '../src/station/stationModelCache.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REAL_GLB_PATH = path.resolve(__dirname, '..', 'public', 'iss_international_space_station.glb');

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

function createMockIssScene() {
  const root = new THREE.Group();
  root.name = 'ISS';
  const geo = new THREE.BoxGeometry(1, 0.4, 0.8);
  const fakeImage = { width: 64, height: 64, tag: 'iss-tex' };
  const tex = new THREE.Texture(fakeImage);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({
    name: 'issesa_with_Tex',
    map: tex,
    roughness: 0.2,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'lab_module';
  root.add(mesh);
  return { scene: root, animations: [] };
}

test.beforeEach(() => {
  resetStationModelCacheForTests();
});

test('deduplicates concurrent station preload and foreground load into a single fetch', async () => {
  let fetchCalls = 0;
  let parseCalls = 0;
  let releaseFirstChunk;
  const firstChunkGate = new Promise((resolve) => {
    releaseFirstChunk = resolve;
  });

  const fetchFn = async (_url, init) => {
    fetchCalls++;
    assert.equal(init.priority, 'low');
    await firstChunkGate;
    return createStreamingResponse([new Uint8Array([1, 2, 3, 4]), new Uint8Array([5, 6, 7, 8])], {
      contentLength: 8,
    });
  };

  const parseGltfFn = async (buf) => {
    parseCalls++;
    assert.equal(buf.byteLength, 8);
    return createMockIssScene();
  };

  const preloadPromise = preloadStationModel({ fetchFn, parseGltfFn });
  const fgProgress = [];
  const fgPromise = loadStationModelCached({
    fetchFn,
    parseGltfFn,
    onProgress: (pct) => fgProgress.push(pct),
  });

  releaseFirstChunk();
  const [_, fgAsset] = await Promise.all([preloadPromise, fgPromise]);

  assert.equal(fetchCalls, 1);
  assert.equal(parseCalls, 1);
  assert.equal(getStationCacheStatus().status, 'ready');
  assert.equal(getStationCacheStatus().progressPct, 100);
  assert.equal(fgAsset.animations.length, 0);
  assert.equal(fgProgress[fgProgress.length - 1], 100);

  const instant = getCachedStationInstance();
  assert.ok(instant);
  assert.equal(fetchCalls, 1);
});

test('streams progress without Content-Length and recovers cleanly on retry', async () => {
  let attempt = 0;
  const halfKnown = new Uint8Array(Math.floor(KNOWN_STATION_GLB_BYTES / 2));
  const restKnown = new Uint8Array(KNOWN_STATION_GLB_BYTES - halfKnown.length);

  const fetchFn = async () => {
    attempt++;
    if (attempt === 1) {
      throw new Error('Offline');
    }
    return createStreamingResponse([halfKnown, restKnown], { contentLength: null });
  };

  await assert.rejects(
    loadStationModelCached({
      fetchFn,
      parseGltfFn: async () => createMockIssScene(),
    }),
    /Offline/,
  );
  assert.equal(getStationCacheStatus().status, 'error');

  const progress = [];
  const recovered = await loadStationModelCached({
    forceRetry: true,
    fetchFn,
    parseGltfFn: async () => createMockIssScene(),
    onProgress: (pct) => progress.push(pct),
  });

  assert.ok(recovered.scene);
  assert.ok(progress.some((p) => p >= 40 && p <= 55));
  assert.equal(progress[progress.length - 1], 100);
  assert.equal(getStationCacheStatus().status, 'ready');
});

test('loads, clones, inspects lab modules, and disposes real iss_international_space_station.glb', async () => {
  const fileBuf = fs.readFileSync(REAL_GLB_PATH);
  assert.equal(fileBuf.byteLength, KNOWN_STATION_GLB_BYTES);

  const origSelf = globalThis.self;
  const origCreateImageBitmap = globalThis.createImageBitmap;
  const origFetch = globalThis.fetch;

  const glbBytes = new Uint8Array(fileBuf.buffer, fileBuf.byteOffset, fileBuf.byteLength);
  const chunkSize = 2 * 1024 * 1024;
  const glbChunks = [];
  for (let i = 0; i < glbBytes.byteLength; i += chunkSize) {
    glbChunks.push(glbBytes.subarray(i, Math.min(i + chunkSize, glbBytes.byteLength)));
  }

  let glbFetchCount = 0;
  globalThis.self = globalThis;
  globalThis.createImageBitmap = async (blob) => ({ width: 128, height: 128, close() {}, size: blob.size });
  globalThis.fetch = async (url, init) => {
    const strUrl = String(url);
    if (strUrl.startsWith('blob:')) {
      return new Response(new Uint8Array([137, 80, 78, 71]), { status: 200 });
    }
    if (strUrl.includes('iss_international_space_station.glb')) {
      glbFetchCount++;
      return createStreamingResponse(glbChunks, { contentLength: glbBytes.byteLength });
    }
    return origFetch(url, init);
  };

  try {
    const visit1 = await loadStationModelCached();
    assert.equal(glbFetchCount, 1);
    assert.equal(visit1.animations.length, 0);

    let meshCount = 0;
    let hasColumbus = false;
    let hasDestiny = false;
    visit1.scene.traverse((node) => {
      if (node.isMesh) {
        meshCount++;
        const matName = node.material?.name || '';
        if (matName === 'issesa_with_Tex') hasColumbus = true;
        if (matName === 'issusa_with_Tex' || matName === 'issmb_with_Tex') hasDestiny = true;
      }
    });
    assert.equal(meshCount, 50);
    assert.equal(hasColumbus, true);
    assert.equal(hasDestiny, true);

    // Dispose visit1 as if unmounting /station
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

    // Re-entry clone works with zero extra fetch
    const visit2 = getCachedStationInstance();
    assert.ok(visit2);
    assert.equal(glbFetchCount, 1);
  } finally {
    globalThis.self = origSelf;
    globalThis.createImageBitmap = origCreateImageBitmap;
    globalThis.fetch = origFetch;
  }
});
