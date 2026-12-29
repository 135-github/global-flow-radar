"""Deterministic A-share profile checks, with no external providers."""
import json
import sys
import unittest
from datetime import date, timedelta
from pathlib import Path
from unittest.mock import Mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from engines import daily_stock as ds, compound

DAY = "2026-12-25"
CODES = sorted(ds.POOL)


def bars(code, day):
    return [[(date.fromisoformat(day) - timedelta(days=i)).isoformat(), 100-i] for i in range(60, -1, -1)]


def sample(day):
    values = dict(profit=80, core=78, growth=3, sales_growth=1, revenue=500, cash=99, cash_ratio=1.1, debt=52)
    return [dict(SECURITY_CODE=code, SECURITY_NAME_ABBR="示例"+code, REPORT_DATE="2026-09-30",
                 NOTICE_DATE="2026-10-30", ROEJQ=i+1, **{ds.FIELDS[k]: v for k,v in values.items()})
            for i,code in enumerate(CODES)]


def card(code):
    annual = [dict(year=y, notice=f"{y+1}-03-31", cash_notice=f"{y+1}-03-31",
                   profit=80, core=78, cash=99, capex=24, distributions=50, ratio=1.2, roe=14)
              for y in range(2021,2026)]
    events = [dict(day=f"{y}-06-10", cash=4) for y in range(2021,2027)]
    return dict(code=code, annual=annual, close=100, pe=14,
                quality=dict(roe=dict(value=12, median=8, n=6)),
                multiples=dict(pe=dict(n=6, median=18)),
                dividends=dict(comparable=True, events=events, ttm=4))


def edition(day=DAY, prev=None, reports=sample, prices=bars):
    doc = ds.edition(day, "batch", prev, get_reports=reports)
    doc["library"] = dict(day=day, period="2026-09-30", cards=[card(c) for c in CODES])
    compound.screen(doc, prev or {})
    ds.publish(doc, prices)
    compound.validate(doc)
    return doc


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
        self.assertEqual(edition(reports=lambda day: [])["status"], "research_pending")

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
        doc = ds.edition(DAY, "next", first, get_reports=unused)
        unused.assert_not_called()
        self.assertEqual(doc, dict(first,batch_id="next"))
        for n in range(1,24):
            doc = edition((date.fromisoformat(DAY)+timedelta(days=n)).isoformat(),doc)
            self.assertEqual(doc["status"],"watch")
            self.assertEqual(doc["screen"]["new"],[])
        self.assertEqual(doc["issues"],first["issues"])
        with self.assertRaises(ValueError):
            edition(DAY,doc)

    def test_price_mismatch_retry_and_cache_expiry(self):
        first = edition()
        later = "2026-12-28"
        for transform in (lambda arr: arr[:-1], lambda arr: arr[-15:], lambda arr: arr+arr[-1:],
                          lambda arr: arr[:-1]+[[later,0]]):
            prior = dict(first, screen=dict(first["screen"],seen=[CODES[-1]]))
            pending = edition(later,prior,prices=lambda c,d:transform(bars(c,d)))
            self.assertEqual(pending["status"],"price_pending")
            self.assertEqual(pending["issues"],first["issues"])
        self.assertEqual(edition(later,pending)["status"],"ready")
        missing = Mock(side_effect=TimeoutError)
        cached = edition(later,first,missing)
        self.assertEqual(cached["issues"][0]["financials_as_of"], DAY)
        self.assertEqual(edition("2027-01-05",cached,missing)["status"],"research_pending")

    def test_no_forced_repeat(self):
        rows = sample(DAY)
        for r in rows[:-1]:
            r["KCFJCXSYJLR"] = -1
        result = edition("2026-12-28",edition(),lambda _:rows)
        self.assertEqual(result["status"],"watch")
        self.assertEqual(len(result["issues"]),1)

    def test_cash_dividend_value_and_missing_checks_are_binding(self):
        doc = edition()
        def assess(c):
            return compound.evaluate(c, doc["issues"][0], True, DAY, "2026-09-30")["state"]
        self.assertEqual(assess(card(CODES[-1])), "pass")
        for key, value in [("core",0),("capex",140),("distributions",300),("cash_notice","2027-01-02")]:
            c = card(CODES[-1])
            c["annual"][-1][key] = value
            self.assertNotEqual(assess(c), "pass")
        for change in ({"pe":21}, {"close":160}, {"dividends":None},
                       {"quality":{}}, {"dividends":dict(ttm=4,comparable=True,events=[])}):
            self.assertNotEqual(assess(dict(card(CODES[-1]), **change)), "pass")

    def test_newly_qualified_and_dropped_but_no_recycling(self):
        def filtered(index):
            rows=sample(DAY)
            rows[index]["ZCFZL"] = 63
            return lambda _:rows
        first=edition(reports=filtered(-1))
        second=edition("2026-12-28",first,reports=filtered(-2))
        self.assertEqual(second["screen"]["new"],[CODES[-1]])
        self.assertEqual(second["screen"]["dropped"],[CODES[-2]])
        self.assertEqual(edition("2026-12-29",second)["status"],"watch")

    def test_price_conflict_blocks_publish_and_missing_batch_preserves_seen(self):
        prices=Mock(return_value=bars(None,DAY)[:-1]+[[DAY,102]])
        first=edition(prices=prices)
        self.assertEqual(first["status"],"price_pending")
        retry=edition(DAY,first)
        self.assertEqual(retry["status"],"ready")
        doc=edition("2026-12-28",retry,lambda day:[])
        self.assertFalse(doc["screen"]["complete"])
        self.assertEqual(edition("2026-12-29",doc)["status"],"watch")

    def test_provider_filters_untraded_or_future_closes(self):
        response = {"data":{"sh600519":{"qfqday":[["2026-12-24",0,110,0,0,0],
                   [DAY,0,"111",0,0,12],["2026-12-28",0,99,0,0,15]]}}}
        self.assertEqual(ds.parse_prices(response["data"]["sh600519"]["qfqday"], DAY), [[DAY,111]])
        response["data"]["sh600519"]["qfqday"] = [[d,0,c,0,0,10] for d,c in bars(None,DAY)]
        fetch = Mock(side_effect=[TimeoutError(), json.dumps(response)])
        self.assertEqual(ds.closing_prices("600519", DAY, fetch), bars(None,DAY))
        self.assertEqual(fetch.call_count,2)
