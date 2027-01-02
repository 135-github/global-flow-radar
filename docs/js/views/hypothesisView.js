import {loadWealth} from "../data.js";
import {escHtml as escape} from "../format.js";
import {assetNames} from "../wealthModel.js";
import {mergeBackup, personalRule, results, totalScore, shiftMonth} from "../hypothesisModel.js";

const esc = v=>escape(String(v));
const storageKey = "gfr_hypotheses_v1";
const rate = (yes,n)=>n ? (100*yes/n).toFixed(1)+"%" : "—";
const sign = v=>Number.isFinite(v)?(v>0?"+":"")+v.toFixed(2):"—";
const threshold = size=>Math.floor(size/2)+1;
const today = ()=>new Date(Date.now()+8*3600000).toISOString().slice(0,10);
const units = item=>item.key==="debt"?"个财年":item.key==="ai"?"个公司财年":"个月";
const notes={
  ai:"微软、亚马逊、Alphabet、Meta 按财年结束顺序记录，同期按代码排序。公司整体现金流不能单独衡量 AI 项目收益。",
  debt:"按美国财年对齐，只比较公众持有联邦债务占 GDP 的变化。财政收支与债务率可能受经济增长共同影响。",
  gold:"实际利率按美国十年期通胀保值国债收益率计算，黄金用 GLD 月末价格。两者为同期对照。",
  tic:"按美国财政部 TIC 长期证券全球合计，估值变化与净交易额分别取数。托管地区可能和持有人所在地不同。",
  power:"用美国电力产业产出指数和全球铜月均价分别计算同比。美国电力需求只能反映部分全球需求。",
  bonds:"先记录 HYG / IEF 与十年盈亏平衡通胀率的三个月变化，待当月结束再对比价格。未提前留存信号的月份跳过，不含分红和票息。"
};

const states={planned:"未到观察期",active:"观察中",signal:"等待信号",locked:"已留存信号",source:"等待来源恢复",waiting:"等待数据"};
const updates={hit:"命中",miss:"未命中",inactive:"未触发",missed:"缺少预先信号",revision:"数据修订，保留原判",passed:"轮次通过",failed:"轮次失效",locked:"已保存信号"};
const companyNames={MSFT:"微软",GOOGL:"Alphabet",AMZN:"亚马逊",META:"Meta"};

function reviewView(doc) {
  const {entries,events}=doc.review;
  const topics=Object.fromEntries(doc.tracking.items.map(r=>[r.key,r]));
  const waiting=entries.filter(e=>["source","waiting","signal"].includes(e.state));
  let last="";
  const timeline=entries.map(e=>{
    const r=topics[e.key];
    const company=e.period.split(" ")[1];
    const date=e.earliest!==last?e.earliest:"";
    last=e.earliest;
    const note=e.state==="source"?e.sources.join("、"):e.state==="signal"?"等待信用与通胀数据":e.state==="waiting"?"尚无完整数据":r.outcome;
    return `<div class="hy-event"><time datetime="${esc(e.earliest)}">${esc(date)}</time>
      <button data-open="${esc(e.key)}" aria-label="查看${esc(r.topic)}判断">
        <span><b>${esc(r.topic)}</b><small>${esc(e.period.split(" ")[0])}${company?" · "+esc(companyNames[company]):""}</small></span>
        <span class="hy-event-note">${esc(note)}<small>本轮还需 ${e.remaining} 次有效观察</small></span>
        <span class="hy-status" data-state="${esc(e.state)}">${esc(states[e.state])}</span>
      </button></div>`;
  }).join("");
  return `<div class="hy-calendar"><article class="hy-card"><div class="hy-line"><h4>最早复核日</h4><small>按观察期结束时间排序</small></div>
    <p>周期结束后才开始核对，实际结算还要等市场收盘或报告披露。点击专题查看判断依据。</p>
    ${timeline}</article><div class="hy-body"><article class="hy-card">
    <h4>本批变化</h4><p>${esc(doc.generated_at.slice(0,10))} · ${events.length} 项</p>
    ${events.length?events.map(e=>`<p><strong>${esc(topics[e.key].topic)}</strong>　${esc(e.period)}<br>${esc(updates[e.kind])}</p>`).join(""):"<p>这次没有新增观察、轮次结算或历史修订。</p>"}</article>
    <article class="hy-card"><h4>到期后缺少数据</h4><p>${waiting.length?waiting.map(r=>esc(topics[r.key].topic)).join("、"):"当前没有已到期且缺少资料的专题。"}</p>
    <p>缺报时保留原记录。后续采集会再核对，修订值单独列出。</p></article></div></div>`;
}

