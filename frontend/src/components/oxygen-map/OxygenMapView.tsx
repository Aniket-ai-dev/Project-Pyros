'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import SimulationTopBar from '../layout/SimulationTopBar';
import type { ControlShortcut } from '../layout/ControlsPopover';
import { useRouter } from 'next/navigation';
import OxygenScatterPlot from './OxygenScatterPlot';
import EvidenceAIAssistant from './EvidenceAIAssistant';
import {
  ATM_TO_PSI,
  DATASET_SCHEMA_LIMITATIONS,
  EMBEDDED_HISTORICAL_INCIDENTS,
  HABITAT_PRESETS,
  TOLERANCE_PRESETS,
  analyzeEvidenceConditionsLocal,
  downloadEvidenceCsv,
  type EvidenceCategory,
  type EvidencePoint,
  type HabitatPreset,
  type HistoricalIncidentPoint,
  type TolerancePresetId,
} from '@/lib/oxygenEvidenceMap';
import './oxygen-map.css';

interface OxygenMapViewProps {
  fontClassName?: string;
}

type InspectorTab = 'box' | 'nearest' | 'planned' | 'all';

const OXYGEN_MAP_SHORTCUTS: ControlShortcut[] = [
  { keys: ['Click Plot'], action: 'Move oxygen / pressure crosshair' },
  { keys: ['Click Dot'], action: 'Inspect selected PSI test point' },
  { keys: ['H', '?'], action: 'Toggle keyboard shortcuts' },
  { keys: ['Esc'], action: 'Close AI assistant or overlays' },
];

