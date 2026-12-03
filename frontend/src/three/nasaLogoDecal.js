import * as THREE from 'three';

/**
 * Loads the official NASA insignia from `/nasalogo.png` (with a relative `./nasalogo.png`
 * fallback for static HTML entrypoints) into a power-of-two sRGB CanvasTexture.
 */
export function createOfficialNASALogoTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;

  if (!ctx) return tex;

  const drawLogo = (src, fallbackSrc) => {
    const img = new Image();
    img.onload = () => {
      // Compositing via Canvas2D clears palette index 0 matte RGB at alpha=0 to avoid edge tinting.
      ctx.clearRect(0, 0, size, size);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, size, size);
      tex.needsUpdate = true;
    };
    img.onerror = () => {
      if (fallbackSrc) {
        drawLogo(fallbackSrc, null);
      } else {
        console.warn('Failed to load official NASA logo texture:', src);
      }
    };
    img.src = src;
  };

  drawLogo('/nasalogo.png', './nasalogo.png');
  return tex;
}

/**
 * Creates a square 1:1 decal mesh displaying the official NASA logo on a module panel
 * without stretching it to the underlying non-square panel UV aspect ratio.
 */
export function createOfficialNASALogoMesh(texture, options = {}) {
  const { width = 1.05, height = 1.05, position = [-0.42, 1.64, 1.264] } = options;
  const mat = new THREE.MeshStandardMaterial({
    map: texture,
    transparent: true,
    alphaTest: 0.12,
    depthWrite: false,
    roughness: 0.4,
    metalness: 0.15,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
  mesh.position.set(position[0], position[1], position[2]);
  return mesh;
}
