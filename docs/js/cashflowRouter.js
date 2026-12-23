/**
 * Global Flow Radar V14.0 — Payday Cashflow Router & Zero-Sell Smart Rebalance Engine
 * Pure deterministic, zero-DOM optimization math:
 *  - Exact KKT water-filling solver for non-negative new-cash allocation minimizing L2 drift
 *  - Integrates V9.0 FIFO ledger + IPS weights, V12.0 Setup Radar status, and V13.0 QDII NAV premiums
 *  - Automatic high-premium / overheat circuit-breaker parking into short-bond/cash sleeve
 *  - FIFO lowest-fee trim advisor for sleeves still breaching user's tolerance band
 *  - 1-click closed-loop transaction + sealed decision journal payload builder
 */

import {
  ASSET_CATEGORIES,
  CATEGORY_MAP,
  DEFAULT_IPS_CONFIG,
  buildSealedJournalEntry,
  planFifoWithdrawal,
  sanitizeTransaction,
  todayIsoLocal,
} from "./wealthOs.js";
import { evaluateInstrumentSetup } from "./signalScanner.js";

export const PAYDAY_STORAGE_KEY = "gfr_v14_payday_targets_v1";

export const PAYDAY_TEMPLATES = {
  balanced_30_70: {
    id: "balanced_30_70",
    name: "股债金稳健参照 (30/60/10)",
    desc: "境内权益 15% + 海外权益 15% + 短债/现金 45% + 中长债 15% + 黄金 10%",
    sleeves: [
      { category: "bond_short", targetPct: 45, symbol: "511360", label: "短债 / 现金垫" },
      { category: "bond_mid", targetPct: 15, symbol: "511010", label: "中长利率 / 纯债" },
      { category: "cn_eq", targetPct: 15, symbol: "510300", label: "境内权益 / 红利" },
      { category: "us_eq", targetPct: 15, symbol: "513500", label: "海外权益指数" },
      { category: "gold", targetPct: 10, symbol: "518880", label: "黄金 / 避险商品" },
      { category: "cash", targetPct: 0, symbol: "CASH", label: "活期 / 货币现金" },
    ],
  },
  all_weather: {
    id: "all_weather",
    name: "全天候四象限参照 (30/55/15)",
    desc: "境内权益 15% + 海外权益 15% + 中长国债 40% + 短债 15% + 黄金 15%",
    sleeves: [
      { category: "bond_short", targetPct: 15, symbol: "511360", label: "短债 / 现金垫" },
      { category: "bond_mid", targetPct: 40, symbol: "511260", label: "中长利率 / 纯债" },
      { category: "cn_eq", targetPct: 15, symbol: "512890", label: "境内权益 / 红利" },
      { category: "us_eq", targetPct: 15, symbol: "SPY", label: "海外权益指数" },
      { category: "gold", targetPct: 15, symbol: "518880", label: "黄金 / 避险商品" },
      { category: "cash", targetPct: 0, symbol: "CASH", label: "活期 / 货币现金" },
    ],
  },
  barbell_defensive: {
    id: "barbell_defensive",
    name: "哑铃防守参照 (25/65/10)",
    desc: "红利低波 12% + 海外宽基 13% + 短债 50% + 长债 15% + 黄金 10%",
    sleeves: [
      { category: "bond_short", targetPct: 50, symbol: "511360", label: "短债 / 现金垫" },
      { category: "bond_mid", targetPct: 15, symbol: "511090", label: "中长利率 / 纯债" },
      { category: "cn_eq", targetPct: 12, symbol: "512890", label: "境内权益 / 红利" },
      { category: "us_eq", targetPct: 13, symbol: "513500", label: "海外权益指数" },
      { category: "gold", targetPct: 10, symbol: "518880", label: "黄金 / 避险商品" },
      { category: "cash", targetPct: 0, symbol: "CASH", label: "活期 / 货币现金" },
    ],
  },
};

const DEFAULT_SYMBOLS_BY_CAT = {
  bond_short: "511360",
  bond_mid: "511010",
  cn_eq: "510300",
  us_eq: "513500",
  gold: "518880",
  cash: "CASH",
};

function finite(v, fb = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fb;
}

function round(v, d = 2) {
  if (!Number.isFinite(v)) return 0;
  const f = 10 ** d;
  return Math.round(v * f) / f;
}

/**
 * Normalize target sleeve weights cleanly to sum = 100.0%.
 */
