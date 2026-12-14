// ابني الهرم — one-tap isometric stacking game. Plain canvas 2D, no libraries.
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const cv = $("cv"), cx = cv.getContext("2d");
  const URL_GAME = "https://ahmedamgod.github.io/haram/";

  // ---------- save ----------
  const KEY = "haram_v1";
  const S = Object.assign({ best: 0, coins: 0, skin: "stone", owned: ["stone"], snd: 1, day: "", streak: 0, games: 0 },
    JSON.parse(localStorage.getItem(KEY) || "{}"));
  const save = () => localStorage.setItem(KEY, JSON.stringify(S));

  // ---------- skins ----------
  const SKINS = [
    { id: "stone", name: "حجر الجيزة", price: 0, c: (i) => [36 + Math.sin(i * .35) * 6, 58, 62 + (i % 2) * 5 + Math.sin(i * .6) * 4] },
    { id: "nile", name: "موج النيل", price: 200, c: (i) => [185 + (i * 4) % 50, 62, 55 + Math.sin(i * .4) * 6] },
    { id: "candy", name: "حلاوة المولد", price: 400, c: (i) => [(i * 28) % 360, 75, 74] },
    { id: "gold", name: "دهب فرعوني", price: 700, c: (i) => [44 + Math.sin(i * .5) * 4, 88, 52 + Math.sin(i * .9) * 8] },
    { id: "neon", name: "نيون", price: 1000, c: (i) => [(i * 13) % 360, 95, 58] },
    { id: "night", name: "حجر أسود", price: 1500, c: (i) => [255, 18, 24 + (i % 2) * 7] },
  ];
  const skin = () => SKINS.find((s) => s.id === S.skin) || SKINS[0];

  // ---------- milestones (funny Egyptian heights) ----------
  const MILES = { 10: "أعلى من بيت جدك 🏠", 20: "عدّيت عمود النور 💡", 30: "أطول من أبو الهول 🦁", 45: "وصلت المسلة 🗿",
    60: "قد برج القاهرة 🗼", 80: "فوق السحاب ☁️", 100: "أعلى من الهرم الأكبر 🔺", 130: "خوفو بيسقفلك 👏", 160: "وصلت للقمر 🌙", 200: "أسطورة الأهرامات 👑" };
  function titleFor(n) {
    let t = "لسه بتسخّن 😅";
    for (const k of Object.keys(MILES).map(Number).sort((a, b) => a - b)) if (n >= k) t = MILES[k];
    return t;
  }

  // ---------- audio ----------
  let AC = null;
  function tone(f, d = 0.12, type = "sine", v = 0.18, slide = 0) {
    if (!S.snd) return;
    try {
      AC = AC || new (window.AudioContext || window.webkitAudioContext)();
      if (AC.state === "suspended") AC.resume();
      const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime;
      o.type = type; o.frequency.setValueAtTime(f, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + d);
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
      o.connect(g).connect(AC.destination); o.start(t); o.stop(t + d + 0.02);
    } catch (e) {}
  }
  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
  const sPlace = () => tone(180, 0.08, "triangle", 0.25, 90);
  const sPerfect = (k) => { const n = SCALE[Math.min(k, SCALE.length - 1)]; tone(523 * Math.pow(2, n / 12), 0.22, "sine", 0.2); tone(1046 * Math.pow(2, n / 12), 0.12, "triangle", 0.06); };
  const sMiss = () => tone(140, 0.45, "sawtooth", 0.15, 40);
  const sCoin = () => { tone(988, 0.08, "square", 0.06); setTimeout(() => tone(1319, 0.15, "square", 0.06), 70); };
  const buzz = (ms) => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };

  // ---------- world ----------
  const BASE = 100, LH = 22, RANGE = 160, PERF = 4;
  const C30 = Math.cos(Math.PI / 6), S30 = 0.5;
  let W = 0, H = 0, DPR = 1, unit = 1;
  let stack, cur, debris, fx, state = "home", score, combo, perfects, runCoins, contUsed, doubled, speed, axis, dir;
  let cam = 0, camT = 0, zoom = 1, zoomT = 1, t0 = 0, shake = 0, clouds = [], stars = [];

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    cv.width = W * DPR; cv.height = H * DPR;
    cx.setTransform(DPR, 0, 0, DPR, 0, 0);
    unit = Math.min(W / 360, H / 640);
  }
  addEventListener("resize", resize); resize();

  for (let i = 0; i < 40; i++) clouds.push({ y: 250 + i * 190 + Math.random() * 120, x: Math.random() * 2 - 1, s: 0.6 + Math.random() * 0.8, v: (Math.random() * 0.4 + 0.15) * (Math.random() < 0.5 ? -1 : 1) });
  for (let i = 0; i < 90; i++) stars.push({ x: Math.random(), y: Math.random(), r: Math.random() * 1.6 + 0.3, p: Math.random() * 6 });

  function reset() {
    stack = [{ x: -BASE / 2, z: -BASE / 2, w: BASE, d: BASE, y: -LH * 6, h: LH * 6, i: 0 }];
    debris = []; fx = [];
    score = 0; combo = 0; perfects = 0; runCoins = 0; contUsed = false; doubled = false;
    cam = camT = 0; zoomT = 1;
    spawn();
  }
  function spawn() {
    const top = stack[stack.length - 1];
    axis = stack.length % 2 ? "x" : "z";
    speed = Math.min(150 + score * 3, 420);
    dir = 1;
    cur = { x: top.x, z: top.z, w: top.w, d: top.d, y: top.y + top.h, h: LH, i: stack.length };
    if (axis === "x") cur.x = top.x - RANGE; else cur.z = top.z - RANGE;
    camT = cur.y;
  }

  function place() {
    if (state !== "play") return;
    $("hint").classList.add("hide");
    const top = stack[stack.length - 1];
    const k = axis, sz = k === "x" ? "w" : "d";
    const delta = cur[k] - top[k], size = top[sz];
    if (Math.abs(delta) >= size) { // missed completely
      debris.push(Object.assign({}, cur, { vy: 0, back: delta < 0 }));
      cur = null; return lose();
    }
    if (Math.abs(delta) <= PERF) {
      cur[k] = top[k]; combo++; perfects++;
      if (combo >= 3 && cur[sz] < BASE) { const g = Math.min(8, BASE - cur[sz]); cur[sz] += g; cur[k] -= g / 2; }
      sPerfect(combo - 1); buzz(15);
      fx.push({ x: cur.x, z: cur.z, w: cur.w, d: cur.d, y: cur.y, t: 0 });
      if (combo >= 2) showCombo(combo >= 5 ? "🔥 خطير! ×" + combo : "مظبوط! ×" + combo);
      else showCombo("مظبوط!");
      if (combo % 5 === 0) { runCoins += 3; sCoin(); }
    } else {
      combo = 0;
      const cut = Math.abs(delta), keep = size - cut;
      const piece = Object.assign({}, cur, { vy: 0 });
      if (delta > 0) { piece[k] = top[k] + size; piece[sz] = cut; cur[sz] = keep; }
      else { piece[k] = cur[k]; piece[sz] = cut; cur[k] = top[k]; cur[sz] = keep; piece.back = true; }
      piece.vx = (k === "x" ? 1 : 0) * Math.sign(delta) * 40; piece.vz = (k === "z" ? 1 : 0) * Math.sign(delta) * 40;
      debris.push(piece); sPlace(); buzz(8);
    }
    stack.push(cur); score++;
    if (score % 5 === 0) runCoins++;
    $("score").textContent = score;
    if (MILES[score]) showMile(MILES[score]);
    spawn();
  }

  let comboT = 0, mileT = 0;
  function showCombo(t) { const e = $("combo"); e.textContent = t; e.classList.add("on"); clearTimeout(comboT); comboT = setTimeout(() => e.classList.remove("on"), 700); }
  function showMile(t) { const e = $("mile"); e.textContent = t; e.classList.add("on"); clearTimeout(mileT); mileT = setTimeout(() => e.classList.remove("on"), 2200); tone(660, .1); setTimeout(() => tone(880, .2), 100); }

  function lose() {
    state = "over"; sMiss(); buzz([40, 40, 80]); shake = 12;
    runCoins += perfects;
    const isBest = score > S.best;
    if (isBest) S.best = score;
    S.coins += runCoins; S.games++; save();
    setTimeout(() => { // zoom out to show the whole pyramid
      const hgt = (stack.length) * LH + 160;
      zoomT = Math.min(1, (H * 0.62) / (hgt * unit)); camT = (stack[stack.length - 1].y) / 2;
    }, 500);
    setTimeout(() => {
      $("hud").classList.add("hide");
      $("oScore").textContent = score; $("oBest").textContent = S.best; $("oCoins").textContent = runCoins;
      $("oTitle").textContent = titleFor(score);
      $("newBest").classList.toggle("hide", !(isBest && score > 0));
      $("btnCont").classList.toggle("hide", contUsed || score < 3);
      $("btnDouble").classList.toggle("hide", runCoins < 1);
      $("btnDouble").disabled = false;
      $("over").classList.remove("hide"); updCoins();
    }, 1100);
  }

  function start() {
    reset(); state = "play";
    ["home", "over"].forEach((s) => $(s).classList.add("hide"));
    $("hud").classList.remove("hide"); $("score").textContent = 0;
    if (S.games < 3) $("hint").classList.remove("hide");
  }
  function cont() { // rewarded: keep the pyramid, drop the failed stone
    contUsed = true; state = "play"; zoomT = 1; debris = [];
    $("over").classList.add("hide"); $("hud").classList.remove("hide");
    spawn(); speed = Math.max(150, speed - 60);
  }
  function home() {
    state = "home"; reset();
    $("over").classList.add("hide"); $("hud").classList.add("hide"); $("home").classList.remove("hide");
    $("bestH").textContent = S.best; updGift();
  }

  // ---------- drawing ----------
  function P(x, y, z) {
    const u = unit * zoom;
    return [W / 2 + (x - z) * C30 * u, H * 0.56 + ((x + z) * S30 - (y - cam)) * u];
  }
  const hsl = (c, dl, a = 1) => `hsla(${c[0]},${c[1]}%,${Math.max(0, Math.min(100, c[2] + dl))}%,${a})`;
  function poly(pts, fill) { cx.beginPath(); cx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) cx.lineTo(pts[i][0], pts[i][1]); cx.closePath(); cx.fillStyle = fill; cx.fill(); }
  function box(b, col, a = 1) {
    const { x, y, z, w, d, h } = b;
    const A = P(x, y + h, z), B = P(x + w, y + h, z), C = P(x + w, y + h, z + d), D = P(x, y + h, z + d);
    const Cb = P(x + w, y, z + d), Db = P(x, y, z + d), Bb = P(x + w, y, z);
    poly([D, C, Cb, Db], hsl(col, -6, a));
    poly([B, C, Cb, Bb], hsl(col, -18, a));
    poly([A, B, C, D], hsl(col, 8, a));
    cx.strokeStyle = `rgba(255,255,255,${0.22 * a})`; cx.lineWidth = 1;
    cx.beginPath(); cx.moveTo(D[0], D[1]); cx.lineTo(C[0], C[1]); cx.lineTo(B[0], B[1]); cx.stroke();
  }
  function lerpC(a, b, t) { return a.map((v, i) => v + (b[i] - v) * t); }
  const SKY = [[[126, 200, 240], [253, 231, 181]], [[110, 90, 190], [255, 150, 100]], [[12, 16, 48], [40, 36, 90]], [[2, 2, 10], [16, 14, 46]]];
  function skyAt(h) {
    const t = Math.min(2.999, Math.max(0, h / 1600));
    const i = Math.floor(t), f = t - i;
    return [lerpC(SKY[i][0], SKY[i + 1][0], f), lerpC(SKY[i][1], SKY[i + 1][1], f)];
  }
  const rgb = (c) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;

  function drawBg(time) {
    const [top, bot] = skyAt(cam);
    const g = cx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, rgb(top)); g.addColorStop(1, rgb(bot));
    cx.fillStyle = g; cx.fillRect(0, 0, W, H);
    const night = Math.min(1, Math.max(0, (cam - 1600) / 1400));
    if (night > 0) for (const s of stars) {
      cx.fillStyle = `rgba(255,255,255,${night * (0.5 + 0.5 * Math.sin(time * 2 + s.p))})`;
      cx.fillRect(s.x * W, s.y * H, s.r, s.r);
    }
    // sun going down, then moon
    const sunY = H * 0.2 + cam * 0.12 * unit;
    if (sunY < H + 60) { cx.fillStyle = "rgba(255,240,180,.9)"; cx.beginPath(); cx.arc(W * 0.78, sunY, 34 * unit, 0, 7); cx.fill(); }
    if (night > 0) { cx.fillStyle = `rgba(250,250,230,${night})`; cx.beginPath(); cx.arc(W * 0.22, H * 0.18, 26 * unit, 0, 7); cx.fill();
      cx.fillStyle = rgb(top); cx.beginPath(); cx.arc(W * 0.22 + 10 * unit, H * 0.18 - 6 * unit, 24 * unit, 0, 7); cx.fill(); }
    // clouds pass by as you climb
    const u = unit * zoom;
    for (const c of clouds) {
      c.x += c.v * 0.0006; if (c.x > 1.3) c.x = -1.3; if (c.x < -1.3) c.x = 1.3;
      const y = H * 0.56 - (c.y - cam) * u * 0.7;
      if (y < -60 || y > H + 60) continue;
      const x = W / 2 + c.x * W * 0.6, s = c.s * 34 * u;
      cx.fillStyle = `rgba(255,255,255,${0.55 - night * 0.35})`;
      cx.beginPath(); cx.arc(x, y, s, 0, 7); cx.arc(x + s, y + s * 0.2, s * 0.8, 0, 7); cx.arc(x - s, y + s * 0.25, s * 0.7, 0, 7); cx.fill();
    }
    // desert and far pyramids (parallax)
    const hz = H * 0.56 + (cam * 0.5 + 40) * u;
    if (hz < H + 10) {
      const pyr = (px, w, hgt, c1, c2) => {
        const x = W / 2 + px * u, bw = w * u, ph = hgt * u;
        poly([[x - bw, hz], [x, hz - ph], [x, hz]], c1); poly([[x, hz - ph], [x + bw, hz], [x, hz]], c2);
      };
      pyr(-190, 70, 80, "#d9a05b", "#b87a3e"); pyr(-100, 50, 58, "#d39a58", "#b0743a"); pyr(200, 90, 100, "#dba564", "#b9803f");
      const sg = cx.createLinearGradient(0, hz, 0, H); sg.addColorStop(0, "#e9bf7a"); sg.addColorStop(1, "#c98f4f");
      cx.fillStyle = sg; cx.fillRect(0, hz, W, H - hz);
    }
  }

  function frame(now) {
    const time = now / 1000, dt = Math.min(0.033, (now - (t0 || now)) / 1000); t0 = now;
    if (state === "play" && cur && !paused) {
      const k = axis, base = stack[stack.length - 1][k];
      cur[k] += dir * speed * dt;
      if (cur[k] > base + RANGE) { cur[k] = base + RANGE; dir = -1; }
      if (cur[k] < base - RANGE) { cur[k] = base - RANGE; dir = 1; }
    }
    if (state === "home") { camT = 40 + Math.sin(time * 0.5) * 10; }
    cam += (camT - cam) * Math.min(1, dt * 5);
    zoom += (zoomT - zoom) * Math.min(1, dt * 3);
    for (const p of debris) { p.vy -= 900 * dt; p.y += p.vy * dt; p.x += (p.vx || 0) * dt; p.z += (p.vz || 0) * dt; }
    debris = debris.filter((p) => p.y > cam - 1400);

    cx.save();
    if (shake > 0) { cx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake); shake *= 0.88; if (shake < 0.5) shake = 0; }
    drawBg(time);
    const sk = skin();
    for (const p of debris) if (p.back) box(p, sk.c(p.i), 0.95);
    const first = Math.max(0, stack.length - Math.ceil(H / (LH * unit * zoom)) - 8);
    for (let i = first; i < stack.length; i++) box(stack[i], i === 0 ? [30, 45, 52] : sk.c(stack[i].i));
    for (const f of fx) { // perfect ring
      f.t += dt; const g = f.t * 40, a = 1 - f.t / 0.5; if (a <= 0) continue;
      const y = f.y + LH;
      const pts = [P(f.x - g, y, f.z - g), P(f.x + f.w + g, y, f.z - g), P(f.x + f.w + g, y, f.z + f.d + g), P(f.x - g, y, f.z + f.d + g)];
      cx.strokeStyle = `rgba(255,255,255,${a})`; cx.lineWidth = 3;
      cx.beginPath(); cx.moveTo(pts[0][0], pts[0][1]); pts.forEach((p) => cx.lineTo(p[0], p[1])); cx.closePath(); cx.stroke();
    }
    fx = fx.filter((f) => f.t < 0.5);
    if (cur && state === "play") box(cur, sk.c(cur.i));
    for (const p of debris) if (!p.back) box(p, sk.c(p.i), 0.95);
    cx.restore();
    requestAnimationFrame(frame);
  }

  // ---------- UI ----------
  function updCoins() { $("coins").textContent = S.coins; }
  window.toast = function (t) { const e = $("toast"); e.textContent = t; e.classList.add("on"); clearTimeout(e._t); e._t = setTimeout(() => e.classList.remove("on"), 2200); };
  const today = () => new Date().toISOString().slice(0, 10);
  function updGift() { $("btnGift").innerHTML = S.day === today() ? "🎁 هدية اليوم ✓" : '🎁 هدية اليوم<span class="dot"></span>'; }
  function gift() {
    if (S.day === today()) return toast("خدت هدية النهارده.. تعالى بكرة 😉");
    const y = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
    S.streak = S.day === y ? S.streak + 1 : 1; S.day = today();
    const n = 20 + Math.min(S.streak - 1, 6) * 10;
    S.coins += n; save(); updCoins(); updGift(); sCoin();
    toast(`🎁 +${n} عملة` + (S.streak > 1 ? ` · يوم ${S.streak} ورا بعض 🔥` : ""));
  }
  function share() {
    const text = S.best > 0 ? `بنيت هرم ${S.best} دور في لعبة «ابني الهرم» 🔺 تقدر تعلى عليا؟` : "جرّب لعبة «ابني الهرم» 🔺 ضغطة واحدة وهتدمنها";
    if (navigator.share) navigator.share({ title: "ابني الهرم", text, url: URL_GAME }).catch(() => {});
    else open("https://wa.me/?text=" + encodeURIComponent(text + "\n" + URL_GAME), "_blank");
  }

  function drawSwatch(c, s) {
    const x = c.getContext("2d"); c.width = c.height = 128;
    const P2 = (a, b, h) => [64 + (a - b) * 0.866 * 0.9, 74 + (a + b) * 0.25 * 0.9 * 2 - h];
    for (let i = 0; i < 4; i++) {
      const col = s.c(i * 3 + 1), y0 = i * 16, r = 34 - i * 4;
      const q = (pts, f) => { x.beginPath(); x.moveTo(...pts[0]); pts.slice(1).forEach((p) => x.lineTo(...p)); x.closePath(); x.fillStyle = f; x.fill(); };
      const A = P2(-r, -r, y0 + 16), B = P2(r, -r, y0 + 16), C = P2(r, r, y0 + 16), D = P2(-r, r, y0 + 16), Cb = P2(r, r, y0), Db = P2(-r, r, y0), Bb = P2(r, -r, y0);
      q([D, C, Cb, Db], hsl(col, -6)); q([B, C, Cb, Bb], hsl(col, -18)); q([A, B, C, D], hsl(col, 8));
    }
  }
  function renderShop() {
    const box2 = $("skins"); box2.innerHTML = "";
    for (const s of SKINS) {
      const own = S.owned.includes(s.id), el = document.createElement("button");
      el.className = "skin" + (S.skin === s.id ? " sel" : "") + (own ? "" : " lock");
      const c = document.createElement("canvas"); drawSwatch(c, s); el.appendChild(c);
      el.insertAdjacentHTML("beforeend", `${s.name}<small>${S.skin === s.id ? "✓ مختار" : own ? "اختار" : `<span class="coin"></span> ${s.price}`}</small>`);
      el.onclick = () => {
        if (own) { S.skin = s.id; save(); renderShop(); return; }
        if (S.coins < s.price) return toast(`محتاج ${s.price - S.coins} عملة كمان 💰`);
        S.coins -= s.price; S.owned.push(s.id); S.skin = s.id; save(); updCoins(); sCoin(); renderShop(); toast("✨ مبروك الشكل الجديد");
      };
      box2.appendChild(el);
    }
  }

  let paused = false;
  Ads.hooks(() => { paused = true; if (AC) AC.suspend(); }, () => { paused = false; if (AC && S.snd) AC.resume(); });

  $("play").onclick = start;
  $("again").onclick = () => { if (S.games % 2 === 0) Ads.interstitial("replay", start); else start(); };
  $("btnHome").onclick = () => Ads.interstitial("home", home);
  $("btnCont").onclick = () => Ads.rewarded("continue", (ok) => ok && cont());
  $("btnDouble").onclick = () => Ads.rewarded("double", (ok) => {
    if (!ok) return; S.coins += runCoins; save(); updCoins(); sCoin();
    $("oCoins").textContent = runCoins * 2; $("btnDouble").disabled = true; toast(`💰 +${runCoins} عملة زيادة`);
  });
  $("btnFree").onclick = () => Ads.rewarded("coins", (ok) => { if (!ok) return; S.coins += 30; save(); updCoins(); sCoin(); renderShop(); toast("💰 +30 عملة"); });
  $("btnShop").onclick = () => { renderShop(); $("shop").classList.remove("hide"); };
  $("shopX").onclick = () => $("shop").classList.add("hide");
  $("shop").onclick = (e) => { if (e.target.id === "shop") $("shop").classList.add("hide"); };
  $("btnGift").onclick = gift;
  $("btnShare").onclick = share; $("btnShareHome").onclick = share;
  const sndIcon = () => ($("btnSnd").textContent = S.snd ? "🔊" : "🔇");
  $("btnSnd").onclick = () => { S.snd = S.snd ? 0 : 1; save(); sndIcon(); tone(660, 0.1); };
  sndIcon();

  // tap anywhere to drop the stone
  addEventListener("pointerdown", (e) => { if (state === "play" && !paused && e.target === cv) { e.preventDefault(); place(); } }, { passive: false });
  addEventListener("keydown", (e) => {
    if (e.code !== "Space" && e.code !== "Enter") return;
    e.preventDefault();
    if (state === "play") place(); else if (state === "home" && $("shop").classList.contains("hide")) start();
  });

  window._dbg = { place, get state() { return state; }, get score() { return score; }, S, perfect() { const t = stack[stack.length - 1]; cur[axis] = t[axis]; place(); } };
  home(); updCoins();
  requestAnimationFrame(frame);
})();
