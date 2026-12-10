/* English Quest — game logic. Content lives in data.js (UNITS, RANKS). */
(() => {
'use strict';
const $app = document.getElementById('app');
const KEY = 'englishquest_v1';
const S = Object.assign({ xp: 0, m: {}, best: {}, streak: { last: '', n: 0 }, sound: true, seen: 0 }, (() => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } })());
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };

/* ---------- helpers ---------- */
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = (a, n) => shuffle(a).slice(0, n);
const P = e => e && e.startsWith('<svg') ? `<span class="svgpic">${e}</span>` : e;
const W = r => ({ w: r[0], ar: r[1], ex: r[2], e: r[3], l: r[4] });
const unitBy = id => UNITS.find(u => u.id == id);
const allWords = () => UNITS.flatMap(u => u.words.map(r => Object.assign(W(r), { u: u.id })));
const today = () => new Date().toISOString().slice(0, 10);
const mk = w => S.m[w] || 0;
function master(w, d) { S.m[w] = Math.max(0, Math.min(3, mk(w) + d)); }
function unitPct(u) { const t = u.words.reduce((s, r) => s + mk(r[0]), 0); return Math.round(100 * t / (u.words.length * 3)); }
function rank() { let r = RANKS[0], nx = null; for (let i = 0; i < RANKS.length; i++) if (S.xp >= RANKS[i][0]) { r = RANKS[i]; nx = RANKS[i + 1] || null; } return { r, nx }; }
function toast(t) { const el = document.getElementById('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 1800); }
function addXP(n) {
  const before = rank().r; S.xp += n; save();
  const after = rank().r;
  if (after !== before) { setTimeout(() => { toast(`🎉 رتبة جديدة: ${after[2]} ${after[1]}`); confetti(); sfx('win'); }, 600); }
}
function touchStreak() {
  const t = today(); if (S.streak.last === t) return;
  const y = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
  S.streak.n = S.streak.last === y ? S.streak.n + 1 : 1; S.streak.last = t; save();
}
function mark(ex, w) {
  const base = w.split(/[ /]/)[0].replace(/[()]/g, '').slice(0, Math.max(4, w.length - 3));
  const re = new RegExp('(' + base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "[\\w'-]*)", 'i');
  return esc(ex).replace(re, '<mark>$1</mark>');
}

/* ---------- sound + speech ---------- */
let AC;
function sfx(type) {
  if (!S.sound) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const notes = { ok: [[660, 0], [990, .09]], bad: [[200, 0], [150, .12]], flip: [[520, 0]], win: [[523, 0], [659, .1], [784, .2], [1046, .3]], tick: [[880, 0]] }[type];
    notes.forEach(([f, t]) => {
      const o = AC.createOscillator(), g = AC.createGain(), at = AC.currentTime + t;
      o.type = type === 'bad' ? 'sawtooth' : 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(type === 'bad' ? .08 : .18, at + .02); g.gain.exponentialRampToValueAtTime(.0001, at + (type === 'tick' ? .06 : .22));
      o.connect(g).connect(AC.destination); o.start(at); o.stop(at + .3);
    });
  } catch (e) {}
}
let voice;
function loadVoice() { const v = speechSynthesis.getVoices(); voice = v.find(x => /en[-_]US/i.test(x.lang) && /google|samantha|female/i.test(x.name)) || v.find(x => /en[-_](US|GB)/i.test(x.lang)) || v.find(x => /^en/i.test(x.lang)); }
if ('speechSynthesis' in window) { loadVoice(); speechSynthesis.onvoiceschanged = loadVoice; }
const APP = /EnglishQuestApp/.test(navigator.userAgent) && window.Android ? window.Android : null;
const ANDROID_WEB = !APP && /Android/i.test(navigator.userAgent);
const SITE = 'https://ahmedamgod.github.io/english/';
const APK = 'https://github.com/ahmedamgod/ahmedamgod.github.io/releases/download/english-latest/EnglishQuest.apk';
let ttsWarned = false;
function say(t, rate = .9) {
  if (APP) {
    let ok = false; try { ok = APP.speak(t, rate); } catch (e) {}
    if (!ok && !ttsWarned) { ttsWarned = true; toast('🔇 النطق محتاج محرك الكلام: Settings ← Text-to-speech ← English'); setTimeout(() => { try { if (APP.ttsState() !== 'ok') APP.ttsSettings(); } catch (e) {} }, 1500); }
    return;
  }
  if (!('speechSynthesis' in window)) return toast('النطق مش متاح على الجهاز ده');
  speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'en-US'; if (voice) u.voice = voice; u.rate = rate; speechSynthesis.speak(u);
}

/* ---------- spoken feedback: Correct / Wrong ---------- */
const GOOD = ['Correct!', 'Great job!', 'Excellent!', 'Well done!', 'Perfect!', 'Yes! Correct!'];
function judge(ok, answer, wait) {
  const st = document.createElement('div'); st.className = 'stamp ' + (ok ? 'ok' : 'bad'); st.textContent = ok ? '✅ صح' : '❌ غلط';
  document.body.appendChild(st); setTimeout(() => st.remove(), 900);
  if (!S.sound) return;
  const t = ok ? GOOD[Math.random() * GOOD.length | 0] : 'Wrong!' + (answer ? ' The answer is: ' + answer + '.' : '');
  later(() => say(t, 1), wait || 0);
}

/* ---------- confetti ---------- */
const cv = document.getElementById('fx'), cx = cv.getContext('2d'); let parts = [], raf;
function confetti() {
  cv.width = innerWidth; cv.height = innerHeight;
  const cols = ['#4f46e5', '#f59e0b', '#16a34a', '#e11d48', '#06b6d4', '#a855f7'];
  for (let i = 0; i < 140; i++) parts.push({ x: innerWidth / 2, y: innerHeight / 3, vx: (Math.random() - .5) * 16, vy: Math.random() * -14 - 4, s: 5 + Math.random() * 6, c: cols[i % 6], r: Math.random() * 6, life: 120 });
  cancelAnimationFrame(raf); (function loop() {
    cx.clearRect(0, 0, cv.width, cv.height);
    parts.forEach(p => { p.x += p.vx; p.y += p.vy; p.vy += .45; p.vx *= .99; p.r += .2; p.life--; cx.save(); cx.translate(p.x, p.y); cx.rotate(p.r); cx.fillStyle = p.c; cx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); cx.restore(); });
    parts = parts.filter(p => p.life > 0 && p.y < cv.height + 20);
    if (parts.length) raf = requestAnimationFrame(loop); else cx.clearRect(0, 0, cv.width, cv.height);
  })();
}

