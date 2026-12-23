/**
 * Global Flow Radar V15.0 — No-Code Strategy Studio & Anti-Overfit 15Y Lab View
 * Lazy-loaded inside #/tab/research (zero first-paint JS bloat).
 * Consumes V13 15Y columnar shards (`docs/data/history_long/*.col.json`) with automatic 5Y fallback,
 * executes backtest + 5x5 sensitivity plateau + rolling Walk-Forward OOS in Web Worker (with main-thread fallback),
 * and exports validated rules directly to Cloud Sentinel JSON.
 */

import { loadLongHistory, loadSymbolHistory } from "../data.js";
import { decodeColumnarBars } from "../columnar.js";
import { escHtml, fmtNum, fmtSigned, getCssVar, getShortName, valClass } from "../format.js";
import { exportCsv } from "../exporter.js";
import { loadLocalJson, saveLocalJson, todayIsoLocal } from "../wealthOs.js";
import { executeQuantJob } from "../workers/quant.worker.js";
import {
  STRATEGY_STORAGE_KEY,
  STRATEGY_TEMPLATES,
  buildSentinelRuleExport,
  normalizeStrategyConfig,
} from "../strategyLab.js";

function cssColor(name, fb) {
  if (typeof document === "undefined" || typeof getComputedStyle === "undefined") return fb;
  return getCssVar(name) || fb;
}

function fmtMoney(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return "—";
  if (Math.abs(n) >= 10000) return `${(n / 10000).toFixed(2)}万`;
  return n.toLocaleString("zh-CN", { maximumFractionDigits: 0 });
}

/**
 * Pure SVG comparing Rule Strategy vs Naive Monthly DCA + Underwater Drawdown panel.
 */
