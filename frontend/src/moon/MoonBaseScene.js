/**
 * MoonBaseScene.js
 * High-Fidelity, Performance-Optimized 3D Lunar South Pole (Shackleton Rim) Environment for PROJECT PYROS.
 *
 * Visual & Photometric Engineering:
 * - Calibrated 512x512 sRGB Toroidal Periodic Lunar Regolith PBR + 256x256 Micro-Grit Relief:
 *   - Dual-scale rotated anti-tiling & distance-faded micro-regolith slopes
 *   - Lommel-Seeliger + opposition surge photometric response for powdery vacuum dust
 *   - Precomputed distant crater & mountain horizon occlusion (zero GPU shadow-map overhead)
 * - Circular Planetary Topography (r = 580m Squircle-to-Disc, 176x176 = 61,952 tris):
 *   - Flat hardware pad (r <= 18m) with compacted perimeter berm, contact AO, and EVA/rover tracks
 *   - Multi-tier asymmetric impact craters (steep walls, flat bowls, raised ejecta rims)
 *   - 360° Shackleton Crater rim massifs & natural planetary curvature horizon drop-off
 * - Single-Draw-Call GLSL Lunar Vacuum Sky Dome:
 *   - Grazing South Pole solar disc + diffraction corona
 *   - Dual-frequency pinpoint spectral starfield with solar exposure attenuation
 *   - Distant mountain horizon mask preventing star leakage below the terrain edge
 * - Fractured Instanced Lunar Breccia & Anorthosite Rocks (256x256 basalt PBR, frustum-culled)
 * - NASA Habitat Demonstration Unit (HDU), Support Modules, & LUCI 0.166g Combustion Rig
 */

import * as THREE from 'three';
import { createOfficialNASALogoTexture, createOfficialNASALogoMesh } from '../three/nasaLogoDecal.js';
import {
  DEFAULT_HABITAT_METRIC_SCALE,
  disposeHabitatModelTree,
  getCachedCombinedHabitatUnit,
  loadCombinedHabitatUnitCached,
} from '../lib/habitatModelCache.js';

export function createSeededRandom(seed = 1969) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function smoothstep(edge0, edge1, x) {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}

// Fast 2D Gradient Noise for Lunar Terrain (with true toroidal periodic sampling)
class FastPerlin {
  constructor(seed = 1969) {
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

  fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
  lerp(t, a, b) { return a + t * (b - a); }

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
      this.lerp(u, this.grad(this.p[A + 1], xf, yf - 1), this.grad(this.p[B + 1], xf - 1, yf - 1))
    );
  }

  noise2DPeriodic(x, y, px, py) {
    const fx = Math.floor(x);
    const fy = Math.floor(y);
    const X0 = ((fx % px) + px) % px;
    const Y0 = ((fy % py) + py) % py;
    const X1 = (X0 + 1) % px;
    const Y1 = (Y0 + 1) % py;

    const xf = x - fx;
    const yf = y - fy;
    const u = this.fade(xf);
    const v = this.fade(yf);

    const A0 = this.p[X0 & 255] + (Y0 & 255);
    const A1 = this.p[X0 & 255] + (Y1 & 255);
    const B0 = this.p[X1 & 255] + (Y0 & 255);
    const B1 = this.p[X1 & 255] + (Y1 & 255);

    return this.lerp(
      v,
      this.lerp(u, this.grad(this.p[A0], xf, yf), this.grad(this.p[B0], xf - 1, yf)),
      this.lerp(u, this.grad(this.p[A1], xf, yf - 1), this.grad(this.p[B1], xf - 1, yf - 1))
    );
  }

  fbm(x, y, octaves = 5, lacunarity = 2.0, gain = 0.5) {
    let sum = 0.0;
    let amp = 1.0;
    let freq = 1.0;
    let max = 0.0;

    for (let i = 0; i < octaves; i++) {
      sum += this.noise2D(x * freq, y * freq) * amp;
      max += amp;
      freq *= lacunarity;
      amp *= gain;
    }
    return sum / max;
  }

  fbmPeriodic(u, v, basePeriod = 6, octaves = 4, gain = 0.48) {
    let sum = 0.0;
    let amp = 1.0;
    let period = basePeriod;
    let max = 0.0;

    for (let i = 0; i < octaves; i++) {
      sum += this.noise2DPeriodic(u * period, v * period, period, period) * amp;
      max += amp;
      period *= 2;
      amp *= gain;
    }
    return sum / max;
  }
}

export class MoonBaseScene {
  constructor(scene) {
    this.scene = scene;
    this.rootGroup = new THREE.Group();
    this.scene.add(this.rootGroup);

    this.perlin = new FastPerlin(1969);
    this.sunDir = new THREE.Vector3(-88, 25, 62).normalize();
    this.maxCraterExtentSq = 0;
    this.lunarCraters = this.createLunarCraterField();

    // Environment & Lighting
    this.sunLight = null;
    this.ambientLight = null;
    this.hemiBounceLight = null;
    this.skyMesh = null;
    this.terrainMesh = null;
    this.rockMeshes = [];
    this.earthMesh = null;
    this.earthAtmoMesh = null;
    this.earthGroup = null;

    // Habitat Entities & Lights
    this.habGroup = null;
    this.habitatContainer = null;
    this.habitatUnitRoot = null;
    this.apexBeaconGroup = null;
    this.habCoreLight = null;
    this.habIceGlow = null;
    this.groundPoolLight = null;
    this.workFloodLight = null;
    this.redStatusLight = null;
    this.combustionFlame = null;
    this.combustionLight = null;
    this.baseCoreIntensity = 3.8;
    this.basePerimeterIntensity = 2.0;
    this.shadowMapDirty = false;
    this.isDisposed = false;

    // Lunar Surface Combustion Chamber (0.166g Partial-Gravity Candle Simulator)
    this.lunarFlameGroup = null;
    this.lunarFlameMesh = null;
    this.lunarFlameLight = null;
    this.isFlameExtinguished = false;
    this.flameCurrentScale = 1.0;
    this.smokeParticles = null;
    this.smokeData = null;
    this.smokeActive = false;
    this.smokeElapsed = 0;
    this.chamberStatusLedMat = null;
    this.candleWickMat = null;

    // Animated Active Elements
    this.starMesh = null;
    this.brightStarMesh = null;
    this.apexBeaconMesh = null;
    this.beaconLight = null;
    this.beaconMat = null;
    this.telemetryDishGimbal = null;
    this.eclssLedGreen = null;
    this.eclssLedAmber = null;

    // Simulation State
    this.simulationMode = 'normal';
    this.emergencyActive = false;
    this.emergencyTime = 0;

    this.textures = {};
    this.init();
  }

  init() {
    this.generateProceduralTextures();
    this.buildSpaceVacuumAndStars();
    this.buildEarthInSky();
    this.buildLunarTerrain();
    this.buildInstancedLunarBoulders();
    this.buildNASAHabitatUnit();
    this.buildSurfaceCombustionExperiment();
  }

  consumeShadowMapDirty() {
    if (!this.shadowMapDirty) return false;
    this.shadowMapDirty = false;
    return true;
  }

  // =========================================================================
  // 1. PROCEDURAL PBR TEXTURES & LUNAR ENVIRONMENT MAP (Fast 512 / 256 / 128)
  // =========================================================================
  generateProceduralTextures() {
    this.textures.regolith = this.createLunarRegolithPBR();
    this.textures.regolithDetail = this.createRegolithMicroDetailTexture();
    this.textures.rock = this.createLunarRockPBR();
    this.textures.lunarEnv = this.createLunarEnvironmentMap();
    this.textures.earth = this.loadEarthTexture();
    this.textures.moduleGauges = this.createModuleGaugesTexture();
    this.textures.nasaLogo = createOfficialNASALogoTexture();
    this.textures.corrugated = this.createCorrugatedHoseTexture();
    this.textures.combustionPlaque = this.createCombustionPlaqueTexture();
  }

  loadEarthTexture() {
    const canUseDomLoader =
      typeof document !== 'undefined' && typeof document.createElementNS === 'function';

    if (canUseDomLoader) {
      const texLoader = new THREE.TextureLoader();
      const earthTex = texLoader.load('/earth.jpg', (loadedTex) => {
        if (this.isDisposed) {
          loadedTex.dispose();
          return;
        }
        loadedTex.colorSpace = THREE.SRGBColorSpace;
        loadedTex.wrapS = THREE.RepeatWrapping;
        loadedTex.wrapT = THREE.ClampToEdgeWrapping;
        loadedTex.anisotropy = 4;
        loadedTex.needsUpdate = true;

        if (this.earthMesh && this.earthMesh.material && this.earthMesh.material.uniforms) {
          this.earthMesh.material.uniforms.uEarthMap.value = loadedTex;
          this.earthMesh.material.uniforms.uEarthLoaded.value = 1.0;
        }
      });
      earthTex.colorSpace = THREE.SRGBColorSpace;
      earthTex.wrapS = THREE.RepeatWrapping;
      earthTex.wrapT = THREE.ClampToEdgeWrapping;
      earthTex.anisotropy = 4;
      return earthTex;
    }

    const fallbackTex = new THREE.DataTexture(new Uint8Array([16, 48, 108, 255]), 1, 1);
    fallbackTex.colorSpace = THREE.SRGBColorSpace;
    fallbackTex.wrapS = THREE.RepeatWrapping;
    fallbackTex.wrapT = THREE.ClampToEdgeWrapping;
    fallbackTex.needsUpdate = true;
    return fallbackTex;
  }

  /**
   * Computes tangent-space normal, albedo, and roughness textures from a toroidal heightfield.
   */
  bakePBRFromToroidalHeight(W, H, heightBuffer, normalScale, pixelColorFn, anisotropy = 8) {
    const aCanvas = document.createElement('canvas'); aCanvas.width = W; aCanvas.height = H;
    const actx = aCanvas.getContext('2d');
    const aImg = actx.createImageData(W, H);

    const nCanvas = document.createElement('canvas'); nCanvas.width = W; nCanvas.height = H;
    const nctx = nCanvas.getContext('2d');
    const nImg = nctx.createImageData(W, H);

    const rCanvas = document.createElement('canvas'); rCanvas.width = W; rCanvas.height = H;
    const rctx = rCanvas.getContext('2d');
    const rImg = rctx.createImageData(W, H);

    for (let y = 0; y < H; y++) {
      const ym1 = (y - 1 + H) % H;
      const yp1 = (y + 1) % H;
      for (let x = 0; x < W; x++) {
        const xm1 = (x - 1 + W) % W;
        const xp1 = (x + 1) % W;
        const idx = (y * W + x) * 4;

        const tl = heightBuffer[ym1 * W + xm1];
        const t = heightBuffer[ym1 * W + x];
        const tr = heightBuffer[ym1 * W + xp1];
        const l = heightBuffer[y * W + xm1];
        const r = heightBuffer[y * W + xp1];
        const bl = heightBuffer[yp1 * W + xm1];
        const b = heightBuffer[yp1 * W + x];
        const br = heightBuffer[yp1 * W + xp1];

        const dX = (tr + 2.0 * r + br) - (tl + 2.0 * l + bl);
        const dY = (bl + 2.0 * b + br) - (tl + 2.0 * t + tr);

        let nx = -dX * normalScale;
        let ny = -dY * normalScale;
        let nz = 1.0;
        const invLen = 1.0 / Math.hypot(nx, ny, nz);
        nx *= invLen; ny *= invLen; nz *= invLen;

        nImg.data[idx] = Math.floor((nx * 0.5 + 0.5) * 255);
        nImg.data[idx + 1] = Math.floor((ny * 0.5 + 0.5) * 255);
        nImg.data[idx + 2] = Math.floor((nz * 0.5 + 0.5) * 255);
        nImg.data[idx + 3] = 255;

        const [red, green, blue, roughVal] = pixelColorFn(heightBuffer[y * W + x], x, y);
        aImg.data[idx] = red;
        aImg.data[idx + 1] = green;
        aImg.data[idx + 2] = blue;
        aImg.data[idx + 3] = 255;

        rImg.data[idx] = roughVal;
        rImg.data[idx + 1] = roughVal;
        rImg.data[idx + 2] = roughVal;
        rImg.data[idx + 3] = 255;
      }
    }

    actx.putImageData(aImg, 0, 0);
    nctx.putImageData(nImg, 0, 0);
    rctx.putImageData(rImg, 0, 0);

    const albedoTex = new THREE.CanvasTexture(aCanvas);
    albedoTex.colorSpace = THREE.SRGBColorSpace;
    albedoTex.wrapS = albedoTex.wrapT = THREE.RepeatWrapping;
    albedoTex.anisotropy = anisotropy;

    const normalTex = new THREE.CanvasTexture(nCanvas);
    normalTex.wrapS = normalTex.wrapT = THREE.RepeatWrapping;
    normalTex.anisotropy = anisotropy;

    const roughTex = new THREE.CanvasTexture(rCanvas);
    roughTex.wrapS = roughTex.wrapT = THREE.RepeatWrapping;
    roughTex.anisotropy = anisotropy;

    return { albedo: albedoTex, normal: normalTex, roughness: roughTex };
  }

