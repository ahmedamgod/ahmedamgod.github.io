/* لعبنا — two-player online games for an old Android 4.4 phone and a new one.
 * ES5 ONLY (Android 4.4 WebView = Chrome 30): no let/const, arrows, classes, template strings,
 * Promise, fetch, Array.fill/find/includes, Object.assign.
 * Transport: a secret ntfy.sh topic shared by the two players ("room code"). In the Android app the
 * Java side does the HTTPS (Android 4.4 can't talk to modern sites by itself); in a browser we use XHR + SSE.
 * Every message is JSON {t, from, ...}; each player keeps the full move list and replays it. */

var NTFY = 'https://ntfy.sh/';
var GAMES = {}, GAME_ORDER = [];
function addGame(def) { GAMES[def.id] = def; GAME_ORDER.push(def.id); }

// ------------------------------------------------------------------ small helpers
var U = {
  el: function (tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = text;
    return e;
  },
  $: function (id) { return document.getElementById(id); },
  arr: function (n, v) { var a = []; for (var i = 0; i < n; i++) a.push(typeof v === 'function' ? v(i) : v); return a; },
  clone: function (o) { return JSON.parse(JSON.stringify(o)); },
  has: function (a, v) { return a.indexOf(v) >= 0; },
  load: function (k, def) { try { var v = localStorage.getItem('lb_' + k); return v === null ? def : JSON.parse(v); } catch (e) { return def; } },
  save: function (k, v) { try { localStorage.setItem('lb_' + k, JSON.stringify(v)); } catch (e) {} },
  rid: function (n) {
    var abc = 'abcdefghjkmnpqrstuvwxyz23456789', s = '';
    var c = window.crypto && window.crypto.getRandomValues ? window.crypto.getRandomValues(new Uint32Array(n)) : null;
    for (var i = 0; i < n; i++) s += abc.charAt((c ? c[i] : Math.floor(Math.random() * 4294967296)) % abc.length);
    return s;
  },
  // Seeded random (mulberry32): both phones get the same shuffle from the same seed.
  rng: function (seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul ? Math.imul(t ^ (t >>> 15), t | 1) : ((t ^ (t >>> 15)) * (t | 1)) >>> 0;
      t ^= t + (Math.imul ? Math.imul(t ^ (t >>> 7), t | 61) : ((t ^ (t >>> 7)) * (t | 61)) >>> 0);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  },
  shuffle: function (a, r) {
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  },
  // Board size that fits the screen under the top bar and above the reaction bar.
  boardSize: function (ratio) {
    var w = Math.min(window.innerWidth, 640) - 16;
    var h = window.innerHeight - 190;
    ratio = ratio || 1;               // height / width
    return Math.max(200, Math.floor(Math.min(w, h / ratio)));
  },
  vibrate: function (ms) {
    try { if (window.Android && Android.vibrate) Android.vibrate(ms); else if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {}
  }
};

function toast(text, ms) {
  var t = U.$('toast');
  t.textContent = text;
  t.className = 'show';
  clearTimeout(toast.timer);
  toast.timer = setTimeout(function () { t.className = ''; }, ms || 2500);
}

// ------------------------------------------------------------------ identity & room
var ME = U.load('me', null);            // {id, name}
var ROOM = U.load('room', null);        // 8-char code
var PARTNER = U.load('partner', null);  // {id, name, seen}

function topic() { return 'le3bna_' + ROOM; }
function fmtCode(c) { return c ? c.slice(0, 4) + '-' + c.slice(4) : ''; }

// ------------------------------------------------------------------ network
var NET = {
  seen: {}, seenList: [], lastId: U.load('lastId', null), parts: {}, es: null,

  start: function () {
    if (!ROOM || !ME) return;
    if (window.Android && Android.start) {
      Android.start(ROOM, ME.id, NET.lastId || '');
    } else {
      if (NET.es) NET.es.close();
      NET.es = new EventSource(NTFY + topic() + '/sse?since=' + (NET.lastId || '12h'));
      NET.es.onmessage = function (e) {
        var o; try { o = JSON.parse(e.data); } catch (x) { return; }
        if (o.event === 'message') NET.recv(o.id, o.message);
      };
      NET.es.onopen = function () { setOnline(true); };
      NET.es.onerror = function () { setOnline(false); };
    }
  },

  send: function (obj) {
    if (!ROOM) return;
    obj.from = ME.id;
    obj.ts = Date.now();
    var raw = JSON.stringify(obj);
    if (raw.length <= 3000) { NET.post(raw); return; }
    var k = U.rid(6), n = Math.ceil(raw.length / 1500);
    for (var i = 0; i < n; i++) {
      NET.post(JSON.stringify({t: 'part', from: ME.id, k: k, i: i, n: n, d: raw.slice(i * 1500, (i + 1) * 1500)}));
    }
  },

  post: function (raw) {
    if (window.Android && Android.send) { Android.send(raw); return; }
    var tries = 0;
    (function go() {
      var x = new XMLHttpRequest();
      x.open('POST', NTFY + topic(), true);
      x.onload = function () { if (x.status >= 400 && tries++ < 3) setTimeout(go, 1500); };
      x.onerror = function () { if (tries++ < 4) setTimeout(go, 2000); else toast('📵 مفيش نت — الحركة متبعتتش'); };
      x.send(raw);
    })();
  },

  // Called for every ntfy message (from Java in the app, from SSE in a browser).
  recv: function (id, raw) {
    if (id) {
      if (NET.seen[id]) return;
      NET.seen[id] = 1;
      NET.seenList.push(id);
      if (NET.seenList.length > 500) delete NET.seen[NET.seenList.shift()];
      NET.lastId = id;
      U.save('lastId', id);
    }
    var m; try { m = JSON.parse(raw); } catch (e) { return; }
    if (!m || !m.t || m.from === ME.id) return;
    if (m.t === 'part') {
      var p = NET.parts[m.k] = NET.parts[m.k] || U.arr(m.n, null);
      p[m.i] = m.d;
      for (var i = 0; i < p.length; i++) if (p[i] === null) return;
      delete NET.parts[m.k];
      try { m = JSON.parse(p.join('')); } catch (e2) { return; }
    }
    onMessage(m);
  }
};
// The Android app delivers here.
window.NET_recv = function (id, raw) { NET.recv(id, raw); };
window.NET_status = function (ok) { setOnline(!!ok); };

var online = false;
function setOnline(ok) {
  online = ok;
  var d = U.$('net');
  if (d) d.textContent = ok ? '' : '📵 مفيش اتصال... بيحاول';
}

// ------------------------------------------------------------------ sessions (one game at a time)
var CUR = U.load('cur', null);       // {sid, g, p:[firstId, secondId], n:{id:name}, seed, moves:[{m,p}], over, res}
var PENDING = null;                  // invite waiting for my answer
var WAITING = null;                  // my invite waiting for their answer
var SCORE = U.load('score', {});     // g → [myWins, theirWins, draws]

function saveCur() { U.save('cur', CUR); }

function partnerName() { return PARTNER && PARTNER.name ? PARTNER.name : 'صاحبك'; }

var REPLAY_CACHE = {key: '', s: null};
function replay(ses) {
  var key = ses.sid + ':' + ses.moves.length;
  if (REPLAY_CACHE.key === key) return REPLAY_CACHE.s;
  var gm = GAMES[ses.g];
  var s = gm.init(U.rng(ses.seed));
  for (var i = 0; i < ses.moves.length; i++) {
    var ns = gm.apply(s, ses.moves[i].m, ses.moves[i].p);
    if (!ns) { ses.moves.length = i; break; }
    s = ns;
  }
  REPLAY_CACHE = {key: ses.sid + ':' + ses.moves.length, s: s};
  return s;
}

function myIdx(ses) { return ses.p[0] === ME.id ? 0 : 1; }

function canAct(gm, s, idx) {
  if (gm.result(s)) return false;
  if (gm.canAct) return gm.canAct(s, idx);
  return gm.turn(s) === idx;
}

function invite(g, rematch) {
  if (!PARTNER) { toast('لسه ' + 'الطرف التاني مدخلش الكود'); return; }
  var first = rematch && CUR && CUR.g === g ? (CUR.p[0] === ME.id ? 'you' : 'me') : 'me';
  WAITING = {sid: U.rid(10), g: g, seed: Math.floor(Math.random() * 2147483647), first: first, ts: Date.now()};
  NET.send({t: 'inv', sid: WAITING.sid, g: g, gn: GAMES[g].name, seed: WAITING.seed, first: first, nm: ME.name});
  showWaiting();
}

function startSession(sid, g, seed, firstId, secondId) {
  var n = {};
  n[ME.id] = ME.name;
  if (PARTNER) n[PARTNER.id] = PARTNER.name;
  CUR = {sid: sid, g: g, seed: seed, p: [firstId, secondId], n: n, moves: [], over: false, ts: Date.now()};
  saveCur();
  WAITING = null;
  closeModal();
  openGame();
}

function sendMove(m) {
  if (!CUR) return;
  var gm = GAMES[CUR.g], s = replay(CUR), idx = myIdx(CUR);
  if (!canAct(gm, s, idx)) { toast('استنى دورك ⏳'); return; }
  var ns = gm.apply(s, m, idx);
  if (!ns) return;
  CUR.moves.push({m: m, p: idx});
  saveCur();
  NET.send({t: 'mv', sid: CUR.sid, n: CUR.moves.length - 1, m: m, p: idx, gn: gm.name});
  renderGame();
}

function onMessage(m) {
  if (m.from !== ME.id && (!PARTNER || PARTNER.id !== m.from || (m.nm && PARTNER.name !== m.nm))) {
    PARTNER = {id: m.from, name: m.nm || (PARTNER && PARTNER.id === m.from ? PARTNER.name : 'صاحبك')};
  }
  PARTNER.seen = Date.now();
  U.save('partner', PARTNER);
  renderPresence();
  var fresh = Date.now() - (m.ts || 0) < 15 * 60 * 1000;

  switch (m.t) {
    case 'hi':
      NET.send({t: 'yo', nm: ME.name});
      if (CUR && !CUR.over) NET.send({t: 'sq', sid: CUR.sid, n: CUR.moves.length, nm: ME.name});
      break;
    case 'inv':
      if (!fresh || !GAMES[m.g]) return;
      PENDING = m;
      showInvite();
      U.vibrate(400);
      break;
    case 'acc':
      if (WAITING && m.sid === WAITING.sid) {
        if (WAITING.first === 'me') startSession(WAITING.sid, WAITING.g, WAITING.seed, ME.id, m.from);
        else startSession(WAITING.sid, WAITING.g, WAITING.seed, m.from, ME.id);
        toast('✅ ' + partnerName() + ' وافق! يلا نلعب');
      }
      break;
    case 'dec':
      if (WAITING && m.sid === WAITING.sid) { WAITING = null; closeModal(); toast('😕 ' + partnerName() + ' مش فاضي دلوقتي'); }
      break;
    case 'cancel':
      if (PENDING && PENDING.sid === m.sid) { PENDING = null; closeModal(); }
      break;
    case 'mv':
      if (!CUR || CUR.sid !== m.sid) { if (fresh) toast('🎮 ' + partnerName() + ' لعب في ' + (m.gn || 'لعبة')); return; }
      if (m.n < CUR.moves.length) return;
      if (m.n > CUR.moves.length) { NET.send({t: 'sq', sid: CUR.sid, n: CUR.moves.length}); return; }
      var gm = GAMES[CUR.g], s = replay(CUR);
      if (m.p === myIdx(CUR) || !canAct(gm, s, m.p) || !gm.apply(s, m.m, m.p)) { NET.send({t: 'sq', sid: CUR.sid, n: CUR.moves.length}); return; }
      CUR.moves.push({m: m.m, p: m.p});
      saveCur();
      U.vibrate(60);
      renderGame();
      break;
    case 'sq':     // they ask: do you have more moves than n?
      if (CUR && CUR.sid === m.sid && CUR.moves.length > m.n) {
        NET.send({t: 'sy', sid: CUR.sid, g: CUR.g, seed: CUR.seed, p: CUR.p, moves: CUR.moves});
      }
      break;
    case 'sy':
      if (CUR && CUR.sid === m.sid && m.moves.length > CUR.moves.length) {
        CUR.moves = m.moves;
        replay(CUR);
        saveCur();
        renderGame();
      } else if ((!CUR || CUR.over) && m.moves && GAMES[m.g] && fresh) {
        startSession(m.sid, m.g, m.seed, m.p[0], m.p[1]);
        CUR.moves = m.moves;
        saveCur();
        renderGame();
      }
      break;
    case 'q':
      if (CUR && CUR.sid === m.sid && !CUR.over) {
        CUR.over = true;
        CUR.res = 'quit';
        saveCur();
        renderGame();
        toast('🚪 ' + partnerName() + ' خرج من اللعبة');
      }
      break;
    case 'e':
      flyEmoji(m.e);
      break;
  }
}

// ------------------------------------------------------------------ screens
function show(id) {
  var s = ['setup', 'lobby', 'game'];
  for (var i = 0; i < s.length; i++) U.$(s[i]).style.display = s[i] === id ? '' : 'none';
  SCREEN = id;
}
var SCREEN = 'setup';

function boot() {
  if (!ME) ME = {id: U.rid(10), name: ''};
  if (!ME.name || !ROOM) { setupScreen(); return; }
  if (window.Android && Android.version) U.$('ver').textContent = 'نسخة ' + Android.version();
  NET.start();
  NET.send({t: 'hi', nm: ME.name});
  if (CUR && !CUR.over && GAMES[CUR.g]) openGame(); else lobby();
}

function setupScreen() {
  show('setup');
  var box = U.$('setup');
  box.innerHTML = '';
  box.appendChild(U.el('div', 'logo', '🎮'));
  box.appendChild(U.el('h1', null, 'لعبنا'));
  box.appendChild(U.el('p', 'sub', 'ألعاب أونلاين لاتنين، كل واحد من تليفونه.'));

  box.appendChild(U.el('label', null, 'اسمك:'));
  var name = U.el('input');
  name.value = ME.name || '';
  name.placeholder = 'مثلاً: أحمد';
  name.maxLength = 20;
  box.appendChild(name);

  box.appendChild(U.el('label', null, 'كود الأوضة (نفس الكود على التليفونين):'));
  var code = U.el('input', 'code');
  code.value = ROOM ? fmtCode(ROOM) : '';
  code.placeholder = 'abcd-2345';
  code.setAttribute('dir', 'ltr');
  code.setAttribute('autocapitalize', 'off');
  box.appendChild(code);

  var mk = U.el('button', 'btn ghost', '✨ اعمل كود جديد');
  mk.onclick = function () { code.value = fmtCode(U.rid(8)); toast('ابعت الكود ده للطرف التاني يكتبه عنده'); };
  box.appendChild(mk);

  var go = U.el('button', 'btn big', 'يلا نبدأ ▶');
  go.onclick = function () {
    var n = name.value.replace(/^\s+|\s+$/g, '');
    var c = code.value.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!n) { toast('اكتب اسمك'); return; }
    if (c.length !== 8) { toast('الكود لازم يبقى 8 حروف/أرقام. لو مش معاك، دوس «اعمل كود جديد»'); return; }
    if (c !== ROOM) { NET.lastId = null; U.save('lastId', null); PARTNER = null; U.save('partner', null); }
    ME.name = n;
    ROOM = c;
    U.save('me', ME);
    U.save('room', ROOM);
    boot();
  };
  box.appendChild(go);
}

