"""V4.5 audit, cross-checks, and guarded publication. No network in this module."""
from __future__ import annotations

import hashlib
import json
import math
import os
import shutil
import uuid
from datetime import date, datetime
from sessions import OVERNIGHT, closed_through, overnight_session
from pathlib import Path


def valid_value(value):
    return type(value) in (int, float) and math.isfinite(value)


def quote_provider(label):
    if not label or "缓存" in label:
        return None
    return next((p for p in ("Yahoo", "腾讯", "东方财富", "新浪") if label.startswith(p)), None)


def compare_close(primary, source, other, secondary="腾讯日线"):
    """Compare two latest daily closes only when their session dates match."""
    day, close = primary[0], primary[4]
    review = {"day": day, "primary": source, "price": close}
    if (not other or not quote_provider(source) or not quote_provider(secondary)
            or quote_provider(source) == quote_provider(secondary)):
        return dict(review, state="single")
    ref = other[-1]
    review.update(secondary=secondary, ref_day=ref[0], ref_price=ref[4])
    if ref[0] != day:
        return dict(review, state="different_day")
    if not valid_value(ref[4]) or ref[4] <= 0 or not valid_value(close) or close <= 0:
        return dict(review, state="invalid", ref_price=None)
    diff = abs(close - ref[4])
    return dict(review, diff_pct=round(100 * diff / close, 4),
                state="conflict" if diff > max(0.002, close * .005) + 1e-10 else "matched")


def common_spread(bonds, records, notes_fn):
    """Pair the latest common 10Y session. Do not silently reuse a remote date."""
    sp = bonds["spreads"]
    values = {}
    for key in ["cn", "us"]:
        curve = bonds[key + "_curve"]
        for point in curve:
            if not point.get("anomaly"):
                values[key + point["tenor"]] = point["yield"]
    limits = [p["as_of"] for key in ["cn", "us"] for p in bonds[key + "_curve"]
              if p["tenor"] == "10Y" and not p.get("anomaly")]
    match = None
    if len(limits) == 2:
        for r in sorted(records, key=lambda r: r["date"], reverse=True):
            if r["date"] > min(limits):
                continue
            if (date.fromisoformat(max(limits)) - date.fromisoformat(r["date"])).days > 7:
                break
            cn, us = r.get("cn_10y_yield"), r.get("us_10y_yield")
            if valid_value(cn) and valid_value(us):
                match = {"date": r["date"], "cn": cn, "us": us, "bp": round((us - cn) * 100)}
                break
    bonds["spread_basis"] = match
    sp["us_cn_10y_bp"] = match["bp"] if match else None
    sp["spread_date"] = match["date"] if match else None
    use_two = sp.get("cn_10y_2y_bp") is not None
    bonds["regime_notes"] = notes_fn(values.get("cn10Y"), values.get("us10Y"),
        sp.get("us_10y_2y_bp"), sp["us_cn_10y_bp"], "中债 10Y−2Y" if use_two else "中债 10Y−1Y",
        sp.get("cn_10y_2y_bp" if use_two else "cn_10y_1y_bp"))
    if match:
        bonds["regime_notes"][-1]["note"] = (
            f"{match['date']} 同日美债 {match['us']:.3f}% 减中债 {match['cn']:.3f}%，按基点取整。")


def flow_audit(code, sessions, anchor, cache, nav, closes, series, resolve, sources):
    dates = [d for d in sessions if d <= anchor][-61:]
    prev = dates[-2] if len(dates) > 1 else None
    start = cache.get(prev, {}).get(code)
    end = cache.get(anchor, {}).get(code)
    gaps = [d for d in dates if code not in cache.get(d, {})]
    available = dict(series)
    valuation, method = resolve(anchor, nav, closes) if anchor and anchor in available else (None, None)
    used_date = anchor if valuation else None
    if method and "近期" in method:
        used_date = max((d for d in nav if d <= anchor), default=None)
    reason = ""
    if end is None:
        reason = f"{anchor} 份额缺失"
    elif start is None:
        reason = f"{prev or '前一交易日'} 份额缺失"
    elif valuation is None:
        price, _ = resolve(anchor, nav, closes)
        reason = "份额变化异常或间隔过长" if price else "当日缺可用估值"
    def origin(d):
        if code not in cache.get(d, {}):
            return "未取得"
        return sources.get(d, {}).get(code, "历史缓存，原渠道未记录")
    interrupted = next((d for d in reversed(dates[1:]) if d not in available), None)
    return {"interrupted": interrupted, "previous": prev, "start": start, "end": end, "start_source": origin(prev),
            "end_source": origin(anchor), "valuation": valuation, "valuation_date": used_date,
            "valuation_kind": ("nav" if used_date in nav and nav[used_date] == valuation else "close") if valuation else None,
            "method": method, "missing_dates": gaps, "reason": reason,
            "last_valid": max((d for d in available if d <= anchor), default=None),
            "sample": len(dates)}


