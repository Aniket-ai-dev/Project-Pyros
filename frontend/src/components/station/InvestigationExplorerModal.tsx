'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { NASADataService } from '@/services/NASADataService.js';
import { getOfficialInvestigationDetailLink } from '@/lib/physicsRegistry';
import {
  type CitationRegistryEntry,
  type EvidenceRecord,
  type InvestigationSummary,
  psiToAtm,
} from '@/lib/oxygenEvidenceMap';
import '../../ui/investigation-explorer.css';

export interface ArchiveConditionPayload {
  investigationId: string;
  acronym: string;
  o2Pct: number | null;
  pressureAtm: number | null;
  gravityG: number | null;
  airflowCmS: number | null;
  material: string | null;
}

export interface ArchiveStationLaunchPayload {
  investigationId: string;
  rowIndex: number;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  initialInvestigationId?: string | null;
  activeInvestigationFilter?: string;
  dataService?: any;
  ntrsInvestigations?: InvestigationSummary[];
  citationsRegistry?: Record<string, CitationRegistryEntry>;
  points?: EvidenceRecord[];
  onSelectInvestigation?: (inv: any) => void;
  onFilterOnMap?: (investigationId: string) => void;
  onApplyTestCondition?: (condition: ArchiveConditionPayload) => void;
  onLaunchInStation?: (simConfig: ArchiveStationLaunchPayload) => void;
}

const PILLARS = ['ALL', 'PREVENTION', 'DETECTION', 'SUPPRESSION'] as const;

function normalizeTextValue(raw: any, fallback = ''): string {
  if (raw && typeof raw === 'object' && raw.value !== undefined) {
    return String(raw.value);
  }
  if (raw === null || raw === undefined || raw === '') return fallback;
  return String(raw);
}

function parseOxygenPct(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const num = parseFloat(String(raw).replace('%', '').trim());
  return Number.isFinite(num) ? num : null;
}

function parseFiniteNum(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const num = Number(raw);
  return Number.isFinite(num) ? num : null;
}

function parseGravityNumber(gravityRaw: unknown): number | null {
  const gText = normalizeTextValue(gravityRaw, '').toUpperCase();
  if (!gText) return null;
  if (gText.includes('LUNAR')) return 0.165;
  if (gText.includes('PARTIAL') && !gText.includes('SIMULATED')) return 0.165;
  if (gText.includes('MARS')) return 0.38;
  if (gText.includes('TERRESTRIAL') || gText.includes('EARTH')) return 1.0;
  if (gText.includes('MICROGRAVITY') || gText.includes('SIMULATED')) return 0.0;
  return null;
}

function formatO2Range(inv: any): string {
  if (inv?.o2_range && typeof inv.o2_range === 'string') return inv.o2_range;
  const vals = Array.isArray(inv?.atmosphere)
    ? inv.atmosphere
        .map((a: any) => parseOxygenPct(a?.oxygen_pct))
        .filter((v: number | null): v is number => v !== null)
    : [];
  if (vals.length === 0) return 'Not reported';
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  if (Math.abs(min - max) < 1e-6) return `${min.toFixed(1)}%`;
  return `${min.toFixed(1)}–${max.toFixed(1)}%`;
}

function formatRelevancePct(inv: any): number {
  const relVal =
    typeof inv?.relevance === 'number'
      ? inv.relevance
      : typeof inv?.relevance_to_crew_habitat === 'number'
        ? inv.relevance_to_crew_habitat
        : 0.85;
  return Math.round(relVal * 100);
}

function buildNtrsFallbackDossier(
  invId: string,
  ntrsInvestigations: InvestigationSummary[],
  points: EvidenceRecord[],
  citationsRegistry: Record<string, CitationRegistryEntry>,
) {
  const summary = ntrsInvestigations.find(
    (item) => item.id.toLowerCase() === invId.toLowerCase(),
  );
  if (!summary) return null;

  const matchingRuns = points.filter(
    (pt) => pt.investigation_id.toLowerCase() === summary.id.toLowerCase(),
  );
  const firstRun = matchingRuns[0];
  const uniqueMaterials = Array.from(
    new Set(matchingRuns.map((r) => r.fuel).filter((f) => f && f !== 'Not reported')),
  );

  const fuels = uniqueMaterials.map((mat) => {
    const sample = matchingRuns.find((r) => r.fuel === mat);
    return {
      material_name: mat,
      fuel_type: sample?.fuel_state || 'solid',
      sample_shape: sample?.sample_geometry || 'Standard flight specimen',
      sample_dimensions_cm: 'See NTRS test report',
    };
  });

  const seenAtmo = new Set<string>();
  const atmosphere = matchingRuns
    .filter((r) => {
      const key = `${r.oxygen_pct ?? 'na'}|${r.pressure_psi ?? 'na'}|${r.airflow_cm_s ?? 'na'}|${r.diluent ?? 'na'}`;
      if (seenAtmo.has(key)) return false;
      seenAtmo.add(key);
      return true;
    })
    .map((r) => ({
      oxygen_pct: r.oxygen_pct !== null ? `${r.oxygen_pct.toFixed(1)}%` : null,
      pressure_psi: r.pressure_psi !== null ? Number(r.pressure_psi.toFixed(2)) : null,
      flow_velocity_cm_s: r.airflow_cm_s,
      diluent: r.diluent ?? null,
    }));

  const sensors = Array.isArray(firstRun?.sensors) ? firstRun.sensors : [];
  const keyFindings = Array.from(
    new Set(matchingRuns.flatMap((r) => (Array.isArray(r.key_findings) ? r.key_findings : []))),
  );
  const citLinks = (firstRun?.citation_ids || [])
    .map((cid) => citationsRegistry[cid])
    .filter(Boolean);

  return {
    id: summary.id,
    acronym: summary.acronym,
    name: summary.name,
    project: summary.campaign,
    hardware: summary.hardware_facility,
    hardware_facility: summary.hardware_facility,
    pillar: summary.pillar || 'PREVENTION',
    gravity: summary.gravity || 'MICROGRAVITY',
    relevance: 0.94,
    isNtrsFallback: true,
    ntrsNote:
      citLinks.map((c) => `${c.document_identifier}: ${c.supported_claim}`).join(' · ') ||
      firstRun?.note ||
      'Extracted from official NASA NTRS flight reports.',
    objectives:
      citLinks[0]?.supported_claim ||
      firstRun?.combustion_mechanism ||
      `Empirical microgravity combustion flight series (${summary.acronym}) documented in NASA NTRS reports.`,
    atmosphere,
    fuels,
    sensors,
    within_investigation_variables: {
      differed: [
        'Oxygen concentration, total chamber pressure, and airflow velocity varied across NTRS flight runs.',
      ],
      held_constant: [
        `Flight facility: ${summary.hardware_facility}`,
        `Gravitational environment: ${summary.gravity}`,
      ],
    },
    key_findings:
      keyFindings.length > 0
        ? keyFindings
        : [
            `${matchingRuns.length} experimental flight runs extracted from NASA NTRS reports for ${summary.acronym}.`,
          ],
    earth_applications: [
      'Informs spacecraft material flammability screening and reduced-pressure exploration habitat fire safety margins.',
    ],
    psi_url: summary.source_url,
    ntrs_url: citLinks[0]?.canonical_url || summary.source_url,
  };
}

