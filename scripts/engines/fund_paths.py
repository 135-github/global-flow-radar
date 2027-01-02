"""Public share classes and same-period fund disclosures. No visitor input."""
from concurrent.futures import ThreadPoolExecutor
from datetime import date
import json
import re

from engines import discovery as d

# A code -> asset class, C code, target ETF. Direct investments have no target.
FAMILIES = {
    "000051": ("cn", "005658", "510330"),
    "460300": ("cn", "006131", "510300"),
    "160706": ("cn", "160724", "159919"),
    "022430": ("cn", "022431", "512050"),
    "021550": ("cn", "021551", "159307"),
    "025497": ("cn", "", "159263"),
    "027858": ("cn", "", "159259"),
    "017641": ("us", "019305", ""),
    "050025": ("us", "006075", "513500"),
    "270042": ("us", "006479", "159941"),
    "000834": ("us", "008971", "159513"),
    "019172": ("us", "019173", ""),
    "007364": ("bond", "007365", ""),
    "008701": ("gold", "008702", "518850"),
}
REPORT = re.compile(r"AN\d{18}")
FORMATS = {"us": r"[A-Z][A-Z.-]{0,8}", "cn": r"\d{5,6}", "bond": r"\d{6,10}(?:\.IB)?"}


def filing(code, day, get):
    url = "https://api.fund.eastmoney.com/f10/JJGG?fundcode="+code+"&pageIndex=1&pageSize=6&type=3"
    response = json.loads(get(url))
    entries = response.get("Data")
    if response.get("ErrCode", 0) or not isinstance(entries, list):
        raise ValueError("quarterly announcements unavailable")
    for entry in entries:
        match = re.search(r"(\d{4})年第([1-4])季度报告$", entry["TITLE"].strip())
        pub = entry["PUBLISHDATEDesc"]
        if entry["FUNDCODE"] != code or not match or pub > day:
            continue
        stamp = match[1]+("-", "-03-31", "-06-30", "-09-30", "-12-31")[int(match[2])]
        if (0 <= (date.fromisoformat(pub)-date.fromisoformat(stamp)).days <= 75
                and REPORT.fullmatch(entry["ID"])):
            return stamp, entry["ID"]
    raise ValueError("quarterly filing not found")


def report(ref, get):
    parts = []
    url = "https://np-cnotice-fund.eastmoney.com/api/content/ann?art_code="+ref+"&client_source=web&page_index="
    for page in range(1, 13):
        body = json.loads(get(url+str(page)))["data"]
        if body["art_code"] != ref:
            raise ValueError("unexpected announcement")
        if page == 1:
            names = {item["stock"] for item in body["security"]}
            pages = int(body["page_size"])
        if pages != int(body["page_size"]) or int(body.get("page_index", page)) != page:
            raise ValueError("inconsistent pages")
        parts.append(body["notice_content"])
        if page == pages:
            return names, "".join(parts)
    raise ValueError("incomplete filing")


def portion(code, names, text):
    _, share, target = FAMILIES[code]
    text = re.sub(r"\s+", "", text)
    ids = re.findall(r"基金主代码(\d{6})", text)
    if not {code, share} <= names or ids[:2] != ([code, target] if target else [code]):
        raise ValueError("wrong fund, share or underlying")
    if not target:
        return 100
    # Take the NAV percentage in the target-fund schedule, never % of total assets.
    rows = re.findall(r"(?:投资目标基金明细|基金投资明细)(.{0,170}?)[\d,]{6,}\.\d\d(\d\d\.\d\d)", text)
    if (len({weight for _, weight in rows}) != 1
            or not all(x in header for header, _ in rows for x in ("净", "公允价值", "基金名称"))
            or code == "270042" and "广发纳斯达克100" not in rows[0][0]):
        raise ValueError("ambiguous target schedule")
    weight = float(rows[0][1])
    if not 80 <= weight <= 100:
        raise ValueError("unusual ETF weight")
    return weight


