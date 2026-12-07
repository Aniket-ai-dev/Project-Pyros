/**
 * oxygenEvidenceMap.ts
 * Central TypeScript mirror of the Pyros Scientific Data Engine and
 * Oxygen & Pressure Evidence Map analytics (backend/src/data/evidence_map.py).
 *
 * Hydrates synchronously from scientificEvidenceSnapshot.json (generated directly
 * from backend ScientificDataEngine) so SSR and first paint NEVER display 0 / 0 Runs.
 */

import scientificEvidenceSnapshot from '../data/scientificEvidenceSnapshot.json';
import {
  APPLICABILITY_LABELS,
  CURATED_FLIGHT_NTRS_CITATIONS,
  NASA_OFFICIAL_RESOURCES,
  NASA_STD_6001B_DIVERGENCE_MATRIX,
  OFFICIAL_CITATIONS_OVERRIDES,
  PHYSICS_ENGINE_VERSION,
  buildPhysicsModelsRegistrySpecLocal,
  classifyModelApplicabilityLocal,
  flameHeightScaling,
  getOfficialInvestigationDetailLink,
  naturalConvectionVelocity,
  buoyancyStrength,
  oxygenEnhancementFactor,
  oxygenPartialPressurePsi,
  quiescentExtinctionCheck,
  roperConfidenceLabelLocal,
  type ApplicabilityClassification,
  type CitationRegistryEntry,
  type CuratedNtrsCitationItem,
  type OfficialNasaResource,
  type PhysicsModelSpecItem,
  type PhysicsModelsSpec,
  type Std6001bDivergenceRow,
  type Std6001bFlightEvidence,
} from './physicsRegistry';

export {
  APPLICABILITY_LABELS,
  CURATED_FLIGHT_NTRS_CITATIONS,
  NASA_OFFICIAL_RESOURCES,
  NASA_STD_6001B_DIVERGENCE_MATRIX,
  OFFICIAL_CITATIONS_OVERRIDES,
  PHYSICS_ENGINE_VERSION,
  getOfficialInvestigationDetailLink,
  type ApplicabilityClassification,
  type CitationRegistryEntry,
  type CuratedNtrsCitationItem,
  type OfficialNasaResource,
  type PhysicsModelSpecItem,
  type PhysicsModelsSpec,
  type Std6001bDivergenceRow,
  type Std6001bFlightEvidence,
};

export function getMergedCitationsRegistry(
  base?: Record<string, CitationRegistryEntry>,
): Record<string, CitationRegistryEntry> {
  return {
    ...(base || {}),
    ...OFFICIAL_CITATIONS_OVERRIDES,
  };
}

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

export type MatchTier = 'exact' | 'close' | 'o2_only' | 'pressure_only' | 'outside' | 'missing_both';

export type PrimaryRecordCategory =
  | 'exact_match'
  | 'close_match'
  | 'o2_only_match'
  | 'pressure_only_match'
  | 'missing_both_axes'
  | 'outside_window';

export type AxisCompleteness =
  | 'both_axes'
  | 'missing_pressure'
  | 'missing_oxygen'
  | 'missing_both';

export interface ReconciliationCounts {
  total_pool_runs: number;
  exact_matches_count: number;
  close_matches_count: number;
  matched_total_count: number;
  o2_only_matches_count: number;
  pressure_only_matches_count: number;
  missing_both_axes_count: number;
  outside_window_count: number;
  primary_sum_check: number;
  both_axes_runs_count: number;
  plottable_missing_pressure_count: number;
  plottable_missing_oxygen_count: number;
  missing_pressure_runs_count: number;
  missing_oxygen_runs_count: number;
  total_missing_any_axis_count: number;
  o2_only_p_outside_count: number;
  o2_only_p_missing_count: number;
  p_only_o2_outside_count: number;
  p_only_o2_missing_count: number;
  outside_both_reported_count: number;
  outside_p_missing_count: number;
  outside_o2_missing_count: number;
}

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
  flame_measurements: string | Record<string, any> | null;
  gas_measurements: string | Record<string, any> | null;
  sensors: Array<string | { sensor_type?: string; measurement_type?: string; units?: string }>;
  individual_measurements: Array<{ name: string; value: string; status: string }> | Record<string, any>;
  field_provenance: Record<string, string>;
  missing_fields: string[];
  data_completeness: number;
  overlap_note: string | null;
  combustion_mechanism: string;
  key_findings: string[];
  relevance_to_crew_habitat: string | number | null;
  source_organization: string;
  extraction_method: string;
  source_reference: string;
  doi_or_report_id: string;
  source_url: string;
  psi_url: string;
  note: string | null;
  csv_row_number: number | null;
  parent_investigation_id?: string | null;
  citation_ids?: string[];
  psi47_shared_group?: boolean;
  raw_source_record?: Record<string, any> | null;
  value_representations?: Record<string, {
    raw_value: any;
    raw_unit: string | null;
    normalized_value: any;
    normalized_unit: string | null;
    calculated_value: any;
    calculated_unit: string | null;
    simulation_derived_value: any;
    predicted_value: any;
    availability_status: string;
  }>;
  transformation_history?: Array<{
    field: string;
    raw_input: any;
    operation: string;
    unit_conversion: string;
    output_value: any;
    rule_version: string;
    performed_by: string;
  }>;
  // Enriched match fields
  delta_o2_pct?: number | null;
  delta_atm?: number | null;
  abs_delta_o2?: number | null;
  abs_delta_atm?: number | null;
  normalized_distance?: number;
  primary_category?: PrimaryRecordCategory;
  axis_completeness?: AxisCompleteness;
  classification_reason?: string;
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

export interface DatasetIdentity {
  original_filename: string;
  sha256_full: string;
  csv_sha256_short: string;
  dataset_version: string;
  engine_schema_version: string;
  normalization_version: string;
  stable_identity_hash: string;
  import_timestamp_utc?: string;
  source_records_count?: Record<string, number>;
}

export interface CampaignSummary {
  record_id?: string;
  record_kind?: string;
  campaign: string;
  investigation_ids?: string[];
  investigations?: string[];
  investigations_count: number;
  experimental_runs_count: number;
  matrix_conditions_count: number;
  planned_conditions_count: number;
  is_planned_only?: boolean;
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
  individual_measurements_count?: number;
  simulation_only_conditions_count?: number;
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
  plottable_missing_pressure?: number;
  plottable_missing_oxygen?: number;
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
  csv_sha256_short?: string;
  dataset_version?: string;
  engine_schema_version?: string;
  normalization_version?: string;
  simulation_engine_version?: string;
  counting_rules: string[];
}

export interface EvidenceMapPointsPayload {
  total_points: number;
  experimental_runs_count: number;
  executed_points_count: number;
  test_matrix_conditions_count: number;
  planned_points_count: number;
  individual_measurements_count?: number;
  simulation_only_conditions_count?: number;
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
  dataset_identity?: DatasetIdentity;
  investigations: InvestigationSummary[];
  campaigns: CampaignSummary[];
  simulation_conditions?: Record<string, any>[];
  citations_registry?: Record<string, CitationRegistryEntry>;
  coverage_analytics: CoverageAnalytics;
  presets: HabitatPreset[];
  points: EvidenceRecord[];
  historical_incidents: HistoricalIncidentPoint[];
  schema_limitations: string[];
  data_source_status: string;
  isOnline?: boolean;
  apiError?: string | null;
}

export interface GapDimension {
  parameter: string;
  target: string;
  status: 'supported' | 'partial' | 'unsupported' | 'not_specified';
  count: number;
  detail: string;
}

export interface CoverageMatrixCell {
  regime_id: string;
  label: string;
  gravity_target: string;
  coverage_status:
    | 'direct_experimental_coverage'
    | 'partial_coverage'
    | 'proxy_evidence'
    | 'simulation_only_coverage'
    | 'no_evidence';
  executed_runs_count: number;
  matrix_conditions_count: number;
  proxy_o2p_runs_count: number;
  planned_conditions_count: number;
  simulation_conditions_count: number;
  note: string;
}

export interface CoverageMatrixResult {
  allowed_statuses: string[];
  cells: CoverageMatrixCell[];
  summary_counts: Record<string, number>;
}

export interface HypotheticalResearchProposal {
  proposal_id: string;
  is_hypothetical: true;
  is_approved_nasa_experiment?: false;
  proposal_badge: string;
  title?: string;
  research_gap: string;
  identified_gap?: string[];
  target_regime?: {
    o2_pct: number;
    pressure_atm: number;
    pressure_psi: number;
    gravity_g: number;
    material: string;
    geometry: string;
    airflow_cm_s: string | number;
  };
  proposed_parameters: {
    o2_pct: number;
    pressure_atm: number;
    pressure_psi: number;
    gravity_g: number;
    material: string;
    geometry: string;
    airflow_cm_s: string | number;
  };
  scientific_rationale?: string;
  scientific_justification: string;
  supporting_background_evidence?: string;
  existing_supporting_evidence: string;
  required_measurements?: string[];
  missing_measurements: string[];
  primary_independent_variables?: string[];
  validation_criteria?: string;
  expected_research_value: string;
  limitations: string;
  feasibility_note?: string;
}

export type PhysicsModelCard = PhysicsModelSpecItem;

export interface OatSweepRow {
  parameter: string;
  label: string;
  baseline_input: number | string | null;
  perturbed_input: number | string;
  baseline_output: number | null;
  perturbed_output: number | null;
  secondary_output_po2_psi?: number;
  secondary_output_v_conv_m_s?: number;
  output_metric: string;
  absolute_difference: number | null;
  relative_difference_pct: number | null;
  relative_difference_status: string;
  applicability_classification: ApplicabilityClassification | string;
  applicability_transition: string;
  experimental_run_count: number;
  evidence_support_status: 'experimentally_supported' | 'partial_proxy' | 'extrapolated_untried';
  is_baseline?: boolean;
}

export interface OatSensitivityResult {
  is_non_causal_sensitivity_only: true;
  causality_note: string;
  baseline_state: Record<string, any>;
  parameters_count: number;
  parameters: Array<{ id: string; label: string; kind: 'quantitative' | 'categorical'; rows: OatSweepRow[] }>;
}

export interface ParameterSensitivitySpec {
  is_non_causal_sensitivity_only?: boolean;
  causality_note?: string;
  oxygen_bins: Array<{ label: string; min: number; max: number; all_runs_count: number; at_target_pressure_count: number; status: string }>;
  pressure_bins: Array<{ label: string; min: number; max: number; all_runs_count: number; at_target_o2_count: number; status: string }>;
  gravity_bins: Array<{ label: string; gravity_g: number | null; count: number; status: string }>;
  airflow_bins: Array<{ label: string; min: number; max: number; count: number; status: string }>;
  oat_sensitivity?: OatSensitivityResult;
  empirical_bounds: {
    o2_min: number | null;
    o2_max: number | null;
    pressure_min_atm: number | null;
    pressure_max_atm: number | null;
    airflow_min_cm_s: number | null;
    airflow_max_cm_s: number | null;
  };
  excursion_alerts: string[];
}

export interface ExperimentSimComparisonRow {
  parameter: string;
  row_kind?: string;
  unit: string;
  experimental_value: string;
  experimental_status: string;
  simulation_value: string;
  simulation_status: string;
  residual: string;
  residual_numeric: number | null;
  comparable: boolean;
  checks?: Record<string, boolean>;
  failed_checks?: string[];
  uncertainty_note: string;
}

