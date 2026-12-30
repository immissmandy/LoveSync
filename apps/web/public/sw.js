/* LoveSync Service Worker — caches ONLY static app shell assets.
 * NEVER caches /api/*, /socket.io/*, or private uploaded attachments! */

const CACHE_NAME = 'lovesync-shell-v2';
const SHELL_ASSETS = [
  '/',
  '/index.html',
  '/offline.html',
  '/manifest.webmanifest',
  '/theme-init.js',
  '/icon.svg',
  '/icon-192.png',
  '/icon-512.png',
  '/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll(SHELL_ASSETS).catch(() => undefined),
    ),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('lovesync-shell-') && k !== CACHE_NAME)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Strictly bypass private API endpoints, uploads, and WebSockets
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/socket.io/')) {
    return;
  }

  // Navigation requests: network-first, fall back to cached shell / offline page
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).then(async response=>{
        if(response.ok && response.headers.get('content-type')?.includes('text/html')){
          const cache=await caches.open(CACHE_NAME);
          await cache.put('/index.html',response.clone());
        }
        return response;
      }).catch(async () => {
        const cachedIndex = await caches.match('/index.html');
        return cachedIndex || (await caches.match('/offline.html')) || Response.error();
      }),
    );
    return;
  }

  // Immutable hashed assets: cache-first
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(req).then(
        (cached) =>
          cached ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
    return;
  }

  // Other static files: stale-while-revalidate
  event.respondWith(
    caches.match(req).then((cached) => {
      const fetchPromise = fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || fetchPromise;
    }),
  );
});

self.addEventListener('push', event => {
  event.waitUntil(self.registration.showNotification('LoveSync', {
    body: '💌', icon: '/icon-192.png', tag: 'lovesync-chat'
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: 'window' }).then(windows =>
    windows.length ? windows[0].focus() : self.clients.openWindow('/')
  ));
});
