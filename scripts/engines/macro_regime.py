"""
Global Flow Radar V7.0 — Macro Regime Phase Portrait ("Time Machine") & 3D Resonance Matrix

Strictly deterministic, zero-network module that transforms already-verified historical macro
series (`macro.json`) and real 5Y asset closes (`history/{id}.json`) into:
  1. US Macro 4-Quadrant Phase Portrait (2022–present, monthly):
       X = 10Y Breakeven Inflation (%) relative to 2.25% neutral anchor
       Y = 10Y TIPS Real Yield (%) relative to 1.50% neutral anchor
       Tracks realized monthly-to-annualized returns & positive-month hit rates for
       SPY, QQQ, GLD, TLT, 510300, 511010 inside each historical quadrant.
  2. China Macro 4-Quadrant Phase Portrait (2021–present, monthly):
       X = Manufacturing PMI relative to 50.0 expansion threshold
       Y = M1 - M2 YoY Scissors (pp) relative to -2.0 pp neutral threshold
       Tracks realized historical returns for 510300, 512890, 511010, 511090, 518880, HSI.
  3. 3D Cross-Market Flow Resonance Matrix:
       Objective multi-source summary combining CN ETF 5D flows, CN Margin 20D change,
       Southbound 5D net buy, US Net Liquidity 4W change, and CFTC COT 3Y crowding percentiles.

Zero predictions, zero buy/sell advice, zero interpolated macro gaps.
"""

from __future__ import annotations

import math
from typing import Any, Dict, List, Optional, Tuple


US_X_ANCHOR = 2.25  # 10Y Breakeven Inflation (%)
US_Y_ANCHOR = 1.50  # 10Y TIPS Real Yield (%)
CN_X_ANCHOR = 50.0  # Manufacturing PMI expansion threshold
CN_Y_ANCHOR = -5.5  # M1 - M2 YoY scissors 5Y midpoint (pp)

US_QUADRANTS = {
    "Q1": {"id": "Q1", "name": "高实际利率 + 高通胀预期", "short": "紧缩控通胀", "desc": "TIPS 10Y ≥ 1.50% 且 Breakeven ≥ 2.25%"},
    "Q2": {"id": "Q2", "name": "高实际利率 + 温和通胀", "short": "限制性高利率", "desc": "TIPS 10Y ≥ 1.50% 且 Breakeven < 2.25%"},
    "Q3": {"id": "Q3", "name": "低实际利率 + 温和通胀", "short": "宽松低利率", "desc": "TIPS 10Y < 1.50% 且 Breakeven < 2.25%"},
    "Q4": {"id": "Q4", "name": "低实际利率 + 高通胀预期", "short": "宽松再通胀", "desc": "TIPS 10Y < 1.50% 且 Breakeven ≥ 2.25%"},
}

CN_QUADRANTS = {
    "Q1": {"id": "Q1", "name": "景气扩张 + 货币相对活化", "short": "宽信用扩张", "desc": "制造业 PMI ≥ 50.0 且 M1−M2 ≥ -5.5 pp"},
    "Q2": {"id": "Q2", "name": "景气收缩 + 货币相对活化", "short": "修复蓄势", "desc": "制造业 PMI < 50.0 且 M1−M2 ≥ -5.5 pp"},
    "Q3": {"id": "Q3", "name": "景气收缩 + 货币深度沉淀", "short": "低利率化债", "desc": "制造业 PMI < 50.0 且 M1−M2 < -5.5 pp"},
    "Q4": {"id": "Q4", "name": "景气扩张 + 货币深度沉淀", "short": "结构分化", "desc": "制造业 PMI ≥ 50.0 且 M1−M2 < -5.5 pp"},
}


def classify_quadrant(x: float, y: float, x_anchor: float, y_anchor: float) -> str:
    if x >= x_anchor and y >= y_anchor:
        return "Q1"
    if x < x_anchor and y >= y_anchor:
        return "Q2"
    if x < x_anchor and y < y_anchor:
        return "Q3"
    return "Q4"


