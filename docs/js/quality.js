import { escHtml as esc, fmtNum, fmtSigned, isValidNum } from "./format.js";
import { exportJson } from "./exporter.js";

const labels = {matched:"双源一致", conflict:"报价冲突", single:"仅单源", invalid:"无效报价",
  different_day:"日期不同", unchecked:"未交叉核验"};
const windows = [1, 5, 10, 20, 60];
const tag = e => e.price_check?.state || "unchecked";
const blocked = e => ["invalid","conflict"].includes(tag(e));

export function usedClose(item) {
  const a=item.flow_audit;
  return a?.valuation_kind==="close" || (!a?.valuation_kind && !!a?.method?.includes("按收盘价"));
}

export function auditView(e, linkToSymbol=true) {
  const a = e.flow_audit;
  if (!a) return "";
  const q = e.price_check || {};
  const num = n => isValidNum(n) ? String(Number(n)) : "—";
  const gaps = a.missing_dates || [];
  const calc = isValidNum(e.net_flow_yi)
    ? `份额差 ${num(e.share_diff_yi)} 亿份 × ${num(a.valuation)} 元 ≈ ${fmtSigned(e.net_flow_yi, 2)} 亿元`
    : esc(a.stop_detail && !gaps.length ? a.stop_detail : a.reason || "缺连续有效记录");
  return `<div class="proof">
    <strong>${calc}</strong>
    <div>${esc(a.previous || "前一交易日")}　${num(a.start)} 亿份 · ${esc(a.start_source)}</div>
    <div>${esc(e.flow_as_of)}　${num(a.end)} 亿份 · ${esc(a.end_source)}</div>
    <div>估值　${esc(a.method || "未采用")} ${esc(a.valuation_date || "")} ${a.valuation_source && !usedClose(e) ? "· "+esc(a.valuation_source) : ""} · 上次有效申赎 ${esc(a.last_valid || "暂无")}</div>
    <div>行情　${esc(e.as_of)} · ${esc(e.data_source)} · ${labels[tag(e)] || "未核验"}</div>
    ${(a.reviewed_changes || []).map(r => `<div>大额变化已复核 · ${r.exchange === "SSE" ? "上交所" : "深交所"} · ${esc(r.previous)} 至 ${esc(r.date)} · ${num(r.start / 1e8)} → ${num(r.end / 1e8)} 亿份（${esc(r.checked_on)} 核验）</div>`).join("")}
    ${q.ref_day ? `<div>${esc(q.primary)} ${esc(q.day)} 收盘 ${num(q.price)} ／ ${esc(q.secondary)} ${esc(q.ref_day)} 收盘 ${num(q.ref_price)} · 偏差 ${fmtNum(q.diff_pct, 3, "%")}</div>` : ""}
    ${e.nav_as_of !== e.as_of ? "<div>净值与收盘不同日，折溢价暂停计算。</div>" : ""}
    ${a.interrupted && e.valid_sessions > 0 ? `<div>连续记录在 ${esc(a.interrupted)} 中断。${esc(a.stop_detail || "该日记录未通过检查")}。</div>` : ""}
    ${gaps.length ? `<details><summary>近 ${num(a.sample)} 个交易日缺 ${gaps.length} 日份额</summary>${gaps.map(esc).join("、")}</details>` : ""}
    ${linkToSymbol ? `<a href="#/symbol/${encodeURIComponent(e.id)}">查看行情和机构核验入口 ›</a>` : ""}
  </div>`;
}

export function disclosureNotice(latest) {
  const sources = latest?.meta?.sources || {};
  const cn = sources.cn_etf;
  const stats = cn?.share_coverage;
  if (!stats?.date || !stats.SSE || !stats.SZSE || stats.date !== cn.as_of) return {};
  const day = stats.date;
  const total = stats.SSE.total + stats.SZSE.total;
  const shares = stats.SSE.covered + stats.SZSE.covered;
  const flows = latest.cn_etfs.filter(e => e.flow_as_of === day && isValidNum(e.net_flow_yi)).length;
  const overview = `${day}　份额 ${shares}/${total}　可计算申赎 ${flows}/${total}`;
  const pending = shares < total && cn.disclosure_state === "pending" && cn.status === "partial" &&
    cn.missing_fields?.length === 1 && cn.missing_fields[0].startsWith("份额披露未齐");
  const standalone = pending && Object.entries(sources).every(([k,s]) => k === "cn_etf" ||
    (["ok", "fallback"].includes(s.status) && !s.missing_fields?.length));
  const anchor = cn.flow_as_of !== day ? `当前展示 ${cn.flow_as_of} 的申赎数据。` : "仅统计已披露且可核验的基金。";
  const backup = Object.values(sources).some(s => s.status === "fallback") ? "部分行情使用备用源。" : "";
  return { overview, pending, summary: standalone ? `${overview}。其余份额待披露。${anchor}${backup}` : "" };
}

