#!/usr/bin/env python3
"""
Global Flow Radar — v3 Strict Multi-Source Market & Official Exchange Data Collector

Key v3 Upgrades:
  1. Explicit unit conversion for SSE/SZSE ETF shares (份 -> 亿份 via /1e8, never guessing!)
     + hard sanity bounds [0.01, 5000.0] 亿份 + real multi-day/1Y share backfill & cache so
     daily net subscription/redemption and three-factor scores work on Day 1.
  2. Official U.S. Department of the Treasury Daily Par Yield Curve CSV (1M/3M/6M/1Y/2Y/5Y/10Y/30Y,
     2 years of history) + chunked ChinaBond (1+ year continuous 3M/6M/1Y/3Y/5Y/7Y/10Y/30Y) +
     Eastmoney 2Y supplement. Fixes 2Y missing & 191-day CN10Y gap.
  3. Field-level module health判定 (ok / partial / degraded / stale / missing): never marks a
     module "ok" if key fields (shares, net_flow, 2Y/10Y yields) have missing values.
  4. Expanded cross-market universe: A-share core/tech/bond/gold ETFs (17), HK ETFs (3),
     major A/HK/US indices, VIX, Brent crude, Gold, DXY, USD/CNY, USD/CNH, and HKEX Southbound flow.
  5. Per-symbol 5-year OHLCV lazy JSON files (docs/data/history/{safe_id}.json) for interactive
     zoom/pan/slider & daily/weekly/monthly resampling in the frontend.
  6. Objective anomaly radar & automated factual daily summary (zero investment advice).
"""

from __future__ import annotations

import argparse
import csv
import io
import json
import math
import statistics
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

SCHEMA_VERSION = 3

# Sanity check thresholds
MAX_DAILY_PRICE_CHANGE_PCT = 15.0
MAX_DAILY_YIELD_CHANGE_BP = 50.0
MAX_DAILY_SHARE_CHANGE_PCT = 20.0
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
    # US Indices & ETFs
    {"id": "SPY", "symbol": "SPY", "qt": "usSPY", "name": "标普 500 ETF (SPY)", "region": "美股", "market": "US", "tracked_index": "标普 500 指数", "has_volume": True, "history_key": "etf_spy_close"},
    {"id": "QQQ", "symbol": "QQQ", "qt": "usQQQ", "name": "纳斯达克 100 ETF (QQQ)", "region": "美股", "market": "US", "tracked_index": "纳斯达克 100 指数", "has_volume": True, "history_key": "etf_qqq_close"},
    {"id": "DJI", "symbol": "^DJI", "qt": "usDJI", "name": "道琼斯工业指数", "region": "美股", "market": "US", "tracked_index": "道琼斯工业平均", "has_volume": False, "history_key": None},
    {"id": "VIX", "symbol": "^VIX", "qt": "", "name": "CBOE 波动率指数 (VIX)", "region": "美股", "market": "US", "tracked_index": "标普500隐含波动率", "has_volume": False, "history_key": None},
    # A-Share Indices & Core ETFs
    {"id": "000001", "symbol": "000001.SS", "qt": "sh000001", "name": "上证指数", "region": "A股", "market": "CN", "tracked_index": "上海证券综合指数", "has_volume": True, "history_key": None},
    {"id": "399001", "symbol": "399001.SZ", "qt": "sz399001", "name": "深证成指", "region": "A股", "market": "CN", "tracked_index": "深圳成份指数", "has_volume": True, "history_key": None},
    {"id": "399006", "symbol": "399006.SZ", "qt": "sz399006", "name": "创业板指", "region": "A股", "market": "CN", "tracked_index": "创业板指数", "has_volume": True, "history_key": None},
    {"id": "510300", "symbol": "510300.SS", "qt": "sh510300", "name": "沪深 300 ETF (510300)", "region": "A股", "market": "CN", "tracked_index": "沪深 300 指数", "has_volume": True, "history_key": "etf_510300_close"},
    {"id": "512890", "symbol": "512890.SS", "qt": "sh512890", "name": "中证红利低波 ETF (512890)", "region": "A股", "market": "CN", "tracked_index": "中证红利低波指数", "has_volume": True, "history_key": "etf_512890_close"},
    # Hong Kong Indices & ETFs
    {"id": "HSI", "symbol": "^HSI", "qt": "hkHSI", "name": "恒生指数 (HSI)", "region": "港股", "market": "HK", "tracked_index": "香港恒生指数", "has_volume": False, "history_key": "idx_hsi_close"},
    {"id": "2800", "symbol": "2800.HK", "qt": "hk02800", "name": "盈富基金 (2800.HK)", "region": "港股", "market": "HK", "tracked_index": "恒生指数", "has_volume": True, "history_key": None},
    {"id": "2828", "symbol": "2828.HK", "qt": "hk02828", "name": "恒生中国企业 (2828.HK)", "region": "港股", "market": "HK", "tracked_index": "恒生中国企业指数", "has_volume": True, "history_key": None},
    {"id": "3033", "symbol": "3033.HK", "qt": "hk03033", "name": "南方恒生科技 (3033.HK)", "region": "港股", "market": "HK", "tracked_index": "恒生科技指数", "has_volume": True, "history_key": None},
    # Commodities, US Bonds ETF & FX
    {"id": "GLD", "symbol": "GLD", "qt": "usGLD", "name": "黄金现货 ETF (GLD)", "region": "商品", "market": "US", "tracked_index": "伦敦现货黄金", "has_volume": True, "history_key": "etf_gld_close"},
    {"id": "BRENT", "symbol": "BZ=F", "qt": "", "name": "布伦特原油期货", "region": "商品", "market": "US", "tracked_index": "ICE Brent Crude", "has_volume": False, "history_key": None},
    {"id": "TLT", "symbol": "TLT", "qt": "usTLT", "name": "美债 20年+ ETF (TLT)", "region": "美债", "market": "US", "tracked_index": "ICE 美国20年+国债", "has_volume": True, "history_key": "etf_tlt_close"},
    {"id": "DXY", "symbol": "DX-Y.NYB", "qt": "", "name": "美元指数 (DXY)", "region": "外汇", "market": "US", "tracked_index": "ICE 美元指数", "has_volume": False, "history_key": "dxy_close"},
    {"id": "USDCNY", "symbol": "CNY=X", "qt": "", "name": "美元兑人民币 (USD/CNY)", "region": "外汇", "market": "CN", "tracked_index": "在岸即期汇率参考", "has_volume": False, "history_key": "usdcny_close"},
    {"id": "USDCNH", "symbol": "CNH=X", "qt": "", "name": "离岸人民币 (USD/CNH)", "region": "外汇", "market": "HK", "tracked_index": "离岸汇率参考", "has_volume": False, "history_key": None},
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


def normalize_shares_to_yi(raw_value: Any, unit_hint: str = "份") -> Tuple[Optional[float], Optional[str]]:
    """
    Explicitly convert raw ETF share count to 亿份 using declared source unit (NEVER guessing by magnitude!).
    Validates result against [MIN_ETF_SHARES_YI, MAX_ETF_SHARES_YI].
    Returns (shares_yi, anomaly_reason).
    """
    v = safe_float(raw_value)
    if v is None or v <= 0:
        return None, None

    hint = str(unit_hint or "份")
    if "亿" in hint:
        yi = v
    elif "万" in hint:
        yi = v / 1e4
    else:
        # Official SSE / SZSE AKShare APIs return raw 份 (shares)
        yi = v / 1e8

    yi_rounded = round(yi, 4)
    if yi_rounded < MIN_ETF_SHARES_YI or yi_rounded > MAX_ETF_SHARES_YI:
        return None, f"份额超出合理区间 ({yi_rounded:.2f} 亿份，原始单位: {hint})"
    return round(yi_rounded, 3), None


def is_stale_date(as_of_date: Optional[str], ref_dt: Optional[datetime] = None) -> bool:
    if not as_of_date:
        return True
    try:
        d = datetime.strptime(as_of_date[:10], "%Y-%m-%d").date()
        ref = (ref_dt or now_bjt()).date()
        # Allow weekends (Fri -> Mon = 3 calendar days, holiday bridge = 4 days)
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
        "// Auto-generated offline snapshot bundle (only used when JSON fetch fails)\n"
        f"window.__GLOBAL_FLOW_DATA__ = {payload};\n",
        encoding="utf-8",
    )


def compute_three_factor(
    volume_ratio: Optional[float],
    net_flow_yi: Optional[float],
    change_pct: Optional[float],
    anomaly: Optional[str] = None,
) -> Tuple[Optional[int], str, str]:
    """Symmetric, neutral 3-factor indicator (0-100); returns missing on any null or anomaly."""
    if anomaly:
        return None, "数据异常待核查", "missing"
    if volume_ratio is None or net_flow_yi is None or change_pct is None:
        return None, "数据不足", "missing"

    vol_score = min(40.0, max(0.0, (volume_ratio - 0.5) / 2.0 * 40.0))
    flow_score = min(40.0, max(0.0, 20.0 + (net_flow_yi / 15.0) * 20.0))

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

    total = int(round(min(100.0, max(0.0, vol_score + flow_score + div_score))))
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