export function normalizePaydayConfig(raw = {}) {
  const tpl = PAYDAY_TEMPLATES[raw?.templateId] || PAYDAY_TEMPLATES.balanced_30_70;
  const incoming = Array.isArray(raw?.sleeves) && raw.sleeves.length ? raw.sleeves : tpl.sleeves;
  const byCat = new Map();
  for (const s of incoming) {
    if (!s?.category || !CATEGORY_MAP[s.category]) continue;
    byCat.set(s.category, {
      category: s.category,
      label: CATEGORY_MAP[s.category].label,
      targetPct: Math.max(0, Math.min(100, finite(s.targetPct, 0))),
      symbol: String(s.symbol || DEFAULT_SYMBOLS_BY_CAT[s.category] || "").trim().toUpperCase(),
    });
  }
  const order = ["bond_short", "bond_mid", "cn_eq", "us_eq", "gold", "cash"];
  const sleeves = order.map((cat) => {
    if (byCat.has(cat)) return byCat.get(cat);
    const fb = tpl.sleeves.find((x) => x.category === cat);
    return {
      category: cat,
      label: CATEGORY_MAP[cat].label,
      targetPct: fb ? fb.targetPct : 0,
      symbol: fb ? fb.symbol : DEFAULT_SYMBOLS_BY_CAT[cat] || "",
    };
  });

  const sum = sleeves.reduce((acc, s) => acc + s.targetPct, 0);
  if (sum > 0 && Math.abs(sum - 100) > 0.01) {
    let rem = 100;
    sleeves.forEach((s, idx) => {
      if (idx === sleeves.length - 1) {
        s.targetPct = round(Math.max(0, rem), 1);
      } else {
        s.targetPct = round((s.targetPct / sum) * 100, 1);
        rem -= s.targetPct;
      }
    });
  }

  return {
    templateId: tpl.id,
    amountCny: Math.max(100, finite(raw?.amountCny, 5000)),
    guardQdiiPremium: raw?.guardQdiiPremium !== false,
    qdiiMaxPremPct: Math.max(0.5, Math.min(20, finite(raw?.qdiiMaxPremPct, 3.5))),
    guardOverheat: raw?.guardOverheat !== false,
    parkCategory: raw?.parkCategory === "cash" ? "cash" : "bond_short",
    sleeves,
  };
}

/**
 * Derive a starting Payday target sleeve list directly from current Wealth OS ledger holdings.
 */
export function buildConfigFromLedger(ledger, existingConfig = {}) {
  const base = normalizePaydayConfig(existingConfig);
  const byCat = ledger?.categoryXray || ledger?.byCategory || [];
  const total = finite(ledger?.summary?.totalMarketValueCny, 0);
  if (!total || !byCat.length) return base;

  const weightMap = new Map(byCat.map((x) => [x.id, x.weightPct]));
  const topSymByCat = new Map();
  for (const lot of ledger?.activeLots || []) {
    const cur = topSymByCat.get(lot.category);
    if (!cur || lot.marketValueCny > cur.val) {
      topSymByCat.set(lot.category, { sym: lot.symbol || lot.assetKey, val: lot.marketValueCny });
    }
  }

  const sleeves = base.sleeves.map((s) => ({
    ...s,
    targetPct: round(weightMap.get(s.category) || 0, 1),
    symbol: topSymByCat.get(s.category)?.sym || s.symbol,
  }));
  return normalizePaydayConfig({ ...base, sleeves });
}

/**
 * Exact KKT water-filling solver for non-negative new-cash allocation:
 *   minimize sum_i ( (V_i + x_i) / (V_tot + cash) - w_i )^2
 *   subject to x_i >= 0, sum_i x_i = cash
 *
 * Notice minimizing L2 weight drift is equivalent to minimizing sum_i (x_i - d_i)^2
 * where d_i = w_i * (V_tot + cash) - V_i.
 * Exact optimal solution: x_i = max(0, d_i - lambda), with unique lambda solving sum_i max(0, d_i - lambda) = cash.
 */
