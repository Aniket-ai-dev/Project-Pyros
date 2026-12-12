'use client';

import React, { useCallback, useEffect, useRef } from 'react';
import SimulationTopBar from '../layout/SimulationTopBar';
import EvidenceHandoffBanner from '../layout/EvidenceHandoffBanner';
import {
  EvidenceSimulationHandoff,
  mapEvidenceFuelToCombustionLab,
} from '@/lib/evidenceSimulationBridge';
import { AeroFireApp } from '../../main.js';
import '../combustion/combustion-terminal.css';

interface CombustionLabViewProps {
  fontClassName?: string;
}

interface AuditModalLike {
  open: () => Promise<void> | void;
  close?: () => void;
  destroy?: () => void;
}

const PHYSICS_SHORTCUTS = [
  { keys: ['1', '–', '6'], action: 'Switch gravity regime preset' },
  { keys: ['Drag'], action: 'Orbit burner apparatus' },
  { keys: ['Scroll'], action: 'Zoom chamber viewport' },
  { keys: ['H'], action: 'Toggle shortcuts panel' },
];

const CONTROL_SLIDER_IDS = [
  'slider-gravity',
  'slider-oxygen',
  'slider-ambientTemp',
  'slider-windX',
  'slider-fuelRate',
  'slider-fuelVel',
  'slider-vorticity',
  'slider-brightness',
  'slider-smoke',
  'slider-steps',
  'slider-sliceZ',
] as const;

const OBSERVED_READOUT_IDS = [
  'val-gravity',
  'val-oxygen',
  'val-ambientTemp',
  'val-windX',
  'val-fuelRate',
  'val-fuelVel',
  'val-vorticity',
  'val-brightness',
  'val-smoke',
  'val-steps',
  'val-sliceZ',
] as const;

