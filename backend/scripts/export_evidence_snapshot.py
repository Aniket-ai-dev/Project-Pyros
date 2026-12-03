"""Export the Pyros Scientific Data Engine snapshot for frontend SSR/offline parity.

Generates ``frontend/src/data/scientificEvidenceSnapshot.json`` directly from
the same Python payload served by ``GET /evidence-map/points``, guaranteeing
zero-mismatch telemetry between the live backend and static/offline frontend.

Usage:
    cd backend
    python -m scripts.export_evidence_snapshot
"""

from __future__ import annotations

import asyncio
import json
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
REPO_ROOT = BACKEND_DIR.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from src.api import get_evidence_map_points  # noqa: E402


async def export_snapshot(output_path: Path | None = None) -> Path:
    payload = await get_evidence_map_points()
    payload["data_source_status"] = "offline_snapshot"

    dest = output_path or (REPO_ROOT / "frontend" / "src" / "data" / "scientificEvidenceSnapshot.json")
    dest.parent.mkdir(parents=True, exist_ok=True)
    # Compact JSON keeps Next.js webpack imports and client hydration fast
    dest.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    return dest


def main() -> None:
    dest = asyncio.run(export_snapshot())
    data = json.loads(dest.read_text(encoding="utf-8"))
    size_kb = dest.stat().st_size / 1024.0
    print(f"Exported snapshot to {dest} ({size_kb:.1f} KB)")
    print(
        f"Counts -> total_points={data['total_points']}, "
        f"experimental_runs={data['experimental_runs_count']}, "
        f"matrix_conditions={data['test_matrix_conditions_count']}, "
        f"planned={data['planned_points_count']}, "
        f"investigations={data['investigations_count']} (KB={data['kb_investigations_count']}), "
        f"campaigns={data['campaigns_count']}"
    )


if __name__ == "__main__":
    main()
