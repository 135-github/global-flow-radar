"""
Global Flow Radar v4 — Multi-Source Daily OHLCV & Official ETF NAV Providers (A4 / A5 / A7)

Returns uniform plain-Python OHLCV bars: `[[date, open, high, low, close, volume], ...]`
sorted ascending and deduplicated by date, plus a human-readable source tag.
Uses `requests` when installed and cleanly falls back to stdlib `urllib.request`.
"""

from __future__ import annotations

import csv
import io
import json
import math
import re
import sys
import time
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Tuple
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sessions import DATES, OVERNIGHT, overnight_session
from engines.recovery import nav_row, positive

BJT = timezone(timedelta(hours=8))
BROWSER_UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
)


def _safe_float(val: Any) -> Optional[float]:
    if val is None or isinstance(val, bool):
        return None
    if isinstance(val, (int, float)):
        return None if (math.isnan(val) or math.isinf(val)) else float(val)
    s = str(val).strip().replace(",", "").replace("%", "")
    if not s or s.lower() in ("nan", "none", "null", "—", "-", "--", "."):
        return None
    try:
        out = float(s)
        return None if (math.isnan(out) or math.isinf(out)) else out
    except ValueError:
        return None


def _http_get_text(url: str, headers: Optional[Dict[str, str]] = None, timeout: int = 12) -> str:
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


_CN_ETF_CODE_RE = re.compile(r"^(15|51|56|58)\d{4}$")
_CLEAN_SPLIT_FACTORS = (100.0, 10.0, 5.0, 4.0, 3.0, 2.0, 0.5, 1.0 / 3.0, 0.25, 0.2, 0.1, 0.01)


def _snap_split_factor(raw_ratio: float, tol: float = 0.09) -> float:
    """Snap an observed split/consolidation ratio to a canonical integer/reciprocal factor when close."""
    if raw_ratio <= 0:
        return 1.0
    for f in _CLEAN_SPLIT_FACTORS:
        if abs(raw_ratio - f) / f <= tol:
            return f
    return raw_ratio


def sanitize_cn_etf_splits_and_spikes(
    bars: List[List[Any]],
    symbol_id: str,
) -> List[List[Any]]:
    """
    Repair unadjusted split/consolidation cliffs and single-day Yahoo Finance scale-glitch spikes
    on China A-share ETFs (SSE/SZSE 15xxxx/51xxxx/56xxxx/58xxxx), where strict exchange daily price
    limits (±10% / ±20%) make genuine >+45% or <-35% 1-day close jumps mathematically impossible.
      - Pass 1: Repair isolated 1-bar scale spikes that immediately revert on the next bar (e.g.
        Yahoo mixing one unadjusted 2x/4x/0.5x bar right after a 2:1 or 4:1 ETF split).
      - Pass 2: Walk backward from the latest live price and backward-adjust persistent unadjusted
        step splits or 1:100 face-value conversions so historical series match current price scale.
    Non-CN-ETF symbols (e.g. VIX, US/HK/FX/Commodities) are returned untouched.
    """
    if not bars or len(bars) < 3 or not _CN_ETF_CODE_RE.match(str(symbol_id or "").strip()):
        return bars

    out = [[b[0], float(b[1]), float(b[2]), float(b[3]), float(b[4]), int(round(max(0.0, float(b[5] or 0))))] for b in bars]

    # Pass 1: Isolated 1-bar scale-factor revert glitch repair
    for i in range(1, len(out) - 1):
        c_prev = out[i - 1][4]
        c_cur = out[i][4]
        c_next = out[i + 1][4]
        if c_prev <= 0 or c_cur <= 0 or c_next <= 0:
            continue
        r1 = c_cur / c_prev
        r_back = c_next / c_prev
        if (r1 > 1.45 or r1 < 0.65) and (0.78 <= r_back <= 1.28):
            scale = _snap_split_factor(r1, tol=0.14)
            if scale > 0 and scale != 1.0:
                o_new = out[i][1] / scale
                h_new = out[i][2] / scale
                l_new = out[i][3] / scale
                c_new = c_cur / scale
                dec = 3 if c_new < 20 else 2
                o_r, c_r = round(o_new, dec), round(c_new, dec)
                h_r = round(max(h_new, o_r, c_r), dec)
                l_r = round(min(l_new, o_r, c_r), dec)
                out[i] = [out[i][0], o_r, h_r, l_r, c_r, int(round(out[i][5] * scale))]

    # Pass 2: Backward-adjust persistent unadjusted step splits / consolidations
    # Walking backward keeps the latest live close at exact current market scale.
    for i in range(len(out) - 1, 0, -1):
        c_prev = out[i - 1][4]
        c_cur = out[i][4]
        o_cur = out[i][1]
        if c_prev <= 0 or c_cur <= 0:
            continue
        r_close = c_cur / c_prev
        if r_close > 1.45 or r_close < 0.65:
            # Prefer open[i]/close[i-1] to isolate pure split factor from intraday trading noise
            raw_ratio = (o_cur / c_prev) if o_cur > 0 else r_close
            factor = _snap_split_factor(raw_ratio, tol=0.09)
            if factor > 0 and factor != 1.0:
                for j in range(i):
                    o_j = out[j][1] * factor
                    h_j = out[j][2] * factor
                    l_j = out[j][3] * factor
                    c_j = out[j][4] * factor
                    dec = 3 if c_j < 20 else 2
                    o_r, c_r = round(o_j, dec), round(c_j, dec)
                    h_r = round(max(h_j, o_r, c_r), dec)
                    l_r = round(min(l_j, o_r, c_r), dec)
                    v_r = int(round(out[j][5] / factor)) if out[j][5] > 0 else 0
                    out[j] = [out[j][0], o_r, h_r, l_r, c_r, v_r]

    return out


