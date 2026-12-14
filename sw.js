const CACHE_NAME = 'novelai-v1';
const ASSETS = [
  '/', '/index.html', '/css/style.css', '/js/app.js', '/js/api.js',
  '/js/storage.js', '/js/writer.js', '/js/export.js',
  '/js/supabase-client.js', '/js/sync.js', '/manifest.json'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(ASSETS)));
});

self.addEventListener('fetch', (e) => {
  e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request)));
});
