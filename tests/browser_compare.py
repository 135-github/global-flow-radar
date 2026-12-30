"""Public UI acceptance checks. Run against a newly collected snapshot, with isolated storage."""
from pathlib import Path
from playwright.sync_api import sync_playwright


def check_comparison(browser, base, width, dest=None):
    ctx = browser.new_context(viewport={"width": width, "height": 874}, has_touch=width<700,
                              is_mobile=width<700, service_workers="block")
    page = ctx.new_page()
    page.set_default_timeout(12000)
    loc = page.locator
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)[:160]))
    page.add_init_script("localStorage.setItem('gfr_v3_disclaimer_ok','1');localStorage.setItem('gfr_v4_poll_ms','0')")
    if base.startswith("file:"):
        page.route("https://**/*", lambda r: r.abort())
    try:
        page.goto(base+"#/tab/funds?section=fund-list", wait_until="domcontentloaded")
        loc("[data-fund=compare]").first.click()
        loc(".fc-chart").wait_for()
        for group in ["broad","nas","sp","large"]:
            loc("[data-peer="+group+"]").click()
            loc(".fc-chart").wait_for()
            assert loc(".fc-item").count()>=2
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1"),(width,group)
            assert loc("[data-fc=ready]").inner_text()=="已核 0"
            for y in (5,1):
                loc('[data-fc="'+str(y)+'"]').click()
                assert loc('.fc-chart').count() or "暂无完整数据" in loc('.fc-overview').inner_text()
        loc('[data-fc="3"]').click()
        loc('[data-fc-sort]').select_option("total")
        loc('[data-difference]').click()
        assert loc('.fc-chart polyline').count()==1
        slider=loc(".fc-chart input")
        slider.fill("0")
        assert "0.00 元" in loc(".fc-read").inner_text()
        svg=loc(".fc-chart svg")
        svg.evaluate("e=>e.scrollIntoView({behavior:'instant',block:'center'})")
        box=svg.bounding_box()
        y=box["y"]+box["height"]/2
        page.mouse.move(box["x"]+5,y)
        page.mouse.down()
        page.mouse.move(box["x"]+box["width"]-1,y,steps=6)
        page.mouse.up()
        assert slider.input_value()==slider.get_attribute("max")
        assert not page.evaluate('getSelection().toString()')
        if dest:
            page.screenshot(path=dest/f"chart-diff-{width}.png")
        loc("[data-difference]").click()
        assert loc('.fc-chart polyline').count()==2
        for n,code in enumerate(["110020","000051"],start=1):
            loc('.fc-item [data-fund="sample:'+code+'"]').click()
            loc(".fd-dialog [name=status]").select_option("open")
            loc(".fd-dialog .fd-profile summary").click()
            loc("[data-use-rate]").click()
            assert loc(".fd-dialog [name=term]").input_value()=="36"
            assert not loc(".fd-dialog [name=sell]").input_value()
            loc(".fd-dialog [name=buy]").fill("0.1")
            loc(".fd-dialog [name=sell]").fill("0")
            loc(".fd-dialog .btn-primary").click()
            loc(".fc-chart").wait_for()
            assert loc("[data-fc=ready]").inner_text()==f"已核 {n}"
            if n==1:
                assert "通过初筛" not in loc(".fc-cards").inner_text()
        loc("[data-fc=ready]").click()
        assert loc(".fc-item").count()==2
        loc("[data-compare] [name=months]").fill("12")
        assert loc(".fc-item").count()==0
        loc('.fd-filters input[type=search]').fill("005658")
        loc('[data-fund="compare:large:005658"]').click()
        assert loc('[data-line="0"]').input_value()=="005658"
        assert not errors,errors
        print("Comparison OK",width,"offline" if base.startswith("file:") else "web",flush=True)
    finally:
        ctx.close()


if __name__=="__main__":
    import sys
    with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True)
        url=sys.argv[1]
        if not url.startswith(("http://","https://")):
            url=Path(url).resolve().as_uri()
        for width in (320,390,1440):
            check_comparison(browser,url,width)
        browser.close()
