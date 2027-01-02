"""Public research inputs only. No requests depend on the visitor's ledger."""
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from html import unescape
from io import BytesIO
from zipfile import ZipFile
import xml.etree.ElementTree as ET
from math import isfinite
import json
import re


# code of the off-exchange class -> target ETF. Never conflate these two prices.
TARGETS = {"110020": "510310", "009051": "515180", "110026": "159915",
           "017937": "159847", "013308": "513010", "022459": "159361"}
MARKETS = {"cyb": "399006", "zzyl": "399989", "hstech": "HSTECH",
           "hs300": "000300", "zzhl": "000922", "hsi": "HSI",
           "zz500": "000905", "kc50": "000688", "hl100": "930955"}
WATCH = {"cyb": "110026", "zzyl": "017937", "hstech": "013308", "hs300": "110020", "zzhl": "009051"}
CST = timezone(timedelta(hours=8))
RULE = "value-v1"


def fetch(url):
    import requests
    source = "https://" + url.split("/")[2] + "/"
    announcement = re.match(r"https://api\.fund\.eastmoney\.com/f10/JJGG\?fundcode=(\d{6})&", url)
    if announcement:
        source = "https://fundf10.eastmoney.com/jjgg_" + announcement[1] + "_3.html"
    headers = {"User-Agent": "Mozilla/5.0", "Referer": source}
    try:
        response = requests.get(url, headers=headers, timeout=(4, 10))
    except requests.exceptions.Timeout:
        # Retry only this read, never the whole holdings batch or a rejected report.
        response = requests.get(url, headers=headers, timeout=(4, 15))
    response.raise_for_status()
    if url.endswith("/saleschannel.xlsx"):
        if response.url != url:
            raise ValueError("redirected sales directory")
        return response.content
    return response.content.decode("utf-8-sig")


# The distributor directory is per share class. Never infer today's trading
# permissions from a listing, or build the query list from a user's records.
CLASSES = (*TARGETS, "161125", "007364", "007339", "009052", "012860", "007365", "161130")


def distributor_sheet(content):
    """Read only the identity columns of the manager's public sales directory."""
    if not isinstance(content, bytes) or len(content) > 2_000_000:
        raise ValueError("bad sales directory")
    with ZipFile(BytesIO(content)) as book:
        def xml(name):
            if book.getinfo(name).file_size > 3_000_000:
                raise ValueError("large sheet")
            return ET.fromstring(book.read(name))
        strings = (["".join(s.itertext()) for s in xml("xl/sharedStrings.xml")]
                   if "xl/sharedStrings.xml" in book.namelist() else [])
        rows = xml("xl/worksheets/sheet1.xml").iterfind(".//{*}row")

        def columns(row):
            values = {}
            for cell in row.findall("{*}c"):
                name = re.sub("[0-9]+$", "", cell.get("r", ""))
                if name not in ("A", "B", "E", "F"):
                    continue
                v = "".join(cell.itertext()).strip()
                if cell.get("t") == "s":
                    if not v.isdigit():
                        raise ValueError("bad string reference")
                    v = strings[int(v)].strip()
                values[name] = v
            return values
        head = columns(next(rows))
        if head.get("A") != "机构代码" or head.get("B") != "机构名称":
            raise ValueError("unexpected directory")
        for row in rows:
            values = columns(row)
            name = values.get("B", "").replace("（", "(").replace("）", ")")
            if values.get("A") == "305" and name == "蚂蚁(杭州)基金销售有限公司":
                return "remark" if values.get("E") or values.get("F") else "listed"
    return "unconfirmed"


def channels(previous, stamp, get=fetch):
    def verify(code):
        old = previous.get(code, {})
        if old.get("day") == stamp and old.get("state") in ("listed", "remark"):
            return dict(day=stamp, state=old["state"])
        try:
            raw = get(f"https://www.efunds.com.cn/fund/{code}/saleschannel.xlsx")
            return dict(day=stamp, state=distributor_sheet(raw))
        except Exception:
            # A broken directory must never suppress the NAV and financials.
            return None
    with ThreadPoolExecutor(max_workers=3) as pool:
        return {code: row for code, row in zip(CLASSES, pool.map(verify, CLASSES)) if row}