def build_bond_regime_notes(
    cn_10y: Optional[float],
    us_10y: Optional[float],
    us_10y_2y_bp: Optional[float],
    us_cn_spread_bp: Optional[float],
    cn_slope_label: str = "中债 10Y−1Y",
    cn_slope_bp: Optional[int] = None,
) -> List[Dict[str, str]]:
    if cn_10y is None:
        cn_block = {
            "bucket": "中国 10 年期国债水平",
            "metric": "—",
            "status": "数据不足",
            "level": "missing",
            "note": "中债收益率接口暂缺，不采用默认值替代。",
        }
    else:
        st, lvl = ("偏低区间 (<1.8%)", "low") if cn_10y < 1.8 else (("偏高区间 (>2.6%)", "high") if cn_10y > 2.6 else ("中性区间 (1.8%–2.6%)", "neutral"))
        slope_str = f"{cn_slope_label} 期限利差 {cn_slope_bp:+d} bp。" if cn_slope_bp is not None else ""
        cn_block = {
            "bucket": "中国 10 年期国债水平",
            "metric": f"{cn_10y:.3f}%",
            "status": st,
            "level": lvl,
            "note": f"收益率与债券价格反向变动；长久期债券对利率每变动 10bp 的净值弹性显著高于短久期。{slope_str}",
        }

    if us_10y is None:
        us_block = {
            "bucket": "美国 10 年期国债与期限利差",
            "metric": "—",
            "status": "数据不足",
            "level": "missing",
            "note": "美债收益率数据暂缺。",
        }
    else:
        st, lvl = ("高利率区间 (≥4.5%)", "high") if us_10y >= 4.5 else (("中高利率 (3.5%–4.5%)", "mid") if us_10y >= 3.5 else ("中低利率 (<3.5%)", "low"))
        slope_str = (
            f"美债 10Y−2Y 期限利差 {us_10y_2y_bp:+.0f} bp（{'正斜率' if us_10y_2y_bp >= 0 else '倒挂'}）。"
            if us_10y_2y_bp is not None
            else "缺少美债 2Y 数据，暂无法计算 10Y−2Y 利差。"
        )
        us_block = {
            "bucket": "美国 10 年期国债与期限利差",
            "metric": f"{us_10y:.3f}%",
            "status": st,
            "level": lvl,
            "note": f"全球无风险定价锚位于 {us_10y:.2f}% 水平。{slope_str}",
        }

    if us_cn_spread_bp is None:
        spread_block = {
            "bucket": "中美 10Y 国债利差",
            "metric": "—",
            "status": "数据不足",
            "level": "missing",
            "note": "需同时具备中、美 10Y 国债收益率方可计算。",
        }
    else:
        st, lvl = ("宽利差 (≥250bp)", "high") if us_cn_spread_bp >= 250 else (("中利差 (100–250bp)", "neutral") if us_cn_spread_bp >= 100 else ("窄利差 (<100bp)", "low"))
        spread_block = {
            "bucket": "中美 10Y 国债利差",
            "metric": f"{us_cn_spread_bp:+d} bp",
            "status": st,
            "level": lvl,
            "note": f"美债 10Y 较中债 10Y 高约 {us_cn_spread_bp} bp，直观反映两国货币周期分化。",
        }

    return [cn_block, us_block, spread_block]


# ============================================================================
# 1. OFFICIAL BOND YIELDS (U.S. TREASURY CSV + CHINABOND 1Y+ CHUNKED)
# ============================================================================

def fetch_us_treasury_official_csv(years: List[int], timeout: int = 15) -> Dict[str, Dict[str, float]]:
    """
    Fetch Official U.S. Department of the Treasury Daily Par Yield Curve CSV.
    Returns { 'YYYY-MM-DD': { '1M': ..., '3M': ..., '6M': ..., '1Y': ..., '2Y': ..., '5Y': ..., '10Y': ..., '30Y': ... } }.
    """
    import requests  # type: ignore

    col_map = {
        "1 Mo": "1M",
        "3 Mo": "3M",
        "6 Mo": "6M",
        "1 Yr": "1Y",
        "2 Yr": "2Y",
        "5 Yr": "5Y",
        "10 Yr": "10Y",
        "30 Yr": "30Y",
    }
    headers = {"User-Agent": "Mozilla/5.0 (compatible; GlobalFlowRadar/3.0)"}
    out: Dict[str, Dict[str, float]] = {}

    for yr in years:
        url = (
            f"https://home.treasury.gov/resource-center/data-chart-center/interest-rates/"
            f"daily-treasury-rates.csv/{yr}/all?type=daily_treasury_yield_curve&field_tdr_date_value={yr}&page&_format=csv"
        )
        try:
            resp = requests.get(url, headers=headers, timeout=timeout)
            resp.raise_for_status()
            reader = csv.DictReader(io.StringIO(resp.text))
            for row in reader:
                raw_date = (row.get("Date") or "").strip()
                if not raw_date:
                    continue
                try:
                    dt = datetime.strptime(raw_date, "%m/%d/%Y").strftime("%Y-%m-%d")
                except ValueError:
                    continue
                entry: Dict[str, float] = {}
                for csv_col, tenor in col_map.items():
                    v = safe_float(row.get(csv_col))
                    if v is not None:
                        entry[tenor] = round(v, 3)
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
            url = f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={series_id}"
            resp = requests.get(url, headers=headers, timeout=timeout)
            resp.raise_for_status()
            reader = csv.reader(io.StringIO(resp.text))
            next(reader, None)
            rows = list(reader)[-380:]
            for parts in rows:
                if len(parts) < 2:
                    continue
                dt = parts[0].strip()
                v = safe_float(parts[1].strip())
                if dt and v is not None:
                    out.setdefault(dt, {})[tenor] = round(v, 3)
        except Exception as exc:
            print(f"[warn] FRED {series_id} failed: {exc}", file=sys.stderr)
    return out


def fetch_chinabond_chunked(days_back: int = 440) -> Dict[str, Dict[str, float]]:
    """
    Fetch 1+ full year of official ChinaBond (中债国债收益率曲线) by querying 110-day chunks
    (avoiding ChinaBond API's short-window cap that previously left 191 null days).
    """
    import akshare as ak  # type: ignore

    end_dt = now_bjt()
    start_limit = end_dt - timedelta(days=days_back)
    cn_hist: Dict[str, Dict[str, float]] = {}

    col_map = [
        ("3M", ["3月"]),
        ("6M", ["6月"]),
        ("1Y", ["1年", "1.0年"]),
        ("2Y", ["2年", "2.0年"]),
        ("3Y", ["3年", "3.0年"]),
        ("5Y", ["5年", "5.0年"]),
        ("7Y", ["7年", "7.0年"]),
        ("10Y", ["10年", "10.0年"]),
        ("30Y", ["30年", "30.0年"]),
    ]

    cursor_end = end_dt
    while cursor_end > start_limit:
        cursor_start = max(start_limit, cursor_end - timedelta(days=110))
        try:
            df = ak.bond_china_yield(
                start_date=cursor_start.strftime("%Y%m%d"),
                end_date=cursor_end.strftime("%Y%m%d"),
            )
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
                                if str(col).strip() in names:
                                    v = safe_float(row[col])
                                    if v is not None:
                                        entry[tenor] = round(v, 3)
                                    break
        except Exception as exc:
            print(f"[warn] ChinaBond chunk {cursor_start.strftime('%Y%m%d')}-{cursor_end.strftime('%Y%m%d')} failed: {exc}", file=sys.stderr)
        cursor_end = cursor_start - timedelta(days=1)

    return {d: v for d, v in cn_hist.items() if v}


def fetch_cn_2y_supplement() -> Dict[str, float]:
    """Optional supplement for official China 2Y yield via Eastmoney datacenter JSON."""
    import requests  # type: ignore

    out: Dict[str, float] = {}
    try:
        url = "https://datacenter-web.eastmoney.com/api/data/v1/get"
        params = {
            "reportName": "RPTA_WEB_TREASURYYIELD",
            "columns": "SOLAR_DATE,EMM00588704",
            "sortColumns": "SOLAR_DATE",
            "sortTypes": "-1",
            "pageNumber": "1",
            "pageSize": "300",
        }
        headers = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)", "Referer": "https://data.eastmoney.com/"}
        resp = requests.get(url, params=params, headers=headers, timeout=10)
        resp.raise_for_status()
        for r in (resp.json().get("result") or {}).get("data") or []:
            dt = str(r.get("SOLAR_DATE", ""))[:10]
            v = safe_float(r.get("EMM00588704"))
            if dt and v is not None:
                out[dt] = round(v, 3)
    except Exception as exc:
        print(f"[info] Eastmoney CN 2Y supplement unavailable: {exc}", file=sys.stderr)
    return out


