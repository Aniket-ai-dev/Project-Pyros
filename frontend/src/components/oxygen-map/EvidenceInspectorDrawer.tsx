'use client';

import React, { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  EvidenceRecord,
  PressureUnit,
  compareRecordToScenarioLocal,
  formatPressureValue,
} from '@/lib/oxygenEvidenceMap';
import {
  HabitatScenarioTarget,
  SIMULATOR_LABELS,
  SimulatorSlug,
  createEvidenceSimulatorHandoff,
  recommendSimulatorsForEvidence,
} from '@/lib/evidenceSimulationBridge';

interface EvidenceInspectorDrawerProps {
  record: EvidenceRecord | null;
  habitatScenario: HabitatScenarioTarget;
  toleranceO2: number;
  toleranceAtm: number;
  pressureUnit: PressureUnit;
  onClose: () => void;
  onOpenInvestigationExplorer?: (investigationId: string) => void;
}

function ProvenanceBadge({ status }: { status?: string }) {
  const s = status || 'Unknown';
  const cls =
    s === 'Measured'
      ? 'is-measured'
      : s === 'Extracted from report'
        ? 'is-extracted'
        : s === 'Calculated'
          ? 'is-calculated'
          : s === 'Reported'
            ? 'is-reported'
            : s === 'Not applicable'
              ? 'is-na'
              : 'is-missing';
  return <span className={`oxmap-prov-tag ${cls}`}>{s}</span>;
}

function formatNullableNum(val: number | null | undefined, unit: string, decimals = 2): string {
  if (val === null || val === undefined || Number.isNaN(val)) return 'Not reported';
  return `${Number(val).toFixed(decimals)} ${unit}`.trim();
}

