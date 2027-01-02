"""Unit tests for Global Flow Radar V6.0 Macro Liquidity Plumbing Collector & Sealing."""

import copy
import json
import sys
import unittest
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import fetch_data as fd
import reliability as q
from collectors import macro_liquidity as ml


class TestUsNetLiquidity(unittest.TestCase):
    def test_alignment_units_and_no_forward_look(self):
        # 6 weekly Wednesday SOMA points
        base = date(2026, 11, 4)
        soma = {}
        tga = {}
        rrp = {}
        for i in range(6):
            d = (base + timedelta(days=7 * i)).isoformat()
            soma[d] = {"total_t": round(6.40 - i * 0.01, 4), "treasuries_t": 4.2, "mbs_t": 1.8}
            # TGA observed 1 day earlier (<= 7d lag allowed)
            d_prev = (base + timedelta(days=7 * i - 1)).isoformat()
            tga[d_prev] = 800.0 + i * 20.0
            rrp[d] = 10.0
        # Add a future SOMA date with no TGA within 7d -> must be excluded (no forward look or stale carry)
        soma["2026-12-30"] = {"total_t": 6.30, "treasuries_t": 4.1, "mbs_t": 1.8}

        res = ml.build_us_net_liquidity(soma, tga, rrp)
        self.assertIsNotNone(res)
        self.assertEqual(len(res["rows"]), 6)
        self.assertEqual(res["as_of"], "2026-12-09")
        # Latest: SOMA 6.35T - (900B + 10B)/1000 = 5.44T
        self.assertAlmostEqual(res["latest"]["net_liq_t"], 5.44, places=4)
        # 4W delta: rows[-1] (5.44) - rows[-5] (6.39 - 0.83 = 5.56) = -0.12T = -120.0B
        self.assertAlmostEqual(res["latest"]["delta_4w_b"], -120.0, places=1)

    def test_fiscal_tga_handles_pre_and_post_2022_schemas(self):
        sample = {
            "data": [
                {
                    "record_date": "2026-12-17",
                    "account_type": "Treasury General Account (TGA) Closing Balance",
                    "open_today_bal": "902930",
                    "close_today_bal": "null",
                },
                {
                    "record_date": "2026-12-17",
                    "account_type": "Treasury General Account (TGA) Opening Balance",
                    "open_today_bal": "924399",
                    "close_today_bal": "null",
                },
                {
                    "record_date": "2021-01-04",
                    "account_type": "Federal Reserve Account",
                    "open_today_bal": "1728569",
                    "close_today_bal": "1563361",
                },
            ],
            "meta": {"total-pages": 1},
        }
        out = ml.fetch_fiscal_tga("2021-01-01", http_get=lambda url, **kw: json.dumps(sample))
        self.assertAlmostEqual(out["2026-12-17"], 902.93, places=2)
        self.assertAlmostEqual(out["2021-01-04"], 1563.36, places=2)


class TestUsRealYieldsAndFunding(unittest.TestCase):
    def test_real_yields_and_breakeven_exact_common_dates(self):
        real_lines = ['Date,"5 YR","7 YR","10 YR","20 YR","30 YR"']
        nom_lines = ['Date,"1 Mo","2 Yr","10 Yr","30 Yr"']
        base = date(2026, 11, 1)
        for i in range(25):
            d = (base + timedelta(days=i)).strftime("%m/%d/%Y")
            real_lines.append(f"{d},2.50,2.60,{2.70 + i * 0.01:.2f},2.90,3.10")
            nom_lines.append(f"{d},4.10,4.20,{4.80 + i * 0.01:.2f},5.00")
        # Add extra unmatched date in nominal only -> must not fabricate breakeven
        nom_lines.append("12/20/2026,4.10,4.20,5.20,5.30")
        real_csv = "\n".join(real_lines)
        nom_csv = "\n".join(nom_lines)

        def fake_get(url, **kw):
            return real_csv if "daily_treasury_real_yield_curve" in url else nom_csv

        res = ml.fetch_us_real_and_breakeven([2026], http_get=fake_get)
        self.assertIsNotNone(res)
        self.assertEqual(len(res["rows"]), 25)
        self.assertEqual(res["as_of"], "2026-11-25")
        self.assertAlmostEqual(res["latest"]["breakeven_10y"], 2.10, places=3)

    def test_us_funding_sofr_effr_spread(self):
        base = date(2026, 11, 1)
        sofr = {"refRates": [{"effectiveDate": (base + timedelta(days=i)).isoformat(), "percentRate": 4.18, "volumeInBillions": 3200} for i in range(22)]}
        effr = {"refRates": [{"effectiveDate": (base + timedelta(days=i)).isoformat(), "percentRate": 4.14, "targetRateFrom": 4.00, "targetRateTo": 4.25} for i in range(22)]}

        def fake_get(url, **kw):
            return json.dumps(sofr if "/sofr/" in url else effr)

        res = ml.fetch_us_funding_stress("2026-11-01", http_get=fake_get)
        self.assertIsNotNone(res)
        self.assertAlmostEqual(res["latest"]["sofr_effr_bp"], 4.0, places=1)
        self.assertEqual(res["latest"]["target_from"], 4.0)
        self.assertEqual(res["latest"]["target_to"], 4.25)


