import sys
import unittest
from pathlib import Path
from unittest.mock import Mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from engines.recovery import Recovery, nav_comparison
from engines.source_health import build_health, validate_health
from ohlcv_providers import fetch_daily_bars_with_fallback


class SourceScores(unittest.TestCase):
    def test_delayed_provider_and_retried_backup_are_separate(self):
        def bars(days):
            return [[d,1,1,1,1,200] for d in days]
        days = ["2026-12-25","2026-12-28","2026-12-29"]
        log = Recovery(sleep=lambda _:None)
        fetch_daily_bars_with_fallback(symbol_id="ETF",yf_symbol="ETF",closed_through=days[-1],
            recovery=log,yf_fn=Mock(return_value=bars(days[:2])),
            yf_direct_fn=Mock(side_effect=[TimeoutError(),bars(days)]))
        first,last = build_health([],log,[])
        self.assertEqual(first["issues"],{"ETF":"late"})
        self.assertEqual(first["score"],0)
        self.assertEqual((last["score"],last["counts"]["ok"]),(100,1))
        self.assertEqual(log.counts["retry"],1)

    def test_disclosures_only_have_scores_when_due(self):
        rows=[dict(key="510300/shares",source="上交所",state="pending")]
        record=build_health(rows,Recovery(),[])[0]
        self.assertIsNone(record["score"])
        self.assertIsNone(record["mean"])
        rows.append(dict(key="510310/shares",source="上交所",state="single"))
        record=build_health(rows,Recovery(),[])[0]
        self.assertEqual(record["score"],100)
        self.assertEqual(record["counts"]["pending"],1)

    def test_seven_batch_window_and_tamper_checks(self):
        log=Recovery()
        log.probes={("quote","A"):"ok",("quote","B"):"failed"}
        history=[dict(scores={"quote":v}) for v in [None,100,100,100,100,100,0]]
        health=build_health([],log,history)
        self.assertEqual((health[0]["samples"],health[0]["mean"]),(6,92))
        doc=dict(health=health,history=[dict(scores={"quote":50})]+history)
        validate_health(doc)
        health[0]["score"]=100
        with self.assertRaises(ValueError):
            validate_health(doc)

    def test_lower_precision_never_fills_or_erases_real_conflicts(self):
        common=[(124.7594,124.759)]*6
        self.assertEqual(nav_comparison(common),"precision")
        self.assertEqual(nav_comparison(common+[(124.7591,124.76)]),"conflict")
        self.assertEqual(nav_comparison(common[:1]),"conflict")
        log=Recovery()
        log.days={"a":list("abcdefg")}
        cache={d:{"a":124.7594} for d in "abcdef"}
        log.repair_nav(cache,{},fetch=lambda *args:{d:124.759 for d in "abcdefg"})
        self.assertNotIn("g",cache)
        self.assertEqual(log.counts["precision"],1)
        self.assertEqual(log.probes["新浪基金 · 净值复核","a"],"incomplete")
