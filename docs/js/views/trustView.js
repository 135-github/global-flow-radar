import { escHtml as esc } from "../format.js";
import { exportCsv } from "../exporter.js";

const labels = {verified:"已核验", single:"单源有效", pending:"披露期内", cached:"沿用缓存", error:"数据异常", closed:"休市豁免"};
const actions = {retry:"重试", incomplete:"历史不全，核对备用源", failed:"请求失败", switch:"切换行情源", shares:"补回份额", nav:"补回净值", conflict:"数值冲突", precision:"备用净值精度较低，保留原值", unconfirmed:"缺少交叉核对依据"};
const attention = ["error","cached","pending"];
const stamp = value => esc((value || "").slice(0,16).replace("T"," "));
const contains = (values, query) => {
  const line = values.join(" ").toLowerCase();
  if (!/^\d{4,6}(?:[\s,，、]+\d{4,6})+$/.test(query)) return line.includes(query);
  const codes = line.match(/\d+/g) || [];
  return query.split(/[\s,，、]+/).some(code => codes.includes(code));
};

export function timingLabel(timing) {
  const {trigger, delay} = timing || {};
  if (trigger === "external") return "独立云端调度";
  if (trigger === "push") return "代码更新后采集";
  if (trigger === "workflow_dispatch") return "手动采集";
  if (trigger !== "schedule" || !Number.isInteger(delay) || delay < 0) return "";
  if (!delay) return "定时检查准时启动";
  const h = Math.floor(delay / 60), m = delay % 60;
  return "定时检查晚了 " + [h && h+" 小时", m && m+" 分钟"].filter(Boolean).join(" ");
}

function timingPanel(doc) {
  const entries = doc.history.filter(r => timingLabel(r.timing));
  if (!entries.length) return "";
  const current = entries[0];
  const label = current.batch_id === doc.batch_id ? timingLabel(current.timing) : "查看最近采集";
  return `<details class="trust-timing"><summary>${label} · 采集时间线</summary>
    <p>北京时间。只列出已发布的批次，跳过和失败的检查可在 GitHub 运行日志查看。</p>
    <ol>${entries.map(({timing:t,generated_at})=>`<li>
      <b>${timingLabel(t)}</b>
      <span>${t.planned?"计划 "+stamp(t.planned).slice(5)+" · ":""}检查 ${stamp(t.checked).slice(5)}</span>
      <span>生成 ${stamp(generated_at).slice(5)}</span></li>`).join("")}</ol>
  </details>`;
}

const reasons={late:"日期滞后",incomplete:"历史不全或精度不足",failed:"未取到可用记录",conflict:"记录冲突"};

export function sourcePanel(health, open=false) {
  if (!health?.length) return "";
  const usable=health.filter(r=>r.score!==null);
  const watch=usable.filter(r=>r.score<100).length;
  const status=watch ? watch+" 个渠道有缺口" : usable.length ? "已评分渠道均可用" : "等待披露";
  return `<details class="source-health"${open?" open":""}>
    <summary>数据源健康 <span>${status}</span></summary>
    <p>分数是本批可用记录的百分比。每个渠道对同一标的只计一次，待披露不扣分。备用源可接替有缺口的渠道。均值取最近 7 批中有分数的批次。</p>
    <div class="health-grid">${health.map(r=>{
      const {name,counts:c,score,mean,samples,issues}=r;
      const n=Object.values(c).reduce((a,b)=>a+b,0)-c.pending;
      const details=Object.entries(reasons).map(([key,label])=>{
        const ids=Object.keys(issues).filter(k=>issues[k]===key);
        return ids.length?`<div>${label} · ${esc(ids.join("、"))}</div>`:"";
      }).join("");
      return `<div class="source-stat" data-state="${score===null?"wait":score<100?"gap":"ok"}">
        <div><b>${esc(name)}</b><strong>${score===null?"待披露":score+" 分"}</strong></div>
        ${score===null?"":`<progress max="100" value="${score}" aria-label="${esc(name)}可用率"></progress>`}
        <small>${n?"可用 "+c.ok+" / "+n:""}${c.pending?"　待披露 "+c.pending:""}${samples>1?"　"+samples+" 批均值 "+mean:""}</small>
        ${details?`<details><summary>查看缺口</summary>${details}</details>`:""}
      </div>`;
    }).join("")}</div>
  </details>`;
}

