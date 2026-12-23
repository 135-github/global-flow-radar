import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from collectors.sec_13f import (
    compare_13f_quarters,
    extract_berkshire_cash_tbills,
    parse_13f_infotable_xml,
)
from engines.columnar_history import decode_columnar, encode_columnar, merge_long_bars
from engines.qdii_premium import build_qdii_premium_monitor, classify_premium


SAMPLE_13F_XML = """<?xml version="1.0" encoding="UTF-8"?>
<informationTable xmlns="http://www.sec.gov/edgar/document/thirteenf/informationtable">
  <infoTable>
    <nameOfIssuer>APPLE INC</nameOfIssuer>
    <titleOfClass>COM</titleOfClass>
    <cusip>037833100</cusip>
    <value>60000000000</value>
    <shrsOrPrnAmt><sshPrnamt>300000000</sshPrnamt><sshPrnamtType>SH</sshPrnamtType></shrsOrPrnAmt>
  </infoTable>
  <infoTable>
    <nameOfIssuer>APPLE INC</nameOfIssuer>
    <titleOfClass>COM</titleOfClass>
    <cusip>037833100</cusip>
    <value>10000000000</value>
    <shrsOrPrnAmt><sshPrnamt>50000000</sshPrnamt><sshPrnamtType>SH</sshPrnamtType></shrsOrPrnAmt>
  </infoTable>
  <infoTable>
    <nameOfIssuer>NVDA CORP</nameOfIssuer>
    <titleOfClass>COM</titleOfClass>
    <cusip>67066G104</cusip>
    <value>200000000</value>
    <shrsOrPrnAmt><sshPrnamt>1500000</sshPrnamt><sshPrnamtType>SH</sshPrnamtType></shrsOrPrnAmt>
    <putCall>PUT</putCall>
  </infoTable>
</informationTable>
"""


class TestV130ColumnarAnd13F(unittest.TestCase):
    def test_columnar_exact_roundtrip_and_continuity_merge(self):
        bars = [
            ["2012-01-03", 1.234, 1.256, 1.210, 1.245, 123456],
            ["2012-01-04", 1.248, 1.270, 1.240, 1.265, 234567],
            ["2012-01-09", 1.260, 1.280, 1.255, 1.272, 345678],
        ]
        divs = [["2012-06-15", 0.045], ["2012-12-15", 0.052]]
        shard = encode_columnar("510300", bars, source="test", dividends=divs, batch_id="b13")
        self.assertEqual(shard["scale"], 1000)
        self.assertEqual(shard["dt"], [0, 1, 5])
        decoded = decode_columnar(shard)
        self.assertEqual(decoded, bars)

        # Merge rescales pre-5Y prefix smoothly when adjusted anchor differs
        long_raw = [
            ["2015-01-02", 50.0, 51.0, 49.0, 50.0, 100],
            ["2021-01-04", 100.0, 101.0, 99.0, 100.0, 200],
        ]
        recent_5y = [
            ["2021-01-04", 200.0, 202.0, 198.0, 200.0, 200],
            ["2021-01-05", 201.0, 205.0, 200.0, 204.0, 250],
        ]
        merged = merge_long_bars([], long_raw, recent_5y)
        self.assertEqual(len(merged), 3)
        self.assertAlmostEqual(merged[0][4], 100.0, places=2)
        self.assertEqual(merged[-1][4], 204.0)

    def test_sec_13f_xml_aggregation_qoq_and_xbrl_facts(self):
        cur = parse_13f_infotable_xml(SAMPLE_13F_XML)
        self.assertEqual(len(cur), 2)
        self.assertEqual(cur[0]["cusip"], "037833100")
        self.assertEqual(cur[0]["shares"], 350000000.0)
        self.assertEqual(cur[0]["value_usd"], 70000000000.0)
        self.assertEqual(cur[1]["put_call"], "PUT")

        prev = [{"cusip": "037833100", "put_call": "", "shares": 400000000.0, "value_usd": 80e9}]
        tot_b, top = compare_13f_quarters(cur, prev)
        self.assertAlmostEqual(tot_b, 70.2, places=2)
        self.assertEqual(top[0]["action"], "REDUCED")
        self.assertAlmostEqual(top[0]["qoq_shares_pct"], -12.5, places=1)
        self.assertEqual(top[1]["action"], "NEW")

        facts = {
            "facts": {
                "us-gaap": {
                    "CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents": {
                        "units": {"USD": [{"form": "10-Q", "end": "2026-09-30", "filed": "2026-11-02", "val": 41.66e9}]}
                    },
                    "AvailableForSaleSecuritiesDebtSecurities": {
                        "units": {"USD": [{"form": "10-Q", "end": "2026-09-30", "filed": "2026-11-02", "val": 17.08e9}]}
                    },
                    "EquitySecuritiesFvNi": {
                        "units": {"USD": [{"form": "10-Q", "end": "2026-09-30", "filed": "2026-11-02", "val": 335.51e9}]}
                    },
                    "Assets": {
                        "units": {"USD": [{"form": "10-Q", "end": "2026-09-30", "filed": "2026-11-02", "val": 1303.91e9}]}
                    },
                }
            }
        }
        series = extract_berkshire_cash_tbills(facts)
        self.assertEqual(len(series), 1)
        self.assertEqual(series[0]["date"], "2026-09-30")
        self.assertAlmostEqual(series[0]["equity_b"], 335.51, places=2)
        self.assertAlmostEqual(series[0]["equity_assets_pct"], 25.73, places=1)

    def test_qdii_premium_monitor_lag_percentile_and_classification(self):
        self.assertEqual(classify_premium(6.2)[1], "high")
        self.assertEqual(classify_premium(2.5)[1], "warn")
        self.assertEqual(classify_premium(0.3)[1], "ok")
        self.assertEqual(classify_premium(-2.1)[1], "low")

        rows = [{"id": "513100", "name": "国泰纳指ETF", "price": 1.650, "as_of": "2026-12-23"}]
        nav_cache = {"513100": {f"2026-11-{d:02d}": 1.500 for d in range(1, 21)}}
        nav_cache["513100"]["2026-12-22"] = 1.540
        bars = [[f"2026-11-{d:02d}", 1.51, 1.52, 1.50, 1.515, 100] for d in range(1, 21)]
        mon = build_qdii_premium_monitor(rows, nav_cache, {"513100": {"bars": bars}})
        self.assertEqual(mon["count"], 1)
        self.assertEqual(mon["high_premium_count"], 1)
        it = mon["items"][0]
        self.assertEqual(it["nav_lag_days"], 1)
        self.assertGreater(it["premium_pct"], 7.0)
        self.assertEqual(it["premium_pct_1y"], 100.0)


if __name__ == "__main__":
    unittest.main()
