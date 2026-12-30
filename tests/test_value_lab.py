import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from engines import value_lab as lab


def page(code, quarter="2026-09-30", extra=""):
    start = f'var fundCode="{code}";var assets_searchDate="{quarter}";'
    if code == "161130":
        return start + ("<table><tr>基金代码 占基金资产净值比例</tr>"
                        "<tr><td>1</td><td>159696</td><td>90.15%</td></tr></table>")
    names = ["GOOGL", "GOOG", "ABC", "BCD", "CDE", "DEF", "EFG", "FGH", "GHI", "HIJ", "IJK"]
    rows = "".join(f"<tr><td>{max(1,i)}</td><td>{n}</td><td>-</td><td>{n} US</td>"
                   "<td>市场</td><td>美国</td><td>2</td><td>3.20%</td></tr>" for i,n in enumerate(names))
    return start+"<table><tr>公司名称 证券代码 占基金资产净值比例</tr>"+rows+extra+"</table>"


class ValuationData(unittest.TestCase):
    def test_completed_months_only(self):
        series = [[d, 0] for d in ("2026-10-30","2026-10-31","2026-11-30","2026-12-30")]
        self.assertEqual(lab.calendar(series, "2026-12-30"), ["2026-10-30", "2026-11-30"])

    def test_cache_unavailable_and_new_dates(self):
        dates = ["2026-10-30","2026-11-30"]
        calls, errors = [], []
        def read(report, fields, clause, *args):
            calls.append(clause)
            return [dict(SECURITY_CODE="600000",TRADE_DATE=d,PE_TTM=-1,PB_MRQ="nan") for d in dates if d in clause]
        h = lab.history(["600000"], dates[:1], {}, read, errors)
        h = lab.history(["600000"], dates, h, read, errors)
        self.assertNotIn(dates[0],calls[1])
        self.assertEqual(h["series"]["600000"],[[-1,None],[-1,None]])
        self.assertEqual(h,lab.history(["600000"],dates,h,read,errors))
        self.assertEqual(len(calls),2)
        self.assertFalse(errors)

    def test_ambiguous_row_fails_closed_and_retries(self):
        errors = []
        dates = ["2026-11-30"]
        row = dict(SECURITY_CODE="600000",TRADE_DATE=dates[0],PE_TTM=30,PB_MRQ=2)
        h = lab.history(["600000"],dates,{},lambda *_:[row,row],errors)
        self.assertEqual(h["series"]["600000"],[None])
        self.assertTrue(errors)
        h = lab.history(["600000"],dates,h,lambda *_:[row],[])
        self.assertEqual(h["series"]["600000"],[[30,2]])

    def test_mixed_period_or_security_rejected(self):
        def get(url):
            return page("161130") if "161130" in url else page("159696","2026-06-30")
        with self.assertRaises(ValueError):
            lab.offshore("161130","2026-12-29",get)
        for raw in [page("111111"),page("161125").replace("ABC US","BCD US"),
                    page("161125").replace("GOOG US","XYZ US"),page("161125").replace("3.20%","-1%")]:
            with self.assertRaises(ValueError):
                lab.us_holdings(raw,"161125","2026-12-29")

    def test_issuer_merge_and_etf_portion(self):
        for code in lab.US:
            report = lab.offshore(code,"2026-12-30",lambda url:page(url.split("/")[-1][:6]))
            self.assertEqual(report["portion"],90.15 if code=="161130" else 100)
            self.assertEqual(len(report["stocks"]),10)
            self.assertEqual(report["stocks"][0]["weight"],6.4)
            body = {"overseas":{code:report},"day":"2026-12-30"}
            lab.validate(body,{})
            report["stocks"][0]["ledger"] = []
            with self.assertRaises(AssertionError):
                lab.validate(body,{})

    def test_unknown_code_and_leaked_fields_rejected(self):
        h = {"day":"2026-12-30","multiples":{"dates":["2026-11-30"],"series":{"600000":[[30,1]]}}}
        with self.assertRaises(AssertionError):
            lab.validate(h,{})
        stock = {"library":{"cards":[{"code":"600000"}]}}
        lab.validate(h, stock)
        h["multiples"]["series"]["600000"][0].append("private")
        with self.assertRaises(AssertionError):
            lab.validate(h, stock)
