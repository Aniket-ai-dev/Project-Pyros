/**
 * MarsSurfaceScene.js
 * Ultra-High-Fidelity 3D Mars Planet Surface Environment for PROJECT PYROS.
 *
 * Features:
 * - Seamless 512x512 Toroidal Periodic Regolith PBR System + 256x256 Micro-Detail:
 *   - Periodic fBm albedo with Jezero ferric rust, dark basalt troughs, and ochre fines
 *   - True Tangent-Space Normal Map computed via periodic 3x3 Sobel kernel
 *   - GPU dual-scale anti-tiling & distance-faded micro-sand normal relief
 * - Infinite Planetary Surface Illusion (r = 520m Squircle-to-Disc):
 *   - Flat central foundation pad (r <= 18m) for NASA HDU & CIR-M testbed
 *   - Jezero Crater impact basin, eolian dunes, yardangs, and 360° rim mesas
 *   - Planetary curvature drop-off & linear-space horizon dust dissolve
 * - Procedural GLSL Martian Sky Dome:
 *   - Azimuth-matched horizon scattering & iconic cool-blue Martian sunset halo
 *   - Distant crater ridge silhouettes & optical-depth attenuated stars
 * - Sculpted Basalt Ventifacts & Cobbles (2 GPU InstancedMesh draw calls)
 * - NASA Science Outpost & 0.38g Partial-Gravity Combustion Chamber
 */

import * as THREE from 'three';
import { createOfficialNASALogoTexture, createOfficialNASALogoMesh } from '../three/nasaLogoDecal.js';
import {
  DEFAULT_HABITAT_METRIC_SCALE,
  disposeHabitatModelTree,
  getCachedCombinedHabitatUnit,
  loadCombinedHabitatUnitCached,
} from '../lib/habitatModelCache.js';

