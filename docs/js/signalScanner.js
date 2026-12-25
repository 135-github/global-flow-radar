/**
 * Global Flow Radar V12.0 — Rule-Based Setup, Price-Level & 5Y Historical Evidence Scanner
 * Pure deterministic quantitative engine (zero DOM, zero external CDN, zero investment advice).
 *
 * Computes objective multi-factor setup status, concrete 3-tier support & overheat price ladders,
 * forward-only 5-year historical event-study statistics (with 20-day cooldown & split filtering),
 * and staggered tranche budget math across equities, ETFs, gold, and bonds.
 */

import { calcATR, calcBOLL, calcEMA, calcMACD, calcRSI, calcSMA, calcVegas } from "./indicators.js";

export const RADAR_STORAGE_KEY = "gfr_v12_radar_prefs_v1";

export const RADAR_PRESETS = {
  balanced: {
    id: "balanced",
    name: "稳健回调型",
    shortDesc: "兼顾回撤性价比、均线/维加斯支撑与资金流入（适合常规分批观察）",
    eventMode: "balanced",
    ddMin: 8,
    rsiMax: 42,
    vegasBandPct: 3.0,
    tempMax: 38,
    overheatRsi: 70,
    overheatMa250Pct: 20,
    sortBy: "opportunity",
  },
  value_dip: {
    id: "value_dip",
    name: "深跌左侧型",
    shortDesc: "聚焦深度回撤、低3年分位与超卖区间的逆向位置观察",
    eventMode: "dip",
    ddMin: 12,
    rsiMax: 35,
    vegasBandPct: 2.2,
    tempMax: 32,
    overheatRsi: 72,
    overheatMa250Pct: 22,
    sortBy: "opportunity",
  },
  trend_pullback: {
    id: "trend_pullback",
    name: "趋势回踩型",
    shortDesc: "聚焦大趋势仍向上、短线回踩 MA20/MA60/维加斯通道的测试位置",
    eventMode: "trend",
    ddMin: 5,
    rsiMax: 52,
    vegasBandPct: 3.2,
    tempMax: 55,
    overheatRsi: 72,
    overheatMa250Pct: 22,
    sortBy: "trend",
  },
  overheat_watch: {
    id: "overheat_watch",
    name: "高位过热复核",
    shortDesc: "按短线偏离度、RSI 与拥挤度排序，辅助核对再平衡与止盈纪律",
    eventMode: "overheat",
    ddMin: 8,
    rsiMax: 40,
    vegasBandPct: 3.0,
    tempMax: 35,
    overheatRsi: 68,
    overheatMa250Pct: 18,
    sortBy: "overheat",
  },
};

export const TRANCHE_STYLES = {
  pyramid: { id: "pyramid", label: "金字塔分批 (20% / 30% / 50%)", weights: [0.2, 0.3, 0.5] },
  equal: { id: "equal", label: "等额三份 (33% / 33% / 34%)", weights: [0.33, 0.33, 0.34] },
  front: { id: "front", label: "偏前均衡 (40% / 35% / 25%)", weights: [0.4, 0.35, 0.25] },
};

const BOND_ULTRA_SHORT_IDS = new Set(["511360", "SHY"]);
const BOND_SHORT_IDS = new Set(["511010"]);
const BOND_MID_IDS = new Set(["511520", "511260", "IEF", "TIP"]);
const BOND_CONV_IDS = new Set(["511380"]);
const BOND_LONG_IDS = new Set(["511090", "TLT"]);
const GOLD_CMD_IDS = new Set(["GLD", "518880", "BRENT", "SLV", "COPX"]);
const MACRO_REF_IDS = new Set(["VIX", "DXY", "USDCNY", "USDHKD"]);
const US_CROSS_IDS = new Set(["513100", "513500"]);
const HK_CROSS_IDS = new Set(["513130", "513630"]);
const GLOBAL_QDII_IDS = new Set(["513520", "513030", "513050"]);
const CN_SECTOR_IDS = new Set(["512480", "159928", "512010", "512800", "512660", "515030"]);

