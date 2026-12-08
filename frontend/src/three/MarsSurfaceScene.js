/**
 * Re-exports MarsSurfaceScene and exploration camera bounds from the canonical implementation
 * in ../mars/MarsSurfaceScene.js so Next.js alias imports (@/three/MarsSurfaceScene.js) stay synchronized.
 */
export {
  MarsSurfaceScene,
  MARS_CAMERA_LIMITS,
  clampMarsExplorationCamera,
  createSeededRandom,
} from '../mars/MarsSurfaceScene.js';
