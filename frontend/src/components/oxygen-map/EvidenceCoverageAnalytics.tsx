'use client';

import React, { useState } from 'react';
import {
  CoverageAnalytics,
  DatasetIdentity,
  NASA_OFFICIAL_RESOURCES,
  PressureUnit,
  ReconciliationCounts,
  formatPressureValue,
} from '@/lib/oxygenEvidenceMap';

interface EvidenceCoverageAnalyticsProps {
  baseCoverage: CoverageAnalytics;
  filteredCoverage: CoverageAnalytics;
  reconciliation: ReconciliationCounts;
  datasetIdentity?: DatasetIdentity;
  pressureUnit: PressureUnit;
  hasActiveFilters: boolean;
}

export function EvidenceCoverageAnalytics({
  baseCoverage,
  filteredCoverage,
  reconciliation,
  datasetIdentity,
  pressureUnit,
  hasActiveFilters,
}: EvidenceCoverageAnalyticsProps) {
  const [expandedRules, setExpandedRules] = useState(false);
  const [copiedSha, setCopiedSha] = useState(false);

  const active = hasActiveFilters ? filteredCoverage : baseCoverage;
  const totalRuns = active.total_individual_runs;

  const pctNum = (count: number) => (totalRuns > 0 ? Math.round((count / totalRuns) * 100) : 0);
  const pctLabel = (count: number) => (totalRuns > 0 ? `${Math.round((count / totalRuns) * 100)}%` : '0% (N/A)');

  const fullSha = datasetIdentity?.sha256_full || baseCoverage.csv_sha256 || 'unknown';
  const handleCopySha = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(fullSha).then(() => {
        setCopiedSha(true);
        setTimeout(() => setCopiedSha(false), 1800);
      }).catch(() => {});
    }
  };

  return (
    <section className="oxmap-coverage-card oxmap-card" aria-label="Dataset Coverage Analytics">
      <div className="hud-terminal-notch" aria-hidden="true" />
      <div className="oxmap-coverage-head">
        <div>
          <span className="oxmap-panel-eyebrow">
            SCIENTIFIC DATA ENGINE COVERAGE {hasActiveFilters ? '· FILTERED VIEW' : '· FULL DATABASE'}
          </span>
          <h3 className="oxmap-panel-title">
            Distinct Record Tiers, Dataset Identity &amp; Telemetry Completeness
          </h3>
        </div>
        <button
          type="button"
          className="oxmap-btn-secondary"
          onClick={() => setExpandedRules((v) => !v)}
        >
          {expandedRules ? 'Hide Counting Rules' : 'How Counts Are Calculated'}
        </button>
      </div>

      {/* Canonical Dataset Identity & Checksum Strip */}
      <div className="oxmap-identity-strip">
        <div>
          <strong>Source:</strong> <code>{datasetIdentity?.original_filename || 'test_data.csv'}</code> ·{' '}
          <strong>Version:</strong> <code>{datasetIdentity?.dataset_version || baseCoverage.dataset_version}</code> ·{' '}
          <strong>Schema:</strong> <code>{datasetIdentity?.engine_schema_version || baseCoverage.engine_schema_version || '3.0.0'}</code> ·{' '}
          <strong>Normalization:</strong> <code>{datasetIdentity?.normalization_version || baseCoverage.normalization_version || 'norm-3.0.0'}</code>
        </div>
        <div className="oxmap-sha-box">
          <strong>SHA-256:</strong> <code title={fullSha}>{fullSha}</code>
          <button type="button" className="oxmap-btn-secondary" onClick={handleCopySha}>
            {copiedSha ? 'Copied ✓' : 'Copy SHA-256'}
          </button>
        </div>
      </div>

      <div className="oxmap-coverage-kpis">
        <div className="oxmap-cov-kpi">
          <span className="oxmap-cov-label">Indexed Investigations</span>
          <strong className="oxmap-cov-val">
            {active.total_investigations_indexed}
            {!hasActiveFilters && <small> ({baseCoverage.kb_investigations_count} KB + {baseCoverage.ntrs_series_count} NTRS)</small>}
          </strong>
          <span className="oxmap-cov-sub">
            {active.total_campaigns_indexed} campaigns · {active.planned_investigations_count} planned excluded
          </span>
        </div>

        <div className="oxmap-cov-kpi">
          <span className="oxmap-cov-label">Test-Matrix Conditions</span>
          <strong className="oxmap-cov-val">{active.executed_test_matrix_conditions}</strong>
          <span className="oxmap-cov-sub">
            + {active.planned_test_matrix_conditions} planned · {baseCoverage.simulation_only_conditions_count ?? 5} sim-only excluded
          </span>
        </div>

        <div className="oxmap-cov-kpi">
          <span className="oxmap-cov-label">Individual Experimental Runs</span>
          <strong className="oxmap-cov-val">{active.total_individual_runs.toLocaleString()}</strong>
          <span className="oxmap-cov-sub">
            {active.psi_csv_runs_count.toLocaleString()} PSI CSV + {active.ntrs_report_runs_count} NTRS ·{' '}
            {baseCoverage.individual_measurements_count?.toLocaleString() || '7,163'} parsed observables
          </span>
        </div>

        <div className="oxmap-cov-kpi">
          <span className="oxmap-cov-label">Observed Span (O₂ / P)</span>
          <strong className="oxmap-cov-val">
            {active.oxygen_min_pct !== null && active.oxygen_max_pct !== null
              ? `${active.oxygen_min_pct}–${active.oxygen_max_pct}%`
              : 'N/A'}
          </strong>
          <span className="oxmap-cov-sub">
            {formatPressureValue(active.pressure_min_atm, pressureUnit)} to{' '}
            {formatPressureValue(active.pressure_max_atm, pressureUnit)}
          </span>
        </div>
      </div>

      <div className="oxmap-completeness-bars">
        <div className="oxmap-bar-item">
          <div className="oxmap-bar-meta">
            <span>Runs with O₂ Concentration ({active.runs_missing_oxygen} missing)</span>
            <strong>
              {active.runs_with_oxygen.toLocaleString()} / {totalRuns.toLocaleString()} ({pctLabel(active.runs_with_oxygen)})
            </strong>
          </div>
          <div className="oxmap-bar-track">
            <div className="oxmap-bar-fill" style={{ width: `${pctNum(active.runs_with_oxygen)}%` }} />
          </div>
        </div>

        <div className="oxmap-bar-item">
          <div className="oxmap-bar-meta">
            <span>Runs with Pressure ({active.runs_missing_pressure} missing / p n/a)</span>
            <strong>
              {active.runs_with_pressure.toLocaleString()} / {totalRuns.toLocaleString()} ({pctLabel(active.runs_with_pressure)})
            </strong>
          </div>
          <div className="oxmap-bar-track">
            <div className="oxmap-bar-fill" style={{ width: `${pctNum(active.runs_with_pressure)}%` }} />
          </div>
        </div>

        <div className="oxmap-bar-item">
          <div className="oxmap-bar-meta">
            <span>Runs with Usable Outcomes</span>
            <strong>
              {active.runs_with_measurable_outcomes.toLocaleString()} / {totalRuns.toLocaleString()} ({pctLabel(active.runs_with_measurable_outcomes)})
            </strong>
          </div>
          <div className="oxmap-bar-track">
            <div className="oxmap-bar-fill" style={{ width: `${pctNum(active.runs_with_measurable_outcomes)}%` }} />
          </div>
        </div>

        <div className="oxmap-bar-item">
          <div className="oxmap-bar-meta">
            <span>Burn Duration / Forced Airflow / HRR</span>
            <strong>
              {active.runs_with_burn_time} burn · {active.runs_with_airflow} airflow · {active.runs_with_heat_release} HRR
            </strong>
          </div>
          <div className="oxmap-bar-track">
            <div className="oxmap-bar-fill is-secondary" style={{ width: `${pctNum(active.runs_with_burn_time)}%` }} />
          </div>
        </div>
      </div>

      <div className="oxmap-reconcile-strip">
        <div className="oxmap-reconcile-title">
          <strong>Canonical 6-Bucket Partition (Mutually Exclusive — Sum Check = {reconciliation.primary_sum_check.toLocaleString()} / {reconciliation.total_pool_runs.toLocaleString()} Runs)</strong>
        </div>
        <div className="oxmap-reconcile-pills">
          <span>1. Exact: <strong>{reconciliation.exact_matches_count}</strong></span>
          <span>2. Close: <strong>{reconciliation.close_matches_count}</strong></span>
          <span>3. O₂-only: <strong>{reconciliation.o2_only_matches_count}</strong> ({reconciliation.o2_only_p_outside_count} P-out + {reconciliation.o2_only_p_missing_count} P-null)</span>
          <span>4. Pressure-only: <strong>{reconciliation.pressure_only_matches_count}</strong> ({reconciliation.p_only_o2_outside_count} O₂-out + {reconciliation.p_only_o2_missing_count} O₂-null)</span>
          <span>5. Missing both: <strong>{reconciliation.missing_both_axes_count}</strong></span>
          <span>6. Outside window: <strong>{reconciliation.outside_window_count.toLocaleString()}</strong></span>
        </div>
        <div className="oxmap-mono-muted">
          Axis Completeness (secondary): {reconciliation.both_axes_runs_count.toLocaleString()} both axes · {reconciliation.plottable_missing_pressure_count} plotted P-null + {reconciliation.missing_both_axes_count} both-null = {reconciliation.missing_pressure_runs_count} missing P · {reconciliation.plottable_missing_oxygen_count} plotted O₂-null + {reconciliation.missing_both_axes_count} both-null = {reconciliation.missing_oxygen_runs_count} missing O₂
        </div>
      </div>

      <div className="oxmap-nasa-quick-strip">
        <div className="oxmap-nasa-quick-head">
          <strong>Verified Official NASA Data Sources Used ({NASA_OFFICIAL_RESOURCES.length} Resources):</strong>
          <a href="#std6001-divergence" className="oxmap-reset-link">
            Inspect Full Validation Directory &amp; STD-6001B Matrix ↓
          </a>
        </div>
        <div className="oxmap-citations-row" style={{ marginTop: 6 }}>
          {NASA_OFFICIAL_RESOURCES.map((src) => (
            <a
              key={src.citation_id}
              href={src.canonical_url}
              target="_blank"
              rel="noopener noreferrer"
              className="oxmap-citation-pill"
              title={`${src.title} — ${src.used_for_in_pyros}`}
            >
              {String(src.source_number).padStart(2, '0')}. {src.short_label} ↗
            </a>
          ))}
        </div>
      </div>

      {expandedRules && (
        <div className="oxmap-counting-rules">
          <ul>
            {baseCoverage.counting_rules.map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
          <p className="oxmap-mono-muted">
            Replicate rows in CSV: {baseCoverage.replicate_runs_count.toLocaleString()} · Records with incomplete provenance: {baseCoverage.records_with_incomplete_provenance.toLocaleString()} · Dataset SHA256: {fullSha}
          </p>
        </div>
      )}
    </section>
  );
}
