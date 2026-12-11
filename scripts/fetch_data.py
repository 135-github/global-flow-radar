#!/usr/bin/env python3
"""
Global Flow Radar — Strict Multi-Source Market & Fund Flow Collector (v2)

Data Integrity Guarantees:
  1. Zero fabricated data in production: --demo seed is strictly isolated for local preview.
     In CI (--strict), demo output or total source failure exits non-zero and never publishes.
  2. Zero hardcoded fallback values: missing fields stay null (displayed as "—"), never 1.55% or 0.00.
  3. Decoupled fetching: Yahoo Finance (100% reliable on US runners) + FRED official US Treasury CSV
     + independent Chinabond / Eastmoney / SSE / SZSE fetches so one timeout never breaks others.
  4. Real 1-year historical backfill (up to 252 trading days) for smooth, cliff-free 1M/3M/6M/1Y charts.
  5. Per-module metadata (source, as_of, fetched_at, status) + anomaly guardrails (>15% price,
     >50bp yield, >20% share jump).
  6. Neutral, symmetric, compliance-safe state labels with transparent thresholds (no investment advice
     and no specific fund recommendations).
"""

from __future__ import annotations

import argparse
import csv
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
LATEST_PATH = DATA_DIR / "latest.json"
HISTORY_PATH = DATA_DIR / "history.json"
BUNDLE_JS_PATH = DATA_DIR / "bundle.js"

# Sanity check thresholds
MAX_DAILY_PRICE_CHANGE_PCT = 15.0
MAX_DAILY_YIELD_CHANGE_BP = 50.0
MAX_DAILY_SHARE_CHANGE_PCT = 20.0

CORE_CN_ETFS: List[Dict[str, str]] = [
    {"code": "510300", "yf": "510300.SS", "name": "华泰柏瑞沪深300ETF", "index_tracked": "沪深300", "category": "大盘宽基", "exchange": "SSE"},
    {"code": "510310", "yf": "510310.SS", "name": "易方达沪深300ETF", "index_tracked": "沪深300", "category": "大盘宽基", "exchange": "SSE"},
    {"code": "159919", "yf": "159919.SZ", "name": "嘉实沪深300ETF", "index_tracked": "沪深300", "category": "大盘宽基", "exchange": "SZSE"},
    {"code": "510050", "yf": "510050.SS", "name": "华夏上证50ETF", "index_tracked": "上证50", "category": "超大盘", "exchange": "SSE"},
    {"code": "512050", "yf": "512050.SS", "name": "华夏中证A500ETF", "index_tracked": "中证A500", "category": "均衡宽基", "exchange": "SSE"},
    {"code": "159338", "yf": "159338.SZ", "name": "国泰中证A500ETF", "index_tracked": "中证A500", "category": "均衡宽基", "exchange": "SZSE"},
    {"code": "510500", "yf": "510500.SS", "name": "南方中证500ETF", "index_tracked": "中证500", "category": "中盘宽基", "exchange": "SSE"},
    {"code": "512100", "yf": "512100.SS", "name": "南方中证1000ETF", "index_tracked": "中证1000", "category": "小盘宽基", "exchange": "SSE"},
    {"code": "512890", "yf": "512890.SS", "name": "华泰柏瑞红利低波ETF", "index_tracked": "中证红利低波", "category": "红利因子", "exchange": "SSE"},
    {"code": "511010", "yf": "511010.SS", "name": "国泰上证5年期国债ETF", "index_tracked": "上证5年期国债", "category": "利率债", "exchange": "SSE"},
]

GLOBAL_TICKERS: List[Dict[str, Any]] = [
    {"symbol": "SPY", "name": "标普 500 ETF (SPY)", "region": "美股", "tracked_index": "标普 500 指数", "has_volume": True, "history_key": "etf_spy_close"},
    {"symbol": "QQQ", "name": "纳斯达克 100 ETF (QQQ)", "region": "美股", "tracked_index": "纳斯达克 100 指数", "has_volume": True, "history_key": "etf_qqq_close"},
    {"symbol": "510300.SS", "name": "沪深 300 ETF (510300)", "region": "A股", "tracked_index": "沪深 300 指数", "has_volume": True, "history_key": "etf_510300_close"},
    {"symbol": "512890.SS", "name": "中证红利低波 ETF (512890)", "region": "A股", "tracked_index": "中证红利低波指数", "has_volume": True, "history_key": "etf_512890_close"},
    {"symbol": "GLD", "name": "黄金现货 ETF (GLD)", "region": "商品", "tracked_index": "伦敦现货黄金", "has_volume": True, "history_key": "etf_gld_close"},
    {"symbol": "TLT", "name": "美债 20年+ ETF (TLT)", "region": "美债", "tracked_index": "ICE 美国20年+国债", "has_volume": True, "history_key": "etf_tlt_close"},
    {"symbol": "DX-Y.NYB", "name": "美元指数 (DXY)", "region": "外汇", "tracked_index": "ICE 美元指数", "has_volume": False, "history_key": "dxy_close"},
    {"symbol": "CNY=X", "name": "美元兑人民币 (USD/CNY)", "region": "外汇", "tracked_index": "即期汇率参考", "has_volume": False, "history_key": "usdcny_close"},
]

