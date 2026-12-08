// الحظ (Pig) — roll a die as often as you like; every roll adds to this turn's points.
// A 1 loses the turn's points. «خلاص» banks them. First to 50 wins. Move = die value (rolled by the mover) or 'h'.
addGame({
  id: 'pig', name: 'الحظ', icon: '🐷', color: '#ec407a',
  rules: 'ارمي الزهر قد ما انت عايز، وكل رمية بتتجمع.\nلو جالك 1 🐷 كل اللي جمعته في الدور ده يضيع والدور يروح للتاني.\nدوس «خلاص» عشان تحفظ اللي جمعته.\nأول واحد يوصل 50 يكسب.',
  GOAL: 50,
  init: function () { return {sc: [0, 0], cur: 0, t: 0, last: null, rolls: []}; },
  turn: function (s) { return s.t; },
  apply: function (s, m, p) {
    if (p !== s.t || this.result(s)) return null;
    var n = {sc: s.sc.slice(), cur: s.cur, t: s.t, last: null, rolls: s.rolls.slice()};
    if (m === 'h') {
      if (!s.cur) return null;
      n.sc[p] += s.cur;
      n.last = {p: p, h: s.cur};
      n.cur = 0; n.t = 1 - p; n.rolls = [];
      return n;
    }
    if (typeof m !== 'number' || m < 1 || m > 6 || m % 1) return null;
    n.rolls.push(m);
    if (m === 1) { n.last = {p: p, lost: s.cur}; n.cur = 0; n.t = 1 - p; n.rolls = []; return n; }
    n.cur += m;
    if (n.sc[p] + n.cur >= this.GOAL) { n.sc[p] += n.cur; n.cur = 0; }
    n.last = {p: p, d: m};
    return n;
  },
  result: function (s) {
    if (s.sc[0] >= this.GOAL) return {winner: 0, text: s.sc[0] + '-' + s.sc[1]};
    if (s.sc[1] >= this.GOAL) return {winner: 1, text: s.sc[1] + '-' + s.sc[0]};
    return null;
  },
  ai: function (s, p, lv) {
    var mine = s.sc[p], his = s.sc[1 - p], cur = s.cur, stop;
    if (lv === 1) stop = 8 + Math.floor(Math.random() * 8);
    else if (lv === 2) stop = 15;
    else stop = his >= 40 ? this.GOAL - mine : his - mine > 15 ? 25 : 20;
    if (cur && (cur >= stop || mine + cur >= this.GOAL)) return 'h';
    return 1 + Math.floor(Math.random() * 6);
  },
  view: function (box, s, me, act, info) {
    var them = 1 - me, DICE = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
    var pl = U.el('div', 'players');
    pl.appendChild(U.el('span', s.t === me ? 'on' : '', info.you + ': ' + s.sc[me]));
    pl.appendChild(U.el('span', s.t === them ? 'on' : '', info.names[them] + ': ' + s.sc[them]));
    box.appendChild(pl);
    // progress bars to 50
    for (var q = 0; q < 2; q++) {
      var who = q === 0 ? me : them, bar = U.el('div');
      bar.style.cssText = 'margin:6px auto;max-width:420px;height:16px;background:rgba(255,255,255,.2);border-radius:8px;overflow:hidden';
      var fill = U.el('div');
      fill.style.cssText = 'height:100%;width:' + Math.min(100, s.sc[who] * 2) + '%;background:' + (q === 0 ? '#69f0ae' : '#ff8a80');
      bar.appendChild(fill);
      box.appendChild(bar);
    }
    var big = U.el('div', null, s.rolls.length ? DICE[s.rolls[s.rolls.length - 1]] : '🎲');
    big.style.cssText = 'font-size:96px;line-height:1.1;margin-top:8px';
    box.appendChild(big);
    var line = s.t === me ? 'جمعت في الدور ده: ' + s.cur : info.names[them] + ' جمع في الدور ده: ' + s.cur;
    if (!s.rolls.length && s.last) {
      var lw = s.last.p === me ? info.you : info.names[s.last.p];
      line = s.last.lost !== undefined ? '🐷 ' + lw + ' جاب 1 وضاع منه ' + s.last.lost : '💾 ' + lw + ' حفظ ' + s.last.h;
    }
    var info2 = U.el('div', 'status', line);
    box.appendChild(info2);
    if (s.rolls.length) {
      var rl = '';
      for (var i = 0; i < s.rolls.length; i++) rl += DICE[s.rolls[i]] + ' ';
      var r2 = U.el('div', null, rl);
      r2.style.cssText = 'font-size:28px';
      box.appendChild(r2);
    }
    if (act) {
      var row = U.el('div', 'row');
      var roll = U.el('button', 'btn big', '🎲 ارمي');
      roll.style.cssText = 'width:45%;max-width:200px;margin:10px 6px';
      roll.onclick = function () { roll.disabled = true; act(1 + Math.floor(Math.random() * 6)); };
      row.appendChild(roll);
      if (s.cur) {
        var hold = U.el('button', 'btn big', '💾 خلاص');
        hold.style.cssText = 'width:45%;max-width:200px;margin:10px 6px;background:#fb8c00;box-shadow:0 4px 0 #b35c00';
        hold.onclick = function () { act('h'); };
        row.appendChild(hold);
      }
      box.appendChild(row);
    }
  }
});
