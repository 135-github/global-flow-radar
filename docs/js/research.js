/**
 * Global Flow Radar v4 — Research & Analytics Tab Controller (Phase 4 H1 / H3 / H5 / H6)
 * Lazy-loads per-symbol 5-year OHLCV shards only when the user opens `#/tab/research`.
 */

import { loadSymbolHistory } from "./data.js";
import { escHtml, fmtNum, fmtSigned, getCssVar, getShortName, isValidNum, valClass } from "./format.js";
import { InteractiveTimeSeriesChart, attachSimpleHover, buildGapPath, computeNiceTicks, hideTooltip, selectNaturalDateLabels, showTooltip } from "./charts.js";
import { alignCompareSeries, computeCompareStats, computeCorrelationMatrix, runPortfolioBacktest } from "./quant.js";
import { exportContainerSvgToPng, exportCsv } from "./exporter.js";
import { initMacroCalendar } from "./macroCalendar.js";

const DEFAULT_SYMBOLS = [
  { id: "510300", label: "沪深300ETF" },
  { id: "512890", label: "红利低波ETF" },
  { id: "510050", label: "上证50ETF" },
  { id: "510500", label: "中证500ETF" },
  { id: "512100", label: "中证1000ETF" },
  { id: "512050", label: "中证A500ETF" },
  { id: "588000", label: "科创50ETF" },
  { id: "159915", label: "创业板ETF" },
  { id: "513130", label: "恒生科技ETF" },
  { id: "513100", label: "纳指ETF" },
  { id: "513500", label: "标普500ETF" },
  { id: "518880", label: "黄金ETF" },
  { id: "511010", label: "5年国债ETF" },
  { id: "511090", label: "30年国债ETF" },
  { id: "SPY", label: "SPY 标普500" },
  { id: "QQQ", label: "QQQ 纳指100" },
  { id: "DJI", label: "道琼斯指数" },
  { id: "HSI", label: "恒生指数" },
  { id: "2800", label: "盈富基金" },
  { id: "3033", label: "恒生科技HK" },
  { id: "GLD", label: "GLD 黄金" },
  { id: "TLT", label: "TLT 美债20Y+" },
  { id: "BRENT", label: "布伦特原油" },
  { id: "DXY", label: "美元指数" },
  { id: "USDCNY", label: "美元/人民币" },
];

const CORR_ASSETS = [
  { id: "510300", label: "沪深300", group: "A股" },
  { id: "512890", label: "红利低波", group: "A股" },
  { id: "SPY", label: "标普500", group: "美股" },
  { id: "QQQ", label: "纳指100", group: "美股" },
  { id: "HSI", label: "恒生", group: "港股" },
  { id: "511010", label: "中债5Y", group: "中债" },
  { id: "511090", label: "中债30Y", group: "中债" },
  { id: "TLT", label: "美债20Y+", group: "美债" },
  { id: "GLD", label: "黄金GLD", group: "黄金" },
  { id: "DXY", label: "美元DXY", group: "外汇" },
  { id: "USDCNY", label: "USD/CNY", group: "外汇" },
];

const COMPARE_PRESETS = {
  core: ["510300", "SPY", "GLD", "511010"],
  tech: ["QQQ", "588000", "159915", "3033"],
  broad: ["SPY", "510300", "512890", "HSI", "DJI"],
  safe: ["511010", "511090", "TLT", "GLD", "DXY"],
};

const BT_PRESETS = {
  balanced50: [
    { id: "511010", weight: 50 },
    { id: "510300", weight: 20 },
    { id: "SPY", weight: 20 },
    { id: "GLD", weight: 10 },
  ],
  classic60: [
    { id: "511010", weight: 30 },
    { id: "511090", weight: 30 },
    { id: "510300", weight: 15 },
    { id: "SPY", weight: 15 },
    { id: "GLD", weight: 10 },
  ],
  equal4: [
    { id: "511010", weight: 25 },
    { id: "510300", weight: 25 },
    { id: "SPY", weight: 25 },
    { id: "GLD", weight: 25 },
  ],
  eqbond50: [
    { id: "510300", weight: 25 },
    { id: "SPY", weight: 25 },
    { id: "511010", weight: 25 },
    { id: "TLT", weight: 25 },
  ],
};

function getSeriesColors() {
  return [
    getCssVar("--s-1") || "#CFAF70",
    getCssVar("--s-2") || "#5D9CEC",
    getCssVar("--s-3") || "#E05A6A",
    getCssVar("--s-4") || "#24B38A",
    getCssVar("--s-5") || "#9B8AD4",
    getCssVar("--ind-ema3") || "#3EB4A6",
  ];
}

