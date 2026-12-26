"""Synthetic observations exercise future dates without publishing test predictions."""
import copy
import json
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from engines import hypotheses as h


class TrackingTests(unittest.TestCase):
    def setUp(self):
        self.doc = json.loads((ROOT / "docs/data/wealth.json").read_text(encoding="utf8"))
        self.doc.update(batch_id="first",generated_at="2026-12-26T12:00:00+08:00")
        for data in self.doc["sources"].values():
            data["state"] = "ok"
        for t in self.doc["trials"]:
            t.update(samples=[],controls=[])
        self.doc["prices"] = {s:[] for s in h.ASSETS}
        self.book = h.update(h.register(self.doc), self.doc, {}, {})
        self.macro = {"series":{}}

    def collect(self, day, markets=()):
        self.doc["generated_at"] = day+"T08:00:00+08:00"
        latest = {"global_markets": [dict(id=m,as_of=day) for m in markets]}
        self.book = h.update(self.book, self.doc, latest, self.macro)

    def test_no_historical_or_partial_month_credit(self):
        self.doc["trials"][3]["samples"] = [["2026-12", True, 7],["2027-01", True, 2]]
        self.collect("2027-01-31")
        self.assertEqual(self.book["items"][3]["records"],[])
        self.collect("2027-02-04")
        saved = self.book
        self.collect("2027-02-05")
        self.assertEqual(saved, self.book)
        self.assertEqual(self.book["items"][3]["score"]["total"],1)

    def test_missing_month_stalls_and_catches_up(self):
        t = self.doc["trials"][3]
        t["samples"] = [["2027-02",True,3]]
        self.collect("2027-03-20")
        self.assertEqual(self.book["items"][3]["records"],[])
        t["controls"] = [["2027-01",True,4]]
        self.doc["sources"]["TIC"]["state"] = "cached"
        self.collect("2027-03-21")
        self.assertEqual(self.book["items"][3]["pending"],["TIC"])
        self.doc["sources"]["TIC"]["state"] = "ok"
        self.collect("2027-03-22")
        item = self.book["items"][3]
        self.assertEqual((item["next"],item["score"]["total"]),("2027-03",1))
        self.assertEqual(len(item["records"]),2)

    def test_rounds_and_revisions_do_not_rewrite_first_result(self):
        t = self.doc["trials"][4]
        t["samples"] = [[h.shift("2027-01",i),i in (0,1,2,3,6,7,8),i] for i in range(13)]
        self.collect("2028-03-05")
        snap = copy.deepcopy(self.book["items"][4])
        self.assertEqual(snap["score"],{"rounds":[4,3],"passed":1,"count":1,"hits":0,"total":13})
        self.doc["batch_id"] = "correction"
        t["samples"][0] = ["2027-01",False,-6]
        self.collect("2028-03-06")
        self.collect("2028-03-07")
        new = self.book["items"][4]
        self.assertEqual(new["records"],snap["records"])
        self.assertEqual(new["score"],snap["score"])
        self.assertEqual(len(new["revisions"]),1)
        self.assertEqual(new["revisions"][0]["batch"],"correction")

    def test_fiscal_and_subsequent_company_year_order(self):
        self.doc["trials"][0]["samples"] = [["2027",True,-1]]
        self.doc["trials"][1]["samples"] = [["2026 "+t,t!="META",1] for t in reversed(h.TICKERS)]
        self.collect("2027-08-10")
        self.assertEqual(self.book["items"][0]["records"],[])
        self.assertEqual(self.book["items"][1]["next"], "2027 AMZN")
        self.collect("2028-02-28")
        fiscal, ai = self.book["items"][:2]
        self.assertEqual(fiscal["score"]["rounds"],[1])
        self.assertEqual(ai["score"]["rounds"],[3])
        self.assertEqual(ai["next"],"2028 MSFT")

    def test_bonds_lock_before_outcome_and_skip_unobserved_signal(self):
        self.macro["series"] = {k:{"rows":[["2026-10-30",0,0,3],["2027-01-29",0,0,2],
                                                ["2027-02-02",0,0,2]]}
                                 for k in ("us_credit_ratio","us_real_yields")}
        self.collect("2027-02-02")
        self.assertEqual(self.book["signals"]["2027-02"]["changes"],[-33.333,-1])
        self.macro = {}
        self.doc["trials"][5]["controls"] = [["2027-02",True,3]]
        self.doc["trials"][5]["samples"] = [["2027-03",True,5]]
        self.collect("2027-04-06",("SPY","TLT"))
        item = self.book["items"][5]
        self.assertEqual(item["score"]["total"],1)
        self.assertTrue(item["records"][0]["trigger"])
        self.assertTrue(item["records"][1]["missed"])

    def test_stale_market_gated_and_price_retained(self):
        self.doc["trials"][2]["samples"] = [["2027-01",False,-1]]
        self.doc["prices"]["GLD"] = [["2027-01",15],["2027-02",18]]
        self.collect("2027-02-05")
        self.assertEqual(self.book["prices"]["GLD"],{})
        self.macro = {"series":{"us_real_yields":{"rows":[["2027-02-02",1,0,2]]}}}
        self.collect("2027-02-06",("GLD",))
        self.doc["prices"]["GLD"][0][1] = 8
        self.collect("2027-02-07",("GLD",))
        self.assertEqual(self.book["prices"]["GLD"]["2027-01"]["close"],15)
        self.assertNotIn("2027-02",self.book["prices"]["GLD"])
        self.assertEqual(self.book["items"][2]["score"]["total"],1)

    def test_invalid_registry_and_score_rejected(self):
        with self.assertRaises(ValueError):
            h.update(None,self.doc,{}, {})
        for k,v in [("size",9),("next","2030"),("score",{})]:
            trial = copy.deepcopy(self.book)
            trial["items"][0][k] = v
            with self.assertRaises(ValueError):
                h.validate(trial,self.doc)
