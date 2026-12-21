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
    return (loading[name] = fetch(FILES + name + '.mp3' + v).then(r => r.arrayBuffer()).then(a => new Promise((res, rej) => c.decodeAudioData(a, res, rej)))
      .then(b => { bufs[name] = b; return b; }).catch(() => null)); };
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
