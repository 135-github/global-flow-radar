"""Unit tests for Global Flow Radar V7.0 CFTC COT Collector, Macro Regime Engine & Sealing."""

import copy
import json
import sys
import unittest
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import fetch_data as fd
import reliability as q
from collectors import cot_positioning as cot
from engines import macro_regime as mr


class TestCftcCotPositioning(unittest.TestCase):
    def _make_tff_rows(self, code, n=20, start=date(2026, 8, 4)):
        rows = []
        for i in range(n):
            d = (start + timedelta(days=7 * i)).isoformat() + "T00:00:00.000"
            rows.append({
                "cftc_contract_market_code": code,
                "report_date_as_yyyy_mm_dd": d,
                "open_interest_all": "1000000",
                "asset_mgr_positions_long": str(400000 + i * 5000),
                "asset_mgr_positions_short": "200000",
                "lev_money_positions_long": "150000",
                "lev_money_positions_short": str(250000 + i * 2000),
            })
        return rows

    def _make_dis_rows(self, code, n=20, start=date(2026, 8, 4)):
        rows = []
        for i in range(n):
            d = (start + timedelta(days=7 * i)).isoformat() + "T00:00:00.000"
            rows.append({
                "cftc_contract_market_code": code,
                "report_date_as_yyyy_mm_dd": d,
                "open_interest_all": "400000",
                "m_money_positions_long_all": str(120000 + i * 2000),
                "m_money_positions_short_all": "40000",
                "prod_merc_positions_long": "50000",
                "prod_merc_positions_short": "140000",
            })
        return rows

    def test_tff_and_disaggregated_parsing_math(self):
        tff_all = []
        for spec in cot.TFF_CONTRACTS:
            tff_all.extend(self._make_tff_rows(spec["code"]))
        dis_all = []
        for spec in cot.DIS_CONTRACTS:
            dis_all.extend(self._make_dis_rows(spec["code"]))

        def fake_get(url, **kw):
            return json.dumps(tff_all if "gpe5-46if" in url else dis_all)

        ref_dt = datetime(2026, 12, 21, 16, 0, tzinfo=timezone(timedelta(hours=8)))
        payload, meta = cot.collect_cftc_cot(collected_at=ref_dt, http_get=fake_get)
        self.assertEqual(payload["status"], "ok")
        self.assertEqual(payload["coverage"], {"ok": 8, "stale": 0, "missing": 0, "total": 8})
        self.assertEqual(meta["status"], "ok")

        by_id = {c["id"]: c for c in payload["contracts"]}
        # SPX primary is asset_mgr: last row = (400000 + 19*5000) - 200000 = +295000 -> +29.5% OI -> 100% 3Y pct
        self.assertEqual(by_id["SPX"]["latest"]["primary_net"], 295000)
        self.assertAlmostEqual(by_id["SPX"]["latest"]["net_oi_pct"], 29.5, places=2)
        self.assertEqual(by_id["SPX"]["latest"]["chg_1w"], 5000)
        self.assertEqual(by_id["SPX"]["latest"]["percentile_3y"], 100.0)
        self.assertEqual(by_id["SPX"]["latest"]["zone_label"], "3年极高分位 (≥85%)")

        # UST10Y primary is lev_money: last row = 150000 - (250000 + 19*2000) = -138000 -> -13.8% OI -> lowest (5.0%)
        self.assertEqual(by_id["UST10Y"]["latest"]["primary_net"], -138000)
        self.assertAlmostEqual(by_id["UST10Y"]["latest"]["net_oi_pct"], -13.8, places=2)
        self.assertEqual(by_id["UST10Y"]["latest"]["zone_level"], "low")

        # GOLD primary is m_money: last row = (120000 + 19*2000) - 40000 = +118000 / 400000 = +29.5% OI
        self.assertEqual(by_id["GOLD"]["latest"]["primary_net"], 118000)
        self.assertAlmostEqual(by_id["GOLD"]["latest"]["net_oi_pct"], 29.5, places=2)

    def test_preserves_prior_on_outage_or_date_regression(self):
        prev = {
            "contracts": [
                {"id": "GOLD", "as_of": "2026-12-16", "status": "ok", "rows": [["2026-12-16", 100000, -90000, 350000, 28.5]]}
            ]
        }

        def failing_get(url, **kw):
            raise RuntimeError("CFTC API down")

        payload, meta = cot.collect_cftc_cot(
            previous_cot=prev,
            collected_at=datetime(2026, 12, 21, 16, 0, tzinfo=timezone(timedelta(hours=8))),
            http_get=failing_get,
        )
        self.assertEqual(len(payload["contracts"]), 1)
        self.assertEqual(payload["contracts"][0]["id"], "GOLD")
        self.assertEqual(payload["contracts"][0]["status"], "stale")
        self.assertEqual(payload["status"], "partial")


