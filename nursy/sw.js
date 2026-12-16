/* Service Worker لنيرسورا: بيحفظ ملفات التطبيق علشان يشتغل من غير إنترنت.
   الطريقة: الشبكة الأول (علشان أحدث نسخة)، ولو مفيش نت ناخد من الكاش.
   لما تعدّل أي ملف: زوّد رقم CACHE وكمان ?v= في index.html. */
const CACHE = 'nursy-v3';
const SHELL = ['./', 'index.html', 'styles.css?v=3', 'app.js?v=3', 'manifest.json', 'icon.svg', 'icon-192.png', 'icon-512.png',
  'fonts/cairo-arabic.woff2', 'fonts/cairo-latin.woff2', '../shared/web/about.js'];

self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting())
));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('nursy-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  // فيديوهات الشرح (ملفات كبيرة من GitHub) والـ Range requests: نسيبها للمتصفح من غير كاش
  if (e.request.headers.has('range') || e.request.destination === 'video' || /\.(mp4|webm)$/i.test(u.pathname)) return;
  if (u.pathname.endsWith('/videos.json')) { e.respondWith(fetch(e.request).catch(() => caches.match(e.request, { ignoreSearch: true }))); return; }
  e.respondWith(fetch(e.request).then(r => {
    if (r && (r.ok || r.type === 'opaque')) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: false }).then(h => h || caches.match(e.request, { ignoreSearch: true })).then(h => h || (e.request.mode === 'navigate' ? caches.match('index.html') : undefined))));
});