export function sessionRows(doc, day, query="", missing=false) {
  const q=query.trim().toLowerCase();
  return Object.entries(doc.recent?.[day] || {}).filter(([code,r])=>
    /^\d{6}$/.test(code) && (!missing || r.nav==null) && contains([code,doc.names?.[code]],q))
    .map(([code,r])=>({code,name:doc.names?.[code]||code,...r,
      origin:r.nav==null?"":r.source || "东方财富"}))
    .sort((a,b)=>Number(a.nav!=null)-Number(b.nav!=null)||a.code.localeCompare(b.code));
}

export function trustExplanation(row){
  if(row.state!=="pending")return {status:labels[row.state]||"状态无法识别",note:row.note||row.group};
  if(row.key.endsWith("/nav"))return {status:"还未披露",note:"目标日单位净值还未披露，保留最近公布日"};
  if(row.key.endsWith("/shares"))return {status:"还未披露",note:"当日份额还未披露，不按零处理"};
  if(row.key.endsWith("/flow"))return {status:"估算口径",note:row.note||"依赖份额和单位净值，未按零填补"};
  return {status:"披露期内",note:row.note||"本批未收到该日期的记录"};
}
function renderSessions(list,rows,day,doc) {
  const missing=r=>doc.rows.find(x=>x.key===r.code+"/nav"&&x.state==="pending"&&(x.expected||doc.target)===day);
  const missingText=r=>missing(r)?"还未披露":"未采到净值";
  const fmt=(v,n)=>Number.isFinite(v)?v.toFixed(n):"—";
  const covered=rows.filter(r=>r.nav!=null).length;
  const review=r=>r.raw_conflict ? "报价不一致" : r.raw_retained ?
    "沿用 "+r.raw_checked_at.slice(5,16).replace("T"," ")+" 核对结果" : r.raw_source || "无同日报价对照";
  list.innerHTML=`<div class="session-note">筛选中 ${rows.length} 只 · 当日净值 ${covered} 只<span>收盘价取两家核对一致的不复权价格。走势可能经过复权，净申赎为估算值。</span></div>`+
    (rows.length?`<ul>${rows.map(r=>`<li class="session-row">
      <a href="#/symbol/${r.code}">${esc(r.name)}<small>${r.code} · ${esc(day.slice(5))}</small></a>
      <span><small>单位净值</small><strong class="${r.nav==null?"pending":""}">${r.nav==null?missingText(r):fmt(r.nav,4)}</strong><small>${esc(r.origin)}</small></span>
      <span><small>收盘价</small>${fmt(r.raw,3)}<small>${esc(review(r))}</small></span>
      <span><small>份额 / 亿份</small>${fmt(r.shares,4)}</span>
      <span><small>净申赎估算 / 亿</small>${fmt(r.flow,2)}${missing(r)&&r.flow!=null?`<small>${esc(doc.rows.find(x=>x.key===r.code+"/flow")?.note||"非当日净值估算")}</small>`:""}</span>
      ${Number.isFinite(r.close) && r.raw!==r.close ? `<small class="session-chart">走势图用价 ${fmt(r.close,3)} · ${r.raw==null?"未取得一致收盘价":"与不复权收盘价分列"}</small>`:""}
    </li>`).join("")}</ul>`:"当前条件下没有匹配的 ETF");
}

