"""Canonical Physics Model Registry & Transparent Uncertainty Disclosure for Project Pyros.

Wraps CombustionPhysics from backend/src/extrapolator/physics_constraints.py so every
derived equation across API endpoints, Evidence Map analytics, sensitivity sweeps,
and reproducible reports shares one single source of truth, canonical model versioning,
explicit applicability classification, and honest 6-category uncertainty disclosure.
"""

from __future__ import annotations

from typing import Any, Optional

from src.extrapolator.physics_constraints import CombustionPhysics

PHYSICS_ENGINE_VERSION = "pyros-physics-2.0.0"
ATM_TO_PSI = 14.696
ATM_TO_KPA = 101.325
PSI_TO_KPA = 6.894757
EARTH_AIR_O2_PCT = 21.0
EARTH_AIR_P_PSI = 14.696
# 14.7 * 0.21 matches CombustionPhysics.oxygen_enhancement_factor default reference (3.087 psi)
ENHANCEMENT_REF_PO2_PSI = 3.087

APPLICABILITY_CLASSIFICATIONS: tuple[str, ...] = (
    "validated_in_regime",
    "reduced_order_scaling",
    "semi_empirical_approximation",
    "extrapolated_beyond_training_data",
    "requires_scientific_review",
    "not_validated",
)

APPLICABILITY_LABELS: dict[str, str] = {
    "validated_in_regime": "Validated in regime",
    "reduced_order_scaling": "Reduced-order scaling",
    "semi_empirical_approximation": "Semi-empirical approximation",
    "extrapolated_beyond_training_data": "Extrapolated beyond training data",
    "requires_scientific_review": "Requires scientific review",
    "not_validated": "Not validated / Missing required input",
}


def atm_to_psi(pressure_atm: float) -> float:
    return pressure_atm * ATM_TO_PSI


def atm_to_kpa(pressure_atm: float) -> float:
    return pressure_atm * ATM_TO_KPA


