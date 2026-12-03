/**
 * Canonical Physics Model Registry & Transparent Uncertainty Disclosure (TypeScript Parity).
 * Mirrors backend/src/data/physics_registry.py & backend/src/data/citations.py.
 */

export const PHYSICS_ENGINE_VERSION = 'pyros-physics-2.0.0';
export const ATM_TO_PSI = 14.696;
export const ATM_TO_KPA = 101.325;
export const PSI_TO_KPA = 6.894757;
export const ENHANCEMENT_REF_PO2_PSI = 3.087;

export type ApplicabilityClassification =
  | 'validated_in_regime'
  | 'reduced_order_scaling'
  | 'semi_empirical_approximation'
  | 'extrapolated_beyond_training_data'
  | 'requires_scientific_review'
  | 'not_validated';

export const APPLICABILITY_CLASSIFICATIONS: ApplicabilityClassification[] = [
  'validated_in_regime',
  'reduced_order_scaling',
  'semi_empirical_approximation',
  'extrapolated_beyond_training_data',
  'requires_scientific_review',
  'not_validated',
];

export const APPLICABILITY_LABELS: Record<ApplicabilityClassification, string> = {
  validated_in_regime: 'Validated in regime',
  reduced_order_scaling: 'Reduced-order scaling',
  semi_empirical_approximation: 'Semi-empirical approximation',
  extrapolated_beyond_training_data: 'Extrapolated beyond training data',
  requires_scientific_review: 'Requires scientific review',
  not_validated: 'Not validated / Missing required input',
};

export interface CitationRegistryEntry {
  citation_id: string;
  title: string;
  author_or_organization: string;
  publication_date: string;
  document_identifier: string;
  canonical_url: string;
  relevant_section_or_page: string;
  supported_claim: string;
  source_tier: 'primary_experimental' | 'secondary_summary' | 'theoretical_reference' | 'standard_reference' | string;
  verification_status: 'verified_url_in_archive' | 'requires_bibliographic_verification' | string;
}

export interface ModelUncertaintyBreakdown {
  measurement_uncertainty: string;
  parameter_uncertainty: string;
  model_form_uncertainty: string;
  regime_extrapolation_uncertainty: string;
  missing_data_uncertainty: string;
  overall_confidence: string;
  baseline_value_computed: number | null;
}

export interface PhysicsModelSpecItem {
  id: string;
  model_id: string;
  name: string;
  is_derived_estimate: boolean;
  is_simulation_or_theory?: boolean;
  engine_version?: string;
  equation: string;
  equation_latex?: string;
  substitution_trace?: string;
  inputs: { symbol: string; value: number | string | null; unit: string; alt?: string }[];
  output: { value: number | string | null; unit: string; secondary: string; availability?: string };
  theoretical_basis: string;
  source_basis?: string;
  citation_ids?: string[];
  assumptions: string[];
  limitations?: string[];
  applicability_limits: string[];
  valid_domain?: Record<string, string>;
  applicability_classification?: ApplicabilityClassification;
  applicability_label?: string;
  applicability_conditions_met?: string[];
  applicability_warnings?: string[];
  uncertainty?: ModelUncertaintyBreakdown;
  sensitivity_note: string;
}

export interface PhysicsModelsSpec {
  is_derived_estimate: boolean;
  engine_version: string;
  models_count?: number;
  applicability_classifications?: ApplicabilityClassification[];
  disclaimer: string;
  models: PhysicsModelSpecItem[];
}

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

export function oxygenPartialPressurePsi(pressurePsi: number, o2Pct: number): number {
  return Math.max(0, pressurePsi) * (Math.max(0, o2Pct) / 100);
}

export function oxygenEnhancementFactor(
  o2Pct: number,
  pressurePsi: number = 14.7,
  baselineO2: number = 21.0,
  baselinePressurePsi: number = 14.7
): number {
  const po2Base = baselinePressurePsi * (baselineO2 / 100);
  if (po2Base <= 0) return 1.0;
  const po2Actual = oxygenPartialPressurePsi(pressurePsi, o2Pct);
  return Math.pow(po2Actual / po2Base, 1.4);
}

