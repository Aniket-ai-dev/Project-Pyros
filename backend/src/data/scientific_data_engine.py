"""Central Pyros Scientific Data Engine.

Unifies all accessible experimental combustion records and investigation metadata
into a single authoritative database without creating disconnected silos or
double-counting across hierarchy levels:

1. NASA PSI Curated Investigation Knowledge Base (22 investigations, 52 summary
   test-matrix conditions including planned LUCI and FM2 missions).
2. Uploaded ``test_data.csv`` experimental runs (2,055 rows across 19 PSI
   investigation IDs + NASA NTRS report-extracted Saffire IV-VI and SoFIE-GEL).
3. Verified NASA Technical Reports Server (NTRS) citations for Saffire IV-VI
   (20210011521, 20240002981) and SoFIE-GEL (20240007628).

Strict Scientific Integrity Rules:
- Missing measurements remain ``None`` (never coerced to 0).
- Explicitly distinguishes: investigation, experimental_campaign,
  test_matrix_condition, experimental_run, individual_measurement,
  planned_investigation, and simulation_only_condition.
- Never merges test-matrix summary conditions with individual experimental runs
  or counts planned investigations (LUCI, FM2) as executed flight tests.
- Every record retains full source provenance, validation status, completeness,
  and field-level status labels.
"""

from __future__ import annotations

import csv
import hashlib
import os
import re
from collections import Counter
from datetime import datetime, timezone
from functools import lru_cache
from pathlib import Path
from typing import Any, Optional

from src.data.citations import get_citations_for_record, list_all_citations
from src.data.models import FuelType, GravityCondition, Investigation
from src.data.psi_knowledge_base import PSIKnowledgeBase

ATM_TO_PSI = 14.696
ATM_TO_KPA = 101.325
PSI_TO_KPA = ATM_TO_KPA / ATM_TO_PSI

ENGINE_SCHEMA_VERSION = "3.0.0"
NORMALIZATION_VERSION = "norm-3.0.0"
DATASET_ENGINE_ID = "ScientificDataEngine@3.0.0"

RECORD_CATEGORIES_SCHEMA: tuple[str, ...] = (
    "investigation",
    "experimental_campaign",
    "test_matrix_condition",
    "experimental_run",
    "individual_measurement",
    "planned_investigation",
    "simulation_only_condition",
)

SIMULATION_ONLY_PRESET_SPECS: tuple[dict[str, Any], ...] = (
    {
        "id": "iss",
        "label": "ISS Reference",
        "o2_pct": 21.0,
        "pressure_psi": 14.7,
        "gravity_g": 0.0,
        "material": "PMMA / SIBAL",
        "airflow_cm_s": 10.0,
        "description": "ISS sea-level equivalent cabin reference configuration (simulation-only target, not an experimental run).",
    },
    {
        "id": "test_std",
        "label": "Test Standard",
        "o2_pct": 30.0,
        "pressure_psi": 10.2,
        "gravity_g": 0.0,
        "material": "PMMA / Cotton",
        "airflow_cm_s": 20.0,
        "description": "Exploration atmosphere benchmark (30% O2 / 10.2 psi) — simulation-only reference target.",
    },
    {
        "id": "moon_base",
        "label": "Moon Base",
        "o2_pct": 34.0,
        "pressure_psi": 8.2,
        "gravity_g": 0.165,
        "material": "PMMA",
        "airflow_cm_s": 10.0,
        "description": "Artemis lunar exploration habitat target (34% O2 / 8.2 psi / 0.165g) — simulation-only reference target.",
    },
    {
        "id": "spacesuit",
        "label": "Spacesuit EVA",
        "o2_pct": 100.0,
        "pressure_psi": 4.3,
        "gravity_g": 0.165,
        "material": "Nomex / Suit Polymer",
        "airflow_cm_s": 5.0,
        "description": "EVA pure-O2 spacesuit reference target (100% O2 / 4.3 psi) — simulation-only reference target.",
    },
    {
        "id": "mars_ambient",
        "label": "Mars Ambient Surface",
        "o2_pct": 0.13,
        "pressure_psi": round(0.0063 * ATM_TO_PSI, 4),
        "gravity_g": 0.38,
        "material": "Rover Avionics / CO2 Dust",
        "airflow_cm_s": 5.0,
        "description": "Mars ambient CO2 surface boundary (0.13% O2 / 0.0063 atm / 0.38g) — simulation-only target.",
    },
)

# Verified NASA PSI search URLs (the legacy /investigations/<SLUG> paths return HTTP 404)
PSI_SEARCH_BASE = "https://psi.nasa.gov/physci/repo/search?q="

# Verified NASA NTRS citations for technical-report-derived datasets
NTRS_CITATIONS: dict[str, dict[str, str]] = {
    "saffire4_5": {
        "report_id": "NTRS 20210011521",
        "title": "Fire Safety Implications of Preliminary Results from Saffire IV and V Experiments on Large Scale Spacecraft Fires",
        "url": "https://ntrs.nasa.gov/citations/20210011521",
    },
    "saffire6": {
        "report_id": "NTRS 20240002981",
        "title": "Preliminary Results from the Saffire VI Experiment",
        "url": "https://ntrs.nasa.gov/citations/20240002981",
    },
    "sofie_gel": {
        "report_id": "NTRS 20240007628",
        "title": "Extinction of Solid Diffusion Flame in Microgravity: Details of Quenching and Blowoff Processes",
        "url": "https://ntrs.nasa.gov/citations/20240007628",
    },
}

# Explicit mapping from KB investigation ID -> PSI ID, campaign, and working PSI query
KB_METADATA_MAP: dict[str, dict[str, Any]] = {
    "bre": {"psi_id": "PSI-20", "campaign": "ACME", "mechanism": "Porous spherical burner gaseous emulation of solid flammability"},
    "efield": {"psi_id": "PSI-22", "campaign": "ACME", "mechanism": "DC electric-field ionic wind coflow diffusion flame"},
    "cfig": {"psi_id": "PSI-159", "campaign": "ACME", "mechanism": "Low-temperature cool-flame & two-stage gaseous oxidation"},
    "sflame": {"psi_id": "PSI-23", "campaign": "ACME", "mechanism": "1D spherical diffusion flame radiative vs diffusive extinction"},
    "cldflame": {"psi_id": "PSI-21", "campaign": "ACME", "mechanism": "Axisymmetric coflow laminar diffusion flame soot structure"},
    "flamedesign": {"psi_id": "PSI-10", "campaign": "ACME", "mechanism": "Inverse/coflow diffusion flame soot control & oxygen enrichment"},
    "flex": {"psi_id": "PSI-69", "campaign": "CIR / MDCA Droplet", "mechanism": "Isolated liquid droplet burning, radiative extinction & suppressants"},
    "flex2": {"psi_id": "PSI-68", "campaign": "CIR / MDCA Droplet", "mechanism": "Large/bi-component droplet hot-to-cool flame transition"},
    "cfi": {"psi_id": "PSI-39", "campaign": "CIR / MDCA Droplet", "mechanism": "Self-sustained droplet cool flame (NTC chemistry)"},
    "bass": {"psi_id": "PSI-26", "campaign": "MSG / SPICE Flow Duct", "mechanism": "Small-scale solid opposed-flow flame spread & extinction"},
    "bass2": {"psi_id": "PSI-25", "campaign": "MSG / SPICE Flow Duct", "mechanism": "Concurrent & opposed solid flame spread across geometry/thickness"},
    "spice": {"psi_id": "PSI-107", "campaign": "MSG / SPICE Flow Duct", "mechanism": "Coflow gaseous laminar smoke-point soot inception"},
    "slice": {"psi_id": "PSI-106", "campaign": "MSG / SPICE Flow Duct", "mechanism": "Lifted coflow gaseous flame stability & blowout"},
    "saffire1": {"psi_id": "PSI-98", "campaign": "Saffire I–III", "mechanism": "Large-scale spacecraft fabric flame spread (40x95 cm)"},
    "saffire2": {"psi_id": "PSI-99", "campaign": "Saffire I–III", "mechanism": "Multi-material spacecraft coupon flammability screening (Cygnus)"},
    "saffire3": {"psi_id": "PSI-100", "campaign": "Saffire I–III", "mechanism": "Large-scale fabric combustion in pulsed/steady airflow"},
    "same": {"psi_id": "PSI-102", "campaign": "MSG / SAME-DAFT", "mechanism": "Overheating/smoldering smoke aerosol particle size distribution"},
    "samer": {"psi_id": "PSI-101", "campaign": "MSG / SAME-DAFT", "mechanism": "Reflight microgravity smoke aerosol sizing & multi-sensor detection"},
    "daft": {"psi_id": "PSI-47", "campaign": "MSG / SAME-DAFT", "mechanism": "Background cabin dust & nuisance aerosol characterization"},
    "daft2": {"psi_id": "PSI-47", "campaign": "MSG / SAME-DAFT", "mechanism": "Multi-location ISS dust transient discrimination"},
    "luci": {"psi_id": None, "campaign": "Artemis Planned Lunar", "mechanism": "Planned partial-lunar (0.165g) solid/gas flame spread (no flight data)"},
    "fm2": {"psi_id": None, "campaign": "Artemis Planned Lunar", "mechanism": "Planned partial-lunar (0.165g) material flammability at 34% O2 / 8.2 psi"},
}

