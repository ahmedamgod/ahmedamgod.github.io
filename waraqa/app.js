/* ورقة Waraqa: document scanner (photo → cropped, flattened, cleaned page → PDF). Everything stays on the phone.
 * scan.js (in scan-worker.js) = image maths · IndexedDB "waraqa": docs {id,name,at,up,pages:[id]}, pages {id,orig,quad,rot,filter,k,out,thumb,w,h,check}
 * In the APK window.WaraqaNative gives Google's scanner screen + save/share of real files (see CLAUDE.md). */
"use strict";
const V = "1.1";
const $ = id => document.getElementById(id);
const N = window.WaraqaNative || null;
const FILTERS = [["magic", "واضح"], ["orig", "أصلي"], ["gray", "رمادي"], ["bw", "أبيض وأسود"]];
const FULL = [[0, 0], [1, 0], [1, 1], [0, 1]];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const ic = n => `<svg><use href="#i-${n}"/></svg>`;
const S = Object.assign({ filter: "magic", auto: true, size: "auto", light: false, gscan: false }, JSON.parse(localStorage.getItem("waraqa") || "{}"));
const saveS = () => localStorage.setItem("waraqa", JSON.stringify(S));
const nPages = n => n === 1 ? "صفحة واحدة" : n === 2 ? "صفحتين" : n <= 10 ? n + " صفحات" : n + " صفحة";

// ---------- storage ----------
let dbP;
function db() {
  return dbP || (dbP = new Promise((ok, no) => {
    const r = indexedDB.open("waraqa", 1);
    r.onupgradeneeded = () => { r.result.createObjectStore("docs", { keyPath: "id" }); r.result.createObjectStore("pages", { keyPath: "id" }); };
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  }));
}
async function tx(stores, mode, fn) {
  const d = await db();
  return new Promise((ok, no) => {
    const t = d.transaction(stores, mode); let out;
    const r = fn(...[].concat(stores).map(s => t.objectStore(s)));
    if (r && "onsuccess" in r) r.onsuccess = () => { out = r.result; };
    t.oncomplete = () => ok(out); t.onerror = t.onabort = () => no(t.error);
  });
}
const getDoc = id => tx("docs", "readonly", s => s.get(id));
const getPage = id => tx("pages", "readonly", s => s.get(id));
const putDoc = d => { d.up = Date.now(); return tx("docs", "readwrite", s => s.put(d)); };
const putPage = p => tx("pages", "readwrite", s => s.put(p));
const allDocs = async () => (await tx("docs", "readonly", s => s.getAll())).sort((a, b) => b.up - a.up);
function failed(e) {
  console.error(e);
  toast(e && e.name === "QuotaExceededError" ? "مساحة الموبايل خلصت. امسح مستندات قديمة وجرّب تاني." : "الصورة دي مافتحتش. جرّب صورة تانية.");
}

// ---------- worker + pictures ----------
const jobs = new Map(); let jobN = 0;
const newWorker = () => { const w = new Worker("scan-worker.js?v=" + V); w.onmessage = answer; w.onerror = broke; return w; };
const worker = newWorker(); let live = null; // live = its own worker, so the camera never waits for pages being developed
function answer(e) { const j = jobs.get(e.data.id); jobs.delete(e.data.id); if (j) e.data.error ? j[1](new Error(e.data.error)) : j[0](e.data); }
function broke(e) { for (const j of jobs.values()) j[1](new Error(e.message || "worker")); jobs.clear(); }
function ask(m, buf, w) { return new Promise((ok, no) => { m.id = ++jobN; m.buf = buf; jobs.set(m.id, [ok, no]); (w || worker).postMessage(m, [buf]); }); }

/** Any picture → canvas no bigger than max. */
async function toCanvas(src, max) {
  let im = src, w = src.videoWidth || src.width, h = src.videoHeight || src.height;
  if (src instanceof Blob) {
    try { im = await createImageBitmap(src); }
    catch (_) { im = new Image(); const u = URL.createObjectURL(src); im.src = u; try { await im.decode(); } finally { URL.revokeObjectURL(u); } }
    w = im.width; h = im.height;
  }
  const k = Math.min(1, max / Math.max(w, h)), c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  const g = c.getContext("2d", { willReadFrequently: true });
  g.imageSmoothingQuality = "high"; g.drawImage(im, 0, 0, c.width, c.height);
  if (im !== src && im.close) im.close();
  return c;
}
const pixels = c => c.getContext("2d").getImageData(0, 0, c.width, c.height).data.buffer;
const toBlob = (c, q) => new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error("blob")), "image/jpeg", q));

/** Small size first: it ignores the wood grain and small print. */
async function detect(src) {
  for (const z of [280, 460]) {
    const c = await toCanvas(src, z), r = await ask({ op: "detect", w: c.width, h: c.height }, pixels(c));
    if (r.quad) return r.quad;
  }
  return null;
}
async function develop(c, p, max) {
  const r = await ask({ op: "page", w: c.width, h: c.height, quad: p.quad, rot: p.rot, filter: p.filter, k: p.k / 100, max }, pixels(c));
  const o = document.createElement("canvas"); o.width = r.w; o.height = r.h;
  o.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(r.buf), r.w, r.h), 0, 0);
  return o;
}
/** Makes the finished page and its thumbnail from the original photo. */
async function render(p, c) {
  const o = await develop(c || await toCanvas(p.orig, 3200), p, 2400);
  p.out = await toBlob(o, 0.86); p.w = o.width; p.h = o.height;
  p.thumb = await toBlob(await toCanvas(o, 420), 0.8);
  return p;
}
/** raw page (just the saved photo) → finished page. */
async function finish(id) {
  const p = await getPage(id); if (!p || !p.raw) return p;
  let c;
  try { c = await toCanvas(p.orig, 3200); }
  catch (e) { await dropPage(p); throw e; } // not a picture at all
  const quad = p.ready ? null : await detect(c);
  p.quad = quad || FULL; p.check = !p.ready && !quad;
  p.orig = await toBlob(c, 0.92);
  await render(p, c);
  delete p.raw; delete p.ready;
  if (await getPage(id)) await putPage(p); // unless it was deleted meanwhile
  return p;
}
async function dropPage(p) {
  const d = await getDoc(p.doc); if (d) d.pages = d.pages.filter(x => x !== p.id);
  await tx(["docs", "pages"], "readwrite", (a, b) => { b.delete(p.id); if (d) d.pages.length ? a.put(d) : a.delete(d.id); });
}