PHYSICS_MODEL_CATALOG: dict[str, dict[str, Any]] = {
    "dalton_po2": {
        "model_id": "dalton_po2",
        "name": "Dalton Partial Pressure of Oxygen",
        "equation": "P_O2 = P_total * (X_O2 / 100)",
        "equation_latex": r"P_{\mathrm{O_2}} = P_{\mathrm{total}} \cdot \frac{X_{\mathrm{O_2}}}{100}",
        "source_basis": "Dalton's Law of Partial Pressures for ideal bulk gas mixtures.",
        "citation_ids": ["theory_dalton", "std_nasa_6001"],
        "assumptions": [
            "Well-mixed homogeneous bulk cabin gas",
            "Ideal gas compressibility (Z ~ 1.0) at habitat temperatures (~295 K)",
        ],
        "limitations": [
            "Does not resolve local oxidizer boundary-layer depletion or pyrolysis gas dilution at the flame front.",
            "Omits diluent heat capacity differences (e.g., He or CO2 vs N2) at identical P_O2.",
        ],
        "valid_domain": {
            "pressure_psi": "P_total > 0 psi (ideal gas regime)",
            "o2_pct": "0% <= X_O2 <= 100%",
            "gravity_g": "Gravity-independent thermodynamic identity",
        },
        "default_reference_values": {"temperature_k": 295.0},
    },
    "oxygen_enhancement": {
        "model_id": "oxygen_enhancement",
        "name": "Oxygen Flammability Enhancement Index",
        "equation": "E = (P_O2 / P_O2_ref)^1.4, P_O2_ref = 14.7 * 0.21 = 3.087 psi",
        "equation_latex": r"E = \left(\frac{P_{\mathrm{O_2}}}{3.087\ \mathrm{psi}}\right)^{1.4}",
        "source_basis": "Semi-empirical P_O2 flammability screening power law implemented in CombustionPhysics.oxygen_enhancement_factor.",
        "citation_ids": ["theory_ronney_1998", "std_nasa_6001"],
        "assumptions": [
            "Fixed power-law exponent 1.4 relative to Earth normoxic 21% O2 / 14.7 psi air",
            "Material-agnostic bulk screening indicator only",
        ],
        "limitations": [
            "Material-agnostic index: cannot predict material-specific Limiting Oxygen Index (LOI), upward/downward spread threshold, or NASA-STD-6001 pass/fail.",
            "Non-monotonic mole-fraction effect: at reduced total pressure (e.g. 8.2 psi / 34% O2 Moon Base -> P_O2 = 2.788 psi, E = 0.867x), reduced N2 heat capacity increases flame temperature and accelerates spread even when P_O2 < 3.087 psi.",
            "Breaks down for non-nitrogen diluents (He, CO2) or high-pressure soot regimes.",
        ],
        "valid_domain": {
            "pressure_psi": "5.0 <= P_total <= 30.0 psi (cabin screening range)",
            "o2_pct": "15% <= X_O2 <= 45% (air/N2 atmospheres)",
            "po2_psi": "Caveat when X_O2 > 21% and P_O2 < 3.087 psi (E < 1.0x illusion)",
        },
        "default_reference_values": {"baseline_o2_pct": 21.0, "baseline_pressure_psi": 14.7, "exponent": 1.4},
    },
    "roper_flame_height": {
        "model_id": "roper_flame_height",
        "name": "Roper Buoyant Diffusion Flame Scaling",
        "equation": "L_f(g) = L_f,1g * min(3.0, max(1.0, max(0.01, g)^-0.25))  [for g <= 0: L_f = 2.5 * L_f,1g]",
        "equation_latex": r"L_f(g) = L_{f,1g} \cdot \min\left(3.0,\ \max\left(1.0,\ \max(0.01, g)^{-0.25}\right)\right)",
        "source_basis": "Roper (1977) buoyant laminar diffusion flame correlation wrapped in CombustionPhysics.flame_height_scaling.",
        "citation_ids": ["theory_roper_1977", "cit_cldflame", "cit_flamedesign"],
        "assumptions": [
            "Steady laminar buoyancy-dominated circular/slot diffusion flame",
            "Reference baseline L_f,1g = 30.0 mm constant across laboratory gaseous burners",
            "Heuristic g <= 0 clamp of 2.5x applied when buoyant acceleration vanishes",
        ],
        "limitations": [
            "Zero partial-gravity (0.165g lunar or 0.38g Mars) flight combustion validation measurements exist in the Pyros archive; LUCI and FM2 remain planned.",
            "Breaks down in 0g microgravity (no buoyancy -> radiative quenching / spherical diffusion flames; 2.5x is an engineering cap, not buoyant Roper theory).",
            "Does not apply to forced-convection crossflows above ~10 cm/s or solid surface flame spread.",
        ],
        "valid_domain": {
            "gravity_g": "0.05g <= g <= 1.0g (buoyant laminar); unvalidated in 0g and uncalibrated in partial-g",
            "airflow_cm_s": "< 10 cm/s (buoyancy-dominated)",
        },
        "default_reference_values": {"earth_flame_height_mm": 30.0, "microgravity_cap_multiplier": 2.5},
    },
    "natural_convection": {
        "model_id": "natural_convection",
        "name": "Buoyant Natural Convection Velocity Scale",
        "equation": "V_conv = sqrt(max(0, g * 9.81 * (1/800) * dT * L))",
        "equation_latex": r"V_{\mathrm{conv}} = \sqrt{\max\left(0,\ g \cdot 9.81 \cdot \beta \cdot \Delta T \cdot L\right)}",
        "source_basis": "Order-of-magnitude Grashof/Boussinesq buoyant plume velocity scale in CombustionPhysics.natural_convection_velocity.",
        "citation_ids": ["theory_grashof_convection", "cit_bass", "cit_sflame"],
        "assumptions": [
            "Fixed effective thermal expansion coefficient beta = 1/800 K^-1 (~film temperature 800 K)",
            "Characteristic temperature rise dT = 500 K and characteristic flame/sample length L = 0.05 m",
        ],
        "limitations": [
            "Excludes forced HVAC/ECLSS ventilation airflow (flow_velocity_cm_s) and radiative cooling losses.",
            "Does not treat ACME E-FIELD Flames electric-field ionic wind as equivalent to gravitational buoyancy.",
            "No partial-gravity NASA flight measurements validate partial-g V_conv magnitudes in this archive.",
        ],
        "valid_domain": {
            "gravity_g": "Order-of-magnitude scale across 0 <= g <= 1.0g",
            "length_scale_m": "0.05 m nominal laboratory sample size",
        },
        "default_reference_values": {"beta_K_inv": 1.0 / 800.0, "delta_T_K": 500.0, "length_scale_m": 0.05},
    },
    "buoyancy_grashof_ratio": {
        "model_id": "buoyancy_grashof_ratio",
        "name": "Iso-Pressure Buoyancy / Grashof Gravity Ratio",
        "equation": "Gr_g / Gr_1g = max(0, g) / 1.0  (at constant rho, dT, L, nu; full P-dependence ~ g * (P / 14.7)^2)",
        "equation_latex": r"\frac{\mathrm{Gr}_g}{\mathrm{Gr}_{1g}} = \frac{g}{1.0} \quad \left(\mathrm{full\ ideal\ gas\ density\ scaling:}\ \frac{g}{1.0}\left(\frac{P}{14.7}\right)^2\right)",
        "source_basis": "Buoyancy body-force ratio relative to 1g Earth (CombustionPhysics.buoyancy_strength), contrasting fixed-density vs ideal-gas pressure Grashof scaling.",
        "citation_ids": ["theory_grashof_convection", "theory_ronney_1998"],
        "assumptions": [
            "One-parameter CombustionPhysics ratio varies gravity g while holding rho, beta, dT, L, and nu fixed",
            "Ideal-gas Grashof pressure correction uses rho proportional to P at constant film temperature",
        ],
        "limitations": [
            "Because rho scales linearly with total pressure P, fixed-density Gr_g/Gr_1g ignores the (P / 14.7)^2 factor that reduces Grashof buoyancy at hypobaric Moon Base (8.2 psi -> 0.31x density squared) or hyperbaric habitats.",
            "Reduced-order dimensionless proxy only; cannot capture turbulent transition or multi-scale enclosure convection.",
        ],
        "valid_domain": {
            "pressure_psi": "Iso-pressure proxy valid near 14.7 psi; requires scientific review when P deviates > 2.5 psi from 14.7 psi",
            "gravity_g": "0 <= g <= 2.0g",
        },
        "default_reference_values": {"earth_gravity_g": 1.0, "reference_pressure_psi": 14.7},
    },
    "quiescent_extinction": {
        "model_id": "quiescent_extinction",
        "name": "Quiescent Microgravity Radiative Extinction Check",
        "equation": "is_quiescent = (g < 0.01) AND (u_airflow < 0.5 cm/s)  [blocked if u_airflow is None]",
        "equation_latex": r"\mathrm{Quiescent} \iff (g < 0.01) \land (u_{\mathrm{flow}} < 0.5\ \mathrm{cm/s})",
        "source_basis": "Empirical low-flow microgravity flame extinction / oxygen-transport threshold in CombustionPhysics.quiescent_extinction_check.",
        "citation_ids": ["cit_bass", "cit_flex", "cit_flamedesign", "theory_ronney_1998"],
        "assumptions": [
            "Requires BOTH gravity g < 0.01 Earth-g AND measured or explicitly specified bulk flow < 0.5 cm/s",
            "Unreported airflow MUST NOT be coerced to 0.0 cm/s",
        ],
        "limitations": [
            "When airflow velocity is unreported (null), this model is NOT VALIDATED and produces no binary quiescent verdict.",
            "Ignores crew movement wakes, thruster impulses, and AC electric-field ionic convection.",
            "Near-quiescent flames can still exhibit dim cool-flame combustion (e.g. FLEX cool flames) or flame-ball regimes not captured by a single 0.5 cm/s threshold.",
        ],
        "valid_domain": {
            "gravity_g": "Governing regime: g < 0.01g microgravity",
            "flow_velocity_cm_s": "Requires explicit non-null bulk airflow measurement (cm/s)",
        },
        "default_reference_values": {"gravity_threshold_g": 0.01, "airflow_threshold_cm_s": 0.5},
    },
}


