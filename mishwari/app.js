/* مشواري — يحسب وقت ركوب العربية، دخول الموقع، الخروج منه، والرجوع. كل ضغطة بتاخد صورة مختوم عليها الوقت.
 * كل البيانات على الموبايل (IndexedDB): store "shifts" = الأيام، store "photos" = الصور (Blob).
 * shift = {id, date:"YYYY-MM-DD" (يوم ركوب العربية), ev:{ride,in,out,home: {t:ms, photo:id|null}}, done:bool, manual:bool}
 */
"use strict";
const $ = s => document.querySelector(s);
const STEPS = [
  { k: "ride", lbl: "ركبت العربية", short: "ركبت", ic: "🚐", state: "في الطريق للموقع", col: "#ffb020", cls: "" },
  { k: "in",   lbl: "دخلت الموقع",  short: "الموقع", ic: "🏗️", state: "جوّه الموقع", col: "#22c55e", cls: "go2" },
  { k: "out",  lbl: "طلعت من الموقع", short: "طلعت", ic: "🚪", state: "راجع من الموقع", col: "#ef4444", cls: "go3" },
  { k: "home", lbl: "نزلت من العربية", short: "وصلت", ic: "🏠", state: "خلّصت اليوم 👏", col: "#3b82f6", cls: "go4" }
];
const DAYS = ["الأحد", "الاتنين", "التلات", "الأربع", "الخميس", "الجمعة", "السبت"];
const MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const DEF = { salary: 20000, days: 30, friMult: 1, cycle: 1, due: "", photo: true, front: false, loc: false, hours: 8, otMult: 1, gkey: "" };
let S = Object.assign({}, DEF, JSON.parse(localStorage.getItem("mishwari_set") || "{}"));
const saveS = () => localStorage.setItem("mishwari_set", JSON.stringify(S));

/* ---------- IndexedDB ---------- */
let _db;
function db() {
  if (_db) return Promise.resolve(_db);
  return new Promise((res, rej) => {
    const r = indexedDB.open("mishwari", 3); // v2: + "money" (فلوسي), v3: + "dues" (اللي عليّا)
    r.onupgradeneeded = () => { for (const n of ["shifts", "photos", "money", "dues"]) if (!r.result.objectStoreNames.contains(n)) r.result.createObjectStore(n, { keyPath: "id" }); };
    r.onsuccess = () => res(_db = r.result); r.onerror = () => rej(r.error);
  });
}
function tx(store, mode, fn) {
  return db().then(d => new Promise((res, rej) => {
    const t = d.transaction(store, mode), s = t.objectStore(store); let out;
    const q = fn(s); if (q) q.onsuccess = () => out = q.result;
    t.oncomplete = () => res(out); t.onerror = () => rej(t.error);
  }));
}
const dbAll = st => tx(st, "readonly", s => s.getAll());
const dbGet = (st, id) => tx(st, "readonly", s => s.get(id));
const dbPut = (st, v) => tx(st, "readwrite", s => s.put(v));
const dbDel = (st, id) => tx(st, "readwrite", s => s.delete(id));

/* ---------- helpers ---------- */
const pad = n => String(n).padStart(2, "0");
const ymd = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const parseYmd = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
function tm(t) { const d = new Date(t); let h = d.getHours(); const ap = h < 12 ? "ص" : "م"; h = h % 12 || 12; return h + ":" + pad(d.getMinutes()) + " " + ap; }
function hhmm(t) { const d = new Date(t); return pad(d.getHours()) + ":" + pad(d.getMinutes()); }
function clock(ms) { ms = Math.max(0, ms); const s = Math.floor(ms / 1000); return pad(Math.floor(s / 3600)) + ":" + pad(Math.floor(s / 60) % 60) + ":" + pad(s % 60); }
function dur(ms) { if (ms == null || ms < 0) return "—"; const m = Math.round(ms / 60000), h = Math.floor(m / 60); return h ? h + " س " + (m % 60) + " د" : m + " د"; }
const hrs = ms => (ms / 3600000).toFixed(1);
const money = n => Math.round(n).toLocaleString("en-US");
const dayName = s => DAYS[parseYmd(s).getDay()];
const isFri = s => parseYmd(s).getDay() === 5;
const daily = () => S.salary / (S.days || 30);
// الشغل = من ساعة ما تدخل الموقع لحد ما تطلع منه. أول S.hours ساعات عادي، أي زيادة = إضافي (ساعة الإضافي = سعر الساعة × S.otMult)
const workMs = () => (S.hours || 8) * 3600000;
const otOf = site => Math.max(0, (site || 0) - workMs());
const hourRate = () => daily() / (S.hours || 8) * (S.otMult || 1);
function toast(m) { const t = $("#toast"); t.textContent = m; t.classList.add("on"); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove("on"), 2200); }
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

/* durations of one shift (live if not finished) */
function calc(sh, now) {
  const e = sh.ev, g = k => e[k] && e[k].t, live = !sh.done ? now : null;
  const seg = (a, b) => g(a) == null ? null : g(b) != null ? g(b) - g(a) : (live && nextKey(sh) === b ? live - g(a) : null);
  const to = seg("ride", "in"), site = seg("in", "out"), back = seg("out", "home");
  const first = g("ride") ?? g("in"), last = g("home") ?? g("out") ?? g("in") ?? (live || null);
  const total = first != null && last != null ? (sh.done ? last : (live || last)) - first : null;
  return { to, site, back, total };
}
// the step after the last one recorded (a step he forgot stays empty, it doesn't block the next ones)
const nextKey = sh => { let n = 0; STEPS.forEach((s, i) => { if (sh.ev[s.k]) n = i + 1; }); return n < STEPS.length ? STEPS[n].k : null; };
const idx = k => STEPS.findIndex(s => s.k === k);

/* ---------- state ---------- */
let shifts = [], photoURLs = {}, active = null, moneyList = [];
/** A voice note that says «سلفة» = an advance: money you got that comes off the salary (even if said on 💸). */
const isAdvance = m => /سلف/.test((m.text || "") + " " + (m.note || ""));
/* Words → a finer spending kind (Gemini only knows the big ones). First match wins, so تسالي/مشروبات come before أكل. */
const CAT_WORDS = [
  ["smoke", "سجاير سجائر سيجاره سيجارة سجاره دخان معسل شيشه ولاعه"],
  ["snacks", "لب سوداني شيبسي شبسي بسكوت بسكويت شوكولاته شكولاته شوكولا تسالي حلويات حلاوه حلويات ايسكريم جيلاتي كيك كيكه فشار ترمس سناكس مقرمشات بونبون لبان"],
  ["drinks", "شاي قهوه نسكافيه كابتشينو بيبسي كولا كوكاكولا سفن سبرايت مياه ميه عصير عصاير مشروب مشروبات ريدبول كانز حاجه_ساقعه"],
  ["food", "اكل فطار فطور غدا غدي عشا عشاء فول طعميه كشري حواوشي فراخ لحمه سندوتش سندوتشات ساندوتش بيتزا كبده شاورما عيش جبنه بيض مطعم وجبه وجبات برجر كفته مكرونه رز"],
  ["transport", "مواصلات تاكسي اوبر كريم بنزين سولار ميكروباص توكتوك مترو اتوبيس اجره عربيه موقف تذكره قطر قطار"],
  ["bills", "شحن كارت رصيد باقه فاتوره كهربا كهرباء نت انترنت"],
  ["health", "دوا دواء ادويه صيدليه دكتور كشف مستشفي تحاليل علاج"],
  ["clothes", "هدوم لبس قميص بنطلون جزمه كوتشي شراب تيشيرت جاكت"],
  ["work", "تصوير ورق طباعه ادوات عده معدات خوذه جوانتي قلم اقلام"],
  ["family", "ماما بابا امي ابويا اخويا اختي مراتي العيال الاولاد عيالي العيله"],
  ["home", "البيت ايجار غاز منظفات خضار خضره فاكهه طلبات"]
].map(([c, w]) => [c, new Set(w.split(" ").map(x => x.replace(/_/g, " ")))]);
const norm = t => String(t || "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/[ًٌٍَُِّْـ]/g, "");
function guessCat(t) {
  const ws = norm(t).split(/[^\u0600-\u06FFa-z0-9]+/i).filter(Boolean), all = norm(t);
  for (const [c, set] of CAT_WORDS) for (const w of ws) {
    for (const v of [w, w.replace(/^و/, ""), w.replace(/^(وال|بال|لل|ال|فال)/, ""), w.replace(/^و?(ال)?/, "")]) if (v && set.has(v)) return c;
  }
  if (/حاجه ساقعه/.test(all)) return "drinks";
  return null;
}
/** Paid for the company (they give it back): «الشركة» in what you said / wrote. */
const forCompany = m => /شرك/.test(norm((m.text || "") + " " + (m.note || "")));
/** Voice notes: sort them better (advance, company, finer kind). Not after you edited it yourself. */
const isGam3eya = m => /جمعي/.test(norm((m.text || "") + " " + (m.note || "")));
function autoSort(m) {
  if (!m.w) { const w = guessWal(m); if (w) m.w = w; } // «دفعت بفودافون كاش» → that wallet
  if (lentTo(m)) { m.kind = "out"; m.cat = "lent"; m.co = 0; return m; } // «سلفت محمود 500» = I lent it (the hint asks to track it)
  if (isAdvance(m)) { m.kind = "in"; m.cat = "advance"; return m; }
  // جمعية paid = taken off the salary (not your pocket); جمعية got = money in
  if (isGam3eya(m)) { if (m.kind === "in") m.cat = "gam3eya"; else { m.kind = "ded"; m.cat = "gam3eya"; m.co = 0; } return m; }
  const t = (m.text || "") + " " + (m.note || "");
  if (m.kind === "in") { if (forCompany(m)) m.cat = "refund"; return m; }
  if (m.kind === "out") { m.co = forCompany(m) ? 1 : 0; const g = guessCat(t); if (g) m.cat = g; }
  return m;
}
async function load() {
  const all = await dbAll("money");
  for (const m of all) if (m.voice && !m.manual && (m.cv || 0) < 2) { autoSort(m); m.cv = 2; await dbPut("money", m); }
  // he said: a جمعية comes off the salary, not out of the pocket → any «جمعية» spending (voice or typed) becomes a salary deduction, once
  for (const m of all) if ((m.cv || 0) < 3) { if (m.kind === "out" && !m.due && isGam3eya(m)) { m.kind = "ded"; m.cat = "gam3eya"; m.co = 0; } m.cv = 3; await dbPut("money", m); }
  moneyList = all.sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id));
  shifts = (await dbAll("shifts")).sort((a, b) => (b.date + startT(b)).localeCompare(a.date + startT(a)));
  active = shifts.find(s => !s.done) || null;
  dues = (await dbAll("dues")).sort((a, b) => a.id.localeCompare(b.id));
}
const startT = s => String((s.ev.ride || s.ev.in || s.ev.out || s.ev.home || { t: 0 }).t).padStart(15, "0");
async function photoURL(id) {
  if (!id) return null; if (photoURLs[id]) return photoURLs[id];
  const p = await dbGet("photos", id); if (!p) return null;
  return photoURLs[id] = URL.createObjectURL(p.blob);
}

/* ---------- main action ---------- */
let busy = false;
// want = a step from a home-screen button (?do=ride|in|out|home); none = the next step (the big button)
// the shift a step at time t goes to: the open one, unless it's «ركبت» on a new day (then the old one gets closed)
function shiftFor(k, t) { return active && !(k === "ride" && active.date !== ymd(new Date(t))) ? active : null; }
function stepError(k, t) {
  const sh = shiftFor(k, t), step = STEPS.find(s => s.k === k); if (!sh) return null;
  if (sh.ev[k]) return "«" + step.lbl + "» متسجلة خلاص الساعة " + tm(sh.ev[k].t);
  if (idx(k) < idx(nextKey(sh))) return "سجلت خطوة بعد «" + step.lbl + "» خلاص — عدّلها من السجل";
  return null;
}
/** Save step k at time t (+ photo {id, blob}). Used by the big button and by steps pressed on the lock screen. */
/** The bubble's ✓ → time picker: move step k of the shift that has it nearest to t (within 20 h). */
async function fixStep(k, t) {
  let best = null;
  for (const s of shifts) if (s.ev[k] && Math.abs(s.ev[k].t - t) < 20 * 3600e3 && (!best || Math.abs(s.ev[k].t - t) < Math.abs(best.ev[k].t - t))) best = s;
  if (!best) return false;
  best.ev[k] = Object.assign({}, best.ev[k], { t, fixed: 1 });
  await dbPut("shifts", best); await load(); return true;
}
async function record(k, t, photo) {
  if (stepError(k, t)) return false;
  let sh = shiftFor(k, t);
  if (!sh) {
    if (active) { active.done = true; await dbPut("shifts", active); }
    sh = { id: "s" + t, date: ymd(new Date(t)), ev: {}, done: false };
  }
  if (photo) await dbPut("photos", { id: photo.id, blob: photo.blob, t, step: k, shift: sh.id });
  sh.ev[k] = { t, photo: photo ? photo.id : null };
  if (k === "home") sh.done = true;
  await dbPut("shifts", sh);
  await load();
  return true;
}
// want = a step from a home-screen icon (?do=ride|in|out|home); none = the next step (the big button)
async function press(want) {
  if (busy) return; busy = true;
  try {
    const k = STEPS.some(s => s.k === want) ? want : (shiftFor("in", Date.now()) ? nextKey(active) : "ride"), step = STEPS.find(s => s.k === k);
    const err = stepError(k, Date.now()); if (err) { toast(err); return; }
    let photo = null;
    if (S.photo) {
      const r = await camera(step);
      if (r === undefined) return; // cancelled
      photo = r;
    }
    const t = photo ? photo.t : Date.now();
    if (!(await record(k, t, photo))) return toast(stepError(k, t) || "ماتسجلش");
    if (navigator.vibrate) navigator.vibrate(60);
    toast(step.ic + " " + step.lbl + " — " + tm(t));
    renderAll();
  } finally { busy = false; }
}
/** Android app: steps pressed on the lock-screen bar / widget wait in the app (StepService) → bring them in. */
async function importQueue() {
  if (!window.MishwariApp || !MishwariApp.takeQueue || importQueue.on) return 0;
  importQueue.on = true; let n = 0, moneyN = 0;
  try {
    const q = JSON.parse(MishwariApp.takeQueue() || "[]").sort((a, b) => (a.at || a.t) - (b.at || b.t)), done = [];
    for (const e of q) {
      if (e.edit) { if (await fixStep(e.k, e.t)) n++; done.push(e.at); continue; } // ✓ in the bubble = new time for that step
      let photo = null;
      if (e.photo) { try { const d = MishwariApp.photoData(e.photo); if (d) photo = { id: "p" + e.t, blob: await (await fetch(d)).blob() }; } catch (x) {} }
      if (await record(e.k, e.t, photo)) n++;
      done.push(e.t);
    }
    if (done.length) MishwariApp.doneQueue(JSON.stringify(done));
    // money written from voice notes (Voice.java) → «فلوسي»
    if (MishwariApp.takeMoney) {
      const mq = JSON.parse(MishwariApp.takeMoney() || "[]"), mdone = []; let mn = 0;
      for (const e of mq) {
        const id = "m" + e.t;
        if (!moneyList.some(x => x.id === id)) {
          let audio = null;
          if (e.file) { try { const d = MishwariApp.voiceData(e.file); if (d) { audio = "a" + e.t; await dbPut("photos", { id: audio, blob: await (await fetch(d)).blob(), t: e.t, step: "voice" }); } } catch (x) {} }
          let cat = (KINDS[e.kind] || KINDS.out).cats.some(c => c[0] === e.cat) ? e.cat : "other", kind = e.kind === "in" ? "in" : "out";
          await dbPut("money", autoSort({ id, date: ymd(new Date(e.t)), kind, cat, cv: 3, amount: +e.amount || 0, note: e.reason || "", text: e.text || "", audio, voice: 1 }));
          mn++;
        }
        mdone.push(e.t);
      }
      if (mdone.length) { MishwariApp.doneMoney(JSON.stringify(mdone)); await load(); }
      if (mn) { toast("🎙️ اتكتب " + mn + (mn === 1 ? " تسجيل" : " تسجيلات") + " في فلوسي"); moneyN = mn; }
    }
    if (n) toast("🔒 اتسجل " + n + (n === 1 ? " خطوة" : " خطوات") + " من شاشة القفل" + (moneyN ? " + 🎙️ " + moneyN + " فلوس بالصوت" : ""));
  } catch (e) {} finally { importQueue.on = false; }
  return n + moneyN;
}
window.mishwariImport = () => importQueue().then(n => { if (n || view_ === "money") renderAll(); });
async function undo() {
  if (!active) return;
  const ks = STEPS.map(s => s.k).filter(k => active.ev[k]); const k = ks.pop(); if (!k) return;
  if (!confirm("تلغي «" + STEPS.find(s => s.k === k).lbl + "» الساعة " + tm(active.ev[k].t) + "؟")) return;
  if (active.ev[k].photo) await dbDel("photos", active.ev[k].photo);
  delete active.ev[k];
  if (!ks.length) await dbDel("shifts", active.id); else await dbPut("shifts", active);
  await load(); renderAll();
}
async function closeDay() {
  if (!active || !confirm("تقفل اليوم ده من غير «نزلت من العربية»؟")) return;
  active.done = true; await dbPut("shifts", active); await load(); renderAll();
}

