"""Exercise imports in a clean, local browser context. No real holdings or screenshots."""
import io
import json
import zipfile


def sheet(formula=False):
    stream=io.BytesIO()
    with zipfile.ZipFile(stream,"w",zipfile.ZIP_DEFLATED) as z:
        z.writestr("xl/workbook.xml",'<workbook xmlns:r="urn:r"><sheets><sheet r:id="a"/></sheets></workbook>')
        z.writestr("xl/_rels/workbook.xml.rels",'<Relationships><Relationship Id="a" Target="worksheets/sheet1.xml"/></Relationships>')
        z.writestr("xl/sharedStrings.xml",'<sst><si><t>基金代码</t></si></sst>')
        z.writestr("xl/worksheets/sheet1.xml",'<worksheet><sheetData>'
            '<row><c r="A1" t="s"><v>0</v></c><c r="C1" t="inlineStr"><is><t>持有金额（元）</t></is></c></row>'
            '<row><c r="A2"><v>7339</v></c><c r="C2">'+('<f>SUM(1,2)</f>' if formula else '')+
            '<v>70.25</v></c></row></sheetData></worksheet>')
    return stream.getvalue()


def check_import(browser,base):
    assert base.startswith("http://127.0.0.1:")
    ctx=browser.new_context(viewport={"width":320,"height":800},is_mobile=True,has_touch=True,service_workers="block")
    p=ctx.new_page()
    p.set_default_timeout(8000)
    p.add_init_script("localStorage.setItem('gfr_v3_disclaimer_ok','1');localStorage.setItem('gfr_v4_poll_ms','0')")
    ocr=[]
    p.on("request",lambda r:ocr.append(r.url) if "/ocr/" in r.url else None)
    q=p.locator
    def upload(name,data):
        q('.fi-import input[type=file]').set_input_files(dict(name=name,mimeType="application/octet-stream",buffer=data))
    def saved():
        data = p.evaluate("JSON.parse(localStorage.getItem('gfr_fund_book_v1'))")
        if data:
            data.pop("importUndo", None)  # compare exported ledger fields
        return data
    def show():
        q('[data-fund=import]').click()
        q('.fi-drop').wait_for()
    try:
        p.goto(base,wait_until="domcontentloaded")
        show()
        upload("rows.xlsx",sheet())
        q('[data-fi-row]').wait_for()
        assert q('[data-key=code]').input_value()=="007339"
        assert not saved()
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
        q('[data-save]').click()
        first=saved()
        assert first["rows"][0]["amount"]==7025
        show()
        upload("formula.xlsx",sheet(True))
        q('[data-error]').wait_for()
        assert saved()==first
        q('[data-back]').click()
        upload("data.csv","基金代码,持有金额\n007339,100.05\n110020,5".encode("gb18030"))
        q('[data-fi-row]').first.wait_for()
        assert not q('[data-use]').first.is_checked()
        q('[data-use]').first.check()
        p.once("dialog",lambda d:d.dismiss())
        q('[data-save]').click()
        assert saved()==first
        p.once("dialog",lambda d:d.accept())
        q('[data-save]').click()
        assert [r["amount"] for r in saved()["rows"]]==[10005,500]
        show()
        q('[data-start] summary').click()
        q('.fi-import textarea').fill('代码\t持有金额\n007364\t8.50')
        q('[data-parse]').click()
        q('[data-save]').click()
        assert len(saved()["rows"])==3
        show()
        upload("test.json",json.dumps(first).encode())
        q('[data-save]').wait_for()
        assert len(saved()["rows"])==3
        p.once("dialog",lambda d:d.accept())
        q('[data-save]').click()
        assert saved()==first
        show()
        records=[f"{100000+i}\t样本{i}号\t1.00" for i in range(1,22)]
        records[3:5]=["\t华夏沪深300ETF联接…\t12.34","\t华夏沪深300ETF联接…\t23.45"]
        upload("list.tsv",("基金代码\t基金名称\t持有金额\n"+"\n".join(records)).encode())
        q('[data-problem]').wait_for()
        q('[data-add]').click()
        assert q('[data-use]').count()==22 and not q('[data-use]').last.is_checked()
        assert q('[data-problem]').get_attribute('data-problem')=='3,4' and q('[data-save]').is_disabled()
        assert q('.fi-import').evaluate('d=>d.scrollWidth<=d.clientWidth+1')
        q('[data-skip]').click()
        assert q('[data-save]').is_enabled() and q('[data-use]:checked').count()==19
        for i in (3,4):
            q('[data-use]').nth(i).check()
        q('[data-only="4"]').click()
        assert not q('[data-use]').nth(3).is_checked() and q('[data-use]').nth(4).is_checked()
        assert q('[data-save]').is_enabled() and saved()==first
        q('[data-use]').nth(3).check()
        q('[data-jump="3"]').click()
        q('[data-fi-row]').nth(3).locator('[data-match="005658"]').click()
        assert q('[data-fi-row]').nth(4).locator('details').evaluate("el=>el.open")
        q('[data-fi-row]').nth(4).locator('[data-match="000051"]').click()
        assert q('[data-save]').is_enabled()
        q('[data-save]').click()
        assert [(r["code"],r["amount"]) for r in saved()["rows"][4:6]]==[("005658",1234),("000051",2345)]
        assert len(saved()["rows"])==22
        show()
        upload("current.tsv","基金名称\t持有金额\n华夏沪深300ETF联接…\t18.76".encode())
        q('[data-fi-row] summary').click()
        q('[data-match="005658"]').click()
        assert q('[data-use]').is_checked() and "更新 1 条" in q('[data-total]').text_content()
        p.once("dialog",lambda d:d.dismiss())
        q('[data-save]').click()
        assert saved()["rows"][4]["amount"]==1234
        p.once("dialog",lambda d:d.accept())
        q('[data-save]').click()
        assert len(saved()["rows"])==22 and saved()["rows"][4]["amount"]==1876
        current=saved()
        show()
        for flow in ("买入","卖出"):
            upload("trade.csv",f"基金代码,交易类型,金额\n005658,{flow},20".encode())
            q('[data-error]').wait_for()
            assert "流水" in q('[data-error]').inner_text() and not q('[data-fi-row]').count()
            assert saved()==current
            q('[data-back]').click()
        upload("broken.json",b'{"version":1,"rows":null}')
        q('[data-error]').wait_for()
        assert saved()==current
        q('[data-back]').click()
        upload("amount.csv","基金代码,金额\n007339,40\n999999,2".encode())
        q('[data-meaning]').wait_for()
        assert not q('[data-use]:checked').count() and q('[data-save]').is_disabled()
        q('[data-meaning]').check()
        assert q('[data-use]:checked').count()==1 and q('[data-use]').last.is_checked()
        q('[data-meaning]').uncheck()
        assert not q('[data-use]:checked').count() and q('[data-save]').is_disabled()
        assert saved()==current
        q('[data-close]').click()
        p.evaluate("sessionStorage.removeItem('gfr_import_v1')")
        show()
        q('[data-start] summary').click()
        q('.fi-import textarea').fill('007364，009051、161125')
        q('[data-parse]').click()
        q('[data-save]').click()
        candidates=saved()
        assert len(candidates["rows"])==25 and not any(r["amount"] for r in candidates["rows"][-3:])
        q('[data-fund=fill]').click()
        fields=q('.rd-fill [data-row]')
        assert fields.count()==3
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
        submit=q('.rd-fill [type=submit]')
        assert submit.is_disabled()
        fields.first.fill("11.111")
        assert submit.is_disabled()
        fields.first.fill("11.11")
        fields.last.fill("0.02")
        q('.rd-fill [name=target]').fill("11.12")
        assert submit.is_disabled() and "0.01" in q('.rd-fill output').inner_text()
        assert saved()==candidates
        q('.rd-fill [name=target]').fill("11.13")
        submit.click()
        updated=saved()
        assert [r["amount"] for r in updated["rows"][-3:]]==[1111,0,2]
        assert updated["rows"][:-3]==current["rows"] and not updated.get("events")
        p.reload(wait_until="domcontentloaded")
        p.once("dialog",lambda d:d.accept())
        q('[data-fund=undo]').click()
        assert saved()==candidates
        assert not ocr
        print("Import OK: XLSX, CSV, paste, JSON, duplicates and no eager OCR",flush=True)
    finally:
        ctx.close()


