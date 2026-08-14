/**
 * Service Worker for PrompTesseract.
 *
 * Strategy:
 *   - /api/* → Network only (never cache dynamic responses)
 *   - /_next/static, /static, /icon*.svg, /manifest.webmanifest →
 *     cache-first with background revalidate (static assets only)
 *   - HTML pages (everything else) → Network only, NO caching.
 *     Caching HTML broke Phase B theme persistence: the SW served a
 *     stale HTML without the inline theme init script, so localStorage
 *     choices never took effect on first paint. Pages are cheap to
 *     fetch from Vercel's edge; the offline tradeoff isn't worth the
 *     stale-HTML pain.
 *
 * If we ever need offline page support, ship it via a separate
 * offline.html + navigateFallback rather than caching every GET.
 */

const STATIC_CACHE = 'promp-tesseract-static-v3';

const PRECACHE_URLS = [
  '/manifest.webmanifest',
  '/icon-192.svg',
  '/icon-512.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => cache.addAll(PRECACHE_URLS).catch(() => undefined)),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  // Purge every legacy cache name from previous SW versions.
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== STATIC_CACHE).map((k) => caches.delete(k))),
    ),
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // 1. API: never cache, never intercept. Go straight to network.
  if (url.pathname.startsWith('/api/')) return;

  // 2. Static assets: cache-first.
  if (
    url.pathname.startsWith('/_next/static') ||
    url.pathname.startsWith('/static') ||
    url.pathname.endsWith('.svg') ||
    url.pathname.endsWith('.webmanifest') ||
    url.pathname.endsWith('.woff2')
  ) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(STATIC_CACHE).then((c) => c.put(req, copy));
          }
          return res;
        });
      }),
    );
    return;
  }

  // 3. HTML pages: pass through to network. No caching, no fallback.
  // The browser will serve its own bfcache if offline.
});