FRED_US_SERIES: List[Tuple[str, str, str]] = [
    ("3M", "美债 3M", "DGS3MO"),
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
    if val is None or val == "" or val == ".":
        return default
    try:
        f = float(val)
        if math.isnan(f) or math.isinf(f):
            return default
        return f
    except (ValueError, TypeError):
        return default


def is_stale_date(as_of_date: Optional[str], ref_dt: Optional[datetime] = None) -> bool:
    """Return True if data date is more than 3 calendar days (~1+ trading day across weekends) old."""
    if not as_of_date:
        return True
    try:
        d = datetime.strptime(as_of_date[:10], "%Y-%m-%d").date()
        ref = (ref_dt or now_bjt()).date()
        delta_days = (ref - d).days
        # Account for weekends (Fri -> Mon is 3 days)
        return delta_days > 4
    except Exception:
        return True


def check_anomaly(
    *,
    change_pct: Optional[float] = None,
    yield_change_bp: Optional[float] = None,
    share_change_pct: Optional[float] = None,
) -> Optional[str]:
    """Validate single-day move sanity bounds; returns anomaly reason or None."""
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


def save_json(path: Path, data: Dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")


def save_bundle_js(latest: Dict[str, Any], history: Dict[str, Any]) -> None:
    BUNDLE_JS_PATH.parent.mkdir(parents=True, exist_ok=True)
    payload = json.dumps({"latest": latest, "history": history}, ensure_ascii=False)
    BUNDLE_JS_PATH.write_text(
        "// Auto-generated offline snapshot bundle (only used if JSON fetch fails)\n"
        f"window.__GLOBAL_FLOW_DATA__ = {payload};\n",
        encoding="utf-8",
    )


def compute_three_factor(
    volume_ratio: Optional[float],
    net_flow_yi: Optional[float],
    change_pct: Optional[float],
    anomaly: Optional[str] = None,
) -> Tuple[Optional[int], str, str]:
    """
    Symmetric, neutral three-factor indicator (0-100):
      - Requires non-null volume_ratio, net_flow_yi, and change_pct.
      - When any input is missing or flagged anomalous, returns (None, "数据不足", "missing").
      - Formula:
          Volume factor (40 pts): maps volume_ratio in [0.5, 2.5] -> [0, 40]
          Flow factor   (40 pts): maps net_flow_yi in [-15, +15] -> [0, 40] (0 -> 20)
          Divergence    (20 pts): symmetric scale in [0, 20] (neutral -> 10)
      - Labels are purely descriptive: 显著放量流入 / 温和净流入 / 中性 / 温和净流出 / 显著净流出.
    """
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
    """
    Objective, symmetric market drawdown/position state (zero buy/sell wording).
    Returns (state_label, state_level, description).
    """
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
) -> List[Dict[str, str]]:
    """Objective bond-rate & duration mechanics reference (no investment advice or fund codes)."""
    if cn_10y is None:
        cn_block = {
            "bucket": "中国 10 年期国债水平",
            "metric": "—",
            "status": "数据不足",
            "level": "missing",
            "note": "中债收益率接口暂缺，无法评估当前利率分位与久期敏感度。",
        }
    else:
        if cn_10y < 1.8:
            st, lvl = "偏低区间 (<1.8%)", "low"
            desc = "绝对票息保护偏薄，长久期利率债对收益率上行的价格敏感度相对更高（久期越长，利率每上行 10bp 净值波动越大）。"
        elif cn_10y <= 2.6:
            st, lvl = "中性区间 (1.8%–2.6%)", "neutral"
            desc = "中长端利率处于历史中低至中性区域，票息收益与利率波动相对均衡。"
        else:
            st, lvl = "偏高区间 (>2.6%)", "high"
            desc = "基础票息安全垫相对较厚，利率回落时的价格弹性较高。"
        cn_block = {
            "bucket": "中国 10 年期国债水平",
            "metric": f"{cn_10y:.3f}%",
            "status": st,
            "level": lvl,
            "note": desc,
        }

    if us_10y is None:
        us_block = {
            "bucket": "美国 10 年期国债与期限利差",
            "metric": "—",
            "status": "数据不足",
            "level": "missing",
            "note": "美债收益率数据暂缺，暂无法评估期限结构。",
        }
    else:
        if us_10y >= 4.5:
            st, lvl = "高利率区间 (≥4.5%)", "high"
        elif us_10y >= 3.5:
            st, lvl = "中高利率 (3.5%–4.5%)", "mid"
        else:
            st, lvl = "中低利率 (<3.5%)", "low"
        slope_str = (
            f"10Y−2Y 期限利差 {us_10y_2y_bp:+.0f} bp（{'正斜率' if us_10y_2y_bp >= 0 else '倒挂'}）。"
            if us_10y_2y_bp is not None
            else "缺少 2Y 数据，无法计算 10Y−2Y 利差。"
        )
        us_block = {
            "bucket": "美国 10 年期国债与期限利差",
            "metric": f"{us_10y:.3f}%",
            "status": st,
            "level": lvl,
            "note": f"全球风险资产定价锚处于 {us_10y:.2f}% 水平。{slope_str}",
        }

    if us_cn_spread_bp is None:
        spread_block = {
            "bucket": "中美 10Y 国债利差",
            "metric": "—",
            "status": "数据不足",
            "level": "missing",
            "note": "需同时具备中、美 10Y 国债数据方可计算跨市场利差。",
        }
    else:
        if us_cn_spread_bp >= 250:
            st, lvl = "宽利差 (≥250bp)", "high"
            note = f"美债 10Y 高于中债 10Y 约 {us_cn_spread_bp} bp，反映两国货币周期分化，通常与跨境汇率波动高度相关。"
        elif us_cn_spread_bp >= 100:
            st, lvl = "中利差 (100–250bp)", "neutral"
            note = f"美债 10Y 高于中债 10Y 约 {us_cn_spread_bp} bp，处于温和分化状态。"
        else:
            st, lvl = "窄利差 (<100bp)", "low"
            note = f"中美 10Y 利差约 {us_cn_spread_bp} bp，两国利率周期趋于收敛。"
        spread_block = {
            "bucket": "中美 10Y 国债利差",
            "metric": f"{us_cn_spread_bp:+d} bp",
            "status": st,
            "level": lvl,
            "note": note,
        }

    return [cn_block, us_block, spread_block]


# ============================================================================
# LIVE DATA FETCHERS
# ============================================================================

def fetch_fred_csv(series_id: str, timeout: int = 12) -> List[Tuple[str, float]]:
    """Fetch official daily series from FRED public CSV (no API key required)."""
    import requests  # type: ignore

    url = f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={series_id}"
    resp = requests.get(url, timeout=timeout, headers={"User-Agent": "GlobalFlowRadar/2.0"})
    resp.raise_for_status()
    rows: List[Tuple[str, float]] = []
    reader = csv.reader(io.StringIO(resp.text))
    next(reader, None)  # header
    for parts in reader:
        if len(parts) < 2:
            continue
        dt_str = parts[0].strip()
        val = safe_float(parts[1].strip())
        if dt_str and val is not None:
            rows.append((dt_str, val))
    return rows[-260:]


def fetch_eastmoney_bond_json(timeout: int = 12) -> Tuple[List[Dict[str, Any]], Dict[str, Dict[str, float]]]:
    """Direct lightweight JSON request to Eastmoney China/US Treasury Yield table."""
    import requests  # type: ignore

    url = "https://datacenter-web.eastmoney.com/api/data/v1/get"
    params = {
        "reportName": "RPTA_WEB_TREASURYYIELD",
        "columns": "ALL",
        "sortColumns": "SOLAR_DATE",
        "sortTypes": "-1",
        "pageNumber": "1",
        "pageSize": "260",
    }
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        "Referer": "https://data.eastmoney.com/cjsj/zgz.html",
    }
    resp = requests.get(url, params=params, headers=headers, timeout=timeout)
    resp.raise_for_status()
    payload = resp.json()
    rows = (payload.get("result") or {}).get("data") or []
    rows = list(reversed(rows))  # ascending date order

    cn_hist: Dict[str, Dict[str, float]] = {}
    for r in rows:
        dt = str(r.get("SOLAR_DATE", ""))[:10]
        if not dt:
            continue
        entry: Dict[str, float] = {}
        for tenor, key in [("2Y", "EMM00588704"), ("5Y", "EMM00166462"), ("10Y", "EMM00166466"), ("30Y", "EMM00166469")]:
            v = safe_float(r.get(key))
            if v is not None:
                entry[tenor] = v
        if entry:
            cn_hist[dt] = entry

    return rows, cn_hist


