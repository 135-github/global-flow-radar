/**
 * Global Flow Radar V9.0 — Private Wealth OS Pure Calculation & Storage Engine
 * 100% browser-local, zero-DOM, deterministic math for:
 *  - Multi-lot FIFO transaction ledger (buy / sell / dividend / reinvest)
 *  - Exact calendar-day XIRR (damped Newton-Raphson + bracketed bisection fallback)
 *  - FIFO holding-period fee tier tracking & lowest-fee withdrawal / waiting-savings planner
 *  - Asset-class & currency X-Ray + user-defined IPS guardrail compliance check
 *  - Market-snapshot-sealed decision journal
 */

export const STORAGE_KEYS = {
  lots: "gfr_wealth_lots_v1",
  ips: "gfr_wealth_ips_v1",
  journal: "gfr_wealth_journal_v1",
};

export const ASSET_CATEGORIES = [
  { id: "bond_short", label: "短债 / 现金垫", color: "#5D9CEC", group: "bond" },
  { id: "bond_mid", label: "中长利率 / 纯债", color: "#4375B8", group: "bond" },
  { id: "cn_eq", label: "境内权益 / 红利", color: "#24B38A", group: "equity" },
  { id: "us_eq", label: "海外权益指数", color: "#E05A6A", group: "equity" },
  { id: "gold", label: "黄金 / 避险商品", color: "#CFAF70", group: "gold" },
  { id: "cash", label: "活期 / 货币现金", color: "#3EB4A6", group: "cash" },
  { id: "other", label: "其他资产", color: "#9B8AD4", group: "other" },
];

export const CATEGORY_MAP = Object.fromEntries(ASSET_CATEGORIES.map((c) => [c.id, c]));

export const REDEMPTION_SCHEDULES = {
  bond_a: {
    id: "bond_a",
    label: "公募A类阶梯(<7天1.5%/<30天0.5%/<1年0.1%/满1年0%)",
    shortLabel: "公募A类阶梯",
    tiers: [
      { ltDays: 7, ratePct: 1.5 },
      { ltDays: 30, ratePct: 0.5 },
      { ltDays: 365, ratePct: 0.1 },
      { ltDays: Infinity, ratePct: 0.0 },
    ],
  },
  bond_short: {
    id: "bond_short",
    label: "短债阶梯(<7天1.5%/<30天0.1%/满30天0%)",
    shortLabel: "短债30天免",
    tiers: [
      { ltDays: 7, ratePct: 1.5 },
      { ltDays: 30, ratePct: 0.1 },
      { ltDays: Infinity, ratePct: 0.0 },
    ],
  },
  fund_c: {
    id: "fund_c",
    label: "C类份额(<7天1.5%/满7天0%)",
    shortLabel: "C类7天免",
    tiers: [
      { ltDays: 7, ratePct: 1.5 },
      { ltDays: Infinity, ratePct: 0.0 },
    ],
  },
  etf_exchange: {
    id: "etf_exchange",
    label: "场内ETF(无持有期惩罚·按0.03%佣金)",
    shortLabel: "场内ETF",
    tiers: [{ ltDays: Infinity, ratePct: 0.03 }],
  },
  cash_free: {
    id: "cash_free",
    label: "货币/现金(0赎回费)",
    shortLabel: "0费率现金",
    tiers: [{ ltDays: Infinity, ratePct: 0.0 }],
  },
};

export const DEFAULT_IPS_CONFIG = {
  equityMaxPct: 40,
  bondMinPct: 40,
  goldMinPct: 5,
  goldMaxPct: 20,
  singleAssetMaxPct: 35,
  emergencyCashMinCny: 20000,
  rebalanceBandPct: 5,
};

export const JOURNAL_TAGS = [
  "纪律执行",
  "定期复盘",
  "观察备忘",
  "费率优化",
  "风险自检",
];

