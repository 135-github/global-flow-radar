"""Dated financial cross-section and at most one newly qualified research profile."""
import json
import math
import sys
from datetime import date
from pathlib import Path
from statistics import median
from urllib.parse import urlencode

from ohlcv_providers import _http_get_text

CONFIG = json.loads((Path(__file__).resolve().parents[2] / "config/daily_stock.json").read_text(encoding="utf8"))
POOL = CONFIG["stocks"]
FIELDS = {
    "revenue": "TOTALOPERATEREVE", "profit": "PARENTNETPROFIT", "core": "KCFJCXSYJLR",
    "growth": "KCFJCXSYJLRTZ", "sales_growth": "TOTALOPERATEREVETZ", "roe": "ROEJQ",
    "cash": "NETCASH_OPERATE_PK", "cash_ratio": "NCO_NETPROFIT", "debt": "ZCFZL",
}
WEIGHTS = {"roe": 25, "growth": 15, "cash_ratio": 30, "debt": 30}


def number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def filings(day, get=_http_get_text, *, universe=POOL):
    symbols = [f'"{code}.{"SH" if code.startswith("6") else "SZ"}"' for code in universe]
    params = dict(reportName="RPT_F10_FINANCE_MAINFINADATA", columns=",".join([
        "SECUCODE", "SECURITY_CODE", "SECURITY_NAME_ABBR", "REPORT_DATE", "NOTICE_DATE", "UPDATE_DATE",
        *FIELDS.values()]), filter="(SECUCODE in (" + ",".join(symbols) + "))",
        sortColumns="REPORT_DATE", sortTypes="-1", pageSize=50, source="WEB", client="WEB")
    rows = []
    for page in (1, 2):
        url = "https://datacenter-web.eastmoney.com/api/data/v1/get?" + urlencode(dict(params, pageNumber=page))
        payload = json.loads(get(url, headers={"Referer": "https://emweb.securities.eastmoney.com/"}, timeout=9))
        rows.extend((payload.get("result") or {}).get("data") or [])
        if len({r["SECURITY_CODE"] for r in rows if str(r.get("NOTICE_DATE"))[:10] <= day}) >= len(universe):
            break
    return rows


def current_period(day, period):
    # A September report may remain the latest disclosure until the following April.
    age = (date.fromisoformat(day) - date.fromisoformat(period)).days
    return 0 <= age <= (215 if period.endswith("-09-30") else 155)


def reports(day, rows, *, universe=POOL):
    """Use comparable cumulative periods and ignore later announcements or restatements."""
    found = {}
    for r in rows:
        code = r.get("SECURITY_CODE")
        if code not in universe:
            continue
        period, notice, updated = (str(r.get(k) or "")[:10] for k in ("REPORT_DATE", "NOTICE_DATE", "UPDATE_DATE"))
        try:
            current = current_period(day, period)
            date.fromisoformat(notice)
        except ValueError:
            continue
        if not (current and period <= notice <= day) or updated > day:
            continue
        if period <= found.get(code, {}).get("period", ""):
            continue
        name = (r.get("SECURITY_NAME_ABBR") or "").strip()
        data = {k: r[field] if number(r.get(field)) else None for k, field in FIELDS.items()}
        found[code] = dict(data, code=code, name=name, period=period, notice=notice)
    return list(found.values())


def rank(rows):
    """Percentile ranks within one period. Cash coverage above 2x gets no extra weight."""
    valid = [r for r in rows if r["name"] and "ST" not in r["name"].upper() and "退" not in r["name"]
             and all(number(r.get(k)) for k in FIELDS) and r["revenue"] > 0 and r["debt"] >= 0]
    if not valid:
        return [], []
    periods = {r["period"] for r in valid}
    period = max(periods, key=lambda d: (sum(r["period"] == d for r in valid), d))
    group = [r for r in valid if r["period"] == period]
    if len(group) * 2 < len(POOL):
        return group, []

    def metric(r, key):
        if key == "debt":
            return -r[key]
        return min(2, r[key]) if key == "cash_ratio" else r[key]

    def points(row, key):
        x = metric(row, key)
        values = [metric(peer, key) for peer in group]
        return sum(1 if v < x else .5 if v == x else 0 for v in values) / len(values)

    picks = []
    for row in group:
        if min(row["profit"], row["core"], row["cash"], row["roe"]) <= 0:
            continue
        if row["debt"] > 65 or row["cash_ratio"] < .8:
            continue
        score = sum(weight * points(row, key) for key, weight in WEIGHTS.items())
        picks.append(dict(row, score=round(score, 2)))
    return group, sorted(picks, key=lambda r: (-r["score"], r["code"]))