def _month_end_closes(bars: List[List[Any]]) -> Dict[str, float]:
    """Map YYYY-MM -> last valid closing price observed in that calendar month."""
    out: Dict[str, float] = {}
    for b in bars or []:
        if not b or len(b) < 5 or not b[0]:
            continue
        try:
            c = float(b[4])
        except (TypeError, ValueError):
            continue
        if math.isfinite(c) and c > 0:
            out[str(b[0])[:7]] = c
    return out


def _monthly_returns(month_closes: Dict[str, float]) -> Dict[str, float]:
    months = sorted(month_closes.keys())
    rets: Dict[str, float] = {}
    for i in range(1, len(months)):
        m_prev, m_cur = months[i - 1], months[i]
        # Only compute return across adjacent calendar months (avoid skipping gaps)
        y1, mo1 = int(m_prev[:4]), int(m_prev[5:7])
        y2, mo2 = int(m_cur[:4]), int(m_cur[5:7])
        if (y2 - y1) * 12 + (mo2 - mo1) != 1:
            continue
        p0, p1 = month_closes[m_prev], month_closes[m_cur]
        if p0 > 0 and p1 > 0:
            r = (p1 / p0) - 1.0
            # Exclude unadjusted split/denomination jumps (e.g., 100:1 bond ETF reverse splits)
            if abs(r) <= 0.65:
                rets[m_cur] = r
    return rets


def _compute_quadrant_stats(
    trajectory: List[Dict[str, Any]],
    assets: List[Tuple[str, str]],
    histories: Dict[str, Dict[str, Any]],
    quad_meta: Dict[str, Dict[str, str]],
) -> List[Dict[str, Any]]:
    asset_rets = {
        sid: _monthly_returns(_month_end_closes((histories.get(sid) or {}).get("bars") or []))
        for sid, _ in assets
    }
    by_q: Dict[str, List[str]] = {q: [] for q in ("Q1", "Q2", "Q3", "Q4")}
    for pt in trajectory:
        by_q[pt["q"]].append(pt["month"])

    stats_out: List[Dict[str, Any]] = []
    for qid in ("Q1", "Q2", "Q3", "Q4"):
        months = by_q[qid]
        rows: List[Dict[str, Any]] = []
        for sid, label in assets:
            rmap = asset_rets.get(sid) or {}
            vals = [rmap[m] for m in months if m in rmap]
            if len(vals) >= 3:
                mean_m = sum(vals) / len(vals)
                ann_pct = round(((1.0 + mean_m) ** 12 - 1.0) * 100.0, 1)
                hit_pct = round(sum(1 for v in vals if v > 0) / len(vals) * 100.0, 0)
                cum = 1.0
                for v in vals:
                    cum *= (1.0 + v)
                cum_pct = round((cum - 1.0) * 100.0, 1)
            else:
                ann_pct, hit_pct, cum_pct = None, None, None
            rows.append({
                "id": sid,
                "label": label,
                "months": len(vals),
                "ann_ret_pct": ann_pct,
                "cum_ret_pct": cum_pct,
                "win_rate_pct": hit_pct,
            })
        stats_out.append({
            **quad_meta[qid],
            "months": len(months),
            "sample_range": f"{months[0]}..{months[-1]}" if months else "—",
            "assets": rows,
        })
    return stats_out


