#!/usr/bin/env python3
"""
Global Flow Radar V13.0 — 15-Year Columnar History Codec & Multi-Source Long-History Collector

Encodes up to 15 years (~3,750 trading days) of OHLCV + dividend events into a compact
delta-compressed columnar JSON shard (`gfr-col-v1`), cutting per-year storage by ~65%
while preserving exact round-trip precision in both Python and browser JS (`docs/js/columnar.js`).
"""

from __future__ import annotations

import json
import math
import urllib.parse
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Tuple

from ohlcv_providers import (
    _http_get_text,
    _normalize_bars,
    _safe_float,
    fetch_eastmoney_daily,
    fetch_tencent_fqkline_daily,
    sanitize_cn_etf_splits_and_spikes,
)

SCHEMA_COL_VERSION = 1
EPOCH = date(1970, 1, 1)


def _date_to_ord(ds: str) -> int:
    return (date.fromisoformat(ds[:10]) - EPOCH).days


def _ord_to_date(days: int) -> str:
    return (EPOCH + timedelta(days=days)).isoformat()


def encode_columnar(
    symbol_id: str,
    bars: List[List[Any]],
    *,
    source: str = "",
    dividends: Optional[List[List[Any]]] = None,
    batch_id: Optional[str] = None,
) -> Dict[str, Any]:
    """Encode standard `[[date, o, h, l, c, v], ...]` bars into compact `gfr-col-v1` columnar JSON."""
    clean = _normalize_bars(bars, has_volume=True)
    if not clean:
        return {
            "v": SCHEMA_COL_VERSION,
            "id": symbol_id,
            "source": source,
            "scale": 100,
            "d0": "",
            "dt": [],
            "o": [],
            "h": [],
            "l": [],
            "c": [],
            "vol": [],
            "divs": dividends or [],
            **({"batch_id": batch_id} if batch_id else {}),
        }

    # Pick fixed-point scale (1000 for prices < 20, else 100) matching _normalize_bars precision
    med_close = clean[len(clean) // 2][4]
    min_close = min(b[4] for b in clean)
    scale = 1000 if (med_close < 20 or min_close < 20) else 100

    d0 = clean[0][0]
    prev_ord = _date_to_ord(d0)
    dt: List[int] = []
    c_delta: List[int] = []
    o_off: List[int] = []
    h_off: List[int] = []
    l_off: List[int] = []
    vol_arr: List[int] = []

    prev_c_int = 0
    for idx, row in enumerate(clean):
        cur_ord = _date_to_ord(row[0])
        dt.append(0 if idx == 0 else (cur_ord - prev_ord))
        prev_ord = cur_ord

        o_i = int(round(float(row[1]) * scale))
        h_i = int(round(float(row[2]) * scale))
        l_i = int(round(float(row[3]) * scale))
        c_i = int(round(float(row[4]) * scale))
        v_i = int(round(max(0.0, float(row[5] or 0))))

        c_delta.append(c_i if idx == 0 else (c_i - prev_c_int))
        prev_c_int = c_i
        o_off.append(o_i - c_i)
        body_hi = o_i if o_i > c_i else c_i
        body_lo = o_i if o_i < c_i else c_i
        h_off.append(max(0, h_i - body_hi))
        l_off.append(max(0, body_lo - l_i))
        vol_arr.append(v_i)

    clean_divs: List[List[Any]] = []
    for item in dividends or []:
        if not item or len(item) < 2:
            continue
        dd = str(item[0])[:10]
        amt = _safe_float(item[1])
        if len(dd) == 10 and amt is not None and amt > 0:
            clean_divs.append([dd, round(amt, 4)])
    clean_divs.sort(key=lambda x: x[0])

    out: Dict[str, Any] = {
        "v": SCHEMA_COL_VERSION,
        "id": symbol_id,
        "source": source,
        "count": len(clean),
        "scale": scale,
        "d0": d0,
        "d_end": clean[-1][0],
        "dt": dt,
        "c": c_delta,
        "o": o_off,
        "h": h_off,
        "l": l_off,
        "vol": vol_arr,
        "divs": clean_divs,
    }
    if batch_id:
        out["batch_id"] = batch_id
    return out


def decode_columnar(shard: Dict[str, Any]) -> List[List[Any]]:
    """Decode a `gfr-col-v1` columnar shard back into standard OHLCV rows."""
    if not shard or not shard.get("d0") or not shard.get("c"):
        return []
    scale = float(shard.get("scale") or 100)
    dec = 3 if scale >= 1000 else 2
    dt = shard.get("dt") or []
    c_delta = shard.get("c") or []
    o_off = shard.get("o") or []
    h_off = shard.get("h") or []
    l_off = shard.get("l") or []
    vol = shard.get("vol") or []

    cur_ord = _date_to_ord(shard["d0"])
    cur_c = 0
    bars: List[List[Any]] = []
    for i in range(len(c_delta)):
        if i > 0:
            cur_ord += int(dt[i])
        cur_c = int(c_delta[i]) if i == 0 else (cur_c + int(c_delta[i]))
        o_i = cur_c + int(o_off[i])
        body_hi = o_i if o_i > cur_c else cur_c
        body_lo = o_i if o_i < cur_c else cur_c
        h_i = body_hi + int(h_off[i])
        l_i = body_lo - int(l_off[i])
        v_i = int(vol[i]) if i < len(vol) else 0
        bars.append([
            _ord_to_date(cur_ord),
            round(o_i / scale, dec),
            round(h_i / scale, dec),
            round(l_i / scale, dec),
            round(cur_c / scale, dec),
            v_i,
        ])
    return bars


def fetch_yahoo_15y_with_dividends(
    symbol: str,
    *,
    range_str: str = "15y",
    has_volume: bool = True,
    timeout: int = 15,
    http_get: Callable[..., str] = _http_get_text,
) -> Tuple[List[List[Any]], List[List[Any]]]:
    """Fetch up to 15Y daily OHLCV + official dividend events from Yahoo Finance v8 chart API."""
    encoded = urllib.parse.quote(symbol, safe="")
    url = (
        f"https://query2.finance.yahoo.com/v8/finance/chart/{encoded}"
        f"?range={range_str}&interval=1d&includeAdjustedClose=true&events=div"
    )
    payload = json.loads(http_get(url, timeout=timeout))
    results = (payload.get("chart") or {}).get("result") or []
    if not results:
        return [], []
    res = results[0]
    ts_list = res.get("timestamp") or []
    meta = res.get("meta") or {}
    try:
        from zoneinfo import ZoneInfo

        zone: Any = ZoneInfo(meta["exchangeTimezoneName"])
    except Exception:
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

    div_map = ((res.get("events") or {}).get("dividends") or {})
    divs: List[List[Any]] = []
    for rec in div_map.values():
        ts_d = rec.get("date")
        amt = _safe_float(rec.get("amount"))
        if ts_d is not None and amt is not None and amt > 0:
            dt_d = datetime.fromtimestamp(int(ts_d), tz=zone).strftime("%Y-%m-%d")
            divs.append([dt_d, round(amt, 4)])
    divs.sort(key=lambda x: x[0])
    return _normalize_bars(raw, has_volume=has_volume), divs


def merge_long_bars(
    existing_long: List[List[Any]],
    fresh_long: List[List[Any]],
    recent_verified_5y: List[List[Any]],
) -> List[List[Any]]:
    """
    Merge historical pre-5Y bars with the latest strictly-verified 5Y bars.
    Recent 5Y verified bars take precedence on overlapping dates (with smooth
    continuity check so adjusted vs unadjusted series never create artificial steps).
    """
    by_date: Dict[str, List[Any]] = {}
    for row in existing_long or []:
        if row and len(row) >= 5:
            by_date[str(row[0])[:10]] = row
    for row in fresh_long or []:
        if row and len(row) >= 5:
            by_date[str(row[0])[:10]] = row

    if recent_verified_5y:
        first_recent_d = str(recent_verified_5y[0][0])[:10]
        first_recent_c = float(recent_verified_5y[0][4])
        # Rescale older prefix if dividend-adjusted 15Y differs slightly from 5Y anchor
        if first_recent_d in by_date and by_date[first_recent_d][4] > 0:
            ratio = first_recent_c / float(by_date[first_recent_d][4])
            if 0.15 <= ratio <= 6.0 and abs(ratio - 1.0) > 0.002:
                for d in list(by_date.keys()):
                    if d < first_recent_d:
                        r = by_date[d]
                        dec = 3 if float(r[4]) * ratio < 20 else 2
                        by_date[d] = [
                            d,
                            round(float(r[1]) * ratio, dec),
                            round(float(r[2]) * ratio, dec),
                            round(float(r[3]) * ratio, dec),
                            round(float(r[4]) * ratio, dec),
                            r[5] if len(r) > 5 else 0,
                        ]
        for row in recent_verified_5y:
            if row and len(row) >= 5:
                by_date[str(row[0])[:10]] = row
        # Clip any trailing date beyond the strictly verified latest close date
        last_verified_d = str(recent_verified_5y[-1][0])[:10]
        by_date = {d: r for d, r in by_date.items() if d <= last_verified_d}

    return [by_date[d] for d in sorted(by_date.keys())]


def update_long_history_lake(
    long_dir: Path,
    specs: List[Dict[str, Any]],
    merged_5y: Dict[str, Dict[str, Any]],
    *,
    batch_id: str,
    max_refresh_per_run: int = 60,
    write_fn: Optional[Callable[[Path, str], bool]] = None,
) -> Dict[str, Any]:
    """
    Maintain `docs/data/history_long/<id>.col.json` and `manifest.json`.
    Refreshes missing/short shards from Yahoo 15Y (with Tencent/Eastmoney fallback),
    and always appends verified recent 5Y bars so shards stay current without hammering APIs.
    """
    long_dir.mkdir(parents=True, exist_ok=True)
    manifest_items: Dict[str, Dict[str, Any]] = {}
    refreshed_remote = 0

    for spec in specs:
        sid = str(spec.get("id") or spec.get("code") or "")
        safe_id = "".join(ch for ch in sid if ch.isalnum() or ch in ("_", "-"))
        if not safe_id:
            continue
        recent_pack = merged_5y.get(sid) or {}
        recent_bars = recent_pack.get("bars") or []
        if not recent_bars:
            continue

        shard_path = long_dir / f"{safe_id}.col.json"
        existing_shard: Optional[Dict[str, Any]] = None
        existing_bars: List[List[Any]] = []
        existing_divs: List[List[Any]] = []
        if shard_path.exists():
            try:
                existing_shard = json.loads(shard_path.read_text(encoding="utf-8"))
                existing_bars = decode_columnar(existing_shard)
                existing_divs = list(existing_shard.get("divs") or [])
            except Exception:
                existing_shard = None

        # Only fetch remote 15Y if shard does not yet exist or is < 6.5 years and we haven't tried recently
        need_remote = (
            existing_shard is None
            or (len(existing_bars) < 1600 and not existing_shard.get("probed_15y"))
        )
        fresh_bars: List[List[Any]] = []
        fresh_divs: List[List[Any]] = []
        src_label = (existing_shard or {}).get("source") or recent_pack.get("data_source") or "Verified 5Y"
        probed = bool((existing_shard or {}).get("probed_15y"))

        if need_remote and refreshed_remote < max_refresh_per_run:
            yf_sym = spec.get("symbol") or spec.get("yf")
            has_vol = bool(spec.get("has_volume", True))
            if yf_sym:
                try:
                    fresh_bars, fresh_divs = fetch_yahoo_15y_with_dividends(yf_sym, range_str="15y", has_volume=has_vol)
                    if fresh_bars:
                        src_label = "Yahoo Direct 15Y + Verified 5Y"
                    probed = True
                    refreshed_remote += 1
                except Exception:
                    fresh_bars = []
            if not fresh_bars and spec.get("qt_kline"):
                try:
                    fresh_bars = fetch_tencent_fqkline_daily(
                        spec["qt_kline"], years=15, vol_mult=float(spec.get("vol_mult", 1.0)), has_volume=has_vol
                    )
                    if fresh_bars:
                        src_label = "腾讯复权 15Y + Verified 5Y"
                    probed = True
                    refreshed_remote += 1
                except Exception:
                    fresh_bars = []
            if not fresh_bars and spec.get("em_secid"):
                try:
                    fresh_bars = fetch_eastmoney_daily(spec["em_secid"], years=15, has_volume=has_vol)
                    if fresh_bars:
                        src_label = "东方财富 15Y + Verified 5Y"
                    probed = True
                    refreshed_remote += 1
                except Exception:
                    fresh_bars = []

        merged = sanitize_cn_etf_splits_and_spikes(
            merge_long_bars(existing_bars, fresh_bars, recent_bars),
            safe_id,
        )
        # The long provider may give raw counts or shares even when the chart uses HKD.
        # Only carry a confirmed unit across the rolling 5Y boundary.
        if sid in {"000001", "399001", "HSI"}:
            unit = recent_pack.get("volume_unit")
            old = {b[0]: b[5] for b in existing_bars} if unit and (existing_shard or {}).get("volume_unit") == unit else {}
            old.update({b[0]: b[5] for b in recent_bars})
            merged = [b[:5] + [old.get(b[0])] for b in merged]
        divs_by_date = {d[0]: d[1] for d in existing_divs if len(d) >= 2}
        for d in fresh_divs:
            divs_by_date[d[0]] = d[1]
        all_divs = [[k, divs_by_date[k]] for k in sorted(divs_by_date.keys())]

        shard = encode_columnar(safe_id, merged, source=src_label, dividends=all_divs, batch_id=batch_id)
        if recent_pack.get("volume_unit"):
            shard["volume_unit"] = recent_pack["volume_unit"]
        if probed:
            shard["probed_15y"] = True

        encoded_txt = json.dumps(shard, ensure_ascii=False, separators=(",", ":"))
        if write_fn:
            write_fn(shard_path, encoded_txt)
        else:
            shard_path.write_text(encoded_txt, encoding="utf-8")

        manifest_items[safe_id] = {
            "count": shard["count"],
            "d0": shard["d0"],
            "d_end": shard["d_end"],
            "divs": len(all_divs),
            "kb": round(len(encoded_txt.encode("utf-8")) / 1024.0, 1),
        }

    manifest = {
        "schema_version": SCHEMA_COL_VERSION,
        "batch_id": batch_id,
        "symbols_count": len(manifest_items),
        "items": manifest_items,
    }
    manifest_txt = json.dumps(manifest, ensure_ascii=False, separators=(",", ":"))
    if write_fn:
        write_fn(long_dir / "manifest.json", manifest_txt)
    else:
        (long_dir / "manifest.json").write_text(manifest_txt, encoding="utf-8")
    return manifest