/* ---------- camera + stamp ---------- */
let stream = null, facing = null;
function camera(step) {
  return new Promise(async resolve => {
    const cam = $("#cam"), v = $("#camV");
    $("#camLbl").textContent = step.ic + " " + step.lbl;
    const tick = () => $("#camTime").textContent = tm(Date.now());
    tick(); const iv = setInterval(tick, 1000);
    let camNav = null;
    let fin = false; // closing the back entry calls done(undefined) again → ignored
    const done = r => { if (fin) return; fin = true; clearInterval(iv); stopCam(); cam.hidden = true; if (camNav && !camNav.done) navClose(camNav); resolve(r); };
    if (facing == null) facing = S.front ? "user" : "environment";
    const loc = S.loc ? getLoc() : Promise.resolve(null);
    const start = async () => {
      stopCam();
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
      v.srcObject = stream; cam.classList.toggle("mirror", facing === "user");
      await v.play().catch(() => {});
    };
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw 0;
      cam.hidden = false; camNav = navOpen(() => done(undefined)); await start();
    } catch (e) {
      cam.hidden = true; clearInterval(iv); if (camNav && !camNav.done) navClose(camNav);
      return resolve(await filePhoto(step, loc)); // fallback: phone camera app
    }
    $("#camShot").onclick = async () => {
      if (!v.videoWidth) return;
      const t = Date.now(); document.body.insertAdjacentHTML("beforeend", '<div class="flash"></div>');
      setTimeout(() => { const f = document.querySelector(".flash"); f && f.remove(); }, 400);
      const blob = await stampImg(v, v.videoWidth, v.videoHeight, step, t, await withTimeout(loc, 1500), facing === "user");
      done({ id: "p" + t, blob, t });
    };
    $("#camFlip").onclick = async () => { facing = facing === "user" ? "environment" : "user"; try { await start(); } catch (e) { toast("مفيش كاميرا تانية"); } };
    $("#camSkip").onclick = () => done(null);
    $("#camX").onclick = () => done(undefined);
  });
}
function stopCam() { if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; }
function filePhoto(step, loc) {
  return new Promise(resolve => {
    const inp = $("#camFile"); inp.value = "";
    inp.onchange = async () => {
      const f = inp.files[0]; if (!f) return resolve(null);
      const t = Date.now(), img = new Image(); img.src = URL.createObjectURL(f);
      await img.decode().catch(() => {});
      resolve({ id: "p" + t, blob: await stampImg(img, img.naturalWidth, img.naturalHeight, step, t, await withTimeout(loc, 1500)), t });
    };
    inp.click();
    // لو قفل الكاميرا من غير صورة، نسجل الوقت بدون صورة
    window.addEventListener("focus", () => setTimeout(() => { if (!inp.files.length) resolve(null); }, 1200), { once: true });
  });
}
const withTimeout = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r(null), ms))]);
function getLoc() {
  return new Promise(r => {
    if (!navigator.geolocation) return r(null);
    navigator.geolocation.getCurrentPosition(p => r(p.coords), () => r(null), { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 });
  });
}
async function stampImg(src, w, h, step, t, loc, mirror) {
  const max = 1280, sc = Math.min(1, max / Math.max(w, h)), W = Math.round(w * sc), H = Math.round(h * sc);
  const c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d");
  if (mirror) { x.translate(W, 0); x.scale(-1, 1); }
  x.drawImage(src, 0, 0, W, H); x.setTransform(1, 0, 0, 1, 0, 0);
  try { await document.fonts.load("900 40px Cairo", "١٢:٠٠ ركبت"); } catch (e) {}
  const u = Math.min(W, H) / 100, d = new Date(t), band = u * 30;
  const g = x.createLinearGradient(0, H - band * 1.3, 0, H); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(.35, "rgba(0,0,0,.65)"); g.addColorStop(1, "rgba(0,0,0,.85)");
  x.fillStyle = g; x.fillRect(0, H - band * 1.3, W, band * 1.3);
  x.fillStyle = step.col; x.fillRect(0, H - u * 1.2, W, u * 1.2);
  x.direction = "rtl"; x.textAlign = "right"; x.textBaseline = "alphabetic";
  const R = W - u * 4;
  x.fillStyle = "#fff"; x.font = "900 " + (u * 11) + "px Cairo, sans-serif";
  x.fillText(tm(t), R, H - u * 13);
  x.font = "800 " + (u * 5) + "px Cairo, sans-serif"; x.fillStyle = step.col;
  x.fillText(step.ic + " " + step.lbl, R, H - u * 25);
  x.fillStyle = "#e5e7eb"; x.font = "700 " + (u * 4) + "px Cairo, sans-serif";
  x.fillText(DAYS[d.getDay()] + " " + d.getDate() + " " + MONTHS[d.getMonth()] + " " + d.getFullYear() + "  •  " + pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds()), R, H - u * 5.5);
  x.textAlign = "left"; x.direction = "ltr"; x.font = "800 " + (u * 3.6) + "px Cairo, sans-serif"; x.fillStyle = "rgba(255,255,255,.75)";
  x.fillText("مشواري", u * 4, H - u * 5.5);
  if (loc) { x.font = "600 " + (u * 3) + "px Cairo, sans-serif"; x.fillText("📍 " + loc.latitude.toFixed(5) + ", " + loc.longitude.toFixed(5), u * 4, H - u * 11); }
  return new Promise(r => c.toBlob(r, "image/jpeg", .82));
}

/* ---------- render: home ---------- */
// Android app: tell the home-screen widget what's done and what's next (MainActivity's window.MishwariWidget)
function syncWidget() {
  if (!window.MishwariWidget) return;
  const sh = active || shifts.find(s => s.date === ymd(new Date()));
  const times = {}; if (sh) for (const s of STEPS) if (sh.ev[s.k]) times[s.k] = hhmm(sh.ev[s.k].t);
  const st = JSON.stringify({ next: active ? nextKey(active) : "ride", day: sh ? sh.date : "", done: !active, times,
    photo: S.photo, front: S.front, qphoto: S.qphoto !== false, lockbar: S.lockbar !== false, gkey: S.gkey || "", cash: cashNow() });
  if (st !== syncWidget.last) { syncWidget.last = st; try { MishwariWidget.state(st); } catch (e) {} }
}
function renderHome() {
  syncWidget();
  const now = Date.now(), sh = active, k = sh ? nextKey(sh) : "ride";
  const step = STEPS.find(s => s.k === k);
  const lastK = sh ? STEPS.map(s => s.k).filter(x => sh.ev[x]).pop() : null;
  const lastS = lastK && STEPS.find(s => s.k === lastK);
  const hero = $("#hero");
  hero.style.setProperty("--stc", lastS ? lastS.col : "#8c99b5");
  $("#stateLbl").textContent = lastS ? lastS.state : "مستني تبدأ يومك";
  $("#timer").textContent = lastS ? clock(now - sh.ev[lastK].t) : "00:00:00";
  $("#sinceLbl").textContent = lastS ? "من " + tm(sh.ev[lastK].t) + (sh.ev.ride && lastK !== "ride" ? " • من ساعة ما ركبت: " + dur(now - sh.ev.ride.t) : "") : (S.due ? "المطلوب توصل الموقع " + tm(parseYmd(ymd(new Date())).getTime() + toMin(S.due) * 60000) : "دوس الزرار أول ما تركب العربية");
  $("#stepsBar").innerHTML = STEPS.map(s => {
    const e = sh && sh.ev[s.k], cls = e ? "done" : s.k === k ? "cur" : "";
    return `<div class="st ${cls}"><i>${s.ic}</i>${s.short}<span class="t">${e ? hhmm(e.t) : ""}</span></div>`;
  }).join("");
  const b = $("#mainBtn"); b.className = "big " + step.cls; $("#mainIc").textContent = step.ic; $("#mainTx").textContent = step.lbl;
  $("#undoBtn").hidden = !sh; $("#editBtn").hidden = !(sh || shifts.find(s => s.date === ymd(new Date())));
  $("#stepsBar").querySelectorAll(".st").forEach(x => x.onclick = editToday);
  $("#closeBtn").hidden = !(sh && sh.ev.out);

  // today = active shift, else last shift that started today
  const today = sh || shifts.find(s => s.date === ymd(new Date()));
  const c = today ? calc(today, now) : {};
  const otT = c.site != null ? otOf(c.site) : null;
  $("#todayStats").innerHTML = [["🚐 رايح", c.to], ["🏗️ الشغل", c.site], ["⏱️ إضافي", otT], ["🏠 راجع", c.back]]
    .map(([l, v]) => `<div class="stat${l.includes("إضافي") && v > 0 ? " ot" : ""}"><small>${l}</small><b>${l.includes("إضافي") && v === 0 ? "0" : dur(v)}</b></div>`).join("");
  const tag = $("#todayTag");
  if (today && isFri(today.date)) { tag.className = "tag fri"; tag.textContent = "جمعة — يوم إضافي ✨"; }
  else { const lt = today && lateness(today); tag.className = "tag" + (lt ? lt.cls : ""); tag.textContent = lt ? lt.txt : DAYS[new Date().getDay()]; }
  renderTimeline(today, $("#timeline"), now);
  $("#homeMoney").innerHTML = moneyHTML(period(new Date()), true);
  duesHome();
}
const toMin = s => { const [h, m] = s.split(":").map(Number); return h * 60 + m; };
function lateness(sh) {
  if (!S.due || !sh.ev.in) return null;
  const d = new Date(sh.ev.in.t), diff = d.getHours() * 60 + d.getMinutes() - toMin(S.due);
  if (diff > 0) return { cls: " bad", txt: "اتأخرت " + dur(diff * 60000) };
  return { cls: " ok", txt: diff === 0 ? "وصلت في المعاد" : "وصلت بدري " + dur(-diff * 60000) };
}
async function renderTimeline(sh, el, now) {
  if (!sh) { el.innerHTML = '<div class="empty">لسه مفيش حاجة النهارده.<br>أول ما تركب العربية دوس الزرار اللي فوق 👆</div>'; return; }
  const c = calc(sh, now), durs = { ride: ["الطريق للموقع", c.to], in: ["في الموقع", c.site], out: ["الطريق للبيت", c.back] };
  let h = "";
  for (const s of STEPS) {
    const e = sh.ev[s.k]; if (!e) continue;
    h += `<div class="ev"><div class="eic">${s.ic}</div><div class="ebody"><b>${s.lbl}</b><small>${dayName(ymd(new Date(e.t)))} ${new Date(e.t).getDate()} ${MONTHS[new Date(e.t).getMonth()]}</small></div>
      <div class="et">${tm(e.t)}</div>${e.photo ? `<img data-ph="${e.photo}" alt="">` : ""}</div>`;
    if (durs[s.k] && durs[s.k][1] != null) h += `<div class="dur">⏳ ${durs[s.k][0]}: ${dur(durs[s.k][1])}${sh.ev[STEPS[STEPS.indexOf(s) + 1].k] ? "" : " (لسه شغال)"}</div>`;
  }
  el.innerHTML = h;
  fillPhotos(el);
}
async function fillPhotos(el) {
  for (const im of el.querySelectorAll("img[data-ph]")) {
    const u = await photoURL(im.dataset.ph); if (u) { im.src = u; im.onclick = () => view(u); } else im.remove();
  }
}
let viewNav = null;
function view(u) { $("#viewerImg").src = u; $("#viewer").hidden = false; viewNav = navOpen(() => { $("#viewer").hidden = true; }); }

/* ---------- money / periods ---------- */
function period(ref) {
  const c = Math.min(28, Math.max(1, S.cycle | 0 || 1));
  let y = ref.getFullYear(), m = ref.getMonth(); if (ref.getDate() < c) m--;
  const from = new Date(y, m, c), to = new Date(y, m + 1, c - 1);
  return { from, to, a: ymd(from), b: ymd(to), title: c === 1 ? MONTHS[from.getMonth()] + " " + from.getFullYear() : `${c} ${MONTHS[from.getMonth()]} ← ${c - 1 || ""} ${MONTHS[to.getMonth()]}` };
}
function stats(p) {
  const list = shifts.filter(s => s.date >= p.a && s.date <= p.b), now = Date.now();
  let site = 0, travel = 0, away = 0, fri = 0, days = 0, arr = [], late = 0, ot = 0;
  const per = {};
  for (const s of list) {
    const c = calc(s, now);
    ot += otOf(c.site);
    site += c.site || 0; travel += (c.to || 0) + (c.back || 0); away += c.total || 0;
    if (!per[s.date]) { per[s.date] = 0; days++; if (isFri(s.date)) fri++; }
    per[s.date] += c.site || 0;
    if (s.ev.in) { const d = new Date(s.ev.in.t); arr.push(d.getHours() * 60 + d.getMinutes()); const lt = lateness(s); if (lt && lt.cls === " bad") late++; }
  }
  const avgIn = arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : null;
  return { list, site, travel, away, fri, days, normal: days - fri, per, avgIn, late, ot };
}
function moneyHTML(p, short) {
  const st = stats(p), w = workMoney(p, st);
  return `<div class="mt">${short ? "المتوقع للشهر ده (" + esc(p.title) + ")" : "المرتب المتوقع"}</div>
    <div class="mv">${money(w.full)} <small>جنيه</small></div>
    <div class="ml"><span>المرتب الأساسي</span><span>${money(S.salary)}</span></div>
    <div class="ml"><span>إضافي الجمعة (${st.fri} × ${money(daily() * (S.friMult || 1))})</span><span>+ ${money(w.extra)}</span></div>
    <div class="ml"><span>⏱️ ساعات إضافي (${hrs(st.ot)} س × ${money(hourRate())})</span><span>+ ${money(w.otPay)}</span></div>
    ${w.bonus ? `<div class="ml"><span>🎁 مكافآت وحوافز</span><span>+ ${money(w.bonus)}</span></div>` : ""}
    ${w.ded ? `<div class="ml"><span>✂️ خصومات</span><span>− ${money(w.ded)}</span></div>` : ""}
    ${w.passed < w.total ? `<div class="ml"><span>المستحق لحد النهارده (${w.passed} يوم)</span><span>${money(w.expected)}</span></div>` : ""}
    ${w.got ? `<div class="ml"><span>💼 استلمت من الشغل (مرتب + سلف)</span><span>− ${money(w.got)}</span></div>` : ""}
    <div class="ml"><span><b>الباقي ليك عندهم</b></span><span><b>${money(w.left)}</b></span></div>
    ${netHTML(p, w, true)}
    ${cashNow() != null ? `<div class="ml"><span>💵 معاك دلوقتي</span><span>${money(cashNow())}</span></div>` : ""}
    ${short ? "" : `<div class="ml"><span>اليوم بـ</span><span>${daily().toFixed(2)} جنيه</span></div>`}`;
}

/* ---------- فلوسي: money in / out / deductions ----------
 * store "money": {id, date:"YYYY-MM-DD", kind:"in"|"out"|"ded", cat, amount, note}
 * in  = فلوس دخلت (salary / advance / bonus count as "from work"), out = مصروف, ded = خصم من المرتب (lowers what work owes you). */
const KINDS = {
  in: { lbl: "فلوس دخلت", ic: "➕", col: "var(--ok)", cats: [["salary", "💼 مرتب"], ["advance", "🤝 سلفة (من المرتب)"], ["refund", "🏢 الشركة رجّعتلي"], ["bonus", "🎁 مكافأة/حافز"], ["loan", "🤲 استلفت من حد"], ["lentback", "💰 رجّعلي سلفة"], ["gam3eya", "👥 قبضت جمعية"], ["other", "💰 دخل تاني"]] },
  out: { lbl: "مصروف", ic: "➖", col: "#f87171", cats: [["food", "🍔 أكل"], ["drinks", "☕ مشروبات"], ["snacks", "🍿 تسالي"], ["transport", "🚕 مواصلات"], ["smoke", "🚬 سجاير"],
    ["bills", "📱 شحن وفواتير"], ["work", "🧰 حاجات للشغل"], ["health", "💊 علاج ودوا"], ["clothes", "👕 لبس"], ["home", "🏠 البيت"], ["family", "👨‍👩‍👧 العيلة"], ["dues", "📋 سداد (سلفة/جمعية/قسط)"], ["lent", "💰 سلّفت حد"], ["other", "🧾 تانية"]] },
  ded: { lbl: "خصم من المرتب", ic: "✂️", col: "var(--ac)", cats: [["absence", "🚫 غياب"], ["late", "⏰ تأخير"], ["penalty", "⚠️ جزاء"], ["insurance", "🏥 تأمينات"], ["gam3eya", "👥 جمعية"], ["other", "✂️ تاني"]] }
};
const WORK_CATS = ["salary", "advance", "bonus", "refund"];
const catLbl = (k, c) => ((KINDS[k] || KINDS.out).cats.find(x => x[0] === c) || ["", c])[1];
function workMoney(p, st) {
  const list = moneyList.filter(m => m.date >= p.a && m.date <= p.b), sum = f => list.filter(f).reduce((a, m) => a + (+m.amount || 0), 0);
  const auto = salDed(p, list), autoDed = auto.reduce((a, x) => a + x.amount, 0), dedG = sum(m => m.kind === "ded" && m.cat === "gam3eya"), dedM = sum(m => m.kind === "ded") - dedG;
  const extra = st.fri * daily() * (S.friMult || 1), bonus = sum(m => m.kind === "in" && m.cat === "bonus"), ded = dedM + dedG + autoDed;
  const otPay = st.ot / 3600000 * hourRate();
  // the salary builds up day by day: days of this month that passed so far (today included) × the daily rate
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const upto = today < p.from ? null : today > p.to ? p.to : today;
  const passed = upto ? Math.round((upto - p.from) / 86400000) + 1 : 0, total = Math.round((p.to - p.from) / 86400000) + 1;
  const base = passed >= total ? S.salary : Math.min(S.salary, passed * daily());
  // bought for the company: what they STILL owe (all months, minus what they gave back) — counted on the current month only
  const cs = coState(), current = p.to >= today, co = current ? cs.left : 0, refund = sum(m => m.kind === "in" && m.cat === "refund");
  const full = S.salary + extra + otPay + bonus - ded + co;
  const expected = base + extra + otPay + bonus - ded + co, got = sum(m => m.kind === "in" && WORK_CATS.includes(m.cat) && m.cat !== "refund");
  const adv = sum(m => m.kind === "in" && m.cat === "advance");
  return { list, auto, dedM, dedG, co, refund, extra, otPay, bonus, ded, expected, full, base, passed, total, got, adv, left: expected - got, inAll: sum(m => m.kind === "in" && m.cat !== "lentback"), outAll: sum(m => m.kind === "out" && m.cat !== "lent") };
}
/** Company money: everything you paid for the company vs what it gave back (oldest paid back first).
 * left = still owed to you, back = ids of the payments already returned. */
