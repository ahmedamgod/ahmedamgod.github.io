// Network-first for the game files (newest when online), cache fallback offline.
const CACHE = "safety-hero-v2";
const SHELL = ["./", "index.html", "game.css?v=2", "art.js?v=2", "game.js?v=2", "fonts/cairo-arabic.woff2", "fonts/cairo-latin.woff2", "icon.svg", "icon-192.png"];
self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  e.respondWith(fetch(e.request).then(r => {
    if (r && (r.ok || r.type === "opaque")) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); }
    return r;
  }).catch(() => caches.match(e.request).then(h => h || caches.match("index.html"))));
});
