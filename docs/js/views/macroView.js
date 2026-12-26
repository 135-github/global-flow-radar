/**
 * Global Flow Radar V6.0 — Macro Liquidity Plumbing View (#/tab/macro)
 * Zero-CDN native interactive SVG charts for:
 *   1. US Dollar Net Liquidity (NY Fed SOMA - Treasury TGA - NY Fed ON RRP) vs SPY / GLD
 *   2. US 10Y TIPS Real Yield & Breakeven Inflation (US Treasury Official Curves)
 *   3. US Funding Stress (SOFR - EFFR), HY Credit Appetite (HYG/IEF) & Japan Carry (USD/JPY + 20D Vol)
 *   4. China Monetary Transmission (M1/M2 & Scissors, LPR 1Y/5Y, CPI/PPI/PMI, SHIBOR & Margin Balance)
 *   5. China Official Gold & FX Reserves (SAFE Monthly Valuation & Reserve Share)
 */

import { loadMacroData, loadSymbolHistory } from "../data.js";
import { badgeHtml, escHtml, fmtAbsTime, fmtNum, fmtSigned, isValidNum, sourceDotClass, sourceStatus } from "../format.js";
import { attachSimpleHover, buildGapPath, computeNiceTicks, selectNaturalDateLabels } from "../chartUtils.js";
import { exportContainerSvgToPng, exportCsv } from "../exporter.js";
import { cssColor } from "../services/wealthContext.js";

function sliceByYears(rows, rangeKey) {
  if (!Array.isArray(rows) || !rows.length || rangeKey === "ALL") return rows || [];
  const years = rangeKey === "1Y" ? 1 : rangeKey === "3Y" ? 3 : 5;
  const lastDate = rows[rows.length - 1]?.[0];
  if (!lastDate) return rows;
  const cutoffMs = Date.parse(lastDate) - years * 365.25 * 86400000;
  const filtered = rows.filter((r) => Date.parse(r[0]) >= cutoffMs);
  return filtered.length >= 4 ? filtered : rows;
}

function alignPriceSeries(targetDates, bars) {
  if (!Array.isArray(bars) || !bars.length) return targetDates.map(() => null);
  const byDate = new Map();
  const sortedDates = [];
  for (const b of bars) {
    if (b && b[0] && isValidNum(b[4])) {
      byDate.set(b[0], Number(b[4]));
      sortedDates.push(b[0]);
    }
  }
  sortedDates.sort();
  return targetDates.map((d) => {
    if (byDate.has(d)) return byDate.get(d);
    const tMs = Date.parse(d);
    let lo = 0;
    let hi = sortedDates.length - 1;
    let best = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (sortedDates[mid] <= d) { best = mid; lo = mid + 1; }
      else hi = mid - 1;
    }
    if (best < 0) return null;
    const lagDays = (tMs - Date.parse(sortedDates[best])) / 86400000;
    return lagDays <= 7 ? byDate.get(sortedDates[best]) : null;
  });
}

// ============================================================================
// PURE HTML / SVG RENDERERS (Exported for Node unit testing)
// ============================================================================

export function buildMacroKpisHtml(macro) {
  const kpis = macro?.kpis || [];
  if (!kpis.length) {
    return `<div class="chart-empty" style="grid-column:1/-1">宏观流动性核心指标暂缺，等待下一次官方数据采集。</div>`;
  }
  const sources = new Map((macro.sources || []).map(s => [s.id, s]));
  const companions = { jp_carry: "us_credit_ratio", cn_money_supply: "cn_lpr" };
  return kpis.map(k => {
    const source = sources.get(k.id);
    const extra = sources.get(companions[k.id]);
    const missing = source?.status === "missing";
    const stale = source?.status === "stale";
    const warning = missing ? "数据暂缺" : stale
      ? (source.note?.includes("保留") ? "沿用上次" : "数据滞后")
      : ["stale", "missing"].includes(extra?.status) ? "附加指标待更新" : "";
    return `
      <article class="kpi-card macro-kpi-card">
        <div class="kpi-top">
          <span class="kpi-title">${escHtml(k.title)}</span>
          <div class="macro-kpi-badges">
            <span class="freq-pill">${escHtml(k.frequency_label || "—")}</span>
            ${missing ? "" : badgeHtml(k.badge, k.level)}
          </div>
        </div>
        <div class="kpi-val">${missing ? "—" : escHtml(k.value)}</div>
        ${warning ? badgeHtml(warning, missing ? "err" : "warn", (missing || stale ? source : extra)?.note) : ""}
        ${stale && source.note ? `<div class="kpi-detail">${escHtml(source.note)}</div>` : ""}
        <div class="kpi-sub">${missing ? "" : escHtml(k.sub || "")}</div>
        <div class="kpi-detail">${escHtml(k.authority || "")} · 截至 ${escHtml(k.as_of || "—")}</div>
      </article>`;
  }).join("");
}