def check_recovery(browser,base,width=390,dest=None):
    ctx=browser.new_context(viewport={"width":width,"height":845},is_mobile=width<700,
                            has_touch=width<700,service_workers="block")
    p=ctx.new_page()
    p.set_default_timeout(18000)
    p.add_init_script("localStorage.setItem('gfr_v3_disclaimer_ok','1');localStorage.setItem('gfr_v4_poll_ms','0')")
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    q=p.locator
    def snapshot():
        data = p.evaluate("JSON.parse(localStorage.getItem('gfr_fund_book_v1'))")
        if data:
            data.pop("importUndo", None)  # compare exported ledger fields
        return data
    def accept():
        p.once('dialog',lambda d:d.accept())
    def shot(label):
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1"),label
        if dest:p.screenshot(path=dest/(label+str(width)+'.png'))
    def paste(text):
        q('[data-fund=import]').click()
        q('[data-start] summary').click()
        q('.fi-import textarea').fill(text)
        q('[data-parse]').click()
        q('[data-fi-row]').first.wait_for()
    def check_resume():
        q('[data-fund=import]').click()
        q('[data-resume]').click()
        assert q('[data-key=amount]').nth(1).input_value()=="24.50"
        assert q('[data-target]').input_value()=="50"
        assert q('[data-save]').is_disabled()
    try:
        p.goto(base,wait_until="domcontentloaded")
        paste("基金代码,持有金额\n007339,10\n110020,23.50\n007364,15")
        q('[data-row-find]').fill('110020')
        assert q('[data-fi-row]:visible').count()==1
        q('[data-key=amount]').nth(1).fill('24.50')
        q('[data-clear-filter]').click()
        q('[data-target]').fill('50')
        assert '少 0.50' in q('[data-difference]').inner_text()
        assert q('[data-save]').is_disabled() and not snapshot()
        q('[data-close]').click()
        check_resume()
        p.reload(wait_until='domcontentloaded')
        check_resume()
        q('[data-accept-diff] input').check()
        assert q('[data-save]').is_enabled()
        q('[data-target]').fill('49.50')
        assert '相符' in q('[data-difference]').inner_text()
        q('[data-highlight]').click()
        shot("balance")
        q('[data-save]').click()
        original=snapshot()
        assert [r["amount"] for r in original['rows']]==[1000,2450,1500]
        assert not p.evaluate("sessionStorage.getItem('gfr_import_v1')")
        assert q('[data-fund=undo]').is_visible()
        shot("portfolio")
        paste("代码,金额\n110020,40\n007364,20")
        assert q('[data-save]').is_disabled()
        assert not q('[data-use]:checked').count()
        q('[data-meaning]').check()
        q('[data-choose-existing]').click()
        assert "70.00" in q('[data-after]').inner_text()
        accept()
        q('[data-save]').click()
        assert len(snapshot()['rows'])==3 and snapshot()['rows'][1]['amount']==4000
        p.reload(wait_until="domcontentloaded")
        q('[data-fund=undo]').wait_for()
        p.once('dialog',lambda d:d.dismiss())
        q('[data-fund=undo]').click()
        assert snapshot()['rows'][1]['amount']==4000
        accept()
        q('[data-fund=undo]').click()
        assert snapshot()==original and not q('[data-fund=undo]').count()
        q('[data-fund=record]').click()
        q('[data-events] [name=date]').fill("2022-01-01")
        assert q('[data-events] [name=eventAmount]').input_value()=='49.5'
        q('[data-events] .btn-primary').click()
        q('[data-events] [name=date]').fill("2023-01-02")
        q('[data-events] [name=eventAmount]').fill("59.50")
        q('[data-events] .btn-primary').click()
        q('.fd-trend').wait_for()
        assert "+10.00" in q('.fd-trend [data-net]').inner_text()
        q('.fd-trend input').press("Home")
        assert q('[data-index-day]').inner_text()=="2022-01-01"
        q('.fd-trend input').press("End")
        assert q('[data-index-day]').inner_text()=="2023-01-02"
        q('.fd-trend').evaluate("n=>n.scrollIntoView({block:'center'})")
        plot=q(".fd-trend svg")
        plot.click(position={"x":2,"y":10})
        assert q("[data-index-day]").inner_text()=="2022-01-01"
        assert q(".fd-trend .fx-cursor").evaluate("e=>e.style.left")=="0%"
        q(".fd-trend input").press("End")
        assert q(".fd-trend .fx-cursor").evaluate("e=>e.style.left")=="100%"
        shot("returns")
        p.evaluate("location.hash='#/tab/funds?section=fund-book'")
        q('[data-fund=research]').click()
        q('.ic-evidence').wait_for()
        assert q('[data-ic-fund]').is_visible()
        q('[data-ic-close]').click()
        assert not errors,errors
        print("Recovery, reconciliation, update, undo, recorded returns and research OK",width,flush=True)
    finally:
        ctx.close()