export interface ExperimentSimComparisonResult {
  record_id: string;
  investigation_acronym: string;
  simulation_label: string;
  strict_residual_policy: string;
  experimental_evidence?: Record<string, any>;
  pyros_simulation?: Record<string, any>;
  residual_gate?: {
    overall_response_comparable: boolean;
    status_banner: string;
    checks: Record<string, boolean>;
    checks_passed: string[];
    checks_failed: string[];
  };
  explanation?: {
    what_matches: string[];
    what_differs: string[];
    comparable_quantities: string[];
    non_comparable_quantities: string[];
    missing_inputs_blocking_comparison: string[];
    applicability_assessment: string;
  };
  rows: ExperimentSimComparisonRow[];
  mismatches_summary: string[];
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
    diluent?: string | null;
    temperature_k?: number | null;
  };
  dimensions: GapDimension[];
  supported_parameters: string[];
  indirect_parameters: string[];
  unsupported_parameters: string[];
  partial_gravity_gap_statement: string;
  is_partial_gravity_unsupported: boolean;
  recommended_experiments: string[];
  coverage_matrix?: CoverageMatrixResult;
  hypothetical_proposals: HypotheticalResearchProposal[];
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
    physics_engine_version?: string;
    gravity_g: number;
    po2_psi: number;
    po2_kpa: number;
    earth_baseline_po2_psi: number;
    oxygen_enhancement_factor: number;
    estimated_flame_height_mm: number;
    roper_confidence: number;
    roper_confidence_label: string;
    note: string;
  };
  physics_models: PhysicsModelsSpec;
  parameter_sensitivity: ParameterSensitivitySpec;
  coverage_matrix?: CoverageMatrixResult;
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
    missing_both_axes_count: number;
    outside_window_count: number;
    outside_range_count: number;
    missing_axis_runs_count: number;
    test_conditions_in_box_count: number;
    planned_in_box_count: number;
    solid_executed_in_box_count: number;
    usable_outcome_runs_count: number;
    distinct_investigations_count: number;
    has_nearby_proxy: boolean;
    reconciliation: ReconciliationCounts;
    limitations: string[];
  };
  matching_exact: EvidenceRecord[];
  matching_close: EvidenceRecord[];
  matching_executed: EvidenceRecord[];
  matching_o2_only: EvidenceRecord[];
  matching_pressure_only: EvidenceRecord[];
  matching_missing_both: EvidenceRecord[];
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
    const targetPhase = opts.fuel_state_filter.trim().toLowerCase();
    const phases = (pt.fuel_phases || []).map((p) => p.toLowerCase());
    if (targetPhase === 'aerosol') {
      const hasAerosolPhase = phases.some((p) => ['aerosol', 'dust', 'smoke', 'particulate'].includes(p));
      const acrLow = (pt.acronym || '').toLowerCase();
      const isAerosolDetect =
        ['same', 'same-r', 'samer', 'daft', 'daft-2', 'daft2'].includes(acrLow) ||
        (pt.category || '').toUpperCase() === 'DETECTION';
      const hay = `${pt.fuel || ''} ${pt.note || ''}`.toLowerCase();
      const hasTok = ['aerosol', 'dust', 'smoke', 'particulate'].some((t) => hay.includes(t));
      if (!hasAerosolPhase && !isAerosolDetect && !hasTok) return false;
    } else if (!phases.includes(targetPhase)) {
      return false;
    }
  }

  if (opts.gravity_filter && opts.gravity_filter.toUpperCase() !== 'ALL') {
    const qGrav = opts.gravity_filter.trim().toUpperCase();
    const ptGrav = (pt.gravity || '').toUpperCase();
    const aliasMap: Record<string, string[]> = {
      EARTH: ['EARTH', 'TERRESTRIAL', '1G'],
      TERRESTRIAL: ['EARTH', 'TERRESTRIAL', '1G'],
      '1G': ['EARTH', 'TERRESTRIAL', '1G'],
      LUNAR: ['PARTIAL_LUNAR', 'LUNAR'],
      PARTIAL_LUNAR: ['PARTIAL_LUNAR', 'LUNAR'],
      '0G': ['MICROGRAVITY', '0G'],
      MICROGRAVITY: ['MICROGRAVITY', '0G'],
    };
    const allowed = aliasMap[qGrav] || [qGrav];
    if (!allowed.includes(ptGrav)) return false;
  }

  if (opts.record_kind_filter && opts.record_kind_filter.toUpperCase() !== 'ALL') {
    if ((pt.record_kind || '').toLowerCase() !== opts.record_kind_filter.toLowerCase()) return false;
  }

  if (opts.source_filter && opts.source_filter.toUpperCase() !== 'ALL') {
    const qSrc = opts.source_filter.trim().toLowerCase();
    const ptSrc = (pt.source || '').toLowerCase();
    const ptDs = (pt.dataset_source || '').toLowerCase();
    const ptVal = (pt.validation_status || '').toLowerCase();
    const ptKind = (pt.record_kind || '').toLowerCase();
    if (qSrc === 'psi_kb' || qSrc === 'psi_kb_metadata') {
      if (ptSrc !== 'psi_kb_metadata' && ptKind !== 'test_matrix_condition' && ptKind !== 'planned_investigation') return false;
    } else if (qSrc === 'planned' || qSrc === 'planned_experiment' || qSrc === 'planned_investigation') {
      if (!pt.is_planned_no_data && ptVal !== 'planned_experiment' && ptKind !== 'planned_investigation') return false;
    } else if (qSrc === 'psi_csv' || qSrc === 'uploaded_psi') {
      if (ptSrc !== 'psi') return false;
    } else if (![ptSrc, ptDs, ptVal, ptKind].includes(qSrc)) {
      return false;
    }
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
    const geoHay = `${pt.sample_geometry || ''} ${pt.fuel || ''}`.toLowerCase();
    if (!geoHay.includes(opts.geometry_query.trim().toLowerCase())) {
      return false;
    }
  }

  if (opts.outcome_filter && opts.outcome_filter.toUpperCase() !== 'ALL') {
    const qOut = opts.outcome_filter.trim().toLowerCase();
    const out = (pt.outcome || '').trim().toLowerCase();
    if (qOut === 'usable_only') {
      if (!pt.has_usable_outcome) return false;
    } else if (qOut === 'unknown' || qOut === 'not_reported' || qOut === 'missing') {
      if (pt.has_usable_outcome) return false;
    } else if (!out.includes(qOut)) {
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
    const ignHay = `${pt.ignition_condition || ''} ${pt.outcome || ''} ${pt.note || ''}`.toLowerCase();
    if (!ignHay.includes(opts.ignition_query.trim().toLowerCase())) {
      return false;
    }
  }

  if (opts.temperature_query && opts.temperature_query.trim()) {
    const sensorsTxt = (pt.sensors || [])
      .map((s) => (typeof s === 'string' ? s : s.sensor_type || ''))
      .join(' ');
    const tempHay = `${pt.temperature_k ?? ''} ${pt.note || ''} ${sensorsTxt}`.toLowerCase();
    if (!tempHay.includes(opts.temperature_query.trim().toLowerCase())) {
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

export interface ClassifiedRecordInfo {
  primary_category: PrimaryRecordCategory;
  axis_completeness: AxisCompleteness;
  is_missing_pressure: boolean;
  is_missing_oxygen: boolean;
  o2_in_window: boolean;
  pressure_in_window: boolean;
  abs_delta_o2: number | null;
  abs_delta_atm: number | null;
  delta_o2_pct: number | null;
  delta_atm: number | null;
  normalized_distance: number;
  reason: string;
}

export function classifyEvidenceRecord(
  pt: EvidenceRecord,
  targetO2: number,
  targetAtm: number,
  toleranceO2: number,
  toleranceAtm: number,
  exactO2: number,
  exactAtm: number,
): ClassifiedRecordInfo {
  const o2Val = pt.oxygen_pct;
  const pVal = pt.pressure_atm;
  const hasO2 = o2Val !== null && o2Val !== undefined;
  const hasP = pVal !== null && pVal !== undefined;

  const dO2 = hasO2 ? Number(Math.abs(o2Val - targetO2).toFixed(2)) : null;
  const dAtm = hasP ? Number(Math.abs(pVal - targetAtm).toFixed(4)) : null;
  const o2InWin = dO2 !== null && dO2 <= toleranceO2 + 1e-9;
  const pInWin = dAtm !== null && dAtm <= toleranceAtm + 1e-9;
  const o2Exact = dO2 !== null && dO2 <= exactO2 + 1e-9;
  const pExact = dAtm !== null && dAtm <= exactAtm + 1e-9;

  const axisCompleteness: AxisCompleteness =
    hasO2 && hasP
      ? 'both_axes'
      : hasO2 && !hasP
        ? 'missing_pressure'
        : !hasO2 && hasP
          ? 'missing_oxygen'
          : 'missing_both';

  let primary: PrimaryRecordCategory;
  let reason: string;
  if (!hasO2 && !hasP) {
    primary = 'missing_both_axes';
    reason = 'Neither oxygen concentration nor total pressure was reported.';
  } else if (o2Exact && pExact) {
    primary = 'exact_match';
    reason = `Both O2 (±${exactO2.toFixed(1)}%) and pressure (±${exactAtm.toFixed(3)} atm) lie within exact window.`;
  } else if (o2InWin && pInWin) {
    primary = 'close_match';
    reason = `Both O2 (±${toleranceO2.toFixed(1)}%) and pressure (±${toleranceAtm.toFixed(2)} atm) lie within tolerance window.`;
  } else if (o2InWin && !pInWin) {
    primary = 'o2_only_match';
    reason = !hasP
      ? 'O2 matches window; chamber pressure is not reported (p n/a).'
      : 'O2 matches window; chamber pressure lies outside tolerance.';
  } else if (pInWin && !o2InWin) {
    primary = 'pressure_only_match';
    reason = !hasO2
      ? 'Pressure matches window; O2 concentration is not reported.'
      : 'Pressure matches window; O2 concentration lies outside tolerance.';
  } else {
    primary = 'outside_window';
    reason = 'All reported atmospheric axes fall outside the selected tolerance window.';
  }

  return {
    primary_category: primary,
    axis_completeness: axisCompleteness,
    is_missing_pressure: !hasP,
    is_missing_oxygen: !hasO2,
    o2_in_window: o2InWin,
    pressure_in_window: pInWin,
    abs_delta_o2: dO2,
    abs_delta_atm: dAtm,
    delta_o2_pct: hasO2 ? Number((o2Val - targetO2).toFixed(2)) : null,
    delta_atm: hasP ? Number((pVal - targetAtm).toFixed(4)) : null,
    normalized_distance: hasO2 && hasP ? normalizedDistance(o2Val, pVal, targetO2, targetAtm) : 999.0,
    reason,
  };
}

export const COVERAGE_MATRIX_STATUSES = [
  'direct_experimental_coverage',
  'partial_coverage',
  'proxy_evidence',
  'simulation_only_coverage',
  'no_evidence',
] as const;

export function buildPhysicsModelsSpecLocal(params: {
  o2_pct: number;
  pressure_atm: number;
  gravity_g: number;
  airflow_cm_s: number | null;
  tolerance_o2?: number;
  tolerance_atm?: number;
  has_experimental_partial_g_data?: boolean;
}): PhysicsModelsSpec {
  return buildPhysicsModelsRegistrySpecLocal({
    o2_pct: params.o2_pct,
    pressure_atm: params.pressure_atm,
    gravity_g: params.gravity_g,
    airflow_cm_s: params.airflow_cm_s,
    tolerance_o2: params.tolerance_o2 ?? 2.0,
    tolerance_atm: params.tolerance_atm ?? 0.05,
    has_experimental_partial_g_data: params.has_experimental_partial_g_data ?? false,
  });
}

export function buildResearchCoverageMatrixLocal(
  runs: EvidenceRecord[],
  matrixConditions: EvidenceRecord[],
  plannedConditions: EvidenceRecord[],
  simulationConditions: Array<Record<string, any>> = SNAPSHOT.simulation_conditions || [],
): CoverageMatrixResult {
  const regimeSpecs: Array<{
    regime_id: string;
    label: string;
    gravity_target: string;
    o2_range: [number, number];
    p_range_atm: [number, number];
    gravity_match: (g: string) => boolean;
    acronym_filter?: string;
    airflow_max?: number;
    aerosol_only?: boolean;
    sim_preset: string | null;
  }> = [
    {
      regime_id: 'iss_normoxic_0g',
      label: 'ISS Cabin Normoxic (21% O2, 1.0 atm, 0.00g)',
      gravity_target: '0.00g Microgravity',
      o2_range: [19, 23],
      p_range_atm: [0.9, 1.1],
      gravity_match: (g) => g === 'MICROGRAVITY',
      sim_preset: 'iss',
    },
    {
      regime_id: 'exploration_10_2psi_0g',
      label: 'Exploration 10.2 psi Enriched (28–36% O2, 0.55–0.75 atm, 0.00g)',
      gravity_target: '0.00g Microgravity',
      o2_range: [28, 36],
      p_range_atm: [0.55, 0.75],
      gravity_match: (g) => g === 'MICROGRAVITY',
      sim_preset: 'test_std',
    },
    {
      regime_id: 'moon_base_0_165g',
      label: 'Lunar Habitat (34% O2, 8.2 psi / 0.558 atm, 0.165g)',
      gravity_target: '0.165g Partial Lunar',
      o2_range: [31, 37],
      p_range_atm: [0.48, 0.65],
      gravity_match: (g) => g === 'PARTIAL_LUNAR',
      sim_preset: 'moon_base',
    },
    {
      regime_id: 'mars_habitat_0_38g',
      label: 'Mars Habitat & Surface (0.38g)',
      gravity_target: '0.38g Partial Mars',
      o2_range: [20, 36],
      p_range_atm: [0.001, 1.05],
      gravity_match: (g) => g === 'PARTIAL_MARS',
      sim_preset: 'mars_surface',
    },
    {
      regime_id: 'eva_spacesuit',
      label: 'EVA Spacesuit Pure-O2 Hypobaric (95–100% O2, ~0.29 atm, 0–0.165g)',
      gravity_target: '0.00g / 0.165g EVA',
      o2_range: [90, 100],
      p_range_atm: [0.2, 0.45],
      gravity_match: (g) => g === 'MICROGRAVITY' || g === 'PARTIAL_LUNAR',
      sim_preset: 'spacesuit',
    },
    {
      regime_id: 'high_pressure_0g',
      label: 'Elevated Pressure Microgravity (>1.5 atm, 0.00g)',
      gravity_target: '0.00g Microgravity',
      o2_range: [12, 40],
      p_range_atm: [1.5, 5.5],
      gravity_match: (g) => g === 'MICROGRAVITY',
      sim_preset: null,
    },
    {
      regime_id: 'acme_efield_simulated_partial',
      label: 'Simulated Partial-g via ACME E-Field (Gaseous Jets, 1.0 atm)',
      gravity_target: 'SIMULATED_PARTIAL (Ionic Wind in 0g)',
      o2_range: [15, 30],
      p_range_atm: [0.85, 1.15],
      gravity_match: (g) => g === 'SIMULATED_PARTIAL',
      sim_preset: null,
    },
    {
      regime_id: 'saffire_large_scale_0g',
      label: 'Large-Scale Spacecraft Enclosure Fires (Saffire IV–VI, 0.00g)',
      gravity_target: '0.00g Microgravity',
      o2_range: [18, 27],
      p_range_atm: [0.7, 1.05],
      gravity_match: (g) => g === 'MICROGRAVITY',
      acronym_filter: 'SAFFIRE',
      sim_preset: null,
    },
    {
      regime_id: 'quiescent_low_flow_0g',
      label: 'Quiescent Microgravity Diffusion/Cool Flames (0 <= u < 0.5 cm/s)',
      gravity_target: '0.00g Microgravity',
      o2_range: [12, 45],
      p_range_atm: [0.4, 2.0],
      gravity_match: (g) => g === 'MICROGRAVITY',
      airflow_max: 0.5,
      sim_preset: null,
    },
    {
      regime_id: 'aerosol_smoke_detection_0g',
      label: 'Particulate / Aerosol / Smoke Detection (0.00g)',
      gravity_target: '0.00g Microgravity',
      o2_range: [18, 25],
      p_range_atm: [0.9, 1.1],
      gravity_match: (g) => g === 'MICROGRAVITY',
      aerosol_only: true,
      sim_preset: null,
    },
  ];

  const cells: CoverageMatrixCell[] = regimeSpecs.map((spec) => {
    const [o2Lo, o2Hi] = spec.o2_range;
    const [pLo, pHi] = spec.p_range_atm;
    const inBox = (pt: EvidenceRecord, checkG = true) => {
      if (pt.oxygen_pct === null || pt.oxygen_pct === undefined || pt.pressure_atm === null || pt.pressure_atm === undefined) {
        return false;
      }
      if (pt.oxygen_pct < o2Lo || pt.oxygen_pct > o2Hi || pt.pressure_atm < pLo || pt.pressure_atm > pHi) {
        return false;
      }
      if (checkG && !spec.gravity_match((pt.gravity || '').toUpperCase())) return false;
      if (spec.acronym_filter && !(pt.acronym || '').toLowerCase().includes(spec.acronym_filter.toLowerCase())) return false;
      if (spec.airflow_max !== undefined) {
        if (pt.airflow_cm_s === null || pt.airflow_cm_s === undefined || pt.airflow_cm_s >= spec.airflow_max) return false;
      }
      if (spec.aerosol_only) {
        const phases = (pt.fuel_phases || []).map((x) => x.toLowerCase());
        const acr = (pt.acronym || '').toUpperCase();
        if (!phases.some((t) => ['dust', 'aerosol', 'smoke'].includes(t)) && !['SAME', 'SAME-R', 'DAFT', 'DAFT-2'].includes(acr)) {
          return false;
        }
      }
      return true;
    };

    const directRuns = runs.filter((r) => inBox(r, true));
    const proxyRuns = directRuns.length === 0 ? runs.filter((r) => inBox(r, false)) : [];
    const directMatrix = matrixConditions.filter((m) => inBox(m, true));
    const proxyMatrix = directMatrix.length === 0 ? matrixConditions.filter((m) => inBox(m, false)) : [];
    const plannedHits = plannedConditions.filter(
      (p) => inBox(p, true) || (spec.regime_id === 'moon_base_0_165g' && p.gravity === 'PARTIAL_LUNAR'),
    );
    const simHits = simulationConditions.filter((s) => s.preset_id === spec.sim_preset);

    let coverageStatus: CoverageMatrixCell['coverage_status'] = 'no_evidence';
    let note = '0 executed runs, 0 matrix conditions, and 0 matching proxy points.';
    if (directRuns.length >= 5) {
      coverageStatus = 'direct_experimental_coverage';
      note = `${directRuns.length} executed runs (${directMatrix.length} matrix conditions) directly verify gravity + O2 + P window.`;
    } else if (directRuns.length >= 1 || directMatrix.length >= 1) {
      coverageStatus = 'partial_coverage';
      note = `Limited direct coverage: ${directRuns.length} executed runs, ${directMatrix.length} matrix conditions (narrow material/airflow span).`;
    } else if (proxyRuns.length >= 1 || proxyMatrix.length >= 1) {
      coverageStatus = 'proxy_evidence';
      note = `0 direct runs at ${spec.gravity_target}; ${proxyRuns.length} 0.00g runs share the O2-P band as non-validating proxy (${plannedHits.length} planned, ${simHits.length} simulation reference).`;
    } else if (simHits.length >= 1) {
      coverageStatus = 'simulation_only_coverage';
      note = `0 executed runs and 0 proxy O2-P runs; covered ONLY by deterministic simulation target (${simHits.length} sim spec, ${plannedHits.length} planned).`;
    }

    return {
      regime_id: spec.regime_id,
      label: spec.label,
      gravity_target: spec.gravity_target,
      coverage_status: coverageStatus,
      executed_runs_count: directRuns.length,
      matrix_conditions_count: directMatrix.length,
      proxy_o2p_runs_count: proxyRuns.length,
      planned_conditions_count: plannedHits.length,
      simulation_conditions_count: simHits.length,
      note,
    };
  });

  const summaryCounts: Record<string, number> = {};
  for (const st of COVERAGE_MATRIX_STATUSES) {
    summaryCounts[st] = cells.filter((c) => c.coverage_status === st).length;
  }

  return {
    allowed_statuses: [...COVERAGE_MATRIX_STATUSES],
    cells,
    summary_counts: summaryCounts,
  };
}

function oatRelativeDiffLocal(perturbed: number | null, baseline: number | null): { value: number | null; status: string } {
  if (perturbed === null || baseline === null) return { value: null, status: 'missing_input' };
  if (Math.abs(baseline) < 1e-12) return { value: null, status: 'not_defined_zero_baseline' };
  return { value: Number((((perturbed - baseline) / Math.abs(baseline)) * 100).toFixed(2)), status: 'defined' };
}

export function computeOatSensitivityLocal(
  filteredRuns: EvidenceRecord[],
  params: {
    targetO2: number;
    targetAtm: number;
    targetGravityG: number;
    targetAirflowCmS: number | null;
    targetMaterial: string | null;
    targetGeometry?: string | null;
    targetDiluent?: string | null;
    tolO2: number;
    tolAtm: number;
  },
): OatSensitivityResult {
  const {
    targetO2,
    targetAtm,
    targetGravityG,
    targetAirflowCmS,
    targetMaterial,
    targetGeometry = null,
    targetDiluent = 'N2',
    tolO2,
    tolAtm,
  } = params;
  const basePsi = atmToPsi(targetAtm);
  const basePo2 = Number(oxygenPartialPressurePsi(basePsi, targetO2).toFixed(3));
  const baseEnh = Number(oxygenEnhancementFactor(targetO2, basePsi).toFixed(3));
  const [baseLfRaw] = flameHeightScaling(targetGravityG, 30.0);
  const baseLf = Number(baseLfRaw.toFixed(2));
  const baseVconv = Number(naturalConvectionVelocity(targetGravityG).toFixed(4));

  const supportLabel = (count: number, exactG = true): OatSweepRow['evidence_support_status'] =>
    count >= 5 && exactG ? 'experimentally_supported' : count >= 1 ? 'partial_proxy' : 'extrapolated_untried';

  const baseO2App = classifyModelApplicabilityLocal('oxygen_enhancement', {
    gravity_g: targetGravityG,
    o2_pct: targetO2,
    pressure_psi: basePsi,
    flow_velocity_cm_s: targetAirflowCmS,
  }).classification;
  const baseRoperApp = classifyModelApplicabilityLocal('roper_flame_height', {
    gravity_g: targetGravityG,
    o2_pct: targetO2,
    pressure_psi: basePsi,
    flow_velocity_cm_s: targetAirflowCmS,
  }).classification;
  const baseGrApp = classifyModelApplicabilityLocal('buoyancy_grashof_ratio', {
    gravity_g: targetGravityG,
    o2_pct: targetO2,
    pressure_psi: basePsi,
    flow_velocity_cm_s: targetAirflowCmS,
  }).classification;

  const o2Vals = Array.from(new Set([15, 21, 26.5, 30, 34, 36, 50, 85, 100, Number(targetO2.toFixed(2))])).sort((a, b) => a - b);
  const o2Sweep: OatSweepRow[] = o2Vals.map((o2Val) => {
    const pertPo2 = Number(oxygenPartialPressurePsi(basePsi, o2Val).toFixed(3));
    const pertEnh = Number(oxygenEnhancementFactor(o2Val, basePsi).toFixed(3));
    const rel = oatRelativeDiffLocal(pertEnh, baseEnh);
    const app = classifyModelApplicabilityLocal('oxygen_enhancement', {
      gravity_g: targetGravityG,
      o2_pct: o2Val,
      pressure_psi: basePsi,
      flow_velocity_cm_s: targetAirflowCmS,
    }).classification;
    const cnt = filteredRuns.filter((r) => r.oxygen_pct !== null && Math.abs(r.oxygen_pct - o2Val) <= Math.max(2.0, tolO2 / 2)).length;
    return {
      parameter: 'oxygen_pct',
      label: `${o2Val.toFixed(1)}% O2`,
      baseline_input: Number(targetO2.toFixed(2)),
      perturbed_input: o2Val,
      baseline_output: baseEnh,
      perturbed_output: pertEnh,
      secondary_output_po2_psi: pertPo2,
      output_metric: 'oxygen_enhancement_factor (x)',
      absolute_difference: Number((pertEnh - baseEnh).toFixed(4)),
      relative_difference_pct: rel.value,
      relative_difference_status: rel.status,
      applicability_classification: app,
      applicability_transition: app !== baseO2App ? `${baseO2App} -> ${app}` : `unchanged (${app})`,
      experimental_run_count: cnt,
      evidence_support_status: supportLabel(cnt, targetGravityG <= 0.03),
      is_baseline: Math.abs(o2Val - targetO2) < 1e-6,
    };
  });

  const pVals = Array.from(new Set([0.293, 0.558, 0.694, 0.85, 1.0, 1.5, 2.0, 3.0, Number(targetAtm.toFixed(4))])).sort((a, b) => a - b);
  const pSweep: OatSweepRow[] = pVals.map((pVal) => {
    const pPsi = atmToPsi(pVal);
    const pertEnh = Number(oxygenEnhancementFactor(targetO2, pPsi).toFixed(3));
    const rel = oatRelativeDiffLocal(pertEnh, baseEnh);
    const app = classifyModelApplicabilityLocal('oxygen_enhancement', {
      gravity_g: targetGravityG,
      o2_pct: targetO2,
      pressure_psi: pPsi,
      flow_velocity_cm_s: targetAirflowCmS,
    }).classification;
    const cnt = filteredRuns.filter((r) => r.pressure_atm !== null && Math.abs(r.pressure_atm - pVal) <= Math.max(0.08, tolAtm / 2)).length;
    return {
      parameter: 'pressure_atm',
      label: `${pVal.toFixed(3)} atm (${pPsi.toFixed(1)} psi)`,
      baseline_input: Number(targetAtm.toFixed(4)),
      perturbed_input: pVal,
      baseline_output: baseEnh,
      perturbed_output: pertEnh,
      output_metric: 'oxygen_enhancement_factor (x)',
      absolute_difference: Number((pertEnh - baseEnh).toFixed(4)),
      relative_difference_pct: rel.value,
      relative_difference_status: rel.status,
      applicability_classification: app,
      applicability_transition: app !== baseO2App ? `${baseO2App} -> ${app}` : `unchanged (${app})`,
      experimental_run_count: cnt,
      evidence_support_status: supportLabel(cnt, targetGravityG <= 0.03),
      is_baseline: Math.abs(pVal - targetAtm) < 1e-4,
    };
  });

  const gGrid: Array<[number, string]> = [
    [0.0, '0.000g Microgravity'],
    [0.165, '0.165g Lunar'],
    [0.38, '0.380g Mars'],
    [0.5, '0.500g Partial'],
    [1.0, '1.000g Earth'],
  ];
  const gSweep: OatSweepRow[] = gGrid.map(([gVal, gLbl]) => {
    const [pertLfRaw] = flameHeightScaling(gVal, 30.0);
    const pertLf = Number(pertLfRaw.toFixed(2));
    const pertV = Number(naturalConvectionVelocity(gVal).toFixed(4));
    const rel = oatRelativeDiffLocal(pertLf, baseLf);
    const app = classifyModelApplicabilityLocal('roper_flame_height', {
      gravity_g: gVal,
      o2_pct: targetO2,
      pressure_psi: basePsi,
      flow_velocity_cm_s: targetAirflowCmS,
    }).classification;
    const cnt = filteredRuns.filter((r) => r.gravity_g !== null && Math.abs(r.gravity_g - gVal) <= 0.03).length;
    const hasSimProxy = gVal > 0 && filteredRuns.some((r) => r.gravity === 'SIMULATED_PARTIAL');
    return {
      parameter: 'gravity_g',
      label: gLbl,
      baseline_input: Number(targetGravityG.toFixed(4)),
      perturbed_input: gVal,
      baseline_output: baseLf,
      perturbed_output: pertLf,
      secondary_output_v_conv_m_s: pertV,
      output_metric: 'roper_flame_height_mm',
      absolute_difference: Number((pertLf - baseLf).toFixed(3)),
      relative_difference_pct: rel.value,
      relative_difference_status: rel.status,
      applicability_classification: app,
      applicability_transition: app !== baseRoperApp ? `${baseRoperApp} -> ${app}` : `unchanged (${app})`,
      experimental_run_count: cnt,
      evidence_support_status: cnt >= 5 ? 'experimentally_supported' : hasSimProxy ? 'partial_proxy' : 'extrapolated_untried',
      is_baseline: Math.abs(gVal - targetGravityG) < 0.015,
    };
  });

  const baseAf = targetAirflowCmS;
  const afGrid = Array.from(new Set([0, 0.5, 5, 10, 20, 40, ...(baseAf !== null ? [Number(baseAf.toFixed(2))] : [])])).sort((a, b) => a - b);
  const baseQ = baseAf !== null ? (quiescentExtinctionCheck(targetGravityG, baseAf).quiescent_regime ? 1.0 : 0.0) : null;
  const afSweep: OatSweepRow[] = afGrid.map((afVal) => {
    const qChk = quiescentExtinctionCheck(targetGravityG, afVal);
    const pertQ = qChk.quiescent_regime ? 1.0 : 0.0;
    const absD = baseQ !== null ? Number((pertQ - baseQ).toFixed(2)) : null;
    const rel = oatRelativeDiffLocal(pertQ, baseQ);
    const app = classifyModelApplicabilityLocal('quiescent_extinction', {
      gravity_g: targetGravityG,
      o2_pct: targetO2,
      pressure_psi: basePsi,
      flow_velocity_cm_s: afVal,
    }).classification;
    const cnt = filteredRuns.filter((r) => r.airflow_cm_s !== null && Math.abs(r.airflow_cm_s - afVal) <= 3.0).length;
    return {
      parameter: 'airflow_cm_s',
      label: `${afVal.toFixed(1)} cm/s (${qChk.extinction_risk})`,
      baseline_input: baseAf,
      perturbed_input: afVal,
      baseline_output: baseQ,
      perturbed_output: pertQ,
      output_metric: 'quiescent_regime_indicator (1=quiescent, 0=convective)',
      absolute_difference: absD,
      relative_difference_pct: rel.value,
      relative_difference_status: baseAf === null ? 'baseline_airflow_not_reported' : rel.status,
      applicability_classification: app,
      applicability_transition: baseAf === null ? `baseline_missing -> ${app}` : `evaluated (${app})`,
      experimental_run_count: cnt,
      evidence_support_status: supportLabel(cnt, targetGravityG <= 0.03),
      is_baseline: baseAf !== null && Math.abs(afVal - baseAf) < 0.05,
    };
  });

  const matFamilies: Array<[string, string[]]> = [
    ['PMMA (Solid Acrylic)', ['pmma']],
    ['Cotton / SIBAL Cellulosic', ['cotton', 'sibal', 'cellulose']],
    ['Nomex / Aramid Flame-Resistant', ['nomex']],
    ['Gaseous Hydrocarbons (CH4 / C2H4 / H2)', ['methane', 'ethylene', 'hydrogen', 'propane']],
    ['Liquid Fuels (n-Heptane / Methanol)', ['heptane', 'methanol', 'alkane']],
  ];
  const matSweep: OatSweepRow[] = matFamilies.map(([lbl, tokens]) => {
    const cnt = filteredRuns.filter((r) => tokens.some((t) => `${r.fuel} ${(r.fuel_materials || []).join(' ')}`.toLowerCase().includes(t))).length;
    return {
      parameter: 'material_fuel_family',
      label: lbl,
      baseline_input: targetMaterial || 'Unspecified',
      perturbed_input: lbl,
      baseline_output: null,
      perturbed_output: null,
      output_metric: 'empirical_coverage_only (material-agnostic E index does NOT vary by polymer)',
      absolute_difference: null,
      relative_difference_pct: null,
      relative_difference_status: 'not_applicable_categorical',
      applicability_classification: 'requires_scientific_review',
      applicability_transition: 'Material chemistry alters real LOI/spread outside E^1.4 equation',
      experimental_run_count: cnt,
      evidence_support_status: supportLabel(cnt, true),
    };
  });

  const geoFamilies: Array<[string, string[]]> = [
    ['Thin Sheet / Fabric (<1 mm)', ['sheet', 'fabric', 'thin', 'paper']],
    ['Thick Solid Slab / Rod', ['rod', 'slab', 'cylinder', 'thick']],
    ['Wire Insulation Coating', ['wire']],
    ['Droplet / Spherical Flame', ['droplet', 'sphere']],
    ['Gaseous Burner Jet', ['jet', 'burner', 'slot']],
  ];
  const geoSweep: OatSweepRow[] = geoFamilies.map(([lbl, tokens]) => {
    const cnt = filteredRuns.filter((r) => tokens.some((t) => `${r.sample_geometry || ''} ${r.fuel || ''}`.toLowerCase().includes(t))).length;
    return {
      parameter: 'sample_geometry',
      label: lbl,
      baseline_input: targetGeometry || 'Reference',
      perturbed_input: lbl,
      baseline_output: null,
      perturbed_output: null,
      output_metric: 'empirical_coverage_only (geometry heat-sink excluded from 1D screening)',
      absolute_difference: null,
      relative_difference_pct: null,
      relative_difference_status: 'not_applicable_categorical',
      applicability_classification: 'requires_scientific_review',
      applicability_transition: 'Thermal thickness shifts thermally-thin vs thermally-thick spread regimes',
      experimental_run_count: cnt,
      evidence_support_status: supportLabel(cnt, true),
    };
  });

  const dilSpecs: Array<[string, string, string]> = [
    ['N2 (Standard Nitrogen Balance)', 'N2', 'Baseline air diluent heat capacity'],
    ['CO2 (Carbon Dioxide Enriched)', 'CO2', 'Higher molar heat capacity suppresses flame temperature vs N2'],
    ['He (Helium-Oxygen Heliox)', 'HE', 'Higher thermal diffusivity increases quenching loss yet speeds diffusion'],
    ['Pure O2 / Ar (Zero or Inert Low-Cp)', 'NONE', 'Reduced inert thermal sink raises peak flame temperature'],
  ];
  const dilSweep: OatSweepRow[] = dilSpecs.map(([lbl, tok, note]) => {
    const cnt = filteredRuns.filter((r) => r.diluent && String(r.diluent).toUpperCase().includes(tok)).length;
    return {
      parameter: 'diluent',
      label: lbl,
      baseline_input: targetDiluent || 'N2',
      perturbed_input: lbl,
      baseline_output: baseEnh,
      perturbed_output: tok === 'N2' ? baseEnh : null,
      output_metric: 'diluent_sensitivity (Dalton/Enhancement equation ignores Cp/diffusivity)',
      absolute_difference: null,
      relative_difference_pct: null,
      relative_difference_status: tok === 'N2' ? 'baseline_reference' : 'not_modeled_non_n2_diluent',
      applicability_classification: tok === 'N2' ? 'semi_empirical_approximation' : 'requires_scientific_review',
      applicability_transition: `Baseline N2 vs ${lbl}: ${note}`,
      experimental_run_count: cnt,
      evidence_support_status: supportLabel(cnt, true),
    };
  });

  return {
    is_non_causal_sensitivity_only: true,
    causality_note:
      'One-At-a-Time (OAT) sensitivity sweeps measure mathematical equation variation paired with historical NASA run density; trends are associative/model-derived ONLY and NOT causal predictions of fire accidents.',
    baseline_state: {
      o2_pct: targetO2,
      pressure_atm: Number(targetAtm.toFixed(4)),
      gravity_g: targetGravityG,
      airflow_cm_s: targetAirflowCmS,
      material: targetMaterial,
      geometry: targetGeometry,
      diluent: targetDiluent || 'N2',
      po2_psi: basePo2,
      oxygen_enhancement_factor: baseEnh,
      roper_flame_height_mm: baseLf,
      natural_convection_m_s: baseVconv,
      baseline_grashof_applicability: baseGrApp,
    },
    parameters_count: 7,
    parameters: [
      { id: 'oxygen_pct', label: 'Oxygen Concentration (% O2)', kind: 'quantitative', rows: o2Sweep },
      { id: 'pressure_atm', label: 'Total Pressure (atm / psi)', kind: 'quantitative', rows: pSweep },
      { id: 'gravity_g', label: 'Gravity Level (Earth-g)', kind: 'quantitative', rows: gSweep },
      { id: 'airflow_cm_s', label: 'Forced Airflow Velocity (cm/s)', kind: 'quantitative', rows: afSweep },
      { id: 'material_fuel_family', label: 'Fuel / Material Family', kind: 'categorical', rows: matSweep },
      { id: 'sample_geometry', label: 'Sample Geometry / Thickness', kind: 'categorical', rows: geoSweep },
      { id: 'diluent', label: 'Diluent Gas Composition', kind: 'categorical', rows: dilSweep },
    ],
  };
}

export function computeParameterSensitivityLocal(
  filteredRuns: EvidenceRecord[],
  params: {
    targetO2: number;
    targetAtm: number;
    targetGravityG: number;
    targetAirflowCmS: number | null;
    targetMaterial: string | null;
    tolO2: number;
    tolAtm: number;
  },
): ParameterSensitivitySpec {
  const { targetO2, targetAtm, targetGravityG, targetAirflowCmS, targetMaterial, tolO2, tolAtm } = params;

  const oxygenBins = [];
  for (let start = 0; start < 100; start += 10) {
    const end = start + 10;
    const inBin = filteredRuns.filter(
      (r) => r.oxygen_pct !== null && r.oxygen_pct >= start && r.oxygen_pct < (end < 100 ? end : 101),
    );
    const inPMatch = inBin.filter(
      (r) => r.pressure_atm !== null && Math.abs(r.pressure_atm - targetAtm) <= tolAtm + 1e-9,
    );
    oxygenBins.push({
      label: `${start}–${end}%`,
      min: start,
      max: end,
      all_runs_count: inBin.length,
      at_target_pressure_count: inPMatch.length,
      status: inPMatch.length >= 5 ? 'supported' : inBin.length > 0 ? 'partial' : 'extrapolated_unsupported',
    });
  }

  const pBands: Array<[string, number, number]> = [
    ['0.0–0.4', 0.0, 0.4],
    ['0.4–0.65', 0.4, 0.65],
    ['0.65–0.9', 0.65, 0.9],
    ['0.9–1.1', 0.9, 1.1],
    ['1.1–2.5', 1.1, 2.5],
    ['2.5–5.2', 2.5, 5.3],
  ];
  const pressureBins = pBands.map(([lbl, lo, hi]) => {
    const inBin = filteredRuns.filter((r) => r.pressure_atm !== null && r.pressure_atm >= lo && r.pressure_atm < hi);
    const inO2Match = inBin.filter(
      (r) => r.oxygen_pct !== null && Math.abs(r.oxygen_pct - targetO2) <= tolO2 + 1e-9,
    );
    return {
      label: `${lbl} atm`,
      min: lo,
      max: hi,
      all_runs_count: inBin.length,
      at_target_o2_count: inO2Match.length,
      status: inO2Match.length >= 5 ? 'supported' : inBin.length > 0 ? 'partial' : 'extrapolated_unsupported',
    };
  });

  const gravityBins = [
    {
      label: 'Microgravity (0.00g)',
      gravity_g: 0.0,
      count: filteredRuns.filter((r) => r.gravity === 'MICROGRAVITY').length,
      status: filteredRuns.some((r) => r.gravity === 'MICROGRAVITY') ? 'supported' : 'extrapolated_unsupported',
    },
    {
      label: 'Simulated Partial-g (E-field)',
      gravity_g: null,
      count: filteredRuns.filter((r) => r.gravity === 'SIMULATED_PARTIAL').length,
      status: 'partial',
    },
    {
      label: 'Lunar Partial (0.165g)',
      gravity_g: 0.165,
      count: filteredRuns.filter(
        (r) => r.gravity === 'PARTIAL_LUNAR' || (r.gravity_g !== null && Math.abs(r.gravity_g - 0.165) <= 0.03),
      ).length,
      status: 'extrapolated_unsupported',
    },
    {
      label: 'Mars Partial (0.38g)',
      gravity_g: 0.38,
      count: filteredRuns.filter((r) => r.gravity_g !== null && Math.abs(r.gravity_g - 0.38) <= 0.03).length,
      status: 'extrapolated_unsupported',
    },
  ];

  const afBands: Array<[string, number, number]> = [
    ['0–2', 0, 2],
    ['2–10', 2, 10],
    ['10–25', 10, 25],
    ['25–50', 25, 50],
    ['50–100', 50, 100],
  ];
  const airflowBins = afBands.map(([lbl, lo, hi]) => {
    const cnt = filteredRuns.filter((r) => r.airflow_cm_s !== null && r.airflow_cm_s >= lo && r.airflow_cm_s < hi).length;
    return {
      label: `${lbl} cm/s`,
      min: lo,
      max: hi,
      count: cnt,
      status: cnt >= 10 ? 'supported' : cnt > 0 ? 'partial' : 'extrapolated_unsupported',
    };
  });

  const o2Vals = filteredRuns.map((r) => r.oxygen_pct).filter((v): v is number => v !== null && v !== undefined);
  const pVals = filteredRuns.map((r) => r.pressure_atm).filter((v): v is number => v !== null && v !== undefined);
  const afVals = filteredRuns.map((r) => r.airflow_cm_s).filter((v): v is number => v !== null && v !== undefined);

  const excursionAlerts: string[] = [];
  if (o2Vals.length && (targetO2 < Math.min(...o2Vals) || targetO2 > Math.max(...o2Vals))) {
    excursionAlerts.push(
      `O₂=${targetO2.toFixed(1)}% lies OUTSIDE observed empirical span (${Math.min(...o2Vals).toFixed(1)}%–${Math.max(...o2Vals).toFixed(1)}% O₂) — pure extrapolation.`,
    );
  }
  if (pVals.length && (targetAtm < Math.min(...pVals) || targetAtm > Math.max(...pVals))) {
    excursionAlerts.push(
      `Pressure=${targetAtm.toFixed(3)} atm lies OUTSIDE observed empirical span (${Math.min(...pVals).toFixed(3)}–${Math.max(...pVals).toFixed(3)} atm) — pure extrapolation.`,
    );
  }
  if (targetGravityG > 0.03 && targetGravityG < 0.95) {
    excursionAlerts.push(
      `Gravity=${targetGravityG.toFixed(3)}g lies in an UNTESTED partial-gravity band (0 direct flight runs; 0.00g runs require Roper scaling).`,
    );
  } else if (targetGravityG >= 0.95) {
    excursionAlerts.push(`Gravity=${targetGravityG.toFixed(3)}g is terrestrial/hyper-g — not included in this spaceflight dataset.`);
  }
  if (targetAirflowCmS !== null && afVals.length && targetAirflowCmS > Math.max(...afVals)) {
    excursionAlerts.push(
      `Airflow=${targetAirflowCmS.toFixed(1)} cm/s exceeds max reported forced-flow velocity (${Math.max(...afVals).toFixed(1)} cm/s).`,
    );
  }
  if (targetMaterial && targetMaterial.trim()) {
    const toks = targetMaterial.replace(/\//g, ',').split(',').map((t) => t.trim().toLowerCase()).filter(Boolean);
    const matCnt = filteredRuns.filter((r) =>
      toks.some((t) => `${r.fuel} ${(r.fuel_materials || []).join(' ')}`.toLowerCase().includes(t)),
    ).length;
    if (matCnt === 0) {
      excursionAlerts.push(`Material '${targetMaterial}' has 0 matching records in the active filtered dataset.`);
    }
  }

  const oat = computeOatSensitivityLocal(filteredRuns, {
    targetO2,
    targetAtm,
    targetGravityG,
    targetAirflowCmS,
    targetMaterial,
    tolO2,
    tolAtm,
  });

  return {
    is_non_causal_sensitivity_only: true,
    causality_note: oat.causality_note,
    oxygen_bins: oxygenBins,
    pressure_bins: pressureBins,
    gravity_bins: gravityBins,
    airflow_bins: airflowBins,
    oat_sensitivity: oat,
    empirical_bounds: {
      o2_min: o2Vals.length ? Math.min(...o2Vals) : null,
      o2_max: o2Vals.length ? Math.max(...o2Vals) : null,
      pressure_min_atm: pVals.length ? Math.min(...pVals) : null,
      pressure_max_atm: pVals.length ? Math.max(...pVals) : null,
      airflow_min_cm_s: afVals.length ? Math.min(...afVals) : null,
      airflow_max_cm_s: afVals.length ? Math.max(...afVals) : null,
    },
    excursion_alerts: excursionAlerts,
  };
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
  const missingBothMatches: EvidenceRecord[] = [];
  const outsideRange: EvidenceRecord[] = [];
  const missingAxisRuns: EvidenceRecord[] = [];
  const executedWithCoords: EvidenceRecord[] = [];
  const matchingMatrixInBox: EvidenceRecord[] = [];
  const plannedInBox: EvidenceRecord[] = [];

  let o2OnlyPOutside = 0;
  let o2OnlyPMissing = 0;
  let pOnlyO2Outside = 0;
  let pOnlyO2Missing = 0;
  let outsideBothReported = 0;
  let outsidePMissing = 0;
  let outsideO2Missing = 0;
  let bothAxesTotal = 0;
  let plottableMissingPTotal = 0;
  let plottableMissingO2Total = 0;

  const enrich = (pt: EvidenceRecord, clsInfo: ClassifiedRecordInfo): EvidenceRecord => ({
    ...pt,
    delta_o2_pct: clsInfo.delta_o2_pct,
    delta_atm: clsInfo.delta_atm,
    abs_delta_o2: clsInfo.abs_delta_o2,
    abs_delta_atm: clsInfo.abs_delta_atm,
    normalized_distance: clsInfo.normalized_distance,
    primary_category: clsInfo.primary_category,
    axis_completeness: clsInfo.axis_completeness,
    classification_reason: clsInfo.reason,
    match_tier: clsInfo.primary_category.replace('_match', '').replace('_axes', '') as MatchTier,
  });

  for (const pt of allFilteredRuns) {
    const clsInfo = classifyEvidenceRecord(pt, targetO2, targetAtm, tolO2, tolAtm, exO2, exAtm);
    const enriched = enrich(pt, clsInfo);
    const cat = clsInfo.primary_category;
    const ax = clsInfo.axis_completeness;

    if (ax === 'both_axes') {
      bothAxesTotal += 1;
      executedWithCoords.push(enriched);
    } else {
      missingAxisRuns.push(enriched);
      if (ax === 'missing_pressure') plottableMissingPTotal += 1;
      else if (ax === 'missing_oxygen') plottableMissingO2Total += 1;
    }

    if (cat === 'exact_match') exactMatches.push(enriched);
    else if (cat === 'close_match') closeMatches.push(enriched);
    else if (cat === 'o2_only_match') {
      o2OnlyMatches.push(enriched);
      if (ax === 'missing_pressure') o2OnlyPMissing += 1;
      else o2OnlyPOutside += 1;
    } else if (cat === 'pressure_only_match') {
      pressureOnlyMatches.push(enriched);
      if (ax === 'missing_oxygen') pOnlyO2Missing += 1;
      else pOnlyO2Outside += 1;
    } else if (cat === 'missing_both_axes') {
      missingBothMatches.push(enriched);
    } else {
      outsideRange.push(enriched);
      if (ax === 'both_axes') outsideBothReported += 1;
      else if (ax === 'missing_pressure') outsidePMissing += 1;
      else if (ax === 'missing_oxygen') outsideO2Missing += 1;
    }
  }

  for (const pt of allFilteredMatrix) {
    const clsInfo = classifyEvidenceRecord(pt, targetO2, targetAtm, tolO2, tolAtm, exO2, exAtm);
    if (clsInfo.o2_in_window && clsInfo.pressure_in_window) {
      matchingMatrixInBox.push(enrich(pt, clsInfo));
    }
  }

  for (const pt of allFilteredPlanned) {
    const clsInfo = classifyEvidenceRecord(pt, targetO2, targetAtm, tolO2, tolAtm, exO2, exAtm);
    if (clsInfo.o2_in_window && clsInfo.pressure_in_window) {
      plannedInBox.push(enrich(pt, clsInfo));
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

  const diluentReportedInBox = matchingExecuted.filter((r) => r.diluent !== null && r.diluent !== undefined);
  const diluentN2InBox = matchingExecuted.filter((r) => r.diluent && String(r.diluent).toUpperCase().includes('N2'));
  const tempInBox = matchingExecuted.filter((r) => r.temperature_k !== null && r.temperature_k !== undefined);
  const ignInBox = matchingExecuted.filter((r) => Boolean(r.ignition_condition));
  const boundaryInBox = matchingExecuted.filter((r) => Boolean((r as any).test_type));

  const dimensions: GapDimension[] = [
    {
      parameter: 'Oxygen Concentration',
      target: `${targetO2.toFixed(1)}% O2`,
      status: o2SupportCount >= 5 ? 'supported' : o2SupportCount > 0 ? 'partial' : 'unsupported',
      count: o2SupportCount,
      detail:
        o2SupportCount > 0
          ? `${o2SupportCount} experimental runs fall within +-${tolO2.toFixed(1)}% of ${targetO2.toFixed(1)}% O2 (${matchingExecuted.length} also match pressure).`
          : `0 experimental runs exist within +-${tolO2.toFixed(1)}% of ${targetO2.toFixed(1)}% O2 (database span: 12.0%-85.0% O2).`,
    },
    {
      parameter: 'Total Pressure',
      target: `${targetAtm.toFixed(3)} atm (${targetPsi.toFixed(1)} psi)`,
      status: pSupportCount >= 5 ? 'supported' : pSupportCount > 0 ? 'partial' : 'unsupported',
      count: pSupportCount,
      detail:
        pSupportCount > 0
          ? `${pSupportCount} experimental runs fall within +-${tolAtm.toFixed(2)} atm of ${targetAtm.toFixed(3)} atm.`
          : `0 experimental runs fall within +-${tolAtm.toFixed(2)} atm of ${targetAtm.toFixed(3)} atm (database span: 0.426-5.000 atm).`,
    },
    {
      parameter: 'Diluent Composition',
      target: 'N2 (cabin balance)',
      status: diluentN2InBox.length >= 2 ? 'supported' : diluentReportedInBox.length > 0 ? 'partial' : 'unsupported',
      count: diluentN2InBox.length,
      detail: matchingExecuted.length
        ? `${diluentN2InBox.length}/${matchingExecuted.length} matching O2-P runs explicitly report N2 diluent (${matchingExecuted.length - diluentReportedInBox.length} omit diluent — never assumed N2).`
        : '0 matching O2-P runs report verified diluent composition.',
    },
    {
      parameter: 'Gravity Regime',
      target: `${gForPhysics.toFixed(3)}g`,
      status: directGravityInBox.length >= 2 ? 'supported' : directGravityRuns.length > 0 ? 'partial' : 'unsupported',
      count: directGravityInBox.length,
      detail: gravityStatement,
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
          : `${matInBox.length} runs match '${effMaterial}' inside the O2-P box (${matAll.length} total matching runs across other conditions).`,
    },
    {
      parameter: 'Sample Geometry',
      target: effGeometry || 'Compatible specimen geometry',
      status: geoInBox.length >= 2 ? 'supported' : geoInBox.length === 1 ? 'partial' : 'unsupported',
      count: geoInBox.length,
      detail: geoInBox.length
        ? `${geoInBox.length} matching O2-P runs include explicit compatible sample geometry metadata.`
        : 'No matching O2-P runs verify the requested sample thickness/geometry.',
    },
    {
      parameter: 'Airflow / Ventilation',
      target: effAirflow !== null ? `${effAirflow.toFixed(1)} cm/s` : 'Explicit airflow',
      status: airflowInBox.length >= 2 ? 'supported' : airflowInBox.length === 1 ? 'partial' : 'unsupported',
      count: airflowInBox.length,
      detail: airflowInBox.length
        ? `${airflowInBox.length} matching O2-P runs report compatible airflow velocities.`
        : 'Matching O2-P runs either omit airflow telemetry or differ from target ventilation speed.',
    },
    {
      parameter: 'Ambient Temperature',
      target: '~295 K cabin ambient',
      status: tempInBox.length >= 5 ? 'supported' : tempInBox.length > 0 ? 'partial' : 'unsupported',
      count: tempInBox.length,
      detail: tempInBox.length
        ? `${tempInBox.length}/${matchingExecuted.length} matching runs include explicit temperature telemetry.`
        : 'Matching O2-P runs omit explicit ambient/preheat temperature measurements (temperature_k = NOT_REPORTED).',
    },
    {
      parameter: 'Ignition Source & Energy',
      target: 'Hot-wire / surface igniter',
      status: ignInBox.length >= 2 ? 'supported' : ignInBox.length === 1 ? 'partial' : 'unsupported',
      count: ignInBox.length,
      detail: ignInBox.length
        ? `${ignInBox.length} matching O2-P runs record explicit ignition mechanism metadata.`
        : 'Ignition energy, contact flux, and igniter geometry are unreported across matching CSV runs.',
    },
    {
      parameter: 'Boundary Conditions & Scale',
      target: 'Spacecraft enclosure / ducted coupon',
      status: boundaryInBox.length >= 5 ? 'supported' : boundaryInBox.length > 0 ? 'partial' : 'unsupported',
      count: boundaryInBox.length,
      detail: boundaryInBox.length
        ? `${boundaryInBox.length} matching runs record chamber/duct test configuration; radiant wall losses differ from open habitats.`
        : 'No matching O2-P runs specify wall radiation or enclosure blockage boundary conditions matching the target habitat.',
    },
  ];

  const supported = dimensions.filter((d) => d.status === 'supported').map((d) => d.parameter);
  const indirect = dimensions.filter((d) => d.status === 'partial').map((d) => d.parameter);
  const unsupported = dimensions.filter((d) => d.status === 'unsupported').map((d) => d.parameter);

  const recommendations: string[] = [];
  if (isPartialGTarget) {
    const plannedNames = Array.from(new Set(allFilteredPlanned.map((p) => p.acronym))).sort().join(', ') || 'LUCI / FM2';
    recommendations.push(
      `Conduct partial-gravity (${gForPhysics.toFixed(3)}g) solid-fuel flammability tests (such as planned ${plannedNames}) at ${targetO2.toFixed(1)}% O2 and ${targetPsi.toFixed(1)} psi to bridge the 0g->${gForPhysics.toFixed(3)}g buoyancy gap.`,
    );
  }
  if (matTokens.length > 0 && matInBox.length === 0) {
    recommendations.push(
      `Test ${effMaterial} specifically at ${targetO2.toFixed(1)}% O2 / ${targetPsi.toFixed(1)} psi; existing ${matAll.length} '${effMaterial}' runs occurred at different conditions.`,
    );
  }
  if (airflowInBox.length === 0) {
    recommendations.push('Measure forced-convection flame spread across 0-30 cm/s ventilation velocities under target pressure.');
  }
  if (o2SupportCount === 0) {
    recommendations.push(`Acquire experimental combustion measurements near ${targetO2.toFixed(1)}% O2 (outside current 12%-85% O2 experimental coverage).`);
  }
  if (recommendations.length === 0) {
    recommendations.push('Verify ignition energy, specimen thickness, ambient temperature, and gas-product (CO/CO2) telemetry across replicate runs before generalizing.');
  }

  const coverageMatrix = buildResearchCoverageMatrixLocal(allFilteredRuns, allFilteredMatrix, allFilteredPlanned);
  const hypBadge = 'HYPOTHETICAL RESEARCH PROPOSAL — NOT AN APPROVED NASA EXPERIMENT';

  const hypotheticalProposals: HypotheticalResearchProposal[] = [];
  if (isPartialGTarget && directGravityRuns.length === 0) {
    const proxList = Array.from(new Set(matchingExecuted.slice(0, 20).map((r) => r.acronym).filter(Boolean))).slice(0, 4);
    const paramsObj = {
      o2_pct: targetO2,
      pressure_atm: Number(targetAtm.toFixed(4)),
      pressure_psi: Number(targetPsi.toFixed(2)),
      gravity_g: gForPhysics,
      material: effMaterial || 'PMMA / SIBAL / Nomex coupon matrix',
      geometry: effGeometry || '1-3 mm thin sheet & 5 mm thick PMMA slab',
      airflow_cm_s: effAirflow !== null ? `0-30 cm/s (bracketing ${effAirflow.toFixed(1)} cm/s)` : '0, 5, 15, 30 cm/s',
    };
    const rationale = `Natural buoyant flow velocity scales roughly as sqrt(g*beta*dT*L), shifting opposed- vs concurrent-flow flame spread in a way 0.00g drop-tower or ISS flights cannot reproduce at ${gForPhysics.toFixed(3)}g.`;
    const bg = `${matchingExecuted.length} 0.00g runs match O2-P window (${proxList.join(', ') || '0g proxies'}), plus planned LUCI/FM2 metadata; 0 executed runs at ${gForPhysics.toFixed(3)}g.`;
    hypotheticalProposals.push({
      proposal_id: 'PROP-PARTIAL-G-SOLID',
      is_hypothetical: true,
      is_approved_nasa_experiment: false,
      proposal_badge: hypBadge,
      title: `Partial-Gravity (${gForPhysics.toFixed(3)}g) Solid Polymer & Textile Flammability Benchmark`,
      research_gap: `Partial-gravity (${gForPhysics.toFixed(3)}g) solid & multi-material flammability dynamics`,
      identified_gap: ['Gravity Regime', 'Boundary Conditions & Scale', 'Ambient Temperature'],
      target_regime: paramsObj,
      proposed_parameters: paramsObj,
      scientific_rationale: rationale,
      scientific_justification: rationale,
      supporting_background_evidence: bg,
      existing_supporting_evidence: bg,
      required_measurements: ['Partial-g flame spread rate (mm/s)', 'Ignition delay time (s)', 'CO/CO2 yields', 'Ambient temperature (K)', 'Heat release rate (W)'],
      missing_measurements: ['Partial-g flame spread rate', 'Ignition delay time', 'CO/CO2 species yields', 'Ambient temperature (K)', 'Heat release rate (W)'],
      primary_independent_variables: ['Gravity level (0.165g / 0.38g)', 'O2 concentration (%)', 'Total pressure (psi)', 'Forced ventilation (cm/s)', 'Sample thickness (mm)'],
      validation_criteria: 'Direct repeatable steady spread / self-extinction boundary measurements across >=3 replicate coupons per airflow setting.',
      expected_research_value: `Anchors Roper/Ronney extrapolation envelopes between 0.00g and 1.00g specifically at ${targetO2.toFixed(1)}% O2 / ${targetPsi.toFixed(1)} psi.`,
      limitations: 'Hypothetical concept requiring partial-gravity centrifuge or lunar/Martian surface testbed (e.g., future LUCI/FM2 hardware).',
      feasibility_note: 'Aligns cleanly with planned SoFIE LUCI/FM2 optical diagnostic architecture once manifested.',
    });
  }
  if (matTokens.length > 0 && matInBox.length === 0) {
    const paramsObj = {
      o2_pct: targetO2,
      pressure_atm: Number(targetAtm.toFixed(4)),
      pressure_psi: Number(targetPsi.toFixed(2)),
      gravity_g: gForPhysics,
      material: effMaterial || 'Target polymer',
      geometry: effGeometry || 'Standardized NASA-STD-6001 upward & opposed strips',
      airflow_cm_s: effAirflow ?? 10.0,
    };
    const rationale = 'Pyrolysis temperature, char formation, and optical soot emissivity vary sharply between PMMA, cotton-fiberglass, Nomex, and gaseous fuels.';
    const bg = `${matAll.length} runs with '${effMaterial}' exist elsewhere in the database, but 0 fall inside the active O2-P tolerance box.`;
    hypotheticalProposals.push({
      proposal_id: 'PROP-MATERIAL-ENV',
      is_hypothetical: true,
      is_approved_nasa_experiment: false,
      proposal_badge: hypBadge,
      title: `Material-Specific Flammability Qualification for '${effMaterial}' at Target Atmosphere`,
      research_gap: `Direct flammability validation of '${effMaterial}' at target atmosphere`,
      identified_gap: ['Material / Fuel', 'Sample Geometry', 'Ignition Source & Energy'],
      target_regime: paramsObj,
      proposed_parameters: paramsObj,
      scientific_rationale: rationale,
      scientific_justification: rationale,
      supporting_background_evidence: bg,
      existing_supporting_evidence: bg,
      required_measurements: [`${effMaterial} critical O2 quenching limit at ${targetPsi.toFixed(1)} psi`, 'Mass loss rate (g/s)', 'Self-extinguishment length (mm)'],
      missing_measurements: [`${effMaterial} critical O2 quenching limit at ${targetPsi.toFixed(1)} psi`, 'Mass loss rate', 'Self-extinguishment threshold'],
      primary_independent_variables: ['Material thickness', 'O2 partial pressure', 'Igniter thermal flux'],
      validation_criteria: 'Bracketing burn vs self-extinguishment across at least two igniter orientations and sample thicknesses.',
      expected_research_value: 'Eliminates cross-material substitution errors when screening spacecraft cabin polymers.',
      limitations: 'Hypothetical proposal: sample holder thermal sink and enclosure radiative losses must match hardware end-use.',
      feasibility_note: 'Adaptable to BASS-II / SoFIE MIST coupon carousel hardware.',
    });
  }
  if (airflowInBox.length === 0) {
    const paramsObj = {
      o2_pct: targetO2,
      pressure_atm: Number(targetAtm.toFixed(4)),
      pressure_psi: Number(targetPsi.toFixed(2)),
      gravity_g: gForPhysics,
      material: effMaterial || 'Thin cellulosic & solid PMMA',
      geometry: effGeometry || 'Duct-mounted flat coupon',
      airflow_cm_s: '0.5, 5, 10, 20, 40 cm/s',
    };
    const rationale = 'In muted/zero gravity, oxidizer transport transitions from quiescent radiative self-extinction (<0.5 cm/s) to blowoff quenching at higher duct speeds.';
    const bg = `${matchingExecuted.length} atmospheric matches exist inside box, but lack matching ventilation velocity metadata near ${effAirflow ?? 'target'} cm/s.`;
    hypotheticalProposals.push({
      proposal_id: 'PROP-AIRFLOW-SWEEP',
      is_hypothetical: true,
      is_approved_nasa_experiment: false,
      proposal_badge: hypBadge,
      title: 'Low-to-Moderate Forced Ventilation Flame Spread & Blowoff Matrix',
      research_gap: 'Forced-convection ECLSS ventilation sweep inside target atmosphere',
      identified_gap: ['Airflow / Ventilation', 'Boundary Conditions & Scale'],
      target_regime: paramsObj,
      proposed_parameters: paramsObj,
      scientific_rationale: rationale,
      scientific_justification: rationale,
      supporting_background_evidence: bg,
      existing_supporting_evidence: bg,
      required_measurements: ['Velocity-dependent flame spread curve', 'Quenching vs blowoff critical speed', 'Radiometer heat flux'],
      missing_measurements: ['Velocity-dependent flame spread curve', 'Blowoff vs quenching extinction velocity', 'Radiative heat flux'],
      primary_independent_variables: ['Duct centerline velocity (cm/s)', 'Flow direction (opposed vs concurrent)', 'Duct blockage ratio'],
      validation_criteria: 'Non-monotonic flammability map locating peak spread speed and quiescent/blowoff quenching limits.',
      expected_research_value: 'Establishes quantitative spacecraft HVAC recirculation limits during cabin fire contingencies.',
      limitations: 'Hypothetical proposal: wind tunnel wall blockage alters local Damkohler numbers.',
      feasibility_note: 'Executable in existing orbital or parabolic flow-tunnel inserts.',
    });
  }
  if (o2SupportCount === 0 || pSupportCount === 0) {
    const paramsObj = {
      o2_pct: targetO2,
      pressure_atm: Number(targetAtm.toFixed(4)),
      pressure_psi: Number(targetPsi.toFixed(2)),
      gravity_g: gForPhysics,
      material: effMaterial || 'EVA suit softgoods / Nomex / Ortho-fabric',
      geometry: effGeometry || 'Vertical / opposed-flow sheet',
      airflow_cm_s: effAirflow ?? 5.0,
    };
    const rationale = 'Current flight runs span 12%-85% O2 and 0.426-5.000 atm; hypobaric pure-O2 EVA regimes decouple thermal diffusivity from O2 mole fraction.';
    const bg = `${o2SupportCount} O2 matches and ${pSupportCount} pressure matches currently cover this regime.`;
    hypotheticalProposals.push({
      proposal_id: 'PROP-ATMOS-EXTRAP',
      is_hypothetical: true,
      is_approved_nasa_experiment: false,
      proposal_badge: hypBadge,
      title: 'Hypobaric / Hyperoxic Atmosphere Envelope Expansion (EVA & Exploration Pre-Breathe)',
      research_gap: 'Hypobaric / Hyperoxic atmosphere envelope expansion outside database hull',
      identified_gap: ['Oxygen Concentration', 'Total Pressure', 'Diluent Composition'],
      target_regime: paramsObj,
      proposed_parameters: paramsObj,
      scientific_rationale: rationale,
      scientific_justification: rationale,
      supporting_background_evidence: bg,
      existing_supporting_evidence: bg,
      required_measurements: ['Minimum ignition energy at pure/low pressure', 'Flame temperature & OH chemiluminescence', 'Char spread velocity'],
      missing_measurements: ['Minimum ignition energy at pure/low pressure', 'Flame temperature & OH chemiluminescence', 'Char spread velocity'],
      primary_independent_variables: ['Total pressure (0.25-0.60 atm)', 'O2 mole fraction (50-100%)', 'Diluent thermal conductivity'],
      validation_criteria: 'Direct threshold determination inside qualified high-O2 pressure chamber before any partial-g flight campaign.',
      expected_research_value: 'Validates EVA pre-breathe chamber and suit-loop fire boundaries without purely Daltonian scaling.',
      limitations: 'Hypothetical proposal: pure-O2 pressure vessels require strict oxygen-cleaning & overpressure containment protocols.',
      feasibility_note: 'Phase 1 ground pressure-chamber screening recommended prior to microgravity flight manifestation.',
    });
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

  const po2Psi = Number(oxygenPartialPressurePsi(targetPsi, targetO2).toFixed(3));
  const po2Kpa = Number((po2Psi * PSI_TO_KPA).toFixed(2));
  const flamMult = Number(oxygenEnhancementFactor(targetO2, targetPsi).toFixed(2));
  const [flameHeightMmRaw, flameConf] = flameHeightScaling(gForPhysics, 30.0);
  const flameHeightMm = Number(flameHeightMmRaw.toFixed(1));

  const physicsModels = buildPhysicsModelsSpecLocal({
    o2_pct: targetO2,
    pressure_atm: targetAtm,
    gravity_g: gForPhysics,
    airflow_cm_s: effAirflow,
    tolerance_o2: tolO2,
    tolerance_atm: tolAtm,
    has_experimental_partial_g_data: !isPartialGravityUnsupported,
  });
  const parameterSensitivity = computeParameterSensitivityLocal(allFilteredRuns, {
    targetO2,
    targetAtm,
    targetGravityG: gForPhysics,
    targetAirflowCmS: effAirflow,
    targetMaterial: effMaterial,
    tolO2,
    tolAtm,
  });

  const nMissingBoth = missingBothMatches.length;
  const nOutside = outsideRange.length;
  const reconciliation: ReconciliationCounts = {
    total_pool_runs: allFilteredRuns.length,
    exact_matches_count: nExact,
    close_matches_count: nClose,
    matched_total_count: nExec,
    o2_only_matches_count: o2OnlyMatches.length,
    pressure_only_matches_count: pressureOnlyMatches.length,
    missing_both_axes_count: nMissingBoth,
    outside_window_count: nOutside,
    primary_sum_check: nExact + nClose + o2OnlyMatches.length + pressureOnlyMatches.length + nMissingBoth + nOutside,
    both_axes_runs_count: bothAxesTotal,
    plottable_missing_pressure_count: plottableMissingPTotal,
    plottable_missing_oxygen_count: plottableMissingO2Total,
    missing_pressure_runs_count: plottableMissingPTotal + nMissingBoth,
    missing_oxygen_runs_count: plottableMissingO2Total + nMissingBoth,
    total_missing_any_axis_count: missingAxisRuns.length,
    o2_only_p_outside_count: o2OnlyPOutside,
    o2_only_p_missing_count: o2OnlyPMissing,
    p_only_o2_outside_count: pOnlyO2Outside,
    p_only_o2_missing_count: pOnlyO2Missing,
    outside_both_reported_count: outsideBothReported,
    outside_p_missing_count: outsidePMissing,
    outside_o2_missing_count: outsideO2Missing,
  };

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
      physics_engine_version: PHYSICS_ENGINE_VERSION,
      gravity_g: gForPhysics,
      po2_psi: po2Psi,
      po2_kpa: po2Kpa,
      earth_baseline_po2_psi: 3.09,
      oxygen_enhancement_factor: flamMult,
      estimated_flame_height_mm: flameHeightMm,
      roper_confidence: Number(flameConf.toFixed(3)),
      roper_confidence_label: roperConfidenceLabelLocal(flameConf, gForPhysics),
      note: 'Derived from Dalton partial-pressure scaling (P_O2/3.087)^1.4 and Roper g^-0.25 bounds — simulation/theoretical estimate ONLY, not experimental data.',
    },
    physics_models: physicsModels,
    parameter_sensitivity: parameterSensitivity,
    coverage_matrix: coverageMatrix,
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
      missing_both_axes_count: nMissingBoth,
      outside_window_count: nOutside,
      outside_range_count: nOutside,
      missing_axis_runs_count: missingAxisRuns.length,
      test_conditions_in_box_count: nMatrix,
      planned_in_box_count: nPlanned,
      solid_executed_in_box_count: solidExecCount,
      usable_outcome_runs_count: usableOutcomesCount,
      distinct_investigations_count: nDistinctInvs,
      has_nearby_proxy: hasNearbyProxy,
      reconciliation,
      limitations,
    },
    matching_exact: exactMatches,
    matching_close: closeMatches,
    matching_executed: matchingExecuted,
    matching_o2_only: o2OnlyMatches.slice(0, 100),
    matching_pressure_only: pressureOnlyMatches.slice(0, 100),
    matching_missing_both: missingBothMatches,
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
      coverage_matrix: coverageMatrix,
      hypothetical_proposals: hypotheticalProposals,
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
  const kbInvs = new Set<string>();
  const kbExecInvs = new Set<string>();
  const plannedInvs = new Set<string>();
  const ntrsSeries = new Set<string>();
  const csvInvKeys = new Set<string>();
  const campaigns = new Set<string>();

  for (const p of points) {
    invIds.add(p.investigation_id);
    for (const relId of p.related_investigation_ids || []) {
      invIds.add(relId);
    }
    if (p.campaign) campaigns.add(p.campaign);
    if (p.record_kind === 'test_matrix_condition' || p.record_kind === 'planned_investigation' || p.source === 'psi_kb_metadata') {
      kbInvs.add(p.investigation_id);
      if (p.is_planned_no_data) plannedInvs.add(p.investigation_id);
      else kbExecInvs.add(p.investigation_id);
    }
    if (p.source === 'ntrs') ntrsSeries.add(p.investigation_id);
  }
  for (const r of runs) {
    if (r.psi_id || r.acronym) csvInvKeys.add(r.psi_id || r.acronym);
  }

  const uniqueRunSigs = new Set(
    runs.map((r) =>
      [r.investigation_id, r.fuel, r.oxygen_pct, r.pressure_atm, r.airflow_cm_s, r.outcome, r.burn_time_s, r.heat_release_w, r.note].join('|'),
    ),
  ).size;

  const missingP = runs.filter((r) => r.pressure_atm === null).length;
  const missingO2 = runs.filter((r) => r.oxygen_pct === null).length;
  const missingBoth = runs.filter((r) => r.oxygen_pct === null && r.pressure_atm === null).length;

  return {
    ...baseCoverage,
    total_investigations_indexed: invIds.size,
    kb_investigations_count: points.length ? kbInvs.size : 0,
    kb_executed_investigations_count: points.length ? kbExecInvs.size : 0,
    planned_investigations_count: points.length ? plannedInvs.size : 0,
    ntrs_series_count: points.length ? ntrsSeries.size : 0,
    csv_investigation_keys_count: csvInvKeys.size,
    total_campaigns_indexed: campaigns.size,
    total_test_matrix_conditions: matrix.length + planned.length,
    executed_test_matrix_conditions: matrix.length,
    planned_test_matrix_conditions: planned.length,
    total_individual_runs: runs.length,
    psi_csv_runs_count: runs.filter((r) => r.source === 'psi').length,
    ntrs_report_runs_count: runs.filter((r) => r.source === 'ntrs').length,
    replicate_runs_count: runs.filter((r) => r.is_replicate_run).length,
    unique_run_signatures_count: uniqueRunSigs,
    runs_with_oxygen: o2Vals.length,
    runs_with_pressure: pVals.length,
    runs_with_both_o2_and_pressure: runs.filter((r) => r.oxygen_pct !== null && r.pressure_atm !== null).length,
    runs_missing_pressure: missingP,
    runs_missing_oxygen: missingO2,
    runs_missing_both_axes: missingBoth,
    plottable_missing_pressure: missingP - missingBoth,
    plottable_missing_oxygen: missingO2 - missingBoth,
    runs_with_gravity: runs.filter((r) => r.gravity_g !== null || r.gravity === 'SIMULATED_PARTIAL').length,
    runs_with_material: runs.filter((r) => Boolean(r.fuel && r.fuel.trim() && r.fuel !== 'Unspecified')).length,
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

function deterministicManifestIdLocal(seed: string): string {
  // Pure synchronous 64-bit FNV-1a dual-lane deterministic digest for browser & Node offline parity
  let h1 = 0x811c9dc5;
  let h2 = 0xcbf29ce4;
  for (let i = 0; i < seed.length; i++) {
    const c = seed.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
  }
  return `MANIFEST-${h1.toString(16).padStart(8, '0').toUpperCase()}${h2.toString(16).padStart(8, '0').toUpperCase()}`;
}

export function generateEvidenceCsvReport(
  analysis: EvidenceAnalysisResult,
  exportMode: 'matched' | 'all_filtered' = 'matched',
  filteredRecords: EvidenceRecord[] = [],
  coverage?: CoverageAnalytics,
): string {
  const rowsToExport: EvidenceRecord[] =
    exportMode === 'all_filtered' && filteredRecords.length > 0
      ? filteredRecords
      : [...analysis.matching_executed, ...analysis.matching_matrix_conditions, ...analysis.matching_planned];

  const generatedAt = new Date().toISOString();
  const baseCov = coverage || SNAPSHOT.coverage_analytics;
  const dsVer = baseCov.dataset_version || 'pyros-sde-3.0.0';
  const simVer = baseCov.simulation_engine_version || PHYSICS_ENGINE_VERSION;
  const shaFull = baseCov.csv_sha256 || SNAPSHOT.dataset_identity?.sha256_full || 'unknown';
  const manifestId = deterministicManifestIdLocal(
    [
      shaFull,
      dsVer,
      simVer,
      analysis.target.o2_pct,
      analysis.target.pressure_atm,
      analysis.target.gravity_g,
      analysis.verdict.reconciliation.primary_sum_check,
    ].join('|'),
  );

  const header = [
    'record_id',
    'record_kind',
    'reconciliation_bucket',
    'axis_completeness',
    'dataset_source',
    'investigation_id',
    'psi_id',
    'acronym',
    'campaign',
    'source_channel',
    'validation_status',
    'gravity_regime',
    'gravity_earth_g',
    'oxygen_pct',
    'pressure_atm',
    'pressure_psi',
    'pressure_kpa',
    'po2_psi',
    'diluent_gas',
    'airflow_cm_s',
    'fuel_material',
    'fuel_state',
    'sample_geometry',
    'outcome_reported',
    'burn_time_s',
    'heat_release_w',
    'temperature_k',
    'missing_fields',
    'citation_ids',
    'source_url',
    'scenario_target_o2_pct',
    'scenario_target_atm',
    'scenario_classification',
    'dataset_version',
    'simulation_engine_version',
    'csv_sha256_short',
    'report_manifest_id',
    'generated_at_utc',
  ];

  const cell = (val: unknown, plannedNa = false): string | number => {
    if (plannedNa && (val === null || val === undefined || String(val).trim() === '')) return 'NOT_APPLICABLE';
    if (val === null || val === undefined || String(val).trim() === '') return 'NOT_REPORTED';
    return val as string | number;
  };

  const lines: string[] = [header.join(',')];
  for (const r of rowsToExport) {
    const isPlanned = Boolean(r.is_planned_no_data);
    const po2Missing = r.oxygen_pct === null || r.pressure_atm === null;
    lines.push(
      [
        r.record_id,
        r.record_kind,
        r.primary_category || (isPlanned ? 'planned_no_data' : 'pool'),
        r.axis_completeness || (r.oxygen_pct !== null && r.pressure_atm !== null ? 'both_axes' : 'partial'),
        r.dataset_source,
        r.investigation_id,
        r.psi_id || 'NOT_REPORTED',
        r.acronym,
        r.campaign,
        r.source,
        r.validation_status,
        r.gravity,
        cell(r.gravity_g),
        cell(r.oxygen_pct),
        cell(r.pressure_atm),
        cell(r.pressure_psi),
        cell(r.pressure_kpa),
        po2Missing && r.po2_psi === null ? 'NOT_APPLICABLE' : cell(r.po2_psi),
        cell(r.diluent),
        cell(r.airflow_cm_s),
        cell(r.fuel),
        cell(r.fuel_state),
        cell(r.sample_geometry),
        cell(r.outcome, isPlanned),
        cell(r.burn_time_s, isPlanned),
        cell(r.heat_release_w, isPlanned),
        cell(r.temperature_k, isPlanned),
        (r.missing_fields || []).join('; ') || 'NONE',
        (r.citation_ids || []).join(';') || 'NOT_REPORTED',
        r.source_url,
        analysis.target.o2_pct,
        analysis.target.pressure_atm,
        analysis.verdict.classification,
        dsVer,
        simVer,
        shaFull.slice(0, 16),
        manifestId,
        generatedAt,
      ]
        .map(csvEscape)
        .join(','),
    );
  }

  return lines.join('\r\n');
}

export function compareExperimentToSimulationLocal(
  record: EvidenceRecord,
  sim: {
    sim_label: string;
    sim_o2_pct: number;
    sim_pressure_atm: number;
    sim_gravity_g: number;
    sim_material?: string | null;
    sim_geometry?: string | null;
    sim_airflow_cm_s?: number | null;
    sim_boundary_conditions?: string | null;
  },
): ExperimentSimComparisonResult {
  const simPsi = atmToPsi(sim.sim_pressure_atm);
  const simPo2Psi = Number(oxygenPartialPressurePsi(simPsi, sim.sim_o2_pct).toFixed(3));
  const simEnh = Number(oxygenEnhancementFactor(sim.sim_o2_pct, simPsi).toFixed(3));
  const [simLfMmRaw, simRoperConf] = flameHeightScaling(sim.sim_gravity_g, 30.0);
  const simLfMm = Number(simLfMmRaw.toFixed(1));
  const simVConv = Number(naturalConvectionVelocity(sim.sim_gravity_g).toFixed(4));
  const simGrRatio = Number(buoyancyStrength(sim.sim_gravity_g).toFixed(4));
  const simAirflow = sim.sim_airflow_cm_s !== undefined ? sim.sim_airflow_cm_s : null;
  const simQuiescent = simAirflow !== null ? quiescentExtinctionCheck(sim.sim_gravity_g, simAirflow) : null;
  const simPhysicsSpec = buildPhysicsModelsRegistrySpecLocal({
    o2_pct: sim.sim_o2_pct,
    pressure_atm: sim.sim_pressure_atm,
    gravity_g: sim.sim_gravity_g,
    airflow_cm_s: simAirflow,
  });

  const fp = record.field_provenance || {};
  const expO2 = record.oxygen_pct;
  const expAtm = record.pressure_atm;
  const expPo2 = record.po2_psi;
  const expG = record.gravity_g;
  const expGLabel = String(record.gravity || 'UNKNOWN');
  const expAf = record.airflow_cm_s;
  const expFuel = record.fuel;
  const expGeo = record.sample_geometry;
  const expTemp = record.temperature_k;

  const gravityAligned = expG !== null && expG !== undefined && expGLabel !== 'SIMULATED_PARTIAL' && Math.abs(expG - sim.sim_gravity_g) <= 0.03;
  const materialAligned = Boolean(
    expFuel && sim.sim_material && (expFuel.toLowerCase().includes(sim.sim_material.toLowerCase()) || sim.sim_material.toLowerCase().includes(expFuel.toLowerCase())),
  );
  const geometryAligned = Boolean(
    expGeo && sim.sim_geometry && (expGeo.toLowerCase().includes(sim.sim_geometry.toLowerCase()) || sim.sim_geometry.toLowerCase().includes(expGeo.toLowerCase())),
  );
  const airflowAligned = expAf !== null && expAf !== undefined && simAirflow !== null && Math.abs(expAf - simAirflow) <= 2.0;
  const boundaryAligned = false;

  const whatMatches: string[] = [];
  const whatDiffers: string[] = [];
  const missingBlocking: string[] = [];
  if (expO2 === null || expO2 === undefined) missingBlocking.push('Experimental oxygen_pct (NOT_REPORTED)');
  if (expAtm === null || expAtm === undefined) missingBlocking.push('Experimental pressure_atm (NOT_REPORTED)');
  if (expAf === null || expAf === undefined) missingBlocking.push('Experimental airflow_cm_s (NOT_REPORTED)');
  if (simAirflow === null) missingBlocking.push('Simulation target airflow_cm_s (NOT_REPORTED)');
  if (!expGeo) missingBlocking.push('Experimental sample_geometry (NOT_REPORTED)');
  if (!sim.sim_geometry) missingBlocking.push('Simulation sample_geometry (UNSPECIFIED)');
  if (expTemp === null || expTemp === undefined) missingBlocking.push('Experimental initial/flame temperature_k (NOT_REPORTED)');
  missingBlocking.push('Experimental flame_height_mm (NOT_REPORTED as common scalar column across CSV/KB rows)');

  const gateChecks = (
    identity: boolean,
    unitCompat: boolean,
    meaningAlign: boolean,
    enforceContext = false,
  ): { checks: Record<string, boolean>; failed: string[] } => {
    const checks: Record<string, boolean> = {
      quantity_identity: identity,
      unit_compatibility: unitCompat,
      meaning_alignment: meaningAlign,
      gravity_regime: gravityAligned,
      material: materialAligned,
      geometry: geometryAligned,
      airflow: airflowAligned,
      boundary_conditions: boundaryAligned,
    };
    const core = ['quantity_identity', 'unit_compatibility', 'meaning_alignment'].filter((k) => !checks[k]);
    const all = Object.keys(checks).filter((k) => !checks[k]);
    return { checks, failed: enforceContext ? all : core };
  };

  const BLOCKED_MSG = 'NOT DIRECTLY COMPARABLE — RESIDUAL NOT CALCULATED';
  const rows: ExperimentSimComparisonRow[] = [];

  if (expO2 !== null && expO2 !== undefined) {
    const resO2 = Number((expO2 - sim.sim_o2_pct).toFixed(2));
    const g1 = gateChecks(true, true, true);
    rows.push({
      parameter: 'Oxygen Concentration (% O₂)',
      row_kind: 'input_condition',
      unit: '%',
      experimental_value: `${expO2.toFixed(2)}%`,
      experimental_status: fp.oxygen || 'Reported',
      simulation_value: `${sim.sim_o2_pct.toFixed(1)}%`,
      simulation_status: 'Simulation input parameter',
      residual: `${resO2 >= 0 ? '+' : ''}${resO2.toFixed(2)}%`,
      residual_numeric: resO2,
      comparable: true,
      checks: g1.checks,
      failed_checks: g1.failed,
      uncertainty_note: 'Same-unit bulk gas mole fraction comparison; does NOT account for total pressure or diluent.',
    });
    if (Math.abs(resO2) <= 2.0) whatMatches.push(`O2 concentration within +-2.0% (${expO2.toFixed(1)}% exp vs ${sim.sim_o2_pct.toFixed(1)}% sim)`);
    else whatDiffers.push(`O2 concentration differs by ${resO2 >= 0 ? '+' : ''}${resO2.toFixed(2)}% (${expO2.toFixed(1)}% vs ${sim.sim_o2_pct.toFixed(1)}%)`);
  } else {
    const g1 = gateChecks(false, false, false);
    rows.push({
      parameter: 'Oxygen Concentration (% O₂)',
      row_kind: 'input_condition',
      unit: '%',
      experimental_value: 'NOT_REPORTED',
      experimental_status: 'Not reported',
      simulation_value: `${sim.sim_o2_pct.toFixed(1)}%`,
      simulation_status: 'Simulation input parameter',
      residual: BLOCKED_MSG,
      residual_numeric: null,
      comparable: false,
      checks: g1.checks,
      failed_checks: ['quantity_identity', 'unit_compatibility'],
      uncertainty_note: 'Experimental O2 missing; residual blocked.',
    });
  }

  if (expAtm !== null && expAtm !== undefined) {
    const resAtm = Number((expAtm - sim.sim_pressure_atm).toFixed(4));
    const resPsi = Number((atmToPsi(expAtm) - simPsi).toFixed(2));
    const g2 = gateChecks(true, true, true);
    rows.push({
      parameter: 'Total Atmospheric Pressure',
      row_kind: 'input_condition',
      unit: 'atm (psi)',
      experimental_value: `${expAtm.toFixed(3)} atm (${atmToPsi(expAtm).toFixed(1)} psi)`,
      experimental_status: fp.pressure || 'Reported',
      simulation_value: `${sim.sim_pressure_atm.toFixed(3)} atm (${simPsi.toFixed(1)} psi)`,
      simulation_status: 'Simulation input parameter',
      residual: `${resAtm >= 0 ? '+' : ''}${resAtm.toFixed(3)} atm (${resPsi >= 0 ? '+' : ''}${resPsi.toFixed(1)} psi)`,
      residual_numeric: resAtm,
      comparable: true,
      checks: g2.checks,
      failed_checks: g2.failed,
      uncertainty_note: 'Same-unit bulk cabin/chamber pressure input delta.',
    });
    if (Math.abs(resAtm) <= 0.05) whatMatches.push(`Total pressure within +-0.05 atm (${expAtm.toFixed(3)} vs ${sim.sim_pressure_atm.toFixed(3)} atm)`);
    else whatDiffers.push(`Total pressure differs by ${resAtm >= 0 ? '+' : ''}${resAtm.toFixed(3)} atm`);
  } else {
    const g2 = gateChecks(false, false, false);
    rows.push({
      parameter: 'Total Atmospheric Pressure',
      row_kind: 'input_condition',
      unit: 'atm (psi)',
      experimental_value: 'NOT_REPORTED (p n/a)',
      experimental_status: 'Not reported',
      simulation_value: `${sim.sim_pressure_atm.toFixed(3)} atm (${simPsi.toFixed(1)} psi)`,
      simulation_status: 'Simulation input parameter',
      residual: BLOCKED_MSG,
      residual_numeric: null,
      comparable: false,
      checks: g2.checks,
      failed_checks: ['quantity_identity', 'unit_compatibility'],
      uncertainty_note: 'Experimental pressure missing (p n/a); pressure residual undefined.',
    });
  }

  if (expPo2 !== null && expPo2 !== undefined) {
    const resPo2 = Number((expPo2 - simPo2Psi).toFixed(3));
    const g3 = gateChecks(true, true, true);
    rows.push({
      parameter: 'Oxygen Partial Pressure (P_O₂)',
      row_kind: 'derived_thermodynamic_input',
      unit: 'psi',
      experimental_value: `${expPo2.toFixed(3)} psi`,
      experimental_status: fp.po2 || 'Calculated',
      simulation_value: `${simPo2Psi.toFixed(3)} psi`,
      simulation_status: "Calculated (Dalton's Law)",
      residual: `${resPo2 >= 0 ? '+' : ''}${resPo2.toFixed(3)} psi`,
      residual_numeric: resPo2,
      comparable: true,
      checks: g3.checks,
      failed_checks: g3.failed,
      uncertainty_note: 'Dalton identity comparison; matching P_O2 at different total pressure still alters N2 thermal sink.',
    });
  } else {
    const g3 = gateChecks(false, false, false);
    rows.push({
      parameter: 'Oxygen Partial Pressure (P_O₂)',
      row_kind: 'derived_thermodynamic_input',
      unit: 'psi',
      experimental_value: 'NOT_REPORTED (requires O2 & P)',
      experimental_status: 'Not reported',
      simulation_value: `${simPo2Psi.toFixed(3)} psi`,
      simulation_status: "Calculated (Dalton's Law)",
      residual: BLOCKED_MSG,
      residual_numeric: null,
      comparable: false,
      checks: g3.checks,
      failed_checks: ['quantity_identity', 'unit_compatibility'],
      uncertainty_note: 'P_O2 cannot be derived when O2 or P is missing.',
    });
  }

  if (expG !== null && expG !== undefined && expGLabel !== 'SIMULATED_PARTIAL') {
    const resG = Number((expG - sim.sim_gravity_g).toFixed(3));
    const g4 = gateChecks(true, true, true);
    rows.push({
      parameter: 'Gravitational Acceleration',
      row_kind: 'input_condition',
      unit: 'g',
      experimental_value: `${expG.toFixed(3)}g (${expGLabel})`,
      experimental_status: fp.gravity || 'Reported',
      simulation_value: `${sim.sim_gravity_g.toFixed(3)}g`,
      simulation_status: 'Simulation input parameter',
      residual: `${resG >= 0 ? '+' : ''}${resG.toFixed(3)}g`,
      residual_numeric: resG,
      comparable: true,
      checks: g4.checks,
      failed_checks: g4.failed,
      uncertainty_note: Math.abs(resG) > 0.03 ? 'WARNING: Δg != 0 means buoyant convection regimes differ fundamentally.' : 'Direct gravity regime alignment.',
    });
    if (gravityAligned) whatMatches.push(`Gravity regime aligns (${expG.toFixed(3)}g vs ${sim.sim_gravity_g.toFixed(3)}g)`);
    else whatDiffers.push(`Gravity regime differs by ${resG >= 0 ? '+' : ''}${resG.toFixed(3)}g (${expG.toFixed(3)}g vs ${sim.sim_gravity_g.toFixed(3)}g)`);
  } else {
    const g4 = gateChecks(true, false, false);
    rows.push({
      parameter: 'Gravitational Acceleration',
      row_kind: 'input_condition',
      unit: 'g vs E-field',
      experimental_value: `${expGLabel} (E-field ionic wind in 0g)`,
      experimental_status: fp.gravity || 'Reported',
      simulation_value: `${sim.sim_gravity_g.toFixed(3)}g`,
      simulation_status: 'Simulation input parameter',
      residual: BLOCKED_MSG,
      residual_numeric: null,
      comparable: false,
      checks: g4.checks,
      failed_checks: ['unit_compatibility', 'meaning_alignment', 'gravity_regime'],
      uncertainty_note: 'Electric-field ionic wind in ACME E-FIELD is NOT physically equivalent to gravitational buoyancy.',
    });
    whatDiffers.push(`Gravity mechanism non-equivalent: ${expGLabel} E-field ionic wind in 0g vs ${sim.sim_gravity_g.toFixed(3)}g buoyancy`);
  }

  if (expAf !== null && expAf !== undefined && simAirflow !== null) {
    const resAf = Number((expAf - simAirflow).toFixed(2));
    const g5 = gateChecks(true, true, true);
    rows.push({
      parameter: 'Forced Airflow Velocity',
      row_kind: 'input_condition',
      unit: 'cm/s',
      experimental_value: `${expAf.toFixed(2)} cm/s`,
      experimental_status: fp.airflow || 'Reported',
      simulation_value: `${simAirflow.toFixed(2)} cm/s`,
      simulation_status: 'Simulation input parameter',
      residual: `${resAf >= 0 ? '+' : ''}${resAf.toFixed(2)} cm/s`,
      residual_numeric: resAf,
      comparable: true,
      checks: g5.checks,
      failed_checks: g5.failed,
      uncertainty_note: 'Bulk duct/coflow ventilation delta alters oxidizer transport & blowoff.',
    });
    if (airflowAligned) whatMatches.push(`Airflow within +-2.0 cm/s (${expAf.toFixed(1)} vs ${simAirflow.toFixed(1)} cm/s)`);
    else whatDiffers.push(`Airflow differs by ${resAf >= 0 ? '+' : ''}${resAf.toFixed(2)} cm/s`);
  } else {
    const g5 = gateChecks(true, false, false);
    rows.push({
      parameter: 'Forced Airflow Velocity',
      row_kind: 'input_condition',
      unit: 'cm/s',
      experimental_value: expAf !== null && expAf !== undefined ? `${expAf.toFixed(2)} cm/s` : 'NOT_REPORTED',
      experimental_status: fp.airflow || 'Not reported',
      simulation_value: simAirflow !== null ? `${simAirflow.toFixed(2)} cm/s` : 'NOT_REPORTED',
      simulation_status: 'Simulation input parameter',
      residual: BLOCKED_MSG,
      residual_numeric: null,
      comparable: false,
      checks: g5.checks,
      failed_checks: ['unit_compatibility', 'airflow'],
      uncertainty_note: 'Airflow residual skipped because experimental or simulation airflow is unreported (never coerced to 0.0).',
    });
  }

  const g6 = gateChecks(false, false, false, true);
  rows.push({
    parameter: 'Fuel / Material & Sample Geometry',
    row_kind: 'categorical_context',
    unit: 'categorical',
    experimental_value: `${expFuel || 'NOT_REPORTED'} | Geo: ${expGeo || 'NOT_REPORTED'}`,
    experimental_status: fp.fuel || 'Reported',
    simulation_value: `${sim.sim_material || 'Unspecified'} | Geo: ${sim.sim_geometry || 'Reference burner'}`,
    simulation_status: 'Simulation material proxy',
    residual: BLOCKED_MSG,
    residual_numeric: null,
    comparable: false,
    checks: g6.checks,
    failed_checks: g6.failed,
    uncertainty_note: 'Different fuel chemistry and sample thickness invalidate direct numerical subtraction.',
  });
  if (materialAligned) whatMatches.push(`Material aligns (${expFuel} vs ${sim.sim_material})`);
  else whatDiffers.push(`Material mismatch (${expFuel || 'Unspecified'} exp vs ${sim.sim_material || 'Unspecified'} sim)`);

  const obsParts = [
    `Outcome: ${record.outcome || 'NOT_REPORTED'}`,
    record.burn_time_s !== null && record.burn_time_s !== undefined ? `Burn: ${record.burn_time_s}s` : 'Burn: NOT_REPORTED',
    record.heat_release_w !== null && record.heat_release_w !== undefined ? `HRR: ${record.heat_release_w}W` : null,
  ].filter(Boolean);
  const g7 = gateChecks(false, false, false, true);
  rows.push({
    parameter: 'Combustion Response (Observed vs Model Output)',
    row_kind: 'response_validation_gate',
    unit: 'non-equivalent metrics',
    experimental_value: obsParts.join(' · '),
    experimental_status: fp.outcome || 'Measured / Not reported',
    simulation_value: `Enhancement ${simEnh.toFixed(2)}x · Roper L_f ~${simLfMm} mm · V_conv ${simVConv.toFixed(3)} m/s`,
    simulation_status: `Derived simulation estimate (Roper conf ${simRoperConf.toFixed(2)})`,
    residual: BLOCKED_MSG,
    residual_numeric: null,
    comparable: false,
    checks: g7.checks,
    failed_checks: g7.failed,
    uncertainty_note: 'All 8 comparability checks must pass to subtract model predictions from measurements.',
  });

  const checksPassed = Object.keys(g7.checks).filter((k) => g7.checks[k]);
  const checksFailed = Object.keys(g7.checks).filter((k) => !g7.checks[k]);
  const comparableQ = rows.filter((r) => r.comparable).map((r) => r.parameter);
  const nonComparableQ = rows.filter((r) => !r.comparable).map((r) => r.parameter);

  return {
    record_id: record.record_id,
    investigation_acronym: record.acronym,
    simulation_label: sim.sim_label,
    strict_residual_policy:
      'Residuals computed ONLY for comparable same-unit reported parameters; model-vs-experiment combustion response residuals enforce all 8 comparability checks and display NOT DIRECTLY COMPARABLE — RESIDUAL NOT CALCULATED when invalid.',
    experimental_evidence: {
      is_experimental: !(record as any).is_simulation_only && !record.is_planned_no_data,
      is_planned_no_data: Boolean(record.is_planned_no_data),
      record_id: record.record_id,
      record_kind: record.record_kind,
      investigation_acronym: record.acronym,
      psi_id: record.psi_id,
      validation_status: record.validation_status,
      source_url: record.source_url,
      citation_ids: record.citation_ids || [],
      reported_inputs: {
        o2_pct: expO2,
        pressure_atm: expAtm,
        pressure_psi: record.pressure_psi,
        po2_psi: expPo2,
        diluent: record.diluent,
        gravity: expGLabel,
        gravity_g: expG,
        airflow_cm_s: expAf,
        fuel: expFuel,
        sample_geometry: expGeo,
        temperature_k: expTemp,
      },
      observed_metrics: {
        outcome: record.outcome,
        burn_time_s: record.burn_time_s,
        heat_release_w: record.heat_release_w,
        ignition_condition: record.ignition_condition,
      },
      field_provenance: fp,
    },
    pyros_simulation: {
      is_simulation_or_theory: true,
      is_experimental: false,
      simulation_label: sim.sim_label,
      physics_engine_version: PHYSICS_ENGINE_VERSION,
      inputs: {
        o2_pct: sim.sim_o2_pct,
        pressure_atm: sim.sim_pressure_atm,
        pressure_psi: Number(simPsi.toFixed(2)),
        po2_psi: simPo2Psi,
        gravity_g: sim.sim_gravity_g,
        material: sim.sim_material ?? null,
        geometry: sim.sim_geometry ?? null,
        airflow_cm_s: simAirflow,
        boundary_conditions: sim.sim_boundary_conditions || 'Open cabin quiescent/forced flow screening proxy',
      },
      derived_outputs: {
        po2_psi: simPo2Psi,
        oxygen_enhancement_factor: simEnh,
        roper_flame_height_mm: simLfMm,
        roper_confidence: Number(simRoperConf.toFixed(3)),
        roper_confidence_label: roperConfidenceLabelLocal(simRoperConf, sim.sim_gravity_g),
        natural_convection_velocity_m_s: simVConv,
        buoyancy_grashof_ratio: simGrRatio,
        quiescent_extinction: simQuiescent,
      },
      physics_models: simPhysicsSpec,
    },
    residual_gate: {
      overall_response_comparable: false,
      status_banner: BLOCKED_MSG,
      checks: g7.checks,
      checks_passed: checksPassed,
      checks_failed: checksFailed,
    },
    explanation: {
      what_matches: whatMatches,
      what_differs: whatDiffers,
      comparable_quantities: comparableQ,
      non_comparable_quantities: nonComparableQ,
      missing_inputs_blocking_comparison: missingBlocking,
      applicability_assessment:
        gravityAligned && materialAligned && expO2 !== null && expAtm !== null
          ? `Input atmosphere/gravity conditions align closely with ${record.acronym}, but combustion response residual remains NOT CALCULATED because ${checksFailed.length} comparability gate checks failed (${checksFailed.join(', ')}).`
          : `Experimental record (${record.acronym}) serves only as partial/proxy context for the Pyros simulation: output residuals are blocked (${checksFailed.length}/8 gate checks failed: ${checksFailed.join(', ')}).`,
    },
    rows,
    mismatches_summary: rows.filter((r) => r.comparable && r.residual_numeric !== null && r.residual_numeric !== 0).map((r) => r.parameter),
  };
}

export function buildReproducibleReportObjectLocal(
  analysis: EvidenceAnalysisResult,
  coverage: CoverageAnalytics,
  dataSourceStatus = 'offline_snapshot',
): Record<string, any> {
  const ts = new Date().toISOString();
  const shaFull = coverage.csv_sha256 || SNAPSHOT.dataset_identity?.sha256_full || 'unknown';
  const dsVer = coverage.dataset_version || `pyros-sde-3.0.0-${shaFull.slice(0, 12)}`;
  const schemaVer = coverage.engine_schema_version || SNAPSHOT.dataset_identity?.engine_schema_version || '3.0.0';
  const normVer = coverage.normalization_version || SNAPSHOT.dataset_identity?.normalization_version || 'norm-3.0.0';
  const physVer = analysis.derived_physics_estimate.physics_engine_version || coverage.simulation_engine_version || PHYSICS_ENGINE_VERSION;
  const manifestId = deterministicManifestIdLocal(
    [
      shaFull,
      dsVer,
      schemaVer,
      normVer,
      physVer,
      analysis.target.o2_pct,
      analysis.target.pressure_atm,
      analysis.target.gravity_g,
      analysis.verdict.reconciliation.primary_sum_check,
      analysis.matching_executed.length,
    ].join('|'),
  );

  const seenUrls = new Set<string>();
  const citations: Array<{ investigation: string; reference: string; url: string; citation_ids: string[] }> = [];
  const seenCids = new Set<string>();
  const citationsRegEntries: CitationRegistryEntry[] = [];
  const regMap = getMergedCitationsRegistry(SNAPSHOT.citations_registry);

  for (const r of [
    ...analysis.matching_executed,
    ...analysis.matching_matrix_conditions,
    ...analysis.matching_planned,
    ...analysis.nearest_executed.slice(0, 6),
  ]) {
    for (const cid of r.citation_ids || []) {
      if (!seenCids.has(cid) && regMap[cid]) {
        seenCids.add(cid);
        citationsRegEntries.push(regMap[cid]);
      }
    }
    if (r.source_url && !seenUrls.has(r.source_url)) {
      seenUrls.add(r.source_url);
      citations.push({
        investigation: r.acronym,
        reference: r.doi_or_report_id || r.source_reference,
        url: r.source_url,
        citation_ids: r.citation_ids || [],
      });
    }
  }
  for (const m of analysis.physics_models.models || []) {
    for (const cid of m.citation_ids || []) {
      if (!seenCids.has(cid) && regMap[cid]) {
        seenCids.add(cid);
        citationsRegEntries.push(regMap[cid]);
      }
    }
  }

  const reportManifest = {
    report_manifest_id: manifestId,
    report_schema: 'pyros-evidence-report-v3.0',
    generated_at_utc: ts,
    data_source_status: dataSourceStatus,
    dataset_identity: {
      original_filename: SNAPSHOT.dataset_identity?.original_filename || 'test_data.csv',
      sha256_full: shaFull,
      csv_sha256_short: shaFull.slice(0, 16),
      dataset_version: dsVer,
      engine_schema_version: schemaVer,
      normalization_version: normVer,
      stable_identity_hash: SNAPSHOT.dataset_identity?.stable_identity_hash,
    },
    physics_engine_version: physVer,
    scenario_configuration: analysis.target,
    filtered_pool_counts: analysis.filtered_pool_counts,
    counts_snapshot: {
      primary_sum_check: analysis.verdict.reconciliation.primary_sum_check,
      exact_matches_count: analysis.verdict.reconciliation.exact_matches_count,
      close_matches_count: analysis.verdict.reconciliation.close_matches_count,
      o2_only_matches_count: analysis.verdict.reconciliation.o2_only_matches_count,
      pressure_only_matches_count: analysis.verdict.reconciliation.pressure_only_matches_count,
      missing_both_axes_count: analysis.verdict.reconciliation.missing_both_axes_count,
      outside_window_count: analysis.verdict.reconciliation.outside_window_count,
      matching_matrix_conditions_count: analysis.matching_matrix_conditions.length,
      matching_planned_missions_count: analysis.matching_planned.length,
    },
    counting_rules: coverage.counting_rules,
  };

  return {
    report_schema: 'pyros-evidence-report-v3.0',
    report_manifest: reportManifest,
    report_manifest_id: manifestId,
    generated_at_utc: ts,
    dataset_identity: reportManifest.dataset_identity,
    dataset_version: dsVer,
    csv_sha256: shaFull,
    simulation_engine_version: physVer,
    scenario_configuration: analysis.target,
    evidence_classification: analysis.verdict,
    reconciliation_summary: analysis.verdict.reconciliation,
    model_equations_and_assumptions: analysis.physics_models,
    parameter_sensitivity: analysis.parameter_sensitivity,
    gap_analysis_and_proposals: analysis.gap_analysis,
    coverage_matrix: analysis.coverage_matrix || analysis.gap_analysis.coverage_matrix,
    hypothetical_proposals: analysis.gap_analysis.hypothetical_proposals,
    matched_experimental_records: analysis.matching_executed,
    matching_matrix_conditions: analysis.matching_matrix_conditions,
    matching_planned_missions: analysis.matching_planned,
    source_citations: citations,
    citations_registry_entries: citationsRegEntries,
    official_nasa_resources: NASA_OFFICIAL_RESOURCES,
    std_6001b_divergence_matrix: NASA_STD_6001B_DIVERGENCE_MATRIX,
    non_experiment_disclosures: [
      'Derived physics outputs are model-derived screening calculations, NOT experimental NASA test measurements.',
      'Planned lunar investigations (LUCI, FM2) contain 0 flight data and are excluded from executed run counts.',
      "Hypothetical research proposals are labeled 'HYPOTHETICAL RESEARCH PROPOSAL — NOT AN APPROVED NASA EXPERIMENT'.",
      'Matching bulk % O2 and total pressure never establishes material/gravity fire-safety equivalence or NASA-STD-6001 compliance.',
    ],
    known_limitations: analysis.verdict.limitations,
  };
}

export function generateReproducibleJsonReport(
  analysis: EvidenceAnalysisResult,
  coverage: CoverageAnalytics,
  dataSourceStatus = 'offline_snapshot',
): string {
  return JSON.stringify(buildReproducibleReportObjectLocal(analysis, coverage, dataSourceStatus), null, 2);
}

export function generateReproducibleMarkdownReport(
  analysis: EvidenceAnalysisResult,
  coverage: CoverageAnalytics,
  dataSourceStatus = 'offline_snapshot',
): string {
  const report = buildReproducibleReportObjectLocal(analysis, coverage, dataSourceStatus);
  const rec = analysis.verdict.reconciliation;
  const ds = report.dataset_identity;
  const lines: string[] = [
    `# Project Pyros — Reproducible Scientific Evidence Report (${report.report_schema})`,
    '',
    '## 1. Report Manifest & Dataset Provenance',
    `- **Manifest ID:** \`${report.report_manifest_id}\``,
    `- **Generated (UTC):** \`${report.generated_at_utc}\``,
    `- **Data Source Status:** \`${dataSourceStatus}\``,
    `- **Source Filename:** \`${ds.original_filename}\``,
    `- **CSV SHA-256 (64-char):** \`${report.csv_sha256}\``,
    `- **Dataset Version:** \`${report.dataset_version}\` | **Schema:** \`${ds.engine_schema_version}\` | **Normalization:** \`${ds.normalization_version}\``,
    `- **Physics Engine Version:** \`${report.simulation_engine_version}\``,
    '',
    '## 2. Target Habitat / Scenario Specification',
    `- **Preset:** ${analysis.target.preset_label || 'Custom Scenario'} (\`${analysis.target.preset_id || 'custom'}\`)`,
    `- **Atmosphere:** ${analysis.target.o2_pct.toFixed(1)}% O2 at ${analysis.target.pressure_atm.toFixed(3)} atm (${analysis.target.pressure_psi.toFixed(1)} psi / ${analysis.target.pressure_kpa.toFixed(1)} kPa); P_O2 = ${analysis.target.po2_psi} psi`,
    `- **Gravity / Airflow / Material:** ${analysis.target.gravity_g.toFixed(3)}g | airflow=${analysis.target.airflow_cm_s ?? 'NOT_REPORTED'} cm/s | material=${analysis.target.material || 'UNSPECIFIED'}`,
    '',
    '## 3. Experimental Reconciliation & Verdict',
    `- **Classification:** **${analysis.verdict.classification}** — ${analysis.verdict.summary}`,
    `- **Mutually Exclusive 6-Bucket Partition (sum=${rec.primary_sum_check} / pool=${rec.total_pool_runs}):** Exact=${rec.exact_matches_count}, Close=${rec.close_matches_count}, O2-only=${rec.o2_only_matches_count}, Pressure-only=${rec.pressure_only_matches_count}, Missing-both=${rec.missing_both_axes_count}, Outside=${rec.outside_window_count}`,
    `- **Matrix & Planned (Kept Separate):** ${analysis.verdict.test_conditions_in_box_count} KB matrix conditions | ${analysis.verdict.planned_in_box_count} planned missions (0 flight data)`,
    '',
    '## 4. Physics Models & Uncertainty Disclosure (Derived Estimates Only)',
    `> ${analysis.physics_models.disclaimer}`,
    '',
    '| Model ID | Equation | Computed Value | Applicability Classification | Uncertainty |',
    '| --- | --- | --- | --- | --- |',
  ];

  for (const m of analysis.physics_models.models) {
    const valTxt = m.output.value !== null ? `${m.output.value} ${m.output.unit}` : `UNAVAILABLE (${m.output.availability || 'missing_input'})`;
    lines.push(
      `| \`${m.id}\` | \`${m.equation}\` | ${valTxt} | \`${m.applicability_classification || 'N/A'}\` | \`${m.uncertainty?.overall_confidence || 'N/A'}\` |`,
    );
  }

  lines.push('', '## 5. Multi-Parameter Evidence Gap Analysis (10 Dimensions)');
  lines.push(`- **Partial Gravity Gap:** ${analysis.gap_analysis.partial_gravity_gap_statement}`, '');
  for (const d of analysis.gap_analysis.dimensions) {
    lines.push(`- **${d.parameter}** (${d.status}, ${d.count}): ${d.detail}`);
  }

  lines.push('', '## 6. Research Coverage Matrix');
  for (const c of report.coverage_matrix?.cells || []) {
    lines.push(
      `- **${c.label}** [\`${c.coverage_status}\`]: runs=${c.executed_runs_count}, matrix=${c.matrix_conditions_count}, proxy=${c.proxy_o2p_runs_count}, planned=${c.planned_conditions_count}, sim=${c.simulation_conditions_count}`,
    );
  }

  lines.push('', '## 7. Hypothetical Research Proposals (NOT Approved NASA Experiments)');
  for (const prop of analysis.gap_analysis.hypothetical_proposals) {
    lines.push(
      `- **${prop.proposal_id}** [\`${prop.proposal_badge}\`]: ${prop.title || prop.research_gap} — O2=${prop.proposed_parameters.o2_pct}%, P=${prop.proposed_parameters.pressure_psi} psi, g=${prop.proposed_parameters.gravity_g}g.`,
    );
  }

  lines.push('', '## 8. Limitations & Citations');
  for (const l of analysis.verdict.limitations) lines.push(`- ${l}`);
  for (const cit of report.citations_registry_entries || []) {
    lines.push(
      `- \`${cit.citation_id}\` [${cit.source_tier}, ${cit.verification_status}]: ${cit.document_identifier} — ${cit.title} (${cit.canonical_url})`,
    );
  }

  lines.push('', '## 9. Verified Official NASA Resources Used (11 Challenge Sources)');
  for (const src of NASA_OFFICIAL_RESOURCES) {
    lines.push(
      `- **${String(src.source_number).padStart(2, '0')}. ${src.short_label}** (${src.document_identifier}): ${src.canonical_url} — ${src.used_for_in_pyros}`,
    );
  }

  return lines.join('\n') + '\n';
}
