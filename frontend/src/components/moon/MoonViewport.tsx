'use client';

import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  MoonBaseScene,
  MOON_CAMERA_LIMITS,
  clampMoonExplorationCamera,
} from '@/three/MoonBaseScene.js';

export default function MoonViewport() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, MOON_CAMERA_LIMITS.farPlane);
    camera.position.set(-6.5, 7.6, 33.0);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.screenSpacePanning = false;
    controls.target.set(0.4, 4.0, 0.0);
    controls.minDistance = MOON_CAMERA_LIMITS.minDistance;
    controls.maxDistance = MOON_CAMERA_LIMITS.maxDistance;
    controls.minPolarAngle = MOON_CAMERA_LIMITS.minPolarAngle;
    controls.maxPolarAngle = MOON_CAMERA_LIMITS.maxPolarAngle;

    const moonScene = new MoonBaseScene(scene);

    const onResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
      renderer.setSize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener('resize', onResize);

    let lastTimestamp = performance.now();
    let rafId: number;

    const renderLoop = (timestamp: number) => {
      rafId = requestAnimationFrame(renderLoop);
      const delta = Math.min((timestamp - lastTimestamp) / 1000.0, 0.1);
      lastTimestamp = timestamp;
      const t = timestamp * 0.001;

      const sampleHeight = (x: number, z: number) => moonScene.getTerrainHeight(x, z);
      clampMoonExplorationCamera(camera, controls.target, sampleHeight);
      controls.update();
      clampMoonExplorationCamera(camera, controls.target, sampleHeight);
      if (moonScene.consumeShadowMapDirty()) {
        renderer.shadowMap.needsUpdate = true;
      }
      moonScene.update(delta, t);
      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(renderLoop);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      moonScene.dispose();
      renderer.dispose();
      controls.dispose();
    };
  }, []);

  return <canvas ref={canvasRef} id="canvas-moon" style={{ position: 'fixed', inset: 0, width: '100vw', height: '100vh', display: 'block', outline: 'none' }} />;
}
