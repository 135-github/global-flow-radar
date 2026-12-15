"""Pure quantitative analytics, normalization, and compliance helpers for Global Flow Radar.

Extracted from scripts/fetch_data.py (Phase 3 G4) so math & health logic stays
independently testable and decoupled from network scrapers.
"""

from __future__ import annotations

import math
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

BJT = timezone(timedelta(hours=8))

MAX_DAILY_PRICE_CHANGE_PCT = 15.0
MAX_DAILY_YIELD_CHANGE_BP = 50.0
MAX_DAILY_SHARE_CHANGE_PCT = 20.0
MAX_SHARE_STALE_DAYS = 7
MAX_ADJACENT_SHARE_GAP_DAYS = 14
MIN_ETF_SHARES_YI = 0.01
MAX_ETF_SHARES_YI = 5000.0


def safe_float(val: Any, default: Optional[float] = None) -> Optional[float]:
    if val is None or val == "" or val == "." or val == "N/A":
        return default
    try:
        if isinstance(val, str):
            val = val.replace(",", "").strip()
        f = float(val)
        if math.isnan(f) or math.isinf(f):
            return default
        return f
    except (ValueError, TypeError):
        return default


def clamp(val: float, lo: float = 0.0, hi: float = 100.0) -> float:
    return max(lo, min(hi, val))


def normalize_shares_to_yi(raw_value: Any, unit_hint: str = "份") -> Tuple[Optional[float], Optional[str]]:
    v = safe_float(raw_value)
    if v is None or v <= 0:
        return None, None
    hint = str(unit_hint or "份")
    yi = v if "亿" in hint else (v / 1e4 if "万" in hint else v / 1e8)
    yi_rounded = round(yi, 4)
    if yi_rounded < MIN_ETF_SHARES_YI or yi_rounded > MAX_ETF_SHARES_YI:
        return None, f"份额超出合理区间 ({yi_rounded:.2f} 亿份，原始单位: {hint})"
    return round(yi_rounded, 3), None


def days_between_dates(date_a: Optional[str], date_b: Optional[str]) -> Optional[int]:
    """Return calendar days (date_b - date_a), or None if unparseable."""
    if not date_a or not date_b:
        return None
    try:
        da = datetime.strptime(date_a[:10], "%Y-%m-%d").date()
        db = datetime.strptime(date_b[:10], "%Y-%m-%d").date()
        return (db - da).days
    except Exception:
        return None


def compute_shares_frozen_days(share_series: List[float]) -> int:
    """Count consecutive trailing observations where share count stayed unchanged."""
    if len(share_series) < 2:
        return 0
    latest = share_series[-1]
    cnt = 0
    for val in reversed(share_series[:-1]):
        if abs(val - latest) < 1e-4:
            cnt += 1
        else:
            break
    return cnt


def is_stale_date(as_of_date: Optional[str], ref_dt: Optional[datetime] = None) -> bool:
    if not as_of_date:
        return True
    try:
        d = datetime.strptime(as_of_date[:10], "%Y-%m-%d").date()
        ref = (ref_dt or datetime.now(BJT)).date()
        return (ref - d).days > 4
    except Exception:
        return True


def check_anomaly(
    *,
    change_pct: Optional[float] = None,
    yield_change_bp: Optional[float] = None,
    share_change_pct: Optional[float] = None,
) -> Optional[str]:
    if change_pct is not None and abs(change_pct) > MAX_DAILY_PRICE_CHANGE_PCT:
        return f"单日涨跌幅异常 ({change_pct:+.2f}%)"
    if yield_change_bp is not None and abs(yield_change_bp) > MAX_DAILY_YIELD_CHANGE_BP:
        return f"单日收益率跳变异常 ({yield_change_bp:+.1f}bp)"
    if share_change_pct is not None and abs(share_change_pct) > MAX_DAILY_SHARE_CHANGE_PCT:
        return f"单日份额变动异常 ({share_change_pct:+.2f}%)"
    return None


