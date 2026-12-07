// منقلة — Kalah: 6 pits each, 4 seeds. Pits 0-5 + store 6 = player 0; pits 7-12 + store 13 = player 1.
// Move = pit 0..5 (own side). Last seed in own store → play again. Last seed in own empty pit → capture.
addGame({
  id: 'man', name: 'المنقلة', icon: '💎', color: '#6d4c41',
  rules: 'اختار حفرة من ناحيتك ووزّع حصاها واحدة واحدة في الحفر اللي بعدها (عكس عقارب الساعة).\nلو آخر حصاية وقعت في مخزنك (الحفرة الطويلة) تلعب تاني.\nلو وقعت في حفرة فاضية عندك تاخد اللي قصادها.\nلما ناحية حد تفضى، اللعبة تخلص واللي مخزنه أكبر يكسب.',
  init: function () { var b = U.arr(14, 4); b[6] = 0; b[13] = 0; return {b: b, t: 0, last: -1}; },
  turn: function (s) { return s.t; },
  sideEmpty: function (b, p) { for (var i = 0; i < 6; i++) if (b[p * 7 + i]) return false; return true; },
  apply: function (s, m, p) {
    if (p !== s.t || typeof m !== 'number' || m < 0 || m > 5 || m % 1 || this.result(s)) return null;
    var start = p * 7 + m;
    if (!s.b[start]) return null;
    var n = U.clone(s), b = n.b, seeds = b[start], i = start, myStore = p * 7 + 6, theirStore = (1 - p) * 7 + 6;
    b[start] = 0;
    while (seeds > 0) {
      i = (i + 1) % 14;
      if (i === theirStore) continue;
      b[i]++;
      seeds--;
    }
    n.last = i;
    var mineSide = i >= p * 7 && i < p * 7 + 6;
    if (mineSide && b[i] === 1 && b[12 - i] > 0) {
      b[myStore] += b[12 - i] + 1;
      b[i] = 0;
      b[12 - i] = 0;
    }
    if (i !== myStore) n.t = 1 - p;
    if (this.sideEmpty(b, 0) || this.sideEmpty(b, 1)) {
      for (var q = 0; q < 2; q++) for (var k = 0; k < 6; k++) { b[q * 7 + 6] += b[q * 7 + k]; b[q * 7 + k] = 0; }
    }
    return n;
  },
  result: function (s) {
    if (!this.sideEmpty(s.b, 0) && !this.sideEmpty(s.b, 1)) return null;
    var a = s.b[6], c = s.b[13];
    return {winner: a > c ? 0 : c > a ? 1 : -1, text: Math.max(a, c) + '-' + Math.min(a, c)};
  },
  view: function (box, s, me, act, info) {
    var them = 1 - me;
    var w = Math.min(window.innerWidth - 16, 600), pit = Math.floor((w - 20 - 8 * 8) / 8);
    var frame = U.el('div');
    frame.setAttribute('dir', 'ltr');
    frame.style.cssText = 'display:inline-block;background:#8d6e63;border-radius:30px;padding:10px;margin-top:10px';
    function hole(n, big, hi, last) {
      var h = U.el('div', 'cell', n);
      h.style.cssText = 'width:' + pit + 'px;height:' + (big ? pit * 2 + 8 : pit) + 'px;margin:4px;border-radius:' + pit + 'px;' +
        'background:' + (hi ? '#ffe082' : '#5d4037') + ';color:' + (hi ? '#3e2723' : '#fff') + ';font-size:' + Math.floor(pit * 0.42) +
        'px;font-weight:bold' + (last ? ';box-shadow:0 0 0 3px #ffeb3b' : '');
      return h;
    }
    // Layout: their store left, my store right; their pits top (reversed), mine bottom.
    var outer = U.el('div', 'row');
    outer.style.alignItems = 'center';
    outer.style.webkitAlignItems = 'center';
    outer.appendChild(hole(s.b[them * 7 + 6], true, false, s.last === them * 7 + 6));
    var mid = U.el('div');
    var top = U.el('div', 'row'), bot = U.el('div', 'row');
    for (var k = 5; k >= 0; k--) top.appendChild(hole(s.b[them * 7 + k], false, false, s.last === them * 7 + k));
    for (var j = 0; j < 6; j++) {
      (function (j) {
        var idx = me * 7 + j, can = act && s.b[idx] > 0;
        var h = hole(s.b[idx], false, can, s.last === idx);
        if (can) h.onclick = function () { act(j); };
        bot.appendChild(h);
      })(j);
    }
    mid.appendChild(top);
    mid.appendChild(bot);
    outer.appendChild(mid);
    outer.appendChild(hole(s.b[me * 7 + 6], true, false, s.last === me * 7 + 6));
    frame.appendChild(outer);
    box.appendChild(U.el('div', 'players', '⬆ ناحية ' + info.names[them] + ' — مخزنه شمال'));
    box.appendChild(frame);
    box.appendChild(U.el('div', 'players', '⬇ ناحيتك (الحفر المنوّرة) — مخزنك يمين'));
  }
});
