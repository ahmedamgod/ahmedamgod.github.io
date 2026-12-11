// خفيف (Khafeef): compress images / video / audio in the browser, keeping the same format.
import { FFmpeg } from "./lib/ffmpeg/index.js";

const CORE_VER = "0.12.10";
const WASM_URLS = [
  `https://cdn.jsdelivr.net/npm/@ffmpeg/core@${CORE_VER}/dist/esm/ffmpeg-core.wasm`,
  `https://unpkg.com/@ffmpeg/core@${CORE_VER}/dist/esm/ffmpeg-core.wasm`,
];
const CORE_JS = new URL("lib/ffmpeg-core.js", location.href).href;
// Inside the Android app (KhafeefApp in the user agent): the engine is bundled, results are saved to the phone.
const APP = /KhafeefApp/.test(navigator.userAgent) && window.Android ? window.Android : null;
const APK_URL = "https://github.com/ahmedamgod/ahmedamgod.github.io/releases/download/khafeef-latest/Khafeef.apk";

// extension -> format id
const EXT = {
  jpg: "jpeg", jpeg: "jpeg", jfif: "jpeg", jpe: "jpeg", png: "png", webp: "webp", gif: "gif",
  mp4: "mp4", m4v: "mp4", mov: "mov", "3gp": "3gp", mkv: "mkv", webm: "webm", avi: "avi",
  mp3: "mp3", m4a: "m4a", aac: "aac", ogg: "ogg", oga: "ogg", opus: "opus", wav: "wav", flac: "flac",
};
const MIME = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif",
  "video/mp4": "mp4", "video/quicktime": "mov", "video/3gpp": "3gp", "video/x-matroska": "mkv", "video/webm": "webm", "video/x-msvideo": "avi",
  "audio/mpeg": "mp3", "audio/mp4": "m4a", "audio/x-m4a": "m4a", "audio/aac": "aac", "audio/ogg": "ogg", "audio/opus": "opus", "audio/wav": "wav", "audio/x-wav": "wav", "audio/flac": "flac",
};
const KIND = { jpeg: "img", png: "img", webp: "img", gif: "gif", mp4: "vid", mov: "vid", "3gp": "vid", mkv: "vid", webm: "vid", avi: "vid",
  mp3: "aud", m4a: "aud", aac: "aud", ogg: "aud", opus: "aud", wav: "aud", flac: "aud" };
const ICON = { img: "🖼️", gif: "🎞️", vid: "🎬", aud: "🎵", none: "📄" };

const $ = s => document.querySelector(s);
const list = $("#list");
const items = [];
let level = 1, busy = false, stopReq = false, uid = 0;

// ---------- helpers ----------
function fmtSize(b) {
  if (b < 1024) return b + " بايت";
  if (b < 1048576) return (b / 1024).toFixed(b < 10240 ? 1 : 0) + " ك.ب";
  if (b < 1073741824) return (b / 1048576).toFixed(b < 10485760 ? 2 : 1) + " م.ب";
  return (b / 1073741824).toFixed(2) + " ج.ب";
}
function fmtTime(s) {
  s = Math.max(0, Math.round(s));
  const m = Math.floor(s / 60), x = s % 60;
  return m ? `${m}:${String(x).padStart(2, "0")} دقيقة` : `${x} ثانية`;
}
let toastT;
function toast(msg, ms = 2600) {
  const t = $("#toast"); t.textContent = msg; t.classList.add("on");
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("on"), ms);
}
function esc(s) { return s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }
function splitName(name) {
  const i = name.lastIndexOf(".");
  return i > 0 ? [name.slice(0, i), name.slice(i + 1).toLowerCase()] : [name, ""];
}
function maxSide(kind) {
  const v = $("#res").value;
  if (v !== "auto") return +v;
  if (kind === "img") return [0, 2560, 1920][level];
  if (kind === "gif") return [0, 640, 480][level];
  return [0, 1920, 1280][level];
}

// ---------- list UI ----------
// entries: File, or {file, src, lazy} (src = content:// uri for the native encoder, lazy = url to fetch the bytes only if needed)
function addFiles(files) {
  for (const f0 of files) {
    const file = f0.file || f0;
    let [base, ext] = splitName(file.name);
    if (!EXT[ext] && MIME[file.type]) ext = MIME[file.type];
    const fmt = EXT[ext];
    const it = { id: ++uid, file, base, ext, fmt, kind: fmt ? KIND[fmt] : "none", state: fmt ? "wait" : "bad", src: f0.src, lazy: f0.lazy };
    it.el = document.createElement("div");
    it.el.className = "item";
    list.appendChild(it.el);
    items.push(it);
    render(it);
    if (it.kind === "img" || it.kind === "gif") {
      const u = it.lazy || URL.createObjectURL(file);
      it.thumb = u;
      render(it);
    }
  }
  refreshBar(); arrange();
}

