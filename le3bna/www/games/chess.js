// شطرنج — full rules (castling, en passant, promotion with choice, check/mate/stalemate, 50-move rule).
// Board index 0 = a8 … 63 = h1. White = uppercase = player 0. Move = [from, to, promo?] (promo 'q','r','b','n').
addGame({
  id: 'chess', name: 'الشطرنج', icon: '♞', color: '#455a64',
  rules: 'الشطرنج العادي بكل قوانينه (التبييت، الأكل بالمرور، ترقية العسكري).\nدوس على قطعتك، هتظهر الأماكن اللي تقدر تروحها، ودوس على المكان.\nاللي يكسب: يعمل «كش مات» للملك.',
  init: function () {
    var r = 'rnbqkbnr', b = [];
    for (var i = 0; i < 8; i++) b.push(r.charAt(i));
    for (i = 0; i < 8; i++) b.push('p');
    for (i = 0; i < 32; i++) b.push('');
    for (i = 0; i < 8; i++) b.push('P');
    for (i = 0; i < 8; i++) b.push(r.charAt(i).toUpperCase());
    return {b: b, t: 0, cr: 'KQkq', ep: -1, half: 0, last: null};
  },
  white: function (pc) { return pc !== '' && pc === pc.toUpperCase(); },
  side: function (pc) { return pc === '' ? -1 : (this.white(pc) ? 0 : 1); },
  attacked: function (b, sq, by) {      // is square sq attacked by player `by`?
    var r = Math.floor(sq / 8), c = sq % 8, i, k, rr, cc, pc;
    var pr = by === 0 ? r + 1 : r - 1, P = by === 0 ? 'P' : 'p';
    if (pr >= 0 && pr < 8) {
      if (c > 0 && b[pr * 8 + c - 1] === P) return true;
      if (c < 7 && b[pr * 8 + c + 1] === P) return true;
    }
    var N = by === 0 ? 'N' : 'n', KN = [[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]];
    for (i = 0; i < 8; i++) { rr = r + KN[i][0]; cc = c + KN[i][1]; if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && b[rr * 8 + cc] === N) return true; }
    var K = by === 0 ? 'K' : 'k';
    for (i = -1; i <= 1; i++) for (k = -1; k <= 1; k++) {
      if (!i && !k) continue;
      rr = r + i; cc = c + k;
      if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && b[rr * 8 + cc] === K) return true;
    }
    var lines = [[1,0,'RQ'],[-1,0,'RQ'],[0,1,'RQ'],[0,-1,'RQ'],[1,1,'BQ'],[1,-1,'BQ'],[-1,1,'BQ'],[-1,-1,'BQ']];
    for (i = 0; i < 8; i++) {
      rr = r + lines[i][0]; cc = c + lines[i][1];
      while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
        pc = b[rr * 8 + cc];
        if (pc !== '') {
          if (this.side(pc) === by && lines[i][2].indexOf(pc.toUpperCase()) >= 0) return true;
          break;
        }
        rr += lines[i][0]; cc += lines[i][1];
      }
    }
    return false;
  },
  kingSq: function (b, p) { var K = p === 0 ? 'K' : 'k'; for (var i = 0; i < 64; i++) if (b[i] === K) return i; return -1; },
  inCheck: function (s, p) { return this.attacked(s.b, this.kingSq(s.b, p), 1 - p); },
  pseudo: function (s, p) {
    var b = s.b, out = [], self = this;
    function add(f, t) {
      var pc = b[f];
      if ((pc === 'P' && t < 8) || (pc === 'p' && t >= 56)) { out.push([f, t, 'q']); out.push([f, t, 'r']); out.push([f, t, 'b']); out.push([f, t, 'n']); }
      else out.push([f, t]);
    }
    for (var f = 0; f < 64; f++) {
      var pc = b[f];
      if (this.side(pc) !== p) continue;
      var r = Math.floor(f / 8), c = f % 8, up = pc.toUpperCase(), i, rr, cc;
      if (up === 'P') {
        var d = p === 0 ? -1 : 1, start = p === 0 ? 6 : 1;
        rr = r + d;
        if (rr >= 0 && rr < 8 && b[rr * 8 + c] === '') {
          add(f, rr * 8 + c);
          if (r === start && b[(r + 2 * d) * 8 + c] === '') add(f, (r + 2 * d) * 8 + c);
        }
        for (i = -1; i <= 1; i += 2) {
          cc = c + i;
          if (cc < 0 || cc > 7 || rr < 0 || rr > 7) continue;
          var t = rr * 8 + cc;
          if (this.side(b[t]) === 1 - p || t === s.ep) add(f, t);
        }
      } else if (up === 'N' || up === 'K') {
        var J = up === 'N' ? [[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]]
          : [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
        for (i = 0; i < 8; i++) {
          rr = r + J[i][0]; cc = c + J[i][1];
          if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && this.side(b[rr * 8 + cc]) !== p) add(f, rr * 8 + cc);
        }
        if (up === 'K') {   // castling
          var home = p === 0 ? 60 : 4, ks = p === 0 ? 'K' : 'k', qs = p === 0 ? 'Q' : 'q';
          if (f === home && !this.attacked(b, f, 1 - p)) {
            if (s.cr.indexOf(ks) >= 0 && b[f + 1] === '' && b[f + 2] === '' && !this.attacked(b, f + 1, 1 - p) && !this.attacked(b, f + 2, 1 - p)) out.push([f, f + 2]);
            if (s.cr.indexOf(qs) >= 0 && b[f - 1] === '' && b[f - 2] === '' && b[f - 3] === '' && !this.attacked(b, f - 1, 1 - p) && !this.attacked(b, f - 2, 1 - p)) out.push([f, f - 2]);
          }
        }
      } else {
        var D = up === 'R' ? [[1,0],[-1,0],[0,1],[0,-1]] : up === 'B' ? [[1,1],[1,-1],[-1,1],[-1,-1]]
          : [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
        for (i = 0; i < D.length; i++) {
          rr = r + D[i][0]; cc = c + D[i][1];
          while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
            var sd = this.side(b[rr * 8 + cc]);
            if (sd === p) break;
            add(f, rr * 8 + cc);
            if (sd === 1 - p) break;
            rr += D[i][0]; cc += D[i][1];
          }
        }
      }
    }
    return out;
  },
  doMove: function (s, m) {   // no legality check
    var n = {b: s.b.slice(), t: s.t, cr: s.cr, ep: s.ep, half: s.half, last: s.last}, b = n.b, f = m[0], t = m[1], pc = b[f], up = pc.toUpperCase(), p = this.side(pc);
    var capture = b[t] !== '';
    if (up === 'P' && t === s.ep) { b[p === 0 ? t + 8 : t - 8] = ''; capture = true; }
    b[t] = pc;
    b[f] = '';
    if (up === 'P' && (t < 8 || t >= 56)) b[t] = p === 0 ? (m[2] || 'q').toUpperCase() : (m[2] || 'q');
    if (up === 'K' && Math.abs(t - f) === 2) {
      if (t > f) { b[f + 1] = b[f + 3]; b[f + 3] = ''; } else { b[f - 1] = b[f - 4]; b[f - 4] = ''; }
    }
    n.ep = up === 'P' && Math.abs(t - f) === 16 ? (f + t) / 2 : -1;
    var cr = n.cr;
    if (up === 'K') cr = cr.replace(p === 0 ? /[KQ]/g : /[kq]/g, '');
    if (f === 63 || t === 63) cr = cr.replace('K', '');
    if (f === 56 || t === 56) cr = cr.replace('Q', '');
    if (f === 7 || t === 7) cr = cr.replace('k', '');
    if (f === 0 || t === 0) cr = cr.replace('q', '');
    n.cr = cr;
    n.half = up === 'P' || capture ? 0 : n.half + 1;
    n.t = 1 - s.t;
    n.last = [f, t];
    return n;
  },
  memo: {},
  memoKeys: [],
  legal: function (s, p) {
    var key = s.b.join(',') + '|' + p + s.cr + s.ep;
    if (this.memo[key]) return this.memo[key];
    var ps = this.pseudo(s, p), out = [];
    for (var i = 0; i < ps.length; i++) {
      var n = this.doMove(s, ps[i]);
      if (!this.attacked(n.b, this.kingSq(n.b, p), 1 - p)) out.push(ps[i]);
    }
    this.memo[key] = out;
    this.memoKeys.push(key);
    if (this.memoKeys.length > 40) delete this.memo[this.memoKeys.shift()];
    return out;
  },
  turn: function (s) { return s.t; },
  apply: function (s, m, p) {
    if (p !== s.t || !(m instanceof Array) || s.half >= 100) return null;
    var L = this.legal(s, p);
    for (var i = 0; i < L.length; i++) {
      if (L[i][0] === m[0] && L[i][1] === m[1] && (L[i][2] || '') === (m[2] || '')) return this.doMove(s, m);
    }
    return null;
  },
  result: function (s) {
    if (!this.legal(s, s.t).length) {
      return this.inCheck(s, s.t) ? {winner: 1 - s.t, text: 'كش مات'} : {winner: -1, text: 'الملك اتحاصر (بات)'};
    }
    var rest = '';
    for (var i = 0; i < 64; i++) if (s.b[i] && s.b[i].toUpperCase() !== 'K') rest += s.b[i].toUpperCase();
    if (rest === '' || rest === 'N' || rest === 'B') return {winner: -1, text: 'مفيش قطع تكفي'};
    if (s.half >= 100) return {winner: -1, text: '50 نقلة من غير أكل'};
    return null;
  },
  status: function (s) { return this.inCheck(s, s.t) ? '⚠️ كش!' : ''; },
  GLYPH: {k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟'},
  sel: -1, selKey: '',
  view: function (box, s, me, act, info) {
    var self = this, them = 1 - me;
    var key = JSON.stringify(s.last) + s.t;
    if (key !== this.selKey) { this.sel = -1; this.selKey = key; }
    var L = act ? this.legal(s, me) : [];
    box.appendChild(U.el('div', 'players', info.you + ' ' + (me === 0 ? 'الأبيض ⚪' : 'الأسود ⚫') + ' — ' + info.names[them] + ' ' + (them === 0 ? 'الأبيض' : 'الأسود')));
    var holder = U.el('div');
    box.appendChild(holder);
    var checkSq = this.inCheck(s, s.t) ? this.kingSq(s.b, s.t) : -1;
    function draw() {
      holder.innerHTML = '';
      var size = U.boardSize(), cs = Math.floor(size / 8) - 1;
      var frame = U.el('div');
      frame.setAttribute('dir', 'ltr');
      frame.style.cssText = 'display:inline-block;border:5px solid #3e2723;border-radius:6px;position:relative';
      var targets = [];
      for (var i = 0; i < L.length; i++) if (L[i][0] === self.sel) targets.push(L[i][1]);
      var starts = [];
      for (var j = 0; j < L.length; j++) if (!U.has(starts, L[j][0])) starts.push(L[j][0]);
      var last = s.last || [];
      for (var vr = 0; vr < 8; vr++) {
        var row = U.el('div', 'row');
        for (var vc = 0; vc < 8; vc++) {
          (function (sq) {
            var light = (Math.floor(sq / 8) + sq % 8) % 2 === 0;
            var cell = U.el('div', 'cell');
            cell.style.cssText = 'width:' + cs + 'px;height:' + cs + 'px;background:' +
              (sq === checkSq ? '#ef5350' : sq === self.sel ? '#fff176' : U.has(last, sq) ? (light ? '#e6ee9c' : '#c0ca33') : (light ? '#f0d9b5' : '#b58863'));
            var pc = s.b[sq];
            if (pc) {
              var g = U.el('span', null, self.GLYPH[pc.toLowerCase()] + '︎');
              g.style.cssText = 'font-size:' + Math.floor(cs * 0.78) + 'px;line-height:1;color:' + (self.white(pc) ? '#fff' : '#111') +
                ';text-shadow:' + (self.white(pc) ? '0 0 2px #000,0 0 2px #000,0 0 1px #000' : '0 0 2px #fff');
              cell.appendChild(g);
            }
            if (U.has(targets, sq)) cell.appendChild(U.el('div', 'hint'));
            if (act) cell.onclick = function () {
              if (U.has(targets, sq)) {
                var f = self.sel, promo = false;
                for (var z = 0; z < L.length; z++) if (L[z][0] === f && L[z][1] === sq && L[z][2]) promo = true;
                if (promo) { choosePromo(f, sq); return; }
                self.sel = -1;
                act([f, sq]);
              } else if (U.has(starts, sq)) { self.sel = sq; draw(); }
              else { self.sel = -1; draw(); }
            };
            row.appendChild(cell);
          })(me === 0 ? vr * 8 + vc : 63 - (vr * 8 + vc));
        }
        frame.appendChild(row);
      }
      holder.appendChild(frame);
    }
    function choosePromo(f, t) {
      var m = modal();
      m.appendChild(U.el('h2', null, 'العسكري يترقّى لإيه؟'));
      var opts = ['q', 'r', 'b', 'n'], names = {q: 'وزير', r: 'طابية', b: 'فيل', n: 'حصان'};
      for (var i = 0; i < 4; i++) {
        (function (o) {
          var b = U.el('button', 'btn', self.GLYPH[o] + '︎ ' + names[o]);
          b.onclick = function () { closeModal(); self.sel = -1; act([f, t, o]); };
          m.appendChild(b);
        })(opts[i]);
      }
    }
    draw();
  }
});
