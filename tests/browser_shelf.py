"""Exercise the public UI with no personal state, including an isolated change of batch."""
import json
from pathlib import Path


def check_shelf(browser, base, width, dest=None):
    ctx=browser.new_context(viewport={"width":width,"height":865},is_mobile=width<=700,
                            has_touch=width<=700,service_workers="block")
    p=ctx.new_page()
    p.set_default_timeout(18000 if base.startswith("https:") else 5500)
    errors=[]
    p.on("pageerror",lambda exc:errors.append(str(exc)[:110]))
    p.add_init_script("localStorage.setItem('gfr_v3_disclaimer_ok','1');localStorage.setItem('gfr_v4_poll_ms','0')")
    q=p.locator
    def shot(name):
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1"),name
        if dest:p.screenshot(path=dest/f"{name}-{width}.png")
    try:
        p.goto(base,wait_until="domcontentloaded")
        finder=q(".fs-find input")
        finder.fill("标普 500")
        q("[data-suggestions] button").first.wait_for()
        finder.fill("００７３３９")
        q('[data-suggestions] [data-fund="check:007339"]').click()
        panel=q(".fs-inline.ic-desk[open]")
        panel.locator(".ic-evidence").wait_for()
        assert not panel.evaluate("n=>n.matches(':modal')||getComputedStyle(n).position!=='static'")
        assert "007339" in q("[data-ic-fund] option:checked").inner_text()
        q('[data-ic-step="-1"]').click()
        assert "110020" in q("[data-ic-fund] option:checked").inner_text()
        q("[data-ic-return]").click()
        panel.wait_for(state="detached")
        q(".fs-find button[type=reset]").click()
        assert finder.input_value()=="" and finder.evaluate("el=>el===document.activeElement")
        assert not q("[data-suggestions] button").count()
        finder.press("Enter")
        strip=q("#fund-list [data-strip]")
        strip.wait_for()
        q("[data-company-list]").wait_for()
        assert q(".fd-product").count()==37 and q(".fd-filters [type=search]").input_value()==""
        active=q("#fund-list [data-current-card]")
        assert active.get_attribute("data-item")=="110020"
        shot("browse")
        rect=strip.bounding_box()
        x,y=rect["x"]+rect["width"]*.7,rect["y"]+58
        if width>700:
            p.mouse.move(x,y)
            p.mouse.down()
            p.mouse.move(x-190,y,steps=10)
            p.mouse.up()
            assert p.evaluate("getSelection().isCollapsed")
        else:
            client=ctx.new_cdp_session(p)
            for i in range(10):
                client.send("Input.dispatchTouchEvent",{
                    "type":"touchStart" if i==0 else "touchEnd" if i==9 else "touchMove",
                    "touchPoints":[] if i==9 else [{"id":0,"x":x-i*width*.065,"y":y}]
                })
            client.detach()
        q('#fund-list [data-current-card][data-item="007339"]').wait_for()
        p.wait_for_timeout(340)
        assert active.get_attribute("data-item")=="007339"
        strip.press("Home")
        q('#fund-list [data-current-card][data-item="110020"]').wait_for()
        next_btn=q('#fund-list [data-step="1"]')
        next_btn.click()
        assert active.get_attribute("data-item")=="007339"
        assert active.evaluate("e=>Math.abs(e.getBoundingClientRect().left-e.parentElement.getBoundingClientRect().left)<2")
        active.locator('[data-fund="compound:007339"]').click()
        q('[data-cr-field="code"]').wait_for()
        assert q('[data-cr-field="code"]').input_value()=="007339"
        assert not q("dialog:modal").count()
        p.keyboard.press("Escape")
        q(".cr-desk").wait_for(state="detached")
        strip.press("End")
        assert next_btn.is_disabled()
        assert active.evaluate("e=>Math.abs(e.getBoundingClientRect().left-e.parentElement.getBoundingClientRect().left)<2")
        strip.press("Home")
        strip.press("ArrowRight")
        assert active.get_attribute("data-item")=="007339"
        q("#fund-list [data-layout]").click()
        assert q(".fs-flat .fd-product").count()==37
        q("#fund-list [data-layout]").click()
        find=q(".fd-filters input[type=search]")
        find.fill("纳指")
        assert q(".fd-product").count()>=3
        find.fill("xxyyzz")
        assert not q(".fd-product").count()
        q("[data-fund=reset]").click()
        assert q(".fd-product").count()==37
        # Open and submit within one JS task, before the lazy directory can resolve.
        p.evaluate("""()=>{
            const input=document.getElementById('cmd-input');
            function submit(code){
                document.dispatchEvent(new KeyboardEvent('keydown',{key:'k',ctrlKey:true}));
                input.value=code;
                input.dispatchEvent(new Event('input',{bubbles:true}));
                input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
            }
            submit('110020');
            input.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
            submit('００７３３９');
        }""")
        p.wait_for_function("document.querySelector('.fd-filters input[type=search]')?.value==='007339'")
        assert "/explore/" not in p.url
        p.keyboard.press("Control+k")
        q("#cmd-input").fill("007339")
        q(".cmd-item").first.get_by_text("007339",exact=True).wait_for()
        q("#cmd-input").press("Enter")
        assert find.input_value()=="007339"
        assert q(".fd-product").count()==1
        assert active.get_attribute("data-item")=="007339"
        q('[data-fund="check:007339"]').click()
        panel.locator(".ic-evidence").wait_for()
        assert "007339" in q("[data-ic-fund] option:checked").inner_text()
        q("[data-ic-close]").click()
        p.evaluate("location.hash='#/tab/funds?section=fund-impact'")
        q('#fund-impact [data-step="1"]').click()
        assert q("#fund-impact [data-current-card]").get_attribute("data-item")=="bond"
        assert not errors,errors
        print("Search, single steps, inline tools and keyboard OK",width,flush=True)
    finally:
        ctx.close()