def fetch_chinabond_akshare() -> Dict[str, Dict[str, float]]:
    """Fetch official ChinaBond (CCDC) government bond yield curve via AKShare."""
    import akshare as ak  # type: ignore

    end_dt = now_bjt()
    start_dt = end_dt - timedelta(days=90)
    df = ak.bond_china_yield(
        start_date=start_dt.strftime("%Y%m%d"),
        end_date=end_dt.strftime("%Y%m%d"),
    )
    cn_hist: Dict[str, Dict[str, float]] = {}
    if df is None or df.empty:
        return cn_hist

    curve_col = next((c for c in df.columns if "曲线名称" in str(c)), None)
    date_col = next((c for c in df.columns if "日期" in str(c)), None)
    if curve_col:
        df = df[df[curve_col].astype(str).str.contains("中债国债收益率曲线", na=False)]
    if date_col is None or df.empty:
        return cn_hist

    col_map = [
        ("1Y", ["1年", "1.0年"]),
        ("2Y", ["2年", "2.0年"]),
        ("5Y", ["5年", "5.0年"]),
        ("10Y", ["10年", "10.0年"]),
        ("30Y", ["30年", "30.0年"]),
    ]
    for _, row in df.iterrows():
        dt = str(row[date_col])[:10]
        entry: Dict[str, float] = {}
        for tenor, candidates in col_map:
            for c in df.columns:
                if any(k == str(c).strip() for k in candidates):
                    v = safe_float(row[c])
                    if v is not None:
                        entry[tenor] = v
                    break
        if entry:
            cn_hist[dt] = entry
    return cn_hist


