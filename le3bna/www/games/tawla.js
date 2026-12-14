// طاولة — backgammon. 24 points: pt[i] > 0 = player 0's checkers, < 0 = player 1's.
// Player 0 moves 23 → 0 (home 0-5), player 1 moves 0 → 23 (home 18-23). bar/off per player.
// A turn = the mover rolls on their phone, then moves; the whole turn is ONE move: {d:[a,b], s:[[from,to,die],...]}
// (from -1 = the bar, to -2 = borne off). Rules: hit a single checker; can't land on 2+ of the other's;
// enter from the bar first; bear off when all 15 are home; must use as many dice as possible (and the larger
// one if only one can be used). Doubles = 4 moves. First to bear off all 15 wins.
addGame({
  id: 'tawla', name: 'طاولة', icon: '🎲', color: '#795548',
  rules: 'الطاولة العادية (زي 31).\nارمي الزهرين وحرّك قشاطك بعدد كل زهرة. الدوبش (زهرتين زي بعض) بيتلعب 4 مرات.\nمتقدرش تنزل على خانة فيها 2 أو أكتر من قشاط التاني. لو فيها واحدة بس تضربها وتطلع على البار.\nاللي على البار لازم يدخل الأول.\nلما كل قشاطك يدخل بيتك (آخر 6 خانات) تبدأ تطلّعهم برّه. اللي يطلّع الـ15 الأول يكسب.',
  init: function () {
    var pt = U.arr(24, 0);
    pt[23] = 2; pt[12] = 5; pt[7] = 3; pt[5] = 5;
    pt[0] = -2; pt[11] = -5; pt[16] = -3; pt[18] = -5;
    return {pt: pt, bar: [0, 0], off: [0, 0], t: 0, k: 0, last: null};
  },
  own: function (st, i, p) { return p === 0 ? st.pt[i] > 0 : st.pt[i] < 0; },
  cnt: function (st, i) { return Math.abs(st.pt[i]); },
  blocked: function (st, i, p) { return p === 0 ? st.pt[i] <= -2 : st.pt[i] >= 2; },
  allHome: function (st, p) {
    if (st.bar[p]) return false;
    for (var i = 0; i < 24; i++) {
      if (!this.own(st, i, p)) continue;
      if (p === 0 ? i > 5 : i < 18) return false;
    }
    return true;
  },
  steps: function (st, p, d) {     // single moves with die d: [[from, to], ...]
    var out = [], dir = p === 0 ? -1 : 1;
    if (st.bar[p]) {
      var e = p === 0 ? 24 - d : d - 1;
      if (!this.blocked(st, e, p)) out.push([-1, e]);
      return out;
    }
    var home = this.allHome(st, p);
    for (var i = 0; i < 24; i++) {
      if (!this.own(st, i, p)) continue;
      var t = i + dir * d;
      if (t >= 0 && t <= 23) { if (!this.blocked(st, t, p)) out.push([i, t]); continue; }
      if (!home) continue;
      var dist = p === 0 ? i + 1 : 24 - i;
      if (dist === d) { out.push([i, -2]); continue; }
      // a bigger die can bear off the farthest checker
      var farther = false;
      for (var j = 0; j < 24; j++) if (this.own(st, j, p) && (p === 0 ? j > i : j < i)) farther = true;
      if (!farther) out.push([i, -2]);
    }
    return out;
  },
  step: function (st, p, from, to) {
    var n = {pt: st.pt.slice(), bar: st.bar.slice(), off: st.off.slice()}, me = p === 0 ? 1 : -1;
    if (from === -1) n.bar[p]--; else n.pt[from] -= me;
    if (to === -2) n.off[p]++;
    else {
      if (n.pt[to] === -me) { n.pt[to] = 0; n.bar[1 - p]++; }
      n.pt[to] += me;
    }
    return n;
  },
  key: function (st, rem) { return st.pt.join(',') + '|' + st.bar.join(',') + '|' + st.off.join(',') + '|' + rem.join(''); },
  less: function (rem, d) { var r = rem.slice(); r.splice(r.indexOf(d), 1); return r; },
  // most dice usable from here
  best: function (st, p, rem, memo) {
    if (!rem.length) return 0;
    var k = this.key(st, rem);
    if (memo[k] !== undefined) return memo[k];
    var m = 0, tried = {};
    for (var i = 0; i < rem.length && m < rem.length; i++) {
      var d = rem[i];
      if (tried[d]) continue;
      tried[d] = 1;
      var S = this.steps(st, p, d);
      for (var j = 0; j < S.length && m < rem.length; j++) {
        m = Math.max(m, 1 + this.best(this.step(st, p, S[j][0], S[j][1]), p, this.less(rem, d), memo));
      }
    }
    memo[k] = m;
    return m;
  },
  dice: function (d) { return d[0] === d[1] ? [d[0], d[0], d[0], d[0]] : [d[0], d[1]]; },
  // Moves allowed now, given the turn's plan: [{from,to,d,next,rem}]
  next: function (st, p, rem, need, total, dice, memo) {
    var out = [], tried = {}, onlyBig = 0;
    if (total === 1 && dice[0] !== dice[1] && rem.length === 2) {
      var big = Math.max(dice[0], dice[1]);
      if (this.steps(st, p, big).length) onlyBig = big;
    }
    for (var i = 0; i < rem.length; i++) {
      var d = rem[i];
      if (tried[d] || (onlyBig && d !== onlyBig)) continue;
      tried[d] = 1;
      var S = this.steps(st, p, d), r2 = this.less(rem, d);
      for (var j = 0; j < S.length; j++) {
        var nx = this.step(st, p, S[j][0], S[j][1]);
        if (1 + this.best(nx, p, r2, memo) >= need) out.push({from: S[j][0], to: S[j][1], d: d, next: nx, rem: r2});
      }
    }
    return out;
  },
  turn: function (s) { return s.t; },
  apply: function (s, m, p) {
    if (p !== s.t || !m || !(m.d instanceof Array) || !(m.s instanceof Array) || this.result(s)) return null;
    var a = m.d[0], b = m.d[1];
    if (typeof a !== 'number' || typeof b !== 'number' || a < 1 || a > 6 || b < 1 || b > 6 || a % 1 || b % 1) return null;
    var rem = this.dice(m.d), memo = {}, st = s, total = this.best(s, p, rem, memo);
    if (m.s.length !== total) return null;
    for (var i = 0; i < m.s.length; i++) {
      if (!(m.s[i] instanceof Array)) return null;
      var opts = this.next(st, p, rem, total - i, total, m.d, memo), hit = null;
      for (var j = 0; j < opts.length; j++) {
        if (opts[j].from === m.s[i][0] && opts[j].to === m.s[i][1] && opts[j].d === m.s[i][2]) hit = opts[j];
      }
      if (!hit) return null;
      st = hit.next;
      rem = hit.rem;
    }
    return {pt: st.pt, bar: st.bar, off: st.off, t: 1 - p, k: s.k + 1, last: {p: p, d: m.d, s: m.s}};
  },
  result: function (s) {
    if (s.off[0] >= 15) return {winner: 0};
    if (s.off[1] >= 15) return {winner: 1};
    return null;
  },
  pips: function (st, p) {
    var n = st.bar[p] * 25;
    for (var i = 0; i < 24; i++) if (this.own(st, i, p)) n += this.cnt(st, i) * (p === 0 ? i + 1 : 24 - i);
    return n;
  },
  // ---- computer: try every way to play the roll, keep the best end position
  ai: function (s, p, lv) {
    var d = [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)];
    var self = this, rem0 = this.dice(d), memo = {}, total = this.best(s, p, rem0, memo), finals = [], seen = {};
    function gen(st, rem, seq) {
      if (seq.length === total) {
        var k = self.key(st, []);
        if (!seen[k]) { seen[k] = 1; finals.push({st: st, s: seq}); }
        return;
      }
      if (finals.length > 400) return;
      var opts = self.next(st, p, rem, total - seq.length, total, d, memo);
      for (var i = 0; i < opts.length; i++) gen(opts[i].next, opts[i].rem, seq.concat([[opts[i].from, opts[i].to, opts[i].d]]));
    }
    gen(s, rem0, []);
    if (!finals.length) return {d: d, s: []};
    if (lv === 1 && Math.random() < 0.6) return {d: d, s: AI.rand(finals).s};
    var best = finals[0], bv = -1e9;
    for (var i = 0; i < finals.length; i++) {
      var v = this.judge(finals[i].st, p, lv) + Math.random();
      if (v > bv) { bv = v; best = finals[i]; }
    }
    return {d: d, s: best.s};
  },
  judge: function (st, p, lv) {
    var o = 1 - p, v = (this.pips(st, o) - this.pips(st, p)) + st.off[p] * 6 + st.bar[o] * 10;
    for (var i = 0; i < 24; i++) {
      if (!this.own(st, i, p)) continue;
      var c = this.cnt(st, i), home = p === 0 ? i <= 5 : i >= 18;
      if (c >= 2) v += home ? 5 : 3;
      if (c === 1 && lv === 3) {
        // a lone checker: how close is an enemy checker behind it?
        var danger = 0;
        for (var j = 0; j < 24; j++) {
          if (!this.own(st, j, o)) continue;
          var dist = o === 0 ? j - i : i - j;    // how far the enemy checker is behind mine
          if (dist > 0 && dist <= 6) danger = Math.max(danger, 3);
          else if (dist > 6 && dist <= 12) danger = Math.max(danger, 1);
        }
        if (st.bar[o]) danger = Math.max(danger, 2);
        v -= danger * (home ? 3 : 2);
      }
    }
    return v;
  },
  // ---- screen
  ui: null, uiKey: '',
  view: function (box, s, me, act, info) {
    var self = this, them = 1 - me, key = s.k + ':' + s.t + ':' + me;
    if (key !== this.uiKey) { this.ui = {d: null}; this.uiKey = key; }
    var ui = this.ui, DICE = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
    var C = ['#fafafa', '#c62828'];
    var top = U.el('div', 'players');
    top.appendChild(U.el('span', s.t === me ? 'on' : '', '● ' + info.you + ': طلّع ' + s.off[me] + '/15'));
    top.appendChild(U.el('span', s.t === them ? 'on' : '', '● ' + info.names[them] + ': ' + s.off[them] + '/15'));
    top.childNodes[0].style.color = me === 0 ? '#fff' : '#ff8a80';
    top.childNodes[1].style.color = them === 0 ? '#fff' : '#ff8a80';
    box.appendChild(top);
    if (s.last && s.last.p === them && !ui.d) {
      box.appendChild(U.el('div', 'players', info.names[them] + ' جاب ' + DICE[s.last.d[0]] + ' ' + DICE[s.last.d[1]] +
        (s.last.s.length ? '' : ' — ومعرفش يلعب')));
    }
    var holder = U.el('div');
    box.appendChild(holder);
    function draw() {
      holder.innerHTML = '';
      var st = ui.st || s, opts = [], froms = [], targets = {};
      if (ui.d && ui.left > 0) {
        opts = self.next(st, me, ui.rem, ui.left, ui.total, ui.d, ui.memo);
        for (var i = 0; i < opts.length; i++) {
          if (!U.has(froms, opts[i].from)) froms.push(opts[i].from);
          if (opts[i].from === ui.sel) {
            var t = opts[i].to;
            if (!targets[t] || opts[i].d < targets[t].d) targets[t] = opts[i];   // the smaller die if both work
          }
        }
      }
      var w = Math.min(window.innerWidth - 12, 560), cw = Math.floor((w - 18) / 12) - 2, ch = Math.floor(cw * 4.2);
      var rows = me === 0 ? [[12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23], [11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]]
                          : [[11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0], [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23]];
      var board = U.el('div');
      board.setAttribute('dir', 'ltr');
      board.style.cssText = 'display:inline-block;background:#5d4037;padding:5px;border-radius:10px';
      for (var r = 0; r < 2; r++) {
        var row = U.el('div', 'row');
        if (r === 1) row.style.marginTop = '8px';
        for (var c = 0; c < 12; c++) {
          (function (i, bottom, c) {
            var cell = U.el('div');
            var tgt = targets[i], src = U.has(froms, i), sel = ui.sel === i;
            cell.style.cssText = 'width:' + cw + 'px;height:' + ch + 'px;margin:0 1px;border-radius:' + (bottom ? '40% 40% 4px 4px' : '4px 4px 40% 40%') +
              ';display:-webkit-flex;display:flex;-webkit-flex-direction:' + (bottom ? 'column-reverse' : 'column') + ';flex-direction:' +
              (bottom ? 'column-reverse' : 'column') + ';-webkit-align-items:center;align-items:center;position:relative;background:' +
              (sel ? '#fff176' : tgt ? '#a5d6a7' : (c % 2 ? '#a1887f' : '#d7ccc8')) + (c === 6 ? ';margin-left:8px' : '');
            var n = self.cnt(st, i), who = st.pt[i] > 0 ? 0 : 1;
            for (var k = 0; k < Math.min(n, 5); k++) {
              var d = U.el('div', null, k === 4 && n > 5 ? n : '');
              d.style.cssText = 'width:' + (cw - 3) + 'px;height:' + (cw - 3) + 'px;border-radius:50%;margin:0;font-size:' + Math.floor(cw * 0.5) +
                'px;line-height:' + (cw - 3) + 'px;text-align:center;font-weight:bold;color:' + (who === 0 ? '#333' : '#fff') + ';background:' + C[who] +
                ';box-shadow:inset 0 -2px 0 rgba(0,0,0,.35)' + (src && k === Math.min(n, 5) - 1 ? ',0 0 0 2px #ffeb3b' : '');
              cell.appendChild(d);
            }
            if (tgt) { var h = U.el('div', 'hint'); h.style.cssText = 'position:absolute;width:40%;height:' + Math.floor(cw * 0.4) + 'px;left:30%;' + (bottom ? 'top:4px' : 'bottom:4px'); cell.appendChild(h); }
            cell.onclick = function () {
              if (!act) return;
              if (tgt) doStep(tgt);
              else if (src) { ui.sel = i; draw(); }
              else { ui.sel = null; draw(); }
            };
            row.appendChild(cell);
          })(rows[r][c], r === 1, c);
        }
        board.appendChild(row);
      }
      holder.appendChild(board);
      // bar + off row
      var info3 = U.el('div', 'row');
      info3.style.margin = '6px 0';
      function chip(text, on, hi, fn) {
        var b = U.el('div', 'cell', text);
        b.style.cssText = 'padding:8px 12px;margin:0 4px;border-radius:14px;font-size:16px;background:' +
          (hi ? '#a5d6a7' : on ? '#fff176' : 'rgba(0,0,0,.25)') + ';color:' + (hi || on ? '#222' : '#fff');
        if (fn) b.onclick = fn;
        return b;
      }
      var barSrc = U.has(froms, -1);
      info3.appendChild(chip('البار: ' + info.you + ' ' + st.bar[me] + ' • ' + info.names[them] + ' ' + st.bar[them], ui.sel === -1, false, barSrc ? function () { ui.sel = -1; draw(); } : null));
      if (targets[-2]) info3.appendChild(chip('⬇ طلّع برّه', false, true, function () { doStep(targets[-2]); }));
      holder.appendChild(info3);
      if (barSrc && ui.sel !== -1) holder.appendChild(U.el('div', 'players', '⚠️ عندك قشاط على البار — دوس «البار» ودخّله الأول'));
      // dice / buttons
      if (act && !ui.d) {
        var rb = U.el('button', 'btn big', '🎲 ارمي الزهر');
        rb.style.cssText = 'max-width:300px;margin:8px auto 0';
        rb.onclick = function () {
          var d = [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)];
          ui.d = d; ui.rem = self.dice(d); ui.memo = {}; ui.st = s; ui.steps = [];
          ui.total = self.best(s, me, ui.rem, ui.memo); ui.left = ui.total; ui.sel = null;
          if (!ui.total) { draw(); return; }
          autoSel();
          draw();
        };
        holder.appendChild(rb);
      } else if (ui.d) {
        var used = ui.steps.length, dd = self.dice(ui.d), txt = '';
        for (var q = 0; q < dd.length; q++) txt += (q < dd.length - ui.rem.length ? '✓' : '') + DICE[dd[q]] + ' ';
        var dv = U.el('div', null, txt);
        dv.style.cssText = 'font-size:40px;line-height:1.2';
        holder.appendChild(dv);
        if (!ui.total) {
          holder.appendChild(U.el('div', 'players', '😕 مفيش لعب ممكن بالزهر ده'));
          var pb = U.el('button', 'btn big', '⏭ عدّي');
          pb.style.cssText = 'max-width:300px;margin:8px auto 0';
          pb.onclick = function () { act({d: ui.d, s: []}); };
          holder.appendChild(pb);
        } else if (used) {
          var ub = U.el('button', 'btn ghost', '↩ ارجع الحركات');
          ub.style.cssText = 'max-width:300px;margin:8px auto 0';
          ub.onclick = function () { ui.st = s; ui.steps = []; ui.rem = self.dice(ui.d); ui.left = ui.total; ui.sel = null; autoSel(); draw(); };
          holder.appendChild(ub);
        }
        if (ui.total && ui.left && ui.sel === null) holder.appendChild(U.el('div', 'players', 'دوس على القشاط اللي عايز تحرّكه (عليه إطار أصفر)'));
      }
    }
    function autoSel() {
      var o = self.next(ui.st, me, ui.rem, ui.left, ui.total, ui.d, ui.memo);
      ui.sel = null;
      for (var i = 0; i < o.length; i++) if (o[i].from === -1) ui.sel = -1;
    }
    function doStep(o) {
      ui.st = o.next;
      ui.rem = o.rem;
      ui.steps.push([o.from, o.to, o.d]);
      ui.left--;
      ui.sel = o.to >= 0 && ui.left ? o.to : null;
      if (!ui.left) { var mv = {d: ui.d, s: ui.steps}; act(mv); return; }
      autoSel();
      var o2 = self.next(ui.st, me, ui.rem, ui.left, ui.total, ui.d, ui.memo), keep = false;
      for (var i = 0; i < o2.length; i++) if (o2[i].from === o.to) keep = true;
      if (keep && ui.sel !== -1) ui.sel = o.to;
      draw();
    }
    draw();
  }
});
