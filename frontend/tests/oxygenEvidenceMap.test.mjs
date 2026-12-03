 import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

// Compile pure TS engine modules into an isolated temp directory for Node unit testing
const tmpOutDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pyros-evidence-test-'));
const tscBin = path.join(
  frontendRoot,
  'node_modules',
  'typescript',
  'bin',
  'tsc',
);

execFileSync(
  process.execPath,
  [
    tscBin,
    '--target',
    'ES2022',
    '--module',
    'commonjs',
    '--resolveJsonModule',
    '--esModuleInterop',
    '--skipLibCheck',
    '--outDir',
    tmpOutDir,
    path.join(frontendRoot, 'src', 'lib', 'oxygenEvidenceMap.ts'),
    path.join(frontendRoot, 'src', 'lib', 'evidenceSimulationBridge.ts'),
  ],
  { cwd: frontendRoot, stdio: 'pipe' },
);

const ev = require(path.join(tmpOutDir, 'lib', 'oxygenEvidenceMap.js'));
const bridge = require(path.join(tmpOutDir, 'lib', 'evidenceSimulationBridge.js'));

test.after(() => {
  fs.rmSync(tmpOutDir, { recursive: true, force: true });
});

test('synchronous snapshot prevents 0/0 runs and separates record hierarchy', () => {
  const payload = ev.getSnapshotEvidencePayload();
  assert.equal(payload.data_source_status, 'offline_snapshot');
  assert.equal(payload.total_points, 2107);
  assert.equal(payload.experimental_runs_count, 2055);
  assert.equal(payload.test_matrix_conditions_count, 49);
  assert.equal(payload.planned_points_count, 3);
  assert.equal(payload.investigations_count, 24);
  assert.equal(payload.kb_investigations_count, 22);
  assert.equal(payload.campaigns_count, 8);
  assert.equal(payload.points.length, 2107);
});

test('pressure unit conversions round-trip accurately across atm, kPa, and psi', () => {
  assert.ok(Math.abs(ev.psiToAtm(ev.ATM_TO_PSI) - 1.0) < 1e-6);
  assert.ok(Math.abs(ev.atmToPsi(ev.psiToAtm(8.2)) - 8.2) < 1e-6);
  assert.ok(Math.abs(ev.kpaToAtm(ev.ATM_TO_KPA) - 1.0) < 1e-6);
  assert.ok(Math.abs(ev.atmToKpa(ev.kpaToAtm(55.8)) - 55.8) < 1e-6);
  assert.ok(Math.abs(ev.kpaToPsi(ev.psiToKpa(14.696)) - 14.696) < 1e-4);
  assert.equal(ev.formatPressureValue(null, 'psi'), 'Not reported');
});

test('missing values stay null (never coerced to 0) while literal 0 burn_time is preserved', () => {
  const { points } = ev.getSnapshotEvidencePayload();
  const runs = points.filter((p) => p.record_kind === 'experimental_run');
  const missingP = runs.filter((r) => r.pressure_atm === null);
  const missingO2 = runs.filter((r) => r.oxygen_pct === null);
  const missingBoth = runs.filter((r) => r.pressure_atm === null && r.oxygen_pct === null);

  assert.equal(missingP.length, 193);
  assert.equal(missingO2.length, 10);
  assert.equal(missingBoth.length, 1);

  const cfigZero = runs.filter((r) => r.psi_id === 'PSI-159' && r.burn_time_s === 0);
  assert.equal(cfigZero.length, 57);
  assert.equal(cfigZero[0].field_provenance.burn_time_s, 'Measured');
});

