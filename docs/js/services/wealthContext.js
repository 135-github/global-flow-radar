/**
 * Global Flow Radar — Shared Private Wealth, Live FX & Formatting Service
 * Single source of truth consumed across Wealth OS, Payday Router, Macro War Room,
 * Lifecycle FIRE Sandbox, Virtual IC Committee Copilot, and Print Annual Report.
 * Eliminates duplicated FX/price resolution logic and prevents stale-FX drift.
 */

import { getCssVar, isValidNum } from "../format.js";
import { STORAGE_KEYS, computeFifoLedger, loadLocalJson, todayIsoLocal } from "../wealthOs.js";

export function cssColor(name, fallback) {
  if (typeof document === "undefined" || typeof getComputedStyle === "undefined") return fallback;
  return getCssVar(name) || fallback;
}

export function fmtCny(v, dec = 0) {
  if (!isValidNum(v)) return "—";
  const n = Number(v);
  const abs = Math.abs(n).toLocaleString("zh-CN", { minimumFractionDigits: dec, maximumFractionDigits: dec });
  return n < 0 ? `-¥${abs}` : `¥${abs}`;
}

export function fmtSignedCny(v, dec = 0) {
  if (!isValidNum(v)) return "—";
  const n = Number(v);
  const abs = Math.abs(n).toLocaleString("zh-CN", { minimumFractionDigits: dec, maximumFractionDigits: dec });
  if (n > 0) return `+¥${abs}`;
  if (n < 0) return `-¥${abs}`;
  return "¥0";
}

export function fmtWan(v) {
  if (!isValidNum(v)) return "—";
  const n = Number(v);
  if (Math.abs(n) >= 10000) return `¥${(n / 10000).toFixed(1)}万`;
  return `¥${Math.round(n).toLocaleString("zh-CN")}`;
}

/**
 * Resolve live CNY/USD/HKD exchange rates from realtime quotes, catalog, or latest snapshot.
 */
export function resolveLiveFxRates({ latest = null, catalog = null, rtQuotes = {} } = {}) {
  const fx = { CNY: 1, USD: 7.25, HKD: 0.93 };
  const globals = latest?.global_markets || [];
  const lookup = (id) => catalog?.get?.(id) || globals.find((g) => g.id === id) || null;

  const usdItem = lookup("USDCNY");
  const usdPx = Number(
    rtQuotes?.["CNY=X"]?.price ??
      (usdItem?.qt && rtQuotes?.[usdItem.qt]?.price) ??
      usdItem?.price
  );
  if (Number.isFinite(usdPx) && usdPx > 5 && usdPx < 10) fx.USD = usdPx;

  const hkdItem = lookup("HKDCNY");
  const hkdPx = Number(
    (hkdItem?.qt && rtQuotes?.[hkdItem.qt]?.price) ?? hkdItem?.price
  );
  if (Number.isFinite(hkdPx) && hkdPx > 0.5 && hkdPx < 1.5) {
    fx.HKD = hkdPx;
  } else {
    const usdhkdItem = lookup("USDHKD");
    const usdhkdPx = Number(
      rtQuotes?.["HKD=X"]?.price ??
        (usdhkdItem?.qt && rtQuotes?.[usdhkdItem.qt]?.price) ??
        usdhkdItem?.price
    );
    if (Number.isFinite(usdhkdPx) && usdhkdPx > 7 && usdhkdPx < 8.5) {
      fx.HKD = Number((fx.USD / usdhkdPx).toFixed(4));
    }
  }
  return fx;
}

/**
 * Build unified live price lookup map (`id -> price`) from catalog + live quotes.
 */
export function buildLivePriceMap({ catalog = null, rtQuotes = {} } = {}) {
  const priceMap = {};
  if (!catalog || typeof catalog.entries !== "function") return priceMap;
  for (const [id, item] of catalog.entries()) {
    const q = (item?.qt && rtQuotes?.[item.qt]) || (item?.symbol && rtQuotes?.[item.symbol]) || null;
    const px = q?.price ?? item?.price;
    if (isValidNum(px) && Number(px) > 0) priceMap[id] = Number(px);
  }
  return priceMap;
}

/**
 * Compute live browser-local FIFO ledger using consistent live FX rates, prices & local date.
 */
export function loadLiveFifoLedger({
  latest = null,
  catalog = null,
  rtQuotes = {},
  transactions = null,
  refDateIso = todayIsoLocal(),
} = {}) {
  const txs = Array.isArray(transactions) ? transactions : loadLocalJson(STORAGE_KEYS.lots, []);
  if (!Array.isArray(txs) || !txs.length) return null;
  const fxRates = resolveLiveFxRates({ latest, catalog, rtQuotes });
  const priceMap = buildLivePriceMap({ catalog, rtQuotes });
  return computeFifoLedger(txs, { priceMap, fxRates, refDateIso });
}