export function shareCoverageHTML(latest) {
  const source = latest.meta?.sources?.cn_etf || {};
  const stats = source.share_coverage;
  const date = stats?.date || source.as_of;
  if (!date) return "";
  const groups = [["SSE", "上交所"], ["SZSE", "深交所"]];
  const {overview, pending} = disclosureNotice(latest);
  const banner = overview ? `<div class="qa-coverage${pending ? " qa-alert" : ""}">${esc(overview)}${pending ? "　份额待披露" : ""}</div>` : "";
  return `${banner}<div class="qa-shares">${groups.map(([key, label]) => {
    const rows = latest.cn_etfs.filter(e => e.exchange === key);
    const s = stats?.[key];
    const missing = s?.missing ?? rows.filter(e => e.shares_as_of !== date).map(e => e.code);
    const covered = s?.covered ?? rows.length - missing.length;
    const total = s?.total ?? rows.length;
    const received = s?.received == null ? "未记录" : `${s.received}/${total}`;
    const filled = (stats?.repaired || []).filter(id => rows.some(e => e.code === id));
    return `<div><strong>${label}份额</strong> · ${esc(date)}
      <div><span class="${missing.length ? "qa-alert" : ""}">当日覆盖（含缓存） <b>${esc(String(covered))}/${esc(String(total))}</b></span>　<small>本次取得（含历史） ${esc(received)}</small></div>
      ${missing.length ? `<small class="qa-alert">待补齐　${missing.map(esc).join("、")}</small>` : ""}
      ${filled.length ? `<small>单日补采　${filled.map(esc).join("、")}</small>` : ""}</div>`;
  }).join("")}</div>`;
}

// Only narrow a partial warning if the reported gap is precisely the same-day cache.
export function cacheNotice(latest) {
  const sources = latest?.meta?.sources;
  const g = sources?.global;
  const rows = latest?.global_markets || [];
  if (g?.status !== "partial" || g.missing_fields?.length !== 1 ||
      !rows.every(e => e.expected_close && e.as_of === e.expected_close && isValidNum(e.price) && e.price > 0)) return {};
  const cached = rows.filter(e => e.data_source?.includes("缓存"));
  if (!cached.length || g.missing_fields[0] !== `缓存降级(${cached.map(e => e.id).join(",")})`) return {};
  const dates = new Map();
  for (const {as_of,id} of cached) {
    if (!dates.has(as_of)) dates.set(as_of,[]);
    dates.get(as_of).push(id);
  }
  const detail = Array.from(dates,([day,ids])=>ids.join("、")+" 沿用 "+day+" 收盘记录").join("。");
  const onlyCache = latest.meta.global_status === "degraded" &&
    ["cn_etf", "bonds", "southbound"].every(key =>
      ["ok", "fallback"].includes(sources[key]?.status) && !sources[key].missing_fields?.length);
  const backup = Object.values(sources).some(s => s.status === "fallback") ? "部分行情使用备用源。" : "";
  return { detail, summary: onlyCache ? `${backup}${detail}，本次未重新取得报价。` : "" };
}

export function closeDatesHTML(latest) {
  const names = {BRENT:"布伦特原油", DXY:"美元指数", USDCNY:"美元兑人民币", USDHKD:"美元兑港元"};
  const rows = (latest.global_markets || []).filter(e => Object.hasOwn(names, e.id));
  if (!rows.length) return "";
  return `<div class="qa-close-dates" aria-label="跨时区日线核验">${rows.map(e => {
    const lag = e.expected_close && e.as_of < e.expected_close;
    return `<a href="#/symbol/${e.id}"><span>${names[e.id]}</span>
      <strong class="${lag ? "qa-alert" : ""}">${esc(e.as_of || "—")}</strong>
      <small>${lag ? "待更新至 " + esc(e.expected_close) : esc(e.data_source || "来源未记录")}</small></a>`;
  }).join("")}</div>`;
}

