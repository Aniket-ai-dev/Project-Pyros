/**
 * oxygenEvidenceMap.ts
 * Central TypeScript mirror of the Pyros Scientific Data Engine and
 * Oxygen & Pressure Evidence Map analytics (backend/src/data/evidence_map.py).
 *
 * Hydrates synchronously from scientificEvidenceSnapshot.json (generated directly
 * from backend ScientificDataEngine) so SSR and first paint NEVER display 0 / 0 Runs.
 */

import scientificEvidenceSnapshot from '../data/scientificEvidenceSnapshot.json';

export const ATM_TO_PSI = 14.696;
export const ATM_TO_KPA = 101.325;
export const PSI_TO_KPA = ATM_TO_KPA / ATM_TO_PSI;

export type PressureUnit = 'atm' | 'kpa' | 'psi';

export function atmToPsi(atm: number): number {
  return atm * ATM_TO_PSI;
}

export function psiToAtm(psi: number): number {
  return psi / ATM_TO_PSI;
}

export function atmToKpa(atm: number): number {
  return atm * ATM_TO_KPA;
}

export function kpaToAtm(kpa: number): number {
  return kpa / ATM_TO_KPA;
}

export function psiToKpa(psi: number): number {
  return psi * PSI_TO_KPA;
}

export function kpaToPsi(kpa: number): number {
  return kpa / PSI_TO_KPA;
}

export function pressureFromAtm(atm: number, unit: PressureUnit): number {
  if (unit === 'psi') return atmToPsi(atm);
  if (unit === 'kpa') return atmToKpa(atm);
  return atm;
}

export function pressureToAtm(value: number, unit: PressureUnit): number {
  if (unit === 'psi') return psiToAtm(value);
  if (unit === 'kpa') return kpaToAtm(value);
  return value;
}

export function formatPressureValue(atm: number | null | undefined, unit: PressureUnit): string {
  if (atm === null || atm === undefined || Number.isNaN(atm)) return 'Not reported';
  if (unit === 'psi') return `${atmToPsi(atm).toFixed(1)} psi`;
  if (unit === 'kpa') return `${atmToKpa(atm).toFixed(1)} kPa`;
  return `${atm.toFixed(3)} atm`;
}

export type RecordKind =
  | 'investigation'
  | 'experimental_campaign'
  | 'test_matrix_condition'
  | 'experimental_run'
  | 'individual_measurement'
  | 'planned_investigation'
  | 'simulation_only_condition'
  | 'historical_incident';

export type MatchTier = 'exact' | 'close' | 'o2_only' | 'pressure_only' | 'outside';

export type VerdictClassification =
  | 'Direct match (multi-parameter)'
  | 'Oxygen-pressure match only'
  | 'Indirect proxy only'
  | 'Planned investigation only'
  | 'No direct evidence';

export interface HabitatPreset {
  id: string;
  label: string;
  short_label: string;
  o2_pct: number;
  pressure_psi: number;
  pressure_atm: number;
  pressure_kpa: number;
  gravity_g: number;
  default_material: string;
  default_airflow_cm_s: number;
  is_reference_configuration: boolean;
  description: string;
}

export interface HistoricalIncidentPoint {
  id: string;
  name: string;
  date: string;
  oxygen_pct: number;
  pressure_psi: number;
  pressure_atm: number;
  pressure_kpa?: number;
  gravity_g: number;
  hazard_rating: string;
  official_url: string;
  record_kind?: string;
}

export interface EvidenceRecord {
  point_id: string;
  record_id: string;
  record_kind: RecordKind;
  investigation_id: string;
  related_investigation_ids: string[];
  psi_id: string | null;
  acronym: string;
  name: string;
  project: string;
  campaign: string;
  category: string;
  gravity: string;
  gravity_g: number | null;
  hardware_facility: string;
  source: string;
  dataset_source: string;
  validation_status: string;
  evidence_status: string;
  data_quality_status: string;
  is_planned_no_data: boolean;
  is_replicate_run: boolean;
  replicate_group_size: number;
  is_derived_estimate: boolean;
  oxygen_pct: number | null;
  o2_mole_fraction: number | null;
  pressure_atm: number | null;
  pressure_psi: number | null;
  pressure_kpa: number | null;
  po2_psi: number | null;
  po2_kpa: number | null;
  fuel: string;
  fuel_state: string;
  fuel_materials: string[];
  fuel_phases: string[];
  has_solid_material: boolean;
  diluent: string | null;
  diluent_raw: string | null;
  airflow_cm_s: number | null;
  flow_velocity_cm_s: number | null;
  sample_geometry: string | null;
  temperature_k: number | null;
  ignition_condition: string | null;
  outcome: string | null;
  outcome_note: string | null;
  per_run_outcome: string | null;
  has_usable_outcome: boolean;
  burn_time_s: number | null;
  heat_release_w: number | null;
  flame_measurements: Record<string, any> | null;
  gas_measurements: Record<string, any> | null;
  sensors: string[];
  individual_measurements: Record<string, any>;
  field_provenance: Record<string, string>;
  missing_fields: string[];
  data_completeness: number;
  overlap_note: string | null;
  combustion_mechanism: string;
  key_findings: string[];
  relevance_to_crew_habitat: string | null;
  source_organization: string;
  extraction_method: string;
  source_reference: string;
  doi_or_report_id: string;
  source_url: string;
  psi_url: string;
  note: string | null;
  csv_row_number: number | null;
  // Enriched match fields
  delta_o2_pct?: number | null;
  delta_atm?: number | null;
  abs_delta_o2?: number | null;
  abs_delta_atm?: number | null;
  normalized_distance?: number;
  match_tier?: MatchTier;
}

export interface InvestigationSummary {
  id: string;
  psi_id: string | null;
  acronym: string;
  name: string;
  campaign: string;
  pillar: string;
  gravity: string;
  hardware_facility: string;
  is_planned: boolean;
  experimental_runs_count: number;
  matrix_conditions_count: number;
  source_scope: string;
  source_url: string;
}

export interface CampaignSummary {
  campaign: string;
  investigations_count: number;
  experimental_runs_count: number;
  matrix_conditions_count: number;
  planned_conditions_count: number;
}

export interface CoverageAnalytics {
  total_investigations_indexed: number;
  kb_investigations_count: number;
  kb_executed_investigations_count: number;
  planned_investigations_count: number;
  ntrs_series_count: number;
  csv_investigation_keys_count: number;
  total_campaigns_indexed: number;
  total_test_matrix_conditions: number;
  executed_test_matrix_conditions: number;
  planned_test_matrix_conditions: number;
  total_individual_runs: number;
  psi_csv_runs_count: number;
  ntrs_report_runs_count: number;
  replicate_runs_count: number;
  unique_run_signatures_count: number;
  runs_with_oxygen: number;
  runs_with_pressure: number;
  runs_with_both_o2_and_pressure: number;
  runs_missing_pressure: number;
  runs_missing_oxygen: number;
  runs_missing_both_axes: number;
  runs_with_gravity: number;
  runs_with_material: number;
  runs_with_measurable_outcomes: number;
  runs_with_burn_time: number;
  runs_with_heat_release: number;
  runs_with_airflow: number;
  records_with_incomplete_provenance: number;
  pressure_min_atm: number | null;
  pressure_max_atm: number | null;
  oxygen_min_pct: number | null;
  oxygen_max_pct: number | null;
  csv_sha256: string;
  counting_rules: string[];
}

