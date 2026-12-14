// المربعات — dots & boxes on a 5x5 dot grid (16 boxes). Move = line 0..39
// (0..19 horizontal: row r 0..4, col c 0..3 → r*4+c; 20..39 vertical: row r 0..3, col c 0..4 → 20+r*5+c).
// Closing a box = point + play again.
addGame({
  id: 'dots', name: 'المربعات', icon: '🔲', color: '#f4511e',
  rules: 'كل واحد بيرسم خط واحد بين نقطتين.\nاللي يقفل مربع ياخده ويلعب تاني.\nاللي ياخد مربعات أكتر يكسب.',
  init: function () { return {l: U.arr(40, -1), box: U.arr(16, -1), t: 0, last: -1}; },
  turn: function (s) { return s.t; },
  sides: function (b) {   // the 4 lines of box b
    var r = Math.floor(b / 4), c = b % 4;
    return [r * 4 + c, (r + 1) * 4 + c, 20 + r * 5 + c, 20 + r * 5 + c + 1];
  },
  apply: function (s, m, p) {
    if (p !== s.t || typeof m !== 'number' || m < 0 || m > 39 || s.l[m] !== -1 || this.result(s)) return null;
    var n = U.clone(s), got = false;
    n.l[m] = p;
    n.last = m;
    for (var b = 0; b < 16; b++) {
      if (n.box[b] !== -1) continue;
      var sd = this.sides(b), full = true;
      for (var i = 0; i < 4; i++) if (n.l[sd[i]] === -1) full = false;
      if (full) { n.box[b] = p; got = true; }
    }
    if (!got) n.t = 1 - p;
    return n;
  },
  score: function (s) { var c = [0, 0]; for (var b = 0; b < 16; b++) if (s.box[b] >= 0) c[s.box[b]]++; return c; },
  result: function (s) {
    for (var i = 0; i < 40; i++) if (s.l[i] === -1) return null;
    var c = this.score(s);
    return {winner: c[0] > c[1] ? 0 : c[1] > c[0] ? 1 : -1, text: Math.max(c[0], c[1]) + '-' + Math.min(c[0], c[1])};
  },
  view: function (box, s, me, act, info) {
    var them = 1 - me, sc = this.score(s), COL = ['#ff7043', '#42a5f5'];
    var pl = U.el('div', 'players');
    var a = U.el('span', s.t === me ? 'on' : '', info.you + ': ' + sc[me]); a.style.borderBottom = '4px solid ' + COL[me];
    var b = U.el('span', s.t === them ? 'on' : '', info.names[them] + ': ' + sc[them]); b.style.borderBottom = '4px solid ' + COL[them];
    pl.appendChild(a); pl.appendChild(b);
    box.appendChild(pl);
    var size = Math.min(U.boardSize(), 460), gap = Math.floor((size - 30) / 4), dot = 16, th = 14;
    var area = U.el('div');
    area.setAttribute('dir', 'ltr');
    area.style.cssText = 'position:relative;display:inline-block;width:' + (gap * 4 + dot) + 'px;height:' + (gap * 4 + dot) +
      'px;background:rgba(255,255,255,.95);border-radius:14px;margin:6px';
    function put(el, x, y, w, h) { el.style.position = 'absolute'; el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.width = w + 'px'; el.style.height = h + 'px'; area.appendChild(el); }
    for (var bx = 0; bx < 16; bx++) {
      if (s.box[bx] < 0) continue;
      var f = U.el('div', 'cell', s.box[bx] === me ? '⭐' : '●');
      f.style.background = COL[s.box[bx]];
      f.style.opacity = '.85';
      f.style.fontSize = Math.floor(gap * 0.35) + 'px';
      f.style.color = '#fff';
      put(f, (bx % 4) * gap + dot / 2, Math.floor(bx / 4) * gap + dot / 2, gap, gap);
    }
    for (var i = 0; i < 40; i++) {
      (function (i) {
        var el = U.el('div'), hz = i < 20, r, c;
        if (hz) { r = Math.floor(i / 4); c = i % 4; } else { r = Math.floor((i - 20) / 5); c = (i - 20) % 5; }
        // bigger invisible touch area + visible bar inside
        var x = c * gap + dot / 2, y = r * gap + dot / 2;
        var touch = U.el('div');
        var bar = U.el('div');
        bar.style.cssText = 'position:absolute;border-radius:6px;background:' + (s.l[i] >= 0 ? COL[s.l[i]] : 'rgba(0,0,0,.08)') +
          (i === s.last ? ';box-shadow:0 0 0 3px #ffeb3b' : '');
        if (hz) { bar.style.left = '8px'; bar.style.right = '8px'; bar.style.top = (gap * 0.35 - th / 2) + 'px'; bar.style.height = th + 'px'; put(touch, x, y - gap * 0.35, gap, gap * 0.7); }
        else { bar.style.top = '8px'; bar.style.bottom = '8px'; bar.style.left = (gap * 0.35 - th / 2) + 'px'; bar.style.width = th + 'px'; put(touch, x - gap * 0.35, y, gap * 0.7, gap); }
        touch.appendChild(bar);
        if (act && s.l[i] === -1) touch.onclick = function () { act(i); };
      })(i);
    }
    for (var r2 = 0; r2 < 5; r2++) for (var c2 = 0; c2 < 5; c2++) {
      var d = U.el('div');
      d.style.borderRadius = '50%';
      d.style.background = '#37474f';
      d.style.pointerEvents = 'none';
      put(d, c2 * gap, r2 * gap, dot, dot);
    }
    box.appendChild(area);
  }
});