function coState() {
  const cos = moneyList.filter(m => m.kind === "out" && m.co).sort((a, b) => mTime(a) - mTime(b));
  let pool = moneyList.filter(m => m.kind === "in" && m.cat === "refund").reduce((a, m) => a + (+m.amount || 0), 0);
  const back = new Set(); let left = 0;
  for (const m of cos) { const a = +m.amount || 0; if (pool >= a - .5) { pool -= a; back.add(m.id); } else { left += a - pool; pool = 0; } }
  return { left, back, extra: pool };
}
/** «الصافي»: the salary still coming this month minus what you owe until the month ends (اللي عليّا). */
function netHTML(p, w, short) {
  if (!owes().length || p.to < new Date(new Date().setHours(0, 0, 0, 0))) return "";
  const end = new Date(p.to.getFullYear(), p.to.getMonth(), p.to.getDate(), 23, 59), u = duesUntil(end), net = w.full - w.got - u.pay + u.get;
  // the list starts from the salary BEFORE what comes off it by itself (جمعية…), so every obligation shows as one line here
  const offSal = w.auto.map(x => ({ d: x.d, amount: x.amount, sal: 1 })).concat(w.dedG ? [{ name: "👥 جمعية", amount: w.dedG, sal: 1 }] : []);
  const sal = w.full - w.got + offSal.reduce((a, x) => a + x.amount, 0), items = offSal.concat(u.items);
  if (short) return `<div class="ml"><span>💚 الصافي آخر الشهر بعد التزاماتك</span><span style="color:${net < 0 ? "#f87171" : "var(--ok)"}">${net < 0 ? "−" : ""}${money(Math.abs(net))}</span></div>`;
  return `<div class="net"><div class="ch"><b>💚 مرتبك بعد ما تخلّص اللي عليك</b><span class="tag">لحد ${p.to.getDate()} ${MONTHS[p.to.getMonth()]}</span></div>
    <div class="ml"><span>💼 المرتب اللي هتقبضه</span><span>${money(sal)}</span></div>
    ${items.map(x => `<div class="ml sub${x.got ? " in" : ""}"><span>${x.name ? x.name : x.got ? "👥 قبض «" + esc(x.d.name) + "»" : DUE_T[x.d.type].ic + " " + esc(x.d.name) + (x.times > 1 ? ` (${x.times} شهور)` : "")}${x.sal ? " <em>من المرتب</em>" : ""}</span><span>${x.got ? "+ " : "− "}${money(Math.abs(x.amount))}</span></div>`).join("")
      || '<div class="ml sub"><span>مفيش التزامات لحد آخر الشهر 👌</span><span></span></div>'}
    <div class="ml big2"><span>هيفضل معاك</span><span style="color:${net < 0 ? "#f87171" : "var(--ok)"}">${net < 0 ? "−" : ""}${money(Math.abs(net))}</span></div>
    ${net < 0 ? '<div class="ml mut"><span>⚠️ التزاماتك أكتر من المرتب الشهر ده</span><span></span></div>' : ""}</div>`;
}
/* Wallets: where the money is. «cash» = in your hand (its count is S.cash at S.cashAt, kept from before wallets);
 * others in S.wal [{id, ic, name, base, at}]. Each money entry has m.w (wallet id, empty = cash);
 * kind "move" = moved m.amount from m.w to m.w2 (withdraw from Vodafone Cash, put cash in InstaPay…): not income, not spending. */
