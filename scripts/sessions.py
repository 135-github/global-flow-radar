"""One exchange calendar for the browser clock and the daily collector."""
import json
from datetime import date, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

_calendar = Path(__file__).resolve().parents[1] / "docs/js/tradingDates.js"
DATES = json.loads(_calendar.read_text(encoding="utf-8").strip().removeprefix("export default ").removesuffix(";"))
ZONES = {"CN": "Asia/Shanghai", "HK": "Asia/Hong_Kong", "US": "America/New_York"}
OVERNIGHT = {"BRENT", "USDCNY", "USDHKD", "DXY"}
BUFFER_MINUTES = 15


def overnight_session(day):
    """Exclude weekend quote tails and common holidays from daily histories."""
    try:
        d = date.fromisoformat(day)
    except (TypeError, ValueError):
        return False
    return d.weekday() < 5 and day not in DATES["GLOBAL"]


def overnight_cutoff(symbol, day):
    """New York time. FX is a reporting convention, not a central exchange close."""
    if symbol == "DXY" and day.weekday() < 4:
        return 19 * 60 + 15
    return 17 * 60


def closed_through(market, symbol, now):
    """Last eligible date. Actual bars must still come from a provider."""
    if now.tzinfo is None:
        raise ValueError("Collection time must be timezone-aware")
    overnight = symbol in OVERNIGHT
    unknown = market not in ZONES
    local = now.astimezone(ZoneInfo(ZONES["US" if overnight or unknown else market]))
    day = local.date()
    minutes = local.hour * 60 + local.minute
    if overnight:
        if minutes < overnight_cutoff(symbol, day) + BUFFER_MINUTES:
            day -= timedelta(days=1)
        while not overnight_session(day.isoformat()):
            day -= timedelta(days=1)
        return day.isoformat()
    if unknown:
        day -= timedelta(days=1)
    else:
        early = day.isoformat() in DATES.get(market + "_EARLY", ())
        close = {"CN": 900, "US": 780 if early else 960, "HK": 730 if early else 970}[market]
        # Wait for the provider to settle the daily candle after the closing auction.
        if minutes < close + BUFFER_MINUTES:
            day -= timedelta(days=1)
    while day.weekday() >= 5 or (not unknown and day.isoformat() in DATES[market]):
        day -= timedelta(days=1)
    return day.isoformat()


def flow_day(sessions, shares, tracked, previous=None):
    """Prefer a newly disclosed majority, otherwise keep a verified anchor across outages."""
    if not sessions:
        raise ValueError("No ETF trading sessions")
    for day in reversed(sessions):
        if previous and day < previous:
            break
        if len(tracked.intersection(shares.get(day, {}))) * 2 >= len(tracked):
            return day
    if previous and previous in sessions:
        return previous
    return sessions[-1]