function render(it, extra) {
  const el = it.el;
  el.classList.toggle("err", it.state === "err" || it.state === "bad");
  let st = "", bt = "";
  const orig = `<b>${fmtSize(it.file.size)}</b>`;
  if (it.state === "bad") st = "النوع ده مش مدعوم (صور / فيديو / صوت بس)";
  else if (it.state === "wait") st = `${orig} · مستني`;
  else if (it.state === "run") st = `${orig} · ${extra || "بيضغط…"}`;
  else if (it.state === "err") { st = `حصلت مشكلة: ${esc(it.msg || "")}`; bt = `<button data-a="retry">جرّب تاني</button>`; }
  else if (it.state === "same") { st = `${orig} · الملف مضغوط أصلاً، مش هيصغر أكتر من كده ✋`; bt = `<button data-a="retry">جرّب ضغط أقوى</button>`; }
  else if (it.state === "done") {
    const pct = Math.round((1 - it.out.size / it.file.size) * 100);
    st = `${fmtSize(it.file.size)} ← <b>${fmtSize(it.out.size)}</b> · <span class="gain">وفّرت ${pct}%</span>`;
    if (APP) {
      bt = it.saved ? `<button class="dl" data-a="open">✔ اتحفظ · افتح</button>` : `<button class="dl" data-a="save">💾 احفظ</button>`;
      bt += `<button data-a="share">↗ شارك</button>`;
    } else {
      bt = `<a class="dl" data-a="dl" href="${it.url}" download="${esc(it.outName)}">⬇ نزّل</a>`;
      if (navigator.canShare) bt += `<button data-a="share">↗ شارك</button>`;
    }
    if (it.kind === "vid" || it.kind === "aud") bt += `<button data-a="play">▶ ${it.kind === "vid" ? "شوف" : "اسمع"}</button>`;
    if (it.saved) st += `<br>اتحفظ في <b dir="ltr">${esc(it.saved.where)}</b>`;
    if (it.origDeleted) st += `<br><span class="del">🗑 الأصلي اتمسح · وفّرت ${fmtSize(it.file.size - it.out.size)} من الموبايل</span>`;
    else bt += `<button data-a="retry">↻ اضغط تاني</button>`;
    if (APP && it.src && !it.origDeleted) bt += `<button class="rm" data-a="rmorig">🗑 امسح الأصلي</button>`;
  }
  const ic = it.state === "done" && it.kind === "img" ? `<img src="${it.url}" alt="">`
    : it.thumb ? `<img src="${it.thumb}" alt="">` : ICON[it.kind];
  el.innerHTML = `<div class="ic">${ic}</div><div class="bd"><div class="nm">${esc(it.file.name)}</div>
    <div class="st">${st}</div>${it.state === "run" ? `<div class="pr"><i style="width:${(it.prog || 0) * 100}%"></i></div>` : ""}
    ${bt ? `<div class="bt">${bt}</div>` : ""}</div>
    ${it.state !== "run" ? `<button class="x" data-a="del" title="شيل">×</button>` : ""}`;
}

let bgT = 0, runN = 0, runTotal = 0;
function setProg(it, p, text) {
  it.prog = Math.max(0, Math.min(1, p));
  if (APP && busy && performance.now() - bgT > 800) { // progress in the notification (the app keeps running outside)
    bgT = performance.now();
    try { APP.bgProgress(`خفيف بيضغط ${runN}/${runTotal}: ${it.file.name}`, String(text).replace(/<[^>]*>/g, ""), Math.round(it.prog * 100)); } catch {}
  }
  const bar = it.el.querySelector(".pr i");
  const st = it.el.querySelector(".st");
  if (bar && st) {
    bar.style.width = it.prog * 100 + "%";
    st.innerHTML = `<b>${fmtSize(it.file.size)}</b> · ${text}`;
  } else render(it, text);
}

list.addEventListener("click", async e => {
  const g = e.target.closest("[data-g]");
  if (g) { removeItems(groupItems(+g.dataset.g)); return; }
  const b = e.target.closest("[data-a]"); if (!b) return;
  const it = items.find(x => x.el.contains(b)); if (!it) return;
  const a = b.dataset.a;
  if (a === "del") {
    removeItems([it]);
  } else if (a === "retry") {
    it.state = "wait"; render(it); refreshBar(); if (!busy) run();
  } else if (APP && a === "save") {
    try { await saveToPhone(it); render(it); toast("اتحفظ في " + it.saved.where); } catch (err) { if (err !== "perm") toast(String(err)); }
  } else if (APP && a === "rmorig") {
    deleteOriginals([it]);
  } else if (APP && a === "open") {
    APP.open(it.saved.uri, outMime(it));
  } else if (APP && a === "share") {
    try { await saveToPhone(it); render(it); APP.share(it.saved.uri, outMime(it)); } catch (err) { if (err !== "perm") toast(String(err)); }
  } else if (a === "share") {
    const f = new File([it.out], it.outName, { type: it.out.type || it.file.type });
    try {
      if (navigator.canShare({ files: [f] })) await navigator.share({ files: [f] });
      else toast("المشاركة مش متاحة للنوع ده، استخدم نزّل");
    } catch (err) { if (err.name !== "AbortError") toast("المشاركة مش شغالة هنا، استخدم نزّل"); }
  } else if (a === "play") {
    const old = it.el.querySelector("video,audio");
    if (old) { old.remove(); return; }
    const m = document.createElement(it.kind === "vid" ? "video" : "audio");
    m.controls = true; m.src = it.url; m.playsInline = true;
    it.el.querySelector(".bd").appendChild(m);
    m.play().catch(() => {});
  }
});

