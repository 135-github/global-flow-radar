"""The mobile overview must match the full close/volume series."""
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from dashboard import opening_trend


class OpeningTest(unittest.TestCase):
    def test_extract(self):
        self.assertIsNone(opening_trend({}))
        bars = [["2025-01-03", 1, 1, 1, 1, 22],
                ["2026-06-01", 10, 10, 10, 10, 0],
                ["2026-12-01", 11, 11, 11, 11, None]]
        data = opening_trend({"000001": {"bars": bars, "volume_unit": "shares"}})
        self.assertEqual(data["rows"], [["2026-06-01", 10, 10, 0], ["2026-12-01", 11, 11, None]])
        self.assertEqual(data["unit"], "shares")

    def test_published_history(self):
        data = ROOT / "docs" / "data"
        history = json.loads((data / "history/000001.json").read_text(encoding="utf-8"))
        actual = opening_trend({"000001": history})
        last = history["bars"][-1]
        self.assertEqual(actual["rows"][-1], [last[0], last[1], last[4], last[5]])
        self.assertLessEqual(len(actual["rows"]), 186)
        latest = json.loads((data / "latest.json").read_text(encoding="utf-8"))
        if latest["dashboard"].get("trend"):
            self.assertEqual(actual, latest["dashboard"]["trend"])
