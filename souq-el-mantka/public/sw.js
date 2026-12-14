// Souq El Mantka service worker — makes the app installable and loads the
// app shell instantly / offline. It NEVER caches Supabase API calls (other
// origin): orders, prices and stock always come live from the server.
const VERSION = 'souq-v2';
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(['./', './index.html', './icon-192.png', './manifest.webmanifest'])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;   // API, maps, fonts: straight to network
  if (req.mode === 'navigate') {                                              // HTML: network first (always newest version)
    e.respondWith(fetch(req).then((r) => { const copy = r.clone(); caches.open(VERSION).then((c) => c.put('./index.html', copy)); return r; })
      .catch(() => caches.match('./index.html')));
    return;
  }
  // hashed assets / icons: cache first
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => {
    if (r.ok) { const copy = r.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
    return r;
  })));
});

// ---- phone notifications (Web Push): work even when the app is closed ----
self.addEventListener('push', (e) => {
  let m = {};
  try { m = e.data ? e.data.json() : {}; } catch { m = { title: 'سوق المنطقة', body: e.data ? e.data.text() : '' }; }
  const urgent = !!m.urgent;
  e.waitUntil(self.registration.showNotification(m.title || 'سوق المنطقة', {
    body: m.body || '',
    icon: './icon-192.png',
    badge: './icon-192.png',
    tag: m.tag || 'souq',
    renotify: true,                          // ring again for every update of the same order
    requireInteraction: urgent,              // new orders stay on screen until tapped
    vibrate: urgent ? [800, 300, 800, 300, 800, 300, 1500] : [200, 100, 200],
    silent: false,
    dir: 'rtl', lang: 'ar',
    timestamp: Date.now(),
    data: { url: m.url || '#/notifications', type: m.type },
    actions: urgent && m.type === 'new_order' ? [{ action: 'open', title: 'افتح الطلب' }] : [],
  }).then(() => self.clients.matchAll({ type: 'window', includeUncontrolled: true }))
    .then((list) => list.forEach((c) => c.postMessage({ type: 'souq-push', msg: m }))));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const target = new URL((e.notification.data && e.notification.data.url) || '#/notifications', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) {
      if (c.url.startsWith(self.registration.scope) && 'focus' in c) {
        return c.focus().then((w) => (w && 'navigate' in w ? w.navigate(target) : null)).catch(() => self.clients.openWindow(target));
      }
    }
    return self.clients.openWindow(target);
  }));
});

// the browser replaced the subscription: tell an open app to save the new one
self.addEventListener('pushsubscriptionchange', (e) => {
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    .then((list) => list.forEach((c) => c.postMessage({ type: 'souq-push-resubscribe' }))));
});
