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
                          flow_shares_yi=5, net_flow_yi=0, nav_as_of=DAY, nav=1.2) for e in fd.CORE_CN_ETFS]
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

    @patch("schedule_check.em_history")
    def test_nav_probe_is_exact_and_skips_complete_rows(self, get):
        cron, at = "37 16 * * 1-5", time_at("00:45", "2026-12-22")
        self.assertFalse(plan(cron, self.pack, at)[0])
        get.assert_not_called()
        row = next(x for x in self.rows if x["code"] == "513100")
        row["nav_as_of"] = "2026-12-18"
        get.return_value = {"2026-12-18": 1.2, DAY: 0}
        self.assertFalse(plan(cron, self.pack, at)[0])
        self.assertEqual(get.call_args.args[:3], ("513100", DAY, DAY))
        get.return_value = {DAY: 1.2}
        self.assertTrue(plan(cron, self.pack, at)[0])
        self.assertEqual(row["nav_as_of"], "2026-12-18")

    @patch("schedule_check.em_history")
    def test_nav_outage_does_not_mask_another_fund_or_force_a_refresh(self, get):
        cron, at = "43 14 * * 1-5", time_at("22:45")
        for row in self.rows:
            if row["code"] in ("513100", "513500"):
                row["nav"] = None
        get.side_effect = TimeoutError
        self.assertFalse(plan(cron, self.pack, at)[0])
        def lookup(code, *_):
            if code == "513100":
                raise TimeoutError
            return {DAY: 2.0}
        get.side_effect = lookup
        self.assertTrue(plan(cron, self.pack, at)[0])

    @patch("schedule_check.em_history")
    def test_probe_recent_gap_after_target_rollover(self, get):
        cron, at = "37 16 * * 1-5", time_at("00:50", "2026-12-22")
        self.pack["batch_id"] = "latest"
        date = "2026-12-18"
        gap = {"513100": {"nav": None, "shares": 1}}
        audit = dict(batch_id="old", target=DAY,
                     recent={DAY: {}, date: gap, "2026-12-17": {}, "2026-12-16":gap})
        self.assertFalse(plan(cron, self.pack, at, audit)[0])
        get.assert_not_called()
        audit["batch_id"] = "latest"
        get.return_value={DAY:1.8}
        self.assertFalse(plan(cron, self.pack, at, audit)[0])
        self.assertEqual(get.call_args.args[:3], ("513100", date, date))
        get.return_value={date:1.7}
        self.assertTrue(plan(cron, self.pack, at, audit)[0])
        gap["513100"]["nav"]=1.7
        self.assertFalse(plan(cron, self.pack, at, audit)[0])
        self.assertEqual(get.call_count,2)

    def test_release_surfaces_match(self):
        self.assertEqual(fd.RELEASE, "23.2.0")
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

    def test_cn_etf_split_and_spike_sanitizer(self):
        # Reproduce exact 512480 2:1 ETF split + stray 2x unadjusted Yahoo bar
        raw = [
            ["2026-06-25", 2.700, 2.775, 2.675, 2.774, 750000000],
            ["2026-06-26", 2.730, 2.811, 2.670, 2.747, 960000000],
            ["2026-06-29", 1.381, 1.456, 1.350, 1.454, 1930000000],
            ["2026-07-01", 1.503, 1.556, 1.450, 1.472, 1918000000],
            ["2026-07-02", 2.800, 2.867, 2.670, 2.700, 1095000000],
            ["2026-07-03", 1.322, 1.383, 1.303, 1.331, 1594000000],
        ]
        cleaned = op.sanitize_cn_etf_splits_and_spikes(raw, "512480")
        self.assertAlmostEqual(cleaned[0][4], 1.387, places=3)
        self.assertAlmostEqual(cleaned[1][4], 1.3735, places=2)
        self.assertAlmostEqual(cleaned[4][4], 1.350, places=3)
        self.assertEqual(cleaned[4][5], 2190000000)
        self.assertAlmostEqual(cleaned[-1][4], 1.331, places=3)
        for i in range(1, len(cleaned)):
            r = cleaned[i][4] / cleaned[i - 1][4]
            self.assertTrue(0.8 <= r <= 1.25, f"Unexpected residual jump ratio={r}")

        # 1:100 face-value conversion (e.g. 511090 / 511520)
        bond_raw = [
            ["2022-08-25", 1.000, 1.001, 0.999, 1.000, 10000000],
            ["2022-08-26", 100.01, 100.10, 99.95, 100.01, 100000],
            ["2022-08-29", 100.05, 100.15, 100.00, 100.10, 120000],
        ]
        bond_clean = op.sanitize_cn_etf_splits_and_spikes(bond_raw, "511520")
        self.assertAlmostEqual(bond_clean[0][4], 100.0, places=1)

        # Non-CN symbols (e.g. VIX / SLV) must remain completely untouched
        vix_raw = [
            ["2026-11-04", 16.0, 16.8, 15.8, 16.6, 0],
            ["2026-11-05", 22.0, 29.0, 21.5, 28.2, 0],
            ["2026-11-06", 24.0, 25.0, 17.0, 17.5, 0],
        ]
        self.assertEqual(op.sanitize_cn_etf_splits_and_spikes(vix_raw, "VIX"), vix_raw)

        # Verify published 5Y CN ETF history files contain zero residual split/spike glitches
        for fp in sorted((ROOT / "docs" / "data" / "history").glob("*.json")):
            if fp.stem[:2] not in ("15", "51", "56", "58"):
                continue
            bars = json.loads(fp.read_text(encoding="utf-8")).get("bars") or []
            for i in range(1, len(bars)):
                ratio = bars[i][4] / bars[i - 1][4]
                self.assertTrue(0.65 <= ratio <= 1.45, f"{fp.stem} {bars[i][0]} residual jump {ratio:.3f}")

    def test_ohlc_envelope_invariant_and_published_histories(self):
        # Upstream FX feeds can emit inverted High/Low relative to Open/Close
        glitched = [
            ["2025-11-04", 7.172, 7.120, 7.120, 7.172, 0],
            ["2026-06-09", 6.783, 6.783, 6.783, 6.766, 0],
        ]
        norm = op._normalize_bars(glitched, has_volume=False)
        self.assertEqual(norm[0], ["2025-11-04", 7.172, 7.172, 7.120, 7.172, 0])
        self.assertEqual(norm[1], ["2026-06-09", 6.783, 6.783, 6.766, 6.766, 0])

        # Every published 5Y history file must obey H >= max(O, C) and L <= min(O, C)
        for fp in sorted((ROOT / "docs" / "data" / "history").glob("*.json")):
            bars = json.loads(fp.read_text(encoding="utf-8")).get("bars") or []
            for b in bars:
                self.assertGreaterEqual(b[2], max(b[1], b[4]), f"{fp.stem} {b[0]} High < max(O,C)")
                self.assertLessEqual(b[3], min(b[1], b[4]), f"{fp.stem} {b[0]} Low > min(O,C)")
                self.assertLessEqual(b[3], b[2], f"{fp.stem} {b[0]} Low > High")
