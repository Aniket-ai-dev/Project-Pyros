'use client';

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import SimulationTopBar from '../layout/SimulationTopBar';
import EvidenceHandoffBanner from '../layout/EvidenceHandoffBanner';
import RoverExteriorOverlay from '../rover/RoverExteriorOverlay';
import type { EvidenceSimulationHandoff } from '@/lib/evidenceSimulationBridge';
import { RoverApp } from '../../rover/roverMain.js';
import { RoverMarsExteriorScene } from '../../rover/RoverMarsExteriorScene.js';
import { getCuriosityCacheStatus } from '../../rover/roverModelCache.js';
import '../rover/rover-terminal.css';

interface RoverCircuitViewProps {
  fontClassName?: string;
}

const EXTERIOR_SHORTCUTS = [
  { keys: ['Drag'], action: 'Orbit Curiosity rover' },
  { keys: ['Scroll'], action: 'Zoom exterior camera' },
  { keys: ['Reset'], action: 'Restore three-quarter view' },
];

const ROVER_SHORTCUTS = [
  { keys: ['W', 'A', 'S', 'D'], action: 'Translate inside WEB bay' },
  { keys: ['Space', 'Shift'], action: 'Elevate / lower camera' },
  { keys: ['Drag'], action: 'Orbit avionics chassis' },
  { keys: ['Click'], action: 'Ray-select PCU / RCE / Battery' },
];

const ROVER_VIEWPOINTS = [
  { id: 'overview', label: 'Bay Overview' },
  { id: 'pcu', label: 'PCU Q1-Q4' },
  { id: 'regulator', label: 'Regulator' },
  { id: 'thermal', label: 'Thermal Sweep' },
  { id: 'rce', label: 'RAD750 CPU' },
  { id: 'battery', label: 'Li-Ion Bus' },
  { id: 'motor', label: 'Motor Drive' },
  { id: 'comms', label: 'RF Link' },
] as const;

const ROVER_MODULES = [
  { id: 'pcu', code: 'EPS', label: 'PCU Power Stage' },
  { id: 'rce', code: 'CDH', label: 'RAD750 CPU' },
  { id: 'battery', code: 'PWR', label: 'Li-Ion Battery' },
  { id: 'motor', code: 'ACT', label: 'Motor Controller' },
  { id: 'comms', code: 'RF', label: 'UHF / X-Band' },
] as const;

type RoverTab = 'timeline' | 'bus' | 'inspector';
type PlayState = 'playing' | 'paused' | 'replay';
type ExperiencePhase = 'exterior' | 'approaching' | 'blackout' | 'interior' | 'returning';

interface MirroredBusStatus {
  contactorText: string;
  isIsolated: boolean;
  stageBadgeText: string;
  stageBadgeTone: string;
}

function detectLowPowerDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 8 : 8;
  const mem = typeof navigator !== 'undefined' ? (navigator as any).deviceMemory || 8 : 8;
  return cores <= 4 || mem <= 4 || window.innerWidth < 768;
}