def seal(latest, history, analytics):
    """Stamp a content ID on all three files without refreshing observation timestamps."""
    for obj in (latest, history, analytics):
        obj.pop("batch_id", None)
    raw = json.dumps([latest, history, analytics], allow_nan=False, sort_keys=True, separators=(",", ":"))
    code = hashlib.sha256(raw.encode()).hexdigest()[:16]
    for obj in (latest, history, analytics):
        obj["batch_id"] = code
    return code


def stamp_histories(latest, histories):
    for row in latest["cn_etfs"] + latest["global_markets"]:
        key = row["id"]
        series = histories.get(key) or {}
        bars = series.get("bars") or []
        if not bars or bars[-1][0] != row["as_of"]:
            raise ValueError("No matching OHLCV day " + key)
        if abs(row["price"] - bars[-1][4]) > .00501:
            raise ValueError("OHLCV close mismatch " + key)
        for a, b in zip(bars, bars[1:]):
            if a[0] >= b[0]:
                raise ValueError("Unsorted history " + key)
        series["batch_id"] = latest["batch_id"]


def stamp_macro(latest, macro):
    if macro is None:
        return
    if macro.get("schema_version") != 4 or not isinstance(macro.get("series"), dict) or not isinstance(macro.get("sources"), list):
        raise ValueError("Invalid macro snapshot structure")
    macro["batch_id"] = latest["batch_id"]


def stamp_positioning(latest, positioning):
    if positioning is None:
        return
    if (positioning.get("schema_version") != 4 or not isinstance(positioning.get("cot"), dict)
            or not isinstance(positioning.get("regimes"), dict) or not isinstance(positioning.get("resonance"), list)):
        raise ValueError("Invalid positioning snapshot structure")
    positioning["batch_id"] = latest["batch_id"]


def stamp_institutions(latest, institutions):
    if institutions is None:
        return
    if institutions.get("schema_version") != 4 or not isinstance(institutions.get("managers"), list):
        raise ValueError("Invalid institutions snapshot structure")
    institutions["batch_id"] = latest["batch_id"]


