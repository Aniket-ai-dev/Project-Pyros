/**
 * Re-exports MoonBaseScene and exploration camera bounds from the canonical implementation
 * in ../moon/MoonBaseScene.js so Next.js alias imports (@/three/MoonBaseScene.js) stay synchronized.
 */
export {
  MoonBaseScene,
  MOON_CAMERA_LIMITS,
  clampMoonExplorationCamera,
  createSeededRandom,
} from '../moon/MoonBaseScene.js';
