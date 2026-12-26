import"./studio-panel-styles-aPr930BZ.js";import{e as i}from"../main-wcJWW8Pr.js";const $={verified:"已核验",single:"单源有效",pending:"等待披露",cached:"沿用缓存",error:"数据异常",closed:"休市豁免"},w={retry:"重试",incomplete:"历史不全，核对备用源",failed:"请求失败",switch:"切换行情源",shares:"补回份额",nav:"补回净值",conflict:"数值冲突",unconfirmed:"缺少交叉核对依据"},v=["error","cached","pending"],b=t=>i((t||"").slice(0,16).replace("T"," ")),f=(t,e)=>t.join(" ").toLowerCase().includes(e);function T(t){const e=t.expected&&t.expected!==t.as_of?" · 目标 "+t.expected.slice(5):"";return`<li class="trust-item">
    <div><strong>${i(t.name)}</strong><small>${i(t.source||"来源未确认")}</small></div>
    <span>${i(t.note||t.group)}</span>
    <time>${i((t.as_of||"暂无日期")+e)}</time>
    <b data-status="${i(t.state)}">${$[t.state]||"待复核"}</b>
  </li>`}function _(t,e){const r=[];for(const{code:n,field:l,dates:c}of t.gaps.items){const d=l==="nav"?"净值":l==="close"?"收盘价":"份额";f([n,d,...c],e)&&r.push(`<details><summary>${i(n)} · ${d}仍缺 ${c.length} 日</summary>${i(c.join("　"))}</details>`)}for(const n of t.events){const l=[n.key,w[n.kind],n.source].join(" · ")+(n.count>1?" × "+n.count:"");f([l],e)&&r.push(`<p>${i(l)}</p>`)}return r.join("")||(e?"没有匹配的记录":"本批次没有额外补采或切换记录。")}function k(t,e){const{coverage:r,actions:n,counts:l,gaps:c}=e,d=l.error+l.cached,y=[["份额",r.shares],["资金流",r.flow],["当日净值",r.nav]],x=[["watch","需关注"],["all","全部数据"],["repair","补采记录"]];t.innerHTML=`<div class="trust-head">
      <div><h2>数据可信度中心</h2><small>本批采集于 ${b(e.generated_at)} 北京时间</small></div>
      <div class="trust-health" data-level="${d?"warn":"ok"}">${d?d+" 项需复核":"暂无异常"} · ${l.pending} 项待披露</div>
    </div>
    <div class="trust-kpi">
      <div><strong>ETF 数据进度</strong><small>交易日 ${i(e.target)}</small></div>
      ${y.map(([s,o])=>`<div><small>${s}</small><strong>${o}<em> / ${r.total}</em></strong><progress max="${r.total||1}" value="${o}"></progress></div>`).join("")}
    </div>
    <p class="trust-explain">近 ${c.window} 个交易日仍缺 ${c.total} 条历史记录，已扣除等待披露的日期。本轮补回 ${(n.shares||0)+(n.nav||0)} 条，重试 ${n.retry||0} 次，切换行情源 ${n.switch||0} 次。</p>
    <div class="trust-tools">
      <div role="group" aria-label="查看范围">${x.map(([s,o])=>`<button type="button" data-view="${s}">${o}</button>`).join("")}</div>
      <input type="search" placeholder="搜索代码、指标或来源" aria-label="搜索可信度记录">
    </div>
    <div class="trust-list" tabindex="0" aria-live="polite" aria-label="数据检查结果"></div>
    <details class="trust-guide"><summary>如何判断这 ${e.rows.length} 项数据</summary>
      <div>${Object.entries($).map(([s,o])=>`<span>${o} ${l[s]}</span>`).join("")}</div>
      <p>已核验表示同日收盘价通过双源比对。单源有效表示有可用依据，未另做独立复核。休市按当地日历判断。缓存保留原日期，异常项需查看原因。</p>
      <p>本站给境内净值留 1 个交易日、跨境净值留 2 个交易日。资金流是估算值，使用近期净值时会单独标明。进度按基金数统计，下方按数据项计数。</p>
      <p>批次 ${i(e.batch_id)} · 最近 ${e.history.length} 次采集</p>
      ${e.history.map(s=>`<p>${b(s.generated_at)}　复核 ${s.alerts} 项　补回 ${s.filled} 条</p>`).join("")}
    </details>`;const u=t.querySelector(".trust-list"),g=t.querySelector("input"),h=t.querySelectorAll("button[data-view]");let p="watch";function m(){const s=g.value.trim().toLowerCase();for(const a of h)a.setAttribute("aria-pressed",String(p===a.dataset.view));if(u.scrollTop=0,p==="repair"){u.innerHTML=_(e,s);return}const o=e.rows.filter(a=>(p==="all"||v.includes(a.state))&&f([a.key,a.group,a.name,a.source,$[a.state],a.note,a.as_of,a.expected],s));p==="watch"&&o.sort((a,j)=>v.indexOf(a.state)-v.indexOf(j.state)),u.innerHTML=o.length?"<ul>"+o.map(T).join("")+"</ul>":s?"本页没有匹配的记录":"当前无需跟进。"}for(const s of h)s.onclick=()=>{p=s.dataset.view,m()};g.oninput=m,m(),t.dataset.batch=e.batch_id}export{k as mountTrust};
