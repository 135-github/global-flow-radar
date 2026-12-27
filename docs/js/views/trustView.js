import { escHtml as esc } from "../format.js";

const labels = {verified:"已核验", single:"单源有效", pending:"等待披露", cached:"沿用缓存", error:"数据异常", closed:"休市豁免"};
const actions = {retry:"重试", incomplete:"历史不全，核对备用源", failed:"请求失败", switch:"切换行情源", shares:"补回份额", nav:"补回净值", conflict:"数值冲突", unconfirmed:"缺少交叉核对依据"};
const attention = ["error","cached","pending"];
const stamp = value => esc((value || "").slice(0,16).replace("T"," "));
const contains = (values, query) => values.join(" ").toLowerCase().includes(query);

function item(row) {
  const expected = row.expected && row.expected !== row.as_of ? " · 目标 " + row.expected.slice(5) : "";
  return `<li class="trust-item">
    <div><strong>${esc(row.name)}</strong><small>${esc(row.source || "来源未确认")}</small></div>
    <span>${esc(row.note || row.group)}</span>
    <time>${esc((row.as_of || "暂无日期") + expected)}</time>
    <b data-status="${esc(row.state)}">${labels[row.state] || "待复核"}</b>
  </li>`;
}

function repairs(doc, query) {
  const result = [];
  for (const {code, field, dates} of doc.gaps.items) {
    const name = field === "nav" ? "净值" : field === "close" ? "收盘价" : "份额";
    if (contains([code,name,...dates],query)) result.push(`<details><summary>${esc(code)} · ${name}仍缺 ${dates.length} 日</summary>${esc(dates.join("　"))}</details>`);
  }
  for (const e of doc.events) {
    const text = [e.key,actions[e.kind],e.source].join(" · ") + (e.count > 1 ? " × " + e.count : "");
    if (contains([text], query)) result.push(`<p>${esc(text)}</p>`);
  }
  return result.join("") || (query ? "没有匹配的记录" : "本批次没有额外补采或切换记录。");
}

export function mountTrust(host, doc) {
  const {coverage:c, actions:a, counts, gaps} = doc;
  const flag = counts.error + counts.cached;
  const pendingFunds=[...new Set(doc.rows.filter(r=>r.state==="pending" && /^\d{6}\//.test(r.key))
    .map(r=>r.key.split("/")[0]))];
  const metrics = [["份额",c.shares],["资金流",c.flow],["当日净值",c.nav]];
  const tabs = [["watch","需关注"],["all","全部数据"],["repair","补采记录"]];
  host.innerHTML = `<div class="trust-head">
      <div><h2>数据可信度中心</h2><small>本批采集于 ${stamp(doc.generated_at)} 北京时间</small></div>
      <div class="trust-health" data-level="${flag || counts.pending ? "warn" : "ok"}">${flag ? flag+" 项需复核" : "无异常报价"} · ${counts.pending} 项待披露</div>
    </div>
    <div class="trust-kpi">
      <div><strong>ETF 数据进度</strong><small>交易日 ${esc(doc.target)}</small></div>
      ${metrics.map(([label,value])=>`<div><small>${label}</small><strong>${value}<em> / ${c.total}</em></strong><progress max="${c.total || 1}" value="${value}"></progress></div>`).join("")}
    </div>
    ${pendingFunds.length?`<div class="trust-pending"><span>待披露项涉及 <strong>${pendingFunds.length} 只 ETF</strong>，净值和申赎分别计数。</span><div>${pendingFunds.map(id=>`<button type="button" aria-pressed="false" data-fund="${id}">${id}</button>`).join("")}</div></div>`:""}
    <p class="trust-explain">近 ${gaps.window} 个交易日${gaps.total?"仍缺 "+gaps.total+" 条历史记录":"的历史记录已齐"}，已扣除等待披露的日期。本轮补回 ${(a.shares || 0)+(a.nav || 0)} 条，重试 ${a.retry || 0} 次，切换行情源 ${a.switch || 0} 次。</p>
    <div class="trust-tools">
      <div role="group" aria-label="查看范围">${tabs.map(([k,v])=>`<button type="button" data-view="${k}">${v}</button>`).join("")}</div>
      <input type="search" placeholder="搜索代码、指标或来源" aria-label="搜索可信度记录">
    </div>
    <div class="trust-list" tabindex="0" aria-live="polite" aria-label="数据检查结果"></div>
    <details class="trust-guide"><summary>如何判断这 ${doc.rows.length} 项数据</summary>
      <div>${Object.entries(labels).map(([k,v])=>`<span>${v} ${counts[k]}</span>`).join("")}</div>
      <p>已核验表示同日收盘价通过双源比对。单源有效表示有可用依据，未另做独立复核。休市按当地日历判断。缓存保留原日期，异常项需查看原因。</p>
      <p>本站给境内净值留 1 个交易日、跨境净值留 2 个交易日。资金流是估算值，使用近期净值时会单独标明。进度按基金数统计，下方按数据项计数。</p>
      <p>批次 ${esc(doc.batch_id)} · 最近 ${doc.history.length} 次采集</p>
      ${doc.history.map(r=>`<p>${stamp(r.generated_at)}　复核 ${r.alerts} 项　补回 ${r.filled} 条</p>`).join("")}
    </details>`;
  const list = host.querySelector(".trust-list");
  const search = host.querySelector("input");
  const buttons = host.querySelectorAll("button[data-view]");
  const funds = host.querySelectorAll("[data-fund]");
  let mode = "watch";
  function draw() {
    const q = search.value.trim().toLowerCase();
    for (const b of funds) b.setAttribute("aria-pressed",String(mode==="watch" && q===b.dataset.fund));
    for (const btn of buttons) btn.setAttribute("aria-pressed", String(mode === btn.dataset.view));
    list.scrollTop = 0;
    if (mode === "repair") {
      list.innerHTML = repairs(doc,q);
      return;
    }
    const rows = doc.rows.filter(r => (mode === "all" || attention.includes(r.state)) &&
      contains([r.key,r.group,r.name,r.source,labels[r.state],r.note,r.as_of,r.expected],q));
    if (mode === "watch") rows.sort((x,y)=>attention.indexOf(x.state)-attention.indexOf(y.state));
    list.innerHTML = rows.length ? "<ul>"+rows.map(item).join("")+"</ul>" : (q ? "本页没有匹配的记录" : "当前无需跟进。");
  }
  for (const btn of buttons) btn.onclick = () => { mode = btn.dataset.view; draw(); };
  for (const b of funds) b.onclick = () => {
    search.value = mode==="watch" && search.value===b.dataset.fund ? "" : b.dataset.fund;
    mode="watch";draw();
  };
  search.oninput = draw;
  draw();
  host.dataset.batch = doc.batch_id;
}
