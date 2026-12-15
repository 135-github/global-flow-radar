/**
 * Global Flow Radar v4 — Pure Quantitative Analytics Engine (Zero DOM)
 * Powers Phase 4:
 *  - H1: Multi-symbol series alignment & return/drawdown/volatility summary stats
 *  - H3: Historical DCA & periodic rebalancing portfolio backtester (time-weighted & money-weighted)
 *  - H6: Pairwise overlapping-return Pearson correlation matrix
 */

function toCloseMap(bars) {
  const map = new Map();
  for (const b of bars || []) {
    const d = Array.isArray(b) ? String(b[0]).slice(0, 10) : String(b?.date || "").slice(0, 10);
    const c = Array.isArray(b) ? Number(b[4]) : Number(b?.close);
    if (d && Number.isFinite(c) && c > 0) {
      map.set(d, c);
    }
  }
  return map;
}

function daysBetween(d1, d2) {
  const t1 = Date.parse(`${d1}T00:00:00Z`);
  const t2 = Date.parse(`${d2}T00:00:00Z`);
  if (!Number.isFinite(t1) || !Number.isFinite(t2)) return 0;
  return Math.max(0, (t2 - t1) / 86400000);
}

function sampleStd(arr) {
  if (arr.length < 2) return 0;
  const mean = arr.reduce((s, x) => s + x, 0) / arr.length;
  const variance = arr.reduce((s, x) => s + (x - mean) ** 2, 0) / (arr.length - 1);
  return Math.sqrt(Math.max(0, variance));
}