test('5-tier classification, Moon Base partial-g disclosure, and high-pressure 5.0 atm matching', () => {
  const { points } = ev.getSnapshotEvidencePayload();

  // Moon Base (34% / 8.2 psi / 0.165g)
  const moon = ev.analyzeEvidenceConditionsLocal(points, 34.0, 0.558, {
    preset_id: 'moon_base',
    target_gravity_g: 0.165,
    target_material: 'PMMA',
  });
  assert.equal(moon.verdict.executed_in_box_count, 41);
  assert.equal(moon.verdict.planned_in_box_count, 2);
  assert.equal(moon.verdict.classification, 'Oxygen-pressure match only');
  assert.equal(moon.gap_analysis.is_partial_gravity_unsupported, true);

  // ISS (21% / 14.7 psi / 0.0g)
  const iss = ev.analyzeEvidenceConditionsLocal(points, 21.0, 1.0, {
    preset_id: 'iss',
    target_gravity_g: 0.0,
  });
  assert.equal(iss.verdict.executed_in_box_count, 1111);
  assert.equal(iss.verdict.classification, 'Direct match (multi-parameter)');

  // Spacesuit (100% / 4.3 psi)
  const suit = ev.analyzeEvidenceConditionsLocal(points, 100.0, ev.psiToAtm(4.3), {
    preset_id: 'spacesuit',
    target_gravity_g: 0.165,
  });
  assert.equal(suit.verdict.executed_in_box_count, 0);
  assert.equal(suit.verdict.classification, 'No direct evidence');

  // High pressure 5.0 atm
  const highP = ev.analyzeEvidenceConditionsLocal(points, 21.0, 5.0, {
    tolerance_o2: 5.0,
    tolerance_atm: 0.25,
  });
  assert.ok(highP.verdict.executed_in_box_count > 0);
});