function renderPresence() {
  var p = U.$('presence');
  if (!p) return;
  if (!PARTNER) { p.textContent = '⏳ مستني الطرف التاني يدخل بنفس الكود ' + fmtCode(ROOM); return; }
  var ago = Date.now() - (PARTNER.seen || 0);
  p.textContent = (ago < 3 * 60 * 1000 ? '✅ ' : '⚪ ') + 'بتلعب مع ' + PARTNER.name +
    (ago < 3 * 60 * 1000 ? ' — موجود دلوقتي' : '');
}

function lobby() {
  show('lobby');
  var grid = U.$('grid');
  grid.innerHTML = '';
  for (var i = 0; i < GAME_ORDER.length; i++) {
    (function (g) {
      var gm = GAMES[g];
      var c = U.el('div', 'card');
      c.style.background = gm.color || '#00897B';
      c.appendChild(U.el('div', 'icon', gm.icon));
      c.appendChild(U.el('div', 'name', gm.name));
      var sc = SCORE[g];
      if (sc) c.appendChild(U.el('div', 'score', 'انت ' + sc[0] + ' — ' + sc[1] + ' ' + partnerName()));
      c.onclick = function () { gameInfo(g); };
      grid.appendChild(c);
    })(GAME_ORDER[i]);
  }
  renderPresence();
}

