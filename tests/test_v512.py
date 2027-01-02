import json
import sys
import tempfile
import unittest
from datetime import datetime
from pathlib import Path
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import fetch_data as fd
import ohlcv_providers as providers
import reliability as q
from sessions import OVERNIGHT, closed_through

DAY = "2026-12-18"
PREV = "2026-12-17"
META = {"code": "159915", "exchange": "SZSE", "qt": "sz159915"}


def bar(day=DAY, px=2.352):
    return [day, px, px, px, px, 100]


class TestETFReference(unittest.TestCase):
    def test_backup_notice_must_not_hide_delayed_bars(self):
        sources = {"cn_etf": {"status": "fallback", "missing_fields": []},
                   "global": {"status": "ok", "missing_fields": []}}
        self.assertIn("备用来源", fd.compute_global_health(sources)[1])
        sources["global"] = {"status": "partial", "missing_fields": ["日线延迟 DXY"]}
        self.assertIn("日线延迟 DXY", fd.compute_global_health(sources)[1])

    def test_plain_chinese_fallback_and_cached_macro_summary(self):
        sources = {
            "cn_etf": {"status": "fallback", "missing_fields": []},
            "global": {"status": "fallback", "missing_fields": []},
            "bonds": {"status": "ok", "missing_fields": []},
            "macro": {"status": "stale", "missing_fields": ["沿用缓存/滞后(1项)"]},
        }
        status, summary, degraded = fd.compute_global_health(sources)
        self.assertEqual(status, "degraded")
        self.assertIn("备用来源", summary)
        self.assertIn("核心收盘与申赎完整", summary)
        self.assertTrue(all("(fallback)" not in item for item in degraded))
        self.assertTrue(any("已用备用源" in item for item in degraded))

    def check(self, source, qt=(), em=(), sina=()):
        with patch.object(fd, "fetch_tencent_fqkline_daily", return_value=qt) as t, \
             patch.object(fd, "fetch_eastmoney_daily", return_value=em) as e, \
             patch.object(fd, "fetch_sina_etf_closes", return_value=sina) as s:
            result = fd.crosscheck_etf_close(META, bar(), source, DAY)
        return result, (t, e, s)

    def test_tencent_and_eastmoney_can_verify_each_other(self):
        out, (t, e, s) = self.check("腾讯行情 (fqkline)", em=[bar()])
        self.assertEqual((out["state"], out["secondary"]), ("matched", "东方财富日线"))
        self.assertEqual(e.call_args.args, ("0.159915",))
        t.assert_not_called()
        s.assert_not_called()
        out, (t, e, _) = self.check("东方财富 (push2his)", qt=[bar()])
        self.assertEqual((out["state"], out["secondary"]), ("matched", "腾讯日线"))
        e.assert_not_called()

    def test_late_and_future_references_continue_to_another_channel(self):
        out, _ = self.check("Yahoo Direct v8", qt=[bar(PREV), bar("2026-12-21")],
                            em=[bar(PREV)], sina=[bar()])
        self.assertEqual((out["state"], out["secondary"]), ("matched", "新浪日线"))
        out, _ = self.check("腾讯行情", em=[bar(PREV)], sina=[bar("2026-12-21")])
        self.assertEqual((out["state"], out["ref_day"]), ("different_day", PREV))

    def test_timeout_and_no_result(self):
        with patch.object(fd, "fetch_eastmoney_daily", side_effect=TimeoutError()), \
             patch.object(fd, "fetch_sina_etf_closes", return_value=[bar()]):
            check = fd.crosscheck_etf_close(META, bar(), "腾讯行情", DAY)
        self.assertEqual(check["state"], "matched")
        self.assertEqual(self.check("腾讯行情")[0]["state"], "single")

    def test_same_provider_and_cached_values_do_not_count(self):
        out = q.compare_close(bar(), "Yahoo Finance", [bar()], "Yahoo Direct v8")
        self.assertEqual(out["state"], "single")
        out, calls = self.check("本地历史缓存(降级)", qt=[bar()], em=[bar()])
        self.assertEqual(out["state"], "single")
        self.assertFalse(any(call.called for call in calls))

    def test_conflict_cannot_be_masked_by_third_quote(self):
        for px, state in [(8, "conflict"), (0, "invalid")]:
            out, (_, _, s) = self.check("腾讯行情", em=[bar(px=px)], sina=[bar()])
            self.assertEqual(out["state"], state)
            s.assert_not_called()

    def test_sina_latest_price_rejects_invalid_rows(self):
        rows = [None, {"close": "0", "day": "2026-12-21"}, {"day": DAY, "close": "2.352", "volume": "1400"}]
        got = providers.fetch_sina_etf_closes("sz159915", http_get=lambda *a, **kw: json.dumps(rows))
        self.assertEqual([(b[0], b[4]) for b in got], [(DAY, 2.352)])
        self.assertEqual(got[0][5], 1400)

    def test_no_volume_nav_tail_cannot_replace_traded_quote(self):
        traded = [bar("2026-12-16"), bar(PREV), bar()]
        nav = traded[:-1] + [[DAY, 2.355, 2.355, 2.355, 2.355, 0]]
        with tempfile.TemporaryDirectory() as tmp:
            (Path(tmp) / "159915.json").write_text(json.dumps({"bars": nav}))
            for qt in (traded, []):
                data, label, _, _ = providers.fetch_daily_bars_with_fallback(
                    symbol_id="159915", yf_symbol="159915.SZ", hist_dir=Path(tmp),
                    closed_through=DAY, require_traded_close=True, qt_kline="sz159915",
                    yf_fn=lambda *a, **k: nav, yf_direct_fn=lambda *a, **k: nav,
                    qt_fn=lambda *a, **k: qt)
                self.assertEqual(data[-1], traded[-1] if qt else traded[-2])
                if qt:
                    self.assertIn("腾讯", label)

    def test_untraded_reference_is_not_a_match_even_within_tolerance(self):
        untraded = [DAY, 2.355, 2.355, 2.355, 2.355, 0]
        out, _ = self.check("腾讯行情", em=[untraded], sina=[bar()])
        self.assertEqual((out["state"], out["secondary"]), ("matched", "新浪日线"))
        out, _ = self.check("腾讯行情", em=[untraded])
        self.assertEqual(out["state"], "single")

    def test_fx_close_without_exchange_volume_is_eligible(self):
        fx = [bar(PREV), [DAY, 6.705, 6.705, 6.705, 6.705, 0]]
        data, *_ = providers.fetch_daily_bars_with_fallback(
            symbol_id="USDCNY", yf_symbol="CNY=X", has_volume=False,
            closed_through=DAY, yf_fn=lambda *a, **k: fx)
        self.assertEqual(data, fx)

    def test_published_double_check_must_be_reproducible(self):
        a, h, b = [fd.load_json(p) for p in (fd.LATEST_PATH, fd.HISTORY_PATH, fd.ANALYTICS_PATH)]
        first = a["cn_etfs"][0]
        first["data_source"] = "腾讯行情"
        first["price_check"] = dict(state="matched", primary="腾讯行情", secondary="腾讯日线",
                                    price=first["price"], ref_price=first["price"], diff_pct=0,
                                    day=first["as_of"], ref_day=first["as_of"])
        q.seal(a, h, b)
        with self.assertRaisesRegex(ValueError, "dual-source"):
            q.check_snapshot(a, h, b)