test('dynamic filtered coverage, 10-row comparison, CSV export, and non-destructive bridge', () => {
  const payload = ev.getSnapshotEvidencePayload();
  const ntrsOnly = payload.points.filter((p) =>
    ev.matchesEvidenceFilters(p, { source_filter: 'ntrs' }),
  );
  const covNtrs = ev.computeFilteredCoverageAnalytics(ntrsOnly, payload.coverage_analytics);
  assert.equal(covNtrs.total_individual_runs, 15);
  assert.equal(covNtrs.ntrs_report_runs_count, 15);
  assert.equal(covNtrs.psi_csv_runs_count, 0);

  const moon = ev.analyzeEvidenceConditionsLocal(payload.points, 34.0, 0.558, {
    preset_id: 'moon_base',
    target_gravity_g: 0.165,
    target_material: 'PMMA',
  });
  const sample = moon.matching_executed[0];
  const cmpRows = ev.compareRecordToScenarioLocal(sample, {
    target_o2: 34.0,
    target_atm: 0.558,
    target_gravity_g: 0.165,
    target_material: 'PMMA',
    target_airflow_cm_s: 10.0,
  });
  assert.equal(cmpRows.length, 10);

  const csv = ev.generateEvidenceCsvReport(moon, 'matched', [], payload.coverage_analytics);
  assert.ok(csv.includes('NOT_REPORTED'));
  assert.ok(!csv.includes('psi.nasa.gov/investigations/'));
  assert.ok(csv.includes('reconciliation_bucket'));
  assert.ok(csv.includes('dataset_version'));
  assert.ok(csv.includes('report_manifest_id'));

  // Reproducible JSON & Markdown v3.0 report validation
  const repJson = JSON.parse(ev.generateReproducibleJsonReport(moon, payload.coverage_analytics));
  assert.equal(repJson.report_schema, 'pyros-evidence-report-v3.0');
  assert.ok(repJson.report_manifest_id.startsWith('MANIFEST-'));
  assert.equal(repJson.reconciliation_summary.primary_sum_check, 2055);
  assert.ok(repJson.csv_sha256);
  assert.ok(repJson.generated_at_utc);
  assert.equal(repJson.model_equations_and_assumptions.models.length, 6);
  const repMd = ev.generateReproducibleMarkdownReport(moon, payload.coverage_analytics);
  assert.ok(repMd.includes('sum=2055'));
  assert.ok(repMd.includes('HYPOTHETICAL RESEARCH PROPOSAL — NOT AN APPROVED NASA EXPERIMENT'));
  assert.ok(!repMd.includes('(undefined)'));
  assert.ok(repMd.includes('https://psi.nasa.gov/'));

  // Experiment vs Simulation Comparison strict residual rules
  const missingPRun = payload.points.find(
    (p) => p.record_kind === 'experimental_run' && p.pressure_atm === null && p.oxygen_pct !== null,
  );
  const simCmp = ev.compareExperimentToSimulationLocal(missingPRun, {
    sim_label: 'Moon Base 0.165g',
    sim_o2_pct: 34.0,
    sim_pressure_atm: 0.558,
    sim_gravity_g: 0.165,
    sim_material: 'PMMA',
    sim_airflow_cm_s: 10.0,
  });
  const o2Row = simCmp.rows.find((r) => r.parameter.includes('Oxygen Concentration'));
  const pRow = simCmp.rows.find((r) => r.parameter.includes('Total Atmospheric Pressure'));
  const obsRow = simCmp.rows.find((r) => r.parameter.includes('Combustion Response'));
  assert.equal(o2Row.comparable, true);
  assert.equal(pRow.comparable, false);
  assert.equal(obsRow.comparable, false);

  // Canonical 6-bucket mutual exclusivity across all 4 habitat presets + custom 5.0 atm
  for (const preset of payload.presets) {
    const res = ev.analyzeEvidenceConditionsLocal(payload.points, preset.o2_pct, preset.pressure_atm, {
      preset_id: preset.id,
      target_gravity_g: preset.gravity_g,
      target_material: preset.default_material,
    });
    const rec = res.verdict.reconciliation;
    assert.equal(rec.total_pool_runs, 2055);
    assert.equal(
      rec.exact_matches_count +
        rec.close_matches_count +
        rec.o2_only_matches_count +
        rec.pressure_only_matches_count +
        rec.missing_both_axes_count +
        rec.outside_window_count,
      2055,
      `Primary sum check failed for ${preset.id}`,
    );
    assert.equal(rec.both_axes_runs_count, 1853);
    assert.equal(rec.plottable_missing_pressure_count, 192);
    assert.equal(rec.missing_pressure_runs_count, 193);
    assert.equal(rec.plottable_missing_oxygen_count, 9);
    assert.equal(rec.missing_oxygen_runs_count, 10);
    assert.equal(rec.missing_both_axes_count, 1);
  }
  assert.equal(moon.verdict.reconciliation.outside_window_count, 1678);
  assert.equal(moon.parameter_sensitivity.excursion_alerts.length > 0, true);
  assert.equal(moon.gap_analysis.hypothetical_proposals.length > 0, true);
  for (const prop of moon.gap_analysis.hypothetical_proposals) {
    assert.equal(prop.is_hypothetical, true);
    assert.ok(prop.proposal_badge.includes('HYPOTHETICAL'));
  }

  // Mock browser sessionStorage for handoff bridge verification
  const store = new Map();
  globalThis.window = {
    sessionStorage: {
      setItem: (k, v) => store.set(k, v),
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      removeItem: (k) => store.delete(k),
    },
  };

  const handoff = bridge.createEvidenceSimulatorHandoff({
    simulator: 'moon',
    record: sample,
    habitat: {
      label: 'Moon Base',
      o2_pct: 34.0,
      pressure_atm: 0.558,
      pressure_psi: 8.2,
      gravity_g: 0.165,
      material: 'PMMA',
      airflow_cm_s: 10.0,
      preset_id: 'moon_base',
    },
    mode: 'experimental',
  });
  assert.equal(handoff.requested_load_mode, 'experimental');
  assert.equal(handoff.physics_preview.is_derived_estimate, true);
  assert.equal(handoff.source_record.record_id, sample.record_id);

  const readBack = bridge.readEvidenceSimulatorHandoff('moon');
  assert.equal(readBack.id, handoff.id);
  bridge.clearEvidenceSimulatorHandoff();
  assert.equal(bridge.readEvidenceSimulatorHandoff('moon'), null);
  delete globalThis.window;
});