export function buildEquityCompareSvg(bt) {
  if (!bt || bt.error || !bt.series?.dates?.length) {
    return `<div class="chart-empty">${escHtml(bt?.error || "点击上方按钮开始 15 年跨周期验真")}</div>`;
  }
  const { dates, strategy, naiveDca, invested, stratDd, dcaDd } = bt.series;
  const n = dates.length;
  if (n < 2) return `<div class="chart-empty">样本点不足</div>`;

  const W = 720;
  const mainH = 192;
  const ddH = 74;
  const gap = 28;
  const pad = { top: 26, right: 18, bottom: 26, left: 60 };
  const H = pad.top + mainH + gap + ddH + pad.bottom;
  const cw = W - pad.left - pad.right;
  const xAt = (i) => pad.left + (i / (n - 1)) * cw;

  const allVals = [...strategy, ...naiveDca, ...invested];
  const minV = Math.min(...allVals) * 0.95;
  const maxV = Math.max(...allVals) * 1.04;
  const spanV = Math.max(1, maxV - minV);
  const yOf = (v) => pad.top + mainH - ((v - minV) / spanV) * mainH;

  const ddTop = pad.top + mainH + gap;
  const minDd = Math.min(-10, ...stratDd, ...dcaDd) * 1.08;
  const yDd = (v) => ddTop + (Math.min(0, v) / minDd) * ddH;

  const cStrat = cssColor("--s-1", "#CFAF70");
  const cDca = cssColor("--s-2", "#5D9CEC");
  const cInv = cssColor("--text-dim", "#69798F");
  const cDdS = cssColor("--s-4", "#24B38A");
  const cDdD = cssColor("--s-3", "#E05A6A");
  const cGrid = cssColor("--grid", "rgba(150,164,184,0.12)");
  const cTxt = cssColor("--text-sec", "#96A4B8");

  const mkPath = (arr, yFn) =>
    arr.map((v, i) => `${i === 0 ? "M" : "L"}${xAt(i).toFixed(1)},${yFn(v).toFixed(1)}`).join(" ");
  const stratPath = mkPath(strategy, yOf);
  const stratArea = `${stratPath} L${xAt(n - 1).toFixed(1)},${(pad.top + mainH).toFixed(1)} L${xAt(0).toFixed(1)},${(pad.top + mainH).toFixed(1)} Z`;

  const yTicks = [0, 0.25, 0.5, 0.75, 1]
    .map((f) => {
      const val = minV + spanV * f;
      const y = yOf(val).toFixed(1);
      return `<line x1="${pad.left}" y1="${y}" x2="${W - pad.right}" y2="${y}" stroke="${cGrid}" />
              <text x="${pad.left - 6}" y="${(Number(y) + 3).toFixed(1)}" text-anchor="end" fill="${cTxt}" font-size="9.5">${escHtml(fmtMoney(val))}</text>`;
    })
    .join("");

  const xIdxs = [0, Math.floor(n * 0.25), Math.floor(n * 0.5), Math.floor(n * 0.75), n - 1];
  const xTicks = xIdxs
    .map((idx) => `<text x="${xAt(idx).toFixed(1)}" y="${H - 7}" text-anchor="middle" fill="${cTxt}" font-size="9.5">${escHtml(dates[idx].slice(0, 7))}</text>`)
    .join("");

  const ddGrid = [0, 0.5, 1]
    .map((f) => {
      const val = minDd * f;
      const y = yDd(val).toFixed(1);
      return `<line x1="${pad.left}" y1="${y}" x2="${W - pad.right}" y2="${y}" stroke="${cGrid}" />
              <text x="${pad.left - 6}" y="${(Number(y) + 3).toFixed(1)}" text-anchor="end" fill="${cTxt}" font-size="9">${val.toFixed(0)}%</text>`;
    })
    .join("");

  return `<svg class="v15-equity-svg simple-svg" viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="规则策略与机械定投15年净值及水下回撤对比图">
    <text x="${pad.left}" y="14" fill="${cTxt}" font-size="10.5">
      <tspan fill="${cStrat}" font-weight="700">━━ 你的规则策略</tspan>
      <tspan dx="12" fill="${cDca}" font-weight="600">━━ 无脑机械定投</tspan>
      <tspan dx="12" fill="${cInv}">┈┈ 累计投入本金</tspan>
      <tspan dx="14">区间 ${escHtml(bt.startDate)} ~ ${escHtml(bt.endDate)} (${bt.years}年)</tspan>
    </text>
    ${yTicks}
    <path d="${stratArea}" fill="${cStrat}" opacity="0.08" />
    <path d="${mkPath(invested, yOf)}" fill="none" stroke="${cInv}" stroke-width="1.25" stroke-dasharray="4,3" />
    <path d="${mkPath(naiveDca, yOf)}" fill="none" stroke="${cDca}" stroke-width="1.7" opacity="0.88" />
    <path d="${stratPath}" fill="none" stroke="${cStrat}" stroke-width="2.1" />
    <text x="${pad.left}" y="${(ddTop - 9).toFixed(1)}" fill="${cTxt}" font-size="9.5">水下回撤曲线（TWR 口径）：<tspan fill="${cDdS}">绿=规则策略</tspan> · <tspan fill="${cDdD}">红=机械定投</tspan></text>
    ${ddGrid}
    <path d="${mkPath(dcaDd, yDd)}" fill="none" stroke="${cDdD}" stroke-width="1.4" opacity="0.75" />
    <path d="${mkPath(stratDd, yDd)}" fill="none" stroke="${cDdS}" stroke-width="1.7" />
    ${xTicks}
  </svg>`;
}

/**
 * Pure SVG for the 5x5 2D Parameter Sensitivity Plateau Heatmap (Anti-Overfit Check #1).
 */
