"""Deterministic outage, disclosure, backfill and notification tests."""
import json
import sys
import unittest
from pathlib import Path
from unittest.mock import Mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from engines import data_trust as trust
from engines.recovery import Recovery, em_history, sina_nav, windows
from ohlcv_providers import fetch_daily_bars_with_fallback
from trust_summary import summary


class TestTrust(unittest.TestCase):
    def setUp(self):
        self.runlog = Recovery(sleep=lambda delay: None)
        self.days = ["2026-12-23", "2026-12-24", "2026-12-25"]

    def test_fx_mirror_drops_wrong_symbol(self):
        from collectors.macro_liquidity import _fetch_yahoo_closes
        feed = dict(timestamp=[1767225600], indicators=dict(quote=[dict(close=[143.0])]))
        get = Mock(side_effect=[TimeoutError(), json.dumps(dict(chart=dict(result=[feed])))])
        self.assertEqual(_fetch_yahoo_closes("JPY=X", get), {"2026-01-01": 143.0})
        self.assertIn("query1.", get.call_args.args[0])
        feed["meta"] = {"symbol": "EURUSD=X"}
        get = Mock(return_value=json.dumps(dict(chart=dict(result=[feed]))))
        self.assertFalse(_fetch_yahoo_closes("JPY=X", get))

    def test_transient_retry_then_success(self):
        fn = Mock(side_effect=[TimeoutError(), 123])
        self.assertEqual(self.runlog.request("a", "feed", fn), 123)
        self.assertEqual(self.runlog.counts, {"retry": 1})

    def test_hard_failure_is_bounded_and_sanitized(self):
        fn = Mock(side_effect=TimeoutError("private-url"))
        with self.assertRaises(TimeoutError):
            self.runlog.request("a", "feed", fn)
        self.assertEqual(fn.call_count, 2)
        self.assertNotIn("private-url", str(self.runlog.events))

    def test_fallback_keeps_session_and_reports_source(self):
        bars = [[d, 1, 1, 1, 1, 120] for d in self.days]
        result = fetch_daily_bars_with_fallback(symbol_id="SPY", yf_symbol="SPY",
            yf_fn=Mock(side_effect=TimeoutError()), yf_direct_fn=Mock(return_value=bars[:-1]),
            qt_kline="SPY", qt_fn=Mock(return_value=bars), closed_through=self.days[-1], recovery=self.runlog)
        self.assertTrue(result[2] and not result[3])
        self.assertEqual(result[0][-1][0], self.days[-1])
        self.assertEqual(self.runlog.counts["switch"], 1)

    def test_fresh_last_price_does_not_mask_a_lost_session(self):
        from unittest.mock import patch
        days = ["2026-12-%02d" % n for n in range(1, 20)]
        full = [[d, 3, 3, 3, 3, 100] for d in days]
        gap = full[:-5] + full[-4:]
        for old in (full, gap):
            with patch("ohlcv_providers.load_cached_symbol_bars", return_value=old):
                bars, source, _, _ = fetch_daily_bars_with_fallback(
                    symbol_id="510300", yf_symbol="510300.SS", hist_dir=ROOT, require_traded_close=True,
                    confirmed_sessions=days, yf_fn=Mock(return_value=gap), yf_direct_fn=Mock(return_value=full),
                    recovery=self.runlog)
            self.assertEqual(bars, full)
            self.assertEqual(source, "Yahoo Direct v8")
        self.assertEqual(self.runlog.counts["incomplete"], 2)

    def test_grouped_exchange_repair_does_not_overwrite_or_request_twice(self):
        specs = [dict(code=c, exchange="SSE") for c in ["a", "b"]]
        prices = {c: self.days for c in ("a", "b")}
        cache = {self.days[0]: {"a": 4}, self.days[1]: {"a": 3, "b": 2}}
        origins = {}
        fetch = Mock(return_value={"a": 2, "b": 1, "other": 9})
        for _ in range(2):
            self.runlog.repair_shares(specs, prices, cache, origins, sse=fetch)
        fetch.assert_called_once_with({"b"}, self.days[0])
        self.assertEqual(cache[self.days[0]], {"a": 4, "b": 1})
        self.assertNotIn(self.days[-1], cache)

    def test_repair_manifest_requires_matching_exchange_records(self):
        d = self.days[0]
        cache = dict(pending_repairs={d: ["a"]}, by_date={d: {"a": 2}},
                     origins={d: {"a": "上交所 · 基金规模"}})
        self.runlog.import_repairs(cache)
        self.assertEqual(self.runlog.counts["shares"], 1)
        cache["origins"][d]["a"] = "no source"
        with self.assertRaises(ValueError):
            self.runlog.import_repairs(cache)

    def test_recent_nav_fallback_requires_overlap_and_exact_day(self):
        d, e, f = self.days
        cache = {d: {"a": 1}}
        self.runlog.days = {"a": self.days}
        origins = {}
        for data in [{e: 3}, {d: 2, e: 3}, {d: 1, e: 3, "2026-12-31": 8, f: 0}]:
            self.runlog.repair_nav(cache, origins, Mock(return_value=data))
        self.assertEqual(cache, {d: {"a": 1}, e: {"a": 3}})
        self.assertEqual(self.runlog.counts, {"conflict": 1, "unconfirmed": 1, "nav": 1})
        self.assertEqual(origins[e]["a"], "新浪基金")

    def test_historical_nav_before_fallback_and_zero_duplicate_requests(self):
        days = ["2026-11-%02d" % i for i in range(1, 26)]
        self.runlog.days = {"a": days}
        cache = {d: {"a": 17.1112} for d in days[1:]}
        primary = Mock(return_value={days[0]: 17.1224, days[1]: 1})
        alt = Mock()
        for _ in range(2):
            self.runlog.repair_nav(cache, {}, alt, primary)
        self.assertEqual(cache[days[0]]["a"], 17.1224)
        self.assertEqual(cache[days[1]]["a"], 17.1112)
        self.assertEqual(primary.call_count, 1)
        alt.assert_not_called()

    def test_dated_parsers_reject_wrong_day_and_conflicts(self):
        d, e, f = self.days
        data = {"Data": {"LSJZList": [dict(FSRQ=d, DWJZ=4), dict(FSRQ=e, DWJZ=3.1008)]}}
        self.assertEqual(em_history("c", e, f, Mock(return_value=json.dumps(data))), {e: 3.1008})
        feed = dict(result=dict(status=dict(code=0), data=dict(data=[dict(fbrq=d, jjjz=1), dict(fbrq=d, jjjz=2)])))
        with self.assertRaises(ValueError):
            sina_nav("c", d, f, Mock(return_value=json.dumps(feed)))

    def test_snapshot_guard_and_pending_nav(self):
        d, e, f = self.days
        self.runlog.days = windows({"a": self.days})
        row = dict(code="a", name="test", as_of=f, price=1, exchange="SSE", category="跨境美股",
                   shares_yi=1, shares_as_of=f, nav_as_of=e, nav=1, flow_as_of=f, net_flow_yi=0)
        meta = dict(generated_at="2026-12-26T17:00:00+08:00", sources={"cn_etf": {}})
        data = dict(batch_id="x", meta=meta, cn_etfs=[row], global_markets=[])
        stock = dict(status="ready", day=f, library={"cards": [1]})
        shares = {k: {"a": 1} for k in self.days}
        doc = trust.build(data, {"sources": []}, stock, shares, {e: {"a": 1}}, self.runlog, {})
        trust.validate(doc, data)
        self.assertEqual(doc["coverage"], dict(total=1, shares=1, nav=0, flow=1))
        self.assertEqual(doc["gaps"]["items"][0]["dates"], [d])
        doc["batch_id"] = "wrong"
        with self.assertRaises(ValueError):
            trust.validate(doc, data)

    def test_no_repeat_alert_and_explicit_recovery(self):
        row = dict(key="fx", name="fx", state="cached", note="old", as_of=self.days[0])
        alerts, first = trust.transitions([row], {})
        self.assertEqual(first[0]["change"], "new")
        self.assertFalse(trust.transitions([row], dict(alerts=alerts))[1])
        self.assertFalse(trust.transitions([], dict(alerts=alerts))[1])
        row["state"] = "single"
        _, changes = trust.transitions([row], dict(alerts=alerts))
        self.assertEqual(changes[0]["change"], "resolved")
        self.assertIn("::error::", summary({}, True)[1][0])
        doc = json.loads((ROOT / "docs/data/trust.json").read_text(encoding="utf8"))
        doc["changes"] = changes
        self.assertIn("::notice::", summary(doc, False)[1][0])

    def test_missing_close_does_not_create_false_disclosure_alarms(self):
        d, e, f = self.days
        self.runlog.days = {"a": [d, e]}
        row = dict(code="a", name="test", as_of=e, price=1, exchange="SSE",
                   shares_yi=1, shares_as_of=e, nav_as_of=e, nav=1, flow_as_of=e, net_flow_yi=0)
        src = dict(disclosure_state="pending", share_coverage=dict(pending=["a"]))
        meta = dict(generated_at=f+"T17:00:00+08:00", sources={"cn_etf": src})
        data = dict(batch_id="x", meta=meta, cn_etfs=[row], global_markets=[])
        reported = {k: {"a": 1} for k in (d, e)}
        doc = trust.build(data, {"sources":[]}, {}, reported, reported, self.runlog, {})
        self.assertEqual([r["state"] for r in doc["rows"][:4]], ["error","pending","pending","pending"])
        self.assertEqual(doc["coverage"]["flow"], 0)
        self.assertEqual(doc["gaps"]["total"], 0)

    def test_date_lookup_keeps_zero_distinct_from_missing_and_ignores_future(self):
        d, e, f = self.days
        hist = {"a": {"bars": [[day, 2, 2, 2, 2] for day in self.days],
                      "etf_flows": [[d, 1, 0], [e, 1, None], [f, 1, 0]]}}
        view = trust.recent_sessions([{"code":"a"}], e, hist, {d:{"a":1}, e:{"a":1}},
                                     {d:{"a":1.96}, f:{"a":2}}, {d:{"a":"新浪基金"}})
        self.assertEqual(list(view), [e,d])
        self.assertEqual(view[d]["a"]["flow"], 0)
        self.assertEqual(view[d]["a"]["source"], "新浪基金")
        self.assertIsNone(view[e]["a"]["nav"])
        self.assertIsNone(view[e]["a"]["flow"])
        self.assertEqual(view[e]["a"]["close"], 2)
        self.assertNotIn("source", view[e]["a"])

    def test_flow_audit_distinguishes_close_from_same_day_nav(self):
        from reliability import flow_audit
        from ohlcv_providers import resolve_etf_valuation_price
        _, prev, day = self.days
        cache = {prev: {"x":1}, day: {"x":1}}
        def audit(nav):
            return flow_audit("x", [prev,day], day, cache, nav, {day:2},
                              [(day,0)], resolve_etf_valuation_price, {})
        self.assertEqual(audit({})["valuation_kind"], "close")
        self.assertEqual(audit({day:2})["valuation_kind"], "nav")
        self.assertEqual(audit({prev:1.99})["valuation_kind"], "close")
        recent = audit({prev:1.6})
        self.assertEqual((recent["valuation_kind"], recent["valuation_date"]), ("nav", prev))

    def test_raw_reference_preserves_chart_and_reuses_verified_older_days(self):
        d,e,f = self.days
        doc = {"target":f, "recent":{k:{"a":{"close":4.107}} for k in self.days}}
        def raw(day,price,volume=100):
            return [day,1,1,1,price,volume]
        primary = Mock(return_value=[raw(d,4.158),raw(e,3),raw(f,4.107,0)])
        second = Mock(return_value=[raw(d,4.158),raw(e,3.5),raw(f,4.107)])
        third = Mock(return_value=[raw(e,3),raw(f,4.107)])
        sources = lambda _: [("A",primary),("B",second),("C",third)]
        trust.verify_session_closes(doc,[{"code":"a"}],{},sources)
        early,conflict,last = [doc["recent"][k]["a"] for k in self.days]
        self.assertEqual((early["raw"],early["close"]),(4.158,4.107))
        self.assertNotIn("raw",conflict)
        self.assertEqual(conflict["raw_conflict"], {"A":3,"B":3.5})
        self.assertEqual(last["raw_source"],"B、C")
        fresh={"target":f, "recent":{d:{"a":{"close":4.107}}}}
        trust.verify_session_closes(fresh,[{"code":"a"}],doc,Mock(side_effect=AssertionError))
        self.assertEqual(fresh["recent"][d]["a"],early)

    def test_partial_refresh_retains_only_prior_dual_proof_without_conflict(self):
        day = self.days[-1]
        prior = {"close":4.107, "raw":4.158, "raw_source":"新浪、腾讯", "raw_checked_at":"2026-12-25T18:00:00+08:00"}
        old = {"recent":{day:{"a":prior}}}
        def check(*prices, close=4.107):
            row = {"close":close}
            doc = {"target":day,"recent":{day:{"a":row}}}
            sources = [(str(i),lambda v=v:[[day,1,1,1,v,500]]) for i,v in enumerate(prices)]
            trust.verify_session_closes(doc,[{"code":"a"}],old,lambda _:sources)
            return row
        for row in (check(),check(4.158)):
            self.assertTrue(row["raw_retained"])
            self.assertEqual(row["raw_checked_at"],prior["raw_checked_at"])
            self.assertEqual(row["raw"],4.158)
        self.assertNotIn("raw",check(4.158,close=4.11))
        for row in (check(4.12),check(4.158,4.12)):
            self.assertIn("raw_conflict",row)
            self.assertNotIn("raw",row)
        self.assertNotIn("raw_retained",check(4.158,4.158))
        prior["raw_source"]="腾讯、腾讯"
        self.assertNotIn("raw",check())

    def test_unadjusted_feed_never_substitutes_adjusted_quotes(self):
        from ohlcv_providers import fetch_tencent_fqkline_daily, fetch_eastmoney_daily
        get = Mock(return_value=json.dumps({"data":{"sz159919":{"qfqday":[["2026-12-25",1,2,2,1,150]]}}}))
        self.assertEqual(fetch_tencent_fqkline_daily("sz159919", years=1, http_get=get, adjusted=False),[])
        self.assertFalse(get.call_args.args[0].endswith(",qfq"))
        fetch_eastmoney_daily("0.159919", http_get=get, adjusted=False)
        self.assertIn("&fqt=0&",get.call_args.args[0])