# Mapping from CSV investigation column -> canonical metadata & KB linkage
CSV_INVESTIGATION_MAP: dict[str, dict[str, Any]] = {
    "PSI-10": {"kb_ids": ["flamedesign"], "investigation_id": "flamedesign", "psi_id": "PSI-10", "campaign": "ACME", "gravity": "MICROGRAVITY", "pillar": "PREVENTION", "hardware": "CIR"},
    "PSI-20": {"kb_ids": ["bre"], "investigation_id": "bre", "psi_id": "PSI-20", "campaign": "ACME", "gravity": "MICROGRAVITY", "pillar": "PREVENTION", "hardware": "CIR"},
    "PSI-21": {"kb_ids": ["cldflame"], "investigation_id": "cldflame", "psi_id": "PSI-21", "campaign": "ACME", "gravity": "MICROGRAVITY", "pillar": "PREVENTION", "hardware": "CIR"},
    "PSI-22": {"kb_ids": ["efield"], "investigation_id": "efield", "psi_id": "PSI-22", "campaign": "ACME", "gravity": "SIMULATED_PARTIAL", "pillar": "PREVENTION", "hardware": "CIR"},
    "PSI-23": {"kb_ids": ["sflame"], "investigation_id": "sflame", "psi_id": "PSI-23", "campaign": "ACME", "gravity": "MICROGRAVITY", "pillar": "PREVENTION", "hardware": "CIR"},
    "PSI-25": {"kb_ids": ["bass2"], "investigation_id": "bass2", "psi_id": "PSI-25", "campaign": "MSG / SPICE Flow Duct", "gravity": "MICROGRAVITY", "pillar": "PREVENTION", "hardware": "MSG (SPICE flow duct)"},
    "PSI-26": {"kb_ids": ["bass"], "investigation_id": "bass", "psi_id": "PSI-26", "campaign": "MSG / SPICE Flow Duct", "gravity": "MICROGRAVITY", "pillar": "PREVENTION", "hardware": "MSG (SPICE flow duct)"},
    "PSI-39": {"kb_ids": ["cfi"], "investigation_id": "cfi", "psi_id": "PSI-39", "campaign": "CIR / MDCA Droplet", "gravity": "MICROGRAVITY", "pillar": "PREVENTION", "hardware": "CIR (MDCA)"},
    "PSI-47": {
        "kb_ids": ["daft", "daft2"],
        "investigation_id": "daft_daft2",
        "psi_id": "PSI-47",
        "campaign": "MSG / SAME-DAFT",
        "gravity": "MICROGRAVITY",
        "pillar": "DETECTION",
        "hardware": "MSG",
        "overlap_note": "PSI-47 in uploaded test_data.csv combines DAFT and DAFT-2 aerosol runs; linked to both DAFT and DAFT-2 KB metadata records without duplicating experimental runs.",
    },
    "PSI-68": {"kb_ids": ["flex2"], "investigation_id": "flex2", "psi_id": "PSI-68", "campaign": "CIR / MDCA Droplet", "gravity": "MICROGRAVITY", "pillar": "SUPPRESSION", "hardware": "CIR (MDCA)"},
    "PSI-69": {"kb_ids": ["flex"], "investigation_id": "flex", "psi_id": "PSI-69", "campaign": "CIR / MDCA Droplet", "gravity": "MICROGRAVITY", "pillar": "SUPPRESSION", "hardware": "CIR (MDCA)"},
    "PSI-98": {"kb_ids": ["saffire1"], "investigation_id": "saffire1", "psi_id": "PSI-98", "campaign": "Saffire I–III", "gravity": "MICROGRAVITY", "pillar": "PREVENTION", "hardware": "Cygnus (uncrewed resupply vehicle)"},
    "PSI-99": {"kb_ids": ["saffire2"], "investigation_id": "saffire2", "psi_id": "PSI-99", "campaign": "Saffire I–III", "gravity": "MICROGRAVITY", "pillar": "PREVENTION", "hardware": "Cygnus (uncrewed resupply vehicle)"},
    "PSI-100": {"kb_ids": ["saffire3"], "investigation_id": "saffire3", "psi_id": "PSI-100", "campaign": "Saffire I–III", "gravity": "MICROGRAVITY", "pillar": "PREVENTION", "hardware": "Cygnus (uncrewed resupply vehicle)"},
    "PSI-101": {"kb_ids": ["samer"], "investigation_id": "samer", "psi_id": "PSI-101", "campaign": "MSG / SAME-DAFT", "gravity": "MICROGRAVITY", "pillar": "DETECTION", "hardware": "MSG"},
    "PSI-102": {"kb_ids": ["same"], "investigation_id": "same", "psi_id": "PSI-102", "campaign": "MSG / SAME-DAFT", "gravity": "MICROGRAVITY", "pillar": "DETECTION", "hardware": "MSG"},
    "PSI-106": {"kb_ids": ["slice"], "investigation_id": "slice", "psi_id": "PSI-106", "campaign": "MSG / SPICE Flow Duct", "gravity": "MICROGRAVITY", "pillar": "PREVENTION", "hardware": "MSG (SPICE flow duct)"},
    "PSI-107": {"kb_ids": ["spice"], "investigation_id": "spice", "psi_id": "PSI-107", "campaign": "MSG / SPICE Flow Duct", "gravity": "MICROGRAVITY", "pillar": "PREVENTION", "hardware": "MSG (SPICE flow duct)"},
    "PSI-159": {"kb_ids": ["cfig"], "investigation_id": "cfig", "psi_id": "PSI-159", "campaign": "ACME", "gravity": "MICROGRAVITY", "pillar": "PREVENTION", "hardware": "CIR"},
    "SAFFIRE-IV-VI": {
        "kb_ids": [],
        "investigation_id": "saffire4_6",
        "psi_id": None,
        "campaign": "Saffire IV–VI",
        "gravity": "MICROGRAVITY",
        "pillar": "PREVENTION",
        "hardware": "Cygnus (uncrewed resupply vehicle)",
        "name": "Spacecraft Fire Experiments IV–VI",
        "mechanism": "Large-scale Cygnus exploration-atmosphere flame spread, calorimetry & gas telemetry",
    },
    "GEL": {
        "kb_ids": [],
        "investigation_id": "sofie_gel",
        "psi_id": None,
        "campaign": "SoFIE",
        "gravity": "MICROGRAVITY",
        "pillar": "PREVENTION",
        "hardware": "CIR (SoFIE)",
        "name": "Solid Fuel Ignition and Extinction — Growth and Extinction Limit (SoFIE-GEL)",
        "mechanism": "PMMA sphere concurrent-flow growth, pulsation, quenching & blowoff extinction",
    },
}

EXPANDED_NTRS_INVESTIGATIONS: list[dict[str, Any]] = [
    {
        "id": "saffire4_6",
        "acronym": "Saffire IV–VI",
        "name": "Spacecraft Fire Experiments IV–VI",
        "campaign": "Saffire IV–VI",
        "source_scope": "ntrs_report_series",
        "hardware_facility": "Cygnus (uncrewed resupply vehicle)",
        "fire_safety_pillar": "PREVENTION",
        "gravity": "MICROGRAVITY",
        "psi_id": None,
        "source_url": NTRS_CITATIONS["saffire6"]["url"],
        "report_ids": [NTRS_CITATIONS["saffire4_5"]["report_id"], NTRS_CITATIONS["saffire6"]["report_id"]],
        "sensors": [
            {"sensor_type": "oxygen consumption calorimeter", "measurement_type": "heat release rate", "units": "W"},
            {"sensor_type": "CO2 / CO gas analyzers", "measurement_type": "cabin combustion gas increments", "units": "ppm / mmHg"},
            {"sensor_type": "wide-angle camera & thermocouples", "measurement_type": "flame spread & temperature", "units": "mm/s, K"},
        ],
        "key_findings": [
            "Large-scale Cygnus burns tested SIBAL cloth, cotton jersey, 1-sided and 2-sided PMMA, and Nomex across 0.534–0.987 atm and 22.0%–31.0% O2 at 20 cm/s airflow.",
            "Saffire VI-3 (30.3% O2, 0.539 atm, 2-sided 1 cm PMMA) and VI-4 (28.8% O2, 0.545 atm, 1-sided 0.5 cm PMMA) produced sustained burns of 780 s and 1200 s with CO2 increments above 8,100 ppm and CO above 300 ppm.",
            "Nomex fabric (Saffire VI-1) did not ignite at 20 cm/s airflow.",
        ],
    },
    {
        "id": "sofie_gel",
        "acronym": "SoFIE-GEL",
        "name": "Solid Fuel Ignition and Extinction — Growth and Extinction Limit",
        "campaign": "SoFIE",
        "source_scope": "ntrs_report_series",
        "hardware_facility": "CIR (SoFIE)",
        "fire_safety_pillar": "PREVENTION",
        "gravity": "MICROGRAVITY",
        "psi_id": None,
        "source_url": NTRS_CITATIONS["sofie_gel"]["url"],
        "report_ids": [NTRS_CITATIONS["sofie_gel"]["report_id"]],
        "sensors": [
            {"sensor_type": "multi-angle optical cameras & IR radiometry", "measurement_type": "flame growth, pulsation & extinction limit", "units": "% O2"},
            {"sensor_type": "forced-flow duct & thermocouples", "measurement_type": "flow velocity & sphere interior heating", "units": "cm/s, K"},
        ],
        "key_findings": [
            "Evaluated 4 cm PMMA spheres in microgravity inside CIR across 0.44–49.68 cm/s forced flow and 1.03–1.07 atm.",
            "Observed quenching extinction at low flow (4.83 cm/s, 14.21% O2), blowoff extinction at high flow (34.28–49.68 cm/s, 14.37%–14.99% O2), and self-sustained pulsating flames at 26.25% O2.",
        ],
    },
]


def _resolve_csv_path() -> Optional[Path]:
    """Locate canonical test_data.csv inside backend/src/data or repo root."""
    here = Path(__file__).resolve()
    candidates = [
        here.parent / "test_data.csv",
        here.parents[3] / "test_data.csv" if len(here.parents) > 3 else None,
        Path.cwd() / "test_data.csv",
        Path.cwd() / "src" / "data" / "test_data.csv",
    ]
    for cand in candidates:
        if cand is not None and cand.is_file():
            return cand
    return None


def _parse_optional_float(raw: Any) -> Optional[float]:
    if raw is None:
        return None
    s = str(raw).strip()
    if not s:
        return None
    try:
        return float(s)
    except ValueError:
        return None


def _normalize_diluent(raw: Any) -> tuple[Optional[str], Optional[str]]:
    if raw is None:
        return None, None
    s = str(raw).strip()
    if not s:
        return None, None
    low = s.lower()
    if low == "nitrogen":
        return "N2", s
    if low == "helium":
        return "He", s
    if low == "co2":
        return "CO2", s
    return s, s