export function buildPlateauHeatmapSvg(grid) {
  if (!grid || grid.error || !grid.cells?.length) {
    return `<div class="chart-empty">${escHtml(grid?.error || "暂无参数高原矩阵")}</div>`;
  }
  const W = 440;
  const padL = 74;
  const padR = 16;
  const padT = 36;
  const padB = 42;
  const cellW = (W - padL - padR) / 5;
  const cellH = 38;
  const H = padT + 5 * cellH + padB;
  const cTxt = cssColor("--text-sec", "#96A4B8");
  const cMain = cssColor("--text", "#EDF1F7");
  const cAccent = cssColor("--accent", "#CFAF70");

  const rects = [];
  for (let yi = 0; yi < 5; yi++) {
    const y = padT + yi * cellH;
    rects.push(
      `<text x="${padL - 8}" y="${(y + cellH / 2 + 4).toFixed(1)}" text-anchor="end" fill="${cTxt}" font-size="10.5">${escHtml(String(grid.yValues[yi]))}</text>`
    );
    for (let xi = 0; xi < 5; xi++) {
      const cell = grid.cells[yi][xi];
      const x = padL + xi * cellW;
      const d = cell.calmarDelta;
      const fill =
        d >= 0.08
          ? "rgba(36,179,138,0.34)"
          : d >= -0.02 || cell.ddImprovePct >= 1.5
          ? "rgba(36,179,138,0.17)"
          : d >= -0.12
          ? "rgba(207,175,112,0.20)"
          : "rgba(224,90,106,0.24)";
      const stroke = cell.isCenter ? cAccent : "rgba(150,164,184,0.22)";
      const sw = cell.isCenter ? 2.2 : 1;
      const label = `${fmtSigned(cell.calmarDelta, 2)}`;
      const sub = `DD ${cell.maxDdPct.toFixed(0)}%`;
      rects.push(`<g>
        <rect x="${(x + 2).toFixed(1)}" y="${(y + 2).toFixed(1)}" width="${(cellW - 4).toFixed(1)}" height="${(cellH - 4).toFixed(1)}" rx="4" fill="${fill}" stroke="${stroke}" stroke-width="${sw}">
          <title>${escHtml(grid.xLabel)}=${cell.xVal}, ${escHtml(grid.yLabel)}=${cell.yVal} | CAGR ${cell.cagrPct}% | MaxDD ${cell.maxDdPct}% | Calmar Δ ${label}</title>
        </rect>
        <text x="${(x + cellW / 2).toFixed(1)}" y="${(y + 16).toFixed(1)}" text-anchor="middle" fill="${cMain}" font-size="10.5" font-weight="${cell.isCenter ? "700" : "600"}">${escHtml(label)}</text>
        <text x="${(x + cellW / 2).toFixed(1)}" y="${(y + 29).toFixed(1)}" text-anchor="middle" fill="${cTxt}" font-size="9">${escHtml(sub)}</text>
      </g>`);
    }
  }

  const xLabels = grid.xValues
    .map((xv, xi) => `<text x="${(padL + (xi + 0.5) * cellW).toFixed(1)}" y="${padT + 5 * cellH + 16}" text-anchor="middle" fill="${cTxt}" font-size="10.5">${escHtml(String(xv))}</text>`)
    .join("");

  return `<svg class="v15-plateau-svg simple-svg" viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="2D参数敏感度高原热力图">
    <text x="${padL}" y="15" fill="${cMain}" font-size="11" font-weight="700">2D 参数敏感度高原（格内值 = Calmar 相对无脑定投差值）</text>
    <text x="${padL}" y="29" fill="${cTxt}" font-size="9.5">绿块越多越稳健 · 金框为当前参数点 · 稳健格 ${grid.sturdyCount}/${grid.totalCells} (${grid.stabilityScore}%)</text>
    ${rects.join("")}
    ${xLabels}
    <text x="${(padL + (W - padL - padR) / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle" fill="${cTxt}" font-size="10">X轴：${escHtml(grid.xLabel)}  |  Y轴：${escHtml(grid.yLabel)}</text>
  </svg>`;
}

/**
 * Pure HTML builder for the 3-way metrics comparison table.
 */
