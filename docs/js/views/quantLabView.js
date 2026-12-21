/**
 * Global Flow Radar V8.0 — Institutional Quant Lab View
 * Powers three pure-math, zero-CDN research stations inside `#panel-research`:
 *   1. Risk Parity X-Ray (Empirical Covariance MRC / CRC vs Nominal Weight)
 *   2. Bond Duration + Convexity Nonlinear Pricing & Static Carry Breakeven Simulator
 *   3. Real 5Y Crisis Episode Replay + Block-Bootstrap Monte Carlo Wealth Fan Chart
 */

import { loadSymbolHistory } from "../data.js";
import { badgeHtml, escHtml, fmtNum, fmtSigned, getCssVar, getShortName, isValidNum, valClass } from "../format.js";
import { attachSimpleHover, computeNiceTicks } from "../chartUtils.js";
import {
  computeBondDurationConvexity,
  computeRiskAttribution,
  runBlockBootstrapMC,
  runCrisisReplay,
} from "../quantLab.js";

export const RISK_PRESETS = {
  bond70: [
    { id: "510300", weight: 15 },
    { id: "SPY", weight: 15 },
    { id: "511010", weight: 50 },
    { id: "511090", weight: 20 },
  ],
  balanced50: [
    { id: "511010", weight: 50 },
    { id: "510300", weight: 20 },
    { id: "SPY", weight: 20 },
    { id: "GLD", weight: 10 },
  ],
  allweather: [
    { id: "510300", weight: 15 },
    { id: "SPY", weight: 15 },
    { id: "511010", weight: 30 },
    { id: "511090", weight: 25 },
    { id: "GLD", weight: 15 },
  ],
  equal4: [
    { id: "510300", weight: 25 },
    { id: "SPY", weight: 25 },
    { id: "511010", weight: 25 },
    { id: "GLD", weight: 25 },
  ],
};

function cssColor(name, fallback) {
  if (typeof document === "undefined" || typeof getComputedStyle === "undefined") return fallback;
  return getCssVar(name) || fallback;
}

// ============================================================================
// PURE HTML & SVG BUILDERS (Exported for Node unit tests)
// ============================================================================

export function buildRiskParitySvg(res) {
  if (!res || res.error || !res.items?.length) {
    return `<div class="chart-empty">${escHtml(res?.error || "暂无风险归因数据")}</div>`;
  }
  const items = res.items;
  const W = 560;
  const rowH = 44;
  const pad = { top: 28, right: 56, bottom: 18, left: 122 };
  const H = pad.top + items.length * rowH + pad.bottom;
  const cw = W - pad.left - pad.right;
  const maxPct = Math.max(50, ...items.flatMap((x) => [x.weightPct, x.riskSharePct]));

  const cBlue = cssColor("--s-2", "#38BDF8");
  const cGold = cssColor("--s-1", "#F0B90B");
  const cRed = cssColor("--s-3", "#F6465D");
  const textColor = cssColor("--text-sec", "#848E9C");
  const mainText = cssColor("--text", "#EAECEF");
  const gridColor = cssColor("--grid", "rgba(132,142,156,0.14)");

  const xOf = (pct) => pad.left + (Math.max(0, pct) / maxPct) * cw;
  const gridLines = [0, 25, 50, 75, 100]
    .filter((v) => v <= maxPct + 1)
    .map((v) => {
      const x = xOf(v).toFixed(1);
      return `<line x1="${x}" y1="${pad.top - 4}" x2="${x}" y2="${H - pad.bottom}" stroke="${gridColor}" />
              <text x="${x}" y="${H - 4}" text-anchor="middle" fill="${textColor}" font-size="9.5">${v}%</text>`;
    })
    .join("");

  const bars = items
    .map((it, idx) => {
      const y0 = pad.top + idx * rowH;
      const wBar = Math.max(2, xOf(it.weightPct) - pad.left);
      const rBar = Math.max(2, xOf(it.riskSharePct) - pad.left);
      const rColor = it.riskSharePct >= 45 ? cRed : cGold;
      return `
        <text x="${pad.left - 8}" y="${(y0 + 17).toFixed(1)}" text-anchor="end" fill="${mainText}" font-size="11" font-weight="600">${escHtml(getShortName(it.id))}</text>
        <text x="${pad.left - 8}" y="${(y0 + 30).toFixed(1)}" text-anchor="end" fill="${textColor}" font-size="9.5">${escHtml(it.id)} · σ ${it.annVolPct.toFixed(1)}%</text>
        <rect x="${pad.left}" y="${(y0 + 6).toFixed(1)}" width="${wBar.toFixed(1)}" height="11" rx="2" fill="${cBlue}" opacity="0.85" />
        <text x="${(pad.left + wBar + 5).toFixed(1)}" y="${(y0 + 15).toFixed(1)}" fill="${cBlue}" font-size="10">${it.weightPct.toFixed(1)}%</text>
        <rect x="${pad.left}" y="${(y0 + 20).toFixed(1)}" width="${rBar.toFixed(1)}" height="11" rx="2" fill="${rColor}" opacity="0.9" />
        <text x="${(pad.left + rBar + 5).toFixed(1)}" y="${(y0 + 29).toFixed(1)}" fill="${rColor}" font-size="10" font-weight="600">${it.riskSharePct.toFixed(1)}%</text>`;
    })
    .join("");

  return `
    <svg class="risk-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="组合名义权重与真实风险贡献对比">
      <g transform="translate(${pad.left}, 14)">
        <rect width="10" height="8" y="-7" rx="1" fill="${cBlue}" />
        <text x="14" y="0" fill="${textColor}" font-size="10">名义资金权重 (%)</text>
        <rect x="115" width="10" height="8" y="-7" rx="1" fill="${cGold}" />
        <text x="129" y="0" fill="${textColor}" font-size="10">真实风险贡献占比 (CRC %)</text>
      </g>
      ${gridLines}
      ${bars}
    </svg>`;
}