export default function OxygenMapView({ fontClassName = '' }: OxygenMapViewProps) {
  const router = useRouter();
  const dataServiceRef = useRef<any>(null);
  const explorerRef = useRef<any>(null);
  const auditRef = useRef<any>(null);

  useEffect(() => {
    const onOpenArchive = () => explorerRef.current?.open?.();
    const onOpenAudit = () => auditRef.current?.open?.();
    const onFullscreen = () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    };
    const onFsChange = () => {
      const btn = document.getElementById('btn-fullscreen');
      if (btn) btn.classList.toggle('active', Boolean(document.fullscreenElement));
    };

    const archiveBtn = document.getElementById('btn-open-nasa-explorer');
    const auditBtn = document.getElementById('btn-criteria-audit');
    const fsBtn = document.getElementById('btn-fullscreen');

    archiveBtn?.addEventListener('click', onOpenArchive);
    auditBtn?.addEventListener('click', onOpenAudit);
    fsBtn?.addEventListener('click', onFullscreen);
    document.addEventListener('fullscreenchange', onFsChange);

    return () => {
      archiveBtn?.removeEventListener('click', onOpenArchive);
      auditBtn?.removeEventListener('click', onOpenAudit);
      fsBtn?.removeEventListener('click', onFullscreen);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, []);

  const [points, setPoints] = useState<EvidencePoint[]>([]);
  const [historicalIncidents, setHistoricalIncidents] = useState<HistoricalIncidentPoint[]>(
    EMBEDDED_HISTORICAL_INCIDENTS
  );
  const [schemaLimitations, setSchemaLimitations] = useState<string[]>(DATASET_SCHEMA_LIMITATIONS);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [backendOnline, setBackendOnline] = useState<boolean>(false);

  // Interactive atmosphere controls — default to Moon Base (34% O2, 8.2 psi / 0.56 atm)
  const initialPreset = HABITAT_PRESETS[2];
  const [o2Pct, setO2Pct] = useState<number>(initialPreset.o2_pct);
  const [pressureAtm, setPressureAtm] = useState<number>(initialPreset.pressure_atm);
  const [activePresetId, setActivePresetId] = useState<HabitatPreset['id'] | null>(initialPreset.id);
  const [toleranceId, setToleranceId] = useState<TolerancePresetId>('standard');

  // Filters & plot options
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | EvidenceCategory>('ALL');
  const [solidOnly, setSolidOnly] = useState<boolean>(false);
  const [spreadOverlaps, setSpreadOverlaps] = useState<boolean>(true);
  const [showPlanned, setShowPlanned] = useState<boolean>(true);
  const [showHistorical, setShowHistorical] = useState<boolean>(false);
  const [sourceFilter, setSourceFilter] = useState<string | null>(null);

  // Inspector & AI modal state
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('box');
  const [selectedPoint, setSelectedPoint] = useState<EvidencePoint | null>(null);
  const [aiOpen, setAiOpen] = useState<boolean>(false);

  useEffect(() => {
    let mounted = true;

    const init = async () => {
      try {
        const [{ NASADataService }, { InvestigationExplorer, queuePendingStationLaunch }, { CriteriaAuditModal }] =
          await Promise.all([
            import('../../services/NASADataService.js'),
            import('../../ui/InvestigationExplorer.js'),
            import('../../ui/CriteriaAuditModal.js'),
          ]);

        if (!mounted) return;
        const service = new NASADataService();
        dataServiceRef.current = service;

        explorerRef.current = new InvestigationExplorer(service, null, null, null, {
          supportsDocking: false,
          onLaunchInStation: (simConfig: { investigationId: string; rowIndex: number }) => {
            queuePendingStationLaunch(simConfig);
            explorerRef.current?.closeAll?.();
            router.push('/station');
          },
        });
        auditRef.current = new CriteriaAuditModal(service);

        const payload = await service.getEvidenceMapPoints();
        if (!mounted) return;

        setPoints(Array.isArray(payload?.points) ? payload.points : []);
        if (Array.isArray(payload?.historical_incidents)) {
          setHistoricalIncidents(payload.historical_incidents);
        }
        if (Array.isArray(payload?.schema_limitations)) {
          setSchemaLimitations(payload.schema_limitations);
        }
        setBackendOnline(Boolean(payload?.isOnline));
        setLoadError(null);
      } catch (err: any) {
        if (mounted) {
          setLoadError(err?.message || 'Failed to load NASA PSI evidence map dataset.');
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    init();

    return () => {
      mounted = false;
      try {
        explorerRef.current?.destroy?.();
      } catch {
        // Ignore cleanup errors
      }
      try {
        auditRef.current?.destroy?.();
      } catch {
        // Ignore cleanup errors
      }
      ['nasa-explorer-modal', 'nasa-detail-modal', 'criteria-audit-modal'].forEach((id) => {
        document.getElementById(id)?.remove();
      });
    };
  }, [router]);

  const tolerance = TOLERANCE_PRESETS[toleranceId];

  const analysis = useMemo(() => {
    return analyzeEvidenceConditionsLocal(points, o2Pct, pressureAtm, {
      tolerance_o2: tolerance.tolerance_o2,
      tolerance_atm: tolerance.tolerance_atm,
      category_filter: categoryFilter,
      solid_only: solidOnly,
      preset_id: activePresetId,
    });
  }, [points, o2Pct, pressureAtm, tolerance, categoryFilter, solidOnly, activePresetId]);

  // Also keep backend sync validation available when online
  const [serverAnalysis, setServerAnalysis] = useState<typeof analysis | null>(null);
  useEffect(() => {
    let cancelled = false;
    if (!backendOnline || !dataServiceRef.current || points.length === 0) {
      setServerAnalysis(null);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const res = await dataServiceRef.current.analyzeEvidenceConditions(
          {
            o2_pct: o2Pct,
            pressure_atm: pressureAtm,
            tolerance_o2: tolerance.tolerance_o2,
            tolerance_atm: tolerance.tolerance_atm,
            category_filter: categoryFilter === 'ALL' ? null : categoryFilter,
            solid_only: solidOnly,
            preset_id: activePresetId,
          },
          points
        );
        if (!cancelled && res?.isOnline && res?.verdict) {
          setServerAnalysis(res);
        }
      } catch {
        // Deterministic local parity engine remains active
      }
    }, 120);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [backendOnline, points, o2Pct, pressureAtm, tolerance, categoryFilter, solidOnly, activePresetId]);

  const activeAnalysis = serverAnalysis || analysis;
  const activePreset = HABITAT_PRESETS.find((p) => p.id === activePresetId) || null;
  const displayPsi = activePreset
    ? activePreset.pressure_psi
    : Number((pressureAtm * ATM_TO_PSI).toFixed(1));

  const handleSelectPreset = useCallback((preset: HabitatPreset) => {
    setO2Pct(preset.o2_pct);
    setPressureAtm(preset.pressure_atm);
    setActivePresetId(preset.id);
    setSourceFilter(null);
  }, []);

  const handleMoveCrosshair = useCallback((nextO2: number, nextAtm: number) => {
    setO2Pct(nextO2);
    setPressureAtm(nextAtm);
    setActivePresetId(null);
    setSourceFilter(null);
  }, []);

  const handleO2SliderChange = (val: number) => {
    setO2Pct(val);
    setActivePresetId(null);
    setSourceFilter(null);
  };

  const handlePressureSliderChange = (val: number) => {
    setPressureAtm(val);
    setActivePresetId(null);
    setSourceFilter(null);
  };

  // Determine rows shown in the inspector table
  const baseInspectorRows = useMemo(() => {
    if (inspectorTab === 'box') return activeAnalysis.matching_executed;
    if (inspectorTab === 'nearest') return activeAnalysis.nearest_executed;
    if (inspectorTab === 'planned') {
      return points.filter((p) => p.is_planned_no_data);
    }
    return points.filter((p) => {
      if (categoryFilter !== 'ALL' && p.category !== categoryFilter) return false;
      if (solidOnly && !p.has_solid_material) return false;
      return true;
    });
  }, [inspectorTab, activeAnalysis, points, categoryFilter, solidOnly]);

  const inspectorRows = useMemo(() => {
    if (!sourceFilter) return baseInspectorRows;
    return baseInspectorRows.filter((r) => r.dataset_source === sourceFilter);
  }, [baseInspectorRows, sourceFilter]);

  const exportablePoints =
    activeAnalysis.matching_executed.length > 0
      ? activeAnalysis.matching_executed
      : activeAnalysis.nearest_executed;

  const handleCsvExport = () => {
    if (exportablePoints.length === 0) return;
    downloadEvidenceCsv(exportablePoints, o2Pct, pressureAtm);
  };

  const handleAskAI = useCallback(
    async (questionText: string) => {
      const payload = {
        question: questionText,
        o2_pct: o2Pct,
        pressure_atm: pressureAtm,
        tolerance_o2: tolerance.tolerance_o2,
        tolerance_atm: tolerance.tolerance_atm,
        category_filter: categoryFilter === 'ALL' ? null : categoryFilter,
        solid_only: solidOnly,
        preset_id: activePresetId,
      };
      if (dataServiceRef.current) {
        return dataServiceRef.current.askEvidenceAssistant(payload, points);
      }
      const { NASADataService } = await import('../../services/NASADataService.js');
      const fallbackSvc = new NASADataService();
      return fallbackSvc.askEvidenceAssistant(payload, points);
    },
    [o2Pct, pressureAtm, tolerance, categoryFilter, solidOnly, activePresetId, points]
  );

  const o2PctSliderFill = ((o2Pct - 10) / (100 - 10)) * 100;
  const atmSliderFill = ((pressureAtm - 0.1) / (3.5 - 0.1)) * 100;

  return (
    <div className={`oxmap-page pyros-oxygen-terminal ${fontClassName}`.trim()}>
      {/* Shared Project Pyros Mission Control Header */}
      <SimulationTopBar
        activeRoute="oxygen-map"
        envCode="PSI // O2 MAP"
        shortcuts={OXYGEN_MAP_SHORTCUTS}
        variant="terminal"
        showExplorerBtn
        showAuditBtn
        showHudToggleBtn={false}
        showResetCamBtn={false}
        showFullscreenBtn
      />

      <main className="oxmap-main">
        {/* Hero Heading, Live Atmospheric Readout & Habitat Presets */}
        <section className="oxmap-hero">
          <div className="oxmap-hero-head">
            <div className="oxmap-hero-copy">
              <div className="oxmap-hero-eyebrow">NASA PSI Evidence Matrix // Verified Experimental Coverage</div>
              <h1 className="oxmap-title">Every microgravity fire test, by oxygen and pressure.</h1>
              <p className="oxmap-subtitle">
                Each marker represents a verified test-matrix condition across NASA&apos;s 22 PSI investigations (52 total conditions).
                Hollow diamonds indicate planned lunar investigations (LUCI, FM2) with zero flight data yet. Move the crosshair
                to a habitat to evaluate experimental coverage and evidence gaps.
              </p>
            </div>

            <div className="oxmap-telemetry-strip" aria-live="polite">
              <div className="oxmap-tele-cell oxmap-tele-cell--primary">
                <span className="oxmap-tele-lbl">Oxygen Mole %</span>
                <span className="oxmap-tele-val">{o2Pct.toFixed(1)}% O₂</span>
              </div>
              <div className="oxmap-tele-cell">
                <span className="oxmap-tele-lbl">Pressure</span>
                <span className="oxmap-tele-val">
                  {pressureAtm.toFixed(2)} atm · {displayPsi.toFixed(1)} psi
                </span>
              </div>
              <div className="oxmap-tele-cell">
                <span className="oxmap-tele-lbl">PSI Dataset</span>
                <span className="oxmap-tele-val">
                  {points.filter((p) => !p.is_planned_no_data).length} / {points.length} Runs
                </span>
              </div>
              <span className={`oxmap-conn-badge ${backendOnline ? 'online' : 'embedded'}`}>
                <span className="oxmap-conn-dot" />
                {backendOnline ? 'LIVE PSI API' : 'VERIFIED PSI ARCHIVE'}
              </span>
            </div>
          </div>

          <div className="oxmap-presets-row" role="group" aria-label="Habitat atmosphere presets">
            {HABITAT_PRESETS.map((preset) => {
              const isActive = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  className={`oxmap-preset-btn ${isActive ? 'active' : ''}`}
                  onClick={() => handleSelectPreset(preset)}
                  aria-pressed={isActive}
                >
                  <span className="oxmap-preset-name">{preset.shortLabel}</span>
                  <span className="oxmap-preset-sep">·</span>
                  <span>{preset.o2_pct}%</span>
                  <span className="oxmap-preset-sep">·</span>
                  <span>{preset.pressure_psi} psi</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Loading / Error State */}
        {loading ? (
          <div className="oxmap-state-banner">
            Loading verified NASA PSI experimental matrix...
          </div>
        ) : loadError ? (
          <div className="oxmap-state-banner oxmap-state-banner--error">
            {loadError}
          </div>
        ) : (
          <>
            {/* Main Two-Column Analytical Stage */}
            <section className="oxmap-stage-grid">
              {/* Left Column: Plot + Filters */}
              <div className="oxmap-left-col">
                <OxygenScatterPlot
                  points={points}
                  historicalIncidents={historicalIncidents}
                  targetO2={o2Pct}
                  targetAtm={pressureAtm}
                  toleranceO2={tolerance.tolerance_o2}
                  toleranceAtm={tolerance.tolerance_atm}
                  selectedPointId={selectedPoint?.point_id || null}
                  categoryFilter={categoryFilter}
                  solidOnly={solidOnly}
                  spreadOverlaps={spreadOverlaps}
                  showPlanned={showPlanned}
                  showHistorical={showHistorical}
                  onSelectPoint={(pt) => {
                    setSelectedPoint(pt);
                    if (pt.is_planned_no_data) setInspectorTab('planned');
                    else if (
                      activeAnalysis.matching_executed.some((m) => m.point_id === pt.point_id)
                    ) {
                      setInspectorTab('box');
                    } else {
                      setInspectorTab('all');
                    }
                  }}
                  onMoveCrosshair={handleMoveCrosshair}
                />

                {/* Interactive Filters Toolbar */}
                <div className="oxmap-filter-strip">
                  <div className="hud-terminal-notch" aria-hidden="true" />
                  <div className="oxmap-filter-pills" role="group" aria-label="Filter by verified category">
                    {(['ALL', 'PREVENTION', 'DETECTION', 'SUPPRESSION'] as const).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        className={`oxmap-pill-btn ${categoryFilter === cat ? 'active' : ''}`}
                        onClick={() => {
                          setCategoryFilter(cat);
                          setSourceFilter(null);
                        }}
                      >
                        {cat === 'ALL'
                          ? 'All Categories'
                          : cat.charAt(0) + cat.slice(1).toLowerCase()}
                      </button>
                    ))}
                  </div>

                  <div className="oxmap-toggle-pills">
                    <button
                      type="button"
                      className={`oxmap-pill-btn ${solidOnly ? 'active' : ''}`}
                      onClick={() => setSolidOnly((v) => !v)}
                    >
                      Solid Material Only
                    </button>
                    <button
                      type="button"
                      className={`oxmap-pill-btn ${spreadOverlaps ? 'active' : ''}`}
                      onClick={() => setSpreadOverlaps((v) => !v)}
                      title="Offset overlapping points at identical coordinates (e.g. 21% O2, 1.00 atm)"
                    >
                      Spread Overlaps
                    </button>
                    <button
                      type="button"
                      className={`oxmap-pill-btn ${showPlanned ? 'active' : ''}`}
                      onClick={() => setShowPlanned((v) => !v)}
                    >
                      Planned (LUCI/FM2)
                    </button>
                    <button
                      type="button"
                      className={`oxmap-pill-btn ${showHistorical ? 'active' : ''}`}
                      onClick={() => setShowHistorical((v) => !v)}
                    >
                      Historical Incidents
                    </button>
                  </div>
                </div>
              </div>

              {/* Right Column: Sliders, Verdict, Breakdown, Ask AI */}
              <aside className="oxmap-right-col" aria-label="Atmosphere controls and evidence verdict">
                {/* Oxygen & Pressure Sliders Card */}
                <div className="oxmap-panel-card">
                  <div className="hud-terminal-notch" aria-hidden="true" />
                  <div className="oxmap-slider-block">
                    <div className="oxmap-slider-head">
                      <label htmlFor="oxmap-o2-slider">Oxygen</label>
                      <span className="oxmap-slider-val">{o2Pct.toFixed(o2Pct % 1 === 0 ? 0 : 1)}%</span>
                    </div>
                    <input
                      id="oxmap-o2-slider"
                      type="range"
                      min={10}
                      max={100}
                      step={0.5}
                      value={o2Pct}
                      onChange={(e) => handleO2SliderChange(parseFloat(e.target.value))}
                      className="oxmap-gradient-slider"
                      style={{ '--thumb-pct': `${o2PctSliderFill}%` } as React.CSSProperties}
                    />
                  </div>

                  <div className="oxmap-slider-block">
                    <div className="oxmap-slider-head">
                      <label htmlFor="oxmap-pressure-slider">Pressure</label>
                      <span className="oxmap-slider-val">
                        {pressureAtm.toFixed(2)} atm · {displayPsi.toFixed(1)} psi
                      </span>
                    </div>
                    <input
                      id="oxmap-pressure-slider"
                      type="range"
                      min={0.1}
                      max={3.5}
                      step={0.01}
                      value={pressureAtm}
                      onChange={(e) => handlePressureSliderChange(parseFloat(e.target.value))}
                      className="oxmap-gradient-slider oxmap-gradient-slider--pressure"
                      style={{ '--thumb-pct': `${atmSliderFill}%` } as React.CSSProperties}
                    />
                  </div>

                  <div className="oxmap-derived-row">
                    <span>
                      Derived pO₂: <strong>{activeAnalysis.derived_physics_estimate.po2_psi.toFixed(2)} psi</strong>
                    </span>
                    <span>
                      Flammability est.:{' '}
                      <strong>{activeAnalysis.derived_physics_estimate.oxygen_enhancement_factor.toFixed(2)}×</strong>{' '}
                      Earth air
                    </span>
                  </div>

                  <div className="oxmap-tol-row">
                    <span className="oxmap-tol-label">Box Window</span>
                    <div className="oxmap-tol-btns">
                      {(['tight', 'standard', 'broad'] as TolerancePresetId[]).map((tid) => (
                        <button
                          key={tid}
                          type="button"
                          className={`oxmap-tol-btn ${toleranceId === tid ? 'active' : ''}`}
                          onClick={() => setToleranceId(tid)}
                          title={TOLERANCE_PRESETS[tid].label}
                        >
                          {tid.charAt(0).toUpperCase() + tid.slice(1)}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Evidence Verdict Card */}
                <div className={`oxmap-verdict-card tone-${activeAnalysis.verdict.tone}`}>
                  <div className="hud-terminal-notch" aria-hidden="true" />
                  <span className="oxmap-verdict-kicker">Verdict</span>
                  <h2 className="oxmap-verdict-title">{activeAnalysis.verdict.level}</h2>
                  <p className="oxmap-verdict-summary">{activeAnalysis.verdict.summary}</p>
                  <ul className="oxmap-verdict-lims">
                    {activeAnalysis.verdict.limitations.slice(0, 3).map((lim) => (
                      <li key={lim}>{lim}</li>
                    ))}
                  </ul>
                </div>

                {/* Inside the Box Breakdown Card */}
                <div className="oxmap-panel-card">
                  <div className="hud-terminal-notch" aria-hidden="true" />
                  <div className="oxmap-box-head">
                    <span className="oxmap-box-kicker">Inside the box</span>
                    <button
                      type="button"
                      className="oxmap-csv-btn"
                      onClick={handleCsvExport}
                      disabled={exportablePoints.length === 0}
                      title={
                        activeAnalysis.matching_executed.length > 0
                          ? `Export ${activeAnalysis.matching_executed.length} matching records to CSV`
                          : `Export ${exportablePoints.length} nearest executed records to CSV`
                      }
                    >
                      ↓ CSV (
                      {activeAnalysis.matching_executed.length > 0
                        ? activeAnalysis.matching_executed.length
                        : `Nearest ${exportablePoints.length}`}
                      )
                    </button>
                  </div>

                  <div className="oxmap-box-count-row">
                    <span className="oxmap-box-count">{activeAnalysis.verdict.executed_in_box_count}</span>
                    <span className="oxmap-box-count-lbl">
                      executed test{activeAnalysis.verdict.executed_in_box_count === 1 ? '' : 's'}
                    </span>
                  </div>

                  {activeAnalysis.source_breakdown.length > 0 ? (
                    <div className="oxmap-source-list">
                      {activeAnalysis.source_breakdown.map((row) => {
                        const isFiltered = sourceFilter === row.source;
                        return (
                          <button
                            key={row.source}
                            type="button"
                            className={`oxmap-source-row ${isFiltered ? 'active' : ''}`}
                            onClick={() => {
                              setInspectorTab('box');
                              setSourceFilter((prev) => (prev === row.source ? null : row.source));
                            }}
                          >
                            <span className="oxmap-source-name">
                              <span className="oxmap-source-dot" />
                              {row.source}
                            </span>
                            <span className="oxmap-source-count">{row.count}</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="oxmap-empty-box-note">
                      No executed NASA PSI experiments within ±{tolerance.tolerance_o2}% O₂ and ±
                      {tolerance.tolerance_atm.toFixed(2)} atm. Inspect nearest neighbors below.
                    </p>
                  )}

                  {activeAnalysis.matching_planned.length > 0 && (
                    <div className="oxmap-planned-callout">
                      <strong>Planned inside box (0 flight data):</strong>{' '}
                      {activeAnalysis.matching_planned.map((p) => p.acronym).join(', ')}
                    </div>
                  )}
                </div>

                {/* Ask AI CTA */}
                <button
                  type="button"
                  className="oxmap-ask-btn"
                  onClick={() => setAiOpen(true)}
                >
                  Ask AI about these conditions →
                </button>
              </aside>
            </section>

            {/* Bottom Inspector + Selected Record Details + Schema Disclosure */}
            <section className="oxmap-bottom-grid">
              <div className="oxmap-inspector-card">
                <div className="hud-terminal-notch" aria-hidden="true" />
                <div className="oxmap-inspector-head">
                  <div className="oxmap-tab-row" role="tablist" aria-label="Experiment records view">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={inspectorTab === 'box'}
                      className={`oxmap-tab-btn ${inspectorTab === 'box' ? 'active' : ''}`}
                      onClick={() => {
                        setInspectorTab('box');
                        setSourceFilter(null);
                      }}
                    >
                      Inside Box ({activeAnalysis.matching_executed.length})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={inspectorTab === 'nearest'}
                      className={`oxmap-tab-btn ${inspectorTab === 'nearest' ? 'active' : ''}`}
                      onClick={() => {
                        setInspectorTab('nearest');
                        setSourceFilter(null);
                      }}
                    >
                      Nearest Executed ({activeAnalysis.nearest_executed.length})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={inspectorTab === 'planned'}
                      className={`oxmap-tab-btn ${inspectorTab === 'planned' ? 'active' : ''}`}
                      onClick={() => {
                        setInspectorTab('planned');
                        setSourceFilter(null);
                      }}
                    >
                      Planned ({points.filter((p) => p.is_planned_no_data).length})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={inspectorTab === 'all'}
                      className={`oxmap-tab-btn ${inspectorTab === 'all' ? 'active' : ''}`}
                      onClick={() => {
                        setInspectorTab('all');
                        setSourceFilter(null);
                      }}
                    >
                      All Verified ({points.length})
                    </button>
                  </div>

                  {sourceFilter && (
                    <button
                      type="button"
                      className="oxmap-clear-source"
                      onClick={() => setSourceFilter(null)}
                    >
                      Source: {sourceFilter} ×
                    </button>
                  )}
                </div>

                {inspectorRows.length === 0 ? (
                  <div className="oxmap-empty-table">
                    No executed experiments match the box under active filters. Switch to{' '}
                    <button type="button" onClick={() => setInspectorTab('nearest')}>
                      Nearest Executed
                    </button>{' '}
                    or widen the tolerance window.
                  </div>
                ) : (
                  <div className="oxmap-table-scroll">
                    <table className="oxmap-table">
                      <thead>
                        <tr>
                          <th>Source</th>
                          <th>Category</th>
                          <th>O₂ %</th>
                          <th>Pressure</th>
                          <th>Fuel / Material</th>
                          <th>Gravity</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {inspectorRows.map((row) => {
                          const isSelected = selectedPoint?.point_id === row.point_id;
                          return (
                            <tr
                              key={row.point_id}
                              className={isSelected ? 'selected' : ''}
                              onClick={() => setSelectedPoint(row)}
                            >
                              <td className="oxmap-td-source">
                                <strong>{row.dataset_source}</strong>
                                {row.has_solid_material && (
                                  <span className="oxmap-solid-tag" title="Includes solid material test">
                                    SOLID
                                  </span>
                                )}
                              </td>
                              <td>{row.category}</td>
                              <td className="mono">{row.oxygen_pct.toFixed(1)}%</td>
                              <td className="mono">
                                {row.pressure_atm.toFixed(2)} atm ({row.pressure_psi.toFixed(1)} psi)
                              </td>
                              <td>{row.fuel_materials.slice(0, 2).join(', ') || 'Aerosol / Dust'}</td>
                              <td>{row.gravity}</td>
                              <td>
                                <span
                                  className={`oxmap-status-chip ${
                                    row.is_planned_no_data ? 'planned' : 'executed'
                                  }`}
                                >
                                  {row.is_planned_no_data ? 'Planned (No Data)' : 'Flight Test'}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Selected Experiment Detail & Dataset Integrity Panel */}
              <div className="oxmap-detail-col">
                <div className="oxmap-panel-card">
                  <div className="hud-terminal-notch" aria-hidden="true" />
                  <div className="oxmap-detail-head">
                    <span className="oxmap-box-kicker">Experiment Inspector</span>
                    {selectedPoint && (
                      <a
                        href={selectedPoint.psi_url}
                        target="_blank"
                        rel="noreferrer"
                        className="oxmap-psi-link"
                      >
                        NASA PSI ↗
                      </a>
                    )}
                  </div>

                  {selectedPoint ? (
                    <div className="oxmap-detail-body">
                      <h4>
                        {selectedPoint.dataset_source} — {selectedPoint.name}
                      </h4>
                      <div className="oxmap-detail-meta">
                        <span>Hardware: {selectedPoint.hardware_facility}</span>
                        <span>Diluent: {selectedPoint.diluent}</span>
                        <span>
                          Flow:{' '}
                          {selectedPoint.flow_velocity_cm_s != null
                            ? `${selectedPoint.flow_velocity_cm_s} cm/s`
                            : 'Quiescent / N/A'}
                        </span>
                      </div>
                      <div className="oxmap-detail-coords">
                        <span>O₂: {selectedPoint.oxygen_pct.toFixed(1)}%</span>
                        <span>
                          P: {selectedPoint.pressure_atm.toFixed(3)} atm ({selectedPoint.pressure_psi.toFixed(1)} psi)
                        </span>
                        <span>pO₂: {selectedPoint.po2_psi.toFixed(2)} psi</span>
                      </div>
                      <div className="oxmap-detail-outcome">
                        <strong>Per-run outcome:</strong> Unavailable in PSI summary schema (not fabricated).
                      </div>
                      <div className="oxmap-detail-findings">
                        <strong>Investigation Key Findings:</strong>
                        <ul>
                          {selectedPoint.key_findings.slice(0, 3).map((kf) => (
                            <li key={kf}>{kf}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  ) : (
                    <p className="oxmap-detail-empty">
                      Click any scatter plot marker or table row to inspect its full NASA PSI parameters, fuels,
                      diluent, and investigation-level findings.
                    </p>
                  )}
                </div>

                <div className="oxmap-panel-card oxmap-limitations-card">
                  <div className="hud-terminal-notch" aria-hidden="true" />
                  <span className="oxmap-verdict-kicker">Scientific Data Coverage &amp; Missing Records</span>
                  <ul className="oxmap-limitations-list">
                    {schemaLimitations.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>
          </>
        )}
      </main>

      <EvidenceAIAssistant
        isOpen={aiOpen}
        onClose={() => setAiOpen(false)}
        analysis={activeAnalysis}
        onAsk={handleAskAI}
      />
    </div>
  );
}
