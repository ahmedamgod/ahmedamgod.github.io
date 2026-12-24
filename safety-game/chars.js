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
  const toon = c => MC[c] || (MC[c] = new THREE.MeshLambertMaterial({ color: c }));   // name kept; realistic lit material (no toon steps)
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
function faceMat(THREE, k, skin, eyeC, hairC, mask, stache) {
  const key = 'face' + skin + eyeC + hairC + mask + stache; if (k.F[key]) return k.F[key];
  const W = 512, H = 256, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d');
  const X = u => W * .25 + u * 494, Y = v => H * .5 - v * 479, R = r => r * 486;
  const sk = hex(skin); x.fillStyle = sk; x.fillRect(0, 0, W, H);
  const shade = (cx, cy, rx, ry, c) => { const g = x.createRadialGradient(X(cx), Y(cy), 0, X(cx), Y(cy), R(Math.max(rx, ry))); g.addColorStop(0, c); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.save(); x.translate(X(cx), Y(cy)); x.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry)); x.translate(-X(cx), -Y(cy)); x.fillStyle = g; x.fillRect(0, 0, W, H); x.restore(); };
  const ell = (cx, cy, rx, ry, f) => { x.beginPath(); x.ellipse(X(cx), Y(cy), R(rx), R(ry), 0, 0, 7); x.fillStyle = f; x.fill(); };
  shade(0, -.13, .12, .06, 'rgba(70,35,20,.22)');                                           // jaw shadow
  shade(0, .16, .2, .05, 'rgba(60,30,15,.12)');                                             // forehead / hairline
  for (const s of [-1, 1]) {
    const ex = s * .062, ey = .012;
    shade(ex, ey + .004, .05, .03, 'rgba(60,30,20,.3)');                                     // eye socket
    x.save(); x.beginPath(); x.ellipse(X(ex), Y(ey), R(.03), R(.0125), 0, 0, 7); x.clip();     // almond eye
    x.fillStyle = '#efe6dc'; x.fillRect(0, 0, W, H);
    ell(ex - s * .002, ey, .013, .013, hex(eyeC)); ell(ex - s * .002, ey, .0065, .0065, '#0b0807'); ell(ex - s * .002 + .004, ey + .005, .003, .003, 'rgba(255,255,255,.8)');
    x.fillStyle = 'rgba(40,20,12,.35)'; x.fillRect(X(ex - .04), Y(ey + .014), R(.08), R(.006)); x.restore();
    x.strokeStyle = 'rgba(25,14,10,.85)'; x.lineWidth = R(.004); x.lineCap = 'round';           // upper lid line
    x.beginPath(); x.moveTo(X(ex - s * .031), Y(ey)); x.quadraticCurveTo(X(ex), Y(ey + .02), X(ex + s * .031), Y(ey + .002)); x.stroke();
    x.strokeStyle = hex(hairC); x.lineWidth = R(.011);                                         // thick straight brow
    x.beginPath(); x.moveTo(X(ex - s * .034), Y(ey + .034)); x.quadraticCurveTo(X(ex), Y(ey + .046), X(ex + s * .04), Y(ey + .036)); x.stroke();
    shade(s * .085, -.06, .04, .03, 'rgba(150,60,40,.12)');                                    // cheek warmth
  }
  if (!mask) {
    shade(0, -.035, .02, .05, 'rgba(60,30,18,.25)');                                           // nose side shade
    x.fillStyle = 'rgba(55,25,15,.6)'; ell(-.012, -.06, .006, .004, 'rgba(50,22,14,.6)'); ell(.012, -.06, .006, .004, 'rgba(50,22,14,.6)');  // nostrils
    ell(0, -.098, .03, .009, 'rgba(120,55,45,.85)');                                            // lips
    x.strokeStyle = 'rgba(60,22,18,.9)'; x.lineWidth = R(.003); x.beginPath(); x.moveTo(X(-.028), Y(-.097)); x.quadraticCurveTo(X(0), Y(-.101), X(.028), Y(-.097)); x.stroke();
    if (stache) { x.fillStyle = hex(hairC); x.beginPath(); x.moveTo(X(-.038), Y(-.088)); x.quadraticCurveTo(X(0), Y(-.068), X(.038), Y(-.088)); x.quadraticCurveTo(X(0), Y(-.08), X(-.038), Y(-.088)); x.fill(); }
    shade(0, -.13, .09, .05, 'rgba(30,22,18,' + (stache ? .28 : .12) + ')');                   // stubble
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return (k.F[key] = new THREE.MeshLambertMaterial({ color: 0xffffff, map: t }));
}

