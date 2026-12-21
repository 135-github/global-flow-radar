import json
import sys
import unittest
from datetime import datetime
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import fetch_data as fd
import ohlcv_providers as op

DAY = "2026-12-18"
PRIOR = "2026-12-17"
CODES = {"159338", "159915", "159919"}


def row(code, value="2,131,221.66", day=DAY):
    return {"fund_code": code, "current_size": value, "size_date": day}


def response(*rows):
    return json.dumps([{"metadata": {"pagecount": 1}, "data": rows}])


class TestDatedShares(unittest.TestCase):
    def test_only_unresolved_codes_retry_and_no_cache_overwrite(self):
        waits, calls = [], []
        cache = {DAY: {"159338": 249.2009}}
        origins = {DAY: {"159338": "verified"}}

        def get(url, **kw):
            q = parse_qs(urlsplit(url).query)
            self.assertEqual(q["txtStart"], [DAY])
            self.assertEqual(q["txtEnd"], [DAY])
            self.assertEqual(q["PAGENO"], ["1"])
            code = q["txtDm"][0]
            calls.append(code)
            if code == "159919":
                return response(row("159919  "))
            if calls.count(code) == 1:
                return response(row(code, day=PRIOR))
            if calls.count(code) == 2:
                raise TimeoutError()
            return response(row(code, "6,327,445.49"))

        got = op.repair_szse_day(CODES, DAY, cache, origins, http_get=get, sleep=waits.append)
        self.assertEqual(got, {"159919", "159915"})
        self.assertEqual(calls, ["159915", "159919", "159915", "159915"])
        self.assertEqual(waits, [15, 45])
        self.assertEqual(cache, {DAY: {"159338": 249.2009, "159915": 632.7445, "159919": 213.1222}})
        self.assertEqual(origins[DAY]["159338"], "verified")
        self.assertEqual(origins[DAY]["159919"], "深交所 · 单日补采")

    def test_wrong_records_and_conflicting_values_leave_gap(self):
        for payload in ["", "[]", "null", response(None, row("159338"), row("159919", day=PRIOR)),
                        response(row("159919", "NaN"), row("159919", -1), row("159919", True)),
                        response(row("159919"), row("159919", "2,131,220.66"))]:
            with self.subTest(payload=payload):
                waits, cache, origins = [], {}, {}
                result = op.repair_szse_day(["159919"], DAY, cache, origins,
                                            http_get=lambda *a, **kw: payload, sleep=waits.append)
                self.assertFalse(result or cache or origins)
                self.assertEqual(waits, [15, 45])

    def test_complete_and_immediate_success_do_not_wait(self):
        calls = []
        def get(url, **kw):
            calls.append(url)
            return response(row("159919"))
        cache, origins = {}, {}
        for _ in range(2):
            op.repair_szse_day(["159919"], DAY, cache, origins, http_get=get, sleep=self.fail)
        self.assertEqual(len(calls), 1)

    def test_coverage_reports_returned_history_separately_from_target(self):
        cache = {PRIOR: dict.fromkeys(CODES, 5), DAY: {"159919": 6}}
        report = fd.share_coverage(DAY, cache, CODES)
        self.assertEqual(report["SZSE"], dict(received=3, covered=1, total=3,
                                              missing=["159338", "159915"]))
        self.assertIsNone(fd.share_coverage(DAY, cache)["SZSE"]["received"])

    def test_range_misses_friday_and_single_day_restores_it(self):
        def history(codes, cache, **kwargs):
            kwargs["received"].update(codes)
            cache[PRIOR] = dict.fromkeys(codes, 100)
            return cache, len(codes)

        for hour, expected in [(16, (0,)), (23, (0, 15, 45)), (1, (0, 15, 45))]:
            now = datetime(2026, 12, 19 if hour == 1 else 18, hour, tzinfo=fd.BJT)
            def repair(codes, target, cache, origins, *, delays, pending):
                self.assertEqual(target, DAY)
                self.assertEqual(delays, expected)
                return op.repair_szse_day(codes, target, cache, origins, delays=delays,
                    http_get=lambda url, **kw: response(row(parse_qs(urlsplit(url).query)["txtDm"][0])),
                    sleep=self.fail)
            stats = {}
            with patch.dict(sys.modules, akshare=SimpleNamespace()), patch.object(fd, "now_bjt", return_value=now), \
                 patch.object(fd, "fetch_szse_direct_etf_shares", side_effect=history), \
                 patch.object(fd, "fetch_sse_etf_day", return_value={}), \
                 patch.object(fd, "repair_szse_day", side_effect=repair):
                cache, _ = fd.fetch_official_etf_shares_history([PRIOR, DAY], {}, {}, stats=stats)
            self.assertEqual(set(cache[DAY]), CODES)
            self.assertEqual(stats["repaired"], sorted(CODES))
            self.assertEqual(stats["SZSE"], dict(received=3, covered=3, total=3, missing=[]))

    def test_catchup_checks_last_close_and_accepts_zero_flows(self):
        now = datetime.fromisoformat("2026-12-19T01:30:00+08:00")
        rows = [dict(code=e["code"], shares_as_of=DAY, flow_as_of=DAY,
                     flow_shares_yi=15, net_flow_yi=0) for e in fd.CORE_CN_ETFS]
        latest = {"cn_etfs": rows}
        self.assertFalse(fd.etf_catchup_needed(latest, now))
        self.assertTrue(fd.etf_catchup_needed(None, now))
        self.assertTrue(fd.etf_catchup_needed({"cn_etfs": rows[:-1]}, now))
        for field, invalid in [("net_flow_yi", None), ("shares_as_of", PRIOR),
                               ("flow_as_of", PRIOR), ("flow_shares_yi", 0)]:
            with patch.dict(rows[0], {field: invalid}):
                self.assertTrue(fd.etf_catchup_needed(latest, now))
