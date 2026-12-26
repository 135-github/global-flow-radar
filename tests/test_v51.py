import json
import sys
import tempfile
import unittest
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import fetch_data as fd
from sessions import closed_through, flow_day


def bars(*days):
    return [[day, 9, 11, 8, 10, 100] for day in days]


class TestCompletedSessions(unittest.TestCase):
    def test_us_dst_buffer_weekend_and_early_close(self):
        for stamp, expected in [
            ("2026-12-17T23:16:20+08:00", "2026-12-16"),
            ("2026-12-17T21:14:59+00:00", "2026-12-16"),
            ("2026-12-17T21:15:00+00:00", "2026-12-17"),
            ("2026-07-02T20:15:00+00:00", "2026-07-02"),
            ("2026-07-06T14:00:00+00:00", "2026-07-02"),
            ("2026-11-27T18:15:00+00:00", "2026-11-27"),
            ("2026-12-26T19:00:00+00:00", "2026-12-24"),
        ]:
            self.assertEqual(closed_through("US", "SPY", datetime.fromisoformat(stamp)), expected, stamp)

    def test_asian_close_and_overnight_bars(self):
        t = datetime.fromisoformat("2026-12-24T15:15:00+08:00")
        self.assertEqual(closed_through("CN", "510300", t), "2026-12-24")
        self.assertEqual(closed_through("CN", "USDCNY", t), "2026-12-23")
        self.assertEqual(closed_through("HK", "HSI", t), "2026-12-24")
        self.assertEqual(closed_through("HK", "HSI", t.replace(hour=12)), "2026-12-23")
        self.assertEqual(closed_through("HK", "HSI", t.replace(day=23, hour=16)), "2026-12-22")

    def test_older_primary_prefers_fresh_backup_and_excludes_partial(self):
        days = ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"]
        with tempfile.TemporaryDirectory() as td:
            p = Path(td)
            (p / "SPY.json").write_text(json.dumps({"bars": bars(*days)}))
            def select(backup):
                return fd.fetch_daily_bars_with_fallback(
                    symbol_id="SPY", yf_symbol="SPY", hist_dir=p, closed_through=days[-2],
                    yf_fn=lambda *a, **k: bars(*days[:3]), yf_direct_fn=lambda *a, **k: backup)
            data, source, fallback, cached = select(bars(*days))
            self.assertEqual(data[-1][0], days[-2])
            self.assertTrue(fallback and not cached)
            self.assertIn("Direct", source)
            data, _, _, cached = select(bars(*days[:2]))
            self.assertTrue(cached)
            self.assertEqual(data, bars(*days[:-1]))

    def test_missing_intermediate_session_rejected(self):
        old = bars("2026-12-15", "2026-12-16", "2026-12-17")
        with tempfile.TemporaryDirectory() as td:
            p = Path(td)
            (p / "X.json").write_text(json.dumps({"bars": old}))
            data, _, _, cached = fd.fetch_daily_bars_with_fallback(
                symbol_id="X", yf_symbol="X", hist_dir=p, closed_through="2026-12-18",
                yf_fn=lambda *a, **k: old[:-1] + bars("2026-12-18"), yf_direct_fn=lambda *a, **k: [])
            self.assertTrue(cached)
            self.assertEqual(data, old)

    def test_disclosure_delay_and_minority_do_not_move_anchor(self):
        days = ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17"]
        tracked = set(range(17))
        shares = {days[0]: dict.fromkeys(tracked, 1), days[-1]: dict.fromkeys(range(8), 1)}
        self.assertEqual(flow_day(days, shares, tracked, days[0]), days[0])
        shares[days[-1]][8] = 1
        self.assertEqual(flow_day(days, shares, tracked, days[0]), days[-1])

    def test_only_exact_reviewed_pair_can_resume(self):
        args = ("510310", "2026-10-14", "2026-10-15", 121.569, 167.262)
        self.assertEqual(fd.reviewed_change(*args)["exchange"], "SSE")
        self.assertIsNone(fd.reviewed_change(*args[:-1], 167.263))
        self.assertIsNone(fd.reviewed_change("510300", *args[1:]))
        self.assertIsNone(fd.reviewed_change(args[0], "2026-10-13", *args[2:]))

    def test_no_mixing_index_volume_units(self):
        original = bars(*(str(i) for i in range(50)))
        reference = [b[:5] + [200] for b in original]
        result = fd.index_volumes(original, reference[1:])
        self.assertIsNone(result[0][5])
        self.assertEqual(result[-1][5], 200)
        self.assertEqual(original[-1][5], 100)
        self.assertIsNone(fd.index_volumes(original, reference[:-1]))
        reference[-1][4] = 90
        self.assertIsNone(fd.index_volumes(original, reference))

    def test_verified_index_cache_needs_matching_close_date_and_unit(self):
        from unittest.mock import patch

        primary = bars(*(str(i) for i in range(50)))
        for sid, unit in fd.INDEX_UNITS.items():
            meta = {"id": sid, "qt": sid, "vol_mult": 1}
            saved = {"unit": unit, "rows": {b[0]: [10, 123400] for b in primary}}
            with patch.object(fd, "fetch_tencent_fqkline_daily", side_effect=TimeoutError) as fetch:
                result, origin = fd.verified_index_bars(meta, primary, "Yahoo Finance", saved)
                fetch.assert_not_called()
                self.assertIn("同日", origin)
                self.assertEqual(result[-1][5], 123400)
                self.assertEqual(primary[-1][5], 100)
                wrong, _ = fd.verified_index_bars(meta, primary, "Yahoo Finance", dict(saved, unit="invalid"))
                self.assertTrue(all(b[5] is None for b in wrong))
                shifted, _ = fd.verified_index_bars(meta, primary + bars("50"), "Yahoo Finance", saved)
                self.assertIsNone(shifted[-1][5])
                self.assertEqual(shifted[-2][5], 123400)
                saved["rows"]["49"][0] = 11
                corrected, _ = fd.verified_index_bars(meta, primary, "Yahoo Finance", saved)
                self.assertIsNone(corrected[-1][5])

    def test_verified_index_can_add_new_sessions(self):
        from unittest.mock import patch

        primary = bars(*(str(i) for i in range(50)))
        quote = {"id": "000001", "vol_mult": 100, "qt": "sh000001"}
        with patch.object(fd, "fetch_tencent_fqkline_daily", return_value=[b[:5]+[987600] for b in primary]):
            result, _ = fd.verified_index_bars(quote, primary, "Yahoo Finance", {})
        packed = fd.index_volume_cache({"000001": {"bars": result, "volume_unit": "shares"}})
        self.assertEqual(packed["000001"]["rows"]["49"], [10, 987600])

    def test_hsi_long_history_cannot_show_reported_shares_as_hkd(self):
        from engines.columnar_history import encode_columnar, update_long_history_lake

        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            file = root / "HSI.col.json"
            raw = bars("2026-12-22", "2026-12-23", "2026-12-24")
            file.write_text(json.dumps(encode_columnar("HSI", raw, source="Yahoo", batch_id="old")))
            recent = {"HSI": {"bars": [raw[-1][:5] + [93402677647]], "volume_unit": "HKD"}}
            update_long_history_lake(root, [{"id": "HSI"}], recent, batch_id="new", max_refresh_per_run=0)
            output = json.loads(file.read_text(encoding="utf8"))
            self.assertEqual(output["volume_unit"], "HKD")
            self.assertEqual(output["vol"], [0, 0, 93402677647])
