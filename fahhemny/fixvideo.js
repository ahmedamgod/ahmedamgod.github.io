/* فهّمني — تصليح ملف الفيديو بعد التسجيل.
 * MediaRecorder بيطلع MP4 "متقطّع" (fragmented: moov فاضي + moof/mdat) مدته في الهيدر = صفر، فواتساب والمعرض بيقروا مدة غلط
 * (أول كام ثانية بس). هنا بنعيد ترتيبه لـ MP4 عادي (moov كامل في الأول + mdat واحد) من غير ما نعيد ضغط أي فريم.
 * ولو طلع WebM بنكتب المدة (Duration) في الهيدر.
 *   FixVideo.fix(blob, seconds) → Promise<Blob>   (لو حصل أي خطأ يرجّع نفس الملف)
 */
(function (root) {
  'use strict';
  const td = new TextDecoder('latin1');

  function readBoxes(u8, start, end) {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); const out = []; let o = start;
    while (o + 8 <= end) {
      let size = dv.getUint32(o); const type = td.decode(u8.subarray(o + 4, o + 8)); let hdr = 8;
      if (size === 1) { size = Number(dv.getBigUint64(o + 8)); hdr = 16; } else if (size === 0) size = end - o;
      if (size < hdr || o + size > end) break;
      out.push({ type, start: o, size, hdr, body: o + hdr, end: o + size });
      o += size;
    }
    return out;
  }
  const find = (list, t) => list.find(b => b.type === t);

  // ---- كتابة البوكسات ----
  function box(type, ...parts) {
    let len = 8; parts.forEach(p => len += p.length);
    const o = new Uint8Array(len); const dv = new DataView(o.buffer);
    dv.setUint32(0, len); for (let i = 0; i < 4; i++) o[4 + i] = type.charCodeAt(i);
    let p = 8; parts.forEach(x => { o.set(x, p); p += x.length; }); return o;
  }
  function u32s(arr) { const o = new Uint8Array(arr.length * 4); const dv = new DataView(o.buffer); arr.forEach((v, i) => dv.setUint32(i * 4, v >>> 0)); return o; }
  function full(type, ver, flags, ...parts) { return box(type, new Uint8Array([ver, (flags >> 16) & 255, (flags >> 8) & 255, flags & 255]), ...parts); }

  function patchDuration(u8, b, dur) { // mvhd / tkhd / mdhd: نكتب المدة
    const o = u8.slice(b.start, b.end); const dv = new DataView(o.buffer); const h = b.hdr; const v = o[h];
    let at;
    if (b.type === 'tkhd') at = h + 4 + (v === 1 ? 8 + 8 + 4 + 4 : 4 + 4 + 4 + 4);
    else at = h + 4 + (v === 1 ? 8 + 8 + 4 : 4 + 4 + 4);
    if (v === 1) dv.setBigUint64(at, BigInt(Math.round(dur))); else dv.setUint32(at, Math.min(0xffffffff, Math.round(dur)));
    return o;
  }
  function timescaleOf(u8, b) { const dv = new DataView(u8.buffer, u8.byteOffset); const v = u8[b.body]; return dv.getUint32(b.body + 4 + (v === 1 ? 16 : 8)); }

  /** fragmented MP4 → MP4 عادي */
  function defragment(u8) {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    const top = readBoxes(u8, 0, u8.length);
    const moov = find(top, 'moov'); if (!moov || !top.some(b => b.type === 'moof')) return null;
    const mkids = readBoxes(u8, moov.body, moov.end);
    const mvhd = find(mkids, 'mvhd'); const movieTs = timescaleOf(u8, mvhd);
    const trex = {}; const mvex = find(mkids, 'mvex');
    if (mvex) readBoxes(u8, mvex.body, mvex.end).filter(b => b.type === 'trex').forEach(b => {
      const p = b.body + 4; trex[dv.getUint32(p)] = { dur: dv.getUint32(p + 8), size: dv.getUint32(p + 12), flags: dv.getUint32(p + 16) };
    });
    const tracks = {}; const order = [];
    mkids.filter(b => b.type === 'trak').forEach(t => {
      const k = readBoxes(u8, t.body, t.end); const tkhd = find(k, 'tkhd'); const v = u8[tkhd.body];
      const id = dv.getUint32(tkhd.body + 4 + (v === 1 ? 16 : 8));
      const mdia = find(k, 'mdia'); const mk = readBoxes(u8, mdia.body, mdia.end); const mdhd = find(mk, 'mdhd');
      const hdlr = find(mk, 'hdlr'); const handler = hdlr ? td.decode(u8.subarray(hdlr.body + 8, hdlr.body + 12)) : '';
      tracks[id] = { id, trak: t, ts: timescaleOf(u8, mdhd), handler, samples: [], chunks: [] }; order.push(id);
    });

    // نجمع كل العينات من كل moof
    top.forEach(mf => {
      if (mf.type !== 'moof') return;
      readBoxes(u8, mf.body, mf.end).filter(b => b.type === 'traf').forEach(tf => {
        const k = readBoxes(u8, tf.body, tf.end); const tfhd = find(k, 'tfhd');
        const fl = (u8[tfhd.body + 1] << 16) | (u8[tfhd.body + 2] << 8) | u8[tfhd.body + 3];
        let p = tfhd.body + 4; const id = dv.getUint32(p); p += 4;
        const T = tracks[id]; if (!T) return; const d = trex[id] || { dur: 0, size: 0, flags: 0 };
        let base = mf.start, dDur = d.dur, dSize = d.size, dFlags = d.flags;
        if (fl & 1) { base = Number(dv.getBigUint64(p)); p += 8; }
        if (fl & 2) p += 4;
        if (fl & 8) { dDur = dv.getUint32(p); p += 4; }
        if (fl & 0x10) { dSize = dv.getUint32(p); p += 4; }
        if (fl & 0x20) { dFlags = dv.getUint32(p); p += 4; }
        let next = base; // لو trun مفيهاش data_offset بتكمّل بعد اللي قبلها
        k.filter(b => b.type === 'trun').forEach(tr => {
          const v = u8[tr.body]; const f = (u8[tr.body + 1] << 16) | (u8[tr.body + 2] << 8) | u8[tr.body + 3];
          let q = tr.body + 4; const n = dv.getUint32(q); q += 4;
          let off = next; if (f & 1) { off = base + dv.getInt32(q); q += 4; }
          let first = null; if (f & 4) { first = dv.getUint32(q); q += 4; }
          const chunk = { off, n: 0, size: 0 };
          for (let i = 0; i < n; i++) {
            let dur = dDur, size = dSize, flags = i === 0 && first !== null ? first : dFlags, cto = 0;
            if (f & 0x100) { dur = dv.getUint32(q); q += 4; }
            if (f & 0x200) { size = dv.getUint32(q); q += 4; }
            if (f & 0x400) { flags = dv.getUint32(q); q += 4; }
            if (f & 0x800) { cto = v === 0 ? dv.getUint32(q) : dv.getInt32(q); q += 4; }
            T.samples.push({ dur, size, sync: !(flags & 0x10000), cto });
            chunk.n++; chunk.size += size;
          }
          if (chunk.n) { if (chunk.off + chunk.size > u8.length) throw new Error('truncated'); T.chunks.push(chunk); }
          next = off + chunk.size;
        });
      });
    });
    if (!order.some(id => tracks[id].samples.length)) return null;

    // نبني moov جديد (المكان بتاع البيانات بيتحسب بعد ما نعرف حجمه)
    const ftyp = box('ftyp', new Uint8Array([105, 115, 111, 109, 0, 0, 2, 0, 105, 115, 111, 109, 105, 115, 111, 50, 97, 118, 99, 49, 109, 112, 52, 49]));
    let mdatLen = 0; order.forEach(id => tracks[id].chunks.forEach(c => mdatLen += c.size));
    const big = mdatLen + 16 > 0xffffffff;
    function build(chunkStart) {
      let movieDur = 0; const traks = [];
      let pos = chunkStart;
      const offsets = {}; order.forEach(id => { offsets[id] = tracks[id].chunks.map(c => { const o = pos; pos += c.size; return o; }); });
      order.forEach(id => {
        const T = tracks[id]; const S = T.samples; if (!S.length) return;
        const mediaDur = S.reduce((a, s) => a + s.dur, 0); const dur = mediaDur * movieTs / T.ts; movieDur = Math.max(movieDur, dur);
        // stts
        const stts = []; S.forEach(s => { const l = stts[stts.length - 1]; if (l && l[1] === s.dur) l[0]++; else stts.push([1, s.dur]); });
        const sttsB = full('stts', 0, 0, u32s([stts.length].concat(...stts)));
        // stsc
        const stsc = []; T.chunks.forEach((c, i) => { const l = stsc[stsc.length - 1]; if (!l || l[1] !== c.n) stsc.push([i + 1, c.n, 1]); });
        const stscB = full('stsc', 0, 0, u32s([stsc.length].concat(...stsc)));
        const stszB = full('stsz', 0, 0, u32s([0, S.length].concat(S.map(s => s.size))));
        let stcoB;
        if (big) { const o = new Uint8Array(4 + offsets[id].length * 8); const d2 = new DataView(o.buffer); d2.setUint32(0, offsets[id].length); offsets[id].forEach((x, i) => d2.setBigUint64(4 + i * 8, BigInt(x))); stcoB = full('co64', 0, 0, o); }
        else stcoB = full('stco', 0, 0, u32s([offsets[id].length].concat(offsets[id])));
        const extra = [];
        if (S.some(s => !s.sync)) { const ss = []; S.forEach((s, i) => { if (s.sync) ss.push(i + 1); }); extra.push(full('stss', 0, 0, u32s([ss.length].concat(ss)))); }
        if (S.some(s => s.cto)) { const ct = []; S.forEach(s => { const l = ct[ct.length - 1]; if (l && l[1] === s.cto) l[0]++; else ct.push([1, s.cto]); }); extra.push(full('ctts', S.some(s => s.cto < 0) ? 1 : 0, 0, u32s([ct.length].concat(...ct)))); }
        // نعيد بناء الـ trak: نفس البوكسات القديمة، بس stbl جديد والمدد مكتوبة
        const rebuild = (b) => {
          if (b.type === 'edts') return null;
          if (b.type === 'tkhd') return patchDuration(u8, b, dur);
          if (b.type === 'mdhd') return patchDuration(u8, b, mediaDur);
          if (b.type === 'stbl') { const stsd = find(readBoxes(u8, b.body, b.end), 'stsd'); return box('stbl', u8.slice(stsd.start, stsd.end), sttsB, ...extra, stscB, stszB, stcoB); }
          if (b.type === 'trak' || b.type === 'mdia' || b.type === 'minf') return box(b.type, ...readBoxes(u8, b.body, b.end).map(rebuild).filter(Boolean));
          return u8.slice(b.start, b.end);
        };
        traks.push(rebuild(T.trak));
      });
      const kids = [patchDuration(u8, mvhd, movieDur)].concat(traks);
      mkids.forEach(b => { if (!['mvhd', 'trak', 'mvex'].includes(b.type)) kids.push(u8.slice(b.start, b.end)); });
      return box('moov', ...kids);
    }
    const mdatHdr = big ? 16 : 8;
    let moovB = build(0);
    moovB = build(ftyp.length + moovB.length + mdatHdr); // الحجم مش بيتغيّر بتغيير الأرقام
    const head = new Uint8Array(mdatHdr); const hd = new DataView(head.buffer);
    if (big) { hd.setUint32(0, 1); head.set([109, 100, 97, 116], 4); hd.setBigUint64(8, BigInt(mdatLen + 16)); }
    else { hd.setUint32(0, mdatLen + 8); head.set([109, 100, 97, 116], 4); }
    const parts = [ftyp, moovB, head];
    order.forEach(id => tracks[id].chunks.forEach(c => parts.push(u8.subarray(c.off, c.off + c.size))));
    return parts;
  }

  /** WebM: نكتب المدة في Segment › Info لو مش موجودة */
  function webmDuration(u8, seconds) {
    function vint(o) { const b = u8[o]; let len = 1, m = 0x80; while (len <= 8 && !(b & m)) { len++; m >>= 1; } let v = b & (m - 1); for (let i = 1; i < len; i++) v = v * 256 + u8[o + i]; return { len, v, unknown: v === Math.pow(2, 7 * len) - 1 }; }
    function id(o) { const b = u8[o]; const len = b & 0x80 ? 1 : b & 0x40 ? 2 : b & 0x20 ? 3 : 4; let v = 0; for (let i = 0; i < len; i++) v = v * 256 + u8[o + i]; return { len, v }; }
    let o = 0; const h = id(o); if (h.v !== 0x1A45DFA3) return null; const hs = vint(o + h.len); o += h.len + hs.len + hs.v;
    const sg = id(o); if (sg.v !== 0x18538067) return null; const ss = vint(o + sg.len); let p = o + sg.len + ss.len;
    while (p < u8.length) {
      const e = id(p), s = vint(p + e.len); const body = p + e.len + s.len;
      if (e.v === 0x1549A966) { // Info
        let q = body, scale = 1e6, hasDur = false;
        while (q < body + s.v) { const e2 = id(q), s2 = vint(q + e2.len); const b2 = q + e2.len + s2.len;
          if (e2.v === 0x2AD7B1) { scale = 0; for (let i = 0; i < s2.v; i++) scale = scale * 256 + u8[b2 + i]; }
          if (e2.v === 0x4489) hasDur = true; q = b2 + s2.v; }
        if (hasDur) return null;
        const dur = new Uint8Array(11); dur.set([0x44, 0x89, 0x88]); new DataView(dur.buffer).setFloat64(3, seconds * 1e9 / scale);
        const ns = s.v + 11; const sz = new Uint8Array(8); sz[0] = 1; let x = ns; for (let i = 7; i >= 1; i--) { sz[i] = x % 256; x = Math.floor(x / 256); }
        return [u8.subarray(0, p + e.len), sz, u8.subarray(body, body + s.v), dur, u8.subarray(body + s.v)];
      }
      if (s.unknown) return null; p = body + s.v;
    }
    return null;
  }

  async function fix(blob, seconds) {
    try {
      const u8 = new Uint8Array(await blob.arrayBuffer());
      const isWebm = u8[0] === 0x1A && u8[1] === 0x45;
      const parts = isWebm ? webmDuration(u8, seconds) : defragment(u8);
      return parts ? new Blob(parts, { type: blob.type || (isWebm ? 'video/webm' : 'video/mp4') }) : blob;
    } catch (e) { console.warn('FixVideo', e); return blob; }
  }
  root.FixVideo = { fix, defragment, webmDuration, readBoxes };
})(typeof window !== 'undefined' ? window : globalThis);
