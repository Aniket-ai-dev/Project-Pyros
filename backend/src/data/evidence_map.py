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

from src.data.models import Investigation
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
        if fuel_state_filter.lower() not in [str(p).lower() for p in pt.get("fuel_phases", [])]:
            return False
    if gravity_filter and gravity_filter.upper() != "ALL":
        if str(pt.get("gravity", "")).upper() != gravity_filter.upper():
            return False
    if record_kind_filter and record_kind_filter.upper() != "ALL":
        if str(pt.get("record_kind", "")).lower() != record_kind_filter.lower():
            return False
    if source_filter and source_filter.upper() != "ALL":
        q_src = source_filter.strip().lower()
        if q_src not in (
            str(pt.get("source", "")).lower(),
            str(pt.get("dataset_source", "")).lower(),
            str(pt.get("validation_status", "")).lower(),
        ):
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
        if outcome_filter.lower() == "usable_only":
            if not pt.get("has_usable_outcome"):
                return False
        elif str(pt.get("outcome") or "").lower() != outcome_filter.lower():
            return False
    return True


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
) -> dict[str, Any]:
    """Perform multi-parameter Scientific Evidence Gap Analysis for a habitat or custom scenario."""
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
        if target_gravity_g < 0.25:
            grav_regime = f"Lunar partial gravity ({target_gravity_g:.3f}g)"
        else:
            grav_regime = f"Martian/intermediate partial gravity ({target_gravity_g:.3f}g)"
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
            f"0 Earth-gravity (1.00g) baseline runs are included in this spaceflight dataset; "
            f"only 0.00g microgravity and simulated partial-g flight runs are indexed."
        )

    dimensions: list[dict[str, Any]] = [
        {
            "parameter": "Oxygen Concentration",
            "target": f"{target_o2:.1f}% O₂",
            "status": "supported" if o2_support_count >= 5 else ("partial" if o2_support_count > 0 else "unsupported"),
            "count": o2_support_count,
            "detail": (
                f"{o2_support_count} experimental runs fall within ±{tolerance_o2:.1f}% of {target_o2:.1f}% O₂ "
                f"({len(matching_runs)} also match pressure)."
                if o2_support_count > 0
                else f"0 experimental runs exist within ±{tolerance_o2:.1f}% of {target_o2:.1f}% O₂ (database span: 12.0%–85.0% O₂)."
            ),
        },
        {
            "parameter": "Total Pressure",
            "target": f"{target_atm:.3f} atm ({target_psi:.1f} psi)",
            "status": "supported" if p_support_count >= 5 else ("partial" if p_support_count > 0 else "unsupported"),
            "count": p_support_count,
            "detail": (
                f"{p_support_count} experimental runs fall within ±{tolerance_atm:.2f} atm of {target_atm:.3f} atm."
                if p_support_count > 0
                else f"0 experimental runs fall within ±{tolerance_atm:.2f} atm of {target_atm:.3f} atm (database span: 0.426–5.000 atm)."
            ),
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
                else (
                    f"{len(mat_in_box)} runs match '{target_material}' inside the O₂-P box "
                    f"({len(mat_all)} total matching runs across all pressures/O₂ levels)."
                )
            ),
        },
        {
            "parameter": "Sample Geometry",
            "target": target_geometry or "Compatible specimen geometry",
            "status": "supported" if len(geo_in_box) >= 2 else ("partial" if len(geo_in_box) == 1 else "unsupported"),
            "count": len(geo_in_box),
            "detail": (
                f"{len(geo_in_box)} matching O₂-P runs include explicit compatible sample geometry metadata."
                if geo_in_box
                else "No matching O₂-P runs verify the requested sample thickness/geometry."
            ),
        },
        {
            "parameter": "Airflow / Ventilation",
            "target": f"{target_airflow_cm_s:.1f} cm/s" if target_airflow_cm_s is not None else "Reported airflow",
            "status": "supported" if len(airflow_in_box) >= 2 else ("partial" if len(airflow_in_box) == 1 else "unsupported"),
            "count": len(airflow_in_box),
            "detail": (
                f"{len(airflow_in_box)} matching O₂-P runs report compatible airflow velocities."
                if airflow_in_box
                else "Matching O₂-P runs either omit airflow telemetry or differ from target ventilation speed."
            ),
        },
        {
            "parameter": "Gravity Regime",
            "target": f"{target_gravity_g:.3f}g",
            "status": "supported" if len(direct_gravity_in_box) >= 2 else ("partial" if len(direct_gravity_runs) > 0 else "unsupported"),
            "count": len(direct_gravity_in_box),
            "detail": gravity_statement,
        },
    ]

    supported = [d["parameter"] for d in dimensions if d["status"] == "supported"]
    indirect = [d["parameter"] for d in dimensions if d["status"] == "partial"]
    unsupported = [d["parameter"] for d in dimensions if d["status"] == "unsupported"]

    recommendations: list[str] = []
    if is_partial_g_target:
        planned_names = ", ".join(sorted({p["acronym"] for p in planned_points})) or "LUCI / FM2"
        recommendations.append(
            f"Conduct partial-gravity ({target_gravity_g:.3f}g) solid-fuel flammability tests (such as planned {planned_names}) at {target_o2:.1f}% O₂ and {target_psi:.1f} psi to bridge the 0g→{target_gravity_g:.3f}g buoyancy gap."
        )
    if mat_tokens and len(mat_in_box) == 0:
        recommendations.append(
            f"Test {target_material} specifically at {target_o2:.1f}% O₂ / {target_psi:.1f} psi; existing {len(mat_all)} '{target_material}' runs were conducted at other atmospheric conditions."
        )
    if len(airflow_in_box) == 0:
        recommendations.append(
            "Measure forced-convection flame spread across 0–30 cm/s ventilation velocities under target atmosphere pressure."
        )
    if len(o2_support_count if isinstance(o2_support_count, list) else []) == 0 and o2_support_count == 0:
        recommendations.append(
            f"Acquire experimental combustion measurements near {target_o2:.1f}% O₂ (outside current 12%–85% O₂ experimental coverage)."
        )
    if not recommendations:
        recommendations.append(
            "Verify ignition energy, specimen thickness, and gas-product (CO/CO₂) telemetry across replicate runs before generalizing."
        )

    return {
        "target_summary": {
            "o2_pct": target_o2,
            "pressure_atm": round(target_atm, 4),
            "pressure_psi": round(target_psi, 2),
            "gravity_g": target_gravity_g,
            "material": target_material,
            "geometry": target_geometry,
            "airflow_cm_s": target_airflow_cm_s,
        },
        "dimensions": dimensions,
        "supported_parameters": supported,
        "indirect_parameters": indirect,
        "unsupported_parameters": unsupported,
        "partial_gravity_gap_statement": gravity_statement,
        "is_partial_gravity_unsupported": is_partial_g_target and len(direct_gravity_runs) == 0,
        "recommended_experiments": recommendations,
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
    outside_range: list[dict[str, Any]] = []
    missing_axis_runs: list[dict[str, Any]] = []
    executed_with_coords: list[dict[str, Any]] = []

    matching_matrix_in_box: list[dict[str, Any]] = []
    planned_in_box: list[dict[str, Any]] = []

    def _enrich(pt: dict[str, Any]) -> dict[str, Any]:
        o2_val = pt.get("oxygen_pct")
        p_val = pt.get("pressure_atm")
        d_o2 = abs(o2_val - target_o2) if o2_val is not None else None
        d_atm = abs(p_val - target_atm) if p_val is not None else None
        norm_dist = (
            _normalized_distance(o2_val, p_val, target_o2, target_atm)
            if (o2_val is not None and p_val is not None)
            else 999.0
        )
        return {
            **pt,
            "delta_o2_pct": round(o2_val - target_o2, 2) if o2_val is not None else None,
            "delta_atm": round(p_val - target_atm, 4) if p_val is not None else None,
            "abs_delta_o2": round(d_o2, 2) if d_o2 is not None else None,
            "abs_delta_atm": round(d_atm, 4) if d_atm is not None else None,
            "normalized_distance": norm_dist,
        }

    for pt in all_filtered_runs:
        enriched = _enrich(pt)
        d_o2 = enriched["abs_delta_o2"]
        d_atm = enriched["abs_delta_atm"]
        o2_match = d_o2 is not None and d_o2 <= tol_o2 + 1e-9
        p_match = d_atm is not None and d_atm <= tol_atm + 1e-9

        if d_o2 is None or d_atm is None:
            missing_axis_runs.append(enriched)
        else:
            executed_with_coords.append(enriched)

        if o2_match and p_match:
            if d_o2 <= ex_o2 + 1e-9 and d_atm <= ex_atm + 1e-9:
                enriched["match_tier"] = "exact"
                exact_matches.append(enriched)
            else:
                enriched["match_tier"] = "close"
                close_matches.append(enriched)
        elif o2_match and not p_match:
            enriched["match_tier"] = "o2_only"
            o2_only_matches.append(enriched)
        elif p_match and not o2_match:
            enriched["match_tier"] = "pressure_only"
            pressure_only_matches.append(enriched)
        else:
            enriched["match_tier"] = "outside"
            outside_range.append(enriched)

    for pt in all_filtered_matrix:
        enriched = _enrich(pt)
        d_o2 = enriched["abs_delta_o2"]
        d_atm = enriched["abs_delta_atm"]
        if d_o2 is not None and d_atm is not None and d_o2 <= tol_o2 + 1e-9 and d_atm <= tol_atm + 1e-9:
            matching_matrix_in_box.append(enriched)

    for pt in all_filtered_planned:
        enriched = _enrich(pt)
        d_o2 = enriched["abs_delta_o2"]
        d_atm = enriched["abs_delta_atm"]
        if d_o2 is not None and d_atm is not None and d_o2 <= tol_o2 + 1e-9 and d_atm <= tol_atm + 1e-9:
            planned_in_box.append(enriched)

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
            "gravity_g": g_for_physics,
            "po2_psi": po2_psi,
            "po2_kpa": po2_kpa,
            "earth_baseline_po2_psi": 3.09,
            "oxygen_enhancement_factor": flammability_factor,
            "estimated_flame_height_mm": round(flame_height_mm, 1),
            "roper_confidence": flame_conf,
            "note": "Derived from Dalton partial-pressure scaling (P_O2/3.087)^1.4 and Roper g^-0.25 bounds — simulation/theoretical estimate ONLY, not experimental data.",
        },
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
            "outside_range_count": len(outside_range),
            "missing_axis_runs_count": len(missing_axis_runs),
            "test_conditions_in_box_count": n_matrix,
            "planned_in_box_count": n_planned,
            "solid_executed_in_box_count": solid_exec_count,
            "usable_outcome_runs_count": usable_outcomes_count,
            "distinct_investigations_count": n_distinct_invs,
            "has_nearby_proxy": has_nearby_proxy,
            "limitations": limitations,
        },
        "matching_exact": exact_matches,
        "matching_close": close_matches,
        "matching_executed": matching_executed,
        "matching_o2_only": o2_only_matches[:100],
        "matching_pressure_only": pressure_only_matches[:100],
        "matching_matrix_conditions": matching_matrix_in_box,
        "matching_planned": planned_in_box,
        "nearest_executed": nearest_executed,
        "source_breakdown": source_breakdown,
        "category_breakdown": category_breakdown,
        "gap_analysis": gap_analysis,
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
