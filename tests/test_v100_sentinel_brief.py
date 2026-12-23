#!/usr/bin/env python3
"""Unit tests for V10.0 Active Sentinel rule engine, webhook payloads & Weekly IC Brief generator."""

import os
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from engines.sentinel import (  # noqa: E402
    build_webhook_payload,
    dispatch_notifications,
    evaluate_sentinel_rules,
    extract_metric,
)
from engines.weekly_brief import build_weekly_brief_html, compute_iso_week_id  # noqa: E402
from engines.audit_ledger import compute_sla_summary, update_audit_ledger  # noqa: E402


SAMPLE_LATEST = {
    "batch_id": "v10_test_batch",
    "meta": {"generated_at": "2026-12-21T16:30:00+08:00", "trade_date": "2026-12-21", "market_dates": {"CN": "2026-12-21", "HK": "2026-12-21", "US": "2026-12-18"}, "sources": {"cn_etf": {"flow_as_of": "2026-12-18"}}},
    "overview": {"cn_etf_total_net_flow_yi": 86.32},
    "temperatures": {
        "CN": {"score": 23.3, "zone_label": "偏低温度区", "as_of": "2026-12-21"},
        "US": {"score": 63.7, "zone_label": "中性温度区", "as_of": "2026-12-18"},
        "HK": {"score": 25.0, "zone_label": "偏低温度区", "as_of": "2026-12-21"},
    },
    "bonds": {
        "cn_curve": [{"tenor": "10Y", "yield": 1.515, "change_bp": 1.0, "as_of": "2026-12-21"}],
        "us_curve": [{"tenor": "10Y", "yield": 4.98, "change_bp": -1.0, "as_of": "2026-12-18"}],
        "spreads": {"us_cn_10y_bp": 348, "spread_date": "2026-12-18"},
    },
    "southbound": {"sum_5d_yi_hkd": 77.21, "as_of": "2026-12-21"},
    "cn_etfs": [
        {"id": "510300", "code": "510300", "name": "沪深300ETF", "category": "宽基", "is_broad": True, "price": 4.065, "change_pct": -0.1, "net_flow_yi": 86.32, "flow_5d_yi": 151.15, "flow_20d_yi": 335.75, "flow_as_of": "2026-12-18"},
    ],
    "global_markets": [
        {"id": "QQQ", "name": "<script>QQQ</script>", "price": 677.9, "change_pct": 1.57, "drawdown_52w_pct": -10.76, "as_of": "2026-12-18"},
    ],
    "daily_facts": ["测试客观事实一条"],
}

SAMPLE_MACRO = {
    "series": {
        "us_net_liquidity": {"latest": {"date": "2026-12-16", "net_liq_t": 5.4347, "delta_4w_b": -125.5}},
        "us_real_yields": {"latest": {"date": "2026-12-18", "real_10y": 2.84, "breakeven_10y": 2.14}},
        "cn_money_supply": {"latest": {"date": "2026-11", "m1_m2_gap": -2.9}},
        "cn_reserves": {"latest": {"date": "2026-11", "gold_share_pct": 7.85}},
    }
}

SAMPLE_POS = {
    "cot": {
        "contracts": [
            {
                "id": "GOLD",
                "name": "COMEX 黄金期货",
                "as_of": "2026-12-16",
                "latest": {"date": "2026-12-16", "primary_net": 182000, "chg_1w": 4200, "net_oi_pct": 31.2, "percentile_3y": 88.4, "zone_label": "3年极高分位 (≥85%)"},
            }
        ]
    }
}


