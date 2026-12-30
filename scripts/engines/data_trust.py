"""Data-quality evidence from one sealed collection batch."""
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from math import isfinite

from engines import hk_quotes
from engines.recovery import WINDOW, missing, positive
from engines.source_health import build_health, validate_health
from sessions import DATES, closed_through

STATES = ("verified", "single", "pending", "cached", "error", "closed")


def transitions(rows, previous):
    old = {r["key"]: r for r in previous.get("alerts", [])}
    active, changes = [], []
    for row in rows:
        if row["state"] not in ("error", "cached"):
            continue
        prior = old.pop(row["key"], None)
        alert = {k: row[k] for k in ("key", "name", "state", "note", "as_of")}
        if row.get("expected"):
            alert["expected"] = row["expected"]
        active.append(alert)
        if (not prior or prior["state"] != alert["state"] or
                (row["key"].startswith("market/") and alert["state"] == "error"
                 and prior.get("expected") != alert.get("expected"))):
            changes.append(dict(alert, change="new" if not prior else "changed"))
    # An omitted module is not proof of recovery.
    for row in rows:
        if row["key"] in old and row["state"] in ("single", "verified", "closed"):
            changes.append(dict(old[row["key"]], change="resolved", state=row["state"],
                                as_of=row.get("as_of"), expected=row.get("expected"), note=row.get("note", "")))
    return active, changes


def recent_sessions(funds, target, histories, shares, nav, origins):
    """Keep reported session values together. Never substitute an adjacent NAV."""
    codes = [r["code"] for r in funds]
    series = {}
    dates = {target}
    for code in codes:
        history = histories.get(code) or {}
        closes = {b[0]: b[4] for b in history.get("bars", [])[-21:] if b[0] <= target}
        flows = {b[0]: b[2] for b in history.get("etf_flows", [])[-21:] if b[0] <= target}
        dates.update(closes)
        dates.update(flows)
        series[code] = closes, flows
    def record(day, code):
        closes, flows = series[code]
        value = nav.get(day, {}).get(code)
        units = shares.get(day, {}).get(code)
        flow = flows.get(day)
        row = dict(close=closes.get(day), shares=units if positive(units) else None,
                   nav=value if positive(value) else None,
                   flow=flow if positive(units) and type(flow) in (float, int) and isfinite(flow) else None)
        if row["nav"] and origins.get(day, {}).get(code):
            row["source"] = origins[day][code]
        return row
    return {day: {code: record(day, code) for code in codes}
            for day in sorted(dates, reverse=True)[:20]}


def raw_sources(fund):
    """Keep historical exchange closes separate from adjusted performance charts."""
    from ohlcv_providers import fetch_tencent_fqkline_daily, fetch_sina_etf_closes, fetch_eastmoney_daily
    qt = fund["qt"]
    secid = ("1." if fund["exchange"] == "SSE" else "0.") + fund["code"]

    def sina():
        try:
            return fetch_sina_etf_closes(qt, timeout=5, count=25)
        except Exception as exc:
            print(f"[raw-close] {qt} 新浪 {type(exc).__name__}, retrying recent sessions")
            return fetch_sina_etf_closes(qt, timeout=8, count=10)

    def tencent():
        try:
            rows = fetch_tencent_fqkline_daily(qt, recent=40, timeout=4, adjusted=False)
            if len(rows) >= 20:
                return rows
        except Exception as exc:
            print(f"[raw-close] {qt} short series {type(exc).__name__}")
        return fetch_tencent_fqkline_daily(qt, years=1, timeout=4, adjusted=False)

    return [
        ("新浪", sina),
        ("腾讯", tencent),
        ("东方财富", lambda: fetch_eastmoney_daily(secid, years=1, timeout=4, adjusted=False)),
    ]


