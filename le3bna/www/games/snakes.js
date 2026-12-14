// سلم وتعبان — snakes & ladders 1..100. Move = dice value (rolled on the mover's phone).
// A 6 gives another roll. Overshooting 100 bounces back.
addGame({
  id: 'snk', name: 'سلم وتعبان', icon: '🐍🎲', color: '#43a047',
  rules: 'ارمي الزهر 🎲 وامشي.\nلو وقفت على أول السلم ⬆ تطلع، ولو وقفت على راس التعبان 🐍 تنزل.\nلو جبت 6 تلعب تاني.\nأول واحد يوصل 100 بالظبط يكسب (الزيادة بترجّعك لورا).',
  JUMP: {4: 25, 13: 46, 33: 49, 42: 63, 50: 69, 62: 81, 74: 92, 27: 5, 40: 3, 43: 18, 54: 31, 66: 45, 76: 58, 89: 53, 99: 41},
  init: function () { return {pos: [0, 0], t: 0, last: null}; },
  turn: function (s) { return s.t; },
  apply: function (s, m, p) {
    if (p !== s.t || typeof m !== 'number' || m < 1 || m > 6 || m % 1 || this.result(s)) return null;
    var n = U.clone(s), from = n.pos[p], to = from + m;
    if (to > 100) to = 200 - to;
    var landed = to;
    if (this.JUMP[to]) to = this.JUMP[to];
    n.pos[p] = to;
    n.last = {p: p, d: m, from: from, to: to, via: landed !== to ? landed : 0};
    if (m !== 6 && to !== 100) n.t = 1 - p;
    return n;
  },
  result: function (s) {
    if (s.pos[0] === 100) return {winner: 0};
    if (s.pos[1] === 100) return {winner: 1};
    return null;
  },
  view: function (box, s, me, act, info) {
    var them = 1 - me, self = this, DICE = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
    var pl = U.el('div', 'players');
    pl.appendChild(U.el('span', s.t === me ? 'on' : '', '🔴 ' + info.you + ': ' + s.pos[me]));
    pl.appendChild(U.el('span', s.t === them ? 'on' : '', '🔵 ' + info.names[them] + ': ' + s.pos[them]));
    box.appendChild(pl);
    var size = U.boardSize(1.12), cs = Math.floor(size / 10);
    var grid = U.el('div');
    grid.setAttribute('dir', 'ltr');
    grid.style.cssText = 'display:inline-block;border-radius:10px;overflow:hidden';
    for (var r = 9; r >= 0; r--) {
      var row = U.el('div', 'row');
      for (var c = 0; c < 10; c++) {
        var num = r * 10 + (r % 2 === 0 ? c : 9 - c) + 1;
        var cell = U.el('div', 'cell');
        var j = this.JUMP[num];
        cell.style.cssText = 'width:' + cs + 'px;height:' + cs + 'px;font-size:' + Math.floor(cs * 0.28) + 'px;' +
          'flex-direction:column;-webkit-flex-direction:column;color:#333;line-height:1.05;background:' +
          (j ? (j > num ? '#c8e6c9' : '#ffcdd2') : ((r + c) % 2 ? '#fff8e1' : '#ffe0b2'));
        cell.appendChild(U.el('span', null, num));
        if (j) cell.appendChild(U.el('span', null, (j > num ? '⬆' : '🐍') + j));
        var here = '';
        if (s.pos[me] === num) here += '🔴';
        if (s.pos[them] === num) here += '🔵';
        if (here) {
          var pc = U.el('span', null, here);
          pc.style.cssText = 'position:absolute;font-size:' + Math.floor(cs * 0.5) + 'px';
          cell.appendChild(pc);
        }
        row.appendChild(cell);
      }
      grid.appendChild(row);
    }
    box.appendChild(grid);
    if (s.pos[me] === 0 || s.pos[them] === 0) {
      box.appendChild(U.el('div', 'players', (s.pos[me] === 0 ? '🔴' : '') + (s.pos[them] === 0 ? '🔵' : '') + ' لسه برّه — أول رمية تدخّل'));
    }
    var info2 = U.el('div', 'status');
    if (s.last) {
      var who = s.last.p === me ? info.you : info.names[them];
      info2.textContent = who + ' جاب ' + DICE[s.last.d] + ' ' + s.last.d +
        (s.last.via ? (s.last.to > s.last.via ? ' وطلع السلم ⬆ لـ ' : ' والتعبان أكله 🐍 لـ ') + s.last.to : '') +
        (s.last.d === 6 && s.last.to !== 100 ? ' — يلعب تاني' : '');
    }
    box.appendChild(info2);
    if (act) {
      var b = U.el('button', 'btn big', '🎲 ارمي الزهر');
      b.style.cssText = 'max-width:300px;margin:8px auto 0';
      b.onclick = function () { b.disabled = true; act(1 + Math.floor(Math.random() * 6)); };
      box.appendChild(b);
    }
  }
});
