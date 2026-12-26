/**
 * Global Flow Radar V7.0 — 3D Resonance Matrix, Official CFTC COT Positioning
 * & Interactive Macro Regime Phase Portrait ("Time Machine").
 * Zero external CDN; pure SVG + hover tooltips; exported HTML/SVG builders for Node unit testing.
 */

import { loadPositioningData } from "../data.js";
import { badgeHtml, escHtml, fmtNum, fmtSigned, isValidNum, valClass } from "../format.js";
import { attachSimpleHover, computeNiceTicks, hideTooltip, showTooltip } from "../chartUtils.js";
import { exportContainerSvgToPng, exportCsv } from "../exporter.js";
import { buildMacroChartSvg } from "./macroView.js";
import { cssColor } from "../services/wealthContext.js";

function fmtContracts(v) {
  if (!isValidNum(v)) return "—";
  const n = Number(v);
  const abs = Math.abs(n);
  const sign = n > 0 ? "+" : n < 0 ? "−" : "";
  if (abs >= 1e6) return `${sign}${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${sign}${(abs / 1e3).toFixed(1)}K`;
  return `${sign}${Math.round(abs)}`;
}

// ============================================================================
// PURE HTML & SVG BUILDERS (Exported for Node unit tests)
// ============================================================================

export function buildResonanceHtml(resonance) {
  const list = Array.isArray(resonance) ? resonance : [];
  if (!list.length) return `<div class="chart-empty" style="grid-column:1/-1">三维资金共振数据暂缺</div>`;
  return list
    .map(
      (it) => `
      <div class="res-card">
        <div class="res-top">
          <span class="res-dim">${escHtml(it.dim)}</span>
          ${badgeHtml(it.state, it.level)}
        </div>
        <div class="res-val">${escHtml(it.metric)}</div>
        <div class="muted res-sub">${escHtml(it.source || "")} · ${escHtml(it.as_of || "—")}</div>
      </div>`
    )
    .join("");
}

export function buildCotCardsHtml(cot, activeId) {
  const contracts = cot?.contracts || [];
  if (!contracts.length) {
    return `<div class="chart-empty" style="grid-column:1/-1">CFTC 官方期货持仓报告暂缺</div>`;
  }
  return contracts
    .map((c) => {
      const lt = c.latest || {};
      const pct = Math.max(0, Math.min(100, Number(lt.percentile_3y ?? 50)));
      const activeCls = c.id === activeId ? "active" : "";
      return `
        <button type="button" class="cot-card ${activeCls}" data-cot-id="${escHtml(c.id)}" aria-pressed="${c.id === activeId}">
          <div class="cot-card-top">
            <div>
              <strong>${escHtml(c.name)}</strong>
              <span class="cell-code">${escHtml(c.exchange)} · ${escHtml(c.report_type)}</span>
            </div>
            ${badgeHtml(lt.zone_label, lt.zone_level)}
          </div>
          <div class="cot-card-mid">
            <span class="cot-net ${valClass(lt.primary_net)}">${escHtml(fmtContracts(lt.primary_net))}</span>
            <span class="cot-oi">${fmtSigned(lt.net_oi_pct, 1, "% OI")}</span>
          </div>
          <div class="mini-spectrum"><span class="mini-spectrum-pin" style="left:${pct.toFixed(1)}%"></span></div>
          <div class="cot-card-foot muted">
            <span>${escHtml(c.primary_label)} · 3年分位 ${isValidNum(lt.percentile_3y) ? `${Number(lt.percentile_3y).toFixed(0)}%` : "—"}</span>
            <span>周变动 ${escHtml(fmtContracts(lt.chg_1w))}</span>
          </div>
        </button>`;
    })
    .join("");
}