export function buildMacroSourcesHtml(macro) {
  const list = macro?.sources || [];
  if (!list.length) return `<div class="chart-empty">暂无宏观数据源核验记录</div>`;
  return list
    .map((s) => {
      const lvl = s.status === "ok" ? "ok" : s.status === "missing" ? "err" : "warn";
      return `
        <div class="source-item macro-source-item">
          <div>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              <span class="status-dot ${sourceDotClass(s.status)}"></span>
              <strong>${escHtml(s.name)}</strong>
              <span class="freq-pill">${escHtml(s.frequency_label || "—")}</span>
            </div>
            <div class="muted">${escHtml(s.authority || "")}${s.note ? ` · ${escHtml(s.note)}` : ""}</div>
            <div class="muted">最新观测日：${escHtml(s.as_of || "—")}</div>
          </div>
          <div class="macro-source-right">
            ${badgeHtml(sourceStatus(s.status), lvl)}
            ${s.url ? `<a class="ext-link-btn ext-link-auth" href="${escHtml(s.url)}" target="_blank" rel="noopener noreferrer">官网核验 &#8599;</a>` : ""}
          </div>
        </div>`;
    })
    .join("");
}

/**
 * Render a clean dual-axis or multi-line SVG chart (with optional bar histogram + hover crosshair).
 */
export function buildMacroChartSvg(cfg) {
  const {
    W = 600,
    H = 260,
    dates = [],
    leftSeries = [],  // [{ label, values, color, dashed, area, fmt }]
    rightSeries = [], // optional [{ label, values, color, dashed, fmt }]
    bars = null,      // optional { label, values, posColor, negColor, axis: "left"|"right", fmt }
    leftFmt = (v) => fmtNum(v, 2),
    rightFmt = (v) => fmtNum(v, 2),
    zeroLine = false,
    refLine = null,   // optional { value, label, axis }
    ariaLabel = "宏观流动性图表",
  } = cfg;

  if (!dates.length || dates.length < 2) {
    return { html: `<div class="chart-empty">暂无足够历史观测点</div>`, xPos: [] };
  }

  const hasRight = rightSeries.some((s) => (s.values || []).some(isValidNum)) || (bars?.axis === "right" && (bars.values || []).some(isValidNum));
  const pad = { top: 28, right: hasRight ? 54 : 18, bottom: 28, left: 54 };
  const cw = W - pad.left - pad.right;
  const ch = H - pad.top - pad.bottom;

  const gridColor = cssColor("--grid", "rgba(132,142,156,0.14)");
  const textColor = cssColor("--text-sec", "#848E9C");

  const leftVals = [];
  for (const s of leftSeries) for (const v of s.values || []) if (isValidNum(v)) leftVals.push(Number(v));
  if (bars && bars.axis !== "right") for (const v of bars.values || []) if (isValidNum(v)) leftVals.push(Number(v));
  if (zeroLine && leftVals.length) leftVals.push(0);
  if (refLine && refLine.axis !== "right") leftVals.push(refLine.value);
  if (!leftVals.length) {
    return { html: `<div class="chart-empty">当前区间暂无有效观测数据</div>`, xPos: [] };
  }

  const lTicks = computeNiceTicks(Math.min(...leftVals), Math.max(...leftVals), 5);
  const yL = (v) => pad.top + ch - ((v - lTicks.min) / Math.max(1e-6, lTicks.max - lTicks.min)) * ch;

  let rTicks = null;
  let yR = yL;
  if (hasRight) {
    const rightVals = [];
    for (const s of rightSeries) for (const v of s.values || []) if (isValidNum(v)) rightVals.push(Number(v));
    if (bars && bars.axis === "right") for (const v of bars.values || []) if (isValidNum(v)) rightVals.push(Number(v));
    if (refLine && refLine.axis === "right") rightVals.push(refLine.value);
    if (rightVals.length) {
      rTicks = computeNiceTicks(Math.min(...rightVals), Math.max(...rightVals), 5);
      yR = (v) => pad.top + ch - ((v - rTicks.min) / Math.max(1e-6, rTicks.max - rTicks.min)) * ch;
    }
  }

  const xPos = dates.map((_, i) => pad.left + (i / (dates.length - 1)) * cw);

  const lGrid = lTicks.ticks
    .map((v) => {
      const y = yL(v);
      return `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="${gridColor}" />
              <text x="${pad.left - 7}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="${textColor}" font-size="10">${escHtml(leftFmt(v))}</text>`;
    })
    .join("");

  const rGrid = rTicks
    ? rTicks.ticks
        .map((v) => `<text x="${W - pad.right + 7}" y="${(yR(v) + 3.5).toFixed(1)}" text-anchor="start" fill="${textColor}" font-size="10">${escHtml(rightFmt(v))}</text>`)
        .join("")
    : "";

  let extraLines = "";
  if (zeroLine && lTicks.min < 0 && lTicks.max > 0) {
    const zy = yL(0).toFixed(1);
    extraLines += `<line x1="${pad.left}" y1="${zy}" x2="${W - pad.right}" y2="${zy}" stroke="${textColor}" stroke-dasharray="4 3" opacity="0.5" />`;
  }
  if (refLine) {
    const fn = refLine.axis === "right" ? yR : yL;
    const ry = fn(refLine.value);
    if (ry >= pad.top && ry <= pad.top + ch) {
      extraLines += `<line x1="${pad.left}" y1="${ry.toFixed(1)}" x2="${W - pad.right}" y2="${ry.toFixed(1)}" stroke="${textColor}" stroke-dasharray="4 3" opacity="0.55" />`;
      if (refLine.label) {
        extraLines += `<text x="${W - pad.right - 4}" y="${(ry - 4).toFixed(1)}" text-anchor="end" fill="${textColor}" font-size="9.5">${escHtml(refLine.label)}</text>`;
      }
    }
  }

  let barsSvg = "";
  if (bars && Array.isArray(bars.values)) {
    const fn = bars.axis === "right" ? yR : yL;
    const ticks = bars.axis === "right" && rTicks ? rTicks : lTicks;
    const baseVal = ticks.min < 0 && ticks.max > 0 ? 0 : ticks.min;
    const y0 = fn(baseVal);
    const bw = Math.max(1.5, Math.min(12, (cw / dates.length) * 0.62));
    barsSvg = bars.values
      .map((v, i) => {
        if (!isValidNum(v)) return "";
        const n = Number(v);
        const yv = fn(n);
        const top = Math.min(y0, yv);
        const h = Math.max(1, Math.abs(yv - y0));
        const fill = n >= 0 ? (bars.posColor || "#CFAF70") : (bars.negColor || "#5D9CEC");
        return `<rect x="${(xPos[i] - bw / 2).toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" fill="${fill}" opacity="${bars.opacity ?? 0.38}" />`;
      })
      .join("");
  }

  const drawSeries = (seriesList, yFn) =>
    seriesList
      .map((s) => {
        const pts = (s.values || []).map((v, i) => (isValidNum(v) ? [xPos[i], yFn(Number(v))] : null));
        const dPath = buildGapPath(pts, 0);
        if (!dPath) return "";
        let areaSvg = "";
        if (s.area) {
          const validPts = pts.filter(Boolean);
          if (validPts.length >= 2) {
            const base = (pad.top + ch).toFixed(1);
            const aPath = `${dPath} L ${validPts[validPts.length - 1][0].toFixed(1)} ${base} L ${validPts[0][0].toFixed(1)} ${base} Z`;
            areaSvg = `<path d="${aPath}" fill="${s.color}" opacity="0.10" />`;
          }
        }
        const dash = s.dashed ? 'stroke-dasharray="5 3"' : "";
        return `${areaSvg}<path d="${dPath}" fill="none" stroke="${s.color}" stroke-width="${s.width || 2}" ${dash} />`;
      })
      .join("");

  const legendItems = [
    ...(bars ? [{ label: bars.label, color: bars.posColor || "#CFAF70", isBar: true }] : []),
    ...leftSeries.map((s) => ({ label: s.label, color: s.color, dashed: s.dashed })),
    ...rightSeries.map((s) => ({ label: `${s.label}(右)`, color: s.color, dashed: s.dashed })),
  ];
  let lx = pad.left;
  const legendSvg = legendItems
    .map((it) => {
      const icon = it.isBar
        ? `<rect x="${lx}" y="6" width="9" height="8" rx="1" fill="${it.color}" opacity="0.7" />`
        : `<line x1="${lx}" y1="10" x2="${lx + 11}" y2="10" stroke="${it.color}" stroke-width="2.2" ${it.dashed ? 'stroke-dasharray="3 2"' : ""} />`;
      const lbl = `<text x="${lx + 15}" y="13.5" fill="${textColor}" font-size="10">${escHtml(it.label)}</text>`;
      lx += Math.max(72, it.label.length * 9 + 28);
      return icon + lbl;
    })
    .join("");

  const xLabels = selectNaturalDateLabels(dates, 6)
    .map(({ idx, text }) => `<text x="${xPos[idx].toFixed(1)}" y="${H - 7}" text-anchor="middle" fill="${textColor}" font-size="10">${escHtml(text)}</text>`)
    .join("");

  const html = `
    <svg class="simple-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escHtml(ariaLabel)}">
      ${legendSvg}
      ${lGrid}
      ${rGrid}
      ${extraLines}
      ${barsSvg}
      ${drawSeries(leftSeries, yL)}
      ${drawSeries(rightSeries, yR)}
      <line class="crosshair-v" x1="0" y1="${pad.top}" x2="0" y2="${pad.top + ch}" stroke="${textColor}" stroke-dasharray="3 3" opacity="0" />
      ${xLabels}
    </svg>`;
  return { html, xPos };
}