function toNum(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

export function todayIsoLocal(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseIsoUtcMs(iso) {
  if (typeof iso !== "string") return NaN;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!m) return NaN;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

export function addDaysIso(iso, deltaDays) {
  const ms = parseIsoUtcMs(iso);
  if (!Number.isFinite(ms)) return iso;
  const dt = new Date(ms + Math.round(deltaDays) * 86400000);
  return dt.toISOString().slice(0, 10);
}

export function daysBetweenIso(startIso, endIso) {
  const a = parseIsoUtcMs(startIso);
  const b = parseIsoUtcMs(endIso);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.max(0, Math.round((b - a) / 86400000));
}

export function lookupRedemptionTier(scheduleId, heldDays) {
  const sched = REDEMPTION_SCHEDULES[scheduleId] || REDEMPTION_SCHEDULES.bond_a;
  const days = Math.max(0, Math.floor(toNum(heldDays, 0)));
  const tiers = sched.tiers;
  for (let i = 0; i < tiers.length; i++) {
    const t = tiers[i];
    if (days < t.ltDays) {
      const next = tiers[i + 1] || null;
      const nextDropInDays = Number.isFinite(t.ltDays) ? Math.max(1, t.ltDays - days) : null;
      return {
        scheduleId: sched.id,
        ratePct: t.ratePct,
        nextDropInDays,
        nextRatePct: next ? next.ratePct : null,
        isShortPenalty: t.ratePct >= 1.0,
      };
    }
  }
  const last = tiers[tiers.length - 1];
  return {
    scheduleId: sched.id,
    ratePct: last.ratePct,
    nextDropInDays: null,
    nextRatePct: null,
    isShortPenalty: last.ratePct >= 1.0,
  };
}

export function normalizeAssetKey(tx) {
  const sym = String(tx?.symbol || "").trim().toUpperCase();
  if (sym) return sym;
  const key = String(tx?.assetKey || "").trim().toUpperCase();
  if (key) return key;
  const name = String(tx?.name || "").trim();
  return name ? name.toUpperCase() : "UNNAMED";
}

export function sanitizeTransaction(raw, fallbackIdx = 0) {
  const date = typeof raw?.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.date.trim())
    ? raw.date.trim()
    : todayIsoLocal();
  const type = ["buy", "reinvest", "sell", "dividend"].includes(raw?.type) ? raw.type : "buy";
  const symbol = String(raw?.symbol || "").trim().slice(0, 24);
  const name = String(raw?.name || symbol || "未命名标的").trim().slice(0, 48);
  const category = CATEGORY_MAP[raw?.category] ? raw.category : "other";
  const currency = ["CNY", "USD", "HKD"].includes(raw?.currency) ? raw.currency : "CNY";
  const shares = Math.max(0, toNum(raw?.shares, 0));
  const unitPrice = Math.max(0, toNum(raw?.unitPrice, 0));
  const fee = Math.max(0, toNum(raw?.fee, 0));
  const scheduleId = REDEMPTION_SCHEDULES[raw?.scheduleId] ? raw.scheduleId : "bond_a";
  const note = String(raw?.note || "").trim().slice(0, 120);
  const assetKey = normalizeAssetKey({ symbol, assetKey: raw?.assetKey, name });
  const id = String(raw?.id || `tx_${date}_${fallbackIdx}_${Math.random().toString(36).slice(2, 7)}`).slice(0, 64);
  return { id, date, type, assetKey, symbol, name, category, currency, shares, unitPrice, fee, scheduleId, note };
}

/**
 * Compute exact annualized XIRR (%) via damped Newton-Raphson with bracketed bisection fallback.
 * cashflows: Array<{ date: "YYYY-MM-DD", amount: number }>
 * Returns annualized percentage (e.g. 12.34 for +12.34%) or null if insufficient / non-convergent.
 */
export function computeXirr(cashflows) {
  if (!Array.isArray(cashflows) || cashflows.length < 2) return null;
  const clean = [];
  for (const cf of cashflows) {
    const ms = parseIsoUtcMs(cf?.date);
    const amt = toNum(cf?.amount, NaN);
    if (Number.isFinite(ms) && Number.isFinite(amt) && Math.abs(amt) > 1e-9) {
      clean.push({ ms, amt });
    }
  }
  if (clean.length < 2) return null;
  clean.sort((a, b) => a.ms - b.ms);
  const hasPos = clean.some((x) => x.amt > 0);
  const hasNeg = clean.some((x) => x.amt < 0);
  if (!hasPos || !hasNeg) return null;

  const t0 = clean[0].ms;
  const spanDays = (clean[clean.length - 1].ms - t0) / 86400000;
  if (spanDays < 7) return null;

  const pts = clean.map((x) => ({
    t: (x.ms - t0) / (86400000 * 365),
    amt: x.amt,
  }));

  const npv = (r) => {
    const base = 1 + r;
    if (base <= 0) return NaN;
    let sum = 0;
    for (let i = 0; i < pts.length; i++) {
      sum += pts[i].amt / Math.pow(base, pts[i].t);
    }
    return sum;
  };

  const dNpv = (r) => {
    const base = 1 + r;
    if (base <= 0) return NaN;
    let sum = 0;
    for (let i = 0; i < pts.length; i++) {
      const { t, amt } = pts[i];
      if (t !== 0) sum += (-t * amt) / Math.pow(base, t + 1);
    }
    return sum;
  };

  const scale = clean.reduce((acc, x) => acc + Math.abs(x.amt), 0) || 1;
  const tol = Math.max(1e-7, scale * 1e-9);

  // Try Newton-Raphson from multiple gentle seeds
  for (const seed of [0.06, 0.0, 0.25, -0.15]) {
    let r = seed;
    for (let iter = 0; iter < 60; iter++) {
      const f = npv(r);
      if (!Number.isFinite(f)) break;
      if (Math.abs(f) <= tol) {
        return r > -0.999 && r < 100 ? r * 100 : null;
      }
      const df = dNpv(r);
      if (!Number.isFinite(df) || Math.abs(df) < 1e-12) break;
      let step = f / df;
      if (step > 0.5) step = 0.5;
      if (step < -0.5) step = -0.5;
      const next = r - step;
      if (next <= -0.98 || next > 100) break;
      if (Math.abs(next - r) < 1e-10 && Math.abs(npv(next)) <= tol * 10) {
        return next * 100;
      }
      r = next;
    }
  }

  // Deterministic bracketed bisection fallback
  const grid = [-0.95, -0.8, -0.5, -0.3, -0.15, -0.05, 0, 0.05, 0.15, 0.35, 0.75, 1.5, 3, 8, 25];
  for (let i = 0; i < grid.length - 1; i++) {
    let lo = grid[i];
    let hi = grid[i + 1];
    let flo = npv(lo);
    let fhi = npv(hi);
    if (!Number.isFinite(flo) || !Number.isFinite(fhi)) continue;
    if (Math.abs(flo) <= tol) return lo * 100;
    if (Math.abs(fhi) <= tol) return hi * 100;
    if ((flo > 0 && fhi < 0) || (flo < 0 && fhi > 0)) {
      for (let k = 0; k < 80; k++) {
        const mid = (lo + hi) / 2;
        const fmid = npv(mid);
        if (!Number.isFinite(fmid)) break;
        if (Math.abs(fmid) <= tol || hi - lo < 1e-9) return mid * 100;
        if ((flo > 0 && fmid > 0) || (flo < 0 && fmid < 0)) {
          lo = mid;
          flo = fmid;
        } else {
          hi = mid;
          fhi = fmid;
        }
      }
    }
  }
  return null;
}

/**
 * Process transaction list in strict FIFO order and compute positions, open lots, X-Ray and XIRR.
 */
export function computeFifoLedger(transactions, options = {}) {
  const refDateIso = options.refDateIso || todayIsoLocal();
  const priceMap = options.priceMap || {};
  const fxRates = { CNY: 1, USD: 7.25, HKD: 0.93, ...(options.fxRates || {}) };

  const typeOrder = { buy: 0, reinvest: 1, dividend: 2, sell: 3 };
  const cleaned = (Array.isArray(transactions) ? transactions : [])
    .map((tx, idx) => ({ ...sanitizeTransaction(tx, idx), _idx: idx }))
    .sort((a, b) => {
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
      const td = (typeOrder[a.type] ?? 9) - (typeOrder[b.type] ?? 9);
      if (td !== 0) return td;
      return a._idx - b._idx;
    });

  const queues = new Map(); // assetKey -> Array<openLot>
  const lastKnownPrice = new Map(); // assetKey -> number
  const cashflows = [];
  let realizedPnlCny = 0;
  let realizedDividendCny = 0;
  let totalFeesPaidCny = 0;
  let totalBuyOutlayCny = 0;
  let totalSellProceedsCny = 0;
  const warnings = [];

  for (const tx of cleaned) {
    const fx = toNum(fxRates[tx.currency], 1);
    if (tx.unitPrice > 0 && tx.type !== "dividend") {
      lastKnownPrice.set(tx.assetKey, tx.unitPrice);
    }
    totalFeesPaidCny += tx.fee * fx;

    if (tx.type === "buy" || tx.type === "reinvest") {
      if (tx.shares <= 0) continue;
      const isReinvest = tx.type === "reinvest";
      const grossCost = tx.shares * tx.unitPrice + tx.fee;
      const unitCostWithFee = isReinvest ? 0 : grossCost / tx.shares;
      if (!queues.has(tx.assetKey)) queues.set(tx.assetKey, []);
      queues.get(tx.assetKey).push({
        lotId: tx.id,
        date: tx.date,
        assetKey: tx.assetKey,
        symbol: tx.symbol,
        name: tx.name,
        category: tx.category,
        currency: tx.currency,
        scheduleId: tx.scheduleId,
        origShares: tx.shares,
        remShares: tx.shares,
        rawPrice: tx.unitPrice,
        unitCostWithFee,
        isReinvest,
        note: tx.note,
      });
      if (!isReinvest) {
        const outlayCny = grossCost * fx;
        totalBuyOutlayCny += outlayCny;
        cashflows.push({ date: tx.date, amount: -outlayCny });
      }
    } else if (tx.type === "dividend") {
      // For cash dividend, allow amount in unitPrice (when shares===0) or shares*unitPrice
      const grossAmt = tx.shares > 0 ? tx.shares * tx.unitPrice : tx.unitPrice;
      const netDivCny = Math.max(0, grossAmt - tx.fee) * fx;
      if (netDivCny > 0) {
        realizedDividendCny += netDivCny;
        cashflows.push({ date: tx.date, amount: netDivCny });
      }
    } else if (tx.type === "sell") {
      if (tx.shares <= 0) continue;
      const q = queues.get(tx.assetKey) || [];
      let remToSell = tx.shares;
      let costMatched = 0;
      let sharesMatched = 0;
      while (remToSell > 1e-9 && q.length) {
        const head = q[0];
        const take = Math.min(head.remShares, remToSell);
        costMatched += take * head.unitCostWithFee;
        sharesMatched += take;
        head.remShares -= take;
        remToSell -= take;
        if (head.remShares <= 1e-9) q.shift();
      }
      if (remToSell > 1e-6) {
        warnings.push(`${tx.date} 卖出 ${tx.name} 超出已有持仓 ${remToSell.toFixed(2)} 份（已按实际可用份额核销）`);
      }
      const proceedsNet = Math.max(0, tx.shares * tx.unitPrice - tx.fee);
      const proceedsCny = proceedsNet * fx;
      totalSellProceedsCny += proceedsCny;
      if (sharesMatched > 0) {
        const matchedRatio = sharesMatched / tx.shares;
        realizedPnlCny += (proceedsNet * matchedRatio - costMatched) * fx;
      }
      if (proceedsCny > 0) {
        cashflows.push({ date: tx.date, amount: proceedsCny });
      }
    }
  }

  // Build active open lots & positions
  const activeLots = [];
  const posMap = new Map();
  let totalMarketValueCny = 0;
  let totalOpenCostCny = 0;
  let totalUnrealizedPnlCny = 0;
  let penaltyLotsCount = 0;
  let penaltyValueCny = 0;

  for (const [assetKey, lots] of queues.entries()) {
    for (const lot of lots) {
      if (lot.remShares <= 1e-9) continue;
      const fx = toNum(fxRates[lot.currency], 1);
      const boundPx = lot.symbol && Number.isFinite(Number(priceMap[lot.symbol])) && Number(priceMap[lot.symbol]) > 0
        ? Number(priceMap[lot.symbol])
        : Number.isFinite(Number(priceMap[assetKey])) && Number(priceMap[assetKey]) > 0
          ? Number(priceMap[assetKey])
          : null;
      const currentPrice = boundPx ?? lastKnownPrice.get(assetKey) ?? lot.rawPrice;
      const priceSource = boundPx != null ? "live" : "last_tx";

      const marketValueCny = lot.remShares * currentPrice * fx;
      const costCny = lot.remShares * lot.unitCostWithFee * fx;
      const unrealizedPnlCny = marketValueCny - costCny;
      const heldDays = daysBetweenIso(lot.date, refDateIso);
      const tier = lookupRedemptionTier(lot.scheduleId, heldDays);
      const feeNowCny = (marketValueCny * tier.ratePct) / 100;

      if (tier.isShortPenalty) {
        penaltyLotsCount += 1;
        penaltyValueCny += marketValueCny;
      }

      const enriched = {
        ...lot,
        fxRate: fx,
        currentPrice,
        priceSource,
        marketValueCny,
        costCny,
        unrealizedPnlCny,
        returnPct: costCny > 0 ? (unrealizedPnlCny / costCny) * 100 : null,
        heldDays,
        tier,
        feeNowCny,
      };
      activeLots.push(enriched);

      totalMarketValueCny += marketValueCny;
      totalOpenCostCny += costCny;
      totalUnrealizedPnlCny += unrealizedPnlCny;

      if (!posMap.has(assetKey)) {
        posMap.set(assetKey, {
          assetKey,
          symbol: lot.symbol,
          name: lot.name,
          category: lot.category,
          currency: lot.currency,
          scheduleId: lot.scheduleId,
          shares: 0,
          costCny: 0,
          marketValueCny: 0,
          unrealizedPnlCny: 0,
          lotCount: 0,
          currentPrice,
          priceSource,
          minHeldDays: heldDays,
          maxHeldDays: heldDays,
        });
      }
      const p = posMap.get(assetKey);
      p.shares += lot.remShares;
      p.costCny += costCny;
      p.marketValueCny += marketValueCny;
      p.unrealizedPnlCny += unrealizedPnlCny;
      p.lotCount += 1;
      p.minHeldDays = Math.min(p.minHeldDays, heldDays);
      p.maxHeldDays = Math.max(p.maxHeldDays, heldDays);
    }
  }

  activeLots.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.assetKey.localeCompare(b.assetKey)));

  const positions = Array.from(posMap.values())
    .map((p) => ({
      ...p,
      weightPct: totalMarketValueCny > 0 ? (p.marketValueCny / totalMarketValueCny) * 100 : 0,
      returnPct: p.costCny > 0 ? (p.unrealizedPnlCny / p.costCny) * 100 : null,
    }))
    .sort((a, b) => b.marketValueCny - a.marketValueCny);

  // Category X-Ray
  const catTotals = Object.fromEntries(ASSET_CATEGORIES.map((c) => [c.id, 0]));
  const curTotals = { CNY: 0, USD: 0, HKD: 0 };
  for (const p of positions) {
    catTotals[p.category] = (catTotals[p.category] || 0) + p.marketValueCny;
    curTotals[p.currency] = (curTotals[p.currency] || 0) + p.marketValueCny;
  }

  const categoryXray = ASSET_CATEGORIES.map((c) => ({
    ...c,
    valueCny: catTotals[c.id] || 0,
    weightPct: totalMarketValueCny > 0 ? ((catTotals[c.id] || 0) / totalMarketValueCny) * 100 : 0,
  })).filter((c) => c.valueCny > 0);

  const curColors = { CNY: "#24B38A", USD: "#E05A6A", HKD: "#5D9CEC" };
  const currencyXray = Object.entries(curTotals)
    .map(([cur, val]) => ({
      id: cur,
      label: cur === "CNY" ? "人民币 (CNY)" : cur === "USD" ? "美元 (USD)" : "港元 (HKD)",
      color: curColors[cur] || "#94A3B8",
      valueCny: val,
      weightPct: totalMarketValueCny > 0 ? (val / totalMarketValueCny) * 100 : 0,
    }))
    .filter((c) => c.valueCny > 0);

  // XIRR includes terminal market value on refDateIso
  const xirrFlows = totalMarketValueCny > 0
    ? [...cashflows, { date: refDateIso, amount: totalMarketValueCny }]
    : cashflows;
  const xirrPct = computeXirr(xirrFlows);

  const totalPnlCny = totalUnrealizedPnlCny + realizedPnlCny + realizedDividendCny;
  const simpleReturnPct = totalOpenCostCny > 0 ? (totalUnrealizedPnlCny / totalOpenCostCny) * 100 : null;

  // Portfolio weighted modified duration & +50bp parallel rate shock exposure
  let weightedDurNum = 0;
  let bondDurNum = 0;
  let bondValTotal = 0;
  for (const p of positions) {
    const d = estimateAssetDuration(p);
    weightedDurNum += p.marketValueCny * d;
    if (p.category === "bond_short" || p.category === "bond_mid" || p.category === "cash") {
      bondDurNum += p.marketValueCny * d;
      bondValTotal += p.marketValueCny;
    }
  }
  const portfolioWeightedDuration = totalMarketValueCny > 0 ? weightedDurNum / totalMarketValueCny : 0;
  const bondWeightedDuration = bondValTotal > 0 ? bondDurNum / bondValTotal : 0;
  const rateShock50bpPct = -portfolioWeightedDuration * 0.5;
  const rateShock50bpCny = (rateShock50bpPct / 100) * totalMarketValueCny;

  return {
    refDateIso,
    activeLots,
    positions,
    categoryXray,
    currencyXray,
    warnings,
    xirrPct,
    summary: {
      txCount: cleaned.length,
      openLotCount: activeLots.length,
      positionCount: positions.length,
      totalMarketValueCny,
      totalOpenCostCny,
      totalUnrealizedPnlCny,
      realizedPnlCny,
      realizedDividendCny,
      totalPnlCny,
      totalFeesPaidCny,
      totalBuyOutlayCny,
      totalSellProceedsCny,
      simpleReturnPct,
      xirrPct,
      penaltyLotsCount,
      penaltyValueCny,
      portfolioWeightedDuration,
      bondWeightedDuration,
      rateShock50bpPct,
      rateShock50bpCny,
      equityValueCny: (catTotals.cn_eq || 0) + (catTotals.us_eq || 0),
      bondValueCny: (catTotals.bond_short || 0) + (catTotals.bond_mid || 0),
      goldValueCny: catTotals.gold || 0,
      emergencyLiquidCny: (catTotals.bond_short || 0) + (catTotals.cash || 0),
      equityPct: totalMarketValueCny > 0 ? (((catTotals.cn_eq || 0) + (catTotals.us_eq || 0)) / totalMarketValueCny) * 100 : 0,
      bondPct: totalMarketValueCny > 0 ? (((catTotals.bond_short || 0) + (catTotals.bond_mid || 0)) / totalMarketValueCny) * 100 : 0,
      goldPct: totalMarketValueCny > 0 ? ((catTotals.gold || 0) / totalMarketValueCny) * 100 : 0,
      topAssetPct: positions.length ? positions[0].weightPct : 0,
      topAssetName: positions.length ? positions[0].name : "—",
    },
  };
}

