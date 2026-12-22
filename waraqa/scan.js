/* ورقة: the image maths, no DOM (runs in scan-worker.js and in node for tests).
 *   Scan.detect(rgba, w, h)            → {quad:[tl,tr,br,bl] in 0..1, score} | null    finds the paper
 *   Scan.warp(rgba, w, h, quad, max)   → {data, w, h}                                  flattens it (perspective)
 *   Scan.filter(rgba, w, h, name, k)   → same buffer changed in place                  orig | magic | gray | bw, k = -1..1 text darkness
 *   Scan.rotate(rgba, w, h, turns)     → {data, w, h}                                  quarter turns clockwise
 */
(function (root) {
  "use strict";

  // ---------- finding the paper ----------

  /** Gradient of the strongest colour channel (white paper on a light wood table differs in colour more than in brightness). */
  function gradients(rgba, w, h) {
    var n = w * h, ch = [new Float32Array(n), new Float32Array(n), new Float32Array(n)], i, x, y, c;
    for (i = 0; i < n; i++) { ch[0][i] = rgba[i * 4]; ch[1][i] = rgba[i * 4 + 1]; ch[2][i] = rgba[i * 4 + 2]; }
    var tmp = new Float32Array(n), gx = new Float32Array(n), gy = new Float32Array(n), mag = new Float32Array(n);
    for (c = 0; c < 3; c++) {
      blur5(ch[c], tmp, w, h);
      var p = ch[c];
      for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) {
        i = y * w + x;
        var a = p[i - w - 1], b = p[i - w], d = p[i - w + 1], e = p[i - 1], f = p[i + 1], g = p[i + w - 1], k = p[i + w], l = p[i + w + 1];
        var dx = d + 2 * f + l - a - 2 * e - g, dy = g + 2 * k + l - a - 2 * b - d, m = Math.sqrt(dx * dx + dy * dy);
        if (m > mag[i]) { mag[i] = m; gx[i] = dx; gy[i] = dy; }
      }
    }
    return { gx: gx, gy: gy, mag: mag };
  }

  function blur5(p, t, w, h) { // binomial 1 4 6 4 1, both ways
    var x, y, i;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      i = y * w;
      t[i + x] = (p[i + Math.max(0, x - 2)] + p[i + Math.min(w - 1, x + 2)] + 4 * (p[i + Math.max(0, x - 1)] + p[i + Math.min(w - 1, x + 1)]) + 6 * p[i + x]) / 16;
    }
    for (y = 0; y < h; y++) {
      var a = Math.max(0, y - 2) * w, b = Math.max(0, y - 1) * w, c = y * w, d = Math.min(h - 1, y + 1) * w, e = Math.min(h - 1, y + 2) * w;
      for (x = 0; x < w; x++) p[c + x] = (t[a + x] + t[e + x] + 4 * (t[b + x] + t[d + x]) + 6 * t[c + x]) / 16;
    }
  }

  var NT = 180, COS = new Float32Array(NT), SIN = new Float32Array(NT);
  for (var q = 0; q < NT; q++) { COS[q] = Math.cos(q * Math.PI / NT); SIN[q] = Math.sin(q * Math.PI / NT); }

  function detect(rgba, w, h) {
    var g = gradients(rgba, w, h), n = w * h, i, x, y, t, r;
    // thin the edges (keep only the ridge of each) and drop weak ones
    var edge = new Uint8Array(n), hist = new Int32Array(1500), cnt = 0, m;
    for (y = 2; y < h - 2; y++) for (x = 2; x < w - 2; x++) {
      i = y * w + x; m = g.mag[i];
      if (m < 14) continue;
      var ax = Math.abs(g.gx[i]), ay = Math.abs(g.gy[i]), o;
      if (ax > 2.4 * ay) o = 1; else if (ay > 2.4 * ax) o = w; else o = (g.gx[i] > 0) === (g.gy[i] > 0) ? w + 1 : w - 1;
      if (m >= g.mag[i - o] && m > g.mag[i + o]) { edge[i] = 1; hist[Math.min(1499, m | 0)]++; cnt++; }
    }
    if (cnt < 40) return null;
    var keep = Math.min(cnt, (w + h) * 7), acc = 0, thr = 1499;
    while (thr > 14 && acc < keep) acc += hist[thr--];

    // Hough: each edge point votes for the line through it, only near its own direction
    var D = Math.ceil(Math.sqrt(w * w + h * h)), R = 2 * D + 1, H = new Float32Array(NT * R);
    for (y = 2; y < h - 2; y++) for (x = 2; x < w - 2; x++) {
      i = y * w + x;
      if (!edge[i]) continue;
      if (g.mag[i] < thr) { edge[i] = 0; continue; }
      var th = Math.atan2(g.gy[i], g.gx[i]) / Math.PI * NT, v = 1 + Math.min(1, g.mag[i] / 300);
      for (var dt = -4; dt <= 4; dt++) {
        t = Math.round(th) + dt; t = ((t % NT) + NT) % NT;
        r = Math.round(x * COS[t] + y * SIN[t]) + D;
        H[t * R + r] += v;
      }
    }
    function peaks(isV, max) { // strongest lines, near-vertical (theta ~0/180) or near-horizontal (~90)
      var out = [];
      while (out.length < max) {
        var best = 0, bt = 0, br = 0;
        for (t = 0; t < NT; t++) {
          var vert = t < 45 || t >= 135;
          if (vert !== isV) continue;
          for (r = 1; r < R - 1; r++) { var s = HH[t * R + r] ; if (s > best) { best = s; bt = t; br = r; } }
        }
        if (best < Math.min(w, h) * 0.18) break;
        out.push({ c: COS[bt], s: SIN[bt], r: br - D, border: false });
        for (var a = -5; a <= 5; a++) { // remove its neighbours
          var tt = bt + a, rr = br;
          if (tt < 0) { tt += NT; rr = 2 * D - br; } else if (tt >= NT) { tt -= NT; rr = 2 * D - br; }
          for (r = Math.max(0, rr - 5); r <= Math.min(R - 1, rr + 5); r++) HH[tt * R + r] = 0;
        }
      }
      return out;
    }
    var HH = new Float32Array(H.length); // two neighbouring rho bins count together
    for (t = 0; t < NT; t++) for (r = 1; r < R - 1; r++) HH[t * R + r] = H[t * R + r] + 0.5 * (H[t * R + r - 1] + H[t * R + r + 1]);

    var V = peaks(true, 11), Ho = peaks(false, 11);
    // a paper cut by the photo's edge: the photo's own border may stand in for a missing side
    V.push({ c: 1, s: 0, r: 1, border: true }, { c: 1, s: 0, r: w - 2, border: true });
    Ho.push({ c: 0, s: 1, r: 1, border: true }, { c: 0, s: 1, r: h - 2, border: true });

    /** How much of the side a→b really has an edge under it; sign tells which side is brighter. */
    function support(a, b, L) {
      if (L.border) return { s: 0.42, p: 0 };
      var len = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(12, Math.round(len / 3)), hit = 0, pol = 0;
      for (var j = 0; j <= k; j++) {
        var px = a[0] + (b[0] - a[0]) * j / k, py = a[1] + (b[1] - a[1]) * j / k, ok = 0;
        for (var d = -2; d <= 2; d++) {
          var X = Math.round(px + L.c * d), Y = Math.round(py + L.s * d);
          if (X < 1 || Y < 1 || X >= w - 1 || Y >= h - 1) continue;
          var ii = Y * w + X;
          if (!edge[ii]) continue;
          var dot = (g.gx[ii] * L.c + g.gy[ii] * L.s) / g.mag[ii];
          if (Math.abs(dot) > 0.9) { ok = dot > 0 ? 1 : -1; break; }
        }
        if (ok) { hit++; pol += ok; }
      }
      return { s: hit / (k + 1), p: pol / (k + 1) };
    }
    function cross(A, B) { var d = A.c * B.s - A.s * B.c; return Math.abs(d) < 0.25 ? null : [(A.r * B.s - B.r * A.s) / d, (A.c * B.r - B.c * A.r) / d]; }
    var xs = V.map(function (v) { return Ho.map(function (z) { return cross(v, z); }); });
    var best = null, mg = 0.04, a, b, c, d;
    for (a = 0; a < V.length; a++) for (b = 0; b < V.length; b++) {
      if (a === b) continue;
      for (c = 0; c < Ho.length; c++) for (d = 0; d < Ho.length; d++) {
        if (c === d) continue;
        var brd = V[a].border + V[b].border + Ho[c].border + Ho[d].border;
        if (brd > 2) continue;
        var Q = [xs[a][c], xs[b][c], xs[b][d], xs[a][d]];
        if (!Q[0] || !Q[1] || !Q[2] || !Q[3]) continue;
        if (Q[0][0] >= Q[1][0] || Q[3][0] >= Q[2][0] || Q[0][1] >= Q[3][1] || Q[1][1] >= Q[2][1]) continue;
        var bad = false, area = 0;
        for (i = 0; i < 4 && !bad; i++) {
          var P = Q[i], N = Q[(i + 1) % 4], M = Q[(i + 3) % 4];
          if (P[0] < -mg * w || P[0] > w * (1 + mg) || P[1] < -mg * h || P[1] > h * (1 + mg)) bad = true;
          var u1 = N[0] - P[0], u2 = N[1] - P[1], v1 = M[0] - P[0], v2 = M[1] - P[1];
          if (Math.abs(u1 * v1 + u2 * v2) > 0.6 * Math.hypot(u1, u2) * Math.hypot(v1, v2)) bad = true; // corners 53°..127°
          area += P[0] * N[1] - N[0] * P[1];
        }
        area = area / 2 / n;
        if (bad || area < 0.1) continue;
        var S = [support(Q[0], Q[1], Ho[c]), support(Q[1], Q[2], V[b]), support(Q[3], Q[2], Ho[d]), support(Q[0], Q[3], V[a])];
        var mn = 1, sum = 0;
        for (i = 0; i < 4; i++) { mn = Math.min(mn, S[i].s); sum += S[i].s; }
        if (mn < 0.3) continue;
        // paper brighter (or darker) than the table on all sides: lines look inwards the same way
        var inw = [S[0].p * (Ho[c].s > 0 ? 1 : -1), -S[1].p * (V[b].c > 0 ? 1 : -1), -S[2].p * (Ho[d].s > 0 ? 1 : -1), S[3].p * (V[a].c > 0 ? 1 : -1)];
        var same = Math.abs(inw[0] + inw[1] + inw[2] + inw[3]) / 4;
        var sc = (0.6 * sum / 4 + 0.4 * mn + 0.2 * same) * Math.pow(area, 0.3) * (1 - 0.06 * brd);
        if (!best || sc > best.score) best = { score: sc, q: Q, L: [Ho[c], V[b], Ho[d], V[a]], min: mn, avg: sum / 4 };
      }
    }
    if (!best || best.avg < 0.5) return null;

    // fit each side again on its own edge points (sub-pixel), then meet the sides
    var L = best.L.map(function (l, k) {
      if (l.border) return l;
      return refit(l, best.q[k], best.q[(k + 1) % 4]);
    });
    function refit(l, A, B) {
      var pts = [], len = Math.hypot(B[0] - A[0], B[1] - A[1]), k = Math.round(len), nx = l.c, ny = l.s;
      for (var j = Math.round(k * 0.03); j < k * 0.97; j++) {
        var px = A[0] + (B[0] - A[0]) * j / k, py = A[1] + (B[1] - A[1]) * j / k;
        for (var d = 0; d <= 5; d++) {
          var dd = d & 1 ? (d + 1) / 2 : -d / 2, X = Math.round(px + nx * dd), Y = Math.round(py + ny * dd), ii = Y * w + X;
          if (X < 2 || Y < 2 || X >= w - 2 || Y >= h - 2 || !edge[ii]) continue;
          if (Math.abs(g.gx[ii] * nx + g.gy[ii] * ny) < 0.9 * g.mag[ii]) continue;
          var o = Math.abs(nx) > Math.abs(ny) ? 1 : w, m0 = g.mag[ii - o], m1 = g.mag[ii], m2 = g.mag[ii + o], den = m0 - 2 * m1 + m2;
          var off = den < 0 ? Math.max(-0.5, Math.min(0.5, 0.5 * (m0 - m2) / den)) : 0;
          pts.push(o === 1 ? [X + off, Y] : [X, Y + off]);
          break;
        }
      }
      if (pts.length < 10) return l;
      var res = l;
      for (var it = 0; it < 3; it++) {
        var sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0, c0 = 0;
        for (j = 0; j < pts.length; j++) {
          if (it && Math.abs(pts[j][0] * res.c + pts[j][1] * res.s - res.r) > 1.6 / it) continue;
          c0++; sx += pts[j][0]; sy += pts[j][1]; sxx += pts[j][0] * pts[j][0]; syy += pts[j][1] * pts[j][1]; sxy += pts[j][0] * pts[j][1];
        }
        if (c0 < 10) break;
        var mx = sx / c0, my = sy / c0, an = 0.5 * Math.atan2(2 * (sxy / c0 - mx * my), sxx / c0 - mx * mx - syy / c0 + my * my) + Math.PI / 2;
        res = { c: Math.cos(an), s: Math.sin(an), r: mx * Math.cos(an) + my * Math.sin(an) };
      }
      return Math.abs(res.c * l.c + res.s * l.s) > 0.99 ? res : l;
    }
    var F = [cross(L[3], L[0]), cross(L[1], L[0]), cross(L[1], L[2]), cross(L[3], L[2])];
    if (!F[0] || !F[1] || !F[2] || !F[3]) F = best.q;
    return {
      quad: F.map(function (p) { return [Math.max(0, Math.min(1, (p[0] + 0.5) / w)), Math.max(0, Math.min(1, (p[1] + 0.5) / h))]; }),
      score: best.score
    };
  }

  // ---------- flattening ----------

  /** Real width / height of the paper from its four corners in the photo (Zhang & He, "whiteboard scanning"). */
  function aspect(Q, w, h) {
    function d(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }
    var simple = (d(Q[0], Q[1]) + d(Q[3], Q[2])) / (d(Q[0], Q[3]) + d(Q[1], Q[2])), res = simple;
    var u0 = w / 2, v0 = h / 2;
    var m1 = [Q[0][0] - u0, Q[0][1] - v0, 1], m2 = [Q[1][0] - u0, Q[1][1] - v0, 1], m3 = [Q[3][0] - u0, Q[3][1] - v0, 1], m4 = [Q[2][0] - u0, Q[2][1] - v0, 1];
    function cr(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
    function dt(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
    var k2 = dt(cr(m1, m4), m3) / dt(cr(m2, m4), m3), k3 = dt(cr(m1, m4), m2) / dt(cr(m3, m4), m2);
    var n2 = [k2 * m2[0] - m1[0], k2 * m2[1] - m1[1], k2 - 1], n3 = [k3 * m3[0] - m1[0], k3 * m3[1] - m1[1], k3 - 1];
    var f2 = -(n2[0] * n3[0] + n2[1] * n3[1]) / (n2[2] * n3[2]), mx = Math.max(w, h);
    if (Math.abs(n2[2]) > 0.02 && Math.abs(n3[2]) > 0.02 && f2 > 0.25 * mx * mx && f2 < 6 * mx * mx) {
      var z = Math.sqrt(((n2[0] * n2[0] + n2[1] * n2[1]) / f2 + n2[2] * n2[2]) / ((n3[0] * n3[0] + n3[1] * n3[1]) / f2 + n3[2] * n3[2]));
      if (z / simple > 0.7 && z / simple < 1.4) res = z;
    }
    var A4 = Math.SQRT2;
    if (Math.abs(res * A4 - 1) < 0.07) res = 1 / A4; else if (Math.abs(res / A4 - 1) < 0.07) res = A4;
    return res;
  }

  function warp(src, w, h, quad, max) {
    var Q = quad.map(function (p) { return [p[0] * w, p[1] * h]; });
    function d(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }
    var full = quad.every(function (p, i) { return p[0] === (i === 1 || i === 2 ? 1 : 0) && p[1] === (i > 1 ? 1 : 0); });
    var long = Math.max(d(Q[0], Q[1]), d(Q[1], Q[2]), d(Q[2], Q[3]), d(Q[3], Q[0])), ar = full ? w / h : aspect(Q, w, h);
    long = Math.max(16, Math.min(max || 2400, Math.round(long)));
    var W = ar >= 1 ? long : Math.max(8, Math.round(long * ar)), H = ar >= 1 ? Math.max(8, Math.round(long / ar)) : long;
    // unit square → quad
    var x0 = Q[0][0], y0 = Q[0][1], x1 = Q[1][0], y1 = Q[1][1], x2 = Q[2][0], y2 = Q[2][1], x3 = Q[3][0], y3 = Q[3][1];
    var sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3, dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2, den = dx1 * dy2 - dx2 * dy1;
    var g = (sx * dy2 - dx2 * sy) / den, k = (dx1 * sy - sx * dy1) / den;
    var a = x1 - x0 + g * x1, b = x3 - x0 + k * x3, dd = y1 - y0 + g * y1, e = y3 - y0 + k * y3;
    var IN = full ? 0 : 0.005, IS = 1 - 2 * IN; // a hair inside the paper, so no line of the table is left along the edges
    var out = new Uint8ClampedArray(W * H * 4), o = 0, w1 = w - 1, h1 = h - 1;
    for (var y = 0; y < H; y++) {
      var v = IN + IS * (y + 0.5) / H, bx = b * v + x0, by = e * v + y0, bz = k * v + 1;
      for (var x = 0; x < W; x++, o += 4) {
        var u = IN + IS * (x + 0.5) / W, z = g * u + bz, X = (a * u + bx) / z - 0.5, Y = (dd * u + by) / z - 0.5;
        if (X < 0) X = 0; else if (X > w1) X = w1;
        if (Y < 0) Y = 0; else if (Y > h1) Y = h1;
        var xi = X | 0, yi = Y | 0, fx = X - xi, fy = Y - yi, p = (yi * w + xi) * 4, r = xi < w1 ? 4 : 0, s = yi < h1 ? w * 4 : 0;
        var c0 = (1 - fx) * (1 - fy), c1 = fx * (1 - fy), c2 = (1 - fx) * fy, c3 = fx * fy;
        out[o] = src[p] * c0 + src[p + r] * c1 + src[p + s] * c2 + src[p + r + s] * c3 + 0.5;
        out[o + 1] = src[p + 1] * c0 + src[p + r + 1] * c1 + src[p + s + 1] * c2 + src[p + r + s + 1] * c3 + 0.5;
        out[o + 2] = src[p + 2] * c0 + src[p + r + 2] * c1 + src[p + s + 2] * c2 + src[p + r + s + 2] * c3 + 0.5;
        out[o + 3] = 255;
      }
    }
    return { data: out, w: W, h: H };
  }

  function rotate(src, w, h, turns) {
    turns = ((turns % 4) + 4) % 4;
    if (!turns) return { data: src, w: w, h: h };
    var S = new Uint32Array(src.buffer, src.byteOffset, w * h), O = new Uint32Array(w * h), W = turns & 1 ? h : w, H = turns & 1 ? w : h, i = 0, x, y;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++, i++)
      O[turns === 1 ? x * W + (W - 1 - y) : turns === 2 ? (H - 1 - y) * W + (W - 1 - x) : (H - 1 - x) * W + y] = S[i];
    return { data: new Uint8ClampedArray(O.buffer), w: W, h: H };
  }

  // ---------- filters ----------

  /** The empty paper's colour everywhere (light, shadows, yellow lamp), as a small map: bright percentile of each block, then smoothed. */
  function paper(d, w, h) {
    var B = Math.max(8, Math.round(Math.max(w, h) / 60)), gw = Math.ceil(w / B), gh = Math.ceil(h / B), map = [], c, x, y;
    for (c = 0; c < 3; c++) {
      var m = new Float32Array(gw * gh), hist = new Int32Array(256);
      for (var j = 0; j < gh; j++) for (var i = 0; i < gw; i++) {
        hist.fill(0);
        var n = 0, x1 = Math.min(w, (i + 1) * B), y1 = Math.min(h, (j + 1) * B);
        for (y = j * B; y < y1; y += 2) for (x = i * B; x < x1; x += 2) { hist[d[(y * w + x) * 4 + c]]++; n++; }
        var k = 255, s = 0;
        while (k > 0 && (s += hist[k]) < n * 0.2) k--;
        m[j * gw + i] = k;
      }
      m = spread(m, gw, gh, 2, 1);          // over big letters and lines…
      m = spread(m, gw, gh, 2, -1);         // …then back, so the map follows the edge of a hand's shadow
      m = spread(m, gw, gh, 1, 0);
      var srt = Float32Array.from(m).sort(), lo = srt[(srt.length * 0.8) | 0] * 0.42; // a dark photo on the page is not a shadow
      for (i = 0; i < m.length; i++) m[i] = Math.max(m[i], lo, 24);
      map.push(m);
    }
    return { m: map, B: B, gw: gw, gh: gh };
  }
  /** mode 1 = max, -1 = min, 0 = mean of the neighbours within r. */
  function spread(m, w, h, r, mode) {
    for (var pass = 0; pass < 2; pass++) {
      var o = new Float32Array(m.length), st = pass ? w : 1, L = pass ? h : w, K = pass ? w : h, ot = pass ? 1 : w;
      for (var k = 0; k < K; k++) for (var i = 0; i < L; i++) {
        var a = mode < 0 ? 1e9 : 0, n = 0;
        for (var t = Math.max(0, i - r); t <= Math.min(L - 1, i + r); t++) { var v = m[k * ot + t * st]; if (mode > 0) a = Math.max(a, v); else if (mode < 0) a = Math.min(a, v); else { a += v; n++; } }
        o[k * ot + i * st] = mode ? a : a / n;
      }
      m = o;
    }
    return m;
  }

  function filter(d, w, h, name, k) {
    k = k || 0;
    var i, x, y, c, lut;
    if (name === "orig" || !name) {
      if (!k) return d;
      lut = curve(0, 255, 1 + k * 0.7);
      for (i = 0; i < d.length; i += 4) { d[i] = lut[d[i]]; d[i + 1] = lut[d[i + 1]]; d[i + 2] = lut[d[i + 2]]; }
      return d;
    }
    var P = paper(d, w, h), B = P.B, gw = P.gw, gh = P.gh, row = [new Float32Array(gw), new Float32Array(gw), new Float32Array(gw)];
    var gray = name !== "magic", L = gray && name === "bw" ? new Uint8Array(w * h) : null;
    // after dividing by the paper: 255 = paper. The curve makes paper pure white and ink dark.
    lut = curve(name === "magic" ? 34 : 40, 232, 1.15 + k * 0.6);
    var gx0 = new Int32Array(w), gfx = new Float32Array(w);
    for (x = 0; x < w; x++) { var gx = Math.max(0, Math.min(gw - 1.001, (x + 0.5) / B - 0.5)); gx0[x] = gx; gfx[x] = gx - gx0[x]; }
    if (gw < 2 || gh < 2) return d;
    for (y = 0; y < h; y++) {
      var gy = Math.max(0, Math.min(gh - 1.001, (y + 0.5) / B - 0.5)), j = gy | 0, fy = gy - j;
      for (c = 0; c < 3; c++) for (i = 0; i < gw; i++) row[c][i] = P.m[c][j * gw + i] * (1 - fy) + P.m[c][(j + 1) * gw + i] * fy;
      for (x = 0; x < w; x++) {
        i = (y * w + x) * 4;
        var g = gx0[x], f = gfx[x], e = 1 - f;
        var r = d[i] * 255 / (row[0][g] * e + row[0][g + 1] * f), v = d[i + 1] * 255 / (row[1][g] * e + row[1][g + 1] * f), b = d[i + 2] * 255 / (row[2][g] * e + row[2][g + 1] * f);
        if (gray) {
          var l = 0.3 * r + 0.59 * v + 0.11 * b; l = l > 255 ? 255 : l | 0;
          if (L) L[y * w + x] = l; else d[i] = d[i + 1] = d[i + 2] = lut[l];
        } else { // keep ink colours (blue pen, red stamp) and lift them a little
          var a = (r + v + b) / 3, q = 1.35;
          d[i] = lut[clamp(a + (r - a) * q)]; d[i + 1] = lut[clamp(a + (v - a) * q)]; d[i + 2] = lut[clamp(a + (b - a) * q)];
        }
      }
    }
    if (L) bw(L, d, w, h, k);
    return d;
  }
  function clamp(v) { return v < 0 ? 0 : v > 255 ? 255 : v | 0; }
  function curve(lo, hi, gamma) {
    var t = new Uint8ClampedArray(256);
    for (var i = 0; i < 256; i++) t[i] = 255 * Math.pow(Math.max(0, Math.min(1, (i - lo) / (hi - lo))), Math.max(0.3, gamma)) + 0.5;
    return t;
  }
  /** Black / white by comparing with the neighbourhood mean; a narrow grey ramp keeps letter edges smooth. */
  function bw(L, d, w, h, k) {
    var S = new Float64Array((w + 1) * (h + 1)), x, y, W = w + 1, r = Math.max(6, Math.round(Math.max(w, h) / 70)), T = 0.86 + k * 0.1;
    for (y = 0; y < h; y++) { var s = 0; for (x = 0; x < w; x++) { s += L[y * w + x]; S[(y + 1) * W + x + 1] = S[y * W + x + 1] + s; } }
    for (y = 0; y < h; y++) {
      var y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
      for (x = 0; x < w; x++) {
        var x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1), m = (S[y1 * W + x1] - S[y0 * W + x1] - S[y1 * W + x0] + S[y0 * W + x0]) / ((x1 - x0) * (y1 - y0));
        var t = Math.max(95, Math.min(225, m * T)), v = (L[y * w + x] - t) * 9 + 128, i = (y * w + x) * 4;
        d[i] = d[i + 1] = d[i + 2] = v;
      }
    }
  }

  root.Scan = { detect: detect, warp: warp, rotate: rotate, filter: filter };
  if (typeof module !== "undefined" && module.exports) module.exports = root.Scan;
})(typeof self !== "undefined" ? self : globalThis);