export function buildCompareMetricsHtml(bt) {
  if (!bt || bt.error) return "";
  const s = bt.strategy;
  const d = bt.naiveDca;
  const b = bt.buyHold;
  const fxBanner = bt.fxAttribution
    ? `<div class="v15-fx-strip">
        <strong>USD/CNY 三维归因（${escHtml(bt.startDate)} ~ ${escHtml(bt.endDate)}）：</strong>
        <span>本币总收益 <strong>${fmtSigned(bt.fxAttribution.localReturnPct, 2, "%")}</strong></span>
        <span>· 汇率贡献 (${bt.fxAttribution.fxStart} &rarr; ${bt.fxAttribution.fxEnd}) <strong class="${valClass(bt.fxAttribution.fxReturnPct)}">${fmtSigned(bt.fxAttribution.fxReturnPct, 2, "%")}</strong></span>
        <span>· 折合 CNY 总收益 <strong>${fmtSigned(bt.fxAttribution.cnyReturnPct, 2, "%")}</strong></span>
      </div>`
    : "";

  return `<div class="table-wrap">
    <table class="data-table compact-table">
      <thead>
        <tr>
          <th>对比策略方案</th>
          <th class="num">累计投入</th>
          <th class="num">期末净值</th>
          <th class="num">累计收益率</th>
          <th class="num">TWR 年化 (CAGR)</th>
          <th class="num">最大回撤</th>
          <th class="num">夏普 / 卡尔玛</th>
          <th class="num">最长水下修复</th>
          <th class="num">成交次数 / 费用与分红</th>
        </tr>
      </thead>
      <tbody>
        <tr class="v14-row-alloc">
          <td><strong>你的规则策略</strong> <span class="badge badge-ok">${bt.config.mode === "regime_switch" ? "趋势轮动" : "智能定投"}</span></td>
          <td class="num mono">${fmtMoney(s.totalInvested)}</td>
          <td class="num mono"><strong>${fmtMoney(s.finalValue)}</strong></td>
          <td class="num mono ${valClass(s.totalReturnPct)}"><strong>${fmtSigned(s.totalReturnPct, 2, "%")}</strong></td>
          <td class="num mono ${valClass(s.cagrPct)}"><strong>${fmtSigned(s.cagrPct, 2, "%")}</strong></td>
          <td class="num mono val-down"><strong>${s.maxDrawdownPct.toFixed(2)}%</strong></td>
          <td class="num mono">${s.sharpe.toFixed(2)} / <strong>${s.calmar.toFixed(2)}</strong></td>
          <td class="num mono">${s.longestUnderwaterMonths} 月</td>
          <td class="num muted">买${s.buyCount}/调${s.trimCount} · 费${fmtMoney(s.feesPaid)} · 息${fmtMoney(s.dividendsReinvested)}</td>
        </tr>
        <tr>
          <td><strong>无脑等额定期定投</strong> <span class="badge badge-neutral">同现金流基准</span></td>
          <td class="num mono">${fmtMoney(d.totalInvested)}</td>
          <td class="num mono">${fmtMoney(d.finalValue)}</td>
          <td class="num mono ${valClass(d.totalReturnPct)}">${fmtSigned(d.totalReturnPct, 2, "%")}</td>
          <td class="num mono ${valClass(d.cagrPct)}">${fmtSigned(d.cagrPct, 2, "%")}</td>
          <td class="num mono val-down">${d.maxDrawdownPct.toFixed(2)}%</td>
          <td class="num mono">${d.sharpe.toFixed(2)} / ${d.calmar.toFixed(2)}</td>
          <td class="num mono">${d.longestUnderwaterMonths} 月</td>
          <td class="num muted">按月机械投入 · 息${fmtMoney(d.dividendsReinvested)}</td>
        </tr>
        <tr>
          <td>期初一次性买入持有 <span class="badge badge-neutral">纯标的走势</span></td>
          <td class="num mono">${fmtMoney(b.totalInvested)}</td>
          <td class="num mono">${fmtMoney(b.finalValue)}</td>
          <td class="num mono ${valClass(b.totalReturnPct)}">${fmtSigned(b.totalReturnPct, 2, "%")}</td>
          <td class="num mono ${valClass(b.cagrPct)}">${fmtSigned(b.cagrPct, 2, "%")}</td>
          <td class="num mono val-down">${b.maxDrawdownPct.toFixed(2)}%</td>
          <td class="num mono">${b.sharpe.toFixed(2)} / ${b.calmar.toFixed(2)}</td>
          <td class="num mono">${b.longestUnderwaterMonths} 月</td>
          <td class="num muted">全程满仓参照</td>
        </tr>
      </tbody>
    </table>
  </div>${fxBanner}`;
}

