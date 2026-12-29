import"./studio-panel-styles-Ba4EplSC.js";import{e as c}from"./opening-a4xEWcXw.js";import{e as G}from"../main-BYY5Rfe4.js";const q={verified:"已核验",single:"单源有效",pending:"等待披露",cached:"沿用缓存",error:"数据异常",closed:"休市豁免"},I={retry:"重试",incomplete:"历史不全，核对备用源",failed:"请求失败",switch:"切换行情源",shares:"补回份额",nav:"补回净值",conflict:"数值冲突",unconfirmed:"缺少交叉核对依据"},F=["error","cached","pending"],h=t=>c((t||"").slice(0,16).replace("T"," ")),j=(t,s)=>{const l=t.join(" ").toLowerCase();if(!/^\d{4,6}(?:[\s,，、]+\d{4,6})+$/.test(s))return l.includes(s);const a=l.match(/\d+/g)||[];return s.split(/[\s,，、]+/).some(i=>a.includes(i))};function x(t){const{trigger:s,delay:l}=t||{};if(s==="push")return"代码更新后采集";if(s==="workflow_dispatch")return"手动采集";if(s!=="schedule"||!Number.isInteger(l)||l<0)return"";if(!l)return"定时检查准时启动";const a=Math.floor(l/60),i=l%60;return"定时检查晚了 "+[a&&a+" 小时",i&&i+" 分钟"].filter(Boolean).join(" ")}function U(t){const s=t.history.filter(i=>x(i.timing));if(!s.length)return"";const l=s[0];return`<details class="trust-timing"><summary>${l.batch_id===t.batch_id?x(l.timing):"查看最近采集"} · 采集时间线</summary>
    <p>北京时间。只列出已发布的批次，跳过和失败的检查可在 GitHub 运行日志查看。</p>
    <ol>${s.map(({timing:i,generated_at:o})=>`<li>
      <b>${x(i)}</b>
      <span>${i.planned?"计划 "+h(i.planned).slice(5)+" · ":""}检查 ${h(i.checked).slice(5)}</span>
      <span>生成 ${h(o).slice(5)}</span></li>`).join("")}</ol>
  </details>`}function P(t,s,l="",a=!1){const i=l.trim().toLowerCase();return Object.entries(t.recent?.[s]||{}).filter(([o,n])=>/^\d{6}$/.test(o)&&(!a||n.nav==null)&&j([o,t.names?.[o]],i)).map(([o,n])=>({code:o,name:t.names?.[o]||o,...n,origin:n.nav==null?"":n.source||"东方财富"})).sort((o,n)=>+(o.nav!=null)-+(n.nav!=null)||o.code.localeCompare(n.code))}function V(t,s,l){const a=(n,g)=>Number.isFinite(n)?n.toFixed(g):"—",i=s.filter(n=>n.nav!=null).length,o=n=>n.raw_conflict?"报价不一致":n.raw_retained?"沿用 "+n.raw_checked_at.slice(5,16).replace("T"," ")+" 核对结果":n.raw_source||"待双源核对";t.innerHTML=`<div class="session-note">筛选中 ${s.length} 只 · 当日净值 ${i} 只<span>收盘价取两家核对一致的不复权价格。走势可能经过复权，净申赎为估算值。</span></div>`+(s.length?`<ul>${s.map(n=>`<li class="session-row">
      <a href="#/symbol/${n.code}">${c(n.name)}<small>${n.code} · ${c(l.slice(5))}</small></a>
      <span><small>单位净值</small><strong class="${n.nav==null?"pending":""}">${n.nav==null?"待补":a(n.nav,4)}</strong><small>${c(n.origin)}</small></span>
      <span><small>收盘价</small>${a(n.raw,3)}<small>${c(o(n))}</small></span>
      <span><small>份额 / 亿份</small>${a(n.shares,4)}</span>
      <span><small>净申赎 / 亿</small>${a(n.flow,2)}</span>
      ${Number.isFinite(n.close)&&n.raw!==n.close?`<small class="session-chart">走势图用价 ${a(n.close,3)} · ${n.raw==null?"收盘价待核对":"与不复权收盘价分列"}</small>`:""}
    </li>`).join("")}</ul>`:"当前条件下没有匹配的 ETF")}function z(t){const s=t.expected&&t.expected!==t.as_of?" · 目标 "+t.expected.slice(5):"";return`<li class="trust-item">
    <div><strong>${c(t.name)}</strong><small>${c(t.source||"来源未确认")}</small></div>
    <span>${c(t.note||t.group)}</span>
    <time>${c((t.as_of||"暂无日期")+s)}</time>
    <b data-status="${c(t.state)}">${q[t.state]||"待复核"}</b>
  </li>`}function J(t,s){const l=[];for(const{code:a,field:i,dates:o}of t.gaps.items){const n=i==="nav"?"净值":i==="close"?"收盘价":"份额";j([a,n,...o],s)&&l.push(`<details><summary>${c(a)} · ${n}仍缺 ${o.length} 日</summary>${c(o.join("　"))}</details>`)}for(const a of t.events){const i=[a.key,I[a.kind],a.source].join(" · ")+(a.count>1?" × "+a.count:"");j([i],s)&&l.push(`<p>${c(i)}</p>`)}return l.join("")||(s?"没有匹配的记录":"本批次没有额外补采或切换记录。")}function K(t,s){const{coverage:l,actions:a,counts:i,gaps:o}=s,n=i.error+i.cached,g=[...new Set(s.rows.filter(e=>e.state==="pending"&&/^\d{6}\//.test(e.key)).map(e=>e.key.split("/")[0]))];function R(e){const u=e&&s.recent?.[e],v=p=>u?Object.values(u).filter(r=>Number.isFinite(r[p])).length:l[p];return`<div><strong>${u?"ETF 当日记录":"ETF 数据进度"}</strong><small>交易日 ${c(e||s.target)}</small></div>`+[["份额","shares"],["净申赎","flow"],["当日净值","nav"]].map(([p,r])=>{const S=v(r);return`<div><small>${p}</small><strong>${S}<em> / ${l.total}</em></strong><progress aria-label="${p}" max="${l.total||1}" value="${S}"></progress></div>`}).join("")}const L=[["watch","需关注"],["all","全部数据"],["repair","补采记录"]],k=Object.keys(s.recent||{}).sort().reverse();k.length&&L.splice(1,0,["daily","按日核对"]),t.innerHTML=`<div class="trust-head">
      <div><h2>数据可信度中心</h2><small>本批采集于 ${h(s.generated_at)} 北京时间</small></div>
      <div class="trust-health" data-level="${n||i.pending?"warn":"ok"}">${n?n+" 项需复核":"无异常报价"} · ${i.pending} 项待披露</div>
    </div>
    ${U(s)}
    <div class="trust-kpi"></div>
    ${g.length?`<div class="trust-pending"><span>待披露项涉及 <strong>${g.length} 只 ETF</strong>，净值和申赎分别计数。</span><div>${g.map(e=>`<button type="button" aria-pressed="false" data-fund="${e}">${e}</button>`).join("")}</div></div>`:""}
    <p class="trust-explain">近 ${o.window} 个交易日${o.total?"仍缺 "+o.total+" 条逾期记录":"未发现逾期缺口"}，不含待披露项。本轮补回 ${(a.shares||0)+(a.nav||0)} 条，重试 ${a.retry||0} 次，切换行情源 ${a.switch||0} 次。</p>
    <div class="trust-tools">
      <div role="group" aria-label="查看范围">${L.map(([e,u])=>`<button type="button" data-view="${e}">${u}</button>`).join("")}</div>
      <input type="search" placeholder="搜索代码、指标或来源" aria-label="搜索可信度记录">
    </div>
    <div class="session-tools" hidden>
      <select aria-label="核对交易日">${k.map(e=>`<option>${c(e)}</option>`).join("")}</select>
      <button type="button" aria-pressed="false" data-missing>只看缺净值</button>
      <button type="button" data-export>导出 CSV</button>
    </div>
    <div class="trust-list" tabindex="0" aria-live="polite" aria-label="数据检查结果"></div>
    <details class="trust-guide"><summary>如何判断这 ${s.rows.length} 项数据</summary>
      <div>${Object.entries(q).map(([e,u])=>`<span>${u} ${i[e]}</span>`).join("")}</div>
      <p>已核验表示同日收盘价通过双源比对。单源有效表示有可用依据，未另做独立复核。休市按当地日历判断。缓存保留原日期，异常项需查看原因。</p>
      <p>本站给境内净值留 1 个交易日、跨境净值留 2 个交易日。资金流是估算值，使用近期净值时会单独标明。进度按基金数统计，下方按数据项计数。</p>
      <p>批次 ${c(s.batch_id)} · 最近 ${s.history.length} 次采集</p>
      ${s.history.map(e=>`<p>${h(e.generated_at)}　复核 ${e.alerts} 项　补回 ${e.filled} 条</p>`).join("")}
    </details>`;const b=t.querySelector(".trust-list"),f=t.querySelector("input"),A=t.querySelectorAll("button[data-view]"),H=t.querySelectorAll("[data-fund]"),y=t.querySelector(".session-tools"),m=y.querySelector("select"),w=y.querySelector("[data-missing]"),C=y.querySelector("[data-export]"),M=t.querySelector(".trust-pending"),T=t.querySelector(".trust-kpi"),B=t.querySelector(".trust-explain"),D=t.querySelector(".trust-health"),N=t.querySelector(".trust-timing"),O=new URLSearchParams(location.hash.split("?")[1]),E=O.get("date");let d=k.includes(E)?"daily":"watch";d==="daily"&&(m.value=E,f.value=(O.get("fund")||"").slice(0,120));let _=[];function $(){const e=f.value.trim().toLowerCase(),u=d==="daily";y.hidden=!u,M&&(M.hidden=u),B.hidden=D.hidden=u,N&&(N.hidden=u);const v=u?m.value:"";T.dataset.date!==v&&(T.dataset.date=v,T.innerHTML=R(v)),f.placeholder=u?"基金名称或代码，多只用空格隔开":"搜索代码、指标或来源";for(const r of H)r.setAttribute("aria-pressed",String(d==="watch"&&e===r.dataset.fund));for(const r of A)r.setAttribute("aria-pressed",String(d===r.dataset.view));if(b.scrollTop=0,u){_=P(s,m.value,e,w.getAttribute("aria-pressed")==="true"),C.disabled=!_.length,V(b,_,m.value);return}if(d==="repair"){b.innerHTML=J(s,e);return}const p=s.rows.filter(r=>(d==="all"||F.includes(r.state))&&j([r.key,r.group,r.name,r.source,q[r.state],r.note,r.as_of,r.expected,s.names?.[r.key.split("/")[0]]],e));d==="watch"&&p.sort((r,S)=>F.indexOf(r.state)-F.indexOf(S.state)),b.innerHTML=p.length?"<ul>"+p.map(z).join("")+"</ul>":e?"本页没有匹配的记录":"当前无需跟进。"}for(const e of A)e.onclick=()=>{d=e.dataset.view,$()};for(const e of H)e.onclick=()=>{f.value=d==="watch"&&f.value===e.dataset.fund?"":e.dataset.fund,d="watch",$()};f.oninput=$,m.onchange=$,w.onclick=()=>{w.setAttribute("aria-pressed",String(w.getAttribute("aria-pressed")!=="true")),$()},C.onclick=()=>G("ETF-"+m.value+".csv",["交易日","代码","名称","当日净值","净值来源","收盘价","份额(亿份)","净申赎估算(亿元)","数据批次","不复权收盘价来源","走势图用价","收盘核对批次时间"],_.map(e=>[m.value,e.code,e.name,e.nav,e.origin,e.raw,e.shares,e.flow,s.batch_id,e.raw_conflict?"报价不一致":(e.raw_retained?"沿用 ":"")+(e.raw_source||""),e.close,e.raw_checked_at])),$(),t.dataset.batch=s.batch_id}export{K as mountTrust,P as sessionRows,x as timingLabel};
