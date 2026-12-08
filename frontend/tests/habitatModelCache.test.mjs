import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  DEFAULT_HABITAT_METRIC_SCALE,
  KNOWN_HABITAT_PART1_BYTES,
  KNOWN_HABITAT_PART2_BYTES,
  assembleCombinedHabitatUnit,
  disposeHabitatModelTree,
  getCachedCombinedHabitatUnit,
  getHabitatUnitCacheStatus,
  loadCombinedHabitatUnitCached,
  preloadHabitatUnitModel,
  resetHabitatModelCacheForTests,
} from '../src/lib/habitatModelCache.js';
import { MoonBaseScene } from '../src/moon/MoonBaseScene.js';
import { MarsSurfaceScene } from '../src/mars/MarsSurfaceScene.js';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '..', 'public');
const PART1_GLB_PATH = path.join(PUBLIC_DIR, 'Habitat Demonstration Unit (part 1).glb');
const PART2_GLB_PATH = path.join(PUBLIC_DIR, 'Habitat Demonstration Unit (part 2).glb');
const DRACO_DIR = path.join(PUBLIC_DIR, 'draco', 'gltf');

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

function createMockPartAsset(name, scaleVal, boxMinY) {
  const root = new THREE.Group();
  root.name = 'Scene';
  const geo = new THREE.BoxGeometry(200, 300, 200);
  const tex = new THREE.Texture({ width: 64, height: 64, tag: name });
  const mat = new THREE.MeshPhysicalMaterial({
    name: `${name}_mat`,
    map: tex,
    transmission: 1,
    transparent: true,
    opacity: 0.5,
    ior: 1,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = name;
  mesh.scale.setScalar(scaleVal);
  mesh.position.y = boxMinY + 150 * scaleVal;
  root.add(mesh);
  return { scene: root, animations: [] };
}

function createNodeDracoLoader() {
  const wrapperCode = fs.readFileSync(path.join(DRACO_DIR, 'draco_wasm_wrapper.js'), 'utf8');
  const mod = { exports: {} };
  const fn = new Function('module', 'exports', 'require', '__dirname', '__filename', wrapperCode);
  fn(mod, mod.exports, require, DRACO_DIR, path.join(DRACO_DIR, 'draco_wasm_wrapper.js'));
  const wasmBinary = fs.readFileSync(path.join(DRACO_DIR, 'draco_decoder.wasm'));
  const decoderPromise = mod.exports({ wasmBinary });

  return {
    preload() {
      return decoderPromise;
    },
    async decodeDracoFile(bufferView, callback, threeAttributeMap, attributeTypeMap, _vertexColorSpace, onError) {
      try {
        const draco = await decoderPromise;
        const decoder = new draco.Decoder();
        const dracoBuf = new draco.DecoderBuffer();
        const bytes = new Int8Array(bufferView);
        dracoBuf.Init(bytes, bytes.byteLength);

        const dracoMesh = new draco.Mesh();
        const status = decoder.DecodeBufferToMesh(dracoBuf, dracoMesh);
        if (!status.ok()) {
          throw new Error(status.error_msg());
        }

        const geometry = new THREE.BufferGeometry();
        const numPoints = dracoMesh.num_points();
        const numFaces = dracoMesh.num_faces();

        for (const [attrName, uniqueId] of Object.entries(threeAttributeMap)) {
          const attr = decoder.GetAttributeByUniqueId(dracoMesh, uniqueId);
          const itemSize = attr.num_components();
          const typeName = attributeTypeMap[attrName] || 'Float32Array';
          const dracoArr = new draco.DracoFloat32Array();
          decoder.GetAttributeFloatForAllPoints(dracoMesh, attr, dracoArr);
          const TypedArrayCtor = globalThis[typeName] || Float32Array;
          const out = new TypedArrayCtor(numPoints * itemSize);
          for (let i = 0; i < out.length; i++) {
            out[i] = dracoArr.GetValue(i);
          }
          geometry.setAttribute(attrName, new THREE.BufferAttribute(out, itemSize));
          draco.destroy(dracoArr);
        }

        const indexOut = new Uint32Array(numFaces * 3);
        const ia = new draco.DracoInt32Array();
        for (let i = 0; i < numFaces; i++) {
          decoder.GetFaceFromMesh(dracoMesh, i, ia);
          indexOut[i * 3] = ia.GetValue(0);
          indexOut[i * 3 + 1] = ia.GetValue(1);
          indexOut[i * 3 + 2] = ia.GetValue(2);
        }
        geometry.setIndex(new THREE.BufferAttribute(indexOut, 1));

        draco.destroy(ia);
        draco.destroy(dracoMesh);
        draco.destroy(dracoBuf);
        draco.destroy(decoder);
        callback(geometry);
      } catch (err) {
        if (onError) onError(err);
      }
    },
  };
}

test.beforeEach(() => {
  resetHabitatModelCacheForTests();
});

test('deduplicates concurrent HDU preload and foreground load across both parts', async () => {
  const fetchCounts = { part1: 0, part2: 0 };
  let releaseFetch;
  const gate = new Promise((resolve) => {
    releaseFetch = resolve;
  });

  const fetchFn = async (url) => {
    const str = String(url);
    if (str.includes('part%201')) fetchCounts.part1++;
    if (str.includes('part%202')) fetchCounts.part2++;
    await gate;
    return createStreamingResponse([new Uint8Array([1, 2, 3, 4])], { contentLength: 4 });
  };

  const parse1 = async () => createMockPartAsset('HDU_lowRez_part1', 0.3116, 36);
  const parse2 = async () => createMockPartAsset('HDU_lowRez_part2', 0.5381, -1);

  const preloadPromise = preloadHabitatUnitModel({
    part1Options: { fetchFn, parseGltfFn: parse1 },
    part2Options: { fetchFn, parseGltfFn: parse2 },
  });

  const progress = [];
  const fgPromise = loadCombinedHabitatUnitCached({
    part1Options: { fetchFn, parseGltfFn: parse1 },
    part2Options: { fetchFn, parseGltfFn: parse2 },
    onProgress: (pct) => progress.push(pct),
  });

  releaseFetch();
  const [_, assembled] = await Promise.all([preloadPromise, fgPromise]);

  assert.equal(fetchCounts.part1, 1);
  assert.equal(fetchCounts.part2, 1);
  assert.equal(getHabitatUnitCacheStatus().status, 'ready');
  assert.equal(getHabitatUnitCacheStatus().progressPct, 100);
  assert.equal(progress[progress.length - 1], 100);
  assert.ok(assembled);
  assert.ok(getCachedCombinedHabitatUnit());
  assert.equal(fetchCounts.part1, 1);
  assert.equal(fetchCounts.part2, 1);
});

test('recovers cleanly on forceRetry after a transient HDU fetch error', async () => {
  let fail = true;
  const fetchFn = async () => {
    if (fail) {
      throw new Error('Temporary HDU network outage');
    }
    return createStreamingResponse([new Uint8Array([1, 2, 3, 4])], { contentLength: 4 });
  };

  const parse1 = async () => createMockPartAsset('HDU_lowRez_part1', 0.31, 0);
  const parse2 = async () => createMockPartAsset('HDU_lowRez_part2', 0.54, 0);

  await assert.rejects(
    loadCombinedHabitatUnitCached({
      part1Options: { fetchFn, parseGltfFn: parse1 },
      part2Options: { fetchFn, parseGltfFn: parse2 },
    }),
    /Temporary HDU network outage/,
  );
  assert.equal(getHabitatUnitCacheStatus().status, 'error');

  fail = false;
  const recovered = await loadCombinedHabitatUnitCached({
    forceRetry: true,
    part1Options: { fetchFn, parseGltfFn: parse1 },
    part2Options: { fetchFn, parseGltfFn: parse2 },
  });
  assert.ok(recovered);
  assert.equal(getHabitatUnitCacheStatus().status, 'ready');
});

test('loads real Draco-compressed HDU Part 1 & Part 2 GLBs, normalizes scale/materials, grounds at y=0, and clones safely', async () => {
  const buf1 = fs.readFileSync(PART1_GLB_PATH);
  const buf2 = fs.readFileSync(PART2_GLB_PATH);
  assert.equal(buf1.byteLength, KNOWN_HABITAT_PART1_BYTES);
  assert.equal(buf2.byteLength, KNOWN_HABITAT_PART2_BYTES);

  const origSelf = globalThis.self;
  const origCreateImageBitmap = globalThis.createImageBitmap;
  const origFetch = globalThis.fetch;
  const origImage = globalThis.Image;

  let p1Fetches = 0;
  let p2Fetches = 0;

  globalThis.self = globalThis;
  globalThis.Image = class FakeImage {
    constructor() {
      this.height = 1;
      this.onload = null;
      this.onerror = null;
    }
    set src(_val) {
      queueMicrotask(() => {
        if (typeof this.onload === 'function') this.onload();
      });
    }
  };
  globalThis.createImageBitmap = async (blob) => ({ width: 256, height: 256, close() {}, size: blob.size });
  globalThis.fetch = async (url, init) => {
    const strUrl = String(url);
    if (strUrl.startsWith('blob:')) {
      return new Response(new Uint8Array([137, 80, 78, 71]), { status: 200 });
    }
    if (strUrl.includes('part%201')) {
      p1Fetches++;
      return createStreamingResponse(
        [new Uint8Array(buf1.buffer, buf1.byteOffset, buf1.byteLength)],
        { contentLength: buf1.byteLength },
      );
    }
    if (strUrl.includes('part%202')) {
      p2Fetches++;
      return createStreamingResponse(
        [new Uint8Array(buf2.buffer, buf2.byteOffset, buf2.byteLength)],
        { contentLength: buf2.byteLength },
      );
    }
    return origFetch(url, init);
  };

  const nodeDraco = createNodeDracoLoader();
  const parseWithDraco = (arrayBuffer, resourcePath) => {
    const loader = new GLTFLoader();
    loader.setDRACOLoader(nodeDraco);
    return new Promise((resolve, reject) => {
      loader.parse(arrayBuffer, resourcePath, resolve, reject);
    });
  };

  try {
    const hduVisit1 = await loadCombinedHabitatUnitCached({
      targetScale: DEFAULT_HABITAT_METRIC_SCALE,
      part1Options: { parseGltfFn: parseWithDraco },
      part2Options: { parseGltfFn: parseWithDraco },
    });

    assert.equal(p1Fetches, 1);
    assert.equal(p2Fetches, 1);
    assert.equal(hduVisit1.name, 'NASA_Habitat_Demonstration_Unit');

    const meshes = [];
    hduVisit1.traverse((node) => {
      if (node.isMesh) meshes.push(node);
    });
    assert.equal(meshes.length, 2);

    for (const mesh of meshes) {
      // Child node scales are normalized to (1,1,1) so Part 1 and Part 2 align in equal raw units
      assert.deepEqual(mesh.scale.toArray(), [1, 1, 1]);
      assert.equal(mesh.castShadow, true);
      assert.equal(mesh.receiveShadow, true);

      const mat = mesh.material;
      assert.equal(mat.transmission, 0);
      assert.equal(mat.transparent, false);
      assert.equal(mat.opacity, 1);
      assert.equal(mat.depthWrite, true);
      assert.ok(mat.map);
      assert.equal(mat.map.colorSpace, THREE.SRGBColorSpace);
    }

    const bounds = hduVisit1.userData.bounds;
    assert.ok(bounds);
    // Grounded flush at y = 0
    assert.ok(Math.abs(bounds.min.y) < 1e-4, `Expected grounded min.y ≈ 0, got ${bounds.min.y}`);
    // Real combined scene-proportioned dimensions (~21.80m wide x 12.14m tall x 14.06m deep at 0.0165 scale)
    assert.ok(bounds.size.x > 21.5 && bounds.size.x < 22.1, `Unexpected width: ${bounds.size.x}`);
    assert.ok(bounds.size.y > 11.9 && bounds.size.y < 12.4, `Unexpected height: ${bounds.size.y}`);
    assert.ok(bounds.size.z > 13.8 && bounds.size.z < 14.3, `Unexpected depth: ${bounds.size.z}`);

    // Disposing visit1 clone does not break cached template for visit2 (e.g. navigating /moon -> /mars)
    disposeHabitatModelTree(hduVisit1);
    const hduVisit2 = getCachedCombinedHabitatUnit({ targetScale: DEFAULT_HABITAT_METRIC_SCALE });
    assert.ok(hduVisit2);
    assert.equal(p1Fetches, 1);
    assert.equal(p2Fetches, 1);
    assert.ok(Math.abs(hduVisit2.userData.bounds.min.y) < 1e-4);
  } finally {
    globalThis.self = origSelf;
    globalThis.createImageBitmap = origCreateImageBitmap;
    globalThis.fetch = origFetch;
    globalThis.Image = origImage;
  }
});

test('MoonBaseScene and MarsSurfaceScene instantiate, attach cached HDU, update, and dispose without runtime errors', async () => {
  const origDocument = globalThis.document;
  const origImage = globalThis.Image;
  const origSelf = globalThis.self;
  const origCreateImageBitmap = globalThis.createImageBitmap;
  const origFetch = globalThis.fetch;

  const buf1 = fs.readFileSync(PART1_GLB_PATH);
  const buf2 = fs.readFileSync(PART2_GLB_PATH);

  const createMockCtx = (w, h) => ({
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    font: '',
    imageSmoothingEnabled: true,
    imageSmoothingQuality: 'high',
    clearRect() {},
    fillRect() {},
    strokeRect() {},
    fillText() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    arc() {},
    closePath() {},
    fill() {},
    stroke() {},
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    createImageData: (cw, ch) => ({ width: cw, height: ch, data: new Uint8ClampedArray(cw * ch * 4) }),
    getImageData: (_x, _y, cw, ch) => ({ width: cw, height: ch, data: new Uint8ClampedArray(cw * ch * 4) }),
    putImageData() {},
    drawImage() {},
  });

  globalThis.document = {
    createElement(tag) {
      if (tag === 'canvas') {
        const canvas = {
          width: 256,
          height: 256,
          getContext() {
            return createMockCtx(canvas.width, canvas.height);
          },
        };
        return canvas;
      }
      return {};
    },
  };
  globalThis.Image = class FakeImage {
    constructor() {
      this.height = 1;
      this.onload = null;
      this.onerror = null;
    }
    set src(_val) {
      queueMicrotask(() => {
        if (typeof this.onload === 'function') this.onload();
      });
    }
  };
  globalThis.self = globalThis;
  globalThis.createImageBitmap = async (blob) => ({ width: 128, height: 128, close() {}, size: blob.size });
  globalThis.fetch = async (url) => {
    const strUrl = String(url);
    if (strUrl.startsWith('blob:')) {
      return new Response(new Uint8Array([137, 80, 78, 71]), { status: 200 });
    }
    if (strUrl.includes('part%201')) {
      return createStreamingResponse([new Uint8Array(buf1)], { contentLength: buf1.byteLength });
    }
    if (strUrl.includes('part%202')) {
      return createStreamingResponse([new Uint8Array(buf2)], { contentLength: buf2.byteLength });
    }
    throw new Error(`Unexpected fetch: ${strUrl}`);
  };

  const nodeDraco = createNodeDracoLoader();
  const parseWithDraco = (arrayBuffer, resourcePath) => {
    const loader = new GLTFLoader();
    loader.setDRACOLoader(nodeDraco);
    return new Promise((resolve, reject) => loader.parse(arrayBuffer, resourcePath, resolve, reject));
  };

  try {
    // Pre-populate HDU cache so MoonBaseScene and MarsSurfaceScene attach synchronously
    await preloadHabitatUnitModel({
      part1Options: { parseGltfFn: parseWithDraco },
      part2Options: { parseGltfFn: parseWithDraco },
    });

    const moonThreeScene = new THREE.Scene();
    const moon = new MoonBaseScene(moonThreeScene);
    assert.ok(moon.habitatUnitRoot);
    assert.equal(moon.consumeShadowMapDirty(), true);
    assert.equal(moon.consumeShadowMapDirty(), false);
    moon.setSimulationMode('power');
    moon.setSimulationMode('emergency');
    moon.setSimulationMode('normal');
    moon.extinguishFlame();
    moon.reigniteFlame();
    moon.update(0.016, 1.5);
    moon.dispose();

    const marsThreeScene = new THREE.Scene();
    const mars = new MarsSurfaceScene(marsThreeScene);
    assert.ok(mars.habitatUnitRoot);
    assert.equal(mars.consumeShadowMapDirty(), true);
    assert.equal(mars.consumeShadowMapDirty(), false);
    mars.extinguishFlame();
    mars.reigniteFlame();
    mars.update(1.5, 0.016);
    mars.dispose();
  } finally {
    globalThis.document = origDocument;
    globalThis.Image = origImage;
    globalThis.self = origSelf;
    globalThis.createImageBitmap = origCreateImageBitmap;
    globalThis.fetch = origFetch;
  }
});
