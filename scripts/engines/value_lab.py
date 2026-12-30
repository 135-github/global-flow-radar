"""Point-in-time company multiples and disclosed US holdings. No user inputs."""
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from math import isfinite
import re

from engines import company_library as library

US = {"161125": None, "161130": "159696"}
COLUMNS = "SECURITY_CODE,TRADE_DATE,PE_TTM,PB_MRQ"


def calendar(series, day):
    # Domestic NAV publication dates proxy the trading calendar. Exclude partial months.
    months = {}
    for stamp, _ in series:
        d = date.fromisoformat(stamp)
        if d.weekday() < 5 and d.day >= 20 and stamp[:7] < day[:7]:
            months[stamp[:7]] = max(stamp, months.get(stamp[:7], ""))
    return sorted(months.values())[-60:]


def multiple(value):
    try:
        n = float(value)
    except (ValueError, TypeError):
        return None
    return round(n, 4) if isfinite(n) else None


def history(codes, dates, cache, read, errors):
    old = {d: i for i, d in enumerate(cache.get("dates", []))}
    saved = cache.get("series", {})
    series = {c: [saved[c][old[d]] if c in saved and d in old else None for d in dates] for c in codes}
    # None means no source row. [None, None] is a reported row without multiples.
    # Retry holes and failed groups. Store gaps before the first known listing separately.
    work = []
    for start in range(0, len(dates), 6):
        pending = [i for i in range(start, min(len(dates), start+6)) if any(series[c][i] is None for c in codes)]
        need = [c for c in codes if any(series[c][i] is None for i in pending)]
        for j in range(0, len(need), 75):
            work.append((need[j:j+75], {dates[i]: i for i in pending}))

    def batch(job):
        companies, slots = job
        where = "(SECURITY_CODE in "+library.names(companies)+")(TRADE_DATE in (" + ",".join("'"+d+"'" for d in slots)+"))"
        try:
            rows = read("RPT_VALUEANALYSIS_DET", COLUMNS, where, 500, "TRADE_DATE,SECURITY_CODE")
            values = {}
            for row in rows:
                code, dt = row["SECURITY_CODE"], row["TRADE_DATE"][:10]
                if code not in companies or dt not in slots or (code, dt) in values:
                    raise ValueError("ambiguous valuation row")
                values[code, dt] = [multiple(row[k]) for k in ("PE_TTM", "PB_MRQ")]
            if not values and not all(any(v is not None for v in series[c][max(slots.values())+1:]) for c in companies):
                raise ValueError("no data")
            return values, None
        except Exception as exc:
            return {}, "multiples/"+min(slots)+"/"+type(exc).__name__

    with ThreadPoolExecutor(max_workers=3) as pool:
        for (_, slots), (values, error) in zip(work, pool.map(batch, work)):
            if error:
                errors.append(error)
            for (code, dt), pair in values.items():
                series[code][slots[dt]] = pair
    # Successful queries can return no row before an IPO. Keep the absence
    # explicit without requerying those dates every few minutes.
    if not any(e.startswith("multiples/") for e in errors):
        for line in series.values():
            first = next((i for i, pair in enumerate(line) if pair is not None), 0)
            for i in range(first):
                line[i] = [None, None]
    return dict(dates=dates, series=series)


def us_holdings(html, code, day):
    from engines.discovery import manager_period, plain
    period = manager_period(html, code, day)
    seen, grouped = set(), {}
    for table in re.findall(r"<table\b[^>]*>(.*?)</table>", html, flags=re.S | re.I):
        header = re.sub(r"\s+", "", plain(table.split("</tr>", 1)[0]))
        if not all(s in header for s in ("证券代码", "公司名称", "占基金资产净值比例")):
            continue
        for row in re.findall(r"<tr\b[^>]*>(.*?)</tr>", table, re.S):
            cells = [plain(v) for v in re.findall(r"<td\b[^>]*>(.*?)</td>", row, re.S)]
            if not cells or not cells[0].isdigit():
                continue
            if len(cells) != 8 or not re.fullmatch(r"[A-Z][A-Z.-]{0,8} US", cells[3]) or not re.fullmatch(r"\d+(?:\.\d+)?%", cells[-1]):
                raise ValueError("unknown US security")
            ticker, weight = cells[3].split()[0], float(cells[-1][:-1])
            if ticker in seen or not 0 < weight <= 100:
                raise ValueError("invalid holding")
            seen.add(ticker)
            issuer = "GOOGL" if ticker == "GOOG" else ticker
            name = "Alphabet（谷歌母公司）" if issuer == "GOOGL" else (cells[2] if cells[2] not in ("", "-", "--") else cells[1])
            item = grouped.setdefault(issuer, dict(code=issuer, name=name[:60], weight=0))
            item["weight"] = round(item["weight"]+weight, 4)
    if len(grouped) != 10 or sum(i["weight"] for i in grouped.values()) > 100:
        raise ValueError("incomplete disclosure")
    return period.isoformat(), list(grouped.values())


