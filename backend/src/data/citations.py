"""Structured, verified scientific citation registry for Project Pyros.

Every citation explicitly records its source tier, verification status, supported
claim, and document identifier. Unverified bibliographic fields (such as exact
publication dates or page numbers not contained in the local archive) are marked
explicitly as ``"Not verified in local archive"`` or ``"Not specified"`` rather
than being fabricated.
"""

from __future__ import annotations

from typing import Any

ALLOWED_SOURCE_TIERS: tuple[str, ...] = (
    "primary_experimental",
    "secondary_summary",
    "theoretical_reference",
    "standard_reference",
)

ALLOWED_VERIFICATION_STATUSES: tuple[str, ...] = (
    "verified_url_in_archive",
    "requires_bibliographic_verification",
)


def _psi_entry(
    psi_id: str,
    inv_id: str,
    acronym: str,
    title: str,
    supported_claim: str,
    *,
    source_tier: str = "primary_experimental",
) -> dict[str, str]:
    query = psi_id if psi_id else acronym
    return {
        "citation_id": f"cit_{inv_id}",
        "title": f"NASA Physical Sciences Informatics (PSI): {title} ({acronym})",
        "author_or_organization": "NASA Physical Sciences Informatics (PSI) Program",
        "publication_date": "Not verified in local archive",
        "document_identifier": psi_id or acronym,
        "canonical_url": f"https://psi.nasa.gov/physci/repo/search?q={query}",
        "relevant_section_or_page": "Not specified",
        "supported_claim": supported_claim,
        "source_tier": source_tier,
        "verification_status": "verified_url_in_archive",
    }


