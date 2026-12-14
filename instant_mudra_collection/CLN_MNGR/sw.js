// Service Worker for Friendly Salary Collection Manager PWA
const CACHE_NAME = 'cln-mngr-pwa-v4';

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  // CRITICAL: NEVER intercept non-GET requests (POST, PUT, DELETE, etc.)
  // Let browser natively handle mutation, authentication, and login calls
  if (event.request.method !== 'GET') {
    return;
  }

  // CRITICAL: NEVER intercept API, auth, document, or upload routes
  const url = new URL(event.request.url);
  if (
    url.pathname.includes('/api/') ||
    url.pathname.startsWith('/api') ||
    url.pathname.includes('/auth/') ||
    url.pathname.startsWith('/auth') ||
    url.pathname.includes('/customer_documents') ||
    url.pathname.includes('/customer_repayments') ||
    url.pathname.includes('/customer_reapyments') ||
    url.pathname.includes('/uploads')
  ) {
    return;
  }

  // Handle SPA Navigation requests (e.g. /?view=loans, /CLNMANAGEMENT/?view=loans)
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response && response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone)).catch(() => {});
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(event.request) || await caches.match('./index.html') || await caches.match('index.html') || await caches.match('./');
          if (cached) {
            return cached;
          }
          return fetch(event.request);
        })
    );
    return;
  }

  // For static GET requests (JS, CSS, images, icons, fonts)
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.ok) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone)).catch(() => {});
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(event.request);
        if (cached) {
          return cached;
        }
        return new Response('', { status: 404, statusText: 'Not Found' });
      })
  );
});