class TestMacroRegimeEngine(unittest.TestCase):
    def test_quadrant_classification(self):
        self.assertEqual(mr.classify_quadrant(2.5, 2.0, 2.25, 1.5), "Q1")
        self.assertEqual(mr.classify_quadrant(2.0, 2.0, 2.25, 1.5), "Q2")
        self.assertEqual(mr.classify_quadrant(2.0, 1.0, 2.25, 1.5), "Q3")
        self.assertEqual(mr.classify_quadrant(2.5, 1.0, 2.25, 1.5), "Q4")

    def test_monthly_returns_isolates_unadjusted_split_jump(self):
        bars = [
            ["2023-04-28", 0.93, 0.94, 0.92, 0.93, 100],
            ["2023-05-31", 0.938, 0.94, 0.93, 0.938, 100],
            ["2023-06-30", 94.91, 95.0, 94.5, 94.91, 100],  # 100:1 reverse split jump
            ["2023-07-31", 95.86, 96.0, 95.0, 95.86, 100],
        ]
        rets = mr._monthly_returns(mr._month_end_closes(bars))
        self.assertIn("2023-05", rets)
        self.assertNotIn("2023-06", rets)  # split month strictly excluded
        self.assertIn("2023-07", rets)
        self.assertAlmostEqual(rets["2023-07"], 95.86 / 94.91 - 1.0, places=5)

    def test_build_regimes_requires_minimum_sample_months(self):
        macro = {
            "series": {
                "us_real_yields": {
                    "rows": [
                        ["2026-07-31", 2.0, 4.1, 2.1, 1.9],
                        ["2026-08-31", 2.1, 4.2, 2.1, 2.0],
                        ["2026-09-30", 2.2, 4.3, 2.1, 2.1],
                        ["2026-10-30", 2.3, 4.4, 2.1, 2.2],
                    ]
                }
            }
        }
        histories = {
            "SPY": {
                "bars": [
                    ["2026-06-30", 100, 100, 100, 100, 1],
                    ["2026-07-31", 102, 102, 102, 102, 1],
                    ["2026-08-31", 104, 104, 104, 104, 1],
                    ["2026-09-30", 106, 106, 106, 106, 1],
                    ["2026-10-30", 108, 108, 108, 108, 1],
                ]
            }
        }
        res = mr.build_macro_regimes(macro, histories)
        q2 = next(q for q in res["us"]["quadrants"] if q["id"] == "Q2")
        q1 = next(q for q in res["us"]["quadrants"] if q["id"] == "Q1")
        spy_q2 = next(a for a in q2["assets"] if a["id"] == "SPY")
        spy_q1 = next(a for a in q1["assets"] if a["id"] == "SPY")
        self.assertEqual(spy_q2["months"], 4)
        self.assertIsNotNone(spy_q2["ann_ret_pct"])
        self.assertEqual(spy_q2["win_rate_pct"], 100.0)
        self.assertIsNone(spy_q1["ann_ret_pct"])  # < 3 months -> None

    def test_positioning_sealing_and_batch_guard(self):
        latest = fd.load_json(fd.LATEST_PATH)
        history = fd.load_json(fd.HISTORY_PATH)
        analytics = fd.load_json(fd.ANALYTICS_PATH)
        macro = fd.load_json(fd.MACRO_PATH)
        positioning = fd.load_json(fd.POSITIONING_PATH)
        self.assertIsNotNone(positioning)
        q.check_snapshot(latest, history, analytics, macro=macro, positioning=positioning)

        bad_pos = copy.deepcopy(positioning)
        bad_pos["batch_id"] = "0000deadbeef0000"
        with self.assertRaisesRegex(ValueError, "Positioning snapshot batch mismatch"):
            q.check_snapshot(latest, history, analytics, macro=macro, positioning=bad_pos)

        with self.assertRaisesRegex(ValueError, "Invalid positioning snapshot"):
            q.stamp_positioning(latest, {"schema_version": 4})


if __name__ == "__main__":
    unittest.main()
