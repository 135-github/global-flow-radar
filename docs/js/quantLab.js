/**
 * Global Flow Radar V8.0 — Institutional Quantitative Analytics Engine (Zero DOM)
 * Pure deterministic math modules:
 *   1. Risk Parity X-Ray: Empirical covariance matrix, Marginal & Percentage Risk Contribution (MRC/CRC),
 *      Diversification Ratio, and Inverse-Volatility reference weights.
 *   2. Bond Duration + Convexity Nonlinear Pricing Simulator & Carry Breakeven Horizon (months).
 *   3. Real Historical Crisis / Stress Episode Replay across verified 5Y daily OHLCV series.
 *   4. Deterministic Block-Bootstrap Monte Carlo Fan Simulation (preserves fat tails & volatility clustering).
 *   5. Extended Risk Ratios (Sortino, Calmar, Max Underwater Days) & Cross-Border FX Attribution.
 */

function toCloseMap(bars) {
  const map = new Map();
  for (const b of bars || []) {
    const d = Array.isArray(b) ? String(b[0]).slice(0, 10) : String(b?.date || "").slice(0, 10);
    const c = Array.isArray(b) ? Number(b[4]) : Number(b?.close);
    if (d && Number.isFinite(c) && c > 0) map.set(d, c);
  }
  return map;
}

/**
 * Filter unadjusted split/denomination jumps (> 45% single-day jump on ETF/index)
 * so covariance & bootstrap never get distorted by historical 100:1 bond ETF splits.
 */
