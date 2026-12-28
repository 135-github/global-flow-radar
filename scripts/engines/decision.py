"""V22. Monthly macro analogues, CNY replay paths and reproducible research alerts."""
from datetime import date
from decimal import Decimal, ROUND_HALF_UP
from math import isfinite, sqrt
from statistics import pstdev

from engines.hypotheses import shift
from engines.review import last_session
from engines.wealth import ASSETS, move

NAMES = dict(zip(ASSETS, ("美股大盘", "纳指 100", "黄金", "铜矿股", "布伦特原油", "短期美债", "中期美债", "长期美债")))
NAMES.update({"510300": "沪深 300", "2800": "盈富基金"})
METRICS = ("十年实际利率", "通胀预期变化", "信用偏好变化", "美股大盘涨跌")
HORIZONS = (1, 3, 6)


def finite(x):
    return isinstance(x, (int, float)) and not isinstance(x, bool) and isfinite(x)


def series(rows, col, cutoff, venue="US"):
    """Keep the most recent eligible day, with no padding over missing observations."""
    result = {}
    for r in rows:
        month = r[0][:7]
        if month >= cutoff or len(r) <= col or not finite(r[col]):
            continue
        end = last_session(month, venue)
        # Before the local holiday calendar starts, allow at most a three-day holiday gap.
        lag = (date.fromisoformat(end) - date.fromisoformat(r[0])).days
        if 0 <= lag <= (3 if month < "2026-01" else 0) and (month not in result or r[0] > result[month][0]):
            result[month] = r[0], r[col]
    return {m: x for m, (_, x) in result.items()}


def vectors(macro, spy, cutoff):
    def points(key, col):
        return series((macro.get("series", {}).get(key) or {}).get("rows") or [], col, cutoff)
    real = points("us_real_yields", 1)
    inf = points("us_real_yields", 3)
    credit = points("us_credit_ratio", 3)
    common = inf.keys() & credit.keys() & spy.keys()
    features = {}
    for month in sorted(common & real.keys()):
        old = shift(month, -3)
        if old in common:
            row = [real[month], inf[month]-inf[old], move(credit[month], credit[old]), move(spy[month], spy[old])]
            if all(map(finite, row)):
                features[month] = [round(x, 4) for x in row]
    return features


def closest(features, anchor, horizon, limit=5):
    """Standardize from prior observations only. Keep disjoint forward windows."""
    pool = [m for m in sorted(features) if shift(m, horizon) <= anchor]
    if len(pool) < 8 or anchor not in features:
        return []
    scales = [pstdev(features[m][i] for m in pool) for i in range(len(METRICS))]
    def distance(m):
        diffs = [(x-y)/sd for x, y, sd in zip(features[m], features[anchor], scales) if sd > 1e-9]
        return sqrt(sum(x*x for x in diffs)/len(diffs)) if diffs else 0
    chosen = []
    for m in sorted(pool, key=lambda k:(distance(k), k)):
        if all(shift(m,horizon) <= r["month"] or m >= r["end"] for r in chosen):
            chosen.append(dict(month=m, end=shift(m,horizon), distance=round(distance(m),4)))
            if len(chosen) == limit:
                break
    return chosen


