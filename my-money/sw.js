// Offline cache for the app shell. Bump VERSION when you deploy changes.
const VERSION = 'mymoney-v32';
const ASSETS = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'favicon-32.png', 'fonts/fraunces.woff2', 'fonts/instrument-sans.woff2', 'fonts/plex-mono-500.woff2'];
const OURS = k => k.startsWith('mymoney-') || k.startsWith('daybook-');
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => OURS(k) && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
// Network first, cached copy when offline.
// Only this site's own files: never GitHub (sync must always see the live copy) or anything else.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request)));
});
