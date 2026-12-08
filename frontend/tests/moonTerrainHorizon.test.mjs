import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  MoonBaseScene,
  MOON_CAMERA_LIMITS,
  clampMoonExplorationCamera,
} from '../src/moon/MoonBaseScene.js';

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

  const createMockCanvas = () => ({
    width: 256,
    height: 256,
    getContext: () => createMockCtx(),
  });

  const createMockImg = () => ({
    src: '',
    crossOrigin: '',
    complete: false,
    addEventListener() {},
    removeEventListener() {},
  });

  globalThis.document = {
    createElement(tag) {
      if (tag === 'canvas') return createMockCanvas();
      if (tag === 'img') return createMockImg();
      return {};
    },
    createElementNS(_ns, tag) {
      if (tag === 'canvas') return createMockCanvas();
      if (tag === 'img') return createMockImg();
      return {};
    },
  };
  globalThis.Image = class FakeImage {
    addEventListener() {}
    removeEventListener() {}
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

test('MoonBaseScene builds 580m circular Shackleton terrain, sRGB regolith PBR, sky dome, and frustum-culled breccia rocks', () => {
  withMockBrowserEnv(() => {
    const scene = new THREE.Scene();
    const moon = new MoonBaseScene(scene);

    // 1. Verify circular squircle-to-disc terrain geometry (r = 580m, optimized <= 65000 tris)
    assert.ok(moon.terrainMesh);
    const geo = moon.terrainMesh.geometry;
    const pos = geo.attributes.position;
    const triCount = geo.index ? geo.index.count / 3 : pos.count / 3;
    assert.ok(triCount <= 65000, `Expected optimized terrain triangle count <= 65000, got ${triCount}`);
    assert.ok(geo.attributes.aLunarShadow, 'Expected precomputed analytical lunar shadow attribute');

    let maxRadius = 0;
    for (let i = 0; i < pos.count; i++) {
      const r = Math.hypot(pos.getX(i), pos.getZ(i));
      if (r > maxRadius) maxRadius = r;
    }
    assert.ok(maxRadius >= 578 && maxRadius <= 582, `Expected circular radius ~580m, got ${maxRadius}`);

    const segs = 176;
    const rowStride = segs + 1;
    for (let k = 0; k < rowStride; k++) {
      const rTop = Math.hypot(pos.getX(k), pos.getZ(k));
      const rBottom = Math.hypot(pos.getX(segs * rowStride + k), pos.getZ(segs * rowStride + k));
      assert.ok(Math.abs(rTop - 580) < 1.5, `Top rim radius drift at ${k}: ${rTop}`);
      assert.ok(Math.abs(rBottom - 580) < 1.5, `Bottom rim radius drift at ${k}: ${rBottom}`);
    }

    // 2. Verify geological height profile: flat HDU pad, crater bowls/rims, Shackleton rim mountains, curvature drop
    assert.equal(moon.getTerrainHeight(0, 0), 0);
    assert.equal(moon.getTerrainHeight(15.2, 2.8), 0);
    assert.ok(moon.getTerrainHeight(46, -38) < -2.0, 'Expected crater depression at (46, -38)');
    assert.ok(moon.getTerrainHeight(240, 0) > 4.0, 'Expected raised distant Shackleton rim hills');
    assert.ok(moon.getTerrainHeight(580, 0) < -25.0, 'Expected planetary curvature drop-off near 580m');

    // Verify distant Shackleton massifs stay smoothly rounded and enclose the 360° horizon above maxCameraAltitude
    let maxRimSlope = 0;
    let minCrestHeight = Infinity;
    for (let ang = 0; ang < Math.PI * 2; ang += Math.PI / 12) {
      const crestH = moon.getTerrainHeight(Math.cos(ang) * 320, Math.sin(ang) * 320);
      if (crestH < minCrestHeight) minCrestHeight = crestH;
      for (let r = 160; r <= 420; r += 20) {
        const h1 = moon.getTerrainHeight(Math.cos(ang) * r, Math.sin(ang) * r);
        const h2 = moon.getTerrainHeight(Math.cos(ang) * (r + 8), Math.sin(ang) * (r + 8));
        const slope = Math.abs(h2 - h1) / 8.0;
        if (slope > maxRimSlope) maxRimSlope = slope;
      }
    }
    assert.ok(maxRimSlope < 0.35, `Expected gentle rounded lunar massif slope < 0.35, got ${maxRimSlope}`);
    assert.ok(
      minCrestHeight >= MOON_CAMERA_LIMITS.maxCameraAltitude,
      `Expected 360° rim crest (${minCrestHeight.toFixed(2)}m) >= maxCameraAltitude (${MOON_CAMERA_LIMITS.maxCameraAltitude}m)`
    );

    // 3. Verify sRGB regolith albedo, RepeatWrapping, basalt rock PBR, lunar envMap, and /earth.jpg globe
    assert.equal(moon.textures.regolith.albedo.colorSpace, THREE.SRGBColorSpace);
    assert.equal(moon.textures.regolith.albedo.wrapS, THREE.RepeatWrapping);
    assert.equal(moon.textures.regolith.albedo.wrapT, THREE.RepeatWrapping);
    assert.equal(moon.textures.regolith.normal.wrapS, THREE.RepeatWrapping);
    assert.equal(moon.textures.regolithDetail.wrapS, THREE.RepeatWrapping);
    assert.equal(moon.textures.rock.albedo.colorSpace, THREE.SRGBColorSpace);
    assert.ok(moon.textures.earth && moon.textures.earth.isTexture, 'Expected earth.jpg texture instance');
    assert.equal(moon.textures.earth.colorSpace, THREE.SRGBColorSpace);
    assert.ok(moon.earthGroup && moon.earthMesh && moon.earthAtmoMesh, 'Expected Earth sphere + atmospheric halo');
    assert.equal(moon.earthMesh.castShadow, false);
    assert.equal(moon.earthMesh.receiveShadow, false);
    const earthDist = moon.earthGroup.position.length();
    assert.ok(earthDist > 580 && earthDist < 960, `Expected Earth inside sky dome and outside terrain, got ${earthDist}`);
    assert.equal(scene.environment, moon.textures.lunarEnv);
    assert.equal(moon.terrainMesh.material.fog, false);

    // 4. Verify single-draw-call GLSL lunar sky dome & frustum-culled instanced rocks
    assert.ok(moon.skyMesh);
    assert.ok(moon.skyMesh.material.isShaderMaterial);
    assert.equal(moon.skyMesh.material.depthWrite, false);
    assert.equal(moon.skyMesh.material.fog, false);
    assert.equal(moon.rockMeshes.length, 4);
    for (const inst of moon.rockMeshes) {
      assert.equal(inst.frustumCulled, true);
      assert.ok(inst.count > 0);
      assert.ok(inst.boundingSphere);
    }

    // 5. Verify simulation modes, LUCI chamber controls, Earth rotation, smoke auto-stop, and clean dispose
    moon.setSimulationMode('power');
    moon.setSimulationMode('emergency');
    moon.setSimulationMode('normal');
    const prevEarthRotY = moon.earthMesh.rotation.y;
    moon.extinguishFlame();
    assert.equal(moon.smokeActive, true);
    moon.update(0.016, 1.0);
    assert.ok(moon.earthMesh.rotation.y > prevEarthRotY, 'Expected slow sidereal Earth rotation');
    for (let i = 0; i < 6; i++) moon.update(1.0, 2.0 + i);
    assert.equal(moon.smokeActive, false, 'Expected smoke particles to deactivate after fade-out');
    assert.equal(moon.smokeParticles.visible, false);
    moon.reigniteFlame();
    moon.update(0.016, 8.0);
    moon.dispose();
    assert.equal(scene.environment, null);
  });
});

test('clampMoonExplorationCamera constrains orbit target and camera within Shackleton terrain bounds', () => {
  assert.ok(MOON_CAMERA_LIMITS.maxDistance <= 50, 'Expected zoomed-out cap <= 50m');
  assert.ok(MOON_CAMERA_LIMITS.maxCameraAltitude <= 18, 'Expected max camera altitude <= 18m');

  const camera = new THREE.PerspectiveCamera(50, 1.6, 0.1, MOON_CAMERA_LIMITS.farPlane);
  const target = new THREE.Vector3(240, -12, 0);
  camera.position.set(350, -8, 420);

  const sampleHeight = (x, z) => (Math.hypot(x, z) > 40 ? 6.5 : 0.0);
  const yChanged = clampMoonExplorationCamera(camera, target, sampleHeight);

  assert.equal(yChanged, true);
  assert.ok(Math.hypot(target.x, target.z) <= MOON_CAMERA_LIMITS.maxTargetRadius + 1e-6);
  assert.ok(target.y >= 6.5 + MOON_CAMERA_LIMITS.minTargetClearance - 1e-6);

  assert.ok(Math.hypot(camera.position.x, camera.position.z) <= MOON_CAMERA_LIMITS.maxCameraRadius + 1e-6);
  assert.ok(camera.position.y >= 6.5 + MOON_CAMERA_LIMITS.minCameraClearance - 1e-6);
  assert.ok(camera.position.y <= MOON_CAMERA_LIMITS.maxCameraAltitude + 1e-6);
});