def verify_session_closes(doc, funds, previous, sources=raw_sources, *, close_pairs=None):
    """Require two matching unadjusted feeds. A disagreement is never outvoted."""
    recent = doc["recent"]
    old = previous.get("recent") or {}

    def retain(row, prior, values=None):
        # A missed refresh must neither erase a settled quote nor certify a new one.
        providers = {v.strip() for v in (prior.get("raw_source") or "").split("、") if v.strip()}
        if (not positive(prior.get("raw")) or prior.get("raw_conflict") or len(providers) < 2
                or not positive(row["close"]) or prior.get("close") != row["close"]):
            return False
        checked = prior.get("raw_checked_at") or previous.get("generated_at")
        if values is not None:
            if not checked:
                return False
            if any(abs(v - prior["raw"]) >= 0.0005 for v in values.values()):
                row["raw_conflict"] = {"上次核对": prior["raw"], **values}
                return False
            row["raw_retained"] = True
        row.update(raw=prior["raw"], raw_source=prior["raw_source"])
        if checked:
            row["raw_checked_at"] = checked
        return True

    def verify(fund):
        code = fund["code"]
        pending = {}
        for day, group in recent.items():
            row = group[code]
            prior = old.get(day, {}).get(code, {})
            pair = (close_pairs or {}).get(code)
            if pair and pair[1][0] == day == doc["target"] and pair[2][0] == day and pair[1][4] == pair[2][4]:
                row.update(raw=pair[1][4], raw_source="新浪、腾讯", raw_checked_at=doc["generated_at"])
                continue
            if day >= doc["target"] or not retain(row, prior):
                pending[day] = {}
        if not pending:
            return
        for provider, get in sources(fund):
            if all(len(values) >= 2 for values in pending.values()):
                break
            try:
                prices = {b[0]: b[4] for b in get() if len(b) >= 6 and positive(b[4]) and positive(b[5])}
            except Exception as exc:
                print(f"[raw-close] {code} {provider} {type(exc).__name__}")
                continue
            for day, values in pending.items():
                if len(values) < 2 and day in prices:
                    values[provider] = prices[day]
        for day, values in pending.items():
            row = recent[day][code]
            if len(values) == 2:
                left, right = values.values()
                if abs(left-right) < 0.0005:
                    row.update(raw=round(left, 3), raw_source="、".join(values))
                    if doc.get("generated_at"):
                        row["raw_checked_at"] = doc["generated_at"]
                else:
                    row["raw_conflict"] = values
            elif retain(row, old.get(day, {}).get(code, {}), values):
                print(f"[raw-close] {code} {day} kept verification from {row['raw_checked_at']}")

    with ThreadPoolExecutor(max_workers=3) as pool:
        list(pool.map(verify, funds))
    for day in sorted(recent, reverse=True)[:3]:
        series = recent[day]
        differences = [code for code, r in series.items() if r.get("raw") and r.get("close")
                       and abs(r["raw"] - r["close"]) >= 0.0005]
        print(f"[raw-close] {day} verified={sum('raw' in r for r in series.values())}/{len(series)} "
              f"chart_diff={differences} conflicts={[c for c,r in series.items() if 'raw_conflict' in r]}")


