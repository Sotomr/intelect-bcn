/* Vivere et Cogitare BCN: keep the app shell available offline; data always comes fresh when online. */
const CACHE = 'intelect-v43';
const SHELL = ['./', 'index.html', 'web/', 'programa-v25.css', 'mobil.css', 'web.css', 'cortina.js', 'taste.js', 'programa-v25.js', 'places.js', 'icon-192.png', 'manifest.webmanifest'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request).then(r => r || caches.match(url.pathname.includes('/web/') ? 'web/' : 'index.html'))));
});