export function buildRegimePhaseSvg(regime) {
  const traj = regime?.trajectory || [];
  if (traj.length < 3) {
    return { html: `<div class="chart-empty">暂无足够宏观历史点位绘制四象限轨迹</div>`, points: [] };
  }

  const W = 560;
  const H = 340;
  const pad = { top: 28, right: 24, bottom: 42, left: 54 };
  const cw = W - pad.left - pad.right;
  const ch = H - pad.top - pad.bottom;

  const xs = traj.map((p) => Number(p.x)).concat([regime.x_anchor]);
  const ys = traj.map((p) => Number(p.y)).concat([regime.y_anchor]);
  const xTicks = computeNiceTicks(Math.min(...xs), Math.max(...xs), 5);
  const yTicks = computeNiceTicks(Math.min(...ys), Math.max(...ys), 5);

  const xOf = (v) => pad.left + ((v - xTicks.min) / Math.max(1e-6, xTicks.max - xTicks.min)) * cw;
  const yOf = (v) => pad.top + ch - ((v - yTicks.min) / Math.max(1e-6, yTicks.max - yTicks.min)) * ch;

  const ax = xOf(regime.x_anchor);
  const ay = yOf(regime.y_anchor);

  const gridColor = cssColor("--grid", "rgba(132,142,156,0.16)");
  const textColor = cssColor("--text-sec", "#848E9C");
  const dotStroke = cssColor("--panel", "#10151E");
  const cGold = cssColor("--s-1", "#CFAF70");
  const cBlue = cssColor("--s-2", "#5D9CEC");
  const cRed = cssColor("--s-3", "#E05A6A");
  const cGreen = cssColor("--s-4", "#24B38A");

  const qById = Object.fromEntries((regime.quadrants || []).map((q) => [q.id, q]));

  // Softly shaded quadrant backgrounds
  const quadsBg = `
    <rect x="${ax.toFixed(1)}" y="${pad.top}" width="${Math.max(0, W - pad.right - ax).toFixed(1)}" height="${Math.max(0, ay - pad.top).toFixed(1)}" fill="${cRed}" opacity="0.06" />
    <rect x="${pad.left}" y="${pad.top}" width="${Math.max(0, ax - pad.left).toFixed(1)}" height="${Math.max(0, ay - pad.top).toFixed(1)}" fill="${cGold}" opacity="0.06" />
    <rect x="${pad.left}" y="${ay.toFixed(1)}" width="${Math.max(0, ax - pad.left).toFixed(1)}" height="${Math.max(0, pad.top + ch - ay).toFixed(1)}" fill="${cBlue}" opacity="0.06" />
    <rect x="${ax.toFixed(1)}" y="${ay.toFixed(1)}" width="${Math.max(0, W - pad.right - ax).toFixed(1)}" height="${Math.max(0, pad.top + ch - ay).toFixed(1)}" fill="${cGreen}" opacity="0.06" />
  `;

  const xGrid = xTicks.ticks
    .map((v) => {
      const x = xOf(v);
      return `<line x1="${x.toFixed(1)}" y1="${pad.top}" x2="${x.toFixed(1)}" y2="${pad.top + ch}" stroke="${gridColor}" />
              <text x="${x.toFixed(1)}" y="${pad.top + ch + 15}" text-anchor="middle" fill="${textColor}" font-size="10">${v.toFixed(1)}</text>`;
    })
    .join("");
  const yGrid = yTicks.ticks
    .map((v) => {
      const y = yOf(v);
      return `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="${gridColor}" />
              <text x="${pad.left - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="${textColor}" font-size="10">${v.toFixed(1)}</text>`;
    })
    .join("");

  const anchorLines = `
    <line x1="${ax.toFixed(1)}" y1="${pad.top}" x2="${ax.toFixed(1)}" y2="${pad.top + ch}" stroke="${textColor}" stroke-dasharray="5 3" opacity="0.7" />
    <line x1="${pad.left}" y1="${ay.toFixed(1)}" x2="${W - pad.right}" y2="${ay.toFixed(1)}" stroke="${textColor}" stroke-dasharray="5 3" opacity="0.7" />
  `;

  const quadLabels = `
    <text x="${W - pad.right - 6}" y="${pad.top + 14}" text-anchor="end" fill="${cRed}" font-size="10.5" font-weight="600">Q1 ${escHtml(qById.Q1?.short || "")}</text>
    <text x="${pad.left + 6}" y="${pad.top + 14}" text-anchor="start" fill="${cGold}" font-size="10.5" font-weight="600">Q2 ${escHtml(qById.Q2?.short || "")}</text>
    <text x="${pad.left + 6}" y="${pad.top + ch - 8}" text-anchor="start" fill="${cBlue}" font-size="10.5" font-weight="600">Q3 ${escHtml(qById.Q3?.short || "")}</text>
    <text x="${W - pad.right - 6}" y="${pad.top + ch - 8}" text-anchor="end" fill="${cGreen}" font-size="10.5" font-weight="600">Q4 ${escHtml(qById.Q4?.short || "")}</text>
  `;

  const pts = traj.map((p, idx) => ({
    ...p,
    px: xOf(p.x),
    py: yOf(p.y),
    idx,
  }));

  // Draw chronological segments with increasing opacity towards present
  const segs = [];
  for (let i = 1; i < pts.length; i++) {
    const prog = i / (pts.length - 1);
    const op = (0.22 + prog * 0.72).toFixed(2);
    const sw = (1.1 + prog * 1.4).toFixed(2);
    const col = prog > 0.75 ? cGold : cBlue;
    segs.push(
      `<line x1="${pts[i - 1].px.toFixed(1)}" y1="${pts[i - 1].py.toFixed(1)}" x2="${pts[i].px.toFixed(1)}" y2="${pts[i].py.toFixed(1)}" stroke="${col}" stroke-width="${sw}" opacity="${op}" />`
    );
  }

  // Year start labels + interactive dots
  const seenYears = new Set();
  const dots = pts
    .map((p, i) => {
      const isLast = i === pts.length - 1;
      const yr = p.month.slice(0, 4);
      let lbl = "";
      if (!seenYears.has(yr)) {
        seenYears.add(yr);
        lbl = `<text x="${(p.px + 5).toFixed(1)}" y="${(p.py - 5).toFixed(1)}" fill="${textColor}" font-size="9.5" font-weight="600">${escHtml(yr)}</text>`;
      }
      if (isLast) {
        return `
          <circle cx="${p.px.toFixed(1)}" cy="${p.py.toFixed(1)}" r="9" fill="${cGold}" opacity="0.22" />
          <circle class="phase-dot" data-pidx="${i}" cx="${p.px.toFixed(1)}" cy="${p.py.toFixed(1)}" r="4.8" fill="${cGold}" stroke="${dotStroke}" stroke-width="1.5" />
          <text x="${(p.px - 6).toFixed(1)}" y="${(p.py - 10).toFixed(1)}" text-anchor="end" fill="${cGold}" font-size="10.5" font-weight="700">当前 ${escHtml(p.month)}</text>`;
      }
      const r = i > pts.length - 12 ? 3.0 : 2.2;
      const fill = i > pts.length - 12 ? cGold : cBlue;
      return `${lbl}<circle class="phase-dot" data-pidx="${i}" cx="${p.px.toFixed(1)}" cy="${p.py.toFixed(1)}" r="${r}" fill="${fill}" opacity="${(0.35 + (i / pts.length) * 0.6).toFixed(2)}" />`;
    })
    .join("");

  const axisTitles = `
    <text x="${(pad.left + cw / 2).toFixed(1)}" y="${H - 7}" text-anchor="middle" fill="${textColor}" font-size="10.5">${escHtml(regime.x_label)}（虚线锚点 ${regime.x_anchor}）</text>
    <text x="14" y="${(pad.top + ch / 2).toFixed(1)}" text-anchor="middle" fill="${textColor}" font-size="10.5" transform="rotate(-90 14 ${(pad.top + ch / 2).toFixed(1)})">${escHtml(regime.y_label)}</text>
  `;

  const html = `
    <svg class="regime-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escHtml(regime.title)}">
      ${quadsBg}
      ${xGrid}
      ${yGrid}
      ${anchorLines}
      ${quadLabels}
      ${segs.join("")}
      ${dots}
      ${axisTitles}
    </svg>`;
  return { html, points: pts };
}

