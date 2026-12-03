/**
 * MoonBaseScene.js
 * NASA Inflatable Ice Home Habitat on the Lunar Surface for PROJECT PYROS.
 * 
 * Replaces the complex base with the iconic NASA Inflatable Ice Home Habitat ("Mars House")
 * placed in the Moon's environment:
 * - Lunar Environment:
 *   - Smooth, seamless grey lunar regolith terrain with impact craters
 *   - Deep pitch-black space vacuum with stars
 *   - Directional sunlight with sharp lunar shadows
 *   - Sparse instanced lunar breccia rocks & boulders for natural realism
 * - The Inflatable Ice Home Habitat ("Mars House"):
 *   - Scalloped foundation torus collar anchored into lunar regolith
 *   - Translucent frosted quilted ice membrane shell (bulbous lower belt + upper hemisphere)
 *   - Inner multi-level habitation decks & glowing laboratory workstation racks visible through the membrane
 *   - Powerful internal living core illumination (warm living quarters light + cyan ice-scattering glow)
 *   - Pressurized airlock vestibule with pressure hatch, viewing window, dog latch handle, and status LED
 *   - Dual flexible umbilical ducts snaking across the regolith
 *   - Left support module (telemetry container with official NASA logo, dials, 4 telescoping legs, and work floodlight)
 *   - Right support module (ECLSS power generator with dual tanks, 4 outriggers, and red inspection status light)
 *   - Surface combustion research chamber on a machined stand connected via life-support umbilical
 * - 5 Interactive Simulation Modes: Normal, Power, Life Support, Thermal, Emergency
 */

import * as THREE from 'three';
import { createOfficialNASALogoTexture, createOfficialNASALogoMesh } from '../three/nasaLogoDecal.js';

