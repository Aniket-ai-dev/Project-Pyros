"""Deterministic Oxygen & Pressure Evidence Map analytics and AI grounding.

Connects directly to the central Pyros Scientific Data Engine
(:mod:`src.data.scientific_data_engine`) unifying:
- Verified NASA PSI 22-investigation metadata & 52 test-matrix conditions
- Uploaded ``test_data.csv`` individual experimental runs (2,055 rows)
- Verified NASA NTRS report-derived Saffire IV-VI & SoFIE-GEL records
- Planned lunar missions (LUCI, FM2) kept strictly separate from measured runs

Never fabricates experimental values, never coerces missing measurements to 0,
and enforces multi-parameter scientific gap disclosure beyond O2 & pressure.
"""

from __future__ import annotations

import logging
import math
from typing import Any, Optional

from src.data.citations import CITATION_REGISTRY, get_citation_by_id
from src.data.models import Investigation
from src.data.physics_registry import (
    PHYSICS_ENGINE_VERSION,
    build_physics_models_registry_spec,
    classify_model_applicability,
    roper_confidence_label,
)
from src.data.scientific_data_engine import (
    ATM_TO_KPA,
    ATM_TO_PSI,
    PSI_TO_KPA,
    get_scientific_data_engine,
)
from src.extrapolator.physics_constraints import CombustionPhysics

logger = logging.getLogger(__name__)


def atm_to_psi(atm: float) -> float:
    return float(atm) * ATM_TO_PSI


def psi_to_atm(psi: float) -> float:
    return float(psi) / ATM_TO_PSI


def atm_to_kpa(atm: float) -> float:
    return float(atm) * ATM_TO_KPA


def kpa_to_atm(kpa: float) -> float:
    return float(kpa) / ATM_TO_KPA


def psi_to_kpa(psi: float) -> float:
    return float(psi) * PSI_TO_KPA


def kpa_to_psi(kpa: float) -> float:
    return float(kpa) / PSI_TO_KPA


HABITAT_PRESETS: dict[str, dict[str, Any]] = {
    "iss": {
        "id": "iss",
        "label": "ISS",
        "short_label": "ISS",
        "o2_pct": 21.0,
        "pressure_psi": 14.7,
        "pressure_atm": round(14.7 / ATM_TO_PSI, 4),
        "pressure_kpa": round((14.7 / ATM_TO_PSI) * ATM_TO_KPA, 2),
        "gravity_g": 0.0,
        "default_material": "PMMA / SIBAL",
        "default_airflow_cm_s": 10.0,
        "is_reference_configuration": True,
        "description": "International Space Station sea-level equivalent cabin (0.00g) — reference configuration, not an experiment",
    },
    "test_std": {
        "id": "test_std",
        "label": "Test Standard",
        "short_label": "Test std",
        "o2_pct": 30.0,
        "pressure_psi": 10.2,
        "pressure_atm": round(10.2 / ATM_TO_PSI, 4),
        "pressure_kpa": round((10.2 / ATM_TO_PSI) * ATM_TO_KPA, 2),
        "gravity_g": 0.0,
        "default_material": "PMMA / Cotton",
        "default_airflow_cm_s": 20.0,
        "is_reference_configuration": True,
        "description": "Exploration atmosphere test benchmark (30% O2 / 10.2 psi) — reference configuration, not an experiment",
    },
    "moon_base": {
        "id": "moon_base",
        "label": "Moon Base",
        "short_label": "Moon base",
        "o2_pct": 34.0,
        "pressure_psi": 8.2,
        "pressure_atm": round(8.2 / ATM_TO_PSI, 4),
        "pressure_kpa": round((8.2 / ATM_TO_PSI) * ATM_TO_KPA, 2),
        "gravity_g": 0.165,
        "default_material": "PMMA",
        "default_airflow_cm_s": 10.0,
        "is_reference_configuration": True,
        "description": "Artemis lunar exploration habitat target (34% O2 / 8.2 psi / 0.165g) — reference configuration, not an experiment",
    },
    "spacesuit": {
        "id": "spacesuit",
        "label": "Spacesuit",
        "short_label": "Spacesuit",
        "o2_pct": 100.0,
        "pressure_psi": 4.3,
        "pressure_atm": round(4.3 / ATM_TO_PSI, 4),
        "pressure_kpa": round((4.3 / ATM_TO_PSI) * ATM_TO_KPA, 2),
        "gravity_g": 0.165,
        "default_material": "Nomex / Suit Polymer",
        "default_airflow_cm_s": 5.0,
        "is_reference_configuration": True,
        "description": "EVA pure-O2 spacesuit reference target (100% O2 / 4.3 psi) — reference configuration, not an experiment",
    },
}

DATASET_SCHEMA_LIMITATIONS: list[str] = get_scientific_data_engine().schema_limitations


def build_evidence_points(investigations: Optional[list[Investigation]] = None) -> list[dict[str, Any]]:
    """Return all unified evidence points from the central Scientific Data Engine."""
    if investigations is None:
        return list(get_scientific_data_engine().get_all_plottable_records())
    from src.data.scientific_data_engine import ScientificDataEngine
    from src.data.psi_knowledge_base import PSIKnowledgeBase

    class _CustomKB(PSIKnowledgeBase):
        def __init__(self, invs: list[Investigation]) -> None:
            self._investigations = list(invs)
            self._by_id = {inv.id: inv for inv in self._investigations}

    return ScientificDataEngine(kb=_CustomKB(investigations)).get_all_plottable_records()


def _normalized_distance(o2_a: float, atm_a: float, o2_b: float, atm_b: float) -> float:
    """Compute dimensionless normalized Euclidean distance on the (O2%, atm) plane."""
    do2 = (o2_a - o2_b) / 90.0
    datm = (atm_a - atm_b) / 5.0
    return round(math.sqrt(do2 * do2 + datm * datm), 4)


def _matches_filters(
    pt: dict[str, Any],
    *,
    category_filter: Optional[str] = None,
    solid_only: bool = False,
    investigation_filter: Optional[str] = None,
    campaign_filter: Optional[str] = None,
    material_query: Optional[str] = None,
    fuel_state_filter: Optional[str] = None,
    gravity_filter: Optional[str] = None,
    record_kind_filter: Optional[str] = None,
    source_filter: Optional[str] = None,
    outcome_filter: Optional[str] = None,
    geometry_query: Optional[str] = None,
    airflow_min: Optional[float] = None,
    airflow_max: Optional[float] = None,
    ignition_query: Optional[str] = None,
    temperature_query: Optional[str] = None,
) -> bool:
    if category_filter and category_filter.upper() != "ALL":
        if pt.get("category") != category_filter.upper():
            return False
    if solid_only and not pt.get("has_solid_material"):
        return False
    if investigation_filter and investigation_filter.upper() != "ALL":
        q_inv = investigation_filter.strip().lower()
        candidates = {
            str(pt.get("investigation_id", "")).lower(),
            str(pt.get("psi_id") or "").lower(),
            str(pt.get("acronym", "")).lower(),
            *(str(x).lower() for x in pt.get("related_investigation_ids", [])),
        }
        if q_inv not in candidates:
            return False
    if campaign_filter and campaign_filter.upper() != "ALL":
        if str(pt.get("campaign", "")).lower() != campaign_filter.strip().lower():
            return False
    if fuel_state_filter and fuel_state_filter.lower() != "all":
        q_fs = fuel_state_filter.strip().lower()
        phases = [str(p).lower() for p in pt.get("fuel_phases", [])]
        if q_fs == "aerosol":
            has_aerosol_phase = any(p in ("aerosol", "dust", "smoke", "particulate") for p in phases)
            acr_low = str(pt.get("acronym") or "").lower()
            is_aerosol_detection = acr_low in ("same", "same-r", "samer", "daft", "daft-2", "daft2") or str(pt.get("pillar") or "").upper() == "DETECTION"
            text_aerosol = any(tok in f"{pt.get('fuel') or ''} {pt.get('note') or ''}".lower() for tok in ("aerosol", "dust", "smoke", "particulate"))
            if not (has_aerosol_phase or is_aerosol_detection or text_aerosol):
                return False
        elif q_fs not in phases:
            return False
    if gravity_filter and gravity_filter.upper() != "ALL":
        q_grav = gravity_filter.strip().upper()
        pt_grav = str(pt.get("gravity", "")).upper()
        alias_map = {
            "EARTH": {"EARTH", "TERRESTRIAL", "1G"},
            "TERRESTRIAL": {"EARTH", "TERRESTRIAL", "1G"},
            "1G": {"EARTH", "TERRESTRIAL", "1G"},
            "LUNAR": {"PARTIAL_LUNAR", "LUNAR"},
            "PARTIAL_LUNAR": {"PARTIAL_LUNAR", "LUNAR"},
            "0G": {"MICROGRAVITY", "0G"},
            "MICROGRAVITY": {"MICROGRAVITY", "0G"},
        }
        allowed = alias_map.get(q_grav, {q_grav})
        if pt_grav not in allowed:
            return False
    if record_kind_filter and record_kind_filter.upper() != "ALL":
        if str(pt.get("record_kind", "")).lower() != record_kind_filter.lower():
            return False
    if source_filter and source_filter.upper() != "ALL":
        q_src = source_filter.strip().lower()
        pt_src = str(pt.get("source", "")).lower()
        pt_ds = str(pt.get("dataset_source", "")).lower()
        pt_val = str(pt.get("validation_status", "")).lower()
        pt_kind = str(pt.get("record_kind", "")).lower()
        if q_src in ("psi_kb", "psi_kb_metadata"):
            if pt_src != "psi_kb_metadata" and pt_kind not in ("test_matrix_condition", "planned_investigation"):
                return False
        elif q_src in ("planned", "planned_experiment", "planned_investigation"):
            if not (pt.get("is_planned_no_data") or pt_val == "planned_experiment" or pt_kind == "planned_investigation"):
                return False
        elif q_src in ("psi_csv", "uploaded_psi"):
            if pt_src != "psi":
                return False
        elif q_src not in (pt_src, pt_ds, pt_val, pt_kind):
            return False
    if material_query and material_query.strip():
        q_mat = material_query.strip().lower()
        hay = " ".join(
            [
                str(pt.get("fuel", "")),
                " ".join(str(x) for x in pt.get("fuel_materials", [])),
                str(pt.get("sample_geometry") or ""),
                str(pt.get("note") or ""),
            ]
        ).lower()
        if q_mat not in hay:
            return False
    if geometry_query and geometry_query.strip():
        q_geo = geometry_query.strip().lower()
        geo_hay = f"{pt.get('sample_geometry') or ''} {pt.get('fuel') or ''}".lower()
        if q_geo not in geo_hay:
            return False
    if airflow_min is not None:
        af = pt.get("airflow_cm_s")
        if af is None or af < airflow_min:
            return False
    if airflow_max is not None:
        af = pt.get("airflow_cm_s")
        if af is None or af > airflow_max:
            return False
    if ignition_query and ignition_query.strip():
        q_ign = ignition_query.strip().lower()
        ign_hay = f"{pt.get('ignition_condition') or ''} {pt.get('outcome') or ''} {pt.get('note') or ''}".lower()
        if q_ign not in ign_hay:
            return False
    if temperature_query and temperature_query.strip():
        q_temp = temperature_query.strip().lower()
        temp_hay = f"{pt.get('temperature_k') or ''} {pt.get('note') or ''} {pt.get('sensors') or ''}".lower()
        if q_temp not in temp_hay:
            return False
    if outcome_filter and outcome_filter.lower() != "all":
        q_out = outcome_filter.lower().strip()
        if q_out == "usable_only":
            if not pt.get("has_usable_outcome"):
                return False
        elif q_out in ("unknown", "not_reported", "missing"):
            if pt.get("has_usable_outcome"):
                return False
        elif q_out not in str(pt.get("outcome") or "").lower():
            return False
    return True


PRIMARY_RECORD_CATEGORIES: tuple[str, ...] = (
    "exact_match",
    "close_match",
    "o2_only_match",
    "pressure_only_match",
    "missing_both_axes",
    "outside_window",
)


def classify_record(
    pt: dict[str, Any],
    target_o2: float,
    target_atm: float,
    tolerance_o2: float,
    tolerance_atm: float,
    exact_o2: float,
    exact_atm: float,
) -> dict[str, Any]:
    """Canonical 6-bucket primary classification for one experimental record.

    Mutually exclusive primary categories:
      1. ``exact_match``        (both O2 and P reported, within exact window)
      2. ``close_match``        (both O2 and P reported, within tolerance window, not exact)
      3. ``o2_only_match``      (O2 within window, P out-of-window or missing)
      4. ``pressure_only_match``(P within window, O2 out-of-window or missing)
      5. ``missing_both_axes``  (both O2 and P missing / not reported)
      6. ``outside_window``     (at least one axis reported and all reported axes outside tolerance)

    Secondary tags track axis completeness without ever double-counting totals.
    """
    o2_val = pt.get("oxygen_pct")
    p_val = pt.get("pressure_atm")
    has_o2 = o2_val is not None
    has_p = p_val is not None

    d_o2 = round(abs(o2_val - target_o2), 2) if has_o2 else None
    d_atm = round(abs(p_val - target_atm), 4) if has_p else None
    o2_in_win = d_o2 is not None and d_o2 <= tolerance_o2 + 1e-9
    p_in_win = d_atm is not None and d_atm <= tolerance_atm + 1e-9
    o2_exact = d_o2 is not None and d_o2 <= exact_o2 + 1e-9
    p_exact = d_atm is not None and d_atm <= exact_atm + 1e-9

    if has_o2 and has_p:
        axis_completeness = "both_axes"
    elif has_o2 and not has_p:
        axis_completeness = "missing_pressure"
    elif not has_o2 and has_p:
        axis_completeness = "missing_oxygen"
    else:
        axis_completeness = "missing_both"

    if not has_o2 and not has_p:
        primary = "missing_both_axes"
        reason = "Neither oxygen concentration nor total pressure was reported."
    elif o2_exact and p_exact:
        primary = "exact_match"
        reason = f"Both O2 (±{exact_o2:.1f}%) and pressure (±{exact_atm:.3f} atm) lie within exact window."
    elif o2_in_win and p_in_win:
        primary = "close_match"
        reason = f"Both O2 (±{tolerance_o2:.1f}%) and pressure (±{tolerance_atm:.2f} atm) lie within tolerance window."
    elif o2_in_win and not p_in_win:
        primary = "o2_only_match"
        reason = (
            "O2 matches window; chamber pressure is not reported (p n/a)."
            if not has_p
            else "O2 matches window; chamber pressure lies outside tolerance."
        )
    elif p_in_win and not o2_in_win:
        primary = "pressure_only_match"
        reason = (
            "Pressure matches window; O2 concentration is not reported."
            if not has_o2
            else "Pressure matches window; O2 concentration lies outside tolerance."
        )
    else:
        primary = "outside_window"
        reason = "All reported atmospheric axes fall outside the selected tolerance window."

    return {
        "primary_category": primary,
        "axis_completeness": axis_completeness,
        "is_missing_pressure": not has_p,
        "is_missing_oxygen": not has_o2,
        "o2_in_window": o2_in_win,
        "pressure_in_window": p_in_win,
        "abs_delta_o2": d_o2,
        "abs_delta_atm": d_atm,
        "delta_o2_pct": round(o2_val - target_o2, 2) if has_o2 else None,
        "delta_atm": round(p_val - target_atm, 4) if has_p else None,
        "normalized_distance": (
            _normalized_distance(o2_val, p_val, target_o2, target_atm)
            if (has_o2 and has_p)
            else 999.0
        ),
        "reason": reason,
    }


def compare_record_to_scenario(
    record: dict[str, Any],
    *,
    target_o2: float,
    target_atm: float,
    target_gravity_g: float = 0.0,
    target_material: Optional[str] = None,
    target_geometry: Optional[str] = None,
    target_airflow_cm_s: Optional[float] = None,
    tolerance_o2: float = 5.0,
    tolerance_atm: float = 0.15,
) -> list[dict[str, str]]:
    """Compare an individual evidence record against the target habitat scenario across 10 dimensions."""
    comparisons: list[dict[str, str]] = []

    rec_o2 = record.get("oxygen_pct")
    if rec_o2 is None:
        comparisons.append({"dimension": "Oxygen (% O₂)", "experiment": "Not reported", "target": f"{target_o2:.1f}%", "status": "unknown"})
    else:
        d_o2 = abs(rec_o2 - target_o2)
        comparisons.append({
            "dimension": "Oxygen (% O₂)",
            "experiment": f"{rec_o2:.2f}%",
            "target": f"{target_o2:.1f}%",
            "status": "match" if d_o2 <= 0.5 else ("close" if d_o2 <= tolerance_o2 else "mismatch"),
        })

    rec_atm = record.get("pressure_atm")
    if rec_atm is None:
        comparisons.append({"dimension": "Total Pressure", "experiment": "Not reported", "target": f"{target_atm:.3f} atm", "status": "unknown"})
    else:
        d_p = abs(rec_atm - target_atm)
        comparisons.append({
            "dimension": "Total Pressure",
            "experiment": f"{rec_atm:.3f} atm ({record.get('pressure_psi', 0):.1f} psi)",
            "target": f"{target_atm:.3f} atm ({atm_to_psi(target_atm):.1f} psi)",
            "status": "match" if d_p <= 0.02 else ("close" if d_p <= tolerance_atm else "mismatch"),
        })

    rec_g = record.get("gravity_g")
    rec_g_label = record.get("gravity", "MICROGRAVITY")
    if rec_g is None:
        g_status = "proxy" if rec_g_label == "SIMULATED_PARTIAL" else "unknown"
        g_exp = f"{rec_g_label} (E-field simulated in 0g)"
    else:
        g_diff = abs(rec_g - target_gravity_g)
        g_status = "match" if g_diff <= 0.03 else "mismatch"
        g_exp = f"{rec_g:.3f}g ({rec_g_label})"
    comparisons.append({
        "dimension": "Gravity",
        "experiment": g_exp,
        "target": f"{target_gravity_g:.3f}g",
        "status": g_status,
    })

    rec_fuel = str(record.get("fuel") or "Not reported")
    if target_material and target_material.strip():
        tokens = [t.strip().lower() for t in target_material.replace("/", ",").split(",") if t.strip()]
        mat_match = any(tok in rec_fuel.lower() for tok in tokens)
        mat_status = "match" if mat_match else "mismatch"
    else:
        mat_status = "context"
    comparisons.append({
        "dimension": "Fuel / Material",
        "experiment": rec_fuel,
        "target": target_material or "Any spacecraft fuel",
        "status": mat_status,
    })

    rec_geo = record.get("sample_geometry") or "Not reported"
    if target_geometry and target_geometry.strip():
        geo_status = "unknown" if rec_geo == "Not reported" else ("match" if target_geometry.strip().lower() in rec_geo.lower() else "mismatch")
    else:
        geo_status = "unknown" if rec_geo == "Not reported" else "context"
    comparisons.append({
        "dimension": "Sample Geometry",
        "experiment": rec_geo,
        "target": target_geometry or "Not constrained",
        "status": geo_status,
    })

    rec_af = record.get("airflow_cm_s")
    if rec_af is None:
        af_status = "unknown"
        af_exp = "Not reported"
    else:
        af_exp = f"{rec_af:.2f} cm/s"
        if target_airflow_cm_s is None:
            af_status = "context"
        else:
            af_diff = abs(rec_af - target_airflow_cm_s)
            af_status = "match" if af_diff <= 2.0 else ("close" if af_diff <= 10.0 else "mismatch")
    comparisons.append({
        "dimension": "Airflow",
        "experiment": af_exp,
        "target": f"{target_airflow_cm_s:.1f} cm/s" if target_airflow_cm_s is not None else "Not constrained",
        "status": af_status,
    })

    comparisons.append({
        "dimension": "Temperature",
        "experiment": f"{record['temperature_k']} K" if record.get("temperature_k") is not None else "Not reported",
        "target": "Ambient cabin (~295 K)",
        "status": "unknown" if record.get("temperature_k") is None else "context",
    })
    comparisons.append({
        "dimension": "Ignition Conditions",
        "experiment": record.get("ignition_condition") or "Not reported",
        "target": "Scenario ignition source",
        "status": "context" if record.get("ignition_condition") else "unknown",
    })
    comparisons.append({
        "dimension": "Combustion Mechanism",
        "experiment": record.get("combustion_mechanism") or "Not reported",
        "target": "Material flame spread / extinction",
        "status": "context",
    })
    comparisons.append({
        "dimension": "Hardware & Measurement",
        "experiment": f"{record.get('hardware_facility', 'Unknown')} · {record.get('measurement_type', 'Run')}",
        "target": "Habitat fire safety validation",
        "status": "context",
    })

    return comparisons


