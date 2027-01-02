"""Regression tests for dated HK quotes and public look-through evidence."""
import json
import sys
import unittest
from pathlib import Path
from unittest.mock import Mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT/"scripts"))
from engines import data_trust, fund_paths as paths, hk_quotes as hk
from trust_summary import summary


class HongKongCloses(unittest.TestCase):
    day = "2026-12-30"
    row = ["2026-12-30",22.58,23,22.58,22.92,556917970]
    bars = [["2026-12-28",22.86,22.88,22.5,22.54,356954054],
            ["2026-12-29",22.72,22.84,22.64,22.66,426311930]]
    raw = ("DAILY QUOTATIONS DATE: 30 DEC 2026\nPRV.CLO./ ASK HIGH SHARES TRADED/\n"
           " CLOSING BID LOW TURNOVER\n 2800 TRACKER FUND HKD 22.66 22.94 23.00 556,917,970\n"
           " 22.92 22.90 22.58 12712000000\n")

    def test_cached_and_missing(self):
        for line_break in ["\n","\r\n","\r\r\n"]:
            q = hk.parse(self.raw.replace("\n",line_break), self.day)["2800"]
            recent = Mock(return_value=self.bars+[self.row])
            self.assertEqual(hk.confirm("2800",self.day,self.bars+[self.row],q,recent)[-1],self.row)
            recent.assert_not_called()
            self.assertEqual(hk.confirm("2800",self.day,self.bars,q,recent)[-1],self.row)
            recent.assert_called_once_with("hk02800",recent=12,adjusted=False,timeout=6)

    def test_no_invented_open_bad_volume_or_wrong_day(self):
        q = hk.parse(self.raw,self.day)["2800"]
        self.assertIsNone(hk.confirm("2800",self.day,self.bars,q,Mock(return_value=[])))
        for idx,val in [(1,23.5),(2,24),(3,22),(4,22.87),(5,500)]:
            row = list(self.row)
            row[idx] = val
            self.assertIsNone(hk.confirm("2800",self.day,self.bars+[row],q,None))
        with self.assertRaises(ValueError):
            hk.parse(self.raw,"2026-12-29")
        self.assertFalse(hk.parse(self.raw.replace("TRACKER FUND","OTHER"),self.day))

    def test_alert_preserves_both_dates_and_explicit_recovery(self):
        row = dict(key="market/2800",name="2800",as_of="2026-12-29",expected=self.day,
                   state="error",note="missing")
        active,changes = data_trust.transitions([row],{})
        self.assertEqual(active[0]["expected"],self.day)
        self.assertFalse(data_trust.transitions([row],dict(alerts=active))[1])
        doc = dict(target=self.day,batch_id="test",coverage=dict(total=0,shares=0,flow=0,nav=0),
                   changes=changes,actions={},gaps=dict(total=0),alerts=active,counts=dict(pending=0))
        message,notices = summary(doc,False)
        for text in [message,notices[0]]:
            self.assertIn("应有收盘 2026-12-30",text)
            self.assertIn("已有记录 2026-12-29",text)
        next_day = dict(row,expected="2026-12-31")
        self.assertEqual(data_trust.transitions([next_day],dict(alerts=active))[1][0]["change"],"changed")
        done = dict(row,as_of=self.day,state="verified",note="matched")
        change = data_trust.transitions([done],dict(alerts=active))[1][0]
        self.assertEqual((change["change"],change["as_of"],change["state"]),("resolved",self.day,"verified"))


