/**
 * Global Flow Radar V16.0 — Macro Shock War Room Engine
 * Pure deterministic, zero-DOM portfolio stress pricing engine combining:
 *  - Second-order bond Duration + Convexity Taylor expansion (-D * dy + 0.5 * C * dy^2)
 *  - Equity risk-premium beta + rate-duration sensitivity across CN/HK/US & dividend/tech styles
 *  - Gold real-yield inverse sensitivity + severe risk-off safe-haven bid
 *  - Exact multi-currency FX translation (CNY / USD / HKD)
 */

import { CATEGORY_MAP, estimateAssetDuration } from "./wealthOs.js";

export const WAR_ROOM_SCENARIOS = {
  stagflation_2022: {
    id: "stagflation_2022",
    name: "2022 滞胀股债双杀",
    desc: "美债利率骤升 +150bp、美元走强 +8%、全球权益普跌 -22%",
    shocks: { usRateBp: 150, cnRateBp: 20, usdCnyPct: 8, equityErpPct: -22 },
  },
  cn_easing: {
    id: "cn_easing",
    name: "国内超预期降息宽松",
    desc: "中债收益率下行 -50bp、A股风险偏好回升 +12%、汇率温和波动 +2%",
    shocks: { usRateBp: 0, cnRateBp: -50, usdCnyPct: 2, equityErpPct: 12 },
  },
  us_recession: {
    id: "us_recession",
    name: "海外硬着陆避险潮",
    desc: "美债急降 -120bp 避险、中债 -30bp、全球权益大跌 -25%、黄金避险走强",
    shocks: { usRateBp: -120, cnRateBp: -30, usdCnyPct: -3, equityErpPct: -25 },
  },
  usd_surge: {
    id: "usd_surge",
    name: "美元急升与通胀反复",
    desc: "美债 +100bp、人民币承压 +7%、权益估值承压 -12%",
    shocks: { usRateBp: 100, cnRateBp: 15, usdCnyPct: 7, equityErpPct: -12 },
  },
  reflation_boom: {
    id: "reflation_boom",
    name: "全球温和再通胀顺风",
    desc: "美债 +40bp、中债 +25bp、美元走弱 -4%、权益风险资产上涨 +15%",
    shocks: { usRateBp: 40, cnRateBp: 25, usdCnyPct: -4, equityErpPct: 15 },
  },
  reset_zero: {
    id: "reset_zero",
    name: "零冲击基准",
    desc: "所有宏观因子归零",
    shocks: { usRateBp: 0, cnRateBp: 0, usdCnyPct: 0, equityErpPct: 0 },
  },
};

export const REFERENCE_WAR_POSITIONS = [
  { assetKey: "511360", symbol: "511360", name: "短融 ETF (参考短债垫)", category: "bond_short", currency: "CNY", marketValueCny: 90000 },
  { assetKey: "511010", symbol: "511010", name: "国债5年 ETF (参考中长债)", category: "bond_mid", currency: "CNY", marketValueCny: 40000 },
  { assetKey: "510300", symbol: "510300", name: "沪深300 ETF (参考境内权益)", category: "cn_eq", currency: "CNY", marketValueCny: 30000 },
  { assetKey: "SPY", symbol: "SPY", name: "标普500 ETF (参考海外权益)", category: "us_eq", currency: "USD", marketValueCny: 25000 },
  { assetKey: "518880", symbol: "518880", name: "黄金 ETF (参考黄金避险)", category: "gold", currency: "CNY", marketValueCny: 15000 },
];

function finite(v, fb = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fb;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, finite(v, 0)));
}

function round(v, d = 2) {
  if (!Number.isFinite(v)) return 0;
  const f = 10 ** d;
  return Math.round(v * f) / f;
}

export function normalizeShocks(raw = {}) {
  return {
    usRateBp: clamp(raw?.usRateBp, -200, 200),
    cnRateBp: clamp(raw?.cnRateBp, -100, 100),
    usdCnyPct: clamp(raw?.usdCnyPct, -10, 10),
    equityErpPct: clamp(raw?.equityErpPct, -30, 20),
  };
}

