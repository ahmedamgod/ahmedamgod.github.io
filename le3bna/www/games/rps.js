// حجرة ورقة مقص — both pick at the same time; first to 3 rounds wins.
// Move = 'r'|'p'|'s'. Each round both picks are stored; the other's pick shows only when both picked.
addGame({
  id: 'rps', name: 'حجرة ورقة مقص', icon: '✊✋✌️', color: '#8e24aa',
  rules: 'كل واحد بيختار في نفس الوقت: حجرة ✊ أو ورقة ✋ أو مقص ✌️.\nالحجرة تكسر المقص، المقص يقص الورقة، والورقة تلف الحجرة.\nأول واحد يكسب 3 جولات يكسب اللعبة.',
  E: {r: '✊', p: '✋', s: '✌️'},
  init: function () { return {rounds: [], cur: [null, null], sc: [0, 0]}; },
  turn: function (s) { return s.cur[0] === null ? 0 : 1; },
  canAct: function (s, p) { return s.cur[p] === null; },
  beats: function (a, b) { return (a === 'r' && b === 's') || (a === 's' && b === 'p') || (a === 'p' && b === 'r'); },
  apply: function (s, m, p) {
    if (!this.E[m] || s.cur[p] !== null || this.result(s)) return null;
    var n = U.clone(s);
    n.cur[p] = m;
    if (n.cur[0] !== null && n.cur[1] !== null) {
      var w = this.beats(n.cur[0], n.cur[1]) ? 0 : this.beats(n.cur[1], n.cur[0]) ? 1 : -1;
      if (w >= 0) n.sc[w]++;
      n.rounds.push({a: n.cur[0], b: n.cur[1], w: w});
      n.cur = [null, null];
    }
    return n;
  },
  result: function (s) {
    if (s.sc[0] >= 3) return {winner: 0, text: s.sc[0] + '-' + s.sc[1]};
    if (s.sc[1] >= 3) return {winner: 1, text: s.sc[1] + '-' + s.sc[0]};
    return null;
  },
  status: function (s, me) { return s.cur[me] !== null ? 'اخترت، مستني اختياره' : 'اختار!'; },
  view: function (box, s, me, act, info) {
    var them = 1 - me, self = this;
    var sc = U.el('div', null, info.you + ' ' + s.sc[me] + '  —  ' + s.sc[them] + ' ' + info.names[them]);
    sc.style.cssText = 'font-size:26px;font-weight:bold;margin:10px';
    box.appendChild(sc);
    var last = s.rounds[s.rounds.length - 1];
    if (last) {
      var mine = me === 0 ? last.a : last.b, his = me === 0 ? last.b : last.a;
      var lr = U.el('div', null, this.E[mine] + '  ضد  ' + this.E[his]);
      lr.style.cssText = 'font-size:56px;margin:10px';
      box.appendChild(lr);
      box.appendChild(U.el('div', 'status', last.w === -1 ? 'تعادل الجولة دي' : last.w === me ? '✅ كسبت الجولة' : '❌ خسرت الجولة'));
    }
    if (s.cur[me] !== null) {
      var w = U.el('div', null, 'اخترت ' + this.E[s.cur[me]] + ' — مستني...');
      w.style.cssText = 'font-size:22px;margin:18px';
      box.appendChild(w);
    }
    var row = U.el('div', 'row');
    var keys = ['r', 'p', 's'];
    for (var i = 0; i < 3; i++) {
      (function (k) {
        var b = U.el('div', 'cell', self.E[k]);
        b.style.cssText = 'width:30%;max-width:120px;height:100px;margin:6px;border-radius:20px;font-size:54px;' +
          'background:' + (s.cur[me] === k ? '#ffe57f' : 'rgba(255,255,255,.9)') + ';opacity:' + (act ? 1 : 0.5);
        if (act) b.onclick = function () { act(k); };
        row.appendChild(b);
      })(keys[i]);
    }
    box.appendChild(row);
  }
});