def plain(html):
    return " ".join(unescape(re.sub(r"<[^>]*>", " ", html)).split())


def valuation(html, code, day):
    text = plain(html)
    if not re.search(r"代码[：:]\s*" + code + r"\b", text, re.I):
        raise ValueError("index mismatch")
    stamp = re.search(r"估值数据日[：:]\s*(\d{4}-\d\d-\d\d)", text)[1]
    start, end, n = re.search(r"选择历史区间\s*(\d{4}-\d\d-\d\d)\s*[—–-]\s*(\d{4}-\d\d-\d\d)\s*·\s*(\d+)\s*个数据点", text).groups()
    if not (date.fromisoformat(start) < date.fromisoformat(end) <= date.fromisoformat(stamp)
            <= date.fromisoformat(day) and int(n) >= 52 and
            (date.fromisoformat(stamp)-date.fromisoformat(end)).days <= 10):
        raise ValueError("bad period")
    result = dict(day=stamp, start=start, end=end, samples=int(n), code=code)
    for key in ("PE", "PB"):
        match = re.search(rf"{key}\s*·\s*市.率.{{0,20}}?\s(-?[\d.]+)\s+近\s*10\s*年百分位\s*([\d.]+)%", text)
        value, rank = map(float, match.groups())
        if not (0 < value < 10000 and 0 <= rank <= 100):
            raise ValueError("not a usable multiple")
        result[key.lower()] = value
        result[key.lower()+"Rank"] = rank
    return result


LOWVOL_URL = "https://www.etf.run/index/CSI/930955"


def lowvol_valuation(html, code, day):
    """Match the equal-weight panel, its dated public sample and its two reported percentiles."""
    visible = plain(re.sub(r"<(script|style)\b.*?</\1>", "", html, flags=re.S | re.I))
    if code != "930955" or "红利低波100" not in visible:
        raise ValueError("wrong dividend index")
    match = re.search(r"指数代码\s*930955\s*，更新至\s*(\d{4}/\d\d/\d\d)", visible)
    stamp = match[1].replace("/", "-") if match else ""
    if not 0 <= (date.fromisoformat(day)-date.fromisoformat(stamp)).days <= 5:
        raise ValueError("stale or future index")
    raw = html.replace('\\"', '"')
    marker = '"compressedIndexDaily":'
    if raw.count(marker) != 1:
        raise ValueError("missing or ambiguous prices")
    daily = json.JSONDecoder().raw_decode(raw.split(marker, 1)[1].lstrip())[0]
    fields, rows = daily["fieldNames"], daily["values"]
    if len(rows) < 252 or len(set(fields)) != len(fields):
        raise ValueError("incomplete series")
    dates = [date.fromisoformat(r[fields.index("date")]) for r in rows]
    if dates != sorted(set(dates)) or dates[-1].isoformat() != stamp:
        raise ValueError("index dates do not agree")
    last = dict(zip(fields, rows[-1], strict=True))
    out = dict(day=stamp, start=dates[0].isoformat(), end=stamp, code=code,
               samples=len(rows), source="ETF.run", method="equal")
    for key, label in (("Pe", "市盈"), ("Pb", "市净")):
        panel = visible.split("指数的等权"+label+"数据", 1)[1].split("率平均值", 1)[0]
        rank = float(re.search(r"当前分位\s*([\d.]+)%", panel)[1])
        value = float(re.search("最新"+label+r"率\s*([\d.]+)", panel)[1])
        median = float(re.search(r"50%\s*分位\s*([\d.]+)", panel)[1])
        if not (0 < value < 10000 and 0 < median < 10000 and 0 <= rank <= 100
                and abs(value-last["equalWeighted"+key+"Ttm"]) <= .0051
                and abs(rank-100*last["history"+key+"Percentile"]) <= .0051):
            raise ValueError("different price fields")
        out[key.lower()] = value
        out[key.lower()+"Rank"] = rank
        out[key.lower()+"Median"] = median
    payout = re.search(r"最新股息率\s*([\d.]+)%", visible)
    if payout and 0 < float(payout[1]) <= 100:
        out["yieldTTM"] = float(payout[1])
    return out