class TestCrossMarketDates(unittest.TestCase):
    def test_friday_close_and_buffer_including_asian_pairs(self):
        for symbol in OVERNIGHT:
            for t, day in [("06:14:59", PREV), ("06:15:00", DAY), ("09:24:14", DAY)]:
                at = datetime.fromisoformat(f"2026-12-19T{t}+08:00")
                self.assertEqual(closed_through("CN", symbol, at), day, (symbol, t))

    def test_summer_and_dxy_weekday_publication(self):
        def through(symbol, clock):
            return closed_through("US", symbol, datetime.fromisoformat("2026-07-08T"+clock+"+00:00"))
        self.assertEqual(through("BRENT", "21:14:59"), "2026-07-07")
        self.assertEqual(through("USDCNY", "21:15:00"), "2026-07-08")
        self.assertEqual(through("DXY", "23:29:59"), "2026-07-07")
        self.assertEqual(through("DXY", "23:30:00"), "2026-07-08")

    def test_weekend_common_holiday_and_equity_holiday(self):
        for stamp, expected in [("2026-12-21T16:59:00-05:00", DAY),
                                ("2026-12-25T23:00:00-05:00", "2026-12-24"),
                                ("2027-01-03T21:00:00-05:00", "2026-12-31"),
                                ("2026-10-01T18:00:00-04:00", "2026-10-01")]:
            self.assertEqual(closed_through("CN", "USDCNY", datetime.fromisoformat(stamp)), expected)

    def test_weekend_ticks_filtered_even_when_in_cache(self):
        sample = [bar(PREV), bar(DAY), bar("2026-12-19")]
        fred = Mock()
        with tempfile.TemporaryDirectory() as tmp:
            (Path(tmp) / "BRENT.json").write_text(json.dumps({"bars": sample}))
            for live in [sample, []]:
                rows, _, _, cached = providers.fetch_daily_bars_with_fallback(
                    symbol_id="BRENT", yf_symbol="BZ=F", hist_dir=Path(tmp), closed_through="2026-12-21",
                    yf_fn=lambda *a, **kw: live, yf_direct_fn=lambda *a, **kw: [],
                    fred_id="DCOILBRENTEU", fred_fn=fred)
                self.assertEqual(rows, sample[:2])
                self.assertEqual(cached, not live)
        fred.assert_not_called()

    def test_yahoo_applies_historical_dst_not_current_offset(self):
        ts = int(datetime.fromisoformat("2026-07-08T04:00:00+00:00").timestamp())
        raw = {"meta": {"gmtoffset": -18000, "exchangeTimezoneName": "America/New_York"},
               "timestamp": [ts], "indicators": {"quote": [{"close": [100]}]}}
        got = providers.fetch_yahoo_direct_chart_daily("DX-Y.NYB", http_get=lambda *a, **k:
            json.dumps({"chart": {"result": [raw]}}))
        self.assertEqual(got[0][0], "2026-07-08")

    def test_global_hk_etfs_exclude_zero_volume_nav_while_indices_stay_eligible(self):
        hist_2800 = [[f"2026-11-{i + 1:02d}", 22.0, 22.2, 21.8, 22.0, 500_000_000] for i in range(25)]
        y_2800 = hist_2800 + [[DAY, 22.19, 22.19, 22.19, 22.19, 0]]
        t_2800 = hist_2800 + [[DAY, 22.22, 22.40, 22.10, 22.20, 750_000_000]]
        hsi_bars = [[f"2026-11-{i + 1:02d}", 22000.0, 22100.0, 21900.0, 22000.0, 2_000_000_000] for i in range(25)] + [[DAY, 22040.0, 22190.0, 21920.0, 22006.64, 0]]
        subset = [dict(x) for x in fd.GLOBAL_TICKERS if x["id"] in ("2800", "HSI")]
        seen_flags = {}

        def fake_fetch(**kw):
            seen_flags[kw["symbol_id"]] = kw.get("require_traded_close")
            if kw["symbol_id"] == "2800":
                return providers.fetch_daily_bars_with_fallback(
                    symbol_id="2800", yf_symbol="2800.HK", has_volume=True, qt_kline="hk02800",
                    closed_through=DAY, require_traded_close=kw["require_traded_close"],
                    yf_fn=lambda *a, **k: y_2800, yf_direct_fn=lambda *a, **k: y_2800,
                    qt_fn=lambda *a, **k: t_2800,
                )
            return providers.fetch_daily_bars_with_fallback(
                symbol_id="HSI", yf_symbol="^HSI", has_volume=True, qt_kline="hkHSI",
                closed_through=DAY, require_traded_close=kw["require_traded_close"],
                yf_fn=lambda *a, **k: hsi_bars, yf_direct_fn=lambda *a, **k: [],
            )

        with patch.object(fd, "load_effective_global_tickers", return_value=subset), \
             patch.object(fd, "fetch_daily_bars_with_fallback", side_effect=fake_fetch), \
             patch.object(fd, "fetch_tencent_fqkline_daily", return_value=[]):
            items, *_ = fd.fetch_global_markets_live(collected_at=datetime.fromisoformat("2026-12-20T00:15:00+08:00"))

        self.assertEqual(seen_flags, {"2800": True, "HSI": False})
        by_id = {x["id"]: x for x in items}
        self.assertEqual(by_id["2800"]["price"], 22.2)
        self.assertEqual(by_id["2800"]["volume_ratio"], 1.5)
        self.assertIn("腾讯", by_id["2800"]["data_source"])
        self.assertEqual(by_id["HSI"]["as_of"], DAY)

    def test_tencent_fqkline_retries_once_on_transient_reset(self):
        attempts = {"n": 0}

        def flaky_get(url, **_kw):
            attempts["n"] += 1
            if attempts["n"] == 1:
                raise ConnectionResetError("transient reset")
            if "2026-12-31" in url:
                return json.dumps({"data": {"hk02828": {"qfqday": [[DAY, "77.5", "77.22", "78.16", "77.1", "122306700"]]}}})
            return json.dumps({"data": {"hk02828": {"qfqday": []}}})

        with patch.object(providers.time, "sleep"):
            bars = providers.fetch_tencent_fqkline_daily("hk02828", years=1, vol_mult=1.0, now_dt=datetime(2026, 12, 20), http_get=flaky_get)
        self.assertGreaterEqual(attempts["n"], 2)
        self.assertEqual(bars, [[DAY, 77.5, 78.16, 77.1, 77.22, 122306700]])