function gameInfo(g) {
  var gm = GAMES[g];
  var box = modal();
  box.appendChild(U.el('div', 'mIcon', gm.icon));
  box.appendChild(U.el('h2', null, gm.name));
  box.appendChild(U.el('p', 'rules', gm.rules));
  var b = U.el('button', 'btn big', '📨 ادعي ' + partnerName() + ' يلعب');
  b.onclick = function () { invite(g, false); };
  box.appendChild(b);
  var c = U.el('button', 'btn ghost', 'رجوع');
  c.onclick = closeModal;
  box.appendChild(c);
}

function showWaiting() {
  var box = modal();
  box.appendChild(U.el('div', 'mIcon spin', '⏳'));
  box.appendChild(U.el('h2', null, 'مستني ' + partnerName() + ' يوافق...'));
  box.appendChild(U.el('p', 'rules', GAMES[WAITING.g].icon + ' ' + GAMES[WAITING.g].name +
    '\nلو التطبيق مقفول عنده هيوصله إشعار.'));
  var c = U.el('button', 'btn ghost', 'إلغاء');
  c.onclick = function () { NET.send({t: 'cancel', sid: WAITING.sid}); WAITING = null; closeModal(); };
  box.appendChild(c);
}

function showInvite() {
  var m = PENDING, gm = GAMES[m.g];
  var box = modal();
  box.appendChild(U.el('div', 'mIcon', gm.icon));
  box.appendChild(U.el('h2', null, (m.nm || partnerName()) + ' عايز يلعب معاك'));
  box.appendChild(U.el('p', 'rules', gm.name + (m.first === 'me' ? ' — هو هيبدأ' : ' — انت هتبدأ')));
  var a = U.el('button', 'btn big', '✅ يلا');
  a.onclick = function () {
    NET.send({t: 'acc', sid: m.sid, nm: ME.name});
    var first = m.first === 'me' ? m.from : ME.id, second = m.first === 'me' ? ME.id : m.from;
    PENDING = null;
    startSession(m.sid, m.g, m.seed, first, second);
  };
  box.appendChild(a);
  var d = U.el('button', 'btn ghost', 'مش دلوقتي');
  d.onclick = function () { NET.send({t: 'dec', sid: m.sid, nm: ME.name}); PENDING = null; closeModal(); };
  box.appendChild(d);
}