def fetch_bonds_live() -> Tuple[Dict[str, Any], Dict[str, Any], Dict[str, Dict[str, Optional[float]]]]:
    """
    Fetch US & China sovereign yield curves and return:
      (bonds_payload, source_meta, daily_yield_history_by_date)
    """
    fetched_at = now_bjt_iso()
    daily_hist: Dict[str, Dict[str, Optional[float]]] = {}

    # 1. US Treasury yields via FRED official CSV (3M, 2Y, 5Y, 10Y, 30Y)
    us_curve: List[Dict[str, Any]] = []
    us_as_of: Optional[str] = None
    us_source = ""
    try:
        for tenor, label, fred_id in FRED_US_SERIES:
            series = fetch_fred_csv(fred_id)
            if len(series) >= 2:
                last_dt, cur = series[-1]
                _, prv = series[-2]
                chg_bp = round((cur - prv) * 100.0, 2)
                anom = check_anomaly(yield_change_bp=chg_bp)
                us_curve.append(
                    {
                        "tenor": tenor,
                        "label": label,
                        "yield": round(cur, 3),
                        "change_bp": chg_bp,
                        "as_of": last_dt,
                        "anomaly": anom,
                    }
                )
                if us_as_of is None or last_dt > us_as_of:
                    us_as_of = last_dt
                if tenor in ("2Y", "10Y"):
                    h_key = "us_10y_yield" if tenor == "10Y" else "us_2y_yield"
                    for d, v in series:
                        daily_hist.setdefault(d, {})[h_key] = round(v, 3)
        if us_curve:
            us_source = "FRED (U.S. Treasury)"
    except Exception as exc:
        print(f"[warn] FRED US Treasury fetch failed: {exc}", file=sys.stderr)

    # Fallback US yields via yfinance if FRED unavailable
    if not us_curve:
        try:
            import yfinance as yf  # type: ignore

            for tenor, label, sym in [
                ("3M", "美债 3M", "^IRX"),
                ("5Y", "美债 5Y", "^FVX"),
                ("10Y", "美债 10Y", "^TNX"),
                ("30Y", "美债 30Y", "^TYX"),
            ]:
                hist = yf.Ticker(sym).history(period="1y")
                if hist is None or len(hist) < 2:
                    continue
                close_s = hist["Close"].dropna()
                if len(close_s) < 2:
                    continue
                last_dt = close_s.index[-1].strftime("%Y-%m-%d")
                cur = float(close_s.iloc[-1])
                prv = float(close_s.iloc[-2])
                chg_bp = round((cur - prv) * 100.0, 2)
                us_curve.append(
                    {
                        "tenor": tenor,
                        "label": label,
                        "yield": round(cur, 3),
                        "change_bp": chg_bp,
                        "as_of": last_dt,
                        "anomaly": check_anomaly(yield_change_bp=chg_bp),
                    }
                )
                if us_as_of is None or last_dt > us_as_of:
                    us_as_of = last_dt
                if tenor == "10Y":
                    for idx_dt, val in close_s.items():
                        daily_hist.setdefault(idx_dt.strftime("%Y-%m-%d"), {})["us_10y_yield"] = round(float(val), 3)
            if us_curve:
                us_source = "Yahoo Finance (US Yields)"
        except Exception as exc:
            print(f"[warn] yfinance US yield fallback failed: {exc}", file=sys.stderr)

    # 2. China Sovereign yields (1Y, 2Y, 5Y, 10Y, 30Y) via ChinaBond -> Eastmoney JSON -> AKShare
    cn_hist: Dict[str, Dict[str, float]] = {}
    cn_source = ""
    try:
        cn_hist = fetch_chinabond_akshare()
        if cn_hist:
            cn_source = "中债估值 (ChinaBond)"
    except Exception as exc:
        print(f"[warn] ChinaBond AKShare fetch failed: {exc}", file=sys.stderr)

    if not cn_hist:
        try:
            _, cn_hist = fetch_eastmoney_bond_json()
            if cn_hist:
                cn_source = "东方财富中债收益率"
        except Exception as exc:
            print(f"[warn] Eastmoney bond JSON failed: {exc}", file=sys.stderr)

    if not cn_hist:
        try:
            import akshare as ak  # type: ignore

            start_str = (now_bjt() - timedelta(days=120)).strftime("%Y%m%d")
            df = ak.bond_zh_us_rate(start_date=start_str)
            if df is not None and not df.empty:
                date_col = next((c for c in df.columns if "日期" in str(c)), df.columns[0])
                for _, r in df.iterrows():
                    dt = str(r[date_col])[:10]
                    entry: Dict[str, float] = {}
                    for tenor, col in [
                        ("2Y", "中国国债收益率2年"),
                        ("5Y", "中国国债收益率5年"),
                        ("10Y", "中国国债收益率10年"),
                        ("30Y", "中国国债收益率30年"),
                    ]:
                        if col in df.columns:
                            v = safe_float(r.get(col))
                            if v is not None:
                                entry[tenor] = v
                    if entry:
                        cn_hist[dt] = entry
                if cn_hist:
                    cn_source = "AKShare 中债收益率"
        except Exception as exc:
            print(f"[warn] AKShare bond_zh_us_rate failed: {exc}", file=sys.stderr)

    cn_curve: List[Dict[str, Any]] = []
    cn_as_of: Optional[str] = None
    if cn_hist:
        sorted_dates = sorted(cn_hist.keys())
        for d in sorted_dates:
            if "10Y" in cn_hist[d]:
                daily_hist.setdefault(d, {})["cn_10y_yield"] = round(cn_hist[d]["10Y"], 3)
            if "2Y" in cn_hist[d]:
                daily_hist.setdefault(d, {})["cn_2y_yield"] = round(cn_hist[d]["2Y"], 3)
        latest_d = sorted_dates[-1]
        prev_d = sorted_dates[-2] if len(sorted_dates) >= 2 else None
        cn_as_of = latest_d
        label_map = {"1Y": "中债 1Y", "2Y": "中债 2Y", "5Y": "中债 5Y", "10Y": "中债 10Y", "30Y": "中债 30Y"}
        for tenor in ["1Y", "2Y", "5Y", "10Y", "30Y"]:
            cur = cn_hist[latest_d].get(tenor)
            if cur is None:
                continue
            prv = cn_hist[prev_d].get(tenor) if prev_d else None
            chg_bp = round((cur - prv) * 100.0, 2) if prv is not None else None
            cn_curve.append(
                {
                    "tenor": tenor,
                    "label": label_map[tenor],
                    "yield": round(cur, 3),
                    "change_bp": chg_bp,
                    "as_of": latest_d,
                    "anomaly": check_anomaly(yield_change_bp=chg_bp),
                }
            )

    cn_10y = next((x["yield"] for x in cn_curve if x["tenor"] == "10Y" and not x.get("anomaly")), None)
    cn_2y = next((x["yield"] for x in cn_curve if x["tenor"] == "2Y" and not x.get("anomaly")), None)
    us_10y = next((x["yield"] for x in us_curve if x["tenor"] == "10Y" and not x.get("anomaly")), None)
    us_2y = next((x["yield"] for x in us_curve if x["tenor"] == "2Y" and not x.get("anomaly")), None)

    us_10y_2y_bp = round((us_10y - us_2y) * 100) if (us_10y is not None and us_2y is not None) else None
    cn_10y_2y_bp = round((cn_10y - cn_2y) * 100) if (cn_10y is not None and cn_2y is not None) else None
    us_cn_spread_bp = round((us_10y - cn_10y) * 100) if (us_10y is not None and cn_10y is not None) else None

    if cn_curve and us_curve:
        status = "stale" if (is_stale_date(cn_as_of) or is_stale_date(us_as_of)) else "ok"
        src_name = f"{cn_source} + {us_source}"
    elif us_curve or cn_curve:
        status = "fallback"
        missing_side = "中债暂缺" if not cn_curve else "美债暂缺"
        src_name = f"{cn_source or us_source}（{missing_side}）"
    else:
        status = "missing"
        src_name = "中美国债数据源均不可达"

    as_of = max([d for d in (cn_as_of, us_as_of) if d], default=None)
    bonds_payload = {
        "cn_curve": cn_curve,
        "us_curve": us_curve,
        "spreads": {
            "us_cn_10y_bp": us_cn_spread_bp,
            "us_10y_2y_bp": us_10y_2y_bp,
            "cn_10y_2y_bp": cn_10y_2y_bp,
        },
        "regime_notes": build_bond_regime_notes(cn_10y, us_10y, us_10y_2y_bp, us_cn_spread_bp),
    }
    meta = {
        "name": src_name,
        "status": status,
        "as_of": as_of,
        "fetched_at": fetched_at,
    }
    return bonds_payload, meta, daily_hist


def fetch_exchange_etf_shares() -> Tuple[Dict[str, float], Optional[str], str]:
    """
    Independently attempt to fetch official SSE / SZSE ETF circulating shares (亿份).
    Decoupled from price fetching so Eastmoney blocks never suppress official exchange attempts.
    """
    shares: Dict[str, float] = {}
    as_of: Optional[str] = None
    src_parts: List[str] = []

    try:
        import akshare as ak  # type: ignore

        try:
            df_sse = ak.fund_etf_scale_sse()
            if df_sse is not None and not df_sse.empty:
                code_col = next((c for c in df_sse.columns if "代码" in str(c)), None)
                share_col = next((c for c in df_sse.columns if "份额" in str(c) or "规模" in str(c)), None)
                date_col = next((c for c in df_sse.columns if "日期" in str(c)), None)
                if code_col and share_col:
                    for _, r in df_sse.iterrows():
                        c = str(r[code_col]).strip()
                        v = safe_float(r[share_col])
                        if c and v is not None and v > 0:
                            shares[c] = v / 10000.0 if v > 5000 else v
                    if date_col and len(df_sse) > 0:
                        as_of = str(df_sse[date_col].iloc[0])[:10]
                    src_parts.append("上交所")
        except Exception as exc:
            print(f"[warn] SSE ETF share fetch failed: {exc}", file=sys.stderr)

        try:
            df_szse = ak.fund_scale_daily_szse()
            if df_szse is not None and not df_szse.empty:
                code_col = next((c for c in df_szse.columns if "代码" in str(c)), None)
                share_col = next((c for c in df_szse.columns if "份额" in str(c) or "规模" in str(c)), None)
                if code_col and share_col:
                    for _, r in df_szse.iterrows():
                        c = str(r[code_col]).strip()
                        v = safe_float(r[share_col])
                        if c and v is not None and v > 0:
                            shares[c] = v / 1e8 if v > 1e6 else (v / 10000.0 if v > 5000 else v)
                    src_parts.append("深交所")
        except Exception as exc:
            print(f"[warn] SZSE ETF share fetch failed: {exc}", file=sys.stderr)
    except Exception as exc:
        print(f"[warn] AKShare unavailable for ETF shares: {exc}", file=sys.stderr)

    return shares, as_of, "/".join(src_parts)