export default function CombustionLabView({ fontClassName = '' }: CombustionLabViewProps) {
  const appRef = useRef<AeroFireApp | null>(null);

  const handleApplyHandoff = useCallback(
    (mode: 'experimental' | 'habitat', handoff: EvidenceSimulationHandoff) => {
      const app = appRef.current as any;
      if (!app?.config) return;
      const rec = handoff.source_record;
      const hab = handoff.habitat_scenario;
      const useExp = mode === 'experimental' && rec && rec.oxygen_pct !== null;
      const targetG = useExp ? rec!.gravity_g ?? 0.0 : hab.gravity_g;
      const targetO2 = useExp ? rec!.oxygen_pct! : hab.o2_pct;
      const airflowCmS = useExp ? rec!.airflow_cm_s : hab.airflow_cm_s;

      app.config.gravity = Number((targetG * 9.81).toFixed(3));
      app.config.ambientOxygen = Math.max(0.05, Math.min(1.0, targetO2 / 100.0));
      if (airflowCmS !== null && airflowCmS !== undefined) {
        app.config.windX = Math.max(-1.0, Math.min(1.0, airflowCmS / 100.0));
      }
      if (useExp && rec) {
        const mapped = mapEvidenceFuelToCombustionLab(rec.fuel);
        app.config.fuelType = mapped.fuelType;
        app.config.burnerShape = mapped.burnerShape;
      }
      app.controlsUI?.syncAllUI?.();
      app.triggerSpark?.();
    },
    [],
  );

  useEffect(() => {
    const app = new AeroFireApp();
    appRef.current = app;
    return () => {
      app.destroy();
      appRef.current = null;
    };
  }, []);

  // Wire NASA Criteria Compliance Audit modal to #btn-criteria-audit (matching other environments)
  useEffect(() => {
    let mounted = true;
    let auditInstance: AuditModalLike | null = null;
    let loadingAudit: Promise<AuditModalLike | null> | null = null;

    const btnAudit = document.getElementById('btn-criteria-audit');
    if (!btnAudit) return;

    const ensureAuditModal = async () => {
      if (auditInstance) return auditInstance;
      if (!loadingAudit) {
        loadingAudit = (async () => {
          const [{ NASADataService }, { CriteriaAuditModal }] = await Promise.all([
            import('../../services/NASADataService.js'),
            import('../../ui/CriteriaAuditModal.js'),
          ]);
          if (!mounted) return null;
          const dataService = new NASADataService();
          auditInstance = new CriteriaAuditModal(dataService);
          return auditInstance;
        })();
      }
      return loadingAudit;
    };

    const handleAuditClick = async () => {
      const modal = await ensureAuditModal();
      if (!mounted || !modal) return;

      // Propagate Next.js terminal font variables onto portal modal root before opening
      const modalEl = document.getElementById('criteria-audit-modal');
      if (modalEl && fontClassName) {
        fontClassName
          .split(/\s+/)
          .filter(Boolean)
          .forEach((cls) => modalEl.classList.add(cls));
      }

      await modal.open();
    };

    btnAudit.addEventListener('click', handleAuditClick);

    return () => {
      mounted = false;
      btnAudit.removeEventListener('click', handleAuditClick);
      try {
        auditInstance?.destroy?.();
      } catch {
        // Ignore cleanup errors on route navigation
      }
      document.getElementById('criteria-audit-modal')?.remove();
    };
  }, [fontClassName]);

  // Presentation-only synchronization: slider track fills, gravity preset highlighting,
  // apparatus pill sync with #select-burner, and dock pointer/wheel isolation.
  useEffect(() => {
    const controlsRoot = document.getElementById('controls-panel');
    if (!controlsRoot) return;

    const syncSliderTrack = (el: HTMLInputElement | null) => {
      if (!el) return;
      const min = parseFloat(el.min || '0');
      const max = parseFloat(el.max || '100');
      const val = parseFloat(el.value || '0');
      const span = max - min;
      const pct = span > 0 ? Math.min(100, Math.max(0, ((val - min) / span) * 100)) : 0;
      el.style.setProperty('--slider-pct', `${pct.toFixed(2)}%`);
    };

    const syncGravityPresets = () => {
      const gravSlider = document.getElementById('slider-gravity') as HTMLInputElement | null;
      if (!gravSlider) return;
      const gVal = parseFloat(gravSlider.value);
      if (Number.isNaN(gVal)) return;

      controlsRoot.querySelectorAll<HTMLButtonElement>('.mini-btn').forEach((btn) => {
        const presetG = parseFloat(btn.dataset.g || '');
        const isMatch = !Number.isNaN(presetG) && Math.abs(presetG - gVal) < 0.05;
        btn.classList.toggle('active', isMatch);
        btn.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
      });
    };

    const syncApparatusPills = (shapeOverride?: string) => {
      const burnerSelect = document.getElementById('select-burner') as HTMLSelectElement | null;
      const activeShape = shapeOverride || burnerSelect?.value;
      if (!activeShape) return;

      document.querySelectorAll<HTMLButtonElement>('.apparatus-pill-btn').forEach((btn) => {
        const isMatch = btn.dataset.shape === activeShape;
        btn.classList.toggle('active', isMatch);
        btn.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
      });
    };

    const syncAllPresentation = () => {
      CONTROL_SLIDER_IDS.forEach((id) => {
        syncSliderTrack(document.getElementById(id) as HTMLInputElement | null);
      });
      syncGravityPresets();
      syncApparatusPills();
    };

    // Controls.js initializes inside async AeroFireApp.init(), so wait until controls exist if needed
    let boundCleanup: (() => void) | null = null;
    let initObserver: MutationObserver | null = null;

    const attachListeners = () => {
      if (boundCleanup) return;
      if (!document.getElementById('slider-gravity')) return;

      syncAllPresentation();

      const onControlInput = (e: Event) => {
        const target = e.target as HTMLElement | null;
        if (!target) return;
        if (target instanceof HTMLInputElement && target.type === 'range') {
          syncSliderTrack(target);
          if (target.id === 'slider-gravity') {
            syncGravityPresets();
          }
        }
      };

      const onControlChange = (e: Event) => {
        const target = e.target as HTMLElement | null;
        if (!target) return;
        if (target instanceof HTMLInputElement && target.type === 'range') {
          syncSliderTrack(target);
          if (target.id === 'slider-gravity') {
            syncGravityPresets();
          }
        } else if (target instanceof HTMLSelectElement && target.id === 'select-burner') {
          syncApparatusPills(target.value);
        }
      };

      const onPresetClick = (e: Event) => {
        const target = (e.target as HTMLElement | null)?.closest('.mini-btn');
        if (target) {
          requestAnimationFrame(() => {
            syncSliderTrack(document.getElementById('slider-gravity') as HTMLInputElement | null);
            syncGravityPresets();
          });
        }
      };

      controlsRoot.addEventListener('input', onControlInput);
      controlsRoot.addEventListener('change', onControlChange);
      controlsRoot.addEventListener('click', onPresetClick);

      const apparatusBtns = Array.from(
        document.querySelectorAll<HTMLButtonElement>('.apparatus-pill-btn')
      );
      const onApparatusClick = () => {
        requestAnimationFrame(syncAllPresentation);
      };
      apparatusBtns.forEach((btn) => btn.addEventListener('click', onApparatusClick));

      // Observe #val-* readouts updated externally by Controls.js syncAllUI() (e.g. keys 1-6, apparatus switch)
      const readoutObserver = new MutationObserver(() => {
        syncAllPresentation();
      });
      OBSERVED_READOUT_IDS.forEach((id) => {
        const node = document.getElementById(id);
        if (node) {
          readoutObserver.observe(node, {
            childList: true,
            characterData: true,
            subtree: true,
          });
        }
      });

      boundCleanup = () => {
        controlsRoot.removeEventListener('input', onControlInput);
        controlsRoot.removeEventListener('change', onControlChange);
        controlsRoot.removeEventListener('click', onPresetClick);
        apparatusBtns.forEach((btn) => btn.removeEventListener('click', onApparatusClick));
        readoutObserver.disconnect();
      };
    };

    attachListeners();
    if (!boundCleanup) {
      initObserver = new MutationObserver(() => {
        attachListeners();
        if (boundCleanup && initObserver) {
          initObserver.disconnect();
          initObserver = null;
        }
      });
      initObserver.observe(controlsRoot, { childList: true });
    }

    // Isolate dock wheel/pointer/touch events from window & keep mobile (<840px) drawers mutually exclusive on resize
    const leftDock = document.getElementById('left-dock-container');
    const rightDock = document.getElementById('right-dock-container');
    const btnTelemetry = document.getElementById('btn-toggle-telemetry');
    const docks = [leftDock, rightDock].filter((d): d is HTMLElement => Boolean(d));

    const stopProp = (e: Event) => e.stopPropagation();
    docks.forEach((dock) => {
      dock.addEventListener('wheel', stopProp, { passive: true });
      dock.addEventListener('pointerdown', stopProp);
      dock.addEventListener('touchmove', stopProp, { passive: true });
    });

    const enforceMobileMutualExclusion = () => {
      if (window.innerWidth < 840 && leftDock && rightDock) {
        const leftOpen = !leftDock.classList.contains('collapsed');
        const rightOpen = !rightDock.classList.contains('collapsed');
        if (leftOpen && rightOpen) {
          leftDock.classList.add('collapsed');
          btnTelemetry?.classList.remove('active');
        }
      }
    };
    window.addEventListener('resize', enforceMobileMutualExclusion);

    return () => {
      if (initObserver) initObserver.disconnect();
      if (boundCleanup) boundCleanup();
      docks.forEach((dock) => {
        dock.removeEventListener('wheel', stopProp);
        dock.removeEventListener('pointerdown', stopProp);
        dock.removeEventListener('touchmove', stopProp);
      });
      window.removeEventListener('resize', enforceMobileMutualExclusion);
    };
  }, []);

  return (
    <div className={`sim-viewport-page pyros-combustion-terminal ${fontClassName}`.trim()}>
      <SimulationTopBar
        activeRoute="combustion"
        envCode="GPU-CFD"
        shortcuts={PHYSICS_SHORTCUTS}
        variant="terminal"
        showAuditBtn
        showGuideBtn={false}
        showCombustionDockToggles
        showHudToggleBtn={false}
        showResetCamBtn
        showResetLabel
        showControlsBtn={false}
        showFullscreenBtn
        showFullscreenLabel
      />

      {/* Fullscreen Volumetric Solver Canvas */}
      <canvas id="canvas-3d" className="sim-canvas" />

      {/* Left HUD: Live Combustion Telemetry Console */}
      <aside id="left-dock-container" className="dock-container dock-left" aria-label="Live combustion telemetry console">
        <div className="telemetry-hud">
          <span className="hud-terminal-notch" aria-hidden="true" />
          <div id="telemetry-hud" />

          <div className="slice-section">
            <div className="cd-section-head">
              <span className="cd-section-title">2D Axial Cross-Section</span>
              <span className="cd-section-badge">REAL-TIME SLICE</span>
            </div>
            <div className="slice-canvas-frame">
              <canvas id="canvas-slice" width="290" height="220" />
            </div>
            <div className="slice-diag-footer">
              <span>GRID 64×96×64</span>
              <span>HOVER FOR VOXEL PROBE</span>
            </div>
          </div>

          <div className="dimensionless-section roper-section">
            <div className="cd-section-head">
              <span className="cd-section-title">Multi-Gravity Roper Comparison</span>
              <span className="cd-section-badge">0g – 3g</span>
            </div>
            <div className="roper-chart-frame">
              <svg
                id="roper-lab-svg"
                viewBox="0 0 284 114"
                width="100%"
                height="114"
                aria-label="Multi-gravity flame scaling comparison chart"
              />
            </div>
          </div>
        </div>
      </aside>

      {/* Right HUD: Combustion Solver Control Terminal */}
      <aside id="right-dock-container" className="dock-container dock-right" aria-label="Combustion solver control terminal">
        <div className="controls-panel">
          <span className="hud-terminal-notch hud-terminal-notch--amber" aria-hidden="true" />
          <div className="panel-header">
            <h2>Solver Parameters</h2>
            <span className="cd-section-badge">64x64x64 CFD</span>
          </div>

          <div className="apparatus-selector-group">
            <div className="apparatus-head-row">
              <span className="apparatus-kicker">Burner Geometry</span>
              <span className="apparatus-sub">3D Apparatus</span>
            </div>
            <div className="cd-chip-row apparatus-chip-row" role="group" aria-label="Burner geometry selector">
              <button type="button" className="apparatus-pill-btn active" data-shape="candle" aria-pressed="true">
                Candle
              </button>
              <button type="button" className="apparatus-pill-btn" data-shape="circle" aria-pressed="false">
                Cylindrical
              </button>
              <button type="button" className="apparatus-pill-btn" data-shape="droplet" aria-pressed="false">
                Droplet
              </button>
            </div>
          </div>

          <div id="controls-panel" />
        </div>
      </aside>

      <EvidenceHandoffBanner simulator="combustion" onApply={handleApplyHandoff} />

      {/* Physics Reference Guide Modal */}
      <div
        id="physics-guide-modal"
        className="modal-overlay"
        role="dialog"
        aria-modal="true"
        aria-label="Combustion Physics Reference"
      >
        <div className="modal-box" style={{ maxWidth: 680 }}>
          <div className="modal-header">
            <div className="guide-header-copy">
              <span className="guide-kicker">NASA GLENN // MULTI-GRAVITY CFD REFERENCE DOSSIER</span>
              <h2>Multi-Gravity Combustion Physics Guide</h2>
            </div>
            <button type="button" id="btn-close-guide" className="nasa-modal-close" aria-label="Close modal">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
          <div className="modal-body-scroll" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="cd-chart-card">
              <span className="cd-section-title">Grashof (Gr) &amp; Rayleigh (Ra) Numbers</span>
              <div className="guide-formula-strip">Gr = g · β · ΔT · L³ / ν² &nbsp;|&nbsp; Ra = Gr · Pr</div>
              <p className="cd-section-hint">
                Compares buoyant thermal lift to viscous damping. In Earth gravity (9.81 m/s²), high Gr drives an elongated teardrop plume. In ISS microgravity (0.00 g), Gr vanishes and molecular diffusion creates a cool, quasi-spherical flame.
              </p>
            </div>
            <div className="cd-chart-card">
              <span className="cd-section-title">Froude (Fr) &amp; Péclet (Pe) Numbers</span>
              <div className="guide-formula-strip">Fr = u² / (g · L) &nbsp;|&nbsp; Pe = u · L / α</div>
              <p className="cd-section-hint">
                Fr weighs forced injection inertia against gravity, while Pe measures advective heat transport vs thermal diffusivity.
              </p>
            </div>
            <div className="cd-chart-card">
              <span className="cd-section-title">Gravity Regime Keyboard Shortcuts</span>
              <div className="guide-kbd-grid">
                <div className="guide-kbd-item"><kbd>1</kbd><span>0.0g (ISS)</span></div>
                <div className="guide-kbd-item"><kbd>2</kbd><span>0.165g (Moon)</span></div>
                <div className="guide-kbd-item"><kbd>3</kbd><span>0.38g (Mars)</span></div>
                <div className="guide-kbd-item"><kbd>4</kbd><span>1.0g (Earth)</span></div>
                <div className="guide-kbd-item"><kbd>5</kbd><span>2.5g (Hyper)</span></div>
                <div className="guide-kbd-item"><kbd>6</kbd><span>-1.0g (Inverted)</span></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
