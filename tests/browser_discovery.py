"""Desktop, mobile and offline checks for the discovery desk with isolated browser state."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright


def verify(browser, base, width, dest=None, private=False):
    ctx = browser.new_context(viewport={"width": width, "height": 920}, has_touch=width<700,
                              is_mobile=width<700, service_workers="block")
    page = ctx.new_page()
    page.set_default_timeout(18000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)[:180]))
    page.add_init_script("localStorage.setItem('gfr_v3_disclaimer_ok','1');localStorage.setItem('gfr_v4_poll_ms','0')")
    if base.startswith("file:"):
        page.route("https://**/*", lambda r: r.abort())
    page.goto(base+"#/tab/funds?section=fund-list", wait_until="domcontentloaded")
    loc = page.locator
    def check(name):
        page.wait_for_timeout(160)
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1"), (width,name)
        if dest and not private:
            page.screenshot(path=dest/f"{width}-{name}.png")
    def tab(name):
        loc(f'[data-section-dr="{name}"]').click()
    try:
        loc("[data-company-list]").wait_for()
        check("companies")
        select=loc("[data-choice]")
        assert loc("[data-answer] h3").count()==3
        if width<700 and loc(".dr-support").count():
            extra=loc(".dr-support").first
            extra.locator("summary").click()
            assert extra.locator("small").is_visible()
            extra.locator("summary").click()
        first=select.input_value()
        loc("[data-cycle]").click()
        assert first!=select.input_value()
        select.select_option(first)
        loc('[data-answer="'+first+'"]').wait_for()
        loc("[data-evidence]").click()
        loc('[data-stock="'+first+'"][open] .dr-expand').wait_for()
        loc("[data-filter-toggle]").click()
        if not private:
            loc("[data-only-open]").check()
            assert loc("[data-answer]").count()==0
            loc("[data-only-open]").uncheck()
        for key in ["quality","cheap","dividend"]:
            loc(f'[data-lens="{key}"]').click()
        check("rules")
        for key in ["quality","cheap","dividend"]:
            loc(f'[data-lens="{key}"]').click()
        loc("[data-filter-toggle]").click()
        search=loc("[data-company-search]")
        if loc('[data-answer] [data-path]').count():
            share=loc('[data-answer] [data-path]').first.get_attribute("data-path")
            search.fill(share)
            assert loc('[data-answer] [data-path]').count()==1
            assert loc('[data-path="'+share+'"]').count()==1
            check("via-fund")
        search.fill("300750")
        company=loc('[data-stock="300750"]')
        company.locator("summary").first.click()
        company.locator("[data-financial] .dr-expand").wait_for()
        check("details")
        if company.locator("[data-visit]").count():
            company.locator("[data-visit]").first.click()
            loc(".dr-fund[open]").wait_for()
            check("linked")
            loc(".dr-fund[open] details summary").first.click()
            loc(".dr-fund[open] [data-find-company]").first.click()
            loc(".dr-company[open]").wait_for()
        tab("funds")
        loc('[data-lens="all"]').click()
        assert loc(".dr-fund").count()==9
        if not private:
            loc('[data-share="013308"] > summary').click()
            loc('[data-share="013308"] [data-fund="sample:013308"]').click()
            assert loc(".fd-dialog [name=group]").input_value()=="hktech"
            loc(".fd-dialog [data-fund=cancel]").click()
        tab("map")
        assert loc("[data-work] article").count()==9
        loc('[data-work] [data-fund="journey:0:021550"]').click()
        assert loc('[data-fj-code]').input_value()=="021550"
        loc("[data-fj-close]").click()
        check("map")
        tab("future")
        check("future")
        tab("deposit")
        loc("[data-budget]").fill("250")
        loc("[data-target='0']").fill("24")
        assert "100%" in loc("[data-deposit]").inner_text()
        loc("[data-default]").click()
        assert "留待核对" in loc("[data-deposit]").inner_text()
        check("deposit")
        loc("[data-catalog]").click()
        loc('.fd-filters input[type=search]').fill("013308")
        assert loc(".fd-product").count()==1
        if private:
            page.evaluate("location.hash='#/tab/funds?section=fund-book'")
            loc("[data-held]").first.wait_for()
            assert loc("[data-held]").count()==20
        assert not errors, errors
        print("discovery OK",width,"local-only" if private else "public",flush=True)
    except Exception:
        print("errors",errors,flush=True)
        if not private:
            print(loc("#fund-list").inner_text()[:240],flush=True)
        raise
    finally:
        ctx.close()


if __name__=="__main__":
    with ThreadingHTTPServer(("127.0.0.1",0),partial(SimpleHTTPRequestHandler,directory="docs")) as server,sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        browser=pw.chromium.launch(channel="msedge",headless=True)
        for size in (390,320,1440):
            verify(browser,f"http://127.0.0.1:{server.server_port}/",size)
        browser.close()
        server.shutdown()