function modal() {
  var m = U.$('modal');
  m.innerHTML = '';
  var box = U.el('div', 'box');
  m.appendChild(box);
  m.style.display = 'block';
  return box;
}
function closeModal() { U.$('modal').style.display = 'none'; }

// ------------------------------------------------------------------ game screen
function openGame() {
  show('game');
  renderGame();
}

function renderGame() {
  if (SCREEN !== 'game' || !CUR) return;
  var gm = GAMES[CUR.g], s = replay(CUR), idx = myIdx(CUR);
  var res = gm.result(s);
  U.$('gTitle').textContent = gm.icon + ' ' + gm.name;
  var st = U.$('gStatus'), over = U.$('gOver');
  over.innerHTML = '';
  over.style.display = 'none';

  if (res || CUR.res === 'quit') {
    if (!CUR.over || !CUR.counted) {
      CUR.over = true;
      if (res && !CUR.counted) {
        var sc = SCORE[CUR.g] || [0, 0, 0];
        if (res.winner === idx) sc[0]++; else if (res.winner === 1 - idx) sc[1]++; else sc[2]++;
        SCORE[CUR.g] = sc;
        U.save('score', SCORE);
        CUR.counted = true;
        if (res.winner === idx) celebrate();
      }
      saveCur();
    }
    var txt = CUR.res === 'quit' && !res ? '🚪 اللعبة اتقفلت'
      : res.winner === idx ? '🏆 انت كسبت!' : res.winner === 1 - idx ? '😅 ' + partnerName() + ' كسب' : '🙌 تعادل';
    st.textContent = txt + (res && res.text ? ' — ' + res.text : '');
    st.className = 'status over';
    over.style.display = '';
    var again = U.el('button', 'btn', '🔁 دور تاني');
    again.onclick = function () { invite(CUR.g, true); };
    var home = U.el('button', 'btn ghost', '🏠 الألعاب');
    home.onclick = function () { CUR = null; saveCur(); lobby(); };
    over.appendChild(again);
    over.appendChild(home);
  } else {
    var mine = canAct(gm, s, idx);
    var extra = gm.status ? gm.status(s, idx) : '';
    st.textContent = (mine ? '👉 دورك' : '⏳ دور ' + partnerName()) + (extra ? ' — ' + extra : '');
    st.className = 'status' + (mine ? ' mine' : '');
  }
  var board = U.$('board');
  board.innerHTML = '';
  gm.view(board, s, idx, !res && CUR.res !== 'quit' && canAct(gm, s, idx) ? sendMove : null, {
    names: [CUR.n[CUR.p[0]] || '?', CUR.n[CUR.p[1]] || '?'],
    me: idx
  });
}