def build(latest, macro, stock, shares, nav, recovery, previous, research=None, histories=None):
    meta = latest["meta"]
    stamp = datetime.fromisoformat(meta.get("collection_started_at") or meta["generated_at"])
    day = closed_through("CN", "", stamp)
    sources = meta["sources"]
    etf = sources["cn_etf"]
    waiting = set((etf.get("share_coverage") or {}).get("pending", []))
    rows, holes = [], []
    coverage = Counter()
    conflicts = {e["key"] for e in recovery.events if e["kind"] == "conflict"}
    sessions = sorted({d for dates in recovery.days.values() for d in dates if d < day} | {day})

    def add(key, group, name, state, as_of, source, note="", expected=None):
        rows.append(dict(key=key, group=group, name=name, state=state, as_of=as_of,
                         source=source, note=note or "", expected=expected))

    for fund in latest["cn_etfs"]:
        c = fund["code"]
        price = fund.get("price_check") or {}
        state = "verified" if price.get("state") == "matched" and price.get("ref_day") == day else "single"
        if "缓存" in fund.get("data_source", ""):
            state = "cached"
        if (price.get("state") in ("conflict", "invalid") or not positive(fund.get("price"))
                or fund.get("as_of") != day):
            state = "error"
        name = c + " · "
        add(c + "/close", "ETF", name + "收盘价", state, fund.get("as_of"), fund.get("data_source"),
            "与" + price["secondary"] + "一致" if state == "verified" and price.get("secondary")
            else ("请核对报价日期和来源" if state == "error" else fund["name"]), day)
        days = recovery.days.get(c, [])
        if days:
            known = sorted(d for d, data in shares.items() if c in data and days[0] <= d <= days[-1])
            absent_closes = sorted(set(known).difference(days))
            if absent_closes:
                holes.append(dict(code=c, field="close", dates=absent_closes))
                rows[-1].update(state="error", note=f"缺 {len(absent_closes)} 日收盘行情，见补采记录")
        grace = 2 if fund.get("category", "").startswith("跨境") else 1
        pending = c in waiting and etf.get("disclosure_state") == "pending"
        # A late quote must not move the share/NAV disclosure window back a day.
        report_days = sorted(set(days) | {day})[-WINDOW:]
        for kind, data, label in (("shares", shares, "份额"), ("nav", nav, "净值")):
            absent = missing(report_days, data, c)
            is_nav = kind == "nav"
            current = fund.get(kind + "_as_of")
            value = fund.get("nav" if is_nav else "shares_yi")
            present = current == day and positive(value) and positive(data.get(day, {}).get(c))
            allowed = sessions[-grace:] if is_nav else ([day] if pending else [])
            late = [d for d in absent if d not in allowed]
            if late:
                holes.append(dict(code=c, field=kind, dates=late))
            if present:
                coverage[kind] += 1
            state = "single" if present else ("pending" if day in allowed and day in absent and (not current or current < day) else "error")
            note = ""
            if is_nav and c in conflicts:
                state, note = "error", "两源历史记录有差异，已隔离并保留原值"
            elif late:
                state, note = "error", f"仍缺 {len(late)} 个交易日，见补采记录"
            elif state == "pending":
                note = "目标日数据待补，保留实际日期"
            elif state == "error":
                note = "目标日没有有效记录"
            src = (recovery.nav_origins.get(current, {}).get(c, "东方财富")
                   if is_nav else ("上交所" if fund["exchange"] == "SSE" else "深交所"))
            add(c + "/" + kind, "ETF", name + label, state, current, src, note, day)

        flow = fund.get("net_flow_yi")
        ok = (fund.get("flow_as_of") == day and type(flow) in (float, int) and isfinite(flow)
              and len(days) > 1 and days[-1] == day and not missing(days[-2:], shares, c))
        coverage["flow"] += int(ok)
        state = ("single" if fund.get("nav_as_of") == day else "cached") if ok else ("pending" if pending else "error")
        if state == "cached" and fund.get("nav_as_of") in days[-grace-1:] and day in days:
            state = "pending"
        add(c + "/flow", "ETF", name + "资金流", state, fund.get("flow_as_of"), "份额差 × 估值",
            fund.get("net_flow_method") if ok else "需连续两日份额和有效估值", day)

    for item in latest["global_markets"]:
        key, market = item["id"], item["market"]
        target = item.get("expected_close") or closed_through(market, key, stamp)
        actual, source = item.get("as_of"), item.get("data_source", "")
        state, note = "single", ""
        if actual != target or not positive(item.get("price")):
            state = "error"
            note = (f"缺 {target} 收盘，最近记录 {actual or '无'}" if actual != target
                    else f"{target} 收盘价无效")
        elif "缓存" in source:
            state, note = "cached", f"{target} 收盘已有记录，在线复核暂未通过"
        elif source == hk_quotes.SOURCE:
            state, note = "verified", "港交所日报已核对前收、收盘、最高、最低和成交量"
        elif source == "新浪、腾讯收盘快照":
            state, note = "verified", "同日收盘、前收、开高低及成交量已比对"
        elif day > target and day in DATES.get(market, ()):
            state, note = "closed", day + " 当地休市，已核对上一交易日"
        add("market/" + key, "全球行情", item["name"], state, actual, source, note, target)

    def source_row(key, group, name, item):
        state = {"ok": "single", "fallback": "single", "stale": "cached", "pending": "pending"}.get(
            item.get("status"), "error")
        add(key, group, name, state if item.get("as_of") else "error", item.get("as_of"),
            item.get("authority") or item.get("name"),
            item.get("note") or "、".join(map(str, item.get("missing_fields") or [])))
    for item in macro["sources"]:
        source_row("macro/" + item["id"], "宏观", item["name"], item)
    for key, name in (("bonds", "债券收益率"), ("southbound", "南向资金"), ("cot", "期货持仓"),
                      ("institutions", "机构持仓")):
        source_row(key, "其他", name, sources.get(key, {}))
    cards = (stock.get("library") or {}).get("cards", [])
    ready = (stock.get("status") in ("ready", "watch") and stock.get("day") == day and cards
             and stock.get("screen", {}).get("complete", True))
    add("stock", "其他", "每日一股与研究库", "single" if ready else "error", stock.get("day"),
        "公司财报与收盘行情", f"{len(cards)} 家公司已收录" + ("，本期无新增" if stock.get("status") == "watch" else "")
        if ready else "今日研究资料不完整", day)
    if research:
        for code, src in research["sources"].items():
            provider = "美国财政部" if code in ("TIC", "MSPD") else ("SEC" if code in ("MSFT", "GOOGL", "AMZN", "META") else "FRED")
            state = {"ok": "single", "cached": "cached"}.get(src["state"], "error")
            add("wealth/" + code, "财富迁移", code, state, src.get("date"), provider,
                {"single": "最近检查 " + src["checked"], "cached": "本轮无法更新，保留上次记录",
                 "error": "缺少可用记录"}[state])
    counts = Counter(row["state"] for row in rows)
    alerts, changes = transitions(rows, previous)
    snapshot = dict(batch_id=latest["batch_id"], generated_at=meta["generated_at"],
                    alerts=len(alerts), filled=recovery.counts["shares"] + recovery.counts["nav"])
    if meta.get("run_timing"):
        snapshot["timing"] = meta["run_timing"]
    history = [r for r in previous.get("history", []) if r["batch_id"] != snapshot["batch_id"]]
    health = build_health(rows, recovery, history)
    snapshot["scores"] = {r["name"]:r["score"] for r in health}
    recent = recent_sessions(latest["cn_etfs"], day, histories or {}, shares, nav, recovery.nav_origins)
    return dict(schema=1, batch_id=latest["batch_id"], generated_at=meta["generated_at"], target=day,
                recent=recent, names={f["code"]: f["name"] for f in latest["cn_etfs"]},
                rows=rows, health=health, counts={k: counts[k] for k in STATES}, actions=dict(recovery.counts),
                events=recovery.events, alerts=alerts, changes=changes, history=([snapshot] + history)[:30],
                coverage=dict(total=len(latest["cn_etfs"]), **{k: coverage[k] for k in ("shares", "nav", "flow")}),
                gaps=dict(window=WINDOW, total=sum(len(x["dates"]) for x in holes), items=holes))


