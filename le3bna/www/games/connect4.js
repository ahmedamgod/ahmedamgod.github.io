// أربعة في صف — Connect Four, 7 columns x 6 rows. Move = column 0..6. Player 0 = red.
addGame({
  id: 'c4', name: 'أربعة في صف', icon: '🔴', color: '#1e88e5',
  rules: 'كل واحد بيرمي قرص في عمود، والقرص بينزل لتحت.\nاللي يعمل 4 من لونه ورا بعض (أفقي أو رأسي أو مايل) يكسب.',
  W: 7, H: 6,
  init: function () { return {b: U.arr(42, -1), t: 0, last: -1}; },
  turn: function (s) { return s.t; },
  apply: function (s, m, p) {
    if (p !== s.t || typeof m !== 'number' || m < 0 || m > 6 || this.result(s)) return null;
    for (var r = this.H - 1; r >= 0; r--) {
      if (s.b[r * 7 + m] === -1) {
        var n = U.clone(s);
        n.b[r * 7 + m] = p;
        n.t = 1 - p;
        n.last = r * 7 + m;
        return n;
      }
    }
    return null;
  },
  result: function (s) {
    var d = [[0, 1], [1, 0], [1, 1], [1, -1]];
    for (var r = 0; r < 6; r++) for (var c = 0; c < 7; c++) {
      var v = s.b[r * 7 + c];
      if (v === -1) continue;
      for (var k = 0; k < 4; k++) {
        var line = [r * 7 + c], ok = true;
        for (var i = 1; i < 4; i++) {
          var rr = r + d[k][0] * i, cc = c + d[k][1] * i;
          if (rr < 0 || rr > 5 || cc < 0 || cc > 6 || s.b[rr * 7 + cc] !== v) { ok = false; break; }
          line.push(rr * 7 + cc);
        }
        if (ok) return {winner: v, line: line};
      }
    }
    for (var j = 0; j < 7; j++) if (s.b[j] === -1) return null;
    return {winner: -1};
  },
  view: function (box, s, me, act, info) {
    var size = U.boardSize(6 / 7), cs = Math.floor(size / 7) - 4;
    var res = this.result(s), win = res && res.line ? res.line : [];
    box.appendChild(U.el('div', 'players', info.you + ' ' + (me === 0 ? 'باللون الأحمر 🔴' : 'باللون الأصفر')));
    var frame = U.el('div');
    frame.style.cssText = 'display:inline-block;background:#1565c0;padding:6px;border-radius:14px';
    for (var r = 0; r < 6; r++) {
      var row = U.el('div', 'row');
      for (var c = 0; c < 7; c++) {
        (function (col, i) {
          var v = s.b[i];
          var cell = U.el('div', 'cell');
          cell.style.cssText = 'width:' + cs + 'px;height:' + cs + 'px;margin:2px;border-radius:50%;background:' +
            (v === 0 ? '#e53935' : v === 1 ? '#fdd835' : '#0d2b5e') +
            (U.has(win, i) ? ';box-shadow:0 0 0 4px #fff' : i === s.last ? ';box-shadow:0 0 0 3px rgba(255,255,255,.6)' : '');
          if (act) cell.onclick = function () { act(col); };
          row.appendChild(cell);
        })(c, r * 7 + c);
      }
      frame.appendChild(row);
    }
    box.appendChild(frame);
  }
});
