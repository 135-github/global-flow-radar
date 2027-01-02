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
import os
import math
import re
from statistics import median
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

if str(Path(__file__).resolve().parent) not in sys.path:
    sys.path.insert(0, str(Path(__file__).resolve().parent))

import dashboard
import reliability as quality
from collectors.cot_positioning import collect_cftc_cot
from collectors.macro_liquidity import collect_macro_liquidity
from collectors.sec_13f import collect_sec_13f
from engines.columnar_history import update_long_history_lake
from engines.macro_regime import build_macro_regimes, build_resonance_matrix
from engines.qdii_premium import QDII_CODES, build_qdii_premium_monitor
from engines.sentinel import evaluate_sentinel_rules
from engines.audit_ledger import update_audit_ledger
from sessions import OVERNIGHT, closed_through, flow_day
from analytics import (  # noqa: E402,F401
    BJT,
    MAX_ADJACENT_SHARE_GAP_DAYS,
    MAX_DAILY_PRICE_CHANGE_PCT,
    MAX_DAILY_SHARE_CHANGE_PCT,
    MAX_DAILY_YIELD_CHANGE_BP,
    MAX_ETF_SHARES_YI,
    MAX_SHARE_STALE_DAYS,
    MIN_ETF_SHARES_YI,
    build_bond_regime_notes,
    build_market_state,
    check_anomaly,
    clamp,
    classify_temperature_zone,
    compute_5factor_temperature_from_bars,
    compute_equity_bond_ratios,
    compute_etf_multi_window_flows,
    compute_shares_frozen_days,
    compute_three_factor,
    days_between_dates,
    is_stale_date,
    normalize_shares_to_yi,
    safe_float,
    split_slim_analytics,
)
from ohlcv_providers import (  # noqa: E402,F401
    apply_uniform_volume_supplement,
    fetch_daily_bars_with_fallback,
    fetch_eastmoney_daily,
    fetch_eastmoney_etf_nav_history,
    fetch_sina_etf_closes,
    etf_close_pairs,
    with_settled_close,
    traded_etf_bars,
    fetch_szse_direct_etf_shares,
    fetch_sse_etf_day,
    repair_szse_day,
    fetch_tencent_fqkline_daily,
    resolve_etf_valuation_price,
)

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "docs" / "data"
HIST_DIR = DATA_DIR / "history"
LONG_HIST_DIR = DATA_DIR / "history_long"
LATEST_PATH = DATA_DIR / "latest.json"
ANALYTICS_PATH = DATA_DIR / "analytics.json"
HISTORY_PATH = DATA_DIR / "history.json"
MACRO_PATH = DATA_DIR / "macro.json"
POSITIONING_PATH = DATA_DIR / "positioning.json"
INSTITUTIONS_PATH = DATA_DIR / "institutions.json"
SENTINEL_PATH = DATA_DIR / "sentinel.json"
SENTINEL_RULES_PATH = ROOT_DIR / "config" / "sentinel_rules.json"
AUDIT_LOG_PATH = DATA_DIR / "audit_log.json"
SHARES_CACHE_PATH = DATA_DIR / "etf_shares_cache.json"
NAV_CACHE_PATH = DATA_DIR / "etf_nav_cache.json"
INDEX_CACHE_PATH = DATA_DIR / "index_volume_cache.json"
CUSTOM_SYMBOLS_PATH = ROOT_DIR / "config" / "custom_symbols.json"
SHARE_REVIEW = json.loads((ROOT_DIR / "config" / "reviewed_shares.json").read_text(encoding="utf-8"))
BUNDLE_JS_PATH = DATA_DIR / "bundle.js"

SCHEMA_VERSION = 4
RELEASE = json.loads((ROOT_DIR / "package.json").read_text(encoding="utf-8"))["version"]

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
    {"id": "SPY", "symbol": "SPY", "qt": "usSPY", "qt_kline": "usSPY.AM", "vol_mult": 1.0, "em_secid": "107.SPY", "name": "标普 500 ETF (SPY)", "region": "美股", "market": "US", "tracked_index": "标普 500 指数", "has_volume": True, "history_key": "etf_spy_close"},
    {"id": "QQQ", "symbol": "QQQ", "qt": "usQQQ", "qt_kline": "usQQQ.OQ", "vol_mult": 1.0, "em_secid": "105.QQQ", "name": "纳斯达克 100 ETF (QQQ)", "region": "美股", "market": "US", "tracked_index": "纳斯达克 100 指数", "has_volume": True, "history_key": "etf_qqq_close"},
    {"id": "DJI", "symbol": "^DJI", "qt": "usDJI", "qt_kline": "us.DJI", "vol_mult": 1.0, "em_secid": "100.DJIA", "name": "道琼斯工业指数", "region": "美股", "market": "US", "tracked_index": "道琼斯工业平均", "has_volume": False, "history_key": None},
    {"id": "VIX", "symbol": "^VIX", "qt": "", "fred_id": "VIXCLS", "name": "CBOE 波动率指数 (VIX)", "region": "美股", "market": "US", "tracked_index": "标普500隐含波动率", "has_volume": False, "history_key": None},
    {"id": "000001", "symbol": "000001.SS", "qt": "sh000001", "qt_kline": "sh000001", "vol_mult": 100.0, "em_secid": "1.000001", "name": "上证指数", "region": "A股", "market": "CN", "tracked_index": "上海证券综合指数", "has_volume": True, "history_key": None},
    {"id": "399001", "symbol": "399001.SZ", "qt": "sz399001", "qt_kline": "sz399001", "vol_mult": 100.0, "em_secid": "0.399001", "name": "深证成指", "region": "A股", "market": "CN", "tracked_index": "深圳成份指数", "has_volume": True, "history_key": None},
    {"id": "159915", "symbol": "159915.SZ", "qt": "sz159915", "qt_kline": "sz159915", "vol_mult": 100.0, "em_secid": "0.159915", "name": "创业板 ETF (159915)", "region": "A股", "market": "CN", "tracked_index": "创业板指数", "has_volume": True, "history_key": None},
    {"id": "510300", "symbol": "510300.SS", "qt": "sh510300", "qt_kline": "sh510300", "vol_mult": 100.0, "em_secid": "1.510300", "name": "沪深 300 ETF (510300)", "region": "A股", "market": "CN", "tracked_index": "沪深 300 指数", "has_volume": True, "history_key": "etf_510300_close"},
    {"id": "512890", "symbol": "512890.SS", "qt": "sh512890", "qt_kline": "sh512890", "vol_mult": 100.0, "em_secid": "1.512890", "name": "中证红利低波 ETF (512890)", "region": "A股", "market": "CN", "tracked_index": "中证红利低波指数", "has_volume": True, "history_key": "etf_512890_close"},
    {"id": "HSI", "symbol": "^HSI", "qt": "hkHSI", "qt_kline": "hkHSI", "vol_mult": 1.0, "em_secid": "100.HSI", "name": "恒生指数 (HSI)", "region": "港股", "market": "HK", "tracked_index": "香港恒生指数", "has_volume": True, "history_key": "idx_hsi_close"},
    {"id": "2800", "symbol": "2800.HK", "qt": "hk02800", "qt_kline": "hk02800", "vol_mult": 1.0, "em_secid": "116.02800", "name": "盈富基金 (2800.HK)", "region": "港股", "market": "HK", "tracked_index": "恒生指数", "has_volume": True, "history_key": None},
    {"id": "2828", "symbol": "2828.HK", "qt": "hk02828", "qt_kline": "hk02828", "vol_mult": 1.0, "em_secid": "116.02828", "name": "恒生中国企业 (2828.HK)", "region": "港股", "market": "HK", "tracked_index": "恒生中国企业指数", "has_volume": True, "history_key": None},
    {"id": "3033", "symbol": "3033.HK", "qt": "hk03033", "qt_kline": "hk03033", "vol_mult": 1.0, "em_secid": "116.03033", "name": "南方恒生科技 (3033.HK)", "region": "港股", "market": "HK", "tracked_index": "恒生科技指数", "has_volume": True, "history_key": None},
    {"id": "GLD", "symbol": "GLD", "qt": "usGLD", "qt_kline": "usGLD.AM", "vol_mult": 1.0, "em_secid": "107.GLD", "name": "黄金现货 ETF (GLD)", "region": "商品", "market": "US", "tracked_index": "伦敦现货黄金", "has_volume": True, "history_key": "etf_gld_close"},
    {"id": "BRENT", "symbol": "BZ=F", "qt": "", "name": "布伦特原油期货", "region": "商品", "market": "US", "tracked_index": "NYMEX Brent BZ", "has_volume": False, "history_key": None},
    {"id": "TLT", "symbol": "TLT", "qt": "usTLT", "qt_kline": "usTLT.OQ", "vol_mult": 1.0, "em_secid": "105.TLT", "name": "美债 20年+ ETF (TLT)", "region": "美债", "market": "US", "tracked_index": "ICE 美国20年+国债", "has_volume": True, "history_key": "etf_tlt_close"},
    {"id": "DXY", "symbol": "DX-Y.NYB", "qt": "", "em_secid": "100.UDI", "name": "美元指数 (DXY)", "region": "外汇", "market": "US", "tracked_index": "ICE 美元指数", "has_volume": False, "history_key": "dxy_close"},
    {"id": "USDCNY", "symbol": "CNY=X", "qt": "", "name": "美元兑人民币 (USD/CNY)", "region": "外汇", "market": "CN", "tracked_index": "在岸即期汇率参考", "has_volume": False, "history_key": "usdcny_close"},
    {"id": "USDHKD", "symbol": "HKD=X", "qt": "", "name": "美元兑港元 (USD/HKD)", "region": "外汇", "market": "HK", "tracked_index": "港币汇率参考", "has_volume": False, "history_key": None},
    # V13.0 Multi-Asset Expansion: Full Bond Maturity Ladder (CN + US)
    {"id": "511360", "symbol": "511360.SS", "qt": "sh511360", "qt_kline": "sh511360", "vol_mult": 100.0, "em_secid": "1.511360", "name": "短融 ETF (511360)", "region": "债券", "market": "CN", "tracked_index": "中证短融指数", "has_volume": True, "history_key": None},
    {"id": "511520", "symbol": "511520.SS", "qt": "sh511520", "qt_kline": "sh511520", "vol_mult": 100.0, "em_secid": "1.511520", "name": "政金债券 ETF (511520)", "region": "债券", "market": "CN", "tracked_index": "中债7-10年政金债", "has_volume": True, "history_key": None},
    {"id": "511260", "symbol": "511260.SS", "qt": "sh511260", "qt_kline": "sh511260", "vol_mult": 100.0, "em_secid": "1.511260", "name": "十年国债 ETF (511260)", "region": "债券", "market": "CN", "tracked_index": "上证10年期国债", "has_volume": True, "history_key": None},
    {"id": "511380", "symbol": "511380.SS", "qt": "sh511380", "qt_kline": "sh511380", "vol_mult": 100.0, "em_secid": "1.511380", "name": "可转债 ETF (511380)", "region": "债券", "market": "CN", "tracked_index": "中证可转债指数", "has_volume": True, "history_key": None},
    {"id": "SHY", "symbol": "SHY", "qt": "usSHY", "qt_kline": "usSHY.OQ", "vol_mult": 1.0, "em_secid": "105.SHY", "name": "美债 1-3年 ETF (SHY)", "region": "美债", "market": "US", "tracked_index": "ICE 美国1-3年国债", "has_volume": True, "history_key": None},
    {"id": "IEF", "symbol": "IEF", "qt": "usIEF", "qt_kline": "usIEF.OQ", "vol_mult": 1.0, "em_secid": "105.IEF", "name": "美债 7-10年 ETF (IEF)", "region": "美债", "market": "US", "tracked_index": "ICE 美国7-10年国债", "has_volume": True, "history_key": None},
    {"id": "TIP", "symbol": "TIP", "qt": "usTIP", "qt_kline": "usTIP.AM", "vol_mult": 1.0, "em_secid": "107.TIP", "name": "美国抗通胀国债 ETF (TIP)", "region": "美债", "market": "US", "tracked_index": "美国 TIPS 抗通胀国债", "has_volume": True, "history_key": None},
    # V13.0 Multi-Asset Expansion: A-Share Core Sector Rotation
    {"id": "512480", "symbol": "512480.SS", "qt": "sh512480", "qt_kline": "sh512480", "vol_mult": 100.0, "em_secid": "1.512480", "name": "半导体 ETF (512480)", "region": "行业", "market": "CN", "tracked_index": "中证全指半导体", "has_volume": True, "history_key": None},
    {"id": "159928", "symbol": "159928.SZ", "qt": "sz159928", "qt_kline": "sz159928", "vol_mult": 100.0, "em_secid": "0.159928", "name": "消费 ETF (159928)", "region": "行业", "market": "CN", "tracked_index": "中证主要消费", "has_volume": True, "history_key": None},
    {"id": "512010", "symbol": "512010.SS", "qt": "sh512010", "qt_kline": "sh512010", "vol_mult": 100.0, "em_secid": "1.512010", "name": "医药 ETF (512010)", "region": "行业", "market": "CN", "tracked_index": "沪深300医药卫生", "has_volume": True, "history_key": None},
    {"id": "512800", "symbol": "512800.SS", "qt": "sh512800", "qt_kline": "sh512800", "vol_mult": 100.0, "em_secid": "1.512800", "name": "银行 ETF (512800)", "region": "行业", "market": "CN", "tracked_index": "中证银行指数", "has_volume": True, "history_key": None},
    {"id": "512660", "symbol": "512660.SS", "qt": "sh512660", "qt_kline": "sh512660", "vol_mult": 100.0, "em_secid": "1.512660", "name": "军工 ETF (512660)", "region": "行业", "market": "CN", "tracked_index": "中证军工指数", "has_volume": True, "history_key": None},
    {"id": "515030", "symbol": "515030.SS", "qt": "sh515030", "qt_kline": "sh515030", "vol_mult": 100.0, "em_secid": "1.515030", "name": "新能源车 ETF (515030)", "region": "行业", "market": "CN", "tracked_index": "中证新能源汽车", "has_volume": True, "history_key": None},
    # V13.0 Multi-Asset Expansion: Cross-Border QDII & Industrial/Precious Metals
    {"id": "513520", "symbol": "513520.SS", "qt": "sh513520", "qt_kline": "sh513520", "vol_mult": 100.0, "em_secid": "1.513520", "name": "日经 225 ETF (513520)", "region": "跨境", "market": "CN", "tracked_index": "日经 225 指数", "has_volume": True, "history_key": None},
    {"id": "513030", "symbol": "513030.SS", "qt": "sh513030", "qt_kline": "sh513030", "vol_mult": 100.0, "em_secid": "1.513030", "name": "德国 DAX ETF (513030)", "region": "跨境", "market": "CN", "tracked_index": "德国 DAX 指数", "has_volume": True, "history_key": None},
    {"id": "513050", "symbol": "513050.SS", "qt": "sh513050", "qt_kline": "sh513050", "vol_mult": 100.0, "em_secid": "1.513050", "name": "中概互联 ETF (513050)", "region": "跨境", "market": "CN", "tracked_index": "中国互联网50", "has_volume": True, "history_key": None},
    {"id": "513630", "symbol": "513630.SS", "qt": "sh513630", "qt_kline": "sh513630", "vol_mult": 100.0, "em_secid": "1.513630", "name": "港股红利 ETF (513630)", "region": "港股", "market": "CN", "tracked_index": "标普港股通低波红利", "has_volume": True, "history_key": None},
    {"id": "SLV", "symbol": "SLV", "qt": "usSLV", "qt_kline": "usSLV.AM", "vol_mult": 1.0, "em_secid": "107.SLV", "name": "白银现货 ETF (SLV)", "region": "商品", "market": "US", "tracked_index": "伦敦现货白银", "has_volume": True, "history_key": None},
    {"id": "COPX", "symbol": "COPX", "qt": "usCOPX", "qt_kline": "usCOPX.AM", "vol_mult": 1.0, "em_secid": "107.COPX", "name": "全球铜矿 ETF (COPX)", "region": "商品", "market": "US", "tracked_index": "Solactive 全球铜矿", "has_volume": True, "history_key": None},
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


