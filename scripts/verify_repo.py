#!/usr/bin/env python3
"""Repository-level verification: JS syntax, compliance, zero-CDN, data guard & local HTTP 200."""

import json
import re
import shutil
import subprocess
import sys
import threading
import urllib.request
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT / "docs"


def check_js_syntax() -> None:
    node = shutil.which("node")
    if not node:
        print("[SKIP] node not found; skipping JS syntax check.")
        return
    js_files = sorted((DOCS / "js").rglob("*.js")) + sorted((DOCS / "assets").rglob("*.js"))
    sw = DOCS / "sw.js"
    if sw.exists():
        js_files.append(sw)
    worker = ROOT / "worker" / "index.js"
    if worker.exists():
        js_files.append(worker)
    for jf in js_files:
        r = subprocess.run([node, "--check", str(jf)], capture_output=True, text=True)
        if r.returncode != 0:
            print(f"[FAIL] node --check {jf.relative_to(ROOT)}:\n{r.stderr}", file=sys.stderr)
            sys.exit(1)
    print(f"[OK] All {len(js_files)} JS files passed node --check.")


def check_compliance_and_cdn() -> None:
    forbidden_codes = ["006484", "007165", "007171", "270048", "519782", "003376", "007467", "006105"]
    forbidden_phrases = [
        "建议买入", "建议卖出", "强烈推荐", "抄底", "逃顶", "加仓", "减仓",
        "婴儿底", "钻石底", "地球顶", "好股票", "黄金阶段", "定投窗", "类国家队",
    ]
    emoji_re = re.compile(r"[\U0001F300-\U0001FAFF\U00002702-\U000027B0]")

    scan_files = [ROOT / "src" / "index.html", DOCS / "index.html", DOCS / "styles.css"] + sorted((DOCS / "js").rglob("*.js"))
    if (DOCS / "sw.js").exists():
        scan_files.append(DOCS / "sw.js")
    if (DOCS / "briefs").exists():
        scan_files.extend(sorted((DOCS / "briefs").glob("*.html")))
    errors = []
    for f in scan_files:
        txt = f.read_text(encoding="utf-8")
        # Only the channel verification form may name the distributor.
        if "支付宝" in txt and f != DOCS / "js" / "views" / "fundDesk.js":
            errors.append(f"{f.relative_to(ROOT)} contains a channel reference outside the fund desk")
        for bad in forbidden_codes + forbidden_phrases:
            if bad in txt:
                errors.append(f"{f.relative_to(ROOT)} contains forbidden term: {bad}")
        em = emoji_re.findall(txt)
        if em:
            errors.append(f"{f.relative_to(ROOT)} contains emojis: {em[:5]}")

    html_txt = (DOCS / "index.html").read_text(encoding="utf-8")
    if re.search(r"<(script|link)[^>]+(src|href)=[\"']https?://", html_txt, re.I):
        errors.append("docs/index.html contains external HTTP CDN script/link!")
    if '<script src="./data/bundle.js">' in html_txt:
        errors.append("docs/index.html must not synchronously load bundle.js (use lazy fallback in data.js).")

    if errors:
        for e in errors:
            print(f"[FAIL] {e}", file=sys.stderr)
        sys.exit(1)
    print("[OK] Compliance, zero-CDN, lazy-bundle & zero-emoji audit passed (0 violations).")