def _normalize_bars(raw_bars: List[List[Any]], has_volume: bool = True, *, etf_ticks=False) -> List[List[Any]]:
    """Deduplicate by YYYY-MM-DD, drop invalid closes, coerce OHLCV, and sort ascending."""
    by_date: Dict[str, List[Any]] = {}
    for row in raw_bars or []:
        if not row or len(row) < 5:
            continue
        d = str(row[0]).strip()[:10]
        if len(d) != 10 or d[4] != "-" or d[7] != "-":
            continue
        c = _safe_float(row[4])
        if c is None or c <= 0:
            continue
        o = _safe_float(row[1])
        h = _safe_float(row[2])
        l = _safe_float(row[3])
        if o is None or o <= 0:
            o = c
        if h is None or h <= 0:
            h = max(o, c)
        if l is None or l <= 0:
            l = min(o, c)
        # Enforce mathematical OHLC envelope invariant (H >= max(O, C) and L <= min(O, C))
        # so raw upstream FX glitches (e.g. Yahoo CNY=X where High < Open or Low > Close) never leak
        h = max(h, o, c)
        l = min(l, o, c)
        dec = 3 if etf_ticks or c < 20 else 2
        v_raw = _safe_float(row[5]) if (has_volume and len(row) > 5) else 0.0
        vol = int(round(max(0.0, v_raw or 0.0)))
        o_r, c_r = round(o, dec), round(c, dec)
        h_r = round(max(h, o_r, c_r), dec)
        l_r = round(min(l, o_r, c_r), dec)
        by_date[d] = [d, o_r, h_r, l_r, c_r, vol]
    return [by_date[d] for d in sorted(by_date.keys())]


# ============================================================================
# A7: DAILY OHLCV PROVIDERS (Yahoo / Yahoo Direct / Tencent / FRED / Eastmoney)
# ============================================================================

def fetch_yfinance_daily(symbol: str, period: str = "5y", has_volume: bool = True) -> List[List[Any]]:
    import yfinance as yf  # type: ignore

    hist = yf.Ticker(symbol).history(period=period)
    if hist is None or len(hist) < 2:
        return []
    hist = hist.dropna(subset=["Close"])
    raw: List[List[Any]] = []
    for idx_dt, r in hist.iterrows():
        ds = idx_dt.strftime("%Y-%m-%d")
        raw.append([ds, r.get("Open"), r.get("High"), r.get("Low"), r.get("Close"), r.get("Volume", 0)])
    return _normalize_bars(raw, has_volume=has_volume)


def fetch_yahoo_direct_chart_daily(
    symbol: str,
    range_str: str = "5y",
    has_volume: bool = True,
    timeout: int = 12,
    http_get: Callable[..., str] = _http_get_text,
) -> List[List[Any]]:
    """Direct Yahoo v8 chart endpoint (bypasses yfinance library if its crumb/parser breaks)."""
    encoded = urllib.parse.quote(symbol, safe="")
    url = f"https://query2.finance.yahoo.com/v8/finance/chart/{encoded}?range={range_str}&interval=1d&includeAdjustedClose=true"
    payload = json.loads(http_get(url, timeout=timeout))
    results = (payload.get("chart") or {}).get("result") or []
    if not results:
        return []
    res = results[0]
    ts_list = res.get("timestamp") or []
    meta = res.get("meta") or {}
    # Current gmtoffset must not be applied to timestamps from a different DST period.
    try:
        zone = ZoneInfo(meta["exchangeTimezoneName"])
    except (KeyError, ValueError, TypeError, ZoneInfoNotFoundError):
        zone = timezone(timedelta(seconds=int(meta.get("gmtoffset") or 0)))
    quote = ((res.get("indicators") or {}).get("quote") or [{}])[0]
    opens = quote.get("open") or []
    highs = quote.get("high") or []
    lows = quote.get("low") or []
    closes = quote.get("close") or []
    vols = quote.get("volume") or []
    adj_list = ((res.get("indicators") or {}).get("adjclose") or [{}])[0].get("adjclose") or []

    raw: List[List[Any]] = []
    for i, ts in enumerate(ts_list):
        if ts is None:
            continue
        c = _safe_float(closes[i] if i < len(closes) else None)
        if c is None or c <= 0:
            continue
        adj = _safe_float(adj_list[i] if i < len(adj_list) else None)
        ratio = (adj / c) if (adj is not None and adj > 0) else 1.0
        o = _safe_float(opens[i] if i < len(opens) else None)
        h = _safe_float(highs[i] if i < len(highs) else None)
        l = _safe_float(lows[i] if i < len(lows) else None)
        v = _safe_float(vols[i] if i < len(vols) else None) or 0.0
        dt = datetime.fromtimestamp(int(ts), tz=zone).strftime("%Y-%m-%d")
        raw.append([
            dt,
            (o * ratio) if o is not None else c * ratio,
            (h * ratio) if h is not None else c * ratio,
            (l * ratio) if l is not None else c * ratio,
            c * ratio,
            v,
        ])
    return _normalize_bars(raw, has_volume=has_volume)