def compute_three_factor(
    volume_ratio: Optional[float],
    net_flow_yi: Optional[float],
    change_pct: Optional[float],
    anomaly: Optional[str] = None,
) -> Tuple[Optional[int], str, str]:
    if anomaly:
        return None, "数据异常待核查", "missing"
    if volume_ratio is None or net_flow_yi is None or change_pct is None:
        return None, "数据不足", "missing"

    vol_score = clamp((volume_ratio - 0.5) / 2.0 * 40.0, 0.0, 40.0)
    flow_score = clamp(20.0 + (net_flow_yi / 15.0) * 20.0, 0.0, 40.0)
    if net_flow_yi > 2.0 and change_pct < 0:
        div_score = 20.0
    elif net_flow_yi > 0.5:
        div_score = 14.0
    elif net_flow_yi < -2.0 and change_pct > 0:
        div_score = 0.0
    elif net_flow_yi < -0.5:
        div_score = 6.0
    else:
        div_score = 10.0

    total = int(round(clamp(vol_score + flow_score + div_score, 0.0, 100.0)))
    if net_flow_yi >= 5.0 and volume_ratio >= 1.5:
        return total, "显著放量流入", "high"
    if net_flow_yi >= 1.0:
        return total, "温和净流入", "high"
    if net_flow_yi <= -5.0 and volume_ratio >= 1.5:
        return total, "显著放量流出", "low"
    if net_flow_yi <= -1.0:
        return total, "温和净流出", "low"
    if volume_ratio >= 1.8:
        return total, "放量分歧", "mid"
    return total, "中性", "neutral"


def build_market_state(
    drawdown_52w_pct: Optional[float],
    percentile_52w: Optional[float] = None,
    anomaly: Optional[str] = None,
) -> Tuple[str, str, str]:
    if anomaly:
        return "数据异常", "missing", anomaly
    if drawdown_52w_pct is None:
        return "数据不足", "missing", "缺少 52 周历史序列，暂不评估"

    pct_note = f"（52周分位 {percentile_52w:.0f}%）" if percentile_52w is not None else ""
    if drawdown_52w_pct <= -20.0:
        return "深度回撤 (>20%)", "low", f"较 52 周高点回撤 {abs(drawdown_52w_pct):.1f}%{pct_note}"
    if drawdown_52w_pct <= -10.0:
        return "显著回撤 (10%–20%)", "low", f"较 52 周高点回撤 {abs(drawdown_52w_pct):.1f}%{pct_note}"
    if drawdown_52w_pct <= -5.0:
        return "温和回撤 (5%–10%)", "neutral", f"较 52 周高点回撤 {abs(drawdown_52w_pct):.1f}%{pct_note}"
    if drawdown_52w_pct >= -2.0:
        return "接近 52 周高点", "high", f"距 52 周高点仅 {abs(drawdown_52w_pct):.1f}%{pct_note}"
    return "高位区间 (<5%)", "mid", f"较 52 周高点回撤 {abs(drawdown_52w_pct):.1f}%{pct_note}"


def classify_temperature_zone(score: Optional[float]) -> Tuple[str, str]:
    """Strictly neutral, symmetric zone names (zero directive buy/sell wording)."""
    if score is None:
        return "数据不足", "missing"
    if score < 20.0:
        return "极低温度区 (0–20)", "low"
    if score < 40.0:
        return "偏低温度区 (20–40)", "low"
    if score < 65.0:
        return "中性温度区 (40–65)", "neutral"
    if score < 80.0:
        return "偏高温度区 (65–80)", "mid"
    return "高温区 (80–100)", "high"


