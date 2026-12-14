/* لعبنا — the computer player. ES5 only.
 * Level 1 = سهل, 2 = متوسط, 3 = صعب.
 * A game can give its own `ai(s, p, level)` → move. Otherwise AI.plans[id] gives
 * {moves(s,p), eval(s,p) (bigger = better for p), depth:[d1,d2,d3], apply?(s,m,p), end?(s)} and we run
 * alpha-beta with iterative deepening and a time limit (the old phone is slow). */

var AI = {
  rand: function (a) { return a[Math.floor(Math.random() * a.length)]; },

  choose: function (gm, s, p, lv) {
    if (gm.ai) return gm.ai(s, p, lv);
    var plan = AI.plans[gm.id];
    var moves = plan.moves(s, p);
    if (!moves.length) return null;
    if (moves.length === 1) return moves[0];
    if (lv === 1 && Math.random() < 0.45) return AI.rand(moves);
    var depth = plan.depth[lv - 1], limit = lv === 3 ? 2200 : 900;
    return AI.search(gm, plan, s, p, moves, depth, Date.now() + limit, lv);
  },

  search: function (gm, plan, s, p, moves, maxDepth, deadline, lv) {
    var apply = plan.apply || function (st, m, q) { return gm.apply(st, m, q); };
    var end = plan.end || function (st) { return gm.result(st); };
    var best = moves[0], order = moves.slice(), nodes = 0;
    function TIME() {}
    function mm(st, d, a, b) {
      if ((++nodes & 255) === 0 && Date.now() > deadline) throw new TIME();
      var r = end(st);
      if (r) return r.winner === p ? 100000 + d : r.winner === 1 - p ? -100000 - d : 0;
      if (d === 0) return plan.eval(st, p);
      var who = gm.turn(st), ms = plan.moves(st, who);
      if (!ms.length) {
        var r2 = gm.result(st);
        if (r2) return r2.winner === p ? 100000 + d : r2.winner === 1 - p ? -100000 - d : 0;
        return plan.eval(st, p);
      }
      var i, v, ns;
      if (who === p) {
        v = -Infinity;
        for (i = 0; i < ms.length; i++) {
          ns = apply(st, ms[i], who);
          if (!ns) continue;
          v = Math.max(v, mm(ns, d - 1, a, b));
          a = Math.max(a, v);
          if (a >= b) break;
        }
      } else {
        v = Infinity;
        for (i = 0; i < ms.length; i++) {
          ns = apply(st, ms[i], who);
          if (!ns) continue;
          v = Math.min(v, mm(ns, d - 1, a, b));
          b = Math.min(b, v);
          if (a >= b) break;
        }
      }
      return v === Infinity || v === -Infinity ? plan.eval(st, p) : v;
    }
    for (var depth = 1; depth <= maxDepth; depth++) {
      try {
        var scored = [];
        for (var i = 0; i < order.length; i++) {
          var ns = apply(s, order[i], p);
          if (!ns) continue;
          // a little noise so the computer doesn't play the same game every time (less on hard)
          var noise = lv === 3 ? Math.random() * 0.5 : Math.random() * 3;
          scored.push({m: order[i], v: mm(ns, depth - 1, -Infinity, Infinity) + noise});
        }
        if (!scored.length) break;
        scored.sort(function (x, y) { return y.v - x.v; });
        best = scored[0].m;
        order = [];
        for (var k = 0; k < scored.length; k++) order.push(scored[k].m);
        if (scored[0].v > 50000) break;          // found a win
      } catch (e) {
        if (!(e instanceof TIME)) throw e;
        break;
      }
    }
    return best;
  },

  plans: {}
};

// ------------------------------------------------------------------ إكس أو
AI.plans.xo = {
  depth: [1, 2, 9],
  moves: function (s) { var m = []; for (var i = 0; i < 9; i++) if (s.b[i] === -1) m.push(i); return m; },
  eval: function (s, p) { return s.b[4] === p ? 1 : s.b[4] === 1 - p ? -1 : 0; }
};

