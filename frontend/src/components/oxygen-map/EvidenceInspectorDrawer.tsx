'use client';

import React, { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  CitationRegistryEntry,
  EvidenceRecord,
  PressureUnit,
  classifyEvidenceRecord,
  compareRecordToScenarioLocal,
  formatPressureValue,
  getOfficialInvestigationDetailLink,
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
  citationsRegistry?: Record<string, CitationRegistryEntry>;
  isComparePinned?: boolean;
  pinnedCount?: number;
  onToggleComparePin?: (record: EvidenceRecord) => void;
  onClose: () => void;
  onOpenInvestigationExplorer?: (investigationId: string) => void;
}

function ProvenanceBadge({ status }: { status?: string }) {
  const s = status || 'Not reported';
  const cls = s.startsWith('Measured')
    ? 'is-measured'
    : s.startsWith('Extracted')
      ? 'is-extracted'
      : s.startsWith('Calculated')
        ? 'is-calculated'
        : s.startsWith('Reported')
          ? 'is-reported'
          : s.startsWith('Not applicable')
            ? 'is-na'
            : 'is-missing';
  return <span className={`oxmap-prov-tag ${cls}`}>{s}</span>;
}

function formatNullableNum(val: number | null | undefined, unit: string, decimals = 2): string {
  if (val === null || val === undefined || Number.isNaN(val)) return 'Not reported';
  return `${Number(val).toFixed(decimals)} ${unit}`.trim();
}

function formatSensorsList(
  sensors?: Array<string | { sensor_type?: string; measurement_type?: string; units?: string }>,
): string {
  if (!Array.isArray(sensors) || sensors.length === 0) return 'Not reported';
  return sensors
    .map((s) => {
      if (typeof s === 'string') return s;
      const st = s?.sensor_type || 'Sensor';
      const mt = s?.measurement_type ? ` (${s.measurement_type}` : '';
      const un = s?.units ? `, ${s.units})` : mt ? ')' : '';
      return `${st}${mt}${un}`;
    })
    .join(' · ');
}

function formatMeasurementField(val: string | Record<string, any> | null | undefined, fallback = 'Not reported'): string {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'string') return val.trim() || fallback;
  if (typeof val === 'object') {
    const entries = Object.entries(val);
    return entries.length > 0 ? entries.map(([k, v]) => `${k}: ${v}`).join(' · ') : fallback;
  }
  return String(val);
}

