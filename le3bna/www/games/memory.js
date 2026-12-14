// لعبة الذاكرة — 20 cards (10 pairs) shuffled from the shared seed. Move = card index.
// A turn = 2 flips. Pair → point and play again. No pair → the two stay shown until the next flip.
addGame({
  id: 'mem', name: 'الذاكرة', icon: '🃏', color: '#00897b',
  rules: 'الكروت مقلوبة. في دورك اقلب كارتين.\nلو طلعوا زي بعض: نقطة ليك وتلعب تاني.\nلو مختلفين: الدور يروح للتاني — فاكر شفت إيه!\nاللي يجمع نقط أكتر يكسب.',
  PICS: ['🐱', '🐶', '🍎', '🌙', '⭐', '🚗', '🎈', '🐟', '🌸', '⚽'],
  init: function (r) {
    var cards = [];
    for (var i = 0; i < 10; i++) { cards.push(i); cards.push(i); }
    U.shuffle(cards, r);
    return {c: cards, got: U.arr(20, -1), open: [], t: 0, sc: [0, 0], shown: []};
  },
  turn: function (s) { return s.t; },
  apply: function (s, m, p) {
    if (p !== s.t || typeof m !== 'number' || m < 0 || m > 19 || s.got[m] !== -1 || U.has(s.open, m) || this.result(s)) return null;
    var n = U.clone(s);
    n.shown = [];
    n.open.push(m);
    if (n.open.length === 2) {
      var a = n.open[0], b = n.open[1];
      if (n.c[a] === n.c[b]) { n.got[a] = p; n.got[b] = p; n.sc[p]++; }
      else { n.shown = [a, b]; n.t = 1 - p; }
      n.open = [];
    }
    return n;
  },
  result: function (s) {
    if (s.sc[0] + s.sc[1] < 10) return null;
    return {winner: s.sc[0] > s.sc[1] ? 0 : s.sc[1] > s.sc[0] ? 1 : -1, text: Math.max(s.sc[0], s.sc[1]) + '-' + Math.min(s.sc[0], s.sc[1])};
  },
  view: function (box, s, me, act, info) {
    var them = 1 - me;
    var sc = U.el('div', 'players');
    sc.appendChild(U.el('span', s.t === me ? 'on' : '', info.you + ': ' + s.sc[me]));
    sc.appendChild(U.el('span', s.t === them ? 'on' : '', info.names[them] + ': ' + s.sc[them]));
    box.appendChild(sc);
    var size = U.boardSize(5 / 4), cs = Math.floor(size / 4) - 8;
    for (var r = 0; r < 5; r++) {
      var row = U.el('div', 'row');
      for (var c = 0; c < 4; c++) {
        (function (i) {
          var face = s.got[i] !== -1 || U.has(s.open, i) || U.has(s.shown, i);
          var cell = U.el('div', 'cell', face ? this.PICS[s.c[i]] : '❓');
          cell.style.cssText = 'width:' + cs + 'px;height:' + Math.floor(cs * 0.95) + 'px;margin:4px;border-radius:12px;font-size:' +
            Math.floor(cs * 0.5) + 'px;background:' + (s.got[i] === me ? '#b9f6ca' : s.got[i] === them ? '#ffcdd2' :
            face ? '#fff' : '#5c6bc0') + (s.got[i] !== -1 ? ';opacity:.7' : '');
          if (act && s.got[i] === -1 && !U.has(s.open, i)) cell.onclick = function () { act(i); };
          row.appendChild(cell);
        }).call(this, r * 4 + c);
      }
      box.appendChild(row);
    }
  }
});
