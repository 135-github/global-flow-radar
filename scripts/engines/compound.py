"""Long-horizon research screen. A passing company still needs manual due diligence."""
from statistics import median

from engines.daily_stock import POOL, number, rank

RULE = "income-quality-v1"
LIMITS = dict(roe=10, debt=60, decline=-15, cash_years=3, free_years=4, payout=85, yield_floor=3, pe=20)


def evaluate(card, row, eligible, day, period):
    """Keep each exclusion auditable. Unknown evidence can never produce a pass."""
    reasons, missing = [], []
    data = dict(price=card.get("close"), pe=card.get("pe"), reasons=reasons, missing=missing)
    years = card.get("annual") or []
    year = int(day[:4])
    end = year - 1 if day[5:] >= "05-01" or any(y["year"] == year-1 and y.get("notice") for y in years) else year-2
    fields = ("profit", "core", "roe", "cash", "ratio", "capex", "distributions")
    complete = ([y["year"] for y in years] == list(range(end-4, end+1)) and
                all(all(number(y.get(k)) for k in fields) and y["capex"] >= 0 and y["distributions"] >= 0
                    and all(f'{y["year"]}-12-31' <= (y.get(k) or "") <= day for k in ("notice", "cash_notice"))
                    for y in years))
    if not row or row.get("period") != period or not (period and period <= row.get("notice", "") <= day):
        missing.append("可比期财报")
    elif not eligible:
        reasons.append("未通过当期财务初筛")
    else:
        if row["debt"] > LIMITS["debt"]:
            reasons.append("资产负债率超过 60%")
        if row["growth"] < LIMITS["decline"]:
            reasons.append("扣非利润同比降幅超过 15%")
    if row:
        data.update(debt=row.get("debt"), growth=row.get("growth"))
    if not complete:
        missing.append("连续五年年报或现金流量表")
    else:
        free = [y["cash"] - y["capex"] for y in years]
        distributed = sum(y["distributions"] for y in years)
        data.update(profit_years=sum(min(y["profit"], y["core"]) > 0 for y in years),
                    roe=round(median(y["roe"] for y in years), 3),
                    cash_years=sum(y["ratio"] >= 1 and y["cash"] > 0 for y in years),
                    free_years=sum(x > 0 for x in free), free=round(free[-1], 2),
                    coverage=round(sum(free)/distributed, 4) if distributed > 0 else None)
        if data["profit_years"] < 5:
            reasons.append("归母和扣非利润未连续五年为正")
        if data["roe"] < LIMITS["roe"]:
            reasons.append("五年净资产收益率中位数低于 10%")
        if data["cash_years"] < LIMITS["cash_years"]:
            reasons.append("经营现金覆盖净利润不足三年")
        if data["free_years"] < LIMITS["free_years"] or free[-1] <= 0:
            reasons.append("扣掉长期资产支出后现金不够稳定")
        if not distributed:
            missing.append("分配股利、利润及付息支出")
        elif sum(free) < distributed:
            reasons.append("五年自由现金流未覆盖分配与付息")
    peer = card.get("quality", {}).get("roe", {})
    if peer.get("n", 0) < 5 or not all(number(peer.get(k)) for k in ("value", "median")):
        missing.append("同期同行净资产收益率")
    elif peer["value"] < peer["median"]:
        reasons.append("同期净资产收益率低于同行中位数")
    div = card.get("dividends") or {}
    events = [e for e in div.get("events", []) if e.get("day", "") <= day and number(e.get("cash")) and e["cash"] > 0]
    paid = {int(e["day"][:4]) for e in events if e.get("day")}
    data["paid"] = sorted(paid.intersection(range(year-5, year)))
    if not div:
        missing.append("已实施分红记录")
    elif len(data["paid"]) < 5:
        reasons.append("未查到五个完整自然年逐年派息")
    if any(e.get("url") and e["day"] > f"{year-1}{day[4:]}" for e in events):
        missing.append("剔除特别分红后的常态派息")
    multiple = card.get("multiples", {}).get("pe", {})
    pe, price, ttm = data["pe"], data["price"], div.get("ttm")
    if not (div.get("comparable") and number(ttm) and ttm > 0):
        missing.append("可比的近十二个月每股派息")
    if multiple.get("n", 0) < 5 or not number(multiple.get("median")) or multiple["median"] <= 0:
        missing.append("同行正市盈率中位数")
    if not all(number(x) and x > 0 for x in (pe, price)):
        missing.append("当日收盘及正市盈率")
    if (number(price) and price > 0 and number(pe) and pe > 0 and div.get("comparable")
            and number(ttm) and ttm > 0):
        yield_pct = ttm / price * 100
        payout = yield_pct * pe
        data.update(yield_pct=round(yield_pct, 4), payout=round(payout, 3))
        if payout > LIMITS["payout"]:
            reasons.append("派息相对滚动盈利估算超过 85%")
        if yield_pct < LIMITS["yield_floor"]:
            reasons.append("税前股息率不足 3%")
        if "同行正市盈率中位数" not in missing:
            cap = min(LIMITS["pe"], multiple["median"])
            if pe > cap:
                reasons.append("市盈率超过同行中位数或 20 倍")
            if not missing:
                data.update(pe_limit=cap, boundary=round(min(price/pe*cap, ttm*100/LIMITS["yield_floor"]), 2))
    data["state"] = "missing" if missing else "reject" if reasons else "pass"
    return data