  createLunarRegolithPBR() {
    const W = 512;
    const H = 512;
    const heightBuffer = new Float32Array(W * H);
    const rand = createSeededRandom(4207);

    // Pre-generate subtle toroidal micrometeorite pockmarks (for crisp normal relief without polka-dot blotches)
    const microDimples = [];
    for (let i = 0; i < 48; i++) {
      const isTiny = i >= 14;
      microDimples.push({
        x: rand(),
        y: rand(),
        r: isTiny ? (0.007 + rand() * 0.012) : (0.016 + rand() * 0.022),
        depth: isTiny ? (0.032 + rand() * 0.042) : (0.052 + rand() * 0.058)
      });
    }

    for (let y = 0; y < H; y++) {
      const ny = y / H;
      for (let x = 0; x < W; x++) {
        const nx = x / W;
        const hummocks = this.perlin.fbmPeriodic(nx, ny, 4, 3, 0.50) * 0.24;
        const clods = this.perlin.fbmPeriodic(nx + 0.37, ny + 0.61, 16, 3, 0.54) * 0.22;
        const grit = this.perlin.noise2DPeriodic((nx + 0.71) * 48, (ny + 0.17) * 48, 48, 48) * 0.14;
        heightBuffer[y * W + x] = hummocks + clods + grit;
      }
    }

    // Splat toroidal micrometeorite pockmarks with subtle raised ejecta rims
    for (let c = 0; c < microDimples.length; c++) {
      const d = microDimples[c];
      const ix = Math.floor(d.x * W);
      const iy = Math.floor(d.y * H);
      const rInt = Math.ceil(d.r * W) + 1;
      const rSq = d.r * d.r;

      for (let oy = -rInt; oy <= rInt; oy++) {
        const py = (((iy + oy) % H) + H) % H;
        let dy = py / H - d.y;
        if (dy > 0.5) dy -= 1.0;
        else if (dy < -0.5) dy += 1.0;
        const dySq = dy * dy;
        if (dySq >= rSq) continue;

        const rowOffset = py * W;
        for (let ox = -rInt; ox <= rInt; ox++) {
          const px = (((ix + ox) % W) + W) % W;
          let dx = px / W - d.x;
          if (dx > 0.5) dx -= 1.0;
          else if (dx < -0.5) dx += 1.0;
          const distSq = dx * dx + dySq;
          if (distSq < rSq) {
            const tSq = distSq / rSq;
            const w = 1.0 - tSq;
            heightBuffer[rowOffset + px] += d.depth * (w * w * (3.1 * tSq - 1.0));
          }
        }
      }
    }

    return this.bakePBRFromToroidalHeight(
      W,
      H,
      heightBuffer,
      3.5,
      (hVal) => {
        // Fine sandy lunar regolith reflectance (let normal maps & sun angle create crater shadows)
        const baseGrey = 96 + hVal * 26;
        const grain = (rand() - 0.5) * 18.0;
        const fleck = rand() > 0.97 ? 14.0 : 0.0;
        const g = THREE.MathUtils.clamp(Math.round(baseGrey + grain + fleck), 58, 148);
        const rCol = THREE.MathUtils.clamp(g + 1, 0, 255);
        const bCol = THREE.MathUtils.clamp(g + 2, 0, 255);
        const roughVal = THREE.MathUtils.clamp(Math.round((0.97 - hVal * 0.07) * 255), 234, 254);
        return [rCol, g, bCol, roughVal];
      },
      8
    );
  }

  createRegolithMicroDetailTexture() {
    const size = 256;
    const heightBuf = new Float32Array(size * size);
    const grainBuf = new Float32Array(size * size);
    const rand = createSeededRandom(8831);

    for (let y = 0; y < size; y++) {
      const ny = y / size;
      for (let x = 0; x < size; x++) {
        const nx = x / size;
        const clumps = this.perlin.fbmPeriodic(nx + 0.19, ny + 0.43, 10, 3, 0.55) * 0.48;
        const fine = this.perlin.fbmPeriodic(nx + 0.53, ny + 0.11, 28, 2, 0.52) * 0.28;
        heightBuf[y * size + x] = clumps + fine;
        grainBuf[y * size + x] = (rand() - 0.5) * 0.30;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(size, size);
    const data = img.data;

    for (let y = 0; y < size; y++) {
      const ym1 = (y - 1 + size) % size;
      const yp1 = (y + 1) % size;
      for (let x = 0; x < size; x++) {
        const xm1 = (x - 1 + size) % size;
        const xp1 = (x + 1) % size;
        const idx = (y * size + x) * 4;

        const hVal = heightBuf[y * size + x] + grainBuf[y * size + x];
        const dX = heightBuf[y * size + xp1] - heightBuf[y * size + xm1];
        const dY = heightBuf[yp1 * size + x] - heightBuf[ym1 * size + x];

        data[idx] = THREE.MathUtils.clamp(Math.round(128 + hVal * 140), 0, 255);
        data[idx + 1] = THREE.MathUtils.clamp(Math.round(128 - dX * 220), 0, 255);
        data[idx + 2] = THREE.MathUtils.clamp(Math.round(128 - dY * 220), 0, 255);
        data[idx + 3] = 255;
      }
    }

    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    return tex;
  }

  createLunarRockPBR() {
    const size = 256;
    const heightBuffer = new Float32Array(size * size);
    const rand = createSeededRandom(5109);

    for (let y = 0; y < size; y++) {
      const ny = y / size;
      for (let x = 0; x < size; x++) {
        const nx = x / size;
        const strata = this.perlin.fbmPeriodic(nx, ny, 4, 3, 0.54) * 0.42;
        const fracture = Math.abs(this.perlin.noise2DPeriodic(nx * 10, ny * 10, 10, 10)) * 0.28;
        const vesicles = this.perlin.noise2DPeriodic(nx * 24, ny * 24, 24, 24);
        const pits = vesicles < -0.22 ? (vesicles + 0.22) * 0.55 : 0.0;
        heightBuffer[y * size + x] = strata - fracture + pits;
      }
    }

    return this.bakePBRFromToroidalHeight(
      size,
      size,
      heightBuffer,
      4.2,
      (hVal) => {
        // Dust-coated lunar basalt & breccia rock albedo matching regolith tones
        const crystal = rand() > 0.95 ? 14 : (rand() - 0.5) * 12;
        const g = THREE.MathUtils.clamp(Math.round(86 + hVal * 44 + crystal), 44, 134);
        const roughVal = THREE.MathUtils.clamp(Math.round((0.93 - hVal * 0.12) * 255), 210, 252);
        return [g, g, Math.min(255, g + 2), roughVal];
      },
      4
    );
  }

  createLunarEnvironmentMap() {
    const W = 128;
    const H = 64;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(W, H);
    const data = img.data;
    const dir = new THREE.Vector3();

    for (let y = 0; y < H; y++) {
      const v = 1.0 - (y + 0.5) / H;
      const phi = (v - 0.5) * Math.PI;
      const cosPhi = Math.cos(phi);
      const sinPhi = Math.sin(phi);

      for (let x = 0; x < W; x++) {
        const u = (x + 0.5) / W;
        const theta = (u - 0.5) * Math.PI * 2.0;
        dir.set(cosPhi * Math.cos(theta), sinPhi, cosPhi * Math.sin(theta));

        const sunDot = Math.max(0.0, dir.dot(this.sunDir));
        const sunCore = Math.pow(sunDot, 160.0) * 255.0;
        const sunHalo = Math.pow(sunDot, 14.0) * 58.0;

        let r = 3;
        let g = 3;
        let b = 5;

        if (dir.y < 0.0) {
          // Neutral grey lunar regolith bounce reflection on lower hemisphere
          const groundT = smoothstep(0.0, -0.35, dir.y);
          const bounce = 42 + groundT * 24;
          r = bounce;
          g = bounce;
          b = bounce + 3;
        }

        const idx = (y * W + x) * 4;
        data[idx] = THREE.MathUtils.clamp(Math.round(r + sunCore + sunHalo), 0, 255);
        data[idx + 1] = THREE.MathUtils.clamp(Math.round(g + sunCore + sunHalo * 0.96), 0, 255);
        data[idx + 2] = THREE.MathUtils.clamp(Math.round(b + sunCore + sunHalo * 0.90), 0, 255);
        data[idx + 3] = 255;
      }
    }

    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(canvas);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    return tex;
  }

  createModuleGaugesTexture() {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size; canvas.height = size;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#dbd6ce';
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = '#9e978e';
    ctx.lineWidth = 3;
    ctx.strokeRect(8, 8, size - 16, size - 16);

    const g1x = size * 0.75;
    const g1y = size * 0.32;
    const gRad = 48;

    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(g1x, g1y, gRad, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#fef2f2';
    ctx.lineWidth = 2;
    for (let a = 0; a < Math.PI * 1.5; a += Math.PI * 0.2) {
      const ang = a + Math.PI * 0.75;
      ctx.beginPath();
      ctx.moveTo(g1x + Math.cos(ang) * (gRad - 8), g1y + Math.sin(ang) * (gRad - 8));
      ctx.lineTo(g1x + Math.cos(ang) * gRad, g1y + Math.sin(ang) * gRad);
      ctx.stroke();
    }

    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(g1x, g1y);
    ctx.lineTo(g1x + Math.cos(Math.PI * 1.2) * (gRad - 10), g1y + Math.sin(Math.PI * 1.2) * (gRad - 10));
    ctx.stroke();

    return new THREE.CanvasTexture(canvas);
  }

  createCorrugatedHoseTexture() {
    const W = 256; const H = 256;
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#e8e4dc';
    ctx.fillRect(0, 0, W, H);

    for (let y = 0; y < H; y += 12) {
      const grad = ctx.createLinearGradient(0, y, 0, y + 12);
      grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.6)');
      grad.addColorStop(0.5, 'rgba(120, 115, 105, 0.4)');
      grad.addColorStop(1.0, 'rgba(50, 45, 40, 0.55)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, y, W, 10);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 16);
    return tex;
  }

  createCombustionPlaqueTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, 0, 512, 256);

    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 5;
    ctx.strokeRect(8, 8, 496, 240);

    ctx.fillStyle = 'rgba(2, 132, 199, 0.15)';
    ctx.fillRect(10, 10, 492, 46);

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 20px monospace';
    ctx.fillText('NASA CIR-L // LUNAR ECLSS RIG', 22, 42);

    ctx.fillStyle = '#10b981';
    ctx.font = 'bold 17px monospace';
    ctx.fillText('STATUS: HERMETICALLY SEALED', 22, 86);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '16px monospace';
    ctx.fillText('ENCL AIR: 21.0% O₂ // 101.3 kPa N₂/O₂', 22, 124);
    ctx.fillText('GRAVITY : 0.166g LUNAR BUOYANCY', 22, 158);

    ctx.fillStyle = '#f43f5e';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('WARNING: AMBIENT 0.0% O₂ VACUUM KILL', 22, 202);

    return new THREE.CanvasTexture(canvas);
  }

  // =========================================================================
  // 2. SPACE VACUUM SKY DOME & GRAZING SOUTH POLE LIGHTING
  // =========================================================================
  buildSpaceVacuumAndStars() {
    this.scene.background = new THREE.Color(0x000003);
    this.scene.environment = this.textures.lunarEnv;
    this.scene.environmentIntensity = 0.52;

    // Grazing Shackleton South Pole sunlight (~13.7 deg elevation) for dramatic lunar shadow relief
    this.sunLight = new THREE.DirectionalLight(0xfffdf6, 3.85);
    this.sunLight.position.copy(this.sunDir).multiplyScalar(115);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 5.0;
    this.sunLight.shadow.camera.far = 250;
    this.sunLight.shadow.camera.left = -44;
    this.sunLight.shadow.camera.right = 44;
    this.sunLight.shadow.camera.top = 44;
    this.sunLight.shadow.camera.bottom = -44;
    this.sunLight.shadow.bias = -0.00025;
    this.sunLight.shadow.normalBias = 0.015;
    this.rootGroup.add(this.sunLight);

    // Subtle regolith bounce on upward/downward hardware faces; keep shadow floor crisp & stark
    this.hemiBounceLight = new THREE.HemisphereLight(0x020204, 0x454850, 0.22);
    this.rootGroup.add(this.hemiBounceLight);

    this.ambientLight = new THREE.AmbientLight(0x0c0d10, 0.05);
    this.rootGroup.add(this.ambientLight);

    // Single-draw-call GLSL Lunar Vacuum Sky Dome (Sun disc + corona + pinpoint stars + horizon ridge)
    const skyRadius = 960;
    const skyGeo = new THREE.SphereGeometry(skyRadius, 36, 20);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uMoonSunDir: { value: this.sunDir },
      },
      vertexShader: /* glsl */`
        varying vec3 vSkyWorldPos;
        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vSkyWorldPos = worldPos.xyz;
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: /* glsl */`
        uniform vec3 uMoonSunDir;
        varying vec3 vSkyWorldPos;

        float hash31(vec3 p) {
          return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453);
        }

        vec3 sampleStarLayer(vec3 dir, float scale, float threshold, float maxRadius, float intensity) {
          vec3 grid = dir * scale;
          vec3 cell = floor(grid);
          vec3 f = fract(grid) - 0.5;
          float h1 = hash31(cell);
          if (h1 < threshold) return vec3(0.0);

          float h2 = hash31(cell + 17.3);
          float h3 = hash31(cell + 41.9);
          vec3 offset = (vec3(h1, h2, h3) - 0.5) * 0.54;
          float d = length(f - offset);
          float mask = smoothstep(maxRadius, maxRadius * 0.12, d);
          float mag = pow((h1 - threshold) / (1.0 - threshold), 1.45);

          vec3 starCol = vec3(1.0);
          if (h2 < 0.24) starCol = vec3(0.84, 0.92, 1.06);      // Hot O/B/A blue-white
          else if (h2 < 0.44) starCol = vec3(1.05, 0.94, 0.80); // Warm G/K gold-white

          return starCol * mask * (0.28 + 0.72 * mag) * intensity;
        }

        void main() {
          vec3 dir = normalize(vSkyWorldPos - cameraPosition);
          float elev = clamp(dir.y, -1.0, 1.0);

          vec3 col = vec3(0.0018, 0.0019, 0.0028);

          if (elev > -0.04) {
            // Faint Milky Way galactic dust lane + solar corona + crisp vacuum pinpoint stars
            float galaxyBand = exp(-pow((dir.y * 0.72 - dir.x * 0.52 + dir.z * 0.35) * 3.1, 2.0));
            float galaxyDust = 0.5 + 0.5 * sin(dir.x * 11.0 + dir.z * 8.0) * cos(dir.y * 9.0);
            col += vec3(0.011, 0.012, 0.017) * galaxyBand * galaxyDust;

            float sunDot = max(dot(dir, uMoonSunDir), 0.0);
            float sunGlareMask = 1.0 - pow(sunDot, 1.8) * 0.86;
            float horizonClear = smoothstep(-0.04, 0.015, elev);

            vec3 stars = sampleStarLayer(dir, 175.0, 0.935, 0.115, 0.95)
                       + sampleStarLayer(dir + vec3(0.19, 0.37, 0.11), 320.0, 0.955, 0.105, 0.62);
            col += stars * sunGlareMask * horizonClear;

            // Blazing South Pole solar disc + vacuum optical diffraction corona
            vec3 sunDisc = vec3(2.40, 2.34, 2.22) * pow(sunDot, 2200.0);
            vec3 innerCorona = vec3(0.65, 0.63, 0.58) * pow(sunDot, 110.0);
            vec3 outerGlow = vec3(0.06, 0.058, 0.055) * pow(sunDot, 10.0);
            col += (sunDisc + innerCorona + outerGlow) * horizonClear;
          }

          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      toneMapped: true,
    });

