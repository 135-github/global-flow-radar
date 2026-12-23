#!/usr/bin/env python3
"""
Global Flow Radar V10.5 — Data Health Center 2.0 (30-Day Source SLA & Immutable Audit Ledger)

Records each sealed data batch into docs/data/audit_log.json (deduplicated by batch_id,
rolling last 90 runs / ~30 calendar days) and computes per-module SLA availability metrics
across cn_etf, bonds, global, southbound, macro, and cot.
"""

from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

BJT = timezone(timedelta(hours=8))
ROOT_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = ROOT_DIR / "docs" / "data"
AUDIT_LOG_PATH = DATA_DIR / "audit_log.json"
SCHEMA_VERSION = 1
MAX_RETAINED_RUNS = 90

MODULE_LABELS = {
    "cn_etf": "A股ETF份额与净值 (SSE/SZSE/东财)",
    "bonds": "中美国债曲线 (中债/美国财政部)",
    "global": "全球跨市场日线 (Yahoo/腾讯/东财/新浪)",
    "southbound": "港股通南向资金 (港交所口径)",
    "macro": "全球宏观流动性 (纽约联储/财政部/央行)",
    "cot": "CFTC 官方期货持仓 (TFF/Disaggregated)",
    "institutions": "SEC EDGAR 13F 顶级机构持仓与现金水位",
}


def build_audit_entry(
    latest: Dict[str, Any],
    macro: Optional[Dict[str, Any]] = None,
    positioning: Optional[Dict[str, Any]] = None,
    sentinel: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    meta = (latest or {}).get("meta") or {}
    sources = meta.get("sources") or {}
    etfs = list((latest or {}).get("cn_etfs") or [])
    dual_matched = sum(1 for e in etfs if (e.get("price_check") or {}).get("state") == "matched")

    modules: Dict[str, Dict[str, Any]] = {}
    for key in MODULE_LABELS:
        src = sources.get(key) or {}
        st = str(src.get("status") or "missing")
        item: Dict[str, Any] = {
            "status": st,
            "as_of": src.get("as_of"),
            "missing_count": len(src.get("missing_fields") or []),
        }
        if key == "macro":
            cov = (macro or {}).get("coverage") or src.get("coverage") or {}
            if cov:
                item["ok"] = int(cov.get("ok", 0))
                item["total"] = int(cov.get("total", 0))
        elif key == "cot":
            cov = ((positioning or {}).get("cot") or {}).get("coverage") or src.get("coverage") or {}
            if cov:
                item["ok"] = int(cov.get("ok", 0))
                item["total"] = int(cov.get("total", 0))
        modules[key] = item

    return {
        "batch_id": str((latest or {}).get("batch_id") or ""),
        "generated_at": str(meta.get("generated_at") or datetime.now(BJT).strftime("%Y-%m-%dT%H:%M:%S+08:00")),
        "trade_date": str(meta.get("trade_date") or ""),
        "global_status": str(meta.get("global_status") or "missing"),
        "etf_dual_matched": dual_matched,
        "etf_total": len(etfs),
        "sentinel_triggered": int(((sentinel or {}).get("summary") or {}).get("triggered_count", 0)),
        "modules": modules,
    }


def compute_sla_summary(runs: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Compute per-module availability percentages and recent status timeline from audit runs."""
    clean = [r for r in (runs or []) if isinstance(r, dict) and r.get("batch_id")]
    n = len(clean)
    module_sla: List[Dict[str, Any]] = []
    for key, label in MODULE_LABELS.items():
        statuses = [str(((r.get("modules") or {}).get(key) or {}).get("status") or "missing") for r in clean]
        strict_ok = sum(1 for s in statuses if s == "ok")
        usable_ok = sum(1 for s in statuses if s in ("ok", "fallback"))
        partial_n = sum(1 for s in statuses if s in ("partial", "stale", "degraded"))
        missing_n = sum(1 for s in statuses if s == "missing")
        latest_mod = ((clean[-1].get("modules") or {}).get(key) or {}) if clean else {}
        module_sla.append({
            "id": key,
            "label": label,
            "runs": n,
            "strict_ok_pct": round((strict_ok / n) * 100, 1) if n else None,
            "usable_sla_pct": round((usable_ok / n) * 100, 1) if n else None,
            "partial_runs": partial_n,
            "missing_runs": missing_n,
            "latest_status": latest_mod.get("status", "missing"),
            "latest_as_of": latest_mod.get("as_of"),
            "recent_statuses": statuses[-20:],
        })

    dual_rates = [
        (r["etf_dual_matched"] / r["etf_total"]) * 100
        for r in clean
        if r.get("etf_total", 0) > 0
    ]
    return {
        "total_runs": n,
        "window_days": 30,
        "avg_dual_match_pct": round(sum(dual_rates) / len(dual_rates), 1) if dual_rates else None,
        "modules": module_sla,
    }


def update_audit_ledger(
    latest: Dict[str, Any],
    macro: Optional[Dict[str, Any]] = None,
    positioning: Optional[Dict[str, Any]] = None,
    sentinel: Optional[Dict[str, Any]] = None,
    existing_doc: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Append or update latest batch observation in audit ledger and recompute 30-day SLA."""
    entry = build_audit_entry(latest, macro, positioning, sentinel)
    prev_runs: List[Dict[str, Any]] = list((existing_doc or {}).get("runs") or [])

    # Deduplicate by batch_id so re-runs on the same snapshot stay idempotent
    runs = [r for r in prev_runs if r.get("batch_id") != entry["batch_id"]]
    if entry["batch_id"]:
        runs.append(entry)
    runs.sort(key=lambda r: str(r.get("generated_at") or ""))
    runs = runs[-MAX_RETAINED_RUNS:]

    return {
        "schema_version": SCHEMA_VERSION,
        "updated_at": entry["generated_at"],
        "latest_batch_id": entry["batch_id"],
        "sla": compute_sla_summary(runs),
        "runs": runs,
    }


def _load_json(path: Path) -> Optional[Dict[str, Any]]:
    if not path.exists():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return None


def run_audit_update() -> Dict[str, Any]:
    latest = _load_json(DATA_DIR / "latest.json") or {}
    macro = _load_json(DATA_DIR / "macro.json")
    positioning = _load_json(DATA_DIR / "positioning.json")
    sentinel = _load_json(DATA_DIR / "sentinel.json")
    existing = _load_json(AUDIT_LOG_PATH)

    doc = update_audit_ledger(latest, macro, positioning, sentinel, existing)
    AUDIT_LOG_PATH.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"[audit] batch={doc['latest_batch_id']} | runs={doc['sla']['total_runs']} | avg_dual_match={doc['sla']['avg_dual_match_pct']}%")
    return doc


if __name__ == "__main__":
    run_audit_update()