export function solveNonNegativeWaterfill(deficits, cashBudget) {
  const n = deficits.length;
  const out = new Array(n).fill(0);
  const budget = Math.max(0, finite(cashBudget, 0));
  if (!n || budget <= 0) return out;

  // Sort deficits descending to locate exact piecewise-linear active set
  const indexed = deficits.map((d, i) => ({ d: finite(d, 0), i })).sort((a, b) => b.d - a.d);
  let prefixSum = 0;
  let k = 0;
  let lambda = 0;

  for (let m = 0; m < n; m++) {
    prefixSum += indexed[m].d;
    const candLambda = (prefixSum - budget) / (m + 1);
    const nextD = m + 1 < n ? indexed[m + 1].d : -Infinity;
    if (candLambda >= nextD - 1e-12) {
      k = m + 1;
      lambda = candLambda;
      break;
    }
  }
  if (k === 0) {
    k = n;
    lambda = (prefixSum - budget) / n;
  }

  let allocated = 0;
  for (let m = 0; m < k; m++) {
    const val = Math.max(0, indexed[m].d - lambda);
    out[indexed[m].i] = val;
    allocated += val;
  }

  // Round cleanly to integer/cent CNY while preserving exact sum = budget
  if (allocated > 0) {
    const scale = budget / allocated;
    let running = 0;
    let maxIdx = indexed[0].i;
    for (let i = 0; i < n; i++) {
      out[i] = round(out[i] * scale, 2);
      running += out[i];
      if (out[i] > out[maxIdx]) maxIdx = i;
    }
    const diff = round(budget - running, 2);
    if (Math.abs(diff) > 0 && out[maxIdx] + diff >= 0) {
      out[maxIdx] = round(out[maxIdx] + diff, 2);
    }
  }
  return out;
}

function resolveCatalogItem(symbol, catalogMap, latest, rtQuotes) {
  const key = String(symbol || "").trim().toUpperCase();
  if (!key || key === "CASH") {
    return { id: "CASH", name: "活期 / 货币现金", price: 1.0, currency: "CNY", isCash: true };
  }
  const cat = catalogMap?.get?.(key) ||
    (latest?.cn_etfs || []).find((x) => x.id === key || x.code === key) ||
    (latest?.global_markets || []).find((x) => x.id === key) ||
    null;
  if (!cat) {
    return { id: key, name: key, price: null, currency: "CNY", isCash: false };
  }
  const rt = cat.qt && rtQuotes?.[cat.qt]?.price ? rtQuotes[cat.qt] : null;
  const currency = cat.market === "US" || cat.region === "美股" || cat.region === "美债" || cat.region === "商品"
    ? (cat.id?.length === 6 && /^\d+$/.test(cat.id) ? "CNY" : "USD")
    : cat.market === "HK" || cat.region === "港股"
    ? (cat.id?.length === 6 && /^\d+$/.test(cat.id) ? "CNY" : "HKD")
    : "CNY";
  return {
    ...cat,
    price: finite(rt?.price ?? cat.price, null) || null,
    change_pct: finite(rt?.changePct ?? cat.change_pct, null),
    currency,
    isCash: false,
  };
}

/**
 * Full Payday Execution Plan combining Wealth OS FIFO ledger + IPS + V12 Setup Radar + V13 QDII Premium Guard.
 */