function renderBacktestChart(container, res) {
  if (!container || !res || res.error) return;
  const { dates, equityCurve, investedCurve, drawdownCurve, benchCurve, summary } = res;
  const n = dates.length;
  if (n < 2) return;

  const W = 880;
  const mainH = 222;
  const ddH = 82;
  const gap = 24;
  const pad = { top: 24, right: 20, bottom: 26, left: 66 };
  const H = pad.top + mainH + gap + ddH + pad.bottom;
  const cw = W - pad.left - pad.right;
  const xPos = dates.map((_, i) => pad.left + (i / (n - 1)) * cw);

  const hasBench = benchCurve.some((v) => v != null);
  const allVals = [...equityCurve, ...investedCurve, ...(hasBench ? benchCurve.filter((v) => v != null) : [])];
  const yInfo = computeNiceTicks(Math.min(...allVals), Math.max(...allVals), 6);
  const yOf = (v) => pad.top + mainH - ((v - yInfo.min) / Math.max(1, yInfo.max - yInfo.min)) * mainH;

  const ddTop = pad.top + mainH + gap;
  const minDd = Math.min(-5, ...drawdownCurve) * 1.1;
  const yDd = (v) => ddTop + (v / minDd) * ddH;

  const gridColor = getCssVar("--grid") || "rgba(150,164,184,0.12)";
  const textColor = getCssVar("--text-sec") || "#96A4B8";
  const eqCol = getCssVar("--s-1") || "#CFAF70";
  const invCol = getCssVar("--text-dim") || "#69798F";
  const benchCol = getCssVar("--s-2") || "#5D9CEC";
  const ddCol = getCssVar("--s-3") || "#E05A6A";

  const fmtAxisMoney = (v) => (v >= 10000 ? `${(v / 10000).toFixed(1)}万` : Math.round(v).toString());
  const yGrid = yInfo.ticks
    .map((v) => {
      const y = yOf(v);
      if (y < pad.top - 2 || y > pad.top + mainH + 2) return "";
      return `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="${gridColor}" />
              <text x="${pad.left - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="${textColor}" font-size="10">${fmtAxisMoney(v)}</text>`;
    })
    .join("");

  const eqPath = buildGapPath(equityCurve.map((v, i) => [xPos[i], yOf(v)]));
  const invPath = buildGapPath(investedCurve.map((v, i) => [xPos[i], yOf(v)]));
  const benchPath = hasBench ? buildGapPath(benchCurve.map((v, i) => (v != null ? [xPos[i], yOf(v)] : null))) : "";

  const ddPts = drawdownCurve.map((v, i) => [xPos[i], yDd(v)]);
  const ddLine = buildGapPath(ddPts);
  const ddArea = `${ddLine} L ${xPos[n - 1].toFixed(1)} ${ddTop.toFixed(1)} L ${xPos[0].toFixed(1)} ${ddTop.toFixed(1)} Z`;

  const xLbls = selectNaturalDateLabels(dates, 7)
    .map(({ idx, text }) => `<text x="${xPos[idx].toFixed(1)}" y="${H - 7}" text-anchor="middle" fill="${textColor}" font-size="10">${escHtml(text)}</text>`)
    .join("");

  const benchLegend = hasBench
    ? `<rect x="210" width="12" height="3" y="-4" fill="${benchCol}" /><text x="226" y="0" fill="${textColor}" font-size="10.5">同现金流基准 (${escHtml(summary.benchmarkId)})</text>`
    : "";

  container.innerHTML = `<svg class="simple-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="组合历史回测净值与回撤曲线">
    <g transform="translate(${pad.left}, 12)">
      <rect width="12" height="3" y="-4" fill="${eqCol}" /><text x="16" y="0" fill="${textColor}" font-size="10.5">模拟组合市值</text>
      <rect x="108" width="12" height="2" y="-3.5" fill="${invCol}" /><text x="124" y="0" fill="${textColor}" font-size="10.5">累计投入本金</text>
      ${benchLegend}
    </g>
    ${yGrid}
    <path d="${invPath}" fill="none" stroke="${invCol}" stroke-width="1.35" stroke-dasharray="4,3" />
    ${benchPath ? `<path d="${benchPath}" fill="none" stroke="${benchCol}" stroke-width="1.5" opacity="0.85" />` : ""}
    <path d="${eqPath}" fill="none" stroke="${eqCol}" stroke-width="2.2" />
    <line x1="${pad.left}" y1="${ddTop}" x2="${W - pad.right}" y2="${ddTop}" stroke="${gridColor}" />
    <line x1="${pad.left}" y1="${(ddTop + ddH / 2).toFixed(1)}" x2="${W - pad.right}" y2="${(ddTop + ddH / 2).toFixed(1)}" stroke="${gridColor}" stroke-dasharray="2,3" />
    <line x1="${pad.left}" y1="${(ddTop + ddH).toFixed(1)}" x2="${W - pad.right}" y2="${(ddTop + ddH).toFixed(1)}" stroke="${gridColor}" />
    <text x="${pad.left - 8}" y="${ddTop + 4}" text-anchor="end" fill="${textColor}" font-size="9.5">0%</text>
    <text x="${pad.left - 8}" y="${ddTop + ddH + 3}" text-anchor="end" fill="${ddCol}" font-size="9.5">${minDd.toFixed(0)}%</text>
    <text x="${pad.left + 4}" y="${ddTop + 12}" fill="${textColor}" font-size="9.5">时间加权动态回撤 (TWR Drawdown)</text>
    <path d="${ddArea}" fill="${ddCol}" opacity="0.18" />
    <path d="${ddLine}" fill="none" stroke="${ddCol}" stroke-width="1.25" />
    <line class="crosshair-v" x1="0" y1="${pad.top}" x2="0" y2="${ddTop + ddH}" stroke="${textColor}" stroke-dasharray="3,3" opacity="0" />
    ${xLbls}
  </svg>`;

  attachSimpleHover(container, xPos, (i) => {
    const eq = equityCurve[i];
    const inv = investedCurve[i];
    const b = benchCurve[i];
    const pnl = eq - inv;
    return `<div class="tt-date">${escHtml(dates[i])}</div>
      <div class="tt-row"><span style="color:${eqCol}">组合市值</span><span><strong>¥${fmtNum(eq, 0)}</strong> (${inv > 0 ? fmtSigned((pnl / inv) * 100, 2, "%") : "—"})</span></div>
      <div class="tt-row"><span>累计投入</span><span>¥${fmtNum(inv, 0)}</span></div>
      ${b != null ? `<div class="tt-row"><span style="color:${benchCol}">基准 (${escHtml(summary.benchmarkId)})</span><span>¥${fmtNum(b, 0)}</span></div>` : ""}
      <div class="tt-row"><span style="color:${ddCol}">TWR 回撤</span><span>${drawdownCurve[i].toFixed(2)}%</span></div>`;
  });
}

