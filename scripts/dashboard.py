"""V5 market overview computed from the exact daily series in this publication."""
from datetime import date, timedelta
from math import isfinite

WINDOWS = (1, 5, 10, 20, 60)
GROUPS = {
    "核心宽基": ("大盘宽基", "超大盘", "均衡宽基", "中盘宽基", "小盘宽基"),
    "成长": ("科创成长", "创业成长"), "红利": ("红利因子",),
    "跨境": ("跨境港股", "跨境美股"), "黄金": ("商品黄金",), "债券": ("利率债",)
}


def numeric(x):
    return type(x) in (float, int) and isfinite(x)


def returns(bars):
    """Trailing changes in instrument currency. Use the prior year close for YTD."""
    if not bars:
        return {}
    last = bars[-1]
    today = date.fromisoformat(last[0])
    prior = [b for b in bars if b[0] < str(today.year)]
    target = today - timedelta(days=365)
    annual = [b for b in bars if b[0] <= target.isoformat()]
    starts = {str(n): bars[-1-n] for n in (1, 5, 20, 60) if len(bars) > n}
    for name, source, limit in (("ytd", prior, date(today.year, 1, 1)), ("year", annual, target)):
        if source and (limit - date.fromisoformat(source[-1][0])).days <= 12:
            starts[name] = source[-1]
    result = {}
    for name, start in starts.items():
        if numeric(start[4]) and start[4] > 0 and numeric(last[4]) and last[4] > 0:
            result[name] = {"start": start[0], "pct": round(100 * (last[4] / start[4] - 1), 2)}
    return result


def rolling_pair(rows, anchor, n):
    """Two adjacent non-overlapping windows, never skip an invalid session."""
    values = [r[2] for r in rows if r[0] <= anchor]
    if not any(r[0] == anchor for r in rows):
        return None, None
    def total(seq):
        return round(sum(seq), 2) if len(seq) == n and all(map(numeric, seq)) else None
    return total(values[-n:]), total(values[-2*n:-n])


def opening_trend(histories):
    """Six calendar months for the initial chart. Keep the full history on demand."""
    series = histories.get("000001") or {}
    bars = series.get("bars") or []
    if not bars:
        return None
    # Six consecutive calendar months can span up to 184 days.
    start = (date.fromisoformat(bars[-1][0]) - timedelta(days=185)).isoformat()
    rows = [[b[0], b[1], b[4], b[5] if len(b) > 5 else None]
            for b in bars[-186:] if b[0] >= start]
    return {"id": "000001", "rows": rows, "unit": series.get("volume_unit")}


def build(latest, histories):
    universe = {e["id"]: e for e in latest["global_markets"] + latest["cn_etfs"]}
    changes = {sid: returns(histories[sid]["bars"]) for sid in universe}
    etfs = latest["cn_etfs"]
    groups = {name: [e["code"] for e in etfs if e["category"] in cats] for name, cats in GROUPS.items()}
    if sorted(sum(groups.values(), [])) != sorted(e["code"] for e in etfs):
        raise ValueError("ETF category missing or ambiguous")
    anchor = etfs[0]["flow_as_of"]
    funds = {}
    dates = []
    for e in etfs:
        code = e["code"]
        rows = [r for r in histories[code].get("etf_flows", []) if r[0] <= anchor]
        if rows:
            seq = [r[0] for r in rows]
            if dates and dates != seq:
                raise ValueError("Inconsistent flow calendars")
            dates = seq
        funds[code] = {}
        for n in WINDOWS:
            cur, prev = rolling_pair(rows, anchor, n)
            if cur != e["net_flow_yi" if n == 1 else f"flow_{n}d_yi"]:
                raise ValueError(f"Inconsistent {n}-session total: {code}")
            funds[code][str(n)] = [cur, prev]
    periods = {}
    for n in WINDOWS:
        periods[str(n)] = dict(start=dates[-n] if len(dates) >= n else None,
            prior_start=dates[-2*n] if len(dates) >= 2*n else None,
            prior_end=dates[-n-1] if len(dates) > n else None)
    latest["dashboard"] = {"returns": changes, "groups": groups, "flows": funds,
                           "anchor": anchor, "periods": periods, "trend": opening_trend(histories)}
