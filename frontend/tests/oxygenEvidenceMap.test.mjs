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

  const csv = ev.generateEvidenceCsvReport(moon, 'matched');
  assert.ok(csv.includes('NOT_REPORTED'));
  assert.ok(!csv.includes('psi.nasa.gov/investigations/'));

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
