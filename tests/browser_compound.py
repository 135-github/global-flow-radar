"""Exercise the research window against public data and an isolated, synthetic ledger."""


def check_compound(browser, url, width=390, *, private=False, shots=None):
    phone = width <= 768
    c = browser.new_context(viewport={"width":width,"height":900}, has_touch=phone,
                            is_mobile=phone, service_workers="block")
    page = c.new_page()
    loc = page.locator
    errors = []
    page.on("pageerror",lambda e:errors.append(str(e)[:140]))
    if url.startswith("file:"):
        page.route("https://**/*",lambda r:r.abort())
    page.set_default_timeout(20000)
    page.add_init_script("localStorage.setItem('gfr_v3_disclaimer_ok','1'); localStorage.setItem('gfr_v4_poll_ms','0')")
    def check(label):
        assert loc(".cr-body").evaluate("el=>el.scrollWidth<=el.clientWidth+1"),label
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1"),label
        if not private and shots:
            page.screenshot(path=shots/f"{width}-{label}.png")
    def open_tab(section):
        loc(f'.cr-nav [data-cr="{section}"]').click()
        page.wait_for_timeout(120)
    try:
        page.goto(url,wait_until="domcontentloaded")
        loc("#fund-book .fx-research").wait_for()
        if not private and shots:
            page.screenshot(path=shots/f"{width}-home.png")
        loc("#fund-book .fx-research").click()
        loc('[data-cr-field="code"]').wait_for()
        if private:
            assert loc('[data-cr-field="code"]').input_value()=="mine"
        else:
            assert not loc("#local-fund-book, #local-fund-review,[data-held]").count()
            assert loc('[data-cr-field="amount"]').input_value()=="100"
        check("inside")
        loc('[data-cr-field="code"]').select_option("017937")
        if loc(".cr-stock").count():
            loc(".cr-stock summary").first.click()
            assert loc(".cr-stock[open] .cr-explain").is_visible()
        open_tab("risk")
        check("risk")
        loc('[data-cr-field="a"]').select_option("110020")
        loc('[data-cr-field="b"]').select_option("007339")
        if loc(".cr-band").count()==0:
            assert "同一组合" in loc(".cr-body").inner_text() or "暂不比较" in loc(".cr-body").inner_text()
        open_tab("plan")
        check("plan")
        loc("[data-cr-weight]").first.fill("900")
        assert "100%" in loc("[data-cr-output]").inner_text()
        open_tab("report")
        check("report")
        if loc("[data-cr-date-index]").count():
            slider=loc("[data-cr-date-index]")
            last=loc("[data-cr-date]").inner_text()
            slider.focus()
            page.keyboard.press("Home")
            assert loc("[data-cr-date]").inner_text()!=last
            assert loc("[data-cr-amount]").first.inner_text().startswith("100.00")
            loc('[data-cr-field="years"]').select_option("1")
            plot=loc(".cr-plot")
            plot.scroll_into_view_if_needed()
            bounds=plot.bounding_box()
            x,y=bounds["x"],bounds["y"]+60
            page.mouse.move(x+20,y)
            page.mouse.down()
            page.mouse.move(x+bounds["width"]*.6,y,steps=8)
            page.mouse.up()
            assert page.evaluate("getSelection().toString()===''")
            assert .5<float(slider.input_value())/int(slider.get_attribute("max"))<.7
        loc("[data-cr=close]").click()
        assert loc("dialog.cr-desk[open]").count()==0
        if not private:
            page.evaluate("""localStorage.setItem('gfr_fund_book_v1', JSON.stringify({version:1,rows:[],budget:0,events:[
              {date:'2025-01-02',kind:'value',amount:10000},
              {date:'2025-01-03',kind:'in',amount:1000},
              {date:'2025-01-03',kind:'value',amount:12000}
            ]}))""")
            page.reload(wait_until="domcontentloaded")
            loc("#fund-book .fx-research").click()
            loc('[data-cr-field="code"]').wait_for()
            open_tab("report")
            assert "10.00%" in loc("[data-cr-print]").inner_text()
            with page.expect_download() as item:
                loc('[data-cr="download"]').click()
            assert "10.00%" in item.value.path().read_text(encoding="utf8")
            loc('[data-cr="events"]').click()
            loc("#fund-review [data-events]").wait_for()
        assert not errors,errors
        print("compound OK",width,"local-only" if private else "isolated public test",flush=True)
    finally:
        c.close()