def _extract_sample_geometry(fuel_raw: str, note_raw: str) -> Optional[str]:
    text = f"{fuel_raw} {note_raw}".strip()
    parts: list[str] = []
    patterns = [
        r"\b\d+(?:\.\d+)?\s*(?:micron|mm|cm)\s*(?:thick|wide|long|diameter|sphere|rod|slab|film)?",
        r"\b\d+/\d+\s*\"|\b0?\.\d+\s*\"",
        r"\b\d+\s*-\s*sided\b",
        r"\b\d+\s*x\s*\d+(?:\s*(?:mm|cm))?",
        r"\bsphere\b|\brod\b|\bslab\b|\bfilm\b|\bcloth\b|\bcoupon\b",
    ]
    for pat in patterns:
        for m in re.finditer(pat, text, re.IGNORECASE):
            token = m.group(0).strip()
            if token and token.lower() not in [p.lower() for p in parts]:
                parts.append(token)
    if not parts:
        return None
    return "; ".join(parts[:4])


def _extract_gas_measurements(note_raw: str) -> Optional[str]:
    if not note_raw:
        return None
    matches = re.findall(r"(?:CO2|CO)\s*[+-]?\s*\d+(?:\.\d+)?\s*ppm(?:\s*\([^)]+\))?", note_raw, re.IGNORECASE)
    if matches:
        return "; ".join(matches)
    return None


def _extract_ignition_condition(note_raw: str, outcome_raw: Optional[str]) -> Optional[str]:
    if note_raw:
        low = note_raw.lower()
        if "no ign" in low or "did not ignite" in low:
            return note_raw.strip()
        if "igniter" in low or "deflagration at ignition" in low or "ign" in low:
            return note_raw.strip()
    if outcome_raw and outcome_raw.lower() == "no ignition":
        return "No ignition achieved"
    return None


def _extract_flame_measurements(note_raw: str) -> Optional[str]:
    if not note_raw:
        return None
    low = note_raw.lower()
    keywords = (
        "cool flame",
        "blowoff",
        "quenching",
        "pulsat",
        "concurrent",
        "opposed",
        "inverse spherical",
        "normal flame",
        "flamelet",
        "max",
        "approaching",
        "decr",
        "incr",
        "ext",
        "duct",
    )
    if any(k in low for k in keywords):
        return note_raw.strip()
    return None


def _infer_gravity_g(gravity_label: str) -> Optional[float]:
    upper = (gravity_label or "").upper()
    if upper == "MICROGRAVITY":
        return 0.0
    if upper == "PARTIAL_LUNAR":
        return 0.165
    if upper == "PARTIAL_MARS":
        return 0.38
    if upper == "EARTH":
        return 1.0
    # SIMULATED_PARTIAL uses electric fields in microgravity (not true partial-g)
    return None


def _build_field_provenance(
    *,
    is_csv: bool,
    is_ntrs: bool,
    is_planned: bool,
    gravity: str,
    gravity_g: Optional[float],
    fuel: Optional[str],
    oxygen_pct: Optional[float],
    pressure_atm: Optional[float],
    po2_psi: Optional[float],
    airflow_cm_s: Optional[float],
    diluent: Optional[str],
    outcome: Optional[str],
    burn_time_s: Optional[float],
    heat_release_w: Optional[float],
    sample_geometry: Optional[str],
    ignition_condition: Optional[str],
    flame_measurements: Optional[str],
    gas_measurements: Optional[str],
) -> dict[str, str]:
    if is_planned:
        return {
            "gravity": "Reported (planned target)",
            "fuel": "Reported (planned target)" if fuel else "Not reported",
            "oxygen": "Reported (planned target)",
            "pressure": "Reported (planned target)",
            "po2": "Calculated (from planned target)",
            "airflow": "Not applicable",
            "diluent": "Reported (planned target)",
            "outcome": "Not applicable",
            "burn_time_s": "Not applicable",
            "heat_release_w": "Not applicable",
            "sample_geometry": "Unknown",
            "temperature_k": "Not applicable",
            "ignition_condition": "Not applicable",
            "flame_measurements": "Not applicable",
            "gas_measurements": "Not applicable",
        }

    src_label = "Extracted from report" if is_ntrs else "Reported"
    meas_label = "Extracted from report" if is_ntrs else ("Measured" if is_csv else "Not reported")
    grav_label = (
        "Reported (E-field simulated in 0g)"
        if gravity == "SIMULATED_PARTIAL"
        else (src_label if gravity_g is not None else "Not reported")
    )
    fuel_clean = (fuel or "").strip()
    fuel_label = src_label if (fuel_clean and fuel_clean.lower() != "unspecified") else "Not reported"

    return {
        "gravity": grav_label,
        "fuel": fuel_label,
        "oxygen": src_label if oxygen_pct is not None else "Not reported",
        "pressure": src_label if pressure_atm is not None else "Not reported",
        "po2": "Calculated" if po2_psi is not None else "Not reported",
        "airflow": src_label if airflow_cm_s is not None else "Not reported",
        "diluent": src_label if diluent is not None else "Not reported",
        "outcome": meas_label if outcome is not None else "Not reported",
        "burn_time_s": meas_label if burn_time_s is not None else "Not reported",
        "heat_release_w": meas_label if heat_release_w is not None else "Not reported",
        "sample_geometry": (
            "Extracted from report"
            if (is_ntrs and sample_geometry)
            else ("Reported" if sample_geometry else "Not reported")
        ),
        "temperature_k": "Not reported",
        "ignition_condition": (
            "Extracted from report"
            if (is_ntrs and ignition_condition)
            else ("Reported" if ignition_condition else "Not reported")
        ),
        "flame_measurements": (
            "Extracted from report"
            if (is_ntrs and flame_measurements)
            else ("Reported" if flame_measurements else "Not reported")
        ),
        "gas_measurements": (
            "Extracted from report"
            if (is_ntrs and gas_measurements)
            else ("Reported" if gas_measurements else "Not reported")
        ),
    }


def _completeness_score(provenance: dict[str, str]) -> tuple[float, list[str]]:
    tracked_keys = [
        "oxygen",
        "pressure",
        "po2",
        "airflow",
        "diluent",
        "outcome",
        "burn_time_s",
        "heat_release_w",
        "sample_geometry",
        "temperature_k",
        "ignition_condition",
        "flame_measurements",
        "gas_measurements",
    ]
    missing: list[str] = []
    present = 0
    for key in tracked_keys:
        status = provenance.get(key, "Not reported")
        if status.startswith(("Not reported", "Not applicable", "Unknown")):
            missing.append(key)
        else:
            present += 1
    return round(present / len(tracked_keys), 3), missing


def _working_psi_url(inv: Investigation) -> str:
    meta = KB_METADATA_MAP.get(inv.id, {})
    psi_id = meta.get("psi_id")
    if psi_id:
        return f"{PSI_SEARCH_BASE}{psi_id}"
    return f"{PSI_SEARCH_BASE}{inv.acronym}"


def _format_dataset_source(inv: Investigation) -> str:
    if inv.project == "ACME":
        if inv.acronym == "Flame Design":
            return "ACME/Flame Design"
        return f"ACME {inv.acronym}"
    return inv.acronym


def _availability_from_provenance(prov_label: str) -> str:
    low = (prov_label or "").lower()
    if low.startswith("measured"):
        return "measured"
    if low.startswith("extracted"):
        return "extracted_from_report"
    if low.startswith("calculated"):
        return "calculated"
    if low.startswith("not applicable"):
        return "not_applicable"
    if low.startswith(("not reported", "unknown")):
        return "missing_unavailable"
    return "reported"


