import json
import sys
import unittest
from datetime import datetime
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import fetch_data as fd
import ohlcv_providers as op
from schedule_check import plan

DAY = "2026-12-21"


def time_at(hhmm, date=DAY):
    return datetime.fromisoformat(f"{date}T{hhmm}:00+08:00")


class ShareChecks(unittest.TestCase):
    def query(self, payload, latest=False):
        return op.fetch_sse_etf_day({"510300"}, DAY, latest=latest,
                                    http_get=lambda *a, **k: json.dumps(payload))

    def test_sse_day_filters_codes_and_units(self):
        row = {"STAT_DATE": DAY, "SEC_CODE": "510300", "TOT_VOL": "6349008.77"}
        self.assertEqual(self.query({"result": [row, dict(row, SEC_CODE="510500")]}), {"510300": 634.901})
        self.assertEqual(self.query({"result": []}), {})
        for payload in [{}, {"error": "fail", "result": []}, {"result": [None]},
                        {"result": [row, dict(row, TOT_VOL=1500000)]},
                        {"result": [dict(row, TOT_VOL="NaN")]},
                        {"result": [dict(row, STAT_DATE="2026-12-18")]}]:
            with self.assertRaises(ValueError):
                self.query(payload)
        self.assertEqual(self.query({"result": [dict(row, STAT_DATE="2026-12-18")]}, True), {})

    def test_only_exact_report_fills_gap(self):
        cache = {DAY: {"510300": 123}}
        pending, origins = set(), {}
        with patch.object(fd, "fetch_sse_etf_day", side_effect=[{}, {"510500": 12.5}]) as q:
            for latest in (False, True):
                fd.repair_sse_day({"510300", "510500"}, DAY, cache, origins, pending, latest=latest)
                self.assertEqual(q.call_args.args[0], {"510500"})
                self.assertEqual(bool(pending), not latest)
        self.assertEqual(cache[DAY], {"510300": 123, "510500": 12.5})
        self.assertNotIn("510300", origins[DAY])

    def test_errors_do_not_count_as_pending(self):
        pending = set()
        with patch.object(fd, "fetch_sse_etf_day", side_effect=TimeoutError):
            fd.repair_sse_day({"510300"}, DAY, {}, {}, pending)
        self.assertFalse(pending)
        for payload, expected in [([{"metadata": {"catalogid": "scsj_fund_jjgm"}, "data": []}], {"159919"}),
                                  ([], set()), ([{"data": None}], set()), ([{"data": [{"size_date": DAY}]}], set())]:
            op.repair_szse_day(["159919"], DAY, {}, {}, pending=pending, delays=(0,),
                               http_get=lambda *a, **k: json.dumps(payload))
            self.assertEqual(pending, expected)

    def test_pending_expires_and_cannot_hide_other_gaps(self):
        stats = dict(date=DAY, pending=["510300"], SSE={"missing": ["510300"]}, SZSE={"missing": []})
        self.assertEqual(fd.disclosure_state(stats, time_at("00:37","2026-12-22")), "pending")
        self.assertEqual(fd.disclosure_state(stats, time_at("09:30","2026-12-22")), "missing")
        stats["SZSE"]["missing"].append("159919")
        self.assertEqual(fd.disclosure_state(stats, time_at("21:00")), "missing")

    def test_pending_summary_does_not_hide_other_outages(self):
        sources = {"cn_etf": dict(disclosure_state="pending", status="partial", missing_fields=["份额披露未齐"],
                                  as_of=DAY, flow_as_of="2026-12-18", flow_total=17, target_flow_count=0),
                   "global": {"status":"fallback", "missing_fields":[]}}
        self.assertIn("0/17", fd.compute_global_health(sources)[1])
        sources["global"]["missing_fields"].append("成交量缺失")
        self.assertIn("成交量缺失", fd.compute_global_health(sources)[1])


class ScheduleChecks(unittest.TestCase):
    def setUp(self):
        self.rows = [dict(code=e["code"], shares_as_of=DAY, flow_as_of=DAY,
                          flow_shares_yi=5, net_flow_yi=0) for e in fd.CORE_CN_ETFS]
        self.meta = dict(release=fd.RELEASE, collection_started_at=time_at("16:32").isoformat(),
                         market_dates={"CN":DAY, "HK":DAY, "US":"2026-12-18"},
                         sources={k: {"status":"ok"} for k in ("cn_etf","bonds","southbound","global")})
        self.pack = dict(meta=self.meta,cn_etfs=self.rows)

    def test_push_and_manual_always_run(self):
        self.assertTrue(plan("", self.pack, time_at("23:55"))[0])
        self.assertTrue(plan("37 13 * * 1-5", self.pack, time_at("21:40"))[0])

    def test_backstop_recovers_late_job_but_does_not_duplicate(self):
        for cron in ["27 8 * * 1-5","13 9 * * 1-5"]:
            self.assertFalse(plan(cron, self.pack, time_at("17:15"))[0])
        self.meta["market_dates"]["HK"] = "2026-12-18"
        self.assertTrue(plan("13 9 * * 1-5", self.pack, time_at("17:15"))[0])
        self.meta["market_dates"]["CN"] = "2026-12-18"
        self.meta["collection_started_at"] = time_at("09:19").isoformat()
        self.assertFalse(plan("53 1 * * 1-5", self.pack, time_at("09:55"))[0])
        self.assertTrue(plan("17 1 * * 1-5", self.pack, time_at("15:22"))[0])

    def test_window_after_midnight_checks_prior_close_and_zero_flows(self):
        for cron in ("43 14 * * 1-5","47 15 * * 1-5","37 16 * * 1-5"):
            at = time_at("01:15","2026-12-22")
            self.assertFalse(plan(cron, self.pack, at)[0])
            with patch.dict(self.rows[0], net_flow_yi=None):
                self.assertTrue(plan(cron, self.pack, at)[0])
            with patch.dict(self.rows[0], shares_as_of="2026-12-18"):
                self.assertTrue(plan(cron, self.pack, at)[0])

    def test_release_surfaces_match(self):
        self.assertEqual(fd.RELEASE, "18.0.0")
        for path in ("docs/index.html","docs/styles.css","docs/sw.js","README.md","scripts/build_preview.py",
                     "scripts/engines/weekly_brief.py",".github/workflows/update-data.yml","tests/check_preview.mjs"):
            self.assertIn(fd.RELEASE, (ROOT / path).read_text(encoding="utf-8"), path)

    def test_start_radar_launcher_check(self):
        sys.path.insert(0, str(ROOT))
        import start_radar
        port = start_radar.pick_port("127.0.0.1", 18788)
        self.assertGreaterEqual(port, 18788)
        self.assertEqual(start_radar.main(["--check", "--port", str(port)]), 0)
        self.assertEqual(start_radar.main(["--check", "--lan", "--port", str(port)]), 0)
        self.assertTrue(bool(start_radar.get_lan_ip()))
