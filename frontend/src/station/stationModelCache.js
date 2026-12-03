/**
 * stationModelCache.js
 * Shared singleton downloader, parser, and safe-cloning cache for
 * `/iss_international_space_station.glb`.
 */

import { cloneGltfAsset, createGlbModelCache } from '../lib/glbModelCache.js';

export const STATION_GLB_URL = '/iss_international_space_station.glb';
export const KNOWN_STATION_GLB_BYTES = 19653300;

const stationCache = createGlbModelCache({
  globalKey: '__pyrosStationModelCache',
  url: STATION_GLB_URL,
  knownBytes: KNOWN_STATION_GLB_BYTES,
  label: 'ISS Orbital Station',
});

export const cloneStationAsset = cloneGltfAsset;
export const getStationCacheStatus = stationCache.getStatus;
export const getCachedStationInstance = stationCache.getCachedInstance;
export const preloadStationModel = stationCache.preload;
export const loadStationModelCached = stationCache.loadCached;
export const resetStationModelCacheForTests = stationCache.resetForTests;
