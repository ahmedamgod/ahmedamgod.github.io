// Network-first for the game's own files, cache fallback offline. Ads (other origins) are never cached.
const CACHE = "haram-v1";
const SHELL = ["./", "index.html", "style.css?v=1", "ads.js?v=1", "game.js?v=1", "fonts/cairo-arabic.woff2", "fonts/cairo-latin.woff2", "icon.svg", "icon-192.png", "manifest.webmanifest"];
self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r && r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); }
    return r;
  }).catch(() => caches.match(e.request).then(h => h || caches.match("index.html"))));
});