def fetch_bonds_live() -> Tuple[Dict[str, Any], Dict[str, Any], Dict[str, Dict[str, Optional[float]]]]:
    fetched_at = now_bjt_iso()
    daily_hist: Dict[str, Dict[str, Optional[float]]] = {}
    cur_year = now_bjt().year

    # US Treasury: Official Treasury CSV -> FRED -> Yahoo Finance
    us_hist = fetch_us_treasury_official_csv([cur_year - 1, cur_year])
    us_source = "美国财政部官方收益率曲线" if us_hist else ""

    if not us_hist:
        us_hist = fetch_fred_us_backup()
        if us_hist:
            us_source = "FRED (U.S. Treasury)"

    if not us_hist:
        try:
            import yfinance as yf  # type: ignore

            for tenor, sym in [("3M", "^IRX"), ("5Y", "^FVX"), ("10Y", "^TNX"), ("30Y", "^TYX")]:
                hist = yf.Ticker(sym).history(period="2y")
                if hist is None or hist.empty:
                    continue
                for idx_dt, val in hist["Close"].dropna().items():
                    us_hist.setdefault(idx_dt.strftime("%Y-%m-%d"), {})[tenor] = round(float(val), 3)
            if us_hist:
                us_source = "Yahoo Finance (US Yields)"
        except Exception as exc:
            print(f"[warn] yfinance US yield fallback failed: {exc}", file=sys.stderr)

    # China Sovereign: ChinaBond 440-day chunked + optional Eastmoney 2Y supplement
    cn_hist = fetch_chinabond_chunked(days_back=440)
    cn_source = "中债估值中心 (ChinaBond)" if cn_hist else ""
    cn_2y_map = fetch_cn_2y_supplement()
    if cn_2y_map:
        for d, v in cn_2y_map.items():
            if d in cn_hist or not cn_hist:
                cn_hist.setdefault(d, {})["2Y"] = v
        if cn_source:
            cn_source += " + 东财2Y"
        else:
            cn_source = "东方财富中债"

    # Build curve arrays & daily history
    us_curve: List[Dict[str, Any]] = []
    us_as_of: Optional[str] = None
    if us_hist:
        us_dates = sorted(us_hist.keys())
        for d in us_dates:
            if "10Y" in us_hist[d]:
                daily_hist.setdefault(d, {})["us_10y_yield"] = us_hist[d]["10Y"]
            if "2Y" in us_hist[d]:
                daily_hist.setdefault(d, {})["us_2y_yield"] = us_hist[d]["2Y"]
        latest_d = us_dates[-1]
        prev_d = us_dates[-2] if len(us_dates) >= 2 else None
        us_as_of = latest_d
        us_labels = {"1M": "美债 1M", "3M": "美债 3M", "6M": "美债 6M", "1Y": "美债 1Y", "2Y": "美债 2Y", "5Y": "美债 5Y", "10Y": "美债 10Y", "30Y": "美债 30Y"}
        for tenor in ["1M", "3M", "6M", "1Y", "2Y", "5Y", "10Y", "30Y"]:
            cur = us_hist[latest_d].get(tenor)
            if cur is None:
                continue
            prv = us_hist[prev_d].get(tenor) if prev_d else None
            chg_bp = round((cur - prv) * 100.0, 2) if prv is not None else None
            us_curve.append({"tenor": tenor, "label": us_labels[tenor], "yield": cur, "change_bp": chg_bp, "as_of": latest_d, "anomaly": check_anomaly(yield_change_bp=chg_bp)})

    cn_curve: List[Dict[str, Any]] = []
    cn_as_of: Optional[str] = None
    if cn_hist:
        cn_dates = sorted(cn_hist.keys())
        for d in cn_dates:
            if "10Y" in cn_hist[d]:
                daily_hist.setdefault(d, {})["cn_10y_yield"] = cn_hist[d]["10Y"]
            if "2Y" in cn_hist[d]:
                daily_hist.setdefault(d, {})["cn_2y_yield"] = cn_hist[d]["2Y"]
            elif "1Y" in cn_hist[d]:
                daily_hist.setdefault(d, {})["cn_1y_yield"] = cn_hist[d]["1Y"]
        latest_d = cn_dates[-1]
        prev_d = cn_dates[-2] if len(cn_dates) >= 2 else None
        cn_as_of = latest_d
        cn_labels = {"3M": "中债 3M", "6M": "中债 6M", "1Y": "中债 1Y", "2Y": "中债 2Y", "3Y": "中债 3Y", "5Y": "中债 5Y", "7Y": "中债 7Y", "10Y": "中债 10Y", "30Y": "中债 30Y"}
        for tenor in ["3M", "6M", "1Y", "2Y", "3Y", "5Y", "7Y", "10Y", "30Y"]:
            cur = cn_hist[latest_d].get(tenor)
            if cur is None:
                continue
            prv = cn_hist[prev_d].get(tenor) if prev_d else None
            chg_bp = round((cur - prv) * 100.0, 2) if prv is not None else None
            cn_curve.append({"tenor": tenor, "label": cn_labels[tenor], "yield": cur, "change_bp": chg_bp, "as_of": latest_d, "anomaly": check_anomaly(yield_change_bp=chg_bp)})

    get_y = lambda curve, t: next((x["yield"] for x in curve if x["tenor"] == t and not x.get("anomaly")), None)
    us_10y, us_2y = get_y(us_curve, "10Y"), get_y(us_curve, "2Y")
    cn_10y, cn_2y, cn_1y, cn_3y = get_y(cn_curve, "10Y"), get_y(cn_curve, "2Y"), get_y(cn_curve, "1Y"), get_y(cn_curve, "3Y")

    us_10y_2y_bp = round((us_10y - us_2y) * 100) if (us_10y is not None and us_2y is not None) else None
    cn_10y_2y_bp = round((cn_10y - cn_2y) * 100) if (cn_10y is not None and cn_2y is not None) else None
    cn_10y_1y_bp = round((cn_10y - cn_1y) * 100) if (cn_10y is not None and cn_1y is not None) else None
    cn_10y_3y_bp = round((cn_10y - cn_3y) * 100) if (cn_10y is not None and cn_3y is not None) else None
    us_cn_spread_bp = round((us_10y - cn_10y) * 100) if (us_10y is not None and cn_10y is not None) else None

    # Field-level completeness check
    missing_fields: List[str] = []
    if us_10y is None:
        missing_fields.append("美债10Y")
    if us_2y is None:
        missing_fields.append("美债2Y")
    if cn_10y is None:
        missing_fields.append("中债10Y")
    if cn_1y is None and cn_2y is None:
        missing_fields.append("中债短端(1Y/2Y)")

    if not us_curve and not cn_curve:
        status = "missing"
    elif missing_fields:
        status = "partial"
    elif is_stale_date(cn_as_of) or is_stale_date(us_as_of):
        status = "stale"
    else:
        status = "ok"

    cn_slope_label = "中债 10Y−2Y" if cn_10y_2y_bp is not None else "中债 10Y−1Y"
    cn_slope_val = cn_10y_2y_bp if cn_10y_2y_bp is not None else cn_10y_1y_bp

    bonds_payload = {
        "cn_curve": cn_curve,
        "us_curve": us_curve,
        "spreads": {
            "us_cn_10y_bp": us_cn_spread_bp,
            "us_10y_2y_bp": us_10y_2y_bp,
            "cn_10y_2y_bp": cn_10y_2y_bp,
            "cn_10y_1y_bp": cn_10y_1y_bp,
            "cn_10y_3y_bp": cn_10y_3y_bp,
        },
        "regime_notes": build_bond_regime_notes(cn_10y, us_10y, us_10y_2y_bp, us_cn_spread_bp, cn_slope_label, cn_slope_val),
    }
    meta = {
        "name": " + ".join([s for s in (cn_source, us_source) if s]) or "中美国债数据源不可达",
        "status": status,
        "missing_fields": missing_fields,
        "as_of": max([d for d in (cn_as_of, us_as_of) if d], default=None),
        "cn_as_of": cn_as_of,
        "us_as_of": us_as_of,
        "fetched_at": fetched_at,
    }
    return bonds_payload, meta, daily_hist


# ============================================================================
# 2. OFFICIAL SSE / SZSE ETF SHARES (EXPLICIT UNIT CONVERSION + BACKFILL CACHE)
# ============================================================================

def load_shares_cache() -> Dict[str, Dict[str, float]]:
    """Return { 'YYYY-MM-DD': { '510300': 910.62, ... } } strictly from v3 verified cache."""
    raw = load_json(SHARES_CACHE_PATH)
    if not raw or raw.get("schema_version") != SCHEMA_VERSION:
        return {}
    return raw.get("by_date") or {}


