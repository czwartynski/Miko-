const CACHE = 'miko-__VERSION__', FILES = __FILES__;
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('miko-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const { request: r } = e;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return; // pogoda, AI itd. zawsze z sieci
  if (r.mode === 'navigate') e.respondWith(fetch(r).catch(() => caches.match('./')));
  else e.respondWith(caches.match(r).then(hit => hit ?? fetch(r)));
});
