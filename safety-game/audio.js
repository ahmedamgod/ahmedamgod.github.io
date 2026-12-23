// Real recorded sounds for the 3D stages (Freesound.org, all CC0 — list in snd/CREDITS.txt).
// makeSound({ ac }) where ac() returns the shared AudioContext or null when sound is off.
//   S.loop(name, src, o)  → emitter that plays a looping recording at an Object3D / {x,y,z} (or 2D when src is null).
//                           o: { vol, rate, ref (m, full volume inside), max (m, silent+stopped beyond), y }
//                           emitter.set(vol, rate) changes it smoothly; emitter.on = false mutes it.
//   S.play(name, src, o)  → one-shot (o: vol, rate, ref, max, offset, dur)
//   S.update(camera, dt)  → listener follows the camera, emitters follow their objects, far ones are stopped
//   S.stop()              → everything off (leaving the stage)
const FILES = 'snd/';
export function makeSound({ THREE, ac, v = '' }) {
  const FWD = new THREE.Vector3();
  const bufs = {}, loading = {}, ems = [];
  let master = null, ctx = null, dead = false, T = 0;
  const get = () => { if (dead) return null; const c = ac(); if (!c) { if (master) { master.gain.value = 0; S.dk = null; } return null; }
    if (c !== ctx) { ctx = c; master = c.createGain(); master.gain.value = 1; const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; master.connect(comp).connect(c.destination); }
    if (master.gain.value === 0 && S.dk == null) master.gain.value = 1; return c; };
  const load = name => { if (bufs[name] || loading[name]) return loading[name] || Promise.resolve(bufs[name]); const c = get(); if (!c) return Promise.resolve(null);
    return (loading[name] = (name.startsWith('v/') ? vGet(name.slice(2)) : fetch(FILES + name + '.mp3' + v).then(r => r.arrayBuffer())).then(a => new Promise((res, rej) => c.decodeAudioData(a, res, rej)))
      .then(b => { bufs[name] = b; return b; }).catch(() => { loading[name] = null; return null; })); };
  const pos = (src, o) => { if (!src) return null; if (src.isObject3D) { const m = src.matrixWorld.elements; return { x: m[12], y: m[13] + (o.y || 0), z: m[14] }; }
    return { x: src.x, y: (src.y || 0) + (o.y || 0), z: src.z }; };
  const panner = (c, o) => { const p = c.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = o.ref || 4; p.rolloffFactor = o.roll || 1.15; p.maxDistance = 10000; return p; };
  const setP = (p, q) => { if (!q) return; if (p.positionX) { p.positionX.value = q.x; p.positionY.value = q.y; p.positionZ.value = q.z; } else p.setPosition(q.x, q.y, q.z); };
  function start(e) { const c = get(), b = bufs[e.name]; if (!c || !b || e.src0) return;
    const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.playbackRate.value = e.rate; const g = c.createGain(); g.gain.value = 0;
    g.gain.setTargetAtTime(e.on ? e.vol : 0, c.currentTime, .15);
    if (e.src) { const p = panner(c, e.o); setP(p, pos(e.src, e.o)); s.connect(g).connect(p).connect(master); e.pn = p; } else s.connect(g).connect(master);
    s.start(0, (e.o.offset != null ? e.o.offset : Math.random() * b.duration) % b.duration); e.src0 = s; e.g = g; }
  function halt(e) { if (!e.src0) return; try { const c = ctx; e.g.gain.setTargetAtTime(0, c.currentTime, .08); const s = e.src0; setTimeout(() => { try { s.stop(); s.disconnect(); } catch (x) {} }, 400); } catch (x) {} e.src0 = null; e.g = null; e.pn = null; }
  const S = {
    load: names => Promise.all(names.map(load)),
    loop(name, src, o = {}) { const e = { name, src, o, vol: o.vol == null ? 1 : o.vol, rate: o.rate || 1, on: o.on !== false, max: o.max || 60,
      set(vol, rate) { if (vol != null) e.vol = vol; if (rate != null) e.rate = rate; if (e.src0 && ctx) { e.g.gain.setTargetAtTime(e.on ? e.vol : 0, ctx.currentTime, .08); e.src0.playbackRate.setTargetAtTime(e.rate, ctx.currentTime, .1); } return e; },
      mute(m) { e.on = !m; return e.set(); }, kill() { halt(e); const i = ems.indexOf(e); if (i >= 0) ems.splice(i, 1); } };
      ems.push(e); load(name); return e; },
    play(name, src, o = {}) { const c = get(); if (!c) return; const b = bufs[name]; if (!b) { load(name); return; }
      if (src) { const q = pos(src, o); if (q && L && Math.hypot(q.x - L.x, q.z - L.z) > (o.max || 70)) return; }
      const s = c.createBufferSource(); s.buffer = b; s.playbackRate.value = o.rate || 1; const g = c.createGain(); g.gain.value = o.vol == null ? 1 : o.vol;
      if (src) { const p = panner(c, o); setP(p, pos(src, o)); s.connect(g).connect(p).connect(master); } else s.connect(g).connect(master);
      const off = o.offset || 0, d = o.dur || (b.duration - off); s.start(0, off, d); if (o.dur) g.gain.setTargetAtTime(0, c.currentTime + d / (o.rate || 1) - .06, .02); return s; },
    update(cam, dt) { T += dt; const c = get(); if (!c) { ems.forEach(halt); return; }
      const l = c.listener, p = cam.position; L = p; const f = cam.getWorldDirection(FWD); const u = cam.up;
      if (l.positionX) { l.positionX.value = p.x; l.positionY.value = p.y; l.positionZ.value = p.z; l.forwardX.value = f.x; l.forwardY.value = f.y; l.forwardZ.value = f.z; l.upX.value = u.x; l.upY.value = u.y; l.upZ.value = u.z; }
      else { l.setPosition(p.x, p.y, p.z); l.setOrientation(f.x, f.y, f.z, u.x, u.y, u.z); }
      for (const e of ems) { const q = pos(e.src, e.o), d = q ? Math.hypot(q.x - p.x, q.z - p.z) : 0, vis = !e.src || !e.src.isObject3D || vis3(e.src);
        if (e.on && vis && d < e.max) { if (!e.src0 && bufs[e.name]) start(e); else if (e.pn && q) setP(e.pn, q); } else if (e.src0 && (d > e.max + 8 || !vis || !e.on)) halt(e); } },
    duck(k) { if (master && ctx && Math.abs((S.dk == null ? 1 : S.dk) - k) > .01) { S.dk = k; master.gain.setTargetAtTime(k, ctx.currentTime, .2); } },
    live: () => ems.filter(e => e.src0).map(e => e.name),
    stop() { ems.forEach(halt); ems.length = 0; dead = true; if (master) try { master.disconnect(); } catch (x) {} },
  };
  let L = null;
  const vis3 = o => { for (let n = o; n; n = n.parent) if (!n.visible) return false; return true; };
  return S;
}