// adding photos: the photo itself is saved at once (safe even if the app is closed), cropping and cleaning follow in the background
let saves = Promise.resolve(), queue = Promise.resolve();
const refresh = id => view === "doc" && cur.doc && cur.doc.id === id ? showDoc(id) : view === "home" && $("sheet").hidden ? showHome() : null;
function develop1(id, doc) { return queue = queue.then(() => finish(id)).catch(failed).then(p => { refresh(doc); return p; }); }
/** t = {id} (filled when the document is created), ready = already cropped by Google's scanner. → promise: saved, gives {done: promise of the finished page} */
function add(t, src, ready) {
  const job = saves.then(async () => {
    const p = { id: uid(), raw: true, ready: !!ready, orig: src instanceof Blob ? src : await toBlob(src, 0.93), quad: FULL, rot: 0, filter: ready ? "orig" : S.filter, k: 0 };
    let d = t.id && await getDoc(t.id);
    if (!d) {
      const now = new Date();
      d = { id: uid(), name: "مستند " + now.toLocaleDateString("ar-EG-u-nu-latn", { day: "numeric", month: "long" }) + " " + now.toLocaleTimeString("ar-EG-u-nu-latn", { hour: "numeric", minute: "2-digit" }), at: Date.now(), pages: [] };
      t.id = d.id;
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    }
    p.doc = d.id; d.pages.push(p.id); d.up = Date.now();
    await tx(["docs", "pages"], "readwrite", (a, b) => { b.put(p); a.put(d); });
    return { done: develop1(p.id, d.id) };
  });
  saves = job.catch(failed);
  return job;
}
/** Photos saved but not finished when the app was closed. */
async function resume() {
  for (const d of await allDocs()) for (const id of d.pages) { const p = await getPage(id); if (p && p.raw) develop1(id, d.id); }
}
async function importFiles(files, target, ready) {
  files = [...files]; if (!files.length) return;
  busyToast("بجهّز " + (files.length === 1 ? "الصورة…" : files.length + " صور…"));
  for (const f of files) add(target, f, ready);
  await saves; hideToast();
  if (!target.id) return;
  if (view === "doc") swap("doc", target.id); else go("doc", target.id);
}

// ---------- screens (each one is a history entry, so the phone's back button works) ----------
let view = "home", urls = [], cur = {};
const url = b => { const u = URL.createObjectURL(b); urls.push(u); return u; };
const freeUrls = () => { urls.forEach(u => URL.revokeObjectURL(u)); urls = []; };
function go(v, a) { history.pushState({ v, a }, ""); show(v, a); }
function swap(v, a) { history.replaceState({ v, a }, ""); show(v, a); }
let backWait = null;
const back = () => new Promise(ok => { backWait = ok; history.back(); });
addEventListener("popstate", async e => {
  const s = e.state || { v: "home" }, f = backWait; backWait = null;
  if (!$("sheet").hidden) hideSheet(); else await show(s.v, s.a);
  if (f) f();
});
async function show(v, a) {
  if (view === "cam" && v !== "cam") stopCam();
  view = v;
  for (const x of ["home", "doc", "page", "crop", "cam"]) $(x).hidden = x !== v;
  scrollTo(0, 0);
  const box = $(v); box.inert = v === "doc" || v === "page" || v === "crop"; // no taps until the new page is really loaded
  try { await ({ home: showHome, doc: showDoc, page: showPage, crop: showCrop, cam: showCam }[v])(a); }
  catch (e) { failed(e); }
  box.inert = false;
}
document.querySelectorAll(".back").forEach(b => b.onclick = () => back());

let toastT;
function toast(t) { clearTimeout(toastT); $("toast").textContent = t; $("toast").hidden = false; toastT = setTimeout(hideToast, 3200); }
function busyToast(t) { toast(t); clearTimeout(toastT); }
function hideToast() { $("toast").hidden = true; }

function sheet(html) {
  const c = $("sheet").firstElementChild; c.innerHTML = html;
  if ($("sheet").hidden) { history.pushState({ v: view, a: (history.state || {}).a, sheet: 1 }, ""); $("sheet").hidden = false; }
  return c;
}
function hideSheet() { $("sheet").hidden = true; const f = cur.onSheet; cur.onSheet = null; if (f) f(); }
$("sheet").onclick = e => { if (e.target === $("sheet")) back(); };
addEventListener("keydown", e => { if (e.key === "Escape" && (view !== "home" || !$("sheet").hidden)) back(); });
function menu(title, items) {
  const c = sheet(`<h2>${esc(title)}</h2>` + items.map(([i, t, , bad], n) => `<button class="it ${bad ? "bad" : ""}" data-n="${n}">${ic(i)}${t}</button>`).join(""));
  c.querySelectorAll(".it").forEach(b => b.onclick = async () => { await back(); items[b.dataset.n][2](); });
}
function confirmDel(title, text, yes) {
  const c = sheet(`<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="btns"><button class="btn" id="cNo">سيبه</button><button class="btn del" id="cYes">امسح</button></div>`);
  c.querySelector("#cNo").onclick = () => back();
  c.querySelector("#cYes").onclick = async () => { await back(); yes(); };
}