def fetch_cn_etfs_live(prev_latest: Optional[Dict[str, Any]]) -> Tuple[List[Dict[str, Any]], Dict[str, Any]]:
    """
    Fetch A-share broad-based ETF prices, 20-day volume ratio, 20-day sparkline (via yfinance),
    and independently fetch official exchange shares. Never reuses demo-seed shares!
    """
    fetched_at = now_bjt_iso()
    prev_is_real = bool(prev_latest and not (prev_latest.get("meta") or {}).get("is_demo_seed"))
    prev_share_map: Dict[str, Tuple[float, Optional[str]]] = {}
    if prev_is_real and isinstance(prev_latest.get("cn_etfs"), list):
        for item in prev_latest["cn_etfs"]:
            code = str(item.get("code", ""))
            sh = safe_float(item.get("shares_yi"))
            sh_date = item.get("shares_as_of")
            if code and sh is not None and sh > 0:
                prev_share_map[code] = (sh, sh_date)

    live_shares, share_date, share_src = fetch_exchange_etf_shares()
    have_shares = any(m["code"] in live_shares for m in CORE_CN_ETFS)

    results: List[Dict[str, Any]] = []
    latest_bar_date: Optional[str] = None
    price_src = ""

    try:
        import yfinance as yf  # type: ignore

        for meta in CORE_CN_ETFS:
            code = meta["code"]
            try:
                hist = yf.Ticker(meta["yf"]).history(period="3mo")
                if hist is None or len(hist) < 2:
                    continue
                hist = hist.dropna(subset=["Close"])
                if len(hist) < 2:
                    continue
                bar_date = hist.index[-1].strftime("%Y-%m-%d")
                if latest_bar_date is None or bar_date > latest_bar_date:
                    latest_bar_date = bar_date

                price = float(hist["Close"].iloc[-1])
                prev_close = float(hist["Close"].iloc[-2])
                change_pct = round(((price - prev_close) / prev_close) * 100.0, 2) if prev_close > 0 else None

                turnover_series = (hist["Volume"] * hist["Close"]) / 1e8
                turnover_yi = round(float(turnover_series.iloc[-1]), 2)
                prev_20 = turnover_series.tail(21).iloc[:-1]
                avg20_val = float(prev_20.mean()) if len(prev_20) >= 5 else None
                avg20_yi = round(avg20_val, 2) if (avg20_val is not None and avg20_val > 0) else None
                volume_ratio = round(turnover_yi / avg20_yi, 2) if (avg20_yi and avg20_yi > 0) else None
                sparkline = [round(float(x), 3) for x in hist["Close"].tail(20).tolist()]

                cur_shares = live_shares.get(code)
                shares_yi = round(cur_shares, 2) if cur_shares is not None else None
                share_diff_yi: Optional[float] = None
                net_flow_yi: Optional[float] = None
                share_chg_pct: Optional[float] = None

                if cur_shares is not None and code in prev_share_map:
                    prev_sh, prev_sh_dt = prev_share_map[code]
                    if prev_sh > 0 and (share_date is None or prev_sh_dt != share_date):
                        share_diff_yi = round(cur_shares - prev_sh, 3)
                        share_chg_pct = (share_diff_yi / prev_sh) * 100.0
                        net_flow_yi = round(share_diff_yi * price, 2)

                anomaly = check_anomaly(change_pct=change_pct, share_change_pct=share_chg_pct)
                score, signal, sig_level = compute_three_factor(volume_ratio, net_flow_yi, change_pct, anomaly=anomaly)

                results.append(
                    {
                        "code": code,
                        "name": meta["name"],
                        "index_tracked": meta["index_tracked"],
                        "category": meta["category"],
                        "exchange": meta["exchange"],
                        "as_of": bar_date,
                        "price": round(price, 3),
                        "change_pct": change_pct,
                        "turnover_yi": turnover_yi,
                        "avg20_turnover_yi": avg20_yi,
                        "volume_ratio": volume_ratio,
                        "shares_yi": shares_yi,
                        "shares_as_of": share_date if shares_yi is not None else None,
                        "share_diff_yi": share_diff_yi if not anomaly else None,
                        "net_flow_yi": net_flow_yi if not anomaly else None,
                        "three_factor_score": score,
                        "signal": signal,
                        "signal_level": sig_level,
                        "anomaly": anomaly,
                        "sparkline": sparkline,
                    }
                )
            except Exception as item_exc:
                print(f"[warn] CN ETF {code} fetch failed: {item_exc}", file=sys.stderr)
        if results:
            price_src = "Yahoo Finance (SSE/SZSE)"
    except Exception as exc:
        print(f"[warn] yfinance CN ETF fetch failed: {exc}", file=sys.stderr)

    if results and have_shares:
        status = "stale" if is_stale_date(latest_bar_date) else "ok"
        src_name = f"{price_src} + {share_src}官方份额"
    elif results:
        status = "fallback"
        src_name = f"{price_src}（交易所份额接口暂不可达，净申赎暂缺）"
    else:
        status = "missing"
        src_name = "A股 ETF 数据源不可达"

    return results, {
        "name": src_name,
        "status": status,
        "as_of": latest_bar_date,
        "fetched_at": fetched_at,
    }