COVERAGE_MATRIX_STATUSES: tuple[str, ...] = (
    "direct_experimental_coverage",
    "partial_coverage",
    "proxy_evidence",
    "simulation_only_coverage",
    "no_evidence",
)


def build_research_coverage_matrix(
    runs: list[dict[str, Any]],
    matrix_conditions: list[dict[str, Any]],
    planned_conditions: list[dict[str, Any]],
    simulation_conditions: Optional[list[dict[str, Any]]] = None,
) -> dict[str, Any]:
    """Build a multi-regime scientific coverage matrix distinguishing executed runs, matrices, planned missions, and simulations."""
    sim_conds = list(simulation_conditions or [])
    if not sim_conds:
        try:
            sim_conds = list(get_scientific_data_engine().simulation_conditions)
        except Exception:
            sim_conds = []

    regime_specs = [
        {
            "regime_id": "iss_normoxic_0g",
            "label": "ISS Cabin Normoxic (21% O2, 1.0 atm, 0.00g)",
            "gravity_target": "0.00g Microgravity",
            "o2_range": (19.0, 23.0),
            "p_range_atm": (0.90, 1.10),
            "gravity_match": lambda g: g == "MICROGRAVITY",
            "sim_preset": "iss",
        },
        {
            "regime_id": "exploration_10_2psi_0g",
            "label": "Exploration 10.2 psi Enriched (28–36% O2, 0.55–0.75 atm, 0.00g)",
            "gravity_target": "0.00g Microgravity",
            "o2_range": (28.0, 36.0),
            "p_range_atm": (0.55, 0.75),
            "gravity_match": lambda g: g == "MICROGRAVITY",
            "sim_preset": "test_std",
        },
        {
            "regime_id": "moon_base_0_165g",
            "label": "Lunar Habitat (34% O2, 8.2 psi / 0.558 atm, 0.165g)",
            "gravity_target": "0.165g Partial Lunar",
            "o2_range": (31.0, 37.0),
            "p_range_atm": (0.48, 0.65),
            "gravity_match": lambda g: g == "PARTIAL_LUNAR",
            "sim_preset": "moon_base",
        },
        {
            "regime_id": "mars_habitat_0_38g",
            "label": "Mars Habitat & Surface (0.38g)",
            "gravity_target": "0.38g Partial Mars",
            "o2_range": (20.0, 36.0),
            "p_range_atm": (0.001, 1.05),
            "gravity_match": lambda g: g == "PARTIAL_MARS",
            "sim_preset": "mars_surface",
        },
        {
            "regime_id": "eva_spacesuit",
            "label": "EVA Spacesuit Pure-O2 Hypobaric (95–100% O2, ~0.29 atm, 0–0.165g)",
            "gravity_target": "0.00g / 0.165g EVA",
            "o2_range": (90.0, 100.0),
            "p_range_atm": (0.20, 0.45),
            "gravity_match": lambda g: g in ("MICROGRAVITY", "PARTIAL_LUNAR"),
            "sim_preset": "spacesuit",
        },
        {
            "regime_id": "high_pressure_0g",
            "label": "Elevated Pressure Microgravity (>1.5 atm, 0.00g)",
            "gravity_target": "0.00g Microgravity",
            "o2_range": (12.0, 40.0),
            "p_range_atm": (1.50, 5.50),
            "gravity_match": lambda g: g == "MICROGRAVITY",
            "sim_preset": None,
        },
        {
            "regime_id": "acme_efield_simulated_partial",
            "label": "Simulated Partial-g via ACME E-Field (Gaseous Jets, 1.0 atm)",
            "gravity_target": "SIMULATED_PARTIAL (Ionic Wind in 0g)",
            "o2_range": (15.0, 30.0),
            "p_range_atm": (0.85, 1.15),
            "gravity_match": lambda g: g == "SIMULATED_PARTIAL",
            "sim_preset": None,
        },
        {
            "regime_id": "saffire_large_scale_0g",
            "label": "Large-Scale Spacecraft Enclosure Fires (Saffire IV–VI, 0.00g)",
            "gravity_target": "0.00g Microgravity",
            "o2_range": (18.0, 27.0),
            "p_range_atm": (0.70, 1.05),
            "gravity_match": lambda g: g == "MICROGRAVITY",
            "acronym_filter": "SAFFIRE",
            "sim_preset": None,
        },
        {
            "regime_id": "quiescent_low_flow_0g",
            "label": "Quiescent Microgravity Diffusion/Cool Flames (0 <= u < 0.5 cm/s)",
            "gravity_target": "0.00g Microgravity",
            "o2_range": (12.0, 45.0),
            "p_range_atm": (0.40, 2.00),
            "gravity_match": lambda g: g == "MICROGRAVITY",
            "airflow_max": 0.5,
            "sim_preset": None,
        },
        {
            "regime_id": "aerosol_smoke_detection_0g",
            "label": "Particulate / Aerosol / Smoke Detection (0.00g)",
            "gravity_target": "0.00g Microgravity",
            "o2_range": (18.0, 25.0),
            "p_range_atm": (0.90, 1.10),
            "gravity_match": lambda g: g == "MICROGRAVITY",
            "aerosol_only": True,
            "sim_preset": None,
        },
    ]

    cells: list[dict[str, Any]] = []
    for spec in regime_specs:
        o2_lo, o2_hi = spec["o2_range"]
        p_lo, p_hi = spec["p_range_atm"]
        g_fn = spec["gravity_match"]
        acr_req = spec.get("acronym_filter")
        af_cap = spec.get("airflow_max")
        aerosol_req = bool(spec.get("aerosol_only"))

        def _in_box(pt: dict[str, Any], *, check_gravity: bool = True) -> bool:
            o2 = pt.get("oxygen_pct")
            p = pt.get("pressure_atm")
            if o2 is None or p is None:
                return False
            if not (o2_lo <= o2 <= o2_hi and p_lo <= p <= p_hi):
                return False
            if check_gravity and not g_fn(str(pt.get("gravity", "")).upper()):
                return False
            if acr_req and acr_req.lower() not in str(pt.get("acronym", "")).lower():
                return False
            if af_cap is not None:
                af = pt.get("airflow_cm_s")
                if af is None or af >= af_cap:
                    return False
            if aerosol_req:
                phases = [str(x).lower() for x in pt.get("fuel_phases", [])]
                acr = str(pt.get("acronym") or "").upper()
                if not any(t in phases for t in ("dust", "aerosol", "smoke")) and acr not in ("SAME", "SAME-R", "DAFT", "DAFT-2"):
                    return False
            return True

        direct_runs = [r for r in runs if _in_box(r, check_gravity=True)]
        proxy_o2p_runs = [r for r in runs if _in_box(r, check_gravity=False)] if not direct_runs else []
        direct_matrix = [m for m in matrix_conditions if _in_box(m, check_gravity=True)]
        proxy_matrix = [m for m in matrix_conditions if _in_box(m, check_gravity=False)] if not direct_matrix else []
        planned_hits = [p for p in planned_conditions if _in_box(p, check_gravity=True) or (spec["regime_id"] == "moon_base_0_165g" and p.get("gravity") == "PARTIAL_LUNAR")]
        sim_hits = [s for s in sim_conds if s.get("preset_id") == spec.get("sim_preset")]

        n_direct = len(direct_runs)
        n_mat = len(direct_matrix)
        n_proxy = len(proxy_o2p_runs)
        n_planned = len(planned_hits)
        n_sim = len(sim_hits)

        if n_direct >= 5:
            status = "direct_experimental_coverage"
            note = f"{n_direct} executed runs ({n_mat} matrix conditions) directly verify gravity + O2 + P window."
        elif n_direct >= 1 or n_mat >= 1:
            status = "partial_coverage"
            note = f"Limited direct coverage: {n_direct} executed runs, {n_mat} matrix conditions (narrow material/airflow span)."
        elif n_proxy >= 1 or len(proxy_matrix) >= 1:
            status = "proxy_evidence"
            note = f"0 direct runs at {spec['gravity_target']}; {n_proxy} 0.00g runs share the O2-P band as non-validating proxy ({n_planned} planned, {n_sim} simulation reference)."
        elif n_sim >= 1:
            status = "simulation_only_coverage"
            note = f"0 executed runs and 0 proxy O2-P runs; covered ONLY by deterministic simulation target ({n_sim} sim spec, {n_planned} planned)."
        else:
            status = "no_evidence"
            note = "0 executed runs, 0 matrix conditions, and 0 matching proxy points."

        cells.append({
            "regime_id": spec["regime_id"],
            "label": spec["label"],
            "gravity_target": spec["gravity_target"],
            "coverage_status": status,
            "executed_runs_count": n_direct,
            "matrix_conditions_count": n_mat,
            "proxy_o2p_runs_count": n_proxy,
            "planned_conditions_count": n_planned,
            "simulation_conditions_count": n_sim,
            "note": note,
        })

    return {
        "allowed_statuses": list(COVERAGE_MATRIX_STATUSES),
        "cells": cells,
        "summary_counts": {st: sum(1 for c in cells if c["coverage_status"] == st) for st in COVERAGE_MATRIX_STATUSES},
    }