const WAL_T = [["vf", "📱", "فودافون كاش"], ["insta", "⚡", "InstaPay"], ["bank", "🏦", "البنك / الكارت"], ["et", "📲", "اتصالات / أورنج كاش"], ["other", "👛", "محفظة تانية"]];
const WAL_RX = { vf: /فودافون|فودا|محفظه/, insta: /انستا|instapay|insta/i, bank: /بنك|فيزا|كارت|ماكينه|atm|البطاقه/i, et: /اتصالات|اورنج|وي باي|we pay/i };
const mTime = m => +String(m.id).slice(1) || parseYmd(m.date).getTime();
const wallets = () => [{ id: "cash", ic: "💵", name: "كاش في إيدي", base: S.cash, at: S.cashAt || 0 }].concat(S.wal || []);
const walOf = id => wallets().find(x => x.id === (id || "cash")) || wallets()[0];
const isSet = x => x.base != null && x.base !== "";
function walBal(x) {
  if (!isSet(x)) return null; const id = x.id;
  return moneyList.reduce((a, m) => { if (mTime(m) <= (x.at || 0)) return a; const a0 = +m.amount || 0, w = m.w || "cash";
    if (m.kind === "move") return a + (m.w2 === id ? a0 : 0) - (w === id ? a0 : 0);
    if (w !== id) return a; return m.kind === "in" ? a + a0 : m.kind === "out" ? a - a0 : a; }, +x.base);
}
/** Total money you have (all wallets that have a count), null if none. */
function cashNow() { const s = wallets().filter(isSet); return s.length ? s.reduce((a, x) => a + walBal(x), 0) : null; }
/** «دفعت بفودافون كاش» → that wallet, if he has it. */
function guessWal(m) {
  const t = norm((m.text || "") + " " + (m.note || "")); if (!/[^\s]/.test(t)) return "";
  for (const x of S.wal || []) if (t.includes(norm(x.name)) || (WAL_RX[x.t] && WAL_RX[x.t].test(t))) return x.id;
  return "";
}
function setCash(id) {
  const x = walOf(id), b = walBal(x);
  sheet(`<h3>${x.ic} ${esc(x.name)}: فيها كام دلوقتي؟</h3>
    <div class="form"><label>${x.id === "cash" ? "عدّ الفلوس اللي في جيبك" : "افتح المحفظة / التطبيق وشوف الرصيد"}<input type="number" id="cashAmt" inputmode="decimal" class="amt" value="${b == null ? "" : Math.round(b)}" placeholder="0"></label>
    <small class="mut">من دلوقتي أي فلوس تدخل أو تخرج منها هتتحسب عليها لوحدها. لو حسيت إنها مش مظبوطة، اكتب الرقم الصح تاني.</small></div>
    <div class="btns"><button class="btn pri" id="cashOk">💾 حفظ</button>${x.id !== "cash" ? '<button class="btn dan" id="walDel">🗑️ شيلها</button>' : ""}</div><button class="btn wide" id="cashNo">إغلاق</button>`);
  $("#cashNo").onclick = closeSheet;
  $("#cashOk").onclick = () => {
    const v = parseFloat($("#cashAmt").value);
    if (!(v >= 0)) return toast("اكتب المبلغ");
    if (x.id === "cash") { S.cash = v; S.cashAt = Date.now(); } else { const w = S.wal.find(y => y.id === x.id); w.base = v; w.at = Date.now(); }
    saveS(); closeSheet(); renderAll(); toast("تمام ✅ هحسبهالك أول بأول");
  };
  if ($("#walDel")) $("#walDel").onclick = () => { if (!confirm("تشيل «" + x.name + "»؟ (الفلوس اللي اتسجلت عليها هتتحسب كاش)")) return; S.wal = S.wal.filter(y => y.id !== x.id); saveS(); closeSheet(); renderAll(); };
  setTimeout(() => $("#cashAmt").focus(), 250);
}
function addWallet() {
  let t = "vf";
  const draw = () => { sheet(`<h3>➕ محفظة جديدة</h3>
    <div class="form"><div class="chips">${WAL_T.map(([k, ic, n]) => `<button data-wt="${k}" class="${k === t ? "on" : ""}">${ic} ${n}</button>`).join("")}</div>
      <label>الاسم<input type="text" id="wName" value="${esc(WAL_T.find(x => x[0] === t)[2])}"></label>
      <label>فيها كام دلوقتي؟<input type="number" id="wAmt" inputmode="decimal" class="amt" placeholder="0"></label></div>
    <div class="btns"><button class="btn pri" id="wOk">💾 حفظ</button></div><button class="btn wide" id="wNo">إغلاق</button>`);
    $("#sheet").querySelectorAll("[data-wt]").forEach(b => b.onclick = () => { t = b.dataset.wt; draw(); });
    $("#wNo").onclick = closeSheet;
    $("#wOk").onclick = () => { const n = $("#wName").value.trim(), v = parseFloat($("#wAmt").value);
      if (!n) return toast("اكتب الاسم"); if (!(v >= 0)) return toast("اكتب الرصيد اللي فيها");
      S.wal = (S.wal || []).concat([{ id: "w" + Date.now(), t, ic: WAL_T.find(x => x[0] === t)[1], name: n, base: v, at: Date.now() }]);
      saveS(); closeSheet(); renderAll(); toast("اتضافت ✅"); };
  }; draw();
}
/** «🔁 حوّلت»: from one wallet to another (سحبت من فودافون كاش، حطيت فلوس في InstaPay…). */
function openMove(id) {
  const old = id ? moneyList.find(m => m.id === id) : null, ws = wallets();
  const m = old ? Object.assign({}, old) : { id: "m" + Date.now(), date: ymd(new Date()), kind: "move", cat: "move", w: ws[1] ? ws[1].id : "cash", w2: "cash", amount: "", note: "" };
  const draw = () => { sheet(`<h3>🔁 حوّلت فلوس</h3>
    <div class="form"><div class="wl">من</div><div class="chips">${ws.map(x => `<button data-wf="${x.id}" class="${x.id === (m.w || "cash") ? "on" : ""}">${x.ic} ${esc(x.name)}</button>`).join("")}</div>
      <div class="wl">لـ</div><div class="chips">${ws.map(x => `<button data-wt2="${x.id}" class="${x.id === m.w2 ? "on" : ""}">${x.ic} ${esc(x.name)}</button>`).join("")}</div>
      <label>كام؟<input type="number" id="mvAmt" inputmode="decimal" class="amt" value="${m.amount || ""}" placeholder="0"></label>
      <small class="mut">لو فيه مصاريف سحب/تحويل سجّلها مصروف لوحدها.</small>
      <label>التاريخ<input type="date" id="mvDate" value="${m.date}"></label></div>
    <div class="btns"><button class="btn pri" id="mvOk">💾 حفظ</button>${old ? '<button class="btn dan" id="mvDel">🗑️ مسح</button>' : ""}</div><button class="btn wide" id="mvNo">إغلاق</button>`);
    const keep = () => { m.amount = $("#mvAmt").value; m.date = $("#mvDate").value; };
    $("#sheet").querySelectorAll("[data-wf]").forEach(b => b.onclick = () => { keep(); m.w = b.dataset.wf; draw(); });
    $("#sheet").querySelectorAll("[data-wt2]").forEach(b => b.onclick = () => { keep(); m.w2 = b.dataset.wt2; draw(); });
    $("#mvNo").onclick = closeSheet;
    $("#mvOk").onclick = async () => { keep(); const a = parseFloat(m.amount);
      if (!(a > 0)) return toast("اكتب المبلغ"); if ((m.w || "cash") === m.w2) return toast("اختار محفظتين مختلفين");
      m.amount = a; m.manual = 1; m.note = walOf(m.w).name + " ← " + walOf(m.w2).name;
      await dbPut("money", m); closeSheet(); await load(); renderAll(); toast("اتحوّلت ✅"); };
    if (old) $("#mvDel").onclick = async () => { if (!confirm("تمسح ده؟")) return; await dbDel("money", m.id); closeSheet(); await load(); renderAll(); };
  }; draw();
}
let fRef = new Date();
function renderMoney() {
  const p = period(fRef), st = stats(p), w = workMoney(p, st), bal = w.inAll - w.outAll;
  $("#fTitle").textContent = p.title;
  const cw = cashNow();
  const ws = wallets(), many = ws.length > 1;
  $("#fBal").innerHTML = `<div class="mt">💵 الفلوس اللي معاك دلوقتي${many ? " (كله)" : ""}</div>
    ${cw == null ? `<button class="btn pri wide" data-wal="cash">اكتب معاك كام دلوقتي، وأنا أحسبلك الباقي</button>`
      : `<div class="mv" style="color:${cw < 0 ? "#f87171" : "var(--ok)"}">${cw < 0 ? "−" : ""}${money(Math.abs(cw))} <small>جنيه</small>${many ? "" : ' <button class="link" data-wal="cash">اظبطها</button>'}</div>`}
    ${many ? `<div class="wals">${ws.map(x => { const b = walBal(x);
      return `<button class="wal" data-wal="${x.id}"><i>${x.ic}</i><span>${esc(x.name)}</span><b style="color:${b < 0 ? "#f87171" : ""}">${b == null ? "اكتب كام" : (b < 0 ? "−" : "") + money(Math.abs(b))}</b></button>`; }).join("")}</div>` : ""}
    <div class="wbtns"><button class="link" id="walAdd">➕ ${many ? "محفظة" : "ضيف محفظة (فودافون كاش، InstaPay…)"}</button>${many ? '<button class="link" id="walMove">🔁 حوّلت من محفظة لمحفظة</button>' : ""}</div>
    <div class="ml"><span>➕ دخل الشهر ده</span><span>${money(w.inAll)}</span></div>
    <div class="ml"><span>➖ صرفت الشهر ده</span><span>${money(w.outAll)}</span></div>`;
  $("#fBal").querySelectorAll("[data-wal]").forEach(b => b.onclick = () => setCash(b.dataset.wal));
  $("#walAdd").onclick = addWallet; if ($("#walMove")) $("#walMove").onclick = () => openMove();
  const partial = w.passed < w.total;
  $("#fWork").innerHTML = `<div class="ch"><b>حسابك مع الشغل</b><span class="tag">${partial ? `عدّى ${w.passed} يوم من ${w.total}` : `${st.days} يوم • ${st.fri} جمعة`}</span></div>
    <div class="ml"><span>💼 مرتب ${partial ? `الأيام اللي عدّت (${w.passed} × ${money(daily())})` : "الشهر"}</span><span>${money(w.base)}</span></div>
    ${w.extra ? `<div class="ml"><span>📅 إضافي الجمعة (${st.fri})</span><span>+ ${money(w.extra)}</span></div>` : ""}
    <div class="ml"><span>⏱️ ساعات إضافي (${hrs(st.ot)} س)</span><span>+ ${money(w.otPay)}</span></div>
    ${w.bonus ? `<div class="ml"><span>🎁 مكافآت</span><span>+ ${money(w.bonus)}</span></div>` : ""}
    ${w.dedM ? `<div class="ml"><span>✂️ خصومات</span><span>− ${money(w.dedM)}</span></div>` : ""}
    ${w.dedG ? `<div class="ml"><span>👥 جمعية (اتخصمت من المرتب)</span><span>− ${money(w.dedG)}</span></div>` : ""}
    ${w.auto.map(x => `<div class="ml"><span>${DUE_T[x.d.type].ic} ${esc(x.d.name)} (بتتخصم من المرتب)</span><span>− ${money(x.amount)}</span></div>`).join("")}
    ${w.co ? `<div class="ml"><span>🏢 الشركة لسه مرجعتلكش</span><span>+ ${money(w.co)}</span></div>` : ""}
    <div class="ml"><span><b>المستحق ليك ${partial ? "لحد النهارده" : ""}</b></span><span><b>${money(w.expected)}</b></span></div>
    ${w.adv ? `<div class="ml"><span>🤝 سلف (بتتخصم من المرتب)</span><span>− ${money(w.adv)}</span></div>` : ""}
    ${w.got - w.adv ? `<div class="ml"><span>💼 قبضت من المرتب</span><span>− ${money(w.got - w.adv)}</span></div>` : ""}
    <div class="ml big2"><span>${w.left >= 0 ? "الباقي ليك عندهم" : "استلمت زيادة"}</span><span style="color:${w.left >= 0 ? "var(--ac)" : "#f87171"}">${money(Math.abs(w.left))}</span></div>
    ${partial ? `<div class="ml mut"><span>لو كمّلت الشهر هيبقى ليك</span><span>${money(w.full - w.got)}</span></div>` : ""}
    ${netHTML(p, w)}`;
  // spending by category
  const by = {}; w.list.filter(m => m.kind === "out" && !m.co && m.cat !== "lent").forEach(m => by[m.cat] = (by[m.cat] || 0) + (+m.amount || 0));
  const cats = Object.entries(by).sort((a, b) => b[1] - a[1]), mx = cats.length ? cats[0][1] : 1;
  $("#fCats").innerHTML = cats.length ? cats.map(([c, v]) => `<div class="hb"><span>${catLbl("out", c)}</span><div><i style="width:${v / mx * 100}%"></i></div><b>${money(v)}</b></div>`).join("")
    : '<div class="empty">لسه مفيش مصاريف الشهر ده</div>';
  { const cs = coState(), paid = w.list.filter(m => m.kind === "out" && m.co).reduce((a, m) => a + (+m.amount || 0), 0);
    if (cs.left) $("#fCats").innerHTML += `<div class="hb co"><span>🏢 الشركة لسه هترجّع</span><div><i style="width:${Math.min(100, cs.left / mx * 100)}%"></i></div><b>${money(cs.left)}</b></div>`;
    else if (paid) $("#fCats").innerHTML += `<div class="hb co ok"><span>🏢 للشركة: رجعت ✅</span><div><i style="width:100%"></i></div><b>${money(paid)}</b></div>`; }
  // entries
  const coBack = coState().back;
  let h = "", cur = "";
  for (const m of w.list) {
    if (m.date !== cur) { cur = m.date; h += `<div class="mh">${dayName(m.date)} ${parseYmd(m.date).getDate()} ${MONTHS[parseYmd(m.date).getMonth()]}</div>`; }
    if (m.kind === "move") { h += `<button class="mrow mv" data-mv="${m.id}"><span class="mc">🔁 تحويل</span><span class="mn">${walOf(m.w).ic} ${esc(walOf(m.w).name)} ← ${walOf(m.w2).ic} ${esc(walOf(m.w2).name)}</span><b>${money(m.amount)}</b></button>`; continue; }
    const k = KINDS[m.kind] || KINDS.out, wi = m.w && m.w !== "cash" && m.kind !== "ded" ? walOf(m.w).ic + " " : "";
    h += `<button class="mrow${m.amount ? "" : " fix"}" data-id="${m.id}"><span class="mc">${catLbl(m.kind, m.cat)}</span><span class="mn">${m.co ? (coBack.has(m.id) ? '<em class="cot ok">🏢 رجعت ✅</em> ' : '<em class="cot">🏢 للشركة</em> ') : ""}${wi}${m.audio ? "🎙️ " : ""}${esc(m.note || m.text || k.lbl)}</span>
      <b style="color:${k.col}">${m.amount ? (m.kind === "in" ? "+" : "−") + money(m.amount) : "؟"}</b></button>`;
  }
  $("#fList").innerHTML = pendingHTML() + (h || '<div class="card empty">سجّل أي فلوس دخلت أو صرفتها من الزراير اللي فوق 👆</div>');
  if ($("#vRetry")) $("#vRetry").onclick = () => { MishwariApp.moneyRetry(); toast("بيجرّب…"); setTimeout(renderMoney, 4000); };
  $("#fList").querySelectorAll(".mrow[data-id]").forEach(b => b.onclick = () => openMoney(null, b.dataset.id));
  $("#fList").querySelectorAll("[data-mv]").forEach(b => b.onclick = () => openMove(b.dataset.mv));
  renderDues(); renderLent();
}
/* ---------- money by voice (Android app: VoiceService + Voice.java write it with Gemini) ---------- */
// hold the button, talk («خرجت ١٥٠ فطار»), lift the finger → the app writes amount + reason by itself
function bindVoice() {
  if (!(window.MishwariApp && MishwariApp.voiceStart)) return;
  $("#vRow").hidden = false;
  const ov = $("#vRec");
  document.querySelectorAll("[data-voice]").forEach(b => {
    let on = false, t0 = 0, iv = null;
    const start = e => {
      e.preventDefault(); if (on) return;
      if (!S.gkey) { toast("حط مفتاح Gemini الأول من ⚙️ الإعدادات — التسجيل هيستنى لحد ما تحطه"); }
      const r = MishwariApp.voiceStart(b.dataset.voice);
      if (r === "perm") { toast("اسمح بالمايك وبعدين اضغط تاني"); return; }
      on = true; t0 = Date.now(); b.classList.add("rec");
      $("#vRecT").textContent = b.dataset.voice === "in" ? "💰 قول دخلت كام ومنين" : "💸 قول خرجت كام وفي إيه";
      ov.hidden = false; iv = setInterval(() => $("#vRecS").textContent = clock(Date.now() - t0).slice(3), 250);
      if (navigator.vibrate) navigator.vibrate(40);
    };
    const stop = () => {
      if (!on) return; on = false; b.classList.remove("rec"); ov.hidden = true; clearInterval(iv);
      MishwariApp.voiceStop();
      if (Date.now() - t0 < 700) toast("اضغط مطوّل وانت بتتكلم، وشيل صباعك لما تخلص");
    };
    b.addEventListener("pointerdown", start); b.addEventListener("pointerup", stop);
    b.addEventListener("pointercancel", stop); b.addEventListener("pointerleave", stop);
    b.addEventListener("contextmenu", e => e.preventDefault());
  });
}
function pendingHTML() {
  if (!(window.MishwariApp && MishwariApp.moneyPending)) return "";
  let p = {}; try { p = JSON.parse(MishwariApp.moneyPending()); } catch (e) {}
  if (!p.n) return "";
  const why = { nokey: "محتاج مفتاح Gemini (⚙️ الإعدادات)", badkey: "مفتاح Gemini مش شغال، غيّره من ⚙️", net: "مستني النت — هيتكتب لوحده أول ما النت يرجع",
    quota: "حصة جوجل المجانية خلصت شوية — هيجرّب تاني لوحده" }[p.why] || "بيكتب الكلام…";
  return `<div class="card vpend">🎙️ <b>${p.n}</b> ${p.n === 1 ? "تسجيل" : "تسجيلات"} — ${why} <button class="link" id="vRetry">جرّب دلوقتي</button></div>`;
}
window.mishwariMic = () => toast("تمام 👍 اضغط مطوّل على الزرار واتكلم");

function openMoney(kind, id) {
  const old = id ? moneyList.find(m => m.id === id) : null;
  if (old && old.kind === "move") return openMove(id);
  const m = old ? Object.assign({}, old) : { id: "m" + Date.now(), date: ymd(new Date()), kind, cat: KINDS[kind].cats[0][0], amount: "", note: "", w: S.lastW || "" };
  const draw = () => {
    const k = KINDS[m.kind];
    sheet(`<h3>${old ? "تعديل" : k.ic + " " + k.lbl}</h3>
      <div class="seg">${Object.entries(KINDS).map(([kk, v]) => `<button data-k="${kk}" class="${kk === m.kind ? "on" : ""}">${v.ic} ${v.lbl}</button>`).join("")}</div>
      <div class="form">
        ${m.audio ? `<div class="vbox"><audio controls preload="none" data-au="${m.audio}"></audio>${m.text ? `<p>«${esc(m.text)}»</p>` : "<p>مفهمتش الكلام، اسمعه واكتب المبلغ</p>"}</div>` : ""}
        <label>المبلغ (جنيه)<input type="number" id="fAmt" inputmode="decimal" value="${m.amount || ""}" placeholder="0" class="amt"></label>
        <div class="chips">${k.cats.map(([c, l]) => `<button data-c="${c}" class="${c === m.cat ? "on" : ""}">${l}</button>`).join("")}</div>
        ${m.kind !== "ded" && wallets().length > 1 ? `<div class="wl">${m.kind === "in" ? "دخلت فين؟" : "دفعت منين؟"}</div><div class="chips wch">${wallets().map(x => `<button data-w="${x.id}" class="${x.id === (m.w || "cash") ? "on" : ""}">${x.ic} ${esc(x.name)}</button>`).join("")}</div>` : ""}
        ${m.kind === "out" ? `<label class="sw"><span>🏢 دفعتها للشركة (المفروض ترجعهالي)</span><input type="checkbox" id="fCo" ${m.co ? "checked" : ""}></label>` : ""}
        <label>ملاحظة (اختياري)<input type="text" id="fNote" value="${esc(m.note || "")}" placeholder="مثلاً: سلفة من المشرف"></label>
        <label>التاريخ<input type="date" id="fDate" value="${m.date}"></label>
      </div>
      <div class="btns"><button class="btn pri" id="fSave">💾 حفظ</button>${old ? '<button class="btn dan" id="fDel">🗑️ مسح</button>' : ""}</div>
      <button class="btn wide" id="fClose">إغلاق</button>`);
    const keep = () => { m.amount = $("#fAmt").value; m.note = $("#fNote").value; m.date = $("#fDate").value; if ($("#fCo")) m.co = $("#fCo").checked ? 1 : 0; };
    $("#sheet").querySelectorAll(".seg button").forEach(b => b.onclick = () => { keep(); m.kind = b.dataset.k; m.cat = KINDS[m.kind].cats[0][0]; draw(); });
    $("#sheet").querySelectorAll(".chips button[data-c]").forEach(b => b.onclick = () => { keep(); m.cat = b.dataset.c; draw(); });
    $("#sheet").querySelectorAll(".chips button[data-w]").forEach(b => b.onclick = () => { keep(); m.w = b.dataset.w === "cash" ? "" : b.dataset.w; draw(); });
    $("#fClose").onclick = closeSheet;
    $("#fSave").onclick = async () => {
      keep(); const a = parseFloat(m.amount);
      if (!(a > 0)) return toast("اكتب المبلغ");
      if (!m.date) return toast("اختار التاريخ");
      m.amount = a; m.note = m.note.trim(); if (m.kind !== "out") m.co = 0; m.manual = 1;
      if (m.kind === "ded") m.w = ""; else if (!old) { S.lastW = m.w || ""; saveS(); }
      await dbPut("money", m); closeSheet(); await load(); renderAll(); toast("اتسجل ✅");
    };
    if (old) $("#fDel").onclick = async () => { if (!confirm("تمسح ده؟")) return; await dbDel("money", m.id); if (m.audio) await dbDel("photos", m.audio); closeSheet(); await load(); renderAll(); };
    if (!old && !m.amount) setTimeout(() => $("#fAmt").focus(), 250);
    const au = $("#sheet audio[data-au]"); if (au) dbGet("photos", au.dataset.au).then(x => { if (x) au.src = URL.createObjectURL(x.blob); });
  };
  draw();
}

/* ---------- اللي عليّا: debts, جمعية, installments, monthly bills, one-off payments ----------
 * store "dues": {id, type, name, amount, total, count, start:"YYYY-MM", day, turn, date, paid:[{date, amount, mid}], got:{date, amount, mid}|null, note}
 *   debt    = استلفت من حد: total, then either one deadline (date) or monthly (amount + day from start)
 *   gam3eya = جمعية: amount a month × count months from start, my turn = month number (I collect amount × count)
 *   inst    = قسط: amount a month × count months from start, on day
 *   monthly = كل شهر (إيجار، نت…): amount on day, no end
 *   once    = مرة واحدة: amount by date
 * Schedules go by the number of payments made: payment n is due in month start+n. «دفعت» also writes an "out" money entry
 * (cat "dues", so the wallet goes down), «قبضت الجمعية» an "in" entry (cat "gam3eya"). */
const DUE_T = {
  debt: { ic: "🤝", lbl: "سلفة من حد", who: "استلفت من مين؟", ph: "مثلاً: محمد أخويا" },
  gam3eya: { ic: "👥", lbl: "جمعية", who: "اسم الجمعية", ph: "مثلاً: جمعية الشغل" },
  inst: { ic: "📆", lbl: "قسط", who: "قسط إيه؟", ph: "مثلاً: التلاجة / الموبايل" },
  monthly: { ic: "🔁", lbl: "كل شهر", who: "إيه هو؟", ph: "مثلاً: الإيجار / النت / مصروف البيت" },
  once: { ic: "📌", lbl: "مرة واحدة", who: "إيه هو؟", ph: "مثلاً: مصاريف مدرسة" },
  lent: { ic: "💰", lbl: "سلّفت حد", who: "سلّفت مين؟", ph: "مثلاً: محمود صاحبي" }
};
let dues = [];
const ymOf = d => d.getFullYear() + "-" + pad(d.getMonth() + 1);
const addM = (ym, k) => { const [y, m] = ym.split("-").map(Number); return ymOf(new Date(y, m - 1 + k, 1)); };
const ymTxt = ym => { const [y, m] = ym.split("-").map(Number); return MONTHS[m - 1] + (y !== new Date().getFullYear() ? " " + y : ""); };
const onDay = (ym, day) => { const [y, m] = ym.split("-").map(Number); return new Date(y, m - 1, Math.min(day || 1, new Date(y, m, 0).getDate())); };
const monthlyType = d => d.type === "gam3eya" || d.type === "inst" || d.type === "monthly" || (d.type === "debt" && +d.amount > 0);
/** sal = taken off the salary every month by itself (a جمعية at work…): never from the pocket, no «دفعت» needed. */
const salOn = d => !!d.sal && monthlyType(d);
/** Month k of a monthly thing: its date and amount, or null after the last one. */
function schedK(d, k) {
  if (d.count && k >= +d.count) return null;
  let a = +d.amount || 0;
  if (d.type === "debt") { const left = (+d.total || 0) - k * a; if (left <= 0) return null; a = Math.min(a, left); }
  return k > 600 ? null : { date: onDay(addM(d.start, k), +d.day || 1), amount: a };
}
function salCount(d) { const t = new Date(); let k = 0, x; while ((x = schedK(d, k)) && x.date <= t) k++; return k; }
const paidSum = d => salOn(d) ? Array.from({ length: salCount(d) }, (_, k) => schedK(d, k).amount).reduce((a, b) => a + b, 0) : (d.paid || []).reduce((a, p) => a + (+p.amount || 0), 0);
const paidN = d => salOn(d) ? salCount(d) : (d.paid || []).length;
/** What comes off the salary by itself in period p (a جمعية already written as a deduction that month isn't taken twice). */
function salDed(p, list) {
  const out = [];
  for (const d of owes()) if (salOn(d)) {
    let a = 0, x; for (let k = 0; (x = schedK(d, k)) && x.date <= p.to; k++) if (x.date >= p.from) a += x.amount;
    if (d.type === "gam3eya") a = Math.max(0, a - list.filter(m => m.kind === "ded" && m.cat === "gam3eya").reduce((s, m) => s + (+m.amount || 0), 0));
    if (a) out.push({ d, amount: a });
  }
  return out;
}
/** What's left to pay in total (null = no end, like rent). */
function dueLeft(d) {
  if (d.type === "debt" || d.type === "lent") return Math.max(0, (+d.total || 0) - paidSum(d));
  if (d.type === "inst" || d.type === "gam3eya") return Math.max(0, (+d.count || 0) - paidN(d)) * (+d.amount || 0);
  if (d.type === "once") return paidN(d) ? 0 : +d.amount || 0;
  return null;
}
/** The next payment: {date (Date or null = no deadline), amount} or null when it's all paid. */
function dueNext(d) {
  const left = dueLeft(d);
  if (left === 0) return null;
  if (monthlyType(d)) {
    const amt = d.type === "debt" ? Math.min(+d.amount, left) : +d.amount || 0;
    return { date: onDay(addM(d.start, paidN(d)), +d.day || 1), amount: amt };
  }
  return { date: d.date ? parseYmd(d.date) : null, amount: left };
}
const gTurn = d => d.type === "gam3eya" && +d.turn ? { ym: addM(d.start, +d.turn - 1), amount: (+d.amount || 0) * (+d.count || 0) } : null;
const daysTo = dt => Math.round((dt - new Date(new Date().setHours(0, 0, 0, 0))) / 86400000);
function whenTxt(dt) {
  if (!dt) return { t: "من المرتب الجاي", c: "" };
  const n = daysTo(dt), on = dt.getDate() + " " + MONTHS[dt.getMonth()];
  if (n < 0) return { t: `متأخر ${-n} يوم (${on})`, c: "bad" };
  if (n === 0) return { t: "النهارده", c: "bad" };
  if (n === 1) return { t: "بكرة", c: "soon" };
  if (n === 2) return { t: `بعد يومين (${on})`, c: "soon" };
  if (n <= 7) return { t: `بعد ${n} أيام (${on})`, c: "soon" };
  return { t: on, c: "" };
}
/** Every unpaid payment due on or before `until` (a late monthly one counts once per month missed) + جمعية collections in that time. */
function duesUntil(until) {
  const items = []; let pay = 0, get = 0;
  for (const d of owes()) {
    let left = dueLeft(d), n = paidN(d), amt = 0, k = 0;
    if (salOn(d)) { /* already off the salary (salDed) */ }
    else if (monthlyType(d)) {
      while (k < 60 && (left == null || left > 0)) {
        const dt = onDay(addM(d.start, n + k), +d.day || 1); if (dt > until) break;
        const a = d.type === "debt" ? Math.min(+d.amount, left) : +d.amount || 0; amt += a; if (left != null) left -= a; k++;
      }
    } else { const nx = dueNext(d); if (nx && (!nx.date || nx.date <= until)) { amt = nx.amount; k = 1; } } // no deadline = paid back from this salary
    if (amt) { items.push({ d, amount: amt, times: k }); pay += amt; }
    const g = gTurn(d); if (g && !d.got && onDay(g.ym, 1) <= until) { get += g.amount; items.push({ d, amount: -g.amount, got: 1 }); }
  }
  return { items, pay, get };
}
/** Totals: due this month (overdue included), everything still owed, the next few payments. */
function duesSum() {
  const now = new Date(), endM = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59);
  let month = 0, all = 0, monthlyAll = 0; const up = [];
  for (const d of owes()) {
    const l = dueLeft(d); if (l) all += l; if (d.type === "monthly") monthlyAll += +d.amount || 0;
    const nx = dueNext(d); if (!nx) continue;
    up.push({ d, nx });
    if (salOn(d)) continue; // comes off the salary, not the pocket
    if (nx.date && nx.date <= endM) month += nx.amount;
  }
  up.sort((a, b) => (a.nx.date ? a.nx.date.getTime() : 9e15) - (b.nx.date ? b.nx.date.getTime() : 9e15));
  const turns = dues.map(d => ({ d, g: gTurn(d) })).filter(x => x.g && !x.d.got);
  return { month, all, monthlyAll, up, turns };
}
/** «سلفة من أحمد» = money borrowed from a PERSON (not the work advance): smart guess → offer to track it in «اللي عليّا». */
const WORK_WORDS = /^(الشغل|الشركه|المرتب|الموقع|المدير|الحسابات|الخزنه|الاداره|المقاول|الشغلانه)$/;
function loanFrom(m) {
  const t = String((m.note || "") + " " + (m.text || "")).trim(), n = norm(t);
  if (!/سلف|استلفت|اتسلفت|دين/.test(n)) return null;
  const mm = t.match(/من\s+([^\d،,.]+)/); if (!mm) return null;
  const words = mm[1].trim().split(/\s+/).slice(0, 3);
  if (WORK_WORDS.test(norm(words[0]))) return null;
  return words.join(" ");
}
const loanHints = () => moneyList.filter(m => !m.due && !m.noLoan && m.amount > 0 && m.cat !== "advance" && m.cat !== "lent" && !lentTo(m) && loanFrom(m)).slice(0, 3);
async function takeLoan(id, yes) {
  const m = moneyList.find(x => x.id === id); if (!m) return;
  if (!yes) { m.noLoan = 1; await dbPut("money", m); await load(); return renderAll(); }
  const d = { id: "d" + Date.now(), type: "debt", name: loanFrom(m), total: +m.amount, amount: "", date: "", paid: [], got: null, note: m.note || m.text || "", sal: 0 };
  await dbPut("dues", d);
  // the money itself: borrowed = it came in (not a salary deduction any more); the debt now lives in «اللي عليّا»
  if (m.kind === "ded") await dbDel("money", m.id);
  else { m.kind = "in"; m.cat = "loan"; m.due = d.id; m.manual = 1; await dbPut("money", m); }
  await load(); renderAll(); toast("🤝 اتحطت في «اللي عليّا»: " + d.name + " " + money(d.total));
}
/* ---------- 💰 ليّا عند الناس: money YOU lent (type "lent" in store "dues": {name, total, date?, paid:[{date, amount, mid}]}) ----------
 * Lending = an "out" entry cat "lent" (leaves the pocket, NOT spending); getting it back = "in" cat "lentback". */
const lentList = () => dues.filter(d => d.type === "lent");
const owes = () => dues.filter(d => d.type !== "lent");
/** «سلفت محمود 500» / «اديت محمود سلفة» / «سلفة لمحمود» = I lent (not «استلفت» = I borrowed). */
function lentTo(m) {
  const n = norm(String((m.note || "") + " " + (m.text || "")).trim());
  const mm = n.match(/(?:^|\s)(?:سلفت|سلفتها|سلفته|اسلف)\s+(?!من\s)(?:ل)?([^\d،,.]+)/) || n.match(/سلفه\s+ل\s*([^\d،,.]+)/) || n.match(/(?:اديت|اديته|ادين)\s+([^\d،,.]+?)\s+سلفه/);
  if (!mm) return null;
  const w = mm[1].trim().split(/\s+/).filter(x => !/^(جنيه|بس|كده|فلوس)$/.test(x)).slice(0, 3);
  return w.length ? w.join(" ") : null;
}
function renderLent() {
  const el = $("#fLent"); if (!el) return;
  const all = lentList(), open = all.filter(d => dueLeft(d) > 0), sum = open.reduce((a, d) => a + dueLeft(d), 0);
  const hints = moneyList.filter(m => !m.due && !m.noLoan && m.kind === "out" && m.amount > 0 && lentTo(m)).slice(0, 3);
  el.innerHTML = `${hints.map(m => `<div class="hint">💡 «${esc(m.note || m.text)}» ${money(m.amount)} — دي فلوس سلّفتها لـ <b>${esc(lentTo(m))}</b>؟ أحطها في «ليّا عند الناس» عشان أفكّرك يرجّعها؟
      <div class="btns"><button class="btn pri" data-lt="${m.id}">أيوا</button><button class="btn" data-ltno="${m.id}">لأ، دي مصروف</button></div></div>`).join("")}
    <div class="ch"><b>💰 ليّا عند الناس</b><button class="link" id="lentAdd">➕ سلّفت حد</button></div>
    ${open.length ? `<div class="dsum one"><div><small>مستني يرجعلك</small><b style="color:var(--ok)">${money(sum)}</b></div></div>
      ${open.sort((a, b) => (a.date || "9").localeCompare(b.date || "9")).map(d => { const w = d.date ? whenTxt(parseYmd(d.date)) : { t: "من غير ميعاد", c: "" };
        return `<div class="drow ${w.c}"><button class="dn" data-lent="${d.id}"><b>💰 ${esc(d.name)}</b><small>${d.date ? "المفروض يرجّعها " : ""}${w.t}${paidSum(d) ? ` • رجّع ${money(paidSum(d))} من ${money(d.total)}` : ""}</small></button>
          <span class="da">${money(dueLeft(d))}</span><button class="btn dpay" data-back="${d.id}">💰 رجّعلي</button></div>`; }).join("")}`
      : `<div class="empty">لو سلّفت حد فلوس سجّلها هنا: بتخرج من جيبك بس مش بتتحسب مصروف، ولما يرجّعها بتدخل جيبك تاني.</div>`}
    ${all.filter(d => !dueLeft(d)).slice(-5).map(d => `<button class="dn ddone" data-lent="${d.id}">✔️ 💰 ${esc(d.name)} رجّعلك ${money(d.total)} كلهم</button>`).join("")}`;
  $("#lentAdd").onclick = () => openLent();
  el.querySelectorAll("[data-lent]").forEach(b => b.onclick = () => openLent(b.dataset.lent));
  el.querySelectorAll("[data-back]").forEach(b => b.onclick = () => lentBack(b.dataset.back));
  el.querySelectorAll("[data-lt]").forEach(b => b.onclick = async () => {
    const m = moneyList.find(x => x.id === b.dataset.lt); if (!m) return;
    const d = { id: "d" + Date.now(), type: "lent", name: lentTo(m), total: +m.amount, date: "", paid: [], note: m.note || m.text || "" };
    m.cat = "lent"; m.due = d.id; m.co = 0; m.manual = 1;
    await dbPut("dues", d); await dbPut("money", m); await load(); renderAll(); toast("💰 اتحطت في «ليّا عند الناس»: " + d.name);
  });
  el.querySelectorAll("[data-ltno]").forEach(b => b.onclick = async () => { const m = moneyList.find(x => x.id === b.dataset.ltno); if (!m) return; m.noLoan = 1; await dbPut("money", m); await load(); renderAll(); });
}
function openLent(id) {
  const old = id ? dues.find(d => d.id === id) : null;
  const d = old ? JSON.parse(JSON.stringify(old)) : { id: "d" + Date.now(), type: "lent", name: "", total: "", date: "", paid: [], note: "" };
  sheet(`<h3>${old ? "💰 " + esc(d.name) : "💰 سلّفت حد فلوس"}</h3>
    <div class="form"><label>سلّفت مين؟<input type="text" id="lName" value="${esc(d.name)}" placeholder="مثلاً: محمود صاحبي"></label>
      <label>كام؟ (جنيه)<input type="number" id="lAmt" inputmode="decimal" class="amt" value="${d.total || ""}" placeholder="0"></label>
      <label>المفروض يرجّعها إمتى؟ (اختياري)<input type="date" id="lDate" value="${d.date || ""}"></label>
      ${old ? "" : `<label>إمتى سلّفته؟<input type="date" id="lWhen" value="${ymd(new Date())}"></label>
      <label class="sw"><span>💵 خرجت من الفلوس اللي معايا</span><input type="checkbox" id="lOut" checked></label>`}
      <label>ملاحظة (اختياري)<input type="text" id="lNote" value="${esc(d.note || "")}"></label></div>
    ${old ? `<div class="card dhist"><div class="ch"><b>رجّعلك</b><span class="tag">${money(paidSum(d))} • فاضل ${money(dueLeft(d))}</span></div>
      <div class="dbar"><i style="width:${Math.min(100, paidSum(d) / (+d.total || 1) * 100)}%"></i></div>
      ${(d.paid || []).map((p, i) => `<div class="ml"><span>${parseYmd(p.date).getDate()} ${MONTHS[parseYmd(p.date).getMonth()]}</span><span>${money(p.amount)} <button class="link" data-unb="${i}">إلغاء</button></span></div>`).reverse().join("") || '<div class="empty">لسه مرجّعش حاجة</div>'}</div>` : ""}
    <div class="btns"><button class="btn pri" id="lSave">💾 حفظ</button>${old ? '<button class="btn dan" id="lDel">🗑️ مسح</button>' : ""}</div>
    <button class="btn wide" id="lClose">إغلاق</button>`);
  $("#lClose").onclick = closeSheet;
  if (!old) setTimeout(() => $("#lName").focus(), 250);
  $("#lSave").onclick = async () => {
    d.name = $("#lName").value.trim(); d.total = parseFloat($("#lAmt").value); d.date = $("#lDate").value; d.note = $("#lNote").value.trim();
    if (!d.name) return toast("اكتب سلّفت مين"); if (!(d.total > 0)) return toast("اكتب المبلغ");
    if (!old && $("#lOut").checked) await dbPut("money", { id: "m" + Date.now(), date: $("#lWhen").value || ymd(new Date()), kind: "out", cat: "lent", amount: d.total, note: "سلّفت " + d.name, manual: 1, due: d.id });
    if (old) { const m = moneyList.find(x => x.due === d.id && x.cat === "lent"); if (m && +m.amount !== d.total) { m.amount = d.total; await dbPut("money", m); } }
    await dbPut("dues", d); closeSheet(); await load(); renderAll(); toast("اتسجل ✅");
  };
  if (old) {
    $("#lDel").onclick = async () => { if (!confirm("تمسح «" + d.name + "»؟ (الفلوس اللي اتسجلت هتفضل في القايمة)")) return; await dbDel("dues", d.id); closeSheet(); await load(); renderAll(); };
    $("#sheet").querySelectorAll("[data-unb]").forEach(b => b.onclick = async () => {
      if (!confirm("تلغي دي؟")) return; const p = old.paid.splice(+b.dataset.unb, 1)[0];
      if (p && p.mid) await dbDel("money", p.mid); await dbPut("dues", old); await load(); renderAll(); openLent(id);
    });
  }
}
function lentBack(id) {
  const d = dues.find(x => x.id === id); if (!d) return;
  sheet(`<h3>💰 ${esc(d.name)} رجّعلك</h3>
    <div class="form"><label>رجّع كام؟<input type="number" id="bAmt" inputmode="decimal" class="amt" value="${dueLeft(d)}"></label>
      <label>إمتى؟<input type="date" id="bDate" value="${ymd(new Date())}"></label>
      <label class="sw"><span>💵 دخلت الفلوس اللي معايا</span><input type="checkbox" id="bIn" checked></label></div>
    <div class="btns"><button class="btn pri" id="bOk">💾 تمام</button></div><button class="btn wide" id="bNo">إلغاء</button>`);
  $("#bNo").onclick = closeSheet;
  $("#bOk").onclick = async () => {
    const a = parseFloat($("#bAmt").value), date = $("#bDate").value;
    if (!(a > 0)) return toast("اكتب المبلغ"); if (!date) return toast("اختار التاريخ");
    const p = { date, amount: a };
    if ($("#bIn").checked) { p.mid = "m" + Date.now(); await dbPut("money", { id: p.mid, date, kind: "in", cat: "lentback", amount: a, note: d.name + " رجّعلي", manual: 1, due: d.id }); }
    d.paid = (d.paid || []).concat([p]); await dbPut("dues", d);
    closeSheet(); await load(); renderAll();
    const l = dueLeft(d); toast(l <= 0 ? "🎉 " + d.name + " رجّعلك كله" : "اتسجل ✅ فاضل عنده " + money(l));
  };
}

function renderDues() {
  const el = $("#fDues"); if (!el) return;
  const s = duesSum(), cw = cashNow();
  const row = ({ d, nx }) => { const w = whenTxt(nx.date), T = DUE_T[d.type];
    return `<div class="drow ${w.c}"><button class="dn" data-due="${d.id}"><b>${T.ic} ${esc(d.name)}</b><small>${w.t}${d.type === "debt" ? " • فاضل " + money(dueLeft(d)) : d.count ? ` • ${paidN(d) + 1} من ${d.count}` : ""}</small></button>
      <span class="da">${money(nx.amount)}</span>${salOn(d) ? '<span class="dsal">✂️ من<br>المرتب</span>' : `<button class="btn dpay" data-pay="${d.id}">✅ دفعت</button>`}</div>`; };
  const soon = s.up.filter(x => x.nx.date && daysTo(x.nx.date) <= 31);
  const later = s.up.filter(x => !soon.includes(x));
  el.innerHTML = `<div class="ch"><b>📋 اللي عليّا</b><button class="link" id="dueAdd">➕ ضيف</button></div>
    ${owes().length ? `<div class="dsum"><div><small>عليك من جيبك الشهر ده</small><b style="color:${s.month ? "#f87171" : "var(--ok)"}">${money(s.month)}</b></div>
      <div><small>إجمالي اللي عليك</small><b>${money(s.all)}</b></div></div>
      ${cw != null && s.month ? `<div class="ml"><span>💵 لو دفعت اللي عليك الشهر ده هيفضل معاك</span><span style="color:${cw - s.month < 0 ? "#f87171" : "var(--ok)"}">${money(cw - s.month)}</span></div>` : ""}
      ${s.monthlyAll ? `<div class="ml mut"><span>🔁 مصاريف ثابتة كل شهر</span><span>${money(s.monthlyAll)}</span></div>` : ""}
      ${s.turns.map(({ d, g }) => `<div class="dturn">👥 قبض «${esc(d.name)}» في ${ymTxt(g.ym)}: <b>${money(g.amount)}</b>${g.ym <= ymOf(new Date()) ? ` <button class="btn pri dgot" data-got="${d.id}">💰 قبضتها</button>` : ""}</div>`).join("")}
      ${soon.length ? `<div class="dh">الجاي</div>` + soon.map(row).join("") : ""}
      ${later.length ? `<div class="dh">بعدين</div>` + later.map(row).join("") : ""}
      ${owes().filter(d => !dueNext(d)).map(d => `<button class="dn ddone" data-due="${d.id}">✔️ ${DUE_T[d.type].ic} ${esc(d.name)} — خلصت</button>`).join("")}`
    : `<div class="empty">سجّل أي حاجة عليك: سلفة من حد، جمعية، قسط، إيجار… وأنا أفكّرك بميعادها وأحسبلك فاضل كام.</div>`}`;
  const hints = loanHints();
  if (hints.length) el.insertAdjacentHTML("afterbegin", hints.map(m => `<div class="hint">💡 «${esc(m.note || m.text)}» ${money(m.amount)} — دي سلفة من <b>${esc(loanFrom(m))}</b>؟ أحطها في «اللي عليّا» وأفكّرك ترجّعها؟
    <div class="btns"><button class="btn pri" data-lyes="${m.id}">أيوا حطها</button><button class="btn" data-lno="${m.id}">لأ</button></div></div>`).join(""));
  el.querySelectorAll("[data-lyes]").forEach(b => b.onclick = () => takeLoan(b.dataset.lyes, true));
  el.querySelectorAll("[data-lno]").forEach(b => b.onclick = () => takeLoan(b.dataset.lno, false));
  $("#dueAdd").onclick = () => openDue();
  el.querySelectorAll("[data-due]").forEach(b => b.onclick = () => openDue(b.dataset.due));
  el.querySelectorAll("[data-pay]").forEach(b => b.onclick = () => payDue(b.dataset.pay));
  el.querySelectorAll("[data-got]").forEach(b => b.onclick = () => gotGam3eya(b.dataset.got));
}
/** Home: one line when something is due within 3 days or late. */
function duesHome() {
  const el = $("#homeDues"); if (!el) return;
  const s = duesSum(), near = s.up.filter(x => !salOn(x.d) && x.nx.date && daysTo(x.nx.date) <= 3);
  const back = lentList().filter(d => dueLeft(d) > 0 && d.date && daysTo(parseYmd(d.date)) <= 1);
  el.hidden = !near.length && !back.length;
  el.innerHTML = near.map(({ d, nx }) => { const w = whenTxt(nx.date);
    return `<button class="hdue ${w.c}" data-pay="${d.id}">${DUE_T[d.type].ic} <b>${esc(d.name)}</b> ${money(nx.amount)} <span>${w.t}</span></button>`; }).join("")
    + back.map(d => `<button class="hdue in" data-back="${d.id}">💰 <b>${esc(d.name)}</b> المفروض يرجّعلك ${money(dueLeft(d))} <span>${whenTxt(parseYmd(d.date)).t}</span></button>`).join("");
  el.querySelectorAll("[data-back]").forEach(b => b.onclick = () => lentBack(b.dataset.back));
  el.querySelectorAll("[data-pay]").forEach(b => b.onclick = () => payDue(b.dataset.pay));
}
function openDue(id) {
  const old = id ? dues.find(d => d.id === id) : null;
  const d = old ? JSON.parse(JSON.stringify(old)) : { id: "d" + Date.now(), type: "debt", name: "", amount: "", total: "", count: "", start: ymOf(new Date()), day: new Date().getDate(), turn: "", date: "", paid: [], got: null, note: "", how: "once", sal: 0 };
  if (old && d.type === "debt") d.how = +d.amount > 0 ? "monthly" : "once";
  const v = k => { const e = $("#d_" + k); return e ? e.value : d[k]; };
  const keep = () => { for (const k of ["name", "amount", "total", "count", "start", "day", "turn", "date", "note"]) d[k] = v(k); const c = $("#d_in"); if (c) d.addIn = c.checked; const sl = $("#d_sal"); if (sl) d.sal = sl.checked ? 1 : 0; };
  const draw = () => {
    const T = DUE_T[d.type], t = d.type, mon = t === "gam3eya" || t === "inst" || t === "monthly" || (t === "debt" && d.how === "monthly");
    const f = (k, lbl, type, extra) => `<label>${lbl}<input type="${type}" id="d_${k}" value="${esc(d[k] == null ? "" : d[k])}" ${extra || ""}></label>`;
    sheet(`<h3>${old ? "تعديل" : "➕ حاجة عليّا"}</h3>
      ${old ? "" : `<div class="chips">${Object.entries(DUE_T).filter(([k]) => k !== "lent").map(([k, x]) => `<button data-t="${k}" class="${k === t ? "on" : ""}">${x.ic} ${x.lbl}</button>`).join("")}</div>`}
      <div class="form">
        ${f("name", T.who, "text", `placeholder="${T.ph}"`)}
        ${t === "debt" ? f("total", "المبلغ كله (جنيه)", "number", 'inputmode="decimal" class="amt"') +
          `<div class="seg"><button data-how="once" class="${d.how !== "monthly" ? "on" : ""}">هرجّعها مرة واحدة</button><button data-how="monthly" class="${d.how === "monthly" ? "on" : ""}">على أقساط كل شهر</button></div>` : ""}
        ${t === "gam3eya" ? f("amount", "بتدفع كام كل شهر؟", "number", 'inputmode="decimal" class="amt"') + f("count", "كام شهر (عدد الأسهم)؟", "number", 'inputmode="numeric"') + f("turn", "دورك تقبض في الشهر رقم كام؟", "number", 'inputmode="numeric"') : ""}
        ${t === "inst" ? f("amount", "القسط كام كل شهر؟", "number", 'inputmode="decimal" class="amt"') + f("count", "كام قسط فاضل؟", "number", 'inputmode="numeric"') : ""}
        ${t === "monthly" ? f("amount", "كام كل شهر؟", "number", 'inputmode="decimal" class="amt"') : ""}
        ${t === "once" ? f("amount", "المبلغ (جنيه)", "number", 'inputmode="decimal" class="amt"') : ""}
        ${t === "debt" && d.how === "monthly" ? f("amount", "هترجّع كام كل شهر؟", "number", 'inputmode="decimal"') : ""}
        ${mon ? `<div class="two">${f("start", t === "gam3eya" ? "أول شهر في الجمعية" : "أول دفعة في شهر", "month")}${f("day", "يوم كام في الشهر؟", "number", 'inputmode="numeric" min="1" max="31"')}</div>` : ""}
        ${t === "once" || (t === "debt" && d.how !== "monthly") ? f("date", t === "debt" ? "المفروض ترجّعها إمتى؟ (فاضي = من المرتب الجاي)" : "آخر ميعاد", "date") : ""}
        ${mon ? `<label class="sw"><span>✂️ بتتخصم من المرتب على طول (مش من جيبي)</span><input type="checkbox" id="d_sal" ${d.sal ? "checked" : ""}></label>` : ""}
        ${t === "debt" && !old ? `<label class="sw"><span>💵 الفلوس لسه معايا (زوّدها على اللي في جيبي)</span><input type="checkbox" id="d_in" ${d.addIn ? "checked" : ""}></label>` : ""}
        ${f("note", "ملاحظة (اختياري)", "text")}
      </div>
      ${old ? dueHist(d) : ""}
      <div class="btns"><button class="btn pri" id="dSave">💾 حفظ</button>${old ? '<button class="btn dan" id="dDel">🗑️ مسح</button>' : ""}</div>
      <button class="btn wide" id="dClose">إغلاق</button>`);
    $("#sheet").querySelectorAll("[data-t]").forEach(b => b.onclick = () => { keep(); d.type = b.dataset.t; if (!old) d.sal = d.type === "gam3eya" ? 1 : 0; draw(); });
    $("#sheet").querySelectorAll("[data-how]").forEach(b => b.onclick = () => { keep(); d.how = b.dataset.how; draw(); });
    $("#dClose").onclick = closeSheet;
    $("#dSave").onclick = async () => {
      keep(); d.name = String(d.name).trim();
      if (!d.name) return toast("اكتب " + (t === "debt" ? "استلفت من مين" : "اسمها"));
      for (const k of ["amount", "total", "count", "day", "turn"]) d[k] = d[k] === "" || d[k] == null ? "" : +d[k];
      if (t === "debt") { if (!(d.total > 0)) return toast("اكتب المبلغ"); if (d.how !== "monthly") d.amount = ""; else if (!(d.amount > 0)) return toast("اكتب هترجّع كام كل شهر"); }
      else if (!(d.amount > 0)) return toast("اكتب المبلغ");
      if ((t === "gam3eya" || t === "inst") && !(d.count > 0)) return toast("اكتب عدد الشهور");
      if (mon && !d.start) return toast("اختار أول شهر");
      if (t === "gam3eya" && d.turn && (d.turn < 1 || d.turn > d.count)) return toast("دورك لازم يبقى بين 1 و " + d.count);
      // new monthly thing whose day already passed this month: was this month's one paid already?
      if (!old && mon && t !== "gam3eya" && !d.sal && d.start === ymOf(new Date()) && daysTo(onDay(d.start, d.day)) < 0
        && confirm(`يوم ${d.day} عدّى الشهر ده. دفعت بتاع ${ymTxt(d.start)} خلاص؟\n(OK = أيوا دفعته، Cancel = لسه عليّا)`)) d.start = addM(d.start, 1);
      const addIn = !old && t === "debt" && !!d.addIn; delete d.addIn; delete d.how;
      if (addIn) { const m = { id: "m" + Date.now(), date: ymd(new Date()), kind: "in", cat: "loan", amount: d.total, note: "سلفة من " + d.name, manual: 1, due: d.id }; await dbPut("money", m); }
      await dbPut("dues", d); closeSheet(); await load(); renderAll(); toast("اتسجل ✅");
    };
    if (old) $("#dDel").onclick = async () => { if (!confirm("تمسح «" + d.name + "»؟ (المدفوعات اللي اتسجلت في مصاريفك هتفضل)")) return; await dbDel("dues", d.id); closeSheet(); await load(); renderAll(); };
    $("#sheet").querySelectorAll("[data-unpay]").forEach(b => b.onclick = async () => {
      if (!confirm("تلغي الدفعة دي؟")) return;
      const p = d.paid[+b.dataset.unpay]; old.paid.splice(+b.dataset.unpay, 1); d.paid = old.paid.slice();
      if (p && p.mid) await dbDel("money", p.mid);
      await dbPut("dues", old); await load(); renderAll(); draw();
    });
  };
  draw();
}
function dueHist(d) {
  const l = dueLeft(d), g = gTurn(d);
  return `<div class="card dhist"><div class="ch"><b>اللي دفعته</b><span class="tag">دفعت ${money(paidSum(d))}${l != null ? " • فاضل " + money(l) : ""}</span></div>
    ${l != null && (+d.total || d.count) ? `<div class="dbar"><i style="width:${Math.min(100, paidSum(d) / (paidSum(d) + l || 1) * 100)}%"></i></div>` : ""}
    ${g ? `<div class="ml"><span>👥 قبضك في ${ymTxt(g.ym)}</span><span>${d.got ? "✅ قبضت " + money(d.got.amount) : money(g.amount)}</span></div>` : ""}
    ${salOn(d) ? `<div class="ml"><span>✂️ بتتخصم من المرتب لوحدها كل شهر</span><span>${paidN(d)}${d.count ? " من " + d.count : ""} شهر</span></div>` : ""}
    ${salOn(d) ? "" : (d.paid || []).map((p, i) => `<div class="ml"><span>${parseYmd(p.date).getDate()} ${MONTHS[parseYmd(p.date).getMonth()]}</span><span>${money(p.amount)} <button class="link" data-unpay="${i}">إلغاء</button></span></div>`).reverse().join("") || '<div class="empty">لسه مدفعتش حاجة</div>'}</div>`;
}
function payDue(id) {
  const d = dues.find(x => x.id === id); if (!d) return;
  const nx = dueNext(d) || { amount: "" };
  sheet(`<h3>✅ دفعت ${DUE_T[d.type].ic} ${esc(d.name)}</h3>
    <div class="form"><label>دفعت كام؟<input type="number" id="pAmt" inputmode="decimal" class="amt" value="${nx.amount || ""}"></label>
      <label>إمتى؟<input type="date" id="pDate" value="${ymd(new Date())}"></label>
      <label class="sw"><span>💵 خرجت من الفلوس اللي معايا (سجّلها في مصاريفي)</span><input type="checkbox" id="pOut" checked></label></div>
    <div class="btns"><button class="btn pri" id="pOk">💾 تمام</button></div><button class="btn wide" id="pNo">إلغاء</button>`);
  $("#pNo").onclick = closeSheet;
  setTimeout(() => $("#pAmt").focus(), 250);
  $("#pOk").onclick = async () => {
    const a = parseFloat($("#pAmt").value), date = $("#pDate").value;
    if (!(a > 0)) return toast("اكتب المبلغ"); if (!date) return toast("اختار التاريخ");
    const p = { date, amount: a };
    if ($("#pOut").checked) { p.mid = "m" + Date.now(); await dbPut("money", { id: p.mid, date, kind: "out", cat: "dues", amount: a, note: DUE_T[d.type].lbl + ": " + d.name, manual: 1, due: d.id }); }
    d.paid = (d.paid || []).concat([p]); await dbPut("dues", d);
    closeSheet(); await load(); renderAll();
    const l = dueLeft(d); toast(l === 0 ? "🎉 خلّصت «" + d.name + "» خالص" : l != null ? "اتسجل ✅ فاضل " + money(l) : "اتسجل ✅");
  };
}
async function gotGam3eya(id) {
  const d = dues.find(x => x.id === id), g = d && gTurn(d); if (!g) return;
  if (!confirm(`قبضت الجمعية ${money(g.amount)} جنيه؟ هتتزوّد على الفلوس اللي معاك.`)) return;
  const mid = "m" + Date.now();
  await dbPut("money", { id: mid, date: ymd(new Date()), kind: "in", cat: "gam3eya", amount: g.amount, note: "قبضت جمعية: " + d.name, manual: 1, due: d.id });
  d.got = { date: ymd(new Date()), amount: g.amount, mid }; await dbPut("dues", d);
  await load(); renderAll(); toast("💰 مبروك ✅");
}

/* ---------- render: log ---------- */
function renderLog() {
  const el = $("#logList");
  if (!shifts.length) { el.innerHTML = '<div class="card empty">السجل فاضي. أيامك هتظهر هنا أول بأول.</div>'; return; }
  let h = "", cur = "";
  // month totals: site hours, door-to-door hours, overtime, days
  const now = Date.now(), tot = {};
  for (const s of shifts) {
    const d = parseYmd(s.date), mk = MONTHS[d.getMonth()] + " " + d.getFullYear(), c = calc(s, now), t = tot[mk] = tot[mk] || { site: 0, all: 0, ot: 0, n: 0 };
    t.site += c.site || 0; t.all += c.total || 0; t.ot += otOf(c.site); t.n++;
  }
  for (const s of shifts) {
    const d = parseYmd(s.date), mk = MONTHS[d.getMonth()] + " " + d.getFullYear();
    if (mk !== cur) { const t = tot[mk];
      h += `<div class="mh">${mk}</div><div class="card logSum"><div><small>ساعات الشغل</small><b>${hrs(t.site)}</b></div><div><small>من الباب للباب</small><b>${hrs(t.all)}</b></div>
        <div><small>إضافي</small><b class="otc">${hrs(t.ot)}</b></div><div><small>أيام</small><b>${t.n}</b></div></div>`; cur = mk; }
    const c = calc(s, now), e = s.ev, f = isFri(s.date);
    const times = [e.ride, e.in, e.out, e.home].map(x => x ? hhmm(x.t) : "--:--").join(" → ");
    h += `<button class="day${f ? " fri" : ""}" data-id="${s.id}"><div class="dd"><b>${d.getDate()}</b><small>${dayName(s.date)}</small></div>
      <div class="di"><b>${f ? "✨ جمعة إضافي" : s.done ? "يوم شغل" : "⏳ شغال دلوقتي"}</b>${s.manual ? " • يدوي" : ""}<div class="dt">${times}</div>
      رايح ${dur(c.to)} • راجع ${dur(c.back)}${otOf(c.site) > 0 ? ` • <span class="otc">⏱️ إضافي ${dur(otOf(c.site))}</span>` : ""}</div>
      <div class="dh"><b>${c.site != null ? hrs(c.site) : "—"}</b><small>ساعة شغل</small>${c.total != null ? `<em>الكل ${hrs(c.total)} س</em>` : ""}</div></button>`;
  }
  el.innerHTML = h;
  el.querySelectorAll(".day").forEach(b => b.onclick = () => openShift(b.dataset.id));
}

/* ---------- shift sheet: details + edit ---------- */
/* ---------- رجوع: the phone's back button (and «→ رجوع» at the top) closes whatever is open, one step at a time ----------
 * Every sheet / photo / camera / tab other than النهارده pushes a history entry; back pops it and closes that thing.
 * Closing with a button calls navClose(entry) = close now + drop its history entry. Nothing open → back leaves the app. */
const NAV = [];
function navOpen(close) { const e = { close, done: false }; NAV.push(e); history.pushState({ mw: NAV.length }, ""); navUI(); return e; }
function navClose(e) {
  if (!e || e.done) return; e.done = true; e.close();
  if (NAV[NAV.length - 1] === e) history.back(); // its entry is on top: remove it (popstate sees done → nothing more)
  navUI();
}
window.addEventListener("popstate", () => { const e = NAV.pop(); if (e && !e.done) { e.done = true; e.close(); } navUI(); });
function navUI() { const b = $("#backBtn"); if (b) b.hidden = !NAV.some(e => !e.done); }

// ---------- GPS map: put the point, draw the area (Leaflet in lib/leaflet, OSM / satellite tiles) ----------
const GEO_R = { home: 150, site: 300 };
let leafletP = null;
/** Leaflet: our own copy first, then two CDNs (if one is blocked / not cached on the phone). */
function loadLeaflet() { // not "leaflet": Leaflet itself sets window.leaflet
  if (window.L && L.map) return Promise.resolve();
  const SRC = [["lib/leaflet/leaflet.js?v=194", "lib/leaflet/leaflet.css?v=194"],
    ["https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js", "https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css"],
    ["https://unpkg.com/leaflet@1.9.4/dist/leaflet.js", "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"]];
  const one = ([js, css]) => new Promise((ok, bad) => {
    const l = document.createElement("link"); l.rel = "stylesheet"; l.href = css; document.head.appendChild(l);
    const s = document.createElement("script"); s.src = js;
    const t = setTimeout(() => bad("timeout"), 15000);
    s.onload = () => { clearTimeout(t); window.L && L.map ? ok() : bad("empty"); };
    s.onerror = () => { clearTimeout(t); s.remove(); l.remove(); bad("err"); };
    document.head.appendChild(s);
  });
  return leafletP = leafletP || SRC.reduce((p, x) => p.catch(() => one(x)), Promise.reject()).catch(e => { leafletP = null; throw e; });
}
async function geoMap(kind, at, other, after) {
  const home = kind === "home", nm = home ? "البيت" : "الموقع";
  toast("بفتح الخريطة…");
  try { await loadLeaflet(); } catch (e) { return toast(navigator.onLine ? "الخريطة مش راضية تحمّل، اقفل التطبيق وافتحه وجرّب تاني" : "محتاج نت عشان الخريطة"); }
  sheet(`<h3>${home ? "🏠" : "🏗️"} حدّد ${nm} على الخريطة</h3>
    <small class="mut mHint">دوس على الخريطة أو اسحب النقطة لمكان ${nm}، وكبّر أو صغّر الدايرة من الشريط أو اسحب النقطة البيضا اللي على طرفها. لما تدخل أو تخرج من الدايرة دي بيتسجل.</small>
    <div class="gmWrap"><div id="gMap"></div>
      <div class="gmTop"><button class="chip on" data-ly="map">🗺️ خريطة</button><button class="chip" data-ly="sat">🛰️ قمر صناعي</button></div>
      <button class="gmMe" id="gMe" title="مكاني">🎯</button></div>
    <button class="btn wide" id="gHere">📌 حط النقطة على مكاني دلوقتي</button>
    <label class="gmR">المساحة حواليه: <b id="gRv"></b><input type="range" id="gR" min="50" max="1000" step="10"></label>
    <div class="btns"><button class="btn pri" id="gSave">💾 احفظ ${nm}</button><button class="btn" id="gNo">إلغاء</button></div>`);
  $("#gNo").onclick = closeSheet;
  let r = Math.round((at && at.r) || GEO_R[kind]);
  const start = at || other;
  const map = L.map("gMap", { zoomControl: false, attributionControl: true }).setView(start ? [start.lat, start.lng] : [30.05, 31.24], start ? 16 : 6);
  const lay = {
    map: L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" }),
    sat: L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, attribution: "© Esri" })
  };
  let cur = lay.map.addTo(map);
  document.querySelectorAll("[data-ly]").forEach(b => b.onclick = () => {
    map.removeLayer(cur); cur = lay[b.dataset.ly].addTo(map);
    document.querySelectorAll("[data-ly]").forEach(x => x.classList.toggle("on", x === b));
  });
  if (other) L.circle([other.lat, other.lng], { radius: other.r || GEO_R[home ? "site" : "home"], color: "#7d8799", weight: 1, fillOpacity: .08, dashArray: "4 4", interactive: false })
    .addTo(map).bindTooltip(home ? "الموقع" : "البيت", { permanent: true, direction: "center", className: "gmTip" });
  const col = home ? "#4cc38a" : "#f5a524";
  let dot = null, ring = null, edge = null;
  const edgeAt = c => { const d = r / 111320 / Math.cos(c.lat * Math.PI / 180); return L.latLng(c.lat, c.lng + d); };
  const fit = force => { if (ring && (force || !map.getBounds().contains(ring.getBounds()))) map.fitBounds(ring.getBounds(), { padding: [30, 30], maxZoom: 18 }); };
  const showR = () => { $("#gRv").textContent = r + " متر"; $("#gR").value = r; };
  const put = c => {
    if (!dot) {
      ring = L.circle(c, { radius: r, color: col, weight: 2, fillColor: col, fillOpacity: .18, interactive: false }).addTo(map);
      dot = L.marker(c, { draggable: true, icon: L.divIcon({ className: "gmDot", html: `<i style="background:${col}"></i>`, iconSize: [26, 26], iconAnchor: [13, 13] }) }).addTo(map);
      edge = L.marker(edgeAt(c), { draggable: true, icon: L.divIcon({ className: "gmEdge", html: "<i></i>", iconSize: [26, 26], iconAnchor: [13, 13] }) }).addTo(map);
      dot.on("drag", e => { ring.setLatLng(e.latlng); edge.setLatLng(edgeAt(e.latlng)); });
      edge.on("drag", e => { r = Math.max(50, Math.min(1000, Math.round(map.distance(dot.getLatLng(), e.latlng) / 10) * 10)); ring.setRadius(r); showR(); });
      edge.on("dragend", () => { edge.setLatLng(edgeAt(dot.getLatLng())); fit(); });
    } else { dot.setLatLng(c); ring.setLatLng(c); edge.setLatLng(edgeAt(c)); }
  };
  if (at) { put(L.latLng(at.lat, at.lng)); fit(true); }
  map.on("click", e => put(e.latlng));
  $("#gR").oninput = e => { r = +e.target.value; showR(); if (ring) { ring.setRadius(r); edge.setLatLng(edgeAt(dot.getLatLng())); } };
  $("#gR").onchange = () => fit();
  showR();
  // you, live (like Google Maps): blue dot + how sure the GPS is + the way you face / walk
  let my = null, myAcc = null, myDot = null, head = null, first = !at && !other, wid = null;
  const coneHTML = () => `<div class="me"><i class="cone" style="${head == null ? "display:none" : `transform:rotate(${head}deg)`}"></i><b></b></div>`;
  const drawMe = () => {
    if (!my) return;
    if (!myDot) {
      myAcc = L.circle(my, { radius: my.acc, color: "#4285f4", weight: 1, fillColor: "#4285f4", fillOpacity: .12, interactive: false }).addTo(map);
      myDot = L.marker(my, { interactive: false, zIndexOffset: 1000, icon: L.divIcon({ className: "gmMeI", html: coneHTML(), iconSize: [80, 80], iconAnchor: [40, 40] }) }).addTo(map);
    } else { myDot.setLatLng(my); myAcc.setLatLng(my).setRadius(my.acc); }
    const cone = myDot.getElement() && myDot.getElement().querySelector(".cone");
    if (cone) { cone.style.display = head == null ? "none" : ""; if (head != null) cone.style.transform = `rotate(${head}deg)`; }
  };
  const alive = () => !!document.getElementById("gMap");
  if (navigator.geolocation) wid = navigator.geolocation.watchPosition(pos => {
    if (!alive()) { navigator.geolocation.clearWatch(wid); return; }
    const c = pos.coords; my = L.latLng(c.latitude, c.longitude); my.acc = Math.min(c.accuracy || 30, 500);
    if (c.heading != null && !isNaN(c.heading) && (c.speed || 0) > .7) head = c.heading; // walking / driving: the real direction
    drawMe();
    if (first) { first = false; map.setView(my, 17); }
  }, () => {}, { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 });
  const compass = e => {
    if (!alive()) { removeEventListener("deviceorientationabsolute", compass); removeEventListener("deviceorientation", compass); return; }
    let h = e.webkitCompassHeading != null ? e.webkitCompassHeading : e.absolute || e.type === "deviceorientationabsolute" ? 360 - (e.alpha || 0) : null;
    if (h == null) return;
    h = (h + (screen.orientation ? screen.orientation.angle || 0 : 0)) % 360;
    head = head == null ? h : head + ((((h - head) % 360) + 540) % 360 - 180) * .3; // smooth
    drawMe();
  };
  addEventListener("deviceorientationabsolute", compass); addEventListener("deviceorientation", compass);
  $("#gMe").onclick = () => my ? map.setView(my, Math.max(map.getZoom(), 17)) : toast("لسه بدوّر على مكانك… اطلع في مكان مفتوح");
  $("#gHere").onclick = () => { if (!my) return toast("لسه بدوّر على مكانك…"); put(my); fit(true); toast(`اتحطت على مكانك (دقة ${Math.round(my.acc)} متر)`); };
  setTimeout(() => { map.invalidateSize(); fit(!!at); }, 300);
  $("#gSave").onclick = () => {
    if (!dot) return toast(`دوس على الخريطة في مكان ${nm} الأول`);
    if (!MishwariApp.geoSet) { toast("حدّث التطبيق لنسخة 2.3 الأول (من تحت في الإعدادات)"); return; }
    const c = dot.getLatLng();
    MishwariApp.geoSet(kind, c.lat, c.lng, r);
    closeSheet(); toast(`${home ? "🏠" : "🏗️"} اتحفظ ${nm} ✅ (${r} متر)`); after && after();
  };
}

