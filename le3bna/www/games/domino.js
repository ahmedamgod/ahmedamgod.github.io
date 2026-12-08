// دومينو — 28 tiles (0..6), 7 each, the rest is the pile (same shuffle on both phones from the seed).
// Play a tile that matches an end of the line. No tile fits → draw from the pile; pile empty → pass.
// First to empty their hand wins; if nobody can play, the smaller total of dots wins.
// Tile code = a*10+b (a ≤ b). Move = {k: code, e: 0 (left) | 1 (right)} or 'd' (draw) or 'x' (pass).
addGame({
  id: 'dom', name: 'دومينو', icon: '⚅⚃', color: '#37474f',
  rules: 'كل واحد معاه 7 حتت.\nفي دورك حط حتة رقمها زي طرف من أطراف الخط.\nلو مفيش حتة تنفع، اسحب من الكومة. ولو الكومة خلصت، عدّي.\nاللي يخلّص حتته الأول يكسب.\nلو الخط اتقفل ومحدش عارف يلعب، اللي مجموع نقطه أقل يكسب.',
  secret: true,
  init: function (r) {
    var all = [];
    for (var a = 0; a <= 6; a++) for (var b = a; b <= 6; b++) all.push(a * 10 + b);
    U.shuffle(all, r);
    return {h: [all.slice(0, 7), all.slice(7, 14)], pile: all.slice(14), line: [], t: 0, pass: 0, last: null};
  },
  A: function (k) { return Math.floor(k / 10); },
  B: function (k) { return k % 10; },
  ends: function (s) { return s.line.length ? [s.line[0][0], s.line[s.line.length - 1][1]] : null; },
  fits: function (s, k) {      // ends where tile k can go: [] / [0] / [1] / [0,1]
    var e = this.ends(s), a = this.A(k), b = this.B(k), out = [];
    if (!e) return [0];
    if (a === e[0] || b === e[0]) out.push(0);
    if (a === e[1] || b === e[1]) out.push(1);
    return out;
  },
  playable: function (s, p) {
    var out = [];
    for (var i = 0; i < s.h[p].length; i++) {
      var f = this.fits(s, s.h[p][i]);
      for (var j = 0; j < f.length; j++) out.push({k: s.h[p][i], e: f[j]});
    }
    return out;
  },
  turn: function (s) { return s.t; },
  apply: function (s, m, p) {
    if (p !== s.t || this.result(s)) return null;
    var n = {h: [s.h[0].slice(), s.h[1].slice()], pile: s.pile.slice(), line: s.line.slice(), t: s.t, pass: s.pass, last: null};
    var can = this.playable(s, p).length > 0;
    if (m === 'd') {
      if (can || !s.pile.length) return null;
      n.h[p].push(n.pile.shift());
      n.last = {p: p, d: 1};
      return n;
    }
    if (m === 'x') {
      if (can || s.pile.length) return null;
      n.pass++;
      n.t = 1 - p;
      n.last = {p: p, x: 1};
      return n;
    }
    if (!m || typeof m.k !== 'number' || (m.e !== 0 && m.e !== 1)) return null;
    var at = n.h[p].indexOf(m.k);
    if (at < 0 || !U.has(this.fits(s, m.k), m.e)) return null;
    var a = this.A(m.k), b = this.B(m.k), e = this.ends(s);
    n.h[p].splice(at, 1);
    if (!e) n.line.push([a, b]);
    else if (m.e === 0) n.line.unshift(b === e[0] ? [a, b] : [b, a]);
    else n.line.push(a === e[1] ? [a, b] : [b, a]);
    n.pass = 0;
    n.t = 1 - p;
    n.last = {p: p, k: m.k, e: m.e};
    return n;
  },
  dots: function (h) { var t = 0; for (var i = 0; i < h.length; i++) t += this.A(h[i]) + this.B(h[i]); return t; },
  result: function (s) {
    if (!s.h[0].length) return {winner: 0, text: 'خلّص حتته'};
    if (!s.h[1].length) return {winner: 1, text: 'خلّص حتته'};
    if (s.pass >= 2) {
      var a = this.dots(s.h[0]), b = this.dots(s.h[1]);
      return {winner: a < b ? 0 : b < a ? 1 : -1, text: 'اتقفلت — النقط ' + Math.min(a, b) + ' و ' + Math.max(a, b)};
    }
    return null;
  },
  ai: function (s, p, lv) {
    var opts = this.playable(s, p);
    if (!opts.length) return s.pile.length ? 'd' : 'x';
    if (lv === 1) return AI.rand(opts);
    var self = this, best = null, bv = -1e9;
    for (var i = 0; i < opts.length; i++) {
      var k = opts[i].k, a = this.A(k), b = this.B(k), v = a + b + Math.random();
      if (lv === 3) {
        if (a === b) v += 6;
        // how many of my other tiles fit the end this leaves open
        var e = this.ends(s), open = !e ? (a === b ? a : -1) : opts[i].e === 0 ? (b === e[0] ? a : b) : (a === e[1] ? b : a);
        for (var j = 0; j < s.h[p].length; j++) {
          var t = s.h[p][j];
          if (t !== k && (self.A(t) === open || self.B(t) === open)) v += 2;
        }
      }
      if (v > bv) { bv = v; best = opts[i]; }
    }
    return best;
  },
  tile: function (a, b, big, hi) {
    var t = U.el('div');
    var w = big ? 34 : 24;
    t.style.cssText = 'display:inline-block;margin:2px;border-radius:6px;background:' + (hi ? '#fff59d' : '#fafafa') +
      ';color:#222;font-weight:bold;font-size:' + (big ? 20 : 15) + 'px;border:2px solid ' + (hi ? '#fbc02d' : '#90a4ae') +
      ';vertical-align:middle;text-align:center;line-height:' + (big ? 30 : 22) + 'px';
    var x = U.el('div', null, a), y = U.el('div', null, b);
    x.style.cssText = y.style.cssText = 'display:inline-block;width:' + w + 'px';
    x.style.borderRight = '2px solid #b0bec5';
    t.appendChild(x);
    t.appendChild(y);
    return t;
  },
  pick: null, pickKey: '',
  view: function (box, s, me, act, info) {
    var self = this, them = 1 - me, key = JSON.stringify(s.line) + s.h[me].length + s.t;
    if (key !== this.pickKey) { this.pick = null; this.pickKey = key; }
    var res = this.result(s);
    var top = U.el('div', 'players');
    top.appendChild(U.el('span', s.t === them ? 'on' : '', info.names[them] + ': ' + s.h[them].length + ' حتت'));
    top.appendChild(U.el('span', null, 'الكومة: ' + s.pile.length));
    box.appendChild(top);
    // their hand: backs (shown at the end)
    var th = U.el('div');
    for (var i = 0; i < s.h[them].length; i++) {
      if (res) th.appendChild(this.tile(this.A(s.h[them][i]), this.B(s.h[them][i]), false, false));
      else {
        var bk = U.el('div');
        bk.style.cssText = 'display:inline-block;width:16px;height:28px;margin:1px;border-radius:4px;background:#90a4ae';
        th.appendChild(bk);
      }
    }
    box.appendChild(th);
    // the line
    var area = U.el('div');
    area.setAttribute('dir', 'ltr');
    area.style.cssText = 'background:#2e7d32;border-radius:14px;margin:8px;padding:8px;min-height:70px';
    if (!s.line.length) area.appendChild(U.el('div', null, 'الخط فاضي — أول حتة تتحط في أي مكان'));
    var lastK = s.last && s.last.k !== undefined ? s.last.k : -1;
    for (var j = 0; j < s.line.length; j++) {
      var tl = s.line[j], code = Math.min(tl[0], tl[1]) * 10 + Math.max(tl[0], tl[1]);
      area.appendChild(this.tile(tl[0], tl[1], false, code === lastK && ((s.last.e === 0 && j === 0) || (s.last.e === 1 && j === s.line.length - 1))));
    }
    box.appendChild(area);
    if (s.last && s.last.p === them && !res) {
      box.appendChild(U.el('div', 'players', info.names[them] + (s.last.d ? ' سحب من الكومة' : s.last.x ? ' عدّى (مفيش معاه)' : ' لعب الحتة المنوّرة')));
    }
    // my hand
    box.appendChild(U.el('div', 'players', 'حتتك (' + s.h[me].length + ')' + (act ? ' — دوس على حتة' : '')));
    var mine = U.el('div');
    mine.setAttribute('dir', 'ltr');
    var opts = act ? this.playable(s, me) : [];
    for (var q = 0; q < s.h[me].length; q++) {
      (function (k) {
        var f = act ? self.fits(s, k) : [];
        var t = self.tile(self.A(k), self.B(k), true, f.length > 0 || self.pick === k);
        if (act && !f.length) t.style.opacity = '.45';
        if (f.length) t.onclick = function () {
          var e = self.ends(s);
          if (f.length === 1 || !e || e[0] === e[1]) act({k: k, e: f[0]});
          else { self.pick = k; renderGame(); }
        };
        mine.appendChild(t);
      })(s.h[me][q]);
    }
    box.appendChild(mine);
    if (act && this.pick !== null) {
      var row = U.el('div', 'row'), k2 = this.pick;
      var lb = U.el('button', 'btn', '⬅ على الشمال');
      var rb = U.el('button', 'btn', 'على اليمين ➡');
      lb.style.cssText = rb.style.cssText = 'width:45%;margin:8px 4px';
      lb.onclick = function () { self.pick = null; act({k: k2, e: 0}); };
      rb.onclick = function () { self.pick = null; act({k: k2, e: 1}); };
      row.appendChild(lb);
      row.appendChild(rb);
      box.appendChild(row);
    }
    if (act && !opts.length) {
      var b = U.el('button', 'btn big', s.pile.length ? '⬇ اسحب من الكومة' : '⏭ عدّي (مفيش معاك)');
      b.style.cssText = 'max-width:340px;margin:10px auto 0';
      b.onclick = function () { act(s.pile.length ? 'd' : 'x'); };
      box.appendChild(b);
    }
  }
});