def check_updates(browser, base):
    assert base.startswith("http://127.0.0.1:")
    ctx=browser.new_context(viewport={"width":390,"height":860},service_workers="block")
    p=ctx.new_page()
    q=p.locator
    p.set_default_timeout(7500)
    p.add_init_script("""
      localStorage.setItem('gfr_v3_disclaimer_ok','1');localStorage.setItem('gfr_v4_poll_ms','0');
      const nativeTimer=window.setTimeout;
      window.setTimeout=(fn,ms,...args)=>nativeTimer(fn,ms===180000?350:ms,...args)
    """)
    data=Path(__file__).resolve().parents[1]/"docs"/"data"
    original=json.loads((data/"latest.json").read_text(encoding="utf8"))["batch_id"]
    batch=original
    core=[]
    probes=[]
    def payload(route):
        key=route.request.url.split("?")[0].split("/")[-1]
        obj=json.loads((data/key).read_text(encoding="utf8"))
        obj["batch_id"]=batch
        if key=="sentinel.json":probes.append(batch)
        else:core.append(key)
        route.fulfill(json=obj)
    for key in ("sentinel","latest","history","analytics","daily_stock","discovery"):
        p.route("**/data/"+key+".json*",payload)
    try:
        p.goto(base+"#/tab/funds?section=fund-list",wait_until="domcontentloaded")
        q("[data-company-list]").wait_for()
        with p.expect_request("**/data/sentinel.json*"):pass
        core.clear()
        with p.expect_request("**/data/sentinel.json*"):
            p.evaluate("window.dispatchEvent(new Event('online'))")
        with p.expect_request("**/data/sentinel.json*"):pass
        assert not core
        q(".fd-filters [type=search]").fill("007339")
        q('[data-fund="check:007339"]').click()
        q("[data-ic-budget]").fill("219")
        batch="ui-test-batch"
        q('#btn-refresh[data-sync="pending"]').wait_for()
        assert q("[data-ic-budget]").input_value()=="219" and not core
        q("[data-ic-close]").click()
        q('#fund-list[data-batch="ui-test-batch"]').wait_for()
        assert q(".fd-filters [type=search]").input_value()=="007339"
        assert q(".fd-product").count()==1
        assert sorted(k for k in core if k in ("latest.json","history.json","analytics.json"))==["analytics.json","history.json","latest.json"]
        print("Auto refresh OK: unchanged batch skipped, edit protected, new batch applied once",flush=True)
    finally:
        ctx.close()

def check_storage(browser, base):
    """Two tabs use one synthetic list, never a user's browser profile."""
    assert base.startswith("http://127.0.0.1:")
    ctx=browser.new_context(viewport={"width":390,"height":844},service_workers="block")
    ctx.add_init_script("localStorage.setItem('gfr_v3_disclaimer_ok','1');localStorage.setItem('gfr_v4_poll_ms','0')")
    ctx.set_default_timeout(6500)
    a,b=ctx.new_page(),ctx.new_page()
    def saved():
        return a.evaluate("JSON.parse(localStorage.getItem('gfr_fund_book_v1'))")
    def entry(page,code):
        page.locator(".fs-find input").fill(code)
        page.locator(f'[data-suggestions] [data-fund="check:{code}"]').click()
        return page.locator("[data-ic-form]")
    try:
        for p in (a,b):
            p.goto(base,wait_until="domcontentloaded")
            p.locator(".fs-find input").wait_for()
        first=entry(a,"007339")
        second=entry(b,"007364")
        first.locator("[name=status]").select_option("capped")
        first.locator("[name=limit]").fill("12.34")
        a.locator('[data-ic-step="-1"]').click()
        assert first.locator("[name=limit]").input_value()==""
        a.locator('[data-ic-step="1"]').click()
        assert first.locator("[name=limit]").input_value()=="12.34"
        first.locator("[type=submit]").click()
        b.locator('[data-fund="reread"]').wait_for()
        second.locator("[type=submit]").click()
        assert "没有覆盖" in second.locator("[role=status]").inner_text()
        assert [row["code"] for row in saved()["rows"]]==["007339"]
        b.once("dialog",lambda dialog:dialog.accept())
        b.locator('[data-fund="reread"]').click()
        second=entry(b,"007364")
        second.locator("[type=submit]").click()
        assert [row["code"] for row in saved()["rows"]]==["007339","007364"]
        b.locator("[data-ic-close]").click()
        b.locator(".rd-examples > summary").click()
        b.locator("#fund-book [name=incoming]").fill("235")
        b.locator("#fund-book [data-guide] .fd-actions button").click()
        assert saved()["guide"]["budget"]==235
        b.evaluate("location.hash='#/tab/funds?section=fund-review'")
        b.locator(".fd-tracking summary").click()
        b.locator("[data-events] [name=date]").fill("2025-01-02")
        b.locator("[name=eventAmount]").fill("83")
        b.locator("[data-events] .btn-primary").click()
        assert saved()["guide"]["budget"]==235 and len(saved()["events"])==1
        print("Fund storage OK: draft isolation, stale write blocked, reload, cash flow and budget",flush=True)
    finally:
        ctx.close()