def save_shares_cache(by_date: Dict[str, Dict[str, float]]) -> None:
    # Keep rolling 260 trading dates
    trimmed = {d: by_date[d] for d in sorted(by_date.keys())[-260:]}
    save_json(
        SHARES_CACHE_PATH,
        {"schema_version": SCHEMA_VERSION, "updated_at": now_bjt_iso(), "by_date": trimmed},
        compact=True,
    )


def fetch_official_etf_shares_history(
    target_dates: List[str],
    cache_by_date: Dict[str, Dict[str, float]],
) -> Tuple[Dict[str, Dict[str, float]], str]:
    """
    Backfill and update official SSE & SZSE ETF shares (亿份) with explicit unit handling.
    - SZSE: ak.fund_scale_daily_szse(start_date, end_date, symbol="ETF") fetches 6 months per call!
    - SSE: ak.fund_etf_scale_sse(date="YYYYMMDD") fetches full SSE ETF list per trading day;
      we backfill up to 45 missing recent trading days on first run and incrementally update 3 days daily.
    """
    tracked_sse = {m["code"] for m in CORE_CN_ETFS if m["exchange"] == "SSE"}
    tracked_szse = {m["code"] for m in CORE_CN_ETFS if m["exchange"] == "SZSE"}
    src_tags: List[str] = []

    try:
        import inspect
        import akshare as ak  # type: ignore

        # 1. SZSE official daily ETF shares (inspect signature for version compatibility)
        end_dt = now_bjt()
        szse_fetched_any = False
        sz_fn = getattr(ak, "fund_scale_daily_szse", None)
        if sz_fn is not None:
            sz_params = set(inspect.signature(sz_fn).parameters.keys())
            if "start_date" in sz_params and "end_date" in sz_params:
                for chunk_idx in range(2):
                    c_end = end_dt - timedelta(days=chunk_idx * 170)
                    c_start = c_end - timedelta(days=169)
                    try:
                        kwargs: Dict[str, Any] = {
                            "start_date": c_start.strftime("%Y%m%d"),
                            "end_date": c_end.strftime("%Y%m%d"),
                        }
                        if "symbol" in sz_params:
                            kwargs["symbol"] = "ETF"
                        df_sz = sz_fn(**kwargs)
                        if df_sz is not None and not df_sz.empty:
                            code_col = next((c for c in df_sz.columns if "代码" in str(c)), None)
                            share_col = next((c for c in df_sz.columns if "份额" in str(c)), None)
                            date_col = next((c for c in df_sz.columns if "日期" in str(c) and "成立" not in str(c)), None)
                            if code_col and share_col and date_col:
                                unit_hint = "亿份" if "亿" in str(share_col) else ("万份" if "万" in str(share_col) else "份")
                                for _, r in df_sz.iterrows():
                                    code = str(r[code_col]).strip().zfill(6)
                                    if code not in tracked_szse:
                                        continue
                                    dt = str(r[date_col])[:10]
                                    yi, anom = normalize_shares_to_yi(r[share_col], unit_hint=unit_hint)
                                    if yi is not None and not anom and dt:
                                        cache_by_date.setdefault(dt, {})[code] = yi
                                        szse_fetched_any = True
                    except Exception as exc:
                        print(f"[warn] SZSE ETF scale chunk {chunk_idx} failed: {exc}", file=sys.stderr)
            else:
                try:
                    df_sz = sz_fn()
                    if df_sz is not None and not df_sz.empty:
                        code_col = next((c for c in df_sz.columns if "代码" in str(c)), None)
                        share_col = next((c for c in df_sz.columns if "份额" in str(c)), None)
                        dt_fallback = target_dates[-1] if target_dates else today_bjt_str()
                        if code_col and share_col:
                            unit_hint = "亿份" if "亿" in str(share_col) else ("万份" if "万" in str(share_col) else "份")
                            for _, r in df_sz.iterrows():
                                code = str(r[code_col]).strip().zfill(6)
                                if code not in tracked_szse:
                                    continue
                                yi, anom = normalize_shares_to_yi(r[share_col], unit_hint=unit_hint)
                                if yi is not None and not anom:
                                    cache_by_date.setdefault(dt_fallback, {})[code] = yi
                                    szse_fetched_any = True
                except Exception as exc:
                    print(f"[warn] SZSE ETF scale fallback failed: {exc}", file=sys.stderr)
        # Additional fallback via fund_etf_scale_szse if available
        if not szse_fetched_any and hasattr(ak, "fund_etf_scale_szse"):
            try:
                df_sz2 = ak.fund_etf_scale_szse()
                if df_sz2 is not None and not df_sz2.empty:
                    code_col = next((c for c in df_sz2.columns if "代码" in str(c)), None)
                    share_col = next((c for c in df_sz2.columns if "份额" in str(c) or "规模" in str(c)), None)
                    dt_fallback = target_dates[-1] if target_dates else today_bjt_str()
                    if code_col and share_col:
                        unit_hint = "亿份" if "亿" in str(share_col) else ("万份" if "万" in str(share_col) else "份")
                        for _, r in df_sz2.iterrows():
                            code = str(r[code_col]).strip().zfill(6)
                            if code not in tracked_szse:
                                continue
                            yi, anom = normalize_shares_to_yi(r[share_col], unit_hint=unit_hint)
                            if yi is not None and not anom:
                                cache_by_date.setdefault(dt_fallback, {})[code] = yi
                                szse_fetched_any = True
            except Exception as exc:
                print(f"[warn] fund_etf_scale_szse failed: {exc}", file=sys.stderr)
        if szse_fetched_any:
            src_tags.append("深交所官方份额")

        # 2. SSE official daily ETF shares (inspect signature; backfill up to 40 trading days if date supported)
        sse_fn = getattr(ak, "fund_etf_scale_sse", None)
        sse_fetched_any = False
        if sse_fn is not None:
            sse_params = set(inspect.signature(sse_fn).parameters.keys())
            if "date" in sse_params:
                recent_dates = target_dates[-40:] if len(target_dates) > 40 else list(target_dates)
                dates_to_query: List[str] = []
                for idx, d in enumerate(recent_dates):
                    existing = cache_by_date.get(d, {})
                    has_sse = sum(1 for c in tracked_sse if c in existing) >= len(tracked_sse) // 2
                    if not has_sse or idx >= len(recent_dates) - 2:
                        dates_to_query.append(d)
                for d in dates_to_query:
                    try:
                        df_ss = sse_fn(date=d.replace("-", ""))
                        if df_ss is None or df_ss.empty:
                            continue
                        code_col = next((c for c in df_ss.columns if "代码" in str(c)), None)
                        share_col = next((c for c in df_ss.columns if "份额" in str(c) or "规模" in str(c)), None)
                        if not (code_col and share_col):
                            continue
                        unit_hint = "亿份" if "亿" in str(share_col) else ("万份" if "万" in str(share_col) else "份")
                        for _, r in df_ss.iterrows():
                            code = str(r[code_col]).strip()
                            if code not in tracked_sse:
                                continue
                            yi, anom = normalize_shares_to_yi(r[share_col], unit_hint=unit_hint)
                            if yi is not None and not anom:
                                cache_by_date.setdefault(d, {})[code] = yi
                                sse_fetched_any = True
                    except Exception as exc:
                        print(f"[warn] SSE ETF scale {d} failed: {exc}", file=sys.stderr)
            else:
                try:
                    df_ss = sse_fn()
                    if df_ss is not None and not df_ss.empty:
                        code_col = next((c for c in df_ss.columns if "代码" in str(c)), None)
                        share_col = next((c for c in df_ss.columns if "份额" in str(c) or "规模" in str(c)), None)
                        dt_fallback = target_dates[-1] if target_dates else today_bjt_str()
                        if code_col and share_col:
                            unit_hint = "亿份" if "亿" in str(share_col) else ("万份" if "万" in str(share_col) else "份")
                            for _, r in df_ss.iterrows():
                                code = str(r[code_col]).strip()
                                if code not in tracked_sse:
                                    continue
                                yi, anom = normalize_shares_to_yi(r[share_col], unit_hint=unit_hint)
                                if yi is not None and not anom:
                                    cache_by_date.setdefault(dt_fallback, {})[code] = yi
                                    sse_fetched_any = True
                except Exception as exc:
                    print(f"[warn] SSE ETF scale latest failed: {exc}", file=sys.stderr)
        if sse_fetched_any:
            src_tags.append("上交所官方份额")
    except Exception as exc:
        print(f"[warn] AKShare ETF share sync unavailable: {exc}", file=sys.stderr)

    return cache_by_date, " + ".join(src_tags)


