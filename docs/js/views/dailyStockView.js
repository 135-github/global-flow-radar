import { mountLibrary } from "./companyLibrary.js";
import { escHtml as esc, fmtNum as num, fmtSigned } from "../format.js";

const metrics = [
  ["roe","加权净资产收益率","%"], ["growth","扣非净利润同比","%"],
  ["cash_ratio","经营现金流 / 净利润"," 倍"], ["debt","资产负债率","%"],
];
const quarters = {"03-31":"一季度", "06-30":"上半年", "09-30":"前三季度", "12-31":"全年"};
const pct = n => num(n, 2, "%");
const money = n => num(n / 1e8) + " 亿元";
const change = n => n === 0 ? "持平" : (n > 0 ? "增长 " : "下降 ") + pct(Math.abs(n));
const dateOK = d => /^\d{4}-\d\d-\d\d$/.test(d);
const link = (href, label) => `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${label} ↗</a>`;

function validProfile(p) {
  return p && typeof p.code === "string" && /^\d{6}$/.test(p.code) && dateOK(p.day) && dateOK(p.period) && dateOK(p.notice)
    && p.period <= p.notice && p.notice <= p.day && p.name && p.industry
    && ["profit","core","revenue","sales_growth","cash","eligible","coverage","pool"].every(k => Number.isFinite(p[k]))
    && metrics.every(([k]) => Number.isFinite(p[k]) && Number.isFinite(p.medians?.[k]))
    && Array.isArray(p.prices) && p.prices.length >= 21 && p.prices.at(-1)?.[0] === p.day
    && p.prices.every(([d,v], i, a) => dateOK(d) && (!i || d > a[i-1][0]) && Number.isFinite(v) && v > 0);
}

export function priceChart(prices, span) {
  const bars = prices.slice(-span-1);
  const values = bars.map(b => b[1]);
  const lo = Math.min(...values), hi = Math.max(...values);
  const rate = (values.at(-1) / values[0] - 1) * 100;
  const points = values.map((v,i) => [4 + 412*i/(bars.length-1), hi === lo ? 47 : 86 - 78*(v-lo)/(hi-lo)]);
  const path = points.map(([x,y]) => x.toFixed(1)+","+y.toFixed(1)).join(" ");
  return `<div class="ds-row"><span>收盘 <b>${num(values.at(-1))}</b> 元</span>
    <strong>近 ${bars.length-1} 日 ${fmtSigned(rate,2,"%")}</strong></div>
    <svg viewBox="0 0 420 94" preserveAspectRatio="none" role="img" aria-label="区间最低收盘 ${num(lo)} 元，最高 ${num(hi)} 元">
      <defs><linearGradient id="ds-fill" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".22"/><stop offset="1" stop-color="currentColor" stop-opacity=".01"/></linearGradient></defs>
      <path d="M4 47H416" stroke="currentColor" opacity=".22" stroke-dasharray="3 4"/>
      <polygon points="4,94 ${path} 416,94" fill="url(#ds-fill)"/>
      <polyline points="${path}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
      <circle cx="416" cy="${points.at(-1)[1]}" r="3.5" fill="currentColor"/>
    </svg><div class="ds-row"><span>${bars[0][0]}</span><span>${bars.at(-1)[0]}</span></div>`;
}

