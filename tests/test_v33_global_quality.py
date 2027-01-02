import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from engines import company_library as cl
from engines import global_quality as gq


def _sec_rows(years_vals, *, flow=True):
    rows = []
    for y, v in years_vals:
        item = {"form": "10-K", "end": f"{y}-09-30", "filed": f"{y}-11-01", "val": v}
        if flow:
            item["start"] = f"{y - 1}-10-01"
        rows.append(item)
    return {"units": {"USD": rows}}


class TestV33GlobalQualityAndStewardship(unittest.TestCase):
    def test_parse_sec_company_facts_extracts_5y_fcf_roe_and_returns(self):
        payload = {
            "facts": {
                "us-gaap": {
                    "Revenues": _sec_rows([(2022, 3.8e11), (2023, 3.9e11), (2024, 4.0e11), (2025, 4.2e11), (2026, 4.5e11)]),
                    "NetIncomeLoss": _sec_rows([(2022, 9e10), (2023, 9.5e10), (2024, 1.0e11), (2025, 1.05e11), (2026, 1.1e11)]),
                    "NetCashProvidedByUsedInOperatingActivities": _sec_rows([(2022, 1.1e11), (2023, 1.15e11), (2024, 1.2e11), (2025, 1.25e11), (2026, 1.3e11)]),
                    "PaymentsToAcquirePropertyPlantAndEquipment": _sec_rows([(2022, 1.0e10), (2023, 1.1e10), (2024, 1.0e10), (2025, 1.2e10), (2026, 1.0e10)]),
                    "PaymentsForRepurchaseOfCommonStock": _sec_rows([(2026, 8.5e10)]),
                    "PaymentsOfDividendsCommonStock": _sec_rows([(2026, 1.5e10)]),
                    "StockholdersEquity": _sec_rows([(2026, 7.0e10)], flow=False),
                }
            }
        }
        card = gq.parse_sec_company_facts("AAPL", "0000320193", "苹果 (Apple)", payload)
        self.assertIsNotNone(card)
        self.assertEqual(card["as_of_fy"], "2026")
        self.assertEqual(card["years_checked"], 5)
        self.assertEqual(card["fcf_positive_years"], 5)
        self.assertAlmostEqual(card["latest_fcf_b"], 120.0, places=1)
        self.assertAlmostEqual(card["shareholder_return_b"], 100.0, places=1)
        self.assertGreater(card["roe_pct"], 100.0)
        self.assertIn("0000320193", card["sec_url"])

    def test_collect_global_quality_retains_cache_on_network_failure(self):
        prev = {"global_cards": {"AAPL": {"code": "AAPL", "as_of_fy": "2025", "fcf_positive_years": 5}}}
        out = gq.collect_global_quality(
            prev,
            http_get=lambda *a, **kw: (_ for _ in ()).throw(TimeoutError("offline")),
            registry={"AAPL": {"cik": "0000320193", "name": "苹果"}},
        )
        self.assertEqual(out["AAPL"]["as_of_fy"], "2025")

    def test_attach_stewardship_computes_goodwill_and_financing_ratios(self):
        raw = {
            "balance": [
                {"SECURITY_CODE": "600519", "REPORT_DATE": "2025-12-31", "NOTICE_DATE": "2026-04-01", "GOODWILL": 5e8, "TOTAL_EQUITY": 2.5e11},
            ],
            "equity_fin": [
                {"SECURITY_CODE": "600519", "REPORT_DATE": "2024-12-31", "NOTICE_DATE": "2025-04-01", "ACCEPT_INVEST_CASH": 2e9},
            ],
        }
        annual = [{"distributions": 3e10}, {"distributions": 3.5e10}]
        st = cl.attach_stewardship("600519", "2026-12-31", annual, raw)
        self.assertAlmostEqual(st["goodwill_pct"], 0.2, places=2)
        self.assertAlmostEqual(st["dist_to_financing"], 32.5, places=1)


if __name__ == "__main__":
    unittest.main()
