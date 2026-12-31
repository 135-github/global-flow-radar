"""Confirm a dated HK ETF bar using the exchange's daily quotations table."""
from datetime import date, timedelta
import re

from sessions import DATES

NAMES = {"2800":"TRACKER FUND", "2828":"HSCEI ETF", "3033":"CSOP HS TECH"}
MONTHS = "JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split()
SOURCE = "港交所日报核对收盘与成交量"


def parse(body, day):
    dt = date.fromisoformat(day)
    stamp = f"{dt.day} {MONTHS[dt.month-1]} {dt.year}"
    if not re.search(r"DATE:\s*0?"+stamp+r"\b", body[:8000]) or "DAILY QUOTATIONS" not in body[:8000]:
        raise ValueError("HKEX date mismatch")
    table = body.split("PRV.CLO./", 1)[-1]
    if "SHARES TRADED/" not in table[:130] or not re.search(r"CLOSING\s+BID\s+LOW",table[:180]):
        raise ValueError("HKEX header")
    lines = re.split(r"\r+\n|\n|\r", table)
    out = {}
    for i, line in enumerate(lines[:-1]):
        fields = line.lstrip(" *").split()
        if not fields or fields[0] not in NAMES:
            continue
        key = fields[0]
        if " ".join(fields[1:-4]) != NAMES[key]+" HKD":
            continue
        # The first row contains previous close / ask / high / volume.
        # The next contains close / bid / low / turnover. Neither contains open.
        second = lines[i+1].split()
        if len(second) != 4 or key in out:
            raise ValueError("ambiguous HKEX row")
        prev, high, close, low = map(float,(fields[-4], fields[-2], second[0], second[2]))
        volume = int(fields[-1].replace(",",""))
        if 0 < prev < 1e6 and 0 < low <= close <= high < 1e6 and volume > 0:
            out[key] = prev,high,low,close,volume
    return out


def fetch(day):
    import requests
    dt = date.fromisoformat(day)
    url = "https://www.hkex.com.hk/eng/stat/smstat/dayquot/d"+dt.strftime("%y%m%d")+"e.htm"
    # Limit transfer to the quotations section. The later trade log can be very large.
    with requests.get(url,stream=True,timeout=(4,12)) as response:
        response.raise_for_status()
        buf = bytearray()
        for chunk in response.iter_content(65536):
            buf.extend(chunk)
            if len(buf) >= 1024*1024:
                break
    return parse(buf.decode("latin1"), day)


def confirm(key, through, bars, quote, recent):
    if not quote or len(bars)<2:
        return None
    prev,high,low,close,volume = quote
    prior = date.fromisoformat(through)-timedelta(days=1)
    while prior.weekday()>=5 or prior.isoformat() in DATES["HK"]:
        prior -= timedelta(days=1)
    replace = bars[-1][0]==through
    base = bars[:-1] if replace else bars
    if base[-1][0]!=prior.isoformat() or abs(base[-1][4]-prev)>.00051 or not .70<close/prev<1.30:
        return None
    if replace:
        row = bars[-1]
    else:
        # The exchange report has no opening price. Require an independent
        # unadjusted daily bar and its preceding session before appending.
        tail = recent("hk"+key.zfill(5), recent=12, adjusted=False,timeout=6)
        rows = [b for b in tail if b[0]<=through]
        if (len(rows)<2 or rows[-1][0]!=through or rows[-2][0]!=prior.isoformat()
                or abs(rows[-2][4]-prev)>.00051):
            return None
        row = rows[-1]
    if not (low<=row[1]<=high and row[5]>0 and abs(row[5]-volume)<=.01*volume and
            all(abs(a-b)<=.00051 for a,b in zip(row[2:5],(high,low,close)))):
        return None
    return base+[[through,row[1],high,low,close,volume]]

DAILY = "Yahoo Finance 单日与近月日线复核"


def next_session(bars, through):
    """Only append to an existing history, never skip an exchange session."""
    target=date.fromisoformat(through)
    if len(bars)<2 or target.weekday()>=5 or through in DATES["HK"]:
        return False
    prev=target-timedelta(days=1)
    while prev.weekday()>=5 or prev.isoformat() in DATES["HK"]:
        prev-=timedelta(days=1)
    return bars[-1][0]==prev.isoformat() and bars[-1][5]>0


def supplement(key, through, bars, get=None):
    """A 1d chart has the previous close even if the range feed omits yesterday.

    This is one provider, not two independent confirmations. Never replace old
    bars or generate missing OHLC values from the closing price.
    """
    import json
    from math import isfinite
    from datetime import datetime, timezone
    if key not in NAMES or not next_session(bars,through):
        return None
    if get is None:
        from ohlcv_providers import _http_get_text as get
    symbol=key+".HK"
    zone=timezone(timedelta(hours=8))
    def read(span):
        url=f"https://query2.finance.yahoo.com/v8/finance/chart/{symbol}?interval=1d&range={span}"
        payload=json.loads(get(url,timeout=7))["chart"]
        if payload.get("error") or len(payload["result"])!=1:
            raise ValueError("invalid range")
        chart=payload["result"][0]
        meta=chart["meta"]
        if (meta["symbol"],meta["currency"],meta["exchangeTimezoneName"])!=(symbol,"HKD","Asia/Hong_Kong"):
            raise ValueError("instrument mismatch")
        stamp=datetime.fromtimestamp(meta["regularMarketTime"],zone)
        if stamp.date().isoformat()!=through or stamp.hour<(12 if through in DATES["HK_EARLY"] else 16):
            raise ValueError("not a closing session")
        times=chart["timestamp"]
        quote=chart["indicators"]["quote"][0]
        keys=("open","high","low","close","volume")
        if not times or any(len(quote[k])!=len(times) for k in keys):
            raise ValueError("incomplete quote")
        days=[datetime.fromtimestamp(t,zone).date().isoformat() for t in times]
        if days[-1]!=through or days!=sorted(set(days)):
            raise ValueError("stale or duplicate candle")
        return meta,{d:[quote[k][i] for k in keys] for i,d in enumerate(days)}

    meta,daily=read("1d")
    if len(daily)!=1 or not isfinite(meta["chartPreviousClose"]) or abs(meta["chartPreviousClose"]-bars[-1][4])>.00051:
        return None
    _,month=read("1mo")
    raw=daily[through]
    if not all(type(n) in (int,float) and isfinite(n) and n>0 for n in raw+month[through]):
        return None
    op,hi,lo,close,volume=raw
    if (not lo<=min(op,close)<=max(op,close)<=hi or type(volume) is not int or
            not .7<close/bars[-1][4]<1.3 or not isfinite(meta["regularMarketPrice"]) or abs(meta["regularMarketPrice"]-close)>.00051 or
            any(abs(a-b)>.00051 for a,b in zip(raw[:4],month[through][:4])) or
            abs(volume-month[through][4])>.01*volume):
        return None
    # Check a second time window against recent actual trading sessions.
    matches=0
    for old in bars[-7:]:
        other=month.get(old[0])
        if not old[5] or not other or not other[4]:
            continue
        if (not other[3] or not isfinite(other[3]) or not isfinite(other[4]) or abs(old[4]-other[3])>.00051 or
                abs(old[5]-other[4])>.05*old[5]):
            return None
        matches+=1
    if matches<3:
        return None
    return bars+[[through,*(round(n,3) for n in raw[:4]),volume]]