class TestV100SentinelAndBrief(unittest.TestCase):
    def test_evaluate_sentinel_rules_all_metrics(self):
        rules = [
            {"id": "r_cn_temp", "name": "A股温度<=25", "metric": "temperatures.CN.score", "operator": "<=", "threshold": 25.0, "unit": "分"},
            {"id": "r_cn_10y", "name": "中债10Y<=1.6", "metric": "bonds.cn_10y", "operator": "<=", "threshold": 1.6, "unit": "%"},
            {"id": "r_liq", "name": "美元净流动性缩水", "metric": "macro.us_net_liq_delta_4w_b", "operator": "<=", "threshold": -100, "unit": "B"},
            {"id": "r_gold", "name": "黄金COT高分位", "metric": "positioning.cot.GOLD.pct_3y", "operator": ">=", "threshold": 85.0, "unit": "%"},
            {"id": "r_qqq", "name": "QQQ回撤", "metric": "symbol.QQQ.drawdown_52w_pct", "operator": "<=", "threshold": -15.0, "unit": "%"},
            {"id": "r_missing", "name": "缺失指标", "metric": "positioning.cot.MISSING.pct_3y", "operator": ">=", "threshold": 80, "unit": "%"},
            {"id": "r_off", "name": "停用规则", "metric": "bonds.cn_10y", "operator": "<=", "threshold": 9.9, "enabled": False},
        ]
        res = evaluate_sentinel_rules(rules, SAMPLE_LATEST, SAMPLE_MACRO, SAMPLE_POS, evaluated_at="2026-12-21T18:00:00+08:00")
        self.assertEqual(res["batch_id"], "v10_test_batch")
        self.assertEqual(res["summary"]["triggered_count"], 4)
        self.assertEqual(res["summary"]["normal_count"], 1)
        self.assertEqual(res["summary"]["nodata_count"], 1)
        self.assertEqual(res["summary"]["disabled_count"], 1)
        by_id = {x["id"]: x for x in res["results"]}
        self.assertTrue(by_id["r_gold"]["triggered"])
        self.assertAlmostEqual(by_id["r_gold"]["actual"], 88.4)
        self.assertEqual(by_id["r_missing"]["status"], "nodata")
        self.assertIsNone(by_id["r_missing"]["actual"])
        self.assertIn("主动哨兵简报", res["brief_text"])
        self.assertIn("88.4%", res["brief_text"])

        # Missing metric must return None, never 0
        val, dt = extract_metric("macro.us_net_liq_delta_4w_b", SAMPLE_LATEST, None, None)
        self.assertIsNone(val)
        self.assertIsNone(dt)

    def test_webhook_payloads_and_deduplication(self):
        self.assertEqual(build_webhook_payload("https://open.feishu.cn/open-apis/bot/v2/hook/abc", "T", "B")["msg_type"], "text")
        self.assertEqual(build_webhook_payload("https://oapi.dingtalk.com/robot/send?access_token=x", "T", "B")["msgtype"], "text")
        self.assertEqual(build_webhook_payload("https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=x", "T", "B")["msgtype"], "text")
        self.assertEqual(build_webhook_payload("https://example.com/hook", "T", "B")["source"], "global-flow-radar-v10")

        payload = evaluate_sentinel_rules(
            [{"id": "r1", "name": "R1", "metric": "bonds.cn_10y", "operator": "<=", "threshold": 2.0, "unit": "%"}],
            SAMPLE_LATEST,
        )
        # Same day + same triggered IDs deduplicated
        dedup = dispatch_notifications(payload, previous_payload=payload, force=False)
        self.assertFalse(dedup["sent"])
        self.assertEqual(dedup["reason"], "deduplicated_same_day")

        # Without env vars configured, cleanly reports no_channel_configured
        old_env = {k: os.environ.pop(k, None) for k in ("SENTINEL_WEBHOOK_URL", "TELEGRAM_BOT_TOKEN", "TELEGRAM_CHAT_ID")}
        try:
            no_ch = dispatch_notifications(payload, previous_payload=None, force=False)
            self.assertFalse(no_ch["sent"])
            self.assertEqual(no_ch["reason"], "no_channel_configured")
        finally:
            for k, v in old_env.items():
                if v is not None:
                    os.environ[k] = v

    def test_weekly_brief_html_zero_cdn_and_xss_safe(self):
        self.assertEqual(compute_iso_week_id("2026-12-21"), "2026-W52")
        sentinel = evaluate_sentinel_rules(
            [{"id": "r1", "name": "中债10Y<=1.6", "metric": "bonds.cn_10y", "operator": "<=", "threshold": 1.6, "unit": "%"}],
            SAMPLE_LATEST,
        )
        html_doc, rec = build_weekly_brief_html("2026-W52", SAMPLE_LATEST, SAMPLE_MACRO, SAMPLE_POS, sentinel)
        self.assertEqual(rec["week_id"], "2026-W52")
        self.assertEqual(rec["highlights"]["triggered_count"], 1)
        self.assertAlmostEqual(rec["highlights"]["us_net_liq_t"], 5.4347)
        self.assertNotIn("<script>QQQ</script>", html_doc)
        self.assertIn("&lt;script&gt;QQQ&lt;/script&gt;", html_doc)
        self.assertIn("88.4%", html_doc)
        self.assertNotRegex(html_doc, r"<(script|link)[^>]+(src|href)=[\"']https?://")

    def test_audit_ledger_dedup_and_sla_math(self):
        doc1 = update_audit_ledger(SAMPLE_LATEST, SAMPLE_MACRO, SAMPLE_POS, None, existing_doc=None)
        self.assertEqual(doc1["sla"]["total_runs"], 1)
        # Idempotent re-run on same batch_id does not duplicate
        doc1_dup = update_audit_ledger(SAMPLE_LATEST, SAMPLE_MACRO, SAMPLE_POS, None, existing_doc=doc1)
        self.assertEqual(doc1_dup["sla"]["total_runs"], 1)

        # Second distinct batch with fallback & ok statuses
        second_latest = dict(SAMPLE_LATEST)
        second_latest["batch_id"] = "v10_test_batch_2"
        second_latest["meta"] = {
            "generated_at": "2026-12-22T09:17:00+08:00",
            "trade_date": "2026-12-22",
            "global_status": "ok",
            "sources": {
                "cn_etf": {"status": "ok", "as_of": "2026-12-22", "missing_fields": []},
                "bonds": {"status": "ok", "as_of": "2026-12-22", "missing_fields": []},
                "global": {"status": "fallback", "as_of": "2026-12-22", "missing_fields": []},
                "southbound": {"status": "ok", "as_of": "2026-12-22", "missing_fields": []},
                "macro": {"status": "ok", "as_of": "2026-12-22", "missing_fields": []},
                "cot": {"status": "ok", "as_of": "2026-12-16", "missing_fields": []},
            },
        }
        doc2 = update_audit_ledger(second_latest, SAMPLE_MACRO, SAMPLE_POS, None, existing_doc=doc1)
        self.assertEqual(doc2["sla"]["total_runs"], 2)
        sla = compute_sla_summary(doc2["runs"])
        by_mod = {m["id"]: m for m in sla["modules"]}
        self.assertEqual(by_mod["global"]["latest_status"], "fallback")
        self.assertEqual(len(by_mod["bonds"]["recent_statuses"]), 2)


if __name__ == "__main__":
    unittest.main()