export function animePerson(THREE, o = {}) {
  const { shirt = 0x3b6ea8, pants = 0x2b3546, skin = 0xc68a62, helmet = 0xffc21a, vest = 0xd4f000, mask = false, ear = false, gloves = false, harness = false, shield = false, addEar } = o;
  const k = kit(THREE), g = new THREE.Group(), rig = new THREE.Group(), up = new THREE.Group(), legs = [], knees = [], arms = [], elbows = [], ols = [];
  g.add(rig); rig.add(up);
  const hi = (Math.random() * HAIR.length) | 0, hairC = o.hairC ?? HAIR[hi], eyeC = o.eyeC ?? EYES[hi];
  const add = (geom, c, x, y, z, parent, line = .022, shadow = true, m) => {
    const me = new THREE.Mesh(geom, m || k.toon(c)); me.position.set(x, y, z); me.castShadow = shadow; parent.add(me);
    if (line && false) { if (!geom.boundingBox) geom.computeBoundingBox(); const bb = geom.boundingBox, ol = new THREE.Mesh(geom, k.LINE);
      ol.scale.set(1 + line / Math.max(.01, (bb.max.x - bb.min.x) / 2), 1 + line / Math.max(.01, (bb.max.y - bb.min.y) / 2), 1 + line / Math.max(.01, (bb.max.z - bb.min.z) / 2)); me.add(ol); ols.push(ol); }
    return me;
  };
  const cap = (r, l) => k.geo('c' + r + l, () => { const q = new THREE.CapsuleGeometry(r, l, 3, 8); q.computeBoundingSphere(); return q; });
  const sph = (r, a = 12, b = 9) => k.geo('s' + r + a + b, () => { const q = new THREE.SphereGeometry(r, a, b); q.computeBoundingSphere(); return q; });
  const bx = (w, h, d) => k.geo('b' + w + h + d, () => { const q = new THREE.BoxGeometry(w, h, d); q.computeBoundingSphere(); return q; });
  const cyl = (a, b, h, n = 10) => k.geo('y' + a + b + h + n, () => { const q = new THREE.CylinderGeometry(a, b, h, n); q.computeBoundingSphere(); return q; });
  const cone = (r, h) => k.geo('k' + r + h, () => { const q = new THREE.ConeGeometry(r, h, 6); q.computeBoundingSphere(); return q; });

  // ---- realistic body (v9.3): human proportions (head ≈ 1/7.5 of 1.8 m), shaped torso, tapered limbs, hands with thumb + fingers
  const lathe = (key, pts, n = 14) => k.geo('l' + key, () => { const q = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n); q.computeVertexNormals(); q.computeBoundingSphere(); return q; });
  const taper = (a, b, h) => cyl(a, b, h, 12);
  // legs: thigh + knee + shaped calf + boot
  for (const s of [-1, 1]) {
    const p = new THREE.Group(); p.position.set(s * .1, .92, 0); rig.add(p);
    add(taper(.088, .066, .44), pants, 0, -.22, 0, p);
    add(sph(.07, 10, 8), pants, 0, -.44, .005, p);
    const kn = new THREE.Group(); kn.position.set(0, -.44, 0); p.add(kn);
    add(lathe('calf', [[.04, -.41], [.05, -.36], [.062, -.24], [.066, -.15], [.062, -.04], [.06, 0]]), pants, 0, 0, 0, kn);
    // boot: heel block + rounded toe cap + sole
    add(bx(.11, .11, .2), 0x2b1d12, 0, -.425, .0, kn);
    const toe = add(k.geo('toe', () => { const q = new THREE.SphereGeometry(.06, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2); q.computeBoundingSphere(); return q; }), 0x2b1d12, 0, -.48, .1, kn); toe.scale.set(.95, 1.25, 1.35);
    add(bx(.12, .025, .3), 0x111111, 0, -.485, .04, kn, 0, false);
    legs.push(p); knees.push(kn);
  }
  // pelvis + torso: one smooth lathe (hips → waist → chest → shoulders), flattened front-to-back
  add(lathe('hip', [[.0, .84], [.15, .86], [.175, .92], [.17, 1.0], [.16, 1.04]]), pants, 0, 0, 0, rig).scale.z = .72;
  add(cyl(.165, .165, .05, 14), 0x1f2937, 0, 1.0, 0, rig, 0).scale.z = .74;                       // belt
  add(bx(.05, .04, .02), 0x9ca3af, 0, 1.0, .125, rig, 0, false);                                     // buckle
  add(lathe('torso', [[.158, 1.0], [.152, 1.1], [.17, 1.25], [.19, 1.38], [.195, 1.45], [.17, 1.51], [.09, 1.56], [.05, 1.57]]), shirt, 0, 0, 0, up).scale.z = .66;
  if (vest) {
    const v = add(lathe('vest', [[.166, 1.04], [.162, 1.12], [.178, 1.25], [.198, 1.38], [.203, 1.46], [.15, 1.52]]), vest, 0, 0, 0, up, 0); v.scale.z = .7;
    for (const [y, r] of [[1.17, .17], [1.31, .186]]) { const st = add(cyl(r + .004, r + .004, .04, 14), 0xeef2f7, 0, y, 0, up, 0, false, k.flat(0xeef2f7)); st.scale.z = .71; }
  }
  if (harness) { for (const s of [-1, 1]) add(bx(.05, .58, .02), 0xdc2626, s * .1, 1.24, .135, up, 0); add(bx(.36, .05, .3), 0xdc2626, 0, 1.02, 0, rig, 0); }
  // arms: deltoid, tapered upper arm, elbow, forearm, hand (palm + fingers + thumb)
  for (const s of [-1, 1]) {
    const p = new THREE.Group(); p.position.set(s * .2, 1.46, 0); up.add(p);
    add(sph(.06, 12, 9), shirt, s * -.01, .0, 0, p).scale.set(1, 1.05, .95);
    add(taper(.054, .045, .28), shirt, 0, -.15, 0, p);
    const el = new THREE.Group(); el.position.set(0, -.29, 0); p.add(el);
    add(sph(.044, 10, 8), shirt, 0, 0, 0, el);
    add(taper(.045, .034, .25), s && o.sleeves === 'short' ? skin : shirt, 0, -.125, 0, el);
    const hc = gloves ? 0xf59e0b : skin;
    add(bx(.07, .085, .035), hc, 0, -.29, .0, el, 0);
    add(bx(.066, .06, .03), hc, 0, -.355, .006, el, 0).rotation.x = .25;                          // fingers (slightly curled)
    add(bx(.022, .05, .022), hc, -s * .04, -.28, .018, el, 0).rotation.z = s * .5;                    // thumb
    arms.push(p); elbows.push(el);
  }
  add(taper(.052, .06, .12), skin, 0, 1.6, 0, up, 0);                                                // neck
  // head: normal size, oval skull, jaw, nose, ears, realistic face texture
  const head = new THREE.Group(); head.position.set(0, 1.7, 0); head.scale.setScalar(.8); up.add(head);
  const face = add(sph(.17, 22, 16), skin, 0, 0, 0, head, 0, true, faceMat(THREE, k, skin, eyeC, hairC, mask, o.stache ?? Math.random() < .45)); face.scale.set(.82, 1, .95);
  add(sph(.11, 14, 10), skin, 0, -.1, .0, head, 0).scale.set(.88, .78, .9);                      // jaw
  add(sph(.03, 10, 8), skin, 0, -.035, .148, head, 0).scale.set(.62, .9, .7); add(bx(.022, .05, .02), skin, 0, -.005, .152, head, 0).rotation.x = -.25;
  for (const s of [-1, 1]) { const e = add(sph(.032, 8, 6), skin, s * .138, -.005, -.01, head, 0); e.scale.set(.45, 1, .75); }
  if (mask) add(bx(.2, .1, .15), 0x64748b, 0, -.085, .08, head, 0);
  const bangs = new THREE.Group(); head.add(bangs);
  let hair = null;
  if (helmet == null) {
    hair = new THREE.Group(); head.add(hair);                                                       // short real haircut: cap + back
    const cap0 = add(k.geo('hcap2', () => { const q = new THREE.SphereGeometry(.176, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2.15); q.computeBoundingSphere(); return q; }), hairC, 0, .02, -.01, hair, 0);
    cap0.scale.set(.87, 1.05, 1.03); cap0.rotation.x = -.38; cap0.position.y = .0;
  } else {
    add(k.geo('hel', () => { const q = new THREE.SphereGeometry(.195, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2); q.computeBoundingSphere(); return q; }), helmet, 0, .06, 0, head, 0).scale.set(.92, .95, 1.02);
    add(cyl(.23, .23, .025, 20), helmet, 0, .07, .03, head, 0).scale.set(.92, 1, 1.05);
    add(bx(.035, .07, .3), helmet, 0, .21, 0, head, 0, false);
  }
  if (shield) add(bx(.26, .26, .06), 0x1f2937, 0, 0, .18, head, 0);
  if (ear && addEar) addEar(head);
  g.traverse(m => { if (m.isMesh && m.material !== k.LINE) m.receiveShadow = false; });
  for (const c of up.children) c.position.y -= .95; up.position.y = .95;
  g.userData = { legs, knees, arms, elbows, head, hair, rig, up, ph: Math.random() * 6 }; g.userData.ol = ols; g.userData.olOn = true; ALL.push(g);
  return g;
}
// helmet added later to a person (solar addHelmet)
export function animeHelmet(THREE, p, color) {
  const k = kit(THREE), head = p.userData.head; if (p.userData.hair) p.userData.hair.visible = false;
  const a = new THREE.Mesh(new THREE.SphereGeometry(.195, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), k.toon(color)); a.position.set(0, .06, 0); a.scale.set(.92, .95, 1.02); a.castShadow = true; head.add(a);
  const b = new THREE.Mesh(new THREE.CylinderGeometry(.23, .23, .025, 20), k.toon(color)); b.position.set(0, .07, .03); b.scale.set(.92, 1, 1.05); head.add(b);
  const c = new THREE.Mesh(new THREE.BoxGeometry(.035, .07, .3), k.toon(color)); c.position.set(0, .21, 0); head.add(c);
}
// outlines only near the camera (fewer draw calls on phones); call every frame, works every 0.3 s
export function animeLOD(cam, dt, d = 22) {
  lodT -= dt; if (lodT > 0) return; lodT = .3;
  for (let i = ALL.length - 1; i >= 0; i--) { const g = ALL[i]; if (!g.parent) { if (!g.userData.keep) ALL.splice(i, 1); continue; }
    g.getWorldPosition(V.v || (V.v = cam.position.clone())); const on = V.v.distanceTo(cam.position) < d;
    if (on !== g.userData.olOn) { g.userData.olOn = on; for (const o of g.userData.ol) o.visible = on; } }
}

