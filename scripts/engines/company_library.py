"""Dated A-share research. Keep observations separate from the daily ranking."""
import json
import sys
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from statistics import quantiles
from urllib.parse import urlencode

from engines.daily_stock import CONFIG, POOL, closing_prices, number
from ohlcv_providers import _http_get_text

HORIZONS = (1, 5, 20, 60)
BENCHMARK = "510300"
ANNUAL = {"profit": "PARENTNETPROFIT", "core": "KCFJCXSYJLR", "roe": "ROEJQ",
          "cash": "NETCASH_OPERATE_PK", "ratio": "NCO_NETPROFIT"}
QUALITY = {"roe": "WEIGHTAVG_ROE", "margin": "XSMLL", "growth": "YSTZ"}
VALUATION = {"close": "CLOSE_PRICE", "pe": "PE_TTM", "pb": "PB_MRQ"}
SPENDING = {"operating": "NETCASH_OPERATE", "capex": "CONSTRUCT_LONG_ASSET",
            "distributions": "ASSIGN_DIVIDEND_PORFIT"}
BALANCE = {"goodwill": "GOODWILL", "equity": "TOTAL_EQUITY"}


def attach_stewardship(code, day, annual, raw):
    """Attach optional non-blocking corporate stewardship metrics (goodwill/equity & shareholder return ratio)."""
    out = {}
    bal_rows = [
        r for r in raw.get("balance", [])
        if r.get("SECURITY_CODE") == code and disclosed(r, day) and stamp(r, "REPORT_DATE") <= day
    ]
    if bal_rows:
        bal_rows.sort(key=lambda r: stamp(r, "REPORT_DATE"))
        latest_b = bal_rows[-1]
        eq = latest_b.get("TOTAL_EQUITY")
        gw = latest_b.get("GOODWILL")
        if number(eq) and eq > 0:
            out["goodwill_pct"] = round(max(0.0, float(gw or 0.0)) / float(eq) * 100.0, 2)
    fin_rows = raw.get("equity_fin", [])
    fin_sum = sum(
        float(r.get("ACCEPT_INVEST_CASH"))
        for r in fin_rows
        if r.get("SECURITY_CODE") == code and disclosed(r, day)
        and number(r.get("ACCEPT_INVEST_CASH")) and float(r.get("ACCEPT_INVEST_CASH")) > 0
    )
    dist_sum = sum(float(r["distributions"]) for r in annual if number(r.get("distributions")))
    if fin_sum > 0 and dist_sum > 0:
        out["dist_to_financing"] = round(dist_sum / fin_sum, 2)
    return out


def stamp(row, key):
    value = str(row.get(key) or "")[:10]
    try:
        return date.fromisoformat(value).isoformat()
    except ValueError:
        return ""


def disclosed(row, day):
    notice, updated = stamp(row, "NOTICE_DATE"), stamp(row, "UPDATE_DATE")
    return bool(notice and notice <= day and (not row.get("UPDATE_DATE") or updated and updated <= day))


def values(row, fields):
    return {k: round(row[f], 6) if number(row.get(f)) else None for k, f in fields.items()}


def names(items):
    return "(" + ",".join(json.dumps(v, ensure_ascii=False) for v in sorted(set(items))) + ")"


def fetch_rows(report, columns, where, size=500, sort="SECURITY_CODE", get=_http_get_text):
    """Refuse partial pages. Peer counts and dividend totals require the full response."""
    rows = []
    for page in range(1, 21):
        params = dict(reportName=report, columns=columns, filter=where, pageSize=size,
                      pageNumber=page, source="WEB", client="WEB", sortColumns=sort,
                      sortTypes=",".join("-1" for _ in sort.split(",")))
        url = "https://datacenter-web.eastmoney.com/api/data/v1/get?" + urlencode(params)
        data = json.loads(get(url, headers={"Referer": "https://data.eastmoney.com/"}, timeout=10))["result"]
        if not data or not data.get("data"):
            raise ValueError("No report data")
        rows.extend(data["data"])
        if page == data["pages"]:
            if len(rows) != data["count"]:
                raise ValueError("Incomplete response")
            return rows
    raise ValueError("Too many pages")