// ---------- size groups: sort, split at sizes you choose, remove a whole group / range ----------
const MB = 1048576;
let sortMode = "add", undoT = null, undoList = [];
function cuts() {
  return [...new Set($("#cuts").value.split(/[^\d.]+/).map(Number).filter(n => n > 0))].sort((a, b) => a - b);
}
function nFiles(n) { return n === 1 ? "ملف واحد" : n === 2 ? "ملفين" : n <= 10 ? n + " ملفات" : n + " ملف"; }
function fmtMB(n) { return n >= 1024 ? +(n / 1024).toFixed(2) + " ج.ب" : n < 1 ? Math.round(n * 1024) + " ك.ب" : n + " م.ب"; }
/** groups: [{i, lo, hi, label}] for the current cuts (MB). */
function groups() {
  const c = cuts(), g = [];
  for (let i = 0; i <= c.length; i++) {
    const lo = i ? c[i - 1] : 0, hi = i < c.length ? c[i] : Infinity;
    const label = !i ? `أقل من ${fmtMB(hi)}` : hi === Infinity ? `أكبر من ${fmtMB(lo)}` : `من ${fmtMB(lo)} لـ ${fmtMB(hi)}`;
    g.push({ i, lo, hi, label });
  }
  return g;
}
function groupOf(it, gs) { const m = it.file.size / MB; return gs.find(g => m >= g.lo && m < g.hi) || gs[gs.length - 1]; }
function groupItems(i) { const gs = groups(); return items.filter(it => groupOf(it, gs).i === i); }
/** Remove items from the list (not the one being compressed now), with an undo. */
function removeItems(arr) {
  arr = arr.filter(it => it.state !== "run");
  if (!arr.length) { toast("مفيش ملفات تتشال هنا"); return; }
  flushUndo();
  for (const it of arr) { items.splice(items.indexOf(it), 1); it.el.remove(); }
  undoList = arr;
  const u = $("#undo");
  u.querySelector("span").textContent = arr.length === 1 ? "اتشال ملف" : `اتشال ${nFiles(arr.length)} (${fmtSize(arr.reduce((s, i) => s + i.file.size, 0))})`;
  u.hidden = false;
  clearTimeout(undoT); undoT = setTimeout(flushUndo, 7000);
  refreshBar(); arrange();
}
function flushUndo() {
  clearTimeout(undoT); $("#undo").hidden = true;
  for (const it of undoList) { if (it.url && it.url.startsWith("blob:")) URL.revokeObjectURL(it.url); if (it.thumb && it.thumb.startsWith("blob:")) URL.revokeObjectURL(it.thumb); }
  undoList = [];
}
$("#undo button").addEventListener("click", () => {
  clearTimeout(undoT); $("#undo").hidden = true;
  for (const it of undoList) { items.push(it); list.appendChild(it.el); render(it); }
  undoList = [];
  refreshBar(); arrange();
});
/** Order the list (and the compression queue) and put group headers in it. */
function arrange() {
  if (sortMode === "add") items.sort((a, b) => a.id - b.id);
  else items.sort((a, b) => sortMode === "big" ? b.file.size - a.file.size : a.file.size - b.file.size);
  list.querySelectorAll(".grp").forEach(h => h.remove());
  const gs = groups();
  let last = null;
  for (const it of items) {
    if (sortMode !== "add") {
      const g = groupOf(it, gs);
      if (g !== last) {
        last = g;
        const inG = items.filter(x => groupOf(x, gs) === g);
        const h = document.createElement("div"); h.className = "grp";
        h.innerHTML = `<span><b>${g.label}</b> · ${nFiles(inG.length)} · ${fmtSize(inG.reduce((s, x) => s + x.file.size, 0))}</span><button data-g="${g.i}">شيل المجموعة دي ✕</button>`;
        list.appendChild(h);
      }
    }
    list.appendChild(it.el);
  }
  chips();
}
function chips() {
  const gs = groups(), box = $("#chips");
  box.innerHTML = gs.map(g => {
    const inG = items.filter(x => groupOf(x, gs) === g);
    if (!inG.length) return "";
    return `<span class="chip" data-c="${g.i}">${g.label}: <b>${inG.length}</b> · ${fmtSize(inG.reduce((s, x) => s + x.file.size, 0))}<button data-x="${g.i}" title="شيل المجموعة">✕</button></span>`;
  }).join("");
  $("#sizes").hidden = items.length < 2;
}
$("#chips").addEventListener("click", e => {
  const x = e.target.closest("[data-x]");
  if (x) { removeItems(groupItems(+x.dataset.x)); return; }
  const c = e.target.closest("[data-c]"); if (!c) return;
  if (sortMode === "add") setSort("big");
  const h = list.querySelector(`.grp [data-g="${c.dataset.c}"]`);
  h && h.closest(".grp").scrollIntoView({ behavior: "smooth", block: "start" });
});
function setSort(v) {
  sortMode = v;
  $("#sort").querySelectorAll("button").forEach(x => x.classList.toggle("on", x.dataset.v === v));
  arrange();
}
$("#sort").addEventListener("click", e => { const b = e.target.closest("button"); if (b) setSort(b.dataset.v); });
$("#cuts").addEventListener("input", () => { localStorage.khafeefCuts = $("#cuts").value; arrange(); });
if (localStorage.khafeefCuts) $("#cuts").value = localStorage.khafeefCuts;
$("#rgo").addEventListener("click", () => {
  const lo = parseFloat($("#rmin").value) || 0, hiV = parseFloat($("#rmax").value), hi = isNaN(hiV) ? Infinity : hiV;
  if (hi <= lo) { toast("الرقم التاني لازم يبقى أكبر من الأول"); return; }
  removeItems(items.filter(it => { const m = it.file.size / MB; return m >= lo && m <= hi; }));
});