def fetch_cn_etfs_live(
    shares_cache: Dict[str, Dict[str, float]],
) -> Tuple[List[Dict[str, Any]], Dict[str, Any], Dict[str, float], Dict[str, Dict[str, Any]]]:
    """
    Fetch 17 A-share ETFs (5Y OHLCV history via yfinance + official SSE/SZSE shares + daily net flow).
    Returns:
      (etf_list, module_meta, daily_aggregate_net_flow_by_date, per_symbol_5y_ohlcv)
    """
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
                    ohlcv_rows.append(
                        [
                            d_str,
                            round(float(row["Open"]), 3),
                            round(float(row["High"]), 3),
                            round(float(row["Low"]), 3),
                            c_val,
                            int(row["Volume"]) if safe_float(row.get("Volume")) is not None else 0,
                        ]
                    )
                price_by_code_date[code] = pmap
                per_symbol_ohlcv[code] = {
                    "symbol": code,
                    "yf": meta["yf"],
                    "name": meta["name"],
                    "currency": "CNY",
                    "fields": ["date", "open", "high", "low", "close", "volume"],
                    "bars": ohlcv_rows,
                }
                last_d = ohlcv_rows[-1][0]
                if latest_bar_date is None or last_d > latest_bar_date:
                    latest_bar_date = last_d
            except Exception as item_exc:
                print(f"[warn] CN ETF {code} history failed: {item_exc}", file=sys.stderr)
    except Exception as exc:
        print(f"[warn] yfinance unavailable for CN ETFs: {exc}", file=sys.stderr)

    sorted_cn_dates = sorted(all_cn_dates)
    shares_cache, share_src = fetch_official_etf_shares_history(sorted_cn_dates, shares_cache)
    save_shares_cache(shares_cache)

    # Compute daily aggregate equity ETF net flow across all dates with consecutive official share snapshots
    equity_codes = {m["code"] for m in CORE_CN_ETFS if m["category"] != "利率债"}
    share_dates = sorted(shares_cache.keys())
    daily_agg_flow: Dict[str, float] = {}
    per_code_latest_flow: Dict[str, Tuple[Optional[float], Optional[str], Optional[float], Optional[float], Optional[str]]] = {}

    for code in [m["code"] for m in CORE_CN_ETFS]:
        code_dates = [d for d in share_dates if code in shares_cache[d]]
        if not code_dates:
            per_code_latest_flow[code] = (None, None, None, None, None)
            continue

        # Backfill daily flow series for this ETF
        for i in range(1, len(code_dates)):
            d_cur, d_prev = code_dates[i], code_dates[i - 1]
            s_cur, s_prev = shares_cache[d_cur][code], shares_cache[d_prev][code]
            diff = round(s_cur - s_prev, 3)
            chg_pct = (diff / s_prev) * 100.0 if s_prev > 0 else 0.0
            if check_anomaly(share_change_pct=chg_pct):
                continue
            px = price_by_code_date.get(code, {}).get(d_cur)
            if px and code in equity_codes:
                flow = round(diff * px, 2)
                daily_agg_flow[d_cur] = round(daily_agg_flow.get(d_cur, 0.0) + flow, 2)

        # Latest day stats for this ETF
        d_last = code_dates[-1]
        s_last = shares_cache[d_last][code]
        if len(code_dates) >= 2:
            d_prev = code_dates[-2]
            s_prev = shares_cache[d_prev][code]
            diff = round(s_last - s_prev, 3)
            chg_pct = (diff / s_prev) * 100.0 if s_prev > 0 else 0.0
            anom = check_anomaly(share_change_pct=chg_pct)
            px = price_by_code_date.get(code, {}).get(d_last) or (
                float(raw_etf_bars[code]["Close"].iloc[-1]) if code in raw_etf_bars else None
            )
            net_fl = round(diff * px, 2) if (px and not anom) else None
            per_code_latest_flow[code] = (s_last, d_last, None if anom else diff, net_fl, anom)
        else:
            per_code_latest_flow[code] = (s_last, d_last, None, None, None)

        # Attach daily share & net flow series onto per-symbol file for detail page chart!
        if code in per_symbol_ohlcv and len(code_dates) >= 2:
            flow_series = []
            for i in range(1, len(code_dates)):
                d_cur, d_prev = code_dates[i], code_dates[i - 1]
                s_cur, s_prev = shares_cache[d_cur][code], shares_cache[d_prev][code]
                diff = round(s_cur - s_prev, 3)
                if check_anomaly(share_change_pct=(diff / s_prev) * 100.0 if s_prev > 0 else 0.0):
                    continue
                px = price_by_code_date.get(code, {}).get(d_cur)
                if px:
                    flow_series.append([d_cur, round(s_cur, 2), round(diff * px, 2)])
            per_symbol_ohlcv[code]["etf_flows"] = flow_series[-90:]

    results: List[Dict[str, Any]] = []
    missing_shares_codes: List[str] = []
    missing_flow_codes: List[str] = []

    for meta in CORE_CN_ETFS:
        code = meta["code"]
        hist = raw_etf_bars.get(code)
        if hist is None:
            continue
        last_row = hist.iloc[-1]
        prev_row = hist.iloc[-2]
        bar_date = hist.index[-1].strftime("%Y-%m-%d")
        price = round(float(last_row["Close"]), 3)
        prev_close = round(float(prev_row["Close"]), 3)
        open_px = round(float(last_row["Open"]), 3)
        high_px = round(float(last_row["High"]), 3)
        low_px = round(float(last_row["Low"]), 3)
        change_pct = round(((price - prev_close) / prev_close) * 100.0, 2) if prev_close > 0 else None
        amplitude_pct = round(((high_px - low_px) / prev_close) * 100.0, 2) if prev_close > 0 else None

        turnover_s = (hist["Volume"] * hist["Close"]) / 1e8
        turnover_yi = round(float(turnover_s.iloc[-1]), 2)
        prev20 = turnover_s.tail(21).iloc[:-1]
        avg20_yi = round(float(prev20.mean()), 2) if len(prev20) >= 5 and float(prev20.mean()) > 0 else None
        volume_ratio = round(turnover_yi / avg20_yi, 2) if avg20_yi else None

        # 20-day return std dev for objective anomaly radar
        rets20 = hist["Close"].pct_change().dropna().tail(20) * 100.0
        std20 = round(float(rets20.std()), 2) if len(rets20) >= 10 else None
        z_score = round(change_pct / std20, 2) if (change_pct is not None and std20 and std20 > 0) else None

        close_52w = hist["Close"].tail(252)
        high_52w = round(float(close_52w.max()), 3)
        low_52w = round(float(close_52w.min()), 3)
        dd_52w = round(((price - high_52w) / high_52w) * 100.0, 2) if high_52w > 0 else None
        pct_52w = round(((price - low_52w) / (high_52w - low_52w)) * 100.0, 1) if high_52w > low_52w else None

        shares_yi, shares_as_of, share_diff_yi, net_flow_yi, share_anom = per_code_latest_flow.get(
            code, (None, None, None, None, None)
        )
        if shares_yi is None:
            missing_shares_codes.append(code)
        if net_flow_yi is None:
            missing_flow_codes.append(code)

        price_anom = check_anomaly(change_pct=change_pct)
        anomaly = price_anom or share_anom
        score, signal, sig_level = compute_three_factor(volume_ratio, net_flow_yi, change_pct, anomaly=anomaly)
        sparkline = [round(float(x), 3) for x in hist["Close"].tail(20).tolist()]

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
                "amplitude_pct": amplitude_pct,
                "change_pct": change_pct,
                "z_score_20d": z_score,
                "turnover_yi": turnover_yi,
                "avg20_turnover_yi": avg20_yi,
                "volume_ratio": volume_ratio,
                "high_52w": high_52w,
                "low_52w": low_52w,
                "drawdown_52w_pct": dd_52w,
                "percentile_52w": pct_52w,
                "shares_yi": round(shares_yi, 2) if shares_yi is not None else None,
                "shares_as_of": shares_as_of,
                "share_diff_yi": share_diff_yi,
                "net_flow_yi": net_flow_yi,
                "net_flow_method": "按收盘价估算" if net_flow_yi is not None else None,
                "three_factor_score": score,
                "signal": signal,
                "signal_level": sig_level,
                "anomaly": anomaly,
                "sparkline": sparkline,
            }
        )

    # STRICT FIELD-LEVEL STATUS判定 (never reports "ok" if shares or net_flow missing!)
    missing_fields: List[str] = []
    if not results:
        status = "missing"
        missing_fields.append("全部A股ETF行情与份额")
    else:
        if missing_shares_codes:
            missing_fields.append(f"份额缺失({len(missing_shares_codes)}/{len(results)}只)")
        if missing_flow_codes:
            missing_fields.append(f"净申赎缺失({len(missing_flow_codes)}/{len(results)}只)")

        if len(missing_flow_codes) == len(results):
            status = "degraded"
        elif missing_fields:
            status = "partial"
        elif is_stale_date(latest_bar_date):
            status = "stale"
        else:
            status = "ok"

    src_name = f"Yahoo Finance 行情（成交额估算）" + (f" + {share_src}" if share_src else "（交易所份额暂缺）")
    meta = {
        "name": src_name,
        "status": status,
        "missing_fields": missing_fields,
        "as_of": latest_bar_date,
        "fetched_at": fetched_at,
    }
    return results, meta, daily_agg_flow, per_symbol_ohlcv


