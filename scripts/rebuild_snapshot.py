"""Recompute derived fields from the supplied cache without changing source timestamps."""
import fetch_data as fd


def main():
    latest = fd.load_json(fd.LATEST_PATH)
    meta = latest["meta"]
    sources = meta["sources"]
    etfs, cn, flows, histories = fd.fetch_cn_etfs_live(
        fd.load_shares_cache(), fd.load_nav_cache(), cache_only=True)
    if len(etfs) != len(fd.CORE_CN_ETFS):
        raise ValueError("Incomplete ETF history files")
    cn["fetched_at"] = sources["cn_etf"]["fetched_at"]
    sources["cn_etf"] = cn
    markets = latest["global_markets"]
    for item in markets:
        sid = item["id"]
        if sid not in histories:
            histories[sid] = fd.load_json(fd.HIST_DIR / f"{sid}.json") or {}
    g = sources["global"]
    g["missing_fields"] = [x for x in g["missing_fields"] if not x.startswith("量能待核验")]
    fd.review_volumes(markets, histories, g)
    latest["cn_etfs"] = etfs
    old = fd.load_json(fd.HISTORY_PATH)
    fd.quality.common_spread(latest["bonds"], old["records"], fd.build_bond_regime_notes)
    args = (etfs, latest["bonds"], markets, latest["southbound"])
    latest["overview"] = fd.compute_overview(*args)
    latest["anomalies"], latest["daily_facts"] = fd.build_anomalies_and_facts(*args, latest["temperatures"])
    meta["global_status"], meta["status_summary"], meta["degraded_modules"] = fd.compute_global_health(sources)
    history = fd.upsert_history(old, {}, {}, flows, rebuild_basket=True)
    history["updated_at"] = old["updated_at"]
    analytics = fd.load_json(fd.ANALYTICS_PATH)
    macro = fd.load_json(fd.MACRO_PATH)
    positioning = fd.load_json(fd.POSITIONING_PATH)
    fd.dashboard.build(latest, histories)
    if positioning is not None:
        positioning["regimes"] = fd.build_macro_regimes(macro, histories)
        positioning["resonance"] = fd.build_resonance_matrix(latest, macro, positioning.get("cot"))
    fd.quality.seal(latest, history, analytics)
    if macro is not None:
        fd.quality.stamp_macro(latest, macro)
    if positioning is not None:
        fd.quality.stamp_positioning(latest, positioning)
    fd.quality.check_snapshot(latest, history, analytics, macro=macro, positioning=positioning)
    fd.save_json(fd.ANALYTICS_PATH, analytics)
    fd.quality.stamp_histories(latest, histories)
    for sid, payload in histories.items():
        if payload:
            fd.save_json(fd.HIST_DIR / f"{sid}.json", payload)
    if macro is not None:
        fd.save_json(fd.MACRO_PATH, macro)
    if positioning is not None:
        fd.save_json(fd.POSITIONING_PATH, positioning)
    fd.save_json(fd.LATEST_PATH, latest)
    fd.save_json(fd.HISTORY_PATH, history)
    fd.save_bundle_js(latest, history, analytics, macro, positioning)
    print(meta["status_summary"], latest["batch_id"])


if __name__ == "__main__":
    fd.guarded_update(main)
