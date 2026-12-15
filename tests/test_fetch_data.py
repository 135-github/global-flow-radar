"""Unit tests for Global Flow Radar v4 data pipeline (pytest & unittest compatible)."""

import sys
import unittest
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import fetch_data as fd  # noqa: E402


def _make_bars(n: int = 300, start_px: float = 100.0, step: float = 0.1, vol: int = 1000000):
    base = date(2025, 1, 2)
    bars = []
    for i in range(n):
        d = (base + timedelta(days=i)).isoformat()
        c = round(start_px + i * step, 3)
        bars.append([d, c, round(c * 1.01, 3), round(c * 0.99, 3), c, vol])
    return bars


class TestShareUnitNormalization(unittest.TestCase):
    def test_raw_shares_fen_to_yi(self):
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
        yi, anom = fd.normalize_shares_to_yi(9106248.77, unit_hint="亿份")
        assert yi is None
        assert anom is not None and "超出合理区间" in anom

    def test_small_bond_etf_valid(self):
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


class TestFiveFactorTemperatureV4(unittest.TestCase):
    def test_short_series_returns_none(self):
        assert fd.compute_5factor_temperature_from_bars("510300", "沪深300", _make_bars(40)) is None

    def test_rising_trend_high_temperature_with_volume(self):
        bars = _make_bars(300, start_px=100.0, step=0.25, vol=1000000)
        bars[-1][5] = 2000000  # 2x volume spike
        res = fd.compute_5factor_temperature_from_bars("510300", "A 股核心", bars, has_volume=True)
        assert res is not None
        assert 75.0 <= res["score"] <= 100.0
        assert len(res["factors"]) == 5
        assert abs(sum(f["weight_pct"] for f in res["factors"]) - 100.0) <= 0.2
        assert len(res["history"]) == 240  # 300 - 60 warmup
        for bad in ("建议", "买入", "卖出", "抄底", "婴儿底", "钻石底", "地球顶"):
            assert bad not in res["zone_label"]

    def test_no_volume_redistributes_weights_to_100(self):
        bars = _make_bars(300, start_px=200.0, step=-0.25, vol=0)
        res = fd.compute_5factor_temperature_from_bars("HSI", "港股大盘", bars, has_volume=False)
        assert res is not None
        assert 0.0 <= res["score"] <= 25.0
        assert len(res["factors"]) == 4
        assert abs(sum(f["weight_pct"] for f in res["factors"]) - 100.0) <= 0.2

    def test_zone_labels_strictly_neutral(self):
        for sc in (None, 5.0, 30.0, 52.0, 72.0, 91.0):
            lbl, _ = fd.classify_temperature_zone(sc)
            for bad in ("建议", "买入", "卖出", "抄底", "婴儿底", "钻石底", "地球顶", "推荐"):
                assert bad not in lbl


class TestMultiWindowETFFlowsV4(unittest.TestCase):
    def test_empty_flows(self):
        w = fd.compute_etf_multi_window_flows([])
        assert w == {"d1": None, "d5": None, "d10": None, "d20": None, "d60": None, "streak": 0}

    def test_sums_and_streaks(self):
        flows = [(f"2026-01-{i+1:02d}", -1.0 if i < 15 else 2.5) for i in range(22)]
        w = fd.compute_etf_multi_window_flows(flows)
        assert w["d1"] == 2.5
        assert w["d5"] == 12.5
        assert w["d10"] == round(7 * 2.5 + 3 * (-1.0), 2)
        assert w["d20"] == round(7 * 2.5 + 13 * (-1.0), 2)
        assert w["d60"] is None  # only 22 days available
        assert w["streak"] == 7  # 7 consecutive positive days

    def test_negative_streak(self):
        flows = [("2026-01-01", 5.0), ("2026-01-02", -2.0), ("2026-01-03", -3.0), ("2026-01-04", -1.5)]
        w = fd.compute_etf_multi_window_flows(flows)
        assert w["streak"] == -3
        assert w["d5"] is None


