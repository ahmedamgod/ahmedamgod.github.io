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

function logErr(t) {
  var e = U.load('errs', []);
  e.push(new Date().toLocaleString() + ' ' + t);
  if (e.length > 20) e.shift();
  U.save('errs', e);
}
window.onerror = function (msg, src, line) { logErr(msg + ' @' + String(src).split('/').pop() + ':' + line); };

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
    try { onMessage(m); } catch (e) { logErr('msg ' + m.t + ': ' + e.message); }
  }
};
// The Android app delivers here.
window.NET_recv = function (id, raw) { NET.recv(id, raw); };
window.NET_status = function (ok) { setOnline(!!ok); };
window.NET_err = function (why) { if (gap('err:' + why, 60000)) logErr('send: ' + why); };

// Automatic replies (presence, sync) are rate-limited: the server only allows so many messages per phone,
// and an echo storm used to use them all up so real moves couldn't be sent.
var GAPS = {};
function gap(key, ms) {
  var now = Date.now();
  if (GAPS[key] && now - GAPS[key] < ms) return false;
  GAPS[key] = now;
  return true;
}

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

// Replaying the whole game on every move froze the old phone in long chess games: keep the last state and
// only apply the new move(s).
var REPLAY_CACHE = {sid: '', n: -1, s: null, sig: ''};
function moveSig(ses, n) { var m = ses.moves[n - 1]; return n ? JSON.stringify(m.m) + m.p : ''; }
function replay(ses) {
  var n = ses.moves.length, c = REPLAY_CACHE, gm = GAMES[ses.g];
  if (c.sid === ses.sid && c.n === n && c.sig === moveSig(ses, n)) return c.s;
  if (c.sid === ses.sid && c.n === n - 1 && c.sig === moveSig(ses, n - 1) && c.s) {
    var last = ses.moves[n - 1], ns1 = gm.apply(c.s, last.m, last.p);
    if (ns1) { REPLAY_CACHE = {sid: ses.sid, n: n, s: ns1, sig: moveSig(ses, n)}; return ns1; }
  }
  var s = gm.init(U.rng(ses.seed));
  for (var i = 0; i < ses.moves.length; i++) {
    var ns = gm.apply(s, ses.moves[i].m, ses.moves[i].p);
    if (!ns) { ses.moves.length = i; break; }
    s = ns;
  }
  REPLAY_CACHE = {sid: ses.sid, n: ses.moves.length, s: s, sig: moveSig(ses, ses.moves.length)};
  return s;
}

function myIdx(ses) { return ses.p[0] === ME.id ? 0 : 1; }

// Three ways to play: 'net' (each on their phone), 'ai' (against the computer), 'local' (two on this phone).
function modeOf(ses) { return (ses && ses.mode) || 'net'; }
function isNet(ses) { return modeOf(ses) === 'net'; }
function cpuIdx(ses) { return ses.p[0] === 'cpu' ? 0 : 1; }
// Whose hands are on the screen now.
function actorIdx(ses, gm, s) {
  if (modeOf(ses) !== 'local') return myIdx(ses);
  if (gm.canAct) { for (var i = 0; i < 2; i++) if (!gm.result(s) && gm.canAct(s, i)) return i; return 0; }
  return gm.turn(s);
}
function sesNames(ses) { return [ses.n[ses.p[0]] || '?', ses.n[ses.p[1]] || '?']; }

function startOffline(g, mode, lv, first) {
  var n = {}, p;
  if (mode === 'ai') {
    p = first ? [ME.id, 'cpu'] : ['cpu', ME.id];
    n[ME.id] = ME.name || 'انت';
    n.cpu = '🤖 الكمبيوتر';
  } else {
    p = first ? ['p1', 'p2'] : ['p2', 'p1'];
    n.p1 = ME.name || 'لاعب 1';
    n.p2 = U.load('p2', 'صاحبي');
  }
  CUR = {sid: U.rid(10), g: g, seed: Math.floor(Math.random() * 2147483647), p: p, n: n, moves: [], over: false,
         ts: Date.now(), mode: mode, lv: lv || 0, first: first};
  saveCur();
  WAITING = null;
  closeModal();
  openGame();
}