# ============================================================================
# 3. GLOBAL MARKETS + HK STOCKS + SOUTHBOUND FLOW (5Y LAZY OHLCV)
# ============================================================================

def fetch_southbound_flow() -> Tuple[Optional[Dict[str, Any]], Dict[str, Any]]:
    """
    Fetch official HK Stock Connect Southbound (港股通南向资金) daily net buy.
    NEVER fabricates or estimates Northbound real-time net flow (discontinued by exchanges).
    """
    fetched_at = now_bjt_iso()
    try:
        import akshare as ak  # type: ignore

        df = ak.stock_hsgt_hist_em(symbol="南向资金")
        if df is not None and len(df) >= 2:
            df = df.dropna(subset=[df.columns[0]])
            date_col = next((c for c in df.columns if "日期" in str(c)), df.columns[0])
            net_col = next((c for c in df.columns if "当日成交净买额" in str(c) or "净买额" in str(c)), None)
            if net_col:
                tail = df.tail(30)
                series = []
                for _, r in tail.iterrows():
                    d = str(r[date_col])[:10]
                    v = safe_float(r[net_col])
                    if d and v is not None:
                        # Eastmoney returns 亿元 or 万元; convert conservatively using column header
                        yi = round(v / 10000.0, 2) if "万" in str(net_col) else round(v, 2)
                        series.append([d, yi])
                if series:
                    last_d, last_v = series[-1]
                    sum5 = round(sum(x[1] for x in series[-5:]), 2)
                    return (
                        {"as_of": last_d, "net_buy_yi_hkd": last_v, "sum_5d_yi_hkd": sum5, "series": series},
                        {"name": "港股通南向资金 (东方财富/港交所口径)", "status": "ok", "missing_fields": [], "as_of": last_d, "fetched_at": fetched_at},
                    )
    except Exception as exc:
        print(f"[warn] Southbound flow fetch failed: {exc}", file=sys.stderr)

    return None, {"name": "港股通南向资金接口暂不可达", "status": "missing", "missing_fields": ["南向净买入"], "as_of": None, "fetched_at": fetched_at}


def fetch_global_markets_live() -> Tuple[List[Dict[str, Any]], Dict[str, Any], Dict[str, Dict[str, Optional[float]]], Dict[str, Dict[str, Any]]]:
    fetched_at = now_bjt_iso()
    items: List[Dict[str, Any]] = []
    daily_hist: Dict[str, Dict[str, Optional[float]]] = {}
    per_symbol_ohlcv: Dict[str, Dict[str, Any]] = {}
    latest_by_market: Dict[str, str] = {}
    missing_syms: List[str] = []

    try:
        import yfinance as yf  # type: ignore

        for meta in GLOBAL_TICKERS:
            sym = meta["symbol"]
            sid = meta["id"]
            try:
                hist = yf.Ticker(sym).history(period="5y")
                if hist is None or len(hist) < 2:
                    missing_syms.append(sid)
                    continue
                hist = hist.dropna(subset=["Close"])
                if len(hist) < 2:
                    missing_syms.append(sid)
                    continue

                last_row = hist.iloc[-1]
                prev_row = hist.iloc[-2]
                bar_date = hist.index[-1].strftime("%Y-%m-%d")
                mkt = meta["market"]
                if mkt not in latest_by_market or bar_date > latest_by_market[mkt]:
                    latest_by_market[mkt] = bar_date

                price = float(last_row["Close"])
                prev_close = float(prev_row["Close"])
                dec = 3 if price < 20 else 2
                price_r = round(price, dec)
                prev_r = round(prev_close, dec)
                open_r = round(float(last_row["Open"]), dec)
                high_r = round(float(last_row["High"]), dec)
                low_r = round(float(last_row["Low"]), dec)
                change_pct = round(((price - prev_close) / prev_close) * 100.0, 2) if prev_close > 0 else None
                amp_pct = round(((high_r - low_r) / prev_close) * 100.0, 2) if prev_close > 0 else None

                close_52w = hist["Close"].tail(252)
                high_52w = round(float(close_52w.max()), dec)
                low_52w = round(float(close_52w.min()), dec)
                dd_52w = round(((price - high_52w) / high_52w) * 100.0, 2) if high_52w > 0 else None
                pct_52w = round(((price - low_52w) / (high_52w - low_52w)) * 100.0, 1) if high_52w > low_52w else None

                rets20 = hist["Close"].pct_change().dropna().tail(20) * 100.0
                std20 = round(float(rets20.std()), 2) if len(rets20) >= 10 else None
                z_score = round(change_pct / std20, 2) if (change_pct is not None and std20 and std20 > 0) else None

                vol_ratio: Optional[float] = None
                if meta["has_volume"] and "Volume" in hist.columns:
                    vols = hist["Volume"].dropna()
                    if len(vols) >= 21:
                        avg20 = float(vols.tail(21).iloc[:-1].mean())
                        if avg20 > 0:
                            vol_ratio = round(float(vols.iloc[-1]) / avg20, 2)

                anomaly = check_anomaly(change_pct=change_pct) if sid != "VIX" else None
                state_label, state_level, state_desc = build_market_state(dd_52w, pct_52w, anomaly=anomaly)
                sparkline = [round(float(x), dec) for x in hist["Close"].tail(20).tolist()]

                items.append(
                    {
                        "id": sid,
                        "symbol": sym,
                        "qt": meta["qt"],
                        "name": meta["name"],
                        "region": meta["region"],
                        "market": mkt,
                        "tracked_index": meta["tracked_index"],
                        "as_of": bar_date,
                        "price": price_r,
                        "prev_close": prev_r,
                        "open": open_r,
                        "high": high_r,
                        "low": low_r,
                        "amplitude_pct": amp_pct,
                        "change_pct": change_pct,
                        "z_score_20d": z_score,
                        "high_52w": high_52w,
                        "low_52w": low_52w,
                        "drawdown_52w_pct": dd_52w,
                        "percentile_52w": pct_52w,
                        "volume_ratio": vol_ratio,
                        "state_label": state_label,
                        "state_level": state_level,
                        "state_desc": state_desc,
                        "anomaly": anomaly,
                        "sparkline": sparkline,
                    }
                )

                # Per-symbol 5Y OHLCV file
                ohlcv_rows = []
                for idx_dt, r in hist.iterrows():
                    d_str = idx_dt.strftime("%Y-%m-%d")
                    c_val = round(float(r["Close"]), dec)
                    ohlcv_rows.append(
                        [
                            d_str,
                            round(float(r["Open"]), dec),
                            round(float(r["High"]), dec),
                            round(float(r["Low"]), dec),
                            c_val,
                            int(r["Volume"]) if (meta["has_volume"] and safe_float(r.get("Volume")) is not None) else 0,
                        ]
                    )
                    if meta.get("history_key"):
                        daily_hist.setdefault(d_str, {})[meta["history_key"]] = c_val

                per_symbol_ohlcv[sid] = {
                    "symbol": sid,
                    "yf": sym,
                    "name": meta["name"],
                    "region": meta["region"],
                    "fields": ["date", "open", "high", "low", "close", "volume"],
                    "bars": ohlcv_rows,
                }
            except Exception as inner_exc:
                missing_syms.append(sid)
                print(f"[warn] Global ticker {sym} failed: {inner_exc}", file=sys.stderr)
    except Exception as exc:
        print(f"[warn] yfinance global fetch failed: {exc}", file=sys.stderr)

    latest_date = max(latest_by_market.values(), default=None)
    missing_fields = [f"缺失标的({','.join(missing_syms[:5])}{'...' if len(missing_syms)>5 else ''})"] if missing_syms else []
    if not items:
        status = "missing"
    elif missing_syms:
        status = "partial"
    elif is_stale_date(latest_date):
        status = "stale"
    else:
        status = "ok"

    return items, {
        "name": "Yahoo Finance (5Y 日线与收盘快照)",
        "status": status,
        "missing_fields": missing_fields,
        "as_of": latest_date,
        "as_of_by_market": latest_by_market,
        "fetched_at": fetched_at,
    }, daily_hist, per_symbol_ohlcv


# ============================================================================
# 4. FIELD-LEVEL HEALTH, ANOMALY RADAR & OBJECTIVE DAILY FACTS
# ============================================================================