function item(row) {
  const detail=trustExplanation(row);
  const expected = row.expected && row.expected !== row.as_of ? " · 应有 " + row.expected : "";
  return `<li class="trust-item">
    <div><strong>${esc(row.name)}</strong><small>${esc(row.source || "来源未确认")}</small></div>
    <span>${esc(detail.note)}</span>
    <time>${esc((expected ? "已有 " : "") + (row.as_of || "暂无日期") + expected)}</time>
    <b data-status="${esc(row.state)}">${detail.status}</b>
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
  const unreported=doc.rows.filter(r=>r.state==="pending"&&/\/(nav|shares)$/.test(r.key)).length;
  const computed=doc.rows.filter(r=>r.state==="pending"&&r.key.endsWith("/flow")).length;
  const remaining=counts.pending-unreported-computed;
  const statusNote=[unreported&&unreported+" 项还未披露",computed&&computed+" 项关联估算",remaining&&remaining+" 项处于披露期"].filter(Boolean).join(" · ");
  const pendingFunds=[...new Set(doc.rows.filter(r=>r.state==="pending" && /^\d{6}\//.test(r.key))
    .map(r=>r.key.split("/")[0]))];
  function metrics(day) {
    const records=day && doc.recent?.[day];
    const count=key=>records?Object.values(records).filter(r=>Number.isFinite(r[key])).length:c[key];
    return `<div><strong>${records?"ETF 当日记录":"ETF 数据进度"}</strong><small>交易日 ${esc(day||doc.target)}</small></div>`+
      [["份额","shares"],["净申赎","flow"],["当日净值","nav"]].map(([label,key])=>{
        const value=count(key);
        return `<div><small>${label}</small><strong>${value}<em> / ${c.total}</em></strong><progress aria-label="${label}" max="${c.total || 1}" value="${value}"></progress></div>`;
      }).join("");
  }
  const tabs = [["watch","需关注"],["all","全部数据"],["repair","补采记录"]];
  const params=new URLSearchParams(location.hash.split("?")[1]);
  const dates=Object.keys(doc.recent||{}).sort().reverse();
  if(dates.length) tabs.splice(1,0,["daily","按日核对"]);
  host.innerHTML = `<div class="trust-head">
      <div><h2>数据可信度中心</h2><small>本批采集于 ${stamp(doc.generated_at)} 北京时间</small></div>
      <div class="trust-health" data-level="${flag || counts.pending ? "warn" : "ok"}">${flag ? flag+" 项需复核" : "无异常报价"}${statusNote?" · "+statusNote:""}</div>
    </div>
    <details class="trust-guide" data-origin><summary>来源核查 · ${doc.rows.length} 项记录</summary>
      <p>同日交叉核验 ${counts.verified} 项，单一来源 ${counts.single} 项，沿用旧记录 ${counts.cached} 项。单一来源只代表此批次取得了有效值。</p>
      ${[...new Set(doc.rows.map(r=>r.group))].map(g=>{
        const rows=doc.rows.filter(r=>r.group===g);
        const dates=rows.map(r=>r.as_of).filter(Boolean).sort();
        const names=[...new Set(rows.map(r=>r.source||"此条未标注来源"))];
        return `<p><b>${esc(g)} · ${rows.length} 项</b>　${dates.length?esc(dates[0]+(dates[0]===dates.at(-1)?"":" 至 "+dates.at(-1))):"缺采样日期"}<br>${esc(names.join("、"))}</p>`;
      }).join("")}
      <p>选「全部数据」搜索来源、代码或状态。收盘报价与净值日期分别列示，资金流按份额变化估算。</p>
    </details>
    ${timingPanel(doc)}
    ${sourcePanel(doc.health,params.get("health")==="1")}
    <div class="trust-kpi"></div>
    ${pendingFunds.length?`<div class="trust-pending"><span>披露进度影响 <strong>${pendingFunds.length} 只 ETF</strong>。净值与关联估算分别计数，资金流并非单独披露。</span><div>${pendingFunds.map(id=>`<button type="button" aria-pressed="false" data-fund="${id}">${id}</button>`).join("")}</div></div>`:""}
    <p class="trust-explain">近 ${gaps.window} 个交易日${gaps.total?"仍缺 "+gaps.total+" 条逾期记录":"未发现逾期缺口"}，不含待披露项。本轮补回 ${(a.shares || 0)+(a.nav || 0)} 条，重试 ${a.retry || 0} 次，切换行情源 ${a.switch || 0} 次。</p>
    <div class="trust-tools">
      <div role="group" aria-label="查看范围">${tabs.map(([k,v])=>`<button type="button" data-view="${k}">${v}</button>`).join("")}</div>
      <input type="search" placeholder="搜索代码、指标或来源" aria-label="搜索可信度记录">
    </div>
    <div class="session-tools" hidden>
      <select aria-label="核对交易日">${dates.map(day=>`<option>${esc(day)}</option>`).join("")}</select>
      <button type="button" aria-pressed="false" data-missing>只看缺净值</button>
      <button type="button" data-export>导出 CSV</button>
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
  const tools=host.querySelector(".session-tools");
  const select=tools.querySelector("select");
  const missing=tools.querySelector("[data-missing]");
  const save=tools.querySelector("[data-export]");
  const pending=host.querySelector(".trust-pending");
  const progress=host.querySelector(".trust-kpi");
  const explain=host.querySelector(".trust-explain");
  const health=host.querySelector(".trust-health");
  const timeline=host.querySelector(".trust-timing");
  const sources=host.querySelector(".source-health");
  const requested=params.get("date");
  let mode = dates.includes(requested) ? "daily" : "watch";
  if (mode==="daily") {
    select.value=requested;
    search.value=(params.get("fund")||"").slice(0,120);
  }
  let visible=[];
  function draw() {
    const q = search.value.trim().toLowerCase();
    const daily=mode==="daily";
    tools.hidden=!daily;
    if(pending) pending.hidden=daily;
    explain.hidden=health.hidden=daily;
    if(timeline) timeline.hidden=daily;
    if(sources) sources.hidden=daily;
    const summaryDate=daily?select.value:"";
    if(progress.dataset.date!==summaryDate) {
      progress.dataset.date=summaryDate;
      progress.innerHTML=metrics(summaryDate);
    }
    search.placeholder=daily?"基金名称或代码，多只用空格隔开":"搜索代码、指标或来源";
    for (const b of funds) b.setAttribute("aria-pressed",String(mode==="watch" && q===b.dataset.fund));
    for (const btn of buttons) btn.setAttribute("aria-pressed", String(mode === btn.dataset.view));
    list.scrollTop = 0;
    if (daily) {
      visible=sessionRows(doc,select.value,q,missing.getAttribute("aria-pressed")==="true");
      save.disabled=!visible.length;
      renderSessions(list,visible,select.value,doc);
      return;
    }
    if (mode === "repair") {
      list.innerHTML = repairs(doc,q);
      return;
    }
    const rows = doc.rows.filter(r => (mode === "all" || attention.includes(r.state)) &&
      contains([r.key,r.group,r.name,r.source,labels[r.state],trustExplanation(r).status,trustExplanation(r).note,r.note,r.as_of,r.expected,doc.names?.[r.key.split("/")[0]]],q));
    if (mode === "watch") rows.sort((x,y)=>attention.indexOf(x.state)-attention.indexOf(y.state));
    list.innerHTML = rows.length ? "<ul>"+rows.map(item).join("")+"</ul>" : (q ? "本页没有匹配的记录" : "当前无需跟进。");
  }
  for (const btn of buttons) btn.onclick = () => { mode = btn.dataset.view; draw(); };
  for (const b of funds) b.onclick = () => {
    search.value = mode==="watch" && search.value===b.dataset.fund ? "" : b.dataset.fund;
    mode="watch";draw();
  };
  search.oninput = draw;
  select.onchange=draw;
  missing.onclick=()=>{
    missing.setAttribute("aria-pressed",String(missing.getAttribute("aria-pressed")!=="true"));
    draw();
  };
  save.onclick=()=>exportCsv("ETF-"+select.value+".csv",
    ["交易日","代码","名称","当日净值","净值来源","收盘价","份额(亿份)","净申赎估算(亿元)","数据批次","不复权收盘价来源","走势图用价","收盘核对批次时间"],
    visible.map(r=>[select.value,r.code,r.name,r.nav,r.origin,r.raw,r.shares,r.flow,doc.batch_id,
      r.raw_conflict?"报价不一致":(r.raw_retained?"沿用 ":"")+(r.raw_source||""),r.close,r.raw_checked_at]));
  draw();
  host.dataset.batch = doc.batch_id;
}