def analyze_evidence_gaps(
    all_runs: list[dict[str, Any]],
    matching_runs: list[dict[str, Any]],
    o2_only_runs: list[dict[str, Any]],
    p_only_runs: list[dict[str, Any]],
    planned_points: list[dict[str, Any]],
    *,
    target_o2: float,
    target_atm: float,
    target_gravity_g: float,
    target_material: Optional[str] = None,
    target_geometry: Optional[str] = None,
    target_airflow_cm_s: Optional[float] = None,
    tolerance_o2: float = 5.0,
    tolerance_atm: float = 0.15,
    target_diluent: Optional[str] = "N2",
    target_temperature_k: Optional[float] = 295.0,
    target_ignition: Optional[str] = None,
    target_boundary: Optional[str] = None,
    all_matrix_conditions: Optional[list[dict[str, Any]]] = None,
    simulation_conditions: Optional[list[dict[str, Any]]] = None,
) -> dict[str, Any]:
    """Perform 10-dimension Scientific Evidence Gap Analysis & Coverage Matrix evaluation."""
    target_psi = atm_to_psi(target_atm)
    mat_tokens = (
        [t.strip().lower() for t in target_material.replace("/", ",").split(",") if t.strip()]
        if target_material and target_material.strip()
        else []
    )

    def _matches_mat(r: dict[str, Any]) -> bool:
        if not mat_tokens:
            return False
        hay = f"{r.get('fuel', '')} {' '.join(r.get('fuel_materials', []))} {r.get('note') or ''}".lower()
        return any(tok in hay for tok in mat_tokens)

    o2_support_count = len(matching_runs) + len(o2_only_runs)
    p_support_count = len(matching_runs) + len(p_only_runs)

    mat_all = [r for r in all_runs if _matches_mat(r)] if mat_tokens else []
    mat_in_box = [r for r in matching_runs if _matches_mat(r)] if mat_tokens else []

    diluent_req = (target_diluent or "N2").strip().upper()
    diluent_in_box = [r for r in matching_runs if r.get("diluent") and diluent_req in str(r.get("diluent")).upper()]
    diluent_reported_in_box = [r for r in matching_runs if r.get("diluent") is not None]

    geo_in_box = [
        r
        for r in matching_runs
        if r.get("sample_geometry")
        and (not target_geometry or target_geometry.strip().lower() in str(r.get("sample_geometry")).lower())
    ]

    airflow_in_box = [
        r
        for r in matching_runs
        if r.get("airflow_cm_s") is not None
        and (target_airflow_cm_s is None or abs(r["airflow_cm_s"] - target_airflow_cm_s) <= 10.0)
    ]

    temp_in_box = [r for r in matching_runs if r.get("temperature_k") is not None]
    ign_in_box = [
        r
        for r in matching_runs
        if r.get("ignition_condition")
        and (not target_ignition or target_ignition.strip().lower() in str(r.get("ignition_condition")).lower())
    ]
    boundary_in_box = [
        r
        for r in matching_runs
        if r.get("test_type")
        and (not target_boundary or target_boundary.strip().lower() in f"{r.get('test_type')} {r.get('note') or ''}".lower())
    ]

    direct_gravity_runs = [
        r
        for r in all_runs
        if r.get("gravity_g") is not None and abs(r["gravity_g"] - target_gravity_g) <= 0.03
    ]
    direct_gravity_in_box = [
        r
        for r in matching_runs
        if r.get("gravity_g") is not None and abs(r["gravity_g"] - target_gravity_g) <= 0.03
    ]
    simulated_partial_runs = [r for r in all_runs if r.get("gravity") == "SIMULATED_PARTIAL"]

    is_partial_g_target = 0.03 < target_gravity_g < 0.95
    if is_partial_g_target:
        grav_regime = f"Lunar partial gravity ({target_gravity_g:.3f}g)" if target_gravity_g < 0.25 else f"Martian/intermediate partial gravity ({target_gravity_g:.3f}g)"
        gravity_statement = (
            f"0 direct experimental runs exist at {grav_regime}. All {len(matching_runs)} O2-P matching runs "
            f"were performed in 0.00g microgravity (and {len(simulated_partial_runs)} ACME E-FIELD runs simulated "
            f"partial-g with electric fields on gas jets at 1.00 atm). Microgravity measurements cannot be treated "
            f"as direct validation of partial-gravity flame spread or buoyant convection."
        )
    elif target_gravity_g <= 0.03:
        gravity_statement = (
            f"{len(direct_gravity_in_box)} matching O2-P runs were conducted directly in 0.00g microgravity."
            if direct_gravity_in_box
            else f"Target is 0.00g microgravity; {len(direct_gravity_runs)} microgravity runs exist in the database outside the current O2-P window."
        )
    else:
        gravity_statement = (
            "0 Earth-gravity (1.00g) baseline runs are included in this spaceflight dataset; "
            "only 0.00g microgravity and simulated partial-g flight runs are indexed."
        )

    dimensions: list[dict[str, Any]] = [
        {
            "parameter": "Oxygen Concentration",
            "target": f"{target_o2:.1f}% O2",
            "status": "supported" if o2_support_count >= 5 else ("partial" if o2_support_count > 0 else "unsupported"),
            "count": o2_support_count,
            "detail": (
                f"{o2_support_count} experimental runs fall within +-{tolerance_o2:.1f}% of {target_o2:.1f}% O2 ({len(matching_runs)} also match pressure)."
                if o2_support_count > 0
                else f"0 experimental runs exist within +-{tolerance_o2:.1f}% of {target_o2:.1f}% O2 (database span: 12.0%-85.0% O2)."
            ),
        },
        {
            "parameter": "Total Pressure",
            "target": f"{target_atm:.3f} atm ({target_psi:.1f} psi)",
            "status": "supported" if p_support_count >= 5 else ("partial" if p_support_count > 0 else "unsupported"),
            "count": p_support_count,
            "detail": (
                f"{p_support_count} experimental runs fall within +-{tolerance_atm:.2f} atm of {target_atm:.3f} atm."
                if p_support_count > 0
                else f"0 experimental runs fall within +-{tolerance_atm:.2f} atm of {target_atm:.3f} atm (database span: 0.426-5.000 atm)."
            ),
        },
        {
            "parameter": "Diluent Composition",
            "target": target_diluent or "N2 (cabin balance)",
            "status": "supported" if len(diluent_in_box) >= 2 else ("partial" if len(diluent_reported_in_box) > 0 else "unsupported"),
            "count": len(diluent_in_box),
            "detail": (
                f"{len(diluent_in_box)}/{len(matching_runs)} matching O2-P runs explicitly report '{diluent_req}' diluent ({len(matching_runs) - len(diluent_reported_in_box)} rows leave diluent unreported — never assumed N2)."
                if matching_runs
                else "0 matching O2-P runs report verified diluent composition."
            ),
        },
        {
            "parameter": "Gravity Regime",
            "target": f"{target_gravity_g:.3f}g",
            "status": "supported" if len(direct_gravity_in_box) >= 2 else ("partial" if len(direct_gravity_runs) > 0 else "unsupported"),
            "count": len(direct_gravity_in_box),
            "detail": gravity_statement,
        },
        {
            "parameter": "Material / Fuel",
            "target": target_material or "Unspecified",
            "status": (
                "not_specified"
                if not mat_tokens
                else ("supported" if len(mat_in_box) >= 2 else ("partial" if len(mat_all) > 0 else "unsupported"))
            ),
            "count": len(mat_in_box) if mat_tokens else len(matching_runs),
            "detail": (
                "Specify a target material (e.g., PMMA, SIBAL, Nomex) to evaluate material-level support."
                if not mat_tokens
                else f"{len(mat_in_box)} runs match '{target_material}' inside the O2-P box ({len(mat_all)} total across dataset)."
            ),
        },
        {
            "parameter": "Sample Geometry",
            "target": target_geometry or "Compatible specimen geometry",
            "status": "supported" if len(geo_in_box) >= 2 else ("partial" if len(geo_in_box) == 1 else "unsupported"),
            "count": len(geo_in_box),
            "detail": (
                f"{len(geo_in_box)} matching O2-P runs include explicit compatible sample geometry metadata."
                if geo_in_box
                else "No matching O2-P runs verify the requested sample thickness/geometry."
            ),
        },
        {
            "parameter": "Airflow / Ventilation",
            "target": f"{target_airflow_cm_s:.1f} cm/s" if target_airflow_cm_s is not None else "Explicit airflow",
            "status": "supported" if len(airflow_in_box) >= 2 else ("partial" if len(airflow_in_box) == 1 else "unsupported"),
            "count": len(airflow_in_box),
            "detail": (
                f"{len(airflow_in_box)} matching O2-P runs report compatible airflow velocities."
                if airflow_in_box
                else "Matching O2-P runs either omit airflow telemetry or differ from target ventilation speed."
            ),
        },
        {
            "parameter": "Ambient Temperature",
            "target": f"{target_temperature_k:.0f} K" if target_temperature_k is not None else "~295 K cabin ambient",
            "status": "supported" if len(temp_in_box) >= 5 else ("partial" if len(temp_in_box) > 0 else "unsupported"),
            "count": len(temp_in_box),
            "detail": (
                f"{len(temp_in_box)}/{len(matching_runs)} matching runs include explicit temperature telemetry."
                if temp_in_box
                else "Matching O2-P runs omit explicit ambient/preheat temperature measurements (temperature_k = NOT_REPORTED)."
            ),
        },
        {
            "parameter": "Ignition Source & Energy",
            "target": target_ignition or "Hot-wire / surface igniter",
            "status": "supported" if len(ign_in_box) >= 2 else ("partial" if len(ign_in_box) == 1 else "unsupported"),
            "count": len(ign_in_box),
            "detail": (
                f"{len(ign_in_box)} matching O2-P runs record explicit ignition mechanism metadata."
                if ign_in_box
                else "Ignition energy, contact flux, and igniter geometry are unreported across matching CSV runs."
            ),
        },
        {
            "parameter": "Boundary Conditions & Scale",
            "target": target_boundary or "Spacecraft enclosure / ducted coupon",
            "status": "supported" if len(boundary_in_box) >= 5 else ("partial" if len(boundary_in_box) > 0 else "unsupported"),
            "count": len(boundary_in_box),
            "detail": (
                f"{len(boundary_in_box)} matching runs record chamber/duct test configuration; radiant wall losses differ from open habitats."
                if boundary_in_box
                else "No matching O2-P runs specify wall radiation or enclosure blockage boundary conditions matching the target habitat."
            ),
        },
    ]

    supported = [d["parameter"] for d in dimensions if d["status"] == "supported"]
    indirect = [d["parameter"] for d in dimensions if d["status"] == "partial"]
    unsupported = [d["parameter"] for d in dimensions if d["status"] == "unsupported"]

    recommendations: list[str] = []
    if is_partial_g_target:
        planned_names = ", ".join(sorted({p["acronym"] for p in planned_points})) or "LUCI / FM2"
        recommendations.append(
            f"Conduct partial-gravity ({target_gravity_g:.3f}g) solid-fuel flammability tests (such as planned {planned_names}) at {target_o2:.1f}% O2 and {target_psi:.1f} psi to bridge the 0g->{target_gravity_g:.3f}g buoyancy gap."
        )
    if mat_tokens and len(mat_in_box) == 0:
        recommendations.append(
            f"Test {target_material} specifically at {target_o2:.1f}% O2 / {target_psi:.1f} psi; existing {len(mat_all)} '{target_material}' runs were conducted at other atmospheric conditions."
        )
    if len(airflow_in_box) == 0:
        recommendations.append(
            "Measure forced-convection flame spread across 0-30 cm/s ventilation velocities under target atmosphere pressure."
        )
    if o2_support_count == 0:
        recommendations.append(
            f"Acquire experimental combustion measurements near {target_o2:.1f}% O2 (outside current 12%-85% O2 experimental coverage)."
        )
    if not recommendations:
        recommendations.append(
            "Verify ignition energy, specimen thickness, ambient temperature, and gas-product (CO/CO2) telemetry across replicate runs before generalizing."
        )

    coverage_matrix = build_research_coverage_matrix(
        all_runs,
        list(all_matrix_conditions or []),
        planned_points,
        simulation_conditions,
    )

    hyp_badge = "HYPOTHETICAL RESEARCH PROPOSAL — NOT AN APPROVED NASA EXPERIMENT"
    hypothetical_proposals: list[dict[str, Any]] = []
    if is_partial_g_target and len(direct_gravity_runs) == 0:
        prox_list = sorted({r.get("acronym", "") for r in matching_runs[:20] if r.get("acronym")}) or ["0g proxies"]
        hypothetical_proposals.append({
            "proposal_id": "PROP-PARTIAL-G-SOLID",
            "is_hypothetical": True,
            "is_approved_nasa_experiment": False,
            "proposal_badge": hyp_badge,
            "title": f"Partial-Gravity ({target_gravity_g:.3f}g) Solid Polymer & Textile Flammability Benchmark",
            "research_gap": f"Partial-gravity ({target_gravity_g:.3f}g) solid & multi-material flammability dynamics",
            "identified_gap": ["Gravity Regime", "Boundary Conditions & Scale", "Ambient Temperature"],
            "target_regime": {
                "o2_pct": target_o2,
                "pressure_atm": round(target_atm, 4),
                "pressure_psi": round(target_psi, 2),
                "gravity_g": target_gravity_g,
                "material": target_material or "PMMA / SIBAL / Nomex coupon matrix",
                "geometry": target_geometry or "1-3 mm thin sheet & 5 mm thick PMMA slab",
                "airflow_cm_s": f"0-30 cm/s (bracketing {target_airflow_cm_s:.1f} cm/s)" if target_airflow_cm_s is not None else "0, 5, 15, 30 cm/s",
            },
            "proposed_parameters": {
                "o2_pct": target_o2,
                "pressure_atm": round(target_atm, 4),
                "pressure_psi": round(target_psi, 2),
                "gravity_g": target_gravity_g,
                "material": target_material or "PMMA / SIBAL / Nomex coupon matrix",
                "geometry": target_geometry or "1-3 mm thin sheet & 5 mm thick PMMA slab",
                "airflow_cm_s": f"0-30 cm/s (bracketing {target_airflow_cm_s:.1f} cm/s)" if target_airflow_cm_s is not None else "0, 5, 15, 30 cm/s",
            },
            "scientific_rationale": (
                f"Natural buoyant flow velocity scales roughly as sqrt(g*beta*dT*L), shifting opposed- vs concurrent-flow flame spread "
                f"in a way 0.00g drop-tower or ISS flights cannot reproduce at {target_gravity_g:.3f}g."
            ),
            "scientific_justification": (
                f"Natural buoyant flow velocity scales roughly as sqrt(g*beta*dT*L), shifting opposed- vs concurrent-flow flame spread "
                f"in a way 0.00g drop-tower or ISS flights cannot reproduce at {target_gravity_g:.3f}g."
            ),
            "supporting_background_evidence": (
                f"{len(matching_runs)} 0.00g runs match O2-P window ({', '.join(prox_list[:4])}), plus planned LUCI/FM2 metadata; 0 executed runs at {target_gravity_g:.3f}g."
            ),
            "existing_supporting_evidence": (
                f"{len(matching_runs)} 0.00g runs match O2-P window ({', '.join(prox_list[:4])}), plus planned LUCI/FM2 metadata; 0 executed runs at {target_gravity_g:.3f}g."
            ),
            "required_measurements": ["Partial-g flame spread rate (mm/s)", "Ignition delay time (s)", "CO/CO2 yields", "Surface & ambient temperature (K)", "Heat release rate (W)"],
            "missing_measurements": ["Partial-g flame spread rate", "Ignition delay time", "CO/CO2 species yields", "Ambient temperature (K)", "Heat release rate (W)"],
            "primary_independent_variables": ["Gravity level (0.165g / 0.38g)", "O2 concentration (%)", "Total pressure (psi)", "Forced ventilation (cm/s)", "Sample thickness (mm)"],
            "validation_criteria": "Direct repeatable steady spread / self-extinction boundary measurements across >=3 replicate coupons per airflow setting.",
            "expected_research_value": f"Anchors Roper/Ronney extrapolation envelopes between 0.00g and 1.00g specifically at {target_o2:.1f}% O2 / {target_psi:.1f} psi.",
            "limitations": "Hypothetical concept requiring partial-gravity centrifuge or lunar/Martian surface testbed (e.g., future LUCI/FM2 hardware).",
            "feasibility_note": "Aligns cleanly with planned SoFIE LUCI/FM2 optical diagnostic architecture once manifested.",
        })

    if mat_tokens and len(mat_in_box) == 0:
        hypothetical_proposals.append({
            "proposal_id": "PROP-MATERIAL-ENV",
            "is_hypothetical": True,
            "is_approved_nasa_experiment": False,
            "proposal_badge": hyp_badge,
            "title": f"Material-Specific Flammability Qualification for '{target_material}' at Target Atmosphere",
            "research_gap": f"Direct flammability validation of '{target_material}' at target atmosphere",
            "identified_gap": ["Material / Fuel", "Sample Geometry", "Ignition Source & Energy"],
            "target_regime": {
                "o2_pct": target_o2,
                "pressure_atm": round(target_atm, 4),
                "pressure_psi": round(target_psi, 2),
                "gravity_g": target_gravity_g,
                "material": target_material,
                "geometry": target_geometry or "Standardized NASA-STD-6001 upward & opposed strips",
                "airflow_cm_s": target_airflow_cm_s if target_airflow_cm_s is not None else 10.0,
            },
            "proposed_parameters": {
                "o2_pct": target_o2,
                "pressure_atm": round(target_atm, 4),
                "pressure_psi": round(target_psi, 2),
                "gravity_g": target_gravity_g,
                "material": target_material,
                "geometry": target_geometry or "Standardized NASA-STD-6001 upward & opposed strips",
                "airflow_cm_s": target_airflow_cm_s if target_airflow_cm_s is not None else 10.0,
            },
            "scientific_rationale": "Pyrolysis temperature, char formation, and soot emissivity vary sharply between PMMA, cotton-fiberglass, Nomex, and gaseous fuels.",
            "scientific_justification": "Pyrolysis temperature, char formation, and soot emissivity vary sharply between PMMA, cotton-fiberglass, Nomex, and gaseous fuels.",
            "supporting_background_evidence": f"{len(mat_all)} runs with '{target_material}' exist elsewhere in the database, but 0 fall inside the active O2-P tolerance box.",
            "existing_supporting_evidence": f"{len(mat_all)} runs with '{target_material}' exist elsewhere in the database, but 0 fall inside the active O2-P tolerance box.",
            "required_measurements": [f"{target_material} critical O2 quenching limit at {target_psi:.1f} psi", "Mass loss rate (g/s)", "Self-extinguishment length (mm)"],
            "missing_measurements": [f"{target_material} critical O2 quenching limit at {target_psi:.1f} psi", "Mass loss rate", "Self-extinguishment threshold"],
            "primary_independent_variables": ["Material thickness", "O2 partial pressure", "Igniter thermal flux"],
            "validation_criteria": "Bracketing burn vs self-extinguishment across at least two igniter orientations and sample thicknesses.",
            "expected_research_value": "Eliminates cross-material substitution errors when screening spacecraft cabin polymers.",
            "limitations": "Hypothetical proposal: sample holder thermal sink and enclosure radiative losses must match hardware end-use.",
            "feasibility_note": "Adaptable to BASS-II / SoFIE MIST coupon carousel hardware.",
        })

    if len(airflow_in_box) == 0:
        hypothetical_proposals.append({
            "proposal_id": "PROP-AIRFLOW-SWEEP",
            "is_hypothetical": True,
            "is_approved_nasa_experiment": False,
            "proposal_badge": hyp_badge,
            "title": "Low-to-Moderate Forced Ventilation Flame Spread & Blowoff Matrix",
            "research_gap": "Forced-convection ECLSS ventilation sweep inside target atmosphere",
            "identified_gap": ["Airflow / Ventilation", "Boundary Conditions & Scale"],
            "target_regime": {
                "o2_pct": target_o2,
                "pressure_atm": round(target_atm, 4),
                "pressure_psi": round(target_psi, 2),
                "gravity_g": target_gravity_g,
                "material": target_material or "Thin cellulosic & solid PMMA",
                "geometry": target_geometry or "Duct-mounted flat coupon",
                "airflow_cm_s": "0.5, 5, 10, 20, 40 cm/s",
            },
            "proposed_parameters": {
                "o2_pct": target_o2,
                "pressure_atm": round(target_atm, 4),
                "pressure_psi": round(target_psi, 2),
                "gravity_g": target_gravity_g,
                "material": target_material or "Thin cellulosic & solid PMMA",
                "geometry": target_geometry or "Duct-mounted flat coupon",
                "airflow_cm_s": "0.5, 5, 10, 20, 40 cm/s",
            },
            "scientific_rationale": "In muted/zero gravity, oxidizer transport transitions from quiescent radiative extinction (<0.5 cm/s) to blowoff quenching at higher duct speeds.",
            "scientific_justification": "In muted/zero gravity, oxidizer transport transitions from quiescent radiative extinction (<0.5 cm/s) to blowoff quenching at higher duct speeds.",
            "supporting_background_evidence": f"{len(matching_runs)} atmospheric matches exist inside box, but lack matching ventilation velocity metadata near {target_airflow_cm_s if target_airflow_cm_s is not None else 'target'} cm/s.",
            "existing_supporting_evidence": f"{len(matching_runs)} atmospheric matches exist inside box, but lack matching ventilation velocity metadata near {target_airflow_cm_s if target_airflow_cm_s is not None else 'target'} cm/s.",
            "required_measurements": ["Velocity-dependent flame spread curve", "Quenching vs blowoff critical speed", "Radiometer heat flux"],
            "missing_measurements": ["Velocity-dependent flame spread curve", "Blowoff vs quenching extinction velocity", "Radiative heat flux"],
            "primary_independent_variables": ["Duct centerline velocity (cm/s)", "Flow direction (opposed vs concurrent)", "Duct blockage ratio"],
            "validation_criteria": "Non-monotonic flammability map locating peak spread speed and quiescent/blowoff quenching limits.",
            "expected_research_value": "Establishes quantitative spacecraft HVAC recirculation limits during cabin fire contingencies.",
            "limitations": "Hypothetical proposal: wind tunnel wall blockage alters local Damkohler numbers.",
            "feasibility_note": "Executable in existing orbital or parabolic flow-tunnel inserts.",
        })

    if o2_support_count == 0 or p_support_count == 0:
        hypothetical_proposals.append({
            "proposal_id": "PROP-ATMOS-EXTRAP",
            "is_hypothetical": True,
            "is_approved_nasa_experiment": False,
            "proposal_badge": hyp_badge,
            "title": "Hypobaric / Hyperoxic Atmosphere Envelope Expansion (EVA & Exploration Pre-Breathe)",
            "research_gap": "Hypobaric / Hyperoxic atmosphere envelope expansion outside database hull",
            "identified_gap": ["Oxygen Concentration", "Total Pressure", "Diluent Composition"],
            "target_regime": {
                "o2_pct": target_o2,
                "pressure_atm": round(target_atm, 4),
                "pressure_psi": round(target_psi, 2),
                "gravity_g": target_gravity_g,
                "material": target_material or "EVA suit softgoods / Nomex / Ortho-fabric",
                "geometry": target_geometry or "Vertical / opposed-flow sheet",
                "airflow_cm_s": target_airflow_cm_s if target_airflow_cm_s is not None else 5.0,
            },
            "proposed_parameters": {
                "o2_pct": target_o2,
                "pressure_atm": round(target_atm, 4),
                "pressure_psi": round(target_psi, 2),
                "gravity_g": target_gravity_g,
                "material": target_material or "EVA suit softgoods / Nomex / Ortho-fabric",
                "geometry": target_geometry or "Vertical / opposed-flow sheet",
                "airflow_cm_s": target_airflow_cm_s if target_airflow_cm_s is not None else 5.0,
            },
            "scientific_rationale": "Current flight runs span 12%-85% O2 and 0.426-5.000 atm; hypobaric pure-O2 EVA regimes decouple thermal diffusivity from O2 mole fraction.",
            "scientific_justification": "Current flight runs span 12%-85% O2 and 0.426-5.000 atm; hypobaric pure-O2 EVA regimes decouple thermal diffusivity from O2 mole fraction.",
            "supporting_background_evidence": f"{o2_support_count} O2 matches and {p_support_count} pressure matches currently cover this regime.",
            "existing_supporting_evidence": f"{o2_support_count} O2 matches and {p_support_count} pressure matches currently cover this regime.",
            "required_measurements": ["Minimum ignition energy at pure/low pressure", "Flame temperature & OH chemiluminescence", "Char spread velocity"],
            "missing_measurements": ["Minimum ignition energy at pure/low pressure", "Flame temperature & OH chemiluminescence", "Char spread velocity"],
            "primary_independent_variables": ["Total pressure (0.25-0.60 atm)", "O2 mole fraction (50-100%)", "Diluent thermal conductivity"],
            "validation_criteria": "Direct threshold determination inside qualified high-O2 pressure chamber before any partial-g flight campaign.",
            "expected_research_value": "Validates EVA pre-breathe chamber and suit-loop fire boundaries without purely Daltonian scaling.",
            "limitations": "Hypothetical proposal: pure-O2 pressure vessels require strict oxygen-cleaning & overpressure containment protocols.",
            "feasibility_note": "Phase 1 ground pressure-chamber screening recommended prior to microgravity flight manifestation.",
        })

    return {
        "target_summary": {
            "o2_pct": target_o2,
            "pressure_atm": round(target_atm, 4),
            "pressure_psi": round(target_psi, 2),
            "gravity_g": target_gravity_g,
            "material": target_material,
            "geometry": target_geometry,
            "airflow_cm_s": target_airflow_cm_s,
            "diluent": target_diluent,
            "temperature_k": target_temperature_k,
        },
        "dimensions": dimensions,
        "supported_parameters": supported,
        "indirect_parameters": indirect,
        "unsupported_parameters": unsupported,
        "partial_gravity_gap_statement": gravity_statement,
        "is_partial_gravity_unsupported": is_partial_g_target and len(direct_gravity_runs) == 0,
        "recommended_experiments": recommendations,
        "coverage_matrix": coverage_matrix,
        "hypothetical_proposals": hypothetical_proposals,
    }


def build_physics_models_spec(
    *,
    o2_pct: float,
    pressure_atm: float,
    gravity_g: float,
    airflow_cm_s: Optional[float] = None,
    tolerance_o2: float = 2.0,
    tolerance_atm: float = 0.05,
    has_experimental_partial_g_data: bool = False,
) -> dict[str, Any]:
    """Return structured, transparent equations, inputs, assumptions, limits, and uncertainty for all 6 derived models."""
    return build_physics_models_registry_spec(
        o2_pct=o2_pct,
        pressure_atm=pressure_atm,
        gravity_g=gravity_g,
        airflow_cm_s=airflow_cm_s,
        tolerance_o2=tolerance_o2,
        tolerance_atm=tolerance_atm,
        has_experimental_partial_g_data=has_experimental_partial_g_data,
    )