def read_sources(day, period, fetch=fetch_rows, *, universe=POOL):
    pool = "(SECURITY_CODE in " + names(universe) + ")"
    symbols = names(c + (".SH" if c.startswith("6") else ".SZ") for c in universe)
    year = int(day[:4])
    price_cols = "SECURITY_CODE,BOARD_NAME,TRADE_DATE,CLOSE_PRICE,PE_TTM,PB_MRQ"
    price_day = f"(TRADE_DATE='{day}')"
    prices = "RPT_VALUEANALYSIS_DET"
    queries = {
        "market": (prices, price_cols, price_day + pool, 50),
        "dividends": ("RPT_SHAREBONUS_DET", "SECURITY_CODE,REPORT_DATE,NOTICE_DATE,ASSIGN_PROGRESS,"
                      "EX_DIVIDEND_DATE,PRETAX_BONUS_RMB,BONUS_IT_RATIO",
                      pool + f"(REPORT_DATE>='{year-7}-01-01')", 500, "REPORT_DATE,SECURITY_CODE"),
    }
    for y in range(year - 6, year):
        queries[y] = ("RPT_F10_FINANCE_MAINFINADATA",
                      "SECURITY_CODE,REPORT_DATE,NOTICE_DATE,UPDATE_DATE," + ",".join(ANNUAL.values()),
                      f"(SECUCODE in {symbols})(REPORT_DATE='{y}-12-31')", 50, "REPORT_DATE")
        queries[f"cash{y}"] = ("RPT_F10_FINANCE_GCASHFLOW",
                               "SECURITY_CODE,REPORT_DATE,NOTICE_DATE,UPDATE_DATE," + ",".join(SPENDING.values()),
                               f"(SECUCODE in {symbols})(REPORT_DATE='{y}-12-31')", 50, "REPORT_DATE")

    failed = []

    def run(query):
        key, args = query
        try:
            return key, fetch(*args)
        except Exception as exc:
            failed.append(str(key))
            print("[research]", key, type(exc).__name__, file=sys.stderr)
            return key, []

    with ThreadPoolExecutor(3) as executor:
        raw = dict(executor.map(run, queries.items()))
        boards = {r["BOARD_NAME"] for r in raw["market"] if r.get("BOARD_NAME")}
        if boards:
            group = "(BOARD_NAME in " + names(boards) + ")"
            comparisons = {"peers": (prices, price_cols, price_day + group, 1000)}
            if period:
                comparisons["quality"] = ("RPT_LICO_FN_CPD", "SECURITY_CODE,BOARD_NAME,REPORTDATE,"
                                          "NOTICE_DATE,UPDATE_DATE," + ",".join(QUALITY.values()),
                                          f"(REPORTDATE='{period}')(SECURITY_TYPE=\"A股\")" + group)
            raw.update(executor.map(run, comparisons.items()))
    raw["errors"] = sorted(failed)
    return raw


def attach_spending(code, day, annual, raw):
    for item in annual:
        year = item["year"]
        for r in raw.get(f"cash{year}", []):
            if (r["SECURITY_CODE"] != code or stamp(r, "REPORT_DATE") != f"{year}-12-31"
                    or not disclosed(r, day) or stamp(r, "NOTICE_DATE") < f"{year}-12-31"):
                continue
            data = values(r, SPENDING)
            # Cross-check the two operating cash figures before combining statements.
            if (number(item.get("cash")) and all(number(v) for v in data.values())
                    and abs(data["operating"] - item["cash"]) <= max(1, abs(item["cash"]) * 1e-6)
                    and min(data["capex"], data["distributions"]) >= 0):
                item.update(capex=data["capex"], distributions=data["distributions"],
                            cash_notice=stamp(r, "NOTICE_DATE"))
    return annual