def fetch_tencent_fqkline_daily(
    qt_kline_sym: str,
    years: int = 5,
    vol_mult: float = 1.0,
    has_volume: bool = True,
    timeout: int = 12,
    now_dt: Optional[datetime] = None,
    http_get: Callable[..., str] = _http_get_text,
    adjusted: bool = True,
    recent: int = 0,
) -> List[List[Any]]:
    """
    Fetch multi-year forward-adjusted daily OHLCV from Tencent web.ifzq.gtimg.cn.
    Field order in Tencent fqkline: `[date, OPEN, CLOSE, HIGH, LOW, VOLUME, ...]`.
    """
    if not qt_kline_sym:
        return []
    cur = now_dt or datetime.now(BJT)
    start_year = cur.year - max(1, years)
    chunks: List[Tuple[str, str]] = []
    y = start_year
    # Use 2-year chunks (~485 trading days) so Tencent's per-request ~640-bar cap never clips the latest day
    if recent:
        chunks.append(("", ""))
    while not recent and y <= cur.year:
        y_end = min(cur.year, y + 1)
        chunks.append((f"{y}-01-01", f"{y_end}-12-31"))
        y = y_end + 1

    raw: List[List[Any]] = []
    enc = urllib.parse.quote(qt_kline_sym, safe=".")
    for beg, end in chunks:
        mode = "qfq" if adjusted else ""
        url = f"https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param={enc},day,{beg},{end},{recent or 640},{mode}"
        payload = None
        for attempt in range(2):
            try:
                payload = json.loads(http_get(url, headers={"Referer": "https://gu.qq.com/"}, timeout=timeout))
                break
            except Exception:
                if attempt == 0 and not recent:
                    time.sleep(0.5)
                else:
                    raise
        node = ((payload or {}).get("data") or {}).get(qt_kline_sym) or {}
        # Never silently accept a forward-adjusted series for a raw close.
        rows = (node.get("qfqday") if adjusted else None) or node.get("day") or []
        seen = set()
        for r in rows:
            if not isinstance(r, list) or len(r) < 5:
                continue
            v = _safe_float(r[5] if len(r) > 5 else 0) or 0.0
            if recent:
                # Do not repair malformed or ambiguous quotes before checking continuity.
                o, c, h, low = map(_safe_float, r[1:5])
                if (r[0] in seen or any(x is None or x <= 0 for x in (o, c, h, low))
                        or not low <= min(o, c) <= max(o, c) <= h):
                    return []
                seen.add(r[0])
            # Map Tencent [date, O, C, H, L, V] -> standard [date, O, H, L, C, V * vol_mult]
            raw.append([r[0], r[1], r[3], r[4], r[2], v * vol_mult])
    bars = _normalize_bars(raw, has_volume=has_volume, etf_ticks=not adjusted)
    cutoff = (cur - timedelta(days=years * 366 + 10)).strftime("%Y-%m-%d")
    return [b for b in bars if b[0] >= cutoff]


def fetch_fred_series_daily(
    series_id: str,
    years: int = 5,
    timeout: int = 12,
    now_dt: Optional[datetime] = None,
    http_get: Callable[..., str] = _http_get_text,
) -> List[List[Any]]:
    """Fetch FRED daily observations for series with a matching definition, such as VIX."""
    if not series_id:
        return []
    cur = now_dt or datetime.now(BJT)
    cosd = (cur - timedelta(days=years * 366 + 10)).strftime("%Y-%m-%d")
    url = f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={urllib.parse.quote(series_id)}&cosd={cosd}"
    text = http_get(url, timeout=timeout)
    reader = csv.reader(io.StringIO(text))
    next(reader, None)
    raw: List[List[Any]] = []
    for parts in reader:
        if len(parts) < 2:
            continue
        v = _safe_float(parts[1])
        if v is not None and v > 0:
            raw.append([parts[0], v, v, v, v, 0])
    return _normalize_bars(raw, has_volume=False)


def fetch_eastmoney_daily(
    secid: str,
    years: int = 5,
    vol_mult: float = 100.0,
    has_volume: bool = True,
    timeout: int = 8,
    now_dt: Optional[datetime] = None,
    http_get: Callable[..., str] = _http_get_text,
    adjusted: bool = True,
) -> List[List[Any]]:
    """Optional Eastmoney push2his daily kline fallback (`f51..f56` = date,O,C,H,L,V)."""
    if not secid:
        return []
    cur = now_dt or datetime.now(BJT)
    beg = (cur - timedelta(days=years * 366 + 10)).strftime("%Y%m%d")
    url = (
        f"https://push2his.eastmoney.com/api/qt/stock/kline/get?secid={urllib.parse.quote(secid)}"
        f"&klt=101&fqt={1 if adjusted else 0}&beg={beg}&end=20500101&ut=fa5fd1943c7b386f172d6893dbfba10b"
        f"&fields1=f1,f2,f3,f4,f5,f6&fields2=f51,f52,f53,f54,f55,f56"
    )
    payload = json.loads(http_get(url, headers={"Referer": "https://quote.eastmoney.com/"}, timeout=timeout))
    klines = (payload.get("data") or {}).get("klines") or []
    raw: List[List[Any]] = []
    for line in klines:
        parts = str(line).split(",")
        if len(parts) < 5:
            continue
        v = _safe_float(parts[5] if len(parts) > 5 else 0) or 0.0
        raw.append([parts[0], parts[1], parts[3], parts[4], parts[2], v * vol_mult])
    return _normalize_bars(raw, has_volume=has_volume, etf_ticks=not adjusted)