def validate(doc, latest):
    validate_health(doc)
    rows = doc["rows"]
    if "recent" in doc:
        recent = doc["recent"]
        codes = {r["code"] for r in latest["cn_etfs"]}
        if (not recent or len(recent) > 20 or max(recent) != doc["target"]
                or set(doc["names"]) != codes or any(set(group) != codes for group in recent.values())):
            raise ValueError("Inconsistent ETF session coverage")
        for day, group in recent.items():
            if datetime.strptime(day, "%Y-%m-%d").date().isoformat() != day:
                raise ValueError("Invalid ETF session date")
            for record in group.values():
                flow = record["flow"]
                if record.get("raw_retained") and not (record.get("raw_checked_at") and record.get("raw")):
                    raise ValueError("Missing prior ETF close evidence")
                if ("raw" in record and (not positive(record["raw"]) or record.get("raw_conflict")
                                        or not record.get("raw_source"))):
                    raise ValueError("Invalid raw ETF close")
                if (any(record[k] is not None and not positive(record[k]) for k in ("nav", "close", "shares"))
                        or (flow is not None and (not record["shares"] or type(flow) not in (int, float) or not isfinite(flow)))):
                    raise ValueError("Invalid ETF session value")
    if (doc["schema"] != 1 or doc["batch_id"] != latest["batch_id"] or
            doc["generated_at"] != latest["meta"]["generated_at"] or
            len(rows) != len({row["key"] for row in rows}) or
            set(doc["counts"]) != set(STATES) or
            set(row["state"] for row in rows).difference(STATES) or
            doc["coverage"]["total"] != len(latest["cn_etfs"]) or
            len(doc["alerts"]) != doc["counts"]["cached"] + doc["counts"]["error"] or
            Counter(doc["counts"]) != Counter(r["state"] for r in rows) or
            len(rows) < 4 * len(latest["cn_etfs"]) + len(latest["global_markets"]) + 5 or
            doc["gaps"]["total"] != sum(len(r["dates"]) for r in doc["gaps"]["items"])):
        raise ValueError("Inconsistent trust report")
