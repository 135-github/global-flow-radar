"""Forward-only observations. A prior publication, including misses, is never recalculated."""
from copy import deepcopy
from math import isfinite

from engines import review
from engines.wealth import ASSETS, change_map, monthly, ordinal

# A rule change needs a new series ID. Months refer to the outcome, including for TLT.
REGISTERED = "2026-12-26"
SERIES = "20261226-v1"
TICKERS = ("MSFT", "AMZN", "GOOGL", "META")
# id, topic, condition, success, sample count per round, initial outcome period, required data
RULES = (
    ("debt", "美国财政", "美国联邦收支余额占 GDP 比例比上年高", "公众持债率下降", 1, "2027",
     ("FYPUGDA188S", "FYFSGDA188S")),
    ("ai", "AI 投资", "四家公司中，上一财年资本开支同比增长至少 20%", "该公司本财年自由现金流增长", 4, "2027 MSFT", TICKERS),
    ("gold", "购买力", "美国十年期实际利率月末下降", "黄金 ETF 当月上涨", 6, "2027-01", ()),
    ("tic", "资金迁移", "境外持有的美国长期证券当月估值上升", "境外当月净买入美国长期证券", 6, "2027-01", ("TIC",)),
    ("power", "战略资源", "美国电力产业产出同比增长", "全球铜价同比上涨", 6, "2027-01", ("PCOPPUSDM", "IPG2211S")),
    ("bonds", "资产情景", "上月末信用偏好、通胀预期较三个月前均未上升", "当月长期美债 TLT 跑赢美股 SPY", 6, "2027-02", ()),
)


def shift(month, offset=1):
    n = ordinal(month) - 1 + offset
    return f"{n//12:04}-{n%12+1:02}"


def advance(key, period):
    if key == "debt":
        return str(int(period)+1)
    if key == "ai":
        year, ticker = period.split()
        i = TICKERS.index(ticker)+1
        return f"{int(year)+(i == len(TICKERS))} {TICKERS[i % len(TICKERS)]}"
    return shift(period)


def register(report):
    """One-time registration from the published V21 reference snapshot."""
    return dict(series=SERIES, registered=REGISTERED, reference=report["batch_id"], signals={}, prices={k:{} for k in ASSETS}, items=[
        dict(key=r[0], topic=r[1], condition=r[2], outcome=r[3], size=r[4], start=r[5],
             unit=t["unit"], baseline=[t["yes"], t["total"]], records=[], revisions=[])
        for r, t in zip(RULES, report["trials"])
    ])


def summary(item):
    hits = [r["hit"] for r in item["records"] if r["trigger"]]
    size = item["size"]
    full, count = divmod(len(hits), size)
    rounds = [sum(hits[i:i+size]) for i in range(0, full*size, size)]
    return dict(rounds=rounds, passed=sum(2*n > size for n in rounds), count=count,
                hits=sum(hits[full*size:]), total=len(hits))


def lock_signals(book, report, macro):
    """Lock the bond regime before its outcome month ends. No retrospective signals."""
    stamp = report["generated_at"]
    now = stamp[:7]
    if now < RULES[-1][5] or now in book["signals"]:
        return
    changes = []
    for name in ("us_credit_ratio", "us_real_yields"):
        rows = (macro.get("series", {}).get(name) or {}).get("rows") or []
        monthly_days = {r[0] for r in rows if len(r) > 3 and r[3] is not None}
        if (not rows or rows[-1][0][:7] != now or rows[-1][0] > stamp[:10]
                or any(review.last_session(shift(now, i)) not in monthly_days for i in (-1, -4))
                or any(s.get("id")==name and s["status"] != "ok" for s in macro.get("sources", []))):
            return
        delta = change_map(monthly(rows, stamp, 3), 3, name == "us_real_yields")
        value = delta.get(shift(now, -1))
        if value is None:
            return
        changes.append(value)
    book["signals"][now] = dict(date=stamp[:10], batch=report["batch_id"], changes=changes)


def candidates(trial, key, book):
    for trigger, rows in ((True, trial["samples"]), (False, trial["controls"])):
        for period, hit, change in rows:
            if key == "ai":
                year, symbol = period.split()
                period = f"{int(year)+1} {symbol}"
            if key == "bonds":
                signal = book["signals"].get(period)
                if signal is None:
                    continue
                active = max(signal["changes"]) <= 0
            else:
                active = trigger
            yield period, dict(trigger=active, hit=hit, value=change)


def closed(key, period, stamp, macro, latest):
    if key == "debt":
        return period+"-09-30" < stamp
    if key == "ai":
        year, symbol = period.split()
        return year+("-06-30" if symbol == "MSFT" else "-12-31") < stamp
    if period >= stamp[:7]:
        return False
    # Do not treat the last available daily price in a stale series as a month-end close.
    if key == "gold":
        daily = (macro.get("series", {}).get("us_real_yields") or {}).get("rows") or []
        if not daily or daily[-1][0][:7] <= period:
            return False
    required = {"bonds": ("TLT", "SPY"), "gold": ("GLD",)}.get(key, ())
    dates = {m["id"]: (m.get("as_of") or "")[:7] for m in latest.get("global_markets", [])}
    return all(dates.get(k, "") > period for k in required)


