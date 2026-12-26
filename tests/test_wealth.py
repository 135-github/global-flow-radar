"""Research fixtures use no network and no date tied to the production snapshot."""
import copy
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from collectors import wealth_sources as ws
from engines import wealth


class ResearchSources(unittest.TestCase):
    def test_annual_filing_as_of(self):
        item = dict(form="10-K", fp="FY", fy=2023, start="2023-01-01", end="2023-12-31",
                    filed="2024-02-01", accn="abc")
        tags = {"PaymentsToAcquireProductiveAssets": 5, "NetCashProvidedByUsedInOperatingActivities": 7,
                "OperatingIncomeLoss": 8, "Revenues": 12, "DepreciationDepletionAndAmortization": 1}
        facts = {tag: {"units": {"USD": [dict(item, form="10-Q", val=9), dict(item, val=v * 1e9)],
                                  "EUR": [dict(item, val=8)]}} for tag, v in tags.items()}
        doc = {"cik": 1018724, "facts": {"us-gaap": facts}}
        self.assertEqual(ws.annual(doc, "AMZN", "2024-01-31"), [])
        row, = ws.annual(doc, "AMZN", "2024-02-01")
        self.assertEqual((row["cash"], row["capex"], row["fcf"]), (7, 5, 2))
        self.assertTrue(row["includes_amortization"])
        with self.assertRaises(ValueError):
            ws.annual(doc, "MSFT", "2024-03-01")

    def test_separate_tic_valuation_and_transactions(self):
        first = ("country\tcountry_code\tdate\tfor_lt_total_net\tfor_lt_total_valchg\tfor_lt_total_pos"
                 "\tfor_lt_eqty_net\tfor_lt_treas_net\n")
        r = "Country\t99996\t2024-01\t-500\t6000\t10000\t.\t25\n"
        table = ws.tic_table(first+r+r.replace("2024-01", "2024-02"), "for", "2024-02-10")
        self.assertEqual(table["99996"], {"2024-01": [-0.5, 6, 10, None, .025]})
        with self.assertRaises(ValueError):
            ws.tic_table(first+r+r, "for", "2024-02-10")

    def test_maturity_reconciliation(self):
        row = dict(record_date="2024-02-29", maturity_date="2024-05-01", outstanding_amt="3500",
                   security_class1_desc="Bills")
        doc = {"data": [row, dict(row, maturity_date=None, security_class1_desc="Total Marketable")],
               "meta": {"total-count": 2}}
        self.assertEqual(ws.maturity(doc)["buckets"], [3.5, 0, 0, 0, 0])
        doc["data"][1]["outstanding_amt"] = "4500"
        with self.assertRaises(ValueError):
            ws.maturity(doc)
        doc["meta"]["total-count"] = 3
        with self.assertRaises(ValueError):
            ws.maturity(doc)

    def test_fred_missing_and_future(self):
        raw = "observation_date,A\n2023-02-01,.\n2023-03-01,4\n2023-04-01,9\n"
        self.assertEqual(ws.fred_rows(raw, "A", "2023-03-15"), [["2023-03-01", 4]])
        with self.assertRaises(ValueError):
            ws.fred_rows(raw+"2023-04-01,2\n", "A", "2023-04-30")

    def test_failure_keeps_vintage(self):
        def fail(url):
            raise OSError("offline")
        keys = [*ws.FRED, *ws.COMPANIES, "TIC", "MSPD"]
        prior = {k: dict(retrieved="2024-07-10", checked="2024-07-10", state="ok",
                         values=[1], date="2024-01-01") for k in keys}
        self.assertEqual(ws.collect({"sources": prior}, "2024-07-10", fetch=fail), prior)
        new = ws.collect({"sources": prior}, "2024-07-11", force=True, fetch=fail)
        self.assertTrue(all(x["retrieved"] == "2024-07-10" and x["checked"] == "2024-07-11"
                            and x["state"] == "cached" for x in new.values()))


class ResearchHistory(unittest.TestCase):
    def test_no_lookahead_no_bridging(self):
        result = wealth.monthly([["2022-12-31", 9], ["2022-12-02", 4], ["2023-02-28", 7],
                                 ["2023-03-01", 8]], "2023-03-10")
        self.assertEqual(result, {"2022-12": 9, "2023-02": 7})
        self.assertEqual(wealth.change_map(result, 1), {})
        signal = {"2022-09": 3, "2022-12": 2}
        self.assertEqual(wealth.regimes({"SPY": result}, signal, signal), [])
        result["2023-01"] = 18
        row, = wealth.regimes({"SPY": result}, signal, signal)
        self.assertEqual((row["regime"], row["next"], row["outcomes"]["SPY"]), ("防御降温", "2023-01", 100))

    def test_capex_needs_following_year(self):
        rows = [{"end": f"{y}-12-31", "capex": c, "fcf": f} for y, c, f in
                [(2020, 10, 10), (2021, 12, 8), (2022, 18, 9), (2024, 19, 20)]]
        head = dict(batch_id="A", meta={"generated_at": "2025-05-31"})
        data = wealth.build(head, {}, {}, {"MSFT": {"values": rows}})
        self.assertEqual(data["trials"][1]["samples"], [["2021 MSFT", True, 1]])

    def test_batch_and_sample_integrity(self):
        doc = json.loads((ROOT / "docs/data/wealth.json").read_text(encoding="utf-8"))
        latest = {"batch_id": doc["batch_id"], "meta": {"generated_at": doc["generated_at"]}}
        wealth.validate(doc, latest)
        with self.assertRaises(ValueError):
            wealth.validate(doc, dict(latest, batch_id="other"))
        damaged = copy.deepcopy(doc)
        damaged["trials"][0] = wealth.trial("q", "%", [["2022", True, 4]], "rule", [["2022", False, -5]])
        with self.assertRaises(ValueError):
            wealth.validate(damaged, latest)