// ---------- home ----------
async function showHome() {
  const docs = await allDocs(), q = $("q").value.trim().toLowerCase(), list = docs.filter(d => d.name.toLowerCase().includes(q));
  const ths = await Promise.all(list.map(d => d.pages[0] ? getPage(d.pages[0]) : null));
  freeUrls();
  $("empty").hidden = docs.length > 0; $("searchBox").hidden = docs.length < 4 && !q;
  $("docs").innerHTML = list.map((d, i) => `<button class="row" data-id="${d.id}"><span class="th" style="${ths[i] && ths[i].thumb ? `background-image:url(${url(ths[i].thumb)})` : ""}"></span><span><b>${esc(d.name)}</b><small>${nPages(d.pages.length)}، ${new Date(d.up).toLocaleDateString("ar-EG-u-nu-latn", { day: "numeric", month: "short", year: "numeric" })}</small></span></button>`).join("")
    || (docs.length ? `<p class="none">مفيش مستند بالاسم ده</p>` : "");
  $("docs").querySelectorAll(".row").forEach(b => b.onclick = () => go("doc", b.dataset.id));
}
$("q").oninput = showHome;
$("menuBtn").onclick = () => {
  const c = sheet(`<h2>الإعدادات</h2>
    <fieldset class="opts"><legend>شكل الصفحة الجديدة</legend>${FILTERS.map(([f, t]) => `<label><input type="radio" name="sf" value="${f}" ${S.filter === f ? "checked" : ""}>${t}</label>`).join("")}</fieldset>
    ${N ? `<fieldset class="opts"><legend>الكاميرا</legend><label><input type="checkbox" id="sg" ${S.gscan ? "checked" : ""}><span>ماسح جوجل<small>أبطأ: بيوريك كل صورة تراجعها قبل اللي بعدها</small></span></label></fieldset>` : ""}
    <p>المستندات محفوظة على الجهاز ده بس. لو مسحت التطبيق هتتمسح معاه، فاحفظ المهم PDF.</p><div id="ab"></div>`);
  c.querySelectorAll("[name=sf]").forEach(r => r.onchange = () => { S.filter = r.value; saveS(); });
  if (N) c.querySelector("#sg").onchange = e => { S.gscan = e.target.checked; saveS(); };
  if (window.AhmedAbout) c.querySelector("#ab").appendChild(AhmedAbout.card("ورقة", { dark: matchMedia("(prefers-color-scheme:dark)").matches, version: V }));
};

// where new photos go: {id:null} = a new document
let target = {};
function scan(t) {
  target = t;
  if (N && S.gscan) N.scan(); else go("cam");
}
$("scanBtn").onclick = () => scan({});
$("addPage").onclick = () => menu("ضيف صفحة", [["cam", "صوّر", () => scan({ id: cur.doc.id })], ["image", "من الصور", () => { target = { id: cur.doc.id }; $("pick").click(); }]]);
$("pickBtn").onclick = () => { target = {}; $("pick").click(); };
$("pick").onchange = async e => { const f = [...e.target.files]; e.target.value = ""; if (view === "cam") await back(); importFiles(f, target); };

// ---------- one document ----------
async function showDoc(id) {
  if (!cur.doc || cur.doc.id !== id) { $("pages").textContent = ""; $("docName").textContent = ""; }
  const d = await getDoc(id);
  if (!d) { back(); return; }
  const ps = (await Promise.all(d.pages.map(getPage))).filter(Boolean);
  cur.doc = d; cur.pages = ps; freeUrls();
  $("docName").textContent = d.name;
  $("pages").innerHTML = ps.map((p, i) => p.raw ? `<div class="pg"><div class="wait"><div class="spin"></div></div>${i + 1}</div>` : `<button class="pg" data-id="${p.id}"><img src="${url(p.thumb)}" alt="صفحة ${i + 1}">${i + 1}${p.check ? "<em>راجع القص</em>" : ""}</button>`).join("");
  const left = ps.filter(p => p.raw).length;
  $("exportBtn").disabled = !ps.length || left > 0;
  $("exportBtn").lastChild.data = left ? `بيجهّز ${left} من ${ps.length}` : "اعمل PDF";
  $("pages").querySelectorAll("button").forEach(b => b.onclick = () => go("page", b.dataset.id));
}
$("docName").onclick = rename;
function rename() {
  const c = sheet(`<h2>اسم المستند</h2><input class="field" id="nm" maxlength="80" value="${esc(cur.doc.name)}"><div class="btns"><button class="btn main" id="nmOk">احفظ الاسم</button></div>`);
  const i = c.querySelector("#nm"); i.focus(); i.select();
  const ok = async () => { cur.doc.name = i.value.trim() || cur.doc.name; await putDoc(cur.doc); $("docName").textContent = cur.doc.name; back(); };
  c.querySelector("#nmOk").onclick = ok; i.onkeydown = e => { if (e.key === "Enter") ok(); };
}
const whenReady = f => () => cur.pages.some(p => p.raw) ? toast("استنى لما الصفحات تجهز") : f();
$("docMenu").onclick = () => menu(cur.doc.name, [
  ["text", "طلّع النص من كل الصفحات", whenReady(() => ocr(cur.pages))],
  ["image", "شارك الصفحات صور", whenReady(() => sendImages("share"))],
  ["save", "احفظ الصفحات صور", whenReady(() => sendImages("save"))],
  ["crop", "غيّر الاسم", rename],
  ["trash", "امسح المستند", () => confirmDel("تمسح المستند؟", `«${cur.doc.name}» (${nPages(cur.pages.length)}) هيتمسح ومش هيرجع.`, async () => {
    const d = cur.doc;
    await tx(["docs", "pages"], "readwrite", (a, b) => { a.delete(d.id); d.pages.forEach(p => b.delete(p)); });
    await back(); toast("المستند اتمسح");
  }), true]
]);

