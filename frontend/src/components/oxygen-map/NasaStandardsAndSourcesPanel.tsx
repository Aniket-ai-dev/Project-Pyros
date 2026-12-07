'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  CURATED_FLIGHT_NTRS_CITATIONS,
  NASA_OFFICIAL_RESOURCES,
  NASA_STD_6001B_DIVERGENCE_MATRIX,
  type CuratedNtrsCitationItem,
} from '@/lib/oxygenEvidenceMap';

export type NasaPanelTab = 'sources' | 'std6001' | 'citations';

interface NasaStandardsAndSourcesPanelProps {
  activeTab: NasaPanelTab;
  onTabChange: (tab: NasaPanelTab) => void;
  targetO2: number;
  targetPressureAtm: number;
  targetGravityG: number;
  onFilterInvestigation: (investigationId: string) => void;
  onFilterCampaign: (campaign: string) => void;
  onOpenAuditModal: () => void;
}

const TEST_FILTERS: Array<{ id: string; label: string }> = [
  { id: 'ALL', label: 'All 4 Standard Tests' },
  { id: 'test_1_upward_flame', label: 'Test 1 · Upward Flame' },
  { id: 'test_2_heat_smoke', label: 'Test 2 · Heat & Smoke' },
  { id: 'test_7_offgassing', label: 'Test 7 · Offgassing' },
  { id: 'test_16_4_wire_overload', label: 'Test 16 / Test 4 · Wire Overload' },
];

const CAMPAIGN_GROUPS: Array<'ALL' | CuratedNtrsCitationItem['campaign_group']> = [
  'ALL',
  'CIR',
  'Saffire I–VI',
  'FLEX',
  'SAME',
  'SoFIE',
];