def compute_5factor_temperature_from_bars(
    symbol_id: str,
    label: str,
    bars: List[List[Any]],
    has_volume: bool = True,
) -> Optional[Dict[str, Any]]:
    if not bars or len(bars) < 65:
        return None

    dates = [b[0] for b in bars]
    closes = [float(b[4]) for b in bars]
    vols = [float(b[5] or 0) for b in bars]
    n = len(bars)

    def eval_at(idx: int) -> Tuple[float, List[Dict[str, Any]]]:
        c = closes[idx]
        w1y = closes[max(0, idx - 251): idx + 1]
        lo1, hi1 = min(w1y), max(w1y)
        f1 = ((c - lo1) / (hi1 - lo1) * 100.0) if hi1 > lo1 else 50.0

        ma_win = closes[max(0, idx - 249): idx + 1]
        ma250 = sum(ma_win) / len(ma_win)
        dev_pct = ((c - ma250) / ma250) * 100.0 if ma250 > 0 else 0.0
        f2 = clamp(((dev_pct + 20.0) / 40.0) * 100.0)

        prev60 = closes[max(0, idx - 60)]
        mom60_pct = ((c - prev60) / prev60) * 100.0 if prev60 > 0 else 0.0
        f3 = clamp(((mom60_pct + 15.0) / 30.0) * 100.0)

        w3y = closes[max(0, idx - 755): idx + 1]
        lo3, hi3 = min(w3y), max(w3y)
        f4 = ((c - lo3) / (hi3 - lo3) * 100.0) if hi3 > lo3 else 50.0

        vr: Optional[float] = None
        f5: Optional[float] = None
        if has_volume and idx >= 20:
            prev20v = [v for v in vols[idx - 20: idx] if v > 0]
            if len(prev20v) >= 5 and vols[idx] > 0:
                avgv = sum(prev20v) / len(prev20v)
                vr = vols[idx] / avgv
                f5 = clamp(((vr - 0.4) / 1.8) * 100.0)

        raw_factors = [
            ("1年价格分位", 0.30, f1, f"{f1:.1f}%"),
            ("年线(MA250)偏离", 0.20, f2, f"{dev_pct:+.2f}%"),
            ("60日中期动量", 0.15, f3, f"{mom60_pct:+.2f}%"),
            ("3年长周期分位", 0.25, f4, f"{f4:.1f}%"),
        ]
        if f5 is not None and vr is not None:
            raw_factors.append(("20日成交热度", 0.10, f5, f"{vr:.2f}x"))

        w_sum = sum(w for _, w, _, _ in raw_factors)
        details: List[Dict[str, Any]] = []
        total = 0.0
        for name, w, sc, raw_txt in raw_factors:
            nw = w / w_sum
            contrib = sc * nw
            total += contrib
            details.append(
                {
                    "name": name,
                    "weight_pct": round(nw * 100.0, 1),
                    "raw_value": raw_txt,
                    "score": round(sc, 1),
                    "contribution": round(contrib, 1),
                }
            )
        return round(clamp(total), 1), details

    start_h = max(60, n - 252)
    series: List[List[Any]] = []
    for i in range(start_h, n):
        sc, _ = eval_at(i)
        series.append([dates[i], sc, closes[i]])

    latest_score, latest_factors = eval_at(n - 1)
    prev1_score = series[-2][1] if len(series) >= 2 else None
    prev20_score = series[-21][1] if len(series) >= 21 else (series[0][1] if series else None)
    ret_20d = round(((closes[-1] - closes[max(0, n - 21)]) / closes[max(0, n - 21)]) * 100.0, 2) if closes[max(0, n - 21)] > 0 else None
    zone_label, zone_level = classify_temperature_zone(latest_score)

    return {
        "id": symbol_id,
        "label": label,
        "as_of": dates[-1],
        "price": closes[-1],
        "score": latest_score,
        "zone_label": zone_label,
        "zone_level": zone_level,
        "delta_1d": round(latest_score - prev1_score, 1) if prev1_score is not None else None,
        "delta_20d": round(latest_score - prev20_score, 1) if prev20_score is not None else None,
        "ret_20d_pct": ret_20d,
        "factors": latest_factors,
        "history": series,
    }


