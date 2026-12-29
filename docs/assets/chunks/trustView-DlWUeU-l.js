import"./studio-panel-styles-BVHkOPSq.js";import{e as c}from"./opening-a4xEWcXw.js";import{e as U}from"../main-CSValzOm.js";const H={verified:"已核验",single:"单源有效",pending:"等待披露",cached:"沿用缓存",error:"数据异常",closed:"休市豁免"},V={retry:"重试",incomplete:"历史不全，核对备用源",failed:"请求失败",switch:"切换行情源",shares:"补回份额",nav:"补回净值",conflict:"数值冲突",precision:"备用净值精度较低，保留原值",unconfirmed:"缺少交叉核对依据"},C=["error","cached","pending"],k=e=>c((e||"").slice(0,16).replace("T"," ")),L=(e,s)=>{const r=e.join(" ").toLowerCase();if(!/^\d{4,6}(?:[\s,，、]+\d{4,6})+$/.test(s))return r.includes(s);const a=r.match(/\d+/g)||[];return s.split(/[\s,，、]+/).some(i=>a.includes(i))};function O(e){const{trigger:s,delay:r}=e||{};if(s==="external")return"独立云端调度";if(s==="push")return"代码更新后采集";if(s==="workflow_dispatch")return"手动采集";if(s!=="schedule"||!Number.isInteger(r)||r<0)return"";if(!r)return"定时检查准时启动";const a=Math.floor(r/60),i=r%60;return"定时检查晚了 "+[a&&a+" 小时",i&&i+" 分钟"].filter(Boolean).join(" ")}function z(e){const s=e.history.filter(i=>O(i.timing));if(!s.length)return"";const r=s[0];return`<details class="trust-timing"><summary>${r.batch_id===e.batch_id?O(r.timing):"查看最近采集"} · 采集时间线</summary>
    <p>北京时间。只列出已发布的批次，跳过和失败的检查可在 GitHub 运行日志查看。</p>
    <ol>${s.map(({timing:i,generated_at:l})=>`<li>
      <b>${O(i)}</b>
      <span>${i.planned?"计划 "+k(i.planned).slice(5)+" · ":""}检查 ${k(i.checked).slice(5)}</span>
      <span>生成 ${k(l).slice(5)}</span></li>`).join("")}</ol>
  </details>`}const J={late:"日期滞后",incomplete:"历史不全或精度不足",failed:"未取到可用记录",conflict:"记录冲突"};function B(e,s=!1){if(!e?.length)return"";const r=e.filter(l=>l.score!==null),a=r.filter(l=>l.score<100).length,i=a?a+" 个渠道有缺口":r.length?"已评分渠道均可用":"等待披露";return`<details class="source-health"${s?" open":""}>
    <summary>数据源健康 <span>${i}</span></summary>
    <p>分数是本批可用记录的百分比。每个渠道对同一标的只计一次，待披露不扣分。备用源可接替有缺口的渠道。均值取最近 7 批中有分数的批次。</p>
    <div class="health-grid">${e.map(l=>{const{name:n,counts:d,score:g,mean:x,samples:b,issues:y}=l,v=Object.values(d).reduce((w,j)=>w+j,0)-d.pending,m=Object.entries(J).map(([w,j])=>{const h=Object.keys(y).filter($=>y[$]===w);return h.length?`<div>${j} · ${c(h.join("、"))}</div>`:""}).join("");return`<div class="source-stat" data-state="${g===null?"wait":g<100?"gap":"ok"}">
        <div><b>${c(n)}</b><strong>${g===null?"待披露":g+" 分"}</strong></div>
        ${g===null?"":`<progress max="100" value="${g}" aria-label="${c(n)}可用率"></progress>`}
        <small>${v?"可用 "+d.ok+" / "+v:""}${d.pending?"　待披露 "+d.pending:""}${b>1?"　"+b+" 批均值 "+x:""}</small>
        ${m?`<details><summary>查看缺口</summary>${m}</details>`:""}
      </div>`}).join("")}</div>
  </details>`}function D(e,s,r="",a=!1){const i=r.trim().toLowerCase();return Object.entries(e.recent?.[s]||{}).filter(([l,n])=>/^\d{6}$/.test(l)&&(!a||n.nav==null)&&L([l,e.names?.[l]],i)).map(([l,n])=>({code:l,name:e.names?.[l]||l,...n,origin:n.nav==null?"":n.source||"东方财富"})).sort((l,n)=>+(l.nav!=null)-+(n.nav!=null)||l.code.localeCompare(n.code))}function K(e,s,r){const a=(n,d)=>Number.isFinite(n)?n.toFixed(d):"—",i=s.filter(n=>n.nav!=null).length,l=n=>n.raw_conflict?"报价不一致":n.raw_retained?"沿用 "+n.raw_checked_at.slice(5,16).replace("T"," ")+" 核对结果":n.raw_source||"待双源核对";e.innerHTML=`<div class="session-note">筛选中 ${s.length} 只 · 当日净值 ${i} 只<span>收盘价取两家核对一致的不复权价格。走势可能经过复权，净申赎为估算值。</span></div>`+(s.length?`<ul>${s.map(n=>`<li class="session-row">
      <a href="#/symbol/${n.code}">${c(n.name)}<small>${n.code} · ${c(r.slice(5))}</small></a>
      <span><small>单位净值</small><strong class="${n.nav==null?"pending":""}">${n.nav==null?"待补":a(n.nav,4)}</strong><small>${c(n.origin)}</small></span>
      <span><small>收盘价</small>${a(n.raw,3)}<small>${c(l(n))}</small></span>
      <span><small>份额 / 亿份</small>${a(n.shares,4)}</span>
      <span><small>净申赎 / 亿</small>${a(n.flow,2)}</span>
      ${Number.isFinite(n.close)&&n.raw!==n.close?`<small class="session-chart">走势图用价 ${a(n.close,3)} · ${n.raw==null?"收盘价待核对":"与不复权收盘价分列"}</small>`:""}
    </li>`).join("")}</ul>`:"当前条件下没有匹配的 ETF")}function Q(e){const s=e.expected&&e.expected!==e.as_of?" · 目标 "+e.expected.slice(5):"";return`<li class="trust-item">
    <div><strong>${c(e.name)}</strong><small>${c(e.source||"来源未确认")}</small></div>
    <span>${c(e.note||e.group)}</span>
    <time>${c((e.as_of||"暂无日期")+s)}</time>
    <b data-status="${c(e.state)}">${H[e.state]||"待复核"}</b>
  </li>`}function W(e,s){const r=[];for(const{code:a,field:i,dates:l}of e.gaps.items){const n=i==="nav"?"净值":i==="close"?"收盘价":"份额";L([a,n,...l],s)&&r.push(`<details><summary>${c(a)} · ${n}仍缺 ${l.length} 日</summary>${c(l.join("　"))}</details>`)}for(const a of e.events){const i=[a.key,V[a.kind],a.source].join(" · ")+(a.count>1?" × "+a.count:"");L([i],s)&&r.push(`<p>${c(i)}</p>`)}return r.join("")||(s?"没有匹配的记录":"本批次没有额外补采或切换记录。")}function X(e,s){const{coverage:r,actions:a,counts:i,gaps:l}=s,n=i.error+i.cached,d=[...new Set(s.rows.filter(t=>t.state==="pending"&&/^\d{6}\//.test(t.key)).map(t=>t.key.split("/")[0]))];function g(t){const u=t&&s.recent?.[t],_=f=>u?Object.values(u).filter(o=>Number.isFinite(o[f])).length:r[f];return`<div><strong>${u?"ETF 当日记录":"ETF 数据进度"}</strong><small>交易日 ${c(t||s.target)}</small></div>`+[["份额","shares"],["净申赎","flow"],["当日净值","nav"]].map(([f,o])=>{const F=_(o);return`<div><small>${f}</small><strong>${F}<em> / ${r.total}</em></strong><progress aria-label="${f}" max="${r.total||1}" value="${F}"></progress></div>`}).join("")}const x=[["watch","需关注"],["all","全部数据"],["repair","补采记录"]],b=new URLSearchParams(location.hash.split("?")[1]),y=Object.keys(s.recent||{}).sort().reverse();y.length&&x.splice(1,0,["daily","按日核对"]),e.innerHTML=`<div class="trust-head">
      <div><h2>数据可信度中心</h2><small>本批采集于 ${k(s.generated_at)} 北京时间</small></div>
      <div class="trust-health" data-level="${n||i.pending?"warn":"ok"}">${n?n+" 项需复核":"无异常报价"} · ${i.pending} 项待披露</div>
    </div>
    ${z(s)}
    ${B(s.health,b.get("health")==="1")}
    <div class="trust-kpi"></div>
    ${d.length?`<div class="trust-pending"><span>待披露项涉及 <strong>${d.length} 只 ETF</strong>，净值和申赎分别计数。</span><div>${d.map(t=>`<button type="button" aria-pressed="false" data-fund="${t}">${t}</button>`).join("")}</div></div>`:""}
    <p class="trust-explain">近 ${l.window} 个交易日${l.total?"仍缺 "+l.total+" 条逾期记录":"未发现逾期缺口"}，不含待披露项。本轮补回 ${(a.shares||0)+(a.nav||0)} 条，重试 ${a.retry||0} 次，切换行情源 ${a.switch||0} 次。</p>
    <div class="trust-tools">
      <div role="group" aria-label="查看范围">${x.map(([t,u])=>`<button type="button" data-view="${t}">${u}</button>`).join("")}</div>
      <input type="search" placeholder="搜索代码、指标或来源" aria-label="搜索可信度记录">
    </div>
    <div class="session-tools" hidden>
      <select aria-label="核对交易日">${y.map(t=>`<option>${c(t)}</option>`).join("")}</select>
      <button type="button" aria-pressed="false" data-missing>只看缺净值</button>
      <button type="button" data-export>导出 CSV</button>
    </div>
    <div class="trust-list" tabindex="0" aria-live="polite" aria-label="数据检查结果"></div>
    <details class="trust-guide"><summary>如何判断这 ${s.rows.length} 项数据</summary>
      <div>${Object.entries(H).map(([t,u])=>`<span>${u} ${i[t]}</span>`).join("")}</div>
      <p>已核验表示同日收盘价通过双源比对。单源有效表示有可用依据，未另做独立复核。休市按当地日历判断。缓存保留原日期，异常项需查看原因。</p>
      <p>本站给境内净值留 1 个交易日、跨境净值留 2 个交易日。资金流是估算值，使用近期净值时会单独标明。进度按基金数统计，下方按数据项计数。</p>
      <p>批次 ${c(s.batch_id)} · 最近 ${s.history.length} 次采集</p>
      ${s.history.map(t=>`<p>${k(t.generated_at)}　复核 ${t.alerts} 项　补回 ${t.filled} 条</p>`).join("")}
    </details>`;const v=e.querySelector(".trust-list"),m=e.querySelector("input"),w=e.querySelectorAll("button[data-view]"),j=e.querySelectorAll("[data-fund]"),h=e.querySelector(".session-tools"),$=h.querySelector("select"),T=h.querySelector("[data-missing]"),M=h.querySelector("[data-export]"),N=e.querySelector(".trust-pending"),A=e.querySelector(".trust-kpi"),G=e.querySelector(".trust-explain"),I=e.querySelector(".trust-health"),E=e.querySelector(".trust-timing"),P=e.querySelector(".source-health"),R=b.get("date");let p=y.includes(R)?"daily":"watch";p==="daily"&&($.value=R,m.value=(b.get("fund")||"").slice(0,120));let q=[];function S(){const t=m.value.trim().toLowerCase(),u=p==="daily";h.hidden=!u,N&&(N.hidden=u),G.hidden=I.hidden=u,E&&(E.hidden=u),P&&(P.hidden=u);const _=u?$.value:"";A.dataset.date!==_&&(A.dataset.date=_,A.innerHTML=g(_)),m.placeholder=u?"基金名称或代码，多只用空格隔开":"搜索代码、指标或来源";for(const o of j)o.setAttribute("aria-pressed",String(p==="watch"&&t===o.dataset.fund));for(const o of w)o.setAttribute("aria-pressed",String(p===o.dataset.view));if(v.scrollTop=0,u){q=D(s,$.value,t,T.getAttribute("aria-pressed")==="true"),M.disabled=!q.length,K(v,q,$.value);return}if(p==="repair"){v.innerHTML=W(s,t);return}const f=s.rows.filter(o=>(p==="all"||C.includes(o.state))&&L([o.key,o.group,o.name,o.source,H[o.state],o.note,o.as_of,o.expected,s.names?.[o.key.split("/")[0]]],t));p==="watch"&&f.sort((o,F)=>C.indexOf(o.state)-C.indexOf(F.state)),v.innerHTML=f.length?"<ul>"+f.map(Q).join("")+"</ul>":t?"本页没有匹配的记录":"当前无需跟进。"}for(const t of w)t.onclick=()=>{p=t.dataset.view,S()};for(const t of j)t.onclick=()=>{m.value=p==="watch"&&m.value===t.dataset.fund?"":t.dataset.fund,p="watch",S()};m.oninput=S,$.onchange=S,T.onclick=()=>{T.setAttribute("aria-pressed",String(T.getAttribute("aria-pressed")!=="true")),S()},M.onclick=()=>U("ETF-"+$.value+".csv",["交易日","代码","名称","当日净值","净值来源","收盘价","份额(亿份)","净申赎估算(亿元)","数据批次","不复权收盘价来源","走势图用价","收盘核对批次时间"],q.map(t=>[$.value,t.code,t.name,t.nav,t.origin,t.raw,t.shares,t.flow,s.batch_id,t.raw_conflict?"报价不一致":(t.raw_retained?"沿用 ":"")+(t.raw_source||""),t.close,t.raw_checked_at])),S(),e.dataset.batch=s.batch_id}export{X as mountTrust,D as sessionRows,B as sourcePanel,O as timingLabel};