function renderCorrelationSvg(container, corr) {
  if (!container) return;
  const { assets, matrix, counts } = corr || {};
  const m = assets?.length || 0;
  if (m < 2) {
    container.innerHTML = `<div class="chart-empty">暂无足够共同历史数据计算相关性矩阵</div>`;
    return;
  }

  const labelW = 92;
  const headerH = 58;
  const cell = 56;
  const W = labelW + m * cell + 16;
  const H = headerH + m * cell + 16;
  const textCol = getCssVar("--text") || "#EAECEF";
  const secCol = getCssVar("--text-sec") || "#848E9C";
  const panelAlt = getCssVar("--panel-alt") || "#1E2329";
  const borderCol = getCssVar("--border") || "rgba(132,142,156,0.22)";

  const cellColor = (r, isDiag) => {
    if (isDiag) return panelAlt;
    if (r == null) return "transparent";
    const a = Math.min(0.82, Math.max(0.08, Math.abs(r) * 0.78));
    return r >= 0 ? `rgba(246, 70, 93, ${a.toFixed(2)})` : `rgba(56, 189, 248, ${a.toFixed(2)})`;
  };

  let body = "";
  for (let j = 0; j < m; j++) {
    const cx = labelW + j * cell + cell / 2;
    body += `<text x="${cx}" y="${headerH - 18}" text-anchor="middle" fill="${secCol}" font-size="10.5" font-weight="700">${escHtml(assets[j].id)}</text>
             <text x="${cx}" y="${headerH - 5}" text-anchor="middle" fill="${secCol}" font-size="9">${escHtml(assets[j].label)}</text>`;
  }

  for (let i = 0; i < m; i++) {
    const y = headerH + i * cell;
    body += `<text x="${labelW - 8}" y="${y + cell / 2 - 2}" text-anchor="end" fill="${textCol}" font-size="10.5" font-weight="700">${escHtml(assets[i].id)}</text>
             <text x="${labelW - 8}" y="${y + cell / 2 + 11}" text-anchor="end" fill="${secCol}" font-size="9">${escHtml(assets[i].label)}</text>`;
    for (let j = 0; j < m; j++) {
      const x = labelW + j * cell;
      const r = matrix[i][j];
      const isDiag = i === j;
      const fill = cellColor(r, isDiag);
      const txt = isDiag ? "1.00" : r != null ? r.toFixed(2) : "—";
      const txtFill = isDiag ? secCol : r != null && Math.abs(r) >= 0.45 ? "#FFFFFF" : textCol;
      body += `<g class="corr-cell" data-ci="${i}" data-cj="${j}" style="cursor:pointer">
        <rect x="${x + 1}" y="${y + 1}" width="${cell - 2}" height="${cell - 2}" rx="4" fill="${fill}" stroke="${borderCol}" stroke-width="0.8" />
        <text x="${x + cell / 2}" y="${y + cell / 2 + 4}" text-anchor="middle" fill="${txtFill}" font-size="11.5" font-weight="${isDiag ? 500 : 700}">${txt}</text>
      </g>`;
    }
  }

  container.innerHTML = `<svg class="corr-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="跨资产日收益率 Pearson 相关性矩阵热力图">${body}</svg>`;

  const describeR = (r) => {
    const a = Math.abs(r);
    const dir = r >= 0 ? "正相关" : "负相关";
    if (a >= 0.7) return `强${dir}`;
    if (a >= 0.4) return `中等${dir}`;
    if (a >= 0.2) return `弱${dir}`;
    return "接近零相关 / 高度独立";
  };

  container.querySelectorAll(".corr-cell").forEach((g) => {
    g.addEventListener("mousemove", (e) => {
      const i = Number(g.dataset.ci);
      const j = Number(g.dataset.cj);
      const r = matrix[i][j];
      const n = counts[i][j];
      const html = `<div class="tt-date">${escHtml(assets[i].id)} × ${escHtml(assets[j].id)}</div>
        <div class="tt-row"><span>${escHtml(assets[i].label)} / ${escHtml(assets[j].label)}</span></div>
        <div class="tt-row"><span>相关系数 r</span><span><strong>${r != null ? r.toFixed(3) : "样本不足"}</strong></span></div>
        <div class="tt-row"><span>重合交易日样本</span><span>${n} 日</span></div>
        ${r != null && i !== j ? `<div class="tt-row"><span>统计特征</span><span>${describeR(r)}</span></div>` : ""}`;
      showTooltip(e, html);
    });
    g.addEventListener("mouseleave", hideTooltip);
  });
}