def fetch_sina_etf_closes(symbol, *, timeout=5, http_get=_http_get_text, count=10):
    """Unadjusted references. Never splice these into chart history."""
    url = ("https://money.finance.sina.com.cn/quotes_service/api/json_v2.php/"
           "CN_MarketData.getKLineData?" + urllib.parse.urlencode(
               {"symbol": symbol, "scale": 240, "ma": "no", "datalen": count}))
    rows = json.loads(http_get(url, headers={"Referer": "https://finance.sina.com.cn/"}, timeout=timeout))
    if not isinstance(rows, list):
        return []
    return _normalize_bars([[r.get("day"), r.get("open"), r.get("high"), r.get("low"),
                             r.get("close"), r.get("volume")] for r in rows if isinstance(r, dict)], etf_ticks=True)


def etf_close_pairs(symbols, day, get=_http_get_text):
    """Two post-auction feeds, one batch per provider. Keep the full ETF tick."""
    query = ",".join(symbols)
    try:
        qt = get("https://qt.gtimg.cn/q=" + query, headers={"Referer":"https://gu.qq.com/"}, timeout=7)
        sina = get("https://hq.sinajs.cn/list=" + query, headers={"Referer":"https://finance.sina.com.cn/"}, timeout=7)
    except Exception as exc:
        print(f"[snapshot] paired quotes unavailable: {type(exc).__name__}")
        return {}
    left = dict(re.findall(r'v_([a-z0-9]+)="([^"]+)"', qt))
    right = dict(re.findall(r'hq_str_([a-z0-9]+)="([^"]+)"', sina))
    results = {}
    for symbol in symbols:
        try:
            q, s = left[symbol].split("~"), right[symbol].split(",")
            t1 = datetime.strptime(q[30], "%Y%m%d%H%M%S")
            t2 = datetime.fromisoformat(s[30]+"T"+s[31])
            if (q[2] != symbol[2:] or s[32] != "00"
                    or any(d.date().isoformat() != day or d.hour < 15 for d in (t1, t2))):
                continue
            prices = [_safe_float(s[i]) for i in (1,4,5,3,2)]
            other = [_safe_float(q[i]) for i in (5,33,34,3,4)]
            if prices != other or not all(prices):
                continue
            o, h, low, c, prev = prices
            volume, lots = int(s[8]), int(q[6])
            if (not 0 < low <= min(o,c) <= max(o,c) <= h or prev <= 0 or volume <= 0 or lots <= 0
                    or abs(lots*100 - volume) > max(100, volume*.01)
                    or any(round(v,3) != v for v in prices)):
                continue
            results[symbol[2:]] = (prev, [day,o,h,low,c,volume], [day,*other[:4],lots*100])
        except (KeyError, IndexError, ValueError):
            continue
    print(f"[snapshot] paired post-close ETF quotes {day} {len(results)}/{len(symbols)}")
    return results


def with_settled_close(bars, pair):
    """Never skip a session or splice over a dividend, split or conflicting close."""
    if not pair or len(bars) < 2:
        return None
    prev, row, _ = pair
    day, price = row[0], bars[-1][4]
    replace = bars[-1][0] == day
    reference = row[4] if replace else prev
    if price != reference and not (price == round(price,2) and abs(price-reference) <= .00500001):
        return None
    if replace:
        return bars[:-1] + [row]
    prior = date.fromisoformat(day) - timedelta(days=1)
    while prior.weekday() >= 5 or prior.isoformat() in DATES["CN"]:
        prior -= timedelta(days=1)
    if bars[-1][0] != prior.isoformat() or not 0.70 < row[4] / prev < 1.30:
        return None
    return bars + [row]


def traded_etf_bars(rows):
    """Drop untraded trailing prices (e.g. NAV placeholders) without rewriting history."""
    end = len(rows)
    while end:
        row = rows[end - 1]
        if len(row) > 5 and (_safe_float(row[5]) or 0) > 0:
            break
        end -= 1
    return rows[:end] if end < len(rows) else rows


def load_cached_symbol_bars(hist_dir: Path, symbol_id: str) -> List[List[Any]]:
    safe_id = "".join(ch for ch in str(symbol_id) if ch.isalnum() or ch in ("_", "-"))
    if not safe_id:
        return []
    fp = hist_dir / f"{safe_id}.json"
    if not fp.exists():
        return []
    try:
        data = json.loads(fp.read_text(encoding="utf-8"))
        bars = data.get("bars")
        return bars if isinstance(bars, list) and len(bars) >= 2 else []
    except Exception:
        return []


def extend_etf_history(cached, recent, through, market):
    """Use only an exact, traded continuation of an established CN/HK series."""
    if market not in ("CN", "HK") or len(cached) < 252 or not through:
        return []
    start, end = date.fromisoformat(cached[-1][0]), date.fromisoformat(through)
    distance = (end - start).days
    if not 0 <= distance <= 14:
        return []
    rows = {b[0]: b for b in recent if b[0] <= through}
    # Repricing, splits or a change in volume units require a full provider history.
    for old in cached[-5:]:
        b = rows.get(old[0])
        if not b or b[4] != old[4] or b[5] <= 0:
            return []
    if not 0.95 * cached[-1][5] <= rows[cached[-1][0]][5] <= 1.05 * cached[-1][5]:
        return []
    days = [start + timedelta(days=i) for i in range(distance + 1)]
    expected = [d.isoformat() for d in days if d.weekday() < 5 and d.isoformat() not in DATES[market]]
    if (not expected or expected[0] != cached[-1][0] or expected[-1] != through
            or sorted(d for d in rows if d >= cached[-1][0]) != expected):
        return []
    new = [rows[d] for d in expected]
    for prev, bar in zip(new, new[1:]):
        if bar[5] <= 0 or not 0.70 < bar[4] / prev[4] < 1.30:
            return []
    # Keep the published prefix and refresh the seam from the live feed.
    cutoff = (end - timedelta(days=5 * 366 + 10)).isoformat()
    return [b for b in cached[:-1] if b[0] >= cutoff] + new


