import copy
import os
import sys
import unittest
import tempfile
from unittest.mock import patch
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import fetch_data as fd
import reliability as q


class TestQuality(unittest.TestCase):
    def setUp(self):
        self.latest = fd.load_json(fd.LATEST_PATH)
        self.history = fd.load_json(fd.HISTORY_PATH)
        self.analytics = fd.load_json(fd.ANALYTICS_PATH)

    def test_price_tolerance_and_independence(self):
        bar = ["2026-12-14", 0, 0, 0, 10]
        def check(close, d=bar[0], source="Yahoo Finance"):
            return q.compare_close(bar, source, [[d, 0, 0, 0, close]])["state"]
        self.assertEqual(check(10.05), "matched")
        self.assertEqual(check(10.06), "conflict")
        self.assertEqual(check(9, "2026-12-11"), "different_day")
        self.assertEqual(check(10, source="腾讯行情"), "single")
        self.assertEqual(check(0), "invalid")

    def test_spread_uses_common_date_only(self):
        bonds = dict(cn_curve=[dict(tenor="10Y", as_of="2026-12-15", **{"yield": 1.50})],
                     us_curve=[dict(tenor="10Y", as_of="2026-12-14", **{"yield": 4.86})], spreads={})
        recs = [dict(date="2026-12-15", cn_10y_yield=1.5),
                dict(date="2026-12-14", cn_10y_yield=1.508, us_10y_yield=4.86)]
        q.common_spread(bonds, recs, fd.build_bond_regime_notes)
        self.assertEqual(bonds["spread_basis"]["bp"], 335)
        recs[-1]["date"] = "2026-11-14"
        q.common_spread(bonds, recs, fd.build_bond_regime_notes)
        self.assertIsNone(bonds["spreads"]["us_cn_10y_bp"])

    def test_snapshot_rejects_date_regression(self):
        old = copy.deepcopy(self.latest)
        old["meta"]["sources"]["bonds"]["cn_as_of"] = "2099-12-31"
        with self.assertRaisesRegex(ValueError, "regression"):
            q.check_snapshot(self.latest, self.history, self.analytics, old)

    def test_digest_and_wrong_batch(self):
        q.check_snapshot(self.latest, self.history, self.analytics)
        self.latest["meta"]["generated_at"] = "2000-01-01"
        with self.assertRaisesRegex(ValueError, "digest"):
            q.check_snapshot(self.latest, self.history, self.analytics)
        self.analytics["batch_id"] = "other"
        with self.assertRaisesRegex(ValueError, "batch"):
            q.check_snapshot(self.latest, self.history, self.analytics)

    def test_rejects_mixed_nav_date(self):
        self.latest["cn_etfs"][0].update(premium_pct=1, nav_as_of="2001-01-01")
        q.seal(self.latest, self.history, self.analytics)
        with self.assertRaisesRegex(ValueError, "premium"):
            q.check_snapshot(self.latest, self.history, self.analytics)

    def test_mid_write_failure_restores_cache_and_manifest(self):
        with tempfile.TemporaryDirectory() as directory:
            cache, latest = [Path(directory) / x for x in ["cache", "latest"]]
            cache.write_text("prior")
            latest.write_text("first")
            real = os.replace
            def fail_manifest(src, dst):
                if dst == latest:
                    raise OSError("simulated write failure")
                real(src, dst)
            with patch.object(q.os, "replace", side_effect=fail_manifest):
                with self.assertRaisesRegex(OSError, "simulated"):
                    q.publish({latest:"second", cache:"new"}, latest)
            self.assertEqual(cache.read_text(), "prior")
            self.assertEqual(latest.read_text(), "first")
            self.assertEqual(len(list(Path(directory).iterdir())), 2)

    def test_bad_feed_never_publishes(self):
        def operation():
            fd.save_json(fd.LATEST_PATH, {"invalid": True})
            raise ValueError("provider failed")
        with patch.object(q, "publish") as publish:
            with self.assertRaises(ValueError):
                fd.guarded_update(operation)
            publish.assert_not_called()
        self.assertIsNone(fd._pending)

    def test_live_sync_with_simulated_conflict_and_lost_southbound(self):
        # The conflict scenario requires an eligible prior trade, independent of the checked-in feed.
        read = fd.load_json
        def with_prior_trade(path, *args, **kwargs):
            data = read(path, *args, **kwargs)
            if path == fd.HIST_DIR / "510300.json":
                data["bars"][-1][5] = 100
            return data

        def from_disk(symbol_id, **kw):
            part = fd.load_json(fd.HIST_DIR / f"{symbol_id}.json")
            if not part:
                mkt = kw.get("market") or "CN"
                fb_id = "SPY" if mkt == "US" else ("2800" if mkt == "HK" else "510300")
                part = fd.load_json(fd.HIST_DIR / f"{fb_id}.json")
            return part["bars"], "Yahoo Finance", False, False

        def second_source(symbol, **kw):
            if symbol == "sh510300":
                return [[self.latest["cn_etfs"][0]["as_of"], 88, 88, 88, 88, 100]]
            return []

        daily = {r["date"]: {k:v for k,v in r.items() if k.endswith("_yield") and v is not None}
                 for r in self.history["records"]}
        stub_macro = (
            {"schema_version": 4, "updated_at": "2026-12-18T16:00:00+08:00", "as_of": "2026-12-18", "status": "ok",
             "coverage": {"ok": 1, "stale": 0, "missing": 0, "total": 1}, "kpis": [], "series": {}, "sources": []},
            {"name": "宏观测试源", "status": "ok", "missing_fields": [], "as_of": "2026-12-18", "fetched_at": "2026-12-18T16:00:00+08:00"},
        )
        stub_cot = (
            {"updated_at": "2026-12-18T16:00:00+08:00", "as_of": "2026-12-16", "status": "ok",
             "coverage": {"ok": 1, "stale": 0, "missing": 0, "total": 1}, "contracts": []},
            {"name": "CFTC测试源", "status": "ok", "missing_fields": [], "as_of": "2026-12-16", "fetched_at": "2026-12-18T16:00:00+08:00"},
        )
        stub_inst = (
            {"schema_version": 4, "updated_at": "2026-12-18T16:00:00+08:00", "as_of": "2026-09-30",
             "coverage": {"ok": 1, "total": 1, "live_ok": 1}, "berkshire_cash_series": [], "managers": []},
            {"name": "SEC 13F测试源", "status": "ok", "missing_fields": [], "as_of": "2026-09-30", "fetched_at": "2026-12-18T16:00:00+08:00"},
        )
        with patch("collectors.wealth_sources.collect", side_effect=lambda prior, *args, **kw: prior["sources"]), \
             patch("engines.recovery.Recovery.repair_shares"), patch("engines.recovery.Recovery.repair_nav"), \
             patch.object(fd, "load_json", side_effect=with_prior_trade), \
             patch.object(fd, "etf_close_pairs", return_value={}), \
             patch.object(fd, "fetch_daily_bars_with_fallback", side_effect=from_disk), \
             patch.object(fd, "fetch_tencent_fqkline_daily", side_effect=second_source), \
             patch.object(fd, "fetch_eastmoney_daily", return_value=[]), \
             patch.object(fd, "fetch_sina_etf_closes", return_value=[]), \
             patch.object(fd, "fetch_eastmoney_etf_nav_history", side_effect=lambda codes, cache, **kw:(cache, 0)), \
             patch.object(fd, "fetch_official_etf_shares_history", side_effect=lambda days, cache, origins, **kw:(cache, "")), \
             patch.object(fd, "fetch_bonds_live", return_value=(self.latest["bonds"], self.latest["meta"]["sources"]["bonds"], daily)), \
             patch.object(fd, "fetch_southbound_flow", return_value=(None, {"status":"missing"})), \
             patch.object(fd, "fetch_macro_liquidity_live", return_value=stub_macro), \
             patch.object(fd, "fetch_cftc_cot_live", return_value=stub_cot), \
             patch.object(fd, "fetch_sec_13f_live", return_value=stub_inst), \
             patch.object(fd, "update_long_history_live", return_value={"symbols_count": 0}), \
             patch.object(q, "publish") as publish:
            self.assertEqual(fd.run_live_sync(strict=True), 0)
        import json
        staged = publish.call_args.args[0]
        new = json.loads(staged[fd.LATEST_PATH])
        self.assertEqual(new["cn_etfs"][0]["price_check"]["state"], "conflict")
        self.assertEqual(new["cn_etfs"][0]["price"], self.latest["cn_etfs"][0]["price"])
        self.assertEqual(new["southbound"], self.latest["southbound"])
        self.assertEqual(new["meta"]["sources"]["southbound"]["status"], "stale")