function refreshBar() {
  $("#bar").hidden = !items.length;
  $("#go").hidden = busy; $("#stop").hidden = !busy;
  $("#clear").disabled = busy;
  const done = items.filter(i => i.state === "done");
  $("#all").hidden = done.length < 2 || busy;
  $("#go").disabled = !items.some(i => i.state === "wait");
  if (done.length) {
    const a = done.reduce((s, i) => s + i.file.size, 0), b = done.reduce((s, i) => s + i.out.size, 0);
    $("#sum").textContent = `المجموع: ${fmtSize(a)} ← ${fmtSize(b)} (وفّرت ${fmtSize(a - b)})`;
  } else $("#sum").textContent = "";
}

// ---------- pick / drop ----------
$("#pick").addEventListener("change", e => {
  const fs = [...e.target.files];
  let picked = [];
  try { if (APP && APP.takePicked) picked = JSON.parse(APP.takePicked()); } catch {}
  addFiles(fs.map(f => {
    const i = picked.findIndex(p => p.name === f.name && (p.size < 0 || p.size === f.size));
    return i < 0 ? f : { file: f, src: picked.splice(i, 1)[0].uri };
  }));
  e.target.value = "";
});
const drop = $("#drop");
["dragenter", "dragover"].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add("over"); }));
["dragleave", "drop"].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove("over"); }));
drop.addEventListener("drop", e => addFiles([...e.dataTransfer.files]));
$("#level").addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  level = +b.dataset.v;
  $("#level").querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b));
});
$("#go").addEventListener("click", run);
$("#stop").addEventListener("click", () => {
  stopReq = true;
  if (ff && ffBusy) { ff.terminate(); ff = null; ffLoad = null; }
  if (hwJob) { try { APP.hwCancel(); } catch {} hwJob.no("stop"); hwJob = null; }
  toast("وقفت");
});
$("#clear").addEventListener("click", () => {
  for (const it of items) { if (it.url) URL.revokeObjectURL(it.url); if (it.thumb) URL.revokeObjectURL(it.thumb); }
  items.length = 0; list.innerHTML = ""; refreshBar(); arrange();
});
$("#all").addEventListener("click", async () => {
  if (APP) {
    const todo = items.filter(i => i.state === "done" && !i.saved);
    let n = 0;
    for (const it of todo) {
      try { await saveToPhone(it); n++; render(it); } catch (err) { if (err === "perm") return; toast(String(err)); }
    }
    toast(n ? `اتحفظ ${n} ملف ✔` : "كله محفوظ قبل كده");
    if ($("#delorig").checked) await deleteOriginals(items.filter(i => i.state === "done"));
    return;
  }
  for (const it of items.filter(i => i.state === "done")) {
    const a = document.createElement("a"); a.href = it.url; a.download = it.outName;
    document.body.appendChild(a); a.click(); a.remove();
    await new Promise(r => setTimeout(r, 700));
  }
});

