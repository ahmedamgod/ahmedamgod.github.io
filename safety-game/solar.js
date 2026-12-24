// Safety Hero — 3D solar-plant site (desert), open world with missions.
// The player is the HSE officer: drives the pickup from the camp (asphalt + fog 80, desert track 60, perimeter 40, site 20),
// then plays missions (TBT + permit with RA/MS, new-equipment inspection, patrol, near-miss report, heat stress, evacuation
// drill, permit closure) while catching violations in 6 blocks + the admin area. Hitting a worker = accident (ambulance comes).
// Exports startSolar({tone,sfx,buzz,onEnd,onExit}) -> {stop, back, _dbg}.
import * as THREE from './lib/three.module.min.js';
import { animePerson, animeHelmet, animeLOD, animeWalk, animeStill, animeRest } from './chars.js?v=39';
import { makeSound, makeLife, makeVoice, vHave } from './audio.js?v=39';

const OK = 'سليم – مفيش مخالفة ✅';
const DOC_OK = 'سليمة ✅ – ادّيها استيكر Inspected وتشتغل';
const DOC_BAD = 'مخالفة ⛔ – توقف وتطلع من مكان الشغل لحد ما المشكلة تتحل';
const ACT = 'تصرف غير آمن (Unsafe Act)', COND = 'ظرف غير آمن (Unsafe Condition)';