export interface EvidenceMapPointsPayload {
  total_points: number;
  experimental_runs_count: number;
  executed_points_count: number;
  test_matrix_conditions_count: number;
  planned_points_count: number;
  investigations_count: number;
  kb_investigations_count: number;
  campaigns_count: number;
  atm_to_psi: number;
  atm_to_kpa: number;
  available_categories: string[];
  available_sources: string[];
  available_raw_sources: string[];
  available_campaigns: string[];
  available_gravities: string[];
  available_fuel_states: string[];
  investigations: InvestigationSummary[];
  campaigns: CampaignSummary[];
  coverage_analytics: CoverageAnalytics;
  presets: HabitatPreset[];
  points: EvidenceRecord[];
  historical_incidents: HistoricalIncidentPoint[];
  schema_limitations: string[];
  data_source_status: string;
  isOnline?: boolean;
}

export interface GapDimension {
  parameter: string;
  target: string;
  status: 'supported' | 'partial' | 'unsupported' | 'not_specified';
  count: number;
  detail: string;
}

export interface GapAnalysis {
  target_summary: {
    o2_pct: number;
    pressure_atm: number;
    pressure_psi: number;
    gravity_g: number;
    material: string | null;
    geometry: string | null;
    airflow_cm_s: number | null;
  };
  dimensions: GapDimension[];
  supported_parameters: string[];
  indirect_parameters: string[];
  unsupported_parameters: string[];
  partial_gravity_gap_statement: string;
  is_partial_gravity_unsupported: boolean;
  recommended_experiments: string[];
}

export interface ScenarioComparisonRow {
  dimension: string;
  experiment: string;
  target: string;
  status: 'match' | 'close' | 'mismatch' | 'proxy' | 'context' | 'unknown';
}

export interface EvidenceAnalyzeOptions {
  tolerance_o2?: number;
  tolerance_atm?: number;
  exact_o2?: number;
  exact_atm?: number;
  category_filter?: string | null;
  solid_only?: boolean;
  investigation_filter?: string | null;
  campaign_filter?: string | null;
  material_query?: string | null;
  fuel_state_filter?: string | null;
  gravity_filter?: string | null;
  record_kind_filter?: string | null;
  source_filter?: string | null;
  outcome_filter?: string | null;
  geometry_query?: string | null;
  airflow_min?: number | null;
  airflow_max?: number | null;
  ignition_query?: string | null;
  temperature_query?: string | null;
  preset_id?: string | null;
  target_gravity_g?: number | null;
  target_material?: string | null;
  target_geometry?: string | null;
  target_airflow_cm_s?: number | null;
}

export interface EvidenceAnalysisResult {
  target: {
    o2_pct: number;
    pressure_atm: number;
    pressure_psi: number;
    pressure_kpa: number;
    po2_psi: number;
    po2_kpa: number;
    tolerance_o2: number;
    tolerance_atm: number;
    exact_o2: number;
    exact_atm: number;
    gravity_g: number;
    material: string | null;
    geometry: string | null;
    airflow_cm_s: number | null;
    preset_id: string | null;
    preset_label: string | null;
  };
  derived_physics_estimate: {
    is_derived_estimate: boolean;
    gravity_g: number;
    po2_psi: number;
    po2_kpa: number;
    earth_baseline_po2_psi: number;
    oxygen_enhancement_factor: number;
    estimated_flame_height_mm: number;
    roper_confidence: string;
    note: string;
  };
  verdict: {
    level: string;
    classification: VerdictClassification | string;
    tone: 'strong' | 'moderate' | 'thin' | 'none';
    summary: string;
    exact_matches_count: number;
    close_matches_count: number;
    executed_in_box_count: number;
    o2_only_matches_count: number;
    pressure_only_matches_count: number;
    outside_range_count: number;
    missing_axis_runs_count: number;
    test_conditions_in_box_count: number;
    planned_in_box_count: number;
    solid_executed_in_box_count: number;
    usable_outcome_runs_count: number;
    distinct_investigations_count: number;
    has_nearby_proxy: boolean;
    limitations: string[];
  };
  matching_exact: EvidenceRecord[];
  matching_close: EvidenceRecord[];
  matching_executed: EvidenceRecord[];
  matching_o2_only: EvidenceRecord[];
  matching_pressure_only: EvidenceRecord[];
  matching_matrix_conditions: EvidenceRecord[];
  matching_planned: EvidenceRecord[];
  nearest_executed: EvidenceRecord[];
  source_breakdown: Array<{ source: string; count: number }>;
  category_breakdown: Array<{ category: string; count: number }>;
  gap_analysis: GapAnalysis;
  filtered_pool_counts: {
    total_filtered_records: number;
    experimental_runs: number;
    test_matrix_conditions: number;
    planned_investigations: number;
  };
  isOnline?: boolean;
}

const SNAPSHOT = scientificEvidenceSnapshot as unknown as EvidenceMapPointsPayload;

export const HABITAT_PRESETS: HabitatPreset[] = SNAPSHOT.presets;
export const EMBEDDED_HISTORICAL_INCIDENTS: HistoricalIncidentPoint[] = SNAPSHOT.historical_incidents;
export const DATASET_SCHEMA_LIMITATIONS: string[] = SNAPSHOT.schema_limitations;

export function getSnapshotEvidencePayload(): EvidenceMapPointsPayload {
  return {
    ...SNAPSHOT,
    data_source_status: 'offline_snapshot',
    isOnline: false,
  };
}

export function buildEvidencePointsFromInvestigations(investigations?: Array<{ id?: string }>): EvidenceRecord[] {
  if (!Array.isArray(investigations) || investigations.length === 0 || investigations.length >= 22) {
    return SNAPSHOT.points;
  }
  const idSet = new Set(investigations.map((i) => String(i?.id || '').toLowerCase()).filter(Boolean));
  return SNAPSHOT.points.filter(
    (pt) =>
      idSet.has(pt.investigation_id.toLowerCase()) ||
      pt.related_investigation_ids.some((rid) => idSet.has(rid.toLowerCase())),
  );
}

function normalizedDistance(o2A: number, atmA: number, o2B: number, atmB: number): number {
  const do2 = (o2A - o2B) / 90.0;
  const datm = (atmA - atmB) / 5.0;
  return Number(Math.sqrt(do2 * do2 + datm * datm).toFixed(4));
}

