/**
 * Global Flow Radar V15.0 — No-Code Strategy Studio & Anti-Overfit 15Y Validation Engine
 * Pure deterministic, zero-DOM quantitative backtesting & anti-overfit math:
 *  - Strict zero look-ahead execution (signals evaluated on day t close, executed on day t+1)
 *  - Realistic trading commission/slippage, FIFO <7d 1.5% penalty check, official dividend reinvestment,
 *    and USD/CNY FX return decomposition across up to 15 years (~3,750 daily bars)
 *  - 3-way benchmark comparison: Rule-Based Strategy vs Naive Monthly DCA vs Buy & Hold
 *  - Anti-Overfit Suite:
 *      1. 5x5 2D Parameter Sensitivity Plateau Heatmap + Stability Score (0-100)
 *      2. Rolling Walk-Forward Out-of-Sample Validation (3Y Train -> 1Y OOS Test) + Decay Ratio
 *      3. 1-click Cloud Sentinel JSON rule exporter compatible with config/sentinel_rules.json
 */

export const STRATEGY_STORAGE_KEY = "gfr_v15_strategy_lab_v1";

export const STRATEGY_TEMPLATES = {
  dip_value_dca: {
    id: "dip_value_dca",
    name: "深跌分批定投 vs 无脑定投",
    desc: "每月先存入安全垫生息，当 52 周回撤与 RSI 同时进入自设低位区时按批次加速投入",
    config: {
      symbol: "510300",
      mode: "smart_dca",
      combinator: "AND",
      horizonYears: 15,
      initialCapital: 100000,
      monthlyCash: 5000,
      feeBps: 5,
      cashYieldPct: 2.2,
      reinvestDivs: true,
      useDrawdown: true,
      ddThreshPct: 12,
      useRsi: true,
      rsiThresh: 40,
      useMa: false,
      maWindow: 250,
      useBoll: false,
      usePct3y: false,
      pct3yThresh: 35,
      deployFracPct: 40,
      cooldownDays: 15,
      useOverheatExit: true,
      overheatRsi: 75,
      overheatMaPct: 22,
      trimFracPct: 25,
    },
  },
  vegas_trend: {
    id: "vegas_trend",
    name: "维加斯/均线趋势防守轮动",
    desc: "价格站稳长期趋势线时持有风险资产，跌破趋势线后切入短债/现金垫避险并核验摩擦成本",
    config: {
      symbol: "SPY",
      mode: "regime_switch",
      combinator: "AND",
      horizonYears: 15,
      initialCapital: 100000,
      monthlyCash: 5000,
      feeBps: 5,
      cashYieldPct: 2.5,
      reinvestDivs: true,
      useDrawdown: false,
      ddThreshPct: 10,
      useRsi: false,
      rsiThresh: 45,
      useMa: true,
      maWindow: 144,
      useBoll: false,
      usePct3y: false,
      pct3yThresh: 50,
      deployFracPct: 100,
      cooldownDays: 10,
      useOverheatExit: false,
      overheatRsi: 78,
      overheatMaPct: 25,
      trimFracPct: 30,
    },
  },
  boll_rsi_meanrev: {
    id: "boll_rsi_meanrev",
    name: "布林下轨 + RSI 均值回归观察",
    desc: "价格触及 20 日布林下轨且 RSI 偏低时从安全垫分批配置，高位过热时部分落袋回安全垫",
    config: {
      symbol: "QQQ",
      mode: "smart_dca",
      combinator: "AND",
      horizonYears: 15,
      initialCapital: 100000,
      monthlyCash: 5000,
      feeBps: 5,
      cashYieldPct: 2.5,
      reinvestDivs: true,
      useDrawdown: true,
      ddThreshPct: 8,
      useRsi: true,
      rsiThresh: 38,
      useMa: false,
      maWindow: 120,
      useBoll: true,
      usePct3y: false,
      pct3yThresh: 40,
      deployFracPct: 50,
      cooldownDays: 10,
      useOverheatExit: true,
      overheatRsi: 74,
      overheatMaPct: 20,
      trimFracPct: 20,
    },
  },
  gold_cycle: {
    id: "gold_cycle",
    name: "黄金 15 年跨周期低位分批",
    desc: "检验 15 年大周期下黄金在 3 年低分位/回撤区加速配置 vs 机械定投的回撤与夏普差异",
    config: {
      symbol: "GLD",
      mode: "smart_dca",
      combinator: "OR",
      horizonYears: 15,
      initialCapital: 100000,
      monthlyCash: 5000,
      feeBps: 5,
      cashYieldPct: 2.2,
      reinvestDivs: true,
      useDrawdown: true,
      ddThreshPct: 8,
      useRsi: true,
      rsiThresh: 40,
      useMa: false,
      maWindow: 250,
      useBoll: false,
      usePct3y: true,
      pct3yThresh: 35,
      deployFracPct: 45,
      cooldownDays: 15,
      useOverheatExit: false,
      overheatRsi: 78,
      overheatMaPct: 25,
      trimFracPct: 20,
    },
  },
};

function finite(v, fb = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fb;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, finite(v, lo)));
}

function round(v, d = 2) {
  if (!Number.isFinite(v)) return 0;
  const f = 10 ** d;
  return Math.round(v * f) / f;
}