// ---------- run queue ----------
let wake = null;
async function run() {
  if (busy) return;
  busy = true; stopReq = false; refreshBar();
  const t0 = items.filter(i => i.state === "done").map(i => i.id);
  runN = 0; runTotal = items.filter(i => i.state === "wait").length;
  if (APP) { APP.keepAwake(true); try { APP.bgStart(); } catch {} }
  else try { wake = await navigator.wakeLock?.request("screen"); } catch {}
  for (;;) { // next waiting item in list order (the list can be re-sorted or trimmed while running)
    const it = items.find(i => i.state === "wait");
    if (!it || stopReq) break;
    it.state = "run"; it.prog = 0; it.t0 = performance.now(); render(it);
    runN++; runTotal = Math.max(runTotal, runN + items.filter(i => i.state === "wait").length);
    try {
      let blob;
      if (it.kind === "img") blob = await doImage(it);
      else if (useHw(it)) {
        try { blob = await doHw(it); }
        catch (err) {
          if (stopReq) throw err;
          console.warn("hw failed, using ffmpeg", err);
          toast("المعالج السريع مقدرش، هكمّل بالطريقة العادية (أبطأ)", 4000);
          blob = await doFF(it);
        }
      }
      else blob = await doFF(it);
      if (stopReq) { it.state = "wait"; render(it); break; }
      if (it.url) URL.revokeObjectURL(it.url);
      if (blob.size >= it.file.size * 0.98) { it.state = "same"; it.out = null; it.url = null; }
      else {
        it.out = blob; it.url = blob.hw ? blob.url : URL.createObjectURL(blob); it.saved = null;
        it.outName = `${it.base}-small.${it.ext}`;
        it.state = "done";
      }
    } catch (err) {
      console.error(err);
      if (stopReq) it.state = "wait";
      else { it.state = "err"; it.msg = typeof err === "string" ? err : (err && err.message) || "مشكلة مش معروفة"; }
    }
    render(it); refreshBar();
  }
  busy = false;
  try { await wake?.release(); } catch {} wake = null;
  if (APP) {
    APP.keepAwake(false);
    const fresh = items.filter(i => i.state === "done" && !t0.includes(i.id));
    const a = fresh.reduce((s, i) => s + i.file.size, 0), b = fresh.reduce((s, i) => s + i.out.size, 0);
    const errs = items.filter(i => i.state === "err").length;
    const willDel = $("#delorig").checked && !stopReq && fresh.some(i => i.src);
    try {
      APP.bgDone(stopReq ? "" : fresh.length ? `✔ خلص ضغط ${nFiles(fresh.length)}` : "خلص",
        fresh.length ? `${fmtSize(a)} ← ${fmtSize(b)} (وفّرت ${fmtSize(a - b)})` + (errs ? ` · ${nFiles(errs)} فيهم مشكلة` : "") +
          (willDel ? " · ادخل التطبيق علشان توافق على مسح الأصليين" : " · ادخل التطبيق واحفظهم") : "");
    } catch {}
    if (willDel) {
      if (APP.isVisible()) await deleteOriginals(items.filter(i => i.state === "done"));
      else pendingDel = true; // Android can't show its delete confirmation from the background: ask when the app is back
    }
  }
  refreshBar();
}
let pendingDel = false;
window.onAppResume = () => {
  if (pendingDel && !busy) { pendingDel = false; setTimeout(() => deleteOriginals(items.filter(i => i.state === "done")), 400); }
};
document.addEventListener("visibilitychange", async () => {
  if (!APP && busy && document.visibilityState === "visible" && !wake) try { wake = await navigator.wakeLock?.request("screen"); } catch {}
});

// ---------- images (JPEG / WebP via canvas, PNG via UPNG) ----------
async function decodeImage(file) {
  try { return await createImageBitmap(file, { imageOrientation: "from-image" }); }
  catch {
    const img = new Image(); const u = URL.createObjectURL(file);
    img.src = u; await img.decode(); URL.revokeObjectURL(u); return img;
  }
}
function fitSize(w, h, m) {
  if (!m || Math.max(w, h) <= m) return [w, h];
  const s = m / Math.max(w, h);
  return [Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s))];
}
async function doImage(it) {
  await realFile(it);
  setProg(it, 0.1, "بيقرا الصورة…");
  const src = await decodeImage(it.file);
  const W = src.width || src.naturalWidth, H = src.height || src.naturalHeight;
  const [w, h] = fitSize(W, H, maxSide("img"));
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d", { willReadFrequently: it.fmt === "png" });
  if (it.fmt === "jpeg") { g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); }
  g.imageSmoothingQuality = "high";
  g.drawImage(src, 0, 0, w, h);
  src.close?.();
  setProg(it, 0.4, "بيضغط…");
  if (it.fmt === "png") {
    const data = g.getImageData(0, 0, w, h).data.buffer;
    const colors = [256, 128, 64][level];
    const out = await pngEncode(data, w, h, colors);
    return new Blob([out], { type: "image/png" });
  }
  const mime = it.fmt === "jpeg" ? "image/jpeg" : "image/webp";
  const q = [0.82, 0.7, 0.55][level];
  const blob = await new Promise(r => c.toBlob(r, mime, q));
  if (!blob || blob.type !== mime) throw "المتصفح ده مش بيعرف يحفظ " + it.ext.toUpperCase() + " — جرّب Chrome";
  return blob;
}
let pngW = null, pngId = 0;
const pngWait = new Map();
function pngEncode(buf, w, h, colors) {
  if (!pngW) {
    pngW = new Worker("png-worker.js");
    pngW.onmessage = e => { const p = pngWait.get(e.data.id); pngWait.delete(e.data.id); e.data.error ? p.no(e.data.error) : p.ok(e.data.out); };
  }
  return new Promise((ok, no) => { const id = ++pngId; pngWait.set(id, { ok, no }); pngW.postMessage({ id, buf, w, h, colors }, [buf]); });
}

