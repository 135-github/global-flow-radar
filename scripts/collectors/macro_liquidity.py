"""
Global Flow Radar V6.0 — Official Macro Liquidity Plumbing Collector

Collects verifiable, free, official central-bank, treasury, and statistical-bureau macro series:
1. US Dollar Net Liquidity (NY Fed SOMA Holdings - US Treasury Fiscal Data TGA - NY Fed ON RRP)
2. US Real Yields & Breakeven Inflation (US Treasury Daily Real & Nominal Yield Curve CSVs)
3. US Money-Market Funding Stress (NY Fed Daily SOFR, EFFR, Target Rate Band & Volume)
4. Credit Risk Appetite & Japan Carry Trade (HYG/IEF credit ratio + USD/JPY & 20D realized vol)
5. China Monetary Plumbing, Credit & Reserves (PBOC/NBS/SAFE via Eastmoney Datacenter:
   M1/M2 & M1-M2 scissors, LPR 1Y/5Y, CPI/PPI/PMI, Official Gold & FX Reserves, SHIBOR O/N & 1W,
   SSE/SZSE Margin Financing Balance)

Zero fabricated/interpolated data. Every sub-source records its official authority, release
frequency, exact observation date (`as_of`), and frequency-aware staleness check. On partial
outage or date regression, previously verified sub-series are cleanly preserved and marked stale.
"""

from __future__ import annotations

import csv
import io
import json
import math
import statistics
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from typing import Any, Callable, Dict, List, Optional, Tuple

BJT = timezone(timedelta(hours=8))
BROWSER_UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
)

SCHEMA_VERSION = 4

# Official primary endpoints (verified live, zero API key required)
NYFED_SOMA_URL = "https://markets.newyorkfed.org/api/soma/summary.json"
NYFED_RRP_URL = "https://markets.newyorkfed.org/api/rp/reverserepo/propositions/search.json?startDate={start_date}"
NYFED_SOFR_URL = "https://markets.newyorkfed.org/api/rates/secured/sofr/search.json?startDate={start_date}"
NYFED_EFFR_URL = "https://markets.newyorkfed.org/api/rates/unsecured/effr/search.json?startDate={start_date}"
FISCAL_TGA_URL = (
    "https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v1/accounting/dts/operating_cash_balance"
    "?fields=record_date,account_type,open_today_bal,close_today_bal"
    "&filter=record_date:gte:{start_date}&sort=-record_date&page[number]={page}&page[size]=5000"
)
TREASURY_REAL_CSV_URL = (
    "https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/{year}/all"
    "?type=daily_treasury_real_yield_curve&field_tdr_date_value={year}&page&_format=csv"
)
TREASURY_NOMINAL_CSV_URL = (
    "https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/{year}/all"
    "?type=daily_treasury_yield_curve&field_tdr_date_value={year}&page&_format=csv"
)
YAHOO_CHART_URL = "https://query2.finance.yahoo.com/v8/finance/chart/{symbol}?range=5y&interval=1d&includeAdjustedClose=true"
EM_DATACENTER_URL = "https://datacenter-web.eastmoney.com/api/data/v1/get"

FREQ_LIMITS_DAYS = {
    "daily": 14,    # accounts for Golden Week / Spring Festival / year-end holidays
    "weekly": 18,   # Fed H.4.1 / NY Fed SOMA weekly Wednesday release
    "monthly": 75,  # NBS / PBOC / SAFE publish month M mid-way through month M+1 (dated YYYY-MM-01)
}
FREQ_LABELS = {"daily": "日频", "weekly": "周频", "monthly": "月频"}


def _safe_float(val: Any) -> Optional[float]:
    if val is None or isinstance(val, bool):
        return None
    if isinstance(val, (int, float)):
        return None if (math.isnan(val) or math.isinf(val)) else float(val)
    s = str(val).strip().replace(",", "").replace("%", "")
    if not s or s.lower() in ("nan", "none", "null", "n/a", "—", "-", "--", "."):
        return None
    try:
        out = float(s)
        return None if (math.isnan(out) or math.isinf(out)) else out
    except ValueError:
        return None


def _http_get_text(url: str, headers: Optional[Dict[str, str]] = None, timeout: int = 15) -> str:
    hdrs = {"User-Agent": BROWSER_UA}
    if headers:
        hdrs.update(headers)
    try:
        import requests  # type: ignore

        resp = requests.get(url, headers=hdrs, timeout=timeout)
        resp.raise_for_status()
        return resp.text
    except ImportError:
        req = urllib.request.Request(url, headers=hdrs)
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.read().decode("utf-8", errors="replace")


def _get_with_retry(
    http_get: Callable[..., str],
    url: str,
    headers: Optional[Dict[str, str]] = None,
    timeout: int = 16,
    retries: int = 2,
) -> str:
    last_err: Optional[Exception] = None
    for attempt in range(retries):
        try:
            if headers is not None:
                return http_get(url, headers=headers, timeout=timeout)
            return http_get(url, timeout=timeout)
        except Exception as exc:
            last_err = exc
            if attempt + 1 >= retries:
                raise
    raise last_err  # pragma: no cover


def _parse_iso_date(raw: Any) -> Optional[str]:
    if raw is None:
        return None
    s = str(raw).strip()
    if not s:
        return None
    if len(s) >= 10 and s[4] == "-" and s[7] == "-":
        try:
            date.fromisoformat(s[:10])
            return s[:10]
        except ValueError:
            return None
    # Handle MM/DD/YYYY (US Treasury CSV)
    if "/" in s:
        parts = s.split("/")
        if len(parts) == 3:
            try:
                mm, dd, yy = int(parts[0]), int(parts[1]), int(parts[2])
                return date(yy, mm, dd).isoformat()
            except ValueError:
                return None
    return None


def _percentile_rank(values: List[float], current: float) -> Optional[float]:
    clean = [v for v in values if v is not None and math.isfinite(v)]
    if len(clean) < 12 or current is None or not math.isfinite(current):
        return None
    less_eq = sum(1 for v in clean if v <= current)
    return round(less_eq / len(clean) * 100.0, 1)


def _is_stale_for_freq(as_of: Optional[str], freq: str, ref_date: date) -> bool:
    if not as_of:
        return True
    try:
        obs = date.fromisoformat(as_of[:10])
    except ValueError:
        return True
    limit = FREQ_LIMITS_DAYS.get(freq, 14)
    return (ref_date - obs).days > limit


def _find_on_or_before(sorted_dates: List[str], mapping: Dict[str, float], target: str, max_lag_days: int = 7) -> Optional[float]:
    """Return value at the latest date <= target within max_lag_days (never forward-looks)."""
    if not sorted_dates:
        return None
    target_d = date.fromisoformat(target)
    lo, hi = 0, len(sorted_dates) - 1
    best_idx = -1
    while lo <= hi:
        mid = (lo + hi) // 2
        if sorted_dates[mid] <= target:
            best_idx = mid
            lo = mid + 1
        else:
            hi = mid - 1
    if best_idx < 0:
        return None
    cand = sorted_dates[best_idx]
    if (target_d - date.fromisoformat(cand)).days > max_lag_days:
        return None
    return mapping.get(cand)