function grid(head,rows) {
  return `<div class="hy-scroll" tabindex="0"><table><thead><tr>${head.map(h=>`<th>${esc(h)}</th>`).join("")}</tr></thead>
    <tbody>${rows.map(r=>`<tr>${r.map(v=>`<td>${esc(v)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}

function header(book,mode) {
  const s=totalScore(book.items);
  return `<div class="hy-hero"><div><small>研究记录　 /　 ${esc(book.registered)} 起</small>
    <h2>宏观假设长期追踪</h2><p>先写下判断，再让新数据逐期验证。</p></div>
    <div class="hy-kpis">${[["公开假设",book.items.length],["有效观察",s.observations],["已结轮次",s.rounds],["通过率",rate(s.passed,s.rounds)]]
      .map(([k,v])=>`<div><small>${k}</small><strong>${v}</strong></div>`).join("")}</div></div>
    <div class="hy-nav"><div role="group" aria-label="记录范围">
      <button data-mode="public" aria-pressed="${mode==="public"}">公开追踪</button>
      <button data-mode="calendar" aria-pressed="${mode==="calendar"}">复盘日历</button>
      <button data-mode="mine" aria-pressed="${mode==="mine"}">我的判断</button></div>
      <button data-export>导出${mode==="mine"?"个人":"公开"}记录 ↓</button></div>`;
}

function list(book,current) {
  return `<nav class="hy-list" aria-label="六项公开假设">${book.items.map(r=>{
    const [yes,n]=r.baseline;
    return `<button data-rule="${esc(r.key)}" aria-pressed="${r.key===current}">
      <span>${esc(r.topic)}<small>${r.score.count} / ${r.size} 次</small></span>
      <span class="hy-question">${esc(r.outcome)}</span><small>登记前 ${yes}/${n}　·　${rate(yes,n)}</small>
    </button>`;
  }).join("")}</nav>`;
}

function recordTable(rows,unit) {
  return grid(["观察期","条件","结果","变化或净额（"+unit+"）","记录日期","采集批次"],
    rows.slice().reverse().map(r=>[r.period,r.missed?"缺少信号":r.trigger?"触发":"未触发",
      r.trigger?(r.hit?"命中":"未命中"):"不计分",sign(r.value),r.date,r.batch]));
}

function publicView(doc,key) {
  const book=doc.tracking;
  const item=book.items.find(r=>r.key===key),s=item.score;
  const qualified=item.records.filter(r=>r.trigger);
  const need=threshold(item.size),cycle=s.rounds.length+1;
  const [yes,n]=item.baseline;
  const current=qualified.slice(s.rounds.length*item.size);
  const rounds=s.rounds.map((hits,i)=>[i+1,qualified[i*item.size].period,qualified[(i+1)*item.size-1].period,
    hits+" / "+item.size,hits>=need?"通过":"失效"]);
  const history=doc.trials[book.items.indexOf(item)];
  const preview=history.samples.slice(-item.size);
  const pending=item.pending.length?"暂缓记录，正在等待 "+item.pending.map(esc).join("、"):"下一观察期　"+esc(item.next);
  const signal=book.signals[item.next];
  const status=s.rounds.length?"上一轮"+(s.rounds.at(-1)>=need?"通过":"失效"):s.count?"观察中":"等待有效样本";
  return `<div class="hy-layout">${list(book,key)}
    <div class="hy-body"><article class="hy-card"><div class="hy-line"><small>${esc(item.topic)}　/　第 ${cycle} 轮</small><b class="hy-status">${status}</b></div>
    <h3>当${esc(item.condition)}时，<br>${esc(item.outcome)}</h3>
    <div class="hy-rules"><div><b>通过条件</b><p>${item.size===1?"该财年符合判断":`满足前提的 ${item.size} ${units(item)}中，至少命中 ${need} 次`}</p></div>
      <div><b>失效条件</b><p>${item.size===1?"该财年未符合判断":`集满 ${item.size} 次后，命中不足 ${need} 次`}</p></div></div>
    <div class="hy-line"><strong>本轮命中 ${s.hits} 次</strong><small>${pending}</small></div>
    <div class="hy-progress" aria-label="已有 ${s.count} 个有效样本，共需 ${item.size} 个">${Array.from({length:item.size},(_,i)=>
      `<span data-mark="${current[i]?.hit===true?"yes":current[i]?"no":"empty"}">${current[i]?.hit===true?"中":current[i]?"未中":i+1}</span>`).join("")}</div>
    ${signal?`<p>本期信号已于 ${esc(signal.date)} 留存。信用偏好 ${sign(signal.changes[0])}%，通胀预期 ${sign(signal.changes[1])} 个百分点。</p>`:""}
    <p>未触发的时期不计分。每轮集齐样本后结算，再开启下一轮。</p>
    <div class="hy-stats"><div><small>登记前历史命中</small><strong>${yes} / ${n}</strong></div>
       <div><small>登记后命中</small><strong>${s.total?qualified.filter(r=>r.hit).length+" / "+s.total:"—"}</strong></div>
       <div><small>通过 / 已结轮次</small><strong>${s.rounds.length?s.passed+" / "+s.rounds.length:"—"}</strong></div></div>
    </article>
    <article class="hy-card"><div class="hy-line"><h4>跟踪记录</h4><small>${esc(book.registered)} 提出</small></div>
    ${rounds.length?grid(["轮次","首次触发","最后触发","命中","结果"],rounds.reverse()):"<p>还没有已结轮次。登记前的数据只供比较。</p>"}
    ${item.records.length?`<details open><summary>逐期表现 · ${item.records.length} 期</summary>${recordTable(item.records,item.unit)}</details>`:""}
    ${item.revisions.length?`<details><summary>后续修订 · 原成绩保留</summary>${recordTable(item.revisions,item.unit)}</details>`:""}
    <details><summary>查看近期历史样本 · 不计入正式成绩</summary>
    ${grid(["历史样本","结果","变化或净额（"+item.unit+"）"],preview.slice().reverse().map(([p,b,v])=>[p,b?"符合":"不符合",sign(v)]))}
    <p>采用当前可用历史资料，可能含修订。上方登记前比例固定为发布时的统计值。</p></details>
    <p>${notes[key]}</p><a href="#/tab/macro?section=wealth-center">查看研究中心及来源 →</a>
    </article></div></div>`;
}

function personalCards(rows,book) {
  return rows.slice().reverse().map(r=>{
    const result=results(r,book);
    const last=result.series.at(-1);
    return `<article class="hy-card"><div class="hy-line"><small>${esc(assetNames[r.asset])} · ${esc(r.created)} 提出</small><b class="hy-status">${result.state}</b></div>
      <h4>${esc(r.title)}</h4><p>${esc(r.start)} 至 ${esc(r.end)} · 期末${r.side==="up"?"涨幅":"跌幅"}至少 ${r.target}% 通过，否则失效。</p>
      ${result.base?`<p>起点 ${result.base.close}　${last?esc(last.month)+" 累计 "+sign(last.change)+"%":"等待下期价格"}</p>`:""}
      ${last?`<details><summary>逐月价格与表现</summary>${grid(["月份","价格","累计涨跌","记录日期"],result.series.map(x=>[x.month,x.close,sign(x.change)+"%",x.date]))}</details>`:""}
      </article>`;
  }).join("");
}

function personalView(rows,book,date,warning) {
  const cards=personalCards(rows,book);
  return `<div class="hy-personal"><form class="hy-card" id="hy-form"><h4>记录一项判断</h4>
    <label>为什么这样判断？<input name="title" required maxlength="64" placeholder="写下你想验证的观点"></label>
    <label>观察资产<select name="asset">${Object.entries(assetNames).map(([k,v])=>`<option value="${k}">${v} · ${k}</option>`).join("")}</select></label>
    <div class="hy-fields"><label>方向<select name="side"><option value="up">上涨至少</option><option value="down">下跌至少</option></select></label>
    <label>幅度（%）<input name="target" type="number" min="0" max="100" step="0.1" value="5" required></label>
    <label>观察期<select name="months">${[1,3,6,12].map(n=>`<option value="${n}">${n} 个月</option>`).join("")}</select></label></div>
    <p>以登记次月（${shiftMonth(date,1)}）月末价格为起点，只按到期月末涨跌判定。缺少价格时保持等待。</p>
    <button type="submit" ${warning?"disabled":""}>保存到本机</button><p role="status">${esc(warning)}</p>
    <div class="hy-backup"><label>从个人备份恢复<input type="file" accept=".json,application/json" data-backup ${warning?"disabled":""}></label>
    <p>只添加不重复的判断，成绩按本批价格重新计算。</p><p role="status" data-import-status></p></div>
    <p>只保存在当前浏览器，不会上传。清除浏览器数据会丢失记录，请及时导出备份。填写后不能修改条件。</p></form>
    <section class="hy-body">${cards||'<article class="hy-card"><h4>还没有个人判断</h4><p>填好判断和衡量标准。再次打开这里时，系统会用云端留存的月末价格核对进展。</p></article>'}</section></div>`;
}

function readLocal() {
  try {
    const rows=JSON.parse(localStorage.getItem(storageKey)||"[]");
    if(!Array.isArray(rows))throw Error();
    return {rows:rows.map(r=>{
      if(!/^\d{4}-\d\d-\d\d$/.test(r.created))throw Error();
      return personalRule(r,r.created);
    }),warning:""};
  } catch {return {rows:[],warning:"无法读取本机记录，已暂停写入，原数据保留。"};}
}

export function initHypothesisView({getLatest}) {
  const host=document.getElementById("hypothesis-center");
  let data, seq=0, mode="public", key="gold";
  function draw() {
    const local=mode==="mine"?readLocal():null;
    host.innerHTML=header(data.tracking,mode)+(local?personalView(local.rows,data.tracking,today(),local.warning):mode==="calendar"?reviewView(data):publicView(data,key))+
      `<p class="hy-footer">资料截至 ${esc(data.generated_at.slice(0,16).replace("T"," "))} 北京时间 · ${esc(data.batch_id)}<br>通过率按已结轮次计算。历史关联和价格表现不能保证未来收益。</p>`;
    host.dataset.batch=data.batch_id;
  }
  host.addEventListener("click",e=>{
    const btn=e.target.closest("button");
    if(!btn||!data)return;
    if(btn.hasAttribute("data-export")){
      const local=mode==="mine"?readLocal():null;
      if(local?.warning)return;
      const payload=local?local.rows.map(r=>({...r,results:results(r,data.tracking)})):data.tracking;
      const blob=new Blob([JSON.stringify({batch:data.batch_id,asOf:data.generated_at,mode,payload},null,2)],{type:"application/json"});
      const a=document.createElement("a");
      a.href=URL.createObjectURL(blob);a.download="radar-"+mode+"-"+today()+".json";a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),2000);return;
    }
    if(btn.dataset.open){mode="public";key=btn.dataset.open;}
    else if(btn.dataset.mode)mode=btn.dataset.mode;
    else if(btn.dataset.rule)key=btn.dataset.rule;
    else return;
    draw();
    const target=host.querySelector(btn.dataset.rule?"[data-rule][aria-pressed=true]":"[data-mode][aria-pressed=true]");
    target?.focus({preventScroll:true});
    if(btn.dataset.open)host.scrollIntoView({block:"start"});
    if(btn.dataset.rule && innerWidth<860)target?.scrollIntoView({block:"nearest",inline:"nearest"});
  });
  host.addEventListener("change",async e=>{
    const input=e.target;
    if(!input.matches("[data-backup]") || mode!=="mine")return;
    const file=input.files?.[0], status=host.querySelector("[data-import-status]");
    if(!file)return;
    try {
      if(file.size>16*1024*1024)throw Error("文件超过 16 MB，请检查是否为个人判断备份。");
      const backup=JSON.parse(await file.text());
      if(!host.contains(input))return;
      const local=readLocal();
      if(local.warning)throw Error(local.warning);
      const merged=mergeBackup(local.rows,backup,today());
      if(merged.added){
        localStorage.setItem(storageKey,JSON.stringify(merged.rows));
        host.querySelector(".hy-body").innerHTML=personalCards(merged.rows,data.tracking);
      }
      status.textContent="已恢复 "+merged.added+" 条，跳过重复 "+merged.duplicates+" 条。";
    } catch(err) {
      status.textContent=err.name==="Error"?err.message:"导入失败，原记录已保留。请检查文件格式和本机空间。";
    } finally {input.value="";}
  });
  host.addEventListener("submit",e=>{
    e.preventDefault();
    if(!data||mode!=="mine")return;
    try {
      const r=personalRule(Object.fromEntries(new FormData(e.target)),today());
      const {rows,warning}=readLocal();
      if(warning)throw Error(warning);
      localStorage.setItem(storageKey,JSON.stringify([...rows,r]));
      draw();
      host.querySelector('[role="status"]').textContent="已保存在当前浏览器。";
    } catch (err) {e.target.querySelector('[role="status"]').textContent=err.name==="Error"?err.message:"无法保存，请检查本机存储空间。";}
  });
  async function activate() {
    const id=++seq;
    data=null;delete host.dataset.batch;
    host.innerHTML='<p class="chapter-wait" role="status">正在核对追踪记录…</p>';
    try {
      const d=await loadWealth();
      if(id!==seq)return;
      if(!d?.tracking||d.review?.entries?.length!==6||d.batch_id!==getLatest()?.batch_id)throw Error();
      data=d;draw();
    } catch {
      if(id!==seq)return;
      data=null;
      host.innerHTML='<p role="status">同批次追踪记录暂不可用。<button class="ctrl-btn">重新加载</button></p>';
      host.querySelector("button").onclick=activate;
    }
  }
  return {activate,reset(){seq++;data=null;delete host.dataset.batch;}};
}
