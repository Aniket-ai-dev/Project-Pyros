'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import SimulationTopBar from '@/components/layout/SimulationTopBar';
import InvestigationExplorerModal from '@/components/station/InvestigationExplorerModal';
import CriteriaAuditModal from '@/components/station/CriteriaAuditModal';
import { NASADataService } from '@/services/NASADataService';
import {
  EvidenceAnalysisResult,
  EvidenceMapPointsPayload,
  EvidenceRecord,
  HABITAT_PRESETS,
  PressureUnit,
  analyzeEvidenceConditionsLocal,
  atmToKpa,
  atmToPsi,
  computeFilteredCoverageAnalytics,
  formatPressureValue,
  generateEvidenceCsvReport,
  getSnapshotEvidencePayload,
  matchesEvidenceFilters,
  pressureFromAtm,
  pressureToAtm,
} from '@/lib/oxygenEvidenceMap';
import {
  HabitatScenarioTarget,
  SIMULATOR_LABELS,
  SimulatorSlug,
  createEvidenceSimulatorHandoff,
} from '@/lib/evidenceSimulationBridge';
import { OxygenScatterPlot } from './OxygenScatterPlot';
import { EvidenceInspectorDrawer } from './EvidenceInspectorDrawer';
import { EvidenceCoverageAnalytics } from './EvidenceCoverageAnalytics';
import EvidenceAIAssistant from './EvidenceAIAssistant';
import './oxygen-map.css';

const INITIAL_SNAPSHOT = getSnapshotEvidencePayload();

type ResultTab = 'runs' | 'partial' | 'matrix';

interface OxygenMapViewProps {
  fontClassName?: string;
}

