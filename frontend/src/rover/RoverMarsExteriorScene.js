/**
 * RoverMarsExteriorScene.js
 * Lightweight, realistic 3D Martian surface exterior for Environment 03.
 *
 * Loads the exact `nasa_curiosity_clean.glb` asset (Thomas Flynn, CC-BY-4.0),
 * evaluates its `Take 01` animation clip at t = 9.50s (deployed surface stance
 * with all 6 wheels grounded), places it on Martian regolith with directional
 * sunlight and shadows, and orchestrates the smooth camera approach into the
 * Warm Electronics Box before transitioning to the interior simulation.
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  getCachedCuriosityInstance,
  loadCuriosityModelCached,
} from './roverModelCache.js';
// In `Take 01` (0.03s..20.67s):
// - 0.03s..1.40s: stowed sky-crane pose descends onto wheels
// - 1.50s..10.00s: wheels grounded while arm, mast, covers & HGA deploy
// - 10.00s..20.667s: continuous driving, suspension flex & steering loop
const DEPLOY_START_TIME_SEC = 1.5;
const EXPLORE_LOOP_START_SEC = 10.0;
const EXPLORE_LOOP_END_SEC = 20.62;
const DEPLOYED_STATIC_TIME_SEC = 10.0;
const ROVER_HEADING_YAW = 0.54; // ~31 deg three-quarter presentation

class SeededNoise {
  constructor(seed = 2012) {
    this.p = new Uint8Array(512);
    const perm = new Uint8Array(256);
    for (let i = 0; i < 256; i++) perm[i] = i;
    let s = seed;
    for (let i = 255; i > 0; i--) {
      s = (s * 16807) % 2147483647;
      const j = s % (i + 1);
      const tmp = perm[i];
      perm[i] = perm[j];
      perm[j] = tmp;
    }
    for (let i = 0; i < 512; i++) {
      this.p[i] = perm[i & 255];
    }
  }

  fade(t) {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  lerp(t, a, b) {
    return a + t * (b - a);
  }

  grad(hash, x, y) {
    const h = hash & 7;
    const u = h < 4 ? x : y;
    const v = h < 4 ? y : x;
    return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
  }

  noise2D(x, y) {
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    const xf = x - Math.floor(x);
    const yf = y - Math.floor(y);
    const u = this.fade(xf);
    const v = this.fade(yf);
    const A = this.p[X] + Y;
    const B = this.p[X + 1] + Y;
    return this.lerp(
      v,
      this.lerp(u, this.grad(this.p[A], xf, yf), this.grad(this.p[B], xf - 1, yf)),
      this.lerp(u, this.grad(this.p[A + 1], xf, yf - 1), this.grad(this.p[B + 1], xf - 1, yf - 1)),
    );
  }

  fbm(x, y, octaves = 4) {
    let sum = 0;
    let amp = 1;
    let freq = 1;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
      sum += this.noise2D(x * freq, y * freq) * amp;
      norm += amp;
      freq *= 2.04;
      amp *= 0.5;
    }
    return sum / norm;
  }
}

function smoothstep(edge0, edge1, x) {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

export class RoverMarsExteriorScene {
  /**
   * @param {Object} options
   * @param {THREE.WebGLRenderer} options.renderer
   * @param {HTMLCanvasElement} options.canvas
   * @param {boolean} [options.lowPower]
   * @param {boolean} [options.reducedMotion]
   * @param {boolean} [options.forceRetry]
   * @param {(progressPct: number) => void} [options.onModelProgress]
   * @param {(meta: Object) => void} [options.onModelLoaded]
   * @param {(err: Error) => void} [options.onModelError]
   */
  constructor(options) {
    this.renderer = options.renderer;
    this.canvas = options.canvas;
    this.lowPower = Boolean(options.lowPower);
    this.reducedMotion = Boolean(options.reducedMotion);
    this.forceRetryModel = Boolean(options.forceRetry);
    this.onModelProgress = options.onModelProgress || null;
    this.onModelLoaded = options.onModelLoaded || null;
    this.onModelError = options.onModelError || null;

    this.noise = new SeededNoise(2012);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xa66948);
    this.scene.fog = new THREE.FogExp2(0xa66948, 0.0086);

    this.camera = null;
    this.controls = null;
    this.envRenderTarget = null;
    this.sunLight = null;
    this.roverRig = null;
    this.roverModel = null;
    this.bodyNode = null;
    this.mixer = null;
    this.take01Action = null;
    this.take01Clip = null;
    this.exploreLoopStartTime = EXPLORE_LOOP_START_SEC;
    this.exploreEndTime = EXPLORE_LOOP_END_SEC;
    this.roverAnimSpeed = 1.0;
    this.animDecelState = null;
    this.webEntryWorld = new THREE.Vector3(0.28, 1.14, 0.22);
    this.webNormalWorld = new THREE.Vector3(0.56, 0.14, 0.82).normalize();

    this.dustPoints = null;
    this.dustVelocities = [];

    this.isActive = true;
    this.isDisposed = false;
    this.modelLoaded = false;
    this.modelLoadError = null;
    this.rafId = null;
    this.lastFrameTime = 0;
    this.elapsedTime = 0;
    this.lastUserInteraction = -10;

    // Camera transition state (reset flight or SIMULATE approach)
    this.approachState = null;
    this.resetFlightState = null;
    this.initialCameraPreset = this.computeResponsivePreset();

    this._onControlsStart = () => {
      this.lastUserInteraction = performance.now() * 0.001;
      this.resetFlightState = null;
    };

    this.init();
  }

  init() {
    this.setupCameraAndControls();
    this.setupLightingAndEnvironment();
    this.buildMartianSky();
    this.buildMartianTerrain();
    this.buildMartianRocks();
    this.buildDustParticles();
    this.loadCuriosityModel();
    this.startLoop();
  }

  computeResponsivePreset() {
    const w = typeof window !== 'undefined' ? window.innerWidth : 1440;
    const h = typeof window !== 'undefined' ? window.innerHeight : 900;
    const aspect = w / Math.max(1, h);
    const isNarrow = w < 900 || aspect < 1.05;

    if (isNarrow) {
      return {
        fov: 48,
        position: new THREE.Vector3(4.15, 2.22, 5.85),
        target: new THREE.Vector3(0.0, 0.42, 0.18),
      };
    }

    return {
      fov: 40,
      position: new THREE.Vector3(3.85, 1.88, 4.72),
      target: new THREE.Vector3(-0.68, 0.92, 0.05),
    };
  }

  setupCameraAndControls() {
    const w = typeof window !== 'undefined' ? window.innerWidth : 1440;
    const h = typeof window !== 'undefined' ? window.innerHeight : 900;
    const preset = this.initialCameraPreset;

    this.camera = new THREE.PerspectiveCamera(preset.fov, w / Math.max(1, h), 0.08, 420);
    this.camera.position.copy(preset.position);

    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.055;
    this.controls.enablePan = false;
    this.controls.minDistance = 2.8;
    this.controls.maxDistance = 12.5;
    this.controls.minPolarAngle = 0.25;
    this.controls.maxPolarAngle = Math.PI * 0.475;
    this.controls.rotateSpeed = 0.65;
    this.controls.zoomSpeed = 0.75;
    this.controls.target.copy(preset.target);
    this.controls.addEventListener('start', this._onControlsStart);
    this.controls.update();
  }

  setupLightingAndEnvironment() {
    // Muted warm sky + iron-oxide ground bounce fill
    const hemiLight = new THREE.HemisphereLight(0xd9a27b, 0x5c2f1b, 0.92);
    this.scene.add(hemiLight);

    // Primary Martian afternoon sunlight casting realistic rover shadows
    this.sunLight = new THREE.DirectionalLight(0xffdfb8, 3.0);
    this.sunLight.position.set(16, 13.5, 14);
    this.sunLight.castShadow = true;
    const shadowSize = this.lowPower ? 1024 : 2048;
    this.sunLight.shadow.mapSize.width = shadowSize;
    this.sunLight.shadow.mapSize.height = shadowSize;
    this.sunLight.shadow.camera.near = 2.0;
    this.sunLight.shadow.camera.far = 48.0;
    this.sunLight.shadow.camera.left = -6.8;
    this.sunLight.shadow.camera.right = 6.8;
    this.sunLight.shadow.camera.top = 6.8;
    this.sunLight.shadow.camera.bottom = -6.8;
    this.sunLight.shadow.bias = -0.00035;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);

    // Subtle cool-warm horizon rim so the dark side of Curiosity stays legible
    const rimLight = new THREE.DirectionalLight(0xd8a888, 0.68);
    rimLight.position.set(-14, 6.5, -12);
    this.scene.add(rimLight);

    // Lightweight procedural Mars IBL cubemap for PBR metallic highlights on Curiosity
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x9a6042);
    const envHemi = new THREE.HemisphereLight(0xe4b38b, 0x4f2614, 1.4);
    envScene.add(envHemi);
    const envSun = new THREE.DirectionalLight(0xffe7cb, 2.2);
    envSun.position.set(10, 8, 9);
    envScene.add(envSun);
    this.envRenderTarget = pmrem.fromScene(envScene, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    pmrem.dispose();
  }

  buildMartianSky() {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    // Muted Gale Crater afternoon sky (butterscotch haze near horizon, muted dusty slate-umber above)
    const skyGrad = ctx.createLinearGradient(0, 0, 0, 512);
    skyGrad.addColorStop(0.0, '#442b23');
    skyGrad.addColorStop(0.28, '#6f4230');
    skyGrad.addColorStop(0.47, '#9e6243');
    skyGrad.addColorStop(0.54, '#ba7a55');
    skyGrad.addColorStop(0.68, '#8d5338');
    skyGrad.addColorStop(1.0, '#5a3120');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, 1024, 512);

    // Subtle forward-scattered solar glow in the upper-right horizon
    const sunHalo = ctx.createRadialGradient(720, 210, 4, 720, 210, 175);
    sunHalo.addColorStop(0.0, 'rgba(255, 236, 210, 0.55)');
    sunHalo.addColorStop(0.25, 'rgba(235, 180, 134, 0.25)');
    sunHalo.addColorStop(1.0, 'rgba(186, 122, 85, 0)');
    ctx.fillStyle = sunHalo;
    ctx.beginPath();
    ctx.arc(720, 210, 175, 0, Math.PI * 2);
    ctx.fill();

    // Distant hazy ridge band blended at the horizon line
    ctx.fillStyle = 'rgba(116, 67, 45, 0.42)';
    ctx.beginPath();
    ctx.moveTo(0, 272);
    for (let x = 0; x <= 1024; x += 8) {
      const h =
        258 +
        Math.sin(x * 0.011) * 8 +
        Math.cos(x * 0.029) * 5 +
        Math.sin(x * 0.07) * 2.5;
      ctx.lineTo(x, h);
    }
    ctx.lineTo(1024, 512);
    ctx.lineTo(0, 512);
    ctx.closePath();
    ctx.fill();

    const skyTex = new THREE.CanvasTexture(canvas);
    skyTex.colorSpace = THREE.SRGBColorSpace;
    const skyGeo = new THREE.SphereGeometry(195, 36, 24);
    const skyMat = new THREE.MeshBasicMaterial({
      map: skyTex,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(skyDome);
  }

  getTerrainHeight(x, z) {
    const r = Math.hypot(x, z);
    // Smooth level exploration pad covering Curiosity's full driving & turning envelope
    const padBlend = smoothstep(4.6, 10.2, r);
    if (padBlend <= 0) return 0;

    // Subtle rolling mid-ground Martian regolith & wind-blown ridges
    const dune =
      Math.sin(x * 0.07 + z * 0.045) * 0.42 +
      Math.cos(x * 0.04 - z * 0.065) * 0.34;
    const detail = this.noise.fbm(x * 0.048, z * 0.048, 3) * 1.15;

    // Distant crater rim & Martian hills rising toward the perimeter (r = 34m..82m)
    const rimFactor = smoothstep(28, 76, r);
    const rimWave =
      Math.max(0, this.noise.fbm(x * 0.024 + 4.2, z * 0.024 - 1.9, 4) + 0.35);
    const distantMountains = rimFactor * (4.0 + rimWave * 11.5);

    return (dune + detail) * padBlend + distantMountains;
  }

  createRegolithMaps() {
    const size = this.lowPower ? 512 : 1024;
    const heightBuf = new Float32Array(size * size);

    for (let y = 0; y < size; y++) {
      const ny = y / size;
      for (let x = 0; x < size; x++) {
        const nx = x / size;
        const macro = this.noise.fbm(nx * 5.0, ny * 5.0, 4);
        const rx = nx * 0.91 - ny * 0.41;
        const ripple = Math.sin(rx * 115.0 + this.noise.noise2D(nx * 14, ny * 14) * 3.2) * 0.16;
        const grit = this.noise.fbm(nx * 28.0, ny * 28.0, 2) * 0.14;
        heightBuf[y * size + x] = macro * 0.58 + ripple * 0.24 + grit * 0.45;
      }
    }

    const albedoCanvas = document.createElement('canvas');
    albedoCanvas.width = size;
    albedoCanvas.height = size;
    const aCtx = albedoCanvas.getContext('2d');
    const aImg = aCtx.createImageData(size, size);

    const normalCanvas = document.createElement('canvas');
    normalCanvas.width = size;
    normalCanvas.height = size;
    const nCtx = normalCanvas.getContext('2d');
    const nImg = nCtx.createImageData(size, size);

    const normalScale = 5.4;
    for (let y = 0; y < size; y++) {
      const ym1 = (y - 1 + size) % size;
      const yp1 = (y + 1) % size;
      for (let x = 0; x < size; x++) {
        const xm1 = (x - 1 + size) % size;
        const xp1 = (x + 1) % size;
        const idx = (y * size + x) * 4;
        const hC = heightBuf[y * size + x];

        const dX =
          heightBuf[ym1 * size + xp1] +
          2 * heightBuf[y * size + xp1] +
          heightBuf[yp1 * size + xp1] -
          (heightBuf[ym1 * size + xm1] +
            2 * heightBuf[y * size + xm1] +
            heightBuf[yp1 * size + xm1]);
        const dY =
          heightBuf[yp1 * size + xm1] +
          2 * heightBuf[yp1 * size + x] +
          heightBuf[yp1 * size + xp1] -
          (heightBuf[ym1 * size + xm1] +
            2 * heightBuf[ym1 * size + x] +
            heightBuf[ym1 * size + xp1]);

        let nx = -dX * normalScale;
        let ny = -dY * normalScale;
        let nz = 1.0;
        const inv = 1.0 / Math.hypot(nx, ny, nz);
        nx *= inv;
        ny *= inv;
        nz *= inv;

        nImg.data[idx] = Math.floor((nx * 0.5 + 0.5) * 255);
        nImg.data[idx + 1] = Math.floor((ny * 0.5 + 0.5) * 255);
        nImg.data[idx + 2] = Math.floor((nz * 0.5 + 0.5) * 255);
        nImg.data[idx + 3] = 255;

        // Restrained realistic Martian regolith palette (dark basalt -> ferric rust -> dusty ochre)
        const t = THREE.MathUtils.clamp((hC + 0.45) * 1.12, 0, 1);
        let rCol;
        let gCol;
        let bCol;
        if (t < 0.35) {
          const u = t / 0.35;
          rCol = 92 + u * 54;
          gCol = 52 + u * 27;
          bCol = 36 + u * 16;
        } else if (t < 0.72) {
          const u = (t - 0.35) / 0.37;
          rCol = 146 + u * 44;
          gCol = 79 + u * 28;
          bCol = 52 + u * 18;
        } else {
          const u = (t - 0.72) / 0.28;
          rCol = 190 + u * 24;
          gCol = 107 + u * 22;
          bCol = 70 + u * 18;
        }
        const grain = (this.noise.noise2D(x * 0.37, y * 0.37)) * 10;
        aImg.data[idx] = THREE.MathUtils.clamp(rCol + grain, 0, 255);
        aImg.data[idx + 1] = THREE.MathUtils.clamp(gCol + grain * 0.6, 0, 255);
        aImg.data[idx + 2] = THREE.MathUtils.clamp(bCol + grain * 0.4, 0, 255);
        aImg.data[idx + 3] = 255;
      }
    }

    aCtx.putImageData(aImg, 0, 0);
    nCtx.putImageData(nImg, 0, 0);

    const albedo = new THREE.CanvasTexture(albedoCanvas);
    albedo.colorSpace = THREE.SRGBColorSpace;
    albedo.wrapS = THREE.MirroredRepeatWrapping;
    albedo.wrapT = THREE.MirroredRepeatWrapping;
    albedo.repeat.set(14, 14);
    albedo.anisotropy = this.lowPower ? 2 : 4;

    const normal = new THREE.CanvasTexture(normalCanvas);
    normal.wrapS = THREE.MirroredRepeatWrapping;
    normal.wrapT = THREE.MirroredRepeatWrapping;
    normal.repeat.set(14, 14);
    normal.anisotropy = this.lowPower ? 2 : 4;

    return { albedo, normal };
  }

  buildMartianTerrain() {
    const terrainSize = 170;
    const segments = this.lowPower ? 72 : 128;
    const geo = new THREE.PlaneGeometry(terrainSize, terrainSize, segments, segments);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, this.getTerrainHeight(x, z));
    }
    geo.computeVertexNormals();

    const maps = this.createRegolithMaps();
    const mat = new THREE.MeshStandardMaterial({
      map: maps.albedo,
      normalMap: maps.normal,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughness: 0.92,
      metalness: 0.04,
    });

    const terrainMesh = new THREE.Mesh(geo, mat);
    terrainMesh.receiveShadow = true;
    this.scene.add(terrainMesh);

    this.buildRoverTracks();
  }

  buildRoverTracks() {
    // Subtle tread imprints trailing behind Curiosity's left & right wheel lines
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 64, 256);

    for (let y = 0; y < 256; y += 10) {
      const fade = smoothstep(0, 48, y) * (1 - smoothstep(190, 256, y));
      ctx.fillStyle = `rgba(62, 32, 20, ${(0.34 * fade).toFixed(3)})`;
      ctx.fillRect(10, y, 44, 5);
    }

    const trackTex = new THREE.CanvasTexture(canvas);
    trackTex.colorSpace = THREE.SRGBColorSpace;
    const trackMat = new THREE.MeshStandardMaterial({
      map: trackTex,
      transparent: true,
      roughness: 0.96,
      metalness: 0.0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });

    const trackGroup = new THREE.Group();
    trackGroup.rotation.y = ROVER_HEADING_YAW;

    [-1.02, 1.02].forEach((offsetX) => {
      const stripGeo = new THREE.PlaneGeometry(0.46, 5.4, 1, 16);
      stripGeo.rotateX(-Math.PI / 2);
      const pAttr = stripGeo.attributes.position;
      for (let i = 0; i < pAttr.count; i++) {
        const lx = offsetX + pAttr.getX(i);
        const lz = -3.7 + pAttr.getZ(i);
        const wx = lx * Math.cos(ROVER_HEADING_YAW) + lz * Math.sin(ROVER_HEADING_YAW);
        const wz = -lx * Math.sin(ROVER_HEADING_YAW) + lz * Math.cos(ROVER_HEADING_YAW);
        pAttr.setY(i, this.getTerrainHeight(wx, wz) + 0.006);
      }
      const strip = new THREE.Mesh(stripGeo, trackMat);
      strip.position.set(offsetX, 0, -3.7);
      strip.receiveShadow = true;
      trackGroup.add(strip);
    });

    this.scene.add(trackGroup);
  }

  buildMartianRocks() {
    const rockCount = this.lowPower ? 64 : 140;
    const rockGeo = new THREE.DodecahedronGeometry(0.32, 1);
    const pos = rockGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const n = 0.78 + 0.36 * (this.noise.noise2D(vx * 3.1 + 1.2, vz * 3.1 - 0.7) * 0.5 + 0.5);
      pos.setXYZ(i, vx * n, vy * n * 0.62, vz * n);
    }
    rockGeo.computeVertexNormals();

    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x714736,
      roughness: 0.88,
      metalness: 0.08,
    });

    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    rocks.castShadow = true;
    rocks.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    let placed = 0;
    let seed = 91;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    while (placed < rockCount) {
      const angle = rand() * Math.PI * 2;
      const radius = 4.6 + Math.pow(rand(), 0.72) * 32.0;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const y = this.getTerrainHeight(x, z);
      const scale = 0.25 + Math.pow(rand(), 2.1) * 2.1;

      dummy.position.set(x, y + scale * 0.08, z);
      dummy.rotation.set(rand() * 0.35, rand() * Math.PI * 2, rand() * 0.35);
      dummy.scale.set(scale * (0.9 + rand() * 0.5), scale * (0.65 + rand() * 0.45), scale * (0.9 + rand() * 0.5));
      dummy.updateMatrix();
      rocks.setMatrixAt(placed, dummy.matrix);

      const shade = 0.72 + rand() * 0.42;
      color.setRGB(0.55 * shade, 0.34 * shade, 0.25 * shade);
      rocks.setColorAt(placed, color);
      placed++;
    }

    rocks.instanceMatrix.needsUpdate = true;
    if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
    this.scene.add(rocks);
  }

  buildDustParticles() {
    if (this.reducedMotion) return;
    const count = this.lowPower ? 45 : 120;
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    this.dustVelocities = [];

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 24;
      positions[i * 3 + 1] = 0.15 + Math.random() * 3.8;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 24;
      this.dustVelocities.push({
        vx: 0.22 + Math.random() * 0.28,
        vy: (Math.random() - 0.5) * 0.04,
        vz: 0.08 + Math.random() * 0.16,
      });
    }
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const mat = new THREE.PointsMaterial({
      color: 0xdfb18c,
      size: 0.032,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    this.dustPoints = new THREE.Points(geo, mat);
    this.scene.add(this.dustPoints);
  }

  applyLoadedCuriosityGltf(gltf) {
    const maxAnisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy() || 1);
    const model = gltf.scene;
    this.roverModel = model;

    model.traverse((node) => {
      if (node.isMesh) {
        node.castShadow = true;
        node.receiveShadow = true;
        const mats = Array.isArray(node.material) ? node.material : [node.material];
        mats.forEach((m) => {
          if (!m) return;
          if ('envMapIntensity' in m) m.envMapIntensity = 0.85;
          if (m.map) m.map.anisotropy = maxAnisotropy;
          if (m.normalMap) m.normalMap.anisotropy = maxAnisotropy;
        });
      }
    });

    // Configure `Take 01` animation from the GLB (deploy 1.5s->10s, then loop 10s->20.62s)
    const clips = gltf.animations || [];
    if (clips.length > 0) {
      const clip = clips.find((c) => c.name === 'Take 01') || clips[0];
      this.take01Clip = clip;
      this.exploreLoopStartTime = Math.min(EXPLORE_LOOP_START_SEC, clip.duration * 0.45);
      this.exploreEndTime = Math.min(EXPLORE_LOOP_END_SEC, Math.max(0.5, clip.duration - 0.04));

      this.mixer = new THREE.AnimationMixer(model);
      const action = this.mixer.clipAction(clip);
      action.play();
      action.time = this.reducedMotion ? DEPLOYED_STATIC_TIME_SEC : DEPLOY_START_TIME_SEC;
      this.mixer.update(0);
      this.take01Action = action;
      model.updateMatrixWorld(true);
    }

    // Count wheel meshes from actual hierarchy
    let wheelMeshCount = 0;
    model.traverse((node) => {
      if (node.isMesh && node.name && node.name.toLowerCase().includes('wheel')) {
        wheelMeshCount++;
      }
    });

    const groundY = this.getTerrainHeight(0, 0);
    this.roverRig = new THREE.Group();
    this.roverRig.position.set(0, groundY, 0);
    this.roverRig.rotation.y = ROVER_HEADING_YAW;

    // Wheels in `Take 01` (t >= 1.5s) sit flush at y ≈ 0.000; slight +1.2cm offset prevents turn dip clipping
    model.position.y = 0.012;
    this.roverRig.add(model);
    this.scene.add(this.roverRig);
    this.roverRig.updateMatrixWorld(true);

    // Cache `body` node for live Warm Electronics Box approach tracking
    this.bodyNode = model.getObjectByName('body') || model.getObjectByName('Chassis') || null;
    this.updateLiveWebEntryTarget();

    this.modelLoaded = true;
    if (this.onModelLoaded) {
      this.onModelLoaded({
        clipCount: clips.length,
        clipName: clips[0]?.name || null,
        animated: !this.reducedMotion && clips.length > 0,
        wheelCount: wheelMeshCount,
      });
    }
  }

  loadCuriosityModel() {
    if (!this.forceRetryModel) {
      const cached = getCachedCuriosityInstance();
      if (cached) {
        if (this.onModelProgress) {
          this.onModelProgress(100);
        }
        this.applyLoadedCuriosityGltf(cached);
        return;
      }
    }

    loadCuriosityModelCached({
      forceRetry: this.forceRetryModel,
      onProgress: (pct) => {
        if (this.isDisposed || !this.onModelProgress) return;
        this.onModelProgress(pct);
      },
    })
      .then((gltf) => {
        if (this.isDisposed) {
          this.disposeObjectTree(gltf.scene);
          return;
        }
        this.applyLoadedCuriosityGltf(gltf);
      })
      .catch((err) => {
        if (this.isDisposed) return;
        this.modelLoadError = err instanceof Error ? err : new Error('Failed to load Curiosity GLB');
        if (this.onModelError) {
          this.onModelError(this.modelLoadError);
        }
      });
  }

  /**
   * Computes live world-space entry coordinates & hull normal from Curiosity's `body` node.
   */
  updateLiveWebEntryTarget() {
    if (!this.bodyNode || !this.roverRig) return;
    this.roverRig.updateMatrixWorld(true);

    const bodyBox = new THREE.Box3().setFromObject(this.bodyNode);
    const bodyCenter = new THREE.Vector3();
    bodyBox.getCenter(bodyCenter);

    // `bodyNode` inherits Sketchfab -90 deg X matrix: local +X = right flank, local -Y = forward
    const bodyWorldQuat = new THREE.Quaternion();
    this.bodyNode.getWorldQuaternion(bodyWorldQuat);

    const sideRight = new THREE.Vector3(1, 0, 0).applyQuaternion(bodyWorldQuat).normalize();
    const forward = new THREE.Vector3(0, -1, 0).applyQuaternion(bodyWorldQuat).normalize();

    this.webEntryWorld
      .copy(bodyCenter)
      .addScaledVector(sideRight, 0.42)
      .addScaledVector(forward, 0.22);
    this.webNormalWorld
      .set(0, 0.16, 0)
      .addScaledVector(sideRight, 0.72)
      .addScaledVector(forward, 0.68)
      .normalize();
  }

  /**
   * Starts the smooth camera approach trajectory into Curiosity's Warm Electronics Box.
   */
  startApproachTransition({ onBlackoutStart, onComplete }) {
    if (!this.camera || !this.controls) return;
    this.resetFlightState = null;
    this.controls.enabled = false;

    // Smoothly bring the animated rover to a stop as the camera closes in
    this.animDecelState = {
      startTime: performance.now(),
      duration: this.reducedMotion ? 160 : 420,
      startSpeed: this.roverAnimSpeed,
    };

    this.updateLiveWebEntryTarget();

    const startPos = this.camera.position.clone();
    const startTarget = this.controls.target.clone();
    const startFov = this.camera.fov;

    const entryTarget = this.webEntryWorld.clone();
    const dirToCam = startPos.clone().sub(entryTarget);
    dirToCam.y = Math.max(0.15, dirToCam.y);
    if (dirToCam.lengthSq() < 0.01) dirToCam.copy(this.webNormalWorld);
    dirToCam.normalize();

    const approachDir = dirToCam.lerp(this.webNormalWorld, 0.35).normalize();
    const midPos = entryTarget
      .clone()
      .addScaledVector(approachDir, 1.95)
      .add(new THREE.Vector3(0, 0.24, 0));
    const endPos = entryTarget.clone().addScaledVector(approachDir, 0.42);
    const endFov = Math.max(30, startFov - 9);

    this.approachState = {
      startTime: performance.now(),
      duration: this.reducedMotion ? 650 : 1950,
      startPos,
      midPos,
      endPos,
      startTarget,
      endTarget: entryTarget,
      approachDir,
      startFov,
      endFov,
      blackoutTriggered: false,
      onBlackoutStart,
      onComplete,
    };
  }

  resetCamera(immediate = false) {
    this.approachState = null;
    const preset = this.computeResponsivePreset();
    this.initialCameraPreset = preset;

    if (!this.camera || !this.controls) return;

    if (immediate) {
      this.resetFlightState = null;
      this.camera.fov = preset.fov;
      this.camera.updateProjectionMatrix();
      this.camera.position.copy(preset.position);
      this.controls.target.copy(preset.target);
      this.controls.update();
      return;
    }

    this.resetFlightState = {
      startTime: performance.now(),
      duration: 900,
      startPos: this.camera.position.clone(),
      endPos: preset.position.clone(),
      startTarget: this.controls.target.clone(),
      endTarget: preset.target.clone(),
      startFov: this.camera.fov,
      endFov: preset.fov,
    };
  }

  handleResize() {
    if (!this.camera) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.initialCameraPreset = this.computeResponsivePreset();
    this.camera.updateProjectionMatrix();
  }

  setActive(active) {
    if (this.isDisposed) return;
    this.isActive = active;

    if (active) {
      this.approachState = null;
      this.animDecelState = null;
      this.roverAnimSpeed = 1.0;
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = this.lowPower ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.08;
      if (this.controls) {
        this.controls.connect();
        this.controls.enabled = true;
        this.controls.update();
      }
      this.lastFrameTime = performance.now();
      this.startLoop();
    } else {
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      if (this.controls) {
        this.controls.enabled = false;
        this.controls.disconnect();
      }
    }
  }

  startLoop() {
    if (this.rafId !== null || !this.isActive || this.isDisposed) return;
    this.lastFrameTime = performance.now();
    const tick = (now) => {
      if (!this.isActive || this.isDisposed) {
        this.rafId = null;
        return;
      }
      this.rafId = requestAnimationFrame(tick);
      this.updateAndRender(now);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  updateAndRender(now) {
    const dt = this.lastFrameTime ? Math.min(0.05, (now - this.lastFrameTime) / 1000) : 0.016;
    this.lastFrameTime = now;
    this.elapsedTime += dt;

    // 1. Advance Curiosity's built-in 47-track GLB animation (`Take 01`: deploy 1.5s->10s, explore loop 10s->20.62s)
    if (this.animDecelState) {
      const decel = this.animDecelState;
      const u = Math.min(1, (now - decel.startTime) / decel.duration);
      this.roverAnimSpeed = THREE.MathUtils.lerp(decel.startSpeed, 0, easeOutCubic(u));
      if (u >= 1) {
        this.roverAnimSpeed = 0;
        this.animDecelState = null;
      }
    }

    if (this.mixer && this.take01Action && !this.reducedMotion && this.roverAnimSpeed > 0.001) {
      const animDt = dt * this.roverAnimSpeed;
      let nextTime = this.take01Action.time + animDt;
      if (nextTime >= this.exploreEndTime) {
        nextTime = this.exploreLoopStartTime + (nextTime - this.exploreEndTime);
      }
      this.take01Action.time = nextTime;
      this.mixer.update(0);
    }

    // 2. Subtle drifting Martian dust
    if (this.dustPoints && this.dustVelocities.length > 0 && !this.reducedMotion) {
      const posAttr = this.dustPoints.geometry.attributes.position;
      const arr = posAttr.array;
      for (let i = 0; i < this.dustVelocities.length; i++) {
        const v = this.dustVelocities[i];
        arr[i * 3] += v.vx * dt;
        arr[i * 3 + 1] += v.vy * dt;
        arr[i * 3 + 2] += v.vz * dt;
        if (arr[i * 3] > 12) arr[i * 3] = -12;
        if (arr[i * 3 + 2] > 12) arr[i * 3 + 2] = -12;
        if (arr[i * 3 + 1] < 0.1) arr[i * 3 + 1] = 3.8;
        if (arr[i * 3 + 1] > 4.0) arr[i * 3 + 1] = 0.2;
      }
      posAttr.needsUpdate = true;
    }

    // 3. Approach camera transition (Stage 2 & Stage 3)
    if (this.approachState) {
      const s = this.approachState;
      // Follow live rover body while deceleration brings Curiosity to a smooth halt
      if (this.roverAnimSpeed > 0.001) {
        this.updateLiveWebEntryTarget();
        s.endTarget.copy(this.webEntryWorld);
        s.midPos
          .copy(this.webEntryWorld)
          .addScaledVector(s.approachDir, 1.95)
          .add(new THREE.Vector3(0, 0.24, 0));
        s.endPos.copy(this.webEntryWorld).addScaledVector(s.approachDir, 0.42);
      }

      const raw = Math.min(1, (now - s.startTime) / s.duration);
      const t = easeInOutCubic(raw);
      const inv = 1 - t;

      // Quadratic Bezier path: startPos -> midPos -> endPos
      this.camera.position
        .set(0, 0, 0)
        .addScaledVector(s.startPos, inv * inv)
        .addScaledVector(s.midPos, 2 * inv * t)
        .addScaledVector(s.endPos, t * t);

      this.controls.target.lerpVectors(s.startTarget, s.endTarget, t);
      this.camera.lookAt(this.controls.target);

      const nextFov = THREE.MathUtils.lerp(s.startFov, s.endFov, t);
      if (Math.abs(this.camera.fov - nextFov) > 0.01) {
        this.camera.fov = nextFov;
        this.camera.updateProjectionMatrix();
      }

      if (!s.blackoutTriggered && raw >= 0.70) {
        s.blackoutTriggered = true;
        if (s.onBlackoutStart) s.onBlackoutStart();
      }

      if (raw >= 1) {
        const done = s.onComplete;
        this.approachState = null;
        if (done) done();
      }
    } else if (this.resetFlightState) {
      const f = this.resetFlightState;
      const raw = Math.min(1, (now - f.startTime) / f.duration);
      const t = easeOutCubic(raw);
      this.camera.position.lerpVectors(f.startPos, f.endPos, t);
      this.controls.target.lerpVectors(f.startTarget, f.endTarget, t);
      this.camera.fov = THREE.MathUtils.lerp(f.startFov, f.endFov, t);
      this.camera.updateProjectionMatrix();
      this.controls.update();
      if (raw >= 1) this.resetFlightState = null;
    } else {
      // Gentle calm orbit sway when user is idle
      if (!this.reducedMotion && now * 0.001 - this.lastUserInteraction > 3.5) {
        const offset = this.camera.position.clone().sub(this.controls.target);
        offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.sin(this.elapsedTime * 0.22) * 0.00055);
        this.camera.position.copy(this.controls.target).add(offset);
      }
      this.controls.update();
    }

    this.renderer.render(this.scene, this.camera);
  }

  disposeObjectTree(root) {
    if (!root) return;
    root.traverse((obj) => {
      if (obj.geometry) {
        obj.geometry.dispose();
      }
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((mat) => {
          if (!mat) return;
          for (const key of Object.keys(mat)) {
            const val = mat[key];
            if (val && typeof val === 'object' && val.isTexture) {
              val.dispose();
            }
          }
          mat.dispose();
        });
      }
    });
  }

  dispose() {
    this.isDisposed = true;
    this.isActive = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.mixer) {
      this.mixer.stopAllAction();
      this.mixer = null;
    }
    if (this.controls) {
      this.controls.removeEventListener('start', this._onControlsStart);
      this.controls.dispose();
      this.controls = null;
    }
    if (this.envRenderTarget) {
      this.envRenderTarget.dispose();
      this.envRenderTarget = null;
    }
    this.disposeObjectTree(this.scene);
    this.scene.clear();
  }
}