export function buildBondConvexitySvg(sim) {
  if (!sim?.buckets?.length) return `<div class="chart-empty">暂无债券久期模拟数据</div>`;
  const W = 580;
  const H = 250;
  const pad = { top: 28, right: 20, bottom: 32, left: 52 };
  const cw = W - pad.left - pad.right;
  const ch = H - pad.top - pad.bottom;

  const shifts = sim.shifts;
  const allPct = sim.buckets.flatMap((b) => b.curvePoints.map((p) => p.pct));
  const yTicks = computeNiceTicks(Math.min(...allPct), Math.max(...allPct), 5);
  const xOf = (bp) => pad.left + ((bp - shifts[0]) / Math.max(1, shifts[shifts.length - 1] - shifts[0])) * cw;
  const yOf = (v) => pad.top + ch - ((v - yTicks.min) / Math.max(1e-6, yTicks.max - yTicks.min)) * ch;

  const gridColor = cssColor("--grid", "rgba(132,142,156,0.14)");
  const textColor = cssColor("--text-sec", "#848E9C");
  const colors = [
    cssColor("--s-4", "#0ECB81"),
    cssColor("--s-2", "#38BDF8"),
    cssColor("--s-1", "#F0B90B"),
    cssColor("--s-3", "#F6465D"),
  ];

  const yGrid = yTicks.ticks
    .map((v) => {
      const y = yOf(v);
      return `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="${gridColor}" />
              <text x="${pad.left - 7}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="${textColor}" font-size="10">${v > 0 ? "+" : ""}${v.toFixed(0)}%</text>`;
    })
    .join("");

  const xAxisMarks = [-150, -100, -50, 0, 50, 100, 150, 200]
    .map((bp) => {
      const x = xOf(bp).toFixed(1);
      return `<line x1="${x}" y1="${pad.top}" x2="${x}" y2="${pad.top + ch}" stroke="${gridColor}" />
              <text x="${x}" y="${H - 9}" text-anchor="middle" fill="${textColor}" font-size="9.5">${bp > 0 ? "+" : ""}${bp}bp</text>`;
    })
    .join("");

  const zeroY = yOf(0).toFixed(1);
  const zeroX = xOf(0).toFixed(1);
  const shockX = xOf(sim.shockBp).toFixed(1);

  const lines = sim.buckets
    .map((b, i) => {
      const col = colors[i % colors.length];
      const pts = b.curvePoints.map((p) => `${xOf(p.bp).toFixed(1)},${yOf(p.pct).toFixed(1)}`).join(" ");
      const sx = xOf(sim.shockBp).toFixed(1);
      const sy = yOf(b.priceChgPct).toFixed(1);
      return `<polyline fill="none" stroke="${col}" stroke-width="2" points="${pts}" />
              <circle cx="${sx}" cy="${sy}" r="3.8" fill="${col}" stroke="#0b1018" stroke-width="1.2" />`;
    })
    .join("");

  let lx = pad.left;
  const legend = sim.buckets
    .map((b, i) => {
      const col = colors[i % colors.length];
      const lbl = `${b.tenor} (D≈${b.modDuration})`;
      const s = `<line x1="${lx}" y1="11" x2="${lx + 10}" y2="11" stroke="${col}" stroke-width="2.2" />
                 <text x="${lx + 14}" y="14.5" fill="${textColor}" font-size="9.8">${escHtml(lbl)}</text>`;
      lx += 118;
      return s;
    })
    .join("");

  return `
    <svg class="bond-conv-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="不同久期国债利率变动与净值非线性变化曲线">
      ${legend}
      ${yGrid}
      ${xAxisMarks}
      <line x1="${pad.left}" y1="${zeroY}" x2="${W - pad.right}" y2="${zeroY}" stroke="${textColor}" stroke-dasharray="4 3" opacity="0.55" />
      <line x1="${zeroX}" y1="${pad.top}" x2="${zeroX}" y2="${pad.top + ch}" stroke="${textColor}" stroke-dasharray="4 3" opacity="0.4" />
      <line x1="${shockX}" y1="${pad.top}" x2="${shockX}" y2="${pad.top + ch}" stroke="${cssColor("--accent", "#F0B90B")}" stroke-width="1.4" opacity="0.85" />
      <text x="${shockX}" y="${pad.top + 11}" text-anchor="${sim.shockBp > 100 ? "end" : "start"}" dx="${sim.shockBp > 100 ? -4 : 4}" fill="${cssColor("--accent", "#F0B90B")}" font-size="9.8" font-weight="700">当前模拟 ${sim.shockBp > 0 ? "+" : ""}${sim.shockBp}bp</text>
      ${lines}
    </svg>`;
}