_pending = None


def guarded_update(operation):
    """Delay every cache and output write until the complete run has passed."""
    global _pending
    if _pending is not None:
        raise RuntimeError("Another update is active")
    _pending = {}
    try:
        rc = operation()
        if not rc:
            quality.publish(_pending, LATEST_PATH)
        return rc
    finally:
        _pending = None


def _write_if_changed(path: Path, content: str) -> bool:
    """Write UTF-8 text only if bytes differ from disk (reduces Git delta churn, Phase 3 F1)."""
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists():
        try:
            if path.read_text(encoding="utf-8") == content:
                return False
        except Exception:
            pass
    if _pending is not None:
        _pending[path] = content
    else:
        path.write_text(content, encoding="utf-8", newline="\n")
    return True


def load_json(path: Path) -> Optional[Dict[str, Any]]:
    if not path.exists():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return None


def save_json(path: Path, data: Any, compact: bool = True) -> bool:
    if compact:
        content = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    else:
        content = json.dumps(data, ensure_ascii=False, indent=2)
    return _write_if_changed(path, content)


def save_bundle_js(
    latest: Dict[str, Any],
    history: Dict[str, Any],
    analytics: Optional[Dict[str, Any]] = None,
    macro: Optional[Dict[str, Any]] = None,
    positioning: Optional[Dict[str, Any]] = None,
) -> bool:
    payload_obj: Dict[str, Any] = {"latest": latest, "history": history}
    if analytics is not None:
        payload_obj["analytics"] = analytics
    if macro is not None:
        payload_obj["macro"] = macro
    if positioning is not None:
        payload_obj["positioning"] = positioning
    payload = json.dumps(payload_obj, ensure_ascii=False, separators=(",", ":"))
    content = "// Auto-generated offline snapshot bundle\nwindow.__GLOBAL_FLOW_DATA__ = " + payload + ";\n"
    return _write_if_changed(BUNDLE_JS_PATH, content)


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


def save_shares_cache(by_date: Dict[str, Dict[str, float]], origins) -> None:
    trimmed = {d: by_date[d] for d in sorted(by_date.keys())[-260:]}
    save_json(SHARES_CACHE_PATH, {"origins": {d: origins[d] for d in trimmed if d in origins}, "schema_version": SCHEMA_VERSION, "updated_at": now_bjt_iso(), "by_date": trimmed}, compact=True)


def load_nav_cache() -> Dict[str, Dict[str, float]]:
    """Reuse verified v4 official ETF unit NAV (DWJZ) cache (A4)."""
    raw = load_json(NAV_CACHE_PATH)
    if not raw or raw.get("schema_version") != SCHEMA_VERSION:
        return {}
    return raw.get("by_date") or {}


def save_nav_cache(by_date: Dict[str, Dict[str, float]], origins=None) -> None:
    trimmed = {d: by_date[d] for d in sorted(by_date.keys())[-260:]}
    save_json(NAV_CACHE_PATH, {"origins": {d: origins[d] for d in trimmed if origins and d in origins}, "schema_version": SCHEMA_VERSION, "updated_at": now_bjt_iso(), "by_date": trimmed}, compact=True)


def load_effective_global_tickers(config_path: Path = CUSTOM_SYMBOLS_PATH) -> List[Dict[str, Any]]:
    """Merge built-in GLOBAL_TICKERS with optional user-defined entries in config/custom_symbols.json."""
    merged = [dict(x) for x in GLOBAL_TICKERS]
    seen = {str(x["id"]).upper() for x in merged} | {m["code"] for m in CORE_CN_ETFS}
    raw = load_json(config_path)
    if not isinstance(raw, dict):
        return merged
    for entry in raw.get("global_tickers") or []:
        if not isinstance(entry, dict):
            continue
        sid = str(entry.get("id") or "").strip()
        sym = str(entry.get("symbol") or "").strip()
        if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]{0,31}", sid) or not sym or sid.upper() in seen:
            continue
        market = str(entry.get("market") or ("CN" if sym.endswith((".SS", ".SZ", ".BJ")) else "HK" if sym.endswith(".HK") else "US")).upper()
        prefix = {".SS": "sh", ".SZ": "sz", ".BJ": "bj"}.get(sym[-3:])
        qt = str(entry.get("qt") or (prefix + sym[:-3] if prefix else
                 "hk" + sym.split(".")[0].zfill(5) if market == "HK" else "us" + sym if market == "US" else ""))
        mult = safe_float(entry.get("vol_mult")) if "vol_mult" in entry else (100 if prefix else 1)
        if mult is None or not math.isfinite(mult) or mult <= 0:
            print(f"[warn] invalid volume multiplier for {sid}", file=sys.stderr)
            continue
        merged.append({
            "id": sid,
            "symbol": sym,
            "qt": qt,
            "qt_kline": str(entry.get("qt_kline") or qt) or None,
            "vol_mult": mult,
            "fred_id": entry.get("fred_id") or None,
            "em_secid": entry.get("em_secid") or None,
            "name": str(entry.get("name") or sid),
            "region": str(entry.get("region") or {"CN": "A股", "HK": "港股", "US": "美股"}.get(market, "其他")),
            "market": market,
            "tracked_index": str(entry.get("tracked_index") or "自定义关注标的"),
            "has_volume": bool(entry.get("has_volume", True)),
            "history_key": None,
            "is_custom": True,
        })
        seen.add(sid.upper())
    return merged


BROAD_CODES = {m["code"] for m in CORE_CN_ETFS if m["category"] in
               {"大盘宽基", "超大盘", "均衡宽基", "中盘宽基", "小盘宽基"}}


def contiguous_flows(daily, sessions, anchor):
    """Only the uninterrupted suffix ending on the shared reporting session."""
    by_date = dict(daily)
    tail = []
    for d in reversed(sessions):
        if d > anchor:
            continue
        if d not in by_date:
            break
        tail.append((d, by_date[d]))
    return list(reversed(tail))


def reviewed_change(code, previous, day, before, after):
    """Only accept an exact pair of exchange observations at the original cache precision."""
    for row in SHARE_REVIEW["records"]:
        if (row["code"], row["previous"], row["date"]) != (code, previous, day):
            continue
        places = 3 if row["exchange"] == "SSE" else 4
        if (before, after) == tuple(round(row[k] / 1e8, places) for k in ("start", "end")):
            return dict(row, checked_on=SHARE_REVIEW["checked_on"], url=SHARE_REVIEW["sources"][row["exchange"]])
    return None


def check_volume_scale(bars):
    # Never infer a unit conversion from an extreme observation alone.
    baseline = [b[5] for b in bars[-21:-1] if b[5] and b[5] > 0]
    if len(baseline) < 10 or not bars[-1][5]:
        return None
    ratio = bars[-1][5] / median(baseline)
    if 0.01 <= ratio <= 100:
        return None
    return {"date": bars[-1][0], "raw": bars[-1][5], "median": median(baseline),
            "reason": "成交量数量级异常，待核实单位"}


def index_volumes(bars, reference):
    """Use one volume series, never infer a multiplier from an anomalous tick."""
    by_date = {b[0]: b for b in reference if b[5] and b[5] > 0}
    if len(bars) < 21 or any(b[0] not in by_date or abs(by_date[b[0]][4] - b[4]) > .02
                            for b in bars[-21:]):
        return None
    if sum(b[0] in by_date for b in bars) < len(bars) * .98:
        return None
    result = [b[:5] + [by_date[b[0]][5] if b[0] in by_date else None] for b in bars]
    return None if check_volume_scale(result) else result


