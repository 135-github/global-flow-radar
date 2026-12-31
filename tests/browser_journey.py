"""Public fixtures only. Never read a local portfolio or access a production account."""


def check_journey(browser, url, width, dest=None):
    p = browser.new_page(viewport={"width": width, "height": 844}, service_workers="block",
                         is_mobile=width < 600, has_touch=width < 600)
    p.set_default_timeout(14000)
    p.add_init_script("localStorage.setItem('gfr_v3_disclaimer_ok','1');localStorage.setItem('gfr_v4_poll_ms','0')")
    calls, errors = [], []
    p.on("pageerror", lambda e: errors.append(str(e)[:120]))
    p.on("request", lambda r: calls.append(r) if r.url.startswith("http") else None)
    p.route("**/*", lambda route: route.continue_() if route.request.url.startswith(url) else route.abort())
    q = p.locator

    def tab(i):
        q(".fj-tabs button").nth(i).click()
        assert q(".fj-tabs button").nth(i).get_attribute("aria-pressed") == "true"

    def layout(label):
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1"), label
        assert q(".fj-desk").evaluate("e=>e.scrollWidth<=e.clientWidth+1"), label
        if dest:
            p.screenshot(path=dest/f"{label}-{width}.png")

    try:
        p.goto(url,wait_until="domcontentloaded")
        q("[data-fund=journey]").click()
        q("[data-fj-code]").wait_for()
        q("[data-fj-lane=large]").click()
        q("[data-fj-code]").select_option("007339")
        layout("directions")
        tab(1)
        q("[data-fj-years='3']").click()
        assert "007339" in q("[data-fj-body]").inner_text()
        q("[data-fj-side='1']").select_option("110020")
        assert q("[data-fj-side='0']").input_value()=="007339"
        q("[data-fj-swap]").click()
        assert q("[data-fj-side='0']").input_value()=="110020"
        assert q("[data-fj-side='1']").input_value()=="007339"
        q("[data-fj-side='1']").select_option("110020")
        assert q("[data-fj-side='0']").input_value()=="007339"
        layout("compare")
        # A stale or offline research feed can legitimately suppress the chart.
        if q("[data-fp-seek]").count():
            seek=q("[data-fp-seek]")
            seek.press("Home")
            first=q("[data-fp-date]").inner_text()
            q("[data-fp-step='1']").click()
            assert first<q("[data-fp-date]").inner_text()
            seek.press("End")
            last=q("[data-fp-date]").inner_text()
            q("[data-fj-mode=depth]").click()
            assert q("[data-fp-date]").inner_text()==last
            plot=q("[data-fp-plot]")
            plot.scroll_into_view_if_needed()
            rect=plot.bounding_box()
            p.mouse.move(rect["x"]+1,rect["y"]+12)
            p.mouse.down()
            p.mouse.move(rect["x"]+rect["width"]*.5,rect["y"]+6,steps=5)
            p.mouse.up()
            assert first<q("[data-fp-date]").inner_text()<last
            assert not p.evaluate("window.getSelection().toString()")
            if q("[data-fj-mode=diff]").count():
                q("[data-fj-mode=diff]").click()
                assert "元" in q("[data-fp-value]").inner_text()
                layout("difference")
        q("[data-fj-group]").select_option("gem")
        assert q("[data-fj-side]").count()==1
        assert not q("[data-fj-swap]").count()
        q("[data-fj-group]").select_option("large")
        q("[data-fj-side='0']").select_option("007339")
        tab(2)
        q("[data-fj-budget]").fill("0")
        assert "整数" in q("[data-fj-money]").inner_text()
        q("[data-fj-budget]").fill("320")
        q("[data-fj-choice='2']").click()
        assert "320.00" in q("[data-fj-money]").inner_text()
        assert q(".fj-weights").count()==1
        q(".fj-desk details summary").click()
        shock=q("[data-fj-change='0']")
        before=shock.input_value()
        shock.fill("-11")
        q("[data-fj-reset]").click()
        assert shock.input_value()==before
        layout("plan")
        tab(3)
        q("[data-fj-note=reason]").fill("sample-note-private")
        q("[data-fj-note=risk]").fill("sample-risk-private")
        q("[data-fj-save]").click()
        assert "已保存" in q("[data-fj-message]").inner_text()
        layout("journal")
        p.reload(wait_until="domcontentloaded")
        q("[data-fund=journey]").click()
        q("[data-fj-code]").wait_for()
        tab(3)
        assert "sample-note-private" in q("[data-fj-body]").inner_text()
        q("[data-fj-revisit]").click()
        assert q("[data-fj-code]").input_value()=="007339"
        tab(3)
        p.once("dialog",lambda d:d.accept())
        q("[data-fj-delete]").click()
        assert q("[data-fj-delete]").count()==0
        tab(2)
        q("[data-fj-budget]").fill("456")
        q("[data-fj-choice='0']").click()
        q("[data-fj-go=check]").click()
        assert q("[data-ic-budget]").input_value()=="456"
        assert q("[data-ic-profile]").input_value()=="0"
        assert not p.evaluate("JSON.parse(localStorage.getItem('gfr_fund_book_v1')).guide")
        p.reload(wait_until="domcontentloaded")
        for i in [2,3,1]:
            q(f"[data-fund='journey:{i}']").click()
            assert q(".fj-tabs [aria-pressed=true]").get_attribute("data-fj-tab")==str(i)
            q("[data-fj-close]").click()
        assert all(r.method=="GET" and "sample-note-private" not in r.url for r in calls)
        assert not errors,errors
        print("Journey verified",width)
    finally:
        p.close()