test('Phase 3 integrity: 6-model applicability, filter parity, dynamic analytics zero-denom, 8-check gate, 10-dim gaps & OAT sensitivity', () => {
  const payload = ev.getSnapshotEvidencePayload();

  // 1. Canonical Dataset Identity & Citations Registry
  assert.equal(payload.dataset_identity?.sha256_full?.length, 64);
  assert.equal(payload.dataset_identity?.engine_schema_version, '3.0.0');
  assert.equal(payload.dataset_identity?.normalization_version, 'norm-3.0.0');
  assert.ok(Object.keys(payload.citations_registry || {}).length >= 25);

  // 2. Filter parity: psi_kb, planned, aerosol, TERRESTRIAL, empty zero denominator
  const kbOnly = payload.points.filter((p) => ev.matchesEvidenceFilters(p, { source_filter: 'psi_kb' }));
  const plannedOnly = payload.points.filter((p) => ev.matchesEvidenceFilters(p, { source_filter: 'planned' }));
  const aerosolOnly = payload.points.filter((p) => ev.matchesEvidenceFilters(p, { fuel_state_filter: 'aerosol' }));
  const emptyFiltered = payload.points.filter((p) => ev.matchesEvidenceFilters(p, { gravity_filter: 'TERRESTRIAL' }));
  assert.equal(kbOnly.length, 52);
  assert.equal(plannedOnly.length, 3);
  assert.ok(aerosolOnly.length > 0);
  assert.equal(emptyFiltered.length, 0);

  const emptyCov = ev.computeFilteredCoverageAnalytics(emptyFiltered, payload.coverage_analytics);
  assert.equal(emptyCov.total_individual_runs, 0);
  assert.equal(emptyCov.kb_investigations_count, 0);
  assert.equal(emptyCov.unique_run_signatures_count, 0);

  // 3. Moon Base physics models: review flag + blocked quiescent extinction when airflow is null
  const nullAfModels = ev.buildPhysicsModelsSpecLocal({
    o2_pct: 34.0,
    pressure_atm: 8.2 / 14.696,
    gravity_g: 0.165,
    airflow_cm_s: null,
  });
  assert.equal(nullAfModels.models.length, 6);
  const enh = nullAfModels.models.find((m) => m.id === 'oxygen_enhancement');
  const qExt = nullAfModels.models.find((m) => m.id === 'quiescent_extinction');
  assert.equal(enh.applicability_classification, 'requires_scientific_review');
  assert.equal(qExt.applicability_classification, 'not_validated');
  assert.equal(qExt.output.value, null);

  // 4. 10-dim gaps, 10-regime coverage matrix, 7-param non-causal OAT sensitivity
  const moon = ev.analyzeEvidenceConditionsLocal(payload.points, 34.0, 0.558, {
    preset_id: 'moon_base',
    target_gravity_g: 0.165,
    target_material: 'PMMA',
  });
  assert.equal(moon.gap_analysis.dimensions.length, 10);
  assert.equal(moon.coverage_matrix?.cells.length, 10);
  assert.equal(moon.parameter_sensitivity.oat_sensitivity?.parameters_count, 7);
  assert.equal(moon.parameter_sensitivity.oat_sensitivity?.is_non_causal_sensitivity_only, true);
  assert.equal(typeof moon.derived_physics_estimate.roper_confidence, 'number');

  // Zero-baseline airflow OAT relative diff stays null (no /0 Infinity/NaN)
  const zeroAfAnalysis = ev.analyzeEvidenceConditionsLocal(payload.points, 21.0, 1.0, {
    target_gravity_g: 0.5,
    target_airflow_cm_s: 0.0,
  });
  const afRows = zeroAfAnalysis.parameter_sensitivity.oat_sensitivity?.parameters.find((p) => p.id === 'airflow_cm_s')?.rows || [];
  assert.ok(afRows.length > 0 && afRows.every((r) => r.relative_difference_pct === null));

  // 5. 8-check gate for SIMULATED_PARTIAL ACME E-FIELD record
  const efieldRun = payload.points.find((p) => p.gravity === 'SIMULATED_PARTIAL' && p.record_kind === 'experimental_run');
  const cmpEf = ev.compareExperimentToSimulationLocal(efieldRun, {
    sim_label: 'Moon Base',
    sim_o2_pct: 34.0,
    sim_pressure_atm: 0.558,
    sim_gravity_g: 0.165,
  });
  assert.equal(cmpEf.residual_gate?.status_banner, 'NOT DIRECTLY COMPARABLE — RESIDUAL NOT CALCULATED');
  assert.equal(Object.keys(cmpEf.residual_gate?.checks || {}).length, 8);
  const gRow = cmpEf.rows.find((r) => r.parameter.includes('Gravitational'));
  assert.equal(gRow.comparable, false);
  assert.equal(gRow.residual_numeric, null);
});
