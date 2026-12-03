"""Tests for the Oxygen & Pressure Evidence Map backend service and API endpoints."""

from __future__ import annotations

import unittest
from unittest.mock import MagicMock, patch
from fastapi.testclient import TestClient

from src.api import app
from src.data.evidence_map import (
    ATM_TO_PSI,
    HABITAT_PRESETS,
    analyze_conditions,
    build_evidence_points,
)
from src.data.psi_knowledge_base import PSIKnowledgeBase


class TestEvidenceMapLogic(unittest.TestCase):
    """Verify scientific integrity, counts, and verdicts for the Evidence Map."""

    def setUp(self) -> None:
        self.kb = PSIKnowledgeBase()
        self.points = build_evidence_points(self.kb.get_all())

    def test_point_extraction_integrity(self) -> None:
        self.assertEqual(len(self.points), 52)
        sources = {p["dataset_source"] for p in self.points}
        # Only verified datasets should exist — never uningested reports
        self.assertNotIn("Saffire IV-VI", sources)
        self.assertNotIn("SoFIE-GEL", sources)
        self.assertIn("FLEX", sources)
        self.assertIn("ACME CFI-G", sources)
        self.assertIn("ACME BRE", sources)
        self.assertIn("ACME/Flame Design", sources)

        planned = [p for p in self.points if p["is_planned_no_data"]]
        self.assertEqual({p["acronym"] for p in planned}, {"LUCI", "FM2"})
        for p in self.points:
            self.assertIsNone(p["per_run_outcome"])

    def test_iss_preset_verdict(self) -> None:
        iss = HABITAT_PRESETS["iss"]
        res = analyze_conditions(
            self.points,
            iss["o2_pct"],
            iss["pressure_atm"],
            preset_id="iss",
        )
        self.assertEqual(res["verdict"]["level"], "Strong Evidence")
        self.assertGreaterEqual(res["verdict"]["executed_in_box_count"], 30)
        self.assertGreaterEqual(res["verdict"]["solid_executed_in_box_count"], 8)

    def test_moon_base_preset_distinguishes_planned_vs_executed(self) -> None:
        moon = HABITAT_PRESETS["moon_base"]
        res = analyze_conditions(
            self.points,
            moon["o2_pct"],
            moon["pressure_atm"],
            preset_id="moon_base",
        )
        self.assertEqual(res["verdict"]["level"], "No Direct Evidence")
        self.assertEqual(res["verdict"]["executed_in_box_count"], 0)
        self.assertEqual(res["verdict"]["planned_in_box_count"], 2)
        self.assertEqual(
            {p["acronym"] for p in res["matching_planned"]},
            {"LUCI", "FM2"},
        )

    def test_test_std_and_spacesuit_and_thin_evidence(self) -> None:
        test_std = HABITAT_PRESETS["test_std"]
        res_std = analyze_conditions(
            self.points,
            test_std["o2_pct"],
            test_std["pressure_atm"],
            preset_id="test_std",
        )
        self.assertEqual(res_std["verdict"]["level"], "Thin Evidence")
        self.assertEqual(res_std["verdict"]["executed_in_box_count"], 0)
        self.assertTrue(res_std["verdict"]["has_nearby_proxy"])

        suit = HABITAT_PRESETS["spacesuit"]
        res_suit = analyze_conditions(
            self.points,
            suit["o2_pct"],
            suit["pressure_atm"],
            preset_id="spacesuit",
        )
        self.assertEqual(res_suit["verdict"]["level"], "No Direct Evidence")

        res_single = analyze_conditions(self.points, 30.0, round(14.7 / ATM_TO_PSI, 4))
        self.assertEqual(res_single["verdict"]["level"], "Thin Evidence")
        self.assertEqual(res_single["verdict"]["executed_in_box_count"], 1)

        res_moderate = analyze_conditions(self.points, 40.0, round(14.7 / ATM_TO_PSI, 4))
        self.assertEqual(res_moderate["verdict"]["level"], "Moderate Evidence")
        self.assertEqual(res_moderate["verdict"]["executed_in_box_count"], 2)
        self.assertEqual(res_moderate["verdict"]["solid_executed_in_box_count"], 0)

    def test_category_and_solid_filters(self) -> None:
        iss = HABITAT_PRESETS["iss"]
        res_supp = analyze_conditions(
            self.points,
            iss["o2_pct"],
            iss["pressure_atm"],
            category_filter="SUPPRESSION",
        )
        self.assertTrue(all(p["category"] == "SUPPRESSION" for p in res_supp["matching_executed"]))
        self.assertEqual({p["acronym"] for p in res_supp["matching_executed"]}, {"FLEX", "FLEX-2"})

        res_solid = analyze_conditions(
            self.points,
            iss["o2_pct"],
            iss["pressure_atm"],
            solid_only=True,
        )
        self.assertTrue(all(p["has_solid_material"] for p in res_solid["matching_executed"]))
        self.assertGreaterEqual(len(res_solid["matching_executed"]), 8)


