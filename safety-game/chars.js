// Anime-style people for the 3D stages (solar.js, world.js).
// Toon shading (3-step gradient) + black outlines (inverted hull) + big anime eyes and spiky hair.
// animePerson(THREE, opts) → Group with userData {legs, knees, arms, head, hair}. Head group is scaled 1.25
// (anime proportions); things added to userData.head later scale with it.
let K = null;
const ALL = []; let lodT = 0; const V = { x: 0, y: 0, z: 0 };
function kit(THREE) {
  if (K && K.T === THREE) return K;
  const grad = new THREE.DataTexture(new Uint8Array([95, 95, 95, 255, 185, 185, 185, 255, 255, 255, 255, 255]), 3, 1);
  grad.minFilter = grad.magFilter = THREE.NearestFilter; grad.needsUpdate = true;
  const MC = {}, G = {};
  const toon = c => MC[c] || (MC[c] = new THREE.MeshToonMaterial({ color: c, gradientMap: grad }));
  const flat = c => MC['f' + c] || (MC['f' + c] = new THREE.MeshBasicMaterial({ color: c }));
  const LINE = new THREE.MeshBasicMaterial({ color: 0x14110f, side: THREE.BackSide });
  const geo = (k, f) => G[k] || (G[k] = f());
  K = { T: THREE, toon, flat, LINE, geo, grad, F: {} };
  return K;
}
const HAIR = [0x16110d, 0x1f150e, 0x2a1a10, 0x0f0f14, 0x3b2414];
const EYES = [0x4a2c17, 0x3b2414, 0x5a3a1c, 0x1c2b3a, 0x4a2c17];
const hex = c => '#' + c.toString(16).padStart(6, '0');
// anime face painted on the head sphere (front = u .25, equator = v .5; ~494 px per unit across, 479 down)
function faceMat(THREE, k, skin, eyeC, hairC, mask) {
  const key = 'face' + skin + eyeC + hairC + mask; if (k.F[key]) return k.F[key];
  const W = 512, H = 256, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d');
  const X = u => W * .25 + u * 494, Y = v => H * .5 - v * 479, R = r => r * 486;
  x.fillStyle = hex(skin); x.fillRect(0, 0, W, H);
  const ell = (cx, cy, rx, ry, f) => { x.beginPath(); x.ellipse(X(cx), Y(cy), R(rx), R(ry), 0, 0, 7); x.fillStyle = f; x.fill(); };
  for (const s of [-1, 1]) {
    const ex = s * .066, ey = -.035;
    ell(s * .1, -.09, .03, .014, 'rgba(255,110,130,.35)');                                  // blush
    ell(ex, ey, .04, .057, '#ffffff');                                                       // white
    const g = x.createLinearGradient(0, Y(ey + .045), 0, Y(ey - .045)); g.addColorStop(0, '#0d0907'); g.addColorStop(.45, hex(eyeC)); g.addColorStop(1, '#c8894e');
    x.beginPath(); x.ellipse(X(ex - s * .002), Y(ey - .004), R(.033), R(.05), 0, 0, 7); x.fillStyle = g; x.fill();   // iris
    ell(ex - s * .002, ey - .006, .017, .027, '#0a0706');                                    // pupil
    ell(ex + s * .012 - .004, ey + .018, .013, .014, '#ffffff');                              // big shine
    ell(ex - s * .012, ey - .026, .005, .005, 'rgba(255,255,255,.9)');                        // small shine
    x.lineCap = 'round'; x.strokeStyle = '#120d0b'; x.lineWidth = R(.011);                   // upper lash + flick
    x.beginPath(); x.moveTo(X(ex - s * .04), Y(ey + .028)); x.quadraticCurveTo(X(ex), Y(ey + .062), X(ex + s * .044), Y(ey + .036)); x.lineTo(X(ex + s * .054), Y(ey + .03)); x.stroke();
    x.lineWidth = R(.004); x.beginPath(); x.moveTo(X(ex - s * .022), Y(ey - .05)); x.quadraticCurveTo(X(ex), Y(ey - .056), X(ex + s * .024), Y(ey - .048)); x.stroke();
    x.strokeStyle = hex(hairC); x.lineWidth = R(.011);                                       // brow
    x.beginPath(); x.moveTo(X(ex - s * .03), Y(ey + .078)); x.quadraticCurveTo(X(ex), Y(ey + .092), X(ex + s * .036), Y(ey + .084)); x.stroke();
  }
  if (!mask) {
    x.strokeStyle = 'rgba(120,60,40,.55)'; x.lineWidth = R(.005); x.beginPath(); x.moveTo(X(.004), Y(-.062)); x.lineTo(X(-.004), Y(-.075)); x.stroke();   // nose
    x.strokeStyle = '#6b2a1e'; x.lineWidth = R(.007); x.beginPath(); x.moveTo(X(-.022), Y(-.105)); x.quadraticCurveTo(X(0), Y(-.118), X(.022), Y(-.105)); x.stroke(); // smile
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return (k.F[key] = new THREE.MeshToonMaterial({ color: 0xffffff, map: t, gradientMap: k.grad }));
}

export function animePerson(THREE, o = {}) {
  const { shirt = 0x3b6ea8, pants = 0x2b3546, skin = 0xc68a62, helmet = 0xffc21a, vest = 0xd4f000, mask = false, ear = false, gloves = false, harness = false, shield = false, addEar } = o;
  const k = kit(THREE), g = new THREE.Group(), legs = [], knees = [], arms = [], ols = [];
  const hi = (Math.random() * HAIR.length) | 0, hairC = o.hairC ?? HAIR[hi], eyeC = o.eyeC ?? EYES[hi];
  const add = (geom, c, x, y, z, parent, line = .022, shadow = true, m) => {
    const me = new THREE.Mesh(geom, m || k.toon(c)); me.position.set(x, y, z); me.castShadow = shadow; parent.add(me);
    if (line) { if (!geom.boundingBox) geom.computeBoundingBox(); const bb = geom.boundingBox, ol = new THREE.Mesh(geom, k.LINE);
      ol.scale.set(1 + line / Math.max(.01, (bb.max.x - bb.min.x) / 2), 1 + line / Math.max(.01, (bb.max.y - bb.min.y) / 2), 1 + line / Math.max(.01, (bb.max.z - bb.min.z) / 2)); me.add(ol); ols.push(ol); }
    return me;
  };
  const cap = (r, l) => k.geo('c' + r + l, () => { const q = new THREE.CapsuleGeometry(r, l, 3, 8); q.computeBoundingSphere(); return q; });
  const sph = (r, a = 12, b = 9) => k.geo('s' + r + a + b, () => { const q = new THREE.SphereGeometry(r, a, b); q.computeBoundingSphere(); return q; });
  const bx = (w, h, d) => k.geo('b' + w + h + d, () => { const q = new THREE.BoxGeometry(w, h, d); q.computeBoundingSphere(); return q; });
  const cyl = (a, b, h, n = 10) => k.geo('y' + a + b + h + n, () => { const q = new THREE.CylinderGeometry(a, b, h, n); q.computeBoundingSphere(); return q; });
  const cone = (r, h) => k.geo('k' + r + h, () => { const q = new THREE.ConeGeometry(r, h, 6); q.computeBoundingSphere(); return q; });

  // legs (hip + knee joints), boots
  for (const s of [-1, 1]) {
    const p = new THREE.Group(); p.position.set(s * .11, .92, 0); g.add(p);
    add(cap(.085, .3), pants, 0, -.22, 0, p);
    const kn = new THREE.Group(); kn.position.set(0, -.44, 0); p.add(kn);
    add(cap(.078, .28), pants, 0, -.2, 0, kn);
    add(bx(.17, .12, .28), 0x2b1d12, 0, -.42, .04, kn, .018);
    legs.push(p); knees.push(kn);
  }
  // torso: tapered (wider shoulders), belt
  add(cyl(.25, .2, .62, 10), shirt, 0, 1.24, 0, g).scale.z = .62;
  add(cyl(.205, .205, .07, 10), 0x1f2937, 0, .95, 0, g, 0).scale.z = .66;
  if (vest) {
    const v = add(cyl(.262, .225, .44, 10), vest, 0, 1.28, 0, g, 0); v.scale.z = .66;
    for (const y of [1.19, 1.34]) { const st = add(cyl(.266 - (y - 1.06) * .06, .266 - (y - 1.06) * .06, .045, 10), 0xeef2f7, 0, y, 0, g, 0, false, k.flat(0xeef2f7)); st.scale.z = .67; }
  }
  if (harness) { for (const s of [-1, 1]) add(bx(.06, .6, .02), 0xdc2626, s * .11, 1.26, .16, g, 0); add(bx(.44, .06, .34), 0xdc2626, 0, 1.02, 0, g, 0); }
  // arms (shoulder pivots), hands
  for (const s of [-1, 1]) {
    const p = new THREE.Group(); p.position.set(s * .3, 1.5, 0); g.add(p);
    add(cap(.068, .4), shirt, 0, -.25, 0, p);
    add(sph(.07, 10, 8), gloves ? 0xf59e0b : skin, 0, -.58, 0, p, .015);
    arms.push(p);
  }
  add(cyl(.06, .07, .14, 8), skin, 0, 1.6, 0, g, 0);

  // head (anime proportions)
  const head = new THREE.Group(); head.position.set(0, 1.79, 0); head.scale.setScalar(1.25); g.add(head);
  const face = add(sph(.17, 20, 14), skin, 0, 0, 0, head, .012, true, faceMat(THREE, k, skin, eyeC, hairC, mask)); face.scale.set(1, 1.04, .96);
  add(k.geo('chin', () => { const q = new THREE.ConeGeometry(.1, .09, 10); q.computeBoundingSphere(); return q; }), skin, 0, -.13, .045, head, 0).rotation.x = Math.PI;
  for (const s of [-1, 1]) { const e = add(sph(.03, 8, 6), skin, s * .168, -.01, 0, head, 0); e.scale.set(.5, 1, .8); }
  if (mask) add(bx(.26, .11, .18), 0x64748b, 0, -.095, .07, head, .01);
  // hair: bangs always (peek under the helmet), spiky top/back only without a helmet
  const bangs = new THREE.Group(); head.add(bangs);
  if (helmet == null) for (let i = -2; i <= 2; i++) { const c = add(cone(.04, .11), hairC, i * .045, .1 - Math.abs(i) * .008, .135 - Math.abs(i) * .02, bangs, 0); c.rotation.set(Math.PI - .5, 0, i * .25); }
  let hair = null;
  if (helmet == null) {
    hair = new THREE.Group(); head.add(hair);
    const cap0 = add(k.geo('hcap', () => { const q = new THREE.SphereGeometry(.182, 14, 9, 0, Math.PI * 2, 0, Math.PI / 1.9); q.computeBoundingSphere(); return q; }), hairC, 0, .015, -.012, hair, .012);
    cap0.rotation.x = -.18;
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2, c = add(cone(.05, .13), hairC, Math.sin(a) * .13, .1, Math.cos(a) * .13 - .02, hair, 0); c.rotation.set(Math.cos(a) * .9 - .1, 0, -Math.sin(a) * .9); }
    for (const [x, z, rx] of [[0, -.02, -.25], [-.06, .03, -.1], [.06, .01, .1]]) { const c = add(cone(.045, .14), hairC, x, .19, z, hair, 0); c.rotation.set(rx, 0, x * 4); }
  } else {
    add(k.geo('hel', () => { const q = new THREE.SphereGeometry(.195, 16, 9, 0, Math.PI * 2, 0, Math.PI / 2); q.computeBoundingSphere(); return q; }), helmet, 0, .06, 0, head, .012);
    add(cyl(.25, .25, .03, 18), helmet, 0, .07, .02, head, .01);
    add(bx(.04, .09, .3), helmet, 0, .22, 0, head, 0, false);
  }
  if (shield) add(bx(.3, .3, .08), 0x1f2937, 0, 0, .19, head, .01);
  if (ear && addEar) addEar(head);
  g.traverse(m => { if (m.isMesh && m.material !== k.LINE) m.receiveShadow = false; });
  g.userData = { legs, knees, arms, head, hair, ph: Math.random() * 6 }; g.userData.ol = ols; g.userData.olOn = true; ALL.push(g);
  return g;
}
// helmet added later to a person (solar addHelmet)
export function animeHelmet(THREE, p, color) {
  const k = kit(THREE), head = p.userData.head; if (p.userData.hair) p.userData.hair.visible = false;
  const a = new THREE.Mesh(new THREE.SphereGeometry(.195, 16, 9, 0, Math.PI * 2, 0, Math.PI / 2), k.toon(color)); a.position.set(0, .06, 0); a.castShadow = true; head.add(a);
  const b = new THREE.Mesh(new THREE.CylinderGeometry(.25, .25, .03, 18), k.toon(color)); b.position.set(0, .07, .02); head.add(b);
  const c = new THREE.Mesh(new THREE.BoxGeometry(.04, .09, .3), k.toon(color)); c.position.set(0, .22, 0); head.add(c);
}
// outlines only near the camera (fewer draw calls on phones); call every frame, works every 0.3 s
export function animeLOD(cam, dt, d = 22) {
  lodT -= dt; if (lodT > 0) return; lodT = .3;
  for (let i = ALL.length - 1; i >= 0; i--) { const g = ALL[i]; if (!g.parent) { if (!g.userData.keep) ALL.splice(i, 1); continue; }
    g.getWorldPosition(V.v || (V.v = cam.position.clone())); const on = V.v.distanceTo(cam.position) < d;
    if (on !== g.userData.olOn) { g.userData.olOn = on; for (const o of g.userData.ol) o.visible = on; } }
}