def _oat_relative_diff(perturbed: Optional[float], baseline: Optional[float]) -> tuple[Optional[float], str]:
    """Compute relative percent change safely without dividing by 0."""
    if perturbed is None or baseline is None:
        return None, "missing_input"
    if abs(baseline) < 1e-12:
        return None, "not_defined_zero_baseline"
    return round(((perturbed - baseline) / abs(baseline)) * 100.0, 2), "defined"


def compute_oat_sensitivity(
    filtered_runs: list[dict[str, Any]],
    *,
    target_o2: float,
    target_atm: float,
    target_gravity_g: float,
    target_airflow_cm_s: Optional[float],
    target_material: Optional[str],
    target_geometry: Optional[str] = None,
    target_diluent: Optional[str] = "N2",
    tolerance_o2: float = 5.0,
    tolerance_atm: float = 0.15,
) -> dict[str, Any]:
    """Perform One-At-a-Time (OAT) sensitivity analysis across all 7 required combustion parameters."""
    base_psi = atm_to_psi(target_atm)
    base_po2 = round(CombustionPhysics.oxygen_partial_pressure_psi(base_psi, target_o2), 3)
    base_enh = round(CombustionPhysics.oxygen_enhancement_factor(target_o2, base_psi), 3)
    base_lf, _ = CombustionPhysics.flame_height_scaling(target_gravity_g, 30.0)
    base_lf = round(base_lf, 2)
    base_vconv = round(CombustionPhysics.natural_convection_velocity(target_gravity_g), 4)

    def _support_label(count: int, *, exact_gravity: bool = True) -> str:
        if count >= 5 and exact_gravity:
            return "experimentally_supported"
        if count >= 1:
            return "partial_proxy"
        return "extrapolated_untried"

    base_o2_app, _, _ = classify_model_applicability("oxygen_enhancement", gravity_g=target_gravity_g, o2_pct=target_o2, pressure_psi=base_psi, flow_velocity_cm_s=target_airflow_cm_s)
    base_roper_app, _, _ = classify_model_applicability("roper_flame_height", gravity_g=target_gravity_g, o2_pct=target_o2, pressure_psi=base_psi, flow_velocity_cm_s=target_airflow_cm_s)
    base_gr_app, _, _ = classify_model_applicability("buoyancy_grashof_ratio", gravity_g=target_gravity_g, o2_pct=target_o2, pressure_psi=base_psi, flow_velocity_cm_s=target_airflow_cm_s)

    # 1. Oxygen concentration sweep (%) -> Oxygen Enhancement Index + P_O2
    o2_sweep: list[dict[str, Any]] = []
    for o2_val in sorted({15.0, 21.0, 26.5, 30.0, 34.0, 36.0, 50.0, 85.0, 100.0, round(target_o2, 2)}):
        pert_po2 = round(CombustionPhysics.oxygen_partial_pressure_psi(base_psi, o2_val), 3)
        pert_enh = round(CombustionPhysics.oxygen_enhancement_factor(o2_val, base_psi), 3)
        abs_d = round(pert_enh - base_enh, 4)
        rel_d, rel_st = _oat_relative_diff(pert_enh, base_enh)
        app, _, _ = classify_model_applicability("oxygen_enhancement", gravity_g=target_gravity_g, o2_pct=o2_val, pressure_psi=base_psi, flow_velocity_cm_s=target_airflow_cm_s)
        cnt = sum(1 for r in filtered_runs if r.get("oxygen_pct") is not None and abs(r["oxygen_pct"] - o2_val) <= max(2.0, tolerance_o2 / 2.0))
        o2_sweep.append({
            "parameter": "oxygen_pct",
            "label": f"{o2_val:.1f}% O2",
            "baseline_input": round(target_o2, 2),
            "perturbed_input": o2_val,
            "baseline_output": base_enh,
            "perturbed_output": pert_enh,
            "secondary_output_po2_psi": pert_po2,
            "output_metric": "oxygen_enhancement_factor (x)",
            "absolute_difference": abs_d,
            "relative_difference_pct": rel_d,
            "relative_difference_status": rel_st,
            "applicability_classification": app,
            "applicability_transition": f"{base_o2_app} -> {app}" if app != base_o2_app else f"unchanged ({app})",
            "experimental_run_count": cnt,
            "evidence_support_status": _support_label(cnt, exact_gravity=(target_gravity_g <= 0.03)),
            "is_baseline": abs(o2_val - target_o2) < 1e-6,
        })

    # 2. Total pressure sweep (atm) -> P_O2 + Enhancement + Grashof P^2 scaling
    p_sweep: list[dict[str, Any]] = []
    for p_val in sorted({0.293, 0.558, 0.694, 0.85, 1.0, 1.5, 2.0, 3.0, round(target_atm, 4)}):
        p_psi = atm_to_psi(p_val)
        pert_enh = round(CombustionPhysics.oxygen_enhancement_factor(target_o2, p_psi), 3)
        abs_d = round(pert_enh - base_enh, 4)
        rel_d, rel_st = _oat_relative_diff(pert_enh, base_enh)
        app, _, _ = classify_model_applicability("oxygen_enhancement", gravity_g=target_gravity_g, o2_pct=target_o2, pressure_psi=p_psi, flow_velocity_cm_s=target_airflow_cm_s)
        cnt = sum(1 for r in filtered_runs if r.get("pressure_atm") is not None and abs(r["pressure_atm"] - p_val) <= max(0.08, tolerance_atm / 2.0))
        p_sweep.append({
            "parameter": "pressure_atm",
            "label": f"{p_val:.3f} atm ({p_psi:.1f} psi)",
            "baseline_input": round(target_atm, 4),
            "perturbed_input": p_val,
            "baseline_output": base_enh,
            "perturbed_output": pert_enh,
            "output_metric": "oxygen_enhancement_factor (x)",
            "absolute_difference": abs_d,
            "relative_difference_pct": rel_d,
            "relative_difference_status": rel_st,
            "applicability_classification": app,
            "applicability_transition": f"{base_o2_app} -> {app}" if app != base_o2_app else f"unchanged ({app})",
            "experimental_run_count": cnt,
            "evidence_support_status": _support_label(cnt, exact_gravity=(target_gravity_g <= 0.03)),
            "is_baseline": abs(p_val - target_atm) < 1e-4,
        })

    # 3. Gravity sweep (Earth-g) -> Roper L_f & V_conv
    g_sweep: list[dict[str, Any]] = []
    for g_val, g_lbl in [(0.0, "0.000g Microgravity"), (0.165, "0.165g Lunar"), (0.38, "0.380g Mars"), (0.5, "0.500g Partial"), (1.0, "1.000g Earth")]:
        pert_lf, _ = CombustionPhysics.flame_height_scaling(g_val, 30.0)
        pert_lf = round(pert_lf, 2)
        pert_v = round(CombustionPhysics.natural_convection_velocity(g_val), 4)
        abs_d = round(pert_lf - base_lf, 3)
        rel_d, rel_st = _oat_relative_diff(pert_lf, base_lf)
        app, _, _ = classify_model_applicability("roper_flame_height", gravity_g=g_val, o2_pct=target_o2, pressure_psi=base_psi, flow_velocity_cm_s=target_airflow_cm_s)
        cnt = sum(1 for r in filtered_runs if r.get("gravity_g") is not None and abs(r["gravity_g"] - g_val) <= 0.03)
        g_sweep.append({
            "parameter": "gravity_g",
            "label": g_lbl,
            "baseline_input": round(target_gravity_g, 4),
            "perturbed_input": g_val,
            "baseline_output": base_lf,
            "perturbed_output": pert_lf,
            "secondary_output_v_conv_m_s": pert_v,
            "output_metric": "roper_flame_height_mm",
            "absolute_difference": abs_d,
            "relative_difference_pct": rel_d,
            "relative_difference_status": rel_st,
            "applicability_classification": app,
            "applicability_transition": f"{base_roper_app} -> {app}" if app != base_roper_app else f"unchanged ({app})",
            "experimental_run_count": cnt,
            "evidence_support_status": "experimentally_supported" if cnt >= 5 else ("partial_proxy" if g_val > 0 and any(r.get("gravity") == "SIMULATED_PARTIAL" for r in filtered_runs) else "extrapolated_untried"),
            "is_baseline": abs(g_val - target_gravity_g) < 0.015,
        })

    # 4. Airflow sweep (cm/s) -> Quiescent / forced transport regime + empirical count
    base_af = target_airflow_cm_s
    af_sweep: list[dict[str, Any]] = []
    for af_val in sorted({0.0, 0.5, 5.0, 10.0, 20.0, 40.0, *( [round(base_af, 2)] if base_af is not None else [] )}):
        q_chk = CombustionPhysics.quiescent_extinction_check(target_gravity_g, af_val)
        pert_q = 1.0 if q_chk["quiescent_regime"] else 0.0
        base_q = (1.0 if CombustionPhysics.quiescent_extinction_check(target_gravity_g, base_af)["quiescent_regime"] else 0.0) if base_af is not None else None
        abs_d = round(pert_q - base_q, 2) if base_q is not None else None
        rel_d, rel_st = _oat_relative_diff(pert_q, base_q)
        app, _, _ = classify_model_applicability("quiescent_extinction", gravity_g=target_gravity_g, o2_pct=target_o2, pressure_psi=base_psi, flow_velocity_cm_s=af_val)
        cnt = sum(1 for r in filtered_runs if r.get("airflow_cm_s") is not None and abs(r["airflow_cm_s"] - af_val) <= 3.0)
        af_sweep.append({
            "parameter": "airflow_cm_s",
            "label": f"{af_val:.1f} cm/s ({q_chk['extinction_risk']})",
            "baseline_input": base_af,
            "perturbed_input": af_val,
            "baseline_output": base_q,
            "perturbed_output": pert_q,
            "output_metric": "quiescent_regime_indicator (1=quiescent, 0=convective)",
            "absolute_difference": abs_d,
            "relative_difference_pct": rel_d,
            "relative_difference_status": rel_st if base_af is not None else "baseline_airflow_not_reported",
            "applicability_classification": app,
            "applicability_transition": f"baseline_missing -> {app}" if base_af is None else f"evaluated ({app})",
            "experimental_run_count": cnt,
            "evidence_support_status": _support_label(cnt, exact_gravity=(target_gravity_g <= 0.03)),
            "is_baseline": base_af is not None and abs(af_val - base_af) < 0.05,
        })

    # 5. Material family categorical sweep
    mat_sweep: list[dict[str, Any]] = []
    for mat_lbl, tokens in [
        ("PMMA (Solid Acrylic)", ("pmma",)),
        ("Cotton / SIBAL Cellulosic", ("cotton", "sibal", "cellulose")),
        ("Nomex / Aramid Flame-Resistant", ("nomex",)),
        ("Gaseous Hydrocarbons (CH4 / C2H4 / H2)", ("methane", "ethylene", "hydrogen", "propane")),
        ("Liquid Fuels (n-Heptane / Methanol)", ("heptane", "methanol", "alkane")),
    ]:
        cnt = sum(1 for r in filtered_runs if any(t in f"{r.get('fuel','')} {' '.join(r.get('fuel_materials',[]))}".lower() for t in tokens))
        mat_sweep.append({
            "parameter": "material_fuel_family",
            "label": mat_lbl,
            "baseline_input": target_material or "Unspecified",
            "perturbed_input": mat_lbl,
            "baseline_output": None,
            "perturbed_output": None,
            "output_metric": "empirical_coverage_only (material-agnostic E index does NOT vary by polymer)",
            "absolute_difference": None,
            "relative_difference_pct": None,
            "relative_difference_status": "not_applicable_categorical",
            "applicability_classification": "requires_scientific_review",
            "applicability_transition": "Material chemistry alters real LOI/spread outside E^1.4 equation",
            "experimental_run_count": cnt,
            "evidence_support_status": _support_label(cnt, exact_gravity=True),
        })

    # 6. Sample geometry categorical sweep
    geo_sweep: list[dict[str, Any]] = []
    for geo_lbl, tokens in [
        ("Thin Sheet / Fabric (<1 mm)", ("sheet", "fabric", "thin", "paper")),
        ("Thick Solid Slab / Rod", ("rod", "slab", "cylinder", "thick")),
        ("Wire Insulation Coating", ("wire",)),
        ("Droplet / Spherical Flame", ("droplet", "sphere")),
        ("Gaseous Burner Jet", ("jet", "burner", "slot")),
    ]:
        cnt = sum(1 for r in filtered_runs if any(t in f"{r.get('sample_geometry') or ''} {r.get('fuel') or ''}".lower() for t in tokens))
        geo_sweep.append({
            "parameter": "sample_geometry",
            "label": geo_lbl,
            "baseline_input": target_geometry or "Reference",
            "perturbed_input": geo_lbl,
            "baseline_output": None,
            "perturbed_output": None,
            "output_metric": "empirical_coverage_only (geometry heat-sink excluded from 1D screening)",
            "absolute_difference": None,
            "relative_difference_pct": None,
            "relative_difference_status": "not_applicable_categorical",
            "applicability_classification": "requires_scientific_review",
            "applicability_transition": "Thermal thickness shifts thermally-thin vs thermally-thick spread regimes",
            "experimental_run_count": cnt,
            "evidence_support_status": _support_label(cnt, exact_gravity=True),
        })

    # 7. Diluent categorical sweep
    dil_sweep: list[dict[str, Any]] = []
    for dil_lbl, token, note in [
        ("N2 (Standard Nitrogen Balance)", "N2", "Baseline air diluent heat capacity"),
        ("CO2 (Carbon Dioxide Enriched)", "CO2", "Higher molar heat capacity suppresses flame temperature vs N2"),
        ("He (Helium-Oxygen Heliox)", "HE", "Higher thermal diffusivity increases quenching loss yet speeds diffusion"),
        ("Pure O2 / Ar (Zero or Inert Low-Cp)", "NONE", "Reduced inert thermal sink raises peak flame temperature"),
    ]:
        cnt = sum(1 for r in filtered_runs if r.get("diluent") and token in str(r.get("diluent")).upper())
        dil_sweep.append({
            "parameter": "diluent",
            "label": dil_lbl,
            "baseline_input": target_diluent or "N2",
            "perturbed_input": dil_lbl,
            "baseline_output": base_enh,
            "perturbed_output": None if token != "N2" else base_enh,
            "output_metric": "diluent_sensitivity (Dalton/Enhancement equation ignores Cp/diffusivity)",
            "absolute_difference": None,
            "relative_difference_pct": None,
            "relative_difference_status": "not_modeled_non_n2_diluent" if token != "N2" else "baseline_reference",
            "applicability_classification": "semi_empirical_approximation" if token == "N2" else "requires_scientific_review",
            "applicability_transition": f"Baseline N2 vs {dil_lbl}: {note}",
            "experimental_run_count": cnt,
            "evidence_support_status": _support_label(cnt, exact_gravity=True),
        })

    return {
        "is_non_causal_sensitivity_only": True,
        "causality_note": "One-At-a-Time (OAT) sensitivity sweeps measure mathematical equation variation paired with historical NASA run density; trends are associative/model-derived ONLY and NOT causal predictions of fire accidents.",
        "baseline_state": {
            "o2_pct": target_o2,
            "pressure_atm": round(target_atm, 4),
            "gravity_g": target_gravity_g,
            "airflow_cm_s": target_airflow_cm_s,
            "material": target_material,
            "geometry": target_geometry,
            "diluent": target_diluent or "N2",
            "po2_psi": base_po2,
            "oxygen_enhancement_factor": base_enh,
            "roper_flame_height_mm": base_lf,
            "natural_convection_m_s": base_vconv,
            "baseline_grashof_applicability": base_gr_app,
        },
        "parameters_count": 7,
        "parameters": [
            {"id": "oxygen_pct", "label": "Oxygen Concentration (% O2)", "kind": "quantitative", "rows": o2_sweep},
            {"id": "pressure_atm", "label": "Total Pressure (atm / psi)", "kind": "quantitative", "rows": p_sweep},
            {"id": "gravity_g", "label": "Gravity Level (Earth-g)", "kind": "quantitative", "rows": g_sweep},
            {"id": "airflow_cm_s", "label": "Forced Airflow Velocity (cm/s)", "kind": "quantitative", "rows": af_sweep},
            {"id": "material_fuel_family", "label": "Fuel / Material Family", "kind": "categorical", "rows": mat_sweep},
            {"id": "sample_geometry", "label": "Sample Geometry / Thickness", "kind": "categorical", "rows": geo_sweep},
            {"id": "diluent", "label": "Diluent Gas Composition", "kind": "categorical", "rows": dil_sweep},
        ],
    }


