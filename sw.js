// ============================================================================
// CONFIGURATION
// Bump CACHE_VERSION whenever you deploy updates to force a cache refresh
// ============================================================================
const CACHE_VERSION = 'v1.0.0';
const STATIC_CACHE = `app-static-${CACHE_VERSION}`;
const DYNAMIC_CACHE = `app-dynamic-${CACHE_VERSION}`;

// Core files to pre-cache during installation
// Adjust paths if your app is hosted in a GitHub Pages subfolder (e.g., '/repo-name/index.html')
const PRECACHE_ASSETS = [
  './',
  './index.html',
  './manifest.json'
];

// External domains to bypass caching completely (e.g., Firebase Realtime DB, APIs)
const BYPASS_DOMAINS = [
  'firebaseio.com',
  'googleapis.com',
  'firestore.googleapis.com',
  'identitytoolkit.googleapis.com',
  'securetoken.googleapis.com'
];

// ============================================================================
// 1. INSTALL EVENT: Pre-cache core app shell
// ============================================================================
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE)
      .then((cache) => {
        console.log('[SW] Pre-caching core assets');
        return cache.addAll(PRECACHE_ASSETS);
      })
      .then(() => self.skipWaiting()) // Activate immediately without waiting for tab close
  );
});

// ============================================================================
// 2. ACTIVATE EVENT: Clean up old caches
// ============================================================================
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames.map((cacheName) => {
            if (cacheName !== STATIC_CACHE && cacheName !== DYNAMIC_CACHE) {
              console.log('[SW] Deleting outdated cache:', cacheName);
              return caches.delete(cacheName);
            }
          })
        );
      })
      .then(() => self.clients.claim()) // Take control of all open clients immediately
  );
});

// ============================================================================
// 3. FETCH EVENT: Smart routing strategies
// ============================================================================
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET requests (POST, PUT, DELETE, etc.) and browser extensions
  if (request.method !== 'GET' || !url.protocol.startsWith('http')) {
    return;
  }

  // Bypass service worker for live database/API calls (let Firebase SDK handle offline sync)
  if (BYPASS_DOMAINS.some((domain) => url.hostname.includes(domain))) {
    return;
  }

  // STRATEGY A: Network-First for HTML / Navigation requests
  // Ensures users always see the latest deployed code when online, falling back to cache offline
  if (request.mode === 'navigate' || request.headers.get('accept')?.includes('text/html')) {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          const responseClone = networkResponse.clone();
          caches.open(STATIC_CACHE).then((cache) => {
            cache.put(request, responseClone);
          });
          return networkResponse;
        })
        .catch(() => {
          return caches.match(request).then((cachedResponse) => {
            return cachedResponse || caches.match('./index.html');
          });
        })
    );
    return;
  }

  // STRATEGY B: Cache-First (with Network Fallback) for static assets (JS, CSS, Images, CDNs)
  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      if (cachedResponse) {
        return cachedResponse;
      }

      return fetch(request)
        .then((networkResponse) => {
          // Only cache valid responses
          if (!networkResponse || networkResponse.status !== 200 || networkResponse.type === 'error') {
            return networkResponse;
          }

          const responseClone = networkResponse.clone();
          caches.open(DYNAMIC_CACHE).then((cache) => {
            cache.put(request, responseClone);
          });

          return networkResponse;
        })
        .catch((err) => {
          console.warn('[SW] Network fetch failed and no cache available for:', request.url);
        });
    })
  );
});

// ============================================================================
// 4. MESSAGE EVENT: Allow the web app to trigger manual updates
// ============================================================================
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