function inferPositionSensitivities(pos) {
  const sym = String(pos?.symbol || pos?.assetKey || "").toUpperCase();
  const cat = pos?.category || "other";
  const cur = pos?.currency || "CNY";
  const isUsBond = ["TLT", "SHY", "IEF", "TIP", "AGG", "BND"].includes(sym) || (cur === "USD" && (cat === "bond_short" || cat === "bond_mid"));
  const isQdiiUsd = ["513100", "513500", "513520", "513030"].includes(sym);
  const isGold = cat === "gold" || ["GLD", "518880", "IAU", "SLV"].includes(sym);
  const fxSensitive = cur === "USD" || cur === "HKD" || isQdiiUsd || isGold;

  if (cat === "cash") {
    return { kind: "cash", duration: 0.1, convexity: 0.1, rateRegion: cur === "USD" ? "US" : "CN", eqBeta: 0, fxBeta: cur === "CNY" ? 0 : 1 };
  }
  if (cat === "bond_short" || cat === "bond_mid") {
    const d = estimateAssetDuration({ symbol: sym, category: cat });
    // Analytical convexity approximation for government bonds: C ≈ D*(D+1)*1.12
    const c = round(d * (d + 1) * 1.12, 1);
    return {
      kind: "bond",
      duration: d,
      convexity: c,
      rateRegion: isUsBond ? "US" : "CN",
      eqBeta: sym === "511380" ? 0.35 : 0, // convertible bonds carry equity beta
      fxBeta: cur === "USD" || cur === "HKD" ? 1 : 0,
    };
  }
  if (isGold) {
    return {
      kind: "gold",
      duration: 6.0, // empirical inverse real-yield sensitivity (~6% per -100bp real US yield)
      convexity: 0,
      rateRegion: "US",
      eqBeta: 0,
      fxBeta: 1.0, // CNY gold prices translate USD spot gold via USD/CNY!
    };
  }
  if (cat === "us_eq") {
    const beta = ["QQQ", "513100"].includes(sym) ? 1.22 : 1.0;
    return {
      kind: "equity",
      duration: ["QQQ", "513100"].includes(sym) ? 4.2 : 2.5,
      convexity: 0,
      rateRegion: "US",
      eqBeta: beta,
      fxBeta: fxSensitive ? 1.0 : 0,
    };
  }
  if (cat === "cn_eq") {
    const beta = ["512890", "513630", "512800"].includes(sym)
      ? 0.62
      : ["588000", "159915", "512480", "513130", "3033"].includes(sym)
      ? 1.18
      : 0.85;
    return {
      kind: "equity",
      duration: 2.0,
      convexity: 0,
      rateRegion: "CN",
      eqBeta: beta,
      fxBeta: cur === "HKD" ? 1.0 : 0,
    };
  }
  return { kind: "other", duration: 1.5, convexity: 0, rateRegion: "US", eqBeta: 0.5, fxBeta: cur === "CNY" ? 0 : 1 };
}

/**
 * Price a full portfolio under simultaneous 4-factor macro shocks.
 */