def annuals(code, day, raw):
    """Anchor to the newest published annual report, retaining internal gaps."""
    year = int(day[:4])
    rows = {}
    for y in range(year - 6, year):
        for r in raw.get(y, []):
            if (r["SECURITY_CODE"] == code and stamp(r, "REPORT_DATE") == f"{y}-12-31"
                    and disclosed(r, day) and stamp(r, "NOTICE_DATE") >= f"{y}-12-31"):
                rows[y] = dict(year=y, notice=stamp(r, "NOTICE_DATE"), **values(r, ANNUAL))
    end = year-1 if year-1 in rows or day[5:] >= "05-01" else year-2
    return attach_spending(code, day, [rows.get(y, {"year": y}) for y in range(end-4, end+1)], raw)


def dividends(code, day, rows, close):
    if not rows:
        return None
    # Separate the actual ex-date from the fiscal period and ignore proposed distributions.
    events = {}
    for r in rows:
        ex = stamp(r, "EX_DIVIDEND_DATE")
        if (r["SECURITY_CODE"] != code or r.get("ASSIGN_PROGRESS") != "实施分配"
                or not ex or ex > day or not disclosed(r, ex)):
            continue
        amount = r.get("PRETAX_BONUS_RMB")
        split = r.get("BONUS_IT_RATIO") or 0
        if number(amount) and amount > 0:
            events[ex] = dict(day=ex, cash=round(amount/10, 6), split=bool(split))
        elif split:
            events[ex] = dict(day=ex, cash=0, split=True)
    for event in CONFIG.get("special_dividends", {}).get(code, []):
        if event["day"] <= day:
            events.setdefault(event["day"], dict(event))["url"] = event["url"]
    year = int(day[:4])
    start = f"{year-1}{day[4:]}"
    recent = [r for d, r in events.items() if start < d <= day]
    cash = round(sum(r["cash"] for r in recent), 6)
    comparable = not any(r.get("split") for r in recent)
    trail = [events[d] for d in sorted(events, reverse=True) if int(d[:4]) >= year-5]
    return dict(events=trail, comparable=comparable, ttm=cash if comparable and cash else None,
                yield_pct=round(cash/close*100, 4) if comparable and cash and close and close > 0 else None)


def compare(rows, code, field, *, positive=False):
    """Current company excluded. Missing observations and negative multiples are not zero."""
    others = [r[field] for c, r in rows.items() if c != code and number(r.get(field))
              and (not positive or r[field] > 0)]
    out = {"n": len(others)}
    if len(others) >= 5:
        lo, mid, hi = quantiles(others, n=4, method="inclusive")
        out.update(low=round(lo, 4), median=round(mid, 4), high=round(hi, 4))
    return out


def by_board(rows, fields):
    groups = {}
    for r in rows:
        code, board = r["SECURITY_CODE"], r.get("BOARD_NAME")
        if board and code:
            groups.setdefault(board, {})[code] = values(r, fields)
    return groups


def research(day, reports, raw, period, *, universe=POOL):
    quotes = {r["SECURITY_CODE"]: r for r in raw.get("market", []) if stamp(r, "TRADE_DATE") == day}
    market = by_board([r for r in raw.get("peers", []) if stamp(r, "TRADE_DATE") == day], VALUATION)
    industry = by_board([r for r in raw.get("quality", []) if stamp(r, "REPORTDATE") == period
                         and disclosed(r, day)], QUALITY)
    names_by_code = {r["code"]: r["name"] for r in reports}
    cards = []
    for code, spec in universe.items():
        row = quotes.get(code, {})
        board = row.get("BOARD_NAME")
        price = values(row, VALUATION)
        peers = market.get(board, {})
        quality = industry.get(board, {})
        multiples = {k: compare(peers, code, k, positive=True) for k in ("pe", "pb")}
        stats = {k: dict(value=quality.get(code, {}).get(k), **compare(quality, code, k)) for k in QUALITY}
        annual_rows = annuals(code, day, raw)
        steward = attach_stewardship(code, day, annual_rows, raw)
        cards.append(dict(code=code, name=names_by_code.get(code) or code, board=board,
                          industry=spec.get("industry") or board or "待核对", org=spec.get("org"),
                          risk=CONFIG["risks"].get(spec.get("industry"), "新覆盖的重仓股，需核对非经常性损益、客户集中度、特别分红和资本开支。"),
                          **price, multiples=multiples, quality=stats, annual=annual_rows,
                          dividends=dividends(code, day, raw.get("dividends"), price["close"]),
                          **({"stewardship": steward} if steward else {})))
    return dict(day=day, period=period, cards=cards, errors=raw.get("errors", []))


