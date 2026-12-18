"""One exchange calendar for the browser clock and the daily collector."""
import json
from datetime import timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

_calendar = Path(__file__).resolve().parents[1] / "docs/js/tradingDates.js"
DATES = json.loads(_calendar.read_text(encoding="utf-8").strip().removeprefix("export default ").removesuffix(";"))
ZONES = {"CN": "Asia/Shanghai", "HK": "Asia/Hong_Kong", "US": "America/New_York"}


def closed_through(market, symbol, now):
    """Last eligible date. Actual bars must still come from a provider."""
    if now.tzinfo is None:
        raise ValueError("Collection time must be timezone-aware")
    # These daily candles have vendor-specific cutoffs. Only use prior dates
    # after New York midnight instead of assuming the stock exchange close.
    continuous = symbol in {"BRENT", "USDCNY", "USDHKD", "DXY"} or market not in ZONES
    local = now.astimezone(ZoneInfo(ZONES["US" if continuous else market]))
    day = local.date()
    if continuous:
        day -= timedelta(days=1)
    else:
        early = day.isoformat() in DATES.get(market + "_EARLY", ())
        close = {"CN": 900, "US": 780 if early else 960, "HK": 730 if early else 970}[market]
        # Wait for the provider to settle the daily candle after the closing auction.
        if local.hour * 60 + local.minute < close + 15:
            day -= timedelta(days=1)
    while day.weekday() >= 5 or (not continuous and day.isoformat() in DATES[market]):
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