def compute_equity_bond_ratios(symbol_ohlcv: Dict[str, Dict[str, Any]]) -> List[Dict[str, Any]]:
    pairs = [
        ("CN_BROAD", "沪深300 vs 5年期国债ETF", "510300", "511010", "510300 / 511010"),
        ("CN_DIV", "红利低波 vs 5年期国债ETF", "512890", "511010", "512890 / 511010"),
        ("US_BROAD", "标普500 vs 20年+美债ETF", "SPY", "TLT", "SPY / TLT"),
    ]
    out: List[Dict[str, Any]] = []
    for pid, title, eq_id, bd_id, formula in pairs:
        eq_bars = (symbol_ohlcv.get(eq_id) or {}).get("bars") or []
        bd_bars = (symbol_ohlcv.get(bd_id) or {}).get("bars") or []
        if not eq_bars or not bd_bars:
            continue
        eq_map = {b[0]: float(b[4]) for b in eq_bars if b[4] and float(b[4]) > 0}
        bd_map = {b[0]: float(b[4]) for b in bd_bars if b[4] and float(b[4]) > 0}
        common_dates = sorted(set(eq_map.keys()) & set(bd_map.keys()))
        if len(common_dates) < 20:
            continue

        win_3y = common_dates[-756:]
        ratios_3y = [eq_map[d] / bd_map[d] for d in win_3y]
        cur_ratio = ratios_3y[-1]
        lo, hi = min(ratios_3y), max(ratios_3y)
        pct_3y = round(((cur_ratio - lo) / (hi - lo)) * 100.0, 1) if hi > lo else 50.0
        zone_lbl, zone_lvl = classify_temperature_zone(pct_3y)

        win_1y = common_dates[-252:]
        eq0, bd0 = eq_map[win_1y[0]], bd_map[win_1y[0]]
        series_1y = [
            [
                d,
                round((eq_map[d] / eq0) * 100.0, 2),
                round((bd_map[d] / bd0) * 100.0, 2),
                round(eq_map[d] / bd_map[d], 4),
            ]
            for d in win_1y
        ]

        out.append(
            {
                "id": pid,
                "title": title,
                "eq_id": eq_id,
                "bd_id": bd_id,
                "formula": formula,
                "as_of": common_dates[-1],
                "current_ratio": round(cur_ratio, 4),
                "percentile_3y": pct_3y,
                "zone_label": zone_lbl,
                "zone_level": zone_lvl,
                "eq_1y_ret_pct": round(series_1y[-1][1] - 100.0, 2),
                "bd_1y_ret_pct": round(series_1y[-1][2] - 100.0, 2),
                "series_1y": series_1y,
            }
        )
    return out


def compute_etf_multi_window_flows(daily_flows: List[Tuple[str, float]]) -> Dict[str, Any]:
    n = len(daily_flows)
    if n == 0:
        return {"d1": None, "d5": None, "d10": None, "d20": None, "d60": None, "streak": 0}

    vals = [v for _, v in daily_flows]
    streak = 0
    last_sign = 1 if vals[-1] > 0 else (-1 if vals[-1] < 0 else 0)
    if last_sign != 0:
        for v in reversed(vals):
            if (last_sign > 0 and v > 0) or (last_sign < 0 and v < 0):
                streak += last_sign
            else:
                break

    def win_sum(k: int) -> Optional[float]:
        if n < k:
            return None
        return round(sum(vals[-k:]), 2)

    return {"d1": win_sum(1), "d5": win_sum(5), "d10": win_sum(10), "d20": win_sum(20), "d60": win_sum(60), "streak": streak}