def compute_parameter_sensitivity(
    filtered_runs: list[dict[str, Any]],
    *,
    target_o2: float,
    target_atm: float,
    target_gravity_g: float,
    target_airflow_cm_s: Optional[float],
    target_material: Optional[str],
    tolerance_o2: float,
    tolerance_atm: float,
    target_geometry: Optional[str] = None,
    target_diluent: Optional[str] = "N2",
) -> dict[str, Any]:
    """Compute empirical support bins + full 7-parameter OAT sensitivity curves."""
    # 1. Oxygen sweep across full 0-100% in 10% bins
    o2_bins = []
    for start in range(0, 100, 10):
        end = start + 10
        in_bin = [
            r for r in filtered_runs
            if r.get("oxygen_pct") is not None and start <= r["oxygen_pct"] < (end if end < 100 else 101)
        ]
        in_p_match = [
            r for r in in_bin
            if r.get("pressure_atm") is not None and abs(r["pressure_atm"] - target_atm) <= tolerance_atm + 1e-9
        ]
        status = "supported" if len(in_p_match) >= 5 else ("partial" if len(in_bin) > 0 else "extrapolated_unsupported")
        o2_bins.append({
            "label": f"{start}-{end}%",
            "min": start,
            "max": end,
            "all_runs_count": len(in_bin),
            "at_target_pressure_count": len(in_p_match),
            "status": status,
        })

    # 2. Pressure sweep across 0.0 - 5.2 atm
    p_bands = [
        ("0.0-0.4", 0.0, 0.4),
        ("0.4-0.65", 0.4, 0.65),
        ("0.65-0.9", 0.65, 0.9),
        ("0.9-1.1", 0.9, 1.1),
        ("1.1-2.5", 1.1, 2.5),
        ("2.5-5.2", 2.5, 5.3),
    ]
    p_bins = []
    for lbl, lo, hi in p_bands:
        in_bin = [r for r in filtered_runs if r.get("pressure_atm") is not None and lo <= r["pressure_atm"] < hi]
        in_o2_match = [
            r for r in in_bin
            if r.get("oxygen_pct") is not None and abs(r["oxygen_pct"] - target_o2) <= tolerance_o2 + 1e-9
        ]
        status = "supported" if len(in_o2_match) >= 5 else ("partial" if len(in_bin) > 0 else "extrapolated_unsupported")
        p_bins.append({
            "label": f"{lbl} atm",
            "min": lo,
            "max": hi,
            "all_runs_count": len(in_bin),
            "at_target_o2_count": len(in_o2_match),
            "status": status,
        })

    # 3. Gravity regime sweep
    grav_bins = [
        {
            "label": "Microgravity (0.00g)",
            "gravity_g": 0.0,
            "count": sum(1 for r in filtered_runs if r.get("gravity") == "MICROGRAVITY"),
            "status": "supported" if any(r.get("gravity") == "MICROGRAVITY" for r in filtered_runs) else "extrapolated_unsupported",
        },
        {
            "label": "Simulated Partial-g (E-field)",
            "gravity_g": None,
            "count": sum(1 for r in filtered_runs if r.get("gravity") == "SIMULATED_PARTIAL"),
            "status": "partial",
        },
        {
            "label": "Lunar Partial (0.165g)",
            "gravity_g": 0.165,
            "count": sum(1 for r in filtered_runs if r.get("gravity") == "PARTIAL_LUNAR" or (r.get("gravity_g") is not None and abs(r["gravity_g"] - 0.165) <= 0.03)),
            "status": "extrapolated_unsupported",
        },
        {
            "label": "Mars Partial (0.38g)",
            "gravity_g": 0.38,
            "count": sum(1 for r in filtered_runs if r.get("gravity_g") is not None and abs(r["gravity_g"] - 0.38) <= 0.03),
            "status": "extrapolated_unsupported",
        },
    ]

    # 4. Airflow sweep (cm/s)
    af_bands = [("0-2", 0.0, 2.0), ("2-10", 2.0, 10.0), ("10-25", 10.0, 25.0), ("25-50", 25.0, 50.0), ("50-100", 50.0, 100.0)]
    af_bins = []
    for lbl, lo, hi in af_bands:
        cnt = sum(1 for r in filtered_runs if r.get("airflow_cm_s") is not None and lo <= r["airflow_cm_s"] < hi)
        af_bins.append({
            "label": f"{lbl} cm/s",
            "min": lo,
            "max": hi,
            "count": cnt,
            "status": "supported" if cnt >= 10 else ("partial" if cnt > 0 else "extrapolated_unsupported"),
        })

    excursion_alerts: list[str] = []
    o2_vals = [r["oxygen_pct"] for r in filtered_runs if r.get("oxygen_pct") is not None]
    p_vals = [r["pressure_atm"] for r in filtered_runs if r.get("pressure_atm") is not None]
    af_vals = [r["airflow_cm_s"] for r in filtered_runs if r.get("airflow_cm_s") is not None]
    if o2_vals and (target_o2 < min(o2_vals) or target_o2 > max(o2_vals)):
        excursion_alerts.append(f"O2={target_o2:.1f}% lies OUTSIDE observed empirical span ({min(o2_vals):.1f}%-{max(o2_vals):.1f}% O2) — pure extrapolation.")
    if p_vals and (target_atm < min(p_vals) or target_atm > max(p_vals)):
        excursion_alerts.append(f"Pressure={target_atm:.3f} atm lies OUTSIDE observed empirical span ({min(p_vals):.3f}-{max(p_vals):.3f} atm) — pure extrapolation.")
    if 0.03 < target_gravity_g < 0.95:
        excursion_alerts.append(f"Gravity={target_gravity_g:.3f}g lies in an UNTESTED partial-gravity band (0 direct flight runs; 0.00g runs require Roper scaling).")
    elif target_gravity_g >= 0.95:
        excursion_alerts.append(f"Gravity={target_gravity_g:.3f}g is terrestrial/hyper-g — not included in this spaceflight dataset.")
    if target_airflow_cm_s is not None and af_vals and target_airflow_cm_s > max(af_vals):
        excursion_alerts.append(f"Airflow={target_airflow_cm_s:.1f} cm/s exceeds max reported forced-flow velocity ({max(af_vals):.1f} cm/s).")
    if target_material and target_material.strip():
        toks = [t.strip().lower() for t in target_material.replace("/", ",").split(",") if t.strip()]
        mat_cnt = sum(1 for r in filtered_runs if any(t in f"{r.get('fuel','')} {' '.join(r.get('fuel_materials',[]))}".lower() for t in toks))
        if mat_cnt == 0:
            excursion_alerts.append(f"Material '{target_material}' has 0 matching records in the active filtered dataset.")

    oat = compute_oat_sensitivity(
        filtered_runs,
        target_o2=target_o2,
        target_atm=target_atm,
        target_gravity_g=target_gravity_g,
        target_airflow_cm_s=target_airflow_cm_s,
        target_material=target_material,
        target_geometry=target_geometry,
        target_diluent=target_diluent,
        tolerance_o2=tolerance_o2,
        tolerance_atm=tolerance_atm,
    )

    return {
        "is_non_causal_sensitivity_only": True,
        "causality_note": oat["causality_note"],
        "oxygen_bins": o2_bins,
        "pressure_bins": p_bins,
        "gravity_bins": grav_bins,
        "airflow_bins": af_bins,
        "oat_sensitivity": oat,
        "empirical_bounds": {
            "o2_min": min(o2_vals) if o2_vals else None,
            "o2_max": max(o2_vals) if o2_vals else None,
            "pressure_min_atm": min(p_vals) if p_vals else None,
            "pressure_max_atm": max(p_vals) if p_vals else None,
            "airflow_min_cm_s": min(af_vals) if af_vals else None,
            "airflow_max_cm_s": max(af_vals) if af_vals else None,
        },
        "excursion_alerts": excursion_alerts,
    }


def analyze_conditions(
    points: list[dict[str, Any]],
    o2_pct: float,
    pressure_atm: float,
    *,
    tolerance_o2: float = 5.0,
    tolerance_atm: float = 0.15,
    exact_o2: float = 0.5,
    exact_atm: float = 0.02,
    category_filter: Optional[str] = None,
    solid_only: bool = False,
    investigation_filter: Optional[str] = None,
    campaign_filter: Optional[str] = None,
    material_query: Optional[str] = None,
    fuel_state_filter: Optional[str] = None,
    gravity_filter: Optional[str] = None,
    record_kind_filter: Optional[str] = None,
    source_filter: Optional[str] = None,
    outcome_filter: Optional[str] = None,
    geometry_query: Optional[str] = None,
    airflow_min: Optional[float] = None,
    airflow_max: Optional[float] = None,
    ignition_query: Optional[str] = None,
    temperature_query: Optional[str] = None,
    preset_id: Optional[str] = None,
    target_gravity_g: Optional[float] = None,
    target_material: Optional[str] = None,
    target_geometry: Optional[str] = None,
    target_airflow_cm_s: Optional[float] = None,
) -> dict[str, Any]:
    """Evaluate matching experiments, exact/close/partial buckets, classification, and gap analysis."""
    target_o2 = max(0.0, min(100.0, float(o2_pct)))
    target_atm = max(0.05, min(5.5, float(pressure_atm)))
    target_psi = round(target_atm * ATM_TO_PSI, 2)
    target_kpa = round(target_atm * ATM_TO_KPA, 2)
    tol_o2 = max(0.25, float(tolerance_o2))
    tol_atm = max(0.01, float(tolerance_atm))
    ex_o2 = max(0.05, min(tol_o2, float(exact_o2)))
    ex_atm = max(0.002, min(tol_atm, float(exact_atm)))

    preset_info = HABITAT_PRESETS.get(preset_id) if preset_id else None
    g_for_physics = (
        float(target_gravity_g)
        if target_gravity_g is not None
        else (float(preset_info["gravity_g"]) if preset_info else 0.0)
    )
    eff_material = target_material if target_material is not None else (preset_info.get("default_material") if preset_info else None)
    eff_airflow = target_airflow_cm_s if target_airflow_cm_s is not None else (preset_info.get("default_airflow_cm_s") if preset_info else None)

    filtered_pool = [
        pt
        for pt in points
        if _matches_filters(
            pt,
            category_filter=category_filter,
            solid_only=solid_only,
            investigation_filter=investigation_filter,
            campaign_filter=campaign_filter,
            material_query=material_query,
            fuel_state_filter=fuel_state_filter,
            gravity_filter=gravity_filter,
            record_kind_filter=record_kind_filter,
            source_filter=source_filter,
            outcome_filter=outcome_filter,
            geometry_query=geometry_query,
            airflow_min=airflow_min,
            airflow_max=airflow_max,
            ignition_query=ignition_query,
            temperature_query=temperature_query,
        )
    ]

    all_filtered_runs = [pt for pt in filtered_pool if pt.get("record_kind") == "experimental_run"]
    all_filtered_matrix = [pt for pt in filtered_pool if pt.get("record_kind") == "test_matrix_condition"]
    all_filtered_planned = [pt for pt in filtered_pool if pt.get("is_planned_no_data")]

    exact_matches: list[dict[str, Any]] = []
    close_matches: list[dict[str, Any]] = []
    o2_only_matches: list[dict[str, Any]] = []
    pressure_only_matches: list[dict[str, Any]] = []
    missing_both_matches: list[dict[str, Any]] = []
    outside_range: list[dict[str, Any]] = []
    missing_axis_runs: list[dict[str, Any]] = []
    executed_with_coords: list[dict[str, Any]] = []

    matching_matrix_in_box: list[dict[str, Any]] = []
    planned_in_box: list[dict[str, Any]] = []

    # Secondary sub-counters (disclosed for total reconciliation, never double-counted)
    o2_only_p_outside = 0
    o2_only_p_missing = 0
    p_only_o2_outside = 0
    p_only_o2_missing = 0
    outside_both_reported = 0
    outside_p_missing = 0
    outside_o2_missing = 0
    both_axes_total = 0
    plottable_missing_p_total = 0
    plottable_missing_o2_total = 0

    def _enrich(pt: dict[str, Any], cls_info: dict[str, Any]) -> dict[str, Any]:
        return {
            **pt,
            "delta_o2_pct": cls_info["delta_o2_pct"],
            "delta_atm": cls_info["delta_atm"],
            "abs_delta_o2": cls_info["abs_delta_o2"],
            "abs_delta_atm": cls_info["abs_delta_atm"],
            "normalized_distance": cls_info["normalized_distance"],
            "primary_category": cls_info["primary_category"],
            "axis_completeness": cls_info["axis_completeness"],
            "classification_reason": cls_info["reason"],
            "match_tier": cls_info["primary_category"].replace("_match", "").replace("_axes", ""),
        }

    for pt in all_filtered_runs:
        cls_info = classify_record(pt, target_o2, target_atm, tol_o2, tol_atm, ex_o2, ex_atm)
        enriched = _enrich(pt, cls_info)
        cat = cls_info["primary_category"]
        ax = cls_info["axis_completeness"]

        if ax == "both_axes":
            both_axes_total += 1
            executed_with_coords.append(enriched)
        else:
            missing_axis_runs.append(enriched)
            if ax == "missing_pressure":
                plottable_missing_p_total += 1
            elif ax == "missing_oxygen":
                plottable_missing_o2_total += 1

        if cat == "exact_match":
            exact_matches.append(enriched)
        elif cat == "close_match":
            close_matches.append(enriched)
        elif cat == "o2_only_match":
            o2_only_matches.append(enriched)
            if ax == "missing_pressure":
                o2_only_p_missing += 1
            else:
                o2_only_p_outside += 1
        elif cat == "pressure_only_match":
            pressure_only_matches.append(enriched)
            if ax == "missing_oxygen":
                p_only_o2_missing += 1
            else:
                p_only_o2_outside += 1
        elif cat == "missing_both_axes":
            missing_both_matches.append(enriched)
        else:
            outside_range.append(enriched)
            if ax == "both_axes":
                outside_both_reported += 1
            elif ax == "missing_pressure":
                outside_p_missing += 1
            elif ax == "missing_oxygen":
                outside_o2_missing += 1

    for pt in all_filtered_matrix:
        cls_info = classify_record(pt, target_o2, target_atm, tol_o2, tol_atm, ex_o2, ex_atm)
        if cls_info["o2_in_window"] and cls_info["pressure_in_window"]:
            matching_matrix_in_box.append(_enrich(pt, cls_info))

    for pt in all_filtered_planned:
        cls_info = classify_record(pt, target_o2, target_atm, tol_o2, tol_atm, ex_o2, ex_atm)
        if cls_info["o2_in_window"] and cls_info["pressure_in_window"]:
            planned_in_box.append(_enrich(pt, cls_info))

    sort_key = lambda item: (item["normalized_distance"], str(item.get("dataset_source", "")), str(item.get("point_id", "")))
    exact_matches.sort(key=sort_key)
    close_matches.sort(key=sort_key)
    o2_only_matches.sort(key=lambda item: (item["abs_delta_o2"] if item["abs_delta_o2"] is not None else 999.0, item["normalized_distance"]))
    pressure_only_matches.sort(key=lambda item: (item["abs_delta_atm"] if item["abs_delta_atm"] is not None else 999.0, item["normalized_distance"]))
    executed_with_coords.sort(key=sort_key)
    matching_matrix_in_box.sort(key=sort_key)
    planned_in_box.sort(key=sort_key)

    matching_executed = sorted([*exact_matches, *close_matches], key=sort_key)
    nearest_executed = executed_with_coords[:12]

    # Breakdowns over matched individual runs
    source_counts: dict[str, int] = {}
    category_counts: dict[str, int] = {}
    solid_exec_count = 0
    usable_outcomes_count = 0
    distinct_invs: set[str] = set()
    for pt in matching_executed:
        src = pt["dataset_source"]
        source_counts[src] = source_counts.get(src, 0) + 1
        cat = pt["category"]
        category_counts[cat] = category_counts.get(cat, 0) + 1
        if pt.get("has_solid_material"):
            solid_exec_count += 1
        if pt.get("has_usable_outcome"):
            usable_outcomes_count += 1
        distinct_invs.add(pt["investigation_id"])

    source_breakdown = [
        {"source": src, "count": cnt}
        for src, cnt in sorted(source_counts.items(), key=lambda kv: (-kv[1], kv[0]))
    ]
    category_breakdown = [
        {"category": cat, "count": cnt}
        for cat, cnt in sorted(category_counts.items(), key=lambda kv: (-kv[1], kv[0]))
    ]

    # Determine dataset O2 & pressure convex hull bounds on runs
    o2_pool = [r["oxygen_pct"] for r in all_filtered_runs if r.get("oxygen_pct") is not None]
    p_pool = [r["pressure_atm"] for r in all_filtered_runs if r.get("pressure_atm") is not None]
    min_o2_obs = min(o2_pool) if o2_pool else 0.0
    max_o2_obs = max(o2_pool) if o2_pool else 0.0
    min_p_obs = min(p_pool) if p_pool else 0.0
    max_p_obs = max(p_pool) if p_pool else 0.0
    o2_outside_hull = bool(o2_pool) and (target_o2 < min_o2_obs - tol_o2 or target_o2 > max_o2_obs + tol_o2)

    closest_exec = nearest_executed[0] if nearest_executed else None
    has_nearby_proxy = bool(
        closest_exec
        and closest_exec["abs_delta_o2"] is not None
        and closest_exec["abs_delta_atm"] is not None
        and closest_exec["abs_delta_o2"] <= 15.0
        and closest_exec["abs_delta_atm"] <= 0.40
    )

    gap_analysis = analyze_evidence_gaps(
        all_filtered_runs,
        matching_executed,
        o2_only_matches,
        pressure_only_matches,
        all_filtered_planned,
        target_o2=target_o2,
        target_atm=target_atm,
        target_gravity_g=g_for_physics,
        target_material=eff_material,
        target_geometry=target_geometry,
        target_airflow_cm_s=eff_airflow,
        tolerance_o2=tol_o2,
        tolerance_atm=tol_atm,
        all_matrix_conditions=all_filtered_matrix,
    )

    n_exact = len(exact_matches)
    n_close = len(close_matches)
    n_exec = len(matching_executed)
    n_matrix = len(matching_matrix_in_box)
    n_planned = len(planned_in_box)
    n_distinct_invs = len(distinct_invs)
    has_material_gap = any("Material" in d or "Geometry" in d for d in gap_analysis["unsupported_parameters"])

    # 5-tier transparent classification (Section 11.5)
    # Tier 1: Direct match (multi-parameter) requires exact O2+P, usable outcomes,
    # supported gravity regime (never conflate 0g with 0.165g/0.38g), and no unsupported material gap.
    if (
        n_exact >= 1
        and usable_outcomes_count >= 1
        and not gap_analysis["is_partial_gravity_unsupported"]
        and not has_material_gap
    ):
        classification = "Direct match (multi-parameter)"
        verdict_tone = "strong"
        verdict_summary = (
            f"{n_exact} exact-window runs (plus {n_close} close runs; {n_exec} total across {n_distinct_invs} "
            f"investigations, {usable_outcomes_count} with usable outcomes) match {target_o2:.1f}% O₂ and "
            f"{target_atm:.3f} atm in compatible gravity ({g_for_physics:.3f}g). Verify geometry, ignition, and ventilation before generalizing."
        )
    elif n_exec >= 1:
        classification = "Oxygen-pressure match only"
        verdict_tone = "moderate" if (n_exact >= 1 or usable_outcomes_count >= 2) and not gap_analysis["is_partial_gravity_unsupported"] else "thin"
        gap_notes = ", ".join(gap_analysis["unsupported_parameters"]) or "non-exact atmospheric tolerance"
        verdict_summary = (
            f"{n_exec} executed runs ({n_exact} exact, {n_close} close) across {n_distinct_invs} investigation(s) "
            f"fall within ±{tol_o2:.1f}% O₂ / ±{tol_atm:.2f} atm ({solid_exec_count} solid-fuel, {usable_outcomes_count} with outcomes), "
            f"but O₂/pressure matching alone does NOT establish fire-safety equivalence (unvalidated: {gap_notes})."
        )
    elif n_planned >= 1 and o2_outside_hull:
        classification = "Planned investigation only"
        verdict_tone = "thin"
        verdict_summary = (
            f"0 executed flight runs match {target_o2:.1f}% O₂ and {target_atm:.3f} atm; only planned investigation metadata "
            f"({', '.join(sorted({p['acronym'] for p in planned_in_box}))}) targets this regime with 0 flight data."
        )
    elif (len(o2_only_matches) > 0 or len(pressure_only_matches) > 0 or has_nearby_proxy) and not o2_outside_hull:
        classification = "Indirect proxy only"
        verdict_tone = "thin"
        if len(o2_only_matches) > 0 or len(pressure_only_matches) > 0:
            verdict_summary = (
                f"0 runs match both O₂ and pressure simultaneously; {len(o2_only_matches)} runs match O₂ only and "
                f"{len(pressure_only_matches)} runs match pressure only (indirect scaling proxy)."
            )
        else:
            verdict_summary = (
                f"0 runs inside tolerance window. Nearest executed run is {closest_exec['dataset_source']} at "
                f"{closest_exec['oxygen_pct']:.1f}% O₂, {closest_exec['pressure_atm']:.3f} atm — indirect proxy extrapolation only."
            )
    elif n_planned >= 1:
        classification = "Planned investigation only"
        verdict_tone = "thin"
        verdict_summary = (
            f"0 executed runs match {target_o2:.1f}% O₂ and {target_atm:.3f} atm; planned mission(s) "
            f"({', '.join(sorted({p['acronym'] for p in planned_in_box}))}) remain unexecuted."
        )
    else:
        classification = "No direct evidence"
        verdict_tone = "none"
        verdict_summary = (
            f"Target ({target_o2:.1f}% O₂, {target_atm:.3f} atm / {target_psi:.1f} psi) lies outside available "
            f"experimental coverage (observed runs: {min_o2_obs:.1f}%–{max_o2_obs:.1f}% O₂, {min_p_obs:.3f}–{max_p_obs:.3f} atm)."
            if o2_pool
            else "0 experimental runs match the active filters."
        )

    limitations: list[str] = []
    if n_exact == 0 and n_exec > 0:
        limitations.append(
            f"0 exact matches within ±{ex_o2:.1f}% O₂ / ±{ex_atm:.3f} atm; all {n_exec} matches are close-window matches (±{tol_o2:.1f}% O₂, ±{tol_atm:.2f} atm)."
        )
    if n_exec == 0:
        limitations.append(
            f"0 executed individual runs fall inside ±{tol_o2:.1f}% O₂ / ±{tol_atm:.2f} atm."
        )
    if solid_exec_count == 0:
        limitations.append("0 solid-material experimental runs fall within the selected tolerance box.")
    if gap_analysis["is_partial_gravity_unsupported"]:
        limitations.append(
            f"Target gravity ({g_for_physics:.3f}g) has 0 direct experimental runs; microgravity (0.00g) cannot directly validate partial-g fire behavior."
        )
    if n_planned > 0:
        planned_names = ", ".join(sorted({p["acronym"] for p in planned_in_box}))
        limitations.append(
            f"Planned lunar missions inside box ({planned_names}) have 0 executed flight measurements and are excluded from run counts."
        )
    limitations.append(
        "Matching oxygen concentration and total pressure alone never establishes overall fire-safety equivalence across differing materials, geometries, airflow, or gravity."
    )

    # Derived physics context (strictly labeled as derived/estimated, never experimental)
    po2_psi = round(CombustionPhysics.oxygen_partial_pressure_psi(target_psi, target_o2), 3)
    po2_kpa = round(po2_psi * PSI_TO_KPA, 2)
    flammability_factor = round(CombustionPhysics.oxygen_enhancement_factor(target_o2, target_psi), 2)
    flame_height_mm, flame_conf = CombustionPhysics.flame_height_scaling(g_for_physics, 30.0)

    physics_models = build_physics_models_spec(
        o2_pct=target_o2,
        pressure_atm=target_atm,
        gravity_g=g_for_physics,
        airflow_cm_s=eff_airflow,
        tolerance_o2=tol_o2,
        tolerance_atm=tol_atm,
        has_experimental_partial_g_data=not gap_analysis["is_partial_gravity_unsupported"],
    )
    parameter_sensitivity = compute_parameter_sensitivity(
        all_filtered_runs,
        target_o2=target_o2,
        target_atm=target_atm,
        target_gravity_g=g_for_physics,
        target_airflow_cm_s=eff_airflow,
        target_material=eff_material,
        tolerance_o2=tol_o2,
        tolerance_atm=tol_atm,
        target_geometry=target_geometry,
    )

    n_missing_both = len(missing_both_matches)
    n_outside = len(outside_range)
    reconciliation = {
        "total_pool_runs": len(all_filtered_runs),
        "exact_matches_count": n_exact,
        "close_matches_count": n_close,
        "matched_total_count": n_exec,
        "o2_only_matches_count": len(o2_only_matches),
        "pressure_only_matches_count": len(pressure_only_matches),
        "missing_both_axes_count": n_missing_both,
        "outside_window_count": n_outside,
        "primary_sum_check": (
            n_exact + n_close + len(o2_only_matches) + len(pressure_only_matches) + n_missing_both + n_outside
        ),
        "both_axes_runs_count": both_axes_total,
        "plottable_missing_pressure_count": plottable_missing_p_total,
        "plottable_missing_oxygen_count": plottable_missing_o2_total,
        "missing_pressure_runs_count": plottable_missing_p_total + n_missing_both,
        "missing_oxygen_runs_count": plottable_missing_o2_total + n_missing_both,
        "total_missing_any_axis_count": len(missing_axis_runs),
        "o2_only_p_outside_count": o2_only_p_outside,
        "o2_only_p_missing_count": o2_only_p_missing,
        "p_only_o2_outside_count": p_only_o2_outside,
        "p_only_o2_missing_count": p_only_o2_missing,
        "outside_both_reported_count": outside_both_reported,
        "outside_p_missing_count": outside_p_missing,
        "outside_o2_missing_count": outside_o2_missing,
    }

    return {
        "target": {
            "o2_pct": target_o2,
            "pressure_atm": round(target_atm, 4),
            "pressure_psi": target_psi,
            "pressure_kpa": target_kpa,
            "po2_psi": po2_psi,
            "po2_kpa": po2_kpa,
            "tolerance_o2": tol_o2,
            "tolerance_atm": tol_atm,
            "exact_o2": ex_o2,
            "exact_atm": ex_atm,
            "gravity_g": g_for_physics,
            "material": eff_material,
            "geometry": target_geometry,
            "airflow_cm_s": eff_airflow,
            "preset_id": preset_id,
            "preset_label": preset_info["label"] if preset_info else None,
        },
        "derived_physics_estimate": {
            "is_derived_estimate": True,
            "physics_engine_version": PHYSICS_ENGINE_VERSION,
            "gravity_g": g_for_physics,
            "po2_psi": po2_psi,
            "po2_kpa": po2_kpa,
            "earth_baseline_po2_psi": 3.09,
            "oxygen_enhancement_factor": flammability_factor,
            "estimated_flame_height_mm": round(flame_height_mm, 1),
            "roper_confidence": round(flame_conf, 3),
            "roper_confidence_label": roper_confidence_label(flame_conf, g_for_physics),
            "note": "Derived from Dalton partial-pressure scaling (P_O2/3.087)^1.4 and Roper g^-0.25 bounds — simulation/theoretical estimate ONLY, not experimental data.",
        },
        "physics_models": physics_models,
        "parameter_sensitivity": parameter_sensitivity,
        "verdict": {
            "level": classification,
            "classification": classification,
            "tone": verdict_tone,
            "summary": verdict_summary,
            "exact_matches_count": n_exact,
            "close_matches_count": n_close,
            "executed_in_box_count": n_exec,
            "o2_only_matches_count": len(o2_only_matches),
            "pressure_only_matches_count": len(pressure_only_matches),
            "missing_both_axes_count": n_missing_both,
            "outside_window_count": n_outside,
            "outside_range_count": n_outside,
            "missing_axis_runs_count": len(missing_axis_runs),
            "test_conditions_in_box_count": n_matrix,
            "planned_in_box_count": n_planned,
            "solid_executed_in_box_count": solid_exec_count,
            "usable_outcome_runs_count": usable_outcomes_count,
            "distinct_investigations_count": n_distinct_invs,
            "has_nearby_proxy": has_nearby_proxy,
            "reconciliation": reconciliation,
            "limitations": limitations,
        },
        "matching_exact": exact_matches,
        "matching_close": close_matches,
        "matching_executed": matching_executed,
        "matching_o2_only": o2_only_matches[:100],
        "matching_pressure_only": pressure_only_matches[:100],
        "matching_missing_both": missing_both_matches,
        "matching_matrix_conditions": matching_matrix_in_box,
        "matching_planned": planned_in_box,
        "nearest_executed": nearest_executed,
        "source_breakdown": source_breakdown,
        "category_breakdown": category_breakdown,
        "gap_analysis": gap_analysis,
        "coverage_matrix": gap_analysis.get("coverage_matrix"),
        "filtered_pool_counts": {
            "total_filtered_records": len(filtered_pool),
            "experimental_runs": len(all_filtered_runs),
            "test_matrix_conditions": len(all_filtered_matrix),
            "planned_investigations": len(all_filtered_planned),
        },
    }