def _source_entry(
    src_id: str,
    name: str,
    authority: str,
    freq: str,
    as_of: Optional[str],
    status: str,
    url: str,
    note: str = "",
) -> Dict[str, Any]:
    return {
        "id": src_id,
        "name": name,
        "authority": authority,
        "frequency": freq,
        "frequency_label": FREQ_LABELS.get(freq, freq),
        "as_of": as_of,
        "status": status,
        "url": url,
        "note": note,
    }


# ============================================================================
# 1. US DOLLAR NET LIQUIDITY (NY Fed SOMA - Treasury Fiscal Data TGA - ON RRP)
# ============================================================================

def fetch_nyfed_soma(
    start_date: str,
    http_get: Callable[..., str] = _http_get_text,
) -> Dict[str, Dict[str, float]]:
    """Weekly Wednesday Fed System Open Market Account holdings in Trillions USD."""
    payload = json.loads(_get_with_retry(http_get, NYFED_SOMA_URL, timeout=16))
    rows = ((payload.get("soma") or {}).get("summary")) or []
    out: Dict[str, Dict[str, float]] = {}
    for r in rows:
        d = _parse_iso_date(r.get("asOfDate"))
        tot = _safe_float(r.get("total"))
        if not d or d < start_date or tot is None or tot <= 0:
            continue
        mbs = _safe_float(r.get("mbs")) or 0.0
        tsy = (_safe_float(r.get("notesbonds")) or 0.0) + (_safe_float(r.get("bills")) or 0.0) + (_safe_float(r.get("tips")) or 0.0)
        out[d] = {
            "total_t": round(tot / 1e12, 4),
            "treasuries_t": round(tsy / 1e12, 4),
            "mbs_t": round(mbs / 1e12, 4),
        }
    return out


def fetch_nyfed_rrp(
    start_date: str,
    http_get: Callable[..., str] = _http_get_text,
) -> Dict[str, float]:
    """Daily NY Fed Overnight Reverse Repo accepted amount in Billions USD."""
    url = NYFED_RRP_URL.format(start_date=start_date)
    payload = json.loads(_get_with_retry(http_get, url, timeout=18))
    ops = ((payload.get("repo") or {}).get("operations")) or []
    by_date: Dict[str, float] = {}
    for op in ops:
        if op.get("operationType") != "Reverse Repo":
            continue
        d = _parse_iso_date(op.get("operationDate"))
        amt = _safe_float(op.get("totalAmtAccepted"))
        if not d or amt is None or amt < 0:
            continue
        by_date[d] = round(by_date.get(d, 0.0) + amt / 1e9, 3)
    return by_date


def fetch_fiscal_tga(
    start_date: str,
    http_get: Callable[..., str] = _http_get_text,
    max_pages: int = 3,
) -> Dict[str, float]:
    """
    Daily Treasury General Account (TGA) closing balance in Billions USD from US Treasury Fiscal Data DTS.
    Schema note verified live:
      - >= 2022-04: account_type == "Treasury General Account (TGA) Closing Balance" -> `open_today_bal` (M USD)
      - <  2022-04: account_type == "Federal Reserve Account" -> `close_today_bal` (M USD, fallback `open_today_bal`)
    """
    by_date: Dict[str, float] = {}
    for page in range(1, max_pages + 1):
        url = FISCAL_TGA_URL.format(start_date=start_date, page=page)
        payload = json.loads(_get_with_retry(http_get, url, timeout=18))
        rows = payload.get("data") or []
        if not rows:
            break
        for r in rows:
            d = _parse_iso_date(r.get("record_date"))
            if not d:
                continue
            acct = str(r.get("account_type") or "").strip()
            val_m: Optional[float] = None
            if acct == "Treasury General Account (TGA) Closing Balance":
                val_m = _safe_float(r.get("open_today_bal"))
                if val_m is None:
                    val_m = _safe_float(r.get("close_today_bal"))
            elif acct == "Federal Reserve Account":
                val_m = _safe_float(r.get("close_today_bal"))
                if val_m is None:
                    val_m = _safe_float(r.get("open_today_bal"))
            if val_m is not None and val_m >= 0:
                by_date[d] = round(val_m / 1000.0, 2)  # Millions -> Billions USD
        total_pages = int(((payload.get("meta") or {}).get("total-pages")) or 1)
        if page >= total_pages:
            break
    return by_date


def build_us_net_liquidity(
    soma_map: Dict[str, Dict[str, float]],
    tga_map: Dict[str, float],
    rrp_map: Dict[str, float],
) -> Optional[Dict[str, Any]]:
    """Align weekly SOMA with same-day (or <=7d prior) TGA and ON RRP; never fabricate gaps."""
    if not soma_map or not tga_map or not rrp_map:
        return None
    tga_dates = sorted(tga_map.keys())
    rrp_dates = sorted(rrp_map.keys())
    rows: List[List[Any]] = []
    for d in sorted(soma_map.keys()):
        tga_b = _find_on_or_before(tga_dates, tga_map, d, max_lag_days=7)
        rrp_b = _find_on_or_before(rrp_dates, rrp_map, d, max_lag_days=7)
        if tga_b is None or rrp_b is None:
            continue
        soma_t = soma_map[d]["total_t"]
        net_t = round(soma_t - (tga_b + rrp_b) / 1000.0, 4)
        rows.append([d, soma_t, round(tga_b, 1), round(rrp_b, 1), net_t])
    if len(rows) < 5:
        return None

    latest = rows[-1]
    net_series = [r[4] for r in rows]
    d4w_b = round((latest[4] - rows[-5][4]) * 1000.0, 1) if len(rows) >= 5 else None
    d13w_b = round((latest[4] - rows[-14][4]) * 1000.0, 1) if len(rows) >= 14 else None
    d52w_b = round((latest[4] - rows[-53][4]) * 1000.0, 1) if len(rows) >= 53 else None
    pct_3y = _percentile_rank(net_series[-156:], latest[4])

    return {
        "fields": ["date", "soma_t", "tga_b", "rrp_b", "net_liq_t"],
        "formula": "美元净流动性 = 美联储 SOMA 证券持仓 − 美国财政部 TGA 余额 − 隔夜逆回购 ON RRP",
        "as_of": latest[0],
        "latest": {
            "date": latest[0],
            "soma_t": latest[1],
            "tga_b": latest[2],
            "rrp_b": latest[3],
            "net_liq_t": latest[4],
            "delta_4w_b": d4w_b,
            "delta_13w_b": d13w_b,
            "delta_52w_b": d52w_b,
            "percentile_3y": pct_3y,
            "tga_as_of": tga_dates[-1],
            "rrp_as_of": rrp_dates[-1],
        },
        "rows": rows[-265:],
    }


# ============================================================================
# 2. US REAL YIELDS & BREAKEVEN INFLATION (US Treasury Official Daily CSVs)
# ============================================================================

def _parse_treasury_csv(text: str, tenors: List[str]) -> Dict[str, Dict[str, float]]:
    out: Dict[str, Dict[str, float]] = {}
    reader = csv.DictReader(io.StringIO(text.lstrip("\ufeff")))
    for row in reader:
        d = _parse_iso_date(row.get("Date") or row.get("date"))
        if not d:
            continue
        rec: Dict[str, float] = {}
        for col in tenors:
            val = _safe_float(row.get(col))
            if val is not None:
                rec[col] = round(val, 3)
        if rec:
            out[d] = rec
    return out


