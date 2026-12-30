/**
 * Global Flow Radar V13.0 — QDII Premium/Discount Monitor & SEC EDGAR 13F Institutional Radar
 * Lazy-loaded inside #/tab/macro (zero first-paint JS bloat).
 * Pure zero-CDN SVG + HTML builders for verifiable offline & unit testing.
 */

import { loadInstitutionsData } from "../data.js";
import { escHtml, fmtNum, fmtSigned, valClass } from "../format.js";

/**
 * Pure HTML builder for the QDII Official NAV Premium / Discount Monitor.
 */
export function buildQdiiPremiumHtml(monitor) {
  const items = monitor?.items || [];
  if (!items.length) {
    return `<div class="chart-empty">暂无跨境 QDII 折溢价监控快照（将在下一次云端同步后自动补全）</div>`;
  }
  const badgeCls = {
    high: "badge-err",
    warn: "badge-warn",
    low: "badge-ok",
    ok: "badge-neutral",
    neutral: "badge-neutral",
  };
  const rows = items
    .map((it) => {
      const cls = badgeCls[it.status_level] || "badge-neutral";
      const premTxt = it.premium_pct != null ? fmtSigned(it.premium_pct, 2, "%") : "—";
      const premCls = it.premium_pct != null ? (it.premium_pct >= 2 ? "val-down" : it.premium_pct <= -1 ? "val-up" : "") : "";
      const lagTxt = it.nav_lag_days != null ? `T+${it.nav_lag_days}日` : "—";
      const pctTxt = it.premium_pct_1y != null ? `${it.premium_pct_1y.toFixed(0)}%` : "—";
      return `<tr class="${it.status_level === "high" ? "v13-prem-high" : ""}">
        <td>
          <a class="row-link" href="#/symbol/${encodeURIComponent(it.id)}"><strong>${escHtml(it.name)}</strong></a>
          <span class="cell-code">${escHtml(it.id)}</span>
          <div class="muted" style="font-size:11px">${escHtml(it.market_ref || "")}</div>
        </td>
        <td class="num mono">${it.price != null ? fmtNum(it.price, 3) : "—"}</td>
        <td class="num mono">${it.nav != null ? fmtNum(it.nav, 4) : "—"} <small class="muted">(${escHtml((it.nav_as_of || "").slice(5))})</small></td>
        <td class="num"><span class="muted">${escHtml(lagTxt)}</span></td>
        <td class="num mono ${premCls}"><strong>${premTxt}</strong></td>
        <td class="num mono">${pctTxt}</td>
        <td><span class="badge ${cls}">${escHtml(it.status_label || "—")}</span></td>
        <td class="num"><a class="ctrl-btn btn-xs" href="#/tab/radar?sym=${encodeURIComponent(it.id)}">观察位</a></td>
      </tr>`;
    })
    .join("");

  return `<div class="table-wrap">
    <table class="data-table compact-table">
      <thead>
        <tr>
          <th>跨境 QDII / 黄金 ETF</th>
          <th class="num">二级市场价</th>
          <th class="num">官方单位净值 (NAV)</th>
          <th class="num">净值滞后</th>
          <th class="num">实时折溢价</th>
          <th class="num">近1年溢价分位</th>
          <th>状态核验</th>
          <th class="num">雷达</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  </div>`;
}

/**
 * Pure SVG builder for Berkshire Hathaway Quarterly Cash + U.S. Treasury Bills ($B) & Cash/Assets %.
 */