// ---- site life: people cough / clear their throat / sneeze / laugh / yawn now and then (vox.mp3 = 7 clips in 2 s slots),
// and greet you with a speech bubble when you walk past them («صباح الفل يا هندسة»).
//   makeLife({ THREE, scene, SND, people: () => [Object3D], me: () => Object3D|null (player on foot, null in a car), busy: () => bool })
const VOX = [[0, .32], [1, .14], [2, .16], [3, .1], [4, .1], [5, .1], [6, .08]];
const HI = ['صباح الفل يا هندسة ☀️', 'أهلًا يا باشمهندس 👋', 'منوّر الموقع يا هندسة', 'صباح الخير يا ريس 🙌', 'إزيك يا هندسة؟ كله تمام 👍', 'اتفضل يا هندسة، إحنا لابسين كل حاجة 😄', 'صباحو يا هندسة ☕', 'ربنا يقويك يا هندسة 💪', 'أهلًا وسهلًا يا هندسة', 'نهارك فل يا باشا 🌞'];
export function makeLife({ THREE, scene, SND, people, me, busy = () => false, VOICE = null }) {
  const V = new THREE.Vector3(), Q = new THREE.Vector3(), seen = new Map(), bubbles = [];
  let voxT = 4 + Math.random() * 4, hiCD = 3, T = 0;
  const vis = o => { for (let n = o; n; n = n.parent) if (!n.visible) return false; return true; };
  const texOf = txt => { const c = document.createElement('canvas'), x = c.getContext('2d'), f = '800 40px Cairo, sans-serif'; x.font = f;
    const w = Math.ceil(x.measureText(txt).width) + 56; c.width = w; c.height = 100; x.font = f;
    x.fillStyle = 'rgba(0,0,0,.18)'; x.beginPath(); x.roundRect(4, 8, w - 8, 70, 30); x.fill();
    x.fillStyle = '#fff'; x.strokeStyle = '#0f172a'; x.lineWidth = 4; x.beginPath(); x.roundRect(4, 4, w - 8, 70, 30); x.moveTo(w / 2 - 12, 72); x.lineTo(w / 2, 94); x.lineTo(w / 2 + 12, 72); x.fill(); x.stroke();
    x.fillStyle = '#fff'; x.fillRect(w / 2 - 10, 66, 20, 8); x.fillStyle = '#0f172a'; x.direction = 'rtl'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, w / 2, 40);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return { t, a: w / 100 }; };
  function say(p, txt, life = 3) { const { t, a } = texOf(txt), s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
    s.renderOrder = 12; s.scale.set(.8 * a, .8, 1); scene.add(s); bubbles.push({ s, p, life, t: 0 }); }
  return {
    say,
    update(dt) { T += dt;
      for (let i = bubbles.length - 1; i >= 0; i--) { const b = bubbles[i]; b.t += dt; b.p.getWorldPosition(V); b.s.position.set(V.x, V.y + 2.75 + Math.min(1, b.t * 4) * .1, V.z);
        b.s.material.opacity = Math.min(1, b.t * 5, (b.life - b.t) * 3); b.s.visible = vis(b.p);
        if (b.t > b.life) { scene.remove(b.s); b.s.material.map.dispose(); b.s.material.dispose(); bubbles.splice(i, 1); } }
      if (busy()) return;
      const m = me(); if (m) m.getWorldPosition(Q);
      const P = people();
      // greetings: walk past someone (once a minute each)
      if ((hiCD -= dt) <= 0 && m) { let best = null, bd = 3.4; for (const p of P) { if (!vis(p)) continue; p.getWorldPosition(V); const d = Math.hypot(V.x - Q.x, V.z - Q.z); if (d < bd && T - (seen.get(p) || -99) > 60) { bd = d; best = p; } }
        if (best) { seen.set(best, T); hiCD = 7 + Math.random() * 5; const k = Math.random() * HI.length | 0; say(best, HI[k]); if (VOICE) VOICE.hi(k, best); } else hiCD = .3; }
      // a cough or a laugh from someone near you
      if ((voxT -= dt) <= 0) { voxT = 5 + Math.random() * 8; const cam = m ? Q : null;
        const near = P.filter(p => { if (!vis(p)) return false; if (!cam) return true; p.getWorldPosition(V); return Math.hypot(V.x - cam.x, V.z - cam.z) < 28; });
        if (near.length) { let r = Math.random(), k = 0; for (const [j, w] of VOX) { if ((r -= w) <= 0) { k = j; break; } }
          SND.play('vox', near[Math.random() * near.length | 0], { offset: k * 2, dur: 1.9, vol: .75, ref: 3, max: 35, y: 1.6, rate: .94 + Math.random() * .12 }); } }
    },
    stop() { bubbles.forEach(b => scene.remove(b.s)); bubbles.length = 0; },
  };
}