export function buildBondConvexityTableHtml(sim) {
  if (!sim?.buckets?.length) return "";
  return sim.buckets
    .map(
      (b) => `
      <tr>
        <td><strong>${escHtml(b.name)}</strong><div class="cell-code">修正久期 ${b.modDuration} · 凸性 ${b.convexity}</div></td>
        <td class="num">${fmtNum(b.baseYield, 3, "%")}</td>
        <td class="num ${valClass(b.priceChgPct)}"><strong>${fmtSigned(b.priceChgPct, 2, "%")}</strong></td>
        <td class="num muted">${fmtSigned(b.convexityBonusPct, 2, "%")}</td>
        <td class="num ${valClass(b.totalRetPct)}">${fmtSigned(b.totalRetPct, 2, "%")}</td>
        <td class="num">${b.breakevenMonths > 0 ? `<strong>${fmtNum(b.breakevenMonths, 1)} 月</strong>` : "无浮亏"}</td>
      </tr>`
    )
    .join("");
}

export function buildCrisisTableHtml(episodes) {
  const list = Array.isArray(episodes) ? episodes : [];
  if (!list.length) return `<tr><td colspan="5" class="empty-cell">暂无历史危机回放数据</td></tr>`;
  return list
    .map(
      (ep) => `
      <tr>
        <td><strong>${escHtml(ep.name)}</strong><div class="cell-code">${escHtml(ep.start)} ~ ${escHtml(ep.end)} · ${escHtml(ep.note)}</div></td>
        <td class="num">${ep.available ? `${ep.tradingDays} 日` : "样本缺"}</td>
        <td class="num ${valClass(ep.portRetPct)}"><strong>${isValidNum(ep.portRetPct) ? fmtSigned(ep.portRetPct, 2, "%") : "—"}</strong></td>
        <td class="num val-down">${isValidNum(ep.maxDdPct) ? fmtSigned(ep.maxDdPct, 2, "%") : "—"}</td>
        <td class="num ${valClass(ep.benchRetPct)}">${isValidNum(ep.benchRetPct) ? fmtSigned(ep.benchRetPct, 2, "%") : "—"}</td>
      </tr>`
    )
    .join("");
}

