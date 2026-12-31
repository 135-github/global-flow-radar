import {escHtml as h} from "../format.js";
import {groups,readBook} from "../fundBook.js";
import {decodeList,splitList,tableDrafts,pictureDrafts,prepareDraft,mergeDrafts} from "../fundImport.js";
import {placeTool} from "./fundShelf.js";

const accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp,.xlsx,.csv,.tsv,.txt,.json";
const template="基金代码,基金名称,持有金额（元）,持有收益（元）,昨日收益（元）";
const yuan=n=>(n/100).toLocaleString("zh-CN",{minimumFractionDigits:2,maximumFractionDigits:2});
const picture=f=>/\.(png|jpe?g|webp)$/i.test(f.name)||/^image\/(jpeg|png|webp)$/.test(f.type);
const field=(key,label,d,attrs="")=>`<label class="fi-${key}">${label}<input data-key="${key}" value="${h(d[key])}" ${attrs}></label>`;

function card(d,i,book,catalog){
  const matches=!d.code&&d.name.length>=2?catalog.filter(r=>r.group===d.group&&r.name.startsWith(d.name.slice(0,2))):[];
  const existing=book.rows.find(r=>d.code?r.code===d.code:r.name===d.name);
  const uncertain=!d.code||!d.amount||d.group==="other"||/[.…]{2}/.test(d.name);
  return `<article data-fi-row>
    <div class="fi-rowhead"><label><input type="checkbox" data-use ${existing?"":"checked"}>第 ${i+1} 条</label>
    <small data-info>${existing?"已有记录 · 默认跳过":uncertain?"需补充核对":"新增"}</small></div>
    <div class="fi-cells">
      ${field("name","基金名称",d,'maxlength="80"')}
      ${field("code","六位代码",d,'inputmode="numeric" placeholder="待核对"')}
      <label class="fi-group">方向<select data-key="group">${Object.entries(groups).map(([k,[name]])=>
        `<option value="${k}" ${d.group===k?"selected":""}>${name}</option>`).join("")}</select></label>
      ${field("amount","持有金额",d,'inputmode="decimal" placeholder="留空为候选"')}
      ${field("gain","持有收益",d)}
      ${field("yesterday","昨日收益",d)}
    </div>
    ${matches.length?`<details class="fi-match"><summary>核对同方向的份额</summary>${matches.map(r=>
      `<button class="ctrl-btn" data-match="${r.code}">${h(r.name)} · ${r.code}</button>`).join("")}</details>`:""}</article>`;
}

async function readFile(file){
  if(file.size>5*1024*1024)throw Error("表格请控制在 5 MB 以内。");
  const bytes=new Uint8Array(await file.arrayBuffer());
  if(/\.xlsx$/i.test(file.name)){
    const {firstSheet}=await import("../fundSheet.js");
    return {rows:tableDrafts(await firstSheet(bytes))};
  }
  if(file.size>512000)throw Error("文本或备份请控制在 500 KB 以内。");
  const text=decodeList(bytes);
  if(/\.json$/i.test(file.name))return {backup:readBook(text)};
  if(!/\.(csv|tsv|txt)$/i.test(file.name))throw Error("不支持此格式。旧版 XLS 请另存为 XLSX 或 CSV。");
  return {rows:tableDrafts(splitList(text))};
}