def fetch_us_real_and_breakeven(
    years: List[int],
    http_get: Callable[..., str] = _http_get_text,
) -> Optional[Dict[str, Any]]:
    real_map: Dict[str, Dict[str, float]] = {}
    nom_map: Dict[str, Dict[str, float]] = {}

    def _get_pair(yr: int) -> Tuple[Dict[str, Dict[str, float]], Dict[str, Dict[str, float]]]:
        r_out, n_out = {}, {}
        try:
            r_txt = _get_with_retry(http_get, TREASURY_REAL_CSV_URL.format(year=yr), timeout=15)
            r_out = _parse_treasury_csv(r_txt, ["5 YR", "10 YR", "30 YR"])
        except Exception:
            pass
        try:
            n_txt = _get_with_retry(http_get, TREASURY_NOMINAL_CSV_URL.format(year=yr), timeout=15)
            n_out = _parse_treasury_csv(n_txt, ["2 Yr", "10 Yr", "30 Yr"])
        except Exception:
            pass
        return r_out, n_out

    with ThreadPoolExecutor(max_workers=min(6, max(1, len(years)))) as ex:
        for r_part, n_part in ex.map(_get_pair, years):
            real_map.update(r_part)
            nom_map.update(n_part)

    common = sorted(d for d in real_map if "10 YR" in real_map[d] and d in nom_map and "10 Yr" in nom_map[d])
    if len(common) < 20:
        return None

    rows: List[List[Any]] = []
    for d in common:
        r10 = real_map[d]["10 YR"]
        n10 = nom_map[d]["10 Yr"]
        be10 = round(n10 - r10, 3)
        r5 = real_map[d].get("5 YR")
        rows.append([d, r10, n10, be10, r5])

    latest = rows[-1]
    prev_20 = rows[-21] if len(rows) >= 21 else rows[0]
    r10_series = [r[1] for r in rows]
    be10_series = [r[3] for r in rows]
    return {
        "fields": ["date", "real_10y", "nominal_10y", "breakeven_10y", "real_5y"],
        "formula": "10Y 通胀预期 (Breakeven) = 美国财政部名义 10Y 收益率 − TIPS 实际 10Y 收益率",
        "as_of": latest[0],
        "latest": {
            "date": latest[0],
            "real_10y": latest[1],
            "nominal_10y": latest[2],
            "breakeven_10y": latest[3],
            "real_5y": latest[4],
            "real_10y_chg_20d_bp": round((latest[1] - prev_20[1]) * 100.0, 1),
            "breakeven_chg_20d_bp": round((latest[3] - prev_20[3]) * 100.0, 1),
            "real_10y_pct_3y": _percentile_rank(r10_series[-756:], latest[1]),
            "breakeven_pct_3y": _percentile_rank(be10_series[-756:], latest[3]),
        },
        "rows": rows[-1260:],
    }


# ============================================================================
# 3. US SHORT-TERM FUNDING STRESS (NY Fed SOFR vs EFFR & Target Band)
# ============================================================================

def fetch_us_funding_stress(
    start_date: str = "2023-01-01",
    http_get: Callable[..., str] = _http_get_text,
) -> Optional[Dict[str, Any]]:
    sofr_raw = json.loads(_get_with_retry(http_get, NYFED_SOFR_URL.format(start_date=start_date), timeout=16))
    effr_raw = json.loads(_get_with_retry(http_get, NYFED_EFFR_URL.format(start_date=start_date), timeout=16))

    sofr_map: Dict[str, Tuple[float, Optional[float]]] = {}
    for r in sofr_raw.get("refRates") or []:
        d = _parse_iso_date(r.get("effectiveDate"))
        rate = _safe_float(r.get("percentRate"))
        vol = _safe_float(r.get("volumeInBillions"))
        if d and rate is not None:
            sofr_map[d] = (round(rate, 3), round(vol, 1) if vol is not None else None)

    effr_map: Dict[str, Tuple[float, Optional[float], Optional[float]]] = {}
    for r in effr_raw.get("refRates") or []:
        d = _parse_iso_date(r.get("effectiveDate"))
        rate = _safe_float(r.get("percentRate"))
        t_lo = _safe_float(r.get("targetRateFrom"))
        t_hi = _safe_float(r.get("targetRateTo"))
        if d and rate is not None:
            effr_map[d] = (round(rate, 3), t_lo, t_hi)

    common = sorted(d for d in sofr_map if d in effr_map)
    if len(common) < 20:
        return None

    rows: List[List[Any]] = []
    for d in common:
        s_rate, s_vol = sofr_map[d]
        e_rate, t_lo, t_hi = effr_map[d]
        spread_bp = round((s_rate - e_rate) * 100.0, 1)
        rows.append([d, s_rate, e_rate, spread_bp, s_vol])

    latest = rows[-1]
    _, t_lo, t_hi = effr_map[latest[0]]
    spread_vals = [r[3] for r in rows]
    max_20d = max(spread_vals[-20:])
    return {
        "fields": ["date", "sofr", "effr", "sofr_effr_bp", "sofr_vol_b"],
        "formula": "SOFR − EFFR 资金利差（基点）= 纽约联储担保隔夜融资利率 − 有效联邦基金利率",
        "as_of": latest[0],
        "latest": {
            "date": latest[0],
            "sofr": latest[1],
            "effr": latest[2],
            "sofr_effr_bp": latest[3],
            "sofr_vol_b": latest[4],
            "target_from": t_lo,
            "target_to": t_hi,
            "max_spread_20d_bp": round(max_20d, 1),
        },
        "rows": rows[-760:],
    }


# ============================================================================
# 4. CREDIT APPETITE (HYG/IEF) & JAPAN CARRY TRADE (USD/JPY + 20D VOL)
# ============================================================================

def _fetch_yahoo_closes(symbol: str, http_get: Callable[..., str] = _http_get_text) -> Dict[str, float]:
    url = YAHOO_CHART_URL.format(symbol=urllib.parse.quote(symbol, safe=""))
    # Keep the same daily close convention on failover. Reject mismatched symbols.
    for endpoint in (url, url.replace("query2.", "query1.")):
        try:
            result = _parse_closes(json.loads(http_get(endpoint, timeout=15)), symbol)
            if result:
                return result
        except (ValueError, TypeError, KeyError, IndexError, OSError, AttributeError, RuntimeError):
            continue
    return {}


def _parse_closes(payload, symbol):
    res = ((payload.get("chart") or {}).get("result") or [None])[0]
    if not res or (res.get("meta") or {}).get("symbol", symbol) != symbol:
        return {}
    ts_list = res.get("timestamp") or []
    closes = (((res.get("indicators") or {}).get("quote") or [{}])[0]).get("close") or []
    out: Dict[str, float] = {}
    for ts, c in zip(ts_list, closes):
        val = _safe_float(c)
        if ts is None or val is None or val <= 0:
            continue
        # Convert UTC epoch to New York / UTC trading date
        d = datetime.fromtimestamp(int(ts), tz=timezone.utc).strftime("%Y-%m-%d")
        out[d] = round(val, 4)
    return out