// ---------- ffmpeg (video / audio / gif) ----------
let ff = null, ffLoad = null, ffBusy = false, ffLog = [], ffHook = null;
async function getWasm(onProg) {
  if (APP) return new URL("lib/ffmpeg-core.wasm", location.href).href; // bundled in the APK
  const cache = await caches.open("khafeef-core").catch(() => null);
  const key = new URL(`core-${CORE_VER}.wasm`, location.href).href;
  const hit = cache && await cache.match(key);
  if (hit) return URL.createObjectURL(await hit.blob());
  let lastErr;
  for (const url of WASM_URLS) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error("HTTP " + res.status);
      const total = +res.headers.get("content-length") || 32232419;
      const rd = res.body.getReader(); const parts = []; let got = 0;
      for (;;) {
        const { done, value } = await rd.read(); if (done) break;
        parts.push(value); got += value.length; onProg(got / total);
      }
      const blob = new Blob(parts, { type: "application/wasm" });
      if (cache) cache.put(key, new Response(blob, { headers: { "content-type": "application/wasm" } })).catch(() => {});
      return URL.createObjectURL(blob);
    } catch (e) { lastErr = e; }
  }
  throw "مقدرتش أحمّل محرك الفيديو، اتأكد إن النت شغال (" + (lastErr && lastErr.message || "") + ")";
}
function getFF(it) {
  if (ffLoad) return ffLoad;
  ffLoad = (async () => {
    const f = new FFmpeg();
    f.on("log", ({ message }) => { ffLog.push(message); if (ffLog.length > 60) ffLog.shift(); ffHook && ffHook(message); });
    const wasmURL = await getWasm(p => setProg(it, p * 0.9, `بيحمّل محرك الضغط أول مرة بس… ${Math.round(p * 100)}%`));
    if (APP) setProg(it, 0.5, "بيشغّل المحرك…");
    setProg(it, 0.95, "بيجهّز المحرك…");
    await f.load({ coreURL: CORE_JS, wasmURL });
    ff = f; return f;
  })();
  ffLoad.catch(() => { ffLoad = null; });
  return ffLoad;
}
const T = s => { const m = /(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(s); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : 0; };

function scaleExpr(m) {
  // cap the long side at m (keep aspect), always even dims for the encoders
  if (!m) return "scale=trunc(iw/2)*2:trunc(ih/2)*2";
  return `scale='if(gte(iw,ih),trunc(min(iw,${m})/2)*2,-2)':'if(gte(iw,ih),-2,trunc(min(ih,${m})/2)*2)'`;
}

function ffArgs(it, inp, out) {
  const L = level, mute = $("#mute").checked;
  const a = ["-hide_banner", "-i", inp];
  if (it.kind === "vid") {
    a.push("-map", "0:v:0"); if (!mute) a.push("-map", "0:a:0?");
    a.push("-vf", scaleExpr(maxSide("vid")), "-map_metadata", "0");
    const ab = ["128k", "96k", "64k"][L];
    if (it.fmt === "webm") {
      a.push("-c:v", "libvpx", "-crf", ["10", "20", "32"][L], "-b:v", ["4M", "2M", "900k"][L], "-deadline", "realtime", "-cpu-used", "8");
      if (!mute) a.push("-c:a", "libopus", "-b:a", ab);
    } else if (it.fmt === "avi") {
      a.push("-c:v", "mpeg4", "-q:v", ["4", "7", "11"][L]);
      if (!mute) a.push("-c:a", "libmp3lame", "-b:a", ab);
    } else {
      a.push("-c:v", "libx264", "-preset", "veryfast", "-crf", ["25", "28", "32"][L], "-pix_fmt", "yuv420p");
      if (!mute) a.push("-c:a", "aac", "-b:a", ab);
      if (it.fmt !== "mkv") a.push("-movflags", "+faststart");
    }
    if (mute) a.push("-an");
  } else if (it.kind === "gif") {
    const m = maxSide("gif"), cols = [256, 128, 64][L];
    let vf = (m ? scaleExpr(m).replace(/trunc\((min\([^)]*\))\/2\)\*2/g, "$1") : "null");
    if (L === 2) vf = "fps=10," + vf;
    a.push("-filter_complex", `[0:v]${vf},split[a][b];[a]palettegen=max_colors=${cols}:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=${[5, 4, 3][L]}:diff_mode=rectangle`);
  } else { // audio
    a.push("-map", "0:a:0", "-map_metadata", "0", "-vn");
    const f = it.fmt;
    if (f === "mp3") a.push("-c:a", "libmp3lame", "-b:a", ["128k", "96k", "64k"][L]);
    else if (f === "m4a" || f === "aac") a.push("-c:a", "aac", "-b:a", ["128k", "96k", "64k"][L]);
    else if (f === "ogg") a.push("-c:a", "libvorbis", "-q:a", ["4", "2", "0"][L]);
    else if (f === "opus") a.push("-c:a", "libopus", "-b:a", ["64k", "48k", "32k"][L]);
    else if (f === "wav") { a.push("-c:a", "pcm_s16le"); if (L >= 1) a.push("-ac", "1"); if (L === 2) a.push("-ar", "22050"); }
    else if (f === "flac") { a.push("-c:a", "flac", "-compression_level", "12", "-sample_fmt", "s16"); if (L >= 1) a.push("-ac", "1"); if (L === 2) a.push("-ar", "32000"); }
  }
  a.push("-y", out);
  return a;
}

/** Shared-in files arrive "lazy" (just a url): read the bytes only when the JS engine needs them. */
async function realFile(it) {
  if (!it.lazy) return;
  setProg(it, 0, "بيقرا الملف…");
  const b = await (await fetch(it.lazy)).blob();
  it.file = new File([b], it.file.name, { type: it.file.type || b.type });
  it.lazy = null;
}

