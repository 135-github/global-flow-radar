"""Decide whether to collect, using the actual start time after GitHub's queue."""
import json
import os
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

from engines.recovery import em_history, positive, sina_nav
from fetch_data import CORE_CN_ETFS, LATEST_PATH, RELEASE, etf_catchup_needed, load_json, now_bjt
from ohlcv_providers import _http_get_text
from sessions import closed_through


def planned_start(cron, at):
    # All radar schedules are single UTC times on Monday through Friday.
    minute, hour, _, _, weekdays = cron.split()
    utc = at.astimezone(timezone.utc)
    due = utc.replace(hour=int(hour), minute=int(minute), second=0, microsecond=0)
    while due > utc or (weekdays == "1-5" and due.weekday() >= 5):
        due -= timedelta(days=1)
    return due.astimezone(at.tzinfo)


def latest_window(at):
    return max(planned_start(cron + " * * 1-5", at)
               for cron in ("17 1", "27 8", "37 13", "23 22"))


def published_nav_gaps(snapshot, target, trust=None):
    """Probe only missing unit NAVs. Leave validation and writes to the collector."""
    tracked = {item["code"] for item in CORE_CN_ETFS}
    gaps = {row["code"]: [target] for row in snapshot["cn_etfs"] if row.get("code") in tracked
            and (row.get("nav_as_of") != target or not positive(row.get("nav")))}
    # Delayed cross-border NAVs can arrive after the target moves to the next session.
    # Do not use a trust report belonging to another collection.
    recent = {}
    if (trust and snapshot.get("batch_id") and trust.get("batch_id") == snapshot["batch_id"]
            and trust.get("target") == target):
        recent = trust.get("recent") or {}
        for day in sorted((d for d in recent if d < target), reverse=True)[:2]:
            for code, row in recent[day].items():
                if code in tracked and row.get("nav") is None and positive(row.get("shares")):
                    gaps.setdefault(code, []).append(day)
    if not gaps:
        return []

    def published(code):
        days = gaps[code]
        try:
            values = em_history(code, min(days), max(days), _http_get_text)
            ready = [d for d in days if positive(values.get(d))]
            if ready:
                return ready
        except Exception as exc:
            print(f"[nav] {code} {target} probe unavailable ({type(exc).__name__})")
        # With no overlap, the full collector cannot safely accept the secondary feed.
        anchors = {d: group[code]["nav"] for d, group in recent.items()
                   if d <= target and positive(group.get(code, {}).get("nav"))}
        if anchors:
            try:
                other = sina_nav(code, min(min(anchors), min(days)), target, _http_get_text)
                common = anchors.keys() & other.keys()
                if common and all(abs(anchors[d] - other[d]) <= 0.000101 for d in common):
                    return [d for d in days if positive(other.get(d))]
            except Exception as exc:
                print(f"[nav] {code} secondary probe unavailable ({type(exc).__name__})")
        return []

    with ThreadPoolExecutor(max_workers=3) as pool:
        ready = {code: found for code, found in zip(gaps, pool.map(published, gaps)) if found}
    print(f"[nav] target={target} pending={gaps} available={ready}")
    return sorted(ready)


def plan(cron, snapshot, at, trust=None):
    if not cron:
        return True, "push or manual trigger"
    due = planned_start(cron, at)
    slot = (due.hour, due.minute)
    lag = int((at - due).total_seconds() // 60)
    print(f"[schedule] planned={due.isoformat()} started={at.isoformat()} delay_minutes={lag}")
    if not snapshot or snapshot.get("meta", {}).get("release") != RELEASE:
        return True, "missing or older release"
    backstop = slot in {(12, 41), (19, 11), (3, 11)}
    if backstop:
        window = latest_window(at)
        if at - window > timedelta(hours=12):
            return False, "no active collection window"
        meta = snapshot["meta"]
        stamp = meta.get("collection_started_at") or meta.get("generated_at")
        last = datetime.fromisoformat(stamp) if stamp else None
        if not last or not last.tzinfo or not window <= last <= at:
            return True, f"uncovered window {window.isoformat()}"
        if window.hour not in (16, 21):
            return False, "latest window already covered"
    if backstop or slot in {(22, 43), (23, 47), (0, 37)}:
        if etf_catchup_needed(snapshot, at):
            return True, "ETF gaps remain"
        target = closed_through("CN", "510300", at)
        if published_nav_gaps(snapshot, target, trust):
            return True, "new ETF NAV available in recent sessions"
        return False, "ETF shares and flows complete, no new recent NAV detected"
    # A delayed primary and its backup share a window. The first valid batch wins.
    start = {(9, 17): (9, 17), (9, 53): (9, 17),
             (16, 27): (16, 27), (17, 13): (16, 27)}.get(slot)
    if start:
        meta = snapshot["meta"]
        stamp = meta.get("collection_started_at") or meta.get("generated_at")
        if not stamp:
            return True, "no collection time"
        last = datetime.fromisoformat(stamp)
        dates = meta.get("market_dates") or {}
        fresh = all(dates.get(m) == closed_through(m, sid, at)
                    for m, sid in (("CN", "510300"), ("HK", "2828"), ("US", "SPY")))
        sources = meta.get("sources", {})
        complete = all(sources.get(k, {}).get("status") in ("ok", "fallback")
                       and not sources[k].get("missing_fields") for k in ("global", "bonds", "southbound"))
        cn = sources.get("cn_etf", {})
        if (last.tzinfo and due.replace(hour=start[0], minute=start[1]) <= last <= at
                and fresh and complete and cn.get("status") in ("ok", "fallback", "partial")
                and all(s.startswith("份额披露未齐") for s in cn.get("missing_fields", []))):
            return False, "market window already covered"
    return True, "scheduled collection"


def report_plan(cron, at, run, reason):
    timing = {"trigger": os.environ.get("GITHUB_EVENT_NAME", "local"), "checked": at.isoformat()}
    summary = ["## 采集检查 · 北京时间", "", f"实际检查 {at:%Y-%m-%d %H:%M}"]
    if cron:
        due = planned_start(cron, at)
        delay = int((at - due).total_seconds() // 60)
        timing.update(planned=due.isoformat(), delay=delay)
        summary.append(f"计划 {due:%Y-%m-%d %H:%M} · 晚 {delay} 分钟")
        if delay >= 60:
            print(f"::warning::定时采集检查晚了 {delay} 分钟，计划时间 {due:%m-%d %H:%M}（北京）")
    summary.append(("执行采集" if run else "跳过采集") + " · " + reason)
    for key, line in (("GITHUB_STEP_SUMMARY", "\n\n".join(summary)),
                      ("GITHUB_ENV", "RADAR_RUN_TIMING=" + json.dumps(timing))):
        if os.environ.get(key):
            with open(os.environ[key], "a", encoding="utf-8") as stream:
                print(line, file=stream)


if __name__ == "__main__":
    cron, at = os.environ.get("CRON"), now_bjt()
    run, reason = plan(cron, load_json(LATEST_PATH), at, load_json(LATEST_PATH.with_name("trust.json")))
    report_plan(cron, at, run, reason)
    print(f"[schedule] collect={run} reason={reason}")
    with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as output:
        print(f"collect={str(run).lower()}", file=output)
