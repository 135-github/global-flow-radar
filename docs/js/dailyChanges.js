import { escHtml as h, fmtNum, fmtSigned, getShortName, valClass } from "./format.js";

const valid = Number.isFinite;
const date = value => /^\d{4}-\d\d-\d\d$/.test(value) ? value : "";
const short = day => date(day) ? day.slice(5).replace("-", "/") : "—";
const name = x => getShortName(x.id, x.name) || x.id;
const amount = n => fmtSigned(n, 2, " 亿");
const pct = n => fmtSigned(n, 2, "%");
const sym = x => "#/symbol/" + encodeURIComponent(x.id);
const flowLink = "#/tab/etf?flow=1";

// Compare only the last closed session of each exchange. Do not rank a holiday's
// earlier close or a stale quote as a move on the newest market date.
function marketMove(latest) {
  const changes = latest.dashboard.returns || {};
  const pool = latest.global_markets.filter(x => date(x.as_of) && (!x.expected_close || x.as_of === x.expected_close));
  const day = pool.map(x => x.as_of).sort().at(-1);
  const candidates = pool.filter(x => {
    const d = changes[x.id]?.["1"];
    return x.as_of === day && valid(d?.pct) && date(d.start) && d.start < day;
  }).sort((a,b) => Math.abs(changes[b.id]["1"].pct) - Math.abs(changes[a.id]["1"].pct) || a.id.localeCompare(b.id));
  const winner = candidates[0];
  if (!winner) return {day, title:"暂无有效收盘对比", url:"#/tab/global"};
  const move = changes[winner.id]["1"];
  const peers = candidates.filter(x => x.region === winner.region && x.id !== winner.id && changes[x.id]["1"].start === move.start);
  const peerMean = peers.reduce((sum,x) => sum + changes[x.id]["1"].pct, 0) / peers.length;
  return {
    day, start:move.start, title:name(winner), value:move.pct, text:pct(move.pct), url:sym(winner),
    reason:`最近收盘日 ${candidates.length} 个有效标的中，单日涨跌幅绝对值最大。` +
      (peers.length ? `同组其余 ${peers.length} 个同期均值 ${pct(peerMean)}。` : "") +
      `该标的近 5 日 ${pct(changes[winner.id]["5"]?.pct)}，近 20 日 ${pct(changes[winner.id]["20"]?.pct)}。来源为 ${winner.data_source || "收盘快照"}。`
  };
}

export function disclosureRows(latest) {
  const source = latest.meta?.sources?.cn_etf;
  const target = date(source?.as_of) || date(latest.meta?.market_dates?.CN) || date(latest.meta?.trade_date);
  const items = latest.cn_etfs.map(x => {
    const shares = target && x.shares_as_of === target && valid(x.shares_yi) && x.shares_yi > 0
      ? (x.flow_as_of === target && valid(x.flow_audit?.end) && Math.abs(x.flow_audit.end - x.shares_yi) <= 0.00501
        ? x.flow_audit.end : x.shares_yi)
      : null;
    const flow = shares != null && x.flow_as_of === target && valid(x.net_flow_yi) ? x.net_flow_yi : null;
    return {x, shares, flow};
  });
  return {target, items, total:items.length, shares:items.filter(i => i.shares != null).length, flows:items.filter(i => i.flow != null).length};
}

function fundMove(latest) {
  const d = latest.dashboard;
  const day = date(d.anchor);
  const start = date(d.periods?.["1"]?.prior_end);
  const {target,total,shares,flows} = disclosureRows(latest);
  const coverage = target ? `${short(target)} 份额 ${shares}/${total}，可计算申赎 ${flows}/${total}。` : "";
  const ids = d.groups?.["核心宽基"] || [];
  const core = ids.map(id => latest.cn_etfs.find(x => x.id === id));
  const complete = day && ids.length === 8 && new Set(ids).size === 8 &&
    core.every(x => x?.flow_as_of === day && x.shares_as_of >= day && valid(x.shares_yi) && x.shares_yi > 0 &&
      valid(x.net_flow_yi) && d.flows?.[x.id]?.["1"]?.[0] === x.net_flow_yi);
  const prior = complete && start && start < day && core.every(x =>
    x.flow_audit?.previous === start && valid(d.flows[x.id]["1"][1]));
  const result = {day, title:"宽基申赎待补齐", reason:coverage, url:flowLink};
  if (!complete) return result;
  const sum = idx => +core.reduce((s,x) => s + d.flows[x.id]["1"][idx], 0).toFixed(2);
  const cur = sum(0);
  if (!prior) return {...result, title:"宽基申赎 · 前期暂缺", value:cur, text:amount(cur)};
  const prev = sum(1);
  const delta = +(cur - prev).toFixed(2);
  return {...result, start, title:"宽基净申赎变化", value:delta, text:amount(delta),
    reason:`${coverage}固定 8 只宽基，${short(start)} 净申赎 ${amount(prev)}，${short(day)} 为 ${amount(cur)}，两期差额 ${amount(delta)}。按份额差和当日估值测算。`};
}