export function matchesEvidenceFilters(pt: EvidenceRecord, opts: EvidenceAnalyzeOptions): boolean {
  if (opts.category_filter && opts.category_filter.toUpperCase() !== 'ALL') {
    if (pt.category !== opts.category_filter.toUpperCase()) return false;
  }
  if (opts.solid_only && !pt.has_solid_material) return false;

  if (opts.investigation_filter && opts.investigation_filter.toUpperCase() !== 'ALL') {
    const qInv = opts.investigation_filter.trim().toLowerCase();
    const candidates = [
      pt.investigation_id,
      pt.psi_id || '',
      pt.acronym,
      ...(pt.related_investigation_ids || []),
    ].map((x) => x.toLowerCase());
    if (!candidates.includes(qInv)) return false;
  }

  if (opts.campaign_filter && opts.campaign_filter.toUpperCase() !== 'ALL') {
    if ((pt.campaign || '').toLowerCase() !== opts.campaign_filter.trim().toLowerCase()) return false;
  }

  if (opts.fuel_state_filter && opts.fuel_state_filter.toLowerCase() !== 'all') {
    const targetPhase = opts.fuel_state_filter.toLowerCase();
    const phases = (pt.fuel_phases || []).map((p) => p.toLowerCase());
    if (!phases.includes(targetPhase)) return false;
  }

  if (opts.gravity_filter && opts.gravity_filter.toUpperCase() !== 'ALL') {
    if ((pt.gravity || '').toUpperCase() !== opts.gravity_filter.toUpperCase()) return false;
  }

  if (opts.record_kind_filter && opts.record_kind_filter.toUpperCase() !== 'ALL') {
    if ((pt.record_kind || '').toLowerCase() !== opts.record_kind_filter.toLowerCase()) return false;
  }

  if (opts.source_filter && opts.source_filter.toUpperCase() !== 'ALL') {
    const qSrc = opts.source_filter.trim().toLowerCase();
    const fields = [pt.source, pt.dataset_source, pt.validation_status].map((s) => (s || '').toLowerCase());
    if (!fields.includes(qSrc)) return false;
  }

  if (opts.material_query && opts.material_query.trim()) {
    const qMat = opts.material_query.trim().toLowerCase();
    const hay = [
      pt.fuel,
      ...(pt.fuel_materials || []),
      pt.sample_geometry || '',
      pt.note || '',
    ]
      .join(' ')
      .toLowerCase();
    if (!hay.includes(qMat)) return false;
  }

  if (opts.geometry_query && opts.geometry_query.trim()) {
    if (!(pt.sample_geometry || '').toLowerCase().includes(opts.geometry_query.trim().toLowerCase())) {
      return false;
    }
  }

  if (opts.outcome_filter && opts.outcome_filter.toUpperCase() !== 'ALL') {
    const qOut = opts.outcome_filter.trim().toLowerCase();
    const out = (pt.outcome || '').trim().toLowerCase();
    if (qOut === 'unknown' || qOut === 'not_reported') {
      if (pt.has_usable_outcome) return false;
    } else if (!out || !out.includes(qOut)) {
      return false;
    }
  }

  if (opts.airflow_min !== undefined && opts.airflow_min !== null) {
    if (pt.airflow_cm_s === null || pt.airflow_cm_s === undefined || pt.airflow_cm_s < opts.airflow_min) {
      return false;
    }
  }
  if (opts.airflow_max !== undefined && opts.airflow_max !== null) {
    if (pt.airflow_cm_s === null || pt.airflow_cm_s === undefined || pt.airflow_cm_s > opts.airflow_max) {
      return false;
    }
  }

  if (opts.ignition_query && opts.ignition_query.trim()) {
    if (!(pt.ignition_condition || '').toLowerCase().includes(opts.ignition_query.trim().toLowerCase())) {
      return false;
    }
  }

  if (opts.temperature_query && opts.temperature_query.trim()) {
    const tStr = pt.temperature_k !== null && pt.temperature_k !== undefined ? String(pt.temperature_k) : '';
    if (!tStr.toLowerCase().includes(opts.temperature_query.trim().toLowerCase())) {
      return false;
    }
  }

  return true;
}

export function compareRecordToScenarioLocal(
  record: EvidenceRecord,
  params: {
    target_o2: number;
    target_atm: number;
    target_gravity_g?: number;
    target_material?: string | null;
    target_geometry?: string | null;
    target_airflow_cm_s?: number | null;
    tolerance_o2?: number;
    tolerance_atm?: number;
  },
): ScenarioComparisonRow[] {
  const {
    target_o2,
    target_atm,
    target_gravity_g = 0.0,
    target_material = null,
    target_geometry = null,
    target_airflow_cm_s = null,
    tolerance_o2 = 5.0,
    tolerance_atm = 0.15,
  } = params;
  const rows: ScenarioComparisonRow[] = [];

  if (record.oxygen_pct === null || record.oxygen_pct === undefined) {
    rows.push({
      dimension: 'Oxygen (% O₂)',
      experiment: 'Not reported',
      target: `${target_o2.toFixed(1)}%`,
      status: 'unknown',
    });
  } else {
    const dO2 = Math.abs(record.oxygen_pct - target_o2);
    rows.push({
      dimension: 'Oxygen (% O₂)',
      experiment: `${record.oxygen_pct.toFixed(2)}%`,
      target: `${target_o2.toFixed(1)}%`,
      status: dO2 <= 0.5 ? 'match' : dO2 <= tolerance_o2 ? 'close' : 'mismatch',
    });
  }

  if (record.pressure_atm === null || record.pressure_atm === undefined) {
    rows.push({
      dimension: 'Total Pressure',
      experiment: 'Not reported',
      target: `${target_atm.toFixed(3)} atm`,
      status: 'unknown',
    });
  } else {
    const dP = Math.abs(record.pressure_atm - target_atm);
    rows.push({
      dimension: 'Total Pressure',
      experiment: `${record.pressure_atm.toFixed(3)} atm (${(record.pressure_psi ?? atmToPsi(record.pressure_atm)).toFixed(1)} psi)`,
      target: `${target_atm.toFixed(3)} atm (${atmToPsi(target_atm).toFixed(1)} psi)`,
      status: dP <= 0.02 ? 'match' : dP <= tolerance_atm ? 'close' : 'mismatch',
    });
  }

  let gStatus: ScenarioComparisonRow['status'] = 'unknown';
  let gExp = '';
  if (record.gravity_g === null || record.gravity_g === undefined) {
    gStatus = record.gravity === 'SIMULATED_PARTIAL' ? 'proxy' : 'unknown';
    gExp = `${record.gravity} (E-field simulated in 0g)`;
  } else {
    gStatus = Math.abs(record.gravity_g - target_gravity_g) <= 0.03 ? 'match' : 'mismatch';
    gExp = `${record.gravity_g.toFixed(3)}g (${record.gravity})`;
  }
  rows.push({
    dimension: 'Gravity',
    experiment: gExp,
    target: `${target_gravity_g.toFixed(3)}g`,
    status: gStatus,
  });

  const recFuel = record.fuel || 'Not reported';
  let matStatus: ScenarioComparisonRow['status'] = 'context';
  if (target_material && target_material.trim()) {
    const tokens = target_material
      .replace(/\//g, ',')
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);
    matStatus = tokens.some((tok) => recFuel.toLowerCase().includes(tok)) ? 'match' : 'mismatch';
  }
  rows.push({
    dimension: 'Fuel / Material',
    experiment: recFuel,
    target: target_material || 'Any spacecraft fuel',
    status: matStatus,
  });

  const recGeo = record.sample_geometry || 'Not reported';
  const geoStatus: ScenarioComparisonRow['status'] =
    recGeo === 'Not reported'
      ? 'unknown'
      : target_geometry && target_geometry.trim()
        ? recGeo.toLowerCase().includes(target_geometry.trim().toLowerCase())
          ? 'match'
          : 'mismatch'
        : 'context';
  rows.push({
    dimension: 'Sample Geometry',
    experiment: recGeo,
    target: target_geometry || 'Not constrained',
    status: geoStatus,
  });

  let afStatus: ScenarioComparisonRow['status'] = 'unknown';
  let afExp = 'Not reported';
  if (record.airflow_cm_s !== null && record.airflow_cm_s !== undefined) {
    afExp = `${record.airflow_cm_s.toFixed(2)} cm/s`;
    if (target_airflow_cm_s === null || target_airflow_cm_s === undefined) {
      afStatus = 'context';
    } else {
      const afDiff = Math.abs(record.airflow_cm_s - target_airflow_cm_s);
      afStatus = afDiff <= 2.0 ? 'match' : afDiff <= 10.0 ? 'close' : 'mismatch';
    }
  }
  rows.push({
    dimension: 'Airflow',
    experiment: afExp,
    target: target_airflow_cm_s !== null && target_airflow_cm_s !== undefined ? `${target_airflow_cm_s.toFixed(1)} cm/s` : 'Not constrained',
    status: afStatus,
  });

  rows.push({
    dimension: 'Temperature',
    experiment: record.temperature_k !== null && record.temperature_k !== undefined ? `${record.temperature_k} K` : 'Not reported',
    target: 'Ambient cabin (~295 K)',
    status: record.temperature_k === null || record.temperature_k === undefined ? 'unknown' : 'context',
  });

  rows.push({
    dimension: 'Ignition Conditions',
    experiment: record.ignition_condition || 'Not reported',
    target: 'Scenario ignition source',
    status: record.ignition_condition ? 'context' : 'unknown',
  });

  rows.push({
    dimension: 'Combustion Mechanism',
    experiment: record.combustion_mechanism || 'Reported at investigation level',
    target: 'Fire-safety boundary behavior',
    status: 'context',
  });

  rows.push({
    dimension: 'Record Verification',
    experiment: `${record.evidence_status} (${record.record_kind})`,
    target: 'Verified NASA experimental record',
    status:
      record.validation_status === 'nasa_report_derived' || record.validation_status === 'curated_kb'
        ? 'match'
        : record.is_planned_no_data
          ? 'mismatch'
          : 'proxy',
  });

  return rows;
}