def holdings(html, code, day, *, direct=False):
    # Only the first (latest) dated table, never combine quarters.
    first = html.split("</table>", 1)[0]
    stamp = re.search(r"截止至[：:]\s*(\d{4}-\d\d-\d\d)", plain(first))[1]
    if code+".html" not in first.split("<table")[0] or date.fromisoformat(stamp) > date.fromisoformat(day):
        raise ValueError("bad ETF identity or period")
    top = []
    for row in re.findall(r"<tr\b[^>]*>(.*?)</tr>", first, re.S):
        cells = [plain(x) for x in re.findall(r"<td\b[^>]*>(.*?)</td>", row, re.S)]
        if not cells or not cells[0].isdigit():
            continue
        weight = next((s for s in cells[3:] if re.fullmatch(r"\d+(?:\.\d+)?%", s)), "")
        if len(cells) < 4 or not re.fullmatch(r"\d{5,6}", cells[1]) or not weight:
            raise ValueError("bad position")
        top.append(dict(code=cells[1], name=cells[2], weight=float(weight[:-1])))
        if len(top) == 10:
            break
    if (not top or len({r["code"] for r in top}) != len(top)
            or sum(r["weight"] for r in top) > 100.1):
        raise ValueError("incomplete top ten")
    # A feeder may disclose just one or two direct holdings, rounded to 0.00%.
    # Keep those below reporting precision in the undistributed remainder.
    if direct:
        if "股票代码" not in plain(first) or "占净值" not in plain(first):
            raise ValueError("wrong direct holdings table")
        top = [r for r in top if r["weight"] > 0]
    elif len(top) != 10 or any(r["weight"] <= 0 for r in top):
        raise ValueError("incomplete top ten")
    return dict(day=stamp, etf=code, top=top)


def trend(script, code, day):
    from engines.fund_compare import nav_history
    return nav_history(script, code, day)[0]


def performance(series, days):
    end = series[-1][0]
    segment = [(stamp, r) for stamp, r in series if (end-stamp).days <= days]
    if len(segment) < days*.48 or (end-segment[0][0]).days < days-10:
        return None
    peak = value = 1
    drawdown = 0
    prev = segment[0][0]
    for stamp, change in segment[1:]:
        if (stamp-prev).days > 15:
            return None
        prev = stamp
        value *= 1+change
        peak = max(peak, value)
        drawdown = min(drawdown, value/peak-1)
    return dict(start=segment[0][0].isoformat(), total=round(100*(value-1), 2),
                drawdown=round(100*drawdown, 2))


def watch(previous, markets, series, day):
    # Freeze a thesis at first observation. Entry is the first later available
    # NAV, then use daily changes through each horizon without looking ahead.
    records = [dict(r) for r in previous if r.get("rule") == RULE and r["day"] <= day]
    for slug, code in WATCH.items():
        m = markets.get(slug)
        if not m or m["day"] != day or max(m["peRank"], m["pbRank"]) > 20:
            continue
        if any(r["code"] == code and (date.fromisoformat(day)-date.fromisoformat(r["day"])).days < 365 for r in records):
            continue
        records.append(dict(rule=RULE, code=code, key=slug, day=day, pe=m["pe"], pb=m["pb"],
                            peRank=m["peRank"], pbRank=m["pbRank"]))
    for row in records:
        after = [(dt, v) for dt, v in series.get(row["code"], []) if dt.isoformat() > row["day"]]
        if not after or (after[0][0]-date.fromisoformat(row["day"])).days > 14:
            continue
        entry = after[0][0]
        if row.setdefault("entry", entry.isoformat()) != entry.isoformat():
            continue
        value = 1
        prev = entry
        for dt, change in after[1:]:
            if (dt-prev).days > 15:
                break
            value *= 1+change
            prev = dt
            for horizon in (90, 365, 1095):
                if (dt-entry).days >= horizon:
                    row.setdefault(str(horizon), dict(day=dt.isoformat(), total=round(100*(value-1), 2)))
    return records


