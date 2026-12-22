/* Runs scan.js off the screen thread. Messages: {id, op, ...} → {id, ...result} */
importScripts("scan.js" + self.location.search);
self.onmessage = function (e) {
  var m = e.data, px = new Uint8ClampedArray(m.buf), r;
  try {
    if (m.op === "detect") {
      r = Scan.detect(px, m.w, m.h);
      self.postMessage({ id: m.id, quad: r && r.quad, score: r && r.score });
    } else { // page: flatten → turn → filter
      r = Scan.warp(px, m.w, m.h, m.quad, m.max);
      r = Scan.rotate(r.data, r.w, r.h, m.rot);
      Scan.filter(r.data, r.w, r.h, m.filter, m.k);
      self.postMessage({ id: m.id, buf: r.data.buffer, w: r.w, h: r.h }, [r.data.buffer]);
    }
  } catch (x) { self.postMessage({ id: m.id, error: String(x) }); }
};