export function flameHeightScaling(gravityG: number, earthFlameHeightMm: number = 30.0): [number, number] {
  if (gravityG <= 0) {
    return [Number((earthFlameHeightMm * 2.5).toFixed(2)), 0.4];
  }
  const factor = Math.min(3.0, Math.max(1.0, Math.pow(Math.max(0.01, gravityG), -0.25)));
  const conf = gravityG >= 0.8 ? 0.85 : gravityG >= 0.3 ? 0.7 : 0.45;
  return [Number((earthFlameHeightMm * factor).toFixed(2)), conf];
}

export function naturalConvectionVelocity(gravityG: number, deltaTK: number = 500.0, lengthScaleM: number = 0.05): number {
  return Math.sqrt(Math.max(0, gravityG * 9.81 * (1 / 800) * deltaTK * lengthScaleM));
}

export function buoyancyStrength(gravityG: number): number {
  return Math.max(0, gravityG);
}

export function quiescentExtinctionCheck(gravityG: number, flowVelocityCmS: number) {
  const isQ = gravityG < 0.01 && flowVelocityCmS < 0.5;
  return {
    quiescent_regime: isQ,
    buoyancy_absent: gravityG < 0.01,
    extinction_risk: isQ ? 'HIGH_SELF_EXTINGUISHING' : 'STABLE_PROPAGATION',
    guidance: isQ
      ? 'Flames in zero-gravity will self-extinguish due to oxygen starvation unless forced ventilation (> 0.5 cm/s) supplies fresh oxidizer.'
      : 'Convective or forced flow sustains oxidizer transport to the flame zone.',
  };
}

export function roperConfidenceLabelLocal(roperConf: number, gravityG: number): string {
  if (gravityG <= 0) return 'Unvalidated 0g buoyant correlation (2.5x heuristic fallback)';
  if (gravityG < 0.9) return 'Low / uncalibrated partial-g extrapolation (0 NASA flight validations)';
  if (roperConf >= 0.8) return 'Heuristic 1g buoyant Roper scaling';
  return 'Heuristic reduced-gravity Roper scaling';
}

const MODEL_META: Record<
  string,
  {
    name: string;
    equation: string;
    equation_latex: string;
    source_basis: string;
    citation_ids: string[];
    assumptions: string[];
    limitations: string[];
    valid_domain: Record<string, string>;
  }