export function buildBerkshireCashSvg(series) {
  const list = Array.isArray(series)
    ? series.filter((x) => x && (Number.isFinite(Number(x.equity_b)) || Number.isFinite(Number(x.total_cash_tbills_b))))
    : [];
  if (list.length < 2) {
    return `<div class="chart-empty">暂无伯克希尔季度资产负债表 XBRL 序列（SEC EDGAR 同步后显示）</div>`;
  }
  const hasEquity = list.some((x) => Number(x.equity_b) > 0);
  const W = 720;
  const H = 228;
  const padL = 54;
  const padR = 52;
  const padT = 26;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const vals = list.map((x) => Number(hasEquity ? x.equity_b : x.total_cash_tbills_b) || 0);
  const ratios = list.map((x) => {
    const r = hasEquity ? x.equity_assets_pct : x.cash_assets_pct;
    return Number.isFinite(Number(r)) ? Number(r) : null;
  });
  const maxVal = Math.max(...vals, 100) * 1.12;
  const validRatios = ratios.filter((v) => v != null);
  const maxR = validRatios.length ? Math.max(...validRatios, 25) * 1.15 : 40;
  const minR = validRatios.length ? Math.max(0, Math.min(...validRatios) * 0.85) : 0;

  const stepX = plotW / list.length;
  const barW = Math.max(8, Math.min(26, stepX * 0.58));
  const yVal = (v) => padT + plotH - (v / maxVal) * plotH;
  const yRat = (r) => padT + plotH - ((r - minR) / Math.max(1, maxR - minR)) * plotH;

  const grids = [0, 0.25, 0.5, 0.75, 1]
    .map((f) => {
      const y = padT + plotH * (1 - f);
      const lbl = `$${Math.round(maxVal * f)}B`;
      return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-dasharray="3,3" />
        <text x="${padL - 6}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="var(--text-sec)" font-size="10">${lbl}</text>`;
    })
    .join("");

  const bars = list
    .map((item, i) => {
      const cx = padL + stepX * (i + 0.5);
      const v = vals[i];
      const y = yVal(v);
      const bh = Math.max(2, padT + plotH - y);
      const isLast = i === list.length - 1;
      const showLbl = i === 0 || isLast || i % Math.max(1, Math.ceil(list.length / 6)) === 0;
      const tip = hasEquity
        ? `${item.date}: 股票组合 $${v.toFixed(1)}B (占总资产 ${item.equity_assets_pct ?? "—"}%) · 现金+固收 $${Number(item.total_cash_tbills_b || 0).toFixed(1)}B`
        : `${item.date}: 现金+固收 $${v.toFixed(1)}B`;
      return `<g>
        <rect x="${(cx - barW / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="3" fill="${isLast ? "var(--accent)" : "var(--s-2)"}" opacity="${isLast ? "0.95" : "0.70"}">
          <title>${escHtml(tip)}</title>
        </rect>
        ${showLbl ? `<text x="${cx.toFixed(1)}" y="${H - 12}" text-anchor="middle" fill="var(--text-sec)" font-size="9.5">${escHtml(String(item.date).slice(0, 7))}</text>` : ""}
      </g>`;
    })
    .join("");

  let linePath = "";
  const dots = [];
  list.forEach((item, i) => {
    const r = ratios[i];
    if (r == null) return;
    const cx = padL + stepX * (i + 0.5);
    const cy = yRat(r);
    linePath += `${linePath ? " L" : "M"}${cx.toFixed(1)},${cy.toFixed(1)}`;
    dots.push(`<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="2.8" fill="var(--st-ok)" />`);
  });

  const lastItem = list[list.length - 1];
  const rAxisLbls = validRatios.length
    ? `<text x="${W - padR + 6}" y="${padT + 4}" fill="var(--st-ok)" font-size="10">${maxR.toFixed(0)}%</text>
       <text x="${W - padR + 6}" y="${padT + plotH + 3}" fill="var(--st-ok)" font-size="10">${minR.toFixed(0)}%</text>`
    : "";

  const headerTxt = hasEquity
    ? `柱体：伯克希尔公开股票组合 ($B) · 最新 ${escHtml(lastItem.date)} = $${Number(lastItem.equity_b).toFixed(1)}B (占总资产 ${lastItem.equity_assets_pct ?? "—"}%) · 现金及等价物 $${Number(lastItem.cash_b || 0).toFixed(1)}B`
    : `柱体：现金+固收 ($B) · 最新 ${escHtml(lastItem.date)} = $${Number(lastItem.total_cash_tbills_b).toFixed(1)}B`;

  return `<svg class="v13-cash-svg simple-svg" viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="伯克希尔季度公开股票组合与总资产占比">
    ${grids}
    ${bars}
    ${linePath ? `<path d="${linePath}" fill="none" stroke="var(--st-ok)" stroke-width="2" />` : ""}
    ${dots.join("")}
    ${rAxisLbls}
    <text x="${padL}" y="15" fill="var(--text-sec)" font-size="11">${headerTxt}</text>
  </svg>`;
}

/**
 * Pure HTML builder for an institutional manager's Form 13F-HR top holdings & QoQ deltas.
 */