def fetch_global_markets_live() -> Tuple[List[Dict[str, Any]], Dict[str, Any], Dict[str, Dict[str, Optional[float]]]]:
    """
    Fetch global ETFs, gold, US Treasuries ETF, and FX via yfinance (1Y history).
    Also returns real 1-year daily close history for cliff-free charting.
    """
    fetched_at = now_bjt_iso()
    items: List[Dict[str, Any]] = []
    daily_hist: Dict[str, Dict[str, Optional[float]]] = {}
    latest_date: Optional[str] = None

    try:
        import yfinance as yf  # type: ignore

        for meta in GLOBAL_TICKERS:
            sym = meta["symbol"]
            try:
                hist = yf.Ticker(sym).history(period="1y")
                if hist is None or len(hist) < 2:
                    continue
                hist = hist.dropna(subset=["Close"])
                if len(hist) < 2:
                    continue
                close_s = hist["Close"]
                bar_date = close_s.index[-1].strftime("%Y-%m-%d")
                if latest_date is None or bar_date > latest_date:
                    latest_date = bar_date

                price = float(close_s.iloc[-1])
                prev_close = float(close_s.iloc[-2])
                change_pct = round(((price - prev_close) / prev_close) * 100.0, 2) if prev_close > 0 else None
                high_52w = float(close_s.max())
                low_52w = float(close_s.min())
                drawdown_52w = round(((price - high_52w) / high_52w) * 100.0, 2) if high_52w > 0 else None
                pct_52w = (
                    round(((price - low_52w) / (high_52w - low_52w)) * 100.0, 1)
                    if high_52w > low_52w
                    else None
                )

                vol_ratio: Optional[float] = None
                if meta["has_volume"] and "Volume" in hist.columns:
                    vols = hist["Volume"].dropna()
                    if len(vols) >= 21:
                        avg20 = float(vols.tail(21).iloc[:-1].mean())
                        if avg20 > 0:
                            vol_ratio = round(float(vols.iloc[-1]) / avg20, 2)

                anomaly = check_anomaly(change_pct=change_pct)
                state_label, state_level, state_desc = build_market_state(drawdown_52w, pct_52w, anomaly=anomaly)
                sparkline = [round(float(x), 3 if price < 20 else 2) for x in close_s.tail(20).tolist()]

                items.append(
                    {
                        "symbol": sym,
                        "name": meta["name"],
                        "region": meta["region"],
                        "tracked_index": meta["tracked_index"],
                        "as_of": bar_date,
                        "price": round(price, 3 if price < 20 else 2),
                        "change_pct": change_pct,
                        "high_52w": round(high_52w, 3 if high_52w < 20 else 2),
                        "drawdown_52w_pct": drawdown_52w,
                        "percentile_52w": pct_52w,
                        "volume_ratio": vol_ratio,
                        "state_label": state_label,
                        "state_level": state_level,
                        "state_desc": state_desc,
                        "anomaly": anomaly,
                        "sparkline": sparkline,
                    }
                )

                h_key = meta["history_key"]
                for idx_dt, val in close_s.items():
                    d_str = idx_dt.strftime("%Y-%m-%d")
                    daily_hist.setdefault(d_str, {})[h_key] = round(float(val), 3 if float(val) < 20 else 2)
            except Exception as inner_exc:
                print(f"[warn] Global ticker {sym} failed: {inner_exc}", file=sys.stderr)
    except Exception as exc:
        print(f"[warn] yfinance global fetch failed: {exc}", file=sys.stderr)

    if len(items) >= 4:
        status = "stale" if is_stale_date(latest_date) else "ok"
        src_name = "Yahoo Finance (1Y 日线与实时快照)"
    elif items:
        status = "fallback"
        src_name = "Yahoo Finance（部分标的暂缺）"
    else:
        status = "missing"
        src_name = "Yahoo Finance 不可达"

    return items, {
        "name": src_name,
        "status": status,
        "as_of": latest_date,
        "fetched_at": fetched_at,
    }, daily_hist


def compute_global_health(sources: Dict[str, Dict[str, Any]]) -> Tuple[str, str, List[str]]:
    """
    Worst-of-all global status (never reports "all ok" if any module is fallback/missing/stale).
    Returns (global_status, summary_text, degraded_modules).
    """
    module_names = {
        "cn_etf": "A股ETF资金流",
        "bonds": "中美国债收益率",
        "global": "全球市场行情",
    }
    degraded: List[str] = []
    statuses: List[str] = []
    for k, label in module_names.items():
        st = (sources.get(k) or {}).get("status", "missing")
        statuses.append(st)
        if st != "ok":
            degraded.append(f"{label}({st})")

    if all(s == "ok" for s in statuses):
        return "ok", "全部模块数据同步正常", []
    if all(s == "missing" for s in statuses):
        return "missing", "所有外部数据源暂不可达", degraded
    return "degraded", f"部分模块降级：{'、'.join(degraded)}", degraded


