'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import SimulationTopBar from '@/components/layout/SimulationTopBar';
import InvestigationExplorerModal, {
  type ArchiveConditionPayload,
  type ArchiveStationLaunchPayload,
} from '@/components/station/InvestigationExplorerModal';
import { queuePendingStationLaunch } from '@/ui/InvestigationExplorer.js';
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
  generateReproducibleJsonReport,
  generateReproducibleMarkdownReport,
  getMergedCitationsRegistry,
  getSnapshotEvidencePayload,
  matchesEvidenceFilters,
  pressureFromAtm,
  pressureToAtm,
} from '@/lib/oxygenEvidenceMap';
import {
  HabitatScenarioTarget,
  SimulatorSlug,
  createEvidenceSimulatorHandoff,
} from '@/lib/evidenceSimulationBridge';
import { OxygenScatterPlot } from './OxygenScatterPlot';
import { EvidenceInspectorDrawer } from './EvidenceInspectorDrawer';
import { EvidenceCoverageAnalytics } from './EvidenceCoverageAnalytics';
import { ExperimentalSimulationComparison } from './ExperimentalSimulationComparison';
import { PhysicsModelPanel } from './PhysicsModelPanel';
import { ParameterSensitivityPanel } from './ParameterSensitivityPanel';
import { ResearchGapWorkbench } from './ResearchGapWorkbench';
import { NasaStandardsAndSourcesPanel, type NasaPanelTab } from './NasaStandardsAndSourcesPanel';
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
  const analyzeReqSeqRef = useRef<number>(0);

  // Synchronous hydration from compiled Scientific Data Engine snapshot — never 0 / 0
  const [payloadMeta, setPayloadMeta] = useState<EvidenceMapPointsPayload>(INITIAL_SNAPSHOT);
  const [points, setPoints] = useState<EvidenceRecord[]>(INITIAL_SNAPSHOT.points);
  const [isOnline, setIsOnline] = useState<boolean>(false);
  const [syncState, setSyncState] = useState<'syncing' | 'live' | 'offline'>('syncing');
  const [apiError, setApiError] = useState<string | null>(null);
  const [syncNonce, setSyncNonce] = useState<number>(0);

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
  const [geometryQuery, setGeometryQuery] = useState<string>('');
  const [airflowMinText, setAirflowMinText] = useState<string>('');
  const [airflowMaxText, setAirflowMaxText] = useState<string>('');
  const [ignitionQuery, setIgnitionQuery] = useState<string>('');
  const [temperatureQuery, setTemperatureQuery] = useState<string>('');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState<boolean>(false);
  const [showMatrixConditions, setShowMatrixConditions] = useState<boolean>(true);
  const [showPlannedMarkers, setShowPlannedMarkers] = useState<boolean>(true);

  // UI inspection & multi-run pinning state
  const [selectedPoint, setSelectedPoint] = useState<EvidenceRecord | null>(null);
  const [pinnedRecords, setPinnedRecords] = useState<EvidenceRecord[]>([]);
  const [hoveredPoint, setHoveredPoint] = useState<EvidenceRecord | null>(null);
  const [activeResultTab, setActiveResultTab] = useState<ResultTab>('runs');
  const [explorerOpen, setExplorerOpen] = useState<boolean>(false);
  const [explorerInitialInvId, setExplorerInitialInvId] = useState<string | null>(null);
  const [showAudit, setShowAudit] = useState<boolean>(false);
  const [showAI, setShowAI] = useState<boolean>(false);
  const [backendAnalysis, setBackendAnalysis] = useState<EvidenceAnalysisResult | null>(null);
  const [nasaPanelTab, setNasaPanelTab] = useState<NasaPanelTab>('sources');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab');
    const hash = window.location.hash;
    if (tabParam === 'std6001' || hash === '#std6001-divergence') {
      setNasaPanelTab('std6001');
    } else if (tabParam === 'citations') {
      setNasaPanelTab('citations');
    } else if (tabParam === 'sources' || hash === '#nasa-sources') {
      setNasaPanelTab('sources');
    }
    if (tabParam === 'std6001' || tabParam === 'sources' || tabParam === 'citations' || hash === '#std6001-divergence' || hash === '#nasa-sources') {
      window.setTimeout(() => {
        document.getElementById('std6001-divergence')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 150);
    }
  }, []);

  useEffect(() => {
    const expBtn = document.getElementById('btn-open-nasa-explorer');
    const auditBtn = document.getElementById('btn-criteria-audit');
    const fsBtn = document.getElementById('btn-fullscreen');
    const onExp = () => {
      setExplorerOpen((prev) => {
        if (!prev) setExplorerInitialInvId(null);
        return !prev;
      });
    };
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

  useEffect(() => {
    const expBtn = document.getElementById('btn-open-nasa-explorer');
    if (!expBtn) return;
    expBtn.classList.toggle('active', explorerOpen);
    expBtn.setAttribute('aria-expanded', explorerOpen ? 'true' : 'false');
    expBtn.setAttribute('aria-pressed', explorerOpen ? 'true' : 'false');
  }, [explorerOpen]);

  // Sync live backend engine non-blockingly with AbortController & schema verification
  useEffect(() => {
    const controller = new AbortController();
    const service = dataServiceRef.current ?? new NASADataService();
    dataServiceRef.current = service;

    async function syncLiveDataset() {
      setSyncState('syncing');
      try {
        const res = await service.getEvidenceMapPoints(controller.signal);
        if (controller.signal.aborted) return;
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
          setApiError(live ? null : res.apiError || 'API sync unavailable — verified offline snapshot active');
        } else {
          setIsOnline(false);
          setSyncState('offline');
          setApiError('API payload failed schema verification — verified offline snapshot active');
        }
      } catch (err: any) {
        if (err?.name === 'AbortError' || controller.signal.aborted) return;
        setIsOnline(false);
        setSyncState('offline');
        setApiError('API sync unavailable — verified offline snapshot active');
      }
    }

    syncLiveDataset();
    return () => {
      controller.abort();
    };
  }, [syncNonce]);

  const parsedAirflowMin = airflowMinText.trim() !== '' && !Number.isNaN(Number(airflowMinText)) ? Number(airflowMinText) : null;
  const parsedAirflowMax = airflowMaxText.trim() !== '' && !Number.isNaN(Number(airflowMaxText)) ? Number(airflowMaxText) : null;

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
      geometry_query: geometryQuery.trim() || null,
      airflow_min: parsedAirflowMin,
      airflow_max: parsedAirflowMax,
      ignition_query: ignitionQuery.trim() || null,
      temperature_query: temperatureQuery.trim() || null,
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
      geometryQuery,
      parsedAirflowMin,
      parsedAirflowMax,
      ignitionQuery,
      temperatureQuery,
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
      outcomeFilter !== 'ALL' ||
      geometryQuery.trim() ||
      parsedAirflowMin !== null ||
      parsedAirflowMax !== null ||
      ignitionQuery.trim() ||
      temperatureQuery.trim(),
  );

  const filteredCoverage = useMemo(
    () => computeFilteredCoverageAnalytics(filteredPoints, payloadMeta.coverage_analytics),
    [filteredPoints, payloadMeta.coverage_analytics],
  );

  // Reconcile with live FastAPI endpoint using AbortController + request sequence guard
  useEffect(() => {
    if (!isOnline || !dataServiceRef.current) {
      setBackendAnalysis(null);
      return;
    }
    const seqId = ++analyzeReqSeqRef.current;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await dataServiceRef.current.analyzeEvidenceConditions(
          {
            o2_pct: o2Pct,
            pressure_atm: pressureAtm,
            ...analyzeOptions,
          },
          points,
          controller.signal,
        );
        if (controller.signal.aborted || seqId !== analyzeReqSeqRef.current) return;
        if (res?.verdict) {
          setBackendAnalysis(res);
          const live = Boolean(res.isOnline);
          setIsOnline(live);
          if (!live && res.apiError) setApiError(res.apiError);
        }
      } catch (err: any) {
        if (err?.name === 'AbortError' || controller.signal.aborted || seqId !== analyzeReqSeqRef.current) return;
        setApiError('API sync unavailable — verified offline snapshot active');
      }
    }, 90);

    return () => {
      controller.abort();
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

  const handleManualTarget = useCallback((nextO2: number, nextAtm: number) => {
    const clampedO2 = Math.max(0, Math.min(100, Number(nextO2)));
    const clampedAtm = Math.max(0.05, Math.min(5.2, Number(nextAtm)));
    setO2Pct(clampedO2);
    setPressureAtm(clampedAtm);
    const matchingPreset = HABITAT_PRESETS.find(
      (p) => Math.abs(p.o2_pct - clampedO2) < 0.25 && Math.abs(p.pressure_atm - clampedAtm) < 0.008,
    );
    setActivePresetId(matchingPreset ? matchingPreset.id : null);
  }, []);

  const handleFilterInvestigationFromArchive = useCallback((invId: string) => {
    setInvestigationFilter(invId);
    setCampaignFilter('ALL');
    setExplorerOpen(false);
    setExplorerInitialInvId(null);
    document.querySelector('.oxmap-workstation')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const handleApplyArchiveCondition = useCallback(
    (condition: ArchiveConditionPayload) => {
      const nextO2 = condition.o2Pct !== null ? condition.o2Pct : o2Pct;
      const nextAtm = condition.pressureAtm !== null ? condition.pressureAtm : pressureAtm;
      handleManualTarget(nextO2, nextAtm);
      if (condition.gravityG !== null) {
        setTargetGravityG(condition.gravityG);
      }
      if (condition.airflowCmS !== null) {
        setTargetAirflowCmS(condition.airflowCmS);
      }
      if (condition.material) {
        setTargetMaterial(condition.material);
      }
      setExplorerOpen(false);
      setExplorerInitialInvId(null);
      document.querySelector('.oxmap-workstation')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
    [handleManualTarget, o2Pct, pressureAtm],
  );

  const handleLaunchArchiveInStation = useCallback(
    (simConfig: ArchiveStationLaunchPayload) => {
      queuePendingStationLaunch(simConfig);
      setExplorerOpen(false);
      setExplorerInitialInvId(null);
      router.push('/station');
    },
    [router],
  );

  const handleSelectPoint = useCallback((pt: EvidenceRecord) => {
    setSelectedPoint(pt);
  }, []);

  const handleInspectFromTable = (pt: EvidenceRecord) => {
    setSelectedPoint(pt);
    inspectorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const handleToggleComparePin = useCallback((pt: EvidenceRecord) => {
    setPinnedRecords((prev) => {
      if (prev.some((x) => x.point_id === pt.point_id)) {
        return prev.filter((x) => x.point_id !== pt.point_id);
      }
      if (prev.length >= 4) {
        return [...prev.slice(1), pt];
      }
      return [...prev, pt];
    });
  }, []);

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
    setGeometryQuery('');
    setAirflowMinText('');
    setAirflowMaxText('');
    setIgnitionQuery('');
    setTemperatureQuery('');
  };

  const triggerDownload = (content: string, mime: string, filename: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleDownloadCsv = (mode: 'matched' | 'all_filtered') => {
    const csv = generateEvidenceCsvReport(analysis, mode, filteredPoints, payloadMeta.coverage_analytics);
    triggerDownload(
      csv,
      'text/csv;charset=utf-8;',
      `pyros-evidence-${mode}-${o2Pct.toFixed(0)}o2-${pressureAtm.toFixed(2)}atm.csv`,
    );
  };

  const handleDownloadJsonReport = () => {
    const jsonText = generateReproducibleJsonReport(
      analysis,
      payloadMeta.coverage_analytics,
      isOnline ? 'live_scientific_data_engine' : 'offline_snapshot',
    );
    triggerDownload(
      jsonText,
      'application/json;charset=utf-8;',
      `pyros-reproducible-report-${o2Pct.toFixed(0)}o2-${pressureAtm.toFixed(2)}atm.json`,
    );
  };

  const handleDownloadMarkdownReport = () => {
    const mdText = generateReproducibleMarkdownReport(
      analysis,
      payloadMeta.coverage_analytics,
      isOnline ? 'live_scientific_data_engine' : 'offline_snapshot',
    );
    triggerDownload(
      mdText,
      'text/markdown;charset=utf-8;',
      `pyros-reproducible-report-${o2Pct.toFixed(0)}o2-${pressureAtm.toFixed(2)}atm.md`,
    );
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
  const mergedCitationsRegistry = useMemo(
    () => getMergedCitationsRegistry(payloadMeta.citations_registry),
    [payloadMeta.citations_registry],
  );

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
        showControlsBtn={false}
        showFullscreenBtn={true}
      />

      <main className="oxmap-shell">
        {/* Hero Header & Non-Zero Unified Telemetry Strip */}
        <header className="oxmap-hero oxmap-card">
          <div className="hud-terminal-notch" aria-hidden="true" />
          <div className="oxmap-hero-copy">
            <div className="oxmap-kicker-row">
              <span className="oxmap-kicker">UNIFIED NASA PSI + UPLOADED EXPERIMENTAL DATASET + NTRS ARCHIVE</span>
              <span className={`oxmap-sync-pill is-${syncState}`} aria-live="polite">
                {syncState === 'live'
                  ? `LIVE SCIENTIFIC DATA ENGINE · ${baseCov.total_individual_runs.toLocaleString()} RUNS`
                  : syncState === 'syncing'
                    ? `SNAPSHOT LOADED (${baseCov.total_individual_runs.toLocaleString()} RUNS) · SYNCING API…`
                    : `API SYNC UNAVAILABLE · VERIFIED OFFLINE SNAPSHOT (${baseCov.total_individual_runs.toLocaleString()} RUNS)`}
              </span>
            </div>
            {apiError && !isOnline && (
              <div className="oxmap-api-error-banner" role="status" aria-live="polite">
                <span>
                  API sync unavailable — verified offline snapshot active ({apiError})
                </span>
                <button
                  type="button"
                  className="oxmap-btn-secondary"
                  onClick={() => setSyncNonce((n) => n + 1)}
                >
                  Retry API Sync
                </button>
              </div>
            )}
            <div className="oxmap-hero-title-row">
              <h1>Project Pyros Oxygen &amp; Pressure Evidence Map</h1>
              <div className="oxmap-topbar-actions">
                <button type="button" className="oxmap-topbar-btn" onClick={() => setShowAudit(true)}>
                  NASA-STD-6001 Audit
                </button>
                <button
                  type="button"
                  className="oxmap-topbar-btn"
                  onClick={() => {
                    setNasaPanelTab('sources');
                    document.getElementById('std6001-divergence')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                >
                  11 NASA Sources ↓
                </button>
                <button type="button" className="oxmap-topbar-btn" onClick={() => handleDownloadCsv('matched')}>
                  Export CSV
                </button>
                <button type="button" className="oxmap-topbar-btn" onClick={handleDownloadJsonReport}>
                  Report JSON
                </button>
                <button type="button" className="oxmap-topbar-btn" onClick={handleDownloadMarkdownReport}>
                  Report MD
                </button>
                {hasActiveFilters && (
                  <button type="button" className="oxmap-topbar-btn" onClick={() => handleDownloadCsv('all_filtered')}>
                    Filtered Pool ({filteredPoints.length})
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
                {analysis.verdict.reconciliation.matched_total_count.toLocaleString()} / {analysis.verdict.reconciliation.total_pool_runs.toLocaleString()} Runs
              </strong>
              <span className="oxmap-tele-sub">
                Exact: {analysis.verdict.reconciliation.exact_matches_count} · Close: {analysis.verdict.reconciliation.close_matches_count} · Outside: {analysis.verdict.reconciliation.outside_window_count.toLocaleString()} · Missing-both: {analysis.verdict.reconciliation.missing_both_axes_count}
              </span>
            </div>

            <div className="oxmap-tele-card">
              <span className="oxmap-tele-label">Evidence Classification</span>
              <strong className={`oxmap-tele-val is-${analysis.verdict.tone}`}>
                {analysis.verdict.classification}
              </strong>
              <span className="oxmap-tele-sub">
                O₂-only: {analysis.verdict.reconciliation.o2_only_matches_count} · P-only: {analysis.verdict.reconciliation.pressure_only_matches_count} · Missing-axis: {analysis.verdict.reconciliation.total_missing_any_axis_count} · Planned: {analysis.verdict.planned_in_box_count}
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

              <div style={{ marginTop: 8 }}>
                <button
                  type="button"
                  className="oxmap-btn-secondary"
                  aria-expanded={showAdvancedFilters}
                  onClick={() => setShowAdvancedFilters((v) => !v)}
                >
                  {showAdvancedFilters ? 'Hide Advanced Filters' : 'More Filters (Geometry / Airflow / Ignition / Temp)'}
                </button>
                {showAdvancedFilters && (
                  <div className="oxmap-adv-filter-grid">
                    <label>
                      <span>Geometry Search</span>
                      <input
                        type="text"
                        placeholder="sheet, rod, wire..."
                        value={geometryQuery}
                        onChange={(e) => setGeometryQuery(e.target.value)}
                        className="oxmap-input"
                      />
                    </label>
                    <label>
                      <span>Airflow Min (cm/s)</span>
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        placeholder="e.g. 0"
                        value={airflowMinText}
                        onChange={(e) => setAirflowMinText(e.target.value)}
                        className="oxmap-input"
                      />
                    </label>
                    <label>
                      <span>Airflow Max (cm/s)</span>
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        placeholder="e.g. 30"
                        value={airflowMaxText}
                        onChange={(e) => setAirflowMaxText(e.target.value)}
                        className="oxmap-input"
                      />
                    </label>
                    <label>
                      <span>Ignition Search</span>
                      <input
                        type="text"
                        placeholder="hot wire, spark..."
                        value={ignitionQuery}
                        onChange={(e) => setIgnitionQuery(e.target.value)}
                        className="oxmap-input"
                      />
                    </label>
                    <label>
                      <span>Temp / Sensor Query</span>
                      <input
                        type="text"
                        placeholder="295, radiometer..."
                        value={temperatureQuery}
                        onChange={(e) => setTemperatureQuery(e.target.value)}
                        className="oxmap-input"
                      />
                    </label>
                  </div>
                )}
              </div>
            </div>
          </aside>

          {/* Right Main Interactive Plot + Hover Preview */}
          <div className="oxmap-plot-column">
            <OxygenScatterPlot
              points={filteredPoints}
              matchedPointIds={matchedPointIds}
              exactPointIds={exactPointIds}
              reconciliation={analysis.verdict.reconciliation}
              matrixCount={analysis.filtered_pool_counts.test_matrix_conditions}
              plannedCount={analysis.filtered_pool_counts.planned_investigations}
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

          <PhysicsModelPanel
            spec={analysis.physics_models}
            gravityG={targetGravityG}
            citationsRegistry={mergedCitationsRegistry}
            onLaunchSimulator={handleLaunchHabitatSim}
          />
        </section>

        {/* Multi-Parameter Scientific Evidence Gap Analyzer & Hypothetical Proposals (Sections 11.6 & 6) */}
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

          {analysis.gap_analysis.hypothetical_proposals?.length > 0 && (
            <div className="oxmap-proposals-block">
              <div className="oxmap-block-head" style={{ marginTop: 14, marginBottom: 8 }}>
                <span className="oxmap-panel-eyebrow">
                  HYPOTHETICAL RESEARCH PROPOSALS TO CLOSE GAPS (NOT APPROVED NASA EXPERIMENTS)
                </span>
              </div>
              <div className="oxmap-proposals-grid">
                {analysis.gap_analysis.hypothetical_proposals.map((prop) => (
                  <article key={prop.proposal_id} className="oxmap-proposal-card">
                    <div className="oxmap-proposal-head">
                      <span className="oxmap-hypothetical-badge">{prop.proposal_badge}</span>
                      <h4>{prop.title || prop.research_gap}</h4>
                    </div>
                    {prop.identified_gap && prop.identified_gap.length > 0 && (
                      <p><strong>Identified Gaps ({prop.proposal_id}):</strong> {prop.identified_gap.join(' · ')}</p>
                    )}
                    <div className="oxmap-proposal-params">
                      <strong>Target Regime:</strong>{' '}
                      {prop.proposed_parameters.o2_pct.toFixed(1)}% O₂ · {prop.proposed_parameters.pressure_psi} psi ({prop.proposed_parameters.pressure_atm} atm) ·{' '}
                      {prop.proposed_parameters.gravity_g.toFixed(3)}g · Material: {prop.proposed_parameters.material} · Airflow: {prop.proposed_parameters.airflow_cm_s} cm/s
                    </div>
                    <p><strong>Scientific Rationale:</strong> {prop.scientific_rationale || prop.scientific_justification}</p>
                    <p><strong>Supporting Proxies:</strong> {prop.supporting_background_evidence || prop.existing_supporting_evidence}</p>
                    {prop.primary_independent_variables && (
                      <p><strong>Primary Independent Variables:</strong> {prop.primary_independent_variables.join(', ')}</p>
                    )}
                    <p><strong>Required Measurements:</strong> {(prop.required_measurements || prop.missing_measurements).join(', ')}</p>
                    {prop.validation_criteria && (
                      <p><strong>Validation Criteria:</strong> {prop.validation_criteria}</p>
                    )}
                    <p><strong>Research Value:</strong> {prop.expected_research_value}</p>
                    <p className="oxmap-mono-muted">
                      <strong>Limitations:</strong> {prop.limitations}
                      {prop.feasibility_note ? ` · Feasibility: ${prop.feasibility_note}` : ''}
                    </p>
                  </article>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Contextual Multi-Representation Evidence Inspector Drawer */}
        <div ref={inspectorRef}>
          <EvidenceInspectorDrawer
            record={selectedPoint}
            habitatScenario={habitatScenario}
            toleranceO2={toleranceO2}
            toleranceAtm={toleranceAtm}
            pressureUnit={pressureUnit}
            citationsRegistry={mergedCitationsRegistry}
            isComparePinned={Boolean(selectedPoint && pinnedRecords.some((p) => p.point_id === selectedPoint.point_id))}
            pinnedCount={pinnedRecords.length}
            onToggleComparePin={handleToggleComparePin}
            onClose={() => setSelectedPoint(null)}
            onOpenInvestigationExplorer={(invId) => {
              setExplorerInitialInvId(invId || null);
              setExplorerOpen(true);
            }}
          />
        </div>

        {/* Integrated Experimental vs Simulation Comparison View */}
        <ExperimentalSimulationComparison
          selectedRecord={selectedPoint}
          candidateRecords={
            analysis.matching_executed.length > 0
              ? analysis.matching_executed
              : analysis.nearest_executed
          }
          habitatScenario={habitatScenario}
          onSelectRecord={handleSelectPoint}
        />

        {/* Interactive Parameter Sensitivity & Empirical Bounds Explorer */}
        <ParameterSensitivityPanel
          sensitivity={analysis.parameter_sensitivity}
          targetO2={o2Pct}
          targetAtm={pressureAtm}
          targetGravityG={targetGravityG}
          onJumpO2={(nextO2) => handleManualTarget(nextO2, pressureAtm)}
          onJumpPressureAtm={(nextAtm) => handleManualTarget(o2Pct, nextAtm)}
          onJumpGravity={(nextG) => setTargetGravityG(nextG)}
        />

        {/* Dynamic Dataset Coverage & Canonical 6-Bucket Reconciliation Card */}
        <EvidenceCoverageAnalytics
          baseCoverage={payloadMeta.coverage_analytics}
          filteredCoverage={filteredCoverage}
          reconciliation={analysis.verdict.reconciliation}
          datasetIdentity={payloadMeta.dataset_identity}
          pressureUnit={pressureUnit}
          hasActiveFilters={hasActiveFilters}
        />

        {/* Verified 11 Official NASA Resources & NASA-STD-6001B Divergence Matrix */}
        <NasaStandardsAndSourcesPanel
          activeTab={nasaPanelTab}
          onTabChange={setNasaPanelTab}
          targetO2={o2Pct}
          targetPressureAtm={pressureAtm}
          targetGravityG={targetGravityG}
          onFilterInvestigation={(invId) => {
            setInvestigationFilter(invId);
            setCampaignFilter('ALL');
            document.querySelector('.oxmap-workstation')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
          onFilterCampaign={(camp) => {
            setCampaignFilter(camp);
            setInvestigationFilter('ALL');
            document.querySelector('.oxmap-workstation')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
          onOpenAuditModal={() => setShowAudit(true)}
        />

        {/* Multi-Run Comparison Queue & 10-Regime Coverage Matrix */}
        <ResearchGapWorkbench
          coverageMatrix={analysis.coverage_matrix || analysis.gap_analysis.coverage_matrix}
          pinnedRecords={pinnedRecords}
          pressureUnit={pressureUnit}
          onSelectRecord={handleInspectFromTable}
          onUnpinRecord={(pid) => setPinnedRecords((prev) => prev.filter((p) => p.point_id !== pid))}
          onClearPins={() => setPinnedRecords([])}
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
                Matched Individual Runs ({analysis.verdict.reconciliation.matched_total_count} / {analysis.verdict.reconciliation.total_pool_runs})
              </button>
              <button
                type="button"
                className={activeResultTab === 'partial' ? 'is-active' : ''}
                onClick={() => setActiveResultTab('partial')}
              >
                Partial &amp; Missing ({analysis.verdict.reconciliation.o2_only_matches_count} O₂-only · {analysis.verdict.reconciliation.pressure_only_matches_count} P-only · {analysis.verdict.reconciliation.missing_both_axes_count} missing-both · {analysis.verdict.reconciliation.total_missing_any_axis_count} total missing-axis)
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
                      tabIndex={0}
                      className={selectedPoint?.point_id === r.point_id ? 'is-selected' : ''}
                      onClick={() => handleInspectFromTable(r)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleInspectFromTable(r);
                        }
                      }}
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
                    ...analysis.matching_missing_both,
                    ...analysis.matching_o2_only.slice(0, 40),
                    ...analysis.matching_pressure_only.slice(0, 40),
                    ...(analysis.matching_executed.length === 0 ? analysis.nearest_executed : []),
                  ].map((r) => (
                    <tr
                      key={r.point_id}
                      tabIndex={0}
                      className={selectedPoint?.point_id === r.point_id ? 'is-selected' : ''}
                      onClick={() => handleInspectFromTable(r)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleInspectFromTable(r);
                        }
                      }}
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
                      tabIndex={0}
                      className={selectedPoint?.point_id === r.point_id ? 'is-selected' : ''}
                      onClick={() => handleInspectFromTable(r)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleInspectFromTable(r);
                        }
                      }}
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
          onClose={() => {
            setExplorerOpen(false);
            setExplorerInitialInvId(null);
          }}
          initialInvestigationId={explorerInitialInvId}
          activeInvestigationFilter={investigationFilter}
          dataService={dataServiceRef.current}
          ntrsInvestigations={payloadMeta.investigations}
          citationsRegistry={mergedCitationsRegistry}
          points={points}
          onFilterOnMap={handleFilterInvestigationFromArchive}
          onApplyTestCondition={handleApplyArchiveCondition}
          onLaunchInStation={handleLaunchArchiveInStation}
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
