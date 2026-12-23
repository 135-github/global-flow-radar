/**
 * Global Flow Radar — Lightweight PWA Service Worker (V17.0.0)
 * - App shell (HTML/JS/CSS): Network-First with cache fallback so HTML and ES modules stay version-matched across releases
 * - Other static assets (SVG/manifest/icons): Stale-While-Revalidate
 * - Snapshot data (/data/*.json, /data/bundle.js): Network-First with cache fallback
 *   (ignores cache-busting query string `?t=...` so offline hits match cleanly)
 * - Cross-origin live quote endpoints (Tencent JSONP, Cloudflare Worker): bypassed
 */

const SHELL_CACHE = "gfr-shell-v170-sovereign-1";
const DATA_CACHE = "gfr-data-v170-sovereign-1";
const KEEP_CACHES = new Set([SHELL_CACHE, DATA_CACHE]);

const PRECACHE_URLS = [
  "./",
  "./index.html",
  "./styles.css",
  "./manifest.json",
  "./favicon.svg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS))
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

  // Network-First for HTML navigation and core JS/CSS so upgrades never mix old HTML with new modules
  const isNav = req.mode === "navigate" || url.pathname === "/" || url.pathname.endsWith("/") || url.pathname.endsWith(".html");
  const isCoreShell = isNav || url.pathname.endsWith(".js") || url.pathname.endsWith(".css");
  if (isCoreShell) {
    event.respondWith(
      caches.open(SHELL_CACHE).then(async (cache) => {
        try {
          const fresh = await fetch(req);
          if (fresh && fresh.ok && fresh.type === "basic") {
            cache.put(cleanKey, fresh.clone()).catch(() => {});
          }
          return fresh;
        } catch (_) {
          const cached = (await cache.match(cleanKey)) || (isNav ? await cache.match("./index.html") : null);
          return cached || Response.error();
        }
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