def check_png(browser,base,dest=None,other=False):
    import base64
    p=browser.new_page(viewport={"width":390,"height":844},is_mobile=True,has_touch=True,service_workers="block")
    p.set_default_timeout(35000)
    errors=[]
    calls=[]
    p.on("pageerror",lambda err:errors.append(str(err)[:160]))
    p.on("request",lambda r:calls.append(r) if r.url.startswith("http") else None)
    p.add_init_script("localStorage.setItem('gfr_v3_disclaimer_ok','1');localStorage.setItem('gfr_v4_poll_ms','0')")
    if base.startswith("file:"):
        p.route("http**://**/*",lambda r:r.abort())
    q=p.locator
    try:
        p.goto(base,wait_until="domcontentloaded")
        q('[data-fund=import]').click()
        q(".fi-drop").wait_for()
        img=p.evaluate("""()=>{
          const c=document.createElement("canvas");c.width=1080;c.height=1240;
          const ctx=c.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,1080,1240);
          function write(t,x,y,color="#202020",size=42){
            ctx.fillStyle=color;ctx.font=size+'px "Microsoft YaHei"';ctx.fillText(t,x,y);
          }
          write("总金额",474,70);write("350.18",436,148,"#111",63);
          const rows=[["易方达沪深","300ETF联接A","123.45","+5.69"],["华夏中证","A500ETF联接A","51.23","-1.28"],
              ["摩根标普500指","数(QDII)C","11.76","+1.77"],["广发纳斯达克","100ETF联接...","35.21","+0.88"],["广发纳斯达克","100ETF联接...","128.53","-0.24"]];
          rows.forEach(([a,b,m,g],i)=>{
            const y=262+i*203;
            write(a,60,y);write(b,60,y+57);write(m,545,y);write("-0.09",563,y+57,"#009974",39);
            write(g,880,y,g[0]==="+"?"#e43b4d":"#009974");write("2.36%",860,y+57,"#dd3243",39);
            ctx.fillStyle="#f2f2f2";ctx.fillRect(55,y+114,985,2);
          });
          return c.toDataURL("image/png");
        }""")
        assert not any('reader.bin' in r.url for r in calls)
        q(".fi-import input[type=file]").set_input_files(dict(name='sample.png',mimeType='image/png',buffer=base64.b64decode(img.split(',')[1])))
        q('[data-review]').wait_for()
        if other:
            assert p.evaluate("JSON.parse(document.getElementById('local-fund-book').textContent).rows.length")>0
            assert q('[data-fi-row]').count()==5
        else:
            assert q('[data-fi-row]').count()==5,q('[data-key=name]').evaluate_all("els=>els.map(e=>e.value)")
            assert q('[data-target]').input_value()=="350.18"
            assert q('[data-problem]').get_attribute('data-problem')=='3,4'
            q('[data-highlight]').click()
            if dest:p.screenshot(path=dest/"conflict.png")
            q('[data-scope]').select_option("issues")
            assert q('[data-fi-row]:visible').count()==2
            q('[data-clear-filter]').click()
            q('[data-jump="3"]').click()
            q('[data-fi-row]').nth(3).locator('[data-match="006479"]').click()
            q('[data-fi-row]').nth(4).locator('[data-match="270042"]').click()
            assert q("[data-save]").is_disabled()
            q('[data-close]').click()
            q('[data-fund=import]').click()
            q('[data-resume]').click()
            assert q('[data-key=code]').nth(4).input_value()=="270042"
            assert not q('[data-verified]').is_checked()
            q('[data-verified]').check()
            if not q('[data-save]').is_enabled():
                raise AssertionError(q('.fi-check').inner_text())
            q('[data-save]').click()
            q('[data-fund=undo]').wait_for()
            entries=p.evaluate("JSON.parse(localStorage.getItem('gfr_fund_book_v1')).rows")
            assert len(entries)==5 and sum(r["amount"] for r in entries)==35018
            assert entries[3]["code"]=='006479' and entries[4]["code"]=='270042'
            assert not p.evaluate("sessionStorage.getItem('gfr_import_v1')")
        assert not errors and all(r.method=="GET" for r in calls),errors
        if base.startswith("file:"):assert not calls
        print("PNG verified, local image processing, no upload",flush=True)
    finally:
        p.close()
