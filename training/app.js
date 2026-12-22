(function () {
  "use strict";

  const S = HSE.store;
  const U = HSE.util;
  const CFG = window.HSE_CONFIG || {};

  const LIBS = {
    jsqr: "https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js",
    face: "https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.13/dist/face-api.js",
    faceModels: "https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.13/model/",
    xlsx: "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js",
    ocr: "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js",
    ocrWorker: "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js",
    ocrCore: "https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1",
    ocrLang: "https://cdn.jsdelivr.net/npm/@tesseract.js-data/ara@1.0.0/4.0.0_best_int"
  };

  const TOPICS = [
    "العمل على ارتفاعات", "مهمات الوقاية الشخصية PPE", "السلامة الكهربائية", "الإجهاد الحراري وشرب المياه",
    "المعدات الثقيلة وحركة المعدات", "عمليات الرفع والأوناش", "الحفر والخنادق", "مكافحة الحريق",
    "الإسعافات الأولية", "النظافة والترتيب Housekeeping", "الرفع اليدوي للأحمال", "تصاريح العمل Permit to Work",
    "العزل والإغلاق LOTO", "الطوارئ والإخلاء", "الإبلاغ عن الحوادث والـ Near Miss", "التعامل مع الألواح الشمسية والبطاريات"
  ];

  const GOVS = {
    "01": "القاهرة", "02": "الإسكندرية", "03": "بورسعيد", "04": "السويس", "11": "دمياط", "12": "الدقهلية",
    "13": "الشرقية", "14": "القليوبية", "15": "كفر الشيخ", "16": "الغربية", "17": "المنوفية", "18": "البحيرة",
    "19": "الإسماعيلية", "21": "الجيزة", "22": "بني سويف", "23": "الفيوم", "24": "المنيا", "25": "أسيوط",
    "26": "سوهاج", "27": "قنا", "28": "أسوان", "29": "الأقصر", "31": "البحر الأحمر", "32": "الوادي الجديد",
    "33": "مطروح", "34": "شمال سيناء", "35": "جنوب سيناء", "88": "خارج الجمهورية"
  };

  const TYPE_LABEL = { induction: "اندكشن", daily: "محاضرة يومية" };

  /* ================= DOM helpers ================= */
  const $ = (s, r = document) => r.querySelector(s);
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const k in attrs) {
        const v = attrs[k];
        if (v == null || v === false) continue;
        if (k === "class") el.className = v;
        else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
        else if (k === "html") el.innerHTML = v; // only for trusted static markup
        else if (k in el && typeof v !== "string") el[k] = v;
        else el.setAttribute(k, v === true ? "" : v);
      }
    }
    for (const kid of kids.flat(Infinity)) {
      if (kid == null || kid === false) continue;
      el.appendChild(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    }
    return el;
  }
  const svgIcon = (d) => h("span", { class: "ico", "aria-hidden": "true", html: '<svg viewBox="0 0 24 24">' + d + "</svg>" });
  const ICONS = {
    home: '<path d="M3 11 12 3l9 8M5 9.5V21h14V9.5"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
    talk: '<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M2.5 20v-2a6.5 6.5 0 0 1 13 0v2zM15.5 14.5a5 5 0 0 1 6 5.5h-4"/>',
    add: '<circle cx="10" cy="8" r="4"/><path d="M2.5 21v-1.5a7.5 7.5 0 0 1 12-6M19 14v7M15.5 17.5h7"/>',
    admin: '<path d="M3 20.5h18"/><rect x="4.5" y="12" width="3.5" height="7.5" rx=".5"/><rect x="10.25" y="8" width="3.5" height="11.5" rx=".5"/><rect x="16" y="4" width="3.5" height="15.5" rx=".5"/>',
    qr: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 17h4v4h-4"/>',
    id: '<rect x="2.5" y="5" width="19" height="14" rx="2"/><circle cx="8.5" cy="11" r="2.2"/><path d="M5 16a3.5 3.5 0 0 1 7 0M14.5 10h4.5M14.5 14h3.5"/>',
    camera: '<path d="M3 8h4l2-3h6l2 3h4v12H3z"/><circle cx="12" cy="13" r="4"/>',
    face: '<circle cx="12" cy="12" r="9"/><path d="M9 10h.01M15 10h.01M8.5 15a5 5 0 0 0 7 0"/>',
    name: '<path d="M4 20h16M6 16l5-12h2l5 12M8 12h8"/>',
    print: '<path d="M6 9V3h12v6M6 18H4v-7h16v7h-2M7 14h10v7H7z"/>',
    check: '<path d="m5 12 4.5 4.5L19 7"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>'
  };
  const icon = (n) => svgIcon(ICONS[n] || "");
  const LOGO_SVG = '<svg class="logo-svg" viewBox="0 0 24 24" aria-hidden="true"><path class="lg-shield" pathLength="1" d="M12 2.5 20 6v5.5c0 5-3.5 8-8 10-4.5-2-8-5-8-10V6z"/><path class="lg-check" pathLength="1" d="m8.5 12 2.3 2.3 4.8-5"/></svg>';
  const animLogo = (cls = "") => h("div", { class: "logo-anim " + cls, html: '<span class="lg-ring"></span>' + LOGO_SVG });
  // tap the credit → «عن المطوّر» sheet (who made it + WhatsApp/call/suggest/report), shared by every app: /shared/web/about.js
  const credit = () => h("div", { class: "credit", dir: "ltr" }, "Created by Ahmed Amgad",
    window.AhmedAbout ? h("button", { class: "credit-btn", type: "button", onclick: (e) => { e.preventDefault(); window.AhmedAbout.open("HSE Training", { dark: true, version: String(APP_VERSION) }); } }, "👨‍💻 تواصل مع المطوّر") : null);
  const proj = () => (S.currentProject && S.currentProject()) || null;
  const projName = () => (proj() && proj().name) || CFG.siteName || "";
  // a shared link like .../training/?p=CODE fills the project code in the sign-up form
  const JOIN_KEY = "hse_join_code";
  (function grabJoinCode() {
    try {
      const c = new URLSearchParams(location.search).get("p");
      if (c) localStorage.setItem(JOIN_KEY, U.cleanCode(c));
    } catch (e) {}
  })();
  const joinCode = () => { try { return localStorage.getItem(JOIN_KEY) || ""; } catch (e) { return ""; } };

  const pad = (n) => String(n).padStart(2, "0");
  const today = () => U.todayStr();
  function fmtDate(s) { if (!s) return "—"; const [y, m, d] = s.split("-"); return d + "/" + m + "/" + y; }
  function fmtTime(ts) { if (!ts) return ""; const d = new Date(ts); return pad(d.getHours()) + ":" + pad(d.getMinutes()); }
  function addDays(s, n) { const [y, m, d] = s.split("-").map(Number); const dt = new Date(y, m - 1, d + n); return U.todayStr(dt); }
  const toWesternDigits = (s) => String(s || "").replace(/[٠-٩]/g, (c) => "٠١٢٣٤٥٦٧٨٩".indexOf(c)).replace(/[۰-۹]/g, (c) => "۰۱۲۳۴۵۶۷۸۹".indexOf(c));

  function parseNid(n) {
    n = toWesternDigits(n).replace(/\D/g, "");
    if (!/^[23]\d{13}$/.test(n)) return null;
    const y = (n[0] === "2" ? 1900 : 2000) + Number(n.slice(1, 3));
    const m = Number(n.slice(3, 5)), d = Number(n.slice(5, 7));
    const dt = new Date(y, m - 1, d);
    if (dt.getMonth() !== m - 1 || dt.getDate() !== d || dt > new Date()) return null;
    const gov = GOVS[n.slice(7, 9)];
    if (!gov) return null;
    const now = new Date();
    let age = now.getFullYear() - y; if (now.getMonth() < m - 1 || (now.getMonth() === m - 1 && now.getDate() < d)) age--;
    return { birth: y + "-" + pad(m) + "-" + pad(d), age, gov, gender: Number(n[12]) % 2 ? "ذكر" : "أنثى" };
  }
  function normalizeId(raw, foreign) {
    if (foreign) { const p = String(raw || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); return p ? "P-" + p : ""; }
    return toWesternDigits(raw).replace(/\D/g, "");
  }
  const isForeignId = (id) => String(id).startsWith("P-");
  const displayId = (id) => (isForeignId(id) ? "جواز: " + id.slice(2) : id);

  /* ================= UI helpers ================= */
  let toastTimer;
  function toast(msg, kind = "") {
    const t = $("#toast");
    t.textContent = msg;
    t.className = "toast show " + kind;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.className = "toast"), 2600);
  }
  /** snackbar with an undo button */
  let undoTimer;
  function undoBar(msg, onUndo) {
    let bar = document.getElementById("undoBar");
    if (bar) bar.remove();
    clearTimeout(undoTimer);
    bar = h("div", { id: "undoBar", class: "undo-bar", role: "status" }, h("span", { class: "grow" }, msg),
      h("button", { type: "button", onclick: async () => {
        bar.remove(); clearTimeout(undoTimer);
        try { await onUndo(); toast("اترجع ✓", "ok"); } catch (e) { toast(errMsg(e), "err"); }
      } }, "تراجع"));
    document.body.appendChild(bar);
    undoTimer = setTimeout(() => bar.remove(), 6000);
  }
  function beep(ok = true) {
    try {
      if (navigator.vibrate) navigator.vibrate(ok ? 80 : [60, 60, 60]);
      const ctx = beep.ctx || (beep.ctx = new (window.AudioContext || window.webkitAudioContext)());
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = ok ? 880 : 300; g.gain.value = 0.08;
      o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.12);
    } catch (e) {}
  }

  let modalOnClose = null;
  function openModal(title, body, onClose) {
    closeModal();
    $("#modalTitle").textContent = title;
    const mb = $("#modalBody"); mb.innerHTML = ""; mb.appendChild(body);
    $("#modal").hidden = false;
    modalOnClose = onClose || null;
    document.body.classList.add("noscroll");
  }
  function closeModal() {
    if ($("#modal").hidden) return;
    $("#modal").hidden = true;
    $("#modalBody").innerHTML = "";
    document.body.classList.remove("noscroll");
    const cb = modalOnClose; modalOnClose = null;
    if (cb) cb();
  }
  $("#modalClose").addEventListener("click", closeModal);
  $("#modal").addEventListener("click", (e) => { if (e.target.id === "modal") closeModal(); });

  const scripts = {};
  function loadScript(src) {
    return scripts[src] || (scripts[src] = new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = src; s.async = true; s.crossOrigin = "anonymous";
      s.onload = res;
      s.onerror = () => { delete scripts[src]; rej(new Error("مش قادر أحمّل جزء من التطبيق، اتأكد من الإنترنت")); };
      document.head.appendChild(s);
    }));
  }

  function busy(btn, on, label) {
    if (!btn) return;
    if (on) { btn.dataset.label = btn.textContent; btn.disabled = true; btn.textContent = label || "استنى..."; }
    else { btn.disabled = false; if (btn.dataset.label) btn.textContent = btn.dataset.label; }
  }
  const errMsg = (e) => {
    const m = (e && e.message) || "";
    const c = (e && e.code) || "";
    if (/insufficient permissions|permission-denied/i.test(m + c)) return "مالكش صلاحية تعمل كده";
    if (/network|offline|unavailable|client is offline/i.test(m + c)) return "مفيش نت دلوقتي، العملية دي محتاجة إنترنت";
    return m || "حصل خطأ";
  };

  /* ================= cleanup on route change ================= */
  let cleanups = [];
  const onLeave = (fn) => cleanups.push(fn);
  function runCleanups() { const c = cleanups; cleanups = []; c.forEach((f) => { try { f(); } catch (e) {} }); }

  /* ================= camera ================= */
  function cameraView(facing = "environment") {
    const video = h("video", { playsinline: true, muted: true, autoplay: true, class: "cam-video" });
    video.setAttribute("playsinline", ""); video.muted = true;
    let stream = null;
    const wrap = h("div", { class: "cam" }, video);
    async function start() {
      stop();
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
      } catch (e) {
        throw new Error("مش قادر أفتح الكاميرا. اسمح للمتصفح باستخدام الكاميرا.");
      }
      video.srcObject = stream;
      await video.play().catch(() => {});
      video.classList.toggle("mirror", facing === "user");
    }
    function stop() { if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; } }
    async function flip() { facing = facing === "user" ? "environment" : "user"; await start(); }
    function snapshot() {
      const c = document.createElement("canvas");
      c.width = video.videoWidth; c.height = video.videoHeight;
      c.getContext("2d").drawImage(video, 0, 0);
      return c;
    }
    return { el: wrap, video, start, stop, flip, snapshot };
  }

  /* ================= face recognition ================= */
  let faceP = null;
  function faceReady() {
    if (!faceP) {
      faceP = (async () => {
        await loadScript(LIBS.face);
        const fa = window.faceapi;
        if (fa.tf && fa.tf.ready) await fa.tf.ready();
        await Promise.all([
          fa.nets.tinyFaceDetector.loadFromUri(LIBS.faceModels),
          fa.nets.faceLandmark68Net.loadFromUri(LIBS.faceModels),
          fa.nets.faceRecognitionNet.loadFromUri(LIBS.faceModels)
        ]);
        return fa;
      })().catch((e) => { faceP = null; throw e; });
    }
    return faceP;
  }
  async function detectFace(canvas) {
    const fa = await faceReady();
    return fa.detectSingleFace(canvas, new fa.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.45 }))
      .withFaceLandmarks().withFaceDescriptor();
  }
  function cropThumb(canvas, box) {
    const size = 200;
    const c = document.createElement("canvas"); c.width = c.height = size;
    const ctx = c.getContext("2d");
    if (box) {
      const m = Math.max(box.width, box.height) * 1.6;
      const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
      ctx.drawImage(canvas, cx - m / 2, cy - m / 2, m, m, 0, 0, size, size);
    } else {
      const m = Math.min(canvas.width, canvas.height);
      ctx.drawImage(canvas, (canvas.width - m) / 2, (canvas.height - m) / 2, m, m, 0, 0, size, size);
    }
    return c.toDataURL("image/jpeg", 0.72);
  }
  let facesCache = null;
  async function getFaces(force) {
    if (!facesCache || force) facesCache = await S.listFaces();
    return facesCache;
  }
  function matchFace(desc, faces) {
    let best = null;
    for (const f of faces) {
      if (!f.d || f.d.length !== desc.length) continue;
      let s = 0;
      for (let i = 0; i < desc.length; i++) { const x = desc[i] - f.d[i]; s += x * x; }
      const dist = Math.sqrt(s);
      if (!best || dist < best.dist) best = { nid: f.nid, name: f.name, dist };
    }
    return best;
  }

  /** Opens camera modal, returns {descriptor, thumb} or null */
  function captureFace(title) {
    return new Promise((resolve) => {
      const cam = cameraView("environment");
      const status = h("div", { class: "hint" }, "بيحمّل نظام التعرف على الوش...");
      const shoot = h("button", { class: "btn primary", type: "button", disabled: true }, "التقط الصورة");
      const flip = h("button", { class: "btn", type: "button", onclick: () => cam.flip().catch((e) => toast(errMsg(e), "err")) }, "قلب الكاميرا");
      let done = false;
      const finish = (v) => { if (done) return; done = true; cam.stop(); resolve(v); closeModal(); };
      shoot.addEventListener("click", async () => {
        busy(shoot, true, "بيدوّر على الوش...");
        try {
          const canvas = cam.snapshot();
          const r = await detectFace(canvas);
          if (!r) { toast("مفيش وش واضح، قرّب الكاميرا ونوّر كويس", "err"); beep(false); busy(shoot, false); return; }
          finish({ descriptor: Array.from(r.descriptor, (v) => Math.round(v * 10000) / 10000), thumb: cropThumb(canvas, r.detection.box) });
        } catch (e) { toast(errMsg(e), "err"); busy(shoot, false); }
      });
      openModal(title || "صورة الوش", h("div", { class: "stack" },
        cam.el, status, h("div", { class: "row" }, shoot, flip),
        h("p", { class: "muted small" }, "خلّي وش العامل في نص الصورة، قريب ومنوّر، ومن غير نضارة شمس أو كمامة.")
      ), () => { if (!done) { done = true; cam.stop(); resolve(null); } });
      cam.start().then(() => faceReady()).then(() => { status.textContent = "جاهز"; shoot.disabled = false; })
        .catch((e) => { status.textContent = errMsg(e); status.className = "hint err"; });
    });
  }

  /* ================= live scanner (QR + ID card) ================= */
  const QR_PREFIX = "HSEW:";
  function qrSvg(text, cell = 5) {
    if (typeof qrcode === "undefined") return "";   // library not loaded yet (first run offline)
    const q = qrcode(0, "M"); q.addData(text); q.make();
    return q.createSvgTag({ cellSize: cell, margin: 2, scalable: true });
  }
  async function workerFromQr(text) {
    text = String(text || "").trim();
    if (text.startsWith(QR_PREFIX)) return S.getWorkerByCode(text.slice(QR_PREFIX.length));
    const digits = toWesternDigits(text).replace(/\D/g, "");
    if (digits.length === 14) return S.getWorker(digits);
    return null;
  }

  let qrDecoder;
  async function getQrDecoder() {
    if (qrDecoder) return qrDecoder;
    try {
      if ("BarcodeDetector" in window) {
        const formats = await BarcodeDetector.getSupportedFormats();
        if (formats.includes("qr_code")) {
          const bd = new BarcodeDetector({ formats: ["qr_code"] });
          qrDecoder = async (c) => { const r = await bd.detect(c); return r[0] ? r[0].rawValue : null; };
          return qrDecoder;
        }
      }
    } catch (e) {}
    await loadScript(LIBS.jsqr);
    qrDecoder = async (c) => {
      const d = c.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, c.width, c.height);
      const r = jsQR(d.data, d.width, d.height, { inversionAttempts: "attemptBoth" });
      return r ? r.data : null;
    };
    return qrDecoder;
  }
  const nidCheck = (n) => !!parseNid(n);

  /**
   * Live camera that reads QR cards and the national ID number on its own.
   * opts: { qr, card, hint, onQr(text), onNid(nid) }
   */
  function liveScanner(opts) {
    const cam = cameraView("environment");
    const guide = h("div", { class: "scan-guide" + (opts.card ? " is-card" : "") }, h("span", { class: "scan-line" }));
    cam.el.appendChild(guide);
    const status = h("div", { class: "scan-status" }, "بيفتح الكاميرا...");
    const el = h("div", { class: "scanner" }, cam.el, status);
    let running = false, pausedUntil = 0, timer = null, lastOcr = 0;
    let lastVal = "", lastValT = 0, lastCrop = null;
    const fresh = (v) => { const now = Date.now(); if (v === lastVal && now - lastValT < 10000) { lastValT = now; return false; } lastVal = v; lastValT = now; return true; };
    const hist = [];
    const small = document.createElement("canvas");
    const setStatus = (t, k) => { status.textContent = t; status.className = "scan-status " + (k || ""); };

    function cropGuide(v) {
      const vw = v.videoWidth, vh = v.videoHeight, boxAR = 4 / 3;
      let sx = 0, sy = 0, sw = vw, sh = vh;               // visible part (object-fit: cover)
      if (vw / vh > boxAR) { sw = vh * boxAR; sx = (vw - sw) / 2; } else { sh = vw / boxAR; sy = (vh - sh) / 2; }
      const gw = sw * 0.92, gh = Math.min(sh * 0.9, gw / 1.586);
      const c = document.createElement("canvas");
      c.width = Math.round(gw); c.height = Math.round(gh);
      c.getContext("2d").drawImage(v, sx + (sw - gw) / 2, sy + (sh - gh) / 2, gw, gh, 0, 0, c.width, c.height);
      return c;
    }

    async function tick() {
      if (!running) return;
      const v = cam.video;
      if (v.readyState >= 2 && v.videoWidth && Date.now() > pausedUntil) {
        try {
          if (opts.qr) {
            const sc = Math.min(1, 800 / Math.max(v.videoWidth, v.videoHeight));
            small.width = Math.round(v.videoWidth * sc); small.height = Math.round(v.videoHeight * sc);
            small.getContext("2d", { willReadFrequently: true }).drawImage(v, 0, 0, small.width, small.height);
            const txt = await (await getQrDecoder())(small);
            if (txt && running && fresh(txt)) { pausedUntil = Date.now() + 2000; setStatus("✓ اتقرا الكود", "ok"); opts.onQr(txt); }
          }
          if (opts.card && running && Date.now() > pausedUntil && Date.now() - lastOcr > 500 && window.IDOCR) {
            lastOcr = Date.now();
            const crop = cropGuide(v);
            const nid = IDOCR.read(crop, { check: nidCheck });
            if (nid) lastCrop = crop;
            if (nid) {
              hist.push(nid); if (hist.length > 6) hist.shift();
              if (hist.filter((x) => x === nid).length >= 2 && fresh(nid)) {
                hist.length = 0; pausedUntil = Date.now() + 3000;
                beep(true); setStatus("✓ الرقم القومي: " + nid, "ok"); opts.onNid(nid, lastCrop);
              } else setStatus("لقيت رقم، ثبّت الكاميرا ثانية...", "");
            }
          }
        } catch (e) { console.warn(e); }
      }
      if (running) timer = setTimeout(tick, 150);
    }
    return {
      el,
      async start() {
        try {
          await cam.start(); running = true; setStatus(opts.hint || "وجّه الكاميرا");
          if (opts.qr) getQrDecoder().catch((e) => setStatus(errMsg(e), "err"));
          if (opts.card && window.IDOCR) setTimeout(() => IDOCR.warmup(), 50);
          tick();
        } catch (e) { setStatus(errMsg(e), "err"); }
      },
      stop() { running = false; clearTimeout(timer); cam.stop(); },
      setStatus
    };
  }

  /* ---------- name & address from the card (Tesseract reads Arabic letters well) ---------- */
  let ocrWorkerP = null;
  function ocrWorker() {
    if (!ocrWorkerP) {
      ocrWorkerP = (async () => {
        await loadScript(LIBS.ocr);
        const w = await Tesseract.createWorker("ara", 1, { workerPath: LIBS.ocrWorker, corePath: LIBS.ocrCore, langPath: LIBS.ocrLang });
        await w.setParameters({ tessedit_pageseg_mode: "11" });
        return w;
      })().catch((e) => { ocrWorkerP = null; throw e; });
    }
    return ocrWorkerP;
  }
  const COMMON_NAMES = ("محمد احمد محمود مصطفى علي حسن حسين ابراهيم عبدالله عبدالرحمن عبدالعزيز عبدالرحيم عبدالمقصود عبدالحميد عبدالفتاح عبدالناصر عبدالباسط عمر خالد يوسف سيد السيد " +
    "طه ياسر ياسين اسامه اسماعيل ايمن امجد اشرف عادل عاطف عصام عماد عمرو فتحي جمال حمدي حامد حماده رمضان سامي سعيد سعد شريف صابر صلاح طارق عزت فاروق فارس فوزي كريم كمال " +
    "مجدي مدحت مراد منصور ناصر نبيل هاني هشام وليد وائل رجب شعبان عرفه بكري جابر حسانين عثمان قاسم نصر محمدين زكريا مرسي هريدي عوض ابوبكر بلال حمزه زياد مازن").split(" ");
  function lev(a, b) {
    const m = a.length, n = b.length; const d = Array.from({ length: m + 1 }, (_, i) => [i]);
    for (let j = 1; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[m][n];
  }
  const normA = (x) => x.replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي");
  function fixName(name) {
    return name.split(" ").map((wd) => {
      const n = normA(wd);
      if (COMMON_NAMES.includes(n) || n.length < 3) return wd;
      let best = null, bd = 9;
      for (const c of COMMON_NAMES) { const dd = lev(n, c); if (dd < bd) { bd = dd; best = c; } }
      return bd === 1 && n.length >= 4 ? best : wd;
    }).join(" ");
  }
  function fixAddress(addr, gov) {
    if (!gov || !addr) return addr;
    return addr.split(" - ").map((part) => part.split(" ").map((wd) => (lev(normA(wd), normA(gov)) <= 1 && wd.length >= 3 ? gov : wd)).join(" ")).join(" - ");
  }

  /** card front canvas -> {name, address} */
  async function readCardText(card) {
    const W = card.width, H = card.height;
    // name + address block: right side, between the header and the ID number
    const sx = W * 0.49, sy = H * 0.22, sw = W * 0.48, sh = H * 0.4;
    const scale = 1000 / sw;
    const c = document.createElement("canvas");
    c.width = Math.round(sw * scale); c.height = Math.round(sh * scale);
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(card, sx, sy, sw, sh, 0, 0, c.width, c.height);
    // keep dark ink, drop the coloured background: use the brightest channel
    const img = ctx.getImageData(0, 0, c.width, c.height), d = img.data;
    let lo = 255, hi = 0;
    for (let i = 0; i < d.length; i += 4) { const v = Math.max(d[i], d[i + 1], d[i + 2]); d[i] = v; if (v < lo) lo = v; if (v > hi) hi = v; }
    const span = Math.max(1, hi - lo);
    for (let i = 0; i < d.length; i += 4) { const v = Math.round(((d[i] - lo) / span) * 255); d[i] = d[i + 1] = d[i + 2] = v; }
    ctx.putImageData(img, 0, 0);
    const w = await ocrWorker();
    const r = await w.recognize(c);
    const HEAD = /جمهوري|مصر|العربي|بطاق|تحقيق|الشخصي/;
    const lines = r.data.text.split("\n")
      .map((l) => l.replace(/[\u064B-\u0652\u0640]/g, "").replace(/[^\u0621-\u064A\s-]/g, " ")
        .split(/\s+/).filter((x) => x.length > 1 || x === "-").join(" ").replace(/^-+|-+$/g, "").trim())
      .filter((l) => (l.match(/[\u0621-\u064A]/g) || []).length >= 3 && !HEAD.test(l));
    return { name: fixName(lines.slice(0, 2).join(" ").trim()), address: lines.slice(2, 4).join(" - ").trim() };
  }

  /** button that opens the live camera to read the ID number into a field */
  function cardPhotoButton(onNid, label = "صوّر البطاقة") {
    return h("button", { class: "btn", type: "button", onclick: () => {
      const sc = liveScanner({ card: true, hint: "حط وش البطاقة جوه الإطار وثبّت الموبايل", onNid: (nid, frame) => { sc.stop(); closeModal(); toast("اتقرا الرقم القومي، راجعه", "ok"); onNid(nid, frame); } });
      openModal("قراءة البطاقة", h("div", { class: "stack" }, sc.el,
        h("p", { class: "muted small" }, "التطبيق بيقرا الرقم القومي لوحده. نوّر كويس وخلّي البطاقة مالية الإطار ومن غير لمعة.")), () => sc.stop());
      sc.start();
    } }, icon("camera"), label);
  }

  /* ================= identify widget ================= */
  /**
   * opts.onWorker(worker) — worker found
   * opts.onMissing(idOrNull) — not registered
   * opts.continuous — keep the camera open after each read
   */
  function identifier(opts) {
    const methods = [["scan", "الكاميرا", "qr"], ["nid", "الرقم القومي", "id"], ["name", "الاسم", "name"], ["face", "الوش", "face"]];
    let current = null;
    let stopCurrent = null;
    const area = h("div", { class: "id-area" });
    const tabs = h("div", { class: "seg", role: "tablist" });
    methods.forEach(([k, label, ic]) => {
      tabs.appendChild(h("button", { type: "button", class: "seg-btn", "data-k": k, onclick: () => select(k) }, icon(ic), h("span", null, label)));
    });
    function stopAll() { if (stopCurrent) { const f = stopCurrent; stopCurrent = null; f(); } }
    async function lookupId(id) {
      if (!id) return;
      try { const w = await S.getWorker(id); if (w) opts.onWorker(w); else opts.onMissing(id); } catch (e) { toast(errMsg(e), "err"); }
    }

    function select(k) {
      stopAll();
      current = k;
      tabs.querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("on", b.dataset.k === k));
      area.innerHTML = "";
      try { localStorage.setItem("hse_id_method2", k); } catch (e) {}

      if (k === "scan") {
        const holder = h("div");
        const again = h("button", { class: "btn primary big", type: "button", hidden: true, onclick: () => startScan() }, icon("qr"), "امسح تاني");
        let sc = null;
        const finish = () => { if (!opts.continuous && sc) { sc.stop(); sc = null; holder.innerHTML = ""; again.hidden = false; } };
        function startScan() {
          again.hidden = true; holder.innerHTML = "";
          sc = liveScanner({
            qr: true, card: true,
            hint: "وجّه الكاميرا على كارت الـ QR أو وش البطاقة",
            onQr: async (t) => {
              try {
                const w = await workerFromQr(t);
                if (w) { beep(true); finish(); opts.onWorker(w); } else { beep(false); toast("الكود ده مش متسجل", "err"); }
              } catch (e) { toast(errMsg(e), "err"); }
            },
            onNid: async (nid) => { finish(); await lookupId(nid); }
          });
          holder.appendChild(sc.el); sc.start();
          stopCurrent = () => { if (sc) sc.stop(); };
        }
        area.append(holder, again, h("p", { class: "muted small" }, opts.continuous
          ? "الكاميرا بتفضل مفتوحة: امسح كارت ورا كارت أو بطاقة ورا بطاقة، وكل واحد بيتسجل لوحده."
          : "مش محتاج تدوس حاجة، أول ما الكاميرا تشوف الـ QR أو الرقم القومي بتقراه."));
        startScan();
      }

      if (k === "nid") {
        let foreign = false;
        const input = h("input", { class: "input big-input", inputmode: "numeric", autocomplete: "off", placeholder: "اكتب الرقم القومي (14 رقم)", maxlength: 20 });
        const info = h("div", { class: "hint" });
        const go = h("button", { class: "btn primary", type: "submit" }, icon("search"), "بحث");
        const fToggle = h("label", { class: "check small" }, h("input", { type: "checkbox", onchange: (e) => {
          foreign = e.target.checked;
          input.placeholder = foreign ? "رقم جواز السفر" : "اكتب الرقم القومي (14 رقم)";
          input.inputMode = foreign ? "text" : "numeric";
          upd();
        } }), "أجنبي (رقم جواز سفر)");
        function upd() {
          const id = normalizeId(input.value, foreign);
          if (foreign) { info.textContent = ""; return; }
          if (id.length < 14) { info.textContent = id.length ? id.length + " / 14" : ""; info.className = "hint"; return; }
          const p = parseNid(id);
          info.textContent = p ? "مواليد " + fmtDate(p.birth) + " · " + p.age + " سنة · " + p.gov + " · " + p.gender : "الرقم ده شكله غلط، راجعه";
          info.className = "hint " + (p ? "ok" : "err");
        }
        input.addEventListener("input", upd);
        const form = h("form", { class: "stack", onsubmit: (e) => {
          e.preventDefault();
          const id = normalizeId(input.value, foreign);
          if (!foreign && id.length !== 14) { toast("الرقم القومي لازم يكون 14 رقم", "err"); return; }
          lookupId(id).then(() => { if (opts.continuous) { input.value = ""; upd(); input.focus(); } });
        } }, h("div", { class: "row" }, input, go), info, fToggle);
        area.appendChild(form);
        setTimeout(() => input.focus(), 50);
      }

      if (k === "name") {
        const input = h("input", { class: "input big-input", placeholder: "اكتب الاسم أو جزء منه", autocomplete: "off" });
        const list = h("div", { class: "list" });
        let t, seq = 0;
        input.addEventListener("input", () => {
          clearTimeout(t);
          t = setTimeout(async () => {
            const q = input.value.trim(); const my = ++seq;
            if (q.length < 2) { list.innerHTML = ""; return; }
            list.innerHTML = ""; list.appendChild(h("div", { class: "muted small" }, "بيدوّر..."));
            try {
              const res = await S.searchWorkers(q);
              if (my !== seq) return;
              list.innerHTML = "";
              if (!res.length) list.appendChild(h("div", { class: "empty" }, "مفيش حد بالاسم ده"));
              res.forEach((w) => list.appendChild(h("button", { type: "button", class: "list-item", onclick: () => opts.onWorker(w) },
                avatar(w, 40), h("div", { class: "grow" }, h("div", { class: "strong" }, w.name), h("div", { class: "muted small" }, [w.company, displayId(w.nid)].filter(Boolean).join(" · "))))));
            } catch (e) { list.innerHTML = ""; toast(errMsg(e), "err"); }
          }, 350);
        });
        area.append(input, list);
        setTimeout(() => input.focus(), 50);
      }

      if (k === "face") {
        const btn = h("button", { class: "btn primary big", type: "button" }, icon("face"), "صوّر وش العامل");
        btn.addEventListener("click", async () => {
          const r = await captureFace("التعرف على العامل بالوش");
          if (!r) return;
          busy(btn, true, "بيقارن...");
          try {
            const faces = await getFaces();
            const m = matchFace(r.descriptor, faces);
            const th = CFG.faceThreshold || 0.5;
            if (m && m.dist <= th) {
              const w = await S.getWorker(m.nid);
              if (w) { beep(true); toast("اتعرفت عليه: " + w.name + " (تطابق " + Math.round((1 - m.dist) * 100) + "%)", "ok"); opts.onWorker(w); }
              else opts.onMissing(null);
            } else {
              beep(false);
              toast(faces.length ? "مش لاقي حد بالوش ده، جرّب طريقة تانية" : "لسه مفيش ولا وش متسجل", "err");
            }
          } catch (e) { toast(errMsg(e), "err"); }
          busy(btn, false);
        });
        area.append(btn, h("p", { class: "muted small" }, "بيشتغل بس مع العمال اللي اتصورت وشوشهم وهما بيتسجلوا. أول مرة بياخد شوية وقت عشان يحمّل."));
      }
    }

    let start = "scan";
    try { start = localStorage.getItem("hse_id_method2") || "scan"; } catch (e) {}
    if (!methods.some((m) => m[0] === start)) start = "scan";
    const el = h("div", { class: "identifier" }, tabs, area);
    select(start);
    onLeave(stopAll);
    return { el, stop: stopAll };
  }

  /* ================= worker presentation ================= */
  function avatar(w, size = 56) {
    if (w && w.photo) return h("img", { class: "avatar", src: w.photo, alt: "", width: size, height: size, style: "width:" + size + "px;height:" + size + "px" });
    const initial = ((w && w.name) || "؟").trim().charAt(0);
    return h("div", { class: "avatar ph", style: "width:" + size + "px;height:" + size + "px;font-size:" + Math.round(size * 0.42) + "px" }, initial);
  }

  function workerStatus(w, recs) {
    const inds = recs.filter((r) => r.type === "induction").sort((a, b) => (a.ts || 0) - (b.ts || 0));
    const lastInd = inds.length ? inds[inds.length - 1].date : w.inductionDate || null;
    let indState = lastInd ? "ok" : "no";
    let indExpires = null;
    if (lastInd && CFG.inductionValidDays > 0) {
      indExpires = addDays(lastInd, CFG.inductionValidDays);
      if (indExpires < today()) indState = "expired";
    }
    const dailies = recs.filter((r) => r.type === "daily");
    const todayTalks = dailies.filter((r) => r.date === today());
    return { lastInd, indState, indExpires, todayTalks, lastDaily: dailies[0] || null, dailyCount: dailies.length };
  }

  const isMaster = () => can("induction");
  const isMine = (s, me) => s.officerUid === me.uid || (!!s.officerUsername && s.officerUsername === me.username);
  async function myTodaySessions() {
    const me = S.currentUser();
    const list = await S.listSessionsByDate(today());
    return list.filter((s) => isMine(s, me));
  }

  async function ensureInductionSession() {
    const mine = await myTodaySessions();
    let s = mine.find((x) => x.type === "induction");
    if (!s) s = await S.createSession({ type: "induction", topic: "Induction – المحاضرة التعريفية", location: "" });
    return s;
  }

  async function giveInduction(w) {
    const s = await ensureInductionSession();
    const r = await S.addAttendance(s, w);
    await S.updateWorker(w.nid, { inductionDate: s.date, inductionBy: S.currentUser().name });
    return r;
  }

  /** Full worker panel with status and history */
  function workerPanel(w, { onChanged } = {}) {
    const root = h("div", { class: "card worker" });
    async function draw() {
      root.innerHTML = "";
      root.appendChild(h("div", { class: "muted" }, "بيحمّل..."));
      let recs = [];
      try { recs = await S.listAttendanceByWorker(w.nid); } catch (e) { toast(errMsg(e), "err"); }
      const st = workerStatus(w, recs);
      root.innerHTML = "";

      const indBadge = st.indState === "ok"
        ? badge("ok", "✓ أخد الاندكشن", fmtDate(st.lastInd) + (st.indExpires ? " · صالح لحد " + fmtDate(st.indExpires) : ""))
        : st.indState === "expired"
          ? badge("warn", "! الاندكشن خلص", "آخر مرة " + fmtDate(st.lastInd))
          : badge("bad", "✕ ماخدش الاندكشن", "لازم ياخده قبل ما يشتغل");
      const talkBadge = st.todayTalks.length
        ? badge("ok", "✓ أخد محاضرة النهارده", st.todayTalks.map((r) => r.topic + " – " + r.officerName).join(" / "))
        : badge("bad", "✕ ماخدش محاضرة النهارده", st.lastDaily ? "آخر محاضرة: " + fmtDate(st.lastDaily.date) : "ماحضرش أي محاضرة يومية لسه");

      const p = isForeignId(w.nid) ? null : parseNid(w.nid);
      root.append(
        h("div", { class: "worker-head" },
          avatar(w, 72),
          h("div", { class: "grow" },
            h("h2", { class: "worker-name" }, w.name),
            h("div", { class: "muted" }, displayId(w.nid)),
            h("div", { class: "muted small" }, [w.company, w.job, w.phone, p ? p.age + " سنة" : ""].filter(Boolean).join(" · ")),
            w.address ? h("div", { class: "muted small" }, w.address) : null
          )
        ),
        h("div", { class: "badges" }, indBadge, talkBadge)
      );

      // actions
      const actions = h("div", { class: "row wrap" });
      if (st.indState !== "ok" && !isMaster()) {
        root.insertBefore(h("p", { class: "hint err" }, "الاندكشن بيتسجل من عند الأدمن بس. ابعت العامل للأدمن."), null);
      }
      if (st.indState !== "ok" && isMaster()) {
        actions.appendChild(h("button", { class: "btn primary", type: "button", onclick: async (e) => {
          busy(e.currentTarget, true);
          try { await giveInduction(w); w = (await S.getWorker(w.nid)) || w; toast("اتسجل الاندكشن", "ok"); draw(); onChanged && onChanged(); }
          catch (err) { toast(errMsg(err), "err"); busy(e.currentTarget, false); }
        } }, "سجّل إنه أخد الاندكشن النهارده"));
      }
      actions.appendChild(h("button", { class: "btn", type: "button", onclick: () => addToSessionDialog(w, () => { draw(); onChanged && onChanged(); }) }, icon("talk"), "سجّله في محاضرة النهارده"));
      actions.appendChild(h("button", { class: "btn", type: "button", onclick: () => printCards([w]) }, icon("print"), "طباعة الكارت"));
      if (isMaster()) actions.appendChild(h("button", { class: "btn", type: "button", onclick: () => editWorkerDialog(w, (nw) => { w = nw; draw(); }) }, "تعديل البيانات / الصورة"));
      if (can("induction")) {
        actions.appendChild(h("button", { class: "btn danger", type: "button", onclick: async () => {
          if (!confirm("متأكد إنك عايز تمسح " + w.name + "؟ سجل الحضور القديم هيفضل موجود.")) return;
          try { await S.deleteWorker(w.nid); facesCache = null; toast("اتمسح", "ok"); root.remove(); onChanged && onChanged(); } catch (e) { toast(errMsg(e), "err"); }
        } }, "مسح"));
      }
      root.appendChild(actions);

      // history
      const hist = h("div", { class: "history" }, h("h3", null, "سجل المحاضرات (" + recs.length + ")"));
      if (!recs.length) hist.appendChild(h("div", { class: "empty" }, "لسه مفيش ولا محاضرة"));
      recs.forEach((r) => hist.appendChild(h("div", { class: "hist-item" },
        h("span", { class: "pill " + (r.type === "induction" ? "pill-ind" : "pill-daily") }, TYPE_LABEL[r.type] || r.type),
        h("div", { class: "grow" }, h("div", { class: "strong" }, r.topic), h("div", { class: "muted small" }, fmtDate(r.date) + " " + fmtTime(r.ts) + " · " + r.officerName))
      )));
      root.appendChild(hist);
      root.appendChild(h("div", { class: "muted small" }, "اتسجل بواسطة " + (w.createdByName || "—")));
    }
    draw();
    return root;
  }
  function badge(kind, title, sub) {
    return h("div", { class: "badge " + kind }, h("div", { class: "badge-title" }, title), sub ? h("div", { class: "badge-sub" }, sub) : null);
  }

  async function addToSessionDialog(w, done) {
    let sessions;
    try { sessions = (await myTodaySessions()).filter((s) => s.type === "daily"); } catch (e) { toast(errMsg(e), "err"); return; }
    const body = h("div", { class: "stack" });
    async function add(s) {
      try {
        const r = await S.addAttendance(s, w);
        toast(r.duplicate ? w.name + " متسجل في المحاضرة دي قبل كده" : "اتسجل في: " + s.topic, r.duplicate ? "" : "ok");
        closeModal(); done && done();
      } catch (e) { toast(errMsg(e), "err"); }
    }
    if (sessions.length) {
      body.appendChild(h("p", null, "اختار المحاضرة:"));
      sessions.forEach((s) => body.appendChild(h("button", { class: "list-item", type: "button", onclick: () => add(s) },
        h("div", { class: "grow" }, h("div", { class: "strong" }, s.topic), h("div", { class: "muted small" }, fmtTime(s.ts) + (s.location ? " · " + s.location : "") + " · " + (s.count || 0) + " حاضر")))));
      body.appendChild(h("hr"));
    }
    body.appendChild(h("p", { class: "muted" }, sessions.length ? "أو ابدأ محاضرة جديدة:" : "مفيش محاضرة مفتوحة ليك النهارده. ابدأ واحدة:"));
    const f = newSessionForm(async (s) => { await add(s); });
    body.appendChild(f);
    openModal("تسجيل " + w.name + " في محاضرة", body);
  }

  function newSessionForm(onCreated) {
    const topic = h("input", { class: "input", list: "topicsList", placeholder: "موضوع المحاضرة", required: true });
    const loc = h("input", { class: "input", placeholder: "المكان / المنطقة (اختياري)" });
    const dl = h("datalist", { id: "topicsList" }, TOPICS.map((t) => h("option", { value: t })));
    const btn = h("button", { class: "btn primary", type: "submit" }, "ابدأ المحاضرة");
    return h("form", { class: "stack", onsubmit: async (e) => {
      e.preventDefault();
      if (!topic.value.trim()) return;
      busy(btn, true);
      try { const s = await S.createSession({ type: "daily", topic: topic.value.trim(), location: loc.value.trim() }); await onCreated(s); }
      catch (err) { toast(errMsg(err), "err"); }
      busy(btn, false);
    } }, dl, topic, loc, btn);
  }

  function editWorkerDialog(w, done) {
    const name = h("input", { class: "input", value: w.name || "", required: true });
    const company = h("input", { class: "input", value: w.company || "", list: "companiesList" });
    const job = h("input", { class: "input", value: w.job || "" });
    const phone = h("input", { class: "input", value: w.phone || "", inputmode: "tel" });
    const address = h("input", { class: "input", value: w.address || "" });
    let face = null;
    const faceHolder = h("div", { class: "face-holder" }, avatar(w, 72));
    const faceBtn = h("button", { class: "btn", type: "button", onclick: async () => {
      const r = await captureFace("صورة وش " + w.name);
      if (r) { face = r; faceHolder.innerHTML = ""; faceHolder.appendChild(h("img", { class: "avatar", src: r.thumb, width: 72, height: 72 })); }
      editWorkerDialog.reopen && editWorkerDialog.reopen();
    } }, icon("face"), w.photo ? "تغيير صورة الوش" : "صوّر الوش");
    const save = h("button", { class: "btn primary", type: "submit" }, "حفظ");
    const form = h("form", { class: "stack", onsubmit: async (e) => {
      e.preventDefault(); busy(save, true);
      try {
        const patch = { name: name.value.trim(), company: company.value.trim(), job: job.value.trim(), phone: phone.value.trim(), address: address.value.trim() };
        if (face) { patch.photo = face.thumb; patch.hasFace = true; await S.saveFace(w.nid, patch.name, face.descriptor); facesCache = null; }
        const nw = await S.updateWorker(w.nid, patch);
        toast("اتحفظ", "ok"); closeModal(); done && done(nw);
      } catch (err) { toast(errMsg(err), "err"); busy(save, false); }
    } },
      field("الاسم بالكامل", name), field("الشركة / المقاول", company), field("الوظيفة", job), field("العنوان", address), field("التليفون", phone),
      h("div", { class: "row" }, faceHolder, faceBtn), save);
    // captureFace uses the modal too, so re-open this dialog after it
    editWorkerDialog.reopen = () => openModal("تعديل بيانات العامل", form);
    editWorkerDialog.reopen();
  }

  function field(label, input, hint) {
    return h("label", { class: "field" }, h("span", { class: "field-label" }, label), input, hint || null);
  }

  /* ================= print cards ================= */
  function printCards(workers) {
    const area = $("#printArea");
    area.innerHTML = "";
    const sheet = h("div", { class: "cards-sheet" });
    workers.forEach((w) => {
      sheet.appendChild(h("div", { class: "id-card" },
        h("div", { class: "id-card-top" }, h("span", null, "HSE · Induction Card"), h("span", null, projName())),
        h("div", { class: "id-card-body" },
          h("div", { class: "id-card-info" },
            w.photo ? h("img", { src: w.photo, class: "id-card-photo", alt: "" }) : null,
            h("div", { class: "id-card-name" }, w.name),
            h("div", null, w.company || ""),
            h("div", null, w.job || ""),
            h("div", { class: "id-card-small" }, "الاندكشن: " + fmtDate(w.inductionDate))
          ),
          h("div", { class: "id-card-qr" }, h("div", { html: qrSvg(QR_PREFIX + w.code, 4) }), h("div", { class: "id-card-code" }, w.code))
        )
      ));
    });
    area.appendChild(sheet);
    document.body.classList.add("printing");
    setTimeout(() => { window.print(); }, 300);
  }
  window.addEventListener("afterprint", () => { document.body.classList.remove("printing"); $("#printArea").innerHTML = ""; });

  /* ================= Excel ================= */
  async function exportXlsx(filename, sheets) {
    try {
      await loadScript(LIBS.xlsx);
      const wb = XLSX.utils.book_new();
      for (const [name, rows] of sheets) {
        const ws = XLSX.utils.json_to_sheet(rows.length ? rows : [{ "": "لا توجد بيانات" }]);
        ws["!views"] = [{ RTL: true }];
        XLSX.utils.book_append_sheet(wb, ws, name.slice(0, 31));
      }
      if (!wb.Workbook) wb.Workbook = {};
      wb.Workbook.Views = [{ RTL: true }];
      XLSX.writeFile(wb, filename);
    } catch (e) { toast(errMsg(e), "err"); }
  }

  /* ================= VIEWS ================= */
  const app = $("#app");
  function addEyes(root) {
    root.querySelectorAll('input[type="password"]:not([data-eye])').forEach((inp) => {
      inp.dataset.eye = "1";
      const wrap = h("div", { class: "pw-wrap" });
      inp.parentNode.insertBefore(wrap, inp);
      wrap.appendChild(inp);
      const eye = h("button", { type: "button", class: "pw-eye", "aria-label": "إظهار الباسورد", tabindex: "-1" }, "👁");
      eye.addEventListener("click", () => {
        const show = inp.type === "password";
        inp.type = show ? "text" : "password";
        eye.textContent = show ? "🙈" : "👁";
        eye.setAttribute("aria-label", show ? "إخفاء الباسورد" : "إظهار الباسورد");
      });
      wrap.appendChild(eye);
    });
  }
  new MutationObserver(() => addEyes(document.body)).observe(document.body, { childList: true, subtree: true });
  function setView(...nodes) { app.innerHTML = ""; nodes.forEach((n) => n && app.appendChild(n)); window.scrollTo(0, 0); addEyes(app); }
  function pageTitle(t, sub) { return h("div", { class: "page-title" }, h("h1", null, t), sub ? h("p", { class: "muted" }, sub) : null); }

  async function fillJoinHint() {
    const el = document.getElementById("joinHint"); if (!el) return;
    try {
      const p = await S.lookupCode(joinCode());
      if (p) el.append(h("div", null, "انت داخل على مشروع:"), h("div", { class: "strong" }, p.name), h("a", { class: "btn small primary", href: "#/signup" }, "اطلب حساب في المشروع ده"));
      else el.remove();
    } catch (e) { el.remove(); }
  }
  const LOGIN_CODE_KEY = "hse_login_code";
  function enterGuest() {
    try { sessionStorage.setItem("hse_guest", "1"); sessionStorage.removeItem("hse_guest_v1"); } catch (e) {}
    location.hash = "#/home"; location.reload();
  }
  function exitGuest(toSignup) {
    try { sessionStorage.removeItem("hse_guest"); sessionStorage.removeItem("hse_guest_v1"); Object.keys(localStorage).filter((k) => k.includes(":guest")).forEach((k) => localStorage.removeItem(k)); } catch (e) {}
    location.hash = toSignup ? "#/signup" : "#/"; location.reload();
  }
  function viewLogin() {
    const user = h("input", { class: "input", autocomplete: "username", placeholder: "اسم المستخدم", required: true, autocapitalize: "none", dir: "ltr" });
    const pass = h("input", { class: "input", type: "password", autocomplete: "current-password", placeholder: "الباسورد", required: true, dir: "ltr" });
    const err = h("div", { class: "hint err" });
    const btn = h("button", { class: "btn primary big", type: "submit" }, "دخول");
    setView(h("div", { class: "login" },
      animLogo(),
      h("h1", null, "متابعة التدريب والمحاضرات"),
      credit(),
      joinCode() ? h("div", { class: "join-hint", id: "joinHint" }) : null,
      h("form", { class: "stack", onsubmit: async (e) => {
        e.preventDefault(); err.textContent = ""; busy(btn, true);
        try { await S.login(user.value, pass.value); } catch (ex) { err.textContent = errMsg(ex); }
        busy(btn, false);
      } }, user, pass, err, btn),
      S.googleLogin ? h("div", { class: "or-line" }, h("span", null, "أو")) : null,
      S.googleLogin ? googleButton("signin", "ادخل بحساب جوجل", async (token) => {
        err.textContent = "";
        try { await S.googleLogin(token); }
        catch (ex) { S.takeNotice && S.takeNotice(); const m = errMsg(ex); err.textContent = m; toast(m, "err"); }
      }) : null,
      h("a", { href: "#", class: "link small muted", style: "text-align:center", onclick: (e) => { e.preventDefault(); forgotHelp(); } }, "نسيت اسم المستخدم أو الباسورد؟"),
      h("a", { class: "btn", href: "#/signup", style: "margin-top:6px" }, "مش عندك حساب؟ اطلب حساب جديد"),
      h("button", { class: "btn guest-btn", type: "button", onclick: enterGuest }, "👀 جرّب التطبيق كضيف"),
      S.mode === "demo" ? h("p", { class: "muted small" }, "وضع التجربة: ادخل بـ admin والباسورد admin") : null
    ));
    setTimeout(() => user.focus(), 50);
    fillJoinHint();
    const notice = S.takeNotice && S.takeNotice();
    if (notice) err.textContent = notice;
  }

  const G_LOGO = '<svg viewBox="0 0 48 48" width="20" height="20"><path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.6-.4-3.9z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z"/></svg>';
  /* Google sign-in button. With CFG.googleClientId it uses Google's own button (Google Identity Services):
     the account is picked on this page and Firebase gets the token, so no redirect page on firebaseapp.com
     (that page fails on phones: "missing initial state"). Without it, the Firebase popup is used. */
  let gisLoad = null;
  function loadGis() {
    if (window.google && google.accounts && google.accounts.id) return Promise.resolve();
    if (!gisLoad) gisLoad = new Promise((ok, bad) => {
      const sc = document.createElement("script"); sc.src = "https://accounts.google.com/gsi/client"; sc.async = true;
      sc.onload = ok; sc.onerror = () => { gisLoad = null; bad(new Error("مقدرتش أفتح جوجل، اتأكد من النت")); };
      document.head.appendChild(sc);
    });
    return gisLoad;
  }
  let gisCb = null;
  function googleButton(kind, label, onToken) {
    // inside the Android app (WebView) Google refuses sign-in: say where it works instead of a dead button
    // new APK (v1.2+): the phone's own Google accounts sheet
    if (window.HSEGoogle && window.HSEGoogle.pick) {
      return h("button", { class: "btn google-btn big", type: "button", onclick: (e) => {
        const b = e.currentTarget; busy(b, true, "اختار حسابك...");
        window.__hseGoogle = async (token, err) => {
          window.__hseGoogle = null;
          try {
            if (token) await onToken(token);
            else if (err === "none") toast("مفيش حساب جوجل على الموبايل. ضيفه من Settings ← Accounts", "err");
            else if (err !== "cancel") toast("جوجل رفض: " + err, "err");
          } catch (ex) { toast(errMsg(ex), "err"); }
          finally { busy(b, false); }
        };
        try { window.HSEGoogle.pick(); } catch (ex) { window.__hseGoogle = null; busy(b, false); toast(errMsg(ex), "err"); }
      } }, h("span", { class: "g-logo", html: G_LOGO }), label);
    }
    if (window.AhmedApp || /AhmedApp\//.test(navigator.userAgent)) {
      const url = "https://ahmedamgod.github.io/training/";
      return h("div", { class: "card stack small" },
        h("div", null, h("span", { class: "g-logo", html: G_LOGO }), " " + (kind === "signin" ? "الدخول بجوجل" : kind === "signup" ? "التسجيل بجوجل" : "الربط بجوجل") + " بيشتغل من Chrome بس، مش من جوه التطبيق."),
        h("button", { class: "btn small", type: "button", onclick: () => { try { window.open(url, "_blank"); } catch (e) { location.href = url; } } }, "افتح في Chrome"));
    }
    const clientId = CFG.googleClientId;
    const fallback = h("button", { class: "btn google-btn big", type: "button", onclick: async (e) => {
      const b = e.currentTarget; busy(b, true, "بيفتح جوجل...");
      try { await onToken(null); } finally { busy(b, false); }
    } }, h("span", { class: "g-logo", html: G_LOGO }), label);
    if (!clientId) return fallback;
    const box = h("div", { class: "gis-box" }, h("div", { class: "muted small" }, "بيحمّل جوجل..."));
    loadGis().then(() => {
      gisCb = null;
      google.accounts.id.initialize({ client_id: clientId, callback: (r) => { if (gisCb && r && r.credential) gisCb(r.credential); }, ux_mode: "popup", auto_select: false, cancel_on_tap_outside: true, use_fedcm_for_button: true, use_fedcm_for_prompt: true, itp_support: true });
      box.innerHTML = "";
      gisCb = async (token) => { box.style.opacity = ".5"; try { await onToken(token); } finally { box.style.opacity = ""; } };
      google.accounts.id.renderButton(box, { type: "standard", theme: "outline", size: "large", text: kind === "signin" ? "signin_with" : kind === "signup" ? "signup_with" : "continue_with", shape: "pill", locale: "ar", width: Math.min(360, box.clientWidth || 320) });
      // the account bubble from Chrome ("متابعة باسم ...") so he only taps his Gmail
      if ((kind === "signin" || kind === "signup") && !window.AhmedApp) { try { google.accounts.id.prompt(); } catch (e) {} }
    }).catch(() => { box.replaceWith(fallback); });
    return box;
  }

  function forgotHelp() {
    openModal("نسيت بياناتك؟", h("div", { class: "stack" },
      S.googleLogin ? h("p", null, "✅ لو ربطت حسابك بجوجل قبل كده: دوس «ادخل بحساب جوجل» ومش محتاج يوزر ولا باسورد.") : null,
      h("p", null, "👷 لو مش رابط: كلم الماستر أو مدير السيفتي في مشروعك. هو شايف اسم المستخدم بتاعك في «الأوفيسرز» ويقدر يعملك باسورد جديد في ثانية."),
      h("p", { class: "muted small" }, "وبعد ما تدخل، اربط حسابك بجوجل عشان متتعبش تاني."),
      h("button", { class: "btn", type: "button", onclick: closeModal }, "تمام")));
  }

  /** nudge to link the account with Google (easy sign-in if the password is forgotten) */
  function googleCard(box) {
    const me = S.currentUser();
    if (!S.linkGoogle || S.hasGoogle()) return;
    const k = "hse_glink_later:" + me.uid;
    try { if (Date.now() - Number(localStorage.getItem(k) || 0) < 7 * 864e5) return; } catch (e) {}
    const card = h("div", { class: "card stack" },
      h("h3", null, "🔐 ادخل بعد كده بجوجل"),
      h("p", { class: "small" }, "اربط حسابك بحساب جوجل بتاعك، ولو نسيت اليوزر أو الباسورد تدخل بدوسة واحدة."),
      h("div", { class: "row wrap" },
        googleButton("continue", "اربط بجوجل", async (token) => {
          try { const em = await S.linkGoogle(token); card.remove(); toast("اتربط ✓ " + (em || "") + " — المرة الجاية دوس «ادخل بحساب جوجل»", "ok"); }
          catch (ex) { toast(errMsg(ex), "err"); }
        }),
        h("button", { class: "btn", type: "button", onclick: () => { try { localStorage.setItem(k, String(Date.now())); } catch (e) {} card.remove(); } }, "مش دلوقتي")));
    box.appendChild(card);
  }

  function viewSignup() {
    const name = h("input", { class: "input", required: true, placeholder: "اسمك بالكامل", autocomplete: "name" });
    const username = h("input", { class: "input", required: true, dir: "ltr", autocapitalize: "none", placeholder: "مثال: mohamed.ali", pattern: "[a-zA-Z0-9._\\-]{3,30}", autocomplete: "username" });
    const jobPick = positionPicker("", true);
    const company = h("input", { class: "input", required: true, placeholder: "اسم الشركة" });
    const phone = h("input", { class: "input", required: true, inputmode: "tel", dir: "ltr", placeholder: "01xxxxxxxxx", autocomplete: "tel" });
    const pass = h("input", { class: "input", type: "password", required: true, minlength: 6, dir: "ltr", autocomplete: "new-password" });
    const pass2 = h("input", { class: "input", type: "password", required: true, minlength: 6, dir: "ltr", autocomplete: "new-password" });
    const btn = h("button", { class: "btn primary big", type: "submit" }, "ابعت طلب الحساب");
    let mode = "join";
    const code = h("input", { type: "hidden", value: joinCode() });           // the chosen project's code
    const projectName = h("input", { class: "input", placeholder: "مثال: محطة طاقة شمسية – أسوان" });
    const search = h("input", { class: "input", placeholder: "🔎 دوّر على مشروعك", hidden: true });
    const plist = h("div", { class: "proj-pick" }, h("div", { class: "muted small" }, "بيحمّل المشاريع..."));
    let projects = [];
    function drawPick() {
      const q = U.normalizeArabic(search.value);
      plist.innerHTML = "";
      const shown = projects.filter((p) => !q || U.normalizeArabic(p.name).includes(q));
      if (!shown.length) plist.appendChild(h("div", { class: "empty" }, projects.length ? "مفيش مشروع بالاسم ده" : "لسه مفيش مشاريع"));
      shown.forEach((p) => {
        const on = p.code === code.value;
        plist.appendChild(h("button", { type: "button", class: "proj-opt" + (on ? " on" : ""), onclick: () => { code.value = p.code; drawPick(); } },
          h("span", { class: "tick" + (on ? " on" : "") }, on ? "✓" : ""), h("span", { class: "grow" }, p.name)));
      });
    }
    (S.listPublicProjects ? S.listPublicProjects() : Promise.resolve([])).then((ps) => {
      projects = ps; search.hidden = ps.length < 6;
      if (code.value && !ps.some((p) => p.code === code.value)) code.value = "";
      if (!code.value && ps.length === 1) code.value = ps[0].code;
      drawPick();
    }).catch(() => { plist.innerHTML = ""; plist.appendChild(h("div", { class: "hint err" }, "مقدرتش أجيب المشاريع، اتأكد من النت")); });
    search.addEventListener("input", drawPick);
    // a new project is the exception: keep it behind a small link and warn about look-alike names
    const similar = h("div");
    projectName.addEventListener("input", () => {
      similar.innerHTML = "";
      const q = U.normalizeArabic(projectName.value);
      if (q.length < 3) return;
      const words = q.split(" ").filter((w) => w.length > 2);
      const hits = projects.filter((p) => { const n = U.normalizeArabic(p.name); return n.includes(q) || q.includes(n) || words.some((w) => n.includes(w)); }).slice(0, 3);
      if (!hits.length) return;
      similar.appendChild(h("div", { class: "badge warn" }, h("div", { class: "badge-title" }, "فيه مشروع بالاسم ده، تقصده؟"),
        h("div", { class: "row wrap", style: "margin-top:6px" }, hits.map((p) => h("button", { type: "button", class: "btn small", onclick: () => { code.value = p.code; setMode("join"); drawPick(); } }, "✓ " + p.name)))));
    });
    const joinBox = h("div", { class: "stack" },
      h("div", { class: "field-label" }, "اختار المشروع اللي بتشتغل فيه"), search, plist,
      h("a", { href: "#", class: "link small muted", onclick: (e) => { e.preventDefault(); setMode("new"); } }, "مشروعك مش في القايمة؟ اطلب إضافة مشروع جديد"));
    const newBox = h("div", { class: "stack", hidden: true }, field("اسم المشروع الجديد", projectName), similar,
      h("p", { class: "muted small" }, "صاحب التطبيق هيراجع طلب المشروع، وهو اللي بيحدد مين مدير السيفتي وصلاحية كل واحد."),
      h("a", { href: "#", class: "link small", onclick: (e) => { e.preventDefault(); setMode("join"); } }, "← رجوع لاختيار مشروع موجود"));
    function setMode(m) {
      mode = m;
      joinBox.hidden = m !== "join"; newBox.hidden = m !== "new";
      btn.textContent = m === "new" ? "ابعت طلب المشروع" : "ابعت طلب الحساب";
    }
    // sign-up with Google: no username or password to remember
    let gAcc = null;
    const pwBox = h("div", { class: "stack" });
    const userBox = h("div", { class: "stack" });
    const gBox = h("div", { class: "stack" });
    function drawGoogle() {
      gBox.innerHTML = "";
      if (!S.googleSignupStart) return;
      if (gAcc) {
        gBox.appendChild(h("div", { class: "badge ok" }, h("div", { class: "badge-title" }, "✓ هتسجّل بـ " + gAcc.email),
          h("div", { class: "badge-sub" }, "هتقدر تدخل بزرار جوجل. واختار كمان اسم مستخدم وباسورد تحت، تدخل بيهم لو جوجل مش متاح."),
          h("button", { class: "btn small", type: "button", style: "margin-top:8px", onclick: async () => { await S.googleSignupCancel(); gAcc = null; drawGoogle(); } }, "إلغاء (مش عايز جوجل)")));
        return;
      }
      gBox.appendChild(googleButton("signup", "سجّل بحساب جوجل", async (token) => {
        try {
          const r = await S.googleSignupStart(token);
          if (r.existing) { toast("إنت عندك حساب بالفعل ✓", "ok"); return; }
          gAcc = r; if (!name.value) name.value = r.name || "";
          if (!username.value && r.email) username.value = r.email.split("@")[0].toLowerCase().replace(/[^a-z0-9._-]/g, "").slice(0, 30);
          drawGoogle();
          toast("تمام ✓ كمّل بياناتك تحت", "ok");
        } catch (ex) { toast(errMsg(ex), "err"); }
      }));
      gBox.appendChild(h("div", { class: "or-line" }, h("span", null, "أو بيوزر وباسورد")));
    }
    drawGoogle();
    const form = h("form", { class: "stack", onsubmit: async (e) => {
      e.preventDefault();
      if (!jobPick.value()) { toast("اختار منصبك", "err"); return; }
      if (gAcc) {
        if (mode === "join" && !code.value) { toast("اختار مشروعك من القايمة", "err"); plist.scrollIntoView({ block: "center" }); return; }
        if (mode === "new" && projectName.value.trim().length < 3) { toast("اكتب اسم المشروع", "err"); projectName.focus(); return; }
        if (!name.value.trim()) { toast("اكتب اسمك", "err"); return; }
        if (pass.value !== pass2.value) { toast("الباسورد مش زي بعضه في الخانتين", "err"); return; }
        const gph = toWesternDigits(phone.value).replace(/[^\d+]/g, "");
        if (gph.length < 8) { toast("اكتب رقم تليفون صحيح", "err"); return; }
        busy(btn, true, "بيبعت...");
        try {
          await S.registerGoogle({ username: username.value, password: pass.value, name: name.value.trim(), jobTitle: jobPick.value(), company: company.value.trim(), phone: gph,
            code: mode === "join" ? code.value : "", newProjectName: mode === "new" ? projectName.value.trim() : "" });
          toast("طلبك اتبعت ✓", "ok");
        } catch (err) { toast(errMsg(err), "err"); busy(btn, false); }
        return;
      }
      if (mode === "join" && !code.value) { toast("اختار مشروعك من القايمة", "err"); plist.scrollIntoView({ block: "center" }); return; }
      if (mode === "new" && projectName.value.trim().length < 3) { toast("اكتب اسم المشروع", "err"); projectName.focus(); return; }
      if (pass.value !== pass2.value) { toast("الباسورد مش زي بعضه في الخانتين", "err"); return; }
      const ph = toWesternDigits(phone.value).replace(/[^\d+]/g, "");
      if (ph.length < 8) { toast("اكتب رقم تليفون صحيح", "err"); return; }
      busy(btn, true, "بيبعت...");
      try {
        await S.register({ username: username.value, password: pass.value, name: name.value.trim(), jobTitle: jobPick.value(), company: company.value.trim(), phone: ph,
          code: mode === "join" ? code.value : "", newProjectName: mode === "new" ? projectName.value.trim() : "" });
        setView(h("div", { class: "login" },
          animLogo(),
          h("h1", null, "طلبك اتبعت ✓"),
          h("p", { class: "muted" }, mode === "new" ? "صاحب التطبيق هيراجع طلب المشروع. أول ما يوافق تقدر تدخل باسم المستخدم:" : "الأدمن هيراجع طلبك. أول ما يوافق تقدر تدخل باسم المستخدم:"),
          h("p", { class: "strong", dir: "ltr" }, username.value.trim().toLowerCase()),
          h("a", { class: "btn primary big", href: "#/" }, "رجوع لصفحة الدخول")));
      } catch (err) { toast(errMsg(err), "err"); busy(btn, false); }
    } },
      joinBox, newBox, code,
      gBox,
      field("الاسم بالكامل", name),
      userBox,
      field("منصبك في السيفتي", jobPick.el),
      h("p", { class: "muted small" }, "الأدمن هو اللي بيحدد مزاياك في التطبيق لما يقبل طلبك."),
      field("الشركة", company),
      field("رقم التليفون", phone),
      pwBox,
      btn,
      h("a", { class: "btn", href: "#/" }, "عندي حساب، رجوع للدخول"));
    userBox.appendChild(field("اسم المستخدم (بالإنجليزي، هتدخل بيه)", username));
    pwBox.append(field("الباسورد (6 على الأقل)", pass), field("أكّد الباسورد", pass2));
    setView(h("div", { class: "login", style: "margin-top:3vh" }, h("h1", null, "طلب حساب جديد"),
      h("p", { class: "muted small" }, "اختار مشروعك واملا بياناتك، وطلبك هيروح للأدمن بتاع المشروع."), form));
  }

  async function viewHome() {
    const me = S.currentUser();
    const tiles = h("div", { class: "tiles" },
      tile("#/lookup", "search", "كشف على عامل", "أخد الاندكشن ومحاضرة النهارده ولا لأ؟"),
      tile("#/talk", "talk", "محاضرة اليوم", "ابدأ محاضرة وسجّل الحاضرين"),
      tile("#/orders", "bell", "الأوامر الإدارية", can("orders") ? "ابعت أمر لكل الناس" : "الأوامر والتعليمات"),
      can("induction") ? tile("#/register", "add", "عامل جديد (اندكشن)", "تسجيل عامل وطباعة الكارت") : null,
      can("import") ? tile("#/admin/import", "admin", "استيراد إكسل", "ارفع شيت العمال اللي أخدوا الاندكشن") : null,
      hasAdmin() ? tile("#/admin", "admin", "لوحة الأدمن", "تقارير، حسابات، وإكسل") : null
    );
    const todayBox = h("div", { class: "card" }, h("h3", null, "محاضراتك النهارده"), h("div", { class: "muted" }, "بيحمّل..."));
    const reqBox = h("div");
    const sv = (n, l) => h("div", { class: "stat" }, h("div", { class: "stat-n" }, n), h("div", { class: "stat-l" }, l));
    const statsBox = h("div", { class: "stats home-stats" }, sv("…", "محاضرة النهارده"), sv("…", "حضور النهارده"), sv("…", "اندكشن النهارده"));
    setView(h("div", { class: "home" },
      pageTitle("أهلاً " + String(me.name || "").trim().split(/\s+/).slice(0, 2).join(" "), (projName() ? projName() + " · " : "") + fmtDate(today())),
      me.superAdmin || !(me.isOwner || posLabel(me)) ? null : h("div", { class: "pos-chip home-pos" }, (me.isOwner ? "⭐ مدير السيفتي · " : "") + (posLabel(me) || "")), reqBox, statsBox, tiles, todayBox, shareCard(),
      h("button", { class: "btn", type: "button", style: "width:100%", onclick: startTour }, "❓ شرح التطبيق"),
      h("div", { class: "app-footer" }, animLogo("tiny"), credit())));
    maybeTour();
    sizeWarning(reqBox);
    googleCard(reqBox);
    if (S.mode === "guest") reqBox.appendChild(h("div", { class: "card guest-card stack" },
      h("h3", null, "👀 إنت بتجرب التطبيق"),
      h("p", { class: "small" }, "دي نسخة تجريبية: العمال والمحاضرات والأوامر اللي هتشوفها هنا أمثلة وهمية، واللي هتعمله مش بيتحفظ ولا حد بيشوفه."),
      h("p", { class: "small" }, "عشان تستخدم التطبيق بجد في مشروعك: اطلب حساب، ولما يتقبل هتلاقي بيانات مشروعك الحقيقية."),
      h("button", { class: "btn primary", type: "button", onclick: () => exitGuest(true) }, "اطلب حساب دلوقتي")));
    if (me.superAdmin && S.listProjects) {
      S.listProjects().then((ps) => {
        const n = ps.filter((p) => p.status === "pending").length;
        if (n) reqBox.appendChild(h("a", { class: "badge warn", href: "#/admin/projects", style: "display:block;margin-bottom:14px" },
          h("div", { class: "badge-title" }, "🏗 فيه " + n + " طلب مشروع جديد مستني موافقتك"), h("div", { class: "badge-sub" }, "دوس هنا عشان تقبل أو ترفض")));
      }).catch(() => {});
    }
    if (can("approve")) {
      S.listUsers().then((us) => {
        const n = us.filter((u) => u.status === "pending").length;
        if (n) reqBox.appendChild(h("a", { class: "badge warn", href: "#/admin/officers", style: "display:block;margin-bottom:14px" },
          h("div", { class: "badge-title" }, "👤 فيه " + n + " طلب حساب جديد مستني موافقتك"), h("div", { class: "badge-sub" }, "دوس هنا عشان تقبل أو ترفض")));
      }).catch(() => {});
    }
    try {
      const all = await S.listSessionsByDate(today());
      const mine = all.filter((x) => isMine(x, me));
      const daily = all.filter((x) => x.type === "daily"), ind = all.filter((x) => x.type === "induction");
      const sum = (l) => l.reduce((t, x) => t + (x.count || 0), 0);
      statsBox.innerHTML = "";
      statsBox.append(sv(String(daily.length), "محاضرة النهارده"), sv(String(sum(daily)), "حضور النهارده"), sv(String(sum(ind)), "اندكشن النهارده"));
      todayBox.innerHTML = ""; todayBox.appendChild(h("h3", null, "محاضراتك النهارده"));
      if (!mine.length) todayBox.appendChild(h("div", { class: "empty" }, "لسه مدّيتش محاضرات النهارده"));
      mine.forEach((s) => todayBox.appendChild(sessionRow(s)));
    } catch (e) { todayBox.lastChild.textContent = errMsg(e); }
  }
  /* ---------- share / install ---------- */
  let installPrompt = null;
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installPrompt = e; });
  const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const appUrl = () => location.origin + location.pathname.replace(/index\.html$/, "");
  function shareCard() {
    const p = proj();
    const url = appUrl() + (p && p.code ? "?p=" + p.code : "");
    const qr = h("div", { class: "share-qr", html: qrSvg(url, 4) });
    const shareBtn = h("button", { class: "btn primary", type: "button", onclick: async () => {
      const data = { title: "HSE Training Tracker", text: "تطبيق متابعة الاندكشن والمحاضرات", url };
      try {
        if (navigator.share) await navigator.share(data);
        else { await navigator.clipboard.writeText(url); toast("اتنسخ اللينك", "ok"); }
      } catch (e) { if (e && e.name !== "AbortError") { try { await navigator.clipboard.writeText(url); toast("اتنسخ اللينك", "ok"); } catch (x) { toast(url); } } }
    } }, "شارك اللينك");
    const installBtn = h("button", { class: "btn", type: "button", onclick: async () => {
      if (installPrompt) { installPrompt.prompt(); try { await installPrompt.userChoice; } catch (e) {} installPrompt = null; }
      else openModal("تثبيت التطبيق", h("div", { class: "stack" },
        h("p", null, "من قايمة المتصفح:"),
        h("p", null, "• Chrome على أندرويد: ⋮ ← Add to Home screen / Install app"),
        h("p", null, "• Safari على آيفون: زرار المشاركة ⬆ ← Add to Home Screen"),
        h("p", { class: "muted small" }, "بعدها هيبقى ليه أيقونة على الشاشة ويفتح زي أي تطبيق.")));
    } }, "ثبّت التطبيق على الموبايل");
    return h("div", { class: "card share" },
      h("h3", null, "ضيف أوفيسرز لمشروعك"),
      h("div", { class: "share-body" }, qr,
        h("div", { class: "stack grow" },
          h("p", { class: "muted small" }, "خلّي الأوفيسر يصوّر الـ QR ده أو ابعتله اللينك، ويدوس «اطلب حساب». الكود بتاع مشروعك هيكون متكتب لوحده، وطلبه هيوصلك توافق عليه."),
          p && p.code ? h("div", { class: "proj-code" }, h("span", { class: "muted small" }, "كود المشروع:"), h("b", { dir: "ltr" }, p.code)) : null,
          h("div", { class: "muted small", dir: "ltr" }, url),
          h("div", { class: "row wrap" }, shareBtn, isStandalone() ? null : installBtn))));
  }

  function tile(href, ic, title, sub) {
    return h("a", { class: "tile", href }, h("div", { class: "tile-ico" }, icon(ic)), h("div", null, h("div", { class: "tile-title" }, title), h("div", { class: "tile-sub" }, sub)));
  }
  function sessionRow(s, opt = {}) {
    const n = opt.count != null ? opt.count : (s.count || 0);
    const kids = [
      opt.selecting ? h("span", { class: "tick" + (opt.selected ? " on" : "") }, opt.selected ? "✓" : "") : null,
      h("div", { class: "grow" },
        h("span", { class: "pill " + (s.type === "induction" ? "pill-ind" : "pill-daily") }, TYPE_LABEL[s.type]),
        h("div", { class: "strong" }, s.topic),
        h("div", { class: "muted small" }, fmtDate(s.date) + " " + fmtTime(s.ts)),
        h("div", { class: "muted small" }, [s.officerName, s.location].filter(Boolean).join(" · "))),
      h("span", { class: "count" }, String(n))];
    if (opt.selecting) return h("button", { type: "button", class: "list-item" + (opt.selected ? " selected" : ""), onclick: opt.onToggle }, kids);
    return h("a", { class: "list-item", href: "#/talk/" + s.id }, kids);
  }

  function viewLookup() {
    const result = h("div", { class: "result" });
    const idw = identifier({
      onWorker: (w) => { result.innerHTML = ""; result.appendChild(workerPanel(w)); result.scrollIntoView({ behavior: "smooth", block: "start" }); },
      onMissing: (id) => {
        result.innerHTML = "";
        result.appendChild(h("div", { class: "card notfound" },
          h("div", { class: "badge bad" }, h("div", { class: "badge-title" }, "✕ العامل ده مش متسجل"), h("div", { class: "badge-sub" }, id ? displayId(id) : "")),
          h("p", null, isMaster() ? "يعني لسه ماخدش الاندكشن. سجّله وادّيله الاندكشن الأول." : "يعني لسه ماخدش الاندكشن، ومينفعش يشتغل. ابعته للأدمن ياخد الاندكشن ويتسجل."),
          isMaster() ? h("button", { class: "btn primary", type: "button", onclick: () => { pendingPrefill = { nid: id }; location.hash = "#/register"; } }, icon("add"), "تسجيل العامل ده") : null
        ));
      }
    });
    setView(pageTitle("كشف على عامل", "اختار طريقة التعرف على العامل"), h("div", { class: "card" }, idw.el), result);
  }

  async function viewTalkList() {
    const me = S.currentUser();
    const listBox = h("div", { class: "card" }, h("h3", null, "محاضرات النهارده في الموقع"), h("div", { class: "muted" }, "بيحمّل..."));
    setView(pageTitle("محاضرة اليوم", "ابدأ محاضرة جديدة أو كمّل محاضرة مفتوحة"),
      h("div", { class: "card" }, h("h3", null, "محاضرة جديدة"), newSessionForm(async (s) => { location.hash = "#/talk/" + s.id; })),
      listBox);
    try {
      const all = await S.listSessionsByDate(today());
      all.sort((a, b) => isMine(b, me) - isMine(a, me) || (b.ts - a.ts));
      listBox.innerHTML = ""; listBox.appendChild(h("h3", null, "محاضرات النهارده في الموقع (" + all.length + ")"));
      if (!all.length) listBox.appendChild(h("div", { class: "empty" }, "لسه مفيش محاضرات النهارده"));
      all.forEach((s) => listBox.appendChild(sessionRow(s)));
    } catch (e) { listBox.lastChild.textContent = errMsg(e); }
  }

  async function viewTalkSession(id) {
    setView(h("div", { class: "muted" }, "بيحمّل..."));
    let s;
    try { s = await S.getSession(id); } catch (e) { setView(h("div", { class: "card" }, errMsg(e))); return; }
    if (!s) { setView(h("div", { class: "card" }, "المحاضرة دي مش موجودة")); return; }
    const me = S.currentUser();
    const canEdit = (isMine(s, me) && s.date === today()) || can("reports");
    const countEl = h("span", { class: "count big" }, "0");
    const list = h("div", { class: "list" });
    const lastAdded = h("div", { class: "last-added" });
    let recs = [];

    // fetch = false redraws from memory (saves Firebase reads on every scan)
    async function refresh(fetch = true) {
      if (fetch) {
        try { recs = await S.listAttendanceBySession(s.id); } catch (e) { toast(errMsg(e), "err"); }
        if ((s.count || 0) !== recs.length && S.setSessionCount) { s.count = recs.length; S.setSessionCount(s.id, recs.length).catch(() => {}); }
      }
      countEl.textContent = String(recs.length);
      list.innerHTML = "";
      if (!recs.length) list.appendChild(h("div", { class: "empty" }, "لسه محدش اتسجل"));
      recs.forEach((r, i) => list.appendChild(h("div", { class: "list-item" },
        h("span", { class: "num" }, String(recs.length - i)),
        h("div", { class: "grow" }, h("div", { class: "strong" }, r.workerName), h("div", { class: "muted small" }, [r.company, displayId(r.nid), fmtTime(r.ts)].filter(Boolean).join(" · "))),
        canEdit ? h("button", { class: "icon-btn", type: "button", title: "شيل", "aria-label": "شيل " + r.workerName, onclick: async () => {
          try {
            await S.removeAttendance(r.id); recs = recs.filter((x) => x.id !== r.id); refresh(false);
            undoBar("اتشال " + r.workerName, async () => {
              const back = await S.addAttendance(s, { nid: r.nid, name: r.workerName, company: r.company });
              if (!back.duplicate) recs.unshift(back.rec);
              refresh(false);
            });
          } catch (e) { toast(errMsg(e), "err"); }
        } }, "✕") : null
      )));
    }

    async function addWorker(w) {
      try {
        const r = await S.addAttendance(s, w);
        lastAdded.innerHTML = "";
        const noInd = !w.inductionDate;
        lastAdded.appendChild(h("div", { class: "badge " + (r.duplicate ? "warn" : noInd ? "warn" : "ok") },
          h("div", { class: "badge-title" }, (r.duplicate ? "متسجل قبل كده: " : "✓ اتسجل: ") + w.name),
          noInd ? h("div", { class: "badge-sub" }, "تنبيه: العامل ده ماخدش الاندكشن!") : h("div", { class: "badge-sub" }, w.company || "")));
        if (!r.duplicate) { toast("✓ " + w.name, "ok"); recs.unshift(r.rec); refresh(false); }
        else toast(w.name + " متسجل قبل كده");
      } catch (e) { toast(errMsg(e), "err"); }
    }

    const header = h("div", { class: "card session-head" },
      h("div", { class: "row between" },
        h("div", null,
          h("span", { class: "pill " + (s.type === "induction" ? "pill-ind" : "pill-daily") }, TYPE_LABEL[s.type]),
          h("h2", null, s.topic),
          h("div", { class: "muted small" }, fmtDate(s.date) + " " + fmtTime(s.ts) + " · " + s.officerName + (s.location ? " · " + s.location : ""))),
        h("div", { class: "center" }, countEl, h("div", { class: "muted small" }, "حاضر")))
    );

    const parts = [header];
    if (canEdit) {
      const idw = identifier({
        continuous: true,
        onWorker: addWorker,
        onMissing: (nid) => {
          beep(false);
          openModal("العامل مش متسجل", h("div", { class: "stack" },
            h("p", null, (nid ? displayId(nid) + " " : "") + "مش متسجل في السيستم، يعني ماخدش الاندكشن."),
            isMaster() ? h("button", { class: "btn primary", type: "button", onclick: () => { closeModal(); pendingPrefill = { nid, returnTo: "#/talk/" + s.id }; location.hash = "#/register"; } }, "سجّله واديله الاندكشن")
              : h("p", { class: "hint err" }, "ابعته للأدمن ياخد الاندكشن الأول."),
            h("button", { class: "btn", type: "button", onclick: closeModal }, "رجوع")));
        }
      });
      parts.push(h("div", { class: "card" }, h("h3", null, "سجّل الحاضرين"), idw.el, lastAdded));
    }
    parts.push(h("div", { class: "card" },
      h("div", { class: "row between" }, h("h3", null, "الحاضرين"),
        h("button", { class: "btn small", type: "button", onclick: () => exportXlsx("attendance-" + s.date + ".xlsx", [["الحضور", recs.slice().reverse().map((r, i) => ({
          "م": i + 1, "الاسم": r.workerName, "رقم الهوية": r.nid, "الشركة": r.company, "الوقت": fmtTime(r.ts)
        }))]]) }, "إكسل")),
      list));
    setView(...parts);
    refresh();
  }

  let pendingPrefill = null;
  function viewRegister() {
    const pre = pendingPrefill || {}; pendingPrefill = null;
    let foreign = pre.nid ? isForeignId(pre.nid) : false;
    const nid = h("input", { class: "input big-input", inputmode: foreign ? "text" : "numeric", autocomplete: "off", placeholder: foreign ? "رقم جواز السفر" : "الرقم القومي (14 رقم)", required: true, value: pre.nid ? (foreign ? pre.nid.slice(2) : pre.nid) : "" });
    const nidInfo = h("div", { class: "hint" });
    const name = h("input", { class: "input", placeholder: "الاسم بالكامل زي البطاقة", required: true, autocomplete: "off" });
    const company = h("input", { class: "input", placeholder: "اسم الشركة أو المقاول", list: "companiesList", autocomplete: "off" });
    const job = h("input", { class: "input", placeholder: "مثال: فني لحام، سواق ونش", autocomplete: "off" });
    const phone = h("input", { class: "input", inputmode: "tel", placeholder: "اختياري", autocomplete: "off" });
    const address = h("input", { class: "input", placeholder: "اختياري", autocomplete: "off" });
    const doInd = h("input", { type: "checkbox", checked: true });
    let face = null;
    const faceHolder = h("div", { class: "face-holder" }, h("div", { class: "avatar ph", style: "width:72px;height:72px" }, "؟"));
    const faceBtn = h("button", { class: "btn", type: "button" }, icon("face"), "صوّر وش العامل (اختياري)");
    faceBtn.addEventListener("click", async () => {
      const r = await captureFace("صورة وش العامل");
      if (r) { face = r; faceHolder.innerHTML = ""; faceHolder.appendChild(h("img", { class: "avatar", src: r.thumb, width: 72, height: 72, alt: "" })); faceBtn.lastChild.textContent = "إعادة التصوير"; }
    });
    const existing = h("div");
    const save = h("button", { class: "btn primary big", type: "submit" }, "حفظ وتسجيل الاندكشن");
    doInd.addEventListener("change", () => (save.textContent = doInd.checked ? "حفظ وتسجيل الاندكشن" : "حفظ"));

    let chkT;
    function updNid() {
      const id = normalizeId(nid.value, foreign);
      existing.innerHTML = "";
      if (!foreign) {
        if (id.length < 14) { nidInfo.textContent = id.length ? id.length + " / 14" : ""; nidInfo.className = "hint"; return; }
        const p = parseNid(id);
        nidInfo.textContent = p ? "مواليد " + fmtDate(p.birth) + " · " + p.age + " سنة · " + p.gov + " · " + p.gender : "الرقم ده شكله غلط، راجعه";
        nidInfo.className = "hint " + (p ? "ok" : "err");
      } else nidInfo.textContent = "";
      clearTimeout(chkT);
      chkT = setTimeout(async () => {
        if (!id) return;
        try {
          const w = await S.getWorker(id);
          if (w) {
            existing.innerHTML = "";
            existing.appendChild(h("div", { class: "badge warn" }, h("div", { class: "badge-title" }, "العامل ده متسجل قبل كده: " + w.name),
              h("a", { href: "#", class: "badge-sub link", onclick: (e) => { e.preventDefault(); openModal(w.name, workerPanel(w)); } }, "افتح ملفه")));
          }
        } catch (e) {}
      }, 400);
    }
    nid.addEventListener("input", updNid);
    const fToggle = h("label", { class: "check small" }, h("input", { type: "checkbox", checked: foreign, onchange: (e) => {
      foreign = e.target.checked; nid.placeholder = foreign ? "رقم جواز السفر" : "الرقم القومي (14 رقم)"; nid.inputMode = foreign ? "text" : "numeric"; updNid();
    } }), "عامل أجنبي (رقم جواز سفر)");

    const form = h("form", { class: "stack", onsubmit: async (e) => {
      e.preventDefault();
      const id = normalizeId(nid.value, foreign);
      if (!foreign && id.length !== 14) { toast("الرقم القومي لازم يكون 14 رقم", "err"); nid.focus(); return; }
      if (!foreign && !parseNid(id) && !confirm("الرقم القومي ده شكله غلط. تكمل برضه؟")) return;
      if (!name.value.trim()) { toast("اكتب الاسم", "err"); return; }
      busy(save, true, "بيحفظ...");
      try {
        let w = await S.createWorker({
          nid: id, name: name.value.trim(), company: company.value.trim(), job: job.value.trim(), phone: phone.value.trim(),
          address: address.value.trim(),
          ...(() => { const p = foreign ? null : parseNid(id); return p ? { birthDate: p.birth, gender: p.gender, governorate: p.gov } : {}; })(),
          photo: face ? face.thumb : "", hasFace: !!face, inductionDate: ""
        });
        if (face) { await S.saveFace(id, w.name, face.descriptor); facesCache = null; }
        if (doInd.checked) { await giveInduction(w); w = (await S.getWorker(id)) || w; }
        toast("اتسجل " + w.name, "ok");
        afterRegister(w, pre.returnTo);
      } catch (err) { toast(errMsg(err), "err"); busy(save, false); }
    } },
      h("div", { class: "row wrap" }, cardPhotoButton(async (v, frame) => {
        if (foreign) fToggle.querySelector("input").click();
        nid.value = v; updNid();
        if (!frame) return;
        const oldPh = name.placeholder;
        name.placeholder = "بيقرا الاسم من البطاقة..."; address.placeholder = "بيقرا العنوان...";
        try {
          const t = await readCardText(frame);
          if (t.name && !name.value.trim()) name.value = t.name;
          const pn = parseNid(v);
          if (t.address && !address.value.trim()) address.value = fixAddress(t.address, pn && pn.gov);
          toast(t.name ? "اتقرا الاسم والعنوان، راجعهم وصلّح أي غلط" : "مقدرتش أقرا الاسم، اكتبه بإيدك", t.name ? "ok" : "err");
        } catch (e) { toast("مقدرتش أقرا الاسم، اكتبه بإيدك", "err"); }
        name.placeholder = oldPh; address.placeholder = "اختياري";
      }, "صوّر البطاقة (الرقم والاسم)")),
      field("رقم الهوية", nid, nidInfo), fToggle, existing,
      field("الاسم بالكامل", name),
      field("الشركة / المقاول", company),
      field("الوظيفة", job),
      field("العنوان", address),
      field("التليفون", phone),
      h("div", { class: "field" }, h("span", { class: "field-label" }, "صورة الوش (عشان التعرف عليه بالكاميرا بعد كده)"), h("div", { class: "row" }, faceHolder, faceBtn)),
      h("label", { class: "check" }, doInd, "العامل أخد المحاضرة التعريفية (الاندكشن) النهارده"),
      save);
    setView(pageTitle("تسجيل عامل جديد", "بعد التسجيل تقدر تطبع له كارت فيه QR"),
      navigator.onLine ? null : h("div", { class: "badge warn", style: "margin-bottom:14px" }, h("div", { class: "badge-title" }, "📴 مفيش نت"), h("div", { class: "badge-sub" }, "تسجيل عامل جديد محتاج إنترنت عشان نتأكد إنه مش متسجل قبل كده.")),
      h("div", { class: "card" }, form), companiesDatalist());
    if (pre.nid) updNid();
  }

  function afterRegister(w, returnTo) {
    setView(pageTitle("تم التسجيل ✓"),
      h("div", { class: "card center stack" },
        avatar(w, 96),
        h("h2", null, w.name),
        h("div", { class: "muted" }, displayId(w.nid) + (w.company ? " · " + w.company : "")),
        h("div", { class: "qr-preview", html: qrSvg(QR_PREFIX + w.code, 6) }),
        h("div", { class: "muted small" }, "كود العامل: " + w.code),
        h("div", { class: "row wrap center" },
          h("button", { class: "btn primary", type: "button", onclick: () => printCards([w]) }, icon("print"), "اطبع الكارت"),
          returnTo ? h("a", { class: "btn", href: returnTo }, "ارجع للمحاضرة") : null,
          h("button", { class: "btn", type: "button", onclick: () => { pendingPrefill = null; viewRegister(); } }, icon("add"), "تسجيل عامل تاني"))
      ));
  }

  let companiesCache = null;
  function companiesDatalist() {
    const dl = h("datalist", { id: "companiesList" });
    (async () => {
      try {
        if (!companiesCache && S.mode === "demo") companiesCache = Array.from(new Set((await S.listAllWorkers()).map((w) => w.company).filter(Boolean)));
        (companiesCache || []).forEach((c) => dl.appendChild(h("option", { value: c })));
      } catch (e) {}
    })();
    return dl;
  }

  /* ---------- admin ---------- */
  function viewAdmin(tab) {
    const me = S.currentUser();
    if (!hasAdmin()) { location.hash = "#/home"; return; }
    const allowed = { reports: can("reports"), officers: can("approve") || can("manage"), workers: can("induction") || can("reports"), import: can("import"), data: can("reports"), project: true, projects: me.superAdmin };
    tab = tab && allowed[tab] ? tab : ["reports", "officers", "workers", "import", "project"].find((k) => allowed[k]);
    const tabs = h("div", { class: "seg tabs-grid" },
      [["reports", "التقارير"], ["officers", "الحسابات"], ["workers", "العمال"], ["import", "استيراد إكسل"], ["data", "البيانات"], ["project", "المشروع"]].filter(([k]) => allowed[k])
        .concat(me.superAdmin ? [["projects", "كل المشاريع"]] : []).map(([k, l]) =>
        h("a", { class: "seg-btn" + (k === tab ? " on" : ""), href: "#/admin/" + k }, l)));
    const body = h("div");
    setView(pageTitle("لوحة الأدمن", "نسخة التطبيق " + APP_VERSION), tabs, body,
      h("button", { class: "btn small", type: "button", onclick: hardReload, style: "margin-top:16px" }, "↻ تحديث التطبيق لآخر نسخة"));
    if (tab === "reports") adminReports(body);
    if (tab === "officers") adminOfficers(body);
    if (tab === "workers") adminWorkers(body);
    if (tab === "import") adminImport(body);
    if (tab === "data") adminData(body);
    if (tab === "project") adminProject(body);
    if (tab === "projects" && me.superAdmin) adminProjects(body);
  }

  function adminReports(body) {
    const from = h("input", { class: "input", type: "date", value: today() });
    const to = h("input", { class: "input", type: "date", value: today() });
    const out = h("div");
    const go = h("button", { class: "btn primary", type: "button" }, "عرض");
    let data = null;
    async function load() {
      if (from.value > to.value) { toast("تاريخ البداية بعد النهاية", "err"); return; }
      busy(go, true); out.innerHTML = "";
      try {
        const [sessions, att] = await Promise.all([S.listSessionsRange(from.value, to.value), S.listAttendanceRange(from.value, to.value)]);
        data = { sessions, att };
        const uniq = new Set(att.map((a) => a.nid)).size;
        const inds = att.filter((a) => a.type === "induction").length;
        const officers = {};
        sessions.forEach((s) => { officers[s.officerName] = (officers[s.officerName] || 0) + 1; });
        const counts = {};
        att.forEach((a) => { counts[a.sessionId] = (counts[a.sessionId] || 0) + 1; });
        let selecting = false; const selected = new Set();
        const listEl = h("div", { class: "list" });
        const selCount = h("span", { class: "strong" });
        const selBar = h("div", { class: "sel-bar", hidden: true },
          h("div", { class: "row between" }, selCount, h("button", { class: "btn small", type: "button", onclick: () => setSel(false) }, "إلغاء")),
          h("div", { class: "action-grid" },
            h("button", { class: "btn small", type: "button", onclick: () => {
              const all = sessions.every((x) => selected.has(x.id));
              sessions.forEach((x) => (all ? selected.delete(x.id) : selected.add(x.id))); drawList();
            } }, "تحديد الكل / إلغاء"),
            h("button", { class: "btn small danger", type: "button", onclick: async (e) => {
              const ids = Array.from(selected);
              if (!ids.length) { toast("محددتش ولا محاضرة", "err"); return; }
              const n = ids.reduce((t, id) => t + (counts[id] || 0), 0);
              if (!confirm("هتمسح " + ids.length + " محاضرة ومعاها " + n + " تسجيل حضور. متأكد؟")) return;
              const btn = e.currentTarget; busy(btn, true, "بيمسح...");
              try { await S.deleteSessions(ids); toast("اتمسح " + ids.length + " محاضرة", "ok"); load(); }
              catch (err) { toast(errMsg(err), "err"); busy(btn, false); }
            } }, "🗑 حذف المحددين")));
        const selBtn = h("button", { class: "btn small", type: "button", onclick: () => setSel(true) }, "☑ تحديد");
        function setSel(on) { selecting = on; selected.clear(); selBar.hidden = !on; selBtn.hidden = on; drawList(); }
        function drawList() {
          selCount.textContent = "محدد: " + selected.size;
          listEl.innerHTML = "";
          if (!sessions.length) { listEl.appendChild(h("div", { class: "empty" }, "مفيش محاضرات في الفترة دي")); return; }
          sessions.forEach((x) => listEl.appendChild(sessionRow(x, { count: counts[x.id] || 0, selecting, selected: selected.has(x.id),
            onToggle: () => { if (selected.has(x.id)) selected.delete(x.id); else selected.add(x.id); drawList(); } })));
        }
        drawList();
        out.append(
          h("div", { class: "stats" },
            stat(sessions.length, "محاضرة"), stat(att.length, "حضور"), stat(uniq, "عامل مختلف"), stat(inds, "اندكشن")),
          h("div", { class: "row wrap" },
            h("button", { class: "btn", type: "button", onclick: exportReport }, "تصدير إكسل")),
          h("div", { class: "card" }, h("div", { class: "row between" }, h("h3", null, "المحاضرات"), sessions.length ? selBtn : null), selBar, listEl),
          Object.keys(officers).length ? h("div", { class: "card" }, h("h3", null, "المحاضرات لكل أوفيسر"),
            Object.entries(officers).sort((a, b) => b[1] - a[1]).map(([n, c]) => h("div", { class: "list-item" }, h("div", { class: "grow" }, n), h("span", { class: "count" }, String(c))))) : null
        );
      } catch (e) { toast(errMsg(e), "err"); }
      busy(go, false);
    }
    function exportReport() {
      if (!data) return;
      exportXlsx("hse-report-" + from.value + "_" + to.value + ".xlsx", [
        ["الحضور", data.att.slice().sort((a, b) => a.ts - b.ts).map((a) => ({
          "التاريخ": a.date, "الوقت": fmtTime(a.ts), "النوع": TYPE_LABEL[a.type], "الموضوع": a.topic,
          "اسم العامل": a.workerName, "رقم الهوية": a.nid, "الشركة": a.company, "الأوفيسر": a.officerName
        }))],
        ["المحاضرات", data.sessions.slice().sort((a, b) => a.ts - b.ts).map((s) => ({
          "التاريخ": s.date, "الوقت": fmtTime(s.ts), "النوع": TYPE_LABEL[s.type], "الموضوع": s.topic, "المكان": s.location || "",
          "الأوفيسر": s.officerName, "عدد الحضور": data.att.filter((a) => a.sessionId === s.id).length
        }))]
      ]);
    }
    go.addEventListener("click", load);
    body.append(h("div", { class: "card" }, h("div", { class: "row wrap" }, field("من", from), field("إلى", to), go)), out);
    load();
  }
  function stat(n, label) { return h("div", { class: "stat" }, h("div", { class: "stat-n" }, String(n)), h("div", { class: "stat-l" }, label)); }

  /* ---------- positions & features (levels) ---------- */
  const ACC = window.HSE_ACCESS;
  const can = (c) => { const me = S.currentUser(); return !!me && Array.isArray(me.caps) && me.caps.includes(c); };
  const hasAdmin = () => ["import", "reports", "approve", "manage"].some(can);
  function posInfo(k) { return ACC.POSITIONS.find((x) => x.key === k) || null; }
  function posLabel(u) { const k = (u && (u.position || u.jobTitle)) || ""; const p = posInfo(k); return p ? p.key + " – " + p.ar : k; }
  /** position select (a title only); "أخرى" lets the person type his own */
  function positionPicker(value, allowOther) {
    const sel = h("select", { class: "input" }, h("option", { value: "" }, "اختار المنصب"),
      ACC.POSITIONS.map((p) => h("option", { value: p.key }, p.key + " – " + p.ar)),
      allowOther ? h("option", { value: "__other" }, "أخرى (اكتبه بنفسك)") : null);
    const other = h("input", { class: "input", placeholder: "اكتب المنصب", hidden: true });
    if (value && posInfo(value)) sel.value = value;
    else if (value && allowOther) { sel.value = "__other"; other.value = value; other.hidden = false; }
    sel.addEventListener("change", () => { other.hidden = sel.value !== "__other"; if (!other.hidden) other.focus(); });
    const el = h("div", { class: "stack" }, sel, other);
    return { el, sel, value: () => sel.value === "__other" ? other.value.trim() : sel.value };
  }
  /** the approver/manager picks the position and ticks the features one by one */
  function accessEditor(u, me) {
    const pick = positionPicker(u.position || u.jobTitle || "", true);
    const chosen = new Set(u.uid && u.status !== "pending" ? ACC.capsOf(u) : []);
    const boxes = h("div", { class: "stack caps-box" });
    const mayGive = (c) => me.superAdmin || ((me.caps || []).includes(c) && (me.isOwner || (c !== "approve" && c !== "manage")));
    boxes.appendChild(h("div", { class: "field-label" }, "المزايا اللي هيمسكها"));
    boxes.appendChild(h("div", { class: "muted small" }, "كل الناس عندها: محاضرة اليوم، الكشف على العمال، واستلام الأوامر."));
    ACC.CAPS.forEach((c) => {
      const ok = mayGive(c.key);
      const cb = h("input", { type: "checkbox", disabled: !ok, onchange: () => { cb.checked ? chosen.add(c.key) : chosen.delete(c.key); } });
      cb.checked = chosen.has(c.key);
      boxes.appendChild(h("label", { class: "check" + (ok ? "" : " off") }, cb, h("span", null, c.ar + (ok ? "" : " 🔒"))));
    });
    return { el: h("div", { class: "stack" }, field("المنصب", pick.el), boxes), value: () => ({ position: pick.value(), caps: Array.from(chosen) }) };
  }
  function accessDialog(u, done) {
    const me = S.currentUser();
    const ed = accessEditor(u, me);
    const btn = h("button", { class: "btn primary big", type: "button" }, "حفظ ✓");
    btn.addEventListener("click", async () => {
      const v = ed.value(); if (!v.position) { toast("اختار المنصب", "err"); return; }
      busy(btn, true);
      try { await S.setUserAccess(u.uid, v); closeModal(); toast("اتحفظ منصب " + u.name + " ✓", "ok"); done && done(); } catch (e) { toast(errMsg(e), "err"); busy(btn, false); }
    });
    openModal("منصب " + u.name + " ومزاياه", h("div", { class: "stack" }, ed.el, btn));
  }
  function capsLine(u) {
    if (u.username === "admin") return "صاحب التطبيق";
    if (u.isOwner) return "مدير السيفتي للمشروع · كل المزايا";
    const caps = ACC.capsOf(u).map((k) => (ACC.CAPS.find((c) => c.key === k) || {}).ar).filter(Boolean);
    return caps.length ? "المزايا: " + caps.join("، ") : "المزايا الأساسية (محاضرات وكشف وأوامر)";
  }

  async function adminOfficers(body) {
    const me = S.currentUser();
    const list = h("div", { class: "card" }, h("div", { class: "muted" }, "بيحمّل..."));
    const name = h("input", { class: "input", placeholder: "الاسم", required: true });
    const username = h("input", { class: "input", placeholder: "اسم مستخدم بالإنجليزي (مثال: mohamed)", required: true, dir: "ltr", autocapitalize: "none", pattern: "[a-zA-Z0-9._\\-]{3,30}" });
    const password = h("input", { class: "input", placeholder: "باسورد (6 على الأقل)", required: true, dir: "ltr", minlength: 6 });
    const newAcc = accessEditor({}, me);
    const btn = h("button", { class: "btn primary", type: "submit" }, "إضافة");
    const form = h("form", { class: "stack", onsubmit: async (e) => {
      e.preventDefault();
      const v = newAcc.value(); if (!v.position) { toast("اختار المنصب", "err"); return; }
      busy(btn, true);
      try {
        await S.createUser(Object.assign({ username: username.value, password: password.value, name: name.value.trim() }, v));
        toast("اتعمل الحساب. ابعتله اسم المستخدم والباسورد", "ok");
        form.reset(); draw();
      } catch (err) { toast(errMsg(err), "err"); }
      busy(btn, false);
    } }, field("الاسم", name), field("اسم المستخدم", username), field("الباسورد", password), newAcc.el, btn);
    const canManage = (u) => u.uid !== me.uid && u.username !== "admin" && (me.superAdmin || (can("manage") && !ACC.seniorOf(u)));
    async function draw() {
      try {
        const all = await S.listUsers();
        const pending = all.filter((u) => u.status === "pending").sort((a, b) => (a.ts || 0) - (b.ts || 0));
        const users = all.filter((u) => u.status !== "pending").sort((a, b) => ACC.capsOf(b).length - ACC.capsOf(a).length || (a.name || "").localeCompare(b.name || ""));
        reqs.innerHTML = "";
        if (pending.length && (can("approve") || me.superAdmin)) {
          reqs.appendChild(h("h3", null, "طلبات حسابات جديدة (" + pending.length + ")"));
          pending.forEach((u) => {
            const ed = accessEditor(u, me);
            const decide = async (ok, btn) => {
              const v = ed.value();
              if (ok && !v.position) { toast("اختار المنصب", "err"); return; }
              if (!ok && !confirm("ترفض طلب " + u.name + "؟")) return;
              busy(btn, true);
              try { await S.decideRequest(u.uid, ok, v); toast(ok ? "اتقبل " + u.name + "، يقدر يدخل دلوقتي" : "اترفض الطلب", ok ? "ok" : ""); draw(); }
              catch (e) { toast(errMsg(e), "err"); busy(btn, false); }
            };
            reqs.appendChild(h("div", { class: "req-item" },
              h("div", { class: "strong" }, u.name),
              h("div", { class: "pos-chip" }, "طالب: " + (posLabel(u) || "—")),
              h("div", { class: "muted small" }, [u.company].filter(Boolean).join(" · ")),
              h("div", { class: "muted small", dir: "ltr" }, u.username + (u.phone ? " · " + u.phone : "")),
              h("div", { class: "muted small" }, "اتبعت " + (u.ts ? fmtDate(U.todayStr(new Date(u.ts))) + " " + fmtTime(u.ts) : "")),
              ed.el,
              h("div", { class: "row wrap" },
                h("button", { class: "btn small primary", type: "button", onclick: (e) => decide(true, e.currentTarget) }, "✓ قبول"),
                h("button", { class: "btn small danger", type: "button", onclick: (e) => decide(false, e.currentTarget) }, "✕ رفض"),
                me.superAdmin ? h("button", { class: "btn small", type: "button", onclick: () => moveUserDialog(u, draw) }, "↪ نقل لمشروع تاني") : null)));
          });
        }
        reqs.hidden = !reqs.childNodes.length;
        list.innerHTML = ""; list.appendChild(h("h3", null, "الحسابات (" + users.length + ")"));
        users.forEach((u) => {
          const locked = !me.superAdmin && u.username !== "admin" && ACC.seniorOf(u) && u.uid !== me.uid;
          list.appendChild(h("div", { class: "list-item acct-item" + (u.active ? "" : " off") },
            h("div", { class: "grow" },
              h("div", { class: "strong" }, u.name,
                u.username === "admin" ? h("span", { class: "pill pill-ind", style: "margin-inline-start:6px" }, "صاحب التطبيق")
                  : u.isOwner ? h("span", { class: "pill pill-ind", style: "margin-inline-start:6px" }, "مدير السيفتي") : null),
              posLabel(u) ? h("div", { class: "pos-chip" }, posLabel(u)) : null,
              h("div", { class: "muted small" }, capsLine(u)),
              h("div", { class: "muted small", dir: "ltr" }, u.username + (u.phone ? " · " + u.phone : "")),
              u.status === "rejected" ? h("div", { class: "hint err" }, "طلب مرفوض") : null),
            u.uid === me.uid ? h("span", { class: "muted small" }, "أنت")
              : locked ? (ACC.seniorOf(me) ? h("div", { class: "row wrap" },
                h("span", { class: "muted small" }, "🔒"),
                u.active ? h("button", { class: "btn small", type: "button", onclick: () => askStaff(u, "stop") }, "اطلب إيقافه") : null,
                h("button", { class: "btn small danger", type: "button", onclick: () => askStaff(u, "delete") }, "اطلب حذفه")) : h("span", { class: "muted small" }, "🔒"))
              : !canManage(u) ? h("span", { class: "muted small" }, "🔒")
              : h("div", { class: "row wrap" },
                !u.isOwner ? h("button", { class: "btn small primary", type: "button", onclick: () => accessDialog(u, draw) }, "المنصب والمزايا") : null,
                me.superAdmin && !u.isOwner && u.active ? h("button", { class: "btn small", type: "button", onclick: async () => {
                  if (!confirm("تخلي " + u.name + " مدير السيفتي للمشروع ده؟ المدير الحالي هيفضل بمزايا كاملة من غير حذف.")) return;
                  try { await S.setProjectManager(u.uid); toast(u.name + " بقى مدير السيفتي ✓", "ok"); draw(); } catch (e) { toast(errMsg(e), "err"); }
                } }, "اجعله المدير") : null,
                h("button", { class: "btn small", type: "button", onclick: () => resetPasswordDialog(u, draw) }, "باسورد جديد"),
                me.superAdmin ? h("button", { class: "btn small", type: "button", onclick: () => moveUserDialog(u, draw) }, "↪ نقل لمشروع") : null,
                h("button", { class: "btn small", type: "button", onclick: async () => {
                  try { await S.setUserActive(u.uid, !u.active); draw(); } catch (e) { toast(errMsg(e), "err"); }
                } }, u.active ? "إيقاف" : "تفعيل"),
                me.owner ? h("button", { class: "btn small danger", type: "button", onclick: async () => {
                  if (!confirm("متأكد إنك عايز تمسح حساب " + u.name + " (" + u.username + ")؟\nمش هيقدر يدخل التطبيق تاني. سجل المحاضرات اللي عملها هيفضل موجود.")) return;
                  try { await S.deleteUser(u.uid); toast("اتمسح الحساب", "ok"); draw(); } catch (e) { toast(errMsg(e), "err"); }
                } }, "حذف") : null)));
        });
      } catch (e) { list.innerHTML = ""; list.appendChild(h("div", { class: "hint err" }, errMsg(e))); }
    }
    const reqs = h("div", { class: "card req-card", hidden: true });
    body.append(reqs, list, can("manage") || me.superAdmin ? h("details", { class: "card" }, h("summary", null, "إضافة حساب بنفسك"), h("div", { style: "margin-top:12px" }, form)) : "");
    draw();
  }

  async function askStaff(u, action) {
    const what = action === "delete" ? "حذف" : "إيقاف";
    if (!confirm("الماستر محدش يقدر يشيله غير صاحب التطبيق.\nتبعتله طلب " + what + " " + u.name + "؟")) return;
    try { await S.requestStaffChange(u.uid, action); toast("الطلب اتبعت لصاحب التطبيق ✓", "ok"); } catch (e) { toast(errMsg(e), "err"); }
  }

  /** app owner: move an account (or a wrong new-project request) to an existing project */
  function moveUserDialog(u, done) {
    const sel = h("select", { class: "input" }, h("option", { value: "" }, "بيحمّل المشاريع..."));
    const role = h("select", { class: "input" }, h("option", { value: "officer" }, "أوفيسر"), h("option", { value: "master" }, "ماستر"), h("option", { value: "owner" }, "مدير السيفتي"));
    if (u.role === "master" || u.isOwner) role.value = "master";
    const btn = h("button", { class: "btn primary big", type: "button" }, "انقله ✓");
    S.listPublicProjects().then((ps) => {
      sel.innerHTML = "";
      sel.appendChild(h("option", { value: "" }, "اختار المشروع"));
      ps.filter((p) => p.pid !== u.projectId).forEach((p) => sel.appendChild(h("option", { value: p.pid }, p.name)));
    }).catch((e) => toast(errMsg(e), "err"));
    btn.addEventListener("click", async () => {
      if (!sel.value) { toast("اختار المشروع", "err"); return; }
      busy(btn, true, "بينقل...");
      try { await S.moveUser(u.uid, sel.value, role.value); closeModal(); toast(u.name + " اتنقل لـ " + sel.selectedOptions[0].textContent + " ✓", "ok"); done && done(); }
      catch (e) { toast(errMsg(e), "err"); busy(btn, false); }
    });
    openModal("نقل " + u.name + " لمشروع تاني", h("div", { class: "stack" },
      field("المشروع", sel), field("صلاحيته هناك", role),
      h("p", { class: "muted small" }, "الحساب هيتقبل في المشروع الجديد على طول. ولو كان طالب مشروع جديد بالغلط، الطلب ده بيتلغي لوحده."), btn));
  }

  function resetPasswordDialog(u, done) {
    const pass = h("input", { class: "input", dir: "ltr", minlength: 6, required: true, placeholder: "الباسورد الجديد (6 على الأقل)", autocomplete: "new-password" });
    const btn = h("button", { class: "btn primary", type: "submit" }, "حفظ الباسورد الجديد");
    openModal("باسورد جديد لـ " + u.name, h("form", { class: "stack", onsubmit: async (e) => {
      e.preventDefault(); busy(btn, true);
      try {
        await S.resetPassword(u.uid, pass.value);
        closeModal();
        toast("اتغير. ابعت للأوفيسر: اسم المستخدم " + u.username + " والباسورد الجديد", "ok");
        done && done();
      } catch (err) { toast(errMsg(err), "err"); busy(btn, false); }
    } },
      h("p", null, "اسم المستخدم هيفضل زي ما هو: ", h("b", { dir: "ltr" }, u.username)),
      field("الباسورد الجديد", pass), btn));
    setTimeout(() => pass.focus(), 50);
  }

  /* ---------- import workers from Excel ---------- */
  const IMPORT_FIELDS = [
    ["nid", "الرقم القومي *", /رقم.?قومي|القومي|الرقم|national|nid|^id$|هوي|بطاق/i],
    ["name", "الاسم *", /اسم|name/i],
    ["job", "الوظيفة", /وظيف|مهن|job|title|position/i],
    ["company", "الشركة / المقاول", /شرك|مقاول|company|contractor/i],
    ["phone", "التليفون", /تليفون|هاتف|موبايل|جوال|phone|mobile/i],
    ["date", "تاريخ الاندكشن", /تاريخ|date/i]
  ];
  function excelDate(v) {
    if (v == null || v === "") return "";
    if (v instanceof Date && !isNaN(v)) return U.todayStr(v);
    if (typeof v === "number" && v > 20000 && v < 80000) { const d = new Date(Math.round((v - 25569) * 86400000)); return U.todayStr(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); }
    const t = toWesternDigits(String(v)).trim();
    let m = t.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
    if (m) return m[1] + "-" + pad(+m[2]) + "-" + pad(+m[3]);
    m = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
    if (m) { const y = m[3].length === 2 ? 2000 + +m[3] : +m[3]; return y + "-" + pad(+m[2]) + "-" + pad(+m[1]); }
    return "";
  }
  function adminImport(body) {
    const file = h("input", { type: "file", accept: ".xlsx,.xls,.csv", hidden: true });
    const pick = h("button", { class: "btn primary big", type: "button", onclick: () => file.click() }, "اختار شيت الإكسل");
    const tpl = h("button", { class: "btn small", type: "button", onclick: () => exportXlsx("workers-template.xlsx", [["العمال", [
      { "الرقم القومي": "", "الاسم": "", "الوظيفة": "", "الشركة": "", "التليفون": "", "تاريخ الاندكشن": "" }]]]) }, "نزّل نموذج شيت فاضي");
    const out = h("div");
    body.append(h("div", { class: "card stack" },
      h("h3", null, "استيراد عمال أخدوا الاندكشن"),
      h("p", { class: "muted small" }, "ارفع شيت إكسل فيه الرقم القومي والاسم (والوظيفة والشركة لو موجودين). التطبيق هيتعرف على الأعمدة لوحده، وهيوريك معاينة قبل ما يحفظ. العمال المتسجلين قبل كده هيتسابوا زي ما هما."),
      pick, file, h("div", null, tpl)), out);

    file.addEventListener("change", async () => {
      const f = file.files && file.files[0]; file.value = "";
      if (!f) return;
      busy(pick, true, "بيقرا الشيت...");
      out.innerHTML = "";
      try {
        await loadScript(LIBS.xlsx);
        const wb = XLSX.read(await f.arrayBuffer(), { type: "array", cellDates: true });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: "" }).filter((r) => r.some((c) => String(c).trim() !== ""));
        if (rows.length < 2) throw new Error("الشيت فاضي أو مفيهوش غير العناوين");
        // header row: first row that has a name/id-looking header
        let hi = rows.findIndex((r) => r.some((c) => IMPORT_FIELDS[0][2].test(String(c))) && r.some((c) => IMPORT_FIELDS[1][2].test(String(c))));
        if (hi < 0) hi = 0;
        importPreview(out, f.name, rows[hi].map((c) => String(c).trim()), rows.slice(hi + 1));
      } catch (e) { toast(errMsg(e), "err"); }
      busy(pick, false);
    });
  }
  function importPreview(out, fname, headers, rows) {
    // auto-map columns
    const map = {};
    const used = new Set();
    IMPORT_FIELDS.forEach(([k, , re]) => {
      const i = headers.findIndex((hd, idx) => !used.has(idx) && re.test(hd));
      if (i >= 0) { map[k] = i; used.add(i); }
    });
    if (map.nid == null) {
      // guess: column whose values look like 14-digit IDs
      const i = headers.findIndex((_, idx) => rows.slice(0, 20).filter((r) => /^[23]\d{13}$/.test(toWesternDigits(String(r[idx])).replace(/\D/g, ""))).length >= 3);
      if (i >= 0) map.nid = i;
    }
    const selects = {};
    const mapRow = h("div", { class: "import-map" }, IMPORT_FIELDS.map(([k, label]) => {
      const sel = h("select", { class: "input" }, h("option", { value: "" }, "—"), headers.map((hd, i) => h("option", { value: String(i) }, hd || "عمود " + (i + 1))));
      sel.value = map[k] != null ? String(map[k]) : "";
      sel.addEventListener("change", analyze);
      selects[k] = sel;
      return field(label, sel);
    }));
    const defDate = h("input", { class: "input", type: "date", value: today() });
    defDate.addEventListener("change", analyze);
    const summary = h("div");
    const preview = h("div", { class: "list" });
    const go = h("button", { class: "btn primary big", type: "button", disabled: true }, "حفظ");
    out.innerHTML = "";
    out.append(h("div", { class: "card stack" },
      h("h3", null, "الملف: " + fname + " (" + rows.length + " صف)"),
      h("p", { class: "muted small" }, "اتأكد إن كل خانة مربوطة بالعمود الصح:"),
      mapRow,
      field("تاريخ الاندكشن للصفوف اللي مفيهاش تاريخ", defDate),
      summary, preview, go));

    let valid = [];
    async function analyze() {
      const col = (k) => (selects[k].value === "" ? null : +selects[k].value);
      const ci = Object.fromEntries(IMPORT_FIELDS.map(([k]) => [k, col(k)]));
      valid = []; const bad = []; const seen = new Set(); let dup = 0;
      rows.forEach((r, i) => {
        const raw = ci.nid == null ? "" : String(r[ci.nid]);
        const nid = toWesternDigits(raw).replace(/\D/g, "");
        const name = ci.name == null ? "" : String(r[ci.name]).trim().replace(/\s+/g, " ");
        if (!nid && !name) return;
        if (!/^\d{14}$/.test(nid) || !parseNid(nid)) { bad.push({ row: i + 2, why: "رقم قومي غلط: " + (raw || "فاضي"), name }); return; }
        if (!name) { bad.push({ row: i + 2, why: "مفيش اسم", name: nid }); return; }
        if (seen.has(nid)) { dup++; return; }
        seen.add(nid);
        const p = parseNid(nid);
        const get = (k) => (ci[k] == null ? "" : String(r[ci[k]]).trim());
        valid.push({
          date: (ci.date != null && excelDate(r[ci.date])) || defDate.value,
          worker: { nid, name, job: get("job"), company: get("company"), phone: toWesternDigits(get("phone")), address: "", photo: "", hasFace: false,
            birthDate: p.birth, gender: p.gender, governorate: p.gov }
        });
      });
      summary.innerHTML = ""; preview.innerHTML = "";
      summary.appendChild(h("div", { class: "muted" }, "بيتأكد مين متسجل قبل كده..."));
      let existing = new Set();
      try { existing = await S.existingIds(valid.map((v) => v.worker.nid)); } catch (e) { toast(errMsg(e), "err"); }
      const fresh = valid.filter((v) => !existing.has(v.worker.nid));
      summary.innerHTML = "";
      summary.append(h("div", { class: "stats" },
        stat(fresh.length, "هيتضافوا"), stat(existing.size, "متسجلين قبل كده"), stat(bad.length, "فيهم غلط"), stat(dup, "متكررين في الشيت")));
      if (bad.length) summary.appendChild(h("details", { class: "card" }, h("summary", null, "الصفوف اللي فيها غلط (" + bad.length + ")"),
        h("div", { class: "list" }, bad.slice(0, 200).map((b) => h("div", { class: "small" }, "صف " + b.row + ": " + b.why + (b.name ? " — " + b.name : ""))))));
      fresh.slice(0, 8).forEach((v) => preview.appendChild(h("div", { class: "list-item" },
        h("div", { class: "grow" }, h("div", { class: "strong" }, v.worker.name), h("div", { class: "muted small" }, [v.worker.nid, v.worker.job, v.worker.company, "اندكشن " + fmtDate(v.date)].filter(Boolean).join(" · "))))));
      if (fresh.length > 8) preview.appendChild(h("div", { class: "muted small center" }, "و " + (fresh.length - 8) + " كمان..."));
      valid = fresh;
      go.disabled = !fresh.length;
      go.textContent = fresh.length ? "حفظ " + fresh.length + " عامل" : "مفيش حد جديد يتحفظ";
    }
    go.addEventListener("click", async () => {
      if (!valid.length) return;
      if (!confirm("هيتسجل " + valid.length + " عامل على إنهم أخدوا الاندكشن. تكمل؟")) return;
      busy(go, true, "بيحفظ...");
      try {
        const n = await S.importWorkers(valid, (k) => (go.textContent = "بيحفظ... " + k + " / " + valid.length));
        facesCache = null; companiesCache = null;
        toast("اتحفظ " + n + " عامل ✓", "ok");
        out.innerHTML = "";
        out.appendChild(h("div", { class: "card center stack" }, h("h2", null, "✓ اتحفظ " + n + " عامل"),
          h("a", { class: "btn primary", href: "#/admin/workers" }, "شوف العمال"),
          h("p", { class: "muted small" }, "تقدر تطبعلهم كروت QR من تاب العمال ← طباعة كروت.")));
      } catch (e) { toast(errMsg(e), "err"); busy(go, false); }
    });
    analyze();
  }

  async function adminWorkers(body) {
    const box = h("div", { class: "card" }, h("div", { class: "muted" }, "بيحمّل كل العمال..."));
    body.appendChild(box);
    let workers = [], todayAtt = [];
    try { [workers, todayAtt] = await Promise.all([S.listAllWorkers(), S.listAttendanceRange(today(), today())]); }
    catch (e) { box.innerHTML = ""; box.appendChild(h("div", { class: "hint err" }, errMsg(e))); return; }
    companiesCache = Array.from(new Set(workers.map((w) => w.company).filter(Boolean)));
    const talkedToday = new Set(todayAtt.filter((a) => a.type === "daily").map((a) => a.nid));
    const q = h("input", { class: "input", placeholder: "دوّر بالاسم أو الرقم أو الشركة" });
    const onlyMissing = h("input", { type: "checkbox" });
    const company = h("select", { class: "input" }, h("option", { value: "" }, "كل الشركات"), companiesCache.map((c) => h("option", { value: c }, c)));
    const table = h("div", { class: "list" });
    const countEl = h("div", { class: "muted small" });
    let filtered = [];
    let selecting = false;
    const selected = new Set();

    const selCount = h("span", { class: "strong" });
    const selBar = h("div", { class: "sel-bar", hidden: true },
      h("div", { class: "row between" }, selCount,
        h("button", { class: "btn small", type: "button", onclick: () => setSelecting(false) }, "إلغاء")),
      h("div", { class: "action-grid" },
        h("button", { class: "btn small", type: "button", onclick: () => {
          const all = filtered.length && filtered.every((w) => selected.has(w.nid));
          filtered.forEach((w) => (all ? selected.delete(w.nid) : selected.add(w.nid)));
          draw();
        } }, "تحديد الكل / إلغاء"),
        h("button", { class: "btn small", type: "button", onclick: () => {
          const list = workers.filter((w) => selected.has(w.nid));
          if (!list.length) { toast("محددتش حد", "err"); return; }
          printCards(list);
        } }, icon("print"), "طباعة كروت"),
        h("button", { class: "btn small danger span2", type: "button", onclick: async (e) => {
          const list = workers.filter((w) => selected.has(w.nid));
          if (!list.length) { toast("محددتش حد", "err"); return; }
          if (!confirm("هتمسح " + list.length + " عامل من التطبيق. سجل المحاضرات القديم هيفضل موجود. متأكد؟")) return;
          const btn = e.currentTarget; busy(btn, true, "بيمسح...");
          try {
            await S.deleteWorkers(list.map((w) => w.nid));
            const gone = new Set(list.map((w) => w.nid));
            workers = workers.filter((w) => !gone.has(w.nid));
            facesCache = null; toast("اتمسح " + list.length + " عامل", "ok");
            setSelecting(false);
          } catch (err) { toast(errMsg(err), "err"); }
          busy(btn, false);
        } }, "🗑 حذف المحددين")));

    function setSelecting(on) {
      selecting = on; selected.clear();
      selBar.hidden = !on; tools.hidden = on;
      draw();
    }

    function draw() {
      const qq = U.normalizeArabic(q.value);
      filtered = workers.filter((w) =>
        (!qq || (w.nameNorm || "").includes(qq) || w.nid.includes(qq) || U.normalizeArabic(w.company).includes(qq)) &&
        (!company.value || w.company === company.value) &&
        (!onlyMissing.checked || !talkedToday.has(w.nid)));
      countEl.textContent = filtered.length + " من " + workers.length + " عامل · " + talkedToday.size + " أخدوا محاضرة النهارده";
      selCount.textContent = "محدد: " + selected.size;
      table.innerHTML = "";
      filtered.slice(0, 300).forEach((w) => {
        const on = selected.has(w.nid);
        table.appendChild(h("button", { type: "button", class: "list-item" + (on ? " selected" : ""), onclick: () => {
          if (!selecting) { openModal(w.name, workerPanel(w, { onChanged: () => {} })); return; }
          if (selected.has(w.nid)) selected.delete(w.nid); else selected.add(w.nid);
          draw();
        } },
          selecting ? h("span", { class: "tick" + (on ? " on" : "") }, on ? "✓" : "") : avatar(w, 40),
          h("div", { class: "grow" }, h("div", { class: "strong" }, w.name),
            h("div", { class: "muted small" }, displayId(w.nid)),
            h("div", { class: "muted small" }, [w.company, w.inductionDate ? "اندكشن " + fmtDate(w.inductionDate) : "بدون اندكشن"].filter(Boolean).join(" · "))),
          h("span", { class: "dot " + (talkedToday.has(w.nid) ? "ok" : "bad"), title: talkedToday.has(w.nid) ? "أخد محاضرة النهارده" : "ماخدش محاضرة النهارده" })
        ));
      });
      if (filtered.length > 300) table.appendChild(h("div", { class: "muted small center" }, "بيعرض أول 300، استخدم البحث"));
    }
    [q, company].forEach((el) => el.addEventListener("input", draw));
    onlyMissing.addEventListener("change", draw);

    const tools = h("div", { class: "action-grid" },
      h("a", { class: "btn small primary", href: "#/admin/import" }, "⬆ استيراد من إكسل"),
      h("button", { class: "btn small", type: "button", onclick: () => exportXlsx("workers-" + today() + ".xlsx", [["العمال", filtered.map((w) => ({
        "الاسم": w.name, "رقم الهوية": w.nid, "الشركة": w.company || "", "الوظيفة": w.job || "", "التليفون": w.phone || "",
        "العنوان": w.address || "", "تاريخ الميلاد": w.birthDate || "", "النوع": w.gender || "", "المحافظة": w.governorate || "",
        "تاريخ الاندكشن": w.inductionDate || "", "محاضرة النهارده": talkedToday.has(w.nid) ? "نعم" : "لا", "الكود": w.code
      }))]]) }, "⬇ تنزيل إكسل"),
      h("button", { class: "btn small", type: "button", onclick: () => {
        if (!filtered.length) return;
        if (filtered.length > 60 && !confirm("هتطبع " + filtered.length + " كارت. تكمل؟")) return;
        printCards(filtered);
      } }, icon("print"), "طباعة الكل"),
      h("button", { class: "btn small", type: "button", onclick: () => setSelecting(true) }, "☑ تحديد"));

    box.innerHTML = "";
    box.append(
      h("div", { class: "stack" }, q, company, h("label", { class: "check small" }, onlyMissing, "اللي ماخدوش محاضرة النهارده بس"), countEl, tools),
      selBar);
    body.appendChild(h("div", { class: "card" }, table));
    draw();
  }

  /* ================= الأوامر الإدارية ================= */
  let orders = [], ordersUnsub = null, ordersReady = false, ordersUid = null;
  const seenKey = () => "hse_orders_seen:" + (S.currentUser() || {}).uid + ":" + (S.currentUser() || {}).projectId;
  const ackKey = () => "hse_orders_ack:" + (S.currentUser() || {}).uid + ":" + (S.currentUser() || {}).projectId;
  function getSeen() { try { return +localStorage.getItem(seenKey()) || 0; } catch (e) { return 0; } }
  function setSeen(ts) { try { if (ts > getSeen()) localStorage.setItem(seenKey(), String(ts)); } catch (e) {} updateBell(); }
  function getAcked() { try { return new Set(JSON.parse(localStorage.getItem(ackKey()) || "[]")); } catch (e) { return new Set(); } }
  function markAcked(id) { const s = getAcked(); s.add(id); try { localStorage.setItem(ackKey(), JSON.stringify(Array.from(s).slice(-200))); } catch (e) {} }
  // every open copy of the app gets its own id, so an order rings everywhere except the screen it was sent from
  const INSTANCE = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now());
  const fromThisDevice = (o) => o.sender === INSTANCE;
  const unread = () => { const seen = getSeen(); return orders.filter((o) => o.ts > seen && !fromThisDevice(o)); };
  function updateBell() {
    const n = unread().length, el = $("#bellN");
    if (!el) return;
    el.hidden = !n; el.textContent = n > 9 ? "9+" : String(n);
    $("#bellBtn").classList.toggle("ring", n > 0);
  }

  function startOrders() {
    const me = S.currentUser();
    if (!me || !me.projectId || ordersUid === me.uid + ":" + me.projectId) return;
    stopOrders();
    ordersUid = me.uid + ":" + me.projectId; ordersReady = false;
    ordersUnsub = S.watchAnnouncements((list) => {
      const before = new Set(orders.map((o) => o.id));
      orders = list;
      const fresh = ordersReady ? list.filter((o) => !before.has(o.id)) : unread();
      const incoming = fresh.filter((o) => !fromThisDevice(o) && o.ts > getSeen());
      ordersReady = true;
      updateBell();
      if (incoming.length) alertOrder(incoming[0], incoming.length);
      if ((location.hash || "").startsWith("#/orders")) drawOrdersList();
    });
  }
  async function recheckOrders() {
    if (!ordersUid || !S.fetchAnnouncements) return;
    try {
      const list = await S.fetchAnnouncements();
      const known = new Set(orders.map((o) => o.id));
      const incoming = list.filter((o) => !known.has(o.id) && !fromThisDevice(o) && o.ts > getSeen());
      orders = list; updateBell();
      if (incoming.length) alertOrder(incoming[0], incoming.length);
      if ((location.hash || "").startsWith("#/orders")) drawOrdersList();
    } catch (e) {}
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) recheckOrders(); });
  window.addEventListener("focus", recheckOrders);
  window.addEventListener("online", recheckOrders);
  function stopOrders() { if (ordersUnsub) { try { ordersUnsub(); } catch (e) {} } ordersUnsub = null; orders = []; ordersUid = null; updateBell(); }

  /* sound: urgent = alarm, normal = chime */
  let audioCtx = null;
  function actx() { try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); if (audioCtx.state === "suspended") audioCtx.resume(); } catch (e) {} return audioCtx; }
  document.addEventListener("pointerdown", () => actx(), { once: true, capture: true });
  function tone(ctx, f, t0, dur, type = "sine", vol = 0.25) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(ctx.destination); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function playOrderSound(urgent) {
    const ctx = actx(); if (!ctx) return 0;
    const t = ctx.currentTime + 0.05;
    if (urgent) { for (let i = 0; i < 6; i++) { tone(ctx, 960, t + i * 0.5, 0.24, "square", 0.18); tone(ctx, 720, t + i * 0.5 + 0.25, 0.24, "square", 0.18); } return 3100; }
    [784, 988, 1175, 1568].forEach((f, i) => tone(ctx, f, t + i * 0.16, 0.5, "sine", 0.3));
    return 1000;
  }
  /* ---- voice: the phone's own Arabic voices; prefer a male one, or the one the user picked ---- */
  const VOICE_KEY = "hse_voice", DEEP_KEY = "hse_voice_deep";
  const MALE_HINT = /maged|majed|tarik|naayf|hamed|hamza|male|ard|arz|ar-xa-x-ard|ar-xa-x-arz/i;
  const FEMALE_HINT = /female|laila|mariam|zariyah|salma|hoda|arc|are/i;
  function arabicVoices() {
    try { return speechSynthesis.getVoices().filter((v) => /^ar/i.test(v.lang)); } catch (e) { return []; }
  }
  function pickVoice() {
    const all = arabicVoices();
    let saved = ""; try { saved = localStorage.getItem(VOICE_KEY) || ""; } catch (e) {}
    return all.find((v) => v.voiceURI === saved) || all.find((v) => MALE_HINT.test(v.name + " " + v.voiceURI) && !FEMALE_HINT.test(v.name)) || all[0] || null;
  }
  function speakText(text) {
    if (!("speechSynthesis" in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const v = pickVoice();
    try { if (v) u.voice = v; } catch (e) {}
    u.lang = (v && v.lang) || "ar-EG";
    let deep = false; try { deep = localStorage.getItem(DEEP_KEY) === "1"; } catch (e) {}
    u.rate = 0.92; u.pitch = deep ? 0.7 : 1;
    speechSynthesis.speak(u);
  }
  try { speechSynthesis.getVoices(); speechSynthesis.onvoiceschanged = () => {}; } catch (e) {}
  function speakOrder(text) {
    try { speakText("أمر إداري. " + text); } catch (e) {}
  }
  function voiceCard() {
    if (!("speechSynthesis" in window)) return null;
    const list = h("div", { class: "list" });
    const deep = h("input", { type: "checkbox" });
    try { deep.checked = localStorage.getItem(DEEP_KEY) === "1"; } catch (e) {}
    deep.addEventListener("change", () => { try { localStorage.setItem(DEEP_KEY, deep.checked ? "1" : "0"); } catch (e) {} speakText("ده صوت الأوامر الإدارية"); });
    function draw() {
      const vs = arabicVoices(), cur = pickVoice();
      list.innerHTML = "";
      if (!vs.length) { list.appendChild(h("div", { class: "muted small" }, "مفيش أصوات عربي على الموبايل ده. نزّل «Speech Services by Google» من Google Play وفعّل اللغة العربية فيه.")); return; }
      vs.forEach((v, i) => list.appendChild(h("div", { class: "list-item" + (cur && cur.voiceURI === v.voiceURI ? " selected" : "") },
        h("div", { class: "grow" }, h("div", { class: "strong" }, "صوت " + (i + 1) + (MALE_HINT.test(v.name + " " + v.voiceURI) ? " · راجل" : FEMALE_HINT.test(v.name + " " + v.voiceURI) ? " · ست" : "")),
          h("div", { class: "muted small", dir: "ltr" }, v.name)),
        h("button", { class: "btn small", type: "button", onclick: () => {
          try { localStorage.setItem(VOICE_KEY, v.voiceURI); } catch (e) {}
          speakText("ده صوت الأوامر الإدارية. النهارده عايزين نشد حيلنا شوية"); draw();
        } }, "▶ جرّب واختار"))));
    }
    draw();
    try { speechSynthesis.addEventListener("voiceschanged", draw); } catch (e) {}
    return h("details", { class: "card" }, h("summary", null, "🔊 إعدادات صوت قراية الأوامر"),
      h("div", { class: "stack", style: "margin-top:12px" },
        h("p", { class: "muted small" }, "الصوت جاي من الموبايل نفسه. دوس «جرّب واختار» على كل صوت واختار اللي يعجبك، والتطبيق هيفتكره."),
        list,
        h("label", { class: "check" }, deep, "صوت أتقل (أعمق)")));
  }
  async function systemNotify(o) {
    try {
      if (!("Notification" in window) || Notification.permission !== "granted") return;
      const reg = await navigator.serviceWorker.ready;
      await reg.showNotification(o.urgent ? "🚨 أمر إداري عاجل" : "📢 أمر إداري", {
        body: o.text + "\n— " + o.createdByName, tag: "order-" + o.id, renotify: true, requireInteraction: !!o.urgent,
        icon: "icon-192.png", badge: "icon-192.png", vibrate: o.urgent ? [400, 150, 400, 150, 400] : [200, 100, 200], data: { url: "./#/orders" }
      });
    } catch (e) {}
  }

  let tourActive = false, heldOrder = null;
  function alertOrder(o, count) {
    if (tourActive) { heldOrder = [o, count]; return; }
    const wait = playOrderSound(o.urgent);
    try { if (navigator.vibrate) navigator.vibrate(o.urgent ? [500, 200, 500, 200, 500] : [200, 100, 200]); } catch (e) {}
    if (o.speak) setTimeout(() => speakOrder(o.text), wait);
    if (document.hidden) systemNotify(o);
    const done = async () => {
      try { await S.ackAnnouncement(o.id); markAcked(o.id); } catch (e) {}
      setSeen(Math.max(...orders.map((x) => x.ts), o.ts));
      try { speechSynthesis.cancel(); } catch (e) {}
      closeModal();
      if ((location.hash || "").startsWith("#/orders")) drawOrdersList();
    };
    openModal(o.urgent ? "🚨 أمر إداري عاجل" : "📢 أمر إداري", h("div", { class: "stack order-alert" + (o.urgent ? " urgent" : "") },
      h("div", { class: "order-text" }, o.text),
      h("div", { class: "muted small" }, "من: " + o.createdByName + " · " + fmtDate(U.todayStr(new Date(o.ts))) + " " + fmtTime(o.ts)),
      count > 1 ? h("a", { class: "muted small link", href: "#/orders" }, "وفيه " + (count - 1) + " أمر تاني، شوف الكل") : null,
      h("div", { class: "row wrap" },
        h("button", { class: "btn primary big", type: "button", onclick: done }, "✓ تم الاستلام"),
        o.speak ? h("button", { class: "btn", type: "button", onclick: () => speakOrder(o.text) }, "🔊 اسمعه تاني") : null)));
  }

  let ordersListEl = null;
  function drawOrdersList() {
    if (!ordersListEl) return;
    const me = S.currentUser(), acked = getAcked(), seen = getSeen();
    ordersListEl.innerHTML = "";
    if (!orders.length) { ordersListEl.appendChild(h("div", { class: "empty" }, "مفيش أوامر لسه")); return; }
    orders.forEach((o) => {
      const mine = o.createdBy === me.uid;
      const isNew = !fromThisDevice(o) && o.ts > seen;
      ordersListEl.appendChild(h("div", { class: "order-item" + (o.urgent ? " urgent" : "") + (isNew ? " new" : "") },
        h("div", { class: "row between" },
          h("span", { class: "pill " + (o.urgent ? "pill-urgent" : "pill-daily") }, o.urgent ? "عاجل" : "أمر إداري"),
          h("span", { class: "muted small" }, fmtDate(U.todayStr(new Date(o.ts))) + " " + fmtTime(o.ts))),
        h("div", { class: "order-text" }, o.text),
        h("div", { class: "muted small" }, "من: " + o.createdByName),
        h("div", { class: "row wrap" },
          !mine ? (acked.has(o.id) ? h("span", { class: "hint ok" }, "✓ استلمته")
            : h("button", { class: "btn small primary", type: "button", onclick: async (e) => {
                busy(e.currentTarget, true);
                try { await S.ackAnnouncement(o.id); markAcked(o.id); toast("✓ تم الاستلام", "ok"); } catch (err) { toast(errMsg(err), "err"); }
                drawOrdersList();
              } }, "✓ تم الاستلام")) : null,
          h("button", { class: "btn small", type: "button", onclick: () => speakOrder(o.text) }, "🔊"),
          can("orders") ? h("button", { class: "btn small", type: "button", onclick: () => showAcks(o) }, "مين استلم؟") : null,
          can("orders") ? h("button", { class: "btn small danger", type: "button", onclick: async () => {
            if (!confirm("تمسح الأمر ده؟")) return;
            try { await S.deleteAnnouncement(o.id); toast("اتمسح", "ok"); } catch (err) { toast(errMsg(err), "err"); }
          } }, "حذف") : null)));
    });
  }
  async function showAcks(o) {
    const body = h("div", { class: "stack" }, h("div", { class: "muted" }, "بيحمّل..."));
    openModal("مين استلم الأمر", body);
    try {
      const [acks, users] = await Promise.all([S.listAcks(o.id), S.listUsers()]);
      const got = new Set(acks.map((a) => a.username));
      const active = users.filter((u) => u.active && u.uid !== o.createdBy && u.username !== (users.find((x) => x.uid === o.createdBy) || {}).username);
      const missing = active.filter((u) => !got.has(u.username));
      body.innerHTML = "";
      body.append(
        h("div", { class: "stats" }, stat(acks.length, "استلموا"), stat(missing.length, "لسه")),
        h("h3", null, "✓ استلموا"),
        acks.length ? h("div", { class: "list" }, acks.map((a) => h("div", { class: "list-item" }, h("div", { class: "grow" }, a.name), h("span", { class: "muted small" }, fmtTime(a.ts) + " " + fmtDate(U.todayStr(new Date(a.ts))))))) : h("div", { class: "empty" }, "لسه محدش"),
        h("h3", null, "⏳ لسه ماستلموش"),
        missing.length ? h("div", { class: "list" }, missing.map((u) => h("div", { class: "list-item" }, h("div", { class: "grow" }, u.name), u.phone ? h("a", { class: "btn small", href: "tel:" + u.phone }, "📞") : null))) : h("div", { class: "empty" }, "الكل استلم ✓"));
    } catch (e) { body.innerHTML = ""; body.appendChild(h("div", { class: "hint err" }, errMsg(e))); }
  }

  /* push to phones even when the app is closed, through the free ntfy app.
     The notification carries no order text: the order stays inside the app. */
  // every project has its own private alert channel
  const ntfyCfg = () => {
    if (S.mode === "guest") return null;
    const p = proj(), server = (CFG.notify && CFG.notify.server) || "https://ntfy.sh";
    if (p && p.notifyTopic) return { server, topic: p.notifyTopic };
    return CFG.notify && CFG.notify.topic ? CFG.notify : null;
  };
  async function pushOrder(urgent) {
    const NTFY = ntfyCfg();
    if (!NTFY) return;
    try {
      await fetch(NTFY.server.replace(/\/$/, "") + "/", {
        method: "POST",
        body: JSON.stringify({
          topic: NTFY.topic,
          title: urgent ? "🚨 أمر إداري عاجل" : "📢 أمر إداري جديد",
          message: "افتح التطبيق عشان تقرا الأمر وتأكد الاستلام",
          priority: 5,
          tags: [urgent ? "rotating_light" : "loudspeaker"],
          click: appUrl() + "#/orders"
        })
      });
    } catch (e) { console.warn("ntfy", e); }
  }
  function ntfyCard() {
    const NTFY = ntfyCfg();
    if (!NTFY) return null;
    const host = NTFY.server.replace(/^https?:\/\//, "").replace(/\/$/, "");
    return h("details", { class: "card ntfy-card" },
      h("summary", null, "🔔 خلّي الأوامر ترن والتطبيق مقفول (مرة واحدة بس)"),
      h("div", { class: "stack", style: "margin-top:12px" },
        h("div", null, "1) نزّل تطبيق ntfy المجاني:"),
        h("div", { class: "row wrap" },
          h("a", { class: "btn small", href: "https://play.google.com/store/apps/details?id=io.heckel.ntfy", target: "_blank", rel: "noopener" }, "أندرويد"),
          h("a", { class: "btn small", href: "https://apps.apple.com/app/ntfy/id1625396347", target: "_blank", rel: "noopener" }, "آيفون")),
        h("div", null, "2) بعد ما يتسطب، دوس هنا عشان تشترك في قناة الأوامر:"),
        h("a", { class: "btn primary", href: "ntfy://" + host + "/" + NTFY.topic }, "اشترك في قناة الأوامر"),
        h("div", { class: "muted small" }, "لو الزرار مافتحش ntfy: افتح ntfy ← دوس + ← اكتب اسم القناة ده بالظبط ← Subscribe:"),
        h("div", { class: "row" },
          h("code", { class: "topic", dir: "ltr" }, NTFY.topic),
          h("button", { class: "btn small", type: "button", onclick: async () => { try { await navigator.clipboard.writeText(NTFY.topic); toast("اتنسخ", "ok"); } catch (e) { toast(NTFY.topic); } } }, "نسخ")),
        h("div", { class: "muted small" }, "3) صوت عالي ومميز: إعدادات الموبايل ← Apps ← ntfy ← Notifications ← Max priority ← Sound ← اختار نغمة منبه عالية، وفعّل Override Do Not Disturb."),
        h("div", { class: "muted small" }, "4) عشان يفضل يرن لحد ما تفتحه: ntfy ← ⋮ ← Settings ← فعّل Keep alerting for highest priority.")));
  }

  function viewOrders() {
    const me = S.currentUser();
    const parts = [pageTitle("الأوامر الإدارية")];
    if ("Notification" in window && Notification.permission !== "granted") {
      parts.push(h("div", { class: "card stack" },
        h("div", null, "🔔 فعّل الإشعارات عشان الأوامر توصلك حتى والتطبيق في الخلفية."),
        h("button", { class: "btn primary", type: "button", onclick: async () => {
          try { const r = await Notification.requestPermission(); toast(r === "granted" ? "اتفعلت الإشعارات ✓" : "الإشعارات مقفولة من إعدادات الموبايل", r === "granted" ? "ok" : "err"); } catch (e) {}
          actx(); viewOrders();
        } }, "فعّل الإشعارات")));
    }
    if (can("orders")) {
      const text = h("textarea", { class: "input", rows: 4, required: true, placeholder: "مثال: النهارده عايزين نشد حيلنا شوية، المهام: 1) ... 2) ... 3) ..." });
      const urgent = h("input", { type: "checkbox" });
      const speak = h("input", { type: "checkbox", checked: true });
      const btn = h("button", { class: "btn primary big", type: "submit" }, "📢 ابعت الأمر للكل");
      parts.push(h("div", { class: "card" }, h("h3", null, "أمر إداري جديد"), h("form", { class: "stack", onsubmit: async (e) => {
        e.preventDefault();
        const t = text.value.trim(); if (!t) return;
        busy(btn, true, "بيبعت...");
        try { await S.addAnnouncement({ text: t, urgent: urgent.checked, speak: speak.checked, sender: INSTANCE }); pushOrder(urgent.checked); text.value = ""; urgent.checked = false; toast("اتبعت للكل ✓", "ok"); }
        catch (err) { toast(errMsg(err), "err"); }
        busy(btn, false);
      } }, text,
        h("label", { class: "check" }, urgent, "🚨 عاجل (صوت إنذار)"),
        h("label", { class: "check" }, speak, "🔊 الموبايل يقرا الرسالة بصوت عالي"),
        btn)));
    }
    parts.push(ntfyCard());
    parts.push(voiceCard());
    ordersListEl = h("div", { class: "stack" });
    parts.push(ordersListEl);
    setView(...parts);
    drawOrdersList();
    if (orders.length) setSeen(Math.max(...orders.map((o) => o.ts)));
    onLeave(() => { ordersListEl = null; });
  }

  /* ================= البيانات: تحميل كل حاجة / مسح كل حاجة ================= */
  async function downloadEverything(btn) {
    busy(btn, true, "بيجمّع البيانات...");
    try {
      const d = await S.exportAll();
      const dt = (ts) => (ts ? U.todayStr(new Date(ts)) + " " + fmtTime(ts) : "");
      await exportXlsx("HSE-all-data-" + today() + ".xlsx", [
        ["العمال", d.workers.map((w) => ({ "الاسم": w.name, "رقم الهوية": w.nid, "الشركة": w.company || "", "الوظيفة": w.job || "", "التليفون": w.phone || "",
          "العنوان": w.address || "", "تاريخ الميلاد": w.birthDate || "", "النوع": w.gender || "", "المحافظة": w.governorate || "",
          "تاريخ الاندكشن": w.inductionDate || "", "الكود": w.code || "", "اتسجل بواسطة": w.createdByName || "", "وقت التسجيل": dt(w.ts) }))],
        ["المحاضرات", d.sessions.sort((a, b) => a.ts - b.ts).map((s) => ({ "التاريخ": s.date, "الوقت": fmtTime(s.ts), "النوع": TYPE_LABEL[s.type] || s.type, "الموضوع": s.topic,
          "المكان": s.location || "", "الأوفيسر": s.officerName, "عدد الحضور": d.attendance.filter((a) => a.sessionId === (s.id || s._id)).length }))],
        ["الحضور", d.attendance.sort((a, b) => a.ts - b.ts).map((a) => ({ "التاريخ": a.date, "الوقت": fmtTime(a.ts), "النوع": TYPE_LABEL[a.type] || a.type, "الموضوع": a.topic,
          "اسم العامل": a.workerName, "رقم الهوية": a.nid, "الشركة": a.company || "", "الأوفيسر": a.officerName }))],
        ["الحسابات", d.users.filter((u) => !u.replacedBy).map((u) => ({ "الاسم": u.name, "اسم المستخدم": u.username, "المنصب": posLabel(u), "الصلاحية": capsLine(u),
          "الحالة": u.status === "pending" ? "مستني موافقة" : u.status === "rejected" ? "مرفوض" : u.active ? "شغال" : "متوقف",
          "الوظيفة": u.jobTitle || "", "الشركة": u.company || "", "التليفون": u.phone || "" }))],
        ["الأوامر", d.announcements.sort((a, b) => a.ts - b.ts).map((o) => ({ "الوقت": dt(o.ts), "الأمر": o.text, "عاجل": o.urgent ? "نعم" : "لا",
          "من": o.createdByName, "عدد اللي استلموا": (o.acks || []).length, "استلموا": (o.acks || []).map((k) => k.name).join("، ") }))]
      ]);
      toast("اتحمّل الملف ✓", "ok");
    } catch (e) { toast(errMsg(e), "err"); }
    busy(btn, false);
  }

  function adminData(body) {
    const me = S.currentUser();
    if (S.projectSize) {
      const sz = h("div", { class: "card muted small" }, "بيحسب حجم المشروع...");
      body.append(sz);
      S.projectSize().then((z) => { sz.textContent = "حجم المشروع: " + z.workers + " عامل · " + z.attendance30 + " تسجيل حضور محفوظ على الموبايل (آخر 30 يوم)"; sizeWarning(body); });
    }
    const dl = h("button", { class: "btn primary big", type: "button", onclick: (e) => downloadEverything(e.currentTarget) }, "⬇ تحميل كل البيانات (إكسل)");
    body.append(h("div", { class: "card stack" },
      h("h3", null, "نسخة من كل البيانات"),
      h("p", { class: "muted small" }, "ملف إكسل واحد فيه: العمال، المحاضرات، الحضور، الحسابات، والأوامر الإدارية ومين استلمها. احتفظ بيه كنسخة احتياطية."),
      dl));
    if (!me.owner) {
      body.append(h("div", { class: "card muted small" }, "🔒 مسح بيانات المشروع متاح لمدير السيفتي بس."));
      return;
    }
    const accounts = h("input", { type: "checkbox" });
    const phrase = "امسح الكل";
    const confirmIn = h("input", { class: "input", placeholder: "اكتب: " + phrase, autocomplete: "off" });
    const wipe = h("button", { class: "btn danger big", type: "button", disabled: true }, "🗑 مسح كل البيانات");
    confirmIn.addEventListener("input", () => (wipe.disabled = confirmIn.value.trim() !== phrase));
    wipe.addEventListener("click", async () => {
      if (!confirm("آخر تأكيد: كل البيانات هتتمسح ومش هترجع. تكمل؟")) return;
      busy(wipe, true, "بيمسح...");
      try {
        const n = await S.wipeAll({ accounts: accounts.checked }, (k) => (wipe.textContent = "بيمسح... " + k));
        facesCache = null; companiesCache = null; orders = [];
        try { Object.keys(localStorage).filter((k) => k.startsWith("hse_orders_")).forEach((k) => localStorage.removeItem(k)); } catch (e) {}
        toast("اتمسح كل حاجة. التطبيق رجع جديد ✓", "ok");
        location.hash = "#/home";
      } catch (e) { toast(errMsg(e), "err"); busy(wipe, false); }
    });
    body.append(h("div", { class: "card stack danger-zone" },
      h("h3", null, "⚠️ مسح كل بيانات المشروع (يرجع جديد)"),
      h("p", { class: "small" }, "هيتمسح: كل العمال، والمحاضرات، والحضور، والأوامر الإدارية. المسح ده مش هيرجع تاني."),
      h("p", { class: "small strong" }, "نزّل نسخة من البيانات الأول من الزرار اللي فوق."),
      h("label", { class: "check small" }, accounts, "امسح حسابات الأوفيسرز والماسترز كمان (حسابك إنت هيفضل)"),
      field("للتأكيد اكتب: " + phrase, confirmIn),
      wipe));
  }

  /* ================= شرح أول مرة ================= */
  const tourKey = () => "hse_tour_done:" + ((S.currentUser() || {}).username || "");
  function tourSteps() {
    const me = S.currentUser(), m = can("orders");
    return [
      { t: "أهلاً بيك 👋", d: "ده شرح سريع لأهم الأزرار في التطبيق. تقدر تتخطاه في أي وقت." },
      { s: 'a.tile[href="#/lookup"]', t: "كشف على عامل", d: "وجّه الكاميرا على كارت الـ QR أو البطاقة، أو اكتب الرقم القومي أو الاسم، وهيقولك العامل أخد الاندكشن ومحاضرة النهارده ولا لأ." },
      { s: 'a.tile[href="#/talk"]', t: "محاضرة اليوم", d: "ابدأ محاضرة (Toolbox Talk) وسجّل الحاضرين. الكاميرا بتفضل مفتوحة وتمسح عامل ورا التاني." },
      { s: 'a.tile[href="#/orders"]', t: "الأوامر الإدارية", d: m ? "ابعت أمر أو تعليمات لكل الناس. هيرن عندهم بصوت، وتقدر تشوف مين استلم." : "هنا الأوامر اللي بتوصلك من الإدارة. اقراها ودوس «تم الاستلام»." },
      can("induction") && { s: 'a.tile[href="#/register"]', t: "عامل جديد (اندكشن)", d: "سجّل عامل جديد بتصوير البطاقة، والتطبيق يقرا الرقم والاسم لوحده، واطبعله كارت QR." },
      can("import") && { s: 'a.tile[href="#/admin/import"]', t: "استيراد إكسل", d: "ارفع شيت فيه العمال اللي أخدوا الاندكشن قبل كده، مرة واحدة." },
      hasAdmin() && { s: 'a.tile[href="#/admin"]', t: "لوحة الأدمن", d: "التقارير، الحسابات وطلبات الأوفيسرز الجديدة، قايمة العمال، وتحميل كل البيانات." },
      { s: "#bellBtn", t: "الجرس 🔔", d: "بيرن ويظهر عليه رقم أول ما يوصل أمر إداري جديد." },
      { s: "#bottomnav", t: "القايمة اللي تحت", d: "تتنقل منها بسرعة بين الصفحات من أي مكان." },
      { s: ".card.share", t: "شارك التطبيق", d: m ? "ابعت اللينك أو خلّي الأوفيسر يصوّر الـ QR عشان ينزّل التطبيق." : "تقدر تبعت التطبيق لزميلك من هنا." },
      { t: "كده خلصنا 🎉", d: "لو حبيت تشوف الشرح تاني، دوس «❓ شرح التطبيق» في الصفحة الرئيسية." }
    ].filter(Boolean);
  }
  let tourRunning = false;
  function releaseHeldOrder() {
    tourActive = false;
    if (heldOrder) { const [o, n] = heldOrder; heldOrder = null; setTimeout(() => alertOrder(o, n), 400); }
  }
  function startTour() {
    if (tourRunning) return;
    tourRunning = true; tourActive = true;
    closeModal();
    const steps = tourSteps();
    let i = 0;
    const spot = h("div", { class: "tour-spot" });
    const counter = h("span", { class: "muted small" });
    const title = h("h3");
    const desc = h("p");
    const prev = h("button", { class: "btn small", type: "button" }, "السابق");
    const next = h("button", { class: "btn small primary", type: "button" }, "التالي");
    const skip = h("button", { class: "btn small tour-skip", type: "button" }, "تخطي");
    const card = h("div", { class: "tour-card", role: "dialog" }, h("div", { class: "row between" }, counter, skip), title, desc, h("div", { class: "row between" }, prev, next));
    const root = h("div", { class: "tour" }, spot, card);
    document.body.appendChild(root);
    const end = () => {
      root.remove(); window.removeEventListener("resize", place); try { localStorage.setItem(tourKey(), "1"); } catch (e) {}
      tourRunning = false;
      releaseHeldOrder();
    };
    function place() {
      const st = steps[i];
      const el = st.s && document.querySelector(st.s);
      if (!el || el.offsetParent === null && getComputedStyle(el).position !== "fixed") {
        spot.style.cssText = "left:50%;top:50%;width:0;height:0";
        card.style.cssText = "left:16px;right:16px;top:50%;transform:translateY(-50%)";
        return;
      }
      // when the page is zoomed (phone in "Desktop site" mode) measured boxes are scaled; undo that
      const z = parseFloat(document.documentElement.style.zoom) || 1;
      const b = el.getBoundingClientRect(), pad = 6, vh = innerHeight / z;
      const r = { left: b.left / z, top: b.top / z, width: b.width / z, height: b.height / z, bottom: b.bottom / z };
      spot.style.cssText = `left:${r.left - pad}px;top:${r.top - pad}px;width:${r.width + pad * 2}px;height:${r.height + pad * 2}px`;
      const below = r.bottom + 12, ch = card.offsetHeight || 180;
      const top = below + ch < vh - 8 ? below : Math.max(8, r.top - ch - 12);
      card.style.cssText = `left:16px;right:16px;top:${top}px`;
    }
    function show() {
      const st = steps[i];
      counter.textContent = (i + 1) + " / " + steps.length;
      title.textContent = st.t; desc.textContent = st.d;
      prev.style.visibility = i ? "visible" : "hidden";
      next.textContent = i === steps.length - 1 ? "يلا نبدأ ✓" : "التالي";
      const el = st.s && document.querySelector(st.s);
      if (el && getComputedStyle(el).position !== "fixed") el.scrollIntoView({ block: "center", behavior: "instant" in document.documentElement.style ? "instant" : "auto" });
      setTimeout(place, 60);
    }
    next.addEventListener("click", () => { if (i < steps.length - 1) { i++; show(); } else end(); });
    prev.addEventListener("click", () => { if (i) { i--; show(); } });
    skip.addEventListener("click", end);
    window.addEventListener("resize", place);
    show();
  }
  function maybeTour() {
    let done = false;
    try { done = localStorage.getItem(tourKey()) === "1"; } catch (e) { done = true; }
    if (done) return;
    tourActive = true;   // hold order pop-ups until the tour is over
    setTimeout(() => {
      const onHome = !location.hash || location.hash === "#/home" || location.hash === "#/" || location.hash === "#";
      if (onHome) startTour(); else releaseHeldOrder();
    }, 700);
  }

  /* ================= المشاريع ================= */
  function viewPending() {
    const me = S.currentUser();
    const first = String(me.name || "").trim().split(/\s+/).slice(0, 2).join(" ");
    setView(h("div", { class: "login pending-view" },
      animLogo(),
      h("h1", null, "أهلاً " + first),
      h("div", { class: "card stack" },
        h("div", { class: "pending-dot" }, h("span", null), me.isOwner ? "طلب المشروع وصل لصاحب التطبيق" : "طلبك وصل للأدمن"),
        me.pendingProjectName ? h("div", { class: "strong" }, me.pendingProjectName) : null,
        h("p", { class: "muted" }, "مستني الموافقة. أول ما يتقبل، الصلاحيات هتفتح هنا لوحدها في نفس اللحظة، مش محتاج تخرج وتدخل تاني."),
        h("p", { class: "muted small" }, "سيب التطبيق مفتوح أو ارجعله في أي وقت.")),
      h("button", { class: "btn guest-btn", type: "button", onclick: enterGuest }, "👀 لحد ما يتقبل: جرّب النسخة التجريبية"),
      h("button", { class: "btn", type: "button", onclick: selfMoveDialog }, "↪ اخترت مشروع غلط؟ غيّره"),
      h("button", { class: "btn", type: "button", onclick: () => S.logout() }, "خروج"),
      credit()));
  }

  function selfMoveDialog() {
    const me = S.currentUser();
    const list = h("div", { class: "proj-pick" }, h("div", { class: "muted small" }, "بيحمّل المشاريع..."));
    S.listPublicProjects().then((ps) => {
      list.innerHTML = "";
      ps = ps.filter((p) => p.name !== me.pendingProjectName);
      if (!ps.length) list.appendChild(h("div", { class: "empty" }, "مفيش مشاريع تانية"));
      ps.forEach((p) => list.appendChild(h("button", { type: "button", class: "proj-opt", onclick: async (e) => {
        if (!confirm("تنقل طلبك لمشروع «" + p.name + "»؟" + (me.isOwner ? "\nطلب المشروع الجديد هيتلغي." : ""))) return;
        busy(e.currentTarget, true);
        try { await S.requestMove(p.pid); closeModal(); toast("طلبك اتنقل لـ " + p.name + "، مستني موافقة الأدمن بتاعه", "ok"); route(); }
        catch (err) { toast(errMsg(err), "err"); busy(e.currentTarget, false); }
      } }, h("span", { class: "grow" }, p.name))));
    }).catch((e) => { list.innerHTML = ""; list.appendChild(h("div", { class: "hint err" }, errMsg(e))); });
    openModal("اختار مشروعك الصح", h("div", { class: "stack" },
      h("p", { class: "muted small" }, "طلبك هيروح لأدمن المشروع اللي هتختاره، ولما يقبله التطبيق هيفتح لوحده."), list));
  }

  function viewNoProject() {
    const me = S.currentUser();
    if (!me.superAdmin) {
      setView(h("div", { class: "card center stack" }, h("h2", null, "الحساب ده مش مربوط بمشروع"), h("p", { class: "muted" }, "كلم الأدمن بتاعك."),
        h("button", { class: "btn", type: "button", onclick: () => S.logout() }, "خروج")));
      return;
    }
    const name = h("input", { class: "input", value: "Nefer – Hassan Allam" });
    const pcode = h("input", { class: "input code-input", value: "NEFER", dir: "ltr", autocapitalize: "characters" });
    const btn = h("button", { class: "btn primary big", type: "button" }, "انقل البيانات لمشروع ✓");
    const info = h("div", { class: "hint" });
    btn.addEventListener("click", async () => {
      if (!name.value.trim()) return;
      busy(btn, true, "بينقل البيانات...");
      try {
        const n = await S.migrateLegacy({ name: name.value.trim(), code: U.cleanCode(pcode.value), notifyTopic: CFG.notify && CFG.notify.topic }, (k) => (btn.textContent = "بينقل... " + k));
        toast("اتنقل " + n + " سجل للمشروع ✓", "ok");
        location.hash = "#/home"; route();
      } catch (e) { info.textContent = errMsg(e) + " — اتأكد إنك حدّثت Rules في Firebase."; info.className = "hint err"; busy(btn, false); }
    });
    setView(pageTitle("خطوة أخيرة: مشروعك الأول"), h("div", { class: "card stack" },
      h("p", null, "التطبيق بقى بيخدم أكتر من مشروع، وكل مشروع ليه بياناته لوحده."),
      h("p", null, "البيانات الحالية كلها (العمال، المحاضرات، الحضور، الأوامر، والحسابات) هتتنقل لمشروع باسم:"),
      field("اسم المشروع", name),
      field("كود المشروع (الأوفيسرز هيكتبوه وهما بيدخلوا)", pcode),
      h("p", { class: "muted small" }, "مفيش حاجة هتضيع، وقناة إشعارات ntfy الحالية هتفضل شغالة."),
      btn, info));
  }

  function adminProject(body) {
    const me = S.currentUser(), p = proj();
    if (!p) { body.append(h("div", { class: "card muted" }, "مفيش مشروع مختار")); return; }
    const url = appUrl() + "?p=" + p.code;
    const nameIn = h("input", { class: "input", value: p.name });
    const save = h("button", { class: "btn primary", type: "button", onclick: async (e) => {
      const v = nameIn.value.trim(); if (!v) return;
      busy(e.currentTarget, true);
      try { await S.renameProject(v); $("#siteName").textContent = v; toast("اتغير الاسم ✓", "ok"); } catch (err) { toast(errMsg(err), "err"); }
      busy(e.currentTarget, false);
    } }, "حفظ الاسم");
    body.append(
      h("div", { class: "card stack" },
        h("h3", null, "بيانات المشروع"),
        me.owner ? h("div", { class: "row wrap" }, nameIn, save) : h("div", { class: "strong" }, p.name),
        h("div", { class: "proj-code big" }, h("span", { class: "muted small" }, "كود المشروع"), h("b", { dir: "ltr" }, p.code)),
        h("p", { class: "muted small" }, "الأوفيسر يدخل اللينك ده ويدوس «اطلب حساب»، والكود بيتكتب لوحده:"),
        h("div", { class: "row" }, h("code", { class: "topic", dir: "ltr" }, url),
          h("button", { class: "btn small", type: "button", onclick: async () => { try { await navigator.clipboard.writeText(url); toast("اتنسخ", "ok"); } catch (e) { toast(url); } } }, "نسخ")),
        h("div", { class: "share-qr", style: "margin:0 auto", html: qrSvg(url, 4) })),
      h("div", { class: "card muted small" }, "كل مشروع بياناته منفصلة تمامًا: العمال، المحاضرات، الحضور، الأوامر، والحسابات. محدش من مشروع تاني يقدر يشوفها."));
  }

  async function adminProjects(body) {
    const me = S.currentUser();
    const box = h("div", { class: "stack" }, h("div", { class: "muted" }, "بيحمّل..."));
    const newName = h("input", { class: "input", placeholder: "اسم المشروع" });
    const addBtn = h("button", { class: "btn primary", type: "button" }, "اعمل مشروع");
    addBtn.addEventListener("click", async () => {
      const v = newName.value.trim(); if (!v) return;
      busy(addBtn, true);
      try { const p = await S.createProject(v); toast("اتعمل المشروع، الكود: " + p.code, "ok"); newName.value = ""; draw(); } catch (e) { toast(errMsg(e), "err"); }
      busy(addBtn, false);
    });
    body.append(box, h("details", { class: "card" }, h("summary", null, "اعمل مشروع جديد بنفسك"),
      h("div", { class: "stack", style: "margin-top:12px" }, newName,
        h("p", { class: "muted small" }, "بعدها ادخله من هنا وضيف أول ماستر فيه من تاب الأوفيسرز، أو ابعت الكود لمدير السيفتي يطلب حساب."), addBtn)));
    async function draw() {
      let ps;
      try { ps = await S.listProjects(); } catch (e) { box.innerHTML = ""; box.append(h("div", { class: "hint err" }, errMsg(e))); return; }
      box.innerHTML = "";
      if (lastStaff.length) {
        box.append(h("div", { class: "card req-card stack" }, h("h3", null, "طلبات على الماسترز (" + lastStaff.length + ")"),
          lastStaff.map((r) => h("div", { class: "req-item" },
            h("div", { class: "strong" }, (r.action === "delete" ? "🗑 حذف " : "⏸ إيقاف ") + r.name),
            h("div", { class: "muted small" }, "طلبه: " + r.byName + " · " + (r.projectName || "")),
            h("div", { class: "row wrap" },
              h("button", { class: "btn small primary", type: "button", onclick: async (e) => { busy(e.currentTarget, true); try { await S.decideStaff(r.id, true); toast("اتنفذ ✓", "ok"); } catch (err) { toast(errMsg(err), "err"); } } }, "✓ موافق"),
              h("button", { class: "btn small danger", type: "button", onclick: async (e) => { busy(e.currentTarget, true); try { await S.decideStaff(r.id, false); toast("اترفض الطلب"); } catch (err) { toast(errMsg(err), "err"); } } }, "✕ رفض"))))));
      }
      const pending = ps.filter((p) => p.status === "pending");
      if (pending.length) {
        box.append(h("div", { class: "card req-card stack" }, h("h3", null, "طلبات مشاريع جديدة (" + pending.length + ")"),
          pending.map((p) => h("div", { class: "req-item" },
            h("div", { class: "strong" }, p.name),
            p.owner ? h("div", { class: "muted small" }, "طلبه: " + p.owner.name + (p.owner.jobTitle ? " · " + p.owner.jobTitle : "") + (p.owner.company ? " · " + p.owner.company : "")) : null,
            p.owner ? h("div", { class: "muted small", dir: "ltr" }, p.owner.username + (p.owner.phone ? " · " + p.owner.phone : "")) : null,
            h("div", { class: "row wrap" },
              (() => { const sel = h("select", { class: "input", style: "max-width:210px" },
                  h("option", { value: "owner" }, "اللي طلبه = مدير السيفتي"), h("option", { value: "master" }, "اللي طلبه = ماستر"), h("option", { value: "officer" }, "اللي طلبه = أوفيسر"));
                p._sel = sel; return sel; })(),
              h("button", { class: "btn small primary", type: "button", onclick: async (e) => { busy(e.currentTarget, true); try { await S.decideProject(p.id, true, p._sel.value); toast("اتقبل المشروع ✓", "ok"); draw(); } catch (err) { toast(errMsg(err), "err"); } } }, "✓ قبول"),
              h("button", { class: "btn small danger", type: "button", onclick: async (e) => { if (!confirm("ترفض مشروع " + p.name + "؟")) return; busy(e.currentTarget, true); try { await S.decideProject(p.id, false); draw(); } catch (err) { toast(errMsg(err), "err"); } } }, "✕ رفض")),
            p.owner ? h("button", { class: "btn small", type: "button", onclick: () => moveUserDialog(p.owner, draw) }, "↪ ده مشروع موجود عندي: انقل " + String(p.owner.name || "").split(/\s+/)[0] + " ليه") : null))));
      }
      const others = ps.filter((p) => p.status !== "pending");
      box.append(h("div", { class: "card" }, h("h3", null, "المشاريع (" + others.length + ")"),
        h("div", { class: "list" }, others.map((p) => h("div", { class: "list-item" + (p.status === "active" ? "" : " off") },
          h("div", { class: "grow" },
            h("div", { class: "strong" }, p.name, p.id === me.projectId ? h("span", { class: "pill pill-daily", style: "margin-inline-start:6px" }, "انت فيه دلوقتي") : null),
            h("div", { class: "muted small", dir: "ltr" }, "كود: " + p.code + " · " + p.users + " حساب"),
            p.owner ? h("div", { class: "muted small" }, "مدير السيفتي: " + p.owner.name) : h("div", { class: "muted small" }, "لسه مفيش مدير — ادخل المشروع واختار مدير من تاب الأوفيسرز"),
            p.status === "rejected" ? h("div", { class: "hint err" }, "مرفوض") : null),
          h("button", { class: "btn small", type: "button", onclick: async () => {
            const c = prompt("الكود الجديد لمشروع " + p.name + " (حروف إنجليزي وأرقام، 4 لـ 12):", p.code);
            if (!c) return;
            try { await S.setProjectCode(p.id, c); toast("اتغير الكود ✓", "ok"); draw(); } catch (e) { toast(errMsg(e), "err"); }
          } }, "تغيير الكود"),
          p.id !== me.projectId && p.status === "active" ? h("button", { class: "btn small", type: "button", onclick: async () => {
            await S.switchProject(p.id); toast("دخلت مشروع " + p.name, "ok"); location.hash = "#/home"; route();
          } }, "ادخله") : null)))));
    }
    draw();
  }

  /* ================= طلبات الحسابات والمشاريع: بتوصل على طول ================= */
  let reqUnsub = null, reqKey = null, reqSeen = null, reqCount = 0;
  function startRequests() {
    const me = S.currentUser();
    if (!me || !(can("approve") || me.superAdmin) || !S.watchRequests) { stopRequests(); return; }
    const key = me.uid + ":" + me.projectId;
    if (reqKey === key) return;
    stopRequests(); reqKey = key; reqSeen = null;
    reqUnsub = S.watchRequests(({ users, projects, staff = [] }) => {
      const staffNew = reqSeen ? staff.filter((r) => !reqSeen.has("s" + r.id)) : [];
      const staffGone = lastStaff.length !== staff.length || staffNew.length;
      lastStaff = staff;
      reqCount = users.length + projects.length + staff.length;
      updateAdminBadge();
      const ids = new Set([...users.map((u) => "u" + u.uid), ...projects.map((p) => "p" + p.id), ...staff.map((r) => "s" + r.id)]);
      if (reqSeen) {
        const newUsers = users.filter((u) => !reqSeen.has("u" + u.uid));
        const newProjects = projects.filter((p) => !reqSeen.has("p" + p.id));
        if (newUsers.length) alertUserRequest(newUsers[0], newUsers.length);
        else if (newProjects.length) alertProjectRequest(newProjects[0]);
        const r = (location.hash || "").split("/")[2];
        if ((newUsers.length || users.length < reqSeen.size) && r === "officers" && !document.querySelector("#modal:not([hidden])")) route();
        if (!newUsers.length && !newProjects.length && staffNew.length) { ringRequest("🔒 طلب على ماستر", staffNew[0].name); toast("🔒 " + staffNew[0].byName + " طالب " + (staffNew[0].action === "delete" ? "حذف " : "إيقاف ") + staffNew[0].name + " — شوف كل المشاريع"); }
        if ((newProjects.length || staffGone) && r === "projects" && !document.querySelector("#modal:not([hidden])")) route();
      }
      reqSeen = ids;
    });
  }
  let lastStaff = [];
  function stopRequests() { if (reqUnsub) { try { reqUnsub(); } catch (e) {} } reqUnsub = null; reqKey = null; reqCount = 0; updateAdminBadge(); }
  function updateAdminBadge() {
    const a = document.querySelector('.nav-item[href="#/admin"]');
    if (!a) return;
    let b = a.querySelector(".nav-badge");
    if (!reqCount) { if (b) b.remove(); return; }
    if (!b) { b = h("span", { class: "nav-badge" }); a.appendChild(b); }
    b.textContent = reqCount > 9 ? "9+" : String(reqCount);
  }
  function ringRequest(title, body) {
    playOrderSound(false);
    try { if (navigator.vibrate) navigator.vibrate([200, 100, 200]); } catch (e) {}
    if (document.hidden && "Notification" in window && Notification.permission === "granted") {
      navigator.serviceWorker.ready.then((r) => r.showNotification(title, { body, tag: "req", renotify: true, icon: "icon-192.png", data: { url: "./#/admin/officers" } })).catch(() => {});
    }
  }
  function alertUserRequest(u, n) {
    ringRequest("👤 طلب حساب جديد", u.name);
    const ed = accessEditor(u, S.currentUser());
    const decide = async (ok, btn) => {
      const v = ed.value();
      if (ok && !v.position) { toast("اختار المنصب", "err"); return; }
      busy(btn, true);
      try {
        await S.decideRequest(u.uid, ok, v); closeModal(); toast(ok ? "✓ اتقبل " + u.name : "اترفض الطلب", ok ? "ok" : "");
        if ((location.hash || "").split("/")[2] === "officers") route();
      }
      catch (e) { toast(errMsg(e), "err"); busy(btn, false); }
    };
    openModal("👤 طلب حساب جديد", h("div", { class: "stack" },
      h("div", { class: "order-text" }, u.name),
      h("div", { class: "pos-chip" }, "طالب: " + (posLabel(u) || "—")),
      h("div", { class: "muted" }, [u.company].filter(Boolean).join(" · ")),
      h("div", { class: "muted small", dir: "ltr" }, u.username + (u.phone ? " · " + u.phone : "")),
      n > 1 ? h("a", { class: "muted small link", href: "#/admin/officers" }, "وفيه " + (n - 1) + " طلب تاني") : null,
      ed.el,
      h("div", { class: "row wrap" },
        h("button", { class: "btn primary big", type: "button", onclick: (e) => decide(true, e.currentTarget) }, "✓ قبول"),
        h("button", { class: "btn danger", type: "button", onclick: (e) => decide(false, e.currentTarget) }, "✕ رفض"),
        h("button", { class: "btn", type: "button", onclick: closeModal }, "بعدين"))));
  }
  function alertProjectRequest(p) {
    ringRequest("🏗 طلب مشروع جديد", p.name);
    openModal("🏗 طلب مشروع جديد", h("div", { class: "stack" },
      h("div", { class: "order-text" }, p.name),
      h("p", { class: "muted" }, "حد طلب يعمل مشروع جديد على التطبيق."),
      h("a", { class: "btn primary big", href: "#/admin/projects", onclick: () => closeModal() }, "راجع الطلب"),
      h("button", { class: "btn", type: "button", onclick: closeModal }, "بعدين")));
  }

  /* ================= أوفلاين: شريط الحالة والمزامنة ================= */
  const syncBar = h("div", { class: "sync-bar", hidden: true });
  document.body.insertBefore(syncBar, $("#app"));
  let lastBad = false, okTimer = null;
  function drawSync(st) {
    clearTimeout(okTimer);
    const me = S.currentUser();
    if (!me || S.mode !== "firebase") { syncBar.hidden = true; return; }
    let txt = "", cls = "";
    if (!st.online) { txt = "📴 أوفلاين — بتشوف آخر بيانات اتحفظت على الموبايل" + (st.pending ? " · " + st.pending + " تسجيل هيترفع لما النت يرجع" : ". اللي هتسجله هيترفع لما النت يرجع"); cls = "off"; }
    else if (st.pending) { txt = "⏫ بيرفع " + st.pending + " تسجيل..."; cls = "up"; }
    else if (st.syncing && !st.synced) { txt = "🔄 بيجهّز البيانات على الموبايل عشان تشتغل أوفلاين..."; cls = "up"; }
    if (txt) { syncBar.textContent = txt; syncBar.className = "sync-bar " + cls; syncBar.hidden = false; lastBad = true; return; }
    if (lastBad) {
      lastBad = false;
      syncBar.textContent = "✓ كله اتحدّث"; syncBar.className = "sync-bar ok"; syncBar.hidden = false;
      okTimer = setTimeout(() => (syncBar.hidden = true), 2500);
    } else syncBar.hidden = true;
  }
  if (S.onSyncState) S.onSyncState(drawSync);
  let syncedPid = null;
  function syncNow(force) {
    const me = S.currentUser();
    if (!me || !me.projectId || !S.sync) return;
    syncedPid = me.projectId;
    S.sync(force);
  }
  window.addEventListener("online", () => syncNow());
  document.addEventListener("visibilitychange", () => { if (!document.hidden) syncNow(); });
  setInterval(() => { if (!document.hidden) syncNow(); }, 5 * 60 * 1000);

  /** warn managers before the free Firebase plan becomes tight */
  async function sizeWarning(box) {
    const me = S.currentUser();
    if (!me || !hasAdmin() || !S.projectSize) return;
    try {
      const z = await S.projectSize();
      if (z.workers >= 2500 || z.attendance30 >= 40000) {
        box.appendChild(h("div", { class: "badge warn", style: "margin-bottom:14px" },
          h("div", { class: "badge-title" }, "📈 المشروع بيكبر: " + z.workers + " عامل، و" + z.attendance30 + " تسجيل حضور في آخر 30 يوم"),
          h("div", { class: "badge-sub" }, "قربت من حدود Firebase المجانية. كلّم Claude يظبط الاستهلاك أو تنقل لخطة Blaze (تكلفتها قليلة).")));
      }
    } catch (e) {}
  }

  /* ================= router ================= */
  function nav() {
    const me = S.currentUser();
    const n = $("#bottomnav");
    n.innerHTML = "";
    const r = location.hash.split("/")[1] || "home";
    [["home", "home", "الرئيسية"], ["lookup", "search", "كشف"], ["talk", "talk", "المحاضرة"]]
      .concat(can("induction") ? [["register", "add", "اندكشن"]] : []).concat(hasAdmin() ? [["admin", "admin", "الأدمن"]] : [])
      .forEach(([k, ic, l]) => n.appendChild(h("a", { href: "#/" + k, class: "nav-item" + (r === k ? " on" : "") }, icon(ic), h("span", null, l))));
    updateAdminBadge();
  }

  function route() {
    runCleanups();
    closeModal();
    const me = S.currentUser();
    $("#topbar").hidden = !me; $("#bottomnav").hidden = !me;
    if (!me) { stopOrders(); stopRequests(); if (location.hash.startsWith("#/signup")) viewSignup(); else viewLogin(); return; }
    $("#whoName").textContent = me.name;
    if (me.pending) {
      stopOrders(); stopRequests();
      $("#bottomnav").hidden = true;
      $("#siteName").textContent = me.pendingProjectName || "HSE Training Tracker";
      viewPending(); return;
    }
    if (me.justApproved) { me.justApproved = false; setTimeout(() => toast("🎉 اتقبل طلبك! الصلاحيات اتفتحت", "ok"), 300); }
    if (me.accessChanged) { me.accessChanged = false; setTimeout(() => toast("✨ منصبك أو مزاياك اتحدّثت", "ok"), 300); }
    $("#siteName").textContent = projName() || "HSE Training Tracker";
    if (!me.projectId) { stopOrders(); viewNoProject(); return; }
    startOrders();
    startRequests();
    if (syncedPid !== me.projectId) syncNow();
    nav();
    const parts = location.hash.replace(/^#\/?/, "").split("/");
    const r = parts[0] || "home";
    if (r === "lookup") viewLookup();
    else if (r === "talk" && parts[1]) viewTalkSession(parts[1]);
    else if (r === "talk") viewTalkList();
    else if (r === "register" && can("induction")) viewRegister();
    else if (r === "admin") viewAdmin(parts[1]);
    else if (r === "orders") viewOrders();
    else viewHome();
  }

  window.addEventListener("hashchange", route);
  $("#logoutBtn").addEventListener("click", () => S.logout());
  $("#siteName").textContent = CFG.siteName || "HSE Training Tracker";
  $("#demoBanner").hidden = S.mode !== "demo";
  if (S.mode === "guest") {
    const gb = h("div", { class: "guest-banner" },
      h("div", { class: "grow" }, h("b", null, "👀 نسخة تجريبية"), " — كل البيانات هنا وهمية للتجربة بس. التطبيق الحقيقي بيشتغل بعد ما تسجل حساب"),
      h("button", { type: "button", class: "btn small primary", onclick: () => exitGuest(true) }, "اطلب حساب"),
      h("button", { type: "button", class: "btn small", onclick: () => exitGuest(false) }, "خروج"));
    document.body.insertBefore(gb, $("#app"));
    $("#logoutBtn").replaceWith(h("button", { class: "btn-ghost small", type: "button", onclick: () => exitGuest(false) }, "خروج"));
  }
  S.onAuth(() => route());
  S.init();
  const splashStart = Date.now();
  setTimeout(() => {
    const sp = document.getElementById("splash"); if (!sp) return;
    sp.classList.add("out"); setTimeout(() => sp.remove(), 600);
  }, Math.max(0, 1700 - (Date.now() - splashStart)));

  /* ---------- update check: shows a banner when a newer version is published ---------- */
  const APP_VERSION = 58;
  async function hardReload() {
    try { const regs = await navigator.serviceWorker.getRegistrations(); await Promise.all(regs.map((r) => r.unregister())); } catch (e) {}
    try { const ks = await caches.keys(); await Promise.all(ks.map((k) => caches.delete(k))); } catch (e) {}
    location.replace(location.pathname + "?r=" + Date.now() + location.hash);
  }
  async function checkUpdate() {
    try {
      const r = await fetch("version.json?t=" + Date.now(), { cache: "no-store" });
      const j = await r.json();
      if (j.v > APP_VERSION && !document.getElementById("updBar")) {
        document.body.appendChild(h("button", { id: "updBar", class: "update-bar", type: "button", onclick: hardReload }, "⬆ فيه تحديث جديد للتطبيق، دوس هنا"));
      }
    } catch (e) {}
  }
  window.HSE_hardReload = hardReload;
  checkUpdate();
  setInterval(checkUpdate, 5 * 60 * 1000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) checkUpdate(); });

  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then((r) => r.update()).catch(() => {});
  }
})();