export function computePaydayExecutionPlan({
  ledger,
  config,
  ipsConfig = DEFAULT_IPS_CONFIG,
  latest = null,
  catalogMap = null,
  rtQuotes = {},
  fxRates = { CNY: 1, USD: 7.25, HKD: 0.93 },
  refDateIso = todayIsoLocal(),
}) {
  const cfg = normalizePaydayConfig(config);
  const amountCny = cfg.amountCny;
  const currentTotalCny = finite(ledger?.summary?.totalMarketValueCny, 0);
  const afterTotalCny = currentTotalCny + amountCny;

  // Map current values by category from FIFO ledger
  const curByCat = new Map();
  for (const row of ledger?.categoryXray || ledger?.byCategory || []) {
    curByCat.set(row.id, finite(row.valueCny, 0));
  }

  const qdiiItems = latest?.qdii_monitor?.items || [];
  const evalRows = cfg.sleeves.map((s) => {
    const curVal = curByCat.get(s.category) || 0;
    const item = resolveCatalogItem(s.symbol, catalogMap, latest, rtQuotes);
    const qdii = qdiiItems.find((q) => q.id === item.id) || null;
    const premPct = qdii?.premium_pct != null ? Number(qdii.premium_pct) : (item.premium_pct != null ? Number(item.premium_pct) : null);
    const setup = !item.isCash && item.price
      ? evaluateInstrumentSetup(item, null, { latest })
      : null;

    const blockedByQdii = Boolean(cfg.guardQdiiPremium && premPct != null && premPct >= cfg.qdiiMaxPremPct);
    const blockedByOverheat = Boolean(cfg.guardOverheat && setup?.statusId === "overheat_alert");
    const blockedReason = blockedByQdii
      ? `QDII 溢价 +${premPct.toFixed(2)}% ≥ ${cfg.qdiiMaxPremPct}%（触发高溢价暂存保护）`
      : blockedByOverheat
      ? `条件雷达处于高位过热警戒（过热分 ${setup.overheatScore}/100）`
      : null;

    const curWeightPct = currentTotalCny > 0 ? round((curVal / currentTotalCny) * 100, 2) : 0;
    const targetValAfter = (s.targetPct / 100) * afterTotalCny;
    const rawDeficit = targetValAfter - curVal;

    return {
      category: s.category,
      label: s.label,
      color: CATEGORY_MAP[s.category]?.color || "#38BDF8",
      symbol: item.id,
      symbolName: item.name || item.id,
      currency: item.currency || "CNY",
      unitPrice: item.price,
      fxRate: fxRates[item.currency] || 1,
      targetPct: s.targetPct,
      currentValueCny: round(curVal, 2),
      currentWeightPct: curWeightPct,
      driftBeforePct: round(curWeightPct - s.targetPct, 2),
      rawDeficit,
      qdiiPremiumPct: premPct,
      qdiiStatusLabel: qdii?.status_label || null,
      setupStatusId: setup?.statusId || null,
      setupStatusLabel: setup?.statusLabel || (item.isCash ? "现金垫" : "快照参考"),
      setupScore: setup?.opportunityScore ?? null,
      blocked: Boolean(blockedReason),
      blockedReason,
      allocatedCny: 0,
      parkedInCny: 0,
    };
  });

  // Step 1: Compute unconstrained ideal water-fill allocation across all sleeves
  const rawAlloc = solveNonNegativeWaterfill(evalRows.map((r) => r.rawDeficit), amountCny);

  // Step 2: Apply high-premium / overheat circuit breakers (redirect blocked cash into park sleeve)
  let parkedTotalCny = 0;
  let guardedCount = 0;
  const parkIdx = Math.max(0, evalRows.findIndex((r) => r.category === cfg.parkCategory));

  evalRows.forEach((row, idx) => {
    const ideal = rawAlloc[idx];
    if (row.blocked && ideal > 0) {
      row.allocatedCny = 0;
      row.redirectedOutCny = ideal;
      parkedTotalCny = round(parkedTotalCny + ideal, 2);
      guardedCount += 1;
    } else {
      row.allocatedCny = ideal;
      row.redirectedOutCny = 0;
    }
  });

  if (parkedTotalCny > 0 && evalRows[parkIdx]) {
    evalRows[parkIdx].allocatedCny = round(evalRows[parkIdx].allocatedCny + parkedTotalCny, 2);
    evalRows[parkIdx].parkedInCny = parkedTotalCny;
  }

  // Step 3: Compute post-allocation weights, shares & drift metrics
  const rows = evalRows.map((row) => {
    const afterVal = round(row.currentValueCny + row.allocatedCny, 2);
    const afterWeight = afterTotalCny > 0 ? round((afterVal / afterTotalCny) * 100, 2) : 0;
    const driftAfter = round(afterWeight - row.targetPct, 2);
    const priceCny = row.unitPrice && row.unitPrice > 0 ? row.unitPrice * row.fxRate : null;
    const estShares = priceCny && row.allocatedCny > 0 ? round(row.allocatedCny / priceCny, 2) : null;
    return {
      ...row,
      afterValueCny: afterVal,
      afterWeightPct: afterWeight,
      driftAfterPct: driftAfter,
      estShares,
    };
  });

  const maxDriftBefore = currentTotalCny > 0
    ? round(Math.max(...rows.map((r) => Math.abs(r.driftBeforePct)), 0), 2)
    : 0;
  const maxDriftAfter = afterTotalCny > 0
    ? round(Math.max(...rows.map((r) => Math.abs(r.driftAfterPct)), 0), 2)
    : 0;

  // Step 4: FIFO Trim Check for any sleeve STILL breaching +rebalanceBandPct after zero-sell deposit
  const band = Math.max(1, finite(ipsConfig?.rebalanceBandPct, 5));
  const activeLots = ledger?.activeLots || [];
  const trimAdvisories = [];

  for (const r of rows) {
    if (r.driftAfterPct > band && r.afterValueCny > 0) {
      const excessCny = round(r.afterValueCny - (r.targetPct / 100) * afterTotalCny, 2);
      const catLots = activeLots.filter((lot) => lot.category === r.category);
      const fifoPlan = catLots.length && excessCny > 0
        ? planFifoWithdrawal(catLots, excessCny, { refDateIso })
        : null;
      const bestWait = fifoPlan?.waitOpportunities?.[0] || null;
      trimAdvisories.push({
        category: r.category,
        label: r.label,
        afterWeightPct: r.afterWeightPct,
        targetPct: r.targetPct,
        driftAfterPct: r.driftAfterPct,
        excessCny,
        feeNowCny: fifoPlan ? fifoPlan.now.totalFeeCny : null,
        penaltyExposedCny: fifoPlan ? fifoPlan.now.penaltyExposedCny : 0,
        bestWaitDays: bestWait ? bestWait.waitDays : null,
        bestWaitSavingsCny: bestWait ? bestWait.savingsCny : 0,
      });
    }
  }

  return {
    config: cfg,
    amountCny,
    currentTotalCny: round(currentTotalCny, 2),
    afterTotalCny: round(afterTotalCny, 2),
    maxDriftBeforePct: maxDriftBefore,
    maxDriftAfterPct: maxDriftAfter,
    driftReducedPct: round(Math.max(0, maxDriftBefore - maxDriftAfter), 2),
    guardedCount,
    parkedTotalCny,
    parkCategoryLabel: evalRows[parkIdx]?.label || "短债 / 现金垫",
    rebalanceBandPct: band,
    rows,
    trimAdvisories,
    zeroSellBalanced: trimAdvisories.length === 0,
  };
}

