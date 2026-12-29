"""Provider boundaries, publication dates and point-in-time performance."""
import json
import sys
import unittest
from datetime import date, timedelta
from pathlib import Path
from unittest.mock import Mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from engines import company_library as lib

CODE = "600519"
DAY = "2026-12-25"


def annual(year):
    return {"SECURITY_CODE":CODE, "REPORT_DATE":f"{year}-12-31", "NOTICE_DATE":f"{year+1}-03-01",
            "PARENTNETPROFIT":5, "KCFJCXSYJLR":4, "ROEJQ":8, "NETCASH_OPERATE_PK":10, "NCO_NETPROFIT":2}


def payout(day, value, **overrides):
    return dict({"SECURITY_CODE":CODE, "NOTICE_DATE":day, "EX_DIVIDEND_DATE":day,
                 "ASSIGN_PROGRESS":"实施分配", "PRETAX_BONUS_RMB":value}, **overrides)


class LibraryTests(unittest.TestCase):
    def test_require_complete_pages(self):
        response = lambda count: json.dumps(dict(result=dict(count=count, pages=2, data=[{"x":1}])))
        self.assertEqual(len(lib.fetch_rows("demo","ALL","",get=Mock(return_value=response(2)))),2)
        with self.assertRaises(ValueError):
            lib.fetch_rows("demo","ALL","",get=Mock(return_value=response(3)))

    def test_five_annual_reports_as_known_then(self):
        raw = {y:[annual(y)] for y in range(2020,2026)}
        self.assertEqual([r["year"] for r in lib.annuals(CODE,"2026-01-01",raw)],list(range(2020,2025)))
        raw[2023][0]["UPDATE_DATE"]="2027-01-01"
        raw[2024][0]["NOTICE_DATE"]="bad"
        rows=lib.annuals(CODE, DAY, raw)
        self.assertEqual([r["year"] for r in rows],list(range(2021,2026)))
        self.assertNotIn("profit",rows[2])
        self.assertNotIn("profit",rows[3])
        self.assertEqual(rows[-1]["core"],4)

    def test_ex_dates_and_special_dividends(self):
        rows=[payout("2025-12-25", 20),payout("2026-06-26",280.2423),
              payout("2026-12-18",256), payout("2026-12-18",256),
              payout("2026-12-19",300,ASSIGN_PROGRESS="董事会决议通过"),payout("2026-12-29",300),
              payout("2023-12-20",191.06)]
        result=lib.dividends(CODE,DAY,rows,1531.49)
        self.assertEqual(result["ttm"],53.62423)
        self.assertAlmostEqual(result["yield_pct"],3.5014)
        self.assertEqual(len(result["events"]),5)
        self.assertEqual(result["events"][-1]["cash"],21.91)
        self.assertIsNone(lib.dividends(CODE,DAY,[],15))

    def test_split_and_no_quote_do_not_imply_yield(self):
        self.assertIsNone(lib.dividends(CODE,DAY,[payout(DAY,10)],None)["yield_pct"])
        split = lib.dividends(CODE,DAY,[payout(DAY,10,BONUS_IT_RATIO=4)],15)
        self.assertIsNone(split["yield_pct"])
        self.assertFalse(split["comparable"])

    def test_peers_exclude_self_losses_missing_and_outliers(self):
        peers = {n:dict(pe=x) for n,x in enumerate([100,-3,0,None,10,12,18,22,30])}
        comp=lib.compare(peers,0,"pe",positive=True)
        self.assertEqual(comp,dict(n=5,low=12,median=18,high=22))
        del peers[5]
        self.assertEqual(lib.compare(peers,0,"pe",positive=True),dict(n=4))
        self.assertEqual(lib.compare(peers,0,"pe")["n"],6)

    def test_no_wrong_period_or_stale_quote(self):
        row=dict(SECURITY_CODE=CODE,BOARD_NAME="行业",TRADE_DATE="2026-12-24",PE_TTM=12)
        raw={"market":[row],"quality":[dict(row,REPORTDATE="2026-06-30",NOTICE_DATE="2026-08-01",WEIGHTAVG_ROE=8)]}
        card=next(c for c in lib.research(DAY,[],raw,"2026-09-30")["cards"] if c["code"]==CODE)
        self.assertIsNone(card["pe"])
        self.assertIsNone(card["quality"]["roe"]["value"])

    def test_reuse_without_reselecting_and_retry_partial(self):
        old=dict(day=DAY,period=None,errors=[],cards=[dict(annual=[])])
        doc=dict(day=DAY,status="insufficient",issues=[])
        fetch=Mock(return_value=dict(errors=["peers"]))
        lib.load_library(doc,dict(library=old),source=fetch)
        fetch.assert_not_called()
        lib.load_library(doc,dict(library=old),source=fetch,refresh=True)
        self.assertEqual(doc["library"],old)
        fetch.assert_called_once()


class TrackingTests(unittest.TestCase):
    def setUp(self):
        self.days=[(date(2026,1,1)+timedelta(days=i)).isoformat() for i in range(85)
                   if (date(2026,1,1)+timedelta(days=i)).weekday()<5]
        self.pick=dict(day=self.days[0],code=CODE,name="测试公司",prices=[[self.days[0],200]])

    def curves(self,code,day):
        return [(d,100+i*(1 if code==lib.BENCHMARK else 2)) for i,d in enumerate(self.days)]

    def test_no_backfill_or_future_returns(self):
        fetch=Mock()
        result=lib.tracking(self.days[0],[self.pick],[],self.days,fetch)
        self.assertEqual(result[0]["windows"],{})
        fetch.assert_not_called()
        self.assertFalse(lib.tracking(self.days[0],[],[],self.days,fetch))

    def test_adjusted_both_endpoints_due_only_and_freeze(self):
        report=lib.tracking(self.days[5],[self.pick],[],self.days,self.curves)
        self.assertEqual(set(report[0]["windows"]),{"1","5"})
        self.assertEqual(report[0]["windows"]["5"],dict(day=self.days[5],stock=10,benchmark=5))
        fetch=Mock()
        self.assertEqual(report,lib.tracking(self.days[5],[self.pick],report,self.days,fetch))
        fetch.assert_not_called()
        more=lib.tracking(self.days[60],[],report,self.days,self.curves)
        self.assertEqual(len(more[0]["windows"]),4)
        self.assertEqual(len(report[0]["windows"]),2)

    def test_suspended_day_not_shifted(self):
        def missing(code,day):
            return [r for r in self.curves(code,day) if code!=CODE or r[0]!=self.days[1]]
        rows=lib.tracking(self.days[5],[self.pick],[],self.days,missing)
        self.assertNotIn("stock",rows[0]["windows"]["1"])
        self.assertEqual(rows[0]["windows"]["5"]["stock"],10)
        retry=lib.tracking(self.days[6],[],rows,self.days,self.curves)
        self.assertEqual(retry[0]["windows"]["1"]["stock"],2)
