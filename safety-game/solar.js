// Safety Hero — 3D solar-plant site (desert). The player is the HSE officer: drives the pickup from the asphalt road
// (fog, 80 km/h) through the desert track (60) and the site perimeter (40) into the site (20), does the TBT + Permit
// to Work at the permit office, then patrols by car or on foot to catch violations and check equipment papers.
// Uses globals from art.js (none required). Exports startSolar({tone,sfx,buzz,onEnd,onExit}) -> {stop, back}.
import * as THREE from './lib/three.module.min.js';

const OK = 'سليم – مفيش مخالفة ✅';
const DOC_OK = 'سليمة ✅ – ادّيها استيكر Inspected وتشتغل';
const DOC_BAD = 'مخالفة ⛔ – توقف لحد ما ورقها يكمل';

export async function startSolar(o) {
  try { await document.fonts.load('800 40px Cairo'); } catch (e) {}
  const { tone = () => {}, sfx = {}, buzz = () => {}, onEnd = () => {}, onExit = () => {} } = o;
  const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const S = k => sfx[k] && sfx[k]();

  // ---------------- DOM ----------------
  const root = document.createElement('div');
  root.id = 'world';
  root.innerHTML = `
    <div class="w-stage"></div><div class="w-vig"></div><div class="w-fog"></div>
    <div class="w-hp"><b>🦺 مسؤول السلامة</b><div class="w-hpbar"><i></i></div></div>
    <div class="w-obj"><span id="w-count">⚠️ 0/0</span><span id="w-mine">🚫 0</span><span id="w-time">00:00</span></div>
    <canvas class="w-map" width="240" height="240"></canvas>
    <button class="w-pause" aria-label="pause">II</button>
    <div class="w-zone"></div>
    <div class="w-speed"><div class="w-lim"><b>80</b></div><div class="w-kmh"><b>0</b><small>km/h</small></div></div>
    <div class="w-warn"></div><div class="w-msg"></div>
    <div class="w-joy"><i></i></div>
    <button class="w-act">🔍<span>افحص</span></button>
    <button class="w-car">🚗<span>انزل</span></button>
    <button class="w-light">💡<span>النور</span></button>
    <div class="w-panel"></div>`;
  document.body.appendChild(root); document.body.classList.add('in-world');
  const $ = s => root.querySelector(s);
  const panel = $('.w-panel'), warnEl = $('.w-warn'), msgEl = $('.w-msg'), actBtn = $('.w-act'), carBtn = $('.w-car'), lightBtn = $('.w-light'), vig = $('.w-vig');

  // ---------------- three ----------------
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  $('.w-stage').appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, 1, .2, 1600);
  const cv = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const skyTex = cv(2, 256, (x) => { const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#1d6fd6'); g.addColorStop(.5, '#5fa8ee'); g.addColorStop(1, '#e3eef8'); x.fillStyle = g; x.fillRect(0, 0, 2, 256); });
  const FOG_COL = new THREE.Color(0xc9d6df), CLEAR_FOG = new THREE.Color(0xe6dccb);
  scene.background = skyTex;
  scene.fog = new THREE.Fog(0xe6dccb, 250, 1100);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb08a58, 1.2));
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.3);
  sun.castShadow = true; sun.shadow.mapSize.set(1536, 1536);
  Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 200 }); sun.shadow.bias = -.0006;
  scene.add(sun, sun.target);

  const MC = {};
  const mat = c => MC[c] || (MC[c] = new THREE.MeshLambertMaterial({ color: c }));
  const basic = c => MC['b' + c] || (MC['b' + c] = new THREE.MeshBasicMaterial({ color: c }));
  function mesh(geo, m, x, y, z, parent = scene, shadow = true) { const me = new THREE.Mesh(geo, typeof m === 'number' ? mat(m) : m); me.position.set(x, y, z); me.castShadow = shadow; me.receiveShadow = true; parent.add(me); return me; }
  const box = (w, h, d, c, x, y, z, p, s) => mesh(new THREE.BoxGeometry(w, h, d), c, x, y, z, p, s);
  const cyl = (r1, r2, h, c, x, y, z, p, seg = 14) => mesh(new THREE.CylinderGeometry(r1, r2, h, seg), c, x, y, z, p);
  const wheel = (r, w, x, y, z, p) => { const m = cyl(r, r, w, 0x1a1a1a, x, y, z, p, 16); m.rotation.z = Math.PI / 2; cyl(r * .5, r * .5, w + .02, 0x9ca3af, x, y, z, p, 10).rotation.z = Math.PI / 2; return m; };

  // ---------------- terrain ----------------
  const sandT = cv(256, 256, (x, w, h) => { x.fillStyle = '#d9b884'; x.fillRect(0, 0, w, h); for (let i = 0; i < 3000; i++) { const r = Math.random(); x.fillStyle = r < .33 ? 'rgba(140,100,55,.22)' : r < .66 ? 'rgba(255,240,210,.25)' : 'rgba(60,45,30,.25)'; x.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2); } for (let i = 0; i < 18; i++) { x.strokeStyle = 'rgba(170,130,80,.25)'; x.lineWidth = 2; x.beginPath(); const y0 = Math.random() * h; x.moveTo(0, y0); for (let k = 0; k <= w; k += 16) x.lineTo(k, y0 + Math.sin(k / 9) * 3); x.stroke(); } });
  sandT.wrapS = sandT.wrapT = THREE.RepeatWrapping; sandT.repeat.set(220, 220);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshLambertMaterial({ map: sandT }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const dune = (x, z, s, h) => { const m = mesh(new THREE.SphereGeometry(1, 18, 10), 0xd6b27b, x, 0, z, scene, false); m.scale.set(s, h, s * (.6 + Math.random() * .8)); m.rotation.y = Math.random() * 3; };
  for (let i = 0; i < 70; i++) { const a = Math.random() * Math.PI * 2, r = 260 + Math.random() * 700; const x = Math.cos(a) * r, z = 380 + Math.sin(a) * r * 1.2; if (Math.abs(x) < 70) continue; dune(x, z, 20 + Math.random() * 50, 3 + Math.random() * 9); }
  // clouds
  const cloudT = cv(128, 128, (x) => { for (let i = 0; i < 9; i++) { const g = x.createRadialGradient(64 + (Math.random() - .5) * 60, 70 + (Math.random() - .5) * 30, 0, 64, 64, 34 + Math.random() * 20); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.arc(64 + (Math.random() - .5) * 50, 66 + (Math.random() - .5) * 26, 40, 0, 7); x.fill(); } });
  const clouds = [];
  for (let i = 0; i < 26; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudT, fog: false, transparent: true, depthWrite: false })); const sc = 120 + Math.random() * 160; s.scale.set(sc, sc * .55, 1); s.position.set((Math.random() - .5) * 1600, 160 + Math.random() * 120, 400 + (Math.random() - .5) * 1600); scene.add(s); clouds.push(s); }

  // ---------------- roads ----------------
  const ROUTE_ASPH = [[0, 930], [0, 650]];
  const ROUTE_TRACK = [[0, 650], [22, 585], [-12, 505], [18, 425], [-4, 335], [0, 255], [0, 150]];
  const asphT = cv(64, 256, (x, w, h) => { x.fillStyle = '#4b5058'; x.fillRect(0, 0, w, h); for (let i = 0; i < 400; i++) { x.fillStyle = `rgba(255,255,255,${Math.random() * .08})`; x.fillRect(Math.random() * w, Math.random() * h, 1, 1); } x.fillStyle = '#f5f5f5'; x.fillRect(30, 0, 4, 120); x.fillStyle = '#e5e7eb'; x.fillRect(2, 0, 3, h); x.fillRect(w - 5, 0, 3, h); });
  asphT.wrapT = THREE.RepeatWrapping;
  const trackT = cv(64, 128, (x, w, h) => { x.fillStyle = '#c9a571'; x.fillRect(0, 0, w, h); for (let i = 0; i < 300; i++) { x.fillStyle = `rgba(90,60,30,${Math.random() * .25})`; x.fillRect(Math.random() * w, Math.random() * h, 2, 2); } x.fillStyle = 'rgba(120,85,45,.35)'; x.fillRect(12, 0, 8, h); x.fillRect(44, 0, 8, h); });
  trackT.wrapT = THREE.RepeatWrapping;
  function ribbon(pts, w, tex, y, repLen) {
    for (let i = 0; i < pts.length - 1; i++) {
      const [x1, z1] = pts[i], [x2, z2] = pts[i + 1], len = Math.hypot(x2 - x1, z2 - z1), t = tex.clone(); t.needsUpdate = true; t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, len / repLen);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, len + w * .6), new THREE.MeshLambertMaterial({ map: t }));
      m.rotation.x = -Math.PI / 2; m.rotation.z = Math.atan2(x2 - x1, z2 - z1) + Math.PI; m.position.set((x1 + x2) / 2, y, (z1 + z2) / 2); m.receiveShadow = true; scene.add(m);
    }
  }
  ribbon(ROUTE_ASPH, 10, asphT, .03, 24); ribbon(ROUTE_TRACK, 8, trackT, .025, 14);
  const siteRoadT = cv(64, 64, (x, w, h) => { x.fillStyle = '#e0c697'; x.fillRect(0, 0, w, h); for (let i = 0; i < 200; i++) { x.fillStyle = `rgba(120,90,50,${Math.random() * .2})`; x.fillRect(Math.random() * w, Math.random() * h, 2, 2); } });
  ribbon([[0, 150], [0, -150]], 9, siteRoadT, .028, 9); ribbon([[-130, 0], [130, 0]], 8, siteRoadT, .029, 9);

  // ---------------- signs ----------------
  function signT(lines, bg, fg, W = 512, H = 256) {
    return cv(W, H, (x) => { x.fillStyle = bg; x.fillRect(0, 0, W, H); x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 8; x.strokeRect(10, 10, W - 20, H - 20); x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
      lines.forEach((t, i) => { const fs = (i === 0 ? .36 : .22) * H / Math.max(1, lines.length * .75); x.font = `800 ${Math.min(fs, H * .5)}px Cairo, sans-serif`; x.fillText(t, W / 2, H * (i + 1) / (lines.length + 1)); }); });
  }
  function board(lines, bg, fg, x, z, ry, w, h, post = 1.4) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
    const sm = new THREE.MeshBasicMaterial({ map: signT(lines, bg, fg) });
    for (const sd of [1, -1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), sm); p.position.set(0, post + h / 2, .04 * sd); if (sd < 0) p.rotation.y = Math.PI; g.add(p); }
    box(w + .1, h + .1, .06, 0x475569, 0, post + h / 2, 0, g); box(.12, post + h, .12, 0x8b6b45, 0, (post + h) / 2, -.06, g);
    return g;
  }
  const limTex = n => cv(128, 128, (x) => { x.fillStyle = '#fff'; x.beginPath(); x.arc(64, 64, 60, 0, 7); x.fill(); x.lineWidth = 14; x.strokeStyle = '#dc2626'; x.beginPath(); x.arc(64, 64, 52, 0, 7); x.stroke(); x.fillStyle = '#111'; x.font = '900 52px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(n, 64, 68); });
  function speedSign(n, x, z, ry) { const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g); box(.1, 2.2, .1, 0x9ca3af, 0, 1.1, 0, g); const d = new THREE.Mesh(new THREE.CircleGeometry(.55, 24), new THREE.MeshBasicMaterial({ map: limTex(n) })); d.position.set(0, 2.5, .06); g.add(d); box(1.15, 1.15, .04, 0x9ca3af, 0, 2.5, 0, g, false); }
  speedSign(80, 6.5, 900, 0); speedSign(60, 6, 640, 0); speedSign(40, 6, 245, 0); speedSign(20, 6, 145, 0);
  board(['مدق الموقع', 'السرعة 60 كم/س'], '#1e40af', '#fff', -7, 640, 0, 3, 1.3);
  board(['حرم الموقع', 'السرعة القصوى 40'], '#facc15', '#111', -7, 245, 0, 3, 1.3);
  board(['مشروع محطة الطاقة الشمسية', 'السرعة داخل الموقع 20 كم/س'], '#15803d', '#fff', -9, 152, 0, 5, 1.6, 1.8);
  // camp at the start
  for (let i = 0; i < 4; i++) { box(6, 2.6, 2.4, 0xf1f5f9, -16, 1.3, 905 + i * 4); box(6.1, .2, 2.5, 0x2563eb, -16, 2.7, 905 + i * 4); }
  board(['الكامب'], '#334155', '#fff', -10, 920, 0, 2, .8);
  // site perimeter posts with tape
  const tapeM = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  function tapeLine(x1, z1, x2, z2, step = 6) { const len = Math.hypot(x2 - x1, z2 - z1), n = Math.max(1, Math.round(len / step)); for (let i = 0; i <= n; i++) { const t = i / n; box(.06, 1.1, .06, 0x111827, x1 + (x2 - x1) * t, .55, z1 + (z2 - z1) * t, scene, false); } const m = new THREE.Mesh(new THREE.BoxGeometry(len, .06, .02), tapeM); m.position.set((x1 + x2) / 2, 1, (z1 + z2) / 2); m.rotation.y = -Math.atan2(z2 - z1, x2 - x1); scene.add(m); }

  // ---------------- people ----------------
  function person({ shirt = 0x3b6ea8, pants = 0x2b3546, skin = 0xb57a52, helmet = 0xffc21a, vest = 0xd4f000, mask = false } = {}) {
    const g = new THREE.Group(), legs = [], arms = [];
    for (const s of [-1, 1]) { const p = new THREE.Group(); p.position.set(s * .12, .92, 0); g.add(p); box(.17, .86, .2, pants, 0, -.43, 0, p); box(.19, .12, .3, 0x3a2a1e, 0, -.87, .04, p); legs.push(p); }
    box(.46, .62, .26, shirt, 0, 1.24, 0, g);
    if (vest) { box(.48, .46, .28, vest, 0, 1.26, 0, g); box(.49, .05, .29, 0xe5e7eb, 0, 1.18, 0, g); box(.49, .05, .29, 0xe5e7eb, 0, 1.33, 0, g); }
    for (const s of [-1, 1]) { const p = new THREE.Group(); p.position.set(s * .31, 1.5, 0); g.add(p); box(.13, .58, .15, shirt, 0, -.29, 0, p); mesh(new THREE.SphereGeometry(.075, 8, 6), skin, 0, -.62, 0, p); arms.push(p); }
    box(.14, .12, .14, skin, 0, 1.6, 0, g);
    const head = new THREE.Group(); head.position.set(0, 1.78, 0); g.add(head);
    mesh(new THREE.SphereGeometry(.17, 14, 10), mask ? 0x475569 : skin, 0, 0, 0, head);
    box(.04, .045, .02, 0x1f2937, -.06, .02, .158, head, false); box(.04, .045, .02, 0x1f2937, .06, .02, .158, head, false);
    if (helmet != null) { mesh(new THREE.SphereGeometry(.19, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), helmet, 0, .04, 0, head); cyl(.24, .24, .03, helmet, 0, .05, .02, head, 16); }
    else mesh(new THREE.SphereGeometry(.176, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2.3), 0x1c140c, 0, .02, -.01, head);
    g.userData = { legs, arms, head, ph: Math.random() * 6 }; scene.add(g); return g;
  }
  function walkAnim(p, dt, spd) { const u = p.userData; u.ph += dt * spd * 3.4; const a = Math.sin(u.ph) * .62 * Math.min(1, spd / 1.6); u.legs[0].rotation.x = a; u.legs[1].rotation.x = -a; u.arms[0].rotation.x = -a * .8; u.arms[1].rotation.x = a * .8; }
  const poses = {
    idle: (p, t) => { p.userData.arms[0].rotation.x = Math.sin(t * 1.3 + p.userData.ph) * .06; },
    talk: (p, t) => { const u = p.userData; u.arms[1].rotation.x = -.8 + Math.sin(t * 3) * .4; u.arms[1].rotation.z = .2; },
    smoke: (p, t) => { const u = p.userData; u.arms[1].rotation.x = -2.3 + Math.max(0, Math.sin(t * .9)) * .9; u.arms[1].rotation.z = .35; },
    flags: (p, t) => { const u = p.userData; u.arms[0].rotation.z = -.4; u.arms[1].rotation.z = .4 + Math.max(0, Math.sin(t * 1.5)) * 1.2; },
    survey: (p) => { const u = p.userData; u.arms[0].rotation.x = u.arms[1].rotation.x = -.9; },
    pour: (p, t) => { const u = p.userData; u.arms[0].rotation.x = u.arms[1].rotation.x = -1.2 + Math.sin(t) * .1; },
    sit: (p) => { const u = p.userData; u.legs.forEach(l => l.rotation.x = -1.4); },
  };
  const npcs = [];
  const worker = (opts, x, y, z, ry, pose) => { const p = person(opts); p.position.set(x, y, z); p.rotation.y = ry; npcs.push({ p, pose, kind: 'pose' }); return p; };
  const walker = (opts, path, speed = 1.3) => { const p = person(opts); p.position.set(path[0][0], 0, path[0][1]); const n = { p, path, i: 1, dir: 1, speed, kind: 'walk' }; npcs.push(n); return n; };

  // ---------------- machines ----------------
  const CAT = 0xd9a520, CATD = 0x9a7414;
  const solids = []; // dynamic/static circles {x,z,r, g?}
  const addSolid = (x, z, r, g) => { const s = { x, z, r, g }; solids.push(s); return s; };
  function grader() { const g = new THREE.Group(); scene.add(g);
    box(.8, .7, 7.5, CAT, 0, 1.6, 1.2, g); box(2.4, 1.4, 2.4, CAT, 0, 1.4, -2.2, g); box(2, 1.7, 1.8, CATD, 0, 3, -1.2, g); box(1.8, 1.1, .05, 0x7dd3fc, 0, 3.1, -.28, g, false);
    box(3.4, .7, .25, 0x6b7280, 0, .55, 1.2, g); wheel(.75, .5, -1.1, .75, 4.6, g); wheel(.75, .5, 1.1, .75, 4.6, g);
    for (const z of [-1.6, -3]) { wheel(.75, .5, -1.2, .75, z, g); wheel(.75, .5, 1.2, .75, z, g); }
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(.13, 8, 6), basic(0xff8a00)); lamp.position.set(0, 4, -1.2); g.add(lamp); g.userData.lamp = lamp; return g; }
  function loader() { const g = new THREE.Group(); scene.add(g);
    box(2.4, 1.4, 4.2, CAT, 0, 1.6, -.4, g); box(1.9, 1.8, 1.8, CATD, 0, 3.1, -.6, g); box(1.6, 1.1, .05, 0x7dd3fc, 0, 3.2, .32, g, false); box(2.2, 1.2, 1.4, CAT, 0, 1.6, -2.6, g);
    for (const x of [-.8, .8]) box(.25, .25, 2.4, CATD, x, 1.6, 2, g); box(3, 1.2, 1.2, 0x6b7280, 0, 1, 3.3, g);
    for (const z of [1.2, -2]) { wheel(.95, .6, -1.35, .95, z, g); wheel(.95, .6, 1.35, .95, z, g); }
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(.13, 8, 6), basic(0xff8a00)); lamp.position.set(0, 4.1, -.6); g.add(lamp); g.userData.lamp = lamp; return g; }
  function roller() { const g = new THREE.Group(); scene.add(g);
    const d = cyl(1, 1, 2.2, 0x9ca3af, 0, 1, 2, g, 20); d.rotation.z = Math.PI / 2; box(2.4, .4, .6, CAT, 0, 2.1, 2, g);
    box(2, 1.4, 2.8, CAT, 0, 1.5, -1.2, g); box(1.7, 1.5, 1.5, CATD, 0, 2.9, -1, g); box(1.4, 1, .05, 0x7dd3fc, 0, 3, -.24, g, false);
    wheel(.85, .7, -1, .85, -1.9, g); wheel(.85, .7, 1, .85, -1.9, g); return g; }
  function dozer() { const g = new THREE.Group(); scene.add(g);
    for (const x of [-1.25, 1.25]) box(.8, 1, 4, 0x1f2937, x, .5, 0, g); box(2.2, 1.3, 3.6, CAT, 0, 1.6, -.2, g); box(1.8, 1.6, 1.6, CATD, 0, 3, -.8, g); box(1.5, 1, .05, 0x7dd3fc, 0, 3.1, .02, g, false);
    box(3.6, 1.4, .3, 0x6b7280, 0, .9, 2.4, g); return g; }
  function excavator() { const g = new THREE.Group(); scene.add(g);
    for (const x of [-1.2, 1.2]) box(.9, .8, 3.6, 0x1f2937, x, .4, 0, g);
    const up = new THREE.Group(); up.position.y = .9; g.add(up);
    box(2.6, 1.2, 2.8, CAT, 0, .6, -.3, up); box(1.2, 1.4, 1.2, CATD, -.6, 1.6, .5, up); box(2.4, .9, .8, 0x78350f, 0, .5, -1.7, up);
    const boom = new THREE.Group(); boom.position.set(.6, 1.1, 1); boom.rotation.x = -.5; up.add(boom); box(.45, .45, 3.8, CAT, 0, 0, 1.9, boom);
    const st = new THREE.Group(); st.position.set(0, 0, 3.8); st.rotation.x = 1.7; boom.add(st); box(.35, .35, 2.4, CAT, 0, 0, 1.2, st); box(.9, .6, .7, 0x374151, 0, -.1, 2.5, st);
    g.userData.up = up; return g; }
  function pileRig() { const g = new THREE.Group(); scene.add(g);
    for (const x of [-1, 1]) box(.7, .7, 3, 0x1f2937, x, .35, 0, g); box(2, 1, 2.4, 0xea580c, 0, 1.2, -.3, g); box(1.2, 1.2, 1, 0x9a3412, -.4, 2.2, -.6, g);
    box(.35, 7, .35, 0x374151, 0, 4.2, 1.1, g); const ham = box(.6, 1, .6, 0x111827, 0, 6, 1.4, g); g.userData.ham = ham; return g; }
  function pickup(color = 0xf1f5f9) { const g = new THREE.Group(); scene.add(g);
    box(1.9, .55, 5.2, color, 0, .85, 0, g); box(1.8, .85, 2.3, color, 0, 1.55, .5, g);
    box(1.7, .6, .05, 0x1e293b, 0, 1.65, 1.66, g, false); for (const x of [-.91, .91]) box(.04, .55, 2, 0x1e293b, x, 1.62, .5, g, false); box(1.7, .55, .05, 0x1e293b, 0, 1.6, -.66, g, false);
    box(1.9, .45, .08, color, 0, 1.3, -2.56, g); for (const x of [-.92, .92]) box(.08, .45, 1.9, color, x, 1.3, -1.6, g);
    box(1.94, .25, .2, 0x9ca3af, 0, .7, 2.62, g); box(1.94, .25, .2, 0x9ca3af, 0, .7, -2.62, g);
    for (const z of [1.65, -1.6]) { wheel(.45, .35, -.95, .45, z, g); wheel(.45, .35, .95, .45, z, g); }
    const hl = []; for (const x of [-.65, .65]) { const l = box(.35, .16, .05, 0xfef9c3, x, 1.05, 2.61, g, false); hl.push(l); }
    for (const x of [-.75, .75]) box(.2, .3, .05, 0xb91c1c, x, 1.15, -2.62, g, false);
    g.userData.hl = hl; return g; }
  function fuelTruck() { const g = new THREE.Group(); scene.add(g);
    box(2.3, .5, 7, 0x374151, 0, .9, 0, g); box(2.3, 1.7, 1.8, 0xf8fafc, 0, 2, 2.6, g); const t = cyl(1.1, 1.1, 4.6, 0xe5e7eb, 0, 2.3, -.9, g, 18); t.rotation.x = Math.PI / 2;
    box(2.3, .4, .05, 0xdc2626, 0, 2.3, -3.22, g, false);
    for (const z of [2.5, -1.4, -2.6]) { wheel(.55, .4, -1.15, .55, z, g); wheel(.55, .4, 1.15, .55, z, g); } return g; }

  // ---------------- the site ----------------
  tapeLine(-140, 150, -6, 150); tapeLine(6, 150, 140, 150); tapeLine(-140, 150, -140, -160); tapeLine(140, 150, 140, -160); tapeLine(-140, -160, 140, -160, 10);
  // spoil heaps (like the photos)
  for (let i = 0; i < 22; i++) { const x = -130 + Math.random() * 260, z = -150 + Math.random() * 40; const c = mesh(new THREE.ConeGeometry(3 + Math.random() * 3, 2 + Math.random() * 2.5, 10), 0xcfa86e, x, 1.2, z, scene, true); c.scale.y = .8; }
  for (let i = 0; i < 10; i++) { const c = mesh(new THREE.ConeGeometry(4, 2.6, 10), 0xc99f63, 125, 1.3, 120 - i * 26); }
  // permit office + HSE caravan + TBT group
  for (let i = 0; i < 2; i++) { box(6, 2.6, 2.4, i ? 0xf1f5f9 : 0xfef3c7, -36, 1.3, 130 - i * 3.4); box(6.1, .15, 2.5, 0x2563eb, -36, 2.7, 130 - i * 3.4); addSolid(-36, 130 - i * 3.4, 3.1); }
  board(['مكتب التصاريح', 'Permit to Work'], '#1e40af', '#fff', -30, 132.5, -Math.PI / 2, 2.4, 1);
  const tbtLead = worker({ shirt: 0x7f1d1d, vest: 0xdc2626, helmet: 0x16a34a }, -18, 0, 124, Math.PI, 'talk');
  for (let i = 0; i < 7; i++) { const a = -1 + i * .33; worker({ shirt: [0x334155, 0x1e3a8a, 0x3f3f46, 0x0f766e][i % 4], vest: i % 2 ? 0xff7a00 : 0xd4f000, helmet: [0x1d4ed8, 0xf8fafc, 0xffc21a][i % 3], mask: i === 1 }, -18 + Math.sin(a) * 6, 0, 124 - Math.cos(a) * 6 + 0, a + Math.PI * 0, 'idle').rotation.y = Math.atan2(-18 - (-18 + Math.sin(a) * 6), 124 - (124 - Math.cos(a) * 6)); }
  // parking area (safe): fenced with tape + sign + parked machines
  tapeLine(28, 108, 72, 108, 5); tapeLine(72, 108, 72, 130, 5); tapeLine(28, 130, 72, 130, 5); tapeLine(28, 108, 28, 122, 5);
  board(['منطقة باركينج', 'PARKING AREA'], '#1e3a8a', '#fff', 26, 125, Math.PI / 2, 2.4, 1.1);
  const pDozer = dozer(); pDozer.position.set(36, 0, 119); addSolid(36, 119, 2.6);
  const pLoad = loader(); pLoad.position.set(48, 0, 119); addSolid(48, 119, 2.8);
  const pGrad = grader(); pGrad.position.set(62, 0, 119); addSolid(62, 119, 3.2);
  // stickers on parked dozer (the safe docs one)
  const stickerT = cv(128, 96, (x) => { x.fillStyle = '#facc15'; x.fillRect(0, 0, 128, 96); x.fillStyle = '#111'; x.font = '900 26px sans-serif'; x.textAlign = 'center'; x.fillText('INSPECTED', 64, 44); x.font = '800 22px Cairo, sans-serif'; x.fillText('مفحوص', 64, 76); });
  const sticker = (g, x, y, z, ry = 0) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(.5, .38), new THREE.MeshBasicMaterial({ map: stickerT })); p.position.set(x, y, z); p.rotation.y = ry; g.add(p); };
  sticker(pDozer, 0, 3.1, .04); sticker(pLoad, 0, 3.3, .34); sticker(pGrad, 0, 3.2, -.26);
  // rest shelter + segregated bins (safe) + litter (violation) + toilet caravan
  box(9, .12, 4, 0xf1f5f9, -48, 3, 92); for (const [x, z] of [[-52.4, 90.2], [-43.6, 90.2], [-52.4, 93.8], [-43.6, 93.8]]) box(.15, 3, .15, 0x475569, x, 1.5, z);
  box(9, 1.3, .08, 0xe5e7eb, -48, 2.2, 93.95); box(7, .1, 1, 0x8b5a2b, -48, .8, 92); box(7, .45, .35, 0x8b5a2b, -48, .45, 93.2);
  [0x16a34a, 0xfacc15, 0xdc2626, 0x2563eb].forEach((c, i) => { box(.6, 1, .6, 0x4b5563, -50.4 + i * .75, .5, 89.4); box(.62, .12, .62, c, -50.4 + i * .75, 1.05, 89.4); });
  addSolid(-48, 92, 4);
  const bottle = cyl(.08, .08, .3, 0xbfdbfe, -44.5, .08, 87.4); bottle.rotation.z = Math.PI / 2; const bottle2 = cyl(.08, .08, .3, 0xbfdbfe, -45.4, .08, 86.8); bottle2.rotation.z = 1.2; box(.3, .02, .4, 0xf8fafc, -44, .02, 86.4);
  box(2, 3, 2.2, 0xf1f5f9, -62, 1.5, 92); box(2.1, .2, 2.3, 0x2563eb, -62, 3, 92); cyl(.7, .7, 1.1, 0xf8fafc, -62, 3.6, 92); addSolid(-62, 92, 1.6);
  worker({ shirt: 0xb91c1c, vest: 0xd4f000 }, -47, .1, 92.6, Math.PI, 'sit');
  // grading crew WITHOUT flagman (violation) — moving grader
  const g1 = grader(); const g1N = { g: g1, x: 22, z: 70, a: 70, b: -20, axis: 'z', sp: 2.2, dir: -1, solid: addSolid(22, 70, 3.4, g1) };
  // grading crew WITH flagman (safe)
  const g2 = loader(); const g2N = { g: g2, x: -62, z: 35, a: 35, b: -25, axis: 'z', sp: 1.8, dir: -1, solid: addSolid(-62, 35, 3, g2) };
  const flagman = worker({ shirt: 0x3f3f46, vest: 0xd4f000, helmet: 0xffc21a, mask: true }, -55, 0, 5, -Math.PI / 2, 'flags');
  const fR = box(.4, .3, .02, 0xdc2626, 0, -.7, .15, flagman.userData.arms[1], false); const fG = box(.4, .3, .02, 0x16a34a, 0, -.7, .15, flagman.userData.arms[0], false);
  // rollers compacting (life)
  const r1 = roller(); const r1N = { g: r1, x: 60, z: 60, a: 60, b: -10, axis: 'z', sp: 1.5, dir: -1, solid: addSolid(60, 60, 2.8, r1) };
  // randomly parked loader (violation)
  const rp = loader(); rp.position.set(14, 0, 32); rp.rotation.y = .8; addSolid(14, 32, 3);
  // solar piles field + pile driving rig with worker too close (violation)
  const pileGeo = new THREE.BoxGeometry(.18, 2.2, .18), piles = new THREE.InstancedMesh(pileGeo, mat(0x9ca3af), 360); let pi = 0; const m4 = new THREE.Matrix4();
  for (let r = 0; r < 12; r++) for (let c = 0; c < 30; c++) { if (pi >= 360) break; const x = 72 + r * 4.2, z = -36 - c * 3.2; if (r === 3 && c >= 10 && c <= 13) continue; m4.makeTranslation(x, 1.1, z); piles.setMatrixAt(pi++, m4); }
  piles.count = pi; piles.castShadow = true; scene.add(piles);
  board(['منطقة البايلات', 'Solar Piles'], '#0369a1', '#fff', 68, -30, Math.PI / 2, 2.4, 1);
  const rig = pileRig(); rig.position.set(84.6, 0, -74); rig.rotation.y = Math.PI; addSolid(84.6, -74, 2.2);
  worker({ shirt: 0x7c2d12, vest: 0xff7a00 }, 84.6, 0, -76.8, 0, 'idle');
  // refueling from jerrycans with hose + leak (violation)
  const gf = grader(); gf.position.set(-82, 0, -40); gf.rotation.y = .3; addSolid(-82, -40, 3.4);
  for (const [x, z] of [[-79.2, -38], [-78.6, -38.6], [-79.5, -39.3]]) { box(.35, .5, .22, 0xb91c1c, x, .25, z); }
  const hose = cyl(.03, .03, 1.8, 0x111827, -79.9, .9, -38.8, scene, 6); hose.rotation.z = 1.1;
  const leak = new THREE.Mesh(new THREE.CircleGeometry(1.4, 24), new THREE.MeshPhongMaterial({ color: 0x1b140c, shininess: 100, transparent: true, opacity: .85 })); leak.rotation.x = -Math.PI / 2; leak.position.set(-79, .03, -38.4); scene.add(leak);
  worker({ shirt: 0x44403c, vest: 0xd4f000 }, -78, 0, -37.2, -2.2, 'pour');
  // proper refuelling with a fuel truck (safe)
  const ft = fuelTruck(); ft.position.set(-88, 0, -102); ft.rotation.y = Math.PI / 2; addSolid(-88, -102, 4);
  const lf = loader(); lf.position.set(-78, 0, -106); lf.rotation.y = -Math.PI / 2; addSolid(-78, -106, 3);
  box(1.6, .1, 1.2, 0x1f2937, -82.4, .05, -104); cyl(.14, .14, .6, 0xdc2626, -84, .3, -106); board(['منطقة تموين', 'ممنوع التدخين'], '#dc2626', '#fff', -90, -96, 0, 2.4, 1);
  worker({ shirt: 0x1e3a8a, vest: 0xd4f000 }, -82.4, 0, -103.2, Math.PI / 2, 'pour');
  // smoker next to a stationary dozer (violation)
  const sd = dozer(); sd.position.set(22, 0, -88); sd.rotation.y = -.5; addSolid(22, -88, 2.6);
  const smoker = worker({ shirt: 0x9a3412, vest: 0xff7a00 }, 18.6, 0, -86, 1.4, 'smoke');
  const glow = new THREE.Mesh(new THREE.SphereGeometry(.03, 6, 4), basic(0xff5500)); smoker.userData.arms[1].add(glow); glow.position.set(.02, -.66, .1);
  const puffs = []; for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(.06, 6, 4), new THREE.MeshBasicMaterial({ color: 0xe5e7eb, transparent: true, opacity: .5 })); scene.add(s); puffs.push({ s, t: i / 3 }); }
  // excavator with NO sticker / checklist (docs violation)
  const ex = excavator(); ex.position.set(42, 0, -116); addSolid(42, -116, 2.6);
  // roller whose operator licence expired (docs violation)
  const r2 = roller(); r2.position.set(-34, 0, -62); r2.rotation.y = 1.2; addSolid(-34, -62, 2.6); sticker(r2, 0, 2.9, -.24);
  worker({ shirt: 0x334155, vest: 0xd4f000 }, -31.5, 0, -60.5, 2.4, 'idle');
  // open cable trench without barricade (violation)
  { const t = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 60), mat(0x24170c)); t.rotation.x = -Math.PI / 2; t.position.set(-104, .035, 18); scene.add(t); const mnd = box(1.4, .8, 60, 0xb48a52, -102.3, .4, 18); }
  const TRENCH = { x1: -104.8, x2: -103.2, z1: -12, z2: 48 };
  // surveyors with GPS (safe)
  for (const [x, z] of [[100, 44], [104, 40]]) { const s = worker({ shirt: 0x334155, vest: 0xff7a00, helmet: 0x1d4ed8, mask: x === 104 }, x, 0, z, -2.4, 'survey'); cyl(.02, .02, 2, 0x111827, x + .25, 1, z + .25, scene, 6); cyl(.12, .12, .1, 0xf8fafc, x + .25, 2.05, z + .25); }
  box(.7, .5, .4, 0x111827, 102, .25, 46); { const tp = new THREE.Group(); tp.position.set(102.5, 0, 47.5); scene.add(tp); for (let i = 0; i < 3; i++) { const l = box(.04, 1.6, .04, 0xd97706, Math.cos(i * 2.1) * .3, .78, Math.sin(i * 2.1) * .3, tp); l.rotation.z = Math.cos(i * 2.1) * .2; l.rotation.x = -Math.sin(i * 2.1) * .2; } }
  // worker walking without helmet (violation)
  const noHelmet = walker({ shirt: 0x7c3aed, vest: 0xd4f000, helmet: null }, [[-28, 42], [-28, 84]], 1.2);
  // pickup with workers riding in the bed (violation) — loops on the main road
  const pk = pickup(0xe5e7eb); const pkN = { g: pk, path: [[3.5, 140], [3.5, -145], [-3.5, -145], [-3.5, 140]], i: 1, sp: 6.5, solid: addSolid(3.5, 140, 2.8, pk) };
  pk.position.set(3.5, 0, 140);
  for (const [x, z] of [[-.45, -1.4], [.45, -2]]) { const r = person({ shirt: 0x6b7280, vest: 0xd4f000, helmet: 0xf8fafc }); scene.remove(r); r.position.set(x, .9, z); pk.add(r); }
  // a couple of random walkers with full PPE for life
  walker({ shirt: 0x0f766e, vest: 0xd4f000 }, [[-10, 110], [-10, 40]], 1.3); walker({ shirt: 0x1e3a8a, vest: 0xff7a00 }, [[40, -20], [70, -20]], 1.2);

  // ---------------- player car + player ----------------
  const car = pickup(0xf8fafc); car.position.set(0, 0, 925); car.rotation.y = Math.PI;
  const beacon = new THREE.Mesh(new THREE.BoxGeometry(.9, .14, .2), basic(0xff8a00)); beacon.position.set(0, 2.05, .5); car.add(beacon);
  const flagPole = cyl(.02, .02, 1.6, 0x111827, .85, 2.2, -2.4, car, 6); const flg = box(.4, .28, .02, 0xdc2626, .85, 2.9, -2.2, car, false);
  const beamT = cv(64, 256, (x) => { const g = x.createLinearGradient(0, 256, 0, 0); g.addColorStop(0, 'rgba(255,250,210,.85)'); g.addColorStop(1, 'rgba(255,250,210,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(26, 256); x.lineTo(38, 256); x.lineTo(64, 0); x.lineTo(0, 0); x.closePath(); x.fill(); });
  const beamM = new THREE.MeshBasicMaterial({ map: beamT, transparent: true, depthWrite: false, fog: false });
  const beams = []; { const b = new THREE.Mesh(new THREE.PlaneGeometry(7, 18), beamM); b.rotation.x = -Math.PI / 2; b.position.set(0, .06, 11.6); b.visible = false; car.add(b); beams.push(b); }
  const player = new THREE.Group(); scene.add(player);
  const model = person({ shirt: 0x7f1d1d, vest: 0xdc2626, helmet: 0x16a34a }); scene.remove(model); player.add(model); player.visible = false;
  const carCol = 2.4;

  // ---------------- inspectables ----------------
  const V = (id, label, x, z, r, y, right, wrong, tip, pos) => ({ id, kind: 'v', bad: true, label, x, z, r, y, answer: right, opts: [right, wrong, OK], tip, pos });
  const G = (id, label, x, z, r, y, d1, d2, tip, pos) => ({ id, kind: 'v', bad: false, label, x, z, r, y, answer: OK, opts: [OK, d1, d2], tip, pos });
  const D = (id, label, x, z, r, y, bad, docs, tip) => ({ id, kind: 'doc', bad, label, x, z, r, y, answer: bad ? DOC_BAD : DOC_OK, opts: [DOC_OK, DOC_BAD], docs, tip, foot: true });
  const items = [
    V('riders', 'عربية بيك أب ماشية في الموقع', 0, 0, 9, 3.6, 'عمال راكبين في صندوق العربية وهي ماشية', 'العربية لونها أبيض', 'ممنوع ركوب الأفراد في صندوق العربية. الركوب في الكابينة بس وبحزام الأمان، وعدد الركاب على قد الكراسي.', () => pk.position),
    V('noflag', 'جريدر بيسوّي الطريق', 0, 0, 10, 5, 'معدة شغالة من غير فلاج مان (Banksman)', 'الجريدر بيمشي ببطء', 'أي معدة ثقيلة شغالة لازم معاها فلاج مان بالأعلام الحمرا والخضرا ينظم الحركة ويبعد الناس عن النقط العميا.', () => g1.position),
    G('flag', 'لودر شغال في التسوية', 0, 0, 10, 5, 'مفيش حد بينظم الحركة', 'الفلاج مان واقف غلط', 'ده شغل مظبوط: فيه فلاج مان لابس مهماته ومعاه علم أحمر وأخضر، وواقف في مكان السواق شايفه فيه.', () => g2.position),
    V('parked', 'لودر واقف لوحده', 14, 32, 8, 4.6, 'معدة مركونة عشوائي برّه منطقة الباركينج', 'اللودر محتاج غسيل', 'المعدات بعد الشغل تتركن في منطقة الباركينج المعلّمة بالشريط واللوحة، مش في نص الموقع أو على الطرق.'),
    G('parking', 'منطقة الباركينج', 50, 119, 13, 5, 'الشريط مقطوع', 'المعدات قريبة من بعض زيادة', 'الباركينج مظبوط: منطقة متحددة بالشريط، عليها لوحة، والمعدات مركونة جنب بعض في اتجاه واحد وعليها استيكر الفحص.'),
    V('jerry', 'تموين الجريدر', -80, -39, 7, 4.4, 'تموين بالجراكن وخرطوم وفيه تسريب على الأرض', 'السواق مش موجود', 'التموين من الجراكن بخرطوم بيعمل تسريب وتلوث وخطر حريقة. التموين يكون بعربية تموين، على صينية تنقيط (Drip tray)، وجنبها طفاية، والموتور مطفي.'),
    G('fueltruck', 'منطقة التموين', -84, -104, 9, 4.8, 'مفيش صينية تنقيط', 'مفيش طفاية', 'ده تموين صح: عربية تموين، صينية تنقيط تحت نقطة التموين، طفاية جنبها، ولوحة ممنوع التدخين.'),
    V('smoke', 'عامل جنب البلدوزر', 18.6, -86, 6, 2.6, 'بيدخّن في الموقع جنب المعدات', 'واقف من غير شغل', 'التدخين ممنوع جوه الموقع غير في المكان المخصص بعيد عن الوقود والمعدات.'),
    V('pile', 'ماكينة دق البايلات', 84.6, -75.5, 8, 7.6, 'عامل واقف قريب جدًا من مطرقة الماكينة', 'الماكينة لونها برتقاني', 'لازم منطقة الماكينة تتقفل (Exclusion zone) والعامل يبعد عن المطرقة ومسار الدوران، والتوجيه يكون بالإشارات من مسافة آمنة.'),
    V('trench', 'حفر خط الكابلات', -104, 18, 9, 1.8, 'حفرة مفتوحة طويلة من غير حواجز ولا علامات', 'الحفرة مستقيمة', 'حفر الكابلات لازمه حواجز أو شريط تحذيري وعلامات، وإضاءة بالليل، ومعابر آمنة للعمال.'),
    V('litter', 'جنب مظلة الاستراحة', -44.8, 87, 5, 1.4, 'زبالة وأزايز مرمية على الأرض جنب الصناديق', 'الصناديق كتير', 'فرز المخلفات في الصناديق الملونة حسب نوعها، ومفيش أي حاجة تترمي على الأرض. ده جزء من البيئة (Environment) في HSE.'),
    G('shelter', 'مظلة الاستراحة', -48, 92, 7, 4, 'مفيش مية', 'الصناديق كلها لون واحد', 'المظلة مظبوطة: ضل ومية شرب وصناديق فرز ملونة (ورق – بلاستيك – عام – عضوي) ولوحات توعية.'),
    V('nohelmet', 'عامل ماشي في الموقع', 0, 0, 5, 2.6, 'ماشي في الموقع من غير خوذة', 'ماشي ببطء', 'الخوذة إلزامية في الموقع كله، حتى لو ماشي بس. وقّفه بأدب واشرحله.', () => noHelmet.p.position),
    G('survey', 'المساحين', 102, 42, 7, 3, 'مش لابسين سديري', 'واقفين في الشمس', 'شغل مظبوط: خوذة وسديري وسيفتي شوز، وغطا الوش من الشمس والتراب مسموح طالما المهمات كاملة.'),
    D('docDozer', 'بلدوزر في الباركينج', 36, 119, 6, 4.4, false, { sticker: 'Inspected · صالح لحد 30/12/2026', check: 'قائمة الفحص اليومي متقفلة ومتمضية كل يوم ✔', calib: 'سارية لحد 03/2027 ✔', lic: 'رخصة السواق: درجة أولى، سارية لحد 2028 ✔', id: 'البطاقة موجودة ✔' },
      'المعدة دي ورقها كامل: شهادة معايرة سارية، ورخصة السواق سارية، وقائمة الفحص اليومي متمضية. سلّم السواق ورقتين الفحص وحط استيكر Inspected.'),
    D('docExc', 'حفار عند البايلات', 42, -116, 7, 4.6, true, { sticker: '❌ مفيش استيكر فحص', check: '❌ مفيش قائمة فحص في الكابينة', calib: 'سارية ✔', lic: 'سارية ✔', id: 'موجودة ✔' },
      'أي معدة جوه الموقع من غير ورقة الفحص والاستيكر تبقى مخالفة. توقف لحد ما تتفحص وتاخد الاستيكر.'),
    D('docRoller', 'هراس الدمك', -34, -62, 7, 4, true, { sticker: 'Inspected ✔', check: 'متمضية ✔', calib: 'سارية ✔', lic: '❌ رخصة السواق منتهية من 01/10/2026', id: 'موجودة ✔' },
      'الاستيكر مش كفاية لوحده! رخصة السواق منتهية، يبقى مينفعش يسوق المعدة لحد ما يجدد أو يتغيّر بسواق رخصته سارية.'),
  ];
  const VIOL = items.filter(i => i.bad).length;
  const posOf = it => it.pos ? it.pos() : it;
  const spriteTex = (txt, bg) => cv(128, 128, (x) => { x.fillStyle = bg; x.beginPath(); x.arc(64, 64, 58, 0, 7); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 8; x.stroke(); x.fillStyle = '#fff'; x.font = '900 70px Cairo, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, 64, 70); });
  const qMark = new THREE.Sprite(new THREE.SpriteMaterial({ map: spriteTex('?', '#f59e0b'), depthTest: false })); qMark.scale.set(1.3, 1.3, 1); qMark.visible = false; qMark.renderOrder = 10; scene.add(qMark);
  const okTex = spriteTex('✓', '#16a34a'), noTex = spriteTex('✗', '#dc2626');
  const permitPos = { x: -30, z: 127 };

  // ---------------- state ----------------
  let paused = true, over = false, hp = 100, inCar = true, lights = false, permit = false, permitScore = 0, t0 = performance.now();
  let speed = 0, heading = Math.PI, yaw = 0, pitch = .32, camDist = 9, lookT = 0, hurtCD = 0, found = 0, near = null, nearPermit = false, lastMsg = 0;
  let overT = 0, overFlag = false, fogNoLightT = 0, fogFined = false;
  const mine = []; // the player's own violations
  const keys = {}, joy = { id: null, ox: 0, oy: 0, x: 0, y: 0 }, look = { id: null, x: 0, y: 0 };

  const zoneAt = z => z > 650 ? { n: 'طريق أسفلت', lim: 80 } : z > 250 ? { n: 'المدق', lim: 60 } : z > 150 ? { n: 'حرم الموقع', lim: 40 } : { n: 'داخل الموقع', lim: 20 };
  function hud() {
    $('.w-hpbar i').style.width = Math.max(0, hp) + '%'; $('.w-hpbar i').style.background = hp > 60 ? '#22c55e' : hp > 30 ? '#f59e0b' : '#ef4444';
    $('#w-count').textContent = `⚠️ ${found}/${VIOL}`; $('#w-mine').textContent = `🚫 ${mine.length}`;
    carBtn.querySelector('span').textContent = inCar ? 'انزل' : 'اركب'; lightBtn.classList.toggle('on', lights);
  }
  function say(m, ms = 3000) { msgEl.innerHTML = m; msgEl.classList.add('on'); lastMsg = performance.now() + ms; }
  function fine(t, tip) { mine.push({ t, tip }); S('bad'); buzz([60, 40, 60]); say(`<b>🚫 مخالفة عليك: ${t}</b><br>${tip}`, 4200); hud(); }
  function hurt(n, why, tip) { if (hurtCD > 0 || over) return; hp -= n; hurtCD = 1.6; hud(); vig.classList.remove('hit'); void vig.offsetWidth; vig.classList.add('hit'); S('bad'); buzz([80, 40, 80]); say(`<b>${why}</b><br>${tip}`, 4200); if (hp <= 0) { hp = 0; hud(); die(why, tip); } }

  // ---------------- panels ----------------
  const showPanel = h => { panel.innerHTML = `<div class="w-card">${h}</div>`; panel.classList.add('on'); };
  const hidePanel = () => { panel.classList.remove('on'); panel.innerHTML = ''; };
  const HOWTO = `<ul class="w-how"><li>🚗 <b>في العربية:</b> اسحب الجويستيك لفوق تمشي، لتحت فرامل، ويمين وشمال تلف.</li><li>🚶 <b>انزل</b> من العربية عشان تفحص ورق المعدات أو تمشي.</li><li>💡 شغّل <b>النور</b> في الشبورة.</li><li>🔍 قرّب من أي حاجة يظهر <b>؟</b> فوقها ← دوس <b>افحص</b> وقرّر.</li><li>⚠️ السرعات: أسفلت 80 · مدق 60 · حرم الموقع 40 · جوه الموقع 20.</li></ul>`;
  function brief() {
    showPanel(`<div class="w-badge">☀️</div><h3>موقع الطاقة الشمسية</h3>
      <p>إنت <b>مسؤول السلامة</b>. اطلع بالعربية من الكامب على الموقع: أسفلت ← مدق ← حرم الموقع ← جوه الموقع. التزم بالسرعة، اعمل <b>TBT والتصريح</b> في مكتب التصاريح، وبعدها لف الموقع واصطاد <b>${VIOL} مخالفات</b> وافحص ورق المعدات.</p>${HOWTO}
      <button class="btn big" id="w-go">يلا اطلع 🚗</button><button class="btn ghost w-sm" id="w-exit0">رجوع للقائمة</button>`);
    $('#w-go').onclick = () => { hidePanel(); paused = false; t0 = performance.now(); S('click'); say('🌫️ فيه <b>شبورة</b> الصبح! شغّل <b>النور 💡</b> وامشي بالراحة.', 4000); };
    $('#w-exit0').onclick = exit;
  }
  function permitFlow() {
    paused = true; let step = 0, sc = 0;
    const SIG = ['المهندس التنفيذي بتاع المقاول', 'سيفتي المقاول', 'المهندس التنفيذي بتاع الشركة الأم', 'سيفتي الشركة الأم'];
    const ATT = [['محضر الـ TBT متمضي من العمال', true], ['قوائم فحص المعدات (Checklists)', true], ['فاتورة السولار', false], ['كشف المرتبات', false]];
    const s1 = () => { const opts = shuffle(['العمل جنب المعدات الثقيلة والنقط العميا (Blind spots)', 'السلامة في المطبخ', 'العمل على السقالات العالية']);
      showPanel(`<div class="w-badge">👷</div><h3>1/3 · محاضرة TBT</h3><p>العمال متجمعين قبل الشغل. شغل النهارده <b>تسوية وتمهيد بالمعدات الثقيلة</b>. تختار أنهي موضوع للمحاضرة؟</p><div class="w-opts">${opts.map((x, i) => `<button class="opt" data-i="${i}">${x}</button>`).join('')}</div><div id="w-fb"></div>`);
      panel.querySelectorAll('.opt').forEach(b => b.onclick = () => { if (panel.querySelector('.opt.right')) return; const good = opts[+b.dataset.i].startsWith('العمل جنب'); if (good) sc++; panel.querySelectorAll('.opt').forEach(x => { if (opts[+x.dataset.i].startsWith('العمل جنب')) x.classList.add('right'); }); if (!good) b.classList.add('wrong'); S(good ? 'ok' : 'bad');
        $('#w-fb').innerHTML = `<div class="fb card ${good ? 'ok' : 'no'}"><p>الـ TBT لازم يكون عن مخاطر شغل النهارده نفسه. وبعدها العمال بيمضوا في كشف الحضور.</p><button class="btn" id="w-n">التالي</button></div>`; $('#w-n').onclick = s2; }); };
    const s2 = () => { const order = shuffle(SIG.map((x, i) => [x, i])); let next = 0, mistakes = 0;
      showPanel(`<div class="w-badge">📝</div><h3>2/3 · إمضاءات التصريح</h3><p>رتّب الإمضاءات على التصريح: دوس عليهم <b>بالترتيب الصح</b>.</p><div class="w-opts">${order.map(([x, i]) => `<button class="opt" data-i="${i}">${x}</button>`).join('')}</div><div id="w-fb"></div>`);
      panel.querySelectorAll('.opt').forEach(b => b.onclick = () => { if (b.classList.contains('right') || next >= 4) return; const i = +b.dataset.i;
        if (i === next) { b.classList.add('right'); b.insertAdjacentHTML('afterbegin', `<b>${next + 1}. </b>`); next++; S('ok'); if (next === 4) { if (!mistakes) sc++; else if (mistakes < 3) sc += .5; $('#w-fb').innerHTML = `<div class="fb card ${mistakes ? 'no' : 'ok'}"><p>الترتيب: تنفيذ المقاول ← سيفتي المقاول ← تنفيذ الشركة الأم ← سيفتي الشركة الأم. ${mistakes ? `(غلطت ${mistakes} مرة)` : '👏 مظبوط من أول مرة'}</p><button class="btn" id="w-n">التالي</button></div>`; $('#w-n').onclick = s3; } }
        else { mistakes++; b.classList.add('wrong'); setTimeout(() => b.classList.remove('wrong'), 500); S('bad'); } }); };
    const s3 = () => { const sel = new Set();
      showPanel(`<div class="w-badge">📎</div><h3>3/3 · مرفقات التصريح</h3><p>إيه اللي لازم يتربط مع التصريح؟ اختار وبعدين دوس تأكيد.</p><div class="w-opts">${ATT.map(([x], i) => `<button class="opt" data-i="${i}">${x}</button>`).join('')}</div><button class="btn big" id="w-ok">تأكيد ✔</button><div id="w-fb"></div>`);
      panel.querySelectorAll('.opt').forEach(b => b.onclick = () => { const i = +b.dataset.i; sel.has(i) ? sel.delete(i) : sel.add(i); b.classList.toggle('right', sel.has(i)); S('click'); });
      $('#w-ok').onclick = () => { const good = ATT.every(([, need], i) => need === sel.has(i)); if (good) sc++; S(good ? 'ok' : 'bad');
        permit = true; permitScore = sc / 3;
        $('#w-fb').innerHTML = `<div class="fb card ${good ? 'ok' : 'no'}"><p>${good ? '✔ مظبوط.' : '✖ مش مظبوط.'} التصريح بيترفق معاه محضر الـ TBT وقوائم فحص المعدات.</p><p>✅ <b>التصريح اتعتمد</b> والشغل بدأ في الموقع. لف بقى واصطاد المخالفات!</p><button class="btn" id="w-n">ابدأ الجولة 🚀</button></div>`;
        $('#w-ok').remove(); $('#w-n').onclick = () => { hidePanel(); paused = false; S('click'); }; }; };
    s1();
  }
  function inspect(it) {
    if (it.foot && inCar) { say('🚶 <b>انزل من العربية</b> عشان تفحص ورق المعدة.'); return; }
    paused = true; qMark.visible = false; actBtn.classList.remove('on');
    const opts = it.kind === 'doc' ? it.opts : shuffle(it.opts);
    const docs = it.docs ? `<div class="w-docs"><div class="w-stk ${it.docs.sticker.startsWith('❌') ? 'no' : ''}">${it.docs.sticker.startsWith('❌') ? it.docs.sticker : '🟨 INSPECTED · مفحوص'}</div>
      <ul><li>📋 <b>قائمة الفحص اليومي:</b> ${it.docs.check}</li><li>📄 <b>شهادة المعايرة:</b> ${it.docs.calib}</li><li>🪪 ${it.docs.lic}</li><li>🆔 <b>بطاقة السواق:</b> ${it.docs.id}</li></ul></div>` : '';
    showPanel(`<div class="w-badge">${it.kind === 'doc' ? '📑' : '🔍'}</div><h3>${it.label}</h3>${docs}<p>${it.kind === 'doc' ? 'راجعت الورق… تقرّر إيه؟' : 'بُص كويس… فيه مخالفة؟'}</p>
      <div class="w-opts">${opts.map((x, i) => `<button class="opt" data-i="${i}">${x}</button>`).join('')}</div><div id="w-fb"></div>`);
    panel.querySelectorAll('.opt').forEach(b => b.onclick = () => {
      if (it.done) return; const pick = opts[+b.dataset.i], good = pick === it.answer;
      it.done = true; it.correct = good; if (good && it.bad) found++;
      panel.querySelectorAll('.opt').forEach(x => { if (opts[+x.dataset.i] === it.answer) x.classList.add('right'); }); if (!good) b.classList.add('wrong');
      S(good ? 'ok' : 'bad'); buzz(good ? 20 : [40, 30, 40]);
      const badge = new THREE.Sprite(new THREE.SpriteMaterial({ map: good ? okTex : noTex, depthTest: false })); badge.scale.set(1, 1, 1); badge.renderOrder = 9;
      if (it.pos) { const g = it.id === 'riders' ? pk : it.id === 'noflag' ? g1 : it.id === 'flag' ? g2 : noHelmet.p; badge.position.set(0, it.y, 0); g.add(badge); } else { badge.position.set(it.x, it.y, it.z); scene.add(badge); }
      hud();
      $('#w-fb').innerHTML = `<div class="fb card ${good ? 'ok' : 'no'}"><b>${good ? (it.bad ? '✔ صح! مخالفة اترصدت 👏' : '✔ صح! ده سليم') : (it.bad ? '✖ لأ، دي مخالفة!' : '✖ لأ، ده كان سليم')}</b><p>${it.tip}</p><button class="btn" id="w-cont">كمّل الجولة</button></div>`;
      $('#w-cont').onclick = () => { hidePanel(); paused = false; S('click'); if (found === VIOL || items.every(i => i.done)) finishRound(false); else if (found && found % 3 === 0) say(`🔥 فاضل <b>${VIOL - found}</b> مخالفات`); };
    });
  }
  function pauseMenu() {
    if (over) return; paused = true;
    showPanel(`<div class="w-badge">⏸</div><h3>استراحة</h3><p>رصدت <b>${found}</b> من ${VIOL} مخالفات · مخالفاتك إنت: <b>${mine.length}</b> · صحتك ${Math.round(hp)}%</p>${HOWTO}
      <button class="btn big" id="w-res">كمّل ▶</button><div class="w-row"><button class="btn ghost" id="w-fin">إنهاء وعرض التقرير</button><button class="btn ghost" id="w-ex">خروج</button></div>`);
    $('#w-res').onclick = () => { hidePanel(); paused = false; S('click'); }; $('#w-fin').onclick = () => finishRound(false); $('#w-ex').onclick = exit;
  }
  function die(why, tip) { over = true; paused = true; showPanel(`<div class="w-badge">🚑</div><h3>اتصبت!</h3><p><b>${why}</b><br>${tip}</p><button class="btn big" id="w-rep">التقرير</button>`); $('#w-rep').onclick = () => finishRound(true); }
  function finishRound(dead) {
    over = true;
    const judged = items.filter(i => i.done && i.correct).length;
    let score = (judged / items.length) * .6 + permitScore * .2 + Math.max(0, 1 - mine.length * .25) * .1 + (hp / 100) * .1;
    if (dead) score *= .5;
    const learn = [{ ok: permitScore >= .99, t: `📝 TBT والتصريح (${Math.round(permitScore * 3)}/3)`, tip: permit ? 'الترتيب: تنفيذ المقاول ← سيفتي المقاول ← تنفيذ الشركة الأم ← سيفتي الشركة الأم، ومرفق TBT وقوائم فحص المعدات.' : 'ماعملتش التصريح! مفيش شغل يبدأ من غير TBT وتصريح عمل معتمد.' },
      ...mine.map(m => ({ ok: false, t: '🚫 عليك: ' + m.t, tip: m.tip })),
      ...items.map(i => ({ ok: !!(i.done && i.correct), t: (i.bad ? '⚠️ ' : '✅ ') + i.label + (i.done ? '' : ' (مافحصتهوش)'), tip: i.tip }))];
    stop(); onEnd(Math.min(1, score), learn);
  }
  function exit() { stop(); onExit(); }

  // ---------------- input ----------------
  const stage = $('.w-stage'), joyEl = $('.w-joy'), knob = $('.w-joy i'); stage.style.touchAction = 'none';
  const pd = e => { if (paused) return;
    if (e.clientX < innerWidth * .5 && joy.id === null) { joy.id = e.pointerId; joy.ox = e.clientX; joy.oy = e.clientY; joy.x = joy.y = 0; joyEl.style.left = (e.clientX - 60) + 'px'; joyEl.style.top = (e.clientY - 60) + 'px'; joyEl.classList.add('on'); knob.style.transform = ''; }
    else if (look.id === null) { look.id = e.pointerId; look.x = e.clientX; look.y = e.clientY; } };
  const pm = e => { if (e.pointerId === joy.id) { let dx = e.clientX - joy.ox, dy = e.clientY - joy.oy; const l = Math.hypot(dx, dy); if (l > 55) { dx *= 55 / l; dy *= 55 / l; } joy.x = dx / 55; joy.y = dy / 55; knob.style.transform = `translate(${dx}px,${dy}px)`; }
    else if (e.pointerId === look.id) { yaw -= (e.clientX - look.x) * .0065; pitch = Math.min(1.1, Math.max(.08, pitch + (e.clientY - look.y) * .004)); look.x = e.clientX; look.y = e.clientY; lookT = 2.5; } };
  const pu = e => { if (e.pointerId === joy.id) { joy.id = null; joy.x = joy.y = 0; joyEl.classList.remove('on'); } if (e.pointerId === look.id) look.id = null; };
  stage.addEventListener('pointerdown', pd); window.addEventListener('pointermove', pm); window.addEventListener('pointerup', pu); window.addEventListener('pointercancel', pu);
  const kd = e => { keys[e.code] = true; if (e.code === 'KeyL') toggleLights(); if (e.code === 'KeyF') carToggle(); }, ku = e => { keys[e.code] = false; };
  window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
  function toggleLights() { lights = !lights; beams.forEach(b => b.visible = lights); car.userData.hl.forEach(h => h.material = lights ? basic(0xffffee) : mat(0xfef9c3)); S('click'); hud(); }
  function carToggle() {
    if (paused) return;
    if (inCar) { if (Math.abs(speed) > 1.2) { say('🛑 وقّف العربية الأول عشان تنزل.'); return; } inCar = false; player.visible = true; const side = new THREE.Vector3(Math.cos(heading), 0, -Math.sin(heading)); player.position.copy(car.position).addScaledVector(side, 2); player.rotation.y = heading; yaw = heading + Math.PI; S('click'); }
    else { if (player.position.distanceTo(car.position) > 4.5) { say('🚗 قرّب من العربية عشان تركب.'); return; } inCar = true; player.visible = false; S('click'); }
    hud();
  }
  lightBtn.onclick = toggleLights; carBtn.onclick = carToggle;
  actBtn.onclick = () => { if (paused) return; if (nearPermit) permitFlow(); else if (near) inspect(near); };
  $('.w-pause').onclick = pauseMenu;
  function resize() { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
  window.addEventListener('resize', resize); resize();

  // ---------------- minimap ----------------
  const mapC = $('.w-map').getContext('2d');
  function drawMap(px, pz) {
    const c = mapC, R = 170, s = 120 / R, X = x => 120 + (x - px) * s, Z = z => 120 + (z - pz) * s;
    c.fillStyle = '#d9b884'; c.fillRect(0, 0, 240, 240);
    c.lineCap = 'round';
    const line = (pts, w, col) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); pts.forEach(([x, z], i) => i ? c.lineTo(X(x), Z(z)) : c.moveTo(X(x), Z(z))); c.stroke(); };
    line(ROUTE_ASPH, 10 * s + 2, '#4b5058'); line(ROUTE_TRACK, 8 * s + 2, '#a8875a'); line([[0, 150], [0, -150]], 7 * s + 2, '#eedcb3'); line([[-130, 0], [130, 0]], 6 * s + 2, '#eedcb3');
    c.strokeStyle = '#facc15'; c.lineWidth = 2; c.strokeRect(X(-140), Z(-160), 280 * s, 310 * s);
    c.fillStyle = '#9ca3af'; c.fillRect(X(72), Z(-130), 48 * s, 94 * s);
    c.fillStyle = 'rgba(30,64,175,.5)'; c.fillRect(X(28), Z(108), 44 * s, 22 * s);
    c.fillStyle = permit ? '#22c55e' : '#3b82f6'; c.beginPath(); c.arc(X(permitPos.x), Z(permitPos.z), 6, 0, 7); c.fill(); c.fillStyle = '#fff'; c.font = '900 10px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('P', X(permitPos.x), Z(permitPos.z) + 1);
    c.fillStyle = '#ef4444'; for (const n of [g1N, g2N, r1N, pkN]) { c.beginPath(); c.arc(X(n.g.position.x), Z(n.g.position.z), 3.2, 0, 7); c.fill(); }
    c.font = '900 12px sans-serif'; for (const it of items) if (it.done) { const p = posOf(it); c.fillStyle = it.correct ? '#16a34a' : '#dc2626'; c.beginPath(); c.arc(X(p.x), Z(p.z), 6, 0, 7); c.fill(); c.fillStyle = '#fff'; c.fillText(it.correct ? '✓' : '✗', X(p.x), Z(p.z) + 1); }
    if (!inCar) { c.fillStyle = '#fff'; c.fillRect(X(car.position.x) - 3, Z(car.position.z) - 4, 6, 8); }
    const rot = inCar ? heading : player.rotation.y;
    c.save(); c.translate(120, 120); c.rotate(-rot + Math.PI); c.fillStyle = '#facc15'; c.strokeStyle = '#111'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -9); c.lineTo(6, 7); c.lineTo(0, 3); c.lineTo(-6, 7); c.closePath(); c.fill(); c.stroke(); c.restore();
  }

  // ---------------- helpers ----------------
  function pushOut(p, r) { for (const s of solids) { const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz), m = s.r + r; if (d < m && d > 1e-4) { p.x = s.x + dx / d * m; p.z = s.z + dz / d * m; return s; } } return null; }
  function movePing(n, dt) { if (!permit) return; const key = n.axis; n[key] += n.dir * n.sp * dt; if (n[key] < Math.min(n.a, n.b)) { n[key] = Math.min(n.a, n.b); n.dir = 1; } if (n[key] > Math.max(n.a, n.b)) { n[key] = Math.max(n.a, n.b); n.dir = -1; } n.g.position.set(n.x, 0, n.z); n.g.rotation.y = n.dir > 0 ? 0 : Math.PI; n.solid.x = n.x; n.solid.z = n.z; if (n.g.userData.lamp) n.g.userData.lamp.visible = Math.sin(T * 9) > 0; }

  // ---------------- loop ----------------
  const camT = new THREE.Vector3(), camP = new THREE.Vector3(); let last = performance.now(), raf = 0, mapT = 0, T = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - last) / 1000); last = now; T += dt;
    if (lastMsg && now > lastMsg) { msgEl.classList.remove('on'); lastMsg = 0; }
    // world life
    for (const n of npcs) {
      if (n.kind === 'pose') { poses[n.pose](n.p, T); continue; }
      const [tx, tz] = n.path[n.i], p = n.p.position, dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
      if (d < .2) { if (n.i + n.dir >= n.path.length || n.i + n.dir < 0) n.dir *= -1; n.i += n.dir; }
      else { const s = Math.min(d, n.speed * dt); p.x += dx / d * s; p.z += dz / d * s; const ty = Math.atan2(dx, dz); n.p.rotation.y += Math.atan2(Math.sin(ty - n.p.rotation.y), Math.cos(ty - n.p.rotation.y)) * Math.min(1, dt * 8); walkAnim(n.p, dt, n.speed); }
    }
    movePing(g1N, dt); movePing(g2N, dt); movePing(r1N, dt);
    if (permit) { const fx = g2N.x + 7, fz = g2N.z; flagman.position.x += (fx - flagman.position.x) * dt; flagman.position.z += (fz - flagman.position.z) * dt * .8; flagman.rotation.y = -Math.PI / 2; }
    { const [tx, tz] = pkN.path[pkN.i], p = pk.position, dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
      if (d < .4) pkN.i = (pkN.i + 1) % pkN.path.length; else { const s = Math.min(d, pkN.sp * dt); p.x += dx / d * s; p.z += dz / d * s; const ty = Math.atan2(dx, dz); pk.rotation.y += Math.atan2(Math.sin(ty - pk.rotation.y), Math.cos(ty - pk.rotation.y)) * Math.min(1, dt * 3); }
      pkN.solid.x = p.x; pkN.solid.z = p.z; }
    if (permit) { rig.userData.ham.position.y = 4 + Math.abs(Math.sin(T * 2.2)) * 3.4; ex.userData.up.rotation.y = Math.sin(T * .4) * .9; }
    for (const e of puffs) { e.t = (e.t + dt * .4) % 1; e.s.position.set(18.75 + Math.sin(e.t * 6) * .05, 1.85 + e.t * .9, -85.9); e.s.scale.setScalar(.8 + e.t * 2.5); e.s.material.opacity = .5 * (1 - e.t); }
    glow.material.color.setHex(Math.sin(T * 5) > 0 ? 0xff5500 : 0xffaa33);
    beacon.visible = Math.sin(T * 8) > 0; flg.rotation.y = Math.sin(T * 6) * .3;
    for (const s of clouds) { s.position.x += dt * 1.5; if (s.position.x > 900) s.position.x = -900; }

    // fog by distance on the asphalt road
    const ref = inCar ? car.position : player.position;
    const fogK = Math.max(0, Math.min(1, (ref.z - 560) / 90)); // 1 = dense fog
    scene.fog.color.copy(CLEAR_FOG).lerp(FOG_COL, fogK); scene.fog.near = 250 - fogK * 245; scene.fog.far = 1100 - fogK * 1050;
    scene.background = fogK > .6 ? scene.fog.color : skyTex; $('.w-fog').style.opacity = fogK * .55;

    if (!paused && !over) {
      let ix = joy.x, iy = joy.y;
      if (keys.KeyW || keys.ArrowUp) iy = -1; if (keys.KeyS || keys.ArrowDown) iy = 1; if (keys.KeyA || keys.ArrowLeft) ix = -1; if (keys.KeyD || keys.ArrowRight) ix = 1;
      hurtCD = Math.max(0, hurtCD - dt); lookT = Math.max(0, lookT - dt);
      if (inCar) {
        const thr = -iy;
        if (thr > .05) speed += thr * 7 * dt * (speed < 0 ? 3 : 1);
        else if (thr < -.05) { if (speed > .3) speed += thr * 14 * dt; else speed = Math.max(-5, speed + thr * 4 * dt); }
        else speed *= Math.max(0, 1 - .7 * dt);
        speed = Math.min(31, speed);
        const steerK = Math.max(-1, Math.min(1, speed / 5)) * (1 - Math.min(.55, Math.abs(speed) / 50));
        heading -= ix * 1.5 * steerK * dt;
        car.position.x += Math.sin(heading) * speed * dt; car.position.z += Math.cos(heading) * speed * dt; car.rotation.y = heading;
        const hit = pushOut(car.position, carCol);
        if (hit) { const kmh = Math.abs(speed) * 3.6; if (kmh > 12) hurt(Math.min(60, kmh * .9), `🚗💥 خبطت في معدة بسرعة ${Math.round(kmh)} كم/س!`, 'جوه الموقع السرعة 20، وخلي مسافة أمان كبيرة من المعدات وخصوصًا في النقط العميا.'); speed *= -.25; }
        car.position.x = Math.max(-500, Math.min(500, car.position.x)); car.position.z = Math.max(-300, Math.min(960, car.position.z));
        car.children.forEach(ch => { if (ch.geometry && ch.geometry.type === 'CylinderGeometry' && ch.position.y < .6) ch.rotation.x += speed * dt / .45; });
        player.position.copy(car.position);
        // speed limit enforcement
        const zn = zoneAt(car.position.z), kmh = speed * 3.6;
        $('.w-kmh b').textContent = Math.round(Math.abs(kmh)); $('.w-lim b').textContent = zn.lim; $('.w-zone').textContent = zn.n;
        const over_ = kmh > zn.lim + 3; $('.w-speed').classList.toggle('over', over_);
        if (over_) { overT += dt; if (overT > 1.8 && !overFlag) { overFlag = true; fine(`سرعة ${Math.round(kmh)} في ${zn.n} (المسموح ${zn.lim})`, 'السرعات المقررة: أسفلت 80، مدق 60، حرم الموقع 40، جوه الموقع 20. السرعة الزيادة في الرمل بتقلب العربية.'); } if (Math.random() < dt * 2) tone(980, .08, 'square', .04); }
        else { overT = 0; if (kmh < zn.lim) overFlag = false; }
        if (fogK > .6 && !lights && kmh > 5) { fogNoLightT += dt; if (fogNoLightT > 5 && !fogFined) { fogFined = true; fine('سايق في الشبورة من غير نور', 'في الشبورة: شغّل النور والفلاشر، هدّي السرعة، وسيب مسافة كبيرة بينك وبين اللي قدامك.'); } }
      } else {
        const mag = Math.min(1, Math.hypot(ix, iy));
        if (mag > .08) { const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw); let vx = fx * -iy + rx * ix, vz = fz * -iy + rz * ix; const l = Math.hypot(vx, vz) || 1; vx /= l; vz /= l; const sp = (mag > .85 ? 5.5 : 2.6 + mag * 2) * dt;
          player.position.x += vx * sp; player.position.z += vz * sp; const ty = Math.atan2(vx, vz); player.rotation.y += Math.atan2(Math.sin(ty - player.rotation.y), Math.cos(ty - player.rotation.y)) * Math.min(1, dt * 12); walkAnim(model, dt, mag > .85 ? 3 : 1.6); }
        else { model.userData.legs.forEach(l => l.rotation.x *= .8); model.userData.arms.forEach(a => a.rotation.x *= .8); }
        const hit = pushOut(player.position, .4);
        if (hit && hit.g && [g1, g2, r1, pk].includes(hit.g)) hurt(35, '💥 المعدة خبطتك!', 'ماتمشيش جنب معدة شغالة ولا في النقط العميا. اتأكد إن السواق شايفك والفلاج مان مديك إشارة.');
        if (pushOut(player.position, 0) === null && car.position.distanceTo(player.position) < 2.6) { const dx = player.position.x - car.position.x, dz = player.position.z - car.position.z, d = Math.hypot(dx, dz) || 1; player.position.x = car.position.x + dx / d * 2.6; player.position.z = car.position.z + dz / d * 2.6; }
        const pp = player.position;
        if (pp.x > TRENCH.x1 && pp.x < TRENCH.x2 && pp.z > TRENCH.z1 && pp.z < TRENCH.z2) { hurtCD = 0; hurt(30, '🕳️ وقعت في حفرة الكابلات!', 'الحفرة كان لازم يبقى حواليها شريط وحواجز. وإنت كمان بص قدامك وانت ماشي.'); pp.x = TRENCH.x2 + 1.2; }
        if (Math.hypot(pp.x - rig.position.x, pp.z - rig.position.z) < 3.2 && permit) { warnEl.textContent = '⚠️ إنت جوه منطقة ماكينة البايلات!'; warnEl.classList.add('on'); if (Math.random() < dt) hurt(25, '🔨 حاجة طارت من ماكينة البايلات!', 'منطقة الماكينة ممنوع الدخول فيها (Exclusion zone).'); } else warnEl.classList.remove('on');
        $('.w-kmh b').textContent = '🚶'; $('.w-zone').textContent = zoneAt(pp.z).n; $('.w-speed').classList.remove('over');
      }
      // interactions
      const pp = inCar ? car.position : player.position, slow = !inCar || Math.abs(speed) * 3.6 < 6;
      nearPermit = !permit && slow && Math.hypot(pp.x - permitPos.x, pp.z - permitPos.z) < 11;
      near = null; let best = 1e9;
      if (permit && slow) for (const it of items) { if (it.done) continue; const p = posOf(it), d = Math.hypot(pp.x - p.x, pp.z - p.z); if (d < it.r + (inCar ? 2 : 0) && d < best) { best = d; near = it; } }
      if (nearPermit) { qMark.position.set(permitPos.x, 4.4 + Math.sin(T * 4) * .15, permitPos.z); actBtn.innerHTML = '📝<span>التصريح</span>'; }
      else if (near) { const p = posOf(near); qMark.position.set(p.x, near.y + Math.sin(T * 4) * .15, p.z); actBtn.innerHTML = near.kind === 'doc' ? '📑<span>الورق</span>' : '🔍<span>افحص</span>'; }
      qMark.visible = nearPermit || !!near; actBtn.classList.toggle('on', nearPermit || !!near);
      if (!permit && pp.z < 150 && !nearPermit && Math.random() < dt * .25) say('📝 روح <b>مكتب التصاريح</b> الأول (علامة <b>P</b> الزرقا على الخريطة) واعمل الـ TBT والتصريح.');
      $('#w-time').textContent = new Date(performance.now() - t0).toISOString().substr(14, 5);
    }

    // camera
    if (inCar) { if (lookT <= 0) { const want = heading + Math.PI; yaw += Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw)) * Math.min(1, dt * 2.5); pitch += (.3 - pitch) * Math.min(1, dt * 2); } camDist = 9; camT.set(car.position.x, 2.2, car.position.z); }
    else { camDist = 6.2; camT.set(player.position.x, 1.55, player.position.z); }
    const cd = camDist * Math.cos(pitch);
    camP.set(camT.x + Math.sin(yaw) * cd, camT.y + camDist * Math.sin(pitch), camT.z + Math.cos(yaw) * cd); if (camP.y < .5) camP.y = .5;
    camera.position.lerp(camP, Math.min(1, dt * 8)); camera.lookAt(camT);
    sun.position.set(camT.x + 40, 70, camT.z + 25); sun.target.position.copy(camT);
    if ((mapT += dt) > .1) { mapT = 0; drawMap(inCar ? car.position.x : player.position.x, inCar ? car.position.z : player.position.z); }
    renderer.render(scene, camera);
  }
  hud(); brief(); raf = requestAnimationFrame(frame);

  function stop() {
    cancelAnimationFrame(raf);
    stage.removeEventListener('pointerdown', pd); window.removeEventListener('pointermove', pm); window.removeEventListener('pointerup', pu); window.removeEventListener('pointercancel', pu);
    window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); window.removeEventListener('resize', resize);
    scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.map && o.material.map !== skyTex) o.material.map.dispose(); });
    Object.values(MC).forEach(m => m.dispose()); renderer.dispose(); renderer.forceContextLoss && renderer.forceContextLoss();
    root.remove(); document.body.classList.remove('in-world');
  }
  return { _dbg: { car, player, items, tp: (x, z, h = Math.PI) => { car.position.set(x, 0, z); heading = h; speed = 0; }, permitOk: () => { permit = true; permitScore = 1; } }, stop, back() { if (panel.classList.contains('on')) { if (!over && $('#w-res')) $('#w-res').click(); return true; } pauseMenu(); return true; } };
}
