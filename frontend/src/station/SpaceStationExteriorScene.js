/**
 * SpaceStationExteriorScene.js
 * Lightweight, realistic 3D Low-Earth-Orbit exterior for Environment 01
 * (Orbital Research Laboratory).
 *
 * Renders the exact `iss_international_space_station.glb` model (Content House
 * Studios, LLC, CC-BY-4.0) floating above a curved Earth with a restrained
 * Rayleigh blue atmospheric limb, subtle cloud cover, natural solar lighting
 * and shadows, subtle stars, and a smooth camera approach targeting the
 * Destiny / Columbus pressurized laboratory modules before entering the lab.
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  getCachedStationInstance,
  loadStationModelCached,
} from './stationModelCache.js';

const NORMALIZED_STATION_SPAN = 14.0;
const EARTH_RADIUS = 122.0;
const EARTH_ATMO_RADIUS = 127.0;
const EARTH_CENTER = new THREE.Vector3(-42.0, -138.0, -74.0);
const SUN_DIRECTION = new THREE.Vector3(0.65, 0.50, 0.58).normalize();

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

/**
 * Deterministic 2D value noise for subtle seamless orbital cloud wisps.
 */
function createCloudTexture(lowPower) {
  const w = lowPower ? 512 : 1024;
  const h = lowPower ? 256 : 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);

  const hash2 = (ix, iy, periodX) => {
    const wx = ((ix % periodX) + periodX) % periodX;
    let n = wx * 374761393 + iy * 668265263;
    n = (n ^ (n >> 13)) * 1274126177;
    return ((n ^ (n >> 16)) >>> 0) / 4294967295;
  };

  const smoothNoise = (x, y, periodX) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    const a = hash2(ix, iy, periodX);
    const b = hash2(ix + 1, iy, periodX);
    const c = hash2(ix, iy + 1, periodX);
    const d = hash2(ix + 1, iy + 1, periodX);
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  };

  const fbmPeriodic = (u, v) => {
    let sum = 0;
    let amp = 0.52;
    let freqX = 8;
    let freqY = 4;
    for (let o = 0; o < 4; o++) {
      sum += smoothNoise(u * freqX, v * freqY, freqX) * amp;
      freqX *= 2;
      freqY *= 2;
      amp *= 0.5;
    }
    return sum;
  };

  for (let y = 0; y < h; y++) {
    const v = y / h;
    // Polar latitude taper so clouds stay natural across latitudes
    const latWeight = Math.sin(v * Math.PI);
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const n = fbmPeriodic(u, v);
      const band = Math.max(0, n - 0.50) * 2.15;
      const alpha = THREE.MathUtils.clamp(band * (0.45 + 0.55 * latWeight), 0, 1);
      const idx = (y * w + x) * 4;
      img.data[idx] = 232;
      img.data[idx + 1] = 240;
      img.data[idx + 2] = 250;
      img.data[idx + 3] = Math.round(alpha * 210);
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStarSpriteTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.28, 'rgba(240, 246, 255, 0.72)');
  grad.addColorStop(0.65, 'rgba(200, 220, 255, 0.14)');
  grad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 32);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Computes the world-space bounding box of a mesh using only its referenced
 * vertex indices (important for multi-primitive GLTF exports sharing one vertex buffer).
 */
function computeIndexedMeshWorldBox(mesh) {
  const box = new THREE.Box3();
  const pos = mesh.geometry?.attributes?.position;
  if (!pos) return box;

  const idx = mesh.geometry.index;
  const v = new THREE.Vector3();
  const count = idx ? idx.count : pos.count;
  mesh.updateWorldMatrix(true, false);

  for (let i = 0; i < count; i++) {
    const vi = idx ? idx.getX(i) : i;
    v.fromBufferAttribute(pos, vi).applyMatrix4(mesh.matrixWorld);
    box.expandByPoint(v);
  }
  return box;
}

