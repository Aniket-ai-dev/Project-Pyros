"""Deterministic Oxygen & Pressure Evidence Map analytics and AI grounding.

Builds experimental scatter-plot records, tolerance-box matching, source and
category breakdowns, evidence verdicts, and grounded AI prompts strictly from
verified NASA PSI Investigation records in :class:`PSIKnowledgeBase`.

Never fabricates experimental test runs, missing outcomes, or uningested
datasets (such as Saffire IV-VI or SoFIE-GEL). Planned missions (LUCI, FM2)
are kept strictly separated from executed flight observations.
"""

from __future__ import annotations

import logging
import math
from typing import Any, Optional

from src.data.models import FuelType, GravityCondition, Investigation
from src.extrapolator.physics_constraints import CombustionPhysics

logger = logging.getLogger(__name__)

ATM_TO_PSI = 14.696

HABITAT_PRESETS: dict[str, dict[str, Any]] = {
    "iss": {
        "id": "iss",
        "label": "ISS",
        "o2_pct": 21.0,
        "pressure_psi": 14.7,
        "pressure_atm": round(14.7 / ATM_TO_PSI, 4),
        "gravity_g": 0.0,
        "description": "International Space Station sea-level equivalent cabin (0.00g)",
    },
    "test_std": {
        "id": "test_std",
        "label": "Test Standard",
        "o2_pct": 30.0,
        "pressure_psi": 10.2,
        "pressure_atm": round(10.2 / ATM_TO_PSI, 4),
        "gravity_g": 0.0,
        "description": "Exploration test atmosphere benchmark (30% O2 / 10.2 psi)",
    },
    "moon_base": {
        "id": "moon_base",
        "label": "Moon Base",
        "o2_pct": 34.0,
        "pressure_psi": 8.2,
        "pressure_atm": round(8.2 / ATM_TO_PSI, 4),
        "gravity_g": 0.166,
        "description": "Artemis lunar exploration habitat target (34% O2 / 8.2 psi / 0.166g)",
    },
    "spacesuit": {
        "id": "spacesuit",
        "label": "Spacesuit",
        "o2_pct": 100.0,
        "pressure_psi": 4.3,
        "pressure_atm": round(4.3 / ATM_TO_PSI, 4),
        "gravity_g": 0.166,
        "description": "Extravehicular Activity (EVA) pure-O2 suit pressure (100% O2 / 4.3 psi)",
    },
}

DATASET_SCHEMA_LIMITATIONS: list[str] = [
    "Records reflect summary test-matrix conditions across 22 NASA PSI investigations (52 total conditions), not individual granular run logs.",
    "Pressures in the verified 22-investigation dataset span 8.2 to 14.7 psi (0.56 to 1.00 atm); no experimental runs exist above 1.00 atm or with missing pressure (p n/a).",
    "Per-test-point pass/fail combustion outcomes (e.g., burned vs. flame out) are not present in the PSI summary schema; only investigation-level key_findings are recorded.",
    "Newer technical-report datasets referenced in literature (such as Saffire IV-VI and SoFIE-GEL) are not yet ingested into the 22-investigation PSI knowledge base.",
    "LUCI and FM2 are planned partial-lunar investigations with target conditions (21% O2 / 14.7 psi and 34% O2 / 8.2 psi) but zero executed experimental flight data.",
]


def format_dataset_source(inv: Investigation) -> str:
    """Derive a consistent dataset source label strictly from verified metadata."""
    if inv.project == "ACME":
        if inv.acronym == "Flame Design":
            return "ACME/Flame Design"
        return f"ACME {inv.acronym}"
    return inv.acronym


