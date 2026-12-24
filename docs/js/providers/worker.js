/**
 * Global Flow Radar — Scheme B Cloudflare Worker Data Provider
 * Connects to the user's free Cloudflare Worker edge proxy for:
 *   1. Cross-asset live quotes (Gold, Brent Crude, DXY, USDCNY, USDHKD, VIX, US10Y ^TNX)
 *   2. Real intraday minute-level OHLCV candlesticks (1m / 5m / 15m / 60m)
 */

export const DEFAULT_WORKER_URL = "https://radar.fengningfan69.workers.dev";
const WORKER_URL_KEY = "gfr_v4_worker_url";
const WORKER_BREAKER_THRESHOLD = 2;
const WORKER_COOLDOWN_MS = 5 * 60 * 1000;

let workerFailCount = 0;
let workerCooldownUntil = 0;
const quoteEtagCache = new Map(); // url -> { etag, quotes }
const intradayEtagCache = new Map(); // url -> { etag, data }

export function isWorkerQuotesCoolingDown(nowMs = Date.now()) {
  return workerCooldownUntil > nowMs;
}

export function resetWorkerCircuitBreaker() {
  workerFailCount = 0;
  workerCooldownUntil = 0;
}

export const CROSS_ASSET_WORKER_SYMBOLS = [
  "DX-Y.NYB", // DXY
  "CNY=X",    // USDCNY
  "HKD=X",    // USDHKD
  "BZ=F",     // Brent Crude
  "GC=F",     // COMEX Gold Futures
  "^TNX",     // U.S. 10Y Treasury Yield (intraday)
  "^VIX",     // VIX
  "GLD",      // Gold ETF backup/live
  "TLT",      // 20Y+ Treasury ETF backup/live
];

export function getWorkerBaseUrl() {
  try {
    const saved = localStorage.getItem(WORKER_URL_KEY);
    if (saved === "OFF") return "";
    if (saved && /^https?:\/\//i.test(saved.trim())) {
      return saved.trim().replace(/\/+$/, "");
    }
  } catch (_) {}
  return DEFAULT_WORKER_URL;
}

export function setWorkerBaseUrl(url) {
  const cleaned = String(url || "").trim().replace(/\/+$/, "");
  resetWorkerCircuitBreaker();
  quoteEtagCache.clear();
  intradayEtagCache.clear();
  try {
    if (!cleaned) {
      localStorage.setItem(WORKER_URL_KEY, "OFF");
    } else if (cleaned === DEFAULT_WORKER_URL) {
      localStorage.removeItem(WORKER_URL_KEY);
    } else {
      localStorage.setItem(WORKER_URL_KEY, cleaned);
    }
  } catch (_) {}
}

export function getYahooSymbolForItem(item) {
  if (!item) return null;
  if (item.symbol) return item.symbol;
  if (item.yf) return item.yf;
  if (item.code && item.exchange === "SSE") return `${item.code}.SS`;
  if (item.code && item.exchange === "SZSE") return `${item.code}.SZ`;
  return null;
}

async function fetchJsonWithTimeout(url, timeoutMs = 8000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal, cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function checkWorkerHealth(customUrl = null) {
  const base = (customUrl ?? getWorkerBaseUrl()).replace(/\/+$/, "");
  if (!base) return { ok: false, disabled: true, error: "已关闭中转节点" };
  const t0 = performance.now();
  try {
    const data = await fetchJsonWithTimeout(`${base}/api/health`, 6000);
    return {
      ok: Boolean(data?.ok),
      latencyMs: Math.round(performance.now() - t0),
      service: data?.service || "worker",
      version: data?.version || "",
      base,
    };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Math.round(performance.now() - t0),
      error: err?.message || "连接失败",
      base,
    };
  }
}

export async function fetchWorkerQuotes(symbols = CROSS_ASSET_WORKER_SYMBOLS, timeoutMs = 8000, { bypassBreaker = false } = {}) {
  const base = getWorkerBaseUrl();
  if (!base || !symbols?.length) return {};
  if (!bypassBreaker && isWorkerQuotesCoolingDown()) return {};
  const list = Array.from(new Set(symbols.filter(Boolean)));
  const url = `${base}/api/quotes?symbols=${encodeURIComponent(list.join(","))}`;
  const cached = quoteEtagCache.get(url);

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let data = null;
  try {
    const headers = {};
    if (cached?.etag) headers["If-None-Match"] = cached.etag;
    const res = await fetch(url, { signal: ctrl.signal, cache: "no-store", headers });
    if (res.status === 304 && cached?.quotes) {
      resetWorkerCircuitBreaker();
      return cached.quotes;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    data = await res.json();
    resetWorkerCircuitBreaker();
    const etag = res.headers?.get?.("ETag") || null;
    if (!data?.ok || !data.quotes) return {};

    const out = {};
    for (const [sym, q] of Object.entries(data.quotes)) {
      if (!list.includes(sym) || !q || !["string", "number"].includes(typeof q.price) ||
          !Number.isFinite(Number(q.price)) || Number(q.price) <= 0) continue;
      out[sym] = {
        symbol: sym,
        price: Number(q.price),
        prevClose: q.prevClose != null ? Number(q.prevClose) : null,
        open: q.open != null ? Number(q.open) : null,
        high: q.high != null ? Number(q.high) : null,
        low: q.low != null ? Number(q.low) : null,
        changePct: q.changePct != null ? Number(q.changePct) : null,
        volume: q.volume != null ? Number(q.volume) : null,
        quoteTime: q.quoteTime || null,
        ts: new Date().toISOString(),
        delayLabel: sym === "^TNX" ? "美债10Y盘中(CF中转)" : "跨资产准实时(CF中转)",
        source: q.source || "Yahoo Finance (CF中转)",
      };
    }
    if (etag && Object.keys(out).length) {
      quoteEtagCache.set(url, { etag, quotes: out });
    }
    return out;
  } catch (err) {
    workerFailCount += 1;
    if (workerFailCount >= WORKER_BREAKER_THRESHOLD) {
      workerCooldownUntil = Date.now() + WORKER_COOLDOWN_MS;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchWorkerIntraday(yfSymbol, interval = "1m", range = null, timeoutMs = 10000) {
  const base = getWorkerBaseUrl();
  if (!base) throw new Error("未配置中转节点");
  if (!yfSymbol) throw new Error("该标的无对应分时代码");
  const defaultRangeMap = { "1m": "5d", "5m": "1mo", "15m": "1mo", "30m": "1mo", "60m": "6mo", "1h": "6mo" };
  const effRange = range || defaultRangeMap[interval] || "5d";
  const url = `${base}/api/intraday?symbol=${encodeURIComponent(yfSymbol)}&interval=${encodeURIComponent(interval)}&range=${encodeURIComponent(effRange)}`;
  const cached = intradayEtagCache.get(url);

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const headers = {};
    if (cached?.etag) headers["If-None-Match"] = cached.etag;
    const res = await fetch(url, { signal: ctrl.signal, cache: "no-store", headers });
    if (res.status === 304 && cached?.data) return cached.data;
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data?.ok || !Array.isArray(data.bars)) {
      throw new Error(data?.error || "分时数据为空");
    }
    const etag = res.headers?.get?.("ETag") || null;
    if (etag) {
      if (intradayEtagCache.size >= 40) {
        const firstKey = intradayEtagCache.keys().next().value;
        if (firstKey !== undefined) intradayEtagCache.delete(firstKey);
      }
      intradayEtagCache.set(url, { etag, data });
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}