def build_macro_regimes(
    macro: Optional[Dict[str, Any]],
    histories: Dict[str, Dict[str, Any]],
) -> Dict[str, Any]:
    series = (macro or {}).get("series") or {}

    # 1. US Regime: monthly last observation of (breakeven_10y, real_10y)
    us_ry_rows = (series.get("us_real_yields") or {}).get("rows") or []
    us_by_month: Dict[str, Tuple[str, float, float]] = {}
    for r in us_ry_rows:
        if len(r) >= 4 and r[0] and r[1] is not None and r[3] is not None:
            m = str(r[0])[:7]
            us_by_month[m] = (str(r[0]), float(r[3]), float(r[1]))  # (date, x=breakeven, y=real_10y)

    us_traj: List[Dict[str, Any]] = []
    for m in sorted(us_by_month.keys()):
        d, x, y = us_by_month[m]
        q = classify_quadrant(x, y, US_X_ANCHOR, US_Y_ANCHOR)
        us_traj.append({"month": m, "date": d, "x": round(x, 2), "y": round(y, 2), "q": q})

    us_assets = [
        ("SPY", "标普500 (SPY)"),
        ("QQQ", "纳指100 (QQQ)"),
        ("GLD", "黄金 (GLD)"),
        ("TLT", "美债20Y+ (TLT)"),
        ("510300", "沪深300 (510300)"),
        ("511010", "中债5Y (511010)"),
    ]
    us_quads = _compute_quadrant_stats(us_traj, us_assets, histories, US_QUADRANTS)
    us_current = us_traj[-1] if us_traj else None

    # 2. China Regime: monthly aligned (PMI_mfg, M1-M2 scissors)
    cn_inf_rows = (series.get("cn_inflation_pmi") or {}).get("rows") or []
    cn_ms_rows = (series.get("cn_money_supply") or {}).get("rows") or []
    pmi_by_m = {str(r[0])[:7]: float(r[3]) for r in cn_inf_rows if len(r) >= 4 and r[0] and r[3] is not None}
    sc_by_m = {str(r[0])[:7]: float(r[3]) for r in cn_ms_rows if len(r) >= 4 and r[0] and r[3] is not None}
    cn_months = sorted(set(pmi_by_m.keys()) & set(sc_by_m.keys()))

    cn_traj: List[Dict[str, Any]] = []
    for m in cn_months:
        x, y = pmi_by_m[m], sc_by_m[m]
        q = classify_quadrant(x, y, CN_X_ANCHOR, CN_Y_ANCHOR)
        cn_traj.append({"month": m, "date": f"{m}-01", "x": round(x, 2), "y": round(y, 2), "q": q})

    cn_assets = [
        ("510300", "沪深300 (510300)"),
        ("512890", "红利低波 (512890)"),
        ("511010", "中债5Y (511010)"),
        ("511090", "中债30Y (511090)"),
        ("518880", "华安黄金 (518880)"),
        ("HSI", "恒生指数 (HSI)"),
    ]
    cn_quads = _compute_quadrant_stats(cn_traj, cn_assets, histories, CN_QUADRANTS)
    cn_current = cn_traj[-1] if cn_traj else None

    return {
        "us": {
            "id": "us",
            "title": "美国宏观四象限轨迹 (TIPS 实际利率 × 通胀预期)",
            "x_label": "10Y 通胀预期 Breakeven (%)",
            "y_label": "10Y 实际利率 TIPS (%)",
            "x_anchor": US_X_ANCHOR,
            "y_anchor": US_Y_ANCHOR,
            "current": {**us_current, **US_QUADRANTS[us_current["q"]]} if us_current else None,
            "trajectory": us_traj[-60:],
            "quadrants": us_quads,
        },
        "cn": {
            "id": "cn",
            "title": "中国宏观四象限轨迹 (制造业 PMI × M1−M2 剪刀差)",
            "x_label": "国家统计局制造业 PMI",
            "y_label": "M1 − M2 同比剪刀差 (pp)",
            "x_anchor": CN_X_ANCHOR,
            "y_anchor": CN_Y_ANCHOR,
            "current": {**cn_current, **CN_QUADRANTS[cn_current["q"]]} if cn_current else None,
            "trajectory": cn_traj[-60:],
            "quadrants": cn_quads,
        },
    }