def fetch_daily_bars_with_fallback(
    *,
    symbol_id: str,
    yf_symbol: str,
    has_volume: bool = True,
    qt_kline: Optional[str] = None,
    vol_mult: float = 1.0,
    fred_id: Optional[str] = None,
    em_secid: Optional[str] = None,
    hist_dir: Optional[Path] = None,
    min_bars: int = 2,
    closed_through: Optional[str] = None,
    require_traded_close: bool = False,
    recent_market: Optional[str] = None,
    recovery=None,
    confirmed_sessions=(),
    yf_fn: Callable[..., List[List[Any]]] = fetch_yfinance_daily,
    yf_direct_fn: Callable[..., List[List[Any]]] = fetch_yahoo_direct_chart_daily,
    qt_fn: Callable[..., List[List[Any]]] = fetch_tencent_fqkline_daily,
    fred_fn: Callable[..., List[List[Any]]] = fetch_fred_series_daily,
    em_fn: Callable[..., List[List[Any]]] = fetch_eastmoney_daily,
) -> Tuple[List[List[Any]], str, bool, bool]:
    """
    Try providers in order:
      1. yfinance -> 2. Yahoo direct v8 chart -> 3. Tencent fqkline -> 4. FRED -> 5. Eastmoney -> 6. disk cache
    Returns: (bars, source_label, used_fallback, is_cached_stale)
    """
    attempts: List[Tuple[str, bool, Callable[[], List[List[Any]]]]] = [
        ("Yahoo Finance", False, lambda: yf_fn(yf_symbol, period="5y", has_volume=has_volume)),
        ("Yahoo Direct v8", True, lambda: yf_direct_fn(yf_symbol, range_str="5y", has_volume=has_volume)),
    ]
    if qt_kline:
        if recent_market and require_traded_close and closed_through:
            def fetch_recent():
                if len(cached) < 252:
                    return []
                tail = qt_fn(qt_kline, recent=40, timeout=5, vol_mult=vol_mult, has_volume=True)
                return extend_etf_history(cached, tail, closed_through, recent_market)
            attempts.append(("腾讯行情 (近期日线)", True, fetch_recent))
        attempts.append(("腾讯行情 (fqkline)", True, lambda: qt_fn(qt_kline, years=5, vol_mult=vol_mult, has_volume=has_volume)))
    # A spot price or a noon fixing cannot replace a futures/FX daily bar.
    if fred_id and symbol_id not in OVERNIGHT:
        attempts.append((f"FRED ({fred_id})", True, lambda: fred_fn(fred_id, years=5)))
    if em_secid:
        attempts.append(("东方财富 (push2his)", True, lambda: em_fn(em_secid, years=5, vol_mult=vol_mult, has_volume=has_volume)))

    def settled(rows, source):
        eligible = [b for b in rows if (not closed_through or b[0] <= closed_through)
                    and (symbol_id not in OVERNIGHT or overnight_session(b[0]))]
        if require_traded_close:
            traded = traded_etf_bars(eligible)
            if len(traded) < len(eligible):
                print(f"[volume] {symbol_id} {source} excluded untraded close {eligible[-1][0]}", file=sys.stderr)
            return traded
        return eligible

    cached = settled(load_cached_symbol_bars(hist_dir, symbol_id), "cache") if hist_dir is not None else []
    floor = cached[-1][0] if len(cached) >= min_bars else ""
    # A feed can have today's quote but silently drop an earlier trading day.
    # Preserve settled local history, and prefer a source covering exchange reports.
    retained = {b[0] for b in cached[-120 if require_traded_close else -2:]}
    candidate = None
    for label, is_fb, fn in attempts:
        if recovery:
            recovery.probes[label, symbol_id] = "failed"
        try:
            rows = recovery.request(symbol_id, label, fn) if recovery else fn()
            bars = settled(rows or [], label)
            if bars and len(bars) >= min_bars:
                if recovery:
                    recovery.probes[label, symbol_id] = "incomplete"
                last = bars[-1][0]
                offered = {b[0] for b in bars}
                if floor and last >= floor and (len(bars) < len(cached) * .90 or not retained <= offered):
                    if recovery:
                        recovery.note("incomplete", symbol_id, label)
                    print(f"[date] {symbol_id} {label} incomplete history, checking next source", file=sys.stderr)
                    continue
                omitted = [d for d in confirmed_sessions if bars[0][0] <= d <= last and d not in offered]
                if omitted:
                    if recovery:
                        recovery.note("incomplete", symbol_id, label, len(omitted))
                    if last >= floor and (candidate is None or last > candidate[0][-1][0]):
                        candidate = (sanitize_cn_etf_splits_and_spikes(bars, symbol_id), label, is_fb, False)
                    continue
                if last < floor or (closed_through and last < closed_through):
                    if recovery:
                        recovery.probes[label, symbol_id] = "late"
                    print(f"[date] {symbol_id} {label} last={last} prior={floor} expected={closed_through}",
                          file=sys.stderr)
                    if last >= floor and (candidate is None or last > candidate[0][-1][0]):
                        candidate = (sanitize_cn_etf_splits_and_spikes(bars, symbol_id), label, is_fb, False)
                    continue
                if recovery:
                    recovery.probes[label, symbol_id] = "ok"
                    if is_fb:
                        recovery.note("switch", symbol_id, label)
                return sanitize_cn_etf_splits_and_spikes(bars, symbol_id), label, is_fb, False
        except Exception as exc:
            print(f"[warn] {symbol_id} ({label}) failed: {exc}", file=sys.stderr)

    if candidate:
        if recovery and candidate[2]:
            recovery.note("switch", symbol_id, candidate[1])
        return candidate
    if len(cached) >= min_bars:
        print(f"[date] {symbol_id} retaining published bars through {floor}", file=sys.stderr)
        return sanitize_cn_etf_splits_and_spikes(cached, symbol_id), "本地历史缓存(降级)", True, True

    return [], "不可达", True, False