export function analyzeEvidenceConditionsLocal(
  points: EvidenceRecord[],
  o2Pct: number,
  pressureAtm: number,
  options: EvidenceAnalyzeOptions = {},
): EvidenceAnalysisResult {
  const targetO2 = Math.max(0.0, Math.min(100.0, Number(o2Pct)));
  const targetAtm = Math.max(0.05, Math.min(5.5, Number(pressureAtm)));
  const targetPsi = Number(atmToPsi(targetAtm).toFixed(2));
  const targetKpa = Number(atmToKpa(targetAtm).toFixed(2));
  const tolO2 = Math.max(0.25, Number(options.tolerance_o2 ?? 5.0));
  const tolAtm = Math.max(0.01, Number(options.tolerance_atm ?? 0.15));
  const exO2 = Math.max(0.05, Math.min(tolO2, Number(options.exact_o2 ?? 0.5)));
  const exAtm = Math.max(0.002, Math.min(tolAtm, Number(options.exact_atm ?? 0.02)));

  const presetInfo = options.preset_id ? HABITAT_PRESETS.find((p) => p.id === options.preset_id) || null : null;
  const gForPhysics =
    options.target_gravity_g !== undefined && options.target_gravity_g !== null
      ? Number(options.target_gravity_g)
      : presetInfo
        ? presetInfo.gravity_g
        : 0.0;
  const effMaterial = options.target_material !== undefined ? options.target_material : presetInfo?.default_material ?? null;
  const effAirflow = options.target_airflow_cm_s !== undefined ? options.target_airflow_cm_s : presetInfo?.default_airflow_cm_s ?? null;
  const effGeometry = options.target_geometry ?? null;

  const filteredPool = points.filter((pt) => matchesEvidenceFilters(pt, options));
  const allFilteredRuns = filteredPool.filter((pt) => pt.record_kind === 'experimental_run');
  const allFilteredMatrix = filteredPool.filter((pt) => pt.record_kind === 'test_matrix_condition');
  const allFilteredPlanned = filteredPool.filter((pt) => pt.is_planned_no_data);

  const exactMatches: EvidenceRecord[] = [];
  const closeMatches: EvidenceRecord[] = [];
  const o2OnlyMatches: EvidenceRecord[] = [];
  const pressureOnlyMatches: EvidenceRecord[] = [];
  const outsideRange: EvidenceRecord[] = [];
  const missingAxisRuns: EvidenceRecord[] = [];
  const executedWithCoords: EvidenceRecord[] = [];
  const matchingMatrixInBox: EvidenceRecord[] = [];
  const plannedInBox: EvidenceRecord[] = [];

  const enrich = (pt: EvidenceRecord): EvidenceRecord => {
    const o2Val = pt.oxygen_pct;
    const pVal = pt.pressure_atm;
    const hasO2 = o2Val !== null && o2Val !== undefined;
    const hasP = pVal !== null && pVal !== undefined;
    const dO2 = hasO2 ? Math.abs(o2Val - targetO2) : null;
    const dAtm = hasP ? Math.abs(pVal - targetAtm) : null;
    const normDist = hasO2 && hasP ? normalizedDistance(o2Val, pVal, targetO2, targetAtm) : 999.0;
    return {
      ...pt,
      delta_o2_pct: hasO2 ? Number((o2Val - targetO2).toFixed(2)) : null,
      delta_atm: hasP ? Number((pVal - targetAtm).toFixed(4)) : null,
      abs_delta_o2: dO2 !== null ? Number(dO2.toFixed(2)) : null,
      abs_delta_atm: dAtm !== null ? Number(dAtm.toFixed(4)) : null,
      normalized_distance: normDist,
    };
  };

  for (const pt of allFilteredRuns) {
    const enriched = enrich(pt);
    const dO2 = enriched.abs_delta_o2 ?? null;
    const dAtm = enriched.abs_delta_atm ?? null;
    const o2Match = dO2 !== null && dO2 <= tolO2 + 1e-9;
    const pMatch = dAtm !== null && dAtm <= tolAtm + 1e-9;

    if (dO2 === null || dAtm === null) {
      missingAxisRuns.push(enriched);
    } else {
      executedWithCoords.push(enriched);
    }

    if (o2Match && pMatch) {
      if (dO2! <= exO2 + 1e-9 && dAtm! <= exAtm + 1e-9) {
        enriched.match_tier = 'exact';
        exactMatches.push(enriched);
      } else {
        enriched.match_tier = 'close';
        closeMatches.push(enriched);
      }
    } else if (o2Match && !pMatch) {
      enriched.match_tier = 'o2_only';
      o2OnlyMatches.push(enriched);
    } else if (pMatch && !o2Match) {
      enriched.match_tier = 'pressure_only';
      pressureOnlyMatches.push(enriched);
    } else {
      enriched.match_tier = 'outside';
      outsideRange.push(enriched);
    }
  }

  for (const pt of allFilteredMatrix) {
    const enriched = enrich(pt);
    if (
      enriched.abs_delta_o2 !== null &&
      enriched.abs_delta_o2 !== undefined &&
      enriched.abs_delta_atm !== null &&
      enriched.abs_delta_atm !== undefined &&
      enriched.abs_delta_o2 <= tolO2 + 1e-9 &&
      enriched.abs_delta_atm <= tolAtm + 1e-9
    ) {
      matchingMatrixInBox.push(enriched);
    }
  }

  for (const pt of allFilteredPlanned) {
    const enriched = enrich(pt);
    if (
      enriched.abs_delta_o2 !== null &&
      enriched.abs_delta_o2 !== undefined &&
      enriched.abs_delta_atm !== null &&
      enriched.abs_delta_atm !== undefined &&
      enriched.abs_delta_o2 <= tolO2 + 1e-9 &&
      enriched.abs_delta_atm <= tolAtm + 1e-9
    ) {
      plannedInBox.push(enriched);
    }
  }

  const byDist = (a: EvidenceRecord, b: EvidenceRecord) =>
    (a.normalized_distance ?? 999) - (b.normalized_distance ?? 999) ||
    a.dataset_source.localeCompare(b.dataset_source) ||
    a.point_id.localeCompare(b.point_id);

  exactMatches.sort(byDist);
  closeMatches.sort(byDist);
  o2OnlyMatches.sort((a, b) => (a.abs_delta_o2 ?? 999) - (b.abs_delta_o2 ?? 999) || byDist(a, b));
  pressureOnlyMatches.sort((a, b) => (a.abs_delta_atm ?? 999) - (b.abs_delta_atm ?? 999) || byDist(a, b));
  executedWithCoords.sort(byDist);
  matchingMatrixInBox.sort(byDist);
  plannedInBox.sort(byDist);

  const matchingExecuted = [...exactMatches, ...closeMatches].sort(byDist);
  const nearestExecuted = executedWithCoords.slice(0, 12);

  const sourceCounts = new Map<string, number>();
  const catCounts = new Map<string, number>();
  const distinctInvs = new Set<string>();
  let solidExecCount = 0;
  let usableOutcomesCount = 0;

  for (const pt of matchingExecuted) {
    sourceCounts.set(pt.dataset_source, (sourceCounts.get(pt.dataset_source) || 0) + 1);
    catCounts.set(pt.category, (catCounts.get(pt.category) || 0) + 1);
    if (pt.has_solid_material) solidExecCount += 1;
    if (pt.has_usable_outcome) usableOutcomesCount += 1;
    distinctInvs.add(pt.investigation_id);
  }

  const sourceBreakdown = Array.from(sourceCounts.entries())
    .map(([source, count]) => ({ source, count }))
    .sort((a, b) => b.count - a.count || a.source.localeCompare(b.source));
  const categoryBreakdown = Array.from(catCounts.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count || a.category.localeCompare(b.category));

  const o2Pool = allFilteredRuns.map((r) => r.oxygen_pct).filter((v): v is number => v !== null && v !== undefined);
  const pPool = allFilteredRuns.map((r) => r.pressure_atm).filter((v): v is number => v !== null && v !== undefined);
  const minO2Obs = o2Pool.length ? Math.min(...o2Pool) : 0.0;
  const maxO2Obs = o2Pool.length ? Math.max(...o2Pool) : 0.0;
  const minPObs = pPool.length ? Math.min(...pPool) : 0.0;
  const maxPObs = pPool.length ? Math.max(...pPool) : 0.0;
  const o2OutsideHull = o2Pool.length > 0 && (targetO2 < minO2Obs - tolO2 || targetO2 > maxO2Obs + tolO2);

  const closestExec = nearestExecuted[0] || null;
  const hasNearbyProxy = Boolean(
    closestExec &&
      closestExec.abs_delta_o2 !== null &&
      closestExec.abs_delta_o2 !== undefined &&
      closestExec.abs_delta_atm !== null &&
      closestExec.abs_delta_atm !== undefined &&
      closestExec.abs_delta_o2 <= 15.0 &&
      closestExec.abs_delta_atm <= 0.4,
  );

  // Gap Analysis across multiple non-atmospheric parameters
  const matTokens = effMaterial
    ? effMaterial
        .replace(/\//g, ',')
        .split(',')
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean)
    : [];
  const matchesMat = (r: EvidenceRecord) => {
    if (matTokens.length === 0) return false;
    const hay = `${r.fuel} ${(r.fuel_materials || []).join(' ')} ${r.note || ''}`.toLowerCase();
    return matTokens.some((tok) => hay.includes(tok));
  };

  const o2SupportCount = matchingExecuted.length + o2OnlyMatches.length;
  const pSupportCount = matchingExecuted.length + pressureOnlyMatches.length;
  const matAll = matTokens.length ? allFilteredRuns.filter(matchesMat) : [];
  const matInBox = matTokens.length ? matchingExecuted.filter(matchesMat) : [];
  const geoInBox = matchingExecuted.filter(
    (r) =>
      r.sample_geometry &&
      (!effGeometry || r.sample_geometry.toLowerCase().includes(effGeometry.trim().toLowerCase())),
  );
  const airflowInBox = matchingExecuted.filter(
    (r) =>
      r.airflow_cm_s !== null &&
      r.airflow_cm_s !== undefined &&
      (effAirflow === null || Math.abs(r.airflow_cm_s - effAirflow) <= 10.0),
  );
  const directGravityRuns = allFilteredRuns.filter(
    (r) => r.gravity_g !== null && r.gravity_g !== undefined && Math.abs(r.gravity_g - gForPhysics) <= 0.03,
  );
  const directGravityInBox = matchingExecuted.filter(
    (r) => r.gravity_g !== null && r.gravity_g !== undefined && Math.abs(r.gravity_g - gForPhysics) <= 0.03,
  );
  const simPartialRuns = allFilteredRuns.filter((r) => r.gravity === 'SIMULATED_PARTIAL');
  const isPartialGTarget = gForPhysics > 0.03 && gForPhysics < 0.95;

  let gravityStatement = '';
  if (isPartialGTarget) {
    const gravRegime =
      gForPhysics < 0.25
        ? `Lunar partial gravity (${gForPhysics.toFixed(3)}g)`
        : `Martian/intermediate partial gravity (${gForPhysics.toFixed(3)}g)`;
    gravityStatement =
      `0 direct experimental runs exist at ${gravRegime}. All ${matchingExecuted.length} O2-P matching runs were performed in 0.00g microgravity ` +
      `(and ${simPartialRuns.length} ACME E-FIELD runs simulated partial-g with electric fields on gas jets at 1.00 atm). Microgravity measurements cannot validate partial-gravity flame spread or buoyant convection.`;
  } else if (gForPhysics <= 0.03) {
    gravityStatement =
      directGravityInBox.length > 0
        ? `${directGravityInBox.length} matching O2-P runs were conducted directly in 0.00g microgravity.`
        : `Target is 0.00g microgravity; ${directGravityRuns.length} microgravity runs exist outside the current O2-P window.`;
  } else {
    gravityStatement = `0 Earth-gravity (1.00g) baseline runs are indexed in this spaceflight database.`;
  }

  const dimensions: GapDimension[] = [
    {
      parameter: 'Oxygen Concentration',
      target: `${targetO2.toFixed(1)}% O₂`,
      status: o2SupportCount >= 5 ? 'supported' : o2SupportCount > 0 ? 'partial' : 'unsupported',
      count: o2SupportCount,
      detail:
        o2SupportCount > 0
          ? `${o2SupportCount} experimental runs fall within ±${tolO2.toFixed(1)}% of ${targetO2.toFixed(1)}% O₂ (${matchingExecuted.length} also match pressure).`
          : `0 experimental runs exist within ±${tolO2.toFixed(1)}% of ${targetO2.toFixed(1)}% O₂ (database span: 12.0%–85.0% O₂).`,
    },
    {
      parameter: 'Total Pressure',
      target: `${targetAtm.toFixed(3)} atm (${targetPsi.toFixed(1)} psi)`,
      status: pSupportCount >= 5 ? 'supported' : pSupportCount > 0 ? 'partial' : 'unsupported',
      count: pSupportCount,
      detail:
        pSupportCount > 0
          ? `${pSupportCount} experimental runs fall within ±${tolAtm.toFixed(2)} atm of ${targetAtm.toFixed(3)} atm.`
          : `0 experimental runs fall within ±${tolAtm.toFixed(2)} atm of ${targetAtm.toFixed(3)} atm (database span: 0.426–5.000 atm).`,
    },
    {
      parameter: 'Material / Fuel',
      target: effMaterial || 'Unspecified',
      status:
        matTokens.length === 0
          ? 'not_specified'
          : matInBox.length >= 2
            ? 'supported'
            : matAll.length > 0
              ? 'partial'
              : 'unsupported',
      count: matTokens.length ? matInBox.length : matchingExecuted.length,
      detail:
        matTokens.length === 0
          ? 'Specify a target material (e.g., PMMA, SIBAL, Nomex) to evaluate material-level support.'
          : `${matInBox.length} runs match '${effMaterial}' inside the O₂-P box (${matAll.length} total matching runs across other conditions).`,
    },
    {
      parameter: 'Sample Geometry',
      target: effGeometry || 'Compatible specimen geometry',
      status: geoInBox.length >= 2 ? 'supported' : geoInBox.length === 1 ? 'partial' : 'unsupported',
      count: geoInBox.length,
      detail: geoInBox.length
        ? `${geoInBox.length} matching O₂-P runs include explicit compatible sample geometry metadata.`
        : 'No matching O₂-P runs verify the requested sample thickness/geometry.',
    },
    {
      parameter: 'Airflow / Ventilation',
      target: effAirflow !== null ? `${effAirflow.toFixed(1)} cm/s` : 'Reported airflow',
      status: airflowInBox.length >= 2 ? 'supported' : airflowInBox.length === 1 ? 'partial' : 'unsupported',
      count: airflowInBox.length,
      detail: airflowInBox.length
        ? `${airflowInBox.length} matching O₂-P runs report compatible airflow velocities.`
        : 'Matching O₂-P runs either omit airflow telemetry or differ from target ventilation speed.',
    },
    {
      parameter: 'Gravity Regime',
      target: `${gForPhysics.toFixed(3)}g`,
      status: directGravityInBox.length >= 2 ? 'supported' : directGravityRuns.length > 0 ? 'partial' : 'unsupported',
      count: directGravityInBox.length,
      detail: gravityStatement,
    },
  ];

  const supported = dimensions.filter((d) => d.status === 'supported').map((d) => d.parameter);
  const indirect = dimensions.filter((d) => d.status === 'partial').map((d) => d.parameter);
  const unsupported = dimensions.filter((d) => d.status === 'unsupported').map((d) => d.parameter);

  const recommendations: string[] = [];
  if (isPartialGTarget) {
    const plannedNames = Array.from(new Set(allFilteredPlanned.map((p) => p.acronym))).sort().join(', ') || 'LUCI / FM2';
    recommendations.push(
      `Conduct partial-gravity (${gForPhysics.toFixed(3)}g) solid-fuel flammability tests (such as planned ${plannedNames}) at ${targetO2.toFixed(1)}% O₂ and ${targetPsi.toFixed(1)} psi to bridge the 0g→${gForPhysics.toFixed(3)}g buoyancy gap.`,
    );
  }
  if (matTokens.length > 0 && matInBox.length === 0) {
    recommendations.push(
      `Test ${effMaterial} specifically at ${targetO2.toFixed(1)}% O₂ / ${targetPsi.toFixed(1)} psi; existing ${matAll.length} '${effMaterial}' runs occurred at different conditions.`,
    );
  }
  if (airflowInBox.length === 0) {
    recommendations.push('Measure forced-convection flame spread across 0–30 cm/s ventilation velocities under target pressure.');
  }
  if (o2SupportCount === 0) {
    recommendations.push(`Acquire experimental combustion measurements near ${targetO2.toFixed(1)}% O₂ (outside current 12%–85% O₂ experimental coverage).`);
  }
  if (recommendations.length === 0) {
    recommendations.push('Verify ignition energy, specimen thickness, and gas-product (CO/CO₂) telemetry across replicate runs before generalizing.');
  }

  const isPartialGravityUnsupported = isPartialGTarget && directGravityRuns.length === 0;
  const hasMaterialGap = unsupported.some((d) => d.includes('Material') || d.includes('Geometry'));

  const nExact = exactMatches.length;
  const nClose = closeMatches.length;
  const nExec = matchingExecuted.length;
  const nMatrix = matchingMatrixInBox.length;
  const nPlanned = plannedInBox.length;
  const nDistinctInvs = distinctInvs.size;

  let classification: VerdictClassification = 'No direct evidence';
  let verdictTone: 'strong' | 'moderate' | 'thin' | 'none' = 'none';
  let verdictSummary = '';

  if (nExact >= 1 && usableOutcomesCount >= 1 && !isPartialGravityUnsupported && !hasMaterialGap) {
    classification = 'Direct match (multi-parameter)';
    verdictTone = 'strong';
    verdictSummary =
      `${nExact} exact-window runs (plus ${nClose} close runs; ${nExec} total across ${nDistinctInvs} investigations, ` +
      `${usableOutcomesCount} with usable outcomes) match ${targetO2.toFixed(1)}% O₂ and ${targetAtm.toFixed(3)} atm in compatible gravity (${gForPhysics.toFixed(3)}g).`;
  } else if (nExec >= 1) {
    classification = 'Oxygen-pressure match only';
    verdictTone = (nExact >= 1 || usableOutcomesCount >= 2) && !isPartialGravityUnsupported ? 'moderate' : 'thin';
    const gapNotes = unsupported.join(', ') || 'non-exact atmospheric tolerance';
    verdictSummary =
      `${nExec} executed runs (${nExact} exact, ${nClose} close) across ${nDistinctInvs} investigation(s) fall within ±${tolO2.toFixed(1)}% O₂ / ±${tolAtm.toFixed(2)} atm ` +
      `(${solidExecCount} solid-fuel, ${usableOutcomesCount} with outcomes), but O₂/pressure matching alone does NOT establish fire-safety equivalence (unvalidated: ${gapNotes}).`;
  } else if (nPlanned >= 1 && o2OutsideHull) {
    classification = 'Planned investigation only';
    verdictTone = 'thin';
    const names = Array.from(new Set(plannedInBox.map((p) => p.acronym))).sort().join(', ');
    verdictSummary = `0 executed flight runs match ${targetO2.toFixed(1)}% O₂ and ${targetAtm.toFixed(3)} atm; only planned investigation metadata (${names}) targets this regime with 0 flight data.`;
  } else if ((o2OnlyMatches.length > 0 || pressureOnlyMatches.length > 0 || hasNearbyProxy) && !o2OutsideHull) {
    classification = 'Indirect proxy only';
    verdictTone = 'thin';
    if (o2OnlyMatches.length > 0 || pressureOnlyMatches.length > 0) {
      verdictSummary = `0 runs match both O₂ and pressure simultaneously; ${o2OnlyMatches.length} runs match O₂ only and ${pressureOnlyMatches.length} runs match pressure only.`;
    } else {
      verdictSummary = `0 runs inside tolerance window. Nearest executed run is ${closestExec?.dataset_source} at ${closestExec?.oxygen_pct?.toFixed(1)}% O₂, ${closestExec?.pressure_atm?.toFixed(3)} atm.`;
    }
  } else if (nPlanned >= 1) {
    classification = 'Planned investigation only';
    verdictTone = 'thin';
    const names = Array.from(new Set(plannedInBox.map((p) => p.acronym))).sort().join(', ');
    verdictSummary = `0 executed runs match ${targetO2.toFixed(1)}% O₂ and ${targetAtm.toFixed(3)} atm; planned mission(s) (${names}) remain unexecuted.`;
  } else {
    classification = 'No direct evidence';
    verdictTone = 'none';
    verdictSummary = o2Pool.length
      ? `Target (${targetO2.toFixed(1)}% O₂, ${targetAtm.toFixed(3)} atm / ${targetPsi.toFixed(1)} psi) lies outside available experimental coverage (${minO2Obs.toFixed(1)}%–${maxO2Obs.toFixed(1)}% O₂, ${minPObs.toFixed(3)}–${maxPObs.toFixed(3)} atm).`
      : '0 experimental runs match the active filters.';
  }

  const limitations: string[] = [];
  if (nExact === 0 && nExec > 0) {
    limitations.push(
      `0 exact matches within ±${exO2.toFixed(1)}% O₂ / ±${exAtm.toFixed(3)} atm; all ${nExec} matches are close-window matches (±${tolO2.toFixed(1)}% O₂, ±${tolAtm.toFixed(2)} atm).`,
    );
  }
  if (nExec === 0) {
    limitations.push(`0 executed individual runs fall inside ±${tolO2.toFixed(1)}% O₂ / ±${tolAtm.toFixed(2)} atm.`);
  }
  if (solidExecCount === 0) {
    limitations.push('0 solid-material experimental runs fall within the selected tolerance box.');
  }
  if (isPartialGravityUnsupported) {
    limitations.push(
      `Target gravity (${gForPhysics.toFixed(3)}g) has 0 direct experimental runs; microgravity (0.00g) cannot directly validate partial-g fire behavior.`,
    );
  }
  if (nPlanned > 0) {
    const plannedNames = Array.from(new Set(plannedInBox.map((p) => p.acronym))).sort().join(', ');
    limitations.push(`Planned lunar missions inside box (${plannedNames}) have 0 executed flight measurements and are excluded from run counts.`);
  }
  limitations.push('Matching oxygen concentration and total pressure alone never establishes overall fire-safety equivalence across differing materials, geometries, airflow, or gravity.');

  const po2Psi = Number(((targetPsi * targetO2) / 100.0).toFixed(3));
  const po2Kpa = Number((po2Psi * PSI_TO_KPA).toFixed(2));
  const flamMult = Number(Math.pow(Math.max(0.05, po2Psi / 3.087), 1.4).toFixed(2));
  const flameHeightMm =
    gForPhysics <= 0.001 ? 75.0 : Number((30.0 * Math.pow(gForPhysics, -0.25)).toFixed(1));

  return {
    target: {
      o2_pct: targetO2,
      pressure_atm: Number(targetAtm.toFixed(4)),
      pressure_psi: targetPsi,
      pressure_kpa: targetKpa,
      po2_psi: po2Psi,
      po2_kpa: po2Kpa,
      tolerance_o2: tolO2,
      tolerance_atm: tolAtm,
      exact_o2: exO2,
      exact_atm: exAtm,
      gravity_g: gForPhysics,
      material: effMaterial,
      geometry: effGeometry,
      airflow_cm_s: effAirflow,
      preset_id: options.preset_id ?? null,
      preset_label: presetInfo?.label ?? null,
    },
    derived_physics_estimate: {
      is_derived_estimate: true,
      gravity_g: gForPhysics,
      po2_psi: po2Psi,
      po2_kpa: po2Kpa,
      earth_baseline_po2_psi: 3.09,
      oxygen_enhancement_factor: flamMult,
      estimated_flame_height_mm: flameHeightMm,
      roper_confidence: gForPhysics > 0.05 ? 'HIGH (buoyant Roper scaling)' : 'LOW (quiescent diffusion cap)',
      note: 'Derived from Dalton partial-pressure scaling (P_O2/3.087)^1.4 and Roper g^-0.25 bounds — simulation/theoretical estimate ONLY, not experimental data.',
    },
    verdict: {
      level: classification,
      classification,
      tone: verdictTone,
      summary: verdictSummary,
      exact_matches_count: nExact,
      close_matches_count: nClose,
      executed_in_box_count: nExec,
      o2_only_matches_count: o2OnlyMatches.length,
      pressure_only_matches_count: pressureOnlyMatches.length,
      outside_range_count: outsideRange.length,
      missing_axis_runs_count: missingAxisRuns.length,
      test_conditions_in_box_count: nMatrix,
      planned_in_box_count: nPlanned,
      solid_executed_in_box_count: solidExecCount,
      usable_outcome_runs_count: usableOutcomesCount,
      distinct_investigations_count: nDistinctInvs,
      has_nearby_proxy: hasNearbyProxy,
      limitations,
    },
    matching_exact: exactMatches,
    matching_close: closeMatches,
    matching_executed: matchingExecuted,
    matching_o2_only: o2OnlyMatches.slice(0, 100),
    matching_pressure_only: pressureOnlyMatches.slice(0, 100),
    matching_matrix_conditions: matchingMatrixInBox,
    matching_planned: plannedInBox,
    nearest_executed: nearestExecuted,
    source_breakdown: sourceBreakdown,
    category_breakdown: categoryBreakdown,
    gap_analysis: {
      target_summary: {
        o2_pct: targetO2,
        pressure_atm: Number(targetAtm.toFixed(4)),
        pressure_psi: targetPsi,
        gravity_g: gForPhysics,
        material: effMaterial,
        geometry: effGeometry,
        airflow_cm_s: effAirflow,
      },
      dimensions,
      supported_parameters: supported,
      indirect_parameters: indirect,
      unsupported_parameters: unsupported,
      partial_gravity_gap_statement: gravityStatement,
      is_partial_gravity_unsupported: isPartialGravityUnsupported,
      recommended_experiments: recommendations,
    },
    filtered_pool_counts: {
      total_filtered_records: filteredPool.length,
      experimental_runs: allFilteredRuns.length,
      test_matrix_conditions: allFilteredMatrix.length,
      planned_investigations: allFilteredPlanned.length,
    },
  };
}