export function normalizeStrategyConfig(raw = {}) {
  const tpl = STRATEGY_TEMPLATES[raw?.templateId] || STRATEGY_TEMPLATES.dip_value_dca;
  const base = tpl.config;
  const cfg = {
    templateId: tpl.id,
    symbol: String(raw?.symbol || base.symbol).trim().toUpperCase() || "510300",
    mode: raw?.mode === "regime_switch" ? "regime_switch" : "smart_dca",
    combinator: raw?.combinator === "OR" ? "OR" : "AND",
    horizonYears: clamp(raw?.horizonYears ?? base.horizonYears, 3, 15),
    initialCapital: clamp(raw?.initialCapital ?? base.initialCapital, 0, 50000000),
    monthlyCash: clamp(raw?.monthlyCash ?? base.monthlyCash, 0, 1000000),
    feeBps: clamp(raw?.feeBps ?? base.feeBps, 0, 150),
    cashYieldPct: clamp(raw?.cashYieldPct ?? base.cashYieldPct, 0, 8),
    reinvestDivs: raw?.reinvestDivs !== false,
    useDrawdown: raw?.useDrawdown != null ? Boolean(raw.useDrawdown) : base.useDrawdown,
    ddThreshPct: clamp(raw?.ddThreshPct ?? base.ddThreshPct, 2, 45),
    useRsi: raw?.useRsi != null ? Boolean(raw.useRsi) : base.useRsi,
    rsiThresh: clamp(raw?.rsiThresh ?? base.rsiThresh, 15, 65),
    useMa: raw?.useMa != null ? Boolean(raw.useMa) : base.useMa,
    maWindow: [60, 120, 144, 200, 250].includes(Number(raw?.maWindow)) ? Number(raw.maWindow) : base.maWindow,
    useBoll: raw?.useBoll != null ? Boolean(raw.useBoll) : base.useBoll,
    usePct3y: raw?.usePct3y != null ? Boolean(raw.usePct3y) : base.usePct3y,
    pct3yThresh: clamp(raw?.pct3yThresh ?? base.pct3yThresh, 5, 80),
    deployFracPct: clamp(raw?.deployFracPct ?? base.deployFracPct, 10, 100),
    cooldownDays: clamp(raw?.cooldownDays ?? base.cooldownDays, 1, 60),
    useOverheatExit: raw?.useOverheatExit != null ? Boolean(raw.useOverheatExit) : base.useOverheatExit,
    overheatRsi: clamp(raw?.overheatRsi ?? base.overheatRsi, 60, 90),
    overheatMaPct: clamp(raw?.overheatMaPct ?? base.overheatMaPct, 5, 60),
    trimFracPct: clamp(raw?.trimFracPct ?? base.trimFracPct, 5, 100),
  };
  if (cfg.initialCapital === 0 && cfg.monthlyCash === 0) {
    cfg.initialCapital = 100000;
  }
  if (!cfg.useDrawdown && !cfg.useRsi && !cfg.useMa && !cfg.useBoll && !cfg.usePct3y) {
    cfg.useDrawdown = true;
  }
  return cfg;
}

/**
 * Clean OHLCV bars and neutralize unadjusted corporate split jumps (>45% single-day jump)
 * by scaling historical prices backward cleanly so 15Y backtests stay mathematically uncorrupted.
 */
export function sanitizeBarsForBacktest(rawBars) {
  if (!Array.isArray(rawBars) || rawBars.length < 30) return [];
  const valid = [];
  for (const b of rawBars) {
    if (!Array.isArray(b) || b.length < 5) continue;
    const d = String(b[0] || "").slice(0, 10);
    const c = Number(b[4]);
    const o = Number(b[1]) > 0 ? Number(b[1]) : c;
    const h = Number(b[2]) > 0 ? Number(b[2]) : Math.max(o, c);
    const l = Number(b[3]) > 0 ? Number(b[3]) : Math.min(o, c);
    const v = Number(b[5]) || 0;
    if (/^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(c) && c > 0) {
      valid.push([d, o, h, l, c, v]);
    }
  }
  if (valid.length < 30) return valid;

  // Backward split adjustment if an unadjusted >45% 1-day jump occurs
  const adj = valid.map((b) => [...b]);
  let splitCount = 0;
  for (let i = adj.length - 1; i >= 1; i--) {
    const prevC = adj[i - 1][4];
    const curC = adj[i][4];
    const ratio = curC / prevC;
    if (ratio > 1.75 || ratio < 0.55) {
      splitCount += 1;
      for (let j = 0; j < i; j++) {
        adj[j][1] *= ratio;
        adj[j][2] *= ratio;
        adj[j][3] *= ratio;
        adj[j][4] *= ratio;
      }
    }
  }
  adj._splitAdjustedCount = splitCount;
  return adj;
}

/**
 * O(N) precomputation of technical indicators with zero future look-ahead.
 */