export class SpaceStationExteriorScene {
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

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x020408);

    this.camera = null;
    this.controls = null;
    this.envRenderTarget = null;
    this.sunLight = null;
    this.stationRig = null;
    this.stationModel = null;
    this.earthMesh = null;
    this.cloudMesh = null;
    this.starPoints = null;

    // Normalized fallback coordinates for Destiny / Columbus laboratory spine
    this.labEntryWorld = new THREE.Vector3(-0.18, -0.26, 1.18);
    this.labApproachDir = new THREE.Vector3(0.20, 0.24, 0.95).normalize();

    this.isActive = true;
    this.isDisposed = false;
    this.modelLoaded = false;
    this.modelLoadError = null;
    this.rafId = null;
    this.lastFrameTime = 0;
    this.elapsedTime = 0;
    this.lastUserInteraction = -10;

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
    this.setupRendererDefaults();
    this.setupCameraAndControls();
    this.setupLightingAndEnvironment();
    this.buildStarfield();
    this.buildEarthAndAtmosphere();
    this.loadStationModel();
    this.startLoop();
  }

  setupRendererDefaults() {
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = this.lowPower ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
  }

  computeResponsivePreset() {
    const w = typeof window !== 'undefined' ? window.innerWidth : 1440;
    const h = typeof window !== 'undefined' ? window.innerHeight : 900;
    const aspect = w / Math.max(1, h);
    const isNarrow = w < 900 || aspect < 1.05;

    if (isNarrow) {
      return {
        fov: 50,
        position: new THREE.Vector3(14.6, 6.8, 18.0),
        target: new THREE.Vector3(0.0, -1.85, 0.0),
      };
    }

    return {
      fov: 40,
      position: new THREE.Vector3(11.2, 4.7, 13.4),
      target: new THREE.Vector3(-0.95, -0.35, 0.25),
    };
  }

  setupCameraAndControls() {
    const w = typeof window !== 'undefined' ? window.innerWidth : 1440;
    const h = typeof window !== 'undefined' ? window.innerHeight : 900;
    const preset = this.initialCameraPreset;

    this.camera = new THREE.PerspectiveCamera(preset.fov, w / Math.max(1, h), 0.1, 900);
    this.camera.position.copy(preset.position);

    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.055;
    this.controls.enablePan = false;
    this.controls.minDistance = 8.4;
    this.controls.maxDistance = 28.0;
    this.controls.minPolarAngle = 0.18;
    this.controls.maxPolarAngle = Math.PI * 0.72;
    this.controls.rotateSpeed = 0.62;
    this.controls.zoomSpeed = 0.72;
    this.controls.target.copy(preset.target);
    this.controls.addEventListener('start', this._onControlsStart);
    this.controls.update();
  }

  setupLightingAndEnvironment() {
    // Primary orbital sunlight casting clean shadows across trusses and modules
    this.sunLight = new THREE.DirectionalLight(0xfff5e8, 3.15);
    this.sunLight.position.copy(SUN_DIRECTION).multiplyScalar(36.0);
    this.sunLight.castShadow = true;
    const shadowSize = this.lowPower ? 1024 : 2048;
    this.sunLight.shadow.mapSize.width = shadowSize;
    this.sunLight.shadow.mapSize.height = shadowSize;
    this.sunLight.shadow.camera.near = 6.0;
    this.sunLight.shadow.camera.far = 58.0;
    this.sunLight.shadow.camera.left = -10.0;
    this.sunLight.shadow.camera.right = 10.0;
    this.sunLight.shadow.camera.top = 10.0;
    this.sunLight.shadow.camera.bottom = -10.0;
    this.sunLight.shadow.bias = -0.0003;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);

    // Subtle cool blue Earthshine nadir fill + deep space zenith balance
    const hemiLight = new THREE.HemisphereLight(0x1b273a, 0x4b89c8, 0.72);
    this.scene.add(hemiLight);

    // Gentle upward Earth-albedo bounce onto nadir modules so shadowed surfaces remain legible
    const earthBounce = new THREE.DirectionalLight(0x63a6e8, 0.68);
    earthBounce.position.copy(EARTH_CENTER).normalize().multiplyScalar(24.0);
    this.scene.add(earthBounce);

    // Restrained edge rim to keep dark truss geometry readable against deep space
    const rimLight = new THREE.DirectionalLight(0x9ec0e6, 0.36);
    rimLight.position.set(-18, 10, -16);
    this.scene.add(rimLight);

    // Lightweight procedural orbital reflection environment for solar panels & metallic hulls
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x04070e);
    const envHemi = new THREE.HemisphereLight(0x1b2b44, 0x5ca4e6, 1.35);
    envScene.add(envHemi);
    const envSun = new THREE.DirectionalLight(0xfff5e8, 2.2);
    envSun.position.copy(SUN_DIRECTION).multiplyScalar(12);
    envScene.add(envSun);
    this.envRenderTarget = pmrem.fromScene(envScene, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    pmrem.dispose();
  }

  buildStarfield() {
    const starTex = createStarSpriteTexture();
    let seed = 1998;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const palette = [
      new THREE.Color(0xffffff),
      new THREE.Color(0xdbeafe),
      new THREE.Color(0xfef3c7),
      new THREE.Color(0xe2e8f0),
    ];

    const addStarLayer = (count, size, baseOpacity, minBrightness) => {
      const positions = new Float32Array(count * 3);
      const colors = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        const u = rand();
        const v = rand();
        const theta = u * Math.PI * 2;
        const phi = Math.acos(2 * v - 1);
        const r = 360 + rand() * 70;

        positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
        positions[i * 3 + 1] = r * Math.cos(phi);
        positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

        const c = palette[Math.floor(rand() * palette.length)];
        const brightness = minBrightness + Math.pow(rand(), 1.4) * (1.0 - minBrightness);
        colors[i * 3] = c.r * brightness;
        colors[i * 3 + 1] = c.g * brightness;
        colors[i * 3 + 2] = c.b * brightness;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

      const mat = new THREE.PointsMaterial({
        size,
        sizeAttenuation: false,
        map: starTex,
        vertexColors: true,
        transparent: true,
        opacity: baseOpacity,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });

      const pts = new THREE.Points(geo, mat);
      this.scene.add(pts);
      return pts;
    };

    this.starPoints = addStarLayer(this.lowPower ? 700 : 1350, this.lowPower ? 2.0 : 2.2, 0.88, 0.42);
    addStarLayer(this.lowPower ? 110 : 210, this.lowPower ? 2.8 : 3.2, 0.96, 0.72);
  }

  buildEarthAndAtmosphere() {
    const segW = this.lowPower ? 48 : 72;
    const segH = this.lowPower ? 36 : 54;

    const earthGroup = new THREE.Group();
    earthGroup.position.copy(EARTH_CENTER);
    // Tilt Earth axis slightly for a natural orbital inclination
    earthGroup.rotation.z = 0.22;
    earthGroup.rotation.x = -0.14;
    this.scene.add(earthGroup);

    const texLoader = new THREE.TextureLoader();
    const earthTex = texLoader.load('/earth.jpg', (tex) => {
      if (this.isDisposed) {
        tex.dispose();
        return;
      }
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = this.lowPower ? 2 : 4;
      tex.needsUpdate = true;
    });
    earthTex.colorSpace = THREE.SRGBColorSpace;

    // Restrained Earth albedo so the bright sunlit ISS stays the clear hero subject
    const earthGeo = new THREE.SphereGeometry(EARTH_RADIUS, segW, segH);
    const earthMat = new THREE.MeshStandardMaterial({
      map: earthTex,
      color: new THREE.Color(0xc2d6ec),
      roughness: 0.90,
      metalness: 0.02,
      envMapIntensity: 0.14,
    });
    this.earthMesh = new THREE.Mesh(earthGeo, earthMat);
    // Orient deep Atlantic/Pacific ocean and coastlines behind the ISS rather than high-albedo desert
    this.earthMesh.rotation.y = -2.08;
    this.earthMesh.receiveShadow = false;
    this.earthMesh.castShadow = false;
    earthGroup.add(this.earthMesh);

    // Thin, soft orbital cloud wisps
    const cloudTex = createCloudTexture(this.lowPower);
    const cloudGeo = new THREE.SphereGeometry(EARTH_RADIUS + 0.45, segW, segH);
    const cloudMat = new THREE.MeshStandardMaterial({
      map: cloudTex,
      color: new THREE.Color(0xdbeafe),
      transparent: true,
      opacity: 0.28,
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.08,
      depthWrite: false,
    });
    this.cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
    this.cloudMesh.rotation.y = -1.7;
    earthGroup.add(this.cloudMesh);

    // Inner atmospheric haze along Earth's curved sunlit rim
    const innerAtmoGeo = new THREE.SphereGeometry(EARTH_RADIUS + 0.72, segW, segH);
    const innerAtmoMat = new THREE.ShaderMaterial({
      uniforms: {
        uSunDir: { value: SUN_DIRECTION.clone() },
        uColor: { value: new THREE.Color(0x3b8ef3) },
      },
      vertexShader: `
        varying vec3 vWorldNormal;
        varying vec3 vViewDir;
        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          vViewDir = normalize(cameraPosition - worldPos.xyz);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uSunDir;
        uniform vec3 uColor;
        varying vec3 vWorldNormal;
        varying vec3 vViewDir;
        void main() {
          vec3 n = normalize(vWorldNormal);
          vec3 v = normalize(vViewDir);
          float rim = pow(clamp(1.0 - max(dot(n, v), 0.0), 0.0, 1.0), 2.8);
          float daySide = smoothstep(-0.28, 0.50, dot(n, normalize(uSunDir)));
          float alpha = rim * daySide * 0.62;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
    });
    earthGroup.add(new THREE.Mesh(innerAtmoGeo, innerAtmoMat));

    // Outer Rayleigh blue limb halo hugging Earth's curvature
    const outerAtmoGeo = new THREE.SphereGeometry(EARTH_ATMO_RADIUS, segW, segH);
    const outerAtmoMat = new THREE.ShaderMaterial({
      uniforms: {
        uSunDir: { value: SUN_DIRECTION.clone() },
        uColor: { value: new THREE.Color(0x5eb2ff) },
      },
      vertexShader: `
        varying vec3 vWorldNormal;
        varying vec3 vViewDir;
        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          vViewDir = normalize(cameraPosition - worldPos.xyz);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uSunDir;
        uniform vec3 uColor;
        varying vec3 vWorldNormal;
        varying vec3 vViewDir;
        void main() {
          vec3 n = normalize(vWorldNormal);
          vec3 v = normalize(vViewDir);
          // BackSide normals point outward; view dir points toward camera -> dot is negative on visible rim
          float rim = pow(clamp(0.71 + dot(n, v), 0.0, 1.0), 3.4);
          float daySide = smoothstep(-0.24, 0.52, dot(n, normalize(uSunDir)));
          float alpha = rim * daySide * 0.68;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
    });
    earthGroup.add(new THREE.Mesh(outerAtmoGeo, outerAtmoMat));
  }

  applyLoadedStationGltf(gltf) {
    const maxAnisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy() || 1);
    const model = gltf.scene;
    this.stationModel = model;

    model.traverse((node) => {
      if (node.isMesh) {
        node.castShadow = true;
        node.receiveShadow = true;
        const mats = Array.isArray(node.material) ? node.material : [node.material];
        mats.forEach((m) => {
          if (!m) return;
          if ('envMapIntensity' in m) {
            const name = (m.name || '').toLowerCase();
            // Slightly brighter specular catch on solar arrays and metallic trusses
            m.envMapIntensity =
              name.includes('solar') || name.includes('bso') || name.includes('metal')
                ? 0.95
                : 0.72;
          }
          if (m.map) m.map.anisotropy = maxAnisotropy;
          if (m.normalMap) m.normalMap.anisotropy = maxAnisotropy;
        });
      }
    });

    // Normalize raw GLB dimensions (~0.144 max span -> 14.0 scene units) and center at origin
    model.updateMatrixWorld(true);
    const rawBox = new THREE.Box3().setFromObject(model);
    const rawSize = new THREE.Vector3();
    const rawCenter = new THREE.Vector3();
    rawBox.getSize(rawSize);
    rawBox.getCenter(rawCenter);

    const maxExtent = Math.max(rawSize.x, rawSize.y, rawSize.z) || 1;
    const normScale = NORMALIZED_STATION_SPAN / maxExtent;

    const modelPivot = new THREE.Group();
    model.scale.setScalar(normScale);
    model.position.set(
      -rawCenter.x * normScale,
      -rawCenter.y * normScale,
      -rawCenter.z * normScale,
    );
    modelPivot.add(model);

    // Subtle orbital pitch/roll so solar arrays and pressurized module spine read dynamically
    this.stationRig = new THREE.Group();
    this.stationRig.rotation.set(0.05, 0.0, -0.04);
    this.stationRig.add(modelPivot);
    this.scene.add(this.stationRig);
    this.stationRig.updateMatrixWorld(true);

    this.computeLabModuleEntryTarget();

    this.modelLoaded = true;
    if (this.onModelLoaded) {
      this.onModelLoaded({
        meshCount: 50,
        animated: false,
      });
    }
  }

  /**
   * Computes live world-space approach coordinates targeting the actual
   * ISS Destiny / Columbus / Harmony pressurized research laboratory modules.
   */
  computeLabModuleEntryTarget() {
    if (!this.stationModel || !this.stationRig) return;
    this.stationRig.updateMatrixWorld(true);

    let columbusMesh = null;
    let kiboMesh = null;
    let destinyDecalMesh = null;

    this.stationModel.traverse((node) => {
      if (!node.isMesh || !node.material) return;
      const matName = node.material.name || '';
      if (matName === 'issesa_with_Tex') columbusMesh = node;
      else if (matName === 'nasda_with_Tex') kiboMesh = node;
      else if (matName === 'issusa_with_Tex') destinyDecalMesh = node;
    });

    const labTarget = new THREE.Vector3();
    if (columbusMesh && kiboMesh) {
      const colBox = computeIndexedMeshWorldBox(columbusMesh);
      const kibBox = computeIndexedMeshWorldBox(kiboMesh);
      const colCenter = colBox.getCenter(new THREE.Vector3());
      const kibCenter = kibBox.getCenter(new THREE.Vector3());

      // Node 2 Harmony / Columbus / Destiny lab junction, biased gently toward Columbus & Destiny
      labTarget.copy(colCenter).lerp(kibCenter, 0.36);

      if (destinyDecalMesh) {
        const desCenter = computeIndexedMeshWorldBox(destinyDecalMesh).getCenter(new THREE.Vector3());
        // Pull along the pressurized module spine slightly toward Destiny
        const spineDir = desCenter.clone().sub(labTarget);
        spineDir.y = 0;
        if (spineDir.lengthSq() > 0.01) {
          spineDir.normalize();
          labTarget.addScaledVector(spineDir, 0.38);
        }
      }
      this.labEntryWorld.copy(labTarget);
    } else if (columbusMesh) {
      computeIndexedMeshWorldBox(columbusMesh).getCenter(this.labEntryWorld);
    }

    // Approach down the unobstructed forward corridor between port & starboard solar wings
    const rigQuat = new THREE.Quaternion();
    this.stationRig.getWorldQuaternion(rigQuat);
    this.labApproachDir.set(0.20, 0.24, 0.95).applyQuaternion(rigQuat).normalize();
  }

  loadStationModel() {
    if (!this.forceRetryModel) {
      const cached = getCachedStationInstance();
      if (cached) {
        if (this.onModelProgress) {
          this.onModelProgress(100);
        }
        this.applyLoadedStationGltf(cached);
        return;
      }
    }

    loadStationModelCached({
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
        this.applyLoadedStationGltf(gltf);
      })
      .catch((err) => {
        if (this.isDisposed) return;
        this.modelLoadError =
          err instanceof Error ? err : new Error('Unable to load iss_international_space_station.glb');
        if (this.onModelError) {
          this.onModelError(this.modelLoadError);
        }
      });
  }

  /**
   * Smooth cinematic camera approach targeting the ISS Destiny / Columbus
   * pressurized laboratory modules before fading to black for interior reveal.
   */
  startApproachTransition({ onBlackoutStart, onComplete }) {
    if (!this.camera || !this.controls) return;
    this.resetFlightState = null;
    this.controls.enabled = false;

    this.computeLabModuleEntryTarget();

    const startPos = this.camera.position.clone();
    const startTarget = this.controls.target.clone();
    const startFov = this.camera.fov;

    const entryTarget = this.labEntryWorld.clone();
    const approachDir = this.labApproachDir.clone();

    // Midpoint swings gracefully into the open forward corridor clear of solar wings
    const midPos = entryTarget
      .clone()
      .addScaledVector(approachDir, 6.2)
      .add(new THREE.Vector3(0.4, 1.35, 0.4));

    // Final position sits close outside the pressurized Destiny/Columbus lab hull (no clipping)
    const endPos = entryTarget.clone().addScaledVector(approachDir, 2.15);
    const endFov = Math.max(30, startFov - 9);

    this.approachState = {
      startTime: performance.now(),
      duration: this.reducedMotion ? 650 : 1950,
      startPos,
      midPos,
      endPos,
      startTarget,
      endTarget: entryTarget,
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
      this.setupRendererDefaults();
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

  clampCameraSafety() {
    if (!this.camera) return;
    // Ensure interactive orbit/zoom never clips into Earth's atmosphere or the ISS core
    const earthDist = this.camera.position.distanceTo(EARTH_CENTER);
    const minEarthDist = EARTH_ATMO_RADIUS + 4.0;
    if (earthDist < minEarthDist) {
      const dir = this.camera.position.clone().sub(EARTH_CENTER).normalize();
      this.camera.position.copy(EARTH_CENTER).addScaledVector(dir, minEarthDist);
    }

    const originDist = this.camera.position.length();
    if (originDist < 8.0 && originDist > 0.001) {
      this.camera.position.setLength(8.0);
    }
  }

  updateAndRender(now) {
    const dt = this.lastFrameTime ? Math.min(0.05, (now - this.lastFrameTime) / 1000) : 0.016;
    this.lastFrameTime = now;
    this.elapsedTime += dt;

    // Subtle orbital Earth & cloud drift
    if (!this.reducedMotion) {
      if (this.earthMesh) this.earthMesh.rotation.y += dt * 0.0022;
      if (this.cloudMesh) this.cloudMesh.rotation.y += dt * 0.0031;
    }

    if (this.approachState) {
      const s = this.approachState;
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
      // Gentle orbital drift when user is idle
      if (!this.reducedMotion && now * 0.001 - this.lastUserInteraction > 3.5) {
        const offset = this.camera.position.clone().sub(this.controls.target);
        offset.applyAxisAngle(
          new THREE.Vector3(0, 1, 0),
          Math.sin(this.elapsedTime * 0.18) * 0.00045,
        );
        this.camera.position.copy(this.controls.target).add(offset);
      }
      this.controls.update();
      this.clampCameraSafety();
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