def synthesize_grounded_evidence_answer(
    question: str,
    analysis: dict[str, Any],
) -> dict[str, Any]:
    """Produce a strictly grounded, deterministic answer from retrieved records."""
    target = analysis["target"]
    verdict = analysis["verdict"]
    derived = analysis["derived_physics_estimate"]
    in_box = analysis["matching_executed"]
    planned = analysis["matching_planned"]
    nearest = analysis["nearest_executed"]
    gap = analysis["gap_analysis"]

    preset_text = f" ({target['preset_label']} reference)" if target.get("preset_label") else ""
    lines: list[str] = [
        f"### Evidence Map Assessment — {target['o2_pct']:.1f}% O₂ at {target['pressure_atm']:.3f} atm ({target['pressure_psi']:.1f} psi / {target['pressure_kpa']:.1f} kPa){preset_text}",
        "",
        f"**Classification:** **{verdict['classification']}** — {verdict['summary']}",
        "",
        f"- **Query:** {question}",
        f"- **Exact Window (±{target['exact_o2']:.1f}% O₂, ±{target['exact_atm']:.3f} atm):** {verdict['exact_matches_count']} runs",
        f"- **Close Window (±{target['tolerance_o2']:.1f}% O₂, ±{target['tolerance_atm']:.2f} atm):** {verdict['close_matches_count']} runs ({verdict['executed_in_box_count']} total matched across {verdict['distinct_investigations_count']} investigations; {verdict['usable_outcome_runs_count']} with usable outcomes)",
        f"- **Partial Axis Matches:** {verdict['o2_only_matches_count']} O₂-only · {verdict['pressure_only_matches_count']} pressure-only · {verdict['outside_range_count']} outside range",
        f"- **Test-Matrix Summary Conditions in Box:** {verdict['test_conditions_in_box_count']} (counted separately from runs)",
    ]

    if planned:
        planned_desc = ", ".join(
            f"{p['acronym']} ({p['oxygen_pct']}% O₂, {p['pressure_psi']} psi, {p['gravity']})"
            for p in planned
        )
        lines.append(f"- **Planned Missions Inside Box (0 Flight Data):** {planned_desc}")

    lines.append("")
    lines.append("#### 1. Retrieved Experimental Runs (Measured / Report-Derived)")
    cited_records = in_box[:10] if in_box else nearest[:6]
    source_ids: list[str] = []

    if cited_records:
        heading = "Matching Executed Runs:" if in_box else "No runs inside tolerance box. Nearest executed experimental runs:"
        lines.append(heading)
        for rec in cited_records:
            if rec["investigation_id"] not in source_ids:
                source_ids.append(rec["investigation_id"])
            bt = f", burn_time={rec['burn_time_s']}s" if rec.get("burn_time_s") is not None else ""
            hrr = f", heat_release={rec['heat_release_w']}W" if rec.get("heat_release_w") is not None else ""
            lines.append(
                f"- **{rec['dataset_source']}** (`{rec['record_id']}`, `{rec['validation_status']}`): "
                f"{rec['oxygen_pct']}% O₂, {rec['pressure_atm']:.3f} atm ({rec['pressure_psi']:.1f} psi), "
                f"fuel={rec['fuel']} ({rec['fuel_state']}), outcome=`{rec.get('outcome') or 'Not reported'}`{bt}{hrr}. "
                f"([Source]({rec['source_url']}))"
            )
    else:
        lines.append("- No experimental runs matched active filters.")

    for p in planned:
        if p["investigation_id"] not in source_ids:
            source_ids.append(p["investigation_id"])

    lines.extend([
        "",
        "#### 2. Multi-Parameter Evidence Gap Analysis",
        f"- **Gravity Gap ({target['gravity_g']:.3f}g):** {gap['partial_gravity_gap_statement']}",
        f"- **Supported Dimensions:** {', '.join(gap['supported_parameters']) or 'None'}",
        f"- **Unsupported Dimensions:** {', '.join(gap['unsupported_parameters']) or 'None'}",
        "",
        "#### 3. Derived Physics Context (Simulation Estimate — Not Experimental)",
        f"- **Oxygen Partial Pressure ($P_{{O_2}}$):** {derived['po2_psi']:.2f} psi ({derived['po2_kpa']:.1f} kPa vs 3.09 psi Earth air).",
        f"- **Derived Flammability Multiplier:** {derived['oxygen_enhancement_factor']:.2f}× via $(P_{{O_2}}/3.087)^{{1.4}}$.",
        "",
        "#### 4. Documented Limitations",
    ])
    for lim in verdict["limitations"]:
        lines.append(f"- {lim}")

    return {
        "answer": "\n".join(lines),
        "sources": source_ids,
        "mode": "deterministic_grounded",
        "verdict": verdict["classification"],
        "limitations": verdict["limitations"],
    }


def build_llm_evidence_prompt(question: str, analysis: dict[str, Any]) -> tuple[str, str]:
    """Construct strict system & human prompts grounded in retrieved unified records."""
    target = analysis["target"]
    verdict = analysis["verdict"]
    derived = analysis["derived_physics_estimate"]
    in_box = analysis["matching_executed"]
    planned = analysis["matching_planned"]
    nearest = analysis["nearest_executed"]
    gap = analysis["gap_analysis"]

    def _fmt(records: list[dict[str, Any]]) -> str:
        if not records:
            return "None"
        rows = []
        for r in records:
            rows.append(
                f"- {r['record_id']} ({r['dataset_source']}, status={r['validation_status']}, "
                f"gravity={r['gravity']}, fuel={r['fuel']} [{r['fuel_state']}], "
                f"O2={r.get('oxygen_pct')}%, P={r.get('pressure_atm')} atm / {r.get('pressure_psi')} psi, "
                f"airflow={r.get('airflow_cm_s')} cm/s, outcome={r.get('outcome') or 'Not reported'}, "
                f"burn_time_s={r.get('burn_time_s')}, heat_release_w={r.get('heat_release_w')}, "
                f"note={r.get('note') or 'None'}, url={r.get('source_url')})"
            )
        return "\n".join(rows)

    system_prompt = (
        "You are a NASA microgravity combustion safety researcher assisting inside Project Pyros.\n"
        "STRICT SCIENTIFIC INTEGRITY RULES:\n"
        "1. Answer ONLY using the verified records, evidence classification, gap analysis, and derived physics context below.\n"
        "2. NEVER fabricate missing outcomes, burn times, temperatures, or partial-gravity flight measurements.\n"
        "3. Clearly distinguish: (a) Individual experimental runs (PSI-linked CSV vs NTRS report-derived Saffire IV-VI / SoFIE-GEL), "
        "(b) Test-matrix summary conditions, (c) Planned missions with ZERO flight data (LUCI, FM2), and (d) Derived theoretical estimates.\n"
        "4. Explicitly note that O2 and pressure matching alone never establishes fire-safety equivalence across differing gravity, fuel, geometry, or airflow.\n"
        "5. Cite specific record IDs, investigation acronyms, and source references."
    )

    human_prompt = (
        f"SELECTED SCENARIO:\n"
        f"- Oxygen: {target['o2_pct']}% | Pressure: {target['pressure_atm']} atm ({target['pressure_psi']} psi / {target['pressure_kpa']} kPa)\n"
        f"- Gravity Target: {target['gravity_g']}g | Material Target: {target.get('material') or 'Unspecified'}\n"
        f"- Habitat Reference: {target.get('preset_label') or 'Custom'}\n"
        f"- Classification: {verdict['classification']} — {verdict['summary']}\n"
        f"- Exact: {verdict['exact_matches_count']} | Close: {verdict['close_matches_count']} | O2-only: {verdict['o2_only_matches_count']} | P-only: {verdict['pressure_only_matches_count']}\n"
        f"- Gravity Gap: {gap['partial_gravity_gap_statement']}\n"
        f"- Derived Physics (estimate only): P_O2={derived['po2_psi']} psi, Flammability={derived['oxygen_enhancement_factor']}x\n\n"
        f"MATCHING EXPERIMENTAL RUNS ({len(in_box)}):\n{_fmt(in_box[:15])}\n\n"
        f"PLANNED MISSIONS IN BOX ({len(planned)}):\n{_fmt(planned)}\n\n"
        f"NEAREST EXECUTED RUNS OUTSIDE BOX:\n{_fmt(nearest[:6])}\n\n"
        f"LIMITATIONS:\n" + "\n".join(f"- {l}" for l in verdict["limitations"]) + "\n\n"
        f"USER QUESTION:\n{question}"
    )

    return system_prompt, human_prompt