def _build_csv_value_representations_and_history(
    *,
    raw_row: dict[str, Any],
    o2_frac: Optional[float],
    o2_pct: Optional[float],
    p_atm: Optional[float],
    p_psi: Optional[float],
    po2_psi: Optional[float],
    airflow: Optional[float],
    diluent_norm: Optional[str],
    diluent_raw: Optional[str],
    gravity: str,
    gravity_g: Optional[float],
    burn_time_s: Optional[float],
    heat_release_w: Optional[float],
    outcome: Optional[str],
    prov: dict[str, str],
) -> tuple[dict[str, dict[str, Any]], list[dict[str, Any]]]:
    history: list[dict[str, Any]] = []

    raw_o2_str = raw_row.get("o2_mole_fraction", "").strip() or None
    if o2_frac is not None and o2_pct is not None:
        history.append({
            "field": "oxygen",
            "raw_input": raw_o2_str,
            "operation": "mole_fraction_to_percent",
            "unit_conversion": "mol_frac -> % (x 100)",
            "output_value": o2_pct,
            "rule_version": NORMALIZATION_VERSION,
            "performed_by": DATASET_ENGINE_ID,
        })

    raw_p_str = raw_row.get("pressure_atm", "").strip() or None
    if p_atm is not None and p_psi is not None:
        history.append({
            "field": "pressure",
            "raw_input": raw_p_str,
            "operation": "atm_to_psi_and_kpa",
            "unit_conversion": f"atm -> psi (x {ATM_TO_PSI}) & kPa (x {ATM_TO_KPA})",
            "output_value": p_psi,
            "rule_version": NORMALIZATION_VERSION,
            "performed_by": DATASET_ENGINE_ID,
        })

    if po2_psi is not None:
        history.append({
            "field": "po2",
            "raw_input": f"P={p_psi} psi, X_O2={o2_pct}%",
            "operation": "dalton_partial_pressure",
            "unit_conversion": "psi * (% / 100) -> psi",
            "output_value": po2_psi,
            "rule_version": NORMALIZATION_VERSION,
            "performed_by": DATASET_ENGINE_ID,
        })

    raw_af_str = raw_row.get("airflow_cm_s", "").strip() or None
    if airflow is not None:
        history.append({
            "field": "airflow",
            "raw_input": raw_af_str,
            "operation": "parse_float_preserve_unit",
            "unit_conversion": "none (cm/s)",
            "output_value": airflow,
            "rule_version": NORMALIZATION_VERSION,
            "performed_by": DATASET_ENGINE_ID,
        })

    if diluent_raw is not None and diluent_norm != diluent_raw:
        history.append({
            "field": "diluent",
            "raw_input": diluent_raw,
            "operation": "canonicalize_chemical_formula",
            "unit_conversion": "label canonicalization",
            "output_value": diluent_norm,
            "rule_version": NORMALIZATION_VERSION,
            "performed_by": DATASET_ENGINE_ID,
        })

    if gravity_g is not None:
        history.append({
            "field": "gravity",
            "raw_input": gravity,
            "operation": "map_investigation_gravity_regime",
            "unit_conversion": "regime label -> Earth-g fraction",
            "output_value": gravity_g,
            "rule_version": NORMALIZATION_VERSION,
            "performed_by": DATASET_ENGINE_ID,
        })

    raw_bt_str = raw_row.get("burn_time_s", "").strip() or None
    if burn_time_s is not None:
        history.append({
            "field": "burn_time_s",
            "raw_input": raw_bt_str,
            "operation": "parse_float_preserve_unit",
            "unit_conversion": "none (s)",
            "output_value": burn_time_s,
            "rule_version": NORMALIZATION_VERSION,
            "performed_by": DATASET_ENGINE_ID,
        })

    raw_hrr_str = raw_row.get("heat_release_w", "").strip() or None
    if heat_release_w is not None:
        history.append({
            "field": "heat_release_w",
            "raw_input": raw_hrr_str,
            "operation": "parse_float_preserve_unit",
            "unit_conversion": "none (W)",
            "output_value": heat_release_w,
            "rule_version": NORMALIZATION_VERSION,
            "performed_by": DATASET_ENGINE_ID,
        })

    reps: dict[str, dict[str, Any]] = {
        "oxygen": {
            "raw_value": raw_o2_str,
            "raw_unit": "mol_frac" if raw_o2_str is not None else None,
            "normalized_value": o2_pct,
            "normalized_unit": "% O2" if o2_pct is not None else None,
            "calculated_value": None,
            "calculated_unit": None,
            "simulation_derived_value": None,
            "predicted_value": None,
            "availability_status": _availability_from_provenance(prov["oxygen"]),
        },
        "pressure": {
            "raw_value": raw_p_str,
            "raw_unit": "atm" if raw_p_str is not None else None,
            "normalized_value": p_psi,
            "normalized_unit": "psi" if p_psi is not None else None,
            "calculated_value": None,
            "calculated_unit": None,
            "simulation_derived_value": None,
            "predicted_value": None,
            "availability_status": _availability_from_provenance(prov["pressure"]),
        },
        "po2": {
            "raw_value": None,
            "raw_unit": None,
            "normalized_value": None,
            "normalized_unit": None,
            "calculated_value": po2_psi,
            "calculated_unit": "psi" if po2_psi is not None else None,
            "simulation_derived_value": None,
            "predicted_value": None,
            "availability_status": _availability_from_provenance(prov["po2"]),
        },
        "airflow": {
            "raw_value": raw_af_str,
            "raw_unit": "cm/s" if raw_af_str is not None else None,
            "normalized_value": airflow if (raw_af_str is not None and airflow is not None) else None,
            "normalized_unit": "cm/s (parsed float)" if airflow is not None else None,
            "calculated_value": None,
            "calculated_unit": None,
            "simulation_derived_value": None,
            "predicted_value": None,
            "availability_status": _availability_from_provenance(prov["airflow"]),
        },
        "diluent": {
            "raw_value": diluent_raw,
            "raw_unit": "categorical" if diluent_raw is not None else None,
            "normalized_value": diluent_norm if (diluent_norm is not None and diluent_norm != diluent_raw) else None,
            "normalized_unit": "canonical_formula" if (diluent_norm is not None and diluent_norm != diluent_raw) else None,
            "calculated_value": None,
            "calculated_unit": None,
            "simulation_derived_value": None,
            "predicted_value": None,
            "availability_status": _availability_from_provenance(prov["diluent"]),
        },
        "gravity": {
            "raw_value": gravity,
            "raw_unit": "regime_label",
            "normalized_value": gravity_g,
            "normalized_unit": "Earth-g" if gravity_g is not None else None,
            "calculated_value": None,
            "calculated_unit": None,
            "simulation_derived_value": None,
            "predicted_value": None,
            "availability_status": _availability_from_provenance(prov["gravity"]),
        },
        "burn_time_s": {
            "raw_value": raw_bt_str,
            "raw_unit": "s" if raw_bt_str is not None else None,
            "normalized_value": burn_time_s if (raw_bt_str is not None and burn_time_s is not None) else None,
            "normalized_unit": "s (parsed float)" if burn_time_s is not None else None,
            "calculated_value": None,
            "calculated_unit": None,
            "simulation_derived_value": None,
            "predicted_value": None,
            "availability_status": _availability_from_provenance(prov["burn_time_s"]),
        },
        "heat_release_w": {
            "raw_value": raw_hrr_str,
            "raw_unit": "W" if raw_hrr_str is not None else None,
            "normalized_value": heat_release_w if (raw_hrr_str is not None and heat_release_w is not None) else None,
            "normalized_unit": "W (parsed float)" if heat_release_w is not None else None,
            "calculated_value": None,
            "calculated_unit": None,
            "simulation_derived_value": None,
            "predicted_value": None,
            "availability_status": _availability_from_provenance(prov["heat_release_w"]),
        },
        "outcome": {
            "raw_value": outcome,
            "raw_unit": "categorical" if outcome is not None else None,
            "normalized_value": None,
            "normalized_unit": None,
            "calculated_value": None,
            "calculated_unit": None,
            "simulation_derived_value": None,
            "predicted_value": None,
            "availability_status": _availability_from_provenance(prov["outcome"]),
        },
        "temperature_k": {
            "raw_value": None,
            "raw_unit": None,
            "normalized_value": None,
            "normalized_unit": None,
            "calculated_value": None,
            "calculated_unit": None,
            "simulation_derived_value": None,
            "predicted_value": None,
            "availability_status": _availability_from_provenance(prov["temperature_k"]),
        },
    }
    return reps, history


def _build_kb_value_representations_and_history(
    *,
    o2_pct: float,
    p_psi: float,
    p_atm: float,
    po2_psi: float,
    flow_val: Optional[float],
    diluent: Optional[str],
    gravity: str,
    gravity_g: Optional[float],
    is_planned: bool,
    prov: dict[str, str],
) -> tuple[dict[str, dict[str, Any]], list[dict[str, Any]]]:
    history: list[dict[str, Any]] = [
        {
            "field": "pressure",
            "raw_input": p_psi,
            "operation": "psi_to_atm_and_kpa",
            "unit_conversion": f"psi -> atm (/ {ATM_TO_PSI}) & kPa",
            "output_value": p_atm,
            "rule_version": NORMALIZATION_VERSION,
            "performed_by": DATASET_ENGINE_ID,
        },
        {
            "field": "po2",
            "raw_input": f"P={p_psi} psi, X_O2={o2_pct}%",
            "operation": "dalton_partial_pressure",
            "unit_conversion": "psi * (% / 100) -> psi",
            "output_value": po2_psi,
            "rule_version": NORMALIZATION_VERSION,
            "performed_by": DATASET_ENGINE_ID,
        },
    ]
    if gravity_g is not None:
        history.append({
            "field": "gravity",
            "raw_input": gravity,
            "operation": "map_investigation_gravity_regime",
            "unit_conversion": "regime label -> Earth-g fraction",
            "output_value": gravity_g,
            "rule_version": NORMALIZATION_VERSION,
            "performed_by": DATASET_ENGINE_ID,
        })

    na_status = "not_applicable" if is_planned else "missing_unavailable"
    reps: dict[str, dict[str, Any]] = {
        "oxygen": {
            "raw_value": o2_pct,
            "raw_unit": "% O2",
            "normalized_value": None,
            "normalized_unit": None,
            "calculated_value": None,
            "calculated_unit": None,
            "simulation_derived_value": None,
            "predicted_value": None,
            "availability_status": "reported",
        },
        "pressure": {
            "raw_value": p_psi,
            "raw_unit": "psi",
            "normalized_value": p_atm,
            "normalized_unit": "atm",
            "calculated_value": None,
            "calculated_unit": None,
            "simulation_derived_value": None,
            "predicted_value": None,
            "availability_status": "reported",
        },
        "po2": {
            "raw_value": None,
            "raw_unit": None,
            "normalized_value": None,
            "normalized_unit": None,
            "calculated_value": po2_psi,
            "calculated_unit": "psi",
            "simulation_derived_value": None,
            "predicted_value": None,
            "availability_status": "calculated",
        },
        "airflow": {
            "raw_value": flow_val,
            "raw_unit": "cm/s" if flow_val is not None else None,
            "normalized_value": None,
            "normalized_unit": None,
            "calculated_value": None,
            "calculated_unit": None,
            "simulation_derived_value": None,
            "predicted_value": None,
            "availability_status": "reported" if flow_val is not None else na_status,
        },
        "diluent": {
            "raw_value": diluent,
            "raw_unit": "canonical_formula" if diluent is not None else None,
            "normalized_value": None,
            "normalized_unit": None,
            "calculated_value": None,
            "calculated_unit": None,
            "simulation_derived_value": None,
            "predicted_value": None,
            "availability_status": "reported" if diluent is not None else na_status,
        },
        "gravity": {
            "raw_value": gravity,
            "raw_unit": "regime_label",
            "normalized_value": gravity_g,
            "normalized_unit": "Earth-g" if gravity_g is not None else None,
            "calculated_value": None,
            "calculated_unit": None,
            "simulation_derived_value": None,
            "predicted_value": None,
            "availability_status": _availability_from_provenance(prov["gravity"]),
        },
        "burn_time_s": {
            "raw_value": None,
            "raw_unit": None,
            "normalized_value": None,
            "normalized_unit": None,
            "calculated_value": None,
            "calculated_unit": None,
            "simulation_derived_value": None,
            "predicted_value": None,
            "availability_status": na_status,
        },
        "heat_release_w": {
            "raw_value": None,
            "raw_unit": None,
            "normalized_value": None,
            "normalized_unit": None,
            "calculated_value": None,
            "calculated_unit": None,
            "simulation_derived_value": None,
            "predicted_value": None,
            "availability_status": na_status,
        },
        "outcome": {
            "raw_value": None,
            "raw_unit": None,
            "normalized_value": None,
            "normalized_unit": None,
            "calculated_value": None,
            "calculated_unit": None,
            "simulation_derived_value": None,
            "predicted_value": None,
            "availability_status": na_status,
        },
        "temperature_k": {
            "raw_value": None,
            "raw_unit": None,
            "normalized_value": None,
            "normalized_unit": None,
            "calculated_value": None,
            "calculated_unit": None,
            "simulation_derived_value": None,
            "predicted_value": None,
            "availability_status": na_status,
        },
    }
    return reps, history