INDEX_UNITS = {"000001": "shares", "399001": "shares", "HSI": "HKD"}


def verified_index_bars(meta, bars, source, cached):
    """Match volume by date, close and unit. Never rescale a provider's opaque count."""
    sid = meta["id"]
    unit = INDEX_UNITS[sid]
    saved = cached.get("rows", {}) if cached.get("unit") == unit else {}

    def matched(row):
        mark = saved.get(row[0])
        if isinstance(mark, list) and len(mark) == 2:
            close, volume = map(safe_float, mark)
            if close and volume and volume > 0 and abs(close - row[4]) <= .02:
                return volume
        return None

    aligned = [row[:5] + [matched(row)] for row in bars]
    if "腾讯行情" in source and not check_volume_scale(bars) and bars[-1][5]:
        return bars, "腾讯"
    if index_volumes(bars, aligned):
        return aligned, "腾讯同日核验"
    if sid in ("000001", "399001") and saved:
        try:
            tail = fetch_tencent_fqkline_daily(meta["qt"], recent=40, vol_mult=meta["vol_mult"], timeout=5)
            verified = index_volumes(bars, aligned + tail)
            if verified:
                return verified, "腾讯"
        except Exception as exc:
            print(f"[warn] {sid} recent index volume unavailable: {type(exc).__name__}")
    try:
        reference = fetch_tencent_fqkline_daily(meta["qt"], years=5, vol_mult=meta["vol_mult"])
        verified = index_volumes(bars, reference)
        if verified:
            return verified, "腾讯"
    except Exception as exc:
        print(f"[warn] {sid} index volume unavailable: {type(exc).__name__}", file=sys.stderr)
    # No observation for a new session is different from a session with zero volume.
    return aligned, "腾讯同日核验" if aligned[-1][5] else "待核验"


def index_volume_cache(histories):
    result = {}
    for sid, unit in INDEX_UNITS.items():
        pack = histories.get(sid) or {}
        if pack.get("volume_unit") != unit:
            continue
        rows = {r[0]: [r[4], int(r[5])] for r in pack["bars"] if r[5] and r[5] > 0}
        result[sid] = {"unit": unit, "rows": rows}
    return result


def isolate_volume(symbol):
    bars = symbol.get("bars") or []
    if len(bars) < 11:
        return None
    flag = check_volume_scale(bars)
    if flag:
        symbol["volume_review"] = flag
        bars[-1][5] = None
    return symbol.get("volume_review") if (symbol.get("volume_review") or {}).get("date") == bars[-1][0] else None


def review_volumes(items, histories, source):
    flagged = []
    for item in items:
        flag = isolate_volume(histories.get(item["id"], {}))
        if flag:
            item.update(volume_ratio=None, volume_review=flag)
            flagged.append(item["name"])
    if flagged:
        source.setdefault("missing_fields", []).append("量能待核验 " + "、".join(flagged))
        if source["status"] == "ok":
            source["status"] = "partial"


def _sample_std(vals: List[float]) -> Optional[float]:
    if len(vals) < 2:
        return None
    mean = sum(vals) / len(vals)
    var = sum((x - mean) ** 2 for x in vals) / (len(vals) - 1)
    return math.sqrt(max(0.0, var))


def missing_share_windows(dates, cache, codes, max_days=5):
    """Request only sessions with gaps, newest first, in short calendar ranges."""
    pending = sorted({datetime.strptime(d, "%Y-%m-%d") for d in dates
                      if codes.difference(cache.get(d, {}))}, reverse=True)
    while pending:
        end = start = pending.pop(0)
        while pending and (end - pending[0]).days < max_days:
            start = pending.pop(0)
        yield start, end


def share_coverage(day, cache, received=None, repaired=()):
    """Separate valid responses for any date from dated coverage including cached values."""
    report = {"date": day, "repaired": sorted(repaired)}
    for exchange in ("SSE", "SZSE"):
        codes = {m["code"] for m in CORE_CN_ETFS if m["exchange"] == exchange}
        missing = sorted(codes.difference(cache.get(day, {})))
        report[exchange] = {
            "received": len(codes.intersection(received)) if received is not None else None,
            "covered": len(codes) - len(missing), "total": len(codes), "missing": missing,
        }
    return report


def repair_sse_day(codes, target, cache, origins, pending, *, latest=False):
    missing = set(codes) - cache.get(target, {}).keys()
    if not missing:
        return set()
    try:
        values = fetch_sse_etf_day(missing, target, latest=latest)
    except Exception as exc:
        print(f"[warn] SSE {target} latest={latest} {type(exc).__name__}", file=sys.stderr)
        return set()
    print(f"[shares] SSE {target} latest={latest} filled={len(values)}/{len(missing)}")
    # Only a valid empty dated response can establish a pending publication.
    if not latest and not values:
        pending.update(missing)
    for code, value in values.items():
        cache.setdefault(target, {})[code] = value
        origins.setdefault(target, {})[code] = "上交所 · 基金规模"
        pending.discard(code)
    return set(values)


def fetch_official_etf_shares_history(target_dates: List[str], cache_by_date: Dict[str, Dict[str, float]],
                                      origins, *, stats=None) -> Tuple[Dict[str, Dict[str, float]], str]:
    tracked_sse = {m["code"] for m in CORE_CN_ETFS if m["exchange"] == "SSE"}
    tracked_szse = {m["code"] for m in CORE_CN_ETFS if m["exchange"] == "SZSE"}
    src_tags: List[str] = []

    # Primary for SZSE: official fund.szse.cn per-code API (fast, exact size_date, avoids 30k-row timeout)
    received = set()
    cache_by_date, sz_direct_ok = fetch_szse_direct_etf_shares(
        sorted(tracked_szse), cache_by_date, days_back=170, origins=origins, received=received)
    if sz_direct_ok > 0:
        src_tags.append("深交所官网份额")

    # Use the last closed bar, including on weekends and after midnight.
    target = target_dates[-1] if target_dates else None
    repaired, pending = set(), set()
    if target:
        now = now_bjt()
        delayed = target < now.date().isoformat() or now.hour >= 20
        sse = repair_sse_day(tracked_sse, target, cache_by_date, origins, pending)
        sz = repair_szse_day(tracked_szse, target, cache_by_date, origins, pending=pending,
                             delays=(0, 15, 45) if delayed else (0,))
        latest = repair_sse_day(tracked_sse, target, cache_by_date, origins, pending, latest=True)
        received.update(sse)
        repaired = latest | sz
        received.update(repaired)
        if sse or latest:
            src_tags.append("上交所基金规模")
        if sz:
            src_tags.append(f"深交所单日补采 {len(sz)} 只")

    try:
        import akshare as ak  # type: ignore

        sz_ok = False
        holes = [d for d in target_dates[-65:] if tracked_szse.difference(cache_by_date.get(d, {}))]
        sz_fn = getattr(ak, "fund_scale_daily_szse", None) if holes else None
        if sz_fn is not None:
            sz_params = set(inspect.signature(sz_fn).parameters.keys())
            if "start_date" in sz_params and "end_date" in sz_params:
                # Large exchange responses can be reset mid-transfer. Retry only
                # missing dates, splitting failed or incomplete ranges by day.
                windows = list(missing_share_windows(holes, cache_by_date, tracked_szse))
                for c_start, c_end in windows:
                    if c_start == c_end and not tracked_szse.difference(cache_by_date.get(c_start.date().isoformat(), {})):
                        continue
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
                                        day = str(r[d_col])[:10]
                                        if (day not in holes or not c_start.date().isoformat() <= day <= c_end.date().isoformat()
                                                or code in cache_by_date.get(day, {})):
                                            continue
                                        cache_by_date.setdefault(day, {})[code] = yi
                                        origins.setdefault(day, {})[code] = "深交所 · AKShare"
                                        received.add(code)
                                        sz_ok = True
                    except Exception as exc:
                        print(f"[warn] SZSE {c_start.date()}..{c_end.date()} failed: {exc}", file=sys.stderr)
                    if c_start != c_end:
                        dates = [d for d in holes if c_start.date().isoformat() <= d <= c_end.date().isoformat()]
                        windows.extend(missing_share_windows(dates, cache_by_date, tracked_szse, 1))
            elif "date" in sz_params:
                for d in reversed(holes):
                    try:
                        df_sz = sz_fn(date=d.replace("-", ""))
                        if df_sz is None or df_sz.empty:
                            continue
                        c_col = next((c for c in df_sz.columns if "代码" in str(c)), None)
                        s_col = next((c for c in df_sz.columns if "份额" in str(c)), None)
                        d_col = next((c for c in df_sz.columns if "日期" in str(c) and "成立" not in str(c)), None)
                        if not (c_col and s_col and d_col):
                            continue
                        unit_hint = "亿份" if "亿" in str(s_col) else ("万份" if "万" in str(s_col) else "份")
                        for _, r in df_sz.iterrows():
                            code = str(r[c_col]).strip().zfill(6)
                            if code not in tracked_szse or str(r[d_col])[:10] != d:
                                continue
                            yi, anom = normalize_shares_to_yi(r[s_col], unit_hint=unit_hint)
                            if yi is not None and not anom:
                                if code in cache_by_date.get(d, {}):
                                    continue
                                cache_by_date.setdefault(d, {})[code] = yi
                                origins.setdefault(d, {})[code] = "深交所 · AKShare"
                                received.add(code)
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
                for d in recent:
                    ex = cache_by_date.get(d, {})
                    if tracked_sse.difference(ex).difference(pending if d == target else set()):
                        to_query.append(d)
                for d in reversed(to_query[-45:]):  # cap per-run calls cleanly
                    try:
                        df_ss = sse_fn(date=d.replace("-", ""))
                        if df_ss is None or df_ss.empty:
                            continue
                        c_col = next((c for c in df_ss.columns if "代码" in str(c)), None)
                        s_col = next((c for c in df_ss.columns if "份额" in str(c)), None)
                        if not (c_col and s_col and "统计日期" in df_ss.columns):
                            continue
                        unit_hint = "亿份" if "亿" in str(s_col) else ("万份" if "万" in str(s_col) else "份")
                        for _, r in df_ss.iterrows():
                            code = str(r[c_col]).strip()
                            if str(r["统计日期"])[:10] != d or code in cache_by_date.get(d, {}):
                                continue
                            if code not in tracked_sse:
                                continue
                            yi, anom = normalize_shares_to_yi(r[s_col], unit_hint=unit_hint)
                            if yi is not None and not anom:
                                cache_by_date.setdefault(d, {})[code] = yi
                                origins.setdefault(d, {})[code] = "上交所 · AKShare"
                                received.add(code)
                                sse_ok = True
                    except Exception as exc:
                        print(f"[warn] SSE {d} failed: {exc}", file=sys.stderr)
        if sse_ok:
            src_tags.append("上交所官方份额")
    except Exception as exc:
        print(f"[warn] AKShare share sync failed: {exc}", file=sys.stderr)

    for code in sorted(tracked_szse):
        missing = [d for d in target_dates[-65:] if code not in cache_by_date.get(d, {})]
        print(f"[coverage] SZSE {code} missing={len(missing)} latest_gap={missing[-1:]}")
    if stats is not None:
        stats.update(share_coverage(target, cache_by_date, received, repaired))
        stats["pending"] = sorted(pending.difference(cache_by_date.get(target, {})))
        print(f"[shares] {stats}")
    # Undated snapshots cannot establish daily changes. Keep gaps explicit.
    return cache_by_date, " + ".join(src_tags)


def disclosure_state(stats, at):
    """Only classify confirmed empty reports as pending, until the next morning."""
    gaps = {code for key in ("SSE", "SZSE") for code in stats[key]["missing"]}
    if not gaps:
        return "complete"
    if not stats.get("date") or gaps != set(stats.get("pending", [])):
        return "missing"
    deadline = datetime.fromisoformat(stats["date"] + "T09:30:00+08:00") + timedelta(days=1)
    return "pending" if at < deadline else "missing"