export function renderQuality(latest) {
  const el = document.getElementById("quality-center");
  if (!el || !latest?.cn_etfs?.length) return;
  const rows = latest.cn_etfs;
  const count = fn => rows.filter(fn).length;
  const basis = latest.bonds?.spread_basis;
  const cards = [
    ["单日申赎", count(e => isValidNum(e.net_flow_yi)), `申赎日 ${esc(rows[0].flow_as_of || "待确认")}`],
    ["连续 60 日", count(e => e.valid_sessions >= 60), "可计算全部窗口"],
    ["同日折溢价", count(e => isValidNum(e.premium_pct)), "净值与收盘同日"],
    ["双源收盘一致", count(e => tag(e) === "matched"), `单源 ${count(e => tag(e) === "single")} · 错期 ${count(e => tag(e) === "different_day")} · 冲突或无效 ${count(blocked)}`]
  ];
  el.innerHTML = `<div class="card-head wrap-head"><div><h3>ETF 数据核对</h3>
    <p class="card-sub">数据批次 ${esc(latest.batch_id)}</p></div>
    <button type="button" class="ctrl-btn" id="export-audit">导出核验记录</button></div>
    <div class="qa-grid">${cards.map(([key,n,info]) => `<div><span>${key}</span><strong>${n}<small> / ${rows.length}</small></strong>
      <progress max="${rows.length}" value="${n}" aria-label="${key}"></progress><small>${info}</small></div>`).join("")}</div>
    ${shareCoverageHTML(latest)}
    ${closeDatesHTML(latest)}
    <div class="qa-basis">中美 10 年期利差　${basis ? `${esc(basis.date)}　美债 ${fmtNum(basis.us,3)}% − 中债 ${fmtNum(basis.cn,3)}% ≈ <b>${fmtSigned(basis.bp,0)} bp</b>` : "近 7 日无共同日期，暂不计算"}</div>
    <div class="qa-filters" role="group" aria-label="核验范围"></div>
    <div class="qa-list"></div>
    <p class="qa-note">展开标的可核对份额、估值和两个行情渠道的收盘价。双源仅比对同日收盘，容差为 0.5% 与 0.002 元中的较大值。同一供应商的不同接口只算一个来源。窗口数字表示交易日数。</p>`;
  const list = el.querySelector(".qa-list");
  const bar = el.querySelector(".qa-filters");
  const filters = [["全部", () => true], ["申赎缺失", e => !e.valid_sessions],
    ["窗口不全", e => e.valid_sessions < 60], ["净值错期", e => e.nav_as_of !== e.as_of],
    ["未获同日复核", e => ["single", "different_day", "unchecked"].includes(tag(e))], ["报价冲突", blocked]];
  function display(i) {
    [...bar.children].forEach((b,j) => { b.classList.toggle("active", i === j); b.setAttribute("aria-pressed", String(i === j)); });
    list.innerHTML = rows.filter(filters[i][1]).sort((a,b) => Number(blocked(b))-Number(blocked(a)) || a.valid_sessions-b.valid_sessions)
      .map(e => `<details><summary><span>${esc(e.name)} <small>${esc(e.code)}</small></span>
        <span class="qa-windows">${windows.map(n => `<span class="${e.valid_sessions >= n ? "ready" : ""}" title="${n} 日${e.valid_sessions >= n ? "可用" : "不可用"}">${e.valid_sessions >= n ? n : "—"}</span>`).join("")}</span>
        <span class="${e.valid_sessions < 60 ? "qa-alert" : ""}">${e.valid_sessions ? `连续 ${e.valid_sessions} 日` : "缺有效申赎"}</span>
        <span class="${blocked(e) ? "qa-alert" : ""}">${labels[tag(e)] || "未核验"}　⌄</span></summary>${auditView(e)}</details>`).join("")
      || '<p class="qa-note">当前筛选没有匹配记录。</p>';
  }
  filters.forEach(([name,fn],i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "chip";
    button.textContent = `${name} ${count(fn)}`;
    button.onclick = () => display(i);
    bar.appendChild(button);
  });
  display(0);
  el.querySelector("#export-audit").onclick = () => exportJson(`radar-audit-${latest.batch_id}.json`, {
    batch: latest.batch_id, sources: latest.meta.sources, spread: basis, etfs: rows,
    isolated_volume: latest.global_markets.filter(e => e.volume_review)
  });
}