/**
 * Pure HTML builder for Rolling Walk-Forward Out-of-Sample table (Anti-Overfit Check #2).
 */
export function buildWalkForwardTableHtml(wf) {
  if (!wf || wf.error || !wf.folds?.length) {
    return `<div class="chart-empty">${escHtml(wf?.error || "暂无样本外滚动验证结果")}</div>`;
  }
  const rows = wf.folds
    .map(
      (f) => `<tr>
      <td class="num muted">#${f.foldIndex}</td>
      <td class="mono">${escHtml(f.trainPeriod)}</td>
      <td><code>${escHtml(f.chosenParams)}</code></td>
      <td class="num mono">${f.trainCalmar.toFixed(2)}</td>
      <td class="mono"><strong>${escHtml(f.testPeriod)}</strong></td>
      <td class="num mono ${valClass(f.oosStratRetPct)}">${fmtSigned(f.oosStratRetPct, 2, "%")}</td>
      <td class="num mono ${valClass(f.oosDcaRetPct)}">${fmtSigned(f.oosDcaRetPct, 2, "%")}</td>
      <td class="num mono">${f.oosStratDdPct.toFixed(1)}% vs ${f.oosDcaDdPct.toFixed(1)}%</td>
      <td><span class="badge ${f.oosBeatDca ? "badge-ok" : "badge-warn"}">${f.oosBeatDca ? "样本外达标" : "落后基准"}</span></td>
    </tr>`
    )
    .join("");

  const decayTxt =
    wf.decayRatioPct != null
      ? `样本外卡尔玛保持率 <strong>${wf.decayRatioPct}%</strong>（训练均值 ${wf.avgTrainCalmar} &rarr; 样本外均值 ${wf.avgOosCalmar}）`
      : `样本外平均卡尔玛 <strong>${wf.avgOosCalmar}</strong>`;

  return `<div class="v15-wf-summary">
    <span>滚动方案：<strong>${wf.trainYears}年训练 &rarr; 1年未知样本外实考</strong>（共 ${wf.foldCount} 折）</span>
    <span>· 样本外胜率 <strong>${wf.winCount}/${wf.foldCount} (${wf.oosWinRatePct}%)</strong></span>
    <span>· ${decayTxt}</span>
    <span>· 样本外平均减缓回撤 <strong class="${valClass(wf.avgOosDdSaved)}">${fmtSigned(wf.avgOosDdSaved, 2, "%")}</strong></span>
  </div>
  <div class="table-wrap">
    <table class="data-table compact-table">
      <thead>
        <tr>
          <th class="num">折</th>
          <th>训练窗口 (仅用于选参)</th>
          <th>训练集入选参数</th>
          <th class="num">训练Calmar</th>
          <th>样本外实考年 (完全冻结)</th>
          <th class="num">策略收益</th>
          <th class="num">机械定投</th>
          <th class="num">样本外回撤对照</th>
          <th>实考判定</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  </div>`;
}

