#!/usr/bin/env python3
"""
Global Flow Radar V13.0 — Cross-Border QDII ETF Official NAV Premium / Discount Monitor

Computes real secondary-market price vs official Eastmoney unit NAV premium/discount,
discloses exact T+1/T+2 NAV lag days transparently, computes 1Y historical premium
percentile, and flags elevated/high premium zones objectively (zero advice).
"""

from __future__ import annotations

from datetime import date
from typing import Any, Dict, List, Optional, Tuple

QDII_CODES: List[Dict[str, str]] = [
    {"id": "513100", "name": "国泰纳指ETF", "market_ref": "纳斯达克100"},
    {"id": "513500", "name": "博时标普500ETF", "market_ref": "标普500"},
    {"id": "513130", "name": "华泰柏瑞恒生科技ETF", "market_ref": "恒生科技"},
    {"id": "513520", "name": "华夏野村日经225ETF", "market_ref": "日经225"},
    {"id": "513030", "name": "华安德国DAX ETF", "market_ref": "德国DAX"},
    {"id": "513050", "name": "易方达中概互联ETF", "market_ref": "中国互联网50"},
    {"id": "513630", "name": "摩根标普港股通低波红利ETF", "market_ref": "港股红利"},
    {"id": "518880", "name": "华安黄金ETF", "market_ref": "Au99.99黄金"},
]


def _days_between(d_old: str, d_new: str) -> Optional[int]:
    try:
        return (date.fromisoformat(d_new[:10]) - date.fromisoformat(d_old[:10])).days
    except Exception:
        return None


def classify_premium(pct: Optional[float]) -> Tuple[str, str]:
    if pct is None:
        return "待核验", "neutral"
    if pct >= 5.0:
        return "高溢价警戒", "high"
    if pct >= 2.0:
        return "温和溢价", "warn"
    if pct <= -1.5:
        return "折价区间", "low"
    return "平价合理", "ok"


def build_qdii_premium_monitor(
    catalog_rows: List[Dict[str, Any]],
    nav_cache: Dict[str, Dict[str, float]],
    ohlcv_map: Dict[str, Dict[str, Any]],
) -> Dict[str, Any]:
    """Build objective QDII premium/discount radar with 1Y historical premium percentile."""
    by_id = {str(r.get("id") or r.get("code") or ""): r for r in catalog_rows}
    items: List[Dict[str, Any]] = []

    for spec in QDII_CODES:
        sid = spec["id"]
        row = by_id.get(sid)
        if not row:
            continue
        price = row.get("price")
        as_of = row.get("as_of")
        nav_hist = nav_cache.get(sid) or {}
        nav_dates = sorted(d for d in nav_hist.keys() if not as_of or d <= as_of)
        latest_nav_date = nav_dates[-1] if nav_dates else None
        latest_nav = nav_hist.get(latest_nav_date) if latest_nav_date else None

        lag_days = _days_between(latest_nav_date, as_of) if (latest_nav_date and as_of) else None
        prem_pct: Optional[float] = None
        if price and latest_nav and latest_nav > 0 and (lag_days is None or lag_days <= 7):
            prem_pct = round(((float(price) / float(latest_nav)) - 1.0) * 100.0, 2)

        # Compute 1Y historical same-day premium percentile using matched bar dates & nav dates
        hist_prems: List[float] = []
        bars = (ohlcv_map.get(sid) or {}).get("bars") or []
        for b in bars[-252:]:
            bd = str(b[0])[:10]
            nv = nav_hist.get(bd)
            if nv and nv > 0 and b[4] and b[4] > 0:
                hist_prems.append(((float(b[4]) / float(nv)) - 1.0) * 100.0)

        prem_pct_1y: Optional[float] = None
        if prem_pct is not None and len(hist_prems) >= 15:
            le = sum(1 for v in hist_prems if v <= prem_pct)
            prem_pct_1y = round(100.0 * le / len(hist_prems), 1)

        label, level = classify_premium(prem_pct)
        items.append({
            "id": sid,
            "name": row.get("name") or spec["name"],
            "market_ref": spec["market_ref"],
            "price": price,
            "as_of": as_of,
            "nav": round(float(latest_nav), 4) if latest_nav else None,
            "nav_as_of": latest_nav_date,
            "nav_lag_days": lag_days,
            "premium_pct": prem_pct,
            "premium_pct_1y": prem_pct_1y,
            "status_label": label,
            "status_level": level,
        })

    items.sort(key=lambda x: -(x["premium_pct"] if x["premium_pct"] is not None else -999.0))
    high_cnt = sum(1 for x in items if x["status_level"] == "high")
    warn_cnt = sum(1 for x in items if x["status_level"] == "warn")
    return {
        "count": len(items),
        "high_premium_count": high_cnt,
        "elevated_count": warn_cnt,
        "items": items,
    }
