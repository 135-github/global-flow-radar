"""Exercise valuation, real risk filters, US look-through and empty states on the built site."""
def check_value(browser, url, width, shots=None, private=False):
    context = browser.new_context(viewport=dict(width=width,height=910),has_touch=width<=700,
                                  is_mobile=width<=700,service_workers="block")
    page = context.new_page()
    errors = []
    page.on("pageerror",lambda e:errors.append(str(e)[:120]))
    page.set_default_timeout(16000)
    page.add_init_script("localStorage.setItem('gfr_v3_disclaimer_ok','1');localStorage.setItem('gfr_v4_poll_ms','0')")
    if url.startswith("file:"):
        page.route("https://**/*",lambda r:r.abort())
    loc = page.locator
    def capture(label,selector):
        page.wait_for_timeout(150)
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1"),label
        if not private and shots:
            loc(selector).first.screenshot(path=shots/f"{width}-{label}.png")
    try:
        page.goto(url+"#/tab/funds?section=fund-list",wait_until="domcontentloaded")
        loc("[data-choice]").wait_for()
        assert loc("meta[name=gfr-version]").get_attribute("content")=="23.3.0"
        if not private:
            assert not loc("#local-fund-book,#local-fund-review").count()
        loc("[data-choice]").select_option("600900")
        loc("[data-lab] > summary").click()
        capture("value",".dr-spot")
        if loc("[data-scrub]").count():
            start=loc("[data-read]").text_content()
            slider=loc("[data-scrub]")
            slider.press("Home")
            assert start!=loc("[data-read]").text_content()
            rect=slider.bounding_box()
            page.mouse.move(rect["x"]+5,rect["y"]+42)
            page.mouse.down()
            page.mouse.move(rect["x"]+.55*rect["width"],rect["y"]+35,steps=9)
            page.mouse.up()
            assert page.evaluate("getSelection().toString()===''")
            assert .45<float(slider.input_value())/float(slider.get_attribute("max"))<.65
            loc("[data-model=years]").select_option("3")
            loc("[data-model=field]").select_option("pb")
            assert loc("[data-history=pb]").count()==1 and slider.get_attribute("max")=="35"
            if loc("[data-model=discount]").count():
                before=loc("[data-stress]").inner_text()
                loc("[data-model=discount]").select_option("30")
                assert before!=loc("[data-stress]").inner_text()
            print("valuations",width,"OK",flush=True)
        loc("[data-filter-toggle]").click()
        loc("[data-lens=trap]").click()
        if loc("[data-lab]").count():
            loc("[data-lab] > summary").click()
            assert not loc("[data-model=discount]").count()
        loc("[data-section-dr=map]").click()
        capture("map-value",".vl-list")
        if loc(".vl-row button").count():
            loc(".vl-row button").first.click()
            assert loc("[data-lab][open]").count()
        loc("[data-section-dr=future]").click()
        if loc(".vl-trend").count():
            loc(".vl-trend summary").first.click()
            assert loc(".vl-trend[open] .vl-years span").count()==4
            capture("evidence",".vl-trend[open]")
        loc('[data-work] [data-fund="compound:us"]').click()
        loc("[data-cr-compare]").wait_for()
        assert loc("[data-cr-field=a]").input_value()=="161125"
        assert loc("[data-cr-field=b]").input_value()=="161130"
        assert loc(".cr-body").evaluate("n=>n.scrollWidth<=n.clientWidth+1")
        if loc("[data-cr=legB]").count():
            print("US",width,loc(".cr-band .cr-metrics").last.inner_text().replace("\n"," "),flush=True)
            capture("overlap","dialog.cr-desk")
            loc("[data-cr=legB]").click()
            assert loc(".cr-stock").count()==10 and "159696" in loc(".cr-body").inner_text()
            loc("[data-cr-field=code]").select_option("012860")
            assert loc(".cr-stock").count()==10 and "直接持有" in loc(".cr-body").inner_text()
        else:
            assert "暂不比较" in loc(".cr-body").inner_text()
        loc("[data-cr=close]").click()
        assert not errors,errors
        print("value OK",width,flush=True)
    finally:
        context.close()
