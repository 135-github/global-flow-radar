"""Evidence and calendar guards for share class comparisons."""
import json
import sys
import unittest
from datetime import date, datetime, timedelta
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/"scripts"))
from engines import fund_compare as fc


def script(prices):
    rows, ac = [], []
    for i,(unit,acc,marker) in enumerate(prices):
        stamp = int((datetime(2026,1,1,tzinfo=fc.CST)+timedelta(days=i)).timestamp()*1000)
        rows.append(dict(x=stamp, y=unit, equityReturn=0, unitMoney=marker))
        ac.append([stamp,acc])
    return 'var fS_code="000051";var Data_netWorthTrend='+json.dumps(rows)+';var Data_ACWorthTrend='+json.dumps(ac)


class ShareCompare(unittest.TestCase):
    def test_dividend_and_placeholder_zero(self):
        raw = script([(1,1,""),(1.02,1.02,""),(.92,1.02,"分红"),(.966,1.066,""),(2,2,"")])
        rows,nav=fc.nav_history(raw,"000051","2026-01-04")
        self.assertEqual(nav,.966)
        self.assertEqual(len(rows),4)
        self.assertAlmostEqual(rows[1][1],.02)
        self.assertAlmostEqual(rows[2][1],0)
        self.assertAlmostEqual(rows[3][1],.05)

    def test_do_not_bridge_unsupported_events(self):
        raw=script([(1,1,""),(.6,1,""),(.61,1.01,"")])
        series,_=fc.nav_history(raw,"000051","2026-12-30")
        self.assertEqual(len(series),2)
        self.assertEqual(series[0][1],0)
        with self.assertRaises(ValueError):
            fc.nav_history(raw,"110020","2026-12-30")

    def test_same_calendar_and_daily_drawdown(self):
        start=date(2025,1,1)
        s=[(start+timedelta(days=n),{0:0.10,2:-.2,3:.25}.get(n,0)) for n in range(370)]
        windows=fc.periods({"A":s,"B":s[:-4],"C":s[77:]})
        self.assertEqual(set(windows),{"1"})
        w=windows["1"]
        self.assertEqual(w["dates"][0],"2025-01-01")
        self.assertEqual(w["dates"][-1],"2026-01-01")
        self.assertEqual(set(w["rows"]),{"A","B"})
        self.assertEqual(w["rows"]["A"]["total"],0)
        self.assertEqual(w["rows"]["A"]["drawdown"],-20)
        self.assertEqual(w["rows"]["A"]["curve"],[100]*len(w["dates"]))
        self.assertFalse(fc.periods({"broken":s[:100]+s[125:]}))

    def test_match_index_date_price_and_missing_te(self):
        html=("<title>基金(000051)基金净值</title> 单位净值 (2026-12-30) 1.3456 "
              "跟踪标的：沪深300指数 | 年化跟踪误差：-- 近1年：-4.01%")
        def read(h):
            return fc.snapshot(h,"000051","2026-12-30",1.3456)
        self.assertEqual(read(html),(None,-4.01))
        for phrase in ["沪深300指数","1.3456","2026-12-30","000051"]:
            with self.assertRaises(ValueError):
                read(html.replace(phrase,"different"))

    def test_publication_gap_uses_the_last_common_date_only(self):
        html=("<title>基金(000051)基金净值</title> 单位净值 (2027-01-04) 1.3500 "
              "跟踪标的：沪深300指数 | 年化跟踪误差：0.45% 近1年：-4.01%"
              "<table>日期 单位净值 累计净值 日增长率 01-04 1.3500 1.3510 0.30% "
              "12-31 1.3456 1.3466 -0.42%</table>")
        def read(text, day="2027-01-04"):
            return fc.snapshot(text,"000051","2026-12-31",1.3456,day=day)
        self.assertEqual(read(html),(.45,None))
        for bad in [html.replace("1.3456","1.3457"),html.replace("12-31","12-30"),
                    html.replace("01-04 1.3500","01-04 1.3400"),html.replace("单位净值 累计","收益率 累计"),
                    html.replace("000051","110020"),html.replace("2027-01-04","2027-02-04")]:
            with self.assertRaises(ValueError):
                read(bad)
        with self.assertRaises(ValueError):
            read(html,"2026-12-31")
        with self.assertRaises(ValueError):
            read(html.replace("2027-01-04","2026-12-31"))

    def test_daily_includes_common_five_year_anchor_when_peer_lags(self):
        start = date(2021, 12, 30)
        end = date(2026, 12, 31)
        path = [(start+timedelta(days=i),0.) for i in range((end-start).days+1)]
        histories = {"000051": (path,1), "110020": (path[:-1],1)}
        result = dict(day=end.isoformat(),errors=[])
        with patch.object(fc,"GROUPS",{"large":("沪深300指数","000051 110020")}), patch.object(
                fc,"CODES",{"000051":"large","110020":"large"}), patch.object(fc,"snapshot",return_value=(1,None)):
            fc.attach(result,{},lambda url:"",histories)
            fc.validate(result)
            block=result["comparison"]
            self.assertEqual(block["groups"]["large"]["5"]["dates"][0],start.isoformat())
            self.assertEqual(block["daily"]["000051"][0][0],start.isoformat())
            self.assertEqual(block["daily"]["000051"][-1][0],end.isoformat())

    def test_isolated_failure_and_reuse(self):
        from unittest.mock import Mock
        day="2026-12-30"
        start=date(2025,12,30)
        values=[(start+timedelta(days=i),0.0) for i in range(366)]
        def mock_get(url):
            if "110020" in url:
                raise OSError()
            return "<title>基金(000051)基金净值</title>单位净值 (2026-12-30) 1.0000 跟踪标的：沪深300指数 | 年化跟踪误差：1.2%"
        with patch.object(fc,"GROUPS",{"large":("沪深300指数","000051 110020")}),patch.object(
                fc,"CODES",{"000051":"large","110020":"large"}):
            result=dict(day=day,errors=[])
            fc.attach(result,{},mock_get,{"000051":(values,1)})
            fc.validate(result)
            self.assertEqual(set(result["comparison"]["info"]),{"000051"})
            self.assertEqual(result["errors"],["comparison/110020/OSError"])
            with patch.object(fc,"GROUPS",{"large":("沪深300指数","000051")}),patch.object(fc,"CODES",{"000051":"large"}):
                other=dict(day=day,errors=[])
                get=Mock(side_effect=OSError())
                fc.attach(other,result,get,{})
                get.assert_not_called()
                self.assertEqual(result["comparison"],other["comparison"])
                path = result["comparison"]["daily"]["000051"]
                self.assertEqual(path[-1][0],day)
                path.append(path[-1])
                with self.assertRaises(AssertionError):
                    fc.validate(result)
                path.pop()
                result["comparison"]["info"]["000051"]["amount"]=1
                with self.assertRaises(AssertionError):
                    fc.validate(result)

    def test_split_merge_and_validate_daily_shard(self):
        day = "2026-12-30"
        start = date(2025, 12, 30)
        values = [(start + timedelta(days=i), 0.0) for i in range(366)]
        html = "<title>基金(000051)基金净值</title>单位净值 (2026-12-30) 1.0000 跟踪标的：沪深300指数 | 年化跟踪误差：1.2%"
        with patch.object(fc, "GROUPS", {"large": ("沪深300指数", "000051")}), patch.object(
                fc, "CODES", {"000051": "large"}):
            result = dict(schema=1, batch_id="b_shard", day=day, errors=[])
            fc.attach(result, {}, lambda url: html, {"000051": (values, 1)})
            daily_doc = fc.split_daily(result)
            self.assertNotIn("daily", result["comparison"])
            self.assertIsNotNone(daily_doc)
            fc.validate(result)
            fc.validate_daily(daily_doc, result)
            # Tampered batch_id must be rejected
            with self.assertRaises(AssertionError):
                fc.validate_daily({**daily_doc, "batch_id": "wrong"}, result)
            # Merge restores full daily path for incremental reuse
            fc.merge_daily(result, daily_doc)
            self.assertIn("daily", result["comparison"])
            self.assertEqual(result["comparison"]["daily"]["000051"][-1][0], day)