def _fetch_fred_usdjpy(http_get: Callable[..., str] = _http_get_text) -> Dict[str, float]:
    """Fallback 1: Federal Reserve H.10 official USD/JPY daily noon buying rate via FRED DEXJPUS."""
    url = "https://fred.stlouisfed.org/graph/fredgraph.csv?id=DEXJPUS"
    try:
        text = http_get(url, timeout=15)
    except Exception:
        return {}
    out: Dict[str, float] = {}
    for line in (text or "").splitlines()[1:]:
        parts = line.strip().split(",")
        if len(parts) < 2:
            continue
        d, raw_v = parts[0].strip(), parts[1].strip()
        val = _safe_float(raw_v)
        if len(d) == 10 and d[4] == "-" and val is not None and 60.0 < val < 260.0:
            out[d] = round(val, 4)
    return out


def _fetch_em_usdjpy(http_get: Callable[..., str] = _http_get_text) -> Dict[str, float]:
    """Fallback 2: Eastmoney spot USD/JPY daily closes (secid=119.USDJPY)."""
    url = (
        "https://push2his.eastmoney.com/api/qt/stock/kline/get"
        "?secid=119.USDJPY&fields1=f1,f2,f3,f4,f5,f6&fields2=f51,f52,f53,f54,f55,f56"
        "&klt=101&fqt=0&end=20500101&lmt=1500"
    )
    try:
        payload = json.loads(http_get(url, timeout=15))
    except Exception:
        return {}
    klines = ((payload or {}).get("data") or {}).get("klines") or []
    out: Dict[str, float] = {}
    for line in klines:
        parts = str(line).split(",")
        if len(parts) < 3:
            continue
        d = parts[0][:10]
        val = _safe_float(parts[2])
        if len(d) == 10 and d[4] == "-" and val is not None and 60.0 < val < 260.0:
            out[d] = round(val, 4)
    return out


def _fetch_usdjpy_with_fallback(
    http_get: Callable[..., str] = _http_get_text,
) -> Tuple[Dict[str, float], str]:
    """Fetch USD/JPY with 3 independent channels: Yahoo JPY=X -> FRED DEXJPUS -> Eastmoney 119.USDJPY."""
    best: Dict[str, float] = {}
    best_src = "Yahoo Finance 外汇日线"
    best_last = ""
    candidates = [
        ("Yahoo Finance 外汇日线", lambda: _fetch_yahoo_closes("JPY=X", http_get)),
        ("美联储 H.10 (FRED DEXJPUS)", lambda: _fetch_fred_usdjpy(http_get)),
        ("东方财富现汇日线 (USDJPY)", lambda: _fetch_em_usdjpy(http_get)),
    ]
    today_limit = (datetime.now(timezone.utc).date() - timedelta(days=5)).isoformat()
    for label, fn in candidates:
        try:
            series = fn()
        except Exception:
            series = {}
        if len(series) < 30:
            continue
        last_day = max(series.keys())
        if not best or last_day > best_last:
            best, best_src, best_last = series, label, last_day
        if last_day >= today_limit:
            break
    return best, best_src


def fetch_credit_and_carry(
    http_get: Callable[..., str] = _http_get_text,
) -> Tuple[Optional[Dict[str, Any]], Optional[Dict[str, Any]]]:
    with ThreadPoolExecutor(max_workers=3) as ex:
        f_hyg = ex.submit(_fetch_yahoo_closes, "HYG", http_get)
        f_ief = ex.submit(_fetch_yahoo_closes, "IEF", http_get)
        f_jpy = ex.submit(_fetch_usdjpy_with_fallback, http_get)
        try:
            hyg = f_hyg.result()
        except Exception:
            hyg = {}
        try:
            ief = f_ief.result()
        except Exception:
            ief = {}
        try:
            jpy, jpy_src = f_jpy.result()
        except Exception:
            jpy, jpy_src = {}, "Yahoo Finance 外汇日线"

    credit_out: Optional[Dict[str, Any]] = None
    common = sorted(d for d in hyg if d in ief and ief[d] > 0)
    if len(common) >= 30:
        rows = [[d, round(hyg[d], 2), round(ief[d], 2), round(hyg[d] / ief[d], 4)] for d in common]
        latest = rows[-1]
        ratios = [r[3] for r in rows]
        p20 = rows[-21][3] if len(rows) >= 21 else rows[0][3]
        p60 = rows[-61][3] if len(rows) >= 61 else rows[0][3]
        credit_out = {
            "fields": ["date", "hyg", "ief", "hyg_ief_ratio"],
            "formula": "美国高收益信用偏好比 = HYG (高收益债 ETF) ÷ IEF (7-10年美债 ETF)；比值走弱反映信用利差走阔",
            "as_of": latest[0],
            "latest": {
                "date": latest[0],
                "hyg": latest[1],
                "ief": latest[2],
                "ratio": latest[3],
                "chg_20d_pct": round((latest[3] / p20 - 1.0) * 100.0, 2) if p20 > 0 else None,
                "chg_60d_pct": round((latest[3] / p60 - 1.0) * 100.0, 2) if p60 > 0 else None,
                "percentile_3y": _percentile_rank(ratios[-756:], latest[3]),
            },
            "rows": rows[-1260:],
        }

    carry_out: Optional[Dict[str, Any]] = None
    j_dates = sorted(jpy.keys())
    if len(j_dates) >= 30:
        j_rows: List[List[Any]] = []
        log_rets: List[float] = []
        for idx, d in enumerate(j_dates):
            px = round(jpy[d], 3)
            vol20: Optional[float] = None
            if idx > 0 and jpy[j_dates[idx - 1]] > 0:
                log_rets.append(math.log(px / jpy[j_dates[idx - 1]]))
                if len(log_rets) >= 20:
                    vol20 = round(statistics.stdev(log_rets[-20:]) * math.sqrt(252.0) * 100.0, 2)
            j_rows.append([d, px, vol20])
        latest = j_rows[-1]
        px_series = [r[1] for r in j_rows]
        p20 = j_rows[-21][1] if len(j_rows) >= 21 else j_rows[0][1]
        p60 = j_rows[-61][1] if len(j_rows) >= 61 else j_rows[0][1]
        carry_out = {
            "fields": ["date", "usdjpy", "vol_20d_pct"],
            "formula": "USD/JPY 现汇汇率与 20 日年化已实现波动率（日元急升叠加高波动通常对应套息平仓压力）",
            "source_provider": jpy_src,
            "as_of": latest[0],
            "latest": {
                "date": latest[0],
                "usdjpy": latest[1],
                "vol_20d_pct": latest[2],
                "chg_20d_pct": round((latest[1] / p20 - 1.0) * 100.0, 2) if p20 > 0 else None,
                "chg_60d_pct": round((latest[1] / p60 - 1.0) * 100.0, 2) if p60 > 0 else None,
                "percentile_3y": _percentile_rank(px_series[-756:], latest[1]),
            },
            "rows": j_rows[-1260:],
        }

    return credit_out, carry_out


# ============================================================================
# 5. CHINA LIQUIDITY, CREDIT, INFLATION & OFFICIAL RESERVES (Eastmoney Official)
# ============================================================================