/* ---------- routing ---------- */
let lessonFilter = 0, cleanup = null, inApp = false, gen = 0;
/* setTimeout that is dropped if the screen changed meanwhile (no stale draws over a new page) */
function later(fn, ms) { const g = gen; return setTimeout(() => { if (g === gen) fn(); }, ms); }
function go(h) { location.hash = h; }
function route() {
  gen++;
  if (cleanup) { cleanup(); cleanup = null; }
  if (APP) { try { APP.hush(); } catch (e) {} } else if ('speechSynthesis' in window) speechSynthesis.cancel();
  const p = location.hash.replace(/^#\/?/, '').split('/');
  window.scrollTo(0, 0); document.querySelectorAll('.stamp').forEach(x => x.remove());
  if (p[0] === 'u' && unitBy(p[1])) {
    const u = unitBy(p[1]); document.documentElement.style.setProperty('--uc', u.color);
    const m = p[2];
    if (!m) return unitScreen(u);
    const fn = { flash: flashMode, pic: picQuiz, mean: meanQuiz, spell: spellMode, memory: memoryMode, speed: speedMode, gcards: grammarCards, gq: grammarQuiz, forms: formsQuiz, list: wordList }[m];
    return fn ? fn(u) : unitScreen(u);
  }
  document.documentElement.style.setProperty('--uc', '#4f46e5');
  if (p[0] === 'boss') return bossMode();
  home();
}
addEventListener('hashchange', () => { inApp = true; route(); });
window.appBack = () => { if (!location.hash || location.hash === '#') return false; if (inApp) history.back(); else location.hash = ''; return true; };
window.__back = t => { if (inApp) history.back(); else location.hash = t; };
const top = (title, back, extra = '') => `<div class="top">${back ? `<button class="back" onclick="__back('${back}')">➜</button>` : ''}<h1>${title}</h1>${extra}</div>`;

/* ---------- home ---------- */
function home() {
  const { r, nx } = rank();
  const pct = nx ? Math.round(100 * (S.xp - r[0]) / (nx[0] - r[0])) : 100;
  const words = allWords(); const wod = words[Math.floor(Date.now() / 864e5) % words.length];
  const learned = words.filter(w => mk(w.w) >= 3).length;
  $app.innerHTML = `
  ${top('English Quest 🚀', '', `<button class="pill" id="snd">${S.sound ? '🔊' : '🔇'}</button>`)}
  <div class="hero">
    <div class="hi">أهلًا يا بطل 👋 · إنجليزي أولى ثانوي · الترم الأول</div>
    <div class="rank">${r[2]} ${r[1]}</div>
    <div class="bar"><i style="width:${pct}%"></i></div>
    <div class="stats"><span>⚡ ${S.xp} XP</span><span>🔥 ${S.streak.n || 0} يوم</span><span>🧠 ${learned}/${words.length} كلمة</span>${nx ? `<span>الرتبة الجاية: ${nx[2]} بعد ${nx[0] - S.xp} XP</span>` : ''}</div>
  </div>
  <div id="upd"></div>
  <div class="wod" id="wod"><div class="em">${P(wod.e)}</div><div style="flex:1"><p>كلمة النهارده 🔊</p><b class="en">${esc(wod.w)}</b><p>${esc(wod.ar)}</p></div></div>
  <div class="sec">🗺️ الوحدات <small>اختار وحدة وابدأ</small></div>
  <div class="units">
    ${UNITS.map(u => { const pc = unitPct(u); return `
    <button class="unit" onclick="location.hash='u/${u.id}'">
      <div class="ic" style="background:${u.color}">${u.icon}</div>
      <div class="t"><small>Unit ${u.id}</small><b class="en" style="text-align:right">${esc(u.title)}</b><span>${u.ar} · ${u.words.length} كلمة</span>
      <div class="prog"><i style="width:${pc}%;background:${u.color}"></i></div></div>
      <div class="pc" style="color:${u.color}">${pc}%</div>
    </button>`; }).join('')}
    <button class="unit boss" onclick="location.hash='boss'">
      <div class="ic" style="background:#f59e0b">👑</div>
      <div class="t"><small>Final Boss</small><b>امتحان الترم كله</b><span>20 سؤال من الـ 6 وحدات · 5 قلوب</span></div>
      <div class="pc">${'⭐'.repeat(S.best['boss'] || 0) || '🔒'}</div>
    </button>
  </div>
  <div class="foot">التقدم بيتحفظ على الموبايل ده · English Quest</div>`;
  document.getElementById('wod').onclick = () => say(wod.w);
  document.getElementById('snd').onclick = () => { S.sound = !S.sound; save(); home(); };
  checkApp();
}

/* ---------- app: install card (Android browser) / update card (inside the app) ---------- */
let remoteVer = null;
function checkApp() {
  const box = document.getElementById('upd'); if (!box) return;
  const open = () => { if (APP) APP.openUrl(APK); else location.href = APK; };
  const card = (e, t, d, b) => { box.innerHTML = `<button class="wod" style="width:100%;text-align:start;margin-top:14px;border:3px solid var(--pri)"><div class="em">${e}</div><div style="flex:1"><b style="font-size:17px">${t}</b><p>${d}</p></div><span class="pill" style="background:var(--pri);color:#fff">${b}</span></button>`; box.firstChild.onclick = open; };
  if (ANDROID_WEB) return card('📲', 'نزّل التطبيق على موبايلك', 'English Quest كتطبيق أندرويد، بيشتغل من غير نت', 'تحميل');
  if (!APP) return;
  const show = v => { let mine = 0; try { mine = APP.versionCode(); } catch (e) {} if (v && v.versionCode > mine) card('🆕', `تحديث جديد ${esc(v.versionName || '')}`, esc((v.notes || [])[0] || 'نزّل النسخة الجديدة وثبّتها فوق القديمة'), 'تحديث'); };
  if (remoteVer) return show(remoteVer);
  fetch(SITE + 'version.json?t=' + Date.now(), { cache: 'no-store' }).then(r => r.json()).then(v => { remoteVer = v; show(v); }).catch(() => {});
}

/* ---------- unit ---------- */
const MODES = [
  ['flash', '🃏', 'فلاش كارد', 'صورة وكلمة · اقلب واحفظ', true],
  ['pic', '🖼️', 'الصورة دي إيه؟', 'شوف الصورة واختار الكلمة', true],
  ['mean', '🎯', 'المعنى', 'إنجليزي ↔ عربي', true],
  ['spell', '🧩', 'رتّب الحروف', 'اكتب الكلمة صح', true],
  ['memory', '🧠', 'لعبة الذاكرة', 'وصّل الصورة بالمعنى', true],
  ['speed', '⏱️', 'تحدي السرعة', '60 ثانية · صح ولا غلط', true],
  ['gcards', '🗂️', 'كروت القواعد', 'القواعد في كروت ملونة', false],
  ['gq', '⚔️', 'تحدي القواعد', 'أسئلة بنظام الامتحان', false],
  ['forms', '🔁', 'الاشتقاقات', 'noun · verb · adj · adv', false],
];
function lessonsOf(u) { return [...new Set(u.words.map(r => r[4]))]; }
function unitWords(u) { const ws = u.words.map(W); return lessonFilter ? ws.filter(w => w.l === lessonFilter) : ws; }
function unitScreen(u) {
  const pc = unitPct(u); const ls = lessonsOf(u);
  if (lessonFilter && !ls.includes(lessonFilter)) lessonFilter = 0;
  $app.innerHTML = `${top(`Unit ${u.id}`, '#')}
  <div class="uhead"><div class="big">${u.icon}</div><small>Unit ${u.id}</small><b class="en" style="text-align:right">${esc(u.title)}</b><div>${u.ar} · ${pc}% متقن</div><div class="prog" style="margin-top:8px"><i style="width:${pc}%"></i></div></div>
  <div class="sec">📚 الكلمات <small>اختار درس أو الكل</small></div>
  <div class="lessons">${[0, ...ls].map(l => `<button data-l="${l}" class="${l === lessonFilter ? 'on' : ''}">${l ? 'Lesson ' + l : 'كل الكلمات'}</button>`).join('')}</div>
  <div class="modes">${MODES.slice(0, 6).map(modeBtn(u)).join('')}
    <button class="mode wide" onclick="location.hash='u/${u.id}/list'"><span class="e">📖</span><div><b>قاموس الوحدة</b><span>كل الكلمات بالصور والأمثلة والنطق</span></div></button>
  </div>
  <div class="sec">✏️ القواعد <small class="en">${esc(u.grammarTitle)}</small></div>
  <div class="modes">${MODES.slice(6).map(modeBtn(u)).join('')}</div>`;
  $app.querySelectorAll('.lessons button').forEach(b => b.onclick = () => { lessonFilter = +b.dataset.l; unitScreen(u); });
}
const modeBtn = u => ([k, e, t, d, byLesson]) => {
  const st = S.best[`${u.id}-${k}`]; const wide = k === 'forms';
  return `<button class="mode${wide ? ' wide' : ''}" onclick="location.hash='u/${u.id}/${k}'"><span class="e">${e}</span>${st ? `<span class="st">${'⭐'.repeat(st)}</span>` : ''}<div><b>${t}</b><span>${d}</span></div></button>`;
};

/* ---------- results ---------- */
function results(u, key, correct, total, xp, review, again) {
  const ratio = total ? correct / total : 0;
  const stars = ratio >= .9 ? 3 : ratio >= .7 ? 2 : ratio >= .5 ? 1 : 0;
  if (stars > (S.best[key] || 0)) S.best[key] = stars;
  touchStreak(); addXP(xp + stars * 10);
  const msg = ['حاول تاني، إنت قدها 💪', 'كويس! كمّل 👍', 'جامد جدًا! 🔥', 'أسطوري! 🏆'][stars];
  $app.innerHTML = `${top('النتيجة', u ? `#u/${u.id}` : '#')}
  <div class="res">
    <div class="stars">${[0, 1, 2].map(i => `<span style="animation-delay:${i * .18}s">${i < stars ? '⭐' : '☆'}</span>`).join('')}</div>
    <h2>${msg}</h2>
    <div>${correct} من ${total} صح</div>
    <div class="xp">+${xp + stars * 10} XP ⚡</div>
    ${review.length ? `<div class="review"><b>راجع دول 👇</b>${review.slice(0, 12).map(r => `<div><span class="e">${P(r.e || '✏️')}</span><span style="flex:1"><b class="en">${esc(r.a)}</b><br><small>${esc(r.b || '')}</small></span></div>`).join('')}</div>` : ''}
    <div class="rbtns"><button class="btn full" id="again">🔁 العب تاني</button><button class="btn ghost full" id="bk">${u ? 'رجوع للوحدة' : 'الرئيسية'}</button></div>
  </div>`;
  if (stars === 3) { confetti(); sfx('win'); } else if (stars) sfx('ok');
  document.getElementById('again').onclick = again;
  document.getElementById('bk').onclick = () => __back(u ? `#u/${u.id}` : '#');
}

/* ---------- flashcards ---------- */
function flashMode(u) {
  let deck = shuffle(unitWords(u)), i = 0, known = 0, again = [], flipped = false;
  const total = deck.length;
  function draw() {
    if (i >= deck.length) {
      if (again.length) { deck = deck.concat(again.map(x => Object.assign({}, x, { retry: 1 }))); again = []; toast('🔁 نراجع اللي لسه مش حافظها'); }
      else return results(u, `${u.id}-flash`, known, total, known * 2, [], () => flashMode(u));
    }
    const w = deck[i]; flipped = false;
    $app.innerHTML = `${top('🃏 فلاش كارد', `#u/${u.id}`, `<span class="pill">${Math.min(i + 1, deck.length)}/${deck.length}</span>`)}
    <div class="deckinfo"><span>اضغط على الكارت عشان تقلبه</span><span>✅ ${known} حافظها</span></div>
    <div class="stage"><div class="fc popin" id="fc">
      <div class="face front"><button class="say" data-s="1">🔊</button><span class="lsn">L${w.l}${w.retry ? ' · مراجعة' : ''}</span><div class="pic">${P(w.e)}</div><div class="w en">${esc(w.w)}</div><div class="hint">اقلب وشوف المعنى 👆</div></div>
      <div class="face rear"><button class="say" data-s="2">🔊</button><div style="font-size:54px">${P(w.e)}</div><div class="w en" style="font-size:26px;margin-top:4px">${esc(w.w)}</div><div class="ar">${esc(w.ar)}</div><div class="ex en">${mark(w.ex, w.w)}</div></div>
    </div></div>
    <div class="fcbtns"><button class="btn yes" id="yes">✅ حافظها</button><button class="btn no" id="no">🤔 لسه</button></div>
    <div class="deckinfo" style="justify-content:center;margin-top:10px">اسحب الكارت 👉 يمين = حافظها ✅ · 👈 شمال = لسه 🤔</div>`;
    const fc = document.getElementById('fc');
    $app.querySelectorAll('.say').forEach(b => b.onclick = e => { e.stopPropagation(); b.dataset.s === '1' ? say(w.w) : say(w.ex); });
    let sx = null, dx = 0;
    fc.onpointerdown = e => { sx = e.clientX; dx = 0; };
    fc.onpointermove = e => { if (sx === null) return; dx = e.clientX - sx; if (Math.abs(dx) > 8) { fc.style.transition = 'none'; fc.style.transform = `translateX(${dx}px) rotate(${dx / 18}deg)`; } };
    function flip() {
      fc.classList.remove('popin'); fc.classList.add('turn'); sfx('flip');
      later(() => { flipped = !flipped; fc.classList.toggle('flip', flipped); fc.classList.remove('turn'); if (flipped) say(w.w); }, 160);
    }
    fc.onpointerup = fc.onpointercancel = () => {
      if (sx === null) return; sx = null; fc.style.transition = '';
      if (Math.abs(dx) > 90) return answer(dx > 0);
      fc.style.transform = '';
      if (Math.abs(dx) < 8) flip();
    };
    document.getElementById('yes').onclick = () => answer(true);
    document.getElementById('no').onclick = () => answer(false);
    function answer(ok) {
      fc.style.transform = ''; fc.classList.remove('popin'); fc.classList.add(ok ? 'swipe-r' : 'swipe-l');
      if (ok) { if (!w.retry) known++; master(w.w, 1); sfx('ok'); } else { again.push(w); sfx('tick'); }
      save(); i++; later(draw, 300);
    }
  }
  draw();
}

/* ---------- generic quiz engine ---------- */
function quiz(u, key, title, qs, opt = {}) {
  let i = 0, ok = 0, combo = 0, xp = 0, hearts = opt.hearts === 0 ? Infinity : (opt.hearts || 3); const review = [];
  function draw() {
    if (i >= qs.length || hearts <= 0) {
      if (hearts <= 0) toast('💔 خلصت القلوب!');
      return results(u, key, ok, qs.length, xp, review, () => opt.restart());
    }
    const q = qs[i]; const opts = shuffle(q.opts);
    $app.innerHTML = `${top(title, u ? `#u/${u.id}` : '#')}
    <div class="qtop"><span class="hearts">${hearts === Infinity ? '❤️♾️' : '❤️'.repeat(hearts) + '🤍'.repeat(Math.max(0, (opt.hearts || 3) - hearts))}</span><span class="pill" style="font-size:12px">${i + 1}/${qs.length}</span><div class="bar"><i style="width:${100 * i / qs.length}%"></i></div><span class="combo">${combo >= 3 ? '🔥x' + (combo >= 6 ? 3 : 2) : ''}</span></div>
    <div class="qcard popin">${q.lbl ? `<div class="lbl">${q.lbl}</div>` : ''}${q.pic ? `<div class="pic">${P(q.pic)}</div>` : ''}${q.q ? `<div class="q ${q.qEn ? 'en' : ''}">${q.q}</div>` : ''}${q.speak ? `<button class="btn ghost" style="margin-top:10px;padding:8px 16px" id="sp">🔊 اسمع</button>` : ''}</div>
    <div class="opts">${opts.map(o => `<button class="opt ${q.oEn ? 'en' : ''}">${esc(o)}</button>`).join('')}</div>
    <div class="why" id="why"></div>
    <button class="btn full next" id="nx">التالي ⬅</button>`;
    if (q.speak) { document.getElementById('sp').onclick = () => say(q.speak); if (opt.autoSay) say(q.speak); }
    const btns = [...$app.querySelectorAll('.opt')];
    btns.forEach(b => b.onclick = () => {
      const right = b.textContent === q.a;
      btns.forEach(x => { x.onclick = null; if (x.textContent === q.a) x.classList.add('ok'); else if (x !== b) x.classList.add('dim'); });
      const why = document.getElementById('why');
      if (right) {
        ok++; combo++; const g = 10 * (combo >= 6 ? 3 : combo >= 3 ? 2 : 1); xp += g; sfx('ok'); judge(true, '', 120);
        why.className = 'why ok on'; why.innerHTML = `✅ صح! +${g} ${q.why ? '· ' + esc(q.why) : ''}`;
        if (q.word) master(q.word, 1);
        if (combo === 3 || combo === 6) toast(combo === 3 ? '🔥 كومبو! النقط ×2' : '🔥🔥 سوبر كومبو! ×3');
      } else {
        b.classList.add('bad'); combo = 0; hearts--; sfx('bad'); judge(false, q.oEn ? q.a : q.word, 120); if (navigator.vibrate) navigator.vibrate(120);
        why.className = 'why bad on'; why.innerHTML = `❌ الإجابة: <b class="en">${esc(q.a)}</b> ${q.why ? '<br>💡 ' + esc(q.why) : ''}`;
        if (q.word) master(q.word, -1);
        review.push(q.rev || { e: q.pic, a: q.a, b: q.why });
      }
      save();
      const nx = document.getElementById('nx'); nx.classList.add('on'); nx.onclick = () => { i++; draw(); };
      if (right && !q.why) later(() => { if (document.getElementById('nx') === nx) { i++; draw(); } }, 1300);
    });
  }
  draw();
}
const distinct = (pool, keyFn, correct, n) => { const seen = new Set([keyFn(correct)]); const out = []; for (const x of shuffle(pool)) { const k = keyFn(x); if (!seen.has(k)) { seen.add(k); out.push(x); } if (out.length >= n) break; } return out; };

/* weakest words first, so repeated rounds go through every word */
function byNeed(ws) { return shuffle(ws).sort((a, b) => mk(a.w) - mk(b.w)); }
/* before a word game: 10 / 20 / all words. All = practice with unlimited hearts. */
function lenPick(u, title, ws, start) {
  const n = ws.length; if (n <= 12) return start(n, 3);
  const opts = [[10, '⚡ 10 أسئلة سريعة', 'تلت قلوب ❤️❤️❤️', 3], ...(n > 24 ? [[20, '🎯 20 سؤال', 'خمس قلوب', 5]] : []), [n, `📚 كل الكلمات (${n})`, 'كل كلمة هتيجي مرة · قلوب ♾️', 0]];
  $app.innerHTML = `${top(title, `#u/${u.id}`)}
  <div class="qcard popin"><div class="pic">${u.icon}</div><div class="q">عايز كام سؤال؟</div><div class="lbl">${lessonFilter ? 'Lesson ' + lessonFilter : 'كل كلمات الوحدة'} · ${n} كلمة</div></div>
  <div class="opts">${opts.map(([k, t, d], i) => `<button class="opt" data-i="${i}">${t}<br><small style="color:var(--mute);font-weight:700">${d}</small></button>`).join('')}</div>`;
  $app.querySelectorAll('.opt').forEach(b => b.onclick = () => { const o = opts[+b.dataset.i]; start(o[0], o[3]); });
}
function picQs(words, pool) {
  return words.map(w => {
    const d = distinct(pool.filter(x => x.e !== w.e), x => x.w, w, 3);
    return { pic: w.e, lbl: 'الصورة دي معناها إيه؟', opts: [w.w, ...d.map(x => x.w)], a: w.w, oEn: true, word: w.w, rev: { e: w.e, a: w.w, b: w.ar }, q: `<span style="font-size:15px;color:var(--mute)">${esc(w.ar)}</span>` };
  });
}
function picQuiz(u, len, h) {
  const pool = u.words.map(W);
  if (!len) return lenPick(u, '🖼️ الصورة دي إيه؟', unitWords(u), (n, hh) => picQuiz(u, n, hh));
  const ws = byNeed(unitWords(u)).slice(0, len);
  quiz(u, `${u.id}-pic`, '🖼️ الصورة دي إيه؟', picQs(shuffle(ws), pool).map(q => Object.assign(q, { q: '' })), { hearts: h, restart: () => picQuiz(u, len, h) });
}
function meanQs(words, pool) {
  return words.map((w, k) => {
    const d = distinct(pool, x => x.ar, w, 3);
    return k % 2
      ? { lbl: 'اختار الكلمة الإنجليزي', pic: w.e, q: esc(w.ar), opts: [w.w, ...d.map(x => x.w)], a: w.w, oEn: true, word: w.w, rev: { e: w.e, a: w.w, b: w.ar } }
      : { lbl: 'معناها إيه؟', q: esc(w.w), qEn: true, speak: w.w, opts: [w.ar, ...d.map(x => x.ar)], a: w.ar, word: w.w, rev: { e: w.e, a: w.w, b: w.ar } };
  });
}
function meanQuiz(u, len, h) {
  const pool = u.words.map(W);
  if (!len) return lenPick(u, '🎯 المعنى', unitWords(u), (n, hh) => meanQuiz(u, n, hh));
  const ws = byNeed(unitWords(u)).slice(0, len);
  quiz(u, `${u.id}-mean`, '🎯 المعنى', meanQs(shuffle(ws), pool), { hearts: h, restart: () => meanQuiz(u, len, h), autoSay: true });
}
function grammarQs(u, n) {
  return pick(u.gq, n).map(([q, opts, why]) => ({ lbl: `Unit ${u.id} · Grammar`, q: esc(q).replace('___', '<span class="gap">?</span>'), qEn: true, opts, a: opts[0], oEn: true, why, rev: { e: '✏️', a: q.replace('___', opts[0]), b: why } }));
}
function grammarQuiz(u) { quiz(u, `${u.id}-gq`, '⚔️ تحدي القواعد', grammarQs(u, 10), { restart: () => grammarQuiz(u) }); }
function formsQuiz(u) {
  const f = pick(u.forms, 7).map(([q, opts, why]) => ({ lbl: 'اختار الشكل الصح للكلمة', q: esc(q).replace('___', '<span class="gap">?</span>'), qEn: true, opts, a: opts[0], oEn: true, why, rev: { e: '🔁', a: q.replace('___', opts[0]), b: why } }));
  const syn = pick(u.syn, 3).map(([w, s, a]) => {
    const useAnt = a !== '—' && Math.random() < .5;
    const right = (useAnt ? a : s).split(',')[0].trim();
    const others = u.syn.filter(x => x[0] !== w).flatMap(x => [x[1].split(',')[0].trim()]);
    const d = pick(others.filter(x => x !== right), 2);
    return { lbl: useAnt ? 'Antonym · عكس الكلمة' : 'Synonym · مرادف الكلمة', q: esc(w), qEn: true, opts: [right, ...d], a: right, oEn: true, why: `${w}: = ${s}${a !== '—' ? ' ≠ ' + a : ''}`, rev: { e: useAnt ? '↔️' : '🟰', a: w, b: `= ${s} · ≠ ${a}` } };
  });
  quiz(u, `${u.id}-forms`, '🔁 الاشتقاقات', shuffle(f.concat(syn)), { restart: () => formsQuiz(u) });
}

/* ---------- spelling ---------- */
function spellMode(u, len) {
  const okW = unitWords(u).filter(w => w.w.replace(/[^a-z]/gi, '').length <= 14 && !/[/()]/.test(w.w));
  if (!len) return lenPick(u, '🧩 رتّب الحروف', okW, n => spellMode(u, n));
  const ws = shuffle(byNeed(okW).slice(0, len));
  let i = 0, ok = 0, xp = 0; const review = [];
  function draw() {
    if (i >= ws.length) return results(u, `${u.id}-spell`, ok, ws.length, xp, review, () => spellMode(u, len));
    const w = ws[i]; const target = w.w.toLowerCase(); const letters = [...target].filter(c => c !== ' ');
    let tiles = shuffle(letters.map((c, k) => ({ c, k }))); let typed = []; let miss = 0; let hinted = false;
    function paint() {
      let p = 0; const sw = Math.min(40, Math.floor(330 / target.length) - 6);
      const slots = [...target].map(c => c === ' ' ? '<div class="slot sp"></div>' : `<div class="slot ${typed[p] ? 'fill' : ''}" style="width:${sw}px">${typed[p++]?.c || ''}</div>`).join('');
      $app.innerHTML = `${top('🧩 رتّب الحروف', `#u/${u.id}`, `<span class="pill">${i + 1}/${ws.length}</span>`)}
      <div class="qcard ${typed.length ? '' : 'popin'}"><div class="pic">${P(w.e)}</div><div class="q">${esc(w.ar)}</div></div>
      <div class="slots">${slots}</div>
      <div class="tiles">${tiles.map((t, k) => `<button class="tile ${typed.includes(t) ? 'used' : ''}" data-k="${k}">${t.c}</button>`).join('')}</div>
      <div class="fcbtns"><button class="btn ghost" id="undo">⌫ امسح</button><button class="btn ghost" id="hint">💡 تلميح</button></div>`;
      $app.querySelectorAll('.tile').forEach(b => b.onclick = () => {
        const t = tiles[+b.dataset.k]; const need = letters[typed.length];
        if (t.c !== need) { miss++; sfx('bad'); if (S.sound) say('Wrong!', 1); const st = document.createElement('div'); st.className = 'stamp bad'; st.textContent = '❌ غلط'; document.body.appendChild(st); setTimeout(() => st.remove(), 700); b.animate([{ transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'none' }], 250); return; }
        typed.push(t); sfx('tick');
        if (typed.length === letters.length) {
          const good = miss <= 1 && !hinted; if (good) { ok++; master(w.w, 1); } else review.push({ e: w.e, a: w.w, b: w.ar });
          xp += good ? 15 : 5; save(); sfx('ok'); judge(true); later(() => say(w.w), 900); paint();
          $app.querySelector('.slots').animate([{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], 400);
          later(() => { i++; draw(); }, 1900); return;
        }
        paint();
      });
      document.getElementById('undo').onclick = () => { typed.pop(); paint(); };
      document.getElementById('hint').onclick = () => { hinted = true; say(w.w, .7); toast(`أول حرف: ${letters[0]} · الكلمة ${letters.length} حروف`); };
    }
    paint();
  }
  draw();
}

/* ---------- memory ---------- */
function memoryMode(u) {
  const ws = byNeed(unitWords(u).length >= 6 ? unitWords(u) : u.words.map(W)).slice(0, 6);
  const cards = shuffle(ws.flatMap((w, k) => [{ k, html: `<span class="pe">${P(w.e)}</span><span class="en">${esc(w.w)}</span>` }, { k, html: esc(w.ar) }]));
  let open = [], done = 0, moves = 0, lock = false; const t0 = Date.now();
  $app.innerHTML = `${top('🧠 لعبة الذاكرة', `#u/${u.id}`, `<span class="pill" id="mv">0 محاولة</span>`)}
  <div class="deckinfo"><span>اقلب كارتين: الكلمة ومعناها 👀</span><span id="dn">0/6</span></div>
  <div class="mem">${cards.map((c, i) => `<div class="mc" data-i="${i}"><div class="in"><div class="f">❓</div><div class="b">${c.html}</div></div></div>`).join('')}</div>`;
  $app.querySelectorAll('.mc').forEach(el => el.onclick = () => {
    const c = cards[+el.dataset.i]; if (lock || el.classList.contains('open') || el.classList.contains('done')) return;
    el.classList.add('open'); sfx('flip'); open.push([el, c]);
    if (open.length === 2) {
      moves++; document.getElementById('mv').textContent = moves + ' محاولة';
      const [[a, ca], [b, cb]] = open; open = [];
      if (ca.k === cb.k) {
        a.classList.add('done'); b.classList.add('done'); done++; sfx('ok'); judge(true); later(() => say(ws[ca.k].w), 900); master(ws[ca.k].w, 1); save();
        document.getElementById('dn').textContent = done + '/6';
        if (done === 6) later(() => { const sc = Math.max(0, 6 - Math.max(0, moves - 8)); results(u, `${u.id}-memory`, sc, 6, 30 + Math.max(0, 60 - (Date.now() - t0) / 1000 | 0), [], () => memoryMode(u)); toast(`خلصت في ${moves} محاولة و ${(Date.now() - t0) / 1000 | 0} ثانية`); }, 700);
      } else { lock = true; sfx('tick'); judge(false); later(() => { a.classList.remove('open'); b.classList.remove('open'); lock = false; }, 850); }
    }
  });
}

/* ---------- speed ---------- */
function speedMode(u) {
  const pool = unitWords(u).length >= 4 ? unitWords(u) : u.words.map(W); const all = u.words.map(W);
  let left = 60, score = 0, right = 0, total = 0, combo = 0, cur, alive = true; const review = [];
  $app.innerHTML = `${top('⏱️ تحدي السرعة', `#u/${u.id}`, `<span class="pill" id="sc">0 ⚡</span>`)}
  <div class="timer" id="tm">60</div>
  <div class="qtop"><div class="bar"><i id="tb" style="width:100%;transition:width 1s linear"></i></div><span class="combo" id="cb"></span></div>
  <div class="qcard"><div class="pic" id="pe" style="font-size:64px"></div><div class="q en" id="pw"></div><div style="font-size:15px;color:var(--mute);margin:6px 0">معناها</div><div class="q" id="pa" style="color:var(--uc)"></div></div>
  <div class="tf"><button class="btn no" id="f">❌ غلط</button><button class="btn yes" id="t">✅ صح</button></div>
  <div class="deckinfo" style="justify-content:center;margin-top:10px">جاوب بسرعة! كل إجابة صح ورا بعض بتزوّد الكومبو 🔥</div>`;
  function next() {
    const w = pool[Math.random() * pool.length | 0]; const truth = Math.random() < .5;
    const ar = truth ? w.ar : distinct(all, x => x.ar, w, 1)[0]?.ar || w.ar;
    cur = { w, truth: ar === w.ar };
    document.getElementById('pe').innerHTML = P(w.e); document.getElementById('pw').textContent = w.w; document.getElementById('pa').textContent = ar;
    document.querySelector('.qcard').animate([{ transform: 'scale(.94)' }, { transform: 'none' }], 180);
  }
  function ans(v) {
    if (!alive) return; total++;
    if (v === cur.truth) { right++; combo++; score += 10 * (combo >= 8 ? 3 : combo >= 4 ? 2 : 1); sfx('ok'); judge(true); master(cur.w.w, 1); }
    else { combo = 0; sfx('bad'); judge(false); review.push({ e: cur.w.e, a: cur.w.w, b: cur.w.ar }); if (navigator.vibrate) navigator.vibrate(80); }
    document.getElementById('sc').textContent = score + ' ⚡'; document.getElementById('cb').textContent = combo >= 4 ? '🔥x' + (combo >= 8 ? 3 : 2) : '';
    next();
  }
  document.getElementById('t').onclick = () => ans(true); document.getElementById('f').onclick = () => ans(false);
  const kb = e => { if (e.key === 'ArrowRight') ans(true); if (e.key === 'ArrowLeft') ans(false); }; addEventListener('keydown', kb);
  next(); requestAnimationFrame(() => document.getElementById('tb').style.width = (100 * 59 / 60) + '%');
  const iv = setInterval(() => {
    left--; const tm = document.getElementById('tm'); if (!tm) return; tm.textContent = left; document.getElementById('tb').style.width = (100 * Math.max(0, left - 1) / 60) + '%';
    if (left <= 5 && left > 0) sfx('tick');
    if (left <= 0) { alive = false; clearInterval(iv); removeEventListener('keydown', kb); save(); cleanup = null; results(u, `${u.id}-speed`, right, Math.max(total, 1), score, review, () => speedMode(u)); toast(`جاوبت ${total} سؤال في دقيقة!`); }
  }, 1000);
  cleanup = () => { clearInterval(iv); removeEventListener('keydown', kb); };
}

/* ---------- grammar cards ---------- */
function grammarCards(u) {
  S.best[`${u.id}-gcards`] = S.best[`${u.id}-gcards`] || 0; save();
  $app.innerHTML = `${top('🗂️ كروت القواعد', `#u/${u.id}`)}
  <div class="gtitle">${esc(u.grammarTitle)}</div>
  <div class="gcards" style="margin-top:14px">${u.cards.map((c, i) => `
    <div class="gc ${c.c} popin" style="animation-delay:${i * .08}s"><h3>${esc(c.t)}</h3>
    <ul>${c.l.map(x => `<li dir="auto">${esc(x)}</li>`).join('')}</ul>
    ${c.ex.length ? `<div class="exs">${c.ex.map(x => `<div>🔊 <span class="sayx">${esc(x)}</span></div>`).join('')}</div>` : ''}</div>`).join('')}
  </div>
  <button class="btn full" style="margin-top:18px" onclick="location.hash='u/${u.id}/gq'">⚔️ يلا اختبر نفسك</button>`;
  $app.querySelectorAll('.exs div').forEach(d => d.onclick = () => say(d.textContent.replace('🔊', '').replace(/[✓✗→]/g, ' ')));
}

/* ---------- word list ---------- */
function wordList(u) {
  const ws = unitWords(u);
  $app.innerHTML = `${top('📖 قاموس الوحدة', `#u/${u.id}`, `<span class="pill">${ws.length}</span>`)}
  <input class="search" id="q" placeholder="🔍 دوّر على كلمة...">
  <div class="wl" id="wl"></div>
  ${u.syn.length ? `<div class="sec">🟰 مرادفات وأضداد</div><div class="syn">${u.syn.map(([w, s, a]) => `<div class="row"><b>${esc(w)}</b> · <span class="s">= ${esc(s)}</span>${a !== '—' ? ` · <span class="a">≠ ${esc(a)}</span>` : ''}</div>`).join('')}</div>` : ''}`;
  const paint = f => {
    document.getElementById('wl').innerHTML = ws.filter(w => !f || (w.w + w.ar).toLowerCase().includes(f.toLowerCase())).map(w => `
    <div class="row" data-w="${esc(w.w)}"><span class="e">${P(w.e)}</span><div class="m"><b class="en" style="text-align:right">${esc(w.w)}</b><span>${esc(w.ar)}</span><div class="en" style="font-size:13px;color:#888;text-align:left">${mark(w.ex, w.w)}</div></div><span class="dots" title="الإتقان">${'🟢'.repeat(mk(w.w))}${'⚪'.repeat(3 - mk(w.w))}</span></div>`).join('');
    $app.querySelectorAll('.wl .row').forEach(r => r.onclick = () => say(r.dataset.w));
  };
  paint(''); document.getElementById('q').oninput = e => paint(e.target.value.trim());
}

/* ---------- final boss ---------- */
function bossMode() {
  const all = allWords();
  const qs = shuffle([
    ...UNITS.flatMap(u => grammarQs(u, 2)),
    ...picQs(pick(all, 4), all).map(q => Object.assign(q, { q: '' })),
    ...meanQs(pick(all, 4), all),
  ]);
  quiz(null, 'boss', '👑 امتحان الترم', qs, { hearts: 5, restart: bossMode });
}

route();
})();
