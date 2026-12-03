/* Thermocables Portal — Service Worker */

// Bumped version so browsers & installed PWAs immediately install the update
const VERSION      = 'v1.0.3-xmas';
const SHELL_CACHE  = `tc-shell-${VERSION}`;
const DATA_CACHE   = `tc-data-${VERSION}`;

const SHELL_URLS = [
  './',
  './index.html',
  './manifest.json',
  'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/PapaParse/5.4.1/papaparse.min.js',
  'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@500;600;700&display=swap'
];

/* ---------- INSTALL ---------- */
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      await Promise.all(
        SHELL_URLS.map(url =>
          cache.add(new Request(url, { cache: 'reload' }))
            .catch(err => console.warn('[SW] Precache failed:', url, err.message))
        )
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

  // 1. Never intercept Firebase Realtime Database / Auth / Google APIs
  if (
    url.hostname.includes('firebasedatabase.app') ||
    url.hostname.includes('firebaseio.com') ||
    url.hostname.includes('googleapis.com')
  ) {
    return;
  }

  // 2. Network-First for CSV / Excel data files (ref.csv, bom.csv, drums.csv, D.Xlsx)
  if (/\.(csv|xlsx)$/i.test(url.pathname)) {
    event.respondWith(networkFirst(req, DATA_CACHE, false));
    return;
  }

  // 3. Network-First for HTML / page navigation so index.html is always latest when online
  const isHtmlRequest =
    req.mode === 'navigate' ||
    url.pathname.endsWith('/') ||
    url.pathname.endsWith('index.html') ||
    (req.headers.get('accept') || '').includes('text/html');

  if (isHtmlRequest) {
    event.respondWith(networkFirst(req, SHELL_CACHE, true));
    return;
  }

  // 4. Stale-While-Revalidate for same-origin assets
  if (url.origin === self.location.origin) {
    event.respondWith(staleWhileRevalidate(req, SHELL_CACHE));
    return;
  }

  // 5. Cache-First for external CDN libraries & fonts
  event.respondWith(cacheFirst(req, SHELL_CACHE));
});

/* ---------- STRATEGIES ---------- */
async function networkFirst(req, cacheName, isHtml = false) {
  const cache = await caches.open(cacheName);
  const cleanUrl = req.url.split('?')[0];
  const cacheKey = new Request(cleanUrl, { method: 'GET' });

  try {
    const fresh = await fetch(cacheKey, { cache: 'no-store' });
    if (fresh.ok) {
      await cache.put(cacheKey, fresh.clone());
      if (isHtml) {
        await cache.put('./index.html', fresh.clone());
      }
    }
    return fresh;
  } catch (err) {
    const cached = await cache.match(cacheKey);
    if (cached) return cached;
    if (isHtml) {
      const fallbackHtml = await cache.match('./index.html') || await cache.match('./');
      if (fallbackHtml) return fallbackHtml;
    }
    return new Response('Offline', { status: 503 });
  }
}

async function staleWhileRevalidate(req, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(req);
  const networkPromise = fetch(req)
    .then(async res => {
      if (res.ok) await cache.put(req, res.clone());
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
    if (res.ok) await cache.put(req, res.clone());
    return res;
  } catch (err) {
    return new Response('', { status: 504 });
  }
}