export function computeFilteredCoverageAnalytics(points: EvidenceRecord[], baseCoverage: CoverageAnalytics): CoverageAnalytics {
  const runs = points.filter((p) => p.record_kind === 'experimental_run');
  const matrix = points.filter((p) => p.record_kind === 'test_matrix_condition');
  const planned = points.filter((p) => p.is_planned_no_data);

  const pVals = runs.map((r) => r.pressure_atm).filter((v): v is number => v !== null && v !== undefined);
  const o2Vals = runs.map((r) => r.oxygen_pct).filter((v): v is number => v !== null && v !== undefined);

  const invIds = new Set<string>();
  const campaigns = new Set<string>();
  for (const p of points) {
    invIds.add(p.investigation_id);
    if (p.campaign) campaigns.add(p.campaign);
  }

  return {
    ...baseCoverage,
    total_investigations_indexed: invIds.size,
    total_campaigns_indexed: campaigns.size,
    total_test_matrix_conditions: matrix.length + planned.length,
    executed_test_matrix_conditions: matrix.length,
    planned_test_matrix_conditions: planned.length,
    total_individual_runs: runs.length,
    psi_csv_runs_count: runs.filter((r) => r.source === 'psi').length,
    ntrs_report_runs_count: runs.filter((r) => r.source === 'ntrs').length,
    replicate_runs_count: runs.filter((r) => r.is_replicate_run).length,
    runs_with_oxygen: o2Vals.length,
    runs_with_pressure: pVals.length,
    runs_with_both_o2_and_pressure: runs.filter((r) => r.oxygen_pct !== null && r.pressure_atm !== null).length,
    runs_missing_pressure: runs.filter((r) => r.pressure_atm === null).length,
    runs_missing_oxygen: runs.filter((r) => r.oxygen_pct === null).length,
    runs_missing_both_axes: runs.filter((r) => r.oxygen_pct === null && r.pressure_atm === null).length,
    runs_with_gravity: runs.filter((r) => r.gravity_g !== null || r.gravity === 'SIMULATED_PARTIAL').length,
    runs_with_material: runs.filter((r) => Boolean(r.fuel && r.fuel.trim())).length,
    runs_with_measurable_outcomes: runs.filter((r) => r.has_usable_outcome).length,
    runs_with_burn_time: runs.filter((r) => r.burn_time_s !== null && r.burn_time_s !== undefined).length,
    runs_with_heat_release: runs.filter((r) => r.heat_release_w !== null && r.heat_release_w !== undefined).length,
    runs_with_airflow: runs.filter((r) => r.airflow_cm_s !== null && r.airflow_cm_s !== undefined).length,
    records_with_incomplete_provenance: runs.filter(
      (r) =>
        r.pressure_atm === null ||
        r.oxygen_pct === null ||
        !r.has_usable_outcome ||
        r.validation_status === 'uploaded_dataset_record',
    ).length,
    pressure_min_atm: pVals.length ? Number(Math.min(...pVals).toFixed(4)) : null,
    pressure_max_atm: pVals.length ? Number(Math.max(...pVals).toFixed(4)) : null,
    oxygen_min_pct: o2Vals.length ? Number(Math.min(...o2Vals).toFixed(2)) : null,
    oxygen_max_pct: o2Vals.length ? Number(Math.max(...o2Vals).toFixed(2)) : null,
  };
}

