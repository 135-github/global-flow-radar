/**
 * Global Flow Radar V11.0 — Unified Batch-Sealed Data Loader
 * Features:
 *  - Atomic batch_id consistency guard across latest / history / analytics / auxiliary datasets
 *  - In-flight Promise deduplication (concurrent callers share 1 network request)
 *  - Cross-batch stale-response rejection & offline bundle fallback
 */

const cache = new Map();
const inflight = new Map();
let current = null;
const storageKey = "gfr_50_snapshot:" + (globalThis.location?.pathname || "default");
const persistent = new Set(["decision", "trust", "wealth", "daily_stock", "discovery", "macro", "positioning", "institutions", "sentinel"]);
const stamped = new Set(["decision", "trust", "wealth"]);

export function clearAnalyticsCache() {
  // Auxiliary caches are atomically invalidated when batch_id changes in accept().
}

export function validateBatch(pack) {
  const { latest, history, analytics } = pack || {};
  const id = latest?.batch_id;
  if (!id || history?.batch_id !== id || analytics?.batch_id !== id) return false;
  if (
    !latest.meta?.sources ||
    !Number.isFinite(Date.parse(latest.meta.generated_at)) ||
    !Array.isArray(latest.cn_etfs) ||
    latest.cn_etfs.length !== 17 ||
    !Array.isArray(latest.global_markets) ||
    !latest.global_markets.length ||
    !Array.isArray(history.records) ||
    !history.records.length ||
    !analytics.temperature_histories
  ) {
    return false;
  }
  if (!history.records.every((r, i, a) => r?.date && (!i || r.date > a[i - 1].date))) return false;
  const desk = latest.dashboard;
  if (
    !desk?.flows ||
    !desk.groups ||
    !desk.periods ||
    !desk.returns ||
    !latest.cn_etfs.every(
      (e) =>
        e?.flow_as_of === desk.anchor &&
        [1, 5, 10, 20, 60].every(
          (n) => Array.isArray(desk.flows[e.id]?.[n]) && desk.flows[e.id][n][0] === (n === 1 ? e.net_flow_yi : e[`flow_${n}d_yi`])
        )
    )
  ) {
    return false;
  }
  if (new Set(latest.cn_etfs.map((e) => e?.code)).size !== 17 || new Set(latest.cn_etfs.map((e) => e?.flow_as_of)).size !== 1) {
    return false;
  }
  if (latest.cn_etfs.some((e) => !e || !Number.isFinite(e.price) || e.price <= 0 || (e.premium_pct != null && e.nav_as_of !== e.as_of))) {
    return false;
  }
  return latest.cn_etfs.every(
    (e) =>
      e &&
      e.flow_audit &&
      Number.isInteger(e.valid_sessions) &&
      e.valid_sessions >= 0 &&
      (!e.valid_sessions ? e.net_flow_yi == null : Number.isFinite(e.net_flow_yi)) &&
      [5, 10, 20, 60].every((n) => (e.valid_sessions >= n) === Number.isFinite(e[`flow_${n}d_yi`]))
  );
}

function savedPack() {
  try {
    const saved = JSON.parse(globalThis.window?.__GFR_PREFETCH__?.saved ?? localStorage.getItem(storageKey));
    if (validateBatch(saved)) return saved;
  } catch (_) {}
  return null;
}