/**
 * Pure HTML builder for Data Health Center 2.0 (30-Day Source SLA Matrix).
 */
export function buildSlaMatrixHtml(auditDoc) {
  const sla = auditDoc?.sla;
  const mods = Array.isArray(sla?.modules) ? sla.modules : [];
  if (!mods.length) {
    return `<div class="chart-empty" style="min-height:84px">暂无 30 日上游源审计记录，待下一次数据同步写入。</div>`;
  }
  const dotClass = (st) =>
    st === "ok" ? "sla-dot-ok" : st === "fallback" ? "sla-dot-fb" : st === "missing" ? "sla-dot-err" : "sla-dot-warn";
  const statusZh = (st) =>
    st === "ok" ? "主源正常" : st === "fallback" ? "备用源完整" : st === "partial" ? "部分字段降级" : st === "stale" ? "保留上次核验" : "缺失";

  const rows = mods
    .map((m) => {
      const dots = (m.recent_statuses || [])
        .map((st) => `<i class="sla-dot ${dotClass(st)}" title="${esc(statusZh(st))}"></i>`)
        .join("");
      const pct = isValidNum(m.usable_sla_pct) ? `${Number(m.usable_sla_pct).toFixed(1)}%` : "—";
      const strictPct = isValidNum(m.strict_ok_pct) ? `${Number(m.strict_ok_pct).toFixed(1)}%` : "—";
      return `
        <tr>
          <td class="sticky-col"><strong>${esc(m.label)}</strong></td>
          <td class="num"><strong>${pct}</strong></td>
          <td class="num muted">${strictPct}</td>
          <td><span class="sla-dots" aria-label="近期批次状态序列">${dots}</span></td>
          <td><span class="muted">${esc(statusZh(m.latest_status))}</span></td>
          <td>${esc(m.latest_as_of || "—")}</td>
        </tr>`;
    })
    .join("");

  const dualAvg = isValidNum(sla.avg_dual_match_pct) ? `${Number(sla.avg_dual_match_pct).toFixed(1)}%` : "—";
  return `
    <div class="v9-kpi-grid" style="margin-bottom:10px">
      <div class="v9-kpi-box"><span class="muted">滚动审计窗口</span><strong>近 ${esc(sla.window_days || 30)} 日</strong><span class="muted">累计记录 ${esc(sla.total_runs)} 个不可变批次</span></div>
      <div class="v9-kpi-box"><span class="muted">ETF 双源收盘平均一致率</span><strong>${dualAvg}</strong><span class="muted">跨供应商独立交叉核验</span></div>
      <div class="v9-kpi-box"><span class="muted">最新归档批次</span><strong>${esc(auditDoc.latest_batch_id || "—")}</strong><span class="muted">${esc(String(auditDoc.updated_at || "").replace("T", " "))}</span></div>
      <div class="v9-kpi-box"><span class="muted">图例说明</span><strong style="font-size:12px"><span class="sla-dot sla-dot-ok"></span> 正常 · <span class="sla-dot sla-dot-fb"></span> 备源 · <span class="sla-dot sla-dot-warn"></span> 降级</strong><span class="muted">每次 CI 采集自动追加去重</span></div>
    </div>
    <div class="table-scroll">
      <table class="market-table">
        <thead>
          <tr>
            <th class="sticky-col">上游数据源模块</th>
            <th class="num">可用 SLA (含备源)</th>
            <th class="num">主源全绿率</th>
            <th>近期批次状态轨迹</th>
            <th>最新状态</th>
            <th>数据日期</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
}

export function renderSlaAuditMatrix(auditDoc) {
  const el = document.getElementById("v105-sla-body");
  if (el) el.innerHTML = buildSlaMatrixHtml(auditDoc);
}