export function synthesizeGroundedEvidenceAnswerLocal(
  question: string,
  analysis: EvidenceAnalysisResult,
): {
  answer: string;
  sources: string[];
  mode: string;
  verdict: string;
  limitations: string[];
} {
  const { target, verdict, derived_physics_estimate: derived, matching_executed, matching_planned, nearest_executed, gap_analysis } = analysis;
  const presetText = target.preset_label ? ` (${target.preset_label} reference)` : '';

  const lines: string[] = [
    `### Evidence Map Assessment — ${target.o2_pct.toFixed(1)}% O₂ at ${target.pressure_atm.toFixed(3)} atm (${target.pressure_psi.toFixed(1)} psi / ${target.pressure_kpa.toFixed(1)} kPa)${presetText}`,
    '',
    `**Classification:** **${verdict.classification}** — ${verdict.summary}`,
    '',
    `- **Query:** ${question}`,
    `- **Exact Window (±${target.exact_o2.toFixed(1)}% O₂, ±${target.exact_atm.toFixed(3)} atm):** ${verdict.exact_matches_count} runs`,
    `- **Close Window (±${target.tolerance_o2.toFixed(1)}% O₂, ±${target.tolerance_atm.toFixed(2)} atm):** ${verdict.close_matches_count} runs (${verdict.executed_in_box_count} total matched across ${verdict.distinct_investigations_count} investigations; ${verdict.usable_outcome_runs_count} with usable outcomes)`,
    `- **Partial Axis Matches:** ${verdict.o2_only_matches_count} O₂-only · ${verdict.pressure_only_matches_count} pressure-only · ${verdict.outside_range_count} outside range`,
    `- **Test-Matrix Summary Conditions in Box:** ${verdict.test_conditions_in_box_count} (counted separately from individual runs)`,
  ];

  if (matching_planned.length > 0) {
    const desc = matching_planned
      .map((p) => `${p.acronym} (${p.oxygen_pct ?? 'N/A'}% O₂, ${p.pressure_psi ?? 'N/A'} psi, ${p.gravity})`)
      .join(', ');
    lines.push(`- **Planned Missions Inside Box (0 Flight Data):** ${desc}`);
  }

  lines.push('', '#### 1. Retrieved Experimental Runs (Measured / Report-Derived)');
  const cited = matching_executed.length > 0 ? matching_executed.slice(0, 10) : nearest_executed.slice(0, 6);
  const sources: string[] = [];

  if (cited.length > 0) {
    lines.push(
      matching_executed.length > 0
        ? 'Matching Executed Runs:'
        : 'No runs inside tolerance box. Nearest executed experimental runs:',
    );
    for (const rec of cited) {
      if (!sources.includes(rec.investigation_id)) sources.push(rec.investigation_id);
      const bt = rec.burn_time_s !== null && rec.burn_time_s !== undefined ? `, burn_time=${rec.burn_time_s}s` : '';
      const hrr = rec.heat_release_w !== null && rec.heat_release_w !== undefined ? `, heat_release=${rec.heat_release_w}W` : '';
      lines.push(
        `- **${rec.dataset_source}** (\`${rec.record_id}\`, \`${rec.validation_status}\`): ` +
          `${rec.oxygen_pct ?? 'Not reported'}% O₂, ${formatPressureValue(rec.pressure_atm, 'atm')} (${formatPressureValue(rec.pressure_atm, 'psi')}), ` +
          `fuel=${rec.fuel} (${rec.fuel_state}), outcome=\`${rec.outcome ?? 'Not reported'}\`${bt}${hrr}.`,
      );
    }
  } else {
    lines.push('- No experimental runs matched active filters.');
  }

  for (const p of matching_planned) {
    if (!sources.includes(p.investigation_id)) sources.push(p.investigation_id);
  }

  lines.push(
    '',
    '#### 2. Multi-Parameter Evidence Gap Analysis',
    `- **Gravity Gap (${target.gravity_g.toFixed(3)}g):** ${gap_analysis.partial_gravity_gap_statement}`,
    `- **Supported Dimensions:** ${gap_analysis.supported_parameters.join(', ') || 'None'}`,
    `- **Unsupported Dimensions:** ${gap_analysis.unsupported_parameters.join(', ') || 'None'}`,
    '',
    '#### 3. Derived Physics Context (Simulation Estimate — Not Experimental)',
    `- **Oxygen Partial Pressure (P_O2):** ${derived.po2_psi.toFixed(2)} psi (${derived.po2_kpa.toFixed(1)} kPa vs 3.09 psi Earth air).`,
    `- **Derived Flammability Multiplier:** ${derived.oxygen_enhancement_factor.toFixed(2)}x via (P_O2/3.087)^1.4.`,
    '',
    '#### 4. Documented Limitations',
    ...verdict.limitations.map((l) => `- ${l}`),
  );

  return {
    answer: lines.join('\n'),
    sources,
    mode: 'offline_snapshot_deterministic',
    verdict: verdict.classification,
    limitations: verdict.limitations,
  };
}