def _fetch_em_report(
    report_name: str,
    sort_col: str,
    page_size: int = 80,
    filter_expr: str = "",
    http_get: Callable[..., str] = _http_get_text,
) -> List[Dict[str, Any]]:
    params = {
        "reportName": report_name,
        "columns": "ALL",
        "sortColumns": sort_col,
        "sortTypes": "-1",
        "pageNumber": "1",
        "pageSize": str(page_size),
    }
    if filter_expr:
        params["filter"] = filter_expr
    url = f"{EM_DATACENTER_URL}?{urllib.parse.urlencode(params)}"
    raw = http_get(url, headers={"Referer": "https://data.eastmoney.com/"}, timeout=12)
    payload = json.loads(raw)
    return (payload.get("result") or {}).get("data") or []


def fetch_cn_money_and_lpr(
    http_get: Callable[..., str] = _http_get_text,
) -> Tuple[Optional[Dict[str, Any]], Optional[Dict[str, Any]]]:
    ms_rows = _fetch_em_report("RPT_ECONOMY_CURRENCY_SUPPLY", "REPORT_DATE", page_size=72, http_get=http_get)
    lpr_rows = _fetch_em_report("RPTA_WEB_RATE", "TRADE_DATE", page_size=90, http_get=http_get)

    money_out: Optional[Dict[str, Any]] = None
    m_by_date: Dict[str, List[Any]] = {}
    for r in ms_rows:
        d = _parse_iso_date(r.get("REPORT_DATE"))
        m2_yoy = _safe_float(r.get("BASIC_CURRENCY_SAME"))
        m1_yoy = _safe_float(r.get("CURRENCY_SAME"))
        m2_amt = _safe_float(r.get("BASIC_CURRENCY"))
        m1_amt = _safe_float(r.get("CURRENCY"))
        if not d or m2_yoy is None or m1_yoy is None:
            continue
        scissors = round(m1_yoy - m2_yoy, 2)
        m2_tril = round(m2_amt / 10000.0, 2) if m2_amt is not None else None
        m1_tril = round(m1_amt / 10000.0, 2) if m1_amt is not None else None
        m_by_date[d] = [d, round(m2_yoy, 2), round(m1_yoy, 2), scissors, m2_tril, m1_tril]
    if len(m_by_date) >= 12:
        rows = [m_by_date[d] for d in sorted(m_by_date.keys())][-66:]
        latest = rows[-1]
        prev = rows[-2]
        sc_series = [r[3] for r in rows]
        money_out = {
            "fields": ["date", "m2_yoy", "m1_yoy", "m1_m2_scissors", "m2_trillion_cny", "m1_trillion_cny"],
            "formula": "M1 − M2 剪刀差 = M1 同比增速 − M2 同比增速（反映企业活期存款活化与实体货币流通速度）",
            "as_of": latest[0],
            "latest": {
                "date": latest[0],
                "month_label": latest[0][:7],
                "m2_yoy": latest[1],
                "m1_yoy": latest[2],
                "m1_m2_scissors": latest[3],
                "scissors_mom_pp": round(latest[3] - prev[3], 2),
                "m2_trillion_cny": latest[4],
                "m1_trillion_cny": latest[5],
                "scissors_pct_5y": _percentile_rank(sc_series, latest[3]),
            },
            "rows": rows,
        }

    lpr_out: Optional[Dict[str, Any]] = None
    l_by_date: Dict[str, List[Any]] = {}
    for r in lpr_rows:
        d = _parse_iso_date(r.get("TRADE_DATE"))
        l1 = _safe_float(r.get("LPR1Y"))
        l5 = _safe_float(r.get("LPR5Y"))
        if not d or l1 is None or l5 is None:
            continue
        l_by_date[d] = [d, round(l1, 2), round(l5, 2)]
    if len(l_by_date) >= 6:
        rows = [l_by_date[d] for d in sorted(l_by_date.keys())][-66:]
        latest = rows[-1]
        prev_12 = rows[-13] if len(rows) >= 13 else rows[0]
        lpr_out = {
            "fields": ["date", "lpr_1y", "lpr_5y"],
            "formula": "全国银行间同业拆借中心每月 20 日发布的 1 年期 / 5 年期以上贷款市场报价利率 (LPR)",
            "as_of": latest[0],
            "latest": {
                "date": latest[0],
                "lpr_1y": latest[1],
                "lpr_5y": latest[2],
                "lpr_1y_chg_1y_bp": round((latest[1] - prev_12[1]) * 100.0, 0),
                "lpr_5y_chg_1y_bp": round((latest[2] - prev_12[2]) * 100.0, 0),
            },
            "rows": rows,
        }

    return money_out, lpr_out


def fetch_cn_reserves(
    http_get: Callable[..., str] = _http_get_text,
) -> Optional[Dict[str, Any]]:
    """PBOC / SAFE Official Gold Reserves (USD 100M / 亿美元) & FX Reserves (USD 100M / 亿美元)."""
    raw_rows = _fetch_em_report("RPT_ECONOMY_GOLD_CURRENCY", "REPORT_DATE", page_size=72, http_get=http_get)
    by_date: Dict[str, List[Any]] = {}
    for r in raw_rows:
        d = _parse_iso_date(r.get("REPORT_DATE"))
        gold = _safe_float(r.get("GOLD_RESERVES"))
        fx = _safe_float(r.get("FOREX"))
        g_yoy = _safe_float(r.get("GOLD_RESERVES_SAME"))
        g_mom = _safe_float(r.get("GOLD_RESERVES_SEQUENTIAL"))
        if not d or gold is None or fx is None or gold <= 0 or fx <= 0:
            continue
        share = round(gold / (gold + fx) * 100.0, 2)
        by_date[d] = [
            d,
            round(gold, 2),
            round(fx, 2),
            share,
            round(g_yoy, 2) if g_yoy is not None else None,
            round(g_mom, 2) if g_mom is not None else None,
        ]
    if len(by_date) < 12:
        return None
    dates = sorted(by_date.keys())[-66:]
    rows: List[List[Any]] = []
    for i, d in enumerate(dates):
        rec = list(by_date[d])
        delta_yi = round(rec[1] - by_date[dates[i - 1]][1], 2) if i > 0 else None
        rec.append(delta_yi)
        rows.append(rec)

    latest = rows[-1]
    prev_12 = rows[-13] if len(rows) >= 13 else rows[0]
    return {
        "fields": ["date", "gold_usd_yi", "forex_usd_yi", "gold_share_pct", "gold_yoy_pct", "gold_mom_pct", "gold_delta_usd_yi"],
        "formula": "国家外汇管理局官方口径：黄金储备市值（亿美元）÷（黄金储备 + 外汇储备），月度公布",
        "as_of": latest[0],
        "latest": {
            "date": latest[0],
            "month_label": latest[0][:7],
            "gold_usd_yi": latest[1],
            "forex_usd_yi": latest[2],
            "gold_share_pct": latest[3],
            "gold_yoy_pct": latest[4],
            "gold_mom_pct": latest[5],
            "gold_delta_usd_yi": latest[6],
            "gold_share_chg_1y_pp": round(latest[3] - prev_12[3], 2),
        },
        "rows": rows,
    }