/**
 * Convert an approved Payday Execution Plan into Wealth OS FIFO buy transactions + 1 sealed decision journal entry.
 */
export function buildPaydayCommitPayload(plan, { latest = null, macro = null, dateIso = todayIsoLocal() } = {}) {
  if (!plan?.rows?.length) return { transactions: [], journalEntry: null };

  const transactions = [];
  const summaryParts = [];

  for (const row of plan.rows) {
    if (row.allocatedCny <= 0) continue;
    const isCash = row.symbol === "CASH";
    const unitPx = row.unitPrice && row.unitPrice > 0 ? row.unitPrice : 1.0;
    const fx = row.fxRate > 0 ? row.fxRate : 1.0;
    const shares = isCash ? row.allocatedCny : round(row.allocatedCny / (unitPx * fx), 2);
    const is6DigitEtf = /^\d{6}$/.test(row.symbol) && (row.symbol.startsWith("51") || row.symbol.startsWith("15") || row.symbol.startsWith("58"));
    const isUsHkEtf = /^[A-Z]{2,5}$/.test(row.symbol) || /^\d{4,5}$/.test(row.symbol);
    const scheduleId = isCash
      ? "cash_free"
      : is6DigitEtf || isUsHkEtf
      ? "etf_exchange"
      : row.category === "bond_short"
      ? "bond_short"
      : "bond_a";

    const noteParts = [`V14发薪日路由 (¥${row.allocatedCny.toFixed(0)})`];
    if (row.parkedInCny > 0) noteParts.push(`含高溢价/过热暂存 ¥${row.parkedInCny.toFixed(0)}`);

    transactions.push(
      sanitizeTransaction(
        {
          date: dateIso,
          type: "buy",
          symbol: row.symbol,
          name: row.symbolName || row.label,
          category: row.category,
          currency: row.currency || "CNY",
          shares,
          unitPrice: unitPx,
          fee: 0,
          scheduleId,
          note: noteParts.join(" · "),
        },
        transactions.length
      )
    );
    summaryParts.push(`${row.symbolName || row.symbol} ¥${row.allocatedCny.toFixed(0)}`);
  }

  if (!transactions.length) return { transactions: [], journalEntry: null };

  const guardNote = plan.guardedCount > 0
    ? `触发 ${plan.guardedCount} 项高溢价/过热保护，暂存 ¥${plan.parkedTotalCny.toFixed(0)} 至${plan.parkCategoryLabel}。`
    : "各目标大类折溢价与位置均在自设护栏内。";

  const journalEntry = buildSealedJournalEntry(
    {
      date: dateIso,
      title: `发薪日免卖单分配执行（¥${plan.amountCny.toFixed(0)}）`,
      tag: "纪律执行",
      assetRef: transactions[0].symbol,
      thesis: `新增资金 ¥${plan.amountCny.toFixed(0)} 按自设目标比例路由至：${summaryParts.join("、")}。最大权重偏离从 ${plan.maxDriftBeforePct}% 收敛至 ${plan.maxDriftAfterPct}%（卖出摩擦 ¥0）。`,
      disciplineNote: guardNote,
    },
    latest,
    macro
  );

  return { transactions, journalEntry };
}
