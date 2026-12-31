"""Synthetic responses only. Never depend on today's market or network."""
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from engines.recovery import Recovery, nav_row
from ohlcv_providers import fetch_eastmoney_etf_nav_history as fetch_nav


class NavIntegrity(unittest.TestCase):
    def setUp(self):
        self.code = "000001"
        self.d, self.e = "2025-01-02", "2025-01-03"
        self.origins = {}
        self.recovery = Recovery()
        self.calls = 0

    def fetch(self, pages, cache):
        def get(url, **kwargs):
            self.calls += 1
            return json.dumps({"Data": {"LSJZList": pages[self.calls-1]}})
        return fetch_nav([self.code, self.code], cache, http_get=get, recovery=self.recovery,
                         through=self.e, origins=self.origins)

    def test_quarantine_cross_page_mismatch(self):
        first = {"FSRQ": self.d, "DWJZ": "1.23"}
        second = [dict(first, DWJZ="2.23"), dict(first, FSRQ=self.e)]
        cache, count = self.fetch([[first]*20, second], {})
        self.assertEqual(self.calls, 2)
        self.assertEqual(cache, {self.e: {self.code: 1.23}})
        self.assertEqual((count, self.recovery.counts["conflict"]), (1, 1))
        self.recovery.days = {self.code: [self.d, self.e]}
        self.recovery.repair_nav(cache, self.origins, fetch=lambda *_: {self.d: 1, self.e: 1.23})
        self.assertNotIn(self.d, cache)

    def test_invalid_rows_never_fill(self):
        valid = {"FSRQ": self.d, "DWJZ": 1}
        invalid = [dict(valid, DWJZ=v) for v in (True, 0, -7, "inf", "nan", None)]
        invalid.extend([dict(valid, FCODE="000002"), dict(valid, FSRQ="2025-02-30"),
                        dict(valid, FSRQ=self.d+"invalid")])
        for row in invalid:
            with self.assertRaises((ValueError, TypeError)):
                nav_row(row, self.code)
        invalid.append(dict(valid, FSRQ="2025-01-04"))
        self.assertEqual(self.fetch([invalid], {}), ({}, 0))

    def test_cache_preserves_verified_and_repairs_zero(self):
        cache = {self.d: {self.code: 1}, self.e: {self.code: 0}}
        rows = [{"FSRQ": d, "DWJZ": 2} for d in cache]
        self.fetch([rows], cache)
        self.assertEqual(cache, {self.d: {self.code: 1}, self.e: {self.code: 2}})
        self.assertEqual(self.recovery.counts["conflict"], 1)

    def test_backup_cannot_confirm_itself(self):
        self.recovery.days = {self.code: [self.d, self.e]}
        cache = {self.d: {self.code: 1}, self.e: {self.code: 0}}
        self.origins[self.d] = {self.code: "新浪基金"}

        def backup(*args):
            return {self.d: 1, self.e: 2}
        self.recovery.repair_nav(cache, self.origins, fetch=backup)
        self.assertEqual(cache[self.e][self.code], 0)
        self.fetch([[{"FSRQ": self.d, "DWJZ": 1}]], cache)
        self.assertNotIn(self.code, self.origins[self.d])
        self.recovery.repair_nav(cache, self.origins, fetch=backup)
        self.assertEqual(cache[self.e][self.code], 2)
        self.assertEqual(self.origins[self.e][self.code], "新浪基金")