export default function OxygenMapView({ fontClassName = '' }: OxygenMapViewProps) {
  const router = useRouter();
  const dataServiceRef = useRef<any>(null);
  const inspectorRef = useRef<HTMLDivElement | null>(null);

  // Synchronous hydration from compiled Scientific Data Engine snapshot — never 0 / 0
  const [payloadMeta, setPayloadMeta] = useState<EvidenceMapPointsPayload>(INITIAL_SNAPSHOT);
  const [points, setPoints] = useState<EvidenceRecord[]>(INITIAL_SNAPSHOT.points);
  const [isOnline, setIsOnline] = useState<boolean>(false);
  const [syncState, setSyncState] = useState<'syncing' | 'live' | 'offline'>('syncing');

  // Target scenario state (default: Artemis Moon Base reference)
  const initialPreset = HABITAT_PRESETS.find((p) => p.id === 'moon_base') || HABITAT_PRESETS[2];
  const [o2Pct, setO2Pct] = useState<number>(initialPreset.o2_pct);
  const [pressureAtm, setPressureAtm] = useState<number>(initialPreset.pressure_atm);
  const [pressureUnit, setPressureUnit] = useState<PressureUnit>('psi');
  const [toleranceO2, setToleranceO2] = useState<number>(5.0);
  const [toleranceAtm, setToleranceAtm] = useState<number>(0.15);
  const [exactO2] = useState<number>(0.5);
  const [exactAtm] = useState<number>(0.02);
  const [activePresetId, setActivePresetId] = useState<string | null>(initialPreset.id);
  const [targetGravityG, setTargetGravityG] = useState<number>(initialPreset.gravity_g);
  const [targetMaterial, setTargetMaterial] = useState<string>(initialPreset.default_material);
  const [targetAirflowCmS, setTargetAirflowCmS] = useState<number>(initialPreset.default_airflow_cm_s);

  // Multi-dimensional filters
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [solidOnly, setSolidOnly] = useState<boolean>(false);
  const [investigationFilter, setInvestigationFilter] = useState<string>('ALL');
  const [campaignFilter, setCampaignFilter] = useState<string>('ALL');
  const [materialQuery, setMaterialQuery] = useState<string>('');
  const [fuelStateFilter, setFuelStateFilter] = useState<string>('all');
  const [gravityFilter, setGravityFilter] = useState<string>('ALL');
  const [recordKindFilter, setRecordKindFilter] = useState<string>('ALL');
  const [sourceFilter, setSourceFilter] = useState<string>('ALL');
  const [outcomeFilter, setOutcomeFilter] = useState<string>('ALL');
  const [showMatrixConditions, setShowMatrixConditions] = useState<boolean>(true);
  const [showPlannedMarkers, setShowPlannedMarkers] = useState<boolean>(true);

  // UI inspection state
  const [selectedPoint, setSelectedPoint] = useState<EvidenceRecord | null>(null);
  const [hoveredPoint, setHoveredPoint] = useState<EvidenceRecord | null>(null);
  const [activeResultTab, setActiveResultTab] = useState<ResultTab>('runs');
  const [explorerOpen, setExplorerOpen] = useState<boolean>(false);
  const [showAudit, setShowAudit] = useState<boolean>(false);
  const [showAI, setShowAI] = useState<boolean>(false);
  const [backendAnalysis, setBackendAnalysis] = useState<EvidenceAnalysisResult | null>(null);

  useEffect(() => {
    const expBtn = document.getElementById('btn-open-nasa-explorer');
    const auditBtn = document.getElementById('btn-criteria-audit');
    const fsBtn = document.getElementById('btn-fullscreen');
    const onExp = () => setExplorerOpen(true);
    const onAudit = () => setShowAudit(true);
    const onFs = () => {
      if (typeof document === 'undefined') return;
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    };
    expBtn?.addEventListener('click', onExp);
    auditBtn?.addEventListener('click', onAudit);
    fsBtn?.addEventListener('click', onFs);
    return () => {
      expBtn?.removeEventListener('click', onExp);
      auditBtn?.removeEventListener('click', onAudit);
      fsBtn?.removeEventListener('click', onFs);
    };
  }, []);

  // Sync live backend engine non-blockingly in the background
  useEffect(() => {
    let cancelled = false;
    const service = new NASADataService();
    dataServiceRef.current = service;

    async function syncLiveDataset() {
      try {
        const res = await service.getEvidenceMapPoints();
        if (cancelled) return;
        const hasUnifiedSchema = Boolean(
          res &&
            res.coverage_analytics &&
            Array.isArray(res.investigations) &&
            Array.isArray(res.campaigns) &&
            Array.isArray(res.points) &&
            res.points.length > 0,
        );
        if (hasUnifiedSchema) {
          setPayloadMeta(res as EvidenceMapPointsPayload);
          setPoints(res.points);
          const live = Boolean(res.isOnline);
          setIsOnline(live);
          setSyncState(live ? 'live' : 'offline');
        } else {
          setIsOnline(false);
          setSyncState('offline');
        }
      } catch {
        if (!cancelled) {
          setIsOnline(false);
          setSyncState('offline');
        }
      }
    }

    syncLiveDataset();
    return () => {
      cancelled = true;
    };
  }, []);

  const analyzeOptions = useMemo(
    () => ({
      tolerance_o2: toleranceO2,
      tolerance_atm: toleranceAtm,
      exact_o2: exactO2,
      exact_atm: exactAtm,
      category_filter: categoryFilter === 'ALL' ? null : categoryFilter,
      solid_only: solidOnly,
      investigation_filter: investigationFilter === 'ALL' ? null : investigationFilter,
      campaign_filter: campaignFilter === 'ALL' ? null : campaignFilter,
      material_query: materialQuery.trim() || null,
      fuel_state_filter: fuelStateFilter === 'all' ? null : fuelStateFilter,
      gravity_filter: gravityFilter === 'ALL' ? null : gravityFilter,
      record_kind_filter: recordKindFilter === 'ALL' ? null : recordKindFilter,
      source_filter: sourceFilter === 'ALL' ? null : sourceFilter,
      outcome_filter: outcomeFilter === 'ALL' ? null : outcomeFilter,
      preset_id: activePresetId,
      target_gravity_g: targetGravityG,
      target_material: targetMaterial.trim() || null,
      target_airflow_cm_s: targetAirflowCmS,
    }),
    [
      toleranceO2,
      toleranceAtm,
      exactO2,
      exactAtm,
      categoryFilter,
      solidOnly,
      investigationFilter,
      campaignFilter,
      materialQuery,
      fuelStateFilter,
      gravityFilter,
      recordKindFilter,
      sourceFilter,
      outcomeFilter,
      activePresetId,
      targetGravityG,
      targetMaterial,
      targetAirflowCmS,
    ],
  );

  // Instant zero-latency deterministic parity analysis on client
  const localAnalysis = useMemo(
    () => analyzeEvidenceConditionsLocal(points, o2Pct, pressureAtm, analyzeOptions),
    [points, o2Pct, pressureAtm, analyzeOptions],
  );

  // Filtered records for scatter plot and live dynamic coverage counters
  const filteredPoints = useMemo(
    () => points.filter((pt) => matchesEvidenceFilters(pt, analyzeOptions)),
    [points, analyzeOptions],
  );

  const hasActiveFilters = Boolean(
    categoryFilter !== 'ALL' ||
      solidOnly ||
      investigationFilter !== 'ALL' ||
      campaignFilter !== 'ALL' ||
      materialQuery.trim() ||
      fuelStateFilter !== 'all' ||
      gravityFilter !== 'ALL' ||
      recordKindFilter !== 'ALL' ||
      sourceFilter !== 'ALL' ||
      outcomeFilter !== 'ALL',
  );

  const filteredCoverage = useMemo(
    () => computeFilteredCoverageAnalytics(filteredPoints, payloadMeta.coverage_analytics),
    [filteredPoints, payloadMeta.coverage_analytics],
  );

  // Reconcile with live FastAPI endpoint when backend is online
  useEffect(() => {
    if (!isOnline || !dataServiceRef.current) {
      setBackendAnalysis(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await dataServiceRef.current.analyzeEvidenceConditions(
          {
            o2_pct: o2Pct,
            pressure_atm: pressureAtm,
            ...analyzeOptions,
          },
          points,
        );
        if (!cancelled && res?.verdict) {
          setBackendAnalysis(res);
          setIsOnline(Boolean(res.isOnline));
        }
      } catch {
        // Keep local parity analysis seamlessly
      }
    }, 90);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isOnline, o2Pct, pressureAtm, analyzeOptions, points]);

  const analysis = backendAnalysis ?? localAnalysis;

  const matchedPointIds = useMemo(
    () => new Set(analysis.matching_executed.map((r) => r.point_id)),
    [analysis.matching_executed],
  );
  const exactPointIds = useMemo(
    () => new Set(analysis.matching_exact.map((r) => r.point_id)),
    [analysis.matching_exact],
  );

  const activePreset = HABITAT_PRESETS.find((p) => p.id === activePresetId) || null;
  const habitatScenario: HabitatScenarioTarget = useMemo(
    () => ({
      label: activePreset ? activePreset.label : 'Custom Habitat Scenario',
      o2_pct: o2Pct,
      pressure_atm: pressureAtm,
      pressure_psi: Number(atmToPsi(pressureAtm).toFixed(2)),
      gravity_g: targetGravityG,
      material: targetMaterial.trim() || null,
      airflow_cm_s: targetAirflowCmS,
      preset_id: activePresetId,
    }),
    [activePreset, o2Pct, pressureAtm, targetGravityG, targetMaterial, targetAirflowCmS, activePresetId],
  );

  const handleSelectPreset = (presetId: string) => {
    const preset = HABITAT_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setActivePresetId(preset.id);
    setO2Pct(preset.o2_pct);
    setPressureAtm(preset.pressure_atm);
    setTargetGravityG(preset.gravity_g);
    setTargetMaterial(preset.default_material);
    setTargetAirflowCmS(preset.default_airflow_cm_s);
  };

  const handleManualTarget = (nextO2: number, nextAtm: number) => {
    const clampedO2 = Math.max(0, Math.min(100, Number(nextO2)));
    const clampedAtm = Math.max(0.05, Math.min(5.2, Number(nextAtm)));
    setO2Pct(clampedO2);
    setPressureAtm(clampedAtm);
    const matchingPreset = HABITAT_PRESETS.find(
      (p) => Math.abs(p.o2_pct - clampedO2) < 0.25 && Math.abs(p.pressure_atm - clampedAtm) < 0.008,
    );
    setActivePresetId(matchingPreset ? matchingPreset.id : null);
  };

  const handleSelectPoint = useCallback((pt: EvidenceRecord) => {
    setSelectedPoint(pt);
  }, []);

  const handleInspectFromTable = (pt: EvidenceRecord) => {
    setSelectedPoint(pt);
    inspectorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const handleResetFilters = () => {
    setCategoryFilter('ALL');
    setSolidOnly(false);
    setInvestigationFilter('ALL');
    setCampaignFilter('ALL');
    setMaterialQuery('');
    setFuelStateFilter('all');
    setGravityFilter('ALL');
    setRecordKindFilter('ALL');
    setSourceFilter('ALL');
    setOutcomeFilter('ALL');
  };

  const handleDownloadCsv = (mode: 'matched' | 'all_filtered') => {
    const csv = generateEvidenceCsvReport(analysis, mode, filteredPoints);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute(
      'download',
      `pyros-evidence-${mode}-${o2Pct.toFixed(0)}o2-${pressureAtm.toFixed(2)}atm.csv`,
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleLaunchHabitatSim = (slug: SimulatorSlug) => {
    const handoff = createEvidenceSimulatorHandoff({
      simulator: slug,
      record: selectedPoint ?? analysis.matching_executed[0] ?? analysis.nearest_executed[0] ?? null,
      habitat: habitatScenario,
      mode: 'habitat',
    });
    router.push(handoff.target_route);
  };

  const handleAskAI = async (question: string) => {
    const payload = {
      o2_pct: o2Pct,
      pressure_atm: pressureAtm,
      ...analyzeOptions,
      question,
    };
    if (dataServiceRef.current) {
      return dataServiceRef.current.askEvidenceAssistant(payload, points);
    }
    return new NASADataService().askEvidenceAssistant(payload, points);
  };

  const activePressureDisplay = pressureFromAtm(pressureAtm, pressureUnit);
  const pressureInputMax = pressureFromAtm(5.2, pressureUnit);
  const pressureInputMin = pressureFromAtm(0.05, pressureUnit);
  const pressureInputStep = pressureUnit === 'atm' ? 0.01 : pressureUnit === 'psi' ? 0.1 : 1;

  const baseCov = payloadMeta.coverage_analytics;
  const displayedHeroPoolTotal = hasActiveFilters ? filteredCoverage.total_individual_runs : baseCov.total_individual_runs;

  const OXYGEN_MAP_SHORTCUTS = useMemo(
    () => [
      { keys: ['Click'], action: 'Set target (O2%, Pressure) crosshair' },
      { keys: ['Scroll'], action: 'Zoom pressure/oxygen envelope (0–5.2 atm)' },
      { keys: ['Drag'], action: 'Pan zoomed viewport' },
      { keys: ['Inspect'], action: 'Inspect 25-field experimental provenance' },
    ],
    [],
  );

  return (
    <div className={`pyros-oxygen-terminal ${fontClassName}`.trim()}>
      <SimulationTopBar
        activeRoute="oxygen-map"
        envCode="O₂ · PRESSURE MATRIX"
        variant="terminal"
        shortcuts={OXYGEN_MAP_SHORTCUTS}
        showExplorerBtn={true}
        showAuditBtn={true}
        showGuideBtn={false}
        showHudToggleBtn={false}
        showResetCamBtn={false}
        showFullscreenBtn={true}
      />

      <main className="oxmap-shell">
        {/* Hero Header & Non-Zero Unified Telemetry Strip */}
        <header className="oxmap-hero oxmap-card">
          <div className="hud-terminal-notch" aria-hidden="true" />
          <div className="oxmap-hero-copy">
            <div className="oxmap-kicker-row">
              <span className="oxmap-kicker">UNIFIED NASA PSI + UPLOADED EXPERIMENTAL DATASET + NTRS ARCHIVE</span>
              <span className={`oxmap-sync-pill is-${syncState}`}>
                {syncState === 'live'
                  ? `LIVE SCIENTIFIC DATA ENGINE · ${baseCov.total_individual_runs.toLocaleString()} RUNS`
                  : syncState === 'syncing'
                    ? `SNAPSHOT LOADED (${baseCov.total_individual_runs.toLocaleString()} RUNS) · SYNCING API…`
                    : `OFFLINE SCIENTIFIC SNAPSHOT · ${baseCov.total_individual_runs.toLocaleString()} RUNS`}
              </span>
            </div>
            <div className="oxmap-hero-title-row">
              <h1>Project Pyros Oxygen &amp; Pressure Evidence Map</h1>
              <div className="oxmap-topbar-actions">
                <button type="button" className="oxmap-topbar-btn" onClick={() => setShowAudit(true)}>
                  NASA-STD-6001 Audit
                </button>
                <button type="button" className="oxmap-topbar-btn" onClick={() => handleDownloadCsv('matched')}>
                  Export Matched CSV
                </button>
                {hasActiveFilters && (
                  <button type="button" className="oxmap-topbar-btn" onClick={() => handleDownloadCsv('all_filtered')}>
                    Export Filtered Pool ({filteredPoints.length})
                  </button>
                )}
                <button
                  type="button"
                  className="oxmap-topbar-btn oxmap-topbar-btn-accent"
                  onClick={() => setShowAI(true)}
                >
                  Ask Grounded AI
                </button>
              </div>
            </div>
            <p>
              Separates <strong>{baseCov.total_investigations_indexed} indexed investigations</strong> ({baseCov.kb_investigations_count} NASA PSI KB + {baseCov.ntrs_series_count} NTRS series),{' '}
              <strong>{baseCov.total_campaigns_indexed} experimental campaigns</strong>,{' '}
              <strong>{baseCov.executed_test_matrix_conditions} executed matrix summary conditions</strong>,{' '}
              <strong>{baseCov.total_individual_runs.toLocaleString()} individual experimental runs</strong>, and{' '}
              <strong>{baseCov.planned_investigations_count} planned lunar missions (0 flight data)</strong>.
              Unavailable measurements remain explicit nulls — never coerced to zero.
            </p>
          </div>

          <div className="oxmap-hero-telemetry">
            <div className="oxmap-tele-card">
              <span className="oxmap-tele-label">Selected Atmosphere</span>
              <strong className="oxmap-tele-val">{o2Pct.toFixed(1)}% O₂</strong>
              <span className="oxmap-tele-sub">
                {pressureAtm.toFixed(3)} atm · {atmToPsi(pressureAtm).toFixed(1)} psi · {atmToKpa(pressureAtm).toFixed(1)} kPa
              </span>
            </div>

            <div className="oxmap-tele-card">
              <span className="oxmap-tele-label">Matching Experimental Runs</span>
              <strong className="oxmap-tele-val">
                {analysis.verdict.executed_in_box_count.toLocaleString()} / {displayedHeroPoolTotal.toLocaleString()} Runs
              </strong>
              <span className="oxmap-tele-sub">
                Exact: {analysis.verdict.exact_matches_count} · Close: {analysis.verdict.close_matches_count} · Matrix Cond: {analysis.verdict.test_conditions_in_box_count}
              </span>
            </div>

            <div className="oxmap-tele-card">
              <span className="oxmap-tele-label">Evidence Classification</span>
              <strong className={`oxmap-tele-val is-${analysis.verdict.tone}`}>
                {analysis.verdict.classification}
              </strong>
              <span className="oxmap-tele-sub">
                O₂-only: {analysis.verdict.o2_only_matches_count} · P-only: {analysis.verdict.pressure_only_matches_count} · Planned: {analysis.verdict.planned_in_box_count}
              </span>
            </div>
          </div>
        </header>

        {/* Primary Workstation Grid: Controls Left, Interactive Map Right */}
        <section className="oxmap-workstation">
          <aside className="oxmap-controls-panel oxmap-card">
            <div className="hud-terminal-notch" aria-hidden="true" />
            <div className="oxmap-control-block">
              <div className="oxmap-block-head">
                <span className="oxmap-panel-eyebrow">1. HABITAT REFERENCE PRESETS</span>
                <span className="oxmap-mono-muted">Reference Configurations Only</span>
              </div>
              <div className="oxmap-preset-grid">
                {HABITAT_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className={`oxmap-preset-btn ${activePresetId === preset.id ? 'is-active' : ''}`}
                    onClick={() => handleSelectPreset(preset.id)}
                  >
                    <strong>{preset.label}</strong>
                    <span>
                      {preset.o2_pct}% O₂ · {preset.pressure_psi} psi ({preset.gravity_g}g)
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="oxmap-control-block">
              <div className="oxmap-block-head">
                <span className="oxmap-panel-eyebrow">2. ATMOSPHERIC &amp; SCENARIO TARGETS</span>
                <div className="oxmap-unit-toggle" role="group" aria-label="Pressure unit selector">
                  {(['atm', 'kpa', 'psi'] as PressureUnit[]).map((u) => (
                    <button
                      key={u}
                      type="button"
                      className={`oxmap-unit-btn ${pressureUnit === u ? 'is-active' : ''}`}
                      onClick={() => setPressureUnit(u)}
                    >
                      {u}
                    </button>
                  ))}
                </div>
              </div>

              <label className="oxmap-slider-row">
                <div className="oxmap-slider-meta">
                  <span>Oxygen Concentration (% O₂)</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.5}
                    value={Number(o2Pct.toFixed(1))}
                    onChange={(e) => handleManualTarget(Number(e.target.value), pressureAtm)}
                    className="oxmap-num-input"
                  />
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={0.5}
                  value={o2Pct}
                  onChange={(e) => handleManualTarget(Number(e.target.value), pressureAtm)}
                />
              </label>

              <label className="oxmap-slider-row">
                <div className="oxmap-slider-meta">
                  <span>Total Pressure ({pressureUnit.toUpperCase()})</span>
                  <input
                    type="number"
                    min={Number(pressureInputMin.toFixed(2))}
                    max={Number(pressureInputMax.toFixed(1))}
                    step={pressureInputStep}
                    value={Number(activePressureDisplay.toFixed(pressureUnit === 'atm' ? 3 : 1))}
                    onChange={(e) =>
                      handleManualTarget(o2Pct, pressureToAtm(Number(e.target.value), pressureUnit))
                    }
                    className="oxmap-num-input"
                  />
                </div>
                <input
                  type="range"
                  min={0.05}
                  max={5.2}
                  step={0.01}
                  value={pressureAtm}
                  onChange={(e) => handleManualTarget(o2Pct, Number(e.target.value))}
                />
                <span className="oxmap-mono-muted">
                  Equivalent: {formatPressureValue(pressureAtm, 'atm')} · {formatPressureValue(pressureAtm, 'kpa')} · {formatPressureValue(pressureAtm, 'psi')}
                </span>
              </label>

              <div className="oxmap-triple-inputs">
                <label>
                  <span>Target Gravity (g)</span>
                  <input
                    type="number"
                    min={0}
                    max={3}
                    step={0.005}
                    value={targetGravityG}
                    onChange={(e) => setTargetGravityG(Math.max(0, Number(e.target.value)))}
                    className="oxmap-input"
                  />
                </label>
                <label>
                  <span>Target Material</span>
                  <input
                    type="text"
                    value={targetMaterial}
                    placeholder="e.g. PMMA, Nomex"
                    onChange={(e) => setTargetMaterial(e.target.value)}
                    className="oxmap-input"
                  />
                </label>
                <label>
                  <span>Airflow (cm/s)</span>
                  <input
                    type="number"
                    min={0}
                    max={150}
                    step={1}
                    value={targetAirflowCmS}
                    onChange={(e) => setTargetAirflowCmS(Math.max(0, Number(e.target.value)))}
                    className="oxmap-input"
                  />
                </label>
              </div>
            </div>

            <div className="oxmap-control-block">
              <div className="oxmap-block-head">
                <span className="oxmap-panel-eyebrow">3. MATCHING WINDOW TOLERANCE</span>
                <span className="oxmap-mono-muted">Exact: ±0.5% / ±0.02 atm</span>
              </div>
              <div className="oxmap-tol-presets">
                <button
                  type="button"
                  className={toleranceO2 === 1 && toleranceAtm === 0.03 ? 'is-active' : ''}
                  onClick={() => {
                    setToleranceO2(1.0);
                    setToleranceAtm(0.03);
                  }}
                >
                  Tight (±1% / ±0.03)
                </button>
                <button
                  type="button"
                  className={toleranceO2 === 5 && toleranceAtm === 0.15 ? 'is-active' : ''}
                  onClick={() => {
                    setToleranceO2(5.0);
                    setToleranceAtm(0.15);
                  }}
                >
                  Standard (±5% / ±0.15)
                </button>
                <button
                  type="button"
                  className={toleranceO2 === 10 && toleranceAtm === 0.35 ? 'is-active' : ''}
                  onClick={() => {
                    setToleranceO2(10.0);
                    setToleranceAtm(0.35);
                  }}
                >
                  Wide (±10% / ±0.35)
                </button>
              </div>
              <div className="oxmap-dual-inputs">
                <label>
                  <span>± O₂ Window (%)</span>
                  <input
                    type="number"
                    min={0.25}
                    max={40}
                    step={0.25}
                    value={toleranceO2}
                    onChange={(e) => setToleranceO2(Math.max(0.25, Number(e.target.value)))}
                    className="oxmap-input"
                  />
                </label>
                <label>
                  <span>± Pressure Window (atm)</span>
                  <input
                    type="number"
                    min={0.01}
                    max={2}
                    step={0.01}
                    value={toleranceAtm}
                    onChange={(e) => setToleranceAtm(Math.max(0.01, Number(e.target.value)))}
                    className="oxmap-input"
                  />
                </label>
              </div>
            </div>

            <div className="oxmap-control-block">
              <div className="oxmap-block-head">
                <span className="oxmap-panel-eyebrow">4. MULTI-DIMENSIONAL EVIDENCE FILTERS</span>
                {hasActiveFilters && (
                  <button type="button" className="oxmap-reset-link" onClick={handleResetFilters}>
                    Reset All
                  </button>
                )}
              </div>

              <div className="oxmap-filter-grid">
                <label>
                  <span>Investigation ({payloadMeta.investigations.length})</span>
                  <select
                    value={investigationFilter}
                    onChange={(e) => setInvestigationFilter(e.target.value)}
                    className="oxmap-select"
                  >
                    <option value="ALL">All Investigations ({payloadMeta.investigations.length})</option>
                    {payloadMeta.investigations.map((inv) => (
                      <option key={inv.id} value={inv.id}>
                        {inv.psi_id ? `${inv.psi_id} · ` : ''}{inv.acronym} ({inv.experimental_runs_count} runs)
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  <span>Campaign ({payloadMeta.campaigns.length})</span>
                  <select
                    value={campaignFilter}
                    onChange={(e) => setCampaignFilter(e.target.value)}
                    className="oxmap-select"
                  >
                    <option value="ALL">All Campaigns ({payloadMeta.campaigns.length})</option>
                    {payloadMeta.campaigns.map((c) => (
                      <option key={c.campaign} value={c.campaign}>
                        {c.campaign} ({c.experimental_runs_count} runs)
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  <span>Fuel / Material Search</span>
                  <input
                    type="text"
                    placeholder="PMMA, SIBAL, Nomex, CH4..."
                    value={materialQuery}
                    onChange={(e) => setMaterialQuery(e.target.value)}
                    className="oxmap-input"
                  />
                </label>

                <label>
                  <span>Fuel State</span>
                  <select
                    value={fuelStateFilter}
                    onChange={(e) => setFuelStateFilter(e.target.value)}
                    className="oxmap-select"
                  >
                    <option value="all">All Fuel States</option>
                    <option value="solid">Solid</option>
                    <option value="gas">Gas</option>
                    <option value="liquid">Liquid</option>
                    <option value="aerosol">Aerosol / Smoke</option>
                  </select>
                </label>

                <label>
                  <span>Gravity Regime</span>
                  <select
                    value={gravityFilter}
                    onChange={(e) => setGravityFilter(e.target.value)}
                    className="oxmap-select"
                  >
                    <option value="ALL">All Gravities</option>
                    <option value="MICROGRAVITY">Microgravity (0.00g)</option>
                    <option value="SIMULATED_PARTIAL">Simulated Partial-g (E-FIELD)</option>
                    <option value="PARTIAL_LUNAR">Planned Lunar (0.165g)</option>
                  </select>
                </label>

                <label>
                  <span>Record Category</span>
                  <select
                    value={recordKindFilter}
                    onChange={(e) => setRecordKindFilter(e.target.value)}
                    className="oxmap-select"
                  >
                    <option value="ALL">All Categories ({points.length})</option>
                    <option value="experimental_run">Individual Runs ({baseCov.total_individual_runs})</option>
                    <option value="test_matrix_condition">Matrix Conditions ({baseCov.executed_test_matrix_conditions})</option>
                    <option value="planned_investigation">Planned ({baseCov.planned_test_matrix_conditions})</option>
                  </select>
                </label>

                <label>
                  <span>Data Source</span>
                  <select
                    value={sourceFilter}
                    onChange={(e) => setSourceFilter(e.target.value)}
                    className="oxmap-select"
                  >
                    <option value="ALL">All Sources</option>
                    <option value="psi">Uploaded PSI CSV ({baseCov.psi_csv_runs_count})</option>
                    <option value="ntrs">NASA NTRS Reports ({baseCov.ntrs_report_runs_count})</option>
                    <option value="psi_kb">Curated PSI KB Matrix</option>
                    <option value="planned">Planned Missions</option>
                  </select>
                </label>

                <label>
                  <span>Experimental Outcome</span>
                  <select
                    value={outcomeFilter}
                    onChange={(e) => setOutcomeFilter(e.target.value)}
                    className="oxmap-select"
                  >
                    <option value="ALL">All Outcomes</option>
                    <option value="burned">burned</option>
                    <option value="extinguished">extinguished</option>
                    <option value="self-extinguished">self-extinguished</option>
                    <option value="smoke produced">smoke produced</option>
                    <option value="no ignition">no ignition</option>
                    <option value="disrupted">disrupted</option>
                    <option value="unknown">Unreported / Missing Outcome</option>
                  </select>
                </label>
              </div>

              <div className="oxmap-toggle-row">
                <label className="oxmap-checkbox">
                  <input
                    type="checkbox"
                    checked={solidOnly}
                    onChange={(e) => setSolidOnly(e.target.checked)}
                  />
                  <span>Solid Fuels Only</span>
                </label>
                <label className="oxmap-checkbox">
                  <input
                    type="checkbox"
                    checked={showMatrixConditions}
                    onChange={(e) => setShowMatrixConditions(e.target.checked)}
                  />
                  <span>Show Matrix Summaries</span>
                </label>
                <label className="oxmap-checkbox">
                  <input
                    type="checkbox"
                    checked={showPlannedMarkers}
                    onChange={(e) => setShowPlannedMarkers(e.target.checked)}
                  />
                  <span>Show Planned (LUCI/FM2)</span>
                </label>
              </div>

              <div className="oxmap-pillar-row">
                {['ALL', 'PREVENTION', 'DETECTION', 'SUPPRESSION'].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    className={categoryFilter === cat ? 'is-active' : ''}
                    onClick={() => setCategoryFilter(cat)}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
          </aside>

          {/* Right Main Interactive Plot + Hover Preview */}
          <div className="oxmap-plot-column">
            <OxygenScatterPlot
              points={filteredPoints}
              matchedPointIds={matchedPointIds}
              exactPointIds={exactPointIds}
              incidents={payloadMeta.historical_incidents}
              targetO2={o2Pct}
              targetAtm={pressureAtm}
              toleranceO2={toleranceO2}
              toleranceAtm={toleranceAtm}
              exactO2={exactO2}
              exactAtm={exactAtm}
              pressureUnit={pressureUnit}
              selectedPointId={selectedPoint?.point_id ?? null}
              hoveredPointId={hoveredPoint?.point_id ?? null}
              showMatrixConditions={showMatrixConditions}
              showPlannedMarkers={showPlannedMarkers}
              onSelectTarget={handleManualTarget}
              onSelectPoint={handleSelectPoint}
              onHoverPoint={setHoveredPoint}
            />

            {/* Instant Hover Micro-Readout */}
            <div className="oxmap-hover-strip oxmap-card">
              <div className="hud-terminal-notch" aria-hidden="true" />
              {hoveredPoint ? (
                <span>
                  <strong>{hoveredPoint.acronym}</strong> ({hoveredPoint.record_id}) ·{' '}
                  {hoveredPoint.oxygen_pct !== null ? `${hoveredPoint.oxygen_pct}% O₂` : 'O₂ Not reported'} ·{' '}
                  {formatPressureValue(hoveredPoint.pressure_atm, pressureUnit)} ·{' '}
                  Fuel: <strong>{hoveredPoint.fuel}</strong> · Outcome:{' '}
                  <strong>{hoveredPoint.outcome || 'Not reported'}</strong> · Click marker for full 25-field inspection
                </span>
              ) : (
                <span>
                  Hover or click any scatter point, missing-axis marker, or matrix square to inspect full scientific provenance and simulator alignment.
                </span>
              )}
            </div>
          </div>
        </section>

        {/* Verdict Banner + Derived Physics Context (strictly separate from measurements) */}
        <section className={`oxmap-verdict-banner oxmap-card is-${analysis.verdict.tone}`}>
          <div className="hud-terminal-notch" aria-hidden="true" />
          <div className="oxmap-verdict-main">
            <span className="oxmap-panel-eyebrow">FIVE-TIER EVIDENCE CLASSIFICATION &amp; LIMITATIONS</span>
            <h2>{analysis.verdict.classification}</h2>
            <p>{analysis.verdict.summary}</p>
            <ul className="oxmap-limit-list">
              {analysis.verdict.limitations.map((lim) => (
                <li key={lim}>{lim}</li>
              ))}
            </ul>
          </div>

          <div className="oxmap-derived-box">
            <span className="oxmap-derived-badge">DERIVED PHYSICS ESTIMATE · SIMULATION ONLY</span>
            <dl className="oxmap-derived-grid">
              <div>
                <dt>O₂ Partial Pressure (P_O2)</dt>
                <dd>{analysis.derived_physics_estimate.po2_psi.toFixed(2)} psi ({analysis.derived_physics_estimate.po2_kpa.toFixed(1)} kPa)</dd>
              </div>
              <div>
                <dt>Dalton Flammability Index</dt>
                <dd>{analysis.derived_physics_estimate.oxygen_enhancement_factor.toFixed(2)}× vs Earth air</dd>
              </div>
              <div>
                <dt>Roper Flame Height ({targetGravityG.toFixed(3)}g)</dt>
                <dd>{analysis.derived_physics_estimate.estimated_flame_height_mm.toFixed(1)} mm</dd>
              </div>
            </dl>
            <p className="oxmap-mono-muted">{analysis.derived_physics_estimate.note}</p>
            <div className="oxmap-sim-quick-links">
              {(['moon', 'station', 'combustion', 'mars', 'rover'] as SimulatorSlug[]).map((slug) => (
                <button
                  key={slug}
                  type="button"
                  className="oxmap-btn-secondary"
                  onClick={() => handleLaunchHabitatSim(slug)}
                >
                  Open {SIMULATOR_LABELS[slug].route} ↗
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Multi-Parameter Scientific Evidence Gap Analyzer (Section 11.6) */}
        <section className="oxmap-gap-panel oxmap-card" aria-label="Scientific Evidence Gap Analyzer">
          <div className="hud-terminal-notch" aria-hidden="true" />
          <div className="oxmap-gap-head">
            <div>
              <span className="oxmap-panel-eyebrow">MULTI-PARAMETER SCIENTIFIC EVIDENCE GAP ANALYZER</span>
              <h3>
                Parameter Validation for {habitatScenario.label} ({o2Pct.toFixed(1)}% O₂ ·{' '}
                {formatPressureValue(pressureAtm, pressureUnit)} · {targetGravityG.toFixed(3)}g ·{' '}
                {targetMaterial || 'Any Material'})
              </h3>
            </div>
            <div className="oxmap-gap-summary-pills">
              <span className="is-supported">{analysis.gap_analysis.supported_parameters.length} Supported</span>
              <span className="is-partial">{analysis.gap_analysis.indirect_parameters.length} Partial</span>
              <span className="is-unsupported">{analysis.gap_analysis.unsupported_parameters.length} Unsupported</span>
            </div>
          </div>

          <div className="oxmap-gap-cards">
            {analysis.gap_analysis.dimensions.map((dim) => (
              <div key={dim.parameter} className={`oxmap-gap-card is-${dim.status}`}>
                <div className="oxmap-gap-card-head">
                  <strong>{dim.parameter}</strong>
                  <span className={`oxmap-gap-status is-${dim.status}`}>
                    {dim.status.replace('_', ' ').toUpperCase()} ({dim.count})
                  </span>
                </div>
                <div className="oxmap-gap-target">Target: {dim.target}</div>
                <p>{dim.detail}</p>
              </div>
            ))}
          </div>

          <div className="oxmap-gap-recs">
            <strong>Recommended Next Experiments to Close Gaps:</strong>
            <ul>
              {analysis.gap_analysis.recommended_experiments.map((rec) => (
                <li key={rec}>{rec}</li>
              ))}
            </ul>
          </div>
        </section>

        {/* Contextual 25-Field Evidence Inspector Drawer */}
        <div ref={inspectorRef}>
          <EvidenceInspectorDrawer
            record={selectedPoint}
            habitatScenario={habitatScenario}
            toleranceO2={toleranceO2}
            toleranceAtm={toleranceAtm}
            pressureUnit={pressureUnit}
            onClose={() => setSelectedPoint(null)}
            onOpenInvestigationExplorer={() => setExplorerOpen(true)}
          />
        </div>

        {/* Dynamic Dataset Coverage & Counting Rules Card */}
        <EvidenceCoverageAnalytics
          baseCoverage={payloadMeta.coverage_analytics}
          filteredCoverage={filteredCoverage}
          pressureUnit={pressureUnit}
          hasActiveFilters={hasActiveFilters}
        />

        {/* Separated Tabbed Record Tables (Individual Runs vs Partial Proxies vs Matrix/Planned) */}
        <section className="oxmap-table-panel oxmap-card">
          <div className="hud-terminal-notch" aria-hidden="true" />
          <div className="oxmap-table-head">
            <div className="oxmap-result-tabs">
              <button
                type="button"
                className={activeResultTab === 'runs' ? 'is-active' : ''}
                onClick={() => setActiveResultTab('runs')}
              >
                Matched Individual Runs ({analysis.matching_executed.length})
              </button>
              <button
                type="button"
                className={activeResultTab === 'partial' ? 'is-active' : ''}
                onClick={() => setActiveResultTab('partial')}
              >
                Partial Axis &amp; Nearest ({analysis.verdict.o2_only_matches_count} O₂-only · {analysis.verdict.pressure_only_matches_count} P-only · {analysis.verdict.missing_axis_runs_count} missing-axis)
              </button>
              <button
                type="button"
                className={activeResultTab === 'matrix' ? 'is-active' : ''}
                onClick={() => setActiveResultTab('matrix')}
              >
                Test-Matrix Summaries &amp; Planned ({analysis.matching_matrix_conditions.length} matrix · {analysis.matching_planned.length} planned in box)
              </button>
            </div>
            <span className="oxmap-mono-muted">
              Sorted by normalized distance to crosshair · Click row to inspect full provenance
            </span>
          </div>

          <div className="oxmap-table-wrap">
            {activeResultTab === 'runs' && (
              <table className="oxmap-table">
                <thead>
                  <tr>
                    <th>Tier / ID</th>
                    <th>Investigation</th>
                    <th>O₂ (%)</th>
                    <th>Pressure ({pressureUnit})</th>
                    <th>Gravity</th>
                    <th>Fuel / Material</th>
                    <th>Airflow</th>
                    <th>Outcome</th>
                    <th>Burn Time</th>
                    <th>Validation Status</th>
                  </tr>
                </thead>
                <tbody>
                  {analysis.matching_executed.slice(0, 120).map((r) => (
                    <tr
                      key={r.point_id}
                      className={selectedPoint?.point_id === r.point_id ? 'is-selected' : ''}
                      onClick={() => handleInspectFromTable(r)}
                    >
                      <td>
                        <span className={`oxmap-tier-pill is-${r.match_tier}`}>{r.match_tier?.toUpperCase()}</span>
                        <div className="oxmap-mono-muted">{r.record_id}</div>
                      </td>
                      <td>
                        <strong>{r.acronym}</strong>
                        <div className="oxmap-mono-muted">{r.psi_id || r.campaign}</div>
                      </td>
                      <td>{r.oxygen_pct !== null ? `${r.oxygen_pct.toFixed(1)}%` : 'Not reported'}</td>
                      <td>{formatPressureValue(r.pressure_atm, pressureUnit)}</td>
                      <td>{r.gravity_g !== null ? `${r.gravity_g.toFixed(2)}g` : r.gravity}</td>
                      <td>{r.fuel || 'Not reported'}</td>
                      <td>{r.airflow_cm_s !== null ? `${r.airflow_cm_s.toFixed(1)} cm/s` : 'Not reported'}</td>
                      <td className={r.has_usable_outcome ? 'ox-val-strong' : 'ox-val-muted'}>
                        {r.outcome || 'Not reported'}
                      </td>
                      <td>{r.burn_time_s !== null ? `${r.burn_time_s} s` : 'Not reported'}</td>
                      <td>
                        <span className={`oxmap-valid-pill is-${r.validation_status}`}>{r.evidence_status}</span>
                      </td>
                    </tr>
                  ))}
                  {analysis.matching_executed.length === 0 && (
                    <tr>
                      <td colSpan={10} className="oxmap-empty-row">
                        0 executed experimental runs fall within ±{toleranceO2}% O₂ and ±{toleranceAtm} atm. Switch to &quot;Partial Axis &amp; Nearest&quot; to inspect O₂-only, P-only, or nearest proxy experiments.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}

            {activeResultTab === 'partial' && (
              <table className="oxmap-table">
                <thead>
                  <tr>
                    <th>Bucket</th>
                    <th>Investigation</th>
                    <th>O₂ (%)</th>
                    <th>Pressure ({pressureUnit})</th>
                    <th>Fuel</th>
                    <th>Outcome</th>
                    <th>Source</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ...analysis.matching_o2_only.slice(0, 40),
                    ...analysis.matching_pressure_only.slice(0, 40),
                    ...(analysis.matching_executed.length === 0 ? analysis.nearest_executed : []),
                  ].map((r) => (
                    <tr
                      key={r.point_id}
                      className={selectedPoint?.point_id === r.point_id ? 'is-selected' : ''}
                      onClick={() => handleInspectFromTable(r)}
                    >
                      <td>
                        <span className={`oxmap-tier-pill is-${r.match_tier || 'outside'}`}>
                          {(r.match_tier || 'nearest').replace('_', ' ').toUpperCase()}
                        </span>
                      </td>
                      <td>
                        <strong>{r.acronym}</strong> <span className="oxmap-mono-muted">{r.record_id}</span>
                      </td>
                      <td>{r.oxygen_pct !== null ? `${r.oxygen_pct.toFixed(1)}%` : 'Not reported'}</td>
                      <td>{formatPressureValue(r.pressure_atm, pressureUnit)}</td>
                      <td>{r.fuel || 'Not reported'}</td>
                      <td>{r.outcome || 'Not reported'}</td>
                      <td>{r.evidence_status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {activeResultTab === 'matrix' && (
              <table className="oxmap-table">
                <thead>
                  <tr>
                    <th>Category</th>
                    <th>Investigation</th>
                    <th>O₂ (%)</th>
                    <th>Pressure ({pressureUnit})</th>
                    <th>Gravity</th>
                    <th>Status</th>
                    <th>Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {[...analysis.matching_planned, ...analysis.matching_matrix_conditions].map((r) => (
                    <tr
                      key={r.point_id}
                      className={selectedPoint?.point_id === r.point_id ? 'is-selected' : ''}
                      onClick={() => handleInspectFromTable(r)}
                    >
                      <td>
                        <span className="oxmap-kind-pill">
                          {r.is_planned_no_data ? 'PLANNED (NO DATA)' : 'MATRIX SUMMARY'}
                        </span>
                      </td>
                      <td>
                        <strong>{r.acronym}</strong> — {r.name}
                      </td>
                      <td>{r.oxygen_pct !== null ? `${r.oxygen_pct.toFixed(1)}%` : 'Not reported'}</td>
                      <td>{formatPressureValue(r.pressure_atm, pressureUnit)}</td>
                      <td>{r.gravity_g !== null ? `${r.gravity_g.toFixed(3)}g` : r.gravity}</td>
                      <td>{r.evidence_status}</td>
                      <td>{r.note || r.outcome_note || 'KB test matrix boundary'}</td>
                    </tr>
                  ))}
                  {analysis.matching_planned.length === 0 && analysis.matching_matrix_conditions.length === 0 && (
                    <tr>
                      <td colSpan={7} className="oxmap-empty-row">
                        0 KB matrix summaries or planned missions fall inside the current tolerance box.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </main>

      {explorerOpen && (
        <InvestigationExplorerModal
          isOpen={explorerOpen}
          onClose={() => setExplorerOpen(false)}
        />
      )}

      <CriteriaAuditModal isOpen={showAudit} onClose={() => setShowAudit(false)} />

      <EvidenceAIAssistant
        isOpen={showAI}
        onClose={() => setShowAI(false)}
        analysis={analysis}
        onAsk={handleAskAI}
      />
    </div>
  );
}
