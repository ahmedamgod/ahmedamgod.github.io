/* Service Worker لفهّمني: بيحفظ ملفات التطبيق علشان يفتح من غير إنترنت (كتابة الشرح والصوت محتاجين نت).
   الشبكة الأول، ولو مفيش نت ناخد من الكاش. لما تعدّل أي ملف: زوّد رقم CACHE وكمان ?v= في index.html. */
const CACHE = 'fahhemny-v71';
const SHELL = ['./', 'index.html', 'styles.css?v=23', 'app.js?v=70', 'fixvideo.js?v=1', 'pdf-lib.min.js?v=1', 'manifest.json', 'icon.svg', 'icon-192.png', 'icon-512.png',
  'fonts/cairo-arabic.woff2', 'fonts/cairo-latin.woff2', '../shared/web/about.js'];

self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting())
));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('fahhemny-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // Gemini وغيره: من غير كاش
  // ملفات عليها رقم نسخة (?v=) أو الخطوط/الأيقونات مبتتغيرش: من الكاش على طول من غير نت
  if (/[?&]v=\d/.test(u.search) || /\/fonts\/|\.png$|icon\.svg$/.test(u.pathname)) {
    e.respondWith(caches.match(e.request).then(h => h || fetch(e.request).then(r => { if (r && r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; })));
    return;
  }
  e.respondWith(fetch(e.request).then(r => {
    if (r && r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); return r; }
    // 404 وقت تحديث الموقع → النسخة المحفوظة بدل شاشة فاضية
    return caches.match(e.request).then(h => h || caches.match(e.request, { ignoreSearch: true })).then(h => h || r);
  }).catch(() => caches.match(e.request).then(h => h || caches.match(e.request, { ignoreSearch: true })).then(h => h || (e.request.mode === 'navigate' ? caches.match('index.html') : undefined))));
});