export function openImport(host,trigger,book,catalog,commit){
  const dialog=document.createElement("dialog");
  dialog.className="fi-import";
  dialog.setAttribute("aria-label","导入基金清单");
  dialog.innerHTML=`<header><h2>导入清单</h2><button class="ctrl-btn" data-close>关闭</button></header>
    <div data-start>
      <button class="fi-drop" data-browse><b>选择截图或清单</b><span>PNG · JPG · WebP　/　XLSX · CSV · TSV · TXT · JSON</span></button>
      <input type="file" hidden multiple accept="${accept}" aria-label="选择基金清单">
      <p>支持拖放或粘贴截图。每次最多 6 张，每张不超过 12 MB。图片只在本机识别，不上传、不保存原图。</p>
      <p>表格读取首张可见工作表，金额单位为元。JSON 用于恢复本站完整备份。</p>
      <details><summary>粘贴表格或下载模板</summary>
        <textarea rows="5" aria-label="粘贴基金表格" placeholder="${template}"></textarea>
        <div class="fi-buttons"><button class="btn-primary" data-parse>预览表格</button><button class="ctrl-btn" data-template>下载 CSV 模板</button></div>
      </details>
    </div>
    <div data-progress role="status"></div>
    <section data-review hidden></section>
    <div data-error role="alert"></div>
    <div class="fi-buttons"><button data-back class="ctrl-btn" hidden>重新选择</button>
      <button data-save class="btn-primary" hidden>确认导入</button></div>`;
  const q=sel=>dialog.querySelector(sel);
  const start=q("[data-start]"),review=q("[data-review]"),error=q("[data-error]"),progress=q("[data-progress]");
  const save=q("[data-save]"),back=q("[data-back]"),input=q("[type=file]");
  let task,backup,isImage=false;
  const urls=[];
  const controller=new AbortController();
  function clean(){
    task?.abort();task=null;
    for(const url of urls)URL.revokeObjectURL(url);
    urls.length=0;
    input.value="";backup=null;isImage=false;
  }
  function reset(){
    clean();
    start.hidden=false;save.hidden=back.hidden=review.hidden=true;
    progress.textContent=error.textContent=review.textContent="";
  }
  function chosen(){
    const list=[];
    review.querySelectorAll("[data-fi-row]").forEach((el,index)=>{
      if(!el.querySelector("[data-use]").checked)return;
      const draft=Object.fromEntries([...el.querySelectorAll("[data-key]")].map(node=>[node.dataset.key,node.value.trim()]));
      if(isImage&&!draft.amount)throw Error("第 "+(index+1)+" 条未识别到金额，请对照原图补填或取消勾选。");
      list.push({index,draft});
    });
    return mergeDrafts(book,list,catalog);
  }
  function totals(){
    error.textContent="";
    const out=q("[data-total]");
    if(!out)return;
    try{
      const {added,updated,total}=chosen();
      out.textContent="新增 "+added+" 条 · 更新 "+updated+" 条 · 已选 "+yuan(total)+" 元";
      save.disabled=isImage&&!q("[data-verified]").checked;
    }catch(e){
      out.textContent=e.message;
      save.disabled=true;
    }
  }
  function preview({rows,backup:restore,missed=0}){
    if(rows?.length>200)throw Error("最多导入 200 条，请分批核对。");
    backup=restore;
    progress.textContent="";
    review.hidden=save.hidden=false;
    save.disabled=false;
    if(restore){
      review.innerHTML=`<h3>恢复完整备份</h3>
      <p>备份中有 ${restore.rows.length} 条基金、${restore.events.length} 条复利记录。恢复将替换当前 ${book.rows.length} 条基金、配置和复利记录。</p>
      <details><summary>核对备份明细</summary>${restore.rows.map(r=>`<p>${h(r.code)} ${h(r.name)} · ${yuan(r.amount)} 元</p>`).join("")}</details>`;
      save.textContent="恢复备份";
      return;
    }
    save.textContent="确认导入";
    const directory=catalog.concat(book.rows);
    const data=rows.map(r=>prepareDraft(r,r.code?directory:catalog));
    review.innerHTML=`<h3>${data.length?"核对 "+data.length+" 条记录":"未读到持仓，请裁剪到清单区域或手动补录"}</h3>
      <p>同代码勾选后按新金额更新，不重复累加。其他持仓、配置与复利记录保留。</p>
      ${isImage?`<p>请对照原图核实小数点、正负号和 A/C 份额。被截断的名称请补全。识别可能漏行，金额变化时未填写的收益会清空。${missed?"其中 "+missed+" 张未识别到持仓。":""}</p>
      <details class="fi-images"><summary>查看原图 · ${urls.length} 张</summary>${urls.map((url,i)=>`<img src="${url}" alt="第 ${i+1} 张待核对截图">`).join("")}</details>`:
      "<p>新记录金额留空时，仅作为候选。已有记录金额变化时，未填写的收益会清空。</p>"}
      <div class="fi-list">${data.map((d,i)=>card(d,i,book,catalog)).join("")}</div>
      <button data-add class="ctrl-btn">＋ 补一条</button>
      <p role="status" data-total></p>
      ${isImage?'<label class="fi-confirm"><input data-verified type="checkbox">已核对所选基金、份额和金额</label>':""}`;
    q("[data-add]").onclick=()=>{
      const list=q(".fi-list");
      if(list.children.length>=200)return;
      list.insertAdjacentHTML("beforeend",card(prepareDraft({},catalog),list.children.length,book,catalog));
      list.lastElementChild.querySelector("[data-key]").focus();
      if(isImage)q("[data-verified]").checked=false;
      totals();
    };
    totals();
  }
  async function load(files,text){
    if(start.hidden)return;
    reset();
    task=new AbortController();
    const {signal}=task;
    start.hidden=true;back.hidden=false;
    progress.textContent="读取清单…";
    try{
      let result;
      if(text!==undefined)result={rows:tableDrafts(splitList(text))};
      else if(files.length&&files.every(picture)){
        if(files.length>6||files.some(f=>f.size>12*1024*1024)||files.reduce((s,f)=>s+f.size,0)>36*1024*1024)
          throw Error("一次最多 6 张，单张不超过 12 MB，总计不超过 36 MB。");
        isImage=true;
        const {scanFiles}=await import("../fundOcr.js");
        signal.throwIfAborted();
        const scans=await scanFiles(files,signal,msg=>{if(!signal.aborted)progress.textContent=msg;});
        signal.throwIfAborted();
        const images=scans.map(pictureDrafts);
        for(const file of files)urls.push(URL.createObjectURL(file));
        const rows=images.flat();
        result={rows,missed:images.filter(p=>!p.length).length};
      }else if(files.length===1)result=await readFile(files[0]);
      else throw Error("每次请选择一份表格、一个备份或一组截图。");
      if(!signal.aborted&&dialog.open)preview(result);
    }catch(e){
      if(signal.aborted)return;
      progress.textContent="";
      error.textContent=e instanceof SyntaxError||e instanceof RangeError||e instanceof TypeError||e instanceof DOMException?
        "无法读取，请检查文件格式。可以改用 CSV 或粘贴表格。":e.message;
    }
  }
  q("[data-close]").onclick=()=>dialog.close();
  q("[data-browse]").onclick=()=>input.click();
  input.onchange=()=>{if(input.files.length)load(Array.from(input.files));};
  q("[data-parse]").onclick=()=>load([],q("textarea").value);
  q("[data-template]").onclick=()=>{
    const a=document.createElement("a");
    a.href=URL.createObjectURL(new Blob(["\uFEFF"+template+"\r\n"],{type:"text/csv;charset=utf-8"}));
    a.download="基金导入模板.csv";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
  };
  dialog.ondragover=e=>e.preventDefault();
  dialog.ondrop=e=>{e.preventDefault();if(e.dataTransfer.files.length)load(Array.from(e.dataTransfer.files));};
  document.addEventListener("paste",e=>{
    if(!dialog.open||start.hidden||!e.clipboardData.files.length||!dialog.contains(e.target))return;
    e.preventDefault();load(Array.from(e.clipboardData.files));
  },{signal:controller.signal});
  review.onclick=e=>{
    const button=e.target.closest("[data-match]");
    if(!button)return;
    const row=button.closest("[data-fi-row]");
    const match=catalog.find(r=>r.code===button.dataset.match);
    for(const k of ["code","name","group"])row.querySelector('[data-key="'+k+'"]').value=match[k];
    button.closest("details").open=false;
    row.querySelector('[data-key="code"]').dispatchEvent(new Event("input",{bubbles:true}));
  };
  review.oninput=e=>{
    const row=e.target.closest("[data-fi-row]");
    if(row){
      const code=row.querySelector('[data-key="code"]').value.trim();
      const found=code&&book.rows.find(r=>r.code===code);
      row.querySelector("[data-info]").textContent=found?"已有 "+yuan(found.amount)+" 元 · 勾选更新":"待核对";
      if(e.target.dataset.key==="code"&&found)row.querySelector("[data-use]").checked=false;
      if(isImage)q("[data-verified]").checked=false;
    }
    totals();
  };
  back.onclick=()=>{reset();q("[data-browse]").focus();};
  save.onclick=()=>{
    if(!dialog.open||save.disabled)return;
    try{
      if(backup){
        if(confirm("恢复将替换当前清单、配置和复利记录。确认继续？"))commit(backup,true,"已恢复 "+backup.rows.length+" 条基金记录。");
      }else{
        const {next,added,updated}=chosen();
        if(updated&&!confirm("确认按新金额更新 "+updated+" 条已有记录？"))return;
        commit(next,false,"已新增 "+added+" 条，更新 "+updated+" 条。");
      }
    }catch(e){error.textContent=e.message;}
  };
  dialog.onclose=()=>{controller.abort();clean();dialog.remove();};
  placeTool(dialog,host,trigger);
}