def build_evidence_points(investigations: list[Investigation]) -> list[dict[str, Any]]:
    """Flatten verified Investigation atmosphere conditions into EvidencePoint dicts."""
    points: list[dict[str, Any]] = []
    for inv in investigations:
        has_solid = any(f.fuel_type == FuelType.SOLID for f in inv.fuels)
        fuel_phases = sorted({f.fuel_type.value for f in inv.fuels})
        fuel_materials = [f.material_name for f in inv.fuels]
        is_planned = inv.gravity == GravityCondition.PARTIAL_LUNAR
        dataset_source = format_dataset_source(inv)

        for idx, atm in enumerate(inv.atmosphere):
            p_psi = float(atm.pressure_psi)
            p_atm = round(p_psi / ATM_TO_PSI, 4)
            o2_pct = float(atm.oxygen_pct)
            po2_psi = round(CombustionPhysics.oxygen_partial_pressure_psi(p_psi, o2_pct), 3)

            points.append({
                "point_id": f"{inv.id}:{idx}",
                "investigation_id": inv.id,
                "acronym": inv.acronym,
                "name": inv.name,
                "dataset_source": dataset_source,
                "project": inv.project,
                "hardware_facility": inv.hardware_facility,
                "category": inv.fire_safety_pillar.value,
                "gravity": inv.gravity.value,
                "oxygen_pct": o2_pct,
                "pressure_psi": p_psi,
                "pressure_atm": p_atm,
                "po2_psi": po2_psi,
                "diluent": atm.diluent,
                "flow_velocity_cm_s": atm.flow_velocity_cm_s,
                "fuel_materials": fuel_materials,
                "fuel_phases": fuel_phases,
                "has_solid_material": has_solid,
                "evidence_status": "planned_no_data" if is_planned else "executed_flight_test",
                "is_planned_no_data": is_planned,
                "is_derived_estimate": False,
                "per_run_outcome": None,
                "outcome_note": (
                    "Investigation in planning phase — no experimental flight data yet."
                    if is_planned
                    else (inv.key_findings[0] if inv.key_findings else "Investigation-level summary archived in NASA PSI.")
                ),
                "key_findings": list(inv.key_findings),
                "relevance_to_crew_habitat": inv.relevance_to_crew_habitat,
                "psi_url": inv.psi_url,
            })

    return points


def _normalized_distance(
    o2_a: float,
    atm_a: float,
    o2_b: float,
    atm_b: float,
) -> float:
    """Compute dimensionless normalized Euclidean distance on the (O2%, atm) plane."""
    do2 = (o2_a - o2_b) / 90.0
    datm = (atm_a - atm_b) / 3.4
    return round(math.sqrt(do2 * do2 + datm * datm), 4)


