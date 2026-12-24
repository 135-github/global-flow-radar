/**
 * Global Flow Radar — Hardened Cloudflare Worker Proxy (v3.0)
 *
 * Security, Quota & Resilience Hardening:
 *   - D1: Strict Origin/Referer enforcement on /api/quotes & /api/intraday
 *   - D2: Per-IP sliding-window rate limiter (120 req / 60s)
 *   - D3: In-isolate short TTL memory cache + in-flight request coalescing + 5s upstream timeout
 *   - V18.0 (v3.0): Weak ETag + If-None-Match 304 Not Modified bandwidth saver + per-host upstream circuit breaker
 */

const ALLOWED_ORIGINS = [
  "https://135-github.github.io",
  "http://localhost",
  "http://127.0.0.1",
];

const SYMBOL_RE = /^[A-Za-z0-9._^=-]{1,16}$/;
const ALLOWED_INTERVALS = new Set(["1m", "2m", "5m", "15m", "30m", "60m", "1h"]);
const ALLOWED_RANGES = new Set(["1d", "5d", "1mo", "3mo", "6mo"]);
const MAX_BATCH_SYMBOLS = 20;
const UPSTREAM_TIMEOUT_MS = 5000;

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQ = 120;
const RATE_MAX_KEYS = 2000;
const MEM_CACHE_MAX_KEYS = 200;

const UPSTREAM_HOSTS = [
  "https://query1.finance.yahoo.com",
  "https://query2.finance.yahoo.com",
];

// Isolate-scoped state (effective even on *.workers.dev where caches.default is a no-op)
const rateMap = new Map();     // ip -> number[] timestamps
const memCache = new Map();    // cacheKey -> { expiresAt, body, status, etag }
const inFlight = new Map();    // cacheKey -> Promise<{ body, status, ttl, etag }>
const hostBreaker = new Map(); // host -> { fails, openUntil }

function computeWeakEtag(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `W/"${(h >>> 0).toString(16)}-${str.length}"`;
}

function matchesAllowedOrigin(origin) {
  if (!origin) return false;
  for (const prefix of ALLOWED_ORIGINS) {
    if (origin === prefix || origin.startsWith(`${prefix}:`)) return true;
  }
  return false;
}

function resolveAuthorizedOrigin(request, env, url, allowEmpty = false) {
  // Optional bearer/query token for trusted automated checks
  const expectedToken = env?.API_TOKEN ? String(env.API_TOKEN).trim() : "";
  if (expectedToken) {
    const provided = request.headers.get("X-Api-Key") || url.searchParams.get("token") || "";
    if (provided && provided === expectedToken) {
      const origin = request.headers.get("Origin") || "";
      return matchesAllowedOrigin(origin) ? origin : "*";
    }
  }

  const origin = request.headers.get("Origin") || "";
  if (origin) {
    return matchesAllowedOrigin(origin) ? origin : null;
  }

  // Fallback to Referer origin when browser omits Origin on same-site GET
  const referer = request.headers.get("Referer") || "";
  if (referer) {
    try {
      const refOrigin = new URL(referer).origin;
      if (matchesAllowedOrigin(refOrigin)) return refOrigin;
      return null;
    } catch (_) {
      return null;
    }
  }

  return allowEmpty ? "*" : null;
}

function checkRateLimit(request) {
  const ip = request.headers.get("CF-Connecting-IP") || request.headers.get("X-Forwarded-For") || "unknown";
  const now = Date.now();
  const cutoff = now - RATE_WINDOW_MS;

  if (rateMap.size > RATE_MAX_KEYS) {
    for (const [k, arr] of rateMap.entries()) {
      const kept = arr.filter((t) => t > cutoff);
      if (kept.length) rateMap.set(k, kept);
      else rateMap.delete(k);
    }
  }

  const prev = rateMap.get(ip) || [];
  const recent = prev.filter((t) => t > cutoff);
  if (recent.length >= RATE_MAX_REQ) {
    const retryAfterSec = Math.max(1, Math.ceil((recent[0] + RATE_WINDOW_MS - now) / 1000));
    rateMap.set(ip, recent);
    return { allowed: false, retryAfterSec };
  }
  recent.push(now);
  rateMap.set(ip, recent);
  return { allowed: true, retryAfterSec: 0 };
}

