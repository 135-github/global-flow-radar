/**
 * Global Flow Radar — Lightweight PWA Service Worker (Phase 3 C5)
 * - App shell (HTML/CSS/JS/SVG/manifest): Stale-While-Revalidate
 * - Snapshot data (/data/*.json, /data/bundle.js): Network-First with cache fallback
 *   (ignores cache-busting query string `?t=...` so offline hits match cleanly)
 * - Cross-origin live quote endpoints (Tencent JSONP, Cloudflare Worker): bypassed
 */

const SHELL_CACHE = "gfr-shell-v50-markets-1";
const DATA_CACHE = "gfr-data-v50-markets-1";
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
    if (/\/(latest|analytics|history)\.json$/.test(url.pathname)) return;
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

  // Stale-While-Revalidate for same-origin static app shell
  event.respondWith(
    caches.open(SHELL_CACHE).then(async (cache) => {
      const cached = (await cache.match(cleanKey)) || (req.mode === "navigate" ? await cache.match("./index.html") : null);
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