class TestShareFreshnessAndFrozen(unittest.TestCase):
    def test_days_between_dates(self):
        assert fd.days_between_dates("2026-12-10", "2026-12-15") == 5
        assert fd.days_between_dates("2026-06-25", "2026-12-10") > 160
        assert fd.days_between_dates(None, "2026-12-10") is None

    def test_frozen_shares_detection(self):
        assert fd.compute_shares_frozen_days([]) == 0
        assert fd.compute_shares_frozen_days([10.0, 10.1, 10.2]) == 0
        assert fd.compute_shares_frozen_days([94.6, 96.846, 96.846, 96.846, 96.846]) == 3


class TestEquityBondRatiosV4(unittest.TestCase):
    def test_ratio_percentile_and_normalized_series(self):
        eq_bars = _make_bars(280, start_px=4.0, step=0.01, vol=500000)
        bd_bars = _make_bars(280, start_px=100.0, step=0.0, vol=100000)
        res = fd.compute_equity_bond_ratios({"510300": {"bars": eq_bars}, "511010": {"bars": bd_bars}})
        assert len(res) == 1
        item = res[0]
        assert item["id"] == "CN_BROAD"
        assert item["percentile_3y"] == 100.0
        assert len(item["series_1y"]) == 252
        assert item["series_1y"][0][1] == 100.0
        assert item["series_1y"][0][2] == 100.0
        assert item["eq_1y_ret_pct"] > 0
        assert item["bd_1y_ret_pct"] == 0.0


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


class TestUpsertHistoryV4(unittest.TestCase):
    def test_purges_old_v2_schema_and_keeps_null_flows(self):
        old_v2 = {"schema_version": 2, "is_demo_seed": False, "records": [{"date": "2025-01-01", "cn_etf_net_flow_yi": 99}]}
        res = fd.upsert_history(
            old_v2,
            bond_hist={"2026-12-11": {"cn_10y_yield": 1.517, "us_10y_yield": 4.861, "us_2y_yield": 4.35}},
            global_hist={"2026-12-11": {"etf_spy_close": 705.46}},
            etf_daily_flow={},
        )
        assert res["schema_version"] == 4
        assert len(res["records"]) == 1
        assert res["records"][0]["cn_etf_net_flow_yi"] is None
        assert res["records"][0]["us_2y_yield"] == 4.35

    def test_preserves_v3_history_and_upgrades_to_v4(self):
        prev_v3 = {
            "schema_version": 3,
            "is_demo_seed": False,
            "records": [{"date": "2026-12-10", "cn_10y_yield": 1.52, "cn_etf_net_flow_yi": -12.3}],
        }
        res = fd.upsert_history(
            prev_v3,
            bond_hist={"2026-12-11": {"cn_10y_yield": 1.517}},
            global_hist={"2026-12-11": {"etf_510300_close": 4.067}},
            etf_daily_flow={"2026-12-11": 18.45},
        )
        assert res["schema_version"] == 4
        assert len(res["records"]) == 2
        assert res["records"][0]["cn_etf_net_flow_yi"] == -12.3
        assert res["records"][1]["cn_etf_net_flow_yi"] == 18.45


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
        temps = {
            "CN": {"score": 48.2, "zone_label": "中性温度区 (40–65)"},
            "US": {"score": 71.5, "zone_label": "偏高温度区 (65–80)"},
        }
        anomalies, facts = fd.build_anomalies_and_facts(etfs, bonds, gm, {"as_of": "2026-12-11", "net_buy_yi_hkd": 42.5, "sum_5d_yi_hkd": 156.2}, temps)
        assert len(anomalies) == 1
        assert len(facts) >= 4
        for f in facts:
            for bad in ("建议", "推荐", "抄底", "应该买", "应该卖", "加仓", "减仓", "婴儿底", "钻石底", "地球顶"):
                assert bad not in f


class TestSplitSlimAnalytics(unittest.TestCase):
    def test_strips_heavy_series_and_preserves_in_analytics(self):
        temps = {
            "CN": {"score": 52.1, "zone_label": "中性区", "history": [["2026-12-10", 50.0, 4.0], ["2026-12-11", 52.1, 4.1]]},
            "US": {"score": 68.4, "zone_label": "偏高区", "history": [["2026-12-11", 68.4, 700.0]]},
        }
        ratios = [
            {"id": "CN_BROAD", "name": "沪深300/5Y国债", "current_ratio": 0.04, "series_1y": [["2026-12-11", 105.0, 101.0, 0.04]]},
        ]
        slim_t, slim_r, analytics = fd.split_slim_analytics(temps, ratios, schema_version=4, updated_at="2026-12-15T19:00:00+08:00")
        assert "history" not in slim_t["CN"] and slim_t["CN"]["score"] == 52.1
        assert "series_1y" not in slim_r[0] and slim_r[0]["id"] == "CN_BROAD"
        assert analytics["schema_version"] == 4
        assert len(analytics["temperature_histories"]["CN"]) == 2
        assert len(analytics["equity_bond_series"]["CN_BROAD"]) == 1
        # Original dicts should remain unmodified
        assert "history" in temps["CN"] and "series_1y" in ratios[0]


