"""Historical comparisons for V21. All prices are observations, never inferred fund flows."""
import math
from collectors.wealth_sources import COMPANIES, FRED, REGIONS

ASSETS = ("SPY", "QQQ", "GLD", "COPX", "BRENT", "SHY", "IEF", "TLT")


def ordinal(month):
    return int(month[:4])*12 + int(month[5:7])


def move(value, prior):
    if value is None or prior is None or prior <= 0:
        return None
    return round((value / prior - 1) * 100, 3)


def monthly(rows, cutoff, index=1):
    # A missing month stays missing. Exclude the current unfinished calendar month.
    result = {}
    for row in rows:
        month = row[0][:7]
        if month < cutoff[:7] and row[index] is not None and math.isfinite(row[index]):
            if month not in result or row[0] > result[month][0]:
                result[month] = (row[0], row[index])
    return {m: v for m, (_, v) in result.items()}


def change_map(series, months=12, delta=False):
    by_id = {ordinal(m): v for m, v in series.items()}
    return {m: round(v - by_id[ordinal(m)-months], 4) if delta else move(v, by_id[ordinal(m)-months])
            for m, v in series.items() if ordinal(m)-months in by_id}


def trial(question, unit, pairs, rule, controls):
    pairs = sorted(pairs)
    return {"question": question, "unit": unit, "rule": rule, "samples": pairs, "controls": sorted(controls),
            "total": len(pairs), "yes": sum(bool(r[1]) for r in pairs)}


def regimes(markets, rates, credit):
    # Use only information observable at month end t. Outcome is close t to close t+1.
    inflation = change_map(rates, 3, True)
    risk = change_map(credit, 3)
    samples = []
    for month in sorted(inflation.keys() & risk.keys()):
        j = ordinal(month)
        after = f"{j//12:04}-{j%12 + 1:02}"
        outcomes = {key: move(p.get(after), p.get(month)) for key, p in markets.items()}
        if not any(v is not None for v in outcomes.values()):
            continue
        regime = ("扩张" if risk[month] > 0 else "防御") + ("升温" if inflation[month] > 0 else "降温")
        samples.append(dict(month=month, next=after, regime=regime, credit=risk[month],
                            inflation=inflation[month], outcomes=outcomes))
    return samples