def closing_prices(code, day, get=_http_get_text):
    symbol = ("sh" if code.startswith(("5", "6")) else "sz") + code
    for host in ("web.ifzq.gtimg.cn", "proxy.finance.qq.com/ifzqgtimg"):
        url = f"https://{host}/appstock/app/fqkline/get?param={symbol},day,,,75,qfq"
        try:
            data = json.loads(get(url, headers={"Referer": "https://gu.qq.com/"}, timeout=7))["data"][symbol]
            prices = parse_prices(data["qfqday"], day)
            if len(prices) >= 21 and prices[-1][0] == day:
                return prices
        except Exception as exc:
            print("[daily-stock]", host, type(exc).__name__, file=sys.stderr)
    return []


def parse_prices(rows, day):
    daily = {}
    for r in rows:
        if len(r) >= 6 and date.fromisoformat(r[0]).isoformat() <= day and float(r[5]) > 0:
            value = float(r[2])
            if math.isfinite(value) and value > 0:
                daily[r[0]] = value
    return [[d, daily[d]] for d in sorted(daily)[-61:]]


def edition(day, batch, previous=None, *, get_reports=filings):
    prev = previous or {}
    date.fromisoformat(day)
    if day < (prev.get("day") or ""):
        raise ValueError("CN date regressed")
    if prev.get("day") == day and prev.get("status") == "ready" and prev.get("issues") and prev["issues"][0]["day"] == day:
        return dict(prev, batch_id=batch)
    archive = [item for item in prev.get("issues", []) if item["day"] < day][:20]
    doc = dict(schema=1, batch_id=batch, day=day, pool=len(POOL), issues=archive,
               status="insufficient", coverage=0, eligible=0)
    try:
        rows = reports(day, get_reports(day))
    except Exception as exc:
        print("[daily-stock] financials:", type(exc).__name__, file=sys.stderr)
        rows = []
    # Retain the last intact cross-section on an outage, never stamp old filings as freshly fetched.
    group, picks = rank(rows)
    if len(rows) * 2 < len(POOL):
        last_sync = prev.get("financials_as_of")
        if last_sync and 0 <= (date.fromisoformat(day) - date.fromisoformat(last_sync)).days <= 7:
            rows = [r for r in prev.get("reports", []) if current_period(day, r["period"])]
            group, picks = rank(rows)
            doc["financials_as_of"] = last_sync
    if "financials_as_of" not in doc and group:
        doc["financials_as_of"] = day
    doc["reports"] = rows
    doc.update(coverage=len(group), eligible=len(picks))
    return doc


def publish(doc, get_prices=closing_prices):
    """Only publish after the annual, cash-flow, dividend and valuation checks."""
    if doc["status"] == "ready":
        return
    screening = doc["screen"]
    if not screening["new"]:
        doc["status"] = "watch" if screening["complete"] else "research_pending"
        return
    day = doc["day"]
    group, picks = rank(doc["reports"])
    chosen = next(p for p in picks if p["code"] == screening["new"][0])
    try:
        prices = get_prices(chosen["code"], day)
        if (len(prices) < 21 or prices[-1][0] != day or
                any(not number(p) or p <= 0 for _, p in prices) or
                any(a[0] >= b[0] for a, b in zip(prices, prices[1:]))):
            raise ValueError("bad close")
    except Exception as exc:
        print("[daily-stock] close:", type(exc).__name__, file=sys.stderr)
        doc["status"] = "price_pending"
        return
    record = screening["items"][chosen["code"]]
    if abs(prices[-1][1] - record["price"]) > .005001:
        doc["status"] = "price_pending"
        return
    stock = POOL[chosen["code"]]
    typical = {k: median(r[k] for r in group) for k in WEIGHTS}
    profile = dict(chosen, **stock, day=day, prices=prices, medians=typical,
                   eligible=len(picks), coverage=len(group), pool=len(POOL),
                   financials_as_of=doc["financials_as_of"], risk=CONFIG["risks"][stock["industry"]])
    note = CONFIG.get("notes", {}).get(chosen["code"] + ":" + chosen["period"])
    if note:
        profile["note"] = note
    profile.update(rule=screening["rule"], evidence=record)
    doc.update(status="ready", issues=[profile, *doc["issues"][:19]])