function accept(pack, error = null) {
  const changed = current?.latest.batch_id !== pack.latest.batch_id ||
    current?.latest.meta.generated_at !== pack.latest.meta.generated_at;
  if (changed) {
    cache.clear();
    inflight.clear();
  }
  current = pack;
  if (changed && !error) {
    try { localStorage.setItem(storageKey, JSON.stringify(pack)); } catch (_) {}
  }
  return { latest: pack.latest, history: pack.history, analytics: pack.analytics, isOfflineBundle: Boolean(error), error };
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

export function loadCachedMarketData() {
  const saved = current || savedPack();
  if (!saved) return null;
  current = saved;
  return {
    latest: saved.latest,
    history: saved.history,
    analytics: saved.analytics,
    isOfflineBundle: false,
    isCachedWarmStart: true,
    error: null,
  };
}

export async function loadMarketData(canApply) {
  const stamp = Date.now();
  const previous = current || savedPack();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    let responses;
    try {
      const prefetched = globalThis.window?.__GFR_PREFETCH__;
      const fetchJSON = async (name) => {
        const response = await fetch(`./data/${name}.json?t=${stamp}`, {cache:"no-store",signal:controller.signal});
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json();
      };
      if (Array.isArray(prefetched?.promises) && [1,3].includes(prefetched.promises.length) && Date.now() - prefetched.stamp < 15000) {
        delete globalThis.window.__GFR_PREFETCH__;
        controller.signal.addEventListener("abort", () => prefetched.controller?.abort(), { once: true });
        responses = await Promise.race([
          Promise.all(prefetched.promises),
          new Promise((_, rej) => {
            controller.signal.addEventListener("abort", () => rej(new Error("快照请求超时")), { once: true });
          }),
        ]);
      } else {
        prefetched?.controller?.abort();
        if (prefetched) delete globalThis.window.__GFR_PREFETCH__;
        responses = await Promise.all(["latest","history","analytics"].map(fetchJSON));
      }
      if (responses.length === 1) {
        const latest = responses[0];
        if (previous && previous.latest.batch_id === latest?.batch_id &&
            previous.latest.meta.generated_at === latest?.meta?.generated_at) {
          responses.push(previous.history, previous.analytics);
        } else {
          responses.push(...await Promise.all(["history","analytics"].map(fetchJSON)));
        }
      }
    } catch (error) {
      controller.abort();
      throw error;
    } finally {
      clearTimeout(timer);
    }
    const [latest, history, analytics] = responses;
    const next = { latest, history, analytics };
    if (!validateBatch(next)) throw new Error("批次不一致或数据不完整");
    const last = current || previous;
    if (last && Date.parse(latest.meta.generated_at) < Date.parse(last.latest.meta.generated_at)) {
      throw new Error("新快照早于上一次记录");
    }
    if(canApply&&!canApply(latest.batch_id))return null;
    return accept(next);
  } catch (err) {
    if(canApply&&!canApply())return null;
    const reason = err?.message || "数据请求失败";
    if (current || previous) return accept(current || previous, reason);
    const bundle = await loadOfflineBundleFallback();
    if (current) return accept(current);
    if (validateBatch(bundle)) return accept(bundle, reason);
    return { latest: null, history: null, isOfflineBundle: false, error: reason };
  }
}

function loadResource({ key, url, batchBound = true, validate, offlineKey, fallback = null }) {
  const startBatch = current?.latest?.batch_id || null;
  const stamp = current?.latest?.meta?.generated_at;
  const cacheKey = batchBound && startBatch ? `${startBatch}:${stamp}:${key}` : key;
  const superseded = () => batchBound && startBatch && (current?.latest?.batch_id !== startBatch ||
    current?.latest?.meta?.generated_at !== stamp);
  if (cache.has(cacheKey)) return Promise.resolve(cache.get(cacheKey));
  if (inflight.has(cacheKey)) return inflight.get(cacheKey);

  const checkValid = (data) => {
    if (!data) return false;
    if (batchBound && startBatch && data.batch_id !== startBatch) return false;
    if (startBatch && stamped.has(key) && data.generated_at !== stamp) return false;
    return validate ? Boolean(validate(data)) : true;
  };

  // One bounded copy per public chapter. Never reuse it across batches or deployments
  // with a different base path. Account data and personal settings are separate.
  const diskKey = startBatch && persistent.has(key) ? storageKey + ":" + key : null;
  const remember = (data) => {
    cache.set(cacheKey, data);
    if (diskKey) {
      try { localStorage.setItem(diskKey, JSON.stringify(data)); } catch (_) {}
    }
    return data;
  };
  if (diskKey) {
    try {
      const saved = JSON.parse(localStorage.getItem(diskKey));
      if (checkValid(saved)) {
        cache.set(cacheKey, saved);
        return Promise.resolve(saved);
      }
    } catch (_) {}
  }

  const task = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      // Consume the speculative response once. A warm start can still be on the
      // previous batch, so never accept it without the standard resource guards.
      const prefetch = key === "sym:000001" ? "__GFR_TREND__" :
        (globalThis.window?.__GFR_CHAPTER__?.key === key ? "__GFR_CHAPTER__" : null);
      if (prefetch && globalThis.window?.[prefetch]) {
        const {stamp, request} = window[prefetch];
        delete window[prefetch];
        if (startBatch && Date.now() - stamp < 15000) {
          const data = await Promise.race([request, new Promise(resolve =>
            controller.signal.addEventListener("abort", () => resolve(null), {once:true}))]);
          if (superseded()) return fallback;
          if (checkValid(data)) return remember(data);
        }
      }
      const res = await fetch(`${url}?t=${Date.now()}`, { cache: "no-store", signal: controller.signal });
      if (res.ok) {
        const data = await res.json();
        if (superseded()) return fallback;
        if (checkValid(data)) return remember(data);
      }
    } catch (_) {
      // A matching offline copy can still be useful.
    } finally {
      clearTimeout(timer);
    }
    if (superseded()) return fallback;
    if (offlineKey) {
      const offline = globalThis.window?.__GLOBAL_FLOW_DATA__?.[offlineKey] || current?.[offlineKey] || null;
      if (checkValid(offline)) return remember(offline);
    }
    return fallback;
  })().finally(() => {
    if (inflight.get(cacheKey) === task) inflight.delete(cacheKey);
  });

  inflight.set(cacheKey, task);
  return task;
}