export function build13fHoldingsHtml(manager) {
  if (!manager) {
    return `<div class="chart-empty">暂无 SEC EDGAR Form 13F-HR 机构季度持仓记录</div>`;
  }
  const actCls = {
    NEW: "badge-ok",
    INCREASED: "badge-ok",
    REDUCED: "badge-warn",
    UNCHANGED: "badge-neutral",
  };
  const rows = (manager.top_holdings || [])
    .map((h, idx) => {
      const qoq = h.qoq_shares_pct != null ? fmtSigned(h.qoq_shares_pct, 1, "%") : h.action === "NEW" ? "新进仓" : "—";
      const optTag = h.put_call ? `<span class="v12-tag v12-tag-watch">${escHtml(h.put_call)}</span>` : "";
      return `<tr>
        <td class="num muted">${idx + 1}</td>
        <td><strong>${escHtml(h.issuer)}</strong> ${optTag}<div class="muted" style="font-size:11px">CUSIP ${escHtml(h.cusip)} · ${escHtml(h.title || "")}</div></td>
        <td class="num mono">$${fmtNum(h.value_b, 2)}B</td>
        <td class="num mono">${fmtNum(h.weight_pct, 2)}%</td>
        <td class="num mono">${fmtNum(h.shares, 0)}</td>
        <td><span class="badge ${actCls[h.action] || "badge-neutral"}">${escHtml(h.action_cn || h.action)}</span></td>
        <td class="num mono ${valClass(h.qoq_shares_pct)}">${escHtml(qoq)}</td>
      </tr>`;
    })
    .join("");

  return `
    <div class="v13-mgr-meta">
      <div>
        <strong>${escHtml(manager.name)}</strong>
        <span class="muted"> · ${escHtml(manager.manager || "")} · ${escHtml(manager.style || "")}</span>
      </div>
      <div class="v13-mgr-stats">
        <span>报告期 <strong>${escHtml(manager.report_date || "—")}</strong>（申报日 ${escHtml(manager.filing_date || "—")}）</span>
        <span>美股 13F 总市值 <strong>$${fmtNum(manager.total_value_b, 2)}B</strong>（共 ${manager.holdings_count || 0} 只）</span>
        ${manager.sec_url ? `<a class="ctrl-btn btn-xs" href="${escHtml(manager.sec_url)}" target="_blank" rel="noopener noreferrer">SEC 原始申报 &#8599;</a>` : ""}
      </div>
    </div>
    <div class="table-wrap">
      <table class="data-table compact-table">
        <thead>
          <tr>
            <th class="num">#</th>
            <th>持仓标的 (Issuer / CUSIP)</th>
            <th class="num">持仓市值</th>
            <th class="num">组合占比</th>
            <th class="num">股数 / 份数</th>
            <th>季度变动</th>
            <th class="num">环比股数变化</th>
          </tr>
        </thead>
        <tbody>${rows || '<tr><td colspan="7" class="muted" style="text-align:center">暂无明细</td></tr>'}</tbody>
      </table>
    </div>`;
}

export function initInstitutionsView({ getLatest } = {}) {
  const qdiiHost = document.getElementById("v13-qdii-body");
  const cashHost = document.getElementById("chart-v13-brk-cash");
  const tabsHost = document.getElementById("v13-13f-tabs");
  const tableHost = document.getElementById("v13-13f-body");
  const badge = document.getElementById("v13-13f-badge");

  let instData = null;
  let activeMgrId = "berkshire";
  let loaded = false;
  let loading = false;
  let loadSeq = 0;

  function renderQdii() {
    const latest = getLatest?.();
    if (qdiiHost) qdiiHost.innerHTML = buildQdiiPremiumHtml(latest?.qdii_monitor);
  }

  function render13f() {
    if (!instData) return;
    const managers = instData.managers || [];
    if (badge) {
      const cov = instData.coverage || {};
      badge.textContent = `SEC EDGAR ${cov.ok || managers.length}/${cov.total || 4} 家 · 报告期 ${instData.as_of || "—"}`;
      badge.className = `badge ${managers.length ? "badge-ok" : "badge-neutral"}`;
    }
    if (cashHost) {
      cashHost.innerHTML = buildBerkshireCashSvg(instData.berkshire_cash_series);
    }
    if (tabsHost && managers.length) {
      if (!managers.some((m) => m.id === activeMgrId)) activeMgrId = managers[0].id;
      tabsHost.innerHTML = managers
        .map(
          (m) =>
            `<button class="range-btn ${m.id === activeMgrId ? "active" : ""}" type="button" data-v13-mgr="${escHtml(m.id)}">${escHtml(m.name.split(" (")[0])}</button>`
        )
        .join("");
    }
    const active = managers.find((m) => m.id === activeMgrId) || managers[0] || null;
    if (tableHost) tableHost.innerHTML = build13fHoldingsHtml(active);
  }

  tabsHost?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-v13-mgr]");
    if (!btn) return;
    activeMgrId = btn.dataset.v13Mgr;
    render13f();
  });

  async function activate() {
    renderQdii();
    if (document.getElementById("panel-macro")?.dataset.section==="sec-v13-qdii") return;
    if (loading) return;
    if (loaded && instData) {
      render13f();
      return;
    }
    loading = true;
    const seq = ++loadSeq;
    if (cashHost) cashHost.innerHTML = '<div class="chart-empty" role="status">正在核对机构持仓与现金比例…</div>';
    if (tabsHost) tabsHost.replaceChildren();
    if (tableHost) tableHost.replaceChildren();
    if (badge) {
      badge.className = "badge badge-neutral";
      badge.textContent = "核对中";
    }
    try {
      const data = await loadInstitutionsData().catch(() => null);
      if (seq !== loadSeq) return;
      if (!data) {
        if (badge) badge.textContent = "资料待核";
        const host = cashHost || tableHost;
        if (host) {
          host.innerHTML = '<div class="chart-empty" role="status">未取得同一批次的机构持仓。<button type="button" class="ctrl-btn" data-retry-institutions>重新加载</button><small>若仍无结果，请刷新整页以同步数据。</small></div>';
          host.querySelector("[data-retry-institutions]").onclick = activate;
        }
        return;
      }
      loaded = true;
      instData = data;
      render13f();
    } finally {
      if (seq === loadSeq) loading = false;
    }
  }

  return {
    activate,
    reset() {
      loadSeq += 1;
      loading = false;
      loaded = false;
      instData = null;
    },
    redrawTheme() {
      renderQdii();
      if (instData) render13f();
    },
  };
}