    this.skyMesh = new THREE.Mesh(skyGeo, skyMat);
    this.skyMesh.frustumCulled = false;
    this.skyMesh.updateMatrix();
    this.skyMesh.matrixAutoUpdate = false;
    this.rootGroup.add(this.skyMesh);
  }

  // =========================================================================
  // 3. SHACKLETON CRATER TOPOGRAPHY, GROUNDING & HORIZON TERRAIN (r = 580m)
  // =========================================================================
  createLunarCraterField() {
    const craters = [
      // Large framing craters (deep floors + crisp ejecta rims)
      { x: 46, z: -38, r: 28, d: 3.9, rim: 1.05, seed: 1.4 },
      { x: -56, z: -50, r: 35, d: 4.7, rim: 1.25, seed: 2.8 },
      { x: 14, z: -68, r: 26, d: 3.4, rim: 0.92, seed: 4.1 },
      // Medium secondary craters
      { x: -36, z: 18, r: 13.5, d: 1.65, rim: 0.44, seed: 5.3 },
      { x: 35, z: 22, r: 12.5, d: 1.50, rim: 0.40, seed: 6.7 },
      { x: -24, z: 36, r: 9.5, d: 1.15, rim: 0.30, seed: 7.9 },
      { x: -19, z: -25, r: 8.2, d: 1.00, rim: 0.28, seed: 9.2 },
      { x: 24, z: -15, r: 7.4, d: 0.92, rim: 0.25, seed: 10.6 },
      { x: 64, z: 42, r: 16.0, d: 2.15, rim: 0.56, seed: 12.1 },
      { x: -72, z: 28, r: 18.0, d: 2.35, rim: 0.62, seed: 13.4 },
      { x: 4, z: 58, r: 13.0, d: 1.60, rim: 0.42, seed: 14.8 },
    ];

    // Deterministic scatter of 16 small crisp craterlets (scale matched to grid spacing to prevent aliasing)
    const rand = createSeededRandom(1971);
    let placed = 0;
    let attempts = 0;
    while (placed < 16 && attempts < 140) {
      attempts++;
      const ang = rand() * Math.PI * 2;
      const dist = 28 + rand() * 88;
      const cx = Math.cos(ang) * dist;
      const cz = Math.sin(ang) * dist;
      if (Math.hypot(cx + 6.5, cz - 33.0) < 9.0) continue; // Keep panorama camera sightline crisp
      const cr = dist > 62 ? (5.2 + rand() * 2.8) : (3.0 + rand() * 2.6);
      craters.push({
        x: cx,
        z: cz,
        r: cr,
        d: cr * (0.13 + rand() * 0.03),
        rim: cr * 0.038,
        seed: rand() * 20.0,
      });
      placed++;
    }

    let maxCraterExtent = 0;
    for (let i = 0; i < craters.length; i++) {
      const c = craters[i];
      const outerR = c.r * 1.48;
      c.rOuterSq = outerR * outerR;
      const extent = Math.hypot(c.x, c.z) + outerR;
      if (extent > maxCraterExtent) maxCraterExtent = extent;
    }
    this.maxCraterExtentSq = maxCraterExtent * maxCraterExtent;
    return craters;
  }

  getLunarCraters() {
    return this.lunarCraters;
  }

  getTerrainHeight(x, z) {
    const radialSq = x * x + z * z;
    if (radialSq <= 324.0) return 0.0;
    const radialDist = Math.sqrt(radialSq);

    // 1. Broad rolling lunar plains + gentle highland swells + distance-damped micro-hummocks (zero grid aliasing)
    const macro = this.perlin.fbm(x * 0.0085, z * 0.0085, 3, 2.0, 0.45) * 2.6;
    let meso = 0.0;
    if (radialDist < 260.0) {
      const mesoFade = 1.0 - smoothstep(140.0, 260.0, radialDist);
      meso = this.perlin.fbm(x * 0.018 + 9.2, z * 0.018 - 6.4, 2, 2.0, 0.44) * 0.65 * mesoFade;
    }
    let roughHummock = 0.0;
    if (radialDist < 95.0) {
      const microFade = 1.0 - smoothstep(45.0, 95.0, radialDist);
      roughHummock = this.perlin.fbm(x * 0.08 - 5.4, z * 0.08 + 8.7, 2, 2.0, 0.48) * 0.16 * microFade;
    }
    let h = macro + meso + roughHummock;

    // 2. Multi-tier C1-continuous asymmetric lunar impact craters (O(1) skip outside crater field)
    if (radialSq <= this.maxCraterExtentSq) {
      const craters = this.lunarCraters;
      for (let i = 0; i < craters.length; i++) {
        const c = craters[i];
        const dx = x - c.x;
        const dz = z - c.z;
        const dSq = dx * dx + dz * dz;
        if (dSq >= c.rOuterSq) continue;

        const dist = Math.sqrt(dSq);
        const angle = Math.atan2(dz, dx);
        const rEff = c.r * (1.0 + 0.065 * Math.sin(angle * 3.0 + c.seed) + 0.035 * Math.cos(angle * 5.0 - c.seed * 1.7));
        const u = dist / rEff;

        if (u < 1.0) {
          const t = Math.pow(u, 1.35);
          const s = t * t * (3.0 - 2.0 * t);
          h += -c.d * (1.0 - s) + c.rim * s;
        } else if (u < 1.48) {
          const e = (u - 1.0) / 0.48;
          const apron = 1.0 - e * e * (3.0 - 2.0 * e);
          h += c.rim * apron;
        }
      }
    }

    // 3. Subtle excavated perimeter berm outside the flat HDU pad (18.5m..28m)
    let padBerm = 0.0;
    if (radialDist > 18.2 && radialDist < 28.0) {
      const bT = (radialDist - 18.2) / 9.8;
      padBerm = Math.sin(bT * Math.PI) * 0.14;
    }

    // 4. Continuous 360° Shackleton Massifs enclosing the horizon above maxCameraAltitude
    let rimHills = 0.0;
    if (radialDist > 135.0 && radialDist < 545.0) {
      const rise = smoothstep(135.0, 305.0, radialDist);
      const taper = 1.0 - smoothstep(415.0, 545.0, radialDist);
      const massifBroad = this.perlin.fbm(x * 0.0036 + 3.1, z * 0.0036 - 4.7, 2, 2.0, 0.44);
      const massifShoulder = this.perlin.fbm(x * 0.0068 - 7.3, z * 0.0068 + 2.9, 2, 2.0, 0.40);
      const rawMassif = THREE.MathUtils.clamp(0.48 + massifBroad * 0.72 + massifShoulder * 0.24, 0.0, 1.0);
      const roundedMassif = rawMassif * rawMassif * (3.0 - 2.0 * rawMassif);
      rimHills = rise * taper * (19.5 + roundedMassif * 10.5);
    }

    // 5. Smooth planetary curvature drop-off occluded behind the Shackleton rim crest
    let curvatureDrop = 0.0;
    if (radialDist > 370.0) {
      curvatureDrop = smoothstep(370.0, 575.0, radialDist) * 29.5;
    }

    // 6. Smooth C2 quintic pad blend under the HDU, support modules, and LUCI rig (18m..32m)
    let padBlend = 1.0;
    if (radialDist < 32.0) {
      const t = (radialDist - 18.0) / 14.0;
      padBlend = t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
    }

    return h * padBlend + padBerm + rimHills - curvatureDrop;
  }

  /**
   * Evaluates subtle EVA footpath / rover tire-track darkening connecting HDU, modules, and LUCI rig.
   */
  sampleOutpostTrackMask(x, z) {
    const segDist = (ax, az, bx, bz) => {
      const dx = bx - ax;
      const dz = bz - az;
      const lenSq = dx * dx + dz * dz || 1.0;
      const t = THREE.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / lenSq, 0.0, 1.0);
      return Math.hypot(x - (ax + t * dx), z - (az + t * dz));
    };

    const dLuci = segDist(-4.6, 6.4, -2.6, 8.8);
    const dLeft = segDist(-5.4, 6.2, -10.8, 2.6);
    const dRight = segDist(6.4, 4.2, 13.6, 3.2);
    const minD = Math.min(dLuci, dLeft, dRight);
    if (minD > 0.72) return 0.0;

    // Dual wheel ruts at +/-0.34m from path centerline
    const track1 = Math.exp(-Math.pow((minD - 0.34) / 0.12, 2.0));
    const track2 = Math.exp(-Math.pow((minD - 0.08) / 0.18, 2.0)) * 0.45;
    return Math.min(1.0, track1 + track2);
  }

  buildLunarTerrain() {
    const radius = 580;
    const segs = 176; // 30,976 quads = 61,952 tris (-36% vs 220x220) reaching r = 580m
    const geo = new THREE.PlaneGeometry(2, 2, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    const colors = new Float32Array(pos.count * 3);
    const craters = this.lunarCraters;

    for (let i = 0; i < pos.count; i++) {
      const gx = pos.getX(i);
      const gz = pos.getZ(i);

      // Squircle-to-disc mapping: crisp vertex density near HDU, seamless 360° circular horizon
      const dx = gx * Math.sqrt(Math.max(0.0, 1.0 - 0.5 * gz * gz));
      const dz = gz * Math.sqrt(Math.max(0.0, 1.0 - 0.5 * gx * gx));
      const rUnit = Math.hypot(dx, dz);
      const radialScale = radius * (0.18 + 0.82 * rUnit);

      const vx = dx * radialScale;
      const vz = dz * radialScale;
      const h = this.getTerrainHeight(vx, vz);

      pos.setXYZ(i, vx, h, vz);
      uv.setXY(i, vx / 22.0, -vz / 22.0);

      // Non-repeating world-space lunar mare vs highland mineral variation
      const mareNoise = this.perlin.fbm(vx * 0.013 + 31.7, vz * 0.013 - 19.4, 3, 2.0, 0.5);
      const mineralShift = this.perlin.noise2D(vx * 0.025 - 11.2, vz * 0.025 + 7.6);
      let shade = 0.94 + mareNoise * 0.18;

      // Brighter freshly excavated anorthosite ejecta rays around crater rims
      for (let c = 0; c < craters.length; c++) {
        const cr = craters[c];
        const cdx = vx - cr.x;
        const cdz = vz - cr.z;
        const cDistSq = cdx * cdx + cdz * cdz;
        if (cDistSq < cr.rOuterSq) {
          const dist = Math.sqrt(cDistSq);
          const u = dist / cr.r;
          const ejecta = Math.exp(-Math.pow((u - 1.04) / 0.28, 2.0)) * 0.095;
          const floorDarken = u < 0.7 ? (1.0 - u / 0.7) * 0.05 : 0.0;
          shade += ejecta - floorDarken;
        }
      }

      // Outpost grounding: compacted regolith pad, hardware contact AO, and EVA/rover tracks
      const baseDist = Math.hypot(vx, vz);
      if (baseDist < 17.5) {
        const padT = baseDist / 17.5;
        shade -= (1.0 - padT * padT) * 0.055;
      }
      if (baseDist < 7.2) {
        shade -= (1.0 - smoothstep(2.0, 7.2, baseDist)) * 0.14;
      }
      const leftDist = Math.hypot(vx + 12.0, vz - 1.2);
      if (leftDist < 2.6) shade -= (1.0 - leftDist / 2.6) * 0.14;
      const rightDist = Math.hypot(vx - 15.2, vz - 2.8);
      if (rightDist < 2.8) shade -= (1.0 - rightDist / 2.8) * 0.14;
      const luciDist = Math.hypot(vx + 2.6, vz - 8.8);
      if (luciDist < 1.35) shade -= (1.0 - luciDist / 1.35) * 0.18;

      if (baseDist < 18.0) {
        shade -= this.sampleOutpostTrackMask(vx, vz) * 0.075;
      }

      const cVal = THREE.MathUtils.clamp(shade, 0.64, 1.12);
      colors[i * 3] = THREE.MathUtils.clamp(cVal + mineralShift * 0.015, 0.62, 1.14);
      colors[i * 3 + 1] = cVal;
      colors[i * 3 + 2] = THREE.MathUtils.clamp(cVal + 0.012 - mineralShift * 0.010, 0.62, 1.15);
    }

    uv.needsUpdate = true;
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    // Precompute analytical horizon/crater shadow occlusion along sunDir for distant craters
    const normals = geo.attributes.normal;
    const shadowAttr = new Float32Array(pos.count);
    const sunHorizLen = Math.hypot(this.sunDir.x, this.sunDir.z) || 1.0;
    const sxDir = this.sunDir.x / sunHorizLen;
    const szDir = this.sunDir.z / sunHorizLen;
    const sunSlope = this.sunDir.y / sunHorizLen;
    const marchDists = [4.0, 10.0, 22.0, 42.0, 72.0];

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      if (Math.hypot(vx, vz) <= 22.0) {
        shadowAttr[i] = 1.0;
        continue;
      }

      const ndotl = normals.getX(i) * this.sunDir.x + normals.getY(i) * this.sunDir.y + normals.getZ(i) * this.sunDir.z;
      if (ndotl <= -0.02) {
        shadowAttr[i] = 0.0;
        continue;
      }

      let minClearance = 1.0;
      for (let m = 0; m < marchDists.length; m++) {
        const d = marchDists[m];
        const rayY = vy + sunSlope * d;
        const occY = this.getTerrainHeight(vx + sxDir * d, vz + szDir * d);
        const clearance = (rayY - occY) / (0.12 * d + 0.25);
        if (clearance < minClearance) minClearance = clearance;
        if (minClearance <= 0.0) break;
      }
      shadowAttr[i] = THREE.MathUtils.clamp(minClearance, 0.0, 1.0);
    }
    geo.setAttribute('aLunarShadow', new THREE.BufferAttribute(shadowAttr, 1));
    geo.computeBoundingBox();
    geo.computeBoundingSphere();

    const mat = new THREE.MeshStandardMaterial({
      map: this.textures.regolith.albedo,
      normalMap: this.textures.regolith.normal,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughnessMap: this.textures.regolith.roughness,
      roughness: 0.98,
      metalness: 0.0,
      envMapIntensity: 0.10,
      vertexColors: true,
      fog: false,
    });

    const detailMap = this.textures.regolithDetail;
    const sunDirUniform = this.sunDir;
    mat.customProgramCacheKey = () => 'lunar-regolith-lommel-v2';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uRegolithDetailMap = { value: detailMap };
      shader.uniforms.uMoonSunDir = { value: sunDirUniform };

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          attribute float aLunarShadow;
          varying vec3 vMoonWorldPos;
          varying vec3 vMoonWorldNormal;
          varying float vLunarMacroShadow;`
        )
        .replace(
          '#include <defaultnormal_vertex>',
          `vMoonWorldNormal = normalize((modelMatrix * vec4(objectNormal, 0.0)).xyz);
          #include <defaultnormal_vertex>`
        )
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>
          vMoonWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vLunarMacroShadow = aLunarShadow;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <map_pars_fragment>',
          `#include <map_pars_fragment>
          uniform sampler2D uRegolithDetailMap;
          uniform vec3 uMoonSunDir;
          varying vec3 vMoonWorldPos;
          varying vec3 vMoonWorldNormal;
          varying float vLunarMacroShadow;`
        )
        .replace(
          '#include <map_fragment>',
          `float uRegDetailFade = 0.0;
          vec3 uRegDetailSample = vec3(0.5);
          #ifdef USE_MAP
            vec2 uvPrimary = vMapUv;
            vec2 uvMacro = vec2(
              vMapUv.x * 0.37 - vMapUv.y * 0.23 + 0.17,
              vMapUv.x * 0.23 + vMapUv.y * 0.37 - 0.31
            );
            vec4 regPrimary = texture2D(map, uvPrimary);
            vec4 regMacro = texture2D(map, uvMacro);
            float moonViewDist = length(vViewPosition);
            float macroBlend = 0.36 + 0.32 * smoothstep(22.0, 145.0, moonViewDist);
            diffuseColor *= mix(regPrimary, regMacro, macroBlend);

            uRegDetailFade = 1.0 - smoothstep(12.0, 52.0, moonViewDist);
            if (uRegDetailFade > 0.005) {
              vec2 microUv = vMoonWorldPos.xz * 0.65;
              uRegDetailSample = texture2D(uRegolithDetailMap, microUv).rgb;
              diffuseColor.rgb *= (1.0 + (uRegDetailSample.r - 0.5) * 0.36 * uRegDetailFade);
            }
          #endif`
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          #ifdef USE_NORMALMAP_TANGENTSPACE
            if (uRegDetailFade > 0.005) {
              vec2 microSlope = (uRegDetailSample.gb - 0.5) * (0.85 * uRegDetailFade);
              normal = normalize(normal + tbn[0] * microSlope.x + tbn[1] * microSlope.y);
            }
          #endif`
        )
        .replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
          vec3 moonWorldN = normalize(vMoonWorldNormal);
          vec3 moonWorldV = normalize(cameraPosition - vMoonWorldPos);
          float moonNdotL = clamp(dot(moonWorldN, uMoonSunDir), 0.0, 1.0);
          float moonNdotV = clamp(dot(moonWorldN, moonWorldV), 0.06, 1.0);
          float moonVdotL = clamp(dot(moonWorldV, uMoonSunDir), -1.0, 1.0);
          float sunDominance = smoothstep(0.0, 0.16, moonNdotL);
          float lommelFactor = clamp(0.90 / max(moonNdotL + moonNdotV, 0.28), 0.72, 1.72);
          float oppositionSurge = 1.0 + 0.24 * pow(max(moonVdotL, 0.0), 4.0);
          float macroShadow = mix(0.06, 1.0, vLunarMacroShadow);
          reflectedLight.directDiffuse *= mix(1.0, lommelFactor * oppositionSurge * macroShadow, sunDominance);`
        )
        .replace(
          '#include <opaque_fragment>',
          `#include <opaque_fragment>
          float moonEdgeDist = length(vMoonWorldPos.xz);
          float moonEdgeDissolve = smoothstep(455.0, 575.0, moonEdgeDist);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.0018, 0.0019, 0.0028), moonEdgeDissolve);`
        );
    };

    this.terrainMesh = new THREE.Mesh(geo, mat);
    this.terrainMesh.receiveShadow = true;
    this.terrainMesh.updateMatrix();
    this.terrainMesh.matrixAutoUpdate = false;
    this.rootGroup.add(this.terrainMesh);
  }

  // =========================================================================
  // 4. EARTH IN THE LUNAR SKY (Custom Atmospheric Shader + earth.jpg + Halo)
  // =========================================================================
  buildEarthInSky() {
    const earthRadius = 38.0;
    const earthDistance = 760.0;
    const earthDir = new THREE.Vector3(0.54, 0.19, -0.82).normalize();

    this.earthGroup = new THREE.Group();
    this.earthGroup.position.copy(earthDir).multiplyScalar(earthDistance);
    this.earthGroup.rotation.z = 0.41;
    this.earthGroup.rotation.x = -0.18;
    this.earthGroup.updateMatrix();
    this.earthGroup.matrixAutoUpdate = false;

    const initialTex = this.textures.earth;
    const isLoadedImmediately = Boolean(initialTex && initialTex.image && initialTex.image.complete);

    const earthGeo = new THREE.SphereGeometry(earthRadius, 48, 32);
    const earthMat = new THREE.ShaderMaterial({
      uniforms: {
        uEarthMap: { value: initialTex },
        uMoonSunDir: { value: this.sunDir },
        uEarthLoaded: { value: isLoadedImmediately || (initialTex && initialTex.isDataTexture) ? 1.0 : 0.0 },
      },
      vertexShader: /* glsl */`
        varying vec2 vUv;
        varying vec3 vWorldNormal;
        varying vec3 vViewDir;
        void main() {
          vUv = uv;
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          vViewDir = normalize(cameraPosition - worldPos.xyz);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: /* glsl */`
        uniform sampler2D uEarthMap;
        uniform vec3 uMoonSunDir;
        uniform float uEarthLoaded;
        varying vec2 vUv;
        varying vec3 vWorldNormal;
        varying vec3 vViewDir;

        void main() {
          vec3 n = normalize(vWorldNormal);
          vec3 v = normalize(vViewDir);
          vec3 l = normalize(uMoonSunDir);

          vec3 fallbackAlbedo = vec3(0.025, 0.085, 0.22);
          vec3 mapAlbedo = texture2D(uEarthMap, vUv).rgb;
          vec3 albedo = mix(fallbackAlbedo, mapAlbedo, uEarthLoaded);

          float ndotl = dot(n, l);
          float dayFactor = smoothstep(-0.10, 0.22, ndotl);

          // Atmospheric twilight scatter along Earth's curved day-night terminator
          float terminatorBand = exp(-pow((ndotl + 0.01) / 0.11, 2.0)) * (1.0 - smoothstep(0.18, 0.38, ndotl));
          vec3 twilightTint = vec3(0.42, 0.22, 0.14) * terminatorBand * 0.35;

          // Subtle ocean specular reflection inferred from blue-dominant texels
          float oceanMask = smoothstep(0.02, 0.10, albedo.b - max(albedo.r, albedo.g) * 0.92);
          vec3 h = normalize(l + v);
          float spec = pow(max(dot(n, h), 0.0), 42.0) * oceanMask * smoothstep(0.0, 0.25, ndotl);

          // Rayleigh atmospheric scattering across sunlit limb
          float ndotv = max(dot(n, v), 0.0);
          float fresnel = pow(1.0 - ndotv, 3.0);
          float sunLimb = smoothstep(-0.18, 0.40, ndotl);
          vec3 airglow = vec3(0.18, 0.48, 0.95) * fresnel * sunLimb * 0.72;

          // Dark night limb stays solid so background stars naturally occlude behind Earth
          vec3 nightSide = albedo * 0.012 + vec3(0.002, 0.003, 0.006);
          vec3 daySide = albedo * (0.28 + 1.15 * max(ndotl, 0.0)) + vec3(0.65, 0.78, 0.95) * (spec * 0.32);

          vec3 col = mix(nightSide, daySide, dayFactor) + twilightTint + airglow;
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
      fog: false,
      toneMapped: true,
    });

    this.earthMesh = new THREE.Mesh(earthGeo, earthMat);
    // Frame Americas, Atlantic, Africa, and Europe cleanly across the sunlit gibbous face
    this.earthMesh.rotation.y = -0.82;
    this.earthMesh.castShadow = false;
    this.earthMesh.receiveShadow = false;
    this.earthMesh.frustumCulled = true;
    this.earthGroup.add(this.earthMesh);

    // Subtle outer Rayleigh blue atmospheric halo
    const atmoGeo = new THREE.SphereGeometry(earthRadius * 1.045, 48, 32);
    const atmoMat = new THREE.ShaderMaterial({
      uniforms: {
        uMoonSunDir: { value: this.sunDir },
        uColor: { value: new THREE.Color(0x4ea8ff) },
      },
      vertexShader: /* glsl */`
        varying vec3 vWorldNormal;
        varying vec3 vViewDir;
        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          vViewDir = normalize(cameraPosition - worldPos.xyz);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: /* glsl */`
        uniform vec3 uMoonSunDir;
        uniform vec3 uColor;
        varying vec3 vWorldNormal;
        varying vec3 vViewDir;
        void main() {
          vec3 n = normalize(vWorldNormal);
          vec3 v = normalize(vViewDir);
          float rim = pow(clamp(0.72 + dot(n, v), 0.0, 1.0), 3.4);
          float daySide = smoothstep(-0.22, 0.45, dot(n, normalize(uMoonSunDir)));
          float alpha = rim * daySide * 0.62;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      fog: false,
    });

    this.earthAtmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
    this.earthAtmoMesh.castShadow = false;
    this.earthAtmoMesh.receiveShadow = false;
    this.earthAtmoMesh.frustumCulled = true;
    this.earthAtmoMesh.updateMatrix();
    this.earthAtmoMesh.matrixAutoUpdate = false;
    this.earthGroup.add(this.earthAtmoMesh);

    this.rootGroup.add(this.earthGroup);
  }

  // =========================================================================
  // 5. FRACTURED INSTANCED LUNAR BRECCIA & PEBBLES (4-16x Fewer Tris + Culled)
  // =========================================================================
  weldGeometryVertices(srcGeo) {
    const posAttr = srcGeo.attributes.position;
    const uniquePositions = [];
    const indexMap = new Map();
    const indices = [];
    const count = srcGeo.index ? srcGeo.index.count : posAttr.count;

    for (let k = 0; k < count; k++) {
      const i = srcGeo.index ? srcGeo.index.getX(k) : k;
      const x = posAttr.getX(i);
      const y = posAttr.getY(i);
      const z = posAttr.getZ(i);
      const key = `${Math.round(x * 1e4)}_${Math.round(y * 1e4)}_${Math.round(z * 1e4)}`;
      let vertIdx = indexMap.get(key);
      if (vertIdx === undefined) {
        vertIdx = uniquePositions.length / 3;
        indexMap.set(key, vertIdx);
        uniquePositions.push(x, y, z);
      }
      indices.push(vertIdx);
    }

    const welded = new THREE.BufferGeometry();
    welded.setAttribute('position', new THREE.Float32BufferAttribute(uniquePositions, 3));
    welded.setIndex(indices);
    return welded;
  }

  createFracturedLunarRockGeometry(variant = 0, detail = 2) {
    const base = new THREE.IcosahedronGeometry(1.0, detail);
    const geo = this.weldGeometryVertices(base);
    base.dispose();

    const pos = geo.attributes.position;
    const uvs = new Float32Array(pos.count * 2);
    const colors = new Float32Array(pos.count * 3);

    const configs = [
      { seed: 3.1, ax: 1.22, ay: 0.68, az: 0.96 }, // Angular lunar breccia boulder
      { seed: 7.4, ax: 1.32, ay: 0.54, az: 1.04 }, // Fractured basalt slab
      { seed: 12.9, ax: 0.98, ay: 0.78, az: 1.14 } // Sub-angular highland cobble
    ];
    const cfg = configs[variant % configs.length];

    // Pre-defined fracture cleavage plane directions for crisp rocky facets
    const planes = [
      new THREE.Vector3(0.72, 0.58, 0.38).normalize(),
      new THREE.Vector3(-0.66, 0.52, -0.54).normalize(),
      new THREE.Vector3(0.24, 0.44, -0.86).normalize(),
      new THREE.Vector3(-0.42, 0.74, 0.52).normalize(),
    ];

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const len = Math.hypot(vx, vy, vz) || 1.0;
      const nx = vx / len;
      const ny = vy / len;
      const nz = vz / len;

      const n1 = this.perlin.noise2D(nx * 1.9 + cfg.seed, nz * 1.9 - cfg.seed * 0.6);
      const n2 = this.perlin.noise2D(ny * 2.5 - cfg.seed * 0.4, (nx + nz) * 1.7);
      const ridge = 1.0 - Math.abs(this.perlin.noise2D(nx * 4.4 + cfg.seed, ny * 4.4 - nz * 3.8));
      let disp = 1.0 + n1 * 0.24 + n2 * 0.14 + (ridge - 0.5) * 0.14;

      // Planar cleavage cuts give realistic sharp lunar fracture faces instead of smooth blobs
      for (let p = 0; p < planes.length; p++) {
        const pl = planes[(p + variant) % planes.length];
        const align = nx * pl.x + ny * pl.y + nz * pl.z;
        if (align > 0.48) {
          disp -= (align - 0.48) * 0.42;
        }
      }

      const rx = nx * disp * cfg.ax;
      let ry = ny * disp * cfg.ay;
      const rz = nz * disp * cfg.az;

      if (ry < -0.16) {
        ry = -0.16 + (ry + 0.16) * 0.38;
      }

      pos.setXYZ(i, rx, ry, rz);

      // Triplanar-like spherical UV projection for basalt micro-grain
      uvs[i * 2] = Math.atan2(nz, nx) / (Math.PI * 2) + 0.5;
      uvs[i * 2 + 1] = ny * 0.5 + 0.5;

      // Subtle regolith-dust shading on top surfaces and grounded AO darkening near bottom
      const baseAO = ry < 0.08 ? 0.66 + smoothstep(-0.35, 0.08, ry) * 0.24 : 0.90;
      const dustShade = baseAO + Math.max(0.0, ny) * 0.12 + n2 * 0.06;
      const c = THREE.MathUtils.clamp(dustShade, 0.55, 1.04);
      colors[i * 3] = c;
      colors[i * 3 + 1] = c;
      colors[i * 3 + 2] = Math.min(1.05, c + 0.015);
    }

    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return geo;
  }

  isClearForRock(x, z) {
    // Keep NASA HDU footprint, airlock stairs, and immediate work apron clear
    if (x > -10.8 && x < 11.2 && z > -7.6 && z < 7.8) return false;
    // Keep Left Telemetry Module, Right ECLSS Module, umbilical hoses, and LUCI rig clear
    if (Math.hypot(x + 12.0, z - 1.2) < 3.5) return false;
    if (Math.hypot(x - 15.2, z - 2.8) < 3.7) return false;
    if (x > 9.5 && x < 15.2 && z > 0.6 && z < 3.8) return false;
    if (Math.hypot(x + 2.6, z - 8.8) < 2.8) return false;
    if (x > -6.4 && x < -1.2 && z > 5.0 && z < 10.4) return false;

    // Keep camera viewpoints clear while allowing natural foreground stones in frame
    if (Math.hypot(x + 2.6, z - 11.6) < 2.6) return false; // LUCI combustion camera
    if (Math.hypot(x + 6.5, z - 33.0) < 3.2) return false; // Panorama camera
    if (Math.hypot(x - 6.2, z - 19.5) < 2.8) return false; // Habitat camera
    if (Math.hypot(x - 20.5, z - 13.8) < 2.8) return false; // Power camera

    return true;
  }

  buildInstancedLunarBoulders() {
    const rand = createSeededRandom(1972);
    this.rockMeshes = [];

    const boulderGeometries = [
      this.createFracturedLunarRockGeometry(0, 2),
      this.createFracturedLunarRockGeometry(1, 2),
      this.createFracturedLunarRockGeometry(2, 2),
    ];
    const pebbleGeo = this.createFracturedLunarRockGeometry(1, 1);

    const rockMat = new THREE.MeshStandardMaterial({
      map: this.textures.rock.albedo,
      normalMap: this.textures.rock.normal,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: this.textures.rock.roughness,
      color: 0xffffff,
      roughness: 0.94,
      metalness: 0.02,
      envMapIntensity: 0.12,
      vertexColors: true,
    });

    const buckets = [[], [], []];
    const pebbles = [];

    const addRock = (x, z, scale, variantIdx, tiltLimit = 0.24, targetBucket = buckets[variantIdx % 3]) => {
      if (!this.isClearForRock(x, z)) return;
      const sx = scale * (0.84 + rand() * 0.36);
      const sy = scale * (0.72 + rand() * 0.35);
      const sz = scale * (0.84 + rand() * 0.36);
      const y = this.getTerrainHeight(x, z) - sy * 0.28;
      const tone = 0.56 + rand() * 0.24;

      targetBucket.push({
        pos: new THREE.Vector3(x, y, z),
        rot: new THREE.Euler(
          (rand() - 0.5) * tiltLimit,
          rand() * Math.PI * 2,
          (rand() - 0.5) * tiltLimit
        ),
        scale: new THREE.Vector3(sx, sy, sz),
        color: new THREE.Color(tone, tone, Math.min(1.0, tone + 0.015)),
      });
    };

    // 1. Curated anchor boulders framing the outpost & foreground edges (natural, not cluttered)
    const anchorBoulders = [
      { x: -11.4, z: 14.8, s: 0.44, v: 0 },
      { x: 9.2, z: 14.4, s: 0.40, v: 1 },
      { x: -14.8, z: 19.6, s: 0.52, v: 2 },
      { x: 11.8, z: 21.5, s: 0.48, v: 0 },
      { x: -16.2, z: 12.2, s: 0.54, v: 0 },
      { x: 16.8, z: 13.6, s: 0.50, v: 1 },
      { x: -19.5, z: 20.4, s: 0.46, v: 2 },
      { x: 21.0, z: -11.5, s: 0.66, v: 0 },
      { x: -23.5, z: -14.0, s: 0.60, v: 1 },
      { x: 28.5, z: -20.0, s: 0.74, v: 0 },
      { x: -30.0, z: -26.5, s: 0.80, v: 2 },
      { x: 14.5, z: -24.0, s: 0.48, v: 1 },
      { x: -2.5, z: 22.8, s: 0.36, v: 1 },
      { x: 5.4, z: 26.2, s: 0.42, v: 2 },
    ];

    for (let i = 0; i < anchorBoulders.length; i++) {
      const b = anchorBoulders[i];
      addRock(b.x, b.z, b.s, b.v, 0.22);
      const satellites = 2 + (i % 2);
      for (let k = 0; k < satellites; k++) {
        const ang = rand() * Math.PI * 2;
        const dist = b.s * 1.7 + rand() * 1.8;
        addRock(
          b.x + Math.cos(ang) * dist,
          b.z + Math.sin(ang) * dist,
          0.11 + rand() * 0.14,
          (b.v + k + 1) % 3,
          0.34,
          pebbles
        );
      }
    }

    // 2. Crater-rim ejecta boulders (geologically concentrated around crater rims)
    for (let c = 0; c < Math.min(9, this.lunarCraters.length); c++) {
      const cr = this.lunarCraters[c];
      const count = c < 3 ? 5 : 3;
      for (let k = 0; k < count; k++) {
        const ang = rand() * Math.PI * 2;
        const dist = cr.r * (0.94 + rand() * 0.24);
        addRock(
          cr.x + Math.cos(ang) * dist,
          cr.z + Math.sin(ang) * dist,
          0.32 + rand() * 0.48,
          (c + k) % 3,
          0.30
        );
      }
    }

    // 3. Moderate mid-field lunar boulders (15m..98m)
    let placedMid = 0;
    let guard = 0;
    while (placedMid < 48 && guard < 280) {
      guard++;
      const angle = rand() * Math.PI * 2;
      const dist = 15.0 + Math.pow(rand(), 0.88) * 82.0;
      const rx = Math.cos(angle) * dist;
      const rz = Math.sin(angle) * dist;
      if (!this.isClearForRock(rx, rz)) continue;
      addRock(rx, rz, 0.28 + Math.pow(rand(), 1.4) * 0.54, placedMid % 3, 0.28);
      placedMid++;
    }

    // 4. Lightweight cobble & regolith stone scatter (detail=1, no shadow map overhead)
    let placedPebbles = 0;
    guard = 0;
    while (placedPebbles < 180 && guard < 600) {
      guard++;
      const angle = rand() * Math.PI * 2;
      const dist = 12.5 + Math.pow(rand(), 0.85) * 48.0;
      const rx = Math.cos(angle) * dist;
      const rz = Math.sin(angle) * dist;
      if (!this.isClearForRock(rx, rz)) continue;
      const scale = placedPebbles < 75 ? (0.12 + rand() * 0.13) : (0.06 + rand() * 0.06);
      addRock(rx, rz, scale, placedPebbles % 3, 0.40, pebbles);
      placedPebbles++;
    }

    const populateInstancedMesh = (geometry, items, castShadow) => {
      if (items.length === 0) {
        geometry.dispose();
        return;
      }
      const instMesh = new THREE.InstancedMesh(geometry, rockMat, items.length);
      instMesh.castShadow = castShadow;
      instMesh.receiveShadow = true;

      const dummy = new THREE.Object3D();
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        dummy.position.copy(it.pos);
        dummy.rotation.copy(it.rot);
        dummy.scale.copy(it.scale);
        dummy.updateMatrix();
        instMesh.setMatrixAt(i, dummy.matrix);
        instMesh.setColorAt(i, it.color);
      }
      instMesh.instanceMatrix.needsUpdate = true;
      if (instMesh.instanceColor) instMesh.instanceColor.needsUpdate = true;
      instMesh.computeBoundingSphere();
      instMesh.frustumCulled = true;
      instMesh.updateMatrix();
      instMesh.matrixAutoUpdate = false;

      this.rockMeshes.push(instMesh);
      this.rootGroup.add(instMesh);
    };

    for (let v = 0; v < 3; v++) {
      populateInstancedMesh(boulderGeometries[v], buckets[v], true);
    }
    populateInstancedMesh(pebbleGeo, pebbles, false);
  }

  // =========================================================================
  // 6. NASA HABITAT DEMONSTRATION UNIT (HDU) ON THE LUNAR SURFACE
  // =========================================================================
  applyGroundDustWeathering(geo, yOffset, maxDustHeight, cleanHex, dustHex, dustStrength = 0.72) {
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const cleanCol = new THREE.Color(cleanHex);
    const dustCol = new THREE.Color(dustHex);
    const tmpCol = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const worldY = Math.max(0.0, vy + yOffset);

      let dustFactor = 0.0;
      if (maxDustHeight > 0.0 && worldY < maxDustHeight) {
        const t = worldY / maxDustHeight;
        const smoothFalloff = 1.0 - t * t * (3.0 - 2.0 * t);
        const mottling = 0.85 + 0.15 * this.perlin.noise2D(vx * 3.5 + 1.7, vz * 3.5 - 2.3);
        dustFactor = Math.min(1.0, Math.max(0.0, smoothFalloff * dustStrength * mottling));
      }

      tmpCol.copy(cleanCol).lerp(dustCol, dustFactor);
      colors[i * 3] = tmpCol.r;
      colors[i * 3 + 1] = tmpCol.g;
      colors[i * 3 + 2] = tmpCol.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geo;
  }

  attachHabitatUnit(hduRoot) {
    if (!hduRoot || this.isDisposed) {
      disposeHabitatModelTree(hduRoot);
      return;
    }

    if (this.habitatUnitRoot && this.habitatContainer) {
      this.habitatContainer.remove(this.habitatUnitRoot);
      disposeHabitatModelTree(this.habitatUnitRoot);
    }

    this.habitatUnitRoot = hduRoot;
    this.habitatContainer.add(hduRoot);

    const topY = hduRoot.userData?.bounds?.topY;
    if (this.apexBeaconGroup && Number.isFinite(topY)) {
      this.apexBeaconGroup.position.set(0, Math.max(6.8, topY - 0.04), 0);
    }

    this.shadowMapDirty = true;
  }

  loadHabitatUnitModel() {
    const cached = getCachedCombinedHabitatUnit({
      targetScale: DEFAULT_HABITAT_METRIC_SCALE,
      anisotropy: 8,
    });
    if (cached) {
      this.attachHabitatUnit(cached);
      return;
    }

    loadCombinedHabitatUnitCached({
      targetScale: DEFAULT_HABITAT_METRIC_SCALE,
      anisotropy: 8,
    })
      .then((hduRoot) => {
        if (this.isDisposed) {
          disposeHabitatModelTree(hduRoot);
          return;
        }
        this.attachHabitatUnit(hduRoot);
      })
      .catch((err) => {
        if (!this.isDisposed) {
          console.warn('Unable to load NASA Habitat Demonstration Unit GLBs:', err);
        }
      });
  }

  buildNASAInflatableIceHome() {
    this.buildNASAHabitatUnit();
  }

  buildNASAHabitatUnit() {
    this.habGroup = new THREE.Group();
    this.habGroup.position.set(0, 0, 0);

    const legMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.45,
      metalness: 0.72,
      vertexColors: true
    });

    // --- A. COMBINED NASA HABITAT DEMONSTRATION UNIT (PART 1 + PART 2 GLB) ---
    this.habitatContainer = new THREE.Group();
    this.habitatContainer.position.set(0, 0, 0);
    this.habGroup.add(this.habitatContainer);

    // Apex Communication Mast & Warning Strobe Beacon (snapped to HDU roof once loaded)
    this.apexBeaconGroup = new THREE.Group();
    this.apexBeaconGroup.position.set(0, 12.10, 0);

    const mastGeo = new THREE.CylinderGeometry(0.055, 0.085, 1.15, 8);
    const mastMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.85, roughness: 0.3 });
    const mast = new THREE.Mesh(mastGeo, mastMat);
    mast.position.set(0, 0.57, 0);
    mast.castShadow = true;
    this.apexBeaconGroup.add(mast);

    this.beaconMat = new THREE.MeshStandardMaterial({
      color: 0xff3b30,
      emissive: new THREE.Color(0xff2200),
      emissiveIntensity: 3.0,
      roughness: 0.1
    });
    this.apexBeaconMesh = new THREE.Mesh(new THREE.SphereGeometry(0.20, 16, 16), this.beaconMat);
    this.apexBeaconMesh.position.set(0, 1.18, 0);
    this.apexBeaconGroup.add(this.apexBeaconMesh);

    this.beaconLight = new THREE.PointLight(0xff3b30, 3.4, 16.0, 1.5);
    this.beaconLight.position.set(0, 1.22, 0);
    this.apexBeaconGroup.add(this.beaconLight);
    this.habGroup.add(this.apexBeaconGroup);

    // Exterior HDU EVA Porch, Stairway Floodlight & Perimeter Fill Lights (tightened ranges)
    this.habCoreLight = new THREE.PointLight(0xfff4e0, this.baseCoreIntensity, 26, 1.35);
    this.habCoreLight.position.set(0.8, 5.2, 8.2);
    this.habGroup.add(this.habCoreLight);

    this.habIceGlow = new THREE.PointLight(0xbfe4ff, this.basePerimeterIntensity, 26, 1.4);
    this.habIceGlow.position.set(7.5, 7.6, -7.8);
    this.habGroup.add(this.habIceGlow);

    // Downward exterior light illuminating the yellow crew stairs & regolith apron
    this.groundPoolLight = new THREE.SpotLight(0xfff7ed, 4.2, 20, Math.PI / 2.3, 0.7, 1.3);
    this.groundPoolLight.position.set(-3.5, 7.0, 7.2);
    this.groundPoolLight.target.position.set(-5.6, 0, 6.2);
    this.habGroup.add(this.groundPoolLight);
    this.habGroup.add(this.groundPoolLight.target);

    this.loadHabitatUnitModel();

    // --- B. DUAL FLEXIBLE UMBILICAL DUCTS (HDU Right Excursion Bay -> ECLSS Module) ---
    const hoseMat = new THREE.MeshStandardMaterial({
      map: this.textures.corrugated,
      color: 0xe5e0d5,
      roughness: 0.62,
      metalness: 0.15
    });

    const curve1 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(11.0, 0.55, 1.80),
      new THREE.Vector3(11.9, 0.18, 2.35),
      new THREE.Vector3(12.7, 0.15, 2.70),
      new THREE.Vector3(13.3, 0.36, 2.90),
      new THREE.Vector3(13.9, 0.68, 3.00)
    ]);
    const hose1 = new THREE.Mesh(new THREE.TubeGeometry(curve1, 40, 0.11, 12, false), hoseMat);
    hose1.castShadow = true;
    this.habGroup.add(hose1);

    const curve2 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(10.8, 0.42, 1.45),
      new THREE.Vector3(11.8, 0.14, 2.05),
      new THREE.Vector3(12.6, 0.14, 2.40),
      new THREE.Vector3(13.3, 0.28, 2.60),
      new THREE.Vector3(14.0, 0.48, 2.70)
    ]);
    const hose2 = new THREE.Mesh(new THREE.TubeGeometry(curve2, 40, 0.08, 12, false), hoseMat);
    hose2.castShadow = true;
    this.habGroup.add(hose2);

    // --- D. LEFT SUPPORT MODULE (Telemetry & NASA Logo) ---
    const leftModGroup = new THREE.Group();
    leftModGroup.position.set(-12.0, 0, 1.2);
    leftModGroup.rotation.y = 0.25;

    const modMat = new THREE.MeshStandardMaterial({ color: 0xd6d0c4, roughness: 0.48, metalness: 0.35 });
    const boxBody = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.2, 2.5), modMat);
    boxBody.position.y = 1.55;
    boxBody.castShadow = true;
    boxBody.receiveShadow = true;
    leftModGroup.add(boxBody);

    const frontPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(2.8, 1.8),
      new THREE.MeshStandardMaterial({ map: this.textures.moduleGauges, roughness: 0.4, metalness: 0.4 })
    );
    frontPanel.position.set(0, 1.55, 1.26);
    leftModGroup.add(frontPanel);

    if (this.textures.nasaLogo) {
      leftModGroup.add(createOfficialNASALogoMesh(this.textures.nasaLogo));
    }

    [-1.3, 1.3].forEach(lx => {
      [-1.0, 1.0].forEach(lz => {
        const legGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.8, 12, 4);
        this.applyGroundDustWeathering(legGeo, 0.4, 0.34, 0x334155, 0x6e727a, 0.65);
        const leg = new THREE.Mesh(legGeo, legMat);
        leg.position.set(lx, 0.4, lz);
        leg.castShadow = true;
        leftModGroup.add(leg);

        const footGeo = new THREE.CylinderGeometry(0.24, 0.28, 0.08, 16);
        this.applyGroundDustWeathering(footGeo, 0.04, 0.14, 0x334155, 0x6e727a, 0.78);
        const foot = new THREE.Mesh(footGeo, legMat);
        foot.position.set(lx, 0.04, lz);
        foot.castShadow = true;
        foot.receiveShadow = true;
        leftModGroup.add(foot);
      });
    });

    // Work Floodlight on Outrigger Arm (with emissive emitter lens)
    const lampArmGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.8, 8);
    this.applyGroundDustWeathering(lampArmGeo, 1.55, 0.0, 0x334155, 0x334155, 0.0);
    const lampArm = new THREE.Mesh(lampArmGeo, legMat);
    lampArm.rotation.z = Math.PI / 4;
    lampArm.position.set(1.7, 1.55, 1.1);
    lampArm.castShadow = true;
    leftModGroup.add(lampArm);

    const lampHead = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.16, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3, metalness: 0.9 })
    );
    lampHead.position.set(2.05, 1.85, 1.1);
    lampHead.rotation.z = -Math.PI / 6;
    lampHead.castShadow = true;
    leftModGroup.add(lampHead);

    const lampLens = new THREE.Mesh(
      new THREE.PlaneGeometry(0.16, 0.10),
      new THREE.MeshBasicMaterial({ color: 0xfff8dc })
    );
    lampLens.position.set(2.08, 1.77, 1.1);
    lampLens.rotation.x = Math.PI / 2;
    lampLens.rotation.y = Math.PI / 6;
    leftModGroup.add(lampLens);

    this.workFloodLight = new THREE.SpotLight(0xfffaed, 3.6, 12, Math.PI / 3.5, 0.5, 1.4);
    this.workFloodLight.position.set(2.05, 1.80, 1.1);
    this.workFloodLight.target.position.set(3.5, 0, 2.5);
    leftModGroup.add(this.workFloodLight);
    leftModGroup.add(this.workFloodLight.target);

    // Articulated Telemetry Tracking Dish on Left Module Top
    const dishPedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.12, 0.5, 8),
      new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.8, roughness: 0.25 })
    );
    dishPedestal.position.set(0, 2.9, 0);
    dishPedestal.castShadow = true;
    leftModGroup.add(dishPedestal);

    this.telemetryDishGimbal = new THREE.Group();
    this.telemetryDishGimbal.position.set(0, 3.15, 0);

    const dishMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.85, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.42),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2, side: THREE.DoubleSide })
    );
    dishMesh.rotation.x = Math.PI * 0.45;
    dishMesh.castShadow = true;
    this.telemetryDishGimbal.add(dishMesh);

    const feedArm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 0.7, 8),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, metalness: 0.9, roughness: 0.2 })
    );
    feedArm.position.set(0, 0, 0.4);
    feedArm.rotation.x = Math.PI / 2;
    this.telemetryDishGimbal.add(feedArm);

    const feedHorn = new THREE.Mesh(
      new THREE.SphereGeometry(0.07, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: new THREE.Color(0x38bdf8), emissiveIntensity: 1.5 })
    );
    feedHorn.position.set(0, 0, 0.75);
    this.telemetryDishGimbal.add(feedHorn);

    leftModGroup.add(this.telemetryDishGimbal);
    this.habGroup.add(leftModGroup);

    // --- E. RIGHT SUPPORT MODULE (ECLSS / Generator with Red Status Light) ---
    const rightModGroup = new THREE.Group();
    rightModGroup.position.set(15.2, 0, 2.8);
    rightModGroup.rotation.y = -0.32;

    const eclssMat = new THREE.MeshStandardMaterial({ color: 0xcdc8bc, roughness: 0.45, metalness: 0.4 });
    [-0.85, 0.85].forEach(cx => {
      const tank = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.4, 2.3), eclssMat);
      tank.position.set(cx, 1.55, 0);
      tank.castShadow = true;
      tank.receiveShadow = true;
      rightModGroup.add(tank);
    });

    [-1.75, 1.75].forEach(ox => {
      [-1.05, 1.05].forEach(oz => {
        const jackBeamGeo = new THREE.BoxGeometry(0.35, 0.16, 0.2);
        this.applyGroundDustWeathering(jackBeamGeo, 0.4, 0.36, 0x334155, 0x6e727a, 0.32);
        const jackBeam = new THREE.Mesh(jackBeamGeo, legMat);
        jackBeam.position.set(ox * 0.72, 0.4, oz);
        jackBeam.castShadow = true;
        rightModGroup.add(jackBeam);

        const jackFootGeo = new THREE.CylinderGeometry(0.26, 0.30, 0.1, 16);
        this.applyGroundDustWeathering(jackFootGeo, 0.05, 0.15, 0x334155, 0x6e727a, 0.78);
        const jackFoot = new THREE.Mesh(jackFootGeo, legMat);
        jackFoot.position.set(ox, 0.05, oz);
        jackFoot.castShadow = true;
        jackFoot.receiveShadow = true;
        rightModGroup.add(jackFoot);
      });
    });

    [-0.3, 0.3].forEach(px => {
      const port = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.18, 0.08, 16),
        new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.3, metalness: 0.9 })
      );
      port.rotation.x = Math.PI / 2;
      port.position.set(px, 0.75, 1.18);
      rightModGroup.add(port);
    });

    const redLightPanel = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.26, 0.06),
      new THREE.MeshBasicMaterial({ color: 0xff3b30 })
    );
    redLightPanel.position.set(0.85, 1.05, 1.18);
    rightModGroup.add(redLightPanel);

    this.redStatusLight = new THREE.PointLight(0xff1818, 3.6, 7.5, 1.4);
    this.redStatusLight.position.set(0.85, 0.85, 1.40);
    rightModGroup.add(this.redStatusLight);

    const ledMat1 = new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: new THREE.Color(0x10b981), emissiveIntensity: 2.2 });
    this.eclssLedGreen = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 12), ledMat1);
    this.eclssLedGreen.position.set(-0.85, 2.35, 1.18);
    rightModGroup.add(this.eclssLedGreen);

    const ledMat2 = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: new THREE.Color(0xf59e0b), emissiveIntensity: 2.2 });
    this.eclssLedAmber = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 12), ledMat2);
    this.eclssLedAmber.position.set(-0.65, 2.35, 1.18);
    rightModGroup.add(this.eclssLedAmber);

    this.habGroup.add(rightModGroup);
    this.rootGroup.add(this.habGroup);
  }

  // =========================================================================
  // 7. NASA PSI 0.166g COMBUSTION RESEARCH CHAMBER (CIR-L / LUCI Testbed)
  // =========================================================================
  buildSurfaceCombustionExperiment() {
    const expGroup = new THREE.Group();
    expGroup.position.set(-2.6, 0.0, 8.8);

    const standMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughnessMap: this.textures.regolith.roughness,
      roughness: 0.48,
      metalness: 0.72,
      vertexColors: true
    });
    const standGeo = new THREE.CylinderGeometry(0.70, 0.82, 0.95, 32, 6);
    this.applyGroundDustWeathering(standGeo, 0.475, 0.34, 0x1e293b, 0x666a72, 0.68);
    const stand = new THREE.Mesh(standGeo, standMat);
    stand.position.y = 0.475;
    stand.castShadow = true;
    stand.receiveShadow = true;
    expGroup.add(stand);

    if (this.textures.combustionPlaque) {
      const plaqueMat = new THREE.MeshStandardMaterial({
        map: this.textures.combustionPlaque,
        roughness: 0.25,
        metalness: 0.2
      });
      const plaqueMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.36), plaqueMat);
      plaqueMesh.position.set(0, 0.50, 0.78);
      expGroup.add(plaqueMesh);
    }

    this.chamberStatusLedMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
    const statusLed = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 16), this.chamberStatusLedMat);
    statusLed.position.set(0.36, 0.84, 0.65);
    expGroup.add(statusLed);

    const umbilicalMat = new THREE.MeshStandardMaterial({
      map: this.textures.corrugated,
      color: 0x0284c7,
      roughness: 0.45,
      metalness: 0.3
    });
    const ductCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.25, -0.65),
      new THREE.Vector3(0.45, 0.15, -1.9),
      new THREE.Vector3(0.95, 0.14, -3.3),
      new THREE.Vector3(1.40, 0.22, -4.65)
    ]);
    const ductMesh = new THREE.Mesh(new THREE.TubeGeometry(ductCurve, 36, 0.07, 12, false), umbilicalMat);
    ductMesh.castShadow = true;
    expGroup.add(ductMesh);

    const chamberGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.50, 0.50, 1.05, 36, 1, true),
      new THREE.MeshStandardMaterial({
        color: 0xbae6fd,
        transparent: true,
        opacity: 0.26,
        roughness: 0.08,
        metalness: 0.15,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    );
    chamberGlass.position.y = 1.48;
    expGroup.add(chamberGlass);

    const flangeMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.25, metalness: 0.85 });
    [0.96, 2.00].forEach(fy => {
      const flange = new THREE.Mesh(new THREE.TorusGeometry(0.51, 0.035, 16, 36), flangeMat);
      flange.rotation.x = Math.PI / 2;
      flange.position.y = fy;
      expGroup.add(flange);
    });

    const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.51, 0.51, 0.045, 36), flangeMat);
    topCap.position.y = 2.02;
    expGroup.add(topCap);

    const ventValve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 0.10, 16),
      new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.3, metalness: 0.7 })
    );
    ventValve.position.set(0, 2.09, 0);
    expGroup.add(ventValve);

    const candleMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      roughness: 0.55,
      metalness: 0.05
    });
    const candle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.09, 0.28, 32),
      candleMat
    );
    candle.position.y = 1.10;
    candle.castShadow = true;
    expGroup.add(candle);

    this.candleWickMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.9 });
    const wick = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.008, 0.035, 12),
      this.candleWickMat
    );
    wick.position.y = 1.255;
    expGroup.add(wick);

    this.lunarFlameGroup = new THREE.Group();
    this.lunarFlameGroup.position.set(0, 1.27, 0);

    const outerFlameGeo = new THREE.ConeGeometry(0.14, 0.22, 24);
    outerFlameGeo.translate(0, 0.11, 0);
    const outerFlameMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.86,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.outerFlameMesh = new THREE.Mesh(outerFlameGeo, outerFlameMat);
    this.lunarFlameGroup.add(this.outerFlameMesh);

    const innerFlameGeo = new THREE.ConeGeometry(0.075, 0.13, 20);
    innerFlameGeo.translate(0, 0.065, 0);
    const innerFlameMat = new THREE.MeshBasicMaterial({
      color: 0xfffbeb,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.innerFlameMesh = new THREE.Mesh(innerFlameGeo, innerFlameMat);
    this.lunarFlameGroup.add(this.innerFlameMesh);

    const blueRingGeo = new THREE.TorusGeometry(0.07, 0.022, 12, 24);
    blueRingGeo.rotateX(Math.PI / 2);
    const blueRingMat = new THREE.MeshBasicMaterial({
      color: 0x0284c7,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const blueRingMesh = new THREE.Mesh(blueRingGeo, blueRingMat);
    blueRingMesh.position.y = 0.02;
    this.lunarFlameGroup.add(blueRingMesh);

    const glowGeo = new THREE.SphereGeometry(0.20, 16, 16);
    const glowMat = new THREE.MeshBasicMaterial({
      color: 0xfb923c,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const glowMesh = new THREE.Mesh(glowGeo, glowMat);
    glowMesh.position.y = 0.11;
    this.lunarFlameGroup.add(glowMesh);

    expGroup.add(this.lunarFlameGroup);
    this.lunarFlameMesh = this.lunarFlameGroup;
    this.combustionFlame = this.lunarFlameGroup;

    this.lunarFlameLight = new THREE.PointLight(0xfb923c, 3.4, 7.5, 1.2);
    this.lunarFlameLight.position.set(0, 1.38, 0);
    expGroup.add(this.lunarFlameLight);
    this.combustionLight = this.lunarFlameLight;

    const numSmoke = 60;
    const smokeGeo = new THREE.BufferGeometry();
    const smokePos = new Float32Array(numSmoke * 3);
    this.smokeData = [];

    for (let s = 0; s < numSmoke; s++) {
      const idx = s * 3;
      smokePos[idx] = 0;
      smokePos[idx + 1] = 1.28;
      smokePos[idx + 2] = 0;
      this.smokeData.push({ x: 0, y: 1.28, z: 0, vx: 0, vz: 0, life: 0.0 });
    }

    smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePos, 3));
    const smokeMat = new THREE.PointsMaterial({
      color: 0xcbd5e1,
      size: 0.055,
      transparent: true,
      opacity: 0.65,
      blending: THREE.NormalBlending,
      depthWrite: false
    });
    this.smokeParticles = new THREE.Points(smokeGeo, smokeMat);
    this.smokeParticles.visible = false;
    expGroup.add(this.smokeParticles);

    this.rootGroup.add(expGroup);
  }

  extinguishFlame() {
    this.isFlameExtinguished = true;
    if (this.chamberStatusLedMat) {
      this.chamberStatusLedMat.color.setHex(0xef4444);
    }
    if (this.candleWickMat) {
      this.candleWickMat.color.setHex(0xb91c1c);
    }
    if (this.smokeParticles && this.smokeData) {
      this.smokeActive = true;
      this.smokeElapsed = 0;
      this.smokeParticles.material.opacity = 0.65;
      this.smokeParticles.visible = true;
      const pos = this.smokeParticles.geometry.attributes.position.array;
      for (let s = 0; s < this.smokeData.length; s++) {
        this.smokeData[s].x = (Math.random() - 0.5) * 0.03;
        this.smokeData[s].y = 1.28 + Math.random() * 0.1;
        this.smokeData[s].z = (Math.random() - 0.5) * 0.03;
        this.smokeData[s].vx = (Math.random() - 0.5) * 0.02;
        this.smokeData[s].vz = (Math.random() - 0.5) * 0.02;
        this.smokeData[s].life = Math.random();
        pos[s * 3] = this.smokeData[s].x;
        pos[s * 3 + 1] = this.smokeData[s].y;
        pos[s * 3 + 2] = this.smokeData[s].z;
      }
      this.smokeParticles.geometry.attributes.position.needsUpdate = true;
    }
  }

  reigniteFlame() {
    this.isFlameExtinguished = false;
    this.flameCurrentScale = 0.15;
    if (this.chamberStatusLedMat) {
      this.chamberStatusLedMat.color.setHex(0x10b981);
    }
    if (this.candleWickMat) {
      this.candleWickMat.color.setHex(0x1f2937);
    }
    if (this.smokeParticles) {
      this.smokeActive = false;
      this.smokeElapsed = 0;
      this.smokeParticles.visible = false;
    }
  }

  // =========================================================================
  // 8. SIMULATION MODES
  // =========================================================================
  setSimulationMode(mode) {
    this.simulationMode = mode;

    switch (mode) {
      case 'normal':
        this.emergencyActive = false;
        this.baseCoreIntensity = 3.8;
        this.basePerimeterIntensity = 2.0;
        if (this.habCoreLight) this.habCoreLight.intensity = 3.8;
        if (this.habIceGlow) { this.habIceGlow.color.setHex(0xbfe4ff); this.habIceGlow.intensity = 2.0; }
        if (this.sunLight) this.sunLight.intensity = 3.85;
        break;

      case 'power':
        this.emergencyActive = false;
        this.baseCoreIntensity = 5.0;
        this.basePerimeterIntensity = 3.2;
        if (this.habCoreLight) this.habCoreLight.intensity = 5.0;
        if (this.habIceGlow) { this.habIceGlow.color.setHex(0x38bdf8); this.habIceGlow.intensity = 3.2; }
        break;

      case 'lifesupport':
        this.emergencyActive = false;
        this.baseCoreIntensity = 3.8;
        this.basePerimeterIntensity = 2.7;
        if (this.habIceGlow) { this.habIceGlow.color.setHex(0x10b981); this.habIceGlow.intensity = 2.7; }
        break;

      case 'thermal':
        this.emergencyActive = false;
        this.baseCoreIntensity = 3.6;
        this.basePerimeterIntensity = 2.5;
        if (this.habIceGlow) { this.habIceGlow.color.setHex(0xf59e0b); this.habIceGlow.intensity = 2.5; }
        break;

      case 'emergency':
        this.emergencyActive = true;
        this.emergencyTime = 0;
        this.baseCoreIntensity = 1.6;
        this.basePerimeterIntensity = 3.4;
        if (this.habCoreLight) this.habCoreLight.intensity = 1.6;
        if (this.habIceGlow) { this.habIceGlow.color.setHex(0xef4444); this.habIceGlow.intensity = 3.4; }
        break;
    }
  }

  // =========================================================================
  // 9. ANIMATION LOOP
  // =========================================================================
  update(delta, elapsed) {
    if (this.earthMesh) {
      this.earthMesh.rotation.y += delta * 0.005;
    }

    if (this.beaconLight && this.beaconMat) {
      const cycle = elapsed % 1.4;
      const isPulse = (cycle < 0.1) || (cycle > 0.2 && cycle < 0.3);
      const intensity = isPulse ? 3.6 : 0.05;
      this.beaconLight.intensity = intensity;
      this.beaconMat.emissiveIntensity = intensity * 1.5;
    }

    if (this.telemetryDishGimbal) {
      this.telemetryDishGimbal.rotation.y = Math.sin(elapsed * 0.35) * 0.5;
      this.telemetryDishGimbal.rotation.x = -0.22 + Math.sin(elapsed * 0.2) * 0.08;
    }

    if (this.eclssLedGreen && this.eclssLedAmber) {
      this.eclssLedGreen.material.emissiveIntensity = Math.sin(elapsed * 3.8) > 0.2 ? 2.8 : 0.2;
      this.eclssLedAmber.material.emissiveIntensity = Math.cos(elapsed * 2.4) > 0.0 ? 2.8 : 0.2;
    }

    if (this.habCoreLight) {
      this.habCoreLight.intensity = this.baseCoreIntensity + Math.sin(elapsed * 1.4) * 0.30;
    }
    if (this.habIceGlow) {
      this.habIceGlow.intensity = this.basePerimeterIntensity + Math.cos(elapsed * 1.1) * 0.22;
    }

    if (this.redStatusLight) {
      this.redStatusLight.intensity = 3.6 + Math.sin(elapsed * 1.8) * 0.7;
    }

    if (this.lunarFlameMesh && this.lunarFlameLight) {
      const targetScale = this.isFlameExtinguished ? 0.0 : 1.0;
      const currentScale = this.flameCurrentScale !== undefined ? this.flameCurrentScale : 1.0;
      this.flameCurrentScale = THREE.MathUtils.lerp(currentScale, targetScale, Math.min(1.0, delta * 8.5));

      if (this.flameCurrentScale < 0.02) {
        this.lunarFlameMesh.visible = false;
        this.lunarFlameLight.intensity = 0;
      } else {
        this.lunarFlameMesh.visible = true;
        const flameFlutter = (0.96 + Math.sin(elapsed * 10.0) * 0.04) * this.flameCurrentScale;
        const flameHeight = (1.0 + Math.sin(elapsed * 5.0) * 0.05) * this.flameCurrentScale;
        this.lunarFlameMesh.scale.set(flameFlutter, flameHeight, flameFlutter);
        this.lunarFlameLight.intensity = 3.4 * flameFlutter;
      }
    }

    if (this.smokeActive && this.smokeParticles && this.smokeData) {
      this.smokeElapsed += delta;
      const smokeProgress = this.smokeElapsed / 5.0;
      if (smokeProgress >= 1.0) {
        this.smokeActive = false;
        this.smokeParticles.visible = false;
      } else {
        const pos = this.smokeParticles.geometry.attributes.position.array;
        const numSmoke = this.smokeData.length;
        for (let s = 0; s < numSmoke; s++) {
          const p = this.smokeData[s];
          p.life += delta * 0.55;
          if (p.life > 1.0) {
            p.x = (Math.random() - 0.5) * 0.025;
            p.y = 1.28;
            p.z = (Math.random() - 0.5) * 0.025;
            p.vx = (Math.random() - 0.5) * 0.015;
            p.vz = (Math.random() - 0.5) * 0.015;
            p.life = 0.0;
          } else {
            p.y += delta * 0.22;
            p.x += p.vx * delta;
            p.z += p.vz * delta;
          }
          pos[s * 3] = p.x;
          pos[s * 3 + 1] = p.y;
          pos[s * 3 + 2] = p.z;
        }
        this.smokeParticles.geometry.attributes.position.needsUpdate = true;
        this.smokeParticles.material.opacity = 0.65 * (1.0 - smokeProgress);
      }
    }

    if (this.emergencyActive) {
      this.emergencyTime += delta;
      const strobe = Math.sin(this.emergencyTime * 8.0) > 0.0 ? 4.2 : 0.45;
      if (this.habIceGlow) this.habIceGlow.intensity = strobe;
    }
  }

  dispose() {
    this.isDisposed = true;
    if (this.scene && this.scene.environment === this.textures.lunarEnv) {
      this.scene.environment = null;
    }

    this.rootGroup.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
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
          if (typeof m.dispose === 'function') m.dispose();
        });
      }
    });

    Object.values(this.textures).forEach((entry) => {
      if (!entry) return;
      if (typeof entry.dispose === 'function') {
        entry.dispose();
      } else {
        Object.values(entry).forEach((tex) => tex && typeof tex.dispose === 'function' && tex.dispose());
      }
    });
  }
}

export const MOON_CAMERA_LIMITS = {
  farPlane: 1500,
  minDistance: 2.0,
  maxDistance: 46,
  minPolarAngle: 0.32,
  maxPolarAngle: Math.PI * 0.485,
  maxTargetRadius: 42,
  maxCameraRadius: 62,
  minTargetClearance: 0.15,
  maxTargetAltitude: 10,
  minCameraClearance: 0.65,
  maxCameraAltitude: 16.5,
};

/**
 * Keeps camera and OrbitControls target safely inside the detailed Shackleton Crater
 * exploration zone and above local regolith elevation so users cannot clip underground.
 */
export function clampMoonExplorationCamera(camera, target, getTerrainHeightFn) {
  if (!camera || !target) return false;
  const sampleHeight = typeof getTerrainHeightFn === 'function' ? getTerrainHeightFn : () => 0;

  const targetHoriz = Math.hypot(target.x, target.z);
  if (targetHoriz > MOON_CAMERA_LIMITS.maxTargetRadius) {
    const scale = MOON_CAMERA_LIMITS.maxTargetRadius / targetHoriz;
    target.x *= scale;
    target.z *= scale;
  }
  const targetFloor = sampleHeight(target.x, target.z) + MOON_CAMERA_LIMITS.minTargetClearance;
  target.y = THREE.MathUtils.clamp(target.y, targetFloor, MOON_CAMERA_LIMITS.maxTargetAltitude);

  const camHoriz = Math.hypot(camera.position.x, camera.position.z);
  if (camHoriz > MOON_CAMERA_LIMITS.maxCameraRadius) {
    const scale = MOON_CAMERA_LIMITS.maxCameraRadius / camHoriz;
    camera.position.x *= scale;
    camera.position.z *= scale;
  }
  const camFloor = sampleHeight(camera.position.x, camera.position.z) + MOON_CAMERA_LIMITS.minCameraClearance;
  const clampedY = THREE.MathUtils.clamp(camera.position.y, camFloor, MOON_CAMERA_LIMITS.maxCameraAltitude);
  const yChanged = Math.abs(clampedY - camera.position.y) > 1e-5;
  camera.position.y = clampedY;
  return yChanged;
}