def classify_model_applicability(
    model_id: str,
    *,
    gravity_g: float,
    o2_pct: float,
    pressure_psi: float,
    flow_velocity_cm_s: Optional[float] = None,
    has_experimental_partial_g_data: bool = False,
) -> tuple[str, list[str], list[str]]:
    """Return (classification, met_conditions, violations_or_warnings) using the 6 canonical tiers."""
    po2_psi = CombustionPhysics.oxygen_partial_pressure_psi(pressure_psi, o2_pct)
    met: list[str] = []
    warnings: list[str] = []

    if model_id == "dalton_po2":
        if pressure_psi <= 0 or not (0.0 <= o2_pct <= 100.0):
            warnings.append(f"Invalid thermodynamic input: P={pressure_psi:.3f} psi, X_O2={o2_pct:.2f}%.")
            return "not_validated", met, warnings
        met.append(f"Ideal-gas mixture bounds satisfied (P={pressure_psi:.2f} psi > 0, X_O2={o2_pct:.1f}% in [0,100]).")
        if pressure_psi > 100.0:
            warnings.append("Elevated pressure (>100 psi) may introduce minor non-ideal compressibility corrections.")
            return "reduced_order_scaling", met, warnings
        return "validated_in_regime", met, warnings

    if model_id == "oxygen_enhancement":
        if pressure_psi <= 0 or o2_pct <= 0 or o2_pct > 100.0:
            warnings.append(f"Invalid oxidizer state: P={pressure_psi:.3f} psi, X_O2={o2_pct:.2f}%.")
            return "not_validated", met, warnings
        # Critical scientific honesty check: Moon Base 34% O2 / 8.2 psi -> P_O2 = 2.788 psi -> E = 0.867x < 1.0!
        if o2_pct > 21.5 and po2_psi < ENHANCEMENT_REF_PO2_PSI:
            warnings.append(
                f"SCIENTIFIC REVIEW REQUIRED: O2 mole fraction ({o2_pct:.1f}%) exceeds Earth 21% while P_O2 ({po2_psi:.3f} psi) is below 3.087 psi, "
                f"producing E < 1.0x ({CombustionPhysics.oxygen_enhancement_factor(o2_pct, pressure_psi):.3f}x). Reduced N2 thermal sink actually INCREASES flame spread hazard relative to P_O2 alone."
            )
            return "requires_scientific_review", met, warnings
        if po2_psi > 6.5 or o2_pct > 45.0 or pressure_psi < 5.0 or pressure_psi > 30.0:
            warnings.append(
                f"Target (X_O2={o2_pct:.1f}%, P={pressure_psi:.2f} psi, P_O2={po2_psi:.2f} psi) lies outside standard 15-45% O2 / 5-30 psi cabin screening bounds."
            )
            return "extrapolated_beyond_training_data", met, warnings
        met.append(f"Cabin screening bounds satisfied (X_O2={o2_pct:.1f}%, P={pressure_psi:.2f} psi, P_O2={po2_psi:.2f} psi).")
        return "semi_empirical_approximation", met, warnings

    if model_id == "roper_flame_height":
        if gravity_g <= 0.0:
            warnings.append(
                "g <= 0g has zero gravitational buoyancy; buoyant Roper g^-0.25 scaling is NOT VALIDATED in quiescent 0g (CombustionPhysics applies a 2.5x heuristic cap only)."
            )
            return "not_validated", met, warnings
        if gravity_g < 0.90:
            if not has_experimental_partial_g_data:
                warnings.append(
                    f"Partial gravity ({gravity_g:.3f}g) is uncalibrated by NASA partial-g flight combustion tests in Pyros (0 flight runs; LUCI/FM2 remain planned)."
                )
            met.append(f"Positive buoyant acceleration g={gravity_g:.3f}g > 0 allows formal g^-0.25 evaluation.")
            return "extrapolated_beyond_training_data", met, warnings
        if 0.90 <= gravity_g <= 1.10:
            met.append(f"Near-Earth buoyant gravity (g={gravity_g:.3f}g) with laminar low-flow assumption.")
            if flow_velocity_cm_s is not None and flow_velocity_cm_s >= 10.0:
                warnings.append(f"Forced airflow ({flow_velocity_cm_s:.1f} cm/s >= 10 cm/s) violates pure natural-buoyancy Roper regime.")
                return "requires_scientific_review", met, warnings
            return "reduced_order_scaling", met, warnings
        warnings.append(f"Hypergravity (g={gravity_g:.3f}g > 1.1g) lies outside standard 1g lab calibration.")
        return "extrapolated_beyond_training_data", met, warnings

    if model_id == "natural_convection":
        if gravity_g <= 0.005:
            met.append(f"Yields V_conv -> 0 m/s in microgravity ({gravity_g:.4f}g).")
            warnings.append(
                "Excludes forced HVAC/ECLSS flow and ACME electric-field ionic wind, which cannot be treated as gravitational buoyancy."
            )
            return "reduced_order_scaling", met, warnings
        if gravity_g < 0.90:
            met.append(f"Grashof buoyant velocity scale computed for g={gravity_g:.3f}g with fixed dT=500K, L=0.05m.")
            warnings.append(
                f"Partial gravity ({gravity_g:.3f}g) has 0 flight validation measurements in Pyros; omits forced cabin ventilation."
            )
            return "extrapolated_beyond_training_data", met, warnings
        if 0.90 <= gravity_g <= 1.10:
            met.append(f"Near-1g natural convection scale with fixed dT=500K, beta=1/800 K^-1, L=0.05m.")
            return "semi_empirical_approximation", met, warnings
        warnings.append(f"Hypergravity (g={gravity_g:.3f}g > 1.1g) exceeds standard 1g correlation range.")
        return "extrapolated_beyond_training_data", met, warnings

    if model_id == "buoyancy_grashof_ratio":
        if abs(pressure_psi - 14.7) > 2.5:
            p_corr = (pressure_psi / 14.7) ** 2
            met.append(f"1-parameter CombustionPhysics gravity ratio evaluated at g={gravity_g:.3f}g.")
            warnings.append(
                f"Target pressure {pressure_psi:.2f} psi deviates >2.5 psi from 14.7 psi: ideal-gas density scaling alters true Grashof number by (P/14.7)^2 = {p_corr:.3f}x, omitted from fixed-property g/1.0 ratio."
            )
            return "requires_scientific_review", met, warnings
        if 0.005 < gravity_g < 0.90:
            met.append(f"Iso-pressure gravity ratio evaluated at g={gravity_g:.3f}g near 1 atm.")
            warnings.append("Zero NASA partial-gravity flight combustion measurements validate partial-g Grashof scaling transitions.")
            return "reduced_order_scaling", met, warnings
        met.append(f"Iso-pressure gravity ratio near 14.7 psi (P={pressure_psi:.2f} psi).")
        return "reduced_order_scaling", met, warnings

    if model_id == "quiescent_extinction":
        if flow_velocity_cm_s is None:
            warnings.append(
                "NOT VALIDATED: Airflow velocity is unreported (null). Never coerce missing airflow to 0.0 cm/s to claim quiescent extinction."
            )
            return "not_validated", met, warnings
        if gravity_g >= 0.01:
            warnings.append(
                f"Gravity ({gravity_g:.3f}g >= 0.01g) sustains buoyant natural convection; microgravity quiescent extinction check is non-governing."
            )
            return "not_validated", met, warnings
        met.append(f"Microgravity (g={gravity_g:.4f}g < 0.01g) with explicit airflow input ({flow_velocity_cm_s:.2f} cm/s).")
        return "semi_empirical_approximation", met, warnings

    return "not_validated", met, [f"Unknown model identifier: {model_id}"]