/* ---------- «أماكني»: every place on one map (APK 2.5+, MishwariApp.geoPlaces) ----------
 * place = {id, name, ic, lat, lng, r, enter: step|"", exit: step|""}: arriving / leaving there records that step by itself. */
const PL_IC = ["🏠", "🏗️", "🚐", "🅿️", "🏢", "⛽", "🏪", "🕌", "☕", "📍"];
const PL_ACT = [["", "ولا حاجة"], ["ride", "🚐 ركبت"], ["in", "🏗️ دخلت الموقع"], ["out", "🚪 طلعت"], ["home", "🏠 وصلت"]];
const actCol = p => ({ ride: "#ffb020", in: "#22c55e", out: "#ef4444", home: "#3b82f6" }[p.enter || p.exit] || "#a78bfa");
const actTxt = p => [p.enter && "لما توصل: " + PL_ACT.find(a => a[0] === p.enter)[1], p.exit && "لما تمشي: " + PL_ACT.find(a => a[0] === p.exit)[1]].filter(Boolean).join(" • ") || "مش بيسجّل حاجة";
/** Live blue dot + accuracy + heading on a Leaflet map (like Google Maps). Returns () => latest position or null. */
function liveMe(map, alive, onFirst) {
  let my = null, acc = null, dot = null, head = null, wid = null;
  const draw = () => {
    if (!my) return;
    if (!dot) {
      acc = L.circle(my, { radius: my.acc, color: "#4285f4", weight: 1, fillColor: "#4285f4", fillOpacity: .12, interactive: false }).addTo(map);
      dot = L.marker(my, { interactive: false, zIndexOffset: 1000, icon: L.divIcon({ className: "gmMeI", html: '<div class="me"><i class="cone" style="display:none"></i><b></b></div>', iconSize: [80, 80], iconAnchor: [40, 40] }) }).addTo(map);
    } else { dot.setLatLng(my); acc.setLatLng(my).setRadius(my.acc); }
    const cone = dot.getElement() && dot.getElement().querySelector(".cone");
    if (cone) { cone.style.display = head == null ? "none" : ""; if (head != null) cone.style.transform = `rotate(${head}deg)`; }
  };
  if (navigator.geolocation) wid = navigator.geolocation.watchPosition(pos => {
    if (!alive()) { navigator.geolocation.clearWatch(wid); return; }
    const c = pos.coords, first = !my; my = L.latLng(c.latitude, c.longitude); my.acc = Math.min(c.accuracy || 30, 500);
    if (c.heading != null && !isNaN(c.heading) && (c.speed || 0) > .7) head = c.heading;
    draw(); if (first && onFirst) onFirst(my);
  }, () => {}, { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 });
  const compass = e => {
    if (!alive()) { removeEventListener("deviceorientationabsolute", compass); return; }
    let h = e.webkitCompassHeading != null ? e.webkitCompassHeading : 360 - (e.alpha || 0);
    h = (h + (screen.orientation ? screen.orientation.angle || 0 : 0)) % 360;
    head = head == null ? h : head + ((((h - head) % 360) + 540) % 360 - 180) * .3;
    draw();
  };
  addEventListener("deviceorientationabsolute", compass);
  return () => my;
}
async function placesMap(list, after) {
  toast("بفتح الخريطة…");
  try { await loadLeaflet(); } catch (e) { return toast(navigator.onLine ? "الخريطة مش راضية تحمّل، اقفل التطبيق وافتحه وجرّب تاني" : "محتاج نت عشان الخريطة"); }
  let places = JSON.parse(JSON.stringify(list || [])), sel = null;
  sheet(`<h3>🗺️ أماكني</h3>
    <small class="mut mHint">دوس على الخريطة في أي مكان عشان تضيف نقطة، وحدّد هي إيه ولما توصلها أو تمشي منها يتسجل إيه. دوس على أي دايرة عشان تعدّلها.</small>
    <div class="gmWrap"><div id="gMap"></div>
      <div class="gmTop"><button class="chip on" data-ly="map">🗺️ خريطة</button><button class="chip" data-ly="sat">🛰️ قمر صناعي</button></div>
      <button class="gmMe" id="gMe" title="مكاني">🎯</button></div>
    <button class="btn wide" id="gHere">📌 ضيف نقطة على مكاني دلوقتي</button>
    <div id="plEd"></div>
    <div id="plList"></div>
    <div class="btns"><button class="btn pri" id="gSave">💾 احفظ الأماكن</button><button class="btn" id="gNo">إلغاء</button></div>`);
  $("#gNo").onclick = closeSheet;
  const alive = () => !!document.getElementById("gMap");
  const first = places[0];
  const map = L.map("gMap", { zoomControl: false }).setView(first ? [first.lat, first.lng] : [30.05, 31.24], first ? 15 : 6);
  const lay = {
    map: L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" }),
    sat: L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, attribution: "© Esri" })
  };
  let cur = lay.map.addTo(map);
  document.querySelectorAll("[data-ly]").forEach(b => b.onclick = () => {
    map.removeLayer(cur); cur = lay[b.dataset.ly].addTo(map);
    document.querySelectorAll("[data-ly]").forEach(x => x.classList.toggle("on", x === b));
  });
  if (places.length > 1) map.fitBounds(L.latLngBounds(places.map(p => [p.lat, p.lng])).pad(.3));
  const me = liveMe(map, alive, my => { if (!places.length) map.setView(my, 16); });
  const layers = {};
  const edgeAt = p => L.latLng(p.lat, p.lng + p.r / 111320 / Math.cos(p.lat * Math.PI / 180));
  const draw = p => {
    const old = layers[p.id]; if (old) old.forEach(x => map.removeLayer(x));
    const on = sel === p, col = actCol(p);
    const ring = L.circle([p.lat, p.lng], { radius: p.r, color: col, weight: on ? 3 : 2, fillColor: col, fillOpacity: on ? .22 : .12 }).addTo(map);
    ring.on("click", e => { L.DomEvent.stopPropagation(e); pick(p); });
    const lbl = L.marker([p.lat, p.lng], { draggable: on, icon: L.divIcon({ className: "plLbl" + (on ? " on" : ""), html: `<i style="border-color:${col}">${p.ic}</i><span>${esc(p.name)}</span>`, iconSize: [40, 40], iconAnchor: [20, 20] }) }).addTo(map);
    lbl.on("click", () => pick(p));
    const L2 = [ring, lbl];
    if (on) {
      const edge = L.marker(edgeAt(p), { draggable: true, icon: L.divIcon({ className: "gmEdge", html: "<i></i>", iconSize: [26, 26], iconAnchor: [13, 13] }) }).addTo(map);
      lbl.on("drag", e => { p.lat = e.latlng.lat; p.lng = e.latlng.lng; ring.setLatLng(e.latlng); edge.setLatLng(edgeAt(p)); });
      edge.on("drag", e => { p.r = Math.max(50, Math.min(1000, Math.round(map.distance([p.lat, p.lng], e.latlng) / 10) * 10)); ring.setRadius(p.r); const s = $("#plR"); if (s) { s.value = p.r; $("#plRv").textContent = p.r + " متر"; } });
      edge.on("dragend", () => edge.setLatLng(edgeAt(p)));
      L2.push(edge);
    }
    layers[p.id] = L2;
  };
  const redraw = () => places.forEach(draw);
  const chips = (k, p) => PL_ACT.map(([v, t]) => `<button data-${k}="${v}" class="${(p[k] || "") === v ? "on" : ""}">${t}</button>`).join("");
  const editor = () => {
    const p = sel, el = $("#plEd");
    if (!p) { el.innerHTML = ""; return; }
    el.innerHTML = `<div class="card plCard"><div class="ch"><b>${p.ic} ${esc(p.name)}</b><button class="link" id="plDone">تمام ✓</button></div>
      <div class="form"><label>اسم المكان<input type="text" id="plName" value="${esc(p.name)}" placeholder="مثلاً: البيت / موقف العربية / الموقع"></label></div>
      <div class="chips plIc">${PL_IC.map(i => `<button data-ic="${i}" class="${i === p.ic ? "on" : ""}">${i}</button>`).join("")}</div>
      <label class="gmR">المساحة حواليه: <b id="plRv">${p.r} متر</b><input type="range" id="plR" min="50" max="1000" step="10" value="${p.r}"></label>
      <div class="plQ">📥 لما أوصل هنا يتسجّل:</div><div class="chips">${chips("enter", p)}</div>
      <div class="plQ">📤 لما أمشي من هنا يتسجّل:</div><div class="chips">${chips("exit", p)}</div>
      <button class="btn dan wide" id="plDel">🗑️ امسح المكان ده</button></div>`;
    $("#plName").oninput = e => { p.name = e.target.value; draw(p); list_(); };
    el.querySelectorAll("[data-ic]").forEach(b => b.onclick = () => { p.ic = b.dataset.ic; editor(); draw(p); list_(); });
    el.querySelectorAll("[data-enter]").forEach(b => b.onclick = () => { p.enter = b.dataset.enter; editor(); draw(p); list_(); });
    el.querySelectorAll("[data-exit]").forEach(b => b.onclick = () => { p.exit = b.dataset.exit; editor(); draw(p); list_(); });
    $("#plR").oninput = e => { p.r = +e.target.value; $("#plRv").textContent = p.r + " متر"; draw(p); };
    $("#plDone").onclick = () => pick(null);
    $("#plDel").onclick = () => { if (!confirm("تمسح «" + p.name + "»؟")) return; (layers[p.id] || []).forEach(x => map.removeLayer(x)); places = places.filter(x => x !== p); sel = null; editor(); list_(); };
  };
  const list_ = () => {
    $("#plList").innerHTML = places.length ? `<div class="dh">الأماكن (${places.length})</div>` + places.map((p, i) => `<button class="plRow${p === sel ? " on" : ""}" data-pi="${i}"><b>${p.ic} ${esc(p.name)}</b><small>${actTxt(p)} • ${p.r} متر</small></button>`).join("")
      : '<div class="empty">لسه مفيش أماكن — دوس على الخريطة في مكان البيت</div>';
    $("#plList").querySelectorAll("[data-pi]").forEach(b => b.onclick = () => { const p = places[+b.dataset.pi]; pick(p); map.setView([p.lat, p.lng], Math.max(map.getZoom(), 16)); $("#gMap").scrollIntoView({ behavior: "smooth", block: "center" }); });
  };
  const pick = p => { const was = sel; sel = p; if (was) draw(was); if (p) draw(p); editor(); list_(); };
  const add = ll => {
    const n = places.length, guess = !places.some(x => x.enter === "home") ? ["البيت", "🏠", "home", "ride"] : !places.some(x => x.enter === "in") ? ["الموقع", "🏗️", "in", "out"] : ["مكان " + (n + 1), "📍", "", ""];
    const p = { id: "p" + Date.now().toString(36), name: guess[0], ic: guess[1], lat: ll.lat, lng: ll.lng, r: guess[2] === "in" ? 300 : 150, enter: guess[2], exit: guess[3] };
    places.push(p); pick(p);
    toast("اتضاف «" + p.name + "» — غيّر اسمه ونوعه من تحت");
  };
  map.on("click", e => { if (sel) return pick(null); add(e.latlng); });
  $("#gMe").onclick = () => { const m = me(); m ? map.setView(m, Math.max(map.getZoom(), 17)) : toast("لسه بدوّر على مكانك… اطلع في مكان مفتوح"); };
  $("#gHere").onclick = () => { const m = me(); if (!m) return toast("لسه بدوّر على مكانك…"); map.setView(m, 17); add(m); };
  redraw(); list_();
  setTimeout(() => map.invalidateSize(), 300);
  $("#gSave").onclick = () => {
    const clean = places.map(p => ({ id: p.id, name: (p.name || "").trim() || "مكان", ic: p.ic, lat: +p.lat, lng: +p.lng, r: +p.r, enter: p.enter || "", exit: p.exit || "" }));
    MishwariApp.geoPlaces(JSON.stringify(clean));
    closeSheet(); toast("اتحفظت " + clean.length + " أماكن ✅"); after && after();
  };
}

