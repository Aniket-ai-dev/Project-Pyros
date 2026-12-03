'use client';

import React from 'react';
import {
  CoverageMatrixResult,
  EvidenceRecord,
  PressureUnit,
  formatPressureValue,
} from '@/lib/oxygenEvidenceMap';

interface ResearchGapWorkbenchProps {
  coverageMatrix?: CoverageMatrixResult;
  pinnedRecords: EvidenceRecord[];
  pressureUnit: PressureUnit;
  onSelectRecord: (record: EvidenceRecord) => void;
  onUnpinRecord: (pointId: string) => void;
  onClearPins: () => void;
}

const MATRIX_STATUS_LABEL: Record<string, string> = {
  direct_experimental_coverage: 'Direct Experimental Coverage',
  partial_coverage: 'Partial Coverage',
  proxy_evidence: 'Proxy Evidence Only',
  simulation_only_coverage: 'Simulation-Only Reference',
  no_evidence: 'No Evidence',
};

export function ResearchGapWorkbench({
  coverageMatrix,
  pinnedRecords,
  pressureUnit,
  onSelectRecord,
  onUnpinRecord,
  onClearPins,
}: ResearchGapWorkbenchProps) {
  return (
    <section className="oxmap-workbench-panel oxmap-card" aria-label="Research Coverage Matrix and Multi-Run Comparison">
      <div className="hud-terminal-notch" aria-hidden="true" />

      {/* Multi-Run Side-by-Side Comparison Queue */}
      <div className="oxmap-workbench-section">
        <div className="oxmap-block-head">
          <div>
            <span className="oxmap-panel-eyebrow">MULTI-RUN SIDE-BY-SIDE COMPARISON ({pinnedRecords.length}/4 PINNED)</span>
            <h3>Compare Selected Experimental &amp; Matrix Records Side by Side</h3>
          </div>
          {pinnedRecords.length > 0 && (
            <button type="button" className="oxmap-btn-secondary" onClick={onClearPins}>
              Clear Comparison ({pinnedRecords.length})
            </button>
          )}
        </div>

        {pinnedRecords.length === 0 ? (
          <p className="oxmap-mono-muted">
            Pin any 2 to 4 points using the Evidence Inspector &quot;Pin Compare&quot; button (or row pin button) to compare atmospheric, airflow, fuel, geometry, outcome, and provenance telemetry side by side without collapsing distinctions.
          </p>
        ) : (
          <div className="oxmap-comparison-table-wrap">
            <table className="oxmap-comparison-table">
              <thead>
                <tr>
                  <th>Field</th>
                  {pinnedRecords.map((r) => (
                    <th key={r.point_id}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <span>{r.acronym} ({r.record_id})</span>
                        <button
                          type="button"
                          className="oxmap-btn-secondary"
                          onClick={() => onUnpinRecord(r.point_id)}
                          aria-label={`Unpin ${r.record_id}`}
                        >
                          ✕
                        </button>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><strong>Record Category</strong></td>
                  {pinnedRecords.map((r) => <td key={r.point_id}>{r.record_kind}</td>)}
                </tr>
                <tr>
                  <td><strong>Oxygen (% O₂)</strong></td>
                  {pinnedRecords.map((r) => (
                    <td key={r.point_id}>{r.oxygen_pct !== null ? `${r.oxygen_pct.toFixed(1)}%` : 'NOT_REPORTED'}</td>
                  ))}
                </tr>
                <tr>
                  <td><strong>Total Pressure</strong></td>
                  {pinnedRecords.map((r) => (
                    <td key={r.point_id}>{formatPressureValue(r.pressure_atm, pressureUnit)}</td>
                  ))}
                </tr>
                <tr>
                  <td><strong>Gravity Regime</strong></td>
                  {pinnedRecords.map((r) => (
                    <td key={r.point_id}>{r.gravity} {r.gravity_g !== null ? `(${r.gravity_g.toFixed(3)}g)` : '(simulated)'}</td>
                  ))}
                </tr>
                <tr>
                  <td><strong>Airflow (cm/s)</strong></td>
                  {pinnedRecords.map((r) => (
                    <td key={r.point_id}>{r.airflow_cm_s !== null ? `${r.airflow_cm_s.toFixed(1)} cm/s` : 'NOT_REPORTED'}</td>
                  ))}
                </tr>
                <tr>
                  <td><strong>Fuel &amp; Geometry</strong></td>
                  {pinnedRecords.map((r) => (
                    <td key={r.point_id}>{r.fuel || 'NOT_REPORTED'} · {r.sample_geometry || 'No geometry'}</td>
                  ))}
                </tr>
                <tr>
                  <td><strong>Outcome / Burn Time / HRR</strong></td>
                  {pinnedRecords.map((r) => (
                    <td key={r.point_id}>
                      {r.outcome || 'NOT_REPORTED'} · {r.burn_time_s ?? '—'}s · {r.heat_release_w ?? '—'}W
                    </td>
                  ))}
                </tr>
                <tr>
                  <td><strong>Validation &amp; Inspect</strong></td>
                  {pinnedRecords.map((r) => (
                    <td key={r.point_id}>
                      <button type="button" className="oxmap-btn-secondary" onClick={() => onSelectRecord(r)}>
                        Inspect {r.record_id}
                      </button>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 10-Regime Research Coverage Matrix */}
      {coverageMatrix && coverageMatrix.cells.length > 0 && (
        <div className="oxmap-workbench-section" style={{ marginTop: 18 }}>
          <div className="oxmap-block-head">
            <div>
              <span className="oxmap-panel-eyebrow">EMPIRICAL RESEARCH COVERAGE MATRIX (10 MISSION REGIMES)</span>
              <h3>Direct Experimental Validation vs. Proxy, Planned &amp; Simulation-Only Reference Regimes</h3>
            </div>
            <div className="oxmap-gap-pills">
              <span className="is-supported">{coverageMatrix.summary_counts.direct_experimental_coverage || 0} Direct</span>
              <span className="is-partial">
                {(coverageMatrix.summary_counts.partial_coverage || 0) + (coverageMatrix.summary_counts.proxy_evidence || 0)} Partial/Proxy
              </span>
              <span className="is-unsupported">
                {(coverageMatrix.summary_counts.simulation_only_coverage || 0) + (coverageMatrix.summary_counts.no_evidence || 0)} Sim/None
              </span>
            </div>
          </div>

          <div className="oxmap-comparison-table-wrap">
            <table className="oxmap-comparison-table">
              <thead>
                <tr>
                  <th>Habitat / Test Regime</th>
                  <th>Coverage Status</th>
                  <th>Executed Runs</th>
                  <th>KB Matrix</th>
                  <th>0g O₂-P Proxy</th>
                  <th>Planned / Sim Ref</th>
                  <th>Scientific Scope</th>
                </tr>
              </thead>
              <tbody>
                {coverageMatrix.cells.map((cell) => (
                  <tr key={cell.regime_id}>
                    <td>
                      <strong>{cell.label}</strong>
                      <div className="oxmap-mono-muted">Target g: {cell.gravity_target}</div>
                    </td>
                    <td>
                      <span className={`oxmap-cov-status-pill is-${cell.coverage_status}`}>
                        {MATRIX_STATUS_LABEL[cell.coverage_status] || cell.coverage_status}
                      </span>
                    </td>
                    <td><strong>{cell.executed_runs_count}</strong></td>
                    <td>{cell.matrix_conditions_count}</td>
                    <td>{cell.proxy_o2p_runs_count}</td>
                    <td>{cell.planned_conditions_count} planned · {cell.simulation_conditions_count} sim</td>
                    <td className="oxmap-muted-cell">{cell.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