export function buildMcFanSvg(mc) {
  if (!mc || mc.error || !mc.bands?.p50?.length) {
    return { html: `<div class="chart-empty">${escHtml(mc?.error || "暂无蒙特卡洛路径数据")}</div>`, xPos: [] };
  }
  const W = 600;
  const H = 250;
  const pad = { top: 26, right: 18, bottom: 28, left: 66 };
  const cw = W - pad.left - pad.right;
  const ch = H - pad.top - pad.bottom;

  const { p10, p25, p50, p75, p90 } = mc.bands;
  const n = p50.length;
  const allVals = [...p10, ...p90, ...mc.investedLine];
  const yTicks = computeNiceTicks(Math.min(...allVals), Math.max(...allVals), 5);
  const xPos = p50.map((_, i) => pad.left + (i / Math.max(1, n - 1)) * cw);
  const yOf = (v) => pad.top + ch - ((v - yTicks.min) / Math.max(1, yTicks.max - yTicks.min)) * ch;

  const gridColor = cssColor("--grid", "rgba(132,142,156,0.14)");
  const textColor = cssColor("--text-sec", "#848E9C");
  const cGold = cssColor("--s-1", "#F0B90B");
  const cBlue = cssColor("--s-2", "#38BDF8");

  const poly = (upper, lower) => {
    const up = upper.map((v, i) => `${xPos[i].toFixed(1)},${yOf(v).toFixed(1)}`).join(" ");
    const dn = lower.map((v, i) => `${xPos[i].toFixed(1)},${yOf(v).toFixed(1)}`).reverse().join(" ");
    return `${up} ${dn}`;
  };
  const line = (arr) => arr.map((v, i) => `${xPos[i].toFixed(1)},${yOf(v).toFixed(1)}`).join(" ");

  const fmtYuan = (v) => (v >= 10000 ? `${(v / 10000).toFixed(1)}万` : `${Math.round(v)}`);
  const yGrid = yTicks.ticks
    .map((v) => {
      const y = yOf(v);
      return `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="${gridColor}" />
              <text x="${pad.left - 7}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="${textColor}" font-size="9.8">¥${fmtYuan(v)}</text>`;
    })
    .join("");

  const step = Math.max(1, Math.floor((n - 1) / 5));
  const xLabels = [];
  for (let i = 0; i < n; i += step) {
    xLabels.push(`<text x="${xPos[i].toFixed(1)}" y="${H - 7}" text-anchor="middle" fill="${textColor}" font-size="9.5">${escHtml(mc.monthLabels[i])}</text>`);
  }
  if ((n - 1) % step !== 0) {
    xLabels.push(`<text x="${xPos[n - 1].toFixed(1)}" y="${H - 7}" text-anchor="end" fill="${textColor}" font-size="9.5">${escHtml(mc.monthLabels[n - 1])}</text>`);
  }

  const html = `
    <svg class="simple-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Block-Bootstrap 蒙特卡洛净值分布扇形图">
      <g transform="translate(${pad.left}, 13)">
        <rect width="10" height="7" y="-6" fill="${cBlue}" opacity="0.22" />
        <text x="14" y="0" fill="${textColor}" font-size="9.5">P10–P90 区间</text>
        <rect x="92" width="10" height="7" y="-6" fill="${cBlue}" opacity="0.45" />
        <text x="106" y="0" fill="${textColor}" font-size="9.5">P25–P75 核心区</text>
        <line x1="194" y1="-2" x2="206" y2="-2" stroke="${cGold}" stroke-width="2.2" />
        <text x="210" y="0" fill="${textColor}" font-size="9.5">P50 中位路径</text>
        <line x1="286" y1="-2" x2="298" y2="-2" stroke="${textColor}" stroke-width="1.4" stroke-dasharray="4 3" />
        <text x="302" y="0" fill="${textColor}" font-size="9.5">累计本金</text>
      </g>
      ${yGrid}
      <polygon points="${poly(p90, p10)}" fill="${cBlue}" opacity="0.14" />
      <polygon points="${poly(p75, p25)}" fill="${cBlue}" opacity="0.24" />
      <polyline fill="none" stroke="${textColor}" stroke-width="1.4" stroke-dasharray="4 3" points="${line(mc.investedLine)}" />
      <polyline fill="none" stroke="${cGold}" stroke-width="2.2" points="${line(p50)}" />
      <line class="crosshair-v" x1="0" y1="${pad.top}" x2="0" y2="${pad.top + ch}" stroke="${textColor}" stroke-dasharray="3 3" opacity="0" />
      ${xLabels.join("")}
    </svg>`;
  return { html, xPos };
}

