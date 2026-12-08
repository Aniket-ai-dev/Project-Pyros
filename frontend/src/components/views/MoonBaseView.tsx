'use client';

import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import SimulationTopBar from '../layout/SimulationTopBar';
import EvidenceHandoffBanner from '../layout/EvidenceHandoffBanner';
import type { EvidenceSimulationHandoff } from '@/lib/evidenceSimulationBridge';
import { atmToKpa } from '@/lib/oxygenEvidenceMap';
import { MoonBaseApp } from '../../moon/moonMain.js';
import '../moon/moon-terminal.css';

interface MoonBaseViewProps {
  fontClassName?: string;
}

const MOON_SHORTCUTS = [
  { keys: ['W', 'A', 'S', 'D'], action: 'Traverse lunar crater' },
  { keys: ['Space', 'Shift'], action: 'Adjust camera altitude' },
  { keys: ['Drag'], action: 'Orbit Ice Home base' },
  { keys: ['Scroll'], action: 'Zoom camera' },
];

const MOON_VIEWPOINTS = [
  { id: 'panorama', label: 'Panorama' },
  { id: 'habitat', label: 'NASA HDU Habitat' },
  { id: 'power', label: 'SOLA Power Grid' },
  { id: 'combustion', label: 'LUCI Chamber' },
] as const;

const MOON_MODES = [
  { id: 'normal', label: 'Nominal' },
  { id: 'power', label: 'Peak Solar' },
  { id: 'lifesupport', label: 'Life Support' },
  { id: 'thermal', label: 'Thermal Loop' },
  { id: 'emergency', label: 'Emergency' },
] as const;

type MoonTab = 'grid' | 'eclss' | 'luci';
type ModeTone = 'nominal' | 'amber' | 'critical';

interface LiveMoonSnapshot {
  modeLabel: string;
  modeTone: ModeTone;
  isThermalMode: boolean;
  solarKw: string;
  loadKw: string;
  batteryPct: string;
  iceTemp: string;
  o2Kpa: string;
  isChamberVented: boolean;
}

function getModeTone(label: string): ModeTone {
  const upper = label.trim().toUpperCase();
  if (upper === 'EMERGENCY') return 'critical';
  if (upper === 'PEAK SOLAR' || upper === 'THERMAL LOOP') return 'amber';
  return 'nominal';
}

/* Memoized static shell blocks for DOM nodes imperatively mutated by moonMain.js
   so React tab switches or live snapshots never overwrite imperative state. */