def build_experiment_vs_simulation_comparison(
    record: dict[str, Any],
    *,
    sim_label: str = "Pyros Target Habitat Simulation",
    sim_o2_pct: float = 34.0,
    sim_pressure_atm: float = 0.558,
    sim_gravity_g: float = 0.165,
    sim_material: Optional[str] = "PMMA",
    sim_geometry: Optional[str] = None,
    sim_airflow_cm_s: Optional[float] = 10.0,
    sim_boundary_conditions: Optional[str] = "Open cabin quiescent/forced flow screening proxy",
) -> dict[str, Any]:
    """Compare a measured/reported NASA experimental record against deterministic Pyros simulation outputs.

    Enforces separation between NASA experimental evidence and Pyros theoretical simulation outputs,
    applies an explicit 8-check residual comparability gate, and never fabricates missing telemetry.
    """
    sim_psi = atm_to_psi(sim_pressure_atm)
    sim_po2_psi = round(CombustionPhysics.oxygen_partial_pressure_psi(sim_psi, sim_o2_pct), 3)
    sim_enh = round(CombustionPhysics.oxygen_enhancement_factor(sim_o2_pct, sim_psi), 3)
    sim_lf_mm, sim_roper_conf = CombustionPhysics.flame_height_scaling(sim_gravity_g, 30.0)
    sim_v_conv = round(CombustionPhysics.natural_convection_velocity(sim_gravity_g), 4)
    sim_gr_ratio = round(CombustionPhysics.buoyancy_strength(sim_gravity_g), 4)
    sim_quiescent = (
        CombustionPhysics.quiescent_extinction_check(sim_gravity_g, sim_airflow_cm_s)
        if sim_airflow_cm_s is not None
        else None
    )
    sim_physics_spec = build_physics_models_registry_spec(
        o2_pct=sim_o2_pct,
        pressure_atm=sim_pressure_atm,
        gravity_g=sim_gravity_g,
        airflow_cm_s=sim_airflow_cm_s,
    )

    exp_o2 = record.get("oxygen_pct")
    exp_atm = record.get("pressure_atm")
    exp_po2 = record.get("po2_psi")
    exp_g = record.get("gravity_g")
    exp_g_label = str(record.get("gravity") or "UNKNOWN")
    exp_af = record.get("airflow_cm_s")
    exp_fuel = record.get("fuel")
    exp_geo = record.get("sample_geometry")
    exp_temp_k = record.get("temperature_k")
    exp_outcome = record.get("outcome")
    exp_burn_s = record.get("burn_time_s")
    exp_hrr_w = record.get("heat_release_w")

    # Shared boundary / context alignment checks (used inside the 8-check gate)
    gravity_aligned = (exp_g is not None) and (exp_g_label != "SIMULATED_PARTIAL") and (abs(float(exp_g) - float(sim_gravity_g)) <= 0.03)
    material_aligned = bool(
        exp_fuel and sim_material and (
            str(sim_material).lower() in str(exp_fuel).lower() or str(exp_fuel).lower() in str(sim_material).lower()
        )
    )
    geometry_aligned = bool(
        exp_geo and sim_geometry and (
            str(sim_geometry).lower() in str(exp_geo).lower() or str(exp_geo).lower() in str(sim_geometry).lower()
        )
    )
    airflow_aligned = (exp_af is not None and sim_airflow_cm_s is not None and abs(float(exp_af) - float(sim_airflow_cm_s)) <= 2.0)
    boundary_aligned = False  # PSI chamber / enclosure walls differ from idealized unconstrained cabin boundary proxy

    rows: list[dict[str, Any]] = []
    what_matches: list[str] = []
    what_differs: list[str] = []
    missing_blocking: list[str] = []

    if exp_o2 is None:
        missing_blocking.append("Experimental oxygen_pct (NOT_REPORTED)")
    if exp_atm is None:
        missing_blocking.append("Experimental pressure_atm (NOT_REPORTED)")
    if exp_af is None:
        missing_blocking.append("Experimental airflow_cm_s (NOT_REPORTED)")
    if sim_airflow_cm_s is None:
        missing_blocking.append("Simulation target airflow_cm_s (NOT_REPORTED)")
    if not exp_geo:
        missing_blocking.append("Experimental sample_geometry (NOT_REPORTED)")
    if not sim_geometry:
        missing_blocking.append("Simulation sample_geometry (UNSPECIFIED)")
    if exp_temp_k is None:
        missing_blocking.append("Experimental initial/flame temperature_k (NOT_REPORTED)")
    missing_blocking.append("Experimental flame_height_mm (NOT_REPORTED as common scalar column across CSV/KB rows)")

    def _gate_checks(
        *,
        quantity_identity: bool,
        unit_compatibility: bool,
        meaning_alignment: bool,
        enforce_context: bool = False,
    ) -> tuple[dict[str, bool], list[str]]:
        checks = {
            "quantity_identity": quantity_identity,
            "unit_compatibility": unit_compatibility,
            "meaning_alignment": meaning_alignment,
            "gravity_regime": gravity_aligned,
            "material": material_aligned,
            "geometry": geometry_aligned,
            "airflow": airflow_aligned,
            "boundary_conditions": boundary_aligned,
        }
        core_failed = [k for k in ("quantity_identity", "unit_compatibility", "meaning_alignment") if not checks[k]]
        if enforce_context:
            all_failed = [k for k, v in checks.items() if not v]
            return checks, all_failed
        return checks, core_failed

    # 1. Oxygen concentration (%)
    if exp_o2 is not None:
        res_o2 = round(exp_o2 - sim_o2_pct, 2)
        c1, f1 = _gate_checks(quantity_identity=True, unit_compatibility=True, meaning_alignment=True)
        rows.append({
            "parameter": "Oxygen Concentration (% O2)",
            "row_kind": "input_condition",
            "unit": "%",
            "experimental_value": f"{exp_o2:.2f}%",
            "experimental_status": record.get("field_provenance", {}).get("oxygen", "Reported"),
            "simulation_value": f"{sim_o2_pct:.1f}%",
            "simulation_status": "Simulation input parameter",
            "residual": f"{res_o2:+.2f}%",
            "residual_numeric": res_o2,
            "comparable": True,
            "checks": c1,
            "failed_checks": f1,
            "uncertainty_note": "Same-unit bulk gas mole fraction comparison; does NOT account for total pressure or diluent.",
        })
        if abs(res_o2) <= 2.0:
            what_matches.append(f"O2 concentration within +-2.0% ({exp_o2:.1f}% exp vs {sim_o2_pct:.1f}% sim)")
        else:
            what_differs.append(f"O2 concentration differs by {res_o2:+.2f}% ({exp_o2:.1f}% exp vs {sim_o2_pct:.1f}% sim)")
    else:
        c1, _ = _gate_checks(quantity_identity=False, unit_compatibility=False, meaning_alignment=False)
        rows.append({
            "parameter": "Oxygen Concentration (% O2)",
            "row_kind": "input_condition",
            "unit": "%",
            "experimental_value": "NOT_REPORTED",
            "experimental_status": "Not reported",
            "simulation_value": f"{sim_o2_pct:.1f}%",
            "simulation_status": "Simulation input parameter",
            "residual": "NOT DIRECTLY COMPARABLE — RESIDUAL NOT CALCULATED",
            "residual_numeric": None,
            "comparable": False,
            "checks": c1,
            "failed_checks": ["quantity_identity", "unit_compatibility"],
            "uncertainty_note": "Experimental O2 concentration missing; residual blocked.",
        })

    # 2. Total pressure (atm / psi)
    if exp_atm is not None:
        res_atm = round(exp_atm - sim_pressure_atm, 4)
        res_psi = round(atm_to_psi(exp_atm) - sim_psi, 2)
        c2, f2 = _gate_checks(quantity_identity=True, unit_compatibility=True, meaning_alignment=True)
        rows.append({
            "parameter": "Total Atmospheric Pressure",
            "row_kind": "input_condition",
            "unit": "atm (psi)",
            "experimental_value": f"{exp_atm:.3f} atm ({atm_to_psi(exp_atm):.1f} psi)",
            "experimental_status": record.get("field_provenance", {}).get("pressure", "Reported"),
            "simulation_value": f"{sim_pressure_atm:.3f} atm ({sim_psi:.1f} psi)",
            "simulation_status": "Simulation input parameter",
            "residual": f"{res_atm:+.3f} atm ({res_psi:+.1f} psi)",
            "residual_numeric": res_atm,
            "comparable": True,
            "checks": c2,
            "failed_checks": f2,
            "uncertainty_note": "Same-unit bulk cabin/chamber pressure input delta.",
        })
        if abs(res_atm) <= 0.05:
            what_matches.append(f"Total pressure within +-0.05 atm ({exp_atm:.3f} exp vs {sim_pressure_atm:.3f} sim atm)")
        else:
            what_differs.append(f"Total pressure differs by {res_atm:+.3f} atm ({res_psi:+.1f} psi)")
    else:
        c2, _ = _gate_checks(quantity_identity=False, unit_compatibility=False, meaning_alignment=False)
        rows.append({
            "parameter": "Total Atmospheric Pressure",
            "row_kind": "input_condition",
            "unit": "atm (psi)",
            "experimental_value": "NOT_REPORTED (p n/a)",
            "experimental_status": "Not reported",
            "simulation_value": f"{sim_pressure_atm:.3f} atm ({sim_psi:.1f} psi)",
            "simulation_status": "Simulation input parameter",
            "residual": "NOT DIRECTLY COMPARABLE — RESIDUAL NOT CALCULATED",
            "residual_numeric": None,
            "comparable": False,
            "checks": c2,
            "failed_checks": ["quantity_identity", "unit_compatibility"],
            "uncertainty_note": "Experimental pressure missing (p n/a); pressure residual undefined.",
        })

    # 3. Oxygen Partial Pressure P_O2
    if exp_po2 is not None:
        res_po2 = round(exp_po2 - sim_po2_psi, 3)
        c3, f3 = _gate_checks(quantity_identity=True, unit_compatibility=True, meaning_alignment=True)
        rows.append({
            "parameter": "Oxygen Partial Pressure (P_O2)",
            "row_kind": "derived_thermodynamic_input",
            "unit": "psi",
            "experimental_value": f"{exp_po2:.3f} psi",
            "experimental_status": record.get("field_provenance", {}).get("po2", "Calculated (Dalton)"),
            "simulation_value": f"{sim_po2_psi:.3f} psi",
            "simulation_status": "Calculated (Dalton's Law)",
            "residual": f"{res_po2:+.3f} psi",
            "residual_numeric": res_po2,
            "comparable": True,
            "checks": c3,
            "failed_checks": f3,
            "uncertainty_note": "Dalton identity comparison; matching P_O2 at different total pressure still alters N2 thermal sink.",
        })
    else:
        c3, _ = _gate_checks(quantity_identity=False, unit_compatibility=False, meaning_alignment=False)
        rows.append({
            "parameter": "Oxygen Partial Pressure (P_O2)",
            "row_kind": "derived_thermodynamic_input",
            "unit": "psi",
            "experimental_value": "NOT_REPORTED (requires O2 & P)",
            "experimental_status": "Not reported",
            "simulation_value": f"{sim_po2_psi:.3f} psi",
            "simulation_status": "Calculated (Dalton's Law)",
            "residual": "NOT DIRECTLY COMPARABLE — RESIDUAL NOT CALCULATED",
            "residual_numeric": None,
            "comparable": False,
            "checks": c3,
            "failed_checks": ["quantity_identity", "unit_compatibility"],
            "uncertainty_note": "P_O2 cannot be computed without both experimental O2 and pressure.",
        })

    # 4. Gravity (g)
    if exp_g is not None and exp_g_label != "SIMULATED_PARTIAL":
        res_g = round(exp_g - sim_gravity_g, 3)
        c4, f4 = _gate_checks(quantity_identity=True, unit_compatibility=True, meaning_alignment=True)
        rows.append({
            "parameter": "Gravitational Acceleration",
            "row_kind": "input_condition",
            "unit": "g",
            "experimental_value": f"{exp_g:.3f}g ({exp_g_label})",
            "experimental_status": record.get("field_provenance", {}).get("gravity", "Reported"),
            "simulation_value": f"{sim_gravity_g:.3f}g",
            "simulation_status": "Simulation input parameter",
            "residual": f"{res_g:+.3f}g",
            "residual_numeric": res_g,
            "comparable": True,
            "checks": c4,
            "failed_checks": f4,
            "uncertainty_note": (
                "WARNING: Delta-g != 0 indicates different buoyancy regimes; 0g cannot directly validate partial-g fire behavior."
                if abs(res_g) > 0.03
                else "Direct gravity regime alignment."
            ),
        })
        if gravity_aligned:
            what_matches.append(f"Gravity regime aligns ({exp_g:.3f}g exp vs {sim_gravity_g:.3f}g sim)")
        else:
            what_differs.append(f"Gravity regime differs by {res_g:+.3f}g ({exp_g:.3f}g {exp_g_label} vs {sim_gravity_g:.3f}g sim)")
    else:
        c4, _ = _gate_checks(quantity_identity=True, unit_compatibility=False, meaning_alignment=False)
        rows.append({
            "parameter": "Gravitational Acceleration",
            "row_kind": "input_condition",
            "unit": "g vs E-field",
            "experimental_value": f"{exp_g_label} (E-field ionic body force in 0g)",
            "experimental_status": record.get("field_provenance", {}).get("gravity", "Reported"),
            "simulation_value": f"{sim_gravity_g:.3f}g",
            "simulation_status": "Simulation input parameter",
            "residual": "NOT DIRECTLY COMPARABLE — RESIDUAL NOT CALCULATED",
            "residual_numeric": None,
            "comparable": False,
            "checks": c4,
            "failed_checks": ["unit_compatibility", "meaning_alignment", "gravity_regime"],
            "uncertainty_note": "Electric-field ionic wind in ACME E-FIELD is NOT physically equivalent to gravitational buoyancy.",
        })
        what_differs.append(f"Gravity mechanism non-equivalent: {exp_g_label} E-field ionic wind in 0g vs {sim_gravity_g:.3f}g gravitational buoyancy")

    # 5. Forced Airflow (cm/s)
    if exp_af is not None and sim_airflow_cm_s is not None:
        res_af = round(exp_af - sim_airflow_cm_s, 2)
        c5, f5 = _gate_checks(quantity_identity=True, unit_compatibility=True, meaning_alignment=True)
        rows.append({
            "parameter": "Forced Airflow Velocity",
            "row_kind": "input_condition",
            "unit": "cm/s",
            "experimental_value": f"{exp_af:.2f} cm/s",
            "experimental_status": record.get("field_provenance", {}).get("airflow", "Reported"),
            "simulation_value": f"{sim_airflow_cm_s:.2f} cm/s",
            "simulation_status": "Simulation input parameter",
            "residual": f"{res_af:+.2f} cm/s",
            "residual_numeric": res_af,
            "comparable": True,
            "checks": c5,
            "failed_checks": f5,
            "uncertainty_note": "Bulk forced ventilation delta alters oxidizer transport, soot residence time, and extinction limits.",
        })
        if airflow_aligned:
            what_matches.append(f"Airflow velocity within +-2.0 cm/s ({exp_af:.1f} vs {sim_airflow_cm_s:.1f} cm/s)")
        else:
            what_differs.append(f"Airflow velocity differs by {res_af:+.2f} cm/s ({exp_af:.1f} exp vs {sim_airflow_cm_s:.1f} sim cm/s)")
    else:
        c5, _ = _gate_checks(quantity_identity=True, unit_compatibility=False, meaning_alignment=False)
        rows.append({
            "parameter": "Forced Airflow Velocity",
            "row_kind": "input_condition",
            "unit": "cm/s",
            "experimental_value": f"{exp_af:.2f} cm/s" if exp_af is not None else "NOT_REPORTED",
            "experimental_status": record.get("field_provenance", {}).get("airflow", "Not reported"),
            "simulation_value": f"{sim_airflow_cm_s:.2f} cm/s" if sim_airflow_cm_s is not None else "NOT_REPORTED",
            "simulation_status": "Simulation input parameter",
            "residual": "NOT DIRECTLY COMPARABLE — RESIDUAL NOT CALCULATED",
            "residual_numeric": None,
            "comparable": False,
            "checks": c5,
            "failed_checks": ["unit_compatibility", "airflow"],
            "uncertainty_note": "Airflow residual skipped because experimental or simulation airflow is unreported (never coerced to 0.0).",
        })

    # 6. Fuel & Geometry (categorical context)
    c6, f6 = _gate_checks(quantity_identity=False, unit_compatibility=False, meaning_alignment=False, enforce_context=True)
    rows.append({
        "parameter": "Fuel / Material & Sample Geometry",
        "row_kind": "categorical_context",
        "unit": "categorical",
        "experimental_value": f"{exp_fuel or 'NOT_REPORTED'} | Geo: {exp_geo or 'NOT_REPORTED'}",
        "experimental_status": record.get("field_provenance", {}).get("fuel", "Reported"),
        "simulation_value": f"{sim_material or 'Unspecified'} | Geo: {sim_geometry or 'Reference burner'}",
        "simulation_status": "Simulation material proxy",
        "residual": "NOT DIRECTLY COMPARABLE — RESIDUAL NOT CALCULATED",
        "residual_numeric": None,
        "comparable": False,
        "checks": c6,
        "failed_checks": f6,
        "uncertainty_note": "Polymer pyrolysis kinetics, thickness, and sample holder boundary heat loss differ across setups.",
    })
    if material_aligned:
        what_matches.append(f"Material aligns ({exp_fuel} vs {sim_material})")
    else:
        what_differs.append(f"Material mismatch ({exp_fuel or 'Unspecified'} exp vs {sim_material or 'Unspecified'} sim)")

    # 7. Physical Response / Model Output (strictly enforces all 8 comparability checks)
    obs_parts = [
        f"Outcome: {exp_outcome or 'NOT_REPORTED'}",
        f"Burn: {exp_burn_s}s" if exp_burn_s is not None else "Burn: NOT_REPORTED",
        f"HRR: {exp_hrr_w}W" if exp_hrr_w is not None else None,
    ]
    c7, f7 = _gate_checks(quantity_identity=False, unit_compatibility=False, meaning_alignment=False, enforce_context=True)
    rows.append({
        "parameter": "Combustion Response (Observed vs Model Output)",
        "row_kind": "response_validation_gate",
        "unit": "non-equivalent metrics",
        "experimental_value": " · ".join(p for p in obs_parts if p),
        "experimental_status": record.get("field_provenance", {}).get("outcome", "Measured / Not reported"),
        "simulation_value": f"Enhancement {sim_enh:.2f}x · Roper L_f ~{round(sim_lf_mm, 1)} mm · V_conv {sim_v_conv:.3f} m/s",
        "simulation_status": f"Derived simulation estimate (Roper conf {sim_roper_conf:.2f})",
        "residual": "NOT DIRECTLY COMPARABLE — RESIDUAL NOT CALCULATED",
        "residual_numeric": None,
        "comparable": False,
        "checks": c7,
        "failed_checks": f7,
        "uncertainty_note": "All 8 comparability checks must pass to subtract model predictions from measurements; dataset rows report burn time/HRR/outcome rather than Roper flame height in identical chamber/geometry conditions.",
    })

    response_gate_checks = c7
    response_passed = [k for k, v in response_gate_checks.items() if v]
    response_failed = [k for k, v in response_gate_checks.items() if not v]

    comparable_q = [r["parameter"] for r in rows if r["comparable"]]
    non_comparable_q = [r["parameter"] for r in rows if not r["comparable"]]

    if gravity_aligned and material_aligned and exp_o2 is not None and exp_atm is not None:
        applicability_assessment = (
            f"Input atmosphere/gravity conditions align closely with {record.get('acronym')}, but combustion response residual remains NOT CALCULATED because {len(response_failed)} comparability gate checks failed ({', '.join(response_failed)})."
        )
    else:
        applicability_assessment = (
            f"Experimental record ({record.get('acronym')}) serves only as a partial/proxy context check for the Pyros simulation: output residuals are blocked ({len(response_failed)}/8 gate checks failed: {', '.join(response_failed)})."
        )

    return {
        "record_id": record.get("record_id"),
        "investigation_acronym": record.get("acronym"),
        "simulation_label": sim_label,
        "strict_residual_policy": "Residuals computed ONLY for comparable same-unit reported parameters; model-vs-experiment combustion response residuals enforce all 8 comparability checks and display 'NOT DIRECTLY COMPARABLE — RESIDUAL NOT CALCULATED' when invalid.",
        "experimental_evidence": {
            "is_experimental": bool(record.get("is_experimental", True)),
            "is_planned_no_data": bool(record.get("is_planned_no_data", False)),
            "record_id": record.get("record_id"),
            "record_kind": record.get("record_kind"),
            "investigation_acronym": record.get("acronym"),
            "psi_id": record.get("psi_id"),
            "validation_status": record.get("validation_status"),
            "source_url": record.get("source_url"),
            "citation_ids": list(record.get("citation_ids", [])),
            "reported_inputs": {
                "o2_pct": exp_o2,
                "pressure_atm": exp_atm,
                "pressure_psi": record.get("pressure_psi"),
                "po2_psi": exp_po2,
                "diluent": record.get("diluent"),
                "gravity": exp_g_label,
                "gravity_g": exp_g,
                "airflow_cm_s": exp_af,
                "fuel": exp_fuel,
                "sample_geometry": exp_geo,
                "temperature_k": exp_temp_k,
            },
            "observed_metrics": {
                "outcome": exp_outcome,
                "burn_time_s": exp_burn_s,
                "heat_release_w": exp_hrr_w,
                "ignition_condition": record.get("ignition_condition"),
            },
            "field_provenance": record.get("field_provenance", {}),
        },
        "pyros_simulation": {
            "is_simulation_or_theory": True,
            "is_experimental": False,
            "simulation_label": sim_label,
            "physics_engine_version": PHYSICS_ENGINE_VERSION,
            "inputs": {
                "o2_pct": sim_o2_pct,
                "pressure_atm": sim_pressure_atm,
                "pressure_psi": round(sim_psi, 2),
                "po2_psi": sim_po2_psi,
                "gravity_g": sim_gravity_g,
                "material": sim_material,
                "geometry": sim_geometry,
                "airflow_cm_s": sim_airflow_cm_s,
                "boundary_conditions": sim_boundary_conditions,
            },
            "derived_outputs": {
                "po2_psi": sim_po2_psi,
                "oxygen_enhancement_factor": sim_enh,
                "roper_flame_height_mm": round(sim_lf_mm, 2),
                "roper_confidence": round(sim_roper_conf, 3),
                "roper_confidence_label": roper_confidence_label(sim_roper_conf, sim_gravity_g),
                "natural_convection_velocity_m_s": sim_v_conv,
                "buoyancy_grashof_ratio": sim_gr_ratio,
                "quiescent_extinction": sim_quiescent,
            },
            "physics_models": sim_physics_spec,
        },
        "residual_gate": {
            "overall_response_comparable": False,
            "status_banner": "NOT DIRECTLY COMPARABLE — RESIDUAL NOT CALCULATED",
            "checks": response_gate_checks,
            "checks_passed": response_passed,
            "checks_failed": response_failed,
        },
        "explanation": {
            "what_matches": what_matches,
            "what_differs": what_differs,
            "comparable_quantities": comparable_q,
            "non_comparable_quantities": non_comparable_q,
            "missing_inputs_blocking_comparison": missing_blocking,
            "applicability_assessment": applicability_assessment,
        },
        "rows": rows,
        "mismatches_summary": [r["parameter"] for r in rows if r["comparable"] and r["residual_numeric"] not in (None, 0, 0.0)],
    }


