// Offline support. scripts/build.js rewrites the VERSION line whenever any site file changes,
// which makes the browser install this worker again and fetch a fresh copy of everything.
const VERSION = 'e76f0311fd';
const CACHE = 'greek-' + VERSION;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const list = await (await fetch('precache.json', { cache: 'no-store' })).json();
    const cache = await caches.open(CACHE);
    const files = ['./', 'precache.json'].concat(list.files);
    // Fetch each file fresh; one missing file must not block the rest.
    await Promise.all(files.map(async (f) => {
      try {
        const res = await fetch(f, { cache: 'no-store' });
        if (res.ok) await cache.put(f, res);
      } catch (e) { /* stays uncached; fetched from the network when needed */ }
    }));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('greek-') && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => { if (event.data === 'skipWaiting') self.skipWaiting(); });

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res.ok) cache.put(req, res.clone());
      return res;
    } catch (e) {
      if (req.mode === 'navigate') { const shell = await cache.match('./'); if (shell) return shell; }
      throw e;
    }
  })());
});