function canAct(gm, s, idx) {
  if (gm.result(s)) return false;
  if (gm.canAct) return gm.canAct(s, idx);
  return gm.turn(s) === idx;
}

function invite(g, rematch) {
  if (!ROOM) { toast('عشان تلعب أونلاين لازم كود أوضة: ⚙️ ← غيّر الاسم أو الكود'); return; }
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
  var gm = GAMES[CUR.g], s = replay(CUR), idx = actorIdx(CUR, gm, s);
  if (!canAct(gm, s, idx)) { toast('استنى دورك ⏳'); return; }
  var ns = gm.apply(s, m, idx);
  if (!ns) return;
  var id = ME.id + ':' + CUR.moves.length + ':' + Date.now();
  CUR.moves.push({m: m, p: idx, id: id});
  saveCur();
  if (isNet(CUR)) NET.send({t: 'mv', sid: CUR.sid, n: CUR.moves.length - 1, m: m, p: idx, id: id, gn: gm.name});
  LAST_ACT = Date.now();
  renderGame();
}

var CPU_T = null;
function scheduleCpu() { if (!CPU_T) CPU_T = setTimeout(cpuMove, 700); }
function cpuMove() {
  CPU_T = null;
  if (!CUR || modeOf(CUR) !== 'ai' || CUR.over || SCREEN !== 'game') return;
  var gm = GAMES[CUR.g], s = replay(CUR), ci = cpuIdx(CUR), m = null;
  if (!canAct(gm, s, ci)) return;
  try { m = AI.choose(gm, s, ci, CUR.lv || 2); } catch (e) { logErr('ai ' + CUR.g + ': ' + e.message); }
  if (m === null || m === undefined || !gm.apply(s, m, ci)) { logErr('ai ' + CUR.g + ': no move ' + JSON.stringify(m)); return; }
  CUR.moves.push({m: m, p: ci, id: 'cpu:' + CUR.moves.length});
  saveCur();
  U.vibrate(40);
  renderGame();
}

