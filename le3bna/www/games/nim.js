// الكبريت — misère Nim: rows of 1, 3, 5, 7 matches. Take any number from ONE row. Whoever takes the last match loses.
// Move = [row, count].
addGame({
  id: 'nim', name: 'الكبريت', icon: '🔥', color: '#bf360c',
  rules: 'فيه 4 صفوف كبريت.\nفي دورك شيل عود أو أكتر، بس من صف واحد بس.\nاللي يشيل آخر عود يخسر! 🔥',
  init: function () { return {h: [1, 3, 5, 7], t: 0, last: null}; },
  turn: function (s) { return s.t; },
  apply: function (s, m, p) {
    if (p !== s.t || !(m instanceof Array) || this.result(s)) return null;
    var r = m[0], k = m[1];
    if (typeof r !== 'number' || typeof k !== 'number' || r < 0 || r > 3 || k < 1 || k % 1 || k > s.h[r]) return null;
    var h = s.h.slice();
    h[r] -= k;
    return {h: h, t: 1 - p, last: {r: r, k: k, p: p}};
  },
  result: function (s) {
    if (s.h[0] + s.h[1] + s.h[2] + s.h[3] > 0) return null;
    return {winner: s.t, text: 'التاني شال آخر عود'};    // the one who took the last match just moved: the other wins
  },
  // A position is lost for the player to move (misère rules)?
  lost: function (h) {
    var big = 0, ones = 0, x = 0;
    for (var i = 0; i < h.length; i++) { if (h[i] > 1) big++; if (h[i] === 1) ones++; x ^= h[i]; }
    return big ? x === 0 : ones % 2 === 1;
  },
  ai: function (s, p, lv) {
    var all = [], good = [];
    for (var r = 0; r < 4; r++) for (var k = 1; k <= s.h[r]; k++) {
      all.push([r, k]);
      var h = s.h.slice(); h[r] -= k;
      if (h[0] + h[1] + h[2] + h[3] > 0 && this.lost(h)) good.push([r, k]);
    }
    var smart = lv === 3 ? 1 : lv === 2 ? 0.6 : 0.2;
    if (good.length && Math.random() < smart) return AI.rand(good);
    var safe = [];   // don't take the very last match if avoidable
    for (var i = 0; i < all.length; i++) {
      var hh = s.h.slice(); hh[all[i][0]] -= all[i][1];
      if (hh[0] + hh[1] + hh[2] + hh[3] > 0) safe.push(all[i]);
    }
    return AI.rand(safe.length ? safe : all);
  },
  sel: null, selKey: '',
  view: function (box, s, me, act, info) {
    var self = this, key = JSON.stringify(s.h) + s.t;
    if (key !== this.selKey) { this.sel = null; this.selKey = key; }
    if (s.last) {
      box.appendChild(U.el('div', 'players', (s.last.p === me ? info.you : info.names[s.last.p]) + ' شال ' + s.last.k + ' من الصف ' + (s.last.r + 1)));
    }
    var holder = U.el('div');
    box.appendChild(holder);
    function draw() {
      holder.innerHTML = '';
      var w = Math.min(window.innerWidth - 30, 500), sw = Math.min(34, Math.floor(w / 8) - 6);
      for (var r = 0; r < 4; r++) {
        var row = U.el('div', 'row');
        row.style.margin = '10px 0';
        row.setAttribute('dir', 'ltr');
        for (var j = 0; j < s.h[r]; j++) {
          (function (r, j) {
            var picked = self.sel && self.sel.r === r && j >= self.sel.j;
            var st = U.el('div');
            st.style.cssText = 'width:' + sw + 'px;height:' + (sw * 2.4) + 'px;margin:0 3px;position:relative;cursor:pointer;' +
              'opacity:' + (picked ? 0.35 : 1);
            var stick = U.el('div');
            stick.style.cssText = 'position:absolute;left:40%;width:20%;top:22%;bottom:0;background:#ffe0b2;border-radius:3px';
            var head = U.el('div');
            head.style.cssText = 'position:absolute;left:25%;width:50%;top:0;height:28%;background:#d32f2f;border-radius:50%';
            st.appendChild(stick);
            st.appendChild(head);
            if (act) st.onclick = function () { self.sel = {r: r, j: j}; draw(); };
            row.appendChild(st);
          })(r, j);
        }
        if (!s.h[r]) row.appendChild(U.el('div', null, '—'));
        holder.appendChild(row);
      }
      if (act) {
        if (self.sel) {
          var k = s.h[self.sel.r] - self.sel.j;
          var b = U.el('button', 'btn big', '🔥 شيل ' + k + (k === 1 ? ' عود' : ' عيدان'));
          b.style.cssText = 'max-width:320px;margin:10px auto 0';
          b.onclick = function () { var m = [self.sel.r, k]; self.sel = null; act(m); };
          holder.appendChild(b);
        } else holder.appendChild(U.el('div', 'players', 'دوس على العود اللي عايز تشيل من عنده لآخر الصف'));
      }
    }
    draw();
  }
});