def build_bond_regime_notes(
    cn_10y: Optional[float],
    us_10y: Optional[float],
    us_10y_2y_bp: Optional[float],
    us_cn_spread_bp: Optional[float],
    cn_slope_label: str = "中债 10Y−2Y",
    cn_slope_bp: Optional[int] = None,
) -> List[Dict[str, str]]:
    if cn_10y is None:
        cn_block = {"bucket": "中国 10 年期国债水平", "metric": "—", "status": "数据不足", "level": "missing", "note": "中债收益率暂缺，不采用默认值替代。"}
    else:
        st, lvl = ("偏低区间 (<1.8%)", "low") if cn_10y < 1.8 else (("偏高区间 (>2.6%)", "high") if cn_10y > 2.6 else ("中性区间 (1.8%–2.6%)", "neutral"))
        slope_str = f"{cn_slope_label} 期限利差 {cn_slope_bp:+d} bp。" if cn_slope_bp is not None else ""
        cn_block = {"bucket": "中国 10 年期国债水平", "metric": f"{cn_10y:.3f}%", "status": st, "level": lvl, "note": f"收益率与债券价格反向变动；长久期债券对利率波动敏感度更高。{slope_str}"}

    if us_10y is None:
        us_block = {"bucket": "美国 10 年期国债与期限利差", "metric": "—", "status": "数据不足", "level": "missing", "note": "美债收益率数据暂缺。"}
    else:
        st, lvl = ("高利率区间 (≥4.5%)", "high") if us_10y >= 4.5 else (("中高利率 (3.5%–4.5%)", "mid") if us_10y >= 3.5 else ("中低利率 (<3.5%)", "low"))
        slope_str = f"美债 10Y−2Y 期限利差 {us_10y_2y_bp:+.0f} bp（{'正斜率' if us_10y_2y_bp >= 0 else '倒挂'}）。" if us_10y_2y_bp is not None else "缺少美债 2Y 数据。"
        us_block = {"bucket": "美国 10 年期国债与期限利差", "metric": f"{us_10y:.3f}%", "status": st, "level": lvl, "note": f"全球无风险定价锚处于 {us_10y:.2f}% 水平。{slope_str}"}

    if us_cn_spread_bp is None:
        sp_block = {"bucket": "中美 10Y 国债利差", "metric": "—", "status": "数据不足", "level": "missing", "note": "需同时具备中美 10Y 收益率。"}
    else:
        st, lvl = ("宽利差 (≥250bp)", "high") if us_cn_spread_bp >= 250 else (("中利差 (100–250bp)", "neutral") if us_cn_spread_bp >= 100 else ("窄利差 (<100bp)", "low"))
        sp_block = {"bucket": "中美 10Y 国债利差", "metric": f"{us_cn_spread_bp:+d} bp", "status": st, "level": lvl, "note": f"美债 10Y 较中债 10Y 高约 {us_cn_spread_bp} bp，反映两国货币周期分化。"}
    return [cn_block, us_block, sp_block]


def split_slim_analytics(
    temperatures: Dict[str, Any],
    equity_bond_ratios: List[Dict[str, Any]],
    schema_version: int = 4,
    updated_at: Optional[str] = None,
) -> Tuple[Dict[str, Any], List[Dict[str, Any]], Dict[str, Any]]:
    """Strip 252-day history series from latest.json into lazy analytics.json (Phase 3 F3)."""
    slim_temps: Dict[str, Any] = {}
    temp_histories: Dict[str, Any] = {}
    for k, t in (temperatures or {}).items():
        if not isinstance(t, dict):
            continue
        slim_temps[k] = {fk: fv for fk, fv in t.items() if fk != "history"}
        if "history" in t:
            temp_histories[k] = t["history"]

    slim_ratios: List[Dict[str, Any]] = []
    ratio_series: Dict[str, Any] = {}
    for r in equity_bond_ratios or []:
        if not isinstance(r, dict):
            continue
        slim_ratios.append({fk: fv for fk, fv in r.items() if fk != "series_1y"})
        if "series_1y" in r and r.get("id"):
            ratio_series[r["id"]] = r["series_1y"]

    analytics = {
        "schema_version": schema_version,
        "updated_at": updated_at,
        "temperature_histories": temp_histories,
        "equity_bond_series": ratio_series,
    }
    return slim_temps, slim_ratios, analytics