// ------------------------------------------------------------------ أربعة في صف
AI.plans.c4 = {
  depth: [2, 4, 7],
  moves: function (s) {
    var m = [], ord = [3, 2, 4, 1, 5, 0, 6];
    for (var i = 0; i < 7; i++) if (s.b[ord[i]] === -1) m.push(ord[i]);
    return m;
  },
  apply: function (s, m, p) {
    for (var r = 5; r >= 0; r--) {
      if (s.b[r * 7 + m] === -1) {
        var b = s.b.slice();
        b[r * 7 + m] = p;
        return {b: b, t: 1 - p, last: r * 7 + m};
      }
    }
    return null;
  },
  end: function (s) {   // only lines through the last disc
    if (s.last < 0) return null;
    var v = s.b[s.last], r0 = Math.floor(s.last / 7), c0 = s.last % 7, D = [[0, 1], [1, 0], [1, 1], [1, -1]];
    for (var k = 0; k < 4; k++) {
      var n = 1;
      for (var sg = -1; sg <= 1; sg += 2) {
        var r = r0 + D[k][0] * sg, c = c0 + D[k][1] * sg;
        while (r >= 0 && r < 6 && c >= 0 && c < 7 && s.b[r * 7 + c] === v) { n++; r += D[k][0] * sg; c += D[k][1] * sg; }
      }
      if (n >= 4) return {winner: v};
    }
    for (var j = 0; j < 7; j++) if (s.b[j] === -1) return null;
    return {winner: -1};
  },
  eval: function (s, p) {
    var b = s.b, sc = 0, D = [[0, 1], [1, 0], [1, 1], [1, -1]];
    for (var r = 0; r < 6; r++) for (var c = 0; c < 7; c++) {
      if (b[r * 7 + c] === p && (c === 3)) sc += 3;
      for (var k = 0; k < 4; k++) {
        var er = r + D[k][0] * 3, ec = c + D[k][1] * 3;
        if (er < 0 || er > 5 || ec < 0 || ec > 6) continue;
        var mine = 0, his = 0;
        for (var i = 0; i < 4; i++) {
          var v = b[(r + D[k][0] * i) * 7 + c + D[k][1] * i];
          if (v === p) mine++; else if (v === 1 - p) his++;
        }
        if (mine && !his) sc += mine === 3 ? 50 : mine === 2 ? 10 : 1;
        if (his && !mine) sc -= his === 3 ? 60 : his === 2 ? 10 : 1;
      }
    }
    return sc;
  }
};

// ------------------------------------------------------------------ أوثيلو
AI.plans.rev = {
  depth: [1, 3, 5],
  W: [100, -20, 10, 5, 5, 10, -20, 100, -20, -50, -2, -2, -2, -2, -50, -20, 10, -2, 1, 1, 1, 1, -2, 10, 5, -2, 1, 0, 0, 1, -2, 5,
      5, -2, 1, 0, 0, 1, -2, 5, 10, -2, 1, 1, 1, 1, -2, 10, -20, -50, -2, -2, -2, -2, -50, -20, 100, -20, 10, 5, 5, 10, -20, 100],
  moves: function (s, p) { return GAMES.rev.moves(s.b, p); },
  eval: function (s, p) {
    var sc = 0, W = AI.plans.rev.W;
    for (var i = 0; i < 64; i++) if (s.b[i] === p) sc += W[i]; else if (s.b[i] === 1 - p) sc -= W[i];
    var g = GAMES.rev;
    return sc + 3 * (g.moves(s.b, p).length - g.moves(s.b, 1 - p).length);
  }
};

// ------------------------------------------------------------------ المنقلة
AI.plans.man = {
  depth: [2, 4, 7],
  moves: function (s, p) { var m = []; for (var i = 5; i >= 0; i--) if (s.b[p * 7 + i]) m.push(i); return m; },
  eval: function (s, p) {
    var mine = 0, his = 0;
    for (var i = 0; i < 6; i++) { mine += s.b[p * 7 + i]; his += s.b[(1 - p) * 7 + i]; }
    return (s.b[p * 7 + 6] - s.b[(1 - p) * 7 + 6]) * 4 + (mine - his) * 0.5;
  }
};