# ============================================================================
# A5: HK INDEX (HSI) UNIFORM TURNOVER SUPPLEMENT
# ============================================================================

def apply_uniform_volume_supplement(
    bars: List[List[Any]],
    supplement_map: Dict[str, int],
    min_coverage_ratio: float = 0.70,
) -> Tuple[List[List[Any]], bool]:
    """
    Replace the entire bar volume column with a single-unit external series (e.g. Tencent hkHSI
    HKD turnover) ONLY when coverage is high enough. Never mixes shares and turnover units.
    """
    if not bars or not supplement_map:
        return bars, False
    matched = sum(1 for b in bars if supplement_map.get(b[0], 0) > 0)
    if matched / max(1, len(bars)) < min_coverage_ratio:
        return bars, False
    updated = [
        [b[0], b[1], b[2], b[3], b[4], int(supplement_map.get(b[0], 0))]
        for b in bars
    ]
    return updated, True


# ============================================================================
# A4: OFFICIAL ETF UNIT NAV (DWJZ) FETCHER & VALUATION PRICE RESOLVER
# ============================================================================

def fetch_eastmoney_etf_nav_history(
    codes: List[str],
    nav_cache: Dict[str, Dict[str, float]],
    oldest_needed_by_code: Optional[Dict[str, str]] = None,
    max_pages_cold: int = 8,
    timeout: int = 10,
    http_get: Callable[..., str] = _http_get_text,
    recovery=None,
    through: Optional[str] = None,
    origins=None,
) -> Tuple[Dict[str, Dict[str, float]], int]:
    """
    Fetch official daily unit NAV (DWJZ) from Eastmoney fundf10 lsjz API (capped at 20 rows/page).
    - Warm cache (>= 60 dates for code): fetches only page 1 (20 latest days).
    - Cold cache: paginates up to `max_pages_cold` (160 days) and stops early once `oldest_needed` is covered.
    Returns (updated_nav_cache, fetched_codes_count).
    """
    oldest_needed_by_code = oldest_needed_by_code or {}
    headers = {"Referer": "https://fundf10.eastmoney.com/"}
    fetched_codes = 0

    counts = {}
    for values in nav_cache.values():
        for code, value in values.items():
            if positive(value):
                counts[code] = counts.get(code, 0) + 1
    for code in dict.fromkeys(codes):
        existing_count = counts.get(code, 0)
        max_pages = 1 if existing_count >= 60 else max_pages_cold
        oldest_needed = oldest_needed_by_code.get(code)
        candidate, conflicts = {}, set()

        for page in range(1, max_pages + 1):
            url = f"https://api.fund.eastmoney.com/f10/lsjz?fundCode={urllib.parse.quote(code)}&pageIndex={page}&pageSize=20"
            rows = None
            for attempt in range(2):
                try:
                    payload = json.loads(http_get(url, headers=headers, timeout=timeout))
                    rows = (payload.get("Data") or {}).get("LSJZList")
                    if not isinstance(rows, list):
                        raise ValueError("Malformed NAV page")
                    break
                except Exception as exc:
                    if attempt == 0:
                        if recovery:
                            recovery.note("retry", code, "东方财富净值")
                        time.sleep(0.4)
                    else:
                        if recovery:
                            recovery.note("failed", code, "东方财富净值")
                        print(f"[warn] EM NAV {code} p{page} failed: {exc}", file=sys.stderr)
            if not isinstance(rows, list) or not rows:
                break

            page_oldest: Optional[str] = None
            for r in rows:
                try:
                    dt, value = nav_row(r, code)
                except (ValueError, TypeError, KeyError, OverflowError):
                    continue
                if through and dt > through:
                    continue
                if page_oldest is None or dt < page_oldest:
                    page_oldest = dt
                old = nav_cache.get(dt, {}).get(code)
                if (positive(old) and old != value) or candidate.setdefault(dt, value) != value:
                    conflicts.add(dt)

            if len(rows) < 20:
                break
            if oldest_needed and page_oldest and page_oldest <= oldest_needed:
                break

        # A conflict on the next page must not publish the first observation.
        for dt in conflicts:
            candidate.pop(dt, None)
            if recovery:
                recovery.nav_conflicts[code].add(dt)
                recovery.note("conflict", code, "东方财富净值 " + dt)
        for dt, value in candidate.items():
            if not positive(nav_cache.get(dt, {}).get(code)):
                nav_cache.setdefault(dt, {})[code] = value
            # A matching primary observation can now serve as an independent anchor.
            if origins is not None and origins.get(dt, {}).get(code) == "新浪基金":
                origins[dt].pop(code)
        if candidate:
            fetched_codes += 1

    return nav_cache, fetched_codes