def fetch_cn_inflation_pmi(
    http_get: Callable[..., str] = _http_get_text,
) -> Optional[Dict[str, Any]]:
    cpi_rows = _fetch_em_report("RPT_ECONOMY_CPI", "REPORT_DATE", page_size=72, http_get=http_get)
    ppi_rows = _fetch_em_report("RPT_ECONOMY_PPI", "REPORT_DATE", page_size=72, http_get=http_get)
    pmi_rows = _fetch_em_report("RPT_ECONOMY_PMI", "REPORT_DATE", page_size=72, http_get=http_get)

    cpi_map = {
        d: round(v, 2)
        for r in cpi_rows
        if (d := _parse_iso_date(r.get("REPORT_DATE"))) and (v := _safe_float(r.get("NATIONAL_SAME"))) is not None
    }
    ppi_map = {
        d: round(v, 2)
        for r in ppi_rows
        if (d := _parse_iso_date(r.get("REPORT_DATE"))) and (v := _safe_float(r.get("BASE_SAME"))) is not None
    }
    pmi_map = {
        d: (round(m, 2), round(nm, 2) if nm is not None else None)
        for r in pmi_rows
        if (d := _parse_iso_date(r.get("REPORT_DATE")))
        and (m := _safe_float(r.get("MAKE_INDEX"))) is not None
        for nm in [_safe_float(r.get("NMAKE_INDEX"))]
    }
    all_dates = sorted(set(cpi_map.keys()) | set(ppi_map.keys()) | set(pmi_map.keys()))[-66:]
    if len(all_dates) < 12:
        return None
    rows = []
    for d in all_dates:
        pmi_pair = pmi_map.get(d) or (None, None)
        rows.append([d, cpi_map.get(d), ppi_map.get(d), pmi_pair[0], pmi_pair[1]])

    latest_cpi_d = max(cpi_map.keys(), default=None)
    latest_ppi_d = max(ppi_map.keys(), default=None)
    latest_pmi_d = max(pmi_map.keys(), default=None)
    as_of = max([d for d in (latest_cpi_d, latest_ppi_d, latest_pmi_d) if d], default=None)
    return {
        "fields": ["date", "cpi_yoy", "ppi_yoy", "pmi_mfg", "pmi_non_mfg"],
        "formula": "国家统计局月度官方数据：居民消费价格指数 CPI 同比、工业生产者出厂价格 PPI 同比与制造业 PMI",
        "as_of": as_of,
        "latest": {
            "date": as_of,
            "month_label": as_of[:7] if as_of else None,
            "cpi_yoy": cpi_map.get(latest_cpi_d) if latest_cpi_d else None,
            "ppi_yoy": ppi_map.get(latest_ppi_d) if latest_ppi_d else None,
            "pmi_mfg": pmi_map[latest_pmi_d][0] if latest_pmi_d else None,
            "pmi_non_mfg": pmi_map[latest_pmi_d][1] if latest_pmi_d else None,
        },
        "rows": rows,
    }


def fetch_cn_shibor_and_margin(
    http_get: Callable[..., str] = _http_get_text,
) -> Tuple[Optional[Dict[str, Any]], Optional[Dict[str, Any]]]:
    shibor_on_rows = _fetch_em_report(
        "RPT_IMP_INTRESTRATEN",
        "REPORT_DATE",
        page_size=400,
        filter_expr='(MARKET_CODE="001")(CURRENCY_CODE="CNY")(INDICATOR_ID="001")',
        http_get=http_get,
    )
    shibor_1w_rows = _fetch_em_report(
        "RPT_IMP_INTRESTRATEN",
        "REPORT_DATE",
        page_size=400,
        filter_expr='(MARKET_CODE="001")(CURRENCY_CODE="CNY")(INDICATOR_ID="002")',
        http_get=http_get,
    )
    margin_rows = _fetch_em_report("RPTA_RZRQ_LSHJ", "DIM_DATE", page_size=500, http_get=http_get)

    on_map = {
        d: round(v, 3)
        for r in shibor_on_rows
        if (d := _parse_iso_date(r.get("REPORT_DATE"))) and (v := _safe_float(r.get("IR_RATE"))) is not None
    }
    w1_map = {
        d: round(v, 3)
        for r in shibor_1w_rows
        if (d := _parse_iso_date(r.get("REPORT_DATE"))) and (v := _safe_float(r.get("IR_RATE"))) is not None
    }
    shibor_out: Optional[Dict[str, Any]] = None
    s_dates = sorted(set(on_map.keys()) | set(w1_map.keys()))[-380:]
    if len(s_dates) >= 20:
        rows = [[d, on_map.get(d), w1_map.get(d)] for d in s_dates]
        latest = rows[-1]
        on_vals = [r[1] for r in rows if r[1] is not None]
        shibor_out = {
            "fields": ["date", "shibor_on", "shibor_1w"],
            "formula": "上海银行间同业拆放利率 (SHIBOR) 隔夜与 1 周品种，反映银行体系短期流动性松紧",
            "as_of": latest[0],
            "latest": {
                "date": latest[0],
                "shibor_on": latest[1],
                "shibor_1w": latest[2],
                "on_avg_20d": round(sum(on_vals[-20:]) / len(on_vals[-20:]), 3) if len(on_vals) >= 20 else None,
            },
            "rows": rows,
        }

    margin_out: Optional[Dict[str, Any]] = None
    m_by_date: Dict[str, List[Any]] = {}
    for r in margin_rows:
        d = _parse_iso_date(r.get("DIM_DATE"))
        rzye = _safe_float(r.get("RZYE"))
        ratio = _safe_float(r.get("RZYEZB"))
        rzmre = _safe_float(r.get("RZMRE"))
        if not d or rzye is None or rzye <= 0:
            continue
        m_by_date[d] = [
            d,
            round(rzye / 1e8, 2),
            round(ratio, 3) if ratio is not None else None,
            round(rzmre / 1e8, 2) if rzmre is not None else None,
        ]
    if len(m_by_date) >= 20:
        rows = [m_by_date[d] for d in sorted(m_by_date.keys())][-480:]
        latest = rows[-1]
        prev = rows[-2]
        prev_20 = rows[-21] if len(rows) >= 21 else rows[0]
        bals = [r[1] for r in rows]
        margin_out = {
            "fields": ["date", "margin_bal_yi", "margin_ratio_pct", "margin_buy_yi"],
            "formula": "沪深两市每日融资余额（亿元）及其占流通市值比例（%），反映境内场内杠杆偏好",
            "as_of": latest[0],
            "latest": {
                "date": latest[0],
                "margin_bal_yi": latest[1],
                "margin_bal_tril": round(latest[1] / 10000.0, 3),
                "margin_ratio_pct": latest[2],
                "margin_buy_yi": latest[3],
                "chg_1d_yi": round(latest[1] - prev[1], 2),
                "chg_20d_yi": round(latest[1] - prev_20[1], 2),
                "percentile_2y": _percentile_rank(bals, latest[1]),
            },
            "rows": rows,
        }

    return shibor_out, margin_out


# ============================================================================
# PRESERVATION, KPI SUMMARY & MAIN COLLECTOR ENTRYPOINT
# ============================================================================

