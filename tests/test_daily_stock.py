"""Deterministic A-share profile checks, with no external providers."""
import json
import sys
import unittest
from datetime import date, timedelta
from pathlib import Path
from unittest.mock import Mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from engines import daily_stock as ds

DAY = "2026-12-25"
CODES = sorted(ds.POOL)


def bars(code, day):
    return [[(date.fromisoformat(day) - timedelta(days=i)).isoformat(), 100-i] for i in range(60, -1, -1)]


def sample(day):
    values = dict(profit=80, core=78, growth=3, sales_growth=1, revenue=500, cash=99, cash_ratio=1.1, debt=52)
    return [dict(SECURITY_CODE=code, SECURITY_NAME_ABBR="示例"+code, REPORT_DATE="2026-09-30",
                 NOTICE_DATE="2026-10-30", ROEJQ=i+1, **{ds.FIELDS[k]: v for k,v in values.items()})
            for i,code in enumerate(CODES)]


def edition(day=DAY, prev=None, reports=sample, prices=bars):
    return ds.edition(day, "batch", prev, get_reports=reports, get_prices=prices)


class DailyStockTests(unittest.TestCase):
    def test_latest_as_disclosed_and_no_hindsight(self):
        rows = sample(DAY)[:5]
        rows[0]["NOTICE_DATE"] = "2026-12-26"
        rows[1]["UPDATE_DATE"] = "2026-12-29"
        rows[2]["REPORT_DATE"] = "2026-03-31"
        rows[3]["NOTICE_DATE"] = "bad"
        self.assertEqual([r["code"] for r in ds.reports(DAY, rows)], [CODES[4]])

    def test_disclosure_gap_before_year_end_reports(self):
        self.assertTrue(ds.current_period("2027-04-30", "2026-09-30"))
        self.assertFalse(ds.current_period("2027-05-15", "2026-09-30"))
        self.assertFalse(ds.current_period("2026-12-25", "2026-06-30"))

    def test_thresholds_and_exclusions(self):
        rows = ds.reports(DAY, sample(DAY))
        changes = [dict(profit=0), dict(core=-1), dict(cash=0), dict(roe=0), dict(debt=66),
                   dict(cash_ratio=.79), dict(growth=None), dict(debt=float("nan")),
                   dict(name="*ST示例"), dict(name="示例退")]
        for row, changeset in zip(rows, changes):
            row.update(changeset)
        rows[-1].update(debt=65, cash_ratio=.8)
        group, valid = ds.rank(rows)
        self.assertEqual(len(group),len(rows)-4)
        self.assertEqual({p["code"] for p in valid}, set(CODES[len(changes):]))

    def test_comparable_period_and_missing_data(self):
        rows = ds.reports(DAY, sample(DAY))
        n = len(rows)//2
        for r in rows[:n]:
            r["period"] = "2026-06-30"
        group, valid = ds.rank(rows)
        self.assertEqual({r["period"] for r in group}, {"2026-09-30"})
        self.assertEqual(len(valid),n)
        self.assertFalse(ds.rank(rows[:n-1])[1])
        self.assertEqual(edition(reports=lambda day: [])["status"], "insufficient")

    def test_cash_cap_ties_and_risk(self):
        rows = ds.reports(DAY,sample(DAY))
        for r in rows:
            r["roe"] = 10
        rows[0].update(cash_ratio=2)
        rows[1].update(cash_ratio=20)
        _, picks = ds.rank(list(reversed(rows)))
        self.assertEqual(picks[0]["score"],picks[1]["score"])
        self.assertEqual(picks[0]["code"],CODES[0])
        self.assertTrue(all(ds.CONFIG["risks"][s["industry"]] for s in ds.POOL.values()))

    def test_repeat_idempotent_and_distinct_with_history(self):
        first = edition()
        self.assertEqual(first["issues"][0]["code"], CODES[-1])
        self.assertEqual(first["issues"][0]["medians"]["roe"], (len(CODES)+1)/2)
        unused = Mock(side_effect=AssertionError)
        doc = ds.edition(DAY, "next", first, get_reports=unused, get_prices=unused)
        unused.assert_not_called()
        self.assertEqual(doc, dict(first,batch_id="next"))
        for n in range(1,24):
            doc = edition((date.fromisoformat(DAY)+timedelta(days=n)).isoformat(),doc)
            self.assertEqual(doc["status"],"ready")
            self.assertEqual(doc["issues"][0]["code"],CODES[-1-(n%6)])
        self.assertEqual(len(doc["issues"]),20)
        with self.assertRaises(ValueError):
            edition(DAY,doc)

    def test_price_mismatch_retry_and_cache_expiry(self):
        first = edition()
        later = "2026-12-28"
        for transform in (lambda arr: arr[:-1], lambda arr: arr[-15:], lambda arr: arr+arr[-1:],
                          lambda arr: arr[:-1]+[[later,0]]):
            pending = edition(later,first,prices=lambda c,d:transform(bars(c,d)))
            self.assertEqual(pending["status"],"price_pending")
            self.assertEqual(pending["issues"],first["issues"])
        self.assertEqual(edition(later,pending)["status"],"ready")
        missing = Mock(side_effect=TimeoutError)
        cached = edition(later,first,missing)
        self.assertEqual(cached["issues"][0]["financials_as_of"], DAY)
        self.assertEqual(edition("2027-01-05",cached,missing)["status"],"insufficient")

    def test_no_forced_repeat(self):
        rows = sample(DAY)
        for r in rows[:-1]:
            r["KCFJCXSYJLR"] = -1
        result = edition("2026-12-28",edition(),lambda _:rows)
        self.assertEqual(result["status"],"cooldown")
        self.assertEqual(len(result["issues"]),1)

    def test_provider_filters_untraded_or_future_closes(self):
        response = {"data":{"sh600519":{"qfqday":[["2026-12-24",0,110,0,0,0],
                   [DAY,0,"111",0,0,12],["2026-12-28",0,99,0,0,15]]}}}
        self.assertEqual(ds.parse_prices(response["data"]["sh600519"]["qfqday"], DAY), [[DAY,111]])
        response["data"]["sh600519"]["qfqday"] = [[d,0,c,0,0,10] for d,c in bars(None,DAY)]
        fetch = Mock(side_effect=[TimeoutError(), json.dumps(response)])
        self.assertEqual(ds.closing_prices("600519", DAY, fetch), bars(None,DAY))
        self.assertEqual(fetch.call_count,2)