# The fund manager publishes ETF weight and direct equities on the class page.
# Keep the two legs separate. A contractual minimum is not an observed weight.
def manager_period(html, code, day):
    match = re.search(r"""var\s+fundCode\s*=\s*["'](\d{6})["']""", html)
    stamp = re.search(r"""var\s+assets_searchDate\s*=\s*["']([\d-]+)["']""", html)
    if not match or match[1] != code or not stamp:
        raise ValueError("unknown class or reporting period")
    period = date.fromisoformat(stamp[1])
    if period > date.fromisoformat(day) or period.isoformat()[5:] not in ("03-31", "06-30", "09-30", "12-31"):
        raise ValueError("invalid reporting period")
    return period


def feeder(html, code, day, target=None):
    period = manager_period(html, code, day)
    etf = target or TARGETS[code]
    weight, direct = None, []
    for table in re.findall(r"<table\b[^>]*>(.*?)</table>", html, flags=re.S | re.I):
        header = re.sub(r"\s+", "", plain(table.split("</tr>", 1)[0]))
        stocks = "股票代码" in header and "股票名称" in header
        if "占基金资产净值比例" not in header or (not stocks and "基金代码" not in header):
            continue
        for row in re.findall(r"<tr\b[^>]*>(.*?)</tr>", table, re.S):
            cells = [plain(v) for v in re.findall(r"<td\b[^>]*>(.*?)</td>", row, re.S)]
            if not cells or not cells[0].isdigit():
                continue
            if not re.fullmatch(r"\d+(?:\.\d+)?%", cells[-1]):
                raise ValueError("invalid disclosed weight")
            ratio = float(cells[-1][:-1])
            if stocks and len(cells) >= 5 and re.fullmatch(r"\d{5,6}", cells[2]) and ratio > 0:
                direct.append(dict(code=cells[2], name=cells[1][:50], weight=ratio))
            if not stocks and cells[1] == etf:
                if weight is not None:
                    raise ValueError("duplicate target")
                weight = ratio
    if not weight or weight > 100 or len(direct) > 10 or len({r["code"] for r in direct}) != len(direct):
        raise ValueError("missing or ambiguous target")
    if weight + sum(r["weight"] for r in direct) > 100.1:
        raise ValueError("invalid total")
    return dict(day=period.isoformat(), etf=etf, weight=weight, direct=direct)


BENCHMARKS = ("110020", "161125", "007364")


def benchmark_path(values):
    # Percent changes are chain-linked by NAV date, net of fund operating costs.
    floor = values[-1][0] - timedelta(days=365*5+2)
    return [[d.isoformat(), round(change, 8)] for d, change in values if d >= floor]