let sheetNav = null;
function sheet(html) {
  $("#sheet").innerHTML = '<button class="sx" aria-label="إغلاق">✕</button>' + html; $("#sheetBg").hidden = false;
  $("#sheet .sx").onclick = closeSheet;
  if (!sheetNav || sheetNav.done) sheetNav = navOpen(() => { $("#sheetBg").hidden = true; });
}
function closeSheet() { if (sheetNav && !sheetNav.done) navClose(sheetNav); else $("#sheetBg").hidden = true; }
/** Forgot to press, or pressed late: fix today's times by hand. */
function editToday() {
  const sh = active || shifts.find(s => s.date === ymd(new Date()));
  if (sh) openShift(sh.id); else toast("لسه مفيش حاجة متسجلة النهارده");
}
async function openShift(id) {
  const s = id ? shifts.find(x => x.id === id) : null;
  const sh = s || { id: "s" + Date.now(), date: ymd(new Date()), ev: {}, done: true, manual: true };
  const c = calc(sh, Date.now());
  const ph = STEPS.filter(x => sh.ev[x.k] && sh.ev[x.k].photo);
  sheet(`<h3>${s ? dayName(sh.date) + " " + parseYmd(sh.date).getDate() + " " + MONTHS[parseYmd(sh.date).getMonth()] : "إضافة يوم يدوي"} ${s && isFri(sh.date) ? '<span class="tag fri">إضافي</span>' : ""}</h3>
    ${s ? `<div class="row3"><div class="stat"><small>رايح</small><b>${dur(c.to)}</b></div><div class="stat"><small>الموقع</small><b>${dur(c.site)}</b></div><div class="stat"><small>راجع</small><b>${dur(c.back)}</b></div></div>
    <div class="stat" style="margin-bottom:10px"><small>من ساعة ما ركبت لحد ما نزلت</small><b>${dur(c.total)}</b></div>` : ""}
    ${ph.length ? `<div class="photos">${ph.map(x => `<figure><img data-ph="${sh.ev[x.k].photo}" alt=""><figcaption>${x.ic} ${x.lbl}</figcaption></figure>`).join("")}</div>` : ""}
    <div class="form">
      <label>التاريخ<input type="date" id="eDate" value="${sh.date}"></label>
      ${STEPS.map(x => `<label>${x.ic} ${x.lbl}<input type="time" id="e_${x.k}" value="${sh.ev[x.k] ? hhmm(sh.ev[x.k].t) : ""}"></label>`).join("")}
      <small style="color:var(--mut)">لو رجعت بعد نص الليل، الوقت هيتحسب على اليوم اللي بعده لوحده.</small>
    </div>
    <div class="btns"><button class="btn pri" id="eSave">💾 حفظ</button>${s ? '<button class="btn dan" id="eDel">🗑️ مسح اليوم</button>' : ""}</div>
    <button class="btn wide" id="eClose">إغلاق</button>`);
  fillPhotos($("#sheet"));
  $("#eClose").onclick = closeSheet;
  $("#eSave").onclick = async () => {
    const date = $("#eDate").value; if (!date) return toast("اختار التاريخ");
    const base = parseYmd(date).getTime(); let prev = null, any = false;
    for (const x of STEPS) {
      const v = $("#e_" + x.k).value;
      if (!v) { if (sh.ev[x.k] && sh.ev[x.k].photo) await dbDel("photos", sh.ev[x.k].photo); delete sh.ev[x.k]; continue; }
      let t = base + toMin(v) * 60000; if (prev != null && t < prev) t += 86400000; prev = t; any = true;
      sh.ev[x.k] = { t, photo: sh.ev[x.k] ? sh.ev[x.k].photo : null };
    }
    if (!any) return toast("اكتب وقت واحد على الأقل");
    sh.date = date; if (!s) sh.done = true;
    if (sh.ev.home) sh.done = true;
    await dbPut("shifts", sh); closeSheet(); await load(); renderAll(); toast("اتحفظ ✅");
  };
  if (s) $("#eDel").onclick = async () => {
    if (!confirm("تمسح اليوم ده وصوره؟")) return;
    for (const x of STEPS) if (sh.ev[x.k] && sh.ev[x.k].photo) await dbDel("photos", sh.ev[x.k].photo);
    await dbDel("shifts", sh.id); closeSheet(); await load(); renderAll(); toast("اتمسح");
  };
}