export async function startSolar(o) {
  try { await document.fonts.load('800 40px Cairo'); } catch (e) {}
  const { tone = () => {}, sfx = {}, buzz = () => {}, onEnd = () => {}, onExit = () => {} } = o;
  const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const S = k => sfx[k] && sfx[k]();
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const DN = [1, 2, 3].includes(+o.day) ? +o.day : 1;
  const DAY = {
    1: { work: 'تسوية ودق بايلات وتركيب ألواح', eq: 'loader', fixed: [], mis: ['arrive', 'permit', 'equip', 'patrol', 'nearmiss', 'heat', 'drill', 'close'],
      tbt: [['المعدات الثقيلة والنقط العميا، والإجهاد الحراري، وشيل الألواح صح', 1], ['السلامة في المطبخ', 0], ['الشغل على السقالات العالية', 0]],
      q2: ['في الـ Risk Assessment، أقوى طريقة للتحكم في الخطر هي…', [['إزالة الخطر نفسه (Elimination)', 1], ['المهمات الشخصية PPE', 0], ['لوحات تحذيرية', 0]], 'ترتيب التحكم (Hierarchy of controls): إزالة ← استبدال ← حلول هندسية ← إجراءات إدارية ← PPE. يعني الـ PPE آخر خط دفاع مش أوله.'], att: [] },
    2: { work: 'رفع الهياكل والمعدات بالونش، وتوصيل كابلات الإنفرتر، وقص الحديد', eq: 'crane', fixed: ['trench', 'jerry', 'litter', 'cardboard', 'socket'], mis: ['arrive', 'permit', 'equip', 'patrol', 'spill', 'fire', 'close'],
      tbt: [['الرفع الآمن (خطة الرفع وممنوع الوقوف تحت الحمل)، والعزل الكهربي LOTO، والشغل الساخن', 1], ['شرب الشاي في البريك', 0], ['تنضيف الألواح بالمية', 0]],
      q2: ['قبل أي رفعة بالونش، إيه أهم ورقة؟', [['خطة الرفع (Lifting plan) ومعاها شهادات الونش والسلينج', 1], ['فاتورة إيجار الونش', 0], ['رخصة العربية الملاكي', 0]], 'خطة الرفع فيها: وزن الحمل، نصف القطر، جدول الأحمال، مكان الونش والقواعد، والسلينج المستخدم، ومين الريجر. والرفعة الحرجة محتاجة خطة معتمدة.'],
      att: [['خطة الرفع (Lifting plan)', 1], ['تصريح الشغل الساخن (Hot work) للقص', 1]] },
    3: { work: 'حفر خنادق الكابلات، وتشغيل المولد، وتنضيف الألواح', eq: 'excavator', fixed: ['jerry', 'opendoor', 'height', 'pile', 'smoke', 'drum', 'socket', 'gascan'], mis: ['arrive', 'permit', 'equip', 'patrol', 'firstaid', 'storm', 'close'],
      tbt: [['الحفر الآمن والكابلات المدفونة، والإجهاد الحراري والعواصف الترابية', 1], ['الشغل على السقالات العالية', 0], ['السلامة في المكتب', 0]],
      q2: ['قبل ما الحفار يبدأ يحفر جنب كابلات، لازم…', [['رسومات الخدمات المدفونة وكشف بالجهاز وتصريح حفر، والحفر اليدوي قرب الكابلات', 1], ['الحفار يحفر بسرعة قبل الحر', 0], ['نحفر الأول ونشوف', 0]], 'ضرب كابل مدفون ممكن يكهرب السواق أو يولّع. الكشف (Cable detector) والحفر اليدوي قرب الخدمات أساسيين.'],
      att: [['تصريح الحفر ورسومات الخدمات المدفونة', 1], ['خطة الطوارئ للعواصف الترابية', 1]] },
  }[DN];
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };

  // ---------------- DOM ----------------
  const root = document.createElement('div');
  root.id = 'world'; root.className = 'solar driving';
  root.innerHTML = `
    <div class="w-stage"></div><div class="w-vig"></div><div class="w-fog"></div>
    <div class="w-hp"><b>🦺 مسؤول السلامة</b><div class="w-hpbar"><i></i></div></div>
    <div class="w-obj"><span id="w-count">⚠️ 0/0</span><span id="w-mine">🚫 0</span><span id="w-time">00:00</span></div>
    <div class="w-mis"><b></b><small></small></div>
    <canvas class="w-map" width="260" height="260"></canvas>
    <button class="w-pause" aria-label="pause">II</button>
    <div class="w-speed"><button class="w-lim" aria-label="limiter"><b>80</b></button><div class="w-kmh"><b>0</b><small>km/h</small></div><div class="w-zone"></div></div>
    <div class="w-warn"></div><div class="w-msg"></div>
    <div class="w-joy"><i></i></div>
    <button class="w-act">🔍<span>افحص</span></button>
    <button class="w-car">🚗<span>انزل</span></button>
    <button class="w-light">💡<span>النور</span></button>
    <button class="w-brk">⏹<span>فرامل</span></button>
    <button class="w-gas">▲<span>بنزين</span></button>
    <div class="w-panel"></div>`;
  document.body.appendChild(root); document.body.classList.add('in-world');
  const $ = s => root.querySelector(s);
  const panel = $('.w-panel'), warnEl = $('.w-warn'), msgEl = $('.w-msg'), actBtn = $('.w-act'), carBtn = $('.w-car'), lightBtn = $('.w-light'), vig = $('.w-vig'), mapEl = $('.w-map');

  // ---------------- three ----------------
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  $('.w-stage').appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, 1, .2, 1200);
  const cv = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const skyTex = cv(2, 256, (x) => { const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#1d6fd6'); g.addColorStop(.55, '#6aaeee'); g.addColorStop(1, '#ece4d4'); x.fillStyle = g; x.fillRect(0, 0, 2, 256); });
  const FOG_COL = new THREE.Color(0xc9d3da), CLEAR_FOG = new THREE.Color(0xe8dfcd), DUST_COL = new THREE.Color(0xd2a066);
  scene.background = skyTex;
  scene.fog = new THREE.Fog(0xe8dfcd, 140, 380);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb08a58, 1.25));
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.3);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 200 }); sun.shadow.bias = -.0006;
  scene.add(sun, sun.target);

  const MC = {};
  const mat = c => MC[c] || (MC[c] = new THREE.MeshLambertMaterial({ color: c }));
  const basic = c => MC['b' + c] || (MC['b' + c] = new THREE.MeshBasicMaterial({ color: c }));
  const GLASS = new THREE.MeshLambertMaterial({ color: 0x8ec9ec, transparent: true, opacity: .55 });
  function mesh(geo, m, x, y, z, parent = scene, shadow = true) { const me = new THREE.Mesh(geo, typeof m === 'number' ? mat(m) : m); me.position.set(x, y, z); me.castShadow = shadow; me.receiveShadow = true; parent.add(me); return me; }
  const box = (w, h, d, c, x, y, z, p, s) => mesh(new THREE.BoxGeometry(w, h, d), c, x, y, z, p, s);
  const cyl = (r1, r2, h, c, x, y, z, p, seg = 14) => mesh(new THREE.CylinderGeometry(r1, r2, h, seg), c, x, y, z, p);
  function wheel(r, w, x, y, z, p) { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g);
    const t = mesh(new THREE.CylinderGeometry(r, r, w, 18), 0x1b1b1b, 0, 0, 0, g); t.rotation.z = Math.PI / 2;
    const h = mesh(new THREE.CylinderGeometry(r * .55, r * .55, w + .03, 12), 0xc9ccd1, 0, 0, 0, g, false); h.rotation.z = Math.PI / 2;
    const hb = mesh(new THREE.CylinderGeometry(r * .18, r * .18, w + .06, 8), 0x4b5563, 0, 0, 0, g, false); hb.rotation.z = Math.PI / 2;
    return g; }
  const nc = m => { m.userData.nc = true; return m; };

  // instanced helpers (posts, cones, piles, tubes, tables) — built once at the end
  const INST = { post: [], cone: [], pile: [], tube: [], table: [] };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e3 = new THREE.Euler(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3(1, 1, 1);
  const put = (k, x, y, z, ry = 0, rx = 0) => INST[k].push([x, y, z, ry, rx]);
  const tapeM = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  function tapeLine(x1, z1, x2, z2, step = 6, col) { const len = Math.hypot(x2 - x1, z2 - z1), n = Math.max(1, Math.round(len / step)); for (let i = 0; i <= n; i++) { const t = i / n; put('post', x1 + (x2 - x1) * t, .55, z1 + (z2 - z1) * t); }
    const m = new THREE.Mesh(new THREE.BoxGeometry(len, .07, .02), col ? basic(col) : tapeM); m.position.set((x1 + x2) / 2, 1, (z1 + z2) / 2); m.rotation.y = -Math.atan2(z2 - z1, x2 - x1); scene.add(nc(m)); }
  function tapeRect(x1, z1, x2, z2, step = 5, col) { tapeLine(x1, z1, x2, z1, step, col); tapeLine(x2, z1, x2, z2, step, col); tapeLine(x2, z2, x1, z2, step, col); tapeLine(x1, z2, x1, z1, step, col); }
  const coneRing = (x, z, r, n = 12) => { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; put('cone', x + Math.cos(a) * r, .35, z + Math.sin(a) * r); } };

  // ---------------- terrain ----------------
  const sandT = cv(256, 256, (x, w, h) => { x.fillStyle = '#d9b884'; x.fillRect(0, 0, w, h); for (let i = 0; i < 3000; i++) { const r = Math.random(); x.fillStyle = r < .33 ? 'rgba(140,100,55,.22)' : r < .66 ? 'rgba(255,240,210,.25)' : 'rgba(60,45,30,.22)'; x.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2); } for (let i = 0; i < 18; i++) { x.strokeStyle = 'rgba(170,130,80,.25)'; x.lineWidth = 2; x.beginPath(); const y0 = Math.random() * h; x.moveTo(0, y0); for (let k = 0; k <= w; k += 16) x.lineTo(k, y0 + Math.sin(k / 9) * 3); x.stroke(); } });
  sandT.wrapS = sandT.wrapT = THREE.RepeatWrapping; sandT.repeat.set(320, 320);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(4400, 4400), new THREE.MeshLambertMaterial({ map: sandT }));
  ground.rotation.x = -Math.PI / 2; ground.position.z = 600; ground.receiveShadow = true; scene.add(nc(ground));
  const dune = (x, z, s, h) => { const m = mesh(new THREE.SphereGeometry(1, 18, 10), 0xd6b27b, x, 0, z, scene, false); m.scale.set(s, h, s * (.6 + Math.random() * .8)); m.rotation.y = Math.random() * 3; nc(m); };
  for (let i = 0; i < 110; i++) { const x = (Math.random() < .5 ? -1 : 1) * (60 + Math.random() * 700), z = -500 + Math.random() * 2100; if (z < 280 && Math.abs(x) < 300) continue; dune(x, z, 15 + Math.random() * 45, 2 + Math.random() * 8); }
  const cloudT = cv(128, 128, (x) => { for (let i = 0; i < 9; i++) { const g = x.createRadialGradient(64, 64, 0, 64, 64, 40 + Math.random() * 20); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.arc(64 + (Math.random() - .5) * 50, 66 + (Math.random() - .5) * 26, 40, 0, 7); x.fill(); } });
  const clouds = [];
  for (let i = 0; i < 24; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudT, fog: false, transparent: true, depthWrite: false })); const sc = 120 + Math.random() * 160; s.scale.set(sc, sc * .5, 1); s.position.set((Math.random() - .5) * 1800, 170 + Math.random() * 120, 600 + (Math.random() - .5) * 2200); scene.add(s); clouds.push(s); }

  // ---------------- roads ----------------
  const ROUTE_ASPH = [[0, 1510], [0, 1150]];
  const ROUTE_TRACK = [[0, 1150], [24, 1060], [-22, 960], [28, 860], [-12, 760], [20, 660], [-26, 560], [10, 460], [0, 385], [0, 250]];
  const SITE_ROADS = [[[0, 250], [0, -235]], [[-195, 165], [245, 165]], [[-190, 10], [190, 10]], [[-190, -112], [190, -112]]];
  const asphT = cv(64, 256, (x, w, h) => { x.fillStyle = '#4b5058'; x.fillRect(0, 0, w, h); for (let i = 0; i < 400; i++) { x.fillStyle = `rgba(255,255,255,${Math.random() * .08})`; x.fillRect(Math.random() * w, Math.random() * h, 1, 1); } x.fillStyle = '#f5f5f5'; x.fillRect(30, 0, 4, 120); x.fillStyle = '#e5e7eb'; x.fillRect(2, 0, 3, h); x.fillRect(w - 5, 0, 3, h); });
  const trackT = cv(64, 128, (x, w, h) => { x.fillStyle = '#c9a571'; x.fillRect(0, 0, w, h); for (let i = 0; i < 300; i++) { x.fillStyle = `rgba(90,60,30,${Math.random() * .25})`; x.fillRect(Math.random() * w, Math.random() * h, 2, 2); } x.fillStyle = 'rgba(120,85,45,.35)'; x.fillRect(12, 0, 8, h); x.fillRect(44, 0, 8, h); });
  const siteRoadT = cv(64, 64, (x, w, h) => { x.fillStyle = '#e3cb9d'; x.fillRect(0, 0, w, h); for (let i = 0; i < 200; i++) { x.fillStyle = `rgba(120,90,50,${Math.random() * .2})`; x.fillRect(Math.random() * w, Math.random() * h, 2, 2); } });
  function ribbon(pts, w, tex, y, repLen) {
    for (let i = 0; i < pts.length - 1; i++) {
      const [x1, z1] = pts[i], [x2, z2] = pts[i + 1], len = Math.hypot(x2 - x1, z2 - z1), t = tex.clone(); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, len / repLen);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, len + w * .6), new THREE.MeshLambertMaterial({ map: t }));
      m.rotation.x = -Math.PI / 2; m.rotation.z = Math.atan2(x2 - x1, z2 - z1) + Math.PI; m.position.set((x1 + x2) / 2, y, (z1 + z2) / 2); m.receiveShadow = true; scene.add(nc(m));
    }
  }
  ribbon(ROUTE_ASPH, 10, asphT, .03, 24); ribbon(ROUTE_TRACK, 8, trackT, .025, 14);
  SITE_ROADS.forEach((r, i) => ribbon(r, 9, siteRoadT, .028 + i * .001, 9));

  // ---------------- signs (text auto-fits the board) ----------------
  function signT(lines, bg, fg, W = 512, H = 256) {
    return cv(W, H, (x) => { x.fillStyle = bg; x.fillRect(0, 0, W, H); x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = Math.max(6, H * .035); x.strokeRect(10, 10, W - 20, H - 20); x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
      const n = lines.length, rowH = (H - 30) / n;
      lines.forEach((t, i) => { let fs = Math.min(rowH * (i === 0 ? .78 : .58), H * .55); x.font = `800 ${fs}px Cairo, sans-serif`; while (x.measureText(t).width > W - 60 && fs > 8) { fs -= 2; x.font = `800 ${fs}px Cairo, sans-serif`; } x.fillText(t, W / 2, 15 + rowH * (i + .55)); }); });
  }
  function board(lines, bg, fg, x, z, ry, w, h, post = 1.4) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
    const sm = new THREE.MeshBasicMaterial({ map: signT(lines, bg, fg, 512, Math.max(64, Math.round(512 * h / w))) });
    for (const sd of [1, -1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), sm); p.position.set(0, post + h / 2, .045 * sd); if (sd < 0) p.rotation.y = Math.PI; g.add(p); }
    box(w + .12, h + .12, .06, 0x475569, 0, post + h / 2, 0, g); for (const sx of [-1, 1]) box(.1, post + h, .1, 0x64748b, sx * (w / 2 - .25), (post + h) / 2, 0, g);
    return g;
  }
  const limTex = n => cv(128, 128, (x) => { x.fillStyle = '#fff'; x.beginPath(); x.arc(64, 64, 60, 0, 7); x.fill(); x.lineWidth = 14; x.strokeStyle = '#dc2626'; x.beginPath(); x.arc(64, 64, 52, 0, 7); x.stroke(); x.fillStyle = '#111'; x.font = '900 52px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(n, 64, 68); });
  function speedSign(n, x, z) { const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g); box(.1, 2.2, .1, 0x9ca3af, 0, 1.1, 0, g); const dm = new THREE.MeshBasicMaterial({ map: limTex(n) }); for (const sd of [1, -1]) { const d = new THREE.Mesh(new THREE.CircleGeometry(.6, 24), dm); d.position.set(0, 2.55, .05 * sd); if (sd < 0) d.rotation.y = Math.PI; g.add(d); } }
  speedSign(80, 7, 1490); speedSign(40, 7, 1462); speedSign(60, 7, 1140);
  board(['شبورة قدامك', 'السرعة 40 كم/س وشغّل النور'], '#facc15', '#111', -8, 1462, 0, 3.6, 1.4); speedSign(40, 7, 380); speedSign(20, 9, 256);
  board(['مدق الموقع', 'السرعة القصوى 60 كم/س'], '#1e40af', '#fff', -8, 1140, 0, 3.6, 1.4);
  board(['حرم الموقع', 'السرعة القصوى 40 كم/س'], '#facc15', '#111', -8, 380, 0, 3.6, 1.4);
  board(['محطة الطاقة الشمسية', 'السرعة جوه الموقع 20 كم/س'], '#15803d', '#fff', -13, 258, 0, 6, 2, 1.8);
  board(['العربيات عليها جهاز تتبع IVMS', 'التزم بالسرعة وحزام الأمان'], '#334155', '#fff', -8, 1470, 0, 4, 1.4);
  board(['الكامب – سكن العمال', 'السرعة 20 كم/س'], '#334155', '#fff', -7, 1468, 0, 3.4, 1.2);

  // ---------------- people ----------------
  function person(o = {}) { const g = animePerson(THREE, Object.assign({ skin: 0xb57a52, vest: 0xd4f000, addEar }, o)); scene.add(g); return g; }
  function addEar(head) { for (const s of [-1, 1]) { const e = cyl(.075, .075, .07, 0xdc2626, s * .18, 0, 0, head, 10); e.rotation.z = Math.PI / 2; } const b = box(.4, .04, .05, 0xdc2626, 0, .17, 0, head, false); return b; }
  function addHelmet(p, helmet = 0xffc21a) { animeHelmet(THREE, p, helmet); }
  const walkAnim = animeWalk;
  const poses = {
    idle: (p, t) => { p.userData.arms[0].rotation.x = Math.sin(t * 1.3 + p.userData.ph) * .06; },
    talk: (p, t) => { const u = p.userData; u.arms[1].rotation.x = -.8 + Math.sin(t * 3 + u.ph) * .4; u.arms[1].rotation.z = .2; },
    wave: (p, t) => { const u = p.userData; u.arms[1].rotation.z = 2.6 + Math.sin(t * 5) * .4; },
    smoke: (p, t) => { const u = p.userData; u.arms[1].rotation.x = -2.3 + Math.max(0, Math.sin(t * .9)) * .9; u.arms[1].rotation.z = .35; },
    flags: (p, t) => { const u = p.userData; u.arms[0].rotation.z = -.5 - Math.max(0, Math.sin(t * 1.5 + 1)) * 1.1; u.arms[1].rotation.z = .4 + Math.max(0, Math.sin(t * 1.5)) * 1.2; },
    survey: (p) => { const u = p.userData; u.arms[0].rotation.x = u.arms[1].rotation.x = -.9; },
    work: (p, t) => { const u = p.userData; u.arms[0].rotation.x = -1.3 + Math.sin(t * 4 + u.ph) * .15; u.arms[1].rotation.x = -1.3 + Math.cos(t * 4 + u.ph) * .15; },
    pour: (p, t) => { const u = p.userData; u.arms[0].rotation.x = u.arms[1].rotation.x = -1.1 + Math.sin(t) * .1; },
    rope: (p, t) => { const u = p.userData; u.arms[0].rotation.x = u.arms[1].rotation.x = -1.5 + Math.sin(t * 1.4) * .1; },
    sit: (p, t) => { const u = p.userData; u.legs.forEach(l => l.rotation.x = -1.5); u.knees.forEach(k => k.rotation.x = 1.5); u.head.rotation.z = Math.sin(t * .7 + u.ph) * .06; u.arms.forEach((a, i) => { a.rotation.x = -.55; a.rotation.z = i ? .12 : -.12; }); },
    dizzy: (p, t) => { const u = p.userData; u.legs.forEach(l => l.rotation.x = -1.5); u.knees.forEach((k, i) => k.rotation.x = i ? 1.9 : 1.2); u.head.rotation.z = Math.sin(t * 1.2) * .25; u.arms[1].rotation.x = -2.6; u.arms[1].rotation.z = .5; },
    lie: () => {},
    eat: (p, t) => { const u = p.userData; u.legs.forEach(l => l.rotation.x = -1.5); u.knees.forEach(k => k.rotation.x = 1.5); u.arms[1].rotation.x = -1.3 + Math.max(0, Math.sin(t * 2.5 + u.ph)) * .5; u.arms[0].rotation.x = -.9; },
    scared: (p) => { const u = p.userData; u.arms[0].rotation.x = u.arms[1].rotation.x = -2.4; u.arms[0].rotation.z = -.4; u.arms[1].rotation.z = .4; },
  };
  const SEATED = { sit: 1, dizzy: 1, eat: 1 };
  const npcs = [];   // {p, pose, kind:'pose'} or walkers {g, ps, path, i, dir, speed, kind:'walk'}
  const humans = []; // hittable people standing in the scene: {p, n, alive}
  const worker = (opts, x, y, z, ry, pose, hit = true) => { const p = person(opts); p.position.set(x, y, z); p.rotation.y = ry; const n = { p, pose, kind: 'pose' }; npcs.push(n); if (hit) humans.push({ p, n, alive: true }); return p; };
  const walker = (opts, path, speed = 1.3) => { const p = person(opts); p.position.set(path[0][0], 0, path[0][1]); const n = { g: p, ps: [p], path, i: 1, dir: 1, speed, kind: 'walk' }; npcs.push(n); humans.push({ p, n, alive: true }); return n; };
  const faceTo = (p, x, z) => { p.rotation.y = Math.atan2(x - p.position.x, z - p.position.z); };
  const npcOf = p => npcs.find(n => n.p === p || n.g === p);
  // scripted walks (corrections after an observation): goTo(person, [[x,z],...], speed, onArrive)
  const trips = [];
  function goTo(p, pts, sp = 1.8, cb) { const n = npcOf(p); if (n) n.walking = true; trips.push({ p, pts: pts.slice(), sp, cb, n }); }
  function updTrips(dt) {
    for (let i = trips.length - 1; i >= 0; i--) { const t = trips[i], p = t.p.position, [tx, tz] = t.pts[0], dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
      if (d < .15) { t.pts.shift(); if (!t.pts.length) { trips.splice(i, 1); if (t.n) t.n.walking = false; animeRest(t.p); t.p.userData.legs.forEach(l => l.rotation.x = 0); if (t.p.userData.knees) t.p.userData.knees.forEach(k => k.rotation.x = 0); t.cb && t.cb(); } continue; }
      const s = Math.min(d, t.sp * dt); p.x += dx / d * s; p.z += dz / d * s; const ty = Math.atan2(dx, dz); t.p.rotation.y += Math.atan2(Math.sin(ty - t.p.rotation.y), Math.cos(ty - t.p.rotation.y)) * Math.min(1, dt * 8); walkAnim(t.p, dt, t.sp); }
  }

  // ---------------- machines ----------------
  const CAT = 0xf2b310, CATD = 0x2a2a2a;
  const lamps = [];
  const solids = []; // circles {x,z,r,g}
  const addSolid = (x, z, r, g) => { const s = { x, z, r, g }; solids.push(s); return s; };
  function beacon(g, x, y, z) { const l = new THREE.Mesh(new THREE.CylinderGeometry(.1, .13, .2, 10), basic(0xff8a00)); l.position.set(x, y, z); g.add(l); lamps.push(l); }
  function exhaust(g, x, y, z) { cyl(.07, .07, 1, 0x222222, x, y, z, g, 8); cyl(.09, .07, .1, 0x111111, x, y + .5, z, g, 8); }
  function cab(g, x, y, z, w, h, d, col = CAT) {
    box(w + .12, .14, d + .12, col, x, y + h / 2 + .07, z, g);
    for (const [px, pz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(.1, h, .1, 0x1f2937, x + px * w / 2, y, z + pz * d / 2, g, false);
    box(w - .1, h - .12, .04, GLASS, x, y, z + d / 2, g, false); box(w - .1, h - .12, .04, GLASS, x, y, z - d / 2, g, false);
    box(.04, h - .12, d - .1, GLASS, x - w / 2, y, z, g, false); box(.04, h - .12, d - .1, GLASS, x + w / 2, y, z, g, false);
    box(.5, .7, .5, 0x111827, x, y - h / 2 + .4, z - .15, g, false);
  }
  function grader() { const g = new THREE.Group(); scene.add(g);
    box(2.3, 1.2, 2.6, CAT, 0, 1.55, -2.7, g); box(2.34, .3, 2.64, CATD, 0, .98, -2.7, g); for (let i = 0; i < 5; i++) box(.05, .8, .12, 0x333333, 1.17, 1.6, -3.4 + i * .3, g, false);
    box(2, .9, 1.8, CAT, 0, 1.55, -.9, g); cab(g, 0, 2.75, -.9, 1.8, 1.5, 1.6);
    box(.7, .55, 5.6, CAT, 0, 2.05, 2.4, g); box(1, .9, .9, CAT, 0, 1.65, 5.1, g); box(1.8, .25, .5, CATD, 0, 1.5, 5.6, g);
    box(.25, .9, .25, CAT, -.35, 1.4, 1.6, g); box(.25, .9, .25, CAT, .35, 1.4, 1.6, g);
    const bl = box(3.7, .65, .16, 0x6b7280, 0, .45, 1.6, g); bl.rotation.y = .25;
    wheel(.72, .5, -1.1, .72, 5.1, g); wheel(.72, .5, 1.1, .72, 5.1, g);
    for (const z of [-2, -3.4]) { wheel(.72, .5, -1.25, .72, z, g); wheel(.72, .5, 1.25, .72, z, g); }
    box(.5, .6, .9, 0x9ca3af, 1.25, 1.35, -1.9, g); // fuel tank
    exhaust(g, .65, 2.6, -3.3); beacon(g, 0, 3.7, -.9); return g; }
  function loader() { const g = new THREE.Group(); scene.add(g);
    box(2.4, 1.3, 4.2, CAT, 0, 1.55, -.6, g); box(2.42, .3, 4.22, CATD, 0, .95, -.6, g); box(2.3, 1.2, 1.3, CAT, 0, 1.6, -2.9, g); box(2.32, .5, .3, CATD, 0, 1.1, -3.55, g);
    cab(g, 0, 2.95, -.7, 1.8, 1.6, 1.7);
    for (const x of [-.8, .8]) { const a = box(.25, .3, 2.8, CAT, x, 1.8, 1.9, g); a.rotation.x = .2; }
    box(3, .18, 1.2, 0x5b6470, 0, .55, 3.4, g); box(3, 1.1, .16, 0x5b6470, 0, 1.05, 2.85, g); box(.14, 1, 1.1, 0x5b6470, -1.45, 1, 3.35, g); box(.14, 1, 1.1, 0x5b6470, 1.45, 1, 3.35, g);
    for (const z of [1.2, -2.1]) { wheel(.95, .62, -1.35, .95, z, g); wheel(.95, .62, 1.35, .95, z, g); }
    exhaust(g, .7, 2.6, -2.6); beacon(g, 0, 3.95, -.7); return g; }
  function roller() { const g = new THREE.Group(); scene.add(g);
    const d = cyl(1, 1, 2.2, 0x9ca3af, 0, 1, 2.2, g, 22); d.rotation.z = Math.PI / 2; box(2.5, .4, .7, CAT, 0, 2.15, 2.2, g); for (const s of [-1, 1]) box(.15, 1.4, 1.6, CAT, s * 1.2, 1.4, 2.2, g);
    box(2, 1.3, 2.8, CAT, 0, 1.5, -1.2, g); box(2.02, .3, 2.82, CATD, 0, .9, -1.2, g); cab(g, 0, 2.9, -1, 1.6, 1.5, 1.5);
    wheel(.85, .7, -1, .85, -1.9, g); wheel(.85, .7, 1, .85, -1.9, g); exhaust(g, .6, 2.5, -2.3); beacon(g, 0, 3.8, -1); return g; }
  function dozer() { const g = new THREE.Group(); scene.add(g);
    for (const x of [-1.25, 1.25]) { box(.8, 1, 4.2, 0x1f2937, x, .5, 0, g); for (let i = 0; i < 9; i++) box(.82, .08, .1, 0x111111, x, 1.02, -1.9 + i * .48, g, false); }
    box(2.2, 1.3, 3.6, CAT, 0, 1.65, -.2, g); cab(g, 0, 3.05, -.9, 1.7, 1.6, 1.6); box(3.8, 1.5, .3, 0x6b7280, 0, .95, 2.6, g);
    for (const x of [-1, 1]) { const a = box(.2, .2, 1.4, CAT, x, 1.1, 1.9, g); a.rotation.x = .3; } exhaust(g, .6, 2.7, .7); beacon(g, 0, 4, -.9); return g; }
  function excavator() { const g = new THREE.Group(); scene.add(g);
    for (const x of [-1.2, 1.2]) { box(.9, .8, 3.8, 0x1f2937, x, .4, 0, g); for (let i = 0; i < 8; i++) box(.92, .08, .1, 0x111111, x, .82, -1.7 + i * .48, g, false); }
    const up = new THREE.Group(); up.position.y = .9; g.add(up);
    box(2.6, 1.1, 3, CAT, 0, .55, -.3, up); box(2.5, .9, .8, 0x2a2a2a, 0, .5, -1.9, up); cab(up, -.65, 1.85, .6, 1.1, 1.5, 1.4);
    const boom = new THREE.Group(); boom.position.set(.6, 1.1, .9); boom.rotation.x = -.55; up.add(boom); box(.45, .55, 4, CAT, 0, 0, 2, boom);
    const st = new THREE.Group(); st.position.set(0, 0, 4); st.rotation.x = 1.8; boom.add(st); box(.35, .4, 2.6, CAT, 0, 0, 1.3, st); box(1, .7, .8, 0x374151, 0, -.1, 2.7, st);
    exhaust(up, .9, 1.4, -1.6); beacon(up, -.65, 2.75, .6); g.userData.up = up; return g; }
  function pileRig() { const g = new THREE.Group(); scene.add(g);
    for (const x of [-1, 1]) box(.7, .7, 3, 0x1f2937, x, .35, 0, g); box(2, 1, 2.4, 0xea580c, 0, 1.2, -.3, g); cab(g, -.45, 2.25, -.4, 1, 1.1, 1, 0xea580c);
    box(.35, 7.2, .35, 0x374151, 0, 4.3, 1.1, g); for (let i = 0; i < 6; i++) box(.4, .05, .05, 0x6b7280, 0, 1.5 + i * 1.1, 1.3, g, false);
    const ham = box(.6, 1.1, .6, 0x111827, 0, 6, 1.45, g); box(.12, 1.6, .12, 0x9ca3af, 0, 1.2, 1.45, g); g.userData.ham = ham; beacon(g, -.45, 2.95, -.4); return g; }
  function crane() { const g = new THREE.Group(); scene.add(g);
    box(2.4, .9, 8, 0xdc2626, 0, 1.2, 0, g); box(2.2, 1.4, 1.6, 0xdc2626, 0, 2.1, 3.3, g); box(1.9, .9, .05, GLASS, 0, 2.3, 4.12, g, false);
    for (const z of [2.6, .6, -1.4, -3]) { wheel(.6, .4, -1.15, .6, z, g); wheel(.6, .4, 1.15, .6, z, g); }
    for (const sx of [-1, 1]) for (const sz of [2.2, -3]) { box(1.6, .2, .2, 0x9ca3af, sx * 1.9, .9, sz, g); box(.5, .1, .5, 0x8b5a2b, sx * 2.7, .06, sz, g); }
    const up = new THREE.Group(); up.position.set(0, 1.8, -1.6); g.add(up); box(2.2, 1, 2.6, 0xf8fafc, 0, .3, 0, up); cab(up, .7, 1.2, .9, .8, 1, .9, 0xdc2626);
    const boom = new THREE.Group(); boom.position.set(0, .9, 0); boom.rotation.x = -.85; up.add(boom); box(.6, .6, 15, 0xfacc15, 0, 0, 7.5, boom);
    g.userData.up = up; g.userData.boom = boom; return g; }
  // double-cab pickup: extruded side profiles (real silhouette, wheel arches), tinted glass, chrome, alloy rims
  const PK = {};
  const pkMat = (k, f) => PK[k] || (PK[k] = f());
  const prof = (pts, depth, bevel = .05) => { const sh = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
    const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 6 }); g.translate(0, 0, -depth / 2); g.rotateY(-Math.PI / 2); return g; };
  const arch = (pts, zc, r, y0) => { for (let a = 0; a <= 12; a++) { const t = Math.PI - a / 12 * Math.PI; pts.push([zc + Math.cos(t) * r, y0 + Math.sin(t) * r]); } };
  const PKG = {};
  function pkGeo() { if (PKG.body) return PKG;
    const WF = 1.65, WR = -1.6, R = .56, Y0 = .5;
    // bottom edge from rear of cab forward over the front arch
    const lp = [[-1.02, 1.22], [-1.02, .52], [WF - R - .02, .52]]; arch(lp, WF, R, Y0); lp.push([2.5, .52], [2.62, .56], [2.66, .8], [2.6, 1.02], [2.42, 1.15], [1.32, 1.22]);
    PKG.body = prof(lp, 1.78, .06);
    const bp = [[-2.64, .58], [-2.64, 1.32], [-1.02, 1.32], [-1.02, .52]]; const tmp = []; arch(tmp, WR, R, Y0); tmp.reverse(); bp.push(...tmp, [-2.6, .52]);
    PKG.bedSide = prof(bp, .07, .025);
    PKG.cab = prof([[1.3, 1.2], [.72, 1.84], [.55, 1.9], [-.84, 1.93], [-.98, 1.86], [-1.0, 1.2]], 1.7, .06);
    PKG.win1 = prof([[1.18, 1.3], [.7, 1.8], [.08, 1.83], [.08, 1.3]], 1.86, 0);
    PKG.win2 = prof([[-.04, 1.3], [-.04, 1.84], [-.8, 1.86], [-.9, 1.32]], 1.86, 0);
    PKG.flare = (() => { const g = new THREE.TorusGeometry(R + .04, .07, 5, 14, Math.PI); g.scale(1, 1, 1.4); return g; })();
    PKG.tire = new THREE.CylinderGeometry(.46, .46, .32, 22); PKG.tire.rotateZ(Math.PI / 2);
    PKG.rim = new THREE.CylinderGeometry(.27, .27, .34, 16); PKG.rim.rotateZ(Math.PI / 2);
    PKG.spoke = new THREE.BoxGeometry(.35, .05, .46); PKG.hub = new THREE.CylinderGeometry(.07, .07, .36, 8); PKG.hub.rotateZ(Math.PI / 2);
    return PKG; }
  function pkWheel(g, x, z, rim, s) { const w = new THREE.Group(); w.position.set(x, .46, z); g.add(w);
    w.add(new THREE.Mesh(PKG.tire, pkMat('tire', () => new THREE.MeshLambertMaterial({ color: 0x161616 }))));
    const rm = new THREE.Mesh(PKG.rim, rim); w.add(rm); const hb = new THREE.Mesh(PKG.hub, pkMat('dark', () => new THREE.MeshLambertMaterial({ color: 0x2b2f36 }))); w.add(hb);
    for (let k = 0; k < 3; k++) { const sp = new THREE.Mesh(PKG.spoke, pkMat('dark', () => null)); sp.rotation.x = k * Math.PI / 3; sp.scale.x = .5; sp.position.x = s * .06; w.add(sp); }
    w.children.forEach(m => m.castShadow = true); return w; }
  function pickup(color = 0xf1f5f9) { const g = new THREE.Group(); scene.add(g); const G = pkGeo();
    const paint = pkMat('p' + color, () => new THREE.MeshPhongMaterial({ color, shininess: 90, specular: 0x5b6470 }));
    const glass = pkMat('glass', () => new THREE.MeshPhongMaterial({ color: 0x101a26, shininess: 140, specular: 0xbfd8f0 }));
    const chrome = pkMat('chrome', () => new THREE.MeshPhongMaterial({ color: 0xd9dde3, shininess: 160, specular: 0xffffff }));
    const black = pkMat('blk', () => new THREE.MeshLambertMaterial({ color: 0x1a1d22 }));
    const add = (geo, m, x = 0, y = 0, z = 0, sh = true) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.castShadow = sh; me.receiveShadow = sh; g.add(me); return me; };
    add(G.body, paint); add(G.cab, paint);
    add(G.win1, glass, 0, 0, 0, false); add(G.win2, glass, 0, 0, 0, false);
    const ws = add(new THREE.BoxGeometry(1.56, .86, .03), glass, 0, 1.57, 1.075, false); ws.rotation.x = -.83;
    add(new THREE.BoxGeometry(1.4, .42, .03), glass, 0, 1.6, -1.09, false);
    for (const x of [-.89, .89]) add(G.bedSide, paint, x, 0, 0);
    box(1.72, .06, 1.6, 0x26292e, 0, .97, -1.83, g, false); box(1.72, .4, .06, 0x26292e, 0, 1.14, -1.06, g, false);
    box(1.84, .7, .07, color, 0, .98, -2.63, g).material = paint; box(.5, .05, .04, 0x111827, 0, 1.2, -2.67, g, false);
    // front: grille, chrome bar, headlights, bumper, fog lights, plate
    box(1.1, .3, .05, 0x111317, 0, .98, 2.66, g, false); box(1.14, .05, .05, 0xd9dde3, 0, 1.05, 2.68, g, false).material = chrome; box(1.14, .05, .05, 0xd9dde3, 0, .9, 2.68, g, false).material = chrome;
    const hl = []; for (const x of [-.7, .7]) { box(.4, .16, .06, 0x2b2f36, x, 1.04, 2.6, g, false); hl.push(box(.3, .1, .05, 0xfef9c3, x, 1.05, 2.64, g, false)); }
    box(1.9, .24, .28, 0x2b2f36, 0, .66, 2.6, g); for (const x of [-.72, .72]) box(.14, .07, .04, 0xfef3c7, x, .66, 2.75, g, false); box(.5, .14, .02, 0xf8fafc, 0, .67, 2.75, g, false);
    // rear: bumper + step, tall tail lights, plate
    box(1.9, .2, .26, 0x9ca3af, 0, .58, -2.66, g).material = chrome; for (const x of [-.86, .86]) { box(.1, .42, .06, 0xb91c1c, x, 1.08, -2.66, g, false); box(.1, .12, .06, 0xf1f5f9, x, .86, -2.66, g, false); }
    box(.5, .14, .02, 0xf8fafc, 0, .86, -2.69, g, false);
    // sides: fender flares, door gaps, handles, mirrors, side steps, mud flaps
    for (const sx of [-1, 1]) { for (const z of [1.65, -1.6]) { const f = add(G.flare, black, sx * .9, .5, z, false); f.rotation.y = Math.PI / 2; }
      for (const z of [1.26, .06, -.98]) box(.02, .86, .02, 0x111827, sx * .905, 1.48, z, g, false).material = black;
      for (const z of [.86, -.3]) box(.03, .04, .18, 0xd9dde3, sx * .92, 1.3, z, g, false).material = chrome;
      box(.16, .14, .1, 0x111827, sx * 1.02, 1.62, 1.18, g, false).material = paint; box(.05, .13, .2, 0x111827, sx * .94, 1.56, 1.2, g, false).material = black;
      box(.16, .05, 2.2, 0x2b2f36, sx * .98, .52, .05, g, false).material = black; box(.04, .22, .04, 0x2b2f36, sx * .98, .5, -1.08, g, false).material = black; }
    cyl(.012, .012, .6, 0x111827, .7, 2.2, .3, g, 4);
    for (const z of [1.65, -1.6]) for (const sx of [-1, 1]) pkWheel(g, sx * .92, z, chrome, sx);
    g.userData.hl = hl; return g; }
  function tanker(col, label) { const g = new THREE.Group(); scene.add(g);
    box(2.3, .5, 7, 0x374151, 0, .9, 0, g); box(2.3, 1.7, 1.8, 0xf8fafc, 0, 2, 2.6, g); box(2.1, .8, .05, GLASS, 0, 2.4, 3.52, g, false); const t = cyl(1.1, 1.1, 4.6, col, 0, 2.3, -.9, g, 18); t.rotation.x = Math.PI / 2;
    if (label) { const lt = new THREE.MeshBasicMaterial({ map: signT([label], '#ffffff', '#b91c1c', 320, 90) }); for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(2.8, .8), lt); p.position.set(s * 1.13, 2.3, -.9); p.rotation.y = s * Math.PI / 2; g.add(p); } }
    for (const z of [2.5, -1.4, -2.6]) { wheel(.55, .4, -1.15, .55, z, g); wheel(.55, .4, 1.15, .55, z, g); } beacon(g, 0, 2.95, 2.6); return g; }
  function ambulance() { const g = new THREE.Group(); scene.add(g);
    box(2.1, 2.1, 3.8, 0xf8fafc, 0, 1.65, -.7, g); box(2.05, 1.4, 1.7, 0xf8fafc, 0, 1.3, 2.05, g); box(1.9, .6, .05, GLASS, 0, 1.75, 2.92, g, false);
    box(2.12, .25, 3.82, 0xdc2626, 0, 1.3, -.7, g, false); box(2.07, .2, 1.72, 0xdc2626, 0, 1.1, 2.05, g, false);
    const lt = new THREE.MeshBasicMaterial({ map: signT(['إسعاف'], '#ffffff', '#dc2626', 256, 90) }); for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(2.2, .75), lt); p.position.set(s * 1.065, 2.1, -.7); p.rotation.y = s * Math.PI / 2; g.add(p); }
    const L = [box(.5, .18, .3, 0xdc2626, -.5, 2.8, -.2, g, false), box(.5, .18, .3, 0x2563eb, .5, 2.8, -.2, g, false)];
    L[0].material = basic(0xff2020); L[1].material = basic(0x2563eb);
    for (const z of [1.9, -1.7]) { wheel(.48, .36, -.98, .48, z, g); wheel(.48, .36, .98, .48, z, g); }
    g.userData.L = L; return g; }
  function container(x, z, ry, col) { const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g); const ct = cv(128, 64, (c, w, h) => { c.fillStyle = col; c.fillRect(0, 0, w, h); for (let i = 0; i < w; i += 6) { c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(i, 0, 2, h); } }); box(6, 2.6, 2.4, new THREE.MeshLambertMaterial({ map: ct }), 0, 1.3, 0, g); addSolid(x, z, 3); return g; }
  function crate(x, z, ry = 0) { const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g); box(2.3, .15, 1.2, 0x8b5a2b, 0, .08, 0, g); box(2.25, 1.3, 1.15, 0xc8a26b, 0, .82, 0, g); box(2.27, .06, 1.17, 0x1e3a8a, 0, 1.2, 0, g, false); box(2.27, .06, 1.17, 0x1e3a8a, 0, .5, 0, g, false); return g; }
  function cableDrum(x, z) { const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g); for (const s of [-1, 1]) { const d = cyl(.9, .9, .1, 0x8b5a2b, s * .45, .9, 0, g, 16); d.rotation.z = Math.PI / 2; } const c = cyl(.6, .6, .8, 0x111827, 0, .9, 0, g, 14); c.rotation.z = Math.PI / 2; return g; }
  function jerry(x, z, ry = 0, tilt = 0) { const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.set(0, ry, tilt); scene.add(g); const c = 0xd91c1c;
    box(.5, .66, .26, c, 0, .36, 0, g); box(.52, .05, .27, 0x8b1010, 0, .2, 0, g, false); box(.52, .05, .27, 0x8b1010, 0, .5, 0, g, false); box(.06, .52, .28, 0x8b1010, 0, .36, 0, g, false);
    box(.06, .14, .07, c, -.17, .74, 0, g); box(.06, .14, .07, c, 0, .74, 0, g); box(.3, .06, .08, c, -.08, .82, 0, g);
    const sp = cyl(.05, .06, .16, 0xfacc15, .17, .76, 0, g, 8); sp.rotation.z = -.4; if (tilt) g.position.y = .14; return g; }
  const panelT1 = cv(128, 256, (x, w, h) => { x.fillStyle = '#0b2a5b'; x.fillRect(0, 0, w, h); x.strokeStyle = 'rgba(170,200,255,.5)'; x.lineWidth = 2; for (let i = 0; i <= 6; i++) { x.beginPath(); x.moveTo(i * w / 6, 0); x.lineTo(i * w / 6, h); x.stroke(); } for (let j = 0; j <= 12; j++) { x.beginPath(); x.moveTo(0, j * h / 12); x.lineTo(w, j * h / 12); x.stroke(); } x.strokeStyle = '#cbd5e1'; x.lineWidth = 8; x.strokeRect(0, 0, w, h); });
  const panelM = new THREE.MeshLambertMaterial({ map: panelT1 });
  const panelGrp = () => { const p = new THREE.Mesh(new THREE.BoxGeometry(1.1, .05, 2.1), panelM); p.castShadow = true; return p; };

  // ---------------- site layout ----------------
  tapeLine(-200, 250, -9, 250, 6); tapeLine(9, 250, 250, 250, 6); tapeLine(250, 250, 250, -240, 8); tapeLine(-200, 250, -200, -240, 8); tapeLine(-200, -240, 250, -240, 8);
  for (const x of [-8, 8]) box(.5, 3, .5, 0xdc2626, x, 1.5, 250);
  const arm = box(8, .18, .18, 0xf8fafc, -4, 2.6, 250); arm.rotation.z = 1.2; box(3, 2.6, 2.6, 0xf1f5f9, 12, 1.3, 246); box(3.2, .2, 2.8, 0x15803d, 12, 2.7, 246); addSolid(12, 246, 2);
  worker({ shirt: 0x1e293b, vest: 0xd4f000, helmet: 0xf8fafc }, 9.5, 0, 252, Math.PI, 'wave', false);
  const BLOCKS = [
    { n: 1, t: 'تسوية وتمهيد', x1: -172, x2: -24, z1: 20, z2: 150, c: '#0f766e' },
    { n: 2, t: 'دق البايلات', x1: 24, x2: 172, z1: 20, z2: 150, c: '#9a3412' },
    { n: 3, t: 'تركيب الهياكل', x1: -172, x2: -24, z1: -100, z2: 0, c: '#1e40af' },
    { n: 4, t: 'تركيب الألواح', x1: 24, x2: 172, z1: -100, z2: 0, c: '#0369a1' },
    { n: 5, t: 'حفر الكابلات', x1: -172, x2: -24, z1: -230, z2: -124, c: '#6d28d9' },
    { n: 6, t: 'محطة الإنفرتر', x1: 24, x2: 172, z1: -230, z2: -124, c: '#b91c1c' },
  ];
  for (const b of BLOCKS) {
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(b.x2 - b.x1, b.z2 - b.z1), mat(0xe8d1a2)); pl.rotation.x = -Math.PI / 2; pl.position.set((b.x1 + b.x2) / 2, .012, (b.z1 + b.z2) / 2); pl.receiveShadow = true; scene.add(nc(pl));
    board([`بلوك ${b.n}`, b.t], b.c, '#fff', b.x1 < 0 ? b.x2 - 3 : b.x1 + 3, b.z2 - 2, b.x1 < 0 ? Math.PI / 2 : -Math.PI / 2, 3.4, 1.7, 1.6);
    for (const [cx, cz] of [[b.x1, b.z1], [b.x2, b.z1], [b.x1, b.z2], [b.x2, b.z2]]) box(.25, 1.4, .25, 0xfacc15, cx, .7, cz);
  }
  // ---- admin area ----
  const permitPos = { x: -24, z: 233 }, TBTP = { x: -30, z: 210 };
  const tbtCrowd = [];
  for (let i = 0; i < 8; i++) { const a = -1.1 + i * .3, x = -30 + Math.sin(a) * 6, z = 206 - Math.cos(a) * 6; const p = worker({ shirt: [0x334155, 0x1e3a8a, 0x3f3f46, 0x0f766e][i % 4], vest: i % 2 ? 0xff7a00 : 0xd4f000, helmet: [0x1d4ed8, 0xf8fafc, 0xffc21a][i % 3], mask: i === 1 }, x, 0, z, 0, 'idle'); faceTo(p, -30, 206); tbtCrowd.push(p); }
  const tbtLead = worker({ shirt: 0x7f1d1d, vest: 0xdc2626, helmet: 0x16a34a }, -30, 0, 206, 0, 'talk'); faceTo(tbtLead, -30, 199);
  box(6, 2.6, 2.4, 0xf8fafc, -78, 1.3, 234); box(6.1, .15, 2.5, 0xdc2626, -78, 2.7, 234); addSolid(-78, 234, 3.2);
  board(['العيادة والإسعاف', 'First Aid'], '#dc2626', '#fff', -70, 236, Math.PI / 2, 3, 1.2);
  const AMB_HOME = { x: -78, z: 224 }; const amb = ambulance(); amb.position.set(AMB_HOME.x, 0, AMB_HOME.z); amb.rotation.y = Math.PI / 2; const ambSolid = addSolid(AMB_HOME.x, AMB_HOME.z, 2.6, amb);
  tapeRect(-140, 228, -120, 244, 4, 0x16a34a); board(['نقطة التجمع', 'Assembly Point'], '#16a34a', '#fff', -130, 245, 0, 3, 1.2);
  const ASSEMBLY = { x: -130, z: 236 };
  board(['☎ طوارئ الموقع 2222', 'إسعاف 123 · مطافي 180'], '#16a34a', '#fff', ASSEMBLY.x + 7, ASSEMBLY.z - 6, 0, 3.2, 1.2); board(['📣 خط السلامة والشكاوى 3333', 'الشكاوى الحكومية 16528'], '#1e3a8a', '#fff', ASSEMBLY.x + 12, ASSEMBLY.z - 6, 0, 3.4, 1.2);
  box(10, .12, 4.4, 0xf1f5f9, -88, 3, 193); for (const [x, z] of [[-92.8, 191], [-83.2, 191], [-92.8, 195], [-83.2, 195]]) box(.15, 3, .15, 0x475569, x, 1.5, z);
  box(10, 1.3, .08, 0xe5e7eb, -88, 2.2, 195.2); box(8, .1, 1, 0x8b5a2b, -88, .8, 193); box(8, .45, .35, 0x8b5a2b, -88, .45, 194.4);
  [0x16a34a, 0xfacc15, 0xdc2626, 0x2563eb].forEach((c, i) => { box(.6, 1, .6, 0x4b5563, -91 + i * .8, .5, 189.8); box(.64, .12, .64, c, -91 + i * .8, 1.05, 189.8); });
  for (let i = 0; i < 3; i++) box(.45, .55, .3, 0x93c5fd, -84 + i * .5, .28, 189.6);
  addSolid(-88, 193, 4.8);

  // ---------------- enterable rooms (GTA-style interiors) ----------------
  const rooms = []; let inRoom = null;
  const plate = (lines, bg, fg, w, h, x, y, z, ry, parent) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: signT(lines, bg, fg, 512, Math.max(64, Math.round(512 * h / w))) })); m.position.set(x, y, z); m.rotation.y = ry; parent.add(m); return m; };
  // portacabin wall look: panel seams, dust at the bottom, light streaks (one canvas, repeated per wall length)
  const PANEL = cv(256, 256, (x, w, h) => { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h);
    for (let k = 0; k < 900; k++) { x.fillStyle = `rgba(0,0,0,${Math.random() * .035})`; x.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    for (const sx of [0, 128]) { x.fillStyle = 'rgba(0,0,0,.28)'; x.fillRect(sx, 0, 3, h); x.fillStyle = 'rgba(255,255,255,.7)'; x.fillRect(sx + 3, 0, 2, h);
      x.fillStyle = 'rgba(0,0,0,.06)'; x.fillRect(sx + 60, 0, 2, h); }
    const gr = x.createLinearGradient(0, h * .7, 0, h); gr.addColorStop(0, 'rgba(150,110,60,0)'); gr.addColorStop(1, 'rgba(150,110,60,.38)'); x.fillStyle = gr; x.fillRect(0, h * .7, w, h * .3);
    for (let k = 0; k < 7; k++) { const sx = Math.random() * w, ln = 20 + Math.random() * 60; const g2 = x.createLinearGradient(0, 8, 0, 8 + ln); g2.addColorStop(0, 'rgba(90,80,70,.12)'); g2.addColorStop(1, 'rgba(90,80,70,0)'); x.fillStyle = g2; x.fillRect(sx, 8, 3, ln); }
    x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(0, 0, w, 4); });
  PANEL.wrapS = PANEL.wrapT = THREE.RepeatWrapping;
  const WMC = {};
  const wallMat = (col, len) => { const r = Math.max(1, Math.round(len / 2.4 * 2) / 2), k = col + '_' + r; if (WMC[k]) return WMC[k]; const t = PANEL.clone(); t.repeat.set(r, 1); t.needsUpdate = true; return (WMC[k] = new THREE.MeshLambertMaterial({ color: col, map: t })); };
  const WIN_GLASS = new THREE.MeshPhongMaterial({ color: 0x1b3a5c, shininess: 120, specular: 0xcfe6ff });
  const ALU = new THREE.MeshPhongMaterial({ color: 0xcbd5e1, shininess: 60, specular: 0x777777 });
  const STEEL = new THREE.MeshLambertMaterial({ color: 0x374151 });
  function cabin(cx, cz, o) {
    const { w: W = 10, d: D = 5, h: H = 2.8, face: f = -1, col = 0xf1f5f9, roof = 0x2563eb, door: dx = 0, floor = 0xd6d3d1, wins = [] } = o;
    const g = new THREE.Group(); g.position.set(cx, 0, cz); scene.add(g); const walls = new THREE.Group(); g.add(walls);
    box(W, .12, D, floor, 0, .06, 0, g, false); box(W + .3, .3, D + .3, 0x64748b, 0, -.1, 0, g, false);
    box(W, H, .14, wallMat(col, W), 0, H / 2, -f * D / 2, walls); for (const sd of [-1, 1]) box(.14, H, D, wallMat(col, D), sd * W / 2, H / 2, 0, walls);
    const fz = f * D / 2, L = dx - .6 + W / 2, Rr = W / 2 - dx - .6;
    if (L > .01) box(L, H, .14, wallMat(col, L), -W / 2 + L / 2, H / 2, fz, walls); if (Rr > .01) box(Rr, H, .14, wallMat(col, Rr), W / 2 - Rr / 2, H / 2, fz, walls); box(1.2, H - 2.2, .14, col, dx, 2.2 + (H - 2.2) / 2, fz, walls);
    // steel frame: corner posts, bottom rail (skirting), door frame
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(.2, H + .05, .2, STEEL, sx * (W / 2 + .02), (H + .05) / 2, sz * (D / 2 + .02), walls, false);
    for (const sz of [-1, 1]) box(W + .1, .22, .18, STEEL, 0, .11, sz * (D / 2 + .02), walls, false); for (const sx of [-1, 1]) box(.18, .22, D + .1, STEEL, sx * (W / 2 + .02), .11, 0, walls, false);
    for (const sx of [-1, 1]) box(.1, 2.25, .2, ALU, dx + sx * .63, 1.12, fz, walls, false); box(1.36, .1, .2, ALU, dx, 2.25, fz, walls, false);
    for (const wx of wins) for (const sd of [f, -f]) { if (sd === f && Math.abs(wx - dx) < 1.4) continue; const wz = sd * (D / 2 + .08); box(1.24, .94, .06, ALU, wx, 1.65, wz, walls, false); box(1.1, .8, .07, WIN_GLASS, wx, 1.65, wz + sd * .005, walls, false); box(.04, .8, .09, ALU, wx, 1.65, wz, walls, false); box(1.34, .06, .16, ALU, wx, 1.17, sd * (D / 2 + .1), walls, false); }
    const rf = box(W + .4, .2, D + .4, roof, 0, H + .1, 0, g); rf.castShadow = false;
    { const fa = new THREE.Group(); rf.add(fa); fa.position.y = -H - .1; box(W + .5, .12, .08, 0xe5e7eb, 0, H + .24, D / 2 + .22, fa, false); box(W + .5, .12, .08, 0xe5e7eb, 0, H + .24, -D / 2 - .22, fa, false);
      const gu = cyl(.06, .06, W + .5, 0x9ca3af, 0, H - .02, -f * (D / 2 + .28), fa, 8); gu.rotation.z = Math.PI / 2; cyl(.04, .04, H, 0x9ca3af, W / 2 + .2, H / 2, -f * (D / 2 + .28), fa, 6); }
    const door = new THREE.Group(); door.position.set(dx - .55, 0, fz); walls.add(door); box(1.1, 2.15, .06, o.doorCol || 0x8b5a2b, .55, 1.08, f * .03, door); box(.08, .08, .16, 0xfacc15, .98, 1.05, f * .06, door, false);
    box(1.6, .22, .9, 0x9ca3af, dx, .11, f * (D / 2 + .45), g); box(.9, .55, .45, 0xf8fafc, W / 2 + .3, 1.9, 0, g); box(.6, .4, .1, 0x475569, W / 2 + .36, 1.9, 0, g, false);
    box(.25, .12, .25, 0xfef9c3, dx, 2.35, f * (D / 2 + .12), g, false);
    const sign = o.sign ? plate(o.sign, o.signBg || '#1e3a8a', '#fff', 3, .7, dx + (o.signX || 0), H - .35, f * (D / 2 + .1), f < 0 ? Math.PI : 0, g) : null;
    const r = { g, walls, door, roof: rf, cx, cz, W, D, H, f, x1: cx - W / 2, x2: cx + W / 2, z1: cz - D / 2, z2: cz + D / 2, dx: cx + dx, fz: cz + fz, open: 0, name: o.name || '' };
    r.L = (lx, lz) => [cx + lx, cz + lz]; rooms.push(r); return r;
  }
  // furniture helpers (local coordinates of a room)
  const desk = (r, lx, lz) => { const g = new THREE.Group(); g.position.set(lx, 0, lz); r.g.add(g); box(2, .08, .9, 0x92400e, 0, .76, 0, g); box(1.9, .7, .1, 0x78350f, 0, .38, -.38, g); for (const sd of [-1, 1]) box(.08, .72, .85, 0x78350f, sd * .92, .36, 0, g);
    box(.62, .4, .05, 0x111827, .3, 1.08, .1, g); box(.56, .34, .02, 0x60a5fa, .3, 1.08, .135, g, false); box(.08, .2, .08, 0x111827, .3, .86, .08, g); box(.5, .03, .18, 0x1f2937, .3, .81, .3, g, false);
    box(.3, .05, .4, 0xf8fafc, -.5, .82, 0, g, false); box(.28, .04, .38, 0xfef3c7, -.52, .86, .02, g, false); cyl(.05, .05, .1, 0xdc2626, -.75, .85, -.25, g, 8);
    const ch = new THREE.Group(); ch.position.set(0, 0, .85); g.add(ch); box(.55, .08, .55, 0x1f2937, 0, .45, 0, ch); box(.55, .6, .08, 0x1f2937, 0, .78, .26, ch); cyl(.04, .04, .45, 0x6b7280, 0, .22, 0, ch, 6);
    addSolid(r.cx + lx, r.cz + lz, .9); return g; };
  const bed = (r, lx, lz, bunk = true) => { const g = new THREE.Group(); g.position.set(lx, 0, lz); r.g.add(g); for (const y of bunk ? [.45, 1.45] : [.45]) { box(.95, .12, 2, 0x475569, 0, y, 0, g); box(.85, .14, 1.9, [0x2563eb, 0x16a34a, 0x9333ea][Math.random() * 3 | 0], 0, y + .13, 0, g); box(.6, .1, .3, 0xf8fafc, 0, y + .25, -.75, g); }
    for (const [x, z] of [[-.45, -.95], [.45, -.95], [-.45, .95], [.45, .95]]) box(.06, bunk ? 1.9 : .9, .06, 0x334155, x, bunk ? .95 : .45, z, g, false); addSolid(r.cx + lx, r.cz + lz, .9); return g; };
  const locker = (r, lx, lz) => { box(.9, 1.9, .5, 0x64748b, lx, .95, lz, r.g); box(.02, 1.7, .02, 0x111827, lx, .95, lz - .26, r.g, false); addSolid(r.cx + lx, r.cz + lz, .5); };
  const sitter = (r, lx, lz, ry, o = {}) => worker({ shirt: [0x334155, 0x1e3a8a, 0x7c2d12, 0x0f766e, 0x7c3aed][Math.random() * 5 | 0], vest: o.vest === undefined ? null : o.vest, helmet: o.helmet === undefined ? null : o.helmet }, r.cx + lx, o.y === undefined ? .1 : o.y, r.cz + lz, ry, o.pose || 'sit');
  const talkers = []; const talkAt = (p, fn, rr = 2.6) => talkers.push({ p, fn, r: rr });
  const chat = (ic, who, lines) => { let i = Math.random() * lines.length | 0; return () => { i = (i + 1) % lines.length; S('click'); const d = VOICE.talk(lines[i]); say(`${ic} <b>${who}:</b> «${lines[i]}»`, Math.max(4200, d * 1000 + 800)); }; };

  // ---- site offices: sub-contractor (الرمال للمقاولات) and main contractor (شمس للطاقة) ----
  const OFFS = [
    { x: -60, role: 'مهندس التنفيذ – مقاول الباطن', co: 'الرمال للمقاولات · مقاول الباطن', who: 'م. حسام', ic: '👷', bg: '#92400e', shirt: 0x1e3a8a,
      q: ['«أهلًا يا سيفتي! 😄 قبل ما أمضي: التصريح ده لأنهي شغل؟»', [[DAY.work, 1], ['نفس شغل امبارح، مش فارقة', 0], ['اكتب أي حاجة وأنا أمضي', 0]], 'التصريح بيتكتب لشغل محدد، في مكان محدد، ولوقت محدد. مهندس التنفيذ بيأكد وصف الشغل والمكان وعدد العمال والمعدات.'],
      chat: ['النهارده هنخلّص البلوك ده إن شاء الله… لو الونش ماعطلش 😅', 'الشاي هنا تقيل يا هندسة، تشرب؟ ☕', 'العمال جاهزين، مستنيين التصريح بس 🙏', 'محتاجين لودر زيادة، بس لازم يتفحص الأول، عارف 😄'] },
    { x: -48, role: 'مسؤول السلامة – مقاول الباطن', co: 'الرمال للمقاولات · مقاول الباطن', who: 'م. منى', ic: '🦺', bg: '#b45309', shirt: 0x0f766e,
      q: ['«قبل ما أمضي: العمال حضروا الـ TBT ومضوا؟ والمعدات اتفحصت؟»', [['أيوه، محضر الـ TBT وكشف الحضور وقوايم فحص المعدات مرفقين', 1], ['هنعمل الـ TBT بعدين، العمال مستعجلين', 0], ['المعدات شكلها كويس، مش محتاجة فحص', 0]], 'مسؤول سلامة مقاول الباطن بيراجع إن الـ TBT اتعمل، والمخاطر متغطية في الـ RA، والمعدات والعمال مؤهلين، قبل ما يمضي.'],
      chat: ['متنساش تشرب مية كل ربع ساعة، الجو نار 🔥', 'لو شُفت حد من عمالنا غلطان قولّي، هنعمله TBT تاني 💪', 'الجوانتي الجديدة وصلت أخيرًا 🧤', 'أنا عاملة مسابقة لأحسن عامل ملتزم بالـ PPE 🏆'] },
    { x: -36, role: 'مهندس التنفيذ – المقاول الرئيسي', co: 'شمس للطاقة · المقاول الرئيسي', who: 'م. كريم', ic: '🧑‍💼', bg: '#1d4ed8', shirt: 0x334155,
      q: ['«فيه أكتر من شغل في نفس المنطقة النهارده (SIMOPS). هنعمل إيه؟»', [['ننسّق بين الفرق ونفصل المناطق، محدش يشتغل فوق التاني ولا تحت حمل', 1], ['كل فريق يشتغل براحته', 0], ['نوقف الموقع كله', 0]], 'المقاول الرئيسي بيشوف الصورة كاملة: لو فيه أكتر من شغل في نفس المكان لازم تنسيق (SIMOPS) وفصل للمناطق قبل ما يصدّق.'],
      chat: ['البرنامج الزمني متأخر يومين… بس السلامة الأول، متقلقش 😅', 'الاستشاري جاي بكرة، عايزين الموقع نضيف 🧹', 'لو فيه أي تعارض بين الفرق كلّمني على طول 📞', 'عايز تقرير الـ Observations آخر اليوم 📊'] },
    { x: -24, role: 'مسؤول السلامة – المقاول الرئيسي', co: 'شمس للطاقة · مكتب التصاريح', who: 'م. طارق', ic: '⛑️', bg: '#15803d', shirt: 0x7f1d1d,
      q: ['«آخر إمضاء ليا، وبعدها التصريح يبقى ساري. صالح لحد إمتى؟»', [['الوردية دي بس، ويتعلق في مكان الشغل ويتقفل آخر اليوم', 1], ['أسبوع كامل', 0], ['لحد ما الشغل يخلص مهما طوّل', 0]], 'التصريح صالح للوردية بس، ويتعلق في مكان الشغل طول اليوم، ويتقفل آخر الوردية بعد التأكد إن المكان آمن.'],
      chat: ['شُفت مخالفات النهارده؟ سجّلها كلها Observations 📝', 'أي حاجة مش آمنة أوقف الشغل، ده حقك (Stop Work Authority) ✋', 'عدّاد الأيام من غير إصابات وصل 245 يوم، متبوظهوش 😄', 'لو عربية خبطت حد، أول مكالمة لرقم طوارئ الموقع المكتوب على اللوحة (هنا 2222) ☎️'] },
  ];
  OFFS.forEach((O, k) => { const r = cabin(O.x, 238, { w: 10, d: 4.8, face: -1, door: -2.8, roof: k < 2 ? 0xb45309 : 0x1d4ed8, col: 0xf8fafc, floor: 0xcbd5e1, wins: [1.5, 3.6], sign: [O.role, O.co], signBg: O.bg, name: O.role });
    desk(r, 1.6, .7); box(.9, 1.3, .55, 0x64748b, -4.3, .65, 1.9, r.g); box(.6, .9, .6, 0x1f2937, -1, .45, 1.9, r.g); cyl(.18, .18, .4, 0x60a5fa, -1, 1.1, 1.9, r.g, 10);
    plate(k === 3 ? ['أيام من غير إصابات', '245 يوم 🏆'] : k === 2 ? ['البرنامج الزمني', 'بلوك 1 ✔ · بلوك 2 ⏳'] : ['تقييم المخاطر', 'RA · MS · TBT'], k === 3 ? '#15803d' : '#1e3a8a', '#fff', 2, .9, 1.6, 1.75, 2.3, Math.PI, r.g);
    for (const x of [.9, 2.3]) { box(.45, .06, .45, 0x334155, x, .42, -.5, r.g); box(.45, .45, .06, 0x334155, x, .66, -.72, r.g); }
    box(.5, .06, .5, 0x16a34a, -4.4, 1.5, -1.6, r.g, false); cyl(.18, .12, .4, 0x92400e, -4.3, .2, -1.7, r.g, 8); mesh(new THREE.SphereGeometry(.35, 8, 6), 0x15803d, -4.3, .7, -1.7, r.g);
    const npc = worker({ shirt: O.shirt, vest: k % 2 ? 0xd4f000 : null, helmet: null }, r.cx + 1.6, .1, r.cz + 1.55, Math.PI, 'sit'); O.r = r; r.name = O.role; O.p = npc;
    talkAt(npc, () => officeTalk(k)); });
  const OFF_MID = { x: -42, z: 233 };

  // ---- the camp: houses, canteen, prayer room, toilets ----
  const houses = [-16, -28, -40].map((x, i) => { const r = cabin(x, 1514, { w: 10, d: 5, face: -1, door: -3, roof: 0x0f766e, col: 0xf1f5f9, floor: 0xd6d3d1, wins: [0, 2.6], sign: [`سكن ${i + 1}`, 'Accommodation'], signBg: '#0f766e' });
    bed(r, 1.4, 1.3); bed(r, 3.6, 1.3); locker(r, -4.3, 2); locker(r, -3.3, 2); box(1.2, .06, .7, 0x92400e, 0, .72, .3, r.g); box(1.1, .7, .6, 0x78350f, 0, .35, .3, r.g, false); box(.9, .3, .2, 0xf8fafc, 0, 2.3, 2.35, r.g, false);
    box(.35, .2, .25, 0xf1f5f9, 4.3, 2.25, -2.2, r.g, false); return r; });
  const sl = sitter(houses[0], 3.6, 1.3, 0, { y: .55, pose: 'idle' }); sl.rotation.set(-Math.PI / 2, 0, 0); sl.position.y = .75; npcOf(sl).pose = 'lie';
  talkAt(sl, chat('😴', 'عم سيد (وردية ليل)', ['خمس دقايق بس يا هندسة… 😴', 'أنا كنت وردية ليل، سيبني أنام ربنا يخليك 🙏', 'قفلت التكييف؟ لأ؟ طب الحمد لله 😂']), 1.5);
  talkAt(sitter(houses[1], 1.4, .2, Math.PI, { y: .25 }), chat('🙂', 'أبو علي', ['صباح الفل يا هندسة! النهارده حر؟ 🥵', 'بكلم العيال فيديو قبل الشغل 📱', 'الأكل النهارده فول وطعمية، الكانتين زحمة 😋']));
  talkAt(sitter(houses[2], 3.6, .2, Math.PI, { y: .25 }), chat('🙂', 'محمود', ['أنا لسه جاي جديد… الـ Induction بتاع السلامة إمتى؟', 'هو الواقي الودن ده بيتلبس فين بالظبط؟ 😅', 'شكرًا على الـ TBT بتاع امبارح، كان مفيد 👍']));
  // overloaded extension leads in house 1 (violation)
  const sockG = new THREE.Group(); houses[0].g.add(sockG); sockG.position.set(2.5, 0, -.6);
  for (let i = 0; i < 3; i++) { box(.42, .07, .12, 0xf8fafc, i * .5, .05, 0, sockG, false); box(.05, .05, .05, 0xdc2626, i * .5 + .17, .1, 0, sockG, false); if (i) box(.12, .02, .02, 0x111827, i * .5 - .27, .04, 0, sockG, false); }
  box(.4, .5, .25, 0xf97316, .2, .25, .5, sockG); box(.25, .3, .2, 0x9ca3af, 1, .15, .4, sockG); const sockGlow = box(.18, .03, .1, 0xff4400, .5, .1, 0, sockG, false);
  const wallSock = box(.18, .14, .04, 0xf8fafc, 2.5, .45, 2.43, houses[0].g, false); wallSock.visible = false;
  // canteen
  const cant = cabin(-22, 1492, { w: 16, d: 6, face: 1, door: 0, roof: 0xb91c1c, col: 0xfef3c7, floor: 0xe7e5e4, wins: [-5, -2.5, 3, 5.5], sign: ['الكانتين 🍽️', 'Canteen'], signBg: '#b91c1c' });
  box(6, .95, .7, 0x94a3b8, -4, .48, -2.3, cant.g); box(1, .08, .6, 0x111827, -5.6, .98, -2.3, cant.g, false); cyl(.25, .25, .3, 0x6b7280, -5.6, 1.17, -2.3, cant.g, 12); for (const x of [-3.6, -2.8, -2]) box(.5, .06, .35, 0xfde68a, x, .99, -2.2, cant.g, false);
  plate(['المنيو 😋', 'فول · طعمية · عيش · شاي'], '#7c2d12', '#fff', 2.4, 1, -4, 1.9, -2.9, 0, cant.g); box(.9, 1.9, .7, 0xe5e7eb, 7.2, .95, -2.4, cant.g); addSolid(cant.cx - 4, cant.cz - 2.3, 1.2); addSolid(cant.cx - 2.2, cant.cz - 2.3, 1.2);
  const cook = worker({ shirt: 0xf8fafc, pants: 0x334155, vest: null, helmet: 0xf8fafc }, cant.cx - 4, 0, cant.cz - 2.85, 0, 'work');
  talkAt(cook, chat('👨‍🍳', 'عم رجب الطبّاخ', ['الفول جاهز يا هندسة! وغسلت إيدي بالصابون متقلقش 🧼', 'الطعمية سخنة… خد واحدة على الماشي 😄', 'الأكل بيتحفظ في التلاجة على 4 درجات، زي ما السلامة قالت 🧊']), 2.7);
  for (const tx of [1.5, 4.6]) { box(2.6, .08, 1, 0xf8fafc, tx, .76, .6, cant.g); box(.1, .72, .9, 0x64748b, tx - 1.1, .36, .6, cant.g, false); box(.1, .72, .9, 0x64748b, tx + 1.1, .36, .6, cant.g, false);
    for (const sz of [-.35, 1.55]) box(2.6, .08, .35, 0x92400e, tx, .45, sz, cant.g); addSolid(cant.cx + tx, cant.cz + .6, 1.3);
    for (const [ox, sz, ry] of [[-.7, -.45, 0], [.6, -.45, 0], [-.2, 1.65, Math.PI]]) { const e = sitter(cant, tx + ox, sz, ry, { y: .1, helmet: null }); npcOf(e).pose = 'eat'; box(.35, .04, .25, 0x94a3b8, cant.cx + tx + ox, .82, cant.cz + .6 + (ry ? .2 : -.2)); } }
  talkAt(sitter(cant, 6.2, .2, -Math.PI / 2, { y: .1 }), chat('😋', 'عمال الكانتين', ['تعالى افطر معانا يا هندسة! 🫓', 'الشاي هنا أحلى من المكتب 😄', 'فيه طفاية جنب الباب، شُفناها في الـ TBT 🧯']));
  box(.6, .1, .45, 0xf8fafc, -7.2, .9, 2.3, cant.g); box(.5, .6, .05, 0x93c5fd, -7.2, 1.55, 2.92, cant.g, false); cyl(.05, .05, .15, 0x16a34a, -6.95, 1, 2.45, cant.g, 8);
  const gasIn = cyl(.32, .32, 1.1, 0x9ca3af, -6.6, .55, -2.3, cant.g, 12); const gasHose = box(.04, .04, 1, 0x111827, -6.1, .9, -2.3, cant.g, false); gasHose.rotation.z = 1.2;
  const gasCage = new THREE.Group(); gasCage.position.set(-9.4, 0, -1.5); cant.g.add(gasCage); gasCage.visible = false; for (let i = 0; i < 2; i++) cyl(.3, .3, 1.1, 0x9ca3af, 0, .55, -.4 + i * .8, gasCage, 12);
  for (const [x, z] of [[-.5, -.9], [.5, -.9], [-.5, .9], [.5, .9]]) box(.06, 1.5, .06, 0x111827, x, .75, z, gasCage, false); box(1.06, .06, 1.86, 0x111827, 0, 1.5, 0, gasCage, false); box(1, 1.4, .02, 0x6b7280, 0, .75, .9, gasCage, false);
  const cantFE = cyl(.13, .13, .6, 0xdc2626, 1.4, .9, 2.82, cant.g, 10); box(.4, .5, .08, 0xdc2626, 2.1, 1.4, 2.84, cant.g, false); box(.22, .06, .22, 0xf8fafc, 0, 2.7, 0, cant.g, false);
  // prayer room
  const mosq = cabin(-45, 1492, { w: 10, d: 6, face: 1, door: 0, roof: 0x15803d, col: 0xf8fafc, floor: 0xd6d3d1, wins: [-3, 3], sign: ['مُصلّى 🕌', 'Prayer room'], signBg: '#15803d' });
  { const c = new THREE.Mesh(new THREE.PlaneGeometry(9.4, 5.4), mat(0x166534)); c.rotation.x = -Math.PI / 2; c.position.set(0, .13, 0); mosq.g.add(c); for (let i = 0; i < 4; i++) box(9.2, .01, .05, 0xfacc15, 0, .14, -2 + i * 1.3, mosq.g, false); }
  box(1.4, 2.2, .1, 0x15803d, 0, 1.1, -2.85, mosq.g); box(2, 1, .5, 0x92400e, 2.4, .5, 3.4, mosq.g); for (let i = 0; i < 4; i++) box(.25, .08, .35, [0x111827, 0x7c2d12, 0x334155, 0x111827][i], 1.8 + i * .4, 1.04, 3.4, mosq.g, false);
  talkAt(sitter(mosq, -1, -1.4, Math.PI, { y: .1 }), chat('🤲', 'الحاج عبده', ['تقبل الله يا باشمهندس 🤲', 'ربنا يحفظ الكل ويرجعوا بيوتهم سالمين 🙏', 'الشغل عبادة… والسلامة أمانة 🙂']));
  sitter(mosq, 1.5, -1.4, Math.PI, { y: .1 });
  // camp toilets
  const wc = cabin(-54, 1514, { w: 9, d: 5, face: -1, door: -3, roof: 0x0369a1, col: 0xe0f2fe, floor: 0xf1f5f9, wins: [2], sign: ['حمامات 🚻 WC', 'نظافة = صحة'], signBg: '#0369a1' });
  for (let i = 0; i < 3; i++) { const x = .6 + i * 1.5; box(.06, 2, 1.7, 0x93c5fd, x - .75, 1, 1.6, wc.g); cyl(.22, .18, .45, 0xf8fafc, x, .25, 2.05, wc.g, 12); box(.4, .5, .18, 0xf8fafc, x, .6, 2.35, wc.g); const dr = box(.06, 1.9, 1.2, 0x60a5fa, x - .1, 1, .5, wc.g); dr.rotation.y = i === 1 ? 1.2 : Math.PI / 2; dr.position.x = x + (i === 1 ? -.3 : 0); box(.2, .08, .05, i === 2 ? 0xdc2626 : 0x16a34a, x + .3, 1.9, .75, wc.g, false); }
  box(.06, 2, 1.7, 0x93c5fd, 4.35, 1, 1.6, wc.g);
  for (const x of [-3.6, -2.4]) { box(.9, .8, .5, 0xf8fafc, x, .4, 2.2, wc.g); cyl(.2, .14, .12, 0xe2e8f0, x, .86, 2.2, wc.g, 10); box(.6, .7, .03, 0xbfdbfe, x, 1.6, 2.42, wc.g, false); box(.12, .18, .08, 0x16a34a, x + .35, 1.25, 2.38, wc.g, false); }
  box(.4, .3, .2, 0xf8fafc, -4.38, 1.4, .8, wc.g); cyl(.2, .2, .5, 0x475569, -1.2, .25, 2.2, wc.g, 10);
  { const sg = new THREE.Group(); sg.position.set(-1.6, 0, -1.4); wc.g.add(sg); for (const sd of [-1, 1]) { const b = box(.45, .8, .03, 0xfacc15, 0, .4, sd * .14, sg, false); b.rotation.x = sd * .3; } plate(['⚠️ أرض مبلولة', 'Wet floor'], '#facc15', '#111', .42, .3, 0, .45, -.2, Math.PI, sg); }
  const cleaner = worker({ shirt: 0x0369a1, pants: 0x0369a1, vest: null, helmet: null, gloves: true }, wc.cx - .5, 0, wc.cz - .8, -.6, 'work'); cyl(.025, .025, 1.4, 0x92400e, wc.cx - .1, .7, wc.cz - .45, scene, 6).rotation.x = .4;
  talkAt(cleaner, chat('🧹', 'عم فتحي (النظافة)', ['الحمامات بتتنضف كل ساعتين، والكشف متعلق على الباب 📋', 'لابس جوانتي ومستخدم مطهّر مخفف، متقلقش 🧤', 'لو صابونة خلصت قولّي على طول 🧼']));
  cyl(.7, .7, 1.4, 0x0ea5e9, 2.6, 3.6, 0, wc.g, 14); cyl(.04, .04, 1.2, 0x64748b, 4.6, 3.4, -1.6, wc.g, 6);
  // walkway, lamps, water cooler, smoking area, bins, walkers
  { const w = new THREE.Mesh(new THREE.PlaneGeometry(64, 8), mat(0xcbd5e1)); w.rotation.x = -Math.PI / 2; w.position.set(-35, .02, 1503); scene.add(nc(w)); }
  for (const x of [-10, -24, -38, -52, -64]) { box(.12, 4, .12, 0x475569, x, 2, 1499); box(.7, .12, .3, 0xfef9c3, x, 4, 1499); }
  box(.5, 1.1, .5, 0x2563eb, -33, .55, 1500.2); cyl(.2, .2, .5, 0x93c5fd, -33, 1.35, 1500.2, scene, 10); plate(['مية باردة 💧', 'اشرب كل ربع ساعة'], '#0369a1', '#fff', 1, .45, -33, 1.85, 1499.9, Math.PI, scene);
  for (const x of [-30, -36]) { box(1.6, .08, .45, 0x92400e, x, .45, 1506.5); box(.08, .45, .4, 0x475569, x - .7, .22, 1506.5); box(.08, .45, .4, 0x475569, x + .7, .22, 1506.5); }
  box(3.4, .1, 2.6, 0x64748b, -66, 2.4, 1503); for (const [x, z] of [[-67.6, 1501.8], [-64.4, 1501.8], [-67.6, 1504.2], [-64.4, 1504.2]]) box(.1, 2.4, .1, 0x475569, x, 1.2, z);
  board(['منطقة التدخين', 'ممنوع التدخين في أي مكان تاني'], '#475569', '#fff', -66, 1500.6, Math.PI, 2.6, 1); cyl(.3, .3, .5, 0xdc2626, -65, .25, 1503.6, scene, 10); worker({ shirt: 0x44403c, vest: null, helmet: null }, -66.4, 0, 1503.4, 1, 'smoke');
  [[0x16a34a, -14], [0x2563eb, -13.3], [0xfacc15, -12.6]].forEach(([c, x]) => { box(.6, .9, .6, c, x, .45, 1499.6); });
  walker({ shirt: 0x1e3a8a, vest: null, helmet: null }, [[-60, 1503], [-10, 1503]], 1.1); walker({ shirt: 0x7c2d12, vest: null, helmet: null }, [[-22, 1497], [-22, 1508]], .9);
  // camp parking for the traffic vehicles
  for (let k = 0; k <= 5; k++) nc(box(.14, .02, 6, 0xf8fafc, 8 + k * 4.6, .03, 1500, scene, false)); board(['باركينج الكامب', 'اركن بظهرك'], '#1e3a8a', '#fff', 22, 1504.6, Math.PI, 3, 1);
  // site portable toilets: wash station + signs
  for (const x of [-102, -105]) { plate(['WC 🚻', ''], '#0369a1', '#fff', .9, .35, x, 2.55, 191.85, Math.PI, scene); cyl(.06, .06, .9, 0x64748b, x + .7, 3.4, 193.6, scene, 6); box(.18, .06, .02, 0x16a34a, x + .5, 1.6, 191.86, scene, false); }
  box(1.2, .9, .6, 0xf8fafc, -99, .45, 193); cyl(.35, .35, .7, 0x2563eb, -99, 1.25, 193.1, scene, 12); box(.12, .2, .1, 0x16a34a, -98.6, 1, 192.7, scene, false); cyl(.18, .18, .45, 0x475569, -97.8, .22, 192.6, scene, 10); board(['اغسل إيدك 🧼', 'قبل الأكل وبعد الحمام'], '#0369a1', '#fff', -99, 191.6, Math.PI, 1.8, .7, .9);
  const litterB = [[-85.5, 187.6, 1.5], [-86.4, 187, 1.1], [-84.6, 186.6, .4]].map(([x, z, r]) => { const b = cyl(.08, .08, .3, 0xbfdbfe, x, .08, z); b.rotation.z = Math.PI / 2; b.rotation.y = r; return b; }); litterB.push(box(.35, .02, .45, 0xf8fafc, -85, .02, 186.2));
  worker({ shirt: 0xb91c1c, vest: 0xd4f000 }, -87, .1, 193.6, Math.PI, 'sit');
  box(2, 3, 2.2, 0xf1f5f9, -102, 1.5, 193); box(2.1, .2, 2.3, 0x2563eb, -102, 3, 193); cyl(.7, .7, 1.1, 0xf8fafc, -102, 3.6, 193); box(2, 3, 2.2, 0xf1f5f9, -105, 1.5, 193); box(2.1, .2, 2.3, 0x2563eb, -105, 3, 193); addSolid(-103.5, 193, 2.4);
  tapeRect(48, 178, 118, 206, 5); for (const x of [54, 66, 78, 90, 102, 114]) nc(box(.16, .02, 15, 0xf8fafc, x, .03, 198, scene, false)); nc(box(60, .02, .16, 0xf8fafc, 84, .03, 190.5, scene, false)); board(['منطقة باركينج', 'PARKING AREA'], '#1e3a8a', '#fff', 46, 200, -Math.PI / 2, 3, 1.2);
  const stickerT = cv(128, 96, (x) => { x.fillStyle = '#facc15'; x.fillRect(0, 0, 128, 96); x.fillStyle = '#111'; x.font = '900 26px sans-serif'; x.textAlign = 'center'; x.fillText('INSPECTED', 64, 44); x.font = '800 22px Cairo, sans-serif'; x.fillText('مفحوص', 64, 76); });
  const sticker = (g, x, y, z, ry = 0) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(.55, .42), new THREE.MeshBasicMaterial({ map: stickerT })); p.position.set(x, y, z); p.rotation.y = ry; g.add(p); return p; };
  const pDozer = dozer(); pDozer.position.set(60, 0, 197); pDozer.rotation.y = Math.PI; addSolid(60, 197, 2.8); sticker(pDozer, 0, 3.05, -.08);
  const pLoad = loader(); pLoad.position.set(72, 0, 197.5); pLoad.rotation.y = Math.PI; addSolid(72, 197.5, 3); sticker(pLoad, 0, 2.95, .18);
  const pGrad = grader(); pGrad.position.set(84, 0, 197); pGrad.rotation.y = Math.PI; addSolid(84, 197, 3.4); sticker(pGrad, 0, 2.75, -.06);
  for (let i = 0; i < 3; i++) { const p = pickup(0xe5e7eb); p.position.set(55 + i * 4, 0, 181.5); }
  const ft = tanker(0xe5e7eb, 'سولار – ممنوع التدخين'); ft.position.set(125, 0, 200); addSolid(125, 200, 4);
  const lfd = loader(); lfd.position.set(132.5, 0, 197); lfd.rotation.y = Math.PI / 2; addSolid(132.5, 197, 3);
  box(1.8, .1, 1.3, 0x1f2937, 128.6, .05, 199); box(.35, .6, .35, 0xdc2626, 128, .3, 202.6); box(.8, .5, .5, 0xfacc15, 122, .25, 203); board(['منطقة تموين', 'ممنوع التدخين'], '#dc2626', '#fff', 120, 206, 0, 2.8, 1.1);
  worker({ shirt: 0x1e3a8a, vest: 0xd4f000, gloves: true }, 128.6, 0, 200.2, Math.PI / 2, 'pour');
  board(['منطقة التشوين', 'Laydown'], '#334155', '#fff', 158, 175, -Math.PI / 2, 3, 1.2);
  [[175, 225, '#1d4ed8'], [175, 220, '#b91c1c'], [195, 225, '#15803d'], [215, 225, '#ea580c'], [215, 220, '#1d4ed8']].forEach(([x, z, c]) => container(x, z, 0, c));
  for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) crate(170 + c * 3, 190 + r * 2.2);
  addSolid(177.5, 193.3, 6);
  for (let i = 0; i < 14; i++) { const b = box(1 + Math.random(), .05, .8 + Math.random() * .6, 0xc8a26b, 205 + Math.random() * 10, .05 + Math.random() * .3, 186 + Math.random() * 10); b.rotation.set(Math.random() * .3, Math.random() * 3, Math.random() * .3); }
  const onTop = worker({ shirt: 0x7c2d12, vest: 0xff7a00 }, 215, 2.6, 225, Math.PI, 'work');
  const ladder = new THREE.Group(); ladder.position.set(212.4, 0, 226.9); ladder.rotation.x = -.25; scene.add(ladder); ladder.visible = false; for (const x of [-.25, .25]) box(.06, 3, .06, 0xfacc15, x, 1.5, 0, ladder, false); for (let i = 0; i < 7; i++) box(.5, .04, .04, 0xfacc15, 0, .3 + i * .4, 0, ladder, false); let heightFix = -1;

  // ---- moving machines ----
  const movers = [];
  function mover(g, axis, a, b, fixed, sp, r, flag) { const n = { g, axis, a, b, fixed, sp, dir: -1, solid: addSolid(0, 0, r, g), pos: a, flag }; if (axis === 'x') g.position.set(a, 0, fixed); else g.position.set(fixed, 0, a); n.solid.x = g.position.x; n.solid.z = g.position.z; movers.push(n); return n; }
  const mkFlag = (x, z) => { const f = worker({ shirt: 0x3f3f46, vest: 0xd4f000, helmet: 0xffc21a, mask: true }, x, 0, z, 0, 'flags'); box(.42, .3, .02, 0xdc2626, 0, -.72, .16, f.userData.arms[1], false); box(.42, .3, .02, 0x16a34a, 0, -.72, .16, f.userData.arms[0], false); return f; };
  // Block 1: grading
  const g1 = grader(); const g1N = mover(g1, 'x', -60, -150, 120, 2.2, 3.6, null); sticker(g1, 0, 2.75, -.06);
  const r1 = roller(); mover(r1, 'x', -70, -150, 62, 1.6, 3, mkFlag(-70, 69)); sticker(r1, 0, 2.8, -.22);
  const wt = tanker(0x3b82f6, 'مياه رش'); const wtN = mover(wt, 'z', 140, 30, -40, 3, 3.4, null); sticker(wt, .6, 1.75, 3.54);
  const spray = []; for (let i = 0; i < 10; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(.25, 6, 4), new THREE.MeshBasicMaterial({ color: 0xdbeafe, transparent: true, opacity: .4 })); scene.add(nc(s)); spray.push({ s, t: i / 10 }); }
  // plate compactor (rammer) with its operator walking behind it: compacts the trench fill next to the roller
  const ram = new THREE.Group(); scene.add(ram); ram.position.set(-100, 0, 50);
  { box(.62, .07, .9, 0x374151, 0, .05, 0, ram); box(.5, .32, .46, 0xf59e0b, 0, .3, .05, ram); box(.36, .22, .3, 0x111827, 0, .56, .02, ram); cyl(.13, .13, .3, 0x1f2937, .19, .5, .05, ram, 10).rotation.z = Math.PI / 2;
    const hd = new THREE.Group(); hd.position.set(0, .45, -.3); hd.rotation.x = -.95; ram.add(hd); for (const x of [-.2, .2]) box(.04, .04, 1.05, 0x111827, x, 0, -.52, hd, false); box(.46, .05, .05, 0x111827, 0, 0, -1.04, hd, false); }
  const ramOp = person({ shirt: 0x1e3a8a, vest: 0xff7a00, ear: true, gloves: true }); const ramN = { x: -100, dir: -1, solid: addSolid(-100, 50, 1.4, ram) };
  ramOp.userData.arms.forEach(a => { a.rotation.x = -.9; });
  // jerrycan refuelling (violation) — big clear jerrycans, hose and diesel puddle
  const gf = grader(); gf.position.set(-150, 0, 40); gf.rotation.y = Math.PI / 2; addSolid(-150, 40, 3.6); sticker(gf, 0, 2.75, -.06);
  const tankPos = new THREE.Vector3(-151.9, 1.35, 38.75);
  const jerryStuff = [jerry(-152.5, 37.2, .3), jerry(-151.7, 36.6, -.2), jerry(-153.3, 36.4, .6), jerry(-150.6, 36.2, 1.2, Math.PI / 2)];
  { const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(-152.4, .84, 37.2), new THREE.Vector3(-152.5, 1.7, 37.6), new THREE.Vector3(-152.2, 1.6, 38.3), tankPos]); jerryStuff.push(mesh(new THREE.TubeGeometry(curve, 20, .045, 6), 0x111111, 0, 0, 0)); }
  const oilM = new THREE.MeshPhongMaterial({ color: 0x140d06, shininess: 120, specular: 0x887766, transparent: true, opacity: .88 });
  for (const [x, z, s] of [[-151.2, 37.4, 1.6], [-150.4, 36.4, 1.1], [-152.6, 36.2, .9], [-151.4, 38.4, .8]]) { const p = new THREE.Mesh(new THREE.CircleGeometry(s, 20), oilM); p.rotation.x = -Math.PI / 2; p.position.set(x, .035, z); scene.add(p); jerryStuff.push(p); }
  const jerryW = worker({ shirt: 0x44403c, vest: 0xd4f000 }, -153.2, 0, 38.2, .8, 'pour');
  // Block 2: piling
  for (let x = 32; x <= 112; x += 5) for (let z = 34; z <= 142; z += 7) put('pile', x, 1.1, z);
  const rig = pileRig(); rig.position.set(128, 0, 86); addSolid(128, 86, 2.4); coneRing(128, 86, 7, 14); sticker(rig, -.45, 2.2, .13);
  const pileW = worker({ shirt: 0x7c2d12, vest: 0xff7a00 }, 128.6, 0, 89.2, Math.PI, 'idle');
  worker({ shirt: 0x0f766e, vest: 0xd4f000, ear: true }, 128, 0, 95, Math.PI, 'flags', true);
  const g2 = loader(); mover(g2, 'x', 40, 110, 25, 1.8, 3.2, mkFlag(40, 32)); sticker(g2, 0, 2.95, .18);
  const rp = loader(); rp.position.set(150, 0, 126); rp.rotation.y = .9; const rpS = addSolid(150, 126, 3.2, rp); sticker(rp, 0, 2.95, .18); let rpMove = false;
  // Block 3: structures + safe crane lift
  for (let z = -12; z >= -96; z -= 12) for (let x = -165; x <= -36; x += 11.5) { if (z < -30 && z > -66 && x > -112 && x < -66) continue; if (x > -62 && z < -78) continue; if (x < -140 && z > -42 && z < -18) continue; put('pile', x - 4, 1.1, z); put('pile', x + 4, 1.1, z); put('tube', x, 1.5, z); }
  const cr = crane(); cr.position.set(-90, 0, -48); cr.rotation.y = Math.PI / 2; addSolid(-90, -48, 4.4); coneRing(-79, -48, 8, 18); sticker(cr, .6, 2.05, 4.15);
  function pallet(p, x, y, z) { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); box(1.25, .14, 1.05, 0x8b5a2b, 0, .07, 0, g); for (const zz of [-.4, 0, .4]) box(1.25, .1, .14, 0x6b4423, 0, -.02, zz, g, false);
    box(1.15, .95, 1, 0xd8b98a, 0, .62, 0, g); for (const xx of [-.35, .35]) box(.06, .97, 1.02, 0x1e3a8a, xx, .62, 0, g, false); box(1.17, .06, 1.02, 0x1e3a8a, 0, .9, 0, g, false); return g; }
  const loadG = new THREE.Group(); scene.add(nc(loadG)); const loadP = [pallet(loadG, -.7, 0, 0), pallet(loadG, .7, 0, 0)]; box(2.2, .06, .06, 0x111111, 0, 1.3, 0, loadG, false);
  for (const sx of [-1, 1]) { const sl = box(.04, 1.4, .04, 0x111111, sx * .9, 1.75, 0, loadG, false); sl.rotation.z = sx * -.55; }
  let craneMode = 'hang', craneDrop = 0;
  function landCrane() { // a worker distributes the landed pallets to the install spots
    const L = loadG.position, dw = worker({ shirt: 0x0f766e, vest: 0xd4f000, gloves: true }, -75, 0, -41, 0, 'idle'); const carried = pallet(dw, 0, .55, .7); carried.scale.setScalar(.55); carried.visible = false;
    const pick = (i, cb) => goTo(dw, [[L.x + 1.4, L.z + 1.6]], 1.6, () => { loadP[i].visible = false; carried.visible = true; dw.userData.carry = true; dw.userData.arms.forEach(r => r.rotation.x = -1.1); cb(); });
    const drop = (x, z, cb) => goTo(dw, [[x + 1.4, z]], 1.3, () => { pallet(scene, x, 0, z); carried.visible = false; dw.userData.carry = false; S('click'); cb && cb(); });
    setTimeout(() => pick(0, () => drop(-104, -36, () => pick(1, () => drop(-104, -60, () => { npcOf(dw).pose = 'idle'; })))), 1200);
  }
  const underN = walker({ shirt: 0x1e3a8a, vest: 0xff7a00 }, [[-81.5, -63], [-81.5, -33]], 1.05);
  const steel = box(3.2, .12, .12, 0x6b7280, -125, 2.4, -21.5); steel.visible = false; let steelT = -1;
  worker({ shirt: 0x334155, vest: 0xd4f000, gloves: true }, -123, 0, -19.6, Math.PI, 'work'); worker({ shirt: 0x0f766e, vest: 0xff7a00, gloves: true }, -127.5, 0, -19.4, Math.PI, 'work');
  const craneLine = mesh(new THREE.CylinderGeometry(.025, .025, 1, 4), 0x111111, 0, 0, 0, scene, false);
  const tag1 = worker({ shirt: 0x0f766e, vest: 0xd4f000, gloves: true }, -86, 0, -56.5, 0, 'rope'), tag2 = worker({ shirt: 0x0f766e, vest: 0xd4f000, gloves: true }, -72, 0, -56.5, 0, 'rope');
  const ropes = [0, 1].map(() => mesh(new THREE.CylinderGeometry(.018, .018, 1, 4), 0xf59e0b, 0, 0, 0, scene, false));
  const sd = dozer(); sd.position.set(-48, 0, -86); sd.rotation.y = -.5; addSolid(-48, -86, 2.8); sticker(sd, 0, 3.05, -.08); let smokeOff = false;
  const smoker = worker({ shirt: 0x9a3412, vest: 0xff7a00 }, -51.6, 0, -84, 1.4, 'smoke');
  const glow = new THREE.Mesh(new THREE.SphereGeometry(.035, 6, 4), basic(0xff5500)); smoker.userData.arms[1].add(glow); glow.position.set(.02, -.68, .1);
  const puffs = []; for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(.07, 6, 4), new THREE.MeshBasicMaterial({ color: 0xe5e7eb, transparent: true, opacity: .5 })); scene.add(nc(s)); puffs.push({ s, t: i / 3 }); }
  for (const [x, z] of [[-150, -30], [-153, -26]]) { worker({ shirt: 0x334155, vest: 0xff7a00, helmet: 0x1d4ed8, mask: x === -153 }, x, 0, z, 2.4, 'survey'); cyl(.02, .02, 2, 0x111827, x + .25, 1, z + .25, scene, 6); cyl(.12, .12, .1, 0xf8fafc, x + .25, 2.05, z + .25); }
  // Block 4: modules
  const TABLE_ROWS = [-14, -26, -38, -60, -72, -84];
  for (const z of TABLE_ROWS) for (let x = 32; x <= 160; x += 11) { put('table', x, 1.75, z, 0, -.42); put('pile', x - 3.5, 1.1, z + .6); put('pile', x + 3.5, 1.1, z + .6); }
  function pairCarry(path, speed) { const g = new THREE.Group(); scene.add(g); const a = person({ shirt: 0x0f766e, vest: 0xd4f000, gloves: true }), b = person({ shirt: 0x1e3a8a, vest: 0xff7a00, gloves: true }); scene.remove(a); scene.remove(b); a.position.set(0, 0, 1.3); b.position.set(0, 0, -1.3); g.add(a, b);
    for (const p of [a, b]) { p.userData.carry = true; p.userData.arms.forEach(r => r.rotation.x = -.5); } a.rotation.y = Math.PI; const pn = panelGrp(); pn.position.set(0, 1.05, 0); g.add(pn);
    g.position.set(path[0][0], 0, path[0][1]); const n = { g, ps: [a, b], path, i: 1, dir: 1, speed, kind: 'walk', solid: addSolid(0, 0, 1.6, g) }; npcs.push(n); return n; }
  const pairN = pairCarry([[48, -48], [92, -48]], 1);
  const aloneN = (() => { const p = person({ shirt: 0x9a3412, vest: 0xd4f000 }); p.userData.carry = true; p.userData.arms.forEach(r => r.rotation.x = -2.7); const pn = panelGrp(); pn.rotation.z = Math.PI / 2; pn.position.set(0, 2.3, .05); p.add(pn); p.position.set(104, 0, -48); const n = { g: p, ps: [p], path: [[104, -48], [138, -48]], i: 1, dir: 1, speed: .9, kind: 'walk' }; npcs.push(n); humans.push({ p, n, alive: true }); return n; })();
  const windSock = new THREE.Group(); windSock.position.set(170, 0, -6); scene.add(windSock); box(.08, 5, .08, 0x9ca3af, 0, 2.5, 0, windSock); const sock = mesh(new THREE.ConeGeometry(.3, 1.6, 10, 1, true), 0xf97316, 0, 4.7, .8, windSock); sock.rotation.x = Math.PI / 2;
  const NM = { x: 156, z: -48 }; const nmCrate = crate(NM.x, NM.z + 2, 0); const nmFall = new THREE.Group(); nmFall.position.set(NM.x + 1.2, 0, NM.z - .4); scene.add(nmFall); nmFall.visible = false;
  for (let i = 0; i < 5; i++) { const p = panelGrp(); p.position.set((i - 2) * .7, .06 + i * .02, (Math.random() - .5) * .8); p.rotation.y = (Math.random() - .5) * .8; nmFall.add(p); }
  const nmW = worker({ shirt: 0x334155, vest: 0xd4f000 }, NM.x + 2.4, 0, NM.z - 1.2, -1.2, 'idle');
  const HEAT = { x: 96, z: -92 }; const heatW = worker({ shirt: 0x7c3aed, vest: 0xd4f000 }, HEAT.x, 0, HEAT.z, 0, 'work');
  const heatB = worker({ shirt: 0x0e7490, vest: 0xd4f000 }, HEAT.x + 1.1, 0, HEAT.z + .5, -2.3, 'talk', false); heatB.visible = false; // buddy: a sick worker is never left alone
  const cardB = []; for (let i = 0; i < 16; i++) { const b = box(1 + Math.random(), .05, .8 + Math.random() * .6, 0xc8a26b, 160 + Math.random() * 9, .05 + Math.random() * .35, -98 + Math.random() * 6); b.rotation.set(Math.random() * .3, Math.random() * 3, Math.random() * .3); cardB.push(b); }
  walker({ shirt: 0x0f766e, vest: 0xd4f000, gloves: true }, [[40, -66], [150, -66]], 1.1);
  // Block 5: cables
  const TRENCH = { x1: -101, x2: -99, z1: -222, z2: -130 };
  { const t = new THREE.Mesh(new THREE.PlaneGeometry(2, 92), mat(0x24170c)); t.rotation.x = -Math.PI / 2; t.position.set(-100, .036, -176); scene.add(nc(t)); nc(box(1.6, .9, 92, 0xb48a52, -97.8, .45, -176)); }
  const drums = [cableDrum(-108, -140), cableDrum(-111, -144)]; const chocks = new THREE.Group(); scene.add(chocks); chocks.visible = false;
  for (const d of drums) for (const sd of [-1, 1]) for (const f of [-.45, .45]) { const w = box(.22, .26, .4, 0xa16207, d.position.x + f, .13, d.position.z + sd * 1, chocks, false); w.rotation.x = sd * .45; }
  const trenchFence = new THREE.Group(); scene.add(trenchFence); trenchFence.visible = false; let trenchSafe = false;
  for (const x of [-102.4, -96.4]) { for (let z = -222; z <= -130; z += 4.6) { box(.12, 1.1, .12, 0xf97316, x, .55, z, trenchFence, false); box(.5, .08, .5, 0x111111, x, .04, z, trenchFence, false); } for (const y of [.55, 1]) { const t = new THREE.Mesh(new THREE.BoxGeometry(.03, .09, 92), basic(y > .8 ? 0xdc2626 : 0xffffff)); t.position.set(x, y, -176); trenchFence.add(t); } }
  for (const z of [-223, -129]) { const t = new THREE.Mesh(new THREE.BoxGeometry(6, .09, .03), basic(0xdc2626)); t.position.set(-99.4, 1, z); trenchFence.add(t); }
  { const tb = board(['خطر – حفر', 'Danger – Excavation'], '#dc2626', '#fff', -103.4, -176, Math.PI / 2, 2.4, 1, 1); scene.remove(tb); trenchFence.add(tb); }
  const ex = excavator(); ex.position.set(-60, 0, -170); const exS = addSolid(-60, -170, 2.8, ex);
  worker({ shirt: 0x1e293b, vest: 0xd4f000 }, -57, 0, -166.5, 2.6, 'idle');
  const r2 = roller(); r2.position.set(-145, 0, -165); r2.rotation.y = 1.2; const r2S = addSolid(-145, -165, 2.8, r2); sticker(r2, 0, 2.8, -.24); let exStop = false;
  const r2W = worker({ shirt: 0x334155, vest: 0xd4f000 }, -142.6, 0, -163.4, 2.4, 'idle');
  // Block 6: inverter stations
  function station(x, z) { const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g); box(9, .3, 3, 0x9ca3af, 0, .15, 0, g);
    const doors = []; for (let i = 0; i < 3; i++) { box(1.4, 2.2, 1, 0xe5e7eb, -3 + i * 1.6, 1.4, 0, g); box(1.2, 1.9, .02, 0x374151, -3 + i * 1.6, 1.4, .505, g, false); const d = new THREE.Group(); d.position.set(-3 + i * 1.6 - .68, 1.4, .52); g.add(d); box(1.36, 2.1, .05, 0xd1d5db, .68, 0, 0, d); box(.05, .3, .07, 0x111827, 1.2, 0, .05, d, false); doors.push(d); }
    box(2.4, 2, 2, 0x6b7280, 2.8, 1.3, 0, g); for (let i = 0; i < 6; i++) box(.05, 1.6, 2.2, 0x4b5563, 1.7 + i * .45, 1.3, 0, g, false);
    // isolation point (LV/DC disconnect feeding the cabinets) — this is where LOTO goes
    const iso = new THREE.Group(); iso.position.set(-5.1, 0, 2.5); g.add(iso); box(.1, 1.1, .1, 0x475569, -.3, .55, 0, iso); box(.1, 1.1, .1, 0x475569, .3, .55, 0, iso);
    box(.95, 1.05, .45, 0x9ca3af, 0, 1.55, 0, iso); box(.9, .3, .02, 0x111111, 0, 2.27, .23, iso, false);
    { const lp = new THREE.Mesh(new THREE.PlaneGeometry(.9, .3), new THREE.MeshBasicMaterial({ map: signT(['نقطة العزل', 'Isolator'], '#111827', '#facc15', 256, 86) })); lp.position.set(0, 2.27, .245); iso.add(lp); }
    const handle = new THREE.Group(); handle.position.set(0, 1.55, .24); iso.add(handle); cyl(.12, .12, .06, 0x1f2937, 0, 0, 0, handle, 14).rotation.x = Math.PI / 2; box(.5, .1, .1, 0xdc2626, .18, 0, .06, handle);
    const lock = new THREE.Group(); lock.position.set(.38, 1.42, .3); iso.add(lock); lock.visible = false;
    box(.12, .26, .05, 0x9ca3af, 0, .14, 0, lock, false); box(.28, .3, .14, 0xdc2626, 0, -.12, .02, lock); const sh = mesh(new THREE.TorusGeometry(.1, .025, 6, 12, Math.PI), 0xd1d5db, 0, .04, .02, lock, false);
    const tg = new THREE.Mesh(new THREE.PlaneGeometry(.42, .62), new THREE.MeshBasicMaterial({ map: lotoTex, side: THREE.DoubleSide })); tg.position.set(0, -.62, .1); lock.add(tg);
    tapeRect(x - 6, z - 3.5, x + 6, z + 4.5, 3, 0xdc2626); addSolid(x, z, 5); return { g, doors, handle, lock }; }
  const lotoTex = signT(['⚠ خطر', 'ممنوع التشغيل', 'DO NOT OPERATE', 'الاسم: محمد – كهربائي'], '#dc2626', '#fff', 240, 360);
  const paperTex = signT(['تقرير فحص الكشك', 'Inspection ✔', 'آخر فحص: 11/2026', 'الفحص الجاي: 05/2027'], '#ffffff', '#111827', 240, 330);
  const paper = (d) => { const pk = new THREE.Group(); pk.position.set(.68, .25, .05); d.add(pk); box(.5, .7, .03, 0x93c5fd, 0, 0, 0, pk, false); const pp = new THREE.Mesh(new THREE.PlaneGeometry(.44, .62), new THREE.MeshBasicMaterial({ map: paperTex })); pp.position.z = .02; pk.add(pp); return pk; };
  const liveGlow = (st, i) => box(1.15, 1.85, .05, basic(0xf97316), -3 + i * 1.6, 1.4, .53, st.g, false);
  // st1: door left open, live, no inspection paper (violation) — fixed: door closes, locked, paper added
  const st1 = station(70, -170); board(['خطر كهرباء', 'Danger – High Voltage'], '#facc15', '#111', 63, -164.5, 0, 2.6, 1.1, 1);
  st1.doors[2].rotation.y = -1.9; const st1Glow = liveGlow(st1, 2); const st1Paper = paper(st1.doors[1]); st1Paper.visible = false; let st1Close = 0;
  // st2: worker inside an open live cabinet, no LOTO (violation) — fixed: he isolates + locks the isolator, then works
  const st2 = station(140, -205); board(['خطر كهرباء', 'Danger – High Voltage'], '#facc15', '#111', 133, -199.5, 0, 2.6, 1.1, 1); st2.doors[0].rotation.y = -1.9;
  const st2Glow = liveGlow(st2, 0); paper(st2.doors[1]);
  const liveW = worker({ shirt: 0x334155, vest: 0xd4f000 }, 137, 0, -203.6, Math.PI, 'work');
  // st3: done right — isolator OFF with lock + tag, paper on the door, electrician in arc-flash PPE (safe)
  const st3 = station(122, -150); board(['خطر كهرباء', 'Danger – High Voltage'], '#facc15', '#111', 115, -144.5, 0, 2.6, 1.1, 1);
  st3.doors[0].rotation.y = -1.9; st3.handle.rotation.z = -Math.PI / 2; st3.lock.visible = true; paper(st3.doors[1]);
  { const e = worker({ shirt: 0x1e3a8a, pants: 0x1e3a8a, vest: 0xd4f000, gloves: true, helmet: 0xf8fafc }, 119, 0, -148.6, Math.PI, 'work'); const fs = box(.36, .3, .04, GLASS, 0, -.02, .2, e.userData.head, false); fs.material = new THREE.MeshBasicMaterial({ color: 0x9be7ff, transparent: true, opacity: .55 }); }
  // life on the roads
  const pk = pickup(0xe5e7eb); const pkN = { g: pk, path: [[4, 235], [4, -225], [-4, -225], [-4, 235]], i: 1, sp: 5.5, solid: addSolid(4, 235, 2.8, pk) }; pk.position.set(4, 0, 235);
  const riders = [[-.45, -1.3], [.45, -2]].map(([x, z]) => { const r = person({ shirt: 0x6b7280, vest: 0xd4f000, helmet: 0xf8fafc }); scene.remove(r); r.position.set(x, .9, z); pk.add(r); return r; });
  const nh = walker({ shirt: 0x7c3aed, vest: 0xd4f000, helmet: null }, [[-9, 150], [-9, 24]], 1.2);
  walker({ shirt: 0x1e3a8a, vest: 0xff7a00 }, [[14, 160], [14, 30]], 1.25);
  // oncoming traffic on the desert track and the asphalt (keeps to its own right-hand lane)
  const TPATH = [[0, 262], ...ROUTE_TRACK.slice().reverse().slice(1), [0, 1505]];
  const lane = TPATH.map(([x, z], i) => { const [ax, az] = TPATH[Math.max(0, i - 1)], [bx, bz] = TPATH[Math.min(TPATH.length - 1, i + 1)], dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1; return [x - dz / l * 2.6, z + dx / l * 2.6]; });
  const traffic = [];
  [[() => tanker(0xe5e7eb, 'سولار'), 2.8], [() => pickup(0x9ca3af), 2.6], [() => tanker(0x3b82f6, 'مياه'), 2.8], [() => pickup(0xdc2626), 2.6], [() => pickup(0x1e3a8a), 2.6]].forEach(([mk, r], k) => {
    const g = mk(); const i0 = Math.min(lane.length - 2, Math.round(k * (lane.length - 1) / 5)); g.position.set(lane[i0][0], 0, lane[i0][1]);
    const hl = g.userData.hl || []; hl.forEach(h => h.material = basic(0xfff7c2)); if (!hl.length) for (const x of [-.7, .7]) box(.36, .2, .05, basic(0xfff7c2), x, 1.2, 3.52, g, false);
    const v = { g, i: i0 + 1, sp: 0, hornCD: 0, k, half: r > 2.7 ? 4.4 : 2.7 }; v.solid = addSolid(g.position.x, g.position.z, 1.3, g); v.solid.traffic = v; traffic.push(v); });
  function updTraffic(dt) {
    for (const v of traffic) {
      const p = v.g.position; let want = zoneAt(p.z).lim / 3.6 * .9;
      const dx = car.position.x - p.x, dz = car.position.z - p.z, fx = Math.sin(v.g.rotation.y), fz = Math.cos(v.g.rotation.y), ahead = dx * fx + dz * fz, lat = Math.abs(dx * fz - dz * fx);
      const pp = player.position, pdx = pp.x - p.x, pdz = pp.z - p.z, pa = pdx * fx + pdz * fz, pl = Math.abs(pdx * fz - pdz * fx);
      if (!inCar && player.visible && pa > -v.half && pa < 16 && pl < 2.2) { want = 0; if (v.hornCD <= 0 && !paused && pa < 12) { v.hornCD = 4; SND.play(v.half > 3 ? 'horn_truck' : 'horn', v.g, { vol: .8, ref: 6 }); } }
      for (const u of traffic) { if (u === v) continue; const ux = u.g.position.x - p.x, uz = u.g.position.z - p.z, ua = ux * fx + uz * fz; if (ua > 0 && ua < v.half + u.half + 4 && Math.abs(ux * fz - uz * fx) < 2) want = 0; }
      if (inCar && Math.abs(ahead) < v.half + 2.3 && lat < 2.2 && !paused) { const kmh = Math.abs(speed) * 3.6 + v.sp * 3.6; if (kmh > 3) { hurt(Math.min(80, kmh * .7), '🚗💥 اتخبطت في عربية جاية قصادك!', 'خليك في حارتك اليمين، هدّي في الشبورة (40)، وسيب مسافة أمان 3 ثواني.'); } speed *= -.25; const sd = (dx * fz - dz * fx) > 0 ? 1 : -1; car.position.x += fz * sd * .6; car.position.z -= fx * sd * .6; }
      if (!inCar && player.visible && Math.abs(pa) < v.half + .3 && pl < 1.35 && v.sp > 1.5 && !paused) { hurtCD = 0; hurt(100, '🚚💥 عربية خبطتك وإنت ماشي على الطريق!', 'ماتمشيش على الأسفلت. امشي على الجنب بعيد عن الطريق، وبُص قبل ما تعدّي.'); }
      if (ahead > 0 && ahead < 18 && lat < 2.8) { want = 0; if (v.hornCD <= 0 && inCar && !paused) { v.hornCD = 5; SND.play(v.half > 3 ? 'horn_truck' : 'horn', v.g, { vol: .8, ref: 6 }); say('📯 عربية جاية قصادك بتزمّر! خليك في حارتك اليمين.', 2600); } }
      v.hornCD -= dt; v.sp += (want - v.sp) * Math.min(1, dt * 1.2);
      if (v.i >= lane.length) { // reached the camp: wait, then come back out of the site gate when nobody is looking
        if (!v.parked) { const sx = 10.3 + v.k * 4.6, sz = 1500; if (Math.hypot(p.x - sx, p.z - (sz - 7)) > .6 && !v.bay) { driveTo(v.g, sx, sz - 7, 3, dt); } else { v.bay = true; const dz2 = sz - p.z; v.g.rotation.y += Math.atan2(Math.sin(Math.PI - v.g.rotation.y), Math.cos(Math.PI - v.g.rotation.y)) * Math.min(1, dt * 3); if (dz2 > .2) p.z += Math.min(dz2, 1.5 * dt); else { v.parked = true; v.sp = 0; } } }
        else if (Math.hypot(refPos().x - lane[0][0], refPos().z - lane[0][1]) > 150 && Math.hypot(refPos().x - p.x, refPos().z - p.z) > 150) { p.set(lane[0][0], 0, lane[0][1]); v.g.rotation.y = 0; v.i = 1; v.parked = v.bay = false; }
      } else if (driveTo(v.g, lane[v.i][0], lane[v.i][1], v.sp, dt)) v.i++;
      v.g.children.forEach(ch => { if (ch.isGroup && ch.position.y < .7) ch.rotation.x += v.sp * dt / .5; });
      v.solid.x = p.x; v.solid.z = p.z;
    }
  }
  // new equipment at the inspection point (mission 3)
  const EQS = {
    loader: { name: 'لودر', ic: '🚜', model: loader, st: [0, 2.95, .18], to: [[34, 165], [-55, 165], [-55, 92]], where: 'بلوك 1',
      checks: [['calib', '📄 شهادة المعايرة (Third party)', 'سارية لحد 05/2027 ✔', '❌ منتهية من 08/2026'], ['vlic', '🚜 رخصة المعدة', 'سارية ✔', '❌ منتهية'], ['lic', '🪪 رخصة السواق', 'درجة أولى سارية ✔', '❌ منتهية'], ['id', '🆔 بطاقة السواق', 'موجودة ✔', ''],
        ['tyre', '🛞 الكاوتش', 'سليم ✔', '❌ كاوتش مشقوق'], ['leak', '🛢️ تسريب زيت أو هيدروليك', 'مفيش ✔', '❌ تسريب هيدروليك'], ['bucket', '🪣 الجردل والسنون والبنوز', 'سليمة ✔', '❌ بنز الجردل مكسور'], ['brake', '🛑 الفرامل وفرامل اليد', 'شغالة ✔', '❌ فرامل اليد مش ماسكة'],
        ['alarm', '🔊 إنذار الرجوع (Back alarm)', 'شغال ✔', '❌ مش شغال'], ['lights', '💡 الكشافات والفلاشر', 'شغالين ✔', '❌ الفلاشر عطلان'], ['mirror', '🪞 المرايات والكاميرا', 'سليمة ✔', '❌ المراية مكسورة'], ['horn', '📯 الكلاكس', 'شغال ✔', ''],
        ['glass', '🪟 زجاج الكابينة (ROPS)', 'سليم ✔', '❌ مشروخ'], ['ext', '🧯 طفاية حريق', 'موجودة ومشحونة ✔', '❌ مفيش طفاية'], ['belt', '🪢 حزام الأمان', 'سليم ✔', '❌ مقطوع'], ['kit', '🩹 شنطة إسعاف', 'موجودة ✔', '']] },
    crane: { name: 'ونش', ic: '🏗️', model: crane, st: [.6, 2.05, 4.15], to: [[34, 165], [0, 165], [0, -112], [45, -112], [45, -196]], where: 'بلوك 6',
      checks: [['calib', '📄 شهادة الفحص (Third party)', 'سارية لحد 04/2027 ✔', '❌ منتهية'], ['chart', '📊 جدول الأحمال (Load chart) في الكابينة', 'موجود ✔', '❌ مش موجود'], ['lmi', '🖥️ جهاز حد الحمل LMI/SLI', 'شغال ✔', '❌ عطلان ومتعطّل بالقصد'], ['outrig', '🦵 الرجول والقواعد (Outriggers & pads)', 'سليمة والقواعد موجودة ✔', '❌ مفيش قواعد'],
        ['hook', '🪝 الخطاف ولسان الأمان (Safety latch)', 'سليم ✔', '❌ لسان الأمان مكسور'], ['rope', '🧵 السلك (Wire rope)', 'سليم ✔', '❌ فيه قطع وتنسيل'], ['slings', '⛓️ شهادات السلينج والشاكلات', 'سارية وكود اللون صح ✔', '❌ من غير شهادة'], ['anemo', '🌬️ جهاز قياس الهوا (Anemometer)', 'شغال ✔', ''],
        ['lic', '🪪 رخصة مشغّل الونش', 'سارية ✔', '❌ منتهية'], ['rigger', '🧑‍🔧 شهادة الريجر (Rigger)', 'سارية ✔', '❌ الريجر من غير شهادة'], ['limit', '⛔ حدّاد رفع الخطاف (Anti two-block)', 'شغال ✔', '❌ مش شغال'], ['leak', '🛢️ تسريب هيدروليك', 'مفيش ✔', '❌ تسريب'],
        ['alarm', '🔊 إنذار الرجوع والفلاشر', 'شغالين ✔', '❌ مش شغالين'], ['ext', '🧯 طفاية حريق', 'موجودة ✔', '❌ مفيش طفاية']] },
    excavator: { name: 'حفار', ic: '⛏️', model: excavator, st: null, to: [[34, 165], [0, 165], [0, -112], [-60, -112], [-60, -140]], where: 'بلوك 5',
      checks: [['calib', '📄 شهادة الفحص (Third party)', 'سارية ✔', '❌ منتهية'], ['lic', '🪪 رخصة السواق', 'سارية ✔', '❌ منتهية'], ['id', '🆔 بطاقة السواق', 'موجودة ✔', ''], ['track', '⛓️ الجنزير والبكرات', 'سليم ✔', '❌ الجنزير سايب'],
        ['coupler', '🔩 مسمار أمان الوصلة السريعة (Quick coupler)', 'متركب ✔', '❌ مفيش مسمار أمان'], ['hose', '🛢️ خراطيم الهيدروليك', 'سليمة ✔', '❌ خرطوم بيسرّب'], ['swing', '🔊 إنذار الحركة والدوران والفلاشر', 'شغالين ✔', '❌ الفلاشر عطلان'], ['mirror', '🪞 المرايات', 'سليمة ✔', '❌ مكسورة'],
        ['glass', '🪟 زجاج وحماية الكابينة (FOPS)', 'سليم ✔', '❌ مشروخ'], ['belt', '🪢 حزام الأمان', 'سليم ✔', ''], ['ext', '🧯 طفاية حريق', 'موجودة ✔', '❌ مفيش طفاية'], ['lock', '🔒 ذراع قفل الهيدروليك (Safety lever)', 'شغال ✔', '❌ مش بيقفل']] },
  }, EQ = EQS[DAY.eq];
  const newL = EQ.model(); newL.position.set(34, 0, 220); newL.rotation.y = Math.PI; const newLS = addSolid(34, 220, 3, newL);
  const addStk = g => EQ.st ? sticker(g, ...EQ.st) : sticker(g.userData.up, -.65, 1.85, 1.33);
  let newWork = null; // {x,z} once a non-loader machine is at work
  // ---- day-specific hazards ----
  let grind = null, gasC = null, gen = null, phoneW = null; const sparks = [];
  if (DN === 2) {
    grind = { w: worker({ shirt: 0x7c2d12, vest: 0xff7a00, gloves: true }, -108, 0, -44, Math.PI / 2, 'work'), card: [] };
    box(3, .12, .12, 0x6b7280, -106.6, .8, -44); box(.3, .8, .3, 0x374151, -105.4, .4, -44); box(.3, .8, .3, 0x374151, -107.8, .4, -44);
    for (let i = 0; i < 5; i++) { const b = box(1.1, .4 + Math.random() * .5, .9, 0xc8a26b, -104.5 + Math.random() * 1.5, .3, -41.5 - Math.random() * 1.5); b.rotation.y = Math.random(); grind.card.push(b); }
    box(.12, .12, .35, 0x1d4ed8, .02, -.66, .2, grind.w.userData.arms[1], false);
    for (let i = 0; i < 14; i++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(.04, .04, .04), basic(i % 2 ? 0xffd166 : 0xff7b00)); scene.add(nc(sp)); sparks.push({ s: sp, t: Math.random(), a: Math.random() * 6 }); }
    gasC = { g: [] };
    for (let i = 0; i < 4; i++) { const c = cyl(.17, .17, 1.4, i % 2 ? 0x16a34a : 0x111827, 150 + i * .5, .18, 212 + (i % 2) * .3); c.rotation.z = Math.PI / 2; c.rotation.y = i * .3; gasC.g.push(c); }
    board(['أسطوانات غاز', 'Gas cylinders'], '#16a34a', '#fff', 151, 215.5, 0, 2.2, .8, 1);
  }
  if (DN === 3) {
    gen = { g: new THREE.Group(), puddle: null }; gen.g.position.set(-125, 0, -131); scene.add(gen.g);
    box(3.4, 1.7, 1.5, 0x15803d, 0, 1.05, 0, gen.g); box(3.5, .25, 1.6, 0x111827, 0, .12, 0, gen.g); box(.9, .8, .04, 0x0f172a, -.9, 1.2, .77, gen.g, false); exhaust(gen.g, 1.2, 2.3, -.3);
    { const lt = new THREE.Mesh(new THREE.PlaneGeometry(1.4, .45), new THREE.MeshBasicMaterial({ map: signT(['مولد', 'Generator'], '#ffffff', '#15803d', 256, 82) })); lt.position.set(.6, 1.4, .77); gen.g.add(lt); }
    const oil = new THREE.MeshPhongMaterial({ color: 0x140d06, shininess: 120, specular: 0x887766, transparent: true, opacity: .88 }); gen.puddle = new THREE.Mesh(new THREE.CircleGeometry(1.3, 20), oil); gen.puddle.rotation.x = -Math.PI / 2; gen.puddle.position.set(-124, .035, -129.8); scene.add(gen.puddle);
    { const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(-123.4, 1, -130.3), new THREE.Vector3(-121, .05, -129), new THREE.Vector3(-110, .05, -128), new THREE.Vector3(-101, .05, -130)]); mesh(new THREE.TubeGeometry(curve, 30, .05, 6), 0x111111, 0, 0, 0); }
    addSolid(-125, -131, 2);
    phoneW = walker({ shirt: 0x9a3412, vest: 0xd4f000 }, [[48, 38], [104, 38]], .9); phoneW.g.userData.carry = true; phoneW.g.userData.arms[1].rotation.x = -1.35; phoneW.g.userData.arms[1].rotation.z = -.25;
    phoneW.phone = box(.08, .15, .03, 0x111111, 0, -.62, .1, phoneW.g.userData.arms[1], false); phoneW.g.userData.head.rotation.x = .35;
  }
  // mission props: diesel spill (day 2), fire in the laydown (day 2), cut hand (day 3)
  const spillG = new THREE.Group(); spillG.visible = false; scene.add(spillG);
  { const oil = new THREE.MeshPhongMaterial({ color: 0x140d06, shininess: 120, specular: 0x887766, transparent: true, opacity: .88 }); for (const [x, z, r] of [[121.5, 203.5, 1.8], [119.8, 205, 1.2], [122.6, 205.6, .9]]) { const pd = new THREE.Mesh(new THREE.CircleGeometry(r, 20), oil); pd.rotation.x = -Math.PI / 2; pd.position.set(x, .04, z); spillG.add(pd); } }
  const fireG = new THREE.Group(); fireG.position.set(208, 0, 190); fireG.visible = false; scene.add(fireG); const flames = [];
  for (let i = 0; i < 7; i++) { const f = new THREE.Mesh(new THREE.ConeGeometry(.35 + Math.random() * .3, 1.4 + Math.random(), 8), basic(i % 2 ? 0xff7a00 : 0xffd000)); f.position.set((Math.random() - .5) * 2.2, .7, (Math.random() - .5) * 1.6); fireG.add(f); flames.push(f); }
  const smokes = []; for (let i = 0; i < 6; i++) { const sm = new THREE.Mesh(new THREE.SphereGeometry(.5, 8, 6), new THREE.MeshBasicMaterial({ color: 0x374151, transparent: true, opacity: .5 })); fireG.add(sm); smokes.push({ s: sm, t: i / 6 }); }
  const FA = { x: -84, z: -150 }; const faW = worker({ shirt: 0x334155, vest: 0xd4f000 }, FA.x, 0, FA.z, 0, 'work', false);
  const faBlood = mesh(new THREE.SphereGeometry(.09, 8, 6), 0xb91c1c, 0, -.64, .02, faW.userData.arms[0], false); faBlood.visible = false;
  worker({ shirt: 0x334155, vest: 0xd4f000 }, 30.4, 0, 223, 1.6, 'idle');
  board(['نقطة فحص المعدات', 'Equipment Inspection'], '#7c3aed', '#fff', 40, 232, Math.PI, 3.2, 1.2);

  // ---------------- build instanced meshes ----------------
  function buildInst(k, geo, material, shadow = true) { const L = INST[k]; if (!L.length) return; const im = new THREE.InstancedMesh(geo, material, L.length); L.forEach(([x, y, z, ry, rx], i) => { e3.set(rx || 0, ry || 0, 0); q.setFromEuler(e3); v3.set(x, y, z); m4.compose(v3, q, s3); im.setMatrixAt(i, m4); }); im.castShadow = shadow; im.receiveShadow = true; im.computeBoundingSphere(); scene.add(nc(im)); }
  buildInst('post', new THREE.BoxGeometry(.07, 1.1, .07), mat(0x111827), false);
  buildInst('cone', new THREE.ConeGeometry(.25, .7, 10), mat(0xf97316), false);
  buildInst('pile', new THREE.BoxGeometry(.16, 2.2, .16), mat(0x9ca3af));
  buildInst('tube', new THREE.BoxGeometry(11, .14, .14), mat(0x6b7280));
  { const tt = panelT1.clone(); tt.wrapS = tt.wrapT = THREE.RepeatWrapping; tt.repeat.set(1, 9); tt.center.set(.5, .5); tt.rotation = Math.PI / 2; tt.needsUpdate = true; buildInst('table', new THREE.BoxGeometry(10, .07, 3.6), new THREE.MeshLambertMaterial({ map: tt })); }

  // ---------------- player car + player ----------------
  const car = pickup(0xf8fafc); car.position.set(0, 0, 1480); car.rotation.y = Math.PI;
  const bcn = new THREE.Mesh(new THREE.BoxGeometry(.9, .14, .22), basic(0xff8a00)); bcn.position.set(0, 2.03, .45); car.add(bcn);
  cyl(.02, .02, 1.7, 0x111827, .85, 2.2, -2.4, car, 6); const flg = box(.42, .3, .02, 0xdc2626, .85, 2.95, -2.2, car, false);
  const beamT = cv(64, 256, (x) => { const g = x.createLinearGradient(0, 256, 0, 0); g.addColorStop(0, 'rgba(255,250,210,.85)'); g.addColorStop(1, 'rgba(255,250,210,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(26, 256); x.lineTo(38, 256); x.lineTo(64, 0); x.lineTo(0, 0); x.closePath(); x.fill(); });
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(7, 18), new THREE.MeshBasicMaterial({ map: beamT, transparent: true, depthWrite: false, fog: false })); beam.rotation.x = -Math.PI / 2; beam.position.set(0, .06, 11.6); beam.visible = false; car.add(beam);
  const player = new THREE.Group(); scene.add(player);
  const model = person({ shirt: 0x7f1d1d, vest: 0xdc2626, helmet: 0x16a34a, gloves: true }); scene.remove(model); player.add(model); player.visible = false;
  const phone = box(.08, .32, .03, 0x111111, 0, -.62, .1, model.userData.arms[1], false); phone.visible = false;
  const pEar = new THREE.Group(); model.userData.head.add(pEar); pEar.visible = false;
  for (const sd of [-1, 1]) { const e = cyl(.085, .085, .08, 0xfacc15, sd * .19, 0, 0, pEar, 12); e.rotation.z = Math.PI / 2; } box(.42, .04, .05, 0x111827, 0, .17, 0, pEar, false);
  const drv = person({ shirt: 0x475569, vest: 0xd4f000, helmet: 0xf8fafc }); drv.visible = false;
  const carCol = 2.4;
  const arrow = new THREE.Group(); scene.add(nc(arrow));
  { const sh = new THREE.Shape([[-.26, -1], [.26, -1], [.26, .05], [.72, .05], [0, 1.1], [-.72, .05], [-.26, .05]].map(([x, y]) => new THREE.Vector2(x, y)));
    const geo = new THREE.ExtrudeGeometry(sh, { depth: .16, bevelEnabled: true, bevelThickness: .05, bevelSize: .05, bevelSegments: 2 }); geo.rotateX(Math.PI / 2); geo.center();
    const a1 = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x22c55e, depthTest: false, transparent: true, opacity: .95 })); a1.renderOrder = 12; arrow.add(a1);
    const a2 = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x064e3b, depthTest: false, transparent: true, opacity: .9 })); a2.scale.set(1.22, .6, 1.14); a2.position.y = -.06; a2.renderOrder = 11; arrow.add(a2);
    const hi = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xbbf7d0, depthTest: false, transparent: true, opacity: .55 })); hi.scale.set(.45, 1.1, .55); hi.position.set(0, .02, .1); hi.renderOrder = 13; arrow.add(hi); }

  // ---------------- inspectables ----------------
  const items = [];
  const V = (id, label, at, r, y, right, wrong, tip, obs) => items.push({ id, kind: 'v', bad: true, label, at, r, y, answer: right, opts: [right, wrong, OK], tip, obs });
  const G = (id, label, at, r, y, d1, d2, tip) => items.push({ id, kind: 'v', bad: false, label, at, r, y, answer: OK, opts: [OK, d1, d2], tip });
  const D = (id, label, at, r, y, bad, docs, tip) => items.push({ id, kind: 'doc', bad, label, at, r, y, answer: bad ? DOC_BAD : DOC_OK, opts: [DOC_OK, DOC_BAD], docs, tip, foot: true });
  const N = (id, label, at, r, y, right, wrongs, tip) => { items.push({ id, kind: 'nm', bad: false, label, at, r, y, answer: right, opts: [right, ...wrongs], tip, hidden: true }); };
  V('riders', 'بيك أب ماشية في الموقع', pk, 9, 3.6, 'عمال راكبين في صندوق العربية وهي ماشية', 'العربية لونها أبيض', 'ممنوع ركوب الأفراد في صندوق العربية. الركوب في الكابينة بس، بحزام الأمان، وعلى قد عدد الكراسي.', ACT);
  V('noflag', 'جريدر بيسوّي في بلوك 1', g1, 11, 5, 'معدة شغالة من غير فلاج مان (Banksman)', 'الجريدر بيمشي ببطء', 'أي معدة شغالة لازم معاها فلاج مان بالأعلام الحمرا والخضرا، يبعد الناس عن النقط العميا وينظم الحركة.', COND);
  G('roller', 'هراس بيدمك في بلوك 1', r1, 10, 5, 'الهراس من غير فلاج مان', 'السرعة عالية', 'الهراس معاه فلاج مان ماشي جنبه بالأعلام ومبعّد الناس عن مساره، وعليه استيكر الفحص. ده المطلوب مع كل معدة شغالة.');
  G('water', 'عربية مية الرش في بلوك 1', wt, 10, 4.5, 'بتبوّظ الأرض', 'مفيش داعي للرش', 'رش المية بيقلل التراب (Dust control) وده بيحمي صدر العمال ويحسّن الرؤية للسواقين.');
  V('jerry', 'تموين الجريدر في بلوك 1', { x: -151.5, z: 37 }, 8, 4.6, 'تموين بالجراكن وخرطوم وفيه تسريب سولار على الأرض', 'السواق مش موجود', 'التموين من الجراكن بخرطوم بيعمل تسريب وتلوث للتربة وخطر حريق. الصح: عربية تموين، صينية تنقيط (Drip tray)، طفاية جنبها، الموتور مطفي، و Spill kit لو حصل تسريب.', ACT);
  G('flag', 'لودر شغال في بلوك 2', g2, 11, 5, 'مفيش حد بينظم الحركة', 'الفلاج مان واقف غلط', 'شغل مظبوط: فلاج مان لابس مهماته ومعاه علم أحمر وأخضر، وواقف في مكان السواق شايفه.');
  V('pile', 'ماكينة دق البايلات في بلوك 2', rig, 9, 8, 'عامل جوه منطقة الأقماع قريب من المطرقة ومن غير واقي ودن', 'الماكينة لونها برتقاني', 'منطقة الماكينة مقفولة بالأقماع (Exclusion zone) وممنوع الدخول. ودق البايلات صوته عالي جدًا، فواقي الودن (Ear muffs) إلزامي لأي حد قريب، زي الفلاج مان اللي واقف برّه.', ACT);
  V('parked', 'لودر واقف لوحده في بلوك 2', rp, 9, 4.6, 'معدة مركونة عشوائي برّه منطقة الباركينج', 'اللودر محتاج غسيل', 'المعدات بعد الشغل تتركن في منطقة الباركينج المعلّمة بالشريط واللوحة، مش في نص الموقع.', ACT);
  V('underload', 'رفع طبالي بالونش في بلوك 3', { x: -81.5, z: -48 }, 12, 7, 'الطبالي متعلقة في الهوا وعامل بيعدّي من تحت الحمل', 'الونش لونه أحمر', 'الرفعة نفسها مظبوطة: الأقماع، الرجول (Outriggers) على قواعد خشب، حبال توجيه (Tag lines)، وخطة رفع وتصريح. الغلط إن الحمل متساب متعلق والعامل بيعدّي من تحته. <b>ممنوع حد يقف أو يعدّي تحت حمل متعلق</b>، والحمل مايتسابش في الهوا: ينزل على الأرض على طول.', ACT);
  V('smoke', 'عامل جنب البلدوزر في بلوك 3', smoker, 6, 2.7, 'بيدخّن في الموقع جنب المعدات', 'واقف من غير شغل', 'التدخين ممنوع جوه الموقع إلا في المكان المخصص بعيد عن الوقود والكرتون والمعدات.', ACT);
  G('survey', 'المساحين في بلوك 3', { x: -151.5, z: -28 }, 7, 3, 'مش لابسين سديري', 'واقفين في الشمس', 'شغل مظبوط: خوذة وسديري وسيفتي شوز، وغطا الوش من الشمس والتراب مسموح طالما المهمات كاملة.');
  G('pair', 'عمال شايلين لوح في بلوك 4', pairN.g, 7, 3.2, 'المفروض يشيله واحد بس', 'لازم يشيلوه بالرافعة', 'شيل اللوح بشخصين وبجوانتي صح. اللوح كبير ومساحته بتمسك هوا، فاللي يشيله لوحده ممكن يتزق ويقع.');
  V('alone', 'عامل شايل لوح في بلوك 4', aloneN.g, 6, 3.4, 'شايل لوح لوحده فوق راسه وفيه هوا ومن غير جوانتي', 'ماشي ببطء', 'الألواح بتتشال بشخصين وبجوانتي، ويتوقف التركيب لو الهوا عالي (بُص على كُم الهوا Wind sock). اللوح بيمسك الهوا زي الشراع.', ACT);
  V('cardboard', 'كرتون التغليف في بلوك 4', { x: 164, z: -95 }, 9, 2, 'كرتون مرمي ومتطاير: خطر حريق وتلوث', 'الكرتون نضيف', 'كرتون الألواح يتلم أول بأول ويتربط في منطقة المخلفات. ده خطر حريق، ولو الهوا شاله ممكن يخبط حد أو يعطل سواق.', COND);
  V('socket', 'وصلات كهربا في أوضة السكن 1', { x: -13, z: 1513.4 }, 2.6, 1, 'وصلات راكبة في بعض (Daisy chain) وعليها دفاية وكاتل: حمل زيادة', 'الأوضة مش متروّقة', 'الوصلات الراكبة في بعض بتسخن وبتولّع، وخصوصًا بالليل والناس نايمة. ممنوع الدفايات والسخانات في الأوض، وكل جهاز على بريزة ثابتة، وكاشف دخان في كل أوضة.', COND);
  V('gascan', 'مطبخ الكانتين', { x: -28.6, z: 1489.7 }, 2.8, 1.5, 'أنبوبة الغاز جوه المطبخ جنب البوتاجاز', 'الأكل كتير', 'أنابيب الغاز تتحط برّه المطبخ في قفص حديد متهوّي ومقفول، وتتوصل بخرطوم معتمد ومحبس، وجنب المطبخ طفاية وبطانية حريق.', COND);
  G('campfe', 'طفاية الكانتين', { x: -20.6, z: 1494.6 }, 2.4, 1.6, 'الطفاية مش في مكانها', 'لازم تتشال من على الحيطة', 'الطفاية متعلقة جنب الباب ومتفحصة، وفيه بطانية حريق وكاشف دخان في السقف. ده المطلوب في أي مطبخ.');
  for (const id of ['socket', 'gascan', 'campfe']) items.find(i => i.id === id).free = true;
  V('drum', 'بكر كابلات في بلوك 5', { x: -109.5, z: -142 }, 6, 2.6, 'البكر واقفة من غير خوابير (Chocks)، ممكن تتدحرج بالهوا', 'لون البكر غامق', 'بكر الكابلات تقيلة جدًا. تتحط على أرض مستوية وتتسند بخوابير (Chocks) من الناحيتين، عشان الهوا أو الميل ميدحرجهاش وتفرم حد.', COND);
  V('trench', 'حفر خط الكابلات في بلوك 5', { x: -100, z: -176 }, 12, 1.8, 'حفرة مفتوحة طويلة من غير حواجز ولا علامات', 'الحفرة مستقيمة', 'حفر الكابلات لازمه حواجز أو شريط تحذير وعلامات، ومعابر آمنة، وسلم للنزول لو أعمق من 1.2 متر، والتربة الطالعة بعيد عن الحرف.', COND);
  V('opendoor', 'كشك كهربا في بلوك 6', { x: 70, z: -170 }, 9, 3.6, 'باب الكشك مفتوح وفيه كهربا، ومفيش عليه ورق فحص', 'الكشك لونه رمادي', 'الكشك لازم يفضل مقفول بالقفل، ومحدش يفتحه غير الكهربائي المختص بتصريح. وكمان لازم يكون عليه <b>ورق الفحص</b> (تاريخ آخر فحص والفحص الجاي) متعلق على الباب.', COND);
  V('live', 'كشك مفتوح وعامل جواه في بلوك 6', liveW, 7, 3.6, 'بيشتغل في الكابينة وهي فيها كهربا، من غير عزل وقفل (LOTO)', 'الكابينة لونها رمادي', '<b>القفل بيتحط فين؟</b> مش على باب الكابينة اللي شغال فيها! بيتحط على <b>نقطة العزل</b>: المفتاح/البريكر اللي بيغذي الكابينة (الصندوق الرمادي اللي مكتوب عليه «نقطة العزل»). بيقفل المفتاح على OFF، وكل واحد شغال يحط <b>قفله وكارته</b> باسمه، وبعدين <b>يتأكد بالجهاز إن مفيش جهد</b> (Test before touch). وفي الطاقة الشمسية خلي بالك: الألواح بتطلع كهربا DC طول ما فيه شمس، فلازم كمان تفصل مفاتيح الـ DC في الـ Combiner box.', ACT);
  G('loto', 'كشك فيه صيانة في بلوك 6', { x: 122, z: -150 }, 9, 3.6, 'المفروض القفل يتحط على باب الكابينة اللي شغال فيها', 'مش لازم ورق فحص', 'ده الصح: نقطة العزل مقفولة على OFF وعليها <b>قفل أحمر وكارت</b> باسم الكهربائي، وورق الفحص متعلق على الكشك، والكهربائي لابس جوانتي عازل وواقي وش (Arc flash). القفل مكانه على <b>نقطة العزل</b> مش على باب الكابينة.');
  V('height', 'منطقة التشوين', onTop, 9, 4.5, 'واقف فوق الكونتينر من غير حزام أمان', 'الكونتينر أزرق', 'الشغل فوق 1.8 متر محتاج حزام أمان متشبك في نقطة ثابتة أو سلم/سقالة، والأحسن تتجنب الطلوع فوق الكونتينرات خالص.', ACT);
  V('nohelmet', 'عامل ماشي جنب الطريق', nh.g, 5, 2.6, 'ماشي في الموقع من غير خوذة', 'ماشي ببطء', 'الخوذة إلزامية في الموقع كله، حتى لو ماشي بس. وقّفه بأدب واشرحله.', ACT);
  V('litter', 'جنب مظلة الاستراحة', { x: -85.4, z: 187 }, 6, 1.4, 'زبالة وأزايز مرمية على الأرض جنب الصناديق', 'الصناديق كتير', 'كل نوع مخلفات في الصندوق بتاعه حسب اللون، ومفيش حاجة تترمي على الأرض. ده جزء من البيئة (Environment) في HSE.', COND);
  G('shelter', 'مظلة الاستراحة', { x: -88, z: 193 }, 8, 4, 'مفيش مية', 'الصناديق كلها لون واحد', 'مظلة مظبوطة: ضل ومية شرب باردة وصناديق فرز ملونة. الراحة في الضل والمية كل شوية بيمنعوا الإجهاد الحراري.');
  G('fuel', 'منطقة التموين', { x: 126, z: 200 }, 10, 5, 'مفيش صينية تنقيط', 'مفيش طفاية', 'ده تموين صح: عربية تموين، صينية تنقيط تحت نقطة التموين، طفاية، Spill kit أصفر، ولوحة ممنوع التدخين.');
  G('parking', 'منطقة الباركينج', { x: 78, z: 192 }, 16, 5, 'الشريط مقطوع', 'المعدات قريبة من بعض زيادة', 'الباركينج مظبوط: منطقة متحددة بالشريط وعليها لوحة، والمعدات مركونة جنب بعض في اتجاه واحد وعليها استيكر الفحص.');
  D('docDozer', 'بلدوزر في الباركينج', { x: 60, z: 197 }, 6, 4.4, false, { sticker: 'Inspected', check: 'متقفلة ومتمضية ✔', calib: 'سارية لحد 03/2027 ✔', lic: '<b>رخصة السواق:</b> سارية لحد 2028 ✔', id: 'موجودة ✔' }, 'الورق كامل: شهادة معايرة سارية، رخصة سواق سارية، قائمة الفحص اليومي متمضية، والاستيكر موجود.');
  D('docExc', 'حفار شغال في بلوك 5', { x: -60, z: -170 }, 7, 4.8, true, { sticker: '❌ مفيش استيكر فحص', check: '❌ مفيش قائمة فحص في الكابينة', calib: 'سارية ✔', lic: '<b>رخصة السواق:</b> سارية ✔', id: 'موجودة ✔' }, 'أي معدة جوه الموقع من غير ورقة الفحص والاستيكر مخالفة، حتى لو شغالة كويس. توقف لحد ما تتفحص وتاخد الاستيكر.');
  D('docRoller', 'هراس في بلوك 5', { x: -145, z: -165 }, 7, 4.2, true, { sticker: 'Inspected', check: 'متمضية ✔', calib: 'سارية ✔', lic: '<b>رخصة السواق:</b> ❌ منتهية من 01/10/2026', id: 'موجودة ✔' }, 'الاستيكر مش كفاية لوحده! رخصة السواق منتهية، يبقى مينفعش يسوق لحد ما يجدد أو يتغير بسواق رخصته سارية. وكمان فيه عامل واقف لازق في الهراس (نقطة عمياء). المعدة المفحوصة اللي فيها مشكلة تتركن في الباركينج لحد ما تتحل، واللي فحصها مش كامل تطلع برّه الموقع خالص.');
  // the new loader (mission 3) goes to work in block 1 — sometimes without a flagman
  const NEWFLAG = Math.random() < .5, DAY_EQ_LOADER = DAY.eq === 'loader';
  if (NEWFLAG) V('newflag', `ال${EQ.name} الجديد شغال في ${EQ.where}`, newL, 11, 5, 'المعدة نزلت الشغل من غير فلاج مان', `ال${EQ.name} جديد ونضيف`, 'المعدة حتى لو لسه مفحوصة وجديدة، أول ما تشتغل لازم معاها فلاج مان. يتجاب واحد من العمال المدرّبين اللي حضروا الـ TBT.', COND);
  else G('newok', `ال${EQ.name} الجديد شغال في ${EQ.where}`, newL, 11, 5, 'مفيش داعي لفلاج مان طالما المعدة جديدة', 'الاستيكر ملوش لازمة', `ممتاز: ال${EQ.name} عليه استيكر الفحص اللي إنت حطيته، وجه معاه فلاج مان من العمال اللي حضروا الـ TBT.`);
  if (grind) V('grinder', 'عامل بيقص حديد في بلوك 3', grind.w, 7, 2.8, 'بيقص بالصاروخ من غير واقي وش، والشرر طاير على كرتون جنبه', 'الحديد طويل', 'القص بالصاروخ (Grinder) شغل ساخن: تصريح Hot work، واقي وش كامل ونضارة وجوانتي، والصاروخ عليه الغطا (Guard)، وتبعد أي حاجة بتولّع 10 متر أو تغطيها ببطانية حريق، وطفاية ومراقب حريق (Fire watch).', ACT);
  if (gasC) V('gas', 'أسطوانات غاز جنب التشوين', { x: 151, z: 212 }, 7, 1.6, 'أسطوانات غاز نايمة على الأرض من غير سلسلة ولا غطا', 'الأسطوانات ألوانها مختلفة', 'الأسطوانات تتخزن <b>واقفة ومتربطة بسلسلة</b> في قفص متهوّي، وعليها الغطا (Valve cap)، بعيد عن الشمس والزيوت، والأكسجين بعيد عن الغاز القابل للاشتعال 6 متر أو حاجز.', COND);
  if (gen) V('gen', 'مولد كهربا في بلوك 5', { x: -125, z: -131 }, 8, 3, 'المولد بيسرّب زيت ومن غير صينية ولا أرضي (Earthing) ولا طفاية', 'المولد لونه أخضر', 'المولد لازم: <b>أرضي</b> (Earth rod) عشان الصعق، <b>صينية تنقيط</b> تحته، <b>طفاية</b> جنبه، و RCD في اللوحة، والكابلات تتفحص ومتترمّيش في الطريق.', COND);
  if (phoneW) V('phone', 'عامل ماشي في بلوك 2', phoneW.g, 6, 2.6, 'ماشي وعينه في الموبايل جنب معدة شغالة', 'ماشي ببطء', 'الموبايل وانت ماشي في الموقع بيشغلك عن المعدات اللي حواليك والحفر. لو لازم تكلم: اقف في مكان آمن بعيد عن الحركة.', ACT);
  items[items.length - 1].hidden = true; const newItem = items[items.length - 1];
  N('steel', 'حديدة وقعت في بلوك 3', { x: -125, z: -21.5 }, 7, 2, 'Near Miss – كانت هتعوّر حد ونجينا', ['Accident – حادثة', 'مفيش حاجة طالما محدش اتعوّر'], 'حديدة وقعت من على الهيكل جنب العمال، <b>ومحدش اتأذى ولا فيه خساير في المعدات أو الخامات</b>، يبقى ده <b>Near Miss</b>. الإجراء: وقف الشغل فوق، بلّغ وسجّل، اربط العدد والحديد (Tool lanyards)، اعمل منطقة ممنوع الوقوف تحت الشغل، وTBT عن الأجسام الساقطة (Dropped objects).');
  const steelItem = items[items.length - 1];
  let VIOL = items.filter(i => i.bad).length;
  // observation details for each violation: what it can lead to (cq + wrong cw), risk level (rk), corrective action (fx) and the scene fix
  const HI = 'عالية 🔴', MED = 'متوسطة 🟠', LOW = 'قليلة 🟢', RISKS = [HI, MED, LOW];
  const NOISE = [{ x: 128, z: 86, r: 20, t: 'ماكينة دق البايلات', on: () => permit }, { x: -108, z: -44, r: 10, t: 'الصاروخ (Grinder)', on: () => !!grind && permit }, { x: -125, z: -131, r: 12, t: 'المولد', on: () => !!gen }];
  board(['منطقة ضوضاء', 'لازم واقي ودن 🎧'], '#1d4ed8', '#fff', 114, 86, Math.PI / 2, 2.6, 1.1);
  const OB = {
    riders: { cq: 'وقوع من الصندوق وإصابات خطيرة لو العربية فرملت أو اتقلبت', cw: ['العربية تصرف بنزين أكتر', 'الشغل يتأخر شوية'], rk: HI, fx: 'العربية وقفت، والعمال نزلوا من الصندوق وركبوا في الكابينة بالحزام.', fix: () => { pkN.hold = 7; riders.forEach((r, i) => { const w = new THREE.Vector3(); r.getWorldPosition(w); pk.remove(r); scene.add(r); r.position.set(w.x, 0, w.z); const door = new THREE.Vector3(i ? 1.4 : -1.4, 0, .4); pk.localToWorld(door); goTo(r, [[door.x, door.z]], 1.4, () => scene.remove(r)); }); } },
    noflag: { cq: 'المعدة تدهس عامل في النقطة العميا', cw: ['الجريدر يبوّظ التسوية', 'السواق يتعب'], rk: HI, fx: 'جه فلاج مان من العمال اللي في الـ TBT ووقف مع الجريدر.', fix: () => { g1N.flag = mkFlag(-30, 200); } },
    jerry: { cq: 'حريق وتلوث للتربة من السولار المسكوب', cw: ['الجراكن تتسرق', 'السولار يقل'], rk: HI, fx: 'الجراكن والخرطوم اتشالوا، واتحط صينية تنقيط وطفاية و Spill kit، والتموين بقى من عربية التموين.', fix: (now) => { const pud = jerryStuff.filter(o => o.geometry && o.geometry.type === 'CircleGeometry'); jerryStuff.forEach(o => { if (!pud.includes(o)) o.visible = false; }); npcOf(jerryW).pose = 'idle';
      box(2, .12, 1.4, 0x1f2937, -151.9, .06, 37.8); cyl(.16, .16, .7, 0xdc2626, -154, .35, 36.4); box(.8, .6, .5, 0xfacc15, -154.8, .3, 38.2);
      const bags = () => { for (const [x, z] of [[-155.6, 35.6], [-156.4, 36.3]]) { cyl(.32, .38, .7, 0xfacc15, x, .35, z); cyl(.33, .33, .1, 0x111111, x, .5, z); } };
      if (now) { pud.forEach(o => o.visible = false); bags(); return; }
      const pads = pud.map(o => box(o.geometry.parameters.radius * 1.5, .03, o.geometry.parameters.radius * 1.5, 0xfde047, o.position.x, .06, o.position.z));
      setTimeout(() => { let k = 1; const iv = setInterval(() => { k -= .05; pud.forEach(o => o.scale.setScalar(Math.max(.01, k))); pads.forEach(b => b.scale.set(Math.max(.01, k), 1, Math.max(.01, k))); if (k <= 0) { clearInterval(iv); pud.forEach(o => o.visible = false); pads.forEach(b => b.visible = false); bags(); say('🛢️ السولار المسكوب اتشفط بالـ Spill kit، والرمل الملوث اتشال في أكياس مخلفات خطرة. عربية التموين جاية تموّن الجريدر صح.', 4500);
        const t2 = tanker(0xe5e7eb, 'سولار'); t2.position.set(34, 0, 172); const t2S = addSolid(34, 172, 3.4, t2); mTrip(t2, [[0, 165], [0, 10], [-146, 10], [-146, 30]], 8, t2S); } }, 120); }, 2200); } },
    pile: { cq: 'فقدان سمع، وإصابة من المطرقة أو حاجة طايرة', cw: ['الماكينة تسخن', 'البايلات تتعوج'], rk: HI, fx: 'العامل خرج برّه الأقماع ولبس واقي الودن.', fix: () => goTo(pileW, [[123, 92.5], [121.5, 97]], 1.6, () => { addEar(pileW.userData.head); faceTo(pileW, 128, 86); }) },
    parked: { cq: 'حد يخبط فيها أو تتحرك لوحدها، وبتعطل الحركة', cw: ['تتوسخ من التراب', 'الكاوتش يسخن'], rk: MED, fx: 'السواق ركن اللودر في الباركينج: في مكانه المعلّم، بظهره (Reverse parking) ووشه للممر، والجردل على الأرض.', fix: () => mTrip(rp, [[150, 165], [104, 180], [96, 186], ['r', 96, 197.5, Math.PI]], 4, rpS) },
    underload: { cq: 'الحمل يقع على العامل ويموّته', cw: ['الطبالي تتأخر', 'الحبل يتوسخ'], rk: HI, fx: 'العامل اتمنع يعدّي تحت الحمل، والطبالي نزلت على الأرض، وفيه عامل بيوزّعها على أماكن التركيب.', fix: () => { underN.path = [[-66, -63], [-66, -33]]; underN.i = 0; underN.dir = 1; craneMode = 'down'; } },
    smoke: { cq: 'حريق قريب من السولار والمعدات', cw: ['ريحة وحشة بس', 'العامل يكح شوية'], rk: HI, fx: 'طفّى السيجارة، والتدخين في المكان المخصص بس.', fix: () => { smokeOff = true; glow.visible = false; puffs.forEach(e => e.s.visible = false); npcOf(smoker).pose = 'idle'; } },
    alone: { cq: 'الهوا يزق اللوح فيقع عليه، أو يتكسر ويجرح إيده', cw: ['اللوح يتوسخ', 'الشغل يبطأ'], rk: MED, fx: 'جه زميله وشالوا اللوح اتنين بالجوانتي.', fix: () => { const x = aloneN.g.position.x; scene.remove(aloneN.g); npcs.splice(npcs.indexOf(aloneN), 1); const h = humans.find(h => h.p === aloneN.g); if (h) h.alive = false; const np = pairCarry([[104, -48], [138, -48]], .9); np.g.position.x = x; const it = items.find(i => i.id === 'alone'); if (it.badge) np.g.add(it.badge); it.at = np.g; } },
    cardboard: { cq: 'حريق، والكرتون يطير في وش سواق أو عامل', cw: ['الأرض شكلها وحش بس', 'الكرتون يتبل'], rk: MED, fx: 'الكرتون اتلم واتربط واتحط في حاوية المخلفات.', fix: () => { cardB.forEach(b => b.visible = false); box(1.6, .9, 1.1, 0xc8a26b, 163, .45, -95); box(1.62, .06, 1.12, 0x1e3a8a, 163, .7, -95, scene, false); box(3, 1.4, 1.8, 0x15803d, 167, .7, -95); } },
    socket: { cq: 'حريق في السكن والعمال نايمين', cw: ['الكهربا تقطع شوية', 'الفاتورة تزيد'], rk: HI, fx: 'الوصلات والدفاية اتشالوا، واتركبت بريزة ثابتة في الحيطة.', fix: () => { sockG.visible = false; wallSock.visible = true; } },
    gascan: { cq: 'تسريب غاز وانفجار أو حريق في المطبخ', cw: ['الأكل يتأخر', 'الأنبوبة تخلص بسرعة'], rk: HI, fx: 'الأنبوبة طلعت برّه في قفص حديد متهوّي، ومتوصلة بخرطوم معتمد ومحبس.', fix: () => { gasIn.visible = false; gasHose.visible = false; gasCage.visible = true; } },
    drum: { cq: 'البكرة تتدحرج وتفرم أو تخبط عامل', cw: ['الكابل يتوسخ', 'البكرة تبهت من الشمس'], rk: MED, fx: 'اتحطت خوابير (Chocks) من الناحيتين تحت كل بكرة.', fix: () => { chocks.visible = true; } },
    trench: { cq: 'حد يقع في الحفرة أو عربية تنزل فيها', cw: ['التراب يطير', 'الكابل يتأخر'], rk: HI, fx: 'اتحط حواجز وشريط تحذير ولوحة «خطر – حفر» حوالين الحفرة.', fix: () => { trenchFence.visible = true; trenchSafe = true; } },
    opendoor: { cq: 'حد يلمس أجزاء فيها كهربا ويتصعق، وتراب يدخل الكشك', cw: ['الكشك يبرد', 'الباب يتكسر'], rk: HI, fx: 'الكهربائي قفل باب الكشك بالقفل وعلّق ورق الفحص عليه.', fix: () => { st1Close = 1; } },
    live: { cq: 'صعق كهربي أو قوس كهربي (Arc flash) ممكن يموّت', cw: ['الكابينة تسخن', 'العامل يتأخر'], rk: HI, fx: 'العامل خرج، فصل نقطة العزل على OFF، حط قفله وكارته عليها (LOTO)، اتأكد إن مفيش جهد، وبعدين رجع يشتغل.', fix: () => goTo(liveW, [[137, -200.6], [134.9, -201.4]], 1.6, () => { faceTo(liveW, 134.9, -203); setTimeout(() => { st2.handle.rotation.z = -Math.PI / 2; st2.lock.visible = true; st2Glow.visible = false; S('click'); say('🔒 <b>نقطة العزل اتقفلت</b> بالقفل والكارت، والكابينة مبقاش فيها جهد. (Test before touch)', 4200); goTo(liveW, [[137, -200.6], [137, -203.6]], 1.6, () => { liveW.rotation.y = Math.PI; }); }, 1400); }) },
    height: { cq: 'وقوع من على ارتفاع: كسور أو وفاة', cw: ['الكونتينر يتخدش', 'العامل يتشمس'], rk: HI, fx: 'العامل نزل على سلم، والطلوع بعد كده بسلم وحزام أمان بس.', fix: () => { ladder.visible = true; heightFix = 0; } },
    nohelmet: { cq: 'إصابة في الراس من حاجة واقعة أو خبطة', cw: ['ضربة شمس بس', 'شعره يتوسخ'], rk: MED, fx: 'لبس الخوذة.', fix: () => addHelmet(nh.g, 0xffc21a) },
    litter: { cq: 'تلوث للبيئة وحشرات، وممكن حريق', cw: ['المكان يبقى زحمة', 'الصناديق تتملي'], rk: LOW, fx: 'الزبالة اتلمت واتحطت في الصناديق حسب اللون.', fix: () => litterB.forEach(b => b.visible = false) },
    newflag: { cq: 'المعدة تدهس عامل في النقطة العميا', cw: ['المعدة تبوّظ الأرض', 'الاستيكر يقع'], rk: HI, fx: `جه فلاج مان من العمال اللي حضروا الـ TBT ووقف مع ال${EQ.name}.`, fix: () => { if (newN) newN.flag = mkFlag(-30, 200); else if (newWork) { const f = mkFlag(-30, 200); goTo(f, [[newWork.x + 6, newWork.z + 5]], 3.2, () => faceTo(f, newWork.x, newWork.z)); } } },
    grinder: { cq: 'شرر يدخل عينه أو يولّع الكرتون، أو الصاروخ يرد في وشه', cw: ['الحديد يتعوج', 'الصاروخ يسخن'], rk: HI, fx: 'لبس واقي الوش، والكرتون اتشال، واتحط طفاية وبطانية حريق.', fix: () => { grind.card.forEach(b => b.visible = false); const fs = box(.36, .3, .04, 0x9be7ff, 0, -.02, .2, grind.w.userData.head, false); fs.material = new THREE.MeshBasicMaterial({ color: 0x9be7ff, transparent: true, opacity: .55 }); cyl(.16, .16, .7, 0xdc2626, -110, .35, -42.5); box(1.2, .05, 1, 0x9ca3af, -104.5, .03, -42); } },
    gas: { cq: 'الأسطوانة تقع ويتكسر محبسها فتطير زي الصاروخ أو تسرّب وتولّع', cw: ['الأسطوانة تتوسخ', 'اللون يبهت'], rk: HI, fx: 'الأسطوانات وقفت في قفص متربطة بسلسلة وعليها الغطا.', fix: () => { gasC.g.forEach((c, i) => { c.rotation.set(0, 0, 0); c.position.set(149.6 + i * .45, .7, 212); box(.1, .14, .1, 0x9ca3af, 149.6 + i * .45, 1.47, 212); }); box(2.4, .05, .9, 0x475569, 150.3, 1, 212.5); for (const x of [148.9, 151.7]) box(.06, 1.8, .06, 0x475569, x, .9, 212.5); box(2.4, .04, .04, 0x9ca3af, 150.3, 1.05, 211.6); } },
    gen: { cq: 'صعق كهربي من غير أرضي، وحريق وتلوث من الزيت', cw: ['المولد يدوشر', 'الكابل يطول'], rk: HI, fx: 'اتركب أرضي للمولد، وصينية تنقيط، وطفاية، والزيت اتلم بالـ Spill kit.', fix: () => { gen.puddle.visible = false; box(3.8, .1, 1.9, 0x1f2937, -125, .05, -131); cyl(.03, .03, 1.2, 0x9ca3af, -122.8, .5, -129.6); const ec = cyl(.025, .025, 1.5, 0x16a34a, -123, .9, -130); ec.rotation.z = .9; cyl(.16, .16, .7, 0xdc2626, -127.4, .35, -129.6); } },
    phone: { cq: 'معدة تخبطه أو يقع في حفرة وهو مش واخد باله', cw: ['الموبايل يقع', 'الشحن يخلص'], rk: MED, fx: 'شال الموبايل في جيبه ومشي على الممشى بعيد عن المعدات.', fix: () => { phoneW.phone.visible = false; phoneW.g.userData.carry = false; phoneW.g.userData.head.rotation.x = 0; phoneW.path = [[48, 46], [104, 46]]; } },
    docExc: { fx: 'الحفار وقف شغل وطلع برّه الموقع خالص، ومش هيدخل تاني غير لما يتفحص وياخد استيكر Inspected.', fix: () => { exStop = true; ex.userData.up.rotation.y = 0; mTrip(ex, [[-60, -112], [0, -112], [0, 270]], 5, exS, () => { scene.remove(ex); exS.r = 0; }); } },
    docRoller: { fx: 'العامل بعد عن الهراس، والهراس اتركن في الباركينج (هو مفحوص بس سواقه رخصته منتهية) لحد ما ييجي سواق رخصته سارية.', fix: () => { goTo(r2W, [[-138, -156]], 1.6); mTrip(r2, [[-145, -112], [0, -112], [0, 165], [100, 172], [108, 186], ['r', 108, 197.5, Math.PI]], 7, r2S); } },
  };
  // problems fixed on an earlier day are already corrected today
  for (const id of DAY.fixed) { const it = items.find(i => i.id === id); if (!it) continue; OB[id].fix(true); items.splice(items.indexOf(it), 1); }
  VIOL = items.filter(i => i.bad).length;
  const posOf = it => it.at.isObject3D ? it.at.position : it.at;
  const spriteTex = (txt, bg) => cv(128, 128, (x) => { x.fillStyle = bg; x.beginPath(); x.arc(64, 64, 58, 0, 7); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 8; x.stroke(); x.fillStyle = '#fff'; x.font = '900 70px Cairo, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, 64, 70); });
  const qMark = new THREE.Sprite(new THREE.SpriteMaterial({ map: spriteTex('?', '#f59e0b'), depthTest: false })); qMark.scale.set(1.2, 1.2, 1); qMark.visible = false; qMark.renderOrder = 10; scene.add(qMark);
  const misMark = new THREE.Sprite(new THREE.SpriteMaterial({ map: spriteTex('★', '#7c3aed'), depthTest: false })); misMark.scale.set(1.8, 1.8, 1); misMark.renderOrder = 10; scene.add(misMark);
  const okTex = spriteTex('✓', '#16a34a'), noTex = spriteTex('✗', '#dc2626');

  // ---------------- state ----------------
  let paused = true, over = false, hp = 100, inCar = true, lights = false, permit = false, t0 = performance.now(), T = 0;
  let speed = 0, steer = 0, heading = Math.PI, yaw = 0, pitch = .3, camDist = 10.5, lookT = 0, hurtCD = 0, found = 0, lastMsg = 0, limiter = false, gas = false, brk = false;
  let overT = 0, overFlag = false, fogNoLightT = 0, fogFined = false, obsAsk = 0, obsOk = 0, nmCD = 0, hintCD = 0, greeted = false, acc = null, drill = null, fireOut = 0, misDelay = 0, newLMove = null, newN = null, rescue = null, injured = 0, stopCD = 0, earTold = false, call = null, phoneT = 0, storm = false, stormK = 0;
  const mine = []; const LIVES = 5; let deadShown = false; const livesLeft = () => Math.max(0, LIVES - mine.length);
  const keys = {}, joy = { id: null, ox: 0, oy: 0, x: 0, y: 0 }, look = { id: null, x: 0, y: 0 };
  const fogAt = z => clamp(Math.min(z - 1180, 1452 - z) / 45, 0, 1);
  const zoneAt = z => z > 1150 ? (fogAt(z) > .4 ? { n: 'شبورة', lim: 40 } : { n: 'طريق أسفلت', lim: 80 }) : z > 385 ? { n: 'المدق', lim: 60 } : z > 250 ? { n: 'حرم الموقع', lim: 40 } : { n: 'داخل الموقع', lim: 20 };
  const refPos = () => inCar ? car.position : player.position;
  function hud() {
    $('.w-hpbar i').style.width = Math.max(0, hp) + '%'; $('.w-hpbar i').style.background = hp > 60 ? '#22c55e' : hp > 30 ? '#f59e0b' : '#ef4444';
    $('#w-count').textContent = `⚠️ ${found}/${VIOL}`; const lv = livesLeft(); $('#w-mine').textContent = lv > 0 ? '❤️'.repeat(lv) + '🤍'.repeat(LIVES - lv) : '💔'; if (!lv && !deadShown) outOfLives();
    carBtn.querySelector('span').textContent = inCar ? 'انزل' : 'اركب'; lightBtn.classList.toggle('on', lights); root.classList.toggle('driving', inCar); $('.w-lim').classList.toggle('on', limiter);
  }
  function say(m, ms = 3200) { msgEl.innerHTML = m; msgEl.classList.add('on'); lastMsg = performance.now() + ms; }
  function radio() { tone(880, .07, 'square', .05); setTimeout(() => tone(1320, .09, 'square', .05), 110); }
  function fine(t, tip) { if (over) return; mine.push({ t, tip }); S('bad'); buzz([60, 40, 60]);
    say(`<b>🚫 مخالفة عليك: ${t}</b> (−❤️ فاضل ${livesLeft()})<br>${tip}`, 4500); hud(); }
  // every violation of yours (speeding, no lights in fog, hitting someone, getting hurt…) costs a heart ❤️; no hearts left = the day ends
  function outOfLives() { deadShown = true; setTimeout(() => { if (over || stopped) return; paused = true; speed = 0;
      showPanel(`<div class="w-badge">💔</div><h3>خلصت فرصك</h3><p>عملت <b>${mine.length} مخالفات</b> على نفسك. مسؤول السلامة لازم يبقى قدوة: لو هو نفسه بيخالف، العمال مش هيلتزموا.</p><div class="w-opts">${mine.slice(-5).map(x => `<div class="opt">🚫 ${x.t}</div>`).join('')}</div><button class="btn big" id="w-dead">شوف النتيجة</button>`);
      $('#w-dead').onclick = () => finishRound(true); }, 2500); }
  function hurt(n, why, tip) { if (hurtCD > 0 || over) return; hp -= n; hurtCD = 1.6; hud(); vig.classList.remove('hit'); void vig.offsetWidth; vig.classList.add('hit'); S('bad'); buzz([80, 40, 80]); say(`<b>${why}</b><br>${tip}`, 4500); if (hp <= 0) { hp = 0; hud(); die(why, tip); } }

  // ---------------- panels ----------------
  const hidePanel = () => { panel.classList.remove('on'); panel.innerHTML = ''; };
  const resume = () => { hidePanel(); paused = false; S('click'); };
  const showPanel = (h, closable) => { panel.innerHTML = `<div class="w-card">${closable ? '<button class="w-x" id="w-back">↩ ارجع بُص</button>' : ''}${h}</div>`; panel.classList.add('on'); panel.scrollTop = 0; if (closable) $('#w-back').onclick = resume; };
  function askOne(badge, title, text, opts, explain, cb) {
    const L = shuffle(opts.map(o => [o[0], !!o[1]]));
    showPanel(`<div class="w-badge">${badge}</div><h3>${title}</h3>${text ? `<p>${text}</p>` : ''}<div class="w-opts">${L.map(([t], i) => `<button class="opt" data-i="${i}">${t}</button>`).join('')}</div><div id="w-fb"></div>`);
    let done = false;
    panel.querySelectorAll('.opt').forEach(b => b.onclick = () => { if (done) return; done = true; const good = L[+b.dataset.i][1]; panel.querySelectorAll('.opt').forEach(x => { if (L[+x.dataset.i][1]) x.classList.add('right'); }); if (!good) b.classList.add('wrong'); S(good ? 'ok' : 'bad'); buzz(good ? 20 : [40, 30, 40]);
      $('#w-fb').innerHTML = `<div class="fb card ${good ? 'ok' : 'no'}"><b>${good ? '✔ صح' : '✖ مش مظبوط'}</b><p>${explain}</p><button class="btn" id="w-n">التالي</button></div>`; $('#w-n').onclick = () => cb(good ? 1 : 0); });
  }
  function askMulti(badge, title, text, opts, explain, cb) {
    const L = shuffle(opts.map(o => [o[0], !!o[1]])), sel = new Set();
    showPanel(`<div class="w-badge">${badge}</div><h3>${title}</h3><p>${text} <small>(اختار كل الصح وبعدين دوس تأكيد)</small></p><div class="w-opts">${L.map(([t], i) => `<button class="opt" data-i="${i}">${t}</button>`).join('')}</div><button class="btn big" id="w-ok">تأكيد ✔</button><div id="w-fb"></div>`);
    let done = false;
    panel.querySelectorAll('.opt').forEach(b => b.onclick = () => { if (done) return; const i = +b.dataset.i; sel.has(i) ? sel.delete(i) : sel.add(i); b.classList.toggle('pick', sel.has(i)); S('click'); });
    $('#w-ok').onclick = () => { done = true; let ok = 0; L.forEach(([, need], i) => { if (need === sel.has(i)) ok++; const b = panel.querySelector(`.opt[data-i="${i}"]`); b.classList.remove('pick'); if (need) b.classList.add('right'); else if (sel.has(i)) b.classList.add('wrong'); }); const sc = ok / L.length; S(sc > .99 ? 'ok' : 'bad'); $('#w-ok').remove();
      $('#w-fb').innerHTML = `<div class="fb card ${sc > .99 ? 'ok' : 'no'}"><b>${sc > .99 ? '✔ كله صح' : `جبت ${ok} من ${L.length} صح`}</b><p>${explain}</p><button class="btn" id="w-n">التالي</button></div>`; $('#w-n').onclick = () => cb(sc); };
  }
  function askOrder(badge, title, text, list, explain, cb) {
    const order = shuffle(list.map((x, i) => [x, i])); let next = 0, mistakes = 0;
    showPanel(`<div class="w-badge">${badge}</div><h3>${title}</h3><p>${text}</p><div class="w-opts">${order.map(([x, i]) => `<button class="opt" data-i="${i}">${x}</button>`).join('')}</div><div id="w-fb"></div>`);
    panel.querySelectorAll('.opt').forEach(b => b.onclick = () => { if (b.classList.contains('right') || next >= list.length) return; const i = +b.dataset.i;
      if (i === next) { b.classList.add('right'); b.insertAdjacentHTML('afterbegin', `<b>${next + 1}. </b>`); next++; S('ok'); if (next === list.length) { const sc = Math.max(0, 1 - mistakes * .25); $('#w-fb').innerHTML = `<div class="fb card ${mistakes ? 'no' : 'ok'}"><p>${explain} ${mistakes ? `(غلطت ${mistakes} مرة)` : '👏 مظبوط من أول مرة'}</p><button class="btn" id="w-n">التالي</button></div>`; $('#w-n').onclick = () => cb(sc); } }
      else { mistakes++; b.classList.add('wrong'); setTimeout(() => b.classList.remove('wrong'), 500); S('bad'); } });
  }
  const HOWTO = `<ul class="w-how"><li>🚗 <b>السواقة:</b> دوس <b>بنزين</b> والسرعة تعلى، شيل إيدك والسرعة <b>تثبت</b> مكانها. عشان تهدّي أو تقف دوس <b>فرامل</b>. والجويستيك على الشمال للدركسيون.</li><li>🌫️ في الشبورة السرعة <b>40</b> والنور شغال، وخليك في حارتك اليمين: فيه عربيات جاية قصادك.</li><li>🔒 دوس على <b>علامة السرعة</b> تشغّل مثبّت السرعة (Speed limiter).</li><li>🚶 <b>انزل</b> من العربية عشان تفحص ورق المعدات أو تمشي. ولو بعدت عن العربية دوس <b>اركب</b>: هتكلّم السواق 📞 وتقوله إنت في أنهي بلوك ويجيلك.</li><li>📝 بعد كل مخالفة بتسجّل <b>Observation</b>: نوعها، ممكن تؤدي لإيه، ودرجة خطورتها. وبعدها تشوف الغلط بيتصلّح قدامك.</li><li>🎯 النجمة البنفسجي والسهم الأصفر بيودّوك للمهمة. دوس على الخريطة تكبر.</li><li>🔍 قرّب من أي حاجة عليها <b>؟</b> ودوس <b>افحص</b>. ولو عايز تبص تاني دوس <b>↩ ارجع بُص</b>.</li><li>⚠️ أسفلت 80 · مدق 60 · حرم الموقع 40 · جوه الموقع 20.</li></ul>`;
  function brief() {
    const FIXN = { socket: 'الوصلات اتشالت من السكن', gascan: 'أنبوبة الكانتين طلعت برّه في قفص', drum: 'بكر الكابلات اتسندت بخوابير', trench: 'الحفرة اتعمل حواليها حواجز', jerry: 'التموين بالجراكن اتمنع', litter: 'الزبالة اتلمّت', cardboard: 'الكرتون اتلم', opendoor: 'الكشك اتقفل', height: 'محدش بيطلع فوق الكونتينر', pile: 'عامل البايلات لابس واقي ودن', smoke: 'التدخين في مكانه' };
    showPanel(`<div class="w-badge">☀️</div><h3>موقع الطاقة الشمسية · اليوم ${DN}</h3>
      <div class="w-days">${[1, 2, 3].map(d => `<button class="btn ${d === DN ? '' : 'ghost'} w-sm" data-d="${d}">📅 اليوم ${d}</button>`).join('')}</div>
      <p class="w-today">🛠️ شغل النهارده: <b>${DAY.work}</b><br>${EQ.ic} معدة جديدة للفحص: <b>${EQ.name}</b>${DAY.fixed.length ? `<br>✅ من امبارح: ${DAY.fixed.map(k => FIXN[k]).join('، ')}` : ''}</p>
      <p>إنت <b>مسؤول السلامة</b> في محطة طاقة شمسية في الصحرا، والموقع مقسوم <b>6 بلوكات</b>. الوردية فيها <b>${MIS.length} مهمات</b> ورا بعض، وإنت ماشي بتصطاد <b>${VIOL} مخالفة</b> وتسجّلها Observation. ولو صدمت حد بالعربية… هتبقى <b>حادثة</b>.</p>${HOWTO}
      <button class="btn big" id="w-go">يلا نبدأ الوردية 🚗</button><button class="btn ghost w-sm" id="w-exit0">رجوع للقائمة</button>`);
    $('#w-go').onclick = () => { hidePanel(); paused = false; t0 = performance.now(); S('click'); startMission(); };
    $('#w-exit0').onclick = exit;
    panel.querySelectorAll('.w-days .btn').forEach(b => b.onclick = () => { const d = +b.dataset.d; if (d === DN) return; S('click'); lsSet('sh_solar_day', d); if (o.restart) { stop(); o.restart(d); } });
  }

  // ---------------- missions ----------------
  const MIS_ALL = [
    { id: 'arrive', t: 'اوصل للموقع', d: 'سوق من الكامب لبوابة الموقع. فيه شبورة: شغّل النور 💡 والتزم بالسرعة.', at: { x: 0, z: 244 }, r: 16, auto: true },
    { id: 'permit', t: 'الـ TBT والتصريح', d: 'روح تجمّع العمال جنب المكاتب، اعمل الـ TBT وجهّز تصريح العمل، وبعدين خد الإمضاءات من المكاتب.', at: TBTP, r: 11, run: permitFlow, btn: '📝<span>التصريح</span>' },
    { id: 'equip', t: `فحص ${EQ.name} جديد`, d: `${EQ.name} جديد واقف عند نقطة فحص المعدات جنب البوابة. انزل وافحصه.`, at: { x: 30, z: 224 }, r: 11, foot: true, run: equipFlow, btn: '📑<span>افحص</span>' },
    { id: 'patrol', t: 'جولة تفتيش', d: 'لف على البلوكات واصطاد 6 مخالفات على الأقل.', goal: 6 },
    { id: 'nearmiss', t: 'بلاغ من بلوك 4', d: '📻 «فيه حاجة وقعت جنب عامل في بلوك 4!» روح شوف إيه اللي حصل.', at: NM, r: 9, run: nearMissFlow, btn: '📻<span>شوف</span>' },
    { id: 'heat', t: 'عامل تعبان من الحر', d: '📻 «فيه عامل دايخ في بلوك 4 جنب الألواح!» روحله (بس بالسرعة المقررة).', at: HEAT, r: 6, foot: true, run: heatFlow, btn: '🥵<span>ساعده</span>' },
    { id: 'drill', t: 'تمرين إخلاء', d: '🚨 الإنذار ضرب! روح <b>نقطة التجمع</b> جنب العيادة خلال دقيقتين ونص.', at: ASSEMBLY, r: 12, auto: true, timed: 150 },
    { id: 'spill', t: 'تسريب سولار', d: '📻 «فيه سولار بيسرّب من عربية التموين!» روح منطقة التموين واتصرّف.', at: { x: 119, z: 208 }, r: 8, foot: true, run: spillFlow, btn: '🛢️<span>اتصرّف</span>' },
    { id: 'fire', t: 'حريقة في التشوين', d: '🔥 «فيه نار في الكرتون اللي في منطقة التشوين!» روح بسرعة.', at: { x: 203, z: 192 }, r: 8, foot: true, run: fireFlow, btn: '🧯<span>اطفي</span>' },
    { id: 'firstaid', t: 'عامل اتجرح', d: '📻 «عامل اتعوّر في إيده في بلوك 5 جنب الكابلات!» روحله.', at: FA, r: 6, foot: true, run: firstAidFlow, btn: '🩹<span>إسعاف</span>' },
    { id: 'storm', t: 'عاصفة ترابية', d: '🌪️ عاصفة رملية جاية! روح <b>مظلة الاستراحة</b> جنب المكاتب خلال دقيقتين، والشغل يقف.', at: { x: -88, z: 186 }, r: 10, auto: true, timed: 120 },
    { id: 'close', t: 'قفل التصريح', d: 'آخر الوردية: ادخل مكتب مسؤول السلامة (المقاول الرئيسي) واقفل تصريح العمل.', at: permitPos, r: 7, run: closeFlow, btn: '📝<span>اقفل</span>' },
  ];
  const MIS = DAY.mis.map(id => MIS_ALL.find(m => m.id === id));
  let mi = 0; const misSc = {};
  const curMis = () => MIS[mi];
  function startMission() {
    const m = curMis(); if (!m) return; radio(); S('ok');
    say(`🎯 <b>مهمة ${mi + 1}/${MIS.length}: ${m.t}</b><br>${m.d}`, 5500);
    if (m.timed) drill = { left: m.timed };
    if (m.id === 'storm') storm = true;
    if (m.id === 'spill') spillG.visible = true;
    if (m.id === 'fire') fireG.visible = true;
    if (m.id === 'firstaid') { npcOf(faW).pose = 'sit'; faW.position.y = -.45; faBlood.visible = true; faW.userData.arms[0].rotation.x = -1.2; }
    if (m.id === 'nearmiss') { nmFall.visible = true; nmCrate.rotation.z = .5; nmCrate.position.y = .3; npcOf(nmW).pose = 'scared'; }
    if (m.id === 'heat') { npcOf(heatW).pose = 'dizzy'; heatW.position.y = -.45; heatB.visible = true; }
    if (m.id === 'drill') evacAll();
  }
  function completeMission(sc, note) {
    const m = curMis(); if (!m) return; misSc[m.id] = sc; mi++; S('win'); buzz(30);
    if (note) say(note, 4500);
    if (m.id === 'drill') setTimeout(evacBack, 6000);
    if (mi >= MIS.length) { finishRound(false); return; }
    misDelay = 4;
  }
  let sig = null;
  function officeTalk(k) { const O = OFFS[k], m = curMis();
    if (sig && m && m.id === 'permit') {
      if (k !== sig.i) { sig.mist++; S('bad'); buzz(40); const ln = k < sig.i ? 'أنا مضيت خلاص يا هندسة 😄 روح للي بعدي.' : `لأ يا هندسة، لازم إمضاء <b>${OFFS[sig.i].role}</b> الأول. الترتيب مهم!`; VOICE.talk(ln); say(`${O.ic} <b>${O.who}:</b> «${ln}»`, 4800); return; }
      paused = true; actBtn.classList.remove('on');
      VOICE.talk(O.q[0]); askOne(O.ic, `${O.who} · ${O.role}`, O.q[0], O.q[1], O.q[2], sc => { VOICE.stop(); sig.sc.push(sc); sig.i++; tone(880, .08, 'sine', .05);
        if (sig.i >= 4) { const all = sig.sc, mist = sig.mist; sig = null; permit = true; crewToWork(); resume(); completeMission(Math.max(0, all.reduce((a, b) => a + b, 0) / all.length - mist * .1), '✅ <b>التصريح اتعتمد بالـ 4 إمضاءات</b> واتعلق في مكان الشغل. المعدات اشتغلت!'); }
        else { resume(); say(`✍️ <b>${O.who}</b> مضى (${sig.i}/4). روح للإمضاء اللي بعده.`, 3200); } });
      return; }
    if (m && m.id === 'close' && k === 3) { closeFlow(); return; }
    S('click'); O.ci = ((O.ci || 0) + 1) % O.chat.length; const d = VOICE.talk(O.chat[O.ci]); say(`${O.ic} <b>${O.who}:</b> «${O.chat[O.ci]}»`, Math.max(4200, d * 1000 + 800));
  }
  // the TBT lecture: the supervisor talks (real voice + subtitles), the crew listens; skip button
  function lecture(next) {
    const L = VOICE.tbt(DN); if (!L.length) { next(); return; }
    let i = -1, tm = 0, done = false; VOICE.load(L.map(x => x[0]));
    const fin = () => { if (done) return; done = true; clearTimeout(tm); VOICE.stop(); npcOf(tbtLead).pose = 'talk'; next(); };
    const step = () => { if (done) return; if (++i >= L.length) { fin(); return; } const [f, d, t] = L[i];
      showPanel(`<div class="w-badge">🎤</div><h3>محاضرة الـ TBT · المشرف بيتكلم</h3><p class="w-sub">«${t}»</p><div class="w-prog"><i style="width:${(i + 1) / L.length * 100}%"></i></div><small>${i + 1}/${L.length} · العمال سامعين ومركّزين 👂${vHave('tbt') ? '' : '<br>🎙️ عايز تسمع المشرف بصوته؟ حمّل «حزمة المحاضرات» من الشاشة الرئيسية'}</small><div class="w-row"><button class="btn ghost" id="w-skip">تخطي ⏭</button></div>`);
      $('#w-skip').onclick = fin; VOICE.load([f]).then(() => { if (done) return; const src = VOICE.play(f, tbtLead, { ref: 8, max: 80 }); tm = setTimeout(step, (d + .45) * 1000); }); };
    step();
  }
  function permitFlow() {
    paused = true; const sc = [];
    const s1 = () => askOne('👷', '1/3 · محاضرة TBT', `📅 اليوم ${DN}. العمال متجمعين قبل الشغل. شغل النهارده: <b>${DAY.work}</b>. أنهي موضوع للـ TBT؟`, DAY.tbt,
      'الـ TBT لازم يكون عن مخاطر شغل النهارده نفسه، قصير (10–15 دقيقة)، وكل العمال يمضوا في كشف الحضور.', s => { sc.push(s); lecture(s2); });
    const s2 = () => askOne('⚖️', '2/3 · تقييم المخاطر (Risk Assessment)', DAY.q2[0], DAY.q2[1], DAY.q2[2], s => { sc.push(s); s3(); });
    const s3 = () => askMulti('📎', '3/3 · مرفقات التصريح', 'إيه اللي لازم يتربط مع تصريح العمل (PTW)؟',
      [['تقييم المخاطر (Risk Assessment)', 1], ['طريقة العمل (Method Statement)', 1], ['محضر الـ TBT وكشف الحضور', 1], ['قوائم فحص المعدات وشهادات المعايرة', 1], ['شهادات كفاءة السواقين والعمال', 1], ...DAY.att, ['فاتورة السولار', 0], ['كشف المرتبات', 0]],
      'التصريح بيترفق معاه: الـ Risk Assessment والـ Method Statement ومحضر الـ TBT وفحص المعدات وكفاءة الأفراد. والتصريح يتعلق في مكان الشغل طول اليوم.', s => { sc.push(s); startSig(sc); });
    const s4 = () => askOrder('✍️', '4/4 · إمضاءات التصريح', 'دوس على الإمضاءات <b>بالترتيب الصح</b>:',
      ['مهندس التنفيذ – مقاول الباطن', 'مسؤول السلامة – مقاول الباطن', 'مهندس التنفيذ – المقاول الرئيسي', 'مسؤول السلامة – المقاول الرئيسي'],
      'مقاول الباطن بيطلب ويراجع (التنفيذ ثم السلامة)، وبعدين المقاول الرئيسي يصدّق (التنفيذ ثم السلامة تعتمد).', s => { sc.push(s); done(); });
    const done = () => { permit = true; crewToWork(); resume(); completeMission(sc.reduce((a, b) => a + b, 0) / sc.length, '✅ <b>التصريح اتعتمد</b> والشغل بدأ في البلوكات. المعدات اشتغلت!'); };
    const startSig = sc => { sig = { i: 0, sc, mist: 0 }; const m = curMis(); m.at = OFF_MID; m.r = 0; m.d = 'التصريح جاهز. ادخل المكاتب وخد الـ 4 إمضاءات بالترتيب الصح.'; resume();
      say('📝 <b>التصريح جاهز للإمضاء.</b> خده على <b>المكاتب</b> (جنب البوابة)، ادخل كل مكتب واتكلم مع المسؤول 💬 وخد إمضاءه <b>بالترتيب الصح</b>.', 6500); };
    s1();
  }
  const EQ_BAD = Math.random() < .3 ? null : shuffle(EQ.checks.filter(c => c[3]))[0][0];
  function equipFlow() {
    paused = true; const checks = EQ.checks;
    const seen = new Set();
    showPanel(`<div class="w-badge">${EQ.ic}</div><h3>فحص ${EQ.name} جديد</h3><p>نوع المعدة: <b>${EQ.name}</b>، داخل الموقع لأول مرة. كل معدة ليها بنود فحص خاصة بيها. دوس على كل بند تفحصه، وبعدين خد القرار.</p><div class="w-opts w-chk">${checks.map(([k, t]) => `<button class="opt" data-k="${k}">${t}<small>اضغط للفحص</small></button>`).join('')}</div>
      <div class="w-row"><button class="btn" id="w-acc">✅ اقبلها</button><button class="btn ghost" id="w-rej">⛔ ارفضها</button></div><div id="w-fb"></div>`);
    panel.querySelectorAll('.w-chk .opt').forEach(b => b.onclick = () => { const c = checks.find(x => x[0] === b.dataset.k), bad = EQ_BAD === c[0]; seen.add(c[0]); b.querySelector('small').textContent = bad ? c[3] : c[2]; b.classList.add(bad ? 'wrong' : 'right'); S(bad ? 'bad' : 'click'); });
    const decide = ok => { const good = ok === !EQ_BAD, sc = good ? (.6 + .4 * seen.size / checks.length) : 0; S(good ? 'ok' : 'bad'); $('#w-acc').disabled = $('#w-rej').disabled = true;
      const why = EQ_BAD ? `كان فيه مشكلة: <b>${checks.find(x => x[0] === EQ_BAD)[3]}</b>. المعدة تتوقف لحد ما تتصلح وتتفحص تاني.` : 'المعدة سليمة وورقها كامل، كان المفروض تتقبل.';
      if (ok) { if (!EQ_BAD) addStk(newL); newLMove = { t: 0, pts: EQ.to.map(p => [...p]) }; }
      else { items.splice(items.indexOf(newItem), 1); VIOL = items.filter(i => i.bad).length; hud(); }
      $('#w-fb').innerHTML = `<div class="fb card ${good ? 'ok' : 'no'}"><b>${good ? '✔ قرار صح' : '✖ قرار غلط'}</b><p>${why}</p><p>لما المعدة تتقبل: تتحط عليها استيكر <b>Inspected</b>، والسواق ياخد <b>ورقتين قائمة الفحص اليومي</b>: يملاها كل يوم قبل الشغل ويسلّمها للسلامة. ${seen.size < checks.length ? `(فحصت ${seen.size} من ${checks.length} بنود بس، افحص كله المرة الجاية)` : '👏 فحصت كل البنود'}</p><button class="btn" id="w-n">تمام</button></div>`;
      $('#w-n').onclick = () => { resume(); completeMission(sc); }; };
    $('#w-acc').onclick = () => decide(true); $('#w-rej').onclick = () => decide(false);
  }
  function nearMissFlow() {
    paused = true;
    askOne('📦', 'إيه اللي حصل؟', 'كرتونة ألواح اتقلبت من التستيف والألواح وقعت جنب العامل بالظبط، بس <b>محدش اتعوّر</b>. الحالة دي اسمها إيه؟',
      [['Near Miss – كانت هتبقى حادثة ونجينا', 1], ['Accident – حادثة', 0], ['ولا حاجة، طالما محدش اتعور', 0]],
      'الـ <b>Near Miss</b> = حدث كان ممكن يعمل إصابة أو ضرر بس محصلش. لازم يتبلّغ ويتسجل، لأن ورا كل حادثة فيه Near miss كتير محدش اتحرك عليهم.', s1 => {
        askMulti('📝', 'تعمل إيه دلوقتي؟', 'اختار الإجراءات الصح:', [['أوقف الشغل هنا وأأمّن الكراتين', 1], ['أسجّل Near Miss وأبلّغ', 1], ['أدوّر على السبب: تستيف عالي وهوا', 1], ['أعمل TBT سريع للعمال عن التستيف', 1], ['أعاقب العامل اللي بلّغ', 0], ['أسكت عشان محدش اتعور', 0]],
          'الهدف مش اللوم، الهدف إن الحاجة متتكررش: تأمين المكان، تسجيل، تحقيق في السبب الجذري (Root cause)، وتوعية. وشجّع العمال إنهم يبلّغوا.', s2 => { nmFall.visible = false; nmCrate.rotation.z = 0; nmCrate.position.y = 0; npcOf(nmW).pose = 'idle'; resume(); completeMission((s1 + s2) / 2, '📝 الـ Near Miss اتسجل. شكرًا إنك اتحركت بسرعة!'); }); });
  }
  function spillFlow() {
    paused = true;
    askOne('🛢️', 'تسريب سولار', 'السولار بيسرّب من خرطوم عربية التموين وبقعة كبيرة على الرمل. أول حاجة؟', [['أوقف مصدر التسريب (أقفل المحبس/الطلمبة) لو ده آمن', 1], ['أجيب مية وأغسل الأرض', 0], ['أستنى المشرف ييجي', 0]],
      'أول حاجة توقف المصدر لو تقدر بأمان، عشان الكمية متزدش.', s1 => askMulti('🧰', 'وبعدين؟', 'اختار الإجراءات الصح:', [['أحاصر التسريب بالـ Spill kit (وسادات وحواجز ماصّة)', 1], ['أبعد أي مصدر نار، وممنوع التدخين', 1], ['الرمل الملوث يتشال في أكياس كمخلفات خطرة', 1], ['أبلّغ وأسجّل حادثة بيئية (Environmental incident)', 1], ['أغطيه برمل وأمشي', 0], ['أغسله بالمية', 0]],
        'السولار بيلوّث التربة والمية الجوفية، وخطر حريق. والـ Spill kit لازم يكون جنب أي تموين أو تخزين وقود.', s2 => { spillG.children.forEach(c => c.material = mat(0xf8fafc)); spillG.children.forEach(c => c.scale.setScalar(.6)); box(.8, .6, .5, 0xfacc15, 118, .3, 206); resume(); completeMission((s1 + s2) / 2, '🧰 التسريب اتحاصر بالـ Spill kit والرمل الملوث اتشال.'); }));
  }
  function fireFlow() {
    paused = true;
    askOne('🔥', 'حريقة!', 'النار مسكت في الكرتون والخشب في التشوين. أول حاجة تعملها؟', [['أنادي «حريقة» وأشغّل الإنذار وأبلّغ', 1], ['أصوّرها بالموبايل', 0], ['أطفيها لوحدي من غير ما أقول لحد', 0]],
      'نبّه الناس الأول وشغّل الإنذار، وبعدين تحاول تطفيها بس لو صغيرة وطريق الهروب وراك.', s1 => askOne('🧯', 'أنهي طفاية؟', 'كرتون وخشب = حريق Class A. تستخدم إيه؟', [['مية أو بودرة جافة (ABC)', 1], ['CO₂', 0], ['مفيش داعي، الهوا هيطفيها', 0]],
        'الـ Class A (ورق وخشب وكرتون) بتطفيه المية أو البودرة ABC. الـ CO₂ للكهربا، ومش بيبرّد الكرتون فالنار ممكن ترجع.', s2 => askOrder('🧯', 'استخدام الطفاية (PASS)', 'رتّب الخطوات:', ['اسحب المسمار (Pull)', 'وجّه على قاعدة النار (Aim)', 'اضغط على الذراع (Squeeze)', 'حرّك يمين وشمال (Sweep)'],
          'وخليك على بعد 2–3 متر، والهوا ورا ضهرك، وطريق الهروب وراك.', s3 => { flames.forEach(f => f.visible = false); fireOut = 6; resume(); completeMission((s1 + s2 + s3) / 3, '🧯 النار اتطفت. والكرتون لازم يتلم أول بأول بعيد عن أي شغل ساخن.'); })));
  }
  function firstAidFlow() {
    paused = true;
    askMulti('🩹', 'عامل اتجرح في إيده', 'إيده اتجرحت من حرف صاج وهو مش لابس جوانتي، والجرح بينزف. تعمل إيه؟', [['أتأكد إن المكان آمن', 1], ['ألبس جوانتي طبي', 1], ['أضغط على الجرح بشاش نضيف', 1], ['أرفع إيده لفوق', 1], ['أغسل الجرح وأغطيه', 1], ['أحط عليه بن أو تراب', 0], ['أخليه يكمل شغل وهو بينزف', 0]],
      'الضغط المباشر والرفع بيوقفوا النزيف. ولو النزيف مش بيقف أو الجرح عميق: مسعف وإسعاف.', s1 => askOne('📋', 'الحالة دي اسمها إيه؟', 'المسعف نضّف الجرح وربطه، والعامل رجع شغله بعد شوية.', [['First Aid Case – إسعاف أولي', 1], ['Lost Time Injury (LTI)', 0], ['Near Miss', 0]],
        'الإصابة اللي اتعالجت بإسعافات أولية بس ورجع شغله = <b>First Aid Case</b>، وبتتسجل. ولو غاب يوم أو أكتر = LTI. والسبب الجذري هنا: مش لابس جوانتي ضد القطع.', s2 => { faBlood.material = mat(0xf8fafc); faBlood.scale.setScalar(1.4); resume(); completeMission((s1 + s2) / 2, '🩹 الجرح اتربط، والعامل لبس جوانتي ضد القطع (Cut resistant).'); }));
  }
  function stormAsk(base) {
    paused = true;
    askMulti('🌪️', 'العاصفة الترابية', base ? 'وصلت المظلة. إيه اللي لازم يحصل في الموقع وقت العاصفة؟' : 'العاصفة وصلت وإنت لسه ماوصلتش. إيه اللي لازم يحصل؟', [['وقف كل الرفع بالونش وتركيب الألواح', 1], ['العمال يروحوا أماكن الإيواء ويلبسوا كمامات ونضارات', 1], ['العربيات توقف أو تمشي ببطء جدًا والنور والفلاشر شغالين', 1], ['تأمين الألواح والكرتون اللي ممكن يطير', 1], ['نكمل رفع الألواح عشان نخلص', 0], ['نسوق بسرعة عشان نخرج من العاصفة', 0]],
      'في العاصفة الترابية الرؤية بتبقى صفر تقريبًا والهوا بيطيّر الألواح. الشغل يقف لحد ما مسؤول السلامة يسمح.', s => { storm = false; resume(); completeMission(base ? (base + s) / 2 : s * .5, '🌤️ العاصفة هديت والشغل رجع بعد تفتيش سريع على الموقع.'); });
  }
  function heatFlow() {
    paused = true;
    askMulti('🥵', 'عامل دايخ من الحر', 'العامل عرقان ودايخ ومصدّع. تعمل إيه؟', [['أنقله للضل فورًا', 1], ['أديله مية وأملاح (ORS) لو واعي', 1], ['أبرّد جسمه بمية وأفك هدومه', 1], ['أكلم المسعف وأفضل جنبه', 1], ['أخليه يكمل شغل', 0], ['أديله شاي سخن', 0]],
      'دي علامات <b>إجهاد حراري</b>. لو فقد الوعي أو حرارته عالية جدًا يبقى <b>ضربة شمس</b> وده طوارئ. الوقاية: مية كل 15–20 دقيقة، راحة في الضل، والشغل التقيل بدري الصبح.', s => { npcOf(heatW).pose = 'sit'; resume(); heatPickup(); completeMission(s, '🚑 زميله معاه، والإسعاف جاية تاخده لمظلة الاستراحة والعيادة.'); });
  }
  // the dizzy worker: ambulance drives the site roads to him, the buddy helps him walk to it, both go to the rest shelter
  function heatPickup() {
    const hn = npcOf(heatW), bn = npcOf(heatB);
    const toShelter = () => { heatW.position.set(-86.6, .1, 191.2); heatW.rotation.y = Math.PI; hn.pose = 'sit'; heatW.visible = true;
      heatB.position.set(-85.2, 0, 190.2); heatB.rotation.y = -2.4; bn.pose = 'talk'; heatB.visible = true; };
    if (acc || rescue) { toShelter(); return; }
    const rp = roadPt(HEAT.x, HEAT.z), go = route(AMB_HOME.x, AMB_HOME.z, rp.x, rp.z);
    mTrip(amb, go, 22, ambSolid, () => {
      heatW.position.y = 0; hn.pose = 'idle';
      const ax = amb.position.x, az = amb.position.z;
      goTo(heatW, [[ax + 1.6, az + 1.2]], 1.4); goTo(heatB, [[ax + 2.4, az + 1.6]], 1.4, () => {
        heatW.visible = heatB.visible = false;
        setTimeout(() => mTrip(amb, route(ax, az, AMB_HOME.x, AMB_HOME.z), 22, ambSolid, () => {
          amb.position.set(AMB_HOME.x, 0, AMB_HOME.z); amb.rotation.y = Math.PI / 2; toShelter();
          say('🧃 العامل قاعد في الضل تحت المظلة بيشرب مية وأملاح، وزميله معاه والمسعف بيتابعه.', 3500); }), 1500);
      });
    });
  }
  // evacuation drill: every worker on the site walks the site roads to the assembly point, then goes back after the head count
  let evac = null;
  function evacAll() {
    const list = [];
    for (const n of npcs) { if (n.kind !== 'pose' || n.walking || !n.p.visible || n.p === heatW || n.p === heatB) continue;
      const p = n.p.position; if (p.z > 240 || p.z < -240 || Math.abs(p.x) > 240) continue;
      list.push(n); if (list.length >= 40) break; }
    evac = list.map((n, k) => ({ n, x: n.p.position.x, y: n.p.position.y, z: n.p.position.z, ry: n.p.rotation.y, pose: n.pose }));
    evac.forEach((e, k) => { const p = e.n.p; p.position.y = 0; const tx = ASSEMBLY.x - 6 + (k % 8) * 1.5, tz = ASSEMBLY.z - 4 + Math.floor(k / 8) * 1.6;
      const d = Math.hypot(p.position.x - tx, p.position.z - tz), far = d > 150;
      if (far) { p.position.set(tx + 14 + (k % 5) * 3, 0, tz - 12 - (k % 3) * 3); } // far blocks: already on their way
      const pts = far || d < 110 ? [[tx, tz]] : [...route(p.position.x, p.position.z, tx, tz), [tx, tz]];
      e.n.pose = 'idle'; goTo(p, pts, 4, () => { faceTo(p, ASSEMBLY.x, ASSEMBLY.z - 10); e.n.pose = 'idle'; }); });
    if (evac.length) say(`🚨 <b>كل العمال</b> سابوا الشغل وماشيين على الطرق لنقطة التجمع (${evac.length} عامل).`, 3500);
  }
  function evacBack() { if (!evac) return; const list = evac; evac = null;
    list.forEach(e => { const p = e.n.p; goTo(p, Math.hypot(p.position.x - e.x, p.position.z - e.z) < 110 ? [[e.x, e.z]] : [...route(p.position.x, p.position.z, e.x, e.z), [e.x, e.z]], 3.2, () => { p.position.y = e.y; p.rotation.y = e.ry; e.n.pose = e.pose; }); }); }
  function closeFlow() {
    if (leftItems().length) { S('bad'); say(`📝 <b>لسه بدري على قفل التصريح</b><br>فيه ${leftItems().length} مخالفات لسه في الموقع. النجمة ⭐ هتوديك عليهم.`, 4500); return; }
    paused = true;
    askOne('📝', 'قفل تصريح العمل', 'الوردية خلصت. التصريح…', [['يتقفل بعد ما المكان يبقى آمن والعمال والمعدات يمشوا، والمسؤولين يمضوا على القفل', 1], ['يفضل مفتوح عشان بكرة', 0], ['يترمي عشان خلاص', 0]],
      'التصريح صالح للوردية بس. في الآخر يتقفل (Permit closure) بعد التأكد من المكان، وبكرة يتعمل تصريح جديد و TBT جديد.', s => { resume(); completeMission(s); });
  }

  // ---------------- inspect ----------------
  function inspect(it) {
    if (it.foot && inCar) { say('🚶 <b>انزل من العربية</b> عشان تفحص ورق المعدة.'); return; }
    paused = true; qMark.visible = false; actBtn.classList.remove('on');
    const opts = it.kind === 'doc' ? it.opts : shuffle(it.opts); const nm = it.kind === 'nm';
    const noSt = it.docs && it.docs.sticker.startsWith('❌');
    const docs = it.docs ? `<div class="w-docs"><div class="w-stk ${noSt ? 'no' : ''}">${noSt ? it.docs.sticker : '🟨 INSPECTED · مفحوص'}</div>
      <ul><li>📋 <b>قائمة الفحص اليومي:</b> ${it.docs.check}</li><li>📄 <b>شهادة المعايرة:</b> ${it.docs.calib}</li><li>🪪 ${it.docs.lic}</li><li>🆔 <b>بطاقة السواق:</b> ${it.docs.id}</li></ul></div>` : '';
    showPanel(`<div class="w-badge">${it.kind === 'doc' ? '📑' : nm ? '🔩' : '🔍'}</div><h3>${it.label}</h3>${docs}<p>${it.kind === 'doc' ? 'راجعت الورق… تقرّر إيه؟' : nm ? 'حديدة وقعت من على الهيكل جنب العمال وقت التركيب. <b>محدش اتأذى، ومفيش خساير</b> في المعدات ولا الخامات. الحالة دي اسمها إيه؟' : 'بُص كويس… فيه مخالفة؟'}</p>
      <div class="w-opts">${opts.map((x, i) => `<button class="opt" data-i="${i}">${x}</button>`).join('')}</div><div id="w-fb"></div>`, true);
    panel.querySelectorAll('.opt').forEach(b => b.onclick = () => {
      if (it.done) return; const pick = opts[+b.dataset.i], good = pick === it.answer;
      it.done = true; it.correct = good; if (good && it.bad) found++;
      panel.querySelectorAll('.opt').forEach(x => { if (opts[+x.dataset.i] === it.answer) x.classList.add('right'); }); if (!good) b.classList.add('wrong');
      S(good ? 'ok' : 'bad'); buzz(good ? 20 : [40, 30, 40]); const bk = $('#w-back'); if (bk) bk.remove();
      const badge = new THREE.Sprite(new THREE.SpriteMaterial({ map: good ? okTex : noTex, depthTest: false })); badge.renderOrder = 9; it.badge = badge;
      if (it.at.isObject3D) { badge.position.set(0, it.y - it.at.position.y, 0); it.at.add(badge); } else { badge.position.set(it.at.x, it.y, it.at.z); scene.add(badge); }
      hud();
      const ob = OB[it.id];
      const fin = (sum = '') => { $('#w-fb').innerHTML = `<div class="fb card ${good ? 'ok' : 'no'}"><b>${nm ? (good ? '✔ صح! ده Near Miss 👏' : '✖ لأ، ده Near Miss') : good ? (it.bad ? '✔ صح! مخالفة اترصدت 👏' : '✔ صح! ده سليم') : (it.bad ? '✖ لأ، دي مخالفة!' : '✖ لأ، ده كان سليم')}</b>${sum}<p>${it.tip}</p>${good && it.bad && ob && ob.fx ? `<p class="w-fx">🔧 <b>الإجراء التصحيحي:</b> ${ob.fx}</p>` : ''}<button class="btn" id="w-cont">${good && it.bad && ob && ob.fix ? 'كمّل وشوف التصحيح 👀' : 'كمّل'}</button></div>`;
        $('#w-cont').onclick = () => { resume();
          if (nm) { steel.visible = false; say('📝 الـ Near Miss اتسجل، والشغل فوق وقف لحد ما العدد والحديد يتربطوا.', 4200); return; }
          if (good && it.bad && ob && ob.fix) { lookT = 4; setTimeout(() => { ob.fix(); say(`🔧 <b>بيتصلّح:</b> ${ob.fx}`, 5000); }, 300); return; }
          if (found && found % 3 === 0 && found < VIOL) say(`🔥 فاضل <b>${VIOL - found}</b> مخالفات في الموقع`); }; };
      if (good && it.bad && it.obs) obsForm(it, fin); else fin();
    });
  }
  // Observation card: type -> what it can lead to -> risk level
  function obsForm(it, end) {
    const o = OB[it.id] || {};
    const steps = [['نوعها إيه؟', [ACT, COND], it.obs], o.cq && ['ممكن تؤدي لإيه؟', shuffle([o.cq, ...o.cw]), o.cq], o.rk && ['درجة الخطورة (Risk) قد إيه؟', RISKS, o.rk]].filter(Boolean);
    let k = 0; const got = [];
    const step = () => {
      if (k >= steps.length) { const sum = `<ul class="w-obs">${steps.map(([q, , ans], i) => `<li>${got[i] ? '✅' : '❌'} ${q.replace('؟', '')}: <b>${ans}</b></li>`).join('')}</ul>`; if (got.some(g => !g)) S('bad'); return end(sum); }
      const [q, opts, ans] = steps[k]; let done = false;
      $('#w-fb').innerHTML = `<div class="fb card ok"><b>${k ? '' : '✔ صح! مخالفة اترصدت 👏<br>'}📝 سجّل الـ Observation (${k + 1}/${steps.length})</b><p>${q}</p><div class="w-opts">${opts.map((t, i) => `<button class="opt" data-i="${i}">${t}</button>`).join('')}</div></div>`;
      $('#w-fb').scrollIntoView({ block: 'nearest' });
      $('#w-fb').querySelectorAll('.opt').forEach(b => b.onclick = () => { if (done) return; done = true; const ok = opts[+b.dataset.i] === ans; obsAsk++; if (ok) obsOk++; got.push(ok);
        $('#w-fb').querySelectorAll('.opt').forEach(x => { if (opts[+x.dataset.i] === ans) x.classList.add('right'); }); if (!ok) b.classList.add('wrong'); S(ok ? 'ok' : 'bad'); buzz(ok ? 15 : [30, 20, 30]);
        setTimeout(() => { k++; step(); }, ok ? 700 : 1500); });
    };
    step();
  }
  function pauseMenu() {
    if (over) return; paused = true;
    const m = curMis();
    showPanel(`<div class="w-badge">⏸</div><h3>استراحة</h3><p>🎯 المهمة: <b>${m ? m.t : '—'}</b> (${mi}/${MIS.length} خلصت)<br>رصدت <b>${found}</b> من ${VIOL} مخالفات · مخالفاتك: <b>${mine.length}</b> · صحتك ${Math.round(hp)}%</p>${HOWTO}
      <button class="btn big" id="w-res">كمّل ▶</button><div class="w-row"><button class="btn ghost" id="w-fin">إنهاء الوردية والتقرير</button><button class="btn ghost" id="w-ex">خروج</button></div>`);
    $('#w-res').onclick = resume; $('#w-fin').onclick = () => finishRound(false); $('#w-ex').onclick = exit;
  }
  function die(why, tip) { paused = true; speed = 0; injured++; mine.push({ t: `اتصبت واتنقلت العيادة: ${why.replace(/<[^>]+>/g, '')}`, tip }); hud();
    if (inCar) { inCar = false; const side = new THREE.Vector3(Math.cos(heading), 0, -Math.sin(heading)); player.position.copy(car.position).addScaledVector(side, 2.4); }
    player.visible = true; model.rotation.set(-Math.PI / 2, 0, 0); model.position.y = .2; call = null;
    showPanel(`<div class="w-badge">🚑</div><h3>اتصبت!</h3><p><b>${why}</b><br>${tip}</p><p>☎️ العمال كلّموا طوارئ الموقع… <b>الإسعاف جاي ياخدك العيادة.</b></p><button class="btn big" id="w-rep">تمام</button>`);
    $('#w-rep').onclick = () => { hidePanel(); rescue = { phase: 'go', t: 0 }; }; }
  function updRescue(dt) { const r = rescue; r.t += dt; const vp = player.position;
    amb.userData.L[0].visible = Math.sin(T * 12) > 0; amb.userData.L[1].visible = !amb.userData.L[0].visible;
    if (r.phase === 'go') { siren(dt); const dx = vp.x - amb.position.x, dz = vp.z - amb.position.z, d = Math.hypot(dx, dz); if (d < 6.5 || r.t > 25) { r.phase = 'load'; r.t = 0; say('🚑 المسعفين ثبّتوا رقبتك وشالوك على النقالة.', 2500); } else driveTo(amb, vp.x - dx / d * 6, vp.z - dz / d * 6, 18, dt); }
    else if (r.phase === 'load' && r.t > 2.5) { player.visible = false; r.phase = 'back'; r.t = 0; }
    else if (r.phase === 'back') { siren(dt); if (driveTo(amb, AMB_HOME.x, AMB_HOME.z, 18, dt) || r.t > 18) { amb.position.set(AMB_HOME.x, 0, AMB_HOME.z); amb.rotation.y = Math.PI / 2; amb.userData.L.forEach(l => l.visible = true); rescue = null; clinic(); } }
    ambSolid.x = amb.position.x; ambSolid.z = amb.position.z; }
  function clinic() {
    hp = 100; model.rotation.set(0, 0, 0); model.position.y = 0; player.position.set(-72, 0, 214); player.visible = true; yaw = 0;
    car.position.set(-62, 0, 214); heading = car.rotation.y = Math.PI; drv.visible = false; hud();
    showPanel(`<div class="w-badge">🏥</div><h3>في عيادة الموقع</h3><p>الدكتور كشف عليك: <b>الحمد لله، كدمات بس وإنت سليم</b> 💪. صحتك رجعت كاملة.</p><p>📝 الحادثة دي اتسجلت <b>Accident</b> واتعمل لها تقرير وتحقيق، وده بيأثر على تقييمك. خلي بالك المرة الجاية!</p><p>🚗 السواق جابلك العربية عند العيادة.</p><button class="btn big" id="w-back2">ارجع الشغل</button>`);
    $('#w-back2').onclick = () => resume(); }
  function finishRound(dead) {
    if (stopped) return; over = true;
    const misAvg = MIS.reduce((a, m) => a + (misSc[m.id] || 0), 0) / MIS.length;
    const shown = items.filter(i => !i.hidden), judged = shown.filter(i => i.done && i.correct).length / shown.length;
    let score = misAvg * .4 + judged * .35 + (obsAsk ? obsOk / obsAsk : 0) * .1 + Math.max(0, 1 - mine.length * .2) * .1 + (injured ? 0 : hp / 100) * .05;
    if (dead) score *= .5;
    const learn = [
      ...MIS.map(m => ({ ok: (misSc[m.id] || 0) >= .99, t: `🎯 ${m.t}${m.id in misSc ? ` (${Math.round(misSc[m.id] * 100)}%)` : ' (ماخلصتهاش)'}`, tip: m.d.replace(/<[^>]+>/g, '') })),
      { ok: obsAsk > 0 && obsOk === obsAsk, t: `📝 الـ Observations (${obsOk}/${obsAsk})`, tip: 'كل Observation فيها: نوعها (التصرف غير الآمن = حاجة الشخص عملها، والظرف غير الآمن = حاجة في المكان أو المعدة)، وممكن تؤدي لإيه، ودرجة خطورتها، والإجراء التصحيحي.' },
      ...mine.map(x => ({ ok: false, t: '🚫 عليك: ' + x.t, tip: x.tip })),
      ...items.filter(i => !i.hidden).map(i => ({ ok: !!(i.done && i.correct), t: (i.bad ? '⚠️ ' : '✅ ') + i.label + (i.done ? '' : ' (مافحصتهوش)'), tip: i.tip }))];
    if (mi >= MIS.length) { lsSet('sh_solar_day', DN % 3 + 1); learn.unshift({ ok: true, t: `📅 اليوم ${DN} خلص!`, tip: `المرة الجاية هتبدأ اليوم ${DN % 3 + 1}: شغل جديد، محاضرة جديدة، ومعدة ومشاكل مختلفة.` }); }
    stop(); onEnd(clamp(score, 0, 1), learn);
  }
  function exit() { stop(); onExit(); }

  // ---------------- accidents & near misses ----------------
  function accident(h, kmh) {
    h.alive = false; h.n.kind = 'down'; speed = 0; paused = true; actBtn.classList.remove('on');
    const p = h.p; p.rotation.set(-Math.PI / 2, 0, Math.random() * 2); p.position.y = .16;
    S('bad'); buzz([300, 100, 300]); vig.classList.remove('hit'); void vig.offsetWidth; vig.classList.add('hit');
    mine.push({ t: `صدمت عامل بالعربية بسرعة ${Math.round(kmh)} كم/س`, tip: 'جوه الموقع 20 كم/س، وادّي أولوية للمشاة، وخلي بالك خصوصًا عند المعدات والأماكن الزحمة.' }); hud();
    const crowd = []; for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + .3, c = person({ shirt: [0x334155, 0x1e3a8a, 0x7c2d12, 0x0f766e][i], vest: i % 2 ? 0xff7a00 : 0xd4f000 }); c.position.set(p.position.x + Math.cos(a) * 16, 0, p.position.z + Math.sin(a) * 16); crowd.push({ c, tx: p.position.x + Math.cos(a) * 1.5, tz: p.position.z + Math.sin(a) * 1.5 }); }
    const go = () => { hidePanel(); paused = true; acc = { h, crowd, phase: 'wait', t: 0, kmh }; say('🚑 <b>الإسعاف جاي</b>، والمسعف بتاع الموقع وصل. محدش يحرّك المصاب.', 5000); };
    setTimeout(() => askOne('☎️', 'حادثة! تكلّم مين الأول؟', 'صدمت عامل وهو واقع على الأرض. العمال بيتلمّوا. أول مكالمة؟',
      [['رقم طوارئ الموقع اللي الشركة مدياهولك ومكتوب على لوحة الطوارئ (هنا ☎ 2222)', 1], ['أشيله في عربيتي وأجري بيه على المستشفى', 0], ['أكلّم صاحبي أسأله أعمل إيه', 0]],
      'جوه الموقع أول مكالمة لرقم <b>طوارئ الموقع</b> (غرفة التحكم/الـ HSE): هما بيبعتوا المسعف اللي في الموقع وإسعاف العيادة على طول، ويكلّموا الإسعاف 123 ويوجّهوه للبوابة. ومحدش يحرّك المصاب إلا لو المكان نفسه خطر عليه.<br>📌 رقم طوارئ الموقع بيختلف من شركة لشركة: اعتمد دايمًا على <b>أرقام الطوارئ والشكاوى اللي شركتك بتديهالك</b> والمكتوبة على لوحة الطوارئ وفي خطة الطوارئ (ERP). 2222 هنا مثال في اللعبة بس.', () =>
      askOne('🔢', 'أرقام الطوارئ في مصر', 'لو مفيش رقم للموقع، الإسعاف رقمه كام؟', [['123', 1], ['180', 0], ['122', 0]],
        'أرقام الطوارئ في مصر: <b>الإسعاف 123</b> · المطافي 180 · الشرطة 122 · طوارئ الكهربا 121 · طوارئ الغاز 129.<br>📣 <b>أرقام الشكاوى:</b> منظومة الشكاوى الحكومية <b>16528</b> · حماية المستهلك 19588 · شكاوى الاتصالات 155.<br>🦺 وجوه الموقع: <b>أرقام الطوارئ وخط السلامة والشكاوى اللي شركتك بتديهالك</b> (مكتوبة على لوحة الطوارئ، وفي اللعبة 2222 و3333 أمثلة) للإبلاغ عن أي خطر أو شكوى، وممكن من غير اسم. احفظها، ولو الرقم مش مكتوب في الموقع اطلبه من مسؤول السلامة.', () =>
        askMulti('📞', 'هتقول إيه في التليفون؟', 'اختار اللي لازم تقوله:', [['اسمك ومكانك بالظبط (بلوك كام وأقرب علامة)', 1], ['إيه اللي حصل وعدد المصابين', 1], ['حالة المصاب: واعي؟ بيتنفس؟ بينزف؟', 1], ['متقفلش غير لما هما يقولولك', 1], ['تقفل بسرعة من غير ما تقول المكان', 0], ['تحكي القصة من أولها بالتفصيل', 0]],
          'المكالمة تبقى قصيرة وواضحة: <b>مين، فين، إيه اللي حصل، كام مصاب وحالتهم</b>. وابعت حد يستنى الإسعاف على البوابة ويوجّهه.', go))), 900);
    say('🚨 <b>حادثة!</b> صدمت عامل… العمال بيتلمّوا.', 3000);
  }
  const nearFoot = (g, r) => !inCar && Math.hypot(player.position.x - g.position.x, player.position.z - g.position.z) < r;
  function roomCollide(x0, z0) { const p = player.position; inRoom = null;
    for (const r of rooms) { if (p.x < r.x1 - 1 || p.x > r.x2 + 1 || p.z < r.z1 - 1 || p.z > r.z2 + 1) continue;
      const m = .38, inner = p.x > r.x1 + m && p.x < r.x2 - m && p.z > r.z1 + m && p.z < r.z2 - m, band = !inner && p.x > r.x1 - m && p.x < r.x2 + m && p.z > r.z1 - m && p.z < r.z2 + m;
      if (band && !(Math.abs(p.x - r.dx) < .5 && Math.abs(p.z - r.fz) < m + .1)) { p.x = x0; p.z = z0; }
      if (p.x > r.x1 && p.x < r.x2 && p.z > r.z1 && p.z < r.z2) inRoom = r; } }
  function updDoors(dt) { for (const r of rooms) { r.roof.visible = r !== inRoom || inCar; const near = !inCar && Math.hypot(player.position.x - r.dx, player.position.z - r.fz) < 2.4, want = near ? 1 : 0; if (Math.abs(r.open - want) < .01) continue; r.open += (want - r.open) * Math.min(1, dt * 5); r.door.rotation.y = -r.f * r.open * 1.6; } }
  const mtrips = [];
  function mTrip(g, pts, sp, solid, done) { mtrips.push({ g, pts: pts.map(q => [...q]), sp, solid, done }); }
  function updMTrips(dt) { for (let i = mtrips.length - 1; i >= 0; i--) { const t = mtrips[i], q = t.pts[0], g = t.g;
    if (!q) { mtrips.splice(i, 1); if (t.done) t.done(); continue; }
    if (q[0] === 'r') { revT = .3; bPos.x = g.position.x; bPos.z = g.position.z; const [, x, z, ry] = q, dx = x - g.position.x, dz = z - g.position.z, d = Math.hypot(dx, dz); g.rotation.y += Math.atan2(Math.sin(ry - g.rotation.y), Math.cos(ry - g.rotation.y)) * Math.min(1, dt * 2.5); if (d < .25) { g.position.x = x; g.position.z = z; g.rotation.y = ry; t.pts.shift(); } else { const st = Math.min(d, 1.6 * dt); g.position.x += dx / d * st; g.position.z += dz / d * st; if (Math.random() < dt * 2.2 && Math.hypot(refPos().x - g.position.x, refPos().z - g.position.z) < 40) tone(1250, .12, 'square', .025); } }
    else if (driveTo(g, q[0], q[1], t.sp, dt)) t.pts.shift();
    if (t.solid) { t.solid.x = g.position.x; t.solid.z = g.position.z; } } }
  function driveTo(g, tx, tz, sp, dt) { const dx = tx - g.position.x, dz = tz - g.position.z, d = Math.hypot(dx, dz); if (d < .5) return true; const s = Math.min(d, sp * dt); g.position.x += dx / d * s; g.position.z += dz / d * s; const ty = Math.atan2(dx, dz); g.rotation.y += Math.atan2(Math.sin(ty - g.rotation.y), Math.cos(ty - g.rotation.y)) * Math.min(1, dt * 4); return false; }
  const siren = () => { sirenT = .3; };
  function updAccident(dt) {
    const a = acc; a.t += dt; const vp = a.h.p.position;
    for (const c of a.crowd) { const p = c.c.position, dx = c.tx - p.x, dz = c.tz - p.z, d = Math.hypot(dx, dz); if (d > .2) { const s = Math.min(d, 2.8 * dt); p.x += dx / d * s; p.z += dz / d * s; c.c.rotation.y = Math.atan2(dx, dz); walkAnim(c.c, dt, 2.8); } else { faceTo(c.c, vp.x, vp.z); c.c.userData.legs.forEach(l => l.rotation.x = 0); poses.scared(c.c); } }
    amb.userData.L[0].visible = Math.sin(T * 12) > 0; amb.userData.L[1].visible = !amb.userData.L[0].visible;
    if (a.phase === 'wait' && a.t > 1.5) a.phase = 'go';
    if (a.phase === 'go') { siren(dt); const dx = vp.x - amb.position.x, dz = vp.z - amb.position.z, d = Math.hypot(dx, dz); if (d < 6.5) { a.phase = 'load'; a.t = 0; } else driveTo(amb, vp.x - dx / d * 6, vp.z - dz / d * 6, 18, dt); }
    if (a.phase === 'load' && a.t > 2.5) { scene.remove(a.h.p); a.phase = 'back'; a.t = 0; say('🚑 المسعفين شالوا المصاب وطالعين بيه على المستشفى.', 3000); }
    if (a.phase === 'back') { siren(dt); if (driveTo(amb, AMB_HOME.x, AMB_HOME.z, 18, dt) || a.t > 16) { amb.position.set(AMB_HOME.x, 0, AMB_HOME.z); amb.rotation.y = Math.PI / 2; a.crowd.forEach(c => scene.remove(c.c)); acc = null; amb.userData.L.forEach(l => l.visible = true); accidentAsk(a.kmh); } }
    ambSolid.x = amb.position.x; ambSolid.z = amb.position.z;
  }
  function accidentAsk(kmh) {
    askOne('🚑', 'الحالة دي اسمها إيه؟', `عربيتك صدمت عامل بسرعة ${Math.round(kmh)} كم/س واتنقل بالإسعاف.`, [['حادثة (Accident) – فيها إصابة', 1], ['Near Miss – كانت هتحصل', 0], ['Observation – ملاحظة عادية', 0]],
      '<b>Accident</b> = حدث غير مخطط نتج عنه إصابة أو ضرر. <b>Near miss</b> = كان ممكن يعمل إصابة ومعملش. <b>Observation</b> = ملاحظة لتصرف أو ظرف غير آمن قبل ما يحصل حاجة.', () => {
        askMulti('📋', 'بعد الحادثة على طول', 'إيه الصح؟', [['أأمّن المكان وأوقف الحركة', 1], ['أطلب الإسعاف/المسعف فورًا', 1], ['أبلّغ الإدارة وأبدأ تحقيق', 1], ['أحرّك المصاب بسرعة بنفسي', 0], ['أشيل العربية وأمسح الأثر', 0]],
          'المصاب ميتحركش إلا لو المكان نفسه فيه خطر عليه. سيب المكان زي ما هو للتحقيق، وكل حادثة بيتعملها تقرير وتحقيق (Investigation) عشان متتكررش.', () => resume()); });
  }
  function nearMissPlayer() {
    paused = true; speed = 0; mine.push({ t: 'سواقة قريبة جدًا من العمال', tip: 'جوه الموقع خلي مسافة أمان من المشاة وهدّي جنبهم، وادّيهم أولوية.' }); hud();
    askOne('😰', 'كنت هتخبط عامل!', 'عدّيت جنب العامل بالعربية قريب جدًا وبسرعة، بس الحمد لله محصلش حاجة. الموقف ده اسمه إيه؟', [['Near Miss', 1], ['Accident', 0], ['عادي مفيش حاجة', 0]],
      'ده <b>Near miss</b> ولازم يتبلّغ حتى لو إنت السبب. هرم السلامة بيقول: ورا كل حادثة كبيرة فيه حوادث صغيرة كتير، وقبلهم مئات الـ Near miss.', () => resume());
  }

  // ---------------- input ----------------
  const stage = $('.w-stage'), joyEl = $('.w-joy'), knob = $('.w-joy i'); stage.style.touchAction = 'none';
  const pd = e => { if (paused) return;
    if (e.clientX < innerWidth * .5 && joy.id === null) { joy.id = e.pointerId; joy.ox = e.clientX; joy.oy = e.clientY; joy.x = joy.y = 0; joyEl.style.left = (e.clientX - 60) + 'px'; joyEl.style.top = (e.clientY - 60) + 'px'; joyEl.classList.add('on'); knob.style.transform = ''; }
    else if (look.id === null) { look.id = e.pointerId; look.x = e.clientX; look.y = e.clientY; } };
  const pm = e => { if (e.pointerId === joy.id) { let dx = e.clientX - joy.ox, dy = e.clientY - joy.oy; const l = Math.hypot(dx, dy); if (l > 55) { dx *= 55 / l; dy *= 55 / l; } joy.x = dx / 55; joy.y = dy / 55; knob.style.transform = `translate(${dx}px,${inCar ? 0 : dy}px)`; }
    else if (e.pointerId === look.id) { yaw -= (e.clientX - look.x) * .0065; pitch = clamp(pitch + (e.clientY - look.y) * .004, .08, 1.1); look.x = e.clientX; look.y = e.clientY; lookT = 2.5; } };
  const pu = e => { if (e.pointerId === joy.id) { joy.id = null; joy.x = joy.y = 0; joyEl.classList.remove('on'); } if (e.pointerId === look.id) look.id = null; };
  stage.addEventListener('pointerdown', pd); window.addEventListener('pointermove', pm); window.addEventListener('pointerup', pu); window.addEventListener('pointercancel', pu);
  const kd = e => { keys[e.code] = true; if (e.code === 'KeyL') toggleLights(); if (e.code === 'KeyF') carToggle(); if (e.code === 'KeyE') actBtn.click(); }, ku = e => { keys[e.code] = false; };
  window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
  const hold = (el, set) => { el.addEventListener('pointerdown', e => { e.preventDefault(); set(true); el.classList.add('down'); }); for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) el.addEventListener(ev, () => { set(false); el.classList.remove('down'); }); el.addEventListener('contextmenu', e => e.preventDefault()); };
  hold($('.w-gas'), v => gas = v); hold($('.w-brk'), v => brk = v);
  $('.w-lim').onclick = () => { limiter = !limiter; S('click'); say(limiter ? '🔒 <b>مثبّت السرعة شغال</b>: العربية مش هتعدّي السرعة المقررة.' : '🔓 مثبّت السرعة اتقفل.', 2200); hud(); };
  mapEl.onclick = () => { mapEl.classList.toggle('big'); S('click'); };
  function toggleLights() { lights = !lights; beam.visible = lights; car.userData.hl.forEach(h => h.material = lights ? basic(0xffffee) : mat(0xfef9c3)); S('click'); hud(); }
  function carToggle() {
    if (paused) return;
    if (inCar) { if (Math.abs(speed) > 1.2) { say('🛑 وقّف العربية الأول عشان تنزل.'); return; } inCar = false; gas = brk = false; player.visible = true; SND.play('door_open', car, { vol: .8 }); const side = new THREE.Vector3(Math.cos(heading), 0, -Math.sin(heading)); player.position.copy(car.position).addScaledVector(side, 2.2); player.rotation.y = heading; yaw = heading + Math.PI; S('click'); }
    else { const d = Math.hypot(player.position.x - car.position.x, player.position.z - car.position.z);
      if (d > 5) { if (!call && d < 30) { say('🚗 قرّب من العربية عشان تركب.'); return; } callFlow(); return; }
      call = null; inCar = true; heading = car.rotation.y; player.visible = false; drv.visible = false; S('click'); SND.play('door_close', car, { vol: .8 }); }
    hud();
  }
  // ---- phone call: tell the driver which block you're in, he brings the car on the site roads at 20 km/h ----
  function areaAt(x, z) { if (z > 262) return 'road'; if (z > 165) return 'admin'; let best = null, bd = 1e9; for (const b of BLOCKS) { const dx = Math.max(b.x1 - x, 0, x - b.x2), dz = Math.max(b.z1 - z, 0, z - b.z2), d = Math.hypot(dx, dz); if (d < bd) { bd = d; best = b; } } return String(best.n); }
  const areaName = k => k === 'admin' ? 'منطقة المكاتب' : k === 'road' ? 'الطريق برّه الموقع' : `بلوك ${k}`;
  function roadPt(x, z) { let best = null, bd = 1e9; SITE_ROADS.forEach(([[x1, z1], [x2, z2]], i) => { const vx = x2 - x1, vz = z2 - z1, t = clamp(((x - x1) * vx + (z - z1) * vz) / (vx * vx + vz * vz), 0, 1), px = x1 + vx * t, pz = z1 + vz * t, d = Math.hypot(x - px, z - pz); if (d < bd) { bd = d; best = { x: px, z: pz, i }; } }); return best; }
  function route(fx, fz, tx, tz) { const a = roadPt(fx, fz), b = roadPt(tx, tz), pts = [[a.x, a.z]]; if (a.i !== b.i) { if (a.i) pts.push([0, a.z]); if (b.i) pts.push([0, b.z]); } pts.push([b.x, b.z]); return pts; }
  const OUT = [[0, 250], ...ROUTE_TRACK.slice().reverse().slice(1), [0, 1505]];
  function outIdx(x, z) { let bi = 0, bd = 1e9; OUT.forEach(([ox, oz], i) => { const d = Math.hypot(x - ox, z - oz); if (d < bd) { bd = d; bi = i; } }); return bi; }
  function fullRoute(fx, fz, tx, tz) { const fo = fz > 262, to = tz > 262;
    if (!fo && !to) return route(fx, fz, tx, tz);
    if (fo && to) { const a = outIdx(fx, fz), b = outIdx(tx, tz), pts = []; if (a <= b) for (let i = a; i <= b; i++) pts.push(OUT[i]); else for (let i = a; i >= b; i--) pts.push(OUT[i]); pts.push([tx + 3, tz]); return pts; }
    if (!fo && to) { const b = outIdx(tx, tz), pts = route(fx, fz, 0, 250); for (let i = 0; i <= b; i++) pts.push(OUT[i]); pts.push([tx + 3, tz]); return pts; }
    const a = outIdx(fx, fz), pts = []; for (let i = a; i >= 0; i--) pts.push(OUT[i]); return pts.concat(route(0, 250, tx, tz)); }
  function callFlow() {
    paused = true; phoneT = 999; const here = areaAt(player.position.x, player.position.z); ring();
    const opts = [...BLOCKS.map(b => [`بلوك ${b.n}<small>${b.t}</small>`, String(b.n)]), ['منطقة المكاتب<small>البوابة والتصاريح</small>', 'admin'], ['الطريق برّه الموقع<small>الأسفلت أو المدق</small>', 'road']];
    showPanel(`<div class="w-badge">📞</div><h3>بتكلّم سواق العربية</h3><p>${call ? '«أيوه يا باشمهندس، أنا في الطريق… أغيّر المكان؟»' : '«ألو يا باشمهندس، إنت فين بالظبط عشان أجيلك؟»'}<br><small>بُص على الخريطة: إنت السهم الأصفر، والبلوكات مكتوبة B1…B6.</small></p><div class="w-opts w-chk">${opts.map(([t, k]) => `<button class="opt" data-k="${k}">${t}</button>`).join('')}</div>`, true);
    $('#w-back').onclick = () => { phoneT = 0; resume(); };
    panel.querySelectorAll('.opt').forEach(b => b.onclick = () => { const k = b.dataset.k, right = k === here; phoneT = 2.5; resume();
      let tx, tz; if (right) { tx = player.position.x; tz = player.position.z; } else if (k === 'admin') { tx = 0; tz = 200; } else if (k === 'road') { tx = 0; tz = 700; } else { const bl = BLOCKS[+k - 1]; tx = (bl.x1 + bl.x2) / 2; tz = (bl.z1 + bl.z2) / 2; }
      call = { pts: fullRoute(car.position.x, car.position.z, tx, tz), right, k, delay: call ? .5 : 2 }; drv.visible = false;
      say(`📞 السواق: «تمام، جايلك على <b>${areaName(k)}</b>، وماشي بالسرعة المقررة 20.»`, 3500); });
  }
  function ring() { [0, 350].forEach(t => setTimeout(() => { tone(620, .12, 'sine', .05); setTimeout(() => tone(760, .12, 'sine', .05), 130); }, t)); }
  function updCall(dt) {
    if (Math.hypot(player.position.x - car.position.x, player.position.z - car.position.z) < 7) { call = null; heading = car.rotation.y; say('🚗 السواق شافك جنب العربية ووقف. اركب.', 2500); return; }
    if (call.delay > 0) { call.delay -= dt; return; }
    if (call.pts.length) { const [tx, tz] = call.pts[0]; const csp = Math.max(5.5, zoneAt(car.position.z).lim / 3.6 * .85); if (driveTo(car, tx, tz, csp, dt)) call.pts.shift(); car.children.forEach(ch => { if (ch.isGroup && ch.position.y < .6) ch.rotation.x += csp * dt / .46; }); return; }
    const c = call; call = null; heading = car.rotation.y;
    const side = new THREE.Vector3(Math.cos(heading), 0, -Math.sin(heading)); drv.position.copy(car.position).addScaledVector(side, 2); drv.visible = true; faceTo(drv, player.position.x, player.position.z);
    tone(392, .22, 'square', .05); setTimeout(() => tone(392, .3, 'square', .05), 320);
    say(c.right ? '🚗 <b>السواق وصل!</b> العربية مركونة على الطريق جنبك، ومكانها عليه علامة 🚗 في الخريطة.' : `📞 السواق: «أنا وصلت <b>${areaName(c.k)}</b> ومش شايفك!» اتصل بيه تاني وقوله المكان الصح (بُص على الخريطة).`, 5500);
  }
  lightBtn.onclick = toggleLights; carBtn.onclick = carToggle;
  let actFn = null;
  actBtn.onclick = () => { if (paused || !actFn) return; actFn(); };
  $('.w-pause').onclick = pauseMenu;
  function resize() { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
  window.addEventListener('resize', resize); resize();

  // ---------------- minimap ----------------
  const mapC = mapEl.getContext('2d');
  function drawMap(px, pz) {
    const big = mapEl.classList.contains('big'), c = mapC, R = big ? 300 : 140, s = 130 / R, X = x => 130 + (x - px) * s, Z = z => 130 + (z - pz) * s;
    c.fillStyle = '#d9b884'; c.fillRect(0, 0, 260, 260); c.lineCap = 'round'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const line = (pts, w, col) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); pts.forEach(([x, z], i) => i ? c.lineTo(X(x), Z(z)) : c.moveTo(X(x), Z(z))); c.stroke(); };
    for (const b of BLOCKS) { c.fillStyle = 'rgba(255,240,200,.6)'; c.fillRect(X(b.x1), Z(b.z1), (b.x2 - b.x1) * s, (b.z2 - b.z1) * s); c.fillStyle = b.c; c.font = `900 ${big ? 16 : 14}px sans-serif`; c.fillText('B' + b.n, X((b.x1 + b.x2) / 2), Z((b.z1 + b.z2) / 2)); }
    line(ROUTE_ASPH, Math.max(2, 10 * s), '#4b5058'); line(ROUTE_TRACK, Math.max(2, 8 * s), '#a8875a'); SITE_ROADS.forEach(r => line(r, Math.max(2, 7 * s), '#f3e2bb'));
    c.strokeStyle = '#facc15'; c.lineWidth = 2; c.strokeRect(X(-200), Z(-240), 450 * s, 490 * s);
    c.fillStyle = 'rgba(30,64,175,.5)'; c.fillRect(X(48), Z(178), 70 * s, 28 * s);
    c.fillStyle = '#64748b'; for (const r of rooms) c.fillRect(X(r.x1), Z(r.z1), r.W * s, r.D * s);
    const pin = (x, z, col, t) => { c.fillStyle = col; c.beginPath(); c.arc(X(x), Z(z), 6, 0, 7); c.fill(); c.fillStyle = '#fff'; c.font = '900 9px sans-serif'; c.fillText(t, X(x), Z(z) + 1); };
    pin(permitPos.x, permitPos.z, permit ? '#16a34a' : '#2563eb', 'P'); pin(-78, 230, '#dc2626', '+'); pin(ASSEMBLY.x, ASSEMBLY.z, '#16a34a', 'A');
    c.fillStyle = '#ef4444'; for (const n of [...movers, pkN]) { c.beginPath(); c.arc(X(n.g.position.x), Z(n.g.position.z), 3, 0, 7); c.fill(); }
    c.font = '900 11px sans-serif'; for (const it of items) if (it.done) { const p = posOf(it); c.fillStyle = it.correct ? '#16a34a' : '#dc2626'; c.beginPath(); c.arc(X(p.x), Z(p.z), 5.5, 0, 7); c.fill(); c.fillStyle = '#fff'; c.fillText(it.correct ? '✓' : '✗', X(p.x), Z(p.z) + 1); }
    const m = misDelay > 0 ? null : curMis(); if (m && m.at) { const mx = clamp(X(m.at.x), 10, 250), mz = clamp(Z(m.at.z), 10, 250); c.fillStyle = '#7c3aed'; c.beginPath(); c.arc(mx, mz, 8, 0, 7); c.fill(); c.fillStyle = '#fff'; c.font = '900 12px sans-serif'; c.fillText('★', mx, mz + 1); }
    if (!inCar) { const cx = clamp(X(car.position.x), 12, 248), cz = clamp(Z(car.position.z), 12, 248), pl = 1 + Math.sin(T * 5) * .15; c.fillStyle = call ? '#f59e0b' : '#fff'; c.strokeStyle = '#111'; c.lineWidth = 2; c.beginPath(); c.arc(cx, cz, 10 * pl, 0, 7); c.fill(); c.stroke(); c.font = '13px sans-serif'; c.fillText('🚗', cx, cz + 1); }
    const rot = inCar ? heading : player.rotation.y;
    c.save(); c.translate(130, 130); c.rotate(-rot + Math.PI); c.fillStyle = '#facc15'; c.strokeStyle = '#111'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -9); c.lineTo(6, 7); c.lineTo(0, 3); c.lineTo(-6, 7); c.closePath(); c.fill(); c.stroke(); c.restore();
  }

  // ---------------- helpers ----------------
  function pushOut(p, r) { for (const s of solids) { const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz), m = s.r + r; if (d < m && d > 1e-4) { p.x = s.x + dx / d * m; p.z = s.z + dz / d * m; return s; } } return null; }
  function moveMover(n, dt) { if (!permit) return; if (nearFoot(n.g, 12)) { if (!n.held) { n.held = true; if (stopCD <= 0) { stopCD = 25; say('✋ <b>السواق شافك ووقّف المعدة.</b> قبل ما تقرب من أي معدة شغالة: اعمل Eye contact مع السواق واستنى إشارته أو إشارة الفلاج مان.', 4500); } } if (n.flag) faceTo(n.flag, player.position.x, player.position.z); return; } n.held = false; n.pos += n.dir * n.sp * dt; const lo = Math.min(n.a, n.b), hi = Math.max(n.a, n.b); if (n.pos < lo) { n.pos = lo; n.dir = 1; } if (n.pos > hi) { n.pos = hi; n.dir = -1; }
    if (n.axis === 'x') { n.g.position.set(n.pos, 0, n.fixed); n.g.rotation.y = n.dir > 0 ? Math.PI / 2 : -Math.PI / 2; } else { n.g.position.set(n.fixed, 0, n.pos); n.g.rotation.y = n.dir > 0 ? 0 : Math.PI; }
    n.solid.x = n.g.position.x; n.solid.z = n.g.position.z;
    if (n.flag) { const fx = n.axis === 'x' ? n.pos + n.dir * 7 : n.fixed + 7, fz = n.axis === 'x' ? n.fixed + 7 : n.pos + n.dir * 7, f = n.flag.position, dx = fx - f.x, dz = fz - f.z, d = Math.hypot(dx, dz);
      if (d > .3) { const st = Math.min(d, Math.max(3.4, n.sp * 1.6) * dt); f.x += dx / d * st; f.z += dz / d * st; walkAnim(n.flag, dt, d > 3 ? 2.6 : 1.2); }
      if (d > 4) n.flag.rotation.y = Math.atan2(dx, dz); else faceTo(n.flag, n.g.position.x, n.g.position.z); } }
  const cullList = []; scene.children.forEach(ch => { if (!ch.userData.nc && !ch.isLight && !ch.isSprite && ch !== car && ch !== player && ch !== arrow && ch !== amb && ch !== sun.target) cullList.push(ch); });
  const tipV = new THREE.Vector3();

  // ---------------- loop ----------------
  const camT = new THREE.Vector3(), camP = new THREE.Vector3(); let last = performance.now(), raf = 0, mapT = 0, cullT = 0, misT = 0, stopped = false;
  function frame(now) {
    if (stopped) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - last) / 1000); last = now; T += dt;
    if (lastMsg && now > lastMsg) { msgEl.classList.remove('on'); lastMsg = 0; }
    // world life
    for (const n of npcs) {
      if (n.kind === 'down' || n.walking) continue;
      if (n.kind === 'pose') { animeRest(n.p); if (n.p.userData.knees && !SEATED[n.pose]) n.p.userData.knees.forEach(k => k.rotation.x = 0); poses[n.pose](n.p, T); continue; }
      const [tx, tz] = n.path[n.i], p = n.g.position, dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
      if (d < .2) { if (n.i + n.dir >= n.path.length || n.i + n.dir < 0) n.dir *= -1; n.i += n.dir; }
      else { const s = Math.min(d, n.speed * dt); p.x += dx / d * s; p.z += dz / d * s; const ty = Math.atan2(dx, dz); n.g.rotation.y += Math.atan2(Math.sin(ty - n.g.rotation.y), Math.cos(ty - n.g.rotation.y)) * Math.min(1, dt * 8); n.ps.forEach(pp => walkAnim(pp, dt, n.speed)); }
      if (n.solid) { n.solid.x = p.x; n.solid.z = p.z; }
    }
    movers.forEach(n => moveMover(n, dt));
    { const [tx, tz] = pkN.path[pkN.i], p = pk.position, dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
      if (pkN.hold > 0) pkN.hold -= dt; else if (nearFoot(pk, 9) && (player.position.x - p.x) * dx + (player.position.z - p.z) * dz > 0) { if (Math.random() < dt * .35) SND.play('horn', pk, { vol: .5, ref: 6, dur: .5 }); } else if (d < .4) pkN.i = (pkN.i + 1) % pkN.path.length; else { const s = Math.min(d, pkN.sp * dt); p.x += dx / d * s; p.z += dz / d * s; const ty = Math.atan2(dx, dz); pk.rotation.y += Math.atan2(Math.sin(ty - pk.rotation.y), Math.cos(ty - pk.rotation.y)) * Math.min(1, dt * 3); }
      pkN.solid.x = p.x; pkN.solid.z = p.z; }
    updRam(dt);
    if (permit) { rig.userData.ham.position.y = 4.2 + Math.abs(Math.sin(T * 2.2)) * 3.2; if (!exStop) ex.userData.up.rotation.y = Math.sin(T * .4) * .9; if (craneMode === 'hang') cr.userData.up.rotation.y = Math.sin(T * .15) * .25; }
    tipV.set(0, 0, 15); cr.userData.boom.localToWorld(tipV);
    { const hangY = tipV.y - 7 + (permit ? Math.sin(T * .3) * .4 : -2);
      if (craneMode === 'down') { craneDrop += dt * 1.1; if (hangY - craneDrop <= .02) { craneMode = 'landed'; landCrane(); } }
      loadG.position.set(tipV.x, craneMode === 'hang' ? hangY : craneMode === 'down' ? hangY - craneDrop : .02, tipV.z); }
    craneLine.position.set(tipV.x, (tipV.y + loadG.position.y + 2) / 2, tipV.z); craneLine.scale.y = Math.max(.1, tipV.y - loadG.position.y - 2);
    [tag1, tag2].forEach((w, i) => { const r = ropes[i], ax = loadG.position.x + (i ? 1.3 : -1.3), ay = loadG.position.y + .5, az = loadG.position.z, hx = w.position.x, hy = 1.1, hz = w.position.z; r.position.set((ax + hx) / 2, (ay + hy) / 2, (az + hz) / 2); r.scale.y = Math.hypot(ax - hx, ay - hy, az - hz); r.lookAt(ax, ay, az); r.rotateX(Math.PI / 2); w.rotation.y = Math.atan2(ax - w.position.x, az - w.position.z); });
    if (!smokeOff) for (const e of puffs) { e.t = (e.t + dt * .4) % 1; e.s.position.set(-51.45 + Math.sin(e.t * 6) * .05, 1.85 + e.t * .9, -83.9); e.s.scale.setScalar(.8 + e.t * 2.5); e.s.material.opacity = .5 * (1 - e.t); }
    if (permit) for (const e of spray) { e.t = (e.t + dt * .9) % 1; const back = wtN.dir > 0 ? -1 : 1; e.s.position.set(wt.position.x + (e.t - .5) * 3, .3 + e.t * .3, wt.position.z + back * (3.8 + e.t * 1.5)); e.s.scale.setScalar(.6 + e.t * 2); e.s.material.opacity = .45 * (1 - e.t); }
    if (!smokeOff) glow.material.color.setHex(Math.sin(T * 5) > 0 ? 0xff5500 : 0xffaa33);
    const blink = Math.sin(T * 8) > 0; for (const l of lamps) l.visible = blink;
    bcn.visible = !blink; flg.rotation.y = Math.sin(T * 6) * .3; sock.rotation.y = Math.sin(T * 1.3) * .2;
    for (const s of clouds) { s.position.x += dt * 1.5; if (s.position.x > 900) s.position.x = -900; }
    if (newLMove) { newLMove.t += dt; if (newLMove.t > 1.5) { const [tx, tz] = newLMove.pts[0]; if (driveTo(newL, tx, tz, 4, dt)) newLMove.pts.shift(); newLS.x = newL.position.x; newLS.z = newL.position.z;
      if (!newLMove.pts.length) { newLMove = null; if (items.includes(newItem)) newItem.hidden = false;
        if (DAY_EQ_LOADER) { newLS.r = 0; newN = mover(newL, 'x', -55, -125, 92, 1.8, 3.2, NEWFLAG ? null : mkFlag(-30, 200)); }
        else { newWork = { x: newL.position.x, z: newL.position.z }; if (!NEWFLAG) { const f = mkFlag(-30, 200); goTo(f, [[newWork.x + 6, newWork.z + 5]], 3.2, () => faceTo(f, newWork.x, newWork.z)); } }
        say(`${EQ.ic} <b>ال${EQ.name} الجديد نزل الشغل</b> في ${EQ.where}. عدّي عليه وشوف شغله مظبوط ولا لأ.`, 4500); } } }
    if (newWork && permit && !nearFoot(newL, 14)) { if (DAY.eq === 'crane') newL.userData.up.rotation.y = Math.sin(T * .2) * .7; else newL.userData.up.rotation.y = Math.sin(T * .5) * 1; newLS.x = newL.position.x; newLS.z = newL.position.z; }
    updMTrips(dt);
    if (st1Close) { const d = st1.doors[2]; st1Glow.visible = false; d.rotation.y += (0 - d.rotation.y) * Math.min(1, dt * 2.5); if (Math.abs(d.rotation.y) < .02) { d.rotation.y = 0; st1Close = 0; st1Paper.visible = true; box(.16, .2, .1, 0xdc2626, 1.2, -.25, .08, d, false); S('click'); } }
    if (heightFix >= 0) { heightFix += dt; const k1 = clamp(heightFix, 0, 1), k2 = clamp(heightFix - 1, 0, 2.2) / 2.2; onTop.position.set(215 - 2.6 * k1, 2.6 * (1 - k2), 225 + .8 * k1 + 1.8 * k2); onTop.rotation.y = k2 > 0 ? Math.PI : Math.PI / 2 + Math.PI / 2 * (1 - k1); if (heightFix > 3.2) { heightFix = -1; npcOf(onTop).pose = 'idle'; } }
    if (permit && steelT < 0 && Math.hypot(refPos().x + 125, refPos().z + 21.5) < 45) { steelT = 0; steel.visible = true; }
    if (steelT >= 0 && steelT < 9) { steelT += dt; const y = 2.4 - 4.9 * steelT * steelT; if (y > .06) steel.position.y = y; else if (steelT < 5) { steel.position.y = .06; steel.rotation.y = .5; steelT = 9; SND.play('hammer', steel, { vol: 1, ref: 8, max: 120 }); SND.play('hammer', steel, { vol: .7, ref: 8, max: 120, rate: .8 }); buzz(60); steelItem.hidden = false; say('🔊 <b>خبطة!</b> حديدة وقعت من على الهيكل في بلوك 3 جنب العمال… روح افحص.', 5000); } }
    updTrips(dt); stopCD -= dt; updDoors(dt);
    if (!paused) updTraffic(dt);
    if (sparks.length && permit) for (const e of sparks) { e.t = (e.t + dt * 1.6) % 1; e.s.position.set(-107.2 + Math.cos(e.a) * e.t * 1.6, .85 + e.t * .5 - e.t * e.t * 1.2, -44 + Math.sin(e.a) * e.t * 1.6); }
    if (fireG.visible) { flames.forEach((f, i) => f.scale.y = .8 + Math.abs(Math.sin(T * 9 + i)) * .5); for (const e of smokes) { e.t = (e.t + dt * .3) % 1; e.s.position.set(Math.sin(e.t * 5) * .6, 1.5 + e.t * 6, e.t * 1.5); e.s.scale.setScalar(.6 + e.t * 2.5); e.s.material.opacity = (fireOut > 0 || flames[0].visible ? .5 : 0) * (1 - e.t); } if (fireOut > 0) { fireOut -= dt; if (fireOut <= 0) fireG.visible = false; } }
    if (call) updCall(dt);

    const ref = refPos();
    const fogK = fogAt(ref.z);
    stormK += ((storm ? 1 : 0) - stormK) * Math.min(1, dt * .5);
    { const fk = Math.max(fogK, stormK); scene.fog.color.copy(CLEAR_FOG).lerp(stormK > fogK ? DUST_COL : FOG_COL, fk); scene.fog.near = 140 - fk * 132; scene.fog.far = 380 - fk * 320;
      scene.background = fk > .6 ? scene.fog.color : skyTex; $('.w-fog').style.opacity = fogK * .55; $('.w-fog').style.background = stormK > fogK ? 'rgba(214,160,90,.7)' : ''; }

    if (acc) updAccident(dt);
    if (rescue) updRescue(dt);
    else if (!paused && !over) {
      let ix = joy.x, iy = joy.y;
      if (keys.KeyA || keys.ArrowLeft) ix = -1; if (keys.KeyD || keys.ArrowRight) ix = 1;
      hurtCD = Math.max(0, hurtCD - dt); lookT = Math.max(0, lookT - dt); nmCD = Math.max(0, nmCD - dt); hintCD = Math.max(0, hintCD - dt);
      const zn = zoneAt(ref.z);
      if (inCar) {
        const g = gas || keys.KeyW || keys.ArrowUp, b = brk || keys.KeyS || keys.ArrowDown;
        if (g && !b) speed += (speed < 0 ? 8 : speed < 11 ? 2.6 : 1.6) * dt;
        else if (b) { if (speed > .3) speed -= 9 * dt; else speed = Math.max(-4, speed - 2 * dt); }
        else if (speed < 0) speed = Math.min(0, speed + 3 * dt); // forward speed holds when you let go (cruise)
        speed = Math.min(limiter ? zn.lim / 3.6 : 28, speed);
        steer += (ix - steer) * Math.min(1, dt * 4.5);
        heading -= steer * 1.15 * (clamp(speed / 4, -1, 1) / (1 + Math.abs(speed) / 14)) * dt;
        const ox = car.position.x, oz = car.position.z;
        car.position.x += Math.sin(heading) * speed * dt; car.position.z += Math.cos(heading) * speed * dt; car.rotation.y = heading;
        { const cp = car.position, mg = 1.7; if (cp.x > TRENCH.x1 - mg - (trenchSafe ? 1.4 : 0) && cp.x < TRENCH.x2 + mg + (trenchSafe ? 3.6 : 0) && cp.z > TRENCH.z1 - mg && cp.z < TRENCH.z2 + mg) { cp.x = ox; cp.z = oz;
          if (trenchSafe) { if (Math.abs(speed) > 1 && hintCD <= 0) { hintCD = 4; say('🚧 الحفرة عليها حواجز، لف من على الطريق.'); } speed = 0; }
          else { const kmh = Math.abs(speed) * 3.6; speed = 0; hurtCD = 0; hurt(Math.max(25, Math.min(60, kmh * 2)), '🕳️ العربية وقعت بعجلها في حفرة الكابلات!', 'الحفرة مفتوحة من غير حواجز، وإنت كمان لازم تسوق على طرق الموقع بس، مش في نص البلوكات.'); } } }
        for (const r of rooms) { const cp = car.position, mg = 1.6; if (cp.x > r.x1 - mg && cp.x < r.x2 + mg && cp.z > r.z1 - mg && cp.z < r.z2 + mg) { cp.x = ox; cp.z = oz; const kmh = Math.abs(speed) * 3.6; if (kmh > 12) hurt(Math.min(60, kmh * .9), `🚗💥 خبطت في مبنى بسرعة ${Math.round(kmh)} كم/س!`, 'جوه الكامب والمكاتب السرعة 20، وخلي بالك من المباني والناس.'); speed *= -.25; break; } }
        const hit = pushOut(car.position, carCol);
        if (hit && hit.traffic) { const kmh = Math.abs(speed) * 3.6 + hit.traffic.sp * 3.6; hurt(Math.min(80, kmh * .7), `🚗💥 اتخبطت في عربية جاية قصادك!`, 'خليك في حارتك اليمين، هدّي في الشبورة (40)، وسيب مسافة أمان 3 ثواني.'); speed *= -.25; }
        else if (hit) { const kmh = Math.abs(speed) * 3.6; if (kmh > 12) hurt(Math.min(60, kmh * .9), `🚗💥 خبطت بسرعة ${Math.round(kmh)} كم/س!`, 'جوه الموقع السرعة 20، وخلي مسافة أمان كبيرة من المعدات والعربيات.'); speed *= -.25; }
        car.position.x = clamp(car.position.x, -600, 600); car.position.z = clamp(car.position.z, -300, 1520);
        car.children.forEach(ch => { if (ch.isGroup && ch.position.y < .6) ch.rotation.x += speed * dt / .46; });
        player.position.copy(car.position);
        const kmh = speed * 3.6;
        $('.w-kmh b').textContent = Math.round(Math.abs(kmh)); $('.w-lim b').textContent = zn.lim; $('.w-zone').textContent = zn.n;
        const ov = kmh > zn.lim + 3; $('.w-speed').classList.toggle('over', ov);
        if (ov) { overT += dt; if (overT > 2 && !overFlag) { overFlag = true; fine(`سرعة ${Math.round(kmh)} في ${zn.n} (المسموح ${zn.lim})`, 'جهاز الـ IVMS سجّل السرعة. السرعات: أسفلت 80، مدق 60، حرم الموقع 40، جوه الموقع 20. السرعة في الرمل بتقلب العربية.'); } if (Math.random() < dt * 2) tone(980, .08, 'square', .04); }
        else { overT = 0; if (kmh < zn.lim) overFlag = false; }
        if (fogK > .6 && !lights && kmh > 5) { fogNoLightT += dt; if (fogNoLightT > 6 && !fogFined) { fogFined = true; fine('سايق في الشبورة من غير نور', 'في الشبورة: شغّل النور والفلاشر، هدّي السرعة، وسيب مسافة كبيرة بينك وبين اللي قدامك.'); } }
        if (Math.abs(kmh) > 4) for (const h of humans) { if (!h.alive || !h.p.visible) continue; const d = Math.hypot(car.position.x - h.p.position.x, car.position.z - h.p.position.z);
          if (d < 2.1 && Math.abs(kmh) > 7) { accident(h, Math.abs(kmh)); break; }
          if (d < 4.2 && Math.abs(kmh) > 12 && nmCD <= 0) { nmCD = 25; nearMissPlayer(); break; } }
      } else {
        const px0 = player.position.x, pz0 = player.position.z;
        let iyy = iy; if (keys.KeyW || keys.ArrowUp) iyy = -1; if (keys.KeyS || keys.ArrowDown) iyy = 1; const m2 = Math.min(1, Math.hypot(ix, iyy));
        if (m2 > .08) { const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw); let vx = fx * -iyy + rx * ix, vz = fz * -iyy + rz * ix; const l = Math.hypot(vx, vz) || 1; vx /= l; vz /= l; const sp = (m2 > .85 ? 5.5 : 2.6 + m2 * 2) * dt;
          player.position.x += vx * sp; player.position.z += vz * sp; const ty = Math.atan2(vx, vz); player.rotation.y += Math.atan2(Math.sin(ty - player.rotation.y), Math.cos(ty - player.rotation.y)) * Math.min(1, dt * 12); walkAnim(model, dt, sp / dt); }
        else animeStill(model, dt);
        const hit = pushOut(player.position, .4); roomCollide(px0, pz0);
        if (hit && hit.g && (movers.some(n => n.g === hit.g && !n.held) || hit.g === pk)) hurt(35, '💥 المعدة خبطتك!', 'ماتمشيش جنب معدة شغالة ولا في النقط العميا. اتأكد إن السواق شايفك والفلاج مان مديك إشارة.');
        if (car.position.distanceTo(player.position) < 2.6) { const dx = player.position.x - car.position.x, dz = player.position.z - car.position.z, d = Math.hypot(dx, dz) || 1; player.position.x = car.position.x + dx / d * 2.6; player.position.z = car.position.z + dz / d * 2.6; }
        const pp = player.position;
        { const nz = NOISE.find(n => n.on() && Math.hypot(pp.x - n.x, pp.z - n.z) < n.r);
          if (!!nz !== pEar.visible) { pEar.visible = !!nz; S('click'); if (nz) say(earTold ? `🎧 لبست واقي الودن (${nz.t})` : `🎧 <b>لبست واقي الودن تلقائي:</b> الدوشة هنا عالية من ${nz.t} (أكتر من 85 ديسيبل). أي مكان فيه دوشة معدات عالية لازم واقي ودن.`, earTold ? 1800 : 5000); earTold = true; } }
        if (pp.x > TRENCH.x1 - (trenchSafe ? 1.4 : 0) && pp.x < TRENCH.x2 + (trenchSafe ? 3.6 : 0) && pp.z > TRENCH.z1 && pp.z < TRENCH.z2) { if (trenchSafe) { pp.x = pp.x < -99 ? TRENCH.x1 - 1.5 : TRENCH.x2 + 3.7; } else { hurtCD = 0; hurt(30, '🕳️ وقعت في حفرة الكابلات!', 'الحفرة كان لازم يبقى حواليها حواجز وشريط. وإنت كمان بُص قدامك وانت ماشي.'); pp.x = TRENCH.x1 - 1.4; } }
        if (Math.hypot(pp.x - rig.position.x, pp.z - rig.position.z) < 7 && permit) { warnEl.textContent = '⚠️ إنت جوه منطقة ماكينة البايلات!'; warnEl.classList.add('on'); if (Math.random() < dt * .7) hurt(25, '🔨 حاجة طارت من ماكينة البايلات!', 'منطقة الأقماع ممنوع الدخول فيها (Exclusion zone).'); } else warnEl.classList.remove('on');
        $('.w-kmh b').textContent = '🚶'; $('.w-zone').textContent = zn.n; $('.w-speed').classList.remove('over');
      }
      if (!greeted && ref.z < 262 && ref.z > 240 && Math.abs(ref.x) < 12) { greeted = true; VOICE.talk('أهلًا! اتفضل، وخلي بالك السرعة جوه 20.'); say('👮 الأمن: <b>أهلًا!</b> اتفضل، وخلي بالك السرعة جوه 20.', 3200); }
      // missions
      if (misDelay > 0) { misDelay -= dt; if (misDelay <= 0) startMission(); }
      const m = misDelay > 0 ? null : curMis();
      if (m && m.id === 'patrol' && found >= m.goal) completeMission(1, `✅ <b>جولة التفتيش خلصت</b> (${found} مخالفات). كمّل اصطاد الباقي وانت ماشي.`);
      if (drill && m && m.timed) { drill.left -= dt; if (m.id === 'drill') bellT = .3;
        if (drill.left <= 0) { drill = null; if (m.id === 'storm') stormAsk(0); else completeMission(0, '⏱️ الوقت خلص قبل ما توصل نقطة التجمع. في الطوارئ كل ثانية بتفرق.'); } }
      if (over) return;
      const slow = !inCar || Math.abs(speed) * 3.6 < 6;
      actFn = null; let label = '';
      if (m && m.at && misDelay <= 0) { const d = Math.hypot(ref.x - m.at.x, ref.z - m.at.z);
        if (d < m.r) { if (m.id === 'storm') { const l = drill ? drill.left : 0; drill = null; stormAsk(clamp(l / m.timed + .5, 0, 1)); } else if (m.auto) { const sc = m.id === 'arrive' ? (mine.length ? .5 : 1) : clamp(drill ? drill.left / m.timed + .5 : 1, 0, 1); const note = m.id === 'drill' ? '✅ وصلت نقطة التجمع. هنا بيتعمل <b>عدّ للأفراد (Head count)</b> ومحدش يرجع غير بإذن.' : '✅ وصلت الموقع. النجمة ⭐ هتوديك خطوة بخطوة.'; drill = null; completeMission(sc, note); }
          else if (slow) { if (m.foot && inCar) { if (hintCD <= 0) { hintCD = 5; say('🚶 <b>انزل من العربية</b> للمهمة دي.'); } } else { actFn = m.run; label = m.btn; } } } }
      if (!actFn && !inCar) for (const t of talkers) { if (Math.hypot(ref.x - t.p.position.x, ref.z - t.p.position.z) < t.r) { actFn = t.fn; label = '💬<span>اتكلم</span>'; break; } }
      let near = null, best = 1e9;
      if (!actFn && slow) for (const it of items) { if (it.done || it.hidden || !(permit || it.free)) continue; const p = posOf(it), d = Math.hypot(ref.x - p.x, ref.z - p.z); if (d < it.r + (inCar ? 3 : 0) && d < best) { best = d; near = it; } }
      if (actFn) qMark.visible = false;
      else if (near) { const p = posOf(near), it = near; qMark.position.set(p.x, near.y + (near.at.isObject3D ? 0 : 0) + Math.sin(T * 4) * .15, p.z); qMark.visible = true; actFn = () => inspect(it); label = near.kind === 'doc' ? '📑<span>الورق</span>' : '🔍<span>افحص</span>'; }
      else qMark.visible = false;
      if (label && actBtn.dataset.l !== label) { actBtn.innerHTML = label; actBtn.dataset.l = label; }
      actBtn.classList.toggle('on', !!actFn);
      const mm0 = misDelay > 0 ? null : curMis(), st = mm0 ? stepOf(mm0) : null, mm = st ? Object.assign({}, mm0, { at: st.at }) : mm0;
      if (st && st.k !== stepKey) { stepKey = st.k; if (st.why) say(`⭐ <b>${st.t}</b><br>${st.why}`, 6000); }
      if (mm && mm.at) { misMark.visible = true; misMark.position.set(mm.at.x, 6 + Math.sin(T * 3) * .3, mm.at.z); const dx = mm.at.x - ref.x, dz = mm.at.z - ref.z, d = Math.hypot(dx, dz); arrow.visible = d > 14; const ux = dx / d, uz = dz / d, ah = inCar ? 3.3 : .3, aw = inCar ? 1.6 : 3.6; if (arrow.userData.dt !== !inCar) { arrow.userData.dt = !inCar; arrow.children.forEach(c => c.material.depthTest = !inCar); } arrow.position.set(ref.x + ux * aw, ah + Math.sin(T * 4) * .12, ref.z + uz * aw); arrow.scale.setScalar(inCar ? 1.15 : .75); arrow.rotation.y = Math.atan2(dx, dz); }
      else { misMark.visible = false; arrow.visible = false; }
      if ((misT += dt) > .25) { misT = 0; $('.w-mis b').textContent = mm ? `🎯 ${st && st.t || mm.t}` : (curMis() ? '🎯 …' : '🎯 خلصت المهمات'); $('.w-mis small').textContent = !mm ? '' : mm.id === 'patrol' ? `${found}/${mm.goal} مخالفات${mm.at ? ` · ${Math.round(Math.hypot(ref.x - mm.at.x, ref.z - mm.at.z))} متر` : ''}` : mm.at ? `${Math.round(Math.hypot(ref.x - mm.at.x, ref.z - mm.at.z))} متر${drill && mm.timed ? ` · ⏱️ ${Math.ceil(drill.left)} ث` : ''}` : ''; }
      $('#w-time').textContent = new Date(performance.now() - t0).toISOString().substr(14, 5);
    }

    { const a = model.userData.arms[1]; if (phoneT > 0) { phoneT -= dt; a.rotation.x = .2; a.rotation.z = -2.76; a.scale.y = .5; phone.visible = true; } else if (phone.visible) { phone.visible = false; a.scale.y = 1; a.rotation.set(0, 0, 0); } }
    // camera
    if (acc) { camT.copy(acc.h.p.position); camT.y = 1; yaw += dt * .3; pitch += (.5 - pitch) * Math.min(1, dt); camDist = 13; }
    else if (inCar) { if (lookT <= 0) { const want = heading + Math.PI; yaw += Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw)) * Math.min(1, dt * 2.5); pitch += (.28 - pitch) * Math.min(1, dt * 2); } camDist = 10.5; camT.set(car.position.x, 2.2, car.position.z); }
    else if (inRoom) { camDist = 6.8; camT.set(player.position.x, 1.2, player.position.z); if (lookT <= 0) pitch += (1.05 - pitch) * Math.min(1, dt * 3); }
    else { camDist = 6.2; camT.set(player.position.x, 1.55, player.position.z); }
    const cd = camDist * Math.cos(pitch);
    camP.set(camT.x + Math.sin(yaw) * cd, camT.y + camDist * Math.sin(pitch), camT.z + Math.cos(yaw) * cd); if (camP.y < .5) camP.y = .5;
    camera.position.lerp(camP, Math.min(1, dt * 8)); camera.lookAt(camT);
    sun.position.set(camT.x + 40, 70, camT.z + 25); sun.target.position.copy(camT);
    if ((cullT += dt) > .4) { cullT = 0; const cx = camT.x, cz = camT.z; for (const o of cullList) { const p = o.position, inR = Math.abs(p.x - cx) < 330 && Math.abs(p.z - cz) < 330; if (!inR && o.visible) { o.visible = false; o.userData.culled = true; } else if (inR && o.userData.culled) { o.visible = true; o.userData.culled = false; } } }
    if ((mapT += dt) > .1) { mapT = 0; drawMap(refPos().x, refPos().z); }
    updSnd(dt);
    animeLOD(camera, dt);
    renderer.render(scene, camera);
  }

  // ---- the star ⭐ leads step by step: where to go now, and why (permit = TBT → 4 offices in order, patrol = nearest block with violations left)
  const shownObj = o => { for (; o; o = o.parent) if (!o.visible && !o.userData.culled) return false; return true; };
  const leftItems = () => items.filter(it => it.bad && !it.done && !it.hidden && (permit || it.free) && (!it.at.isObject3D || shownObj(it.at)));
  function nearestLeft() { let best = null, bd = 1e9; const r = refPos(); for (const it of leftItems()) { const p = posOf(it), d = Math.hypot(p.x - r.x, p.z - r.z); if (d < bd) { bd = d; best = p; } } return best; }
  const blockOf = p => BLOCKS.find(b => p.x >= b.x1 && p.x <= b.x2 && p.z >= b.z1 && p.z <= b.z2);
  const SIG_WHY = ['مقاول الباطن هو اللي بيطلب التصريح، فمهندس التنفيذ بتاعه يمضي الأول: يأكد الشغل والمكان والوقت.', 'مسؤول سلامة مقاول الباطن يراجع الـ TBT وتقييم المخاطر والمرفقات قبل ما يمضي.', 'مهندس تنفيذ المقاول الرئيسي يتأكد إن مفيش شغلانتين بيضاربوا في بعض (SIMOPS).', 'مسؤول سلامة المقاول الرئيسي هو آخر إمضاء: بيعتمد التصريح ويبقى ساري.'];
  const MIS_WHY = { equip: 'أي معدة جديدة لازم تتفحص وتاخد استيكر قبل ما تشتغل في الموقع.', nearmiss: 'البلاغ لازم يتشاف في مكانه بسرعة: نأمّن المكان ونعرف السبب.', heat: 'الإجهاد الحراري خطر على الحياة: لازم توصله بسرعة (بس بالسرعة المقررة).', drill: 'في الطوارئ كله يروح نقطة التجمع عشان العدّ (Head count).', spill: 'التسريب لازم يتوقف ويتحاصر قبل ما يكبر أو يولّع.', fire: 'الحريقة الصغيرة بتتطفي في أول دقيقة، بعدها بتكبر.', firstaid: 'الجرح اللي بينزف محتاج إسعاف أولي فورًا.', storm: 'في العاصفة الشغل يقف والكل يروح المظلة لحد ما تعدّي.', close: 'التصريح صالح للوردية بس، ولازم يتقفل آخر اليوم بعد ما تتأكد إن المكان آمن.', arrive: 'يومك بيبدأ من البوابة: أول حاجة TBT مع العمال وبعدين التصريح.' };
  let stepKey = '';
  function stepOf(m) {
    if (m.id === 'permit') { if (sig) { const k = sig.i; return { k: 'sig' + k, at: { x: OFFS[k].x, z: 238 }, t: `إمضاء ${k + 1}/4: ${OFFS[k].role}`, why: `ادخل مكتب <b>${OFFS[k].who}</b> واتكلم معاه 💬. ${SIG_WHY[k]}` }; }
      return { k: 'tbt', at: TBTP, t: 'روح تجمّع الـ TBT', why: 'العمال مستنيينك جنب المكاتب. <b>مفيش حد بيدخل البلوكات قبل الـ TBT والتصريح</b>: المحاضرة الأول عشان كل واحد يعرف مخاطر شغل النهارده.' }; }
    if (m.id === 'patrol' || (m.id === 'close' && leftItems().length)) { const best = nearestLeft();
      if (!best) return { k: 'patrol-', t: m.t };
      const b = blockOf(best), at = { x: best.x, z: best.z }, n = leftItems().length, pre = m.id === 'close' ? `قبل ما تقفل التصريح لسه فيه <b>${n} مخالفات</b>. ` : '';
      return { k: m.id + Math.round(best.x) + '_' + Math.round(best.z), at, t: m.id === 'close' ? `لسه ${n} مخالفات قبل قفل التصريح` : b ? `فتّش في بلوك ${b.n} (${b.t})` : 'فتّش المنطقة دي',
        why: pre + `النجمة واقفة على أقرب حاجة غلط${b ? ` في <b>بلوك ${b.n}</b>` : ''}: قرّب منها واضغط 🔍 افحص وشوف إيه المشكلة.` }; }
    return { k: m.id, at: m.at, t: m.t, why: MIS_WHY[m.id] };
  }
  // ---- nobody works in the blocks before the TBT + permit: the crew shows up there once the permit is signed
  const crew = []; for (const n of npcs) { const o = n.p || n.g; if (o && o.visible && o.position.z < 165 && o.position.z > -400) { o.visible = false; crew.push(o); } }
  function crewToWork() { if (!crew.length) return; crew.forEach(o => { o.visible = true; }); crew.length = 0; tbtCrowd.forEach(p => { p.visible = false; }); say('👷 <b>العمال خلصوا الـ TBT واتوزعوا على البلوكات</b>، والشغل بدأ.', 4200); }
  // ---- real recorded sounds (audio.js, snd/*.mp3) ----
  const SND = makeSound({ THREE, ac: o.audio || (() => null), v: '?v=39' });
  const VOICE = makeVoice(SND, '?v=39');
  SND.load(['vox', 'eng_start', 'door_open', 'door_close', 'horn', 'horn_truck', 'steps', 'steps_hard', 'pile', 'hammer']);
  const sAmb = SND.loop('site_amb', null, { vol: .22 }), sWind = SND.loop('wind', null, { vol: .3 }), sStorm = SND.loop('storm', null, { vol: .9, on: false }), sBell = SND.loop('bell', null, { vol: .35, on: false });
  const sIdle = SND.loop('eng_idle', car, { vol: .55, ref: 5, max: 90, on: false }), sDrive = SND.loop('eng_drive', car, { vol: 0, ref: 5, max: 90, on: false }), sTire = SND.loop('tires', car, { vol: 0, ref: 4, max: 70, on: false });
  const MV_SND = { [g1.uuid]: ['loader', .7, .9], [r1.uuid]: ['vibro', .9, 1], [wt.uuid]: ['loader', .55, 1.15], [g2.uuid]: ['loader', .75, 1] };
  const sMov = movers.map(n => { const k = MV_SND[n.g.uuid] || ['loader', .6, 1]; return [n, SND.loop(k[0], n.g, { vol: k[1], rate: k[2], ref: 6, max: 75, on: false })]; });
  const sRam = SND.loop('compactor', ram, { vol: .9, ref: 4, max: 60, on: false }), sEx = SND.loop('excavator', ex, { vol: .9, ref: 7, max: 90, on: false }), sCr = SND.loop('crane', cr, { vol: .6, ref: 7, max: 80, on: false, y: 3 });
  const sGen = gen ? SND.loop('generator', gen.g, { vol: .8, ref: 4, max: 55 }) : null, sGr = grind ? SND.loop('grinder', grind.w, { vol: .75, ref: 3, max: 50, on: false }) : null;
  const sSir = SND.loop('siren', amb, { vol: .9, ref: 10, max: 400, on: false, y: 2 });
  const bPos = { x: 0, y: 1.5, z: 0 }, sBack = SND.loop('backup', bPos, { vol: .6, ref: 5, max: 60, on: false });
  const sTraf = traffic.map(v => [v, SND.loop(v.half > 3 ? 'loader' : 'eng_drive', v.g, { vol: 0, ref: 5, max: 55, rate: v.half > 3 ? .8 : 1 })]);
  let sirenT = 0, bellT = 0, revT = 0, pileK = -1, stepK = -1, engOn = false, engDelay = 0; const carLast = car.position.clone();
  SND.loop('crowd_ar', { x: -22, y: 1.2, z: 1492 }, { vol: .55, ref: 4, max: 32 });
  const sTbt = SND.loop('crowd_ar', TBTP, { vol: .3, ref: 4, max: 26, y: 1.4 });
  const LIFE = makeLife({ THREE, scene, SND, VOICE, people: () => npcs.flatMap(n => n.p ? [n.p] : n.ps || (n.g ? [n.g] : [])), me: () => inCar ? null : player, busy: () => paused });
  function updSnd(dt) {
    LIFE.update(dt); sTbt.mute(permit);
    const fz = refPos().z, onSite = fz < 262;
    sAmb.mute(!onSite).set(inCar ? .1 : .22); sWind.set(inCar ? .12 : storm ? .1 : .3);
    const m = curMis(); sStorm.mute(!(storm && drill && m && m.id === 'storm'));
    sBell.mute(!((bellT -= dt) > 0));
    // car: idle + drive layers mixed by speed, tyres on the ground
    const cv = Math.hypot(car.position.x - carLast.x, car.position.z - carLast.z) / Math.max(dt, .001); carLast.copy(car.position);
    const run = inCar || !!call || cv > .5; if (run && !engOn) { engOn = true; engDelay = inCar ? 1.1 : 0; if (inCar) SND.play('eng_start', car, { vol: .9, offset: 0 }); } else if (!run) engOn = false;
    engDelay -= dt; const eon = engOn && engDelay <= 0, kmh = (inCar ? Math.abs(speed) : cv) * 3.6, k = Math.min(1, kmh / 85);
    sIdle.mute(!eon).set(.55 * (1 - k * .5), .85 + k * .95); sDrive.mute(!eon).set(Math.min(.85, k * 1.6), .78 + k * .55); sTire.mute(!eon || kmh < 3).set(Math.min(.7, kmh / 45), .8 + k * .5);
    // machines work only after the permit
    for (const [n, e] of sMov) e.mute(!permit).set(null, (n.held ? .8 : 1) * (MV_SND[n.g.uuid] || [0, 0, 1])[2]);
    sRam.mute(!permit); sEx.mute(!permit || exStop); sCr.mute(!permit || craneMode !== 'hang');
    if (sGr) sGr.mute(!(permit && sparks.length && sparks[0].s.visible));
    if (permit) { const pk2 = Math.floor(T * 2.2 / Math.PI); if (pk2 !== pileK) { if (pileK >= 0) SND.play('pile', rig, { offset: (pk2 % 8) * 1.291, dur: 1.2, ref: 7, max: 120 }); pileK = pk2; } }
    sSir.mute(!((sirenT -= dt) > 0)); sBack.mute(!((revT -= dt) > 0));
    for (const [v, e] of sTraf) e.set(Math.min(.7, .15 + v.sp / 14), (v.half > 3 ? .75 : .85) + Math.min(.7, v.sp / 25));
    // footsteps on the gait phase
    if (!inCar && model.userData.mv) { const sk = Math.floor(model.userData.ph / Math.PI); if (sk !== stepK) { if (stepK >= 0) SND.play(inRoom ? 'steps_hard' : 'steps', null, { offset: (sk % 8) * .35, dur: .33, vol: inRoom ? .55 : .45 }); stepK = sk; } } else stepK = -1;
    SND.duck(paused ? .3 : 1); SND.update(camera, dt);
  }
  function updRam(dt) { if (!permit) return; const p = ram.position;
    if (!nearFoot(ram, 3)) { p.x += ramN.dir * .45 * dt; if (p.x < -118) ramN.dir = 1; if (p.x > -98) ramN.dir = -1; }
    ram.rotation.y = ramN.dir > 0 ? Math.PI / 2 : -Math.PI / 2; p.y = Math.abs(Math.sin(T * 60)) * .025; ram.rotation.z = Math.sin(T * 47) * .015;
    ramN.solid.x = p.x; ramN.solid.z = p.z; ramOp.position.set(p.x - ramN.dir * 1.25, 0, p.z); ramOp.rotation.y = ram.rotation.y; walkAnim(ramOp, dt, .45);
    ramOp.userData.arms.forEach(a => { a.rotation.x = -.95; a.rotation.z = 0; }); ramOp.userData.elbows && ramOp.userData.elbows.forEach(e => { e.rotation.x = -.2; }); }
  hud(); brief(); raf = requestAnimationFrame(frame);

  function stop() {
    if (stopped) return; stopped = true;
    cancelAnimationFrame(raf); SND.stop(); LIFE.stop();
    stage.removeEventListener('pointerdown', pd); window.removeEventListener('pointermove', pm); window.removeEventListener('pointerup', pu); window.removeEventListener('pointercancel', pu);
    window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); window.removeEventListener('resize', resize);
    scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.map && o.material.map !== skyTex) o.material.map.dispose(); });
    Object.values(MC).forEach(m => m.dispose()); renderer.dispose(); renderer.forceContextLoss && renderer.forceContextLoss();
    root.remove(); document.body.classList.remove('in-world');
  }
  return {
    _dbg: { lec: () => { paused = true; lecture(resume); }, get paused() { return paused; }, hi: () => LIFE.say(tbtLead, "صباح الفل يا هندسة ☀️"), snd: () => SND.live(), heat: () => heatPickup(), get evac() { return evac ? evac.length : 0; }, ev: () => evac && evac.map(e => [Math.round(e.n.p.position.x), Math.round(e.n.p.position.z), !!e.n.walking, Math.round(e.x), Math.round(e.z)]), pair: () => { const v = npcs.filter(n => n.kind === 'pose' && n.p.visible && n.p.parent === scene && Math.abs(n.p.position.z) < 240); for (const a of v) for (const b of v) if (a !== b && a.p.position.distanceTo(b.p.position) < 5) return [a.p.position.x, a.p.position.z]; return null; }, amb: () => [amb.position.x, amb.position.z], near: (x, z, r) => npcs.filter(n => n.p && n.p.visible && Math.hypot(n.p.position.x - x, n.p.position.z - z) < r).length, hw: () => [heatW, heatB].map(g => [Math.round(g.position.x), Math.round(g.position.z), g.visible, npcOf(g).pose]),  car, items, tp: (x, z, h = Math.PI) => { car.position.set(x, 0, z); heading = h; speed = 0; if (!inCar) { inCar = true; player.visible = false; hud(); } }, held: () => movers.filter(n => n.held).length, hurtMe: () => { hurtCD = 0; hurt(200, '💥 المعدة خبطتك!', 'test'); }, get hp() { return hp; }, mv: () => movers.map(n => [Math.round(n.g.position.x), Math.round(n.g.position.z)]), permitOk: () => { permit = true; crewToWork(); }, setMission: i => { mi = i; misDelay = 0; if (i > 1) { permit = true; crewToWork(); } startMission(); }, get mi() { return mi; }, accidentAt: () => accident(humans.find(h => h.alive), 25), inspect: id => inspect(items.find(i => i.id === id)), foot: (x, z, y = 0) => { inCar = false; speed = 0; player.visible = true; player.position.set(x, 0, z); yaw = y; hud(); }, get carPos() { return car.position; }, get viol() { return VIOL; }, sigStart: () => { sig = { i: 0, sc: [1, 1, 1], mist: 0 }; const m = curMis(); m.at = OFF_MID; m.r = 0; }, get room() { return inRoom && inRoom.name; }, get sig() { return sig && sig.i; }, offs: () => OFFS.map(O => [O.p.position.x, O.p.position.z]), get call() { return !!call; }, fix: id => OB[id].fix(), get pos() { return [player.position.x, player.position.z]; }, xyz: id => { const g = { rp, r2, ex, pLoad }[id]; return [g.position.x.toFixed(1), g.position.z.toFixed(1), g.rotation.y.toFixed(2)]; } },
    stop, back() { if (panel.classList.contains('on')) { const b = $('#w-back') || $('#w-res'); if (b && !over) b.click(); return true; } pauseMenu(); return true; } };
}