// ---------- one page ----------
async function showPage(id) {
  if (!cur.page || cur.page.id !== id) $("pageImg").removeAttribute("src");
  const d = cur.doc, p = await getPage(id);
  if (!p || !d) { back(); return; }
  const i = d.pages.indexOf(id);
  cur.page = p; cur.small = null;
  $("pageNo").textContent = `${i + 1} من ${d.pages.length}`;
  document.querySelector(".prev").hidden = i < 1; document.querySelector(".next").hidden = i >= d.pages.length - 1;
  $("tUp").disabled = i < 1; $("tDown").disabled = i >= d.pages.length - 1;
  $("ink").value = p.k; $("busy").hidden = true;
  freeUrls(); $("pageImg").src = url(p.out);
  $("filters").innerHTML = FILTERS.map(([f, t]) => `<button data-f="${f}" aria-pressed="${p.filter === f}"><canvas width="148" height="148"></canvas>${t}</button>`).join("");
  $("filters").querySelectorAll("button").forEach(b => b.onclick = () => {
    if (p.filter === b.dataset.f) return;
    p.filter = b.dataset.f;
    $("filters").querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b));
    redo(p);
  });
  filterThumbs(p);
}
async function filterThumbs(p) {
  const c = await toCanvas(p.orig, 1100);
  for (const b of $("filters").querySelectorAll("button")) {
    const o = await develop(c, Object.assign({}, p, { filter: b.dataset.f, k: 0 }), 420);
    if (cur.page !== p) return;
    const k = Math.min(o.width, o.height) * 0.6; // the middle top, where text usually is
    b.firstChild.getContext("2d").drawImage(o, (o.width - k) / 2, o.height * 0.08, k, k, 0, 0, 148, 148);
  }
}
let redoN = 0;
async function redo(p) {
  const n = ++redoN; $("busy").hidden = false;
  try {
    p.check = false;
    await render(p);
    if (n !== redoN) return;
    await putPage(p); await putDoc(cur.doc);
    if (cur.page === p && view === "page") $("pageImg").src = url(p.out);
  } catch (e) { failed(e); }
  if (n === redoN) $("busy").hidden = true;
}
$("ink").onchange = () => { cur.page.k = +$("ink").value; redo(cur.page); };
$("tRot").onclick = async () => { const p = cur.page; p.rot = (p.rot + 1) % 4; await redo(p); if (cur.page === p) filterThumbs(p); };
$("tCrop").onclick = () => go("crop", cur.page.id);
$("tText").onclick = () => ocr([cur.page]);
const step = async n => {
  const id = cur.doc.pages[cur.doc.pages.indexOf(cur.page.id) + n], p = id && await getPage(id);
  if (p) p.raw ? toast("الصفحة دي لسه بتجهز") : swap("page", id);
};
document.querySelector(".prev").onclick = () => step(-1);
document.querySelector(".next").onclick = () => step(1);
async function move(n) {
  const a = cur.doc.pages, i = a.indexOf(cur.page.id), j = i + n;
  if (j < 0 || j >= a.length) return;
  [a[i], a[j]] = [a[j], a[i]];
  await putDoc(cur.doc); await showPage(cur.page.id); toast("بقت صفحة " + (j + 1));
}
$("tUp").onclick = () => move(-1); $("tDown").onclick = () => move(1);
$("pageDel").onclick = () => confirmDel("تمسح الصفحة؟", "الصفحة هتتمسح ومش هترجع.", async () => {
  const d = cur.doc, id = cur.page.id; d.pages = d.pages.filter(x => x !== id); d.up = Date.now();
  await tx(["docs", "pages"], "readwrite", (a, b) => { b.delete(id); d.pages.length ? a.put(d) : a.delete(d.id); });
  await back(); toast("الصفحة اتمسحت");
});
{ // swipe between pages (right-to-left book: drag right = next page)
  let x0 = null;
  $("stage").addEventListener("touchstart", e => { x0 = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
  $("stage").addEventListener("touchend", e => { if (x0 == null) return; const d = e.changedTouches[0].clientX - x0; if (Math.abs(d) > 70) step(d > 0 ? 1 : -1); x0 = null; });
}

// ---------- crop ----------
let cr = null;
async function showCrop(id) {
  const p = cur.page && cur.page.id === id ? cur.page : await getPage(id);
  if (!p) { back(); return; }
  cr = { p, im: await toCanvas(p.orig, 2000), q: p.quad.map(a => a.slice()), drag: null };
  drawCrop();
}
function cropGeo() {
  const b = $("cropStage").getBoundingClientRect(), m = 28, k = Math.min((b.width - 2 * m) / cr.im.width, (b.height - 2 * m) / cr.im.height);
  const w = cr.im.width * k, h = cr.im.height * k;
  return { W: b.width, H: b.height, w, h, x: (b.width - w) / 2, y: (b.height - h) / 2, L: b.left, T: b.top };
}
function drawCrop() {
  if (!cr) return;
  const G = cropGeo(), cv = $("cropCv"), r = devicePixelRatio || 1, g = cv.getContext("2d");
  if (cv.width !== Math.round(G.W * r) || cv.height !== Math.round(G.H * r)) { cv.width = Math.round(G.W * r); cv.height = Math.round(G.H * r); }
  g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, G.W, G.H);
  g.drawImage(cr.im, G.x, G.y, G.w, G.h);
  const P = cr.q.map(a => [G.x + a[0] * G.w, G.y + a[1] * G.h]);
  g.beginPath(); g.rect(G.x, G.y, G.w, G.h); P.forEach((a, i) => i ? g.lineTo(...a) : g.moveTo(...a)); g.closePath();
  g.fillStyle = "#000a"; g.fill("evenodd");
  g.beginPath(); P.forEach((a, i) => i ? g.lineTo(...a) : g.moveTo(...a)); g.closePath(); g.lineWidth = 2.5; g.strokeStyle = "#C6F135"; g.stroke();
  P.forEach((a, i) => {
    const b = P[(i + 1) % 4], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    g.save(); g.translate(mx, my); g.rotate(Math.atan2(b[1] - a[1], b[0] - a[0])); g.fillStyle = "#C6F135"; g.beginPath(); g.roundRect ? g.roundRect(-15, -4, 30, 8, 4) : g.rect(-15, -4, 30, 8); g.fill(); g.restore();
    g.beginPath(); g.arc(a[0], a[1], 12, 0, 7); g.fillStyle = "#0B1210b0"; g.fill(); g.lineWidth = 3; g.stroke();
  });
  const L = $("loupe"); L.hidden = !(cr.drag && cr.drag.i < 4);
  if (!L.hidden) {
    const a = cr.q[cr.drag.i], l = L.getContext("2d"), z = 240 / (Math.max(cr.im.width, cr.im.height) * 0.11), px = P[cr.drag.i][0];
    L.style.left = px < G.W / 2 ? "auto" : "10px"; L.style.right = px < G.W / 2 ? "10px" : "auto";
    l.fillStyle = "#000"; l.fillRect(0, 0, 240, 240);
    l.save(); l.translate(120, 120); l.scale(z, z); l.translate(-a[0] * cr.im.width, -a[1] * cr.im.height); l.drawImage(cr.im, 0, 0);
    l.beginPath(); cr.q.forEach((b, i) => l[i ? "lineTo" : "moveTo"](b[0] * cr.im.width, b[1] * cr.im.height)); l.closePath(); l.lineWidth = 4 / z; l.strokeStyle = "#C6F135"; l.stroke(); l.restore();
  }
}
$("cropCv").onpointerdown = e => {
  const G = cropGeo(), x = e.clientX - G.L, y = e.clientY - G.T, P = cr.q.map(a => [G.x + a[0] * G.w, G.y + a[1] * G.h]);
  let best = 44, i = -1;
  P.forEach((a, n) => { const d = Math.hypot(a[0] - x, a[1] - y); if (d < best) { best = d; i = n; } });
  if (i < 0) P.forEach((a, n) => { const b = P[(n + 1) % 4], d = Math.hypot((a[0] + b[0]) / 2 - x, (a[1] + b[1]) / 2 - y); if (d < best) { best = d; i = n + 4; } });
  if (i < 0) return;
  cr.drag = { i, x, y, q: cr.q.map(a => a.slice()) };
  try { $("cropCv").setPointerCapture(e.pointerId); } catch (_) { }
  drawCrop();
};
$("cropCv").onpointermove = e => {
  if (!cr || !cr.drag) return;
  const G = cropGeo(), D = cr.drag, dx = (e.clientX - G.L - D.x) / G.w, dy = (e.clientY - G.T - D.y) / G.h, c = v => Math.max(0, Math.min(1, v));
  const q = D.q.map(a => a.slice()), mv = n => { q[n] = [c(q[n][0] + dx), c(q[n][1] + dy)]; };
  if (D.i < 4) mv(D.i); else { mv(D.i - 4); mv((D.i - 3) % 4); }
  if (convex(q)) { cr.q = q; drawCrop(); }
};
$("cropCv").onpointerup = $("cropCv").onpointercancel = () => { if (cr) { cr.drag = null; drawCrop(); } };
function convex(q) { // corners stay in order and the shape never folds
  return q.every((a, i) => { const b = q[(i + 1) % 4], c = q[(i + 2) % 4]; return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) > 0.002; });
}
addEventListener("resize", () => { if (view === "crop") drawCrop(); });
$("cAuto").onclick = async () => { const c = cr, q = await detect(c.im); if (cr !== c) return; if (q) { c.q = q; drawCrop(); } else toast("مش شايف حدود الورقة. اسحب الأركان بإيدك."); };
$("cFull").onclick = () => { cr.q = FULL.map(a => a.slice()); drawCrop(); };
$("cOk").onclick = async () => {
  const p = cr.p; p.quad = cr.q; cr = null; busyToast("بتتقص…");
  try { p.check = false; await render(p); await putPage(p); await putDoc(cur.doc); } catch (e) { failed(e); }
  hideToast(); back();
};