export default function RoverCircuitView({ fontClassName = '' }: RoverCircuitViewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sharedRendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const exteriorRef = useRef<RoverMarsExteriorScene | null>(null);
  const appRef = useRef<RoverApp | null>(null);
  const scrubberWrapRef = useRef<HTMLDivElement | null>(null);
  const transportRowRef = useRef<HTMLDivElement | null>(null);

  const phaseRef = useRef<ExperiencePhase>('exterior');
  const transitionLockRef = useRef(false);
  const timersRef = useRef<number[]>([]);
  const idlePreloadHandleRef = useRef<number | null>(null);
  const domSyncCleanupRef = useRef<(() => void) | null>(null);
  const forceRetryRef = useRef(false);

  const [phase, setPhase] = useState<ExperiencePhase>('exterior');
  const [curtainVisible, setCurtainVisible] = useState(false);
  const [modelLoaded, setModelLoaded] = useState(false);
  const [loaderVisible, setLoaderVisible] = useState(false);
  const [loadProgress, setLoadProgress] = useState(0);
  const [modelError, setModelError] = useState<string | null>(null);
  const [extMountKey, setExtMountKey] = useState(0);

  useLayoutEffect(() => {
    const cacheStatus = getCuriosityCacheStatus();
    if (cacheStatus.status === 'ready') {
      setLoadProgress(100);
      setLoaderVisible(false);
    } else if (cacheStatus.status === 'loading') {
      setLoadProgress(cacheStatus.progressPct);
      setLoaderVisible(true);
    }
  }, [extMountKey]);

  const [activeTab, setActiveTab] = useState<RoverTab>('timeline');
  const [busStatus, setBusStatus] = useState<MirroredBusStatus>({
    contactorText: 'CLOSED (ENERGIZED)',
    isIsolated: false,
    stageBadgeText: 'NOMINAL',
    stageBadgeTone: 'success',
  });

  const setPhaseSynced = useCallback((next: ExperiencePhase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const scheduleTimeout = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const clearScheduledTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const bindInteriorDomObservers = useCallback(() => {
    if (domSyncCleanupRef.current) {
      domSyncCleanupRef.current();
      domSyncCleanupRef.current = null;
    }

    const sliderEl = document.getElementById('sim-timeline-slider') as HTMLInputElement | null;
    const timeEl = document.getElementById('sim-time-display');
    const playPauseEl = document.getElementById('btn-play-pause');
    const contactorEl = document.getElementById('badge-contactor-status');
    const stageBadgeEl = document.getElementById('hud-stage-badge');

    const syncScrubberFill = () => {
      const wrap = scrubberWrapRef.current;
      if (!wrap || !sliderEl) return;
      const min = parseFloat(sliderEl.min || '0');
      const max = parseFloat(sliderEl.max || '35');
      const val = parseFloat(sliderEl.value || '0');
      const span = max - min;
      const pct = span > 0 ? Math.min(100, Math.max(0, ((val - min) / span) * 100)) : 0;
      wrap.style.setProperty('--rv-scrub-pct', `${pct.toFixed(2)}%`);
    };

    const syncPlayState = () => {
      const row = transportRowRef.current;
      if (!row || !playPauseEl) return;
      const label = (playPauseEl.textContent || '').trim().toLowerCase();
      let nextState: PlayState = 'playing';
      if (label === 'play') nextState = 'paused';
      else if (label === 'replay') nextState = 'replay';
      if (row.getAttribute('data-play-state') !== nextState) {
        row.setAttribute('data-play-state', nextState);
      }
    };

    const syncBusStatus = () => {
      if (!contactorEl && !stageBadgeEl) return;
      const nextContactorText = (contactorEl?.textContent || 'CLOSED (ENERGIZED)').trim();
      const nextIsIsolated = contactorEl ? contactorEl.classList.contains('tag-red') : false;
      const nextStageText = (stageBadgeEl?.textContent || 'NOMINAL').trim();
      const badgeClasses = stageBadgeEl ? Array.from(stageBadgeEl.classList) : [];
      const nextTone = badgeClasses.find((c) => c !== 'cd-trend-pill') || 'success';

      setBusStatus((prev) => {
        if (
          prev.contactorText === nextContactorText &&
          prev.isIsolated === nextIsIsolated &&
          prev.stageBadgeText === nextStageText &&
          prev.stageBadgeTone === nextTone
        ) {
          return prev;
        }
        return {
          contactorText: nextContactorText,
          isIsolated: nextIsIsolated,
          stageBadgeText: nextStageText,
          stageBadgeTone: nextTone,
        };
      });
    };

    syncScrubberFill();
    syncPlayState();
    syncBusStatus();

    const observers: MutationObserver[] = [];

    if (timeEl) {
      const timeObserver = new MutationObserver(syncScrubberFill);
      timeObserver.observe(timeEl, { childList: true, characterData: true, subtree: true });
      observers.push(timeObserver);
    }

    if (playPauseEl) {
      const playObserver = new MutationObserver(syncPlayState);
      playObserver.observe(playPauseEl, { childList: true, characterData: true, subtree: true });
      observers.push(playObserver);
    }

    if (contactorEl || stageBadgeEl) {
      const statusObserver = new MutationObserver(syncBusStatus);
      if (contactorEl) {
        statusObserver.observe(contactorEl, {
          childList: true,
          characterData: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['class'],
        });
      }
      if (stageBadgeEl) {
        statusObserver.observe(stageBadgeEl, {
          childList: true,
          characterData: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['class'],
        });
      }
      observers.push(statusObserver);
    }

    if (sliderEl) {
      sliderEl.addEventListener('input', syncScrubberFill);
      sliderEl.addEventListener('change', syncScrubberFill);
    }

    domSyncCleanupRef.current = () => {
      observers.forEach((obs) => obs.disconnect());
      if (sliderEl) {
        sliderEl.removeEventListener('input', syncScrubberFill);
        sliderEl.removeEventListener('change', syncScrubberFill);
      }
    };
  }, []);

  const ensureInteriorInitialized = useCallback(() => {
    if (appRef.current || !sharedRendererRef.current) return appRef.current;
    const app = new RoverApp({
      renderer: sharedRendererRef.current,
      startActive: false,
    });
    appRef.current = app;
    bindInteriorDomObservers();
    return app;
  }, [bindInteriorDomObservers]);

  const handleApplyHandoff = useCallback(
    (mode: 'experimental' | 'habitat', handoff: EvidenceSimulationHandoff) => {
      const app = ensureInteriorInitialized() as any;
      if (!app?.jumpToStage) return;
      const rec = handoff.source_record;
      const outcome = (rec?.outcome || '').toLowerCase();
      let targetStageIdx = 3; // Overheating precursor
      if (mode === 'experimental' && rec) {
        if (outcome.includes('no ignition') || outcome.includes('extinguished')) {
          targetStageIdx = 1; // Early cooling / thermal stress without runaway ignition
        } else if (outcome.includes('smoke')) {
          targetStageIdx = 2; // PCU overheating / smoldering smoke aerosol precursor (SAME/DAFT)
        } else {
          targetStageIdx = 4; // Localized thermal event / ignition
        }
      } else if (handoff.physics_preview.habitat.flammability_multiplier >= 1.5) {
        targetStageIdx = 4;
      }
      app.jumpToStage(targetStageIdx);
      return `Jumped rover WEB timeline to Fault Stage ${targetStageIdx + 1} matching evidence severity.`;
    },
    [ensureInteriorInitialized],
  );

  // Initialize single shared WebGLRenderer + Mars Exterior Scene (and idle-preload interior)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const lowPower = detectLowPowerDevice();
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !lowPower,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowPower ? 1.0 : 1.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = lowPower ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    sharedRendererRef.current = renderer;

    const forceRetry = forceRetryRef.current;
    forceRetryRef.current = false;
    const initialCache = forceRetry ? { status: 'idle', progressPct: 0 } : getCuriosityCacheStatus();

    setModelLoaded(false);
    setModelError(null);
    setLoadProgress(initialCache.progressPct);
    setLoaderVisible(initialCache.status === 'loading');

    const loaderRevealTimer =
      initialCache.status === 'ready'
        ? null
        : window.setTimeout(() => {
            setLoaderVisible(true);
          }, 120);

    const exterior = new RoverMarsExteriorScene({
      renderer,
      canvas,
      lowPower,
      reducedMotion,
      forceRetry,
      onModelProgress: (pct) => {
        setLoadProgress(pct);
        if (pct > 0 && pct < 100) {
          setLoaderVisible(true);
        }
      },
      onModelLoaded: () => {
        if (loaderRevealTimer !== null) {
          window.clearTimeout(loaderRevealTimer);
        }
        setLoaderVisible(false);
        setLoadProgress(100);
        setModelLoaded(true);

        // Preload interior WEB scene cleanly in paused standby once exterior settles
        const scheduleIdle =
          typeof (window as any).requestIdleCallback === 'function'
            ? (window as any).requestIdleCallback
            : (cb: () => void) => window.setTimeout(cb, 350);

        idlePreloadHandleRef.current = scheduleIdle(() => {
          if (sharedRendererRef.current && !appRef.current) {
            ensureInteriorInitialized();
          }
        });
      },
      onModelError: (err) => {
        if (loaderRevealTimer !== null) {
          window.clearTimeout(loaderRevealTimer);
        }
        setLoaderVisible(false);
        setModelError(err?.message || 'Unable to load nasa_curiosity_clean.glb');
      },
    });
    exteriorRef.current = exterior;

    const onResize = () => {
      renderer.setSize(window.innerWidth, window.innerHeight);
      exterior.handleResize();
    };
    window.addEventListener('resize', onResize);

    const btnResetCam = document.getElementById('btn-reset-cam');
    const onExteriorResetCam = () => {
      if (phaseRef.current !== 'exterior') return;
      exterior.resetCamera(false);
    };
    btnResetCam?.addEventListener('click', onExteriorResetCam);

    const btnFullscreen = document.getElementById('btn-fullscreen');
    const onExteriorFullscreen = () => {
      if (phaseRef.current === 'interior') return;
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {});
      } else {
        document.exitFullscreen().catch(() => {});
      }
    };
    btnFullscreen?.addEventListener('click', onExteriorFullscreen);

    return () => {
      if (loaderRevealTimer !== null) {
        window.clearTimeout(loaderRevealTimer);
      }
      clearScheduledTimers();
      if (idlePreloadHandleRef.current !== null) {
        if (typeof (window as any).cancelIdleCallback === 'function') {
          (window as any).cancelIdleCallback(idlePreloadHandleRef.current);
        } else {
          window.clearTimeout(idlePreloadHandleRef.current);
        }
        idlePreloadHandleRef.current = null;
      }

      window.removeEventListener('resize', onResize);
      btnResetCam?.removeEventListener('click', onExteriorResetCam);
      btnFullscreen?.removeEventListener('click', onExteriorFullscreen);

      if (domSyncCleanupRef.current) {
        domSyncCleanupRef.current();
        domSyncCleanupRef.current = null;
      }

      exterior.dispose();
      exteriorRef.current = null;

      if (appRef.current) {
        appRef.current.destroy();
        appRef.current = null;
      }

      renderer.dispose();
      sharedRendererRef.current = null;
    };
  }, [clearScheduledTimers, ensureInteriorInitialized, extMountKey]);

  const revealInteriorNow = useCallback(() => {
    exteriorRef.current?.setActive(false);

    const app = ensureInteriorInitialized();
    if (app) {
      app.resetToOverviewImmediate();
      app.compileScene();
      app.setActive(true);
    }

    setPhaseSynced('interior');
    setCurtainVisible(false);

    scheduleTimeout(() => {
      transitionLockRef.current = false;
    }, 520);
  }, [ensureInteriorInitialized, scheduleTimeout, setPhaseSynced]);

  // SIMULATE -> 4-stage camera approach -> black screen -> interior reveal
  const handleSimulate = useCallback(() => {
    if (phaseRef.current !== 'exterior' || transitionLockRef.current) return;
    const exterior = exteriorRef.current;
    if (!exterior) return;

    transitionLockRef.current = true;
    setPhaseSynced('approaching');

    // Guarantee interior has initialized before Stage 4 reveal
    ensureInteriorInitialized();

    exterior.startApproachTransition({
      onBlackoutStart: () => {
        setCurtainVisible(true);
      },
      onComplete: () => {
        setPhaseSynced('blackout');
        setCurtainVisible(true);
        scheduleTimeout(() => {
          revealInteriorNow();
        }, 220);
      },
    });
  }, [ensureInteriorInitialized, revealInteriorNow, scheduleTimeout, setPhaseSynced]);

  // Fallback entry when GLB failed to load
  const handleFallbackEnter = useCallback(() => {
    if (transitionLockRef.current) return;
    transitionLockRef.current = true;
    setPhaseSynced('blackout');
    setCurtainVisible(true);
    scheduleTimeout(() => {
      revealInteriorNow();
    }, 360);
  }, [revealInteriorNow, scheduleTimeout, setPhaseSynced]);

  // Return to Mars Exterior from Interior
  const handleReturnToExterior = useCallback(() => {
    if (phaseRef.current !== 'interior' || transitionLockRef.current) return;
    transitionLockRef.current = true;
    setPhaseSynced('returning');
    setCurtainVisible(true);

    scheduleTimeout(() => {
      appRef.current?.setActive(false);
      exteriorRef.current?.resetCamera(true);
      exteriorRef.current?.setActive(true);
      setPhaseSynced('exterior');

      scheduleTimeout(() => {
        setCurtainVisible(false);
        scheduleTimeout(() => {
          transitionLockRef.current = false;
        }, 500);
      }, 120);
    }, 420);
  }, [scheduleTimeout, setPhaseSynced]);

  const handleRetryModel = useCallback(() => {
    if (transitionLockRef.current) return;
    forceRetryRef.current = true;
    setPhaseSynced('exterior');
    setCurtainVisible(false);
    setExtMountKey((k) => k + 1);
  }, [setPhaseSynced]);

  const isInteriorVisible = phase === 'interior';
  const isExteriorUIVisible = phase === 'exterior';
  const isTopBarHidden = phase === 'approaching' || phase === 'blackout' || phase === 'returning';

  return (
    <div
      className={`sim-viewport-page pyros-rover-terminal ${
        isInteriorVisible ? 'rv-mode-interior' : 'rv-mode-exterior'
      } ${isTopBarHidden ? 'rv-topbar-hidden' : ''} ${fontClassName}`.trim()}
    >
      <SimulationTopBar
        activeRoute="rover"
        envCode={isInteriorVisible ? 'WEB-FAULT' : 'MARS-0.38G'}
        shortcuts={isInteriorVisible ? ROVER_SHORTCUTS : EXTERIOR_SHORTCUTS}
        variant="terminal"
        showAuditBtn
        showAudioBtn
        showScreenshotBtn
        showHudToggleBtn
        showReturnExteriorBtn={isInteriorVisible}
        returnExteriorLabel="Exterior"
        returnExteriorTitle="Return to Mars exterior rover view"
        onReturnToExterior={handleReturnToExterior}
        showResetCamBtn
        showFullscreenBtn
      />

      <canvas id="canvas-rover" ref={canvasRef} className="sim-canvas" />

      <RoverExteriorOverlay
        visible={isExteriorUIVisible}
        isTransitioning={phase === 'approaching' || phase === 'blackout'}
        modelLoaded={modelLoaded}
        showLoader={loaderVisible}
        loadProgress={loadProgress}
        modelError={modelError}
        onSimulate={handleSimulate}
        onRetryModel={handleRetryModel}
        onFallbackEnter={handleFallbackEnter}
      />

      {/* Full-screen black transition screen */}
      <div
        className={`rv-transition-curtain ${curtainVisible ? 'is-opaque' : ''}`}
        aria-hidden="true"
      />

      {/* Preserved Interior Simulation Chrome (kept mounted for roverMain.js DOM bindings) */}
      <div className={`rv-interior-chrome ${isInteriorVisible ? 'is-visible' : 'is-hidden'}`}>
        <EvidenceHandoffBanner simulator="rover" onApply={handleApplyHandoff} />

        <button type="button" id="tab-reopen-hud" className="hud-reopen-tab">
          <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="3" y="3" width="18" height="18" rx="2" />
            <path d="M9 3v18" />
            <polyline points="13 9 16 12 13 15" />
          </svg>
          <span>Open Avionics HUD</span>
        </button>

        {/* Right Top Floating Rendering Diagnostic Mode & FLIR Thermal Legend */}
        <div className="floating-env-widget" role="region" aria-label="Rendering Diagnostic Mode">
          <div className="diag-mode-head">
            <span className="cd-kpi-label">Rendering Diagnostic Mode</span>
            <span className="diag-mode-tag">WEB-OPTICS</span>
          </div>

          <div className="view-mode-switch" role="group" aria-label="3D rendering mode">
            <button type="button" className="view-mode-btn active" data-mode="normal">
              <span className="mode-dot" aria-hidden="true" />
              <span>Normal</span>
            </button>
            <button type="button" className="view-mode-btn" data-mode="circuit">
              <span className="mode-dot" aria-hidden="true" />
              <span>Circuit</span>
            </button>
            <button type="button" className="view-mode-btn" data-mode="thermal">
              <span className="mode-dot" aria-hidden="true" />
              <span>FLIR</span>
            </button>
          </div>

          <div id="thermal-legend-panel" className="thermal-legend-box" style={{ display: 'none' }}>
            <div className="cd-section-head">
              <span className="cd-kpi-label">Ironbow IR Scale</span>
              <span className="cd-section-badge">°C</span>
            </div>
            <div className="thermal-gradient-bar" />
            <div className="thermal-scale-labels">
              <span>20 C</span>
              <span>85 C</span>
              <span>150 C</span>
              <span>210+ C</span>
            </div>
          </div>
        </div>

        {/* Bottom Camera Viewpoint Strip (All 8 Subsystems) */}
        <div className="viewpoint-strip" role="toolbar" aria-label="Rover camera viewpoints">
          {ROVER_VIEWPOINTS.map((vp, idx) => (
            <button
              key={vp.id}
              type="button"
              className={`rover-cam-pill ${idx === 0 ? 'active' : ''}`}
              data-view={vp.id}
            >
              <span className="viewpoint-dot" aria-hidden="true" />
              <span>{vp.label}</span>
            </button>
          ))}
        </div>

        {/* Left Collapsible Rover Electrical Diagnostics Console */}
        <aside id="hud-unified-panel" className="hud-panel-unified">
          <span className="hud-terminal-notch" aria-hidden="true" />
          <div className="hud-panel-header">
            <div className="hud-panel-title-wrap">
              <span className="hud-panel-title">Rover Warm Electronics Box</span>
              <span id="badge-contactor-status" className="status-tag tag-green">
                CLOSED (ENERGIZED)
              </span>
            </div>
            <button
              type="button"
              id="btn-collapse-hud"
              className="hud-collapse-btn"
              title="Collapse HUD"
              aria-label="Collapse HUD"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="15 18 9 12 15 6" />
              </svg>
            </button>
          </div>

          <div className="cd-tabs-header" role="tablist" aria-label="Rover diagnostics sections">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'timeline'}
              className={`cd-tab-btn ${activeTab === 'timeline' ? 'active' : ''}`}
              onClick={() => setActiveTab('timeline')}
            >
              Fault Timeline
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'bus'}
              className={`cd-tab-btn ${activeTab === 'bus' ? 'active' : ''}`}
              onClick={() => setActiveTab('bus')}
            >
              28V Power Bus
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'inspector'}
              className={`cd-tab-btn ${activeTab === 'inspector' ? 'active' : ''}`}
              onClick={() => setActiveTab('inspector')}
            >
              Components
            </button>
          </div>

          <div className="cd-tabs-body">
            {/* Keep all panes mounted so roverMain.js updates live values seamlessly */}
            <div className={`cd-tab-pane ${activeTab === 'timeline' ? 'active' : ''}`}>
              <div className="cd-control-card">
                <div className="cd-section-head">
                  <span id="hud-stage-title" className="cd-section-title">
                    Stage 1: Normal Operations
                  </span>
                  <span id="hud-stage-badge" className="cd-trend-pill success">
                    NOMINAL
                  </span>
                </div>
                <p id="hud-stage-desc" className="cd-section-hint">
                  All avionics systems nominal. Primary 28V DC bus operating at 28.1V, drawing 14.2A. Steady current flow along bus traces. Power Conditioning Unit operating at nominal 24.5°C.
                </p>

                <div className="stage-timeline-row" role="group" aria-label="Fault sequence stages S1 through S7">
                  {[1, 2, 3, 4, 5, 6, 7].map((idx) => (
                    <button
                      key={idx}
                      type="button"
                      className={`stage-pill-btn ${idx === 1 ? 'active' : ''}`}
                      data-stage={idx}
                    >
                      S{idx}
                    </button>
                  ))}
                </div>

                <div className="cd-slider-box">
                  <div className="cd-slider-head">
                    <span className="label-text">Sequence Scrubber</span>
                    <span id="sim-time-display" className="cd-slider-val">
                      T+0.0s // 35s
                    </span>
                  </div>
                  <div ref={scrubberWrapRef} className="rover-scrubber-wrap">
                    <div className="rover-scrubber-track" aria-hidden="true">
                      <div className="rover-scrubber-fill" />
                    </div>
                    <input
                      type="range"
                      id="sim-timeline-slider"
                      className="cd-range"
                      min="0"
                      max="35"
                      step="0.1"
                      defaultValue="0"
                      aria-label="Sequence scrubber timeline"
                    />
                  </div>
                </div>

                <div ref={transportRowRef} className="rover-transport-row" data-play-state="playing">
                  <div className="rover-transport-btns" role="group" aria-label="Sequence playback controls">
                    <button type="button" id="btn-step-prev" className="cd-mini-btn rover-step-btn" title="Previous stage">
                      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <polygon points="19 20 9 12 19 4 19 20" />
                        <line x1="5" y1="19" x2="5" y2="5" />
                      </svg>
                      <span>Prev</span>
                    </button>
                    <button type="button" id="btn-play-pause" className="cd-mini-btn active" title="Play or pause fault progression">
                      <span>Pause</span>
                    </button>
                    <button type="button" id="btn-step-next" className="cd-mini-btn rover-step-btn" title="Next stage">
                      <span>Next</span>
                      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <polygon points="5 4 15 12 5 20 5 4" />
                        <line x1="19" y1="5" x2="19" y2="19" />
                      </svg>
                    </button>
                    <button type="button" id="btn-reset-sim" className="cd-mini-btn rover-reset-btn" title="Reset fault sequence to T+0.0s">
                      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                        <path d="M3 3v5h5" />
                      </svg>
                      <span>Reset</span>
                    </button>
                  </div>

                  <div className="rover-transport-btns rover-speed-group" role="group" aria-label="Playback speed">
                    <button type="button" className="speed-btn" data-speed="0.5">
                      0.5x
                    </button>
                    <button type="button" className="speed-btn active" data-speed="1">
                      1x
                    </button>
                    <button type="button" className="speed-btn" data-speed="2">
                      2x
                    </button>
                  </div>
                </div>
              </div>

              <div className="cd-chart-card rover-telemetry-card">
                <div className="cd-section-head">
                  <span className="cd-section-title">Fault Telemetry Curve (0–35 s)</span>
                  <span className="cd-section-badge">LIVE TELEMETRY</span>
                </div>
                <div className="rover-chart-legend" aria-label="Telemetry graph series">
                  <span className="rover-legend-item">
                    <span className="rover-legend-swatch temp" aria-hidden="true" />
                    <span>PCU Temp (°C)</span>
                  </span>
                  <span className="rover-legend-item">
                    <span className="rover-legend-swatch bus" aria-hidden="true" />
                    <span>28V Bus (V)</span>
                  </span>
                </div>
                <div className="rover-chart-frame">
                  <svg
                    id="rover-chart-svg"
                    viewBox="0 0 316 112"
                    width="100%"
                    height="112"
                    aria-label="PCU temperature and 28V bus voltage telemetry graph"
                  />
                </div>
              </div>
            </div>

            <div className={`cd-tab-pane ${activeTab === 'bus' ? 'active' : ''}`}>
              <div className={`rover-bus-status-bar ${busStatus.isIsolated ? 'isolated' : 'energized'}`}>
                <div className="rover-bus-status-left">
                  <span className="rover-bus-led" aria-hidden="true" />
                  <div className="rover-bus-status-copy">
                    <span className="cd-kpi-label">Solid-State Contactor</span>
                    <span className="rover-bus-state-val">{busStatus.contactorText}</span>
                  </div>
                </div>
                <span className={`cd-trend-pill ${busStatus.stageBadgeTone}`}>
                  {busStatus.stageBadgeText}
                </span>
              </div>

              <div className="cd-kpi-row">
                <div className="cd-kpi-card rover-kpi-voltage">
                  <span className="cd-kpi-label">Bus Voltage</span>
                  <span className="cd-kpi-val rover-val-cyan">
                    <span id="val-bus-voltage">28.1</span> V
                  </span>
                  <span className="cd-kpi-sub">28V MIL-STD DC rail</span>
                </div>
                <div className="cd-kpi-card">
                  <span className="cd-kpi-label">Bus Current</span>
                  <span className="cd-kpi-val">
                    <span id="val-bus-current">14.2</span> A
                  </span>
                  <span className="cd-kpi-sub">Trip limit: 40.0 A</span>
                </div>
                <div className="cd-kpi-card">
                  <span className="cd-kpi-label">PCU Heatsink Temp</span>
                  <span className="cd-kpi-val">
                    <span id="val-pcu-temp" style={{ color: '#3fb984' }}>
                      24.5
                    </span>{' '}
                    C
                  </span>
                  <span className="cd-kpi-sub">Max safe: 110 C</span>
                </div>
                <div className="cd-kpi-card">
                  <span className="cd-kpi-label">Ambient Bay</span>
                  <span className="cd-kpi-val">0.38 g</span>
                  <span className="cd-kpi-sub">Natural convection</span>
                </div>
              </div>

              <div className="cd-chart-card">
                <div className="cd-section-head">
                  <span className="cd-section-title">Overcurrent Fault Isolation Physics</span>
                  <span className="cd-section-badge">0.38G WEB</span>
                </div>
                <p className="cd-section-hint">
                  At 0.38 g inside the Warm Electronics Box, dust insulation stalls passive radiator rejection (Stage 2–3). Dielectric breakdown on Q1 creates short-circuit arcs (Stage 4–5) until autonomous fault protection opens solid-state contactors at T+30 s.
                </p>
              </div>
            </div>

            <div className={`cd-tab-pane ${activeTab === 'inspector' ? 'active' : ''}`}>
              <div className="cd-control-card">
                <div className="cd-section-head">
                  <span className="cd-section-title">Select Avionics Module</span>
                  <span className="cd-section-badge rover-hw-badge">3D RAYCAST</span>
                </div>
                <div className="cd-chip-row rover-module-grid">
                  {ROVER_MODULES.map((mod, idx) => (
                    <button
                      key={mod.id}
                      type="button"
                      className={`component-select-pill ${idx === 0 ? 'active' : ''}`}
                      data-component={mod.id}
                    >
                      <span className="module-code-tag">{mod.code}</span>
                      <span>{mod.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="comp-inspector-card">
                <div className="cd-section-head">
                  <span id="comp-detail-name" className="cd-section-title">
                    Power Conditioning Unit (PCU)
                  </span>
                  <span id="comp-detail-status" className="status-tag tag-green">
                    NOMINAL
                  </span>
                </div>
                <table className="cd-data-table">
                  <tbody>
                    <tr>
                      <td>Surface Temp</td>
                      <td id="comp-detail-temp" className="mono-cell rover-cell-amber">
                        24.5 °C
                      </td>
                    </tr>
                    <tr>
                      <td>Rail Voltage</td>
                      <td id="comp-detail-volt" className="mono-cell rover-cell-cyan">
                        28.1 V
                      </td>
                    </tr>
                    <tr>
                      <td>Draw Current</td>
                      <td id="comp-detail-curr" className="mono-cell">
                        14.2 A
                      </td>
                    </tr>
                    <tr>
                      <td>Health Margin</td>
                      <td id="comp-detail-health" className="mono-cell">
                        100%
                      </td>
                    </tr>
                  </tbody>
                </table>
                <p id="comp-detail-role" className="cd-section-hint">
                  Primary 28V power regulation, battery charge management, and secondary DC-DC distribution.
                </p>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
