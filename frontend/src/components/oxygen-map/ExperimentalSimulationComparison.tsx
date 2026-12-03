'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  EvidenceRecord,
  HABITAT_PRESETS,
  compareExperimentToSimulationLocal,
} from '@/lib/oxygenEvidenceMap';
import {
  HabitatScenarioTarget,
  readEvidenceSimulatorHandoff,
} from '@/lib/evidenceSimulationBridge';

interface ExperimentalSimulationComparisonProps {
  selectedRecord: EvidenceRecord | null;
  candidateRecords: EvidenceRecord[];
  habitatScenario: HabitatScenarioTarget;
  onSelectRecord: (record: EvidenceRecord) => void;
}

interface SimulationRegimeOption {
  id: string;
  sim_label: string;
  sim_o2_pct: number;
  sim_pressure_atm: number;
  sim_gravity_g: number;
  sim_material: string | null;
  sim_geometry: string | null;
  sim_airflow_cm_s: number | null;
}

export function ExperimentalSimulationComparison({
  selectedRecord,
  candidateRecords,
  habitatScenario,
  onSelectRecord,
}: ExperimentalSimulationComparisonProps) {
  const [simId, setSimId] = useState<string>('active_target');
  const [storedHandoffLabel, setStoredHandoffLabel] = useState<string | null>(null);

  useEffect(() => {
    const h = readEvidenceSimulatorHandoff();
    if (h?.habitat_scenario) {
      setStoredHandoffLabel(`Last Simulator Handoff (${h.target_route})`);
    }
  }, []);

  const simulationOptions: SimulationRegimeOption[] = useMemo(() => {
    return [
      {
        id: 'active_target',
        sim_label: `Active Scenario (${habitatScenario.label})`,
        sim_o2_pct: habitatScenario.o2_pct,
        sim_pressure_atm: habitatScenario.pressure_atm,
        sim_gravity_g: habitatScenario.gravity_g,
        sim_material: habitatScenario.material,
        sim_geometry: null,
        sim_airflow_cm_s: habitatScenario.airflow_cm_s,
      },
      ...HABITAT_PRESETS.map((p) => ({
        id: `preset_${p.id}`,
        sim_label: `${p.label} Preset (${p.o2_pct}% / ${p.pressure_psi} psi / ${p.gravity_g}g)`,
        sim_o2_pct: p.o2_pct,
        sim_pressure_atm: p.pressure_atm,
        sim_gravity_g: p.gravity_g,
        sim_material: p.default_material,
        sim_geometry: 'NASA-STD-6001 reference coupon',
        sim_airflow_cm_s: p.default_airflow_cm_s,
      })),
      {
        id: 'mars_ambient',
        sim_label: 'Mars Ambient Surface (0.13% O2 / 0.0063 atm / 0.38g)',
        sim_o2_pct: 0.13,
        sim_pressure_atm: 0.0063,
        sim_gravity_g: 0.38,
        sim_material: 'Rover Avionics / Soil Dust CO2',
        sim_geometry: 'Open atmospheric cell',
        sim_airflow_cm_s: 5.0,
      },
    ];
  }, [habitatScenario]);

  const activeRecord = selectedRecord || candidateRecords[0] || null;
  const activeSim = simulationOptions.find((o) => o.id === simId) || simulationOptions[0];

  const comparison = useMemo(() => {
    if (!activeRecord) return null;
    return compareExperimentToSimulationLocal(activeRecord, activeSim);
  }, [activeRecord, activeSim]);

  if (!activeRecord || !comparison) {
    return null;
  }

  const expEv = comparison.experimental_evidence;
  const pySim = comparison.pyros_simulation;
  const gate = comparison.residual_gate;
  const expl = comparison.explanation;

  return (
    <section className="oxmap-exp-sim-panel oxmap-card" aria-label="Experimental vs Simulation Comparison">
      <div className="hud-terminal-notch" aria-hidden="true" />
      <div className="oxmap-exp-sim-head">
        <div>
          <span className="oxmap-panel-eyebrow">SEPARATED EXPERIMENTAL EVIDENCE VS. PYROS SIMULATION GATE</span>
          <h3>8-Check Residual Comparability Gate &amp; Structural Explanation</h3>
          <p className="oxmap-muted-copy">{comparison.strict_residual_policy}</p>
        </div>

        <div className="oxmap-exp-sim-selectors">
          <label>
            <span>Experimental Record</span>
            <select
              className="oxmap-select"
              value={activeRecord.point_id}
              onChange={(e) => {
                const found = candidateRecords.find((c) => c.point_id === e.target.value);
                if (found) onSelectRecord(found);
              }}
            >
              {!candidateRecords.some((c) => c.point_id === activeRecord.point_id) && (
                <option value={activeRecord.point_id}>
                  {activeRecord.record_id} ({activeRecord.acronym} · selected)
                </option>
              )}
              {candidateRecords.slice(0, 40).map((c) => (
                <option key={c.point_id} value={c.point_id}>
                  {c.record_id} · {c.acronym} ({c.oxygen_pct ?? 'O2 n/a'}% / {c.pressure_atm?.toFixed(2) ?? 'P n/a'} atm)
                </option>
              ))}
            </select>
          </label>

          <label>
            <span>Simulation Regime {storedHandoffLabel ? `· ${storedHandoffLabel}` : ''}</span>
            <select
              className="oxmap-select"
              value={activeSim.id}
              onChange={(e) => setSimId(e.target.value)}
            >
              {simulationOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.sim_label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* Separated Evidence vs Simulation Summary Cards */}
      {expEv && pySim && (
        <div className="oxmap-split-cards">
          <article className="oxmap-split-card is-exp">
            <span className="oxmap-split-badge">NASA EXPERIMENTAL EVIDENCE · NON-SIMULATION</span>
            <h4>
              {expEv.investigation_acronym} ({expEv.record_id})
            </h4>
            <p className="oxmap-mono-muted">
              Status: {expEv.validation_status} · Citations: {(expEv.citation_ids || []).join(', ') || 'None'}
            </p>
            <div className="oxmap-split-kv">
              <span>O₂ / P: {expEv.reported_inputs?.o2_pct ?? 'NOT_REPORTED'}% / {expEv.reported_inputs?.pressure_psi ?? 'NOT_REPORTED'} psi</span>
              <span>Gravity: {expEv.reported_inputs?.gravity} ({expEv.reported_inputs?.gravity_g ?? 'N/A'}g)</span>
              <span>Airflow: {expEv.reported_inputs?.airflow_cm_s !== null && expEv.reported_inputs?.airflow_cm_s !== undefined ? `${expEv.reported_inputs.airflow_cm_s} cm/s` : 'NOT_REPORTED'}</span>
              <span>Observed: {expEv.observed_metrics?.outcome || 'NOT_REPORTED'} · Burn {expEv.observed_metrics?.burn_time_s ?? 'NOT_REPORTED'}s</span>
            </div>
          </article>

          <article className="oxmap-split-card is-sim">
            <span className="oxmap-split-badge is-sim">PYROS THEORETICAL SIMULATION · NOT EXPERIMENTAL DATA</span>
            <h4>
              {pySim.simulation_label} ({pySim.physics_engine_version})
            </h4>
            <p className="oxmap-mono-muted">Derived reduced-order physics outputs ONLY — never substitute for NASA measurements.</p>
            <div className="oxmap-split-kv">
              <span>O₂ / P: {pySim.inputs?.o2_pct}% / {pySim.inputs?.pressure_psi} psi</span>
              <span>Gravity: {pySim.inputs?.gravity_g}g · Enhancement: {pySim.derived_outputs?.oxygen_enhancement_factor}×</span>
              <span>Roper L_f: {pySim.derived_outputs?.roper_flame_height_mm} mm ({pySim.derived_outputs?.roper_confidence_label})</span>
              <span>V_conv: {pySim.derived_outputs?.natural_convection_velocity_m_s} m/s · Gr ratio: {pySim.derived_outputs?.buoyancy_grashof_ratio}</span>
            </div>
          </article>
        </div>
      )}

      {/* 8-Check Comparability Gate Banner */}
      {gate && (
        <div className="oxmap-gate-banner">
          <div className="oxmap-gate-banner-top">
            <strong>{gate.status_banner}</strong>
            <span className="oxmap-mono-muted">
              Combustion Response Gate: {gate.checks_passed.length}/8 passed · {gate.checks_failed.length}/8 blocked
            </span>
          </div>
          <div className="oxmap-gate-pills">
            {Object.entries(gate.checks).map(([k, ok]) => (
              <span key={k} className={`oxmap-gate-pill ${ok ? 'is-pass' : 'is-fail'}`}>
                {ok ? '✓' : '✕'} {k}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="oxmap-comparison-table-wrap" style={{ marginTop: 12 }}>
        <table className="oxmap-comparison-table">
          <thead>
            <tr>
              <th>Physical Parameter</th>
              <th>Experimental Evidence ({activeRecord.acronym})</th>
              <th>Pyros Simulation ({activeSim.sim_label.split('(')[0].trim()})</th>
              <th>Residual Gate</th>
              <th>Uncertainty &amp; Comparability Basis</th>
            </tr>
          </thead>
          <tbody>
            {comparison.rows.map((row) => (
              <tr key={row.parameter}>
                <td>
                  <strong>{row.parameter}</strong>
                  <div className="oxmap-mono-muted">Unit: {row.unit}</div>
                </td>
                <td>
                  <div className="ox-col-exp">{row.experimental_value}</div>
                  <span className="oxmap-prov-tag is-reported">{row.experimental_status}</span>
                </td>
                <td>
                  <div className="ox-col-sim">{row.simulation_value}</div>
                  <span className="oxmap-prov-tag is-calculated">{row.simulation_status}</span>
                </td>
                <td>
                  <span className={`oxmap-residual-pill ${row.comparable ? 'is-comparable' : 'is-na'}`}>
                    {row.residual}
                  </span>
                </td>
                <td className="oxmap-muted-cell">{row.uncertainty_note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* 6-Part Structured Explanation */}
      {expl && (
        <div className="oxmap-expl-grid">
          <div>
            <strong>What Matches:</strong> {expl.what_matches.length ? expl.what_matches.join(' · ') : 'None within strict tolerances.'}
          </div>
          <div>
            <strong>What Differs:</strong> {expl.what_differs.length ? expl.what_differs.join(' · ') : 'None'}
          </div>
          <div>
            <strong>Comparable Quantities:</strong> {expl.comparable_quantities.length ? expl.comparable_quantities.join(', ') : 'None'}
          </div>
          <div>
            <strong>Non-Comparable Quantities:</strong> {expl.non_comparable_quantities.join(', ')}
          </div>
          <div>
            <strong>Missing Inputs Blocking Comparison:</strong> {expl.missing_inputs_blocking_comparison.join(' · ')}
          </div>
          <div>
            <strong>Applicability Assessment:</strong> {expl.applicability_assessment}
          </div>
        </div>
      )}
    </section>
  );
}
