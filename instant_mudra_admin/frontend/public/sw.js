/* ==============================================================================
 * Friendly Salary Master Admin & Operations - Service Worker (PWA)
 * Version: 2.0.3 (Maintenance Removed 2026-11-20)
 * ============================================================================== */

const CACHE_NAME = 'friendlysalary-pwa-v2.0.3';
const DYNAMIC_CACHE = 'friendlysalary-dynamic-v2.0.3';

// Essential App Shell & Static Assets to Pre-cache
const PRECACHE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './favicon.png',
  './apple-touch-icon.png',
  './friendlysalary-logo.png',
  './logo.png',
  './icons/icon-192x192.png',
  './icons/icon-512x512.png',
  './icons/icon-maskable.png',
  './icons/apple-touch-icon.png'
];

// Install Event - Pre-cache App Shell
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(PRECACHE_ASSETS).catch((err) => {
        console.warn('[PWA SW] Pre-cache partial notice:', err);
      });
    }).then(() => self.skipWaiting())
  );
});

// Activate Event - Clean Up Stale Caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME && name !== DYNAMIC_CACHE)
          .map((name) => caches.delete(name))
      );
    }).then(() => self.clients.claim())
  );
});

// Fetch Event - Dynamic Stale-While-Revalidate with Safe Fallback
self.addEventListener('fetch', (event) => {
  const request = event.request;

  // 1. Skip non-GET requests (POST, PUT, DELETE, OPTIONS)
  if (request.method !== 'GET') {
    return;
  }

  const url = new URL(request.url);

  // 1.1 Skip dev server Vite modules and localhost dynamic updates
  if (
    url.hostname === 'localhost' ||
    url.hostname === '127.0.0.1' ||
    url.pathname.includes('/src/') ||
    url.pathname.includes('/@vite/') ||
    url.pathname.includes('/@fs/') ||
    url.pathname.includes('/@id/') ||
    url.search.includes('t=')
  ) {
    return;
  }

  // 2. Do NOT intercept API calls or backend endpoints
  if (
    url.origin !== self.location.origin ||
    url.pathname.includes('/auth') ||
    url.pathname.includes('/customers') ||
    url.pathname.includes('/dashboard') ||
    url.pathname.includes('/loans') ||
    url.pathname.includes('/staff') ||
    url.pathname.includes('/dsa') ||
    url.pathname.includes('/accountant') ||
    url.pathname.includes('/telecaller') ||
    url.pathname.includes('/api') ||
    url.pathname.includes('/audit') ||
    url.pathname.includes('/search') ||
    url.pathname.includes('/system') ||
    url.pathname.includes('/mis-reports') ||
    url.pathname.includes('/exportData') ||
    url.pathname.includes('/applications') ||
    url.pathname.includes('/leads') ||
    url.pathname.includes('/documents')
  ) {
    return;
  }

  // 3. Navigation Requests (HTML Page loads) -> Network-First, fallback to cached index.html
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.status === 200) {
            const responseClone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, responseClone));
          }
          return response;
        })
        .catch(() => {
          return caches.match('./index.html').then((cachedIndex) => {
            return cachedIndex || caches.match('/') || new Response('Offline', { status: 503, statusText: 'Offline' });
          });
        })
    );
    return;
  }

  // 4. Only intercept static asset destinations (scripts, styles, images, fonts)
  const isStaticAsset =
    request.destination === 'script' ||
    request.destination === 'style' ||
    request.destination === 'image' ||
    request.destination === 'font' ||
    /\.(js|css|png|jpg|jpeg|svg|webp|ico|woff2?|json)$/i.test(url.pathname);

  if (!isStaticAsset) {
    return; // Pass through to network normally
  }

  // Static Assets -> Stale-While-Revalidate
  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      if (cachedResponse) {
        fetch(request)
          .then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              const responseClone = networkResponse.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, responseClone));
            }
          })
          .catch(() => { /* silent background update fail */ });
        return cachedResponse;
      }

      return fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, responseClone));
          }
          return networkResponse;
        })
        .catch(() => {
          return new Response('', { status: 408, statusText: 'Request Timeout / Offline' });
        });
    })
  );
});

// Skip Waiting on message
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
