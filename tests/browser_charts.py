"""Interaction regression checks for the built site. Run with a Playwright browser."""
from datetime import date
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright


def check_charts(browser, url, width, density, *, shots=None, browser_errors=None):
    mobile = width < 600
    context = browser.new_context(viewport={"width": width, "height": 960},
                                  service_workers="block", is_mobile=mobile,
                                  has_touch=mobile, device_scale_factor=density)
    page = context.new_page()
    errors = [] if browser_errors is None else browser_errors
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.add_init_script("""localStorage.setItem('gfr_v3_disclaimer_ok','1');
                            localStorage.setItem('gfr_v4_poll_ms','0')""")
    remote = url.startswith("https:")
    offline = url.startswith("file:")
    def route(r):
        if r.request.url.startswith(url.split("?")[0]) or r.request.url.startswith(("data:", "blob:")):
            r.continue_()
        else:
            if offline and r.request.url.startswith("http"):
                errors.append("offline network request")
            r.abort()
    page.route("**/*", route)
    page.set_default_timeout(30000 if remote else 10000)
    page.goto(url + "#/symbol/512480", wait_until="domcontentloaded")
    stage = page.locator("#chart-detail-kline")
    svg = stage.locator(".interactive-svg")
    svg.wait_for()
    def center():
        svg.evaluate("s=>s.scrollIntoView({block:'center',behavior:'instant'})")
        page.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(0))))")
        return svg.bounding_box()
    def dates():
        return [page.locator("#detail-date-"+k).input_value() for k in ("start", "end")]
    def pixels():
        w,h,bw,bh = stage.locator("canvas").evaluate("""c=>[c.clientWidth,c.clientHeight,c.width,c.height]""")
        assert abs(w*density-bw) <= density and abs(h*density-bh) <= density, (w,h,bw,bh)
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
        assert svg.evaluate("""s=>[...s.querySelectorAll('.layer-xlabels text')].every(t=>{
          const a=t.getBoundingClientRect(), b=s.getBoundingClientRect();
          return a.left>=b.left-1 && a.right<=b.right+1;
        })""")
        assert stage.locator(".nav-spark").evaluate("s=>s.clientHeight<=s.parentNode.clientHeight+1")
        return bw,bh
    box = center()
    size = pixels()
    if shots:
        stage.screenshot(path=shots / f"chart-{width}.png")
    x,y = box["x"] + box["width"]*.35, box["y"] + box["height"]*.37
    mouse = page.mouse
    mouse.move(x,y)
    tag = svg.locator(".crosshair-date")
    assert tag.get_attribute("opacity") == "1"
    if mobile:
        tooltip = page.locator("#chart-tooltip").bounding_box()
        assert tooltip["y"]+tooltip["height"] <= box["y"] or tooltip["y"] >= box["y"]+box["height"]
    if shots:
        page.screenshot(path=shots / f"crosshair-{width}.png")
    prev = dates()
    # Start on a price label and leave the SVG while panning.
    axis = svg.locator(".layer-grid text").first.bounding_box()
    mouse.move(axis["x"]+4, axis["y"]+5)
    mouse.down()
    mouse.move(axis["x"]+95, box["y"]-16, steps=9)
    assert page.evaluate("getSelection().isCollapsed")
    mouse.up()
    center()
    assert dates()[0] < prev[0], (prev, dates())
    assert not stage.locator(".is-panning").count()
    mouse.move(x,y)
    anchor = tag.text_content().strip()
    mouse.wheel(0,-100)
    page.wait_for_timeout(160)
    mouse.move(x+1,y)
    gap = date.fromisoformat(tag.text_content().strip()) - date.fromisoformat(anchor)
    assert abs(gap.days) <= 10, (anchor, tag.text_content())
    assert dates()[1] < prev[1]
    page.locator("#chart-detail-kline .chart-canvas-wrap").press("ArrowLeft")
    assert tag.get_attribute("opacity") == "1"
    page.keyboard.press("Escape")
    assert tag.get_attribute("opacity") == "0"
    # Move the range window, then resize just the left edge.
    for selector in (".nav-window", ".nav-handle-l"):
        prev = dates()
        nav = stage.locator(selector).bounding_box()
        mouse.move(nav["x"]+nav["width"]/2,nav["y"]+10)
        mouse.down()
        mouse.move(nav["x"]+nav["width"]/2-26,nav["y"]+9,steps=5)
        mouse.up()
        center()
        assert dates()[0] < prev[0], (selector, dates(), prev)
        assert page.evaluate("getSelection().isCollapsed")
    stage.locator(".chart-canvas-wrap").press("Escape")
    page.locator("#detail-draw-bar [data-tool=hline]").click()
    center()
    mouse.click(x,y)
    assert svg.locator(".layer-drawings line").count()
    page.locator("#btn-draw-undo").click()
    if mobile:
        center()
        cdp = context.new_cdp_session(page)
        def touch(kind, coords):
            cdp.send("Input.dispatchTouchEvent", {"type": "touch"+kind, "touchPoints":[
                {"x":tx, "y":y, "id":i} for i,tx in enumerate(coords)]})
        prev = dates()
        touch("Start",[x])
        for dx in (9,17,33,48):
            touch("Move",[x+dx])
        touch("End",[])
        center()
        assert dates()[0] < prev[0], (prev, dates())
        prev = dates()
        touch("Start",[x-20,x+20])
        for dx in (24,30,40,54):
            touch("Move",[x-dx,x+dx])
        touch("End",[])
        center()
        assert dates()[0] > prev[0] and dates()[1] < prev[1], (prev, dates())
        page.touchscreen.tap(x,y)
        assert tag.get_attribute("opacity") == "1"
        page.touchscreen.tap(3,80)
        assert tag.get_attribute("opacity") == "0"
        assert page.evaluate("getSelection().isCollapsed")
    else:
        page.set_viewport_size({"width":990,"height":960})
        page.wait_for_function("""() => {
          const c=document.querySelector('#chart-detail-kline canvas');
          return Math.abs(c.width-c.clientWidth*devicePixelRatio)<=1;
        }""")
        assert pixels() != size
        # Isolate table interaction from changes to the list of tracked assets.
        page.evaluate("""() => {
          const box=document.createElement("div");
          box.className="table-scroll";
          box.id="drag-test";
          box.style="position:fixed;inset:110px auto auto 80px;width:300px;z-index:99999;background:white";
          box.innerHTML='<table style="width:900px"><tbody><tr><td>一二三四五六七八九十</td></tr></tbody></table>';
          box.onclick=()=>box.dataset.open="1";
          document.body.append(box);
        }""")
        table=page.locator("#drag-test")
        cell=table.locator("td").bounding_box()
        mouse.move(cell["x"]+130, cell["y"]+9)
        mouse.down()
        mouse.move(cell["x"]+30, cell["y"]+9, steps=10)
        assert page.evaluate("getSelection().isCollapsed")
        mouse.up()
        assert table.evaluate("s=>s.scrollLeft>75 && !s.dataset.open")
        table.locator("td").click(position={"x":160,"y":9})
        assert table.get_attribute("data-open") == "1"
    assert not errors,errors
    print("PASS",width,density,size,flush=True)
    context.close()


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1] / "docs"
    with ThreadingHTTPServer(("127.0.0.1",0), partial(Quiet, directory=str(root))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(channel="msedge",headless=True)
        for w,dpr in ((1440,1),(390,3),(320,2)):
            check_charts(browser, f"http://127.0.0.1:{server.server_port}/", w,dpr)
        browser.close()
        server.shutdown()