class PublicDisclosures(unittest.TestCase):
    def test_lowvol_feeder_and_target_have_different_disclosure_rules(self):
        day = "2027-01-02"
        names = {"021550", "021551"}
        head = "基金主代码 021550 目标基金基本情况 基金主代码 159307 "
        body = "期末投资目标基金明细 基金名称 公允价值 占基金资产净值比例 100,000.00 94.53"
        self.assertEqual(paths.portion("021550", names, head + body), 94.53)
        with self.assertRaises(ValueError):
            paths.portion("021550", names, head.replace("159307","515180") + body)
        html = ("021550.html 截止至：2026-09-30<table><tr><th>股票代码</th><th>占净值</th></tr>"
                "<tr><td>1</td><td>600001</td><td>甲</td><td>0.00%</td></tr>"
                "<tr><td>2</td><td>600002</td><td>乙</td><td>0.00%</td></tr></table>")
        direct = lambda table: paths.positions("021550","cn",day,lambda _:table,direct=True)
        self.assertEqual(direct(html), ("2026-09-30", []))
        self.assertEqual(direct(html.replace("0.00%", "0.03%", 1))[1][0]["weight"], .03)
        for bad in [html.replace("021550","009051"),html.replace("600002","600001"),
                    html.replace("股票代码","债券代码"),html.replace("0.00%","--")]:
            with self.assertRaises(ValueError):
                direct(bad)
        with self.assertRaises(ValueError):
            paths.positions("159307","cn",day,lambda _:html.replace("021550","159307"))

    def test_share_registry_matches_collector(self):
        lines = (ROOT/"docs/js/fundPaths.js").read_text(encoding="utf8").splitlines()
        rows = [json.loads(s.strip().rstrip(",")) for s in lines if s.strip().startswith('["')]
        self.assertEqual({v[3]:(v[1],v[4],v[5]) for v in rows},paths.FAMILIES)
        codes = [k for v in rows for k in v[3:5] if k]
        self.assertEqual(len(codes),len(set(codes)))

    def test_reject_unavailable_announcements(self):
        with self.assertRaisesRegex(ValueError,"announcements unavailable"):
            paths.filing("000051","2026-12-31",lambda url:'{"ErrCode":-999,"Data":"unavailable"}')

    def test_filing_target_and_conflicts(self):
        names = {"000051","005658"}
        head = "基金主代码000051 基金主代码510330 "
        table = "投资目标基金明细 基金名称 公允价值 净值比例 123,456.78 92.95"
        self.assertEqual(paths.portion("000051",names,head+table*2),92.95)
        for text in [head.replace("510330","510300")+table,head+table+" "+table.replace("92.95","92.00")]:
            with self.assertRaises(ValueError):
                paths.portion("000051",names,text)
        with self.assertRaises(ValueError):
            paths.portion("000051",{"000051"},head+table)

    def test_bad_fields_cannot_publish(self):
        row = dict(day="2026-09-30",checked="2026-12-30",ref="AN202610271830986953",kind="gold",
                   etf="518850",portion=90.41,top=[],direct=[])
        paths.check("008701",row,row["checked"])
        for changes in [dict(amount=100),dict(day="2026-12-31"),dict(checked="2027-01-01"),
                        dict(etf="000001"),dict(ref="not a filing"),dict(kind="cn")]:
            with self.assertRaises(AssertionError):
                paths.check("008701",dict(row,**changes),row["checked"])

class HongKongContinuation(unittest.TestCase):
    day = "2026-12-31"

    def setUp(self):
        from datetime import datetime
        self.old = [[f"2026-12-{d}",10,11,9,10,100] for d in (21,22,23,24,28,29,30)]
        stamp = lambda d: int(datetime.fromisoformat(d+"T12:08:28+08:00").timestamp())
        self.meta = dict(symbol="3033.HK",currency="HKD",exchangeTimezoneName="Asia/Hong_Kong",
                         chartPreviousClose=10,regularMarketPrice=10,regularMarketTime=stamp(self.day))
        self.times = [stamp(b[0]) for b in self.old[:-1]]+[stamp(self.day)]
        self.row = [10,11,9,10,100]

    def get(self,url,timeout):
        one = url.endswith("=1d")
        times = self.times[-1:] if one else self.times
        quotes = {k:[v]*len(times) for k,v in zip(("open","high","low","close","volume"),self.row)}
        if not one:
            quotes["volume"][-1] = getattr(self,"other",100)
        data = dict(meta=self.meta,timestamp=times,indicators=dict(quote=[quotes]))
        return json.dumps({"chart":{"result":[data]}})

    def run_check(self):
        return hk.supplement("3033",self.day,self.old,self.get)

    def test_holiday_close_keeps_prior_even_if_provider_lost_yesterday(self):
        self.assertEqual(self.run_check(),self.old+[[self.day]+self.row])
        self.assertEqual(len(self.old),7)
        self.old.pop()
        self.assertIsNone(self.run_check())

    def test_inconsistent_data_never_overwrites_history(self):
        for changes in (dict(currency="USD"),dict(symbol="2828.HK"),
                        dict(regularMarketTime=self.times[-1]-3600)):
            saved = dict(self.meta)
            self.meta.update(changes)
            with self.assertRaises(ValueError):
                self.run_check()
            self.meta = saved
        self.other = 10000
        self.assertIsNone(self.run_check())
        self.other = 100
        self.meta["chartPreviousClose"] = 10.1
        self.assertIsNone(self.run_check())
        self.meta["chartPreviousClose"] = 10
        self.old[-2][4] = 11
        self.assertIsNone(self.run_check())
        self.old[-2][4] = 10
        self.row[4] = 0
        self.assertIsNone(self.run_check())