def tracking(day, issues, previous, sessions, prices=closing_prices):
    """Record only observed editions. Use the same adjusted series at both endpoints."""
    book = {r["day"]: dict(r, windows=dict(r["windows"])) for r in previous if r["day"] <= day}
    for p in issues:
        if p["day"] <= day:
            book.setdefault(p["day"], dict(day=p["day"], code=p["code"], name=p["name"],
                                           rule=p.get("rule", "legacy"), period=p.get("period"),
                                           close=p["prices"][-1][1], windows={}))
    days = sorted({d for d in sessions if d <= day})
    positions = {d: i for i, d in enumerate(days)}
    requests = []
    for entry in book.values():
        start = positions.get(entry["day"])
        if start is None:
            continue
        for h in HORIZONS:
            if start+h >= len(days):
                break
            target = days[start+h]
            result = entry["windows"].setdefault(str(h), {"day": target})
            if (result["day"] == target and (not number(result.get("stock")) or not number(result.get("benchmark")))
                    and len(days)-1-start <= 60):
                requests.append((entry, result))
    if requests:
        def fetch(code):
            try:
                return code, {d: v for d, v in prices(code, day) if d <= day and number(v) and v > 0}
            except Exception as exc:
                print("[research] tracking", code, type(exc).__name__, file=sys.stderr)
                return code, {}

        symbols = {r["code"] for r, _ in requests} | {BENCHMARK}
        with ThreadPoolExecutor(4) as pool:
            curves = dict(pool.map(fetch, sorted(symbols)))
        for entry, result in requests:
            for key, code in (("stock", entry["code"]), ("benchmark", BENCHMARK)):
                series = curves[code]
                base, end = series.get(entry["day"]), series.get(result["day"])
                if base and end:
                    result[key] = round((end / base - 1) * 100, 4)
    return [book[d] for d in sorted(book, reverse=True)[:250]]


def load_library(doc, previous, *, source=read_sources, refresh=False):
    day = doc["day"]
    periods = Counter(r["period"] for r in doc.get("reports", []))
    period = max(periods, key=lambda p: (periods[p], p), default=None)
    if doc["status"] == "ready":
        period = doc["issues"][0]["period"]
    old = previous.get("library") or {}
    if not refresh and old.get("day") == day and old.get("period") == period and old.get("cards") and not old.get("errors"):
        doc["library"] = old
    else:
        try:
            raw = source(day, period)
            lib = research(day, doc.get("reports", []), raw, period)
            if lib["errors"] and old.get("day") == day and len(lib["errors"]) > len(old.get("errors", [])):
                print("[research] keeping complete same-day data after partial refresh", lib["errors"])
                lib = old
            doc["library"] = lib
        except Exception as exc:
            print("[research] library:", type(exc).__name__, file=sys.stderr)
            doc["library"] = old if old.get("day") == day else {}


def enrich(doc, previous, sessions, *, source=read_sources, prices=closing_prices, refresh=False):
    from engines.compound import screen
    from engines.daily_stock import publish
    day = doc["day"]
    prior = previous.get("screen")
    retry = (not prior and previous.get("library", {}).get("period")) or (prior and not prior.get("complete"))
    load_library(doc, previous, source=source, refresh=refresh or retry)
    screen(doc, previous)
    publish(doc, prices)
    doc["tracking"] = tracking(day, doc.get("issues", []), previous.get("tracking", []), sessions, prices)
    lib = doc.get("library", {})
    cards = lib.get("cards", [])
    full = sum(all(number(r.get("core")) for r in c["annual"]) for c in cards)
    print(f"[research] {day} companies={len(cards)} five_year={full} tracked={len(doc['tracking'])}"
          f" gaps={lib.get('errors')}")
