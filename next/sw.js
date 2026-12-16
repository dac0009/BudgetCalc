// Works offline: the page comes from the network when it can, and from this cache when it can't.
const VERSION = 'cashout-next-1';
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(['./', 'index.html', 'style.css', 'money.js', 'app.js', 'sync.js', 'manifest.webmanifest', 'icon-192.png'])).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('cashout-next-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(VERSION).then(cache => cache.put(e.request, c)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