def _build_uncertainty_breakdown(
    model_id: str,
    *,
    applicability: str,
    gravity_g: float,
    o2_pct: float,
    pressure_atm: float,
    pressure_psi: float,
    flow_velocity_cm_s: Optional[float],
    baseline_value: Optional[float],
    delta_o2: float,
    delta_atm: float,
) -> dict[str, Any]:
    """Build explicit 6-category uncertainty disclosure without fabricating Gaussian errors."""
    missing_fields: list[str] = []
    if flow_velocity_cm_s is None and model_id in ("quiescent_extinction", "natural_convection", "roper_flame_height"):
        missing_fields.append("airflow_cm_s (NOT_REPORTED — preserved as null)")

    param_note = "Not perturbed by O2/P step (gravity/flow-only formula)."
    if model_id == "dalton_po2":
        lo = CombustionPhysics.oxygen_partial_pressure_psi(atm_to_psi(max(0.05, pressure_atm - delta_atm)), max(0.0, o2_pct - delta_o2))
        hi = CombustionPhysics.oxygen_partial_pressure_psi(atm_to_psi(pressure_atm + delta_atm), min(100.0, o2_pct + delta_o2))
        param_note = f"Analytic sensitivity across +-{delta_o2:.1f}% O2 & +-{delta_atm:.3f} atm spans {lo:.3f} to {hi:.3f} psi (exact Dalton propagation)."
    elif model_id == "oxygen_enhancement":
        lo = CombustionPhysics.oxygen_enhancement_factor(max(0.0, o2_pct - delta_o2), atm_to_psi(max(0.05, pressure_atm - delta_atm)))
        hi = CombustionPhysics.oxygen_enhancement_factor(min(100.0, o2_pct + delta_o2), atm_to_psi(pressure_atm + delta_atm))
        param_note = f"Power-law propagation across +-{delta_o2:.1f}% O2 & +-{delta_atm:.3f} atm spans {lo:.3f}x to {hi:.3f}x."
    elif model_id == "roper_flame_height":
        param_note = "Depends on unmeasured fuel-specific 1g reference flame height L_f,1g (assumed 30.0 mm) and g^-0.25 scaling."
    elif model_id == "natural_convection":
        param_note = "Depends on assumed characteristic constants beta=1/800 K^-1, dT=500 K, L=0.05 m (not individually fitted to sample coupon)."
    elif model_id == "buoyancy_grashof_ratio":
        param_note = "Holding nu, dT, L fixed omits pressure-density squared shift (P/14.7)^2 and kinematic viscosity variation with pressure/diluent."
    elif model_id == "quiescent_extinction":
        param_note = "Sensitive to the 0.5 cm/s bulk flow cutoff relative to unmeasured HVAC drafts or fuel sample scale."

    regime_note = (
        "Valid across continuous bulk gas states (no gravity extrapolation)."
        if model_id == "dalton_po2"
        else (
            "Zero partial-gravity (0.165g lunar / 0.38g Mars) flight combustion measurements exist in Pyros; partial-g outputs are uncalibrated extrapolations."
            if 0.005 < gravity_g < 0.90
            else "Evaluated within microgravity/1g nominal bounds, subject to facility and sample-size limits."
        )
    )

    model_form_notes = {
        "dalton_po2": "Negligible model-form error for bulk ideal gas at ~295 K; omits diluent thermal conductivity and boundary-layer transport.",
        "oxygen_enhancement": "Material-agnostic exponent 1.4 simplifies complex kinetic/thermal/diluent mechanisms; produces E < 1.0x illusion in hypobaric high-% O2 atmospheres.",
        "roper_flame_height": "Steady buoyant laminar jet scaling cannot capture microgravity radiative quenching, cool flames, or forced convective flame spread.",
        "natural_convection": "Dimensional scaling law V ~ sqrt(g*beta*dT*L) gives order-of-magnitude magnitude only; no prefactor calibration.",
        "buoyancy_grashof_ratio": "1-parameter g/1.0 proxy omits (P/P_ref)^2 ideal-gas density effect and thermal diffusivity changes.",
        "quiescent_extinction": "Binary threshold (g < 0.01g and u < 0.5 cm/s) omits ignition energy, sample thickness, and radiative heat-loss balance.",
    }

    overall_map = {
        "validated_in_regime": "high_exact_law",
        "semi_empirical_approximation": "moderate_screening_trend",
        "reduced_order_scaling": "moderate_order_of_magnitude",
        "extrapolated_beyond_training_data": "low_uncalibrated_extrapolation",
        "requires_scientific_review": "requires_scientific_review",
        "not_validated": "indeterminate_or_not_validated",
    }

    return {
        "measurement_uncertainty": "Not reported in PSI/NTRS summary tables unless stated in specific row notes (never fabricated).",
        "parameter_uncertainty": param_note,
        "model_form_uncertainty": model_form_notes.get(model_id, "Reduced-order physics approximation."),
        "regime_extrapolation_uncertainty": regime_note,
        "missing_data_uncertainty": "; ".join(missing_fields) if missing_fields else "All formula inputs supplied explicitly (material/diluent still excluded unless specified).",
        "overall_confidence": overall_map.get(applicability, "requires_scientific_review"),
        "baseline_value_computed": baseline_value,
    }


