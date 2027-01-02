import sys
import unittest
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from engines import discovery as d


class Discovery(unittest.TestCase):
    def test_lowvol_checks_date_identity_and_percentiles(self):
        import json
        start = date(2025, 1, 1)
        dates = [(start + timedelta(days=i)).isoformat() for i in range(260)]
        daily = dict(fieldNames=["date", "equalWeightedPeTtm", "historyPePercentile",
                                 "equalWeightedPbTtm", "historyPbPercentile"],
                     values=[[v, 11.1, .86, 1.0, .82] for v in dates])
        stamp = dates[-1]
        html = ("红利低波100 指数代码 930955，更新至 " + stamp.replace("-", "/") +
                " 指数的等权市盈数据 当前分位 86% 50% 分位 10 最新市盈率 11.1 市盈率平均值 10 "
                "指数的等权市净数据 当前分位 82% 50% 分位 0.9 最新市净率 1 市净率平均值 1 "
                "最新股息率 4.2% <script>" + json.dumps({"compressedIndexDaily": daily}) + "</script>")
        got = d.lowvol_valuation(html, "930955", stamp)
        self.assertEqual((got["samples"], got["peRank"], got["yieldTTM"]), (260, 86, 4.2))
        for changed in (html.replace("930955","000922"), html.replace("86%","18%"),
                        html.replace("11.1 市盈率","10 市盈率"), html.replace(dates[1], dates[0])):
            with self.assertRaises(ValueError):
                d.lowvol_valuation(changed, "930955", stamp)
        with self.assertRaises(ValueError):
            d.lowvol_valuation(html, "930955", dates[-2])

    def test_timeout_retry_keeps_the_report_context_and_stops_after_one_retry(self):
        from types import SimpleNamespace
        from unittest.mock import Mock, patch
        # The offline CI job runs without the optional collector dependencies.
        requests = SimpleNamespace(exceptions=SimpleNamespace(Timeout=TimeoutError))
        fake = patch.dict(sys.modules, {"requests": requests})
        fake.start()
        self.addCleanup(fake.stop)
        url = "https://api.fund.eastmoney.com/f10/JJGG?fundcode=022430&pageIndex=1"
        response = Mock(content=b'{"Data":[]}')
        timeout = TimeoutError()
        with patch.object(requests, "get", create=True, side_effect=[timeout, response]) as get:
            self.assertEqual(d.fetch(url), '{"Data":[]}')
            self.assertEqual(get.call_count, 2)
            for call in get.call_args_list:
                self.assertEqual(call.args[0], url)
                self.assertEqual(call.kwargs["headers"]["Referer"], "https://fundf10.eastmoney.com/jjgg_022430_3.html")
        with patch.object(requests, "get", create=True, side_effect=timeout) as get:
            with self.assertRaises(TimeoutError):
                d.fetch(url)
            self.assertEqual(get.call_count, 2)
        with patch.object(requests, "get", create=True, side_effect=ValueError()) as get:
            with self.assertRaises(ValueError):
                d.fetch(url)
            self.assertEqual(get.call_count, 1)

    def test_reject_mixed_codes_and_future_dates(self):
        html = ("代码：399006 估值数据日：2026-12-29 选择历史区间2016-12-29 — 2026-12-29 · 501个数据点 "
                "PE · 市盈率 极冷 23.45 近 10 年百分位 1.1% PB · 市净率 偏低 4.23 近 10 年百分位 15.6%")
        self.assertEqual(d.valuation(html,"399006","2026-12-30")["pbRank"],15.6)
        for code,day in [("000300","2026-12-30"),("399006","2026-12-23")]:
            with self.assertRaises(ValueError):
                d.valuation(html,code,day)

    def test_dated_sales_directory(self):
        from io import BytesIO
        from zipfile import ZipFile

        def directory(number="305", name="蚂蚁（杭州）基金销售有限公司", remark=""):
            buf = BytesIO()
            with ZipFile(buf, "w") as archive:
                archive.writestr("xl/sharedStrings.xml", f"<sst><si><t>机构代码</t></si><si><t>机构名称</t></si><si><t>{name}</t></si></sst>")
                archive.writestr("xl/worksheets/sheet1.xml", f"""
                    <worksheet><sheetData>
                    <row><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row>
                    <row><c r="A2"><v>{number}</v></c><c r="B2" t="s"><v>2</v></c><c r="F2"><v>{remark}</v></c></row>
                    </sheetData></worksheet>""")
            return buf.getvalue()

        self.assertEqual(d.distributor_sheet(directory()), "listed")
        self.assertEqual(d.distributor_sheet(directory(remark="需另核")), "remark")
        self.assertEqual(d.distributor_sheet(directory(name="其他机构")), "unconfirmed")
        self.assertEqual(d.distributor_sheet(directory(number="310")), "unconfirmed")
        success = lambda url: directory()
        missing = lambda url: b"not a workbook"
        first = d.channels({}, "2026-12-29", success)
        self.assertEqual(set(first), set(d.CLASSES))
        self.assertEqual(d.channels(first, "2026-12-29", missing), first)
        self.assertEqual(d.channels(first, "2026-12-30", missing), {})

    def test_linked_etf_report(self):
        html = """var fundCode = "110020"; var assets_searchDate='2026-09-30'
        <table><tr><th>基金代码</th><th>占基金资产净值比例</th></tr>
        <tr><td>1</td><td>510310</td><td>示例</td><td>92.58%</td></tr></table>
        <table><tr><th>股票名称</th><th>股票代码</th><th>占基金资产净值比例</th></tr>
        <tr><td>1</td><td>测试</td><td>300001</td><td>100</td><td>0.30%</td></tr></table>"""
        parsed = d.feeder(html, "110020", "2026-12-30")
        self.assertEqual(parsed["weight"], 92.58)
        self.assertEqual(parsed["direct"][0]["weight"], .30)
        for a,b in [("110020","000001"),("510310","510300"),("2026-09-30","2026-12-31"),
                    ("92.58%","100%"),("基金资产净值","基金总资产")]:
            with self.assertRaises(ValueError):
                d.feeder(html.replace(a,b),"110020","2026-12-30")

    def test_nav_window_has_no_lookahead(self):
        start = date(2015,1,1)
        rows = [(start+timedelta(days=n),.01) for n in range(3000)]
        result = d.benchmark_path(rows)
        self.assertEqual(result[-1],[rows[-1][0].isoformat(),.01])
        self.assertEqual(len(result),1828)

    def test_distinct_holdings(self):
        html = "159915.html 截止至：2026-09-30<table>" + "".join(
            f"<tr><td>{i}</td><td>30000{i}</td><td>Company</td><td>1.20%</td></tr>" for i in range(10)) + "</table>"
        self.assertEqual(len(d.holdings(html,"159915","2026-12-30")["top"]),10)
        with self.assertRaises(ValueError):
            d.holdings(html.replace("300001","300002"),"159915","2026-12-30")

    def test_nav(self):
        day = date(2024,1,1)
        series = [(day+timedelta(days=i),0.0) for i in range(366)]
        series[0] = (day,.1)
        series[1] = (series[1][0],-.2)
        series[2] = (series[2][0],.25)
        perf = d.performance(series,365)
        self.assertEqual((perf["total"],perf["drawdown"]),(0,-20))
        self.assertIsNone(d.performance(series[:120]+series[165:],365))
        self.assertIsNone(d.performance(series,1095))

    def test_forward_only(self):
        m = dict(day="2026-01-01", pe=20, pb=2, peRank=5, pbRank=16)
        market = {"cyb":m}
        records = d.watch([],market,{},m["day"])
        self.assertNotIn("entry",records[0])
        nav = [(date(2026,1,1)+timedelta(days=i),.10 if i in (0,1,2) else 0) for i in range(92)]
        results = d.watch(records,{},{"110026":nav},"2026-04-02")
        self.assertEqual(results[0]["entry"],"2026-01-02")
        self.assertEqual(results[0]["90"]["total"],10)
        self.assertNotIn("365",results[0])
        self.assertEqual(len(d.watch(results,market,{},m["day"])),1)
        self.assertFalse(d.watch([],{"cyb":dict(m,pbRank=21)},{},m["day"]))

    def test_outage_does_not_invent_observations(self):
        previous={"markets":{"cyb":dict(day="2026-12-28")}}
        def fail(url):
            raise OSError("offline")
        data=d.collect("2026-12-30","new",previous,get=fail)
        self.assertEqual(data["markets"]["cyb"]["day"],"2026-12-28")
        self.assertTrue(data["errors"])
        self.assertEqual(data["watch"],[])