// ============================================================================
// CONTROLLER INITIALIZATION
// ============================================================================

export function initQuantLabView({ getLatest, getBtHoldings } = {}) {
  const ui = {
    preset: "bond70",
    holdings: RISK_PRESETS.bond70.map((x) => ({ ...x })),
    windowDays: 252,
    shockBp: 50,
    bondHorizon: 12,
    mcYears: 3,
    mcInit: 100000,
    mcMonthly: 2000,
    mcSimulations: 1200,
    barsCache: new Map(),
    activated: false,
    worker: null,
    workerBroken: false,
    workerReqId: 0,
    pendingReqs: new Map(),
  };

  function getQuantWorker() {
    if (ui.workerBroken) return null;
    if (ui.worker) return ui.worker;
    if (
      typeof Worker === "undefined" ||
      typeof window === "undefined" ||
      !window.location?.protocol?.startsWith("http")
    ) {
      return null;
    }
    try {
      const w = new Worker(new URL("../workers/quant.worker.js", import.meta.url), { type: "module" });
      w.onmessage = (ev) => {
        const { reqId, ok, result, error } = ev?.data || {};
        const pending = ui.pendingReqs.get(reqId);
        if (!pending) return;
        ui.pendingReqs.delete(reqId);
        if (ok) pending.resolve(result);
        else pending.reject(new Error(error || "Worker execution failed"));
      };
      w.onerror = () => {
        ui.workerBroken = true;
        ui.worker = null;
        for (const p of ui.pendingReqs.values()) p.reject(new Error("Worker fallback"));
        ui.pendingReqs.clear();
      };
      ui.worker = w;
      return w;
    } catch (_) {
      ui.workerBroken = true;
      return null;
    }
  }

  async function computeQuantBundleOffThread(payload) {
    const worker = getQuantWorker();
    if (worker) {
      try {
        const reqId = ++ui.workerReqId;
        return await new Promise((resolve, reject) => {
          const timer = setTimeout(() => {
            ui.pendingReqs.delete(reqId);
            reject(new Error("Worker timeout"));
          }, 8000);
          ui.pendingReqs.set(reqId, {
            resolve: (v) => { clearTimeout(timer); resolve(v); },
            reject: (e) => { clearTimeout(timer); reject(e); },
          });
          worker.postMessage({ reqId, task: "risk_crisis_mc", payload });
        });
      } catch (_) {
        // Transparently fall back to main thread
      }
    }
    return {
      risk: computeRiskAttribution(payload.seriesMap, payload.holdings, payload.windowDays),
      episodes: runCrisisReplay(payload.seriesMap, payload.holdings, payload.benchmarkId),
      mc: runBlockBootstrapMC({
        seriesMap: payload.seriesMap,
        holdings: payload.holdings,
        horizonYears: payload.horizonYears,
        initialCapital: payload.initialCapital,
        monthlyContribution: payload.monthlyContribution,
        simulations: payload.simulations,
        blockSize: payload.blockSize,
      }),
      engine: "main",
      simulations: payload.simulations,
    };
  }

  async function ensureBars(ids) {
    await Promise.all(
      ids.map(async (id) => {
        if (ui.barsCache.has(id)) return;
        const data = await loadSymbolHistory(id);
        if (data?.bars?.length) ui.barsCache.set(id, data.bars);
      })
    );
  }

  function buildSeriesMap(ids) {
    const map = {};
    for (const id of ids) {
      if (ui.barsCache.has(id)) map[id] = ui.barsCache.get(id);
    }
    return map;
  }

  async function renderRiskAndCrisisAndMc() {
    const needed = Array.from(new Set([...ui.holdings.map((h) => h.id), "510300"]));
    await ensureBars(needed);
    const seriesMap = buildSeriesMap(needed);

    const job = await computeQuantBundleOffThread({
      seriesMap,
      holdings: ui.holdings,
      windowDays: ui.windowDays,
      benchmarkId: "510300",
      horizonYears: ui.mcYears,
      initialCapital: ui.mcInit,
      monthlyContribution: ui.mcMonthly,
      simulations: ui.mcSimulations,
      blockSize: 10,
    });

    // 1. Risk Parity X-Ray
    const risk = job.risk;
    const riskSvgEl = document.getElementById("chart-v8-risk");
    const riskKpiEl = document.getElementById("v8-risk-kpis");
    const riskTbody = document.getElementById("v8-risk-tbody");

    if (riskSvgEl) riskSvgEl.innerHTML = buildRiskParitySvg(risk);
    if (riskKpiEl && !risk.error) {
      riskKpiEl.innerHTML = [
        ["组合年化波动率", `${risk.portfolioVolPct.toFixed(2)}%`, `加权平均 ${risk.weightedAvgVolPct.toFixed(2)}%`],
        ["分散度比率 (DR)", `${risk.diversificationRatio.toFixed(2)}x`, ">1.0 代表跨资产有效降波"],
        ["第一风险贡献源", `${getShortName(risk.topRiskAsset.id)}`, `仅占资金 ${risk.topRiskAsset.weightPct}%，贡献风险 ${risk.topRiskAsset.riskSharePct}%`],
        ["协方差样本", `${risk.sampleDays} 日`, `${risk.startDate} ~ ${risk.endDate}`],
      ]
        .map(([l, v, sub]) => `<div class="macro-mini-cell"><span>${escHtml(l)}</span><strong>${escHtml(v)}</strong><small class="muted">${escHtml(sub)}</small></div>`)
        .join("");
    }
    if (riskTbody) {
      riskTbody.innerHTML = risk.error
        ? `<tr><td colspan="6" class="empty-cell">${escHtml(risk.error)}</td></tr>`
        : risk.items
            .map(
              (it) => `
              <tr>
                <td><strong>${escHtml(getShortName(it.id))}</strong> <span class="cell-code">${escHtml(it.id)}</span></td>
                <td class="num">${it.weightPct.toFixed(1)}%</td>
                <td class="num">${it.annVolPct.toFixed(2)}%</td>
                <td class="num"><strong>${it.riskSharePct.toFixed(1)}%</strong></td>
                <td class="num ${it.deltaRiskVsWeight > 5 ? "val-up" : it.deltaRiskVsWeight < -5 ? "val-down" : "muted"}">${fmtSigned(it.deltaRiskVsWeight, 1, "%")}</td>
                <td class="num muted">${it.invVolWeightPct.toFixed(1)}%</td>
              </tr>`
            )
            .join("");
    }

    // 2. Crisis Replay
    const crisisBody = document.getElementById("v8-crisis-tbody");
    if (crisisBody) {
      crisisBody.innerHTML = buildCrisisTableHtml(job.episodes);
    }

    // 3. Block-Bootstrap Monte Carlo (1,200 paths via Web Worker when supported)
    const mc = job.mc;
    const mcEl = document.getElementById("chart-v8-mc");
    const mcKpiEl = document.getElementById("v8-mc-kpis");
    const workerTag = job.engine === "worker" ? `Web Worker 并行 · ${job.simulations} 路径` : `本机线程 · ${job.simulations} 路径`;
    if (mcKpiEl && !mc.error) {
      const s = mc.summary;
      mcKpiEl.innerHTML = [
        ["累计投入本金", `¥${fmtNum(mc.totalInvested, 0)}`, `${ui.mcYears} 年期 (${workerTag})`],
        ["P10 压力情景终值", `¥${fmtNum(s.p10End, 0)}`, `P10 压力最大回撤 ${s.p10StressMaxDdPct}%`],
        ["P50 中位终值", `¥${fmtNum(s.p50End, 0)}`, `中位最大回撤 ${s.medianMaxDdPct}%`],
        ["期末高于本金概率", `${s.probBeatPrincipalPct}%`, `P90 乐观终值 ¥${fmtNum(s.p90End, 0)}`],
      ]
        .map(([l, v, sub]) => `<div class="macro-mini-cell"><span>${escHtml(l)}</span><strong>${escHtml(v)}</strong><small class="muted">${escHtml(sub)}</small></div>`)
        .join("");
    }
    if (mcEl) {
      const { html, xPos } = buildMcFanSvg(mc);
      mcEl.innerHTML = html;
      if (xPos.length && !mc.error) {
        attachSimpleHover(mcEl, xPos, (i) => `
          <div class="tt-date">${escHtml(mc.monthLabels[i])} (第 ${i} 月)</div>
          <div class="tt-row"><span>P90 乐观路径</span><strong>¥${fmtNum(mc.bands.p90[i], 0)}</strong></div>
          <div class="tt-row"><span>P50 中位路径</span><strong>¥${fmtNum(mc.bands.p50[i], 0)}</strong></div>
          <div class="tt-row"><span>P10 悲观路径</span><strong>¥${fmtNum(mc.bands.p10[i], 0)}</strong></div>
          <div class="tt-row"><span>累计投入本金</span><span>¥${fmtNum(mc.investedLine[i], 0)}</span></div>`);
      }
    }
  }

  function renderBondSim() {
    const cnCurve = getLatest?.()?.bonds?.cn_curve || null;
    const sim = computeBondDurationConvexity({
      yieldCurve: cnCurve,
      shockBp: ui.shockBp,
      horizonMonths: ui.bondHorizon,
    });
    const svgEl = document.getElementById("chart-v8-bond-conv");
    const tbody = document.getElementById("v8-bond-conv-tbody");
    const lbl = document.getElementById("v8-bond-shock-val");
    if (lbl) lbl.textContent = `${ui.shockBp > 0 ? "+" : ""}${ui.shockBp} bp`;
    if (svgEl) svgEl.innerHTML = buildBondConvexitySvg(sim);
    if (tbody) tbody.innerHTML = buildBondConvexityTableHtml(sim);
  }

  function bindControls() {
    document.querySelectorAll("[data-risk-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.riskPreset;
        document.querySelectorAll("[data-risk-preset]").forEach((b) => b.classList.toggle("active", b === btn));
        if (key === "sync_bt") {
          const cur = getBtHoldings?.();
          if (cur?.length) ui.holdings = cur.map((x) => ({ ...x }));
        } else if (RISK_PRESETS[key]) {
          ui.holdings = RISK_PRESETS[key].map((x) => ({ ...x }));
        }
        renderRiskAndCrisisAndMc();
      });
    });

    document.querySelectorAll("[data-risk-win]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.windowDays = Number(btn.dataset.riskWin) || 252;
        document.querySelectorAll("[data-risk-win]").forEach((b) => b.classList.toggle("active", b === btn));
        renderRiskAndCrisisAndMc();
      });
    });

    document.getElementById("v8-bond-shock")?.addEventListener("input", (e) => {
      ui.shockBp = Number(e.target.value) || 0;
      renderBondSim();
    });
    document.querySelectorAll("[data-bond-horizon]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.bondHorizon = Number(btn.dataset.bondHorizon) || 12;
        document.querySelectorAll("[data-bond-horizon]").forEach((b) => b.classList.toggle("active", b === btn));
        renderBondSim();
      });
    });

    document.querySelectorAll("[data-mc-years]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.mcYears = Number(btn.dataset.mcYears) || 3;
        document.querySelectorAll("[data-mc-years]").forEach((b) => b.classList.toggle("active", b === btn));
        renderRiskAndCrisisAndMc();
      });
    });
    document.getElementById("btn-v8-mc-run")?.addEventListener("click", () => {
      ui.mcInit = Math.max(0, Number(document.getElementById("v8-mc-init")?.value) || 0);
      ui.mcMonthly = Math.max(0, Number(document.getElementById("v8-mc-monthly")?.value) || 0);
      renderRiskAndCrisisAndMc();
    });
  }

  bindControls();

  return {
    async activate() {
      ui.activated = true;
      renderBondSim();
      await renderRiskAndCrisisAndMc();
    },
    redrawTheme() {
      if (!ui.activated) return;
      renderBondSim();
      renderRiskAndCrisisAndMc();
    },
  };
}