function finite(v) {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function round(v, d = 2) {
  if (!Number.isFinite(v)) return null;
  const f = 10 ** d;
  return Math.round(v * f) / f;
}

function median(arr) {
  if (!arr.length) return null;
  const s = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function percentileRank(values, target) {
  if (!values.length || !Number.isFinite(target)) return null;
  let le = 0;
  for (const v of values) {
    if (v <= target) le += 1;
  }
  return (le / values.length) * 100;
}

function quantile(values, q) {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const pos = Math.max(0, Math.min(s.length - 1, (s.length - 1) * q));
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return s[lo];
  return s[lo] + (s[hi] - s[lo]) * (pos - lo);
}

export function classifyRadarAsset(item) {
  const id = String(item?.id || item?.code || "");
  if (MACRO_REF_IDS.has(id)) {
    return { bucket: "macro_ref", label: "宏观参考锚", isBond: false, isMacroRef: true, volScale: 1.0, marketKey: "US" };
  }
  if (BOND_ULTRA_SHORT_IDS.has(id)) {
    return { bucket: "bond", label: id === "SHY" ? "美债短端 1-3Y" : "超短融现金增强", isBond: true, isMacroRef: false, volScale: 0.22, marketKey: id === "SHY" ? "US" : "CN" };
  }
  if (BOND_SHORT_IDS.has(id)) {
    return { bucket: "bond", label: "中短利率债", isBond: true, isMacroRef: false, volScale: 0.35, marketKey: "CN" };
  }
  if (BOND_MID_IDS.has(id)) {
    const isUs = id === "IEF" || id === "TIP";
    return { bucket: "bond", label: isUs ? "美债中长/TIPS" : "7-10Y 利率债", isBond: true, isMacroRef: false, volScale: isUs ? 0.55 : 0.42, marketKey: isUs ? "US" : "CN" };
  }
  if (BOND_CONV_IDS.has(id)) {
    return { bucket: "bond", label: "可转债 (股债混合)", isBond: true, isMacroRef: false, volScale: 0.65, marketKey: "CN" };
  }
  if (BOND_LONG_IDS.has(id) || item?.category === "利率债" || item?.region === "美债" || item?.region === "债券") {
    return {
      bucket: "bond",
      label: id === "TLT" ? "长久期美债" : "超长利率债",
      isBond: true,
      isMacroRef: false,
      volScale: id === "TLT" ? 0.85 : 0.55,
      marketKey: id === "TLT" ? "US" : "CN",
    };
  }
  if (GOLD_CMD_IDS.has(id) || item?.category === "商品黄金" || item?.region === "商品") {
    return { bucket: "gold_cmd", label: "贵金属与商品", isBond: false, isMacroRef: false, volScale: id === "SLV" || id === "COPX" ? 1.1 : 0.8, marketKey: "US" };
  }
  if (GLOBAL_QDII_IDS.has(id) || item?.region === "跨境") {
    return { bucket: "qdii", label: "全球跨境 QDII", isBond: false, isMacroRef: false, volScale: 1.0, marketKey: id === "513050" ? "HK" : "US" };
  }
  if (CN_SECTOR_IDS.has(id) || item?.region === "行业") {
    return { bucket: "sector", label: "A股核心行业", isBond: false, isMacroRef: false, volScale: 1.15, marketKey: "CN" };
  }
  if (US_CROSS_IDS.has(id) || item?.region === "美股" || item?.market === "US") {
    return { bucket: "us_eq", label: "美股宽基/科技", isBond: false, isMacroRef: false, volScale: 1.0, marketKey: "US" };
  }
  if (HK_CROSS_IDS.has(id) || item?.region === "港股" || item?.market === "HK") {
    return { bucket: "hk_eq", label: "港股核心", isBond: false, isMacroRef: false, volScale: 1.15, marketKey: "HK" };
  }
  return { bucket: "cn_eq", label: item?.category || "A股核心ETF", isBond: false, isMacroRef: false, volScale: 1.0, marketKey: "CN" };
}

export function resolveRules(customRules = {}) {
  const requested = customRules.presetId ?? customRules.id;
  const presetId = Object.hasOwn(RADAR_PRESETS, requested) ? requested : "balanced";
  const base = RADAR_PRESETS[presetId];
  const clampNum = (val, lo, hi, fb) => {
    const n = finite(val);
    return n == null ? fb : Math.max(lo, Math.min(hi, n));
  };
  return {
    ...base,
    presetId,
    ddMin: clampNum(customRules.ddMin, 2, 35, base.ddMin),
    rsiMax: clampNum(customRules.rsiMax, 18, 60, base.rsiMax),
    vegasBandPct: clampNum(customRules.vegasBandPct, 0.5, 10, base.vegasBandPct),
    tempMax: clampNum(customRules.tempMax, 15, 70, base.tempMax),
    overheatRsi: clampNum(customRules.overheatRsi, 58, 88, base.overheatRsi),
    overheatMa250Pct: clampNum(customRules.overheatMa250Pct, 6, 60, base.overheatMa250Pct),
  };
}

function getCotMatchForItem(item, positioning) {
  const contracts = positioning?.cot?.contracts || [];
  if (!contracts.length) return null;
  const id = String(item?.id || "");
  const targetCot = {
    SPY: "SPX", "513500": "SPX", DJI: "SPX", QQQ: "NDX", "513100": "NDX",
    GLD: "GOLD", "518880": "GOLD", TLT: "UST10Y", BRENT: "WTI", DXY: "DXY",
  }[id];
  if (!targetCot) return null;
  const hit = contracts.find((c) => c.id === targetCot);
  const pct = finite(hit?.latest?.percentile_3y);
  return pct != null ? { id: hit.id, name: hit.name, pct3y: pct, date: hit.latest.date, proxy: ["BRENT", "DJI", "TLT"].includes(id) } : null;
}

function getEqBondMatchForItem(item, latest) {
  const ratios = latest?.equity_bond_ratios || [];
  const id = String(item?.id || "");
  let pid = null;
  if (["510300", "510310", "159919", "510050", "512050", "159338", "000001"].includes(id)) pid = "CN_BROAD";
  else if (id === "512890") pid = "CN_DIV";
  else if (["SPY", "QQQ", "513500", "513100"].includes(id)) pid = "US_BROAD";
  if (!pid) return null;
  const hit = ratios.find((r) => r.id === pid);
  const pct = finite(hit?.percentile_3y);
  return pct != null ? { id: pid, label: hit.label || pid, pct3y: pct } : null;
}

function isSplitJump(prevClose, curClose) {
  if (!Number.isFinite(prevClose) || !Number.isFinite(curClose) || prevClose <= 0) return false;
  const r = curClose / prevClose;
  return r >= 1.8 || r <= 0.55;
}

/**
 * Compute technical indicators over the full OHLCV bar series.
 */
export function computeTechnicalSnapshot(bars, livePrice = null) {
  if (!Array.isArray(bars) || bars.length < 25) return null;
  const closes = bars.map((b) => Number(b[4]));
  const highs = bars.map((b) => Number(b[2]));
  const lows = bars.map((b) => Number(b[3]));
  const n = closes.length;
  const last = n - 1;
  const lastClose = closes[last];
  if (!Number.isFinite(lastClose) || lastClose <= 0) return null;

  const price = finite(livePrice) && livePrice > 0 ? livePrice : lastClose;
  const ma20Arr = calcSMA(closes, 20);
  const ma60Arr = calcSMA(closes, 60);
  const ma120Arr = calcSMA(closes, 120);
  const ma250Arr = calcSMA(closes, 250);
  const vegas = calcVegas(closes);
  const boll = calcBOLL(closes, 20, 2);
  const rsiArr = calcRSI(closes, 14);
  const macd = calcMACD(closes, 12, 26, 9);
  const atrArr = calcATR(bars, 14);

  const w252 = Math.min(252, n);
  let high52w = price;
  let low52w = price;
  for (let i = n - w252; i < n; i++) {
    if (highs[i] > high52w) high52w = highs[i];
    if (lows[i] > 0 && lows[i] < low52w) low52w = lows[i];
  }
  const recent = closes.slice(-756);
  const win3y = recent.length === 756 && recent.every(v => Number.isFinite(v) && v > 0) ? recent : [];
  const win1y = closes.slice(Math.max(0, n - w252));

  const ma20 = ma20Arr[last];
  const ma60 = ma60Arr[last];
  const ma120 = ma120Arr[last];
  const ma250 = ma250Arr[last];
  const ema144 = vegas.ema144[last];
  const ema169 = vegas.ema169[last];
  const bollUpper = boll.upper[last];
  const bollMid = boll.mid[last];
  const bollLower = boll.lower[last];
  const bollPctB =
    bollUpper != null && bollLower != null && bollUpper > bollLower
      ? (price - bollLower) / (bollUpper - bollLower)
      : null;

  const rsi14 = rsiArr[last];
  const macdHist = macd.hist[last];
  const prevHist = last > 0 ? macd.hist[last - 1] : null;
  let macdTurn = "flat";
  if (macdHist != null && prevHist != null) {
    if (macdHist > 0 && prevHist <= 0) macdTurn = "golden";
    else if (macdHist < 0 && prevHist >= 0) macdTurn = "death";
    else if (macdHist > prevHist) macdTurn = "rising";
    else macdTurn = "falling";
  }

  const atr14 = atrArr[last];
  const atrPct = atr14 != null && price > 0 ? (atr14 / price) * 100 : null;
  const dd52wPct = high52w > 0 ? ((price / high52w) - 1) * 100 : null;
  const pct52w = high52w > low52w ? ((price - low52w) / (high52w - low52w)) * 100 : null;
  const pct3y = percentileRank(win3y, price);
  const q15_1y = quantile(win1y, 0.15);
  const q25_3y = quantile(win3y, 0.25);
  const devMa250Pct = ma250 ? ((price / ma250) - 1) * 100 : null;
  const vegasMid = ema144 != null && ema169 != null ? (ema144 + ema169) / 2 : null;
  const vegasDistPct = vegasMid ? ((price / vegasMid) - 1) * 100 : null;

  const uptrend = Boolean(
    (ema144 != null && ema169 != null && price >= ema169 * 0.985 && ema144 >= ema169 * 0.992) ||
      (ma60 != null && ma250 != null && price >= ma250 && ma60 >= ma250 * 0.995)
  );

  return {
    asOf: String(bars[last][0]).slice(0, 10),
    barsCount: n,
    price,
    lastClose,
    ma20,
    ma60,
    ma120,
    ma250,
    ema144,
    ema169,
    vegasMid,
    bollUpper,
    bollMid,
    bollLower,
    bollPctB: round(bollPctB, 3),
    rsi14: round(rsi14, 1),
    macdHist: round(macdHist, 4),
    macdTurn,
    atr14: round(atr14, 4),
    atrPct: round(atrPct, 2),
    high52w: round(high52w, 4),
    low52w: round(low52w, 4),
    q15_1y: round(q15_1y, 4),
    q25_3y: round(q25_3y, 4),
    dd52wPct: round(dd52wPct, 2),
    pct52w: round(pct52w, 1),
    pct3y: round(pct3y, 1),
    devMa250Pct: round(devMa250Pct, 2),
    vegasDistPct: round(vegasDistPct, 2),
    uptrend,
  };
}

/**
 * Build concrete, strictly ordered 3-tier support levels + 1 overheat alert price.
 */
export function buildPriceLadder(item, tech, rules) {
  const cls = classifyRadarAsset(item);
  const price = finite(tech?.price ?? item?.price);
  if (!price || price <= 0) return null;

  const digits = price < 20 ? 3 : 2;
  const fmt = (v) => Number(v.toFixed(digits));
  const scale = cls.volScale;
  const high52w = finite(tech?.high52w) || (finite(item?.drawdown_52w_pct) != null && item.drawdown_52w_pct > -95 ? price / (1 + item.drawdown_52w_pct / 100) : price * 1.05);

  const step1Pct = Math.max(0.012, 0.045 * scale);
  const step2Pct = Math.max(0.025, (rules.ddMin / 100) * scale);
  const step3Pct = Math.max(0.04, ((rules.ddMin + 6) / 100) * scale);

  // Gather objective support candidates with clear labels
  const candidates = [];
  const pushCand = (val, basis) => {
    const n = finite(val);
    if (n && n > 0 && n < price * 1.015) candidates.push({ price: n, basis });
  };

  pushCand(tech?.ma20, "MA20 短期均线");
  pushCand(tech?.ma60, "MA60 季线支撑");
  pushCand(tech?.bollLower, "布林带下轨 BOLL(20,2)");
  pushCand(tech?.ema144, "维加斯通道上沿 EMA144");
  pushCand(tech?.ema169, "维加斯通道下沿 EMA169");
  pushCand(tech?.ma120, "MA120 半年线");
  pushCand(tech?.ma250, "MA250 年线支撑");
  pushCand(tech?.q15_1y, "近1年 15% 低位分位");
  pushCand(tech?.q25_3y, "近3年 25% 低位分位");
  pushCand(high52w * (1 - step1Pct), `距52周高点回撤 -${(step1Pct * 100).toFixed(1)}%`);
  pushCand(high52w * (1 - step2Pct), `距52周高点回撤 -${(step2Pct * 100).toFixed(1)}%`);
  pushCand(high52w * (1 - step3Pct), `距52周高点回撤 -${(step3Pct * 100).toFixed(1)}%`);

  // Deduplicate & sort descending (nearest below price first)
  candidates.sort((a, b) => b.price - a.price);
  const minGap = Math.max(0.012, 0.025 * scale);

  // Pick Tier 1 (nearest mild pullback / support <= 1.01 * price)
  let t1 = candidates.find((c) => c.price <= price * 1.005 && c.price >= price * (1 - Math.max(0.04, 0.08 * scale)));
  if (!t1) t1 = { price: price * (1 - step1Pct * 0.7), basis: `轻度回撤 -${(step1Pct * 70).toFixed(1)}% 观察位` };

  // Pick Tier 2 strictly below Tier 1
  const t2TargetMax = t1.price * (1 - minGap);
  const t2TargetMin = t1.price * (1 - Math.max(0.06, 0.14 * scale));
  let t2 = candidates.find((c) => c.price <= t2TargetMax && c.price >= t2TargetMin);
  if (!t2) {
    const fallbackP2 = Math.min(t2TargetMax, high52w * (1 - step2Pct));
    t2 = {
      price: fallbackP2 > 0 ? fallbackP2 : t1.price * (1 - minGap * 1.5),
      basis: tech?.vegasMid && tech.vegasMid <= t2TargetMax ? "维加斯中轨/中度回调位" : `中度回调 -${(step2Pct * 100).toFixed(1)}% 观察位`,
    };
  }
  if (t2.price >= t1.price * (1 - minGap * 0.5)) {
    t2 = { price: t1.price * (1 - minGap * 1.3), basis: `中度回调参考 (-${(minGap * 130).toFixed(1)}%)` };
  }

  // Pick Tier 3 strictly below Tier 2
  const t3TargetMax = t2.price * (1 - minGap);
  let t3 = candidates.find((c) => c.price <= t3TargetMax && c.price >= t2.price * (1 - Math.max(0.08, 0.22 * scale)));
  if (!t3) {
    const fallbackP3 = Math.min(t3TargetMax, high52w * (1 - step3Pct));
    t3 = {
      price: fallbackP3 > 0 ? fallbackP3 : t2.price * (1 - minGap * 1.6),
      basis: `深度回调 -${(step3Pct * 100).toFixed(1)}% 观察位`,
    };
  }
  if (t3.price >= t2.price * (1 - minGap * 0.5)) {
    t3 = { price: t2.price * (1 - minGap * 1.4), basis: `深度回调参考 (-${(minGap * 140).toFixed(1)}%)` };
  }

  // Pick Overheat警戒位 strictly above current price (or near upper band if already stretched)
  const overheatCands = [];
  if (finite(tech?.bollUpper)) overheatCands.push({ price: tech.bollUpper, basis: "布林带上轨 BOLL(20,2)" });
  if (finite(tech?.ma250)) {
    const stretch = tech.ma250 * (1 + (rules.overheatMa250Pct / 100) * scale);
    overheatCands.push({ price: stretch, basis: `年线 MA250 偏离 +${(rules.overheatMa250Pct * scale).toFixed(0)}%` });
  }
  if (high52w > price * 1.005) overheatCands.push({ price: high52w, basis: "近52周前高压力位" });
  overheatCands.push({ price: price * (1 + Math.max(0.03, 0.08 * scale)), basis: `短线偏离 +${(Math.max(3, 8 * scale)).toFixed(1)}% 警戒位` });

  // Pick the tightest sensible overheat line above t1 (preferring >= price * 0.99)
  overheatCands.sort((a, b) => a.price - b.price);
  const oh = overheatCands.find((c) => c.price >= price * 0.995) || overheatCands[overheatCands.length - 1];

  const makeLevel = (key, label, shortLabel, rawPrice, basis, isOverheat = false) => {
    const p = fmt(rawPrice);
    const gapPct = round(((p / price) - 1) * 100, 2);
    const reached = isOverheat ? price >= p * 0.998 : price <= p * 1.005;
    return { key, label, shortLabel, price: p, basis, gapPct, reached, isOverheat };
  };

  return {
    digits,
    currentPrice: fmt(price),
    tier1: makeLevel("tier1", "第一观察位（轻度回调/支撑）", "一档观察位", t1.price, t1.basis, false),
    tier2: makeLevel("tier2", "第二观察位（中度回调/通道）", "二档观察位", t2.price, t2.basis, false),
    tier3: makeLevel("tier3", "第三观察位（深度回调/年线）", "三档观察位", t3.price, t3.basis, false),
    overheat: makeLevel("overheat", "高位过热警戒位（复核再平衡）", "过热警戒位", oh.price, oh.basis, true),
  };
}

/**
 * Forward-only 5-year historical event-study backtester (strictly zero look-ahead, 20D cooldown).
 */
export function runSetupEventStudy(bars, mode = "balanced", customRules = {}, item = null) {
  const rules = resolveRules(customRules);
  const cls = classifyRadarAsset(item || {});
  const scale = cls.volScale;
  const modeLabels = {
    balanced: "稳健回调或趋势回踩条件",
    dip: "深度回撤 + 低 RSI 左侧条件",
    trend: "上升趋势回踩均线/维加斯通道",
    overheat: "高位过热 / 偏离警戒条件",
  };

  const emptyRes = {
    mode,
    modeLabel: modeLabels[mode] || modeLabels.balanced,
    triggerCount: 0,
    lowSample: true,
    horizons: { d20: null, d60: null, d120: null },
    ddSampleCount: 0,
    medianMaxDd60Pct: null,
    recentEvents: [],
  };

  if (!Array.isArray(bars) || bars.length < 180) return emptyRes;

  const closes = bars.map((b) => Number(b[4]));
  const highs = bars.map((b) => Number(b[2]));
  const lows = bars.map((b) => Number(b[3]));
  const n = closes.length;

  const ma60 = calcSMA(closes, 60);
  const ma250 = calcSMA(closes, 250);
  const vegas = calcVegas(closes);
  const boll = calcBOLL(closes, 20, 2);
  const rsi14 = calcRSI(closes, 14);

  const effDd = rules.ddMin * scale;
  const effBand = (rules.vegasBandPct / 100) * Math.max(0.6, scale);
  const effMa250Stretch = rules.overheatMa250Pct * scale;
  const cooldown = 20;

  const events = [];
  let lastTriggerIdx = -999;

  for (let i = 60; i <= n - 21; i++) {
    if (i - lastTriggerIdx < cooldown) continue;
    const c = closes[i];
    if (!Number.isFinite(c) || c <= 0) continue;

    // Trailing 252-bar high (strictly backward-looking)
    let hi = -Infinity;
    const startW = Math.max(0, i - 251);
    for (let j = startW; j <= i; j++) {
      if (highs[j] > hi) hi = highs[j];
    }
    const ddPct = hi > 0 ? ((c / hi) - 1) * 100 : 0;
    const r = rsi14[i];
    const bUp = boll.upper[i];
    const bLo = boll.lower[i];
    const pctB = bUp != null && bLo != null && bUp > bLo ? (c - bLo) / (bUp - bLo) : null;
    const e144 = vegas.ema144[i];
    const e169 = vegas.ema169[i];
    const m60 = ma60[i];
    const m250 = ma250[i];

    const isDip =
      (ddPct <= -effDd && r != null && r <= rules.rsiMax) ||
      (pctB != null && pctB <= 0.12 && r != null && r <= Math.min(45, rules.rsiMax + 3) && ddPct <= -effDd * 0.65);

    const isTrend = Boolean(
      e144 != null &&
        e169 != null &&
        e144 >= e169 * 0.995 &&
        c >= e169 * (1 - effBand * 0.6) &&
        Math.abs(c / ((e144 + e169) / 2) - 1) <= effBand &&
        r != null &&
        r >= 32 &&
        r <= 58
    ) || Boolean(
      m60 != null &&
        m250 != null &&
        m60 >= m250 &&
        c >= m250 &&
        Math.abs(c / m60 - 1) <= effBand * 0.7 &&
        r != null &&
        r >= 35 &&
        r <= 54
    );

    const isOverheat =
      (r != null && r >= rules.overheatRsi && (pctB == null || pctB >= 0.85)) ||
      (m250 != null && ((c / m250) - 1) * 100 >= effMa250Stretch && (r == null || r >= 60));

    let matched = false;
    if (mode === "dip") matched = isDip;
    else if (mode === "trend") matched = isTrend;
    else if (mode === "overheat") matched = isOverheat;
    else matched = isDip || isTrend;

    if (!matched) continue;

    // One pass, validating each horizon independently. Count wins before display rounding.
    let ret20 = null, ret60 = null, ret120 = null, maxDd60 = null;
    let minLow = c;
    for (let h = 1; h <= 120 && i + h < n; h++) {
      const k = i + h;
      if (!Number.isFinite(closes[k]) || closes[k] <= 0 || isSplitJump(closes[k - 1], closes[k])) break;
      if (h <= 60) minLow = lows[k] > 0 ? Math.min(minLow, lows[k]) : NaN;
      if (h === 20) ret20 = (closes[k] / c - 1) * 100;
      if (h === 60) {
        ret60 = (closes[k] / c - 1) * 100;
        if (Number.isFinite(minLow)) maxDd60 = (minLow / c - 1) * 100;
      }
      if (h === 120) ret120 = (closes[k] / c - 1) * 100;
    }

    lastTriggerIdx = i;
    events.push({
      date: String(bars[i][0]).slice(0, 10),
      close: round(c, c < 20 ? 3 : 2),
      rsi: round(r, 1),
      ddPct: round(ddPct, 1),
      ret20,
      ret60,
      ret120,
      maxDd60,
    });
  }

  const summarize = (key) => {
    const vals = events.map((e) => e[key]).filter((v) => v != null);
    if (!vals.length) return null;
    const pos = vals.filter((v) => v > 0).length;
    return {
      n: vals.length,
      winRatePct: round((pos / vals.length) * 100, 1),
      medianPct: round(median(vals), 2),
      avgPct: round(vals.reduce((s, v) => s + v, 0) / vals.length, 2),
    };
  };

  const ddVals = events.map((e) => e.maxDd60).filter((v) => v != null);

  return {
    mode,
    modeLabel: modeLabels[mode] || modeLabels.balanced,
    triggerCount: events.length,
    lowSample: events.length < 3,
    horizons: {
      d20: summarize("ret20"),
      d60: summarize("ret60"),
      d120: summarize("ret120"),
    },
    ddSampleCount: ddVals.length,
    medianMaxDd60Pct: ddVals.length ? round(median(ddVals), 2) : null,
    recentEvents: events.slice(-5).reverse(),
  };
}

/**
 * Evaluate a single instrument across all 6 objective condition checks + price ladder + plain-Chinese brief.
 */
export function evaluateInstrumentSetup(item, bars, context = {}, customRules = {}) {
  const rules = resolveRules(customRules);
  const cls = classifyRadarAsset(item);
  const livePrice = finite(context.rtQuote?.price ?? item?._livePrice);
  // History arrays belong to one immutable snapshot. Pure callers need no cache.
  const cached = context.techCache?.get(bars);
  const tech = cached?.price === livePrice ? cached.tech : computeTechnicalSnapshot(bars, livePrice);
  if (tech && cached?.tech !== tech) context.techCache?.set(bars, { price: livePrice, tech });

  const price = finite(tech?.price ?? livePrice ?? item?.price);
  const changePct = finite(context.rtQuote?.changePct ?? item?.change_pct);
  const dd52wPct = finite(tech?.dd52wPct ?? item?.drawdown_52w_pct);
  const pct52w = finite(tech?.pct52w ?? item?.percentile_52w);
  const pct3y = finite(tech?.pct3y);
  const rsi14 = finite(tech?.rsi14);
  const devMa250Pct = finite(tech?.devMa250Pct);
  const vegasDistPct = finite(tech?.vegasDistPct);
  const bollPctB = finite(tech?.bollPctB);

  const marketTempObj = context.latest?.temperatures?.[cls.marketKey];
  const marketTemp = finite(marketTempObj?.score);
  const flow5dYi = finite(item?.flow_5d_yi);
  const flow20dYi = finite(item?.flow_20d_yi);
  const cotInfo = getCotMatchForItem(item, context.positioning);
  const eqBondInfo = getEqBondMatchForItem(item, context.latest);
  const qdiiRow = (context.latest?.qdii_monitor?.items || []).find((q) => q.id === item.id) || null;
  const qdiiPremiumPct = finite(qdiiRow?.premium_pct ?? item?.premium_pct);
  const qdiiHighPremium = qdiiPremiumPct != null && qdiiPremiumPct >= 3.0;

  const effDd = round(rules.ddMin * cls.volScale, 1);
  const effBand = round(rules.vegasBandPct * Math.max(0.65, cls.volScale), 1);
  const effMa250Stretch = round(rules.overheatMa250Pct * cls.volScale, 1);

  // Check 1: Drawdown / Pullback zone
  const ddMet = dd52wPct != null && dd52wPct <= -effDd;
  const ddCheck = {
    id: "dd_zone",
    direction: "entry",
    label: "回撤空间到位",
    met: ddMet,
    actualText: dd52wPct != null ? `52周回撤 ${dd52wPct.toFixed(1)}%` : "暂无回撤数据",
    ruleText: `回撤 ≤ -${effDd}%${cls.isBond ? " (债市久期校准)" : ""}`,
  };

  // Check 2: Low / Oversold zone (RSI / BOLL / 3Y Percentile)
  const lowMet = Boolean(
    (rsi14 != null && rsi14 <= rules.rsiMax) ||
      (bollPctB != null && bollPctB <= 0.16) ||
      (pct3y != null && pct3y <= 25)
  );
  const lowParts = [];
  if (rsi14 != null) lowParts.push(`RSI ${rsi14.toFixed(1)}`);
  if (pct3y != null) lowParts.push(`3年分位 ${pct3y.toFixed(0)}%`);
  if (bollPctB != null) lowParts.push(`布林位置 ${(bollPctB * 100).toFixed(0)}%`);
  const lowCheck = {
    id: "low_zone",
    direction: "entry",
    label: "低位/超卖区间",
    met: lowMet,
    actualText: lowParts.join(" · ") || "等待深度日线",
    ruleText: `RSI ≤ ${rules.rsiMax} 或 3年分位 ≤ 25% 或 触及布林下轨`,
  };

  // Check 3: Uptrend Pullback onto Support (MA20/MA60/Vegas Tunnel)
  const nearVegas = vegasDistPct != null && vegasDistPct >= -effBand * 0.7 && vegasDistPct <= effBand;
  const ma60Dist = tech?.ma60 && price ? ((price / tech.ma60) - 1) * 100 : null;
  const nearMa60 = ma60Dist != null && ma60Dist >= -effBand * 0.6 && ma60Dist <= effBand * 0.85;
  const trendMet = Boolean(
    tech?.uptrend && (nearVegas || nearMa60) && (rsi14 == null || (rsi14 >= 34 && rsi14 <= 58))
  );
  const trendCheck = {
    id: "trend_support",
    direction: "entry",
    label: "上升趋势回踩支撑",
    met: trendMet,
    actualText: tech
      ? `${tech.uptrend ? "年线/维加斯多头" : "非多头排列"}${vegasDistPct != null ? ` · 距维加斯 ${vegasDistPct >= 0 ? "+" : ""}${vegasDistPct.toFixed(1)}%` : ""}`
      : "加载5年日线后计算",
    ruleText: `多头趋势且回踩维加斯/MA60 ±${effBand}% 内`,
  };

  // Check 4: Smart-Money Flow / Sentiment / Bond-Equity Resonance
  const flowPos = (flow5dYi != null && flow5dYi > 0.5) || (flow20dYi != null && flow20dYi > 2);
  const tempCold = marketTemp != null && marketTemp <= rules.tempMax;
  const cotCold = cotInfo != null && cotInfo.pct3y <= 25;
  const eqBondCheap = eqBondInfo != null && eqBondInfo.pct3y <= 30;
  const flowMet = Boolean(flowPos || tempCold || cotCold || eqBondCheap);
  const flowNotes = [];
  if (flow5dYi != null) flowNotes.push(`5日申赎${item.flow_as_of ? "（截至 " + item.flow_as_of + "）" : ""} ${flow5dYi >= 0 ? "+" : ""}${flow5dYi.toFixed(1)}亿`);
  if (marketTemp != null) flowNotes.push(`${cls.marketKey}温度 ${marketTemp.toFixed(0)}`);
  const cotLabel = cotInfo && `COT ${cotInfo.id}${cotInfo.proxy ? " 代理" : ""} 分位 ${cotInfo.pct3y.toFixed(0)}%${cotInfo.date ? " · " + cotInfo.date : ""}`;
  if (cotLabel) flowNotes.push(cotLabel);
  if (eqBondInfo) flowNotes.push(`股债3年分位 ${eqBondInfo.pct3y.toFixed(0)}%`);
  const flowCheck = {
    id: "flow_macro",
    direction: "entry",
    label: "资金/温度/情绪共振",
    met: flowMet,
    actualText: flowNotes.join(" · ") || "暂无附加资金流",
    ruleText: `ETF净流入 或 温度 ≤ ${rules.tempMax} 或 COT/股债分位偏低`,
  };

  // Check 5: Overheat Stretch
  const overheatMet = Boolean(
    (rsi14 != null && rsi14 >= rules.overheatRsi) ||
      (devMa250Pct != null && devMa250Pct >= effMa250Stretch) ||
      (bollPctB != null && bollPctB >= 0.96 && (rsi14 == null || rsi14 >= 64))
  );
  const ohParts = [];
  if (rsi14 != null) ohParts.push(`RSI ${rsi14.toFixed(1)}`);
  if (devMa250Pct != null) ohParts.push(`偏离年线 ${devMa250Pct >= 0 ? "+" : ""}${devMa250Pct.toFixed(1)}%`);
  const overheatCheck = {
    id: "overheat_stretch",
    direction: "overheat",
    label: "短线过热/偏离过大",
    met: overheatMet,
    actualText: ohParts.join(" · ") || "暂未偏离",
    ruleText: `RSI ≥ ${rules.overheatRsi} 或 偏离MA250 ≥ +${effMa250Stretch}%`,
  };

  // Check 6: Crowded / High-Percentile Risk
  const crowdedMet = Boolean(
    (marketTemp != null && marketTemp >= 75) ||
      (cotInfo != null && cotInfo.pct3y >= 85) ||
      (pct52w != null && pct52w >= 95 && (rsi14 == null || rsi14 >= 64))
  );
  const crowdedCheck = {
    id: "crowded_risk",
    direction: "overheat",
    label: "高位拥挤复核",
    met: crowdedMet,
    actualText:
      [
        pct52w != null ? `52周分位 ${pct52w.toFixed(0)}%` : null,
        marketTemp != null ? `温度 ${marketTemp.toFixed(0)}` : null,
        cotLabel,
      ]
        .filter(Boolean)
        .join(" · ") || "暂无拥挤读数",
    ruleText: "温度 ≥ 75 或 COT 3年分位 ≥ 85% 或 52周极高位",
  };

  const checks = [ddCheck, lowCheck, trendCheck, flowCheck, overheatCheck, crowdedCheck];
  const entryMetCount = [ddCheck, lowCheck, trendCheck, flowCheck].filter((c) => c.met).length;
  const overheatMetCount = [overheatCheck, crowdedCheck].filter((c) => c.met).length;

  // Compute transparent 0-100 continuous opportunity & overheat scores
  let oppScore = 0;
  if (dd52wPct != null) {
    oppScore += Math.max(0, Math.min(30, ((-dd52wPct) / Math.max(effDd, 1)) * 24));
  }
  if (rsi14 != null) {
    oppScore += Math.max(0, Math.min(25, ((60 - rsi14) / Math.max(60 - rules.rsiMax, 8)) * 22));
  } else if (pct52w != null) {
    oppScore += Math.max(0, Math.min(25, ((60 - pct52w) / 60) * 20));
  }
  if (pct3y != null && pct3y < 50) {
    oppScore += Math.min(15, ((50 - pct3y) / 50) * 15);
  }
  if (trendMet) oppScore += 22;
  if (flowPos) oppScore += 12;
  if (tempCold) oppScore += 10;
  if (cotCold || eqBondCheap) oppScore += 8;
  if (tech?.macdTurn === "golden" || (tech?.macdTurn === "rising" && rsi14 != null && rsi14 < 50)) oppScore += 6;
  oppScore = Math.max(0, Math.min(100, Math.round(oppScore)));

  let ohScore = 0;
  if (rsi14 != null && rsi14 > 55) {
    ohScore += Math.min(38, ((rsi14 - 55) / Math.max(rules.overheatRsi - 55, 8)) * 32);
  }
  if (devMa250Pct != null && devMa250Pct > 5) {
    ohScore += Math.min(32, ((devMa250Pct - 5) / Math.max(effMa250Stretch - 5, 5)) * 28);
  }
  if (pct52w != null && pct52w > 75) ohScore += Math.min(15, ((pct52w - 75) / 25) * 15);
  if (bollPctB != null && bollPctB > 0.85) ohScore += Math.min(12, (bollPctB - 0.85) * 60);
  if (marketTemp != null && marketTemp >= 70) ohScore += Math.min(12, (marketTemp - 65) * 0.6);
  if (cotInfo && cotInfo.pct3y >= 80) ohScore += 10;
  ohScore = Math.max(0, Math.min(100, Math.round(ohScore)));

  // Determine clear neutral status badge
  let statusId = "neutral_wait";
  let statusLabel = "中性等待区间";
  let statusTone = "neutral";
  if (cls.isMacroRef) {
    statusId = "macro_anchor";
    statusLabel = "宏观风向参考";
    statusTone = "neutral";
  } else if (ohScore >= 60 || (overheatMet && crowdedMet)) {
    statusId = "overheat_alert";
    statusLabel = "高位过热（复核再平衡）";
    statusTone = "overheat";
  } else if (oppScore >= 62 && entryMetCount >= 2) {
    statusId = "resonance_entry";
    statusLabel = "多条件共振（重点观察）";
    statusTone = "strong";
  } else if (ddMet || lowMet) {
    statusId = "dip_entry";
    statusLabel = "低位回调观察区";
    statusTone = "entry";
  } else if (trendMet) {
    statusId = "trend_entry";
    statusLabel = "趋势回踩支撑位";
    statusTone = "trend";
  }

  const ladder = buildPriceLadder(item, tech, rules);

  // Build 3 plain-Chinese sentences for non-technical users
  const posText = [
    price != null ? `当前参考价 ${price.toFixed(price < 20 ? 3 : 2)}` : "价格待更新",
    dd52wPct != null ? `距52周高点 ${dd52wPct.toFixed(1)}%` : null,
    pct3y != null ? `近3年分位 ${pct3y.toFixed(0)}%` : null,
    rsi14 != null ? `RSI(14)=${rsi14.toFixed(1)}` : null,
  ]
    .filter(Boolean)
    .join("，");

  let actionText = "";
  if (cls.isMacroRef) {
    actionText = "该项属于全球宏观风向指标（波动率/汇率/美元），用于辅助判断股市、债市与黄金的外部定价环境。";
  } else if (statusId === "overheat_alert") {
    actionText = `已触发高位过热复核条件（过热分 ${ohScore}/100），价格接近或突破过热警戒位 ${ladder?.overheat?.price ?? "—"}，可对照个人资产比例检查是否偏离上限。`;
  } else if (statusId === "resonance_entry" || statusId === "dip_entry" || statusId === "trend_entry") {
    const metNames = checks.filter((c) => c.direction === "entry" && c.met).map((c) => c.label).join(" + ");
    actionText = `已满足 ${entryMetCount}/4 项低位/支撑观察条件（${metNames}），${
      ladder?.tier1?.reached
        ? `当前价已进入第一观察位（${ladder.tier1.price}）区间，可参考下方二/三档阶梯控制节奏。`
        : `距第一观察位 ${ladder?.tier1?.price ?? "—"}（${ladder?.tier1?.basis || ""}）约 ${ladder?.tier1?.gapPct ?? "—"}%。`
    }`;
  } else {
    actionText = `目前仅满足 ${entryMetCount}/4 项观察条件，处于中间震荡区间；可一键为第一观察位（${ladder?.tier1?.price ?? "—"}，还差 ${ladder?.tier1?.gapPct ?? "—"}%）设立本地到价提醒，耐心等待。`;
  }

  if (qdiiHighPremium) {
    actionText += ` 注意：该跨境 ETF 当前官方净值溢价 +${qdiiPremiumPct.toFixed(2)}%（${qdiiRow?.status_label || "高溢价"}），需特别防范溢价回落带来的额外成本。`;
  }

  return {
    id: item.id,
    name: item.name || item.id,
    region: item.region || "A股",
    bucket: cls.bucket,
    bucketLabel: cls.label,
    isBond: cls.isBond,
    isMacroRef: cls.isMacroRef,
    qdiiPremiumPct,
    qdiiHighPremium,
    qdiiStatusLabel: qdiiRow?.status_label || null,
    isHeld: Boolean(context.heldIds?.has(item.id)),
    isWatched: Boolean(context.watchIds?.has(item.id)),
    hasDeepBars: Boolean(tech),
    price,
    changePct,
    dd52wPct,
    pct52w,
    pct3y,
    rsi14,
    devMa250Pct,
    vegasDistPct,
    flow5dYi,
    marketTemp,
    cotInfo,
    eqBondInfo,
    opportunityScore: oppScore,
    overheatScore: ohScore,
    entryMetCount,
    overheatMetCount,
    statusId,
    statusLabel,
    statusTone,
    checks,
    ladder,
    tech,
    summaryLines: [posText, actionText],
  };
}

/**
 * Scan & rank all catalog instruments according to the active preset/rules.
 */
export function scanAllInstruments(catalogItems, seriesMap = {}, context = {}, customRules = {}) {
  const rules = resolveRules(customRules);
  const results = [];
  for (const item of catalogItems || []) {
    if (!item?.id) continue;
    const bars = seriesMap[item.id] || null;
    results.push(evaluateInstrumentSetup(item, bars, context, rules));
  }

  results.sort((a, b) => {
    // Macro reference anchors stay below investable targets unless explicitly filtered
    if (a.isMacroRef !== b.isMacroRef) return a.isMacroRef ? 1 : -1;
    if (rules.sortBy === "overheat") {
      return (b.overheatScore - a.overheatScore) || (b.opportunityScore - a.opportunityScore);
    }
    if (rules.sortBy === "trend") {
      const aT = a.checks.find((c) => c.id === "trend_support")?.met ? 1 : 0;
      const bT = b.checks.find((c) => c.id === "trend_support")?.met ? 1 : 0;
      return (bT - aT) || (b.opportunityScore - a.opportunityScore);
    }
    return (b.opportunityScore - a.opportunityScore) || (b.entryMetCount - a.entryMetCount);
  });

  const investable = results.filter((r) => !r.isMacroRef);
  const summary = {
    total: investable.length,
    deepCount: results.filter((r) => r.hasDeepBars).length,
    resonanceCount: investable.filter((r) => r.statusId === "resonance_entry").length,
    entryCount: investable.filter((r) => ["resonance_entry", "dip_entry", "trend_entry"].includes(r.statusId)).length,
    overheatCount: investable.filter((r) => r.statusId === "overheat_alert").length,
    neutralCount: investable.filter((r) => r.statusId === "neutral_wait").length,
  };

  return { rules, results, summary };
}

/**
 * Compute staggered 3-tier budget allocation & blended average cost (objective math only).
 */
export function buildTranchePlan(ladder, budgetAmount = 10000, styleId = "pyramid") {
  if (!ladder?.tier1 || !ladder?.tier2 || !ladder?.tier3) return null;
  const budget = round(Math.max(100, finite(budgetAmount) ?? 10000));
  let cents = Math.round(budget * 100);
  const style = TRANCHE_STYLES[styleId] || TRANCHE_STYLES.pyramid;
  const tiers = [ladder.tier1, ladder.tier2, ladder.tier3];

  let totalShares = 0;
  const rows = tiers.map((t, idx) => {
    const weight = style.weights[idx];
    const portion = idx === tiers.length - 1 ? cents : Math.round(budget * 100 * weight);
    cents -= portion;
    const amount = portion / 100;
    const estShares = t.price > 0 ? amount / t.price : 0;
    totalShares += estShares;
    return {
      key: t.key,
      label: t.shortLabel,
      basis: t.basis,
      price: t.price,
      gapPct: t.gapPct,
      reached: t.reached,
      weightPct: Math.round(weight * 100),
      amount,
      estShares: round(estShares, 2),
    };
  });

  const avgCost = totalShares > 0 ? round(budget / totalShares, ladder.digits) : null;
  const avgDiscountPct = avgCost && ladder.currentPrice > 0 ? round(((avgCost / ladder.currentPrice) - 1) * 100, 2) : null;

  return {
    budget,
    style,
    rows,
    totalShares: round(totalShares, 2),
    avgCost,
    avgDiscountPct,
  };
}