def eligible(key, period, prices, real_days):
    if key == "gold":
        return all(month in prices["GLD"] and review.last_session(month) in real_days
                   for month in (period, shift(period, -1)))
    if key == "bonds":
        return all(month in prices[k] for k in ("TLT", "SPY")
                   for month in (period, shift(period, -1)))
    return True


def update(prior, report, latest, macro, histories=None):
    if not prior or prior.get("series") != SERIES:
        raise ValueError("Missing registered hypothesis history")
    if "score" in prior["items"][0]:
        validate(prior, report)
    stamp = report["generated_at"][:10]
    book = deepcopy(prior)
    prices = review.confirmed_prices(histories or {}, report, latest)
    for key, series in prices.items():
        for month, reading in series.items():
            if month >= REGISTERED[:7]:
                book["prices"][key].setdefault(month, dict(**reading, date=stamp, batch=report["batch_id"]))
    real = (macro.get("series", {}).get("us_real_yields") or {}).get("rows") or []
    real_days = {r[0] for r in real if len(r) > 1 and r[1] is not None}
    if any(s.get("id")=="us_real_yields" and s["status"] != "ok" for s in macro.get("sources", [])):
        real_days.clear()
    lock_signals(book, report, macro)
    for rule, item, trial in zip(RULES, book["items"], report["trials"]):
        key = item["key"]
        old = {r["period"]: r for r in item["records"]}
        values = dict(candidates(trial, key, book))
        period = item["start"]
        unavailable = [s for s in rule[6] if report["sources"][s]["state"] != "ok"]
        past = {r["period"]: r for r in item["revisions"]}
        # Keep the first release as the score and every subsequent published revision for review.
        for p, row in old.items():
            later = values.get(p)
            blocked = p.split()[-1] in unavailable if key == "ai" else bool(unavailable)
            if (later and not blocked and eligible(key, p, prices, real_days)
                    and any(past.get(p, row)[k] != v for k,v in later.items())):
                item["revisions"].append(dict(period=p, date=stamp, batch=report["batch_id"], **later))
            period = advance(key, p)
        while closed(key, period, stamp, macro, latest):
            if key == "bonds" and period not in book["signals"]:
                item["records"].append(dict(period=period, date=stamp, batch=report["batch_id"],
                                            trigger=False, hit=None, value=None, missed=True))
            elif (period not in values or not eligible(key, period, prices, real_days)
                  or (period.split()[-1] in unavailable if key == "ai" else unavailable)):
                break
            else:
                item["records"].append(dict(period=period, date=stamp, batch=report["batch_id"], **values[period]))
            period = advance(key, period)
        item.update(next=period, pending=unavailable, score=summary(item))
    report["review"] = dict(entries=review.calendar(book, stamp), events=review.changes(prior, book))
    validate(book, report)
    return book


def validate(book, report):
    stamp = report["generated_at"][:10]
    if (book["registered"] != REGISTERED or book["series"] != SERIES or not book["reference"]
            or len(book["items"]) != len(RULES)):
        raise ValueError("Invalid hypothesis registry")
    if set(book["prices"]) != set(ASSETS):
        raise ValueError("Invalid price series")
    for asset, series in book["prices"].items():
        for month, obs in series.items():
            if obs.get("as_of") != review.last_session(month, "GLOBAL" if asset == "BRENT" else "US"):
                raise ValueError("Missing month-end evidence")
            if not (REGISTERED[:7] <= month < obs["date"][:7] and obs["date"] <= stamp and
                    obs["batch"] and isfinite(obs["close"]) and obs["close"] > 0):
                raise ValueError("Invalid forward price")
    for month, signal in book["signals"].items():
        if not (RULES[-1][5] <= month == signal["date"][:7] and signal["date"] <= stamp and
                signal["batch"] and len(signal["changes"]) == 2 and all(map(isfinite,signal["changes"]))):
            raise ValueError("Invalid signal timestamp")
    for rule, item, trial in zip(RULES, book["items"], report["trials"]):
        key = item["key"]
        if (tuple(item[k] for k in ("key","topic","condition","outcome","size","start")) != rule[:6]
                or item["score"] != summary(item) or item["unit"] != trial["unit"]
                or not 0 <= item["baseline"][0] <= item["baseline"][1]):
            raise ValueError("Rule or score changed")
        period, last = item["start"], REGISTERED
        dates = {}
        for r in item["records"]:
            if r["period"] != period or not last <= r["date"] <= stamp:
                raise ValueError("Non-contiguous hypothesis history")
            if key in ("debt", "ai"):
                if not closed(key, period, r["date"], {}, {}):
                    raise ValueError("Unfinished year")
            elif period >= r["date"][:7]:
                raise ValueError("Unfinished month")
            dates[period] = last = r["date"]
            period = advance(key, period)
        if period != item["next"]:
            raise ValueError("Invalid next observation")
        for r in item["records"] + item["revisions"]:
            p = r["period"]
            if not (r["batch"] and p in dates and dates[p] <= r["date"] <= stamp and type(r["trigger"]) is bool):
                raise ValueError("Invalid observation")
            if key == "bonds":
                signal = book["signals"].get(p)
                if signal is None and r.get("missed") and r["value"] is None and not r["trigger"] and r["hit"] is None:
                    continue
                if signal is None or (max(signal["changes"]) <= 0) != r["trigger"]:
                    raise ValueError("Unregistered regime")
            if not isfinite(r["value"]) or type(r["hit"]) is not bool:
                raise ValueError("Invalid observation value")