class TestCreditCarryAndChinaMacro(unittest.TestCase):
    def test_credit_ratio_and_jp_carry_vol(self):
        base_ts = int(datetime(2026, 10, 1, 20, 0, tzinfo=timezone.utc).timestamp())
        ts = [base_ts + i * 86400 for i in range(35)]
        hyg = [80.0 + i * 0.1 for i in range(35)]
        ief = [96.0 for _ in range(35)]
        jpy = [155.0 + ((-1) ** i) * 0.5 + i * 0.1 for i in range(35)]

        def mk_chart(closes):
            return json.dumps({"chart": {"result": [{"timestamp": ts, "indicators": {"quote": [{"close": closes}]}}]}})

        def fake_get(url, **kw):
            if "HYG" in url:
                return mk_chart(hyg)
            if "IEF" in url:
                return mk_chart(ief)
            return mk_chart(jpy)

        credit, carry = ml.fetch_credit_and_carry(http_get=fake_get)
        self.assertIsNotNone(credit)
        self.assertIsNotNone(carry)
        self.assertAlmostEqual(credit["latest"]["ratio"], round(hyg[-1] / 96.0, 4), places=4)
        self.assertIsNotNone(carry["latest"]["vol_20d_pct"])
        self.assertGreater(carry["latest"]["vol_20d_pct"], 0)

    def test_usdjpy_falls_back_to_fred_and_eastmoney(self):
        # 1. Yahoo fails -> FRED DEXJPUS succeeds
        fred_rows = ["observation_date,DEXJPUS"] + [
            f"2026-11-{(i % 28) + 1:02d},{152.0 + i * 0.1:.2f}" if i < 28 else f"2026-12-{(i - 28) + 1:02d},{155.0 + (i - 28) * 0.1:.2f}"
            for i in range(40)
        ] + ["2026-12-31,."]

        def fake_fred_only(url, **kw):
            if "fredgraph.csv" in url and "DEXJPUS" in url:
                return "\n".join(fred_rows)
            raise OSError("yahoo down")

        jpy_series, src = ml._fetch_usdjpy_with_fallback(http_get=fake_fred_only)
        self.assertGreaterEqual(len(jpy_series), 35)
        self.assertIn("FRED", src)

        # 2. Both Yahoo & FRED fail -> Eastmoney 119.USDJPY succeeds
        em_klines = [
            f"2026-11-{(i % 28) + 1:02d},154.0,{154.0 + i * 0.05:.3f},155.0,153.5,0"
            if i < 28
            else f"2026-12-{(i - 28) + 1:02d},156.0,{156.0 + (i - 28) * 0.05:.3f},157.0,155.5,0"
            for i in range(40)
        ]

        def fake_em_only(url, **kw):
            if "119.USDJPY" in url:
                return json.dumps({"data": {"klines": em_klines}})
            raise OSError("upstream down")

        jpy_em, src_em = ml._fetch_usdjpy_with_fallback(http_get=fake_em_only)
        self.assertGreaterEqual(len(jpy_em), 35)
        self.assertIn("东方财富", src_em)

    def test_cn_money_lpr_reserves_and_margin(self):
        months = [f"2026-{m:02d}-01 00:00:00" for m in range(1, 13)]
        ms_data = [{"REPORT_DATE": d, "BASIC_CURRENCY": 3500000 + i * 10000, "BASIC_CURRENCY_SAME": 7.5, "CURRENCY": 1100000, "CURRENCY_SAME": 4.0} for i, d in enumerate(months)]
        lpr_data = [{"TRADE_DATE": d, "LPR1Y": 3.0, "LPR5Y": 3.5} for d in months]
        gold_data = [{"REPORT_DATE": d, "GOLD_RESERVES": 2500.0 + i * 30.0, "FOREX": 33000.0, "GOLD_RESERVES_SAME": 10.0, "GOLD_RESERVES_SEQUENTIAL": 1.2} for i, d in enumerate(months)]

        def fake_get(url, **kw):
            if "RPT_ECONOMY_CURRENCY_SUPPLY" in url:
                return json.dumps({"result": {"data": ms_data}})
            if "RPTA_WEB_RATE" in url:
                return json.dumps({"result": {"data": lpr_data}})
            if "RPT_ECONOMY_GOLD_CURRENCY" in url:
                return json.dumps({"result": {"data": gold_data}})
            return json.dumps({"result": {"data": []}})

        money, lpr = ml.fetch_cn_money_and_lpr(http_get=fake_get)
        reserves = ml.fetch_cn_reserves(http_get=fake_get)
        self.assertAlmostEqual(money["latest"]["m1_m2_scissors"], -3.5, places=2)
        self.assertEqual(lpr["latest"]["lpr_5y"], 3.5)
        expected_share = round(2830.0 / (2830.0 + 33000.0) * 100.0, 2)
        self.assertAlmostEqual(reserves["latest"]["gold_share_pct"], expected_share, places=2)
        self.assertAlmostEqual(reserves["latest"]["gold_delta_usd_yi"], 30.0, places=2)