def research_signals(latest, stock):
    day = latest["meta"].get("market_dates", {}).get("CN")
    funds = [r for r in latest.get("cn_etfs", []) if day and r.get("flow_as_of")==day and finite(r.get("net_flow_yi"))]
    flow = dict(date=day, total=len(latest.get("cn_etfs", [])), n=len(funds),
                net=round(sum(r["net_flow_yi"] for r in funds),2) if funds else None,
                estimated=sum((r.get("flow_audit") or {}).get("valuation_date") != day or
                              (r.get("flow_audit") or {}).get("valuation_kind") == "close" for r in funds))
    lib = (stock or {}).get("library") or {}
    cards = lib.get("cards") or []
    year = max((i["year"] for r in cards for i in r.get("annual", []) if i.get("notice") and i["notice"] <= (day or "")),default=0)
    growth = []
    for r in cards:
        profits = {i["year"]: i["profit"] for i in r.get("annual", []) if i.get("notice") and
                   i["notice"] <= (day or "") and finite(i.get("profit"))}
        if year in profits and year-1 in profits:
            growth.append(profits[year] - profits[year-1])
    valued = [r for r in cards if finite(r.get("pe")) and r["pe"] > 0 and
              finite((r.get("multiples", {}).get("pe") or {}).get("median")) and r["multiples"]["pe"]["median"] > 0]
    return dict(flow=flow, companies=dict(day=lib.get("day"), period=year or None, total=len(cards),
                growth_n=len(growth), growth=sum(x > 0 for x in growth),
                pe_n=len(valued), expensive=sum(r["pe"] > r["multiples"]["pe"]["median"] for r in valued)))


