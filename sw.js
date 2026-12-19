// Offline support: app files are refreshed from the network when possible,
// the big face-tracking files are cached once.
const V = 'fizz-v1';
const CORE = ['./', 'index.html', 'style.css', 'app.js', 'fx.js', 'lenses.js', 'editor.js', 'memories.js', 'share.js', 'manifest.webmanifest', 'icons/icon-180.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const url = new URL(r.url);
  const heavy = url.pathname.includes('/vendor/') || url.hostname.includes('fonts.g');
  if (heavy) {
    e.respondWith(caches.match(r).then((hit) => hit || fetch(r).then((res) => { if (res.ok || res.type === 'opaque') { const cp = res.clone(); caches.open(V).then((c) => c.put(r, cp)); } return res; })));
  } else if (url.origin === location.origin) {
    e.respondWith(fetch(r).then((res) => { if (res.ok) { const cp = res.clone(); caches.open(V).then((c) => c.put(r, cp)); } return res; }).catch(() => caches.match(r, { ignoreSearch: true })));
  }
});