> = {
  dalton_po2: {
    name: 'Dalton Partial Pressure of Oxygen',
    equation: 'P_O2 = P_total * (X_O2 / 100)',
    equation_latex: 'P_{O_2} = P_{total} \\cdot (X_{O_2} / 100)',
    source_basis: "Dalton's Law of Partial Pressures for ideal bulk gas mixtures.",
    citation_ids: ['theory_dalton', 'std_nasa_6001'],
    assumptions: [
      'Well-mixed homogeneous bulk cabin gas',
      'Ideal gas compressibility (Z ~ 1.0) at habitat temperatures (~295 K)',
    ],
    limitations: [
      'Does not resolve local oxidizer boundary-layer depletion or pyrolysis gas dilution at the flame front.',
      'Omits diluent heat capacity differences (e.g., He or CO2 vs N2) at identical P_O2.',
    ],
    valid_domain: {
      pressure_psi: 'P_total > 0 psi (ideal gas regime)',
      o2_pct: '0% <= X_O2 <= 100%',
      gravity_g: 'Gravity-independent thermodynamic identity',
    },
  },
  oxygen_enhancement: {
    name: 'Oxygen Flammability Enhancement Index',
    equation: 'E = (P_O2 / P_O2_ref)^1.4, P_O2_ref = 14.7 * 0.21 = 3.087 psi',
    equation_latex: 'E = (P_{O_2} / 3.087)^{1.4}',
    source_basis: 'Semi-empirical P_O2 flammability screening power law (CombustionPhysics.oxygen_enhancement_factor).',
    citation_ids: ['theory_ronney_1998', 'std_nasa_6001'],
    assumptions: [
      'Fixed power-law exponent 1.4 relative to Earth normoxic 21% O2 / 14.7 psi air',
      'Material-agnostic bulk screening indicator only',
    ],
    limitations: [
      'Material-agnostic index: cannot predict material-specific LOI or NASA-STD-6001 pass/fail.',
      'Non-monotonic mole-fraction effect: at reduced total pressure (e.g. 8.2 psi / 34% O2 Moon Base -> P_O2 = 2.788 psi, E = 0.867x), reduced N2 heat capacity raises flame temperature and accelerates spread even when E < 1.0x.',
      'Breaks down for non-nitrogen diluents (He, CO2) or high-pressure soot regimes.',
    ],
    valid_domain: {
      pressure_psi: '5.0 <= P_total <= 30.0 psi cabin screening range',
      o2_pct: '15% <= X_O2 <= 45% air/N2',
    },
  },
  roper_flame_height: {
    name: 'Roper Buoyant Diffusion Flame Scaling',
    equation: 'L_f(g) = L_f,1g * min(3.0, max(1.0, max(0.01, g)^-0.25))  [for g <= 0: L_f = 2.5 * L_f,1g]',
    equation_latex: 'L_f(g) = L_{f,1g} \\cdot \\min(3.0, \\max(1.0, \\max(0.01, g)^{-0.25}))',
    source_basis: 'Roper (1977) buoyant laminar diffusion flame correlation.',
    citation_ids: ['theory_roper_1977', 'cit_cldflame', 'cit_flamedesign'],
    assumptions: [
      'Steady laminar buoyancy-dominated circular/slot diffusion flame',
      'Reference baseline L_f,1g = 30.0 mm constant across laboratory burners',
      'Heuristic g <= 0 clamp of 2.5x applied when buoyant acceleration vanishes',
    ],
    limitations: [
      'Zero partial-gravity (0.165g lunar or 0.38g Mars) flight validation runs exist in Pyros; LUCI and FM2 remain planned.',
      'Breaks down in 0g microgravity (2.5x is an engineering cap, not buoyant Roper theory).',
      'Does not apply to forced-convection crossflows above ~10 cm/s or solid surface flame spread.',
    ],
    valid_domain: {
      gravity_g: '0.05g <= g <= 1.0g buoyant laminar; unvalidated in 0g and uncalibrated in partial-g',
      airflow_cm_s: '< 10 cm/s',
    },
  },
  natural_convection: {
    name: 'Buoyant Natural Convection Velocity Scale',
    equation: 'V_conv = sqrt(max(0, g * 9.81 * (1/800) * dT * L))',
    equation_latex: 'V_{conv} = \\sqrt{\\max(0, g \\cdot 9.81 \\cdot \\beta \\cdot \\Delta T \\cdot L)}',
    source_basis: 'Order-of-magnitude Grashof/Boussinesq buoyant plume velocity scale.',
    citation_ids: ['theory_grashof_convection', 'cit_bass', 'cit_sflame'],
    assumptions: [
      'Fixed effective thermal expansion coefficient beta = 1/800 K^-1 (~film temperature 800 K)',
      'Characteristic temperature rise dT = 500 K and characteristic flame/sample length L = 0.05 m',
    ],
    limitations: [
      'Excludes forced HVAC/ECLSS ventilation airflow and radiative cooling losses.',
      'Does not treat ACME E-FIELD Flames electric-field ionic wind as equivalent to gravitational buoyancy.',
      'No partial-gravity NASA flight measurements validate partial-g V_conv magnitudes in this archive.',
    ],
    valid_domain: {
      gravity_g: 'Order-of-magnitude scale across 0 <= g <= 1.0g',
      length_scale_m: '0.05 m nominal sample size',
    },
  },
  buoyancy_grashof_ratio: {
    name: 'Iso-Pressure Buoyancy / Grashof Gravity Ratio',
    equation: 'Gr_g / Gr_1g = max(0, g) / 1.0  (constant rho, dT, L, nu; full P-dependence ~ g * (P / 14.7)^2)',
    equation_latex: 'Gr_g / Gr_{1g} = g / 1.0',
    source_basis: 'Buoyancy body-force ratio relative to 1g Earth contrasting fixed-density vs ideal-gas pressure Grashof scaling.',
    citation_ids: ['theory_grashof_convection', 'theory_ronney_1998'],
    assumptions: [
      'One-parameter ratio varies gravity g while holding rho, beta, dT, L, nu fixed',
      'Ideal-gas Grashof pressure correction uses rho proportional to P',
    ],
    limitations: [
      'Fixed-property Gr_g/Gr_1g ignores the (P/14.7)^2 density factor that reduces Grashof buoyancy at hypobaric Moon Base (8.2 psi -> 0.31x density squared).',
      'Reduced-order dimensionless proxy only.',
    ],
    valid_domain: {
      pressure_psi: 'Near 14.7 psi; requires review when P deviates > 2.5 psi from 14.7 psi',
      gravity_g: '0 <= g <= 2.0g',
    },
  },
  quiescent_extinction: {
    name: 'Quiescent Microgravity Radiative Extinction Check',
    equation: 'is_quiescent = (g < 0.01) AND (u_airflow < 0.5 cm/s)  [blocked if u_airflow is null]',
    equation_latex: 'Quiescent \\iff (g < 0.01) \\land (u_{flow} < 0.5\\ cm/s)',
    source_basis: 'Empirical low-flow microgravity flame extinction / oxygen-transport threshold.',
    citation_ids: ['cit_bass', 'cit_flex', 'cit_flamedesign', 'theory_ronney_1998'],
    assumptions: [
      'Requires BOTH gravity g < 0.01 Earth-g AND measured/specified bulk flow < 0.5 cm/s',
      'Unreported airflow MUST NOT be coerced to 0.0 cm/s',
    ],
    limitations: [
      'When airflow velocity is unreported (null), this model is NOT VALIDATED and produces no binary quiescent verdict.',
      'Ignores crew movement wakes, thruster impulses, and AC electric-field ionic convection.',
    ],
    valid_domain: {
      gravity_g: 'Governing regime: g < 0.01g microgravity',
      flow_velocity_cm_s: 'Requires explicit non-null bulk airflow measurement (cm/s)',
    },
  },
};