// ------------------------------------------------------------------ الداما
AI.plans.dama = {
  depth: [1, 3, 5],
  moves: function (s, p) { return GAMES.dama.legal0(s, p); },
  apply: function (s, m, p) {
    var b = s.b.slice(), v = b[m[0]], took = 0;
    b[m[0]] = -1;
    for (var k = 1; k < m.length; k++) {
      var a = m[k - 1], z = m[k], dr = Math.floor(z / 8) - Math.floor(a / 8), dc = z % 8 - a % 8;
      var sr = dr ? dr / Math.abs(dr) : 0, sc = dc ? dc / Math.abs(dc) : 0;
      var r = Math.floor(a / 8) + sr, c = a % 8 + sc;
      while (r * 8 + c !== z) { if (b[r * 8 + c] !== -1) { b[r * 8 + c] = -1; took++; } r += sr; c += sc; }
    }
    var end = m[m.length - 1], row = Math.floor(end / 8);
    if (v < 2 && ((p === 0 && row === 0) || (p === 1 && row === 7))) v = 2 + p;
    b[end] = v;
    return {b: b, t: 1 - p, last: m, quiet: took ? 0 : s.quiet + 1};
  },
  end: function (s) {
    var cnt = [0, 0];
    for (var i = 0; i < 64; i++) if (s.b[i] >= 0) cnt[s.b[i] % 2]++;
    if (!cnt[0]) return {winner: 1};
    if (!cnt[1]) return {winner: 0};
    if (s.quiet >= 80) return {winner: -1};
    return null;     // "no moves" is found by the search itself
  },
  eval: function (s, p) {
    var sc = 0;
    for (var i = 0; i < 64; i++) {
      var v = s.b[i];
      if (v < 0) continue;
      var o = v % 2, val = v >= 2 ? 30 : 10, row = Math.floor(i / 8);
      if (v < 2) val += o === 0 ? (7 - row) * 0.6 : row * 0.6;     // closer to becoming a king
      sc += o === p ? val : -val;
    }
    return sc;
  }
};

// ------------------------------------------------------------------ الشطرنج
AI.plans.chess = {
  depth: [1, 2, 3],
  VAL: {P: 100, N: 300, B: 320, R: 500, Q: 900, K: 0},
  moves: function (s, p) {
    var g = GAMES.chess, ps = g.pseudo(s, p), out = [], caps = [];
    for (var i = 0; i < ps.length; i++) {
      var n = g.doMove(s, ps[i]);
      if (g.attacked(n.b, g.kingSq(n.b, p), 1 - p)) continue;
      if (ps[i][2] && ps[i][2] !== 'q') continue;            // the computer always makes a queen
      if (s.b[ps[i][1]] !== '' || ps[i][2]) caps.push(ps[i]); else out.push(ps[i]);
    }
    return caps.concat(out);      // captures first: better pruning
  },
  apply: function (s, m) { return GAMES.chess.doMove(s, m); },
  end: function (s) { return s.half >= 100 ? {winner: -1} : null; },
  eval: function (s, p) {
    var sc = 0, V = AI.plans.chess.VAL;
    for (var i = 0; i < 64; i++) {
      var pc = s.b[i];
      if (!pc) continue;
      var up = pc.toUpperCase(), side = pc === up ? 0 : 1, r = Math.floor(i / 8), c = i % 8;
      var v = V[up];
      if (up === 'N' || up === 'B') v += 10 - 3 * (Math.abs(3.5 - r) + Math.abs(3.5 - c));
      if (up === 'P') v += (side === 0 ? 6 - r : r - 1) * 6 + (c >= 2 && c <= 5 ? 6 : 0);
      sc += side === p ? v : -v;
    }
    return sc;
  }
};

