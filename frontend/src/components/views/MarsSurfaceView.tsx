'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import SimulationTopBar from '../layout/SimulationTopBar';
import EvidenceHandoffBanner from '../layout/EvidenceHandoffBanner';
import type { EvidenceSimulationHandoff } from '@/lib/evidenceSimulationBridge';
import { atmToKpa } from '@/lib/oxygenEvidenceMap';
import { MarsApp } from '../../mars/marsMain.js';
import '../mars/mars-terminal.css';

interface MarsSurfaceViewProps {
  fontClassName?: string;
}

const MARS_SHORTCUTS = [
  { keys: ['W', 'A', 'S', 'D'], action: 'Traverse Jezero terrain' },
  { keys: ['Space', 'Shift'], action: 'Adjust camera altitude' },
  { keys: ['Drag'], action: 'Orbit planetary scene' },
  { keys: ['Scroll'], action: 'Zoom camera' },
];

const MARTIAN_GAS_SPECIES = [
  { name: 'Carbon Dioxide (CO2)', formula: 'CO2', molarPct: 95.32, dotColor: '#e5a03b' },
  { name: 'Molecular Nitrogen (N2)', formula: 'N2', molarPct: 2.7, dotColor: '#38bdf8' },
  { name: 'Argon (Ar)', formula: 'Ar', molarPct: 1.6, dotColor: '#a5b76c' },
  { name: 'Molecular Oxygen (O2)', formula: 'O2', molarPct: 0.13, dotColor: '#e5484d' },
  { name: 'Carbon Monoxide (CO)', formula: 'CO', molarPct: 0.08, dotColor: '#a7a58f' },
] as const;

const EARTH_SEA_LEVEL_KPA = 101.325;
const EARTH_GRAVITY_MS2 = 9.80665;

const MARS_VIEWPOINTS = [
  { id: 'panorama', label: 'Panorama' },
  { id: 'habitat', label: 'Habitat Dome' },
  { id: 'combustion', label: 'Combustion Cell' },
  { id: 'lander', label: 'Lander Site' },
  { id: 'avionics', label: 'Avionics Bay' },
  { id: 'crater', label: 'Jezero Rim' },
] as const;

type MarsTab = 'atmo' | 'combustion' | 'geology' | 'physics';

interface MarsSceneMetrics {
  surfaceGravity: number;
  atmosphericPressure: number;
}

