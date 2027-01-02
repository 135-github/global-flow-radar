"""Same-period fund comparisons from public NAVs. No server-side personal data."""
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from math import isfinite
import json
import re

GROUPS = {
    "large": ("沪深300指数", "110020 007339 000051 005658 460300 006131 160706 160724"),
    "broad": ("中证A500指数", "022459 022430 022431"),
    "sp": ("标准普尔500指数", "161125 012860 017641 019305 050025 006075"),
    "nas": ("纳斯达克100指数", "161130 019172 019173 270042 006479 000834 008971"),
    "dividend": ("中证红利指数", "009051 009052"),
    "lowvol": ("中证红利低波动100指数", "021550 021551"),
    "gold": ("黄金9999", "008701 008702"),
    "short": ("中债-1-3年政策性金融债全价(总值)指数", "007364 007365"),
    "medical": ("中证医疗指数", "017937"),
    "hktech": ("恒生科技指数", "013308"),
    "gem": ("创业板指数(价格)", "110026"),
    "value": ("国证价值100指数", "025497"),
    "growth": ("国证成长100指数", "027858"),
}
CODES = {code: group for group, (_, codes) in GROUPS.items() for code in codes.split()}
CST = timezone(timedelta(hours=8))


def decode(script, key):
    # Treat remote scripts strictly as data.
    text = script.split(key, 1)[1].split("=", 1)[1].lstrip()
    return json.JSONDecoder().raw_decode(text)[0]


def nav_history(script, code, day):
    """Return daily changes with distributions reinvested, and the last unit NAV."""
    if not re.search(r'fS_code\s*=\s*"'+code+'"', script):
        raise ValueError("share class mismatch")
    rows = decode(script,"Data_netWorthTrend")
    accumulated = dict(decode(script,"Data_ACWorthTrend"))
    series = []
    last = None
    for row in rows:
        x, value = row["x"], row["y"]
        stamp = datetime.fromtimestamp(x/1000,CST).date()
        if stamp.isoformat() > day:
            continue
        ac = accumulated.get(x)
        if not all(type(v) in (int,float) and isfinite(v) and v > 0 for v in (ac,value)):
            series, last = [], None
            continue
        change = 0
        if last:
            if stamp <= last[0]:
                raise ValueError("non-monotone NAV")
            # A raw zero daily change can be a placeholder on QDII calendar gaps.
            # The accumulated NAV delta includes any distribution per unit.
            delta = ac-last[2]
            change = delta/last[1]
            dividend = delta-(value-last[1])
            if (dividend < -.00015 or (dividend > .00015 and "分红" not in str(row.get("unitMoney")))
                    or not -.60 < change < .60):
                # A split or unreconciled event breaks the series, never bridge it.
                series, change = [], 0
        series.append((stamp,change))
        last = stamp,value,ac
    if not series:
        raise ValueError("no verified NAV")
    return series, last[1]


def previous_unit_matches(html, latest, price, stamp, nav):
    """Only the immediately preceding observation is eligible in a publication gap."""
    from engines.discovery import plain
    if not 0 < (date.fromisoformat(latest)-date.fromisoformat(stamp)).days <= 7:
        return False
    tables = [plain(t) for t in re.findall(r"<table\b[^>]*>(.*?)</table>",html,re.S)]
    tables = [t for t in tables if t.startswith("日期 单位净值 累计净值 日增长率 ")]
    if len(tables) != 1:
        return False
    values = tables[0].split()[4:]
    if len(values)<8 or values[0]!=latest[5:] or values[4]!=stamp[5:]:
        return False
    if not all(re.fullmatch(r"\d+\.\d+",value) for value in (values[1],values[2],values[5],values[6])):
        return False
    return (abs(float(values[1])-price)<=.000051 and abs(float(values[5])-nav)<=.000051
            and bool(re.fullmatch(r"[-+]?\d+(?:\.\d+)?%",values[3])))


def snapshot(html, code, stamp, nav, *, day=None):
    from engines.discovery import plain
    if not re.search(r"<title>[^<]*\("+code+r"\)基金净值",html):
        raise ValueError("foreign share")
    text = plain(html)
    unit = re.search(r"单位净值\s*\(\s*(\d{4}-\d\d-\d\d)\)\s*([\d.]+)",text)
    if not unit or (day and unit[1]>day):
        raise ValueError("invalid NAV date")
    aligned = unit[1]==stamp
    if aligned:
        if abs(float(unit[2])-nav)>.000051:
            raise ValueError("NAV disagreement")
    elif not previous_unit_matches(html,unit[1],float(unit[2]),stamp,nav):
        raise ValueError("missing matching NAV on the history date")
    mark = re.search(r"跟踪标的：\s*([^|]+)\|\s*年化跟踪误差：\s*(--|[\d.]+%)",text)
    if not mark or mark[1].strip()!=GROUPS[CODES[code]][0]:
        raise ValueError("unexpected benchmark")
    te = None if mark[2]=="--" else float(mark[2][:-1])
    if te is not None and not 0 <= te <= 100:
        raise ValueError("invalid tracking error")
    published = re.search(r"近1年[：:]\s*([-+\d.]+)%",text)
    # The headline return belongs to the new date. Never compare it to the older curve.
    return te, float(published[1]) if published and aligned else None