function analysis(p) {
  const pros = [], cons = [];
  const typical = p.medians;
  if (p.roe > typical.roe) pros.push(`加权净资产收益率比样本中位数高 ${num(p.roe-typical.roe)} 个百分点，同期每单位净资产创造了更多利润。`);
  else cons.push("加权净资产收益率没有超过样本中位数，需结合行业利润率和资产周转效率判断。");
  if (p.debt < typical.debt) pros.push(`总资产中负债占 ${pct(p.debt)}，低于样本中位数 ${pct(typical.debt)}。公司对负债的依赖相对较小。`);
  else cons.push(`资产负债率为 ${pct(p.debt)}，不低于样本中位数。还要核对短期借款、到期债务和手头现金。`);
  if (p.cash_ratio >= 1) pros.push(`经营活动净流入 ${money(p.cash)}，相当于合并净利润的 ${num(p.cash_ratio)} 倍。`);
  else cons.push(`每 1 元合并净利润只对应 ${num(p.cash_ratio)} 元经营现金净流入。留意应收款和存货是否增加。`);
  const growth = `扣除非经常性损益后，净利润为 ${money(p.core)}，同比${change(p.growth)}。`;
  if (p.growth > 0) pros.push(growth);
  else cons.unshift(growth);
  if (p.sales_growth < 0) cons.push(`营业总收入同比${change(p.sales_growth)}，后续要看订单和售价能否企稳。`);
  if (p.note?.text) cons.push(esc(p.note.text));
  if (!pros.length) pros.push(`归母净利润和扣非净利润均为正，经营活动也带来 ${money(p.cash)}净现金流。各项指标只达到基本门槛，仍需观察。`);
  const list = rows => rows.map(text => `<li>${text}</li>`).join("");
  return `<div class="ds-columns">
    <div><h3>为什么入选</h3><ul>${list(pros)}</ul></div>
    <div><h3>需要留意</h3><ul>${list([...cons, esc(p.risk)])}</ul></div>
  </div>`;
}

