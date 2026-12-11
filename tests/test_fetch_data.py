"""Unit tests for scripts/fetch_data.py (compatible with both pytest and unittest)."""

import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import fetch_data as fd  # noqa: E402


class TestComputeThreeFactor(unittest.TestCase):
    def test_missing_inputs_return_none_and_missing(self):
        assert fd.compute_three_factor(1.2, None, -0.5) == (None, "数据不足", "missing")
        assert fd.compute_three_factor(None, 5.0, -0.5) == (None, "数据不足", "missing")
        assert fd.compute_three_factor(1.2, 5.0, None) == (None, "数据不足", "missing")

    def test_anomaly_blocks_scoring(self):
        score, label, level = fd.compute_three_factor(2.0, 10.0, -0.5, anomaly="单日份额变动异常")
        assert score is None
        assert level == "missing"
        assert "异常" in label

    def test_symmetry_inflow_vs_outflow(self):
        s_in, lbl_in, lvl_in = fd.compute_three_factor(1.8, 8.0, -0.5)
        s_out, lbl_out, lvl_out = fd.compute_three_factor(1.8, -8.0, 0.5)
        assert s_in is not None and s_out is not None
        assert s_in > 50 and s_out < 50
        assert lvl_in == "high"
        assert lvl_out == "low"
        assert "流入" in lbl_in
        assert "流出" in lbl_out

    def test_neutral_range(self):
        score, label, level = fd.compute_three_factor(1.0, 0.1, 0.2)
        assert score is not None
        assert 25 <= score <= 60
        assert label == "中性"
        assert level == "neutral"

    def test_extreme_values_clamped_within_0_100(self):
        s_max, _, _ = fd.compute_three_factor(99.0, 999.0, -5.0)
        s_min, _, _ = fd.compute_three_factor(0.0, -999.0, 5.0)
        assert s_max == 100
        assert s_min == 0


class TestBuildMarketState(unittest.TestCase):
    def test_missing_and_anomaly(self):
        assert fd.build_market_state(None)[1] == "missing"
        assert fd.build_market_state(-12.0, anomaly="价格跳变")[1] == "missing"

    def test_all_symmetric_buckets(self):
        assert fd.build_market_state(-25.0)[1] == "low"
        assert fd.build_market_state(-14.0)[1] == "low"
        assert fd.build_market_state(-7.5)[1] == "neutral"
        assert fd.build_market_state(-3.0)[1] == "mid"
        assert fd.build_market_state(-0.5)[1] == "high"

    def test_no_directive_advice_wording(self):
        for dd in (-25.0, -14.0, -7.5, -3.0, -0.5):
            label, _, desc = fd.build_market_state(dd, 50.0)
            combined = f"{label} {desc}"
            for forbidden in ("建议", "黄金阶段", "定投窗", "止盈", "买入", "卖出", "抄底"):
                assert forbidden not in combined


class TestAnomalyGuard(unittest.TestCase):
    def test_normal_values_pass(self):
        assert fd.check_anomaly(change_pct=2.5, yield_change_bp=8.0, share_change_pct=3.0) is None

    def test_extreme_moves_flagged(self):
        assert fd.check_anomaly(change_pct=18.2) is not None
        assert fd.check_anomaly(yield_change_bp=-65.0) is not None
        assert fd.check_anomaly(share_change_pct=25.0) is not None


class TestGlobalHealthAndBondNotes(unittest.TestCase):
    def test_worst_of_all_status(self):
        sources_partial = {
            "cn_etf": {"status": "fallback"},
            "bonds": {"status": "missing"},
            "global": {"status": "ok"},
        }
        status, summary, degraded = fd.compute_global_health(sources_partial)
        assert status == "degraded"
        assert len(degraded) == 2
        assert "A股ETF资金流" in summary and "中美国债收益率" in summary

        sources_all_ok = {
            "cn_etf": {"status": "ok"},
            "bonds": {"status": "ok"},
            "global": {"status": "ok"},
        }
        assert fd.compute_global_health(sources_all_ok)[0] == "ok"

    def test_bond_notes_never_fabricate_default_155(self):
        notes = fd.build_bond_regime_notes(None, 4.8, 30, None)
        joined = " ".join(n["note"] + n["metric"] for n in notes)
        assert "1.55" not in joined
        assert notes[0]["level"] == "missing"
        assert notes[0]["metric"] == "—"


class TestUpsertHistory(unittest.TestCase):
    def test_legacy_v1_demo_history_is_purged(self):
        legacy_v1 = {
            "records": [
                {"date": "2026-11-24", "cn_etf_net_flow_yi": 12.4, "spy_close": 634.2},
            ]
        }
        res = fd.upsert_history(
            legacy_v1,
            bond_hist={"2026-12-11": {"us_10y_yield": 4.86}},
            global_hist={"2026-12-11": {"etf_spy_close": 705.46}},
            trade_date="2026-12-11",
            cn_etf_net_flow_yi=None,
        )
        assert res["schema_version"] == 2
        assert res["is_demo_seed"] is False
        assert len(res["records"]) == 1
        assert res["records"][0]["date"] == "2026-12-11"
        assert res["records"][0]["cn_etf_net_flow_yi"] is None

    def test_v2_real_history_preserved_and_merged(self):
        v2_prev = {
            "schema_version": 2,
            "is_demo_seed": False,
            "records": [
                {"date": "2026-12-10", "cn_etf_net_flow_yi": 8.5, "etf_spy_close": 702.0},
            ],
        }
        res = fd.upsert_history(
            v2_prev,
            bond_hist={"2026-12-11": {"cn_10y_yield": 1.52, "us_10y_yield": 4.86}},
            global_hist={"2026-12-11": {"etf_spy_close": 705.46}},
            trade_date="2026-12-11",
            cn_etf_net_flow_yi=14.2,
        )
        assert len(res["records"]) == 2
        assert res["records"][0]["cn_etf_net_flow_yi"] == 8.5
        assert res["records"][1]["cn_etf_net_flow_yi"] == 14.2
        assert res["records"][1]["cn_10y_yield"] == 1.52


if __name__ == "__main__":
    unittest.main()