export function classifyModelApplicabilityLocal(
  modelId: string,
  params: {
    gravity_g: number;
    o2_pct: number;
    pressure_psi: number;
    flow_velocity_cm_s?: number | null;
    has_experimental_partial_g_data?: boolean;
  }
): { classification: ApplicabilityClassification; met: string[]; warnings: string[] } {
  const { gravity_g, o2_pct, pressure_psi, flow_velocity_cm_s = null, has_experimental_partial_g_data = false } = params;
  const po2Psi = oxygenPartialPressurePsi(pressure_psi, o2_pct);
  const met: string[] = [];
  const warnings: string[] = [];

  if (modelId === 'dalton_po2') {
    if (pressure_psi <= 0 || o2_pct < 0 || o2_pct > 100) {
      warnings.push(`Invalid thermodynamic input: P=${pressure_psi.toFixed(3)} psi, X_O2=${o2_pct.toFixed(2)}%.`);
      return { classification: 'not_validated', met, warnings };
    }
    met.push(`Ideal-gas mixture bounds satisfied (P=${pressure_psi.toFixed(2)} psi > 0, X_O2=${o2_pct.toFixed(1)}%).`);
    if (pressure_psi > 100) {
      warnings.push('Elevated pressure (>100 psi) may introduce minor non-ideal compressibility corrections.');
      return { classification: 'reduced_order_scaling', met, warnings };
    }
    return { classification: 'validated_in_regime', met, warnings };
  }

  if (modelId === 'oxygen_enhancement') {
    if (pressure_psi <= 0 || o2_pct <= 0 || o2_pct > 100) {
      warnings.push(`Invalid oxidizer state: P=${pressure_psi.toFixed(3)} psi, X_O2=${o2_pct.toFixed(2)}%.`);
      return { classification: 'not_validated', met, warnings };
    }
    if (o2_pct > 21.5 && po2Psi < ENHANCEMENT_REF_PO2_PSI) {
      const enh = oxygenEnhancementFactor(o2_pct, pressure_psi);
      warnings.push(
        `SCIENTIFIC REVIEW REQUIRED: O2 mole fraction (${o2_pct.toFixed(1)}%) exceeds 21% while P_O2 (${po2Psi.toFixed(3)} psi) < 3.087 psi, producing E < 1.0x (${enh.toFixed(3)}x). Reduced N2 thermal sink actually increases spread hazard relative to P_O2 alone.`
      );
      return { classification: 'requires_scientific_review', met, warnings };
    }
    if (po2Psi > 6.5 || o2_pct > 45 || pressure_psi < 5 || pressure_psi > 30) {
      warnings.push(`Target (${o2_pct.toFixed(1)}% O2, ${pressure_psi.toFixed(2)} psi) exits standard 15-45% O2 / 5-30 psi cabin screening bounds.`);
      return { classification: 'extrapolated_beyond_training_data', met, warnings };
    }
    met.push(`Cabin screening bounds satisfied (P_O2=${po2Psi.toFixed(2)} psi).`);
    return { classification: 'semi_empirical_approximation', met, warnings };
  }

  if (modelId === 'roper_flame_height') {
    if (gravity_g <= 0) {
      warnings.push('g <= 0g has zero buoyancy; buoyant Roper g^-0.25 scaling is NOT VALIDATED in quiescent 0g (uses 2.5x heuristic cap).');
      return { classification: 'not_validated', met, warnings };
    }
    if (gravity_g < 0.9) {
      if (!has_experimental_partial_g_data) {
        warnings.push(`Partial gravity (${gravity_g.toFixed(3)}g) is uncalibrated by NASA partial-g flight tests (0 flight runs; LUCI/FM2 remain planned).`);
      }
      met.push(`Positive buoyant g=${gravity_g.toFixed(3)}g enables formal g^-0.25 evaluation.`);
      return { classification: 'extrapolated_beyond_training_data', met, warnings };
    }
    if (gravity_g <= 1.1) {
      met.push(`Near-Earth buoyant gravity (g=${gravity_g.toFixed(3)}g).`);
      if (flow_velocity_cm_s !== null && flow_velocity_cm_s >= 10) {
        warnings.push(`Forced airflow (${flow_velocity_cm_s.toFixed(1)} cm/s >= 10 cm/s) violates pure natural-buoyancy Roper regime.`);
        return { classification: 'requires_scientific_review', met, warnings };
      }
      return { classification: 'reduced_order_scaling', met, warnings };
    }
    warnings.push(`Hypergravity (${gravity_g.toFixed(3)}g > 1.1g) lies outside 1g calibration.`);
    return { classification: 'extrapolated_beyond_training_data', met, warnings };
  }

  if (modelId === 'natural_convection') {
    if (gravity_g <= 0.005) {
      met.push(`Yields V_conv -> 0 m/s in microgravity (${gravity_g.toFixed(4)}g).`);
      warnings.push('Excludes forced ECLSS airflow and ACME electric-field ionic wind.');
      return { classification: 'reduced_order_scaling', met, warnings };
    }
    if (gravity_g < 0.9) {
      met.push(`Grashof velocity scale for g=${gravity_g.toFixed(3)}g with dT=500K, L=0.05m.`);
      warnings.push(`Partial gravity (${gravity_g.toFixed(3)}g) has 0 flight validation measurements in Pyros; omits forced ventilation.`);
      return { classification: 'extrapolated_beyond_training_data', met, warnings };
    }
    if (gravity_g <= 1.1) {
      met.push('Near-1g natural convection scale with dT=500K, beta=1/800 K^-1, L=0.05m.');
      return { classification: 'semi_empirical_approximation', met, warnings };
    }
    warnings.push(`Hypergravity (${gravity_g.toFixed(3)}g > 1.1g) exceeds standard 1g correlation range.`);
    return { classification: 'extrapolated_beyond_training_data', met, warnings };
  }

  if (modelId === 'buoyancy_grashof_ratio') {
    if (Math.abs(pressure_psi - 14.7) > 2.5) {
      const pCorr = Math.pow(pressure_psi / 14.7, 2);
      met.push(`1-parameter gravity ratio evaluated at g=${gravity_g.toFixed(3)}g.`);
      warnings.push(`Pressure ${pressure_psi.toFixed(2)} psi deviates >2.5 psi from 14.7 psi: density scaling shifts true Grashof number by (P/14.7)^2 = ${pCorr.toFixed(3)}x.`);
      return { classification: 'requires_scientific_review', met, warnings };
    }
    met.push(`Iso-pressure gravity ratio near 14.7 psi (P=${pressure_psi.toFixed(2)} psi).`);
    return { classification: 'reduced_order_scaling', met, warnings };
  }

  if (modelId === 'quiescent_extinction') {
    if (flow_velocity_cm_s === null || flow_velocity_cm_s === undefined || Number.isNaN(flow_velocity_cm_s)) {
      warnings.push('NOT VALIDATED: Airflow velocity is unreported (null). Never coerce missing airflow to 0.0 cm/s.');
      return { classification: 'not_validated', met, warnings };
    }
    if (gravity_g >= 0.01) {
      warnings.push(`Gravity (${gravity_g.toFixed(3)}g >= 0.01g) sustains buoyant convection; microgravity quiescent extinction check is non-governing.`);
      return { classification: 'not_validated', met, warnings };
    }
    met.push(`Microgravity (g=${gravity_g.toFixed(4)}g < 0.01g) with explicit airflow (${flow_velocity_cm_s.toFixed(2)} cm/s).`);
    return { classification: 'semi_empirical_approximation', met, warnings };
  }

  return { classification: 'not_validated', met, warnings: [`Unknown model: ${modelId}`] };
}

