import {formatFen as yuan} from "../fundMath.js";
import {escHtml as h} from "../format.js";
import {groups,readBook,buckets,historyLimit,positionChanges,summary} from "../fundBook.js";
import {decodeList,splitList,readHoldings,pictureDrafts,draftReader,draftInspector,repeatedDrafts,untouchedHoldings,settleReview} from "../fundImport.js";
import {importSession} from "../storage/importSession.js";
import {reconcileBalance,pictureTotal} from "../fundImport.js";
import {placeTool} from "./fundShelf.js";

const accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp,.xlsx,.csv,.tsv,.txt,.json";
const template="基金代码,基金名称,持有金额（元）,持有收益（元）,昨日收益（元）";
const picture=f=>/\.(png|jpe?g|webp)$/i.test(f.name)||/^image\/(jpeg|png|webp)$/.test(f.type);
const field=(key,label,d,attrs="")=>`<label class="fi-${key}">${label}<input data-key="${key}" value="${h(d[key])}" ${attrs}></label>`;

function card(d,i,book,catalog,strip=""){
  const exact=book.rows.map((r,index)=>({r,index})).filter(({r})=>!d.code&&!r.code&&
    r.group===d.group&&r.name.normalize("NFKC")===d.name.normalize("NFKC"));
  const same=exact.length===1?exact[0].index:-1;
  const related=book.rows.flatMap((r,idx)=>r.group===d.group&&(!d.code||d.code===r.code||r.name===d.name)?
    [`<option value="${idx}" ${idx===same?"selected":""}>${h(r.name)} · ${r.code||"代码待核"} · 原 ${yuan(r.amount)} 元</option>`]:[]);
  const matches=d.name.length>=2?catalog.filter(r=>r.group===d.group&&r.name.startsWith(d.name.slice(0,2))):[];
  const existing=book.rows.find(r=>d.code?r.code===d.code:r.name.normalize("NFKC")===d.name.normalize("NFKC"));
  const uncertain=!d.code||!d.amount||d.group==="other"||/[.…]{2}/.test(d.name);
  return `<article data-fi-row>
    <div class="fi-rowhead"><label><input type="checkbox" data-use ${existing?"":"checked"}>第 ${i+1} 条</label>
    <small data-info>${existing?"已有记录 · 默认跳过":uncertain?"需补充核对":"新增"}</small></div>
    ${strip}
    ${related.length?`<label class="fi-existing">对应本机持仓<select data-map><option value="">按代码核对或新增</option>${related.join("")}</select></label>`:""}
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
    return readHoldings(await firstSheet(bytes));
  }
  if(file.size>512000&&!/\.json$/i.test(file.name))throw Error("文本请控制在 500 KB 以内，备份可达 5 MB。");
  const text=decodeList(bytes);
  if(/\.json$/i.test(file.name))return {backup:readBook(text)};
  if(!/\.(csv|tsv|txt)$/i.test(file.name))throw Error("不支持此格式。旧版 XLS 请另存为 XLSX 或 CSV。");
  return readHoldings(splitList(text));
}

export function openImport(host,trigger,book,catalog,commit){
  const dialog=document.createElement("dialog");
  dialog.className="fi-import";
  dialog.setAttribute("aria-label","导入基金清单");
  dialog.innerHTML=`<header><h2>导入清单</h2><button class="ctrl-btn" data-close>关闭</button></header>
    <div data-start>
      <div data-recovery hidden><strong></strong>
        <div class="fi-actions"><button class="btn-primary" data-resume>继续上次核对</button><button class="ctrl-btn" data-discard>清除草稿</button></div>
      </div>
      <button class="fi-drop" data-browse><b>选择截图或清单</b><span>PNG · JPG · WebP　/　XLSX · CSV · TSV · TXT · JSON</span></button>
      <input type="file" hidden multiple accept="${accept}" aria-label="选择基金清单">
      <p>支持拖放或粘贴截图。每次最多 6 张，每张不超过 12 MB。图片只在本机识别，不上传、不保存原图。</p>
      <p>表格只读首张可见工作表。请用「持有金额」列，单位为元。买卖流水不能当持仓导入，JSON 仅用于恢复整本备份。</p>
      <details><summary>粘贴表格或下载模板</summary>
        <textarea rows="5" aria-label="粘贴基金表格" placeholder="${template}"></textarea>
        <div class="fi-buttons"><button class="btn-primary" data-parse>预览表格</button><button class="ctrl-btn" data-template>下载 CSV 模板</button></div>
      </details>
    </div>
    <div data-progress role="status"></div>
    <section data-review hidden></section>
    <div data-error role="alert"></div>
    <div class="fi-buttons fi-footer"><button data-back class="ctrl-btn" hidden>重新选择</button>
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
    offerDraft();
  }
  const session=importSession(Boolean(document.getElementById("local-fund-book")));
  let missedCount=0,needsAmount=false;
  function offerDraft(){
    const draft=session.read(),box=q("[data-recovery]");
    box.hidden=!draft;
    if(!draft)return;
    const when=new Date(draft.time).toLocaleTimeString("zh-CN",{hour:"2-digit",minute:"2-digit"});
    box.querySelector("strong").textContent=when+" 的未完成清单 · "+draft.rows.length+" 条";
    q("[data-resume]").onclick=()=>{
      if(session.read()?.time!==draft.time){offerDraft();return;}
      start.hidden=true;
      back.hidden=false;
      isImage=draft.image===true;
      preview({rows:draft.rows,ambiguous:!isImage&&draft.ambiguous!==false,resuming:true,target:String(draft.target||""),missed:Number(draft.missed)||0});
    };
    q("[data-discard]").onclick=()=>{
      if(!confirm("清除这份未完成的草稿？已保存的持仓不受影响。"))return;
      session.clear();offerDraft();
    };
  }
  function cacheDraft(items){
    const notice=q("[data-draft]");
    if(!notice||!items.length)return;
    const ok=session.write(items,isImage,q("[data-target]").value,missedCount,needsAmount);
    notice.textContent=ok?"草稿暂存 6 小时。原图和清仓勾选不保存。":
      "浏览器不允许暂存，请保持页面打开直到保存。";
  }
  const prepare=draftReader(catalog,book.rows);
  const inspect=draftInspector(book,catalog);
  const holdings=new Map(book.rows.filter(r=>r.code).map(r=>[r.code,r]));
  const fields=new WeakMap();
  function rowFields(el){
    if(!fields.has(el)){
      const inputs=[...el.querySelectorAll("[data-key]")].map(node=>[node.dataset.key,node]);
      fields.set(el,{inputs,use:el.querySelector("[data-use]"),map:el.querySelector("[data-map]"),
        info:el.querySelector("[data-info]")});
    }
    return fields.get(el);
  }
  function showRows(){
    const search=q("[data-row-find]"),selector=q("[data-scope]");
    const text=search.value.trim().normalize("NFKC").toUpperCase();
    const rows=review.querySelectorAll("[data-fi-row]");
    let shown=0;
    rows.forEach((el,i)=>{
      const match=!text||text===String(i+1)||["name","code"]
        .map(k=>el.querySelector("[data-key="+k+"]").value).join(" ").normalize("NFKC").toUpperCase().includes(text);
      const visible=selector.value==="all"||selector.value==="issues"&&el.hasAttribute("data-invalid")||
        selector.value==="skip"&&!el.querySelector("[data-use]").checked||
        selector.value==="old"&&el.hasAttribute("data-existing");
      const hide=!visible||!match;
      if(el.hidden!==hide)el.hidden=hide;
      if(!hide)shown++;
    });
    q("[data-count]").textContent=shown?("显示 "+shown+" / "+rows.length+" 条"):"没有匹配，试试其他名称或代码。";
    q("[data-clear-filter]").hidden=!text&&selector.value==="all";
  }
  function clearFilter(){
    q("[data-scope]").value="all";q("[data-row-find]").value="";
    showRows();
  }
  // Cache node references only. Re-read the actual inputs even on the final click.
  function allRows(rows=review.querySelectorAll("[data-fi-row]")){
    return Array.from(rows,(el,index)=>{
      const {inputs,map,use}=rowFields(el);
      const draft={};
      for(const [key,input] of inputs)draft[key]=input.value.trim();
      return {draft,matchIndex:map?.value?Number(map.value):undefined,use:use.checked,index,
        separate:el.hasAttribute("data-separate"),empty:el.hasAttribute("data-empty")};
    });
  }
  function checkBalance(total){
    const result=reconcileBalance(q("[data-target]").value,total);
    const output=q("[data-difference]"),guard=q("[data-accept-diff]");
    const delta=result?.difference;
    guard.hidden=!delta;
    output.textContent=!result?"":delta?
      "已选金额比清单总额"+(delta>0?"多 ":"少 ")+yuan(Math.abs(delta))+" 元。请检查漏行、重复和小数点。":"金额相符";
    output.classList.toggle("fi-warn",Boolean(delta));
    return !delta||guard.querySelector("input").checked;
  }

  const rowAt=index=>q(".fi-list").children[index];
  const unverify=()=>{
    if(isImage)q("[data-verified]").checked=false;
    q("[data-accept-diff] input").checked=false;
  };
  function issueCard(issue,items){
    const {indices,message,kind,field}=issue;
    const numbers=indices.map(i=>i+1).join("、");
    const lines=indices.map(index=>{
      const d=items.get(index).draft;
      const amount=d.amount?h(d.amount)+" 元":"金额待核对";
      const actions=indices.length<2?"":`<button class="ctrl-btn" data-only="${index}">只留第 ${index+1} 条</button>`;
      return `<div class="fi-problem-line">
        <span>第 ${index+1} 条 · ${h(d.name||"未填名称")}${d.code?" "+h(d.code):""} · ${amount}</span>
        <button class="ctrl-btn" data-jump="${index}" data-field="${field}">去核对</button>${actions}</div>`;
    }).join("");
    return `<div data-problem="${indices.join(",")}">
      <strong>第 ${numbers} 条 · ${h(message)}</strong>${lines}
      ${kind==="unnamed"?'<button class="ctrl-btn" data-separate-all>确为不同持仓，分别保留待核对</button>':""}
      </div>`;
  }
  // Only the checked rows can be cleared. Rebuild the checklist when the
  // imported set changes so an old tick cannot apply to another position.
  const exits=()=>[...review.querySelectorAll("[data-exit]:checked")].map(el=>Number(el.dataset.exit));
  function exitsPanel(entries){
    const box=q("[data-kept]");
    const records=untouchedHoldings(book,entries);
    box.hidden=!records.length;
    const key=records.map(x=>x.index).join(",");
    if(key!==box.dataset.ids){
      box.dataset.ids=key;
      box.querySelector("[data-exit-list]").innerHTML=records.map(({index,row})=>
        `<label><input type="checkbox" data-exit="${index}"><span>${h(row.name)}<small>${row.code||"未填代码"} · ${yuan(row.amount)} 元</small></span><b>已清仓</b></label>`).join("");
    }
  }
  function comparison(reviewed){
    const {next,untouched,retained,released}=reviewed;
    const count=exits().length;
    q("[data-kept] summary").textContent="未在所选记录中 · "+untouched.length+" 只，保留 "+yuan(retained)+" 元";
    q("[data-retained]").textContent=count?"确认清仓 "+count+" 只，共 "+yuan(released)+" 元。转为候选，移除对应的本机定投和补差设置。":"";
    const diff=positionChanges(book.rows,next.rows);
    const box=q("[data-changes]");
    box.hidden=!diff.changes.length;
    box.querySelector("summary").textContent="逐只查看 "+diff.changes.length+" 条持仓变化";
    const list=box.querySelector("div");
    // A closed details panel can contain hundreds of rows. Render the latest diff on demand.
    box.ontoggle=()=>{
      if(box.open&&!box.hidden)list.innerHTML=changeList(diff);
    };
    box.ontoggle();
    q("[data-after]").textContent="持仓总额   "+yuan(diff.a.total)+" → "+yuan(diff.b.total)+" 元";
  }
  function totals(){
    error.textContent="";
    const out=q("[data-total]");
    if(!out)return;
    const rows=review.querySelectorAll("[data-fi-row]");
    const all=allRows(rows);
    cacheDraft(all);
    const selected=all.filter(item=>item.use),items=new Map(selected.map(item=>[item.index,item]));
    const result=inspect(selected,{image:isImage});
    const {issues,blocked}=result;
    const copies=repeatedDrafts(selected);
    const collapse=q("[data-collapse]");
    collapse.hidden=!copies.length;
    collapse.textContent="跳过 "+copies.length+" 条完全重复的记录";
    const problems=q("[data-problems]");
    const skip=q("[data-skip]");
    let available=0;
    rows.forEach((el,i)=>{
      el.toggleAttribute("data-invalid",blocked.has(i));
      const d=items.get(i)?.draft;
      const code=all[i].draft.code;
      const found=book.rows[all[i].matchIndex]||holdings.get(code);
      el.toggleAttribute("data-existing",Boolean(found));
      if(found&&!d)available++;
      const {info}=rowFields(el);
      const label=!d?(found?"已有记录 · 已跳过，勾选可更新":"已跳过"):blocked.has(i)?"请处理":found?"原有 "+yuan(found.amount)+" 元 · 更新":
        el.hasAttribute("data-separate")?"单独保留 · 份额待核对":
        !d.code||d.group==="other"?"待核对":"新增";
      if(info.textContent!==label)info.textContent=label;
    });
    const choose=q("[data-choose-existing]");
    const awaiting=needsAmount&&!q("[data-meaning]").checked;
    choose.hidden=!available||awaiting;
    if(needsAmount)for(const field of review.querySelectorAll("[data-fi-row] input,[data-fi-row] select,[data-fi-row] button,[data-add]"))field.disabled=awaiting;
    choose.textContent="勾选已有的 "+available+" 条";
    if(!document.activeElement?.closest("[data-fi-row]")||document.activeElement.matches("[data-use]"))showRows();
    q("[data-highlight]").textContent=issues.length?"查看 "+blocked.size+" 条问题 ↓":"去确认 ↓";
    q("[data-highlight]").classList.toggle("fi-warn",!!issues.length);
    q("[data-difference]").textContent="";
    q("[data-accept-diff]").hidden=true;
    q("[data-after]").textContent="";
    q("[data-retained]").textContent="";
    q("[data-changes]").hidden=true;
    q("[data-kept]").hidden=true;
    if(issues.length||awaiting||!selected.length){
      q("[data-kept]").removeAttribute("data-ids");
      q("[data-exit-list]").replaceChildren();
    }
    problems.hidden=!issues.length;
    skip.hidden=!issues.length||blocked.size>=selected.length;
    if(awaiting){
      out.textContent="请先在上方确认金额含义，清单尚未改动。";
      q("[data-highlight]").textContent="核对金额含义 ↑";
      save.disabled=true;
      return;
    }
    if(issues.length){
      const ready=selected.length-blocked.size;
      const first=issues[0];
      problems.innerHTML=`<div class="fi-problem-title">需核对 ${blocked.size} 条 · 可导入 ${ready} 条</div>`+
        issueCard(first,items)+(issues.length>1?`<small>另有 ${issues.length-1} 处，处理后继续显示。</small>`:"");
      skip.textContent="跳过有问题的 "+blocked.size+" 条";
      out.textContent=ready?"跳过仅取消勾选，确认导入前可重新勾选。":"请先处理上方提示。";
      save.disabled=true;
      return;
    }
    problems.replaceChildren();
    try{
      if(result.entries.length)exitsPanel(result.entries);
      const settled=settleReview(book,result,exits());
      const {added,updated,total}=settled;
      const skipped=rows.length-selected.length;
      out.textContent="新增 "+added+" 条 · 更新 "+updated+" 条 · 已选 "+yuan(total)+" 元"+
        (skipped?" · 跳过 "+skipped+" 条":"");
      comparison(settled);
      save.disabled=!checkBalance(total)||isImage&&!q("[data-verified]").checked;
      if(isImage&&!q("[data-verified]").checked)out.textContent+="。请核对后勾选下方确认框。";
    }catch(e){
      out.textContent=e.message;
      save.disabled=true;
    }
  }
  function preview({rows,backup:restore,missed=0,resuming=false,target="",ambiguous=false}){
    needsAmount=ambiguous;
    missedCount=missed;
    if(rows?.length>200)throw Error("最多导入 200 条，请分批核对。");
    backup=restore;
    progress.textContent="";
    review.hidden=save.hidden=false;
    save.disabled=false;
    if(restore){
      review.innerHTML=`<h3>恢复完整备份</h3>
      <strong>持仓总额 ${yuan(book.rows.reduce((n,r)=>n+r.amount,0))} → ${yuan(restore.rows.reduce((n,r)=>n+r.amount,0))} 元</strong>
      <p>当前有 ${book.events?.length||0} 条复利记录、${book.journal?.length||0} 条观察记录。请核对前后笔数。下一次保存前可撤销恢复。</p>
      <p>备份中有 ${restore.rows.length} 条基金、${restore.events.length} 条复利记录、${restore.journal?.length||0} 条观察记录。恢复将替换当前 ${book.rows.length} 条基金、配置和复利记录。</p>
      <p>持仓变动记录 ${book.positions?.length||0} → ${restore.positions?.length||0} 份。恢复后以备份中的记录为准。</p>
      <details><summary>对照现有持仓</summary>${changeList(positionChanges(book.rows,restore.rows))}</details>
      <details><summary>核对备份明细</summary>${restore.rows.map(r=>`<p>${h(r.code)} ${h(r.name)} · ${yuan(r.amount)} 元</p>`).join("")}</details>`;
      save.textContent="恢复备份";
      return;
    }
    save.textContent="确认导入";
    const strip=i=>{
      const row=rows[i];
      if(!isImage||resuming||!Number.isFinite(row.y)||!urls[row.image])return "";
      return `<div class="fi-strip"><img alt="第 ${i+1} 条原图局部" src="${urls[row.image]}" style="margin-top:-${Math.max(0,row.y-.06)*100}%"></div>`;
    };
    const data=resuming?rows:rows.map(prepare);
    review.innerHTML=`<h3>${data.length?"核对 "+data.length+" 条记录":"未读到持仓，请裁剪到清单区域或手动补录"}</h3>
      ${needsAmount?'<div class="fi-meaning"><strong>这列金额代表什么？</strong><p>未找到明确的持仓市值列。如果是买入、卖出或收益，请重新选择持仓清单。</p><label class="fi-confirm"><input type="checkbox" data-meaning>确认金额是当前持有市值（元），勾选新记录</label></div>':""}
      <p>已有持仓默认跳过。勾选要更新的记录，同名不同份额请逐条指定。若已卖出，在下方「未在所选记录中」确认清仓。</p>
      ${isImage?`<p>请对照原图核实小数点、正负号和 A/C 份额。被截断的名称请补全。识别可能漏行，金额变化时未填写的收益会清空。${missed?"其中 "+missed+" 张未识别到持仓。":""}</p>
      ${resuming?"<p>已恢复文字草稿，请对照原图重新核对金额与代码。</p>":`<details class="fi-images"><summary>查看原图 · ${urls.length} 张</summary>${urls.map((url,i)=>`<img src="${url}" alt="第 ${i+1} 张待核对截图">`).join("")}</details>`}`:
      "<p>新记录金额留空时，仅作为候选。已有记录金额变化时，未填写的收益会清空。</p>"}
      <div class="fi-search">
        <input type="search" data-row-find aria-label="搜索导入行" placeholder="查行号、名称或代码">
        <select data-scope aria-label="筛选导入行">
          <option value="all">所有行</option><option value="issues">有问题</option>
          <option value="old">已有持仓</option><option value="skip">已跳过</option>
        </select>
      </div>
      <div class="fi-tools"><small data-count></small><button data-clear-filter class="ctrl-btn" hidden>清除筛选</button><button data-highlight class="ctrl-btn"></button></div>
      <div class="fi-list">${data.map((d,i)=>card(d,i,book,catalog,strip(i))).join("")}</div>
      <div data-problems hidden aria-live="polite"></div>
      <div class="fi-tools"><button data-add class="ctrl-btn">＋ 补一条</button>
        <button data-choose-existing class="ctrl-btn" hidden></button>
        <button data-collapse class="ctrl-btn" hidden></button>
        <button data-skip class="ctrl-btn" hidden></button></div>
      <section class="fi-check">
        <p role="status" data-total></p>
        <label>核对已选总额（选填）<input data-target inputmode="decimal" placeholder="填本次要导入的总金额"></label>
        <strong data-difference role="status"></strong>
        <label data-accept-diff class="fi-confirm" hidden><input type="checkbox">已核对差额，本次仅更新已选记录，其余持仓不变</label>
        <details data-kept hidden>
          <summary></summary>
          <p>没选中的旧持仓会保留。只勾选你已全部卖出或转出的基金。部分卖出请在上方填写剩余金额。此操作只修改本机清单。</p>
          <div data-exit-list></div>
        </details>
        <strong data-retained></strong>
        <strong data-after></strong>
        <details data-changes hidden><summary></summary><div></div></details>
      </section>
      <small data-draft></small>
      ${isImage?'<label class="fi-confirm"><input data-verified type="checkbox">已核对所选基金、份额和金额</label>':""}`;
    if(needsAmount){
      const meaning=q("[data-meaning]");
      for(const field of review.querySelectorAll("[data-use]"))field.checked=false;
      meaning.oninput=()=>{
        for(const row of review.querySelectorAll("[data-fi-row]")){
          row.querySelector("[data-use]").checked=meaning.checked&&!row.hasAttribute("data-existing")&&!row.hasAttribute("data-empty");
        }
      };
    }
    if(resuming){
      rows.forEach((row,i)=>{
        const el=rowAt(i);
        el.querySelector("[data-use]").checked=!needsAmount&&row.use;
        if(row.empty)el.setAttribute("data-empty","");
      });
    }
    q("[data-target]").value=target;
    if(target&&isImage&&!resuming)q("[data-target]").parentElement.firstChild.textContent="截图总额（请核实，可清空）";
    q("[data-clear-filter]").onclick=clearFilter;
    q("[data-collapse]").onclick=()=>{
      const redundant=repeatedDrafts(allRows().filter(item=>item.use));
      for(const i of redundant)rowAt(i).querySelector("[data-use]").checked=false;
      unverify();clearFilter();totals();
      q("[data-total]").scrollIntoView({block:"center"});
    };
    q("[data-choose-existing]").onclick=()=>{
      for(const use of review.querySelectorAll("[data-existing] [data-use]"))use.checked=true;
      clearFilter();unverify();totals();
    };
    q("[data-highlight]").onclick=()=>{
      const node=needsAmount&&!q("[data-meaning]").checked?q("[data-meaning]"):q("[data-problems]").hidden?q(".fi-check"):q("[data-problems]");
      node.scrollIntoView({block:"center",behavior:"instant"});
    };
    q("[data-add]").onclick=()=>{
      clearFilter();
      const list=q(".fi-list");
      if(list.children.length>=200){error.textContent="已满 200 条，请分批导入。";return;}
      list.insertAdjacentHTML("beforeend",card(prepare({}),list.children.length,book,catalog));
      const blank=list.lastElementChild;
      blank.setAttribute("data-empty","");
      blank.querySelector("[data-use]").checked=false;
      blank.querySelector("[data-key]").focus();
      unverify();
      totals();
    };
    totals();
  }
  async function load(files,text){
    if(start.hidden)return;
    if(session.read()&&!confirm("新清单读取成功后将替换本标签页的未完成草稿。继续吗？")){input.value="";return;}
    reset();
    task=new AbortController();
    const {signal}=task;
    start.hidden=true;back.hidden=false;
    progress.textContent="读取清单…";
    try{
      let result;
      if(text!==undefined)result=readHoldings(splitList(text));
      else if(files.length&&files.every(picture)){
        if(files.length>6||files.some(f=>f.size>12*1024*1024)||files.reduce((s,f)=>s+f.size,0)>36*1024*1024)
          throw Error("一次最多 6 张，单张不超过 12 MB，总计不超过 36 MB。");
        isImage=true;
        const {scanFiles}=await import("../fundOcr.js");
        signal.throwIfAborted();
        const scans=await scanFiles(files,signal,msg=>{if(!signal.aborted)progress.textContent=msg;});
        signal.throwIfAborted();
        const images=scans.map((s,image)=>pictureDrafts(s,true).map(row=>({...row,image})));
        for(const file of files)urls.push(URL.createObjectURL(file));
        const rows=images.flat();
        result={rows,target:scans.length===1?pictureTotal(scans[0]):"",missed:images.filter(p=>!p.length).length};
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
  function locate(row,field){
    if(row.hidden)clearFilter();
    const share=field==="share"?row.querySelector(".fi-match"):null;
    if(share)share.open=true;
    const target=share?.querySelector("summary")||row.querySelector(`[data-key="${field}"]`)||row.querySelector("[data-key=name]");
    target.scrollIntoView({block:"center",behavior:"instant"});
    target.focus({preventScroll:true});
  }
  review.onclick=e=>{
    const action=e.target.closest("[data-jump],[data-only],[data-separate-all],[data-skip]");
    if(action){
      if(action.hasAttribute("data-jump")){
        const row=rowAt(Number(action.dataset.jump));
        locate(row,action.dataset.field);
        return;
      }
      if(action.hasAttribute("data-skip")){
        review.querySelectorAll("[data-invalid] [data-use]").forEach(input=>{input.checked=false;});
      }else{
        const indices=action.closest("[data-problem]").dataset.problem.split(",").map(Number);
        const separate=action.hasAttribute("data-separate-all");
        if(separate&&!confirm("这 "+indices.length+" 条将分别计入持有金额，份额标为待核对。请确认原图中确实是不同的持仓，避免重复统计。"))return;
        for(const i of indices){
          const row=rowAt(i);
          if(separate)row.setAttribute("data-separate","");
          else row.querySelector("[data-use]").checked=i===Number(action.dataset.only);
        }
      }
      unverify();
      totals();
      q("[data-total]").scrollIntoView({block:"nearest"});
      return;
    }
    const button=e.target.closest("[data-match]");
    if(!button)return;
    const row=button.closest("[data-fi-row]");
    const pending=q("[data-problem]")?.dataset.problem.split(",").map(i=>rowAt(Number(i)))||[];
    const peer=pending.includes(row)&&pending.find(el=>el!==row&&!el.querySelector("[data-key=code]").value);
    const match=catalog.find(r=>r.code===button.dataset.match);
    const mapping=row.querySelector("[data-map]");
    if(mapping){mapping.value="";delete mapping.previousDraft;}
    for(const k of ["code","name","group"])row.querySelector('[data-key="'+k+'"]').value=match[k];
    button.closest("details").open=false;
    // An explicit share selection keeps the checkbox as set. Updates still require confirmation.
    row.removeAttribute("data-separate");
    unverify();
    totals();
    if(peer&&!row.hasAttribute("data-invalid"))locate(peer,"share");
  };
  review.oninput=e=>{
    if(e.target.matches("[data-row-find],[data-scope]")){showRows();return;}
    if(e.target.matches("[data-target],[data-exit]"))unverify();
    const row=e.target.closest("[data-fi-row]");
    if(row){
      const mapping=row.querySelector("[data-map]");
      if(e.target===mapping&&!mapping.value){
        row.querySelector("[data-use]").checked=false;
        if(mapping.previousDraft){
          for(const [key,value] of Object.entries(mapping.previousDraft))row.querySelector('[data-key="'+key+'"]').value=value;
          delete mapping.previousDraft;
        }
      }
      if(e.target===mapping&&mapping.value){
        mapping.previousDraft??=Object.fromEntries(["code","name","group"].map(k=>[k,row.querySelector('[data-key="'+k+'"]').value]));
        const original=book.rows[Number(mapping.value)];
        for(const k of ["code","name","group"])row.querySelector('[data-key="'+k+'"]').value=original[k];
        row.querySelector("[data-use]").checked=true;
      }else if(mapping&&["name","code","group"].includes(e.target.dataset.key)){mapping.value="";delete mapping.previousDraft;}
      const code=row.querySelector('[data-key="code"]').value.trim();
      const found=holdings.get(code);
      if(row.hasAttribute("data-empty")){
        if(e.target.dataset.key)row.querySelector("[data-use]").checked=true;
        row.removeAttribute("data-empty");
      }
      row.removeAttribute("data-separate");
      if(e.target.dataset.key==="code"&&found)row.querySelector("[data-use]").checked=false;
      unverify();
    }
    totals();
  };
  back.onclick=()=>{reset();q("[data-browse]").focus();};
  save.onclick=()=>{
    if(!dialog.open||save.disabled)return;
    try{
      if(needsAmount&&!q("[data-meaning]")?.checked)return;
      if(backup){
        if(confirm("恢复将替换当前清单、配置、观察和复利记录。确认继续？")){
          commit(backup,true,"已恢复 "+backup.rows.length+" 条基金记录。");
          session.clear();
        }
      }else{
        if(isImage&&!q("[data-verified]").checked)return;
        const selected=allRows().filter(item=>item.use);
        const closed=exits();
        const result=inspect(selected,{image:isImage});
        const {next,added,updated,total,released}=settleReview(book,result,closed);
        if(!checkBalance(total))return;
        if(closed.length){
          if(!confirm("确认将 "+closed.length+" 只持仓转为候选，移出 "+yuan(released)+" 元，并清除对应的本机定投和补差设置？导入后合计 "+yuan(summary(next.rows).total)+" 元。"))return;
        }else if(updated&&!confirm("确认按新金额更新 "+updated+" 条已有记录？原金额将被替换，不会累加。"))return;
        const skipped=review.querySelectorAll("[data-fi-row]").length-selected.length;
        commit(next,false,"已新增 "+added+" 条，更新 "+updated+" 条"+(closed.length?"，清仓 "+closed.length+" 只":"")+(skipped?"，跳过 "+skipped+" 条":"")+"。");
        session.clear();
      }
    }catch(e){error.textContent=e.message;}
  };
  dialog.onclose=()=>{controller.abort();clean();dialog.remove();};
  offerDraft();
  placeTool(dialog,host,trigger);
}

const change=n=>(n>0?"+":"")+yuan(n);
function changeList({changes}){
  if(!changes.length)return "<p>持仓金额和基金信息均相同。</p>";
  return `<div class="pc-changes">${changes.map(({was,row,delta})=>{
    const item=row||was;
    const kind=!was?"新出现":!row?"不再持有":delta?"金额变化":"资料调整";
    return `<div><span><b>${h(item.name)}</b><small>${item.code||"未填代码"} · ${kind}</small></span>
      <span><b>${change(delta)} 元</b><small>${yuan(was?.amount||0)} → ${yuan(row?.amount||0)}</small></span></div>`;
  }).join("")}</div>`;
}
function historyTime(entry){
  const t=new Date(entry.at+28800000).toISOString();
  return t.slice(0,10)+" "+t.slice(11,16);
}

function comparisonView(diff){
  const {a,b,delta,weights,changes}=diff;
  const metric=(label,value,detail)=>`<div><small>${label}</small><b>${value}</b><small>${detail}</small></div>`;
  const label=n=>n.toFixed(1)+"%";
  const unidentified=[...a.held,...b.held].some(r=>!r.code);
  return `<div class="pc-metrics">
    ${metric("市值变化（元）",change(delta),"现有 "+yuan(b.total)+" 元")}
    ${metric("基金只数",a.held.length+" → "+b.held.length,changes.length+" 条变动")}
    ${metric("重复指数",a.overlap.length+" → "+b.overlap.length,"按指数分组")}</div>
    <p>市值变化包含申赎和净值波动。要算实际收益，请使用「记一笔」登记进出资金。</p>
    <div class="pc-layout"><section><h3>资金分布</h3>
    <div class="pc-key"><i></i>变更前<i></i>现在<span>点选类别看明细</span></div>
    ${weights.map(({key,left,right,start,end})=>`<button class="pc-weight" data-bucket="${key}" aria-pressed="false">
      <span class="pc-percentage"><b>${buckets[key]}</b><span>${label(left)} → ${label(right)}</span></span>
      <span class="pc-bars" aria-hidden="true"><i style="width:${left}%"></i><i style="width:${right}%"></i></span>
      <small>${yuan(start)} → ${yuan(end)} 元</small></button>`).join("")}
    </section><section data-pc-list><div class="fj-header"><h3 tabindex="-1">逐只变化</h3><button data-clear-bucket hidden>看全部</button></div>${unidentified?"<small>缺代码时仅匹配同方向的唯一完整名称。截断、重名或补录代码的记录分开列示。</small>":""}
    <div data-lines aria-live="polite">${changeList(diff)}</div></section></div>`;
}

export function openPositions(host,trigger,book){
  const panel=document.createElement("dialog");
  panel.className="fj-desk pc-panel";
  panel.setAttribute("aria-label","调仓对账");
  const entries=book.positions||[];
  const q=selector=>panel.querySelector(selector);
  panel.innerHTML=`<div class="fj-header"><h2>调仓对账</h2><button data-done>收起</button></div>
    <div class="pc-header"><div>${entries.length?`<label>与哪次变更前比较
      <select aria-label="选择历史持仓" data-period>${entries.map((r,i)=>`<option value="${i}">${historyTime(r)} · ${r.rows.length} 只 · 第 ${i+1} 份</option>`).join("")}</select></label>`:"<h3>从当前这份清单开始</h3>"}
      <small>自动保留最近 ${historyLimit} 次变更前的持仓，按北京时间记录。只存本机，随备份一起导出。</small></div>
      <button class="btn-primary" data-fund="import">核对新清单</button></div>
    <div data-position-body></div>
    ${entries.length?'<div class="pc-foot"><small>删除历史不会更改当前持仓和收益记录。</small><button data-fund="clear-positions">清除历史</button></div>':""}`;
  const draw=()=>{
    const entry=entries[Number(q("[data-period]")?.value||0)];
    if(entry){
      const body=q("[data-position-body]");
      const diff=positionChanges(entry.rows,book.rows);
      body.innerHTML=comparisonView(diff);
      const {changes}=diff;
      body.onclick=e=>{
        const pick=e.target.closest("[data-bucket],[data-clear-bucket]");
        if(!pick)return;
        const key=pick.getAttribute("aria-pressed")==="true"?"":pick.dataset.bucket;
        for(const button of body.querySelectorAll("[data-bucket]"))
          button.setAttribute("aria-pressed",String(button.dataset.bucket===key));
        const matched=key?changes.filter(({was,row})=>
          [was,row].some(r=>r&&groups[r.group][1]===key)):changes;
        q("[data-clear-bucket]").hidden=!key;
        const title=q("[data-pc-list] h3");
        title.textContent=key?buckets[key]+" · "+matched.length+" 条变化":"逐只变化";
        q("[data-lines]").innerHTML=matched.length?changeList({changes:matched}):"<p>金额和基金信息没有变化。组合总额变化也会影响占比。</p>";
        if(matchMedia("(max-width:720px)").matches&&key){
          title.focus({preventScroll:true});
          title.scrollIntoView({block:"center"});
        }else if(!pick.dataset.bucket)title.focus({preventScroll:true});
      };
      return;
    }
    const {held,overlap,total}=summary(book.rows);
    q("[data-position-body]").innerHTML=`<div class="pc-empty"><h3>现有 ${held.length} 只 · ${yuan(total)} 元</h3>
      <p>导入调仓后的清单，先核对已有记录，再逐只确认已清仓的基金。保存后，这里会显示每类资产的占比变化和逐只明细。</p></div>
      ${overlap.length?`<h3>同一指数持有多只</h3><p>同指数的不同份额和不同管理人分开计数。点开可对照费率和表现。</p>
        ${overlap.map(({key,items,amount})=>`<button class="pc-overlap" data-fund="compare:${key}"><span>${groups[key][0]} · ${items.length} 只</span><span>${yuan(amount)} 元　›</span></button>`).join("")}`:""}`;
  };
  if(entries.length)q("[data-period]").onchange=draw;
  q("[data-done]").onclick=()=>panel.close();
  panel.onclose=()=>panel.remove();
  draw();
  placeTool(panel,host,trigger);
}
