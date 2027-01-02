import { escHtml as esc, fmtNum, fmtSigned } from "../format.js";
import { screeningHTML, diligenceHTML, bindReview, planHTML, bindPlan } from "./compoundResearch.js";
import { renderThreeSeals } from "../stewardship.js";

const finite = Number.isFinite;
const num = (n, digits=2, unit="") => finite(n) ? fmtNum(n, digits, unit) : "—";
const pct = v => num(v, 2, "%");
const yi = v => finite(v) ? num(v/1e8) : "—";
const signed = v => finite(v) ? fmtSigned(v, 2, "%") : "—";
const link = (url, label) => `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)} ↗</a>`;
const header = labels => `<thead><tr>${labels.map(k=>`<th scope="col">${k}</th>`).join("")}</tr></thead>`;
const kpi = (title,value,detail) => `<div><dt>${esc(title)}</dt><dd>${esc(value)}</dd><dd>${esc(detail)}</dd></div>`;
const period = d => d ? d.slice(0,4) + " 年" + ({"03-31":"一季度","06-30":"上半年","09-30":"前三季度","12-31":"全年"}[d.slice(5)] || "") : "报告期暂缺";

export function earnings(rows) {
  const full = rows.length === 5 && rows.every((r,i) => r.year === rows[0].year+i && finite(r.profit) && finite(r.core));
  const start = rows[0]?.core, end = rows.at(-1)?.core;
  return {
    full,
    profitable: full ? rows.filter(r => r.profit > 0 && r.core > 0).length : null,
    cashYears: full && rows.every(r=>finite(r.ratio) && finite(r.cash))
      ? rows.filter(r=>r.cash > 0 && r.ratio >= 1).length : null,
    growth: full && rows.every(r=>r.core>0) ? ((end/start)**.25-1)*100 : null,
  };
}

function financials(c, stats) {
  const rows = c.annual;
  const table = rows.map(r=>`<tr><th scope="row">${esc(r.year)}</th><td>${yi(r.profit)}</td><td>${yi(r.core)}</td><td>${pct(r.roe)}</td><td>${yi(r.cash)}</td><td>${num(r.ratio)}</td></tr>`).join("");
  const sign = finite(stats.growth) ? "扣非净利润年均复合增长 " + signed(stats.growth) + "。" : "";
  const cash = finite(stats.cashYears) ? "经营现金流覆盖合并净利润的有 " + stats.cashYears + " 年。" : "现金流覆盖年数暂缺。";
  return `<section class="cr-pane cr-earn"><h3>五年盈利质量 <small>金额单位为亿元 <span class="cr-leg">· 可左右滑动</span></small></h3>
    <p>${stats.full ? sign + cash : "五份年报尚未齐全，暂不判断连续盈利或计算复合增速。"}</p>
    <div class="cr-scroll" tabindex="0"><table aria-label="连续五年盈利与现金流">${header(["年报","归母净利","扣非净利","加权 ROE","经营净现金流","现金净利比"])}<tbody>${table}</tbody></table></div>
    <small>盈利年数要求归母和扣非净利润都为正。现金净利比为经营净现金流除以合并净利润，达到 1 倍且现金流为正计为覆盖。</small></section>`;
}

export function band(v, group, multiple=false) {
  if (!finite(v)) return "数据暂缺";
  if (multiple && v <= 0) return "不适用";
  if (!group || group.n < 5 || ![group.low,group.high,group.median].every(finite)) return "样本不足";
  return v < group.low ? "低于区间" : v > group.high ? "高于区间" : "区间内";
}

function relative(name, value, data, multiple=false) {
  const fmt = multiple ? num : pct;
  const verdict = band(value, data, multiple);
  const valid = data?.n >= 5 && finite(data.low) && finite(data.high);
  let bar = "";
  if (valid && finite(value) && (!multiple || value>0) && data.high > data.low) {
    const pad = (data.high-data.low)*.35;
    const left = Math.min(data.low-pad,value), right = Math.max(data.high+pad,value);
    const x = n => 100*(n-left)/(right-left);
    bar = `<div class="cr-band" aria-hidden="true"><i style="left:${x(data.low)}%;width:${x(data.high)-x(data.low)}%"></i><b style="left:${x(value)}%"></b></div>`;
  }
  return `<div class="cr-peer">
    <div><b>${name}</b><strong>${multiple && value<=0 ? "—" : fmt(value)}</strong><span>${verdict}</span></div>
    <div><span>同行 ${num(data?.n,0)} 家</span>${valid ? `<span>中位 ${fmt(data.median)}</span><span>${fmt(data.low)} – ${fmt(data.high)}</span>` : "<span>不足 5 家，暂不比较</span>"}</div>
    ${bar}</div>`;
}