export function profileHTML(p, hasLibrary=false) {
  if (!validProfile(p)) throw Error("Incomplete profile");
  const symbol = (p.code.startsWith("6") ? "sh" : "sz") + p.code;
  const report = p.period.slice(0,4) + " 年" + (quarters[p.period.slice(5)] || "截至 " + p.period);
  const ranges = [20,60].filter(n => p.prices.length > n);
  const source = /^https:\/\/static\.cninfo\.com\.cn\/finalpage\/[\d-]+\/\d+\.pdf(#page=\d+)?$/i.test(p.note?.url)
    ? link(p.note.url, "财报原文") : link("https://www.cninfo.com.cn/new/disclosure/stock?stockCode="+p.code+(p.org ? "&orgId="+encodeURIComponent(p.org) : ""),"公司公告");
  return `<article class="ds-sheet">
    <div class="ds-top">
      <div class="ds-intro">
        <div class="ds-label">${p.day}　·　${esc(p.industry)}　/　${symbol.toUpperCase()}</div>
        <h2>${esc(p.name)}</h2>
        <p>${report}，营业总收入 ${money(p.revenue)}，同比${change(p.sales_growth)}。归母净利润 ${money(p.profit)}，扣非净利润同比${change(p.growth)}。</p>
        <small>财报披露于 ${p.notice}${p.financials_as_of < p.day ? "　·　沿用 "+esc(p.financials_as_of)+" 的财报筛选数据" : ""}</small>
        ${hasLibrary ? `<button type="button" class="cr-open" data-company="${p.code}">查看${esc(p.name)}最新档案 →</button>` : ""}
      </div>
      <div class="ds-trend">
        <div class="ds-row"><span>收盘走势 · 前复权</span>
          <div>${ranges.map(n => `<button type="button" data-span="${n}" aria-pressed="${n===ranges.at(-1)}">${n} 日</button>`).join("")}</div></div>
        <div class="ds-price" aria-live="polite">${priceChart(p.prices, ranges.at(-1))}</div>
      </div>
    </div>
    <dl class="ds-stats">${metrics.map(([k,label,unit]) => `<div><dt>${label}</dt><dd>${num(p[k],2,unit)}</dd>
      <dd>样本中位数 ${num(p.medians[k],2,unit)}</dd></div>`).join("")}</dl>
    ${analysis(p)}
    <details><summary>怎么选的？　${p.pool} 家样本中，${p.coverage} 家可比，${p.eligible} 家达标</summary>
      <p>只看预选的 A 股非金融企业。取最新已披露财报中可比公司最多的同一报告期，至少覆盖一半样本。剔除带风险警示或退市标记、数据缺失或财报过旧的公司。通常采用期末距筛选日不超过 155 天的财报，三季报可放宽至 215 天，覆盖年报披露期。</p>
      <p>归母净利润、扣非净利润、经营现金流净额和加权净资产收益率都要为正。经营现金流净额至少是合并净利润的 0.8 倍，资产负债率不超过 65%。</p>
      <p>在同一期样本中按相对排名计分。经营现金流与净利润之比占 30%（超过 2 倍按 2 倍算），低负债占 30%，加权净资产收益率占 25%，扣非净利润同比增速占 15%。跨行业比较会受商业模式影响。</p>
      <p>${p.rule?"以上为初筛。还需通过五年现金、分红、同行与估值复核，同一财报期最多新增一次。":"早期规则跳过最近 5 期已介绍的公司，取剩余最高分。这条记录没有追溯应用新条件。"}</p>
    </details>
    <footer class="ds-row"><div>${source} ${link("https://emweb.securities.eastmoney.com/PC_HSF10/NewFinanceAnalysis/Index?type=web&code="+symbol.toUpperCase(),"东方财富财务数据")} ${link("https://gu.qq.com/"+symbol,"腾讯行情")}</div>
      <span>收盘后更新，仅供研究。过往表现不代表未来。</span></footer>
  </article>`;
}

const messages = {
  watch:"今天没有新达标的公司。可在长期严选中查看持续跟踪的企业。",
  research_pending:"长期复核资料尚未齐全，暂停新增，等待补采。",
  insufficient:"本期可比财报不足或没有公司通过筛选。",
  price_pending:"还没拿到完整的收盘行情，等待下一次采集。",
  cooldown:"达标的公司最近 5 期都已介绍，本期暂缺。",
  unavailable:"本期公司数据暂时不可用。",
};

export function renderDailyStock(host, doc, latest) {
  if (!doc || doc.batch_id !== latest?.batch_id || !dateOK(doc.day) || doc.day !== latest.meta.market_dates.CN
      || !Array.isArray(doc.issues)) throw Error("Unmatched profile batch");
  const ready = doc.status === "ready";
  if (ready && doc.issues[0]?.day !== doc.day) throw Error("Unmatched profile day");
  const issues = doc.issues.filter(p => validProfile(p) && p.day < doc.day);
  if (ready) {
    if (!validProfile(doc.issues[0])) throw Error("Incomplete issue");
    issues.unshift(doc.issues[0]);
  }
  host.innerHTML = `<div class="ds-bar ds-row"><strong>好公司研究库 <span>／ 长期复利</span></strong>
    <div class="cr-nav" role="group" aria-label="好公司研究库">
      <button type="button" data-study="screen">长期严选</button>
      <button type="button" data-study="plan">资产配比</button>
      <button type="button" data-study="daily">每日一股</button>
      <button type="button" data-study="cards">公司档案</button>
      <button type="button" data-study="track">入选跟踪</button>
    </div></div>
    <div class="cr-daily"><div class="cr-issue">
    ${issues.length > 1 || (!ready && issues.length) ? `<select aria-label="选择往期公司"><option value="">${ready?"本期 · "+esc(issues[0].name):"查看往期"}</option>
      ${issues.map((p,i)=>ready && !i ? "" : `<option value="${i}">${p.day} · ${esc(p.name)}</option>`).join("")}</select>` : ""}</div>
    ${ready ? "" : `<p role="status">${doc.day}　${esc(messages[doc.status] || messages.unavailable)}</p>`}
    <div class="ds-body"></div></div><div class="cr-content" hidden></div>`;
  const body = host.querySelector(".ds-body");
  const show = index => {
    const p = issues[index];
    body.innerHTML = p ? '<p class="cp-tag">'+(p.rule?"长期严选 · 首次达标研究":"早期规则档案 · 未按新条件入选")+'</p>'+profileHTML(p, doc.library?.cards?.some(c=>c.code===p.code)) : "";
    for (const btn of body.querySelectorAll("[data-span]")) {
      btn.onclick = () => {
        for (const b of body.querySelectorAll("[data-span]")) b.setAttribute("aria-pressed", String(b === btn));
        body.querySelector(".ds-price").innerHTML = priceChart(p.prices, Number(btn.dataset.span));
      };
    }
  };
  const select = host.querySelector("select");
  if (select) select.onchange = () => show(select.value || (ready ? 0 : -1));
  if (ready) show(0);
  mountLibrary(host, doc, latest);
}