// ---------- Android hardware encoder (Media3 Transformer) for MP4 ----------
let hwJob = null;
function useHw(it) { return !!(APP && APP.hwCompress && it.src && it.kind === "vid" && it.fmt === "mp4"); }
window.onHw = (id, ev, val) => {
  const j = hwJob; if (!j || j.id !== id) return;
  if (ev === "prog") {
    const p = Math.max(0, Math.min(1, val)), el = (performance.now() - j.it.t0) / 1000, eta = p > 0.03 ? el / p - el : 0;
    setProg(j.it, p, `بيضغط بالمعالج السريع ⚡ ${Math.round(p * 100)}%${eta ? " · فاضل حوالي " + fmtTime(eta) : ""}`);
  } else if (ev === "done") { hwJob = null; j.ok(val); }
  else if (ev === "err") { hwJob = null; j.no(String(val)); }
};
function doHw(it) {
  setProg(it, 0, "بيضغط بالمعالج السريع ⚡");
  return new Promise((ok, no) => {
    const id = "h" + it.id + "_" + Date.now();
    hwJob = { id, it, ok, no };
    const r = APP.hwCompress(id, it.src, level, maxSide("vid"), $("#mute").checked);
    if (r !== "ok") { hwJob = null; no(r); }
  }).then(v => {
    const r = typeof v === "string" ? JSON.parse(v) : v;
    return { hw: true, size: r.size, path: r.path, url: r.url, type: "video/mp4" };
  });
}

async function doFF(it) {
  await realFile(it);
  setProg(it, 0, "بيجهّز…");
  const f = await getFF(it);
  if (stopReq) throw "stop";
  const out = "out." + it.ext;
  let inp, mounted = false;
  try {
    try { await f.createDir("/in"); } catch {}
    await f.mount("WORKERFS", { files: [it.file] }, "/in");
    inp = "/in/" + it.file.name; mounted = true;
  } catch {
    inp = "in." + it.ext;
    await f.writeFile(inp, new Uint8Array(await it.file.arrayBuffer()));
  }
  let dur = 0;
  ffLog = [];
  ffHook = msg => {
    if (!dur && /Duration:/.test(msg)) dur = T(msg.split("Duration:")[1]);
    const m = /time=\s*(-?[\d:.]+)/.exec(msg);
    if (m && dur) {
      const p = Math.min(1, T(m[1]) / dur), el = (performance.now() - it.t0) / 1000;
      const eta = p > 0.03 ? el / p - el : 0;
      setProg(it, p, `بيضغط… ${Math.round(p * 100)}%${eta ? " · فاضل حوالي " + fmtTime(eta) : ""}`);
    }
  };
  setProg(it, 0, "بيضغط…");
  ffBusy = true;
  let code;
  try { code = await f.exec(ffArgs(it, inp, out)); }
  finally { ffBusy = false; ffHook = null; }
  if (stopReq) throw "stop";
  let data;
  try { data = code === 0 ? await f.readFile(out) : null; } catch {}
  try { await f.deleteFile(out); } catch {}
  try { if (mounted) await f.unmount("/in"); else await f.deleteFile(inp); } catch {}
  if (!data || !data.length) {
    console.warn(ffLog.join("\n"));
    const last = ffLog.filter(l => /error|invalid|not|fail/i.test(l)).slice(-1)[0] || "";
    throw "مقدرتش أضغط الملف ده" + (last ? ` (${last.slice(0, 90)})` : "");
  }
  const type = it.file.type || ({ img: "image/", gif: "image/", vid: "video/", aud: "audio/" }[it.kind] + it.ext);
  return new Blob([data.buffer], { type });
}