def check_snapshot(latest, history, analytics, previous=None, macro=None, positioning=None):
    if not latest.get("batch_id") or len({x.get("batch_id") for x in (latest, history, analytics)}) != 1:
        raise ValueError("Snapshot batch mismatch")
    if macro is not None and macro.get("batch_id") != latest["batch_id"]:
        raise ValueError("Macro snapshot batch mismatch")
    if positioning is not None and positioning.get("batch_id") != latest["batch_id"]:
        raise ValueError("Positioning snapshot batch mismatch")
    expected = latest["batch_id"]
    if seal(dict(latest), dict(history), dict(analytics)) != expected:
        raise ValueError("Snapshot digest mismatch")
    rows = history["records"]
    days = [r["date"] for r in rows]
    if not days or sorted(set(days)) != days:
        raise ValueError("Duplicate or unsorted history")
    if len(latest["cn_etfs"]) != 17 or not latest["global_markets"] or not latest["bonds"]["cn_curve"] or not latest["bonds"]["us_curve"]:
        raise ValueError("Core module absent or incomplete")
    if len(latest.get("temperatures", {})) < 2 or len(analytics.get("temperature_histories", {})) < 2:
        raise ValueError("Insufficient analytics")
    etfs = latest["cn_etfs"]
    if len(set(e["code"] for e in etfs)) != 17 or len({e["flow_as_of"] for e in etfs}) != 1:
        raise ValueError("Inconsistent ETF universe")
    source = latest["meta"]["sources"]["cn_etf"]
    coverage = source.get("share_coverage")
    if coverage:
        if coverage["date"] != source["as_of"] or source["flow_count"] != sum(
                e["net_flow_yi"] is not None for e in etfs):
            raise ValueError("Invalid ETF coverage date or flow count")
        target_count = sum(e["flow_as_of"] == coverage["date"] and e["net_flow_yi"] is not None for e in etfs)
        if source.get("target_flow_count", target_count) != target_count:
            raise ValueError("Invalid target-date ETF flow count")
        gaps = {e["code"] for e in etfs if e["shares_as_of"] != coverage["date"]}
        if source.get("disclosure_state") == "pending" and (not gaps or set(coverage.get("pending", [])) != gaps):
            raise ValueError("Invalid pending ETF shares")
        for exchange in ("SSE", "SZSE"):
            tracked = [e for e in etfs if e["exchange"] == exchange]
            missing = sorted(e["code"] for e in tracked if e["shares_as_of"] != coverage["date"])
            stat = coverage[exchange]
            if (missing != stat["missing"] or stat["total"] != len(tracked)
                    or stat["covered"] + len(missing) != len(tracked)
                    or (stat["received"] is not None and not 0 <= stat["received"] <= len(tracked))):
                raise ValueError("Invalid ETF share coverage " + exchange)
    for e in etfs:
        check = e.get("price_check") or {}
        if check.get("state") == "matched":
            primary = [e["as_of"], None, None, None, check.get("price")]
            ref = [check.get("ref_day"), None, None, None, check.get("ref_price")]
            verified = compare_close(primary, e["data_source"], [ref], check.get("secondary"))
            if (verified["state"] != "matched" or check.get("day") != e["as_of"]
                    or check.get("primary") != e["data_source"] or check["price"] != e["price"]
                    or verified["diff_pct"] != check.get("diff_pct")):
                raise ValueError("Unverified dual-source close " + e["code"])
        if e["premium_pct"] is not None and e["nav_as_of"] != e["as_of"]:
            raise ValueError("Mixed-date premium")
        for n in [1, 5, 10, 20, 60]:
            value = e["net_flow_yi" if n == 1 else f"flow_{n}d_yi"]
            if (value is not None) != (e["valid_sessions"] >= n):
                raise ValueError("Invalid rolling window " + e["code"])
        if e["net_flow_yi"] is not None:
            a = e["flow_audit"]
            calc = round(round(a["end"] - a["start"], 3) * a["valuation"], 2)
            if abs(calc - e["net_flow_yi"]) > .001:
                raise ValueError("Unreproducible flow " + e["code"])
    basket = [e["net_flow_yi"] for e in etfs if e["is_broad"]]
    total = round(sum(basket), 2) if len(basket) == 8 and None not in basket else None
    if total != latest["overview"]["cn_etf_total_net_flow_yi"]:
        raise ValueError("Basket mismatch")
    for row in etfs + latest["global_markets"]:
        start = latest["meta"].get("collection_started_at")
        if start:
            target = closed_through(row["market"], row["id"], datetime.fromisoformat(start))
            if row["as_of"] > target or (row["id"] in OVERNIGHT and not overnight_session(row["as_of"])):
                raise ValueError("Incomplete session " + row["id"])
            if row.get("expected_close", target) != target:
                raise ValueError("Inconsistent close cutoff " + row["id"])
        if not valid_value(row["price"]) or row["price"] <= 0:
            raise ValueError("Invalid price " + row["id"])
        if row.get("volume_review") and row.get("volume_ratio") is not None:
            raise ValueError("Volume still active " + row["id"])
    if previous:
        for key in ("cn_etf", "bonds", "global", "southbound"):
            old = previous["meta"]["sources"].get(key, {})
            new = latest["meta"]["sources"].get(key, {})
            for field in ("as_of", "us_as_of", "cn_as_of", "flow_as_of"):
                if old.get(field) and (new.get(field) or "") < old[field]:
                    raise ValueError(f"Date regression: {key}.{field} {old[field]} -> {new.get(field)}")
        if not any(e["net_flow_yi"] is not None for e in etfs) and any(
                e["net_flow_yi"] is not None for e in previous["cn_etfs"]):
            raise ValueError("All daily flows lost")
        for key in ("cn_etfs", "global_markets"):
            old = {e["id"]: e["as_of"] for e in previous[key]}
            for e in latest[key]:
                if e["as_of"] < old.get(e["id"], ""):
                    raise ValueError(f"Symbol date regression {e['id']} {old[e['id']]} -> {e['as_of']}")


def publish(files, commit_path):
    """Prepare all bytes, keep backups, replace the manifest last, roll back on I/O error."""
    tag = uuid.uuid4().hex
    keep_backups = False
    staged, changed = {}, []
    try:
        for path, text in files.items():
            path.parent.mkdir(parents=True, exist_ok=True)
            tmp = path.with_name("." + path.name + "." + tag)
            backup = tmp.with_suffix(".old." + tag) if path.exists() else None
            staged[path] = (tmp, backup)
            tmp.write_text(text, encoding="utf-8", newline="\n")
            if backup:
                shutil.copyfile(path, backup)
        for path in sorted(staged, key=lambda p: p == commit_path):
            os.replace(staged[path][0], path)
            changed.append(path)
    except BaseException:
        keep_backups = True
        for path in reversed(changed):
            backup = staged[path][1]
            if backup:
                os.replace(backup, path)
            else:
                path.unlink(missing_ok=True)
        keep_backups = False
        raise
    finally:
        for tmp, backup in staged.values():
            tmp.unlink(missing_ok=True)
            if backup and not keep_backups:
                backup.unlink(missing_ok=True)