def _merge_subseries(
    key: str,
    fresh: Optional[Dict[str, Any]],
    previous_macro: Optional[Dict[str, Any]],
    meta_cfg: Tuple[str, str, str, str],
    ref_date: date,
) -> Tuple[Optional[Dict[str, Any]], Dict[str, Any]]:
    """
    Prefer fresh verified series unless missing or regressed vs previous_macro.
    Returns (chosen_series, source_health_entry).
    """
    name, authority, freq, url = meta_cfg
    prev_series = ((previous_macro or {}).get("series") or {}).get(key)
    prev_as_of = (prev_series or {}).get("as_of")
    fresh_as_of = (fresh or {}).get("as_of")

    if fresh and fresh_as_of and (not prev_as_of or fresh_as_of >= prev_as_of):
        stale = _is_stale_for_freq(fresh_as_of, freq, ref_date)
        return fresh, _source_entry(
            key, name, authority, freq, fresh_as_of,
            "stale" if stale else "ok", url,
            note="数据日期超出常规发布周期" if stale else "",
        )

    if prev_series and prev_as_of:
        reason = (f"上游有效日期回退至 {fresh_as_of}，保留上次核验记录（{prev_as_of}）"
                  if fresh_as_of and fresh_as_of < prev_as_of else "上游暂不可达，保留上次核验记录")
        return prev_series, _source_entry(key, name, authority, freq, prev_as_of, "stale", url, note=reason)

    return None, _source_entry(key, name, authority, freq, None, "missing", url, note="本次采集未取得有效记录")


def build_macro_kpis(series: Dict[str, Optional[Dict[str, Any]]]) -> List[Dict[str, Any]]:
    kpis: List[Dict[str, Any]] = []

    liq = series.get("us_net_liquidity")
    if liq and liq.get("latest"):
        x = liq["latest"]
        d4 = x.get("delta_4w_b")
        lvl = "high" if (d4 is not None and d4 >= 50) else ("low" if (d4 is not None and d4 <= -50) else "neutral")
        badge = "4周扩张" if lvl == "high" else ("4周收缩" if lvl == "low" else "平稳区间")
        kpis.append({
            "id": "us_net_liquidity",
            "title": "美元净流动性 (SOMA−TGA−RRP)",
            "value": f"${x['net_liq_t']:.3f}T",
            "sub": f"4周变动 {d4:+.1f}B · TGA ${x['tga_b']:.0f}B · RRP ${x['rrp_b']:.1f}B" if d4 is not None else f"SOMA ${x['soma_t']:.3f}T",
            "badge": badge,
            "level": lvl,
            "frequency": "weekly",
            "frequency_label": "周频",
            "as_of": x["date"],
            "authority": "纽约联储 SOMA + 美国财政部 DTS",
        })

    ry = series.get("us_real_yields")
    if ry and ry.get("latest"):
        x = ry["latest"]
        r10 = x["real_10y"]
        lvl = "high" if r10 >= 2.2 else ("low" if r10 <= 1.0 else "neutral")
        badge = "高实际利率" if lvl == "high" else ("宽松区间" if lvl == "low" else "中性区间")
        kpis.append({
            "id": "us_real_yields",
            "title": "美国 10Y 实际利率 / 通胀预期",
            "value": f"{r10:.2f}%",
            "sub": f"10Y Breakeven {x['breakeven_10y']:.2f}% · 20日 {x['real_10y_chg_20d_bp']:+.1f}bp",
            "badge": badge,
            "level": lvl,
            "frequency": "daily",
            "frequency_label": "日频",
            "as_of": x["date"],
            "authority": "美国财政部 TIPS 官方曲线",
        })

    fund = series.get("us_funding")
    if fund and fund.get("latest"):
        x = fund["latest"]
        sp = x["sofr_effr_bp"]
        lvl = "high" if sp >= 12 else ("neutral" if sp >= 5 else "ok")
        badge = "资金偏紧" if lvl == "high" else ("温和波动" if lvl == "neutral" else "流动性平稳")
        t_str = f" · 目标 {x['target_from']:.2f}-{x['target_to']:.2f}%" if x.get("target_from") is not None else ""
        kpis.append({
            "id": "us_funding",
            "title": "美元隔夜融资 (SOFR − EFFR)",
            "value": f"{sp:+.1f} bp",
            "sub": f"SOFR {x['sofr']:.2f}% · EFFR {x['effr']:.2f}%{t_str}",
            "badge": badge,
            "level": lvl,
            "frequency": "daily",
            "frequency_label": "日频",
            "as_of": x["date"],
            "authority": "纽约联储参考利率 API",
        })

    cn_m = series.get("cn_money_supply")
    cn_l = series.get("cn_lpr")
    if cn_m and cn_m.get("latest"):
        x = cn_m["latest"]
        sc = x["m1_m2_scissors"]
        lvl = "high" if sc >= 0 else ("low" if sc <= -4.0 else "neutral")
        badge = "资金活化" if lvl == "high" else ("剪刀差偏深" if lvl == "low" else "温和修复")
        lpr_str = f" · LPR 1Y/5Y {cn_l['latest']['lpr_1y']:.2f}%/{cn_l['latest']['lpr_5y']:.2f}%" if (cn_l and cn_l.get("latest")) else ""
        kpis.append({
            "id": "cn_money_supply",
            "title": "中国 M1 − M2 剪刀差 & LPR",
            "value": f"{sc:+.2f} pp",
            "sub": f"M1 {x['m1_yoy']:.1f}% / M2 {x['m2_yoy']:.1f}%{lpr_str}",
            "badge": badge,
            "level": lvl,
            "frequency": "monthly",
            "frequency_label": "月频",
            "as_of": x["month_label"],
            "authority": "中国人民银行 / 东财数据中心",
        })

    cn_r = series.get("cn_reserves")
    if cn_r and cn_r.get("latest"):
        x = cn_r["latest"]
        sh = x["gold_share_pct"]
        chg1y = x.get("gold_share_chg_1y_pp")
        lvl = "high" if (chg1y is not None and chg1y >= 0.5) else "neutral"
        badge = "占比走升" if lvl == "high" else "结构平稳"
        kpis.append({
            "id": "cn_reserves",
            "title": "中国官方黄金储备 & 外储占比",
            "value": f"{sh:.2f}%",
            "sub": f"黄金估值 ${x['gold_usd_yi']:.1f}亿 · 外储 ${x['forex_usd_yi']:.0f}亿",
            "badge": badge,
            "level": lvl,
            "frequency": "monthly",
            "frequency_label": "月频",
            "as_of": x["month_label"],
            "authority": "国家外汇管理局 (SAFE)",
        })

    carry = series.get("jp_carry")
    credit = series.get("us_credit_ratio")
    if carry and carry.get("latest"):
        x = carry["latest"]
        vol = x.get("vol_20d_pct")
        lvl = "high" if (vol is not None and vol >= 13.0) else ("neutral" if (vol is not None and vol >= 9.0) else "ok")
        badge = "高波动警示" if lvl == "high" else ("波动抬升" if lvl == "neutral" else "波动平稳")
        cr_str = f" · HYG/IEF {credit['latest']['ratio']:.3f}" if (credit and credit.get("latest")) else ""
        kpis.append({
            "id": "jp_carry",
            "title": "日元套息锚 (USD/JPY) & 波动率",
            "value": f"{x['usdjpy']:.2f}",
            "sub": f"20日年化波动 {vol:.1f}%{cr_str}" if vol is not None else f"20日变动 {x.get('chg_20d_pct', 0):+.2f}%{cr_str}",
            "badge": badge,
            "level": lvl,
            "frequency": "daily",
            "frequency_label": "日频",
            "as_of": x["date"],
            "authority": "Yahoo Finance 日线 / 信用比 HYG÷IEF",
        })

    return kpis