export function estimateAssetDuration(pos) {
  const sym = String(pos?.symbol || pos?.assetKey || "").toUpperCase();
  const known = { "511090": 20.5, TLT: 16.5, "511260": 8.2, IEF: 7.4, "511010": 4.5, SHY: 1.9 };
  if (sym in known) return known[sym];
  if (pos?.category === "bond_short") return 2.0;
  if (pos?.category === "bond_mid") return 5.5;
  return 0.0;
}

/**
 * Parse a UTF-8 CSV file (matches exported ledger CSV format) into sanitized transactions.
 */
export function parseTransactionsCsv(csvText) {
  const cleanText = String(csvText || "").replace(/^\uFEFF/, "").trim();
  if (!cleanText) return { transactions: [], skipped: 0 };

  const parseRow = (line) => {
    const out = [];
    let cur = "";
    let inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQ) {
        if (ch === '"' && line[i + 1] === '"') { cur += '"'; i += 1; }
        else if (ch === '"') inQ = false;
        else cur += ch;
      } else if (ch === '"') {
        inQ = true;
      } else if (ch === ",") {
        out.push(cur.trim());
        cur = "";
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const typeMap = { 买入: "buy", buy: "buy", 红利再投: "reinvest", 红利再投资: "reinvest", reinvest: "reinvest", 卖出: "sell", sell: "sell", 现金分红: "dividend", dividend: "dividend" };
  const catLabelMap = Object.fromEntries(ASSET_CATEGORIES.map((c) => [c.label, c.id]));

  const lines = cleanText.split(/\r?\n/).filter((l) => l.trim());
  const transactions = [];
  let skipped = 0;
  for (let i = 0; i < lines.length; i++) {
    const cols = parseRow(lines[i]);
    if (i === 0 && (cols[0] === "日期" || cols[0].toLowerCase() === "date")) continue;
    const date = cols[0] || "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { skipped += 1; continue; }
    const type = typeMap[cols[1]] || typeMap[String(cols[1] || "").toLowerCase()] || "buy";
    const assetKey = cols[2] || "";
    const name = cols[3] || assetKey || "导入标的";
    const rawCat = cols[4] || "other";
    const category = CATEGORY_MAP[rawCat] ? rawCat : (catLabelMap[rawCat] || "other");
    const currency = ["CNY", "USD", "HKD"].includes(String(cols[5] || "").toUpperCase()) ? String(cols[5]).toUpperCase() : "CNY";
    const shares = toNum(cols[6], 0);
    const unitPrice = toNum(cols[7], 0);
    const fee = toNum(cols[8], 0);
    const scheduleId = REDEMPTION_SCHEDULES[cols[9]] ? cols[9] : "bond_a";
    const note = cols[10] || "";
    if (type !== "dividend" && (shares <= 0 || unitPrice <= 0)) { skipped += 1; continue; }
    transactions.push(sanitizeTransaction({
      id: `csv_${date}_${i}_${Math.random().toString(36).slice(2, 6)}`,
      date,
      type,
      assetKey,
      symbol: /^[A-Z0-9._-]{2,12}$/.test(assetKey) && !assetKey.startsWith("DEMO_") ? assetKey : "",
      name,
      category,
      currency,
      shares,
      unitPrice,
      fee,
      scheduleId,
      note,
    }, i));
  }
  return { transactions, skipped };
}

/**
 * Compute Time-Travel Hindsight Backfill for a sealed decision journal entry.
 * Compares sealed snapshot vs live market snapshot and computes T+30/90/180D & To-Date return when bars exist.
 */
export function computeJournalHindsight(entry, latestSnapshot, symbolBars = null, refDateIso = todayIsoLocal()) {
  const snap = entry?.snapshot || {};
  const elapsedDays = daysBetweenIso(entry?.date || snap.as_of || refDateIso, refDateIso);
  const liveTemps = latestSnapshot?.temperatures || {};
  const liveCn10 = (latestSnapshot?.bonds?.cn_curve || []).find((x) => x.tenor === "10Y");
  const liveUs10 = (latestSnapshot?.bonds?.us_curve || []).find((x) => x.tenor === "10Y");

  const cnTempDelta = validFinite(snap.cn_temp) !== null && validFinite(liveTemps.CN?.score) !== null
    ? Number((Number(liveTemps.CN.score) - Number(snap.cn_temp)).toFixed(1))
    : null;
  const usTempDelta = validFinite(snap.us_temp) !== null && validFinite(liveTemps.US?.score) !== null
    ? Number((Number(liveTemps.US.score) - Number(snap.us_temp)).toFixed(1))
    : null;
  const cn10yDeltaBp = validFinite(snap.cn_10y) !== null && validFinite(liveCn10?.yield) !== null
    ? Math.round((Number(liveCn10.yield) - Number(snap.cn_10y)) * 100)
    : null;
  const us10yDeltaBp = validFinite(snap.us_10y) !== null && validFinite(liveUs10?.yield) !== null
    ? Math.round((Number(liveUs10.yield) - Number(snap.us_10y)) * 100)
    : null;

  let retToDatePct = null;
  let ret30dPct = null;
  let ret90dPct = null;
  let ret180dPct = null;
  let baseDate = null;

  if (Array.isArray(symbolBars) && symbolBars.length >= 2 && entry?.date) {
    const startIdx = symbolBars.findIndex((b) => String(b?.[0] || "") >= entry.date && validFinite(b?.[4]) > 0);
    if (startIdx >= 0) {
      const baseClose = Number(symbolBars[startIdx][4]);
      baseDate = symbolBars[startIdx][0];
      const lastClose = validFinite(symbolBars[symbolBars.length - 1]?.[4]);
      if (lastClose && baseClose > 0) {
        retToDatePct = Number((((lastClose - baseClose) / baseClose) * 100).toFixed(2));
      }
      const lookupHorizon = (days) => {
        if (elapsedDays < days) return null;
        const target = addDaysIso(baseDate, days);
        const hit = symbolBars.find((b) => String(b?.[0] || "") >= target && validFinite(b?.[4]) > 0);
        if (!hit) return null;
        return Number((((Number(hit[4]) - baseClose) / baseClose) * 100).toFixed(2));
      };
      ret30dPct = lookupHorizon(30);
      ret90dPct = lookupHorizon(90);
      ret180dPct = lookupHorizon(180);
    }
  }

  return {
    elapsedDays,
    cnTempDelta,
    usTempDelta,
    cn10yDeltaBp,
    us10yDeltaBp,
    baseDate,
    retToDatePct,
    ret30dPct,
    ret90dPct,
    ret180dPct,
  };
}

/**
 * Simulate FIFO redemption for a given target withdrawal amount (CNY),
 * respecting strict chronological FIFO within each fund and lowest-fee fund ordering across funds.
 */
function simulateWithdrawalAtShift(candidateLots, targetAmountCny, shiftDays = 0, singleAssetMode = false) {
  const queues = new Map();
  for (const lot of candidateLots) {
    if (lot.marketValueCny <= 0) continue;
    const effDays = lot.heldDays + shiftDays;
    const tier = lookupRedemptionTier(lot.scheduleId, effDays);
    const clone = {
      lotId: lot.lotId,
      assetKey: lot.assetKey,
      name: lot.name,
      date: lot.date,
      scheduleId: lot.scheduleId,
      heldDays: effDays,
      tier,
      remValueCny: lot.marketValueCny,
    };
    if (!queues.has(lot.assetKey)) queues.set(lot.assetKey, []);
    queues.get(lot.assetKey).push(clone);
  }
  // Ensure strict chronological FIFO order inside each fund queue
  for (const q of queues.values()) {
    q.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  }

  let remaining = Math.max(0, toNum(targetAmountCny, 0));
  const slices = [];
  let totalFeeCny = 0;
  let grossCoveredCny = 0;
  let penaltyExposedCny = 0;

  while (remaining > 1e-6) {
    let chosenQueue = null;
    for (const q of queues.values()) {
      if (!q.length) continue;
      if (!chosenQueue) {
        chosenQueue = q;
        continue;
      }
      const head = q[0];
      const best = chosenQueue[0];
      if (!singleAssetMode) {
        if (head.tier.ratePct < best.tier.ratePct - 1e-9) {
          chosenQueue = q;
        } else if (Math.abs(head.tier.ratePct - best.tier.ratePct) <= 1e-9 && head.date < best.date) {
          chosenQueue = q;
        }
      } else if (head.date < best.date) {
        chosenQueue = q;
      }
    }
    if (!chosenQueue) break;
    const head = chosenQueue[0];
    const take = Math.min(head.remValueCny, remaining);
    const feeCny = (take * head.tier.ratePct) / 100;
    slices.push({
      lotId: head.lotId,
      assetKey: head.assetKey,
      name: head.name,
      date: head.date,
      heldDays: head.heldDays,
      scheduleId: head.scheduleId,
      redeemAmountCny: take,
      ratePct: head.tier.ratePct,
      feeCny,
      netCny: take - feeCny,
      isShortPenalty: head.tier.isShortPenalty,
      nextDropInDays: head.tier.nextDropInDays,
      nextRatePct: head.tier.nextRatePct,
    });
    grossCoveredCny += take;
    totalFeeCny += feeCny;
    if (head.tier.isShortPenalty) penaltyExposedCny += take;
    head.remValueCny -= take;
    remaining -= take;
    if (head.remValueCny <= 1e-6) chosenQueue.shift();
  }

  return {
    shiftDays,
    grossRequestedCny: Math.max(0, toNum(targetAmountCny, 0)),
    grossCoveredCny,
    shortfallCny: Math.max(0, Math.max(0, toNum(targetAmountCny, 0)) - grossCoveredCny),
    totalFeeCny,
    effectiveFeeRatePct: grossCoveredCny > 0 ? (totalFeeCny / grossCoveredCny) * 100 : 0,
    netProceedsCny: grossCoveredCny - totalFeeCny,
    penaltyExposedCny,
    slices,
  };
}

/**
 * Compute FIFO withdrawal plan + exact waiting-days fee-savings frontier.
 */
export function planFifoWithdrawal(activeLots, targetAmountCny, options = {}) {
  const assetFilter = options.assetFilter || "ALL";
  const maxWaitDays = Math.max(1, toNum(options.maxWaitDays, 365));
  const refDateIso = options.refDateIso || todayIsoLocal();
  const singleAssetMode = assetFilter !== "ALL";
  const pool = (Array.isArray(activeLots) ? activeLots : []).filter((l) =>
    singleAssetMode ? l.assetKey === assetFilter : true
  );
  const availableTotalCny = pool.reduce((acc, l) => acc + l.marketValueCny, 0);
  const nowPlan = simulateWithdrawalAtShift(pool, targetAmountCny, 0, singleAssetMode);

  // Collect all future day milestones where any candidate lot drops to a lower redemption fee tier
  const milestoneSet = new Set();
  for (const lot of pool) {
    const sched = REDEMPTION_SCHEDULES[lot.scheduleId] || REDEMPTION_SCHEDULES.bond_a;
    for (const tier of sched.tiers) {
      if (Number.isFinite(tier.ltDays) && tier.ltDays > lot.heldDays) {
        const wait = tier.ltDays - lot.heldDays;
        if (wait >= 1 && wait <= maxWaitDays) milestoneSet.add(wait);
      }
    }
  }
  const milestones = Array.from(milestoneSet).sort((a, b) => a - b);

  // Build Pareto frontier of strictly improving waiting options
  const waitOpportunities = [];
  let bestFeeSoFar = nowPlan.totalFeeCny;
  for (const waitDays of milestones) {
    const sim = simulateWithdrawalAtShift(pool, targetAmountCny, waitDays, singleAssetMode);
    if (sim.totalFeeCny < bestFeeSoFar - 0.01) {
      const savedCny = nowPlan.totalFeeCny - sim.totalFeeCny;
      waitOpportunities.push({
        waitDays,
        targetDateIso: addDaysIso(refDateIso, waitDays),
        projectedFeeCny: sim.totalFeeCny,
        projectedRatePct: sim.effectiveFeeRatePct,
        savedCny,
        penaltyCleared: nowPlan.penaltyExposedCny > 0 && sim.penaltyExposedCny === 0,
      });
      bestFeeSoFar = sim.totalFeeCny;
    }
  }

  return {
    assetFilter,
    singleAssetMode,
    availableTotalCny,
    now: nowPlan,
    waitOpportunities,
    bestShortWait: waitOpportunities.find((w) => w.waitDays <= 30) || null,
    bestOverallWait: waitOpportunities.length ? waitOpportunities[waitOpportunities.length - 1] : null,
  };
}

/**
 * Evaluate objective user-defined IPS guardrails against current X-Ray summary.
 */
export function evaluateIpsGuardrails(summary, ipsConfig = DEFAULT_IPS_CONFIG) {
  const cfg = { ...DEFAULT_IPS_CONFIG, ...(ipsConfig || {}) };
  const total = toNum(summary?.totalMarketValueCny, 0);
  const hasData = total > 0;

  const rules = [
    {
      id: "equity_max",
      label: "权益资产上限",
      ruleText: `≤ ${cfg.equityMaxPct.toFixed(0)}%`,
      actualText: hasData ? `${summary.equityPct.toFixed(1)}%` : "—",
      status: !hasData ? "nodata" : summary.equityPct <= cfg.equityMaxPct + 0.05 ? "ok" : "drift",
      gapText: !hasData
        ? "暂无持仓数据"
        : summary.equityPct <= cfg.equityMaxPct + 0.05
          ? `距离上限尚余 ${(cfg.equityMaxPct - summary.equityPct).toFixed(1)} pp`
          : `超出自设上限 +${(summary.equityPct - cfg.equityMaxPct).toFixed(1)} pp（约 ¥${(((summary.equityPct - cfg.equityMaxPct) / 100) * total).toFixed(0)}）`,
    },
    {
      id: "bond_min",
      label: "固收债券底线",
      ruleText: `≥ ${cfg.bondMinPct.toFixed(0)}%`,
      actualText: hasData ? `${summary.bondPct.toFixed(1)}%` : "—",
      status: !hasData ? "nodata" : summary.bondPct >= cfg.bondMinPct - 0.05 ? "ok" : "drift",
      gapText: !hasData
        ? "暂无持仓数据"
        : summary.bondPct >= cfg.bondMinPct - 0.05
          ? `高于底线 +${(summary.bondPct - cfg.bondMinPct).toFixed(1)} pp`
          : `低于自设底线 ${(cfg.bondMinPct - summary.bondPct).toFixed(1)} pp（缺口约 ¥${(((cfg.bondMinPct - summary.bondPct) / 100) * total).toFixed(0)}）`,
    },
    {
      id: "gold_band",
      label: "黄金避险目标带",
      ruleText: `${cfg.goldMinPct.toFixed(0)}% ~ ${cfg.goldMaxPct.toFixed(0)}%`,
      actualText: hasData ? `${summary.goldPct.toFixed(1)}%` : "—",
      status: !hasData
        ? "nodata"
        : summary.goldPct >= cfg.goldMinPct - 0.05 && summary.goldPct <= cfg.goldMaxPct + 0.05
          ? "ok"
          : "drift",
      gapText: !hasData
        ? "暂无持仓数据"
        : summary.goldPct < cfg.goldMinPct - 0.05
          ? `低于区间下限 ${(cfg.goldMinPct - summary.goldPct).toFixed(1)} pp`
          : summary.goldPct > cfg.goldMaxPct + 0.05
            ? `高于区间上限 +${(summary.goldPct - cfg.goldMaxPct).toFixed(1)} pp`
            : "位于自设目标带内",
    },
    {
      id: "single_cap",
      label: "单一标的集中度",
      ruleText: `≤ ${cfg.singleAssetMaxPct.toFixed(0)}%`,
      actualText: hasData ? `${summary.topAssetPct.toFixed(1)}% (${summary.topAssetName})` : "—",
      status: !hasData ? "nodata" : summary.topAssetPct <= cfg.singleAssetMaxPct + 0.05 ? "ok" : "drift",
      gapText: !hasData
        ? "暂无持仓数据"
        : summary.topAssetPct <= cfg.singleAssetMaxPct + 0.05
          ? "分散度符合自设护栏"
          : `最大单标的超限 +${(summary.topAssetPct - cfg.singleAssetMaxPct).toFixed(1)} pp`,
    },
    {
      id: "emergency_cash",
      label: "应急流动垫（短债+现金）",
      ruleText: `≥ ¥${Math.round(cfg.emergencyCashMinCny).toLocaleString("zh-CN")}`,
      actualText: hasData ? `¥${Math.round(summary.emergencyLiquidCny).toLocaleString("zh-CN")}` : "—",
      status: !hasData ? "nodata" : summary.emergencyLiquidCny >= cfg.emergencyCashMinCny ? "ok" : "drift",
      gapText: !hasData
        ? "暂无持仓数据"
        : summary.emergencyLiquidCny >= cfg.emergencyCashMinCny
          ? `充足（盈余 ¥${Math.round(summary.emergencyLiquidCny - cfg.emergencyCashMinCny).toLocaleString("zh-CN")}）`
          : `低于底线 ¥${Math.round(cfg.emergencyCashMinCny - summary.emergencyLiquidCny).toLocaleString("zh-CN")}`,
    },
  ];

  const passCount = rules.filter((r) => r.status === "ok").length;
  const driftCount = rules.filter((r) => r.status === "drift").length;
  return { config: cfg, rules, passCount, driftCount, totalRules: rules.length };
}

function validFinite(v) {
  return v != null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : null;
}

/**
 * Build a decision journal entry with an immutable live market snapshot sealed inside.
 */
export function buildSealedJournalEntry(input, latestSnapshot, macroSnapshot = null) {
  const nowIso = new Date().toISOString();
  const title = String(input?.title || "").trim().slice(0, 80);
  const tag = JOURNAL_TAGS.includes(input?.tag) ? input.tag : JOURNAL_TAGS[0];
  const assetRef = String(input?.assetRef || "").trim().slice(0, 40);
  const thesis = String(input?.thesis || "").trim().slice(0, 800);
  const disciplineNote = String(input?.disciplineNote || "").trim().slice(0, 240);

  const temps = latestSnapshot?.temperatures || {};
  const cn10 = (latestSnapshot?.bonds?.cn_curve || []).find((x) => x.tenor === "10Y");
  const us10 = (latestSnapshot?.bonds?.us_curve || []).find((x) => x.tenor === "10Y");
  const broadEtfs = (latestSnapshot?.cn_etfs || []).filter((e) => e?.is_broad);
  const broad5dSum =
    broadEtfs.length && broadEtfs.every((e) => validFinite(e.flow_5d_yi) !== null)
      ? Number(broadEtfs.reduce((acc, e) => acc + Number(e.flow_5d_yi), 0).toFixed(2))
      : null;
  const broadFlow =
    validFinite(latestSnapshot?.etf_flow_summary?.broad_5d_yi) ??
    broad5dSum ??
    validFinite(latestSnapshot?.overview?.cn_etf_total_net_flow_yi);
  const usNetLiq =
    validFinite(macroSnapshot?.series?.us_net_liquidity?.latest?.net_liq_t) ??
    validFinite(macroSnapshot?.us_liquidity?.latest_net_liq_t);

  return {
    id: `jrn_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    created_at: nowIso,
    date: input?.date || todayIsoLocal(),
    title: title || "未命名复盘记录",
    tag,
    assetRef,
    thesis,
    disciplineNote,
    snapshot: {
      batch_id: latestSnapshot?.batch_id || "—",
      as_of: latestSnapshot?.meta?.trade_date || latestSnapshot?.as_of || todayIsoLocal(),
      cn_temp: validFinite(temps.CN?.score),
      us_temp: validFinite(temps.US?.score),
      hk_temp: validFinite(temps.HK?.score),
      cn_10y: validFinite(cn10?.yield),
      us_10y: validFinite(us10?.yield),
      etf_5d_yi: broadFlow,
      us_net_liq_t: usNetLiq,
    },
  };
}

/**
 * Realistic demo batch set anchored to refDateIso (demonstrates 1Y free lot vs 5-day 1.5% cliff!).
 */
export function buildDemoTransactions(refDateIso = todayIsoLocal()) {
  return [
    {
      id: "demo_bond_1y",
      date: addDaysIso(refDateIso, -400),
      type: "buy",
      assetKey: "DEMO_BOND_A",
      symbol: "",
      name: "示例纯债A类(定投)",
      category: "bond_mid",
      currency: "CNY",
      shares: 45000,
      unitPrice: 1.111,
      fee: 0,
      scheduleId: "bond_a",
      note: "示例批次1：持有满1年(赎回费0%)",
    },
    {
      id: "demo_bond_5d",
      date: addDaysIso(refDateIso, -5),
      type: "buy",
      assetKey: "DEMO_BOND_A",
      symbol: "",
      name: "示例纯债A类(定投)",
      category: "bond_mid",
      currency: "CNY",
      shares: 43000,
      unitPrice: 1.163,
      fee: 0,
      scheduleId: "bond_a",
      note: "示例批次2：仅持有5天(未满7天1.5%惩罚费)",
    },
    {
      id: "demo_short_bond",
      date: addDaysIso(refDateIso, -65),
      type: "buy",
      assetKey: "511010",
      symbol: "511010",
      name: "国泰5年期国债ETF",
      category: "bond_short",
      currency: "CNY",
      shares: 300,
      unitPrice: 136.5,
      fee: 12,
      scheduleId: "etf_exchange",
      note: "场内流动性国债底仓",
    },
    {
      id: "demo_cn_eq",
      date: addDaysIso(refDateIso, -240),
      type: "buy",
      assetKey: "510300",
      symbol: "510300",
      name: "华泰柏瑞沪深300ETF",
      category: "cn_eq",
      currency: "CNY",
      shares: 7000,
      unitPrice: 3.92,
      fee: 8,
      scheduleId: "etf_exchange",
      note: "A股宽基定投批次",
    },
    {
      id: "demo_us_eq",
      date: addDaysIso(refDateIso, -310),
      type: "buy",
      assetKey: "SPY",
      symbol: "SPY",
      name: "标普500 ETF",
      category: "us_eq",
      currency: "USD",
      shares: 7,
      unitPrice: 560.0,
      fee: 2,
      scheduleId: "etf_exchange",
      note: "美元核心宽基",
    },
    {
      id: "demo_gold",
      date: addDaysIso(refDateIso, -190),
      type: "buy",
      assetKey: "GLD",
      symbol: "GLD",
      name: "黄金现货 ETF",
      category: "gold",
      currency: "USD",
      shares: 10,
      unitPrice: 245.0,
      fee: 2,
      scheduleId: "etf_exchange",
      note: "黄金避险配置",
    },
  ];
}

export function loadLocalJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch (_) {
    return fallback;
  }
}

export function saveLocalJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (_) {
    return false;
  }
}
