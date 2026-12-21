import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import fetch_data as fd


class ShareRepairTests(unittest.TestCase):
    def test_windows_skip_complete_dates_and_limit_range(self):
        days = ["2026-11-06", "2026-11-09", "2026-11-10", "2026-11-11", "2026-11-12"]
        cached = {days[-1]: {"159915": 120}}
        windows = fd.missing_share_windows(days, cached, {"159915"})
        self.assertEqual([(a.day, b.day) for a, b in windows], [(9, 11), (6, 6)])

    def test_retry_only_gaps_and_never_overwrite_verified_values(self):
        calls = []
        def fetch(start_date, end_date, symbol):
            calls.append((start_date, end_date))
            if start_date != end_date:
                raise ConnectionResetError("interrupted exchange response")
            date = "2026-12-" + start_date[-2:]
            rows = [{"代码": code, "日期": date, "基金份额(万份)": 1500000}
                    for code in ["159915", "159338", "159919", "999999"]]
            rows.append(dict(rows[0], 日期="2026-12-15"))
            return SimpleNamespace(empty=False, columns=list(rows[0]), iterrows=lambda: enumerate(rows))
        dates = ["2026-12-10", "2026-12-11"]
        cache = {dates[0]: {"159915": 175}}
        origins = {}
        with patch.dict(sys.modules, akshare=SimpleNamespace(fund_scale_daily_szse=fetch)), \
             patch.object(fd, "fetch_sse_etf_day", return_value={}), \
             patch.object(fd, "repair_szse_day", return_value=set()), \
             patch.object(fd, "fetch_szse_direct_etf_shares", return_value=(cache, 0)):
            result, _ = fd.fetch_official_etf_shares_history(dates, cache, origins)
        self.assertEqual(len(calls), 3)
        self.assertEqual(set(result), set(dates))
        self.assertEqual(result[dates[0]], {"159915": 175, "159338": 150, "159919": 150})
        self.assertNotIn("159915", origins[dates[0]])
        self.assertEqual(result[dates[1]]["159915"], 150)