export function NasaStandardsAndSourcesPanel({
  activeTab,
  onTabChange,
  targetO2,
  targetPressureAtm,
  targetGravityG,
  onFilterInvestigation,
  onFilterCampaign,
  onOpenAuditModal,
}: NasaStandardsAndSourcesPanelProps) {
  const [selectedTestId, setSelectedTestId] = useState<string>('ALL');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [campaignGroup, setCampaignGroup] = useState<'ALL' | CuratedNtrsCitationItem['campaign_group']>('ALL');
  const [citationQuery, setCitationQuery] = useState<string>('');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.location.hash === '#std6001-divergence') {
      onTabChange('std6001');
    } else if (window.location.hash === '#nasa-sources') {
      onTabChange('sources');
    }
  }, [onTabChange]);

  const sourceCategories = useMemo(
    () => ['ALL', ...Array.from(new Set(NASA_OFFICIAL_RESOURCES.map((r) => r.category)))],
    [],
  );

  const visibleSources = useMemo(() => {
    if (selectedCategory === 'ALL') return NASA_OFFICIAL_RESOURCES;
    return NASA_OFFICIAL_RESOURCES.filter((r) => r.category === selectedCategory);
  }, [selectedCategory]);

  const visibleTests = useMemo(() => {
    if (selectedTestId === 'ALL') return NASA_STD_6001B_DIVERGENCE_MATRIX;
    return NASA_STD_6001B_DIVERGENCE_MATRIX.filter((t) => t.test_id === selectedTestId);
  }, [selectedTestId]);

  const visibleCitations = useMemo(() => {
    const q = citationQuery.trim().toLowerCase();
    return CURATED_FLIGHT_NTRS_CITATIONS.filter((item) => {
      if (campaignGroup !== 'ALL' && item.campaign_group !== campaignGroup) return false;
      if (!q) return true;
      return `${item.campaign_group} ${item.document_identifier} ${item.title} ${item.summary} ${item.key_metrics}`
        .toLowerCase()
        .includes(q);
    });
  }, [campaignGroup, citationQuery]);

  const isHypobaricEnriched = targetO2 > 21.5 && targetPressureAtm < 0.85;
  const isLowOrPartialG = targetGravityG < 0.9;

  return (
    <section
      id="std6001-divergence"
      className="oxmap-nasa-sources-panel oxmap-card"
      aria-label="Verified NASA Data Resources and NASA-STD-6001B Divergence Matrix"
    >
      <div id="nasa-sources" />
      <div className="hud-terminal-notch" aria-hidden="true" />

      <div className="oxmap-nasa-head">
        <div>
          <span className="oxmap-panel-eyebrow">
            PROJECT VALIDATION · 11 OFFICIAL NASA RESOURCES &amp; STANDARD DIVERGENCE MATRIX
          </span>
          <h3>
            NASA Data Sources Used &amp; NASA-STD-6001B vs. 0g / Partial-g Flight Contradictions
          </h3>
          <p className="oxmap-muted-copy">
            Every official NASA portal, technical standard, flight investigation dossier, historical board report, and technology spinoff linked below powers Project Pyros&apos;s empirical validation.
          </p>
        </div>

        <div className="oxmap-nasa-head-actions">
          <button
            type="button"
            className="oxmap-btn-secondary"
            onClick={onOpenAuditModal}
          >
            Open Validation Audit Modal
          </button>
        </div>
      </div>

      <div className="oxmap-result-tabs" role="tablist" aria-label="NASA resources and validation tabs">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'sources'}
          className={activeTab === 'sources' ? 'is-active' : ''}
          onClick={() => onTabChange('sources')}
        >
          11 Verified NASA Data Sources
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'std6001'}
          className={activeTab === 'std6001' ? 'is-active' : ''}
          onClick={() => onTabChange('std6001')}
        >
          NASA-STD-6001B vs. 0g/Partial-g Matrix ({NASA_STD_6001B_DIVERGENCE_MATRIX.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'citations'}
          className={activeTab === 'citations' ? 'is-active' : ''}
          onClick={() => onTabChange('citations')}
        >
          CIR / Saffire / FLEX / SAME / SoFIE Citations ({CURATED_FLIGHT_NTRS_CITATIONS.length})
        </button>
      </div>

      {/* TAB 1: ALL 11 OFFICIAL NASA RESOURCES */}
      {activeTab === 'sources' && (
        <div className="oxmap-nasa-tab-body">
          <div className="oxmap-nasa-filter-bar">
            <div className="oxmap-tol-presets">
              {sourceCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={selectedCategory === cat ? 'is-active' : ''}
                  onClick={() => setSelectedCategory(cat)}
                >
                  {cat === 'ALL' ? `All Resources (${NASA_OFFICIAL_RESOURCES.length})` : cat}
                </button>
              ))}
            </div>
            <span className="oxmap-mono-muted">
              Showing {visibleSources.length} of {NASA_OFFICIAL_RESOURCES.length} verified NASA sources
            </span>
          </div>

          <div className="oxmap-nasa-sources-grid">
            {visibleSources.map((src) => (
              <article key={src.citation_id} className="oxmap-nasa-source-card">
                <div className="oxmap-nasa-card-top">
                  <span className="oxmap-nasa-num">
                    SOURCE {String(src.source_number).padStart(2, '0')} · {src.category.toUpperCase()}
                  </span>
                  <span className="oxmap-valid-pill is-verified">VERIFIED OFFICIAL URL</span>
                </div>

                <h4>{src.title}</h4>
                <div className="oxmap-mono-muted">
                  {src.document_identifier} · {src.author_or_organization}
                </div>

                <p className="oxmap-nasa-usage">
                  <strong>Used in Pyros for:</strong> {src.used_for_in_pyros}
                </p>
                <p className="oxmap-nasa-claim">{src.supported_claim}</p>

                <div className="oxmap-nasa-links-row">
                  <a
                    href={src.canonical_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="oxmap-citation-pill"
                  >
                    Open {src.short_label} ↗
                  </a>

                  {src.alternate_urls?.map((alt) => (
                    <a
                      key={alt.url}
                      href={alt.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="oxmap-citation-pill is-secondary"
                    >
                      {alt.label} ↗
                    </a>
                  ))}

                  {src.spinoff_links?.map((sp) => (
                    <a
                      key={sp.spinoff_id}
                      href={sp.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="oxmap-citation-pill is-secondary"
                    >
                      {sp.title} ↗
                    </a>
                  ))}
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: INTERACTIVE NASA-STD-6001B VS 0G/PARTIAL-G DIVERGENCE MATRIX */}
      {activeTab === 'std6001' && (
        <div className="oxmap-nasa-tab-body">
          <div className="oxmap-std-context-banner">
            <div>
              <strong>
                Active Target Context: {targetO2.toFixed(1)}% O₂ · {targetPressureAtm.toFixed(3)} atm · {targetGravityG.toFixed(3)}g
              </strong>
              <span>
                {isLowOrPartialG
                  ? ' — Reduced-gravity target active: 1g NASA-STD-6001B upward-flame & molten-drip assumptions diverge from 0g/partial-g flight behavior.'
                  : ' — Terrestrial 1g reference active: compare 1g NASA-STD-6001B tests against microgravity flight contradictions below.'}
                {isHypobaricEnriched
                  ? ' Hypobaric enriched-O₂ target also lowers N₂ heat capacity, increasing spread hazard.'
                  : ''}
              </span>
            </div>
            <a
              href="https://standards.nasa.gov/standard/NASA/NASA-STD-6001"
              target="_blank"
              rel="noopener noreferrer"
              className="oxmap-citation-pill"
            >
              NASA-STD-6001B Standard ↗
            </a>
          </div>

          <div className="oxmap-nasa-filter-bar">
            <div className="oxmap-tol-presets">
              {TEST_FILTERS.map((tf) => (
                <button
                  key={tf.id}
                  type="button"
                  className={selectedTestId === tf.id ? 'is-active' : ''}
                  onClick={() => setSelectedTestId(tf.id)}
                >
                  {tf.label}
                </button>
              ))}
            </div>
            <span className="oxmap-mono-muted">
              Click any campaign or investigation action to filter the O₂–Pressure scatter plot above
            </span>
          </div>

          <div className="oxmap-std-matrix-list">
            {visibleTests.map((row) => (
              <article key={row.test_id} className={`oxmap-std-row is-${row.severity}`}>
                <div className="oxmap-std-row-head">
                  <div>
                    <span className={`oxmap-std-severity is-${row.severity}`}>
                      {row.severity === 'critical' ? 'CRITICAL 0g/PARTIAL-g DIVERGENCE' : 'HIGH 0g/PARTIAL-g DIVERGENCE'}
                    </span>
                    <h4>
                      {row.test_code}: {row.test_title}
                    </h4>
                    <div className="oxmap-mono-muted">
                      {row.nasa_std_section} — {row.standard_note}
                    </div>
                  </div>
                </div>

                <div className="oxmap-std-compare-grid">
                  <div className="oxmap-std-col">
                    <h5>1g NASA-STD-6001B Screening Basis</h5>
                    <p>{row.one_g_protocol}</p>
                  </div>
                  <div className="oxmap-std-col is-contradiction">
                    <h5>0g Microgravity Flight Contradiction</h5>
                    <p>{row.microgravity_contradiction}</p>
                  </div>
                  <div className="oxmap-std-col">
                    <h5>Partial-g (Moon 0.165g / Mars 0.38g) Risk</h5>
                    <p>{row.partial_g_risk}</p>
                  </div>
                </div>

                <div className="oxmap-std-evidence-row">
                  <span className="oxmap-mono-muted">
                    <strong>Linked Flight Evidence:</strong> {row.trigger_hint}
                  </span>
                  <div className="oxmap-std-evidence-chips">
                    {row.flight_evidence.map((ev) => (
                      <div key={`${row.test_id}-${ev.acronym}`} className="oxmap-std-ev-card">
                        <div className="oxmap-std-ev-top">
                          <strong>{ev.acronym}</strong>
                          <span className="oxmap-mono-muted">{ev.psi_or_ntrs_id}</span>
                        </div>
                        <p>{ev.finding}</p>
                        <div className="oxmap-std-ev-actions">
                          <a
                            href={ev.canonical_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="oxmap-citation-pill"
                          >
                            NASA Source ↗
                          </a>
                          {ev.investigation_filter && (
                            <button
                              type="button"
                              className="oxmap-btn-secondary"
                              onClick={() => onFilterInvestigation(ev.investigation_filter!)}
                            >
                              Filter Plot ({ev.acronym})
                            </button>
                          )}
                          {!ev.investigation_filter && ev.campaign_filter && (
                            <button
                              type="button"
                              className="oxmap-btn-secondary"
                              onClick={() => onFilterCampaign(ev.campaign_filter!)}
                            >
                              Filter {ev.campaign_filter}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: CURATED FLIGHT & NTRS CITATIONS */}
      {activeTab === 'citations' && (
        <div className="oxmap-nasa-tab-body">
          <div className="oxmap-nasa-filter-bar">
            <div className="oxmap-tol-presets">
              {CAMPAIGN_GROUPS.map((grp) => (
                <button
                  key={grp}
                  type="button"
                  className={campaignGroup === grp ? 'is-active' : ''}
                  onClick={() => setCampaignGroup(grp)}
                >
                  {grp === 'ALL' ? 'All Flight Campaigns' : grp}
                </button>
              ))}
            </div>
            <input
              type="text"
              className="oxmap-input"
              style={{ maxWidth: 280 }}
              placeholder="Search CIR, Saffire, FLEX, SAME, SoFIE..."
              value={citationQuery}
              onChange={(e) => setCitationQuery(e.target.value)}
              aria-label="Search curated NASA citations"
            />
          </div>

          <div className="oxmap-nasa-sources-grid">
            {visibleCitations.map((item) => (
              <article key={item.id} className="oxmap-nasa-source-card">
                <div className="oxmap-nasa-card-top">
                  <span className="oxmap-nasa-num">{item.campaign_group}</span>
                  <span className="oxmap-valid-pill is-verified">{item.document_identifier}</span>
                </div>
                <h4>{item.title}</h4>
                <div className="oxmap-mono-muted">{item.organization}</div>
                <p className="oxmap-nasa-claim">{item.summary}</p>
                <div className="oxmap-nasa-usage">
                  <strong>Empirical Span:</strong> {item.key_metrics}
                </div>
                <div className="oxmap-nasa-links-row">
                  <a
                    href={item.canonical_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="oxmap-citation-pill"
                  >
                    Open Official Citation ↗
                  </a>
                  {item.alternate_url && (
                    <a
                      href={item.alternate_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="oxmap-citation-pill is-secondary"
                    >
                      Related NASA Dossier ↗
                    </a>
                  )}
                </div>
              </article>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