def anniversary(end, years):
    try:
        return end.replace(year=end.year-years)
    except ValueError:
        return end.replace(year=end.year-years,day=28)


def window(series, start, end, points):
    part = [(t,x) for t,x in series if start<=t<=end]
    if (len(part)<(end-start).days*.48 or part[0][0]!=start or part[-1][0]!=end):
        return None
    peak = value = 1
    dd = 0
    curve = [100]
    prev = start
    for t,x in part[1:]:
        if (t-prev).days > 15:
            return None
        value *= 1+x
        peak = max(peak,value)
        dd = min(dd,value/peak-1)
        if t in points:
            curve.append(round(value*100,2))
        prev = t
    return dict(total=round(100*(value-1),2),drawdown=round(dd*100,2),
                annual=round(100*(value**(365.2425/(end-start).days)-1),2),curve=curve)


def periods(items):
    """Align endpoints and chart samples. Drawdowns still use all daily NAVs."""
    result = {}
    if not items:
        return result
    end = min(series[-1][0] for series in items.values())
    calendars = {k:{t for t,_ in s if t<=end} for k,s in items.items()}
    for years in (1,3,5):
        target = anniversary(end,years)
        eligible = {k:days for k,days in calendars.items() if end in days and min(days)<=target}
        if not eligible:
            continue
        dates = sorted(set.intersection(*eligible.values()))
        start = max((t for t in dates if t<=target),default=None)
        if not start or (target-start).days>10:
            continue
        monthly = {t.strftime("%Y-%m"):t for t in dates if start<t<=end}
        points = set(monthly.values())
        metrics = {}
        for k in eligible:
            value = window(items[k],start,end,points)
            if value:
                metrics[k] = value
        if metrics:
            result[str(years)] = dict(dates=[start.isoformat()]+[t.isoformat() for t in sorted(points)],
                                      rows=metrics)
    return result


def path_start(groups, code, latest):
    """A peer may publish a week later. Preserve the earlier common baseline."""
    floor = anniversary(latest, 5)
    window = groups.get(CODES[code], {}).get("5", {})
    if code in window.get("rows", {}):
        dates = window["dates"]
        if not dates:
            raise ValueError("missing aligned baseline")
        aligned = date.fromisoformat(dates[0])
        if aligned < floor - timedelta(days=18):
            raise ValueError("invalid aligned baseline")
        floor = min(floor, aligned)
    return floor


def attach(result, previous, get, histories):
    from engines.discovery import performance
    day = result["day"]
    old = previous.get("comparison") or {}
    # Domestic NAVs can already be complete while an overseas group still lags.
    # Reuse a whole synchronized group, never reuse only one side of a comparison.
    try:
        validate(previous)
    except (AssertionError, KeyError, ValueError, TypeError):
        old = {}
    saved = old.get("info",{}) if previous.get("day")==day else {}
    reuse = {g for g,(_,codes) in GROUPS.items() if g in old.get("groups",{}) and all(k in old.get("daily",{}) for k in codes.split())
             and all(saved.get(k,{}).get("day")==day for k in codes.split())}
    missing = [k for k,g in CODES.items() if g not in reuse]

    def read(code):
        try:
            series, nav = histories.get(code) or nav_history(
                get("https://fund.eastmoney.com/pingzhongdata/"+code+".js"),code,day)
            stamp = series[-1][0].isoformat()
            if stamp < old.get("info",{}).get(code,{}).get("day",""):
                raise ValueError("NAV date went backwards")
            if not 0 <= (date.fromisoformat(day)-series[-1][0]).days <= 7:
                raise ValueError("stale NAV")
            error, published = snapshot(get("https://fund.eastmoney.com/"+code+".html"),code,stamp,nav,day=day)
            year = performance(series,365)
            if year and published is not None and year["start"]==anniversary(series[-1][0],1).isoformat():
                if abs(year["total"]-published)>.05:
                    raise ValueError("different one-year return")
            return series, dict(day=stamp,te=error)
        except Exception as exc:
            return None,type(exc).__name__

    info = {k:saved[k] for k,g in CODES.items() if g in reuse}
    series = {}
    with ThreadPoolExecutor(max_workers=3) as pool:
        for code,(data,meta) in zip(missing,pool.map(read,missing)):
            if data:
                info[code],series[code] = meta,data
            else:
                result["errors"].append("comparison/"+code+"/"+meta)
    groups = {g:old["groups"][g] for g in GROUPS if g in reuse}
    for group,(_,codes) in GROUPS.items():
        if group in reuse:
            continue
        windows = periods({k:series[k] for k in codes.split() if k in series})
        if windows:
            groups[group] = windows
    # Public return paths only. All investors receive the same universe.
    # Keep trading dates (including gaps) so reviews never substitute a monthly price.
    daily = {k: old["daily"][k] for k in info if CODES[k] in reuse}
    for k, path in series.items():
        start = path_start(groups,k,path[-1][0])
        daily[k] = [[t.isoformat(),round(change,8)] for t,change in path if t>=start]
    result["comparison"] = dict(info=info,groups=groups,daily=daily)