// ---------- PWA ----------
// ---------- Android app extras ----------
function outMime(it) {
  return (it.out && it.out.type) || it.file.type || ({ img: "image/", gif: "image/", vid: "video/", aud: "audio/" }[it.kind] + (it.ext === "jpg" ? "jpeg" : it.ext));
}
const blobB64 = b => new Promise((ok, no) => {
  const fr = new FileReader();
  fr.onload = () => ok(fr.result.slice(fr.result.indexOf(",") + 1));
  fr.onerror = () => no(fr.error); fr.readAsDataURL(b);
});
/** Save the result into Pictures/Movies/Music "Khafeef" (chunks of base64 over the bridge). */
async function saveToPhone(it) {
  if (it.saved) return it.saved;
  const mime = outMime(it);
  if (it.out.hw) { // already a file on the phone: native copy
    const r = JSON.parse(APP.saveCopy(it.out.path, it.outName, mime, it.src || ""));
    if (r.perm) { toast("اسمح للتطبيق يحفظ الملفات، وبعدين دوس احفظ تاني"); throw "perm"; }
    if (!r.ok) throw "مقدرتش أحفظ: " + (r.err || "");
    it.saved = { uri: r.uri || r.path, where: r.where };
    return it.saved;
  }
  const h = APP.saveBegin(it.outName, mime, it.src || "");
  if (h === "perm") { toast("اسمح للتطبيق يحفظ الملفات، وبعدين دوس احفظ تاني"); throw "perm"; }
  if (h.startsWith("err:")) throw "مقدرتش أحفظ: " + h.slice(4);
  const CH = 3 * 1024 * 1024, big = it.out.size > 8 * CH;
  for (let off = 0; off < it.out.size; off += CH) {
    if (big) toast(`بيحفظ… ${Math.round(off / it.out.size * 100)}%`, 4000);
    const b64 = await blobB64(it.out.slice(off, off + CH));
    if (!APP.saveChunk(h, b64)) { APP.saveAbort(h); throw "مقدرتش أحفظ الملف (المساحة؟)"; }
  }
  const r = JSON.parse(APP.saveEnd(h, mime));
  if (!r.ok) throw "مقدرتش أحفظ: " + (r.err || "");
  it.saved = { uri: r.uri || r.path, where: r.where };
  return it.saved;
}
/** Files shared into the app from the Gallery / Files / WhatsApp. */
async function takeShared() {
  if (!APP) return;
  let l = [];
  try { l = JSON.parse(APP.takeShared()); } catch {}
  if (!l.length) return;
  toast(`بيجهّز ${l.length} ملف…`);
  const files = [];
  for (const s of l) {
    if (s.uri && /\.(mp4|m4v)$/i.test(s.name)) { // the native encoder reads it directly, no need to copy the bytes
      files.push({ file: { name: s.name, size: s.size, type: s.type || "video/mp4" }, src: s.uri, lazy: s.url });
      continue;
    }
    try { const b = await (await fetch(s.url)).blob(); files.push({ file: new File([b], s.name, { type: s.type || b.type }), src: s.uri }); }
    catch (e) { console.warn(e); }
  }
  if (files.length) addFiles(files);
  else toast("مقدرتش أفتح الملفات اللي اتبعتت");
}
window.onShared = takeShared;

/** Save the compressed copies, then delete their originals (one Android confirmation for all). Only items with a saved copy. */
let delWait = null;
window.onDeleted = r => { const w = delWait; delWait = null; w && w(r); };
async function deleteOriginals(list) {
  list = list.filter(it => it.state === "done" && it.src && !it.origDeleted);
  if (!list.length) return;
  const ok = [];
  for (const it of list) {
    try { await saveToPhone(it); render(it); if (it.saved && it.out.size > 0) ok.push(it); }
    catch (err) { if (err === "perm") return; toast(String(err)); }
  }
  if (!ok.length) return;
  const r = await new Promise(res => {
    delWait = res;
    APP.deleteOriginals(JSON.stringify(ok.map(it => ({ id: String(it.id), uri: it.src }))));
  });
  let freed = 0, n = 0;
  for (const it of ok) if ((r.deleted || []).includes(String(it.id))) { it.origDeleted = true; freed += it.file.size - it.out.size; n++; render(it); }
  const failed = (r.failed || []).length;
  if (n) toast(`🗑 اتمسح ${nFiles(n)} أصلي · وفّرت ${fmtSize(freed)} من الموبايل` + (failed ? ` · ${nFiles(failed)} مقدرتش أمسحهم` : ""), 5000);
  else if (failed) toast("متمسحش حاجة (يمكن رفضت، أو امسحهم بإيدك من الاستوديو)", 5000);
  refreshBar();
}
if (localStorage.khafeefDel === "1") $("#delorig").checked = true;
$("#delorig").addEventListener("change", e => {
  localStorage.khafeefDel = e.target.checked ? "1" : "0";
  if (e.target.checked) toast("الأصلي هيتمسح بس بعد ما النسخة المضغوطة تتحفظ، وأندرويد هيسألك الأول", 4500);
});
window.onSavePerm = () => toast("تمام، دوس احفظ تاني");
window.appBack = () => { const m = document.querySelector(".item video,.item audio"); if (m) { m.remove(); return true; } return false; };
async function checkUpdate() {
  try {
    const v = await (await fetch("https://ahmedamgod.github.io/khafeef/version.json?t=" + Date.now(), { cache: "no-store" })).json();
    if (v.versionCode > APP.versionCode()) {
      const c = $("#app");
      c.innerHTML = `<b>فيه نسخة جديدة (${esc(String(v.versionName))})</b><span>${esc((v.notes || [])[0] || "")}</span><button class="btn main" id="upd">حدّث التطبيق</button>`;
      c.hidden = false;
      $("#upd").onclick = () => APP.openUrl(APK_URL);
    }
  } catch {}
}
if (APP) {
  document.documentElement.classList.add("app");
  $("#all").textContent = "احفظ الكل";
  takeShared();
  checkUpdate();
} else {
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  if (/Android/i.test(navigator.userAgent)) {
    const c = $("#app");
    c.innerHTML = `<b>📱 فيه تطبيق أندرويد</b><span>بيشتغل من غير نت، بيحفظ في الاستوديو على طول، وتقدر تبعتله الفيديو من "Share".</span><a class="btn main" href="${APK_URL}">حمّل التطبيق</a>`;
    c.hidden = false;
  }
}
window._khafeef = { items, addFiles }; // for tests