/* ---------- render: month ---------- */
let mRef = new Date();
function renderMonth() {
  const p = period(mRef), st = stats(p);
  $("#mTitle").textContent = p.title;
  $("#mMoney").innerHTML = moneyHTML(p, false);
  const avg = st.avgIn != null ? tm(parseYmd(p.a).getTime() + st.avgIn * 60000) : "—";
  $("#mStats").innerHTML = [
    ["أيام اشتغلتها", st.days], ["جمع إضافي", st.fri],
    ["ساعات الشغل (في الموقع)", hrs(st.site)], ["ساعات في الطريق", hrs(st.travel)],
    ["بتوصل الموقع في المتوسط", avg], ["⏱️ ساعات إضافي", hrs(st.ot)]
  ].map(([l, v]) => `<div class="stat"><small>${l}</small><b>${v}</b></div>`).join("");
  let h = "", mx = 1; const days = [];
  for (let d = new Date(p.from); d <= p.to; d.setDate(d.getDate() + 1)) { const k = ymd(d); days.push(k); mx = Math.max(mx, st.per[k] || 0); }
  for (const k of days) { const v = st.per[k] || 0; h += `<div class="${isFri(k) ? "f" : ""}${v ? "" : " z"}" style="height:${Math.max(2, v / mx * 100)}%" title="${k}: ${hrs(v)}"></div>`; }
  $("#mBars").innerHTML = h;
  $("#mBars").insertAdjacentHTML("afterend", document.querySelector(".legend") ? "" : '<div class="legend"><span><i style="background:var(--blue)"></i>يوم عادي</span><span><i style="background:var(--ac)"></i>جمعة إضافي</span></div>');
}
function csv() {
  const p = period(mRef), st = stats(p);
  const rows = [["التاريخ", "اليوم", "ركبت العربية", "دخلت الموقع", "طلعت من الموقع", "نزلت من العربية", "الطريق رايح (دقيقة)", "في الموقع (ساعة)", "الطريق راجع (دقيقة)", "الإجمالي (ساعة)", "ساعات إضافي", "جمعة"]];
  for (const s of st.list.slice().reverse()) {
    const c = calc(s, Date.now()), e = s.ev, f = x => x ? hhmm(x.t) : "";
    rows.push([s.date, dayName(s.date), f(e.ride), f(e.in), f(e.out), f(e.home), c.to != null ? Math.round(c.to / 60000) : "", c.site != null ? hrs(c.site) : "", c.back != null ? Math.round(c.back / 60000) : "", c.total != null ? hrs(c.total) : "", c.site != null ? hrs(otOf(c.site)) : "", isFri(s.date) ? "جمعة" : ""]);
  }
  rows.push([]); rows.push(["أيام الشغل", st.days]); rows.push(["جمع إضافي", st.fri]);
  const w = workMoney(p, st);
  rows.push(["ساعات إضافي", hrs(st.ot)]); rows.push(["فلوس الإضافي", Math.round(w.otPay)]);
  rows.push(["المرتب المستحق", Math.round(w.expected)]); rows.push(["استلمت من الشغل", Math.round(w.got)]); rows.push(["الباقي ليك", Math.round(w.left)]);
  rows.push(["مصاريف الشهر", Math.round(w.outAll)]);
  if (w.list.length) { rows.push([]); rows.push(["التاريخ", "النوع", "التصنيف", "المبلغ", "ملاحظة"]);
    for (const m of w.list.slice().reverse()) rows.push([m.date, (KINDS[m.kind] || { lbl: "تحويل" }).lbl, m.kind === "move" ? m.note : catLbl(m.kind, m.cat).replace(/^\S+\s/, ""), m.amount, m.note || ""]); }
  download("\ufeff" + rows.map(r => r.map(v => /[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : v).join(",")).join("\n"), "mishwari-" + p.a + ".csv", "text/csv");
}
function download(data, name, type) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type })); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}