def offshore(code, day, get):
    from engines.discovery import feeder
    etf = US[code]
    def load(key):
        return get("https://www.efunds.com.cn/fund/"+key+".shtml")
    period, stocks = us_holdings(load(etf or code), etf or code, day)
    portion = 100
    if etf:
        report = feeder(load(code), code, day, etf)
        if period != report["day"]:
            raise ValueError("quarter mismatch")
        portion = report["weight"]
    return dict(day=period, checked=day, etf=etf, portion=portion, stocks=stocks)


def universe(stock, result):
    return sorted({c["code"] for c in (stock.get("library") or {}).get("cards", []) + result.get("extra", [])
                   if re.fullmatch(r"[036]\d{5}", c["code"])})


def attach(stock, result, previous, get, read=library.fetch_rows):
    errors, day = result["errors"], result["day"]
    try:
        dates = calendar(result.get("benchmarks", {}).get("110020", []), day)
        if not dates:
            errors.append("multiples/calendar/unavailable")
            dates = [d for d in previous.get("multiples", {}).get("dates", []) if d[:7] < day[:7]]
        result["multiples"] = history(universe(stock, result), dates, previous.get("multiples", {}), read, errors)
    except Exception as exc:
        errors.append("multiples/"+type(exc).__name__)
    result["overseas"] = {}
    for code in US:
        old = previous.get("overseas", {}).get(code)
        try:
            row = old if old and old["checked"] == day and not any(
                e.startswith("overseas/"+code+"/") for e in previous.get("errors", [])) else offshore(code, day, get)
            if old and row["day"] < old["day"]:
                raise ValueError("older")
            result["overseas"][code] = row
        except Exception as exc:
            errors.append("overseas/"+code+"/"+type(exc).__name__)


def validate(data, stock):
    block = data.get("multiples")
    if block is not None:
        assert set(block) == {"dates", "series"}
        dates = block["dates"]
        assert dates == sorted(dates) and len({d[:7] for d in dates}) == len(dates) <= 60
        assert all(date.fromisoformat(d).weekday() < 5 and d[:7] < data["day"][:7] for d in dates)
        assert set(block["series"]) <= set(universe(stock, data))
        for series in block["series"].values():
            assert len(series) == len(dates)
            assert all(row is None or (isinstance(row, list) and len(row) == 2 and
                       all(v is None or type(v) in (int, float) and isfinite(v) for v in row)) for row in series)
    for code, row in data.get("overseas", {}).items():
        assert set(row) == {"day", "checked", "etf", "portion", "stocks"}
        assert US[code] == row["etf"] and row["day"] <= row["checked"] <= data["day"]
        assert date.fromisoformat(row["day"]).isoformat()[5:] in ("03-31", "06-30", "09-30", "12-31")
        assert 0 < row["portion"] <= 100 and (row["etf"] or row["portion"] == 100)
        assert len(row["stocks"]) == len({s["code"] for s in row["stocks"]}) == 10
        assert sum(s["weight"] for s in row["stocks"]) <= 100
        for s in row["stocks"]:
            assert set(s) == {"code", "name", "weight"} and 0 < s["weight"] <= 100
            assert re.fullmatch(r"[A-Z][A-Z.-]{0,8}", s["code"]) and 0 < len(s["name"]) <= 60