def split_daily(result):
    """Extract the ~1 MB daily NAV series out of discovery.json into a lazy shard."""
    block = result.get("comparison")
    if not isinstance(block, dict) or "daily" not in block:
        return None
    daily = block.pop("daily")
    return dict(schema=1, batch_id=result["batch_id"], day=result["day"], daily=daily)


def merge_daily(result, daily_doc):
    """Re-attach a matching daily shard so incremental collector reuse stays intact."""
    if not isinstance(result, dict) or not isinstance(daily_doc, dict):
        return result
    block = result.get("comparison")
    if (isinstance(block, dict) and "daily" not in block
            and daily_doc.get("schema") == 1
            and daily_doc.get("day") == result.get("day")
            and daily_doc.get("batch_id") == result.get("batch_id")
            and isinstance(daily_doc.get("daily"), dict)):
        block["daily"] = daily_doc["daily"]
    return result


def validate_daily(daily_doc, result):
    """Verify that the lazy daily NAV shard matches discovery.json batch/day and paths."""
    assert isinstance(daily_doc, dict) and set(daily_doc) == {"schema", "batch_id", "day", "daily"}
    assert daily_doc["schema"] == 1
    assert daily_doc["batch_id"] == result["batch_id"] and daily_doc["day"] == result["day"]
    assert isinstance(daily_doc["daily"], dict)
    combined = dict(day=result["day"], comparison=dict(result["comparison"], daily=daily_doc["daily"]))
    validate(combined)


def validate(result):
    if "comparison" not in result:
        return
    block = result["comparison"]
    assert set(block) in ({"info","groups"},{"info","groups","daily"})
    if "daily" in block:
        assert set(block["daily"]) == set(block["info"])
        for code, path in block["daily"].items():
            assert isinstance(path,list) and 0 < len(path) <= 1828+18
            assert path[-1][0] == block["info"][code]["day"]
            floor = path_start(block["groups"],code,date.fromisoformat(path[-1][0]))
            previous = None
            for stamp,change in path:
                d = date.fromisoformat(stamp)
                assert floor<=d and (previous is None or previous<d)
                assert type(change) in (float,int) and isfinite(change) and -.6<=change<=.6
                previous = d
    info = block["info"]
    for code,item in info.items():
        assert code in CODES and set(item)=={"day","te"}
        assert 0 <= (date.fromisoformat(result["day"])-date.fromisoformat(item["day"])).days <= 7
        assert item["te"] is None or type(item["te"]) in (int,float) and 0<=item["te"]<=100
    for group,windows in block["groups"].items():
        assert group in GROUPS and set(windows)<={"1","3","5"}
        for key,period in windows.items():
            assert set(period)=={"dates","rows"}
            days = [date.fromisoformat(v) for v in period["dates"]]
            assert days==sorted(set(days)) and 2<=len(days)<=int(key)*12+3
            assert 0<=(anniversary(days[-1],int(key))-days[0]).days<=10
            for code,row in period["rows"].items():
                assert CODES[code]==group and days[-1].isoformat()<=info[code]["day"]
                assert set(row)=={"total","annual","drawdown","curve"}
                assert all(type(row[k]) in (int,float) and isfinite(row[k]) and row[k]>-100
                           for k in ("total","annual","drawdown"))
                curve = row["curve"]
                assert len(curve)==len(days) and curve[0]==100 and row["drawdown"]<=0
                assert all(type(v) in (int,float) and isfinite(v) and v>0 for v in curve)
                assert abs(curve[-1]-row["total"]-100)<.011