def check_data_guard() -> None:
    latest_path = DOCS / "data" / "latest.json"
    hist_path = DOCS / "data" / "history.json"
    if not latest_path.exists() or not hist_path.exists():
        print("[SKIP] data snapshots not present.")
        return
    d = json.loads(latest_path.read_text(encoding="utf-8"))
    h = json.loads(hist_path.read_text(encoding="utf-8"))
    assert d.get("schema_version") == 4 and h.get("schema_version") == 4, "schema_version != 4"
    assert not d["meta"]["is_demo_seed"] and not h["is_demo_seed"], "demo seed flag set"
    assert len(d.get("temperatures", {})) >= 2, "Expected >= 2 temp gauges"
    assert len(d.get("equity_bond_ratios", [])) >= 2, "Expected >= 2 eq/bond ratios"
    for item in d.get("global_markets", []):
        if item.get("volume_review"):
            assert item.get("volume_ratio") is None, "Unverified volume leaked into volume ratio"
    flows = d.get("cn_etfs", [])
    if flows and "valid_sessions" in flows[0]:
        broad = [e for e in flows if e.get("is_broad")]
        assert len({e["flow_as_of"] for e in flows}) == 1, "Mixed flow dates"
        total = d["overview"]["cn_etf_total_net_flow_yi"]
        if len(broad) != 8 or any(e["net_flow_yi"] is None for e in broad):
            assert total is None, "Incomplete basket cannot have a total"
        else:
            assert total == round(sum(e["net_flow_yi"] for e in broad), 2)
        for e in flows:
            for days in [1, 5, 10, 20, 60]:
                field = "net_flow_yi" if days == 1 else f"flow_{days}d_yi"
                assert (e[field] is not None) == (e["valid_sessions"] >= days), (e["code"], days)
    for e in d["cn_etfs"]:
        sh = e.get("shares_yi")
        if sh is not None:
            assert 0.01 <= sh <= 5000.0, f"Share out of bounds: {e['code']}={sh}"
        if e.get("shares_stale"):
            assert e.get("net_flow_yi") is None, f"Stale ETF {e['code']} leaked non-null net_flow_yi"
    analytics_path = DOCS / "data" / "analytics.json"
    analytics_info = ""
    if analytics_path.exists():
        a = json.loads(analytics_path.read_text(encoding="utf-8"))
        assert a.get("schema_version") == 4, "analytics.json schema_version != 4"
        assert isinstance(a.get("temperature_histories"), dict) and len(a["temperature_histories"]) >= 2, "Missing temperature_histories in analytics.json"
        assert isinstance(a.get("equity_bond_series"), dict) and len(a["equity_bond_series"]) >= 2, "Missing equity_bond_series in analytics.json"
        from reliability import check_snapshot
        check_snapshot(d, h, a)
        for sid in {x["id"] for x in d["cn_etfs"] + d["global_markets"]}:
            part = json.loads((DOCS / "data" / "history" / f"{sid}.json").read_text(encoding="utf-8"))
            assert part["batch_id"] == d["batch_id"], f"Missing current batch for {sid}"
        analytics_info = f" | analytics={analytics_path.stat().st_size / 1024:.1f}KB"
    macro_path = DOCS / "data" / "macro.json"
    macro_info = ""
    if macro_path.exists():
        m = json.loads(macro_path.read_text(encoding="utf-8"))
        assert m.get("schema_version") == 4, "macro.json schema_version != 4"
        assert m.get("batch_id") == d["batch_id"], "macro.json batch_id mismatch"
        assert isinstance(m.get("series"), dict) and isinstance(m.get("sources"), list), "Invalid macro.json structure"
        cov = m.get("coverage") or {}
        macro_info = f" | macro={macro_path.stat().st_size / 1024:.1f}KB({cov.get('ok', 0)}/{cov.get('total', 0)})"
    pos_path = DOCS / "data" / "positioning.json"
    pos_info = ""
    if pos_path.exists():
        p = json.loads(pos_path.read_text(encoding="utf-8"))
        assert p.get("schema_version") == 4, "positioning.json schema_version != 4"
        assert p.get("batch_id") == d["batch_id"], "positioning.json batch_id mismatch"
        assert isinstance(p.get("cot"), dict) and isinstance(p.get("regimes"), dict), "Invalid positioning.json structure"
        ccov = (p.get("cot") or {}).get("coverage") or {}
        pos_info = f" | cot={pos_path.stat().st_size / 1024:.1f}KB({ccov.get('ok', 0)}/{ccov.get('total', 0)})"
    sent_path = DOCS / "data" / "sentinel.json"
    sent_info = ""
    if sent_path.exists():
        sn = json.loads(sent_path.read_text(encoding="utf-8"))
        assert sn.get("schema_version") == 4, "sentinel.json schema_version != 4"
        assert sn.get("batch_id") == d["batch_id"], "sentinel.json batch_id mismatch"
        ssum = sn.get("summary") or {}
        sent_info = f" | sentinel={ssum.get('triggered_count', 0)}/{ssum.get('enabled_rules', 0)}"
    inst_path = DOCS / "data" / "institutions.json"
    inst_info = ""
    if inst_path.exists():
        ins = json.loads(inst_path.read_text(encoding="utf-8"))
        assert ins.get("schema_version") == 4, "institutions.json schema_version != 4"
        assert ins.get("batch_id") == d["batch_id"], "institutions.json batch_id mismatch"
        assert isinstance(ins.get("managers"), list), "Invalid institutions.json structure"
        icov = ins.get("coverage") or {}
        inst_info = f" | 13F={icov.get('ok', 0)}/{icov.get('total', 0)}"
    from engines.wealth import validate as check_wealth
    from engines import hypotheses, decision
    decision.validate(json.loads((DOCS / "data" / "decision.json").read_text(encoding="utf8")), d)
    research = json.loads((DOCS / "data" / "wealth.json").read_text(encoding="utf8"))
    check_wealth(research, d)
    hypotheses.validate(research["tracking"], research)
    from engines.review import calendar
    if research["review"]["entries"] != calendar(research["tracking"], research["generated_at"][:10]):
        raise ValueError("Inconsistent review schedule")
    from engines.data_trust import validate
    validate(json.loads((DOCS / "data" / "trust.json").read_text(encoding="utf8")), d)
    profile = json.loads((DOCS / "data" / "daily_stock.json").read_text(encoding="utf8"))
    assert profile["batch_id"] == d["batch_id"] and profile["day"] == d["meta"]["market_dates"]["CN"]
    discovery = json.loads((DOCS / "data" / "discovery.json").read_text(encoding="utf8"))
    from engines.discovery import validate as validate_discovery
    from engines import fund_compare
    validate_discovery(discovery, profile)
    daily_disc_path = DOCS / "data" / "discovery_daily.json"
    if daily_disc_path.exists():
        daily_disc = json.loads(daily_disc_path.read_text(encoding="utf8"))
        fund_compare.validate_daily(daily_disc, discovery)
    if profile.get("screen"):
        from engines.compound import validate as validate_screen
        validate_screen(profile)
    if profile["status"] == "ready":
        first = profile["issues"][0]
        assert first["day"] == first["prices"][-1][0] == profile["day"]
        assert first["period"] <= first["notice"] <= first["financials_as_of"] <= first["day"]
    else:
        assert all(i["day"] < profile["day"] for i in profile["issues"])
    library = profile.get("library") or {}
    if library:
        assert library["day"] == profile["day"]
        assert len({c["code"] for c in library["cards"]}) == len(library["cards"])
        for card in library["cards"]:
            years = [r["year"] for r in card["annual"]]
            assert years == list(range(years[0], years[0]+5))
            assert all(r.get("notice", "") <= library["day"] for r in card["annual"])
            events = (card.get("dividends") or {}).get("events", [])
            assert len({e["day"] for e in events}) == len(events)
            assert all(e["day"] <= library["day"] for e in events)
    log = profile.get("tracking", [])
    assert len({e["day"] for e in log}) == len(log) <= 250
    for e in log:
        assert e["day"] <= profile["day"]
        assert all(e["day"] < w["day"] <= profile["day"] for w in e["windows"].values())
    policy_path = DOCS / "data" / "policy_compass.json"
    if policy_path.exists():
        pc = json.loads(policy_path.read_text(encoding="utf-8"))
        assert isinstance(pc.get("tracks"), list) and len(pc["tracks"]) >= 4, "Invalid policy_compass.json tracks"
        assert isinstance(pc.get("policy_events"), list) and len(pc["policy_events"]) >= 4, "Invalid policy_compass.json events"
    long_dir = DOCS / "data" / "history_long"
    long_cnt = len(list(long_dir.glob("*.col.json"))) if long_dir.exists() else 0
    sym_count = len(list((DOCS / "data" / "history").glob("*.json"))) if (DOCS / "data" / "history").exists() else 0
    print(
        f"[OK] Data guard passed | status={d['meta']['global_status']} | "
        f"latest={latest_path.stat().st_size / 1024:.1f}KB{analytics_info}{macro_info}{pos_info}{sent_info}{inst_info} | "
        f"temps={list(d['temperatures'].keys())} | ratios={len(d['equity_bond_ratios'])} | "
        f"history={len(h['records'])}d | 5Y_files={sym_count} | 15Y_col={long_cnt}"
    )