export function rangeCutoffDate(lastDateStr, rangeKey) {
  if (!lastDateStr || !rangeKey || rangeKey === "ALL") return "0000-01-01";
  const dt = new Date(`${lastDateStr}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return "0000-01-01";
  if (rangeKey === "1M") dt.setUTCMonth(dt.getUTCMonth() - 1);
  else if (rangeKey === "3M") dt.setUTCMonth(dt.getUTCMonth() - 3);
  else if (rangeKey === "6M") dt.setUTCMonth(dt.getUTCMonth() - 6);
  else if (rangeKey === "YTD") return `${dt.getUTCFullYear()}-01-01`;
  else if (rangeKey === "1Y") dt.setUTCFullYear(dt.getUTCFullYear() - 1);
  else if (rangeKey === "3Y") dt.setUTCFullYear(dt.getUTCFullYear() - 3);
  else if (rangeKey === "5Y") dt.setUTCFullYear(dt.getUTCFullYear() - 5);
  return dt.toISOString().slice(0, 10);
}

// ==================== H1: MULTI-SYMBOL COMPARISON ====================

export function alignCompareSeries(seriesMap, ids) {
  const validIds = [];
  const maps = new Map();
  let commonStart = "0000-01-01";
  const dateSet = new Set();

  for (const id of ids || []) {
    const m = toCloseMap(seriesMap?.[id]);
    if (m.size < 2) continue;
    const sorted = Array.from(m.keys()).sort();
    validIds.push(id);
    maps.set(id, m);
    if (sorted[0] > commonStart) commonStart = sorted[0];
    for (const d of sorted) dateSet.add(d);
  }

  if (!validIds.length) return { validIds: [], rows: [] };
  const dates = Array.from(dateSet).filter((d) => d >= commonStart).sort();
  const rows = dates.map((d) => {
    const r = { date: d };
    for (const id of validIds) {
      const v = maps.get(id).get(d);
      r[id] = v !== undefined ? v : null;
    }
    return r;
  });
  return { validIds, rows };
}

export function computeCompareStats(rows, ids, startDate = null, endDate = null) {
  const scoped = (rows || []).filter((r) => (!startDate || r.date >= startDate) && (!endDate || r.date <= endDate));
  return (ids || []).map((id) => {
    const pts = [];
    for (const r of scoped) {
      const v = r?.[id];
      if (v != null && Number.isFinite(Number(v)) && Number(v) > 0) {
        pts.push([r.date, Number(v)]);
      }
    }
    if (pts.length < 2) {
      return { id, count: pts.length, startDate: null, endDate: null, totalRetPct: null, cagrPct: null, maxDdPct: null, annVolPct: null };
    }
    const first = pts[0][1];
    const last = pts[pts.length - 1][1];
    const totalRetPct = ((last / first) - 1) * 100;
    const years = daysBetween(pts[0][0], pts[pts.length - 1][0]) / 365.25;
    const cagrPct = years >= 0.08 ? (Math.pow(last / first, 1 / years) - 1) * 100 : null;

    let peak = first;
    let maxDd = 0;
    const rets = [];
    for (let i = 1; i < pts.length; i++) {
      const v = pts[i][1];
      if (v > peak) peak = v;
      const dd = (v / peak - 1) * 100;
      if (dd < maxDd) maxDd = dd;
      rets.push(v / pts[i - 1][1] - 1);
    }
    const annVolPct = rets.length >= 2 ? sampleStd(rets) * Math.sqrt(252) * 100 : null;
    return {
      id,
      count: pts.length,
      startDate: pts[0][0],
      endDate: pts[pts.length - 1][0],
      totalRetPct: Number(totalRetPct.toFixed(2)),
      cagrPct: cagrPct != null ? Number(cagrPct.toFixed(2)) : null,
      maxDdPct: Number(maxDd.toFixed(2)),
      annVolPct: annVolPct != null ? Number(annVolPct.toFixed(2)) : null,
    };
  });
}

// ==================== H6: PEARSON CORRELATION MATRIX ====================

function pearson(xs, ys) {
  const n = Math.min(xs.length, ys.length);
  if (n < 15) return null;
  let mx = 0;
  let my = 0;
  for (let i = 0; i < n; i++) {
    mx += xs[i];
    my += ys[i];
  }
  mx /= n;
  my /= n;
  let num = 0;
  let dx2 = 0;
  let dy2 = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx;
    const dy = ys[i] - my;
    num += dx * dy;
    dx2 += dx * dx;
    dy2 += dy * dy;
  }
  const den = Math.sqrt(dx2 * dy2);
  if (den <= 1e-12) return null;
  return Math.max(-1, Math.min(1, num / den));
}

export function computeCorrelationMatrix(seriesMap, assets, windowDays = 252) {
  const prepared = (assets || [])
    .map((a) => {
      const map = toCloseMap(seriesMap?.[a.id]);
      const dates = Array.from(map.keys()).sort();
      return { ...a, map, dates };
    })
    .filter((a) => a.dates.length >= 20);

  const m = prepared.length;
  const matrix = Array.from({ length: m }, () => Array(m).fill(null));
  const counts = Array.from({ length: m }, () => Array(m).fill(0));
  let minPair = null;
  let maxPair = null;

  for (let i = 0; i < m; i++) {
    matrix[i][i] = 1;
    counts[i][i] = Math.min(windowDays, prepared[i].dates.length - 1);
    for (let j = i + 1; j < m; j++) {
      const a = prepared[i];
      const b = prepared[j];
      const common = a.dates.filter((d) => b.map.has(d));
      const slice = common.slice(-(windowDays + 1));
      const rx = [];
      const ry = [];
      for (let k = 1; k < slice.length; k++) {
        const d0 = slice[k - 1];
        const d1 = slice[k];
        rx.push(a.map.get(d1) / a.map.get(d0) - 1);
        ry.push(b.map.get(d1) / b.map.get(d0) - 1);
      }
      const r = pearson(rx, ry);
      const rounded = r != null ? Number(r.toFixed(3)) : null;
      matrix[i][j] = rounded;
      matrix[j][i] = rounded;
      counts[i][j] = rx.length;
      counts[j][i] = rx.length;
      if (rounded != null) {
        const pair = { a: a.id, b: b.id, aLabel: a.label, bLabel: b.label, r: rounded, n: rx.length };
        if (!minPair || rounded < minPair.r) minPair = pair;
        if (!maxPair || rounded > maxPair.r) maxPair = pair;
      }
    }
  }

  return {
    assets: prepared.map(({ id, label, group }) => ({ id, label, group })),
    matrix,
    counts,
    windowDays,
    minPair,
    maxPair,
  };
}

// ==================== H3: DCA & REBALANCE PORTFOLIO BACKTESTER ====================

export function runPortfolioBacktest({
  seriesMap,
  holdings,
  startDate = null,
  endDate = null,
  initialCapital = 10000,
  monthlyContribution = 0,
  rebalanceFreq = "quarterly",
  benchmarkId = null,
  riskFreeRate = 0.02,
}) {
  const active = [];
  const maps = new Map();
  let weightSum = 0;
  let commonStart = startDate || "0000-01-01";
  const dateSet = new Set();

  for (const h of holdings || []) {
    const w = Number(h?.weight);
    if (!h?.id || !Number.isFinite(w) || w <= 0) continue;
    const m = toCloseMap(seriesMap?.[h.id]);
    if (m.size < 2) continue;
    const sorted = Array.from(m.keys()).sort();
    active.push({ id: h.id, rawWeight: w, firstDate: sorted[0] });
    maps.set(h.id, m);
    weightSum += w;
    if (sorted[0] > commonStart) commonStart = sorted[0];
    for (const d of sorted) dateSet.add(d);
  }

  if (!active.length || weightSum <= 0) {
    return { error: "请至少配置 1 个拥有历史数据的有效标的且权重 > 0" };
  }
  const initCap = Math.max(0, Number(initialCapital) || 0);
  const monthly = Math.max(0, Number(monthlyContribution) || 0);
  if (initCap <= 0 && monthly <= 0) {
    return { error: "初始本金与每月定投金额不能同时为 0" };
  }

  const normHoldings = active.map((h) => ({ id: h.id, weight: h.rawWeight / weightSum }));
  const dates = Array.from(dateSet)
    .filter((d) => d >= commonStart && (!endDate || d <= endDate))
    .sort();
  if (dates.length < 5) {
    return { error: "所选区间内共同有效交易日不足（需至少 5 个交易日）" };
  }

  // Forward-fill last traded price on single-market holidays (explicitly disclosed in UI)
  const lastPrice = new Map();
  for (const h of normHoldings) {
    const m = maps.get(h.id);
    let seed = null;
    for (const [d, p] of m.entries()) {
      if (d <= dates[0]) seed = p;
      else break;
    }
    lastPrice.set(h.id, seed ?? m.values().next().value);
  }

  const benchMap = benchmarkId ? toCloseMap(seriesMap?.[benchmarkId]) : null;
  let benchLast = null;
  if (benchMap && benchMap.size >= 2) {
    for (const [d, p] of benchMap.entries()) {
      if (d <= dates[0]) benchLast = p;
      else break;
    }
  }

  const shares = new Map(normHoldings.map((h) => [h.id, 0]));
  let benchShares = 0;
  let totalInvested = 0;
  let totalContributed = 0;
  let rebalanceCount = 0;
  let twr = 1.0;
  let peakTwr = 1.0;
  let maxDdPct = 0;
  let maxDdDate = dates[0];
  const dailyTwrRets = [];

  const equityCurve = [];
  const investedCurve = [];
  const drawdownCurve = [];
  const benchCurve = [];
  const twrCurve = [];

  const shouldRebalance = (monthNum) => {
    if (rebalanceFreq === "monthly") return true;
    if (rebalanceFreq === "quarterly") return monthNum === 1 || monthNum === 4 || monthNum === 7 || monthNum === 10;
    if (rebalanceFreq === "yearly") return monthNum === 1;
    return false;
  };

  let prevVal = 0;
  let prevMonth = "";

  for (let t = 0; t < dates.length; t++) {
    const d = dates[t];
    const ym = d.slice(0, 7);
    const monthNum = Number(d.slice(5, 7));

    for (const h of normHoldings) {
      const p = maps.get(h.id).get(d);
      if (p !== undefined) lastPrice.set(h.id, p);
    }
    if (benchMap) {
      const bp = benchMap.get(d);
      if (bp !== undefined) benchLast = bp;
    }

    let preFlowVal = 0;
    for (const h of normHoldings) {
      preFlowVal += shares.get(h.id) * lastPrice.get(h.id);
    }

    let contrib = 0;
    if (t === 0) {
      contrib = initCap > 0 ? initCap : monthly;
      totalInvested += contrib;
      if (initCap === 0) totalContributed += monthly;
    } else if (ym !== prevMonth && monthly > 0) {
      contrib = monthly;
      totalInvested += contrib;
      totalContributed += contrib;
    }

    if (t > 0 && prevVal > 0) {
      const r = preFlowVal / prevVal - 1;
      dailyTwrRets.push(r);
      twr *= 1 + r;
      if (twr > peakTwr) peakTwr = twr;
      const dd = (twr / peakTwr - 1) * 100;
      if (dd < maxDdPct) {
        maxDdPct = dd;
        maxDdDate = d;
      }
      drawdownCurve.push(Number(dd.toFixed(2)));
    } else {
      drawdownCurve.push(0);
    }

    if (contrib > 0) {
      for (const h of normHoldings) {
        const p = lastPrice.get(h.id);
        shares.set(h.id, shares.get(h.id) + (contrib * h.weight) / p);
      }
      if (benchLast != null && benchLast > 0) {
        benchShares += contrib / benchLast;
      }
    }

    let endVal = preFlowVal + contrib;
    if (t > 0 && ym !== prevMonth && shouldRebalance(monthNum) && endVal > 0) {
      for (const h of normHoldings) {
        const p = lastPrice.get(h.id);
        shares.set(h.id, (endVal * h.weight) / p);
      }
      rebalanceCount += 1;
    }

    equityCurve.push(Number(endVal.toFixed(2)));
    investedCurve.push(Number(totalInvested.toFixed(2)));
    twrCurve.push(Number(((twr - 1) * 100).toFixed(2)));
    benchCurve.push(benchLast != null && benchShares > 0 ? Number((benchShares * benchLast).toFixed(2)) : null);

    prevVal = endVal;
    prevMonth = ym;
  }

  const endValue = equityCurve[equityCurve.length - 1];
  const profit = endValue - totalInvested;
  const totalRetPct = totalInvested > 0 ? (profit / totalInvested) * 100 : 0;
  const twrPct = (twr - 1) * 100;
  const years = Math.max(1 / 365, daysBetween(dates[0], dates[dates.length - 1]) / 365.25);
  const cagrPct = years >= 0.08 ? (Math.pow(Math.max(1e-6, twr), 1 / years) - 1) * 100 : null;
  const annVol = dailyTwrRets.length >= 2 ? sampleStd(dailyTwrRets) * Math.sqrt(252) : 0;
  const sharpe = cagrPct != null && annVol > 1e-6 ? (cagrPct / 100 - riskFreeRate) / annVol : null;
  const lastBench = benchCurve[benchCurve.length - 1];
  const benchRetPct = lastBench != null && totalInvested > 0 ? ((lastBench - totalInvested) / totalInvested) * 100 : null;

  return {
    error: null,
    dates,
    equityCurve,
    investedCurve,
    drawdownCurve,
    benchCurve,
    twrCurve,
    holdings: normHoldings,
    summary: {
      startDate: dates[0],
      endDate: dates[dates.length - 1],
      tradingDays: dates.length,
      initialCapital: initCap,
      totalContributed: Number(totalContributed.toFixed(2)),
      totalInvested: Number(totalInvested.toFixed(2)),
      endValue: Number(endValue.toFixed(2)),
      profit: Number(profit.toFixed(2)),
      totalRetPct: Number(totalRetPct.toFixed(2)),
      twrPct: Number(twrPct.toFixed(2)),
      cagrPct: cagrPct != null ? Number(cagrPct.toFixed(2)) : null,
      maxDdPct: Number(maxDdPct.toFixed(2)),
      maxDdDate,
      annVolPct: Number((annVol * 100).toFixed(2)),
      sharpe: sharpe != null ? Number(sharpe.toFixed(2)) : null,
      rebalanceCount,
      benchmarkId: benchmarkId || null,
      benchEndValue: lastBench != null ? Number(lastBench.toFixed(2)) : null,
      benchRetPct: benchRetPct != null ? Number(benchRetPct.toFixed(2)) : null,
    },
  };
}
