/* Service Worker لنيرسي: بيحفظ ملفات التطبيق علشان يشتغل من غير إنترنت.
   الطريقة: الشبكة الأول (علشان أحدث نسخة)، ولو مفيش نت ناخد من الكاش.
   لما تعدّل أي ملف: زوّد رقم CACHE وكمان ?v= في index.html. */
const CACHE = 'nursy-v1';
const SHELL = ['./', 'index.html', 'styles.css?v=1', 'app.js?v=1', 'manifest.json', 'icon.svg', 'icon-192.png', 'icon-512.png',
  'fonts/cairo-arabic.woff2', 'fonts/cairo-latin.woff2', '../shared/web/about.js'];

self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting())
));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('nursy-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then(r => {
    if (r && (r.ok || r.type === 'opaque')) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: false }).then(h => h || caches.match(e.request, { ignoreSearch: true })).then(h => h || (e.request.mode === 'navigate' ? caches.match('index.html') : undefined))));
});
