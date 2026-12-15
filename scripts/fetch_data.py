#!/usr/bin/env python3
"""
Global Flow Radar — v4 Strict Multi-Source Collector & Quantitative Analytics Engine

v4 Upgrades (synthesizing reference dashboard UX with strict data integrity & zero advice):
  1. Fixes the remaining 2 non-resolving Yahoo tickers (replaces 399006.SZ with 159915.SZ ETF and
     CNH=X with HKD=X so global module reaches 100% completeness).
  2. Real-Data 5-Factor Market Temperature Gauge (0–100) for CN (510300), US (SPY), and HK (HSI):
       - Price Position 1Y (30%) + MA250 Deviation (20%) + 60D Momentum (15%)
         + Long-Term 3Y Position (25%) + 20D Volume Heat (10%, redistributed cleanly if N/A)
       - Computes daily deltas (1D / 20D), factor attribution breakdown, and 1-year temperature
         vs price history for transparent charting. Strictly neutral zone names (zero advice).
  3. Multi-Window Official ETF Net Flow Matrix: 1D / 5D / 10D / 20D / 60D cumulative net
     subscription/redemption + consecutive inflow/outflow streak using verified SSE/SZSE share cache.
  4. Equity-vs-Bond Relative Strength Ratios & 3Y Percentiles:
       - 510300 / 511010 (A-share broad vs 5Y CGB ETF)
       - 512890 / 511010 (A-share low-vol dividend vs 5Y CGB ETF)
       - SPY / TLT (US equity vs 20Y+ US Treasury ETF)
       - Plus 1-year normalized comparison series.
"""

from __future__ import annotations

import argparse
import csv
import inspect
import io
import json
import math
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

BJT = timezone(timedelta(hours=8))
ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "docs" / "data"
HIST_DIR = DATA_DIR / "history"
LATEST_PATH = DATA_DIR / "latest.json"
HISTORY_PATH = DATA_DIR / "history.json"
SHARES_CACHE_PATH = DATA_DIR / "etf_shares_cache.json"
BUNDLE_JS_PATH = DATA_DIR / "bundle.js"

SCHEMA_VERSION = 4

MAX_DAILY_PRICE_CHANGE_PCT = 15.0
MAX_DAILY_YIELD_CHANGE_BP = 50.0
MAX_DAILY_SHARE_CHANGE_PCT = 20.0
MAX_SHARE_STALE_DAYS = 7
MAX_ADJACENT_SHARE_GAP_DAYS = 14
MIN_ETF_SHARES_YI = 0.01
MAX_ETF_SHARES_YI = 5000.0

CORE_CN_ETFS: List[Dict[str, str]] = [
    {"code": "510300", "yf": "510300.SS", "qt": "sh510300", "name": "华泰柏瑞沪深300ETF", "index_tracked": "沪深300", "category": "大盘宽基", "exchange": "SSE"},
    {"code": "510310", "yf": "510310.SS", "qt": "sh510310", "name": "易方达沪深300ETF", "index_tracked": "沪深300", "category": "大盘宽基", "exchange": "SSE"},
    {"code": "159919", "yf": "159919.SZ", "qt": "sz159919", "name": "嘉实沪深300ETF", "index_tracked": "沪深300", "category": "大盘宽基", "exchange": "SZSE"},
    {"code": "510050", "yf": "510050.SS", "qt": "sh510050", "name": "华夏上证50ETF", "index_tracked": "上证50", "category": "超大盘", "exchange": "SSE"},
    {"code": "512050", "yf": "512050.SS", "qt": "sh512050", "name": "华夏中证A500ETF", "index_tracked": "中证A500", "category": "均衡宽基", "exchange": "SSE"},
    {"code": "159338", "yf": "159338.SZ", "qt": "sz159338", "name": "国泰中证A500ETF", "index_tracked": "中证A500", "category": "均衡宽基", "exchange": "SZSE"},
    {"code": "510500", "yf": "510500.SS", "qt": "sh510500", "name": "南方中证500ETF", "index_tracked": "中证500", "category": "中盘宽基", "exchange": "SSE"},
    {"code": "512100", "yf": "512100.SS", "qt": "sh512100", "name": "南方中证1000ETF", "index_tracked": "中证1000", "category": "小盘宽基", "exchange": "SSE"},
    {"code": "588000", "yf": "588000.SS", "qt": "sh588000", "name": "华夏科创50ETF", "index_tracked": "科创50", "category": "科创成长", "exchange": "SSE"},
    {"code": "159915", "yf": "159915.SZ", "qt": "sz159915", "name": "易方达创业板ETF", "index_tracked": "创业板指", "category": "创业成长", "exchange": "SZSE"},
    {"code": "512890", "yf": "512890.SS", "qt": "sh512890", "name": "华泰柏瑞红利低波ETF", "index_tracked": "中证红利低波", "category": "红利因子", "exchange": "SSE"},
    {"code": "513130", "yf": "513130.SS", "qt": "sh513130", "name": "华泰柏瑞恒生科技ETF", "index_tracked": "恒生科技", "category": "跨境港股", "exchange": "SSE"},
    {"code": "513100", "yf": "513100.SS", "qt": "sh513100", "name": "国泰纳指ETF", "index_tracked": "纳斯达克100", "category": "跨境美股", "exchange": "SSE"},
    {"code": "513500", "yf": "513500.SS", "qt": "sh513500", "name": "博时标普500ETF", "index_tracked": "标普500", "category": "跨境美股", "exchange": "SSE"},
    {"code": "518880", "yf": "518880.SS", "qt": "sh518880", "name": "华安黄金ETF", "index_tracked": "Au99.99黄金", "category": "商品黄金", "exchange": "SSE"},
    {"code": "511010", "yf": "511010.SS", "qt": "sh511010", "name": "国泰5年期国债ETF", "index_tracked": "上证5年期国债", "category": "利率债", "exchange": "SSE"},
    {"code": "511090", "yf": "511090.SS", "qt": "sh511090", "name": "鹏扬30年期国债ETF", "index_tracked": "中债30年期国债", "category": "利率债", "exchange": "SSE"},
]

GLOBAL_TICKERS: List[Dict[str, Any]] = [
    {"id": "SPY", "symbol": "SPY", "qt": "usSPY", "name": "标普 500 ETF (SPY)", "region": "美股", "market": "US", "tracked_index": "标普 500 指数", "has_volume": True, "history_key": "etf_spy_close"},
    {"id": "QQQ", "symbol": "QQQ", "qt": "usQQQ", "name": "纳斯达克 100 ETF (QQQ)", "region": "美股", "market": "US", "tracked_index": "纳斯达克 100 指数", "has_volume": True, "history_key": "etf_qqq_close"},
    {"id": "DJI", "symbol": "^DJI", "qt": "usDJI", "name": "道琼斯工业指数", "region": "美股", "market": "US", "tracked_index": "道琼斯工业平均", "has_volume": False, "history_key": None},
    {"id": "VIX", "symbol": "^VIX", "qt": "", "name": "CBOE 波动率指数 (VIX)", "region": "美股", "market": "US", "tracked_index": "标普500隐含波动率", "has_volume": False, "history_key": None},
    {"id": "000001", "symbol": "000001.SS", "qt": "sh000001", "name": "上证指数", "region": "A股", "market": "CN", "tracked_index": "上海证券综合指数", "has_volume": True, "history_key": None},
    {"id": "399001", "symbol": "399001.SZ", "qt": "sz399001", "name": "深证成指", "region": "A股", "market": "CN", "tracked_index": "深圳成份指数", "has_volume": True, "history_key": None},
    {"id": "159915", "symbol": "159915.SZ", "qt": "sz159915", "name": "创业板 ETF (159915)", "region": "A股", "market": "CN", "tracked_index": "创业板指数", "has_volume": True, "history_key": None},
    {"id": "510300", "symbol": "510300.SS", "qt": "sh510300", "name": "沪深 300 ETF (510300)", "region": "A股", "market": "CN", "tracked_index": "沪深 300 指数", "has_volume": True, "history_key": "etf_510300_close"},
    {"id": "512890", "symbol": "512890.SS", "qt": "sh512890", "name": "中证红利低波 ETF (512890)", "region": "A股", "market": "CN", "tracked_index": "中证红利低波指数", "has_volume": True, "history_key": "etf_512890_close"},
    {"id": "HSI", "symbol": "^HSI", "qt": "hkHSI", "name": "恒生指数 (HSI)", "region": "港股", "market": "HK", "tracked_index": "香港恒生指数", "has_volume": False, "history_key": "idx_hsi_close"},
    {"id": "2800", "symbol": "2800.HK", "qt": "hk02800", "name": "盈富基金 (2800.HK)", "region": "港股", "market": "HK", "tracked_index": "恒生指数", "has_volume": True, "history_key": None},
    {"id": "2828", "symbol": "2828.HK", "qt": "hk02828", "name": "恒生中国企业 (2828.HK)", "region": "港股", "market": "HK", "tracked_index": "恒生中国企业指数", "has_volume": True, "history_key": None},
    {"id": "3033", "symbol": "3033.HK", "qt": "hk03033", "name": "南方恒生科技 (3033.HK)", "region": "港股", "market": "HK", "tracked_index": "恒生科技指数", "has_volume": True, "history_key": None},
    {"id": "GLD", "symbol": "GLD", "qt": "usGLD", "name": "黄金现货 ETF (GLD)", "region": "商品", "market": "US", "tracked_index": "伦敦现货黄金", "has_volume": True, "history_key": "etf_gld_close"},
    {"id": "BRENT", "symbol": "BZ=F", "qt": "", "name": "布伦特原油期货", "region": "商品", "market": "US", "tracked_index": "ICE Brent Crude", "has_volume": False, "history_key": None},
    {"id": "TLT", "symbol": "TLT", "qt": "usTLT", "name": "美债 20年+ ETF (TLT)", "region": "美债", "market": "US", "tracked_index": "ICE 美国20年+国债", "has_volume": True, "history_key": "etf_tlt_close"},
    {"id": "DXY", "symbol": "DX-Y.NYB", "qt": "", "name": "美元指数 (DXY)", "region": "外汇", "market": "US", "tracked_index": "ICE 美元指数", "has_volume": False, "history_key": "dxy_close"},
    {"id": "USDCNY", "symbol": "CNY=X", "qt": "", "name": "美元兑人民币 (USD/CNY)", "region": "外汇", "market": "CN", "tracked_index": "在岸即期汇率参考", "has_volume": False, "history_key": "usdcny_close"},
    {"id": "USDHKD", "symbol": "HKD=X", "qt": "", "name": "美元兑港元 (USD/HKD)", "region": "外汇", "market": "HK", "tracked_index": "港币汇率参考", "has_volume": False, "history_key": None},
]