// ---------- camera ----------
let cam = null;
async function showCam() {
  if (cam) return;
  const c = cam = { n: 0, on: true, still: 0, last: null, shot: null, t: target };
  if (c.t.fresh === undefined) c.t.fresh = !c.t.id; // a new document opens when the camera is done
  $("camLast").removeAttribute("src"); $("camN").textContent = ""; $("camDone").disabled = true; $("torch").hidden = true;
  $("autoBtn").setAttribute("aria-pressed", S.auto); $("camMsg").textContent = "";
  const no = m => { if (cam === c) $("camMsg").textContent = m; };
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return no("الكاميرا مش شغالة هنا. اختار من الصور من الزرار اللي تحت.");
  let st;
  try { st = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 3840 }, height: { ideal: 2160 } } }); }
  catch (e) { return no(e.name === "NotAllowedError" ? "اسمح للتطبيق يستخدم الكاميرا من إعدادات الموبايل، أو اختار من الصور." : "الكاميرا مافتحتش. اقفل أي تطبيق تاني بيستخدمها وجرّب تاني."); }
  if (cam !== c) { st.getTracks().forEach(t => t.stop()); return; }
  c.st = st; c.track = st.getVideoTracks()[0]; $("video").srcObject = st; $("video").play().catch(() => {});
  const cap = c.track.getCapabilities ? c.track.getCapabilities() : {};
  $("torch").hidden = !cap.torch; $("torch").setAttribute("aria-pressed", false);
  if (cap.focusMode && cap.focusMode.includes("continuous")) c.track.applyConstraints({ advanced: [{ focusMode: "continuous" }] }).catch(() => {});
  look(c);
}
function stopCam() { if (!cam) return; cam.on = false; if (cam.st) cam.st.getTracks().forEach(t => t.stop()); $("video").srcObject = null; cam = null; }
/** After a shot: a hand turning the page (big change between two frames) means the next page is coming, even at the same spot. */
function moved(c, s) {
  const g = (c.tiny || (c.tiny = Object.assign(document.createElement("canvas"), { width: 24, height: 24 }))).getContext("2d", { willReadFrequently: true });
  g.drawImage(s, 0, 0, 24, 24);
  const d = g.getImageData(0, 0, 24, 24).data; let sum = 0;
  if (c.prev) for (let i = 0; i < d.length; i += 4) sum += Math.abs(d[i + 1] - c.prev[i + 1]);
  c.prev = d;
  if (sum / 576 > 14) c.turn = (c.turn || 0) + 1;
}
/** Finds the paper in the live picture, draws it, and shoots by itself once it stays still. */
async function look(c) {
  const v = $("video"), ov = $("over");
  while (cam === c) {
    const t0 = performance.now();
    if (v.videoWidth && !c.busy) {
      let q = null;
      try { const s = await toCanvas(v, 280); q = (await ask({ op: "detect", w: s.width, h: s.height }, pixels(s), live || (live = newWorker()))).quad; if (c.shot) moved(c, s); } catch (_) { }
      if (cam !== c) return;
      const far = (a, b) => Math.max(...a.map((p, i) => Math.hypot(p[0] - b[i][0], p[1] - b[i][1])));
      c.still = q && c.last && far(q, c.last) < 0.02 ? c.still + 1 : 0;
      c.miss = q ? 0 : (c.miss || 0) + 1;
      if (c.shot && (c.miss > 2 || c.turn > 1 || (q && far(q, c.shot) > 0.12))) { c.shot = null; c.still = 0; } // a new page is in front of the camera
      c.last = q;
      ov.width = v.videoWidth; ov.height = v.videoHeight;
      const g = ov.getContext("2d");
      if (q) {
        g.beginPath(); q.forEach((p, i) => g[i ? "lineTo" : "moveTo"](p[0] * ov.width, p[1] * ov.height)); g.closePath();
        g.fillStyle = c.shot ? "#C6F13522" : "#C6F13544"; g.fill(); g.lineWidth = Math.max(ov.width, ov.height) / 220; g.strokeStyle = "#C6F135"; g.lineJoin = "round"; g.stroke();
      }
      $("camMsg").textContent = c.shot ? "اتسجلت. هات اللي بعدها" : q ? (S.auto ? "ثبّت الموبايل…" : "الورقة ظاهرة. صوّر") : c.miss > 6 ? "وجّه الكاميرا على الورقة كلها" : "";
      if (S.auto && q && !c.shot && c.still >= 4) { c.shot = q; await shoot(c); }
    }
    await new Promise(r => setTimeout(r, Math.max(30, 130 - (performance.now() - t0))));
  }
}
async function shoot(c) {
  if (!c || c.busy || !$("video").videoWidth) return;
  c.busy = true; c.turn = 0; c.prev = null; $("flash").classList.remove("on"); void $("flash").offsetWidth; $("flash").classList.add("on");
  if (navigator.vibrate) navigator.vibrate(30);
  try {
    let pic = null;
    const v = $("video"); // a big live picture is taken as it is, at once; otherwise the camera's full photo (sharper, up to a second or two)
    if (Math.max(v.videoWidth, v.videoHeight) < 3000 && window.ImageCapture) {
      try { pic = await Promise.race([new ImageCapture(c.track).takePhoto(), new Promise((_, no) => setTimeout(() => no(new Error("slow")), 3500))]); } catch (_) { }
    }
    if (!pic) pic = await toCanvas($("video"), 3840);
    c.n++; $("camN").textContent = c.n; $("camDone").disabled = false;
    add(c.t, pic).then(r => r.done).then(p => { if (p && p.thumb && cam === c) { if (c.u) URL.revokeObjectURL(c.u); $("camLast").src = c.u = URL.createObjectURL(p.thumb); } }, () => { });
  } catch (e) { failed(e); }
  c.busy = false;
}
$("shutter").onclick = () => { if (cam) { cam.shot = cam.last || FULL; shoot(cam); } };
$("autoBtn").onclick = () => { S.auto = !S.auto; saveS(); $("autoBtn").setAttribute("aria-pressed", S.auto); };
$("torch").onclick = async () => { const on = $("torch").getAttribute("aria-pressed") !== "true"; try { await cam.track.applyConstraints({ advanced: [{ torch: on }] }); $("torch").setAttribute("aria-pressed", on); } catch (_) { } };
$("camPick").onclick = () => $("pick").click();
$("camDone").onclick = async () => {
  const t = cam.t; stopCam(); await saves;
  if (t.fresh && t.id) swap("doc", t.id); else back();
};
document.addEventListener("visibilitychange", () => { // the phone takes the camera away in the background
  if (view !== "cam") return;
  if (document.hidden) { if (cam) { cur.camT = cam.t; stopCam(); } } else if (!cam) { target = cur.camT || target; showCam(); }
});