/* ---------- settings + backup ---------- */
function renderSet() {
  $("#sHours").value = S.hours || 8; $("#sOt").value = S.otMult || 1; $("#sKey").value = S.gkey || "";
  $("#sSalary").value = S.salary; $("#sDays").value = S.days; $("#sFriMult").value = S.friMult; $("#sCycle").value = S.cycle; $("#sDue").value = S.due;
  $("#sPhoto").checked = S.photo; $("#sFront").checked = S.front; $("#sLoc").checked = S.loc;
  $("#sLock").checked = S.lockbar !== false; $("#sQPhoto").checked = S.qphoto !== false;
  if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then(e => $("#storageLbl").textContent = "المساحة المستخدمة: " + (e.usage / 1048576).toFixed(1) + " ميجا");
}
function bindSet() {
  const num = (id, k) => $(id).onchange = e => { const v = parseFloat(e.target.value); if (!isNaN(v) && v > 0) { S[k] = v; saveS(); renderAll(); } };
  num("#sHours", "hours"); num("#sOt", "otMult");
  $("#sKey").onchange = e => { S.gkey = e.target.value.trim(); saveS(); renderAll(); toast(S.gkey ? "اتحفظ المفتاح ✅" : "اتشال المفتاح"); };
  num("#sSalary", "salary"); num("#sDays", "days"); num("#sFriMult", "friMult"); num("#sCycle", "cycle");
  $("#sDue").onchange = e => { S.due = e.target.value; saveS(); renderAll(); };
  for (const [id, k] of [["#sPhoto", "photo"], ["#sFront", "front"], ["#sLoc", "loc"], ["#sLock", "lockbar"], ["#sQPhoto", "qphoto"]]) $(id).onchange = e => { S[k] = e.target.checked; saveS(); if (k === "front") facing = null; if (k === "loc" && S.loc) getLoc(); renderHome(); };
  $("#bkOut").onclick = async () => {
    const data = { app: "mishwari", v: 1, at: Date.now(), settings: S, shifts: await dbAll("shifts"), money: await dbAll("money"), dues: await dbAll("dues"), photos: [] };
    if ($("#bkPhotos").checked) for (const p of await dbAll("photos")) data.photos.push({ id: p.id, t: p.t, step: p.step, shift: p.shift, data: await blobToData(p.blob) });
    download(JSON.stringify(data), "mishwari-backup-" + ymd(new Date()) + ".json", "application/json");
  };
  $("#bkIn").onclick = () => $("#bkFile").click();
  $("#bkFile").onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const d = JSON.parse(await f.text()); if (d.app !== "mishwari") throw 0;
      if (!confirm("هترجّع " + d.shifts.length + " يوم" + (d.photos.length ? " و " + d.photos.length + " صورة" : "") + ". الأيام اللي موجودة بنفس الرقم هتتبدل. تمام؟")) return;
      for (const s of d.shifts) await dbPut("shifts", s);
      for (const m of d.money || []) await dbPut("money", m);
      for (const x of d.dues || []) await dbPut("dues", x);
      for (const p of d.photos) await dbPut("photos", { id: p.id, t: p.t, step: p.step, shift: p.shift, blob: await (await fetch(p.data)).blob() });
      if (d.settings) { S = Object.assign({}, DEF, d.settings); saveS(); }
      await load(); renderAll(); renderSet(); toast("رجعت النسخة ✅");
    } catch (err) { toast("الملف ده مش نسخة مشواري"); }
  };
}
const blobToData = b => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); });

/* ---------- shell ---------- */
let view_ = "home";
function renderAll() { renderHome(); if (view_ === "log") renderLog(); if (view_ === "month") renderMonth(); if (view_ === "money") renderMoney(); }
let tabNav = null;
function go(v) {
  if (v !== "home" && (!tabNav || tabNav.done)) tabNav = navOpen(() => go("home")); // back from any tab → النهارده
  if (v === "home" && tabNav && !tabNav.done) { navClose(tabNav); return; }
  view_ = v;
  document.querySelectorAll(".view").forEach(x => x.classList.toggle("on", x.id === "v-" + v));
  document.querySelectorAll(".tabs button").forEach(b => b.classList.toggle("on", b.dataset.v === v));
  if (v === "log") renderLog(); if (v === "month") { mRef = new Date(); renderMonth(); } if (v === "set") renderSet(); if (v === "money") { fRef = new Date(); renderMoney(); }
  scrollTo(0, 0);
}
function tickClock() {
  const d = new Date(); $("#clock").textContent = tm(d);
  $("#todayLbl").textContent = DAYS[d.getDay()] + " " + d.getDate() + " " + MONTHS[d.getMonth()];
  if (view_ === "home" && active) {
    const lastK = STEPS.map(s => s.k).filter(x => active.ev[x]).pop();
    $("#timer").textContent = clock(Date.now() - active.ev[lastK].t);
    if (d.getSeconds() === 0) renderHome();
  }
}
async function init() {
  document.querySelectorAll(".tabs button").forEach(b => b.onclick = () => go(b.dataset.v));
  $("#mainBtn").onclick = () => press(); $("#undoBtn").onclick = undo; $("#editBtn").onclick = editToday; $("#closeBtn").onclick = closeDay;
  $("#addManual").onclick = () => openShift(null);
  $("#fPrev").onclick = () => { fRef = new Date(period(fRef).from.getTime() - 86400000); renderMoney(); };
  $("#fNext").onclick = () => { fRef = new Date(period(fRef).to.getTime() + 86400000); renderMoney(); };
  document.querySelectorAll("[data-add]").forEach(b => b.onclick = () => openMoney(b.dataset.add));
  $("#mPrev").onclick = () => { mRef = new Date(period(mRef).from.getTime() - 86400000); renderMonth(); };
  $("#mNext").onclick = () => { mRef = new Date(period(mRef).to.getTime() + 86400000); renderMonth(); };
  $("#csvBtn").onclick = csv;
  $("#sheetBg").onclick = e => { if (e.target.id === "sheetBg") closeSheet(); };
  $("#viewer").onclick = () => navClose(viewNav);
  $("#backBtn").onclick = () => history.back();
  bindSet();
  // Android app: put the widget / one-step icons on the home screen (MainActivity.pinWidget / pinShortcut)
  if (window.MishwariApp && MishwariApp.takeQueue) $("#lockSet").hidden = false;
  bindVoice();
  if (window.MishwariApp && MishwariApp.pinWidget) {
    $("#pinSet").hidden = false; $("#pinHome").hidden = !!localStorage.getItem("mishwari_pin_hide");
    $("#pinHide").onclick = () => { localStorage.setItem("mishwari_pin_hide", "1"); $("#pinHome").hidden = true; toast("هتلاقيها في الإعدادات ⚙️"); };
    document.querySelectorAll("[data-pinw]").forEach(b => b.onclick = () => toast(MishwariApp.pinWidget() ? "دوس «Add» عشان يتحط على الشاشة" : "ضيفه بإيدك: ضغطة طويلة على الشاشة ← Widgets ← مشواري"));
    document.querySelectorAll("[data-pin]").forEach(b => b.onclick = () => toast(MishwariApp.pinShortcut(b.dataset.pin) ? "دوس «Add» عشان تتحط على الشاشة" : "اضغط ضغطة طويلة على أيقونة مشواري واسحب الخطوة للشاشة"));
  }
  // Android app 1.6+: the side bubble over other apps (Bubble.java). "perm" = waiting for "Display over other apps".
  if (window.MishwariApp && MishwariApp.bubble) {
    const bs = () => {
      let v = "off"; try { v = MishwariApp.bubbleState(); } catch (e) {}
      $("#sBubble").checked = v === "on";
      document.querySelectorAll("[data-bubble]").forEach(b => b.hidden = v === "on");
      if (MishwariApp.bubbleLock) {
        $("#bubbleLockSet").hidden = false;
        const lk = MishwariApp.bubbleLockOn();
        $("#sBubbleLock").checked = lk && v === "on";
        $("#bubbleLockNote").hidden = !lk;
      }
    };
    const ask = on => {
      const r = MishwariApp.bubble(on);
      if (r === "perm") toast("دوّر على مشواري وفعّل «Allow display over other apps» وارجع");
      else if (r === "on") toast("العلامة في جنب الشاشة 👉 دوس عليها، واسحبها لو عايز تغيّر مكانها");
      bs();
    };
    $("#bubbleSet").hidden = false;
    $("#sBubble").onchange = e => { if (!e.target.checked && MishwariApp.bubbleLock) MishwariApp.bubbleLock(false); ask(e.target.checked); };
    if (MishwariApp.bubbleLock) {
      $("#sBubbleLock").onchange = e => {
        const r = MishwariApp.bubbleLock(e.target.checked);
        if (r === "perm") toast("دوّر على مشواري وفعّل «Allow display over other apps» وارجع");
        else if (r === "on") toast("اقفل الشاشة وافتحها تاني 🔒 لو ماظهرتش افتح Other permissions تحت");
        bs();
      };
      $("#miPerms").onclick = () => MishwariApp.xiaomiPerms();
    }
    document.querySelectorAll("[data-bubble]").forEach(b => b.onclick = () => ask(true));
    window.mishwariBubble = bs; bs();
  }
  // Android app 2.2+: GPS auto steps (Geo.java)
  if (window.MishwariApp && MishwariApp.geoState) {
    const gs = () => { try { return JSON.parse(MishwariApp.geoState()); } catch (e) { return {}; } };
    const pt = j => { try { const p = JSON.parse(j); return p && p.lat ? p : null; } catch (e) { return null; } };
    const place = (j, k) => { const p = pt(j); return p ? `✅ متحدد • المساحة حواليه ${Math.round(p.r || GEO_R[k])} متر` : "لسه ما حدّدتوش"; };
    const draw = () => {
      const g = gs();
      $("#geoSet").hidden = false; $("#sGeo").checked = !!g.on; $("#geoBody").hidden = !g.on;
      const need = g.perm !== "ok";
      $("#geoPermBtn").hidden = !need; $("#geoPermNote").hidden = !need;
      $("#geoPermNote").innerHTML = g.perm === "bg" ? "محتاج المكان يكون شغال طول الوقت: دوس الزرار واختار <b>Allow all the time</b>" : "محتاج إذن المكان الأول";
      $("#geoHome").textContent = place(g.home, "home"); $("#geoSite").textContent = place(g.site, "site");
      const v2 = !!MishwariApp.geoPlaces; let pls = []; try { pls = JSON.parse(g.places || "[]"); } catch (e) {}
      $("#geoOld").hidden = v2; $("#geoNew").hidden = !v2;
      if (v2) $("#plSum").innerHTML = pls.length ? pls.map(p => `<div class="plRow"><b>${p.ic} ${esc(p.name)} ${g.st && g.st[p.id] === 1 ? '<em class="here">إنت هنا</em>' : ""}</b><small>${actTxt(p)} • ${p.r} متر</small></div>`).join("") : '<div class="empty">لسه مفيش أماكن</div>';
      const nowEl = $("#geoNow"); let last = null; try { last = JSON.parse(g.last || "null"); } catch (e) {}
      nowEl.hidden = !g.on || !("watch" in g);
      if (!nowEl.hidden) {
        let where = g.inHome === 1 ? "🏠 في البيت" : g.inSite === 1 ? "🏗️ في الموقع" : (g.inHome === 0 || g.inSite === 0) ? "🛣️ برّه البيت والموقع" : "لسه بيحدد";
        if (g.v === 2) { const ps = JSON.parse(g.places || "[]"), inn = ps.filter(p => g.st[p.id] === 1), known = ps.some(p => g.st[p.id] >= 0);
          where = inn.length ? inn.map(p => p.ic + " في " + esc(p.name)).join(" و") : known ? "🛣️ برّه كل أماكنك" : "لسه بيحدد"; }
        const ago = last ? Math.round((Date.now() - last.t) / 60000) : null;
        nowEl.innerHTML = !g.watch ? "⚠️ المتابعة واقفة: اسمح بالمكان «Allow all the time» واحفظ البيت أو الموقع"
          : `📡 دلوقتي: <b>${where}</b>${ago != null ? ` • آخر مكان من ${ago < 1 ? "أقل من دقيقة" : ago + " دقيقة"} (دقة ${last.acc} متر)` : ""}` + (() => { try { const pd = JSON.parse(g.pend || "null"); const st = pd && STEPS.find(x => x.k === pd.k);
            return st ? `<br>⏳ هسجّل «${st.ic} ${st.lbl}» الساعة ${hhmm(pd.t)} لو مارجعتش (فاضل ${Math.max(0, Math.ceil((pd.due - Date.now()) / 60000))} دقيقة)` : ""; } catch (e) { return ""; } })();
      }
    };
    window.mishwariGeo = j => {
      let r = {}; try { r = JSON.parse(j); } catch (e) {}
      if (r.ok) toast(r.ok === "home" ? "🏠 اتحفظ البيت ✅" : "🏗️ اتحفظ الموقع ✅");
      else if (r.err === "perm") { toast("اسمح بالمكان الأول"); MishwariApp.geoPerm(); }
      else if (r.err) toast("مش لاقي GPS، اطلع في مكان مفتوح وجرّب تاني");
      draw();
    };
    $("#sGeo").onchange = e => { MishwariApp.geoOn(e.target.checked); if (e.target.checked && gs().perm !== "ok") MishwariApp.geoPerm(); draw(); };
    $("#geoPermBtn").onclick = () => MishwariApp.geoPerm();
    document.querySelectorAll("[data-here]").forEach(b => b.onclick = () => { toast("بجيب مكانك…"); MishwariApp.geoHere(b.dataset.here); });
    $("#plOpen").onclick = () => { const g = gs(); let ps = []; try { ps = JSON.parse(g.places || "[]"); } catch (e) {} placesMap(ps, draw); };
    document.querySelectorAll("[data-map]").forEach(b => b.onclick = () => { const g = gs(); geoMap(b.dataset.map, pt(g[b.dataset.map]), pt(g[b.dataset.map === "home" ? "site" : "home"]), draw); });
    document.addEventListener("visibilitychange", () => { if (!document.hidden) draw(); });
    draw();
  }
  // Android app: in-app update (MainActivity's window.MishwariApp → Updater.java)
  if (window.MishwariApp) {
    $("#updCard").hidden = false;
    try { $("#updVer").textContent = "النسخة اللي عندك: " + MishwariApp.version(); } catch (e) {}
    try { const l = MishwariApp.updateLog && MishwariApp.updateLog(); if (l) { $("#updLog").hidden = false; $("#updLog").textContent = "آخر محاولة: " + l; } } catch (e) {}
    $("#updBtn").onclick = () => MishwariApp.checkUpdate();
  }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  await load(); await importQueue(); renderAll(); tickClock(); setInterval(tickClock, 1000);
  // a home-screen button (widget / shortcut) opened the app with ?do=<step>: record that step right away
  const want = new URLSearchParams(location.search).get("do");
  if (want) { history.replaceState(null, "", location.pathname); press(want); }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { load().then(importQueue).then(renderAll); } });
  if ("serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("sw.js").catch(() => {});
}
init();