function onMessage(m) {
  if (m.from !== ME.id && (!PARTNER || PARTNER.id !== m.from || (m.nm && PARTNER.name !== m.nm))) {
    PARTNER = {id: m.from, name: m.nm || (PARTNER && PARTNER.id === m.from ? PARTNER.name : 'صاحبك')};
  }
  PARTNER.seen = Date.now();
  LAST_ACT = Date.now();
  U.save('partner', PARTNER);
  renderPresence();
  var fresh = Date.now() - (m.ts || 0) < 15 * 60 * 1000;

  switch (m.t) {
    case 'hi':
      if (Date.now() - (m.ts || 0) > 600000) break;           // old message from the catch-up: don't answer
      if (gap('yo', 20000)) NET.send({t: 'yo', nm: ME.name});
      if (CUR && !CUR.over && isNet(CUR) && gap('sq', 10000)) NET.send({t: 'sq', sid: CUR.sid, n: CUR.moves.length, nm: ME.name});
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
      for (var k = 0; k < CUR.moves.length; k++) if (m.id && CUR.moves[k].id === m.id) return;   // already have it
      var gm = GAMES[CUR.g], s = replay(CUR);
      // Games where both play at the same time (حجرة ورقة مقص) send moves with the same number: take it anyway.
      var together = !!gm.canAct && m.n < CUR.moves.length;
      if (m.n < CUR.moves.length && !together) return;
      if (m.n > CUR.moves.length) { if (gap('sq', 10000)) NET.send({t: 'sq', sid: CUR.sid, n: CUR.moves.length}); return; }
      if (m.p === myIdx(CUR) || !canAct(gm, s, m.p) || !gm.apply(s, m.m, m.p)) { if (gap('sq', 10000)) NET.send({t: 'sq', sid: CUR.sid, n: CUR.moves.length}); return; }
      CUR.moves.push({m: m.m, p: m.p, id: m.id});
      saveCur();
      U.vibrate(60);
      renderGame();
      break;
    case 'sq':     // they ask: do you have more moves than n?
      if (Date.now() - (m.ts || 0) > 900000) break;           // old question: they've moved on
      if (CUR && CUR.sid === m.sid && CUR.moves.length > m.n) {
        if (!gap('sy', 15000)) break;
        NET.send({t: 'sy', sid: CUR.sid, g: CUR.g, seed: CUR.seed, p: CUR.p, moves: CUR.moves});
      } else if (CUR && CUR.sid === m.sid && CUR.moves.length < m.n) {
        if (gap('sq', 10000)) NET.send({t: 'sq', sid: CUR.sid, n: CUR.moves.length});      // they're ahead: ask them
      }
      break;
    case 'sy':
      if (CUR && CUR.sid === m.sid && m.moves.length > CUR.moves.length) {
        CUR.moves = m.moves;
        toast('🔄 اللعبة اتزامنت');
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
    case 'ch':
      if (!m.tx) return;
      addChat({who: 'them', tx: String(m.tx).slice(0, 500), ts: m.ts || Date.now(), id: m.cid});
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
  if (!ME.name || ROOM === null && !U.load('offline', false)) { setupScreen(); return; }
  if (window.Android && Android.version) U.$('ver').textContent = 'نسخة ' + Android.version();
  if (ROOM) {
    NET.start();
    NET.send({t: 'hi', nm: ME.name});
  }
  if (CUR && !CUR.over && GAMES[CUR.g]) openGame(); else lobby();
}

function setupScreen() {
  show('setup');
  var box = U.$('setup');
  box.innerHTML = '';
  box.appendChild(U.el('div', 'logo', '🎮'));
  box.appendChild(U.el('h1', null, 'لعبنا'));
  box.appendChild(U.el('p', 'sub', 'ألعاب لاتنين: أونلاين كل واحد من تليفونه، أو مع الكمبيوتر، أو اتنين على نفس التليفون.'));

  box.appendChild(U.el('label', null, 'اسمك:'));
  var name = U.el('input');
  name.value = ME.name || '';
  name.placeholder = 'مثلاً: أحمد';
  name.maxLength = 20;
  box.appendChild(name);

  box.appendChild(U.el('label', null, 'كود الأوضة (نفس الكود على التليفونين) — سيبه فاضي لو هتلعب من غير نت:'));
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
    if (c.length && c.length !== 8) { toast('الكود لازم يبقى 8 حروف/أرقام. لو مش معاك، دوس «اعمل كود جديد»'); return; }
    if (!c) c = null;
    U.save('offline', !c);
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
  if (!ROOM) { p.textContent = '📴 من غير نت: العب مع الكمبيوتر 🤖 أو مع حد جنبك 👥 (عشان أونلاين حط كود من ⚙️)'; return; }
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
      if (sc && ROOM) c.appendChild(U.el('div', 'score', 'انت ' + sc[0] + ' — ' + sc[1] + ' ' + partnerName()));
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
  var b = U.el('button', 'btn big', '📨 ادعي ' + partnerName() + ' (أونلاين)');
  b.onclick = function () { invite(g, false); };
  if (!ROOM) b.style.opacity = '.55';
  box.appendChild(b);
  var ai = U.el('button', 'btn', '🤖 العب مع الكمبيوتر');
  ai.style.background = '#1e88e5';
  ai.style.boxShadow = '0 4px 0 #0d47a1';
  ai.onclick = function () { chooseLevel(g); };
  box.appendChild(ai);
  var lo = U.el('button', 'btn', '👥 اتنين على نفس التليفون');
  lo.style.background = '#fb8c00';
  lo.style.boxShadow = '0 4px 0 #b35c00';
  lo.onclick = function () { localNames(g); };
  box.appendChild(lo);
  if (window.AhmedAbout) box.appendChild(AhmedAbout.card('لعبنا', { dark: true })); // shared «عن المطوّر» card
  var c = U.el('button', 'btn ghost', 'رجوع');
  c.onclick = closeModal;
  box.appendChild(c);
}

function chooseLevel(g) {
  var box = modal(), gm = GAMES[g];
  box.appendChild(U.el('div', 'mIcon', '🤖'));
  box.appendChild(U.el('h2', null, gm.name + ' مع الكمبيوتر'));
  box.appendChild(U.el('p', 'rules', 'اختار المستوى:'));
  var L = [['😊 سهل', 1, '#43a047'], ['😐 متوسط', 2, '#fb8c00'], ['😈 صعب', 3, '#e53935']];
  for (var i = 0; i < 3; i++) {
    (function (l) {
      var b = U.el('button', 'btn', l[0]);
      b.style.background = l[2];
      b.style.boxShadow = 'none';
      var sc = SCORE['cpu' + l[1] + ':' + g];
      if (sc) b.textContent += '   (انت ' + sc[0] + ' — ' + sc[1] + ')';
      b.onclick = function () { U.save('lv', l[1]); startOffline(g, 'ai', l[1], true); };
      box.appendChild(b);
    })(L[i]);
  }
  var c = U.el('button', 'btn ghost', 'رجوع');
  c.onclick = function () { gameInfo(g); };
  box.appendChild(c);
}

function localNames(g) {
  var box = modal();
  box.appendChild(U.el('div', 'mIcon', '👥'));
  box.appendChild(U.el('h2', null, 'اتنين على نفس التليفون'));
  box.appendChild(U.el('p', 'rules', 'كل واحد يلعب في دوره وتدّوا التليفون لبعض.\nاسم اللاعب التاني:'));
  var inp = U.el('input');
  inp.value = U.load('p2', 'صاحبي');
  inp.maxLength = 20;
  box.appendChild(inp);
  var go = U.el('button', 'btn big', 'يلا ▶');
  go.onclick = function () {
    var v = inp.value.replace(/^\s+|\s+$/g, '') || 'صاحبي';
    U.save('p2', v);
    startOffline(g, 'local', 0, true);
  };
  box.appendChild(go);
  var c = U.el('button', 'btn ghost', 'رجوع');
  c.onclick = function () { gameInfo(g); };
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
  var net = isNet(CUR);
  U.$('syncBtn').style.display = net ? '' : 'none';
  U.$('reactions').style.display = net ? '' : 'none';
  renderGame();
  if (net) syncNow(false);
  renderChatBadge();
}

// Ask the other phone for moves we might have missed (lost message, app was closed, no internet...).
var LAST_ACT = Date.now(), SYNC_TRIES = 0;
function syncNow(manual) {
  if (!CUR || !isNet(CUR)) return;
  NET.send({t: 'sq', sid: CUR.sid, n: CUR.moves.length, nm: ME.name});
  if (manual) { toast('🔄 بيتأكد من آخر حركة...'); if (window.Android && Android.reconnect) Android.reconnect(); }
}
setInterval(function () {
  if (SCREEN !== 'game' || !CUR || CUR.over || !isNet(CUR)) { SYNC_TRIES = 0; return; }
  var gm = GAMES[CUR.g], s = replay(CUR);
  if (canAct(gm, s, myIdx(CUR))) { SYNC_TRIES = 0; return; }
  // Waiting for them for a while with no news: check once a minute (at most 10 times, to save messages).
  if (Date.now() - LAST_ACT > 60000 && SYNC_TRIES < 10) { SYNC_TRIES++; LAST_ACT = Date.now(); syncNow(false); }
}, 15000);

function renderGame() {
  try { renderGame0(); } catch (e) {
    logErr('render ' + (CUR && CUR.g) + ': ' + e.message);
    U.$('gStatus').textContent = '⚠️ حصلت مشكلة — دوس 🔄 فوق';
  }
}

function renderGame0() {
  if (SCREEN !== 'game' || !CUR) return;
  var gm = GAMES[CUR.g], s = replay(CUR), mode = modeOf(CUR), idx = actorIdx(CUR, gm, s), names = sesNames(CUR);
  var res = gm.result(s);
  if (gm.observe) gm.observe(s, CUR.sid);
  U.$('gTitle').textContent = gm.icon + ' ' + gm.name + (mode === 'ai' ? ' 🤖' : mode === 'local' ? ' 👥' : '');
  var st = U.$('gStatus'), over = U.$('gOver');
  over.innerHTML = '';
  over.style.display = 'none';
  var other = mode === 'ai' ? '🤖 الكمبيوتر' : partnerName();

  if (res || CUR.res === 'quit') {
    if (!CUR.over || !CUR.counted) {
      CUR.over = true;
      if (res && !CUR.counted) {
        var key = mode === 'ai' ? 'cpu' + (CUR.lv || 2) + ':' + CUR.g : CUR.g;
        if (mode !== 'local') {
          var sc = SCORE[key] || [0, 0, 0];
          if (res.winner === idx) sc[0]++; else if (res.winner === 1 - idx) sc[1]++; else sc[2]++;
          SCORE[key] = sc;
          U.save('score', SCORE);
        }
        CUR.counted = true;
        if (res.winner === idx || (mode === 'local' && res.winner >= 0)) celebrate();
      }
      saveCur();
    }
    var txt;
    if (CUR.res === 'quit' && !res) txt = '🚪 اللعبة اتقفلت';
    else if (res.winner === -1) txt = '🙌 تعادل';
    else if (mode === 'local') txt = '🏆 ' + names[res.winner] + ' كسب!';
    else txt = res.winner === idx ? '🏆 انت كسبت!' : '😅 ' + other + ' كسب';
    st.textContent = txt + (res && res.text ? ' — ' + res.text : '');
    st.className = 'status over';
    over.style.display = '';
    var again = U.el('button', 'btn', '🔁 دور تاني');
    again.onclick = function () {
      if (mode === 'net') invite(CUR.g, true); else startOffline(CUR.g, mode, CUR.lv, !CUR.first);
    };
    var home = U.el('button', 'btn ghost', '🏠 الألعاب');
    home.onclick = function () { CUR = null; saveCur(); lobby(); };
    over.appendChild(again);
    over.appendChild(home);
  } else {
    var mine = canAct(gm, s, idx);
    var extra = gm.status ? gm.status(s, idx) : '';
    if (mode === 'local') st.textContent = '👉 دور ' + names[idx] + (extra ? ' — ' + extra : '');
    else if (mode === 'ai' && !mine) st.textContent = '🤖 الكمبيوتر بيفكر...';
    else st.textContent = (mine ? '👉 دورك' : '⏳ دور ' + other) + (extra ? ' — ' + extra : '');
    st.className = 'status' + (mine ? ' mine' : '');
  }
  var board = U.$('board');
  board.innerHTML = '';
  // Two on one phone + a game with secrets (hands, hidden picks): hide the screen while the phone changes hands.
  if (mode === 'local' && gm.secret && !res && CUR.shownFor !== idx) {
    var cv = U.el('div', 'cover');
    cv.appendChild(U.el('div', 'mIcon', '📱'));
    cv.appendChild(U.el('h2', null, 'ادّي التليفون لـ ' + names[idx]));
    cv.appendChild(U.el('p', null, 'من غير ما ' + names[1 - idx] + ' يبص 🙈'));
    var ok = U.el('button', 'btn big', 'أنا ' + names[idx] + ' — وريني');
    ok.onclick = function () { CUR.shownFor = idx; renderGame(); };
    cv.appendChild(ok);
    board.appendChild(cv);
    return;
  }
  var canMove = !res && CUR.res !== 'quit' && canAct(gm, s, idx) && !(mode === 'ai' && idx === cpuIdx(CUR));
  gm.view(board, s, idx, canMove ? sendMove : null, {
    names: names,
    me: idx,
    you: mode === 'local' ? names[idx] : 'انت',
    mode: mode
  });
  if (mode === 'ai' && !res && canAct(gm, s, cpuIdx(CUR))) scheduleCpu();
}

function quitGame() {
  if (!CUR) { lobby(); return; }
  if (CUR.over || !isNet(CUR) && !CUR.moves.length) { CUR = null; saveCur(); lobby(); return; }
  var box = modal();
  box.appendChild(U.el('h2', null, 'تخرج من اللعبة؟'));
  var y = U.el('button', 'btn big', 'أيوه، اخرج');
  y.onclick = function () { if (isNet(CUR)) NET.send({t: 'q', sid: CUR.sid}); CUR = null; saveCur(); closeModal(); lobby(); };
  var n = U.el('button', 'btn ghost', 'لأ، كمّل');
  n.onclick = closeModal;
  box.appendChild(y);
  box.appendChild(n);
}

// ------------------------------------------------------------------ chat (works in the lobby and during a game)
var CHAT = U.load('chat', []), UNREAD = U.load('unread', 0), CHAT_OPEN = false;
var QUICK = ['👋 أهلاً', 'دورك 😄', 'استنى ثانية', 'حلوة دي! 👏', 'هكسبك 😎', 'يلا دور تاني؟', 'لازم أمشي ❤️'];

function addChat(c) {
  for (var i = CHAT.length - 1; i >= 0 && i >= CHAT.length - 30; i--) if (c.id && CHAT[i].id === c.id) return;
  CHAT.push(c);
  if (CHAT.length > 100) CHAT.shift();
  U.save('chat', CHAT);
  if (c.who === 'them') {
    if (CHAT_OPEN) renderChatList();
    else {
      UNREAD++;
      U.save('unread', UNREAD);
      renderChatBadge();
      popChat(c.tx);
      U.vibrate(150);
    }
  } else if (CHAT_OPEN) renderChatList();
}

function sendChat(tx) {
  tx = String(tx).replace(/^\s+|\s+$/g, '');
  if (!tx) return;
  var cid = U.rid(8);
  NET.send({t: 'ch', tx: tx.slice(0, 500), cid: cid, nm: ME.name});
  addChat({who: 'me', tx: tx.slice(0, 500), ts: Date.now(), id: cid});
}

function renderChatBadge() {
  var bs = document.querySelectorAll('.badge');
  for (var i = 0; i < bs.length; i++) { bs[i].textContent = UNREAD || ''; bs[i].style.display = UNREAD ? '' : 'none'; }
}

function popChat(tx) {
  var p = U.$('chatPop');
  p.textContent = '💬 ' + partnerName() + ': ' + tx;
  p.className = 'show';
  p.onclick = openChat;
  clearTimeout(popChat.timer);
  popChat.timer = setTimeout(function () { p.className = ''; }, 5000);
}

function openChat() {
  CHAT_OPEN = true;
  UNREAD = 0;
  U.save('unread', 0);
  renderChatBadge();
  U.$('chatPop').className = '';
  var c = U.$('chat');
  c.style.display = 'block';
  c.innerHTML = '';
  var head = U.el('div', 'chatHead');
  head.appendChild(U.el('span', null, '💬 ' + partnerName()));
  var x = U.el('span', 'icbtn', '✖');
  x.onclick = closeChat;
  head.appendChild(x);
  c.appendChild(head);
  var list = U.el('div', 'chatList');
  list.id = 'chatList';
  c.appendChild(list);
  var q = U.el('div', 'chatQuick');
  for (var i = 0; i < QUICK.length; i++) {
    (function (t) { var b = U.el('span', null, t); b.onclick = function () { sendChat(t); }; q.appendChild(b); })(QUICK[i]);
  }
  c.appendChild(q);
  var row = U.el('div', 'chatRow');
  var inp = U.el('input');
  inp.placeholder = 'اكتب رسالة...';
  inp.maxLength = 500;
  var send = U.el('button', 'btn', 'إرسال');
  send.onclick = function () { sendChat(inp.value); inp.value = ''; };
  inp.onkeydown = function (e) { if (e.keyCode === 13) { sendChat(inp.value); inp.value = ''; } };
  row.appendChild(inp);
  row.appendChild(send);
  c.appendChild(row);
  renderChatList();
}

function closeChat() { CHAT_OPEN = false; U.$('chat').style.display = 'none'; }

function renderChatList() {
  var l = U.$('chatList');
  if (!l) return;
  l.innerHTML = '';
  if (!CHAT.length) l.appendChild(U.el('div', 'chatEmpty', 'لسه مفيش رسايل. قول أهلاً 👋'));
  for (var i = Math.max(0, CHAT.length - 60); i < CHAT.length; i++) {
    var c = CHAT[i], b = U.el('div', 'msg ' + c.who);
    b.appendChild(U.el('div', null, c.tx));
    var d = new Date(c.ts), hh = d.getHours() % 12 || 12, mm = d.getMinutes();
    b.appendChild(U.el('div', 'msgT', hh + ':' + (mm < 10 ? '0' : '') + mm));
    l.appendChild(b);
  }
  l.scrollTop = l.scrollHeight;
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
  box.appendChild(U.el('p', 'rules', 'اسمك: ' + ME.name + '\nكود الأوضة: ' + (ROOM ? fmtCode(ROOM) : 'مفيش (من غير نت)')));
  var ch = U.el('button', 'btn', '✏️ غيّر الاسم أو الكود');
  ch.onclick = function () { closeModal(); setupScreen(); };
  box.appendChild(ch);
  if (window.Android && Android.update) {
    var up = U.el('button', 'btn', '🔄 تحديث التطبيق');
    up.onclick = function () { Android.update(); closeModal(); };
    box.appendChild(up);
  }
  var errs = U.load('errs', []);
  if (errs.length) {
    var el = U.el('button', 'btn ghost', '📋 سجل المشاكل (' + errs.length + ')');
    el.onclick = function () {
      var b2 = modal();
      b2.appendChild(U.el('h2', null, '📋 سجل المشاكل'));
      var pre = U.el('p', 'rules', errs.join('\n'));
      pre.style.cssText = 'font-size:12px;direction:ltr;text-align:left;word-break:break-all';
      b2.appendChild(pre);
      var cl = U.el('button', 'btn ghost', 'امسح السجل');
      cl.onclick = function () { U.save('errs', []); closeModal(); };
      b2.appendChild(cl);
    };
    box.appendChild(el);
  }
  var rs = U.el('button', 'btn ghost', '❌ صفّر النتايج');
  rs.onclick = function () { SCORE = {}; U.save('score', SCORE); closeModal(); lobby(); };
  box.appendChild(rs);
  if (window.AhmedAbout) box.appendChild(AhmedAbout.card('لعبنا', { dark: true })); // shared «عن المطوّر» card
  var c = U.el('button', 'btn ghost', 'رجوع');
  c.onclick = closeModal;
  box.appendChild(c);
}

// Android back button: returns true when handled.
window.onBack = function () {
  if (CHAT_OPEN) { closeChat(); return true; }
  if (U.$('modal').style.display === 'block') { closeModal(); return true; }
  if (SCREEN === 'game') { quitGame(); return true; }
  if (SCREEN === 'setup' && ME && ME.name && ROOM) { lobby(); return true; }
  return false;
};

window.onload = function () {
  U.$('back').onclick = quitGame;
  U.$('gear').onclick = settings;
  U.$('chatBtn1').onclick = openChat;
  U.$('chatBtn2').onclick = openChat;
  U.$('syncBtn').onclick = function () { syncNow(true); renderGame(); };
  renderChatBadge();
  U.$('modal').onclick = function (e) { if (e.target === U.$('modal') && !PENDING) closeModal(); };
  buildReactions();
  AI.attach();
  boot();
  setInterval(renderPresence, 30000);
  window.onresize = function () { if (SCREEN === 'game') renderGame(); };
};
