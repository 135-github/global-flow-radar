/**
 * Market data loader with lazy per-symbol 5-year OHLCV support.
 */

const symbolCache = new Map();
let analyticsCache = null;
let analyticsPromise = null;

export function clearAnalyticsCache() {
  analyticsCache = null;
  analyticsPromise = null;
}

function loadOfflineBundleFallback() {
  if (window.__GLOBAL_FLOW_DATA__?.latest && window.__GLOBAL_FLOW_DATA__?.history) {
    return Promise.resolve(window.__GLOBAL_FLOW_DATA__);
  }
  return new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = `./data/bundle.js?t=${Date.now()}`;
    script.async = true;
    script.onload = () => resolve(window.__GLOBAL_FLOW_DATA__ || null);
    script.onerror = () => resolve(null);
    document.head.appendChild(script);
  });
}

export async function loadMarketData() {
  const cacheKey = Date.now();
  try {
    const [latestRes, historyRes] = await Promise.all([
      fetch(`./data/latest.json?t=${cacheKey}`, { cache: "no-store" }),
      fetch(`./data/history.json?t=${cacheKey}`, { cache: "no-store" }),
    ]);
    if (!latestRes.ok || !historyRes.ok) {
      throw new Error(`HTTP ${latestRes.status}/${historyRes.status}`);
    }
    const latest = await latestRes.json();
    const history = await historyRes.json();
    if (!latest?.meta || !Array.isArray(history?.records)) {
      throw new Error("数据结构校验失败");
    }
    return { latest, history, isOfflineBundle: false, error: null };
  } catch (err) {
    const bundle = await loadOfflineBundleFallback();
    if (bundle?.latest && bundle?.history) {
      return {
        latest: bundle.latest,
        history: bundle.history,
        isOfflineBundle: true,
        error: err instanceof Error ? err.message : String(err),
      };
    }
    return {
      latest: null,
      history: null,
      isOfflineBundle: false,
      error: err instanceof Error ? err.message : "无法读取数据文件",
    };
  }
}

export async function loadSymbolHistory(symbolId) {
  const safeId = String(symbolId || "").replace(/[^A-Za-z0-9_-]/g, "");
  if (!safeId) return null;
  if (symbolCache.has(safeId)) return symbolCache.get(safeId);

  try {
    const res = await fetch(`./data/history/${safeId}.json?t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) return null;
    const data = await res.json();
    if (data && Array.isArray(data.bars)) {
      symbolCache.set(safeId, data);
      return data;
    }
  } catch (_) {}
  return null;
}

export async function loadAnalyticsData() {
  if (analyticsCache) return analyticsCache;
  if (analyticsPromise) return analyticsPromise;

  analyticsPromise = (async () => {
    try {
      const res = await fetch(`./data/analytics.json?t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data && (data.temperature_histories || data.equity_bond_series)) {
        analyticsCache = data;
        return data;
      }
    } catch (_) {
      const bundle = await loadOfflineBundleFallback();
      if (bundle?.analytics && (bundle.analytics.temperature_histories || bundle.analytics.equity_bond_series)) {
        analyticsCache = bundle.analytics;
        return bundle.analytics;
      }
    }
    return null;
  })();

  const result = await analyticsPromise;
  if (!result) analyticsPromise = null;
  return result;
}
