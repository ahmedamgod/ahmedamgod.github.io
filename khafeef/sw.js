// Network-first for the app files, cache fallback offline. The ffmpeg wasm is cached by app.js (cache "khafeef-core").
const CACHE = "khafeef-v7";
const SHELL = ["./", "index.html", "style.css?v=6", "app.js?v=5", "png-worker.js", "lib/pako.min.js", "lib/UPNG.js", "lib/ffmpeg-core.js",
  "lib/ffmpeg/index.js", "lib/ffmpeg/classes.js", "lib/ffmpeg/const.js", "lib/ffmpeg/errors.js", "lib/ffmpeg/types.js", "lib/ffmpeg/utils.js", "lib/ffmpeg/worker.js",
  "fonts/cairo-arabic.woff2", "fonts/cairo-latin.woff2", "icon.svg", "icon-192.png", "manifest.webmanifest"];
self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("khafeef-v") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r && r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(h => h || caches.match("index.html"))));
});