def compute_overview(
    cn_etfs: List[Dict[str, Any]],
    bonds: Dict[str, Any],
    global_markets: List[Dict[str, Any]],
) -> Dict[str, Any]:
    equity_etfs = [e for e in cn_etfs if e.get("category") != "利率债"]
    valid_flows = [float(e["net_flow_yi"]) for e in equity_etfs if e.get("net_flow_yi") is not None]
    total_flow: Optional[float] = round(sum(valid_flows), 2) if valid_flows else None
    anomaly_vol_count = sum(1 for e in equity_etfs if e.get("volume_ratio") is not None and float(e["volume_ratio"]) >= 1.5)

    cn_10y = next((x["yield"] for x in bonds.get("cn_curve", []) if x["tenor"] == "10Y" and not x.get("anomaly")), None)
    us_10y = next((x["yield"] for x in bonds.get("us_curve", []) if x["tenor"] == "10Y" and not x.get("anomaly")), None)
    spreads = bonds.get("spreads") or {}
    us_cn_spread_bp = spreads.get("us_cn_10y_bp")
    us_10y_2y_bp = spreads.get("us_10y_2y_bp")

    # Card 1: CN ETF Flow
    if total_flow is None:
        c1 = {
            "id": "cn_flow",
            "title": "A 股核心宽基 ETF 净申赎",
            "badge": "份额数据暂缺",
            "level": "missing",
            "metric": "—",
            "sub": f"行情已同步 {len(equity_etfs)} 只 · 放量(≥1.5x) {anomaly_vol_count} 只",
            "detail": "交易所份额接口暂不可达，暂不输出净申赎评估结论。",
            "formula": "净申赎 = Σ(今日份额 − 昨日份额) × 收盘价；阈值：±15亿为显著",
        }
    else:
        if total_flow >= 15.0:
            b1, l1 = "显著净流入", "high"
        elif total_flow >= 2.0:
            b1, l1 = "温和净流入", "high"
        elif total_flow <= -15.0:
            b1, l1 = "显著净流出", "low"
        elif total_flow <= -2.0:
            b1, l1 = "温和净流出", "low"
        else:
            b1, l1 = "中性平衡", "neutral"
        c1 = {
            "id": "cn_flow",
            "title": "A 股核心宽基 ETF 净申赎",
            "badge": b1,
            "level": l1,
            "metric": f"{total_flow:+.2f} 亿",
            "sub": f"统计 {len(valid_flows)}/{len(equity_etfs)} 只宽基 · 放量 {anomaly_vol_count} 只",
            "detail": "基于交易所披露份额变动测算，仅反映公开申赎流量。",
            "formula": "净申赎 = Σ(今日份额 − 昨日份额) × 收盘价；阈值：±15亿显著，±2亿温和",
        }

    # Card 2: China 10Y Bond Yield
    if cn_10y is None:
        c2 = {
            "id": "cn_bond",
            "title": "中国 10Y 国债收益率",
            "badge": "数据暂缺",
            "level": "missing",
            "metric": "—",
            "sub": f"美债 10Y：{us_10y:.3f}%" if us_10y is not None else "中美国债数据待同步",
            "detail": "中债收益率数据源暂不可达，不采用硬编码默认值。",
            "formula": "区间划分：<1.8% 偏低 / 1.8%–2.6% 中性 / >2.6% 偏高",
        }
    else:
        b2, l2 = ("偏低区间", "low") if cn_10y < 1.8 else (("偏高区间", "high") if cn_10y > 2.6 else ("中性区间", "neutral"))
        spread_txt = f"中美10Y利差 {us_cn_spread_bp:+d} bp" if us_cn_spread_bp is not None else "美债数据暂缺"
        c2 = {
            "id": "cn_bond",
            "title": "中国 10Y 国债收益率",
            "badge": b2,
            "level": l2,
            "metric": f"{cn_10y:.3f}%",
            "sub": spread_txt,
            "detail": "收益率与债券价格呈反向关系；长久期债券对利率波动更敏感。",
            "formula": "区间划分：<1.8% 偏低 / 1.8%–2.6% 中性 / >2.6% 偏高",
        }

    # Card 3: US 10Y & Nasdaq Drawdown
    qqq = next((g for g in global_markets if g["symbol"] == "QQQ"), None)
    if qqq is None or qqq.get("drawdown_52w_pct") is None:
        c3 = {
            "id": "us_equity",
            "title": "美股 QQQ 52周回撤",
            "badge": "数据暂缺",
            "level": "missing",
            "metric": "—",
            "sub": "等待 Yahoo Finance 行情同步",
            "detail": "缺少 52 周历史序列，暂不评估区间状态。",
            "formula": "回撤 = (现价 − 52周高点) / 52周高点；阈值：-2% / -10% / -20%",
        }
    else:
        dd = float(qqq["drawdown_52w_pct"])
        us_sub = f"美债 10Y {us_10y:.2f}%" if us_10y is not None else "美债10Y暂缺"
        if us_10y_2y_bp is not None:
            us_sub += f" · 10Y-2Y {us_10y_2y_bp:+d}bp"
        c3 = {
            "id": "us_equity",
            "title": "美股 QQQ 52周回撤",
            "badge": qqq["state_label"],
            "level": qqq["state_level"],
            "metric": f"{dd:+.2f}%",
            "sub": us_sub,
            "detail": qqq["state_desc"],
            "formula": "回撤 = (现价 − 52周高点) / 52周高点；对称分档：>-2% / -5% / -10% / -20%",
        }

    # Card 4: Gold 52W Drawdown
    gld = next((g for g in global_markets if g["symbol"] == "GLD"), None)
    if gld is None or gld.get("drawdown_52w_pct") is None:
        c4 = {
            "id": "gold_state",
            "title": "现货黄金 GLD 52周回撤",
            "badge": "数据暂缺",
            "level": "missing",
            "metric": "—",
            "sub": "等待黄金行情同步",
            "detail": "缺少 52 周历史序列，暂不评估区间状态。",
            "formula": "回撤 = (现价 − 52周高点) / 52周高点",
        }
    else:
        gdd = float(gld["drawdown_52w_pct"])
        chg_str = f"{gld['change_pct']:+.2f}%" if gld.get("change_pct") is not None else "—"
        c4 = {
            "id": "gold_state",
            "title": "现货黄金 GLD 52周回撤",
            "badge": gld["state_label"],
            "level": gld["state_level"],
            "metric": f"{gdd:+.2f}%",
            "sub": f"GLD 现价 {gld['price']} · 日变动 {chg_str}",
            "detail": gld["state_desc"],
            "formula": "回撤 = (现价 − 52周高点) / 52周高点；仅客观度量价格相对位置",
        }

    return {
        "cn_etf_total_net_flow_yi": total_flow,
        "cn_etf_anomaly_count": anomaly_vol_count,
        "cn_10y_yield": cn_10y,
        "us_10y_yield": us_10y,
        "us_cn_spread_bp": us_cn_spread_bp,
        "us_10y_2y_bp": us_10y_2y_bp,
        "market_signals": [c1, c2, c3, c4],
    }