export function precomputeDailyIndicators(bars, divs = []) {
  const n = bars.length;
  const dates = new Array(n);
  const closes = new Float64Array(n);
  const opens = new Float64Array(n);
  const dd52w = new Float64Array(n);
  const pct3y = new Float64Array(n);
  const rsi14 = new Float64Array(n);
  const bollLower = new Float64Array(n);
  const ma60 = new Float64Array(n);
  const ma120 = new Float64Array(n);
  const ema144 = new Float64Array(n);
  const ma200 = new Float64Array(n);
  const ma250 = new Float64Array(n);

  const divMap = new Map();
  if (Array.isArray(divs)) {
    for (const item of divs) {
      if (Array.isArray(item) && item.length >= 2 && Number(item[1]) > 0) {
        const d = String(item[0]).slice(0, 10);
        divMap.set(d, (divMap.get(d) || 0) + Number(item[1]));
      }
    }
  }
  const divPerShare = new Float64Array(n);

  let sum20 = 0;
  let sumSq20 = 0;
  let sum60 = 0;
  let sum120 = 0;
  let sum200 = 0;
  let sum250 = 0;
  let avgGain = 0;
  let avgLoss = 0;
  const k144 = 2 / (144 + 1);

  for (let i = 0; i < n; i++) {
    const d = bars[i][0];
    const o = bars[i][1];
    const c = bars[i][4];
    dates[i] = d;
    opens[i] = o;
    closes[i] = c;
    divPerShare[i] = divMap.get(d) || 0;

    // Rolling SMAs & Bollinger(20, 2)
    sum20 += c;
    sumSq20 += c * c;
    if (i >= 20) {
      const old = closes[i - 20];
      sum20 -= old;
      sumSq20 -= old * old;
    }
    const win20 = Math.min(20, i + 1);
    const mean20 = sum20 / win20;
    const var20 = Math.max(0, sumSq20 / win20 - mean20 * mean20);
    bollLower[i] = mean20 - 2 * Math.sqrt(var20);

    sum60 += c;
    if (i >= 60) sum60 -= closes[i - 60];
    ma60[i] = sum60 / Math.min(60, i + 1);

    sum120 += c;
    if (i >= 120) sum120 -= closes[i - 120];
    ma120[i] = sum120 / Math.min(120, i + 1);

    sum200 += c;
    if (i >= 200) sum200 -= closes[i - 200];
    ma200[i] = sum200 / Math.min(200, i + 1);

    sum250 += c;
    if (i >= 250) sum250 -= closes[i - 250];
    ma250[i] = sum250 / Math.min(250, i + 1);

    ema144[i] = i === 0 ? c : c * k144 + ema144[i - 1] * (1 - k144);

    // Wilder RSI(14)
    if (i === 0) {
      rsi14[i] = 50;
    } else {
      const diff = c - closes[i - 1];
      const gain = diff > 0 ? diff : 0;
      const loss = diff < 0 ? -diff : 0;
      if (i <= 14) {
        avgGain += gain / 14;
        avgLoss += loss / 14;
        rsi14[i] = i < 14 ? 50 : avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
      } else {
        avgGain = (avgGain * 13 + gain) / 14;
        avgLoss = (avgLoss * 13 + loss) / 14;
        rsi14[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
      }
    }

    // 52W rolling high drawdown (252 trading days)
    const start52 = Math.max(0, i - 251);
    let hi52 = c;
    for (let j = start52; j <= i; j++) {
      if (closes[j] > hi52) hi52 = closes[j];
    }
    dd52w[i] = hi52 > 0 ? ((c - hi52) / hi52) * 100 : 0;

    // 3Y rolling percentile (756 trading days, exact rank)
    const start3y = Math.max(0, i - 755);
    const len3y = i - start3y + 1;
    let leCount = 0;
    for (let j = start3y; j <= i; j++) {
      if (closes[j] <= c) leCount += 1;
    }
    pct3y[i] = (leCount / len3y) * 100;
  }

  return {
    n,
    dates,
    opens,
    closes,
    dd52w,
    pct3y,
    rsi14,
    bollLower,
    ma60,
    ma120,
    ema144,
    ma200,
    ma250,
    divPerShare,
  };
}

function getMaSeries(ind, win) {
  if (win === 60) return ind.ma60;
  if (win === 120) return ind.ma120;
  if (win === 144) return ind.ema144;
  if (win === 200) return ind.ma200;
  return ind.ma250;
}

/**
 * Evaluate user's composable rule blocks at index i (strictly using data available at close of day i).
 */
export function evaluateEntrySignal(ind, i, cfg) {
  const checks = [];
  const c = ind.closes[i];
  if (cfg.useDrawdown) checks.push(ind.dd52w[i] <= -cfg.ddThreshPct);
  if (cfg.useRsi) checks.push(ind.rsi14[i] <= cfg.rsiThresh);
  if (cfg.useMa) {
    const ma = getMaSeries(ind, cfg.maWindow)[i];
    // In regime_switch mode, MA block means "in uptrend (close >= MA)"; in smart_dca mode, "value dip (close <= MA)"
    checks.push(cfg.mode === "regime_switch" ? c >= ma : c <= ma);
  }
  if (cfg.useBoll) checks.push(c <= ind.bollLower[i]);
  if (cfg.usePct3y) checks.push(ind.pct3y[i] <= cfg.pct3yThresh);

  if (!checks.length) return false;
  return cfg.combinator === "OR" ? checks.some(Boolean) : checks.every(Boolean);
}

export function evaluateOverheatSignal(ind, i, cfg) {
  if (!cfg.useOverheatExit) return false;
  const c = ind.closes[i];
  const ma250 = ind.ma250[i];
  const aboveMa = ma250 > 0 ? ((c - ma250) / ma250) * 100 >= cfg.overheatMaPct : false;
  return ind.rsi14[i] >= cfg.overheatRsi && aboveMa;
}

function computePerfStats(dates, equity, invested) {
  const n = dates.length;
  if (n < 2) {
    return {
      finalValue: 0,
      totalInvested: 0,
      totalReturnPct: 0,
      cagrPct: 0,
      maxDrawdownPct: 0,
      annVolPct: 0,
      sharpe: 0,
      calmar: 0,
      longestUnderwaterMonths: 0,
      drawdownSeries: [],
    };
  }
  const finalVal = equity[n - 1];
  const totalInv = Math.max(1, invested[n - 1]);
  const years = Math.max(
    0.25,
    (Date.parse(`${dates[n - 1]}T00:00:00Z`) - Date.parse(`${dates[0]}T00:00:00Z`)) / (365.25 * 86400000)
  );

  // Track TWR unit NAV cleanly by stripping out external cash deposits so CAGR/Sharpe/MaxDD are cashflow-distortion-free!
  const twr = new Float64Array(n);
  const dd = new Float64Array(n);
  const dailyRets = [];
  twr[0] = 1.0;
  let peak = 1.0;
  let maxDd = 0;
  let curUwDays = 0;
  let maxUwDays = 0;

  for (let i = 1; i < n; i++) {
    const dep = invested[i] - invested[i - 1];
    const prevEq = equity[i - 1];
    const curEq = equity[i];
    const r = prevEq > 1e-6 ? (curEq - dep) / prevEq - 1 : 0;
    const safeR = Number.isFinite(r) ? clamp(r, -0.5, 0.5) : 0;
    twr[i] = twr[i - 1] * (1 + safeR);
    dailyRets.push(safeR);

    if (twr[i] >= peak) {
      peak = twr[i];
      curUwDays = 0;
      dd[i] = 0;
    } else {
      const curDd = ((twr[i] - peak) / peak) * 100;
      dd[i] = curDd;
      if (curDd < maxDd) maxDd = curDd;
      curUwDays += 1;
      if (curUwDays > maxUwDays) maxUwDays = curUwDays;
    }
  }

  const cagrPct = twr[n - 1] > 0 ? (Math.pow(twr[n - 1], 1 / years) - 1) * 100 : 0;
  const meanR = dailyRets.reduce((s, x) => s + x, 0) / Math.max(1, dailyRets.length);
  const varR = dailyRets.reduce((s, x) => s + (x - meanR) ** 2, 0) / Math.max(1, dailyRets.length - 1);
  const annVolPct = Math.sqrt(Math.max(0, varR) * 252) * 100;
  const rfDaily = 0.02 / 252;
  const sharpe = annVolPct > 0.05 ? ((meanR - rfDaily) * 252) / (annVolPct / 100) : 0;
  const calmar = Math.abs(maxDd) > 0.25 ? cagrPct / Math.abs(maxDd) : cagrPct > 0 ? 5 : 0;

  return {
    finalValue: round(finalVal, 2),
    totalInvested: round(totalInv, 2),
    totalReturnPct: round(((finalVal - totalInv) / totalInv) * 100, 2),
    cagrPct: round(cagrPct, 2),
    maxDrawdownPct: round(maxDd, 2),
    annVolPct: round(annVolPct, 2),
    sharpe: round(sharpe, 2),
    calmar: round(calmar, 2),
    longestUnderwaterMonths: round(maxUwDays / 21, 1),
    drawdownSeries: Array.from(dd, (x) => round(x, 2)),
  };
}

function alignFxSeries(dates, fxBars) {
  if (!Array.isArray(fxBars) || !fxBars.length) return null;
  const map = new Map();
  for (const b of fxBars) {
    if (Array.isArray(b) && b.length >= 5 && Number(b[4]) > 0) {
      map.set(String(b[0]).slice(0, 10), Number(b[4]));
    }
  }
  if (!map.size) return null;
  const out = new Float64Array(dates.length);
  let last = Number(fxBars[0][4]) || 7.0;
  for (let i = 0; i < dates.length; i++) {
    const hit = map.get(dates[i]);
    if (hit) last = hit;
    out[i] = last;
  }
  return out;
}

/**
 * Core deterministic simulation over slice [startIdx, endIdx] of precomputed indicators.
 * Strict zero look-ahead: signal observed at day i-1 close executes on day i.
 */
export function simulateSlice(ind, startIdx, endIdx, rawCfg, { fxBars = null, currency = "CNY", includeSeries = true } = {}) {
  const cfg = normalizeStrategyConfig(rawCfg);
  const sIdx = Math.max(1, Math.min(startIdx, ind.n - 2));
  const eIdx = Math.max(sIdx + 1, Math.min(endIdx, ind.n - 1));
  const len = eIdx - sIdx + 1;

  const feeRate = cfg.feeBps / 10000;
  const dailyCashFactor = Math.pow(1 + cfg.cashYieldPct / 100, 1 / 252);

  // Strategy state
  let stratCash = cfg.initialCapital;
  let stratShares = 0;
  let stratLastBuyDay = -999;
  let stratLastSignalDay = -999;
  let stratBuyCount = 0;
  let stratTrimCount = 0;
  let stratFeesPaid = 0;
  let stratDivCash = 0;

  // Initial deployment in regime_switch mode if signal active at start
  if (cfg.mode === "regime_switch" && evaluateEntrySignal(ind, sIdx - 1, cfg) && stratCash > 0) {
    const px = ind.closes[sIdx];
    const net = stratCash * (1 - feeRate);
    stratFeesPaid += stratCash - net;
    stratShares = net / px;
    stratCash = 0;
    stratBuyCount += 1;
    stratLastBuyDay = sIdx;
  } else if (cfg.mode === "smart_dca" && stratCash > 0) {
    // Deploy 50% of initial capital into base position so initial capital isn't stuck 100% idle in bull markets; keep 50% as dry powder reserve!
    const px = ind.closes[sIdx];
    const baseDeploy = stratCash * 0.5;
    const net = baseDeploy * (1 - feeRate);
    stratFeesPaid += baseDeploy - net;
    stratShares = net / px;
    stratCash -= baseDeploy;
    stratBuyCount += 1;
    stratLastBuyDay = sIdx;
  }

  // Naive Monthly DCA state (same initial capital + same monthly cash, mechanically 100% invested each month)
  let dcaShares = cfg.initialCapital > 0 ? (cfg.initialCapital * (1 - feeRate)) / ind.closes[sIdx] : 0;
  let dcaDivCash = 0;

  // Buy & Hold state (pure lump-sum equivalent normalized to same total invested capital at end)
  let bhShares = cfg.initialCapital > 0 ? (cfg.initialCapital * (1 - feeRate)) / ind.closes[sIdx] : 0;

  const dates = new Array(len);
  const stratEq = new Float64Array(len);
  const dcaEq = new Float64Array(len);
  const bhEq = new Float64Array(len);
  const invested = new Float64Array(len);
  const buyEvents = [];
  const trimEvents = [];

  let cumInvested = cfg.initialCapital;
  let prevMonth = ind.dates[sIdx].slice(0, 7);

  for (let k = 0; k < len; k++) {
    const i = sIdx + k;
    const d = ind.dates[i];
    const px = ind.closes[i];
    const month = d.slice(0, 7);

    // 1. Reserve cash earns defensive short-bond yield daily
    if (k > 0 && stratCash > 0) {
      stratCash *= dailyCashFactor;
    }

    // 2. Official dividend reinvestment on exact ex-dividend date
    if (cfg.reinvestDivs && ind.divPerShare[i] > 0 && px > 0) {
      const divP = ind.divPerShare[i];
      if (stratShares > 0) {
        const cashDiv = stratShares * divP;
        stratDivCash += cashDiv;
        stratShares += cashDiv / px;
      }
      if (dcaShares > 0) {
        const dCash = dcaShares * divP;
        dcaDivCash += dCash;
        dcaShares += dCash / px;
      }
      if (bhShares > 0) {
        bhShares += (bhShares * divP) / px;
      }
    }

    // 3. Monthly cashflow injection on first trading day of each new month
    if (k > 0 && month !== prevMonth && cfg.monthlyCash > 0) {
      prevMonth = month;
      cumInvested += cfg.monthlyCash;
      stratCash += cfg.monthlyCash;
      // Naive DCA mechanically buys immediately
      dcaShares += (cfg.monthlyCash * (1 - feeRate)) / px;
      // Buy & Hold baseline also receives same cashflow to keep apples-to-apples or stays pure lump-sum (we invest monthly in bh too only if initial=0)
      if (cfg.initialCapital === 0) {
        bhShares += (cfg.monthlyCash * (1 - feeRate)) / px;
      }
    }

    // 4. Signal evaluated STRICTLY on yesterday's close (i - 1) -> executed today at px
    if (k > 0) {
      const sigEntry = evaluateEntrySignal(ind, i - 1, cfg);
      const sigOverheat = evaluateOverheatSignal(ind, i - 1, cfg);

      if (cfg.mode === "smart_dca") {
        // Deploy from reserve pool when rule fires and cooldown passed
        if (sigEntry && stratCash >= 100 && i - stratLastSignalDay >= cfg.cooldownDays) {
          const deployAmt = Math.min(stratCash, Math.max(cfg.monthlyCash, stratCash * (cfg.deployFracPct / 100)));
          const net = deployAmt * (1 - feeRate);
          stratFeesPaid += deployAmt - net;
          stratShares += net / px;
          stratCash -= deployAmt;
          stratBuyCount += 1;
          stratLastBuyDay = i;
          stratLastSignalDay = i;
          if (includeSeries) buyEvents.push({ idx: k, date: d, price: px, amount: round(deployAmt, 0) });
        } else if (sigOverheat && stratShares > 0 && i - stratLastSignalDay >= cfg.cooldownDays) {
          // Overheat trim back into safety cushion (includes 1.5% short-term FIFO penalty if < 7 calendar days)
          const heldDays = i - stratLastBuyDay;
          const trimFee = heldDays < 5 ? Math.max(feeRate, 0.015) : feeRate;
          const trimShares = stratShares * (cfg.trimFracPct / 100);
          const gross = trimShares * px;
          const net = gross * (1 - trimFee);
          stratFeesPaid += gross - net;
          stratShares -= trimShares;
          stratCash += net;
          stratTrimCount += 1;
          stratLastSignalDay = i;
          if (includeSeries) trimEvents.push({ idx: k, date: d, price: px, amount: round(gross, 0) });
        }
      } else {
        // regime_switch mode: risk-on when entry condition holds, defensive cash/short-bond when broken
        if (sigEntry && stratCash > 100 && i - stratLastSignalDay >= cfg.cooldownDays) {
          const net = stratCash * (1 - feeRate);
          stratFeesPaid += stratCash - net;
          stratShares += net / px;
          stratCash = 0;
          stratBuyCount += 1;
          stratLastBuyDay = i;
          stratLastSignalDay = i;
          if (includeSeries) buyEvents.push({ idx: k, date: d, price: px, amount: round(net, 0) });
        } else if ((!sigEntry || sigOverheat) && stratShares > 0 && i - stratLastSignalDay >= cfg.cooldownDays) {
          const heldDays = i - stratLastBuyDay;
          const exitFee = heldDays < 5 ? Math.max(feeRate, 0.015) : feeRate;
          const gross = stratShares * px;
          const net = gross * (1 - exitFee);
          stratFeesPaid += gross - net;
          stratCash += net;
          stratShares = 0;
          stratTrimCount += 1;
          stratLastSignalDay = i;
          if (includeSeries) trimEvents.push({ idx: k, date: d, price: px, amount: round(gross, 0) });
        }
      }
    }

    dates[k] = d;
    invested[k] = cumInvested;
    stratEq[k] = stratCash + stratShares * px;
    dcaEq[k] = dcaShares * px;
    bhEq[k] = bhShares * px;
  }

  const stratStats = computePerfStats(dates, stratEq, invested);
  const dcaStats = computePerfStats(dates, dcaEq, invested);
  const bhInv = new Float64Array(len);
  bhInv.fill(cfg.initialCapital > 0 ? cfg.initialCapital : invested[len - 1]);
  const bhStats = computePerfStats(dates, bhEq, cfg.initialCapital > 0 ? bhInv : invested);

  // FX Attribution if USD asset + USDCNY series provided
  let fxAttribution = null;
  if (currency === "USD" && fxBars) {
    const fx = alignFxSeries(dates, fxBars);
    if (fx && fx[0] > 0) {
      const fxRetPct = ((fx[len - 1] - fx[0]) / fx[0]) * 100;
      const localRet = stratStats.totalReturnPct / 100;
      const fxR = fxRetPct / 100;
      const cnyTotalPct = ((1 + localRet) * (1 + fxR) - 1) * 100;
      fxAttribution = {
        currency: "USD",
        fxStart: round(fx[0], 4),
        fxEnd: round(fx[len - 1], 4),
        localReturnPct: stratStats.totalReturnPct,
        fxReturnPct: round(fxRetPct, 2),
        cnyReturnPct: round(cnyTotalPct, 2),
      };
    }
  }

  const baseResult = {
    startDate: dates[0],
    endDate: dates[len - 1],
    tradingDays: len,
    years: round((Date.parse(`${dates[len - 1]}T00:00:00Z`) - Date.parse(`${dates[0]}T00:00:00Z`)) / (365.25 * 86400000), 2),
    strategy: {
      ...stratStats,
      buyCount: stratBuyCount,
      trimCount: stratTrimCount,
      feesPaid: round(stratFeesPaid, 2),
      dividendsReinvested: round(stratDivCash, 2),
      endingCashReserve: round(stratCash, 2),
    },
    naiveDca: {
      ...dcaStats,
      dividendsReinvested: round(dcaDivCash, 2),
    },
    buyHold: bhStats,
    excessCagrPct: round(stratStats.cagrPct - dcaStats.cagrPct, 2),
    drawdownImprovementPct: round(Math.abs(dcaStats.maxDrawdownPct) - Math.abs(stratStats.maxDrawdownPct), 2),
    calmarDelta: round(stratStats.calmar - dcaStats.calmar, 2),
    fxAttribution,
  };

  if (!includeSeries) return baseResult;

  // Downsample equity curves cleanly to max ~420 points for silky SVG rendering
  const step = Math.max(1, Math.ceil(len / 420));
  const series = {
    dates: [],
    strategy: [],
    naiveDca: [],
    invested: [],
    stratDd: [],
    dcaDd: [],
    buyEvents: buyEvents.slice(-80),
    trimEvents: trimEvents.slice(-80),
  };
  for (let k = 0; k < len; k += step) {
    series.dates.push(dates[k]);
    series.strategy.push(round(stratEq[k], 2));
    series.naiveDca.push(round(dcaEq[k], 2));
    series.invested.push(round(invested[k], 2));
    series.stratDd.push(stratStats.drawdownSeries[k]);
    series.dcaDd.push(dcaStats.drawdownSeries[k]);
  }
  if (series.dates[series.dates.length - 1] !== dates[len - 1]) {
    series.dates.push(dates[len - 1]);
    series.strategy.push(round(stratEq[len - 1], 2));
    series.naiveDca.push(round(dcaEq[len - 1], 2));
    series.invested.push(round(invested[len - 1], 2));
    series.stratDd.push(stratStats.drawdownSeries[len - 1]);
    series.dcaDd.push(dcaStats.drawdownSeries[len - 1]);
  }
  // Remove bulky full-length drawdown arrays from stats object
  delete baseResult.strategy.drawdownSeries;
  delete baseResult.naiveDca.drawdownSeries;
  delete baseResult.buyHold.drawdownSeries;

  return { ...baseResult, series };
}

/**
 * Full 15Y Strategy Studio Backtest wrapper.
 */
export function runStrategyBacktest(rawBars, rawCfg = {}, { divs = [], fxBars = null, currency = "CNY" } = {}) {
  const cfg = normalizeStrategyConfig(rawCfg);
  const bars = sanitizeBarsForBacktest(rawBars);
  if (bars.length < 120) {
    return { error: "历史样本不足 120 个交易日，无法开展跨周期策略回测。" };
  }
  const ind = precomputeDailyIndicators(bars, divs);
  const endIdx = ind.n - 1;
  const targetDays = Math.round(cfg.horizonYears * 252);
  const startIdx = Math.max(60, endIdx - targetDays);
  const sim = simulateSlice(ind, startIdx, endIdx, cfg, { fxBars, currency, includeSeries: true });
  return {
    error: null,
    config: cfg,
    splitAdjustedCount: bars._splitAdjustedCount || 0,
    totalBarsAvailable: ind.n,
    ...sim,
  };
}

/**
 * Anti-Overfit Check #1: 5x5 2D Parameter Sensitivity Plateau Heatmap.
 * Sweeps neighboring parameter values to expose fragile overfit islands vs sturdy plateaus.
 */
export function runSensitivityGrid(rawBars, rawCfg = {}, { divs = [] } = {}) {
  const cfg = normalizeStrategyConfig(rawCfg);
  const bars = sanitizeBarsForBacktest(rawBars);
  if (bars.length < 120) return { error: "样本不足，无法生成参数敏感度高原。" };

  const ind = precomputeDailyIndicators(bars, divs);
  const endIdx = ind.n - 1;
  const startIdx = Math.max(60, endIdx - Math.round(cfg.horizonYears * 252));

  // Choose two informative axes based on mode
  const isRegimeMa = cfg.mode === "regime_switch" && cfg.useMa;
  const xLabel = isRegimeMa ? "趋势均线周期 (日)" : "52W 回撤阈值 (%)";
  const yLabel = isRegimeMa ? "换手冷却期 (日)" : "RSI(14) 阈值";

  const xValues = isRegimeMa
    ? [60, 120, 144, 200, 250]
    : [-4, -2, 0, 2, 4].map((d) => clamp(round(cfg.ddThreshPct + d, 1), 2, 40));

  const yValues = isRegimeMa
    ? [3, 5, 10, 15, 25]
    : [-8, -4, 0, 4, 8].map((d) => clamp(round(cfg.rsiThresh + d, 0), 18, 62));

  const cells = [];
  let sturdyCount = 0;

  for (let yi = 0; yi < yValues.length; yi++) {
    const row = [];
    for (let xi = 0; xi < xValues.length; xi++) {
      const testCfg = isRegimeMa
        ? { ...cfg, useMa: true, maWindow: xValues[xi], cooldownDays: yValues[yi] }
        : { ...cfg, useDrawdown: true, ddThreshPct: xValues[xi], useRsi: true, rsiThresh: yValues[yi] };

      const res = simulateSlice(ind, startIdx, endIdx, testCfg, { includeSeries: false });
      const beatsDca = res.calmarDelta >= -0.02 || res.drawdownImprovementPct >= 1.5;
      if (beatsDca) sturdyCount += 1;

      const isCenter = isRegimeMa
        ? xValues[xi] === cfg.maWindow && yValues[yi] === cfg.cooldownDays
        : xi === 2 && yi === 2;

      row.push({
        xi,
        yi,
        xVal: xValues[xi],
        yVal: yValues[yi],
        cagrPct: res.strategy.cagrPct,
        maxDdPct: res.strategy.maxDrawdownPct,
        calmar: res.strategy.calmar,
        calmarDelta: res.calmarDelta,
        excessCagrPct: res.excessCagrPct,
        ddImprovePct: res.drawdownImprovementPct,
        beatsDca,
        isCenter,
      });
    }
    cells.push(row);
  }

  const stabilityScore = round((sturdyCount / 25) * 100, 0);
  const verdict =
    stabilityScore >= 72
      ? { level: "ok", label: "稳健高原（参数容错宽，抗过拟合）" }
      : stabilityScore >= 44
      ? { level: "warn", label: "中等敏感（需结合样本外滚动核查）" }
      : { level: "err", label: "脆弱孤岛（疑似过拟合，慎用单点参数）" };

  return {
    error: null,
    xLabel,
    yLabel,
    xValues,
    yValues,
    cells,
    sturdyCount,
    totalCells: 25,
    stabilityScore,
    verdict,
  };
}

/**
 * Anti-Overfit Check #2: Rolling Walk-Forward Out-of-Sample Validation.
 * Optimizes parameters ONLY on the Train window (3Y), then freezes and tests on the unseen Test window (1Y).
 */
export function runWalkForwardValidation(rawBars, rawCfg = {}, { divs = [] } = {}) {
  const cfg = normalizeStrategyConfig(rawCfg);
  const bars = sanitizeBarsForBacktest(rawBars);
  if (bars.length < 520) {
    return { error: "样本不足 2 年，无法切分训练集与样本外实考窗口。", folds: [] };
  }

  const ind = precomputeDailyIndicators(bars, divs);
  const endIdx = ind.n - 1;
  const windowStart = Math.max(60, endIdx - Math.round(cfg.horizonYears * 252));
  const availDays = endIdx - windowStart;

  const trainDays = availDays >= 1100 ? 756 : 504; // 3Y train (or 2Y for 5Y series)
  const testDays = 252; // 1Y out-of-sample test
  const isRegimeMa = cfg.mode === "regime_switch" && cfg.useMa;

  const candidates = isRegimeMa
    ? [
        { maWindow: 60, cooldownDays: 5, label: "MA60/冷5日" },
        { maWindow: 120, cooldownDays: 10, label: "MA120/冷10日" },
        { maWindow: 144, cooldownDays: 10, label: "EMA144/冷10日" },
        { maWindow: 200, cooldownDays: 10, label: "MA200/冷10日" },
        { maWindow: 250, cooldownDays: 15, label: "MA250/冷15日" },
      ]
    : [
        { ddThreshPct: clamp(cfg.ddThreshPct - 3, 4, 35), rsiThresh: clamp(cfg.rsiThresh - 4, 22, 55) },
        { ddThreshPct: clamp(cfg.ddThreshPct - 3, 4, 35), rsiThresh: cfg.rsiThresh },
        { ddThreshPct: cfg.ddThreshPct, rsiThresh: clamp(cfg.rsiThresh - 4, 22, 55) },
        { ddThreshPct: cfg.ddThreshPct, rsiThresh: cfg.rsiThresh },
        { ddThreshPct: cfg.ddThreshPct, rsiThresh: clamp(cfg.rsiThresh + 4, 25, 60) },
        { ddThreshPct: clamp(cfg.ddThreshPct + 3, 5, 38), rsiThresh: cfg.rsiThresh },
        { ddThreshPct: clamp(cfg.ddThreshPct + 3, 5, 38), rsiThresh: clamp(cfg.rsiThresh + 4, 25, 60) },
      ].map((c) => ({ ...c, label: `回撤${c.ddThreshPct}%/RSI${c.rsiThresh}` }));

  const folds = [];
  let cursor = windowStart;
  while (cursor + trainDays + Math.floor(testDays * 0.6) <= endIdx) {
    const trStart = cursor;
    const trEnd = cursor + trainDays;
    const teStart = trEnd + 1;
    const teEnd = Math.min(endIdx, teStart + testDays - 1);

    let bestCand = candidates[0];
    let bestTrain = null;

    for (const cand of candidates) {
      const candCfg = isRegimeMa
        ? { ...cfg, useMa: true, maWindow: cand.maWindow, cooldownDays: cand.cooldownDays }
        : { ...cfg, useDrawdown: true, ddThreshPct: cand.ddThreshPct, useRsi: true, rsiThresh: cand.rsiThresh };
      const trRes = simulateSlice(ind, trStart, trEnd, candCfg, { includeSeries: false });
      const score = trRes.strategy.calmar + (trRes.calmarDelta > 0 ? 0.15 : 0);
      if (!bestTrain || score > bestTrain._score) {
        bestTrain = { ...trRes, _score: score };
        bestCand = cand;
      }
    }

    // Evaluate frozen bestCand on unseen Out-of-Sample test year!
    const frozenCfg = isRegimeMa
      ? { ...cfg, useMa: true, maWindow: bestCand.maWindow, cooldownDays: bestCand.cooldownDays }
      : { ...cfg, useDrawdown: true, ddThreshPct: bestCand.ddThreshPct, useRsi: true, rsiThresh: bestCand.rsiThresh };
    const oosRes = simulateSlice(ind, teStart, teEnd, frozenCfg, { includeSeries: false });

    folds.push({
      foldIndex: folds.length + 1,
      trainPeriod: `${ind.dates[trStart].slice(0, 7)} ~ ${ind.dates[trEnd].slice(0, 7)}`,
      testPeriod: `${ind.dates[teStart].slice(0, 7)} ~ ${ind.dates[teEnd].slice(0, 7)}`,
      chosenParams: bestCand.label,
      trainCalmar: bestTrain.strategy.calmar,
      oosStratRetPct: oosRes.strategy.totalReturnPct,
      oosDcaRetPct: oosRes.naiveDca.totalReturnPct,
      oosExcessPct: round(oosRes.strategy.totalReturnPct - oosRes.naiveDca.totalReturnPct, 2),
      oosStratDdPct: oosRes.strategy.maxDrawdownPct,
      oosDcaDdPct: oosRes.naiveDca.maxDrawdownPct,
      oosCalmar: oosRes.strategy.calmar,
      oosBeatDca: oosRes.strategy.calmar >= oosRes.naiveDca.calmar - 0.02 || oosRes.strategy.totalReturnPct >= oosRes.naiveDca.totalReturnPct,
    });

    cursor += testDays;
  }

  if (!folds.length) {
    return { error: "有效历史长度不足以生成样本外滚动折数。", folds: [] };
  }

  const winCount = folds.filter((f) => f.oosBeatDca).length;
  const oosWinRatePct = round((winCount / folds.length) * 100, 1);
  const avgTrainCalmar = folds.reduce((s, f) => s + f.trainCalmar, 0) / folds.length;
  const avgOosCalmar = folds.reduce((s, f) => s + f.oosCalmar, 0) / folds.length;
  const decayRatioPct = avgTrainCalmar > 0.05 ? round((avgOosCalmar / avgTrainCalmar) * 100, 1) : null;
  const avgOosDdSaved = round(
    folds.reduce((s, f) => s + (Math.abs(f.oosDcaDdPct) - Math.abs(f.oosStratDdPct)), 0) / folds.length,
    2
  );

  return {
    error: null,
    trainYears: round(trainDays / 252, 1),
    testYears: 1,
    foldCount: folds.length,
    winCount,
    oosWinRatePct,
    avgTrainCalmar: round(avgTrainCalmar, 2),
    avgOosCalmar: round(avgOosCalmar, 2),
    decayRatioPct,
    avgOosDdSaved,
    folds,
  };
}

/**
 * Anti-Overfit Check #3: Convert validated strategy rules into Cloud Sentinel JSON snippet.
 */
export function buildSentinelRuleExport(rawCfg, latest = null) {
  const cfg = normalizeStrategyConfig(rawCfg);
  const rules = [];
  const sym = cfg.symbol;
  const isCnEtf = (latest?.cn_etfs || []).some((e) => e.id === sym);
  const prefix = isCnEtf ? `cn_etfs[id=${sym}]` : `global_markets[id=${sym}]`;

  if (cfg.useDrawdown) {
    rules.push({
      id: `v15_${sym.toLowerCase()}_dd`,
      name: `${sym} 52周回撤触发观察 (≤-${cfg.ddThreshPct}%)`,
      metric_path: `${prefix}.drawdown_52w_pct`,
      operator: "<=",
      threshold: -cfg.ddThreshPct,
      unit: "%",
      severity: "watch",
      source: "V15策略工坊核验导出",
    });
  }
  if (cfg.useRsi) {
    rules.push({
      id: `v15_${sym.toLowerCase()}_rsi`,
      name: `${sym} RSI(14) 低位观察 (≤${cfg.rsiThresh})`,
      metric_path: `${prefix}.rsi14`,
      operator: "<=",
      threshold: cfg.rsiThresh,
      unit: "",
      severity: "watch",
      source: "V15策略工坊核验导出",
    });
  }
  if (cfg.usePct3y) {
    rules.push({
      id: `v15_${sym.toLowerCase()}_pct3y`,
      name: `${sym} 3年价格分位低位观察 (≤${cfg.pct3yThresh}%)`,
      metric_path: `${prefix}.pct_3y`,
      operator: "<=",
      threshold: cfg.pct3yThresh,
      unit: "%",
      severity: "watch",
      source: "V15策略工坊核验导出",
    });
  }
  if (!rules.length) {
    rules.push({
      id: `v15_${sym.toLowerCase()}_ma${cfg.maWindow}`,
      name: `${sym} MA${cfg.maWindow} 趋势线观察`,
      metric_path: `${prefix}.price`,
      operator: cfg.mode === "regime_switch" ? ">=" : "<=",
      threshold: 0,
      note: `对照 MA${cfg.maWindow} 动态位置`,
      severity: "info",
      source: "V15策略工坊核验导出",
    });
  }
  return {
    exported_from: "Global Flow Radar V15.0 Strategy Studio",
    symbol: sym,
    combinator: cfg.combinator,
    mode: cfg.mode,
    rules,
  };
}