def analyze_conditions(
    points: list[dict[str, Any]],
    o2_pct: float,
    pressure_atm: float,
    *,
    tolerance_o2: float = 5.0,
    tolerance_atm: float = 0.15,
    category_filter: Optional[str] = None,
    solid_only: bool = False,
    preset_id: Optional[str] = None,
) -> dict[str, Any]:
    """Evaluate matching experiments, source breakdown, nearest neighbors, and verdict."""
    target_o2 = max(10.0, min(100.0, float(o2_pct)))
    target_atm = max(0.1, min(3.5, float(pressure_atm)))
    target_psi = round(target_atm * ATM_TO_PSI, 2)
    tol_o2 = max(0.5, float(tolerance_o2))
    tol_atm = max(0.02, float(tolerance_atm))

    filtered_pool = points
    if category_filter and category_filter.upper() != "ALL":
        cat_upper = category_filter.upper()
        filtered_pool = [p for p in filtered_pool if p["category"] == cat_upper]
    if solid_only:
        filtered_pool = [p for p in filtered_pool if p["has_solid_material"]]

    executed_in_box: list[dict[str, Any]] = []
    planned_in_box: list[dict[str, Any]] = []
    executed_all_distances: list[dict[str, Any]] = []

    for pt in filtered_pool:
        d_o2 = abs(pt["oxygen_pct"] - target_o2)
        d_atm = abs(pt["pressure_atm"] - target_atm)
        norm_dist = _normalized_distance(pt["oxygen_pct"], pt["pressure_atm"], target_o2, target_atm)

        enriched = {
            **pt,
            "delta_o2_pct": round(pt["oxygen_pct"] - target_o2, 2),
            "delta_atm": round(pt["pressure_atm"] - target_atm, 4),
            "abs_delta_o2": round(d_o2, 2),
            "abs_delta_atm": round(d_atm, 4),
            "normalized_distance": norm_dist,
        }

        in_box = (d_o2 <= tol_o2 + 1e-9) and (d_atm <= tol_atm + 1e-9)
        if pt["is_planned_no_data"]:
            if in_box:
                planned_in_box.append(enriched)
        else:
            executed_all_distances.append(enriched)
            if in_box:
                executed_in_box.append(enriched)

    executed_in_box.sort(key=lambda item: (item["normalized_distance"], item["dataset_source"]))
    planned_in_box.sort(key=lambda item: (item["normalized_distance"], item["dataset_source"]))
    executed_all_distances.sort(key=lambda item: (item["normalized_distance"], item["dataset_source"]))

    nearest_executed = executed_all_distances[:6]

    # Breakdown by dataset source (executed flight data only)
    source_counts: dict[str, int] = {}
    category_counts: dict[str, int] = {}
    solid_exec_count = 0
    distinct_invs: set[str] = set()

    for pt in executed_in_box:
        src = pt["dataset_source"]
        source_counts[src] = source_counts.get(src, 0) + 1
        cat = pt["category"]
        category_counts[cat] = category_counts.get(cat, 0) + 1
        if pt["has_solid_material"]:
            solid_exec_count += 1
        distinct_invs.add(pt["investigation_id"])

    source_breakdown = [
        {"source": src, "count": cnt}
        for src, cnt in sorted(source_counts.items(), key=lambda kv: (-kv[1], kv[0]))
    ]
    category_breakdown = [
        {"category": cat, "count": cnt}
        for cat, cnt in sorted(category_counts.items(), key=lambda kv: (-kv[1], kv[0]))
    ]

    # Deterministic Evidence Verdict assessment
    n_exec = len(executed_in_box)
    n_planned = len(planned_in_box)
    n_distinct_invs = len(distinct_invs)
    closest_exec = nearest_executed[0] if nearest_executed else None
    has_nearby_proxy = bool(
        closest_exec
        and closest_exec["abs_delta_o2"] <= 10.0
        and closest_exec["abs_delta_atm"] <= 0.35
    )

    limitations: list[str] = []
    if n_exec == 0:
        limitations.append(
            f"Zero executed NASA PSI flight test conditions fall inside the ±{tol_o2:.1f}% O2 / ±{tol_atm:.2f} atm box."
        )
    if solid_exec_count == 0:
        limitations.append("Zero executed solid-material combustion tests fall within the selected tolerance window.")
    if any(pt["gravity"] == "MICROGRAVITY" for pt in executed_in_box) and preset_id in ("moon_base", "spacesuit"):
        limitations.append("Executed PSI observations are 0.00g microgravity (or simulated partial-g); partial-lunar gravity (0.166g) has no flight data yet.")
    if n_planned > 0:
        planned_names = ", ".join(sorted({p["acronym"] for p in planned_in_box}))
        limitations.append(
            f"Planned missions inside box ({planned_names}) are target designs only and contain zero executed experimental measurements."
        )
    limitations.append("Per-run pass/fail telemetry is unavailable in the 22-investigation PSI summary schema; findings are investigation-level.")

    if n_exec >= 5 and n_distinct_invs >= 2 and (solid_exec_count >= 2 or (category_filter and category_filter.upper() != "ALL" and not solid_only)):
        verdict_level = "Strong Evidence"
        verdict_tone = "strong"
        verdict_summary = (
            f"{n_exec} executed microgravity test conditions across {n_distinct_invs} investigations "
            f"({solid_exec_count} solid-material conditions) match within ±{tol_o2:.0f}% O2 and ±{tol_atm:.2f} atm."
        )
    elif n_exec >= 2:
        verdict_level = "Moderate Evidence"
        verdict_tone = "moderate"
        if solid_exec_count == 0:
            verdict_summary = (
                f"{n_exec} executed gaseous/liquid test conditions in box, but 0 solid-material tests. "
                f"Solid polymer flammability cannot be treated as directly validated."
            )
        else:
            verdict_summary = (
                f"{n_exec} executed test conditions across {n_distinct_invs} investigation(s) "
                f"({solid_exec_count} solid-material conditions) match the box; coverage remains limited across pressures/flows."
            )
    elif n_exec == 1 or (n_exec == 0 and has_nearby_proxy):
        verdict_level = "Thin Evidence"
        verdict_tone = "thin"
        if n_exec == 1:
            only_pt = executed_in_box[0]
            verdict_summary = (
                f"Only 1 executed test condition ({only_pt['dataset_source']} at {only_pt['oxygen_pct']}% O2, "
                f"{only_pt['pressure_atm']:.2f} atm) falls inside the box; {solid_exec_count} solid-material tests."
            )
        else:
            verdict_summary = (
                f"0 executed tests inside the box. Nearest executed flight proxy is {closest_exec['dataset_source']} "
                f"({closest_exec['oxygen_pct']}% O2, {closest_exec['pressure_atm']:.2f} atm; ΔO2={closest_exec['abs_delta_o2']:.1f}%, "
                f"ΔP={closest_exec['abs_delta_atm']:.2f} atm) — indirect evidence only."
            )
    else:
        verdict_level = "No Direct Evidence"
        verdict_tone = "none"
        if closest_exec:
            verdict_summary = (
                f"0 executed flight tests near {target_o2:.0f}% O2 / {target_atm:.2f} atm ({target_psi:.1f} psi). "
                f"Closest executed PSI condition is {closest_exec['dataset_source']} at {closest_exec['oxygen_pct']}% O2, "
                f"{closest_exec['pressure_atm']:.2f} atm."
            )
        else:
            verdict_summary = (
                f"0 executed flight tests match the active filters near {target_o2:.0f}% O2 / {target_atm:.2f} atm."
            )

    # Derived physics context (strictly labeled as derived/estimated, never experimental)
    po2_psi = round(CombustionPhysics.oxygen_partial_pressure_psi(target_psi, target_o2), 3)
    flammability_factor = round(CombustionPhysics.oxygen_enhancement_factor(target_o2, target_psi), 2)
    preset_info = HABITAT_PRESETS.get(preset_id) if preset_id else None
    g_for_physics = preset_info["gravity_g"] if preset_info else 0.0
    flame_height_mm, flame_conf = CombustionPhysics.flame_height_scaling(g_for_physics, 30.0)

    return {
        "target": {
            "o2_pct": target_o2,
            "pressure_atm": round(target_atm, 4),
            "pressure_psi": target_psi,
            "po2_psi": po2_psi,
            "tolerance_o2": tol_o2,
            "tolerance_atm": tol_atm,
            "preset_id": preset_id,
            "preset_label": preset_info["label"] if preset_info else None,
        },
        "derived_physics_estimate": {
            "is_derived_estimate": True,
            "gravity_g": g_for_physics,
            "po2_psi": po2_psi,
            "earth_baseline_po2_psi": 3.09,
            "oxygen_enhancement_factor": flammability_factor,
            "estimated_flame_height_mm": round(flame_height_mm, 1),
            "roper_confidence": flame_conf,
            "note": "Derived from Dalton partial-pressure scaling (P_O2/3.087)^1.4 and Roper g^-0.25 bounds — NOT an experimental observation.",
        },
        "verdict": {
            "level": verdict_level,
            "tone": verdict_tone,
            "summary": verdict_summary,
            "executed_in_box_count": n_exec,
            "planned_in_box_count": n_planned,
            "solid_executed_in_box_count": solid_exec_count,
            "distinct_investigations_count": n_distinct_invs,
            "has_nearby_proxy": has_nearby_proxy,
            "limitations": limitations,
        },
        "matching_executed": executed_in_box,
        "matching_planned": planned_in_box,
        "nearest_executed": nearest_executed,
        "source_breakdown": source_breakdown,
        "category_breakdown": category_breakdown,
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

    preset_text = f" ({target['preset_label']} preset)" if target.get("preset_label") else ""
    lines: list[str] = [
        f"### Evidence Map Assessment — {target['o2_pct']:.1f}% O₂ at {target['pressure_atm']:.2f} atm ({target['pressure_psi']:.1f} psi){preset_text}",
        "",
        f"**Verdict:** **{verdict['level']}** — {verdict['summary']}",
        "",
        f"- **Query:** {question}",
        f"- **Tolerance Window:** ±{target['tolerance_o2']:.1f}% O₂ and ±{target['tolerance_atm']:.2f} atm",
        f"- **Executed Flight Conditions Inside Box:** {verdict['executed_in_box_count']} ({verdict['solid_executed_in_box_count']} involving solid materials)",
    ]

    if planned:
        planned_desc = ", ".join(
            f"{p['acronym']} ({p['oxygen_pct']}% O₂, {p['pressure_psi']} psi, {p['gravity']})"
            for p in planned
        )
        lines.append(f"- **Planned Missions Inside Box (No Flight Data Yet):** {planned_desc}")

    lines.append("")
    lines.append("#### 1. Direct & Closest Verified NASA PSI Records")
    cited_records = in_box[:8] if in_box else nearest[:5]
    source_ids: list[str] = []

    if cited_records:
        heading = "Matching Executed Flight Conditions:" if in_box else "No executed conditions inside box. Nearest verified NASA PSI flight conditions:"
        lines.append(heading)
        for rec in cited_records:
            if rec["investigation_id"] not in source_ids:
                source_ids.append(rec["investigation_id"])
            solid_tag = "Solid material" if rec["has_solid_material"] else f"{'/'.join(rec['fuel_phases']) or 'non-solid'} fuel"
            fuels_str = ", ".join(rec["fuel_materials"][:3]) or "N/A"
            lines.append(
                f"- **{rec['dataset_source']}** (`{rec['category']}`, {solid_tag}): "
                f"{rec['oxygen_pct']}% O₂, {rec['pressure_atm']:.2f} atm ({rec['pressure_psi']} psi), "
                f"diluent `{rec['diluent']}`, fuels: {fuels_str}. "
                f"*Finding:* {rec['outcome_note']} ([PSI]({rec['psi_url']}))"
            )
    else:
        lines.append("- No executed NASA PSI records matched the current filters.")

    for p in planned:
        if p["investigation_id"] not in source_ids:
            source_ids.append(p["investigation_id"])

    lines.extend([
        "",
        "#### 2. Derived Physics Context (Not Experimental Observation)",
        f"- **Oxygen Partial Pressure ($P_{{O_2}}$):** {derived['po2_psi']:.2f} psi (Earth sea-level baseline: 3.09 psi).",
        f"- **Derived Flammability Multiplier:** {derived['oxygen_enhancement_factor']:.2f}× relative to sea-level air via $(P_{{O_2}}/3.087)^{{1.4}}$.",
        "",
        "#### 3. Documented Evidence Limitations",
    ])
    for lim in verdict["limitations"]:
        lines.append(f"- {lim}")

    return {
        "answer": "\n".join(lines),
        "sources": source_ids,
        "mode": "deterministic_grounded",
        "verdict": verdict["level"],
        "limitations": verdict["limitations"],
    }


def build_llm_evidence_prompt(question: str, analysis: dict[str, Any]) -> tuple[str, str]:
    """Construct strict system & human prompts grounded in retrieved records."""
    target = analysis["target"]
    verdict = analysis["verdict"]
    derived = analysis["derived_physics_estimate"]
    in_box = analysis["matching_executed"]
    planned = analysis["matching_planned"]
    nearest = analysis["nearest_executed"]

    def _fmt(records: list[dict[str, Any]]) -> str:
        if not records:
            return "None"
        rows = []
        for r in records:
            rows.append(
                f"- {r['dataset_source']} (id={r['investigation_id']}, category={r['category']}, "
                f"gravity={r['gravity']}, solid={r['has_solid_material']}, "
                f"O2={r['oxygen_pct']}%, P={r['pressure_atm']:.3f} atm / {r['pressure_psi']} psi, "
                f"diluent={r['diluent']}, flow={r['flow_velocity_cm_s']} cm/s, "
                f"fuels={r['fuel_materials']}, status={r['evidence_status']}, "
                f"per_run_outcome=UNAVAILABLE, key_finding={r['outcome_note']}, psi_url={r['psi_url']})"
            )
        return "\n".join(rows)

    system_prompt = (
        "You are a NASA microgravity combustion safety researcher assisting inside Project Pyros.\n"
        "STRICT SCIENTIFIC INTEGRITY RULES:\n"
        "1. Answer ONLY using the verified NASA PSI records, verdict, and derived physics context provided below.\n"
        "2. NEVER fabricate experiments, test run counts, outcomes (such as 'burned' or 'flame out' for individual runs when marked UNAVAILABLE), or datasets not provided (never invent Saffire IV-VI or SoFIE-GEL results).\n"
        "3. Clearly distinguish: (a) Direct executed flight tests inside the tolerance box, (b) Nearest executed neighbor tests (extrapolation/proxy), (c) Planned missions with ZERO experimental data (LUCI, FM2), and (d) Derived theoretical estimates (P_O2 scaling).\n"
        "4. Never claim a habitat condition has been experimentally validated if executed_in_box_count == 0 or solid_executed_in_box_count == 0.\n"
        "5. Cite specific investigation acronyms/sources (e.g., FLEX, ACME CFI-G, BASS, Saffire-I) and state evidence limitations clearly."
    )

    human_prompt = (
        f"SELECTED CONDITIONS:\n"
        f"- Oxygen: {target['o2_pct']}% mole fraction\n"
        f"- Pressure: {target['pressure_atm']} atm ({target['pressure_psi']} psi)\n"
        f"- Habitat Preset: {target.get('preset_label') or 'Custom'}\n"
        f"- Tolerance Box: ±{target['tolerance_o2']}% O2, ±{target['tolerance_atm']} atm\n"
        f"- Evidence Verdict: {verdict['level']} — {verdict['summary']}\n"
        f"- Derived Physics (estimate only): P_O2={derived['po2_psi']} psi, Flammability Multiplier={derived['oxygen_enhancement_factor']}x\n\n"
        f"EXECUTED FLIGHT TESTS INSIDE BOX ({len(in_box)}):\n{_fmt(in_box[:15])}\n\n"
        f"PLANNED / UNEXECUTED MISSIONS INSIDE BOX ({len(planned)}):\n{_fmt(planned)}\n\n"
        f"NEAREST EXECUTED FLIGHT TESTS OUTSIDE BOX:\n{_fmt(nearest[:6])}\n\n"
        f"DOCUMENTED LIMITATIONS:\n" + "\n".join(f"- {l}" for l in verdict["limitations"]) + "\n\n"
        f"USER QUESTION:\n{question}"
    )

    return system_prompt, human_prompt