CITATION_REGISTRY: dict[str, dict[str, str]] = {
    # ── NTRS Technical Reports ───────────────────────────────────────────
    "ntrs_20210011521": {
        "citation_id": "ntrs_20210011521",
        "title": "Fire Safety Implications of Preliminary Results from Saffire IV and V Experiments on Large Scale Spacecraft Fires",
        "author_or_organization": "NASA Technical Reports Server (NTRS) / Glenn Research Center",
        "publication_date": "Not verified in local archive",
        "document_identifier": "NTRS 20210011521",
        "canonical_url": "https://ntrs.nasa.gov/citations/20210011521",
        "relevant_section_or_page": "Not specified",
        "supported_claim": "Saffire IV and V large-scale Cygnus fire spread, heat release rate, burn duration, and CO/CO2 increments across 22.0%-26.2% O2 and 0.698-0.987 atm at 20 cm/s airflow.",
        "source_tier": "primary_experimental",
        "verification_status": "verified_url_in_archive",
    },
    "ntrs_20240002981": {
        "citation_id": "ntrs_20240002981",
        "title": "Preliminary Results from the Saffire VI Experiment",
        "author_or_organization": "NASA Technical Reports Server (NTRS) / Glenn Research Center",
        "publication_date": "Not verified in local archive",
        "document_identifier": "NTRS 20240002981",
        "canonical_url": "https://ntrs.nasa.gov/citations/20240002981",
        "relevant_section_or_page": "Not specified",
        "supported_claim": "Saffire VI Cygnus exploration-atmosphere tests (28.8%-31.0% O2, 0.534-0.545 atm) for SIBAL cloth and PMMA plus Nomex non-ignition (VI-1) at 20 cm/s airflow.",
        "source_tier": "primary_experimental",
        "verification_status": "verified_url_in_archive",
    },
    "ntrs_20240007628": {
        "citation_id": "ntrs_20240007628",
        "title": "Extinction of Solid Diffusion Flame in Microgravity: Details of Quenching and Blowoff Processes",
        "author_or_organization": "NASA Technical Reports Server (NTRS) / Glenn Research Center",
        "publication_date": "Not verified in local archive",
        "document_identifier": "NTRS 20240007628",
        "canonical_url": "https://ntrs.nasa.gov/citations/20240007628",
        "relevant_section_or_page": "Not specified",
        "supported_claim": "SoFIE-GEL 4 cm PMMA sphere microgravity forced-flow (0.44-49.68 cm/s) quenching, blowoff, and pulsating flame limits.",
        "source_tier": "primary_experimental",
        "verification_status": "verified_url_in_archive",
    },
    # ── PSI Curated Investigations ───────────────────────────────────────
    "cit_flamedesign": _psi_entry(
        "PSI-10", "flamedesign", "Flame Design", "Flame Design",
        "ACME coflow ethylene/N2 diffusion flame soot control and oxygen enrichment runs in CIR.",
    ),
    "cit_bre": _psi_entry(
        "PSI-20", "bre", "BRE", "Burning Rate Emulator",
        "ACME porous spherical burner gaseous emulation of solid flammability limits in microgravity.",
    ),
    "cit_cldflame": _psi_entry(
        "PSI-21", "cldflame", "CLD Flame", "Coflow Laminar Diffusion Flame",
        "ACME axisymmetric coflow laminar diffusion flame soot structure runs in CIR.",
    ),
    "cit_efield": _psi_entry(
        "PSI-22", "efield", "E-FIELD Flames", "Electric-Field Effects on Laminar Diffusion Flames",
        "ACME DC electric-field ionic wind experiments in 0g CIR; acts on flame ions and is not mass-buoyancy equivalence.",
    ),
    "cit_sflame": _psi_entry(
        "PSI-23", "sflame", "s-Flame", "Structure and Response of Spherical Diffusion Flames",
        "ACME 1D spherical diffusion flame radiative vs diffusive extinction boundaries.",
    ),
    "cit_bass2": _psi_entry(
        "PSI-25", "bass2", "BASS-II", "Burning and Suppression of Solids - II",
        "MSG SPICE flow-duct concurrent and opposed solid polymer/fabric flame spread and extinction limits.",
    ),
    "cit_bass": _psi_entry(
        "PSI-26", "bass", "BASS", "Burning and Suppression of Solids",
        "MSG SPICE flow-duct small-scale solid opposed-flow flame spread and oxygen suppression limits.",
    ),
    "cit_cfi": _psi_entry(
        "PSI-39", "cfi", "CFI", "Cool Flames Investigation",
        "CIR MDCA isolated alkane droplet self-sustained cool-flame combustion.",
    ),
    "cit_daft": _psi_entry(
        "PSI-47", "daft", "DAFT", "Dust and Aerosol Measurement Feasibility Test",
        "ISS MSG cabin background dust and nuisance aerosol sizing (shared PSI-47 archive with DAFT-2).",
    ),
    "cit_daft2": _psi_entry(
        "PSI-47", "daft2", "DAFT-2", "Dust and Aerosol Measurement Feasibility Test - 2",
        "Multi-location ISS MSG background dust transient characterization (shared PSI-47 archive with DAFT).",
    ),
    "cit_flex2": _psi_entry(
        "PSI-68", "flex2", "FLEX-2", "Flame Extinguishment Experiment-2",
        "CIR MDCA large/bi-component droplet hot-to-cool flame radiative extinction transitions.",
    ),
    "cit_flex": _psi_entry(
        "PSI-69", "flex", "FLEX", "Flame Extinguishment Experiment",
        "CIR MDCA isolated liquid droplet burning rates and CO2/He suppression limits.",
    ),
    "cit_saffire1": _psi_entry(
        "PSI-98", "saffire1", "Saffire-I", "Spacecraft Fire Experiment-I",
        "Large-scale 40x95 cm SIBAL cloth microgravity flame spread in Cygnus.",
    ),
    "cit_saffire2": _psi_entry(
        "PSI-99", "saffire2", "Saffire-II", "Spacecraft Fire Experiment-II",
        "Multi-material spacecraft coupon microgravity flammability screening in Cygnus.",
    ),
    "cit_saffire3": _psi_entry(
        "PSI-100", "saffire3", "Saffire-III", "Spacecraft Fire Experiment-III",
        "Large-scale SIBAL cloth microgravity flame spread under pulsed/steady Cygnus airflow.",
    ),
    "cit_samer": _psi_entry(
        "PSI-101", "samer", "SAME-R", "Smoke Aerosol Measurement Experiment - Reflight",
        "Reflight microgravity smoke aerosol size distribution and multi-sensor detection.",
    ),
    "cit_same": _psi_entry(
        "PSI-102", "same", "SAME", "Smoke Aerosol Measurement Experiment",
        "Overheating/smoldering spacecraft material smoke aerosol sizing in MSG.",
    ),
    "cit_slice": _psi_entry(
        "PSI-106", "slice", "SLICE", "Structure and Liftoff In Combustion Experiment",
        "MSG SPICE flow-duct lifted coflow gaseous diffusion flame stability and blowout.",
    ),
    "cit_spice": _psi_entry(
        "PSI-107", "spice", "SPICE", "Smoke Point In Co-flow Experiment",
        "MSG SPICE flow-duct laminar smoke-point soot inception boundaries.",
    ),
    "cit_cfig": _psi_entry(
        "PSI-159", "cfig", "CFI-G", "Cool Flames Investigation with Gases",
        "ACME spherical burner low-temperature cool-flame and two-stage gaseous oxidation up to 85% O2.",
    ),
    "cit_luci": _psi_entry(
        "", "luci", "LUCI", "Lunar Combustion Investigation (Planned)",
        "Planned partial-lunar (0.165g) combustion concept; 0 executed flight runs in archive.",
        source_tier="secondary_summary",
    ),
    "cit_fm2": _psi_entry(
        "", "fm2", "FM2", "Flammability on the Moon (Planned)",
        "Planned lunar exploration atmosphere (34% O2 / 8.2 psia) material flammability concept; 0 executed flight runs in archive.",
        source_tier="secondary_summary",
    ),
    # ── Standards & Theoretical Physics References ───────────────────────
    "std_nasa_6001": {
        "citation_id": "std_nasa_6001",
        "title": "NASA-STD-6001: Flammability, Offgassing, and Compatibility Requirements and Test Procedures",
        "author_or_organization": "NASA Technical Standards Program",
        "publication_date": "Not verified in local archive",
        "document_identifier": "NASA-STD-6001",
        "canonical_url": "Not verified in local archive",
        "relevant_section_or_page": "Test 1 (Upward Flame Propagation) referenced in archive",
        "supported_claim": "Standardized terrestrial material flammability qualification procedure; screening models and O2/pressure matching alone never establish NASA-STD-6001 compliance.",
        "source_tier": "standard_reference",
        "verification_status": "requires_bibliographic_verification",
    },
    "theory_dalton": {
        "citation_id": "theory_dalton",
        "title": "Dalton's Law of Partial Pressures (Ideal Gas Mixture Thermodynamics)",
        "author_or_organization": "Classical Ideal Gas Thermodynamics",
        "publication_date": "Not verified in local archive",
        "document_identifier": "Dalton Ideal Gas Law",
        "canonical_url": "Not verified in local archive",
        "relevant_section_or_page": "Not specified",
        "supported_claim": "Bulk oxygen partial pressure P_O2 = P_total * (X_O2 / 100) for homogeneous ideal gas mixtures.",
        "source_tier": "theoretical_reference",
        "verification_status": "requires_bibliographic_verification",
    },
    "theory_roper_1977": {
        "citation_id": "theory_roper_1977",
        "title": "The Prediction of Laminar Jet Diffusion Flame Sizes: Part I. Theoretical Model (Roper, 1977)",
        "author_or_organization": "F. G. Roper",
        "publication_date": "1977 (exact date not verified in local archive)",
        "document_identifier": "Roper (1977)",
        "canonical_url": "Not verified in local archive",
        "relevant_section_or_page": "Not specified",
        "supported_claim": "Buoyancy-dominated laminar diffusion flame Froude scaling motivation (heuristic bounded g^-0.25 scaling in Pyros).",
        "source_tier": "theoretical_reference",
        "verification_status": "requires_bibliographic_verification",
    },
    "theory_ronney_1998": {
        "citation_id": "theory_ronney_1998",
        "title": "Understanding Combustion Processes Through Microgravity Research (Ronney, 1998)",
        "author_or_organization": "P. D. Ronney",
        "publication_date": "1998 (exact date not verified in local archive)",
        "document_identifier": "Ronney (1998)",
        "canonical_url": "Not verified in local archive",
        "relevant_section_or_page": "Not specified",
        "supported_claim": "Qualitative behavior of lean/rich flammability limits and radiative/diffusive transport shifts between 0g and 1g.",
        "source_tier": "theoretical_reference",
        "verification_status": "requires_bibliographic_verification",
    },
    "theory_grashof_convection": {
        "citation_id": "theory_grashof_convection",
        "title": "Buoyant Natural Convection Plume Scaling V ~ sqrt(g * beta * deltaT * L)",
        "author_or_organization": "Classical Convective Heat Transfer / Grashof Scaling",
        "publication_date": "Not verified in local archive",
        "document_identifier": "Grashof Buoyancy Velocity Scale",
        "canonical_url": "Not verified in local archive",
        "relevant_section_or_page": "Not specified",
        "supported_claim": "Order-of-magnitude natural buoyant velocity scaling with gravity g using reference gas expansion parameters.",
        "source_tier": "theoretical_reference",
        "verification_status": "requires_bibliographic_verification",
    },
}