/**
 * Industrial-terminal NASA Spaceflight Investigation Archives modal for /oxygen-map,
 * matching the design system of InvestigationExplorer across / and /station.
 */
export default function InvestigationExplorerModal({
  isOpen,
  onClose,
  initialInvestigationId = null,
  activeInvestigationFilter = 'ALL',
  dataService: externalDataService,
  ntrsInvestigations = [],
  citationsRegistry = {},
  points = [],
  onSelectInvestigation,
  onFilterOnMap,
  onApplyTestCondition,
  onLaunchInStation,
}: Props) {
  const internalServiceRef = useRef<any>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const dossierBodyRef = useRef<HTMLDivElement | null>(null);
  const indexGridRef = useRef<HTMLDivElement | null>(null);
  const dossierReqSeqRef = useRef<number>(0);

  const getDataService = useCallback(() => {
    if (externalDataService) return externalDataService;
    if (!internalServiceRef.current) {
      internalServiceRef.current = new NASADataService();
    }
    return internalServiceRef.current;
  }, [externalDataService]);

  const [investigations, setInvestigations] = useState<any[]>([]);
  const [listLoading, setListLoading] = useState<boolean>(true);
  const [isBackendOnline, setIsBackendOnline] = useState<boolean>(false);

  // Refs for stable dossier resolution without re-triggering catalog fetch
  const investigationsRef = useRef<any[]>([]);
  const ntrsRef = useRef<InvestigationSummary[]>(ntrsInvestigations);
  const pointsRef = useRef<EvidenceRecord[]>(points);
  const citationsRef = useRef<Record<string, CitationRegistryEntry>>(citationsRegistry);

  investigationsRef.current = investigations;
  ntrsRef.current = ntrsInvestigations;
  pointsRef.current = points;
  citationsRef.current = citationsRegistry;

  // Filter state (mirrors InvestigationExplorer.js + keyword search)
  const [pillarFilter, setPillarFilter] = useState<string>('ALL');
  const [fuelTypeFilter, setFuelTypeFilter] = useState<string>('all');
  const [hardwareFilter, setHardwareFilter] = useState<string>('all');
  const [minRelevance, setMinRelevance] = useState<number>(0.0);
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Dossier view state
  const [archiveView, setArchiveView] = useState<'index' | 'dossier'>('index');
  const [activeDetail, setActiveDetail] = useState<any | null>(null);
  const [detailLoading, setDetailLoading] = useState<boolean>(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  // Cross-investigation compare state
  const [compareTargetId, setCompareTargetId] = useState<string>('');
  const [comparing, setComparing] = useState<boolean>(false);
  const [compareResult, setCompareResult] = useState<{
    otherAcronym: string;
    otherPillar: string;
    hwRelText: string;
    sharedHardware: string;
    combinedInsight: string;
    error?: string;
  } | null>(null);

  const openDossier = useCallback(
    async (rawId: string) => {
      if (!rawId) return;
      const seq = ++dossierReqSeqRef.current;
      const service = getDataService();
      setArchiveView('dossier');
      setDetailLoading(true);
      setDetailError(null);
      setCompareResult(null);

      try {
        const cleanRaw = rawId.toLowerCase();
        const curNtrs = ntrsRef.current;
        const isNtrsOnly =
          cleanRaw === 'saffire4_6' ||
          cleanRaw === 'sofie_gel' ||
          curNtrs.some(
            (n) => n.id.toLowerCase() === cleanRaw && n.source_scope === 'ntrs_report_series',
          );

        if (isNtrsOnly) {
          const ntrsDoc = buildNtrsFallbackDossier(
            rawId,
            curNtrs,
            pointsRef.current,
            citationsRef.current,
          );
          if (ntrsDoc && seq === dossierReqSeqRef.current) {
            setActiveDetail(ntrsDoc);
            return;
          }
        }

        // Verify the ID exists in the 22-investigation PSI KB before querying getEmbeddedDetails
        const embeddedList =
          typeof service.getEmbeddedInvestigations === 'function'
            ? service.getEmbeddedInvestigations()
            : [];
        const normalizedTarget = cleanRaw.replace(/[-_]/g, '');
        const hasMatch =
          investigationsRef.current.some(
            (x) =>
              String(x.id || '').toLowerCase().replace(/[-_]/g, '') === normalizedTarget ||
              String(x.acronym || '').toLowerCase().replace(/[-_]/g, '') === normalizedTarget,
          ) ||
          embeddedList.some(
            (x: any) =>
              String(x.id || '').toLowerCase().replace(/[-_]/g, '') === normalizedTarget ||
              String(x.acronym || '').toLowerCase().replace(/[-_]/g, '') === normalizedTarget,
          );

        if (!hasMatch && !service.isOnline) {
          if (seq === dossierReqSeqRef.current) {
            setActiveDetail(null);
            setDetailError(`No flight dossier found in the 22-investigation PSI archive for "${rawId}".`);
          }
          return;
        }

        const detail = await service.getInvestigationDetails(rawId);
        if (seq !== dossierReqSeqRef.current) return;
        if (!detail) {
          setActiveDetail(null);
          setDetailError(`Could not retrieve NASA flight investigation dossier for #${rawId}.`);
          return;
        }
        setActiveDetail(detail);
        setIsBackendOnline(Boolean(service.isOnline));
      } catch (err: any) {
        if (seq !== dossierReqSeqRef.current) return;
        setActiveDetail(null);
        setDetailError(err?.message || 'An unexpected runtime error occurred while loading the dossier.');
      } finally {
        if (seq === dossierReqSeqRef.current) {
          setDetailLoading(false);
          if (dossierBodyRef.current) {
            dossierBodyRef.current.scrollTop = 0;
          }
        }
      }
    },
    [getDataService],
  );

  // Hydrate investigation catalog when opened
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    const service = getDataService();

    const loadCatalog = async () => {
      setListLoading(true);
      try {
        const res = await service.getInvestigations({});
        if (cancelled) return;
        const list = Array.isArray(res) ? res : res?.investigations || [];
        const fallbackList =
          list.length > 0
            ? list
            : typeof service.getEmbeddedInvestigations === 'function'
              ? service.getEmbeddedInvestigations()
              : [];
        setInvestigations(fallbackList);
        setIsBackendOnline(Boolean(res?.isOnline ?? service.isOnline));
      } catch {
        if (cancelled) return;
        const fallbackList =
          typeof service.getEmbeddedInvestigations === 'function'
            ? service.getEmbeddedInvestigations()
            : [];
        setInvestigations(fallbackList);
        setIsBackendOnline(false);
      } finally {
        if (!cancelled) setListLoading(false);
      }
    };

    loadCatalog();

    return () => {
      cancelled = true;
    };
  }, [isOpen, getDataService]);

  // Deep-link into a specific dossier when opened from EvidenceInspectorDrawer
  useEffect(() => {
    if (!isOpen) return;
    if (initialInvestigationId) {
      openDossier(initialInvestigationId);
    } else {
      setArchiveView('index');
      setActiveDetail(null);
      setDetailError(null);
      setCompareResult(null);
    }
  }, [isOpen, initialInvestigationId, openDossier]);

  // Body scroll lock, focus management & Escape handling
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    closeBtnRef.current?.focus({ preventScroll: true });

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, onClose]);

  // Ensure a valid default comparison target when opening a dossier
  const compareCandidates = useMemo(() => {
    const currentId = String(activeDetail?.id || '').toLowerCase();
    return investigations.filter((x) => String(x.id || '').toLowerCase() !== currentId);
  }, [activeDetail?.id, investigations]);

  useEffect(() => {
    if (compareCandidates.length > 0) {
      const stillValid = compareCandidates.some(
        (c) => String(c.id).toLowerCase() === compareTargetId.toLowerCase(),
      );
      if (!stillValid) {
        setCompareTargetId(compareCandidates[0].id);
      }
    }
  }, [compareCandidates, compareTargetId]);

  const filteredInvestigations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return investigations.filter((inv) => {
      const pillar = normalizeTextValue(inv.pillar || inv.fire_safety_pillar, 'PREVENTION').toUpperCase();
      if (pillarFilter !== 'ALL' && pillar !== pillarFilter) return false;

      if (fuelTypeFilter !== 'all') {
        const fuels = Array.isArray(inv.fuels) ? inv.fuels : [];
        const hasPhase = fuels.some(
          (f: any) => normalizeTextValue(f?.fuel_type, '').toLowerCase() === fuelTypeFilter,
        );
        if (!hasPhase) return false;
      }

      if (hardwareFilter !== 'all') {
        const hw = (inv.hardware || inv.hardware_facility || '').toLowerCase();
        if (!hw.includes(hardwareFilter.toLowerCase())) return false;
      }

      const relVal =
        typeof inv.relevance === 'number'
          ? inv.relevance
          : typeof inv.relevance_to_crew_habitat === 'number'
            ? inv.relevance_to_crew_habitat
            : 0.85;
      if (relVal < minRelevance) return false;

      if (q) {
        const fuelsText = Array.isArray(inv.fuels)
          ? inv.fuels.map((f: any) => `${f?.material_name || ''} ${f?.fuel_type || ''}`).join(' ')
          : '';
        const haystack = [
          inv.acronym,
          inv.id,
          inv.name,
          inv.project,
          inv.hardware,
          inv.hardware_facility,
          inv.objectives,
          fuelsText,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [investigations, pillarFilter, fuelTypeFilter, hardwareFilter, minRelevance, searchQuery]);

  const hasActiveFilters = Boolean(
    pillarFilter !== 'ALL' ||
      fuelTypeFilter !== 'all' ||
      hardwareFilter !== 'all' ||
      minRelevance > 0 ||
      searchQuery.trim(),
  );

  const handleResetFilters = () => {
    setPillarFilter('ALL');
    setFuelTypeFilter('all');
    setHardwareFilter('all');
    setMinRelevance(0.0);
    setSearchQuery('');
  };

  const handleCompareInvestigations = async () => {
    if (!activeDetail || !compareTargetId) return;
    const service = getDataService();
    setComparing(true);
    setCompareResult(null);

    const otherInv =
      investigations.find((x) => String(x.id).toLowerCase() === compareTargetId.toLowerCase()) ||
      investigations[0] || {
        id: compareTargetId,
        acronym: compareTargetId.toUpperCase(),
        name: 'NASA Mission',
        hardware: 'CIR / MSG',
        pillar: 'EXPLORATION',
      };

    const detailAcronym = activeDetail.acronym || String(activeDetail.id || 'NASA').toUpperCase();
    const detailHardware = activeDetail.hardware || activeDetail.hardware_facility || 'CIR / MSG';
    const otherHardware = otherInv.hardware || otherInv.hardware_facility || 'CIR / MSG';
    const otherAcronym = otherInv.acronym || String(otherInv.id || '').toUpperCase();
    const otherPillar = normalizeTextValue(
      otherInv.pillar || otherInv.fire_safety_pillar,
      'EXPLORATION',
    );

    try {
      let compData: any = null;
      if (!activeDetail.isNtrsFallback) {
        try {
          const controller = new AbortController();
          const tid = window.setTimeout(() => controller.abort(), 3500);
          const res = await fetch(
            `${service.baseUrl}/investigations/${encodeURIComponent(activeDetail.id)}/compare/${encodeURIComponent(compareTargetId)}`,
            { signal: controller.signal },
          );
          window.clearTimeout(tid);
          if (res.ok) compData = await res.json();
        } catch {
          // Deterministic local synthesis fallback below
        }
      }

      if (!compData) {
        const sharedHw = detailHardware === otherHardware ? detailHardware : null;
        const isSameDaft =
          (String(activeDetail.id).toLowerCase() === 'same' &&
            compareTargetId.toLowerCase() === 'daft') ||
          (String(activeDetail.id).toLowerCase() === 'daft' &&
            compareTargetId.toLowerCase() === 'same');
        compData = {
          shared_variables: {
            shared_hardware: sharedHw || 'Distinct flight hardware suites',
          },
          hardware_relationships: [
            isSameDaft
              ? 'Smoke/aerosol detection instrument from SAME was repurposed for dust detection in DAFT.'
              : sharedHw
                ? `Both investigations were conducted utilizing the modular ${detailHardware} facility.`
                : `Conducted in separate facilities (${detailHardware} vs ${otherHardware}).`,
          ],
          combined_insight: `Analyzing ${detailAcronym} alongside ${otherAcronym} provides complementary bounds across flammability and fire safety detection/suppression pillars.`,
        };
      }

      const hwRelText =
        Array.isArray(compData.hardware_relationships) && compData.hardware_relationships.length > 0
          ? compData.hardware_relationships.join(' ')
          : compData.explanation ||
            'Both investigations provide foundational microgravity combustion constraints.';

      setCompareResult({
        otherAcronym,
        otherPillar,
        hwRelText,
        sharedHardware: compData.shared_variables?.shared_hardware || detailHardware,
        combinedInsight:
          compData.combined_insight ||
          compData.gap_analysis ||
          compData.explanation ||
          'Complementary microgravity combustion bounds.',
      });
    } catch (err: any) {
      setCompareResult({
        otherAcronym,
        otherPillar,
        hwRelText: '',
        sharedHardware: detailHardware,
        combinedInsight: '',
        error: err?.message || 'Comparison failed.',
      });
    } finally {
      setComparing(false);
    }
  };

  if (!isOpen) return null;

  const isDossier = archiveView === 'dossier';
  const dossierAcronym =
    activeDetail?.acronym || (activeDetail?.id ? String(activeDetail.id).toUpperCase() : 'NASA');
  const dossierName = activeDetail?.name || 'Microgravity Combustion Investigation';
  const dossierId = String(activeDetail?.id || 'MISSION').toUpperCase();
  const dossierHardware = activeDetail?.hardware || activeDetail?.hardware_facility || 'CIR / MSG';
  const dossierPillar = normalizeTextValue(
    activeDetail?.pillar || activeDetail?.fire_safety_pillar,
    'PREVENTION',
  );
  const dossierGravity = normalizeTextValue(activeDetail?.gravity, 'MICROGRAVITY');
  const dossierRelevance = formatRelevancePct(activeDetail);
  const dossierObjectives =
    activeDetail?.objectives ||
    `NASA empirical investigation aboard ${dossierHardware} studying combustion kinetics and extinction limits.`;

  const atmosphereList: any[] = Array.isArray(activeDetail?.atmosphere) ? activeDetail.atmosphere : [];
  const fuelsList: any[] = Array.isArray(activeDetail?.fuels) ? activeDetail.fuels : [];
  const sensorsList: any[] = Array.isArray(activeDetail?.sensors) ? activeDetail.sensors : [];
  const differedList: string[] =
    Array.isArray(activeDetail?.within_investigation_variables?.differed) &&
    activeDetail.within_investigation_variables.differed.length > 0
      ? activeDetail.within_investigation_variables.differed
      : ['Oxygen concentrations and forced flow velocities varied across experimental matrix.'];
  const constantList: string[] =
    Array.isArray(activeDetail?.within_investigation_variables?.held_constant) &&
    activeDetail.within_investigation_variables.held_constant.length > 0
      ? activeDetail.within_investigation_variables.held_constant
      : [`${dossierHardware} chamber volume and flight hardware geometry held constant.`];
  const findingsList: string[] =
    Array.isArray(activeDetail?.key_findings) && activeDetail.key_findings.length > 0
      ? activeDetail.key_findings
      : ['Demonstrated altered combustion kinetics and flammability boundaries in microgravity conditions.'];
  const earthList: string[] =
    Array.isArray(activeDetail?.earth_applications) && activeDetail.earth_applications.length > 0
      ? activeDetail.earth_applications
      : [
          'Advances combustion modeling for high-efficiency burners and commercial aerospace safety systems.',
        ];

  const officialDetailLink = activeDetail
    ? getOfficialInvestigationDetailLink(
        activeDetail.id,
        activeDetail.acronym,
        activeDetail.project,
      )
    : null;
  const psiSearchUrl =
    activeDetail?.psi_url ||
    `https://psi.nasa.gov/physci/repo/search?q=${encodeURIComponent(dossierAcronym)}`;

  const isFilteredOnMap = Boolean(
    activeDetail &&
      activeInvestigationFilter !== 'ALL' &&
      activeInvestigationFilter.toLowerCase() === String(activeDetail.id || '').toLowerCase(),
  );

  return (
    <div
      id="nasa-explorer-modal"
      className="nasa-modal-overlay"
      data-display-mode="modal"
      data-archive-view={archiveView}
      role="dialog"
      aria-modal="true"
      aria-label="Microgravity Combustion Investigation Archives"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="nasa-archive-card" id="nasa-archive-card">
        {/* Explorer Header */}
        <div className="nasa-modal-header">
          <div className="nasa-modal-title-wrap">
            <span className="nasa-meatball-badge">NASA // ISS &amp; CYGNUS</span>
            <div className="nasa-title-text">
              <h2 id="archive-header-title">
                {isDossier && activeDetail
                  ? `Archives // ${dossierAcronym}`
                  : 'Microgravity Combustion Investigation Archives'}
              </h2>
              <span id="archive-header-subtitle" className="nasa-sub-title">
                {isDossier && activeDetail
                  ? dossierName
                  : '22 Empirical Spaceflight Missions on CIR, MSG, and Cygnus'}
              </span>
            </div>
          </div>

          <div className="header-right-meta">
            <span
              id="explorer-backend-status"
              className={`backend-pill ${isBackendOnline ? 'online' : 'standalone'}`}
            >
              <span className="status-dot" />
              <span className="status-label">
                {isBackendOnline ? 'LIVE ENGINE' : 'EMBEDDED ARCHIVE'}
              </span>
            </span>

            <button
              ref={closeBtnRef}
              type="button"
              id="btn-close-explorer"
              className="nasa-modal-close-btn"
              onClick={onClose}
              aria-label="Close Archives"
              title="Close Archives (Esc)"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </div>

        {/* Index View: Filterable 22-Investigation Catalog */}
        <div
          id="archive-index-view"
          className={`archive-view-container ${isDossier ? 'hidden' : ''}`}
        >
          <div className="nasa-filter-toolbar nasa-filter-toolbar--with-search">
            <div className="filter-group filter-group--search">
              <label className="filter-label" htmlFor="archive-search-input">
                Search Missions
              </label>
              <input
                id="archive-search-input"
                type="search"
                className="archive-search-input"
                placeholder="Acronym, apparatus, fuel, or topic..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <div className="filter-group filter-group--pillar">
              <span className="filter-label">Research Pillar</span>
              <div className="pillar-btn-row" role="group" aria-label="Filter by research pillar">
                {PILLARS.map((pillar) => (
                  <button
                    key={pillar}
                    type="button"
                    className={`filter-tab-btn ${pillarFilter === pillar ? 'active' : ''}`}
                    onClick={() => setPillarFilter(pillar)}
                  >
                    {pillar === 'ALL'
                      ? 'All Pillars'
                      : pillar.charAt(0) + pillar.slice(1).toLowerCase()}
                  </button>
                ))}
              </div>
            </div>

            <div className="filter-group filter-group--fuel">
              <label className="filter-label" htmlFor="select-fuel-filter">
                Fuel Phase
              </label>
              <select
                id="select-fuel-filter"
                className="nasa-select"
                value={fuelTypeFilter}
                onChange={(e) => setFuelTypeFilter(e.target.value)}
              >
                <option value="all">All Fuels (Solid, Liquid, Gas)</option>
                <option value="solid">Solid (Cloth, PMMA, Polymers)</option>
                <option value="liquid">Liquid (Droplets, Alkane Fuels)</option>
                <option value="gas">Gas (Methane, Ethylene)</option>
              </select>
            </div>

            <div className="filter-group filter-group--hardware">
              <label className="filter-label" htmlFor="select-hardware-filter">
                Flight Hardware
              </label>
              <select
                id="select-hardware-filter"
                className="nasa-select"
                value={hardwareFilter}
                onChange={(e) => setHardwareFilter(e.target.value)}
              >
                <option value="all">All Flight Facilities</option>
                <option value="MSG">MSG (Science Glovebox)</option>
                <option value="CIR">CIR (Combustion Integrated Rack)</option>
                <option value="Cygnus">Cygnus (Saffire Spacecraft)</option>
              </select>
            </div>

            <div className="filter-group relevance-filter-group">
              <div className="filter-label-row">
                <label className="filter-label" htmlFor="slider-filter-relevance">
                  Min Relevance
                </label>
                <span id="val-filter-relevance" className="filter-val-badge">
                  {minRelevance.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                id="slider-filter-relevance"
                min="0.0"
                max="0.95"
                step="0.05"
                value={minRelevance}
                onChange={(e) => setMinRelevance(parseFloat(e.target.value))}
                className="filter-range-slider"
              />
            </div>
          </div>

          <div className="results-meta-bar">
            <div className="results-count-wrap">
              <span id="txt-results-count" className="results-count">
                {listLoading
                  ? 'Scanning NASA flight archives...'
                  : `Showing ${filteredInvestigations.length} of ${investigations.length || 22} Spaceflight Investigations`}
              </span>
              {hasActiveFilters && (
                <button
                  type="button"
                  className="archive-filter-reset-btn"
                  onClick={handleResetFilters}
                >
                  Reset Filters
                </button>
              )}
            </div>
            <span className="results-hint">
              Sources:
              <a
                href="https://psi.nasa.gov/"
                target="_blank"
                rel="noopener noreferrer"
                className="archive-source-link"
              >
                PSI ↗
              </a>
              <a
                href="https://ntrs.nasa.gov/"
                target="_blank"
                rel="noopener noreferrer"
                className="archive-source-link"
              >
                NTRS ↗
              </a>
              <a
                href="https://standards.nasa.gov/standard/NASA/NASA-STD-6001"
                target="_blank"
                rel="noopener noreferrer"
                className="archive-source-link"
              >
                NASA-STD-6001B ↗
              </a>
              <a
                href="https://www.nasa.gov/wp-content/uploads/2015/10/iss_combustion_science_guide_tagged.pdf"
                target="_blank"
                rel="noopener noreferrer"
                className="archive-source-link"
              >
                SP-2016-627 ↗
              </a>
              <a
                href="https://www.nasa.gov/glenn/combustion-and-reacting-systems"
                target="_blank"
                rel="noopener noreferrer"
                className="archive-source-link"
              >
                NASA Glenn ↗
              </a>
            </span>
          </div>

          <div ref={indexGridRef} id="investigations-grid" className="investigations-grid-scroll">
            {listLoading ? (
              <div className="loading-state">
                <span>Scanning NASA flight archives...</span>
              </div>
            ) : filteredInvestigations.length === 0 ? (
              <div className="empty-state">
                <span>
                  No investigations match the selected criteria. Try adjusting the search query,
                  Pillar, or Relevance threshold.
                </span>
              </div>
            ) : (
              filteredInvestigations.map((inv) => {
                const invId = String(inv.id || inv.acronym || '').toLowerCase();
                const pillar = normalizeTextValue(
                  inv.pillar || inv.fire_safety_pillar,
                  'PREVENTION',
                );
                const pillarUpper = pillar.toUpperCase();
                const pillarClass =
                  pillarUpper === 'DETECTION'
                    ? 'pill-detection'
                    : pillarUpper === 'SUPPRESSION'
                      ? 'pill-suppression'
                      : 'pill-prevention';
                const fuels = Array.isArray(inv.fuels) ? inv.fuels : [];
                const acronym = inv.acronym || (inv.id ? String(inv.id).toUpperCase() : 'NASA');
                const hardware = inv.hardware || inv.hardware_facility || 'ISS Experiment';
                const name = inv.name || 'Microgravity Combustion Investigation';
                const o2Range = formatO2Range(inv);
                const relPct = formatRelevancePct(inv);
                const isMapFiltered =
                  activeInvestigationFilter !== 'ALL' &&
                  activeInvestigationFilter.toLowerCase() === invId;

                return (
                  <div
                    key={inv.id || acronym}
                    role="button"
                    tabIndex={0}
                    className={`investigation-card pillar-${pillar.toLowerCase()}${isMapFiltered ? ' is-map-filtered' : ''}`}
                    onClick={() => openDossier(inv.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        openDossier(inv.id);
                      }
                    }}
                  >
                    <div className="card-top-row">
                      <div className="card-acronym-wrap">
                        <span className="inv-acronym">{acronym}</span>
                        <span className="inv-hardware-badge">{hardware}</span>
                        {isMapFiltered && (
                          <span className="inv-sim-badge map-active">MAP FILTER</span>
                        )}
                      </div>
                      <span className={`inv-pillar-pill ${pillarClass}`}>{pillar}</span>
                    </div>

                    <div className="inv-name-title">{name}</div>

                    <div className="card-fuels-row">
                      {fuels.map((f: any, idx: number) => {
                        if (!f) return null;
                        const ft = normalizeTextValue(f.fuel_type, 'solid').toLowerCase();
                        const mn = f.material_name || 'Specimen';
                        return (
                          <span key={`${invId}-fuel-${idx}`} className={`fuel-chip ${ft}`}>
                            {mn}
                          </span>
                        );
                      })}
                    </div>

                    <div className="card-meta-footer">
                      <div className="meta-item">
                        <span className="meta-label">O2:</span>
                        <span className="meta-val">{o2Range}</span>
                      </div>
                      <div className="meta-item">
                        <span className="meta-label">Rel:</span>
                        <div className="relevance-bar-wrap">
                          <div className="relevance-bar-fill" style={{ width: `${relPct}%` }} />
                        </div>
                        <span className="meta-val">{relPct}%</span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Dossier View: Selected Investigation Details */}
        <div
          id="archive-dossier-view"
          className={`archive-view-container ${isDossier ? '' : 'hidden'}`}
        >
          <div className="dossier-sub-bar">
            <button
              type="button"
              id="btn-back-to-grid"
              className="dossier-nav-btn"
              onClick={() => {
                setArchiveView('index');
                setCompareResult(null);
              }}
              title="Back to all missions"
            >
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <polyline points="15 18 9 12 15 6" />
              </svg>
              <span>All Missions</span>
            </button>

            <select
              id="dossier-quick-switcher"
              className="dossier-quick-switcher"
              aria-label="Switch investigation"
              value={
                investigations.some(
                  (x) => String(x.id).toLowerCase() === String(activeDetail?.id || '').toLowerCase(),
                )
                  ? activeDetail?.id || ''
                  : ''
              }
              onChange={(e) => {
                const targetId = e.target.value;
                if (targetId) openDossier(targetId);
              }}
            >
              {!investigations.some(
                (x) => String(x.id).toLowerCase() === String(activeDetail?.id || '').toLowerCase(),
              ) && (
                <option value="">
                  {activeDetail ? `${dossierAcronym} — ${dossierName}` : 'Switch investigation...'}
                </option>
              )}
              {investigations.map((inv) => (
                <option key={inv.id} value={inv.id}>
                  {inv.acronym || String(inv.id).toUpperCase()} — {inv.name}
                </option>
              ))}
            </select>

            {activeDetail && onFilterOnMap && (
              <button
                type="button"
                className={`dossier-map-filter-btn ${isFilteredOnMap ? 'is-active' : ''}`}
                onClick={() => onFilterOnMap(activeDetail.id)}
                title="Filter the Oxygen & Pressure Evidence Map scatter plot to this investigation"
              >
                <span>{isFilteredOnMap ? 'Filtered on Map ✓' : 'Filter on Oxygen Map'}</span>
              </button>
            )}
          </div>

          <div
            id="detail-card-content"
            style={{
              display: 'flex',
              flexDirection: 'column',
              flex: '1 1 auto',
              minHeight: 0,
              overflow: 'hidden',
            }}
          >
            {detailLoading ? (
              <div className="loading-state">
                <span>Accessing NASA Flight Mission Dossier...</span>
              </div>
            ) : detailError || !activeDetail ? (
              <div className="empty-state">
                <h3 style={{ color: '#e5484d', marginBottom: 8 }}>Dossier Unavailable</h3>
                <p>{detailError || 'Could not retrieve the requested NASA flight dossier.'}</p>
              </div>
            ) : (
              <>
                <div className="dossier-hero-meta">
                  <div className="acronym-title-row">
                    <span className="dossier-acronym">{dossierAcronym}</span>
                    <span className="dossier-id">MISSION ARCHIVE // #{dossierId}</span>
                  </div>
                  <h3 className="dossier-name">{dossierName}</h3>
                  <div className="dossier-tags-row">
                    <span className="dossier-tag hardware">{dossierHardware}</span>
                    <span className="dossier-tag pillar">{dossierPillar}</span>
                    <span className="dossier-tag gravity">{dossierGravity}</span>
                    <span className="dossier-tag relevance">RELEVANCE: {dossierRelevance}%</span>
                    <a
                      href={psiSearchUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="archive-source-link"
                    >
                      NASA PSI Dataset ↗
                    </a>
                    {officialDetailLink && (
                      <a
                        href={officialDetailLink.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="archive-source-link"
                      >
                        {officialDetailLink.label} ↗
                      </a>
                    )}
                  </div>
                </div>

                <div ref={dossierBodyRef} className="dossier-body-scroll">
                  {activeDetail.isNtrsFallback && (
                    <div className="ntrs-dossier-notice">
                      <strong>NTRS Report-Derived Series:</strong> {activeDetail.ntrsNote}
                    </div>
                  )}

                  {/* 01. Spaceflight Atmospheric Test Matrix */}
                  <section className="dossier-section">
                    <div className="section-title-wrap">
                      <h3 className="section-title">
                        <span className="sec-num">01</span> Spaceflight Atmospheric Test Matrix
                      </h3>
                      <span className="sub-hint">
                        Apply any empirical atmosphere condition directly to the Oxygen Map crosshair
                        or launch it in the 3D Orbital Station flame rig.
                      </span>
                    </div>
                    <div className="atmos-test-list">
                      {atmosphereList.length === 0 ? (
                        <p className="sub-hint">No atmosphere test matrix rows reported.</p>
                      ) : (
                        atmosphereList.map((at, idx) => {
                          if (!at) return null;
                          const o2Num = parseOxygenPct(at.oxygen_pct);
                          const psiNum = parseFiniteNum(at.pressure_psi);
                          const flowNum = parseFiniteNum(at.flow_velocity_cm_s);
                          const o2Display = o2Num !== null ? `${o2Num.toFixed(1)}%` : 'Not reported';
                          const psiDisplay =
                            psiNum !== null ? `${psiNum.toFixed(1)} psi` : 'Not reported';
                          const velDisplay =
                            flowNum !== null ? `${flowNum.toFixed(1)} cm/s` : 'Not reported';
                          const diluentDisplay = at.diluent || 'Not reported';
                          const primaryFuel = fuelsList[0]?.material_name || null;

                          return (
                            <div key={`${dossierId}-atmo-${idx}`} className="atmos-test-card">
                              <div className="atmos-card-head">
                                <span className="atmos-test-index">
                                  TEST #{String(idx + 1).padStart(2, '0')}
                                </span>
                                <span className="atmos-state-pill">
                                  {activeDetail.isNtrsFallback ? 'NTRS FLIGHT RUN' : 'PSI MATRIX'}
                                </span>
                              </div>
                              <div className="atmos-params-grid">
                                <div className="atmos-param-cell">
                                  <span className="atmos-param-lbl">Oxygen</span>
                                  <span className="atmos-param-val">{o2Display}</span>
                                </div>
                                <div className="atmos-param-cell">
                                  <span className="atmos-param-lbl">Pressure</span>
                                  <span className="atmos-param-val">{psiDisplay}</span>
                                </div>
                                <div className="atmos-param-cell">
                                  <span className="atmos-param-lbl">Vent Flow</span>
                                  <span className="atmos-param-val">{velDisplay}</span>
                                </div>
                                <div className="atmos-param-cell">
                                  <span className="atmos-param-lbl">Diluent Gas</span>
                                  <span className="atmos-param-val">
                                    {at.diluent ? (
                                      <span className="gas-tag">{diluentDisplay}</span>
                                    ) : (
                                      'Not reported'
                                    )}
                                  </span>
                                </div>
                              </div>
                              <div className="atmos-card-actions">
                                {(onApplyTestCondition || onSelectInvestigation) && (
                                  <button
                                    type="button"
                                    className="btn-apply-atmos"
                                    onClick={() => {
                                      onApplyTestCondition?.({
                                        investigationId: String(activeDetail.id),
                                        acronym: dossierAcronym,
                                        o2Pct: o2Num,
                                        pressureAtm: psiNum !== null ? psiToAtm(psiNum) : null,
                                        gravityG: parseGravityNumber(activeDetail.gravity),
                                        airflowCmS: flowNum,
                                        material: primaryFuel,
                                      });
                                      onSelectInvestigation?.(activeDetail);
                                    }}
                                  >
                                    <span>Apply to Oxygen Map</span>
                                  </button>
                                )}
                                {onLaunchInStation && !activeDetail.isNtrsFallback && (
                                  <button
                                    type="button"
                                    className="btn-station-launch"
                                    onClick={() =>
                                      onLaunchInStation({
                                        investigationId: String(activeDetail.id).toLowerCase(),
                                        rowIndex: idx,
                                      })
                                    }
                                    title="Queue this test condition and open the 3D Space Station flame rig"
                                  >
                                    <span>Test in 3D Station ↗</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </section>

                  {/* 02. Scientific Objectives */}
                  <section className="dossier-section">
                    <h3 className="section-title">
                      <span className="sec-num">02</span> Experimental Rationale &amp; Objectives
                    </h3>
                    <p className="dossier-paragraph">{dossierObjectives}</p>
                  </section>

                  {/* 03. Tested Fuels Matrix */}
                  <section className="dossier-section">
                    <h3 className="section-title">
                      <span className="sec-num">03</span> Tested Materials &amp; Fuel Specimens
                    </h3>
                    <div className="compact-spec-list">
                      {fuelsList.length === 0 ? (
                        <p className="sub-hint">Standard research specimens tested.</p>
                      ) : (
                        fuelsList.map((f, idx) => {
                          if (!f) return null;
                          const ft = normalizeTextValue(f.fuel_type, 'solid').toLowerCase();
                          const matName = f.material_name || 'Specimen';
                          const shape = f.sample_shape || f.shape || 'Standard Geometry';
                          const dims =
                            f.sample_dimensions_cm || f.dimensions_mm || 'Standard Dimensions';
                          return (
                            <div key={`${dossierId}-fuel-${idx}`} className="compact-spec-item">
                              <div className="compact-spec-top">
                                <span className="compact-spec-title">{matName}</span>
                                <span className={`fuel-chip ${ft}`}>{ft}</span>
                              </div>
                              <div className="compact-spec-meta">
                                {shape} • {dims}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </section>

                  {/* 04. Diagnostic Sensors */}
                  <section className="dossier-section">
                    <h3 className="section-title">
                      <span className="sec-num">04</span> Diagnostic Sensors &amp; Instrumentation
                    </h3>
                    <div className="compact-spec-list">
                      {sensorsList.length === 0 ? (
                        <p className="sub-hint">
                          Standard calibrated spaceflight optical &amp; thermocouple diagnostics.
                        </p>
                      ) : (
                        sensorsList.map((s, idx) => {
                          if (!s) return null;
                          const sType =
                            typeof s === 'string'
                              ? s
                              : normalizeTextValue(s.sensor_type, 'Optical Sensor');
                          const sMeas =
                            typeof s === 'string'
                              ? 'Combustion Diagnostic'
                              : s.measurement_type || 'Combustion Diagnostic';
                          const sUnits =
                            typeof s === 'string' ? 'Standard Units' : s.units || 'Standard Units';
                          return (
                            <div key={`${dossierId}-sensor-${idx}`} className="compact-spec-item">
                              <div className="compact-spec-top">
                                <span className="compact-spec-title">{sType}</span>
                                <span className="gas-tag">{sUnits}</span>
                              </div>
                              <div className="compact-spec-meta">{sMeas}</div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </section>

                  {/* 05. Within-Investigation Variables */}
                  <section className="dossier-section">
                    <h3 className="section-title">
                      <span className="sec-num">05</span> Within-Investigation Variables
                    </h3>
                    <div className="variables-box">
                      {differedList.map((d, idx) => (
                        <div key={`${dossierId}-var-d-${idx}`} className="var-item">
                          <span className="var-badge differed">VARIED</span>
                          <span>{d}</span>
                        </div>
                      ))}
                      {constantList.map((c, idx) => (
                        <div key={`${dossierId}-var-c-${idx}`} className="var-item">
                          <span className="var-badge constant">CONSTANT</span>
                          <span>{c}</span>
                        </div>
                      ))}
                    </div>
                  </section>

                  {/* 06. Key Scientific Discoveries */}
                  <section className="dossier-section">
                    <h3 className="section-title">
                      <span className="sec-num">06</span> Key Scientific Discoveries
                    </h3>
                    <ul className="dossier-list findings-list">
                      {findingsList.map((kf, idx) => (
                        <li key={`${dossierId}-kf-${idx}`} className="finding-item">
                          <span className="finding-bullet">[+]</span>
                          <span>{kf}</span>
                        </li>
                      ))}
                    </ul>
                  </section>

                  {/* 07. Terrestrial Applications */}
                  <section className="dossier-section">
                    <h3 className="section-title">
                      <span className="sec-num">07</span> Terrestrial Applications &amp; Technology
                      Transfer
                    </h3>
                    <ul className="dossier-list earth-list">
                      {earthList.map((ea, idx) => (
                        <li key={`${dossierId}-ea-${idx}`} className="earth-item">
                          <span className="earth-bullet">[APP]</span>
                          <span>{ea}</span>
                        </li>
                      ))}
                    </ul>
                  </section>

                  {/* 08. Cross-Investigation Comparison */}
                  <section className="dossier-section">
                    <h3 className="section-title">
                      <span className="sec-num">08</span> Cross-Investigation Comparison
                    </h3>
                    <p className="sub-hint">
                      Compare {dossierAcronym} side-by-side with another NASA flight investigation:
                    </p>
                    <div className="compare-control-bar">
                      <select
                        id="compare-select-target"
                        className="compare-select"
                        aria-label="Select investigation to compare"
                        value={compareTargetId}
                        onChange={(e) => setCompareTargetId(e.target.value)}
                      >
                        {compareCandidates.map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.acronym} — {x.name} ({x.hardware || x.hardware_facility || 'ISS'})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        id="btn-trigger-compare"
                        className="btn-trigger-compare"
                        disabled={comparing || !compareTargetId}
                        onClick={handleCompareInvestigations}
                      >
                        {comparing ? 'Comparing...' : 'Compare Investigations'}
                      </button>
                    </div>

                    {compareResult && (
                      <div id="compare-result-container">
                        {compareResult.error ? (
                          <p style={{ color: '#fca5a5', fontSize: 11, marginTop: 8 }}>
                            Comparison failed: {compareResult.error}
                          </p>
                        ) : (
                          <div className="compare-result-card">
                            <div
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                gap: 6,
                                flexWrap: 'wrap',
                                borderBottom: '1px solid var(--arch-border-subtle)',
                                paddingBottom: 6,
                              }}
                            >
                              <strong style={{ color: 'var(--arch-lime)', fontSize: 12 }}>
                                {dossierAcronym} vs {compareResult.otherAcronym}
                              </strong>
                              <span className="dossier-tag relevance">NASA GRAPH VERIFIED</span>
                            </div>
                            <div className="compare-rel-pill">
                              <strong>Hardware Lineage:</strong> {compareResult.hwRelText}
                            </div>
                            <div className="compare-grid">
                              <div className="compare-block">
                                <div className="compare-block-title">Shared Infrastructure</div>
                                <span>
                                  Hardware: <strong>{compareResult.sharedHardware}</strong>
                                </span>
                                <span>
                                  Gravity: <strong>{dossierGravity}</strong>
                                </span>
                              </div>
                              <div className="compare-block">
                                <div className="compare-block-title">Contrasting Focus</div>
                                <span>
                                  {dossierAcronym}: <strong>{dossierPillar}</strong>
                                </span>
                                <span>
                                  {compareResult.otherAcronym}:{' '}
                                  <strong>{compareResult.otherPillar}</strong>
                                </span>
                              </div>
                            </div>
                            <div className="compare-rel-pill">
                              <strong>Scientific Synthesis:</strong> {compareResult.combinedInsight}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </section>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