// ------------------------------------------------------------------ games that aren't a search
// Attached once all game files are loaded (index.html calls AI.attach()).
AI.attach = function () {
  if (GAMES.snk) GAMES.snk.ai = function () { return 1 + Math.floor(Math.random() * 6); };

  if (GAMES.rps) GAMES.rps.ai = function (s, p, lv) {
    // hard: beat what the other player played most
    var k = ['r', 'p', 's'];
    if (lv === 3 && s.rounds.length >= 2) {
      var cnt = {r: 0, p: 0, s: 0};
      for (var i = 0; i < s.rounds.length; i++) cnt[p === 0 ? s.rounds[i].b : s.rounds[i].a]++;
      var fav = 'r';
      if (cnt.p > cnt[fav]) fav = 'p';
      if (cnt.s > cnt[fav]) fav = 's';
      if (Math.random() < 0.6) return {r: 'p', p: 's', s: 'r'}[fav];
    }
    return AI.rand(k);
  };

  if (GAMES.mem) GAMES.mem.ai = function (s, p, lv) {
    // The computer "remembers" cards it saw, better on harder levels.
    var g = GAMES.mem, mem = g.seenBy || {};
    var remember = lv === 1 ? 0.3 : lv === 2 ? 0.65 : 0.95, known = {}, i;
    for (var key in mem) if (mem.hasOwnProperty(key) && s.got[key] === -1 && Math.random() < remember) known[key] = s.c[key];
    var free = [];
    for (i = 0; i < 20; i++) if (s.got[i] === -1 && !U.has(s.open, i)) free.push(i);
    if (s.open.length === 1) {
      var a = s.open[0];
      for (var k in known) if (known.hasOwnProperty(k) && +k !== a && known[k] === s.c[a]) return +k;
      var unseen = [];
      for (i = 0; i < free.length; i++) if (!known.hasOwnProperty(free[i])) unseen.push(free[i]);
      return AI.rand(unseen.length ? unseen : free);
    }
    // first card: a pair it knows?
    for (var x in known) for (var y in known) {
      if (known.hasOwnProperty(x) && known.hasOwnProperty(y) && x !== y && known[x] === known[y]) return +x;
    }
    var fresh = [];
    for (i = 0; i < free.length; i++) if (!known.hasOwnProperty(free[i])) fresh.push(free[i]);
    return AI.rand(fresh.length ? fresh : free);
  };

  // The computer only knows the cards that were turned over while it watched.
  if (GAMES.mem) GAMES.mem.observe = function (s, sid) {
    var g = GAMES.mem;
    if (g.seenSid !== sid) { g.seenSid = sid; g.seenBy = {}; }
    var vis = s.open.concat(s.shown);
    for (var i = 0; i < vis.length; i++) g.seenBy[vis[i]] = 1;
  };

  if (GAMES.dots) GAMES.dots.ai = function (s, p, lv) {
    var g = GAMES.dots, free = [], i;
    for (i = 0; i < 40; i++) if (s.l[i] === -1) free.push(i);
    function sidesDone(l, b) { var sd = g.sides(b), n = 0; for (var k = 0; k < 4; k++) if (l[sd[k]] !== -1) n++; return n; }
    function boxesOf(line) { var out = []; for (var b = 0; b < 16; b++) if (U.has(g.sides(b), line)) out.push(b); return out; }
    if (lv === 1 && Math.random() < 0.5) return AI.rand(free);
    // 1. close a box
    for (i = 0; i < free.length; i++) {
      var bs = boxesOf(free[i]);
      for (var j = 0; j < bs.length; j++) if (s.box[bs[j]] === -1 && sidesDone(s.l, bs[j]) === 3) return free[i];
    }
    // 2. a safe line (doesn't give a box away)
    var safe = [];
    for (i = 0; i < free.length; i++) {
      var ok = true, bb = boxesOf(free[i]);
      for (var q = 0; q < bb.length; q++) if (sidesDone(s.l, bb[q]) === 2) ok = false;
      if (ok) safe.push(free[i]);
    }
    if (safe.length) return AI.rand(safe);
    if (lv === 2) return AI.rand(free);
    // 3. hard: give away the fewest boxes
    var best = free[0], bestLoss = 99;
    for (i = 0; i < free.length; i++) {
      var l = s.l.slice(), loss = 0, took = true;
      l[free[i]] = 1 - p;
      while (took) {
        took = false;
        for (var b2 = 0; b2 < 16; b2++) {
          if (s.box[b2] !== -1) continue;
          var sd = g.sides(b2), miss = -1, cnt = 0;
          for (var z = 0; z < 4; z++) if (l[sd[z]] === -1) { cnt++; miss = sd[z]; }
          if (cnt === 1) { l[miss] = 1 - p; loss++; took = true; }
        }
      }
      if (loss < bestLoss) { bestLoss = loss; best = free[i]; }
    }
    return best;
  };

  for (var id in GAMES) if (GAMES.hasOwnProperty(id)) GAMES[id].id = id;
};
