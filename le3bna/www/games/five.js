// خمسة في صف — gomoku on an 11x11 board. Move = cell 0..120. Player 0 = black (starts).
addGame({
  id: 'five', name: 'خمسة في صف', icon: '🎯', color: '#00838f',
  rules: 'كل واحد بيحط حجر في أي خانة فاضية.\nاللي يعمل 5 حجارة ورا بعض (أفقي أو رأسي أو مايل) يكسب.\nخلي بالك تقفل على التاني لما يبقى عنده 3 أو 4!',
  N: 11,
  init: function () { return {b: U.arr(121, -1), t: 0, last: -1}; },
  turn: function (s) { return s.t; },
  apply: function (s, m, p) {
    if (p !== s.t || typeof m !== 'number' || m < 0 || m > 120 || m % 1 || s.b[m] !== -1 || this.result(s)) return null;
    var b = s.b.slice();
    b[m] = p;
    return {b: b, t: 1 - p, last: m};
  },
  D: [[0, 1], [1, 0], [1, 1], [1, -1]],
  lineAt: function (b, i, p) {      // longest line of p through i (as if p were on i)
    var N = this.N, r0 = Math.floor(i / N), c0 = i % N, best = null;
    for (var k = 0; k < 4; k++) {
      var line = [i];
      for (var sg = -1; sg <= 1; sg += 2) {
        var r = r0 + this.D[k][0] * sg, c = c0 + this.D[k][1] * sg;
        while (r >= 0 && r < N && c >= 0 && c < N && b[r * N + c] === p) { line.push(r * N + c); r += this.D[k][0] * sg; c += this.D[k][1] * sg; }
      }
      if (!best || line.length > best.length) best = line;
    }
    return best;
  },
  result: function (s) {
    if (s.last >= 0) {
      var l = this.lineAt(s.b, s.last, s.b[s.last]);
      if (l.length >= 5) return {winner: s.b[s.last], line: l};
    }
    for (var i = 0; i < 121; i++) if (s.b[i] === -1) return null;
    return {winner: -1};
  },
  // How good is putting p on i: for each direction, stones in a row + open ends.
  worth: function (b, i, p) {
    var N = this.N, r0 = Math.floor(i / N), c0 = i % N, sc = 0;
    for (var k = 0; k < 4; k++) {
      var n = 1, open = 0;
      for (var sg = -1; sg <= 1; sg += 2) {
        var r = r0 + this.D[k][0] * sg, c = c0 + this.D[k][1] * sg;
        while (r >= 0 && r < N && c >= 0 && c < N && b[r * N + c] === p) { n++; r += this.D[k][0] * sg; c += this.D[k][1] * sg; }
        if (r >= 0 && r < N && c >= 0 && c < N && b[r * N + c] === -1) open++;
      }
      if (n >= 5) sc += 100000;
      else if (n === 4) sc += open === 2 ? 20000 : open === 1 ? 2500 : 0;
      else if (n === 3) sc += open === 2 ? 2000 : open === 1 ? 150 : 0;
      else if (n === 2) sc += open === 2 ? 120 : open === 1 ? 15 : 0;
      else sc += open;
    }
    return sc;
  },
  ai: function (s, p, lv) {
    var N = this.N, cands = [], i;
    for (i = 0; i < 121; i++) {
      if (s.b[i] !== -1) continue;
      var r = Math.floor(i / N), c = i % N, near = false;
      for (var dr = -2; dr <= 2 && !near; dr++) for (var dc = -2; dc <= 2; dc++) {
        var rr = r + dr, cc = c + dc;
        if (rr >= 0 && rr < N && cc >= 0 && cc < N && s.b[rr * N + cc] !== -1) { near = true; break; }
      }
      if (near) cands.push(i);
    }
    if (!cands.length) return 60 + (Math.random() < 0.5 ? 0 : 1);
    var def = lv === 1 ? 0.5 : lv === 2 ? 0.85 : 0.95, scored = [];
    for (i = 0; i < cands.length; i++) {
      var a = this.worth(s.b, cands[i], p), d = this.worth(s.b, cands[i], 1 - p);
      scored.push({m: cands[i], v: a * 1.1 + d * def + Math.random() * 3});
    }
    scored.sort(function (x, y) { return y.v - x.v; });
    if (scored[0].v >= 100000) return scored[0].m;
    if (lv === 1) return scored[Math.floor(Math.random() * Math.min(5, scored.length))].m;
    if (lv === 2 && Math.random() < 0.3) return scored[Math.min(1, scored.length - 1)].m;
    return scored[0].m;
  },
  view: function (box, s, me, act, info) {
    var N = this.N, size = U.boardSize(), cs = Math.floor(size / N) - 2;
    var res = this.result(s), win = res && res.line ? res.line : [];
    box.appendChild(U.el('div', 'players', info.you + ' ' + (me === 0 ? '⚫ الأسود' : '⚪ الأبيض')));
    var frame = U.el('div');
    frame.setAttribute('dir', 'ltr');
    frame.style.cssText = 'display:inline-block;background:#d7a86e;padding:4px;border-radius:10px';
    for (var r = 0; r < N; r++) {
      var row = U.el('div', 'row');
      for (var c = 0; c < N; c++) {
        (function (i) {
          var cell = U.el('div', 'cell');
          cell.style.cssText = 'width:' + cs + 'px;height:' + cs + 'px;margin:1px;background:' +
            (U.has(win, i) ? '#fff59d' : '#e9c48f') + ';border-radius:3px';
          if (s.b[i] >= 0) {
            var d = U.el('div');
            d.style.cssText = 'width:84%;height:84%;border-radius:50%;background:' + (s.b[i] === 0 ? '#111' : '#fafafa') +
              (i === s.last ? ';box-shadow:0 0 0 3px #e53935' : ';box-shadow:inset 0 -2px 0 rgba(0,0,0,.3)');
            cell.appendChild(d);
          } else if (act) cell.onclick = function () { act(i); };
          row.appendChild(cell);
        })(r * N + c);
      }
      frame.appendChild(row);
    }
    box.appendChild(frame);
  }
});