class TestEvidenceMapEndpoints(unittest.TestCase):
    """Verify FastAPI routes for /evidence-map/*."""

    def setUp(self) -> None:
        self.client = TestClient(app)

    def test_get_points(self) -> None:
        resp = self.client.get("/evidence-map/points")
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(data["total_points"], 52)
        self.assertEqual(data["executed_points_count"], 49)
        self.assertEqual(data["planned_points_count"], 3)
        self.assertEqual(len(data["presets"]), 4)
        self.assertEqual(len(data["historical_incidents"]), 3)
        self.assertGreater(len(data["schema_limitations"]), 0)

    def test_post_analyze(self) -> None:
        resp = self.client.post(
            "/evidence-map/analyze",
            json={
                "o2_pct": 34.0,
                "pressure_atm": 0.558,
                "tolerance_o2": 5.0,
                "tolerance_atm": 0.15,
                "preset_id": "moon_base",
            },
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(data["verdict"]["level"], "No Direct Evidence")
        self.assertEqual(data["verdict"]["planned_in_box_count"], 2)

    def test_post_ask_grounded_fallback(self) -> None:
        resp = self.client.post(
            "/evidence-map/ask",
            json={
                "question": "Have solid materials been tested under 34% O2 and 8.2 psi?",
                "o2_pct": 34.0,
                "pressure_atm": 0.558,
                "preset_id": "moon_base",
            },
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertIn("answer", data)
        self.assertIn("sources", data)
        self.assertEqual(data["verdict"], "No Direct Evidence")
        self.assertNotIn("Saffire IV-VI", data["answer"])
        self.assertIn("LUCI", data["answer"])

    def test_post_ask_with_mocked_llm_and_rate_limit_fallback(self) -> None:
        from src.pipeline import reset_llm_cooldown
        reset_llm_cooldown()

        fake_pipeline = MagicMock()
        fake_msg = MagicMock()
        fake_msg.content = "Grounded LLM synthesis citing FLEX and BASS."
        fake_pipeline.llm.invoke.return_value = fake_msg

        with patch("src.api._pipeline", fake_pipeline):
            resp = self.client.post(
                "/evidence-map/ask",
                json={
                    "question": "What does NASA FLEX show at 21% O2?",
                    "o2_pct": 21.0,
                    "pressure_atm": 1.0,
                    "preset_id": "iss",
                },
            )
            self.assertEqual(resp.status_code, 200)
            data = resp.json()
            self.assertEqual(data["mode"], "llm_grounded")
            self.assertIn("FLEX", data["answer"])
            self.assertIn("flex", data["sources"])

        # Verify clean fallback when LLM hits 429 quota error
        fake_pipeline.llm.invoke.side_effect = RuntimeError("429 RESOURCE_EXHAUSTED GenerateRequestsPerDay")
        with patch("src.api._pipeline", fake_pipeline):
            resp_fb = self.client.post(
                "/evidence-map/ask",
                json={
                    "question": "Which experiments are closest to 34% O2 and 8.2 psi?",
                    "o2_pct": 34.0,
                    "pressure_atm": 0.558,
                    "preset_id": "moon_base",
                },
            )
            self.assertEqual(resp_fb.status_code, 200)
            fb_data = resp_fb.json()
            self.assertEqual(fb_data["mode"], "deterministic_grounded")
            self.assertIn("LUCI", fb_data["answer"])
        reset_llm_cooldown()


if __name__ == "__main__":
    unittest.main()