// =========================================================================
// DETERMINISTIC PRNG & TOROIDAL PERIODIC PERLIN / FBM FOR MARS GEOLOGY
// =========================================================================
export function createSeededRandom(seed = 1976) {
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

class FastPerlin {
  constructor(seed = 1976) {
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

  fbmPeriodic(u, v, basePeriod = 4, octaves = 4, gain = 0.5) {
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

const MARS_ATMOSPHERE_PARS_GLSL = /* glsl */`
uniform vec3 uMarsSunDir;
uniform vec3 uMarsHorizonBase;
uniform vec3 uMarsHorizonSun;

vec3 computeMarsHorizonScatter(vec3 dir) {
  vec2 xz = dir.xz;
  float xzLen = max(length(xz), 1e-5);
  vec2 dirXZ = xz / xzLen;
  vec2 sunXZ = normalize(uMarsSunDir.xz);
  float sunAlign = max(dot(dirXZ, sunXZ), 0.0);
  return mix(uMarsHorizonBase, uMarsHorizonSun, pow(sunAlign, 2.2) * 0.72);
}
`;

export class MarsSurfaceScene {
  constructor(scene) {
    this.scene = scene;
    this.rootGroup = new THREE.Group();
    this.scene.add(this.rootGroup);

    this.perlin = new FastPerlin(2026);

    // Lighting & Environment
    this.sunLight = null;
    this.ambientLight = null;
    this.skyMesh = null;
    this.terrainMesh = null;
    this.sunDir = new THREE.Vector3(-65, 26, -55).normalize();
    this.atmosphereColors = {
      horizonBase: new THREE.Color(0x4d2212),
      horizonSun: new THREE.Color(0x944622),
      midSky: new THREE.Color(0x281108),
      zenith: new THREE.Color(0x090403),
      fogApprox: new THREE.Color(0x582614),
    };

    // Martian Atmosphere Parameters
    this.surfaceGravity = 0.38; // 0.38g (3.72 m/s²)
    this.atmosphericPressure = 0.636; // kPa (~0.092 psi)
    this.surfaceTempC = -62.5; // °C
    this.windSpeed = 6.4; // m/s
    this.dustTau = 0.85; // Atmospheric dust optical depth

    // Interactive & Animated Entities
    this.dustParticles = null;
    this.dustParticleData = [];
    this.dustDevilGroup = null;
    this.mastcamHead = null;
    this.marsFlameMesh = null;
    this.marsFlameLight = null;
    this.hazeRibbons = [];

    // Combustion chamber state & extinction animation
    this.isFlameExtinguished = false;
    this.flameCurrentScale = 1.0;
    this.smokeParticles = null;
    this.smokeData = [];
    this.smokeActive = false;

    // Habitat & Outpost state
    this.habitatContainer = null;
    this.habitatUnitRoot = null;
    this.shadowMapDirty = false;
    this.isDisposed = false;

    // Textures cache
    this.textures = {};

    this.init();
  }

  consumeShadowMapDirty() {
    if (!this.shadowMapDirty) return false;
    this.shadowMapDirty = false;
    return true;
  }

  init() {
    this.generateHighQualityProceduralTextures();
    this.buildAtmosphericLighting();
    this.buildMartianSkyDome();
    this.buildMartianTerrain();
    this.buildInstancedBouldersAndPebbles();
    this.buildNASAScienceOutpost();
    this.buildDustPhenomena();
    this.buildSurfaceCombustionExperiment();
  }

  // =========================================================================
  // 1. TOROIDAL PERIODIC REGOLITH PBR MAPS & MICRO-DETAIL TEXTURES
  // =========================================================================
  generateHighQualityProceduralTextures() {
    const pbr = this.createRegolithPBRMaps();
    this.textures.regolith = pbr.albedo;
    this.textures.regolithNormal = pbr.normal;
    this.textures.regolithRoughness = pbr.roughness;

    this.textures.microDetail = this.createMicroSandDetailMap();
    this.textures.moduleGauges = this.createModuleGaugesTexture();
    this.textures.nasaLogo = createOfficialNASALogoTexture();
    this.textures.corrugated = this.createCorrugatedHoseTexture();
    this.textures.solar = this.createSolarPanelTexture();
    this.textures.foil = this.createGoldFoilTexture();
    this.textures.combustionPlaque = this.createCombustionPlaqueTexture();
  }

  createRegolithPBRMaps() {
    const W = 512;
    const H = 512;
    const rand = createSeededRandom(7601);

    // 1. Seamless Toroidal Elevation Heightfield Buffer
    const heightBuffer = new Float32Array(W * H);

    for (let y = 0; y < H; y++) {
      const ny = y / H;
      for (let x = 0; x < W; x++) {
        const nx = x / W;

        // Macro periodic dunes & basaltic plains
        const macro = this.perlin.fbmPeriodic(nx, ny, 4, 4, 0.50);

        // Integer-lattice periodic Transverse Eolian Ridges (zero boundary seams)
        const warp = this.perlin.noise2DPeriodic(nx * 6.0, ny * 6.0, 6, 6) * 1.9;
        const ripple = Math.sin(Math.PI * 2.0 * (7.0 * nx - 2.0 * ny) + warp) * 0.16;

        // Medium periodic rock gravel & clods
        const gravel = this.perlin.fbmPeriodic(nx + 0.37, ny + 0.61, 16, 3, 0.48) * 0.18;
        const micro = (rand() - 0.5) * 0.025;

        heightBuffer[y * W + x] = macro * 0.56 + ripple * 0.24 + gravel * 0.44 + micro;
      }
    }

    // 2. Synthesize Seamless Albedo, Tangent-Space Normal, and Roughness Maps
    const albedoCanvas = document.createElement('canvas');
    albedoCanvas.width = W;
    albedoCanvas.height = H;
    const actx = albedoCanvas.getContext('2d');
    const aImgData = actx.createImageData(W, H);
    const aData = aImgData.data;

    const normCanvas = document.createElement('canvas');
    normCanvas.width = W;
    normCanvas.height = H;
    const nctx = normCanvas.getContext('2d');
    const nImgData = nctx.createImageData(W, H);
    const nData = nImgData.data;

    const roughCanvas = document.createElement('canvas');
    roughCanvas.width = W;
    roughCanvas.height = H;
    const rctx = roughCanvas.getContext('2d');
    const rImgData = rctx.createImageData(W, H);
    const rData = rImgData.data;

    const normalScale = 3.2;

    for (let y = 0; y < H; y++) {
      const ym1 = (y - 1 + H) % H;
      const yp1 = (y + 1) % H;

      for (let x = 0; x < W; x++) {
        const xm1 = (x - 1 + W) % W;
        const xp1 = (x + 1) % W;

        const idx = (y * W + x) * 4;
        const hCenter = heightBuffer[y * W + x];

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
        nx *= invLen;
        ny *= invLen;
        nz *= invLen;

        nData[idx] = Math.floor((nx * 0.5 + 0.5) * 255);
        nData[idx + 1] = Math.floor((ny * 0.5 + 0.5) * 255);
        nData[idx + 2] = Math.floor((nz * 0.5 + 0.5) * 255);
        nData[idx + 3] = 255;

        // Balanced Jezero ferric oxide / dark basalt / ochre palette
        const normH = THREE.MathUtils.clamp((hCenter + 0.46) * 1.08, 0.0, 1.0);
        let red, green, blue;
        if (normH < 0.34) {
          const u = normH / 0.34;
          red = 84 + u * 58;
          green = 43 + u * 27;
          blue = 29 + u * 16;
        } else if (normH < 0.72) {
          const u = (normH - 0.34) / 0.38;
          red = 142 + u * 50;
          green = 70 + u * 34;
          blue = 45 + u * 22;
        } else {
          const u = (normH - 0.72) / 0.28;
          red = 192 + u * 28;
          green = 104 + u * 24;
          blue = 67 + u * 17;
        }

        const speckle = (rand() - 0.5) * 10;
        aData[idx] = THREE.MathUtils.clamp(Math.round(red + speckle), 0, 255);
        aData[idx + 1] = THREE.MathUtils.clamp(Math.round(green + speckle * 0.6), 0, 255);
        aData[idx + 2] = THREE.MathUtils.clamp(Math.round(blue + speckle * 0.4), 0, 255);
        aData[idx + 3] = 255;

        const roughVal = Math.min(250, Math.max(198, Math.round((0.95 - normH * 0.15) * 255)));
        rData[idx] = roughVal;
        rData[idx + 1] = roughVal;
        rData[idx + 2] = roughVal;
        rData[idx + 3] = 255;
      }
    }

    actx.putImageData(aImgData, 0, 0);
    nctx.putImageData(nImgData, 0, 0);
    rctx.putImageData(rImgData, 0, 0);

    const albedoTex = new THREE.CanvasTexture(albedoCanvas);
    albedoTex.colorSpace = THREE.SRGBColorSpace;
    albedoTex.wrapS = THREE.RepeatWrapping;
    albedoTex.wrapT = THREE.RepeatWrapping;
    albedoTex.anisotropy = 8;

    const normalTex = new THREE.CanvasTexture(normCanvas);
    normalTex.wrapS = THREE.RepeatWrapping;
    normalTex.wrapT = THREE.RepeatWrapping;
    normalTex.anisotropy = 8;

    const roughTex = new THREE.CanvasTexture(roughCanvas);
    roughTex.wrapS = THREE.RepeatWrapping;
    roughTex.wrapT = THREE.RepeatWrapping;
    roughTex.anisotropy = 8;

    return { albedo: albedoTex, normal: normalTex, roughness: roughTex };
  }

  createMicroSandDetailMap() {
    const size = 256;
    const heightBuf = new Float32Array(size * size);
    const grainBuf = new Float32Array(size * size);
    const rand = createSeededRandom(8842);

    for (let y = 0; y < size; y++) {
      const ny = y / size;
      for (let x = 0; x < size; x++) {
        const nx = x / size;
        const clods = this.perlin.fbmPeriodic(nx + 0.19, ny + 0.43, 10, 3, 0.54) * 0.45;
        const fine = this.perlin.fbmPeriodic(nx + 0.53, ny + 0.11, 28, 2, 0.52) * 0.28;
        heightBuf[y * size + x] = clods + fine;
        grainBuf[y * size + x] = (rand() - 0.5) * 0.22;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const imgData = ctx.createImageData(size, size);
    const data = imgData.data;

    // Pack R = micro-albedo modulation, G/B = tangent slope for GPU micro-normal relief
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

        data[idx] = THREE.MathUtils.clamp(Math.round(128 + hVal * 130), 0, 255);
        data[idx + 1] = THREE.MathUtils.clamp(Math.round(128 - dX * 200), 0, 255);
        data[idx + 2] = THREE.MathUtils.clamp(Math.round(128 - dY * 200), 0, 255);
        data[idx + 3] = 255;
      }
    }

    ctx.putImageData(imgData, 0, 0);
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    return tex;
  }

  createModuleGaugesTexture() {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    // Base aerospace painted tan/sand finish
    ctx.fillStyle = '#dbd6ce';
    ctx.fillRect(0, 0, size, size);

    // Weathered aluminum panel bevels and seams
    ctx.strokeStyle = '#9e978e';
    ctx.lineWidth = 3;
    ctx.strokeRect(8, 8, size - 16, size - 16);

    // --- DUAL INSTRUMENTATION DIAL GAUGES (Right Side) ---
    // Gauge 1: RED DIAL (Top Right)
    const g1x = size * 0.75;
    const g1y = size * 0.32;
    const gRad = 46;

    // Outer machined chrome bezel
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.arc(g1x, g1y, gRad + 6, 0, Math.PI * 2);
    ctx.fill();

    // Red gauge face
    ctx.fillStyle = '#b91c1c';
    ctx.beginPath();
    ctx.arc(g1x, g1y, gRad, 0, Math.PI * 2);
    ctx.fill();

    // Gauge tick marks
    ctx.strokeStyle = '#fef2f2';
    ctx.lineWidth = 2;
    for (let a = 0; a < Math.PI * 1.5; a += Math.PI * 0.15) {
      const ang = a + Math.PI * 0.75;
      ctx.beginPath();
      ctx.moveTo(g1x + Math.cos(ang) * (gRad - 8), g1y + Math.sin(ang) * (gRad - 8));
      ctx.lineTo(g1x + Math.cos(ang) * gRad, g1y + Math.sin(ang) * gRad);
      ctx.stroke();
    }

    // Needle
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(g1x, g1y);
    ctx.lineTo(g1x + Math.cos(Math.PI * 1.2) * (gRad - 10), g1y + Math.sin(Math.PI * 1.2) * (gRad - 10));
    ctx.stroke();

    // Center pin
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(g1x, g1y, 6, 0, Math.PI * 2);
    ctx.fill();

    // Gauge 2: BLACK / CHARCOAL DIAL (Bottom Right)
    const g2x = size * 0.75;
    const g2y = size * 0.65;

    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.arc(g2x, g2y, gRad + 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(g2x, g2y, gRad, 0, Math.PI * 2);
    ctx.fill();

    // Cyan calibration ticks
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    for (let a = 0; a < Math.PI * 1.5; a += Math.PI * 0.15) {
      const ang = a + Math.PI * 0.75;
      ctx.beginPath();
      ctx.moveTo(g2x + Math.cos(ang) * (gRad - 8), g2y + Math.sin(ang) * (gRad - 8));
      ctx.lineTo(g2x + Math.cos(ang) * gRad, g2y + Math.sin(ang) * gRad);
      ctx.stroke();
    }

    // White needle
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(g2x, g2y);
    ctx.lineTo(g2x + Math.cos(Math.PI * 1.7) * (gRad - 10), g2y + Math.sin(Math.PI * 1.7) * (gRad - 10));
    ctx.stroke();

    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(g2x, g2y, 6, 0, Math.PI * 2);
    ctx.fill();

    // Lower cooling louvers
    ctx.fillStyle = '#2d2720';
    for (let l = 0; l < 5; l++) {
      ctx.fillRect(size * 0.15, size * 0.75 + l * 12, size * 0.40, 5);
    }

    const tex = new THREE.CanvasTexture(canvas);
    return tex;
  }

  createCorrugatedHoseTexture() {
    const W = 256;
    const H = 256;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    // Base flexible vacuum duct material (creme / light grey silicone)
    ctx.fillStyle = '#e8e4dc';
    ctx.fillRect(0, 0, W, H);

    // Corrugated ring ribs along the hose length
    for (let y = 0; y < H; y += 12) {
      const grad = ctx.createLinearGradient(0, y, 0, y + 12);
      grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.6)');
      grad.addColorStop(0.5, 'rgba(120, 115, 105, 0.4)');
      grad.addColorStop(1.0, 'rgba(50, 45, 40, 0.55)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, y, W, 10);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 16);
    return tex;
  }

  createSolarPanelTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#0a192f'; // Photovoltaic silicon deep navy
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    for (let x = 0; x <= 256; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 256);
      ctx.stroke();
    }
    for (let y = 0; y <= 256; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    return tex;
  }

  createGoldFoilTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#c68b1f';
    ctx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255, 230, 110, 0.4)' : 'rgba(120, 70, 8, 0.45)';
      ctx.beginPath();
      ctx.moveTo(Math.random() * 256, Math.random() * 256);
      ctx.lineTo(Math.random() * 256, Math.random() * 256);
      ctx.lineTo(Math.random() * 256, Math.random() * 256);
      ctx.closePath();
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    return tex;
  }

  createCombustionPlaqueTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    // Deep slate chassis background
    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, 0, 512, 256);

    // Cyan technical boundary
    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 5;
    ctx.strokeRect(8, 8, 496, 240);

    // Header bar
    ctx.fillStyle = 'rgba(2, 132, 199, 0.15)';
    ctx.fillRect(10, 10, 492, 46);

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 20px monospace';
    ctx.fillText('NASA CIR-M // ECLSS CHAMBER', 22, 42);

    // Status line
    ctx.fillStyle = '#10b981';
    ctx.font = 'bold 17px monospace';
    ctx.fillText('STATUS: HERMETICALLY SEALED', 22, 86);

    // Atmosphere data
    ctx.fillStyle = '#f8fafc';
    ctx.font = '16px monospace';
    ctx.fillText('ENCL AIR: 21.0% O₂ // 101.3 kPa N₂/O₂', 22, 124);
    ctx.fillText('GRAVITY : 0.38g PARTIAL BUOYANCY', 22, 158);

    // Ambient warning
    ctx.fillStyle = '#f43f5e';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('WARNING: AMBIENT 0.13% O₂ HYPOXIA KILL', 22, 202);

    const tex = new THREE.CanvasTexture(canvas);
    return tex;
  }

  // =========================================================================
  // 2. MARTIAN LIGHTING & ATMOSPHERIC DUST HAZE
  // =========================================================================
  buildAtmosphericLighting() {
    // Atmospheric background & subtle exponential haze for props/rocks (terrain uses linear-space scatter)
    this.scene.background = this.atmosphereColors.fogApprox.clone();
    this.scene.fog = new THREE.FogExp2(this.atmosphereColors.fogApprox, 0.0022);

    // Warm bronze twilight ambient light
    this.ambientLight = new THREE.AmbientLight(0x4a2517, 1.05);
    this.scene.add(this.ambientLight);

    // Low-angled dusk sun on the horizon
    this.sunLight = new THREE.DirectionalLight(0xf6a952, 1.65);
    this.sunLight.position.set(-65, 26, -55);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 240;
    this.sunLight.shadow.camera.left = -65;
    this.sunLight.shadow.camera.right = 65;
    this.sunLight.shadow.camera.top = 65;
    this.sunLight.shadow.camera.bottom = -65;
    this.sunLight.shadow.bias = -0.0003;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);

    // Subtle warm regolith ground bounce & sky fill
    const hemiFill = new THREE.HemisphereLight(0xe8a478, 0x5c2c18, 0.55);
    this.scene.add(hemiFill);

    const bounceLight = new THREE.DirectionalLight(0x7c3418, 0.48);
    bounceLight.position.set(45, -15, 35);
    this.scene.add(bounceLight);
  }

  // =========================================================================
  // 3. PROCEDURAL GLSL MARTIAN SKY DOME (Zero Banding, Sun-Matched Horizon)
  // =========================================================================
  buildMartianSkyDome() {
    const skyRadius = 750;
    const skyGeo = new THREE.SphereGeometry(skyRadius, 36, 20);

    const skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uMarsSunDir: { value: this.sunDir },
        uMarsHorizonBase: { value: this.atmosphereColors.horizonBase },
        uMarsHorizonSun: { value: this.atmosphereColors.horizonSun },
        uMarsMidSky: { value: this.atmosphereColors.midSky },
        uMarsZenith: { value: this.atmosphereColors.zenith },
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
        ${MARS_ATMOSPHERE_PARS_GLSL}
        uniform vec3 uMarsMidSky;
        uniform vec3 uMarsZenith;
        varying vec3 vSkyWorldPos;

        void main() {
          vec3 dir = normalize(vSkyWorldPos - cameraPosition);
          float elev = clamp(dir.y, -1.0, 1.0);
          vec3 horizonColor = computeMarsHorizonScatter(dir);

          vec3 skyCol = horizonColor;
          if (elev > 0.0) {
            float upperBand = smoothstep(0.0, 0.24, elev);
            float zenithBand = smoothstep(0.18, 0.85, elev);
            skyCol = mix(horizonColor, uMarsMidSky, upperBand);
            skyCol = mix(skyCol, uMarsZenith, zenithBand);

            // Martian dust forward scattering: warm outer aureole + cool blue sunset core
            float sunDot = max(dot(dir, uMarsSunDir), 0.0);
            float elevHorizonFade = smoothstep(0.0, 0.018, elev);
            vec3 warmDust = vec3(0.42, 0.16, 0.06) * pow(sunDot, 4.0) * smoothstep(0.0, 0.16, elev) * elevHorizonFade;
            vec3 blueHalo = vec3(0.24, 0.34, 0.44) * pow(sunDot, 22.0) * smoothstep(0.0, 0.12, elev);
            vec3 sunCore = vec3(1.10, 0.96, 0.82) * pow(sunDot, 260.0) * smoothstep(0.0, 0.03, elev);
            skyCol += warmDust + blueHalo + sunCore;

            // Distant 360° crater rim silhouette band (azimuth-periodic via dirXZ, C1 continuous at elev = 0)
            vec2 dirXZ = dir.xz / max(length(dir.xz), 1e-5);
            float ridgeH = 0.016
              + 0.009 * sin(dirXZ.x * 5.0 + dirXZ.y * 3.0) * cos(dirXZ.y * 7.0 - dirXZ.x * 2.0)
              + 0.005 * sin(dirXZ.x * 13.0 - dirXZ.y * 11.0);
            float ridgeMask = smoothstep(ridgeH + 0.003, ridgeH - 0.002, elev) * smoothstep(0.0, 0.004, elev);
            vec3 ridgeCol = mix(horizonColor * 0.72, horizonColor, 0.52);
            skyCol = mix(skyCol, ridgeCol, ridgeMask * 0.80);

            // Crisp procedural stars attenuated by atmospheric dust near the horizon
            if (elev > 0.12) {
              vec3 starGrid = dir * 165.0;
              vec3 cell = floor(starGrid);
              vec3 f = fract(starGrid) - 0.5;
              float h = fract(sin(dot(cell, vec3(127.1, 311.7, 74.7))) * 43758.5453);
              float h2 = fract(sin(dot(cell, vec3(269.5, 183.3, 246.1))) * 43758.5453);
              vec3 starOffset = (vec3(h, h2, fract(h * 13.7)) - 0.5) * 0.55;
              float distToStar = length(f - starOffset);
              float starMask = step(0.918, h) * smoothstep(0.18, 0.02, distToStar);
              float starFade = smoothstep(0.12, 0.50, elev) * (1.0 - pow(sunDot, 2.0) * 0.78);
              skyCol += vec3(0.95, 0.90, 0.84) * starMask * starFade * (0.35 + 0.65 * h2);
            }
          }

          gl_FragColor = vec4(skyCol, 1.0);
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
    this.rootGroup.add(this.skyMesh);
  }

  // =========================================================================
  // 4. CIRCULAR PLANETARY TERRAIN (r = 520m Squircle-to-Disc & Horizon Blend)
  // =========================================================================
  getTerrainHeight(x, z) {
    const r = Math.hypot(x, z);
    if (r <= 18.0) return 0.0;

    // 1. Broad rolling Transverse Eolian Ridges
    const dune1 = Math.sin(x * 0.044 + z * 0.029) * 2.1;
    const dune2 = Math.cos(x * 0.026 - z * 0.050) * 1.5;

    // 2. Jezero Crater Impact Basin at (28, -22) plus subtle secondary depressions
    let crater = 0.0;
    const cDist = Math.hypot(x - 28, z + 22);
    if (cDist < 44.0) {
      const t = cDist / 44.0;
      const w = 1.0 - t * t;
      crater += 4.2 * (w * w * (2.65 * t * t - 1.0));
    }

    const c2Dist = Math.hypot(x + 68, z - 44);
    if (c2Dist < 36.0) {
      const t = c2Dist / 36.0;
      const w = 1.0 - t * t;
      crater += 3.1 * (w * w * (2.6 * t * t - 1.0));
    }

    const c3Dist = Math.hypot(x + 48, z + 66);
    if (c3Dist < 28.0) {
      const t = c3Dist / 28.0;
      const w = 1.0 - t * t;
      crater += 2.2 * (w * w * (2.6 * t * t - 1.0));
    }

    // 3. Multi-frequency geological yardang ridges
    const yardang = this.perlin.fbm(x * 0.032, z * 0.032, 3, 2.05, 0.46) * 1.5;

    // 4. Distant 360° Jezero Crater Rim Escarpment & Mesas (r = 105m..420m)
    let rimHills = 0.0;
    if (r > 105.0 && r < 420.0) {
      const rise = smoothstep(105.0, 215.0, r);
      const taper = 1.0 - smoothstep(285.0, 420.0, r);
      const ridgeNoise = this.perlin.fbm(x * 0.011 + 5.3, z * 0.011 - 3.7, 4, 2.05, 0.52);
      const mesa = Math.min(1.05, Math.max(0.0, ridgeNoise + 0.42) * 1.15);
      rimHills = rise * taper * (5.5 + mesa * 18.0);
    }

    // 5. Smooth C2 quintic foundation pad blend (18m -> 30m)
    let padBlend = 1.0;
    if (r < 30.0) {
      const t = (r - 18.0) / 12.0;
      padBlend = t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
    }

    // 6. Planetary curvature drop-off beyond 235m so horizon rolls away naturally
    let curvatureDrop = 0.0;
    if (r > 235.0) {
      const d = r - 235.0;
      curvatureDrop = 0.00042 * d * d;
    }

    return (dune1 + dune2 + crater + yardang) * padBlend + rimHills - curvatureDrop;
  }

  buildMartianTerrain() {
    const radius = 520;
    const segs = 176; // 30,976 quads (-22.5% polygons vs 200x200) reaching r = 520m
    const geo = new THREE.PlaneGeometry(2, 2, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    const colors = new Float32Array(pos.count * 3);

    for (let i = 0; i < pos.count; i++) {
      const gx = pos.getX(i);
      const gz = pos.getZ(i);

      // Squircle-to-disc mapping: crisp vertex density near HDU, seamless circular horizon
      const dx = gx * Math.sqrt(Math.max(0.0, 1.0 - 0.5 * gz * gz));
      const dz = gz * Math.sqrt(Math.max(0.0, 1.0 - 0.5 * gx * gx));
      const rUnit = Math.hypot(dx, dz);
      const radialScale = radius * (0.20 + 0.80 * rUnit);

      const vx = dx * radialScale;
      const vz = dz * radialScale;
      const h = this.getTerrainHeight(vx, vz);

      pos.setXYZ(i, vx, h, vz);
      uv.setXY(i, vx / 26.0, -vz / 26.0);

      // World-space macro geological mineral variation (eliminates repeating tile look)
      const strata = this.perlin.fbm(vx * 0.013 + 17.3, vz * 0.013 - 9.1, 3, 2.0, 0.5);
      const ironShift = this.perlin.noise2D(vx * 0.022 - 4.2, vz * 0.022 + 11.8);
      let shade = 0.96 + strata * 0.16;

      // Brighter mineral ejecta around Jezero crater rim
      const cDist = Math.hypot(vx - 28, vz + 22);
      if (cDist > 22.0 && cDist < 50.0) {
        const ejecta = Math.sin(((cDist - 22.0) / 28.0) * Math.PI) * 0.09;
        shade += ejecta;
      }

      // Subtle compacted dust darkening around NASA HDU foundation & combustion walkway
      const padDist = Math.hypot(vx, vz);
      if (padDist < 14.0) {
        const padT = padDist / 14.0;
        shade -= (1.0 - padT * padT) * 0.06;
      }

      const rCol = THREE.MathUtils.clamp(shade * (1.02 + ironShift * 0.07), 0.72, 1.15);
      const gCol = THREE.MathUtils.clamp(shade * (0.98 + strata * 0.04), 0.68, 1.10);
      const bCol = THREE.MathUtils.clamp(shade * (0.94 - ironShift * 0.04), 0.65, 1.06);

      colors[i * 3] = rCol;
      colors[i * 3 + 1] = gCol;
      colors[i * 3 + 2] = bCol;
    }

    uv.needsUpdate = true;
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    geo.computeBoundingBox();
    geo.computeBoundingSphere();

    const mat = new THREE.MeshStandardMaterial({
      map: this.textures.regolith,
      normalMap: this.textures.regolithNormal,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: this.textures.regolithRoughness,
      roughness: 0.92,
      metalness: 0.04,
      vertexColors: true,
      fog: false,
    });

    const microDetailMap = this.textures.microDetail;
    const sunDir = this.sunDir;
    const horizonBase = this.atmosphereColors.horizonBase;
    const horizonSun = this.atmosphereColors.horizonSun;

    mat.customProgramCacheKey = () => 'mars-regolith-horizon-v1';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uMicroDetailMap = { value: microDetailMap };
      shader.uniforms.uMarsSunDir = { value: sunDir };
      shader.uniforms.uMarsHorizonBase = { value: horizonBase };
      shader.uniforms.uMarsHorizonSun = { value: horizonSun };

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vMarsWorldPos;`
        )
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>
          vMarsWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <map_pars_fragment>',
          `#include <map_pars_fragment>
          uniform sampler2D uMicroDetailMap;
          ${MARS_ATMOSPHERE_PARS_GLSL}
          varying vec3 vMarsWorldPos;`
        )
        .replace(
          '#include <map_fragment>',
          `float uMarsMicroFade = 0.0;
          vec3 uMarsMicroSample = vec3(0.5);
          #ifdef USE_MAP
            vec2 uvPrimary = vMapUv;
            vec2 uvMacro = vec2(
              vMapUv.x * 0.37 - vMapUv.y * 0.23 + 0.17,
              vMapUv.x * 0.23 + vMapUv.y * 0.37 - 0.31
            );
            vec4 regPrimary = texture2D(map, uvPrimary);
            vec4 regMacro = texture2D(map, uvMacro);
            float marsViewDistMap = length(vViewPosition);
            float macroBlend = 0.38 + 0.30 * smoothstep(24.0, 140.0, marsViewDistMap);
            vec4 sampledDiffuseColor = mix(regPrimary, regMacro, macroBlend);
            diffuseColor *= sampledDiffuseColor;

            uMarsMicroFade = 1.0 - smoothstep(14.0, 52.0, marsViewDistMap);
            if (uMarsMicroFade > 0.005) {
              vec2 microUv = vMarsWorldPos.xz * 0.58;
              uMarsMicroSample = texture2D(uMicroDetailMap, microUv).rgb;
              diffuseColor.rgb *= (1.0 + (uMarsMicroSample.r - 0.5) * 0.34 * uMarsMicroFade);
            }
          #endif`
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          #ifdef USE_NORMALMAP_TANGENTSPACE
            if (uMarsMicroFade > 0.005) {
              vec2 microSlope = (uMarsMicroSample.gb - 0.5) * (0.78 * uMarsMicroFade);
              normal = normalize(normal + tbn[0] * microSlope.x + tbn[1] * microSlope.y);
            }
          #endif`
        )
        .replace(
          '#include <opaque_fragment>',
          `#include <opaque_fragment>
          vec3 marsViewDir = normalize(vMarsWorldPos - cameraPosition);
          float marsRadialDist = length(vMarsWorldPos.xz);
          float marsViewDist = length(vViewPosition);
          float marsAerialHaze = 1.0 - exp(-pow(marsViewDist * 0.0024, 2.0));
          float marsEdgeDissolve = smoothstep(255.0, 465.0, marsRadialDist);
          float marsHorizonMix = clamp(max(marsAerialHaze, marsEdgeDissolve), 0.0, 1.0);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, computeMarsHorizonScatter(marsViewDir), marsHorizonMix);`
        );
    };

    this.terrainMesh = new THREE.Mesh(geo, mat);
    this.terrainMesh.receiveShadow = true;
    this.rootGroup.add(this.terrainMesh);
  }

  // =========================================================================
  // 5. SMOOTH WELDED MARTIAN BASALT BOULDERS & COBBLES (2 InstancedMesh Calls)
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

  createSmoothMarsRockGeometry(detail = 2, seedOffset = 4.2) {
    const base = new THREE.IcosahedronGeometry(1.0, detail);
    const geo = this.weldGeometryVertices(base);
    base.dispose();

    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const len = Math.hypot(vx, vy, vz) || 1.0;
      const nx = vx / len;
      const ny = vy / len;
      const nz = vz / len;

      const n1 = this.perlin.noise2D(nx * 1.8 + seedOffset, nz * 1.8 - seedOffset * 0.7);
      const n2 = this.perlin.noise2D(ny * 2.4 - seedOffset * 0.4, (nx + nz) * 1.6);
      const lobe = Math.sin(nx * 2.7 + ny * 1.9 + seedOffset) * Math.cos(nz * 2.5 - ny * 1.6);
      const disp = 1.0 + n1 * 0.22 + n2 * 0.14 + lobe * 0.08;

      let rx = nx * disp * 1.15;
      let ry = ny * disp * 0.62;
      let rz = nz * disp * 0.96;

      if (ry < -0.15) {
        ry = -0.15 + (ry + 0.15) * 0.42;
      }
      pos.setXYZ(i, rx, ry, rz);
    }

    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return geo;
  }

  buildInstancedBouldersAndPebbles() {
    const rand = createSeededRandom(31415);
    this.rockMeshes = [];

    const populateRockBatch = ({ count, detail, seedOffset, rMin, rMax, scaleMin, scaleMax, castShadow }) => {
      const geo = this.createSmoothMarsRockGeometry(detail, seedOffset);
      const mat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.90,
        metalness: 0.06,
      });

      const inst = new THREE.InstancedMesh(geo, mat, count);
      inst.castShadow = castShadow;
      inst.receiveShadow = true;

      const dummy = new THREE.Object3D();
      const color = new THREE.Color();
      let placed = 0;
      let attempts = 0;

      while (placed < count && attempts < count * 8) {
        attempts++;
        const angle = rand() * Math.PI * 2;
        const t = Math.pow(rand(), 0.78);
        const radius = rMin + t * (rMax - rMin);
        const x = Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius;

        // Keep HDU pad, outpost modules, and camera corridors clear
        if (Math.hypot(x, z) < 18.2 && x > -15.5 && x < 18.5 && z > -9.5 && z < 12.5) continue;
        if (Math.hypot(x - 1.2, z - 27.5) < 3.2) continue;
        if (Math.hypot(x - 28.0, z + 6.0) < 3.2) continue;

        const y = this.getTerrainHeight(x, z);
        const s = scaleMin + Math.pow(rand(), 1.9) * (scaleMax - scaleMin);
        const sx = s * (0.85 + rand() * 0.45);
        const sy = s * (0.65 + rand() * 0.42);
        const sz = s * (0.85 + rand() * 0.45);

        dummy.position.set(x, y - sy * 0.18, z);
        dummy.rotation.set((rand() - 0.5) * 0.28, rand() * Math.PI * 2, (rand() - 0.5) * 0.28);
        dummy.scale.set(sx, sy, sz);
        dummy.updateMatrix();
        inst.setMatrixAt(placed, dummy.matrix);

        // Blend between dark volcanic basalt and dust-coated ferric sandstone
        const dustMix = rand();
        const shade = 0.78 + rand() * 0.36;
        color.setRGB(
          (0.30 + dustMix * 0.28) * shade,
          (0.16 + dustMix * 0.16) * shade,
          (0.11 + dustMix * 0.10) * shade
        );
        inst.setColorAt(placed, color);
        placed++;
      }

      inst.count = placed;
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();

      this.rockMeshes.push(inst);
      this.rootGroup.add(inst);
    };

    // Batch 1: Medium wind-carved Martian basalt boulders
    populateRockBatch({
      count: 110,
      detail: 2,
      seedOffset: 4.2,
      rMin: 18.5,
      rMax: 145.0,
      scaleMin: 0.28,
      scaleMax: 1.05,
      castShadow: true,
    });

    // Batch 2: Foreground basalt cobbles & gravel clusters
    populateRockBatch({
      count: 220,
      detail: 1,
      seedOffset: 11.7,
      rMin: 13.5,
      rMax: 68.0,
      scaleMin: 0.08,
      scaleMax: 0.24,
      castShadow: false,
    });
  }

  // =========================================================================
  // 6. NASA HABITAT DEMONSTRATION UNIT (HDU) & SURFACE POWER OUTPOST COMPLEX
  // =========================================================================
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

  buildNASAScienceOutpost() {
    const outpostGroup = new THREE.Group();
    outpostGroup.position.set(0, 0, 0);

    const legMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.85 });

    // =======================================================================
    // A. CENTRAL COMBINED NASA HABITAT DEMONSTRATION UNIT (PART 1 + PART 2)
    // =======================================================================
    this.habitatContainer = new THREE.Group();
    this.habitatContainer.position.set(0, 0, 0);
    outpostGroup.add(this.habitatContainer);

    // Exterior HDU Airlock Porch, Stairway Floodlight & Warm Martian Dusk Fill
    const porchFloodLight = new THREE.PointLight(0xffeedd, 4.6, 36, 1.15);
    porchFloodLight.position.set(0.8, 5.2, 8.2);
    outpostGroup.add(porchFloodLight);

    const duskFillLight = new THREE.PointLight(0xfcd5b5, 3.0, 36, 1.2);
    duskFillLight.position.set(8.0, 7.5, 9.2);
    outpostGroup.add(duskFillLight);

    const stairPoolLight = new THREE.SpotLight(0xfff5e6, 4.4, 24, Math.PI / 2.2, 0.7, 1.15);
    stairPoolLight.position.set(-3.5, 7.0, 7.2);
    stairPoolLight.target.position.set(-5.6, 0, 6.2);
    outpostGroup.add(stairPoolLight);
    outpostGroup.add(stairPoolLight.target);

    this.loadHabitatUnitModel();

    // =======================================================================
    // B. DUAL FLEXIBLE UMBILICAL DUCTS (HDU Right Excursion Bay -> ECLSS)
    // =======================================================================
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
    outpostGroup.add(hose1);

    const curve2 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(10.8, 0.42, 1.45),
      new THREE.Vector3(11.8, 0.14, 2.05),
      new THREE.Vector3(12.6, 0.14, 2.40),
      new THREE.Vector3(13.3, 0.28, 2.60),
      new THREE.Vector3(14.0, 0.48, 2.70)
    ]);
    const hose2 = new THREE.Mesh(new THREE.TubeGeometry(curve2, 40, 0.08, 12, false), hoseMat);
    hose2.castShadow = true;
    outpostGroup.add(hose2);

    // =======================================================================
    // D. LEFT SUPPORT MODULE (Telemetry Container with official NASA logo & gauges)
    // =======================================================================
    const leftModGroup = new THREE.Group();
    leftModGroup.position.set(-12.0, 0, 1.2);
    leftModGroup.rotation.y = 0.25;

    // Aerospace thermal coating container body
    const modMat = new THREE.MeshStandardMaterial({
      color: 0xd6d0c4,
      roughness: 0.48,
      metalness: 0.35
    });
    const boxBody = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.2, 2.5), modMat);
    boxBody.position.y = 1.55;
    boxBody.castShadow = true;
    boxBody.receiveShadow = true;
    leftModGroup.add(boxBody);

    // Front instrument panel with dual dial gauges and official NASA logo decal
    const gaugeMat = new THREE.MeshStandardMaterial({
      map: this.textures.moduleGauges,
      roughness: 0.4,
      metalness: 0.4
    });
    const frontPanel = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.8), gaugeMat);
    frontPanel.position.set(0, 1.55, 1.26);
    leftModGroup.add(frontPanel);

    if (this.textures.nasaLogo) {
      leftModGroup.add(createOfficialNASALogoMesh(this.textures.nasaLogo));
    }

    // 4 Telescoping Support Legs with Footpads
    [-1.3, 1.3].forEach(lx => {
      [-1.0, 1.0].forEach(lz => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.8, 12), legMat);
        leg.position.set(lx, 0.4, lz);
        leftModGroup.add(leg);

        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.08, 16), legMat);
        foot.position.set(lx, 0.04, lz);
        leftModGroup.add(foot);
      });
    });

    // Angled Ground Work Floodlight on Outrigger Arm
    const lampArm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.8, 8), legMat);
    lampArm.rotation.z = Math.PI / 4;
    lampArm.position.set(1.7, 1.55, 1.1);
    leftModGroup.add(lampArm);

    const lampHead = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.16, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3, metalness: 0.9 })
    );
    lampHead.position.set(2.05, 1.85, 1.1);
    lampHead.rotation.z = -Math.PI / 6;
    leftModGroup.add(lampHead);

    const workFloodLight = new THREE.SpotLight(0xfffaed, 3.8, 14, Math.PI / 3.5, 0.5, 1.2);
    workFloodLight.position.set(2.05, 1.80, 1.1);
    workFloodLight.target.position.set(3.5, 0, 2.5);
    leftModGroup.add(workFloodLight);
    leftModGroup.add(workFloodLight.target);

    // Guy-wire Tension Cables to ground anchor stakes
    const wireMat = new THREE.LineBasicMaterial({ color: 0x94a3b8 });
    const wirePoints = [
      new THREE.Vector3(-1.6, 2.5, 1.2), new THREE.Vector3(-3.2, 0, 2.2),
      new THREE.Vector3(-1.6, 2.5, -1.2), new THREE.Vector3(-3.2, 0, -2.2)
    ];
    for (let w = 0; w < wirePoints.length; w += 2) {
      const wGeo = new THREE.BufferGeometry().setFromPoints([wirePoints[w], wirePoints[w + 1]]);
      const wireLine = new THREE.Line(wGeo, wireMat);
      leftModGroup.add(wireLine);
    }

    outpostGroup.add(leftModGroup);

    // =======================================================================
    // E. RIGHT SUPPORT MODULE (ECLSS / Power Generator with Red Status Light)
    // =======================================================================
    const rightModGroup = new THREE.Group();
    rightModGroup.position.set(15.2, 0, 2.8);
    rightModGroup.rotation.y = -0.32;

    // Dual Curved Cylindrical Tank / Generator Casing
    const eclssMat = new THREE.MeshStandardMaterial({
      color: 0xcdc8bc,
      roughness: 0.45,
      metalness: 0.4
    });

    [-0.85, 0.85].forEach(cx => {
      const tank = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.4, 2.3), eclssMat);
      tank.position.set(cx, 1.55, 0);
      tank.castShadow = true;
      tank.receiveShadow = true;
      rightModGroup.add(tank);
    });

    // 4 Heavy-duty Stabilizing Jack Outriggers
    [-1.75, 1.75].forEach(ox => {
      [-1.05, 1.05].forEach(oz => {
        const jackBeam = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.16, 0.2), legMat);
        jackBeam.position.set(ox * 0.72, 0.4, oz);
        rightModGroup.add(jackBeam);

        const jackFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.30, 0.1, 16), legMat);
        jackFoot.position.set(ox, 0.05, oz);
        rightModGroup.add(jackFoot);
      });
    });

    // Dual Circular Exhaust Ports on front face
    [-0.3, 0.3].forEach(px => {
      const port = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.18, 0.08, 16),
        new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.3, metalness: 0.9 })
      );
      port.rotation.x = Math.PI / 2;
      port.position.set(px, 0.75, 1.18);
      rightModGroup.add(port);
    });

    // SIGNATURE RED INSPECTION / STATUS LIGHT (Casting vivid crimson glow on ground)
    const redLightPanel = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.26, 0.06),
      new THREE.MeshBasicMaterial({ color: 0xff3b30 })
    );
    redLightPanel.position.set(0.85, 1.05, 1.18);
    rightModGroup.add(redLightPanel);

    // Point Light for the Red Glow on the ground (Matches reference photo!)
    const redStatusLight = new THREE.PointLight(0xff1818, 3.6, 7.5, 1.4);
    redStatusLight.position.set(0.85, 0.85, 1.40);
    rightModGroup.add(redStatusLight);

    outpostGroup.add(rightModGroup);

    this.rootGroup.add(outpostGroup);
  }

  // =========================================================================
  // 7. SURFACE COMBUSTION TEST CHAMBER (0.38g Partial-Gravity Flame)
  // =========================================================================
  buildSurfaceCombustionExperiment() {
    const expGroup = new THREE.Group();
    expGroup.position.set(-2.6, 0.0, 8.8);

    // 1. Heavy-duty Machined Base Stand (Dark Titanium Pedestal)
    const standMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.35,
      metalness: 0.85
    });
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.70, 0.82, 0.95, 32), standMat);
    stand.position.y = 0.475;
    stand.castShadow = true;
    stand.receiveShadow = true;
    expGroup.add(stand);

    // 2. Front Telemetry & Warning Plaque on Base Stand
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

    // 3. Status LED Indicator on Base Stand (Green for nominal sealed, Red when vented)
    this.chamberStatusLedMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
    const statusLed = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 16), this.chamberStatusLedMat);
    statusLed.position.set(0.36, 0.84, 0.65);
    expGroup.add(statusLed);

    // 4. Pressurized Life-Support Umbilical Duct linking to Habitat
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

    // 5. Cylindrical Quartz Combustion Test Chamber
    // High clarity optical glass with depthWrite: false and NO transmission to avoid occluding flame!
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

    // 6. Machined Aluminum Flanges (Top and Bottom)
    const flangeMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.25, metalness: 0.85 });
    [0.96, 2.00].forEach(fy => {
      const flange = new THREE.Mesh(new THREE.TorusGeometry(0.51, 0.035, 16, 36), flangeMat);
      flange.rotation.x = Math.PI / 2;
      flange.position.y = fy;
      expGroup.add(flange);
    });

    // Top Sealed Pressure Cap & Vent Valve
    const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.51, 0.51, 0.045, 36), flangeMat);
    topCap.position.y = 2.02;
    expGroup.add(topCap);

    const ventValve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 0.10, 16),
      new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.3, metalness: 0.7 })
    );
    ventValve.position.set(0, 2.09, 0);
    expGroup.add(ventValve);

    // 7. Candle Pillar (Substantial, prominent test candle)
    const candleMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      roughness: 0.55,
      metalness: 0.05
    });
    const candle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.09, 0.28, 32),
      candleMat
    );
    candle.position.y = 1.10; // Top is at y = 1.24
    candle.castShadow = true;
    expGroup.add(candle);

    // 8. Candle Wick
    this.candleWickMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.9 });
    const wick = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.008, 0.035, 12),
      this.candleWickMat
    );
    wick.position.y = 1.255;
    expGroup.add(wick);

    // 9. 0.38g Martian Combustion Flame (Dual-layer bulbous dome envelope)
    this.marsFlameGroup = new THREE.Group();
    this.marsFlameGroup.position.set(0, 1.27, 0);

    // Outer warm orange diffusion envelope (0.38g wide dome)
    const outerFlameGeo = new THREE.ConeGeometry(0.12, 0.24, 24);
    outerFlameGeo.translate(0, 0.12, 0);
    const outerFlameMat = new THREE.MeshBasicMaterial({
      color: 0xff6200,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.outerFlameMesh = new THREE.Mesh(outerFlameGeo, outerFlameMat);
    this.marsFlameGroup.add(this.outerFlameMesh);

    // Inner bright yellow-white hot reaction core
    const innerFlameGeo = new THREE.ConeGeometry(0.065, 0.14, 20);
    innerFlameGeo.translate(0, 0.07, 0);
    const innerFlameMat = new THREE.MeshBasicMaterial({
      color: 0xfff3a1,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.innerFlameMesh = new THREE.Mesh(innerFlameGeo, innerFlameMat);
    this.marsFlameGroup.add(this.innerFlameMesh);

    // Soft outer atmospheric glow sphere
    const glowGeo = new THREE.SphereGeometry(0.18, 16, 16);
    const glowMat = new THREE.MeshBasicMaterial({
      color: 0xff4400,
      transparent: true,
      opacity: 0.30,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const glowMesh = new THREE.Mesh(glowGeo, glowMat);
    glowMesh.position.y = 0.12;
    this.marsFlameGroup.add(glowMesh);

    expGroup.add(this.marsFlameGroup);
    this.marsFlameMesh = this.marsFlameGroup; // Backwards compatible reference

    // Powerful dynamic point light for vibrant orange illumination
    this.marsFlameLight = new THREE.PointLight(0xff6a00, 3.8, 8.0, 1.2);
    this.marsFlameLight.position.set(0, 1.40, 0);
    expGroup.add(this.marsFlameLight);

    // 10. Smoke Particle System for Hypoxic Flame Extinction
    const numSmoke = 60;
    const smokeGeo = new THREE.BufferGeometry();
    const smokePos = new Float32Array(numSmoke * 3);
    this.smokeData = [];

    for (let s = 0; s < numSmoke; s++) {
      const idx = s * 3;
      smokePos[idx] = 0;
      smokePos[idx + 1] = 1.28;
      smokePos[idx + 2] = 0;
      this.smokeData.push({
        x: 0,
        y: 1.28,
        z: 0,
        vx: 0,
        vz: 0,
        life: 0.0
      });
    }

    smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePos, 3));
    const smokeMat = new THREE.PointsMaterial({
      color: 0x94a3b8,
      size: 0.06,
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

  // =========================================================================
  // 8. MARTIAN WIND & DUST PHENOMENA
  // =========================================================================
  buildDustPhenomena() {
    const numDust = 550;
    const dustGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(numDust * 3);

    for (let i = 0; i < numDust; i++) {
      const idx = i * 3;
      const x = (Math.random() - 0.5) * 90;
      const y = 0.2 + Math.random() * 9.0;
      const z = (Math.random() - 0.5) * 90;

      positions[idx] = x;
      positions[idx + 1] = y;
      positions[idx + 2] = z;

      this.dustParticleData.push({
        originX: x,
        baseY: y,
        originZ: z,
        speedX: 0.05 + Math.random() * 0.07,
        speedZ: 0.025 + Math.random() * 0.05,
        bobPhase: Math.random() * Math.PI * 2
      });
    }

    dustGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const dustMat = new THREE.PointsMaterial({
      color: 0xd97742,
      size: 0.065,
      transparent: true,
      opacity: 0.58,
      blending: THREE.NormalBlending,
      depthWrite: false
    });

    this.dustParticles = new THREE.Points(dustGeo, dustMat);
    this.rootGroup.add(this.dustParticles);

    // Distant Martian Dust Devil Column (At X = 48, Z = 36)
    this.dustDevilGroup = new THREE.Group();
    this.dustDevilGroup.position.set(48, this.getTerrainHeight(48, 36), 36);

    const ddCount = 220;
    const ddGeo = new THREE.BufferGeometry();
    const ddPositions = new Float32Array(ddCount * 3);

    for (let d = 0; d < ddCount; d++) {
      const dIdx = d * 3;
      const hNorm = d / ddCount;
      const radius = 0.4 + hNorm * 2.4;
      const angle = Math.random() * Math.PI * 2;

      ddPositions[dIdx] = Math.cos(angle) * radius;
      ddPositions[dIdx + 1] = hNorm * 20.0;
      ddPositions[dIdx + 2] = Math.sin(angle) * radius;
    }

    ddGeo.setAttribute('position', new THREE.BufferAttribute(ddPositions, 3));
    const ddMat = new THREE.PointsMaterial({
      color: 0xbd693c,
      size: 0.14,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    const ddPoints = new THREE.Points(ddGeo, ddMat);
    this.dustDevilGroup.add(ddPoints);
    this.rootGroup.add(this.dustDevilGroup);
  }

  // =========================================================================
  // 9. COMBUSTION CHAMBER EXTINCTION & REIGNITION CONTROLS
  // =========================================================================
  extinguishFlame() {
    this.isFlameExtinguished = true;
    if (this.chamberStatusLedMat) {
      this.chamberStatusLedMat.color.setHex(0xef4444); // Red indicator (vented)
    }
    if (this.candleWickMat) {
      this.candleWickMat.color.setHex(0xb91c1c); // Red ember on wick
    }
    if (this.smokeParticles && this.smokeData) {
      this.smokeActive = true;
      this.smokeParticles.visible = true;
      const pos = this.smokeParticles.geometry.attributes.position.array;
      for (let s = 0; s < this.smokeData.length; s++) {
        const sm = this.smokeData[s];
        sm.x = (Math.random() - 0.5) * 0.04;
        sm.y = 1.27 + Math.random() * 0.03;
        sm.z = (Math.random() - 0.5) * 0.04;
        sm.vx = (Math.random() - 0.5) * 0.04;
        sm.vz = (Math.random() - 0.5) * 0.04;
        sm.life = 0.8 + Math.random() * 0.9;
        const idx = s * 3;
        pos[idx] = sm.x;
        pos[idx + 1] = sm.y;
        pos[idx + 2] = sm.z;
      }
      this.smokeParticles.geometry.attributes.position.needsUpdate = true;
    }
  }

  reigniteFlame() {
    this.isFlameExtinguished = false;
    this.flameCurrentScale = 0.15;
    if (this.chamberStatusLedMat) {
      this.chamberStatusLedMat.color.setHex(0x10b981); // Green indicator (sealed)
    }
    if (this.candleWickMat) {
      this.candleWickMat.color.setHex(0x1f2937); // Carbon wick
    }
    if (this.smokeParticles) {
      this.smokeActive = false;
      this.smokeParticles.visible = false;
    }
  }

  // =========================================================================
  // 10. SIMULATION UPDATE LOOP
  // =========================================================================
  update(time, dt = 0.016) {
    // 1. Drifting Martian Dust Particles along prevailing wind
    const stepScale = dt * 60.0;
    if (this.dustParticles) {
      const posArr = this.dustParticles.geometry.attributes.position.array;
      for (let i = 0; i < this.dustParticleData.length; i++) {
        const pd = this.dustParticleData[i];
        const idx = i * 3;

        posArr[idx] += pd.speedX * stepScale;
        posArr[idx + 2] += pd.speedZ * stepScale;
        posArr[idx + 1] = pd.baseY + Math.sin(time * 1.5 + pd.bobPhase) * 0.18;

        if (posArr[idx] > 45) posArr[idx] = -45;
        if (posArr[idx + 2] > 45) posArr[idx + 2] = -45;
      }
      this.dustParticles.geometry.attributes.position.needsUpdate = true;
    }

    // 2. Dust Devil Rotation & Slow Terrain-Following Drift
    if (this.dustDevilGroup) {
      this.dustDevilGroup.rotation.y += 2.7 * dt;
      const ddX = 48 + Math.sin(time * 0.25) * 3.5;
      const ddZ = 36 + Math.cos(time * 0.20) * 2.5;
      this.dustDevilGroup.position.set(ddX, this.getTerrainHeight(ddX, ddZ), ddZ);
    }

    // 3. Lander Mastcam Surveying Sweep
    if (this.mastcamHead) {
      this.mastcamHead.rotation.y = Math.sin(time * 0.4) * 0.65;
      this.mastcamHead.rotation.x = Math.sin(time * 0.3) * 0.12;
    }

    // 4. Mars 0.38g Surface Combustion Flame Dynamics & Extinction Animation
    if (this.marsFlameMesh && this.marsFlameLight) {
      const targetScale = this.isFlameExtinguished ? 0.0 : 1.0;
      const currentScale = this.flameCurrentScale !== undefined ? this.flameCurrentScale : 1.0;
      this.flameCurrentScale = THREE.MathUtils.lerp(currentScale, targetScale, Math.min(1.0, dt * 8.5));

      if (this.flameCurrentScale < 0.02) {
        this.marsFlameMesh.visible = false;
        this.marsFlameLight.intensity = 0;
      } else {
        this.marsFlameMesh.visible = true;
        const flameFlutter = (0.95 + Math.sin(time * 15.0) * 0.05) * this.flameCurrentScale;
        const flameHeight = (1.0 + Math.sin(time * 7.0) * 0.06) * this.flameCurrentScale;
        this.marsFlameMesh.scale.set(flameFlutter, flameHeight, flameFlutter);
        this.marsFlameLight.intensity = 3.8 * flameFlutter;
      }
    }

    // 5. Smoke Plume Simulation (Rising from extinguished wick inside quartz chamber)
    if (this.smokeParticles && this.smokeActive && this.smokeData) {
      const pos = this.smokeParticles.geometry.attributes.position.array;
      let anyAlive = false;
      for (let s = 0; s < this.smokeData.length; s++) {
        const sm = this.smokeData[s];
        if (sm.life > 0) {
          sm.life -= dt * 0.65;
          sm.y += dt * 0.30;
          sm.x += dt * sm.vx + Math.sin(sm.y * 14.0) * 0.003;
          sm.z += dt * sm.vz;
          const idx = s * 3;
          pos[idx] = sm.x;
          pos[idx + 1] = sm.y;
          pos[idx + 2] = sm.z;
          anyAlive = true;
        }
      }
      this.smokeParticles.geometry.attributes.position.needsUpdate = true;
      if (!anyAlive) {
        this.smokeActive = false;
        this.smokeParticles.visible = false;
      }
    }
  }

  dispose() {
    this.isDisposed = true;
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

export const MARS_CAMERA_LIMITS = {
  farPlane: 1200,
  minDistance: 1.4,
  maxDistance: 75,
  minPolarAngle: 0.10,
  maxPolarAngle: Math.PI * 0.485,
  maxTargetRadius: 55,
  maxCameraRadius: 82,
  minTargetClearance: 0.15,
  maxTargetAltitude: 18,
  minCameraClearance: 0.65,
  maxCameraAltitude: 38,
};

/**
 * Keeps camera and OrbitControls target safely inside the detailed Martian exploration zone
 * and above local regolith elevation so users cannot escape the horizon boundary.
 */
export function clampMarsExplorationCamera(camera, target, getTerrainHeightFn) {
  if (!camera || !target) return false;
  const sampleHeight = typeof getTerrainHeightFn === 'function' ? getTerrainHeightFn : () => 0;

  const targetHoriz = Math.hypot(target.x, target.z);
  if (targetHoriz > MARS_CAMERA_LIMITS.maxTargetRadius) {
    const scale = MARS_CAMERA_LIMITS.maxTargetRadius / targetHoriz;
    target.x *= scale;
    target.z *= scale;
  }
  const targetFloor = sampleHeight(target.x, target.z) + MARS_CAMERA_LIMITS.minTargetClearance;
  target.y = THREE.MathUtils.clamp(target.y, targetFloor, MARS_CAMERA_LIMITS.maxTargetAltitude);

  const camHoriz = Math.hypot(camera.position.x, camera.position.z);
  if (camHoriz > MARS_CAMERA_LIMITS.maxCameraRadius) {
    const scale = MARS_CAMERA_LIMITS.maxCameraRadius / camHoriz;
    camera.position.x *= scale;
    camera.position.z *= scale;
  }
  const camFloor = sampleHeight(camera.position.x, camera.position.z) + MARS_CAMERA_LIMITS.minCameraClearance;
  const clampedY = THREE.MathUtils.clamp(camera.position.y, camFloor, MARS_CAMERA_LIMITS.maxCameraAltitude);
  const yChanged = Math.abs(clampedY - camera.position.y) > 1e-5;
  camera.position.y = clampedY;
  return yChanged;
}
