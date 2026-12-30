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