const MoonChamberWidget = memo(function MoonChamberWidget() {
  return (
    <div className="floating-env-widget" role="region" aria-label="LUCI Reduced-G Chamber control">
      <div className="chamber-panel-head">
        <div className="chamber-title-row">
          <span className="cd-kpi-label">LUCI Reduced-G Chamber</span>
          <span className="chamber-rig-tag">CIR-L RIG</span>
        </div>
        <div id="chamber-status-badge" className="chamber-status-badge sealed">
          <span className="status-dot online" />
          <span id="chamber-status-text">SEALED (21% O2 // 101.3 kPa)</span>
        </div>
      </div>
      <button type="button" id="btn-vent-chamber" className="chamber-vent-btn">
        <span id="btn-vent-label">Vent Chamber to Lunar Vacuum</span>
      </button>
    </div>
  );
});

const MoonViewpointStrip = memo(function MoonViewpointStrip() {
  return (
    <div className="viewpoint-strip" role="toolbar" aria-label="Lunar base viewpoints">
      {MOON_VIEWPOINTS.map((vp, idx) => (
        <button
          key={vp.id}
          type="button"
          className={`viewpoint-btn ${idx === 0 ? 'active' : ''}`}
          data-view={vp.id}
        >
          <span className="viewpoint-dot" aria-hidden="true" />
          <span>{vp.label}</span>
        </button>
      ))}
    </div>
  );
});

const MoonPanelHeader = memo(function MoonPanelHeader() {
  return (
    <div className="hud-panel-header">
      <div className="hud-panel-title-wrap">
        <span className="hud-panel-title">Shackleton Lunar Ice Home</span>
        <div className="hud-panel-subrow">
          <span id="moon-mode-badge" className="hud-pill online">
            NOMINAL
          </span>
          <span className="moon-facility-tag">SOUTH POLE // 89.9°S</span>
        </div>
      </div>
      <button
        type="button"
        id="btn-collapse-hud"
        className="hud-collapse-btn"
        title="Collapse HUD"
        aria-label="Collapse HUD"
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polyline points="15 18 9 12 15 6" />
        </svg>
      </button>
    </div>
  );
});

const MoonPowerGridStaticShell = memo(function MoonPowerGridStaticShell() {
  return (
    <>
      <div className="cd-control-card">
        <div className="cd-section-head">
          <span className="cd-section-title">Habitat Simulation Mode</span>
          <span className="cd-section-badge">3D SCENE SYNC</span>
        </div>
        <div className="cd-chip-row moon-mode-grid" role="group" aria-label="Habitat simulation operating modes">
          {MOON_MODES.map((m, idx) => (
            <button
              key={m.id}
              type="button"
              className={`cd-mini-btn moon-mode-btn ${idx === 0 ? 'active' : ''}`}
              data-mode={m.id}
            >
              <span className="moon-mode-dot" aria-hidden="true" />
              <span>{m.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="cd-kpi-row">
        <div className="cd-kpi-card moon-kpi-solar">
          <div className="cd-kpi-top">
            <span className="cd-kpi-label">Solar Array Gen</span>
            <span className="moon-hw-tag">SOLA</span>
          </div>
          <span id="moon-solar-kw" className="cd-kpi-val moon-val-amber">
            14.8 kW
          </span>
          <span className="cd-kpi-sub">SOLA rim illumination</span>
        </div>

        <div className="cd-kpi-card moon-kpi-draw">
          <div className="cd-kpi-top">
            <span className="cd-kpi-label">Habitat Draw</span>
            <span className="moon-hw-tag">BUS</span>
          </div>
          <span id="moon-load-kw" className="cd-kpi-val moon-val-cream">
            8.4 kW
          </span>
          <span className="cd-kpi-sub">Net surplus routing</span>
        </div>

        <div className="cd-kpi-card moon-kpi-rfc">
          <div className="cd-kpi-top">
            <span className="cd-kpi-label">Regenerative FC</span>
            <span className="moon-hw-tag">RFC</span>
          </div>
          <span id="moon-battery-pct" className="cd-kpi-val moon-val-green">
            94%
          </span>
          <span className="cd-kpi-sub">H2 / O2 storage reserve</span>
        </div>

        <div className="cd-kpi-card moon-kpi-ice">
          <div className="cd-kpi-top">
            <span className="cd-kpi-label">Ice Shield Temp</span>
            <span className="moon-hw-tag">CRYO</span>
          </div>
          <span id="moon-ice-temp" className="cd-kpi-val moon-val-ice">
            -22.4 C
          </span>
          <span className="cd-kpi-sub">Water-ice membrane</span>
        </div>
      </div>
    </>
  );
});

const MoonEclssO2Row = memo(function MoonEclssO2Row() {
  return (
    <tr>
      <td>Habitat internal O2 pressure</td>
      <td id="moon-o2-kpa" className="mono-cell">
        21.3 kPa (21%)
      </td>
    </tr>
  );
});

export default function MoonBaseView({ fontClassName = '' }: MoonBaseViewProps) {
  const appRef = useRef<MoonBaseApp | null>(null);
  const [activeTab, setActiveTab] = useState<MoonTab>('grid');
  const [live, setLive] = useState<LiveMoonSnapshot>({
    modeLabel: 'NOMINAL',
    modeTone: 'nominal',
    isThermalMode: false,
    solarKw: '14.8 kW',
    loadKw: '8.4 kW',
    batteryPct: '94%',
    iceTemp: '-22.4 C',
    o2Kpa: '21.3 kPa (21%)',
    isChamberVented: false,
  });

  const handleApplyHandoff = useCallback(
    (mode: 'experimental' | 'habitat', handoff: EvidenceSimulationHandoff) => {
      const app = appRef.current as any;
      const rec = handoff.source_record;
      const hab = handoff.habitat_scenario;
      const useExp = mode === 'experimental' && rec && rec.oxygen_pct !== null && rec.pressure_atm !== null;
      const o2 = useExp ? rec!.oxygen_pct! : hab.o2_pct;
      const atm = useExp ? rec!.pressure_atm! : hab.pressure_atm;
      const kpa = atmToKpa(atm);
      const po2Kpa = (kpa * o2) / 100.0;

      app?.moonScene?.setSimulationMode?.('combustibility');
      const o2El = document.getElementById('moon-o2-kpa');
      if (o2El) {
        o2El.textContent = `${po2Kpa.toFixed(1)} kPa (${o2.toFixed(0)}% O2)`;
      }
      const badgeEl = document.getElementById('chamber-status-badge');
      const statusTextEl = document.getElementById('chamber-status-text');
      if (o2 < 12 || atm < 0.2) {
        app?.moonScene?.extinguishFlame?.();
        badgeEl?.classList.remove('sealed');
        badgeEl?.classList.add('vented');
        if (statusTextEl) statusTextEl.textContent = `HYPOXIC / VENTED (${o2.toFixed(1)}% O2 // ${kpa.toFixed(1)} kPa)`;
      } else {
        app?.moonScene?.reigniteFlame?.();
        badgeEl?.classList.remove('vented');
        badgeEl?.classList.add('sealed');
        if (statusTextEl) statusTextEl.textContent = `PRESSURIZED (${o2.toFixed(1)}% O2 // ${kpa.toFixed(1)} kPa)`;
      }
    },
    [],
  );

  useEffect(() => {
    const app = new MoonBaseApp();
    appRef.current = app;

    const badgeEl = document.getElementById('moon-mode-badge');
    const chamberEl = document.getElementById('chamber-status-badge');
    const solarEl = document.getElementById('moon-solar-kw');
    const loadEl = document.getElementById('moon-load-kw');
    const battEl = document.getElementById('moon-battery-pct');
    const iceEl = document.getElementById('moon-ice-temp');
    const o2El = document.getElementById('moon-o2-kpa');

    const syncReadOnlySnapshot = () => {
      const modeLabel = (badgeEl?.textContent || 'NOMINAL').trim();
      const next: LiveMoonSnapshot = {
        modeLabel,
        modeTone: getModeTone(modeLabel),
        isThermalMode: modeLabel.toUpperCase() === 'THERMAL LOOP',
        solarKw: (solarEl?.textContent || '14.8 kW').trim(),
        loadKw: (loadEl?.textContent || '8.4 kW').trim(),
        batteryPct: (battEl?.textContent || '94%').trim(),
        iceTemp: (iceEl?.textContent || '-22.4 C').trim(),
        o2Kpa: (o2El?.textContent || '21.3 kPa (21%)').trim(),
        isChamberVented: chamberEl ? chamberEl.classList.contains('vented') : false,
      };

      setLive((prev) => {
        if (
          prev.modeLabel === next.modeLabel &&
          prev.modeTone === next.modeTone &&
          prev.isThermalMode === next.isThermalMode &&
          prev.solarKw === next.solarKw &&
          prev.loadKw === next.loadKw &&
          prev.batteryPct === next.batteryPct &&
          prev.iceTemp === next.iceTemp &&
          prev.o2Kpa === next.o2Kpa &&
          prev.isChamberVented === next.isChamberVented
        ) {
          return prev;
        }
        return next;
      });
    };

    syncReadOnlySnapshot();

    const observer = new MutationObserver(syncReadOnlySnapshot);
    [badgeEl, solarEl, loadEl, battEl, iceEl, o2El].forEach((node) => {
      if (node) {
        observer.observe(node, {
          childList: true,
          characterData: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['class'],
        });
      }
    });
    if (chamberEl) {
      observer.observe(chamberEl, {
        attributes: true,
        attributeFilter: ['class'],
      });
    }

    return () => {
      observer.disconnect();
      app.destroy();
      appRef.current = null;
    };
  }, []);

  return (
    <div className={`sim-viewport-page pyros-moon-terminal ${fontClassName}`.trim()}>
      <SimulationTopBar
        activeRoute="moon"
        envCode="LUNA-0.17G"
        shortcuts={MOON_SHORTCUTS}
        variant="terminal"
        showAuditBtn
        showHudToggleBtn
        showResetCamBtn
        showResetLabel
        showFullscreenBtn
        showFullscreenLabel
      />

      {/* Interactive WebGL Canvas (pointer-events enabled for OrbitControls) */}
      <canvas id="canvas-moon" className="sim-canvas" style={{ pointerEvents: 'auto' }} />

      <EvidenceHandoffBanner simulator="moon" onApply={handleApplyHandoff} />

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
        <span>Open Lunar HUD</span>
      </button>

      {/* External LUCI Vacuum Chamber Control */}
      <MoonChamberWidget />

      {/* Bottom Camera Viewpoint Strip */}
      <MoonViewpointStrip />

      {/* Left Collapsible Lunar Habitat Operations Console */}
      <aside id="hud-moon-panel" className="hud-panel-unified">
        <span className="hud-terminal-notch" aria-hidden="true" />
        <MoonPanelHeader />

        <div className="cd-tabs-header" role="tablist" aria-label="Lunar operations sections">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'grid'}
            className={`cd-tab-btn ${activeTab === 'grid' ? 'active' : ''}`}
            onClick={() => setActiveTab('grid')}
          >
            Power Grid
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'eclss'}
            className={`cd-tab-btn ${activeTab === 'eclss' ? 'active' : ''}`}
            onClick={() => setActiveTab('eclss')}
          >
            ECLSS &amp; Ice
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'luci'}
            className={`cd-tab-btn ${activeTab === 'luci' ? 'active' : ''}`}
            onClick={() => setActiveTab('luci')}
          >
            LUCI Physics
          </button>
        </div>

        <div className="cd-tabs-body">
          {/* Keep all three panes mounted so moonMain mode switchers update telemetry regardless of active tab */}
          <div className={`cd-tab-pane ${activeTab === 'grid' ? 'active' : ''}`} role="tabpanel" aria-hidden={activeTab !== 'grid'}>
            <MoonPowerGridStaticShell />

            <div className="cd-chart-card moon-env-card">
              <div className="cd-section-head">
                <span className="cd-section-title">Lunar South Pole Environment</span>
                <span className="cd-section-badge moon-badge-silver">CRATER RIM</span>
              </div>
              <table className="cd-data-table">
                <tbody>
                  <tr>
                    <td>Surface gravity</td>
                    <td className="mono-cell moon-cell-ice">1.62 m/s2 (0.165 g)</td>
                  </tr>
                  <tr>
                    <td>Ambient exosphere pressure</td>
                    <td className="mono-cell moon-cell-silver">3.0 x 10^-10 Pa</td>
                  </tr>
                  <tr>
                    <td>Sunlight availability (crater rim)</td>
                    <td className="mono-cell moon-cell-amber">86% annual</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className={`cd-tab-pane ${activeTab === 'eclss' ? 'active' : ''}`} role="tabpanel" aria-hidden={activeTab !== 'eclss'}>
            <div className={`moon-sync-strip tone-${live.modeTone}`}>
              <span>ECLSS &amp; ICE SHIELD STATE</span>
              <span>{live.modeLabel}</span>
            </div>

            <div className="cd-kpi-row">
              <div className={`cd-kpi-card moon-kpi-o2 tone-${live.modeTone}`}>
                <div className="cd-kpi-top">
                  <span className="cd-kpi-label">Cabin O2 Pressure</span>
                  <span className="moon-hw-tag">ECLSS</span>
                </div>
                <span className={`cd-kpi-val moon-kpi-val-sm tone-${live.modeTone}`}>
                  {live.o2Kpa}
                </span>
                <span className="cd-kpi-sub">Total cabin: 101.3 kPa</span>
              </div>

              <div className={`cd-kpi-card moon-kpi-ice ${live.isThermalMode ? 'warn-thermal' : ''}`}>
                <div className="cd-kpi-top">
                  <span className="cd-kpi-label">Water-Ice Shield</span>
                  <span className="moon-hw-tag">THERM</span>
                </div>
                <span className={`cd-kpi-val ${live.isThermalMode ? 'moon-val-amber' : 'moon-val-ice'}`}>
                  {live.iceTemp}
                </span>
                <span className="cd-kpi-sub">1.20 m frozen matrix</span>
              </div>
            </div>

            <div className="cd-chart-card moon-ice-card" data-mode-tone={live.modeTone}>
              <div className="cd-section-head">
                <span className="cd-section-title">Radiation Shielding &amp; ECLSS</span>
                <span className="cd-section-badge moon-badge-ice">ICE SHELL</span>
              </div>
              <table className="cd-data-table">
                <tbody>
                  <MoonEclssO2Row />
                  <tr>
                    <td>Total cabin pressure</td>
                    <td className="mono-cell">101.3 kPa (Nominal)</td>
                  </tr>
                  <tr>
                    <td>Water-ice shell thickness</td>
                    <td className="mono-cell moon-cell-ice">1.20 m frozen matrix</td>
                  </tr>
                  <tr>
                    <td>GCR dose attenuation</td>
                    <td className="mono-cell moon-cell-green">-48% vs aluminum</td>
                  </tr>
                </tbody>
              </table>
              <div className="moon-ice-note">
                <p className="cd-section-hint">
                  Hydrogen-rich water ice encapsulated in Vectran bladder pockets suppresses secondary neutron spallation from galactic cosmic rays and solar particle events while passively regulating thermal mass.
                </p>
              </div>
            </div>

            <div className="cd-chart-card">
              <div className="cd-section-head">
                <span className="cd-section-title">Resource &amp; Power Bus Sync</span>
                <span className="cd-section-badge moon-badge-silver">LIVE MODE</span>
              </div>
              <table className="cd-data-table">
                <tbody>
                  <tr>
                    <td>Regenerative FC reserve</td>
                    <td className="mono-cell moon-cell-green">{live.batteryPct}</td>
                  </tr>
                  <tr>
                    <td>Habitat electrical load</td>
                    <td className="mono-cell">{live.loadKw}</td>
                  </tr>
                  <tr>
                    <td>Solar array output</td>
                    <td className="mono-cell moon-cell-amber">{live.solarKw}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className={`cd-tab-pane ${activeTab === 'luci' ? 'active' : ''}`} role="tabpanel" aria-hidden={activeTab !== 'luci'}>
            <div className={`moon-sync-strip ${live.isChamberVented ? 'tone-amber' : 'tone-nominal'}`}>
              <span>LUCI TEST CELL LINK</span>
              <span>
                {live.isChamberVented ? 'VENTED // 0% O2 VACUUM' : 'SEALED // 21% O2 (101.3 kPa)'}
              </span>
            </div>

            <div className="cd-kpi-row">
              <div className="cd-kpi-card moon-kpi-ice">
                <div className="cd-kpi-top">
                  <span className="cd-kpi-label">Buoyancy Ratio</span>
                  <span className="moon-hw-tag">g / g0</span>
                </div>
                <span className="cd-kpi-val moon-val-ice">0.165x</span>
                <span className="cd-kpi-sub">Earth gravity reference</span>
              </div>

              <div className="cd-kpi-card moon-kpi-solar">
                <div className="cd-kpi-top">
                  <span className="cd-kpi-label">Convection Flow</span>
                  <span className="moon-hw-tag">PLUME</span>
                </div>
                <span className="cd-kpi-val moon-val-amber">0.11 m/s</span>
                <span className="cd-kpi-sub">0.41x Earth velocity</span>
              </div>
            </div>

            <div className="cd-chart-card moon-physics-card">
              <div className="cd-section-head">
                <span className="cd-section-title">Lunar Combustion Investigation</span>
                <span className="cd-section-badge moon-badge-ice">0.165 G</span>
              </div>
              <table className="cd-data-table">
                <tbody>
                  <tr>
                    <td>Buoyancy ratio (g/g0)</td>
                    <td className="mono-cell moon-cell-ice">0.165x Earth</td>
                  </tr>
                  <tr>
                    <td>Natural convection velocity</td>
                    <td className="mono-cell moon-cell-amber">0.11 m/s (0.41x Earth)</td>
                  </tr>
                  <tr>
                    <td>Exploration atmosphere target</td>
                    <td className="mono-cell">34% O2 / 56.5 kPa</td>
                  </tr>
                  <tr>
                    <td>Surface gravity</td>
                    <td className="mono-cell moon-cell-silver">1.62 m/s2 (0.165 g)</td>
                  </tr>
                  <tr>
                    <td>Ambient exosphere vacuum</td>
                    <td className="mono-cell moon-cell-silver">3.0 x 10^-10 Pa</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="cd-chart-card">
              <div className="cd-section-head">
                <span className="cd-section-title">Partial-Gravity Flame Regime</span>
                <span className="cd-section-badge moon-badge-silver">CIR-L</span>
              </div>
              <p className="cd-section-hint">
                Buoyancy-driven convection at 0.165 g yields intermediate flame morphologies between Earth plumes and ISS spherical diffusion flames. Venting the test cell exposes active combustion to lunar hard vacuum, extinguishing flames in milliseconds.
              </p>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
