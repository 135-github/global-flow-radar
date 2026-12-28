import{z as _,e as I}from"./opening-a4xEWcXw.js";import{a as S}from"./wealthModel-CslNKMGu.js";import{t as T,m as A,p as E,r as z,s as N}from"./hypothesisModel-Dh8TA3h6.js";const i=n=>I(String(n)),j="gfr_hypotheses_v1",O=(n,s)=>s?(100*n/s).toFixed(1)+"%":"—",v=n=>Number.isFinite(n)?(n>0?"+":"")+n.toFixed(2):"—",H=n=>Math.floor(n/2)+1,f=()=>new Date(Date.now()+8*36e5).toISOString().slice(0,10),C=n=>n.key==="debt"?"个财年":n.key==="ai"?"个公司财年":"个月",D={ai:"微软、亚马逊、Alphabet、Meta 按财年结束顺序记录，同期按代码排序。公司整体现金流不能单独衡量 AI 项目收益。",debt:"按美国财年对齐，只比较公众持有联邦债务占 GDP 的变化。财政收支与债务率可能受经济增长共同影响。",gold:"实际利率按美国十年期通胀保值国债收益率计算，黄金用 GLD 月末价格。两者为同期对照。",tic:"按美国财政部 TIC 长期证券全球合计，估值变化与净交易额分别取数。托管地区可能和持有人所在地不同。",power:"用美国电力产业产出指数和全球铜月均价分别计算同比。美国电力需求只能反映部分全球需求。",bonds:"先记录 HYG / IEF 与十年盈亏平衡通胀率的三个月变化，待当月结束再对比价格。未提前留存信号的月份跳过，不含分红和票息。"},F={planned:"未到观察期",active:"观察中",signal:"等待信号",locked:"已留存信号",source:"等待来源恢复",waiting:"等待数据"},V={hit:"命中",miss:"未命中",inactive:"未触发",missed:"缺少预先信号",revision:"数据修订，保留原判",passed:"轮次通过",failed:"轮次失效",locked:"已保存信号"},G={MSFT:"微软",GOOGL:"Alphabet",AMZN:"亚马逊",META:"Meta"};function J(n){const{entries:s,events:t}=n.review,e=Object.fromEntries(n.tracking.items.map(r=>[r.key,r])),a=s.filter(r=>["source","waiting","signal"].includes(r.state));let o="";return`<div class="hy-calendar"><article class="hy-card"><div class="hy-line"><h4>最早复核日</h4><small>按观察期结束时间排序</small></div>
    <p>周期结束后才开始核对，实际结算还要等市场收盘或报告披露。点击专题查看判断依据。</p>
    ${s.map(r=>{const c=e[r.key],l=r.period.split(" ")[1],d=r.earliest!==o?r.earliest:"";o=r.earliest;const p=r.state==="source"?r.sources.join("、"):r.state==="signal"?"等待信用与通胀数据":r.state==="waiting"?"尚无完整数据":c.outcome;return`<div class="hy-event"><time datetime="${i(r.earliest)}">${i(d)}</time>
      <button data-open="${i(r.key)}" aria-label="查看${i(c.topic)}判断">
        <span><b>${i(c.topic)}</b><small>${i(r.period.split(" ")[0])}${l?" · "+i(G[l]):""}</small></span>
        <span class="hy-event-note">${i(p)}<small>本轮还需 ${r.remaining} 次有效观察</small></span>
        <span class="hy-status" data-state="${i(r.state)}">${i(F[r.state])}</span>
      </button></div>`}).join("")}</article><div class="hy-body"><article class="hy-card">
    <h4>本批变化</h4><p>${i(n.generated_at.slice(0,10))} · ${t.length} 项</p>
    ${t.length?t.map(r=>`<p><strong>${i(e[r.key].topic)}</strong>　${i(r.period)}<br>${i(V[r.kind])}</p>`).join(""):"<p>这次没有新增观察、轮次结算或历史修订。</p>"}</article>
    <article class="hy-card"><h4>待核对</h4><p>${a.length?a.map(r=>i(e[r.key].topic)).join("、"):"当前没有已到期且缺少资料的专题。"}</p>
    <p>缺报时保留原记录。后续采集会再核对，修订值单独列出。</p></article></div></div>`}function w(n,s){return`<div class="hy-scroll" tabindex="0"><table><thead><tr>${n.map(t=>`<th>${i(t)}</th>`).join("")}</tr></thead>
    <tbody>${s.map(t=>`<tr>${t.map(e=>`<td>${i(e)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`}function R(n,s){const t=T(n.items);return`<div class="hy-hero"><div><small>研究记录　 /　 ${i(n.registered)} 起</small>
    <h2>宏观假设长期追踪</h2><p>先写下判断，再让新数据逐期验证。</p></div>
    <div class="hy-kpis">${[["公开假设",n.items.length],["有效观察",t.observations],["已结轮次",t.rounds],["通过率",O(t.passed,t.rounds)]].map(([e,a])=>`<div><small>${e}</small><strong>${a}</strong></div>`).join("")}</div></div>
    <div class="hy-nav"><div role="group" aria-label="记录范围">
      <button data-mode="public" aria-pressed="${s==="public"}">公开追踪</button>
      <button data-mode="calendar" aria-pressed="${s==="calendar"}">复盘日历</button>
      <button data-mode="mine" aria-pressed="${s==="mine"}">我的判断</button></div>
      <button data-export>导出${s==="mine"?"个人":"公开"}记录 ↓</button></div>`}function B(n,s){return`<nav class="hy-list" aria-label="六项公开假设">${n.items.map(t=>{const[e,a]=t.baseline;return`<button data-rule="${i(t.key)}" aria-pressed="${t.key===s}">
      <span>${i(t.topic)}<small>${t.score.count} / ${t.size} 次</small></span>
      <span class="hy-question">${i(t.outcome)}</span><small>登记前 ${e}/${a}　·　${O(e,a)}</small>
    </button>`}).join("")}</nav>`}function L(n,s){return w(["观察期","条件","结果","变化或净额（"+s+"）","记录日期","采集批次"],n.slice().reverse().map(t=>[t.period,t.missed?"缺少信号":t.trigger?"触发":"未触发",t.trigger?t.hit?"命中":"未命中":"不计分",v(t.value),t.date,t.batch]))}function U(n,s){const t=n.tracking,e=t.items.find(h=>h.key===s),a=e.score,o=e.records.filter(h=>h.trigger),m=H(e.size),r=a.rounds.length+1,[c,l]=e.baseline,d=o.slice(a.rounds.length*e.size),p=a.rounds.map((h,$)=>[$+1,o[$*e.size].period,o[($+1)*e.size-1].period,h+" / "+e.size,h>=m?"通过":"失效"]),g=n.trials[t.items.indexOf(e)].samples.slice(-e.size),u=e.pending.length?"暂缓记录，正在等待 "+e.pending.map(i).join("、"):"下一观察期　"+i(e.next),y=t.signals[e.next],M=a.rounds.length?"上一轮"+(a.rounds.at(-1)>=m?"通过":"失效"):a.count?"观察中":"等待有效样本";return`<div class="hy-layout">${B(t,s)}
    <div class="hy-body"><article class="hy-card"><div class="hy-line"><small>${i(e.topic)}　/　第 ${r} 轮</small><b class="hy-status">${M}</b></div>
    <h3>当${i(e.condition)}时，<br>${i(e.outcome)}</h3>
    <div class="hy-rules"><div><b>通过条件</b><p>${e.size===1?"该财年符合判断":`满足前提的 ${e.size} ${C(e)}中，至少命中 ${m} 次`}</p></div>
      <div><b>失效条件</b><p>${e.size===1?"该财年未符合判断":`集满 ${e.size} 次后，命中不足 ${m} 次`}</p></div></div>
    <div class="hy-line"><strong>本轮命中 ${a.hits} 次</strong><small>${u}</small></div>
    <div class="hy-progress" aria-label="已有 ${a.count} 个有效样本，共需 ${e.size} 个">${Array.from({length:e.size},(h,$)=>`<span data-mark="${d[$]?.hit===!0?"yes":d[$]?"no":"empty"}">${d[$]?.hit===!0?"中":d[$]?"未中":$+1}</span>`).join("")}</div>
    ${y?`<p>本期信号已于 ${i(y.date)} 留存。信用偏好 ${v(y.changes[0])}%，通胀预期 ${v(y.changes[1])} 个百分点。</p>`:""}
    <p>未触发的时期不计分。每轮集齐样本后结算，再开启下一轮。</p>
    <div class="hy-stats"><div><small>登记前历史命中</small><strong>${c} / ${l}</strong></div>
       <div><small>登记后命中</small><strong>${a.total?o.filter(h=>h.hit).length+" / "+a.total:"—"}</strong></div>
       <div><small>通过 / 已结轮次</small><strong>${a.rounds.length?a.passed+" / "+a.rounds.length:"—"}</strong></div></div>
    </article>
    <article class="hy-card"><div class="hy-line"><h4>跟踪记录</h4><small>${i(t.registered)} 提出</small></div>
    ${p.length?w(["轮次","首次触发","最后触发","命中","结果"],p.reverse()):"<p>还没有已结轮次。登记前的数据只供比较。</p>"}
    ${e.records.length?`<details open><summary>逐期表现 · ${e.records.length} 期</summary>${L(e.records,e.unit)}</details>`:""}
    ${e.revisions.length?`<details><summary>后续修订 · 原成绩保留</summary>${L(e.revisions,e.unit)}</details>`:""}
    <details><summary>查看近期历史样本 · 不计入正式成绩</summary>
    ${w(["历史样本","结果","变化或净额（"+e.unit+"）"],g.slice().reverse().map(([h,$,q])=>[h,$?"符合":"不符合",v(q)]))}
    <p>采用当前可用历史资料，可能含修订。上方登记前比例固定为发布时的统计值。</p></details>
    <p>${D[s]}</p><a href="#/tab/macro?section=wealth-center">查看研究中心及来源 →</a>
    </article></div></div>`}function x(n,s){return n.slice().reverse().map(t=>{const e=z(t,s),a=e.series.at(-1);return`<article class="hy-card"><div class="hy-line"><small>${i(S[t.asset])} · ${i(t.created)} 提出</small><b class="hy-status">${e.state}</b></div>
      <h4>${i(t.title)}</h4><p>${i(t.start)} 至 ${i(t.end)} · 期末${t.side==="up"?"涨幅":"跌幅"}至少 ${t.target}% 通过，否则失效。</p>
      ${e.base?`<p>起点 ${e.base.close}　${a?i(a.month)+" 累计 "+v(a.change)+"%":"等待下期价格"}</p>`:""}
      ${a?`<details><summary>逐月价格与表现</summary>${w(["月份","价格","累计涨跌","记录日期"],e.series.map(o=>[o.month,o.close,v(o.change)+"%",o.date]))}</details>`:""}
      </article>`}).join("")}function W(n,s,t,e){const a=x(n,s);return`<div class="hy-personal"><form class="hy-card" id="hy-form"><h4>记录一项判断</h4>
    <label>为什么这样判断？<input name="title" required maxlength="64" placeholder="写下你想验证的观点"></label>
    <label>观察资产<select name="asset">${Object.entries(S).map(([o,m])=>`<option value="${o}">${m} · ${o}</option>`).join("")}</select></label>
    <div class="hy-fields"><label>方向<select name="side"><option value="up">上涨至少</option><option value="down">下跌至少</option></select></label>
    <label>幅度（%）<input name="target" type="number" min="0" max="100" step="0.1" value="5" required></label>
    <label>观察期<select name="months">${[1,3,6,12].map(o=>`<option value="${o}">${o} 个月</option>`).join("")}</select></label></div>
    <p>以登记次月（${N(t,1)}）月末价格为起点，只按到期月末涨跌判定。缺少价格时保持等待。</p>
    <button type="submit" ${e?"disabled":""}>保存到本机</button><p role="status">${i(e)}</p>
    <div class="hy-backup"><label>从个人备份恢复<input type="file" accept=".json,application/json" data-backup ${e?"disabled":""}></label>
    <p>只添加不重复的判断，成绩按本批价格重新计算。</p><p role="status" data-import-status></p></div>
    <p>只保存在当前浏览器，不会上传。清除浏览器数据会丢失记录，请及时导出备份。填写后不能修改条件。</p></form>
    <section class="hy-body">${a||'<article class="hy-card"><h4>还没有个人判断</h4><p>填好判断和衡量标准。再次打开这里时，系统会用云端留存的月末价格核对进展。</p></article>'}</section></div>`}function k(){try{const n=JSON.parse(localStorage.getItem(j)||"[]");if(!Array.isArray(n))throw Error();return{rows:n.map(s=>{if(!/^\d{4}-\d\d-\d\d$/.test(s.created))throw Error();return E(s,s.created)}),warning:""}}catch{return{rows:[],warning:"无法读取本机记录，已暂停写入，原数据保留。"}}}function K({getLatest:n}){const s=document.getElementById("hypothesis-center");let t,e=0,a="public",o="gold";function m(){const c=a==="mine"?k():null;s.innerHTML=R(t.tracking,a)+(c?W(c.rows,t.tracking,f(),c.warning):a==="calendar"?J(t):U(t,o))+`<p class="hy-footer">资料截至 ${i(t.generated_at.slice(0,16).replace("T"," "))} 北京时间 · ${i(t.batch_id)}<br>通过率按已结轮次计算。历史关联和价格表现不能保证未来收益。</p>`,s.dataset.batch=t.batch_id}s.addEventListener("click",c=>{const l=c.target.closest("button");if(!l||!t)return;if(l.hasAttribute("data-export")){const p=a==="mine"?k():null;if(p?.warning)return;const b=p?p.rows.map(y=>({...y,results:z(y,t.tracking)})):t.tracking,g=new Blob([JSON.stringify({batch:t.batch_id,asOf:t.generated_at,mode:a,payload:b},null,2)],{type:"application/json"}),u=document.createElement("a");u.href=URL.createObjectURL(g),u.download="radar-"+a+"-"+f()+".json",u.click(),setTimeout(()=>URL.revokeObjectURL(u.href),2e3);return}if(l.dataset.open)a="public",o=l.dataset.open;else if(l.dataset.mode)a=l.dataset.mode;else if(l.dataset.rule)o=l.dataset.rule;else return;m();const d=s.querySelector(l.dataset.rule?"[data-rule][aria-pressed=true]":"[data-mode][aria-pressed=true]");d?.focus({preventScroll:!0}),l.dataset.open&&s.scrollIntoView({block:"start"}),l.dataset.rule&&innerWidth<860&&d?.scrollIntoView({block:"nearest",inline:"nearest"})}),s.addEventListener("change",async c=>{const l=c.target;if(!l.matches("[data-backup]")||a!=="mine")return;const d=l.files?.[0],p=s.querySelector("[data-import-status]");if(d)try{if(d.size>16*1024*1024)throw Error("文件超过 16 MB，请检查是否为个人判断备份。");const b=JSON.parse(await d.text());if(!s.contains(l))return;const g=k();if(g.warning)throw Error(g.warning);const u=A(g.rows,b,f());u.added&&(localStorage.setItem(j,JSON.stringify(u.rows)),s.querySelector(".hy-body").innerHTML=x(u.rows,t.tracking)),p.textContent="已恢复 "+u.added+" 条，跳过重复 "+u.duplicates+" 条。"}catch(b){p.textContent=b.name==="Error"?b.message:"导入失败，原记录已保留。请检查文件格式和本机空间。"}finally{l.value=""}}),s.addEventListener("submit",c=>{if(c.preventDefault(),!(!t||a!=="mine"))try{const l=E(Object.fromEntries(new FormData(c.target)),f()),{rows:d,warning:p}=k();if(p)throw Error(p);localStorage.setItem(j,JSON.stringify([...d,l])),m(),s.querySelector('[role="status"]').textContent="已保存在当前浏览器。"}catch(l){c.target.querySelector('[role="status"]').textContent=l.name==="Error"?l.message:"无法保存，请检查本机存储空间。"}});async function r(){const c=++e;t=null,delete s.dataset.batch,s.innerHTML='<p class="chapter-wait" role="status">正在核对追踪记录…</p>';try{const l=await _();if(c!==e)return;if(!l?.tracking||l.review?.entries?.length!==6||l.batch_id!==n()?.batch_id)throw Error();t=l,m()}catch{if(c!==e)return;t=null,s.innerHTML='<p role="status">同批次追踪记录暂不可用。<button class="ctrl-btn">重新加载</button></p>',s.querySelector("button").onclick=r}}return{activate:r,reset(){e++,t=null,delete s.dataset.batch}}}export{K as initHypothesisView};