// natural walk / run cycle (speed in m/s = how fast the person really moves, so feet don't slide)
export function animeWalk(p, dt, spd) {
  const u = p.userData; if (!u.rig) return;
  const run = Math.min(1, Math.max(0, (spd - 3.3) / 1.6)), w = Math.min(1, spd / 1.2);
  u.ph += Math.PI * (1.5 + spd * .3) * dt; u.mv = 1;
  const A = Math.min(.95, .3 + .13 * spd) * w, ph = u.ph;
  for (let i = 0; i < 2; i++) {
    const f = ph + i * Math.PI, sf = Math.sin(f), cf = Math.cos(f);
    u.legs[i].rotation.x = sf * A;
    if (u.knees) u.knees[i].rotation.x = (.06 + Math.max(0, -cf) * (.6 + run * .7) + run * Math.max(0, sf) * .7) * w;
    if (!u.carry) { const ar = -sf * A * (.85 - run * .15); u.arms[i].rotation.x = ar; u.arms[i].rotation.z = (i ? 1 : -1) * (.05 + run * .1);
      if (u.elbows) u.elbows[i].rotation.x = -(.18 + run * 1.15 + Math.max(0, -ar) * .55) * w; }
  }
  const s = Math.sin(ph);
  u.rig.position.y = -(.022 + run * .03) * Math.abs(s) * w;
  u.rig.rotation.x = (.035 + run * .2) * w; u.rig.rotation.z = Math.cos(ph) * .03 * w;
  u.up.rotation.y = s * (.11 + run * .06) * w; u.head.rotation.y = -u.up.rotation.y * .8;
}
// ease back to standing (call while not moving), and snap to standing
export function animeStill(p, dt) {
  const u = p.userData; if (!u.rig) return; const k = Math.max(0, 1 - dt * 10);
  u.legs.forEach(l => l.rotation.x *= k); if (u.knees) u.knees.forEach(l => l.rotation.x *= k);
  if (!u.carry) { u.arms.forEach(a => { a.rotation.x *= k; a.rotation.z *= k; }); u.elbows.forEach(e => e.rotation.x *= k); }
  u.rig.position.y *= k; u.rig.rotation.x *= k; u.rig.rotation.z *= k; u.up.rotation.y *= k; u.head.rotation.y *= k;
  if (k < .05) u.mv = 0;
}
export function animeRest(p) {
  const u = p.userData; if (!u.rig || !u.mv) return; u.mv = 0;
  u.rig.position.y = 0; u.rig.rotation.set(0, 0, 0); u.up.rotation.y = 0; u.head.rotation.y = 0;
  u.elbows.forEach(e => e.rotation.x = 0); if (!u.carry) u.arms.forEach(a => a.rotation.z = 0);
}