def resolve_etf_valuation_price(
    target_date: str,
    nav_by_date: Dict[str, float],
    close_by_date: Dict[str, float],
    fallback_close: Optional[float] = None,
    max_recent_nav_days: int = 5,
    premium_guard_pct: float = 5.0,
) -> Tuple[Optional[float], Optional[str]]:
    """
    Choose the cleanest valuation price for ETF net-flow estimation:
      1. Exact official unit NAV (DWJZ) on `target_date`.
      2. When `target_date` NAV isn't published yet (e.g. QDII T+1) AND market close deviates
         by >= `premium_guard_pct`% from a recent NAV (<= 5 calendar days), prefer the recent NAV
         so secondary-market premium (e.g. +20% on QDII) does not distort creation/redemption flow.
      3. Otherwise use closing price on `target_date` (or `fallback_close`), clearly labeled.
    """
    exact_nav = nav_by_date.get(target_date)
    if exact_nav is not None and exact_nav > 0:
        return exact_nav, "按当日单位净值(NAV)"

    close_px = close_by_date.get(target_date)
    if close_px is None or close_px <= 0:
        close_px = fallback_close if (fallback_close is not None and fallback_close > 0) else None

    recent_nav: Optional[float] = None
    recent_date: Optional[str] = None
    try:
        t_dt = datetime.strptime(target_date[:10], "%Y-%m-%d").date()
        for d in sorted(nav_by_date.keys(), reverse=True):
            if d > target_date:
                continue
            d_dt = datetime.strptime(d[:10], "%Y-%m-%d").date()
            if (t_dt - d_dt).days > max_recent_nav_days:
                break
            v = nav_by_date[d]
            if v is not None and v > 0:
                recent_nav, recent_date = v, d
                break
    except ValueError:
        pass

    if close_px is not None and recent_nav is not None and recent_date is not None:
        dev_pct = abs(close_px - recent_nav) / recent_nav * 100.0
        if dev_pct >= premium_guard_pct:
            return recent_nav, f"按近期单位净值({recent_date[5:]})"
        return close_px, "按收盘价估算（净值暂未披露）"

    if close_px is not None:
        return close_px, "按收盘价估算（净值暂未披露）"

    if recent_nav is not None and recent_date is not None:
        return recent_nav, f"按近期单位净值({recent_date[5:]})"

    return None, None


# ============================================================================
# OFFICIAL SZSE DIRECT ETF DAILY SHARES (CATALOGID=scsj_fund_jjgm, per-code)
# ============================================================================

def fetch_sse_etf_day(codes, day, *, latest=False, http_get=_http_get_text):
    """SSE ETF size report. Empty results are distinct from malformed responses.

    Both the dated query and the most recently published report carry STAT_DATE.
    Never substitute another day's shares, even if a query returned HTTP 200.
    """
    from analytics import normalize_shares_to_yi
    query = urllib.parse.urlencode({
        "isPagination": "true", "pageHelp.pageSize": 10000, "pageHelp.pageNo": 1,
        "pageHelp.beginPage": 1, "pageHelp.cacheSize": 1, "pageHelp.endPage": 1,
        "sqlId": "COMMON_SSE_ZQPZ_ETFZL_XXPL_ETFGM_SEARCH_L",
        "STAT_DATE": "" if latest else day,
    })
    data = json.loads(http_get("https://query.sse.com.cn/commonQuery.do?" + query,
                      headers={"Referer": "https://www.sse.com.cn/", "Cache-Control": "no-cache"}, timeout=10))
    if not isinstance(data, dict) or not isinstance(data.get("result"), list) or data.get("error"):
        raise ValueError("Invalid SSE response")
    found = {}
    for row in data["result"]:
        if not isinstance(row, dict) or not row.get("SEC_CODE") or not row.get("STAT_DATE"):
            raise ValueError("Invalid SSE record")
        date = str(row["STAT_DATE"])[:10]
        if date != day:
            if latest and date < day:
                datetime.strptime(date, "%Y-%m-%d")
                continue
            raise ValueError("Unexpected SSE date")
        code = str(row["SEC_CODE"]).strip()
        if code not in codes:
            continue
        value, error = normalize_shares_to_yi(_safe_float(row.get("TOT_VOL")), "万份")
        if error or value is None or (code in found and found[code] != value):
            raise ValueError("Invalid or conflicting SSE shares " + code)
        found[code] = value
    return found


def _szse_page(code, start, end, page, timeout, http_get):
    query = urllib.parse.urlencode({
        "SHOWTYPE": "JSON", "CATALOGID": "scsj_fund_jjgm", "TABKEY": "tab1",
        "txtDm": code, "txtStart": start, "txtEnd": end, "jjlb": "ETF",
        "PAGENO": page, "PAGESIZE": 20,
    })
    headers = {"Referer": "https://fund.szse.cn/market/fundscale/index.html"}
    if start == end:
        headers["Cache-Control"] = "no-cache"
    url = "https://fund.szse.cn/api/report/ShowReport/data?" + query
    payload = json.loads(http_get(url, headers=headers, timeout=timeout))
    if not isinstance(payload, list) or not payload or not isinstance(payload[0], dict):
        raise ValueError("Invalid SZSE response")
    meta, rows = payload[0].get("metadata"), payload[0].get("data")
    if not isinstance(rows, list):
        raise ValueError("Invalid SZSE data")
    return meta if isinstance(meta, dict) else {}, rows