def compute_global_health(sources: Dict[str, Dict[str, Any]]) -> Tuple[str, str, List[str]]:
    """Strict worst-of-all global status including field-level missing checks."""
    labels = {
        "cn_etf": "A股ETF资金流",
        "bonds": "中美国债收益率",
        "global": "全球市场行情",
        "southbound": "港股通南向",
    }
    rank = {"ok": 0, "stale": 1, "partial": 2, "degraded": 3, "fallback": 3, "missing": 4}
    worst = "ok"
    degraded: List[str] = []

    for key, title in labels.items():
        s = sources.get(key)
        if not s:
            continue
        st = s.get("status", "missing")
        if rank.get(st, 4) > rank.get(worst, 0):
            worst = st
        if st != "ok":
            miss = s.get("missing_fields") or []
            detail = f"（{'、'.join(miss)}）" if miss else f"({st})"
            degraded.append(f"{title}{detail}")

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
) -> Tuple[List[Dict[str, Any]], List[str]]:
    """Purely factual anomaly radar & daily data digest (zero recommendations)."""
    anomalies: List[Dict[str, Any]] = []
    seen: set[str] = set()

    for e in cn_etfs:
        reasons: List[str] = []
        if e.get("volume_ratio") is not None and float(e["volume_ratio"]) >= 2.0:
            reasons.append(f"量能放大 {e['volume_ratio']:.2f}x")
        if e.get("z_score_20d") is not None and abs(float(e["z_score_20d"])) >= 2.0:
            reasons.append(f"涨跌幅超2倍标准差 ({e['change_pct']:+.2f}%)")
        if e.get("shares_yi") and e.get("share_diff_yi") is not None:
            pct_sh = (float(e["share_diff_yi"]) / max(0.01, float(e["shares_yi"]) - float(e["share_diff_yi"]))) * 100.0
            if abs(pct_sh) >= 5.0:
                reasons.append(f"单日份额变动 {pct_sh:+.1f}%")
        if reasons:
            seen.add(e["id"])
            anomalies.append(
                {
                    "id": e["id"],
                    "name": e["name"],
                    "market": "A股ETF",
                    "price": e["price"],
                    "change_pct": e["change_pct"],
                    "reasons": reasons,
                }
            )

    for g in global_markets:
        if g["id"] in seen:
            continue
        reasons = []
        if g.get("volume_ratio") is not None and float(g["volume_ratio"]) >= 2.0:
            reasons.append(f"量能放大 {g['volume_ratio']:.2f}x")
        if g.get("z_score_20d") is not None and abs(float(g["z_score_20d"])) >= 2.0:
            reasons.append(f"单日变动超2倍标准差 ({g['change_pct']:+.2f}%)")
        if reasons:
            anomalies.append(
                {
                    "id": g["id"],
                    "name": g["name"],
                    "market": g["region"],
                    "price": g["price"],
                    "change_pct": g["change_pct"],
                    "reasons": reasons,
                }
            )

    facts: List[str] = []
    eq_etfs = [e for e in cn_etfs if e.get("category") != "利率债"]
    flows = [float(e["net_flow_yi"]) for e in eq_etfs if e.get("net_flow_yi") is not None]
    if flows:
        tot = sum(flows)
        top_in = max([e for e in eq_etfs if e.get("net_flow_yi") is not None], key=lambda x: float(x["net_flow_yi"]))
        facts.append(
            f"A 股 {len(flows)}/{len(eq_etfs)} 只已披露份额宽基 ETF 当日合计净申赎 {tot:+.2f} 亿元，单只净流入居首为 {top_in['name']}（{top_in['net_flow_yi']:+.2f} 亿）。"
        )
    else:
        facts.append("当日上交所/深交所宽基 ETF 官方份额净申赎暂缺，详见「方法论与数据源」模块状态。")

    sp = bonds.get("spreads") or {}
    us10 = next((x["yield"] for x in bonds.get("us_curve", []) if x["tenor"] == "10Y"), None)
    cn10 = next((x["yield"] for x in bonds.get("cn_curve", []) if x["tenor"] == "10Y"), None)
    if us10 is not None or cn10 is not None:
        parts = []
        if cn10 is not None:
            parts.append(f"中债 10Y 为 {cn10:.3f}%")
        if us10 is not None:
            parts.append(f"美债 10Y 为 {us10:.3f}%")
        if sp.get("us_cn_10y_bp") is not None:
            parts.append(f"中美利差 {sp['us_cn_10y_bp']:+d} bp")
        if sp.get("us_10y_2y_bp") is not None:
            parts.append(f"美债 10Y−2Y 期限利差 {sp['us_10y_2y_bp']:+d} bp")
        facts.append("利率市场：" + "，".join(parts) + "。")

    if southbound and southbound.get("net_buy_yi_hkd") is not None:
        facts.append(
            f"港股通南向资金最近交易日（{southbound['as_of']}）净买入 {southbound['net_buy_yi_hkd']:+.2f} 亿港元，近 5 日累计 {southbound['sum_5d_yi_hkd']:+.2f} 亿港元。"
        )

    qqq = next((g for g in global_markets if g["id"] == "QQQ"), None)
    gld = next((g for g in global_markets if g["id"] == "GLD"), None)
    if qqq and gld and qqq.get("drawdown_52w_pct") is not None and gld.get("drawdown_52w_pct") is not None:
        facts.append(
            f"跨市场位置：QQQ 距 52 周高点 {qqq['drawdown_52w_pct']:+.2f}%（52周分位 {qqq['percentile_52w']}%），GLD 距 52 周高点 {gld['drawdown_52w_pct']:+.2f}%。"
        )

    if anomalies:
        facts.append(f"异动雷达共检出 {len(anomalies)} 只触发量能 ≥2x、波动超 2σ 或份额变动 ≥5% 的标的。")

    return anomalies[:12], facts


def compute_overview(
    cn_etfs: List[Dict[str, Any]],
    bonds: Dict[str, Any],
    global_markets: List[Dict[str, Any]],
    southbound: Optional[Dict[str, Any]],
) -> Dict[str, Any]:
    equity_etfs = [e for e in cn_etfs if e.get("category") != "利率债"]
    valid_flows = [float(e["net_flow_yi"]) for e in equity_etfs if e.get("net_flow_yi") is not None]
    total_flow: Optional[float] = round(sum(valid_flows), 2) if valid_flows else None
    vol_hot_count = sum(1 for e in equity_etfs if e.get("volume_ratio") is not None and float(e["volume_ratio"]) >= 1.5)

    cn_10y = next((x["yield"] for x in bonds.get("cn_curve", []) if x["tenor"] == "10Y" and not x.get("anomaly")), None)
    us_10y = next((x["yield"] for x in bonds.get("us_curve", []) if x["tenor"] == "10Y" and not x.get("anomaly")), None)
    sp = bonds.get("spreads") or {}

    if total_flow is None:
        c1 = {
            "id": "cn_flow",
            "title": "A 股宽基 ETF 净申赎",
            "badge": "数据暂缺",
            "level": "missing",
            "metric": "—",
            "sub": f"监控 {len(equity_etfs)} 只 · 放量(≥1.5x) {vol_hot_count} 只",
            "detail": "缺少连续两日官方份额，暂不计算净申赎。",
            "formula": "净申赎 = Σ(T日份额 − T-1日份额) × 收盘价；±15亿显著",
        }
    else:
        b1, l1 = (
            ("显著净流入", "high") if total_flow >= 15 else
            ("温和净流入", "high") if total_flow >= 2 else
            ("显著净流出", "low") if total_flow <= -15 else
            ("温和净流出", "low") if total_flow <= -2 else
            ("中性平衡", "neutral")
        )
        c1 = {
            "id": "cn_flow",
            "title": "A 股宽基 ETF 净申赎",
            "badge": b1,
            "level": l1,
            "metric": f"{total_flow:+.2f} 亿",
            "sub": f"已统计 {len(valid_flows)}/{len(equity_etfs)} 只 · 放量 {vol_hot_count} 只",
            "detail": "基于上交所/深交所官方份额按收盘价估算。",
            "formula": "净申赎 = Σ(T日份额 − T-1日份额) × 收盘价；±15亿显著，±2亿温和",
        }

    if cn_10y is None:
        c2 = {
            "id": "cn_bond",
            "title": "中债 10Y / 中美利差",
            "badge": "数据暂缺",
            "level": "missing",
            "metric": "—",
            "sub": f"美债 10Y：{us_10y:.3f}%" if us_10y is not None else "中美国债待同步",
            "detail": "中债收益率暂缺，不填硬编码默认值。",
            "formula": "中债10Y：<1.8% 偏低 / 1.8%–2.6% 中性 / >2.6% 偏高",
        }
    else:
        b2, l2 = ("偏低区间", "low") if cn_10y < 1.8 else (("偏高区间", "high") if cn_10y > 2.6 else ("中性区间", "neutral"))
        sub2 = f"中美10Y利差 {sp['us_cn_10y_bp']:+d} bp" if sp.get("us_cn_10y_bp") is not None else "美债10Y暂缺"
        if sp.get("us_10y_2y_bp") is not None:
            sub2 += f" · 美10-2Y {sp['us_10y_2y_bp']:+d}bp"
        c2 = {
            "id": "cn_bond",
            "title": "中债 10Y / 中美利差",
            "badge": b2,
            "level": l2,
            "metric": f"{cn_10y:.3f}%",
            "sub": sub2,
            "detail": "收益率与债价反向变动；数据来自中债估值与美国财政部。",
            "formula": "中债10Y：<1.8% 偏低 / 1.8%–2.6% 中性 / >2.6% 偏高",
        }

    qqq = next((g for g in global_markets if g["id"] == "QQQ"), None)
    if qqq and qqq.get("drawdown_52w_pct") is not None:
        c3 = {
            "id": "us_equity",
            "title": "美股 QQQ 52周回撤",
            "badge": qqq["state_label"],
            "level": qqq["state_level"],
            "metric": f"{qqq['drawdown_52w_pct']:+.2f}%",
            "sub": f"现价 {qqq['price']} · 52周分位 {qqq['percentile_52w']}%",
            "detail": qqq["state_desc"],
            "formula": "回撤 = (现价 − 52周最高价) / 52周最高价",
        }
    else:
        c3 = {"id": "us_equity", "title": "美股 QQQ 52周回撤", "badge": "数据暂缺", "level": "missing", "metric": "—", "sub": "等待行情同步", "detail": "缺少 52 周历史序列。", "formula": ""}

    if southbound and southbound.get("net_buy_yi_hkd") is not None:
        sb_v = float(southbound["net_buy_yi_hkd"])
        b4, l4 = ("净流入", "high") if sb_v > 0 else (("净流出", "low") if sb_v < 0 else ("平衡", "neutral"))
        c4 = {
            "id": "southbound",
            "title": "港股通南向资金",
            "badge": b4,
            "level": l4,
            "metric": f"{sb_v:+.2f} 亿",
            "sub": f"近5日累计 {southbound['sum_5d_yi_hkd']:+.2f} 亿港元",
            "detail": f"数据日期 {southbound['as_of']}；北向实时明细已取消披露，不作估算。",
            "formula": "沪深港通南向每日成交净买额（单位：亿港元）",
        }
    else:
        gld = next((g for g in global_markets if g["id"] == "GLD"), None)
        if gld and gld.get("drawdown_52w_pct") is not None:
            c4 = {
                "id": "gold_state",
                "title": "黄金 GLD 52周回撤",
                "badge": gld["state_label"],
                "level": gld["state_level"],
                "metric": f"{gld['drawdown_52w_pct']:+.2f}%",
                "sub": f"现价 {gld['price']} · 52周分位 {gld['percentile_52w']}%",
                "detail": gld["state_desc"],
                "formula": "回撤 = (现价 − 52周最高价) / 52周最高价",
            }
        else:
            c4 = {"id": "gold_state", "title": "黄金 / 南向资金", "badge": "数据暂缺", "level": "missing", "metric": "—", "sub": "等待数据同步", "detail": "暂缺公开数据。", "formula": ""}

    return {
        "cn_etf_total_net_flow_yi": total_flow,
        "cn_etf_anomaly_count": vol_hot_count,
        "cn_10y_yield": cn_10y,
        "us_10y_yield": us_10y,
        "us_cn_spread_bp": sp.get("us_cn_10y_bp"),
        "us_10y_2y_bp": sp.get("us_10y_2y_bp"),
        "market_signals": [c1, c2, c3, c4],
    }


