// Naikkan VERSI setiap kali ada file yang berubah.
const VERSI = '1.2.0'; const CACHE = 'absensi-toko-' + VERSI;
const FILES = ['./', 'index.html', 'style.css', 'manifest.json', 'js/app.js', 'js/core.js', 'js/files.js', 'js/ui.js', 'js/vault.js', 'fonts/jakarta.woff2', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('absensi-toko-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('message', (e) => { if (e.data === 'aktifkan') self.skipWaiting(); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then((c) => c.match(e.request, { ignoreSearch: true })).then((r) => r || (e.request.mode === 'navigate' ? caches.open(CACHE).then((c) => c.match('index.html')).then((i) => i || fetch(e.request)) : fetch(e.request))));
});