export function loadSymbolHistory(symbolId) {
  const safeId = String(symbolId || "");
  if (!/^[A-Za-z0-9_-]+$/.test(safeId)) return Promise.resolve(null);
  return loadResource({
    key: `sym:${safeId}`,
    url: `./data/history/${safeId}.json`,
    batchBound: true,
    validate: (d) => (!d.symbol || d.symbol === safeId) && Array.isArray(d.bars) && d.bars.length > 0,
  });
}

export async function loadAnalyticsData() { return current?.analytics || null; }

export function loadMacroData() {
  return loadResource({
    key: "macro",
    url: "./data/macro.json",
    batchBound: true,
    offlineKey: "macro",
    validate: (d) => Boolean(d.series && Array.isArray(d.sources)),
  });
}

export function loadPositioningData() {
  return loadResource({
    key: "positioning",
    url: "./data/positioning.json",
    batchBound: true,
    offlineKey: "positioning",
    validate: (d) => Boolean(d.cot && d.regimes),
  });
}

export function loadSentinelData() {
  return loadResource({
    key: "sentinel",
    url: "./data/sentinel.json",
    batchBound: true,
    offlineKey: "sentinel",
    validate: (d) => Array.isArray(d.results),
  });
}

export function loadBriefsIndex() {
  return loadResource({
    key: "briefs",
    url: "./briefs/index.json",
    batchBound: false,
    offlineKey: "briefs",
    validate: (d) => Array.isArray(d.items),
    fallback: { schema_version: 1, count: 0, items: [] },
  });
}

export function loadAuditLog() {
  return loadResource({
    key: "audit_log",
    url: "./data/audit_log.json",
    batchBound: false,
    offlineKey: "audit_log",
    validate: (d) => Boolean(d.sla && Array.isArray(d.runs)),
  });
}

export function loadInstitutionsData() {
  return loadResource({
    key: "institutions",
    url: "./data/institutions.json",
    batchBound: true,
    offlineKey: "institutions",
    validate: (d) => Array.isArray(d.managers),
  });
}

export function loadLongHistory(symbolId) {
  const safeId = String(symbolId || "");
  if (!/^[A-Za-z0-9_-]+$/.test(safeId)) return Promise.resolve(null);
  return loadResource({
    key: `long:${safeId}`,
    url: `./data/history_long/${safeId}.col.json`,
    batchBound: false,
    validate: (d) => (!d.id || d.id === safeId) && Boolean(d.d0 && Array.isArray(d.c) && d.c.length > 0),
  });
}

export function loadPolicyCompassData() {
  return loadResource({
    key: "policy_compass",
    url: "./data/policy_compass.json",
    batchBound: false,
    offlineKey: "policy_compass",
    validate: (d) => Array.isArray(d.tracks) && Array.isArray(d.policy_events),
  });
}

export function loadDiscovery() {
  return loadResource({
    key:"discovery",url:"./data/discovery.json",offlineKey:"discovery",
    validate:d=>d.schema===1 && d.markets && d.funds && d.positions && Array.isArray(d.watch) && Array.isArray(d.errors),
  });
}

export function loadDiscoveryDaily() {
  return loadResource({
    key:"discovery_daily",url:"./data/discovery_daily.json",offlineKey:"discovery_daily",
    validate:d=>d.schema===1 && d.daily && typeof d.daily==="object" && !Array.isArray(d.daily),
  });
}

export function loadDailyStock() {
  return loadResource({
    key: "daily_stock", url: "./data/daily_stock.json", offlineKey: "daily_stock",
    validate: d => d.schema === 1 && Array.isArray(d.issues),
  });
}

export function loadTrust() {
  return loadResource({
    key: "trust", url: "./data/trust.json", offlineKey: "trust",
    validate: d => d.schema === 1 && Array.isArray(d.rows) && d.coverage && d.gaps && d.actions,
  });
}

export function loadWealth() {
  return loadResource({
    key: "wealth", url: "./data/wealth.json", offlineKey: "wealth",
    validate: d => d.schema === 1 && d.sources && d.trials?.length === 6 && Array.isArray(d.scenarios),
  });
}

export function loadDecision() {
  return loadResource({
    key:"decision",url:"./data/decision.json",offlineKey:"decision",
    validate:d=>d.schema===1 && d.features && d.matches && [1,3,6].every(h=>Array.isArray(d.matches[h])) &&
      d.prices && d.names && d.signals?.flow && d.signals?.companies && d.alerts?.length===10 &&
      Array.isArray(d.history) && Array.isArray(d.metrics) && (!d.anchor || Array.isArray(d.features[d.anchor])),
  });
}