function valuation(c) {
  const pe = band(c.pe, c.multiples.pe, true), pb = band(c.pb, c.multiples.pb, true);
  let view = "结合盈利的稳定程度和资产回报率，再判断价格是否合适。";
  if (pe==="不适用") view = "滚动盈利不为正，市盈率失去参考意义。先看利润何时恢复和现金够不够用。";
  else if ([pe,pb].includes("样本不足") || [pe,pb].includes("数据暂缺")) view = "比较依据不足，暂不下估值结论。";
  else if (pe==="低于区间" && pb==="高于区间") view = "按盈利看，定价低于多数同行。按净资产看却有溢价，要看高回报能否维持。";
  else if (pe==="低于区间") view = "盈利倍数偏低。若利润处在周期高位，市盈率也会暂时显得便宜。";
  else if (pe==="高于区间") view = "盈利倍数高于多数同行，未来利润增长放缓时，估值回落的压力更大。";
  else if (pe==="区间内") view = "盈利倍数落在同行中间区间，仍需结合增长和现金回款判断。";
  return `<section class="cr-pane"><h3>估值合理性 <small>收盘价 ${num(c.close)} 元</small></h3>
    <p>${view}</p>${relative("滚动市盈率", c.pe, c.multiples.pe, true)}${relative("市净率", c.pb, c.multiples.pb, true)}
    <small>每项只比较正倍数。相对估值不等于合理买入价。</small></section>`;
}

function competition(c, date) {
  const q = c.quality;
  return `<section class="cr-pane"><h3>行业竞争力 <small>${esc(period(date))}</small></h3>
    ${[["roe","加权 ROE"],["margin","销售毛利率"],["growth","营收同比"]].map(([k,n])=>relative(n,q[k]?.value,q[k])).join("")}
    <small>同一行业、同一报告期的财务表现，不代表市场份额或长期竞争优势。</small></section>`;
}

function payouts(c, day) {
  const d=c.dividends;
  if (!d) return '<section class="cr-pane"><h3>分红能力</h3><p>分红明细暂缺，无法计算股息率。</p></section>';
  const y=Number(day.slice(0,4));
  const events=d.events.filter(e=>e.cash>0);
  const count=new Set(events.filter(e=>Number(e.day.slice(0,4))<y && Number(e.day.slice(0,4))>=y-5).map(e=>e.day.slice(0,4))).size;
  const msg=!d.comparable ? "过去一年发生送转，暂不合并每股派息。" : !finite(d.ttm) ? "近 12 个月未查到已实施现金分红。" : `近 12 个月每股税前现金分红 ${num(d.ttm,5)} 元。`;
  const cover = finite(d.yield_pct) && c.pe > 0 ? d.yield_pct*c.pe : null;
  const links = events.filter(e=>/^https:\/\/static\.cninfo\.com\.cn\/finalpage\/[\d-]+\/\d+\.PDF$/i.test(e.url));
  return `<section class="cr-pane"><h3>分红能力 <small>按除息日统计</small></h3>
    <p>${msg}过去五个完整自然年有 ${count} 年查到现金分红。</p>
    ${finite(cover) ? `<div class="cr-payout"><strong>${pct(cover)}</strong> 近一年派息相对滚动盈利</div>
    <small>用股息率乘滚动市盈率估算。除息日和利润所属期不同，${cover>100?"派息可能还动用了留存收益。":"与年报披露的分红率有差异。"}</small>` : ""}
    ${events.length ? `<details><summary>查看 ${events.length} 笔税前派息</summary><ol>${events.map(e=>`<li><span>${esc(e.day)}${e.split?" · 有送转":""}</span><b>${num(e.cash,5)} 元 / 股</b></li>`).join("")}</ol>
    ${links.map(e=>link(e.url,e.day.slice(0,4)+" 特别分红公告")).join("　")}</details>` : ""}
    <small>股息率为近 12 个月每股派息除以收盘价。只计已实施记录，历史金额按当时股份口径。</small></section>`;
}