class TestA4NavAndA5VolumeAndA7Fallback(unittest.TestCase):
    def test_valuation_price_prefers_exact_nav(self):
        px, method = fd.resolve_etf_valuation_price(
            "2026-12-15",
            {"2026-12-15": 4.0666, "2026-12-14": 4.0736},
            {"2026-12-15": 4.065},
        )
        assert px == 4.0666 and method == "按当日单位净值(NAV)"

    def test_valuation_price_guards_high_qdii_premium(self):
        # 513100 QDII T+1 lag: close 2.09 vs T-1 NAV 1.7334 (+20.6% premium) -> use recent NAV
        px, method = fd.resolve_etf_valuation_price(
            "2026-12-15",
            {"2026-12-14": 1.7334},
            {"2026-12-15": 2.09},
        )
        assert px == 1.7334 and "近期单位净值" in (method or "")

    def test_valuation_price_uses_close_when_premium_small(self):
        # 510300 T-day NAV not out yet, close 4.065 vs T-1 NAV 4.0736 (-0.2% diff) -> use close
        px, method = fd.resolve_etf_valuation_price(
            "2026-12-15",
            {"2026-12-14": 4.0736},
            {"2026-12-15": 4.065},
        )
        assert px == 4.065 and "收盘价" in (method or "")

    def test_eastmoney_nav_pagination_warm_vs_cold(self):
        import json

        calls = []

        def fake_get(url, **_kw):
            calls.append(url)
            if "pageIndex=1" in url:
                rows = [{"FSRQ": f"2026-12-{20 - i:02d}", "DWJZ": "4.1000"} for i in range(20)]
            else:
                rows = [{"FSRQ": f"2026-11-{20 - i:02d}", "DWJZ": "4.0500"} for i in range(20)]
            return json.dumps({"Data": {"LSJZList": rows}})

        # Cold cache stops at page 2 once oldest_needed=2026-11-10 is covered
        cache = {}
        _, cnt = fd.fetch_eastmoney_etf_nav_history(["510300"], cache, oldest_needed_by_code={"510300": "2026-11-10"}, max_pages_cold=8, http_get=fake_get)
        assert cnt == 1 and len(calls) == 2 and cache["2026-12-20"]["510300"] == 4.1

        # Warm cache (>= 60 dates) fetches strictly page 1
        calls.clear()
        warm = {f"2026-{(i // 28) + 1:02d}-{(i % 28) + 1:02d}": {"510300": 4.0} for i in range(65)}
        fd.fetch_eastmoney_etf_nav_history(["510300"], warm, max_pages_cold=8, http_get=fake_get)
        assert len(calls) == 1

    def test_tencent_fqkline_field_mapping_and_vol_mult(self):
        import json
        from datetime import datetime

        def fake_get(url, **_kw):
            # Tencent order: [date, OPEN, CLOSE, HIGH, LOW, VOL_HANDS]
            if "2026-01-01" in url:
                return json.dumps({"data": {"sh510300": {"qfqday": [["2026-12-15", "4.050", "4.065", "4.080", "4.048", "1234.0"]]}}})
            return json.dumps({"data": {"sh510300": {"qfqday": []}}})

        bars = fd.fetch_tencent_fqkline_daily("sh510300", years=2, vol_mult=100.0, now_dt=datetime(2026, 12, 15), http_get=fake_get)
        assert bars == [["2026-12-15", 4.05, 4.08, 4.048, 4.065, 123400]]

    def test_uniform_volume_supplement_coverage_guard(self):
        bars = [["2026-12-10", 1, 2, 1, 2, 100], ["2026-12-11", 1, 2, 1, 2, 200], ["2026-12-12", 1, 2, 1, 2, 0]]
        # Low coverage (1/3 < 0.70) must refuse to mix units
        out_low, ok_low = fd.apply_uniform_volume_supplement(bars, {"2026-12-12": 999999}, min_coverage_ratio=0.70)
        assert not ok_low and out_low == bars
        # High coverage (3/3 >= 0.70) replaces entire column uniformly
        out_hi, ok_hi = fd.apply_uniform_volume_supplement(bars, {"2026-12-10": 5000, "2026-12-11": 6000, "2026-12-12": 7000})
        assert ok_hi and [b[5] for b in out_hi] == [5000, 6000, 7000]

    def test_fallback_order_and_disk_cache(self):
        import json
        import tempfile

        sample = _make_bars(5, 100.0)
        boom = lambda *_a, **_kw: (_ for _ in ()).throw(RuntimeError("down"))

        # yfinance & direct fail -> Tencent succeeds
        bars, src, used_fb, is_cached = fd.fetch_daily_bars_with_fallback(
            symbol_id="SPY", yf_symbol="SPY", qt_kline="usSPY.AM",
            yf_fn=boom, yf_direct_fn=boom, qt_fn=lambda *_a, **_kw: sample,
        )
        assert len(bars) == 5 and "腾讯" in src and used_fb and not is_cached

        # All live fail -> disk cache preserves stale history transparently
        with tempfile.TemporaryDirectory() as td:
            p = Path(td)
            (p / "SPY.json").write_text(json.dumps({"bars": sample}), encoding="utf-8")
            bars2, src2, used_fb2, is_cached2 = fd.fetch_daily_bars_with_fallback(
                symbol_id="SPY", yf_symbol="SPY", qt_kline="usSPY.AM", fred_id="X", em_secid="107.SPY",
                hist_dir=p, yf_fn=boom, yf_direct_fn=boom, qt_fn=boom, fred_fn=boom, em_fn=boom,
            )
            assert len(bars2) == 5 and "缓存" in src2 and used_fb2 and is_cached2

    def test_szse_direct_shares_paginates_and_cleans_misstamped_t_day(self):
        import json
        from datetime import datetime

        # Simulate mis-stamped Eastmoney T-1 value written onto 2026-12-15
        cache = {"2026-12-15": {"159915": 627.475}}

        def fake_get(url, **_kw):
            assert "jjlb=ETF" in url and "txtDm=159915" in url
            if "PAGENO=1" in url:
                rows = [
                    {"size_date": "2026-12-14", "fund_code": "159915", "current_size": "6,274,745.49"},
                    {"size_date": "2026-12-11", "fund_code": "159915", "current_size": "6,250,000.00"},
                ]
                return json.dumps([{"metadata": {"pagecount": 1}, "data": rows}])
            return json.dumps([{"metadata": {"pagecount": 1}, "data": []}])

        out, cnt = fd.fetch_szse_direct_etf_shares(["159915"], cache, now_dt=datetime(2026, 12, 15), http_get=fake_get)
        assert cnt == 1
        assert abs(out["2026-12-14"]["159915"] - 627.4745) < 0.001
        assert abs(out["2026-12-11"]["159915"] - 625.0) < 0.001
        assert "159915" not in out.get("2026-12-15", {}), "Mis-stamped T-1 snapshot on T should be removed"

    def test_load_effective_global_tickers_merges_custom(self):
        import json
        import tempfile

        with tempfile.TemporaryDirectory() as td:
            cfg = Path(td) / "custom_symbols.json"
            cfg.write_text(json.dumps({"global_tickers": [{"id": "600519", "symbol": "600519.SS", "name": "贵州茅台", "region": "A股", "market": "CN"}, {"id": "SPY", "symbol": "SPY"}]}), encoding="utf-8")
            merged = fd.load_effective_global_tickers(cfg)
            assert len(merged) == len(fd.GLOBAL_TICKERS) + 1
            mt = next(x for x in merged if x["id"] == "600519")
            assert mt["is_custom"] is True and mt["name"] == "贵州茅台"