class TestFrequencyFreshnessPreservationAndSealing(unittest.TestCase):
    def test_frequency_aware_staleness(self):
        ref = date(2026, 12, 21)
        # Monthly Nov release dated 2026-11-01 is 50 days old -> fresh (<= 75d)!
        self.assertFalse(ml._is_stale_for_freq("2026-11-01", "monthly", ref))
        self.assertTrue(ml._is_stale_for_freq("2026-09-01", "monthly", ref))
        # Weekly Wednesday release 5 days ago -> fresh; 25 days ago -> stale
        self.assertFalse(ml._is_stale_for_freq("2026-12-16", "weekly", ref))
        self.assertTrue(ml._is_stale_for_freq("2026-11-20", "weekly", ref))
        # Daily release 3 days ago -> fresh; 20 days ago -> stale
        self.assertFalse(ml._is_stale_for_freq("2026-12-18", "daily", ref))
        self.assertTrue(ml._is_stale_for_freq("2026-11-25", "daily", ref))

    def test_preserves_prior_on_outage_or_regression(self):
        prev_macro = {"series": {"cn_lpr": {"as_of": "2026-12-21", "rows": [["2026-12-21", 3.0, 3.5]]}}}
        cfg = ("LPR", "CFETS", "monthly", "https://example.com")
        # Outage -> keeps prior, marks stale
        chosen, src = ml._merge_subseries("cn_lpr", None, prev_macro, cfg, date(2026, 12, 21))
        self.assertEqual(chosen["as_of"], "2026-12-21")
        self.assertEqual(src["status"], "stale")
        # Regressed date -> keeps prior, marks stale
        regressed = {"as_of": "2026-11-20", "rows": [["2026-11-20", 3.0, 3.5]]}
        chosen2, src2 = ml._merge_subseries("cn_lpr", regressed, prev_macro, cfg, date(2026, 12, 21))
        self.assertEqual(chosen2["as_of"], "2026-12-21")
        self.assertEqual(src2["status"], "stale")
        self.assertIn("回退", src2["note"])
        self.assertIn("2026-11-20", src2["note"])
        self.assertIn("2026-12-21", src2["note"])

    def test_macro_sealing_and_batch_guard(self):
        latest = fd.load_json(fd.LATEST_PATH)
        history = fd.load_json(fd.HISTORY_PATH)
        analytics = fd.load_json(fd.ANALYTICS_PATH)
        macro = fd.load_json(fd.MACRO_PATH)
        self.assertIsNotNone(macro)
        q.check_snapshot(latest, history, analytics, macro=macro)

        bad_macro = copy.deepcopy(macro)
        bad_macro["batch_id"] = "deadbeef00000000"
        with self.assertRaisesRegex(ValueError, "Macro snapshot batch mismatch"):
            q.check_snapshot(latest, history, analytics, macro=bad_macro)

        with self.assertRaisesRegex(ValueError, "Invalid macro snapshot"):
            q.stamp_macro(latest, {"schema_version": 2})


if __name__ == "__main__":
    unittest.main()
