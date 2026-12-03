"""Comprehensive unit and API integration tests for the Pyros Scientific Data Engine
and Oxygen & Pressure Evidence Map.
"""

from __future__ import annotations

import json
import unittest
from pathlib import Path

from fastapi.testclient import TestClient

from src.api import app
from src.data.evidence_map import (
    ATM_TO_KPA,
    ATM_TO_PSI,
    HABITAT_PRESETS,
    analyze_conditions,
    atm_to_kpa,
    atm_to_psi,
    build_evidence_points,
    compare_record_to_scenario,
    kpa_to_atm,
    kpa_to_psi,
    psi_to_atm,
    psi_to_kpa,
    synthesize_grounded_evidence_answer,
)
from src.data.psi_knowledge_base import PSIKnowledgeBase
from src.data.scientific_data_engine import get_scientific_data_engine


class TestScientificDataEngineAndEvidenceMap(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.engine = get_scientific_data_engine()
        cls.points = cls.engine.get_all_plottable_records()
        cls.client = TestClient(app)

    def test_unified_counts_and_hierarchy_separation(self) -> None:
        cov = self.engine.coverage_analytics
        self.assertEqual(cov["total_individual_runs"], 2055)
        self.assertEqual(cov["psi_csv_runs_count"], 2040)
        self.assertEqual(cov["ntrs_report_runs_count"], 15)
        self.assertEqual(cov["executed_test_matrix_conditions"], 49)
        self.assertEqual(cov["planned_test_matrix_conditions"], 3)
        self.assertEqual(cov["total_test_matrix_conditions"], 52)
        self.assertEqual(cov["kb_investigations_count"], 22)
        self.assertEqual(cov["total_investigations_indexed"], 24)
        self.assertEqual(cov["total_campaigns_indexed"], 8)
        self.assertEqual(len(self.points), 2055 + 49 + 3)

        runs = [p for p in self.points if p["record_kind"] == "experimental_run"]
        matrix = [p for p in self.points if p["record_kind"] == "test_matrix_condition"]
        planned = [p for p in self.points if p["record_kind"] == "planned_investigation"]
        self.assertEqual(len(runs), 2055)
        self.assertEqual(len(matrix), 49)
        self.assertEqual(len(planned), 3)
        self.assertEqual({p["acronym"] for p in planned}, {"LUCI", "FM2"})

    def test_missing_values_preserved_as_none_not_zero(self) -> None:
        cov = self.engine.coverage_analytics
        self.assertEqual(cov["runs_missing_pressure"], 193)
        self.assertEqual(cov["runs_missing_oxygen"], 10)
        self.assertEqual(cov["runs_missing_both_axes"], 1)

        runs = [p for p in self.points if p["record_kind"] == "experimental_run"]
        missing_p = [r for r in runs if r["pressure_atm"] is None]
        missing_o2 = [r for r in runs if r["oxygen_pct"] is None]
        missing_both = [r for r in runs if r["pressure_atm"] is None and r["oxygen_pct"] is None]
        self.assertEqual(len(missing_p), 193)
        self.assertEqual(len(missing_o2), 10)
        self.assertEqual(len(missing_both), 1)
        self.assertIn("SAFFIRE", missing_both[0]["acronym"].upper())
        self.assertIsNone(missing_both[0]["pressure_psi"])
        self.assertIsNone(missing_both[0]["pressure_kpa"])

        # Literal 0 burn_time_s in CFI-G no-ignition rows must stay 0.0, while blank rows stay None
        cfig_zero_burn = [
            r for r in runs if r.get("psi_id") == "PSI-159" and r.get("burn_time_s") == 0.0
        ]
        self.assertEqual(len(cfig_zero_burn), 57)
        self.assertEqual(cfig_zero_burn[0]["field_provenance"]["burn_time_s"], "Measured")

        unreported_burn = [r for r in runs if r.get("burn_time_s") is None]
        self.assertGreater(len(unreported_burn), 1000)
        self.assertEqual(unreported_burn[0]["field_provenance"]["burn_time_s"], "Not reported")

    def test_psi47_daft_overlap_handled_without_duplication(self) -> None:
        runs = [p for p in self.points if p["record_kind"] == "experimental_run"]
        psi47_runs = [r for r in runs if r.get("psi_id") == "PSI-47"]
        self.assertGreater(len(psi47_runs), 0)
        for run in psi47_runs:
            self.assertEqual(set(run["related_investigation_ids"]), {"daft", "daft2"})
            self.assertIn("combines DAFT and DAFT-2", run["overlap_note"])
        # Total run count must match CSV row count (2,055) with zero duplicated rows
        csv_row_numbers = [r["csv_row_number"] for r in runs]
        self.assertEqual(len(csv_row_numbers), len(set(csv_row_numbers)))

    def test_unit_conversions_and_high_pressure_support(self) -> None:
        self.assertAlmostEqual(psi_to_atm(ATM_TO_PSI), 1.0, places=5)
        self.assertAlmostEqual(atm_to_psi(psi_to_atm(8.2)), 8.2, places=5)
        self.assertAlmostEqual(kpa_to_atm(ATM_TO_KPA), 1.0, places=5)
        self.assertAlmostEqual(atm_to_kpa(kpa_to_atm(101.325)), 101.325, places=4)
        self.assertAlmostEqual(kpa_to_psi(psi_to_kpa(14.696)), 14.696, places=4)

        cov = self.engine.coverage_analytics
        self.assertEqual(cov["pressure_max_atm"], 5.0)
        high_p = analyze_conditions(self.points, o2_pct=21.0, pressure_atm=5.0, tolerance_o2=5.0, tolerance_atm=0.25)
        self.assertGreater(high_p["verdict"]["executed_in_box_count"], 0)
        self.assertGreater(high_p["verdict"]["exact_matches_count"], 0)

    def test_habitat_presets_and_five_tier_classification(self) -> None:
        # Moon Base (34% / 8.2 psi / 0.165g) -> 41 0g runs (28 CFI-G, 9 FLEX, 2 Flame Design, 2 Saffire IV-VI)
        moon = HABITAT_PRESETS["moon_base"]
        moon_res = analyze_conditions(
            self.points,
            o2_pct=moon["o2_pct"],
            pressure_atm=moon["pressure_atm"],
            preset_id="moon_base",
            target_gravity_g=0.165,
            target_material="PMMA",
        )
        self.assertEqual(moon_res["verdict"]["executed_in_box_count"], 41)
        self.assertEqual(moon_res["verdict"]["planned_in_box_count"], 2)
        self.assertEqual(moon_res["verdict"]["classification"], "Oxygen-pressure match only")
        self.assertTrue(moon_res["gap_analysis"]["is_partial_gravity_unsupported"])
        self.assertTrue(
            any("Gravity" in dim for dim in moon_res["gap_analysis"]["unsupported_parameters"])
        )

        # ISS (21% / 14.7 psi / 0.0g)
        iss = HABITAT_PRESETS["iss"]
        iss_res = analyze_conditions(
            self.points,
            o2_pct=iss["o2_pct"],
            pressure_atm=iss["pressure_atm"],
            preset_id="iss",
            target_gravity_g=0.0,
        )
        self.assertEqual(iss_res["verdict"]["executed_in_box_count"], 1111)
        self.assertGreater(iss_res["verdict"]["exact_matches_count"], 100)
        self.assertEqual(iss_res["verdict"]["classification"], "Direct match (multi-parameter)")

        # Spacesuit (100% / 4.3 psi / 0.165g) -> 0 executed in box, 0 O2-only, >=1 P-only, outside O2 hull
        suit = HABITAT_PRESETS["spacesuit"]
        suit_res = analyze_conditions(
            self.points,
            o2_pct=suit["o2_pct"],
            pressure_atm=suit["pressure_atm"],
            preset_id="spacesuit",
            target_gravity_g=0.165,
        )
        self.assertEqual(suit_res["verdict"]["executed_in_box_count"], 0)
        self.assertEqual(suit_res["verdict"]["o2_only_matches_count"], 0)
        self.assertGreater(suit_res["verdict"]["pressure_only_matches_count"], 0)
        self.assertEqual(suit_res["verdict"]["classification"], "No direct evidence")

        # Tight tolerance over LUCI planned point (0.165g region or synthetic filter) -> Planned investigation only
        planned_only_res = analyze_conditions(
            self.points,
            o2_pct=34.0,
            pressure_atm=0.558,
            tolerance_o2=0.25,
            tolerance_atm=0.01,
            gravity_filter="PARTIAL_LUNAR",
        )
        self.assertEqual(planned_only_res["verdict"]["executed_in_box_count"], 0)
        self.assertEqual(planned_only_res["verdict"]["planned_in_box_count"], 2)
        self.assertEqual(planned_only_res["verdict"]["classification"], "Planned investigation only")

    def test_multi_parameter_filters_and_record_comparison(self) -> None:
        saffire_ntrs = analyze_conditions(
            self.points,
            o2_pct=26.5,
            pressure_atm=0.71,
            tolerance_o2=20.0,
            tolerance_atm=0.5,
            source_filter="ntrs",
            campaign_filter="Saffire IV–VI",
        )
        self.assertEqual(saffire_ntrs["verdict"]["executed_in_box_count"], 8)
        sample = saffire_ntrs["matching_executed"][0]
        self.assertEqual(sample["source"], "ntrs")
        self.assertEqual(sample["validation_status"], "nasa_report_derived")
        self.assertIn("ntrs.nasa.gov/citations/20210011521", sample["source_url"])

        comp = compare_record_to_scenario(
            sample,
            target_o2=34.0,
            target_atm=0.558,
            target_gravity_g=0.165,
            target_material="PMMA",
            target_airflow_cm_s=10.0,
        )
        self.assertEqual(len(comp), 10)
        gravity_row = next(d for d in comp if d["dimension"] == "Gravity")
        self.assertEqual(gravity_row["status"], "mismatch")

        no_ignition = analyze_conditions(
            self.points,
            o2_pct=21.0,
            pressure_atm=1.0,
            tolerance_o2=30.0,
            tolerance_atm=1.0,
            outcome_filter="no ignition",
        )
        self.assertGreater(no_ignition["verdict"]["executed_in_box_count"], 0)
        for rec in no_ignition["matching_executed"]:
            self.assertEqual(rec["outcome"], "no ignition")

    def test_verified_source_urls_no_404_slugs(self) -> None:
        kb = PSIKnowledgeBase()
        for inv in kb.get_all():
            self.assertNotIn("psi.nasa.gov/investigations/", inv.psi_url)
            self.assertTrue(inv.psi_url.startswith("https://psi.nasa.gov/"))

        for pt in self.points:
            url = pt.get("source_url") or ""
            self.assertNotIn("psi.nasa.gov/investigations/", url)
            self.assertTrue(
                url.startswith("https://psi.nasa.gov/")
                or url.startswith("https://ntrs.nasa.gov/citations/")
                or url.startswith("https://www1.grc.nasa.gov/")
            )

    def test_custom_kb_build_evidence_points_compatibility(self) -> None:
        subset = PSIKnowledgeBase().get_all()[:3]
        custom = build_evidence_points(subset)
        self.assertTrue(len(custom) > 0)

    def test_grounded_synthesis_discloses_partial_g_gap(self) -> None:
        moon = HABITAT_PRESETS["moon_base"]
        analysis = analyze_conditions(
            self.points,
            moon["o2_pct"],
            moon["pressure_atm"],
            preset_id="moon_base",
            target_gravity_g=0.165,
        )
        ans = synthesize_grounded_evidence_answer("Does NASA have Lunar PMMA evidence?", analysis)
        self.assertIn("0.165g", ans["answer"])
        self.assertIn("LUCI", ans["answer"])
        self.assertIn("Oxygen-pressure match only", ans["verdict"])

    def test_api_endpoints_and_snapshot_parity(self) -> None:
        pts_resp = self.client.get("/evidence-map/points")
        self.assertEqual(pts_resp.status_code, 200)
        pts = pts_resp.json()
        self.assertEqual(pts["total_points"], 2107)
        self.assertEqual(pts["experimental_runs_count"], 2055)
        self.assertEqual(pts["test_matrix_conditions_count"], 49)
        self.assertEqual(pts["planned_points_count"], 3)
        self.assertEqual(pts["investigations_count"], 24)
        self.assertEqual(pts["kb_investigations_count"], 22)
        self.assertEqual(pts["campaigns_count"], 8)
        self.assertEqual(pts["data_source_status"], "live_scientific_data_engine")

        # High pressure (5.0 atm) must succeed without Pydantic 422 validation errors
        hp_resp = self.client.post(
            "/evidence-map/analyze",
            json={"o2_pct": 21.0, "pressure_atm": 5.0, "tolerance_o2": 5.0, "tolerance_atm": 0.2},
        )
        self.assertEqual(hp_resp.status_code, 200)
        self.assertGreater(hp_resp.json()["verdict"]["executed_in_box_count"], 0)

        ask_resp = self.client.post(
            "/evidence-map/ask",
            json={
                "o2_pct": 34.0,
                "pressure_atm": 0.558,
                "preset_id": "moon_base",
                "target_gravity_g": 0.165,
                "target_material": "PMMA",
                "question": "Is Lunar habitat flammability fully validated?",
            },
        )
        self.assertEqual(ask_resp.status_code, 200)
        ask_data = ask_resp.json()
        self.assertEqual(ask_data["verdict"], "Oxygen-pressure match only")
        self.assertIn("analysis", ask_data)

        # Verify exported frontend JSON snapshot matches API totals
        snapshot_path = (
            Path(__file__).resolve().parents[2]
            / "frontend"
            / "src"
            / "data"
            / "scientificEvidenceSnapshot.json"
        )
        self.assertTrue(snapshot_path.exists())
        snap = json.loads(snapshot_path.read_text(encoding="utf-8"))
        self.assertEqual(snap["total_points"], pts["total_points"])
        self.assertEqual(snap["experimental_runs_count"], pts["experimental_runs_count"])
        self.assertEqual(snap["investigations_count"], pts["investigations_count"])
        self.assertEqual(snap["coverage_analytics"]["csv_sha256"], pts["coverage_analytics"]["csv_sha256"])

    def test_canonical_reconciliation_physics_sensitivity_and_reports(self) -> None:
        # 1. Verify exact 6-bucket mutual exclusivity across every preset
        for preset_key, preset in HABITAT_PRESETS.items():
            res = analyze_conditions(
                self.points,
                preset["o2_pct"],
                preset["pressure_atm"],
                preset_id=preset_key,
                target_gravity_g=preset["gravity_g"],
                target_material=preset["default_material"],
            )
            rec = res["verdict"]["reconciliation"]
            self.assertEqual(rec["total_pool_runs"], 2055)
            summed = (
                rec["exact_matches_count"]
                + rec["close_matches_count"]
                + rec["o2_only_matches_count"]
                + rec["pressure_only_matches_count"]
                + rec["missing_both_axes_count"]
                + rec["outside_window_count"]
            )
            self.assertEqual(summed, 2055, f"Reconciliation mismatch for {preset_key}")
            self.assertEqual(rec["primary_sum_check"], 2055)
            self.assertEqual(rec["both_axes_runs_count"], 1853)
            self.assertEqual(rec["plottable_missing_pressure_count"], 192)
            self.assertEqual(rec["missing_pressure_runs_count"], 193)
            self.assertEqual(rec["plottable_missing_oxygen_count"], 9)
            self.assertEqual(rec["missing_oxygen_runs_count"], 10)
            self.assertEqual(rec["missing_both_axes_count"], 1)

            if preset_key == "moon_base":
                self.assertEqual(rec["exact_matches_count"], 0)
                self.assertEqual(rec["close_matches_count"], 41)
                self.assertEqual(rec["o2_only_matches_count"], 190)
                self.assertEqual(rec["o2_only_p_outside_count"] + rec["o2_only_p_missing_count"], 190)
                self.assertEqual(rec["pressure_only_matches_count"], 145)
                self.assertEqual(rec["p_only_o2_outside_count"] + rec["p_only_o2_missing_count"], 145)
                self.assertEqual(rec["outside_window_count"], 1678)

        # 2. Verify gravity & fuel field provenance keys exist
        sample_run = next(p for p in self.points if p["record_kind"] == "experimental_run")
        self.assertIn("gravity", sample_run["field_provenance"])
        self.assertIn("fuel", sample_run["field_provenance"])

        # 3. Verify physics_models, sensitivity excursions, and hypothetical proposals
        moon_res = analyze_conditions(
            self.points, 34.0, 0.558, preset_id="moon_base", target_gravity_g=0.165, target_material="PMMA"
        )
        self.assertEqual(len(moon_res["physics_models"]["models"]), 6)
        self.assertTrue(len(moon_res["parameter_sensitivity"]["excursion_alerts"]) >= 1)
        proposals = moon_res["gap_analysis"]["hypothetical_proposals"]
        self.assertGreater(len(proposals), 0)
        for prop in proposals:
            self.assertTrue(prop["is_hypothetical"])
            self.assertIn("HYPOTHETICAL", prop["proposal_badge"])

        # 4. Verify compare-simulation & reproducible report endpoints
        missing_p_run = next(
            p for p in self.points if p["record_kind"] == "experimental_run" and p["pressure_atm"] is None and p["oxygen_pct"] is not None
        )
        cmp_resp = self.client.post(
            "/evidence-map/compare-simulation",
            json={"record_id": missing_p_run["record_id"], "sim_o2_pct": 34.0, "sim_pressure_atm": 0.558, "sim_gravity_g": 0.165},
        )
        self.assertEqual(cmp_resp.status_code, 200)
        cmp_rows = cmp_resp.json()["rows"]
        o2_row = next(r for r in cmp_rows if "Oxygen Concentration" in r["parameter"])
        p_row = next(r for r in cmp_rows if "Total Atmospheric Pressure" in r["parameter"])
        obs_row = next(r for r in cmp_rows if "Combustion Response" in r["parameter"])
        self.assertTrue(o2_row["comparable"])
        self.assertFalse(p_row["comparable"])
        self.assertFalse(obs_row["comparable"])

        rep_resp = self.client.post(
            "/evidence-map/report",
            json={"o2_pct": 34.0, "pressure_atm": 0.558, "preset_id": "moon_base", "target_gravity_g": 0.165, "target_material": "PMMA"},
        )
        self.assertEqual(rep_resp.status_code, 200)
        rep = rep_resp.json()
        self.assertEqual(rep["reconciliation_summary"]["primary_sum_check"], 2055)
        self.assertIn("csv_sha256", rep)
        self.assertIn("generated_at_utc", rep)
        self.assertTrue(len(rep["source_citations"]) > 0)


if __name__ == "__main__":
    unittest.main()