def get_citation_by_id(citation_id: str) -> dict[str, str] | None:
    """Return a single citation record copy by ID, or None if absent."""
    entry = CITATION_REGISTRY.get(citation_id)
    return dict(entry) if entry else None


def get_citations_for_record(record: dict[str, Any]) -> list[dict[str, str]]:
    """Resolve structured citations applicable to an experimental, matrix, or planned record."""
    citation_ids: list[str] = []

    doi_or_report = str(record.get("doi_or_report_id") or "")
    inv_id = str(record.get("investigation_id") or "")
    related = [str(x) for x in record.get("related_investigation_ids", [])]

    if "20210011521" in doi_or_report:
        citation_ids.append("ntrs_20210011521")
    if "20240002981" in doi_or_report:
        citation_ids.append("ntrs_20240002981")
    if "20240007628" in doi_or_report:
        citation_ids.append("ntrs_20240007628")

    if inv_id == "daft_daft2":
        citation_ids.extend(["cit_daft", "cit_daft2"])
    elif f"cit_{inv_id}" in CITATION_REGISTRY:
        citation_ids.append(f"cit_{inv_id}")

    for rid in related:
        cid = f"cit_{rid}"
        if cid in CITATION_REGISTRY and cid not in citation_ids:
            citation_ids.append(cid)

    if not citation_ids and record.get("source_url"):
        return [
            {
                "citation_id": f"cit_{inv_id or 'record'}",
                "title": str(record.get("name") or record.get("acronym") or "NASA Combustion Record"),
                "author_or_organization": str(record.get("source_organization") or "NASA Archive"),
                "publication_date": "Not verified in local archive",
                "document_identifier": doi_or_report or str(record.get("record_id") or "Record"),
                "canonical_url": str(record.get("source_url")),
                "relevant_section_or_page": "Not specified",
                "supported_claim": str(record.get("combustion_mechanism") or "Combustion record from archive."),
                "source_tier": "secondary_summary" if record.get("is_planned_no_data") else "primary_experimental",
                "verification_status": "verified_url_in_archive",
            }
        ]

    return [dict(CITATION_REGISTRY[cid]) for cid in citation_ids if cid in CITATION_REGISTRY]


def list_all_citations() -> list[dict[str, str]]:
    """Return all registered citations sorted by citation_id."""
    return [dict(CITATION_REGISTRY[k]) for k in sorted(CITATION_REGISTRY.keys())]
