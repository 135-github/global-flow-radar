"""Unit tests for Global Flow Radar v3 data pipeline (pytest & unittest compatible)."""

import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import fetch_data as fd  # noqa: E402


class TestShareUnitNormalization(unittest.TestCase):
    def test_raw_shares_fen_to_yi(self):
        # 510300 raw SSE share count ~91,062,487,700 份 -> 910.625 亿份
        yi, anom = fd.normalize_shares_to_yi(91062487700, unit_hint="份")
        assert anom is None
        assert yi is not None
        assert abs(yi - 910.625) < 0.01

    def test_wan_fen_to_yi(self):
        yi, anom = fd.normalize_shares_to_yi(9106248.77, unit_hint="万份")
        assert anom is None
        assert yi is not None
        assert abs(yi - 910.625) < 0.01

    def test_yi_fen_passthrough(self):
        yi, anom = fd.normalize_shares_to_yi(910.62, unit_hint="亿份")
        assert anom is None
        assert yi == 910.62

    def test_out_of_bounds_flagged_as_anomaly(self):
        # 9,106,248.77 falsely declared as 亿份 must be rejected!
        yi, anom = fd.normalize_shares_to_yi(9106248.77, unit_hint="亿份")
        assert yi is None
        assert anom is not None and "超出合理区间" in anom

    def test_small_bond_etf_valid(self):
        # 511010 ~17,146,300 份 -> 0.171 亿份
        yi, anom = fd.normalize_shares_to_yi(17146300, unit_hint="份")
        assert anom is None
        assert yi is not None and 0.15 <= yi <= 0.20


class TestComputeThreeFactor(unittest.TestCase):
    def test_missing_returns_none(self):
        assert fd.compute_three_factor(1.2, None, -0.5) == (None, "数据不足", "missing")
        assert fd.compute_three_factor(None, 5.0, -0.5) == (None, "数据不足", "missing")

    def test_symmetry_and_clamping(self):
        s_in, lbl_in, lvl_in = fd.compute_three_factor(1.8, 8.0, -0.5)
        s_out, lbl_out, lvl_out = fd.compute_three_factor(1.8, -8.0, 0.5)
        assert s_in is not None and s_out is not None
        assert s_in > 50 and s_out < 50
        assert lvl_in == "high" and lvl_out == "low"
        assert "流入" in lbl_in and "流出" in lbl_out
        assert fd.compute_three_factor(99.0, 999.0, -5.0)[0] == 100
        assert fd.compute_three_factor(0.0, -999.0, 5.0)[0] == 0


class TestFieldLevelGlobalHealth(unittest.TestCase):
    def test_partial_module_prevents_ok_global_status(self):
        sources = {
            "cn_etf": {"status": "partial", "missing_fields": ["净申赎缺失(2/17只)"]},
            "bonds": {"status": "ok", "missing_fields": []},
            "global": {"status": "ok", "missing_fields": []},
            "southbound": {"status": "ok", "missing_fields": []},
        }
        status, summary, degraded = fd.compute_global_health(sources)
        assert status == "degraded"
        assert len(degraded) == 1
        assert "净申赎缺失" in summary

    def test_all_ok_returns_ok(self):
        sources = {
            "cn_etf": {"status": "ok", "missing_fields": []},
            "bonds": {"status": "ok", "missing_fields": []},
            "global": {"status": "ok", "missing_fields": []},
            "southbound": {"status": "ok", "missing_fields": []},
        }
        assert fd.compute_global_health(sources)[0] == "ok"


class TestMarketStateAndCompliance(unittest.TestCase):
    def test_no_directive_wording(self):
        for dd in (-28.0, -15.0, -7.0, -3.5, -0.4):
            lbl, _, desc = fd.build_market_state(dd, 50.0)
            for bad in ("建议", "黄金阶段", "定投窗", "止盈", "买入", "卖出", "抄底"):
                assert bad not in f"{lbl} {desc}"

    def test_bond_notes_no_hardcoded_155(self):
        notes = fd.build_bond_regime_notes(None, 4.86, 35, None)
        assert notes[0]["level"] == "missing"
        assert "1.55" not in notes[0]["note"]


class TestUpsertHistoryV3(unittest.TestCase):
    def test_purges_old_schema_and_keeps_null_flows(self):
        old_v2 = {"schema_version": 2, "is_demo_seed": False, "records": [{"date": "2025-01-01", "cn_etf_net_flow_yi": 99}]}
        res = fd.upsert_history(
            old_v2,
            bond_hist={"2026-12-11": {"cn_10y_yield": 1.517, "us_10y_yield": 4.861, "us_2y_yield": 4.35}},
            global_hist={"2026-12-11": {"etf_spy_close": 705.46}},
            etf_daily_flow={},
        )
        assert res["schema_version"] == 3
        assert len(res["records"]) == 1
        assert res["records"][0]["cn_etf_net_flow_yi"] is None
        assert res["records"][0]["us_2y_yield"] == 4.35

    def test_merges_real_etf_daily_flow(self):
        res = fd.upsert_history(
            None,
            bond_hist={"2026-12-11": {"cn_10y_yield": 1.517}},
            global_hist={"2026-12-11": {"etf_510300_close": 4.067}},
            etf_daily_flow={"2026-12-11": 18.45},
        )
        assert res["records"][0]["cn_etf_net_flow_yi"] == 18.45


class TestAnomaliesAndFacts(unittest.TestCase):
    def test_objective_facts_without_advice(self):
        etfs = [
            {"id": "510300", "name": "华泰柏瑞沪深300ETF", "category": "大盘宽基", "price": 4.067, "change_pct": -0.64, "volume_ratio": 2.3, "z_score_20d": -0.8, "shares_yi": 910.6, "share_diff_yi": 4.2, "net_flow_yi": 17.08},
        ]
        bonds = {"cn_curve": [{"tenor": "10Y", "yield": 1.517}], "us_curve": [{"tenor": "10Y", "yield": 4.861}], "spreads": {"us_cn_10y_bp": 334, "us_10y_2y_bp": 42}}
        gm = [
            {"id": "QQQ", "name": "QQQ", "region": "美股", "price": 637.19, "change_pct": 0.73, "volume_ratio": 1.1, "z_score_20d": 0.5, "drawdown_52w_pct": -15.75, "percentile_52w": 41.0},
            {"id": "GLD", "name": "GLD", "region": "商品", "price": 338.8, "change_pct": 0.2, "volume_ratio": 1.0, "z_score_20d": 0.2, "drawdown_52w_pct": -31.68, "percentile_52w": 9.0},
        ]
        anomalies, facts = fd.build_anomalies_and_facts(etfs, bonds, gm, {"as_of": "2026-12-11", "net_buy_yi_hkd": 42.5, "sum_5d_yi_hkd": 156.2})
        assert len(anomalies) == 1
        assert len(facts) >= 4
        for f in facts:
            for bad in ("建议", "推荐", "抄底", "应该买", "应该卖", "加仓", "减仓"):
                assert bad not in f


if __name__ == "__main__":
    unittest.main()