class TestDataQuality43(unittest.TestCase):
    def test_flow_tail_uses_sessions_and_stops_at_first_hole(self):
        sessions = ["2026-12-10", "2026-12-11", "2026-12-14", "2026-12-15"]
        history = [(d, 1.0) for d in sessions[1:]]
        assert fd.contiguous_flows(history, sessions, sessions[-1]) == history
        assert fd.contiguous_flows(history[::2], sessions, sessions[-1]) == history[-1:]
        assert fd.contiguous_flows(history[:-1], sessions, sessions[-1]) == []

    def test_broad_total_and_conflicting_dates(self):
        rows = [dict(code=c, net_flow_yi=1.0, flow_as_of="2026-12-14") for c in fd.BROAD_CODES]
        rows.append(dict(code="518880", net_flow_yi=80.0))
        def total():
            return fd.compute_overview(rows, {}, [], None)["cn_etf_total_net_flow_yi"]
        assert total() == 8.0
        rows[0]["flow_as_of"] = "2026-12-15"
        assert total() is None
        rows.pop(0)
        assert total() is None

    def test_volume_scale_audit(self):
        series = {"bars": _make_bars(25)}
        assert fd.isolate_volume(series) is None
        series["bars"][-1][5] = 2000000000
        assert fd.isolate_volume(series)["raw"] == 2000000000
        assert series["bars"][-1][5] is None
        assert fd.isolate_volume(series)["raw"] == 2000000000

    def test_backfill_two_pages_and_invalid_rows(self):
        import json
        from datetime import datetime
        calls = []
        def fake(url, **kwargs):
            calls.append(url)
            d = "2026-12-14" if "PAGENO=1&" in url else "2026-12-11"
            row = dict(size_date=d, fund_code="159915", current_size="10,000")
            return json.dumps([dict(metadata=dict(pagecount="2"), data=[
                row, dict(row, size_date="2026-13-90"), dict(row, fund_code="159919")])])
        values, count = fd.fetch_szse_direct_etf_shares(
            ["159915"], {}, now_dt=datetime(2026, 12, 15), http_get=fake)
        assert len(calls) == 2 and count == 1
        assert values == {d: {"159915": 1.0} for d in ["2026-12-14", "2026-12-11"]}

    def test_custom_symbol_defaults_and_collisions(self):
        from unittest.mock import patch
        config = {"global_tickers": [{"id": sid, "symbol": sym} for sid, sym in (
            ("600519", "600519.SS"), ("0700", "0700.HK"), ("ABC", "ABC"),
            ("510310", "510310.SS"), ("../bad", "ABC"))]}
        with patch.object(fd, "load_json", return_value=config):
            result = {t["id"]: t["qt"] for t in fd.load_effective_global_tickers() if t.get("is_custom")}
        assert result == {"600519": "sh600519", "0700": "hk00700", "ABC": "usABC"}

    def test_repaired_history_restores_windows_and_status(self):
        from unittest.mock import patch
        dates = [(date(2026, 1, 1) + timedelta(days=i)).isoformat() for i in range(70)]
        shares = {d: {e["code"]: 100.0 + i * 0.1 for e in fd.CORE_CN_ETFS}
                  for i, d in enumerate(dates)}
        bars = [[d, 2, 2, 2, 2, 1000] for d in dates]
        with patch.object(fd, "load_json", return_value={"bars": bars}), patch.object(fd, "is_stale_date", return_value=False):
            missing = shares[dates[-2]].pop("159919")
            rows, source, totals, _ = fd.fetch_cn_etfs_live(shares, {}, cache_only=True)
            assert source["status"] == "partial" and totals[dates[-1]] is None
            row = next(r for r in rows if r["code"] == "159919")
            assert row["flow_5d_yi"] is None and row["net_flow_yi"] is None
            shares[dates[-2]]["159919"] = missing
            rows, source, totals, _ = fd.fetch_cn_etfs_live(shares, {}, cache_only=True)
            assert source["status"] == "ok" and source["flow_count"] == 17
            assert totals[dates[-1]] == 1.6 and all(r["flow_60d_yi"] == 12 for r in rows)

    def test_migration_does_not_reuse_legacy_total(self):
        prev = {"schema_version": 4, "records": [dict(date="2026-12-10", cn_10y_yield=1.5, cn_etf_net_flow_yi=10)]}
        row = fd.upsert_history(prev, {}, {}, {}, rebuild_basket=True)["records"][0]
        assert row["cn_etf_net_flow_yi"] is None and row["cn_10y_yield"] == 1.5


if __name__ == "__main__":
    unittest.main()