function cleanDailyReturn(prev, cur) {
  if (!Number.isFinite(prev) || !Number.isFinite(cur) || prev <= 0 || cur <= 0) return null;
  const r = cur / prev - 1;
  return Math.abs(r) <= 0.45 ? r : null;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function quantile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.max(0, Math.min(sorted.length - 1, p * (sorted.length - 1)));
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

// ============================================================================
// 1. RISK PARITY X-RAY (EMPIRICAL COVARIANCE & MARGINAL RISK CONTRIBUTION)
// ============================================================================

export function computeRiskAttribution(seriesMap, holdings, windowDays = 252) {
  const active = [];
  const maps = new Map();
  let wSum = 0;
  for (const h of holdings || []) {
    const w = Number(h?.weight);
    if (!h?.id || !Number.isFinite(w) || w <= 0) continue;
    const m = toCloseMap(seriesMap?.[h.id]);
    if (m.size < 25) continue;
    active.push({ id: h.id, rawWeight: w });
    maps.set(h.id, m);
    wSum += w;
  }
  if (!active.length || wSum <= 0) {
    return { error: "请至少配置 1 个拥有足够历史数据的资产" };
  }

  const norm = active.map((h) => ({ id: h.id, weight: h.rawWeight / wSum }));
  // Union of dates across active holdings, forward-filling single-market holidays
  const allDatesSet = new Set();
  let commonStart = "0000-01-01";
  for (const h of norm) {
    const ds = Array.from(maps.get(h.id).keys()).sort();
    if (ds[0] > commonStart) commonStart = ds[0];
    for (const d of ds) allDatesSet.add(d);
  }
  const dates = Array.from(allDatesSet).filter((d) => d >= commonStart).sort().slice(-(windowDays + 1));
  if (dates.length < 25) {
    return { error: "共同有效交易日不足（需至少 25 个交易日）" };
  }

  const m = norm.length;
  const lastPx = norm.map((h) => {
    const mp = maps.get(h.id);
    let px = null;
    for (const [d, v] of mp.entries()) {
      if (d <= dates[0]) px = v;
      else break;
    }
    return px ?? mp.values().next().value;
  });

  const retCols = Array.from({ length: m }, () => []);
  for (let t = 1; t < dates.length; t++) {
    const d = dates[t];
    const rowRets = [];
    let ok = true;
    for (let i = 0; i < m; i++) {
      const p = maps.get(norm[i].id).get(d);
      const nextPx = p !== undefined ? p : lastPx[i];
      const r = p !== undefined ? cleanDailyReturn(lastPx[i], nextPx) : 0;
      if (r === null) { ok = false; break; }
      rowRets.push(r);
    }
    for (let i = 0; i < m; i++) {
      const p = maps.get(norm[i].id).get(d);
      if (p !== undefined) lastPx[i] = p;
    }
    if (ok) {
      for (let i = 0; i < m; i++) retCols[i].push(rowRets[i]);
    }
  }

  const n = retCols[0].length;
  if (n < 20) return { error: "剔除异常跳变后有效样本不足" };

  const means = retCols.map((col) => col.reduce((s, x) => s + x, 0) / n);
  // Annualized sample covariance matrix (252 trading days)
  const cov = Array.from({ length: m }, () => Array(m).fill(0));
  for (let i = 0; i < m; i++) {
    for (let j = i; j < m; j++) {
      let s = 0;
      for (let k = 0; k < n; k++) s += (retCols[i][k] - means[i]) * (retCols[j][k] - means[j]);
      const c = (s / (n - 1)) * 252;
      cov[i][j] = c;
      cov[j][i] = c;
    }
  }

  const weights = norm.map((h) => h.weight);
  const sigmaW = Array(m).fill(0);
  let portVar = 0;
  for (let i = 0; i < m; i++) {
    let sw = 0;
    for (let j = 0; j < m; j++) sw += cov[i][j] * weights[j];
    sigmaW[i] = sw;
    portVar += weights[i] * sw;
  }
  const portVol = Math.sqrt(Math.max(0, portVar));

  const vols = cov.map((row, i) => Math.sqrt(Math.max(0, row[i])));
  const invVols = vols.map((v) => (v > 1e-6 ? 1 / v : 0));
  const invVolSum = invVols.reduce((s, x) => s + x, 0) || 1;
  const weightedAvgVol = weights.reduce((s, w, i) => s + w * vols[i], 0);
  const divRatio = portVol > 1e-6 ? weightedAvgVol / portVol : 1;

  const items = norm.map((h, i) => {
    const riskShare = portVar > 1e-12 ? (weights[i] * sigmaW[i]) / portVar : weights[i];
    const mrc = portVol > 1e-6 ? sigmaW[i] / portVol : 0;
    return {
      id: h.id,
      weightPct: Number((weights[i] * 100).toFixed(1)),
      annVolPct: Number((vols[i] * 100).toFixed(2)),
      mrcPct: Number((mrc * 100).toFixed(2)),
      riskSharePct: Number((riskShare * 100).toFixed(1)),
      invVolWeightPct: Number(((invVols[i] / invVolSum) * 100).toFixed(1)),
      deltaRiskVsWeight: Number(((riskShare - weights[i]) * 100).toFixed(1)),
    };
  });

  const topRisk = [...items].sort((a, b) => b.riskSharePct - a.riskSharePct)[0];
  return {
    error: null,
    sampleDays: n,
    startDate: dates[0],
    endDate: dates[dates.length - 1],
    portfolioVolPct: Number((portVol * 100).toFixed(2)),
    weightedAvgVolPct: Number((weightedAvgVol * 100).toFixed(2)),
    diversificationRatio: Number(divRatio.toFixed(2)),
    topRiskAsset: topRisk,
    items,
  };
}

// ============================================================================
// 2. BOND DURATION + CONVEXITY NONLINEAR PRICING & CARRY BREAKEVEN
// ============================================================================

export const DEFAULT_BOND_BUCKETS = [
  { id: "CN2Y", name: "短债 / 2年期国债", tenor: "2Y", modDuration: 1.9, convexity: 4.5, defaultYield: 1.35 },
  { id: "CN5Y", name: "中债 5 年期 (511010)", tenor: "5Y", modDuration: 4.6, convexity: 24.0, defaultYield: 1.55 },
  { id: "CN10Y", name: "中债 10 年期基准", tenor: "10Y", modDuration: 8.6, convexity: 85.0, defaultYield: 1.80 },
  { id: "CN30Y", name: "超长债 30 年期 (511090)", tenor: "30Y", modDuration: 20.5, convexity: 520.0, defaultYield: 2.05 },
];

export function bondPriceChangePct(modDuration, convexity, deltaBp) {
  const dy = Number(deltaBp) / 10000;
  const pct = (-modDuration * dy + 0.5 * convexity * dy * dy) * 100;
  return Number(pct.toFixed(2));
}

export function computeBondDurationConvexity({ yieldCurve = null, shockBp = 50, horizonMonths = 12 } = {}) {
  const curveMap = new Map();
  for (const p of yieldCurve || []) {
    if (p?.tenor && Number.isFinite(Number(p.yield))) curveMap.set(p.tenor, Number(p.yield));
  }
  const shifts = [];
  for (let bp = -150; bp <= 200; bp += 25) shifts.push(bp);

  const buckets = DEFAULT_BOND_BUCKETS.map((b) => {
    const baseYield = curveMap.get(b.tenor) ?? b.defaultYield;
    const priceChgAtShock = bondPriceChangePct(b.modDuration, b.convexity, shockBp);
    const linearApprox = Number(((-b.modDuration * (shockBp / 10000)) * 100).toFixed(2));
    const convexityGain = Number((priceChgAtShock - linearApprox).toFixed(2));
    const carryPct = Number(((baseYield * (horizonMonths / 12))).toFixed(2));
    const totalRetPct = Number((priceChgAtShock + carryPct).toFixed(2));
    // Months of static carry required to offset capital loss when yield rises
    const breakevenMonths =
      priceChgAtShock < 0 && baseYield > 0.05
        ? Number(((-priceChgAtShock / baseYield) * 12).toFixed(1))
        : 0;

    return {
      ...b,
      baseYield: Number(baseYield.toFixed(3)),
      shockBp,
      priceChgPct: priceChgAtShock,
      linearChgPct: linearApprox,
      convexityBonusPct: convexityGain,
      carryPct,
      totalRetPct,
      breakevenMonths,
      curvePoints: shifts.map((bp) => ({ bp, pct: bondPriceChangePct(b.modDuration, b.convexity, bp) })),
    };
  });

  return { shockBp, horizonMonths, shifts, buckets };
}

// ============================================================================
// 3. HISTORICAL STRESS EPISODE REPLAY (REAL 5Y DATA WINDOWS)
// ============================================================================

export const HISTORICAL_STRESS_EPISODES = [
  { id: "fed_2022", name: "2022 美联储激进加息股债双杀", start: "2022-01-03", end: "2022-10-25", note: "10Y美债从1.5%飙升至4.2%，纳指与长债同步深跌" },
  { id: "cn_2023_24", name: "2023–2024 A股探底与长债牛市", start: "2023-05-01", end: "2024-02-05", note: "境内权益承压，国债与红利/黄金走出分化行情" },
  { id: "jpy_2024", name: "2024-08 日元套息冲击", start: "2024-07-10", end: "2024-08-08", note: "日央行加息叠加美衰退担忧引发全球高波动" },
  { id: "cn_rally_24", name: "2024-09 政策转向急涨窗口", start: "2024-09-18", end: "2024-10-15", note: "A股/港股短期脉冲反弹与债券短期波动测试" },
  { id: "tariff_2025", name: "2025 关税冲击与高波动", start: "2025-02-19", end: "2025-04-21", note: "跨市场风险偏好急降，黄金与避险资产检验" },
];

export function runCrisisReplay(seriesMap, holdings, benchmarkId = "510300") {
  const active = [];
  const maps = new Map();
  let wSum = 0;
  for (const h of holdings || []) {
    const w = Number(h?.weight);
    if (!h?.id || !Number.isFinite(w) || w <= 0) continue;
    const m = toCloseMap(seriesMap?.[h.id]);
    if (m.size < 20) continue;
    active.push({ id: h.id, rawWeight: w });
    maps.set(h.id, m);
    wSum += w;
  }
  if (!active.length || wSum <= 0) return [];
  const norm = active.map((h) => ({ id: h.id, weight: h.rawWeight / wSum }));
  const benchMap = benchmarkId ? toCloseMap(seriesMap?.[benchmarkId]) : null;

  return HISTORICAL_STRESS_EPISODES.map((ep) => {
    const dateSet = new Set();
    for (const h of norm) {
      for (const d of maps.get(h.id).keys()) {
        if (d >= ep.start && d <= ep.end) dateSet.add(d);
      }
    }
    const dates = Array.from(dateSet).sort();
    if (dates.length < 5) {
      return { ...ep, available: false, tradingDays: dates.length, portRetPct: null, maxDdPct: null, benchRetPct: null };
    }

    // Track weighted buy-and-hold within episode, excluding split jumps
    const lastPx = norm.map((h) => {
      const mp = maps.get(h.id);
      let seed = null;
      for (const [d, v] of mp.entries()) {
        if (d <= dates[0]) seed = v;
        else break;
      }
      return seed;
    });
    if (lastPx.some((p) => p == null || p <= 0)) {
      return { ...ep, available: false, tradingDays: dates.length, portRetPct: null, maxDdPct: null, benchRetPct: null };
    }

    const units = norm.map((h, i) => h.weight / lastPx[i]);
    let peak = 1.0;
    let maxDd = 0;
    let curVal = 1.0;
    for (let t = 1; t < dates.length; t++) {
      const d = dates[t];
      let nextVal = 0;
      for (let i = 0; i < norm.length; i++) {
        const p = maps.get(norm[i].id).get(d);
        if (p !== undefined) {
          const r = cleanDailyReturn(lastPx[i], p);
          if (r !== null) {
            units[i] = units[i] * (lastPx[i] / p) * (1 + r);
            lastPx[i] = p;
          } else {
            // Rebase units across unadjusted split without recording artificial return
            units[i] = (units[i] * lastPx[i]) / p;
            lastPx[i] = p;
          }
        }
        nextVal += units[i] * lastPx[i];
      }
      curVal = nextVal;
      if (curVal > peak) peak = curVal;
      const dd = (curVal / peak - 1) * 100;
      if (dd < maxDd) maxDd = dd;
    }

    let benchRetPct = null;
    if (benchMap && benchMap.size >= 5) {
      const bDates = Array.from(benchMap.keys()).filter((d) => d >= ep.start && d <= ep.end).sort();
      if (bDates.length >= 2) {
        const p0 = benchMap.get(bDates[0]);
        const p1 = benchMap.get(bDates[bDates.length - 1]);
        if (p0 > 0 && p1 > 0) benchRetPct = Number(((p1 / p0 - 1) * 100).toFixed(2));
      }
    }

    return {
      ...ep,
      available: true,
      tradingDays: dates.length,
      portRetPct: Number(((curVal - 1) * 100).toFixed(2)),
      maxDdPct: Number(maxDd.toFixed(2)),
      benchRetPct,
    };
  });
}

// ============================================================================
// 4. BLOCK-BOOTSTRAP MONTE CARLO SIMULATOR (FAT TAILS + VOL CLUSTERING)
// ============================================================================

export function runBlockBootstrapMC({
  seriesMap,
  holdings,
  horizonYears = 3,
  initialCapital = 100000,
  monthlyContribution = 2000,
  simulations = 600,
  blockSize = 10,
  seed = 20261221,
} = {}) {
  const active = [];
  const maps = new Map();
  let wSum = 0;
  for (const h of holdings || []) {
    const w = Number(h?.weight);
    if (!h?.id || !Number.isFinite(w) || w <= 0) continue;
    const m = toCloseMap(seriesMap?.[h.id]);
    if (m.size < 40) continue;
    active.push({ id: h.id, rawWeight: w });
    maps.set(h.id, m);
    wSum += w;
  }
  if (!active.length || wSum <= 0) return { error: "请配置至少 1 个具备 40 日以上历史的标的" };
  const norm = active.map((h) => ({ id: h.id, weight: h.rawWeight / wSum }));

  // Build empirical daily portfolio return vector from real aligned 5Y closes
  const dateSet = new Set();
  let commonStart = "0000-01-01";
  for (const h of norm) {
    const ds = Array.from(maps.get(h.id).keys()).sort();
    if (ds[0] > commonStart) commonStart = ds[0];
    for (const d of ds) dateSet.add(d);
  }
  const dates = Array.from(dateSet).filter((d) => d >= commonStart).sort();
  if (dates.length < 40) return { error: "共同历史交易日不足，无法执行自助抽样模拟" };

  const lastPx = norm.map((h) => {
    const mp = maps.get(h.id);
    let seedPx = null;
    for (const [d, v] of mp.entries()) {
      if (d <= dates[0]) seedPx = v;
      else break;
    }
    return seedPx ?? mp.values().next().value;
  });

  const histRets = [];
  for (let t = 1; t < dates.length; t++) {
    const d = dates[t];
    let portR = 0;
    let valid = true;
    for (let i = 0; i < norm.length; i++) {
      const p = maps.get(norm[i].id).get(d);
      if (p !== undefined) {
        const r = cleanDailyReturn(lastPx[i], p);
        lastPx[i] = p;
        if (r === null) { valid = false; break; }
        portR += norm[i].weight * r;
      }
    }
    if (valid) histRets.push(portR);
  }
  if (histRets.length < 30) return { error: "有效历史日收益样本不足" };

  const months = Math.max(6, Math.min(120, Math.round(horizonYears * 12)));
  const daysPerMonth = 21;
  const totalDays = months * daysPerMonth;
  const nSims = Math.max(100, Math.min(2000, Math.round(simulations)));
  const blk = Math.max(3, Math.min(25, Math.round(blockSize)));
  const rng = mulberry32(seed);
  const initCap = Math.max(0, Number(initialCapital) || 0);
  const monthly = Math.max(0, Number(monthlyContribution) || 0);
  const totalInvested = initCap + monthly * months;

  // Store monthly wealth snapshots across simulations: monthVals[m][sim]
  const monthVals = Array.from({ length: months + 1 }, () => new Float64Array(nSims));
  const maxDds = new Float64Array(nSims);
  const maxStart = Math.max(1, histRets.length - blk);

  for (let s = 0; s < nSims; s++) {
    let wealth = initCap;
    let twr = 1.0;
    let peakTwr = 1.0;
    let worstDd = 0;
    monthVals[0][s] = wealth;
    let dIdx = 0;
    while (dIdx < totalDays) {
      const start = Math.floor(rng() * maxStart);
      for (let b = 0; b < blk && dIdx < totalDays; b++, dIdx++) {
        const r = histRets[start + b];
        wealth *= 1 + r;
        twr *= 1 + r;
        if (twr > peakTwr) peakTwr = twr;
        const dd = (twr / peakTwr - 1) * 100;
        if (dd < worstDd) worstDd = dd;
        if ((dIdx + 1) % daysPerMonth === 0) {
          wealth += monthly;
          monthVals[(dIdx + 1) / daysPerMonth][s] = wealth;
        }
      }
    }
    maxDds[s] = worstDd;
  }

  const p10 = [];
  const p25 = [];
  const p50 = [];
  const p75 = [];
  const p90 = [];
  const investedLine = [];
  const monthLabels = [];
  for (let mo = 0; mo <= months; mo++) {
    const arr = Array.from(monthVals[mo]).sort((a, b) => a - b);
    p10.push(Math.round(quantile(arr, 0.1)));
    p25.push(Math.round(quantile(arr, 0.25)));
    p50.push(Math.round(quantile(arr, 0.5)));
    p75.push(Math.round(quantile(arr, 0.75)));
    p90.push(Math.round(quantile(arr, 0.9)));
    investedLine.push(Math.round(initCap + monthly * mo));
    monthLabels.push(mo === 0 ? "起点" : mo % 12 === 0 ? `第${mo / 12}年` : `${mo}月`);
  }

  const finalArr = Array.from(monthVals[months]).sort((a, b) => a - b);
  const ddArr = Array.from(maxDds).sort((a, b) => a - b);
  const probProfit = totalInvested > 0
    ? Number(((finalArr.filter((v) => v >= totalInvested).length / nSims) * 100).toFixed(1))
    : 100;

  return {
    error: null,
    horizonYears,
    months,
    simulations: nSims,
    blockSize: blk,
    sampleHistoryDays: histRets.length,
    totalInvested: Math.round(totalInvested),
    monthLabels,
    investedLine,
    bands: { p10, p25, p50, p75, p90 },
    summary: {
      p10End: p10[months],
      p50End: p50[months],
      p90End: p90[months],
      probBeatPrincipalPct: probProfit,
      medianMaxDdPct: Number(quantile(ddArr, 0.5).toFixed(1)),
      p10StressMaxDdPct: Number(quantile(ddArr, 0.1).toFixed(1)),
    },
  };
}

// ============================================================================
// 5. EXTENDED RATIOS & CROSS-BORDER FX ATTRIBUTION
// ============================================================================

/**
 * Decompose cross-border CNY return:
 *   (1 + R_cny) = (1 + R_local) * (1 + R_fx)
 */
export function computeFxAttribution(localRetPct, fxRetPct) {
  if (!Number.isFinite(localRetPct) || !Number.isFinite(fxRetPct)) return null;
  const rL = localRetPct / 100;
  const rF = fxRetPct / 100;
  const total = ((1 + rL) * (1 + rF) - 1) * 100;
  const interaction = rL * rF * 100;
  return {
    localPct: Number(localRetPct.toFixed(2)),
    fxPct: Number(fxRetPct.toFixed(2)),
    interactionPct: Number(interaction.toFixed(2)),
    totalCnyPct: Number(total.toFixed(2)),
  };
}
