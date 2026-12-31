"""Bounded provider retries and exact-session ETF repairs. No forecast or forward fill."""
import json
import math
import time
from collections import Counter, defaultdict
from datetime import date
from urllib.parse import urlencode

WINDOW = 120


def positive(value):
    return type(value) in (int, float) and math.isfinite(value) and value > 0


def nav_comparison(pairs):
    """Classify lower-resolution evidence without relaxing the fill threshold."""
    if not pairs:
        return "unconfirmed"
    if all(abs(a-b) <= .000101 for a,b in pairs):
        return "matched"
    if (len(pairs) >= 5 and all(round(b,3) == b and abs(a-b) <= .000500001 for a,b in pairs)
            and sum(round(a,3) != a for a,_ in pairs) >= 3):
        return "precision"
    return "conflict"


def windows(prices):
    return {c: sorted(set(days))[-WINDOW:] for c, days in prices.items()}


def missing(days, rows, code):
    return [d for d in days if not positive(rows.get(d, {}).get(code))]


def nav_row(row, code, *, sina=False):
    """Validate identity, date and absolute unit NAV before comparing feeds."""
    if not isinstance(row, dict):
        raise ValueError("Malformed NAV record")
    for field in ("FCODE", "fundCode", "fundcode"):
        if row.get(field) not in (None, "", code):
            raise ValueError("Foreign fund in NAV data")
    raw_day = row["fbrq" if sina else "FSRQ"]
    if not isinstance(raw_day, str) or (len(raw_day) != 10 and raw_day[10:11] not in ("T", " ")):
        raise ValueError("Invalid NAV date")
    day = date.fromisoformat(raw_day[:10]).isoformat()
    if day != raw_day[:10]:
        raise ValueError("Unexpected NAV date format")
    raw = row["jjjz" if sina else "DWJZ"]
    if isinstance(raw, bool):
        raise ValueError("Invalid NAV type")
    value = round(float(raw), 4)
    if not positive(value):
        raise ValueError("Invalid unit NAV")
    return day, value


def em_history(code, start, end, get):
    result = {}
    for page in range(1, 8):
        query = urlencode(dict(fundCode=code, pageIndex=page, pageSize=20, startDate=start, endDate=end))
        items = json.loads(get("https://api.fund.eastmoney.com/f10/lsjz?" + query,
                               headers={"Referer": "https://fundf10.eastmoney.com/"}, timeout=8))["Data"]["LSJZList"]
        for row in items:
            d, value = nav_row(row, code)
            if start <= d <= end and result.setdefault(d, value) != value:
                raise ValueError("Conflicting NAV")
        if len(items) < 20 or start in result:
            break
    return result


def sina_nav(code, start, end, get):
    query = urlencode(dict(symbol=code, datefrom=start, dateto=end, page=1, num=150))
    result = json.loads(get("https://stock.finance.sina.com.cn/fundInfo/api/openapi.php/"
                            "CaihuiFundInfoService.getNav?" + query, timeout=8))["result"]
    if str(result["status"]["code"]) != "0":
        raise ValueError("NAV feed rejected request")
    values = {}
    for row in result["data"]["data"]:
        day, value = nav_row(row, code, sina=True)
        if start <= day <= end:
            if values.setdefault(day, value) != value:
                raise ValueError("Conflicting NAV")
    return values


