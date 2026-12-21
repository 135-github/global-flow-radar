/**
 * Market data loader with lazy per-symbol 5-year OHLCV support.
 */

const symbolCache = new Map();
let macroCache = null;
let positioningCache = null;
let sentinelCache = null;
let briefsCache = null;
let auditLogCache = null;
let current = null;
const storageKey = "gfr_50_snapshot:" + (globalThis.location?.pathname || "default");

export function clearAnalyticsCache() {
  // The analytics and history belong to the same snapshot and switch together.
}

export function validateBatch(pack) {
  const { latest, history, analytics } = pack || {};
  const id = latest?.batch_id;
  if (!id || history?.batch_id !== id || analytics?.batch_id !== id) return false;
  if (!latest.meta?.sources || !Number.isFinite(Date.parse(latest.meta.generated_at)) ||
      !Array.isArray(latest.cn_etfs) || latest.cn_etfs.length !== 17 ||
      !Array.isArray(latest.global_markets) || !latest.global_markets.length || !Array.isArray(history.records) || !history.records.length || !analytics.temperature_histories) return false;
  if (!history.records.every((r, i, a) => r?.date && (!i || r.date > a[i-1].date))) return false;
  const desk = latest.dashboard;
  if (!desk?.flows || !desk.groups || !desk.periods || !desk.returns ||
      !latest.cn_etfs.every(e => e?.flow_as_of===desk.anchor && [1,5,10,20,60].every(n =>
        Array.isArray(desk.flows[e.id]?.[n]) && desk.flows[e.id][n][0] === (n===1 ? e.net_flow_yi : e[`flow_${n}d_yi`])))) return false;
  if (new Set(latest.cn_etfs.map(e => e?.code)).size !== 17 ||
      new Set(latest.cn_etfs.map(e => e?.flow_as_of)).size !== 1) return false;
  if (latest.cn_etfs.some(e => !e || !Number.isFinite(e.price) || e.price <= 0 ||
    (e.premium_pct != null && e.nav_as_of !== e.as_of))) return false;
  return latest.cn_etfs.every(e => e && e.flow_audit && Number.isInteger(e.valid_sessions) && e.valid_sessions >= 0 && (!e.valid_sessions ? e.net_flow_yi == null : Number.isFinite(e.net_flow_yi)) &&
    [5,10,20,60].every(n => (e.valid_sessions >= n) === Number.isFinite(e[`flow_${n}d_yi`])));
}

function savedPack() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (validateBatch(saved)) return saved;
  } catch (_) { /* storage may be disabled */ }
  return null;
}

function accept(pack, error = null) {
  if (current?.latest.batch_id !== pack.latest.batch_id) {
    symbolCache.clear();
    macroCache = null;
    positioningCache = null;
    sentinelCache = null;
  }
  current = pack;
  if (!error) {
    try { localStorage.setItem(storageKey, JSON.stringify(pack)); } catch (_) { /* use memory */ }
  }
  return {latest: pack.latest, history: pack.history, isOfflineBundle: Boolean(error), error};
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
  const stamp = Date.now();
  const previous = current || savedPack();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    let responses;
    try {
      responses = await Promise.all(["latest", "history", "analytics"].map(async name => {
        const response = await fetch(`./data/${name}.json?t=${stamp}`, {cache:"no-store", signal:controller.signal});
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json();
      }));
    } finally { clearTimeout(timer); }
    const [latest, history, analytics] = responses;
    const next = {latest, history, analytics};
    if (!validateBatch(next)) throw new Error("批次不一致或数据不完整");
    if (previous && Date.parse(latest.meta.generated_at) < Date.parse(previous.latest.meta.generated_at)) {
      throw new Error("新快照早于上一次记录");
    }
    return accept(next);
  } catch (err) {
    const reason = err?.message || "数据请求失败";
    if (previous) return accept(previous, reason);
    const bundle = await loadOfflineBundleFallback();
    if (validateBatch(bundle)) return accept(bundle, reason);
    return {latest:null, history:null, isOfflineBundle:false, error:reason};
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
    if (data && data.batch_id === current?.latest.batch_id && Array.isArray(data.bars) && data.bars.length) {
      symbolCache.set(safeId, data);
      return data;
    }
  } catch (_) {}
  return null;
}

export async function loadAnalyticsData() { return current?.analytics || null; }

export async function loadMacroData() {
  const expectedBatch = current?.latest?.batch_id;
  if (macroCache && (!expectedBatch || macroCache.batch_id === expectedBatch)) {
    return macroCache;
  }
  try {
    const res = await fetch(`./data/macro.json?t=${Date.now()}`, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      if (data && (!expectedBatch || data.batch_id === expectedBatch) && data.series && Array.isArray(data.sources)) {
        macroCache = data;
        return data;
      }
    }
  } catch (_) {}
  const offline = globalThis.window?.__GLOBAL_FLOW_DATA__?.macro || current?.macro || null;
  if (offline && (!expectedBatch || offline.batch_id === expectedBatch)) {
    macroCache = offline;
    return offline;
  }
  return null;
}

export async function loadPositioningData() {
  const expectedBatch = current?.latest?.batch_id;
  if (positioningCache && (!expectedBatch || positioningCache.batch_id === expectedBatch)) {
    return positioningCache;
  }
  try {
    const res = await fetch(`./data/positioning.json?t=${Date.now()}`, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      if (data && (!expectedBatch || data.batch_id === expectedBatch) && data.cot && data.regimes) {
        positioningCache = data;
        return data;
      }
    }
  } catch (_) {}
  const offline = globalThis.window?.__GLOBAL_FLOW_DATA__?.positioning || current?.positioning || null;
  if (offline && (!expectedBatch || offline.batch_id === expectedBatch)) {
    positioningCache = offline;
    return offline;
  }
  return null;
}

export async function loadSentinelData() {
  const expectedBatch = current?.latest?.batch_id;
  if (sentinelCache && (!expectedBatch || sentinelCache.batch_id === expectedBatch)) {
    return sentinelCache;
  }
  try {
    const res = await fetch(`./data/sentinel.json?t=${Date.now()}`, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      if (data && (!expectedBatch || data.batch_id === expectedBatch) && Array.isArray(data.results)) {
        sentinelCache = data;
        return data;
      }
    }
  } catch (_) {}
  const offline = globalThis.window?.__GLOBAL_FLOW_DATA__?.sentinel || current?.sentinel || null;
  if (offline && (!expectedBatch || offline.batch_id === expectedBatch)) {
    sentinelCache = offline;
    return offline;
  }
  return null;
}

export async function loadBriefsIndex() {
  if (briefsCache) return briefsCache;
  try {
    const res = await fetch(`./briefs/index.json?t=${Date.now()}`, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      if (data && Array.isArray(data.items)) {
        briefsCache = data;
        return data;
      }
    }
  } catch (_) {}
  const offline = globalThis.window?.__GLOBAL_FLOW_DATA__?.briefs || null;
  if (offline && Array.isArray(offline.items)) {
    briefsCache = offline;
    return offline;
  }
  return { schema_version: 1, count: 0, items: [] };
}

export async function loadAuditLog() {
  if (auditLogCache) return auditLogCache;
  try {
    const res = await fetch(`./data/audit_log.json?t=${Date.now()}`, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      if (data && data.sla && Array.isArray(data.runs)) {
        auditLogCache = data;
        return data;
      }
    }
  } catch (_) {}
  const offline = globalThis.window?.__GLOBAL_FLOW_DATA__?.audit_log || null;
  if (offline && offline.sla) {
    auditLogCache = offline;
    return offline;
  }
  return null;
}