function quitGame() {
  if (!CUR) { lobby(); return; }
  if (CUR.over) { CUR = null; saveCur(); lobby(); return; }
  var box = modal();
  box.appendChild(U.el('h2', null, 'تخرج من اللعبة؟'));
  var y = U.el('button', 'btn big', 'أيوه، اخرج');
  y.onclick = function () { NET.send({t: 'q', sid: CUR.sid}); CUR = null; saveCur(); closeModal(); lobby(); };
  var n = U.el('button', 'btn ghost', 'لأ، كمّل');
  n.onclick = closeModal;
  box.appendChild(y);
  box.appendChild(n);
}

// ------------------------------------------------------------------ fun bits
var REACTIONS = ['😂', '👏', '😮', '😡', '❤️', '👍', '🙈'];
function buildReactions() {
  var bar = U.$('reactions');
  for (var i = 0; i < REACTIONS.length; i++) {
    (function (e) {
      var b = U.el('span', null, e);
      b.onclick = function () { NET.send({t: 'e', e: e}); flyEmoji(e, true); };
      bar.appendChild(b);
    })(REACTIONS[i]);
  }
}

function flyEmoji(e, mine) {
  var f = U.el('div', 'fly', e);
  f.style.left = (15 + Math.random() * 60) + '%';
  if (!mine) f.className = 'fly theirs';
  document.body.appendChild(f);
  setTimeout(function () { f.className += ' go'; }, 30);
  setTimeout(function () { if (f.parentNode) f.parentNode.removeChild(f); }, 2600);
}