export function buildRegimeTableHtml(regime, activeQuadId) {
  const quads = regime?.quadrants || [];
  const chosen = quads.find((q) => q.id === activeQuadId) || quads[0];
  if (!chosen) return `<div class="chart-empty">暂无历史象限统计</div>`;
  const rows = (chosen.assets || [])
    .map(
      (a) => `
      <tr>
        <td><a class="regime-asset-link" href="#/symbol/${encodeURIComponent(a.id)}">${escHtml(a.label)}</a></td>
        <td class="num">${escHtml(String(a.months))} 月</td>
        <td class="num ${valClass(a.ann_ret_pct)}"><strong>${isValidNum(a.ann_ret_pct) ? fmtSigned(a.ann_ret_pct, 1, "%") : "—"}</strong></td>
        <td class="num ${valClass(a.cum_ret_pct)}">${isValidNum(a.cum_ret_pct) ? fmtSigned(a.cum_ret_pct, 1, "%") : "—"}</td>
        <td class="num">${isValidNum(a.win_rate_pct) ? `${Number(a.win_rate_pct).toFixed(0)}%` : "—"}</td>
      </tr>`
    )
    .join("");

  return `
    <div class="regime-quad-head">
      <div>
        <strong>${escHtml(chosen.id)} · ${escHtml(chosen.name)}</strong>
        <div class="muted">${escHtml(chosen.desc)} · 近 5 年共出现 <b>${chosen.months}</b> 个月（${escHtml(chosen.sample_range)}）</div>
      </div>
    </div>
    <div class="table-scroll">
      <table class="market-table regime-table">
        <thead>
          <tr>
            <th>代表资产</th>
            <th class="num">样本月</th>
            <th class="num">折年均值</th>
            <th class="num">象限累计</th>
            <th class="num">正收益月占比</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
}

// ============================================================================
// CONTROLLER INITIALIZATION
// ============================================================================

export function initRegimeCotView() {
  const ui = {
    data: null,
    loaded: false,
    loading: false,
    activeCotId: "GOLD",
    cotRange: "3Y",
    regimeMarket: "us",
    activeQuad: null,
  };

  function renderCotChart() {
    const el = document.getElementById("chart-v7-cot");
    const foot = document.getElementById("foot-v7-cot");
    const contracts = ui.data?.cot?.contracts || [];
    const chosen = contracts.find((c) => c.id === ui.activeCotId) || contracts[0];
    if (!el || !chosen) return;
    ui.activeCotId = chosen.id;

    const rows = ui.cotRange === "1Y" ? chosen.rows.slice(-53) : ui.cotRange === "3Y" ? chosen.rows.slice(-156) : chosen.rows;
    const dates = rows.map((r) => r[0]);
    const pNet = rows.map((r) => r[1]);
    const sNet = rows.map((r) => r[2]);
    const oi = rows.map((r) => r[3]);
    const oiPct = rows.map((r) => r[4]);

    const cGold = cssColor("--s-1", "#CFAF70");
    const cBlue = cssColor("--s-2", "#5D9CEC");
    const cRed = cssColor("--s-3", "#E05A6A");
    const cGreen = cssColor("--s-4", "#24B38A");

    const { html, xPos } = buildMacroChartSvg({
      W: 880,
      H: 255,
      dates,
      bars: { label: chosen.primary_label, values: pNet, posColor: cRed, negColor: cGreen, axis: "left", opacity: 0.42 },
      leftSeries: [
        { label: chosen.primary_label, values: pNet, color: cGold, width: 2.0 },
        { label: chosen.secondary_label, values: sNet, color: cBlue, dashed: true, width: 1.6 },
      ],
      rightSeries: [{ label: "净持仓/OI(%)", values: oiPct, color: cRed, width: 1.5 }],
      leftFmt: (v) => fmtContracts(v),
      rightFmt: (v) => `${v.toFixed(0)}%`,
      zeroLine: true,
      ariaLabel: `${chosen.name} CFTC 机构净持仓走势`,
    });
    el.innerHTML = html;
    if (xPos.length) {
      attachSimpleHover(el, xPos, (i) => `
        <div class="tt-date">${escHtml(dates[i])} · ${escHtml(chosen.name)}</div>
        <div class="tt-row"><span style="color:${cGold}">${escHtml(chosen.primary_label)}</span><strong>${escHtml(fmtContracts(pNet[i]))} 手 (${fmtSigned(oiPct[i], 2, "% OI")})</strong></div>
        <div class="tt-row"><span style="color:${cBlue}">${escHtml(chosen.secondary_label)}</span><span>${escHtml(fmtContracts(sNet[i]))} 手</span></div>
        <div class="tt-row"><span>总持仓量 Open Interest</span><span>${fmtNum(oi[i], 0)} 手</span></div>`);
    }

    if (foot) {
      const lt = chosen.latest || {};
      foot.innerHTML = `${escHtml(chosen.name)}（CFTC ${escHtml(chosen.code)} · ${escHtml(chosen.report_type)}）· 截至 ${escHtml(chosen.as_of)} · 4周净变动 ${escHtml(fmtContracts(lt.chg_4w))} 手 · <a href="${escHtml(ui.data.cot.verify_url || "https://www.cftc.gov/")}" target="_blank" rel="noopener noreferrer">CFTC 官网核验 &#8599;</a>`;
    }
  }

  function renderCotSection() {
    const grid = document.getElementById("v7-cot-grid");
    const badge = document.getElementById("v7-cot-badge");
    const cot = ui.data?.cot;
    if (!grid || !cot) return;
    if (!cot.contracts?.some((c) => c.id === ui.activeCotId) && cot.contracts?.[0]) {
      ui.activeCotId = cot.contracts[0].id;
    }
    grid.innerHTML = buildCotCardsHtml(cot, ui.activeCotId);
    grid.querySelectorAll("[data-cot-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.activeCotId = btn.dataset.cotId;
        renderCotSection();
      });
    });
    if (badge) {
      const cov = cot.coverage || {};
      const lvl = cot.status === "ok" ? "ok" : cot.status === "missing" ? "err" : "warn";
      badge.className = `badge badge-${lvl}`;
      badge.textContent = `CFTC 周频 ${cov.ok || 0}/${cov.total || 0} 合约 · 截至 ${cot.as_of || "—"}`;
    }
    renderCotChart();
  }

  function renderRegimeSection() {
    const regime = ui.data?.regimes?.[ui.regimeMarket];
    const chartEl = document.getElementById("chart-v7-regime");
    const tabsEl = document.getElementById("v7-regime-quad-tabs");
    const tableEl = document.getElementById("v7-regime-table");
    const curBadge = document.getElementById("v7-regime-current");
    if (!regime || !chartEl) return;

    if (!ui.activeQuad || !regime.quadrants?.some((q) => q.id === ui.activeQuad)) {
      ui.activeQuad = regime.current?.q || "Q1";
    }
    if (curBadge && regime.current) {
      curBadge.textContent = `当前位置 (${regime.current.month})：${regime.current.q} ${regime.current.short}`;
    }

    const { html, points } = buildRegimePhaseSvg(regime);
    chartEl.innerHTML = html;
    chartEl.querySelectorAll(".phase-dot").forEach((dot) => {
      const idx = Number(dot.dataset.pidx);
      const p = points[idx];
      if (!p) return;
      const show = (evt) => {
        const qInfo = (regime.quadrants || []).find((q) => q.id === p.q);
        showTooltip(evt, `
          <div class="tt-date">${escHtml(p.month)} · ${escHtml(p.q)} ${escHtml(qInfo?.short || "")}</div>
          <div class="tt-row"><span>${escHtml(regime.x_label)}</span><strong>${fmtNum(p.x, 2)}</strong></div>
          <div class="tt-row"><span>${escHtml(regime.y_label)}</span><strong>${fmtNum(p.y, 2)}</strong></div>`);
      };
      dot.addEventListener("mouseenter", show);
      dot.addEventListener("mousemove", show);
      dot.addEventListener("mouseleave", hideTooltip);
      dot.addEventListener("click", () => {
        ui.activeQuad = p.q;
        renderRegimeSection();
      });
    });

    if (tabsEl) {
      tabsEl.innerHTML = (regime.quadrants || [])
        .map(
          (q) => `<button type="button" class="chip ${q.id === ui.activeQuad ? "active" : ""}" data-rq="${escHtml(q.id)}">${escHtml(q.id)} ${escHtml(q.short)} (${q.months}月)</button>`
        )
        .join("");
      tabsEl.querySelectorAll("[data-rq]").forEach((btn) => {
        btn.addEventListener("click", () => {
          ui.activeQuad = btn.dataset.rq;
          renderRegimeSection();
        });
      });
    }
    if (tableEl) {
      tableEl.innerHTML = buildRegimeTableHtml(regime, ui.activeQuad);
    }
  }

  function renderAll() {
    if (!ui.data) return;
    const resEl = document.getElementById("v7-resonance-grid");
    if (resEl) resEl.innerHTML = buildResonanceHtml(ui.data.resonance);
    renderCotSection();
    renderRegimeSection();
  }

  function bindControls() {
    document.querySelectorAll("[data-cot-range]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.cotRange = btn.dataset.cotRange;
        document.querySelectorAll("[data-cot-range]").forEach((b) => b.classList.toggle("active", b === btn));
        renderCotChart();
      });
    });
    document.querySelectorAll("[data-regime-mkt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.regimeMarket = btn.dataset.regimeMkt;
        ui.activeQuad = null;
        document.querySelectorAll("[data-regime-mkt]").forEach((b) => b.classList.toggle("active", b === btn));
        renderRegimeSection();
      });
    });
    document.getElementById("btn-export-cot-csv")?.addEventListener("click", () => {
      const chosen = (ui.data?.cot?.contracts || []).find((c) => c.id === ui.activeCotId);
      if (!chosen?.rows?.length) return;
      exportCsv(
        `cftc-cot-${chosen.id.toLowerCase()}.csv`,
        ["日期", chosen.primary_label, chosen.secondary_label, "总持仓量(OI)", "净持仓占OI(%)"],
        chosen.rows.map((r) => [r[0], r[1], r[2], r[3], r[4]])
      );
    });
    document.getElementById("btn-export-cot-png")?.addEventListener("click", () => {
      exportContainerSvgToPng(document.getElementById("chart-v7-cot"), `cftc-cot-${(ui.activeCotId || "gold").toLowerCase()}.png`);
    });
  }

  bindControls();

  let loadSeq = 0;

  async function activate(force = false) {
    if (ui.loading) return;
    if (ui.loaded && !force) {
      renderAll();
      return;
    }
    ui.loading = true;
    const seq = ++loadSeq;
    try {
      const data = await loadPositioningData();
      if (seq !== loadSeq) return;
      if (data) {
        ui.data = data;
        ui.loaded = true;
        renderAll();
      }
    } finally {
      if (seq === loadSeq) ui.loading = false;
    }
  }

  function reset() {
    loadSeq += 1;
    ui.loading = false;
    ui.loaded = false;
    ui.data = null;
  }

  function redrawTheme() {
    if (ui.loaded && ui.data) renderAll();
  }

  return { activate, reset, redrawTheme };
}