// ---- spoken lines (natural Egyptian neural voices, rendered once into snd/v/*.mp3; snd/v/index.json maps the text to its file)
//   VOICE.talk(text, src) plays the recording of that exact line if there is one (returns its length in s, or 0)
//   VOICE.hi(k, person) = greeting k in one of 3 voices · VOICE.tbt(day) = [[file, dur, text]…] lecture sentences
// Voices are optional DOWNLOADED PACKS (not in the APK): game.js «حزم الأصوات» card saves pack files into Cache Storage 'sh-voices'
// under VBASE + file + '.mp3' and sets localStorage sh_vpack_<id> = 1. A line whose pack isn't downloaded just stays silent.
export const VBASE = /^https?:$/.test(location.protocol) && location.hostname !== 'app.safetyhero.local' ? new URL('snd/v/', location.href).href : 'https://ahmedamgod.github.io/safety-game/snd/v/';
export const vHave = id => { try { return localStorage.getItem('sh_vpack_' + id) === '1'; } catch (e) { return false; } };
async function vGet(f) { const pk = f.startsWith('tbt') ? 'tbt' : 'talk'; if (!vHave(pk)) throw 0;
  if (window.caches) { try { const r = await (await caches.open('sh-voices')).match(VBASE + f + '.mp3'); if (r) return r.arrayBuffer(); } catch (e) {} }
  const r = await fetch(VBASE + f + '.mp3'); if (!r.ok) throw 0; return r.arrayBuffer(); }
export const vKey = t => String(t).replace(/<[^>]+>/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export function makeVoice(SND, v = '') {
  let man = null, cur = null;
  const ready = fetch('snd/v/index.json' + v).then(r => r.json()).then(j => { man = j; }).catch(() => {});
  const stop = () => { if (cur) { try { cur.stop(); } catch (e) {} cur = null; } };
  const play = (f, src, o = {}) => { stop(); const s = SND.play('v/' + f, src, Object.assign({ vol: 1, ref: 5, max: 60, y: 1.6 }, o)); cur = s || null; return s; };
  return {
    ready, stop,
    load: fs => SND.load(fs.map(f => 'v/' + f)),
    talk(text, src) { if (!man || !vHave('talk')) return 0; const e = man.talk[vKey(text)]; if (!e) return 0; SND.load(['v/' + e[0]]).then(() => play(e[0], src)); return e[1]; },
    hi(k, p) { if (!vHave('talk')) return; const f = `hi${k}_w1`; SND.load(['v/' + f]).then(() => SND.play('v/' + f, p, { vol: 1, ref: 4, max: 30, y: 1.6, rate: .97 + Math.random() * .06 })); },
    tbt: day => (man && man.tbt[day]) || [],
    play,
  };
}