def build_reproducible_report_payload(
    analysis: dict[str, Any],
    coverage: dict[str, Any],
    *,
    generated_at_iso: Optional[str] = None,
    filters_applied: Optional[dict[str, Any]] = None,
    dataset_identity: Optional[dict[str, Any]] = None,
    data_source_status: str = "live_scientific_data_engine",
) -> dict[str, Any]:
    """Generate a self-contained reproducible v3.0 Evidence Map report payload & deterministic manifest."""
    import hashlib
    from datetime import datetime, timezone

    ts = generated_at_iso or datetime.now(timezone.utc).isoformat()
    target = analysis.get("target") or {}
    rec_summary = analysis.get("verdict", {}).get("reconciliation") or {}
    gap_analysis = analysis.get("gap_analysis") or {}
    cov_matrix = analysis.get("coverage_matrix") or gap_analysis.get("coverage_matrix") or {}
    ds_ident = dataset_identity
    if not ds_ident:
        try:
            ds_ident = get_scientific_data_engine().dataset_identity
        except Exception:
            ds_ident = {}

    csv_sha = coverage.get("csv_sha256") or ds_ident.get("sha256_full") or "unknown"
    ds_ver = coverage.get("dataset_version") or ds_ident.get("dataset_version") or "pyros-sde-3.0.0"
    schema_ver = coverage.get("engine_schema_version") or ds_ident.get("engine_schema_version") or "3.0.0"
    norm_ver = coverage.get("normalization_version") or ds_ident.get("normalization_version") or "norm-3.0.0"
    phys_ver = analysis.get("derived_physics_estimate", {}).get("physics_engine_version") or coverage.get("simulation_engine_version") or PHYSICS_ENGINE_VERSION

    manifest_seed = "|".join([
        str(csv_sha),
        str(ds_ver),
        str(schema_ver),
        str(norm_ver),
        str(phys_ver),
        f"{target.get('o2_pct', '')}",
        f"{target.get('pressure_atm', '')}",
        f"{target.get('gravity_g', '')}",
        f"{rec_summary.get('primary_sum_check', '')}",
        f"{len(analysis.get('matching_executed', []))}",
    ])
    manifest_id = f"MANIFEST-{hashlib.sha256(manifest_seed.encode('utf-8')).hexdigest()[:16].upper()}"

    # Collect structured citations from CITATION_REGISTRY + fallback URL entries
    citations: list[dict[str, Any]] = []
    seen_cids: set[str] = set()
    seen_urls: set[str] = set()
    cited_registry_entries: list[dict[str, Any]] = []

    for rec in [
        *analysis.get("matching_executed", []),
        *analysis.get("matching_matrix_conditions", []),
        *analysis.get("matching_planned", []),
        *analysis.get("nearest_executed", [])[:6],
    ]:
        for cid in rec.get("citation_ids", []) or []:
            if cid not in seen_cids:
                cobj = get_citation_by_id(cid)
                if cobj:
                    seen_cids.add(cid)
                    cited_registry_entries.append(cobj)
        u = rec.get("source_url")
        if u and u not in seen_urls:
            seen_urls.add(u)
            citations.append({
                "investigation": rec.get("acronym"),
                "reference": rec.get("doi_or_report_id") or rec.get("source_reference"),
                "url": u,
                "citation_ids": list(rec.get("citation_ids", [])),
            })

    for m in (analysis.get("physics_models") or {}).get("models", []):
        for cid in m.get("citation_ids", []) or []:
            if cid not in seen_cids:
                cobj = get_citation_by_id(cid)
                if cobj:
                    seen_cids.add(cid)
                    cited_registry_entries.append(cobj)

    non_exp_disclosures = [
        "Derived physics outputs (Dalton, O2 Enhancement, Roper L_f, Natural Convection, Grashof ratio, Quiescent check) are model-derived screening calculations, NOT experimental NASA test measurements.",
        "Planned lunar investigations (LUCI, FM2) contain 0 flight combustion data and are excluded from executed run counts.",
        "Hypothetical research proposals are labeled 'HYPOTHETICAL RESEARCH PROPOSAL — NOT AN APPROVED NASA EXPERIMENT'.",
        "Matching bulk % O2 and total pressure never establishes material/gravity fire-safety equivalence or NASA-STD-6001 compliance.",
    ]

    report_manifest = {
        "report_manifest_id": manifest_id,
        "report_schema": "pyros-evidence-report-v3.0",
        "generated_at_utc": ts,
        "data_source_status": data_source_status,
        "dataset_identity": {
            "original_filename": ds_ident.get("original_filename", "test_data.csv"),
            "sha256_full": csv_sha,
            "csv_sha256_short": str(csv_sha)[:16],
            "dataset_version": ds_ver,
            "engine_schema_version": schema_ver,
            "normalization_version": norm_ver,
            "stable_identity_hash": ds_ident.get("stable_identity_hash"),
        },
        "physics_engine_version": phys_ver,
        "scenario_configuration": target,
        "filters_applied": filters_applied or {},
        "filtered_pool_counts": analysis.get("filtered_pool_counts", {}),
        "counts_snapshot": {
            "primary_sum_check": rec_summary.get("primary_sum_check"),
            "exact_matches_count": rec_summary.get("exact_matches_count"),
            "close_matches_count": rec_summary.get("close_matches_count"),
            "o2_only_matches_count": rec_summary.get("o2_only_matches_count"),
            "pressure_only_matches_count": rec_summary.get("pressure_only_matches_count"),
            "missing_both_axes_count": rec_summary.get("missing_both_axes_count"),
            "outside_window_count": rec_summary.get("outside_window_count"),
            "matching_matrix_conditions_count": len(analysis.get("matching_matrix_conditions", [])),
            "matching_planned_missions_count": len(analysis.get("matching_planned", [])),
        },
        "counting_rules": list(coverage.get("counting_rules", [])),
    }

    return {
        "report_schema": "pyros-evidence-report-v3.0",
        "report_manifest": report_manifest,
        "report_manifest_id": manifest_id,
        "generated_at_utc": ts,
        "dataset_identity": report_manifest["dataset_identity"],
        "dataset_version": ds_ver,
        "csv_sha256": csv_sha,
        "simulation_engine_version": phys_ver,
        "scenario_configuration": target,
        "evidence_classification": analysis.get("verdict"),
        "reconciliation_summary": rec_summary,
        "model_equations_and_assumptions": analysis.get("physics_models"),
        "parameter_sensitivity": analysis.get("parameter_sensitivity"),
        "gap_analysis_and_proposals": gap_analysis,
        "coverage_matrix": cov_matrix,
        "hypothetical_proposals": gap_analysis.get("hypothetical_proposals", []),
        "matched_experimental_records": analysis.get("matching_executed", []),
        "matching_matrix_conditions": analysis.get("matching_matrix_conditions", []),
        "matching_planned_missions": analysis.get("matching_planned", []),
        "source_citations": citations,
        "citations_registry_entries": cited_registry_entries,
        "non_experiment_disclosures": non_exp_disclosures,
        "known_limitations": analysis.get("verdict", {}).get("limitations", []),
    }


def render_reproducible_markdown_report(report: dict[str, Any]) -> str:
    """Serialize a v3.0 reproducible report payload into self-contained scientific Markdown."""
    manifest = report.get("report_manifest") or {}
    ds = report.get("dataset_identity") or {}
    target = report.get("scenario_configuration") or {}
    verdict = report.get("evidence_classification") or {}
    rec = report.get("reconciliation_summary") or {}
    phys = report.get("model_equations_and_assumptions") or {}
    gap = report.get("gap_analysis_and_proposals") or {}
    cm = report.get("coverage_matrix") or {}
    proposals = report.get("hypothetical_proposals") or []

    lines: list[str] = [
        f"# Project Pyros — Reproducible Scientific Evidence Report ({report.get('report_schema', 'pyros-evidence-report-v3.0')})",
        "",
        "## 1. Report Manifest & Dataset Provenance",
        f"- **Manifest ID:** `{report.get('report_manifest_id')}`",
        f"- **Generated (UTC):** `{report.get('generated_at_utc')}`",
        f"- **Data Source Status:** `{manifest.get('data_source_status', 'live_scientific_data_engine')}`",
        f"- **Source Filename:** `{ds.get('original_filename', 'test_data.csv')}`",
        f"- **CSV SHA-256 (64-char):** `{report.get('csv_sha256')}`",
        f"- **Dataset Version:** `{report.get('dataset_version')}` | **Schema:** `{ds.get('engine_schema_version')}` | **Normalization:** `{ds.get('normalization_version')}`",
        f"- **Physics Engine Version:** `{report.get('simulation_engine_version')}`",
        "",
        "## 2. Target Habitat / Scenario Specification",
        f"- **Preset:** `{target.get('preset_label') or 'Custom Scenario'}` (`{target.get('preset_id') or 'custom'}`)",
        f"- **Atmosphere:** {target.get('o2_pct')}% O2 at {target.get('pressure_atm')} atm ({target.get('pressure_psi')} psi / {target.get('pressure_kpa')} kPa); P_O2 = {target.get('po2_psi')} psi",
        f"- **Gravity / Airflow / Material / Geometry:** {target.get('gravity_g')}g | airflow={target.get('airflow_cm_s') if target.get('airflow_cm_s') is not None else 'NOT_REPORTED'} cm/s | material={target.get('material') or 'UNSPECIFIED'} | geometry={target.get('geometry') or 'UNSPECIFIED'}",
        f"- **Tolerances:** Exact (+-{target.get('exact_o2')}% O2, +-{target.get('exact_atm')} atm) | Close (+-{target.get('tolerance_o2')}% O2, +-{target.get('tolerance_atm')} atm)",
        "",
        "## 3. Experimental Reconciliation & Verdict",
        f"- **Classification:** **{verdict.get('classification')}**",
        f"- **Summary:** {verdict.get('summary')}",
        f"- **Mutually Exclusive 6-Bucket Reconciliation (sum={rec.get('primary_sum_check')} / pool={rec.get('total_pool_runs')}):**",
        f"  - Exact matches: {rec.get('exact_matches_count')}",
        f"  - Close matches: {rec.get('close_matches_count')}",
        f"  - O2-only matches: {rec.get('o2_only_matches_count')}",
        f"  - Pressure-only matches: {rec.get('pressure_only_matches_count')}",
        f"  - Missing both axes: {rec.get('missing_both_axes_count')}",
        f"  - Outside window: {rec.get('outside_window_count')}",
        f"- **Test-Matrix Summary Conditions in Box (separate entity):** {len(report.get('matching_matrix_conditions', []))}",
        f"- **Planned Missions in Box (0 Flight Data):** {len(report.get('matching_planned_missions', []))}",
        "",
        "## 4. Physics Models & Uncertainty Disclosure (Derived Estimates Only)",
        f"> {phys.get('disclaimer', 'Theoretical/model-derived outputs ONLY.')}",
        "",
        "| Model ID | Equation | Computed Value | Applicability Classification | Uncertainty Level |",
        "| --- | --- | --- | --- | --- |",
    ]
    for m in phys.get("models", []):
        out = m.get("output") or {}
        unc = m.get("uncertainty") or {}
        val_txt = f"{out.get('value')} {out.get('unit')}" if out.get("value") is not None else f"UNAVAILABLE ({out.get('availability')})"
        lines.append(
            f"| `{m.get('id')}` | `{m.get('equation')}` | {val_txt} | `{m.get('applicability_classification')}` | `{unc.get('overall_confidence')}` |"
        )

    lines.extend([
        "",
        "## 5. Multi-Parameter Evidence Gap Analysis (10 Dimensions)",
        f"- **Partial Gravity Gap:** {gap.get('partial_gravity_gap_statement')}",
        "",
        "| Dimension | Target | Status | Supporting Count |",
        "| --- | --- | --- | ---: |",
    ])
    for d in gap.get("dimensions", []):
        lines.append(f"| {d.get('parameter')} | {d.get('target')} | `{d.get('status')}` | {d.get('count')} |")

    lines.extend([
        "",
        "## 6. Research Coverage Matrix (Direct vs Proxy vs Simulation-Only)",
        "| Regime | Status | Executed Runs | Matrix Conditions | Proxy Runs | Planned | Simulation |",
        "| --- | --- | ---: | ---: | ---: | ---: | ---: |",
    ])
    for c in cm.get("cells", []):
        lines.append(
            f"| {c.get('label')} | `{c.get('coverage_status')}` | {c.get('executed_runs_count')} | {c.get('matrix_conditions_count')} | {c.get('proxy_o2p_runs_count')} | {c.get('planned_conditions_count')} | {c.get('simulation_conditions_count')} |"
        )

    lines.extend([
        "",
        "## 7. Hypothetical Research Proposals (NOT Approved NASA Experiments)",
    ])
    if not proposals:
        lines.append("- No additional hypothetical proposals triggered for the current target filters.")
    for p in proposals:
        lines.append(f"- **{p.get('proposal_id')}** [`{p.get('proposal_badge')}`]: {p.get('title')} — Gaps: {', '.join(p.get('identified_gap', []))}")

    lines.extend([
        "",
        "## 8. Scientific Disclosures & Limitations",
    ])
    for disc in report.get("non_experiment_disclosures", []):
        lines.append(f"- [DISCLOSURE] {disc}")
    for lim in report.get("known_limitations", []):
        lines.append(f"- [LIMITATION] {lim}")

    lines.extend(["", "## 9. Citations Registry"])
    for cit in report.get("citations_registry_entries", []):
        lines.append(
            f"- `{cit.get('citation_id')}` [{cit.get('source_tier')}, {cit.get('verification_status')}]: {cit.get('document_identifier')} — {cit.get('title')} ({cit.get('canonical_url')})"
        )

    return "\n".join(lines) + "\n"


def render_reproducible_csv_report(report: dict[str, Any]) -> str:
    """Render unit-bearing, explicit NOT_REPORTED/NOT_APPLICABLE CSV rows without coercing nulls to 0."""
    import csv
    import io

    manifest_id = str(report.get("report_manifest_id") or "")
    sha_short = str((report.get("dataset_identity") or {}).get("csv_sha256_short") or report.get("csv_sha256", ""))[:16]
    records = [
        *report.get("matched_experimental_records", []),
        *report.get("matching_matrix_conditions", []),
        *report.get("matching_planned_missions", []),
    ]

    headers = [
        "record_id",
        "record_kind",
        "reconciliation_bucket",
        "dataset_source",
        "investigation_id",
        "acronym",
        "psi_id",
        "source_channel",
        "validation_status",
        "gravity_regime",
        "gravity_earth_g",
        "oxygen_pct",
        "pressure_atm",
        "pressure_psi",
        "pressure_kpa",
        "po2_psi",
        "diluent_gas",
        "airflow_cm_s",
        "fuel_material",
        "fuel_state",
        "sample_geometry",
        "outcome_reported",
        "burn_time_s",
        "heat_release_w",
        "temperature_k",
        "citation_ids",
        "source_url",
        "csv_sha256_short",
        "report_manifest_id",
    ]

    def _cell(val: Any, *, planned_na: bool = False) -> str:
        if planned_na and val is None:
            return "NOT_APPLICABLE"
        if val is None or (isinstance(val, str) and not val.strip()):
            return "NOT_REPORTED"
        return str(val)

    buf = io.StringIO()
    writer = csv.writer(buf, lineterminator="\n")
    writer.writerow(headers)
    for r in records:
        is_planned = bool(r.get("is_planned_no_data"))
        po2_missing_na = (r.get("oxygen_pct") is None or r.get("pressure_atm") is None)
        writer.writerow([
            _cell(r.get("record_id")),
            _cell(r.get("record_kind")),
            _cell(r.get("primary_category")),
            _cell(r.get("dataset_source")),
            _cell(r.get("investigation_id")),
            _cell(r.get("acronym")),
            _cell(r.get("psi_id")),
            _cell(r.get("source")),
            _cell(r.get("validation_status")),
            _cell(r.get("gravity")),
            _cell(r.get("gravity_g")),
            _cell(r.get("oxygen_pct")),
            _cell(r.get("pressure_atm")),
            _cell(r.get("pressure_psi")),
            _cell(r.get("pressure_kpa")),
            "NOT_APPLICABLE" if po2_missing_na and r.get("po2_psi") is None else _cell(r.get("po2_psi")),
            _cell(r.get("diluent")),
            _cell(r.get("airflow_cm_s")),
            _cell(r.get("fuel")),
            _cell(r.get("fuel_state")),
            _cell(r.get("sample_geometry")),
            "NOT_APPLICABLE" if is_planned and r.get("outcome") is None else _cell(r.get("outcome")),
            "NOT_APPLICABLE" if is_planned and r.get("burn_time_s") is None else _cell(r.get("burn_time_s")),
            "NOT_APPLICABLE" if is_planned and r.get("heat_release_w") is None else _cell(r.get("heat_release_w")),
            _cell(r.get("temperature_k"), planned_na=is_planned),
            ";".join(r.get("citation_ids", [])) if r.get("citation_ids") else "NOT_REPORTED",
            _cell(r.get("source_url")),
            sha_short,
            manifest_id,
        ])

    return buf.getvalue()
