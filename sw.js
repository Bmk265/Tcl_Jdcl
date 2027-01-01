/* Thermocables Portal — Service Worker */

const VERSION      = 'v1.0.3';
const SHELL_CACHE  = `tc-shell-${VERSION}`;
const DATA_CACHE   = `tc-data-${VERSION}`;

const SHELL_URLS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './core/core.css',
  './core/core.js',
  './modules/home.css',
  './modules/home.js',
  './modules/jobcards.css',
  './modules/jobcards.js',
  './modules/bom.css',
  './modules/bom.js',
  './modules/drumreq.css',
  './modules/drumreq.js',
  './modules/qccalc.css',
  './modules/qccalc.js',
  './modules/gatepass.css',
  './modules/gatepass.js',
  'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js',
  'https://cdn.jsdelivr.net/npm/jsbarcode@3.11.6/dist/JsBarcode.all.min.js'
];

/* ---------- INSTALL ---------- */
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      await Promise.all(
        SHELL_URLS.map(async (url) => {
          try {
            const res = await fetch(url, { cache: 'reload' });
            if (res.ok || res.type === 'opaque') {
              await cache.put(url, res);
            }
          } catch (err) {
            console.warn('[SW] Precache failed:', url, err.message);
          }
        })
      );
      await self.skipWaiting();
    })()
  );
});

/* ---------- ACTIVATE ---------- */
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter(k => k !== SHELL_CACHE && k !== DATA_CACHE)
          .map(k => caches.delete(k))
      );
      await self.clients.claim();
    })()
  );
});

/* ---------- FETCH ---------- */
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (!url.protocol.startsWith('http')) return;

  if (/\/(data|bom|drums|ref)\.csv$/i.test(url.pathname) || /\.xlsx?$/i.test(url.pathname)) {
    event.respondWith(networkFirst(req, DATA_CACHE));
    return;
  }

  if (req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html')) {
    event.respondWith(networkFirst(req, SHELL_CACHE));
    return;
  }

  if (url.origin === self.location.origin) {
    event.respondWith(staleWhileRevalidate(req, SHELL_CACHE));
    return;
  }

  event.respondWith(cacheFirst(req, SHELL_CACHE));
});

/* ---------- STRATEGIES ---------- */
async function networkFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  const cacheKey = new Request(req.url.split('?')[0], { method: 'GET' });
  try {
    const fresh = await fetch(cacheKey, { cache: 'no-store' });
    if (fresh.ok) await cache.put(cacheKey, fresh.clone());
    return fresh;
  } catch (err) {
    const cached = await cache.match(cacheKey);
    if (cached) return cached;
    return new Response('Offline', { status: 503 });
  }
}

async function staleWhileRevalidate(req, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(req);
  const networkPromise = fetch(req)
    .then(async (res) => {
      if (res.ok || res.type === 'opaque') await cache.put(req, res.clone());
      return res;
    })
    .catch(() => null);
  return cached || networkPromise || new Response('', { status: 504 });
}

async function cacheFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(req);
  if (cached) return cached;
  try {
    const res = await fetch(req);
    if (res.ok || res.type === 'opaque') await cache.put(req, res.clone());
    return res;
  } catch (err) {
    return new Response('', { status: 504 });
  }
}