export function computeMacroShockImpact(positions, rawShocks = {}) {
  const shocks = normalizeShocks(rawShocks);
  const usingReference = !Array.isArray(positions) || positions.length === 0;
  const list = usingReference ? REFERENCE_WAR_POSITIONS : positions.filter((p) => finite(p?.marketValueCny, 0) > 0);

  const dyUs = shocks.usRateBp / 10000;
  const dyCn = shocks.cnRateBp / 10000;
  const fxR = shocks.usdCnyPct / 100;
  const erpR = shocks.equityErpPct / 100;

  let baseTotalCny = 0;
  let totalDeltaCny = 0;
  let rateFactorCny = 0;
  let eqFactorCny = 0;
  let fxFactorCny = 0;
  let hedgeConvexityCny = 0;

  const byCatMap = new Map();
  const itemResults = [];

  for (const pos of list) {
    const baseVal = finite(pos.marketValueCny, 0);
    if (baseVal <= 0) continue;
    baseTotalCny += baseVal;

    const sens = inferPositionSensitivities(pos);
    const dy = sens.rateRegion === "US" ? dyUs : dyCn;

    let ratePct = 0;
    let convPct = 0;
    let eqPct = 0;
    let hedgePct = 0;

    if (sens.kind === "bond") {
      ratePct = -sens.duration * dy * 100;
      convPct = 0.5 * sens.convexity * dy * dy * 100;
      eqPct = sens.eqBeta * erpR * 100;
    } else if (sens.kind === "gold") {
      ratePct = -sens.duration * dyUs * 100;
      // Safe-haven bid kicks in when equity crashes sharply (< -10%)
      hedgePct = erpR < -0.1 ? Math.min(8, Math.abs(erpR + 0.1) * 35) : 0;
    } else if (sens.kind === "equity") {
      eqPct = sens.eqBeta * erpR * 100;
      ratePct = -sens.duration * dy * 100;
    } else if (sens.kind === "other") {
      eqPct = sens.eqBeta * erpR * 100;
      ratePct = -sens.duration * dy * 100;
    }

    const localPct = clamp(ratePct + convPct + eqPct + hedgePct, -75, 120);
    const fxPct = sens.fxBeta * fxR * 100;
    const totalPct = ((1 + localPct / 100) * (1 + fxPct / 100) - 1) * 100;
    const deltaCny = (baseVal * totalPct) / 100;

    const rateCny = (baseVal * ratePct) / 100;
    const eqCny = (baseVal * eqPct) / 100;
    const fxCny = (baseVal * (totalPct - localPct)) / 100;
    const extraHedgeCny = (baseVal * (convPct + hedgePct)) / 100;

    totalDeltaCny += deltaCny;
    rateFactorCny += rateCny;
    eqFactorCny += eqCny;
    fxFactorCny += fxCny;
    hedgeConvexityCny += extraHedgeCny;

    const catId = pos.category || "other";
    const catMeta = CATEGORY_MAP[catId] || { id: catId, label: "其他资产", color: "#A78BFA" };
    if (!byCatMap.has(catId)) {
      byCatMap.set(catId, { id: catId, label: catMeta.label, color: catMeta.color, baseValueCny: 0, deltaCny: 0 });
    }
    const cEntry = byCatMap.get(catId);
    cEntry.baseValueCny += baseVal;
    cEntry.deltaCny += deltaCny;

    itemResults.push({
      assetKey: pos.assetKey || pos.symbol || pos.name,
      name: pos.name || pos.symbol || "未命名",
      category: catId,
      categoryLabel: catMeta.label,
      currency: pos.currency || "CNY",
      duration: sens.duration,
      baseValueCny: round(baseVal, 2),
      afterValueCny: round(baseVal + deltaCny, 2),
      deltaCny: round(deltaCny, 2),
      totalPct: round(totalPct, 2),
      ratePct: round(ratePct + convPct, 2),
      eqPct: round(eqPct, 2),
      fxPct: round(fxPct, 2),
      hedgePct: round(hedgePct, 2),
    });
  }

  const byCategory = Array.from(byCatMap.values())
    .map((c) => ({
      ...c,
      baseValueCny: round(c.baseValueCny, 2),
      deltaCny: round(c.deltaCny, 2),
      pctChange: c.baseValueCny > 0 ? round((c.deltaCny / c.baseValueCny) * 100, 2) : 0,
    }))
    .sort((a, b) => a.deltaCny - b.deltaCny);

  const sortedByDelta = [...itemResults].sort((a, b) => a.deltaCny - b.deltaCny);
  const worstDrag = sortedByDelta[0]?.deltaCny < 0 ? sortedByDelta[0] : null;
  const bestHedge = sortedByDelta[sortedByDelta.length - 1]?.deltaCny > 0 ? sortedByDelta[sortedByDelta.length - 1] : null;

  return {
    shocks,
    usingReference,
    baseTotalCny: round(baseTotalCny, 2),
    afterTotalCny: round(baseTotalCny + totalDeltaCny, 2),
    totalDeltaCny: round(totalDeltaCny, 2),
    totalDeltaPct: baseTotalCny > 0 ? round((totalDeltaCny / baseTotalCny) * 100, 2) : 0,
    factors: {
      rateCny: round(rateFactorCny, 2),
      equityCny: round(eqFactorCny, 2),
      fxCny: round(fxFactorCny, 2),
      hedgeConvexityCny: round(hedgeConvexityCny, 2),
    },
    worstDrag,
    bestHedge,
    byCategory,
    items: itemResults.sort((a, b) => Math.abs(b.deltaCny) - Math.abs(a.deltaCny)),
  };
}