function spreadMove(latest, records) {
  const day = date(latest.bonds?.spread_basis?.date);
  const validDays = records.filter(r => date(r.date) && r.date <= day && valid(r.cn_10y_yield) && valid(r.us_10y_yield));
  const now = validDays.at(-1), prev = validDays.at(-2);
  const fallback = {day, title:"同日利差变化待核验", url:"#/tab/bonds"};
  if (!day || now?.date !== day || !prev || prev.date >= day) return fallback;
  const bp = r => +((r.us_10y_yield - r.cn_10y_yield) * 100).toFixed(1);
  const delta = +(bp(now) - bp(prev)).toFixed(1);
  return {...fallback, start:prev.date, title:"美中 10 年利差变化", value:delta, text:fmtSigned(delta,1," bp"),
    reason:`以两国都有数据的日期计算。美债 ${fmtNum(now.us_10y_yield,3)}%，中债 ${fmtNum(now.cn_10y_yield,3)}%。利差由 ${fmtNum(bp(prev),1)} bp 变为 ${fmtNum(bp(now),1)} bp。1 bp 为 0.01 个百分点。`};
}

export function dailyChanges(latest, records = []) {
  return [marketMove(latest), fundMove(latest), spreadMove(latest, records)];
}

export function changesHTML(latest, records, lines) {
  return `<section class="daily-moves" aria-label="每日三项变化">
    <div class="v5-super">每日三项变化<span>展开查看依据</span></div>
    ${dailyChanges(latest, records).map((row,i) => {
      const [category, detail, url] = lines[i];
      const period = row.start ? row.start + " 至 " + row.day : row.day;
      return `<details name="gfr-move" data-move="${i}">
        <summary><time title="${h(period || "暂无日期")}">${short(row.day)}</time>
          <span>${h(row.title)}</span><b class="${valClass(row.value)}">${h(row.text || "—")}</b></summary>
        <div class="move-proof"><strong>${h(period || "日期待核验")}</strong>　${h(row.reason || "")}
          <p>${h(detail)}</p>${url !== row.url ? `<a href="${h(row.url)}">查看标的 ↗</a>` : ""}
          <a href="${h(url)}">${h(category)} ↗</a>
        </div></details>`;
    }).join("")}</section>`;
}

export function coverageHTML(latest) {
  const {target,items,shares,flows,total} = disclosureRows(latest);
  if (!target || !total) return "";
  const lagging = [], counts = [0,0,0];
  let totalFlow = flows === total ? 0 : null;
  for (const {x,flow} of items) {
    if (x.nav_as_of !== target || !valid(x.nav) || x.nav <= 0) lagging.push(h(x.code));
    if (flow == null) continue;
    counts[flow > 0 ? 0 : flow < 0 ? 1 : 2]++;
    if (totalFlow !== null) totalFlow += flow;
  }
  return `<div class="fund-brief">
    <div><span>跟踪样本 · ${h(short(target))} 净申赎估算</span>
      <strong class="${valClass(totalFlow)}">${totalFlow==null?"待补齐":fmtSigned(totalFlow,2," 亿元")}</strong></div>
    <div class="fund-mix"><span>${flows ? `流入 ${counts[0]} 只　流出 ${counts[1]} 只　持平 ${counts[2]} 只` : shares ? "申赎待核验，暂不统计流向" : "等待份额披露，暂不统计流向"}</span>
      <div aria-hidden="true">${counts.map(n=>`<i style="flex:${n}"></i>`).join("")}<i style="flex:${total-flows}"></i></div></div>
    <div><span>当日净值 <b>${total-lagging.length}/${total}</b></span>
      <small>${lagging.length > 3 ? "展开下方核对表查看明细" : lagging.length ? lagging.join("、")+" 暂缺当日净值" : "全部采用当日净值"}</small></div>
  </div><details class="coverage-list"><summary><strong>${h(target)}　ETF 披露核对</strong>
    <span>份额 <b>${shares}/${total}</b></span><span>可计算申赎 <b>${flows}/${total}</b></span>
    <span class="coverage-state">${flows === total ? "份额与申赎已齐全" : "待补齐 " + (total - flows) + " 只"}　⌄</span></summary>
    ${lagging.length > 3 ? `<div class="v5-sub">暂缺当日净值的 ETF 有 ${lagging.join("、")}。</div>` : ""}
    <div class="v5-sub">未披露显示为“—”，份额不变显示为 0。下方轮动表截至 ${h(latest.dashboard.anchor || "最近可用日期")} 数据。</div>
    <div class="table-wrap"><table class="data-table"><thead><tr><th>标的</th><th>市场</th><th class="num">当日份额（亿份）</th><th class="num">净申赎（亿元）</th><th>估值口径 / 缺口</th><th class="num">单位净值（元）· 日期</th></tr></thead>
    <tbody>${items.map(({x,shares,flow})=>`<tr data-fund="${h(x.code)}"><td><a href="${sym(x)}">${h(x.code)}　${h(name(x))}</a></td>
      <td>${h(x.exchange)}</td><td class="num">${fmtNum(shares,4)}</td>
      <td class="num ${valClass(flow)}">${fmtSigned(flow,2)}</td><td>${h(shares == null ? "待披露" : flow == null ? (x.flow_audit?.reason || "申赎待核验") : (x.flow_audit?.method || "已核算"))}</td><td class="num">${valid(x.nav) && x.nav > 0 && x.nav_as_of ? fmtNum(x.nav,4)+" · "+h(short(x.nav_as_of)) : "—"}</td></tr>`).join("")}</tbody>
    </table></div></details>`;
}
