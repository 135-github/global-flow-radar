/**
 * Global Flow Radar — Scheme B Cloudflare Worker Proxy (v1.0)
 *
 * Endpoints:
 *   GET /api/health
 *   GET /api/quotes?symbols=DX-Y.NYB,CNY=X,HKD=X,BZ=F,GC=F,^TNX,^VIX,GLD,TLT
 *   GET /api/intraday?symbol=510300.SS&interval=1m&range=1d
 *
 * Features:
 *   - Strict CORS whitelist (135-github.github.io + localhost)
 *   - Strict symbol & parameter validation (no SSRF / open proxy)
 *   - Cloudflare Edge Cache (8s quotes / 15s intraday) to protect free 100k/day quota
 *   - Automatic failover between query1 & query2 Yahoo Finance v8 endpoints
 */

const ALLOWED_ORIGINS = [
  "https://135-github.github.io",
  "http://localhost",
  "http://127.0.0.1",
];

const SYMBOL_RE = /^[A-Za-z0-9._^=-]{1,16}$/;
const ALLOWED_INTERVALS = new Set(["1m", "5m", "15m", "30m", "60m"]);
const ALLOWED_RANGES = new Set(["1d", "5d", "1mo"]);
const MAX_BATCH_SYMBOLS = 20;

const UPSTREAM_HOSTS = [
  "https://query1.finance.yahoo.com",
  "https://query2.finance.yahoo.com",
];

function getCorsOrigin(request) {
  const origin = request.headers.get("Origin") || "";
  if (!origin) return "*";
  for (const prefix of ALLOWED_ORIGINS) {
    if (origin === prefix || origin.startsWith(`${prefix}:`)) {
      return origin;
    }
  }
  return null;
}

function makeHeaders(corsOrigin, cacheSec = 0) {
  const h = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
  });
  if (corsOrigin) {
    h.set("Access-Control-Allow-Origin", corsOrigin);
    h.set("Access-Control-Allow-Methods", "GET, OPTIONS");
    h.set("Access-Control-Allow-Headers", "Content-Type");
    h.set("Vary", "Origin");
  }
  if (cacheSec > 0) {
    h.set("Cache-Control", `public, max-age=${cacheSec}, s-maxage=${cacheSec}`);
  } else {
    h.set("Cache-Control", "no-store");
  }
  return h;
}

function jsonResp(payload, status, corsOrigin, cacheSec = 0) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: makeHeaders(corsOrigin, cacheSec),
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

async function fetchYahooChart(symbol, interval, range) {
  const enc = encodeURIComponent(symbol);
  const path = `/v8/finance/chart/${enc}?interval=${interval}&range=${range}&includePrePost=false`;

  let lastErr = "upstream failed";
  for (const host of UPSTREAM_HOSTS) {
    try {
      const resp = await fetch(`${host}${path}`, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
          Accept: "application/json",
        },
        cf: { cacheTtl: interval === "1m" ? 8 : 15, cacheEverything: true },
      });
      if (!resp.ok) {
        lastErr = `HTTP ${resp.status}`;
        continue;
      }
      const data = await resp.json();
      const result = data?.chart?.result?.[0];
      if (result && result.meta) return result;
      lastErr = data?.chart?.error?.description || "empty chart result";
    } catch (err) {
      lastErr = err?.message || String(err);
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

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const corsOrigin = getCorsOrigin(request);

    if (request.method === "OPTIONS") {
      if (!corsOrigin) return new Response("Forbidden Origin", { status: 403 });
      return new Response(null, { status: 204, headers: makeHeaders(corsOrigin, 0) });
    }

    if (request.method !== "GET") {
      return jsonResp({ ok: false, error: "Method Not Allowed" }, 405, corsOrigin);
    }

    if (corsOrigin === null) {
      return jsonResp({ ok: false, error: "Origin Not Allowed" }, 403, null);
    }

    if (url.pathname === "/" || url.pathname === "/api/health") {
      return jsonResp(
        {
          ok: true,
          service: "global-flow-proxy",
          version: "1.0.0",
          endpoints: ["/api/health", "/api/quotes?symbols=...", "/api/intraday?symbol=...&interval=1m&range=1d"],
          ts: new Date().toISOString(),
        },
        200,
        corsOrigin,
        0
      );
    }

    // Check Cloudflare Edge Cache first (safe no-op on workers.dev)
    const cache = typeof caches !== "undefined" ? caches.default : null;
    const cacheKey = new Request(url.toString(), { method: "GET" });
    if (cache) {
      try {
        const cached = await cache.match(cacheKey);
        if (cached) {
          const hit = new Response(cached.body, cached);
          if (corsOrigin) hit.headers.set("Access-Control-Allow-Origin", corsOrigin);
          hit.headers.set("X-Edge-Cache", "HIT");
          return hit;
        }
      } catch (_) {}
    }

    const putCache = (resp) => {
      if (cache) {
        try {
          ctx.waitUntil(cache.put(cacheKey, resp.clone()));
        } catch (_) {}
      }
    };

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
        if (res.status === "fulfilled" && res.value[1]) {
          quotes[res.value[0]] = res.value[1];
        } else {
          failed.push(list[i]);
        }
      }

      const response = jsonResp(
        { ok: true, ts: new Date().toISOString(), count: Object.keys(quotes).length, failed, quotes },
        200,
        corsOrigin,
        8
      );
      if (Object.keys(quotes).length > 0) {
        putCache(response);
      }
      return response;
    }

    if (url.pathname === "/api/intraday") {
      const symbol = (url.searchParams.get("symbol") || "").trim();
      const interval = (url.searchParams.get("interval") || "1m").trim();
      const range = (url.searchParams.get("range") || (interval === "1m" ? "1d" : "5d")).trim();

      if (!SYMBOL_RE.test(symbol)) {
        return jsonResp({ ok: false, error: "Invalid symbol" }, 400, corsOrigin);
      }
      if (!ALLOWED_INTERVALS.has(interval)) {
        return jsonResp({ ok: false, error: "Invalid interval (use 1m/5m/15m/30m/60m)" }, 400, corsOrigin);
      }
      if (!ALLOWED_RANGES.has(range)) {
        return jsonResp({ ok: false, error: "Invalid range (use 1d/5d/1mo)" }, 400, corsOrigin);
      }

      try {
        const chart = await fetchYahooChart(symbol, interval, range);
        const payload = parseIntradayBars(symbol, interval, range, chart);
        const ttl = interval === "1m" ? 10 : 20;
        const response = jsonResp(payload, 200, corsOrigin, ttl);
        if (payload.bars.length > 0) {
          putCache(response);
        }
        return response;
      } catch (err) {
        return jsonResp({ ok: false, symbol, error: err?.message || "Upstream fetch failed" }, 502, corsOrigin, 0);
      }
    }

    return jsonResp({ ok: false, error: "Not Found" }, 404, corsOrigin);
  },
};