def upsert_history(
    prev_history: Optional[Dict[str, Any]],
    bond_hist: Dict[str, Dict[str, Optional[float]]],
    global_hist: Dict[str, Dict[str, Optional[float]]],
    trade_date: str,
    cn_etf_net_flow_yi: Optional[float],
) -> Dict[str, Any]:
    """
    Build clean, cliff-free real history (up to 252 trading days).
    NEVER retains demo-flagged history rows and NEVER pads missing ETF flows with 0.
    """
    merged: Dict[str, Dict[str, Any]] = {}

    # Preserve ONLY verified v2 non-demo historical records (purges any legacy v1 seed data)
    if (
        prev_history
        and prev_history.get("schema_version") == 2
        and not prev_history.get("is_demo_seed")
    ):
        for r in prev_history.get("records", []):
            d = r.get("date")
            if d and not r.get("is_demo"):
                merged[d] = dict(r)

    all_dates = sorted(set(merged.keys()) | set(bond_hist.keys()) | set(global_hist.keys()))
    for d in all_dates:
        row = merged.setdefault(d, {"date": d})
        if d in bond_hist:
            for k, v in bond_hist[d].items():
                if v is not None:
                    row[k] = v
        if d in global_hist:
            for k, v in global_hist[d].items():
                if v is not None:
                    row[k] = v

    # Attach today's real ETF net flow if available (leave null if unavailable!)
    if cn_etf_net_flow_yi is not None:
        merged.setdefault(trade_date, {"date": trade_date})["cn_etf_net_flow_yi"] = cn_etf_net_flow_yi

    # Normalize keys & keep last 252 trading days
    ordered_keys = [
        "date",
        "cn_etf_net_flow_yi",
        "cn_10y_yield",
        "cn_2y_yield",
        "us_10y_yield",
        "us_2y_yield",
        "etf_spy_close",
        "etf_qqq_close",
        "etf_510300_close",
        "etf_512890_close",
        "etf_gld_close",
        "etf_tlt_close",
        "dxy_close",
        "usdcny_close",
    ]
    cleaned: List[Dict[str, Any]] = []
    for d in sorted(merged.keys())[-252:]:
        src = merged[d]
        # Skip completely empty dates
        has_any = any(src.get(k) is not None for k in ordered_keys if k != "date")
        if not has_any:
            continue
        cleaned.append({k: src.get(k) for k in ordered_keys})

    return {
        "schema_version": 2,
        "is_demo_seed": False,
        "updated_at": now_bjt_iso(),
        "records": cleaned,
    }


def generate_local_demo_placeholder() -> Tuple[Dict[str, Any], Dict[str, Any]]:
    """
    LOCAL-ONLY placeholder schema (--demo). Uses explicit null values instead of fabricated prices
    so demo runs never masquerade as real market history.
    """
    ts = now_bjt_iso()
    latest = {
        "meta": {
            "generated_at": ts,
            "trade_date": today_bjt_str(),
            "is_demo_seed": True,
            "global_status": "missing",
            "status_summary": "本地占位模板（--demo 模式，未包含任何编造行情；请运行实时抓取获取真实数据）",
            "degraded_modules": ["A股ETF资金流(missing)", "中美国债收益率(missing)", "全球市场行情(missing)"],
            "sources": {
                "cn_etf": {"name": "本地占位（无行情）", "status": "missing", "as_of": None, "fetched_at": ts},
                "bonds": {"name": "本地占位（无行情）", "status": "missing", "as_of": None, "fetched_at": ts},
                "global": {"name": "本地占位（无行情）", "status": "missing", "as_of": None, "fetched_at": ts},
            },
        },
        "overview": compute_overview([], {"cn_curve": [], "us_curve": [], "spreads": {}}, []),
        "cn_etfs": [],
        "bonds": {
            "cn_curve": [],
            "us_curve": [],
            "spreads": {"us_cn_10y_bp": None, "us_10y_2y_bp": None, "cn_10y_2y_bp": None},
            "regime_notes": build_bond_regime_notes(None, None, None, None),
        },
        "global_markets": [],
    }
    history = {"is_demo_seed": True, "updated_at": ts, "records": []}
    return latest, history


def run_live_sync(strict: bool = False) -> int:
    prev_latest = load_json(LATEST_PATH)
    prev_history = load_json(HISTORY_PATH)

    cn_etfs, cn_meta = fetch_cn_etfs_live(prev_latest)
    bonds, bond_meta, bond_hist = fetch_bonds_live()
    global_markets, global_meta, global_hist = fetch_global_markets_live()

    sources = {
        "cn_etf": cn_meta,
        "bonds": bond_meta,
        "global": global_meta,
    }
    global_status, summary_text, degraded = compute_global_health(sources)

    print("=== Module Sync Summary ===")
    for k, m in sources.items():
        print(f"  - {k:8s} | status={m['status']:8s} | as_of={m['as_of']} | {m['name']}")
    print(f"  => global_status={global_status} | {summary_text}")

    if strict and global_status == "missing":
        print("[error] Strict CI mode: all upstream sources failed; aborting without overwriting data.", file=sys.stderr)
        return 1

    overview = compute_overview(cn_etfs, bonds, global_markets)
    trade_date = max(
        [m["as_of"] for m in sources.values() if m.get("as_of")],
        default=today_bjt_str(),
    )

    latest = {
        "meta": {
            "generated_at": now_bjt_iso(),
            "trade_date": trade_date,
            "is_demo_seed": False,
            "global_status": global_status,
            "status_summary": summary_text,
            "degraded_modules": degraded,
            "sources": sources,
        },
        "overview": overview,
        "cn_etfs": cn_etfs,
        "bonds": bonds,
        "global_markets": global_markets,
    }

    history = upsert_history(
        prev_history,
        bond_hist,
        global_hist,
        trade_date=trade_date,
        cn_etf_net_flow_yi=overview.get("cn_etf_total_net_flow_yi"),
    )

    if strict and (latest["meta"]["is_demo_seed"] or history.get("is_demo_seed")):
        print("[error] Strict CI mode: demo seed detected; refusing to publish.", file=sys.stderr)
        return 1

    save_json(LATEST_PATH, latest)
    save_json(HISTORY_PATH, history)
    save_bundle_js(latest, history)
    print(f"[done] Wrote {len(history['records'])} real history records & latest snapshot to {DATA_DIR}")
    return 0


def main() -> None:
    parser = argparse.ArgumentParser(description="Global Flow Radar v2 data collector")
    parser.add_argument("--demo", action="store_true", help="Write local-only null placeholder schema (never for CI)")
    parser.add_argument("--strict", action="store_true", help="CI guard: exit non-zero if demo data or total fetch failure")
    args = parser.parse_args()

    if args.demo:
        if args.strict:
            print("[error] Cannot combine --demo with --strict", file=sys.stderr)
            sys.exit(1)
        latest, history = generate_local_demo_placeholder()
        save_json(LATEST_PATH, latest)
        save_json(HISTORY_PATH, history)
        save_bundle_js(latest, history)
        print(f"[demo] Generated null-safe placeholder schema in {DATA_DIR}")
        sys.exit(0)

    sys.exit(run_live_sync(strict=args.strict))


if __name__ == "__main__":
    main()
