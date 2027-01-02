"""Check both layouts against the deployed file structure, without live quotes."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import json
import sys
import time
from urllib.request import urlopen

from playwright.sync_api import sync_playwright


def check(browser, url, width, height):
    context = browser.new_context(viewport={"width": width, "height": height},
                                  service_workers="block")
    page = context.new_page()
    def chapter(anchor):
        btn = page.locator(f'#section-shortcuts [data-section="{anchor}"]')
        btn.click()
        page.locator(f'.tab-panel.active[data-section="{anchor}"]').wait_for()
        assert btn.get_attribute("aria-pressed") == "true"
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1"), anchor

    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("**/*", lambda route: route.continue_()
               if route.request.url.startswith(url) else route.abort())
    try:
        page.goto(url, wait_until="domcontentloaded")
        page.locator("#fund-book .fd-heading").first.wait_for(timeout=15000)
        assert not page.locator("#v5-brief .benchmarks").count()
        assert "场外基金与长期组合" in page.title(), "Old dashboard still served"
        assert page.locator('meta[name="gfr-version"]').get_attribute("content") == "30.1.0"
        assert "好公司研究库" in page.locator("#tab-company").text_content()
        consent = page.locator("#btn-accept-disclaimer")
        if consent.is_visible():
            consent.click()
        assert not page.locator("#fund-book .fd-row").count()
        # The home preload must point at the actual hero, including after art changes.
        hero = page.locator("#fund-book .fx-hero")
        assert hero.evaluate("""el => {
            const link=document.querySelector('link[rel=preload][as=image]');
            return link && getComputedStyle(el,"::before").backgroundImage.includes(link.href);
        }""")
        def fund_page(key):
            page.locator(f"#tab-fund-{key}" if width>768 else f'.mnav-btn[data-chapter="fund-{key}"]').click()
            page.locator(f"#fund-{key} .fd-card").first.wait_for()
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
        page.locator(".rd-examples > summary").click()
        guide = page.locator("#fund-book [data-guide]")
        guide.locator("[data-choice='2']").click()
        guide.locator("[name=incoming]").fill("200")
        assert "70 元" in guide.inner_text()
        guide.locator(".ctrl-btn").click()
        assert "方案已保存" in guide.inner_text()
        assert not page.evaluate("performance.getEntriesByType('resource').some(e=>/daily_stock\\.json|discovery\\.json/.test(e.name))")
        fund_page("list")
        page.locator("[data-company-list]").wait_for(timeout=16000)
        assert page.evaluate("performance.getEntriesByType('resource').some(e=>e.name.includes('discovery.json'))")
        assert page.locator(".fd-product").count() == 37
        assert page.locator("[data-strip] .fd-product").count() == 37
        assert page.locator("[data-strip]").evaluate("el=>el.scrollWidth>el.clientWidth")
        page.locator(".fd-filters input[type=search]").fill("QDII")
        assert page.locator(".fd-product").count() == 14
        page.locator(".fd-filters input[type=search]").fill("")
        page.locator(".fd-product button").first.click()
        page.locator(".fd-dialog [name=amount]").fill("10")
        page.locator(".fd-dialog [name=status]").select_option("open")
        page.locator(".fd-dialog .btn-primary").click()
        page.locator("#fund-list .fd-study summary").click()
        fee_card = page.locator("[data-ranked] .fc-item").filter(has_text="110020")
        fee_card.wait_for()
        assert "折后申购费" in fee_card.inner_text(), fee_card.inner_text()
        fund_page("plan")
        assert page.locator("#fund-plan [name=incoming]").input_value() == "200"
        page.locator("#fund-plan [data-guide-route=cn]").select_option("0")
        page.locator("#fund-plan [data-guide] .ctrl-btn").click()
        page.locator("#fund-plan .fd-study summary").click()
        page.locator("[data-fund=current]").click()
        page.locator("[name=topup]").fill("50")
        assert "暂留 50.00" in page.locator("[data-gap]").inner_text()
        page.locator("[name=route-cn]").select_option("0")
        assert "暂留 0.00" in page.locator("[data-gap]").inner_text()
        page.locator("[data-targets] .btn-primary").click()
        assert "已保存" in page.locator("[data-targets] [role=status]").inner_text()
        page.locator("[data-plan] [name=budget]").fill("100")
        page.locator("[data-plan] [data-pick]").select_option("0")
        page.locator("[data-plan] [name=weight]").fill("100")
        assert "暂留 0.00" in page.locator("[data-breakdown]").inner_text()
        page.locator("[data-plan] .btn-primary").click()
        page.locator("#rail-tools > summary" if width>768 else "#more-tabs").click()
        fund_page("impact")
        assert "相关持仓" in page.locator("#fund-impact").inner_text()
        page.locator("[data-fund=example]").click()
        assert "情景总额 9.50 元" in page.locator("[data-combined]").inner_text()
        page.locator("#fund-impact [data-shock]").fill("-10")
        assert "总额 9.00 元" in page.locator("#fund-impact output").inner_text()
        fund_page("book")
        assert "10.00" in page.locator(".fd-total").inner_text()
        fund_page("review")
        page.locator(".fd-tracking summary").click()
        for day, value in [("2022-01-01", "10"), ("2023-01-01", "11")]:
            page.locator("[data-events] [name=date]").fill(day)
            page.locator("[data-events] [name=eventAmount]").fill(value)
            page.locator("[data-events] .btn-primary").click()
        assert "10.00%" in page.locator(".fd-tracking").inner_text()
        page.locator("#rail-tools > summary" if width>768 else "#more-tabs").click()
        page.locator("#tab-overview" if width>768 else '.mnav-btn[data-tab="overview"]:not([data-chapter])').click()
        page.locator("#market-pulse a").first.wait_for(timeout=15000)
        # The chart, ticker and stylesheet must follow the same Studio entry points on Pages.
        page.locator('#trend-canvas .price-trace').wait_for(timeout=15000)
        assert page.locator('#quotes-focus .market-tile').count() == 4
        assert page.locator("#trend-period button").first.bounding_box()["height"] >= (34 if width <= 768 else 30)
        # The price convention may invert. Status and action colors must not.
        palette = """() => {
            const css = getComputedStyle(document.documentElement);
            return ["--up","--down","--st-ok","--st-err","--accent"].map(k => css.getPropertyValue(k).trim());
        }"""
        original = page.evaluate(palette)
        assert len(set(original[:2] + original[-1:])) == 3
        page.locator('[data-pop="preferences"]').click()
        page.locator("#btn-color-scheme").click()
        assert page.evaluate(palette) == original[1::-1] + original[2:]
        page.locator("#btn-color-scheme").click()
        page.keyboard.press("Escape")
        assert page.evaluate(palette) == original
        assert page.locator('style[data-studio="panels"]').count() == 0
        assert not page.locator("#sec-detail-kline, #sec-explorer-chart").count()
        page.locator("#directory").click()
        finder = page.locator("#all-sections")
        finder.locator("[data-scope]").first.wait_for()
        entries = finder.locator("[data-open]").evaluate_all("buttons=>buttons.map(b=>b.dataset.open)")
        assert len(entries) == len(set(entries)) == 47, entries
        assert {"fund-book","fund-plan","fund-list","fund-review","fund-impact"}.issubset(entries)
        finder.locator('[data-scope="好公司"]').click()
        assert finder.locator("[data-open]").count() == 5
        finder.locator("[data-pin=study-track]").click()
        finder.locator('[data-scope=""]').click()
        assert finder.locator("section").first.locator("[data-open=study-track]").is_visible()
        page.keyboard.press("Control+k")
        assert finder.locator("input").evaluate("e=>document.activeElement===e")
        assert not page.locator("#cmd-input").is_visible()
        finder.locator("input").fill("ＥＴＦ 净值")
        assert finder.locator("[data-open]").first.get_attribute("data-open") == "etf-coverage"
        finder.locator("[data-close]").click()
        assert page.locator('.ticker-item').count() == 0
        page.locator('.clock-trigger').click()
        assert page.locator('.ticker-item').count() > 0
        page.keyboard.press('Escape')
        page.locator('[data-market-id="HSI"]').click()
        page.locator('#trend-canvas .price-trace[aria-label^="HSI"]').wait_for(timeout=15000)
        page.locator('#trend-period [data-months="12"]').click()
        assert page.locator('#trend-period [aria-pressed="true"]').get_attribute("data-months") == "12"
        assert page.locator("#v5-heat [data-fav]").count() == 0
        assert not page.locator('style[data-studio="dailyStockView"]').count()
        if width<=768: page.locator("#more-tabs").click()
        daily = "#tab-company" if width > 768 else '.mnav-btn[data-chapter="daily-stock"]'
        page.locator(daily).click()
        page.locator("#daily-stock .ds-bar").wait_for(timeout=16000)
        if page.locator(".cp-idea").count():
            idea = page.locator(".cp-idea").first
            assert idea.locator(".cp-risk").is_visible()
            assert idea.locator(".cp-readings dd").count() == 4
            idea.locator(".cp-method summary").click()
            assert idea.locator(".cp-method[open] p").first.is_visible()
        assert page.locator('style[data-studio="dailyStockView"]').count() == 1
        assert not page.locator('style[data-studio="panels"]').count()
        page.locator("#directory").click()
        finder.locator("section").first.locator("[data-open=study-track]").click()
        page.locator('#daily-stock [data-study="track"][aria-pressed="true"]').wait_for()
        page.locator('#daily-stock [data-study="plan"]').first.click()
        page.locator("#daily-stock .cp-shock").first.wait_for()
        assert page.locator("#daily-stock .cp-shock").count() == 3
        page.locator('#daily-stock [data-study="daily"]').click()
        if page.locator("#daily-stock .ds-sheet").count():
            page.locator('#daily-stock button[data-span="20"]').click()
            assert "近 20 日" in page.locator("#daily-stock .ds-price").inner_text()
            assert page.locator("#daily-stock .ds-columns li").count() >= 2
            page.locator("#daily-stock summary").click()
            assert page.locator("#daily-stock details[open]").count()
        else:
            assert page.locator("#daily-stock [role=status]").count()
        library = page.locator("#daily-stock")
        library.locator('[data-study="cards"]').click()
        if library.locator("#cr-search").count():
            assert library.locator(".cr-earn tbody tr").count() == 5
            library.locator("#cr-search").fill("600519")
            assert "600519" in library.locator(".cr-head").inner_text()
            assert library.locator(".cr-peer").count() == 5
            assert "company=600519" in page.url
            library.locator("#cr-search").fill("missing000")
            assert library.locator(".cr-detail [role=status]").count()
        else:
            assert library.locator(".cr-content [role=status]").count()
        library.locator('[data-study="track"]').click()
        assert library.locator(".cr-log table").is_visible()
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
        library.locator('[data-study="daily"]').click()
        if width<=768: page.locator("#more-tabs").click()
        page.locator("#tab-overview" if width > 768 else '.mnav-btn[data-tab="overview"]:not([data-chapter])').click()
        page.locator("#market-pulse").wait_for()
        chapter("heat-area")
        period = page.locator('#v5-heat [data-span="20"]')
        period.click(timeout=5000)
        page.locator('#v5-heat [data-span="20"][aria-pressed="true"]').wait_for(timeout=5000)
        star = page.locator("#v5-heat [data-fav]").first
        before = star.get_attribute("aria-pressed")
        star.click(timeout=5000)
        assert star.get_attribute("aria-pressed") != before, "Watchlist unchanged"
        chapter("quotes-focus")
        chapter("heat-area")
        assert page.locator('#v5-heat [data-span="20"][aria-pressed="true"]').count() == 1
        assert page.locator("#v5-heat [data-fav]").first.get_attribute("aria-pressed") != before
        chapter("v5-brief")
        assert page.locator("#v5-brief").inner_text().strip(), "Empty brief"
        assert page.locator(".daily-moves summary").count() == 3
        for row in page.locator(".daily-moves details").all():
            row.locator("summary").click()
            assert row.locator(".move-proof a").first.is_visible()
            row.locator("summary").click()
        page.evaluate("location.hash='#/tab/etf?flow=1'")
        page.locator(".fund-counts").wait_for()
        assert page.locator(".fund-counts b").count() == 3
        assert page.locator(".v5-rot-row[data-sector]").count() == 6
        page.locator(".coverage-list summary").click()
        assert page.locator(".coverage-list [data-fund]").count() == 17
        chapter("sec-etf-chart")
        assert page.locator("#flow-coverage details").count() == 6
        # A fixed desktop viewBox made mobile axis labels smaller than 4px.
        flow = page.locator("#chart-etf-flow svg, #chart-etf-flow .chart-empty").first
        flow.wait_for()
        if flow.locator("text").count():
            assert flow.evaluate("""svg => {
                const scale = svg.getBoundingClientRect().width / svg.viewBox.baseVal.width;
                return [...svg.querySelectorAll('text')].every(t =>
                    parseFloat(getComputedStyle(t).fontSize) * scale >= 11);
            }"""), "Unreadable flow chart labels"
        chapter("sec-etf-table")
        if width<=600:
            assert page.locator("#etf-card-grid [data-nav]").count()==17
            page.locator('#etf-view-switch [data-view="list"]').click()
        assert page.locator("#etf-tbody tr[data-nav]").count() == 17
        assert page.evaluate("document.documentElement.scrollWidth-innerWidth") <= 1
        page.evaluate("location.hash='#/tab/overview'")
        page.locator("#panel-overview.active").wait_for()
        # Verify V12.0 Rule-Based Setup, Price-Level & 5Y Evidence Radar
        if width > 768:
            if not page.locator("#rail-tools[open]").count(): page.locator("#rail-tools > summary").click()
            page.locator("#tab-radar").click(timeout=5000)
        else:
            assert page.locator(".mobile-nav .mnav-btn:visible").count() == 4
            page.locator("#more-tabs").click()
            assert page.locator(".mobile-nav .mnav-btn:visible").count() == 16
            page.locator('.mnav-btn[data-tab="radar"]').click(timeout=5000)
        page.locator("#v12-radar-tbody tr").first.wait_for(timeout=8000)
        page.locator("#v12-spotlight .v12-ladder-svg").wait_for(timeout=8000)
        assert page.locator("#v12-radar-tbody tr").count() >= 15, "V12 Radar scan rows missing"
        assert page.locator("#v12-spotlight .v12-ladder-svg").count() == 1, "V12 Price Ladder SVG missing"
        assert page.locator("#v12-spotlight .v19-rv-card").count() == 1, "V19.1 Regime Validity card missing in V12 Radar"
        assert page.locator('style[data-studio="panels"]').count() == 1
        assert page.locator('.v12-preset-grid').evaluate("el=>getComputedStyle(el).display") == "grid"
        radar_overflow = page.evaluate("document.documentElement.scrollWidth - innerWidth")
        assert radar_overflow <= 1, f"Radar tab horizontal overflow: {radar_overflow}px at {width}px"
        # Verify V6.0 + V7.0 Macro Liquidity, CFTC COT & Macro Regime Time Machine
        if width <= 768:
            page.locator("#more-tabs").click(timeout=5000)
        macro_btn = page.locator("#tab-macro") if width > 768 else page.locator('.mnav-btn[data-tab="macro"]')
        macro_btn.click(timeout=5000)
        page.locator("#macro-kpi-grid .macro-kpi-card").first.wait_for(timeout=8000)
        assert page.locator("#macro-kpi-grid .macro-kpi-card").count() >= 4, "Macro KPI cards missing"
        chapter("decision-center")
        decision = page.locator("#decision-center")
        decision.locator("button[data-tab=stress]").wait_for(timeout=12000)
        decision.locator("button[data-tab=stress]").click()
        assert decision.locator("[data-weight]").count() == 5
        decision.locator("[data-field=budget]").fill("2")
        assert "已触发" in decision.locator("#dc-out").inner_text()
        assert "超出" in decision.locator(".dc-budget").inner_text()
        for key in ("rates", "inflation", "risk"):
            option = decision.locator(f"[data-case={key}]")
            shown = option.locator("b").inner_text()
            option.click()
            assert decision.locator("#dc-out strong b").first.inner_text() == shown
        decision.locator("button[data-tab=alerts]").click()
        assert decision.locator(".dc-alert").count() == 10
        for asset in ("SPY", "GLD"):
            decision.locator("[data-field=asset]").select_option(asset)
            decision.locator("[data-act=watch]").click()
        assert decision.locator("[data-rule]").count() == 2
        decision.locator("[data-rule='1']").click()
        decision.locator("[data-act=clear]").click()
        assert "GLD" in decision.locator("[data-rule]").inner_text()
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
        chapter("wealth-center")
        wealth = page.locator("#wealth-center")
        wealth.locator(".wm-map").wait_for(timeout=12000)
        assert wealth.locator(":scope > .wm-choices button[data-tab]").count() == 6
        wealth.locator(':scope > .wm-choices [data-tab="0"]').click()
        assert wealth.locator("[data-param]").count() == 6
        wealth.locator('[data-years="20"]').click()
        assert wealth.locator("#wm-outcome tbody tr").count() == 20
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
        chapter("hypothesis-center")
        research = page.locator("#hypothesis-center")
        research.locator(".hy-hero").wait_for(timeout=12000)
        assert research.locator("button[data-rule]").count() == 6
        research.locator('[data-rule="ai"]').click()
        assert research.locator(".hy-progress span").count() == 4
        research.locator('[data-mode="calendar"]').click()
        assert research.locator("button[data-open]").count() == 6
        research.locator('[data-open="tic"]').click()
        assert research.locator('[data-rule="tic"]').get_attribute("aria-pressed") == "true"
        research.locator('[data-mode="mine"]').click()
        assert research.locator("[data-backup]").count() == 1
        assert research.locator('select[name="asset"] option').count() == 8
        assert research.get_attribute("data-batch") == wealth.get_attribute("data-batch")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
        chapter("sec-v19-policy-compass")
        page.locator("#v19-pc-matrix svg").wait_for(timeout=8000)
        assert page.locator("#v19-pc-matrix svg").count() == 1, "V19.2 Policy Compass quadrant SVG missing"
        assert page.locator("#v19-pc-tracks .v19-pc-track").count() == 6, "V19.2 6 industry tracks missing"
        assert page.locator("#v19-pc-diff-list .v19-pc-diff-item").count() >= 6, "V19.2 Policy Diff items missing"
        page.locator("#v19-pc-tracks .v19-pc-track").nth(1).click(timeout=5000)
        page.locator("#policy-notes summary").click()
        page.locator('[data-pc-region="US"]').click(timeout=5000)
        page.locator('[data-pc-region="ALL"]').click(timeout=5000)
        assert page.locator("#chart-macro-us-liq svg").count() == 1, "US Net Liquidity SVG missing"
        assert page.locator("#chart-macro-real-yield svg").count() == 1, "US Real Yield SVG missing"
        assert page.locator("#chart-macro-cn-reserves svg").count() == 1, "CN Reserves SVG missing"
        chapter("sec-v7-cot")
        page.locator("#v7-cot-grid .cot-card").first.wait_for(timeout=8000)
        assert page.locator("#v7-cot-grid .cot-card").count() == 8, "CFTC COT cards missing"
        assert page.locator("#chart-v7-cot svg").count() == 1, "CFTC COT SVG missing"
        assert page.locator("#chart-v7-regime svg").count() == 1, "Macro Regime SVG missing"
        page.locator('[data-cot-id="UST10Y"]').click(timeout=5000)
        chapter("sec-v7-resonance")
        page.locator('[data-regime-mkt="cn"]').click(timeout=5000)
        assert page.locator("#v7-regime-table tbody tr").count() >= 4, "CN Regime table missing"
        chapter("macro-intro")
        page.locator('[data-macro-liq-ov="COMPONENTS"]').click(timeout=5000)
        page.locator('[data-macro-cn="lpr"]').click(timeout=5000)
        chapter("sec-v13-qdii")
        page.locator("#v13-qdii-body tbody tr").first.wait_for(timeout=8000)
        assert page.locator("#v13-qdii-body tbody tr").count() >= 4, "V13 QDII monitor rows missing"
        chapter("sec-v7-cot")
        page.locator("#chart-v13-brk-cash svg").wait_for(timeout=8000)
        page.locator("#v13-13f-tabs button").first.wait_for(timeout=8000)
        assert page.locator("#chart-v13-brk-cash svg").count() == 1, "V13 Berkshire XBRL SVG missing"
        assert page.locator("#v13-13f-tabs button").count() >= 3, "V13 SEC 13F manager tabs missing"
        macro_overflow = page.evaluate("document.documentElement.scrollWidth - innerWidth")
        assert macro_overflow <= 1, f"Macro tab horizontal overflow: {macro_overflow}px at {width}px"
        # Verify V15.0 15Y Strategy Studio & Anti-Overfit Lab + V8.0 Research Quant Lab
        if width <= 768:
            page.locator("#more-tabs").click(timeout=5000)
        res_btn = page.locator("#tab-research") if width > 768 else page.locator('.mnav-btn[data-tab="research"]')
        res_btn.click(timeout=5000)
        page.locator("#v15-equity-host svg").wait_for(timeout=10000)
        page.locator("#v15-plateau-host svg").wait_for(timeout=8000)
        page.locator("#v15-wf-host tbody tr").first.wait_for(timeout=8000)
        assert page.locator("#v15-equity-host svg").count() == 1, "V15 Equity Compare SVG missing"
        assert page.locator("#v15-plateau-host svg").count() == 1, "V15 2D Plateau Heatmap SVG missing"
        assert page.locator("#v15-regime-host .v19-rv-card").count() == 1, "V19.1 Regime Validity card missing in V15 Strategy Lab"
        assert page.locator("#v15-wf-host tbody tr").count() >= 1, "V15 Walk-Forward OOS rows missing"
        page.locator("#strategy-settings summary").click()
        page.locator("#strategy-settings input").first.wait_for()
        page.locator("#btn-v15-export-sentinel").click(timeout=5000)
        page.locator("#v15-sentinel-export-box").wait_for(state="visible", timeout=5000)
        assert "rules" in page.locator("#v15-sentinel-export-box").inner_text(), "V15 Sentinel export JSON missing"
        chapter("sec-compare")
        page.locator("#v8-quad-grid .quad-pane svg").nth(3).wait_for(timeout=8000)
        assert page.locator("#v8-quad-grid .quad-pane svg").count() == 4, "2x2 Quad panes missing"
        chapter("sec-v8-risk")
        page.locator("#chart-v8-risk svg").wait_for(timeout=8000)
        assert page.locator("#chart-v8-bond-conv svg").count() == 1, "Bond Convexity SVG missing"
        assert page.locator("#chart-v8-mc svg").count() == 1, "Monte Carlo Fan SVG missing"
        assert page.locator("#v8-crisis-tbody tr").count() == 5, "Crisis Replay rows missing"
        res_overflow = page.evaluate("document.documentElement.scrollWidth - innerWidth")
        assert res_overflow <= 1, f"Research tab horizontal overflow: {res_overflow}px at {width}px"
        # Verify V14.0 Payday Execution Router + V16.0 Macro Shock War Room + V9.0 Private Wealth OS
        if width<=768: page.locator("#more-tabs").click()
        calc_btn = page.locator("#tab-calc") if width > 768 else page.locator('.mnav-btn[data-tab="calc"]')
        calc_btn.click(timeout=5000)
        page.locator("#pf-kpis.pf-empty").wait_for(timeout=10000)
        assert not page.locator("#pf-manage").is_visible()
        page.locator("#pf-inp-name").fill("模拟持仓")
        page.locator("#pf-inp-shares").fill("100")
        page.locator("#pf-inp-cost").fill("10")
        page.locator("#pf-inp-manual").fill("11")
        page.locator("#pf-add-form button[type=submit]").click()
        assert "1,100.00" in page.locator("#pf-kpis").inner_text()
        assert page.locator("#pf-add-form").is_hidden()
        if width <= 760:
            assert page.locator(".pf-inline-px").is_hidden()
            assert page.locator("#pf-holdings").evaluate("el=>el.scrollWidth<=el.clientWidth+1")
            page.locator(".pf-more").click()
        page.locator(".pf-inline-px").fill("12")
        page.locator(".pf-inline-px").press("Tab")
        assert "1,200.00" in page.locator("#pf-kpis").inner_text()
        page.locator("[data-del-pf]").click()
        assert page.locator("#pf-add-form").is_visible()
        chapter("sec-calc-main")
        page.locator("#v14-payday-tbody tr").first.wait_for(timeout=8000)
        assert page.locator("#v14-payday-tbody tr").count() == 6, "V14 Payday sleeve rows missing"
        assert page.locator("#v14-drift-svg-host svg").count() == 1, "V14 Drift compare SVG missing"
        page.locator("#v19-rb-svg-host svg").wait_for(timeout=8000)
        assert page.locator("#v19-rb-svg-host svg").count() == 1, "V19.4 Black-Litterman compare SVG missing"
        assert page.locator("#v19-rb-tbody tr").count() >= 5, "V19.4 Rebalance sleeve rows missing"
        assert page.locator("#v19-rb-stress-host tbody tr").count() == 4, "V19.4 V16 stress compare rows missing"
        page.locator('[data-v19-rb-cap="15"]').click(timeout=5000)
        assert "±15%" in page.locator("#v19-rb-badge").inner_text(), "V19.4 cap switch did not update badge"
        page.locator('[data-v19-rb-cap="10"]').click(timeout=5000)
        chapter("sec-v9-ips")
        page.locator("#v16-war-svg-host svg").wait_for(timeout=8000)
        assert page.locator("#v16-war-svg-host svg").count() == 1, "V16 Macro War Room waterfall SVG missing"
        assert page.locator("#v16-war-tbody tr").count() >= 4, "V16 Macro War Room rows missing"
        page.locator('[data-v16-scen="cn_easing"]').click(timeout=5000)
        assert "+" in page.locator("#v16-kpi-delta").inner_text(), "V16 cn_easing scenario did not update KPI"
        chapter("sec-v9-fifo")
        page.locator("#btn-v9-demo:not([disabled])").wait_for(timeout=5000)
        page.locator("#btn-v9-demo").click(timeout=5000)
        page.locator("#v9-lots-tbody tr").nth(5).wait_for(timeout=6000)
        assert "使用交易账本" in page.locator("#v16-war-source-badge").inner_text(), "V16 War Room did not sync with FIFO demo ledger"
        assert page.locator("#v9-lots-tbody tr").count() == 6, "V9 FIFO demo lots missing"
        assert "再等 2 天" in page.locator("#v9-wd-output").inner_text(), "V9 FIFO waiting savings missing"
        assert page.locator("#v9-xray-cat svg").count() == 1, "V9 Category X-Ray SVG missing"
        assert page.locator("#v9-ips-list .v9-ips-row").count() == 5, "V9 IPS guardrail rows missing"
        chapter("sec-calc-main")
        page.locator("#btn-v14-commit").click(timeout=5000)
        chapter("sec-v9-fifo")
        page.locator("#v9-lots-tbody tr").nth(6).wait_for(timeout=6000)
        chapter("sec-v9-journal")
        page.locator("#v9-journal-list .v9-journal-card").first.wait_for(timeout=5000)
        assert page.locator("#v9-lots-tbody tr").count() > 6, "V14 1-click commit did not append FIFO lots"
        assert page.locator("#v9-journal-list .v9-journal-card").count() >= 1, "V14 1-click commit did not seal journal"
        page.locator("#v9-jrn-title").fill("Smoke 复盘测试")
        page.locator('#v9-journal-form button[type="submit"]').click(timeout=5000)
        page.locator("#v9-journal-list .v9-journal-card").nth(1).wait_for(timeout=5000)
        assert page.locator("#v9-journal-list .v9-journal-card").count() >= 2, "V9 sealed journal card missing"
        # Verify V17.0 Lifecycle SWR Monte Carlo + Zero-Upload Statement Adapter & Dedupe
        chapter("sec-v17-life-planner")
        page.locator("#v17-life-fan-host svg").wait_for(timeout=8000)
        page.locator("#v17-swr-bar-host svg").wait_for(timeout=8000)
        assert page.locator("#v17-life-fan-host svg").count() == 1, "V17 Lifecycle Fan SVG missing"
        assert page.locator("#v17-swr-bar-host svg").count() == 1, "V17 SWR Bar SVG missing"
        lots_before_stmt = page.locator("#v9-lots-tbody tr").count()
        chapter("sec-v9-fifo")
        page.locator("#btn-v17-stmt-sample").click(timeout=5000)
        page.locator("#v17-stmt-preview tbody tr").nth(4).wait_for(timeout=5000)
        page.locator("#btn-v17-stmt-commit").click(timeout=5000)
        assert page.locator("#v9-lots-tbody tr").count() == lots_before_stmt + 5, "V17 statement import did not append 5 lots"
        assert "已过滤重复 5" in page.locator("#v17-stmt-preview").inner_text(), "V17 statement dedupe guard missing"
        calc_overflow = page.evaluate("document.documentElement.scrollWidth - innerWidth")
        assert calc_overflow <= 1, f"Calc/Wealth OS tab horizontal overflow: {calc_overflow}px at {width}px"
        # Verify V10.0 Active Sentinel, Weekly IC Brief Archive & Verifiable Copilot
        if width <= 768:
            page.locator("#more-tabs").click(timeout=5000)
        if width > 768 and not page.locator("#rail-tools[open]").count():
            page.locator("#rail-tools > summary").click()
        sent_btn = page.locator("#tab-sentinel") if width > 768 else page.locator('.mnav-btn[data-tab="sentinel"]')
        sent_btn.click(timeout=5000)
        page.locator("#v10-sentinel-tbody tr").first.wait_for(timeout=8000)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1"), "Alerts viewport overflow"
        if width <= 768:
            assert page.locator("#v10-sentinel-tbody").evaluate("el=>el.scrollWidth <= el.closest('.table-scroll').clientWidth+1")
        chapter("sec-v10-briefs")
        page.locator("#v10-briefs-list .v10-brief-card").first.wait_for(timeout=8000)
        assert page.locator("#v10-sentinel-tbody tr").count() >= 6, "V10 Sentinel rows missing"
        assert page.locator("#v10-briefs-list .v10-brief-card").count() >= 1, "V10 Weekly IC Brief card missing"
        chapter("sec-v19-book-lenses")
        page.locator("#v19-bl-body .v19-bl-card").nth(3).wait_for(timeout=6000)
        assert page.locator("#v19-bl-body .v19-bl-card").count() == 4, "V19.3 4 Classic Book Lenses missing"
        assert page.locator("#v19-bl-body svg.v19-bl-pendulum").count() == 1, "V19.3 Marks Pendulum SVG missing"
        page.locator('[data-bl-debate="dalio_debt"]').click(timeout=5000)
        page.locator("#v10-copilot-output .v18-ic-seat").nth(2).wait_for(timeout=5000)
        assert "名著周期框架实盘对照" in page.locator("#v10-copilot-output").inner_text(), "V19.3 Book Lens citation missing in IC debate"
        assert "已匹配" in page.locator("#v10-copilot-audit").inner_text(), "V19.3 IC debate citation audit failed"
        page.locator('[data-v10-mode="devils_advocate"]').click(timeout=5000)
        assert "魔鬼代言人" in page.locator("#v10-copilot-output").inner_text(), "V10 Copilot devils_advocate missing"
        assert "已匹配" in page.locator("#v10-copilot-audit").inner_text(), "V10 Copilot citation audit missing"
        page.locator('[data-v10-mode="ic_debate"]').click(timeout=5000)
        page.locator("#v10-copilot-output .v18-ic-seat").nth(2).wait_for(timeout=5000)
        assert page.locator("#v10-copilot-output .v18-ic-seat").count() == 3, "V18 3-seat IC debate cards missing"
        assert "已匹配" in page.locator("#v10-copilot-audit").inner_text(), "V18 IC debate citation audit failed"
        sent_overflow = page.evaluate("document.documentElement.scrollWidth - innerWidth")
        assert sent_overflow <= 1, f"Sentinel tab horizontal overflow: {sent_overflow}px at {width}px"
        # Verify V7.0 Ctrl+K Ad-hoc Explorer entry
        ref = page.locator('#v10-copilot-output [data-cite]:enabled').first
        ref.click()
        assert page.locator('#answer-sources[open] .answer-fact:focus').count() == 1
        page.locator("#btn-open-cmd").click(timeout=5000)
        page.locator("#cmd-input").fill("NVDA")
        assert page.locator(".cmd-item-explore").is_visible(), "Ad-hoc Explorer entry missing in Cmd+K"
        page.keyboard.press("Escape")
        page.locator("#cmd-modal.hidden").wait_for(state="attached", timeout=3000)
        # Verify modularized Symbol Detail (#/symbol/512480): no stale tab highlight, contextual subnav & K-line
        page.evaluate('window.location.hash = "#/symbol/512480"')
        page.locator("#symbol-detail-view:not(.hidden)").wait_for(timeout=6000)
        page.locator("#chart-detail-kline canvas, #chart-detail-kline svg").first.wait_for(timeout=8000)
        page.locator("#detail-period-returns .period-cell").first.wait_for(timeout=6000)
        assert page.locator('.tab-btn[role="tab"].active').count() == 0, "Stale main tab remained active on #/symbol/512480"
        assert page.locator(".mnav-btn.active").count() == 0, "Stale mobile tab remained active on #/symbol/512480"
        detail_subnav = page.locator("#subnav-inner").text_content() or ""
        assert "核心报价与指标" in detail_subnav and "阶段涨跌收益" in detail_subnav, f"Detail contextual subnav missing: {detail_subnav}"
        if width > 768:
            assert page.locator("#subnav-inner .subnav-pill").count() == 5, "Detail subnav pill count mismatch"
        detail_overflow = page.evaluate("document.documentElement.scrollWidth - innerWidth")
        assert detail_overflow <= 1, f"Symbol detail horizontal overflow: {detail_overflow}px at {width}px"
        # Verify Ad-hoc Explorer (#/explore/NVDA): no stale tab highlight, contextual subnav & theme toggle
        page.evaluate('window.location.hash = "#/explore/NVDA"')
        page.locator("#explorer-view:not(.hidden)").wait_for(timeout=6000)
        assert page.locator('.tab-btn[role="tab"].active').count() == 0, "Stale main tab remained active on #/explore/NVDA"
        exp_subnav = page.locator("#subnav-inner").text_content() or ""
        assert "即时行情概览" in exp_subnav and "纳入永久跟踪" in exp_subnav, f"Explorer contextual subnav missing: {exp_subnav}"
        page.locator("#btn-theme").click(timeout=5000)
        page.locator("#btn-theme").click(timeout=5000)
        exp_overflow = page.evaluate("document.documentElement.scrollWidth - innerWidth")
        assert exp_overflow <= 1, f"Explorer view horizontal overflow: {exp_overflow}px at {width}px"
        page.evaluate('window.location.hash = "#/tab/overview"')
        page.locator("#panel-overview.active").wait_for(timeout=6000)
        page.locator("#global-status-pill").click()
        page.locator(".qa-close-dates a").first.wait_for(timeout=6000)
        assert page.locator(".qa-close-dates a").count() == 4
        assert "双源收盘一致" in page.locator(".qa-grid").inner_text()
        assert "可计算申赎" in page.locator(".qa-coverage").inner_text()
        overflow = page.evaluate("document.documentElement.scrollWidth - innerWidth")
        assert overflow <= 1, f"Horizontal overflow: {overflow}px at {width}px"
        assert page.locator(".topbar-controls").evaluate("el => el.scrollWidth <= el.clientWidth + 1")
        assert not errors, errors
        print(f"Verified {width}x{height}: brief, heatmap, macro+COT+regime, V8 quant lab, V9 wealth OS, V10 sentinel+copilot, Cmd+K")
    finally:
        if errors:
            print("Browser errors:", errors)
        context.close()


def check_pages():
    url = "https://135-github.github.io/global-flow-radar/"
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome", headless=True)
        try:
            for attempt in range(12):
                try:
                    with urlopen(url + "data/latest.json?t=" + str(time.time_ns()), timeout=10) as r:
                        data = json.load(r)
                    if not data.get("dashboard") or not data.get("batch_id"):
                        raise ValueError("V5 dashboard is not published yet")
                    for size in [(1440, 900), (1224, 784), (390, 844)]:
                        check(browser, url, *size)
                    print("Pages verified", url, data["batch_id"], data["meta"]["generated_at"])
                    return
                except Exception as exc:
                    if attempt == 11:
                        raise
                    print("Waiting for Pages:", str(exc)[:160], flush=True)
                    time.sleep(15)
        finally:
            browser.close()


if __name__ == "__main__" and "--pages" in sys.argv:
    check_pages()
elif __name__ == "__main__":
    root = Path(__file__).resolve().parents[1] / "docs"
    handler = partial(SimpleHTTPRequestHandler, directory=str(root))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        from browser_workspace import check_workspace
        from browser_journey import check_journey
        from browser_shelf import check_shelf, check_updates, check_storage
        from browser_import import check_import, check_recovery
        from browser_discovery import verify as check_discovery
        from browser_compound import check_compound
        browser = pw.chromium.launch(channel="chrome", headless=True)
        try:
            check_journey(browser, f"http://127.0.0.1:{server.server_port}/", 320)
            check_import(browser, f"http://127.0.0.1:{server.server_port}/")
            check_recovery(browser, f"http://127.0.0.1:{server.server_port}/")
            check_storage(browser, f"http://127.0.0.1:{server.server_port}/")
            check_updates(browser, f"http://127.0.0.1:{server.server_port}/")
            check_shelf(browser, f"http://127.0.0.1:{server.server_port}/", 390)
            check_workspace(browser, f"http://127.0.0.1:{server.server_port}/", 390)
            check_discovery(browser, f"http://127.0.0.1:{server.server_port}/", 390)
            check_compound(browser, f"http://127.0.0.1:{server.server_port}/", 390)
            for size in [(1440, 900), (1224, 784), (390, 844)]:
                check(browser, f"http://127.0.0.1:{server.server_port}/", *size)
        finally:
            browser.close()
            server.shutdown()