def build_resonance_matrix(
    latest: Dict[str, Any],
    macro: Optional[Dict[str, Any]],
    cot: Optional[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    """Build objective 3D cross-market capital flow resonance strip."""
    items: List[Dict[str, Any]] = []
    series = (macro or {}).get("series") or {}
    cot_map = {c["id"]: c for c in ((cot or {}).get("contracts") or [])}

    # 1. US Dollar Net Liquidity 4W
    liq = (series.get("us_net_liquidity") or {}).get("latest")
    if liq and liq.get("delta_4w_b") is not None:
        d4 = liq["delta_4w_b"]
        items.append({
            "dim": "全球美元水龙头",
            "metric": f"{d4:+.1f}B (4周)",
            "state": "水龙头扩张" if d4 >= 50 else ("水龙头收缩" if d4 <= -50 else "水位平稳"),
            "level": "high" if d4 >= 50 else ("low" if d4 <= -50 else "neutral"),
            "as_of": liq["date"],
            "source": "纽约联储 SOMA / 财政部 DTS",
        })

    # 2. A-share Core Broad ETFs 5D Flow
    broad_5d = [e.get("flow_5d_yi") for e in (latest.get("cn_etfs") or []) if e.get("is_broad")]
    if len(broad_5d) == 8 and all(v is not None for v in broad_5d):
        s5 = round(sum(broad_5d), 2)
        items.append({
            "dim": "A 股宽基 ETF (5日)",
            "metric": f"{s5:+.1f} 亿元",
            "state": "持续净申购" if s5 >= 20 else ("持续净赎回" if s5 <= -20 else "申赎平衡"),
            "level": "high" if s5 >= 20 else ("low" if s5 <= -20 else "neutral"),
            "as_of": latest["cn_etfs"][0].get("flow_as_of"),
            "source": "上交所 / 深交所官方份额",
        })

    # 3. A-share Margin 20D Delta
    mg = (series.get("cn_margin") or {}).get("latest")
    if mg and mg.get("chg_20d_yi") is not None:
        d20 = mg["chg_20d_yi"]
        items.append({
            "dim": "沪深两融杠杆 (20日)",
            "metric": f"{d20:+.1f} 亿元",
            "state": "杠杆抬升" if d20 >= 200 else ("杠杆回落" if d20 <= -200 else "杠杆平稳"),
            "level": "high" if d20 >= 200 else ("low" if d20 <= -200 else "neutral"),
            "as_of": mg["date"],
            "source": "沪深两融历史统计",
        })

    # 4. Southbound 5D Flow
    sb = latest.get("southbound")
    if sb and sb.get("sum_5d_yi_hkd") is not None:
        s5 = float(sb["sum_5d_yi_hkd"])
        items.append({
            "dim": "港股通南向 (5日)",
            "metric": f"{s5:+.1f} 亿港元",
            "state": "南向净流入" if s5 >= 50 else ("南向净流出" if s5 <= -50 else "流向温和"),
            "level": "high" if s5 >= 50 else ("low" if s5 <= -50 else "neutral"),
            "as_of": sb.get("as_of"),
            "source": "港交所 / 沪深交易所",
        })

    # 5. CFTC Gold Managed Money 3Y Percentile
    g_cot = (cot_map.get("GOLD") or {}).get("latest")
    if g_cot:
        items.append({
            "dim": "CFTC 黄金基金持仓",
            "metric": f"{g_cot['net_oi_pct']:+.1f}% OI",
            "state": g_cot["zone_label"],
            "level": g_cot["zone_level"],
            "as_of": g_cot["date"],
            "source": "CFTC COMEX Disaggregated",
        })

    # 6. CFTC UST 10Y Leveraged Funds
    b_cot = (cot_map.get("UST10Y") or {}).get("latest")
    if b_cot:
        items.append({
            "dim": "CFTC 美债10Y 杠杆盘",
            "metric": f"{b_cot['net_oi_pct']:+.1f}% OI",
            "state": b_cot["zone_label"],
            "level": b_cot["zone_level"],
            "as_of": b_cot["date"],
            "source": "CFTC CBOT TFF",
        })

    return items
