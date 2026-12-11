/**
 * Strict market data loader.
 * Fetches docs/data/latest.json and docs/data/history.json with cache busting.
 * Falls back to window.__GLOBAL_FLOW_DATA__ ONLY on network/file:// failure,
 * and explicitly flags isOfflineBundle = true so the UI warns the user.
 */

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
    validatePayload(latest, history);

    return {
      latest,
      history,
      isOfflineBundle: false,
      error: null,
    };
  } catch (err) {
    if (window.__GLOBAL_FLOW_DATA__?.latest && window.__GLOBAL_FLOW_DATA__?.history) {
      return {
        latest: window.__GLOBAL_FLOW_DATA__.latest,
        history: window.__GLOBAL_FLOW_DATA__.history,
        isOfflineBundle: true,
        error: err instanceof Error ? err.message : String(err),
      };
    }
    return {
      latest: null,
      history: null,
      isOfflineBundle: false,
      error: err instanceof Error ? err.message : "数据文件加载失败",
    };
  }
}

function validatePayload(latest, history) {
  if (!latest || typeof latest !== "object" || !latest.meta) {
    throw new Error("latest.json 结构无效");
  }
  if (!history || typeof history !== "object" || !Array.isArray(history.records)) {
    throw new Error("history.json 结构无效");
  }
}