def _szse_values(rows, code, start, end):
    for row in rows:
        if not isinstance(row, dict) or str(row.get("fund_code") or "").strip() != code:
            continue
        day = str(row.get("size_date") or "").strip()[:10]
        try:
            day = datetime.strptime(day, "%Y-%m-%d").date().isoformat()
        except ValueError:
            continue
        size = _safe_float(row.get("current_size"))
        if start <= day <= end and size is not None and size > 0:
            yi = round(size / 10000.0, 4)
            if 0.01 <= yi <= 5000.0:
                yield day, yi


def repair_szse_day(codes, day, cache, origins, *, delays=(0, 15, 45),
                    http_get=_http_get_text, sleep=time.sleep, pending=None):
    """Retry only absent codes. A historical response does not confirm the target day."""
    filled = set()
    for attempt, delay in enumerate(delays, 1):
        missing = sorted(set(codes).difference(cache.get(day, {})))
        if not missing:
            break
        print(f"[shares] SZSE day={day} attempt={attempt} wait={delay}s missing={missing}", flush=True)
        if delay:
            sleep(delay)
        for code in missing:
            if pending is not None:
                pending.discard(code)
            try:
                meta, rows = _szse_page(code, day, day, 1, 8, http_get)
            except Exception as exc:
                print(f"[warn] SZSE {code} {day} attempt {attempt}: {type(exc).__name__}", file=sys.stderr)
                continue
            if not rows and pending is not None and meta.get("catalogid") == "scsj_fund_jjgm":
                pending.add(code)
            values = {value for _, value in _szse_values(rows, code, day, day)}
            if len(values) != 1:
                continue
            cache.setdefault(day, {})[code] = values.pop()
            origins.setdefault(day, {})[code] = "深交所 · 单日补采"
            filled.add(code)
    return filled


def fetch_szse_direct_etf_shares(
    codes: List[str],
    cache_by_date: Dict[str, Dict[str, float]],
    days_back: int = 170,
    timeout: int = 12,
    now_dt: Optional[datetime] = None,
    http_get: Callable[..., str] = _http_get_text,
    origins=None,
    received=None,
) -> Tuple[Dict[str, Dict[str, float]], int]:
    """
    Fetch official daily ETF shares directly from Shenzhen Stock Exchange (`fund.szse.cn`,
    CATALOGID=scsj_fund_jjgm, filtered by `txtDm={code}` & `jjlb=ETF`).
    SZSE enforces a max 6-month range per call and returns `current_size` in 万份 (20 rows/page).
    Per-code filtering returns ~20-120 rows instead of 30,000+ rows, preventing timeout/truncation.
    Returns (updated_cache_by_date, codes_updated_count).
    """
    if not codes:
        return cache_by_date, 0
    cur = now_dt or datetime.now(BJT)
    end_str = cur.strftime("%Y-%m-%d")
    updated_codes = 0

    for raw_code in codes:
        code = str(raw_code).strip().zfill(6)
        existing_dates = sorted(d for d, m in cache_by_date.items() if code in m)
        # Warm cache with a recent contiguous history only needs last 35 days; cold/gapped fetches up to 170 days
        has_recent_gap = True
        if len(existing_dates) >= 3:
            try:
                d_last = datetime.strptime(existing_dates[-1][:10], "%Y-%m-%d").date()
                d_prev = datetime.strptime(existing_dates[-2][:10], "%Y-%m-%d").date()
                recent = [datetime.strptime(d[:10], "%Y-%m-%d").date() for d in existing_dates[-66:]]
                has_recent_gap = (cur.date() - d_last).days > 10 or any(
                    (b - a).days > 4 for a, b in zip(recent, recent[1:]))
            except ValueError:
                has_recent_gap = True
        span_days = min(175, max(35, days_back if (len(existing_dates) < 30 or has_recent_gap) else 35))
        start_str = (cur - timedelta(days=span_days)).strftime("%Y-%m-%d")

        code_ok = False
        newest_official_date: Optional[str] = None
        newest_official_yi: Optional[float] = None
        page = 1
        while page <= 12:
            rows = []
            for attempt in range(2):
                try:
                    meta, rows = _szse_page(code, start_str, end_str, page, timeout, http_get)
                    break
                except Exception as exc:
                    if attempt == 0:
                        time.sleep(0.4)
                    else:
                        print(f"[warn] SZSE direct {code} p{page} failed: {exc}", file=sys.stderr)
            if not rows:
                break
            for dt, yi in _szse_values(rows, code, start_str, end_str):
                cache_by_date.setdefault(dt, {})[code] = yi
                if origins is not None:
                    origins.setdefault(dt, {})[code] = "深交所 · 直接采集"
                code_ok = True
                if newest_official_date is None or dt > newest_official_date:
                    newest_official_date = dt
                    newest_official_yi = yi
            total_pages = int(_safe_float(meta.get("pagecount")) or 0)
            if (total_pages and page >= total_pages) or (not total_pages and len(rows) < 20):
                break
            page += 1

        # Clean up any mis-stamped later snapshot date (e.g. Eastmoney T-1 snapshot stamped on T)
        if code_ok and newest_official_date and newest_official_yi is not None:
            for d in list(cache_by_date.keys()):
                if d > newest_official_date and code in cache_by_date[d] and not (origins or {}).get(d, {}).get(code):
                    if abs(float(cache_by_date[d][code]) - newest_official_yi) < 0.002:
                        del cache_by_date[d][code]
                        if not cache_by_date[d]:
                            del cache_by_date[d]
            updated_codes += 1
            if received is not None:
                received.add(code)

    return cache_by_date, updated_codes