class Recovery:
    def __init__(self, sleep=time.sleep, clock=time.monotonic):
        self.sleep, self.clock = sleep, clock
        self.events = []
        self.probes = {}
        self.counts = Counter()
        self.days = {}
        self.nav_origins = {}
        self.nav_conflicts = defaultdict(set)
        self.attempts = 0

    def note(self, kind, key, source, count=1):
        self.counts[kind] += count
        self.events.append(dict(kind=kind, key=key, source=source, count=count))

    def request(self, key, source, fetch):
        for i in range(2):
            try:
                return fetch()
            except Exception as exc:
                status = getattr(getattr(exc, "response", None), "status_code", None)
                if i or (status and 400 <= status < 500 and status not in (408, 429)) or self.attempts >= 12:
                    self.note("failed", key, source)
                    raise
                self.attempts += 1
                self.note("retry", key, source)
                self.sleep(0.6 if status != 429 else 2)

    def import_repairs(self, cache):
        """Count independently checked exchange records once when the next batch is sealed."""
        for day, codes in cache.get("pending_repairs", {}).items():
            if (len(codes) != len(set(codes)) or not codes or
                    any(not positive(cache["by_date"][day][c]) or
                        cache["origins"][day][c] != "上交所 · 基金规模" for c in codes)):
                raise ValueError("Invalid exchange repair manifest")
            self.note("shares", day, "上交所 · 跨批次补采", len(codes))

    def repair_shares(self, specs, prices, cache, origins, sse=None, szse=None):
        from ohlcv_providers import fetch_sse_etf_day, repair_szse_day
        sse, szse = sse or fetch_sse_etf_day, szse or repair_szse_day
        self.days = windows(prices)
        gaps = defaultdict(set)
        for m in specs:
            code = m["code"]
            # Today's exchange report already has a dedicated release/retry path.
            for day in missing(self.days.get(code, [])[:-1], cache, code):
                gaps[day, m["exchange"]].add(code)
        stop = self.clock() + 110
        for (day, market), codes in sorted(gaps.items(), reverse=True)[:48]:
            if self.clock() >= stop:
                break
            if market == "SSE":
                try:
                    values = self.request(day, "上交所", lambda: sse(codes, day))
                except Exception:
                    continue
                filled = 0
                for code, value in values.items():
                    if code in codes and positive(value) and not positive(cache.get(day, {}).get(code)):
                        cache.setdefault(day, {})[code] = value
                        origins.setdefault(day, {})[code] = "上交所 · 基金规模"
                        filled += 1
            else:
                filled = len(szse(codes, day, cache, origins, delays=(0, 1)))
            if filled:
                self.note("shares", day, "上交所" if market == "SSE" else "深交所", filled)

    def repair_nav(self, cache, origins, fetch=None, primary=None):
        from ohlcv_providers import _http_get_text
        fetch = fetch or (lambda c, start, end: sina_nav(c, start, end, _http_get_text))
        primary = primary or (lambda c, start, end: em_history(c, start, end, _http_get_text))
        stop = self.clock() + 130
        for code, days in self.days.items():
            # Keep quarantined dates out of both repairs and their reference sample.
            blocked = self.nav_conflicts.get(code, ())
            eligible = [d for d in days if d not in blocked]
            gaps = missing(eligible, cache, code)
            if not gaps or self.clock() >= stop:
                continue
            # The regular warm fetch only sees the last 20 entries.
            older = [d for d in gaps if d not in days[-20:]]
            if older:
                try:
                    earlier = self.request(code, "东方财富历史净值", lambda: primary(code, older[0], older[-1]))
                except Exception:
                    earlier = {}
                count = 0
                for d in older:
                    if positive(earlier.get(d)) and not positive(cache.get(d, {}).get(code)):
                        cache.setdefault(d, {})[code] = earlier[d]
                        origins.get(d, {}).pop(code, None)
                        count += 1
                if count:
                    self.note("nav", code, "东方财富", count)
                    gaps = missing(eligible, cache, code)
                if not gaps:
                    continue
            try:
                series = self.request(code, "新浪基金", lambda: fetch(code, days[0], days[-1]))
            except Exception:
                self.probes["新浪基金 · 净值复核", code] = "failed"
                continue
            # Compare overlapping sessions before accepting a second provider.
            common = [d for d in eligible if positive(series.get(d)) and positive(cache.get(d, {}).get(code))
                      and origins.get(d, {}).get(code) != "新浪基金"]
            comparison = nav_comparison([(cache[d][code], series[d]) for d in common])
            if comparison != "matched":
                self.note(comparison, code, "新浪基金")
                self.probes["新浪基金 · 净值复核", code] = "conflict" if comparison == "conflict" else "incomplete"
                continue
            self.probes["新浪基金 · 净值复核", code] = "ok" if any(positive(series.get(d)) for d in gaps) else "pending"
            count = 0
            for d in gaps:
                if positive(series.get(d)) and not positive(cache.get(d, {}).get(code)):
                    cache.setdefault(d, {})[code] = series[d]
                    origins.setdefault(d, {})[code] = "新浪基金"
                    count += 1
            if count:
                self.note("nav", code, "新浪基金", count)