export function initStrategyLabView(deps = {}) {
  const host = document.getElementById("sec-v15-strategy-lab");
  if (!host) return { activate() {}, redrawTheme() {}, reload() {} };

  let config = normalizeStrategyConfig(loadLocalJson(STRATEGY_STORAGE_KEY, null));
  let activated = false;
  let lastResult = null;
  let lastMeta = { sourceTag: "", barCount: 0, divCount: 0 };
  let worker = null;
  let workerBroken = false;
  let reqCounter = 0;
  let activeRunSeq = 0;

  const $ = (id) => document.getElementById(id);

  function saveConfig() {
    saveLocalJson(STRATEGY_STORAGE_KEY, config);
  }

  function runInWorkerOrMain(payload) {
    if (typeof Worker === "undefined" || workerBroken || window.location?.protocol === "file:") {
      return Promise.resolve({ ...executeQuantJob("strategy_lab", payload), engine: "main" });
    }
    return new Promise((resolve) => {
      try {
        if (!worker) {
          worker = new Worker(new URL("../workers/quant.worker.js", import.meta.url), { type: "module" });
        }
        const myId = ++reqCounter;
        const onMsg = (ev) => {
          if (ev.data?.reqId !== myId) return;
          worker.removeEventListener("message", onMsg);
          worker.removeEventListener("error", onErr);
          if (ev.data.ok) resolve(ev.data.result);
          else resolve({ ...executeQuantJob("strategy_lab", payload), engine: "main" });
        };
        const onErr = () => {
          workerBroken = true;
          try { worker.terminate(); } catch (_) {}
          worker = null;
          resolve({ ...executeQuantJob("strategy_lab", payload), engine: "main" });
        };
        worker.addEventListener("message", onMsg);
        worker.addEventListener("error", onErr);
        worker.postMessage({ reqId: myId, task: "strategy_lab", payload });
      } catch (_) {
        workerBroken = true;
        resolve({ ...executeQuantJob("strategy_lab", payload), engine: "main" });
      }
    });
  }

  function populateSymbolSelect() {
    const sel = $("v15-sym-select");
    if (!sel) return;
    const catalog = deps.getCatalog?.();
    const list = catalog && catalog.size
      ? Array.from(catalog.values())
      : [
          { id: "510300", name: "华泰柏瑞沪深300ETF" },
          { id: "SPY", name: "标普500ETF" },
          { id: "QQQ", name: "纳指100ETF" },
          { id: "GLD", name: "黄金现货ETF" },
          { id: "511010", name: "国债5年期ETF" },
          { id: "512890", name: "红利低波ETF" },
        ];
    if (sel.options.length === list.length) {
      sel.value = config.symbol;
      return;
    }
    sel.innerHTML = list
      .map((it) => `<option value="${escHtml(it.id)}">${escHtml(it.id)} · ${escHtml(getShortName(it.id) || it.name)}</option>`)
      .join("");
    if (!list.some((x) => x.id === config.symbol)) config.symbol = list[0]?.id || "510300";
    sel.value = config.symbol;
  }

  function syncControlsFromConfig() {
    populateSymbolSelect();
    const setVal = (id, v) => { const el = $(id); if (el) el.value = String(v); };
    const setChk = (id, v) => { const el = $(id); if (el) el.checked = Boolean(v); };
    setVal("v15-sym-select", config.symbol);
    setVal("v15-mode", config.mode);
    setVal("v15-combinator", config.combinator);
    setVal("v15-horizon", config.horizonYears);
    setVal("v15-init-cap", config.initialCapital);
    setVal("v15-monthly", config.monthlyCash);
    setVal("v15-fee-bps", config.feeBps);
    setChk("v15-reinvest", config.reinvestDivs);
    setChk("v15-use-dd", config.useDrawdown);
    setVal("v15-dd-pct", config.ddThreshPct);
    setChk("v15-use-rsi", config.useRsi);
    setVal("v15-rsi-val", config.rsiThresh);
    setChk("v15-use-ma", config.useMa);
    setVal("v15-ma-win", config.maWindow);
    setChk("v15-use-boll", config.useBoll);
    setChk("v15-use-pct3y", config.usePct3y);
    setVal("v15-pct3y-val", config.pct3yThresh);
    setVal("v15-deploy-pct", config.deployFracPct);
    setVal("v15-cooldown", config.cooldownDays);
    setChk("v15-use-overheat", config.useOverheatExit);
    setVal("v15-overheat-rsi", config.overheatRsi);
    setVal("v15-overheat-ma", config.overheatMaPct);
    host.querySelectorAll("[data-v15-tpl]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.v15Tpl === config.templateId);
    });
  }

  function readControlsIntoConfig() {
    const num = (id, fb) => {
      const v = Number($(id)?.value);
      return Number.isFinite(v) ? v : fb;
    };
    const chk = (id) => Boolean($(id)?.checked);
    config = normalizeStrategyConfig({
      ...config,
      symbol: $("v15-sym-select")?.value || config.symbol,
      mode: $("v15-mode")?.value || config.mode,
      combinator: $("v15-combinator")?.value || config.combinator,
      horizonYears: num("v15-horizon", config.horizonYears),
      initialCapital: num("v15-init-cap", config.initialCapital),
      monthlyCash: num("v15-monthly", config.monthlyCash),
      feeBps: num("v15-fee-bps", config.feeBps),
      reinvestDivs: chk("v15-reinvest"),
      useDrawdown: chk("v15-use-dd"),
      ddThreshPct: num("v15-dd-pct", config.ddThreshPct),
      useRsi: chk("v15-use-rsi"),
      rsiThresh: num("v15-rsi-val", config.rsiThresh),
      useMa: chk("v15-use-ma"),
      maWindow: num("v15-ma-win", config.maWindow),
      useBoll: chk("v15-use-boll"),
      usePct3y: chk("v15-use-pct3y"),
      pct3yThresh: num("v15-pct3y-val", config.pct3yThresh),
      deployFracPct: num("v15-deploy-pct", config.deployFracPct),
      cooldownDays: num("v15-cooldown", config.cooldownDays),
      useOverheatExit: chk("v15-use-overheat"),
      overheatRsi: num("v15-overheat-rsi", config.overheatRsi),
      overheatMaPct: num("v15-overheat-ma", config.overheatMaPct),
    });
    saveConfig();
  }

  function renderResult(res) {
    if (!res) return;
    const { backtest: bt, plateau, walkForward: wf, engine } = res;
    const setTxt = (id, t) => { const el = $(id); if (el) el.textContent = t; };

    const srcBadge = $("v15-source-badge");
    if (srcBadge) {
      srcBadge.textContent = `${lastMeta.sourceTag} · ${lastMeta.barCount} 日线 · ${engine === "worker" ? "Web Worker 并行" : "主线程"}`;
      srcBadge.className = "badge badge-ok";
    }

    if (bt?.error) {
      setTxt("v15-kpi-cagr", "—");
      setTxt("v15-kpi-dd", "—");
      setTxt("v15-kpi-plateau", "—");
      setTxt("v15-kpi-wf", "—");
      const eqHost = $("v15-equity-host");
      if (eqHost) eqHost.innerHTML = `<div class="chart-empty">${escHtml(bt.error)}</div>`;
      return;
    }

    setTxt("v15-kpi-cagr", `${fmtSigned(bt.strategy.cagrPct, 2, "%")} (vs ${fmtSigned(bt.naiveDca.cagrPct, 2, "%")})`);
    setTxt("v15-kpi-dd", `${bt.strategy.maxDrawdownPct.toFixed(1)}% (${fmtSigned(bt.drawdownImprovementPct, 1, "%")})`);
    setTxt("v15-kpi-plateau", plateau && !plateau.error ? `${plateau.stabilityScore}/100 · ${plateau.sturdyCount}/25格` : "—");
    setTxt("v15-kpi-wf", wf && !wf.error ? `${wf.oosWinRatePct}% (${wf.winCount}/${wf.foldCount}折)` : "样本不足");

    const verd = $("v15-plateau-verdict");
    if (verd && plateau?.verdict) {
      verd.textContent = plateau.verdict.label;
      verd.className = `badge badge-${plateau.verdict.level}`;
    }

    const eqHost = $("v15-equity-host");
    if (eqHost) eqHost.innerHTML = buildEquityCompareSvg(bt);

    const platHost = $("v15-plateau-host");
    if (platHost) platHost.innerHTML = buildPlateauHeatmapSvg(plateau);

    const metHost = $("v15-metrics-host");
    if (metHost) metHost.innerHTML = buildCompareMetricsHtml(bt);

    const wfHost = $("v15-wf-host");
    if (wfHost) wfHost.innerHTML = buildWalkForwardTableHtml(wf);
  }

  async function runLab() {
    readControlsIntoConfig();
    const seq = ++activeRunSeq;
    const eqHost = $("v15-equity-host");
    if (eqHost) eqHost.innerHTML = `<div class="chart-empty">正在加载 ${escHtml(config.symbol)} 15 年列式日线并在 Web Worker 中执行回测、25 点参数高原与滚动样本外实考...</div>`;

    let bars = [];
    let divs = [];
    let sourceTag = "5Y 历史";

    const longShard = await loadLongHistory(config.symbol);
    if (seq !== activeRunSeq) return;

    if (longShard?.c?.length) {
      bars = decodeColumnarBars(longShard);
      divs = Array.isArray(longShard.divs) ? longShard.divs : [];
      sourceTag = `15Y 列式湖 (${bars[0]?.[0]?.slice(0, 4) || ""}~${bars[bars.length - 1]?.[0]?.slice(0, 4) || ""})`;
    } else {
      const shortHist = await loadSymbolHistory(config.symbol);
      if (seq !== activeRunSeq) return;
      bars = shortHist?.bars || [];
      sourceTag = "5Y 日线快照";
    }

    const catItem = deps.getCatalog?.()?.get(config.symbol);
    const isUsd = Boolean(
      catItem &&
        (catItem.market === "US" || ["美股", "美债", "商品"].includes(catItem.region)) &&
        !/^\d{6}$/.test(config.symbol)
    );
    let fxBars = null;
    if (isUsd) {
      const fxShard = await loadLongHistory("USDCNY");
      if (fxShard?.c?.length) fxBars = decodeColumnarBars(fxShard);
      else fxBars = (await loadSymbolHistory("USDCNY"))?.bars || null;
      if (seq !== activeRunSeq) return;
    }

    lastMeta = { sourceTag, barCount: bars.length, divCount: divs.length };
    const result = await runInWorkerOrMain({
      bars,
      divs,
      fxBars,
      currency: isUsd ? "USD" : "CNY",
      config,
    });
    if (seq !== activeRunSeq) return;
    lastResult = result;
    renderResult(result);
  }

  host.addEventListener("click", (e) => {
    const tplBtn = e.target.closest("[data-v15-tpl]");
    if (tplBtn) {
      const id = tplBtn.dataset.v15Tpl;
      if (STRATEGY_TEMPLATES[id]) {
        config = normalizeStrategyConfig({ ...STRATEGY_TEMPLATES[id].config, templateId: id });
        saveConfig();
        syncControlsFromConfig();
        runLab();
      }
      return;
    }

    if (e.target.closest("#btn-v15-run")) {
      runLab();
      return;
    }

    if (e.target.closest("#btn-v15-export-sentinel")) {
      readControlsIntoConfig();
      const payload = buildSentinelRuleExport(config, deps.getLatest?.());
      const jsonStr = JSON.stringify(payload, null, 2);
      const box = $("v15-sentinel-export-box");
      if (box) {
        box.textContent = jsonStr;
        box.classList.remove("hidden");
      }
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(jsonStr).catch(() => {});
      }
      const msg = $("v15-toast");
      if (msg) {
        msg.textContent = `已生成 ${config.symbol} 的云端哨兵规则 JSON（已复制到剪贴板，可直接粘贴至 config/sentinel_rules.json）。`;
        msg.classList.remove("hidden");
      }
      return;
    }

    if (e.target.closest("#btn-v15-export-csv")) {
      const s = lastResult?.backtest?.series;
      if (!s?.dates?.length) return;
      exportCsv(
        `strategy-lab-${config.symbol}-${todayIsoLocal()}.csv`,
        ["日期", "规则策略净值", "机械定投净值", "累计投入本金", "策略回撤(%)", "定投回撤(%)"],
        s.dates.map((d, i) => [d, s.strategy[i], s.naiveDca[i], s.invested[i], s.stratDd[i], s.dcaDd[i]])
      );
    }
  });

  host.addEventListener("change", (e) => {
    if (e.target.id === "v15-sym-select" || e.target.id === "v15-mode" || e.target.id === "v15-horizon") {
      runLab();
    }
  });

  return {
    activate() {
      syncControlsFromConfig();
      if (!activated) {
        activated = true;
        runLab();
      }
    },
    reload() {
      config = normalizeStrategyConfig(loadLocalJson(STRATEGY_STORAGE_KEY, null));
      syncControlsFromConfig();
      if (activated) runLab();
    },
    redrawTheme() {
      if (lastResult) renderResult(lastResult);
    },
  };
}
