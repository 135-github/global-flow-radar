"""Exercise the public fund workspace with temporary, synthetic records."""
from pathlib import Path
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright


def check_funds(browser, base, width, shots=None):
    context = browser.new_context(viewport={"width":width,"height":900}, is_mobile=width<700,
                                  has_touch=width<700, service_workers="block")
    page = context.new_page()
    errors = []
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.set_default_timeout(30000)
    page.add_init_script("localStorage.setItem('gfr_v3_disclaimer_ok','1');localStorage.setItem('gfr_v4_poll_ms','0')")
    page.route("**/*",lambda r:r.continue_() if r.request.url.startswith(base.split('?')[0]) else r.abort())
    page.goto(base,wait_until="domcontentloaded")
    loc=page.locator

    def verify(key):
        loc("#fund-"+key+" .fd-card").first.wait_for()
        page.wait_for_timeout(240)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1"), (width,key)
        if shots:
            page.screenshot(path=shots/f"{width}-{key}.png")
    def switch(key):
        page.evaluate("key=>location.hash='#/tab/funds?section=fund-'+key",key)
        verify(key)

    verify("book")
    assert not loc("[data-held]").count()
    page.emulate_media(reduced_motion="no-preference",forced_colors="none")
    summary=loc(".rd-examples > summary")
    wave=loc(".water-ripple")
    (summary.tap if width<700 else summary.click)()
    assert wave.count()==1 and wave.evaluate("""el => {
        const style=getComputedStyle(el);
        return style.pointerEvents==="none" && el.getAttribute("aria-hidden")==="true" &&
            getComputedStyle(el,"::before").animationName==="water-ring" &&
            getComputedStyle(el,"::after").animationName==="water-ring";
    }""")
    wave.wait_for(state="detached",timeout=2500)
    summary.press("Enter")
    summary.press("Enter")
    assert not wave.count()
    guide=loc("#fund-book [data-guide]")
    guide.locator("[data-amount='500']").click()
    guide.locator("[data-choice='2']").click()
    assert "175 元" in guide.inner_text()
    item=guide.locator("[data-allocation]").first
    item.hover()
    assert guide.locator(".fx-ring .fx-highlight").get_attribute("data-slice")=="0"
    assert guide.locator(".fx-ring small").inner_text()==item.locator("span").first.inner_text()
    item.click()
    assert guide.locator(".fx-ring b").inner_text()=="25%"
    item.press("Enter")
    assert guide.locator(".fx-ring b").inner_text()=="65%"
    loc("[data-fund=growth]").click()
    popup=loc(".fx-pop")
    popup.locator("[name=add]").fill("100")
    result=popup.locator("output")
    assert "12,000.00" in result.inner_text()
    slider=popup.locator("input[type=range]")
    slider.press("Home")
    assert "起点" in result.inner_text()
    slider.press("End")
    popup.locator("[name=rate]").fill("-3")
    assert "-" in result.inner_text()
    popup.locator("[name=rate]").fill("3")
    assert "+" in result.inner_text()
    if shots:
        page.screenshot(path=shots/f"{width}-growth.png")
    graph=popup.locator("[data-curve] svg")
    graph.scroll_into_view_if_needed()
    wave.first.wait_for(state="detached",timeout=2500)
    graph.click()
    assert not wave.count()
    rect=graph.bounding_box()
    x,y=rect["x"],rect["y"]+20
    page.mouse.move(x+10,y)
    page.mouse.down()
    page.mouse.move(x+rect["width"]*.5,y+5,steps=6)
    page.mouse.up()
    assert slider.input_value()=="5" and page.evaluate("getSelection().isCollapsed")
    assert popup.locator(".fx-cursor").evaluate("e=>e.style.left")=="50%"
    slider.press("ArrowRight")
    assert popup.locator(".fx-cursor").evaluate("e=>e.style.left")=="60%"
    assert "第 6 年" in slider.get_attribute("aria-valuetext")
    if width<700:
        # A tap chooses a sample, a vertical swipe scrolls without changing that sample.
        graph.tap(position={"x":rect["width"]*.4,"y":60})
        assert slider.input_value()=="4"
        session=context.new_cdp_session(page)
        try:
            for event,offset in [("Start",70),("Move",55),("Move",34),("End",0)]:
                point={"x":x+rect["width"]*.25,"y":y+offset}
                session.send("Input.dispatchTouchEvent",{"type":"touch"+event,"touchPoints":[] if event=="End" else [point]})
        finally:
            session.detach()
        assert slider.input_value()=="4" and page.evaluate("getSelection().isCollapsed")
    popup.locator("[type=reset]").click()
    slider.wait_for(state="detached",timeout=2500)
    assert "填入起始金额" in result.inner_text()
    popup.locator("[data-close]").click()
    loc('[data-fund="category:bond"]').click()
    verify('list')
    assert loc(".fd-product").count()==2
    assert not loc(".fd-product:not(.fx-bond)").count()
    loc("[data-fund=reset]").click()
    assert loc(".fd-product").count()==37
    for code,amount in [("110020","20"),("007364","50")]:
        loc(f'.fd-product [data-fund="sample:{code}"]').click()
        loc(".fd-dialog [name=amount]").fill(amount)
        loc(".fd-dialog .btn-primary").click()
    switch("plan")
    assert loc("#fund-plan [data-guide-route]").count()==2
    switch("impact")
    switch("book")
    assert loc("[data-held]").count()==2
    bucket=loc(".fx-bucket").first
    bucket.hover()
    assert loc(".fx-dist .fx-ring b").inner_text()==bucket.locator("b").inner_text()
    assert loc(".fx-dist .fx-highlight[data-slice]").count()==1
    assert bucket.locator(".fx-meter").evaluate("e=>e.style.width")=="71.4%"
    page.emulate_media(reduced_motion="reduce")
    wave.first.wait_for(state="detached",timeout=2500)
    assert bucket.locator(".fx-meter").evaluate("e=>getComputedStyle(e).animationName")=="none"
    assert loc(".fd-total").evaluate("e=>getComputedStyle(e,'::before').animationName")=="none"
    bucket.click()
    assert not wave.count()
    assert loc("[data-held]:visible").count()==1
    loc("[data-bucket]").select_option("")
    loc("select[data-order]").select_option("amount")
    assert "007364" in loc("[data-held]").first.inner_text()
    loc("[data-find]").fill("300")
    assert loc("[data-held]:visible").count()==1
    loc("[data-find]").fill("xyz")
    assert not loc("[data-held]:visible").count()
    assert not errors,errors
    print("Fund tools OK",width,flush=True)
    context.close()


if __name__ == "__main__":
    handler=partial(SimpleHTTPRequestHandler,directory=str(Path(__file__).resolve().parents[1]/"docs"))
    with ThreadingHTTPServer(("127.0.0.1",0),handler) as server,sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        browser=pw.chromium.launch(channel="msedge",headless=True)
        for size in [1440,390,320]:
            check_funds(browser,f"http://127.0.0.1:{server.server_port}/",size)
        browser.close()
        server.shutdown()
