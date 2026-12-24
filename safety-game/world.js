// Safety Hero — 3D open-world inspection round (third person).
// The player is the site's HSE officer: wears PPE at the gate, walks the site among working NPCs and moving
// vehicles, inspects things and judges whether they are hazards. Uses globals PPE_ITEMS and OV from art.js.
import * as THREE from './lib/three.module.min.js';
import { animePerson, animeHelmet, animeLOD, animeWalk, animeStill } from './chars.js?v=39';
import { makeSound, makeLife, makeVoice } from './audio.js?v=39';

const SAFE = 'آمن – مفيش خطر هنا ✅';

export async function startWorld(o) {
  try { await document.fonts.load('800 40px Cairo'); } catch (e) {}
  const { tone = () => {}, sfx = {}, buzz = () => {}, onEnd = () => {}, onExit = () => {} } = o;
  const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // ---------------- DOM / HUD ----------------
  const root = document.createElement('div');
  root.id = 'world';
  root.innerHTML = `
    <div class="w-stage"></div>
    <div class="w-vig"></div>
    <div class="w-hp"><b>👷 مسؤول السلامة</b><div class="w-hpbar"><i></i></div></div>
    <div class="w-obj"><span id="w-count">⚠️ 0/10</span><span id="w-time">00:00</span></div>
    <canvas class="w-map" width="240" height="240"></canvas>
    <button class="w-pause" aria-label="pause">II</button>
    <div class="w-warn"></div>
    <div class="w-msg"></div>
    <div class="w-joy"><i></i></div>
    <button class="w-act">🔍<span>افحص</span></button>
    <div class="w-panel"></div>`;
  document.body.appendChild(root);
  document.body.classList.add('in-world');
  const $ = s => root.querySelector(s);
  const panel = $('.w-panel'), warnEl = $('.w-warn'), msgEl = $('.w-msg'), actBtn = $('.w-act'), vig = $('.w-vig');

  // ---------------- three setup ----------------
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  $('.w-stage').appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, 1, .1, 400);

  const cv = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  scene.background = cv(2, 256, (x) => { const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#3d8fe6'); g.addColorStop(.55, '#a9d4ff'); g.addColorStop(1, '#eef6ff'); x.fillStyle = g; x.fillRect(0, 0, 2, 256); });
  scene.fog = new THREE.Fog(0xdcecff, 55, 150);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x9b7b52, 1.15));
  const sun = new THREE.DirectionalLight(0xfff3dc, 2.1);
  sun.castShadow = true; sun.shadow.mapSize.set(1536, 1536);
  Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 140 });
  sun.shadow.bias = -.0006;
  scene.add(sun, sun.target);

  const MC = {};
  const mat = (c, ex) => { const k = c + (ex ? JSON.stringify(ex) : ''); return MC[k] || (MC[k] = new THREE.MeshLambertMaterial(Object.assign({ color: c }, ex || {}))); };
  const basic = c => MC['b' + c] || (MC['b' + c] = new THREE.MeshBasicMaterial({ color: c }));
  function mesh(geo, m, x, y, z, parent = scene, shadow = true) {
    const me = new THREE.Mesh(geo, typeof m === 'number' ? mat(m) : m);
    me.position.set(x, y, z); me.castShadow = shadow; me.receiveShadow = true; parent.add(me); return me;
  }
  const box = (w, h, d, c, x, y, z, p, s) => mesh(new THREE.BoxGeometry(w, h, d), c, x, y, z, p, s);
  const cyl = (r1, r2, h, c, x, y, z, p, seg = 14) => mesh(new THREE.CylinderGeometry(r1, r2, h, seg), c, x, y, z, p);

  const colliders = []; // axis aligned boxes {x1,z1,x2,z2}
  const occ = [];       // meshes the camera must not pass through
  const solid = (x1, z1, x2, z2) => { const c = { x1: Math.min(x1, x2), z1: Math.min(z1, z2), x2: Math.max(x1, x2), z2: Math.max(z1, z2) }; colliders.push(c); return c; };

  // ---------------- ground, roads ----------------
  const sand = cv(256, 256, (x, w, h) => { x.fillStyle = '#d6b88a'; x.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { x.fillStyle = Math.random() < .5 ? 'rgba(150,110,60,.18)' : 'rgba(255,240,210,.18)'; x.fillRect(Math.random() * w, Math.random() * h, 2, 2); } });
  sand.wrapS = sand.wrapT = THREE.RepeatWrapping; sand.repeat.set(40, 40);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), new THREE.MeshLambertMaterial({ map: sand }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const flat = (w, d, c, x, z, y = .02, m) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m || mat(c)); p.rotation.x = -Math.PI / 2; p.position.set(x, y, z); p.receiveShadow = true; scene.add(p); return p; };
  const asphalt = 0x5b6270;
  flat(130, 30, 0x8a8f99, 0, 62, .015); // outside street area
  flat(8, 32, asphalt, 0, 40);          // gate road
  flat(4, 42, asphalt, 6, 5); flat(4, 42, asphalt, -4, 5); flat(14, 4, asphalt, 1, 24); flat(14, 4, asphalt, 1, -14);
  for (let z = 30; z <= 33.5; z += 1.2) flat(8, .5, 0xffffff, 0, z, .03); // zebra
  flat(1.6, 50, 0x7a8390, 10.5, 6, .025); flat(.12, 50, 0xfacc15, 9.65, 6, .03); flat(.12, 50, 0xfacc15, 11.35, 6, .03); // walkway

  // ---------------- perimeter hoarding + gate ----------------
  const hoard = cv(512, 128, (x, w, h) => { x.fillStyle = '#1e40af'; x.fillRect(0, 0, w, h); x.fillStyle = '#facc15'; x.fillRect(0, h - 18, w, 18); x.fillStyle = '#fff'; x.font = '800 44px Cairo, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('السلامة أولًا  ·  SAFETY FIRST', w / 2, h / 2 - 8); });
  hoard.wrapS = THREE.RepeatWrapping;
  function wall(x1, z1, x2, z2) {
    const len = Math.hypot(x2 - x1, z2 - z1), t = hoard.clone(); t.needsUpdate = true; t.repeat.set(len / 9, 1);
    const m = mesh(new THREE.BoxGeometry(len, 2.4, .15), new THREE.MeshLambertMaterial({ map: t }), (x1 + x2) / 2, 1.2, (z1 + z2) / 2);
    m.rotation.y = -Math.atan2(z2 - z1, x2 - x1); occ.push(m);
    solid(x1 - .2, z1 - .2, x2 + .2, z2 + .2);
  }
  wall(-40, -45, 40, -45); wall(-40, -45, -40, 35); wall(40, -45, 40, 35); wall(-40, 35, -5, 35); wall(5, 35, 40, 35);
  for (const x of [-5, 5]) occ.push(box(.5, 3.6, .5, 0xf8fafc, x, 1.8, 35));
  const gateSign = mesh(new THREE.PlaneGeometry(9, 1.4), new THREE.MeshBasicMaterial({ map: sign(['موقع إنشاءات  ·  بوابة الدخول'], '#15803d', '#fff', 768, 120) }), 0, 4.1, 35.05, scene, false);
  gateSign.material.side = THREE.DoubleSide;
  occ.push(box(10.4, .25, .3, 0xf8fafc, 0, 3.4, 35), gateSign);
  const arm = new THREE.Group(); arm.position.set(-4.3, 1.05, 35.4); scene.add(arm);
  const armTex = cv(256, 16, (x, w, h) => { for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#fff' : '#dc2626'; x.fillRect(i * 32, 0, 32, h); } });
  mesh(new THREE.BoxGeometry(8.6, .16, .16), new THREE.MeshLambertMaterial({ map: armTex }), 4.3, 0, 0, arm);
  box(.4, 1, .4, 0x334155, -4.3, .5, 35.4);
  const gateBar = solid(-5, 34.8, 5, 35.6);
  // guard booth + board outside
  occ.push(box(2.6, 2.6, 2.6, 0xe5e7eb, 9, 1.3, 40)); box(2.8, .2, 2.8, 0x1e40af, 9, 2.7, 40); box(1.8, .9, .05, 0x7dd3fc, 9, 1.7, 38.68, scene, false); solid(7.6, 38.6, 10.4, 41.4);
  board(['ممنوع الدخول بدون', 'خوذة · سديري عاكس · سيفتي شوز'], '#facc15', '#111', -8, 39, 0, 4.2, 1.6);
  board(['نقطة التجمع', 'Assembly Point'], '#15803d', '#fff', -16, 31, Math.PI / 6, 2.6, 1.3);

  // skyline outside
  for (let i = 0; i < 14; i++) { const h = 8 + Math.random() * 22, x = -90 + i * 13 + Math.random() * 5; box(8 + Math.random() * 4, h, 8, [0xc7d2e0, 0xb6c3d4, 0xd9e1ea][i % 3], x, h / 2, -78 - Math.random() * 12, scene, false); }
  for (let i = 0; i < 8; i++) { const h = 6 + Math.random() * 10; box(9, h, 7, 0xcbd5e1, -95 + i * 26, h / 2, 88, scene, false); }

  // ---------------- signs helpers ----------------
  function sign(lines, bg, fg, W = 512, H = 256) {
    return cv(W, H, (x) => {
      x.fillStyle = bg; x.fillRect(0, 0, W, H); x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = Math.max(6, H * .03); x.strokeRect(10, 10, W - 20, H - 20);
      x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
      const n = lines.length, rowH = (H - 30) / n;
      lines.forEach((t, i) => { let fs = Math.min(rowH * (i === 0 ? .78 : .6), H * .5); x.font = `800 ${fs}px Cairo, sans-serif`;
        while (x.measureText(t).width > W - 56 && fs > 8) { fs -= 2; x.font = `800 ${fs}px Cairo, sans-serif`; }
        x.fillText(t, W / 2, 15 + rowH * (i + .55)); });
    });
  }
  function board(lines, bg, fg, x, z, ry, w, h) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: sign(lines, bg, fg, 512, Math.max(64, Math.round(512 * h / w))) })); p.position.set(0, 1.4 + h / 2, .04); g.add(p);
    const pb = p.clone(); pb.rotation.y = Math.PI; pb.position.z = -.08; g.add(pb);
    box(w + .1, h + .1, .06, 0x475569, 0, 1.4 + h / 2, 0, g); box(.1, 1.5 + h, .1, 0x64748b, -w / 2 + .2, (1.5 + h) / 2, -.05, g); box(.1, 1.5 + h, .1, 0x64748b, w / 2 - .2, (1.5 + h) / 2, -.05, g);
    return g;
  }

  // ---------------- people ----------------
  function person(o = {}) { const g = animePerson(THREE, Object.assign({ skin: 0xd9a07a, vest: 0xff7a00 }, o)); scene.add(g); return g; }
  const walkAnim = animeWalk;
  const poses = {
    hammer: (p, t) => { const u = p.userData; u.arms[1].rotation.x = -1.7 + Math.sin(t * 7 + u.ph) * .7; u.arms[0].rotation.x = -.6; },
    shovel: (p, t) => { const u = p.userData, s = Math.sin(t * 2.4 + u.ph); u.arms[0].rotation.x = u.arms[1].rotation.x = -.9 + s * .5; p.rotation.x = 0; },
    smoke: (p, t) => { const u = p.userData; u.arms[1].rotation.x = -2.3 + Math.max(0, Math.sin(t * .9)) * .9; u.arms[1].rotation.z = .35; },
    lookup: (p, t) => { const u = p.userData; u.head.rotation.x = -.6; u.arms[0].rotation.x = Math.sin(t) * .05; },
    weld: (p) => { const u = p.userData; u.arms[0].rotation.x = u.arms[1].rotation.x = -1.1; },
    idle: (p, t) => { const u = p.userData; u.arms[0].rotation.x = Math.sin(t * 1.3 + u.ph) * .06; },
  };

  // NPCs
  const npcs = [];
  function walker(opts, path, speed = 1.4, loop = true) {
    const p = person(opts); p.position.set(path[0][0], 0, path[0][1]);
    const n = { p, path, i: 1, dir: 1, speed, loop, kind: 'walk' }; npcs.push(n); return n;
  }
  function worker(opts, x, y, z, ry, pose) { const p = person(opts); p.position.set(x, y, z); p.rotation.y = ry; npcs.push({ p, pose, kind: 'pose' }); return p; }

  // ---------------- building under construction ----------------
  const texM = (fn, rx, ry, w = 256, h = 256) => { const t = cv(w, h, fn); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); return new THREE.MeshLambertMaterial({ map: t }); };
  const concFn = (x, w, h) => { x.fillStyle = '#c3c7cd'; x.fillRect(0, 0, w, h); for (let k = 0; k < 2200; k++) { const v = Math.random() * 60 | 0; x.fillStyle = `rgba(${v},${v},${v},${Math.random() * .12})`; x.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    for (let y = 0; y < h; y += 64) { x.fillStyle = 'rgba(60,60,60,.25)'; x.fillRect(0, y, w, 2); } for (let k = 0; k < 14; k++) { x.fillStyle = 'rgba(70,70,70,.35)'; x.beginPath(); x.arc(Math.random() * w, Math.random() * h, 1.6, 0, 7); x.fill(); }
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,255,255,.05)'); g.addColorStop(1, 'rgba(110,90,60,.12)'); x.fillStyle = g; x.fillRect(0, 0, w, h); };
  const brickFn = (x, w, h) => { x.fillStyle = '#9a8e84'; x.fillRect(0, 0, w, h); const bh = h / 8, bw = w / 4;
    for (let r = 0; r < 8; r++) for (let c = -1; c < 5; c++) { const ox = (r % 2) * bw / 2, v = 150 + Math.random() * 40 | 0; x.fillStyle = `rgb(${v + 20},${v * .5 | 0},${v * .33 | 0})`; x.fillRect(c * bw + ox + 2, r * bh + 2, bw - 4, bh - 4); x.fillStyle = 'rgba(0,0,0,.08)'; x.fillRect(c * bw + ox + 2, r * bh + bh - 6, bw - 4, 4); } };
  const CONC = texM(concFn, 1, 5), SLAB = texM(concFn, 6, 6), BRICK = texM(brickFn, 12, 3), BRICK1 = texM(brickFn, 1, 1);
  const conc = CONC, slabC = SLAB;
  const BX = [-34, -27.3, -20.6, -14], BZ = [-36, -26, -16];
  for (const x of BX) for (const z of BZ) { box(.55, 10.8, .55, conc, x, 5.4, z); solid(x - .45, z - .45, x + .45, z + .45); for (const dx of [-.15, .15]) box(.05, 1.1, .05, 0x7c4a2d, x + dx, 11.3, z); }
  occ.push(box(.3, 2.6, 19.5, BRICK, -34.1, 1.3, -26), box(19.5, 2.6, .3, BRICK, -24, 1.3, -36.1));
  for (const y of [3.5, 7]) occ.push(box(20.6, .3, 20.6, slabC, -24, y, -26, scene, false));
  solid(-34.5, -36.5, -13.6, -35.7); solid(-34.5, -36.5, -33.7, -15.6);
  const rail = (x1, z1, x2, z2, y) => { const len = Math.hypot(x2 - x1, z2 - z1); for (const h of [.55, 1.05]) { const r = box(len, .07, .07, 0xfacc15, (x1 + x2) / 2, y + h, (z1 + z2) / 2); r.rotation.y = -Math.atan2(z2 - z1, x2 - x1); } };
  rail(-34.2, -15.8, -13.8, -15.8, 3.65); rail(-34.2, -36.2, -34.2, -15.8, 3.65); rail(-34.2, -36.2, -13.8, -36.2, 3.65); // NOT on the east edge (hazard)
  rail(-34.2, -15.8, -13.8, -15.8, 7.15); rail(-34.2, -36.2, -34.2, -15.8, 7.15); rail(-13.8, -36.2, -13.8, -15.8, 7.15); rail(-34.2, -36.2, -13.8, -36.2, 7.15);
  for (let i = 0; i < 5; i++) box(1.2, .4, .6, BRICK1, -31 + i * 1.3, 7.35, -33.5);
  const edgeW = worker({ shirt: 0x7c3aed, vest: 0xff7a00 }, -14.35, 3.65, -24, Math.PI / 2, 'hammer'); // edge hazard (no harness)
  worker({ shirt: 0x0e7490 }, -30, 7.15, -32.6, Math.PI, 'hammer');
  worker({ shirt: 0x475569 }, -24, 0, -27, 0, 'hammer'); worker({ shirt: 0x9a3412 }, -30, 0, -21, -Math.PI / 2, 'shovel');
  // scaffold on the south face (safe): platform, guardrails, worker with harness
  for (let x = -30; x <= -18; x += 3) for (const z of [-15.1, -14]) box(.08, 5, .08, 0x94a3b8, x, 2.5, z);
  box(12.2, .1, 1.3, 0xb45309, -24, 3.5, -14.55); for (const h of [4.05, 4.55]) box(12.2, .06, .06, 0xfacc15, -24, h, -13.95);
  box(12.2, .2, .06, 0xfacc15, -24, 3.65, -13.95); solid(-30.2, -15.3, -17.8, -13.8);
  worker({ shirt: 0x166534, harness: true }, -24, 3.55, -14.6, Math.PI, 'hammer');
  const lan = box(.03, .03, 1.4, 0x111827, -24, 4.4, -15.2, scene, false); lan.rotation.x = .5;

  // ---------------- tower crane + suspended load (hazard) ----------------
  const lattice = (rx, ry) => { const t = cv(64, 64, (x) => { x.strokeStyle = '#f59e0b'; x.lineWidth = 6; x.strokeRect(3, 3, 58, 58); x.lineWidth = 4; x.beginPath(); x.moveTo(0, 0); x.lineTo(64, 64); x.moveTo(64, 0); x.lineTo(0, 64); x.stroke(); }); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); return new THREE.MeshLambertMaterial({ map: t, alphaTest: .5, side: THREE.DoubleSide, transparent: false }); };
  mesh(new THREE.BoxGeometry(1.3, 23, 1.3), lattice(1, 18), -8, 11.5, -34); solid(-8.9, -34.9, -7.1, -33.1);
  box(2.4, .6, 2.4, 0x9ca3af, -8, .3, -34);
  mesh(new THREE.BoxGeometry(22, 1, 1), lattice(18, 1), 3, 23.5, -34);
  mesh(new THREE.BoxGeometry(8, .8, .8), lattice(7, 1), -12, 23.5, -34);
  box(2, 2, 1.6, 0x475569, -15, 22.5, -34); box(1.6, 1.4, 1.4, 0xf59e0b, -7, 22.4, -32.8); box(1.2, .8, .05, 0x7dd3fc, -7, 22.6, -32.08, scene, false);
  const jib = new THREE.Group(); jib.position.set(4, 23, -34); scene.add(jib);
  box(.8, .4, 1, 0x334155, 0, 0, 0, jib);
  const swing = new THREE.Group(); swing.position.set(4, 23, -30); scene.add(swing);
  box(.6, .35, .8, 0x334155, 0, 0, -4, swing); // trolley line drawn as cable from jib to load
  const cable = cyl(.03, .03, 15.5, 0x111827, 0, -7.75, 0, swing, 6);
  const load = new THREE.Group(); load.position.set(0, -16.2, 0); swing.add(load);
  box(2.4, .2, 1.6, 0x92400e, 0, 0, 0, load);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) box(.7, .6, .7, 0xb45309, -.8 + i * .8, .45, -.4 + j * .8, load);
  for (const [x, z] of [[-1.1, -.7], [1.1, -.7], [-1.1, .7], [1.1, .7]]) { const s = box(.025, 1.8, .025, 0x111827, x * .5, 1.5, z * .5, load, false); s.rotation.z = -x * .5; s.rotation.x = z * .4; }
  swing.position.set(4, 23, -30);
  const loadW = worker({ shirt: 0x0f766e }, 4, 0, -30, Math.PI / 4, 'lookup');

  // ---------------- cement mixer + shoveler ----------------
  const drum = cyl(.9, .6, 1.8, 0x9ca3af, 0, 0, 0, scene); drum.rotation.z = 1.1; drum.position.set(-9.6, 1.2, -22);
  box(1.6, .6, 1.2, 0x1e3a8a, -9.6, .3, -22); solid(-10.6, -22.8, -8.6, -21.2);
  worker({ shirt: 0x9a3412 }, -8, 0, -20.8, -2.4, 'shovel');

  // ---------------- generator, fuel, spill, cable, smoker ----------------
  box(3, 1.8, 1.6, 0x15803d, 25, .9, 0); box(3.1, .1, 1.7, 0x14532d, 25, 1.85, 0); cyl(.1, .1, .8, 0x374151, 24, 2.2, -.4); solid(23.4, -.9, 26.6, .9);
  board(['مولد كهرباء', 'خطر'], '#facc15', '#111', 25, -1.6, 0, 1.6, .8);
  const exhaust = [];
  for (let i = 0; i < 4; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(.18, 8, 6), new THREE.MeshBasicMaterial({ color: 0x6b7280, transparent: true, opacity: .4 })); scene.add(s); exhaust.push({ s, t: i / 4 }); }
  const spill = new THREE.Mesh(new THREE.CircleGeometry(1.7, 28), new THREE.MeshPhongMaterial({ color: 0x0f0f14, shininess: 120, specular: 0x666688, transparent: true, opacity: .92 }));
  spill.rotation.x = -Math.PI / 2; spill.position.set(21, .03, 3); spill.scale.set(1, .7, 1); scene.add(spill);
  const can = cyl(.25, .25, .6, 0x0e7490, 22.5, .25, 3.8); can.rotation.z = Math.PI / 2;
  for (const [x, z] of [[28, 5], [29.2, 5.6], [28.5, 6.5]]) cyl(.33, .33, .95, 0xb91c1c, x, .48, z);
  solid(27.5, 4.5, 29.7, 7);
  board(['وقود – ممنوع التدخين'], '#dc2626', '#fff', 30.5, 7.2, -Math.PI / 2, 2.2, .7);
  const smoker = worker({ shirt: 0xb45309 }, 26.6, 0, 6.8, Math.PI / 2, 'smoke');
  const glow = new THREE.Mesh(new THREE.SphereGeometry(.03, 6, 4), basic(0xff5500)); smoker.userData.arms[1].add(glow); glow.position.set(.02, -.66, .1);
  const puffs = []; for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(.06, 6, 4), new THREE.MeshBasicMaterial({ color: 0xe5e7eb, transparent: true, opacity: .5 })); scene.add(s); puffs.push({ s, t: i / 3 }); }
  // damaged cable generator -> distribution board, broken near x=17.3
  const cableSeg = (x1, z1, x2, z2) => { const l = Math.hypot(x2 - x1, z2 - z1), c = cyl(.05, .05, l, 0x111111, (x1 + x2) / 2, .06, (z1 + z2) / 2, scene, 6); c.rotation.z = Math.PI / 2; c.rotation.y = -Math.atan2(z2 - z1, x2 - x1); };
  cableSeg(23.4, .3, 17.6, 1); cableSeg(17.0, 1.1, 12.6, 1.8);
  box(.8, 1.2, .4, 0x9ca3af, 12.3, 1.3, 2); box(.1, .8, .1, 0x64748b, 12.3, .4, 2); box(.3, .3, .02, 0xfacc15, 12.3, 1.4, 2.21, scene, false);
  const sparks = []; const sparkM = basic(0xfde047);
  const mkSparks = (x, y, z, n) => { for (let i = 0; i < n; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(.04, .04, .04), sparkM); scene.add(s); sparks.push({ s, x, y, z }); } };
  mkSparks(17.3, .12, 1.05, 7);
  walker({ shirt: 0x7c2d12, helmet: null }, [[13, 8], [31, 8], [31, -7], [13, -7]], 1.25); // no-helmet walker = npcs[...]
  const noHelmet = npcs[npcs.length - 1];

  // ---------------- welding area ----------------
  box(2, .9, 1, 0x374151, 16, .45, -24); solid(14.9, -24.6, 17.1, -23.4);
  worker({ shirt: 0x1e3a8a, shield: true, vest: null }, 16, 0, -22.9, Math.PI, 'weld');
  mkSparks(16, .95, -23.6, 10);
  const ext = (x, z) => { cyl(.14, .14, .6, 0xdc2626, x, .3, z); cyl(.05, .05, .1, 0x111827, x, .65, z); };
  ext(17.6, -22.6);
  cyl(.16, .16, 1.4, 0x16a34a, 22, .7, -23); cyl(.06, .06, .15, 0x374151, 22, 1.47, -23);
  const fallen = cyl(.16, .16, 1.4, 0xb91c1c, 22.9, .16, -22.1); fallen.rotation.z = Math.PI / 2; fallen.rotation.y = .5;
  board(['منطقة لحام'], '#facc15', '#111', 13.5, -25.5, 0, 1.8, .7);

  // ---------------- materials yard (safe) + forklift ----------------
  for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) { const p = cyl(.26, .26, 6, 0x64748b, 16, .27 + r * .45, 18.8 + (i - (3 - r) / 2) * .53 + .27, scene, 12); p.rotation.z = Math.PI / 2; }
  for (const x of [13, 19]) { box(.25, .35, 2.6, 0x92400e, x, .17, 20.1); box(.3, .5, .3, 0x78350f, x, .25, 18.5); box(.3, .5, .3, 0x78350f, x, .25, 21.6); }
  solid(12.8, 18.3, 19.2, 21.8);
  const fork = new THREE.Group(); scene.add(fork);
  box(1.3, 1, 1.9, 0xfacc15, 0, .85, 0, fork); box(1.3, .7, .5, 0xca8a04, 0, .7, -1, fork);
  for (const x of [-.55, .55]) { box(.12, 2.6, .12, 0x334155, x, 1.3, 1.05, fork); box(.12, .06, 1.2, 0x334155, x * .7, .25, 1.7, fork); box(.08, 1.3, .08, 0x334155, x, 1.9, -.6, fork); }
  box(1.3, .08, 1.4, 0x334155, 0, 2.55, .15, fork);
  for (const [x, z] of [[-.7, .6], [.7, .6], [-.7, -.7], [.7, -.7]]) { const w = cyl(.3, .3, .25, 0x111827, x, .3, z, fork, 12); w.rotation.z = Math.PI / 2; }
  const fd = person({ shirt: 0x334155 }); fork.add(fd); fd.position.set(0, .35, -.2); fd.userData.legs.forEach(l => l.rotation.x = -1.4);
  const forkN = { g: fork, x: 14, dir: 1 };
  worker({ shirt: 0x0369a1 }, 18, 0, 17.4, Math.PI, 'idle');

  // ---------------- site office container + ladder on barrel (hazard) ----------------
  occ.push(box(6.1, 2.6, 2.44, 0x2563eb, 27, 1.3, 25)); box(1.6, .9, .05, 0xbfdbfe, 27, 1.6, 23.76, scene, false); box(.9, 2, .05, 0x1e3a8a, 25.2, 1, 23.76, scene, false);
  solid(23.9, 23.7, 30.1, 26.3);
  const barrel = cyl(.32, .32, .9, 0x1d4ed8, 23.2, .45, 25), barrelS = solid(22.8, 24.6, 23.6, 25.4);
  const lad = new THREE.Group(); lad.position.set(23.25, .9, 25); lad.rotation.z = -.36; scene.add(lad);
  for (const z of [-.22, .22]) box(.06, 2.3, .06, 0x94a3b8, 0, 1.15, z, lad);
  for (let i = 1; i < 7; i++) box(.05, .05, .44, 0xcbd5e1, 0, i * .32, 0, lad);

  // ---------------- trench (hazard) + excavator with worker inside swing radius (hazard) ----------------
  flat(8, 3, 0x1c140c, -16, 9.5, .035); flat(7.6, 2.6, 0x0d0905, -16, 9.5, .04);
  const mound = box(8.4, .8, 1.2, 0x9a6b3a, -16, .4, 7.2); mound.scale.y = 1; solid(-20.2, 6.6, -11.8, 7.8);
  const TRENCH = { x1: -20, z1: 8, x2: -12, z2: 11 };
  const exc = new THREE.Group(); exc.position.set(-27, 0, -3); scene.add(exc);
  for (const x of [-1.2, 1.2]) box(.9, .8, 3.4, 0x1f2937, x, .4, 0, exc);
  const upper = new THREE.Group(); upper.position.y = .9; exc.add(upper);
  box(2.6, 1.2, 2.8, 0xf59e0b, 0, .6, -.3, upper); box(1.2, 1.4, 1.2, 0xf59e0b, -.6, 1.6, .5, upper); box(1, .9, .05, 0x7dd3fc, -.6, 1.8, 1.11, upper, false);
  box(2.4, .9, .8, 0x78350f, 0, .5, -1.7, upper);
  const boom = new THREE.Group(); boom.position.set(.6, 1.1, 1); boom.rotation.x = -.55; upper.add(boom);
  box(.45, .45, 3.8, 0xf59e0b, 0, 0, 1.9, boom);
  const stick = new THREE.Group(); stick.position.set(0, 0, 3.8); stick.rotation.x = 1.6; boom.add(stick);
  box(.35, .35, 2.4, 0xf59e0b, 0, 0, 1.2, stick); box(.9, .6, .7, 0x374151, 0, -.1, 2.5, stick);
  solid(-28.9, -4.9, -25.1, -1.1);
  const excWorker = worker({ shirt: 0x065f46 }, -23.2, 0, -1.4, -1.9, 'idle');
  board(['خطر: حفر'], '#facc15', '#111', -10.5, 11.5, -Math.PI / 2, 1.6, .7);

  // ---------------- fire point + first aid (safe) ----------------
  board(['نقطة مكافحة حريق'], '#dc2626', '#fff', 11.5, 29.6, 0, 2.2, .8); ext(11, 29.1); ext(12, 29.1); box(.3, .3, .3, 0xdc2626, 11.5, .15, 29.1);
  board(['إسعافات أولية'], '#15803d', '#fff', -11, 29.6, 0, 2.2, .8); box(.7, .5, .3, 0xf8fafc, -11, 1.1, 29.4); box(.36, .1, .02, 0x16a34a, -11, 1.1, 29.56, scene, false); box(.1, .36, .02, 0x16a34a, -11, 1.1, 29.56, scene, false);

  // ---------------- more life: walkers & truck ----------------
  walker({ shirt: 0x1d4ed8 }, [[10.5, 31], [10.5, -18]], 1.5, false);
  walker({ shirt: 0x0f766e, vest: 0xc6ff00 }, [[-11, -12], [-11, -39], [-37, -39], [-37, -12]], 1.3);
  walker({ shirt: 0x9333ea }, [[-9.5, -6], [-9.5, 16]], 1.2, false);
  const guard = worker({ shirt: 0x111827, vest: 0xc6ff00, helmet: 0xf8fafc }, 6.8, 0, 38, Math.PI / 2 + .4, 'idle');

  const truck = new THREE.Group(); scene.add(truck);
  box(2.3, .5, 5.6, 0x374151, 0, .85, 0, truck); box(2.3, 1.7, 1.7, 0xfacc15, 0, 1.85, 1.8, truck); box(2.1, .8, .05, 0x1e3a8a, 0, 2.2, 2.66, truck, false);
  box(2.4, 1.3, 3.4, 0xea580c, 0, 1.75, -1, truck);
  for (const z of [1.8, -.4, -1.7]) for (const x of [-1.15, 1.15]) { const w = cyl(.52, .52, .4, 0x111827, x, .52, z, truck, 14); w.rotation.z = Math.PI / 2; }
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(.14, 8, 6), basic(0xff8a00)); beacon.position.set(0, 2.8, 1.8); truck.add(beacon);
  const truckN = { g: truck, path: [[6, 24], [6, -14], [-4, -14], [-4, 24]], i: 1, speed: 5.2 };
  truck.position.set(6, 0, 24);

  // ---------------- player ----------------
  const player = new THREE.Group(); scene.add(player); player.position.set(0, 0, 48);
  let model = person({ shirt: 0x1e3a8a, helmet: null, vest: null }); scene.remove(model); player.add(model);
  const setGear = () => { player.remove(model); model = person({ shirt: 0x1e3a8a, helmet: 0xf8fafc, vest: 0xc6ff00 }); scene.remove(model); player.add(model); };


  // ---------------- corrections: once a hazard is judged right, the site gets fixed like the tip says ----------------
  const npcOf = p => npcs.find(n => n.p === p);
  const goTo = (p, x, z, after = 'idle', face) => { const n = npcOf(p); if (n) Object.assign(n, { kind: 'go', to: [x, z], after, face }); };
  const tape = (pts, y = .9) => { for (let i = 0; i < pts.length; i++) { const [x1, z1] = pts[i], [x2, z2] = pts[(i + 1) % pts.length];
      cyl(.05, .05, 1, 0x374151, x1, .5, z1); cyl(.12, .14, .06, 0x111827, x1, .03, z1);
      const l = Math.hypot(x2 - x1, z2 - z1), n = Math.max(1, Math.round(l / .5));
      for (let k = 0; k < n; k++) { const t = (k + .5) / n, b = box(l / n, .08, .03, k % 2 ? 0xffffff : 0xdc2626, x1 + (x2 - x1) * t, y, z1 + (z2 - z1) * t, scene, false); b.rotation.y = -Math.atan2(z2 - z1, x2 - x1); } } };
  const FIX = {
    edge: { t: 'اتركّب درابزين على الحافة والعامل بعد عنها', f: () => { rail(-13.8, -36.2, -13.8, -15.8, 3.65); edgeW.position.x = -15.6; } },
    nohelmet: { t: 'العامل لبس الخوذة', f: () => animeHelmet(THREE, noHelmet.p, 0xffc21a) },
    load: { t: 'العامل خرج من تحت الحمل والمنطقة اتقفلت بشريط تحذير', f: () => { goTo(loadW, 9.5, -25.5, 'lookup', -2.3); tape([[1, -33], [7, -33], [7, -27], [1, -27]]); } },
    spill: { t: 'الزيت اتشفط برمل والجركن اتقفل ووقف', f: () => { spill.material = new THREE.MeshLambertMaterial({ color: 0xd8b57e }); can.rotation.z = 0; can.position.y = .3; } },
    cable: { t: 'الكابل اتوصّل في علبة توصيل معزولة والشرار وقف', f: () => { cableSeg(17.6, 1, 17.0, 1.1); box(.5, .3, .4, 0x475569, 17.3, .15, 1.05); for (const e of sparks) if (Math.abs(e.x - 17.3) < .1) { e.s.visible = false; e.off = true; } } },
    gas: { t: 'الأسطوانة اتوقفت والاتنين اتربطوا في حامل بسلسلة', f: () => { fallen.rotation.set(0, 0, 0); fallen.position.set(22.5, .7, -23); box(1.3, .06, .06, 0x9ca3af, 22.25, 1, -23.2); for (const x of [21.6, 22.9]) box(.06, 1.4, .06, 0x475569, x, .7, -23.25); } },
    smoke: { t: 'العامل طفى السيجارة وبعد عن الوقود', f: () => { glow.visible = false; puffs.forEach(e => { e.s.visible = false; }); const n = npcOf(smoker); if (n) n.pose = 'idle'; smoker.userData.arms[1].rotation.set(0, 0, 0); goTo(smoker, 23.5, 10, 'idle'); } },
    trench: { t: 'الحفرة اتعملها حواجز، ومحدش يقدر يقع فيها', f: () => { tape([[-20.4, 7.7], [-11.6, 7.7], [-11.6, 11.4], [-20.4, 11.4]]); solid(-20.5, 7.6, -11.5, 11.5); } },
    ladder: { t: 'البرميل اتشال والسلم اتحط على أرض ثابتة', f: () => { barrel.visible = false; barrelS.x1 = barrelS.x2 = 999; lad.position.set(23.1, 0, 25); lad.rotation.z = -.28; } },
    excav: { t: 'العامل خرج برّه نطاق دوران الحفار واتحطت أقماع حواليه', f: () => { goTo(excWorker, -20, 3.5, 'idle', -2.2); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; cyl(.04, .16, .45, 0xf97316, -27 + Math.cos(a) * 5.6, .23, -3 + Math.sin(a) * 5.6); } } },
  };
  // ---------------- inspectables ----------------
  const H = (id, label, x, z, r, y, right, wrong, tip) => ({ id, hazard: true, label, x, z, r, y, answer: right, opts: [right, wrong, SAFE], tip });
  const Sf = (id, label, x, z, r, y, d1, d2, tip) => ({ id, hazard: false, label, x, z, r, y, answer: SAFE, opts: [SAFE, d1, d2], tip });
  const items = [
    H('edge', 'عامل على حافة السقف', -14.4, -24, 6, 6.2, 'بيشتغل على حافة من غير حزام أمان ولا درابزين', 'الخوذة لونها مش مناسب', 'الشغل على ارتفاع محتاج درابزين على الحافة أو حزام أمان كامل متربط في نقطة ثابتة. الوقوع من ارتفاع من أكبر أسباب الوفيات في المواقع.'),
    H('nohelmet', 'عامل ماشي في الموقع', 0, 0, 3.6, 2.6, 'ماشي في الموقع من غير خوذة', 'ماشي ببطء', 'الخوذة إلزامية لأي حد جوه الموقع، طول الوقت. وقفه بأدب واشرحله، ولو اتكررت يتعمل إجراء.'),
    H('load', 'منطقة الونش البرجي', 4, -30, 5.2, 3, 'عامل واقف تحت حمل متعلّق', 'الونش عالي زيادة', 'ممنوع الوقوف أو المرور تحت الأحمال المرفوعة. منطقة الرفع تتقفل بحواجز ويكون فيه Banksman يوجّه.'),
    H('spill', 'الأرض جنب المولد', 21, 3, 3.3, 1.2, 'سولار/زيت مدلوق على الأرض', 'المولد شغال', 'الانسكاب بيسبب تزحلق وحريقة وتلوث. يتنضّف بـ Spill Kit فورًا، والمولد يتحط على حوض احتواء.'),
    H('cable', 'كابل الكهربا الممدود', 17.3, 1.1, 3.3, 1, 'كابل مقطوع وسلوكه عريانة وبيطلّع شرار', 'الكابل طويل زيادة', 'الكابل التالف = صعق وحريقة. افصل المصدر وعلّم المكان وبلّغ الكهربائي. والكابلات تتعلّق أو تتحمى بدل ما تترمي على الأرض.'),
    H('gas', 'أسطوانات الغاز', 22.4, -22.5, 3.3, 2, 'أسطوانات مش مربوطة وواحدة واقعة على الأرض', 'ألوان الأسطوانات مختلفة', 'الأسطوانات تتخزن واقفة ومربوطة بسلسلة، والصمامات عليها أغطية، بعيد عن الحرارة.'),
    H('smoke', 'عامل جنب براميل الوقود', 26.6, 6.8, 3.3, 2.6, 'بيدخّن جنب مواد قابلة للاشتعال', 'واقف من غير شغل', 'التدخين في الأماكن المخصصة بس. شرارة جنب الوقود ممكن تعمل حريقة أو انفجار.'),
    H('trench', 'الحفرة', -16, 9.5, 4.6, 1.5, 'حفرة مفتوحة من غير حواجز ولا إضاءة', 'الحفرة عمقها طبيعي ومفيش مشكلة في الحواجز', 'الحفر لازمها حواجز صلبة وعلامات تحذير وإضاءة بالليل، والحفر الأعمق من 1.2 متر محتاج تدعيم ومخرج.'),
    H('ladder', 'السلم عند الكرفان', 23.4, 25, 3.3, 3.2, 'السلم متساند على برميل مش ثابت', 'السلم ألومنيوم', 'السلم يتحط على أرض ثابتة ومستوية، بنسبة 1 لـ 4، ويطلع متر فوق نقطة الوصول. ممنوع البراميل أو الصناديق تحته.'),
    H('excav', 'الحفار', -23.2, -1.4, 5, 2.6, 'عامل واقف جوه نطاق دوران الحفار', 'الحفار قديم', 'ممنوع حد يقف في نطاق دوران الحفار (Swing radius). المنطقة تتقفل والعامل يقف في مكان السواق يشوفه فيه.'),
    Sf('welder', 'عامل بيلحم', 16, -22.9, 3.3, 2.6, 'لحام من غير ماسك', 'مفيش طفاية جنبه', 'ده شغل آمن: لابس ماسك لحام وجوانتي، وفيه طفاية جنبه، والمنطقة عليها علامة.'),
    Sf('scaffold', 'عامل على السقالة', -24, -14.6, 5.5, 6.2, 'السقالة من غير درابزين', 'العامل مش لابس حزام أمان', 'ده شغل آمن: السقالة فيها درابزين ولوح أرضية، والعامل لابس حزام أمان متربط.'),
    Sf('pipes', 'كومة المواسير', 16, 20, 3.6, 2, 'المواسير ممكن تتدحرج', 'المواسير متستّفة عالي زيادة', 'التستيف ده آمن: هرمي، على عوارض خشب، وعليه خوابير (Chocks) تمنع التدحرج.'),
    Sf('fire', 'نقطة مكافحة الحريق', 11.5, 29.1, 3.3, 2.8, 'الطفايات مستخبية', 'مفيش علامة', 'دي نقطة حريق مظبوطة: طفايات ظاهرة وسهل الوصول ليها وعليها علامة واضحة.'),
    Sf('aid', 'الإسعافات الأولية', -11, 29.3, 3.3, 2.8, 'الشنطة بعيد عن البوابة', 'مفيش علامة', 'مكان الإسعافات مظبوط: قريب من البوابة ونقطة التجمع وعليه علامة خضرا واضحة.'),
  ];
  const HAZ = items.filter(i => i.hazard).length;
  const posOf = it => it.id === 'nohelmet' ? noHelmet.p.position : it;

  const spriteTex = (txt, bg) => cv(128, 128, (x) => { x.fillStyle = bg; x.beginPath(); x.arc(64, 64, 58, 0, 7); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 8; x.stroke(); x.fillStyle = '#fff'; x.font = '900 70px Cairo, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, 64, 70); });
  const qMark = new THREE.Sprite(new THREE.SpriteMaterial({ map: spriteTex('?', '#f59e0b'), depthTest: false })); qMark.scale.set(.9, .9, 1); qMark.visible = false; qMark.renderOrder = 10; scene.add(qMark);
  const okTex = spriteTex('✓', '#16a34a'), noTex = spriteTex('✗', '#dc2626');

  // ---------------- state ----------------
  let paused = true, over = false, hp = 100, gateOpen = false, gateAsked = false, t0 = 0, played = 0, found = 0, near = null;
  let yaw = 0, pitch = .42, camDist = 6.2, hurtCD = 0, hornCD = 0, lastMsg = 0;
  const keys = {};
  const joy = { id: null, ox: 0, oy: 0, x: 0, y: 0 }, look = { id: null, x: 0, y: 0 };

  function hud() {
    $('.w-hpbar i').style.width = Math.max(0, hp) + '%';
    $('.w-hpbar i').style.background = hp > 60 ? '#22c55e' : hp > 30 ? '#f59e0b' : '#ef4444';
    $('#w-count').textContent = `⚠️ ${found}/${HAZ}`;
  }
  function say(m, ms = 2600) { msgEl.innerHTML = m; msgEl.classList.add('on'); lastMsg = performance.now() + ms; }
  function hurt(n, why, tip) {
    if (hurtCD > 0 || over) return;
    hp -= n; hurtCD = 1.6; hud(); vig.classList.remove('hit'); void vig.offsetWidth; vig.classList.add('hit');
    sfx.bad && sfx.bad(); buzz([80, 40, 80]); say(`<b>${why}</b><br>${tip}`, 4200);
    if (hp <= 0) { hp = 0; hud(); die(why, tip); }
  }

  // ---------------- panels ----------------
  function showPanel(html) { panel.innerHTML = `<div class="w-card">${html}</div>`; panel.classList.add('on'); }
  function hidePanel() { panel.classList.remove('on'); panel.innerHTML = ''; }
  const HOWTO = `<ul class="w-how"><li>🕹️ <b>إيدك الشمال:</b> اسحب على الشمال عشان تمشي.</li><li>👀 <b>إيدك اليمين:</b> اسحب على اليمين عشان تلف الكاميرا.</li><li>🔍 لما تقرّب من حاجة تظهر <b>؟</b> فوقها، دوس <b>افحص</b> وقرّر: خطر ولا آمن؟</li><li>❤️ خلّي بالك من العربيات، والوقوف تحت الأحمال، والحفر… <b>إنت كمان ممكن تتصاب!</b></li></ul>`;
  function brief() {
    showPanel(`<div class="w-badge">🦺</div><h3>جولة التفتيش</h3>
      <p>إنت <b>مسؤول السلامة</b> في موقع إنشاءات. ادخل من البوابة، البس مهماتك، واعمل جولة تفتيش في الموقع.
      فيه <b>${HAZ} مخاطر</b> مستخبية وسط شغل العمال. افحص كل حاجة تشك فيها وقرّر صح.</p>${HOWTO}
      <button class="btn big" id="w-go">يلا نبدأ 🚀</button><button class="btn ghost w-sm" id="w-exit0">رجوع للقائمة</button>`);
    $('#w-go').onclick = () => { hidePanel(); paused = false; sfx.click && sfx.click(); say('امشي ناحية <b>البوابة</b> اللي قدامك 👆'); };
    $('#w-exit0').onclick = exit;
  }
  function gatePanel() {
    paused = true; gateAsked = true;
    const ids = ['helmet', 'goggles', 'earmuffs', 'gloves', 'vest', 'harness', 'boots', 'respirator'];
    const sel = new Set();
    showPanel(`<div class="w-badge">👮</div><h3>أمن البوابة</h3><p>«أهلًا! قبل ما تدخل الموقع لازم تلبس مهمات الوقاية الأساسية.» اختار اللي هتلبسه:</p>
      <div class="w-items">${ids.map(id => { const it = PPE_ITEMS.find(x => x.id === id); return `<button class="item" data-id="${id}"><svg viewBox="${it.box}">${OV[id]}</svg><span>${it.name}</span></button>`; }).join('')}</div>
      <p class="w-note" id="w-gmsg"></p><button class="btn big" id="w-enter">ادخل الموقع ✔</button>`);
    panel.querySelectorAll('.item').forEach(b => b.onclick = () => { const id = b.dataset.id; sel.has(id) ? sel.delete(id) : sel.add(id); b.classList.toggle('on', sel.has(id)); sfx.click && sfx.click(); });
    $('#w-enter').onclick = () => {
      const miss = ['helmet', 'vest', 'boots'].filter(x => !sel.has(x));
      if (miss.length) { sfx.bad && sfx.bad(); $('#w-gmsg').innerHTML = `🚫 الأمن رفض يدخّلك! ناقصك: <b>${miss.map(m => PPE_ITEMS.find(x => x.id === m).name).join('، ')}</b>`; return; }
      hidePanel(); setGear(); gateOpen = true; gateBar.x1 = gateBar.x2 = 999; paused = false; t0 = performance.now();
      sfx.ok && sfx.ok(); say('✅ تمام! <b>البوابة اتفتحت</b>. ابدأ جولتك ودوّر على المخاطر.', 3500);
    };
  }
  function inspect(it) {
    paused = true; qMark.visible = false; actBtn.classList.remove('on');
    const opts = shuffle(it.opts);
    showPanel(`<div class="w-badge">🔍</div><h3>${it.label}</h3><p>بُص كويس… إيه رأيك في اللي قدامك؟</p>
      <div class="w-opts">${opts.map((o, i) => `<button class="opt" data-i="${i}">${o}</button>`).join('')}</div><div id="w-fb"></div>`);
    panel.querySelectorAll('.opt').forEach(b => b.onclick = () => {
      if (it.done) return;
      const pick = opts[+b.dataset.i], good = pick === it.answer;
      it.done = true; it.correct = good; if (good && it.hazard) found++;
      panel.querySelectorAll('.opt').forEach(x => { if (opts[+x.dataset.i] === it.answer) x.classList.add('right'); });
      if (!good) b.classList.add('wrong');
      good ? (sfx.ok && sfx.ok()) : (sfx.bad && sfx.bad()); buzz(good ? 20 : [40, 30, 40]);
      const badge = new THREE.Sprite(new THREE.SpriteMaterial({ map: good ? okTex : noTex, depthTest: false })); badge.scale.set(.7, .7, 1); badge.renderOrder = 9;
      if (it.id === 'nohelmet') { badge.position.set(0, 2.5, 0); noHelmet.p.add(badge); } else { badge.position.set(it.x, it.y, it.z); scene.add(badge); }
      hud();
      $('#w-fb').innerHTML = `<div class="fb card ${good ? 'ok' : 'no'}"><b>${good ? (it.hazard ? '✔ صح! رصدت خطر 👏' : '✔ صح! ده شغل آمن') : (it.hazard ? '✖ لأ، ده خطر!' : '✖ لأ، ده كان آمن')}</b><p>${it.tip}</p><button class="btn" id="w-cont">كمّل الجولة</button></div>`;
      $('#w-cont').onclick = () => { hidePanel(); paused = false; sfx.click && sfx.click(); const fx = good && it.hazard && FIX[it.id]; if (fx) { fx.f(); say(`🛠️ <b>اتصلّح:</b> ${fx.t}`, 3200); } checkEnd(); };
    });
  }
  function checkEnd() {
    const left = items.filter(i => !i.done).length;
    if (found === HAZ || !left) finishRound(false);
    else if (found && found % 3 === 0) say(`🔥 شغل عالي! فاضل <b>${HAZ - found}</b> مخاطر`);
  }
  function pauseMenu() {
    if (over) return;
    paused = true;
    showPanel(`<div class="w-badge">⏸</div><h3>استراحة</h3><p>رصدت <b>${found}</b> من ${HAZ} مخاطر · صحتك ${Math.round(hp)}%</p>${HOWTO}
      <button class="btn big" id="w-res">كمّل الجولة ▶</button>
      <div class="w-row"><button class="btn ghost" id="w-fin">إنهاء وعرض التقرير</button><button class="btn ghost" id="w-ex">خروج</button></div>`);
    $('#w-res').onclick = () => { hidePanel(); paused = !gateOpen && gateAsked ? false : false; sfx.click && sfx.click(); };
    $('#w-fin').onclick = () => finishRound(false);
    $('#w-ex').onclick = exit;
  }
  function die(why, tip) {
    over = true; paused = true;
    showPanel(`<div class="w-badge">🚑</div><h3>اتصبت!</h3><p><b>${why}</b><br>${tip}</p><p class="w-note">مسؤول السلامة لازم يحمي نفسه الأول عشان يقدر يحمي غيره.</p><button class="btn big" id="w-rep">التقرير</button>`);
    $('#w-rep').onclick = () => finishRound(true);
  }
  function finishRound(dead) {
    over = true;
    const judged = items.filter(i => i.done && i.correct).length;
    let score = (judged / items.length) * .8 + (hp / 100) * .2;
    if (dead) score *= .5;
    const learn = items.map(i => ({ ok: !!(i.done && i.correct), t: (i.hazard ? '⚠️ ' : '✅ ') + i.label + (i.done ? '' : ' (مافحصتهوش)'), tip: i.tip }));
    stop(); onEnd(Math.min(1, score), learn);
  }
  function exit() { stop(); onExit(); }

  // ---------------- input ----------------
  const stage = $('.w-stage'), joyEl = $('.w-joy'), knob = $('.w-joy i');
  stage.style.touchAction = 'none';
  const pd = e => {
    if (paused) return;
    if (e.clientX < innerWidth * .45 && joy.id === null) { joy.id = e.pointerId; joy.ox = e.clientX; joy.oy = e.clientY; joy.x = joy.y = 0; joyEl.style.left = (e.clientX - 60) + 'px'; joyEl.style.top = (e.clientY - 60) + 'px'; joyEl.classList.add('on'); knob.style.transform = ''; }
    else if (look.id === null) { look.id = e.pointerId; look.x = e.clientX; look.y = e.clientY; }
  };
  const pm = e => {
    if (e.pointerId === joy.id) { let dx = e.clientX - joy.ox, dy = e.clientY - joy.oy; const l = Math.hypot(dx, dy); if (l > 55) { dx *= 55 / l; dy *= 55 / l; } joy.x = dx / 55; joy.y = dy / 55; knob.style.transform = `translate(${dx}px,${dy}px)`; }
    else if (e.pointerId === look.id) { yaw -= (e.clientX - look.x) * .0065; pitch = Math.min(1.15, Math.max(.08, pitch + (e.clientY - look.y) * .004)); look.x = e.clientX; look.y = e.clientY; }
  };
  const pu = e => { if (e.pointerId === joy.id) { joy.id = null; joy.x = joy.y = 0; joyEl.classList.remove('on'); } if (e.pointerId === look.id) look.id = null; };
  stage.addEventListener('pointerdown', pd); window.addEventListener('pointermove', pm); window.addEventListener('pointerup', pu); window.addEventListener('pointercancel', pu);
  const kd = e => { keys[e.code] = true; }, ku = e => { keys[e.code] = false; };
  window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
  actBtn.onclick = () => { if (near && !paused) inspect(near); };
  $('.w-pause').onclick = pauseMenu;

  function resize() { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
  window.addEventListener('resize', resize); resize();

  // ---------------- collision ----------------
  function collide(p, r = .38) {
    for (const c of colliders) {
      const cx = Math.max(c.x1, Math.min(p.x, c.x2)), cz = Math.max(c.z1, Math.min(p.z, c.z2));
      const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
      if (d < r) {
        if (d > 1e-4) { p.x = cx + dx / d * r; p.z = cz + dz / d * r; }
        else { const o = [p.x - c.x1, c.x2 - p.x, p.z - c.z1, c.z2 - p.z], m = Math.min(...o); if (m === o[0]) p.x = c.x1 - r; else if (m === o[1]) p.x = c.x2 + r; else if (m === o[2]) p.z = c.z1 - r; else p.z = c.z2 + r; }
      }
    }
    p.x = Math.max(-58, Math.min(58, p.x)); p.z = Math.max(-44.4, Math.min(60, p.z));
  }

  // ---------------- minimap ----------------
  const mapC = $('.w-map').getContext('2d'), MS = 240 / 104, mx = x => (x + 52) * MS, mz = z => (z + 49) * MS;
  function drawMap() {
    const c = mapC; c.clearRect(0, 0, 240, 240);
    c.fillStyle = 'rgba(214,184,138,.92)'; c.fillRect(0, 0, 240, 240);
    c.fillStyle = 'rgba(138,143,153,.95)'; c.fillRect(0, mz(47), 240, 240);
    c.strokeStyle = '#1e40af'; c.lineWidth = 3; c.strokeRect(mx(-40), mz(-45), 80 * MS, 80 * MS);
    c.fillStyle = '#5b6270'; [[4, 5, 6], [-6, 5, -4]].forEach(() => {}); c.fillRect(mx(4), mz(-16), 4 * MS, 42 * MS); c.fillRect(mx(-6), mz(-16), 4 * MS, 42 * MS); c.fillRect(mx(-6), mz(22), 14 * MS, 4 * MS); c.fillRect(mx(-6), mz(-16), 14 * MS, 4 * MS); c.fillRect(mx(-4), mz(26), 8 * MS, 22 * MS);
    c.fillStyle = '#9ca3af'; c.fillRect(mx(-34.3), mz(-36.3), 20.6 * MS, 20.6 * MS);
    c.fillStyle = '#2563eb'; c.fillRect(mx(24), mz(23.8), 6 * MS, 2.4 * MS);
    c.fillStyle = '#15803d'; c.fillRect(mx(23.5), mz(-.8), 3 * MS, 1.6 * MS);
    c.fillStyle = '#1c140c'; c.fillRect(mx(-20), mz(8), 8 * MS, 3 * MS);
    c.fillStyle = gateOpen ? '#22c55e' : '#ef4444'; c.fillRect(mx(-5), mz(35) - 2, 10 * MS, 4);
    for (const n of npcs) if (n.kind === 'walk' || n.kind === 'pose') { const p = n.p.getWorldPosition(tmp); c.fillStyle = '#fff'; c.beginPath(); c.arc(mx(p.x), mz(p.z), 2.2, 0, 7); c.fill(); }
    c.fillStyle = '#ef4444'; for (const g of [truck, fork]) { c.beginPath(); c.arc(mx(g.position.x), mz(g.position.z), 4, 0, 7); c.fill(); }
    c.font = '900 13px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const it of items) if (it.done) { const p = posOf(it); c.fillStyle = it.correct ? '#16a34a' : '#dc2626'; c.beginPath(); c.arc(mx(p.x), mz(p.z), 6, 0, 7); c.fill(); c.fillStyle = '#fff'; c.fillText(it.correct ? '✓' : '✗', mx(p.x), mz(p.z) + 1); }
    const px = mx(player.position.x), pz = mz(player.position.z);
    c.save(); c.translate(px, pz); c.rotate(-player.rotation.y + Math.PI); c.fillStyle = '#facc15'; c.strokeStyle = '#111'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -9); c.lineTo(6, 7); c.lineTo(0, 3); c.lineTo(-6, 7); c.closePath(); c.fill(); c.stroke(); c.restore();
  }

  // ---------------- loop ----------------
  const tmp = new THREE.Vector3(), camT = new THREE.Vector3(), camP = new THREE.Vector3(), camDir = new THREE.Vector3(), ray = new THREE.Raycaster();
  let last = performance.now(), raf = 0, mapT = 0, T = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - last) / 1000); last = now; T += dt;
    if (lastMsg && now > lastMsg) { msgEl.classList.remove('on'); lastMsg = 0; }

    // ambient animation (always)
    for (const s of sparks) { const on = !s.off && Math.random() < .55; s.s.visible = on; if (on) s.s.position.set(s.x + (Math.random() - .5) * .5, s.y + Math.random() * .4, s.z + (Math.random() - .5) * .5); }
    for (const e of exhaust) { e.t = (e.t + dt * .5) % 1; e.s.position.set(24 + e.t * .4, 2.6 + e.t * 2, -.4); e.s.scale.setScalar(.6 + e.t * 2); e.s.material.opacity = .45 * (1 - e.t); }
    for (const e of puffs) { e.t = (e.t + dt * .4) % 1; smoker.userData.arms[1].getWorldPosition(tmp); e.s.position.set(26.75 + Math.sin(e.t * 6) * .05, 1.85 + e.t * .9, 6.85); e.s.scale.setScalar(.8 + e.t * 2.5); e.s.material.opacity = .5 * (1 - e.t); }
    glow.material.color.setHex(Math.sin(T * 5) > 0 ? 0xff5500 : 0xffaa33);
    beacon.visible = Math.sin(T * 10) > 0;
    drum.rotation.y += dt * 2;
    swing.rotation.z = Math.sin(T * .7) * .025; swing.rotation.x = Math.sin(T * .5) * .02;
    upper.rotation.y = Math.sin(T * .55) * 1.25; boom.rotation.x = -.55 + Math.sin(T * 1.1) * .15;
    for (const n of npcs) {
      if (n.kind === 'pose') { poses[n.pose](n.p, T); continue; }
      if (n.kind === 'go') { const p = n.p.position, dx = n.to[0] - p.x, dz = n.to[1] - p.z, d = Math.hypot(dx, dz);
        if (d < .15) { n.kind = 'pose'; n.pose = n.after; if (n.face != null) n.p.rotation.y = n.face; animeStill(n.p, 1); continue; }
        const st = Math.min(d, 1.3 * dt); p.x += dx / d * st; p.z += dz / d * st; const ty = Math.atan2(dx, dz); n.p.rotation.y += Math.atan2(Math.sin(ty - n.p.rotation.y), Math.cos(ty - n.p.rotation.y)) * Math.min(1, dt * 8); walkAnim(n.p, dt, 1.3); continue; }
      const [tx, tz] = n.path[n.i], p = n.p.position, dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
      if (d < .2) { if (n.loop) n.i = (n.i + 1) % n.path.length; else { if (n.i + n.dir >= n.path.length || n.i + n.dir < 0) n.dir *= -1; n.i += n.dir; } }
      else { const s = Math.min(d, n.speed * dt); p.x += dx / d * s; p.z += dz / d * s; const ty = Math.atan2(dx, dz); n.p.rotation.y += Math.atan2(Math.sin(ty - n.p.rotation.y), Math.cos(ty - n.p.rotation.y)) * Math.min(1, dt * 8); walkAnim(n.p, dt, n.speed); }
    }
    { // truck
      const [tx, tz] = truckN.path[truckN.i], p = truck.position, dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
      if (d < .3) truckN.i = (truckN.i + 1) % truckN.path.length;
      else { const s = Math.min(d, truckN.speed * dt); p.x += dx / d * s; p.z += dz / d * s; const ty = Math.atan2(dx, dz); truck.rotation.y += Math.atan2(Math.sin(ty - truck.rotation.y), Math.cos(ty - truck.rotation.y)) * Math.min(1, dt * 3); }
    }
    { forkN.x += forkN.dir * dt * 2.2; if (forkN.x > 24) { forkN.x = 24; forkN.dir = -1; } if (forkN.x < 14.5) { forkN.x = 14.5; forkN.dir = 1; } fork.position.set(forkN.x, 0, 15); fork.rotation.y = forkN.dir > 0 ? Math.PI / 2 : -Math.PI / 2; }
    arm.rotation.z += ((gateOpen ? 1.45 : 0) - arm.rotation.z) * Math.min(1, dt * 2.5);

    if (!paused && !over) {
      // player movement
      let ix = joy.x, iy = joy.y;
      if (keys.KeyW || keys.ArrowUp) iy = -1; if (keys.KeyS || keys.ArrowDown) iy = 1; if (keys.KeyA || keys.ArrowLeft) ix = -1; if (keys.KeyD || keys.ArrowRight) ix = 1;
      if (keys.KeyQ) yaw += dt * 2; if (keys.KeyE) yaw -= dt * 2;
      const mag = Math.min(1, Math.hypot(ix, iy));
      if (mag > .08) {
        const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
        let vx = fx * -iy + rx * ix, vz = fz * -iy + rz * ix; const l = Math.hypot(vx, vz) || 1; vx /= l; vz /= l;
        const sp = (mag > .85 ? 5.2 : 2.6 + mag * 2) * dt;
        player.position.x += vx * sp; player.position.z += vz * sp;
        const ty = Math.atan2(vx, vz); player.rotation.y += Math.atan2(Math.sin(ty - player.rotation.y), Math.cos(ty - player.rotation.y)) * Math.min(1, dt * 12);
        walkAnim(model, dt, sp / dt);
      } else animeStill(model, dt);
      collide(player.position);
      if (!gateOpen && !gateAsked && player.position.z < 41 && Math.abs(player.position.x) < 7) gatePanel();
      if (gateAsked && !gateOpen && player.position.z > 43) gateAsked = false;
      if (gateOpen) $('#w-time').textContent = new Date(performance.now() - t0).toISOString().substr(14, 5);

      // dangers
      hurtCD = Math.max(0, hurtCD - dt); hornCD = Math.max(0, hornCD - dt);
      const pp = player.position;
      const dT = Math.hypot(pp.x - truck.position.x, pp.z - truck.position.z);
      if (dT < 9 && hornCD <= 0) { hornCD = 3; SND.play('horn_truck', truck, { vol: .9, ref: 6 }); }
      if (dT < 2.3) { hurt(40, 'اتخبطت من عربية النقل! 🚚', 'امشي في ممر المشاة الأصفر وبص يمين وشمال قبل ما تعدّي الطريق.'); pp.x += (pp.x - truck.position.x) / dT * 2; pp.z += (pp.z - truck.position.z) / dT * 2; }
      if (Math.hypot(pp.x - fork.position.x, pp.z - fork.position.z) < 1.7) hurt(30, 'الكلارك خبطك! 🚜', 'ابعد عن مسار الكلارك، وخلّي السواق يشوفك (Eye contact) قبل ما تعدّي.');
      let warn = '';
      if (Math.hypot(pp.x - 4, pp.z + 30) < 3) { warn = '⚠️ إنت واقف تحت حمل متعلّق! ابعد فورًا'; if (Math.random() < dt * 1.2) hurt(25, 'حاجة وقعت من الحمل المتعلّق! 🧱', 'ماتقفش أبدًا تحت الأحمال المرفوعة، حتى لو لثواني.'); }
      const dE = Math.hypot(pp.x - exc.position.x, pp.z - exc.position.z);
      if (dE < 5.6) { warn = '⚠️ إنت جوه نطاق دوران الحفار!'; if (Math.random() < dt * 1.3) hurt(30, 'دراع الحفار خبطك! 🏗️', 'نطاق دوران الحفار منطقة ممنوعة. اقف بعيد في مكان السواق يشوفك فيه.'); }
      if (pp.x > TRENCH.x1 && pp.x < TRENCH.x2 && pp.z > TRENCH.z1 && pp.z < TRENCH.z2) { hurtCD = 0; hurt(30, 'وقعت في الحفرة! 🕳️', 'الحفرة كان لازم يبقى حواليها حواجز. وإنت كمسؤول سلامة بص قدامك وإنت ماشي.'); pp.z = TRENCH.z2 + .8; }
      if (Math.hypot(pp.x - 21, pp.z - 3) < 1.4 && Math.random() < dt * .8) hurt(15, 'اتزحلقت على الزيت! 🛢️', 'الانسكاب لازم يتنضّف فورًا ويتعلّم بعلامة.');
      warnEl.textContent = warn; warnEl.classList.toggle('on', !!warn);

      // nearest inspectable
      near = null; let best = 1e9;
      if (gateOpen) for (const it of items) { if (it.done) continue; const p = posOf(it), d = Math.hypot(pp.x - p.x, pp.z - p.z); if (d < it.r && d < best) { best = d; near = it; } }
      if (near) { const p = posOf(near); qMark.position.set(p.x, near.y + Math.sin(T * 4) * .12, p.z); }
      qMark.visible = !!near; actBtn.classList.toggle('on', !!near);
    }

    // camera follow
    camT.set(player.position.x, 1.55, player.position.z);
    const cd = camDist * Math.cos(pitch);
    camP.set(camT.x + Math.sin(yaw) * cd, camT.y + camDist * Math.sin(pitch), camT.z + Math.cos(yaw) * cd);
    if (camP.y < .4) camP.y = .4;
    camDir.subVectors(camP, camT); const full = camDir.length(); camDir.normalize();
    ray.set(camT, camDir); ray.far = full;
    const hit = ray.intersectObjects(occ, false)[0];
    if (hit) camP.copy(camT).addScaledVector(camDir, Math.max(.6, hit.distance - .35));
    camera.position.lerp(camP, Math.min(1, dt * 10)); camera.lookAt(camT);
    sun.position.set(player.position.x + 25, 45, player.position.z + 18); sun.target.position.copy(player.position);

    if ((mapT += dt) > .1) { mapT = 0; drawMap(); }
    updSnd(dt);
    animeLOD(camera, dt);
    renderer.render(scene, camera);
  }
  // ---- real recorded sounds (audio.js, snd/*.mp3) ----
  const SND = makeSound({ THREE, ac: o.audio || (() => null), v: '?v=39' });
  SND.load(['vox', 'horn_truck', 'steps', 'hammer']);
  SND.loop('site_amb', null, { vol: .3 }); SND.loop('wind', null, { vol: .15 });
  SND.loop('loader', truck, { vol: .7, rate: .8, ref: 5, max: 60 }); SND.loop('eng_idle', fork, { vol: .55, rate: 1.3, ref: 4, max: 45 }); SND.loop('backup', fork, { vol: .45, ref: 4, max: 40 });
  SND.loop('excavator', exc, { vol: .7, ref: 5, max: 60 }); SND.loop('generator', { x: 25, y: 1, z: 0 }, { vol: .75, ref: 3, max: 45 });
  SND.loop('weld', { x: 16, y: 1, z: -22.9 }, { vol: .5, ref: 2.5, max: 35 }); SND.loop('crane', swing, { vol: .45, ref: 8, max: 80 });
  SND.loop('compactor', { x: -9.6, y: 1, z: -22 }, { vol: .35, rate: .7, ref: 3, max: 35 });
  let stepK = -1; const hamK = new Map();
  const VOICE = makeVoice(SND, '?v=39');
  const LIFE = makeLife({ THREE, scene, SND, VOICE, people: () => npcs.map(n => n.p), me: () => player, busy: () => paused || !gateOpen });
  function updSnd(dt) {
    LIFE.update(dt);
    for (const n of npcs) if (n.pose === 'hammer') { const k = Math.floor((T * 7 + n.p.userData.ph - Math.PI / 2) / (Math.PI * 2)), was = hamK.get(n); if (was != null && was !== k) SND.play('hammer', n.p, { vol: .45, ref: 3, max: 35, rate: .95 + Math.random() * .15, y: 1.4 }); hamK.set(n, k); }
    if (model.userData.mv) { const sk = Math.floor(model.userData.ph / Math.PI); if (sk !== stepK) { if (stepK >= 0) SND.play('steps', null, { offset: (sk % 8) * .35, dur: .33, vol: .45 }); stepK = sk; } } else stepK = -1;
    SND.duck(paused ? .3 : 1); SND.update(camera, dt);
  }
  hud(); brief(); raf = requestAnimationFrame(frame);

  // ---------------- teardown ----------------
  function stop() {
    cancelAnimationFrame(raf); SND.stop(); LIFE.stop();
    stage.removeEventListener('pointerdown', pd); window.removeEventListener('pointermove', pm); window.removeEventListener('pointerup', pu); window.removeEventListener('pointercancel', pu);
    window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); window.removeEventListener('resize', resize);
    scene.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    Object.values(MC).forEach(m => { if (m.map) m.map.dispose(); m.dispose(); });
    renderer.dispose(); renderer.forceContextLoss && renderer.forceContextLoss();
    root.remove(); document.body.classList.remove('in-world');
  }
  return {
    stop,
    _dbg: { fix: id => (id ? [FIX[id]] : Object.values(FIX)).forEach(f => f.f()), cam: (x, z) => { player.position.set(x, 0, z); } },
    back() { if (panel.classList.contains('on')) { if (over) return true; if ($('#w-res')) { $('#w-res').click(); return true; } return true; } pauseMenu(); return true; },
  };
}