function celebrate() {
  var e = ['🎉', '⭐', '🏆', '🎊', '✨'];
  for (var i = 0; i < 10; i++) (function (k) { setTimeout(function () { flyEmoji(e[k % e.length], true); }, k * 120); })(i);
  U.vibrate(300);
}

function settings() {
  var box = modal();
  box.appendChild(U.el('h2', null, '⚙️ الإعدادات'));
  box.appendChild(U.el('p', 'rules', 'اسمك: ' + ME.name + '\nكود الأوضة: ' + fmtCode(ROOM)));
  var ch = U.el('button', 'btn', '✏️ غيّر الاسم أو الكود');
  ch.onclick = function () { closeModal(); setupScreen(); };
  box.appendChild(ch);
  if (window.Android && Android.update) {
    var up = U.el('button', 'btn', '🔄 تحديث التطبيق');
    up.onclick = function () { Android.update(); closeModal(); };
    box.appendChild(up);
  }
  var rs = U.el('button', 'btn ghost', '❌ صفّر النتايج');
  rs.onclick = function () { SCORE = {}; U.save('score', SCORE); closeModal(); lobby(); };
  box.appendChild(rs);
  var c = U.el('button', 'btn ghost', 'رجوع');
  c.onclick = closeModal;
  box.appendChild(c);
}

// Android back button: returns true when handled.
window.onBack = function () {
  if (U.$('modal').style.display === 'block') { closeModal(); return true; }
  if (SCREEN === 'game') { quitGame(); return true; }
  if (SCREEN === 'setup' && ME && ME.name && ROOM) { lobby(); return true; }
  return false;
};

window.onload = function () {
  U.$('back').onclick = quitGame;
  U.$('gear').onclick = settings;
  U.$('modal').onclick = function (e) { if (e.target === U.$('modal') && !PENDING) closeModal(); };
  buildReactions();
  boot();
  setInterval(renderPresence, 30000);
  window.onresize = function () { if (SCREEN === 'game') renderGame(); };
};
