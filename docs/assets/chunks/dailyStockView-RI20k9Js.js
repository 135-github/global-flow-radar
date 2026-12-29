import"./studio-panel-styles-Ba4EplSC.js";import{e as r,a as b,f as F}from"./opening-a4xEWcXw.js";const d=Number.isFinite,v=(e,t=2,s="")=>d(e)?b(e,t,s):"—",w=e=>v(e,2,"%"),N=e=>d(e)?v(e/1e8):"—",I=e=>d(e)?F(e,2,"%"):"—",k=(e,t)=>`<a href="${r(e)}" target="_blank" rel="noopener noreferrer">${r(t)} ↗</a>`,z=e=>`<thead><tr>${e.map(t=>`<th scope="col">${t}</th>`).join("")}</tr></thead>`,A=(e,t,s)=>`<div><dt>${r(e)}</dt><dd>${r(t)}</dd><dd>${r(s)}</dd></div>`,P=e=>e?e.slice(0,4)+" 年"+({"03-31":"一季度","06-30":"上半年","09-30":"前三季度","12-31":"全年"}[e.slice(5)]||""):"报告期暂缺";function W(e){const t=e.length===5&&e.every((o,a)=>o.year===e[0].year+a&&d(o.profit)&&d(o.core)),s=e[0]?.core,n=e.at(-1)?.core;return{full:t,profitable:t?e.filter(o=>o.profit>0&&o.core>0).length:null,cashYears:t&&e.every(o=>d(o.ratio)&&d(o.cash))?e.filter(o=>o.cash>0&&o.ratio>=1).length:null,growth:t&&e.every(o=>o.core>0)?((n/s)**.25-1)*100:null}}function B(e,t){const n=e.annual.map(i=>`<tr><th scope="row">${r(i.year)}</th><td>${N(i.profit)}</td><td>${N(i.core)}</td><td>${w(i.roe)}</td><td>${N(i.cash)}</td><td>${v(i.ratio)}</td></tr>`).join(""),o=d(t.growth)?"扣非净利润年均复合增长 "+I(t.growth)+"。":"",a=d(t.cashYears)?"经营现金流覆盖合并净利润的有 "+t.cashYears+" 年。":"现金流覆盖年数暂缺。";return`<section class="cr-pane cr-earn"><h3>五年盈利质量 <small>金额单位为亿元 <span class="cr-leg">· 可左右滑动</span></small></h3>
    <p>${t.full?o+a:"五份年报尚未齐全，暂不判断连续盈利或计算复合增速。"}</p>
    <div class="cr-scroll" tabindex="0"><table aria-label="连续五年盈利与现金流">${z(["年报","归母净利","扣非净利","加权 ROE","经营净现金流","现金净利比"])}<tbody>${n}</tbody></table></div>
    <small>盈利年数要求归母和扣非净利润都为正。现金净利比为经营净现金流除以合并净利润，达到 1 倍且现金流为正计为覆盖。</small></section>`}function M(e,t,s=!1){return d(e)?s&&e<=0?"不适用":!t||t.n<5||![t.low,t.high,t.median].every(d)?"样本不足":e<t.low?"低于区间":e>t.high?"高于区间":"区间内":"数据暂缺"}function E(e,t,s,n=!1){const o=n?v:w,a=M(t,s,n),i=s?.n>=5&&d(s.low)&&d(s.high);let u="";if(i&&d(t)&&(!n||t>0)&&s.high>s.low){const c=(s.high-s.low)*.35,l=Math.min(s.low-c,t),$=Math.max(s.high+c,t),y=p=>100*(p-l)/($-l);u=`<div class="cr-band" aria-hidden="true"><i style="left:${y(s.low)}%;width:${y(s.high)-y(s.low)}%"></i><b style="left:${y(t)}%"></b></div>`}return`<div class="cr-peer">
    <div><b>${e}</b><strong>${n&&t<=0?"—":o(t)}</strong><span>${a}</span></div>
    <div><span>同行 ${v(s?.n,0)} 家</span>${i?`<span>中位 ${o(s.median)}</span><span>${o(s.low)} – ${o(s.high)}</span>`:"<span>不足 5 家，暂不比较</span>"}</div>
    ${u}</div>`}function K(e){const t=M(e.pe,e.multiples.pe,!0),s=M(e.pb,e.multiples.pb,!0);let n="结合盈利的稳定程度和资产回报率，再判断价格是否合适。";return t==="不适用"?n="滚动盈利不为正，市盈率失去参考意义。先看利润何时恢复和现金够不够用。":[t,s].includes("样本不足")||[t,s].includes("数据暂缺")?n="比较依据不足，暂不下估值结论。":t==="低于区间"&&s==="高于区间"?n="按盈利看，定价低于多数同行。按净资产看却有溢价，要看高回报能否维持。":t==="低于区间"?n="盈利倍数偏低。若利润处在周期高位，市盈率也会暂时显得便宜。":t==="高于区间"?n="盈利倍数高于多数同行，未来利润增长放缓时，估值回落的压力更大。":t==="区间内"&&(n="盈利倍数落在同行中间区间，仍需结合增长和现金回款判断。"),`<section class="cr-pane"><h3>估值合理性 <small>收盘价 ${v(e.close)} 元</small></h3>
    <p>${n}</p>${E("滚动市盈率",e.pe,e.multiples.pe,!0)}${E("市净率",e.pb,e.multiples.pb,!0)}
    <small>每项只比较正倍数。相对估值不等于合理买入价。</small></section>`}function Z(e,t){const s=e.quality;return`<section class="cr-pane"><h3>行业竞争力 <small>${r(P(t))}</small></h3>
    ${[["roe","加权 ROE"],["margin","销售毛利率"],["growth","营收同比"]].map(([n,o])=>E(o,s[n]?.value,s[n])).join("")}
    <small>同一行业、同一报告期的财务表现，不代表市场份额或长期竞争优势。</small></section>`}function J(e,t){const s=e.dividends;if(!s)return'<section class="cr-pane"><h3>分红能力</h3><p>分红明细暂缺，无法计算股息率。</p></section>';const n=Number(t.slice(0,4)),o=s.events.filter(l=>l.cash>0),a=new Set(o.filter(l=>Number(l.day.slice(0,4))<n&&Number(l.day.slice(0,4))>=n-5).map(l=>l.day.slice(0,4))).size,i=s.comparable?d(s.ttm)?`近 12 个月每股税前现金分红 ${v(s.ttm,5)} 元。`:"近 12 个月未查到已实施现金分红。":"过去一年发生送转，暂不合并每股派息。",u=d(s.yield_pct)&&e.pe>0?s.yield_pct*e.pe:null,c=o.filter(l=>/^https:\/\/static\.cninfo\.com\.cn\/finalpage\/[\d-]+\/\d+\.PDF$/i.test(l.url));return`<section class="cr-pane"><h3>分红能力 <small>按除息日统计</small></h3>
    <p>${i}过去五个完整自然年有 ${a} 年查到现金分红。</p>
    ${d(u)?`<div class="cr-payout"><strong>${w(u)}</strong> 近一年派息相对滚动盈利</div>
    <small>用股息率乘滚动市盈率估算。除息日和利润所属期不同，${u>100?"派息可能还动用了留存收益。":"与年报披露的分红率有差异。"}</small>`:""}
    ${o.length?`<details><summary>查看 ${o.length} 笔税前派息</summary><ol>${o.map(l=>`<li><span>${r(l.day)}${l.split?" · 有送转":""}</span><b>${v(l.cash,5)} 元 / 股</b></li>`).join("")}</ol>
    ${c.map(l=>k(l.url,l.day.slice(0,4)+" 特别分红公告")).join("　")}</details>`:""}
    <small>股息率为近 12 个月每股派息除以收盘价。只计已实施记录，历史金额按当时股份口径。</small></section>`}function Q(e,t){const s=W(e.annual),n=encodeURIComponent(e.code),o=(e.code.startsWith("6")?"SH":"SZ")+n,a=s.profitable===5?"连续五年盈利":"归母与扣非同为正";return`<article class="cr-report"><header class="cr-head"><div><div class="ds-label">${r(e.board||e.industry)}　/　${r(e.code)}</div>
    <h2>${r(e.name)}</h2></div><span>${r(t.day)} 收盘</span></header>
    <dl class="cr-facts">${A("滚动市盈率",e.pe>0?v(e.pe,2," 倍"):"—",M(e.pe,e.multiples.pe,!0))}
    ${A("近五年盈利",s.full?s.profitable+" / 5 年":"资料不全",a)}
    ${A("近 12 月股息率",w(e.dividends?.yield_pct),"税前现金分红")}
    ${A("销售毛利率",w(e.quality.margin?.value),P(t.period))}</dl>
    <p class="cr-context">与「${r(e.board||e.industry)}」其他 A 股公司比较。蓝点代表本公司，绿色线段是同行中间 50% 的范围。各项剔除缺失值。</p>
    <div class="cr-pair">${K(e)}${Z(e,t.period)}</div>
    ${B(e,s)}${J(e,t.day)}
    <aside><b>下一份财报看什么</b>${r(e.risk)}</aside>
    <footer>${k("https://www.cninfo.com.cn/new/disclosure/stock?stockCode="+n+"&orgId="+encodeURIComponent(e.org),"公司公告")}
    ${k("https://data.eastmoney.com/gzfx/detail/"+n+".html","估值")}
    ${k("https://emweb.securities.eastmoney.com/PC_HSF10/NewFinanceAnalysis/Index?type=web&code="+o,"财务数据")}
    ${k("https://data.eastmoney.com/yjfp/detail/"+n+".html","分红")}<span>数据来自东方财富和公司公告，仅供研究。</span></footer>
  </article>`}const O=[1,5,20,60];function V(e,t){const s=(a,i)=>{if(!a)return`<td data-horizon="${i} 日后">未到期</td>`;const u=d(a.stock)&&d(a.benchmark)?a.stock-a.benchmark:null;return`<td data-horizon="${i} 日后"><b>${d(a.stock)?I(a.stock):"待补行情"}</b>
      <small>基准 ${I(a.benchmark)}</small><small>${d(u)?"差值 "+F(u,2," 个百分点"):"对比暂缺"}</small><small>${r(a.day)}</small></td>`},n=e.filter(a=>d(a.windows?.[20]?.stock)&&d(a.windows?.[20]?.benchmark)),o=n.filter(a=>a.windows[20].stock>a.windows[20].benchmark).length;return`<section class="cr-report cr-log"><div class="cr-pane">
    <h3>入选后的表现 <small>截至 ${r(t)}</small></h3>
    <p>共收录 ${e.length} 期。${n.length?`已有 ${n.length} 期可比较 20 日表现，其中 ${o} 期跑赢沪深 300 ETF。`:"目前还没有满 20 个交易日且行情完整的记录。"}</p>
    <small>依次展示个股涨跌幅、沪深 300 ETF（510300）涨跌幅和两者的差值。点击公司名查看最新研究档案。</small>
    <div class="cr-scroll" tabindex="0"><table aria-label="历史入选公司与基准比较">${z(["入选日 / 公司",...O.map(a=>a+" 日后")])}
      <tbody>${e.map(a=>`<tr><th scope="row"><small>${r(a.day)}</small><button type="button" data-company="${r(a.code)}">${r(a.name)}</button><small>${r(a.code)} · ${v(a.close)} 元</small></th>
        ${O.map(i=>s(a.windows?.[i],i)).join("")}</tr>`).join("")}</tbody></table></div>
    <p>从入选日收盘算起，按 A 股交易日取对应日期的前复权收盘价，两端使用同一份行情。差值等于个股涨跌幅减去基准涨跌幅。停牌或缺行情不顺延。</p>
    <small>保留最近 250 期真实入选记录。收盘后才发布，入选日收盘价仅作观察起点。未计算交易费用，结果不代表可实现的收益。行情来自腾讯证券。</small>
    </div></section>`}function X(e,t){const s=t.toLowerCase().trim();return e.filter(n=>[n.name,n.industry,n.board,n.code].some(o=>o?.toLowerCase().includes(s)))}function ee(e,t){const s=t.library,n=s?.day===t.day&&Array.isArray(s.cards)?s.cards:[],o=e.querySelector(".cr-daily"),a=e.querySelector(".cr-content");if(!o||!a)return;const i=new URLSearchParams(location.hash.split("?")[1]),u=n.find(p=>p.code===t.issues[0]?.code)||n[0];let c=n.find(p=>p.code===i.get("company"))||u;const l=p=>{i.delete("company"),i.delete("study"),p==="cards"&&c&&i.set("company",c.code),p==="track"&&i.set("study","track");try{history.replaceState(null,"",location.hash.split("?")[0]+"?"+i)}catch{}};function $(){if(!c){a.innerHTML='<p role="status">本期公司档案正在补充，仍可查看每日一股和历史表现。</p>';return}a.innerHTML=`${s.errors?.length?'<p role="status">部分来源暂缺，空白指标不参与对比。</p>':""}
      <div class="cr-grid"><div class="cr-directory">
      <label for="cr-search">研究范围 · ${n.length} 家</label>
      <input id="cr-search" type="search" placeholder="搜索公司、代码或行业" autocomplete="off">
      <select aria-label="选择研究公司"></select>
      <div class="cr-list"></div>
      </div><div class="cr-detail"></div></div>`;const p=a.querySelector("input"),f=a.querySelector("select"),m=a.querySelector(".cr-list"),j=a.querySelector(".cr-detail"),C=(L,q=!1)=>{const g=X(n,p.value);if(c=g.find(h=>h.code===L)||g[0]||c,m.innerHTML=g.map(h=>`<button type="button" data-id="${r(h.code)}" aria-pressed="${c===h}"><b>${r(h.name)}</b><small>${r(h.industry)}　${r(h.code)}</small></button>`).join(""),f.innerHTML=g.map(h=>`<option value="${r(h.code)}"${c===h?" selected":""}>${r(h.name)} · ${r(h.code)} · ${r(h.industry)}</option>`).join(""),f.hidden=!g.length,j.innerHTML=g.length?Q(c,s):'<p role="status">没有匹配的公司，试试其他名称或行业。</p>',g.length&&l("cards"),q&&g.length){const h=m.querySelector("[aria-pressed=true]");h&&(m.scrollTop=h.offsetTop-m.offsetTop)}};p.oninput=()=>C(c.code,!0),f.onchange=()=>C(f.value,!0),m.onclick=L=>{const q=L.target.closest("[data-id]")?.dataset.id;q&&C(q)},C(c.code,!0)}function y(p,f){f&&(c=n.find(m=>m.code===f)),o.hidden=p!=="daily",a.hidden=p==="daily";for(const m of e.querySelectorAll("[data-study]"))m.setAttribute("aria-pressed",String(m.dataset.study===p));p==="cards"?$():p==="track"?a.innerHTML=V(t.tracking||[],t.day):a.replaceChildren(),l(p)}e.onclick=p=>{const f=p.target.closest("button");if(f?.dataset.study&&y(f.dataset.study),f?.dataset.company){const m=f.dataset.company;n.some(j=>j.code===m)&&(y("cards",m),window.scrollTo({top:0,behavior:"instant"}))}},y(i.has("company")?"cards":i.get("study")==="track"?"track":"daily")}const Y=[["roe","加权净资产收益率","%"],["growth","扣非净利润同比","%"],["cash_ratio","经营现金流 / 净利润"," 倍"],["debt","资产负债率","%"]],te={"03-31":"一季度","06-30":"上半年","09-30":"前三季度","12-31":"全年"},T=e=>b(e,2,"%"),S=e=>b(e/1e8)+" 亿元",x=e=>e===0?"持平":(e>0?"增长 ":"下降 ")+T(Math.abs(e)),_=e=>/^\d{4}-\d\d-\d\d$/.test(e),H=(e,t)=>`<a href="${r(e)}" target="_blank" rel="noopener noreferrer">${t} ↗</a>`;function U(e){return e&&typeof e.code=="string"&&/^\d{6}$/.test(e.code)&&_(e.day)&&_(e.period)&&_(e.notice)&&e.period<=e.notice&&e.notice<=e.day&&e.name&&e.industry&&["profit","core","revenue","sales_growth","cash","eligible","coverage","pool"].every(t=>Number.isFinite(e[t]))&&Y.every(([t])=>Number.isFinite(e[t])&&Number.isFinite(e.medians?.[t]))&&Array.isArray(e.prices)&&e.prices.length>=21&&e.prices.at(-1)?.[0]===e.day&&e.prices.every(([t,s],n,o)=>_(t)&&(!n||t>o[n-1][0])&&Number.isFinite(s)&&s>0)}function R(e,t){const s=e.slice(-t-1),n=s.map(l=>l[1]),o=Math.min(...n),a=Math.max(...n),i=(n.at(-1)/n[0]-1)*100,u=n.map((l,$)=>[4+412*$/(s.length-1),a===o?47:86-78*(l-o)/(a-o)]),c=u.map(([l,$])=>l.toFixed(1)+","+$.toFixed(1)).join(" ");return`<div class="ds-row"><span>收盘 <b>${b(n.at(-1))}</b> 元</span>
    <strong>近 ${s.length-1} 日 ${F(i,2,"%")}</strong></div>
    <svg viewBox="0 0 420 94" preserveAspectRatio="none" role="img" aria-label="区间最低收盘 ${b(o)} 元，最高 ${b(a)} 元">
      <defs><linearGradient id="ds-fill" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".22"/><stop offset="1" stop-color="currentColor" stop-opacity=".01"/></linearGradient></defs>
      <path d="M4 47H416" stroke="currentColor" opacity=".22" stroke-dasharray="3 4"/>
      <polygon points="4,94 ${c} 416,94" fill="url(#ds-fill)"/>
      <polyline points="${c}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
      <circle cx="416" cy="${u.at(-1)[1]}" r="3.5" fill="currentColor"/>
    </svg><div class="ds-row"><span>${s[0][0]}</span><span>${s.at(-1)[0]}</span></div>`}function se(e){const t=[],s=[],n=e.medians;e.roe>n.roe?t.push(`加权净资产收益率比样本中位数高 ${b(e.roe-n.roe)} 个百分点，同期每单位净资产创造了更多利润。`):s.push("加权净资产收益率没有超过样本中位数，需结合行业利润率和资产周转效率判断。"),e.debt<n.debt?t.push(`总资产中负债占 ${T(e.debt)}，低于样本中位数 ${T(n.debt)}。公司对负债的依赖相对较小。`):s.push(`资产负债率为 ${T(e.debt)}，不低于样本中位数。还要核对短期借款、到期债务和手头现金。`),e.cash_ratio>=1?t.push(`经营活动净流入 ${S(e.cash)}，相当于合并净利润的 ${b(e.cash_ratio)} 倍。`):s.push(`每 1 元合并净利润只对应 ${b(e.cash_ratio)} 元经营现金净流入。留意应收款和存货是否增加。`);const o=`扣除非经常性损益后，净利润为 ${S(e.core)}，同比${x(e.growth)}。`;e.growth>0?t.push(o):s.unshift(o),e.sales_growth<0&&s.push(`营业总收入同比${x(e.sales_growth)}，后续要看订单和售价能否企稳。`),e.note?.text&&s.push(r(e.note.text)),t.length||t.push(`归母净利润和扣非净利润均为正，经营活动也带来 ${S(e.cash)}净现金流。各项指标只达到基本门槛，仍需观察。`);const a=i=>i.map(u=>`<li>${u}</li>`).join("");return`<div class="ds-columns">
    <div><h3>为什么入选</h3><ul>${a(t)}</ul></div>
    <div><h3>需要留意</h3><ul>${a([...s,r(e.risk)])}</ul></div>
  </div>`}function D(e,t=!1){if(!U(e))throw Error("Incomplete profile");const s=(e.code.startsWith("6")?"sh":"sz")+e.code,n=e.period.slice(0,4)+" 年"+(te[e.period.slice(5)]||"截至 "+e.period),o=[20,60].filter(i=>e.prices.length>i),a=/^https:\/\/static\.cninfo\.com\.cn\/finalpage\/[\d-]+\/\d+\.pdf(#page=\d+)?$/i.test(e.note?.url)?H(e.note.url,"财报原文"):H("https://www.cninfo.com.cn/new/disclosure/stock?stockCode="+e.code+(e.org?"&orgId="+encodeURIComponent(e.org):""),"公司公告");return`<article class="ds-sheet">
    <div class="ds-top">
      <div class="ds-intro">
        <div class="ds-label">${e.day}　·　${r(e.industry)}　/　${s.toUpperCase()}</div>
        <h2>${r(e.name)}</h2>
        <p>${n}，营业总收入 ${S(e.revenue)}，同比${x(e.sales_growth)}。归母净利润 ${S(e.profit)}，扣非净利润同比${x(e.growth)}。</p>
        <small>财报披露于 ${e.notice}${e.financials_as_of<e.day?"　·　沿用 "+r(e.financials_as_of)+" 的财报筛选数据":""}</small>
        ${t?`<button type="button" class="cr-open" data-company="${e.code}">查看${r(e.name)}最新档案 →</button>`:""}
      </div>
      <div class="ds-trend">
        <div class="ds-row"><span>收盘走势 · 前复权</span>
          <div>${o.map(i=>`<button type="button" data-span="${i}" aria-pressed="${i===o.at(-1)}">${i} 日</button>`).join("")}</div></div>
        <div class="ds-price" aria-live="polite">${R(e.prices,o.at(-1))}</div>
      </div>
    </div>
    <dl class="ds-stats">${Y.map(([i,u,c])=>`<div><dt>${u}</dt><dd>${b(e[i],2,c)}</dd>
      <dd>样本中位数 ${b(e.medians[i],2,c)}</dd></div>`).join("")}</dl>
    ${se(e)}
    <details><summary>怎么选的？　${e.pool} 家样本中，${e.coverage} 家可比，${e.eligible} 家达标</summary>
      <p>只看预选的 A 股非金融企业。取最新已披露财报中可比公司最多的同一报告期，至少覆盖一半样本。剔除带风险警示或退市标记、数据缺失或财报过旧的公司。通常采用期末距筛选日不超过 155 天的财报，三季报可放宽至 215 天，覆盖年报披露期。</p>
      <p>归母净利润、扣非净利润、经营现金流净额和加权净资产收益率都要为正。经营现金流净额至少是合并净利润的 0.8 倍，资产负债率不超过 65%。</p>
      <p>在同一期样本中按相对排名计分。经营现金流与净利润之比占 30%（超过 2 倍按 2 倍算），低负债占 30%，加权净资产收益率占 25%，扣非净利润同比增速占 15%。跳过最近 5 期已介绍的公司，取剩余最高分。跨行业比较会受商业模式影响。</p>
    </details>
    <footer class="ds-row"><div>${a} ${H("https://emweb.securities.eastmoney.com/PC_HSF10/NewFinanceAnalysis/Index?type=web&code="+s.toUpperCase(),"东方财富财务数据")} ${H("https://gu.qq.com/"+s,"腾讯行情")}</div>
      <span>收盘后更新，仅供研究。过往表现不代表未来。</span></footer>
  </article>`}const G={insufficient:"本期可比财报不足或没有公司通过筛选。",price_pending:"还没拿到完整的收盘行情，等待下一次采集。",cooldown:"达标的公司最近 5 期都已介绍，本期暂缺。",unavailable:"本期公司数据暂时不可用。"};function ne(e,t,s){if(!t||t.batch_id!==s?.batch_id||!_(t.day)||t.day!==s.meta.market_dates.CN||!Array.isArray(t.issues))throw Error("Unmatched profile batch");const n=t.status==="ready";if(n&&t.issues[0]?.day!==t.day)throw Error("Unmatched profile day");const o=t.issues.filter(c=>U(c)&&c.day<t.day);if(n){if(!U(t.issues[0]))throw Error("Incomplete issue");o.unshift(t.issues[0])}e.innerHTML=`<div class="ds-bar ds-row"><strong>好公司研究库 <span>／ A 股</span></strong>
    <div class="cr-nav" role="group" aria-label="好公司研究库">
      <button type="button" data-study="daily">每日一股</button>
      <button type="button" data-study="cards">公司档案</button>
      <button type="button" data-study="track">入选跟踪</button>
    </div></div>
    <div class="cr-daily"><div class="cr-issue">
    ${o.length>1||!n&&o.length?`<select aria-label="选择往期公司"><option value="">${n?"本期 · "+r(o[0].name):"查看往期"}</option>
      ${o.map((c,l)=>n&&!l?"":`<option value="${l}">${c.day} · ${r(c.name)}</option>`).join("")}</select>`:""}</div>
    ${n?"":`<p role="status">${t.day}　${r(G[t.status]||G.unavailable)}</p>`}
    <div class="ds-body"></div></div><div class="cr-content" hidden></div>`;const a=e.querySelector(".ds-body"),i=c=>{const l=o[c];a.innerHTML=l?D(l,t.library?.cards?.some($=>$.code===l.code)):"";for(const $ of a.querySelectorAll("[data-span]"))$.onclick=()=>{for(const y of a.querySelectorAll("[data-span]"))y.setAttribute("aria-pressed",String(y===$));a.querySelector(".ds-price").innerHTML=R(l.prices,Number($.dataset.span))}},u=e.querySelector("select");u&&(u.onchange=()=>i(u.value||(n?0:-1))),n&&i(0),ee(e,t)}export{R as priceChart,D as profileHTML,ne as renderDailyStock};