export default function MarsSurfaceView({ fontClassName = '' }: MarsSurfaceViewProps) {
  const appRef = useRef<MarsApp | null>(null);
  const [activeTab, setActiveTab] = useState<MarsTab>('atmo');
  const [sceneMetrics, setSceneMetrics] = useState<MarsSceneMetrics>({
    surfaceGravity: 0.38,
    atmosphericPressure: 0.636,
  });
  const [isChamberVented, setIsChamberVented] = useState(false);

  const handleApplyHandoff = useCallback(
    (mode: 'experimental' | 'habitat', handoff: EvidenceSimulationHandoff) => {
      const app = appRef.current as any;
      const rec = handoff.source_record;
      const hab = handoff.habitat_scenario;
      const useExp = mode === 'experimental' && rec && rec.oxygen_pct !== null && rec.pressure_atm !== null;
      const o2 = useExp ? rec!.oxygen_pct! : hab.o2_pct;
      const atm = useExp ? rec!.pressure_atm! : hab.pressure_atm;
      const kpa = atmToKpa(atm);
      const badgeEl = document.getElementById('chamber-status-badge');
      const statusTextEl = document.getElementById('chamber-status-text');

      if (o2 < 12 || atm < 0.15) {
        app?.marsScene?.extinguishFlame?.();
        badgeEl?.classList.remove('sealed');
        badgeEl?.classList.add('vented');
        if (statusTextEl) statusTextEl.textContent = `VENTED / HYPOXIC (${o2.toFixed(1)}% O2 // ${kpa.toFixed(2)} kPa)`;
      } else {
        app?.marsScene?.reigniteFlame?.();
        badgeEl?.classList.remove('vented');
        badgeEl?.classList.add('sealed');
        if (statusTextEl) statusTextEl.textContent = `SEALED (${o2.toFixed(1)}% O2 // ${kpa.toFixed(1)} kPa)`;
      }
      setSceneMetrics((prev) => ({
        surfaceGravity: useExp ? rec!.gravity_g ?? prev.surfaceGravity : hab.gravity_g,
        atmosphericPressure: Number(kpa.toFixed(3)),
      }));
    },
    [],
  );

  useEffect(() => {
    const app = new MarsApp();
    appRef.current = app;

    if (app.marsScene) {
      setSceneMetrics({
        surfaceGravity: app.marsScene.surfaceGravity,
        atmosphericPressure: app.marsScene.atmosphericPressure,
      });
      setIsChamberVented(Boolean(app.marsScene.isFlameExtinguished));
    }

    // Read-only observer to keep React HUD telemetry synchronized with imperative chamber mutations
    const badgeEl = document.getElementById('chamber-status-badge');
    let observer: MutationObserver | null = null;
    if (badgeEl) {
      observer = new MutationObserver(() => {
        setIsChamberVented(badgeEl.classList.contains('vented'));
      });
      observer.observe(badgeEl, { attributes: true, attributeFilter: ['class'] });
    }

    return () => {
      if (observer) observer.disconnect();
      app.destroy();
      appRef.current = null;
    };
  }, []);

  const gravityG = sceneMetrics.surfaceGravity;
  const pressureKpa = sceneMetrics.atmosphericPressure;
  const earthPressurePct = ((pressureKpa / EARTH_SEA_LEVEL_KPA) * 100).toFixed(2);
  const gravityMs2 = (gravityG === 0.38 ? 3.72 : gravityG * EARTH_GRAVITY_MS2).toFixed(2);
  const convectiveFactor2 = Math.sqrt(gravityG).toFixed(2);
  const convectiveFactor3 = Math.sqrt(gravityG).toFixed(3);
  const o2Species = MARTIAN_GAS_SPECIES.find((s) => s.formula === 'O2');
  const ventedPo2Kpa = (pressureKpa * ((o2Species?.molarPct ?? 0.13) / 100)).toFixed(4);

  return (
    <div className={`sim-viewport-page pyros-mars-terminal ${fontClassName}`.trim()}>
      <SimulationTopBar
        activeRoute="mars"
        envCode="MARS-0.38G"
        shortcuts={MARS_SHORTCUTS}
        variant="terminal"
        showAuditBtn
        showHudToggleBtn
        showResetCamBtn
        showResetLabel
        showFullscreenBtn
        showFullscreenLabel
      />

      <canvas id="canvas-mars" className="sim-canvas" />

      <EvidenceHandoffBanner simulator="mars" onApply={handleApplyHandoff} />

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
        <span>Open Mars Telemetry</span>
      </button>

      {/* External Chamber Venting Control */}
      <div className="floating-env-widget" role="region" aria-label="Combustion Test Chamber control">
        <div className="chamber-panel-head">
          <div className="chamber-title-row">
            <span className="cd-kpi-label">Combustion Test Chamber</span>
            <span className="chamber-rig-tag">CIR-M RIG</span>
          </div>
          <div id="chamber-status-badge" className="chamber-status-badge sealed">
            <span className="status-dot online" />
            <span id="chamber-status-text">SEALED (21% O2 // 101.3 kPa)</span>
          </div>
        </div>
        <button type="button" id="btn-vent-chamber" className="chamber-vent-btn">
          <span id="btn-vent-label">Vent Chamber to Mars Air</span>
        </button>
      </div>

      {/* Bottom Camera Viewpoint Strip */}
      <div className="viewpoint-strip" role="toolbar" aria-label="Mars viewpoints">
        {MARS_VIEWPOINTS.map((vp, idx) => (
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

      {/* Left Collapsible Mars Surface Telemetry HUD */}
      <aside id="hud-mars-panel" className="hud-panel-unified">
        <span className="hud-terminal-notch" aria-hidden="true" />
        <div className="hud-panel-header">
          <div className="hud-panel-title-wrap">
            <span className="hud-panel-title">Jezero Crater Surface</span>
            <span className="hud-pill online">{gravityG.toFixed(2)} G</span>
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

        <div className="cd-tabs-header" role="tablist" aria-label="Mars telemetry sections">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'atmo'}
            className={`cd-tab-btn ${activeTab === 'atmo' ? 'active' : ''}`}
            onClick={() => setActiveTab('atmo')}
          >
            Atmosphere
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'combustion'}
            className={`cd-tab-btn ${activeTab === 'combustion' ? 'active' : ''}`}
            onClick={() => setActiveTab('combustion')}
          >
            Combustion
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'geology'}
            className={`cd-tab-btn ${activeTab === 'geology' ? 'active' : ''}`}
            onClick={() => setActiveTab('geology')}
          >
            Environment
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'physics'}
            className={`cd-tab-btn ${activeTab === 'physics' ? 'active' : ''}`}
            onClick={() => setActiveTab('physics')}
          >
            Scaling
          </button>
        </div>

        <div className="cd-tabs-body">
          {activeTab === 'atmo' && (
            <div className="cd-tab-pane active">
              <div className="cd-kpi-row">
                <div className="cd-kpi-card">
                  <div className="cd-kpi-top">
                    <span className="cd-kpi-label">Ambient Pressure</span>
                    <span className="cd-trend-pill cyan">
                      <span className="mars-pill-dot" aria-hidden="true" />
                      <span>{earthPressurePct}% ATM</span>
                    </span>
                  </div>
                  <span className="cd-kpi-val">{pressureKpa.toFixed(3)} kPa</span>
                  <span className="cd-kpi-sub">{earthPressurePct}% of Earth sea-level</span>
                </div>
                <div className="cd-kpi-card">
                  <div className="cd-kpi-top">
                    <span className="cd-kpi-label">Surface Gravity</span>
                    <span className="cd-trend-pill olive">
                      <span className="mars-pill-dot" aria-hidden="true" />
                      <span>{gravityG.toFixed(2)} G // PARTIAL</span>
                    </span>
                  </div>
                  <span className="cd-kpi-val">{gravityMs2} m/s²</span>
                  <span className="cd-kpi-sub">{gravityG.toFixed(2)} g partial buoyancy</span>
                </div>
              </div>

              <div className="cd-chart-card mars-gas-card">
                <div className="cd-section-head">
                  <span className="cd-section-title">Martian Gas Composition</span>
                  <span className="cd-section-badge mars-badge-unbreathable">UNBREATHABLE</span>
                </div>
                <table className="cd-data-table">
                  <thead>
                    <tr>
                      <th>Species</th>
                      <th style={{ textAlign: 'right' }}>Molar %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {MARTIAN_GAS_SPECIES.map((gas) => (
                      <tr key={gas.formula}>
                        <td>
                          <span className="mars-species-cell">
                            <span
                              className="mars-species-dot"
                              style={{ background: gas.dotColor }}
                              aria-hidden="true"
                            />
                            <span>{gas.name}</span>
                          </span>
                        </td>
                        <td className="mono-cell">{gas.molarPct.toFixed(2)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="cd-alert-banner info" role="status">
                <svg
                  className="mars-alert-icon"
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                  <line x1="12" y1="9" x2="12" y2="13" />
                  <line x1="12" y1="17" x2="12.01" y2="17" />
                </svg>
                <span>
                  External Martian air cannot sustain hydrocarbon combustion. Only pressurized habitat chambers support open flame propagation.
                </span>
              </div>
            </div>
          )}

          {activeTab === 'combustion' && (
            <div className="cd-tab-pane active">
              <div className="cd-chart-card">
                <div className="cd-section-head">
                  <span className="cd-section-title">Sealed Chamber vs Ambient Vent</span>
                  <span className="cd-section-badge">CH4 / CELLULOSE</span>
                </div>
                <div className={`mars-chamber-sync-strip ${isChamberVented ? 'vented' : 'sealed'}`}>
                  <span>CHAMBER STATE</span>
                  <span>
                    {isChamberVented ? 'VENTED // 0.13% O2 HYPOXIA' : 'SEALED // 21% O2 NOMINAL'}
                  </span>
                </div>
                <p className="cd-section-hint">
                  Use the top-right Combustion Test Chamber button to vent the rig to Jezero Crater air ({pressureKpa.toFixed(3)} kPa, 0.13% O2) and observe immediate hypoxic flame extinction.
                </p>
                <table className="cd-data-table">
                  <tbody>
                    <tr>
                      <td>Sealed habitat gas</td>
                      <td className="mono-cell">21% O2 / 101.3 kPa</td>
                    </tr>
                    <tr>
                      <td>Buoyancy ratio (g/g0)</td>
                      <td className="mono-cell">{gravityG.toFixed(2)}x</td>
                    </tr>
                    <tr>
                      <td>Convective flow factor</td>
                      <td className="mono-cell">{convectiveFactor2}x Earth</td>
                    </tr>
                    <tr>
                      <td>Vented ambient pO2</td>
                      <td className="mono-cell">{ventedPo2Kpa} kPa</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="cd-chart-card">
                <span className="cd-section-title">Reduced-Gravity Flame Morphology</span>
                <p className="cd-section-hint">
                  At {gravityG.toFixed(2)} g, natural convection velocities drop by approximately sqrt({gravityG.toFixed(2)}) = {convectiveFactor3}x relative to 1.00 g Earth, broadening the preheat zone and slowing opposing buoyant flicker.
                </p>
              </div>
            </div>
          )}

          {activeTab === 'geology' && (
            <div className="cd-tab-pane active">
              <div className="cd-kpi-row">
                <div className="cd-kpi-card">
                  <span className="cd-kpi-label">Coordinates</span>
                  <span className="cd-kpi-val" style={{ fontSize: 16 }}>18.38 N</span>
                  <span className="cd-kpi-sub">77.58 E Jezero Delta</span>
                </div>
                <div className="cd-kpi-card">
                  <span className="cd-kpi-label">Mean Temp</span>
                  <span className="cd-kpi-val">-63 C</span>
                  <span className="cd-kpi-sub">Range -110 to +20 C</span>
                </div>
              </div>

              <div className="cd-chart-card">
                <span className="cd-section-title">Planetary Surface Conditions</span>
                <table className="cd-data-table">
                  <tbody>
                    <tr>
                      <td>Solar irradiance (top of atmo)</td>
                      <td className="mono-cell">590 W/m2</td>
                    </tr>
                    <tr>
                      <td>Dust optical depth (tau)</td>
                      <td className="mono-cell">0.45 nominal</td>
                    </tr>
                    <tr>
                      <td>Regolith thermal inertia</td>
                      <td className="mono-cell">290 J/m2/K/s0.5</td>
                    </tr>
                    <tr>
                      <td>Habitat internal shielding</td>
                      <td className="mono-cell">Kevlar + Water Wall</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'physics' && (
            <div className="cd-tab-pane active">
              <div className="cd-chart-card">
                <span className="cd-section-title">Mars vs Earth vs ISS Scaling</span>
                <table className="cd-data-table">
                  <thead>
                    <tr>
                      <th>Parameter</th>
                      <th style={{ textAlign: 'right' }}>ISS (0g)</th>
                      <th style={{ textAlign: 'right' }}>Mars ({gravityG.toFixed(2)}g)</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Grashof Gr / Gr_earth</td>
                      <td className="mono-cell">0.00</td>
                      <td className="mono-cell">{gravityG.toFixed(2)}</td>
                    </tr>
                    <tr>
                      <td>Buoyant velocity</td>
                      <td className="mono-cell">0.00 m/s</td>
                      <td className="mono-cell">0.17 m/s</td>
                    </tr>
                    <tr>
                      <td>Radiation loss Share</td>
                      <td className="mono-cell">Dominant</td>
                      <td className="mono-cell">Mixed</td>
                    </tr>
                    <tr>
                      <td>Extinguish O2 limit</td>
                      <td className="mono-cell">~17.5%</td>
                      <td className="mono-cell">~15.8%</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