export function EvidenceInspectorDrawer({
  record,
  habitatScenario,
  toleranceO2,
  toleranceAtm,
  pressureUnit,
  onClose,
  onOpenInvestigationExplorer,
}: EvidenceInspectorDrawerProps) {
  const router = useRouter();

  const comparisonRows = useMemo(() => {
    if (!record) return [];
    return compareRecordToScenarioLocal(record, {
      target_o2: habitatScenario.o2_pct,
      target_atm: habitatScenario.pressure_atm,
      target_gravity_g: habitatScenario.gravity_g,
      target_material: habitatScenario.material,
      target_airflow_cm_s: habitatScenario.airflow_cm_s,
      tolerance_o2: toleranceO2,
      tolerance_atm: toleranceAtm,
    });
  }, [record, habitatScenario, toleranceO2, toleranceAtm]);

  const recommendedSims = useMemo(
    () => recommendSimulatorsForEvidence(record, habitatScenario),
    [record, habitatScenario],
  );

  if (!record) {
    return (
      <section className="oxmap-inspector-panel oxmap-card is-empty">
        <div className="hud-terminal-notch" aria-hidden="true" />
        <span className="oxmap-panel-eyebrow">EVIDENCE INSPECTOR</span>
        <h3 className="oxmap-panel-title">Select Any Experimental Marker or Row</h3>
        <p className="oxmap-muted-copy">
          Click any filled experimental run, hollow matrix-condition square, planned mission diamond, or
          missing-axis point in the scatter plot or tables below to inspect all 25 telemetry fields,
          field-level provenance, missing-data disclosures, source report citations, and 10-dimension
          scenario comparison.
        </p>
      </section>
    );
  }

  const fp = record.field_provenance || {};
  const completenessPct = Math.round((record.data_completeness ?? 0) * 100);

  const handleLaunchSim = (slug: SimulatorSlug, mode: 'experimental' | 'habitat') => {
    const handoff = createEvidenceSimulatorHandoff({
      simulator: slug,
      record,
      habitat: habitatScenario,
      mode,
    });
    router.push(handoff.target_route);
  };

  return (
    <section className="oxmap-inspector-panel oxmap-card" aria-label="Detailed Experimental Evidence Inspector">
      <div className="hud-terminal-notch" aria-hidden="true" />
      <div className="oxmap-inspector-head">
        <div>
          <div className="oxmap-inspector-badges">
            <span className="oxmap-kind-pill">{record.record_kind.replace(/_/g, ' ').toUpperCase()}</span>
            <span className={`oxmap-valid-pill is-${record.validation_status}`}>
              {record.evidence_status}
            </span>
            <span className="oxmap-mono-muted">
              {record.record_id} · Completeness {completenessPct}%
            </span>
          </div>
          <h3 className="oxmap-inspector-title">
            {record.acronym} — {record.name}
          </h3>
          <div className="oxmap-inspector-sub">
            {record.psi_id ? <span>{record.psi_id}</span> : <span>No PSI ID (Planned/NTRS)</span>}
            <span>· Campaign: {record.campaign}</span>
            <span>· Facility: {record.hardware_facility}</span>
            {record.is_replicate_run && (
              <span>· Replicate run (group n={record.replicate_group_size})</span>
            )}
          </div>
        </div>

        <div className="oxmap-inspector-actions">
          {onOpenInvestigationExplorer && (
            <button
              type="button"
              className="oxmap-btn-secondary"
              onClick={() => onOpenInvestigationExplorer(record.investigation_id)}
            >
              Mission Dossier
            </button>
          )}
          <a
            href={record.source_url}
            target="_blank"
            rel="noopener noreferrer"
            className="oxmap-btn-secondary"
          >
            Original Source ↗
          </a>
          <button type="button" className="oxmap-btn-close" onClick={onClose}>
            ✕ Close
          </button>
        </div>
      </div>

      {record.overlap_note && (
        <div className="oxmap-overlap-callout">
          <strong>Dataset Relationship / Overlap Disclosure:</strong> {record.overlap_note}
        </div>
      )}

      {record.is_planned_no_data && (
        <div className="oxmap-planned-callout">
          <strong>Planned Investigation Only (Zero Experimental Data):</strong> {record.acronym} has not returned
          partial-gravity flight measurements yet and is excluded from all executed run counters.
        </div>
      )}

      <div className="oxmap-inspector-grid">
        {/* Column 1: Atmosphere & Environmental Telemetry */}
        <div className="oxmap-field-group">
          <h4>Atmospheric &amp; Environmental Telemetry</h4>
          <dl className="oxmap-kv-list">
            <div>
              <dt>Oxygen (% O₂) <ProvenanceBadge status={fp.oxygen_pct} /></dt>
              <dd>{record.oxygen_pct !== null ? `${record.oxygen_pct.toFixed(2)}% (X_O2=${record.o2_mole_fraction ?? 'N/A'})` : 'Not reported'}</dd>
            </div>
            <div>
              <dt>O₂ Partial Pressure <ProvenanceBadge status={fp.po2} /></dt>
              <dd>
                {record.po2_psi !== null && record.po2_kpa !== null
                  ? `${record.po2_psi.toFixed(2)} psi / ${record.po2_kpa.toFixed(1)} kPa`
                  : 'Not reported (requires O₂ & P)'}
              </dd>
            </div>
            <div>
              <dt>Total Pressure <ProvenanceBadge status={fp.pressure_atm} /></dt>
              <dd>
                {record.pressure_atm !== null
                  ? `${record.pressure_atm.toFixed(3)} atm · ${record.pressure_psi?.toFixed(2)} psi · ${record.pressure_kpa?.toFixed(1)} kPa (view: ${formatPressureValue(record.pressure_atm, pressureUnit)})`
                  : 'Not reported (p n/a)'}
              </dd>
            </div>
            <div>
              <dt>Diluent Gas <ProvenanceBadge status={fp.diluent} /></dt>
              <dd>{record.diluent || 'Not reported'}</dd>
            </div>
            <div>
              <dt>Gravity Condition <ProvenanceBadge status={fp.gravity} /></dt>
              <dd>
                {record.gravity}{' '}
                {record.gravity_g !== null ? `(${record.gravity_g.toFixed(3)}g)` : '(simulated partial-g)'}
              </dd>
            </div>
            <div>
              <dt>Forced Airflow <ProvenanceBadge status={fp.airflow_cm_s} /></dt>
              <dd>{formatNullableNum(record.airflow_cm_s, 'cm/s', 2)}</dd>
            </div>
            <div>
              <dt>Sample Geometry <ProvenanceBadge status={fp.sample_geometry} /></dt>
              <dd>{record.sample_geometry || 'Not reported'}</dd>
            </div>
            <div>
              <dt>Ambient Temperature <ProvenanceBadge status={fp.temperature_k} /></dt>
              <dd>{formatNullableNum(record.temperature_k, 'K', 1)}</dd>
            </div>
            <div>
              <dt>Ignition Conditions <ProvenanceBadge status={fp.ignition_condition} /></dt>
              <dd>{record.ignition_condition || 'Not reported'}</dd>
            </div>
          </dl>
        </div>

        {/* Column 2: Experimental Outcome, Measurements & Provenance */}
        <div className="oxmap-field-group">
          <h4>Experimental Outcomes, Measurements &amp; Provenance</h4>
          <dl className="oxmap-kv-list">
            <div>
              <dt>Fuel / Material &amp; State <ProvenanceBadge status={fp.fuel} /></dt>
              <dd>{record.fuel || 'Not reported'} ({record.fuel_state || 'Unknown'})</dd>
            </div>
            <div>
              <dt>Experimental Outcome <ProvenanceBadge status={fp.outcome} /></dt>
              <dd className={record.has_usable_outcome ? 'ox-val-strong' : 'ox-val-muted'}>
                {record.outcome || 'Not reported'}
              </dd>
            </div>
            <div>
              <dt>Burn Duration <ProvenanceBadge status={fp.burn_time_s} /></dt>
              <dd>{formatNullableNum(record.burn_time_s, 's', 1)}</dd>
            </div>
            <div>
              <dt>Heat-Release Rate <ProvenanceBadge status={fp.heat_release_w} /></dt>
              <dd>{formatNullableNum(record.heat_release_w, 'W', 0)}</dd>
            </div>
            <div>
              <dt>Flame Measurements <ProvenanceBadge status={fp.flame_measurements || 'Reported'} /></dt>
              <dd>
                {record.flame_measurements
                  ? Object.entries(record.flame_measurements)
                      .map(([k, v]) => `${k}: ${v}`)
                      .join(' · ')
                  : 'Not reported at run level'}
              </dd>
            </div>
            <div>
              <dt>Smoke / Gas Products <ProvenanceBadge status={fp.gas_measurements || 'Reported'} /></dt>
              <dd>
                {record.gas_measurements
                  ? Object.entries(record.gas_measurements)
                      .map(([k, v]) => `${k}: ${v}`)
                      .join(' · ')
                  : 'Not reported'}
              </dd>
            </div>
            <div>
              <dt>Diagnostic Sensors</dt>
              <dd>{record.sensors?.length ? record.sensors.join(', ') : 'Not reported'}</dd>
            </div>
            <div>
              <dt>Source &amp; Reference <ProvenanceBadge status={record.source === 'ntrs' ? 'Extracted from report' : 'Reported'} /></dt>
              <dd>
                {record.source_organization} · {record.source_reference} ({record.doi_or_report_id})
                {record.csv_row_number ? ` · test_data.csv line ${record.csv_row_number}` : ''}
              </dd>
            </div>
            <div>
              <dt>Missing / Unreported Fields</dt>
              <dd className="ox-val-muted">
                {record.missing_fields?.length ? record.missing_fields.join(', ') : 'None (complete)'}
              </dd>
            </div>
          </dl>
          {record.note && (
            <p className="oxmap-record-note">
              <strong>Source Note:</strong> {record.note}
            </p>
          )}
        </div>
      </div>

      {/* 10-Dimension Target Scenario vs Experimental Record Comparison */}
      <div className="oxmap-comparison-box">
        <div className="oxmap-comparison-head">
          <h4>Scenario Comparison Matrix: Selected Experiment vs. {habitatScenario.label}</h4>
          <span>
            Target: {habitatScenario.o2_pct.toFixed(1)}% O₂ · {habitatScenario.pressure_psi.toFixed(1)} psi ·{' '}
            {habitatScenario.gravity_g.toFixed(3)}g
          </span>
        </div>
        <div className="oxmap-comparison-table-wrap">
          <table className="oxmap-comparison-table">
            <thead>
              <tr>
                <th>Parameter</th>
                <th>Experimental Record</th>
                <th>Target Habitat Scenario</th>
                <th>Alignment</th>
              </tr>
            </thead>
            <tbody>
              {comparisonRows.map((row) => (
                <tr key={row.dimension}>
                  <td>{row.dimension}</td>
                  <td>{row.experiment}</td>
                  <td>{row.target}</td>
                  <td>
                    <span className={`oxmap-cmp-badge is-${row.status}`}>
                      {row.status.toUpperCase()}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Non-Destructive Launch Into Pyros 3D Simulators */}
      <div className="oxmap-sim-handoff-strip">
        <div>
          <span className="oxmap-panel-eyebrow">EVIDENCE-LINKED 3D SIMULATION HANDOFF (NON-DESTRUCTIVE)</span>
          <p className="oxmap-muted-copy">
            Opens target 3D simulator with a comparison banner showing this record&apos;s measured telemetry alongside
            theoretical simulation scaling — without overwriting settings until you confirm.
          </p>
        </div>
        <div className="oxmap-sim-buttons">
          {recommendedSims.slice(0, 3).map((slug) => (
            <button
              key={`exp-${slug}`}
              type="button"
              className="oxmap-btn-primary"
              onClick={() => handleLaunchSim(slug, 'experimental')}
            >
              Simulate Record in {SIMULATOR_LABELS[slug].route}
            </button>
          ))}
          <button
            type="button"
            className="oxmap-btn-secondary"
            onClick={() => handleLaunchSim(recommendedSims[0] || 'combustion', 'habitat')}
          >
            Simulate {habitatScenario.label} Target ↗
          </button>
        </div>
      </div>
    </section>
  );
}