function makeHeaders(corsOrigin, cacheSec = 0, extra = {}) {
  const h = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
    ...extra,
  });
  if (corsOrigin) {
    h.set("Access-Control-Allow-Origin", corsOrigin);
    h.set("Access-Control-Allow-Methods", "GET, OPTIONS");
    h.set("Access-Control-Allow-Headers", "Content-Type, X-Api-Key, If-None-Match");
    h.set("Access-Control-Expose-Headers", "ETag, X-Cache");
    h.set("Vary", "Origin");
  }
  if (cacheSec > 0) {
    h.set("Cache-Control", `public, max-age=${cacheSec}, s-maxage=${cacheSec}`);
  } else {
    h.set("Cache-Control", "no-store");
  }
  return h;
}

function jsonResp(payload, status, corsOrigin, cacheSec = 0, extra = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: makeHeaders(corsOrigin, cacheSec, extra),
  });
}

function formatEpochInTz(epochSec, tz) {
  if (!Number.isFinite(epochSec)) return null;
  try {
    const fmt = new Intl.DateTimeFormat("sv-SE", {
      timeZone: tz || "Asia/Shanghai",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
    return fmt.format(new Date(epochSec * 1000)).replace("T", " ");
  } catch (_) {
    return new Date(epochSec * 1000).toISOString().slice(0, 19).replace("T", " ");
  }
}

const EM_KLT_MAP = { "1m": 1, "5m": 5, "15m": 15, "30m": 30, "60m": 60, "1h": 60 };

async function fetchEastmoneyIntraday(symbol, interval) {
  const klt = EM_KLT_MAP[interval];
  if (!klt) throw new Error("unsupported EM interval");
  const isSS = symbol.endsWith(".SS");
  const isSZ = symbol.endsWith(".SZ");
  if (!isSS && !isSZ) throw new Error("not A-share");
  const code = symbol.slice(0, -3);
  const secid = `${isSS ? "1" : "0"}.${code}`;
  const url = `https://push2his.eastmoney.com/api/qt/stock/kline/get?secid=${encodeURIComponent(secid)}&klt=${klt}&fqt=1&end=20500101&lmt=1000&fields1=f1,f2,f3,f4,f5,f6&fields2=f51,f52,f53,f54,f55,f56`;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const resp = await fetch(url, {
      signal: ctrl.signal,
      headers: { "User-Agent": "Mozilla/5.0", Referer: "https://quote.eastmoney.com/" },
    });
    if (!resp.ok) throw new Error(`EM HTTP ${resp.status}`);
    const data = (await resp.json())?.data;
    const klines = data?.klines;
    if (!Array.isArray(klines) || !klines.length) throw new Error("EM empty klines");

    // Note: Eastmoney f51..f56 order is date, OPEN, CLOSE, HIGH, LOW, VOLUME (in hands = 100 shares)
    const bars = [];
    for (const line of klines) {
      const p = String(line).split(",");
      if (p.length < 6) continue;
      const o = Number(p[1]);
      const c = Number(p[2]);
      const h = Number(p[3]);
      const l = Number(p[4]);
      const vHands = Number(p[5]) || 0;
      if (!Number.isFinite(c) || c <= 0) continue;
      bars.push([p[0].slice(0, 16), o, h, l, c, Math.round(vHands * 100)]);
    }
    if (!bars.length) throw new Error("EM no valid bars");
    const last = bars[bars.length - 1];
    return {
      ok: true,
      symbol,
      interval,
      range: `${bars.length}bars`,
      price: last[4],
      prevClose: Number.isFinite(Number(data?.preKPrice)) ? Number(data.preKPrice) : null,
      currency: "CNY",
      timezone: "Asia/Shanghai",
      quoteTime: `${last[0]}:00`,
      source: "东方财富分时含真实成交量 (CF中转)",
      bars,
    };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchYahooChart(symbol, interval, range) {
  const enc = encodeURIComponent(symbol);
  const path = `/v8/finance/chart/${enc}?interval=${interval}&range=${range}&includePrePost=false`;

  let lastErr = "upstream failed";
  const now = Date.now();
  const candidates = UPSTREAM_HOSTS.filter((h) => (hostBreaker.get(h)?.openUntil || 0) <= now);
  const hostsToTry = candidates.length ? candidates : UPSTREAM_HOSTS;
  for (const host of hostsToTry) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), UPSTREAM_TIMEOUT_MS);
    try {
      const resp = await fetch(`${host}${path}`, {
        signal: ctrl.signal,
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
          Accept: "application/json",
        },
        cf: { cacheTtl: interval === "1m" ? 8 : 15, cacheEverything: true },
      });
      if (!resp.ok) {
        const st = hostBreaker.get(host) || { fails: 0, openUntil: 0 };
        st.fails += 1;
        if (st.fails >= 3) st.openUntil = Date.now() + 30_000;
        hostBreaker.set(host, st);
        lastErr = `HTTP ${resp.status}`;
        continue;
      }
      hostBreaker.delete(host);
      const data = await resp.json();
      const result = data?.chart?.result?.[0];
      if (result && result.meta) return result;
      lastErr = data?.chart?.error?.description || "empty chart result";
    } catch (err) {
      lastErr = err?.name === "AbortError" ? "upstream timeout" : (err?.message || String(err));
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error(lastErr);
}

function parseQuoteFromChart(symbol, result) {
  const meta = result.meta || {};
  const tz = meta.exchangeTimezoneName || "UTC";
  const price = Number(meta.regularMarketPrice);
  const prevClose = Number(meta.chartPreviousClose ?? meta.previousClose);
  if (!Number.isFinite(price) || price <= 0) return null;

  const q = result.indicators?.quote?.[0] || {};
  const highs = (q.high || []).filter((v) => typeof v === "number" && Number.isFinite(v));
  const lows = (q.low || []).filter((v) => typeof v === "number" && Number.isFinite(v));
  const opens = (q.open || []).filter((v) => typeof v === "number" && Number.isFinite(v));
  const vols = (q.volume || []).filter((v) => typeof v === "number" && Number.isFinite(v));

  const high = Number.isFinite(Number(meta.regularMarketDayHigh)) && Number(meta.regularMarketDayHigh) > 0
    ? Number(meta.regularMarketDayHigh)
    : highs.length ? Math.max(...highs) : null;
  const low = Number.isFinite(Number(meta.regularMarketDayLow)) && Number(meta.regularMarketDayLow) > 0
    ? Number(meta.regularMarketDayLow)
    : lows.length ? Math.min(...lows) : null;
  const open = opens.length ? opens[0] : null;
  const volume = Number.isFinite(Number(meta.regularMarketVolume))
    ? Number(meta.regularMarketVolume)
    : vols.reduce((a, b) => a + b, 0);

  const changePct = Number.isFinite(prevClose) && prevClose > 0
    ? Number((((price - prevClose) / prevClose) * 100).toFixed(2))
    : null;

  return {
    symbol,
    price,
    prevClose: Number.isFinite(prevClose) && prevClose > 0 ? prevClose : null,
    open,
    high,
    low,
    volume: Number.isFinite(volume) ? volume : null,
    changePct,
    currency: meta.currency || null,
    timezone: tz,
    quoteTime: formatEpochInTz(Number(meta.regularMarketTime), tz),
    source: "Yahoo Finance (CF中转)",
  };
}

function parseIntradayBars(symbol, interval, range, result) {
  const meta = result.meta || {};
  const tz = meta.exchangeTimezoneName || "Asia/Shanghai";
  const ts = result.timestamp || [];
  const q = result.indicators?.quote?.[0] || {};
  const opens = q.open || [];
  const highs = q.high || [];
  const lows = q.low || [];
  const closes = q.close || [];
  const vols = q.volume || [];

  const priceRef = Number(meta.regularMarketPrice) || 100;
  const dec = priceRef < 20 ? 3 : 2;
  const round = (v) => Number(Number(v).toFixed(dec));

  const bars = [];
  for (let i = 0; i < ts.length; i++) {
    const c = closes[i];
    if (typeof c !== "number" || !Number.isFinite(c)) continue;
    const o = typeof opens[i] === "number" && Number.isFinite(opens[i]) ? opens[i] : c;
    const h = typeof highs[i] === "number" && Number.isFinite(highs[i]) ? highs[i] : Math.max(o, c);
    const l = typeof lows[i] === "number" && Number.isFinite(lows[i]) ? lows[i] : Math.min(o, c);
    const v = typeof vols[i] === "number" && Number.isFinite(vols[i]) ? Math.round(vols[i]) : 0;
    const label = formatEpochInTz(Number(ts[i]), tz);
    if (!label) continue;
    bars.push([label.slice(0, 16), round(o), round(h), round(l), round(c), v]);
  }

  return {
    ok: true,
    symbol,
    interval,
    range,
    price: Number.isFinite(Number(meta.regularMarketPrice)) ? Number(meta.regularMarketPrice) : null,
    prevClose: Number.isFinite(Number(meta.chartPreviousClose ?? meta.previousClose))
      ? Number(meta.chartPreviousClose ?? meta.previousClose)
      : null,
    currency: meta.currency || null,
    timezone: tz,
    quoteTime: formatEpochInTz(Number(meta.regularMarketTime), tz),
    source: "Yahoo Finance 分时 (CF中转)",
    bars,
  };
}

function getMemCached(key) {
  const hit = memCache.get(key);
  if (!hit) return null;
  if (Date.now() >= hit.expiresAt) {
    memCache.delete(key);
    return null;
  }
  return hit;
}

function setMemCached(key, body, status, ttlSec) {
  if (ttlSec <= 0) return;
  if (memCache.size >= MEM_CACHE_MAX_KEYS) {
    const firstKey = memCache.keys().next().value;
    if (firstKey !== undefined) memCache.delete(firstKey);
  }
  memCache.set(key, { body, status, etag: computeWeakEtag(body), expiresAt: Date.now() + ttlSec * 1000 });
}

async function cachedCoalesced(key, computeFn, corsOrigin, ctx, ifNoneMatch = "") {
  const mHit = getMemCached(key);
  if (mHit) {
    if (ifNoneMatch && mHit.etag && ifNoneMatch.trim() === mHit.etag) {
      return new Response(null, { status: 304, headers: makeHeaders(corsOrigin, 5, { ETag: mHit.etag, "X-Cache": "MEM-304" }) });
    }
    return new Response(mHit.body, { status: mHit.status, headers: makeHeaders(corsOrigin, 5, { ETag: mHit.etag, "X-Cache": "MEM-HIT" }) });
  }

  const edgeCache = typeof caches !== "undefined" ? caches.default : null;
  const edgeReq = edgeCache ? new Request(key, { method: "GET" }) : null;
  if (edgeCache && edgeReq) {
    try {
      const eHit = await edgeCache.match(edgeReq);
      if (eHit) {
        const resp = new Response(eHit.body, eHit);
        if (corsOrigin) resp.headers.set("Access-Control-Allow-Origin", corsOrigin);
        resp.headers.set("X-Cache", "EDGE-HIT");
        return resp;
      }
    } catch (_) {}
  }

  let promise = inFlight.get(key);
  let coalesced = true;
  if (!promise) {
    coalesced = false;
    promise = computeFn().finally(() => inFlight.delete(key));
    inFlight.set(key, promise);
  }

  const { payload, status, ttl } = await promise;
  const body = JSON.stringify(payload);
  const etag = computeWeakEtag(body);
  if (status === 200 && ttl > 0 && !coalesced) {
    setMemCached(key, body, status, ttl);
    if (edgeCache && edgeReq) {
      try {
        ctx.waitUntil(edgeCache.put(edgeReq, new Response(body, { status, headers: makeHeaders(null, ttl, { ETag: etag }) })));
      } catch (_) {}
    }
  }
  if (status === 200 && ifNoneMatch && ifNoneMatch.trim() === etag) {
    return new Response(null, { status: 304, headers: makeHeaders(corsOrigin, ttl, { ETag: etag, "X-Cache": "304" }) });
  }
  return new Response(body, {
    status,
    headers: makeHeaders(corsOrigin, ttl, { ETag: etag, "X-Cache": coalesced ? "COALESCED" : "MISS" }),
  });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const isHealth = url.pathname === "/" || url.pathname === "/api/health";

    if (request.method === "OPTIONS") {
      const cors = resolveAuthorizedOrigin(request, env, url, false);
      if (!cors) return new Response("Forbidden Origin", { status: 403 });
      return new Response(null, { status: 204, headers: makeHeaders(cors, 0) });
    }

    if (request.method !== "GET") {
      return jsonResp({ ok: false, error: "Method Not Allowed" }, 405, null);
    }

    // D1: Only /api/health allows empty Origin; data endpoints require authorized Origin/Referer or API_TOKEN
    const corsOrigin = resolveAuthorizedOrigin(request, env, url, isHealth);
    if (corsOrigin === null) {
      return jsonResp(
        { ok: false, error: "Origin Not Allowed (data endpoints require authorized Origin/Referer)" },
        403,
        null
      );
    }

    // D2: Per-IP rate limiting
    const rl = checkRateLimit(request);
    if (!rl.allowed) {
      return jsonResp(
        { ok: false, error: "Rate limit exceeded" },
        429,
        corsOrigin,
        0,
        { "Retry-After": String(rl.retryAfterSec) }
      );
    }

    if (isHealth) {
      return jsonResp(
        {
          ok: true,
          service: "global-flow-proxy",
          version: "3.0.0",
          hardened: true,
          features: ["origin-lock", "rate-limit", "coalesce-cache", "etag-304", "circuit-breaker", "em-a-share-volume"],
          endpoints: ["/api/health", "/api/quotes?symbols=...", "/api/intraday?symbol=...&interval=1m&range=1d"],
          ts: new Date().toISOString(),
        },
        200,
        corsOrigin,
        0
      );
    }

    // Strip any ?token= from cache key
    const cleanUrl = new URL(url.toString());
    cleanUrl.searchParams.delete("token");

    if (url.pathname === "/api/quotes") {
      const raw = (url.searchParams.get("symbols") || "").trim();
      if (!raw) return jsonResp({ ok: false, error: "Missing symbols parameter" }, 400, corsOrigin);

      const list = Array.from(
        new Set(
          raw
            .split(",")
            .map((s) => s.trim())
            .filter((s) => SYMBOL_RE.test(s))
        )
      ).slice(0, MAX_BATCH_SYMBOLS);
      if (!list.length) return jsonResp({ ok: false, error: "No valid symbols" }, 400, corsOrigin);

      // Canonical sorted cache key so reordered symbol lists share cache
      cleanUrl.searchParams.set("symbols", [...list].sort().join(","));
      const inm = request.headers.get("If-None-Match") || "";
      return cachedCoalesced(
        cleanUrl.toString(),
        async () => {
          const settled = await Promise.allSettled(
            list.map(async (sym) => {
              const chart = await fetchYahooChart(sym, "5m", "1d");
              return [sym, parseQuoteFromChart(sym, chart)];
            })
          );
          const quotes = {};
          const failed = [];
          for (let i = 0; i < settled.length; i++) {
            const res = settled[i];
            if (res.status === "fulfilled" && res.value[1]) quotes[res.value[0]] = res.value[1];
            else failed.push(list[i]);
          }
          const count = Object.keys(quotes).length;
          return {
            status: 200,
            ttl: count > 0 ? 8 : 0,
            payload: { ok: true, ts: new Date().toISOString(), count, failed, quotes },
          };
        },
        corsOrigin,
        ctx,
        inm
      );
    }

    if (url.pathname === "/api/intraday") {
      const symbol = (url.searchParams.get("symbol") || "").trim();
      const interval = (url.searchParams.get("interval") || "1m").trim();
      const range = (url.searchParams.get("range") || (interval === "1m" ? "1d" : "5d")).trim();

      if (!SYMBOL_RE.test(symbol)) return jsonResp({ ok: false, error: "Invalid symbol" }, 400, corsOrigin);
      if (!ALLOWED_INTERVALS.has(interval)) return jsonResp({ ok: false, error: "Invalid interval" }, 400, corsOrigin);
      if (!ALLOWED_RANGES.has(range)) return jsonResp({ ok: false, error: "Invalid range" }, 400, corsOrigin);

      cleanUrl.searchParams.set("symbol", symbol);
      cleanUrl.searchParams.set("interval", interval);
      cleanUrl.searchParams.set("range", range);
      const inm = request.headers.get("If-None-Match") || "";

      return cachedCoalesced(
        cleanUrl.toString(),
        async () => {
          const isAShare = symbol.endsWith(".SS") || symbol.endsWith(".SZ");
          const preferEm = isAShare && EM_KLT_MAP[interval] && !(range === "6mo" && (interval === "60m" || interval === "1h"));
          if (preferEm) {
            try {
              const payload = await fetchEastmoneyIntraday(symbol, interval);
              const ttl = interval === "1m" ? 10 : 20;
              return { status: 200, ttl, payload };
            } catch (_) {
              // Fall through to Yahoo Finance
            }
          }
          try {
            const chart = await fetchYahooChart(symbol, interval, range);
            const payload = parseIntradayBars(symbol, interval, range, chart);
            const ttl = payload.bars.length > 0 ? (interval === "1m" ? 10 : 20) : 0;
            return { status: 200, ttl, payload };
          } catch (err) {
            if (isAShare && EM_KLT_MAP[interval]) {
              try {
                const payload = await fetchEastmoneyIntraday(symbol, interval);
                return { status: 200, ttl: 20, payload };
              } catch (_) {}
            }
            return { status: 502, ttl: 0, payload: { ok: false, symbol, error: err?.message || "Upstream fetch failed" } };
          }
        },
        corsOrigin,
        ctx,
        inm
      );
    }

    return jsonResp({ ok: false, error: "Not Found" }, 404, corsOrigin);
  },
};