def collect(day, batch, previous, get=fetch):
    date.fromisoformat(day)
    result = dict(schema=1, day=day, batch_id=batch, markets={}, funds={}, positions={}, feeders={}, benchmarks={}, errors=[])
    from engines import fund_compare
    jobs, series, histories = [], {}, {}
    def queue(section, key, url, read, identity):
        old = previous.get(section, {}).get(key)
        if old and old["day"] > day:
            old = None
        if old:
            result[section][key] = old
            if (section in ("positions", "feeders") and old.get("checked") == day
                    and old["etf"] == TARGETS[key]
                    and not any(e.startswith(f"{section}/{key}/") for e in previous.get("errors", []))):
                return
        jobs.append((section, key, url, read, identity))

    for slug, code in MARKETS.items():
        if slug == "hl100":
            queue("markets", slug, LOWVOL_URL, lowvol_valuation, code)
        else:
            queue("markets", slug, f"https://baifenwei.com/index/{slug}/", valuation, code)
    for code, etf in TARGETS.items():
        queue("feeders", code, f"https://www.efunds.com.cn/fund/{code}.shtml", feeder, code)
        queue("positions", code, "https://fundf10.eastmoney.com/FundArchivesDatas.aspx?"
              f"type=jjcc&code={etf}&topline=10", holdings, etf)
    for code in (*TARGETS, "161125", "161130", "007364"):
        queue("funds", code, f"https://fund.eastmoney.com/pingzhongdata/{code}.js", trend, code)

    def run(job):
        section, key, url, read, identity = job
        try:
            data = (fund_compare.nav_history if read is trend else read)(get(url), identity, day)
            return data, None
        except (ValueError, KeyError, IndexError, AttributeError, TypeError, OverflowError,
                OSError) as exc:
            return None, type(exc).__name__

    with ThreadPoolExecutor(max_workers=4) as pool:
        for (section, key, url, read, identity), (data, error) in zip(jobs, pool.map(run, jobs)):
            if read is trend and data:
                histories[key] = data
                values, _ = data
                data = dict(day=values[-1][0].isoformat(), year=performance(values, 365),
                            three=performance(values, 1095))
                if not data["year"]:
                    error = "IncompleteNAV"
            if error or data["day"] < result[section].get(key, {}).get("day", ""):
                result["errors"].append(f"{section}/{key}/{error or 'older'}")
                continue
            if read is trend:
                series[key] = values
                if key in BENCHMARKS:
                    result["benchmarks"][key] = benchmark_path(values)
            result[section][key] = dict(data, checked=day)
    fund_compare.attach(result, previous, get, histories)
    result["channels"] = channels(previous.get("channels") or {}, datetime.now(CST).date().isoformat(), get)
    result["errors"].extend("channels/"+code+"/unavailable" for code in CLASSES if code not in result["channels"])
    confirmed = {key: row for key, row in result["markets"].items()
                 if WATCH.get(key) in series and not any(err.startswith(f"markets/{key}/") for err in result["errors"])}
    result["watch"] = watch(previous.get("watch", []), confirmed, series, day)
    return result


def expand(stock, result, previous):
    """Separate overlay for the A shares in quarterly holdings, never rewrite the published cohort."""
    from engines import daily_stock as stocks, company_library as library
    day = result["day"]
    period = (stock.get("library") or {}).get("period")
    disclosures = list(result["positions"].values())
    for key, row in result.get("paths", {}).items():
        if (row["kind"] == "cn" and row["checked"] == day
                and not any(e.startswith("paths/"+key+"/") for e in result["errors"])):
            disclosures.append({"day": row["day"], "top": row["top"]+row["direct"]})
    universe = {p["code"]: {} for pos in disclosures
                if (date.fromisoformat(day)-date.fromisoformat(pos["day"])).days <= 160
                for p in pos["top"] if re.fullmatch(r"[036]\d{5}", p["code"]) and p["code"] not in stocks.POOL}
    if not universe or not period:
        return []
    if (previous.get("day") == day and previous.get("period") == period and
            {c["code"] for c in previous.get("extra", [])} == set(universe)
            and not any(e.startswith("extra/") for e in previous.get("errors", []))):
        return previous["extra"]
    rows = stocks.reports(day, stocks.filings(day, universe=universe), universe=universe)
    raw = library.read_sources(day, period, universe=universe)
    cards = library.research(day, rows, raw, period, universe=universe)
    reports = {r["code"]: r for r in rows if r["period"] == period}
    result["errors"].extend("extra/"+name for name in cards["errors"])
    for card in cards["cards"]:
        report = reports.get(card["code"], {})
        card["current"] = {k: report.get(k) for k in ("debt", "growth", "notice", "period", "core", "cash")}
    return cards["cards"]