class ScientificDataEngine:
    """Authoritative database unifying NASA PSI metadata, uploaded CSV runs, and NTRS reports."""

    def __init__(self, csv_path: Optional[Path] = None, kb: Optional[PSIKnowledgeBase] = None) -> None:
        self.kb = kb or PSIKnowledgeBase()
        self.csv_path = csv_path or _resolve_csv_path()
        self.csv_sha256: Optional[str] = None
        self.csv_sha256_short: Optional[str] = None
        self.import_timestamp_utc: str = datetime.now(timezone.utc).isoformat()
        self.investigations_kb: list[Investigation] = self.kb.get_all()
        self.kb_by_id: dict[str, Investigation] = {inv.id: inv for inv in self.investigations_kb}

        self.experimental_runs: list[dict[str, Any]] = []
        self.test_matrix_conditions: list[dict[str, Any]] = []
        self.planned_conditions: list[dict[str, Any]] = []
        self.individual_measurements: list[dict[str, Any]] = []
        self.simulation_conditions: list[dict[str, Any]] = []
        self.campaigns: list[dict[str, Any]] = []
        self.unified_investigations: list[dict[str, Any]] = []
        self.dataset_identity: dict[str, Any] = {}
        self.coverage_analytics: dict[str, Any] = {}
        self.schema_limitations: list[str] = []

        self._build_engine()

    def _build_engine(self) -> None:
        self._load_kb_conditions()
        self._load_csv_runs()
        self._build_simulation_conditions()
        self._build_catalogs_and_analytics()

    def _build_simulation_conditions(self) -> None:
        sims: list[dict[str, Any]] = []
        for spec in SIMULATION_ONLY_PRESET_SPECS:
            p_psi = float(spec["pressure_psi"])
            p_atm = round(p_psi / ATM_TO_PSI, 4)
            p_kpa = round(p_atm * ATM_TO_KPA, 2)
            o2_pct = float(spec["o2_pct"])
            po2_psi = round(p_psi * (o2_pct / 100.0), 3)
            po2_kpa = round(po2_psi * PSI_TO_KPA, 2)
            sims.append({
                "record_id": f"SIM-{spec['id'].upper()}",
                "point_id": f"sim:{spec['id']}",
                "record_kind": "simulation_only_condition",
                "preset_id": spec["id"],
                "label": spec["label"],
                "o2_pct": o2_pct,
                "pressure_psi": p_psi,
                "pressure_atm": p_atm,
                "pressure_kpa": p_kpa,
                "po2_psi": po2_psi,
                "po2_kpa": po2_kpa,
                "gravity_g": float(spec["gravity_g"]),
                "material": spec["material"],
                "airflow_cm_s": float(spec["airflow_cm_s"]),
                "description": spec["description"],
                "is_simulation_only": True,
                "is_experimental": False,
                "is_derived_estimate": True,
            })
        self.simulation_conditions = sims

    def _load_kb_conditions(self) -> None:
        for inv in self.investigations_kb:
            kb_meta = KB_METADATA_MAP.get(inv.id, {})
            psi_id = kb_meta.get("psi_id")
            campaign = kb_meta.get("campaign", inv.project or "ISS Microgravity")
            mechanism = kb_meta.get("mechanism", "Microgravity combustion experiment")
            has_solid = any(f.fuel_type == FuelType.SOLID for f in inv.fuels)
            fuel_phases = sorted({f.fuel_type.value for f in inv.fuels})
            fuel_materials = [f.material_name for f in inv.fuels]
            geometries = [
                ", ".join(x for x in [f.shape, f.dimensions_mm] if x)
                for f in inv.fuels
                if f.shape or f.dimensions_mm
            ]
            sample_geometry = "; ".join(geometries) if geometries else None
            is_planned = inv.gravity == GravityCondition.PARTIAL_LUNAR
            dataset_source = _format_dataset_source(inv)
            source_url = _working_psi_url(inv)
            sensors_list = [s.model_dump() for s in inv.sensors]

            for idx, atm in enumerate(inv.atmosphere):
                p_psi = float(atm.pressure_psi)
                p_atm = round(p_psi / ATM_TO_PSI, 4)
                p_kpa = round(p_atm * ATM_TO_KPA, 2)
                o2_pct = float(atm.oxygen_pct)
                po2_psi = round(p_psi * (o2_pct / 100.0), 3)
                po2_kpa = round(po2_psi * PSI_TO_KPA, 2)
                flow_val = float(atm.flow_velocity_cm_s) if atm.flow_velocity_cm_s is not None else None
                gravity_str = inv.gravity.value
                gravity_g = _infer_gravity_g(gravity_str)

                prov = _build_field_provenance(
                    is_csv=False,
                    is_ntrs=False,
                    is_planned=is_planned,
                    gravity=gravity_str,
                    gravity_g=gravity_g,
                    fuel=", ".join(fuel_materials) if fuel_materials else None,
                    oxygen_pct=o2_pct,
                    pressure_atm=p_atm,
                    po2_psi=po2_psi,
                    airflow_cm_s=flow_val,
                    diluent=atm.diluent,
                    outcome=None,
                    burn_time_s=None,
                    heat_release_w=None,
                    sample_geometry=sample_geometry,
                    ignition_condition=None,
                    flame_measurements=None,
                    gas_measurements=None,
                )
                completeness, missing_fields = _completeness_score(prov)
                kb_raw_record = {
                    "investigation_id": inv.id,
                    "acronym": inv.acronym,
                    "condition_index": idx + 1,
                    "oxygen_pct": o2_pct,
                    "pressure_psi": p_psi,
                    "diluent": atm.diluent,
                    "flow_velocity_cm_s": flow_val,
                    "gravity": gravity_str,
                    "fuels": [f.model_dump() for f in inv.fuels],
                }
                kb_reps, kb_history = _build_kb_value_representations_and_history(
                    o2_pct=o2_pct,
                    p_psi=p_psi,
                    p_atm=p_atm,
                    po2_psi=po2_psi,
                    flow_val=flow_val,
                    diluent=atm.diluent,
                    gravity=gravity_str,
                    gravity_g=gravity_g,
                    is_planned=is_planned,
                    prov=prov,
                )

                record = {
                    "point_id": f"matrix:{inv.id}:{idx}",
                    "record_id": f"MATRIX-{inv.acronym.upper().replace(' ', '-')}-{idx + 1:02d}",
                    "record_kind": "planned_investigation" if is_planned else "test_matrix_condition",
                    "parent_investigation_id": inv.id,
                    "investigation_id": inv.id,
                    "related_investigation_ids": [inv.id],
                    "is_summary_condition": not is_planned,
                    "psi_id": psi_id,
                    "acronym": inv.acronym,
                    "name": inv.name,
                    "dataset_source": dataset_source,
                    "campaign": campaign,
                    "project": inv.project,
                    "hardware_facility": inv.hardware_facility,
                    "category": inv.fire_safety_pillar.value,
                    "gravity": gravity_str,
                    "gravity_g": gravity_g,
                    "o2_mole_fraction": round(o2_pct / 100.0, 4),
                    "oxygen_pct": o2_pct,
                    "pressure_psi": p_psi,
                    "pressure_atm": p_atm,
                    "pressure_kpa": p_kpa,
                    "po2_psi": po2_psi,
                    "po2_kpa": po2_kpa,
                    "diluent": atm.diluent,
                    "diluent_raw": atm.diluent,
                    "airflow_cm_s": flow_val,
                    "flow_velocity_cm_s": flow_val,
                    "fuel": ", ".join(fuel_materials) if fuel_materials else "Aerosol / Non-fuel",
                    "fuel_materials": fuel_materials,
                    "fuel_phases": fuel_phases,
                    "fuel_state": fuel_phases[0] if fuel_phases else "unspecified",
                    "has_solid_material": has_solid,
                    "sample_geometry": sample_geometry,
                    "temperature_k": None,
                    "ignition_condition": None,
                    "combustion_mechanism": mechanism,
                    "measurement_type": "Test-Matrix Summary Condition" if not is_planned else "Planned Mission Target Condition",
                    "outcome": None,
                    "has_usable_outcome": False,
                    "burn_time_s": None,
                    "heat_release_w": None,
                    "flame_measurements": None,
                    "gas_measurements": None,
                    "note": None,
                    "sensors": sensors_list,
                    "individual_measurements": [],
                    "evidence_status": "planned_no_data" if is_planned else "executed_matrix_condition",
                    "is_planned_no_data": is_planned,
                    "is_derived_estimate": False,
                    "is_replicate_run": False,
                    "replicate_group_size": 1,
                    "per_run_outcome": None,
                    "outcome_note": (
                        "Planned lunar investigation — zero executed flight data available."
                        if is_planned
                        else (inv.key_findings[0] if inv.key_findings else "Investigation-level test-matrix summary in NASA PSI KB.")
                    ),
                    "key_findings": list(inv.key_findings),
                    "relevance_to_crew_habitat": inv.relevance_to_crew_habitat,
                    "source": "psi_kb_metadata",
                    "source_organization": "NASA Physical Sciences Informatics (PSI) Curated Archive",
                    "validation_status": "planned_experiment" if is_planned else "verified_nasa_measurement",
                    "extraction_method": "NASA PSI Investigation Metadata Archive",
                    "source_url": source_url,
                    "psi_url": source_url,
                    "doi_or_report_id": psi_id or "NASA Exploration Planning",
                    "source_reference": f"PSIKnowledgeBase ({inv.id}, condition {idx + 1}/{len(inv.atmosphere)})",
                    "data_quality_status": "Planned (No Flight Data)" if is_planned else "Verified Summary Condition",
                    "data_completeness": completeness,
                    "missing_fields": missing_fields,
                    "field_provenance": prov,
                    "raw_source_record": kb_raw_record,
                    "value_representations": kb_reps,
                    "transformation_history": kb_history,
                    "overlap_note": (
                        "Investigation-level summary condition; kept strictly separate from individual experimental runs in test_data.csv to avoid double-counting."
                        if not is_planned
                        else "Planned Artemis lunar concept; excluded from all executed/measured counts."
                    ),
                }
                record_citations = get_citations_for_record(record)
                record["citation_ids"] = [c["citation_id"] for c in record_citations]
                if is_planned:
                    self.planned_conditions.append(record)
                else:
                    self.test_matrix_conditions.append(record)

    def _load_csv_runs(self) -> None:
        if not self.csv_path or not self.csv_path.is_file():
            return

        raw_bytes = self.csv_path.read_bytes()
        self.csv_sha256_full = hashlib.sha256(raw_bytes).hexdigest().lower()
        self.csv_sha256 = self.csv_sha256_full
        self.csv_sha256_short = self.csv_sha256_full[:16]

        with self.csv_path.open("r", encoding="utf-8", newline="") as fh:
            reader = csv.DictReader(fh)
            raw_rows = list(reader)

        # Compute replicate counts across identical signatures without discarding repeat runs
        sig_counts = Counter(
            (
                r.get("investigation", "").strip(),
                r.get("fuel", "").strip(),
                r.get("fuel_state", "").strip(),
                r.get("o2_mole_fraction", "").strip(),
                r.get("pressure_atm", "").strip(),
                r.get("airflow_cm_s", "").strip(),
                r.get("outcome", "").strip(),
                r.get("diluent", "").strip(),
                r.get("burn_time_s", "").strip(),
                r.get("heat_release_w", "").strip(),
                r.get("note", "").strip(),
            )
            for r in raw_rows
        )

        for idx, row in enumerate(raw_rows):
            csv_line_num = idx + 2
            inv_code = row.get("investigation", "").strip()
            acronym = row.get("acronym", "").strip() or inv_code
            source_raw = row.get("source", "").strip().lower() or "psi"
            fuel_raw = row.get("fuel", "").strip()
            fuel_state = (row.get("fuel_state", "").strip().lower() or "unspecified")
            o2_frac = _parse_optional_float(row.get("o2_mole_fraction"))
            o2_pct = round(o2_frac * 100.0, 2) if o2_frac is not None else None
            p_atm = _parse_optional_float(row.get("pressure_atm"))
            p_psi = round(p_atm * ATM_TO_PSI, 3) if p_atm is not None else None
            p_kpa = round(p_atm * ATM_TO_KPA, 2) if p_atm is not None else None
            po2_psi = round(p_psi * (o2_pct / 100.0), 3) if (p_psi is not None and o2_pct is not None) else None
            po2_kpa = round(po2_psi * PSI_TO_KPA, 2) if po2_psi is not None else None
            airflow = _parse_optional_float(row.get("airflow_cm_s"))
            outcome = row.get("outcome", "").strip() or None
            diluent_norm, diluent_raw = _normalize_diluent(row.get("diluent"))
            burn_time_s = _parse_optional_float(row.get("burn_time_s"))
            heat_release_w = _parse_optional_float(row.get("heat_release_w"))
            note_raw = row.get("note", "").strip() or None

            mapping = CSV_INVESTIGATION_MAP.get(inv_code, {})
            kb_ids = mapping.get("kb_ids", [])
            parent_kb = self.kb_by_id.get(kb_ids[0]) if kb_ids else None
            kb_meta = KB_METADATA_MAP.get(kb_ids[0], {}) if kb_ids else {}

            inv_id = mapping.get("investigation_id", inv_code.lower().replace("-", "_"))
            psi_id = mapping.get("psi_id")
            campaign = mapping.get("campaign", "NASA Microgravity Research")
            gravity = mapping.get("gravity", parent_kb.gravity.value if parent_kb else "MICROGRAVITY")
            gravity_g = _infer_gravity_g(gravity)
            pillar = mapping.get("pillar", parent_kb.fire_safety_pillar.value if parent_kb else "PREVENTION")
            hardware = mapping.get("hardware", parent_kb.hardware_facility if parent_kb else "ISS / Cygnus")

            if inv_code == "SAFFIRE-IV-VI":
                ntrs_info = NTRS_CITATIONS["saffire6"] if "(VI-" in fuel_raw else NTRS_CITATIONS["saffire4_5"]
                source_url = ntrs_info["url"]
                report_id = ntrs_info["report_id"]
                inv_name = mapping["name"]
                mechanism = mapping["mechanism"]
                sensors = EXPANDED_NTRS_INVESTIGATIONS[0]["sensors"]
                findings = EXPANDED_NTRS_INVESTIGATIONS[0]["key_findings"]
                relevance = 1.0
            elif inv_code == "GEL":
                ntrs_info = NTRS_CITATIONS["sofie_gel"]
                source_url = ntrs_info["url"]
                report_id = ntrs_info["report_id"]
                inv_name = mapping["name"]
                mechanism = mapping["mechanism"]
                sensors = EXPANDED_NTRS_INVESTIGATIONS[1]["sensors"]
                findings = EXPANDED_NTRS_INVESTIGATIONS[1]["key_findings"]
                relevance = 0.95
            elif inv_code == "PSI-47":
                source_url = f"{PSI_SEARCH_BASE}PSI-47"
                report_id = "PSI-47"
                inv_name = "Dust and Aerosol Measurement Feasibility Test (DAFT / DAFT-2)"
                mechanism = "ISS aerosol/dust scattering vs background particulate calibration"
                sensors = [s.model_dump() for s in parent_kb.sensors] if parent_kb else []
                findings = list(parent_kb.key_findings) if parent_kb else []
                relevance = parent_kb.relevance_to_crew_habitat if parent_kb else 0.85
            else:
                source_url = f"{PSI_SEARCH_BASE}{psi_id or acronym}"
                report_id = psi_id or acronym
                inv_name = parent_kb.name if parent_kb else acronym
                mechanism = kb_meta.get("mechanism", "Microgravity combustion experiment")
                sensors = [s.model_dump() for s in parent_kb.sensors] if parent_kb else []
                findings = list(parent_kb.key_findings) if parent_kb else []
                relevance = parent_kb.relevance_to_crew_habitat if parent_kb else 0.85

            is_ntrs = source_raw == "ntrs"
            sample_geometry = _extract_sample_geometry(fuel_raw, note_raw or "")
            gas_meas = _extract_gas_measurements(note_raw or "")
            ignition_cond = _extract_ignition_condition(note_raw or "", outcome)
            flame_meas = _extract_flame_measurements(note_raw or "")

            prov = _build_field_provenance(
                is_csv=True,
                is_ntrs=is_ntrs,
                is_planned=False,
                gravity=gravity,
                gravity_g=gravity_g,
                fuel=fuel_raw or None,
                oxygen_pct=o2_pct,
                pressure_atm=p_atm,
                po2_psi=po2_psi,
                airflow_cm_s=airflow,
                diluent=diluent_norm,
                outcome=outcome,
                burn_time_s=burn_time_s,
                heat_release_w=heat_release_w,
                sample_geometry=sample_geometry,
                ignition_condition=ignition_cond,
                flame_measurements=flame_meas,
                gas_measurements=gas_meas,
            )
            completeness, missing_fields = _completeness_score(prov)

            raw_source_record = {k: (v if v is not None else "") for k, v in row.items()}
            value_reps, trans_history = _build_csv_value_representations_and_history(
                raw_row=raw_source_record,
                o2_frac=o2_frac,
                o2_pct=o2_pct,
                p_atm=p_atm,
                p_psi=p_psi,
                po2_psi=po2_psi,
                airflow=airflow,
                diluent_norm=diluent_norm,
                diluent_raw=diluent_raw,
                gravity=gravity,
                gravity_g=gravity_g,
                burn_time_s=burn_time_s,
                heat_release_w=heat_release_w,
                outcome=outcome,
                prov=prov,
            )

            sig = (
                inv_code,
                fuel_raw,
                row.get("fuel_state", "").strip(),
                row.get("o2_mole_fraction", "").strip(),
                row.get("pressure_atm", "").strip(),
                row.get("airflow_cm_s", "").strip(),
                row.get("outcome", "").strip(),
                row.get("diluent", "").strip(),
                row.get("burn_time_s", "").strip(),
                row.get("heat_release_w", "").strip(),
                row.get("note", "").strip(),
            )
            rep_count = sig_counts[sig]

            run_record_id = f"RUN-{inv_code}-{idx + 1:04d}"
            # Build structured individual measurements list (Category #5) + register first-class measurement records
            indiv_specs: list[tuple[str, str, Any, str, str]] = []
            if o2_pct is not None:
                indiv_specs.append(("Oxygen concentration", f"{o2_pct:.2f}% ({o2_frac} mol frac)", o2_pct, "% O2", prov["oxygen"]))
            if p_atm is not None:
                indiv_specs.append(("Total pressure", f"{p_atm:.4f} atm ({p_psi:.2f} psi / {p_kpa:.1f} kPa)", p_atm, "atm", prov["pressure"]))
            if airflow is not None:
                indiv_specs.append(("Airflow velocity", f"{airflow:.2f} cm/s", airflow, "cm/s", prov["airflow"]))
            if outcome is not None:
                indiv_specs.append(("Experimental outcome", outcome, None, "categorical", prov["outcome"]))
            if burn_time_s is not None:
                indiv_specs.append(("Burn duration", f"{burn_time_s:.2f} s", burn_time_s, "s", prov["burn_time_s"]))
            if heat_release_w is not None:
                indiv_specs.append(("Heat release rate", f"{heat_release_w:.0f} W ({heat_release_w / 1000.0:.2f} kW)", heat_release_w, "W", prov["heat_release_w"]))
            if gas_meas is not None:
                indiv_specs.append(("Gas / smoke emissions", gas_meas, None, "ppm", prov["gas_measurements"]))
            if flame_meas is not None:
                indiv_specs.append(("Flame observation", flame_meas, None, "observation", prov["flame_measurements"]))

            indiv_measurements: list[dict[str, Any]] = []
            for m_idx, (m_name, m_val_str, m_num, m_unit, m_status) in enumerate(indiv_specs, start=1):
                meas_id = f"MEAS-{run_record_id}-{m_idx:02d}"
                indiv_measurements.append({
                    "measurement_id": meas_id,
                    "name": m_name,
                    "value": m_val_str,
                    "status": m_status,
                })
                self.individual_measurements.append({
                    "record_id": meas_id,
                    "record_kind": "individual_measurement",
                    "parent_run_record_id": run_record_id,
                    "parent_investigation_id": inv_id,
                    "measurement_name": m_name,
                    "value": m_val_str,
                    "numeric_value": m_num,
                    "unit": m_unit,
                    "availability_status": _availability_from_provenance(m_status),
                    "source_reference": f"test_data.csv row {csv_line_num}",
                })

            if o2_pct is not None and p_atm is not None and outcome is not None:
                quality_status = "Complete O2/P/Outcome"
            elif p_atm is None and o2_pct is None:
                quality_status = "Missing O2 & Pressure"
            elif p_atm is None:
                quality_status = "Missing Pressure (p n/a)"
            elif o2_pct is None:
                quality_status = "Missing O2 (O2 n/a)"
            elif outcome is None:
                quality_status = "Missing Outcome"
            else:
                quality_status = "Partial Telemetry"

            has_usable_outcome = bool(outcome is not None or burn_time_s is not None or heat_release_w is not None)
            outcome_summary_parts = [p for p in [outcome, f"{burn_time_s:.1f}s" if burn_time_s is not None else None, f"{heat_release_w:.0f}W" if heat_release_w is not None else None, note_raw] if p]

            run_record = {
                "point_id": f"run:{idx + 1:04d}",
                "record_id": run_record_id,
                "csv_row_number": csv_line_num,
                "record_kind": "experimental_run",
                "parent_investigation_id": inv_id,
                "investigation_id": inv_id,
                "related_investigation_ids": list(kb_ids) if kb_ids else [inv_id],
                "psi47_shared_group": "PSI-47-DAFT-DAFT2" if inv_code == "PSI-47" else None,
                "psi_id": psi_id,
                "acronym": acronym,
                "name": inv_name,
                "dataset_source": acronym,
                "campaign": campaign,
                "project": parent_kb.project if parent_kb else None,
                "hardware_facility": hardware,
                "category": pillar,
                "gravity": gravity,
                "gravity_g": gravity_g,
                "o2_mole_fraction": o2_frac,
                "oxygen_pct": o2_pct,
                "pressure_psi": p_psi,
                "pressure_atm": p_atm,
                "pressure_kpa": p_kpa,
                "po2_psi": po2_psi,
                "po2_kpa": po2_kpa,
                "diluent": diluent_norm,
                "diluent_raw": diluent_raw,
                "airflow_cm_s": airflow,
                "flow_velocity_cm_s": airflow,
                "fuel": fuel_raw or "Unspecified",
                "fuel_materials": [fuel_raw] if fuel_raw else [],
                "fuel_phases": [fuel_state],
                "fuel_state": fuel_state,
                "has_solid_material": fuel_state == "solid",
                "sample_geometry": sample_geometry,
                "temperature_k": None,
                "ignition_condition": ignition_cond,
                "combustion_mechanism": mechanism,
                "measurement_type": "Individual Experimental Run",
                "outcome": outcome,
                "has_usable_outcome": has_usable_outcome,
                "burn_time_s": burn_time_s,
                "heat_release_w": heat_release_w,
                "flame_measurements": flame_meas,
                "gas_measurements": gas_meas,
                "note": note_raw,
                "sensors": sensors,
                "individual_measurements": indiv_measurements,
                "evidence_status": "executed_flight_test",
                "is_planned_no_data": False,
                "is_derived_estimate": False,
                "is_replicate_run": rep_count > 1,
                "replicate_group_size": rep_count,
                "per_run_outcome": outcome,
                "outcome_note": " · ".join(outcome_summary_parts) if outcome_summary_parts else "Outcome not reported in uploaded dataset.",
                "key_findings": findings,
                "relevance_to_crew_habitat": relevance,
                "source": source_raw,
                "source_organization": (
                    "NASA Technical Reports Server (NTRS) / Glenn Research Center"
                    if is_ntrs
                    else "Uploaded CSV Dataset (NASA PSI-linked)"
                ),
                "validation_status": "nasa_report_derived" if is_ntrs else "uploaded_dataset_record",
                "extraction_method": (
                    "NASA Technical Report Extraction (NTRS)"
                    if is_ntrs
                    else "Uploaded CSV Ingestion (test_data.csv)"
                ),
                "source_url": source_url,
                "psi_url": source_url,
                "doi_or_report_id": report_id,
                "source_reference": f"test_data.csv row {csv_line_num}",
                "data_quality_status": quality_status,
                "data_completeness": completeness,
                "missing_fields": missing_fields,
                "field_provenance": prov,
                "raw_source_record": raw_source_record,
                "value_representations": value_reps,
                "transformation_history": trans_history,
                "overlap_note": mapping.get(
                    "overlap_note",
                    (
                        f"Linked to parent KB investigation '{parent_kb.acronym}' ({len(parent_kb.atmosphere)} summary matrix conditions); stored separately from matrix summaries."
                        if parent_kb
                        else "Report-derived experimental run (not present in legacy 22-investigation PSI KB)."
                    ),
                ),
            }
            run_citations = get_citations_for_record(run_record)
            run_record["citation_ids"] = [c["citation_id"] for c in run_citations]
            self.experimental_runs.append(run_record)

    def _build_catalogs_and_analytics(self) -> None:
        # Build unified investigations directory (22 KB + 2 NTRS = 24)
        runs_by_inv: dict[str, int] = Counter()
        for r in self.experimental_runs:
            for rel_id in r["related_investigation_ids"]:
                runs_by_inv[rel_id] += 1

        unified: list[dict[str, Any]] = []
        for inv in self.investigations_kb:
            kb_meta = KB_METADATA_MAP.get(inv.id, {})
            is_planned = inv.gravity == GravityCondition.PARTIAL_LUNAR
            inv_cits = get_citations_for_record({"investigation_id": inv.id, "source_url": _working_psi_url(inv)})
            unified.append({
                "id": inv.id,
                "record_id": f"INV-{inv.id.upper()}",
                "record_kind": "investigation",
                "acronym": inv.acronym,
                "name": inv.name,
                "psi_id": kb_meta.get("psi_id"),
                "campaign": kb_meta.get("campaign", inv.project or "ISS Microgravity"),
                "hardware_facility": inv.hardware_facility,
                "gravity": inv.gravity.value,
                "pillar": inv.fire_safety_pillar.value,
                "is_planned": is_planned,
                "source_scope": "kb_22_psi",
                "matrix_conditions_count": len(inv.atmosphere),
                "experimental_runs_count": runs_by_inv.get(inv.id, 0),
                "related_investigation_ids": list(inv.related_investigations),
                "citation_ids": [c["citation_id"] for c in inv_cits],
                "source_url": _working_psi_url(inv),
            })

        for ext in EXPANDED_NTRS_INVESTIGATIONS:
            inv_cits = get_citations_for_record({
                "investigation_id": ext["id"],
                "doi_or_report_id": " ".join(ext["report_ids"]),
                "source_url": ext["source_url"],
            })
            unified.append({
                "id": ext["id"],
                "record_id": f"INV-{ext['id'].upper()}",
                "record_kind": "investigation",
                "acronym": ext["acronym"],
                "name": ext["name"],
                "psi_id": None,
                "campaign": ext["campaign"],
                "hardware_facility": ext["hardware_facility"],
                "gravity": ext["gravity"],
                "pillar": ext["fire_safety_pillar"],
                "is_planned": False,
                "source_scope": ext["source_scope"],
                "matrix_conditions_count": 0,
                "experimental_runs_count": runs_by_inv.get(ext["id"], 0),
                "related_investigation_ids": [],
                "citation_ids": [c["citation_id"] for c in inv_cits],
                "source_url": ext["source_url"],
                "report_ids": ext["report_ids"],
            })

        self.unified_investigations = unified

        # Build campaign directory (Category #2: experimental_campaign)
        campaign_map: dict[str, dict[str, Any]] = {}
        for inv_entry in unified:
            cname = inv_entry["campaign"]
            slug = re.sub(r"[^A-Z0-9]+", "-", cname.upper()).strip("-")
            entry = campaign_map.setdefault(
                cname,
                {
                    "record_id": f"CAMP-{slug}",
                    "record_kind": "experimental_campaign",
                    "campaign": cname,
                    "investigation_ids": [],
                    "investigations": [],
                    "investigations_count": 0,
                    "matrix_conditions_count": 0,
                    "planned_conditions_count": 0,
                    "experimental_runs_count": 0,
                    "is_planned_only": True,
                },
            )
            entry["investigation_ids"].append(inv_entry["id"])
            entry["investigations"].append(inv_entry["acronym"])
            entry["investigations_count"] += 1
            if inv_entry["is_planned"]:
                entry["planned_conditions_count"] += inv_entry["matrix_conditions_count"]
            else:
                entry["matrix_conditions_count"] += inv_entry["matrix_conditions_count"]
                entry["is_planned_only"] = False

        for r in self.experimental_runs:
            cname = r["campaign"]
            if cname in campaign_map:
                campaign_map[cname]["experimental_runs_count"] += 1

        self.campaigns = sorted(campaign_map.values(), key=lambda x: (-x["experimental_runs_count"], x["campaign"]))

        # Dynamic Research Coverage Analytics (zero hardcoded counts!)
        runs = self.experimental_runs
        total_runs = len(runs)
        runs_with_o2 = sum(1 for r in runs if r["oxygen_pct"] is not None)
        runs_with_p = sum(1 for r in runs if r["pressure_atm"] is not None)
        runs_with_both = sum(1 for r in runs if r["oxygen_pct"] is not None and r["pressure_atm"] is not None)
        runs_missing_p = sum(1 for r in runs if r["pressure_atm"] is None)
        runs_missing_o2 = sum(1 for r in runs if r["oxygen_pct"] is None)
        runs_missing_both = sum(1 for r in runs if r["oxygen_pct"] is None and r["pressure_atm"] is None)
        runs_with_gravity = sum(1 for r in runs if bool(r.get("gravity")))
        runs_with_material = sum(1 for r in runs if bool(r.get("fuel")) and r["fuel"] != "Unspecified")
        runs_with_outcomes = sum(1 for r in runs if r["has_usable_outcome"])
        runs_with_burn_time = sum(1 for r in runs if r["burn_time_s"] is not None)
        runs_with_hrr = sum(1 for r in runs if r["heat_release_w"] is not None)
        runs_with_airflow = sum(1 for r in runs if r["airflow_cm_s"] is not None)
        runs_psi_source = sum(1 for r in runs if r["source"] == "psi")
        runs_ntrs_source = sum(1 for r in runs if r["source"] == "ntrs")
        runs_replicate = sum(1 for r in runs if r["is_replicate_run"])
        unique_run_sigs = len({
            (r["investigation_id"], r["fuel"], r["oxygen_pct"], r["pressure_atm"], r["airflow_cm_s"], r["outcome"], r["burn_time_s"], r["heat_release_w"], r["note"])
            for r in runs
        })
        incomplete_prov_runs = sum(
            1
            for r in runs
            if r["pressure_atm"] is None
            or r["oxygen_pct"] is None
            or not r["has_usable_outcome"]
            or r["validation_status"] == "uploaded_dataset_record"
        )

        p_values = [r["pressure_atm"] for r in runs if r["pressure_atm"] is not None]
        o2_values = [r["oxygen_pct"] for r in runs if r["oxygen_pct"] is not None]

        sha_full = self.csv_sha256 or "unknown"
        dataset_ver = f"pyros-sde-3.0.0-{sha_full[:12]}"
        stable_fingerprint = hashlib.sha256(
            f"{sha_full}|{dataset_ver}|{ENGINE_SCHEMA_VERSION}|{NORMALIZATION_VERSION}".encode("utf-8")
        ).hexdigest()

        self.dataset_identity = {
            "original_filename": self.csv_path.name if self.csv_path else "test_data.csv",
            "sha256_full": sha_full,
            "csv_sha256_short": sha_full[:16],
            "dataset_version": dataset_ver,
            "engine_schema_version": ENGINE_SCHEMA_VERSION,
            "normalization_version": NORMALIZATION_VERSION,
            "stable_identity_hash": stable_fingerprint,
            "import_timestamp_utc": self.import_timestamp_utc,
            "source_records_count": {
                "investigation": len(unified),
                "experimental_campaign": len(self.campaigns),
                "test_matrix_condition": len(self.test_matrix_conditions),
                "experimental_run": total_runs,
                "individual_measurement": len(self.individual_measurements),
                "planned_investigation": len(self.planned_conditions),
                "simulation_only_condition": len(self.simulation_conditions),
            },
            "record_categories_schema": list(RECORD_CATEGORIES_SCHEMA),
        }

        self.coverage_analytics = {
            "total_investigations_indexed": len(unified),
            "kb_investigations_count": len(self.investigations_kb),
            "kb_executed_investigations_count": sum(1 for i in self.investigations_kb if i.gravity != GravityCondition.PARTIAL_LUNAR),
            "planned_investigations_count": sum(1 for i in self.investigations_kb if i.gravity == GravityCondition.PARTIAL_LUNAR),
            "ntrs_series_count": len(EXPANDED_NTRS_INVESTIGATIONS),
            "csv_investigation_keys_count": len({r["psi_id"] or r["acronym"] for r in runs}),
            "total_campaigns_indexed": len(self.campaigns),
            "total_test_matrix_conditions": len(self.test_matrix_conditions) + len(self.planned_conditions),
            "executed_test_matrix_conditions": len(self.test_matrix_conditions),
            "planned_test_matrix_conditions": len(self.planned_conditions),
            "total_individual_runs": total_runs,
            "individual_measurements_count": len(self.individual_measurements),
            "simulation_only_conditions_count": len(self.simulation_conditions),
            "psi_csv_runs_count": runs_psi_source,
            "ntrs_report_runs_count": runs_ntrs_source,
            "replicate_runs_count": runs_replicate,
            "unique_run_signatures_count": unique_run_sigs,
            "runs_with_oxygen": runs_with_o2,
            "runs_with_pressure": runs_with_p,
            "runs_with_both_o2_and_pressure": runs_with_both,
            "runs_missing_pressure": runs_missing_p,
            "runs_missing_oxygen": runs_missing_o2,
            "runs_missing_both_axes": runs_missing_both,
            "plottable_missing_pressure": runs_missing_p - runs_missing_both,
            "plottable_missing_oxygen": runs_missing_o2 - runs_missing_both,
            "runs_with_gravity": runs_with_gravity,
            "runs_with_material": runs_with_material,
            "runs_with_measurable_outcomes": runs_with_outcomes,
            "runs_with_burn_time": runs_with_burn_time,
            "runs_with_heat_release": runs_with_hrr,
            "runs_with_airflow": runs_with_airflow,
            "records_with_incomplete_provenance": incomplete_prov_runs,
            "pressure_min_atm": round(min(p_values), 4) if p_values else None,
            "pressure_max_atm": round(max(p_values), 4) if p_values else None,
            "oxygen_min_pct": round(min(o2_values), 2) if o2_values else None,
            "oxygen_max_pct": round(max(o2_values), 2) if o2_values else None,
            "csv_sha256": sha_full,
            "csv_sha256_short": sha_full[:16],
            "dataset_version": dataset_ver,
            "engine_schema_version": ENGINE_SCHEMA_VERSION,
            "normalization_version": NORMALIZATION_VERSION,
            "simulation_engine_version": "pyros-physics-2.0.0",
            "counting_rules": [
                "Individual Experimental Runs count each row in test_data.csv (excluding planned investigations LUCI and FM2).",
                "Test-Matrix Conditions count summary atmosphere test-points from the 22-investigation PSI Knowledge Base separately from CSV runs to prevent double-counting.",
                "Individual Measurements represent parsed numeric/categorical observables linked via parent_run_record_id and are never added to run counts.",
                "Simulation-Only Conditions represent reference target scenarios (is_simulation_only=True, is_experimental=False) and are strictly excluded from experimental counts.",
                "PSI-47 in test_data.csv combines DAFT & DAFT-2 and links to both metadata investigations without duplicating runs.",
                "Records with incomplete provenance include runs missing O2, pressure, or outcome, plus uploaded CSV records pending live PSI API row-level verification.",
                "Planned investigations (LUCI, FM2) are excluded from all executed run and measured coverage totals.",
            ],
        }

        self.schema_limitations = [
            (
                f"Unified database separates {total_runs} individual experimental runs (test_data.csv: "
                f"{runs_psi_source} PSI-linked + {runs_ntrs_source} NTRS report-derived) from "
                f"{len(self.test_matrix_conditions)} executed test-matrix summary conditions across "
                f"{len(unified)} total indexed investigations ({len(self.investigations_kb)} PSI KB + "
                f"{len(EXPANDED_NTRS_INVESTIGATIONS)} NTRS series)."
            ),
            (
                f"Missing-axis telemetry is preserved explicitly: {runs_missing_p} runs lack chamber pressure (p n/a), "
                f"{runs_missing_o2} lack O2 concentration, and {runs_missing_both} lack both (e.g., Saffire VI-1 Nomex). "
                "Unavailable fields are never coerced to 0."
            ),
            (
                f"Executed run pressures span {self.coverage_analytics['pressure_min_atm']} to "
                f"{self.coverage_analytics['pressure_max_atm']} atm and O2 spans "
                f"{self.coverage_analytics['oxygen_min_pct']}% to {self.coverage_analytics['oxygen_max_pct']}%."
            ),
            (
                "Zero direct partial-gravity (0.165g lunar or 0.38g Mars) flight combustion measurements exist in the database; "
                "LUCI and FM2 remain planned investigations with 0 flight data."
            ),
            (
                "Uploaded CSV records from test_data.csv retain source='psi' provenance as uploaded dataset records "
                "until row-level telemetry is verified directly against live PSI data tables."
            ),
        ]

    def get_all_plottable_records(self) -> list[dict[str, Any]]:
        """Return all individual runs, executed summary matrix conditions, and planned points."""
        return [*self.experimental_runs, *self.test_matrix_conditions, *self.planned_conditions]

    def get_dataset_payload(self) -> dict[str, Any]:
        """Return full payload for API and frontend parity snapshot."""
        all_records = self.get_all_plottable_records()
        categories = sorted({r["category"] for r in all_records})
        sources = sorted({r["dataset_source"] for r in all_records})
        raw_sources = sorted({r["source"] for r in all_records})
        campaigns = [c["campaign"] for c in self.campaigns]
        gravities = sorted({r["gravity"] for r in all_records})
        fuel_states = sorted({r["fuel_state"] for r in all_records})

        return {
            "total_points": len(all_records),
            "experimental_runs_count": len(self.experimental_runs),
            "executed_points_count": len(self.experimental_runs),
            "test_matrix_conditions_count": len(self.test_matrix_conditions),
            "planned_points_count": len(self.planned_conditions),
            "individual_measurements_count": len(self.individual_measurements),
            "simulation_only_conditions_count": len(self.simulation_conditions),
            "investigations_count": len(self.unified_investigations),
            "kb_investigations_count": len(self.investigations_kb),
            "campaigns_count": len(self.campaigns),
            "atm_to_psi": ATM_TO_PSI,
            "atm_to_kpa": ATM_TO_KPA,
            "available_categories": categories,
            "available_sources": sources,
            "available_raw_sources": raw_sources,
            "available_campaigns": campaigns,
            "available_gravities": gravities,
            "available_fuel_states": fuel_states,
            "dataset_identity": self.dataset_identity,
            "investigations": self.unified_investigations,
            "campaigns": self.campaigns,
            "simulation_conditions": self.simulation_conditions,
            "citations_registry": {c["citation_id"]: c for c in list_all_citations()},
            "coverage_analytics": self.coverage_analytics,
            "schema_limitations": self.schema_limitations,
            "points": all_records,
        }


@lru_cache(maxsize=1)
def get_scientific_data_engine() -> ScientificDataEngine:
    """Return cached singleton ScientificDataEngine instance."""
    return ScientificDataEngine()