FRED_US_SERIES: List[Tuple[str, str, str]] = [
    ("3M", "美债 3M", "DGS3MO"),
    ("1Y", "美债 1Y", "DGS1"),
    ("2Y", "美债 2Y", "DGS2"),
    ("5Y", "美债 5Y", "DGS5"),
    ("10Y", "美债 10Y", "DGS10"),
    ("30Y", "美债 30Y", "DGS30"),
]


def now_bjt() -> datetime:
    return datetime.now(BJT)


def now_bjt_iso() -> str:
    return now_bjt().strftime("%Y-%m-%dT%H:%M:%S+08:00")


def today_bjt_str() -> str:
    return now_bjt().strftime("%Y-%m-%d")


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
        ref = (ref_dt or now_bjt()).date()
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


def load_json(path: Path) -> Optional[Dict[str, Any]]:
    if not path.exists():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return None


def save_json(path: Path, data: Any, compact: bool = False) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    if compact:
        path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    else:
        path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")


def save_bundle_js(latest: Dict[str, Any], history: Dict[str, Any]) -> None:
    BUNDLE_JS_PATH.parent.mkdir(parents=True, exist_ok=True)
    payload = json.dumps({"latest": latest, "history": history}, ensure_ascii=False, separators=(",", ":"))
    BUNDLE_JS_PATH.write_text(
        "// Auto-generated offline snapshot bundle\n"
        f"window.__GLOBAL_FLOW_DATA__ = {payload};\n",
        encoding="utf-8",
    )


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


# ============================================================================
# NEW v4 ENGINE 1: TRANSPARENT 5-FACTOR MARKET TEMPERATURE GAUGE (0–100)
# ============================================================================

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
    """
    Compute real-data 5-factor market temperature (0–100) and rolling 1Y history from OHLCV bars.
    bars format: [[date, open, high, low, close, volume], ...] ascending by date.

    Factors (normalized to sum to 100% weight):
      1. 1Y Price Position (30%): position within rolling 252-day [min, max]
      2. MA250 Deviation  (20%): (close / MA250 - 1) mapped [-20%, +20%] -> [0, 100]
      3. 60D Momentum     (15%): 60-day return mapped [-15%, +15%] -> [0, 100]
      4. 3Y Long Position (25%): position within rolling 756-day (3Y) [min, max]
      5. 20D Volume Heat  (10%): vol / avg20_vol mapped [0.4x, 2.2x] -> [0, 100] (if available)
    """
    if not bars or len(bars) < 65:
        return None

    dates = [b[0] for b in bars]
    closes = [float(b[4]) for b in bars]
    vols = [float(b[5] or 0) for b in bars]
    n = len(bars)

    def eval_at(idx: int) -> Tuple[float, List[Dict[str, Any]]]:
        c = closes[idx]
        # 1. 1Y Position
        w1y = closes[max(0, idx - 251): idx + 1]
        lo1, hi1 = min(w1y), max(w1y)
        f1 = ((c - lo1) / (hi1 - lo1) * 100.0) if hi1 > lo1 else 50.0

        # 2. MA250 Deviation
        ma_win = closes[max(0, idx - 249): idx + 1]
        ma250 = sum(ma_win) / len(ma_win)
        dev_pct = ((c - ma250) / ma250) * 100.0 if ma250 > 0 else 0.0
        f2 = clamp(((dev_pct + 20.0) / 40.0) * 100.0)

        # 3. 60D Momentum
        prev60 = closes[max(0, idx - 60)]
        mom60_pct = ((c - prev60) / prev60) * 100.0 if prev60 > 0 else 0.0
        f3 = clamp(((mom60_pct + 15.0) / 30.0) * 100.0)

        # 4. 3Y Long-Term Position
        w3y = closes[max(0, idx - 755): idx + 1]
        lo3, hi3 = min(w3y), max(w3y)
        f4 = ((c - lo3) / (hi3 - lo3) * 100.0) if hi3 > lo3 else 50.0

        # 5. 20D Volume Heat (optional if index has no volume)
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

    # Compute last 252 trading days of temperature history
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


# ============================================================================
# NEW v4 ENGINE 2: EQUITY-VS-BOND RELATIVE STRENGTH RATIOS (3Y PERCENTILE)
# ============================================================================

