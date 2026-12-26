import"./studio-panel-styles-DDGqDYRD.js";import{h as c,g as C,e as d}from"../main.js";const w=[["roe","加权净资产收益率","%"],["growth","扣非净利润同比","%"],["cash_ratio","经营现金流 / 净利润"," 倍"],["debt","资产负债率","%"]],A={"03-31":"一季度","06-30":"上半年","09-30":"前三季度","12-31":"全年"},p=e=>c(e,2,"%"),$=e=>c(e/1e8)+" 亿元",m=e=>e===0?"持平":(e>0?"增长 ":"下降 ")+p(Math.abs(e)),f=e=>/^\d{4}-\d\d-\d\d$/.test(e),y=(e,s)=>`<a href="${d(e)}" target="_blank" rel="noopener noreferrer">${s} ↗</a>`;function v(e){return e&&typeof e.code=="string"&&/^\d{6}$/.test(e.code)&&f(e.day)&&f(e.period)&&f(e.notice)&&e.period<=e.notice&&e.notice<=e.day&&e.name&&e.industry&&["profit","core","revenue","sales_growth","cash","eligible","coverage","pool"].every(s=>Number.isFinite(e[s]))&&w.every(([s])=>Number.isFinite(e[s])&&Number.isFinite(e.medians?.[s]))&&Array.isArray(e.prices)&&e.prices.length>=21&&e.prices.at(-1)?.[0]===e.day&&e.prices.every(([s,o],t,i)=>f(s)&&(!t||s>i[t-1][0])&&Number.isFinite(o)&&o>0)}function g(e,s){const o=e.slice(-s-1),t=o.map(a=>a[1]),i=Math.min(...t),r=Math.max(...t),u=(t.at(-1)/t[0]-1)*100,n=t.map((a,h)=>[4+412*h/(o.length-1),r===i?47:86-78*(a-i)/(r-i)]),l=n.map(([a,h])=>a.toFixed(1)+","+h.toFixed(1)).join(" ");return`<div class="ds-row"><span>收盘 <b>${c(t.at(-1))}</b> 元</span>
    <strong>近 ${o.length-1} 日 ${C(u,2,"%")}</strong></div>
    <svg viewBox="0 0 420 94" preserveAspectRatio="none" role="img" aria-label="区间最低收盘 ${c(i)} 元，最高 ${c(r)} 元">
      <defs><linearGradient id="ds-fill" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".22"/><stop offset="1" stop-color="currentColor" stop-opacity=".01"/></linearGradient></defs>
      <path d="M4 47H416" stroke="currentColor" opacity=".22" stroke-dasharray="3 4"/>
      <polygon points="4,94 ${l} 416,94" fill="url(#ds-fill)"/>
      <polyline points="${l}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
      <circle cx="416" cy="${n.at(-1)[1]}" r="3.5" fill="currentColor"/>
    </svg><div class="ds-row"><span>${o[0][0]}</span><span>${o.at(-1)[0]}</span></div>`}function x(e){const s=[],o=[],t=e.medians;e.roe>t.roe?s.push(`加权净资产收益率比样本中位数高 ${c(e.roe-t.roe)} 个百分点，同期每单位净资产创造了更多利润。`):o.push("加权净资产收益率没有超过样本中位数，需结合行业利润率和资产周转效率判断。"),e.debt<t.debt?s.push(`总资产中负债占 ${p(e.debt)}，低于样本中位数 ${p(t.debt)}。公司对负债的依赖相对较小。`):o.push(`资产负债率为 ${p(e.debt)}，不低于样本中位数。还要核对短期借款、到期债务和手头现金。`),e.cash_ratio>=1?s.push(`经营活动净流入 ${$(e.cash)}，相当于合并净利润的 ${c(e.cash_ratio)} 倍。`):o.push(`每 1 元合并净利润只对应 ${c(e.cash_ratio)} 元经营现金净流入。留意应收款和存货是否增加。`);const i=`扣除非经常性损益后，净利润为 ${$(e.core)}，同比${m(e.growth)}。`;e.growth>0?s.push(i):o.unshift(i),e.sales_growth<0&&o.push(`营业总收入同比${m(e.sales_growth)}，后续要看订单和售价能否企稳。`),e.note?.text&&o.push(d(e.note.text)),s.length||s.push(`归母净利润和扣非净利润均为正，经营活动也带来 ${$(e.cash)}净现金流。各项指标只达到基本门槛，仍需观察。`);const r=u=>u.map(n=>`<li>${n}</li>`).join("");return`<div class="ds-columns">
    <div><h3>为什么入选</h3><ul>${r(s)}</ul></div>
    <div><h3>需要留意</h3><ul>${r([...o,d(e.risk)])}</ul></div>
  </div>`}function _(e){if(!v(e))throw Error("Incomplete profile");const s=(e.code.startsWith("6")?"sh":"sz")+e.code,o=e.period.slice(0,4)+" 年"+(A[e.period.slice(5)]||"截至 "+e.period),t=[20,60].filter(r=>e.prices.length>r),i=/^https:\/\/static\.cninfo\.com\.cn\/finalpage\/[\d-]+\/\d+\.pdf(#page=\d+)?$/i.test(e.note?.url)?y(e.note.url,"财报原文"):y("https://www.cninfo.com.cn/new/disclosure/stock?stockCode="+e.code+(e.org?"&orgId="+encodeURIComponent(e.org):""),"公司公告");return`<article class="ds-sheet">
    <div class="ds-top">
      <div class="ds-intro">
        <div class="ds-label">${e.day}　·　${d(e.industry)}　/　${s.toUpperCase()}</div>
        <h2>${d(e.name)}</h2>
        <p>${o}，营业总收入 ${$(e.revenue)}，同比${m(e.sales_growth)}。归母净利润 ${$(e.profit)}，扣非净利润同比${m(e.growth)}。</p>
        <small>财报披露于 ${e.notice}${e.financials_as_of<e.day?"　·　沿用 "+d(e.financials_as_of)+" 的财报筛选数据":""}</small>
      </div>
      <div class="ds-trend">
        <div class="ds-row"><span>收盘走势 · 前复权</span>
          <div>${t.map(r=>`<button type="button" data-span="${r}" aria-pressed="${r===t.at(-1)}">${r} 日</button>`).join("")}</div></div>
        <div class="ds-price" aria-live="polite">${g(e.prices,t.at(-1))}</div>
      </div>
    </div>
    <dl class="ds-stats">${w.map(([r,u,n])=>`<div><dt>${u}</dt><dd>${c(e[r],2,n)}</dd>
      <dd>样本中位数 ${c(e.medians[r],2,n)}</dd></div>`).join("")}</dl>
    ${x(e)}
    <details><summary>怎么选的？　${e.pool} 家样本中，${e.coverage} 家可比，${e.eligible} 家达标</summary>
      <p>只看预选的 A 股非金融企业。取最新已披露财报中可比公司最多的同一报告期，至少覆盖一半样本。剔除带风险警示或退市标记、数据缺失或财报过旧的公司。通常采用期末距筛选日不超过 155 天的财报，三季报可放宽至 215 天，覆盖年报披露期。</p>
      <p>归母净利润、扣非净利润、经营现金流净额和加权净资产收益率都要为正。经营现金流净额至少是合并净利润的 0.8 倍，资产负债率不超过 65%。</p>
      <p>在同一期样本中按相对排名计分。经营现金流与净利润之比占 30%（超过 2 倍按 2 倍算），低负债占 30%，加权净资产收益率占 25%，扣非净利润同比增速占 15%。跳过最近 5 期已介绍的公司，取剩余最高分。跨行业比较会受商业模式影响。</p>
    </details>
    <footer class="ds-row"><div>${i} ${y("https://emweb.securities.eastmoney.com/PC_HSF10/NewFinanceAnalysis/Index?type=web&code="+s.toUpperCase(),"东方财富财务数据")} ${y("https://gu.qq.com/"+s,"腾讯行情")}</div>
      <span>仅供研究，未评估买入价格。过往表现不代表未来。</span></footer>
  </article>`}const k={insufficient:"本期可比财报不足或没有公司通过筛选。",price_pending:"还没拿到完整的收盘行情，等待下一次采集。",cooldown:"达标的公司最近 5 期都已介绍，本期暂缺。",unavailable:"本期公司数据暂时不可用。"};function S(e,s,o){if(!s||s.batch_id!==o?.batch_id||!f(s.day)||s.day!==o.meta.market_dates.CN||!Array.isArray(s.issues))throw Error("Unmatched profile batch");const t=s.status==="ready";if(t&&s.issues[0]?.day!==s.day)throw Error("Unmatched profile day");const i=s.issues.filter(l=>v(l)&&l.day<s.day);if(t){if(!v(s.issues[0]))throw Error("Incomplete issue");i.unshift(s.issues[0])}e.innerHTML=`<div class="ds-bar ds-row"><strong>每日一股 <span>／ A 股</span></strong>
    ${i.length>1||!t&&i.length?`<select aria-label="选择往期公司"><option value="">${t?"本期 · "+d(i[0].name):"查看往期"}</option>
      ${i.map((l,a)=>t&&!a?"":`<option value="${a}">${l.day} · ${d(l.name)}</option>`).join("")}</select>`:"<span>每个交易日收盘后更新</span>"}</div>
    ${t?"":`<p role="status">${s.day}　${d(k[s.status]||k.unavailable)}</p>`}
    <div class="ds-body"></div>`;const r=e.querySelector(".ds-body"),u=l=>{const a=i[l];r.innerHTML=a?_(a):"";for(const h of r.querySelectorAll("[data-span]"))h.onclick=()=>{for(const b of r.querySelectorAll("[data-span]"))b.setAttribute("aria-pressed",String(b===h));r.querySelector(".ds-price").innerHTML=g(a.prices,Number(h.dataset.span))}},n=e.querySelector("select");n&&(n.onchange=()=>u(n.value||(t?0:-1))),t&&u(0)}export{g as priceChart,_ as profileHTML,S as renderDailyStock};
