// خمّن الرقم (bulls & cows) — each picks a secret of 4 different digits, then they take turns guessing the other's.
// Feedback: ✅ right digit in the right place, 🔄 right digit in the wrong place.
// Moves: {sec:'1234'} (both at the start, any order) then {g:'5678'}. Player 0 guesses first; if player 0 finds it,
// player 1 gets one last try (both find it in the same round = draw).
addGame({
  id: 'bulls', name: 'خمّن الرقم', icon: '🔢', color: '#3949ab',
  rules: 'كل واحد بيختار رقم سري من 4 أرقام مختلفة.\nبعدين كل واحد في دوره يخمّن رقم التاني، وياخد علامات:\n✅ = رقم صح وفي مكانه\n🔄 = رقم موجود بس في مكان غلط\nاللي يعرف رقم التاني الأول يكسب.',
  secret: true,
  init: function () { return {sec: [null, null], g: [[], []], t: 0}; },
  ok: function (x) {
    if (typeof x !== 'string' || !/^[0-9]{4}$/.test(x)) return false;
    for (var i = 0; i < 4; i++) if (x.indexOf(x.charAt(i)) !== i) return false;
    return true;
  },
  score: function (sec, g) {
    var b = 0, c = 0;
    for (var i = 0; i < 4; i++) {
      if (g.charAt(i) === sec.charAt(i)) b++;
      else if (sec.indexOf(g.charAt(i)) >= 0) c++;
    }
    return {b: b, c: c};
  },
  ready: function (s) { return s.sec[0] !== null && s.sec[1] !== null; },
  turn: function (s) { return !this.ready(s) ? (s.sec[0] === null ? 0 : 1) : s.t; },
  canAct: function (s, p) { return s.sec[p] === null || (this.ready(s) && s.t === p); },
  solved: function (s, p) { var g = s.g[p]; return g.length > 0 && g[g.length - 1].b === 4; },
  apply: function (s, m, p) {
    if (!m || this.result(s)) return null;
    var n = {sec: s.sec.slice(), g: [s.g[0].slice(), s.g[1].slice()], t: s.t};
    if (m.sec !== undefined) {
      if (s.sec[p] !== null || !this.ok(m.sec)) return null;
      n.sec[p] = m.sec;
      return n;
    }
    if (!this.ready(s) || s.t !== p || !this.ok(m.g)) return null;
    var r = this.score(s.sec[1 - p], m.g);
    n.g[p].push({g: m.g, b: r.b, c: r.c});
    n.t = 1 - p;
    return n;
  },
  result: function (s) {
    var a = this.solved(s, 0), b = this.solved(s, 1);
    if (a && b) return {winner: -1, text: 'الاتنين عرفوا في نفس الدور'};
    if (b) return {winner: 1, text: 'في ' + s.g[1].length + ' محاولات'};
    if (a && s.g[1].length === s.g[0].length) return {winner: 0, text: 'في ' + s.g[0].length + ' محاولات'};
    return null;
  },
  status: function (s, me) {
    if (s.sec[me] === null) return 'اختار رقمك السري';
    if (!this.ready(s)) return 'مستني التاني يختار رقمه';
    if (this.solved(s, 0) && me === 1 && s.t === 1) return 'آخر فرصة!';
    return '';
  },
  // ---- computer: keeps the list of numbers that still fit every answer it got
  ALL: null,
  all: function () {
    if (this.ALL) return this.ALL;
    var a = [];
    for (var i = 0; i < 10000; i++) {
      var x = ('000' + i).slice(-4);
      if (this.ok(x)) a.push(x);
    }
    return (this.ALL = a);
  },
  ai: function (s, p, lv) {
    var all = this.all();
    if (s.sec[p] === null) return {sec: AI.rand(all)};
    var hist = s.g[p], fit = [];
    var useAll = lv === 3 || (lv === 2 && Math.random() < 0.8) || (lv === 1 && Math.random() < 0.35);
    var use = useAll ? hist : hist.slice(-1);
    for (var i = 0; i < all.length; i++) {
      var ok = true;
      for (var k = 0; k < use.length && ok; k++) {
        var r = this.score(all[i], use[k].g);
        if (r.b !== use[k].b || r.c !== use[k].c) ok = false;
      }
      if (ok) fit.push(all[i]);
    }
    return {g: AI.rand(fit.length ? fit : all)};
  },
  inp: '', inpKey: '',
  view: function (box, s, me, act, info) {
    var self = this, them = 1 - me, key = JSON.stringify(s.g) + s.sec[me] + me;
    if (key !== this.inpKey) { this.inp = ''; this.inpKey = key; }
    var setting = s.sec[me] === null;
    if (this.result(s)) box.appendChild(U.el('div', 'status', '🔓 رقم ' + info.names[them] + ' كان: ' + s.sec[them]));
    if (!setting) {
      var my = U.el('div', 'players', '🔒 رقمك السري: ' + s.sec[me]);
      my.setAttribute('dir', 'rtl');
      box.appendChild(my);
    }
    // two columns: my guesses / their guesses
    if (this.ready(s)) {
      var cols = U.el('div', 'row');
      cols.style.alignItems = 'flex-start';
      cols.style.webkitAlignItems = 'flex-start';
      var names = [info.you + ' بتخمّن', info.names[them] + ' بيخمّن'];
      var lists = [s.g[me], s.g[them]];
      for (var q = 0; q < 2; q++) {
        var col = U.el('div');
        col.style.cssText = 'width:47%;margin:4px;background:rgba(0,0,0,.2);border-radius:12px;padding:6px;font-size:17px';
        col.appendChild(U.el('div', null, names[q]));
        var L = lists[q];
        for (var i = Math.max(0, L.length - 8); i < L.length; i++) {
          var ln = U.el('div', null, L[i].g + '  ✅' + L[i].b + ' 🔄' + L[i].c);
          ln.style.cssText = 'direction:ltr;font-family:monospace;font-size:18px;padding:2px;' + (L[i].b === 4 ? 'color:#b9f6ca;font-weight:bold' : '');
          col.appendChild(ln);
        }
        if (!L.length) col.appendChild(U.el('div', null, '—'));
        cols.appendChild(col);
      }
      box.appendChild(cols);
    }
    if (!act) {
      if (setting) box.appendChild(U.el('div', 'status', '⏳'));
      return;
    }
    box.appendChild(U.el('div', 'players', setting ? 'اختار رقم سري: 4 أرقام مختلفة' : 'خمّن رقم ' + info.names[them]));
    var holder = U.el('div');
    box.appendChild(holder);
    function draw() {
      holder.innerHTML = '';
      var shown = U.el('div', null, (self.inp + '____').slice(0, 4).split('').join(' '));
      shown.style.cssText = 'direction:ltr;font-family:monospace;font-size:40px;letter-spacing:4px;margin:4px';
      holder.appendChild(shown);
      var w = Math.min(window.innerWidth - 20, 420), bw = Math.floor(w / 5) - 8;
      var keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '⌫', '✔'];
      var row;
      for (var i = 0; i < keys.length; i++) {
        if (i % 5 === 0 && i < 10) { row = U.el('div', 'row'); row.setAttribute('dir', 'ltr'); holder.appendChild(row); }
        if (i === 10) { row = U.el('div', 'row'); holder.appendChild(row); }
        (function (k) {
          var used = k.length === 1 && /[0-9]/.test(k) && self.inp.indexOf(k) >= 0;
          var ready = self.inp.length === 4;
          var b = U.el('div', 'cell', k);
          b.style.cssText = 'width:' + (k === '✔' ? bw * 2.4 : bw) + 'px;height:' + Math.floor(bw * 0.85) + 'px;margin:4px;border-radius:12px;font-size:' +
            Math.floor(bw * 0.45) + 'px;font-weight:bold;color:#222;background:' +
            (k === '✔' ? (ready ? '#69f0ae' : '#9e9e9e') : used ? '#9e9e9e' : '#fff');
          b.onclick = function () {
            if (k === '⌫') self.inp = self.inp.slice(0, -1);
            else if (k === '✔') {
              if (!ready) return;
              var v = self.inp;
              self.inp = '';
              act(setting ? {sec: v} : {g: v});
              return;
            } else if (!used && self.inp.length < 4) self.inp += k;
            draw();
          };
          row.appendChild(b);
        })(keys[i]);
      }
    }
    draw();
  }
});
