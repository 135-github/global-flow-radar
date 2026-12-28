"""Decide whether to collect, using the actual start time after GitHub's queue."""
import os
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta

from engines.recovery import em_history, positive
from fetch_data import CORE_CN_ETFS, LATEST_PATH, RELEASE, etf_catchup_needed, load_json, now_bjt
from ohlcv_providers import _http_get_text
from sessions import closed_through


def published_nav_gaps(snapshot, target):
    """Probe only missing unit NAVs. Leave validation and writes to the collector."""
    tracked = {item["code"] for item in CORE_CN_ETFS}
    gaps = sorted({row["code"] for row in snapshot["cn_etfs"] if row.get("code") in tracked
                   and (row.get("nav_as_of") != target or not positive(row.get("nav")))})
    if not gaps:
        return []

    def published(code):
        try:
            return positive(em_history(code, target, target, _http_get_text).get(target))
        except Exception as exc:
            print(f"[nav] {code} {target} probe unavailable ({type(exc).__name__})")
            return False

    with ThreadPoolExecutor(max_workers=3) as pool:
        ready = [code for code, found in zip(gaps, pool.map(published, gaps)) if found]
    print(f"[nav] target={target} pending={gaps} available={ready}")
    return ready


def plan(cron, snapshot, at):
    if not cron:
        return True, "push or manual trigger"
    minute, hour, _, _, _ = cron.split()
    slot = ((int(hour) + 8) % 24, int(minute))
    due = at.replace(hour=slot[0], minute=slot[1], second=0, microsecond=0)
    if due > at:
        due -= timedelta(days=1)
    lag = int((at - due).total_seconds() // 60)
    print(f"[schedule] planned={due.isoformat()} started={at.isoformat()} delay_minutes={lag}")
    if not snapshot or snapshot.get("meta", {}).get("release") != RELEASE:
        return True, "missing or older release"
    if slot in {(22, 43), (23, 47), (0, 37)}:
        if etf_catchup_needed(snapshot, at):
            return True, "ETF gaps remain"
        target = closed_through("CN", "510300", at)
        if published_nav_gaps(snapshot, target):
            return True, "new target-day ETF NAV available"
        return False, "ETF shares and flows complete, no new target-day NAV detected"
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


if __name__ == "__main__":
    run, reason = plan(os.environ.get("CRON"), load_json(LATEST_PATH), now_bjt())
    print(f"[schedule] collect={run} reason={reason}")
    with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as output:
        print(f"collect={str(run).lower()}", file=output)