def crosscheck_etf_close(meta, primary, source, through):
    """One independent same-day reference. Never shop for a match after a conflict."""
    code, qt = meta["code"], meta["qt"]
    secid = ("1." if meta["exchange"] == "SSE" else "0.") + code
    candidates = [
        ("腾讯日线", lambda: fetch_tencent_fqkline_daily(qt, years=1, vol_mult=100, timeout=5)),
        ("东方财富日线", lambda: fetch_eastmoney_daily(secid, years=1, timeout=5)),
        ("新浪日线", lambda: fetch_sina_etf_closes(qt, timeout=5)),
    ]
    provider = quality.quote_provider(source)
    check = quality.compare_close(primary, source, [])
    if not provider or primary[0] > through:
        return check
    for label, fetch in candidates:
        if provider == quality.quote_provider(label):
            continue
        try:
            rows = traded_etf_bars([r for r in fetch() if r[0] <= through])
        except Exception as exc:
            print(f"[warn] {code} {label} unavailable: {type(exc).__name__}", file=sys.stderr)
            continue
        if not rows:
            continue
        result = quality.compare_close(primary, source, rows, label)
        if result["state"] != "different_day":
            return result
        if result["ref_day"] > check.get("ref_day", ""):
            check = result
    return check


def fetch_cn_etfs_live(
    shares_cache: Dict[str, Dict[str, float]],
    nav_cache: Optional[Dict[str, Dict[str, float]]] = None,
    *, cache_only=False, collected_at=None, previous_flow=None, recovery=None, close_pairs=None,
) -> Tuple[List[Dict[str, Any]], Dict[str, Any], Dict[str, float], Dict[str, Dict[str, Any]]]:
    fetched_at = now_bjt_iso()
    nav_cache = nav_cache if nav_cache is not None else {}
    per_symbol_ohlcv: Dict[str, Dict[str, Any]] = {}
    price_by_code_date: Dict[str, Dict[str, float]] = {}
    bars_by_code: Dict[str, List[List[Any]]] = {}
    source_by_code: Dict[str, str] = {}
    fallback_sources: Dict[str, int] = {}
    cached_stale_codes: List[str] = []
    all_cn_dates: set[str] = set()
    latest_bar_date: Optional[str] = None
    audits = {}
    share_doc = load_json(SHARES_CACHE_PATH) or {}
    origins = share_doc.get("origins", {})
    if recovery and not cache_only:
        recovery.import_repairs(share_doc)
    checks = {}
    through = closed_through("CN", "", collected_at or now_bjt())
    delayed = []

    for meta in CORE_CN_ETFS:
        code = meta["code"]
        mkt_id = "1" if meta["exchange"] == "SSE" else "0"
        if cache_only:
            cached = load_json(HIST_DIR / f"{code}.json") or {}
            ohlcv_rows = cached.get("bars", [])
            src_label = cached.get("data_source", "本地缓存")
            used_fb = is_cached = False
        else:
            ohlcv_rows, src_label, used_fb, is_cached = fetch_daily_bars_with_fallback(
                symbol_id=code, yf_symbol=meta["yf"], has_volume=True,
                qt_kline=meta.get("qt"), vol_mult=100.0, em_secid=f"{mkt_id}.{code}", hist_dir=HIST_DIR,
                closed_through=through, require_traded_close=True, recovery=recovery,
                confirmed_sessions=sorted(d for d, row in shares_cache.items() if code in row)[-120:])
        if not ohlcv_rows or len(ohlcv_rows) < 2:
            continue
        if cache_only:
            check = cached.get("price_check") or {"state": "unchecked"}
        else:
            pair = (close_pairs or {}).get(code)
            settled = with_settled_close(ohlcv_rows, pair) if pair and pair[1][0] == through else None
            if settled:
                ohlcv_rows, src_label, used_fb, is_cached = settled, "新浪收盘快照", True, False
                check = quality.compare_close(settled[-1], src_label, [pair[2]], "腾讯收盘快照")
            elif pair and ohlcv_rows[-1][0] == pair[1][0] == through and not is_cached:
                # A disagreeing daily candle must not be silently confirmed by a third feed.
                ref, label = (pair[1], "新浪收盘快照") if quality.quote_provider(src_label) != "新浪" else (pair[2], "腾讯收盘快照")
                check = quality.compare_close(ohlcv_rows[-1], src_label, [ref], label)
                check["state"] = "conflict"
            else:
                check = crosscheck_etf_close(meta, ohlcv_rows[-1], src_label, through)
            if check["state"] in ("conflict", "invalid"):
                cached = load_json(HIST_DIR / f"{code}.json") or {}
                eligible = traded_etf_bars([b for b in cached.get("bars", []) if b[0] <= through])
                if len(eligible) < 2:
                    raise ValueError(f"{code} conflict without prior history")
                ohlcv_rows = eligible
                src_label, is_cached = "上次发布缓存（新报价待核验）", True
            if ohlcv_rows[-1][0] < through:
                delayed.append(code)
        if not cache_only and is_cached:
            cached = load_json(HIST_DIR / f"{code}.json") or {}
        checks[code] = check
        bars_by_code[code] = ohlcv_rows
        source_by_code[code] = src_label
        if is_cached:
            cached_stale_codes.append(code)
        elif used_fb:
            fallback_sources[src_label] = fallback_sources.get(src_label, 0) + 1
        pmap: Dict[str, float] = {}
        for b in ohlcv_rows:
            pmap[b[0]] = float(b[4])
            all_cn_dates.add(b[0])
        price_by_code_date[code] = pmap
        per_symbol_ohlcv[code] = {
            "symbol": code,
            "price_check": check,
            "volume_review": cached.get("volume_review") if cache_only or is_cached else None,
            "yf": meta["yf"],
            "name": meta["name"],
            "currency": "CNY",
            "data_source": src_label,
            "fields": ["date", "open", "high", "low", "close", "volume"],
            "bars": ohlcv_rows,
        }
        isolate_volume(per_symbol_ohlcv[code])
        if latest_bar_date is None or ohlcv_rows[-1][0] > latest_bar_date:
            latest_bar_date = ohlcv_rows[-1][0]

    share_src = "历史份额缓存"
    share_stats = {}
    if not cache_only:
        shares_cache, share_src = fetch_official_etf_shares_history(
            sorted(all_cn_dates), shares_cache, origins, stats=share_stats)
        if recovery:
            recovery.repair_shares(CORE_CN_ETFS, price_by_code_date, shares_cache, origins)
        save_shares_cache(shares_cache, origins)
    if not share_stats:
        share_stats = share_coverage(latest_bar_date, shares_cache)

    # A4: Sync official unit NAV (DWJZ) history to eliminate secondary-market premium distortion
    share_dates = sorted(shares_cache.keys())
    oldest_needed_by_code: Dict[str, str] = {}
    for meta in CORE_CN_ETFS:
        c = meta["code"]
        first_d = next((d for d in share_dates if c in shares_cache[d]), None)
        if first_d:
            oldest_needed_by_code[c] = first_d
    nav_fetched_codes = 0
    nav_origins = (load_json(NAV_CACHE_PATH) or {}).get("origins", {})
    if not cache_only:
        nav_codes = sorted({m["code"] for m in CORE_CN_ETFS} | {q["id"] for q in QDII_CODES})
        nav_cache, nav_fetched_codes = fetch_eastmoney_etf_nav_history(
            nav_codes, nav_cache, oldest_needed_by_code=oldest_needed_by_code, recovery=recovery,
            through=through, origins=nav_origins)
        if recovery:
            recovery.repair_nav(nav_cache, nav_origins)
            recovery.nav_origins = nav_origins
        if nav_fetched_codes > 0 or (recovery and recovery.counts["nav"]):
            save_nav_cache(nav_cache, nav_origins)

    nav_by_code: Dict[str, Dict[str, float]] = {}
    for d in sorted(nav_cache.keys()):
        for c, v in nav_cache[d].items():
            fv = safe_float(v)
            if fv is not None and fv > 0:
                nav_by_code.setdefault(c, {})[d] = round(fv, 4)

    # A provider can jump from T-2 to T. Keep confirmed trading dates in the
    # flow calendar even when every price feed skips the intervening session.
    tracked = {m["code"] for m in CORE_CN_ETFS}
    all_cn_dates.update(d for d, row in shares_cache.items() if latest_bar_date and
                        d <= latest_bar_date and len(tracked.intersection(row)) * 2 >= len(tracked))
    sessions = sorted(all_cn_dates)
    prior = dict(zip(sessions[1:], sessions))
    # Use one reporting date for every ETF. A minority of early reporters
    # cannot silently change the date of the aggregate.
    anchor = flow_day(sessions, shares_cache, tracked, previous_flow)
    coverage = {d: len(tracked.intersection(shares_cache.get(d, {}))) for d in sessions[-4:]}
    print(f"[flow] prior={previous_flow} price={latest_bar_date} anchor={anchor} coverage={coverage}")
    daily_basket = {d: [] for d in sessions[-260:]}
    per_code_latest: Dict[str, Dict[str, Any]] = {}
    nav_used_latest = 0

    for code in [m["code"] for m in CORE_CN_ETFS]:
        c_dates = [d for d in share_dates if code in shares_cache[d] and d in all_cn_dates]
        c_nav_map = nav_by_code.get(code, {})
        c_close_map = price_by_code_date.get(code, {})
        if not c_dates:
            audits[code] = quality.flow_audit(code, sessions, anchor, shares_cache, c_nav_map, c_close_map,
                                              [], resolve_etf_valuation_price, origins)
            per_code_latest[code] = {
                "shares_yi": None, "shares_as_of": None, "shares_stale": False, "shares_age_days": None,
                "shares_frozen_days": 0, "share_diff_yi": None, "net_flow_yi": None, "net_flow_method": None,
                "anomaly": None, "windows": compute_etf_multi_window_flows([]),
            }
            continue

        code_daily_flows: List[Tuple[str, float]] = []
        flow_series_for_file = []
        reviewed = []
        for i in range(1, len(c_dates)):
            d_cur, d_prev = c_dates[i], c_dates[i - 1]
            gap = days_between_dates(d_prev, d_cur)
            if prior.get(d_cur) != d_prev or gap is None or gap <= 0 or gap > MAX_ADJACENT_SHARE_GAP_DAYS:
                continue  # Never treat a multi-week/month cache gap as a 1-day flow
            s_cur, s_prev = shares_cache[d_cur][code], shares_cache[d_prev][code]
            diff = round(s_cur - s_prev, 3)
            if check_anomaly(share_change_pct=(diff / s_prev) * 100.0 if s_prev > 0 else 0.0):
                evidence = reviewed_change(code, d_prev, d_cur, s_prev, s_cur)
                if not evidence:
                    continue
                if d_cur <= anchor:
                    reviewed.append(evidence)
            val_px, _ = resolve_etf_valuation_price(d_cur, c_nav_map, c_close_map)
            if val_px:
                fl = round(diff * val_px, 2)
                code_daily_flows.append((d_cur, fl))
                flow_series_for_file.append([d_cur, round(s_cur, 2), fl])
                if code in BROAD_CODES and d_cur in daily_basket:
                    daily_basket[d_cur].append(fl)

        if code in per_symbol_ohlcv:
            dated = {row[0]: row for row in flow_series_for_file}
            per_symbol_ohlcv[code]["etf_flows"] = [
                dated.get(d, [d, shares_cache.get(d, {}).get(code), None])
                for d in [day for day in sessions if day <= anchor][-122:]]

        audits[code] = quality.flow_audit(code, sessions, anchor, shares_cache, c_nav_map, c_close_map,
                                          code_daily_flows, resolve_etf_valuation_price, origins)
        audits[code]["reviewed_changes"] = reviewed
        if audits[code]["valuation_kind"] == "nav":
            used = audits[code]["valuation_date"]
            audits[code]["valuation_source"] = nav_origins.get(used, {}).get(code, "东方财富")
        stopped = audits[code]["interrupted"]
        if stopped:
            prev_d = prior.get(stopped)
            v0 = shares_cache.get(prev_d, {}).get(code)
            v1 = shares_cache.get(stopped, {}).get(code)
            if v0 and v1:
                change = 100 * round(v1 - v0, 3) / v0
                reason = check_anomaly(share_change_pct=change)
                if reason and not reviewed_change(code, prev_d, stopped, v0, v1):
                    audits[code]["stop_detail"] = f"{reason}，{v0} → {v1} 亿份，待核验"
                elif (days_between_dates(prev_d, stopped) or 0) > MAX_ADJACENT_SHARE_GAP_DAYS:
                    audits[code]["stop_detail"] = "相邻记录日期间隔过长"
                else:
                    audits[code]["stop_detail"] = "缺可用估值"
            else:
                audits[code]["stop_detail"] = "缺相邻交易日份额"
        d_last = c_dates[-1]
        age = days_between_dates(d_last, latest_bar_date)
        tail = contiguous_flows(code_daily_flows, sessions, anchor)
        windows = compute_etf_multi_window_flows(tail)
        diff = method = anomaly = None
        prev = prior.get(anchor)
        if anchor in c_dates and prev in c_dates:
            before = shares_cache[prev][code]
            raw = round(shares_cache[anchor][code] - before, 3)
            anomaly = check_anomaly(share_change_pct=raw / before * 100 if before else 0)
            if anomaly and reviewed_change(code, prev, anchor, before, shares_cache[anchor][code]):
                anomaly = None
            if tail:
                diff = raw
                _, method = resolve_etf_valuation_price(anchor, c_nav_map, c_close_map)
                nav_used_latest += int(audits[code]["valuation_kind"] == "nav")
        per_code_latest[code] = {
            "shares_yi": shares_cache[d_last][code], "shares_as_of": d_last,
            "shares_stale": age is not None and age > MAX_SHARE_STALE_DAYS,
            "shares_age_days": age, "shares_frozen_days": compute_shares_frozen_days(
                [shares_cache[d][code] for d in c_dates if d <= anchor][-len(tail)-1:]),
            "share_diff_yi": diff, "net_flow_yi": windows["d1"], "net_flow_method": method,
            "anomaly": anomaly, "windows": windows, "valid_sessions": len(tail),
        }

    daily_agg_flow = {d: round(sum(v), 2) if len(v) == len(BROAD_CODES) else None
                      for d, v in daily_basket.items()}
    results: List[Dict[str, Any]] = []
    missing_shares, stale_shares, missing_flows = [], [], []

    for meta in CORE_CN_ETFS:
        code = meta["code"]
        bars = bars_by_code.get(code)
        if not bars or len(bars) < 2:
            continue
        last_b, prev_b = bars[-1], bars[-2]
        bar_date = last_b[0]
        price, prev_close = round(float(last_b[4]), 3), round(float(prev_b[4]), 3)
        open_px, high_px, low_px = round(float(last_b[1]), 3), round(float(last_b[2]), 3), round(float(last_b[3]), 3)
        change_pct = round(((price - prev_close) / prev_close) * 100.0, 2) if prev_close > 0 else None
        amp_pct = round(((high_px - low_px) / prev_close) * 100.0, 2) if prev_close > 0 else None

        turns = [(float(b[5] or 0) * float(b[4])) / 1e8 for b in bars[-25:]]
        turn_yi = round(turns[-1], 2) if last_b[5] is not None else None
        prev20 = [t for t in turns[-21:-1] if t > 0]
        avg20_val = (sum(prev20) / len(prev20)) if len(prev20) >= 5 else 0.0
        avg20_yi = round(avg20_val, 2) if avg20_val > 0 else None
        vol_ratio = round(turn_yi / avg20_yi, 2) if avg20_yi and turn_yi is not None else None

        closes_21 = [float(b[4]) for b in bars[-21:]]
        rets20 = [((closes_21[i] - closes_21[i - 1]) / closes_21[i - 1]) * 100.0 for i in range(1, len(closes_21)) if closes_21[i - 1] > 0]
        std20_raw = _sample_std(rets20) if len(rets20) >= 10 else None
        std20 = round(std20_raw, 2) if std20_raw is not None else None
        z_score = round(change_pct / std20, 2) if (change_pct is not None and std20 and std20 > 0) else None

        c52 = [float(b[4]) for b in bars[-252:]]
        h52, l52 = round(max(c52), 3), round(min(c52), 3)
        dd52 = round(((price - h52) / h52) * 100.0, 2) if h52 > 0 else None
        pct52 = round(((price - l52) / (h52 - l52)) * 100.0, 1) if h52 > l52 else None

        c_nav_map = nav_by_code.get(code, {})
        nav_as_of = max(c_nav_map.keys()) if c_nav_map else None
        nav_val = c_nav_map.get(nav_as_of) if nav_as_of else None
        premium_pct = round(((price - nav_val) / nav_val) * 100.0, 2) if (nav_as_of == bar_date and nav_val and nav_val > 0) else None

        sh_info = per_code_latest[code]
        if sh_info["shares_yi"] is None:
            missing_shares.append(code)
        elif sh_info.get("shares_stale"):
            stale_shares.append(f"{code}({sh_info['shares_as_of'][5:]})")
        if sh_info["net_flow_yi"] is None:
            missing_flows.append(code)

        anomaly = check_anomaly(change_pct=change_pct) or sh_info["anomaly"]
        # Score at the flow session even if the quote already advanced.
        scored = [b for b in bars if b[0] <= anchor]
        score_ratio = score_change = None
        if len(scored) >= 21 and scored[-1][0] == anchor and scored[-2][0] == prior.get(anchor):
            values = [b[4] * b[5] for b in scored[-21:] if b[5] and b[5] > 0]
            if len(values) == 21 and scored[-2][4] > 0:
                score_ratio = round(20 * values[-1] / sum(values[:-1]), 2)
                score_change = round((scored[-1][4] / scored[-2][4] - 1) * 100, 2)
        score, sig, sig_lvl = compute_three_factor(
            score_ratio, sh_info["net_flow_yi"], score_change,
            anomaly=sh_info["anomaly"] or check_anomaly(change_pct=score_change))

        w = sh_info["windows"]
        method_str = sh_info.get("net_flow_method")
        if anchor == bar_date and method_str and premium_pct is not None and abs(premium_pct) >= 3.0:
            method_str = f"{method_str} · 折溢价 {premium_pct:+.2f}%"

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
                "nav": nav_val,
                "nav_as_of": nav_as_of,
                "premium_pct": premium_pct,
                "shares_yi": round(sh_info["shares_yi"], 2) if sh_info["shares_yi"] is not None else None,
                "shares_as_of": sh_info["shares_as_of"],
                "shares_stale": bool(sh_info.get("shares_stale")),
                "shares_age_days": sh_info.get("shares_age_days"),
                "shares_frozen_days": int(sh_info.get("shares_frozen_days") or 0),
                "flow_shares_yi": shares_cache.get(anchor, {}).get(code),
                "share_diff_yi": sh_info["share_diff_yi"],
                "flow_as_of": anchor,
                "flow_audit": audits[code],
                "price_check": checks[code],
                "valid_sessions": sh_info.get("valid_sessions", 0),
                "is_broad": code in BROAD_CODES,
                "volume_review": per_symbol_ohlcv[code].get("volume_review"),
                "net_flow_yi": sh_info["net_flow_yi"],
                "flow_5d_yi": w["d5"],
                "flow_10d_yi": w["d10"],
                "flow_20d_yi": w["d20"],
                "flow_60d_yi": w["d60"],
                "flow_streak": w["streak"],
                "net_flow_method": method_str if sh_info["net_flow_yi"] is not None else None,
                "data_source": source_by_code.get(code, "Yahoo Finance"),
                "three_factor_score": score,
                "signal": sig,
                "signal_level": sig_lvl,
                "anomaly": anomaly,
                "sparkline": [round(float(b[4]), 3) for b in bars[-20:]],
            }
        )

    missing_fields = []
    blocked = [r["code"] for r in results if r["price_check"]["state"] in ("conflict", "invalid")]
    matched = sum(c["state"] == "matched" for c in checks.values())
    print(f"[closes] ETF matched={matched}/{len(checks)} blocked={blocked}")
    if blocked:
        missing_fields.append("报价冲突，沿用上次发布 " + "、".join(blocked))
    review = [r["code"] for r in results if r["volume_review"]]
    if review:
        missing_fields.append("量能待核验 " + "、".join(review))
    omitted = sorted(tracked.difference(bars_by_code))
    if delayed:
        missing_fields.append(f"日线延迟 {len(delayed)} 只，目标日 {through}")
    disclosure = disclosure_state(share_stats, collected_at or now_bjt())
    waiting = set(share_stats.get("pending", [])) if disclosure == "pending" else set()
    if waiting:
        missing_fields.append(f"份额披露未齐，{latest_bar_date} 待披露 {len(waiting)} 只")
    elif anchor < latest_bar_date:
        missing_fields.append(f"目标日份额缺失，申赎截至 {anchor}")
    if omitted:
        missing_fields.append("行情缺失 " + "、".join(omitted))
    if not results:
        status, missing_fields = "missing", ["全部A股ETF"]
    else:
        if cached_stale_codes:
            missing_fields.append(f"行情缓存降级({len(cached_stale_codes)}只: {','.join(cached_stale_codes[:4])})")
        if missing_shares:
            missing_fields.append(f"份额缺失({len(missing_shares)}/{len(results)}只)")
        if stale_shares:
            missing_fields.append(f"份额过期({len(stale_shares)}/{len(results)}只: {','.join(stale_shares[:4])})")
        short = [r["code"] for r in results if 0 < r["valid_sessions"] < 60]
        if short:
            missing_fields.append(f"连续不足60日 {','.join(short)}")
        unresolved = [c for c in missing_flows if anchor != latest_bar_date or c not in waiting]
        if unresolved:
            missing_fields.append(f"{anchor} 缺连续份额或估值 {','.join(unresolved)}")
        status = (
            "degraded" if len(missing_flows) == len(results)
            else ("partial" if missing_fields
                  else ("fallback" if fallback_sources
                        else ("stale" if is_stale_date(latest_bar_date) else "ok")))
        )

    src_parts = ["行情 " + " / ".join(sorted(set(source_by_code.values())))]
    if share_src:
        src_parts.append(share_src)
    else:
        src_parts.append("历史份额缓存" if shares_cache else "份额暂缺")
    if nav_fetched_codes > 0 or nav_used_latest > 0:
        provider = "东方财富 / 新浪基金" if not cache_only and any(nav_origins.values()) else "东方财富"
        src_parts.append(f"{provider}净值NAV({nav_used_latest}/{len(results)}只净申赎生效)")

    return (
        results,
        {"name": " + ".join(src_parts), "status": status, "missing_fields": missing_fields,
         "as_of": latest_bar_date, "share_coverage": share_stats, "flow_as_of": anchor,
         "disclosure_state": disclosure,
         "target_flow_count": len(results)-len(missing_flows) if anchor == latest_bar_date else 0,
         "flow_count": len(results)-len(missing_flows), "flow_total": len(tracked), "fetched_at": fetched_at},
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


def fetch_global_markets_live(
    prefetched_ohlcv: Optional[Dict[str, Dict[str, Any]]] = None,
    *, collected_at=None, recovery=None, close_pairs=None,
) -> Tuple[List[Dict[str, Any]], Dict[str, Any], Dict[str, Dict[str, Optional[float]]], Dict[str, Dict[str, Any]]]:
    fetched_at = now_bjt_iso()
    prefetched_ohlcv = prefetched_ohlcv or {}
    items, daily_hist, per_symbol_ohlcv = [], {}, {}
    latest_by_market: Dict[str, str] = {}
    missing_syms: List[str] = []
    cached_stale_syms: List[str] = []
    fallback_sources: Dict[str, int] = {}
    index_cache = load_json(INDEX_CACHE_PATH) or {}
    from engines import hk_quotes
    from ohlcv_providers import fetch_tencent_fqkline_daily

    official = {}
    index_supplements, missing_volume = [], []
    delayed = []
    collected_at = collected_at or now_bjt()

    for meta in load_effective_global_tickers():
        sym, sid = meta["symbol"], meta["id"]
        through = closed_through(meta["market"], sid, collected_at)
        pre = prefetched_ohlcv.get(sid)
        if pre and isinstance(pre.get("bars"), list) and len(pre["bars"]) >= 2:
            bars = pre["bars"]
            src_label = str(pre.get("data_source") or "Yahoo Finance")
            used_fb = src_label != "Yahoo Finance"
            is_cached = "缓存" in src_label
        else:
            bars, src_label, used_fb, is_cached = fetch_daily_bars_with_fallback(
                symbol_id=sid,
                yf_symbol=sym,
                has_volume=bool(meta.get("has_volume")),
                qt_kline=meta.get("qt_kline"),
                vol_mult=float(meta.get("vol_mult") or 1.0),
                fred_id=meta.get("fred_id"),
                em_secid=meta.get("em_secid"),
                hist_dir=HIST_DIR,
                closed_through=through, recovery=recovery,
                recent_market=meta["market"] if sid.isdigit() and meta["market"] in ("CN", "HK") else None,
                require_traded_close=bool(meta.get("has_volume")) and sid not in {"000001", "399001", "HSI"},
            )

        if not bars or len(bars) < 2:
            missing_syms.append(sid)
            continue

        pair = (close_pairs or {}).get(sid)
        if pair and not pre and pair[1][0] == through:
            exact = with_settled_close(bars, pair)
            if exact:
                bars, src_label, used_fb, is_cached = exact, "新浪、腾讯收盘快照", True, False

        if recovery is not None and sid in hk_quotes.NAMES and (is_cached or bars[-1][0] < through):
            checked = None
            try:
                if through not in official:
                    official[through] = {}
                    official[through] = hk_quotes.fetch(through)
                checked = hk_quotes.confirm(sid, through, bars, official[through].get(sid),
                                            fetch_tencent_fqkline_daily)
            except Exception as exc:
                print(f"[warn] HKEX {through} {sid}: {type(exc).__name__}")
            recovery.probes[hk_quotes.SOURCE, sid] = "ok" if checked else "failed"
            if checked:
                bars, src_label, used_fb, is_cached = checked, hk_quotes.SOURCE, True, False
            elif not official.get(through, {}).get(sid) and bars[-1][0] < through:
                # Never overrule a conflicting quote from the exchange.
                try:
                    checked = hk_quotes.supplement(sid, through, bars)
                except Exception as exc:
                    print(f"[warn] HK daily {through} {sid}: {type(exc).__name__}")
                recovery.probes[hk_quotes.DAILY, sid] = "ok" if checked else "failed"
                if checked:
                    bars, src_label, used_fb, is_cached = checked, hk_quotes.DAILY, True, False
                    print(f"[close] {sid} expected={through} actual={bars[-1][0]} provider={src_label}")

        volume_unit = "shares" if meta.get("has_volume") else None
        if sid in INDEX_UNITS:
            bars, provider = verified_index_bars(meta, bars, src_label, index_cache.get(sid) or {})
            volume_unit = INDEX_UNITS[sid]
            metric = "成交额" if volume_unit == "HKD" else "成交量"
            src_label += f" + {metric}（{provider}）"
            if bars[-1][5]:
                index_supplements.append(sid)
            else:
                missing_volume.append(sid)

        if is_cached:
            cached_stale_syms.append(sid)
        elif used_fb and not pre:
            fallback_sources[src_label] = fallback_sources.get(src_label, 0) + 1

        last_b, prev_b = bars[-1], bars[-2]
        bar_date = last_b[0]
        mkt = meta["market"]
        if sid in OVERNIGHT:
            print(f"[close] {sid} expected={through} actual={bar_date} provider={src_label}")
        if bar_date < through:
            delayed.append(sid)
        if mkt not in latest_by_market or bar_date > latest_by_market[mkt]:
            latest_by_market[mkt] = bar_date

        price, prev_c = float(last_b[4]), float(prev_b[4])
        dec = 3 if price < 20 or (mkt == "CN" and sid.startswith(("51","15"))) else 2
        p_r, pr_r = round(price, dec), round(prev_c, dec)
        o_r, h_r, l_r = round(float(last_b[1]), dec), round(float(last_b[2]), dec), round(float(last_b[3]), dec)
        chg = round(((price - prev_c) / prev_c) * 100.0, 2) if prev_c > 0 else None
        amp = round(((h_r - l_r) / prev_c) * 100.0, 2) if prev_c > 0 else None

        c52 = [float(b[4]) for b in bars[-252:]]
        h52, l52 = round(max(c52), dec), round(min(c52), dec)
        dd52 = round(((price - h52) / h52) * 100.0, 2) if h52 > 0 else None
        pct52 = round(((price - l52) / (h52 - l52)) * 100.0, 1) if h52 > l52 else None

        closes_21 = [float(b[4]) for b in bars[-21:]]
        rets20 = [((closes_21[i] - closes_21[i - 1]) / closes_21[i - 1]) * 100.0 for i in range(1, len(closes_21)) if closes_21[i - 1] > 0]
        std20_raw = _sample_std(rets20) if len(rets20) >= 10 else None
        std20 = round(std20_raw, 2) if std20_raw is not None else None
        z_score = round(chg / std20, 2) if (chg is not None and std20 and std20 > 0) else None

        vol_ratio = None
        if meta.get("has_volume") and len(bars) >= 21:
            last_v = float(bars[-1][5] or 0)
            prev20v = [float(b[5]) for b in bars[-21:-1] if (b[5] or 0) > 0]
            if last_v > 0 and len(prev20v) >= 5:
                vol_ratio = round(last_v / (sum(prev20v) / len(prev20v)), 2)

        anomaly = check_anomaly(change_pct=chg) if sid != "VIX" else None
        st_lbl, st_lvl, st_desc = build_market_state(dd52, pct52, anomaly=anomaly)
        items.append(
            {
                "id": sid, "symbol": sym, "qt": meta["qt"], "name": meta["name"], "region": meta["region"], "market": mkt,
                "tracked_index": meta["tracked_index"], "as_of": bar_date, "price": p_r, "prev_close": pr_r, "open": o_r, "high": h_r, "low": l_r,
                "expected_close": through,
                "amplitude_pct": amp, "change_pct": chg, "z_score_20d": z_score, "high_52w": h52, "low_52w": l52,
                "drawdown_52w_pct": dd52, "percentile_52w": pct52, "volume_ratio": vol_ratio, "volume_unit": volume_unit,
                "data_source": src_label, "is_custom": bool(meta.get("is_custom")), "state_label": st_lbl, "state_level": st_lvl, "state_desc": st_desc, "anomaly": anomaly,
                "sparkline": [round(float(b[4]), dec) for b in bars[-20:]],
            }
        )
        if meta.get("history_key"):
            hk = meta["history_key"]
            for b in bars:
                daily_hist.setdefault(b[0], {})[hk] = round(float(b[4]), dec)
        if not pre:
            per_symbol_ohlcv[sid] = {
                "symbol": sid, "yf": sym, "name": meta["name"], "region": meta["region"],
                "data_source": src_label, "volume_unit": volume_unit,
                "fields": ["date", "open", "high", "low", "close", "volume"], "bars": bars,
            }

    latest_date = max(latest_by_market.values(), default=None)
    missing_fields: List[str] = []
    if missing_syms:
        missing_fields.append(f"缺失标的({','.join(missing_syms)})")
    if delayed:
        missing_fields.append("日线延迟 " + "、".join(delayed))
    if missing_volume:
        missing_fields.append("指数成交数据待核验 " + "、".join(missing_volume))
    if cached_stale_syms:
        missing_fields.append(f"缓存降级({','.join(cached_stale_syms)})")
    status = (
        "missing" if not items
        else ("partial" if missing_fields
              else ("fallback" if fallback_sources
                    else ("stale" if is_stale_date(latest_date) else "ok")))
    )
    src_name = "Yahoo Finance (5Y 日线与收盘快照)"
    if index_supplements:
        src_name += " + 腾讯指数成交数据(" + ",".join(index_supplements) + ")"
    if fallback_sources:
        src_name += " + 备用源(" + "/".join(f"{k}:{v}" for k, v in fallback_sources.items()) + ")"
    return items, {"name": src_name, "status": status, "missing_fields": missing_fields, "as_of": latest_date, "as_of_by_market": latest_by_market, "fetched_at": fetched_at}, daily_hist, per_symbol_ohlcv


def compute_global_health(sources: Dict[str, Dict[str, Any]]) -> Tuple[str, str, List[str]]:
    labels = {
        "cn_etf": "A股ETF资金流",
        "bonds": "中美国债收益率",
        "global": "全球市场行情",
        "southbound": "港股通南向",
        "macro": "全球宏观流动性",
        "cot": "CFTC期货持仓",
        "institutions": "SEC 13F 顶级机构持仓",
    }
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
            if miss:
                degraded.append(f"{title}（{'、'.join(miss)}）")
            elif st == "fallback":
                degraded.append(f"{title}（已用备用源）")
            else:
                degraded.append(f"{title}({st})")
    if worst == "ok":
        return "ok", "全部核心模块字段完整且同步正常", []
    cn = sources.get("cn_etf", {})
    if (cn.get("disclosure_state") == "pending" and cn.get("status") == "partial"
            and len(cn.get("missing_fields", [])) == 1 and cn["missing_fields"][0].startswith("份额披露未齐")
            and all(s["status"] in ("ok", "fallback") and not s.get("missing_fields")
                    for key, s in sources.items() if key != "cn_etf")):
        text = f"{cn['as_of']} 份额待披露，当日申赎可计算 {cn['target_flow_count']}/{cn['flow_total']} 只。"
        if cn["flow_as_of"] != cn["as_of"]:
            text += f"当前展示 {cn['flow_as_of']} 的申赎数据。"
        return "degraded", text, degraded
    if worst == "fallback" and all(s.get("status") in ("ok", "fallback") and not s.get("missing_fields")
                                  for s in sources.values()):
        names = [labels[k] for k, s in sources.items() if s["status"] == "fallback"]
        return "degraded", "、".join(names) + "使用备用来源。可在数据健康中心核对日期与收盘价。", names
    if (worst == "fallback"
            and all((k == "macro" and s.get("status") == "stale")
                    or (s.get("status") in ("ok", "fallback") and not s.get("missing_fields"))
                    for k, s in sources.items())):
        fb_names = [labels[k] for k, s in sources.items() if s.get("status") == "fallback"]
        macro_miss = "、".join((sources.get("macro") or {}).get("missing_fields") or ["沿用缓存"])
        return "degraded", f"{'、'.join(fb_names)}使用备用来源，全球宏观流动性{macro_miss}（核心收盘与申赎完整）。", degraded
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
        if e.get("flow_shares_yi") and e.get("share_diff_yi") is not None:
            pct_sh = (float(e["share_diff_yi"]) / max(0.01, float(e["flow_shares_yi"]) - float(e["share_diff_yi"]))) * 100.0
            if abs(pct_sh) >= 5.0:
                rs.append(f"{e.get('flow_as_of', '')} 份额变动 {pct_sh:+.1f}%")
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
    eq_etfs = [e for e in cn_etfs if (e.get("code") or e.get("id")) in BROAD_CODES]
    flows = [float(e["net_flow_yi"]) for e in eq_etfs if e.get("net_flow_yi") is not None]
    if flows:
        tot = sum(flows)
        first_valid = next(e for e in eq_etfs if e.get("net_flow_yi") is not None)
        date = first_valid.get("flow_as_of", "")
        if len(flows) == len(BROAD_CODES) and all(e.get("flow_as_of") == date for e in eq_etfs):
            facts.append(f"{date} A 股宽基 ETF 净申赎估算 {tot:+.2f} 亿元，覆盖 {len(flows)} 只。")
        else:
            facts.append(f"{date} 宽基仅覆盖 {len(flows)}/{len(BROAD_CODES)} 只，暂停合计。")
    sp = bonds.get("spreads") or {}
    us10 = next((x["yield"] for x in bonds.get("us_curve", []) if x["tenor"] == "10Y"), None)
    cn10 = next((x["yield"] for x in bonds.get("cn_curve", []) if x["tenor"] == "10Y"), None)
    if us10 is not None and cn10 is not None:
        uc_str = f"{sp['us_cn_10y_bp']:+d} bp" if sp.get("us_cn_10y_bp") is not None else "—"
        sl_str = f"{sp['us_10y_2y_bp']:+d} bp" if sp.get("us_10y_2y_bp") is not None else "—"
        cn_date = next((p.get("as_of", "") for p in bonds.get("cn_curve", []) if p["tenor"] == "10Y"), "")
        us_date = next((p.get("as_of", "") for p in bonds.get("us_curve", []) if p["tenor"] == "10Y"), "")
        facts.append(f"中债 10Y {cn10:.3f}%（{cn_date}），美债 10Y {us10:.3f}%（{us_date}），同日利差 {uc_str}（{sp.get('spread_date') or '无共同日期'}），美债 10Y−2Y 利差 {sl_str}。")
    if southbound and southbound.get("net_buy_yi_hkd") is not None:
        facts.append(f"港股通南向资金（{southbound['as_of']}）当日净买额 {southbound['net_buy_yi_hkd']:+.2f} 亿港元，近 5 日累计 {southbound['sum_5d_yi_hkd']:+.2f} 亿港元。")
    return anomalies[:12], facts


def compute_overview(cn_etfs, bonds, global_markets, southbound) -> Dict[str, Any]:
    equity_etfs = [e for e in cn_etfs if (e.get("code") or e.get("id")) in BROAD_CODES]
    valid_flows = [float(e["net_flow_yi"]) for e in equity_etfs if e.get("net_flow_yi") is not None]
    total_flow = round(sum(valid_flows), 2) if valid_flows else None
    flow_date = next((e.get("flow_as_of") for e in equity_etfs), "") or ""
    if len(valid_flows) != len(BROAD_CODES) or any(e.get("flow_as_of") != flow_date for e in equity_etfs):
        total_flow = None
    vol_hot = sum(1 for e in equity_etfs if e.get("volume_ratio") is not None and float(e["volume_ratio"]) >= 1.5)
    cn_10y = next((x["yield"] for x in bonds.get("cn_curve", []) if x["tenor"] == "10Y"), None)
    us_10y = next((x["yield"] for x in bonds.get("us_curve", []) if x["tenor"] == "10Y"), None)
    sp = bonds.get("spreads") or {}

    if total_flow is None:
        c1 = {"id": "cn_flow", "title": "A 股宽基 ETF 净申赎", "badge": "数据暂缺", "level": "missing", "metric": "—", "sub": f"{flow_date} · 覆盖 {len(valid_flows)}/{len(BROAD_CODES)} 只", "detail": "缺少连续官方份额", "formula": "Σ(T日份额−T-1日份额)×单位净值(NAV，暂缺时回退收盘价)"}
    else:
        b1, l1 = ("显著净流入", "high") if total_flow >= 15 else (("温和净流入", "high") if total_flow >= 2 else (("显著净流出", "low") if total_flow <= -15 else (("温和净流出", "low") if total_flow <= -2 else ("中性平衡", "neutral"))))
        c1 = {"id": "cn_flow", "title": "A 股宽基 ETF 净申赎", "badge": b1, "level": l1, "metric": f"{total_flow:+.2f} 亿", "sub": f"{flow_date} · 覆盖 {len(valid_flows)}/{len(BROAD_CODES)} 只", "detail": "上交所/深交所份额 × 单位净值(NAV)", "formula": "Σ(T日份额−T-1日份额)×单位净值(NAV，暂缺时回退收盘价)；±15亿显著"}

    if cn_10y is None:
        c2 = {"id": "cn_bond", "title": "中债 10Y / 中美利差", "badge": "数据暂缺", "level": "missing", "metric": "—", "sub": "中债暂缺", "detail": "无默认值填充", "formula": "<1.8%偏低 / 1.8–2.6%中性 / >2.6%偏高"}
    else:
        b2, l2 = ("偏低区间", "low") if cn_10y < 1.8 else (("偏高区间", "high") if cn_10y > 2.6 else ("中性区间", "neutral"))
        sub2 = f"同日利差 {sp['us_cn_10y_bp']:+d}bp · {(sp.get('spread_date') or '')[5:]}" if sp.get("us_cn_10y_bp") is not None else ""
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


def upsert_history(prev_history, bond_hist, global_hist, etf_daily_flow, *, rebuild_basket=False) -> Dict[str, Any]:
    merged: Dict[str, Dict[str, Any]] = {}
    if prev_history and prev_history.get("schema_version") in (3, 4) and not prev_history.get("is_demo_seed"):
        for r in prev_history.get("records", []):
            if r.get("date"):
                merged[r["date"]] = dict(r)
                if rebuild_basket and prev_history.get("flow_universe") != sorted(BROAD_CODES):
                    merged[r["date"]]["cn_etf_net_flow_yi"] = None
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
    return {"schema_version": SCHEMA_VERSION, "flow_universe": sorted(BROAD_CODES) if rebuild_basket else (prev_history or {}).get("flow_universe"), "is_demo_seed": False, "updated_at": now_bjt_iso(), "records": cleaned}


def write_per_symbol_histories(symbol_maps: Dict[str, Dict[str, Any]]) -> int:
    HIST_DIR.mkdir(parents=True, exist_ok=True)
    changed = 0
    for sid, payload in symbol_maps.items():
        safe_id = "".join(ch for ch in sid if ch.isalnum() or ch in ("_", "-"))
        if safe_id and payload.get("bars"):
            if save_json(HIST_DIR / f"{safe_id}.json", payload, compact=True):
                changed += 1
    return changed


def fetch_macro_liquidity_live(
    previous_macro: Optional[Dict[str, Any]] = None,
    collected_at: Optional[datetime] = None,
) -> Tuple[Dict[str, Any], Dict[str, Any]]:
    return collect_macro_liquidity(previous_macro=previous_macro, collected_at=collected_at)


def fetch_cftc_cot_live(
    previous_cot: Optional[Dict[str, Any]] = None,
    collected_at: Optional[datetime] = None,
) -> Tuple[Dict[str, Any], Dict[str, Any]]:
    return collect_cftc_cot(previous_cot=previous_cot, collected_at=collected_at)


def fetch_sec_13f_live(
    previous_inst: Optional[Dict[str, Any]] = None,
    collected_at: Optional[datetime] = None,
) -> Tuple[Dict[str, Any], Dict[str, Any]]:
    return collect_sec_13f(previous=previous_inst, collected_at=collected_at)


def update_long_history_live(
    specs: List[Dict[str, Any]],
    merged_ohlcv: Dict[str, Dict[str, Any]],
    batch_id: str,
) -> Dict[str, Any]:
    return update_long_history_lake(
        LONG_HIST_DIR,
        specs,
        merged_ohlcv,
        batch_id=batch_id,
        write_fn=_write_if_changed,
    )


def run_live_sync(strict: bool = False) -> int:
    return guarded_update(lambda: _collect(strict))


def update_daily_stock(latest, calendar_bars=()):
    """Keep the company profile optional and publish it with the same batch as the quotes."""
    path = DATA_DIR / "daily_stock.json"
    previous = load_json(path) or {}
    day = latest["meta"]["market_dates"].get("CN")
    try:
        from engines.daily_stock import edition
        doc = edition(day, latest["batch_id"], previous)
    except Exception as exc:
        print("[daily-stock] unavailable:", type(exc).__name__)
        doc = dict(schema=1, day=day, batch_id=latest["batch_id"], status="unavailable",
                   issues=[i for i in previous.get("issues", []) if i.get("day", "") < (day or "")][:20])
    try:
        from engines.company_library import enrich
        enrich(doc, previous, [bar[0] for bar in calendar_bars],
               refresh=os.environ.get("REFRESH_RESEARCH") == "true")
    except Exception as exc:
        print("[research] unavailable:", type(exc).__name__)
        doc["tracking"] = previous.get("tracking", [])
        if doc["status"] != "ready":
            doc["status"] = "research_pending"
    screen = doc.get("screen") or {}
    print("[compound] full=", screen.get("complete"), "qualified=", screen.get("qualified"),
          "new=", screen.get("new"), "dropped=", screen.get("dropped"))
    save_json(path, doc)
    symbol = doc["issues"][0]["code"] if doc["status"] == "ready" else "-"
    print(f"[daily-stock] {day} {doc['status']} {symbol} comparable={doc.get('coverage')} eligible={doc.get('eligible')}")
    return doc


def _collect(strict: bool) -> int:
    from engines import data_trust
    from engines.recovery import Recovery
    recovery = Recovery()
    collected_at = now_bjt()
    previous = load_json(LATEST_PATH)
    prev_history = load_json(HISTORY_PATH)
    prev_macro = load_json(MACRO_PATH)
    prev_positioning = load_json(POSITIONING_PATH)
    prev_institutions = load_json(INSTITUTIONS_PATH)
    shares_cache = load_shares_cache()
    nav_cache = load_nav_cache()

    previous_sources = (previous or {}).get("meta", {}).get("sources", {})
    previous_flow = previous_sources.get("cn_etf", {}).get("flow_as_of")
    symbols = [m["qt"] for m in CORE_CN_ETFS]
    symbols.extend(m["qt"] for m in GLOBAL_TICKERS if m["market"] == "CN"
                   and m["id"].startswith(("51", "15")) and m["qt"] not in symbols)
    pairs = etf_close_pairs(symbols, closed_through("CN", "", collected_at))
    for symbol in symbols:
        recovery.probes["新浪与腾讯 · 收盘快照", symbol[2:]] = "ok" if symbol[2:] in pairs else "failed"
    cn_etfs, cn_meta, etf_daily_flow, etf_ohlcv = fetch_cn_etfs_live(
        shares_cache, nav_cache, collected_at=collected_at, previous_flow=previous_flow,
        recovery=recovery, close_pairs=pairs)
    bonds, bond_meta, bond_hist = fetch_bonds_live()
    old_bonds = previous_sources.get("bonds", {})
    if previous and any(old_bonds.get(k) and (bond_meta.get(k) or "") < old_bonds[k]
                        for k in ("cn_as_of", "us_as_of")):
        print(f"[bonds] previous={old_bonds.get('as_of')} candidate={bond_meta.get('as_of')}, retaining curves")
        bonds = previous["bonds"]
        bond_meta = dict(old_bonds, status="stale", missing_fields=["曲线缺失或日期倒退，保留上次数据"])
        bond_hist = {}
    global_markets, global_meta, global_hist, global_ohlcv = fetch_global_markets_live(
        prefetched_ohlcv=etf_ohlcv, collected_at=collected_at, recovery=recovery, close_pairs=pairs)
    southbound, sb_meta = fetch_southbound_flow()
    macro_payload, macro_meta = fetch_macro_liquidity_live(prev_macro, collected_at=collected_at)
    cot_payload, cot_meta = fetch_cftc_cot_live((prev_positioning or {}).get("cot"), collected_at=collected_at)
    inst_payload, inst_meta = fetch_sec_13f_live(prev_institutions, collected_at=collected_at)

    last_southbound = (previous or {}).get("southbound")
    if last_southbound and (not southbound or southbound["as_of"] < last_southbound["as_of"]):
        southbound = last_southbound
        sb_meta = dict(previous["meta"]["sources"]["southbound"], status="stale",
                       missing_fields=["更新失败，保留上次数据"])
    history = upsert_history(prev_history, bond_hist, global_hist, etf_daily_flow, rebuild_basket=True)
    quality.common_spread(bonds, history["records"], build_bond_regime_notes)
    if not bonds["spread_basis"] and bond_meta["status"] != "missing":
        bond_meta["status"] = "partial"
        bond_meta["missing_fields"].append("近7日缺同日中美利率")
    review_volumes(global_markets, global_ohlcv, global_meta)
    sources = {"cn_etf": cn_meta, "bonds": bond_meta, "global": global_meta, "southbound": sb_meta, "macro": macro_meta, "cot": cot_meta, "institutions": inst_meta}
    global_status, summary_text, degraded = compute_global_health(sources)

    print(f"=== v{RELEASE} Module Sync Summary ===")
    for k, m in sources.items():
        print(f"  - {k:10s} | status={m['status']:8s} | as_of={m['as_of']} | missing={m.get('missing_fields')} | {m['name']}")
    print(f"  => global_status={global_status} | {summary_text}")

    if strict and global_status == "missing":
        print("[error] Strict CI mode: all core sources failed.", file=sys.stderr)
        return 1

    merged_ohlcv = {**global_ohlcv, **etf_ohlcv}

    # Build v4 transparent 5-factor temperatures (CN / US / HK) from real 5Y OHLCV bars
    temperatures: Dict[str, Any] = {}
    for m_key, sid, lbl in [
        ("CN", "510300", "A 股核心 (沪深300 ETF)"),
        ("US", "SPY", "美股大盘 (标普500 ETF)"),
        ("HK", "HSI", "港股大盘 (恒生指数)"),
    ]:
        bars = (merged_ohlcv.get(sid) or {}).get("bars") or []
        has_v = sum(1 for b in bars[-25:] if (b[5] or 0) > 0) >= 10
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

    gen_iso = now_bjt_iso()
    slim_temps, slim_ratios, analytics = split_slim_analytics(
        temperatures, equity_bond_ratios, schema_version=SCHEMA_VERSION, updated_at=gen_iso
    )
    # Build V13.0 QDII official NAV premium/discount radar across all tracked cross-border ETFs
    nav_by_code: Dict[str, Dict[str, float]] = {}
    for d in sorted(nav_cache.keys()):
        for c, v in nav_cache[d].items():
            fv = safe_float(v)
            if fv is not None and fv > 0:
                nav_by_code.setdefault(c, {})[d] = round(fv, 4)
    qdii_monitor = build_qdii_premium_monitor(cn_etfs + global_markets, nav_by_code, merged_ohlcv)

    latest = {
        "schema_version": SCHEMA_VERSION,
        "meta": {"generated_at": gen_iso, "trade_date": trade_date, "market_dates": market_dates, "is_demo_seed": False, "global_status": global_status, "status_summary": summary_text, "degraded_modules": degraded, "sources": sources},
        "overview": overview,
        "temperatures": slim_temps,
        "equity_bond_ratios": slim_ratios,
        "daily_facts": daily_facts,
        "anomalies": anomalies,
        "cn_etfs": cn_etfs,
        "bonds": bonds,
        "southbound": southbound,
        "global_markets": global_markets,
        "qdii_monitor": qdii_monitor,
    }

    latest["meta"]["collection_started_at"] = collected_at.isoformat()
    if os.environ.get("RADAR_RUN_TIMING"):
        latest["meta"]["run_timing"] = json.loads(os.environ["RADAR_RUN_TIMING"])
    latest["meta"]["release"] = RELEASE
    # A missing built-in symbol should not silently shrink the monitored universe.
    wanted = {x["id"] for x in GLOBAL_TICKERS}
    if wanted.difference(g["id"] for g in global_markets):
        raise ValueError("Missing configured market history")
    dashboard.build(latest, merged_ohlcv)
    regimes = build_macro_regimes(macro_payload, merged_ohlcv)
    resonance = build_resonance_matrix(latest, macro_payload, cot_payload)
    positioning_payload = {
        "schema_version": SCHEMA_VERSION,
        "updated_at": gen_iso,
        "as_of": cot_payload.get("as_of"),
        "cot": cot_payload,
        "regimes": regimes,
        "resonance": resonance,
    }
    quality.seal(latest, history, analytics)
    quality.stamp_macro(latest, macro_payload)
    quality.stamp_positioning(latest, positioning_payload)
    quality.stamp_institutions(latest, inst_payload)
    quality.check_snapshot(latest, history, analytics, previous, macro=macro_payload, positioning=positioning_payload)
    quality.stamp_histories(latest, merged_ohlcv)
    stock = update_daily_stock(latest, (merged_ohlcv.get("000001") or {}).get("bars", []))
    try:
        from engines.discovery import refresh
        from engines import fund_compare
        path = DATA_DIR / "discovery.json"
        daily_path = DATA_DIR / "discovery_daily.json"
        prev_disc = fund_compare.merge_daily(load_json(path) or {}, load_json(daily_path) or {})
        desk = refresh(stock, prev_disc)
        try:
            from engines import global_quality
            desk["global_cards"] = global_quality.collect_global_quality(prev_disc, day=desk.get("day", ""))
        except Exception as gq_exc:
            print(f"[global-quality] skipped: {type(gq_exc).__name__}")
            if isinstance(prev_disc.get("global_cards"), dict):
                desk["global_cards"] = prev_disc["global_cards"]
        daily_doc = fund_compare.split_daily(desk)
        print("[discovery]", desk["day"], "markets", len(desk["markets"]), "funds", len(desk["funds"]),
              "extra companies", len(desk.get("extra", [])), "sales directories", len(desk.get("channels", {})),
              "feeder reports", len(desk.get("feeders", {})), "benchmarks", len(desk.get("benchmarks", {})),
              "valuation months", len(desk.get("multiples", {}).get("dates", [])),
              "US disclosures", len(desk.get("overseas", {})),
              "share comparisons", len(desk.get("comparison", {}).get("info", {})), "gaps", desk["errors"])
        save_json(path, desk, compact=True)
        if daily_doc:
            save_json(daily_path, daily_doc, compact=True)
    except Exception as exc:
        print("[discovery] unavailable:", type(exc).__name__)
    save_json(INDEX_CACHE_PATH, index_volume_cache(merged_ohlcv))
    sym_changed = write_per_symbol_histories(merged_ohlcv)
    all_specs = list(CORE_CN_ETFS) + load_effective_global_tickers()
    long_manifest = update_long_history_live(all_specs, merged_ohlcv, latest["batch_id"])
    save_json(LATEST_PATH, latest, compact=True)
    save_json(ANALYTICS_PATH, analytics, compact=True)
    save_json(HISTORY_PATH, history, compact=True)
    save_json(MACRO_PATH, macro_payload, compact=True)
    save_json(POSITIONING_PATH, positioning_payload, compact=True)
    save_json(INSTITUTIONS_PATH, inst_payload, compact=True)
    sentinel_rules_doc = load_json(SENTINEL_RULES_PATH) or {"rules": []}
    sentinel_payload = evaluate_sentinel_rules(
        sentinel_rules_doc.get("rules") or [],
        latest,
        macro_payload,
        positioning_payload,
        evaluated_at=gen_iso,
    )
    save_json(SENTINEL_PATH, sentinel_payload, compact=True)
    existing_audit = load_json(AUDIT_LOG_PATH)
    audit_doc = update_audit_ledger(latest, macro_payload, positioning_payload, sentinel_payload, existing_audit)
    save_json(AUDIT_LOG_PATH, audit_doc, compact=True)
    from collectors.wealth_sources import collect
    from engines import hypotheses, wealth
    wealth_path = DATA_DIR / "wealth.json"
    prior = load_json(wealth_path) or {}
    inputs = collect(prior, gen_iso[:10], force=os.environ.get("REFRESH_RESEARCH") == "true")
    research = wealth.build(latest, macro_payload, merged_ohlcv, inputs)
    research["tracking"] = hypotheses.update(prior.get("tracking"), research, latest, macro_payload, merged_ohlcv)
    print("[tracking]", [(r["key"], r["score"]["total"], r["next"]) for r in research["tracking"]["items"]])
    wealth.validate(research, latest)
    save_json(wealth_path, research)
    print("[wealth] sources", {key: value["state"] for key, value in inputs.items()},
          "trials", [row["total"] for row in research["trials"]])
    from engines import decision
    decision_path = DATA_DIR / "decision.json"
    report = decision.build(latest, macro_payload, merged_ohlcv, stock, research, load_json(decision_path) or {})
    decision.validate(report, latest)
    save_json(decision_path, report)
    print("[decision]", report["anchor"], len(report["features"]), "months", len(report["changes"]), "changes")
    trust_path = DATA_DIR / "trust.json"
    previous_trust = load_json(trust_path) or {}
    trust = data_trust.build(latest, macro_payload, stock, shares_cache, nav_cache, recovery,
                             previous_trust, research, histories=merged_ohlcv)
    data_trust.verify_session_closes(trust, cn_etfs, previous_trust, close_pairs=pairs)
    data_trust.validate(trust, latest)
    save_json(trust_path, trust)
    print("[trust]", trust["counts"], "repairs", trust["actions"], "remaining", trust["gaps"]["total"])
    save_bundle_js(latest, history, analytics, macro_payload, positioning_payload)
    cov = macro_payload.get("coverage") or {}
    cot_cov = cot_payload.get("coverage") or {}
    inst_cov = inst_payload.get("coverage") or {}
    print(f"[done] v{RELEASE} wrote {len(history['records'])} history days, {len(slim_temps)} temp gauges, {len(slim_ratios)} eq/bond ratios, {sym_changed} updated 5Y files, {long_manifest.get('symbols_count', 0)} 15Y columnar shards, macro {cov.get('ok', 0)}/{cov.get('total', 0)} ok, cot {cot_cov.get('ok', 0)}/{cot_cov.get('total', 0)} ok, 13F {inst_cov.get('ok', 0)}/{inst_cov.get('total', 0)} ok.")
    return 0


def etf_catchup_needed(snapshot, at):
    """A late scheduled run may start on the next calendar day."""
    target = closed_through("CN", "510300", at)
    ready = {row["code"] for row in (snapshot or {}).get("cn_etfs", [])
             if row.get("shares_as_of") == row.get("flow_as_of") == target
             and quality.valid_value(row.get("flow_shares_yi")) and row["flow_shares_yi"] > 0
             and quality.valid_value(row.get("net_flow_yi"))}
    missing = sorted({m["code"] for m in CORE_CN_ETFS} - ready)
    print(f"[catchup] target={target} missing={missing}")
    return bool(missing)


def main() -> None:
    parser = argparse.ArgumentParser(description=f"Global Flow Radar v{RELEASE} collector")
    parser.add_argument("--strict", action="store_true", help="CI guard")
    parser.add_argument("--catch-up", action="store_true", help="Skip when the last closed ETF day is complete")
    args = parser.parse_args()
    if args.catch_up and not etf_catchup_needed(load_json(LATEST_PATH), now_bjt()):
        print("[catchup] All tracked ETF shares and flows already published.")
        return
    try:
        sys.exit(run_live_sync(strict=args.strict))
    except Exception as exc:
        print(f"::error file=scripts/fetch_data.py::Collector failed: {type(exc).__name__}: {exc}", file=sys.stderr)
        raise


if __name__ == "__main__":
    main()
