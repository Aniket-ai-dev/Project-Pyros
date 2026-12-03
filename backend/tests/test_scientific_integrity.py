"""Phase 3 scientific validation, provenance, physics registry, and API tests."""

from __future__ import annotations

import sys
import unittest
from pathlib import Path

from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from src.api import app
from src.data.citations import CITATION_REGISTRY, get_citations_for_record
from src.data.evidence_map import (
    COVERAGE_MATRIX_STATUSES,
    _matches_filters,
    analyze_conditions,
    build_experiment_vs_simulation_comparison,
    build_reproducible_report_payload,
    render_reproducible_csv_report,
    render_reproducible_markdown_report,
)
from src.data.physics_registry import APPLICABILITY_CLASSIFICATIONS, build_physics_models_registry_spec
from src.data.scientific_data_engine import get_scientific_data_engine


class TestPhase3ScientificIntegrity(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.engine = get_scientific_data_engine()
        cls.points = cls.engine.get_all_plottable_records()
        cls.client = TestClient(app)

    def test_dataset_identity_provenance_and_psi47(self) -> None:
        ident = self.engine.dataset_identity
        self.assertEqual(len(ident["sha256_full"]), 64)
        self.assertEqual(
            ident["sha256_full"].upper(),
            "ABA312DA5F51A12369C91E180BA8971C1CFAF47806724C00E314D088962A4832",
        )
        self.assertEqual(ident["engine_schema_version"], "3.0.0")
        self.assertEqual(ident["normalization_version"], "norm-3.0.0")
        self.assertEqual(
            ident["source_records_count"],
            {
                "investigation": 24,
                "experimental_campaign": 8,
                "test_matrix_condition": 49,
                "experimental_run": 2055,
                "individual_measurement": len(self.engine.individual_measurements),
                "planned_investigation": 3,
                "simulation_only_condition": 5,
            },
        )
        psi47 = [r for r in self.engine.experimental_runs if str(r.get("psi_id") or "").upper() == "PSI-47"]
        self.assertEqual(len(psi47), 2)
        self.assertTrue(all(r.get("psi47_shared_group") for r in psi47))
        self.assertTrue(all(len(get_citations_for_record(r)) >= 1 for r in self.points[:50]))
        self.assertTrue(all(cid in CITATION_REGISTRY for r in self.points for cid in r.get("citation_ids", [])))

    def test_investigation_endpoint_never_coerces_nulls(self) -> None:
        luci = self.client.get("/investigations/luci").json()
        self.assertTrue(all(at["flow_velocity_cm_s"] is None for at in luci["atmosphere"]))
        bass = self.client.get("/investigations/bass").json()
        self.assertTrue(any(at["flow_velocity_cm_s"] == 0.0 for at in bass["atmosphere"]))

    def test_six_model_registry_and_moon_review_flags(self) -> None:
        spec_null_af = build_physics_models_registry_spec(
            o2_pct=34.0,
            pressure_atm=8.2 / 14.696,
            gravity_g=0.165,
            airflow_cm_s=None,
        )
        self.assertEqual(spec_null_af["models_count"], 6)
        by_id = {m["id"]: m for m in spec_null_af["models"]}
        for m in spec_null_af["models"]:
            self.assertIn(m["applicability_classification"], APPLICABILITY_CLASSIFICATIONS)
            self.assertIn("overall_confidence", m["uncertainty"])
        self.assertEqual(by_id["oxygen_enhancement"]["applicability_classification"], "requires_scientific_review")
        self.assertEqual(by_id["buoyancy_grashof_ratio"]["applicability_classification"], "requires_scientific_review")
        self.assertEqual(by_id["roper_flame_height"]["applicability_classification"], "extrapolated_beyond_training_data")
        self.assertEqual(by_id["quiescent_extinction"]["applicability_classification"], "not_validated")
        self.assertIsNone(by_id["quiescent_extinction"]["output"]["value"])

    def test_filters_eight_check_gate_gaps_oat_and_reports(self) -> None:
        self.assertEqual(sum(1 for p in self.points if _matches_filters(p, source_filter="psi_kb")), 52)
        self.assertEqual(sum(1 for p in self.points if _matches_filters(p, source_filter="planned")), 3)
        self.assertGreater(sum(1 for p in self.points if _matches_filters(p, fuel_state_filter="aerosol")), 0)
        self.assertEqual(sum(1 for p in self.points if _matches_filters(p, gravity_filter="TERRESTRIAL")), 0)

        res = analyze_conditions(self.points, 34.0, 8.2 / 14.696, preset_id="moon_base", target_gravity_g=0.165, target_material="PMMA")
        self.assertEqual(len(res["gap_analysis"]["dimensions"]), 10)
        self.assertEqual(len(res["coverage_matrix"]["cells"]), 10)
        self.assertTrue(all(c["coverage_status"] in COVERAGE_MATRIX_STATUSES for c in res["coverage_matrix"]["cells"]))
        self.assertEqual(res["parameter_sensitivity"]["oat_sensitivity"]["parameters_count"], 7)
        self.assertTrue(res["parameter_sensitivity"]["oat_sensitivity"]["is_non_causal_sensitivity_only"])
        self.assertIsInstance(res["derived_physics_estimate"]["roper_confidence"], float)
        for p in res["gap_analysis"]["hypothetical_proposals"]:
            self.assertEqual(p["proposal_badge"], "HYPOTHETICAL RESEARCH PROPOSAL — NOT AN APPROVED NASA EXPERIMENT")
            self.assertFalse(p["is_approved_nasa_experiment"])

        # Compare-simulation API & format exports
        efield = next(p for p in self.points if p["gravity"] == "SIMULATED_PARTIAL" and p["record_kind"] == "experimental_run")
        cmp_res = self.client.post(
            "/evidence-map/compare-simulation",
            json={"record_id": efield["record_id"], "sim_o2_pct": 34.0, "sim_pressure_atm": 0.558, "sim_gravity_g": 0.165},
        ).json()
        self.assertEqual(cmp_res["residual_gate"]["status_banner"], "NOT DIRECTLY COMPARABLE — RESIDUAL NOT CALCULATED")
        self.assertEqual(len(cmp_res["residual_gate"]["checks"]), 8)

        models_ep = self.client.get("/evidence-map/models?o2_pct=34&pressure_atm=0.558&gravity_g=0.165").json()
        self.assertEqual(models_ep["models_count"], 6)
        sens_ep = self.client.post(
            "/evidence-map/sensitivity",
            json={"o2_pct": 34.0, "pressure_atm": 0.558, "preset_id": "moon_base", "target_gravity_g": 0.165},
        ).json()
        self.assertEqual(sens_ep["oat_sensitivity"]["parameters_count"], 7)

        rep_json = self.client.post(
            "/evidence-map/report?format=json",
            json={"o2_pct": 34.0, "pressure_atm": 0.558, "preset_id": "moon_base", "target_gravity_g": 0.165},
        ).json()
        self.assertEqual(rep_json["report_schema"], "pyros-evidence-report-v3.0")
        rep_md = self.client.post(
            "/evidence-map/report?format=markdown",
            json={"o2_pct": 34.0, "pressure_atm": 0.558, "preset_id": "moon_base", "target_gravity_g": 0.165},
        ).text
        self.assertIn(rep_json["report_manifest_id"], rep_md)
        self.assertNotIn(": None —", rep_md)
        self.assertIn("https://psi.nasa.gov/", rep_md)
        rep_csv = self.client.post(
            "/evidence-map/report?format=csv",
            json={"o2_pct": 34.0, "pressure_atm": 0.558, "preset_id": "moon_base", "target_gravity_g": 0.165},
        ).text
        self.assertIn("NOT_REPORTED", rep_csv)


if __name__ == "__main__":
    unittest.main()