def refresh(stock, previous):
    try:
        result = collect(stock["day"], stock["batch_id"], previous)
    except Exception as exc:
        # Even an outage must not prevent publication of independent market data.
        return dict(schema=1, day=stock["day"], batch_id=stock["batch_id"], markets={}, funds={},
                    positions={}, watch=previous.get("watch", []), errors=["collector/"+type(exc).__name__])
    result["period"] = (stock.get("library") or {}).get("period")
    from engines import fund_paths
    fund_paths.attach(result, previous, fetch)
    try:
        result["extra"] = expand(stock, result, previous)
    except Exception as exc:
        result["errors"].append("extra/"+type(exc).__name__)
        result["extra"] = []
    from engines import value_lab
    value_lab.attach(stock, result, previous, fetch)
    return result

def validate(data, stock):
    """Keep private records out of the public research payload and reject mixed vintages."""
    assert data["schema"] == 1 and data["batch_id"] == stock["batch_id"] and data["day"] == stock["day"]
    assert set(data) <= {"schema","batch_id","day","period","markets","positions","funds","watch","errors","extra","world","channels","feeders","benchmarks","multiples","overseas","paths","comparison"}
    from engines import value_lab
    value_lab.validate(data, stock)
    from engines import fund_compare
    fund_compare.validate(data)
    from engines import fund_paths
    for code, row in data.get("paths", {}).items():
        fund_paths.check(code, row, data["day"])
    for code, item in data.get("feeders", {}).items():
        assert TARGETS[code] == item["etf"] and item["day"] <= data["day"]
        assert set(item) == {"etf", "day", "checked", "weight", "direct"} and 0 < item["weight"] <= 100
        assert len(item["direct"]) <= 10 and all(0 < r["weight"] <= 100 for r in item["direct"])
        assert sum(r["weight"] for r in item["direct"]) + item["weight"] <= 100.1
    for key, series in data.get("benchmarks", {}).items():
        assert key in BENCHMARKS and series[-1][0] == data["funds"][key]["day"]
        assert all(date.fromisoformat(r[0]) and isfinite(r[1]) and -.60 < r[1] < .60 for r in series)
        assert all(a[0] < b[0] for a, b in zip(series, series[1:]))
    for code, row in data.get("channels", {}).items():
        assert code in CLASSES and set(row) == {"day", "state"}
        assert row["state"] in ("listed", "remark", "unconfirmed")
        assert date.fromisoformat(row["day"]) <= datetime.now(CST).date()
    assert set(data["markets"]) <= MARKETS.keys()
    assert set(data["funds"]) <= {*TARGETS, "161125", "161130", "007364"}
    assert len({r["code"] for r in data.get("extra", [])}) == len(data.get("extra", []))
    for key, m in data["markets"].items():
        assert m["code"] == MARKETS[key] and m["start"] < m["end"] <= m["day"] <= data["day"]
        assert m["pe"] > 0 and m["pb"] > 0 and all(0 <= m[k] <= 100 for k in ("peRank","pbRank"))
        if key == "hl100":
            assert m["method"] == "equal" and m["source"] == "ETF.run" and m["end"] == m["day"]
            assert m["samples"] >= 252 and all(0 < m[k] < 10000 for k in ("peMedian", "pbMedian"))
            assert "yieldTTM" not in m or 0 < m["yieldTTM"] <= 100
    for code, pos in data["positions"].items():
        assert TARGETS[code] == pos["etf"] and pos["day"] <= data["day"]
        assert len({r["code"] for r in pos["top"]}) == len(pos["top"]) == 10
        assert sum(r["weight"] for r in pos["top"]) <= 100.1
    for fund in data["funds"].values():
        assert fund["day"] <= data["day"]
        for period in (fund["year"], fund["three"]):
            if period:
                assert period["start"] < fund["day"] and -100 <= period["drawdown"] <= 0
                assert isfinite(period["total"]) and period["total"] >= -100
    for r in data["watch"]:
        assert r["code"] == WATCH[r["key"]] and r["day"] <= data["day"]
        if "entry" in r:
            assert r["day"] < r["entry"] <= data["day"]
        for days in ("90", "365", "1095"):
            if days in r:
                assert r[days]["day"] <= data["day"]
                assert (date.fromisoformat(r[days]["day"])-date.fromisoformat(r["entry"])).days >= int(days)
