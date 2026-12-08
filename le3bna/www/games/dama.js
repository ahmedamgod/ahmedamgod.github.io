// داما (المصرية/التركي) — 8x8, 16 pieces each on the 2nd+3rd rows. Pieces move straight (forward or sideways),
// never diagonally. Jumps are forced and you must take the most pieces possible. A piece reaching the last row
// becomes a king (يطير): moves any distance in the 4 directions and captures from a distance.
// Board: row 0 top … row 7 bottom. Player 0 starts on rows 5-6 and moves up. Values: -1 empty, 0/1 man, 2/3 king (2+p).
// Move = path of squares [from, step1, step2, ...].
addGame({
  id: 'dama', name: 'الداما', icon: '⚪⚫', color: '#5d4037',
  rules: 'الحجر بيمشي خطوة لقدام أو يمين أو شمال (مش بالورب ومش لورا).\nالأكل إجباري: تنط فوق حجر التاني لمربع فاضي وراه، وتكمّل أكل لو تقدر — ولازم تاكل أكبر عدد ممكن.\nلما حجرك يوصل آخر صف يبقى «شيخ» يطير في الأربع اتجاهات ويأكل من بعيد.\nاللي يخلّص حجارة التاني أو يقفّله يكسب.',
  DIRS: [[-1, 0], [1, 0], [0, -1], [0, 1]],
  init: function () {
    var b = U.arr(64, -1);
    for (var c = 0; c < 8; c++) { b[8 + c] = 1; b[16 + c] = 1; b[40 + c] = 0; b[48 + c] = 0; }
    return {b: b, t: 0, last: null, quiet: 0};
  },
  owner: function (v) { return v < 0 ? -1 : v % 2; },
  isKing: function (v) { return v >= 2; },
  fwd: function (p) { return p === 0 ? -1 : 1; },
  dirsFor: function (v) {
    if (this.isKing(v)) return this.DIRS;
    return [[this.fwd(v % 2), 0], [0, -1], [0, 1]];
  },
  // All capture sequences from square sq for piece v (board b already without the piece on sq).
  caps: function (b, sq, v, path, lastDir, out) {
    var p = v % 2, r = Math.floor(sq / 8), c = sq % 8, found = false, ds = this.dirsFor(v);
    for (var k = 0; k < ds.length; k++) {
      var d = ds[k];
      if (lastDir && d[0] === -lastDir[0] && d[1] === -lastDir[1]) continue;   // no turning back
      var rr = r + d[0], cc = c + d[1];
      if (this.isKing(v)) { while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && b[rr * 8 + cc] === -1) { rr += d[0]; cc += d[1]; } }
      if (rr < 0 || rr > 7 || cc < 0 || cc > 7 || this.owner(b[rr * 8 + cc]) !== 1 - p) continue;
      var vr = rr, vc = cc;
      var lr = rr + d[0], lc = cc + d[1];
      while (lr >= 0 && lr < 8 && lc >= 0 && lc < 8 && b[lr * 8 + lc] === -1) {
        found = true;
        var nb = b.slice();
        nb[vr * 8 + vc] = -1;
        this.caps(nb, lr * 8 + lc, v, path.concat([lr * 8 + lc]), d, out);
        if (!this.isKing(v)) break;
        lr += d[0]; lc += d[1];
      }
    }
    if (!found && path.length > 1) out.push(path);
  },
  memo: {},
  memoKeys: [],
  legal: function (s, p) {
    var key = s.b.join(',') + '|' + p;
    if (this.memo[key]) return this.memo[key];
    var r0 = this.legal0(s, p);
    this.memo[key] = r0;
    this.memoKeys.push(key);
    if (this.memoKeys.length > 40) delete this.memo[this.memoKeys.shift()];
    return r0;
  },
  legal0: function (s, p) {
    var b = s.b, caps = [], best = 0, moves = [];
    for (var i = 0; i < 64; i++) {
      if (this.owner(b[i]) !== p) continue;
      var nb = b.slice(); nb[i] = -1;
      var out = [];
      this.caps(nb, i, b[i], [i], null, out);
      for (var j = 0; j < out.length; j++) caps.push(out[j]);
    }
    for (var a = 0; a < caps.length; a++) best = Math.max(best, caps[a].length);
    if (best > 1) {
      for (var a2 = 0; a2 < caps.length; a2++) if (caps[a2].length === best) moves.push(caps[a2]);
      return moves;
    }
    for (var q = 0; q < 64; q++) {
      if (this.owner(b[q]) !== p) continue;
      var r = Math.floor(q / 8), c = q % 8, ds = this.dirsFor(b[q]);
      for (var k = 0; k < ds.length; k++) {
        var rr = r + ds[k][0], cc = c + ds[k][1];
        while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && b[rr * 8 + cc] === -1) {
          moves.push([q, rr * 8 + cc]);
          if (!this.isKing(b[q])) break;
          rr += ds[k][0]; cc += ds[k][1];
        }
      }
    }
    return moves;
  },
  same: function (a, b) {
    if (!a || !b || a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  },
  turn: function (s) { return s.t; },
  apply: function (s, m, p) {
    if (p !== s.t || !(m instanceof Array) || this.result(s)) return null;
    var L = this.legal(s, p), ok = false;
    for (var i = 0; i < L.length; i++) if (this.same(L[i], m)) ok = true;
    if (!ok) return null;
    var n = U.clone(s), b = n.b, v = b[m[0]], took = 0;
    b[m[0]] = -1;
    for (var k = 1; k < m.length; k++) {
      var a = m[k - 1], z = m[k], dr = Math.floor(z / 8) - Math.floor(a / 8), dc = z % 8 - a % 8;
      var sr = dr ? dr / Math.abs(dr) : 0, sc = dc ? dc / Math.abs(dc) : 0;
      var r = Math.floor(a / 8) + sr, c = a % 8 + sc;
      while (r * 8 + c !== z) { if (b[r * 8 + c] !== -1) { b[r * 8 + c] = -1; took++; } r += sr; c += sc; }
    }
    var end = m[m.length - 1], row = Math.floor(end / 8);
    if (!this.isKing(v) && ((p === 0 && row === 0) || (p === 1 && row === 7))) v = 2 + p;
    b[end] = v;
    n.last = m;
    n.quiet = took ? 0 : n.quiet + 1;
    n.t = 1 - p;
    return n;
  },
  result: function (s) {
    var cnt = [0, 0];
    for (var i = 0; i < 64; i++) if (s.b[i] >= 0) cnt[s.b[i] % 2]++;
    if (!cnt[0]) return {winner: 1};
    if (!cnt[1]) return {winner: 0};
    if (!this.legal(s, s.t).length) return {winner: 1 - s.t, text: 'اتقفل'};
    if (s.quiet >= 80) return {winner: -1, text: '40 دور من غير أكل'};
    return null;
  },
  sel: null, selKey: '',
  view: function (box, s, me, act, info) {
    var self = this, them = 1 - me;
    var key = JSON.stringify(s.last) + s.t;
    if (key !== this.selKey) { this.sel = null; this.selKey = key; }
    var L = act ? this.legal(s, me) : [];
    var cnt = [0, 0];
    for (var q = 0; q < 64; q++) if (s.b[q] >= 0) cnt[s.b[q] % 2]++;
    var pl = U.el('div', 'players');
    pl.appendChild(U.el('span', s.t === me ? 'on' : '', (me === 0 ? '⚪' : '⚫') + ' ' + info.you + ': ' + cnt[me]));
    pl.appendChild(U.el('span', s.t === them ? 'on' : '', (them === 0 ? '⚪' : '⚫') + ' ' + info.names[them] + ': ' + cnt[them]));
    box.appendChild(pl);
    if (act && L.length && L[0].length > 2 || (act && L.length && this.isCapture(s, L[0]))) {
      box.appendChild(U.el('div', 'players', '⚠️ الأكل إجباري'));
    }
    var holder = U.el('div');
    box.appendChild(holder);
    function draw() {
      holder.innerHTML = '';
      var size = U.boardSize(), cs = Math.floor(size / 8) - 1;
      var frame = U.el('div');
      frame.setAttribute('dir', 'ltr');
      frame.style.cssText = 'display:inline-block;border:6px solid #3e2723;border-radius:8px';
      var path = self.sel || [];
      var cands = [];                 // legal moves that start with the selected path
      for (var i = 0; i < L.length; i++) {
        var okp = path.length > 0;
        for (var k = 0; k < path.length; k++) if (L[i][k] !== path[k]) okp = false;
        if (okp) cands.push(L[i]);
      }
      var targets = [];
      for (var j = 0; j < cands.length; j++) if (cands[j].length > path.length) targets.push(cands[j][path.length]);
      var starts = [];
      for (var t = 0; t < L.length; t++) if (!U.has(starts, L[t][0])) starts.push(L[t][0]);
      var lastSq = s.last || [];
      for (var vr = 0; vr < 8; vr++) {
        var row = U.el('div', 'row');
        for (var vc = 0; vc < 8; vc++) {
          (function (sq) {
            var cell = U.el('div', 'cell');
            cell.style.cssText = 'width:' + cs + 'px;height:' + cs + 'px;background:' +
              ((Math.floor(sq / 8) + sq % 8) % 2 ? '#a1887f' : '#d7ccc8');
            if (U.has(lastSq, sq)) cell.style.background = '#c5e1a5';
            var cur = path.length ? path[path.length - 1] : -1;
            var v = s.b[sq];
            if (path.length && sq === path[0]) v = -1;           // piece lifted
            if (sq === cur) v = s.b[path[0]];
            if (v >= 0) {
              var d = U.el('div', 'cell', self.isKing(v) ? '👑' : '');
              d.style.cssText = 'width:80%;height:80%;border-radius:50%;font-size:' + Math.floor(cs * 0.4) + 'px;background:' +
                (v % 2 === 0 ? '#fafafa' : '#212121') + ';box-shadow:inset 0 -3px 0 rgba(0,0,0,.35)' +
                (sq === cur ? ',0 0 0 3px #ffeb3b' : '');
              cell.appendChild(d);
            }
            if (U.has(targets, sq)) cell.appendChild(U.el('div', 'hint'));
            if (act) cell.onclick = function () {
              if (U.has(targets, sq)) {
                self.sel = path.concat([sq]);
                for (var z = 0; z < cands.length; z++) {
                  if (self.same(cands[z], self.sel)) { var mv = self.sel; self.sel = null; act(mv); return; }
                }
                draw();
              } else if (U.has(starts, sq)) {
                self.sel = [sq];
                draw();
              } else if (path.length === 1) {
                self.sel = null;
                draw();
              }
            };
            row.appendChild(cell);
          })(me === 0 ? vr * 8 + vc : 63 - (vr * 8 + vc));
        }
        frame.appendChild(row);
      }
      holder.appendChild(frame);
    }
    draw();
  },
  isCapture: function (s, m) {
    var a = m[0], z = m[1], dr = Math.floor(z / 8) - Math.floor(a / 8), dc = z % 8 - a % 8;
    var sr = dr ? dr / Math.abs(dr) : 0, sc = dc ? dc / Math.abs(dc) : 0;
    var r = Math.floor(a / 8) + sr, c = a % 8 + sc;
    while (r * 8 + c !== z) { if (s.b[r * 8 + c] !== -1) return true; r += sr; c += sc; }
    return false;
  }
});
