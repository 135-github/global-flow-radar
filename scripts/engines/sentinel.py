#!/usr/bin/env python3
"""
Global Flow Radar V10.5.1 — Active Sentinel Rule Engine & Multi-Channel Webhook Notifier

Evaluates objective factual observation thresholds declared in config/sentinel_rules.json
against the sealed latest/macro/positioning snapshots, writes docs/data/sentinel.json
stamped with the exact same batch_id, and optionally dispatches factual alert bulletins
via Feishu / DingTalk / WeCom / Telegram / Generic JSON webhook (opt-in via env vars).
Zero investment advice; zero fabricated values.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

BJT = timezone(timedelta(hours=8))
ROOT_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = ROOT_DIR / "docs" / "data"
CONFIG_PATH = ROOT_DIR / "config" / "sentinel_rules.json"
SENTINEL_PATH = DATA_DIR / "sentinel.json"
SCHEMA_VERSION = 4


def _safe_float(val: Any) -> Optional[float]:
    if val is None or val == "" or isinstance(val, bool):
        return None
    try:
        n = float(val)
        return n if n == n and abs(n) != float("inf") else None
    except (TypeError, ValueError):
        return None


def _find_curve_yield(curve: List[Dict[str, Any]], tenor: str) -> Tuple[Optional[float], Optional[str]]:
    for row in curve or []:
        if row.get("tenor") == tenor:
            return _safe_float(row.get("yield")), row.get("as_of")
    return None, None


def extract_metric(
    metric: str,
    latest: Dict[str, Any],
    macro: Optional[Dict[str, Any]] = None,
    positioning: Optional[Dict[str, Any]] = None,
) -> Tuple[Optional[float], Optional[str]]:
    """Extract a factual numeric metric and its real as_of date from the sealed snapshots."""
    latest = latest or {}
    macro = macro or {}
    positioning = positioning or {}

    # 1. Market temperatures: temperatures.CN.score / temperatures.US.score / temperatures.HK.score
    if metric.startswith("temperatures.") and metric.endswith(".score"):
        parts = metric.split(".")
        if len(parts) == 3:
            t = (latest.get("temperatures") or {}).get(parts[1]) or {}
            return _safe_float(t.get("score")), t.get("as_of")

    # 2. Bond curve yields & spreads
    bonds = latest.get("bonds") or {}
    if metric == "bonds.cn_10y":
        return _find_curve_yield(bonds.get("cn_curve") or [], "10Y")
    if metric == "bonds.us_10y":
        return _find_curve_yield(bonds.get("us_curve") or [], "10Y")
    if metric == "bonds.us_cn_10y_bp":
        sp = bonds.get("spreads") or {}
        return _safe_float(sp.get("us_cn_10y_bp")), sp.get("spread_date")
    if metric == "bonds.us_10y_2y_bp":
        sp = bonds.get("spreads") or {}
        us10_y, us10_d = _find_curve_yield(bonds.get("us_curve") or [], "10Y")
        _ = us10_y
        return _safe_float(sp.get("us_10y_2y_bp")), us10_d

    # 3. Overview & ETF flows
    if metric == "overview.cn_etf_total_net_flow_yi":
        val = _safe_float((latest.get("overview") or {}).get("cn_etf_total_net_flow_yi"))
        etf_src = ((latest.get("meta") or {}).get("sources") or {}).get("cn_etf") or {}
        return val, etf_src.get("flow_as_of") or etf_src.get("as_of")
    if metric == "overview.cn_etf_broad_5d_yi":
        broad = [e for e in (latest.get("cn_etfs") or []) if e.get("is_broad")]
        if len(broad) == 8 and all(_safe_float(e.get("flow_5d_yi")) is not None for e in broad):
            total = round(sum(float(e["flow_5d_yi"]) for e in broad), 2)
            return total, broad[0].get("flow_as_of")
        return None, None
    if metric == "southbound.sum_5d_yi_hkd":
        sb = latest.get("southbound") or {}
        return _safe_float(sb.get("sum_5d_yi_hkd")), sb.get("as_of")

    # 4. Macro liquidity plumbing
    series = macro.get("series") or {}
    if metric == "macro.us_net_liq_t":
        lt = (series.get("us_net_liquidity") or {}).get("latest") or {}
        return _safe_float(lt.get("net_liq_t")), lt.get("date")
    if metric == "macro.us_net_liq_delta_4w_b":
        lt = (series.get("us_net_liquidity") or {}).get("latest") or {}
        return _safe_float(lt.get("delta_4w_b")), lt.get("date")
    if metric == "macro.us_real_10y":
        lt = (series.get("us_real_yields") or {}).get("latest") or {}
        return _safe_float(lt.get("real_10y")), lt.get("date")
    if metric == "macro.cn_m1_m2_gap":
        lt = (series.get("cn_money_supply") or {}).get("latest") or {}
        return _safe_float(lt.get("m1_m2_gap")), lt.get("date")

    # 5. CFTC COT positioning: positioning.cot.<ID>.pct_3y
    if metric.startswith("positioning.cot.") and metric.endswith(".pct_3y"):
        parts = metric.split(".")
        if len(parts) == 4:
            cid = parts[2].upper()
            for c in ((positioning.get("cot") or {}).get("contracts") or []):
                if str(c.get("id", "")).upper() == cid:
                    lt = c.get("latest") or {}
                    val = _safe_float(lt.get("percentile_3y") if "percentile_3y" in lt else c.get("pct_3y"))
                    return val, lt.get("date") or c.get("as_of")

    # 6. Per-symbol drawdown / 52w percentile: symbol.<ID>.drawdown_52w_pct or price
    if metric.startswith("symbol."):
        parts = metric.split(".")
        if len(parts) == 3:
            sid, field = parts[1], parts[2]
            pool = list(latest.get("global_markets") or []) + list(latest.get("cn_etfs") or [])
            for item in pool:
                if str(item.get("id")) == sid:
                    return _safe_float(item.get(field)), item.get("as_of")

    return None, None


def compare_value(actual: float, operator: str, threshold: float) -> bool:
    if operator == "<=":
        return actual <= threshold
    if operator == "<":
        return actual < threshold
    if operator == ">=":
        return actual >= threshold
    if operator == ">":
        return actual > threshold
    if operator == "==":
        return abs(actual - threshold) < 1e-9
    return False


def format_metric_value(value: Optional[float], unit: str) -> str:
    if value is None:
        return "—"
    if unit in ("bp",):
        return f"{value:+.0f} {unit}" if value != 0 else f"0 {unit}"
    if unit in ("亿元", "B"):
        return f"{value:+.2f} {unit}" if unit == "亿元" else f"{value:+.1f} {unit}"
    if unit == "%":
        return f"{value:.3f}%" if abs(value) < 10 else f"{value:.1f}%"
    if unit == "分":
        return f"{value:.1f} 分"
    return f"{value:.2f}{(' ' + unit) if unit else ''}"


def evaluate_sentinel_rules(
    rules: List[Dict[str, Any]],
    latest: Dict[str, Any],
    macro: Optional[Dict[str, Any]] = None,
    positioning: Optional[Dict[str, Any]] = None,
    evaluated_at: Optional[str] = None,
) -> Dict[str, Any]:
    """Evaluate all configured Sentinel rules against real snapshots and build a sealed payload."""
    eval_iso = evaluated_at or datetime.now(BJT).strftime("%Y-%m-%dT%H:%M:%S+08:00")
    batch_id = (latest or {}).get("batch_id") or ""
    trade_date = ((latest or {}).get("meta") or {}).get("trade_date") or eval_iso[:10]

    results: List[Dict[str, Any]] = []
    triggered_count = 0
    normal_count = 0
    nodata_count = 0
    disabled_count = 0

    for idx, raw in enumerate(rules or []):
        rule_id = str(raw.get("id") or f"rule_{idx + 1}")
        name = str(raw.get("name") or rule_id)
        category = str(raw.get("category") or "综合")
        metric = str(raw.get("metric") or "")
        operator = str(raw.get("operator") or "<=")
        threshold = _safe_float(raw.get("threshold"))
        unit = str(raw.get("unit") or "")
        enabled = bool(raw.get("enabled", True))
        note = str(raw.get("note") or "")
        source_url = str(raw.get("source_url") or "https://135-github.github.io/global-flow-radar/")

        if not enabled:
            disabled_count += 1
            results.append({
                "id": rule_id,
                "name": name,
                "category": category,
                "metric": metric,
                "operator": operator,
                "threshold": threshold,
                "unit": unit,
                "enabled": False,
                "actual": None,
                "actual_text": "已暂停",
                "as_of": None,
                "triggered": False,
                "status": "disabled",
                "note": note,
                "source_url": source_url,
            })
            continue

        actual, as_of = extract_metric(metric, latest, macro, positioning)
        if actual is None or threshold is None:
            nodata_count += 1
            status = "nodata"
            triggered = False
        else:
            triggered = compare_value(actual, operator, threshold)
            if triggered:
                triggered_count += 1
                status = "triggered"
            else:
                normal_count += 1
                status = "normal"

        results.append({
            "id": rule_id,
            "name": name,
            "category": category,
            "metric": metric,
            "operator": operator,
            "threshold": threshold,
            "unit": unit,
            "enabled": True,
            "actual": round(actual, 4) if actual is not None else None,
            "actual_text": format_metric_value(actual, unit),
            "threshold_text": f"{operator} {format_metric_value(threshold, unit)}",
            "as_of": as_of,
            "triggered": triggered,
            "status": status,
            "note": note,
            "source_url": source_url,
        })

    triggered_items = [r for r in results if r["triggered"]]
    lines = [
        f"【全球资金雷达 · 主动哨兵简报】日期 {trade_date} | 批次 {batch_id or '—'}",
        f"本次共监测 {len(results) - disabled_count} 条启用规则，触发 {triggered_count} 条：",
    ]
    if triggered_items:
        for item in triggered_items:
            lines.append(
                f"- [{item['category']}] {item['name']}：当前 {item['actual_text']}（阈值 {item['threshold_text']}，截至 {item['as_of'] or '—'}）· {item['source_url']}"
            )
    else:
        lines.append("- 当前所有启用观察规则均处于常规区间，未触发阈值提醒。")
    lines.append("注：以上均为客观阈值事实观察与官方数据核验链接，不构成任何投资建议。")

    return {
        "schema_version": SCHEMA_VERSION,
        "batch_id": batch_id,
        "evaluated_at": eval_iso,
        "as_of": trade_date,
        "summary": {
            "total_rules": len(results),
            "enabled_rules": len(results) - disabled_count,
            "triggered_count": triggered_count,
            "normal_count": normal_count,
            "nodata_count": nodata_count,
            "disabled_count": disabled_count,
        },
        "results": results,
        "brief_text": "\n".join(lines),
    }


def build_webhook_payload(webhook_url: str, title: str, text: str) -> Dict[str, Any]:
    """Build provider-native JSON payload for Feishu, DingTalk, WeCom, or generic webhooks."""
    lower = webhook_url.lower()
    if "open.feishu.cn" in lower or "open.larksuite.com" in lower:
        return {"msg_type": "text", "content": {"text": f"{title}\n{text}"}}
    if "oapi.dingtalk.com" in lower:
        return {"msgtype": "text", "text": {"content": f"{title}\n{text}"}}
    if "qyapi.weixin.qq.com" in lower:
        return {"msgtype": "text", "text": {"content": f"{title}\n{text}"}}
    return {"title": title, "text": text, "source": "global-flow-radar-v10"}


def dispatch_notifications(
    sentinel_payload: Dict[str, Any],
    previous_payload: Optional[Dict[str, Any]] = None,
    force: bool = False,
) -> Dict[str, Any]:
    """Optionally push factual alert bulletin if SENTINEL_WEBHOOK_URL or Telegram env vars are set."""
    triggered = [r for r in (sentinel_payload.get("results") or []) if r.get("triggered")]
    if not triggered and not force:
        return {"sent": False, "reason": "no_triggered_rules"}

    # Deduplicate same day + identical triggered rule set unless --force
    if previous_payload and not force:
        prev_ids = sorted(r["id"] for r in (previous_payload.get("results") or []) if r.get("triggered"))
        curr_ids = sorted(r["id"] for r in triggered)
        if prev_ids == curr_ids and previous_payload.get("as_of") == sentinel_payload.get("as_of"):
            return {"sent": False, "reason": "deduplicated_same_day"}

    webhook_url = os.environ.get("SENTINEL_WEBHOOK_URL", "").strip()
    tg_token = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
    tg_chat = os.environ.get("TELEGRAM_CHAT_ID", "").strip()
    if not webhook_url and not (tg_token and tg_chat):
        return {"sent": False, "reason": "no_channel_configured"}

    title = f"全球资金雷达 V10.5.1 主动哨兵 ({len(triggered)} 条触发)"
    text = sentinel_payload.get("brief_text") or ""
    channels: List[str] = []

    if webhook_url:
        body = json.dumps(build_webhook_payload(webhook_url, title, text), ensure_ascii=False).encode("utf-8")
        req = urllib.request.Request(webhook_url, data=body, headers={"Content-Type": "application/json"}, method="POST")
        with urllib.request.urlopen(req, timeout=12) as resp:
            if resp.status < 300:
                channels.append("webhook")

    if tg_token and tg_chat:
        tg_url = f"https://api.telegram.org/bot{tg_token}/sendMessage"
        body = json.dumps({"chat_id": tg_chat, "text": f"{title}\n\n{text}", "disable_web_page_preview": True}, ensure_ascii=False).encode("utf-8")
        req = urllib.request.Request(tg_url, data=body, headers={"Content-Type": "application/json"}, method="POST")
        with urllib.request.urlopen(req, timeout=12) as resp:
            if resp.status < 300:
                channels.append("telegram")

    return {"sent": bool(channels), "channels": channels, "triggered": len(triggered)}


def load_json_optional(path: Path) -> Optional[Dict[str, Any]]:
    if not path.exists():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return None


def run_sentinel(notify: bool = False, force: bool = False) -> Dict[str, Any]:
    rules_doc = load_json_optional(CONFIG_PATH) or {"rules": []}
    latest = load_json_optional(DATA_DIR / "latest.json") or {}
    macro = load_json_optional(DATA_DIR / "macro.json")
    positioning = load_json_optional(DATA_DIR / "positioning.json")
    previous = load_json_optional(SENTINEL_PATH)

    payload = evaluate_sentinel_rules(rules_doc.get("rules") or [], latest, macro, positioning)
    SENTINEL_PATH.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    s = payload["summary"]
    print(f"[sentinel] batch={payload['batch_id']} | triggered={s['triggered_count']}/{s['enabled_rules']} | normal={s['normal_count']} | nodata={s['nodata_count']}")
    if notify:
        res = dispatch_notifications(payload, previous, force=force)
        print(f"[sentinel] notify result: {res}")
    return payload


def main() -> None:
    parser = argparse.ArgumentParser(description="Global Flow Radar V10.5.1 Active Sentinel Engine")
    parser.add_argument("--notify", action="store_true", help="Send webhook/Telegram alert when configured via env")
    parser.add_argument("--force", action="store_true", help="Bypass deduplication when sending notifications")
    args = parser.parse_args()
    run_sentinel(notify=args.notify, force=args.force)


if __name__ == "__main__":
    main()
