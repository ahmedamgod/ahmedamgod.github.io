// Network-first for the app files, cache fallback offline. lib/ (text reader, 9 MB, never changes in place) = cache-first.
const CACHE = "waraqa-v2", LIB = "waraqa-lib-1";
const SHELL = ["./", "index.html", "style.css", "app.js", "scan.js", "scan-worker.js", "icon.svg", "icon-192.png", "manifest.webmanifest",
  "fonts/cairo-arabic.woff2", "fonts/cairo-latin.woff2", "../shared/web/about.js"];
self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("waraqa-") && k !== CACHE && k !== LIB).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url), lib = u.pathname.includes("/waraqa/lib/");
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  const net = () => fetch(e.request, { cache: "no-cache" }).then(r => {
    if (r && r.ok) { const c = r.clone(); caches.open(lib ? LIB : CACHE).then(x => x.put(e.request, c)); }
    return r;
  });
  e.respondWith(lib ? caches.match(e.request).then(h => h || net())
    : net().catch(() => caches.match(e.request, { ignoreSearch: true }).then(h => h || (e.request.mode === "navigate" ? caches.match("index.html") : Response.error()))));
});