function mountChart(container, cfg, tooltipBuilder) {
  if (!container) return;
  const { html, xPos } = buildMacroChartSvg(cfg);
  container.innerHTML = html;
  if (xPos.length && typeof tooltipBuilder === "function") {
    attachSimpleHover(container, xPos, tooltipBuilder);
  }
}

// ============================================================================
// CONTROLLER INITIALIZATION
// ============================================================================

export function initMacroView() {
  const ui = {
    macro: null,
    loaded: false,
    loading: false,
    liqRange: "3Y",
    liqOverlay: "SPY",   // "SPY" | "GLD" | "COMPONENTS"
    realRange: "3Y",
    stressMode: "sofr",  // "sofr" | "credit" | "carry"
    cnMode: "money",     // "money" | "lpr" | "inf" | "shibor"
    symbolCache: {},
  };

  async function ensureSymbol(sym) {
    if (ui.symbolCache[sym]) return ui.symbolCache[sym];
    const data = await loadSymbolHistory(sym);
    if (data?.bars?.length) ui.symbolCache[sym] = data.bars;
    return ui.symbolCache[sym] || null;
  }

  function renderUsLiquidity() {
    const el = document.getElementById("chart-macro-us-liq");
    const foot = document.getElementById("foot-macro-us-liq");
    const strip = document.getElementById("macro-us-liq-strip");
    const s = ui.macro?.series?.us_net_liquidity;
    if (!el) return;
    if (!s?.rows?.length) {
      el.innerHTML = `<div class="chart-empty">美联储净流动性序列暂缺</div>`;
      return;
    }

    const rows = sliceByYears(s.rows, ui.liqRange);
    const dates = rows.map((r) => r[0]);
    const soma = rows.map((r) => r[1]);
    const tga = rows.map((r) => r[2]);
    const rrp = rows.map((r) => r[3]);
    const net = rows.map((r) => r[4]);
    const lt = s.latest || {};

    if (strip) {
      const cells = [
        ["美联储 SOMA 持仓", isValidNum(lt.soma_t) ? `$${fmtNum(lt.soma_t, 3)}T` : "—"],
        ["财政部 TGA 账户", isValidNum(lt.tga_b) ? `$${fmtNum(lt.tga_b, 1)}B` : "—"],
        ["隔夜逆回购 RRP", isValidNum(lt.rrp_b) ? `$${fmtNum(lt.rrp_b, 1)}B` : "—"],
        ["4周净变化", isValidNum(lt.delta_4w_b) ? `${fmtSigned(lt.delta_4w_b, 1)}B` : "—"],
        ["13周净变化", isValidNum(lt.delta_13w_b) ? `${fmtSigned(lt.delta_13w_b, 1)}B` : "—"],
        ["3年历史分位", isValidNum(lt.percentile_3y) ? `${fmtNum(lt.percentile_3y, 1)}%` : "—"],
      ];
      strip.innerHTML = cells.map(([l, v]) => `<div class="macro-mini-cell"><span>${escHtml(l)}</span><strong>${escHtml(v)}</strong></div>`).join("");
    }

    const cGold = cssColor("--s-1", "#CFAF70");
    const cBlue = cssColor("--s-2", "#5D9CEC");
    const cRed = cssColor("--s-3", "#E05A6A");
    const cGreen = cssColor("--s-4", "#24B38A");

    if (ui.liqOverlay === "COMPONENTS") {
      mountChart(
        el,
        {
          W: 880, H: 270, dates,
          leftSeries: [
            { label: "美元净流动性 ($T)", values: net, color: cGold, area: true, width: 2.2 },
            { label: "SOMA 证券持仓 ($T)", values: soma, color: cBlue, dashed: true, width: 1.6 },
          ],
          rightSeries: [
            { label: "TGA 账户 ($B)", values: tga, color: cRed, width: 1.7 },
            { label: "ON RRP ($B)", values: rrp, color: cGreen, width: 1.7 },
          ],
          leftFmt: (v) => `$${v.toFixed(2)}T`,
          rightFmt: (v) => `$${v.toFixed(0)}B`,
          ariaLabel: "美联储净流动性与三因子拆解",
        },
        (i) => `
          <div class="tt-date">${escHtml(dates[i])} (周频)</div>
          <div class="tt-row"><span style="color:${cGold}">净流动性</span><strong>$${fmtNum(net[i], 3)}T</strong></div>
          <div class="tt-row"><span style="color:${cBlue}">SOMA 持仓</span><span>$${fmtNum(soma[i], 3)}T</span></div>
          <div class="tt-row"><span style="color:${cRed}">财政部 TGA</span><span>$${fmtNum(tga[i], 1)}B</span></div>
          <div class="tt-row"><span style="color:${cGreen}">隔夜逆回购 RRP</span><span>$${fmtNum(rrp[i], 1)}B</span></div>`
      );
    } else {
      const sym = ui.liqOverlay;
      const bars = ui.symbolCache[sym];
      const aligned = alignPriceSeries(dates, bars);
      const ovLabel = sym === "GLD" ? "黄金 GLD" : "标普 SPY";
      const ovColor = sym === "GLD" ? cRed : cBlue;
      mountChart(
        el,
        {
          W: 880, H: 270, dates,
          leftSeries: [{ label: "美元净流动性 ($T)", values: net, color: cGold, area: true, width: 2.2 }],
          rightSeries: aligned.some(isValidNum) ? [{ label: ovLabel, values: aligned, color: ovColor, width: 1.9 }] : [],
          leftFmt: (v) => `$${v.toFixed(2)}T`,
          rightFmt: (v) => `$${v.toFixed(0)}`,
          ariaLabel: `美元净流动性对比 ${ovLabel}`,
        },
        (i) => `
          <div class="tt-date">${escHtml(dates[i])} (周频)</div>
          <div class="tt-row"><span style="color:${cGold}">美元净流动性</span><strong>$${fmtNum(net[i], 3)}T</strong></div>
          ${isValidNum(aligned[i]) ? `<div class="tt-row"><span style="color:${ovColor}">${escHtml(ovLabel)} 收盘</span><strong>$${fmtNum(aligned[i], 2)}</strong></div>` : ""}
          <div class="tt-row"><span>SOMA / TGA / RRP</span><span>$${fmtNum(soma[i], 2)}T / $${fmtNum(tga[i], 0)}B / $${fmtNum(rrp[i], 1)}B</span></div>`
      );
      if (!bars) {
        ensureSymbol(sym).then((loaded) => { if (loaded && ui.liqOverlay === sym && ui.loaded) renderUsLiquidity(); });
      }
    }

    if (foot) {
      foot.textContent = `${s.formula} · 截至 ${s.as_of}（TGA 截至 ${lt.tga_as_of || "—"}，RRP 截至 ${lt.rrp_as_of || "—"}）`;
    }
  }

  function renderUsRealYields() {
    const el = document.getElementById("chart-macro-real-yield");
    const foot = document.getElementById("foot-macro-real-yield");
    const s = ui.macro?.series?.us_real_yields;
    if (!el) return;
    if (!s?.rows?.length) {
      el.innerHTML = `<div class="chart-empty">美国 TIPS 实际利率数据暂缺</div>`;
      return;
    }
    const rows = sliceByYears(s.rows, ui.realRange);
    const dates = rows.map((r) => r[0]);
    const r10 = rows.map((r) => r[1]);
    const n10 = rows.map((r) => r[2]);
    const be10 = rows.map((r) => r[3]);
    const cRed = cssColor("--s-3", "#E05A6A");
    const cGold = cssColor("--s-1", "#CFAF70");
    const cBlue = cssColor("--s-2", "#5D9CEC");

    mountChart(
      el,
      {
        W: 580, H: 250, dates,
        leftSeries: [
          { label: "10Y 实际利率 (TIPS)", values: r10, color: cRed, width: 2.1 },
          { label: "10Y 通胀预期 (Breakeven)", values: be10, color: cGold, width: 1.9 },
          { label: "10Y 名义美债", values: n10, color: cBlue, dashed: true, width: 1.4 },
        ],
        leftFmt: (v) => `${v.toFixed(2)}%`,
        zeroLine: true,
        ariaLabel: "美国 10Y 实际利率与通胀预期走势",
      },
      (i) => `
        <div class="tt-date">${escHtml(dates[i])} (日频)</div>
        <div class="tt-row"><span style="color:${cRed}">10Y 实际利率</span><strong>${fmtNum(r10[i], 2, "%")}</strong></div>
        <div class="tt-row"><span style="color:${cGold}">10Y 通胀预期</span><strong>${fmtNum(be10[i], 2, "%")}</strong></div>
        <div class="tt-row"><span style="color:${cBlue}">10Y 名义收益率</span><span>${fmtNum(n10[i], 2, "%")}</span></div>`
    );
    if (foot) {
      const lt = s.latest || {};
      foot.textContent = `${s.formula} · 截至 ${s.as_of} · 实际利率 3 年分位 ${fmtNum(lt.real_10y_pct_3y, 1, "%")}`;
    }
  }

  function renderFundingCreditCarry() {
    const el = document.getElementById("chart-macro-stress");
    const foot = document.getElementById("foot-macro-stress");
    if (!el) return;
    const cGold = cssColor("--s-1", "#CFAF70");
    const cBlue = cssColor("--s-2", "#5D9CEC");
    const cRed = cssColor("--s-3", "#E05A6A");
    const cGreen = cssColor("--s-4", "#24B38A");

    if (ui.stressMode === "sofr") {
      const s = ui.macro?.series?.us_funding;
      if (!s?.rows?.length) { el.innerHTML = `<div class="chart-empty">SOFR / EFFR 资金利差暂缺</div>`; return; }
      const rows = sliceByYears(s.rows, "3Y");
      const dates = rows.map((r) => r[0]);
      const sofr = rows.map((r) => r[1]);
      const effr = rows.map((r) => r[2]);
      const bp = rows.map((r) => r[3]);
      const vol = rows.map((r) => r[4]);
      mountChart(
        el,
        {
          W: 580, H: 250, dates,
          bars: { label: "SOFR−EFFR (bp)", values: bp, posColor: cRed, negColor: cGreen, axis: "left", opacity: 0.55 },
          leftSeries: [{ label: "SOFR−EFFR 利差", values: bp, color: cGold, width: 1.5 }],
          rightSeries: [{ label: "SOFR 利率(%)", values: sofr, color: cBlue, dashed: true, width: 1.5 }],
          leftFmt: (v) => `${v.toFixed(0)}bp`,
          rightFmt: (v) => `${v.toFixed(2)}%`,
          zeroLine: true,
          ariaLabel: "SOFR 减 EFFR 美元隔夜资金利差",
        },
        (i) => `
          <div class="tt-date">${escHtml(dates[i])} (日频)</div>
          <div class="tt-row"><span style="color:${cGold}">SOFR − EFFR</span><strong>${fmtSigned(bp[i], 1, " bp")}</strong></div>
          <div class="tt-row"><span style="color:${cBlue}">SOFR / EFFR</span><span>${fmtNum(sofr[i], 2, "%")} / ${fmtNum(effr[i], 2, "%")}</span></div>
          ${isValidNum(vol[i]) ? `<div class="tt-row"><span>SOFR 日成交额</span><span>$${fmtNum(vol[i], 0)}B</span></div>` : ""}`
      );
      if (foot) foot.textContent = `${s.formula} · 截至 ${s.as_of} · 近 20 日峰值 ${fmtSigned(s.latest?.max_spread_20d_bp, 1, " bp")}`;
    } else if (ui.stressMode === "credit") {
      const s = ui.macro?.series?.us_credit_ratio;
      if (!s?.rows?.length) { el.innerHTML = `<div class="chart-empty">高收益信用偏好比暂缺</div>`; return; }
      const rows = sliceByYears(s.rows, "3Y");
      const dates = rows.map((r) => r[0]);
      const hyg = rows.map((r) => r[1]);
      const ief = rows.map((r) => r[2]);
      const ratio = rows.map((r) => r[3]);
      mountChart(
        el,
        {
          W: 580, H: 250, dates,
          leftSeries: [{ label: "HYG / IEF 信用偏好比", values: ratio, color: cGreen, area: true, width: 2.0 }],
          leftFmt: (v) => v.toFixed(3),
          ariaLabel: "美国高收益信用偏好比 HYG 除以 IEF",
        },
        (i) => `
          <div class="tt-date">${escHtml(dates[i])} (日频)</div>
          <div class="tt-row"><span style="color:${cGreen}">HYG / IEF 比值</span><strong>${fmtNum(ratio[i], 4)}</strong></div>
          <div class="tt-row"><span>HYG / IEF 收盘</span><span>$${fmtNum(hyg[i], 2)} / $${fmtNum(ief[i], 2)}</span></div>`
      );
      if (foot) foot.textContent = `${s.formula} · 截至 ${s.as_of} · 3 年分位 ${fmtNum(s.latest?.percentile_3y, 1, "%")}`;
    } else {
      const s = ui.macro?.series?.jp_carry;
      if (!s?.rows?.length) { el.innerHTML = `<div class="chart-empty">USD/JPY 日元套息数据暂缺</div>`; return; }
      const rows = sliceByYears(s.rows, "3Y");
      const dates = rows.map((r) => r[0]);
      const fx = rows.map((r) => r[1]);
      const vol = rows.map((r) => r[2]);
      mountChart(
        el,
        {
          W: 580, H: 250, dates,
          leftSeries: [{ label: "USD/JPY 汇率", values: fx, color: cBlue, width: 2.0 }],
          rightSeries: [{ label: "20日年化波动(%)", values: vol, color: cRed, dashed: true, width: 1.5 }],
          leftFmt: (v) => v.toFixed(1),
          rightFmt: (v) => `${v.toFixed(1)}%`,
          ariaLabel: "USD/JPY 汇率与 20 日年化波动率",
        },
        (i) => `
          <div class="tt-date">${escHtml(dates[i])} (日频)</div>
          <div class="tt-row"><span style="color:${cBlue}">USD/JPY</span><strong>${fmtNum(fx[i], 2)}</strong></div>
          <div class="tt-row"><span style="color:${cRed}">20日年化波动</span><strong>${fmtNum(vol[i], 2, "%")}</strong></div>`
      );
      if (foot) foot.textContent = `${s.formula} · 截至 ${s.as_of} · 3 年汇率分位 ${fmtNum(s.latest?.percentile_3y, 1, "%")}`;
    }
  }

  function renderCnMonetary() {
    const el = document.getElementById("chart-macro-cn-money");
    const foot = document.getElementById("foot-macro-cn-money");
    if (!el) return;
    const cGold = cssColor("--s-1", "#CFAF70");
    const cBlue = cssColor("--s-2", "#5D9CEC");
    const cRed = cssColor("--s-3", "#E05A6A");
    const cGreen = cssColor("--s-4", "#24B38A");

    if (ui.cnMode === "money") {
      const s = ui.macro?.series?.cn_money_supply;
      if (!s?.rows?.length) { el.innerHTML = `<div class="chart-empty">中国 M1/M2 数据暂缺</div>`; return; }
      const dates = s.rows.map((r) => r[0]);
      const m2 = s.rows.map((r) => r[1]);
      const m1 = s.rows.map((r) => r[2]);
      const sc = s.rows.map((r) => r[3]);
      mountChart(
        el,
        {
          W: 580, H: 250, dates,
          bars: { label: "M1−M2 剪刀差", values: sc, posColor: cRed, negColor: cBlue, axis: "left", opacity: 0.34 },
          leftSeries: [
            { label: "M2 同比(%)", values: m2, color: cGold, width: 2.0 },
            { label: "M1 同比(%)", values: m1, color: cRed, width: 2.0 },
          ],
          leftFmt: (v) => `${v.toFixed(1)}%`,
          zeroLine: true,
          ariaLabel: "中国 M1 与 M2 同比增速及剪刀差",
        },
        (i) => `
          <div class="tt-date">${escHtml(dates[i].slice(0, 7))} (月频)</div>
          <div class="tt-row"><span style="color:${cRed}">M1 同比</span><strong>${fmtNum(m1[i], 2, "%")}</strong></div>
          <div class="tt-row"><span style="color:${cGold}">M2 同比</span><strong>${fmtNum(m2[i], 2, "%")}</strong></div>
          <div class="tt-row"><span>M1 − M2 剪刀差</span><strong>${fmtSigned(sc[i], 2, " pp")}</strong></div>`
      );
      if (foot) foot.textContent = `${s.formula} · 截至 ${s.latest?.month_label || s.as_of} · M2 存量 ${fmtNum(s.latest?.m2_trillion_cny, 1)} 万亿元`;
    } else if (ui.cnMode === "lpr") {
      const s = ui.macro?.series?.cn_lpr;
      if (!s?.rows?.length) { el.innerHTML = `<div class="chart-empty">中国 LPR 利率数据暂缺</div>`; return; }
      const dates = s.rows.map((r) => r[0]);
      const l1 = s.rows.map((r) => r[1]);
      const l5 = s.rows.map((r) => r[2]);
      mountChart(
        el,
        {
          W: 580, H: 250, dates,
          leftSeries: [
            { label: "5年期以上 LPR", values: l5, color: cRed, width: 2.2 },
            { label: "1年期 LPR", values: l1, color: cBlue, width: 2.2 },
          ],
          leftFmt: (v) => `${v.toFixed(2)}%`,
          ariaLabel: "中国 1 年期与 5 年期以上 LPR 走势",
        },
        (i) => `
          <div class="tt-date">${escHtml(dates[i])} (月频)</div>
          <div class="tt-row"><span style="color:${cBlue}">1年期 LPR</span><strong>${fmtNum(l1[i], 2, "%")}</strong></div>
          <div class="tt-row"><span style="color:${cRed}">5年期以上 LPR</span><strong>${fmtNum(l5[i], 2, "%")}</strong></div>`
      );
      if (foot) foot.textContent = `${s.formula} · 截至 ${s.as_of} · 近 1 年变动 1Y ${fmtSigned(s.latest?.lpr_1y_chg_1y_bp, 0, "bp")} / 5Y ${fmtSigned(s.latest?.lpr_5y_chg_1y_bp, 0, "bp")}`;
    } else if (ui.cnMode === "inf") {
      const s = ui.macro?.series?.cn_inflation_pmi;
      if (!s?.rows?.length) { el.innerHTML = `<div class="chart-empty">中国 CPI/PPI/PMI 数据暂缺</div>`; return; }
      const dates = s.rows.map((r) => r[0]);
      const cpi = s.rows.map((r) => r[1]);
      const ppi = s.rows.map((r) => r[2]);
      const pmi = s.rows.map((r) => r[3]);
      mountChart(
        el,
        {
          W: 580, H: 250, dates,
          leftSeries: [
            { label: "CPI 同比(%)", values: cpi, color: cGold, width: 2.0 },
            { label: "PPI 同比(%)", values: ppi, color: cRed, width: 1.9 },
          ],
          rightSeries: [{ label: "制造业 PMI", values: pmi, color: cBlue, dashed: true, width: 1.7 }],
          leftFmt: (v) => `${v.toFixed(1)}%`,
          rightFmt: (v) => v.toFixed(1),
          zeroLine: true,
          refLine: { value: 50, label: "PMI 50 荣枯线", axis: "right" },
          ariaLabel: "中国 CPI、PPI 同比与制造业 PMI",
        },
        (i) => `
          <div class="tt-date">${escHtml(dates[i].slice(0, 7))} (月频)</div>
          <div class="tt-row"><span style="color:${cGold}">CPI 同比</span><strong>${fmtSigned(cpi[i], 2, "%")}</strong></div>
          <div class="tt-row"><span style="color:${cRed}">PPI 同比</span><strong>${fmtSigned(ppi[i], 2, "%")}</strong></div>
          <div class="tt-row"><span style="color:${cBlue}">制造业 PMI</span><strong>${fmtNum(pmi[i], 1)}</strong></div>`
      );
      if (foot) foot.textContent = `${s.formula} · 截至 ${s.latest?.month_label || s.as_of}`;
    } else {
      const sm = ui.macro?.series?.cn_margin;
      const sh = ui.macro?.series?.cn_shibor;
      if (!sm?.rows?.length) { el.innerHTML = `<div class="chart-empty">A 股两融余额与 SHIBOR 数据暂缺</div>`; return; }
      const dates = sm.rows.map((r) => r[0]);
      const bal = sm.rows.map((r) => isValidNum(r[1]) ? Number(r[1]) / 10000 : null);
      const ratio = sm.rows.map((r) => r[2]);
      const shMap = new Map((sh?.rows || []).map((r) => [r[0], r[1]]));
      const shOn = dates.map((d) => shMap.get(d) ?? null);
      mountChart(
        el,
        {
          W: 580, H: 250, dates,
          leftSeries: [{ label: "沪深融资余额(万亿)", values: bal, color: cGold, area: true, width: 2.0 }],
          rightSeries: shOn.some(isValidNum) ? [{ label: "SHIBOR 隔夜(%)", values: shOn, color: cGreen, dashed: true, width: 1.5 }] : [],
          leftFmt: (v) => `${v.toFixed(2)}万亿`,
          rightFmt: (v) => `${v.toFixed(2)}%`,
          ariaLabel: "A 股沪深两融余额与 SHIBOR 隔夜利率",
        },
        (i) => `
          <div class="tt-date">${escHtml(dates[i])} (日频)</div>
          <div class="tt-row"><span style="color:${cGold}">融资余额</span><strong>${fmtNum(bal[i], 3)} 万亿元</strong></div>
          <div class="tt-row"><span>占流通市值比</span><span>${fmtNum(ratio[i], 2, "%")}</span></div>
          ${isValidNum(shOn[i]) ? `<div class="tt-row"><span style="color:${cGreen}">SHIBOR O/N</span><span>${fmtNum(shOn[i], 3, "%")}</span></div>` : ""}`
      );
      if (foot) foot.textContent = `${sm.formula} · 两融截至 ${sm.as_of}（近 20 日 ${fmtSigned(sm.latest?.chg_20d_yi, 1, " 亿")}）· SHIBOR 截至 ${sh?.as_of || "—"}`;
    }
  }

  function renderCnReserves() {
    const el = document.getElementById("chart-macro-cn-reserves");
    const foot = document.getElementById("foot-macro-cn-reserves");
    const s = ui.macro?.series?.cn_reserves;
    if (!el) return;
    if (!s?.rows?.length) {
      el.innerHTML = `<div class="chart-empty">中国官方黄金与外汇储备数据暂缺</div>`;
      return;
    }
    const dates = s.rows.map((r) => r[0]);
    const gold = s.rows.map((r) => r[1]);
    const fx = s.rows.map((r) => r[2]);
    const share = s.rows.map((r) => r[3]);
    const yoy = s.rows.map((r) => r[4]);
    const delta = s.rows.map((r) => r[6]);
    const cGold = cssColor("--s-1", "#CFAF70");
    const cBlue = cssColor("--s-2", "#5D9CEC");

    mountChart(
      el,
      {
        W: 580, H: 250, dates,
        bars: { label: "黄金储备估值(亿美元)", values: gold, posColor: cGold, negColor: cGold, axis: "left", opacity: 0.42 },
        leftSeries: [{ label: "黄金储备估值", values: gold, color: cGold, width: 1.6 }],
        rightSeries: [{ label: "占外储+黄金比重(%)", values: share, color: cBlue, width: 2.2 }],
        leftFmt: (v) => `$${v.toFixed(0)}亿`,
        rightFmt: (v) => `${v.toFixed(1)}%`,
        ariaLabel: "中国央行官方黄金储备估值及外储占比",
      },
      (i) => `
        <div class="tt-date">${escHtml(dates[i].slice(0, 7))} (月频)</div>
        <div class="tt-row"><span style="color:${cGold}">官方黄金储备估值</span><strong>$${fmtNum(gold[i], 2)} 亿</strong></div>
        <div class="tt-row"><span style="color:${cBlue}">黄金占总储备比重</span><strong>${fmtNum(share[i], 2, "%")}</strong></div>
        <div class="tt-row"><span>国家外汇储备</span><span>$${fmtNum(fx[i], 2)} 亿</span></div>
        <div class="tt-row"><span>单月估值变动 / 同比</span><span>${fmtSigned(delta[i], 1, " 亿")} / ${fmtSigned(yoy[i], 1, "%")}</span></div>`
    );
    if (foot) {
      const lt = s.latest || {};
      foot.textContent = `${s.formula} · 截至 ${lt.month_label || s.as_of} · 近 1 年占比变动 ${fmtSigned(lt.gold_share_chg_1y_pp, 2, " pp")}`;
    }
  }

  function renderAll() {
    const kpiEl = document.getElementById("macro-kpi-grid");
    const srcEl = document.getElementById("macro-sources-list");
    const badgeEl = document.getElementById("macro-coverage-badge");
    const subEl = document.getElementById("macro-header-sub");
    if (!ui.macro) return;

    if (kpiEl) kpiEl.innerHTML = buildMacroKpisHtml(ui.macro);
    if (srcEl) srcEl.innerHTML = buildMacroSourcesHtml(ui.macro);
    if (badgeEl) {
      const cov = ui.macro.coverage || {};
      const lvl = ui.macro.status === "ok" ? "ok" : ui.macro.status === "missing" ? "err" : "warn";
      badgeEl.className = `badge badge-${lvl}`;
      badgeEl.textContent = `${cov.ok || 0}/${cov.total || 0} 项已更新`;
    }
    if (subEl) {
      subEl.textContent = `更新于 ${fmtAbsTime(ui.macro.updated_at)}`;
    }

    renderUsLiquidity();
    renderUsRealYields();
    renderFundingCreditCarry();
    renderCnMonetary();
    renderCnReserves();
  }

  function bindControls() {
    document.querySelectorAll("[data-macro-liq-range]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.liqRange = btn.dataset.macroLiqRange;
        document.querySelectorAll("[data-macro-liq-range]").forEach((b) => b.classList.toggle("active", b === btn));
        renderUsLiquidity();
      });
    });
    document.querySelectorAll("[data-macro-liq-ov]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.liqOverlay = btn.dataset.macroLiqOv;
        document.querySelectorAll("[data-macro-liq-ov]").forEach((b) => b.classList.toggle("active", b === btn));
        renderUsLiquidity();
      });
    });
    document.querySelectorAll("[data-macro-real-range]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.realRange = btn.dataset.macroRealRange;
        document.querySelectorAll("[data-macro-real-range]").forEach((b) => b.classList.toggle("active", b === btn));
        renderUsRealYields();
      });
    });
    document.querySelectorAll("[data-macro-stress]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.stressMode = btn.dataset.macroStress;
        document.querySelectorAll("[data-macro-stress]").forEach((b) => b.classList.toggle("active", b === btn));
        renderFundingCreditCarry();
      });
    });
    document.querySelectorAll("[data-macro-cn]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.cnMode = btn.dataset.macroCn;
        document.querySelectorAll("[data-macro-cn]").forEach((b) => b.classList.toggle("active", b === btn));
        renderCnMonetary();
      });
    });
    document.getElementById("btn-export-macro-liq-csv")?.addEventListener("click", () => {
      const s = ui.macro?.series?.us_net_liquidity;
      if (!s?.rows?.length) return;
      exportCsv(
        "us-net-liquidity.csv",
        ["日期", "美联储SOMA持仓($T)", "财政部TGA($B)", "隔夜逆回购RRP($B)", "美元净流动性($T)"],
        s.rows.map((r) => [r[0], r[1], r[2], r[3], r[4]])
      );
    });
    document.getElementById("btn-export-macro-liq-png")?.addEventListener("click", () => {
      exportContainerSvgToPng(document.getElementById("chart-macro-us-liq"), "us-net-liquidity.png");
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
    const kpiEl = document.getElementById("macro-kpi-grid");
    if (kpiEl && !ui.macro) {
      kpiEl.innerHTML = `<div class="chart-empty" style="grid-column:1/-1">正在按需加载全球宏观流动性官方数据...</div>`;
    }
    try {
      const data = await loadMacroData();
      if (seq !== loadSeq) return;
      if (data) {
        ui.macro = data;
        ui.loaded = true;
        renderAll();
      } else if (kpiEl) {
        kpiEl.innerHTML = `<div class="chart-empty" style="grid-column:1/-1">宏观流动性快照暂不可用，请点击顶部“刷新”重试。</div>`;
      }
    } finally {
      if (seq === loadSeq) ui.loading = false;
    }
  }

  function reset() {
    loadSeq += 1;
    ui.loading = false;
    ui.loaded = false;
    ui.macro = null;
    ui.symbolCache = {};
  }

  function redrawTheme() {
    if (ui.loaded && ui.macro) renderAll();
  }

  return { activate, reset, redrawTheme, getSnapshot: () => ui.macro };
}
