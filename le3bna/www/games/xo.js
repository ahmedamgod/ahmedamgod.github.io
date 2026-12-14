// إكس أو — tic-tac-toe. Move = cell index 0..8. Player 0 = ❌.
addGame({
  id: 'xo', name: 'إكس أو', icon: '❌⭕', color: '#e53935',
  rules: 'كل واحد بيحط علامته في مربع.\nاللي يكمّل 3 في خط (أفقي أو رأسي أو مايل) يكسب.',
  init: function () { return {b: U.arr(9, -1), t: 0, last: -1}; },
  turn: function (s) { return s.t; },
  apply: function (s, m, p) {
    if (p !== s.t || typeof m !== 'number' || m < 0 || m > 8 || s.b[m] !== -1 || this.result(s)) return null;
    var n = U.clone(s);
    n.b[m] = p;
    n.t = 1 - p;
    n.last = m;
    return n;
  },
  lines: [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]],
  result: function (s) {
    for (var i = 0; i < this.lines.length; i++) {
      var l = this.lines[i];
      if (s.b[l[0]] !== -1 && s.b[l[0]] === s.b[l[1]] && s.b[l[1]] === s.b[l[2]]) return {winner: s.b[l[0]], line: l};
    }
    for (var j = 0; j < 9; j++) if (s.b[j] === -1) return null;
    return {winner: -1};
  },
  view: function (box, s, me, act, info) {
    var size = Math.min(U.boardSize(), 420), cs = Math.floor(size / 3) - 8;
    var res = this.result(s), win = res && res.line ? res.line : [];
    box.appendChild(U.el('div', 'players', info.you + ' ' + (me === 0 ? '❌' : '⭕')));
    for (var r = 0; r < 3; r++) {
      var row = U.el('div', 'row');
      for (var c = 0; c < 3; c++) {
        (function (i) {
          var cell = U.el('div', 'cell', s.b[i] === 0 ? '❌' : s.b[i] === 1 ? '⭕' : '');
          cell.style.cssText = 'width:' + cs + 'px;height:' + cs + 'px;margin:4px;border-radius:16px;font-size:' +
            Math.floor(cs * 0.55) + 'px;background:' + (U.has(win, i) ? '#fff59d' : 'rgba(255,255,255,.92)');
          if (i === s.last) cell.className += ' last';
          if (act && s.b[i] === -1) cell.onclick = function () { act(i); };
          row.appendChild(cell);
        })(r * 3 + c);
      }
      box.appendChild(row);
    }
  }
});