export function initResearchView({ getCatalog }) {
  let seriesMap = {};
  const activated = new Set();
  let bound = false;
  const requests = new Map();
  let compareIds = [...COMPARE_PRESETS.core];
  let compareRange = "3Y";
  let compareChart = null;
  let compareAligned = { validIds: [], rows: [] };
  let btHoldings = BT_PRESETS.balanced50.map((x) => ({ ...x }));
  let lastBtResult = null;
  let corrWindow = 252;
  let lastCorrResult = null;

  const ensureSymbolsLoaded = async (ids, kind) => {
    const ticket = {};
    requests.set(kind,ticket);
    const missing = [...new Set(ids)].filter((id) => id && !seriesMap[id]);
    if (!missing.length) return true;
    const loaded = await Promise.all(missing.map((id) => loadSymbolHistory(id).then((d) => [id, d?.bars || null])));
    if (requests.get(kind) !== ticket) return false;
    for (const [id, bars] of loaded) {
      if (Array.isArray(bars) && bars.length) seriesMap[id] = bars;
    }
    return true;
  };

  const getAllSymbolChoices = () => {
    const map = new Map(DEFAULT_SYMBOLS.map((s) => [s.id, s.label]));
    const cat = getCatalog?.();
    if (cat) {
      for (const [id, it] of cat.entries()) {
        if (!map.has(id)) map.set(id, it.name || id);
      }
    }
    return Array.from(map.entries()).map(([id, label]) => ({ id, label }));
  };

  const getSymbolLabel = (id) => {
    const cat = getCatalog?.();
    return cat?.get(id)?.name || DEFAULT_SYMBOLS.find((s) => s.id === id)?.label || id;
  };

  // ==================== H1: MULTI-SYMBOL COMPARE ====================
  const renderCompareChips = () => {
    const wrap = document.getElementById("cmp-chips");
    if (!wrap) return;
    const colors = getSeriesColors();
    wrap.innerHTML = compareIds
      .map(
        (id, i) => `<span class="cmp-chip">
          <i class="calc-swatch" style="background:${colors[i % colors.length]}"></i>
          <strong>${escHtml(getShortName(id, getSymbolLabel(id)))}</strong>
          <span class="cell-code">${escHtml(id)}</span>
          <button type="button" class="cmp-rm" data-rm-cmp="${escHtml(id)}" aria-label="移除 ${escHtml(id)}">&times;</button>
        </span>`
      )
      .join("");
    wrap.querySelectorAll("[data-rm-cmp]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (compareIds.length <= 1) return;
        compareIds = compareIds.filter((x) => x !== btn.dataset.rmCmp);
        runCompare(true);
      });
    });
  };

  const renderCompareStatsTable = (startDate = null, endDate = null) => {
    const tbody = document.getElementById("cmp-stats-tbody");
    if (!tbody || !compareAligned.validIds.length) return;
    const stats = computeCompareStats(compareAligned.rows, compareAligned.validIds, startDate, endDate);
    const colors = getSeriesColors();
    tbody.innerHTML = stats
      .map((st, i) => `<tr style="cursor:default">
        <td><i class="calc-swatch" style="background:${colors[i % colors.length]};display:inline-block;margin-right:6px"></i><a href="#/symbol/${encodeURIComponent(st.id)}" class="cell-primary">${escHtml(st.id)}</a> <span class="muted">${escHtml(getSymbolLabel(st.id))}</span></td>
        <td class="muted">${escHtml(st.startDate || "—")} ~ ${escHtml(st.endDate || "—")}</td>
        <td class="num ${valClass(st.totalRetPct)}">${st.totalRetPct != null ? fmtSigned(st.totalRetPct, 2, "%") : "—"}</td>
        <td class="num ${valClass(st.cagrPct)}">${st.cagrPct != null ? fmtSigned(st.cagrPct, 2, "%") : "—"}</td>
        <td class="num val-down">${st.maxDdPct != null ? fmtSigned(st.maxDdPct, 2, "%") : "—"}</td>
        <td class="num">${st.annVolPct != null ? `${st.annVolPct.toFixed(2)}%` : "—"}</td>
      </tr>`)
      .join("");
  };

  const runCompare = async (resetRange = true) => {
    renderCompareChips();
    const stage = document.getElementById("chart-compare");
    if (!stage) return;
    stage.innerHTML = `<div class="chart-empty">正在按需加载所选标的 5 年真实历史分片...</div>`;
    if (!await ensureSymbolsLoaded(compareIds,"compare")) return;
    compareAligned = alignCompareSeries(seriesMap, compareIds);
    if (!compareAligned.validIds.length || compareAligned.rows.length < 2) {
      stage.innerHTML = `<div class="chart-empty">所选标的缺少共同 5 年历史数据，请更换组合。</div>`;
      return;
    }
    const colors = getSeriesColors();
    const seriesConfig = compareAligned.validIds.map((id, i) => ({
      id,
      key: id,
      label: `${getShortName(id, getSymbolLabel(id))} (${id})`,
      color: colors[i % colors.length],
    }));
    if (!compareChart) {
      compareChart = new InteractiveTimeSeriesChart(stage, {
        mode: "normalized",
        seriesConfig,
        onRangeChanged: (s, e) => renderCompareStatsTable(s, e),
      });
    } else {
      compareChart.container = stage;
    }
    compareChart.setData(compareAligned.rows, { resetRange, defaultRange: compareRange, seriesConfig });
  };

  // ==================== H3: DCA & REBALANCE BACKTEST ====================
  const renderBtRows = () => {
    const box = document.getElementById("bt-holdings-rows");
    const sumEl = document.getElementById("bt-weight-sum");
    if (!box) return;
    const choices = getAllSymbolChoices();
    const optsHtml = (selected) =>
      choices.map((c) => `<option value="${escHtml(c.id)}" ${c.id === selected ? "selected" : ""}>${escHtml(c.id)} · ${escHtml(c.label)}</option>`).join("");
    box.innerHTML = btHoldings
      .map(
        (h, i) => `<div class="bt-holding-row">
          <select class="ctrl-select bt-sym" data-bti="${i}" aria-label="回测标的">${optsHtml(h.id)}</select>
          <input class="num-input bt-w" data-bti="${i}" type="number" min="0" max="100" step="5" value="${h.weight}" aria-label="权重百分比" />
          <span class="muted">%</span>
          <button class="ctrl-btn btn-xs btn-danger bt-del" data-bti="${i}" type="button">&times;</button>
        </div>`
      )
      .join("");
    const totalW = btHoldings.reduce((s, h) => s + (Number(h.weight) || 0), 0);
    if (sumEl) {
      sumEl.textContent = `权重合计：${totalW.toFixed(1)}%${Math.abs(totalW - 100) > 0.01 ? "（运行时将自动按比例归一化至 100%）" : ""}`;
      sumEl.className = Math.abs(totalW - 100) > 0.01 ? "sum-status warn" : "sum-status";
    }
  };

  const executeBacktest = async () => {
    const chartEl = document.getElementById("chart-backtest");
    const kpiEl = document.getElementById("bt-kpis");
    const footEl = document.getElementById("foot-backtest");
    if (!chartEl) return;

    const initCap = Number(document.getElementById("bt-init-cap")?.value) || 0;
    const monthly = Number(document.getElementById("bt-monthly")?.value) || 0;
    const freq = document.getElementById("bt-freq")?.value || "quarterly";
    const startDate = document.getElementById("bt-start")?.value || null;
    const endDate = document.getElementById("bt-end")?.value || null;
    const benchmarkId = document.getElementById("bt-bench")?.value || null;

    chartEl.innerHTML = `<div class="chart-empty">正在加载真实历史收盘价并运行回测...</div>`;
    const needed = btHoldings.map((h) => h.id).concat(benchmarkId ? [benchmarkId] : []);
    if (!await ensureSymbolsLoaded(needed,"backtest")) return;

    const res = runPortfolioBacktest({
      seriesMap,
      holdings: btHoldings,
      startDate,
      endDate,
      initialCapital: initCap,
      monthlyContribution: monthly,
      rebalanceFreq: freq,
      benchmarkId,
    });
    lastBtResult = res;

    if (res.error) {
      chartEl.innerHTML = `<div class="chart-empty">${escHtml(res.error)}</div>`;
      if (kpiEl) kpiEl.innerHTML = "";
      return;
    }

    const s = res.summary;
    if (kpiEl) {
      kpiEl.innerHTML = `
        <div class="sim-kpi"><div class="sim-kpi-lbl">累计投入本金</div><div class="sim-kpi-val">¥${fmtNum(s.totalInvested, 0)}</div><div class="muted">初始 ¥${fmtNum(s.initialCapital, 0)} + 定投 ¥${fmtNum(s.totalContributed, 0)}</div></div>
        <div class="sim-kpi"><div class="sim-kpi-lbl">期末模拟市值</div><div class="sim-kpi-val">¥${fmtNum(s.endValue, 0)}</div><div class="muted">${s.benchEndValue != null ? `同现金流基准 ¥${fmtNum(s.benchEndValue, 0)}` : `共 ${s.tradingDays} 个交易日`}</div></div>
        <div class="sim-kpi"><div class="sim-kpi-lbl">绝对收益 / 投入回报</div><div class="sim-kpi-val ${valClass(s.profit)}">${fmtSigned(s.profit, 0)}</div><div class="muted ${valClass(s.totalRetPct)}">${fmtSigned(s.totalRetPct, 2, "%")}</div></div>
        <div class="sim-kpi"><div class="sim-kpi-lbl">年化收益率 (TWR)</div><div class="sim-kpi-val ${valClass(s.cagrPct)}">${s.cagrPct != null ? fmtSigned(s.cagrPct, 2, "%") : "—"}</div><div class="muted">累计 TWR ${fmtSigned(s.twrPct, 2, "%")}</div></div>
        <div class="sim-kpi"><div class="sim-kpi-lbl">最大回撤 (TWR)</div><div class="sim-kpi-val val-down">${fmtSigned(s.maxDdPct, 2, "%")}</div><div class="muted">谷值日 ${escHtml(s.maxDdDate)}</div></div>
        <div class="sim-kpi"><div class="sim-kpi-lbl">年化波动 / 夏普近似</div><div class="sim-kpi-val">${s.annVolPct.toFixed(2)}%</div><div class="muted">Sharpe ${s.sharpe != null ? s.sharpe.toFixed(2) : "—"} · 再平衡 ${s.rebalanceCount} 次</div></div>`;
    }
    renderBacktestChart(chartEl, res);
    if (footEl) {
      footEl.textContent = `区间：${s.startDate} ~ ${s.endDate}（跨市场单边休市日沿用前一交易日收盘价；不含申赎费、税费与滑点；纯历史数学模拟，过往表现不代表未来）。`;
    }
  };

  // ==================== H6: CORRELATION HEATMAP ====================
  const runCorrelation = async () => {
    const stage = document.getElementById("chart-corr");
    const summaryEl = document.getElementById("corr-summary");
    if (!stage) return;
    stage.innerHTML = `<div class="chart-empty">正在加载 11 个跨市场资产历史分片并计算相关性矩阵...</div>`;
    if (!await ensureSymbolsLoaded(CORR_ASSETS.map(a=>a.id),"correlation")) return;
    lastCorrResult = computeCorrelationMatrix(seriesMap, CORR_ASSETS, corrWindow);
    renderCorrelationSvg(stage, lastCorrResult);
    if (summaryEl && lastCorrResult.minPair && lastCorrResult.maxPair) {
      const lo = lastCorrResult.minPair;
      const hi = lastCorrResult.maxPair;
      summaryEl.innerHTML = `
        <span class="temp-chip">最低相关性（分散度最高）<strong style="color:var(--s-2)">${escHtml(lo.a)} / ${escHtml(lo.b)} (r = ${lo.r.toFixed(3)}, N=${lo.n})</strong></span>
        <span class="temp-chip">最高相关性（同向度最高）<strong style="color:var(--s-3)">${escHtml(hi.a)} / ${escHtml(hi.b)} (r = ${hi.r.toFixed(3)}, N=${hi.n})</strong></span>`;
    }
  };

  // ==================== BIND EVENTS ONCE ====================
  const initControls = () => {
    const cmpSel = document.getElementById("cmp-add-select");
    if (cmpSel) {
      cmpSel.innerHTML = `<option value="">+ 添加对比标的...</option>` +
        getAllSymbolChoices().map((c) => `<option value="${escHtml(c.id)}">${escHtml(c.id)} · ${escHtml(c.label)}</option>`).join("");
      cmpSel.addEventListener("change", () => {
        const v = cmpSel.value;
        cmpSel.value = "";
        if (!v || compareIds.includes(v)) return;
        if (compareIds.length >= 6) {
          window.alert("同图最多叠加 6 个标的以保持可读性。");
          return;
        }
        compareIds = [...compareIds, v];
        runCompare(false);
      });
    }

    document.querySelectorAll("[data-cmp-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const list = COMPARE_PRESETS[btn.dataset.cmpPreset];
        if (list) {
          compareIds = [...list];
          runCompare(true);
        }
      });
    });

    document.getElementById("cmp-range-group")?.addEventListener("click", (e) => {
      const btn = e.target.closest(".range-btn");
      if (!btn) return;
      compareRange = btn.dataset.range;
      e.currentTarget.querySelectorAll(".range-btn").forEach((b) => b.classList.toggle("active", b === btn));
      compareChart?.applyRangePreset(compareRange);
    });

    document.getElementById("btn-cmp-log")?.addEventListener("click", (e) => {
      if (!compareChart) return;
      const next = !compareChart.logScale;
      compareChart.toggleLogScale(next);
      e.currentTarget.classList.toggle("active", next);
    });
    document.getElementById("btn-cmp-gap")?.addEventListener("click", (e) => {
      if (!compareChart) return;
      compareChart.cycleGapMode(e.currentTarget);
    });

    document.getElementById("btn-cmp-png")?.addEventListener("click", () => {
      exportContainerSvgToPng(document.getElementById("chart-compare"), `compare-${compareIds.join("-")}.png`, {
        title: `多标的归一化对比：${compareIds.join(" vs ")}`,
      });
    });
    document.getElementById("btn-cmp-csv")?.addEventListener("click", () => {
      if (!compareAligned.validIds.length) return;
      exportCsv(
        `compare-${compareAligned.validIds.join("-")}.csv`,
        ["date", ...compareAligned.validIds],
        compareAligned.rows.map((r) => [r.date, ...compareAligned.validIds.map((id) => r[id] ?? "")])
      );
    });

    // Backtest bindings
    const btRowsBox = document.getElementById("bt-holdings-rows");
    btRowsBox?.addEventListener("change", (e) => {
      const sel = e.target.closest(".bt-sym");
      if (sel) btHoldings[Number(sel.dataset.bti)].id = sel.value;
    });
    btRowsBox?.addEventListener("input", (e) => {
      const inp = e.target.closest(".bt-w");
      if (inp) {
        btHoldings[Number(inp.dataset.bti)].weight = Math.max(0, Number(inp.value) || 0);
        const totalW = btHoldings.reduce((s, h) => s + (Number(h.weight) || 0), 0);
        const sumEl = document.getElementById("bt-weight-sum");
        if (sumEl) {
          sumEl.textContent = `权重合计：${totalW.toFixed(1)}%${Math.abs(totalW - 100) > 0.01 ? "（运行时将自动按比例归一化至 100%）" : ""}`;
          sumEl.className = Math.abs(totalW - 100) > 0.01 ? "sum-status warn" : "sum-status";
        }
      }
    });
    btRowsBox?.addEventListener("click", (e) => {
      const del = e.target.closest(".bt-del");
      if (del && btHoldings.length > 1) {
        btHoldings.splice(Number(del.dataset.bti), 1);
        renderBtRows();
      }
    });
    document.getElementById("btn-bt-add")?.addEventListener("click", () => {
      if (btHoldings.length >= 8) return;
      btHoldings.push({ id: "512890", weight: 10 });
      renderBtRows();
    });
    document.querySelectorAll("[data-bt-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const list = BT_PRESETS[btn.dataset.btPreset];
        if (list) {
          btHoldings = list.map((x) => ({ ...x }));
          renderBtRows();
          executeBacktest();
        }
      });
    });
    document.getElementById("btn-bt-run")?.addEventListener("click", executeBacktest);
    document.getElementById("btn-bt-png")?.addEventListener("click", () => {
      exportContainerSvgToPng(document.getElementById("chart-backtest"), `backtest-${new Date().toISOString().slice(0, 10)}.png`, {
        title: "组合历史定投 / 再平衡回测模拟",
      });
    });
    document.getElementById("btn-bt-csv")?.addEventListener("click", () => {
      if (!lastBtResult || lastBtResult.error) return;
      const r = lastBtResult;
      exportCsv(
        `backtest-${r.summary.startDate}_${r.summary.endDate}.csv`,
        ["日期", "组合市值", "累计投入", "同现金流基准", "TWR回撤(%)"],
        r.dates.map((d, i) => [d, r.equityCurve[i], r.investedCurve[i], r.benchCurve[i] ?? "", r.drawdownCurve[i]])
      );
    });

    // Correlation bindings
    document.getElementById("corr-win-group")?.addEventListener("click", (e) => {
      const btn = e.target.closest(".range-btn");
      if (!btn) return;
      corrWindow = Number(btn.dataset.win) || 252;
      e.currentTarget.querySelectorAll(".range-btn").forEach((b) => b.classList.toggle("active", b === btn));
      runCorrelation();
    });
    document.getElementById("btn-corr-png")?.addEventListener("click", () => {
      exportContainerSvgToPng(document.getElementById("chart-corr"), `correlation-${corrWindow}d.png`, {
        title: `跨资产日收益率相关性矩阵（近 ${corrWindow} 个重合交易日）`,
      });
    });
    document.getElementById("btn-corr-csv")?.addEventListener("click", () => {
      if (!lastCorrResult) return;
      const ids = lastCorrResult.assets.map((a) => a.id);
      exportCsv(
        `correlation-${corrWindow}d.csv`,
        ["资产", ...ids],
        ids.map((id, i) => [id, ...lastCorrResult.matrix[i].map((v) => (v != null ? v.toFixed(3) : ""))])
      );
    });

    // Default backtest start date: 3 years ago
    const startInp = document.getElementById("bt-start");
    if (startInp && !startInp.value) {
      const dt = new Date();
      dt.setUTCFullYear(dt.getUTCFullYear() - 3);
      startInp.value = dt.toISOString().slice(0, 10);
    }

    renderBtRows();
    initMacroCalendar();
  };

  return {
    activate(section) {
      if (!bound) { initControls(); bound = true; }
      if (activated.has(section)) return;
      activated.add(section);
      if (section === "sec-compare") { runCompare(true); runCorrelation(); }
      if (section === "sec-backtest") executeBacktest();
    },
    reset() {
      requests.clear();
      activated.clear();
      seriesMap = {};
      compareAligned = { validIds: [], rows: [] };
      lastBtResult = lastCorrResult = null;
    },
    redrawTheme() {
      if (!activated.size) return;
      if (compareChart && compareAligned.validIds.length) {
        const colors = getSeriesColors();
        compareChart.seriesConfig = compareAligned.validIds.map((id, i) => ({
          id,
          key: id,
          label: `${getShortName(id, getSymbolLabel(id))} (${id})`,
          color: colors[i % colors.length],
        }));
        compareChart.render();
      }
      if (lastBtResult && !lastBtResult.error) renderBacktestChart(document.getElementById("chart-backtest"), lastBtResult);
      if (lastCorrResult) renderCorrelationSvg(document.getElementById("chart-corr"), lastCorrResult);
    },
    getBtHoldings() {
      return btHoldings.map((h) => ({ ...h }));
    },
  };
}