// ---------- PDF ----------
/** pages: [{jpg:Uint8Array,w,h}], sheets: [{W,H,items:[{i,x,y,w,h}]}] in points, y from the bottom. */
function makePdf(imgs, sheets, title) {
  const enc = new TextEncoder(), parts = [], at = []; let len = 0, n = 0;
  const put = b => { if (typeof b === "string") b = enc.encode(b); parts.push(b); len += b.length; };
  const obj = (id, body) => { at[id] = len; put(id + " 0 obj\n"); put(body); put("\nendobj\n"); };
  const f = v => v.toFixed(2);
  put("%PDF-1.4\n"); put(new Uint8Array([37, 226, 227, 207, 211, 10]));
  const im0 = 4, pg0 = im0 + imgs.length, total = pg0 + sheets.length * 2;
  obj(1, "<</Type/Catalog/Pages 2 0 R>>");
  obj(2, `<</Type/Pages/Count ${sheets.length}/Kids[${sheets.map((_, i) => pg0 + i * 2 + " 0 R").join(" ")}]>>`);
  let hex = "FEFF"; for (const c of title.split("")) hex += c.charCodeAt(0).toString(16).padStart(4, "0");
  obj(3, `<</Title<${hex}>/Producer(Waraqa)>>`);
  imgs.forEach((m, i) => {
    at[im0 + i] = len;
    put(`${im0 + i} 0 obj\n<</Type/XObject/Subtype/Image/Width ${m.w}/Height ${m.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${m.jpg.length}>>stream\n`);
    put(m.jpg); put("\nendstream\nendobj\n");
  });
  sheets.forEach((s, i) => {
    const c = s.items.map(t => `q ${f(t.w)} 0 0 ${f(t.h)} ${f(t.x)} ${f(t.y)} cm /I${t.i} Do Q`).join("\n");
    obj(pg0 + i * 2, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${f(s.W)} ${f(s.H)}]/Resources<</XObject<<${s.items.map(t => `/I${t.i} ${im0 + t.i} 0 R`).join("")}>>>>/Contents ${pg0 + i * 2 + 1} 0 R>>`);
    obj(pg0 + i * 2 + 1, `<</Length ${c.length}>>stream\n${c}\nendstream`);
  });
  const x = len; put(`xref\n0 ${total}\n0000000000 65535 f \n`);
  for (n = 1; n < total; n++) put(String(at[n]).padStart(10, "0") + " 00000 n \n");
  put(`trailer<</Size ${total}/Root 1 0 R/Info 3 0 R>>\nstartxref\n${x}\n%%EOF`);
  return new Blob(parts, { type: "application/pdf" });
}
async function buildPdf(pages, title, size, light) {
  const imgs = [];
  for (const p of pages) {
    let b = p.out, w = p.w, h = p.h;
    if (light) { const c = await toCanvas(b, 1500); b = await toBlob(c, 0.55); w = c.width; h = c.height; }
    imgs.push({ jpg: new Uint8Array(await b.arrayBuffer()), w, h });
  }
  const A = 595.28, B = 841.89, mm = 72 / 25.4, sheets = [];
  if (size === "card") { // front + back at the real card size (85.6 mm), two on each A4
    for (let i = 0; i < imgs.length; i += 2) sheets.push({ W: A, H: B, items: imgs.slice(i, i + 2).map((m, j) => {
      const k = 85.6 * mm / Math.max(m.w, m.h), w = m.w * k, h = m.h * k; return { i: i + j, w, h, x: (A - w) / 2, y: B * (j ? 0.3 : 0.7) - h / 2 };
    }) });
  } else imgs.forEach((m, i) => {
    const land = m.w > m.h;
    if (size === "a4") { const W = land ? B : A, H = land ? A : B, k = Math.min(W / m.w, H / m.h); sheets.push({ W, H, items: [{ i, w: m.w * k, h: m.h * k, x: (W - m.w * k) / 2, y: (H - m.h * k) / 2 }] }); }
    else { const k = B / Math.max(m.w, m.h); sheets.push({ W: m.w * k, H: m.h * k, items: [{ i, w: m.w * k, h: m.h * k, x: 0, y: 0 }] }); }
  });
  return makePdf(imgs, sheets, title);
}
const fileName = s => s.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "-").replace(/^\.+/, "").trim().slice(0, 80) || "waraqa";
const kb = n => n > 1048576 ? (n / 1048576).toFixed(1) + " ميجا" : Math.max(1, Math.round(n / 1024)) + " كيلو";

$("exportBtn").onclick = () => {
  const d = cur.doc, ps = cur.pages; let file = null, n = 0;
  const size = S.size;
  const opt = (v, t, s) => `<label><input type="radio" name="sz" value="${v}" ${size === v ? "checked" : ""}><span>${t}<small>${s}</small></span></label>`;
  const c = sheet(`<h2>ملف PDF</h2>
    <fieldset class="opts"><legend>مقاس الصفحة</legend>${opt("auto", "زي الورقة", "كل صفحة بمقاسها من غير حواف")}${opt("a4", "A4", "جاهز للطباعة")}${ps.length > 1 ? opt("card", "بطاقة وش وضهر", "كل صورتين في صفحة A4 بالحجم الحقيقي") : ""}</fieldset>
    <fieldset class="opts"><label><input type="checkbox" id="lt" ${S.light ? "checked" : ""}><span>ملف أصغر<small>أسرع في الإرسال، والكتابة أقل حدة</small></span></label></fieldset>
    <p id="fs"></p><div class="btns"><button class="btn" id="pS">${ic("save")}احفظ</button><button class="btn main" id="pW">${ic("share")}شارك</button></div>`);
  const E = s => c.querySelector(s);
  const make = async () => {
    const k = ++n; file = null; E("#pS").disabled = E("#pW").disabled = true; E("#fs").textContent = "بيتجهّز…";
    const sz = E("[name=sz]:checked").value; S.light = E("#lt").checked; if (sz !== "card") S.size = sz; saveS();
    try {
      const b = await buildPdf(ps, d.name, sz, S.light);
      if (k !== n || !E("#fs")) return;
      file = new File([b], fileName(d.name) + ".pdf", { type: "application/pdf" });
      E("#fs").textContent = `حجم الملف ${kb(b.size)}`; E("#pS").disabled = E("#pW").disabled = false;
    } catch (e) { console.error(e); if (E("#fs")) E("#fs").textContent = "الملف ماتعملش. جرّب «ملف أصغر»."; }
  };
  c.querySelectorAll("input").forEach(i => i.onchange = make);
  E("#pS").onclick = () => send([file], "save"); E("#pW").onclick = () => send([file], "share");
  make();
};
function sendImages(how) {
  send(cur.pages.map((p, i) => new File([p.out], fileName(cur.doc.name) + (cur.pages.length > 1 ? "-" + (i + 1) : "") + ".jpg", { type: "image/jpeg" })), how);
}
/** how = share | save */
async function send(files, how) {
  if (N) {
    busyToast("ثواني…");
    try {
      const paths = [];
      for (const f of files) {
        if (!N.fileBegin(f.name)) throw new Error("begin");
        for (let i = 0; i < f.size; i += 1500000) if (!N.fileChunk(await b64(f.slice(i, i + 1500000)))) throw new Error("chunk");
        paths.push(N.fileEnd());
      }
      hideToast();
      const r = N[how](JSON.stringify(paths), files[0].type);
      if (how === "save") toast(r ? "اتحفظ في " + r : "الحفظ فشل. اتأكد إن في مساحة على الموبايل.");
    } catch (e) { console.error(e); toast("العملية فشلت. اتأكد إن في مساحة على الموبايل."); }
    return;
  }
  if (how === "share" && navigator.canShare && navigator.canShare({ files })) {
    try { await navigator.share({ files }); return; } catch (e) { if (e.name === "AbortError") return; }
  }
  for (const f of files) {
    const a = document.createElement("a"), u = URL.createObjectURL(f); a.href = u; a.download = f.name; a.click();
    setTimeout(() => URL.revokeObjectURL(u), 60000);
    if (files.length > 1) await new Promise(r => setTimeout(r, 350));
  }
  toast(how === "share" ? "المتصفح ده مش بيشارك ملفات، فنزّلته على الجهاز" : "نزل في التنزيلات");
}
const b64 = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(",") + 1)); r.onerror = no; r.readAsDataURL(b); });

// ---------- text (Tesseract, Arabic + English, works offline after the first time) ----------
async function ocr(pages) {
  const c = sheet(`<h2>النص</h2><p id="oP">بحمّل قارئ النص…</p>`), base = new URL("lib/ocr/", location.href).href; let stop = false, w = null, page = 0;
  cur.onSheet = () => { stop = true; if (w) w.terminate(); };
  const say = t => { const e = c.querySelector("#oP"); if (e && !stop) e.textContent = t; };
  try {
    if (!window.Tesseract) await new Promise((ok, no) => { const s = document.createElement("script"); s.src = base + "tesseract.min.js"; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
    w = await Tesseract.createWorker(["ara", "eng"], 1, {
      workerPath: base + "worker.min.js", corePath: base + "tesseract-core-simd-lstm.wasm.js", langPath: base.slice(0, -1), workerBlobURL: false, gzip: false, // the data IS gzipped (the reader notices by itself); a .gz name would be unpacked and renamed inside the APK
      logger: m => { if (m.status === "recognizing text") say(`بقرا ${pages.length > 1 ? "صفحة " + (page + 1) + " من " + pages.length : "الصفحة"}… ${Math.round(m.progress * 100)}٪`); }
    });
    const out = [];
    for (page = 0; page < pages.length && !stop; page++) out.push((await w.recognize(pages[page].out)).data.text.trim());
    if (stop) { w.terminate(); return; }
    const text = out.join("\n\n").trim();
    c.innerHTML = text ? `<h2>النص</h2><textarea class="field" id="oT" dir="auto"></textarea><div class="btns"><button class="btn" id="oS">${ic("share")}شارك</button><button class="btn main" id="oC">انسخ النص</button></div>`
      : `<h2>النص</h2><p>مالقتش كلام مقروء. جرّب تصوّر أقرب وبنور أحسن.</p>`;
    if (!text) return;
    const t = c.querySelector("#oT"); t.value = text;
    c.querySelector("#oC").onclick = async () => { try { await navigator.clipboard.writeText(t.value); } catch (_) { t.select(); document.execCommand("copy"); } toast("النص اتنسخ"); };
    c.querySelector("#oS").onclick = () => { if (navigator.share) navigator.share({ text: t.value }).catch(() => { }); else toast("المتصفح ده مش بيشارك. انسخ النص."); };
  } catch (e) { console.error(e); say("قارئ النص ماتحمّلش. أول مرة محتاج نت، بعدها بيشتغل من غيره."); }
  finally { if (w && !stop) { const x = w; w = null; x.terminate(); } }
}

// ---------- Android ----------
if (N) {
  const files = async a => { const o = []; for (const p of a) { const r = await fetch("data:image/jpeg;base64," + N.read(p)); o.push(await r.blob()); } return o; };
  /** ev = scan: pages from Google's scanner · in: pictures shared to ورقة from another app · noscan: scanner not available → our camera */
  window.__waraqa = async (ev, list) => {
    try {
      if (ev === "noscan") { toast("ماسح جوجل مش متاح دلوقتي، دي كاميرا ورقة"); go("cam"); }
      else if (ev === "scan") importFiles(await files(list), target, true);
      else if (ev === "in") importFiles(await files(list), {});
    } catch (e) { failed(e); }
  };
}

// ---------- start ----------
history.replaceState({ v: "home" }, "");
showHome().catch(failed).then(() => { if (N) N.ready(); resume(); if (/[?&]scan\b/.test(location.search)) scan({}); });
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => { });
