"""Check the live workspace controls on a built, offline or published site."""


def check_workspace(browser, url, width, *, shots=None):
    phone = width <= 768
    context = browser.new_context(viewport={"width": width, "height": 880}, is_mobile=phone,
                                  has_touch=phone, service_workers="block")
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.add_init_script("""localStorage.setItem('gfr_v3_disclaimer_ok','1');
                            localStorage.setItem('gfr_v4_poll_ms','0')""")
    base = url.split("?")[0]
    page.route("**/*", lambda req: req.continue_() if req.request.url.startswith((base, "data:", "blob:")) else req.abort())
    page.set_default_timeout(35000 if base.startswith("https:") else 10000)
    loc = page.locator

    def route(path):
        page.evaluate("path => location.hash='#/'+path", path)

    def settle():
        page.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(0))))")

    def screen(name):
        settle()
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1"), name
        if shots:
            page.screenshot(path=shots / f"{name}-{width}.png")

    def center(el):
        el.evaluate("s=>s.scrollIntoView({block:'center',behavior:'instant'})")
        settle()
        return el.bounding_box()

    def gesture(x, y, dx, dy):
        client = context.new_cdp_session(page)
        for i in range(7):
            point = {"id": 0, "x": x+dx*i/5, "y": y+dy*i/5}
            client.send("Input.dispatchTouchEvent", {
                "type": "touchStart" if i == 0 else "touchEnd" if i == 6 else "touchMove",
                "touchPoints": [] if i == 6 else [point],
            })
        client.detach()
        settle()

    try:
        page.goto(url, wait_until="domcontentloaded")
        loc("#fund-book .fd-heading").wait_for()
        assert not loc("#local-fund-book, #local-fund-review, [data-held]").count()
        if phone:
            loc("#btn-toggle-subnav").tap()
            loc("#subnav-bar").wait_for()
            loc("#more-tabs").tap()
            loc("#mobile-sheet[open]").wait_for()
            assert loc(".mobile-nav .mnav-btn:visible").count() == 15
            loc(".mnav-btn[data-tab='overview']:not([data-chapter])").tap()
        else:
            route("tab/overview")
        trace = loc("#trend-canvas .price-trace")
        trace.wait_for()
        assert not loc("#subnav-bar").is_visible()
        if phone:
            box = center(trace)
            x, y = box["x"]+box["width"]*.4, box["y"]+box["height"]*.5
            page.touchscreen.tap(x,y)
            loc(".trace-tip").wait_for()
            page.touchscreen.tap(x,y)
            loc(".trace-tip").wait_for(state="hidden")
            loc("#more-tabs").tap()
            loc("#sheet-recent button").first.wait_for()
            page.wait_for_timeout(230)
            screen("tools")
            grip = loc(".sheet-bar").bounding_box()
            gesture(width/2, grip["y"]+22, 0, 85)
            loc("#mobile-sheet").wait_for(state="hidden")
            loc("#more-tabs").tap()
            page.touchscreen.tap(3,35)
            loc("#mobile-sheet").wait_for(state="hidden")
            loc("#more-tabs").tap()
            page.keyboard.press("Escape")
            assert loc(".mobile-nav .mnav-btn:visible").count() == 4

        route("tab/etf?section=sec-etf-chart")
        stage = loc("#chart-etf-flow")
        svg = stage.locator(".simple-svg")
        svg.wait_for()
        box = center(svg)
        x, y = box["x"]+box["width"]*.38, box["y"]+box["height"]*.52
        readout = stage.locator(".point-values")
        if phone:
            gesture(x,y,70,0)
        else:
            page.mouse.move(x,y)
            loc("#chart-tooltip").wait_for()
            page.mouse.down()
            page.mouse.move(x+80,y,steps=5)
            page.mouse.up()
        readout.wait_for()
        assert page.evaluate("getSelection().isCollapsed")
        svg.press("Home")
        first = readout.inner_text()
        stage.locator("[data-point=next]").click()
        assert readout.inner_text()!=first
        stage.locator("[data-point=prev]").click()
        assert readout.inner_text()==first
        svg.press("End")
        last = readout.inner_text()
        assert last != first and stage.locator("[data-point=next]").is_disabled()
        page.set_viewport_size({"width": 660 if phone else 1024, "height": 760})
        settle()
        assert readout.inner_text()==last and readout.is_visible()
        page.set_viewport_size({"width": width, "height": 880})
        center(stage)
        screen("inspector")
        svg.press("Escape")
        assert not readout.is_visible()
        if phone:
            box = center(svg)
            y = box["y"]+box["height"]*.35
            before = page.evaluate("scrollY")
            gesture(x,y,0,90)
            assert not readout.is_visible() and page.evaluate("scrollY") < before

        route("symbol/512480")
        chart = loc("#chart-detail-kline")

        def click(action):
            chart.locator(f"[data-plot={action}]").click()
            settle()

        def dates():
            return tuple(loc("#detail-date-"+field).input_value() for field in ("start","end"))

        chart.locator(".plot-range").wait_for()
        start = dates()
        click("in")
        zoomed = dates()
        assert zoomed[0] > start[0] and zoomed[1] == start[1]
        click("back")
        assert dates()[1] < start[1]
        click("latest")
        assert dates()==zoomed
        click("focus")
        loc(".plot-focus[open] .interactive-svg").wait_for()
        assert loc(".plot-focus #chart-tooltip").count()==1
        screen("expanded-chart")
        page.keyboard.press("Escape")
        loc(".plot-focus").wait_for(state="detached")
        assert dates()==zoomed and loc("#chart-tooltip").count()==1
        click("all")
        assert dates()[0]<=start[0]
        click("focus")
        route("tab/macro")
        loc("#chart-macro-us-liq .point-inspector").wait_for()
        assert not loc(".plot-focus").count() and loc("#symbol-detail-view #chart-detail-kline").count()==1
        for path, key in [("tab/macro","macro-us-liq"),("tab/macro?section=sec-v7-cot","v7-cot"),
                          ("tab/research?section=sec-v8-risk","v8-mc")]:
            route(path)
            plot = loc("#chart-"+key)
            plot.locator(".simple-svg").wait_for()
            center(plot)
            assert plot.evaluate("""e=>Math.abs(e.querySelector('svg').viewBox.baseVal.width-e.clientWidth)<4""")
            plot.locator("[data-point=last]").click()
            assert plot.locator(".point-values .tt-date").is_visible()
            screen(key)
        assert not errors,errors
        print("Workspace passed",width,flush=True)
    finally:
        context.close()
