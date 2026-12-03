'use client';

import React, { useState } from 'react';
import { ParameterSensitivitySpec } from '@/lib/oxygenEvidenceMap';

interface ParameterSensitivityPanelProps {
  sensitivity: ParameterSensitivitySpec;
  targetO2: number;
  targetAtm: number;
  targetGravityG: number;
  onJumpO2?: (nextO2: number) => void;
  onJumpPressureAtm?: (nextAtm: number) => void;
  onJumpGravity?: (nextG: number) => void;
}

type SweepAxis = 'oxygen' | 'pressure' | 'gravity' | 'airflow' | 'oat_table';

export function ParameterSensitivityPanel({
  sensitivity,
  targetO2,
  targetAtm,
  targetGravityG,
  onJumpO2,
  onJumpPressureAtm,
  onJumpGravity,
}: ParameterSensitivityPanelProps) {
  const [axis, setAxis] = useState<SweepAxis>('oxygen');
  const [oatParamId, setOatParamId] = useState<string>('oxygen_pct');

  const maxO2Bin = Math.max(1, ...sensitivity.oxygen_bins.map((b) => b.all_runs_count));
  const maxPBin = Math.max(1, ...sensitivity.pressure_bins.map((b) => b.all_runs_count));
  const maxGBin = Math.max(1, ...sensitivity.gravity_bins.map((b) => b.count));
  const maxABin = Math.max(1, ...sensitivity.airflow_bins.map((b) => b.count));

  const bounds = sensitivity.empirical_bounds;
  const oat = sensitivity.oat_sensitivity;
  const activeOatGroup = oat?.parameters.find((p) => p.id === oatParamId) || oat?.parameters[0];

  return (
    <section className="oxmap-sensitivity-panel oxmap-card" aria-label="Parameter Sensitivity & Coverage Boundaries">
      <div className="hud-terminal-notch" aria-hidden="true" />
      <div className="oxmap-sens-head">
        <div>
          <span className="oxmap-panel-eyebrow">
            PARAMETER SENSITIVITY (7-AXIS OAT + DENSITY) · NON-CAUSAL MODEL SWEEP
          </span>
          <h3>Experimental Support Density vs. Model Extrapolation Curves</h3>
        </div>
        <div className="oxmap-result-tabs">
          {(
            [
              ['oxygen', 'Oxygen (% O₂)'],
              ['pressure', 'Pressure (atm)'],
              ['gravity', 'Gravity (g)'],
              ['airflow', 'Airflow (cm/s)'],
              ['oat_table', '7-Param OAT Explorer'],
            ] as Array<[SweepAxis, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={axis === id ? 'is-active' : ''}
              onClick={() => setAxis(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {sensitivity.causality_note && (
        <div className="oxmap-noncausal-banner">{sensitivity.causality_note}</div>
      )}

      {sensitivity.excursion_alerts.length > 0 ? (
        <div className="oxmap-excursion-alerts">
          <strong>Extrapolation Boundary Alerts for Active Scenario:</strong>
          <ul>
            {sensitivity.excursion_alerts.map((alert) => (
              <li key={alert}>{alert}</li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="oxmap-excursion-ok">
          All checked numerical scenario parameters (O₂, Pressure, Gravity) fall within observed database spans.
        </div>
      )}

      <div className="oxmap-sens-bounds-row">
        <span>
          Observed O₂: <strong>{bounds.o2_min ?? 'N/A'}% – {bounds.o2_max ?? 'N/A'}%</strong>
        </span>
        <span>
          Observed Pressure: <strong>{bounds.pressure_min_atm?.toFixed(3) ?? 'N/A'} – {bounds.pressure_max_atm?.toFixed(3) ?? 'N/A'} atm</strong>
        </span>
        <span>
          Observed Airflow: <strong>{bounds.airflow_min_cm_s ?? 'N/A'} – {bounds.airflow_max_cm_s ?? 'N/A'} cm/s</strong>
        </span>
        <span>
          Observed Flight Gravity: <strong>0.00g only (simulated partial-g E-field proxy only)</strong>
        </span>
      </div>

      {axis === 'oxygen' && (
        <div className="oxmap-sens-bars">
          {sensitivity.oxygen_bins.map((bin) => {
            const isTarget = targetO2 >= bin.min && targetO2 < (bin.max === 100 ? 101 : bin.max);
            const widthPct = Math.round((bin.all_runs_count / maxO2Bin) * 100);
            return (
              <button
                key={bin.label}
                type="button"
                className={`oxmap-sens-row is-${bin.status} ${isTarget ? 'is-current' : ''}`}
                onClick={() => onJumpO2?.((bin.min + bin.max) / 2)}
                title={`Click to sweep crosshair O2 to ${(bin.min + bin.max) / 2}%`}
              >
                <span className="oxmap-sens-lbl">
                  {bin.label} {isTarget ? '◄' : ''}
                </span>
                <div className="oxmap-sens-track">
                  <div className={`oxmap-sens-fill is-${bin.status}`} style={{ width: `${widthPct}%` }} />
                </div>
                <span className="oxmap-sens-val">
                  {bin.all_runs_count} total · {bin.at_target_pressure_count} @ P target ·{' '}
                  <em>{bin.status === 'extrapolated_unsupported' ? 'EXTRAPOLATED' : bin.status.toUpperCase()}</em>
                </span>
              </button>
            );
          })}
        </div>
      )}

      {axis === 'pressure' && (
        <div className="oxmap-sens-bars">
          {sensitivity.pressure_bins.map((bin) => {
            const isTarget = targetAtm >= bin.min && targetAtm < bin.max;
            const widthPct = Math.round((bin.all_runs_count / maxPBin) * 100);
            const mid = Number(((bin.min + bin.max) / 2).toFixed(3));
            return (
              <button
                key={bin.label}
                type="button"
                className={`oxmap-sens-row is-${bin.status} ${isTarget ? 'is-current' : ''}`}
                onClick={() => onJumpPressureAtm?.(mid)}
              >
                <span className="oxmap-sens-lbl">
                  {bin.label} {isTarget ? '◄' : ''}
                </span>
                <div className="oxmap-sens-track">
                  <div className={`oxmap-sens-fill is-${bin.status}`} style={{ width: `${widthPct}%` }} />
                </div>
                <span className="oxmap-sens-val">
                  {bin.all_runs_count} total · {bin.at_target_o2_count} @ O₂ target ·{' '}
                  <em>{bin.status === 'extrapolated_unsupported' ? 'EXTRAPOLATED' : bin.status.toUpperCase()}</em>
                </span>
              </button>
            );
          })}
        </div>
      )}

      {axis === 'gravity' && (
        <div className="oxmap-sens-bars">
          {sensitivity.gravity_bins.map((bin) => {
            const isTarget =
              bin.gravity_g !== null && Math.abs(targetGravityG - bin.gravity_g) <= 0.04;
            const widthPct = Math.round((bin.count / maxGBin) * 100);
            return (
              <button
                key={bin.label}
                type="button"
                className={`oxmap-sens-row is-${bin.status} ${isTarget ? 'is-current' : ''}`}
                onClick={() => bin.gravity_g !== null && onJumpGravity?.(bin.gravity_g)}
              >
                <span className="oxmap-sens-lbl">
                  {bin.label} {isTarget ? '◄' : ''}
                </span>
                <div className="oxmap-sens-track">
                  <div className={`oxmap-sens-fill is-${bin.status}`} style={{ width: `${widthPct}%` }} />
                </div>
                <span className="oxmap-sens-val">
                  {bin.count} runs ·{' '}
                  <em>{bin.status === 'extrapolated_unsupported' ? '0 FLIGHT RUNS (EXTRAPOLATED)' : bin.status.toUpperCase()}</em>
                </span>
              </button>
            );
          })}
        </div>
      )}

      {axis === 'airflow' && (
        <div className="oxmap-sens-bars">
          {sensitivity.airflow_bins.map((bin) => {
            const widthPct = Math.round((bin.count / maxABin) * 100);
            return (
              <div key={bin.label} className={`oxmap-sens-row is-${bin.status}`}>
                <span className="oxmap-sens-lbl">{bin.label}</span>
                <div className="oxmap-sens-track">
                  <div className={`oxmap-sens-fill is-${bin.status}`} style={{ width: `${widthPct}%` }} />
                </div>
                <span className="oxmap-sens-val">
                  {bin.count} runs · <em>{bin.status.toUpperCase()}</em>
                </span>
              </div>
            );
          })}
        </div>
      )}

      {axis === 'oat_table' && oat && (
        <div className="oxmap-oat-container">
          <div className="oxmap-oat-pills" role="tablist" aria-label="One-at-a-Time Parameter Sweep">
            {oat.parameters.map((p) => (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={p.id === activeOatGroup?.id}
                className={p.id === activeOatGroup?.id ? 'is-active' : ''}
                onClick={() => setOatParamId(p.id)}
              >
                {p.label}
              </button>
            ))}
          </div>

          {activeOatGroup && (
            <div className="oxmap-comparison-table-wrap">
              <table className="oxmap-comparison-table">
                <thead>
                  <tr>
                    <th>Perturbed Setting</th>
                    <th>Baseline Output</th>
                    <th>Perturbed Output</th>
                    <th>Abs Δ / Rel Δ%</th>
                    <th>Applicability Transition</th>
                    <th>NASA Run Density &amp; Support</th>
                  </tr>
                </thead>
                <tbody>
                  {activeOatGroup.rows.map((r) => (
                    <tr key={r.label} className={r.is_baseline ? 'is-selected' : ''}>
                      <td>
                        <strong>{r.label}</strong>
                        <div className="oxmap-mono-muted">{r.output_metric}</div>
                      </td>
                      <td>{r.baseline_output ?? 'N/A'}</td>
                      <td>{r.perturbed_output ?? 'NOT_MODELED'}</td>
                      <td>
                        {r.absolute_difference !== null ? `${r.absolute_difference >= 0 ? '+' : ''}${r.absolute_difference}` : 'N/A'}
                        {' · '}
                        {r.relative_difference_pct !== null
                          ? `${r.relative_difference_pct >= 0 ? '+' : ''}${r.relative_difference_pct}%`
                          : `N/A (${r.relative_difference_status})`}
                      </td>
                      <td className="oxmap-mono-muted">{r.applicability_transition}</td>
                      <td>
                        <strong>{r.experimental_run_count} runs</strong> ({r.evidence_support_status})
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
