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
        return p.evaluate("JSON.parse(localStorage.getItem('gfr_fund_book_v1'))")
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
        assert not ocr
        print("Import OK: XLSX, CSV, paste, JSON, duplicates and no eager OCR",flush=True)
    finally:
        ctx.close()