def alert_rules(features, anchor, signals, tracking, ready):
    items = []
    def display(value):
        # Match the browser's Intl.NumberFormat (halfExpand) for exact decimal ties.
        # The rule predicates below always compare the original feature values.
        return Decimal(str(value)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

    def add(key, label, thesis, watch, fail, actual, valid, warning, failed, as_of):
        state = "missing" if not valid else "failed" if failed else "watch" if warning else "clear"
        items.append(dict(key=key, label=label, thesis=thesis, watch=watch, fail=fail, actual=actual,
                          state=state, as_of=as_of))
    if anchor:
        real, inf, credit, equity = features[anchor]
        add("risk","信用与股票","信用偏好仍在支撑美股","信用比率三个月下跌至少 1%",
            "信用比率跌幅达到 2%，且美股同期跌幅达到 5%",
            f"信用 {display(credit):+.2f}% · 美股 {display(equity):+.2f}%",ready,credit<=-1,credit<=-2 and equity<=-5,anchor)
        add("rates","利率与通胀","长债面对的利率压力有限","实际利率达到 2% 或通胀预期三个月升 0.25 个百分点",
            "实际利率达到 2.5%，且通胀预期升 0.5 个百分点",
            f"实际利率 {display(real):.2f}% · 通胀预期变化 {display(inf):+.2f} 个百分点",ready,
            real>=2 or inf>=.25,real>=2.5 and inf>=.5,anchor)
    else:
        for key,label in (("risk","信用与股票"),("rates","利率与通胀")):
            add(key,label,"等待可比月份","等待完整指标","等待完整指标","数据不足",False,False,False,None)
    c = signals["companies"]
    g = c["growth"]/max(1,c["growth_n"])
    expensive = c["expensive"]/max(1,c["pe_n"])
    add("earnings","盈利与估值","样本企业盈利能支撑估值","利润增长公司少于一半",
        "增长公司少于四成，且超过六成公司的市盈率高于同行中位数",
        f"{c['period'] or '—'} 年利润增长 {c['growth']}/{c['growth_n']} · 高于同行 {c['expensive']}/{c['pe_n']}",
        min(c["growth_n"],c["pe_n"])>=10 and c["day"]==signals["flow"]["date"] and bool(c["day"]),g<.5,g<.4 and expensive>.6,c["day"])
    f = signals["flow"]
    add("flows","ETF 资金","跟踪的 ETF 整体维持净流入","单日估算净流出",
        "单日估算净流出至少 50 亿元",f"{f['net']:+.2f} 亿元" if f["n"] else "等待申赎数据",
        f["n"]>0 and f["n"]==f["total"],(f["net"] or 0)<0,(f["net"] or 0)<=-50,f["date"])
    for item in tracking["items"]:
        s, size = item["score"],item["size"]
        needed = size//2+1
        possible = s["hits"]+size-s["count"]
        last_fail = bool(s["rounds"] and s["rounds"][-1]<needed)
        label = "上轮未通过" if last_fail else "上轮通过" if s["rounds"] else "尚未结算"
        add("rule-"+item["key"],item["topic"],item["outcome"],"本轮已出现未命中，且剩余机会刚好够过线",
            f"上轮少于 {needed}/{size}，或本轮即使余下全中也无法通过",
            f"{label} · 本轮命中 {s['hits']}/{s['count']}" if s["count"] else label+" · 本轮等待触发",
            not item["pending"],s["count"]>s["hits"] and possible==needed,
            last_fail or possible<needed,item["records"][-1]["period"] if item["records"] else None)
        if not item["pending"] and not s["total"]:
            items[-1]["state"]="pending"
    return items


def build(latest, macro, histories, stock, research, previous):
    stamp = latest["meta"]["generated_at"]
    cutoff = stamp[:7]
    names = {**NAMES}
    for f in latest.get("cn_etfs", []):
        if f["id"] in histories:
            names.setdefault(f["id"],f.get("index_tracked") or f.get("name") or f["id"])
    def prices(k):
        venue = "HK" if k=="2800" else "CN" if k.isdigit() else "GLOBAL" if k in ("USDCNY","USDHKD","BRENT") else "US"
        return series((histories.get(k) or {}).get("bars") or [],4,cutoff,venue)
    raw = {key:prices(key) for key in (*names,"USDCNY","USDHKD")}
    features = vectors(macro,raw["SPY"],cutoff)
    anchor = max(features, default=None)
    ready = anchor == shift(cutoff,-1) and not any(
        s["id"] in ("us_credit_ratio","us_real_yields") and s["status"]!="ok" for s in macro.get("sources",[]))
    cny = {}
    for k in names:
        points = {}
        for m,v in raw[k].items():
            if v <= 0:
                continue
            if k in ASSETS or k=="2800":
                fx = raw["USDCNY"].get(m)
                denom = raw["USDHKD"].get(m) if k=="2800" else 1
                if not fx or not denom or fx<=0 or denom<=0:
                    continue
                v *= fx/denom
            points[m] = round(v,7)
        cny[k]=points
    matches = {str(h):closest(features,anchor,h) if anchor else [] for h in HORIZONS}
    signals = research_signals(latest,stock)
    alerts = alert_rules(features,anchor,signals,research["tracking"],ready)
    prior = {r["key"]:r for r in previous.get("alerts",[])}
    changes = []
    for r in alerts:
        old = prior.get(r["key"],{})
        changed = old.get("state") != r["state"]
        r["since"] = stamp[:10] if changed else old["since"]
        if changed and old:
            changes.append(dict(day=stamp[:10],key=r["key"],before=old["state"],after=r["state"]))
    return dict(schema=1,batch_id=latest["batch_id"],generated_at=stamp,anchor=anchor,ready=ready,
                names=names,metrics=list(METRICS),features=features,prices=cny,matches=matches,
                signals=signals,alerts=alerts,changes=changes,history=(changes+previous.get("history",[]))[:80])


def validate(doc, latest):
    if (doc["schema"]!=1 or doc["batch_id"]!=latest["batch_id"] or doc["generated_at"]!=latest["meta"]["generated_at"]
            or doc["anchor"]!=max(doc["features"],default=None) or set(doc["prices"])!=set(doc["names"])):
        raise ValueError("Decision snapshot mismatch")
    for m,row in doc["features"].items():
        if len(row)!=4 or not all(map(finite,row)) or m>=doc["generated_at"][:7]:
            raise ValueError("Invalid comparison window")
    for h in HORIZONS:
        expected=closest(doc["features"],doc["anchor"],h) if doc["anchor"] else []
        if doc["matches"][str(h)]!=expected:
            raise ValueError("Invalid analogue chronology")
    for ys in doc["prices"].values():
        if any(not finite(v) or v<=0 or m>=doc["generated_at"][:7] for m,v in ys.items()):
            raise ValueError("Invalid CNY price")
    if len(doc["alerts"])!=10 or len({r["key"] for r in doc["alerts"]})!=10 or any(
            r["state"] not in ("clear","failed","watch","missing","pending") for r in doc["alerts"]):
        raise ValueError("Invalid decision alerts")
