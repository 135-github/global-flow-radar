"""Deterministic tests for V22 signals and holding-period selection."""
import copy
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from engines import decision as d


class DecisionTests(unittest.TestCase):
    def setUp(self):
        self.head = dict(batch_id="b",meta=dict(generated_at="2027-02-06T08:00:00+08:00",
                                              market_dates=dict(CN="2027-02-05")),cn_etfs=[])
        self.book = {"items":[dict(key=str(i),size=6,topic="x",outcome="x",pending=[],records=[],
                                  score=dict(rounds=[],count=0,hits=0,total=0)) for i in range(6)]}

    def test_distances_use_no_future_or_overlapping_forward_periods(self):
        x={d.shift("2022-01",i): [1,2,3,i] for i in range(60)}
        chosen=d.closest(x,"2026-12",3)
        self.assertEqual(len(chosen),5)
        self.assertEqual(chosen[0]["month"],"2026-09")
        self.assertTrue(all(a["end"]<=b["month"] or b["end"]<=a["month"]
                            for i,a in enumerate(chosen) for b in chosen[i+1:]))
        self.assertEqual(chosen,d.closest({**x,"2027-01":[999,9,99,999]},"2026-12",3))
        self.assertEqual(d.closest(x,"2022-02",3),[])

    def test_missing_month_end_rejected(self):
        rows=[["2027-01-28",15],["2027-02-01",20]]
        self.assertEqual(d.series(rows,1,"2027-02"),{})
        self.assertEqual(d.series(rows+[["2027-01-29",12]],1,"2027-02"),{"2027-01":12})

    def test_currency_conversion_and_no_fallback(self):
        def point(x):
            return {"bars":[["2027-01-29",0,0,0,x]]}
        h={k:point(v) for k,v in (("SPY",21),("2800",18),("510300",4),("USDHKD",8),("USDCNY",7))}
        report=d.build(self.head,{},h,{},dict(tracking=self.book),{})
        d.validate(report,self.head)
        self.assertEqual(report["prices"]["2800"]["2027-01"],15.75)
        self.assertEqual(report["prices"]["SPY"]["2027-01"],147)
        self.assertEqual(report["prices"]["510300"]["2027-01"],4)
        del h["USDCNY"]
        missing=d.build(self.head,{},h,{},dict(tracking=self.book),report)
        self.assertFalse(missing["prices"]["SPY"])
        self.assertEqual(missing["alerts"][0]["state"],"missing")
        self.assertFalse(missing["ready"])
        self.assertEqual(missing["changes"],[])

    def test_earnings_no_future_filings_or_revenue_proxy(self):
        r=dict(quality=dict(growth=dict(value=78)),annual=[dict(year=2024,notice="2025-01-05",profit=80),
              dict(year=2025,notice="2026-01-20",profit=75), dict(year=2026,notice="2027-04-10",profit=100)])
        c=d.research_signals(self.head,dict(library=dict(cards=[r])))["companies"]
        self.assertEqual((c["period"],c["growth_n"],c["growth"],c["pe_n"]),(2025,1,0,0))

    def test_deduplicated_status_and_recovery(self):
        self.head["cn_etfs"]=[dict(id="510300",flow_as_of="2027-02-05",net_flow_yi=-50)]
        def update(old):
            return d.build(self.head,{}, {},{},dict(tracking=self.book),old)
        doc=update({})
        self.assertEqual(doc["alerts"][3]["state"],"failed")
        self.assertFalse(doc["history"])
        self.head["cn_etfs"][0]["net_flow_yi"]=4
        next_doc=update(doc)
        self.assertEqual(next_doc["changes"][0]["after"],"clear")
        again=update(next_doc)
        self.assertEqual(again["changes"],[])
        self.assertEqual(again["history"],next_doc["history"])
        self.head["cn_etfs"][0]["flow_as_of"]="2027-01-29"
        self.assertEqual(update(again)["alerts"][3]["state"],"missing")

    def test_warning_failure_and_pending_rules(self):
        signals=d.research_signals(self.head,{})
        r=self.book["items"][0]
        r["score"].update(total=2,count=2,hits=0)
        def alerts():return d.alert_rules({"x":[2.5,.5,-2,-5]},"x",signals,self.book,True)
        self.assertEqual([x["state"] for x in alerts()[:2]],["failed","failed"])
        self.assertEqual(alerts()[4]["state"],"watch")
        self.assertEqual(alerts()[5]["state"],"pending")
        r["score"].update(total=3,count=3)
        self.assertEqual(alerts()[4]["state"],"failed")
        r["pending"].append("pending")
        self.assertEqual(alerts()[4]["state"],"missing")

    def test_alert_display_matches_browser_without_rounding_thresholds(self):
        features = {"x": [1.995, .245, -2.835, -4.995]}
        risk, rates = d.alert_rules(features, "x", d.research_signals(self.head, {}), self.book, True)[:2]
        self.assertEqual(risk["actual"], "信用 -2.84% · 美股 -5.00%")
        self.assertEqual(rates["actual"], "实际利率 2.00% · 通胀预期变化 +0.25 个百分点")
        self.assertEqual((risk["state"], rates["state"]), ("watch", "clear"))

    def test_reject_mixed_or_corrupt_snapshots(self):
        doc=d.build(self.head,{}, {},{},dict(tracking=self.book),{})
        with self.assertRaises(ValueError):
            d.validate(dict(doc,batch_id="bad"),self.head)
        bad=copy.deepcopy(doc)
        bad["matches"]["3"].append(dict(month="2027-02"))
        with self.assertRaises(ValueError):
            d.validate(bad,self.head)