def positions(code, kind, day, get, *, direct=False):
    query = "zqcc" if kind == "bond" else "jjcc"
    html = get("https://fundf10.eastmoney.com/FundArchivesDatas.aspx?type="+query+"&code="+code+"&topline=30")
    if kind == "cn":
        table = d.holdings(html, code, day, direct=direct)
        return table["day"], table["top"]
    first = html.split("</table>", 1)[0]
    title = d.plain(first)
    stamp = re.search(r"截止至[：:]\s*(\d{4}-\d\d-\d\d)", title)[1]
    label = "债券" if kind == "bond" else "股票"
    if (code+".html" not in first.split("<table")[0] or label+"代码" not in title
            or "占净值比例" not in title.replace(" ", "") or stamp > day):
        raise ValueError("wrong holdings table")
    rows = []
    for tr in re.findall(r"<tr\b[^>]*>(.*?)</tr>", first, re.S):
        cells = [d.plain(x) for x in re.findall(r"<td\b[^>]*>(.*?)</td>", tr, re.S)]
        if not cells or not cells[0].isdigit():
            continue
        w = next(x for x in cells[3:] if re.fullmatch(r"\d+(?:\.\d+)?%", x))
        rows.append(dict(code=cells[1], name=cells[2], weight=float(w[:-1])))
        if len(rows) == (5 if kind == "bond" else 10):
            break
    return stamp, rows


def check(code, row, day):
    kind, _, etf = FAMILIES[code]
    assert set(row) == {"day","checked","ref","kind","etf","portion","top","direct"}
    assert row["kind"] == kind and row["etf"] == etf
    stamp = row["day"]
    assert date.fromisoformat(stamp) <= date.fromisoformat(row["checked"]) <= date.fromisoformat(day)
    assert stamp[4:] in ("-03-31","-06-30","-09-30","-12-31")
    if kind == "bond" or code in ("025497","027858"):
        assert row["ref"] is None
    else:
        assert REPORT.fullmatch(row["ref"])
    assert 80 <= row["portion"] <= 100 and (etf or row["portion"] == 100)
    assert len(row["top"]) == {"us":10,"cn":10,"bond":5,"gold":0}[kind]
    assert len(row["direct"]) <= (10 if kind == "cn" else 0)
    for positions_ in (row["top"], row["direct"]):
        assert isinstance(positions_, list)
        assert len({p["code"] for p in positions_}) == len(positions_)
        for p in positions_:
            assert set(p) == {"code","name","weight"} and re.fullmatch(FORMATS[kind],p["code"])
            assert isinstance(p["name"], str) and 0 < len(p["name"]) <= 60
            assert type(p["weight"]) in (int,float) and 0 < p["weight"] <= 100
        assert sum(p["weight"] for p in positions_) <= 100
    assert sum(p["weight"] for p in row["direct"]) + row["portion"] <= 100.1

def collect(code, day, old, get):
    kind, share, etf = FAMILIES[code]
    ref, direct, top = None, [], []
    if kind == "bond":
        weight = 100
        stamp, top = positions(code, kind, day, get)
    elif not share:
        link = d.feeder(get("https://www.efunds.com.cn/fund/"+code+".shtml"), code, day, etf)
        stamp, weight, direct = link["day"], link["weight"], link["direct"]
    else:
        stamp, ref = filing(code, day, get)
        if old and old["ref"] == ref and stamp == old["day"]:
            weight = old["portion"]
        else:
            weight = portion(code, *report(ref, get))
        if kind == "cn":
            period, direct = positions(code, kind, day, get, direct=True)
            if stamp != period:
                raise ValueError("direct stocks from a different period")
    if kind in ("us", "cn"):
        period, top = positions(etf or code, kind, day, get)
        if stamp != period:
            raise ValueError("mixed report periods")
    if old and stamp < old["day"]:
        raise ValueError("report went backwards")
    return dict(day=stamp, checked=day, kind=kind, etf=etf, ref=ref,
                portion=weight, top=top, direct=direct)


def attach(result, previous, get):
    day = result["day"]
    def one(code):
        old = previous.get("paths", {}).get(code)
        try:
            if old:
                check(code, old, day)
                if day == old["checked"]:
                    return code, old, None
            row = collect(code, day, old, get)
            check(code, row, day)
            return code, row, None
        except Exception as err:
            # Preserve dated evidence only for retry, the UI excludes failed paths.
            try:
                check(code, old, day)
            except Exception:
                old = None
            return code, old, "paths/"+code+"/"+type(err).__name__
    result["paths"] = {}
    with ThreadPoolExecutor(max_workers=3) as pool:
        for code, item, err in pool.map(one, FAMILIES):
            if item:
                result["paths"][code] = item
            if err:
                result["errors"].append(err)