export function companyHTML(c, lib, screen) {
  const stats = earnings(c.annual);
  const code=encodeURIComponent(c.code);
  const stock=(c.code.startsWith("6")?"SH":"SZ")+code;
  const good=stats.profitable===5 ? "连续五年盈利" : "归母与扣非同为正";
  return `<article class="cr-report"><header class="cr-head"><div><div class="ds-label">${esc(c.board || c.industry)}　/　${esc(c.code)}</div>
    <h2>${esc(c.name)}</h2></div><span>${esc(lib.day)} 收盘</span></header>
    <dl class="cr-facts">${kpi("滚动市盈率", c.pe>0?num(c.pe,2," 倍"):"—", band(c.pe,c.multiples.pe,true))}
    ${kpi("近五年盈利",stats.full?stats.profitable+" / 5 年":"资料不全",good)}
    ${kpi("近 12 月股息率",pct(c.dividends?.yield_pct),"税前现金分红")}
    ${kpi("销售毛利率",pct(c.quality.margin?.value),period(lib.period))}</dl>
    ${renderThreeSeals(c)}
    ${diligenceHTML(c,screen)}
    <p class="cr-context">与「${esc(c.board || c.industry)}」其他 A 股公司比较。蓝点代表本公司，绿色线段是同行中间 50% 的范围。各项剔除缺失值。</p>
    <div class="cr-pair">${valuation(c)}${competition(c,lib.period)}</div>
    ${financials(c,stats)}${payouts(c,lib.day)}
    <aside><b>下一份财报看什么</b>${esc(c.risk)}</aside>
    <footer>${link("https://www.cninfo.com.cn/new/disclosure/stock?stockCode="+code+"&orgId="+encodeURIComponent(c.org),"公司公告")}
    ${link("https://data.eastmoney.com/gzfx/detail/"+code+".html","估值")}
    ${link("https://emweb.securities.eastmoney.com/PC_HSF10/NewFinanceAnalysis/Index?type=web&code="+stock,"财务数据")}
    ${link("https://data.eastmoney.com/yjfp/detail/"+code+".html","分红")}<span>数据来自东方财富和公司公告，仅供研究。</span></footer>
  </article>`;
}

const steps = [1,5,20,60];
export function historyHTML(rows, day) {
  const windowCell = (d,h) => {
    if (!d) return `<td data-horizon="${h} 日后">未到期</td>`;
    const diff = finite(d.stock) && finite(d.benchmark) ? d.stock - d.benchmark : null;
    return `<td data-horizon="${h} 日后"><b>${finite(d.stock)?signed(d.stock):"待补行情"}</b>
      <small>基准 ${signed(d.benchmark)}</small><small>${finite(diff)?"差值 "+fmtSigned(diff,2," 个百分点"):"对比暂缺"}</small><small>${esc(d.day)}</small></td>`;
  };
  const settled=rows.filter(r=>r.rule==="income-quality-v1" && finite(r.windows?.[20]?.stock) && finite(r.windows?.[20]?.benchmark));
  const win=settled.filter(r=>r.windows[20].stock>r.windows[20].benchmark).length;
  return `<section class="cr-report cr-log"><div class="cr-pane">
    <h3>入选后的表现 <small>截至 ${esc(day)}</small></h3>
    <p>共收录 ${rows.length} 期。长期严选单独统计，${settled.length?`已有 ${settled.length} 期可比较 20 日表现，其中 ${win} 期跑赢沪深 300 ETF。`:"目前还没有满 20 个交易日且行情完整的记录。"}</p>
    <small>依次展示个股涨跌幅、沪深 300 ETF（510300）涨跌幅和两者的差值。点击公司名查看最新研究档案。</small>
    <div class="cr-scroll" tabindex="0"><table aria-label="历史入选公司与基准比较">${header(["入选日 / 公司",...steps.map(h=>h+" 日后")])}
      <tbody>${rows.map(r=>`<tr><th scope="row"><small>${esc(r.day)} · ${r.rule==="income-quality-v1"?"长期严选":"早期规则"}</small><button type="button" data-company="${esc(r.code)}">${esc(r.name)}</button><small>${esc(r.code)} · ${num(r.close)} 元</small></th>
        ${steps.map(h=>windowCell(r.windows?.[h],h)).join("")}</tr>`).join("")}</tbody></table></div>
    <p>从入选日收盘算起，按 A 股交易日取对应日期的前复权收盘价，两端使用同一份行情。差值等于个股涨跌幅减去基准涨跌幅。停牌或缺行情不顺延。</p>
    <small>保留最近 250 期真实入选记录。收盘后才发布，入选日收盘价仅作观察起点。未计算交易费用，结果不代表可实现的收益。行情来自腾讯证券。</small>
    </div></section>`;
}

