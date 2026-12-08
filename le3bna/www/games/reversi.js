// أوثيلو — Reversi 8x8. Move = square 0..63. Player 0 = black (starts). No move → turn passes automatically.
addGame({
  id: 'rev', name: 'أوثيلو', icon: '⚫⚪', color: '#2e7d32',
  rules: 'حط حجر بحيث تحاصر حجارة التاني بين حجرين ليك (في خط مستقيم أو مايل)، والمحاصرين يقلبوا لونك.\nلو مفيش مكان تلعب فيه، الدور بيعدّي لوحده.\nفي الآخر اللي حجارته أكتر يكسب.',
  D: [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]],
  init: function () {
    var b = U.arr(64, -1);
    b[27] = 1; b[28] = 0; b[35] = 0; b[36] = 1;
    return {b: b, t: 0, last: -1};
  },
  flips: function (b, i, p) {
    if (b[i] !== -1) return [];
    var r0 = Math.floor(i / 8), c0 = i % 8, all = [];
    for (var k = 0; k < 8; k++) {
      var line = [], r = r0 + this.D[k][0], c = c0 + this.D[k][1];
      while (r >= 0 && r < 8 && c >= 0 && c < 8 && b[r * 8 + c] === 1 - p) { line.push(r * 8 + c); r += this.D[k][0]; c += this.D[k][1]; }
      if (line.length && r >= 0 && r < 8 && c >= 0 && c < 8 && b[r * 8 + c] === p) all = all.concat(line);
    }
    return all;
  },
  moves: function (b, p) {
    var m = [];
    for (var i = 0; i < 64; i++) if (this.flips(b, i, p).length) m.push(i);
    return m;
  },
  turn: function (s) { return s.t; },
  apply: function (s, m, p) {
    if (p !== s.t || typeof m !== 'number' || this.result(s)) return null;
    var f = this.flips(s.b, m, p);
    if (!f.length) return null;
    var n = U.clone(s);
    n.b[m] = p;
    for (var i = 0; i < f.length; i++) n.b[f[i]] = p;
    n.last = m;
    n.t = this.moves(n.b, 1 - p).length ? 1 - p : p;
    return n;
  },
  count: function (b) {
    var c = [0, 0];
    for (var i = 0; i < 64; i++) if (b[i] >= 0) c[b[i]]++;
    return c;
  },
  result: function (s) {
    if (this.moves(s.b, 0).length || this.moves(s.b, 1).length) return null;
    var c = this.count(s.b);
    return {winner: c[0] > c[1] ? 0 : c[1] > c[0] ? 1 : -1, text: Math.max(c[0], c[1]) + '-' + Math.min(c[0], c[1])};
  },
  view: function (box, s, me, act, info) {
    var c = this.count(s.b), them = 1 - me;
    var pl = U.el('div', 'players');
    pl.appendChild(U.el('span', s.t === me ? 'on' : '', (me === 0 ? '⚫' : '⚪') + ' ' + info.you + ': ' + c[me]));
    pl.appendChild(U.el('span', s.t === them ? 'on' : '', (them === 0 ? '⚫' : '⚪') + ' ' + info.names[them] + ': ' + c[them]));
    box.appendChild(pl);
    var size = U.boardSize(), cs = Math.floor(size / 8) - 2;
    var legal = act ? this.moves(s.b, me) : [];
    var frame = U.el('div');
    frame.setAttribute('dir', 'ltr');
    frame.style.cssText = 'display:inline-block;background:#1b5e20;padding:3px;border-radius:8px';
    for (var r = 0; r < 8; r++) {
      var row = U.el('div', 'row');
      for (var k = 0; k < 8; k++) {
        (function (i) {
          var cell = U.el('div', 'cell');
          cell.style.cssText = 'width:' + cs + 'px;height:' + cs + 'px;margin:1px;background:#388e3c';
          if (s.b[i] >= 0) {
            var d = U.el('div');
            d.style.cssText = 'width:82%;height:82%;border-radius:50%;background:' + (s.b[i] === 0 ? '#111' : '#fafafa') +
              (i === s.last ? ';box-shadow:0 0 0 3px #ffeb3b' : '');
            cell.appendChild(d);
          } else if (U.has(legal, i)) {
            cell.appendChild(U.el('div', 'hint'));
            cell.onclick = function () { act(i); };
          }
          row.appendChild(cell);
        })(r * 8 + k);
      }
      frame.appendChild(row);
    }
    box.appendChild(frame);
  }
});
