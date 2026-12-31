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
        layout("compare")
        tab(2)
        q("[data-fj-budget]").fill("0")
        assert "整数" in q("[data-fj-money]").inner_text()
        q("[data-fj-budget]").fill("320")
        q("[data-fj-choice='2']").click()
        assert "320.00" in q("[data-fj-money]").inner_text()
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
        assert all(r.method=="GET" and "sample-note-private" not in r.url for r in calls)
        assert not errors,errors
        print("Journey verified",width)
    finally:
        p.close()
