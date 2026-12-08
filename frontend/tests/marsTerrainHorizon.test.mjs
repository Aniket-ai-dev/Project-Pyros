import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  MarsSurfaceScene,
  MARS_CAMERA_LIMITS,
  clampMarsExplorationCamera,
} from '../src/mars/MarsSurfaceScene.js';

function withMockBrowserEnv(fn) {
  const origDocument = globalThis.document;
  const origImage = globalThis.Image;
  const origFetch = globalThis.fetch;

  const createMockCtx = () => ({
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    font: '',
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
    putImageData() {},
    drawImage() {},
  });

  globalThis.document = {
    createElement(tag) {
      if (tag === 'canvas') {
        const canvas = {
          width: 256,
          height: 256,
          getContext: () => createMockCtx(),
        };
        return canvas;
      }
      return {};
    },
  };
  globalThis.Image = class FakeImage {
    set src(_val) {}
  };
  globalThis.fetch = async () => {
    throw new Error('offline test stub');
  };

  try {
    return fn();
  } finally {
    globalThis.document = origDocument;
    globalThis.Image = origImage;
    globalThis.fetch = origFetch;
  }
}

test('MarsSurfaceScene builds circular curved terrain, seamless RepeatWrapping PBR, sky shader, and grounded rocks', () => {
  withMockBrowserEnv(() => {
    const scene = new THREE.Scene();
    const mars = new MarsSurfaceScene(scene);

    // 1. Verify circular squircle-to-disc terrain geometry (r = 520m, fewer triangles than 200x200)
    assert.ok(mars.terrainMesh);
    const geo = mars.terrainMesh.geometry;
    const pos = geo.attributes.position;
    const triCount = geo.index ? geo.index.count / 3 : pos.count / 3;
    assert.ok(triCount <= 65000, `Expected optimized triangle count <= 65000, got ${triCount}`);

    let maxRadius = 0;
    for (let i = 0; i < pos.count; i++) {
      const r = Math.hypot(pos.getX(i), pos.getZ(i));
      if (r > maxRadius) maxRadius = r;
    }
    assert.ok(maxRadius >= 518 && maxRadius <= 522, `Expected circular radius ~520m, got ${maxRadius}`);

    // Verify all outer boundary vertices sit on circular rim ~520m (zero square corners)
    const segs = 176;
    const rowStride = segs + 1;
    for (let k = 0; k < rowStride; k++) {
      const rTop = Math.hypot(pos.getX(k), pos.getZ(k));
      const rBottom = Math.hypot(pos.getX(segs * rowStride + k), pos.getZ(segs * rowStride + k));
      assert.ok(Math.abs(rTop - 520) < 1.5, `Top rim radius drift at ${k}: ${rTop}`);
      assert.ok(Math.abs(rBottom - 520) < 1.5, `Bottom rim radius drift at ${k}: ${rBottom}`);
    }

    // 2. Verify geological height profile: flat HDU pad, Jezero crater basin, rim hills, planetary curvature drop
    assert.equal(mars.getTerrainHeight(0, 0), 0);
    assert.equal(mars.getTerrainHeight(12, 10), 0);
    assert.ok(mars.getTerrainHeight(28, -22) < -2.0, 'Expected Jezero crater depression at (28, -22)');
    assert.ok(mars.getTerrainHeight(220, 0) > 4.0, 'Expected raised distant Jezero crater rim');
    assert.ok(mars.getTerrainHeight(520, 0) < -25.0, 'Expected planetary curvature drop-off near 520m');

    // 3. Verify seamless RepeatWrapping (no MirroredRepeatWrapping) & bound micro-detail
    assert.equal(mars.textures.regolith.wrapS, THREE.RepeatWrapping);
    assert.equal(mars.textures.regolith.wrapT, THREE.RepeatWrapping);
    assert.equal(mars.textures.regolith.colorSpace, THREE.SRGBColorSpace);
    assert.equal(mars.textures.regolithNormal.wrapS, THREE.RepeatWrapping);
    assert.equal(mars.textures.microDetail.wrapS, THREE.RepeatWrapping);
    assert.equal(mars.terrainMesh.material.fog, false);

    // 4. Verify toroidal periodicity of FastPerlin
    const p = mars.perlin;
    assert.ok(Math.abs(p.fbmPeriodic(0.0, 0.35, 4, 4, 0.5) - p.fbmPeriodic(1.0, 0.35, 4, 4, 0.5)) < 1e-9);
    assert.ok(Math.abs(p.fbmPeriodic(0.42, 0.0, 4, 4, 0.5) - p.fbmPeriodic(0.42, 1.0, 4, 4, 0.5)) < 1e-9);

    // 5. Verify procedural sky dome ShaderMaterial & grounded rocks + dust devil
    assert.ok(mars.skyMesh.material.isShaderMaterial);
    assert.equal(mars.skyMesh.material.fog, false);
    assert.equal(mars.rockMeshes.length, 2);
    assert.ok(mars.rockMeshes[0].count > 50);
    assert.ok(mars.rockMeshes[1].count > 100);

    mars.update(1.25, 0.016);
    const ddPos = mars.dustDevilGroup.position;
    assert.ok(
      Math.abs(ddPos.y - mars.getTerrainHeight(ddPos.x, ddPos.z)) < 1e-6,
      'Dust devil should stay grounded at local terrain height',
    );

    mars.dispose();
  });
});

test('clampMarsExplorationCamera constrains orbit target and camera within terrain-safe perimeter', () => {
  const camera = new THREE.PerspectiveCamera(52, 1.6, 0.1, MARS_CAMERA_LIMITS.farPlane);
  const target = new THREE.Vector3(200, -10, 0);
  camera.position.set(300, -5, 400);

  const sampleHeight = (x, z) => (Math.hypot(x, z) > 40 ? 6.0 : 0.0);
  const yChanged = clampMarsExplorationCamera(camera, target, sampleHeight);

  assert.equal(yChanged, true);
  assert.ok(Math.hypot(target.x, target.z) <= MARS_CAMERA_LIMITS.maxTargetRadius + 1e-6);
  assert.ok(target.y >= 6.0 + MARS_CAMERA_LIMITS.minTargetClearance - 1e-6);

  assert.ok(Math.hypot(camera.position.x, camera.position.z) <= MARS_CAMERA_LIMITS.maxCameraRadius + 1e-6);
  assert.ok(camera.position.y >= 6.0 + MARS_CAMERA_LIMITS.minCameraClearance - 1e-6);
  assert.ok(camera.position.y <= MARS_CAMERA_LIMITS.maxCameraAltitude + 1e-6);
});