def check_repo_configs() -> None:
    required = [
        ROOT / "worker" / "wrangler.toml",
        ROOT / ".editorconfig",
        ROOT / "jsconfig.json",
        ROOT / "config" / "custom_symbols.json",
        ROOT / "config" / "sentinel_rules.json",
        DOCS / "sw.js",
        DOCS / "manifest.json",
    ]
    missing = [str(p.relative_to(ROOT)) for p in required if not p.exists()]
    if missing:
        print(f"[FAIL] Missing required repo config files: {missing}", file=sys.stderr)
        sys.exit(1)
    json.loads((DOCS / "manifest.json").read_text(encoding="utf-8"))
    json.loads((ROOT / "jsconfig.json").read_text(encoding="utf-8"))
    json.loads((ROOT / "config" / "custom_symbols.json").read_text(encoding="utf-8"))
    json.loads((ROOT / "config" / "sentinel_rules.json").read_text(encoding="utf-8"))
    print(f"[OK] Repo config & PWA files verified ({len(required)} files).")


def check_http_serving() -> None:
    class QuietHandler(SimpleHTTPRequestHandler):
        def log_message(self, format, *args):
            pass

    handler = partial(QuietHandler, directory=str(DOCS))
    srv = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = srv.server_address[1]
    t = threading.Thread(target=srv.serve_forever, daemon=True)
    t.start()

    paths = ["/", "/styles.css", "/manifest.json", "/favicon.svg", "/sw.js", "/assets/app.css", "/assets/main.js"]
    paths.extend("/" + p.relative_to(DOCS).as_posix() for p in (DOCS / "assets").rglob("*.js") if p.name != "main.js")
    for jf in sorted((DOCS / "js").rglob("*.js")):
        paths.append("/" + jf.relative_to(DOCS).as_posix())
    for dp in ["/data/latest.json", "/data/analytics.json", "/data/history.json", "/data/macro.json", "/data/positioning.json", "/data/institutions.json", "/data/sentinel.json", "/data/audit_log.json", "/data/policy_compass.json", "/data/daily_stock.json", "/data/discovery.json", "/data/discovery_daily.json", "/data/trust.json", "/data/wealth.json", "/data/decision.json", "/data/history_long/manifest.json", "/data/bundle.js", "/briefs/index.json"]:
        if (DOCS / dp.lstrip("/")).exists():
            paths.append(dp)
    if (DOCS / "briefs").exists():
        for bf in sorted((DOCS / "briefs").glob("*.html")):
            paths.append("/" + bf.relative_to(DOCS).as_posix())

    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    try:
        for p in paths:
            with opener.open(f"http://127.0.0.1:{port}{p}", timeout=5) as resp:
                body = resp.read()
                assert resp.status == 200 and len(body) > 0, f"Bad response for {p}: {resp.status}"
        print(f"[OK] Local HTTP serving verified 200 OK for all {len(paths)} assets.")
    finally:
        srv.shutdown()
        srv.server_close()


if __name__ == "__main__":
    check_js_syntax()
    check_compliance_and_cdn()
    check_repo_configs()
    check_data_guard()
    check_http_serving()