function csvEscape(val: unknown): string {
  if (val === null || val === undefined) return 'NOT_REPORTED';
  const s = String(val);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function generateEvidenceCsvReport(
  analysis: EvidenceAnalysisResult,
  exportMode: 'matched' | 'all_filtered' = 'matched',
  filteredRecords: EvidenceRecord[] = [],
): string {
  const rowsToExport: EvidenceRecord[] =
    exportMode === 'all_filtered' && filteredRecords.length > 0
      ? filteredRecords
      : [...analysis.matching_executed, ...analysis.matching_matrix_conditions, ...analysis.matching_planned];

  const header = [
    'record_id',
    'record_kind',
    'match_tier',
    'investigation_id',
    'psi_id',
    'acronym',
    'campaign',
    'validation_status',
    'evidence_status',
    'source',
    'oxygen_pct',
    'pressure_atm',
    'pressure_psi',
    'pressure_kpa',
    'gravity',
    'gravity_g',
    'fuel',
    'fuel_state',
    'diluent',
    'airflow_cm_s',
    'outcome',
    'burn_time_s',
    'heat_release_w',
    'sample_geometry',
    'temperature_k',
    'missing_fields',
    'source_reference',
    'source_url',
  ];

  const lines: string[] = [header.join(',')];
  for (const r of rowsToExport) {
    lines.push(
      [
        r.record_id,
        r.record_kind,
        r.match_tier || (r.is_planned_no_data ? 'planned' : 'pool'),
        r.investigation_id,
        r.psi_id || 'N/A',
        r.acronym,
        r.campaign,
        r.validation_status,
        r.evidence_status,
        r.source,
        r.oxygen_pct === null ? 'NOT_REPORTED' : r.oxygen_pct,
        r.pressure_atm === null ? 'NOT_REPORTED' : r.pressure_atm,
        r.pressure_psi === null ? 'NOT_REPORTED' : r.pressure_psi,
        r.pressure_kpa === null ? 'NOT_REPORTED' : r.pressure_kpa,
        r.gravity,
        r.gravity_g === null ? 'NOT_REPORTED' : r.gravity_g,
        r.fuel || 'NOT_REPORTED',
        r.fuel_state || 'NOT_REPORTED',
        r.diluent || 'NOT_REPORTED',
        r.airflow_cm_s === null ? 'NOT_REPORTED' : r.airflow_cm_s,
        r.outcome === null ? 'NOT_REPORTED' : r.outcome,
        r.burn_time_s === null ? 'NOT_REPORTED' : r.burn_time_s,
        r.heat_release_w === null ? 'NOT_REPORTED' : r.heat_release_w,
        r.sample_geometry || 'NOT_REPORTED',
        r.temperature_k === null ? 'NOT_REPORTED' : r.temperature_k,
        (r.missing_fields || []).join('; ') || 'NONE',
        r.source_reference,
        r.source_url,
      ]
        .map(csvEscape)
        .join(','),
    );
  }

  return lines.join('\r\n');
}
