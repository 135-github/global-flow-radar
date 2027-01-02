/**
 * Global Flow Radar — Lightweight PWA Service Worker (V30.1.0)
 * - App shell (HTML/JS/CSS): Network-First with cache fallback so HTML and ES modules stay version-matched across releases
 * - Other static assets (SVG/manifest/icons): Stale-While-Revalidate
 * - Snapshot data (/data/*.json, /data/bundle.js): Network-First with cache fallback
 *   (ignores cache-busting query string `?t=...` so offline hits match cleanly)
 * - Cross-origin live quote endpoints (Tencent JSONP, Cloudflare Worker): bypassed
 */

// build.mjs stamps the shell cache and asset URLs from the deployed HTML.
const SHELL_CACHE = "gfr-shell-652a2675c3d3";
const DATA_CACHE = "gfr-data-v203-professional-3";
const KEEP_CACHES = new Set([SHELL_CACHE, DATA_CACHE]);
const SHELL_NET_TIMEOUT_MS = 2500;

const PRECACHE_URLS = [
  "./",
  "./index.html",
  "./assets/app.css?v=8af21c55e21d",
  "./assets/main-DUeR9mDR.js",
  "./assets/chunks/opening-BU0Lesbd.js",
  "./assets/chunks/sectionFinder-B1AGduSu.js",
  "./manifest.json",
  "./favicon.svg",
  "./art/display-core.woff2",
  "./art/valley.webp",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS.map(path => new Request(path, {cache:"reload"}))))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => /^gfr-(shell|data)-/.test(k) && !KEEP_CACHES.has(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  let url;
  try {
    url = new URL(req.url);
  } catch (_) {
    return;
  }

  // Never intercept cross-origin live quote APIs or non-HTTP schemes
  if (url.origin !== self.location.origin || !url.protocol.startsWith("http")) return;

  const cleanKey = new Request(url.origin + url.pathname);
  const isDataAsset = url.pathname.includes("/data/") && (url.pathname.endsWith(".json") || url.pathname.endsWith("/bundle.js"));

  if (isDataAsset) {
    // Summary files must be checked together by data.js. Per-file fallbacks
    // would disguise an offline refresh as a new network snapshot.
    if (/\/(latest|analytics|history|macro|positioning|institutions|sentinel)\.json$/.test(url.pathname)) return;
    event.respondWith(
      fetch(req)
        .then((resp) => {
          if (resp && resp.ok) {
            const copy = resp.clone();
            caches.open(DATA_CACHE).then((cache) => cache.put(cleanKey, copy)).catch(() => {});
          }
          return resp;
        })
        .catch(() =>
          caches.open(DATA_CACHE).then((cache) => cache.match(cleanKey)).then((hit) => hit || Response.error())
        )
    );
    return;
  }

  // Timeout-bounded Network-First for HTML navigation and core JS/CSS:
  // Fast networks always get fresh version-matched assets; slow/stalled connections fall back to cache within 2.5s
  const isNav = req.mode === "navigate" || url.pathname === "/" || url.pathname.endsWith("/") || url.pathname.endsWith(".html");
  const isCoreShell = isNav || url.pathname.endsWith(".js") || url.pathname.endsWith(".css");
  if (isCoreShell) {
    event.respondWith(
      caches.open(SHELL_CACHE).then(async (cache) => {
        const key = !isNav && url.searchParams.has("v") ? req : cleanKey;
        const cached = (await cache.match(key)) || (isNav ? await cache.match("./index.html") : null);
        // Rollup gives each immutable module a unique filename. Reuse it on slow
        // connections without waiting on a separate timeout for every import.
        if (cached && /\/assets\/(?:chunks\/)?[\w-]+-[\w-]{8}\.js$/.test(url.pathname)) return cached;
        const networkPromise = fetch(req, {cache: isNav || !url.pathname.includes("/assets/") ? "no-cache" : "default"})
          .then((fresh) => {
            if (fresh && fresh.ok && fresh.type === "basic") {
              cache.put(key, fresh.clone()).catch(() => {});
            }
            return fresh?.ok ? fresh : (cached || fresh);
          })
          .catch(() => null);

        if (!cached || typeof setTimeout !== "function") {
          const fresh = await networkPromise;
          return fresh || cached || Response.error();
        }

        let timerId = null;
        const timeoutFallback = new Promise((resolve) => {
          timerId = setTimeout(() => resolve("__TIMEOUT__"), SHELL_NET_TIMEOUT_MS);
        });
        const winner = await Promise.race([networkPromise, timeoutFallback]);
        if (timerId != null && typeof clearTimeout === "function") clearTimeout(timerId);
        if (winner && winner !== "__TIMEOUT__") return winner;
        if (winner === "__TIMEOUT__" && typeof event.waitUntil === "function") {
          event.waitUntil(networkPromise);
        }
        return cached;
      })
    );
    return;
  }

  // Stale-While-Revalidate for remaining same-origin static assets (icons, manifest, SVG)
  event.respondWith(
    caches.open(SHELL_CACHE).then(async (cache) => {
      const cached = await cache.match(cleanKey);
      const networkPromise = fetch(req)
        .then((resp) => {
          if (resp && resp.ok && resp.type === "basic") {
            cache.put(cleanKey, resp.clone()).catch(() => {});
          }
          return resp;
        })
        .catch(() => null);

      if (cached) {
        event.waitUntil(networkPromise);
        return cached;
      }
      const fresh = await networkPromise;
      return fresh || Response.error();
    })
  );
});