def build(latest, macro, histories, sources):
    stamp = latest["meta"]["generated_at"]
    def series(key):
        return sources.get(key, {}).get("values") or []
    def values(key):
        return {d[:7]: v for d, v in series(key) if d <= stamp[:10]}
    def rates(key, col):
        return monthly((macro.get("series", {}).get(key) or {}).get("rows") or [], stamp, col)
    prices = {k: monthly((histories.get(k) or {}).get("bars") or [], stamp, 4) for k in ASSETS}
    debt, balances = values("FYPUGDA188S"), values("FYFSGDA188S")
    real = rates("us_real_yields", 1)
    paths = regimes(prices, rates("us_real_yields", 3), rates("us_credit_ratio", 3))
    fiscal, fiscal_other = [], []
    for m in sorted(debt.keys() & balances.keys()):
        y = int(m[:4])
        before = f"{y-1}-01"
        if before in debt and before in balances:
            group = fiscal if balances[m] > balances[before] else fiscal_other
            group.append([str(y), debt[m] < debt[before], round(debt[m] - debt[before], 2)])
    ai, ai_other = [], []
    for ticker in COMPANIES:
        rows = series(ticker)
        for old, now, after in zip(rows, rows[1:], rows[2:]):
            year = int(now["end"][:4])
            if int(old["end"][:4]) + 1 != year or int(after["end"][:4]) != year + 1:
                continue
            group = ai if now["capex"] / old["capex"] >= 1.2 else ai_other
            group.append([str(year) + " " + ticker, after["fcf"] > now["fcf"],
                           round(after["fcf"] - now["fcf"], 2)])
    gold = change_map(prices["GLD"], 1)
    power = change_map(values("IPG2211S"))
    copper = change_map(values("PCOPPUSDM"))
    changes = change_map(real, 1, True)
    strength = [[m, gold[m] > 0, gold[m]] for m in changes.keys() & gold.keys() if changes[m] < 0]
    demand = [[m, copper[m] > 0, copper[m]] for m in copper.keys() & power.keys() if power[m] > 0]
    tic = series("TIC") or {}
    flow = [[r[0], r[1] > 0, r[1]] for r in tic.get("rows", {}).get("99996", []) if r[2] and r[2] > 0]
    cycle = [[r["next"], r["outcomes"]["TLT"] > r["outcomes"]["SPY"],
              round(r["outcomes"]["TLT"] - r["outcomes"]["SPY"], 2)] for r in paths
             if r["regime"] == "防御降温" and all(r["outcomes"][k] is not None for k in ("TLT","SPY"))]
    strength_other = [[m, gold[m] > 0, gold[m]] for m in changes.keys() & gold.keys() if changes[m] >= 0]
    demand_other = [[m, copper[m] > 0, copper[m]] for m in copper.keys() & power.keys() if power[m] <= 0]
    flow_other = [[r[0], r[1] > 0, r[1]] for r in tic.get("rows", {}).get("99996", [])
                  if r[2] is not None and r[2] <= 0]
    cycle_other = [[r["next"], r["outcomes"]["TLT"] > r["outcomes"]["SPY"],
                    round(r["outcomes"]["TLT"] - r["outcomes"]["SPY"], 2)] for r in paths
                   if r["regime"] != "防御降温" and all(r["outcomes"][k] is not None for k in ("TLT","SPY"))]
    trials = [
        trial("收支改善时，债务率也下降吗？", "个百分点", fiscal, "财政余额占 GDP 比例同比上升的财年，看公众持债率当年变化。", fiscal_other),
        trial("资本开支大增后，自由现金流能增长吗？", "十亿美元", ai, "四家公司资本开支同比增加至少 20% 的财年，观察下一财年自由现金流增量。", ai_other),
        trial("实际利率下降时，黄金上涨吗？", "%", strength, "美国 10 年期实际利率月末下降的月份，看黄金 ETF 同月价格涨跌。", strength_other),
        trial("持仓估值上升时，海外也在净买入吗？", "十亿美元", flow, "境外所持美国长期证券估值变化为正的月份，看当月境外净买入。", flow_other),
        trial("美国电力产出增长时，全球铜价也上涨吗？", "%", demand, "电力产业产出指数同比为正的月份，看同期全球铜价同比变化。", demand_other),
        trial("防御降温后，长债能跑赢美股吗？", "个百分点", cycle, "信用偏好与通胀预期均未上升时，看次月 TLT 相对 SPY 的价格涨跌差。", cycle_other),
    ]
    market = {k: sorted(v.items())[-37:] for k, v in prices.items()}
    return dict(schema=1, batch_id=latest["batch_id"], generated_at=stamp, sources=sources,
                prices=market, real=list(sorted(real.items()))[-60:], scenarios=paths, trials=trials)


def validate(doc, latest):
    if (doc.get("batch_id") != latest["batch_id"] or doc.get("generated_at") != latest["meta"]["generated_at"]
            or doc["schema"] != 1 or len(doc["trials"]) != 6 or set(doc["sources"]) != {*FRED, *COMPANIES, "TIC", "MSPD"}):
        raise ValueError("Research report is missing, incomplete or from another batch")
    for row in doc["trials"]:
        if {r[0] for r in row["samples"]}.intersection(r[0] for r in row["controls"]):
            raise ValueError("Overlapping groups")
        if len(row["samples"]) != row["total"] or row["yes"] != sum(bool(s[1]) for s in row["samples"]):
            raise ValueError("Invalid trial totals")
    for row in doc["scenarios"]:
        if ordinal(row["next"]) != ordinal(row["month"])+1 or row["next"] >= doc["generated_at"][:7]:
            raise ValueError("Invalid outcome horizon")
    for key, source in doc["sources"].items():
        if source["state"] not in ("ok","cached","missing") or source.get("date", "") > doc["generated_at"][:10]:
            raise ValueError("Invalid source metadata")
        if source["state"] == "missing":
            continue
        values = source["values"]
        if key in COMPANIES:
            for item in values:
                if not (item["end"] <= item["filed"] <= doc["generated_at"][:10]
                        and abs(item["fcf"] - item["cash"] + item["capex"]) < 0.001):
                    raise ValueError("Invalid cash flow")
        elif key == "TIC" and (set(values["rows"]) != set(REGIONS) or any(
                r[-1][0] != values["date"] for r in values["rows"].values())):
            raise ValueError("Invalid cross-border data")
        elif key in FRED and (not values or values[-1][0] != source["date"] or
                              any(not math.isfinite(v) for _, v in values)):
            raise ValueError("Invalid macro data")
