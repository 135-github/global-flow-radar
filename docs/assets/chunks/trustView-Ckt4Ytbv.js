import"./studio-panel-styles-DVHm3VNK.js";import{e as o}from"./opening-a4xEWcXw.js";const v={verified:"已核验",single:"单源有效",pending:"等待披露",cached:"沿用缓存",error:"数据异常",closed:"休市豁免"},T={retry:"重试",incomplete:"历史不全，核对备用源",failed:"请求失败",switch:"切换行情源",shares:"补回份额",nav:"补回净值",conflict:"数值冲突",unconfirmed:"缺少交叉核对依据"},g=["error","cached","pending"],w=e=>o((e||"").slice(0,16).replace("T"," ")),h=(e,s)=>e.join(" ").toLowerCase().includes(s);function S(e){const s=e.expected&&e.expected!==e.as_of?" · 目标 "+e.expected.slice(5):"";return`<li class="trust-item">
    <div><strong>${o(e.name)}</strong><small>${o(e.source||"来源未确认")}</small></div>
    <span>${o(e.note||e.group)}</span>
    <time>${o((e.as_of||"暂无日期")+s)}</time>
    <b data-status="${o(e.state)}">${v[e.state]||"待复核"}</b>
  </li>`}function _(e,s){const r=[];for(const{code:n,field:i,dates:d}of e.gaps.items){const p=i==="nav"?"净值":i==="close"?"收盘价":"份额";h([n,p,...d],s)&&r.push(`<details><summary>${o(n)} · ${p}仍缺 ${d.length} 日</summary>${o(d.join("　"))}</details>`)}for(const n of e.events){const i=[n.key,T[n.kind],n.source].join(" · ")+(n.count>1?" × "+n.count:"");h([i],s)&&r.push(`<p>${o(i)}</p>`)}return r.join("")||(s?"没有匹配的记录":"本批次没有额外补采或切换记录。")}function L(e,s){const{coverage:r,actions:n,counts:i,gaps:d}=s,p=i.error+i.cached,$=[...new Set(s.rows.filter(t=>t.state==="pending"&&/^\d{6}\//.test(t.key)).map(t=>t.key.split("/")[0]))],x=[["份额",r.shares],["资金流",r.flow],["当日净值",r.nav]],j=[["watch","需关注"],["all","全部数据"],["repair","补采记录"]];e.innerHTML=`<div class="trust-head">
      <div><h2>数据可信度中心</h2><small>本批采集于 ${w(s.generated_at)} 北京时间</small></div>
      <div class="trust-health" data-level="${p||i.pending?"warn":"ok"}">${p?p+" 项需复核":"无异常报价"} · ${i.pending} 项待披露</div>
    </div>
    <div class="trust-kpi">
      <div><strong>ETF 数据进度</strong><small>交易日 ${o(s.target)}</small></div>
      ${x.map(([t,l])=>`<div><small>${t}</small><strong>${l}<em> / ${r.total}</em></strong><progress max="${r.total||1}" value="${l}"></progress></div>`).join("")}
    </div>
    ${$.length?`<div class="trust-pending"><span>待披露项涉及 <strong>${$.length} 只 ETF</strong>，净值和申赎分别计数。</span><div>${$.map(t=>`<button type="button" aria-pressed="false" data-fund="${t}">${t}</button>`).join("")}</div></div>`:""}
    <p class="trust-explain">近 ${d.window} 个交易日${d.total?"仍缺 "+d.total+" 条历史记录":"的历史记录已齐"}，已扣除等待披露的日期。本轮补回 ${(n.shares||0)+(n.nav||0)} 条，重试 ${n.retry||0} 次，切换行情源 ${n.switch||0} 次。</p>
    <div class="trust-tools">
      <div role="group" aria-label="查看范围">${j.map(([t,l])=>`<button type="button" data-view="${t}">${l}</button>`).join("")}</div>
      <input type="search" placeholder="搜索代码、指标或来源" aria-label="搜索可信度记录">
    </div>
    <div class="trust-list" tabindex="0" aria-live="polite" aria-label="数据检查结果"></div>
    <details class="trust-guide"><summary>如何判断这 ${s.rows.length} 项数据</summary>
      <div>${Object.entries(v).map(([t,l])=>`<span>${l} ${i[t]}</span>`).join("")}</div>
      <p>已核验表示同日收盘价通过双源比对。单源有效表示有可用依据，未另做独立复核。休市按当地日历判断。缓存保留原日期，异常项需查看原因。</p>
      <p>本站给境内净值留 1 个交易日、跨境净值留 2 个交易日。资金流是估算值，使用近期净值时会单独标明。进度按基金数统计，下方按数据项计数。</p>
      <p>批次 ${o(s.batch_id)} · 最近 ${s.history.length} 次采集</p>
      ${s.history.map(t=>`<p>${w(t.generated_at)}　复核 ${t.alerts} 项　补回 ${t.filled} 条</p>`).join("")}
    </details>`;const f=e.querySelector(".trust-list"),u=e.querySelector("input"),b=e.querySelectorAll("button[data-view]"),y=e.querySelectorAll("[data-fund]");let c="watch";function m(){const t=u.value.trim().toLowerCase();for(const a of y)a.setAttribute("aria-pressed",String(c==="watch"&&t===a.dataset.fund));for(const a of b)a.setAttribute("aria-pressed",String(c===a.dataset.view));if(f.scrollTop=0,c==="repair"){f.innerHTML=_(s,t);return}const l=s.rows.filter(a=>(c==="all"||g.includes(a.state))&&h([a.key,a.group,a.name,a.source,v[a.state],a.note,a.as_of,a.expected],t));c==="watch"&&l.sort((a,k)=>g.indexOf(a.state)-g.indexOf(k.state)),f.innerHTML=l.length?"<ul>"+l.map(S).join("")+"</ul>":t?"本页没有匹配的记录":"当前无需跟进。"}for(const t of b)t.onclick=()=>{c=t.dataset.view,m()};for(const t of y)t.onclick=()=>{u.value=c==="watch"&&u.value===t.dataset.fund?"":t.dataset.fund,c="watch",m()};u.oninput=m,m(),e.dataset.batch=s.batch_id}export{L as mountTrust};