export function EvidenceInspectorDrawer({
  record,
  habitatScenario,
  toleranceO2,
  toleranceAtm,
  pressureUnit,
  citationsRegistry = {},
  isComparePinned = false,
  pinnedCount = 0,
  onToggleComparePin,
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
  const liveClass = classifyEvidenceRecord(
    record,
    habitatScenario.o2_pct,
    habitatScenario.pressure_atm,
    toleranceO2,
    toleranceAtm,
    0.5,
    0.02,
  );
  const primaryCatLabel = (record.primary_category || liveClass.primary_category).replace(/_/g, ' ').toUpperCase();
  const availEntries = Object.entries(fp);
  const availableFieldCount = availEntries.filter(
    ([, st]) => !String(st).startsWith('Not reported') && !String(st).startsWith('Not applicable') && !String(st).startsWith('Unknown'),
  ).length;

  const officialDetailLink = getOfficialInvestigationDetailLink(
    record.investigation_id,
    record.acronym,
    record.campaign,
  );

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
            {record.record_kind === 'experimental_run' && (
              <span className="oxmap-tier-pill is-close">{primaryCatLabel}</span>
            )}
            <span className={`oxmap-valid-pill is-${record.validation_status}`}>
              {record.evidence_status}
            </span>
            <span className="oxmap-mono-muted">
              {record.record_id} · Available Fields: {availableFieldCount}/{availEntries.length || 15} ({completenessPct}%)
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
          <div className="oxmap-mono-muted" style={{ marginTop: 4 }}>
            Classification Reason: {record.classification_reason || liveClass.reason}
          </div>
        </div>

        <div className="oxmap-inspector-actions">
          {onToggleComparePin && (
            <button
              type="button"
              className={isComparePinned ? 'oxmap-btn-primary' : 'oxmap-btn-secondary'}
              onClick={() => onToggleComparePin(record)}
              title="Pin up to 4 records for side-by-side multi-run comparison"
            >
              {isComparePinned ? `Pinned (${pinnedCount}/4) ✓` : `Pin Compare (${pinnedCount}/4)`}
            </button>
          )}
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
          {officialDetailLink && (
            <a
              href={officialDetailLink.url}
              target="_blank"
              rel="noopener noreferrer"
              className="oxmap-btn-secondary"
            >
              {officialDetailLink.label} ↗
            </a>
          )}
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
              <dt>Oxygen (% O₂) <ProvenanceBadge status={fp.oxygen ?? fp.oxygen_pct} /></dt>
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
              <dt>Total Pressure <ProvenanceBadge status={fp.pressure ?? fp.pressure_atm} /></dt>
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
              <dt>Gravity Condition <ProvenanceBadge status={fp.gravity || (record.gravity_g !== null ? 'Reported' : 'Reported (simulated)')} /></dt>
              <dd>
                {record.gravity}{' '}
                {record.gravity_g !== null ? `(${record.gravity_g.toFixed(3)}g)` : '(simulated partial-g)'}
              </dd>
            </div>
            <div>
              <dt>Forced Airflow <ProvenanceBadge status={fp.airflow ?? fp.airflow_cm_s} /></dt>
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
              <dt>Fuel / Material &amp; State <ProvenanceBadge status={fp.fuel || (record.fuel ? 'Reported' : 'Not reported')} /></dt>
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
              <dt>Flame Measurements <ProvenanceBadge status={fp.flame_measurements || 'Not reported'} /></dt>
              <dd>{formatMeasurementField(record.flame_measurements, 'Not reported at run level')}</dd>
            </div>
            <div>
              <dt>Smoke / Gas Products <ProvenanceBadge status={fp.gas_measurements || 'Not reported'} /></dt>
              <dd>{formatMeasurementField(record.gas_measurements, 'Not reported')}</dd>
            </div>
            <div>
              <dt>Diagnostic Sensors</dt>
              <dd>{formatSensorsList(record.sensors)}</dd>
            </div>
            <div>
              <dt>Source &amp; Reference <ProvenanceBadge status={record.source === 'ntrs' ? 'Extracted from report' : 'Reported'} /></dt>
              <dd>
                {record.source_organization} · {record.source_reference} ({record.doi_or_report_id})
                {record.csv_row_number ? ` · test_data.csv line ${record.csv_row_number}` : ''}
              </dd>
            </div>
            <div>
              <dt>Missing / Unreported Fields ({record.missing_fields?.length || 0})</dt>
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

      {/* Field-Level Value Representations, Transformation Audit Trail & Citations */}
      {(record.value_representations || record.transformation_history?.length || record.citation_ids?.length) && (
        <div className="oxmap-comparison-box">
          <div className="oxmap-comparison-head">
            <h4>Scientific Value Provenance, Transformation Audit &amp; Citations</h4>
            <span className="oxmap-mono-muted">
              Parent Investigation: {record.parent_investigation_id || record.investigation_id}
              {record.psi47_shared_group ? ' · PSI-47 Shared Group (non-duplicated)' : ''}
            </span>
          </div>

          {record.value_representations && (
            <div className="oxmap-comparison-table-wrap" style={{ marginBottom: 10 }}>
              <table className="oxmap-comparison-table">
                <thead>
                  <tr>
                    <th>Field</th>
                    <th>Raw Source Value</th>
                    <th>Normalized Value</th>
                    <th>Calculated Value</th>
                    <th>Availability Status</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(record.value_representations).map(([fld, rep]) => (
                    <tr key={fld}>
                      <td><strong>{fld}</strong></td>
                      <td>{rep.raw_value !== null && rep.raw_value !== undefined ? `${rep.raw_value} ${rep.raw_unit || ''}` : 'NOT_REPORTED'}</td>
                      <td>{rep.normalized_value !== null && rep.normalized_value !== undefined ? `${rep.normalized_value} ${rep.normalized_unit || ''}` : '—'}</td>
                      <td>{rep.calculated_value !== null && rep.calculated_value !== undefined ? `${rep.calculated_value} ${rep.calculated_unit || ''}` : '—'}</td>
                      <td><span className="oxmap-prov-tag is-reported">{rep.availability_status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {record.transformation_history && record.transformation_history.length > 0 && (
            <div className="oxmap-transform-list">
              <strong>Transformation Audit Trail ({record.transformation_history.length} steps):</strong>
              <ul>
                {record.transformation_history.map((step, i) => (
                  <li key={`${step.field}-${i}`}>
                    <code>{step.field}</code>: <em>{step.operation}</em> ({step.unit_conversion}) · raw={String(step.raw_input)} → output={String(step.output_value)} [<code>{step.rule_version}</code>]
                  </li>
                ))}
              </ul>
            </div>
          )}

          {record.citation_ids && record.citation_ids.length > 0 && (
            <div className="oxmap-citations-row">
              <strong>Structured Citations:</strong>
              {record.citation_ids.map((cid) => {
                const cit = citationsRegistry[cid];
                if (!cit) return <span key={cid} className="oxmap-citation-pill">{cid}</span>;
                return (
                  <a
                    key={cid}
                    href={cit.canonical_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="oxmap-citation-pill"
                    title={`${cit.title} (${cit.source_tier}, ${cit.verification_status})`}
                  >
                    {cit.document_identifier} [{cit.source_tier}] ↗
                  </a>
                );
              })}
            </div>
          )}
        </div>
      )}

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
