"""Calendar checks and actionable review dates for the prospective register."""
from datetime import date, timedelta
from functools import lru_cache
from math import isfinite

from sessions import DATES


def after_month(period):
    start = date.fromisoformat(period + "-01")
    return (start.replace(day=28) + timedelta(days=4)).replace(day=1)


@lru_cache(maxsize=512)
def last_session(period, market="US"):
    day = after_month(period) - timedelta(days=1)
    while day.weekday() >= 5 or day.isoformat() in DATES[market]:
        day -= timedelta(days=1)
    return day.isoformat()


def confirmed_prices(histories, report, latest):
    """Exact, calendar-eligible closes only. A later quote alone cannot repair a missing bar."""
    dates = {m["id"]: (m.get("as_of") or "")[:7] for m in latest.get("global_markets", [])}
    checked = {}
    for key, series in report["prices"].items():
        rows = (histories.get(key) or {}).get("bars") or []
        bars = {r[0]:r[4] for r in rows if len(r)>4}
        checked[key] = {}
        for month, price in series:
            if month >= min(dates.get(key, ""), report["generated_at"][:7]):
                continue
            day = last_session(month, "GLOBAL" if key == "BRENT" else "US")
            if isfinite(price) and price > 0 and bars.get(day) == price:
                checked[key][month] = dict(close=price, as_of=day)
    return checked


def earliest(key, period):
    if key == "debt":
        return period + "-10-01"
    if key == "ai":
        year, symbol = period.split()
        return after_month(year + ("-06" if symbol == "MSFT" else "-12")).isoformat()
    return after_month(period).isoformat()


def calendar(book, stamp):
    entries = []
    for item in book["items"]:
        key, period = item["key"], item["next"]
        first = earliest(key, period)
        # An unavailable filing for one company does not block the others.
        missing = [s for s in item["pending"] if key != "ai" or s == period.split()[1]]
        if first <= stamp and missing:
            state = "source"
        elif first <= stamp:
            state = "waiting"
        elif key == "bonds" and period == stamp[:7]:
            state = "locked" if period in book["signals"] else "signal"
        elif key not in ("debt","ai") and period > stamp[:7]:
            state = "planned"
        else:
            state = "active"
        entries.append(dict(key=key, period=period, earliest=first, state=state,
                            sources=missing, remaining=item["size"] - item["score"]["count"]))
    return sorted(entries, key=lambda r: r["earliest"])


def changes(before, book):
    events = []
    for old, item in zip(before["items"], book["items"]):
        key = item["key"]
        for r in item["records"][len(old["records"]):]:
            label = ("missed" if r.get("missed") else "inactive" if not r["trigger"]
                     else "hit" if r["hit"] else "miss")
            events.append(dict(key=key, kind=label, period=r["period"]))
        for r in item["revisions"][len(old["revisions"]):]:
            events.append(dict(key=key, kind="revision", period=r["period"]))
        rounds = item["score"]["rounds"]
        for i in range(len(old.get("score", {}).get("rounds", [])), len(rounds)):
            outcome = "passed" if rounds[i]*2 > item["size"] else "failed"
            events.append(dict(key=key, kind=outcome, period=str(i+1)))
    for month in sorted(set(book["signals"]) - set(before["signals"])):
        events.append(dict(key="bonds", kind="locked", period=month))
    return events
