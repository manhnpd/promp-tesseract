/**
 * Service Worker for Prompt Optimizer.
 * Strategy:
 *   - /api/* → Network first (don't cache dynamic responses)
 *   - /static, _next/static → Cache first
 *   - Other GETs → Network first, fallback to cache
 *   - 404/500 → Try cache
 */

const CACHE_NAME = 'prompt-optimizer-v1';
const STATIC_CACHE = 'static-v1';

const PRECACHE_URLS = [
  '/',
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
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME && k !== STATIC_CACHE).map((k) => caches.delete(k))),
    ),
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Don't cache API calls
  if (url.pathname.startsWith('/api/')) {
    return; // fall through to network only
  }

  // Static assets: cache first
  if (url.pathname.startsWith('/_next/static') || url.pathname.startsWith('/static')) {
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

  // Pages: network first, fallback cache
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok && url.origin === self.location.origin) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() =>
        caches.match(req).then((cached) => cached || caches.match('/').then((home) => home)),
      ),
  );
});