def compute_equity_bond_ratios(symbol_ohlcv: Dict[str, Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Compute real 3-year equity/bond ETF price ratio percentiles & 1Y comparison curves."""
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

        # 3Y window (~756 trading days) for percentile
        win_3y = common_dates[-756:]
        ratios_3y = [eq_map[d] / bd_map[d] for d in win_3y]
        cur_ratio = ratios_3y[-1]
        lo, hi = min(ratios_3y), max(ratios_3y)
        pct_3y = round(((cur_ratio - lo) / (hi - lo)) * 100.0, 1) if hi > lo else 50.0
        zone_lbl, zone_lvl = classify_temperature_zone(pct_3y)

        # 1Y normalized series (date, eq_norm_100, bd_norm_100, ratio)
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


# ============================================================================
# NEW v4 ENGINE 3: MULTI-WINDOW ETF FLOW AGGREGATOR (1D/5D/10D/20D/60D)
# ============================================================================

def compute_etf_multi_window_flows(daily_flows: List[Tuple[str, float]]) -> Dict[str, Any]:
    """
    Given ascending [(date, net_flow_yi), ...], compute 1D, 5D, 10D, 20D, 60D sums
    and consecutive inflow/outflow streak. Returns None for windows lacking enough days.
    """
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

    return {
        "d1": win_sum(1),
        "d5": win_sum(5),
        "d10": win_sum(10),
        "d20": win_sum(20),
        "d60": win_sum(60),
        "streak": streak,
    }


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


# ============================================================================
# LIVE FETCHERS (BONDS / ETF SHARES / GLOBAL / SOUTHBOUND)
# ============================================================================

def fetch_us_treasury_official_csv(years: List[int], timeout: int = 15) -> Dict[str, Dict[str, float]]:
    import requests  # type: ignore

    col_map = {"1 Mo": "1M", "3 Mo": "3M", "6 Mo": "6M", "1 Yr": "1Y", "2 Yr": "2Y", "5 Yr": "5Y", "10 Yr": "10Y", "30 Yr": "30Y"}
    headers = {"User-Agent": "Mozilla/5.0 (compatible; GlobalFlowRadar/4.0)"}
    out: Dict[str, Dict[str, float]] = {}
    for yr in years:
        url = (
            f"https://home.treasury.gov/resource-center/data-chart-center/interest-rates/"
            f"daily-treasury-rates.csv/{yr}/all?type=daily_treasury_yield_curve&field_tdr_date_value={yr}&page&_format=csv"
        )
        try:
            resp = requests.get(url, headers=headers, timeout=timeout)
            resp.raise_for_status()
            for row in csv.DictReader(io.StringIO(resp.text)):
                raw_date = (row.get("Date") or "").strip()
                if not raw_date:
                    continue
                try:
                    dt = datetime.strptime(raw_date, "%m/%d/%Y").strftime("%Y-%m-%d")
                except ValueError:
                    continue
                entry = {t: round(v, 3) for c, t in col_map.items() if (v := safe_float(row.get(c))) is not None}
                if entry:
                    out[dt] = entry
        except Exception as exc:
            print(f"[warn] US Treasury CSV {yr} failed: {exc}", file=sys.stderr)
    return out


def fetch_fred_us_backup(timeout: int = 12) -> Dict[str, Dict[str, float]]:
    import requests  # type: ignore

    out: Dict[str, Dict[str, float]] = {}
    headers = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36"}
    for tenor, _, series_id in FRED_US_SERIES:
        try:
            resp = requests.get(f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={series_id}", headers=headers, timeout=timeout)
            resp.raise_for_status()
            reader = csv.reader(io.StringIO(resp.text))
            next(reader, None)
            for parts in list(reader)[-380:]:
                if len(parts) >= 2 and (v := safe_float(parts[1])) is not None:
                    out.setdefault(parts[0].strip(), {})[tenor] = round(v, 3)
        except Exception as exc:
            print(f"[warn] FRED {series_id} failed: {exc}", file=sys.stderr)
    return out


def fetch_chinabond_chunked(days_back: int = 460) -> Dict[str, Dict[str, float]]:
    import akshare as ak  # type: ignore

    end_dt = now_bjt()
    start_limit = end_dt - timedelta(days=days_back)
    cn_hist: Dict[str, Dict[str, float]] = {}
    col_map = [
        ("3M", ["3月"]), ("6M", ["6月"]), ("1Y", ["1年", "1.0年"]), ("2Y", ["2年", "2.0年"]),
        ("3Y", ["3年", "3.0年"]), ("5Y", ["5年", "5.0年"]), ("7Y", ["7年", "7.0年"]),
        ("10Y", ["10年", "10.0年"]), ("30Y", ["30年", "30.0年"]),
    ]
    cursor_end = end_dt
    while cursor_end > start_limit:
        cursor_start = max(start_limit, cursor_end - timedelta(days=85))
        for attempt in range(2):
            try:
                df = ak.bond_china_yield(start_date=cursor_start.strftime("%Y%m%d"), end_date=cursor_end.strftime("%Y%m%d"))
                if df is not None and not df.empty:
                    curve_col = next((c for c in df.columns if "曲线名称" in str(c)), None)
                    date_col = next((c for c in df.columns if "日期" in str(c)), None)
                    if curve_col:
                        df = df[df[curve_col].astype(str).str.contains("中债国债收益率曲线", na=False)]
                    if date_col is not None and not df.empty:
                        for _, row in df.iterrows():
                            dt = str(row[date_col])[:10]
                            entry = cn_hist.setdefault(dt, {})
                            for tenor, names in col_map:
                                for col in df.columns:
                                    if str(col).strip() in names and (v := safe_float(row[col])) is not None:
                                        entry[tenor] = round(v, 3)
                                        break
                break
            except Exception as exc:
                if attempt == 1:
                    print(f"[warn] ChinaBond chunk failed: {exc}", file=sys.stderr)
        cursor_end = cursor_start - timedelta(days=1)
    return {d: v for d, v in cn_hist.items() if v}


def fetch_cn_eastmoney_yields(page_size: int = 500) -> Dict[str, Dict[str, float]]:
    """Fetch ChinaBond 2Y/5Y/10Y/30Y yields from Eastmoney RPTA_WEB_TREASURYYIELD to fill any gaps."""
    import requests  # type: ignore

    col_map = {
        "EMM00588704": "2Y",
        "EMM00166462": "5Y",
        "EMM00166466": "10Y",
        "EMM00166469": "30Y",
    }
    out: Dict[str, Dict[str, float]] = {}
    try:
        resp = requests.get(
            "https://datacenter-web.eastmoney.com/api/data/v1/get",
            params={
                "reportName": "RPTA_WEB_TREASURYYIELD",
                "columns": "SOLAR_DATE,EMM00588704,EMM00166462,EMM00166466,EMM00166469",
                "sortColumns": "SOLAR_DATE",
                "sortTypes": "-1",
                "pageNumber": "1",
                "pageSize": str(page_size),
            },
            headers={"User-Agent": "Mozilla/5.0", "Referer": "https://data.eastmoney.com/"},
            timeout=12,
        )
        resp.raise_for_status()
        for r in (resp.json().get("result") or {}).get("data") or []:
            dt = str(r.get("SOLAR_DATE", ""))[:10]
            if not dt:
                continue
            for col, tenor in col_map.items():
                if (v := safe_float(r.get(col))) is not None:
                    out.setdefault(dt, {})[tenor] = round(v, 3)
    except Exception as exc:
        print(f"[warn] Eastmoney CN yield supplement failed: {exc}", file=sys.stderr)
    return out


def fetch_eastmoney_etf_shares_snapshot(etf_metas: List[Dict[str, str]]) -> Dict[str, float]:
    """Fetch latest total ETF shares (f84, raw 份 -> 亿份) from Eastmoney push2 as fallback."""
    import requests  # type: ignore

    out: Dict[str, float] = {}
    headers = {"User-Agent": "Mozilla/5.0", "Referer": "https://quote.eastmoney.com/"}
    for meta in etf_metas:
        code = meta["code"]
        mkt_id = "1" if meta["exchange"] == "SSE" else "0"
        try:
            resp = requests.get(
                "https://push2.eastmoney.com/api/qt/stock/get",
                params={"secid": f"{mkt_id}.{code}", "fields": "f57,f84"},
                headers=headers,
                timeout=8,
            )
            resp.raise_for_status()
            data = resp.json().get("data") or {}
            yi, anom = normalize_shares_to_yi(data.get("f84"), unit_hint="份")
            if yi is not None and not anom:
                out[code] = yi
        except Exception as exc:
            print(f"[warn] Eastmoney share fallback {code} failed: {exc}", file=sys.stderr)
    return out


def fetch_bonds_live() -> Tuple[Dict[str, Any], Dict[str, Any], Dict[str, Dict[str, Optional[float]]]]:
    fetched_at = now_bjt_iso()
    daily_hist: Dict[str, Dict[str, Optional[float]]] = {}
    cur_year = now_bjt().year

    us_hist = fetch_us_treasury_official_csv([cur_year - 1, cur_year])
    us_source = "美国财政部官方收益率曲线" if us_hist else ""
    if not us_hist:
        us_hist = fetch_fred_us_backup()
        if us_hist:
            us_source = "FRED (U.S. Treasury)"

    cn_hist = fetch_chinabond_chunked(days_back=460)
    cn_source = "中债估值中心 (ChinaBond)" if cn_hist else ""
    cn_em_map = fetch_cn_eastmoney_yields(page_size=500)
    if cn_em_map:
        filled_days = 0
        for d, tenors in cn_em_map.items():
            entry = cn_hist.setdefault(d, {})
            for t, v in tenors.items():
                if t not in entry:
                    entry[t] = v
                    if t == "10Y":
                        filled_days += 1
        cn_source = f"{cn_source} + 东财补全({filled_days}日)" if cn_source else "东方财富中债"

    us_curve, us_as_of = [], None
    if us_hist:
        us_dates = sorted(us_hist.keys())
        for d in us_dates:
            if "10Y" in us_hist[d]:
                daily_hist.setdefault(d, {})["us_10y_yield"] = us_hist[d]["10Y"]
            if "2Y" in us_hist[d]:
                daily_hist.setdefault(d, {})["us_2y_yield"] = us_hist[d]["2Y"]
        ld, pd = us_dates[-1], (us_dates[-2] if len(us_dates) >= 2 else None)
        us_as_of = ld
        for tenor in ["1M", "3M", "6M", "1Y", "2Y", "5Y", "10Y", "30Y"]:
            if (cur := us_hist[ld].get(tenor)) is not None:
                prv = us_hist[pd].get(tenor) if pd else None
                chg = round((cur - prv) * 100.0, 2) if prv is not None else None
                us_curve.append({"tenor": tenor, "label": f"美债 {tenor}", "yield": cur, "change_bp": chg, "as_of": ld, "anomaly": check_anomaly(yield_change_bp=chg)})

    cn_curve, cn_as_of = [], None
    if cn_hist:
        cn_dates = sorted(cn_hist.keys())
        for d in cn_dates:
            if "10Y" in cn_hist[d]:
                daily_hist.setdefault(d, {})["cn_10y_yield"] = cn_hist[d]["10Y"]
            if "2Y" in cn_hist[d]:
                daily_hist.setdefault(d, {})["cn_2y_yield"] = cn_hist[d]["2Y"]
            if "1Y" in cn_hist[d]:
                daily_hist.setdefault(d, {})["cn_1y_yield"] = cn_hist[d]["1Y"]
        ld, pd = cn_dates[-1], (cn_dates[-2] if len(cn_dates) >= 2 else None)
        cn_as_of = ld
        for tenor in ["3M", "6M", "1Y", "2Y", "3Y", "5Y", "7Y", "10Y", "30Y"]:
            if (cur := cn_hist[ld].get(tenor)) is not None:
                prv = cn_hist[pd].get(tenor) if pd else None
                chg = round((cur - prv) * 100.0, 2) if prv is not None else None
                cn_curve.append({"tenor": tenor, "label": f"中债 {tenor}", "yield": cur, "change_bp": chg, "as_of": ld, "anomaly": check_anomaly(yield_change_bp=chg)})

    get_y = lambda curve, t: next((x["yield"] for x in curve if x["tenor"] == t and not x.get("anomaly")), None)
    us_10y, us_2y = get_y(us_curve, "10Y"), get_y(us_curve, "2Y")
    cn_10y, cn_2y, cn_1y, cn_3y = get_y(cn_curve, "10Y"), get_y(cn_curve, "2Y"), get_y(cn_curve, "1Y"), get_y(cn_curve, "3Y")

    us_10y_2y_bp = round((us_10y - us_2y) * 100) if (us_10y is not None and us_2y is not None) else None
    cn_10y_2y_bp = round((cn_10y - cn_2y) * 100) if (cn_10y is not None and cn_2y is not None) else None
    cn_10y_1y_bp = round((cn_10y - cn_1y) * 100) if (cn_10y is not None and cn_1y is not None) else None
    cn_10y_3y_bp = round((cn_10y - cn_3y) * 100) if (cn_10y is not None and cn_3y is not None) else None
    us_cn_spread_bp = round((us_10y - cn_10y) * 100) if (us_10y is not None and cn_10y is not None) else None

    missing_fields = [lbl for lbl, v in [("美债10Y", us_10y), ("美债2Y", us_2y), ("中债10Y", cn_10y)] if v is None]
    status = "missing" if (not us_curve and not cn_curve) else ("partial" if missing_fields else ("stale" if (is_stale_date(cn_as_of) or is_stale_date(us_as_of)) else "ok"))
    cn_slope_lbl = "中债 10Y−2Y" if cn_10y_2y_bp is not None else "中债 10Y−1Y"
    cn_slope_val = cn_10y_2y_bp if cn_10y_2y_bp is not None else cn_10y_1y_bp

    return (
        {
            "cn_curve": cn_curve,
            "us_curve": us_curve,
            "spreads": {"us_cn_10y_bp": us_cn_spread_bp, "us_10y_2y_bp": us_10y_2y_bp, "cn_10y_2y_bp": cn_10y_2y_bp, "cn_10y_1y_bp": cn_10y_1y_bp, "cn_10y_3y_bp": cn_10y_3y_bp},
            "regime_notes": build_bond_regime_notes(cn_10y, us_10y, us_10y_2y_bp, us_cn_spread_bp, cn_slope_lbl, cn_slope_val),
        },
        {"name": " + ".join([s for s in (cn_source, us_source) if s]) or "不可达", "status": status, "missing_fields": missing_fields, "as_of": max([d for d in (cn_as_of, us_as_of) if d], default=None), "cn_as_of": cn_as_of, "us_as_of": us_as_of, "fetched_at": fetched_at},
        daily_hist,
    )


def load_shares_cache() -> Dict[str, Dict[str, float]]:
    """Reuse verified v3/v4 share cache (strictly checking numeric bounds)."""
    raw = load_json(SHARES_CACHE_PATH)
    if not raw or raw.get("schema_version") not in (3, 4):
        return {}
    return raw.get("by_date") or {}


def save_shares_cache(by_date: Dict[str, Dict[str, float]]) -> None:
    trimmed = {d: by_date[d] for d in sorted(by_date.keys())[-260:]}
    save_json(SHARES_CACHE_PATH, {"schema_version": SCHEMA_VERSION, "updated_at": now_bjt_iso(), "by_date": trimmed}, compact=True)


def fetch_official_etf_shares_history(target_dates: List[str], cache_by_date: Dict[str, Dict[str, float]]) -> Tuple[Dict[str, Dict[str, float]], str]:
    tracked_sse = {m["code"] for m in CORE_CN_ETFS if m["exchange"] == "SSE"}
    tracked_szse = {m["code"] for m in CORE_CN_ETFS if m["exchange"] == "SZSE"}
    src_tags: List[str] = []

    try:
        import akshare as ak  # type: ignore

        end_dt = now_bjt()
        sz_ok = False
        sz_fn = getattr(ak, "fund_scale_daily_szse", None)
        if sz_fn is not None:
            sz_params = set(inspect.signature(sz_fn).parameters.keys())
            if "start_date" in sz_params and "end_date" in sz_params:
                # Use smaller 40-day chunks so a single wide SZSE range failure cannot wipe 6 months
                for chunk_idx in range(8):
                    c_end = end_dt - timedelta(days=chunk_idx * 40)
                    c_start = c_end - timedelta(days=39)
                    try:
                        kw: Dict[str, Any] = {"start_date": c_start.strftime("%Y%m%d"), "end_date": c_end.strftime("%Y%m%d")}
                        if "symbol" in sz_params:
                            kw["symbol"] = "ETF"
                        df_sz = sz_fn(**kw)
                        if df_sz is not None and not df_sz.empty:
                            c_col = next((c for c in df_sz.columns if "代码" in str(c)), None)
                            s_col = next((c for c in df_sz.columns if "份额" in str(c)), None)
                            d_col = next((c for c in df_sz.columns if "日期" in str(c) and "成立" not in str(c)), None)
                            if c_col and s_col and d_col:
                                unit_hint = "亿份" if "亿" in str(s_col) else ("万份" if "万" in str(s_col) else "份")
                                for _, r in df_sz.iterrows():
                                    code = str(r[c_col]).strip().zfill(6)
                                    if code not in tracked_szse:
                                        continue
                                    yi, anom = normalize_shares_to_yi(r[s_col], unit_hint=unit_hint)
                                    if yi is not None and not anom:
                                        cache_by_date.setdefault(str(r[d_col])[:10], {})[code] = yi
                                        sz_ok = True
                    except Exception as exc:
                        print(f"[warn] SZSE chunk {chunk_idx} failed: {exc}", file=sys.stderr)
            elif "date" in sz_params:
                for d in target_dates[-30:]:
                    if all(c in cache_by_date.get(d, {}) for c in tracked_szse) and d != target_dates[-1]:
                        continue
                    try:
                        df_sz = sz_fn(date=d.replace("-", ""))
                        if df_sz is None or df_sz.empty:
                            continue
                        c_col = next((c for c in df_sz.columns if "代码" in str(c)), None)
                        s_col = next((c for c in df_sz.columns if "份额" in str(c)), None)
                        if not (c_col and s_col):
                            continue
                        unit_hint = "亿份" if "亿" in str(s_col) else ("万份" if "万" in str(s_col) else "份")
                        for _, r in df_sz.iterrows():
                            code = str(r[c_col]).strip().zfill(6)
                            if code not in tracked_szse:
                                continue
                            yi, anom = normalize_shares_to_yi(r[s_col], unit_hint=unit_hint)
                            if yi is not None and not anom:
                                cache_by_date.setdefault(d, {})[code] = yi
                                sz_ok = True
                    except Exception as exc:
                        print(f"[warn] SZSE {d} failed: {exc}", file=sys.stderr)
        if sz_ok:
            src_tags.append("深交所官方份额")

        sse_fn = getattr(ak, "fund_etf_scale_sse", None)
        sse_ok = False
        if sse_fn is not None:
            sse_params = set(inspect.signature(sse_fn).parameters.keys())
            if "date" in sse_params:
                recent = target_dates[-65:] if len(target_dates) > 65 else list(target_dates)
                to_query = []
                for idx, d in enumerate(recent):
                    ex = cache_by_date.get(d, {})
                    if sum(1 for c in tracked_sse if c in ex) < len(tracked_sse) // 2 or idx >= len(recent) - 2:
                        to_query.append(d)
                for d in to_query[:45]:  # cap per-run calls cleanly
                    try:
                        df_ss = sse_fn(date=d.replace("-", ""))
                        if df_ss is None or df_ss.empty:
                            continue
                        c_col = next((c for c in df_ss.columns if "代码" in str(c)), None)
                        s_col = next((c for c in df_ss.columns if "份额" in str(c) or "规模" in str(c)), None)
                        if not (c_col and s_col):
                            continue
                        unit_hint = "亿份" if "亿" in str(s_col) else ("万份" if "万" in str(s_col) else "份")
                        for _, r in df_ss.iterrows():
                            code = str(r[c_col]).strip()
                            if code not in tracked_sse:
                                continue
                            yi, anom = normalize_shares_to_yi(r[s_col], unit_hint=unit_hint)
                            if yi is not None and not anom:
                                cache_by_date.setdefault(d, {})[code] = yi
                                sse_ok = True
                    except Exception as exc:
                        print(f"[warn] SSE {d} failed: {exc}", file=sys.stderr)
        if sse_ok:
            src_tags.append("上交所官方份额")
    except Exception as exc:
        print(f"[warn] AKShare share sync failed: {exc}", file=sys.stderr)

    # Fallback: for any ETF whose latest cached share is missing or >2 days behind latest_cn_date, pull Eastmoney push2 f84 snapshot
    if target_dates:
        latest_cn_date = target_dates[-1]
        all_cached_dates = sorted(cache_by_date.keys())
        need_em: List[Dict[str, str]] = []
        for meta in CORE_CN_ETFS:
            code = meta["code"]
            c_dates = [d for d in all_cached_dates if code in cache_by_date[d]]
            age = days_between_dates(c_dates[-1], latest_cn_date) if c_dates else 999
            if age is None or age > 2:
                need_em.append(meta)
        if need_em:
            em_snap = fetch_eastmoney_etf_shares_snapshot(need_em)
            if em_snap:
                for code, yi in em_snap.items():
                    cache_by_date.setdefault(latest_cn_date, {})[code] = yi
                src_tags.append(f"东财份额快照补全({len(em_snap)}只)")

    return cache_by_date, " + ".join(src_tags)


def fetch_cn_etfs_live(shares_cache: Dict[str, Dict[str, float]]) -> Tuple[List[Dict[str, Any]], Dict[str, Any], Dict[str, float], Dict[str, Dict[str, Any]]]:
    fetched_at = now_bjt_iso()
    per_symbol_ohlcv: Dict[str, Dict[str, Any]] = {}
    price_by_code_date: Dict[str, Dict[str, float]] = {}
    raw_etf_bars: Dict[str, Any] = {}
    all_cn_dates: set[str] = set()
    latest_bar_date: Optional[str] = None

    try:
        import yfinance as yf  # type: ignore

        for meta in CORE_CN_ETFS:
            code = meta["code"]
            try:
                hist = yf.Ticker(meta["yf"]).history(period="5y")
                if hist is None or len(hist) < 2:
                    continue
                hist = hist.dropna(subset=["Close"])
                if len(hist) < 2:
                    continue
                raw_etf_bars[code] = hist
                ohlcv_rows = []
                pmap: Dict[str, float] = {}
                for idx_dt, row in hist.iterrows():
                    d_str = idx_dt.strftime("%Y-%m-%d")
                    c_val = round(float(row["Close"]), 3)
                    pmap[d_str] = c_val
                    all_cn_dates.add(d_str)
                    ohlcv_rows.append([d_str, round(float(row["Open"]), 3), round(float(row["High"]), 3), round(float(row["Low"]), 3), c_val, int(row["Volume"]) if safe_float(row.get("Volume")) is not None else 0])
                price_by_code_date[code] = pmap
                per_symbol_ohlcv[code] = {"symbol": code, "yf": meta["yf"], "name": meta["name"], "currency": "CNY", "fields": ["date", "open", "high", "low", "close", "volume"], "bars": ohlcv_rows}
                if latest_bar_date is None or ohlcv_rows[-1][0] > latest_bar_date:
                    latest_bar_date = ohlcv_rows[-1][0]
            except Exception as exc:
                print(f"[warn] CN ETF {code} failed: {exc}", file=sys.stderr)
    except Exception as exc:
        print(f"[warn] yfinance CN ETF failed: {exc}", file=sys.stderr)

    shares_cache, share_src = fetch_official_etf_shares_history(sorted(all_cn_dates), shares_cache)
    save_shares_cache(shares_cache)

    equity_codes = {m["code"] for m in CORE_CN_ETFS if m["category"] != "利率债"}
    share_dates = sorted(shares_cache.keys())
    daily_agg_flow: Dict[str, float] = {}
    per_code_latest: Dict[str, Dict[str, Any]] = {}

    for code in [m["code"] for m in CORE_CN_ETFS]:
        c_dates = [d for d in share_dates if code in shares_cache[d]]
        if not c_dates:
            per_code_latest[code] = {"shares_yi": None, "shares_as_of": None, "shares_stale": False, "shares_age_days": None, "shares_frozen_days": 0, "share_diff_yi": None, "net_flow_yi": None, "anomaly": None, "windows": compute_etf_multi_window_flows([])}
            continue

        code_daily_flows: List[Tuple[str, float]] = []
        flow_series_for_file = []
        for i in range(1, len(c_dates)):
            d_cur, d_prev = c_dates[i], c_dates[i - 1]
            gap = days_between_dates(d_prev, d_cur)
            if gap is None or gap <= 0 or gap > MAX_ADJACENT_SHARE_GAP_DAYS:
                continue  # Never treat a multi-week/month cache gap as a 1-day flow
            s_cur, s_prev = shares_cache[d_cur][code], shares_cache[d_prev][code]
            diff = round(s_cur - s_prev, 3)
            if check_anomaly(share_change_pct=(diff / s_prev) * 100.0 if s_prev > 0 else 0.0):
                continue
            px = price_by_code_date.get(code, {}).get(d_cur)
            if px:
                fl = round(diff * px, 2)
                code_daily_flows.append((d_cur, fl))
                flow_series_for_file.append([d_cur, round(s_cur, 2), fl])
                if code in equity_codes:
                    daily_agg_flow[d_cur] = round(daily_agg_flow.get(d_cur, 0.0) + fl, 2)

        if code in per_symbol_ohlcv and flow_series_for_file:
            per_symbol_ohlcv[code]["etf_flows"] = flow_series_for_file[-90:]

        d_last = c_dates[-1]
        s_last = shares_cache[d_last][code]
        age_days = days_between_dates(d_last, latest_bar_date) if latest_bar_date else None
        is_share_stale = age_days is not None and age_days > MAX_SHARE_STALE_DAYS
        frozen_days = compute_shares_frozen_days([shares_cache[d][code] for d in c_dates])

        diff_last, fl_last, anom_last = None, None, None
        if not is_share_stale and len(c_dates) >= 2:
            d_prev = c_dates[-2]
            gap_last = days_between_dates(d_prev, d_last)
            if gap_last is not None and 0 < gap_last <= MAX_ADJACENT_SHARE_GAP_DAYS:
                s_prev = shares_cache[d_prev][code]
                diff_raw = round(s_last - s_prev, 3)
                anom_last = check_anomaly(share_change_pct=(diff_raw / s_prev) * 100.0 if s_prev > 0 else 0.0)
                px = price_by_code_date.get(code, {}).get(d_last) or (float(raw_etf_bars[code]["Close"].iloc[-1]) if code in raw_etf_bars else None)
                if not anom_last:
                    diff_last = diff_raw
                    fl_last = round(diff_raw * px, 2) if px else None

        windows = compute_etf_multi_window_flows([]) if is_share_stale else compute_etf_multi_window_flows(code_daily_flows)
        per_code_latest[code] = {
            "shares_yi": s_last,
            "shares_as_of": d_last,
            "shares_stale": is_share_stale,
            "shares_age_days": age_days,
            "shares_frozen_days": frozen_days,
            "share_diff_yi": diff_last,
            "net_flow_yi": fl_last,
            "anomaly": anom_last,
            "windows": windows,
        }

    results: List[Dict[str, Any]] = []
    missing_shares, stale_shares, missing_flows = [], [], []

    for meta in CORE_CN_ETFS:
        code = meta["code"]
        hist = raw_etf_bars.get(code)
        if hist is None:
            continue
        last_row, prev_row = hist.iloc[-1], hist.iloc[-2]
        bar_date = hist.index[-1].strftime("%Y-%m-%d")
        price, prev_close = round(float(last_row["Close"]), 3), round(float(prev_row["Close"]), 3)
        open_px, high_px, low_px = round(float(last_row["Open"]), 3), round(float(last_row["High"]), 3), round(float(last_row["Low"]), 3)
        change_pct = round(((price - prev_close) / prev_close) * 100.0, 2) if prev_close > 0 else None
        amp_pct = round(((high_px - low_px) / prev_close) * 100.0, 2) if prev_close > 0 else None

        turn_s = (hist["Volume"] * hist["Close"]) / 1e8
        turn_yi = round(float(turn_s.iloc[-1]), 2)
        prev20 = turn_s.tail(21).iloc[:-1]
        avg20_yi = round(float(prev20.mean()), 2) if len(prev20) >= 5 and float(prev20.mean()) > 0 else None
        vol_ratio = round(turn_yi / avg20_yi, 2) if avg20_yi else None

        rets20 = hist["Close"].pct_change().dropna().tail(20) * 100.0
        std20 = round(float(rets20.std()), 2) if len(rets20) >= 10 else None
        z_score = round(change_pct / std20, 2) if (change_pct is not None and std20 and std20 > 0) else None

        c52 = hist["Close"].tail(252)
        h52, l52 = round(float(c52.max()), 3), round(float(c52.min()), 3)
        dd52 = round(((price - h52) / h52) * 100.0, 2) if h52 > 0 else None
        pct52 = round(((price - l52) / (h52 - l52)) * 100.0, 1) if h52 > l52 else None

        sh_info = per_code_latest[code]
        if sh_info["shares_yi"] is None:
            missing_shares.append(code)
        elif sh_info.get("shares_stale"):
            stale_shares.append(f"{code}({sh_info['shares_as_of'][5:]})")
        if sh_info["net_flow_yi"] is None:
            missing_flows.append(code)

        anomaly = check_anomaly(change_pct=change_pct) or sh_info["anomaly"]
        score, sig, sig_lvl = compute_three_factor(vol_ratio, sh_info["net_flow_yi"], change_pct, anomaly=anomaly)
        w = sh_info["windows"]

        results.append(
            {
                "id": code,
                "code": code,
                "qt": meta["qt"],
                "name": meta["name"],
                "index_tracked": meta["index_tracked"],
                "category": meta["category"],
                "exchange": meta["exchange"],
                "market": "CN",
                "as_of": bar_date,
                "price": price,
                "prev_close": prev_close,
                "open": open_px,
                "high": high_px,
                "low": low_px,
                "amplitude_pct": amp_pct,
                "change_pct": change_pct,
                "z_score_20d": z_score,
                "turnover_yi": turn_yi,
                "avg20_turnover_yi": avg20_yi,
                "volume_ratio": vol_ratio,
                "high_52w": h52,
                "low_52w": l52,
                "drawdown_52w_pct": dd52,
                "percentile_52w": pct52,
                "shares_yi": round(sh_info["shares_yi"], 2) if sh_info["shares_yi"] is not None else None,
                "shares_as_of": sh_info["shares_as_of"],
                "shares_stale": bool(sh_info.get("shares_stale")),
                "shares_age_days": sh_info.get("shares_age_days"),
                "shares_frozen_days": int(sh_info.get("shares_frozen_days") or 0),
                "share_diff_yi": sh_info["share_diff_yi"],
                "net_flow_yi": sh_info["net_flow_yi"],
                "flow_5d_yi": w["d5"],
                "flow_10d_yi": w["d10"],
                "flow_20d_yi": w["d20"],
                "flow_60d_yi": w["d60"],
                "flow_streak": w["streak"],
                "net_flow_method": "按收盘价估算" if sh_info["net_flow_yi"] is not None else None,
                "three_factor_score": score,
                "signal": sig,
                "signal_level": sig_lvl,
                "anomaly": anomaly,
                "sparkline": [round(float(x), 3) for x in hist["Close"].tail(20).tolist()],
            }
        )

    missing_fields = []
    if not results:
        status, missing_fields = "missing", ["全部A股ETF"]
    else:
        if missing_shares:
            missing_fields.append(f"份额缺失({len(missing_shares)}/{len(results)}只)")
        if stale_shares:
            missing_fields.append(f"份额过期({len(stale_shares)}/{len(results)}只: {','.join(stale_shares[:4])})")
        if missing_flows:
            missing_fields.append(f"净申赎缺失({len(missing_flows)}/{len(results)}只)")
        status = "degraded" if len(missing_flows) == len(results) else ("partial" if missing_fields else ("stale" if is_stale_date(latest_bar_date) else "ok"))

    return (
        results,
        {"name": "Yahoo Finance 行情" + (f" + {share_src}" if share_src else "（份额暂缺）"), "status": status, "missing_fields": missing_fields, "as_of": latest_bar_date, "fetched_at": fetched_at},
        daily_agg_flow,
        per_symbol_ohlcv,
    )


def fetch_southbound_flow() -> Tuple[Optional[Dict[str, Any]], Dict[str, Any]]:
    fetched_at = now_bjt_iso()
    try:
        import akshare as ak  # type: ignore

        df = ak.stock_hsgt_hist_em(symbol="南向资金")
        if df is not None and len(df) >= 2:
            df = df.dropna(subset=[df.columns[0]])
            d_col = next((c for c in df.columns if "日期" in str(c)), df.columns[0])
            n_col = next((c for c in df.columns if "当日成交净买额" in str(c) or "净买额" in str(c)), None)
            if n_col:
                series = []
                for _, r in df.tail(30).iterrows():
                    d = str(r[d_col])[:10]
                    if d and (v := safe_float(r[n_col])) is not None:
                        series.append([d, round(v / 10000.0, 2) if "万" in str(n_col) else round(v, 2)])
                if series:
                    ld, lv = series[-1]
                    return (
                        {"as_of": ld, "net_buy_yi_hkd": lv, "sum_5d_yi_hkd": round(sum(x[1] for x in series[-5:]), 2), "series": series},
                        {"name": "港股通南向资金 (东方财富/港交所口径)", "status": "ok", "missing_fields": [], "as_of": ld, "fetched_at": fetched_at},
                    )
    except Exception as exc:
        print(f"[warn] Southbound fetch failed: {exc}", file=sys.stderr)
    return None, {"name": "港股通南向资金接口暂不可达", "status": "missing", "missing_fields": ["南向净买额"], "as_of": None, "fetched_at": fetched_at}


def fetch_global_markets_live() -> Tuple[List[Dict[str, Any]], Dict[str, Any], Dict[str, Dict[str, Optional[float]]], Dict[str, Dict[str, Any]]]:
    fetched_at = now_bjt_iso()
    items, daily_hist, per_symbol_ohlcv = [], {}, {}
    latest_by_market: Dict[str, str] = {}
    missing_syms: List[str] = []

    try:
        import yfinance as yf  # type: ignore

        for meta in GLOBAL_TICKERS:
            sym, sid = meta["symbol"], meta["id"]
            try:
                hist = yf.Ticker(sym).history(period="5y")
                if hist is None or len(hist) < 2:
                    missing_syms.append(sid)
                    continue
                hist = hist.dropna(subset=["Close"])
                if len(hist) < 2:
                    missing_syms.append(sid)
                    continue
                last_row, prev_row = hist.iloc[-1], hist.iloc[-2]
                bar_date = hist.index[-1].strftime("%Y-%m-%d")
                mkt = meta["market"]
                if mkt not in latest_by_market or bar_date > latest_by_market[mkt]:
                    latest_by_market[mkt] = bar_date

                price, prev_c = float(last_row["Close"]), float(prev_row["Close"])
                dec = 3 if price < 20 else 2
                p_r, pr_r = round(price, dec), round(prev_c, dec)
                o_r, h_r, l_r = round(float(last_row["Open"]), dec), round(float(last_row["High"]), dec), round(float(last_row["Low"]), dec)
                chg = round(((price - prev_c) / prev_c) * 100.0, 2) if prev_c > 0 else None
                amp = round(((h_r - l_r) / prev_c) * 100.0, 2) if prev_c > 0 else None

                c52 = hist["Close"].tail(252)
                h52, l52 = round(float(c52.max()), dec), round(float(c52.min()), dec)
                dd52 = round(((price - h52) / h52) * 100.0, 2) if h52 > 0 else None
                pct52 = round(((price - l52) / (h52 - l52)) * 100.0, 1) if h52 > l52 else None

                rets20 = hist["Close"].pct_change().dropna().tail(20) * 100.0
                std20 = round(float(rets20.std()), 2) if len(rets20) >= 10 else None
                z_score = round(chg / std20, 2) if (chg is not None and std20 and std20 > 0) else None

                vol_ratio = None
                if meta["has_volume"] and "Volume" in hist.columns:
                    vols = hist["Volume"].dropna()
                    if len(vols) >= 21 and float(vols.tail(21).iloc[:-1].mean()) > 0:
                        vol_ratio = round(float(vols.iloc[-1]) / float(vols.tail(21).iloc[:-1].mean()), 2)

                anomaly = check_anomaly(change_pct=chg) if sid != "VIX" else None
                st_lbl, st_lvl, st_desc = build_market_state(dd52, pct52, anomaly=anomaly)
                items.append(
                    {
                        "id": sid, "symbol": sym, "qt": meta["qt"], "name": meta["name"], "region": meta["region"], "market": mkt,
                        "tracked_index": meta["tracked_index"], "as_of": bar_date, "price": p_r, "prev_close": pr_r, "open": o_r, "high": h_r, "low": l_r,
                        "amplitude_pct": amp, "change_pct": chg, "z_score_20d": z_score, "high_52w": h52, "low_52w": l52,
                        "drawdown_52w_pct": dd52, "percentile_52w": pct52, "volume_ratio": vol_ratio,
                        "state_label": st_lbl, "state_level": st_lvl, "state_desc": st_desc, "anomaly": anomaly,
                        "sparkline": [round(float(x), dec) for x in hist["Close"].tail(20).tolist()],
                    }
                )
                ohlcv = []
                for idx_dt, r in hist.iterrows():
                    ds = idx_dt.strftime("%Y-%m-%d")
                    cv = round(float(r["Close"]), dec)
                    ohlcv.append([ds, round(float(r["Open"]), dec), round(float(r["High"]), dec), round(float(r["Low"]), dec), cv, int(r["Volume"]) if (meta["has_volume"] and safe_float(r.get("Volume")) is not None) else 0])
                    if meta.get("history_key"):
                        daily_hist.setdefault(ds, {})[meta["history_key"]] = cv
                per_symbol_ohlcv[sid] = {"symbol": sid, "yf": sym, "name": meta["name"], "region": meta["region"], "fields": ["date", "open", "high", "low", "close", "volume"], "bars": ohlcv}
            except Exception as exc:
                missing_syms.append(sid)
                print(f"[warn] Global {sym} failed: {exc}", file=sys.stderr)
    except Exception as exc:
        print(f"[warn] yfinance global failed: {exc}", file=sys.stderr)

    latest_date = max(latest_by_market.values(), default=None)
    missing_fields = [f"缺失标的({','.join(missing_syms)})"] if missing_syms else []
    status = "missing" if not items else ("partial" if missing_syms else ("stale" if is_stale_date(latest_date) else "ok"))
    return items, {"name": "Yahoo Finance (5Y 日线与收盘快照)", "status": status, "missing_fields": missing_fields, "as_of": latest_date, "as_of_by_market": latest_by_market, "fetched_at": fetched_at}, daily_hist, per_symbol_ohlcv


def compute_global_health(sources: Dict[str, Dict[str, Any]]) -> Tuple[str, str, List[str]]:
    labels = {"cn_etf": "A股ETF资金流", "bonds": "中美国债收益率", "global": "全球市场行情", "southbound": "港股通南向"}
    rank = {"ok": 0, "stale": 1, "partial": 2, "degraded": 3, "fallback": 3, "missing": 4}
    worst, degraded = "ok", []
    for key, title in labels.items():
        s = sources.get(key)
        if not s:
            continue
        st = s.get("status", "missing")
        if rank.get(st, 4) > rank.get(worst, 0):
            worst = st
        if st != "ok":
            miss = s.get("missing_fields") or []
            degraded.append(f"{title}（{'、'.join(miss)}）" if miss else f"{title}({st})")
    if worst == "ok":
        return "ok", "全部核心模块字段完整且同步正常", []
    if all((sources.get(k) or {}).get("status") == "missing" for k in ("cn_etf", "bonds", "global")):
        return "missing", "全部核心上游数据源暂不可达", degraded
    return "degraded", f"部分字段降级：{'；'.join(degraded)}", degraded


def build_anomalies_and_facts(
    cn_etfs: List[Dict[str, Any]],
    bonds: Dict[str, Any],
    global_markets: List[Dict[str, Any]],
    southbound: Optional[Dict[str, Any]],
    temperatures: Optional[Dict[str, Any]] = None,
) -> Tuple[List[Dict[str, Any]], List[str]]:
    temperatures = temperatures or {}
    anomalies, seen = [], set()
    for e in cn_etfs:
        rs = []
        if e.get("volume_ratio") is not None and float(e["volume_ratio"]) >= 2.0:
            rs.append(f"量能放大 {e['volume_ratio']:.2f}x")
        if e.get("z_score_20d") is not None and abs(float(e["z_score_20d"])) >= 2.0:
            rs.append(f"涨跌幅超2σ ({e['change_pct']:+.2f}%)")
        if e.get("shares_yi") and e.get("share_diff_yi") is not None:
            pct_sh = (float(e["share_diff_yi"]) / max(0.01, float(e["shares_yi"]) - float(e["share_diff_yi"]))) * 100.0
            if abs(pct_sh) >= 5.0:
                rs.append(f"单日份额变动 {pct_sh:+.1f}%")
        if rs:
            seen.add(e["id"])
            anomalies.append({"id": e["id"], "name": e["name"], "market": "A股ETF", "price": e["price"], "change_pct": e["change_pct"], "reasons": rs})
    for g in global_markets:
        if g["id"] in seen:
            continue
        rs = []
        if g.get("volume_ratio") is not None and float(g["volume_ratio"]) >= 2.0:
            rs.append(f"量能放大 {g['volume_ratio']:.2f}x")
        if g.get("z_score_20d") is not None and abs(float(g["z_score_20d"])) >= 2.0:
            rs.append(f"单日变动超2σ ({g['change_pct']:+.2f}%)")
        if rs:
            anomalies.append({"id": g["id"], "name": g["name"], "market": g["region"], "price": g["price"], "change_pct": g["change_pct"], "reasons": rs})

    facts = []
    t_cn = temperatures.get("CN")
    t_us = temperatures.get("US")
    if t_cn and t_us:
        facts.append(f"5 因子市场位置温度：A 股(510300) {t_cn['score']} 分（{t_cn['zone_label']}），美股(SPY) {t_us['score']} 分（{t_us['zone_label']}）。")
    eq_etfs = [e for e in cn_etfs if e.get("category") != "利率债"]
    flows = [float(e["net_flow_yi"]) for e in eq_etfs if e.get("net_flow_yi") is not None]
    if flows:
        tot = sum(flows)
        top_in = max([e for e in eq_etfs if e.get("net_flow_yi") is not None], key=lambda x: float(x["net_flow_yi"]))
        facts.append(f"A 股 {len(flows)}/{len(eq_etfs)} 只宽基 ETF 当日合计净申赎 {tot:+.2f} 亿元，净流入居首为 {top_in['name']}（{top_in['net_flow_yi']:+.2f} 亿）。")
    sp = bonds.get("spreads") or {}
    us10 = next((x["yield"] for x in bonds.get("us_curve", []) if x["tenor"] == "10Y"), None)
    cn10 = next((x["yield"] for x in bonds.get("cn_curve", []) if x["tenor"] == "10Y"), None)
    if us10 is not None and cn10 is not None:
        uc_str = f"{sp['us_cn_10y_bp']:+d} bp" if sp.get("us_cn_10y_bp") is not None else "—"
        sl_str = f"{sp['us_10y_2y_bp']:+d} bp" if sp.get("us_10y_2y_bp") is not None else "—"
        facts.append(f"主权利率：中债 10Y {cn10:.3f}%，美债 10Y {us10:.3f}%，中美利差 {uc_str}，美债 10Y−2Y 利差 {sl_str}。")
    if southbound and southbound.get("net_buy_yi_hkd") is not None:
        facts.append(f"港股通南向资金（{southbound['as_of']}）当日净买额 {southbound['net_buy_yi_hkd']:+.2f} 亿港元，近 5 日累计 {southbound['sum_5d_yi_hkd']:+.2f} 亿港元。")
    return anomalies[:12], facts


def compute_overview(cn_etfs, bonds, global_markets, southbound) -> Dict[str, Any]:
    equity_etfs = [e for e in cn_etfs if e.get("category") != "利率债"]
    valid_flows = [float(e["net_flow_yi"]) for e in equity_etfs if e.get("net_flow_yi") is not None]
    total_flow = round(sum(valid_flows), 2) if valid_flows else None
    vol_hot = sum(1 for e in equity_etfs if e.get("volume_ratio") is not None and float(e["volume_ratio"]) >= 1.5)
    cn_10y = next((x["yield"] for x in bonds.get("cn_curve", []) if x["tenor"] == "10Y"), None)
    us_10y = next((x["yield"] for x in bonds.get("us_curve", []) if x["tenor"] == "10Y"), None)
    sp = bonds.get("spreads") or {}

    if total_flow is None:
        c1 = {"id": "cn_flow", "title": "A 股宽基 ETF 净申赎", "badge": "数据暂缺", "level": "missing", "metric": "—", "sub": f"监控 {len(equity_etfs)} 只 · 放量 {vol_hot} 只", "detail": "缺少连续官方份额", "formula": "Σ(T日份额−T-1日份额)×收盘价"}
    else:
        b1, l1 = ("显著净流入", "high") if total_flow >= 15 else (("温和净流入", "high") if total_flow >= 2 else (("显著净流出", "low") if total_flow <= -15 else (("温和净流出", "low") if total_flow <= -2 else ("中性平衡", "neutral"))))
        c1 = {"id": "cn_flow", "title": "A 股宽基 ETF 净申赎", "badge": b1, "level": l1, "metric": f"{total_flow:+.2f} 亿", "sub": f"已统计 {len(valid_flows)}/{len(equity_etfs)} 只 · 放量 {vol_hot} 只", "detail": "上交所/深交所官方份额估算", "formula": "Σ(T日份额−T-1日份额)×收盘价；±15亿显著"}

    if cn_10y is None:
        c2 = {"id": "cn_bond", "title": "中债 10Y / 中美利差", "badge": "数据暂缺", "level": "missing", "metric": "—", "sub": "中债暂缺", "detail": "无默认值填充", "formula": "<1.8%偏低 / 1.8–2.6%中性 / >2.6%偏高"}
    else:
        b2, l2 = ("偏低区间", "low") if cn_10y < 1.8 else (("偏高区间", "high") if cn_10y > 2.6 else ("中性区间", "neutral"))
        sub2 = f"中美利差 {sp['us_cn_10y_bp']:+d}bp" if sp.get("us_cn_10y_bp") is not None else ""
        if sp.get("us_10y_2y_bp") is not None:
            sub2 += f" · 美10-2Y {sp['us_10y_2y_bp']:+d}bp"
        c2 = {"id": "cn_bond", "title": "中债 10Y / 中美利差", "badge": b2, "level": l2, "metric": f"{cn_10y:.3f}%", "sub": sub2, "detail": "中债估值 + 美国财政部曲线", "formula": "<1.8%偏低 / 1.8–2.6%中性 / >2.6%偏高"}

    qqq = next((g for g in global_markets if g["id"] == "QQQ"), None)
    c3 = (
        {"id": "us_equity", "title": "美股 QQQ 52周回撤", "badge": qqq["state_label"], "level": qqq["state_level"], "metric": f"{qqq['drawdown_52w_pct']:+.2f}%", "sub": f"现价 {qqq['price']} · 52周分位 {qqq['percentile_52w']}%", "detail": qqq["state_desc"], "formula": "(现价−52周最高)/52周最高"}
        if qqq and qqq.get("drawdown_52w_pct") is not None
        else {"id": "us_equity", "title": "美股 QQQ 52周回撤", "badge": "数据暂缺", "level": "missing", "metric": "—", "sub": "等待同步", "detail": "暂缺", "formula": ""}
    )

    if southbound and southbound.get("net_buy_yi_hkd") is not None:
        sv = float(southbound["net_buy_yi_hkd"])
        c4 = {"id": "southbound", "title": "港股通南向资金", "badge": "净流入" if sv > 0 else ("净流出" if sv < 0 else "平衡"), "level": "high" if sv > 0 else ("low" if sv < 0 else "neutral"), "metric": f"{sv:+.2f} 亿", "sub": f"近5日累计 {southbound['sum_5d_yi_hkd']:+.2f} 亿港元", "detail": f"官方南向口径（{southbound['as_of']}）", "formula": "沪深港通南向每日成交净买额"}
    else:
        gld = next((g for g in global_markets if g["id"] == "GLD"), None)
        c4 = {"id": "gold_state", "title": "黄金 GLD 52周回撤", "badge": gld["state_label"] if gld else "数据暂缺", "level": gld["state_level"] if gld else "missing", "metric": f"{gld['drawdown_52w_pct']:+.2f}%" if gld and gld.get("drawdown_52w_pct") is not None else "—", "sub": f"现价 {gld['price']}" if gld else "等待同步", "detail": gld["state_desc"] if gld else "暂缺", "formula": "(现价−52周最高)/52周最高"}

    return {"cn_etf_total_net_flow_yi": total_flow, "cn_etf_anomaly_count": vol_hot, "cn_10y_yield": cn_10y, "us_10y_yield": us_10y, "us_cn_spread_bp": sp.get("us_cn_10y_bp"), "us_10y_2y_bp": sp.get("us_10y_2y_bp"), "market_signals": [c1, c2, c3, c4]}


def upsert_history(prev_history, bond_hist, global_hist, etf_daily_flow) -> Dict[str, Any]:
    merged: Dict[str, Dict[str, Any]] = {}
    if prev_history and prev_history.get("schema_version") in (3, 4) and not prev_history.get("is_demo_seed"):
        for r in prev_history.get("records", []):
            if r.get("date"):
                merged[r["date"]] = dict(r)
    for d in sorted(set(merged.keys()) | set(bond_hist.keys()) | set(global_hist.keys()) | set(etf_daily_flow.keys())):
        row = merged.setdefault(d, {"date": d})
        for k, v in (bond_hist.get(d) or {}).items():
            if v is not None:
                row[k] = v
        for k, v in (global_hist.get(d) or {}).items():
            if v is not None:
                row[k] = v
        if d in etf_daily_flow:
            row["cn_etf_net_flow_yi"] = etf_daily_flow[d]

    keys = ["date", "cn_etf_net_flow_yi", "cn_10y_yield", "cn_2y_yield", "cn_1y_yield", "us_10y_yield", "us_2y_yield", "etf_spy_close", "etf_qqq_close", "etf_510300_close", "etf_512890_close", "idx_hsi_close", "etf_gld_close", "etf_tlt_close", "dxy_close", "usdcny_close"]
    cleaned = [{k: merged[d].get(k) for k in keys} for d in sorted(merged.keys())[-380:] if any(merged[d].get(k) is not None for k in keys if k != "date")]
    return {"schema_version": SCHEMA_VERSION, "is_demo_seed": False, "updated_at": now_bjt_iso(), "records": cleaned}


def write_per_symbol_histories(symbol_maps: Dict[str, Dict[str, Any]]) -> int:
    HIST_DIR.mkdir(parents=True, exist_ok=True)
    cnt = 0
    for sid, payload in symbol_maps.items():
        safe_id = "".join(ch for ch in sid if ch.isalnum() or ch in ("_", "-"))
        if safe_id and payload.get("bars"):
            save_json(HIST_DIR / f"{safe_id}.json", payload, compact=True)
            cnt += 1
    return cnt


def run_live_sync(strict: bool = False) -> int:
    prev_history = load_json(HISTORY_PATH)
    shares_cache = load_shares_cache()

    cn_etfs, cn_meta, etf_daily_flow, etf_ohlcv = fetch_cn_etfs_live(shares_cache)
    bonds, bond_meta, bond_hist = fetch_bonds_live()
    global_markets, global_meta, global_hist, global_ohlcv = fetch_global_markets_live()
    southbound, sb_meta = fetch_southbound_flow()

    sources = {"cn_etf": cn_meta, "bonds": bond_meta, "global": global_meta, "southbound": sb_meta}
    global_status, summary_text, degraded = compute_global_health(sources)

    print("=== v4 Module Sync Summary ===")
    for k, m in sources.items():
        print(f"  - {k:10s} | status={m['status']:8s} | as_of={m['as_of']} | missing={m.get('missing_fields')} | {m['name']}")
    print(f"  => global_status={global_status} | {summary_text}")

    if strict and global_status == "missing":
        print("[error] Strict CI mode: all core sources failed.", file=sys.stderr)
        return 1

    merged_ohlcv = {**global_ohlcv, **etf_ohlcv}

    # Build v4 transparent 5-factor temperatures (CN / US / HK) from real 5Y OHLCV bars
    temperatures: Dict[str, Any] = {}
    for m_key, sid, lbl, has_v in [
        ("CN", "510300", "A 股核心 (沪深300 ETF)", True),
        ("US", "SPY", "美股大盘 (标普500 ETF)", True),
        ("HK", "HSI", "港股大盘 (恒生指数)", False),
    ]:
        bars = (merged_ohlcv.get(sid) or {}).get("bars") or []
        t = compute_5factor_temperature_from_bars(sid, lbl, bars, has_volume=has_v)
        if t:
            temperatures[m_key] = t

    equity_bond_ratios = compute_equity_bond_ratios(merged_ohlcv)
    overview = compute_overview(cn_etfs, bonds, global_markets, southbound)
    anomalies, daily_facts = build_anomalies_and_facts(cn_etfs, bonds, global_markets, southbound, temperatures)

    trade_date = max([m["as_of"] for m in sources.values() if m.get("as_of")], default=today_bjt_str())
    market_dates = dict(global_meta.get("as_of_by_market") or {})
    if cn_meta.get("as_of"):
        market_dates["CN"] = cn_meta["as_of"]

    latest = {
        "schema_version": SCHEMA_VERSION,
        "meta": {"generated_at": now_bjt_iso(), "trade_date": trade_date, "market_dates": market_dates, "is_demo_seed": False, "global_status": global_status, "status_summary": summary_text, "degraded_modules": degraded, "sources": sources},
        "overview": overview,
        "temperatures": temperatures,
        "equity_bond_ratios": equity_bond_ratios,
        "daily_facts": daily_facts,
        "anomalies": anomalies,
        "cn_etfs": cn_etfs,
        "bonds": bonds,
        "southbound": southbound,
        "global_markets": global_markets,
    }

    history = upsert_history(prev_history, bond_hist, global_hist, etf_daily_flow)
    sym_count = write_per_symbol_histories(merged_ohlcv)
    save_json(LATEST_PATH, latest)
    save_json(HISTORY_PATH, history)
    save_bundle_js(latest, history)
    print(f"[done] v4 wrote {len(history['records'])} history days, {len(temperatures)} temp gauges, {len(equity_bond_ratios)} eq/bond ratios, {sym_count} 5Y files.")
    return 0


def main() -> None:
    parser = argparse.ArgumentParser(description="Global Flow Radar v4 collector")
    parser.add_argument("--strict", action="store_true", help="CI guard")
    args = parser.parse_args()
    sys.exit(run_live_sync(strict=args.strict))


if __name__ == "__main__":
    main()
