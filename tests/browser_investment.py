"""Exercise contribution, holdings, valuation and daily eligibility in a fresh profile."""
from pathlib import Path
from playwright.sync_api import sync_playwright


def check_investment(browser, base, width, dest=None):
    ctx = browser.new_context(viewport={"width": width, "height": 884}, has_touch=width<700,
                              is_mobile=width<700, service_workers="block")
    p=ctx.new_page()
    p.set_default_timeout(18000)
    loc=p.locator
    issues=[]
    p.on("pageerror",lambda exc:issues.append(str(exc)[:130]))
    p.add_init_script("localStorage.setItem('gfr_v3_disclaimer_ok','1');localStorage.setItem('gfr_v4_poll_ms','0')")
    if base.startswith("file:"):
        p.route("https://**/*", lambda route:route.abort())
    try:
        p.goto(base+"#/tab/funds?section=fund-book",wait_until="domcontentloaded")
        start=loc("#fund-book [data-fund=check]")
        start.click()
        dialog=loc("dialog.ic-desk")
        q=dialog.locator
        q(".ic-evidence").wait_for()
        assert q("[data-ic-fund] option").count()==37
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
        assert q(".ic-scroll").evaluate("el=>el.scrollWidth<=el.clientWidth+1")
        assert "100 元" in q(".ic-total").inner_text()
        assert q(".ic-factor").count()==2
        if dest:
            p.screenshot(path=dest/f"check-{width}.png")
        if width<700:
            q('[data-scroll=".ic-main"]').click()
        q("[data-ic-cross]>summary").click()
        q("[data-ic-other]").first.wait_for()
        assert "未录入今日申购条件" in q("[data-ic-routes]").inner_text()
        if dest:
            p.screenshot(path=dest/f"company-{width}.png")
        if not q('[data-ic-other="007339"]').is_visible():
            q("[data-ic-routes] details > summary").click()
        q('[data-ic-other="007339"]').click()
        assert "007339" in q("[data-ic-fund] option:checked").inner_text()
        q("[data-lane=sp]").click()
        assert "没有可验证的同指数估值" in q("[data-ic-detail]").inner_text()
        q("[data-lane=bond]").click()
        assert "不适用股票" in q("[data-ic-detail]").inner_text()
        q("[data-lane=cn]").click()
        q("[name=status]").select_option("capped")
        q("[name=limit]").fill("7")
        q("[name=method]").select_option("auto")
        assert q("[name=status]").input_value()=="unknown" and not q("[name=limit]").input_value()
        q("[name=status]").select_option("capped")
        q("[name=limit]").fill("3.25")
        q("[name=pick]").check()
        q("[name=minimum]").fill("5")
        assert "未达起购额" in q("[data-ic-result]").inner_text()
        q("[name=minimum]").fill("3.25")
        assert "21.75 元" in q("[data-ic-result]").inner_text()
        q('form button[type=submit]').click()
        assert "已保存" in q("form [role=status]").inner_text()
        assert "96.75 元" in q(".ic-total").inner_text()
        assert q("form [name=pick]").is_checked()
        assert q("[name=method]").input_value()=="auto" and q("[name=minimum]").input_value()=="3.25"
        assert not loc("[data-held]").count()
        q("[data-ic-profile]").select_option("2")
        q("[data-ic-budget]").fill("200")
        assert "70 元" in q("[data-ic-result]").inner_text()
        q("[name=status]").select_option("closed")
        q("form button[type=submit]").click()
        assert "200 元" in q(".ic-total").inner_text()
        assert "暂停申购" in q("[data-lane=cn]").inner_text()
        q("[data-ic-close]").click()
        assert loc("#fund-book [name=incoming]").input_value()=="200"
        p.reload(wait_until="domcontentloaded")
        start.click()
        q(".ic-evidence").wait_for()
        assert q("[name=status]").input_value()=="closed"
        q("[data-ic-go=compare]").click()
        loc(".fc-chart").wait_for()
        if loc('[data-missing-series]').count():
            assert "110020" in loc('[data-missing-series]').inner_text()
            assert not loc('[data-line]').count()
        else:
            assert loc('[data-line="0"]').input_value()=="110020"
        loc('.fc-item [data-fund="check:110020"]').click()
        q(".ic-evidence").wait_for()
        q("[data-ic-go=inside]").click()
        loc("[data-cr-field=code]").wait_for()
        assert loc("[data-cr-field=code]").input_value()=="110020"
        assert not issues,issues
        print("Preflight passed",width,"file" if base.startswith("file:") else "web",flush=True)
    finally:
        ctx.close()


if __name__=="__main__":
    import sys
    url=sys.argv[1]
    with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True)
        for size in (390,320,1440):
            check_investment(browser,url if url.startswith(("https://","http://")) else Path(url).resolve().as_uri(),size)
        browser.close()