def build_physics_models_registry_spec(
    *,
    o2_pct: float,
    pressure_atm: float,
    gravity_g: float,
    airflow_cm_s: Optional[float] = None,
    tolerance_o2: float = 2.0,
    tolerance_atm: float = 0.05,
    earth_flame_height_mm: float = 30.0,
    has_experimental_partial_g_data: bool = False,
) -> dict[str, Any]:
    """Build complete transparent registry payload for all 6 derived physics models."""
    p_psi = atm_to_psi(pressure_atm)
    p_kpa = atm_to_kpa(pressure_atm)
    po2_psi = round(CombustionPhysics.oxygen_partial_pressure_psi(p_psi, o2_pct), 3)
    po2_kpa = round(po2_psi * PSI_TO_KPA, 2)
    enh = round(CombustionPhysics.oxygen_enhancement_factor(o2_pct, p_psi), 3)
    enh_lo = round(CombustionPhysics.oxygen_enhancement_factor(max(0.0, o2_pct - tolerance_o2), atm_to_psi(max(0.05, pressure_atm - tolerance_atm))), 3)
    enh_hi = round(CombustionPhysics.oxygen_enhancement_factor(min(100.0, o2_pct + tolerance_o2), atm_to_psi(pressure_atm + tolerance_atm)), 3)

    lf_mm, roper_conf = CombustionPhysics.flame_height_scaling(gravity_g, earth_flame_height_mm)
    lf_mm_round = round(lf_mm, 2)
    v_conv = round(CombustionPhysics.natural_convection_velocity(gravity_g), 4)
    gr_ratio = round(CombustionPhysics.buoyancy_strength(gravity_g), 4)
    p_density_gr_ratio = round(gr_ratio * ((p_psi / 14.7) ** 2), 4)

    if airflow_cm_s is not None:
        quiescent_raw = CombustionPhysics.quiescent_extinction_check(gravity_g, airflow_cm_s)
        is_q = bool(quiescent_raw["quiescent_regime"])
        quiescent_val: Optional[float] = 1.0 if is_q else 0.0
        quiescent_label = f"{quiescent_raw['extinction_risk']} (quiescent_regime={is_q})"
        quiescent_guidance = quiescent_raw["guidance"]
    else:
        quiescent_raw = None
        quiescent_val = None
        quiescent_label = "NOT_VALIDATED — Airflow velocity unreported (null); never coerced to 0.0 cm/s"
        quiescent_guidance = "Provide explicit bulk airflow_cm_s (e.g., 0.0 only for documented quiescent hardware) to evaluate this boundary."

    model_specs: list[dict[str, Any]] = []

    def _assemble(
        model_id: str,
        *,
        inputs: list[dict[str, Any]],
        substitution_trace: str,
        output_value: Optional[float],
        output_unit: str,
        output_secondary: str,
        sensitivity_note: str,
    ) -> None:
        meta = PHYSICS_MODEL_CATALOG[model_id]
        app_class, met_conds, violations = classify_model_applicability(
            model_id,
            gravity_g=gravity_g,
            o2_pct=o2_pct,
            pressure_psi=p_psi,
            flow_velocity_cm_s=airflow_cm_s,
            has_experimental_partial_g_data=has_experimental_partial_g_data,
        )
        unc = _build_uncertainty_breakdown(
            model_id,
            applicability=app_class,
            gravity_g=gravity_g,
            o2_pct=o2_pct,
            pressure_atm=pressure_atm,
            pressure_psi=p_psi,
            flow_velocity_cm_s=airflow_cm_s,
            baseline_value=output_value,
            delta_o2=tolerance_o2,
            delta_atm=tolerance_atm,
        )
        model_specs.append({
            "id": model_id,
            "model_id": model_id,
            "name": meta["name"],
            "is_derived_estimate": True,
            "is_simulation_or_theory": True,
            "engine_version": PHYSICS_ENGINE_VERSION,
            "equation": meta["equation"],
            "equation_latex": meta["equation_latex"],
            "substitution_trace": substitution_trace,
            "inputs": inputs,
            "output": {
                "value": output_value,
                "unit": output_unit,
                "secondary": output_secondary,
                "availability": "calculated" if output_value is not None else "missing_input_blocked",
            },
            "theoretical_basis": meta["source_basis"],
            "source_basis": meta["source_basis"],
            "citation_ids": list(meta["citation_ids"]),
            "assumptions": list(meta["assumptions"]),
            "limitations": list(meta["limitations"]),
            "applicability_limits": list(meta["limitations"]),
            "valid_domain": dict(meta["valid_domain"]),
            "applicability_classification": app_class,
            "applicability_label": APPLICABILITY_LABELS.get(app_class, app_class),
            "applicability_conditions_met": met_conds,
            "applicability_warnings": violations,
            "uncertainty": unc,
            "sensitivity_note": sensitivity_note,
        })

    _assemble(
        "dalton_po2",
        inputs=[
            {"symbol": "P_total", "value": round(p_psi, 3), "unit": "psi", "alt": f"{pressure_atm:.3f} atm / {p_kpa:.1f} kPa"},
            {"symbol": "X_O2", "value": round(o2_pct, 2), "unit": "% O2"},
        ],
        substitution_trace=f"P_O2 = {p_psi:.3f} psi * ({o2_pct:.2f}% / 100) = {po2_psi:.3f} psi ({po2_kpa:.2f} kPa)",
        output_value=po2_psi,
        output_unit="psi",
        output_secondary=f"{po2_kpa:.1f} kPa (Earth sea-level baseline = 3.087 psi / 21.28 kPa)",
        sensitivity_note=f"Linear in P_total and X_O2 (+-{tolerance_o2:.1f}% O2 shifts P_O2 by +-{abs(p_psi * tolerance_o2 / 100.0):.3f} psi).",
    )

    _assemble(
        "oxygen_enhancement",
        inputs=[
            {"symbol": "P_O2", "value": po2_psi, "unit": "psi"},
            {"symbol": "P_O2_ref", "value": ENHANCEMENT_REF_PO2_PSI, "unit": "psi (Earth 14.7 psi x 21% O2)"},
        ],
        substitution_trace=f"E = ({po2_psi:.3f} / 3.087)^1.4 = {enh:.3f}x  [window span: {enh_lo:.3f}x .. {enh_hi:.3f}x]",
        output_value=enh,
        output_unit="dimensionless x",
        output_secondary=f"Sensitivity (+-{tolerance_o2:.1f}% O2, +-{tolerance_atm:.2f} atm): {enh_lo:.2f}x - {enh_hi:.2f}x; hypobaric high-% O2 requires review if E < 1.0x",
        sensitivity_note=f"Across +-{tolerance_o2:.1f}% O2 and +-{tolerance_atm:.2f} atm perturbations, index spans {enh_lo:.2f}x to {enh_hi:.2f}x (screening sensitivity only, never experimental scatter).",
    )

    _assemble(
        "roper_flame_height",
        inputs=[
            {"symbol": "g", "value": round(gravity_g, 4), "unit": "Earth-g"},
            {"symbol": "L_f,1g", "value": earth_flame_height_mm, "unit": "mm (nominal 1g ref)"},
        ],
        substitution_trace=(
            f"L_f(0g) = {earth_flame_height_mm:.1f} * 2.5 [heuristic clamp] = {lf_mm_round:.1f} mm (conf={roper_conf:.2f})"
            if gravity_g <= 0.0
            else f"L_f({gravity_g:.3f}g) = {earth_flame_height_mm:.1f} * min(3.0, max(1.0, max(0.01, {gravity_g:.3f})^-0.25)) = {lf_mm_round:.1f} mm ({round(lf_mm / earth_flame_height_mm, 2):.2f}x)"
        ),
        output_value=lf_mm_round,
        output_unit="mm",
        output_secondary=f"Scale = {round(lf_mm / earth_flame_height_mm, 2):.2f}x vs 30.0 mm 1g baseline; heuristic model confidence index = {roper_conf:.2f} (NOT an empirical interval)",
        sensitivity_note="0.38g Mars -> 38.2 mm; 0.165g Moon -> 47.0 mm; 0g -> 75.0 mm heuristic cap (0 partial-g flight measurements in Pyros).",
    )

    _assemble(
        "natural_convection",
        inputs=[
            {"symbol": "g", "value": round(gravity_g, 4), "unit": "Earth-g"},
            {"symbol": "beta", "value": 0.00125, "unit": "K^-1 (1/800)"},
            {"symbol": "dT", "value": 500.0, "unit": "K"},
            {"symbol": "L", "value": 0.05, "unit": "m"},
        ],
        substitution_trace=f"V_conv = sqrt(max(0, {gravity_g:.3f} * 9.81 * (1/800) * 500 * 0.05)) = {v_conv:.4f} m/s ({v_conv * 100.0:.2f} cm/s)",
        output_value=v_conv,
        output_unit="m/s",
        output_secondary=f"{v_conv * 100.0:.2f} cm/s buoyant plume velocity scale (forced airflow & ionic wind omitted)",
        sensitivity_note="Scales as sqrt(g): 1g -> 0.5536 m/s; 0.38g Mars -> 0.3413 m/s; 0.165g Moon -> 0.2249 m/s; 0g -> 0.0000 m/s.",
    )

    _assemble(
        "buoyancy_grashof_ratio",
        inputs=[
            {"symbol": "g", "value": round(gravity_g, 4), "unit": "Earth-g"},
            {"symbol": "P_total", "value": round(p_psi, 2), "unit": "psi (context for density P^2 check)"},
        ],
        substitution_trace=f"Gr_g / Gr_1g [fixed property] = {gr_ratio:.4f}; density-corrected P^2 check = {gr_ratio:.4f} * ({p_psi:.2f}/14.7)^2 = {p_density_gr_ratio:.4f}",
        output_value=gr_ratio,
        output_unit="dimensionless ratio vs 1g",
        output_secondary=f"Fixed-property g-ratio = {gr_ratio:.3f}x; ideal-gas (P/14.7)^2 density-adjusted Grashof ratio = {p_density_gr_ratio:.3f}x",
        sensitivity_note="Linear in g under constant properties, but quadratic in P ((P/14.7)^2) when hypobaric or hyperbaric gas density varies.",
    )

    _assemble(
        "quiescent_extinction",
        inputs=[
            {"symbol": "g", "value": round(gravity_g, 4), "unit": "Earth-g"},
            {"symbol": "u_airflow", "value": airflow_cm_s, "unit": "cm/s" if airflow_cm_s is not None else "NOT_REPORTED"},
        ],
        substitution_trace=(
            f"BLOCKED: g={gravity_g:.4f}g, u_airflow=NOT_REPORTED (null) -> cannot classify without coercing None to 0.0 cm/s"
            if airflow_cm_s is None
            else f"Quiescent = ({gravity_g:.4f} < 0.01) AND ({airflow_cm_s:.2f} < 0.5 cm/s) -> {quiescent_raw['quiescent_regime']}"
        ),
        output_value=quiescent_val,
        output_unit="boolean indicator (1=quiescent, 0=convective)" if quiescent_val is not None else "unavailable",
        output_secondary=quiescent_label,
        sensitivity_note=quiescent_guidance,
    )

    return {
        "is_derived_estimate": True,
        "engine_version": PHYSICS_ENGINE_VERSION,
        "models_count": len(model_specs),
        "applicability_classifications": list(APPLICABILITY_CLASSIFICATIONS),
        "disclaimer": "Theoretical/model-derived outputs ONLY — never substitute for NASA experimental combustion measurements or claim NASA-STD-6001 compliance.",
        "models": model_specs,
    }


def roper_confidence_label(roper_conf: float, gravity_g: float) -> str:
    """Provide human-readable categorical label accompanying numeric roper_conf."""
    if gravity_g <= 0.0:
        return "Unvalidated 0g buoyant correlation (2.5x heuristic fallback)"
    if gravity_g < 0.90:
        return "Low / uncalibrated partial-g extrapolation (0 NASA flight validations)"
    if roper_conf >= 0.8:
        return "Heuristic 1g buoyant Roper scaling"
    return "Heuristic reduced-gravity Roper scaling"