def screen(doc, previous):
    lib = doc.get("library") or {}
    day = doc["day"]
    group, picks = rank(doc.get("reports", []))
    rows = {r["code"]: r for r in doc.get("reports", [])}
    period = lib.get("period")
    pool = {c["code"]: c for c in lib.get("cards", []) if c.get("code") in POOL}
    eligible = {r["code"] for r in picks}
    items = {code: evaluate(card, rows.get(code), code in eligible, day, period)
             for code, card in pool.items()}
    complete = bool(lib.get("day") == day and period and not lib.get("errors") and len(pool) == len(POOL)
                    and len(group) * 2 >= len(POOL) and group[0]["period"] == period
                    and doc.get("financials_as_of") == day
                    and any(x["state"] != "missing" for x in items.values()))
    qualified = [r["code"] for r in picks if r["code"] in items and items[r["code"]]["state"] == "pass"]
    old = previous.get("screen") or {}
    # The whole qualified cohort appears together. Never drip-feed runners-up.
    prior = old.get("seen_period", old.get("period"))
    seen = set(old.get("seen", [])) if not complete or prior == period else set()
    if previous.get("status") == "price_pending" and prior == period:
        seen.difference_update(old.get("new", []))
    seen.update(p["code"] for p in doc["issues"] if p.get("period") == period)
    new = [c for c in qualified if c not in seen] if complete else []
    if doc.get("status") == "ready":
        new = []
    disappeared = [c for c in old.get("qualified", []) if c in items and items[c]["state"] == "reject"]
    if previous.get("day") == day and old.get("rule") == RULE:
        disappeared = list(dict.fromkeys(disappeared + [c for c in old.get("dropped", [])
                                                        if c in items and items[c]["state"] == "reject"]))
        if doc.get("status") == "ready":
            new = [c for c in old.get("new", []) if c in qualified] if complete else []
    doc["screen"] = dict(rule=RULE, day=day, period=period, complete=complete, limits=LIMITS,
                         items=items, qualified=qualified if complete else [], new=new,
                         dropped=disappeared if complete else [], seen_period=period if complete else prior,
                         seen=sorted(seen | set(qualified)) if complete
                         else sorted(seen))


def validate(doc):
    s = doc["screen"]
    assert s["day"] == doc["day"] and s["rule"] == RULE
    assert set(s["new"]) <= set(s["qualified"]) <= set(s["seen"])
    assert not set(s["dropped"]).intersection(s["qualified"])
    if not s["complete"]:
        assert not s["qualified"] and not s["new"]
    for code in s["qualified"]:
        r = s["items"][code]
        assert r["state"] == "pass" and not r["missing"] and not r["reasons"]
        assert r["profit_years"] == len(r["paid"]) == 5 and r["coverage"] >= 1
    if doc["status"] == "ready" and doc["issues"][0].get("rule") == RULE:
        assert doc["issues"][0]["evidence"]["state"] == "pass"
