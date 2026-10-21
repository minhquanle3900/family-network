/*
 * Offline support. Built into dist/sw.js by the `serviceWorker` plugin in vite.config.ts, which
 * prepends PRECACHE (every file of the build) and VERSION (changes with the build).
 *
 * - Pages: network first, so a new deploy shows up on the next load; the cached app offline.
 * - Built files (hashed names, never change): cache first.
 * - Other origins (map tiles, sample photos) and the server API are left to the browser: they
 *   need the Internet, and API answers must never come from a cache.
 * A new version waits until the page asks it to take over ("Tải lại" in the update notice).
 */
/* global PRECACHE, VERSION */

const CACHE = `gia-pha-${VERSION}`;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith('gia-pha-') && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.includes('/api/')) return;

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => (await caches.match('index.html')) ?? (await caches.match('./')) ?? Response.error()));
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => cached ?? fetch(request).then((response) => {
      if (response.ok) {
        const copy = response.clone();
        void caches.open(CACHE).then((cache) => cache.put(request, copy));
      }
      return response;
    })),
  );
});