export function buildPhysicsModelsRegistrySpecLocal(params: {
  o2_pct: number;
  pressure_atm: number;
  gravity_g: number;
  airflow_cm_s?: number | null;
  tolerance_o2?: number;
  tolerance_atm?: number;
  earth_flame_height_mm?: number;
  has_experimental_partial_g_data?: boolean;
}): PhysicsModelsSpec {
  const {
    o2_pct,
    pressure_atm,
    gravity_g,
    airflow_cm_s = null,
    tolerance_o2 = 2.0,
    tolerance_atm = 0.05,
    earth_flame_height_mm = 30.0,
    has_experimental_partial_g_data = false,
  } = params;

  const pPsi = atmToPsi(pressure_atm);
  const pKpa = atmToKpa(pressure_atm);
  const po2Psi = Number(oxygenPartialPressurePsi(pPsi, o2_pct).toFixed(3));
  const po2Kpa = Number((po2Psi * PSI_TO_KPA).toFixed(2));
  const enh = Number(oxygenEnhancementFactor(o2_pct, pPsi).toFixed(3));
  const enhLo = Number(oxygenEnhancementFactor(Math.max(0, o2_pct - tolerance_o2), atmToPsi(Math.max(0.05, pressure_atm - tolerance_atm))).toFixed(3));
  const enhHi = Number(oxygenEnhancementFactor(Math.min(100, o2_pct + tolerance_o2), atmToPsi(pressure_atm + tolerance_atm)).toFixed(3));
  const [lfMm, roperConf] = flameHeightScaling(gravity_g, earth_flame_height_mm);
  const vConv = Number(naturalConvectionVelocity(gravity_g).toFixed(4));
  const grRatio = Number(buoyancyStrength(gravity_g).toFixed(4));
  const pDensityGr = Number((grRatio * Math.pow(pPsi / 14.7, 2)).toFixed(4));

  const hasAirflow = airflow_cm_s !== null && airflow_cm_s !== undefined && !Number.isNaN(Number(airflow_cm_s));
  const qCheck = hasAirflow ? quiescentExtinctionCheck(gravity_g, Number(airflow_cm_s)) : null;
  const qVal = qCheck ? (qCheck.quiescent_regime ? 1.0 : 0.0) : null;

  const makeModel = (
    modelId: string,
    inputs: { symbol: string; value: number | string | null; unit: string; alt?: string }[],
    substitutionTrace: string,
    outputValue: number | null,
    outputUnit: string,
    outputSecondary: string,
    sensitivityNote: string
  ): PhysicsModelSpecItem => {
    const meta = MODEL_META[modelId];
    const { classification, met, warnings } = classifyModelApplicabilityLocal(modelId, {
      gravity_g,
      o2_pct,
      pressure_psi: pPsi,
      flow_velocity_cm_s: hasAirflow ? Number(airflow_cm_s) : null,
      has_experimental_partial_g_data,
    });
    const overallMap: Record<ApplicabilityClassification, string> = {
      validated_in_regime: 'high_exact_law',
      semi_empirical_approximation: 'moderate_screening_trend',
      reduced_order_scaling: 'moderate_order_of_magnitude',
      extrapolated_beyond_training_data: 'low_uncalibrated_extrapolation',
      requires_scientific_review: 'requires_scientific_review',
      not_validated: 'indeterminate_or_not_validated',
    };
    return {
      id: modelId,
      model_id: modelId,
      name: meta.name,
      is_derived_estimate: true,
      is_simulation_or_theory: true,
      engine_version: PHYSICS_ENGINE_VERSION,
      equation: meta.equation,
      equation_latex: meta.equation_latex,
      substitution_trace: substitutionTrace,
      inputs,
      output: {
        value: outputValue,
        unit: outputUnit,
        secondary: outputSecondary,
        availability: outputValue !== null ? 'calculated' : 'missing_input_blocked',
      },
      theoretical_basis: meta.source_basis,
      source_basis: meta.source_basis,
      citation_ids: [...meta.citation_ids],
      assumptions: [...meta.assumptions],
      limitations: [...meta.limitations],
      applicability_limits: [...meta.limitations],
      valid_domain: { ...meta.valid_domain },
      applicability_classification: classification,
      applicability_label: APPLICABILITY_LABELS[classification],
      applicability_conditions_met: met,
      applicability_warnings: warnings,
      uncertainty: {
        measurement_uncertainty: 'Not reported in PSI/NTRS summary tables unless stated in specific row notes (never fabricated).',
        parameter_uncertainty:
          modelId === 'oxygen_enhancement'
            ? `Power-law propagation across +-${tolerance_o2.toFixed(1)}% O2 & +-${tolerance_atm.toFixed(3)} atm spans ${enhLo.toFixed(3)}x to ${enhHi.toFixed(3)}x.`
            : modelId === 'dalton_po2'
              ? `Exact linear sensitivity: +-${tolerance_o2.toFixed(1)}% O2 shifts P_O2 by +-${Math.abs((pPsi * tolerance_o2) / 100).toFixed(3)} psi.`
              : 'Assumes canonical laboratory scaling parameters (L_f,1g = 30.0 mm, dT = 500 K, beta = 1/800 K^-1, L = 0.05 m).',
        model_form_uncertainty: meta.limitations[0],
        regime_extrapolation_uncertainty:
          gravity_g > 0.005 && gravity_g < 0.9 && modelId !== 'dalton_po2'
            ? 'Zero partial-gravity (0.165g lunar / 0.38g Mars) flight combustion measurements exist in Pyros; partial-g outputs are uncalibrated.'
            : 'Subject to chamber confinement, radiative loss, and diluent assumptions.',
        missing_data_uncertainty:
          !hasAirflow && ['quiescent_extinction', 'natural_convection', 'roper_flame_height'].includes(modelId)
            ? 'airflow_cm_s (NOT_REPORTED — preserved as null)'
            : 'All formula inputs supplied explicitly (material/diluent excluded).',
        overall_confidence: overallMap[classification],
        baseline_value_computed: outputValue,
      },
      sensitivity_note: sensitivityNote,
    };
  };

  const models: PhysicsModelSpecItem[] = [
    makeModel(
      'dalton_po2',
      [
        { symbol: 'P_total', value: Number(pPsi.toFixed(3)), unit: 'psi', alt: `${pressure_atm.toFixed(3)} atm / ${pKpa.toFixed(1)} kPa` },
        { symbol: 'X_O2', value: Number(o2_pct.toFixed(2)), unit: '% O2' },
      ],
      `P_O2 = ${pPsi.toFixed(3)} psi * (${o2_pct.toFixed(2)}% / 100) = ${po2Psi.toFixed(3)} psi (${po2Kpa.toFixed(2)} kPa)`,
      po2Psi,
      'psi',
      `${po2Kpa.toFixed(1)} kPa (Earth sea-level baseline = 3.087 psi)`,
      `Linear in P_total and X_O2 (+-${tolerance_o2.toFixed(1)}% O2 shifts P_O2 by +-${Math.abs((pPsi * tolerance_o2) / 100).toFixed(3)} psi).`
    ),
    makeModel(
      'oxygen_enhancement',
      [
        { symbol: 'P_O2', value: po2Psi, unit: 'psi' },
        { symbol: 'P_O2_ref', value: ENHANCEMENT_REF_PO2_PSI, unit: 'psi (Earth 14.7 psi x 21% O2)' },
      ],
      `E = (${po2Psi.toFixed(3)} / 3.087)^1.4 = ${enh.toFixed(3)}x  [window span: ${enhLo.toFixed(3)}x .. ${enhHi.toFixed(3)}x]`,
      enh,
      'dimensionless x',
      `Sensitivity (+-${tolerance_o2.toFixed(1)}% O2, +-${tolerance_atm.toFixed(2)} atm): ${enhLo.toFixed(2)}x - ${enhHi.toFixed(2)}x; review required if E < 1.0x at >21% O2`,
      `Across +-${tolerance_o2.toFixed(1)}% O2 and +-${tolerance_atm.toFixed(2)} atm perturbations, index spans ${enhLo.toFixed(2)}x to ${enhHi.toFixed(2)}x.`
    ),
    makeModel(
      'roper_flame_height',
      [
        { symbol: 'g', value: Number(gravity_g.toFixed(4)), unit: 'Earth-g' },
        { symbol: 'L_f,1g', value: earth_flame_height_mm, unit: 'mm (nominal 1g ref)' },
      ],
      gravity_g <= 0
        ? `L_f(0g) = ${earth_flame_height_mm.toFixed(1)} * 2.5 [heuristic clamp] = ${lfMm.toFixed(1)} mm (conf=${roperConf.toFixed(2)})`
        : `L_f(${gravity_g.toFixed(3)}g) = ${earth_flame_height_mm.toFixed(1)} * min(3.0, max(1.0, max(0.01, ${gravity_g.toFixed(3)})^-0.25)) = ${lfMm.toFixed(1)} mm`,
      lfMm,
      'mm',
      `Scale = ${(lfMm / earth_flame_height_mm).toFixed(2)}x vs 30.0 mm 1g baseline; heuristic confidence = ${roperConf.toFixed(2)}`,
      '0.38g Mars -> 38.2 mm; 0.165g Moon -> 47.0 mm; 0g -> 75.0 mm heuristic cap (0 partial-g flight runs in Pyros).'
    ),
    makeModel(
      'natural_convection',
      [
        { symbol: 'g', value: Number(gravity_g.toFixed(4)), unit: 'Earth-g' },
        { symbol: 'beta', value: 0.00125, unit: 'K^-1 (1/800)' },
        { symbol: 'dT', value: 500, unit: 'K' },
        { symbol: 'L', value: 0.05, unit: 'm' },
      ],
      `V_conv = sqrt(max(0, ${gravity_g.toFixed(3)} * 9.81 * (1/800) * 500 * 0.05)) = ${vConv.toFixed(4)} m/s (${(vConv * 100).toFixed(2)} cm/s)`,
      vConv,
      'm/s',
      `${(vConv * 100).toFixed(2)} cm/s buoyant plume velocity scale (forced airflow & ionic wind omitted)`,
      'Scales as sqrt(g): 1g -> 0.5536 m/s; 0.38g Mars -> 0.3413 m/s; 0.165g Moon -> 0.2249 m/s; 0g -> 0.0000 m/s.'
    ),
    makeModel(
      'buoyancy_grashof_ratio',
      [
        { symbol: 'g', value: Number(gravity_g.toFixed(4)), unit: 'Earth-g' },
        { symbol: 'P_total', value: Number(pPsi.toFixed(2)), unit: 'psi (density P^2 check)' },
      ],
      `Gr_g / Gr_1g [fixed property] = ${grRatio.toFixed(4)}; density-corrected (P/14.7)^2 check = ${pDensityGr.toFixed(4)}`,
      grRatio,
      'dimensionless ratio vs 1g',
      `Fixed-property g-ratio = ${grRatio.toFixed(3)}x; ideal-gas density-adjusted Grashof ratio = ${pDensityGr.toFixed(3)}x`,
      'Linear in g at constant properties, but quadratic in P ((P/14.7)^2) when hypobaric or hyperbaric gas density varies.'
    ),
    makeModel(
      'quiescent_extinction',
      [
        { symbol: 'g', value: Number(gravity_g.toFixed(4)), unit: 'Earth-g' },
        { symbol: 'u_airflow', value: hasAirflow ? Number(airflow_cm_s) : null, unit: hasAirflow ? 'cm/s' : 'NOT_REPORTED' },
      ],
      !hasAirflow
        ? `BLOCKED: g=${gravity_g.toFixed(4)}g, u_airflow=NOT_REPORTED (null) -> cannot classify without coercing null to 0.0 cm/s`
        : `Quiescent = (${gravity_g.toFixed(4)} < 0.01) AND (${Number(airflow_cm_s).toFixed(2)} < 0.5 cm/s) -> ${qCheck?.quiescent_regime}`,
      qVal,
      qVal !== null ? 'boolean indicator (1=quiescent, 0=convective)' : 'unavailable',
      qCheck ? `${qCheck.extinction_risk} (quiescent_regime=${qCheck.quiescent_regime})` : 'NOT_VALIDATED — Airflow velocity unreported (null)',
      qCheck ? qCheck.guidance : 'Provide explicit bulk airflow_cm_s (0.0 only for documented quiescent tests) to evaluate.'
    ),
  ];

  return {
    is_derived_estimate: true,
    engine_version: PHYSICS_ENGINE_VERSION,
    models_count: models.length,
    applicability_classifications: [...APPLICABILITY_CLASSIFICATIONS],
    disclaimer: 'Theoretical/model-derived outputs ONLY — never substitute for NASA experimental combustion measurements or claim NASA-STD-6001 compliance.',
    models,
  };
}
