"""Failure and out-of-order checks for the packaged application. Run alongside browser_smoke.py."""
import argparse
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
        page.goto(url, wait_until="domcontentloaded")
        loc(".price-trace").first.wait_for()
        assert loc(".benchmarks tbody tr").count() == 4
        assert not loc("#side-panel-body").inner_html().strip()
        if not offline:
            assert page.evaluate("window.counts['000001.json']") == 1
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
        go("tab/etf")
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
        print("recovery, deep links, empty search, allocation", "offline" if offline else "online", errors, flush=True)
        assert not errors, errors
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
            check(browser, f"http://127.0.0.1:{server.server_port}/")
            if options.offline:
                check(browser, options.offline.resolve().as_uri(), True)
        finally:
            browser.close()
            server.shutdown()