function createSeededRandom(seed = 1969) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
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

    // Environment & Lighting
    this.sunLight = null;
    this.ambientLight = null;
    this.hemiBounceLight = null;
    this.earthMesh = null;
    this.earthGroup = null;

    // Habitat Entities & Lights
    this.habGroup = null;
    this.habCoreLight = null;
    this.habIceGlow = null;
    this.groundPoolLight = null;
    this.workFloodLight = null;
    this.redStatusLight = null;
    this.combustionFlame = null;
    this.combustionLight = null;

    // Lunar Surface Combustion Chamber (0.166g Partial-Gravity Candle Simulator)
    this.lunarFlameGroup = null;
    this.lunarFlameMesh = null;
    this.lunarFlameLight = null;
    this.isFlameExtinguished = false;
    this.flameCurrentScale = 1.0;
    this.smokeParticles = null;
    this.smokeData = null;
    this.smokeActive = false;
    this.chamberStatusLedMat = null;
    this.candleWickMat = null;

    // Animated Active Elements
    this.starMesh = null;
    this.brightStarMesh = null;
    this.apexBeaconMesh = null;
    this.apexBeaconLight = null;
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
    this.buildLunarTerrain();
    this.buildInstancedLunarBoulders();
    this.buildNASAInflatableIceHome();
    this.buildSurfaceCombustionExperiment();
  }

  // =========================================================================
  // 1. PROCEDURAL PBR TEXTURES (Regolith + Ice Home Textures from Mars Scene)
  // =========================================================================
  generateProceduralTextures() {
    this.textures.regolith = this.createLunarRegolithPBR();
    this.textures.regolithDetail = this.createRegolithMicroDetailTexture();
    this.textures.starSprite = this.createStarSpriteTexture();
    this.textures.iceDome = this.createIceDomeAlbedoTexture();
    this.textures.iceDomeNormal = this.createIceDomeNormalTexture();
    this.textures.moduleGauges = this.createModuleGaugesTexture();
    this.textures.nasaLogo = createOfficialNASALogoTexture();
    this.textures.corrugated = this.createCorrugatedHoseTexture();
    this.textures.earth = this.createProceduralEarthTexture();
    this.textures.combustionPlaque = this.createCombustionPlaqueTexture();
  }

  createLunarRegolithPBR() {
    const W = 1024;
    const H = 1024;
    const heightBuffer = new Float32Array(W * H);
    const rand = createSeededRandom(4207);

    // Pre-generate dense multi-scale toroidal micrometeorite pockmarks for rough, cratered lunar soil
    const microDimples = [];
    for (let i = 0; i < 72; i++) {
      const isTiny = i >= 24;
      microDimples.push({
        x: rand(),
        y: rand(),
        r: isTiny ? (0.005 + rand() * 0.011) : (0.014 + rand() * 0.024),
        depth: isTiny ? (0.045 + rand() * 0.065) : (0.075 + rand() * 0.095)
      });
    }

    for (let y = 0; y < H; y++) {
      const ny = y / H;
      for (let x = 0; x < W; x++) {
        const nx = x / W;

        // Multi-scale seamless periodic regolith roughness: hummocks + soil clods + gritty dust
        const hummocks = this.perlin.fbmPeriodic(nx, ny, 6, 3, 0.52) * 0.36;
        const clods = this.perlin.fbmPeriodic(nx + 0.37, ny + 0.61, 36, 2, 0.55) * 0.22;
        const grit = this.perlin.noise2DPeriodic((nx + 0.71) * 96, (ny + 0.17) * 96, 96, 96) * 0.11;
        heightBuffer[y * W + x] = hummocks + clods + grit;
      }
    }

    // Splat toroidal micrometeorite pockmarks over their exact bounded pixel windows (zero sqrt)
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
            heightBuffer[rowOffset + px] += d.depth * (w * w * (2.9 * tSq - 1.0));
          }
        }
      }
    }

    const aCanvas = document.createElement('canvas'); aCanvas.width = W; aCanvas.height = H;
    const actx = aCanvas.getContext('2d');
    const aImg = actx.createImageData(W, H);

    const nCanvas = document.createElement('canvas'); nCanvas.width = W; nCanvas.height = H;
    const nctx = nCanvas.getContext('2d');
    const nImg = nctx.createImageData(W, H);

    const rCanvas = document.createElement('canvas'); rCanvas.width = W; rCanvas.height = H;
    const rctx = rCanvas.getContext('2d');
    const rImg = rctx.createImageData(W, H);

    const normalScale = 3.2;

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

        // Dusty, gritty neutral lunar grey regolith coloration (world-space vertex colors add macro patches)
        const hVal = heightBuffer[y * W + x];
        const baseGrey = 126 + hVal * 52;
        const fineGrain = (rand() - 0.5) * 14.0;
        const grey = Math.min(255, Math.max(0, Math.round(baseGrey + fineGrain)));

        aImg.data[idx] = grey;
        aImg.data[idx + 1] = grey;
        aImg.data[idx + 2] = Math.min(255, grey + 3);
        aImg.data[idx + 3] = 255;

        // Ultra-matte powdery lunar dust roughness (0.93 - 0.99)
        const roughVal = Math.min(254, Math.max(236, Math.round((0.96 - hVal * 0.08) * 255)));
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
    albedoTex.wrapS = albedoTex.wrapT = THREE.RepeatWrapping;
    albedoTex.repeat.set(18, 18);
    albedoTex.anisotropy = 16;

    const normalTex = new THREE.CanvasTexture(nCanvas);
    normalTex.wrapS = normalTex.wrapT = THREE.RepeatWrapping;
    normalTex.repeat.set(18, 18);
    normalTex.anisotropy = 16;

    const roughTex = new THREE.CanvasTexture(rCanvas);
    roughTex.wrapS = roughTex.wrapT = THREE.RepeatWrapping;
    roughTex.repeat.set(18, 18);
    roughTex.anisotropy = 16;

    return { albedo: albedoTex, normal: normalTex, roughness: roughTex };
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
        const clumps = this.perlin.fbmPeriodic(nx + 0.19, ny + 0.43, 12, 3, 0.55) * 0.48;
        const fine = this.perlin.fbmPeriodic(nx + 0.53, ny + 0.11, 32, 2, 0.52) * 0.26;
        heightBuf[y * size + x] = clumps + fine;
        grainBuf[y * size + x] = (rand() - 0.5) * 0.28;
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

        data[idx] = Math.min(255, Math.max(0, Math.round(128 + hVal * 135)));
        data[idx + 1] = Math.min(255, Math.max(0, Math.round(128 - dX * 210)));
        data[idx + 2] = Math.min(255, Math.max(0, Math.round(128 - dY * 210)));
        data[idx + 3] = 255;
      }
    }

    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    return tex;
  }

  createStarSpriteTexture() {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const half = size * 0.5;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    grad.addColorStop(0.36, 'rgba(255, 255, 255, 0.94)');
    grad.addColorStop(0.65, 'rgba(255, 255, 255, 0.34)');
    grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  createIceDomeAlbedoTexture() {
    const W = 1024;
    const H = 1024;
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');

    // Base frosted translucent ice-composite membrane
    const baseGrad = ctx.createLinearGradient(0, 0, 0, H);
    baseGrad.addColorStop(0.0, '#eaf4fd');
    baseGrad.addColorStop(0.5, '#dbeefe');
    baseGrad.addColorStop(1.0, '#b8dcfb');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, W, H);

    // 16 vertical quilted pillow columns, 8 horizontal rings
    const cols = 16;
    const rows = 8;
    const colW = W / cols;
    const rowH = H / rows;

    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        const x = c * colW;
        const y = r * rowH;

        const cellGrad = ctx.createRadialGradient(
          x + colW * 0.5, y + rowH * 0.5, 2,
          x + colW * 0.5, y + rowH * 0.5, Math.hypot(colW, rowH) * 0.6
        );
        cellGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.95)');
        cellGrad.addColorStop(0.4, 'rgba(235, 246, 255, 0.85)');
        cellGrad.addColorStop(0.8, 'rgba(180, 215, 245, 0.65)');
        cellGrad.addColorStop(1.0, 'rgba(120, 165, 205, 0.45)');

        ctx.fillStyle = cellGrad;
        ctx.fillRect(x + 2, y + 2, colW - 4, rowH - 4);
      }
    }

    // Structural reinforcement seam grid lines
    ctx.strokeStyle = 'rgba(70, 100, 135, 0.75)';
    ctx.lineWidth = 4;
    for (let c = 0; c <= cols; c++) {
      ctx.beginPath();
      ctx.moveTo(c * colW, 0); ctx.lineTo(c * colW, H); ctx.stroke();
    }
    for (let r = 0; r <= rows; r++) {
      ctx.beginPath();
      ctx.moveTo(0, r * rowH); ctx.lineTo(W, r * rowH); ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  }

  createIceDomeNormalTexture() {
    const W = 512;
    const H = 512;
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    const imgData = ctx.createImageData(W, H);
    const data = imgData.data;

    const cols = 16;
    const rows = 8;
    const colW = W / cols;
    const rowH = H / rows;

    for (let y = 0; y < H; y++) {
      const cellY = (y % rowH) / rowH;
      const dY = (cellY - 0.5) * 2.0;

      for (let x = 0; x < W; x++) {
        const cellX = (x % colW) / colW;
        const dX = (cellX - 0.5) * 2.0;

        let nx = dX * 0.85;
        let ny = -dY * 0.85;
        let nz = Math.sqrt(Math.max(0.1, 1.0 - nx * nx - ny * ny));

        const inv = 1.0 / Math.hypot(nx, ny, nz);
        nx *= inv; ny *= inv; nz *= inv;

        const idx = (y * W + x) * 4;
        data[idx]     = Math.floor((nx * 0.5 + 0.5) * 255);
        data[idx + 1] = Math.floor((ny * 0.5 + 0.5) * 255);
        data[idx + 2] = Math.floor((nz * 0.5 + 0.5) * 255);
        data[idx + 3] = 255;
      }
    }

    ctx.putImageData(imgData, 0, 0);
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  }

  createModuleGaugesTexture() {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size; canvas.height = size;
    const ctx = canvas.getContext('2d');

    // Base aerospace painted sand/tan finish
    ctx.fillStyle = '#dbd6ce';
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = '#9e978e';
    ctx.lineWidth = 3;
    ctx.strokeRect(8, 8, size - 16, size - 16);

    // Dial Gauges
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

  createProceduralEarthTexture() {
    const W = 1024; const H = 512;
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#0b1938';
    ctx.fillRect(0, 0, W, H);

    for (let y = 0; y < H; y++) {
      const ny = y / H;
      for (let x = 0; x < W; x++) {
        const nx = x / W;
        const val = this.perlin.fbm(nx * 4.5, ny * 4.5, 4, 2.0, 0.5);
        if (val > 0.54) {
          const t = (val - 0.54) / 0.46;
          ctx.fillStyle = `rgb(${Math.floor(40 + t * 90)},${Math.floor(95 + t * 60)},${Math.floor(45 + t * 20)})`;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }

    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    for (let i = 0; i < 40; i++) {
      const cx = (i * 25.7) % W;
      const cy = 50 + ((i * 39.1) % (H - 100));
      ctx.beginPath();
      ctx.arc(cx, cy, 22 + (i % 5) * 15, 0, Math.PI * 2);
      ctx.fill();
    }

    return new THREE.CanvasTexture(canvas);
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
    ctx.fillText('NASA CIR-L // LUNAR ECLSS RIG', 22, 42);

    // Status line
    ctx.fillStyle = '#10b981';
    ctx.font = 'bold 17px monospace';
    ctx.fillText('STATUS: HERMETICALLY SEALED', 22, 86);

    // Atmosphere data
    ctx.fillStyle = '#f8fafc';
    ctx.font = '16px monospace';
    ctx.fillText('ENCL AIR: 21.0% O₂ // 101.3 kPa N₂/O₂', 22, 124);
    ctx.fillText('GRAVITY : 0.166g LUNAR BUOYANCY', 22, 158);

    // Ambient warning
    ctx.fillStyle = '#f43f5e';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('WARNING: AMBIENT 0.0% O₂ VACUUM KILL', 22, 202);

    const tex = new THREE.CanvasTexture(canvas);
    return tex;
  }

  // =========================================================================
  // 2. SPACE VACUUM & STARS
  // =========================================================================
  buildSpaceVacuumAndStars() {
    this.scene.background = new THREE.Color(0x000003);

    // Stark directional sunlight (grazing Lunar South Pole illumination)
    this.sunLight = new THREE.DirectionalLight(0xfffaf0, 3.4);
    this.sunLight.position.set(-82, 36, 65);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 1.0;
    this.sunLight.shadow.camera.far = 260;
    this.sunLight.shadow.camera.left = -55;
    this.sunLight.shadow.camera.right = 55;
    this.sunLight.shadow.camera.top = 55;
    this.sunLight.shadow.camera.bottom = -55;
    this.sunLight.shadow.bias = -0.0003;
    this.sunLight.shadow.normalBias = 0.025;
    this.rootGroup.add(this.sunLight);

    // Subtle neutral lunar regolith bounce illumination (replaces blue atmospheric ambient wash)
    this.hemiBounceLight = new THREE.HemisphereLight(0x06070b, 0x3e4046, 0.28);
    this.rootGroup.add(this.hemiBounceLight);

    this.ambientLight = new THREE.AmbientLight(0x131418, 0.14);
    this.rootGroup.add(this.ambientLight);

    // Balanced celestial starfield distributed cleanly across the 360° lunar sky
    const goldenAngle = 2.399963229728653;
    const createStarLayer = (count, size, opacity, minBrightness, maxBrightness, rMin, rMax, seed) => {
      const rand = createSeededRandom(seed);
      const starGeo = new THREE.BufferGeometry();
      const starPos = new Float32Array(count * 3);
      const starColors = new Float32Array(count * 3);

      for (let i = 0; i < count; i++) {
        // Jittered Fibonacci hemisphere down to -2° below horizon so stars meet the lunar horizon cleanly
        const t = (i + 0.5) / count;
        const sinElev = THREE.MathUtils.clamp(-0.035 + t * 1.03 + (rand() - 0.5) * 0.04, -0.035, 0.997);
        const cosElev = Math.sqrt(Math.max(0.0, 1.0 - sinElev * sinElev));
        const theta = i * goldenAngle + (rand() - 0.5) * 0.16;
        const r = rMin + rand() * (rMax - rMin);

        starPos[i * 3] = r * cosElev * Math.cos(theta);
        starPos[i * 3 + 1] = r * sinElev;
        starPos[i * 3 + 2] = r * cosElev * Math.sin(theta);

        // Realistic stellar magnitude and subtle spectral color temperature
        const brightness = minBrightness + Math.pow(rand(), 1.3) * (maxBrightness - minBrightness);
        const tint = rand();
        if (tint < 0.22) {
          // Cool blue-white (O/B/A)
          starColors[i * 3] = brightness * 0.86;
          starColors[i * 3 + 1] = brightness * 0.94;
          starColors[i * 3 + 2] = brightness * 1.05;
        } else if (tint < 0.40) {
          // Warm cream-gold (G/K)
          starColors[i * 3] = brightness * 1.04;
          starColors[i * 3 + 1] = brightness * 0.95;
          starColors[i * 3 + 2] = brightness * 0.82;
        } else {
          // Crisp white
          starColors[i * 3] = brightness;
          starColors[i * 3 + 1] = brightness;
          starColors[i * 3 + 2] = brightness;
        }
      }

      starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
      starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));

      const mat = new THREE.PointsMaterial({
        size,
        sizeAttenuation: false,
        toneMapped: false,
        map: this.textures.starSprite,
        vertexColors: true,
        transparent: true,
        opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });

      const pts = new THREE.Points(starGeo, mat);
      this.rootGroup.add(pts);
      return pts;
    };

    this.starMesh = createStarLayer(840, 2.3, 0.94, 0.62, 0.94, 490, 550, 1969);
    this.brightStarMesh = createStarLayer(140, 3.4, 0.98, 0.86, 1.0, 495, 555, 2024);
  }

  // =========================================================================
  // 3. SMOOTH LUNAR TERRAIN & HORIZON PLAINS
  // =========================================================================
  getLunarCraters() {
    return [
      { x: 46, z: -38, r: 28, d: 4.2 },
      { x: -56, z: -50, r: 34, d: 4.8 },
      { x: -34, z: 18, r: 13, d: 1.45 },
      { x: 34, z: 22, r: 12, d: 1.25 },
      { x: 10, z: -64, r: 22, d: 2.9 },
      { x: -19, z: -24, r: 8.5, d: 0.95 },
      { x: 22, z: -15, r: 7.0, d: 0.80 },
      { x: -24, z: 34, r: 9.0, d: 1.05 }
    ];
  }

  getTerrainHeight(x, z) {
    // 1. Broad rolling lunar plains + rougher small-scale hummocks and broken regolith
    const macro = this.perlin.fbm(x * 0.012, z * 0.012, 3, 2.0, 0.45) * 3.8;
    const meso = this.perlin.fbm(x * 0.036 + 11.3, z * 0.036 - 7.1, 2, 2.0, 0.45) * 0.85;
    const roughHummock = this.perlin.fbm(x * 0.12 - 5.4, z * 0.12 + 8.7, 2, 2.1, 0.50) * 0.34;
    let h = macro + meso + roughHummock;

    // 2. Smooth C1-continuous impact craters (soft bowl + gentle ejecta rim, zero sharp ring seams)
    const craters = this.getLunarCraters();
    for (let i = 0; i < craters.length; i++) {
      const c = craters[i];
      const dist = Math.hypot(x - c.x, z - c.z);
      if (dist < c.r) {
        const t = dist / c.r;
        const w = 1.0 - t * t;
        h += c.d * (w * w * (2.6 * t * t - 1.0));
      }
    }

    // 3. Gentle planetary curvature beyond 165m so the horizon rolls away naturally without a mesh rim
    const radialDist = Math.hypot(x, z);
    if (radialDist > 165.0) {
      const d = radialDist - 165.0;
      h -= 0.00038 * d * d;
    }

    // 4. Smooth C2 quintic pad blend under the Ice Home, support modules, and LUCI rig
    if (radialDist <= 11.6) {
      return 0.0;
    }
    if (radialDist < 24.5) {
      const t = (radialDist - 11.6) / (24.5 - 11.6);
      const blend = t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
      return h * blend;
    }

    return h;
  }

  buildLunarTerrain() {
    const radius = 380;
    const segs = 220;
    const geo = new THREE.PlaneGeometry(2, 2, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    const colors = new Float32Array(pos.count * 3);
    const craters = this.getLunarCraters();

    for (let i = 0; i < pos.count; i++) {
      const gx = pos.getX(i);
      const gz = pos.getZ(i);

      // Smooth squircle-to-disc mapping: crisp detail near base, seamless 360° circular horizon
      const dx = gx * Math.sqrt(Math.max(0.0, 1.0 - 0.5 * gz * gz));
      const dz = gz * Math.sqrt(Math.max(0.0, 1.0 - 0.5 * gx * gx));
      const rUnit = Math.hypot(dx, dz);
      const radialScale = radius * (0.28 + 0.72 * rUnit);

      const vx = dx * radialScale;
      const vz = dz * radialScale;
      const h = this.getTerrainHeight(vx, vz);

      pos.setXYZ(i, vx, h, vz);
      uv.setXY(i, vx / 320.0 + 0.5, -vz / 320.0 + 0.5);

      // Non-repeating world-space mineral albedo variation (breaks up all surface tiling)
      const mareNoise = this.perlin.fbm(vx * 0.015 + 31.7, vz * 0.015 - 19.4, 3, 2.0, 0.5);
      let shade = 0.94 + mareNoise * 0.14;

      // Subtle brighter anorthosite ejecta around crater rims
      for (let c = 0; c < craters.length; c++) {
        const cr = craters[c];
        const dist = Math.hypot(vx - cr.x, vz - cr.z);
        if (dist < cr.r * 1.15) {
          const t = dist / (cr.r * 1.15);
          const ejecta = Math.sin(t * Math.PI) * 0.055;
          shade += ejecta;
        }
      }

      // Subtle compacted dust darkening directly around the Ice Home foundation
      const baseDist = Math.hypot(vx, vz);
      if (baseDist < 12.0) {
        const padT = baseDist / 12.0;
        shade -= (1.0 - padT * padT) * 0.045;
      }

      const cVal = Math.min(1.08, Math.max(0.76, shade));
      colors[i * 3] = cVal;
      colors[i * 3 + 1] = cVal;
      colors[i * 3 + 2] = Math.min(1.10, cVal + 0.012);
    }

    uv.needsUpdate = true;
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    geo.computeBoundingBox();
    geo.computeBoundingSphere();

    const mat = new THREE.MeshStandardMaterial({
      map: this.textures.regolith.albedo,
      normalMap: this.textures.regolith.normal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: this.textures.regolith.roughness,
      roughness: 0.98,
      metalness: 0.0,
      vertexColors: true
    });

    const detailMap = this.textures.regolithDetail;
    mat.customProgramCacheKey = () => 'lunar-regolith-detail-256-v1';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uRegolithDetailMap = { value: detailMap };

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <map_pars_fragment>',
          `#include <map_pars_fragment>
          uniform sampler2D uRegolithDetailMap;`
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          float uRegDetailFade = 0.0;
          vec3 uRegDetailSample = vec3(0.5);
          #ifdef USE_MAP
          uRegDetailFade = 1.0 - smoothstep(18.0, 56.0, length(vViewPosition));
          if (uRegDetailFade > 0.005) {
            vec2 rotDetailUv = vec2(
              vMapUv.x * 3.1 - vMapUv.y * 1.9,
              vMapUv.x * 1.9 + vMapUv.y * 3.1
            );
            uRegDetailSample = texture2D(uRegolithDetailMap, rotDetailUv).rgb;
            diffuseColor.rgb *= (1.0 + (uRegDetailSample.r - 0.5) * 0.38 * uRegDetailFade);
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
        );
    };

    const terrain = new THREE.Mesh(geo, mat);
    terrain.receiveShadow = true;
    this.rootGroup.add(terrain);
  }

  // =========================================================================
  // 4. EARTH REMOVED (Per user request: clean deep-space background)
  // =========================================================================
  buildEarthInSky() {
    // Earth removed from background per user request
  }

  // =========================================================================
  // 5. SPARSE REALISTIC LUNAR ROCKS & BOULDERS (Restrained for realism)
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

  createSmoothLunarRockGeometry(variant = 0) {
    const base = new THREE.IcosahedronGeometry(1.0, 3);
    const geo = this.weldGeometryVertices(base);
    base.dispose();

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);

    const configs = [
      { seed: 3.1, ax: 1.18, ay: 0.66, az: 0.94 }, // Rounded sub-angular lunar boulder
      { seed: 7.4, ax: 1.28, ay: 0.52, az: 1.02 }, // Low weathered basalt slab
      { seed: 12.9, ax: 0.96, ay: 0.74, az: 1.12 } // Compact anorthosite cobble
    ];
    const cfg = configs[variant % configs.length];

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const len = Math.hypot(vx, vy, vz) || 1.0;
      const nx = vx / len;
      const ny = vy / len;
      const nz = vz / len;

      // Seamless 3D directional sculpting with subtle mineral surface roughness (no UV seam)
      const n1 = this.perlin.noise2D(nx * 1.7 + cfg.seed, nz * 1.7 - cfg.seed * 0.6);
      const n2 = this.perlin.noise2D(ny * 2.2 - cfg.seed * 0.4, (nx + nz) * 1.5);
      const mineralRough = this.perlin.noise2D(nx * 5.6 + cfg.seed, ny * 5.6 - nz * 4.2);
      const lobe = Math.sin(nx * 2.9 + ny * 2.1 + cfg.seed) * Math.cos(nz * 2.6 - ny * 1.7);
      const disp = 1.0 + n1 * 0.22 + n2 * 0.14 + lobe * 0.09 + mineralRough * 0.055;

      let rx = nx * disp * cfg.ax;
      let ry = ny * disp * cfg.ay;
      let rz = nz * disp * cfg.az;

      // Gently flatten underside so rocks sit bedded in lunar regolith
      if (ry < -0.18) {
        ry = -0.18 + (ry + 0.18) * 0.40;
      }

      pos.setXYZ(i, rx, ry, rz);

      // Subtle regolith-dust shading on top surfaces and darker basalt base
      const dustShade = 0.85 + Math.max(0.0, ny) * 0.14 + n2 * 0.06;
      const c = Math.min(1.0, Math.max(0.68, dustShade));
      colors[i * 3] = c;
      colors[i * 3 + 1] = c;
      colors[i * 3 + 2] = Math.min(1.0, c + 0.014);
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return geo;
  }

  isClearForRock(x, z) {
    // Keep Ice Home, modules, hoses, and combustion stand completely clear
    if (Math.hypot(x, z) < 13.8) return false;
    // Keep camera viewpoints and hero sightline unobstructed
    if (Math.hypot(x + 2.8, z - 8.2) < 5.2) return false;   // LUCI combustion camera
    if (Math.hypot(x + 6.2, z - 29.0) < 5.5) return false;  // Panorama camera
    if (Math.hypot(x - 3.6, z - 14.0) < 4.5) return false;  // Habitat camera
    if (Math.hypot(x - 14.5, z - 11.8) < 4.5) return false; // Power camera

    // Clear sightline corridor from Panorama camera (-6.2, 29.0) to Habitat (0, 0)
    const dx = 6.2;
    const dz = -29.0;
    const t = Math.max(0, Math.min(1, ((x + 6.2) * dx + (z - 29.0) * dz) / (dx * dx + dz * dz)));
    const closestX = -6.2 + t * dx;
    const closestZ = 29.0 + t * dz;
    if (Math.hypot(x - closestX, z - closestZ) < 4.5) return false;

    return true;
  }

  buildInstancedLunarBoulders() {
    const rand = createSeededRandom(1972);
    const geometries = [
      this.createSmoothLunarRockGeometry(0),
      this.createSmoothLunarRockGeometry(1),
      this.createSmoothLunarRockGeometry(2)
    ];

    const rockMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.97,
      metalness: 0.01,
      vertexColors: true
    });

    const buckets = [[], [], []];

    const addRock = (x, z, scale, variantIdx, tiltLimit = 0.24) => {
      if (!this.isClearForRock(x, z)) return;
      const sx = scale * (0.85 + rand() * 0.35);
      const sy = scale * (0.72 + rand() * 0.35);
      const sz = scale * (0.85 + rand() * 0.35);
      const y = this.getTerrainHeight(x, z) - sy * 0.28;
      const tone = 0.50 + rand() * 0.20; // Realistic lunar grey basalt/anorthosite

      buckets[variantIdx % 3].push({
        pos: new THREE.Vector3(x, y, z),
        rot: new THREE.Euler(
          (rand() - 0.5) * tiltLimit,
          rand() * Math.PI * 2,
          (rand() - 0.5) * tiltLimit
        ),
        scale: new THREE.Vector3(sx, sy, sz),
        color: new THREE.Color(tone, tone, Math.min(1.0, tone + 0.015))
      });
    };

    // 1. Subtle curated peripheral boulders framing the Panorama & craters (not dense)
    const anchorBoulders = [
      { x: -16.2, z: 12.2, s: 0.52, v: 0 },
      { x: 16.8, z: 13.6, s: 0.48, v: 1 },
      { x: -19.5, z: 20.4, s: 0.42, v: 2 },
      { x: 21.0, z: -11.5, s: 0.64, v: 0 },
      { x: -23.5, z: -14.0, s: 0.58, v: 1 },
      { x: 28.5, z: -20.0, s: 0.72, v: 0 },
      { x: -30.0, z: -26.5, s: 0.78, v: 2 },
      { x: 14.5, z: -24.0, s: 0.46, v: 1 }
    ];

    for (let i = 0; i < anchorBoulders.length; i++) {
      const b = anchorBoulders[i];
      addRock(b.x, b.z, b.s, b.v, 0.20);
      // 1-2 smaller satellite stones settled near each anchor boulder
      const satellites = 1 + (i % 2);
      for (let k = 0; k < satellites; k++) {
        const ang = rand() * Math.PI * 2;
        const dist = b.s * 1.9 + rand() * 1.8;
        addRock(
          b.x + Math.cos(ang) * dist,
          b.z + Math.sin(ang) * dist,
          0.11 + rand() * 0.14,
          (b.v + k + 1) % 3,
          0.32
        );
      }
    }

    // 2. Sparse natural boulders along crater rims and outer rolling slopes (16m - 82m)
    let placedMid = 0;
    let guard = 0;
    while (placedMid < 16 && guard < 120) {
      guard++;
      const angle = rand() * Math.PI * 2;
      const dist = 19.0 + rand() * 58.0;
      const rx = Math.cos(angle) * dist;
      const rz = Math.sin(angle) * dist;
      if (!this.isClearForRock(rx, rz)) continue;
      addRock(rx, rz, 0.36 + rand() * 0.52, placedMid % 3, 0.28);
      placedMid++;
    }

    // 3. Sparse medium field stones & small regolith pebbles for close-up scale (not cluttered)
    let placedStones = 0;
    guard = 0;
    while (placedStones < 48 && guard < 240) {
      guard++;
      const angle = rand() * Math.PI * 2;
      const dist = 14.2 + rand() * 34.0;
      const rx = Math.cos(angle) * dist;
      const rz = Math.sin(angle) * dist;
      if (!this.isClearForRock(rx, rz)) continue;
      const isPebble = placedStones >= 22;
      const scale = isPebble ? (0.055 + rand() * 0.065) : (0.14 + rand() * 0.16);
      addRock(rx, rz, scale, placedStones % 3, 0.38);
      placedStones++;
    }

    const dummy = new THREE.Object3D();
    for (let v = 0; v < 3; v++) {
      const items = buckets[v];
      if (items.length === 0) {
        geometries[v].dispose();
        continue;
      }
      const instMesh = new THREE.InstancedMesh(geometries[v], rockMat, items.length);
      instMesh.castShadow = true;
      instMesh.receiveShadow = true;
      instMesh.frustumCulled = false;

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
      this.rootGroup.add(instMesh);
    }
  }

  // =========================================================================
  // 6. NASA MARS INFLATABLE ICE HOME HABITAT ("MARS HOUSE") ON THE MOON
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

  buildNASAInflatableIceHome() {
    this.habGroup = new THREE.Group();
    this.habGroup.position.set(0, 0, 0);

    const darkFrameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.85 });
    const legMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.45,
      metalness: 0.72,
      vertexColors: true
    });

    // --- A. CENTRAL INFLATABLE ICE HOME DOME ---
    const domeGroup = new THREE.Group();
    domeGroup.position.set(0, 0, 0);

    // 1. Pillow Foundation Torus Collar (Anchored into regolith with subtle dust weathering)
    const baseCollarMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughnessMap: this.textures.regolith.roughness,
      roughness: 0.86,
      metalness: 0.18,
      vertexColors: true
    });
    const collarGeo = new THREE.TorusGeometry(5.3, 0.42, 16, 48);
    collarGeo.rotateX(Math.PI / 2);
    this.applyGroundDustWeathering(collarGeo, 0.35, 0.42, 0x8892a0, 0x676b73, 0.68);
    const collarMesh = new THREE.Mesh(collarGeo, baseCollarMat);
    collarMesh.position.y = 0.35;
    domeGroup.add(collarMesh);

    // 2. Translucent Frosted Quilted Ice Membrane Shell
    const iceDomeMat = new THREE.MeshPhysicalMaterial({
      map: this.textures.iceDome,
      normalMap: this.textures.iceDomeNormal,
      normalScale: new THREE.Vector2(1.2, 1.2),
      color: 0xf0f7fe,
      emissive: 0x7dd3fc,
      emissiveIntensity: 0.18,
      transparent: true,
      opacity: 0.84,
      transmission: 0.65,
      roughness: 0.28,
      metalness: 0.04,
      ior: 1.31,
      thickness: 1.5,
      depthWrite: false,
      side: THREE.DoubleSide
    });

    // Inflatable double-curved bulbous dome: lower belt + upper hemisphere
    const lowerBulb = new THREE.Mesh(
      new THREE.CylinderGeometry(5.3, 5.65, 2.6, 36, 6, true),
      iceDomeMat
    );
    lowerBulb.position.y = 1.75;
    domeGroup.add(lowerBulb);

    const upperDome = new THREE.Mesh(
      new THREE.SphereGeometry(5.3, 36, 24, 0, Math.PI * 2, 0, Math.PI * 0.5),
      iceDomeMat
    );
    upperDome.position.y = 3.05;
    domeGroup.add(upperDome);

    // Apex Communication Mast & Warning Strobe Beacon
    const mastGeo = new THREE.CylinderGeometry(0.06, 0.09, 1.8, 8);
    const mastMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.85, roughness: 0.3 });
    const mast = new THREE.Mesh(mastGeo, mastMat);
    mast.position.set(0, 8.8, 0);
    domeGroup.add(mast);

    this.beaconMat = new THREE.MeshStandardMaterial({
      color: 0xff3b30,
      emissive: new THREE.Color(0xff2200),
      emissiveIntensity: 3.0,
      roughness: 0.1
    });
    this.apexBeaconMesh = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 16), this.beaconMat);
    this.apexBeaconMesh.position.set(0, 9.75, 0);
    domeGroup.add(this.apexBeaconMesh);

    this.beaconLight = new THREE.PointLight(0xff3b30, 3.2, 22.0, 1.2);
    this.beaconLight.position.set(0, 9.75, 0);
    domeGroup.add(this.beaconLight);

    // 3. Inner Habitation Decks & Workstation Silhouettes
    const deckMat = new THREE.MeshStandardMaterial({ color: 0x242e3d, roughness: 0.75, metalness: 0.3 });

    // Main Crew Deck Floor
    const groundDeck = new THREE.Mesh(new THREE.CylinderGeometry(5.1, 5.1, 0.15, 32), deckMat);
    groundDeck.position.y = 0.45;
    domeGroup.add(groundDeck);

    // Science Mezzanine Deck Floor
    const mezDeck = new THREE.Mesh(new THREE.CylinderGeometry(4.1, 4.1, 0.12, 32), deckMat);
    mezDeck.position.y = 2.95;
    domeGroup.add(mezDeck);

    // Central Core Tower / Avionics Column
    const corePillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.75, 0.85, 5.8, 16),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.65 })
    );
    corePillar.position.y = 3.2;
    domeGroup.add(corePillar);

    // Laboratory Equipment Racks & Glowing Workstation Screens
    const rackMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.8 });
    const screenCyan = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const screenAmber = new THREE.MeshBasicMaterial({ color: 0xfef08a });

    for (let r = 0; r < 7; r++) {
      const rAngle = (r / 7) * Math.PI * 2;
      const rx = Math.cos(rAngle) * 3.5;
      const rz = Math.sin(rAngle) * 3.5;

      const rack = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.1, 0.55), rackMat);
      rack.position.set(rx, 1.55, rz);
      rack.rotation.y = -rAngle + Math.PI / 2;
      domeGroup.add(rack);

      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.32), r % 2 === 0 ? screenCyan : screenAmber);
      scr.position.set(rx * 0.93, 1.9, rz * 0.93);
      scr.rotation.y = -rAngle - Math.PI / 2;
      domeGroup.add(scr);
    }

    // 4. POWERFUL INTERNAL HABITAT ILLUMINATION
    // Primary warm incandescent living core light
    this.habCoreLight = new THREE.PointLight(0xfffae8, 5.5, 36, 1.1);
    this.habCoreLight.position.set(0, 3.6, 0);
    domeGroup.add(this.habCoreLight);

    // Secondary cool cyan ice-scattering glow
    this.habIceGlow = new THREE.PointLight(0x7dd3fc, 3.2, 24, 1.4);
    this.habIceGlow.position.set(0, 5.2, 0);
    domeGroup.add(this.habIceGlow);

    // Downward diffuse light casting glowing pool on the regolith
    this.groundPoolLight = new THREE.SpotLight(0xfff7ed, 4.2, 18, Math.PI / 2.2, 0.7, 1.2);
    this.groundPoolLight.position.set(0, 6.8, 0);
    this.groundPoolLight.target.position.set(0, 0, 0);
    domeGroup.add(this.groundPoolLight);
    domeGroup.add(this.groundPoolLight.target);

    // --- B. PRESSURIZED AIRLOCK VESTIBULE & PRESSURE HATCH (Front-Right) ---
    const airlockGroup = new THREE.Group();
    const alAngle = 0.78;
    const alDist = 5.1;
    airlockGroup.position.set(Math.sin(alAngle) * alDist, 0, Math.cos(alAngle) * alDist);
    airlockGroup.rotation.y = alAngle;

    const alHousingMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughnessMap: this.textures.regolith.roughness,
      roughness: 0.58,
      metalness: 0.58,
      vertexColors: true
    });
    const alHousingGeo = new THREE.BoxGeometry(1.8, 2.2, 1.5, 1, 6, 1);
    this.applyGroundDustWeathering(alHousingGeo, 1.2, 0.45, 0x828c9a, 0x6b6f77, 0.60);
    const alHousing = new THREE.Mesh(alHousingGeo, alHousingMat);
    alHousing.position.set(0, 1.2, 0.55);
    airlockGroup.add(alHousing);

    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.88, 0.12), darkFrameMat);
    doorFrame.position.set(0, 1.15, 1.34);
    airlockGroup.add(doorFrame);

    const hatchDoor = new THREE.Mesh(
      new THREE.BoxGeometry(1.02, 1.70, 0.08),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.40, metalness: 0.55 })
    );
    hatchDoor.position.set(0, 1.15, 1.40);
    airlockGroup.add(hatchDoor);

    // Oval Window on Hatch
    const alWindow = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 0.12, 20),
      new THREE.MeshPhysicalMaterial({ color: 0x0284c7, transmission: 0.85, roughness: 0.1, transparent: true, opacity: 0.8 })
    );
    alWindow.rotation.x = Math.PI / 2;
    alWindow.position.set(0, 1.38, 1.42);
    airlockGroup.add(alWindow);

    // Dog Latch Handle
    const latchHandle = new THREE.Mesh(
      new THREE.TorusGeometry(0.10, 0.02, 12, 24, Math.PI * 1.5),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.25, metalness: 0.9 })
    );
    latchHandle.position.set(0.32, 1.10, 1.46);
    airlockGroup.add(latchHandle);

    // Green Status LED
    const statusLed = new THREE.Mesh(
      new THREE.SphereGeometry(0.035, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0x22c55e })
    );
    statusLed.position.set(-0.32, 1.78, 1.46);
    airlockGroup.add(statusLed);

    domeGroup.add(airlockGroup);
    this.habGroup.add(domeGroup);

    // --- C. DUAL FLEXIBLE UMBILICAL DUCTS ---
    const hoseMat = new THREE.MeshStandardMaterial({
      map: this.textures.corrugated,
      color: 0xe5e0d5,
      roughness: 0.62,
      metalness: 0.15
    });

    const curve1 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(3.8, 0.25, 4.2),
      new THREE.Vector3(4.7, 0.14, 4.6),
      new THREE.Vector3(5.8, 0.13, 4.2),
      new THREE.Vector3(6.7, 0.28, 3.4),
      new THREE.Vector3(7.3, 0.65, 2.5)
    ]);
    const hose1 = new THREE.Mesh(new THREE.TubeGeometry(curve1, 40, 0.11, 12, false), hoseMat);
    hose1.castShadow = true;
    this.habGroup.add(hose1);

    const curve2 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(4.0, 0.18, 3.9),
      new THREE.Vector3(5.0, 0.12, 4.2),
      new THREE.Vector3(6.1, 0.12, 3.7),
      new THREE.Vector3(6.9, 0.25, 3.0),
      new THREE.Vector3(7.4, 0.48, 2.2)
    ]);
    const hose2 = new THREE.Mesh(new THREE.TubeGeometry(curve2, 40, 0.08, 12, false), hoseMat);
    hose2.castShadow = true;
    this.habGroup.add(hose2);

    // --- D. LEFT SUPPORT MODULE (Telemetry & NASA Logo) ---
    const leftModGroup = new THREE.Group();
    leftModGroup.position.set(-8.6, 0, 0.6);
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

    // 4 Telescoping Legs with Footpads (subtle lunar dust weathering at ground contact)
    [-1.3, 1.3].forEach(lx => {
      [-1.0, 1.0].forEach(lz => {
        const legGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.8, 12, 4);
        this.applyGroundDustWeathering(legGeo, 0.4, 0.34, 0x334155, 0x6e727a, 0.65);
        const leg = new THREE.Mesh(legGeo, legMat);
        leg.position.set(lx, 0.4, lz);
        leftModGroup.add(leg);

        const footGeo = new THREE.CylinderGeometry(0.24, 0.28, 0.08, 16);
        this.applyGroundDustWeathering(footGeo, 0.04, 0.14, 0x334155, 0x6e727a, 0.78);
        const foot = new THREE.Mesh(footGeo, legMat);
        foot.position.set(lx, 0.04, lz);
        leftModGroup.add(foot);
      });
    });

    // Work Floodlight on Outrigger Arm
    const lampArmGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.8, 8);
    this.applyGroundDustWeathering(lampArmGeo, 1.55, 0.0, 0x334155, 0x334155, 0.0);
    const lampArm = new THREE.Mesh(lampArmGeo, legMat);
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

    this.workFloodLight = new THREE.SpotLight(0xfffaed, 3.8, 14, Math.PI / 3.5, 0.5, 1.2);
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
    leftModGroup.add(dishPedestal);

    this.telemetryDishGimbal = new THREE.Group();
    this.telemetryDishGimbal.position.set(0, 3.15, 0);

    const dishMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.85, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.42),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2, side: THREE.DoubleSide })
    );
    dishMesh.rotation.x = Math.PI * 0.45;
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
    rightModGroup.position.set(8.5, 0, 2.0);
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
        rightModGroup.add(jackBeam);

        const jackFootGeo = new THREE.CylinderGeometry(0.26, 0.30, 0.1, 16);
        this.applyGroundDustWeathering(jackFootGeo, 0.05, 0.15, 0x334155, 0x6e727a, 0.78);
        const jackFoot = new THREE.Mesh(jackFootGeo, legMat);
        jackFoot.position.set(ox, 0.05, oz);
        rightModGroup.add(jackFoot);
      });
    });

    // Dual Circular Exhaust Ports
    [-0.3, 0.3].forEach(px => {
      const port = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.18, 0.08, 16),
        new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.3, metalness: 0.9 })
      );
      port.rotation.x = Math.PI / 2;
      port.position.set(px, 0.75, 1.18);
      rightModGroup.add(port);
    });

    // Red Inspection Light casting crimson pool on the lunar regolith
    const redLightPanel = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.26, 0.06),
      new THREE.MeshBasicMaterial({ color: 0xff3b30 })
    );
    redLightPanel.position.set(0.85, 1.05, 1.18);
    rightModGroup.add(redLightPanel);

    this.redStatusLight = new THREE.PointLight(0xff1818, 3.6, 7.5, 1.4);
    this.redStatusLight.position.set(0.85, 0.85, 1.40);
    rightModGroup.add(this.redStatusLight);

    // Diagnostic Telemetry LED Indicators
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
    expGroup.position.set(-2.8, 0.0, 6.8);

    // 1. Heavy-duty Machined Base Stand (Dark Titanium Pedestal with base dust weathering)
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

    // 4. Pressurized Life-Support Umbilical Duct linking to Ice Home
    const umbilicalMat = new THREE.MeshStandardMaterial({
      map: this.textures.corrugated,
      color: 0x0284c7,
      roughness: 0.45,
      metalness: 0.3
    });
    const ductCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.25, -0.65),
      new THREE.Vector3(0.8, 0.15, -1.8),
      new THREE.Vector3(1.6, 0.14, -3.2),
      new THREE.Vector3(2.2, 0.22, -4.8)
    ]);
    const ductMesh = new THREE.Mesh(new THREE.TubeGeometry(ductCurve, 36, 0.07, 12, false), umbilicalMat);
    ductMesh.castShadow = true;
    expGroup.add(ductMesh);

    // 5. Cylindrical Quartz Combustion Test Chamber
    // High clarity optical quartz glass with depthWrite: false to avoid occluding flame!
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

    // 9. 0.166g Lunar Combustion Flame (Dual-layer bulbous dome envelope with blue chemiluminescent base)
    this.lunarFlameGroup = new THREE.Group();
    this.lunarFlameGroup.position.set(0, 1.27, 0);

    // Outer warm amber-orange diffusion envelope (0.166g wide hemispherical dome)
    // Convection is 83.4% lower than 1g Earth, expanding the flame into a wide hemispherical envelope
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

    // Inner bright reaction core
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

    // Distinctive 0.166g Blue Chemiluminescent Base Ring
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

    // Soft outer atmospheric glow sphere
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
    this.combustionFlame = this.lunarFlameGroup; // Backwards compatible reference

    // Dynamic point light for flame illumination
    this.lunarFlameLight = new THREE.PointLight(0xfb923c, 3.4, 7.5, 1.2);
    this.lunarFlameLight.position.set(0, 1.38, 0);
    expGroup.add(this.lunarFlameLight);
    this.combustionLight = this.lunarFlameLight; // Backwards compatible reference

    // 10. Smoke Particle System for Hard Vacuum Extinction Outgassing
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
      this.chamberStatusLedMat.color.setHex(0xef4444); // Red indicator (vented to lunar vacuum)
    }
    if (this.candleWickMat) {
      this.candleWickMat.color.setHex(0xb91c1c); // Red ember on wick
    }
    if (this.smokeParticles && this.smokeData) {
      this.smokeActive = true;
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
      this.chamberStatusLedMat.color.setHex(0x10b981); // Green indicator (sealed habitat air)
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
  // 8. SIMULATION MODES
  // =========================================================================
  setSimulationMode(mode) {
    this.simulationMode = mode;

    switch (mode) {
      case 'normal':
        this.emergencyActive = false;
        if (this.habCoreLight) this.habCoreLight.intensity = 5.5;
        if (this.habIceGlow) { this.habIceGlow.color.setHex(0x7dd3fc); this.habIceGlow.intensity = 3.2; }
        if (this.sunLight) this.sunLight.intensity = 3.4;
        break;

      case 'power':
        this.emergencyActive = false;
        if (this.habCoreLight) this.habCoreLight.intensity = 6.8;
        if (this.habIceGlow) { this.habIceGlow.color.setHex(0x38bdf8); this.habIceGlow.intensity = 4.2; }
        break;

      case 'lifesupport':
        this.emergencyActive = false;
        if (this.habIceGlow) { this.habIceGlow.color.setHex(0x10b981); this.habIceGlow.intensity = 3.5; }
        break;

      case 'thermal':
        this.emergencyActive = false;
        if (this.habIceGlow) { this.habIceGlow.color.setHex(0xf59e0b); this.habIceGlow.intensity = 3.0; }
        break;

      case 'emergency':
        this.emergencyActive = true;
        this.emergencyTime = 0;
        if (this.habCoreLight) this.habCoreLight.intensity = 2.0;
        if (this.habIceGlow) { this.habIceGlow.color.setHex(0xef4444); this.habIceGlow.intensity = 4.0; }
        break;
    }
  }

  // =========================================================================
  // 9. ANIMATION LOOP
  // =========================================================================
  update(delta, elapsed) {
    // 1. Celestial Starfield (static pinpoint stars in lunar vacuum — no atmospheric twinkle)

    // 2. Apex Warning Strobe Flash (Realistic aerospace cadence: double flash every 1.4s)
    if (this.beaconLight && this.beaconMat) {
      const cycle = elapsed % 1.4;
      const isPulse = (cycle < 0.1) || (cycle > 0.2 && cycle < 0.3);
      const intensity = isPulse ? 3.8 : 0.05;
      this.beaconLight.intensity = intensity;
      this.beaconMat.emissiveIntensity = intensity * 1.5;
    }

    // 3. Telemetry Tracking Dish Gimbal Sweep on Left Support Module
    if (this.telemetryDishGimbal) {
      this.telemetryDishGimbal.rotation.y = Math.sin(elapsed * 0.35) * 0.5;
      this.telemetryDishGimbal.rotation.x = -0.22 + Math.sin(elapsed * 0.2) * 0.08;
    }

    // 4. ECLSS Diagnostic Status Blinkers on Right Support Module
    if (this.eclssLedGreen && this.eclssLedAmber) {
      this.eclssLedGreen.material.emissiveIntensity = Math.sin(elapsed * 3.8) > 0.2 ? 2.8 : 0.2;
      this.eclssLedAmber.material.emissiveIntensity = Math.cos(elapsed * 2.4) > 0.0 ? 2.8 : 0.2;
    }

    // 5. Living Core Internal Lighting Breathe & Ice Membrane Glow
    if (this.habCoreLight) {
      this.habCoreLight.intensity = 5.2 + Math.sin(elapsed * 1.4) * 0.8;
    }
    if (this.habIceGlow) {
      this.habIceGlow.intensity = 3.2 + Math.cos(elapsed * 1.1) * 0.5;
    }

    // 6. Right ECLSS Red Inspection Light Shimmer
    if (this.redStatusLight) {
      this.redStatusLight.intensity = 3.6 + Math.sin(elapsed * 1.8) * 0.7;
    }

    // 7. Lunar 0.166g Combustion Flame Dynamics & Hard Vacuum Extinction
    if (this.lunarFlameMesh && this.lunarFlameLight) {
      const targetScale = this.isFlameExtinguished ? 0.0 : 1.0;
      const currentScale = this.flameCurrentScale !== undefined ? this.flameCurrentScale : 1.0;
      this.flameCurrentScale = THREE.MathUtils.lerp(currentScale, targetScale, Math.min(1.0, delta * 8.5));

      if (this.flameCurrentScale < 0.02) {
        this.lunarFlameMesh.visible = false;
        this.lunarFlameLight.intensity = 0;
      } else {
        this.lunarFlameMesh.visible = true;
        // In 0.166g partial gravity, buoyant convection is 83.4% lower than 1g
        // Gentle organic hemispherical breathing flutter
        const flameFlutter = (0.96 + Math.sin(elapsed * 10.0) * 0.04) * this.flameCurrentScale;
        const flameHeight = (1.0 + Math.sin(elapsed * 5.0) * 0.05) * this.flameCurrentScale;
        this.lunarFlameMesh.scale.set(flameFlutter, flameHeight, flameFlutter);
        this.lunarFlameLight.intensity = 3.4 * flameFlutter;
      }
    }

    // 8. Vacuum Outgassing Smoke Plume Simulation (Rising from extinguished wick inside quartz chamber)
    if (this.smokeActive && this.smokeParticles && this.smokeData) {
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
      this.smokeParticles.material.opacity = 0.65 * (1.0 - Math.min(1.0, (elapsed % 10.0) / 10.0));
    }

    if (this.emergencyActive) {
      this.emergencyTime += delta;
      const strobe = Math.sin(this.emergencyTime * 8.0) > 0.0 ? 4.5 : 0.5;
      if (this.habIceGlow) this.habIceGlow.intensity = strobe;
    }
  }

  dispose() {
    this.rootGroup.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => m && typeof m.dispose === 'function' && m.dispose());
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