export function matching(cards, needle) {
  const key = needle.toLowerCase().trim();
  return cards.filter(c=>[c.name,c.industry,c.board,c.code].some(v=>v?.toLowerCase().includes(key)));
}

export function mountLibrary(host, doc, latest) {
  const lib = doc.library;
  const cards = (lib?.day === doc.day && Array.isArray(lib.cards)) ? lib.cards : [];
  const daily = host.querySelector(".cr-daily");
  const pane = host.querySelector(".cr-content");
  if (!daily || !pane) return;
  const params = new URLSearchParams(location.hash.split("?")[1]);
  const fallback = cards.find(c=>c.code===doc.issues[0]?.code) || cards[0];
  let current = cards.find(c=>c.code===params.get("company")) || fallback;
  const record = mode => {
    params.delete("company");
    params.delete("study");
    if (mode==="cards" && current) params.set("company",current.code);
    if (mode!=="screen" && mode!=="cards") params.set("study",mode);
    try { history.replaceState(null,"",location.hash.split("?")[0]+"?"+params); } catch {}
  };
  function directory() {
    if (!current) {
      pane.innerHTML = '<p role="status">本期公司档案正在补充，仍可查看每日一股和历史表现。</p>';
      return;
    }
    pane.innerHTML = `${lib.errors?.length?'<p role="status">部分来源暂缺，空白指标不参与对比。</p>':""}
      <div class="cr-grid"><div class="cr-directory">
      <label for="cr-search">研究范围 · ${cards.length} 家</label>
      <input id="cr-search" type="search" placeholder="搜索公司、代码或行业" autocomplete="off">
      <select aria-label="选择研究公司"></select>
      <div class="cr-list"></div>
      </div><div class="cr-detail"></div></div>`;
    const input=pane.querySelector("input"), select=pane.querySelector("select"), list=pane.querySelector(".cr-list");
    const detail=pane.querySelector(".cr-detail");
    const show = (code,scroll=false) => {
      const results=matching(cards,input.value);
      current=results.find(c=>c.code===code) || results[0] || current;
      list.innerHTML = results.map(c=>`<button type="button" data-id="${esc(c.code)}" aria-pressed="${current===c}"><b>${esc(c.name)}</b><small>${esc(c.industry)}　${esc(c.code)}</small></button>`).join("");
      select.innerHTML = results.map(c=>`<option value="${esc(c.code)}"${current===c?" selected":""}>${esc(c.name)} · ${esc(c.code)} · ${esc(c.industry)}</option>`).join("");
      select.hidden = !results.length;
      detail.innerHTML = results.length ? companyHTML(current,lib,doc.screen) : '<p role="status">没有匹配的公司，试试其他名称或行业。</p>';
      bindReview(detail);
      if (results.length) record("cards");
      if (scroll && results.length) {
        const button = list.querySelector('[aria-pressed=true]');
        if (button) list.scrollTop = button.offsetTop-list.offsetTop;
      }
    };
    input.oninput = () => show(current.code,true);
    select.onchange = () => show(select.value,true);
    list.onclick = event => {
      const code = event.target.closest("[data-id]")?.dataset.id;
      if (code) show(code);
    };
    show(current.code,true);
  }
  function open(mode, code) {
    if (code) current=cards.find(c=>c.code===code);
    daily.hidden = mode !== "daily";
    pane.hidden = mode === "daily";
    for (const btn of host.querySelectorAll("[data-study]")) btn.setAttribute("aria-pressed",String(btn.dataset.study===mode));
    if (mode==="screen") pane.innerHTML=screeningHTML(doc);
    else if (mode==="plan") {
      pane.innerHTML=planHTML(latest);
      bindPlan(pane);
    }
    else if (mode==="cards") directory();
    else if (mode==="track") pane.innerHTML = historyHTML(doc.tracking || [],doc.day);
    else pane.replaceChildren();
    record(mode);
  }
  host.onclick = event => {
    const button = event.target.closest("button");
    if (button?.dataset.study) open(button.dataset.study);
    if (button?.dataset.company) {
      const code=button.dataset.company;
      if (cards.some(c=>c.code===code)) {
        open("cards",code);
        window.scrollTo({top:0,behavior:"instant"});
      }
    }
  };
  const requested=params.get("study");
  open(params.has("company") ? "cards" : ["track","plan","daily","cards"].includes(requested) ? requested : "screen");
}