def collect_macro_liquidity(
    previous_macro: Optional[Dict[str, Any]] = None,
    *,
    collected_at: Optional[datetime] = None,
    http_get: Callable[..., str] = _http_get_text,
) -> Tuple[Dict[str, Any], Dict[str, Any]]:
    """
    Run all verified official macro collectors concurrently and return:
      (macro_payload_for_macro_json, source_meta_entry_for_latest_json)
    """
    now_dt = collected_at or datetime.now(BJT)
    ref_date = now_dt.date()
    start_5y = (ref_date - timedelta(days=365 * 5 + 45)).isoformat()
    start_3y = (ref_date - timedelta(days=365 * 3 + 30)).isoformat()
    years = list(range(ref_date.year - 4, ref_date.year + 1))

    raw: Dict[str, Any] = {}

    def _safe_run(fn: Callable[[], Any]) -> Any:
        try:
            return fn()
        except Exception as exc:
            print(f"[macro] collector warning ({getattr(fn, '__name__', 'task')}): {exc}")
            return None

    with ThreadPoolExecutor(max_workers=8) as ex:
        f_soma = ex.submit(_safe_run, lambda: fetch_nyfed_soma(start_5y, http_get=http_get))
        f_tga = ex.submit(_safe_run, lambda: fetch_fiscal_tga(start_5y, http_get=http_get))
        f_rrp = ex.submit(_safe_run, lambda: fetch_nyfed_rrp(start_5y, http_get=http_get))
        f_real = ex.submit(_safe_run, lambda: fetch_us_real_and_breakeven(years, http_get=http_get))
        f_fund = ex.submit(_safe_run, lambda: fetch_us_funding_stress(start_3y, http_get=http_get))
        f_cr_ca = ex.submit(_safe_run, lambda: fetch_credit_and_carry(http_get=http_get))
        f_cn_ml = ex.submit(_safe_run, lambda: fetch_cn_money_and_lpr(http_get=http_get))
        f_cn_res = ex.submit(_safe_run, lambda: fetch_cn_reserves(http_get=http_get))
        f_cn_inf = ex.submit(_safe_run, lambda: fetch_cn_inflation_pmi(http_get=http_get))
        f_cn_sm = ex.submit(_safe_run, lambda: fetch_cn_shibor_and_margin(http_get=http_get))

        soma_map = f_soma.result() or {}
        tga_map = f_tga.result() or {}
        rrp_map = f_rrp.result() or {}
        raw["us_net_liquidity"] = build_us_net_liquidity(soma_map, tga_map, rrp_map)
        raw["us_real_yields"] = f_real.result()
        raw["us_funding"] = f_fund.result()
        credit_out, carry_out = f_cr_ca.result() or (None, None)
        raw["us_credit_ratio"] = credit_out
        raw["jp_carry"] = carry_out
        cn_money, cn_lpr = f_cn_ml.result() or (None, None)
        raw["cn_money_supply"] = cn_money
        raw["cn_lpr"] = cn_lpr
        raw["cn_reserves"] = f_cn_res.result()
        raw["cn_inflation_pmi"] = f_cn_inf.result()
        cn_shibor, cn_margin = f_cn_sm.result() or (None, None)
        raw["cn_shibor"] = cn_shibor
        raw["cn_margin"] = cn_margin

    catalog = {
        "us_net_liquidity": ("美元净流动性 (SOMA−TGA−RRP)", "纽约联储 + 美国财政部 Fiscal Data", "weekly", "https://markets.newyorkfed.org/"),
        "us_real_yields": ("美国 TIPS 实际利率与通胀预期", "美国财政部 Daily Real Yield Curve", "daily", "https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView?type=daily_treasury_real_yield_curve"),
        "us_funding": ("美元隔夜资金面 (SOFR / EFFR)", "纽约联储 Reference Rates API", "daily", "https://www.newyorkfed.org/markets/reference-rates/sofr"),
        "us_credit_ratio": ("美国高收益信用偏好 (HYG/IEF)", "Yahoo Finance 官方日线比值", "daily", "https://finance.yahoo.com/quote/HYG/"),
        "jp_carry": ("日元套息交易锚 (USD/JPY)", "Yahoo Finance 外汇日线", "daily", "https://finance.yahoo.com/quote/JPY%3DX/"),
        "cn_money_supply": ("中国货币供应量 (M1 / M2)", "中国人民银行 / 东财数据中心", "monthly", "https://www.pbc.gov.cn/"),
        "cn_lpr": ("中国贷款市场报价利率 (LPR)", "全国银行间同业拆借中心 / 东财", "monthly", "https://www.chinamoney.com.cn/chinese/bklpr/"),
        "cn_reserves": ("中国官方黄金与外汇储备", "国家外汇管理局 (SAFE)", "monthly", "https://www.safe.gov.cn/"),
        "cn_inflation_pmi": ("中国通胀与景气 (CPI / PPI / PMI)", "国家统计局 (NBS)", "monthly", "https://www.stats.gov.cn/"),
        "cn_shibor": ("银行间同业拆放利率 (SHIBOR)", "全国银行间同业拆借中心", "daily", "https://www.shibor.org/"),
        "cn_margin": ("A 股沪深两融余额", "上交所 / 深交所融资融券统计", "daily", "https://data.eastmoney.com/rzrq/total.html"),
    }

    series_out: Dict[str, Optional[Dict[str, Any]]] = {}
    sub_sources: List[Dict[str, Any]] = []
    for key, cfg in catalog.items():
        chosen, src_info = _merge_subseries(key, raw.get(key), previous_macro, cfg, ref_date)
        series_out[key] = chosen
        sub_sources.append(src_info)

    ok_count = sum(1 for s in sub_sources if s["status"] == "ok")
    stale_ids = [s["name"] for s in sub_sources if s["status"] == "stale"]
    missing_ids = [s["name"] for s in sub_sources if s["status"] == "missing"]
    all_dates = [s["as_of"] for s in sub_sources if s.get("as_of")]
    latest_as_of = max(all_dates) if all_dates else None

    if ok_count == len(sub_sources):
        overall_status = "ok"
    elif ok_count == 0 and not stale_ids:
        overall_status = "missing"
    elif missing_ids:
        overall_status = "partial"
    else:
        overall_status = "stale"

    missing_fields: List[str] = []
    if missing_ids:
        missing_fields.append(f"缺失({len(missing_ids)}/{len(sub_sources)}项)")
    if stale_ids:
        missing_fields.append(f"沿用缓存/滞后({len(stale_ids)}项)")

    fetched_iso = now_dt.isoformat(timespec="seconds")
    kpis = build_macro_kpis(series_out)
    macro_payload = {
        "schema_version": SCHEMA_VERSION,
        "updated_at": fetched_iso,
        "as_of": latest_as_of,
        "status": overall_status,
        "coverage": {"ok": ok_count, "stale": len(stale_ids), "missing": len(missing_ids), "total": len(sub_sources)},
        "kpis": kpis,
        "series": series_out,
        "sources": sub_sources,
    }
    source_meta = {
        "name": f"纽约联储 + 美国财政部 + 央行/外管局/统计局 ({ok_count}/{len(sub_sources)} 项正常)",
        "status": overall_status,
        "missing_fields": missing_fields,
        "as_of": latest_as_of,
        "fetched_at": fetched_iso,
        "coverage": macro_payload["coverage"],
    }
    return macro_payload, source_meta