def upsert_history(
    prev_history: Optional[Dict[str, Any]],
    bond_hist: Dict[str, Dict[str, Optional[float]]],
    global_hist: Dict[str, Dict[str, Optional[float]]],
    etf_daily_flow: Dict[str, float],
) -> Dict[str, Any]:
    """Merge 1+ year real daily cross-market history (up to 380 trading days, never padding nulls with 0)."""
    merged: Dict[str, Dict[str, Any]] = {}
    if prev_history and prev_history.get("schema_version") == SCHEMA_VERSION and not prev_history.get("is_demo_seed"):
        for r in prev_history.get("records", []):
            d = r.get("date")
            if d:
                merged[d] = dict(r)

    all_dates = sorted(set(merged.keys()) | set(bond_hist.keys()) | set(global_hist.keys()) | set(etf_daily_flow.keys()))
    for d in all_dates:
        row = merged.setdefault(d, {"date": d})
        for k, v in (bond_hist.get(d) or {}).items():
            if v is not None:
                row[k] = v
        for k, v in (global_hist.get(d) or {}).items():
            if v is not None:
                row[k] = v
        if d in etf_daily_flow:
            row["cn_etf_net_flow_yi"] = etf_daily_flow[d]

    ordered_keys = [
        "date",
        "cn_etf_net_flow_yi",
        "cn_10y_yield",
        "cn_2y_yield",
        "cn_1y_yield",
        "us_10y_yield",
        "us_2y_yield",
        "etf_spy_close",
        "etf_qqq_close",
        "etf_510300_close",
        "etf_512890_close",
        "idx_hsi_close",
        "etf_gld_close",
        "etf_tlt_close",
        "dxy_close",
        "usdcny_close",
    ]
    cleaned: List[Dict[str, Any]] = []
    for d in sorted(merged.keys())[-380:]:
        src = merged[d]
        if any(src.get(k) is not None for k in ordered_keys if k != "date"):
            cleaned.append({k: src.get(k) for k in ordered_keys})

    return {
        "schema_version": SCHEMA_VERSION,
        "is_demo_seed": False,
        "updated_at": now_bjt_iso(),
        "records": cleaned,
    }


def write_per_symbol_histories(symbol_maps: Dict[str, Dict[str, Any]]) -> int:
    """Persist per-symbol 5Y OHLCV JSON files under docs/data/history/{id}.json for lazy loading."""
    HIST_DIR.mkdir(parents=True, exist_ok=True)
    count = 0
    for sid, payload in symbol_maps.items():
        safe_id = "".join(ch for ch in sid if ch.isalnum() or ch in ("_", "-"))
        if not safe_id or not payload.get("bars"):
            continue
        save_json(HIST_DIR / f"{safe_id}.json", payload, compact=True)
        count += 1
    return count


def run_live_sync(strict: bool = False) -> int:
    prev_history = load_json(HISTORY_PATH)
    shares_cache = load_shares_cache()

    cn_etfs, cn_meta, etf_daily_flow, etf_ohlcv = fetch_cn_etfs_live(shares_cache)
    bonds, bond_meta, bond_hist = fetch_bonds_live()
    global_markets, global_meta, global_hist, global_ohlcv = fetch_global_markets_live()
    southbound, sb_meta = fetch_southbound_flow()

    sources = {
        "cn_etf": cn_meta,
        "bonds": bond_meta,
        "global": global_meta,
        "southbound": sb_meta,
    }
    global_status, summary_text, degraded = compute_global_health(sources)

    print("=== v3 Module Sync Summary ===")
    for k, m in sources.items():
        print(f"  - {k:10s} | status={m['status']:8s} | as_of={m['as_of']} | missing={m.get('missing_fields')} | {m['name']}")
    print(f"  => global_status={global_status} | {summary_text}")

    if strict and global_status == "missing":
        print("[error] Strict CI mode: all core sources failed; aborting.", file=sys.stderr)
        return 1

    overview = compute_overview(cn_etfs, bonds, global_markets, southbound)
    anomalies, daily_facts = build_anomalies_and_facts(cn_etfs, bonds, global_markets, southbound)
    all_as_of = [m["as_of"] for m in sources.values() if m.get("as_of")]
    trade_date = max(all_as_of, default=today_bjt_str())

    market_dates = dict(global_meta.get("as_of_by_market") or {})
    if cn_meta.get("as_of"):
        market_dates["CN"] = cn_meta["as_of"]

    latest = {
        "schema_version": SCHEMA_VERSION,
        "meta": {
            "generated_at": now_bjt_iso(),
            "trade_date": trade_date,
            "market_dates": market_dates,
            "is_demo_seed": False,
            "global_status": global_status,
            "status_summary": summary_text,
            "degraded_modules": degraded,
            "sources": sources,
        },
        "overview": overview,
        "daily_facts": daily_facts,
        "anomalies": anomalies,
        "cn_etfs": cn_etfs,
        "bonds": bonds,
        "southbound": southbound,
        "global_markets": global_markets,
    }

    history = upsert_history(prev_history, bond_hist, global_hist, etf_daily_flow)

    # Write per-symbol 5Y lazy OHLCV JSONs
    merged_ohlcv = {**global_ohlcv, **etf_ohlcv}
    sym_count = write_per_symbol_histories(merged_ohlcv)

    save_json(LATEST_PATH, latest)
    save_json(HISTORY_PATH, history)
    save_bundle_js(latest, history)
    print(f"[done] v3 wrote {len(history['records'])} cross-market days & {sym_count} per-symbol 5Y files.")
    return 0


def main() -> None:
    parser = argparse.ArgumentParser(description="Global Flow Radar v3 collector")
    parser.add_argument("--strict", action="store_true", help="CI guard: exit non-zero on total failure")
    args = parser.parse_args()
    sys.exit(run_live_sync(strict=args.strict))


if __name__ == "__main__":
    main()
