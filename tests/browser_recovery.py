"""Failure and out-of-order checks for the packaged application. Run alongside browser_smoke.py."""
import argparse
import csv
from pathlib import Path
from browser_smoke import SimpleHTTPRequestHandler, ThreadingHTTPServer, partial, sync_playwright, Thread


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def check(browser, url, offline=False):
    page = browser.new_page(viewport={"width": 1366, "height": 850}, service_workers="block")
    page.set_default_timeout(10000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.add_init_script("""
      localStorage.setItem('gfr_v3_disclaimer_ok','1');
      localStorage.setItem('gfr_v4_poll_ms','0');
      const original = window.fetch;
      const counts = {};
      window.counts = counts;
      window.fetch = async (input, opts) => {
        const key = String(input).split('?')[0].split('/').pop();
        counts[key] = (counts[key] || 0) + 1;
        if (key === 'SPY.json' && counts[key] === 1) {
          await new Promise(resolve => setTimeout(resolve, 600));
        }
        if (key === 'QQQ.json' && counts[key] === 1) return new Response('', {status:503});
        if (key === 'SPY.col.json') {
          if (counts[key] === 1) return new Response('', {status:503});
          await new Promise(resolve => setTimeout(resolve, 350));
        }
        return original(input, opts);
      };
    """)
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
    loc = page.locator
    def go(path):
        page.evaluate("s => {location.hash=s}", "#/" + path)
    try:
        page.goto(url+"#/tab/overview", wait_until="domcontentloaded")
        loc(".price-trace").first.wait_for()
        loc('#market-pulse a').first.click()
        loc(".benchmarks tbody tr").first.wait_for()
        assert loc(".benchmarks tbody tr").count() == 4
        loc('#section-shortcuts [data-section="quotes-focus"]').click()
        loc(".price-trace").first.wait_for()
        assert not loc("#side-panel-body").inner_html().strip()
        if not offline:
            # New batches include the six-month series. Old ones use one request.
            assert page.evaluate("window.counts['000001.json'] || 0") in (0,1)
            six_months = loc("#trend-canvas .price-trace").get_attribute("aria-label")
            loc('#trend-period [data-months="36"]').click()
            page.wait_for_function("""prev => {
              const label=document.querySelector('#trend-canvas .price-trace')?.getAttribute('aria-label');
              return label && label!==prev && window.counts['000001.json']===1;
            }""", arg=six_months)
            loc('#trend-period [data-months="6"]').click()
            assert loc("#trend-canvas .price-trace").get_attribute("aria-label") == six_months
        loc("#directory").click()
        loc("#all-sections input").fill("压力测试")
        loc("#all-sections [data-pin=decision-center]").click()
        loc("#all-sections input").fill("")
        assert loc("#all-sections section").first.locator("h3").inner_text() == "常用"
        loc("#all-sections [data-close]").click()
        loc('#section-shortcuts [data-section="sec-ov-norm"]').click()
        loc("#sec-ov-norm").scroll_into_view_if_needed()
        assert loc("#side-panel-body").inner_html().strip()
        loc("#chart-overview-norm svg, #chart-overview-norm canvas").first.wait_for()
        loc('#ov-norm-ranges [data-range="6M"]').click()
        for tab in ["etf", "bonds", "global", "overview"]:
            go("tab/" + tab)
            loc("#panel-" + tab + ".active").wait_for()
        assert loc("#ov-norm-ranges .active").get_attribute("data-range") == "6M"
        loc("#etf-search").evaluate("el=>{el.value='510300';el.dispatchEvent(new Event('input'))}")
        go("tab/etf?section=sec-etf-table")
        loc("#panel-etf.active").wait_for()
        assert loc("#etf-tbody tr[data-nav]").count() == 1
        go("tab/overview")
        loc("#panel-overview.active").wait_for()
        go("symbol/SPY")
        weekly = loc('#detail-gran-group [data-gran="1W"]')
        weekly.wait_for()
        if not offline:
            assert loc("#btn-detail-csv").is_disabled()
        weekly.click()
        page.wait_for_function("!document.querySelector('#btn-detail-csv').disabled")
        assert loc('#detail-gran-group .active').get_attribute("data-gran") == "1W"
        long_range = loc('#detail-range-group [data-range="15Y"]')
        long_range.click()
        if not offline:
            page.wait_for_function("window.counts['SPY.col.json'] === 1")
            page.wait_for_timeout(100)
            long_range.click()
            page.wait_for_function("window.counts['SPY.col.json'] === 2")
            loc('#detail-range-group [data-range="1Y"]').click()
            page.wait_for_timeout(550)
            assert loc('#detail-range-group .active').get_attribute("data-range") == "1Y"
            assert not loc("#foot-detail-kline").inner_text().startswith("长期历史")
            long_range.click()
        page.wait_for_function("document.querySelector('#foot-detail-kline').innerText.startsWith('长期历史')")
        note = loc("#foot-detail-kline").inner_text()
        loc('#detail-gran-group [data-gran="1M"]').click()
        assert note == loc("#foot-detail-kline").inner_text()
        print("weekly and long-range history", loc("#foot-detail-kline").inner_text()[:50], flush=True)
        go("symbol/%ZZ")
        page.wait_for_function("document.querySelector('#detail-name').innerText.includes('%ZZ')")
        assert not loc("#detail-price").inner_text()
        assert loc("#btn-detail-csv").is_disabled()
        assert loc("#detail-official-links a").count() == 0
        assert not loc("#detail-audit").inner_text()
        assert loc("#sec-detail-kline").is_hidden()
        go("tab/radar?sym=QQQ")
        if not offline:
            loc("#v12-retry").wait_for()
            assert "51/52" in loc("#v12-scan-progress").inner_text()
            loc("#v12-retry").click()
        page.wait_for_function("document.querySelector('#v12-scan-progress').innerText.includes('52/52')")
        if not offline:
            assert page.evaluate("window.counts['QQQ.json']") == 2
            assert page.evaluate("window.counts['SPY.json']") == 1
        assert loc("#v12-spotlight h3 .cell-code").inner_text() == "QQQ"
        assert page.evaluate("""() => performance.getEntriesByType('resource').filter(
          e => /\\/main\\.js$/.test(new URL(e.name).pathname)).length""") <= 1
        search = loc("#v12-radar-search")
        search.fill("SPY")
        assert loc("#v12-spotlight h3 .cell-code").inner_text() == "SPY"
        assert loc("#v12-radar-tbody [data-radar-sym]").count() == 1
        assert loc("#v12-radar-tbody .v12-row-selected").get_attribute("data-radar-sym") == "SPY"
        search.fill("zzz-nothing")
        assert not loc("#v12-spotlight h3").count()
        go("tab/radar?sym=VIX")
        page.wait_for_function("document.querySelector('#v12-spotlight h3 .cell-code')?.innerText==='VIX'")
        assert search.input_value() == ""
        go("tab/radar?sym=SPY")
        page.wait_for_function("document.querySelector('#v12-spotlight h3 .cell-code')?.innerText==='SPY'")
        field = loc("#v12-tranche-budget")
        field.fill("12")
        assert loc("#v12-tranche-tbody tr").count() == 0
        field.fill("10000.03")
        assert loc("#v12-tranche-tbody tr").count() == 3
        assert field.evaluate("el=>el.validity.valid")
        loc('[data-v12-preset="trend_pullback"]').click()
        assert loc("#v12-rule-vegas").evaluate("el=>el.validity.valid")
        if not offline:
            # A warm macro shell must show feedback while a new chapter is in flight.
            go("tab/macro")
            loc("#macro-intro").wait_for()
            held = []
            page.route("**/decisionView-*.js", lambda route: held.append(route))
            go("tab/macro?section=decision-center")
            loc("#decision-center .chapter-wait").wait_for()
            page.wait_for_timeout(400)
            assert held and loc("#chapter-progress").is_hidden()
            go("tab/macro?section=wealth-center")
            loc("#wealth-center").wait_for()
            held.pop().continue_()
            loc("#wealth-center[data-batch]").wait_for()
            assert loc("#decision-center").is_hidden()
            go("tab/macro?section=decision-center")
            loc("#decision-center .dc-chart").wait_for()
            assert not loc("#decision-center .chapter-wait").count()
            go("tab/overview")
            loc("#panel-overview.active").wait_for()
        print("recovery, deep links, empty search, allocation", "offline" if offline else "online", errors, flush=True)
        assert not errors, errors
    finally:
        page.close()


def check_quotes(browser, url):
    """Use a deterministic local JSONP response. No market-data service needed."""
    page = browser.new_page(viewport={"width": 1440, "height": 960}, service_workers="block")
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.add_init_script("""
      localStorage.setItem("gfr_v3_disclaimer_ok", "1");
      localStorage.setItem("gfr_v4_poll_ms", "0");
      Object.defineProperty(navigator,"clipboard",{value:{writeText:async url=>{window.copied=url}}});
    """)

    def respond(route):
        if route.request.url.startswith(url):
            return route.continue_()
        if route.request.url.startswith("https://qt.gtimg.cn/"):
            lines = []
            for code, price, prev, change in [
                ("sh000001", "3622", "3557.74", "1.81"),
                ("sh510300", "4.20", "3.978", "5.58"),
                ("sz159915", "2.10", "2.206", "-4.81")]:
                fields = [""] * 38
                fields[3], fields[4], fields[30], fields[32] = price, prev, "20991228094102", change
                lines.append('window.v_'+code+'="'+('~'.join(fields))+'";')
            return route.fulfill(content_type="application/javascript", body="\n".join(lines))
        route.abort()
    page.route("**/*", respond)
    page.set_default_timeout(10000)
    loc = page.locator

    def go(tab):
        page.evaluate("t=>location.hash='#/tab/'+t", tab)
        loc('#panel-'+tab.split('?')[0]+'.active').wait_for()

    try:
        page.goto(url+"#/tab/overview", wait_until="domcontentloaded")
        loc(".price-trace").first.wait_for()
        loc('[data-preview="510300"]').click()
        loc('.price-trace[aria-label^="510300"]').wait_for()
        loc('[data-market-id="000001"]').click()
        loc('.price-trace[aria-label^="000001"]').wait_for()
        page.wait_for_timeout(550)
        loc("#btn-refresh").click()
        page.wait_for_function("document.querySelector('[data-market-id=\"000001\"] .tile-values b').textContent==='3,622.00'")
        assert "09:41" in loc('[data-market-id="000001"] time').inner_text()
        go("etf?view=list")
        loc('#etf-table [data-sort="change_pct"]').click()
        assert loc("#etf-tbody [data-nav]").first.get_attribute("data-nav") == "510300"
        assert "+5.58%" in loc("#etf-tbody [data-nav]").first.inner_text()
        loc("#th-etf-win").click()
        loc('[data-win="flow_20d_yi"]').click()
        assert loc("#th-etf-win").get_attribute("aria-sort") == "descending"
        loc("#etf-search").fill("510300")
        assert loc("#etf-tbody [data-nav]").count() == 1
        loc("#etf-tbody [data-star]").click()
        loc('#etf-view-switch [data-view="cards"]').click()
        assert loc(".etf-flow-cell.current").first.inner_text().startswith("20日")
        loc('#etf-card-grid [data-share-sym]').first.click()
        assert page.evaluate("window.copied.endsWith('#/symbol/510300')")
        go("global")
        loc("#global-search").fill("SPY 02800.HK")
        assert loc("#global-tbody [data-nav]").count() == 2
        loc("#global-order").select_option("id")
        loc("#global-direction").click()
        visible = loc("#global-tbody [data-nav]").evaluate_all("rows => rows.map(r => r.dataset.nav)")
        with page.expect_download() as download:
            loc("#global-filtered").click()
        with download.value.path().open(encoding="utf-8-sig", newline="") as stream:
            rows = list(csv.DictReader(stream))
        assert [row["代码"] for row in rows] == visible
        assert all(row["报价时间与来源"] for row in rows)
        loc("#global-tbody a.cell-primary").first.click()
        loc('#detail-stepper [data-step="1"]').wait_for()
        assert loc("#detail-position").inner_text() == "1 / 2"
        loc('#detail-stepper [data-step="1"]').click()
        page.wait_for_function("id=>document.querySelector('#detail-sub').textContent.startsWith(id+' ·')", arg=visible[1])
        assert loc("#detail-position").inner_text() == "2 / 2"
        loc("#btn-detail-back").click()
        loc("#panel-global.active").wait_for()
        assert loc("#global-search").input_value() == "SPY 02800.HK"
        page.evaluate("location.hash='#/explore/NVDA'")
        loc("#btn-explorer-back").wait_for()
        loc("#btn-explorer-back").click()
        loc("#panel-global.active").wait_for()
        assert loc("#global-search").input_value() == "SPY 02800.HK"
        loc("#global-mode").click()
        assert "market-cards" in loc("#global-table-wrap").get_attribute("class")
        loc("#global-search").fill("sh510300")
        live = loc('#global-tbody [data-nav="510300"]').inner_text()
        assert "09:41" in live and "区间指标截至" in live
        loc("#global-search").fill("no-such-stock")
        assert loc("#global-filtered").is_disabled()
        loc("#global-reset").click()
        assert loc("#global-filtered").is_enabled()
        go("overview?temp=US")
        loc("#btn-share-temp").click()
        assert loc("#btn-share-temp").inner_text() == "已复制"
        assert page.evaluate("window.copied.endsWith('#/tab/overview?temp=US')")
        loc("#temp-drawer summary").click()
        loc("#chart-temp-history svg").wait_for()
        go("bonds?pair=CN_BROAD&mode=ratio")
        loc("#chart-eqbond svg").wait_for()
        loc("#btn-share-eqbond").click()
        assert page.evaluate("window.copied.endsWith('&mode=ratio')")
        page.keyboard.press("Control+k")
        loc("#cmd-input").fill("账单")
        loc("#cmd-input").evaluate("e=>e.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',isComposing:true,bubbles:true}))")
        assert loc("#cmd-input").is_visible()
        page.keyboard.press("Escape")
        assert not loc("#cmd-input").is_visible()
        assert not errors, errors
        print("Simulated quotes, live sorting, watchlist, links, IME and charts verified", flush=True)
    finally:
        page.close()


def check_institution_recovery(browser, base):
    """A deploy between loading the overview and an on-demand chart must not mix records."""
    page = browser.new_page(viewport={"width":390,"height":844}, service_workers="block")
    page.set_default_timeout(12000)
    page.add_init_script("localStorage.setItem('gfr_v3_disclaimer_ok','1');localStorage.setItem('gfr_v4_poll_ms','0')")
    blocked = True
    def simulate(route):
        if blocked:
            route.fulfill(status=200, json={"batch_id":"a-different-batch","managers":[]})
        else:
            route.continue_()
    page.route("**/institutions.json*",simulate)
    try:
        page.goto(base+"#/tab/macro?section=sec-v7-cot",wait_until="domcontentloaded")
        retry = page.locator("[data-retry-institutions]")
        retry.wait_for()
        assert not page.locator("#chart-v13-brk-cash svg").count()
        blocked = False
        retry.click()
        page.locator("#chart-v13-brk-cash svg").wait_for()
        assert not retry.count()
        assert page.locator("#v13-13f-tabs button").count() > 0
        print("Institution chart rejected a mismatched batch and recovered on retry",flush=True)
    finally:
        page.close()


if __name__ == "__main__":
    args = argparse.ArgumentParser()
    args.add_argument("--site", default="dist")
    args.add_argument("--channel", default="msedge")
    args.add_argument("--offline", type=Path)
    options = args.parse_args()
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=options.site)) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(channel=options.channel)
        try:
            base = f"http://127.0.0.1:{server.server_port}/"
            check(browser, base)
            check_quotes(browser, base)
            check_institution_recovery(browser, base)
            if options.offline:
                check(browser, options.offline.resolve().as_uri(), True)
        finally:
            browser.close()
            server.shutdown()
