'use strict';
/* فهّمني Fahhemny — بيحوّل أي مادة تعليمية لفيديو شرح بصوت، مجانًا.
 *
 *  1) Gemini (مفتاح مجاني من aistudio.google.com) بيقرا المادة (نص / PDF / صور) ويكتب "مشاهد": عنوان + نقاط + كلام الشرح.
 *  2) الصوت: Gemini TTS (مجاني بحد يومي صغير، طلب واحد لكل ~2400 حرف) أو صوت الموبايل (في تطبيق الأندرويد بس، من غير حد)
 *     أو من غير صوت (ترجمة بس). الصوت بيتحفظ في IndexedDB لكل مشهد، فالتعديل بيعيد المشهد اللي اتغيّر بس.
 *  3) الفيديو بيترسم على canvas (شرائح متحركة + إيموجي + ترجمة) وبيتسجّل بـ MediaRecorder (MP4 لو المتصفح بيدعمه، وإلا WebM).
 *
 *  كل حاجة على جهاز المستخدم: المفتاح والمشاريع في localStorage (fahhemny_v1)، والصوت في IndexedDB (fahhemny / audio).
 */

const APP = { version: '1.0.0', name: 'فهّمني' };
const WEBV = +(((document.currentScript && document.currentScript.src) || '').match(/[?&]v=(\d+)/) || [0, 0])[1]; // رقم نسخة الموقع (app.js?v=)
const LS_KEY = 'fahhemny_v1';
const RATE = 24000; // كل الصوت بيتحوّل للمعدّل ده (Gemini TTS بيطلع 24kHz)
const DEF = {
  key: '', lang: 'egy', minutes: 'auto', level: 'mid', tone: 'friendly', shape: 'land', theme: 'grape',
  voice: 'g:Charon', subs: true, brand: true, gh: '', projects: []
};
let S;
try { S = Object.assign({}, DEF, JSON.parse(localStorage.getItem(LS_KEY) || '{}')); } catch (e) { S = Object.assign({}, DEF); }
if (!S.mv) { S.minutes = 'auto'; S.mv = 1; } // v2: المدة التلقائية بقت الافتراضي
function save() { try { localStorage.setItem(LS_KEY, JSON.stringify(S)); } catch (e) { toast('المساحة مليانة، امسح فيديوهات قديمة'); } }

const NATIVE = window.FahhemnyNative || null; // تطبيق الأندرويد: صوت الموبايل يتسجّل في الفيديو

const LANGS = {
  egy: { label: 'عامية مصرية', dir: 'rtl', locale: 'ar-EG', wpm: 115,
    rule: 'Egyptian Arabic. Write ALL narration in natural Egyptian colloquial Arabic (العامية المصرية), warm and simple, like a kind Egyptian teacher explaining to a friend. On-screen text in short simple Arabic. When a scientific/technical term matters, you may show its English name in parentheses on screen. ENGLISH WORDS: write every English word, term, abbreviation and example sentence in English with Latin letters exactly as in English (e.g. "a little meat", "countable nouns", "IV"), in the narration AND on screen — NEVER spell English with Arabic letters (not «أ ليتل ميت», not «كاونتابل»); the voice reads mixed Arabic/English correctly.',
    tts: 'natural Egyptian Arabic (Masri) dialect' },
  msa: { label: 'فصحى مبسّطة', dir: 'rtl', locale: 'ar', wpm: 110,
    rule: 'Arabic. Write ALL narration in simple, clear Modern Standard Arabic (فصحى مبسطة) like a good educational TV program. On-screen text in short simple Arabic. When a scientific/technical term matters, you may show its English name in parentheses on screen. ENGLISH WORDS: write every English word, term, abbreviation and example sentence in English with Latin letters exactly as in English (e.g. "a little meat", "countable nouns", "IV"), in the narration AND on screen — NEVER spell English with Arabic letters (not «أ ليتل ميت», not «كاونتابل»); the voice reads mixed Arabic/English correctly.',
    tts: 'clear Modern Standard Arabic' },
  en: { label: 'English', dir: 'ltr', locale: 'en-US', wpm: 140,
    rule: 'English. Write ALL narration and on-screen text in simple, clear English.', tts: 'clear, natural English', name: 'English' }
};
// لغات تانية (كلها بيدعمها صوت Gemini): [كود، الاسم بالعربي، الاسم بالإنجليزي، locale، كلمة/دقيقة، الاتجاه]
[['fr', 'Français الفرنساوي', 'French', 'fr-FR', 135], ['de', 'Deutsch الألماني', 'German', 'de-DE', 120], ['es', 'Español الإسباني', 'Spanish', 'es-ES', 140],
 ['it', 'Italiano الإيطالي', 'Italian', 'it-IT', 135], ['pt', 'Português البرتغالي', 'Portuguese', 'pt-BR', 135], ['tr', 'Türkçe التركي', 'Turkish', 'tr-TR', 115],
 ['ru', 'Русский الروسي', 'Russian', 'ru-RU', 115], ['nl', 'Nederlands الهولندي', 'Dutch', 'nl-NL', 130], ['pl', 'Polski البولندي', 'Polish', 'pl-PL', 115],
 ['ro', 'Română الروماني', 'Romanian', 'ro-RO', 125], ['uk', 'Українська الأوكراني', 'Ukrainian', 'uk-UA', 115], ['hi', 'हिन्दी الهندي', 'Hindi', 'hi-IN', 125],
 ['bn', 'বাংলা البنغالي', 'Bengali', 'bn-BD', 120], ['id', 'Indonesia الإندونيسي', 'Indonesian', 'id-ID', 125], ['vi', 'Tiếng Việt الفيتنامي', 'Vietnamese', 'vi-VN', 140],
 ['th', 'ไทย التايلاندي', 'Thai', 'th-TH', 120], ['ja', '日本語 الياباني', 'Japanese', 'ja-JP', 120], ['ko', '한국어 الكوري', 'Korean', 'ko-KR', 115]
].forEach(([k, label, name, locale, wpm]) => { LANGS[k] = { label, name, dir: 'ltr', locale, wpm, rule: name + '. Write ALL narration and on-screen text in simple, clear ' + name + '.', tts: 'clear, natural ' + name }; });
const MAIN_LANGS = ['egy', 'msa', 'en'];
const isAr = l => l === 'egy' || l === 'msa';
const LEVELS = { easy: ['مبتدئ خالص', 'a complete beginner (explain everything from zero)'], mid: ['طالب عادي', 'a regular student studying this subject'], adv: ['متقدّم', 'an advanced student who wants depth and precision'] };
const TONES = { friendly: ['ودود وهادي', 'warm, calm and friendly'], fun: ['حماسي ومرح', 'energetic and fun, with light humor'], formal: ['رسمي', 'formal and professional'] };
const MINUTES = [1, 2, 3, 5, 8];

// أصوات Gemini المجانية (أسماؤها ثابتة في الـ API)
const GVOICES = [
  ['Charon', 'رجالي — هادي وبيشرح'], ['Sadaltager', 'رجالي — مدرّس فاهم'], ['Achird', 'رجالي — ودود'], ['Puck', 'رجالي — حماسي'],
  ['Algieba', 'رجالي — ناعم'], ['Iapetus', 'رجالي — واضح'],
  ['Alnilam', 'رجالي — جهوري وقوي'], ['Algenib', 'رجالي — عميق وخشن'], ['Orus', 'رجالي — حازم'], ['Rasalgethi', 'رجالي — مذيع'], ['Schedar', 'رجالي — رزين'],
  ['Gacrux', 'ستّاتي — ناضج'],
  ['Kore', 'ستّاتي — ثابت وواضح'], ['Sulafat', 'ستّاتي — دافي'], ['Aoede', 'ستّاتي — خفيف'], ['Despina', 'ستّاتي — ناعم'],
  ['Leda', 'ستّاتي — شبابي'], ['Vindemiatrix', 'ستّاتي — رقيق']
];

// طريقة الكلام (بتتقال لـ Gemini TTS، وفي صوت الموبايل بتغيّر طبقة الصوت والسرعة)
const VSTYLES = {
  '': ['عادي — مدرّس ودود', 'with the voice of a warm, clear, friendly teacher, at a calm natural pace', 1, 1],
  deep: ['جهوري وفخم 🎙️', 'with a deep, powerful, resonant, booming voice full of authority, like a confident TV documentary narrator or announcer, at a steady unhurried pace', 0.95, 0.8],
  calm: ['هادي ومريح', 'in a very calm, soft and soothing voice, slowly and gently', 0.9, 0.95],
  fun: ['حماسي', 'with a lively, energetic, enthusiastic and smiling voice', 1.05, 1.08]
};
const KINDS = {
  title: 'عنوان البداية', points: 'نقاط', steps: 'خطوات بالترتيب', compare: 'مقارنة', definition: 'تعريف مصطلح',
  number: 'رقم مهم', example: 'مثال', image: 'صورة', quiz: 'سؤال', summary: 'ملخّص'
};

const THEMES = {
  grape: { name: 'بنفسجي', bg1: '#1d0b4a', bg2: '#5b3bf0', acc: '#ffb020', acc2: '#5eead4', text: '#ffffff', sub: 'rgba(255,255,255,.78)', card: 'rgba(255,255,255,.11)', cardLine: 'rgba(255,255,255,.18)', dot: 'rgba(255,255,255,.06)' },
  sky: { name: 'أزرق', bg1: '#0a1f4d', bg2: '#1e6fd9', acc: '#ffd23f', acc2: '#7dd3fc', text: '#ffffff', sub: 'rgba(255,255,255,.8)', card: 'rgba(255,255,255,.12)', cardLine: 'rgba(255,255,255,.2)', dot: 'rgba(255,255,255,.06)' },
  mint: { name: 'أخضر', bg1: '#032b26', bg2: '#0f9d8a', acc: '#ffd166', acc2: '#bef264', text: '#ffffff', sub: 'rgba(255,255,255,.8)', card: 'rgba(255,255,255,.12)', cardLine: 'rgba(255,255,255,.2)', dot: 'rgba(255,255,255,.06)' },
  night: { name: 'ليلي', bg1: '#05070f', bg2: '#1b2140', acc: '#22d3ee', acc2: '#f472b6', text: '#f8fafc', sub: 'rgba(248,250,252,.75)', card: 'rgba(255,255,255,.07)', cardLine: 'rgba(255,255,255,.14)', dot: 'rgba(255,255,255,.05)' },
  paper: { name: 'فاتح', bg1: '#fff7e8', bg2: '#ffe2c2', acc: '#e4572e', acc2: '#2563eb', text: '#1f2937', sub: 'rgba(31,41,55,.75)', card: 'rgba(255,255,255,.85)', cardLine: 'rgba(31,41,55,.12)', dot: 'rgba(31,41,55,.06)', light: true }
};

/* ============================== أدوات صغيرة ============================== */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = p => 1 - Math.pow(1 - clamp(p, 0, 1), 3);
const fmt = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36) + str.length.toString(36); }

let toastT;
function toast(msg, ms = 3000) { try { logIt('toast', msg); } catch (e) { } const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms); }

const busy = {
  cancelled: false,
  show(t, s = '', p = null, cancellable = false) {
    $('#busy').hidden = false; $('#busy-t').textContent = t; $('#busy-s').textContent = s;
    $('#busy-p').parentElement.style.display = p == null ? 'none' : ''; if (p != null) $('#busy-p').style.width = Math.round(p * 100) + '%';
    $('#busy-x').hidden = !cancellable;
    // عدّاد ثواني (Ahmed: «قاعد فترة كبيرة وهو بيحمّل»): علشان يبان إنه شغّال ومش واقف
    let e = $('#busy-e'); if (!e) { e = document.createElement('small'); e.id = 'busy-e'; e.className = 'busy-e'; $('#busy-s').after(e); }
    clearInterval(this.tk); const t0 = Date.now(); e.textContent = '';
    this.tk = setInterval(() => { const n = Math.round((Date.now() - t0) / 1000); e.textContent = n >= 3 ? '⏱️ ' + (n >= 60 ? Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0') : n + ' ث') : ''; }, 1000);
  },
  sub(s, p) { $('#busy-s').textContent = s; if (p != null) { $('#busy-p').parentElement.style.display = ''; $('#busy-p').style.width = Math.round(p * 100) + '%'; } },
  hide() { $('#busy').hidden = true; clearInterval(this.tk); }
};
$('#busy-x').onclick = () => { busy.cancelled = true; busy.sub('بيلغي…'); };

function getProject(id) { return S.projects.find(p => p.id === id); }

/* ============================== Gemini ============================== */
class GErr extends Error {
  constructor(msg, status, info = {}) { super(msg); this.status = status; Object.assign(this, info); }
}
const G = {
  base: 'https://generativelanguage.googleapis.com/v1beta/',
  _models: null,
  /** (Ahmed: «أسجّل أكتر من جوجل، لو خلصت واحد يدخل على التاني») S.keys = مفاتيح احتياطية. S.keyOut[kind+hash] = يوم الحصة اللي خلصت فيه.
      الحصة بتاعة جوجل بتتجدد نص الليل بتوقيت كاليفورنيا (~١٠ الصبح مصر) → اليوم بيتحسب من ٨ UTC. */
  keysAll() { return [S.key].concat(S.keys || []).filter((k, i, a) => k && a.indexOf(k) === i); },
  day() { return Math.floor((Date.now() - 8 * 3600e3) / 864e5); },
  outKey(kind, k) { S.keyOut = S.keyOut || {}; S.keyOut[kind + hash(k)] = this.day(); for (const x in S.keyOut) if (S.keyOut[x] < this.day()) delete S.keyOut[x]; save(); },
  pickKey(kind) { const out = S.keyOut || {}; return this.keysAll().find(k => out[kind + hash(k)] !== this.day()) || null; },
  async req(path, body, key) {
    key = key || S.key;
    if (!key) throw new GErr('محتاج مفتاح Gemini الأول', 'nokey');
    let r, j = null, why = '';
    // الطلب ممكن يعلّق من غير رد: حد أقصى (الصوت أطول) + «إلغاء» بيوقفه فورًا
    const ac = window.AbortController ? new AbortController() : null, lim = /tts/.test(path) ? 150000 : (G.lim || 90000);
    const to = setTimeout(() => { why = 'slow'; ac && ac.abort(); }, lim), cw = setInterval(() => { if (busy.cancelled && !$('#busy').hidden) { why = 'cancel'; ac && ac.abort(); } }, 300);
    try {
      r = await fetch(this.base + path, {
        method: body ? 'POST' : 'GET', signal: ac ? ac.signal : undefined,
        headers: Object.assign({ 'x-goog-api-key': key }, body ? { 'Content-Type': 'application/json' } : {}),
        body: body ? JSON.stringify(body) : undefined
      });
      try { j = await r.json(); } catch (e) { if (why) throw e; }
    } catch (e) {
      if (why === 'cancel') throw new GErr('اتلغى', 'cancel');
      if (why === 'slow') throw new GErr('جوجل اتأخر في الرد (أكتر من ' + lim / 1000 + ' ثانية)', 'slow');
      throw new GErr('مفيش إنترنت أو الاتصال بجوجل فشل', 'net');
    } finally { clearTimeout(to); clearInterval(cw); }
    if (!r.ok) {
      const er = (j && j.error) || {}; const msg = er.message || ('HTTP ' + r.status);
      let retry = 0, perDay = false;
      (er.details || []).forEach(d => {
        if (d.retryDelay) retry = parseFloat(d.retryDelay) || 0;
        (d.violations || []).forEach(v => { if (/PerDay/i.test(v.quotaId || '')) perDay = true; });
      });
      if (r.status === 400 && /API key|API_KEY/i.test(msg)) throw new GErr('المفتاح ده مش شغال، اتأكد إنك نسخته صح', 'badkey');
      if (r.status === 401) throw new GErr('المفتاح ده مش شغال. اتأكد إنك نسخته كله (السطر اللي تحت API Key)', 'badkey');
      if (r.status === 403) throw new GErr('المفتاح ده مش مسموح له، اعمل مفتاح جديد من AI Studio', 'badkey');
      throw new GErr(msg, r.status, { retry, perDay });
    }
    return j;
  },
  async models() {
    if (this._models) return this._models;
    try {
      const c = JSON.parse(localStorage.getItem('fahhemny_models') || 'null');
      if (c && c.k === hash(S.key) && Date.now() - c.t < 864e5) return (this._models = c.m);
    } catch (e) { }
    let list = [];
    try {
      const j = await this.req('models?pageSize=1000');
      list = (j.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent')).map(m => m.name.replace(/^models\//, ''));
    } catch (e) { if (e.status === 'badkey' || e.status === 'nokey') throw e; }
    this._models = list;
    if (list.length) localStorage.setItem('fahhemny_models', JSON.stringify({ k: hash(S.key), t: Date.now(), m: list }));
    return list;
  },
  ver(n) { const m = n.match(/gemini-(\d+(?:\.\d+)?)/); return m ? parseFloat(m[1]) : 0; },
  async textModels() {
    const all = await this.models();
    let c = all.filter(n => /^gemini-.*flash/.test(n) && !/tts|image|live|audio|embed|native|computer|robot|thinking-exp|8b/.test(n));
    c.sort((a, b) => (/lite/.test(a) - /lite/.test(b)) || (this.ver(b) - this.ver(a)) || (/preview|exp/.test(a) - /preview|exp/.test(b)) || (/latest/.test(a) - /latest/.test(b)));
    // نجرب الأحدث الأول، ولو الحصة المجانية بتاعته خلصت ننزل للي بعده
    ['gemini-2.5-flash', 'gemini-flash-latest', 'gemini-2.5-flash-lite', 'gemini-flash-lite-latest'].forEach(n => { if (!c.includes(n)) c.push(n); });
    return c;
  },
  /** للمساعد 🤖: الأذكى الأول (Pro، بيفكّر قبل ما يرد)، ولو حصته خلصت ينزل لـ Flash */
  async smartModels() {
    const all = await this.models();
    const pro = all.filter(n => /^gemini-[\d.]+-pro/.test(n) && !/tts|image|live|audio|embed|vision|computer/.test(n)).sort((a, b) => (this.ver(b) - this.ver(a)) || (/preview|exp/.test(a) - /preview|exp/.test(b)));
    return pro.slice(0, 2).concat(await this.textModels());
  },
  async ttsModels() {
    const all = await this.models();
    let c = all.filter(n => /tts/.test(n));
    c.sort((a, b) => (/pro/.test(a) - /pro/.test(b)) || (this.ver(b) - this.ver(a)));
    if (!c.includes('gemini-2.5-flash-preview-tts')) c.push('gemini-2.5-flash-preview-tts');
    return c;
  },
  /** يجرّب الموديلات بالترتيب: حصة الدقيقة → يستنى، حصة اليوم/مش موجود → الموديل اللي بعده. */
  async generate(models, body, onWait) {
    const kind = models.some(m => /tts/.test(m)) ? 'tts' : 'txt'; let tried = 0;
    for (;;) {
      const key = this.pickKey(kind) || S.key; const n = this.keysAll().length;
      try { return await this.generate1(models, body, onWait, key); }
      catch (e) {
        const other = key !== S.key || n > 1;
        if (!(other && (e.status === 429 || (e.status === 'badkey' && key !== S.key)))) throw e;
        this.outKey(kind, key); tried++;
        if (!this.pickKey(kind) || tried >= n) throw e.status === 429 ? new GErr('الحصة المجانية خلصت في كل المفاتيح (' + n + '). جرّب تاني بكرة' + (NATIVE ? '، أو اختار «صوت الموبايل»' : '') + '.', 429) : e;
        logIt('note', 'مفتاح ' + (this.keysAll().indexOf(key) + 1) + (e.status === 429 ? ' حصته خلصت' : ' مش شغال') + ' → المفتاح اللي بعده');
        if (!$('#busy').hidden) busy.sub('🔑 حصة المفتاح ' + (this.keysAll().indexOf(key) + 1) + ' خلصت… بيكمّل بالمفتاح اللي بعده');
      }
    }
  },
  async generate1(models, body, onWait, key) {
    let last = null, slow = 0;
    for (const m of models) {
      // body.fast (Ahmed: «بص كدا البطء» — المراجعة وقفت ٢٢ دقيقة على المشهد ١): الموديل الأحدث بيفكّر كتير قبل ما يرد
      // → تفكير قليل (Gemini 3: thinkingLevel low، 2.5: ميزانية ٥١٢)؛ لو الموديل رفض الإعداد ده (400) نبعت من غيره
      let b = body, thinkOk = !!body.fast;
      const mk = () => { const x = Object.assign({}, body); delete x.fast; if (thinkOk) x.generationConfig = Object.assign({}, body.generationConfig, { thinkingConfig: /gemini-[3-9]/.test(m) ? { thinkingLevel: 'low' } : { thinkingBudget: /lite/.test(m) ? 0 : 512 } }); return x; };
      b = mk();
      for (let attempt = 0; attempt < 3; attempt++) {
        const t0 = Date.now(); this.cur = m; this.curAt = t0;
        try { return { model: m, json: await this.req('models/' + m + ':generateContent', b, key) }; }
        catch (e) {
          last = e;
          if (body.fast) logIt('error', 'جوجل ' + m + ': ' + (e.status === 'slow' ? 'اتأخر' : e.message || e.status) + ' بعد ' + Math.round((Date.now() - t0) / 1000) + ' ث');
          if (e.status === 400 && thinkOk && /think/i.test(e.message || '')) { thinkOk = false; b = mk(); attempt--; continue; }
          if (e.status === 'badkey' || e.status === 'nokey' || e.status === 'net' || e.status === 'cancel') throw e;
          if (e.status === 'slow') { if (++slow >= 2) throw new GErr('جوجل بطيء جدًا دلوقتي ومش بيرد. جرّب كمان شوية', 'slow'); break; } // نجرّب موديل تاني مرة واحدة بس
          if (e.status === 429 && !e.perDay && e.retry > 0 && e.retry <= 70 && attempt < 2) {
            for (let s = Math.ceil(e.retry) + 1; s > 0; s--) { if (busy.cancelled) throw new GErr('اتلغى', 'cancel'); onWait && onWait(s); await sleep(1000); }
            continue;
          }
          if ((e.status === 503 || e.status === 500) && attempt < 1) { await sleep(2500); continue; }
          break; // 404 / 400 للموديل ده / حصة اليوم خلصت → اللي بعده
        }
      }
    }
    if (last && last.status === 429) throw new GErr('الحصة المجانية بتاعة النهارده خلصت. جرّب تاني بكرة' + (NATIVE ? '، أو اختار «صوت الموبايل»' : '') + '.', 429);
    throw last || new GErr('حصل خطأ', 'x');
  }
};

/* ============================== كتابة الشرح ============================== */
function sceneSchema(withAr, live, toon) {
  return {
    type: 'OBJECT',
    properties: {
      title: { type: 'STRING' },
      scenes: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            kind: { type: 'STRING', enum: Object.keys(KINDS) },
            heading: { type: 'STRING' },
            emoji: { type: 'STRING' },
            items: { type: 'ARRAY', items: { type: 'STRING' } },
            left: { type: 'STRING' },
            right: { type: 'STRING' },
            value: { type: 'STRING' },
            answer: { type: 'INTEGER' },
            image: { type: 'INTEGER' },
            narration: { type: 'STRING' },
            ...(withAr ? { ar: { type: 'ARRAY', items: { type: 'STRING' } } } : {}),
            ...(live ? { shots: { type: 'ARRAY', items: { type: 'STRING' } } } : {}),
            ...(toon ? actSchema() : {})
          },
          required: ['kind', 'heading', 'emoji', 'narration'].concat(withAr ? ['ar'] : [], live ? ['shots'] : [], toon ? ['toon'] : []),
          propertyOrdering: ['kind', 'heading', 'emoji', 'items', 'left', 'right', 'value', 'answer', 'image', 'narration'].concat(withAr ? ['ar'] : [], live ? ['shots'] : [], toon ? ['toon'] : [])
        }
      }
    },
    required: ['title', 'scenes'],
    propertyOrdering: ['title', 'scenes']
  };
}

const AR_RULE = '- ar = the narration translated into simple, natural Egyptian Arabic (عامية مصرية بسيطة) for a fixed Arabic subtitle under the spoken subtitle. NOT word-for-word: translate the MEANING the way a kind Egyptian teacher would say it, with natural Egyptian phrasing and word order (no awkward literal calques), short and easy to read fast: one array entry per sentence of the narration, in the same order, same number of sentences, each entry short and clear. Keep important technical terms understandable (you may add the original term in parentheses).';
function buildPrompt(o) {
  const L = LANGS[o.lang];
  const auto = o.minutes === 'auto';
  const words = auto ? 0 : Math.round(o.minutes * L.wpm);
  const n = auto ? 0 : Math.max(4, Math.round(o.minutes * 2.6));
  const F = o.full;
  const length = F ? `NO LENGTH LIMIT. This is part ${F.part} of ${F.parts} of the chapter «${F.chapter}» (book pages ${F.from}–${F.to}). The student will study from this video INSTEAD of the book, so explain EVERYTHING in these pages fully and in the same order as the book: every heading and sub-heading, definition, classification, cause, sign and symptom, diagnostic test, treatment, drug, nursing intervention, step, number/value, table row and figure. Do NOT summarize, shorten, merge or skip anything; whatever you leave out is lost. Use as many scenes as needed (usually 2–4 scenes per page). Ignore page headers/footers, page numbers, references and the table of contents.`
    : auto
    ? `YOU choose the length that fits the material: as short as possible but long enough to explain everything important clearly. Judge by how much content there is and how hard it is: a single simple idea ≈ 1 minute (4–5 scenes); a normal lesson ≈ 2–5 minutes; a long or difficult chapter up to about 10 minutes (max ~26 scenes). Do not pad and do not rush. Speaking pace ≈ ${L.wpm} words per minute.`
    : `about ${o.minutes} minute(s) of narration ≈ ${words} spoken words in total, in about ${n} scenes (±2).`;
  return `You are a brilliant, friendly teacher who turns study material into a short narrated explainer video (like the best educational YouTube channels).
Study the attached material and/or the text below, then design the video as a sequence of scenes.

OUTPUT LANGUAGE: ${L.rule}
TARGET LENGTH: ${length}
AUDIENCE: ${LEVELS[o.level][1]}. TONE: ${TONES[o.tone][1]}.
EXTRA REQUESTS FROM THE USER (follow them closely, they override the defaults): ${o.notes ? o.notes : 'none'}

RULES
${F ? '- FULL EXPLANATION, NOT A SUMMARY: simplify the WORDS, never the CONTENT. Every fact in the pages must appear in some scene (on screen and in the narration). Long lists: split them over several scenes instead of dropping items.\n' : ''}- Be faithful to the material: explain it simply and correctly, don't invent facts. If only a topic name is given, teach it accurately using well-established knowledge.
- Simplify: short sentences, everyday examples and analogies, explain every technical term the first time it appears.
${F && F.part > 1 ? `- Do NOT start with a title, greeting or introduction: this part continues the same video directly${F.prev ? ' (the previous part ended with the scene «' + F.prev + '»)' : ''}.` : '- Scene 1 is kind "title": hook the viewer in 1–2 sentences and say what they will learn.'}
${F && F.part < F.parts ? '- Do NOT end with a summary, quiz or goodbye: the next part of the video continues right after this one.' : '- End with a "summary" scene (3–5 key takeaways). You may put one "quiz" scene right before it when it fits.'}
- Vary the kinds: points, steps (a process/procedure in order), compare (two things side by side), definition (a key term), number (an important number/value/dose/date/statistic), example (a concrete real-life or worked example).
- On-screen text (heading, items, value, left, right) must be SHORT: heading ≤ 7 words, each item ≤ 9 words, usually 2–5 items; when the narration names more things (e.g. 8 parts of speech) list ALL of them, up to 10 (they are shown in two columns). It summarizes the narration; it is not a copy of it.
- narration = exactly what the voice says in that scene: 20–80 words, natural speech of a teacher talking to one student. Mention the on-screen items in the same order they are listed. No emojis, no markdown, no symbols like • or *, never say "scene" or "slide".
${matchRules()}
- emoji = exactly one emoji that a student instantly connects with the scene (an obvious object or symbol: 🫀 heart, 💊 medicine, 🩺 assessment, 📝 definition, ❓ quiz). Never a pun or a shape look-alike (no 🦋 for the thyroid); when unsure use 📘.
${isAr(o.lang) ? '' : AR_RULE + '\n'}${o.nImg ? `- PICTURES: the user attached ${o.nImg} picture(s), each labelled "IMAGE n" right before it, and wants them SHOWN inside the video. Put every relevant picture in the scene where it fits best by setting image = its number (1..${o.nImg}); image = 0 means no picture. Use kind "image" for a scene built around one picture (heading = a short caption, items = 0–3 short labels of what to notice, the narration explains what the viewer sees). A picture may also go with another kind (it shows next to the text). Use each relevant picture at least once. Pictures that are only photos of text pages (reading material) should not be shown.
` : '- image = 0 in every scene.\n'}${o.live ? liveRule(o.liveWho) + '\n' : ''}${o.toon ? toonRule() + '\n' : ''}- Fields per kind:
  title: heading = the video title; items = [one short subtitle line].
  points / steps / summary: items = the lines (steps in their real order).
  compare: left = the real name of the first thing, right = the real name of the second thing (never "A"/"B", never empty); items = 2–4 rows and EVERY row is written "first side || second side" (both sides filled). If it is not really two things side by side, use kind "points" instead.
  definition: heading = the term; value = a simple one-sentence definition (≤ 18 words); items = 0–3 short notes.
  number: value = the number with its unit (e.g. "37°C", "70%", "120/80"); heading = what it means; items = 0–2 notes.
  example: heading = the example's title; value = the example in ≤ 25 words; items = 0–3 short lines.
  image: heading = caption; items = 0–3 short labels; image = the picture number.
  quiz: heading = the question; items = 2–4 answer options; answer = 0-based index of the correct option; the narration asks the question, reads the options, gives a short pause phrase (like "think about it for a second…"), then reveals and explains the answer.
- title (top level) = the video title.

THE USER'S TEXT:
${o.text ? o.text : '(see the attached files)'}`;
}

async function readFileB64(f) {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(f); });
}

async function writeScript(o) {
  const parts = [];
  let text = o.text || '';
  const imgKeys = o.imgKeys || []; let ni = 0;
  for (const f of o.files) {
    if (/^text\/|\.(txt|md|csv)$/i.test(f.type + ' ' + f.name) && !/pdf/.test(f.type)) { text += '\n\n--- ' + f.name + ' ---\n' + await f.text(); continue; }
    if (imgKeys.length && /^image\//.test(f.type)) parts.push({ text: 'IMAGE ' + (++ni) + ':' });
    parts.push({ inlineData: { mimeType: f.type || (/\.pdf$/i.test(f.name) ? 'application/pdf' : 'image/jpeg'), data: await readFileB64(f) } });
  }
  const ls = o.lessons || [];
  parts.push({ text: buildPrompt(Object.assign({}, o, { text, nImg: imgKeys.length })) + (ls.length ? '\n\n' + lessonRule(ls) : '') });
  const schema = sceneSchema(!isAr(o.lang), o.live, o.toon);
  if (ls.length) { schema.properties.lesson = { type: 'STRING' }; schema.propertyOrdering = ['title', 'scenes', 'lesson']; }
  const body = {
    contents: [{ role: 'user', parts }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: schema, temperature: 0.7 }
  };
  const { json } = await G.generate(await G.textModels(), body, s => busy.sub('جوجل طالب نستنى شوية… ' + s + ' ث'));
  const cand = (json.candidates || [])[0];
  if (!cand) throw new GErr(json.promptFeedback && json.promptFeedback.blockReason ? 'جوجل رفض المادة دي (' + json.promptFeedback.blockReason + ')' : 'مرجعش رد، جرّب تاني', 'x');
  const raw = ((cand.content || {}).parts || []).map(p => p.text || '').join('');
  let data;
  try { data = JSON.parse(raw); } catch (e) { const m = raw.match(/\{[\s\S]*\}/); if (!m) throw new GErr('الرد جه ناقص، جرّب تاني', 'x'); data = JSON.parse(m[0]); }
  const scenes = (data.scenes || []).map(x => { const c = cleanScene(x); const n = parseInt(x && x.image, 10); if (n >= 1 && n <= imgKeys.length) c.img = imgKeys[n - 1]; if (c.kind === 'image' && !c.img) c.kind = 'points'; return c; }).filter(s => s.narration || s.heading);
  if (!scenes.length) throw new GErr('مقدرش يطلع مشاهد من المادة دي، جرّب تكتب نص أوضح', 'x');
  return { title: String(data.title || scenes[0].heading || 'فيديو شرح').slice(0, 120), scenes, lesson: ls.find(l => l.key === String(data.lesson || '').trim()) || null };
}
/** الذكاء الاصطناعي يختار درس نيرسورا اللي المادة بتاعته (من القائمة بس) */
function lessonRule(ls) {
  return 'NURSORA LESSON (top-level field "lesson"): this video may belong to one lesson of the Nursora nursing app. If the material clearly is the topic of one of these lessons, set lesson = its key EXACTLY as written (before the colon); if none clearly fits, lesson = "".\n' + ls.map(l => l.key + ': ' + l.subj + ' — ' + l.title).join('\n');
}
async function lessonList() { try { return await Promise.race([NUR.lessons(), sleep(8000).then(() => [])]); } catch (e) { return []; } }
const lessonRef = l => l ? Object.assign({ sid: l.sid, li: l.li, key: l.key, label: l.label }, l.part ? { part: l.part } : {}) : null;
/** مفتاح الفيديو في nursy/videos.json: الدرس نفسه، أو «الدرس~صفحة-جزء» لو الدرس عليه كذا فيديو (أجزاء فصل / كذا فصل) → نيرسورا بتعرضهم ورا بعض */
const vidKey = l => l ? l.key + (l.part ? '~' + l.part : '') : '';
/** لمشروع مالوش درس: طلب صغير يختار الدرس من العنوان والمشاهد */
async function guessLesson(P) {
  const ls = await lessonList(); if (!ls.length) return null;
  const about = 'VIDEO TITLE: ' + P.title + '\nSCENES: ' + P.scenes.map(s => s.heading + (s.items.length ? ' (' + s.items.join('; ') + ')' : '')).join(' | ').slice(0, 3000) +
    '\nSTART OF NARRATION: ' + P.scenes.slice(0, 3).map(s => s.narration).join(' ').slice(0, 1200);
  const body = { contents: [{ role: 'user', parts: [{ text: about + '\n\n' + lessonRule(ls) }] }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: { type: 'OBJECT', properties: { lesson: { type: 'STRING' } }, required: ['lesson'] }, temperature: 0 } };
  const { json } = await G.generate(await G.textModels(), body, s => busy.sub('جوجل طالب نستنى شوية… ' + s + ' ث'));
  let d = {}; try { d = JSON.parse((((json.candidates || [])[0] || {}).content || {}).parts.map(p => p.text || '').join('')); } catch (e) { }
  return lessonRef(ls.find(l => l.key === String(d.lesson || '').trim()));
}

/** ترجمة بالذكاء الاصطناعي: mode 'ar' = الترجمة العربي اللي تحت بس، 'all' = الفيديو كله للغة المشروع (+ العربي لو مش عربي). طلب واحد. */
async function aiTranslate(P, mode) {
  const L = LANGS[P.lang]; const wantAr = !isAr(P.lang);
  const ob = PBO(P); const withO = mode !== 'ar' && (ob.text.trim() || ob.sub.trim());
  const src = P.scenes.map(s => mode === 'ar' ? { narration: s.narration } : { kind: s.kind, heading: s.heading, items: s.items, left: s.left, right: s.right, value: s.value, narration: s.narration });
  const strs = { type: 'ARRAY', items: { type: 'STRING' } };
  const item = mode === 'ar' ? { type: 'OBJECT', properties: { ar: strs }, required: ['ar'] }
    : { type: 'OBJECT', properties: Object.assign({ heading: { type: 'STRING' }, items: strs, left: { type: 'STRING' }, right: { type: 'STRING' }, value: { type: 'STRING' }, narration: { type: 'STRING' } }, wantAr ? { ar: strs } : {}),
      required: ['heading', 'narration'].concat(wantAr ? ['ar'] : []), propertyOrdering: ['heading', 'items', 'left', 'right', 'value', 'narration'].concat(wantAr ? ['ar'] : []) };
  const prompt = mode === 'ar'
    ? 'For each scene below, translate its narration into simple, natural Egyptian Arabic (عامية مصرية بسيطة) for a fixed Arabic subtitle. NOT word-for-word: translate the MEANING the way a kind Egyptian teacher would say it, natural Egyptian phrasing, short and easy to read fast. ar = one array entry per sentence of the narration, same order, same number of sentences. Return exactly ' + P.scenes.length + ' scenes in the same order.\n\nSCENES:\n' + JSON.stringify(src)
    : 'Translate this explainer video into ' + L.rule + ' Keep the meaning, the order, the number of items and the "a || b" format of compare rows, keep numbers/units. heading, items, value, left, right stay SHORT on-screen text; narration is natural speech of a friendly teacher (no emojis or symbols).' + (wantAr ? '\n' + AR_RULE : '') + '\nReturn exactly ' + P.scenes.length + ' scenes in the same order, plus title.' + (withO ? ' Also translate the closing sentence (outro) and the small line under it (outroSub); keep brand names like Nursora as they are (in Latin letters if the target is not Arabic); empty stays empty.\nOUTRO: ' + ob.text + '\nOUTROSUB: ' + ob.sub : '') + '\n\nTITLE: ' + P.title + '\nSCENES:\n' + JSON.stringify(src);
  const schema = { type: 'OBJECT', properties: Object.assign({ title: { type: 'STRING' }, scenes: { type: 'ARRAY', items: item } }, withO ? { outro: { type: 'STRING' }, outroSub: { type: 'STRING' } } : {}), required: mode === 'ar' ? ['scenes'] : ['title', 'scenes'].concat(withO ? ['outro', 'outroSub'] : []) };
  const body = { contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json', responseSchema: schema, temperature: 0.3 } };
  const { json } = await G.generate(await G.textModels(), body, s => busy.sub('جوجل طالب نستنى شوية… ' + s + ' ث'));
  const raw = (((json.candidates || [])[0] || {}).content || {}).parts || [];
  let data; try { data = JSON.parse(raw.map(p => p.text || '').join('')); } catch (e) { throw new GErr('الرد جه ناقص، جرّب تاني', 'x'); }
  const out = data.scenes || []; if (!out.length) throw new GErr('مرجعش ترجمة، جرّب تاني', 'x');
  P.scenes.forEach((s, i) => {
    const o = out[i]; if (!o) return; const c = cleanScene(Object.assign({}, s, o));
    if (mode === 'ar') { s.ar = c.ar; return; }
    ['heading', 'left', 'right', 'value', 'narration'].forEach(k => { if (c[k] || !s[k]) s[k] = c[k]; });
    if (c.items.length || !s.items.length) s.items = c.items;
    s.ar = wantAr ? c.ar : [];
  });
  if (mode !== 'ar' && data.title) P.title = String(data.title).slice(0, 120);
  if (withO) { if (typeof data.outro === 'string') P.otext = data.outro.trim(); if (typeof data.outroSub === 'string') P.osub = data.outroSub.trim(); }
}

/** (Ahmed: «مش بيكتب المقارنات»): الذكاء الاصطناعي ساعات بيرجّع مقارنة من غير أسامي (A/B) أو صفوف من غير «||» → سبورة فاضية.
    بنصلّحها: الأسامي من العنوان (X vs Y)، الصفوف من «vs/ضد/مقابل/قصاد/|»، ولو مفيش صفوف تنفع → نقاط عادية. */
function normCompare(sc) {
  if (!sc || sc.kind !== 'compare') return sc;
  const gen = x => !x || /^\s*(a|b|أ|ب|1|2|left|right|الأول|التاني)\s*$/i.test(x);
  const SPL = /\s*(?:\|\||\||\bvs\.?|\bversus\b|⟷|↔|\s×\s|\sضد\s|\sمقابل\s|\sقصاد\s|\sبدل\s)\s*/i;
  sc.items = (sc.items || []).map(r => { if (r.includes('||')) return r; const m = r.split(SPL).filter(Boolean); return m.length === 2 ? m[0].trim() + ' || ' + m[1].trim() : r; });
  if (gen(sc.left) || gen(sc.right)) {
    const h = String(sc.heading || ''); const t = h.includes(':') ? h.split(':').slice(1).join(':') : h; const m = t.split(SPL).map(x => x.trim()).filter(Boolean);
    if (m.length === 2) { sc.left = m[0]; sc.right = m[1]; }
  }
  if (!sc.items.some(r => r.includes('||'))) { sc.kind = 'points'; if (sc.left && sc.right && !gen(sc.left) && !sc.items.length) sc.items = [sc.left, sc.right]; }
  else sc.items = sc.items.map(r => r.includes('||') ? r : r + ' || ');
  return sc;
}
function cleanScene(s) {
  s = s || {};
  const kind = KINDS[s.kind] ? s.kind : 'points';
  let items = Array.isArray(s.items) ? s.items.map(x => String(x).trim()).filter(Boolean).slice(0, 10) : []; // لحد ١٠ (أكتر من ٥ بتتعرض عمودين)
  const o = {
    id: uid(), kind, heading: String(s.heading || '').trim(), emoji: String(s.emoji || '💡').trim().slice(0, 8) || '💡',
    items, left: String(s.left || '').trim(), right: String(s.right || '').trim(), value: String(s.value || '').trim(),
    answer: clamp(parseInt(s.answer, 10) || 0, 0, Math.max(0, items.length - 1)), img: typeof s.img === 'string' ? s.img : '',
    narration: String(s.narration || '').replace(/[*•#_`]/g, '').replace(/\s+/g, ' ').trim(),
    ar: Array.isArray(s.ar) ? s.ar.map(x => String(x).replace(/[*•#_`]/g, '').replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 40) : [],
    shots: Array.isArray(s.shots) ? s.shots.map(x => String(x).trim()).filter(Boolean).slice(0, 6) : [], shot: String(s.shot || (Array.isArray(s.shots) && s.shots[0]) || '').trim().slice(0, 400), live: typeof s.live === 'string' ? s.live : '', clip: typeof s.clip === 'string' ? s.clip : '',
    toon: String(s.toon || '').trim().slice(0, 300), toonImg: typeof s.toonImg === 'string' ? s.toonImg : '', ...cleanAct(s)
  };
  return normCompare(o);
}

/* ============================== تخزين الصوت (IndexedDB) ============================== */
const DB = {
  _db: null,
  open() {
    if (this._db) return this._db;
    return (this._db = new Promise((res, rej) => {
      const r = indexedDB.open('fahhemny', 2);
      r.onupgradeneeded = () => ['audio', 'img'].forEach(n => { if (!r.result.objectStoreNames.contains(n)) r.result.createObjectStore(n); });
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    }));
  },
  async get(k, st = 'audio') { try { const d = await this.open(); return await new Promise(res => { const q = d.transaction(st).objectStore(st).get(k); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); }); } catch (e) { return null; } },
  // durability 'strict': الكتابة تنزل على الذاكرة فعلًا قبل ما نكمّل (لو الموبايل فصل فجأة منخسرش اللي اتسجّل)
  async put(k, v, st = 'audio') { try { const d = await this.open(); await new Promise(res => { let t; try { t = d.transaction(st, 'readwrite', { durability: 'strict' }); } catch (e) { t = d.transaction(st, 'readwrite'); } t.objectStore(st).put(v, k); t.oncomplete = res; t.onerror = res; t.onabort = res; }); } catch (e) { } },
  async del(k, st = 'audio') { try { const d = await this.open(); await new Promise(res => { const t = d.transaction(st, 'readwrite'); t.objectStore(st).delete(k); t.oncomplete = res; t.onerror = res; }); } catch (e) { } },
  async keep(keys, name = 'audio') { // يمسح الصوت/الصور اللي مبقتش مستخدمة في أي مشروع
    try {
      const d = await this.open(); const st = d.transaction(name, 'readwrite').objectStore(name);
      const q = st.getAllKeys(); q.onsuccess = () => q.result.forEach(k => { if (!keys.has(k) && !/^(prev_|nurpdf_|rv_)/.test(String(k))) st.delete(k); }); // prev_ = عينات الأصوات، nurpdf_ = PDF المواد: بيفضلوا
    } catch (e) { }
  }
};
function audioKey(sc, voice, lang, style) {
  if (voice === 'rec') return recKey(sc);
  if (voice === 'hf') voice = 'hf|' + (S.myvId || ''); // نفس الكاش أيّاً كان الموديل اللي اشتغل
  return hash(voice + (style ? '#' + style : '') + '|' + lang + '|' + sc.narration); }
function cleanupAudio() {
  const keys = new Set();
  S.projects.forEach(p => p.scenes.forEach(sc => keys.add(audioKey(sc, p.voice, p.lang, p.vstyle))));
  S.projects.forEach(p => p.scenes.forEach(sc => keys.add(recKey(sc)))); keys.add('myvoice'); // تسجيلاتك وعيّنة صوتك بيفضلوا
  S.projects.forEach(p => { keys.add(outroKey(p)); keys.add('vid_' + p.id); }); // vid_ = آخر فيديو متسجّل (علشان الرفع يكمّل)
  DB.keep(keys);
  const ik = new Set(); S.projects.forEach(p => p.scenes.forEach(sc => { if (sc.img) ik.add(sc.img); livesOf(sc).concat(clipsOf(sc), [sc.toonImg], Object.values(sc.picImg || {})).forEach(k => k && ik.add(k)); })); DB.keep(ik, 'img');
}

/* ============================== الصور ============================== */
/** يصغّر الصورة (أقصى ضلع 1600) ويحفظها في IndexedDB، ويرجّع مفتاحها. */
async function saveImage(file) {
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { bmp = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = URL.createObjectURL(file); }); }
  const w0 = bmp.width, h0 = bmp.height, k = Math.min(1, 1600 / Math.max(w0, h0));
  const c = document.createElement('canvas'); c.width = Math.round(w0 * k); c.height = Math.round(h0 * k);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise(res => c.toBlob(res, 'image/jpeg', 0.88));
  const key = 'img_' + uid(); await DB.put(key, blob, 'img'); return key;
}
/** صورة حقيقية (شرح حي) مفهومة؟ الصور مش لازم خلفيتها بيضا، بس لازم فيها تفاصيل وخطوط (مش رمادي مغبّش أو فاضية) */
async function photoOk(blob) { const m = await TOON.looksOk(blob); return m.strong == null || !(m.colF < 0.3 && (m.edge < 4.5 || m.strong < 0.015)); }
function drawState(sc) { return sc.noPic ? 'removed' : sc.toonBad ? 'bad' : sc.toonImg ? 'ok' : 'none'; }
async function loadImgs(P) {
  const out = {};
  for (const sc of P.scenes) for (const ck of clipsOf(sc)) if (ck && !out[ck]) {
    const b = await DB.get(ck, 'img'); if (!b) continue;
    const v = document.createElement('video'); v.muted = true; v.loop = false; v.playsInline = true; v.preload = 'auto'; v.setAttribute('playsinline', ''); v.src = URL.createObjectURL(b);
    await Promise.race([new Promise(res => { v.onloadeddata = res; v.onerror = res; }), sleep(10000)]); if (v.videoWidth) out[ck] = v;
  }
  for (const sc of P.scenes) for (const key of [sc.img].concat(P.live ? livesOf(sc) : [], P.toon ? [sc.toonImg].concat(Object.values(sc.picImg || {})) : [])) {
    if (!key || out[key]) continue;
    const b = await DB.get(key, 'img'); if (!b) continue;
    if (P.toon && key === sc.toonImg && sc.toonQ !== 2 && b instanceof Blob) { if (!(await TOON.looksOk(b)).ok) { sc.toonBad = 1; continue; } sc.toonQ = 2; } // رسمة قديمة باهتة/غريبة → الإيموجي لحد ما تترسم تاني
    try { out[key] = await createImageBitmap(b); } catch (e) { out[key] = await new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = URL.createObjectURL(b); }); }
  }
  return out;
}
/* ============================== شرح حي (Ahmed: «ممرض بيشرح للطلبة، ماشي مع الممرضين، بيدخل على المريض… مش كلام مكتوب بس») ==============================
   فيديو ذكاء اصطناعي متحرك بجد غالي (فلوس لكل ثانية)، فالطريقة المجانية: لكل مشهد صورة واقعية بالذكاء الاصطناعي لنفس الممرض/الممرضة
   (sc.shot = وصف اللقطة بالإنجليزي، بيكتبه Gemini مع الشرح) + حركة كاميرا بطيئة + الكلام والنقاط فوقها.
   الصور: Pollinations (ببلاش من غير مفتاح)، ولو فشل → موديل صور Gemini لو المفتاح عنده حصة. كل صورة بتتعمل مرة واحدة وتتحفظ (sc.live). */
/* كل مشهد = كذا لقطة ورا بعض على قد طول كلامه (Ahmed: «الحركة بتتكرر… عايزها أطول على حسب الكلام وعمل متابع ورا بعض»):
   sc.shots = وصف كل لقطة (بالإنجليزي، كل واحدة بتكمّل اللي قبلها)، sc.lives = صورها، sc.clips = مقاطعها. sc.shot/live/clip = أول واحدة (للقديم). */
const SHOT_SEC = 5; // المقطع المجاني ≈ ٣–٥ ثواني
function needShots(P, sc) {
  const L = LANGS[P.lang] || { wpm: 140 }; const t = sc.narration || '';
  const sec = Math.max(t.split(/\s+/).filter(Boolean).length / (L.wpm / 60), t.length / 16) + 1;
  return clamp(Math.round(sec / SHOT_SEC), 1, 6);
}
function shotsOf(sc) { const a = (sc.shots || []).map(x => String(x || '').trim()).filter(Boolean); return a.length ? a : [sc.shot || '']; }
function livesOf(sc) { return sc.lives && sc.lives.length ? sc.lives : sc.live ? [sc.live] : []; }
function clipsOf(sc) { return sc.clips && sc.clips.length ? sc.clips : sc.clip ? [sc.clip] : []; }
function setShotArr(sc, kind, k, val) { const a = (kind === 'lives' ? livesOf(sc) : clipsOf(sc)).slice(); a[k] = val; sc[kind] = a; sc[kind === 'lives' ? 'live' : 'clip'] = a[0] || ''; }
function clipsDone(sc) { const c = clipsOf(sc); return shotsOf(sc).every((x, k) => c[k]); }
/** آخر لقطة في المقطع = أول لقطة في اللي بعده (علشان الحركة تبقى متصلة) */
async function lastFrame(blob) {
  const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = URL.createObjectURL(blob);
  try {
    await Promise.race([new Promise((res, rej) => { v.onloadeddata = res; v.onerror = rej; }), sleep(10000)]);
    v.currentTime = Math.max(0, (v.duration || 1) - 0.08); await Promise.race([new Promise(res => { v.onseeked = res; }), sleep(4000)]);
    const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; if (!c.width) return null;
    c.getContext('2d').drawImage(v, 0, 0); return await new Promise(res => c.toBlob(res, 'image/jpeg', 0.92));
  } catch (e) { return null; } finally { URL.revokeObjectURL(v.src); }
}
const LIVE = {
  CAST: {
    f: 'the same friendly Egyptian female nurse in her late 20s, wearing a white hijab and teal nursing scrubs with a stethoscope around her neck',
    m: 'the same friendly Egyptian male nurse in his early 30s, short black hair and a neat short beard, wearing teal nursing scrubs with a stethoscope around his neck'
  },
  PLACES: ['explaining to a small group of nursing students in a bright hospital skills lab', 'walking down a hospital ward corridor talking with two other nurses', 'standing at a patient\'s bedside in a hospital room, kindly explaining to the patient', 'checking a patient\'s vital signs monitor in a hospital room', 'at the nurses station showing a chart to nursing students', 'holding medical equipment and showing it to nursing students'],
  cast(P) { return this.CAST[P.liveWho === 'm' ? 'm' : 'f']; },
  prompt(P, sc, i, k = 0) { return 'Photorealistic photo: ' + (shotsOf(sc)[k] || ('the nurse ' + this.PLACES[(i + k) % this.PLACES.length])) + '. The nurse is ' + this.cast(P) + '. Modern clean hospital in Egypt, natural soft light, candid documentary style, cinematic 35mm, sharp focus, realistic faces and hands. No text, no letters, no captions, no watermark.'; },
  size(P) { return P.shape === 'port' ? [720, 1280] : [1280, 720]; },
  async pollin(P, prompt, seed, wh, o = {}) {
    const [w, h] = wh || this.size(P); const tries = o.tries || 3, tmo = o.timeout || 120000;
    const u = 'https://image.pollinations.ai/prompt/' + encodeURIComponent(prompt.slice(0, 1200)) + '?width=' + w + '&height=' + h + '&seed=' + seed + '&nologo=true&model=flux';
    for (let a = 0; a < tries; a++) {
      if (busy.cancelled) throw new GErr('اتلغى', 'cancel');
      try {
        const r = await Promise.race([fetch(u), sleep(tmo).then(() => null)]);
        if (r && r.ok && /image/.test(r.headers.get('content-type') || '')) return await r.blob();
        if (r && r.status !== 429 && r.status < 500) break;
      } catch (e) { }
      if (a < tries - 1) for (let w2 = (o.wait || 8) * (a + 1); w2 > 0; w2--) { if (busy.cancelled) throw new GErr('اتلغى', 'cancel'); await sleep(1000); }
    }
    return null;
  },
  async gemini(P, prompt) {
    if (!S.key) return null;
    try {
      const ms = (await G.models()).filter(n => /gemini.*image|imagen/.test(n) && !/edit/.test(n)); if (!ms.length) return null;
      const { json } = await G.generate(ms, { contents: [{ role: 'user', parts: [{ text: prompt + (P.shape === 'port' ? ' Vertical 9:16 photo.' : ' Wide 16:9 photo.') }] }], generationConfig: { responseModalities: ['TEXT', 'IMAGE'] } });
      const im = ((((json.candidates || [])[0] || {}).content || {}).parts || []).find(x => x.inlineData && /image/.test(x.inlineData.mimeType || ''));
      if (!im) return null; const bin = atob(im.inlineData.data), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
      return new Blob([a], { type: im.inlineData.mimeType });
    } catch (e) { if (e && e.status === 'cancel') throw e; return null; }
  },
  /** وصف جاهز للنسخ في Kling / Hailuo / Veo (مقطع متحرك ٥–١٠ ثواني) */
  clipPrompt(P, sc, i, k = 0) {
    const sh = shotsOf(sc)[k] || ('the nurse ' + this.PLACES[(i + k) % this.PLACES.length]);
    return 'Realistic cinematic video, ' + SHOT_SEC + ' seconds: ' + (k ? 'continue smoothly from this exact frame (same people, same place, same light, one continuous action): ' : '') + sh + '. The nurse is ' + this.cast(P) +
      '. The nurse talks, gestures and moves naturally; the people around react naturally; slow smooth camera movement. Modern clean hospital in Egypt, soft natural light. No text, no subtitles, no watermark.' + (P.shape === 'port' ? ' Vertical 9:16.' : ' Horizontal 16:9.');
  },
  /** صورة لقطة k من المشهد. again = صورة تانية (seed جديد) */
  async one(P, sc, i, again, k = 0) {
    const prompt = this.prompt(P, sc, i, k); if (!P.seed) P.seed = 1 + Math.floor(Math.random() * 99999);
    if (again && !k) sc.seedX = Math.floor(Math.random() * 99999);
    const seed = P.seed + i * 101 + k * 7 + (sc.seedX || 0);
    // (Ahmed: «على كل التطبيق… متبقاش أي حاجة، تكون حاجة مفهومة»): صورة رمادي/مغبّشة/فاضية بتترفض → seed تاني، وبعدين Gemini، وإلا الشكل العادي
    let b = null;
    for (const sd of [seed, seed + 7777]) { const x = await this.pollin(P, prompt, sd); if (x && await photoOk(x)) { b = x; break; } if (x) logIt('note', 'صورة المشهد ' + (i + 1) + ' طلعت مغبّشة/فاضية واترفضت'); if (!x) break; }
    if (!b) { const x = await this.gemini(P, prompt); if (x && await photoOk(x)) b = x; }
    if (!b) return false;
    setShotArr(sc, 'lives', k, await saveImage(b)); const ps = (sc.livePs || [sc.liveP]).slice(); ps[k] = hash(prompt); sc.livePs = ps; sc.liveP = ps[0]; return true;
  },
  /** المشاهد اللي لقطاتها أقل من طول كلامها → طلب Gemini واحد يكتب لقطات متتابعة (ولو مفيش مفتاح: «بيكمّل نفس الحركة») */
  async shots(P) {
    const miss = P.scenes.map((sc, i) => [sc, i]).filter(([sc]) => !(sc.kind === 'image' && sc.img) && shotsOf(sc).filter(Boolean).length < needShots(P, sc));
    if (!miss.length) return;
    if (S.key) try {
      const body = { contents: [{ role: 'user', parts: [{ text: liveRule(P.liveWho) + '\nWrite the shots for each of these scenes of a nursing explainer video, exactly the number asked, in order. Return JSON {"scenes":[{"shots":[...]}, ...]} in the same order.\n' + miss.map(([sc], k) => (k + 1) + '. (' + needShots(P, sc) + ' shots) ' + sc.heading + ' — ' + sc.narration.slice(0, 500) + (shotsOf(sc)[0] ? ' [first shot already: ' + shotsOf(sc)[0] + ']' : '')).join('\n') }] }],
        generationConfig: { responseMimeType: 'application/json', responseSchema: { type: 'OBJECT', properties: { scenes: { type: 'ARRAY', items: { type: 'OBJECT', properties: { shots: { type: 'ARRAY', items: { type: 'STRING' } } } } } }, required: ['scenes'] } } };
      const { json } = await G.generate(await G.textModels(), body);
      const d = JSON.parse((((json.candidates || [])[0] || {}).content || {}).parts.map(x => x.text || '').join(''));
      miss.forEach(([sc], k) => { const a = ((d.scenes || [])[k] || {}).shots; if (Array.isArray(a) && a.length) { sc.shots = a.map(x => String(x).trim()).filter(Boolean).slice(0, 6); sc.shot = sc.shots[0]; } });
    } catch (e) { if (e && e.status === 'cancel') throw e; }
    miss.forEach(([sc, i]) => { const a = shotsOf(sc).filter(Boolean); if (!a.length) a.push('the nurse ' + this.PLACES[i % this.PLACES.length]); while (a.length < needShots(P, sc)) a.push('the nurse continues the same action naturally, the camera slowly moves to a new angle'); sc.shots = a; sc.shot = a[0]; });
  },
  async make(P, onStep) {
    await this.shots(P);
    const need = [];
    for (let i = 0; i < P.scenes.length; i++) {
      const sc = P.scenes[i]; if (sc.kind === 'image' && sc.img) continue; const L = livesOf(sc), ps = sc.livePs || [sc.liveP];
      for (let k = 0; k < shotsOf(sc).length; k++) if (!L[k] || ps[k] !== hash(this.prompt(P, sc, i, k)) || !(await DB.get(L[k], 'img'))) need.push([i, k]);
    }
    let ok = 0;
    for (let n = 0; n < need.length; n++) { onStep && onStep(n + 1, need.length); const [i, k] = need[n]; if (await this.one(P, P.scenes[i], i, false, k)) { ok++; save(); } }
    return { need: need.length, ok };
  }
};
/* ============================== كرتون (Ahmed: «حركات كرتونية أخف من الفيديوهات الحقيقية… والكلام بيغطي على الصور») ==============================
   شخصية كرتون مرسومة بالكود (صفر نت) بتتكلم وبقها ماشي مع الصوت، جنبها سبورة فيها الرسمة والنقط، والكلام في فقاعة جنبها مش فوق الصورة.
   الرسمة اللي على السبورة (اختياري): صورة كرتون صغيرة لكل مشهد من Pollinations (640×480 ≈ ٤٠–٨٠ كيلو، مرة واحدة وتتحفظ). */
/* أوضة المريض (Ahmed: «الفيديو يمشي على الكلام اللي بيتقال: يروح لأوضة فيها مريض على السرير، والأعراض تحصل قدامك») */
const FX = {
  neck_swell: 'الغدة/الرقبة', tremor: 'رعشة', fast_pulse: 'نبض سريع', slow_pulse: 'نبض بطيء', heat: 'حر وعرق', fever: 'سخونية', cold: 'برد',
  pain: 'ألم', pain_head: 'صداع', pain_chest: 'ألم في الصدر', pain_belly: 'ألم في البطن', dizzy: 'دوخة', tired: 'تعب ونوم', cough: 'كحة',
  breathless: 'نهجان', eyes_bulge: 'عين جاحظة', weight_loss: 'وزن بينزل', weight_gain: 'وزن بيزيد', thirst: 'عطش', bp_high: 'ضغط عالي',
  bp_low: 'ضغط واطي', sugar_high: 'سكر عالي', sugar_low: 'سكر واطي', anxious: 'قلق وعصبية', nausea: 'غثيان', itch: 'حكة', confusion: 'لخبطة',
  coma: 'غيبوبة (مش واعي)', swollen: 'وش منفوخ', oxygen: 'أكسجين',
  check_pulse: 'الممرض بيقيس النبض', listen: 'بيسمع بالسماعة', injection: 'حقنة', pills: 'دوا', iv: 'محلول', warm: 'تدفية (بطانية)', emergency: 'طوارئ (إنذار)', better: 'اتحسن'
};
/** اسم الحاجة اللي بتتمثّل (معروفة أو «other» = أيقونة + كلمتين بيكتبهم الذكاء الاصطناعي) */
const fxName = c => c.fx === 'other' ? ((c.emoji || '✨') + ' ' + (c.label || '')).trim() : FX[c.fx] || '';
const actKey = sc => hash('a2|' + (sc.narration || '')); // الكلام اللي الذكاء الاصطناعي قرا عليه آخر مرة
/** Ahmed: «عايز كل الفيديوهات يتعمل في الصورة زي ما مكتوب في الشرح… أنا بتكلم مع AI مش حد حافظ»:
    أي مشهد اتغيّر كلامه (أو اتعمل قبل كده بالكلمات بس) الذكاء الاصطناعي بيقراه تاني ويطلّع اللي يتمثّل */
const actStale = sc => !/title|quiz|summary|compare/.test(sc.kind) && !(sc.kind === 'image' && sc.img) && !!String(sc.narration || '').trim() && sc.actFor !== actKey(sc);
const FX_KEYS = [
  ['tremor', /رعش|رجف|بتترعش|بيترعش|tremor|shak(ing|y)/],
  ['fast_pulse', /(النبض|نبض|ضربات القلب)[^.،,]{0,20}(سريع|بسرع|عالي)|سرعة (في )?(النبض|ضربات)|خفقان|tachycard|palpitation|(fast|rapid|racing) (heart|pulse)/],
  ['slow_pulse', /(النبض|نبض|ضربات القلب)[^.،,]{0,20}(بطي|واطي)|bradycard|slow (heart|pulse)/],
  ['heat', /(مش طايق|ميستحملش|متستحملش|مش مستحمل)[^.،,]{0,15}(الحر|التكييف|الحرار)|محرور|بيعرق|بتعرق|عرقان|عرق كتير|heat intolerance|sweat/],
  ['fever', /سخوني|سخن|حمى|حرار[ةه] (عالي|مرتفع)|fever|pyrex/],
  ['coma', /غيبوب|فاقد الوعي|فقد الوعي|مش واعي|وعيه (مش|راح|ضعيف|بيقل)|وعيها (مش|راح|ضعيف|بيقل)|مغمى|coma\b|unconscious|unrespons/],
  ['cold', /(مش طايق|ميستحملش|متستحملش)[^.،,]{0,15}البرد|بردان|بتبرد|ساقع|انخفاض (في )?(درج[ةه] )?الحرار|hypotherm|cold intolerance|chills/],
  ['swollen', /منفوخ|منتفخ|وش[ه]? (وارم|متورم)|تورم (في )?الوش|ميكسيديما|الوذم[ةه] المخاطي|myxedema|myxoedema|puffy face|facial (swelling|edema)/],
  ['oxygen', /[أا]كسجين|تنفس صناعي|جهاز تنفس|oxygen|ventilat|intubat/],
  ['pain_head', /صداع|وجع (في )?(الراس|الدماغ)|headache/],
  ['pain_chest', /(^|\s)(ال)?([أا]لم|وجع) (في )?(الصدر|صدر)|chest pain/],
  ['pain_belly', /(^|\s)(ال)?([أا]لم|وجع|مغص) (في )?(البطن|بطن|المعد)|abdominal pain|stomach ache/],
  ['pain', /(^|\s)(ب?ال)?[أا]لم($|[\s،,.])|وجع|بيتوجع|بتتوجع|\bpain/],
  ['dizzy', /دوخ|دايخ|دوار|dizz|vertigo/],
  ['tired', /تعبان|خمول|[إا]رهاق|نعسان|fatigue|tired|letharg/],
  ['cough', /كحة|سعال|بيكح|بتكح|cough/],
  ['breathless', /نهجان|بينهج|بتنهج|ضيق (في )?(التنفس|النفس)|صعوبة في التنفس|short(ness)? of breath|dyspn/],
  ['eyes_bulge', /جحوظ|جاحظ|عين(ين|يها|يه)? (بارز|طالع|جاحظ)|exophthalm|bulging eye/],
  ['neck_swell', /الغد[ةه]|غد[ةه] |تضخم|الرقب[ةه]|goit|thyroid|neck swelling/],
  ['weight_loss', /(وزن)[^.،,]{0,14}(بيقل|بينزل|نزل|قل|بيخس)|بيخس|نحاف|weight loss|losing weight/],
  ['weight_gain', /(وزن)[^.،,]{0,14}(بيزيد|زاد|يزيد)|سمن|weight gain/],
  ['thirst', /عطش|بيشرب مي[اه] كتير|thirst|polydips/],
  ['bp_high', /(الضغط|ضغط)[^.،,]{0,14}(عالي|مرتفع|بيعلى)|hypertens|high blood pressure/],
  ['bp_low', /(الضغط|ضغط)[^.،,]{0,14}(واطي|منخفض|بيوطى)|hypotens|low blood pressure/],
  ['sugar_high', /(السكر|سكر)[^.،,]{0,14}(عالي|مرتفع)|hyperglyc/],
  ['sugar_low', /(السكر|سكر)[^.،,]{0,14}(واطي|منخفض)|hypoglyc/],
  ['anxious', /قلق|عصبي|متوتر|توتر|anxi|nervous|irritab/],
  ['nausea', /غثيان|ترجيع|قيء|بترجع|بيرجع|nausea|vomit/],
  ['itch', /حك[ةه]|هرش|طفح|itch|rash/],
  ['confusion', /تشوش|لخبط|مش مركز|confus/],
  ['check_pulse', /(نقيس|بنقيس|قيس|قياس) (ال)?نبض|check (the |her |his )?pulse/],
  ['listen', /سماع[ةه]|بنسمع|نسمع|listen|auscult/],
  ['injection', /حقن|[إا]بر[ةه]|[أا]نسولين|inject|insulin/],
  ['pills', /دوا|أقراص|اقراص|حبوب|برشام|هرمون|ثيروكسين|ليفوثيروكسين|levothyrox|thyrox|hormone|medication|tablet|pill/],
  ['iv', /محلول|محاليل|كانيول|كانيولا|(في |على |ع |ف )ال?وريد|بالوريد|وريدي|جلوكوز|ملح[ةه]? (في|بال)|\biv\b|drip|cannula|infusion|fluids/],
  ['warm', /[نتي]?دف[ّ]?[يىئ]|تدفئ|بطاني[ةه]|[نت]غط[يّ]|نغطيه|نغطيها|rewarm|warm(ing)? (him|her|the patient|up)|blanket|heater/],
  ['emergency', /طوار[ئىي]|[إا]سعاف|حالة (خطيرة|حرجة)|خطر على حياته|emergency|critical|life.threat/],
  ['better', /اتحسن|بقى [أا]حسن|بقت [أا]حسن|improv|feels better/]
];
const NEAR_FX = new Set(['check_pulse', 'listen', 'injection', 'iv', 'warm']);
/** المشهد ده سبورة ولا أوضة مريض؟ (sc.place من الذكاء الاصطناعي أو من المحرر، وإلا من الكلام) */
function placeOf(sc) {
  if (sc.place === 'room' || sc.place === 'board') return sc.place;
  if (/title|quiz|summary|compare|image/.test(sc.kind)) return 'board';
  return /المريض|مريض|العيان|سرير|patient|bedside|\bbed\b/i.test(sc.narration || '') ? 'room' : 'board';
}
function patientOf(sc) {
  if (/^(f|m|old_f|old_m)$/.test(sc.patient || '')) return sc.patient;
  const n = sc.narration || ''; const f = /المريض[ةه]|مريض[ةه]|عندها|ست |she |her |woman|lady/i.test(n);
  return (/عجوز|مسن|كبير[ةه]? في السن|elderly|old (man|woman)/i.test(n) ? 'old_' : '') + (f ? 'f' : 'm');
}
/** الحاجات اللي هتحصل في الأوضة ووقت كل واحدة (نسبة من الكلام): من الذكاء الاصطناعي (sc.cues) وإلا من كلمات الكلام نفسه */
function cuesOf(sc) {
  const n = String(sc.narration || '').toLowerCase(), L = Math.max(1, n.length), out = [], seen = new Set();
  const add = (fx, pos, o) => { const key = fx === 'other' ? 'o:' + ((o && o.label) || '') : fx; if ((!FX[fx] && !(fx === 'other' && o && o.label)) || seen.has(key)) return false; seen.add(key);
    out.push(Object.assign({ fx, f: clamp(pos / L, 0, 0.95) }, fx === 'other' ? { emoji: o.emoji || '✨', label: o.label } : {})); return true; };
  const manual = (sc.cues && sc.cues.length) || sc.cuesNone, nn = normAr(n);
  (manual ? sc.cues || [] : []).forEach(c => { if (!c || !(FX[c.fx] || c.fx === 'other')) return; const w = normAr(c.say || ''); const pos = w ? nn.indexOf(w) : -1; const last = out.length ? out[out.length - 1].f : 0;
    if (add(c.fx, pos >= 0 ? pos * L / Math.max(1, nn.length) : Math.min(0.9, out.length ? last + 0.12 : 0.1) * L, c)) out[out.length - 1].say = c.say || ''; });
  if (!manual) FX_KEYS.forEach(([fx, re]) => { const m = n.match(re); if (m) { if (fx === 'pain' && (seen.has('pain_head') || seen.has('pain_chest') || seen.has('pain_belly'))) return; add(fx, m.index + (m[0].length - m[0].trimStart().length)); if (out[out.length - 1].fx === fx) out[out.length - 1].say = m[0].trim().split(/\s+/).slice(0, 3).join(' '); } });
  return out.sort((a, b) => a.f - b.f).slice(0, 10);
}
const TOON = {
  prompt(sc) { return 'Sharp, high quality flat vector cartoon illustration, one clear subject centered and large, simple rounded shapes, thick clean dark outlines, bright cheerful colors, plain pure white background, educational picture-book style, crisp, in focus: ' + (sc.toon || sc.heading) + '. No text, no letters, no words, no labels, no numbers, no screens, no blur.'; },
  promptOld(sc) { return 'Cute flat 2D cartoon illustration for a nursing lesson, simple rounded shapes, thick clean dark outlines, soft pastel colors, plain white background, friendly educational picture-book style: ' + (sc.toon || sc.heading) + '. No text, no letters, no words, no labels, no numbers.'; }, // الرسومات القديمة الكويسة متترسمش تاني
  /** (Ahmed: «إيه الصورة الغريبة دي، عايزين صور أحلى ومفهومة»): sc.noPic = المستخدم شال الرسمة (متترسمش تاني)،
      sc.toonNone = الذكاء الاصطناعي قال الفكرة مجرّدة ومفيش رسمة تفهّمها (قواعد، تعريفات) → الكلام ياخد السبورة كلها */
  want(sc) { return !(sc.kind === 'image' && sc.img) && sc.kind !== 'title' && placeOf(sc) !== 'room' && !sc.noPic; },
  /** رسمة باظت؟ (Pollinations ساعات بيرجّع صورة رمادي مغبّشة/فاضية بدل الرسمة): ألوان قليلة + خطوط باهتة = نرفضها */
  async looksOk(blob) {
    try {
      const bm = await createImageBitmap(blob); const c = document.createElement('canvas'); c.width = 64; c.height = 48; const x = c.getContext('2d'); x.drawImage(bm, 0, 0, 64, 48);
      const d = x.getImageData(0, 0, 64, 48).data; let col = 0, edge = 0, n = 0, dark = 0, white = 0, strong = 0; const L = [];
      for (let i = 0; i < d.length; i += 4) { const r = d[i], g = d[i + 1], b = d[i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b); L.push((r + g + b) / 3); if (mx > 40 && (mx - mn) / mx > 0.3) col++; if (mx < 70) dark++; if (mn > 215) white++; n++; }
      for (let y = 0; y < 48; y++) for (let k = 0; k < 63; k++) { const e = Math.abs(L[y * 64 + k] - L[y * 64 + k + 1]); edge += e; if (e > 45) strong++; }
      edge /= 48 * 63; strong /= 48 * 63; const colF = col / n, darkF = dark / n, whiteF = white / n;
      // (Ahmed: صور قسم الإنجليزي «غير دقيقة وغريبة»): الرسمة الكويسة = خلفية بيضا + خطوط واضحة، أو خطوط حادة كتير + ألوان.
      // الصور الرمادي/الباهتة/المغبّشة (خلفية رمادي، مفيش خطوط حادة) بتترفض
      return { ok: (whiteF >= 0.3 && strong >= 0.02) || (strong >= 0.06 && colF >= 0.3), colF, edge, darkF, whiteF, strong };
    } catch (e) { return { ok: true }; }
  },
  /** المشاهد اللي ملهاش وصف رسمة → طلب Gemini واحد */
  /** onNote اختياري: بيكتب الثواني اللي فاتت. أقصى حاجة ~٤٠ ثانية، وبعدها بنكمّل من غيره (المشاهد بتتمثّل بالكلمات والرسمة إيموجي) */
  /** (Ahmed: «أي تحميل لو وقف لما أشغّله يكمّل ميجيبش من الأول»): ١٠ مشاهد في كل طلب، وكل دفعة بتتحفظ على طول */
  async describe(P, onNote, limit = 40000) {
    const all = P.scenes.filter(sc => (this.want(sc) && !sc.toon && !sc.toonNone) || actStale(sc) || (this.want(sc) && !sc.picsAsked && !(sc.pics && sc.pics.length)));
    if (!all.length || !S.key) return;
    for (let a = 0; a < all.length; a += 10) {
      if (busy.cancelled) throw new GErr('اتلغى', 'cancel');
      const ok = await this.describe1(P, all.slice(a, a + 10), all.length > 10 ? (t => onNote && onNote(t + ' · ' + (a + 1) + '–' + Math.min(all.length, a + 10) + ' من ' + all.length)) : onNote, limit);
      save(); if (!ok) break; // جوجل اتأخر/وقع → نكمّل من غيره، والباقي يتعمل المرة الجاية
    }
  },
  async describe1(P, miss, onNote, limit) {
    try {
      const body = { contents: [{ role: 'user', parts: [{ text: toonRule() + '\nWrite toon for each of these scenes of a nursing explainer video, in order. Return JSON {"scenes":[{"toon":"...","place":"...","patient":"...","cues":[...]}, ...]} in the same order.\n' + miss.map((sc, k) => (k + 1) + '. ' + sc.heading + ' — ' + sc.narration.slice(0, 500)).join('\n') }] }],
        generationConfig: { responseMimeType: 'application/json', responseSchema: { type: 'OBJECT', properties: { scenes: { type: 'ARRAY', items: { type: 'OBJECT', properties: actSchema() } } }, required: ['scenes'] } } };
      const t0 = Date.now(); let wait = 0, timer, tick;
      const note = () => onNote && onNote('الذكاء الاصطناعي بيوصف الرسومات والمشاهد… ' + Math.round((Date.now() - t0) / 1000) + ' ث' + (wait ? ' (جوجل طالب نستنى ' + wait + ' ث)' : ''));
      if (onNote) tick = setInterval(note, 1000);
      let json;
      try {
        ({ json } = await Promise.race([G.generate(await G.textModels(), body, s2 => { wait = s2; note(); }),
          new Promise((_, rej) => { timer = setTimeout(() => rej(new GErr('بطيء', 'slow')), limit); })]));
      } finally { clearTimeout(timer); clearInterval(tick); }
      const d = JSON.parse((((json.candidates || [])[0] || {}).content || {}).parts.map(x => x.text || '').join(''));
      miss.forEach((sc, k) => { const r = (d.scenes || [])[k] || {}, stale = actStale(sc), was = !!sc.actFor, first = !sc.picsAsked; if (!r.toon && !sc.toon && placeOf(sc) !== 'room') sc.toonNone = 1;
        if (r.toon && (!sc.toon || (((stale && was) || first) && !sc.toonUser))) sc.toon = String(r.toon).trim().slice(0, 300); // الكلام اتغيّر (أو أول مرة بالقاعدة الجديدة: الرسمة = اللي بيتقال) → الرسمة كمان
        if (!sc.picsUser) sc.pics = cleanPics(r.pics); if (!r.toon && first && !sc.toonUser && placeOf(sc) !== 'room') { sc.toon = ''; sc.toonImg = ''; sc.toonNone = 1; } sc.picsAsked = 1;
        if (stale) { const a = cleanAct(r); delete a.pics; if (sc.placeUser) delete a.place; Object.assign(sc, a); sc.cuesSet = 1; delete sc.cuesNone; sc.actAsked = 1; sc.actFor = actKey(sc); } });
      return true;
    } catch (e) { if (e && e.status === 'cancel') throw e; logIt('error', 'وصف الرسومات: ' + (e && e.message || e)); onNote && onNote(e && e.status === 'slow' ? 'جوجل اتأخر، هكمّل من غير الوصف… ⏩' : 'الوصف مطلعش، هكمّل من غيره… ⏩'); return false; }
  },
  async one(P, sc, i, again, quick) {
    if (!sc.toon) return false;
    if (again) sc.toonX = Math.floor(Math.random() * 99999);
    if (!P.seed) P.seed = 1 + Math.floor(Math.random() * 99999);
    const pr = this.prompt(sc);
    for (let a = 0; a < 2; a++) { // لو طلعت مغبّشة/رمادي: رسمة تانية مرة، وبعدها الإيموجي أحسن من صورة غريبة
      const b = await LIVE.pollin(P, pr, P.seed + i * 31 + (sc.toonX || 0) + a * 7777, [640, 480], quick ? { tries: 2, timeout: 40000, wait: 4 } : {});
      if (!b) return false;
      const q = await this.looksOk(b); if (!q.ok) { logIt('note', 'رسمة المشهد ' + (i + 1) + ' طلعت مغبّشة/غريبة واترفضت'); continue; }
      sc.toonImg = await saveImage(b); sc.toonP = hash(pr); sc.toonQ = 2; delete sc.toonBad; return true;
    }
    return false;
  },
  /** رسمة زيادة j في المشهد (بتظهر لما الكلام يوصل لها)؛ متخزّنة بالـ hash بتاع وصفها، فتغيير الوصف بس هو اللي يرسم تاني */
  async pic(P, sc, i, j, again) {
    const x = (sc.pics || [])[j]; if (!x) return false; const pr = this.prompt({ toon: x.toon }), h = hash(pr);
    if (!P.seed) P.seed = 1 + Math.floor(Math.random() * 99999);
    for (let a = 0; a < 2; a++) {
      const b = await LIVE.pollin(P, pr, P.seed + i * 31 + (j + 1) * 997 + (again ? Math.floor(Math.random() * 99999) : 0) + a * 7777, [640, 480], { tries: 2, timeout: 40000, wait: 4 });
      if (!b) return false;
      if (!(await this.looksOk(b)).ok) { logIt('note', 'رسمة ' + (j + 2) + ' في المشهد ' + (i + 1) + ' طلعت مغبّشة واترفضت'); continue; }
      const key = await saveImage(b); sc.picImg = Object.assign({}, sc.picImg || {}, { [h]: key }); return true; // (بعد الـ await: رسمتين بيخلصوا مع بعض كانت واحدة بتمسح التانية)
    }
    return false;
  },
  /** بيرسم اتنين اتنين، وكل رسمة بحد أقصى ~٤٠ ثانية، والكل بحد أقصى دقيقة ونص؛ اللي مخلصش بيتعمل المرة الجاية (والمشهد بالإيموجي) */
  async make(P, onStep, onNote) {
    const need0 = P.scenes.some(sc => (this.want(sc) && !sc.toon) || actStale(sc) || (this.want(sc) && !sc.picsAsked && !(sc.pics && sc.pics.length)));
    if (need0 && S.key) { onNote && onNote('الذكاء الاصطناعي بيوصف الرسومات والمشاهد…'); await this.describe(P, onNote); }
    const need = [];
    for (let i = 0; i < P.scenes.length; i++) { const sc = P.scenes[i]; if (!this.want(sc) || !sc.toon) continue; let bl = null; if (!sc.toonImg || (sc.toonP !== hash(this.prompt(sc)) && sc.toonP !== hash(this.promptOld(sc))) || !(bl = await DB.get(sc.toonImg, 'img')) || (sc.toonQ !== 2 && !(bl instanceof Blob ? (await this.looksOk(bl)).ok : true))) need.push(i); }
    for (let i = 0; i < P.scenes.length; i++) { const sc = P.scenes[i]; if (!this.want(sc) || !sc.toon) continue; (sc.pics || []).forEach((x, j) => { if (!(sc.picImg || {})[hash(this.prompt({ toon: x.toon }))]) need.push([i, j]); }); }
    let ok = 0, done = 0, next = 0; const t0 = Date.now(), BUDGET = Math.min(240000, 90000 + need.length * 5000);
    onStep && need.length && onStep(0, need.length);
    const worker = async () => {
      while (next < need.length && Date.now() - t0 < BUDGET) {
        const i = need[next++];
        try { if (await (Array.isArray(i) ? this.pic(P, P.scenes[i[0]], i[0], i[1]) : this.one(P, P.scenes[i], i, false, true))) { ok++; save(); } } catch (e) { if (e && e.status === 'cancel') throw e; }
        done++; onStep && onStep(done, need.length);
      }
    };
    await Promise.all([worker(), worker()]);
    return { need: need.length, ok, late: need.length - done };
  }
};
function toonRule() {
  return `- CARTOON VIDEO: a friendly cartoon nurse character explains, either next to a whiteboard (place "board") or inside a cartoon PATIENT ROOM where a patient sits in bed and the symptoms are acted out while she talks (place "room"). Prefer "room" whenever the scene is about a patient case, signs and symptoms, nursing care or assessment at the bedside, and write that narration like the nurse showing the students a real patient ("بصوا على المريضة اللي في أول سرير…", "لاحظوا…"). Use "board" for the title, definitions, numbers, comparisons, quiz and summary.
  An unconscious patient (coma, fainting) MUST get fx "coma" (eyes closed, not moving) and never fx that need an awake patient (tremor, anxious, eyes_bulge…).
  For EVERY scene write: place; patient = "f" | "m" | "old_f" | "old_m" (who is in the bed, room scenes only); cues = for room scenes, 2–10 things to act out IN THE ORDER they are said, each {say: the exact 1–4 words of the narration where it should start, fx: one of ${Object.keys(FX).join(', ')}, other} (board scenes: empty). Act out EVERYTHING the narration says happens to the patient or is done for the patient (every sign, symptom, test, measurement and treatment), in the same order, like a director reading the script — not only famous keywords. Use the matching fx when one exists; for anything else use fx "other" with emoji (one emoji that shows it) and label (2–3 Arabic words, e.g. 🩸 تحليل دم, 🌡️ قياس الحرارة, 🧪 عينة بول, 📋 تاريخ مرضي).;
  toon = one short English description (8–20 words) of ONE simple, concrete, instantly recognizable cartoon drawing for the whiteboard that shows EXACTLY what the narration is saying at the start of the scene (the same thing, the same action, the same body part, the same tool — not a general picture of the topic) (a real object, person, body part or action, e.g. "a nurse holding a blood pressure cuff"), never with text/letters/numbers/screens. If the idea is abstract (grammar, word classes, definitions, rules, lists of terms, "why we study X") and no concrete drawing would really help a student understand, set toon = "" (no drawing; the text then uses the whole board). In language/grammar lessons draw ONLY the concrete examples the narration names (e.g. "a cat", "a fork and a car", "a man running") — never the grammar idea itself; when in doubt, toon = "". A strange or unclear picture is worse than no picture.
  pics = when the narration later moves on to ANOTHER concrete thing that a picture would explain (a different organ, tool, step, sign or action), 0–2 more drawings in order: {say: the exact 1–4 words of the narration where that new thing is said, toon: the drawing (same rules as toon)}. The board picture changes to it at that moment, so the picture always matches what is being said. Do not repeat the first drawing; empty when the scene talks about one thing. Keep on-screen items very short (keywords, ≤ 6 words) because the character says the details.`;
}
/** (Ahmed: «علّم التطبيق إن الصور على حسب الكلام اللي بيتقال»): رسومات زيادة في نفس المشهد، كل واحدة بتظهر لما الكلام يوصل لـ say */
function cleanPics(a) { return Array.isArray(a) ? a.filter(x => x && String(x.toon || '').trim()).map(x => ({ say: String(x.say || '').trim().slice(0, 60), toon: String(x.toon).trim().slice(0, 300) })).slice(0, 3) : []; }
/** الرسومات اللي هتتعرض بالترتيب: [{key, f}] (f = مكانها في الكلام 0..1) */
function picsAt(sc, imgs) {
  if (sc.noPic) return [];
  const out = sc.toonImg && (!imgs || imgs[sc.toonImg]) ? [{ key: sc.toonImg, f: 0 }] : [], P2 = sc.pics || [], nn = normAr(String(sc.narration || '').toLowerCase()), L = Math.max(1, nn.length);
  P2.forEach((x, j) => { const key = (sc.picImg || {})[hash(TOON.prompt({ toon: x.toon }))]; if (!key || (imgs && !imgs[key])) return;
    const w = normAr(String(x.say || '').toLowerCase()), pos = w ? nn.indexOf(w) : -1; out.push({ key, f: pos > 0 ? pos / L : (j + 1) / (P2.length + 1) }); });
  return out.sort((a, b) => a.f - b.f);
}
function actSchema() { return { toon: { type: 'STRING' }, pics: { type: 'ARRAY', items: { type: 'OBJECT', properties: { say: { type: 'STRING' }, toon: { type: 'STRING' } } } }, place: { type: 'STRING', enum: ['room', 'board'] }, patient: { type: 'STRING', enum: ['f', 'm', 'old_f', 'old_m'] }, cues: { type: 'ARRAY', items: { type: 'OBJECT', properties: { say: { type: 'STRING' }, fx: { type: 'STRING', enum: Object.keys(FX).concat('other') }, emoji: { type: 'STRING' }, label: { type: 'STRING' } } } } }; }
function cleanAct(s) {
  return { pics: cleanPics(s.pics), place: s.place === 'room' || s.place === 'board' ? s.place : '', patient: /^(f|m|old_f|old_m)$/.test(s.patient || '') ? s.patient : '',
    cues: Array.isArray(s.cues) ? s.cues.filter(c => c && (FX[c.fx] || (c.fx === 'other' && c.label))).map(c => Object.assign({ say: String(c.say || '').slice(0, 60), fx: c.fx }, c.fx === 'other' ? { emoji: [...String(c.emoji || '✨')].slice(0, 3).join(''), label: String(c.label).slice(0, 26) } : {})).slice(0, 10) : [] };
}
const TOON_T = { name: 'كرتون', bg1: '#FFF4DE', bg2: '#FFE3C4', acc: '#FF7A45', acc2: '#16A394', text: '#23213A', sub: 'rgba(35,33,58,.72)', card: 'rgba(35,33,58,.05)', cardLine: 'rgba(35,33,58,.14)', dot: 'rgba(0,0,0,.04)', light: true };
function liveRule(who) {
  return `- LIVE VIDEO: the video is told by a real-looking ${who === 'm' ? 'male' : 'female'} NURSE who walks through a hospital: teaching nursing students, walking the ward with other nurses, entering patients' rooms and explaining at the bedside, showing equipment, checking monitors. For EVERY scene write shots = a list of CONSECUTIVE camera shots (one per ~${SHOT_SEC} seconds of that scene's narration ≈ one per 12 spoken words, 1–6 shots) that together show ONE continuous real action following what the narration says, in order, each shot continuing exactly where the previous one ended (e.g. 1: the nurse walks with two students toward room 4; 2: she knocks and enters, greeting the patient; 3: she checks the patient's IV line while explaining). Each shot = English, 12–35 words, one realistic moment in a fitting place (skills lab, ward corridor, patient room, nurses station, ICU…). Vary angles between shots (wide, medium, close-up of hands/equipment). Never describe the nurse's face/clothes (added automatically), never ask for text, letters, labels or diagrams. The narration may speak like a nurse guiding the students ("come with me to the patient's room…").`;
}
/* ---------- فهّمني يحرّك الصور لوحده (Ahmed: «ما تخلي فهّمني يعمل الحاجات دي») ----------
   Kling/Hailuo/Veo مفيهمش API ببلاش، فبنستخدم موديلات «صورة ← فيديو» المجانية على Hugging Face (Wan / LTX-Video…):
   نفس فكرة الصوت المجاني: قائمة معروفة + بحث عن اللي شغال دلوقتي، ولو موديل وقع ننقل للي بعده. صورة المشهد (sc.live) = أول لقطة. */
const VID = {
  CANDS: ['zerogpu-aoti/wan2-2-fp8da-aoti-faster', 'multimodalart/wan2-1-fast', 'Lightricks/ltx-video-distilled', 'Lightricks/LTX-Video-Playground', 'Wan-AI/Wan-2.2-5B', 'r3gm/wan2-2-fp8da-aoti-preview'],
  disc: null, bad: new Set(), why: {},
  async discover() {
    if (this.disc) return this.disc;
    try { const c = JSON.parse(localStorage.getItem('fahhemny_viddisc') || 'null'); if (c && Date.now() - c.t < 6 * 3600e3 && c.ids.length) return (this.disc = c.ids); } catch (e) { }
    const qs = ['image to video', 'image-to-video', 'i2v', 'wan2', 'wan 2.2', 'ltx-video', 'animate image', 'framepack', 'img2vid'], found = new Map(), skip = /text-to-image|upscal|lipsync|lip-sync|tts|music|audio|caption/i;
    await Promise.all(qs.map(async q => {
      try {
        const r = await Promise.race([fetch('https://huggingface.co/api/spaces?search=' + encodeURIComponent(q) + '&sort=likes&direction=-1&limit=30&expand[]=runtime&expand[]=sdk&expand[]=likes'), sleep(15000).then(() => null)]);
        if (!r || !r.ok) return; const arr = await r.json(); if (!Array.isArray(arr)) return;
        arr.forEach(x => { const id = x && x.id; if (!id || skip.test(id)) return; const st = x.runtime && x.runtime.stage; if (st && !/^RUNNING/.test(st)) return; if (x.sdk && x.sdk !== 'gradio') return; found.set(id, Math.max(found.get(id) || 0, (x.likes || 0) + (/wan|ltx|i2v|image.?to.?video/i.test(id) ? 5000 : 0))); });
      } catch (e) { }
    }));
    const ids = [...found.entries()].sort((a, b) => b[1] - a[1]).map(x => x[0]).slice(0, 40);
    if (ids.length) try { localStorage.setItem('fahhemny_viddisc', JSON.stringify({ t: Date.now(), ids })); } catch (e) { }
    return (this.disc = ids);
  },
  list() { return this.CANDS.concat(this.disc || []).filter((x, i, a) => a.indexOf(x) === i && !this.bad.has(x)); },
  _api: {},
  async api(sp) {
    if (this._api[sp]) return this._api[sp];
    const host = HF.hostOf(sp);
    for (const pre of ['/gradio_api', '']) {
      const r = await Promise.race([fetch(host + pre + '/info', { headers: HF.hdr() }).catch(() => null), sleep(25000).then(() => null)]); if (!r || !r.ok) continue;
      const info = await r.json().catch(() => null); if (!info) continue;
      const eps = Object.entries(info.named_endpoints || {}).filter(([, e]) => (e.parameters || []).some(p => /image/i.test(p.component || '')) && (e.returns || []).some(p => /video/i.test(p.component || '')));
      if (!eps.length) throw new GErr('مش موديل تحريك صور', 'vbad');
      const sc = n => (/i2v|image.?to.?video/i.test(n) ? 3 : 0) + (/generate|infer|predict|run|video/i.test(n) ? 1 : 0) - (/t2v|text.?to/i.test(n) ? 3 : 0);
      eps.sort((a, b) => sc(b[0]) - sc(a[0]));
      return (this._api[sp] = { host, pre, name: eps[0][0].replace(/^\//, ''), params: eps[0][1].parameters });
    }
    throw new GErr('مردّش', 'vbad');
  },
  findUrl(o) {
    if (!o) return null; if (typeof o === 'string') return /\.(mp4|webm|mov)(\?|$)/i.test(o) ? o : null;
    if (Array.isArray(o)) { for (const x of o) { const u = this.findUrl(x); if (u) return u; } return null; }
    if (typeof o === 'object') { if (o.video) { const u = this.findUrl(o.video); if (u) return u; } if (o.url || o.path) return o.url || o.path; for (const k in o) { const u = this.findUrl(o[k]); if (u) return u; } }
    return null;
  },
  async once(sp, img, prompt) {
    const a = await this.api(sp);
    const fd = new FormData(); fd.append('files', img, 'scene.jpg');
    const ur = await fetch(a.host + a.pre + '/upload', { method: 'POST', body: fd, headers: HF.hdr() }); if (!ur.ok) throw new GErr('upload ' + ur.status, 'vbad');
    const file = { path: (await ur.json())[0], orig_name: 'scene.jpg', meta: { _type: 'gradio.FileData' } };
    let usedText = false;
    const data = a.params.map(p => {
      const c = p.component || '', lbl = (p.label || p.parameter_name || '') + '', def = p.parameter_has_default ? p.parameter_default : null;
      if (/image/i.test(c)) return /end|last|tail/i.test(lbl) ? def : file;
      if (/textbox/i.test(c)) { if (/neg/i.test(lbl) || usedText) return def != null ? def : ''; usedText = true; return prompt; }
      if (/checkbox/i.test(c)) return def != null ? def : false;
      return def;
    });
    const r = await fetch(a.host + a.pre + '/call/' + a.name, { method: 'POST', headers: HF.hdr({ 'Content-Type': 'application/json' }), body: JSON.stringify({ data }) });
    if (!r.ok) throw new GErr('call ' + r.status, 'vbad');
    const { event_id } = await r.json();
    const ev = await Promise.race([fetch(a.host + a.pre + '/call/' + a.name + '/' + event_id, { headers: HF.hdr() }).then(x => x.text()), sleep(8 * 60000).then(() => '')]);
    if (!ev) throw new GErr('طوّل أوي', 'vbad');
    if (/event:\s*error/.test(ev)) throw new GErr(/quota|zerogpu|gpu/i.test(ev) ? 'الحصة' : 'وقع', 'vbad', { gpu: /quota|zerogpu|gpu/i.test(ev) });
    const m = ev.match(/event:\s*complete\s*\ndata:\s*(.*)/); if (!m) throw new GErr('مرجعش فيديو', 'vbad');
    let url = this.findUrl(JSON.parse(m[1])); if (!url) throw new GErr('مرجعش فيديو', 'vbad');
    if (!/^https?:/.test(url)) url = a.host + a.pre + '/file=' + url;
    const vr = await fetch(url, { headers: HF.hdr() }); if (!vr.ok) throw new GErr('file ' + vr.status, 'vbad');
    const b = await vr.blob(); if (b.size < 20000) throw new GErr('فيديو فاضي', 'vbad'); return b;
  },
  /** يحرّك مشهد واحد لقطة لقطة: اللقطة الأولى من صورة المشهد، وكل لقطة بعدها من آخر فريم في اللي قبلها (حركة متصلة).
      بيكمّل من مكان ما وقف. false = فيه لقطة محدش من الموديلات نفعها دلوقتي */
  async one(P, sc, i, onWait) {
    if (shotsOf(sc).filter(Boolean).length < needShots(P, sc)) { onWait && onWait('بيقسّم المشهد للقطات…'); await LIVE.shots(P); save(); }
    const n = shotsOf(sc).length; await this.discover();
    for (let k = 0; k < n; k++) {
      const C = clipsOf(sc); if (C[k] && await DB.get(C[k], 'img')) continue;
      const tag = n > 1 ? 'لقطة ' + (k + 1) + ' من ' + n + ': ' : '';
      let img = null;
      if (k && C[k - 1]) { const pb = await DB.get(C[k - 1], 'img'); if (pb) img = await lastFrame(pb); }
      if (!img) {
        const L = livesOf(sc);
        if (!L[k] || !(await DB.get(L[k], 'img'))) { onWait && onWait(tag + 'بيعمل الصورة الأول…'); if (!(await LIVE.one(P, sc, i, false, k))) return false; }
        img = await DB.get(livesOf(sc)[k], 'img');
      }
      const prompt = LIVE.clipPrompt(P, sc, i, k); let done = false;
      for (const sp of this.list()) {
        if (busy.cancelled) throw new GErr('اتلغى', 'cancel');
        onWait && onWait(tag + 'بيحرّكها بـ ' + sp.split('/')[1] + '… (دقيقة أو اتنين)');
        try { const b = await this.once(sp, img, prompt); const key = 'clip_' + uid(); await DB.put(key, b, 'img'); setShotArr(sc, 'clips', k, key); sc.clipAI = 1; save(); done = true; break; }
        catch (e) { if (e && e.status === 'cancel') throw e; this.bad.add(sp); this.why[sp] = (e && e.message) || 'وقع'; delete this._api[sp]; }
      }
      if (!done) return false;
    }
    return true;
  },
  /** أهم المشاهد للحركة: اللي فيها مريض/مشي/فحص، من غير العنوان والسؤال والملخص */
  pick(P, mode) {
    const idx = P.scenes.map((sc, i) => i).filter(i => { const sc = P.scenes[i]; return !clipsDone(sc) && !(sc.kind === 'image' && sc.img); });
    if (mode === 'all') return idx;
    const score = i => { const sc = P.scenes[i]; return (/patient|bedside|walk|corridor|ward|examin|check|monitor/i.test(shotsOf(sc).join(' ')) ? 2 : 0) - (/title|quiz|summary/.test(sc.kind) ? 3 : 0); };
    return idx.sort((a, b) => score(b) - score(a) || a - b).slice(0, 3).sort((a, b) => a - b);
  },
  async make(P, idx, onStep) {
    this.bad.clear(); let ok = 0, n = 0;
    for (const i of idx) {
      n++; if (!this.list().length && this.disc) break; // كل الموديلات وقعت في المرة دي → نكمّل بالصور
      if (await this.one(P, P.scenes[i], i, t => onStep && onStep(n, idx.length, i, t))) ok++;
    }
    return { ok, n: idx.length };
  }
};
/** Ahmed: «من جوّه السلايد أظبط الصوت يبقى زي اللي قبله، من غير ما أدوس اعمل الفيديو»: بيسجّل الصوت الناقص بس
    (ولو الفيديو كله يدخل في طلب واحد بيسجّل كل المشاهد مع بعض علشان النبرة تبقى واحدة). again = سجّل الكل من جديد. */
async function voiceNow(P, again) {
  if (P.voice === 'none') { toast('الفيديو ده من غير صوت (غيّره من تاب 🎙️ الصوت)'); return false; }
  if (P.voice === 'rec') { toast('ده صوتك انت: سجّل المشهد تاني من «🎙️ سجّل بصوتك»'); return false; }
  if (P.voice.startsWith('g:') && !S.key) { toast('محتاج مفتاح Gemini من الإعدادات ⚙️'); return false; }
  actx(); if (again) P.revoice = 1;
  busy.cancelled = false; busy.show('بيسجّل الصوت… 🎙️', 'كل المشاهد مع بعض علشان النبرة تبقى واحدة', 0, true);
  try { await prepareAudio(P); P.t = Date.now(); save(); busy.hide(); return true; }
  catch (e) { delete P.revoice; busy.hide(); if (!e || e.status !== 'cancel') errorMsg(e); return false; }
}
/** Ahmed: «زرار أختار المشهد اللي حابب أشوفه وهو بيتحرك قبل ما أعمل الفيديو كله»: المشهد لوحده في شاشة صغيرة
    (الصورة/المقطع + النقاط + الترجمة، والصوت لو اتعمل قبل كده)، من غير ما يعمل الفيديو كله ولا يصرف حصة */
async function previewScene(P, i) {
  const sc = P.scenes[i]; if (!sc) return; ASK.focus = i;
  const a = P.voice === 'none' ? null : await DB.get(audioKey(sc, P.voice, P.lang, P.vstyle || ''));
  const tmp = Object.assign({}, P, { scenes: [sc], brand: false });
  await fontsReady(); const TL = buildTimeline(tmp, [a || null], null); const imgs = await loadImgs(tmp);
  const d = document.createElement('div'); d.className = 'ovl'; document.body.appendChild(d);
  const nc = clipsOf(sc).filter(k => imgs[k] && imgs[k].videoWidth).length, ns = Math.max(1, shotsOf(sc).length);
  const has = nc ? '🎥 ' + nc + ' من ' + ns + ' لقطات متحرّكة' : (P.live && livesOf(sc)[0]) ? '🖼️ ' + livesOf(sc).filter(Boolean).length + ' صور (لسه متحرّكش)' : '📝 الشكل العادي';
  d.innerHTML = `<div class="ovl-box"><div class="row" style="justify-content:space-between;align-items:center"><b>المشهد ${i + 1}: ${esc(sc.heading || '')}</b><button class="icon-btn" id="pvx" aria-label="اقفل">✕</button></div>
    <canvas id="pvc" style="width:100%;border-radius:12px;background:#000;margin:8px 0"></canvas>
    <div class="row"><button class="btn sm" id="pvp">⏸️ وقّف</button><button class="btn ghost sm" id="pvr">🔁 من الأول</button></div>
    <p class="note">${has}${a || P.voice === 'none' ? '' : ' · من غير صوت لسه'}</p>
    ${P.voice !== 'none' && P.voice !== 'rec' ? `<button class="btn ${a ? 'ghost ' : ''}sm" id="pvv" type="button" style="width:100%;margin-bottom:8px">${a ? '🔄 الصوت مختلف عن الباقي؟ سجّله تاني مع كل المشاهد' : '🔊 سجّل الصوت دلوقتي (بنفس صوت الباقي)'}</button>` : ''}
    <div class="row" id="pvact">${P.scenes.length > 1 ? `<button class="btn ghost sm grow" id="pvprev"${i ? '' : ' disabled'}>→ اللي قبله</button><button class="btn ghost sm grow" id="pvnext"${i < P.scenes.length - 1 ? '' : ' disabled'}>اللي بعده ←</button>` : ''}</div></div>`;
  const pl = new Player($('#pvc', d), tmp, TL, (t, end) => { if (end) $('#pvp', d).textContent = '▶️ شغّل'; }, imgs);
  pl.play(0);
  let closed = false; const close = () => { if (closed) return; closed = true; pl.destroy(); pl.R.pauseClips(); d.remove(); };
  const unback = backClose(close); const done = () => { unback(); close(); };
  $('#pvx', d).onclick = done;
  $('#pvp', d).onclick = () => { if (pl.playing) { pl.pause(); $('#pvp', d).textContent = '▶️ شغّل'; } else { pl.play(); $('#pvp', d).textContent = '⏸️ وقّف'; } };
  $('#pvr', d).onclick = () => { pl.play(0); $('#pvp', d).textContent = '⏸️ وقّف'; };
  const nav = k => { done(); setTimeout(() => previewScene(P, k), 80); };
  const vv = $('#pvv', d); if (vv) vv.onclick = async () => { done(); if (await voiceNow(P, !!a)) { toast('✅ الصوت اتسجّل، وبيتحفظ للفيديو', 3000); previewScene(P, i); } };
  const pv = $('#pvprev', d), nx = $('#pvnext', d); if (pv) pv.onclick = () => nav(i - 1); if (nx) nx.onclick = () => nav(i + 1);
}
/** «▶️ شغّل الكل» (Ahmed: «أشوف كله مع بعض»): كل المشاهد ورا بعض من غير ما يعمل الفيديو (الصوت اللي اتعمل قبل كده بيشتغل، والباقي من غير صوت) */
async function previewAll(P, from = 0) {
  const segs = []; for (const sc of P.scenes) segs.push(P.voice === 'none' ? null : (await DB.get(audioKey(sc, P.voice, P.lang, P.vstyle || ''))) || null);
  const tmp = Object.assign({}, P, { brand: false });
  await fontsReady(); const TL = buildTimeline(tmp, segs, null); const imgs = await loadImgs(tmp);
  const d = document.createElement('div'); d.className = 'ovl'; document.body.appendChild(d);
  const nA = segs.filter(Boolean).length, n = P.scenes.length;
  d.innerHTML = `<div class="ovl-box"><div class="row" style="justify-content:space-between;align-items:center"><b id="pvt"></b><button class="icon-btn" id="pvx" aria-label="اقفل">✕</button></div>
    <canvas id="pvc" style="width:100%;border-radius:12px;background:#000;margin:8px 0"></canvas>
    <input type="range" id="pvbar" min="0" max="${TL.total.toFixed(1)}" step="0.1" value="0" style="width:100%">
    <div class="row"><button class="btn sm" id="pvp">⏸️ وقّف</button><button class="btn ghost sm" id="pvr">🔁 من الأول</button></div>
    <p class="note">كل المشاهد ورا بعض (${n}) · ${nA === n ? '🔊 بالصوت' : nA ? '🔊 ' + nA + ' من ' + n + ' مشاهد بالصوت (الباقي بيتعمل مع الفيديو)' : 'من غير صوت لسه (الصوت بيتعمل مع الفيديو)'}</p>
    <div class="row"><button class="btn ghost sm grow" id="pvprev">→ المشهد اللي قبله</button><button class="btn ghost sm grow" id="pvnext">المشهد اللي بعده ←</button></div></div>`;
  const cur = t => { let k = 0; TL.scenes.forEach((S1, j) => { if (t >= S1.start - 0.01) k = j; }); return k; };
  let last = -1, drag = false; const title = t => { const k = cur(t); if (k !== last) { last = k; ASK.focus = k; $('#pvt', d).textContent = 'المشهد ' + (k + 1) + ' من ' + n + ': ' + (P.scenes[k].heading || ''); } };
  const pl = new Player($('#pvc', d), tmp, TL, (t, end) => { title(t); if (!drag) $('#pvbar', d).value = t; if (end) $('#pvp', d).textContent = '▶️ شغّل'; }, imgs);
  const go = t => { pl.play(Math.max(0, t)); $('#pvp', d).textContent = '⏸️ وقّف'; title(t); };
  go(TL.scenes[from] ? TL.scenes[from].start : 0);
  let closed = false; const close = () => { if (closed) return; closed = true; pl.destroy(); pl.R.pauseClips(); d.remove(); };
  const unback = backClose(close); $('#pvx', d).onclick = () => { unback(); close(); };
  $('#pvp', d).onclick = () => { if (pl.playing) { pl.pause(); $('#pvp', d).textContent = '▶️ شغّل'; } else { pl.play(); $('#pvp', d).textContent = '⏸️ وقّف'; } };
  $('#pvr', d).onclick = () => go(0);
  const bar = $('#pvbar', d); bar.oninput = () => { drag = true; title(+bar.value); }; bar.onchange = () => { drag = false; go(+bar.value); };
  $('#pvprev', d).onclick = () => { const k = cur(pl.time ? pl.time() : 0); go(TL.scenes[Math.max(0, k - 1)].start); };
  $('#pvnext', d).onclick = () => { const k = cur(pl.time ? pl.time() : 0); if (k < n - 1) go(TL.scenes[k + 1].start); };
}
function clipHelp() {
  const d = document.createElement('div'); d.className = 'ovl'; document.body.appendChild(d);
  d.innerHTML = `<div class="ovl-box"><b>🎥 الناس تتحرك بجد (ببلاش)</b>
    <p class="note">مفيش موقع بيعمل فيديو طويل ببلاش، بس فيه مواقع بتدّي رصيد مجاني كل يوم يعمل مقاطع قصيرة (٥–١٠ ثواني) واقعية جداً. اعمل منها اللقطات المهمة، والتطبيق يركّب عليها الشرح والصوت والترجمة:</p>
    <ol class="steps" style="font-size:14px">
      <li>شغّل «🎬 شرح حي» ودوس «اعمل الفيديو» مرة، علشان كل مشهد ياخد صورة الممرضة بتاعته.</li>
      <li>في المشهد اللي عايزه يتحرك: دوس <b>💾 نزّل الصورة</b> و <b>📋 انسخ الوصف</b>.</li>
      <li>افتح <b>Kling</b> (klingai.com) أو <b>Hailuo</b> (hailuoai.video) واعمل حساب ببلاش ← <b>Image to Video</b> ← ارفع الصورة والصق الوصف ← Generate.</li>
      <li>نزّل المقطع اللي طلع، وارجع للمشهد ودوس <b>＋ ارفع مقطع</b>.</li>
      <li>دوس «اعمل الفيديو»: المقطع بيتعاد لحد ما كلام المشهد يخلص، والنقاط والترجمة فوقه.</li>
    </ol>
    <p class="note">💡 الصورة نفسها هي أول لقطة في المقطع، فالممرضة بتفضل نفس الشخص في كل المشاهد. الرصيد المجاني كل يوم يكفي كام مقطع، فاعمل المشاهد المهمة بس (دخول المريض، الفحص…).</p>
    <button class="btn" id="chx" style="width:100%">تمام</button></div>`;
  const close = () => d.remove(); const unback = backClose(close); $('#chx', d).onclick = () => { unback(); close(); };
}
function pickFile(accept) {
  return new Promise(res => { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.onchange = () => res(i.files[0] || null); i.click(); });
}
function pickImage() {
  return new Promise(res => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*';
    i.onchange = () => res(i.files[0] || null); i.click();
  });
}

/* ============================== الصوت ============================== */
let AC = null;
function actx() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: RATE }); } catch (e) { AC = new (window.AudioContext || window.webkitAudioContext)(); } }
  if (AC.state === 'suspended') AC.resume();
  return AC;
}
function b64ToBytes(b64) { const s = atob(b64); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
function pcm16ToFloat(bytes, rate) {
  const n = bytes.length >> 1; const dv = new DataView(bytes.buffer, bytes.byteOffset, n * 2); let f = new Float32Array(n);
  for (let i = 0; i < n; i++) f[i] = dv.getInt16(i * 2, true) / 32768;
  if (rate && rate !== RATE) f = resample(f, rate, RATE);
  return f;
}
function resample(f, from, to) {
  const n = Math.round(f.length * to / from); const o = new Float32Array(n); const r = from / to;
  for (let i = 0; i < n; i++) { const x = i * r, a = Math.floor(x), b = Math.min(a + 1, f.length - 1), t = x - a; o[i] = f[a] * (1 - t) + f[b] * t; }
  return o;
}
async function decodeToRate(bytes) {
  const c = actx(); const buf = await c.decodeAudioData(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  let f = buf.getChannelData(0).slice();
  if (buf.sampleRate !== RATE) f = resample(f, buf.sampleRate, RATE);
  return f;
}

/** يشيل السكوت من الأول والآخر. */
function trim(f) {
  const thr = 0.012; let a = 0, b = f.length - 1;
  while (a < b && Math.abs(f[a]) < thr) a++;
  while (b > a && Math.abs(f[b]) < thr) b--;
  a = Math.max(0, a - Math.round(RATE * 0.05)); b = Math.min(f.length, b + Math.round(RATE * 0.12));
  return f.slice(a, b);
}

/** صوت Gemini بيرجع كتلة واحدة لكذا مشهد: بنقسّمها عند فترات السكوت الأقرب للمكان المتوقّع (حسب عدد الحروف). */
/** بيقسم صوت دفعة مشاهد اتسجّلت في طلب واحد على المشاهد عند السكتات.
    (Ahmed: «الصوت بقا مش ماشي مع الكلام اللي بيقوله الممرض»): التقسيم القديم كان بيختار كل قطع لوحده → قطع غلط واحد بيزحلق
    باقي المشاهد (حتة من كلام مشهد تتسمع في اللي بعده). دلوقتي برمجة ديناميكية بتختار كل القطع مع بعض: كل جزء طول الكلام فيه
    (من غير السكتات) يناسب عدد حروفه، والقطع على السكتات الطويلة (اللي بين الفقرات). ولو جزء طلع مش مناسب → out.bad = true */
function splitBySilence(f, lens) {
  const k = lens.length; if (k === 1) return [trim(f)];
  const fr = Math.round(RATE * 0.02); const nF = Math.floor(f.length / fr); const rms = new Float32Array(nF);
  for (let i = 0; i < nF; i++) { let s = 0; for (let j = i * fr; j < (i + 1) * fr; j++) s += f[j] * f[j]; rms[i] = Math.sqrt(s / fr); }
  const sorted = Array.from(rms).sort((a, b) => a - b); const p90 = sorted[Math.floor(sorted.length * 0.9)] || 0.1;
  const thr = Math.max(0.004, p90 * 0.08);
  const runs = []; let st = -1; const V = new Float32Array(nF + 1);
  for (let i = 0; i <= nF; i++) {
    const quiet = i < nF && rms[i] < thr; if (i < nF) V[i + 1] = V[i] + (quiet ? 0 : 1);
    if (quiet && st < 0) st = i;
    if (!quiet && st >= 0) { if (i - st >= 8 && st > 0) runs.push({ a: st, b: i, mid: Math.round((st + i) / 2), len: i - st }); st = -1; }
  }
  const total = lens.reduce((a, b) => a + b, 0) || 1, TV = V[nF] || 1;
  const part = (from, to, j) => { const v = V[to] - V[from], e = TV * lens[j] / total; if (v < e * 0.3 || v > e * 3) return Infinity; const l = Math.log(v / e); return 2 * l * l; };
  const bonus = r => Math.min(r.len, 50) / 50;
  let cuts = null, ratios = null;
  if (runs.length >= k - 1) { // D[j][r] = أقل تكلفة لو القطع رقم j على السكتة r
    const R = runs.length, D = [], Pv = [];
    for (let j = 0; j < k - 1; j++) {
      D.push(new Float64Array(R).fill(Infinity)); Pv.push(new Int32Array(R).fill(-1));
      for (let r = j; r < R; r++) {
        if (j === 0) { D[0][r] = part(0, runs[r].mid, 0) - bonus(runs[r]); continue; }
        for (let q = j - 1; q < r; q++) { if (D[j - 1][q] === Infinity) continue; const c = D[j - 1][q] + part(runs[q].mid, runs[r].mid, j); if (c < D[j][r]) { D[j][r] = c; Pv[j][r] = q; } }
        D[j][r] -= bonus(runs[r]);
      }
    }
    let best = Infinity, br = -1; for (let r = 0; r < R; r++) { const c = D[k - 2][r] + part(runs[r].mid, nF, k - 1); if (c < best) { best = c; br = r; } }
    if (br >= 0) { cuts = []; const used = []; for (let j = k - 2, r = br; j >= 0; r = Pv[j][r], j--) { cuts.unshift(runs[r].mid); used.push(runs[r].len); }
      // قطع على سكتة قصيرة وفيه سكتات أطول متسابة = الصوت مش على قد الكلام (جوجل نسي/زوّد كلام) → مش مضمون
      const top = runs.map(x => x.len).sort((x, y) => y - x)[k - 2]; if (Math.min(...used) < 0.6 * top) cuts.weak = 1; }
  }
  if (!cuts) { cuts = []; let cum = 0; for (let j = 0; j < k - 1; j++) { cum += lens[j]; let c = 0, tg = TV * cum / total; while (c < nF && V[c] < tg) c++; cuts.push(c); } }
  const edges = [0].concat(cuts, [nF]); ratios = lens.map((l, j) => (V[edges[j + 1]] - V[edges[j]]) / (TV * l / total));
  const out = []; for (let j = 0; j < k; j++) out.push(trim(f.subarray(edges[j] * fr, Math.min(f.length, edges[j + 1] * fr))));
  out.bad = !!cuts.weak || ratios.some(x => !(x > 0.6 && x < 1.65)); out.ratios = ratios;
  return out;
}

const nativeCb = {}; let nativeN = 0;
window.__fhSynth = (id, ok, data) => { const c = nativeCb[id]; if (!c) return; delete nativeCb[id]; ok ? c.res(data) : c.rej(new Error(data || 'tts')); };
function nativeSynth(text, lang, voice, style) {
  const st = VSTYLES[style || ''] || VSTYLES[''];
  return new Promise((res, rej) => {
    const id = 's' + (++nativeN); nativeCb[id] = { res, rej };
    try { NATIVE.synth(id, text, lang, voice || '', st[2], st[3]); } catch (e) { delete nativeCb[id]; rej(e); return; }
    setTimeout(() => { if (nativeCb[id]) { delete nativeCb[id]; rej(new Error('timeout')); } }, 180000);
  });
}
/** تطبيق الأندرويد: يحفظ الفيديو في Movies/Fahhemny (يبان في المعرض) على أجزاء صغيرة. */
async function nativeSave(blob, name) {
  busy.show('بيحفظ الفيديو في الموبايل… 💾', '', 0);
  try {
    if (!NATIVE.saveBegin(name, blob.type)) throw new Error('الحفظ فشل');
    const step = 768 * 1024;
    for (let o = 0; o < blob.size; o += step) {
      const b = new Uint8Array(await blob.slice(o, o + step).arrayBuffer()); let s = '';
      for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
      if (!NATIVE.saveChunk(btoa(s))) throw new Error('الحفظ فشل');
      busy.sub(Math.round(o / blob.size * 100) + '%', o / blob.size);
    }
    const where = NATIVE.saveEnd(); busy.hide();
    if (!where) throw new Error('الحفظ فشل');
    alertBox('✅ الفيديو اتحفظ في المعرض (Gallery) في فولدر ' + where);
  } catch (e) { busy.hide(); errorMsg(e); }
}
function nativeVoices() { try { return JSON.parse(NATIVE.voices() || '[]'); } catch (e) { return []; } }

/** (Ahmed: «الصوت كان قرب يكمّل، التليفون فصل، ولما رجعت عاد من الأول»): اللي اتسجّل في إعادة التسجيل كان متعلّم عليه في localStorage
    (ممكن ميلحقش يتكتب لو الموبايل فصل، أو يفشل لو المساحة مليانة). دلوقتي العلامة في IndexedDB نفسه جنب الصوت: 'rv_<id>_<voiceGen>'. */
const rvKey = P => 'rv_' + P.id + '_' + (P.voiceGen || 0);
let RVD = null; // { key, set } للمشروع اللي بيتسجّل دلوقتي
const doneRevoice = P => { delete P.revDone; if (P.revoice) { DB.del(rvKey(P)); RVD = null; delete P.revoice; P.voiceGen = (P.voiceGen || 0) + 1; } };
/** وإحنا بنعيد تسجيل الصوت: اللي اتسجّل بيتعلّم عليه، فلو وقف في النص بيكمّل من غير ما يعيده */
async function putVoice(P, k, f) { await DB.put(k, f); if (P.revoice) { if (!RVD || RVD.key !== rvKey(P)) RVD = { key: rvKey(P), set: new Set(P.revDone || []) }; RVD.set.add(k); await DB.put(RVD.key, Array.from(RVD.set)); } }
/** يجهّز صوت كل المشاهد (من الكاش لو موجود). يرجّع مصفوفة Float32Array أو null لكل مشهد. */
async function prepareAudio(P) {
  const voice = P.voice; const L = LANGS[P.lang]; const style = P.vstyle || '';
  const segs = new Array(P.scenes.length).fill(null);
  if (voice === 'none') return segs;
  const need = [];
  if (P.revoice) RVD = { key: rvKey(P), set: new Set(((await DB.get(rvKey(P))) || []).concat(P.revDone || [])) };
  for (let i = 0; i < P.scenes.length; i++) {
    const sc = P.scenes[i]; if (!sc.narration) continue;
    const k = audioKey(sc, voice, P.lang, style); const c = await DB.get(k);
    if (c && (!(P.revoice && voice !== 'rec') || RVD.set.has(k))) segs[i] = c; else need.push(i);
  }
  if (!need.length) return segs;

  if (voice === 'rec') throw new GErr('لسه مسجّلتش كلام المشهد ' + need.map(i => i + 1).join('، ') + ' بصوتك. دوس «🎙️ سجّل بصوتك»', 'rec');
  if (voice === 'hf' || voice.startsWith('el:')) { // نسخة صوتك: مشهد مشهد
    try { NATIVE && NATIVE.keepOn && NATIVE.keepOn(true); } catch (e) { } // الشاشة متطفيش وهو بيدوّر على موديل
    try { for (let n = 0; n < need.length; n++) {
      if (busy.cancelled) throw new GErr('اتلغى', 'cancel');
      const i = need[n]; busy.sub('بيعمل المشهد ' + (i + 1) + ' بصوتك' + (voice === 'hf' ? ' (الموديل المجاني ممكن يبطّأ)' : ''), n / need.length);
      const f = await cloneSay(P.scenes[i].narration, voice, P.lang);
      segs[i] = f; await putVoice(P, audioKey(P.scenes[i], voice, P.lang, style), f);
    } } finally { try { NATIVE && NATIVE.keepOn && NATIVE.keepOn(false); } catch (e) { } }
    doneRevoice(P); return segs;
  }

  if (voice.startsWith('p:')) {
    if (!NATIVE) throw new GErr('صوت الموبايل بيشتغل في تطبيق الأندرويد بس. اختار صوت من أصوات Gemini.', 'x');
    for (let n = 0; n < need.length; n++) {
      if (busy.cancelled) throw new GErr('اتلغى', 'cancel');
      const i = need[n]; busy.sub('بيسجّل صوت المشهد ' + (i + 1) + ' من ' + P.scenes.length, n / need.length);
      const b64 = await nativeSynth(P.scenes[i].narration, L.locale, voice.slice(2), style);
      const f = trim(await decodeToRate(b64ToBytes(b64)));
      segs[i] = f; await putVoice(P, audioKey(P.scenes[i], voice, P.lang, style), f);
    }
    doneRevoice(P); return segs;
  }

  // Gemini: نجمّع المشاهد في دفعات (كل دفعة طلب واحد) علشان الحصة المجانية صغيرة
  // (Ahmed: «سلايد ٤ الصوت متغيّر عن الباقي»): مشهد اتسجّل لوحده في طلب تاني بيطلع بنبرة مختلفة.
  // لو الفيديو كله يدخل في طلب واحد، بنعيد تسجيله كله مع بعض (نفس عدد الطلبات) علشان الصوت يبقى واحد.
  const allI = P.scenes.map((x, i) => x.narration ? i : -1).filter(i => i >= 0);
  if (need.length < allI.length && allI.length <= 12 && allI.reduce((a, i) => a + P.scenes[i].narration.length, 0) <= 2400) need.splice(0, need.length, ...allI);
  const vname = voice.slice(2);
  // حجم الجزء: ٢٤٠٠ حرف، ولو جوجل رجّع من غير صوت بنصغّره (وبيتحفظ للفيديو ده في P.ttsLim)
  const regroup = (ids, lim) => { const out = []; let g = [], len = 0; ids.forEach(i => { const l = P.scenes[i].narration.length; if (g.length && (len + l > lim || g.length >= 12)) { out.push(g); g = []; len = 0; } g.push(i); len += l; }); if (g.length) out.push(g); return out; };
  let lim = P.ttsLim || 2400; const groups = regroup(need, lim);
  const models0 = await G.ttsModels(), models = P.ttsModel && models0.includes(P.ttsModel) ? [P.ttsModel].concat(models0.filter(m => m !== P.ttsModel)) : models0; // نفس الموديل اللي سجّل قبل كده
  // (Ahmed: «الصوت مش بيتعمل وكل شوية بيعيد من الأول» — «الصوت مرجعش»): جوجل أحيانًا بيرجّع رد من غير صوت (خصوصًا مع الكلام الطويل).
  // بدل ما نقف: نجرّب الجزء تاني، ولو فضل نقسمه نصين… لحد مشهد واحد. وكل جزء بيخلص بيتحفظ (لو وقف يكمّل من مكانه).
  const queue = groups.slice(), total = need.length; let doneN = 0, gi = 0; const tries = new Map(), bad = [];
  while (queue.length) {
    if (busy.cancelled) throw new GErr('اتلغى', 'cancel');
    const grp = queue.shift(); gi++;
    const pr = doneN / total;
    busy.sub('بيسجّل الصوت… ' + doneN + ' من ' + total + ' مشهد' + (allI.length > need.length ? ' (' + (allI.length - need.length) + ' اتسجّلوا قبل كده ✅)' : ''), pr);
    const text = '### DIRECTOR\'S NOTES (do NOT read these aloud)\nLanguage: ' + L.tts + '.\nStyle: ' + (VSTYLES[style] || VSTYLES[''])[1] + '.\nKeep exactly the same voice, pitch, speed and energy from the first word to the last. Make a clear pause of about one and a half seconds between paragraphs. Speak ONLY the transcript below, exactly as written.\n\n#### TRANSCRIPT\n' +
      grp.map(i => P.scenes[i].narration).join('\n\n');
    const body = { contents: [{ parts: [{ text }] }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: vname } } } } };
    const tk = grp.join(','), n = (tries.get(tk) || 0) + 1; tries.set(tk, n);
    const ms = n > 1 ? models.slice(1).concat(models.slice(0, 1)) : models; // المحاولة التانية: موديل تاني الأول
    const { json, model } = await G.generate(ms, body, s => busy.sub('جوجل طالب نستنى شوية… ' + s + ' ث', pr));
    const cand = (json.candidates || [])[0] || {};
    const part = (cand.content || {}).parts || [];
    const inl = (part.find(p => p.inlineData) || {}).inlineData;
    if (!inl) {
      const why = (json.promptFeedback && json.promptFeedback.blockReason) || cand.finishReason || 'no audio';
      logIt('error', 'الصوت مرجعش (' + why + ') مشاهد ' + grp.map(i => i + 1).join(','));
      if (grp.length > 1) { // الجزء كبير عليه: نصّين، والباقي كمان أصغر (من غير ما نضيّع طلبات من الحصة)
        const gl = grp.reduce((a, i) => a + P.scenes[i].narration.length, 0); lim = Math.max(300, Math.min(lim, Math.floor(gl / 2))); P.ttsLim = lim;
        const h = Math.ceil(grp.length / 2); const rest = queue.splice(0).flat(); queue.push(grp.slice(0, h), grp.slice(h), ...regroup(rest, lim)); continue;
      }
      if (n < 2) { queue.unshift(grp); await sleep(1500); continue; } // مشهد واحد: نجرّبه تاني مرة بموديل تاني
      bad.push(grp[0]); doneN++; continue; // نسيبه ونكمّل الباقي، ونقول عليه في الآخر
    }
    P.ttsModel = model;
    const rm = /rate=(\d+)/.exec(inl.mimeType || ''); const bytes = b64ToBytes(inl.data);
    const f = /wav|mpeg|mp3|ogg/.test(inl.mimeType || '') ? await decodeToRate(bytes) : pcm16ToFloat(bytes, rm ? +rm[1] : RATE);
    const parts = splitBySilence(f, grp.map(i => P.scenes[i].narration.replace(/\s/g, '').length || 1));
    for (let j = 0; j < grp.length; j++) { segs[grp[j]] = parts[j]; await putVoice(P, audioKey(P.scenes[grp[j]], voice, P.lang, style), parts[j]); }
    // التقسيم مش مضمون (جزء طوله مش على قد كلامه) → نسجّل الدفعة تاني نصّين (مرة واحدة)؛ اللي اتسجّل فوق متحفظ لحد ما ييجي الأدق
    if (parts.bad && grp.length > 1 && !tries.has('s' + tk)) {
      tries.set('s' + tk, 1); logIt('note', 'تقسيم صوت المشاهد ' + grp.map(i => i + 1).join(',') + ' مش مظبوط (' + parts.ratios.map(x => x.toFixed(2)).join('/') + ') → بيسجّلهم تاني أصغر');
      const h = Math.ceil(grp.length / 2); queue.unshift(grp.slice(0, h), grp.slice(h)); continue;
    }
    doneN += grp.length; save();
  }
  if (bad.length) { save(); throw new GErr('اتسجّل صوت كل المشاهد ✅ ما عدا ' + (bad.length === 1 ? 'المشهد ' : 'المشاهد ') + bad.map(i => i + 1).join('، ') + ': جوجل مش راضي يطلّع ' + (bad.length === 1 ? 'له' : 'لهم') + ' صوت. افتح ' + (bad.length === 1 ? 'المشهد ده' : 'كل واحد') + ' وعدّل الكلام شوية (شيل الرموز والعلامات أو قصّره) ودوس «اعمل الفيديو» تاني — هيسجّل ' + (bad.length === 1 ? 'ده بس' : 'دول بس') + '.', 'x'); }
  doneRevoice(P); save();
  return segs;
}

/** صوت الجملة الأخيرة («الفيديو ده مقدّم من نيرسورا»): طلب واحد بس، وبيتحفظ ويستخدم في كل الفيديوهات. */
function outroVoice(P) { const b = BO(); const v = b.voice === 'same' ? P.voice : b.voice; return { v, style: b.voice === 'same' ? (P.vstyle || '') : b.style }; }
/** اختيارات النهاية للفيديو ده: الجملة والسطر اللي تحتها ممكن يتكتبوا لكل فيديو (P.otext / P.osub)، والباقي من BO(). */
function PBO(P) { const b = BO(); if (P && P.otext != null) b.text = P.otext; if (P && P.osub != null) b.sub = P.osub; return b; }
/** لغة صوت جملة النهاية: عربي لو مكتوبة بالعربي، وإلا لغة الفيديو */
function outroLang(P, text) { return /[\u0600-\u06FF]/.test(text || '') || !P ? 'egy' : P.lang; }
function outroKey(P) { const b = PBO(P); const o = P ? outroVoice(P) : { v: b.voice, style: b.style }; const l = outroLang(P, b.text); return 'outro_' + hash('v3|' + o.v + '#' + o.style + '|' + b.text + (l === 'egy' ? '' : '|' + l)); }
/** يسجّل جملة واحدة بصوت معيّن (Gemini أو الموبايل) ويرجّع الصوت. how = 'outro' أو 'sample'. */
async function synthText(text, v, style, lang, how, onWait) {
  const L = LANGS[lang] || LANGS.egy; const st = (VSTYLES[style] || VSTYLES[''])[1];
  if (v === 'rec') throw new GErr('ده صوتك انت: سجّله بنفسك من «🎙️ سجّل بصوتك»', 'x');
  if (v === 'hf' || v.startsWith('el:')) return cloneSay(text, v, lang);
  if (v.startsWith('p:')) {
    if (!NATIVE) throw new GErr('صوت الموبايل بيشتغل في تطبيق الأندرويد بس', 'x');
    return trim(await decodeToRate(b64ToBytes(await nativeSynth(text, L.locale, v.slice(2), style))));
  }
  // صيغة قصيرة زي أمثلة جوجل («Say cheerfully: …»): التعليمات الطويلة كانت بتخلّي الصوت يقول كلام زيادة عن المكتوب
  // جوجل كان ساعات بيقرا التعليمات نفسها بصوت عالي («Say in clear…»). الصيغة دي (ملاحظات المخرج + TRANSCRIPT) من دليل جوجل
  // بتخليه ينطق اللي تحت TRANSCRIPT بس. ولو الصوت طلع أطول من المتوقع نبعت الجملة لوحدها من غير أي تعليمات.
  const say = '### DIRECTOR\'S NOTES (do NOT read these aloud)\nLanguage: ' + L.tts + '.\nStyle: ' + st + (how === 'outro' ? ', proud, like the closing line of a TV program' : '') +
    '.\nSpeak ONLY the transcript below, exactly as written, nothing before or after it.\n\n#### TRANSCRIPT\n' + text;
  const once = async plain => {
    const body = { contents: [{ parts: [{ text: plain ? text : say }] }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: v.slice(2) } } } } };
    const { json } = await G.generate(await G.ttsModels(), body, onWait);
    const inl = ((((json.candidates || [])[0] || {}).content || {}).parts || []).map(p => p.inlineData).find(Boolean);
    if (!inl) throw new GErr('الصوت مرجعش، جرّب تاني', 'x');
    const rm = /rate=(\d+)/.exec(inl.mimeType || ''); const bytes = b64ToBytes(inl.data);
    return trim(/wav|mpeg|mp3|ogg/.test(inl.mimeType || '') ? await decodeToRate(bytes) : pcm16ToFloat(bytes, rm ? +rm[1] : RATE));
  };
  // لو الصوت أطول بكتير من الجملة (قال كلام زيادة) نجرّب مرة كمان وناخد الأقصر
  const words = String(text).split(/\s+/).filter(Boolean).length || Math.ceil(String(text).length / 3);
  const maxSec = words / (L.wpm / 60) * 1.4 + 1.3;
  let f = await once(false);
  if (f.length / RATE > maxSec) { try { const g = await once(true); if (g.length < f.length) f = g; } catch (e) { if (e && e.status === 'cancel') throw e; } }
  return f;
}
async function prepareOutro(P, fetchIt) {
  const b = PBO(P); if (P.brand !== true || !b.outro || !b.say || !b.text.trim()) return null;
  const { v, style } = outroVoice(P); if (!v || v === 'none') return null;
  const key = outroKey(P); const c = await DB.get(key); if (c || !fetchIt || v === 'rec') return c;
  try {
    busy.sub('بيسجّل الجملة الأخيرة…');
    const f = await synthText(b.text, v, style, outroLang(P, b.text), 'outro', s => busy.sub('جوجل طالب نستنى شوية… ' + s + ' ث'));
    await DB.put(key, f); return f;
  } catch (e) { if (e && e.status === 'cancel') throw e; toast('الجملة الأخيرة متسجّلتش بالصوت (' + (e.message || 'خطأ') + ')، هتظهر مكتوبة بس', 5000); return null; }
}

/* ============================== اسمع الصوت قبل ما تختاره ============================== */
const SAMPLE = {
  egy: 'أهلاً بيك! أنا اللي هشرحلك الدرس النهارده، خطوة بخطوة وبطريقة بسيطة.',
  msa: 'أهلاً بك! سأشرح لك هذا الدرس اليوم خطوة بخطوة وبطريقة بسيطة.',
  en: "Hi there! I'll walk you through today's lesson, step by step, in a simple way."
};
let prevSrc = null;
function playBuf(f) {
  const c = actx(); if (prevSrc) try { prevSrc.stop(); } catch (e) { }
  const b = c.createBuffer(1, f.length, RATE); b.copyToChannel(f, 0);
  const src = c.createBufferSource(); src.buffer = b; src.connect(c.destination); src.start(); prevSrc = src;
  return new Promise(res => { src.onended = res; });
}
/** زرار ▶️: أول مرة لصوت Gemini بياخد طلب واحد من الحصة، وبعد كده العيّنة بتتحفظ على الجهاز. */
async function previewVoice(btn, v, style, lang, text, key) {
  if (!v || v === 'none') return toast('اختار صوت الأول');
  if (btn.dataset.playing) { try { prevSrc && prevSrc.stop(); } catch (e) { } return; }
  key = key || 'prev_' + hash('v3|' + v + '#' + (style || '') + '|' + lang);
  const old = btn.textContent; btn.disabled = true; btn.textContent = '⏳';
  try {
    let f = await DB.get(key);
    if (!f) {
      if (v.startsWith('g:') && !S.key) { toast('محتاج مفتاح Gemini الأول (من الإعدادات)'); return; }
      f = await synthText(text || SAMPLE[lang] || SAMPLE.egy, v, style, lang, key.startsWith('outro_') ? 'outro' : 'sample', s => { btn.textContent = '⏳ ' + s; });
      await DB.put(key, f);
    }
    btn.disabled = false; btn.textContent = '⏹️ وقّف'; btn.dataset.playing = '1';
    await playBuf(f);
  } catch (e) { errorMsg(e); }
  finally { btn.disabled = false; btn.textContent = old; delete btn.dataset.playing; }
}

/* ============================== صوتك أنت ==============================
   ٣ طرق، وانت تختار من قائمة الصوت:
   - rec  = «صوتي أنا»: بتقرا كلام كل مشهد وتسجّله (مجاني، أحسن جودة). كل تسجيل في IndexedDB تحت recKey(sc).
   - el:<id> = نسخة صوتك على ElevenLabs (مدفوع ~٥$ في الشهر، المفتاح بتاعك S.elKey): عيّنة صوتك → /v1/voices/add → بيقول أي كلام.
   - hf   = نسخة صوتك ببلاش من موديل مفتوح على Hugging Face (S.hfSpace، تجريبي: ممكن يبقى بطيء أو واقف).
   عيّنة صوتك (للنسخ) محفوظة في IndexedDB 'myvoice' = { id, blob(wav), sec }. */
const MYSAMPLE = 'أهلاً، أنا بسجّل العيّنة دي علشان التطبيق يتعلّم صوتي. النهارده هشرح درس بسيط بهدوء ووضوح. أول حاجة لازم نفهم الفكرة الأساسية، وبعدين ناخد أمثلة من الحياة اليومية. لو فيه حاجة صعبة، هنقسّمها خطوة بخطوة لحد ما تبقى سهلة. ركّز معايا، وخد بالك من الأرقام والمصطلحات المهمة، لأننا هنراجعهم في الآخر. يلا بينا نبدأ.';
const recKey = sc => 'rec_' + sc.id + '_' + (sc.recT || 0);

/** تسجيل من المايك → {stop(): Promise<Float32Array>} */
async function micStart() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new GErr('الجهاز ده مش مديني المايك. جرّب من تطبيق الأندرويد أو كروم.', 'x');
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
  catch (e) { throw new GErr('محتاج إذن المايك 🎙️. وافق عليه، ولو اترفض قبل كده: Settings › Apps › فهّمني › Permissions › Microphone › Allow', 'x'); }
  const mime = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg'].find(m => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined); const ch = [];
  rec.ondataavailable = e => { if (e.data && e.data.size) ch.push(e.data); }; rec.start(250);
  return {
    t0: Date.now(),
    stop: () => new Promise((res, rej) => {
      rec.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        try { res(await decodeToRate(new Uint8Array(await new Blob(ch, { type: rec.mimeType }).arrayBuffer()))); } catch (e) { rej(new GErr('التسجيل مش مفهوم، جرّب تاني', 'x')); }
      };
      rec.stop();
    })
  };
}
/* ---------- تنقية الصوت (Ahmed: «صوتي بيطلع مش نقي والـAI بياخده كده… نقّيه واسمعه قبل ما يتطبق») ----------
   ببلاش وعلى الموبايل نفسه: فلتر يشيل الزنّة/الهوا الواطي (high-pass 80Hz) + spectral gating: بنعرف «بصمة الدوشة» من أهدى
   أجزاء التسجيل ونطرحها من كل حتة (FFT 512، تنعيم في الوقت والترددات علشان ميطلعش صوت معدني) + بنوطّي الحتت الساكتة. */
const DENOISE = [['0', 'من غير تنقية'], ['1', 'خفيفة'], ['2', 'متوسطة (مستحسن)'], ['3', 'قوية']];
function dnLevel() { return S.denoise == null ? 2 : +S.denoise; }
function fftIn(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang), h = len >> 1;
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < h; k++) { const a = i + k, b = a + h; const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr; re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } }
  }
}
function denoise(src, level = dnLevel()) {
  if (!level || !src || src.length < 2048) return src;
  const L = src.length, x = new Float32Array(L);
  { // high-pass 80Hz (biquad)
    const w = 2 * Math.PI * 80 / RATE, al = Math.sin(w) / (2 * 0.707), c = Math.cos(w), a0 = 1 + al;
    const b0 = (1 + c) / 2 / a0, b1 = -(1 + c) / a0, b2 = b0, a1 = -2 * c / a0, a2 = (1 - al) / a0; let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < L; i++) { const y = b0 * src[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = src[i]; y2 = y1; y1 = y; x[i] = y; }
  }
  const N = 512, H = 128, B = N / 2 + 1, F = Math.ceil(L / H) + 3, win = new Float32Array(N);
  for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);
  const re = new Float64Array(N), im = new Float64Array(N);
  const frame = f => { const o = f * H - N; for (let i = 0; i < N; i++) { const j = o + i; re[i] = j >= 0 && j < L ? x[j] * win[i] : 0; im[i] = 0; } fftIn(re, im); };
  // ١) بصمة الدوشة = متوسط أهدى ١٥٪ من الفريمات
  const E = new Float32Array(F), pw = [];
  for (let f = 0; f < F; f++) { frame(f); const p = new Float32Array(B); let e = 0; for (let k = 0; k < B; k++) { p[k] = re[k] * re[k] + im[k] * im[k]; e += p[k]; } E[f] = e; pw.push(p); }
  const ord = Array.from(E.keys()).filter(f => E[f] > 0).sort((a, b) => E[a] - E[b]); const q = ord.slice(0, Math.max(3, Math.round(ord.length * 0.15)));
  const noise = new Float64Array(B); q.forEach(f => { for (let k = 0; k < B; k++) noise[k] += pw[f][k] / q.length; });
  const nE = noise.reduce((a, b) => a + b, 0);
  const over = [0, 1.4, 2.2, 3.5][level], floor = [1, 0.25, 0.12, 0.06][level];
  // ٢) نطرح الدوشة من كل فريم + تنعيم
  const out = new Float64Array(L + N), nrm = new Float64Array(L + N), g = new Float32Array(B), prev = new Float32Array(B).fill(1);
  for (let f = 0; f < F; f++) {
    frame(f); const p = pw[f];
    for (let k = 0; k < B; k++) { const r = p[k] > 0 ? 1 - over * noise[k] / p[k] : 0; g[k] = Math.max(floor, Math.sqrt(Math.max(0, r))); }
    for (let k = 1; k < B - 1; k++) g[k] = Math.max(floor, (g[k - 1] + 2 * g[k] + g[k + 1]) / 4);
    const quiet = E[f] < nE * (1.5 + level) ? floor / Math.max(floor, 0.5) : 1; // حتة ساكتة → نوطّيها أكتر
    for (let k = 0; k < B; k++) { let v = g[k] < prev[k] ? 0.55 * prev[k] + 0.45 * g[k] : g[k]; v *= quiet; prev[k] = v; g[k] = v; }
    for (let k = 0; k < B; k++) { re[k] *= g[k]; im[k] *= g[k]; if (k && k < N / 2) { re[N - k] = re[k]; im[N - k] = -im[k]; } }
    for (let i = 0; i < N; i++) im[i] = -im[i]; fftIn(re, im); // iFFT
    const o = f * H - N; for (let i = 0; i < N; i++) { const j = o + i; if (j < 0 || j >= L) continue; out[j] += re[i] / N * win[i]; nrm[j] += win[i] * win[i]; }
  }
  const y = new Float32Array(L); for (let i = 0; i < L; i++) y[i] = nrm[i] > 1e-6 ? out[i] / nrm[i] : 0;
  return y;
}
/** يشيل السكوت ويعلّي الصوت لمستوى ثابت */
function cleanVoice(f) {
  f = trim(f); let pk = 0; for (let i = 0; i < f.length; i++) pk = Math.max(pk, Math.abs(f[i]));
  if (pk > 0.02) { const g = Math.min(6, 0.89 / pk); for (let i = 0; i < f.length; i++) f[i] *= g; }
  return f;
}
function wavBlob(f) {
  const b = new ArrayBuffer(44 + f.length * 2), v = new DataView(b), w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + f.length * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, f.length * 2, true);
  for (let i = 0; i < f.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, f[i])) * 32767, true);
  return new Blob([b], { type: 'audio/wav' });
}
const MYV = {
  async get() { return DB.get('myvoice'); },
  async set(f, raw) { const s = { id: uid(), blob: wavBlob(f), raw: raw ? wavBlob(raw) : null, sec: f.length / RATE, dn: dnLevel() }; await DB.put('myvoice', s); S.myvId = s.id; save(); return s; },
  async rawF() { const v = await this.get(); return v && decodeToRate(new Uint8Array(await (v.raw || v.blob).arrayBuffer())); }
};
/** نسخة نضيفة: تنقية + شيل السكوت + تعلية */
function polish(raw, lv = dnLevel()) { return cleanVoice(lv ? denoise(raw, lv) : raw.slice()); }
/** شاشة «اسمع قبل وبعد التنقية» واختار القوة → بترجّع الصوت النضيف (أو null لو قال سجّل تاني) */
function voiceCheck(raw, title = '🎚️ تنقية صوتك') {
  return new Promise(resolve => {
    const d = document.createElement('div'); d.className = 'ovl'; document.body.appendChild(d);
    let lv = dnLevel(), out = polish(raw, lv);
    const stop = () => { try { prevSrc && prevSrc.stop(); } catch (e) { } };
    let unback = null; const end = v => { stop(); if (unback) unback(); d.remove(); resolve(v); };
    unback = backClose(() => { unback = null; end(null); });
    d.innerHTML = `<div class="ovl-box recbox"><b>${title}</b>
      <p class="note">الموبايل بينقّي صوتك من الدوشة والزنّة قبل ما الذكاء الاصطناعي ياخده. اسمع الفرق واختار القوة اللي صوتك فيها أحلى:</p>
      <div class="row dnlv">${DENOISE.map(([v, l]) => `<button class="btn ghost sm grow" data-lv="${v}">${l}</button>`).join('')}</div>
      <div class="row" style="margin-top:8px"><button class="btn ghost grow" id="vcb">▶️ قبل (الأصلي)</button><button class="btn grow" id="vca">▶️ بعد التنقية</button></div>
      <p class="note" id="vcn"></p>
      <button class="btn big" id="vcok">✅ تمام، استخدم الصوت النضيف</button>
      <button class="btn ghost" id="vcre" style="width:100%;margin-top:8px">🔁 لا، هسجّل تاني</button></div>`;
    const mark = () => { $$('[data-lv]', d).forEach(b => b.classList.toggle('ghost', +b.dataset.lv !== lv)); $('#vcn', d).textContent = (lv ? 'التنقية: ' + DENOISE[lv][1] : 'من غير تنقية') + ' — ' + Math.round(out.length / RATE) + ' ثانية. ' + (lv === 3 ? 'لو صوتك بقى معدني أو مكتوم، خليها متوسطة.' : ''); };
    $$('[data-lv]', d).forEach(b => b.onclick = () => { lv = +b.dataset.lv; out = polish(raw, lv); mark(); stop(); playBuf(out); });
    $('#vcb', d).onclick = () => playBuf(raw);
    $('#vca', d).onclick = () => playBuf(out);
    $('#vcok', d).onclick = () => { S.denoise = lv; save(); end(out); };
    $('#vcre', d).onclick = () => end(null);
    mark();
  });
}

/** ElevenLabs (مدفوع): نسخ الصوت + الكلام بيه */
const EL = {
  base: 'https://api.elevenlabs.io/v1',
  err(code, body) {
    if (code === 401) return 'مفتاح ElevenLabs غلط. انسخه تاني من الإعدادات.';
    if (/voice_clon|subscription|plan|upgrade/i.test(body) || code === 402) return 'نسخ الصوت محتاج اشتراك مدفوع في ElevenLabs (Starter ~٥$ في الشهر). الخطة المجانية مفيهاش نسخ صوت.';
    if (/quota|character/i.test(body)) return 'رصيد الحروف في ElevenLabs خلص الشهر ده. استنى الشهر الجاي أو زوّد الاشتراك، أو اختار صوت تاني.';
    return 'ElevenLabs رجّع خطأ (' + code + ')';
  },
  async clone(blob) {
    const fd = new FormData(); fd.append('name', 'Fahhemny — صوتي'); fd.append('files', blob, 'my-voice.wav'); fd.append('remove_background_noise', 'true');
    const r = await fetch(this.base + '/voices/add', { method: 'POST', headers: { 'xi-api-key': S.elKey }, body: fd });
    const t = await r.text(); if (!r.ok) throw new GErr(this.err(r.status, t), 'x');
    return JSON.parse(t).voice_id;
  },
  async tts(text, vid) {
    if (!S.elKey) throw new GErr('محتاج مفتاح ElevenLabs (من الإعدادات › صوتك)', 'x');
    const r = await fetch(this.base + '/text-to-speech/' + encodeURIComponent(vid) + '?output_format=pcm_24000', {
      method: 'POST', headers: { 'xi-api-key': S.elKey, 'Content-Type': 'application/json', Accept: 'audio/pcm' },
      body: JSON.stringify({ text, model_id: 'eleven_multilingual_v2', voice_settings: { stability: 0.5, similarity_boost: 0.85 } })
    });
    if (!r.ok) throw new GErr(this.err(r.status, await r.text()), 'x');
    return pcm16ToFloat(new Uint8Array(await r.arrayBuffer()), 24000);
  }
};

/** نسخ الصوت ببلاش: أي Space على Hugging Face فيه Gradio (نص + صوت مرجعي ← صوت). بنقرا شكل الـ API من /info ونملاه لوحدنا. */
const HF = {
  DEF: 'تلقائي',
  // موديلات مجانية بنجرّبها بالترتيب لحد ما واحد يرد (أول واحد مصري). اللي اشتغل بيتحفظ في S.hfWork.
  CANDS: ['mohammedaly22/VoiceTut-TTS', 'k2-fsa/OmniVoice', 'ResembleAI/Chatterbox-Multilingual-TTS', 'IbrahimSalah/Arabic-TTS-Spark', 'silma-ai/silma-tts', 'coqui/xtts',
    'tonyassi/voice-clone', 'myshell-ai/OpenVoiceV2', 'mrfakename/E2-F5-TTS', 'ResembleAI/Chatterbox', 'Zyphra/Zonos', 'IndexTeam/IndexTTS', 'FunAudioLLM/CosyVoice2-0.5B',
    'amphion/maskgct', 'fishaudio/fish-speech-1', 'Plachta/VALL-E-X', 'lj1995/GPT-SoVITS-v2'],
  disc: null, // موديلات لقيناها بالبحث في Hugging Face وهي شغالة دلوقتي (Ahmed: «ضيف موديلات كتيرة… المهم تكون شغالة»)
  /** بيدوّر في Hugging Face على مساحات صوت/نسخ صوت حالتها RUNNING (شغالة مش نايمة) — من الموبايل نفسه، ومحفوظة ٦ ساعات */
  async discover(onWait) {
    try { const c = JSON.parse(localStorage.getItem('fahhemny_hfdisc') || 'null'); if (c && Date.now() - c.t < 6 * 3600e3 && c.ids.length) return (this.disc = c.ids); } catch (e) { }
    onWait && onWait('بيدوّر في Hugging Face على موديلات صوت شغالة دلوقتي…');
    const qs = ['voice clone', 'voice cloning', 'clone voice', 'zero shot tts', 'xtts', 'f5-tts', 'chatterbox', 'cosyvoice', 'spark-tts', 'openvoice', 'index-tts', 'arabic tts', 'egyptian', 'fish speech', 'zonos', 'maskgct', 'gpt-sovits', 'tts'];
    const found = new Map(), skip = /whisper|asr|stt|transcri|separat|music|song|singing|rvc|svc|lip|avatar|video|talking/i;
    await Promise.all(qs.map(async q => {
      for (const ex of [true, false]) {
        try {
          const u = 'https://huggingface.co/api/spaces?search=' + encodeURIComponent(q) + '&sort=likes&direction=-1&limit=40' + (ex ? '&expand[]=runtime&expand[]=sdk&expand[]=likes' : '');
          const r = await Promise.race([fetch(u), sleep(15000).then(() => null)]); if (!r || !r.ok) continue;
          const arr = await r.json(); if (!Array.isArray(arr)) continue;
          arr.forEach(x => {
            const id = x && x.id; if (!id || skip.test(id)) return;
            const st = x.runtime && x.runtime.stage; if (ex && st && !/^RUNNING/.test(st)) return; // نايم/واقع → منضيّعش وقت
            if (x.sdk && x.sdk !== 'gradio') return;
            const sc = (x.likes || 0) + (/arab|egypt|masri|multiling|xtts|chatterbox/i.test(id) ? 100000 : 0) + (/clon/i.test(id) ? 5000 : 0);
            found.set(id, Math.max(found.get(id) || 0, sc));
          });
          return;
        } catch (e) { }
      }
    }));
    const ids = [...found.entries()].sort((a, b) => b[1] - a[1]).map(x => x[0]).slice(0, 80);
    if (ids.length) try { localStorage.setItem('fahhemny_hfdisc', JSON.stringify({ t: Date.now(), ids })); } catch (e) { }
    return (this.disc = ids);
  },
  clean(s) { return String(s || '').trim().replace(/^https?:\/\/huggingface\.co\/spaces\//, '').replace(/\/$/, ''); },
  list() { const u = this.clean(S.hfSpace); return u && u !== this.DEF ? [u].filter(x => !this.bad.has(x)) : [S.hfWork].concat(this.CANDS, this.disc || []).filter((x, i, a) => x && a.indexOf(x) === i).filter(x => !this.bad.has(x)); },
  bad: new Set(), // موديلات وقعت في المحاولة دي → نتخطاها
  space() { return (this._api && this._api.space) || this.list()[0]; },
  hostOf(s) { return /^https?:/.test(s) ? s.replace(/\/$/, '') : 'https://' + s.toLowerCase().replace(/[\/._]/g, '-') + '.hf.space'; },
  hdr(h = {}) { return S.hfTok ? Object.assign({ Authorization: 'Bearer ' + S.hfTok }, h) : h; },
  _api: null, _ref: null,
  async api(onWait) {
    const list = this.list(); if (this._api && list.includes(this._api.space)) return this._api;
    const fails = [];
    for (const sp of list) {
      onWait && onWait('بيجرّب ' + sp + '…');
      const host = this.hostOf(sp);
      for (const pre of ['/gradio_api', '']) {
        try {
          const r = await Promise.race([fetch(host + pre + '/info', { headers: this.hdr() }), sleep(25000).then(() => null)]); if (!r || !r.ok) { this.why[sp] = r ? 'HTTP ' + r.status : 'مردّش'; continue; } const info = await r.json();
          const eps = Object.entries(info.named_endpoints || {}).filter(([, e]) => (e.parameters || []).some(p => /audio|file/i.test(p.component || '')) && (e.parameters || []).some(p => /textbox/i.test(p.component || '')));
          if (!eps.length) { this.why[sp] = 'مش موديل نسخ صوت'; continue; }
          const sc = n => (/clon/i.test(n) ? 2 : 0) + (/tts|predict|synth|infer|generate|run/i.test(n) ? 1 : 0);
          eps.sort((a, b) => sc(b[0]) - sc(a[0]));
          S.hfWork = sp; save();
          return (this._api = { space: sp, host, pre, name: eps[0][0].replace(/^\//, ''), params: eps[0][1].parameters });
        } catch (e) { this.why[sp] = 'النت/CORS'; }
      }
      fails.push(sp); this.bad.add(sp);
    }
    throw new GErr('ولا موديل مجاني رد دلوقتي (جرّبت: ' + fails.join('، ') + ').', 'hfnone');
  },
  async ref() {
    const s = await MYV.get(); if (!s) throw new GErr('سجّل بصمة صوتك الأول (تحت قائمة الصوت: «🔴 سجّل بصمة صوتي»)', 'nosample');
    const a = await this.api(); if (this._ref && this._ref.id === s.id && this._ref.host === a.host) return this._ref.file;
    const fd = new FormData(); fd.append('files', s.blob, 'my-voice.wav');
    const r = await fetch(a.host + a.pre + '/upload', { method: 'POST', body: fd, headers: this.hdr() }); if (!r.ok) throw new GErr('upload ' + r.status, 'hfbad');
    const path = (await r.json())[0]; const file = { path, orig_name: 'my-voice.wav', meta: { _type: 'gradio.FileData' } };
    this._ref = { id: s.id, host: a.host, file }; return file;
  },
  async once(text, lang) {
    const a = await this.api(); const file = await this.ref(); const code = isAr(lang) ? 'ar' : lang; let usedText = false;
    const words = isAr(lang) ? (lang === 'egy' ? ['egypt', 'masri', 'arab'] : ['arab']) : [String((LANGS[lang] || {}).name || '').toLowerCase()];
    const data = a.params.map(p => {
      const c = p.component || '', lbl = (p.label || p.parameter_name || '') + '', def = p.parameter_has_default ? p.parameter_default : null;
      if (/audio|file/i.test(c)) return file;
      if (/textbox/i.test(c)) { if (/ref|transcri|prompt.?text/i.test(lbl) || usedText) return def || ''; usedText = true; return text; }
      if (/dropdown|radio/i.test(c)) {
        const ch = ((p.type || {}).enum) || (p.choices || []); const v = x => Array.isArray(x) ? x[1] : x; const t = x => String(Array.isArray(x) ? x[0] + ' ' + x[1] : x).toLowerCase();
        const m = ch.find(x => String(v(x)).toLowerCase() === code) || words.map(w => w && ch.find(x => t(x).includes(w))).find(Boolean) || ch.find(x => /clon|reference|custom/.test(t(x)));
        return m != null ? v(m) : def;
      }
      if (/checkbox/i.test(c)) return /agree|accept|terms/i.test(lbl) ? true : def != null ? def : false;
      return def;
    });
    const r = await fetch(a.host + a.pre + '/call/' + a.name, { method: 'POST', headers: this.hdr({ 'Content-Type': 'application/json' }), body: JSON.stringify({ data }) });
    if (!r.ok) throw new GErr('call ' + r.status, 'hfbad');
    const { event_id } = await r.json();
    const ev = await (await fetch(a.host + a.pre + '/call/' + a.name + '/' + event_id, { headers: this.hdr() })).text();
    if (/event:\s*error/.test(ev)) throw new GErr(ev.slice(0, 200), 'hfbad', { gpu: /quota|zerogpu|gpu/i.test(ev) });
    const m = ev.match(/event:\s*complete\s*\ndata:\s*(.*)/); if (!m) throw new GErr('no complete', 'hfbad');
    const out = JSON.parse(m[1]); const f = (Array.isArray(out) ? out : [out]).find(x => x && (x.url || x.path));
    if (!f) throw new GErr('no file', 'hfbad');
    const url = f.url || a.host + a.pre + '/file=' + f.path;
    const fr = await fetch(url, { headers: this.hdr() }); if (!fr.ok) throw new GErr('file ' + fr.status, 'hfbad');
    return decodeToRate(new Uint8Array(await fr.arrayBuffer()));
  },
  /** Ahmed: «لما أدوس اعمل الفيديو يدوّر لغاية ما يلاقي ويحمّل الفيديو»: لو موديل وقع أو مشغول ننقل للي بعده من غير رسالة،
      ولو كلهم وقعوا يلف عليهم تاني على طول ورا بعض (Ahmed: «خليه يلف عليهم علطول») — من غير حد، بيقف بس لو داس «إلغاء».
      زرار 🧪 جرّب بيحط maxRounds = 1. why = آخر سبب لكل موديل (بيبان تحت علشان نعرف ليه). */
  maxRounds: Infinity, why: {},
  async tryAll(text, lang) {
    let gpu = false;
    for (let round = 0; round < this.maxRounds; round++) {
      if (!S.hfSpace || this.clean(S.hfSpace) === this.DEF) {
        if (!this.disc || (round && round % 3 === 0)) { if (round) localStorage.removeItem('fahhemny_hfdisc'); await this.discover(t => busy.sub(t)); } // كل ٣ لفّات ندوّر تاني على الجديد
      }
      for (let k = 0; k < 120 && this.list().length; k++) {
        if (busy.cancelled) throw new GErr('اتلغى', 'cancel');
        let sp = null;
        try { const a = await this.api(t => busy.sub(t)); sp = a.space; return await this.once(text, lang); }
        catch (e) {
          if (e && (e.status === 'nosample' || e.status === 'cancel')) throw e;
          if (!sp) break; // api() جرّب كل اللي فاضل ومحدش رد
          if (e && e.gpu) gpu = true;
          this.bad.add(sp); this._api = null; this._ref = null; if (S.hfWork === sp) { S.hfWork = ''; save(); }
          this.why[sp] = (e && e.gpu) ? 'الحصة' : String((e && e.message) || e).slice(0, 40);
          busy.sub('الموديل ' + sp + ' مشغول (' + this.why[sp] + ')، بيجرّب موديل تاني…');
        }
      }
      this.bad.clear(); this._api = null;
      if (round + 1 < this.maxRounds) {
        if (busy.cancelled) throw new GErr('اتلغى', 'cancel');
        busy.sub('بيلف على الموديلات تاني (لفّة ' + (round + 2) + ', جرّب ' + Object.keys(this.why).length + ' موديل)… سيب التطبيق مفتوح، أو دوس إلغاء.\n' + Object.entries(this.why).slice(-5).map(([k, v]) => k.split('/')[1] + ': ' + v).join(' · '));
        await sleep(1500); // ثانية ونص بس علشان منضغطش على النت
      }
    }
    throw new GErr(gpu ? 'الموديلات المجانية خلّصت حصتها المجانية النهارده (GPU). حط توكن Hugging Face مجاني في الإعدادات علشان تاخد حصة أكبر، أو جرّب بكرة، أو استخدم «أسجّل الكلام بنفسي».'
      : 'جرّبت كل الموديلات المجانية ومحدش فيهم رد دلوقتي. الموديلات المجانية بتنام وبتقع كتير: جرّب كمان شوية، أو استخدم ElevenLabs أو «أسجّل الكلام بنفسي».', 'x');
  },
  /** الموديلات دي بتقبل جمل قصيرة: نقسّم الكلام ونلزقه بسكتة صغيرة */
  async tts(text, lang) {
    const parts = []; let cur = '';
    sentences(text).forEach(s => { if (cur && (cur + ' ' + s).length > 220) { parts.push(cur); cur = s; } else cur = cur ? cur + ' ' + s : s; });
    if (cur) parts.push(cur); if (!parts.length) parts.push(text);
    const out = []; for (const p of parts) { out.push(trim(await this.tryAll(p, lang)), new Float32Array(Math.round(RATE * 0.25))); }
    const all = new Float32Array(out.reduce((x, y) => x + y.length, 0)); let o = 0; out.forEach(a => { all.set(a, o); o += a.length; }); return all;
  }
};
/** كلام بصوت النسخة (ElevenLabs أو المجاني) */
async function cloneSay(text, v, lang) {
  if (v === 'el:' || (v.startsWith('el:') && !S.elKey)) throw new GErr('اعمل نسخة صوتك على ElevenLabs الأول (تحت قائمة الصوت: «🧬 بصمة صوتك»)', 'x');
  if (v === 'hf' && !(await MYV.get())) throw new GErr('سجّل بصمة صوتك الأول (تحت قائمة الصوت: «🔴 سجّل بصمة صوتي»)', 'x');
  return trim(v === 'hf' ? await HF.tts(text, lang) : await EL.tts(text, v.slice(3))); }

/** شاشة التسجيل (زي التلبرومبتر): الكلام كبير قدامك، تسجّل مشهد مشهد. last = جملة النهاية لو صوتها «صوتي أنا» */
function recorder(P, start = 0) {
  return new Promise(resolve => {
    const b = PBO(P); const ov = outroVoice(P);
    const steps = P.scenes.map((sc, i) => ({ t: 'المشهد ' + (i + 1) + ' من ' + P.scenes.length, text: sc.narration, sc }))
      .concat(P.brand === true && b.outro && b.say && b.text.trim() && ov.v === 'rec' ? [{ t: 'جملة النهاية', text: b.text, outro: true }] : []);
    let i = Math.min(start, steps.length - 1), mic = null, tick = null, n = 0;
    const d = document.createElement('div'); d.className = 'ovl'; document.body.appendChild(d);
    const close = () => { clearInterval(tick); if (mic) { mic.stop().catch(() => { }); mic = null; } try { prevSrc && prevSrc.stop(); } catch (e) { } d.remove(); resolve(n === steps.length); };
    const unback = backClose(close);
    const has = async s => !!(await DB.get(s.outro ? outroKey(P) : recKey(s.sc)));
    const draw = async () => {
      const s = steps[i]; const got = await has(s); n = (await Promise.all(steps.map(has))).filter(Boolean).length;
      d.innerHTML = `<div class="ovl-box recbox"><div class="row" style="justify-content:space-between;align-items:center"><b>${s.t}</b><small>✅ ${n} من ${steps.length}</small><button class="icon-btn" id="rx" aria-label="اقفل">✕</button></div>
        <div class="prompter" dir="auto">${esc(s.text || '(المشهد ده مفيهوش كلام)')}</div>
        <p class="note" id="rst">${got ? '✅ متسجّل. تقدر تسمعه أو تسجّله تاني.' : 'دوس 🔴 واقرا الكلام اللي فوق بصوتك، وبعدين ⏹️.'}</p>
        <button class="btn big rec" id="rgo">${mic ? '⏹️ وقّف التسجيل' : got ? '🔴 سجّل تاني' : '🔴 سجّل'}</button>
        <div class="row" style="margin-top:8px"><button class="btn ghost grow" id="rprev"${i ? '' : ' disabled'}>→ اللي قبله</button><button class="btn ghost grow" id="rplay"${got ? '' : ' disabled'}>▶️ اسمع</button><button class="btn ghost grow" id="rnext"${i < steps.length - 1 ? '' : ' disabled'}>اللي بعده ←</button></div>
        <button class="btn ${n === steps.length ? '' : 'ghost'}" id="rdone" style="margin-top:8px;width:100%">${n === steps.length ? '✅ خلّصت' : 'اقفل (اللي اتسجّل محفوظ)'}</button></div>`;
      $('#rgo', d).onclick = async () => {
        if (!s.text) return;
        if (!mic) { try { mic = await micStart(); } catch (e) { return errorMsg(e); } draw(); tick = setInterval(() => { const x = $('#rst', d); if (x) x.textContent = '🔴 بيسجّل… ' + Math.round((Date.now() - mic.t0) / 1000) + ' ث'; }, 500); return; }
        clearInterval(tick); const m = mic; mic = null; $('#rst', d).textContent = 'بيحفظ…';
        try {
          const f = polish(await m.stop()); if (f.length < RATE * 0.4) { toast('التسجيل قصير أوي أو مفيهوش صوت، جرّب تاني'); return draw(); }
          if (s.outro) await DB.put(outroKey(P), f); else { s.sc.recT = Date.now(); await DB.put(recKey(s.sc), f); }
          P.t = Date.now(); save(); if (i < steps.length - 1) i++;
        } catch (e) { errorMsg(e); }
        draw();
      };
      $('#rprev', d).onclick = () => { if (!mic && i) { i--; draw(); } };
      $('#rnext', d).onclick = () => { if (!mic && i < steps.length - 1) { i++; draw(); } };
      $('#rplay', d).onclick = async () => { const f = await DB.get(s.outro ? outroKey(P) : recKey(s.sc)); if (f) playBuf(f); };
      $('#rdone', d).onclick = $('#rx', d).onclick = () => { if (mic) return toast('وقّف التسجيل الأول'); unback(); close(); };
    };
    draw();
  });
}
/** زرار الرجوع في الموبايل يقفل المربع المفتوح بدل ما يطلع من التطبيق. بيرجّع دالة تتنادي لما المربع يتقفل بزرار. */
let bcDepth = 0; // مربعات فوق بعض (تسجيل البصمة ← التنقية): الرجوع يقفل اللي فوق بس
function backClose(onBack) {
  let done = false; const my = ++bcDepth; history.pushState({ fhOvl: my }, '', location.href);
  const h = () => { if (done) return; const cur = (history.state && history.state.fhOvl) || 0; if (cur >= my) return; done = true; bcDepth = my - 1; window.removeEventListener('popstate', h); onBack(); };
  window.addEventListener('popstate', h);
  return () => { if (done) return; done = true; bcDepth = my - 1; window.removeEventListener('popstate', h); if (history.state && history.state.fhOvl === my) history.back(); };
}
/** شاشة تسجيل بصمة صوتك (الفقرة قدامك كبيرة) → بتحفظها في MYV */
function sampleRecorder() {
  return new Promise(resolve => {
    const d = document.createElement('div'); d.className = 'ovl'; document.body.appendChild(d); let mic = null, tick = null;
    d.innerHTML = `<div class="ovl-box recbox"><b>🧬 بصمة صوتك</b><p class="note">اقرا الفقرة دي بصوتك العادي وبهدوء، في مكان مفيهوش دوشة:</p>
      <div class="prompter" dir="rtl">${MYSAMPLE}</div><p class="note" id="sst">دوس 🔴 وابدأ تقرا، ولما تخلّص دوس ⏹️.</p>
      <button class="btn big rec" id="sgo">🔴 ابدأ التسجيل</button><button class="btn ghost" id="sx" style="width:100%;margin-top:8px">إلغاء</button></div>`;
    let unback = null; const end = v => { clearInterval(tick); if (unback) unback(); d.remove(); resolve(v); };
    unback = backClose(() => { unback = null; if (mic) { mic.stop().catch(() => { }); mic = null; } end(false); });
    $('#sx', d).onclick = async () => { if (mic) { try { await mic.stop(); } catch (e) { } } end(false); };
    $('#sgo', d).onclick = async () => {
      if (!mic) { try { mic = await micStart(); } catch (e) { return errorMsg(e); } $('#sgo', d).textContent = '⏹️ خلّصت'; tick = setInterval(() => { $('#sst', d).textContent = '🔴 بيسجّل… ' + Math.round((Date.now() - mic.t0) / 1000) + ' ث'; }, 500); return; }
      clearInterval(tick); const m = mic; mic = null; $('#sst', d).textContent = 'بيحفظ…';
      try {
        const raw = await m.stop(); const f0 = trim(raw.slice());
        if (f0.length < RATE * 8) { $('#sst', d).textContent = '⚠️ قصيرة أوي (' + Math.round(f0.length / RATE) + ' ث). اقرا الفقرة كلها، جرّب تاني'; $('#sgo', d).textContent = '🔴 ابدأ التسجيل'; return; }
        d.hidden = true; const f = await voiceCheck(raw); d.hidden = false;
        if (!f) { $('#sst', d).textContent = 'دوس 🔴 وسجّل تاني، في مكان أهدى لو تقدر.'; $('#sgo', d).textContent = '🔴 ابدأ التسجيل'; return; }
        await MYV.set(f, raw); toast('✅ بصمة صوتك اتحفظت (نضيفة)'); end(true);
      } catch (e) { errorMsg(e); $('#sgo', d).textContent = '🔴 ابدأ التسجيل'; }
    };
  });
}
async function recCount(P) { let n = 0; for (const sc of P.scenes) if (sc.narration && await DB.get(recKey(sc))) n++; return n; }

/* ============================== التوقيت ============================== */
function normAr(s) {
  return String(s || '').toLowerCase().replace(/[ً-ٰٟـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
}
function sceneItems(sc) { return sc.kind === 'title' ? [] : sc.items; }
function sentences(text) { return String(text || '').split(/(?<=[.!?؟。！？])\s*/).map(x => x.trim()).filter(x => x.replace(/[\s.!?؟。！？"'«»)]/g, '')); }
function phrases(text) {
  const out = [];
  String(text || '').split(/(?<=[.!?؟؛:،,])\s+|(?<=[。！？、，])/).forEach(p => {
    let w = p.split(/\s+/).filter(Boolean);
    // لغات من غير مسافات (ياباني، تايلاندي…): نقسم بالحروف
    if (w.length === 1 && w[0].length > 30) { const c = []; for (let i = 0; i < w[0].length; i += 24) c.push(w[0].slice(i, i + 24)); c.forEach(x => out.push(x)); return; }
    while (w.length > 14) { const n = w.length > 20 ? 10 : Math.ceil(w.length / 2); out.push(w.splice(0, n).join(' ')); }
    if (w.length) out.push(w.join(' '));
  });
  // نلم الجمل القصيرة جدًا مع اللي بعدها
  const m = []; out.forEach(p => { if (m.length && (m[m.length - 1].split(' ').length < 4) && (m[m.length - 1] + ' ' + p).split(' ').length <= 14 && (m[m.length - 1] + p).length <= 60) m[m.length - 1] += ' ' + p; else m.push(p); });
  return m;
}

/* مقدمة ونهاية نيرسورا (لوجو + اسم الدرس) — بتتعمل على الـ canvas نفسه، من غير أي ملف */
const BRAND = { name: 'نيرسورا', en: 'Nursora', url: 'ahmedamgod.github.io/nursy', intro: 3.2, outro: 4.6 };
// اختيارات العلامة (عامة لكل الفيديوهات، في صفحة التعديل): مقدمة، لوجو فوق طول الشرح، نهاية، جملة النهاية وصوتها
const BO_DEF = { intro: true, mark: true, outro: true, say: true, text: 'الفيديو ده مقدّم من نيرسورا', sub: 'كمّل الدرس وحل الأسئلة في تطبيق نيرسورا ✨', voice: 'g:Alnilam', style: 'deep' };
function BO() { return Object.assign({}, BO_DEF, S.bo || {}); }
function chime(buf, at, notes) { // صوت "تِنج" هادي من نغمات بسيطة
  notes.forEach(([f, d, v], k) => {
    const s0 = Math.round((at + k * 0.11) * RATE), n = Math.round(1.4 * RATE);
    for (let i = 0; i < n && s0 + i < buf.length; i++) { const tt = i / RATE; buf[s0 + i] += Math.sin(2 * Math.PI * f * tt) * Math.exp(-tt * d) * v * Math.min(1, tt * 200); }
  });
}
/** (Ahmed: «عايز السبورة تظهر مع الكلام»): وقت كل حتة في الكلام من الصوت نفسه مش من طول النص بس.
    بنعرف أجزاء الصوت اللي فيها كلام (من غير السكتات)، ونوزّع الحروف على وقت الكلام الحقيقي → الوقفات عند الفواصل/آخر الجمل متبوّظش الترتيب.
    بيرجّع f(frac) = الثواني من أول صوت المشهد للحرف رقم frac (0..1) من الحروف، أو null لو مفيش صوت */
function speechMap(a) {
  if (!a || !a.length || a.length < RATE * 0.6) return null;
  const hop = Math.round(RATE * 0.02), n = Math.floor(a.length / hop); if (n < 10) return null;
  const e = new Float32Array(n); let pk = 0;
  for (let i = 0; i < n; i++) { let q = 0; for (let j = i * hop, z = j + hop; j < z; j++) q += a[j] * a[j]; e[i] = Math.sqrt(q / hop); if (e[i] > pk) pk = e[i]; }
  if (pk < 1e-4) return null;
  const thr = Math.max(pk * 0.06, 0.003), v = new Uint8Array(n); for (let i = 0; i < n; i++) v[i] = e[i] > thr ? 1 : 0;
  for (let i = 0; i < n;) { if (v[i]) { i++; continue; } let j = i; while (j < n && !v[j]) j++; if (i > 0 && j < n && j - i <= 6) for (let k = i; k < j; k++) v[k] = 1; i = j; } // سكتة أقل من ١٢٠ms = جوه الكلمة
  const cum = new Float32Array(n + 1); for (let i = 0; i < n; i++) cum[i + 1] = cum[i] + v[i]; const tot = cum[n]; if (tot < 10) return null;
  return frac => { const tg = Math.min(tot - 1, clamp(frac, 0, 1) * tot + (frac > 0 ? 4 : 0)); /* +٨٠ms: بداية الجملة الجاية تقع على أول كلامها مش على آخر السكتة اللي قبلها */ let lo = 0, hi = n; while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid + 1] <= tg) lo = mid + 1; else hi = mid; } return lo * hop / RATE; };
}
/** نسبة الحروف (من غير مسافات) قبل مكان pos في النص */
function letterFrac(txt, pos) { const all = txt.replace(/\s/g, '').length || 1; return txt.slice(0, Math.max(0, pos)).replace(/\s/g, '').length / all; }
function buildTimeline(P, segs, outroAudio) {
  const brand = P.brand !== false && P.brand != null ? true : false; const bo = PBO(P);
  const intro = brand && bo.intro ? BRAND.intro : 0;
  let t = intro + 0.3; const scenes = [];
  P.scenes.forEach((sc, i) => {
    const a = segs[i]; const pre = i === 0 ? 0.7 : 0.35;
    const ad = a ? a.length / RATE : Math.max(3, (sc.narration || sc.heading || '').length / 14);
    const start = t, aStart = start + pre; let end = aStart + ad + 0.6;
    if (sc.kind === 'quiz') end += 0.4;
    end = Math.max(end, start + 3);
    t = end;
    const S1 = { sc, i, start, aStart, ad, end, dur: end - start, audio: a };
    // ظهور النقاط مع كلامها
    const SM = speechMap(a); S1.smap = SM;
    const items = sceneItems(sc); const nar = normAr(sc.narration); let pos = -1, prevT = aStart - start - 0.1; const rv = [];
    items.forEach((it, k) => {
      const words = normAr(it).split(' ').filter(w => w.length >= 3).sort((x, y) => y.length - x.length).slice(0, 4);
      let best = -1; words.forEach(w => { const p = nar.indexOf(w, pos + 1); if (p >= 0 && (best < 0 || p < best)) best = p; });
      let lt = best >= 0 ? (aStart - start) + (SM ? SM(letterFrac(nar, best)) : (best / Math.max(1, nar.length)) * ad) - 0.25 : (aStart - start) + ad * (0.08 + 0.72 * k / Math.max(1, items.length));
      if (best >= 0) pos = best;
      lt = clamp(Math.max(lt, prevT + 0.35), 0.5, Math.max(0.6, (aStart - start) + ad * 0.9));
      rv.push(lt); prevT = lt;
    });
    S1.reveal = rv;
    S1.answerAt = sc.kind === 'quiz' ? Math.max((aStart - start) + ad * 0.72, S1.dur - 3) : 0;
    // الترجمة
    const ph = phrases(sc.narration); const tot = ph.reduce((x, p) => x + p.length, 0) || 1; let c = aStart;
    S1.subs = ph.map(p => { const d = ad * p.length / tot; const o = { a: c, b: c + d, t: p }; c += d; return o; });
    if (SM) { // الترجمة كمان على الصوت الحقيقي
      const L0 = ph.map(p => p.replace(/\s/g, '').length), LT = L0.reduce((x, y) => x + y, 0) || 1; let acc = 0;
      S1.subs.forEach((o, k) => { o.a = aStart + SM(acc / LT); acc += L0[k]; o.b = aStart + SM(acc / LT) + (k === S1.subs.length - 1 ? 0.4 : 0); });
      for (let k = 0; k + 1 < S1.subs.length; k++) S1.subs[k].b = Math.max(S1.subs[k].b, S1.subs[k + 1].a);
    }
    // الترجمة العربي الثابتة تحت (لو اللغة مش عربي): كل جملة عربي على وقت جملتها، ولو العدد مختلف نوزّع بالطول
    S1.arSubs = [];
    if (!isAr(P.lang) && P.subAr !== false && sc.ar && sc.ar.length) {
      const se = sentences(sc.narration); const same = se.length === sc.ar.length;
      const ws = same ? se.map(x => x.length) : sc.ar.map(x => x.length); const wt = ws.reduce((x, y) => x + y, 0) || 1; let c2 = aStart;
      sc.ar.forEach((line, k) => {
        const d = ad * ws[k] / wt; const pp = phrases(line); const pt = pp.reduce((x, y) => x + y.length, 0) || 1; let c3 = c2;
        pp.forEach(q => { const dd = d * q.length / pt; S1.arSubs.push({ a: c3, b: c3 + dd, t: q }); c3 += dd; });
        c2 += d;
      });
    }
    scenes.push(S1);
  });
  const hasOutro = brand && bo.outro; const oaAt = 1.5;
  const oDur = hasOutro ? Math.max(BRAND.outro, outroAudio ? oaAt + outroAudio.length / RATE + 1.6 : 0) : 0;
  const outroAt = hasOutro ? t + 0.2 : Infinity;
  const total = hasOutro ? outroAt + oDur : t + 0.5;
  const buf = new Float32Array(Math.ceil(total * RATE));
  scenes.forEach(s => { if (s.audio) buf.set(s.audio.subarray(0, Math.max(0, Math.min(s.audio.length, buf.length - Math.round(s.aStart * RATE)))), Math.round(s.aStart * RATE)); });
  if (intro) chime(buf, 0.35, [[523, 3, .16], [784, 3, .14], [1047, 2.6, .12]]);
  if (hasOutro) {
    chime(buf, outroAt + 0.5, [[1047, 2.6, .12], [784, 3, .13], [659, 3, .13], [523, 2.4, .15]]);
    if (outroAudio) { const at = Math.round((outroAt + oaAt) * RATE); for (let i = 0; i < outroAudio.length && at + i < buf.length; i++) buf[at + i] += outroAudio[i]; }
  }
  return { scenes, total, buf, title: P.title, intro, outroAt, oDur, brand, mark: brand && bo.mark, bo, lesson: P.lesson ? P.lesson.label : '' };
}

/* ============================== الرسم على الـ canvas ============================== */
const EMOJI_FONT = '"Noto Color Emoji","Apple Color Emoji","Segoe UI Emoji","Segoe UI Symbol",sans-serif';
class Renderer {
  constructor(canvas, P, TL, imgs) {
    this.cv = canvas; this.P = P; this.TL = TL; this.imgs = imgs || {};
    const land = P.shape !== 'port';
    canvas.width = land ? 1280 : 720; canvas.height = land ? 720 : 1280;
    this.W = canvas.width; this.H = canvas.height; this.land = land; this.u = Math.min(this.W, this.H) / 720;
    this.T = THEMES[P.theme] || THEMES.grape; this.rtl = LANGS[P.lang].dir === 'rtl';
    this.toon = !!P.toon; if (this.toon) this.T = TOON_T; this._tk = 0;
    this.ctx = canvas.getContext('2d'); this.bg = this.makeBg();
    this.blobs = Array.from({ length: 6 }, (_, i) => ({ x: Math.random(), y: Math.random(), r: 0.18 + Math.random() * 0.22, sp: 0.02 + Math.random() * 0.03, ph: i * 1.7 }));
  }
  makeBg() {
    const c = document.createElement('canvas'); c.width = this.W; c.height = this.H; const x = c.getContext('2d'); const T = this.T;
    if (this.toon) { // أوضة كرتون: حيطة فاتحة بخطوط خفيفة + أرضية خشب
      const W = this.W, H = this.H, u = this.u, fy = H * (this.land ? 0.8 : 0.86);
      let g = x.createLinearGradient(0, 0, 0, fy); g.addColorStop(0, '#FFF3DF'); g.addColorStop(1, '#FBE0BE'); x.fillStyle = g; x.fillRect(0, 0, W, fy);
      x.fillStyle = 'rgba(255,255,255,.35)'; for (let xx = 0; xx < W; xx += 60 * u) x.fillRect(xx, 0, 22 * u, fy);
      g = x.createLinearGradient(0, fy, 0, H); g.addColorStop(0, '#E6BC86'); g.addColorStop(1, '#D9A86E'); x.fillStyle = g; x.fillRect(0, fy, W, H - fy);
      x.fillStyle = '#C98F55'; x.fillRect(0, fy, W, 10 * u); x.strokeStyle = 'rgba(120,70,30,.18)'; x.lineWidth = 2 * u;
      for (let yy = fy + 30 * u; yy < H; yy += 34 * u) { x.beginPath(); x.moveTo(0, yy); x.lineTo(W, yy); x.stroke(); }
      return c;
    }
    const g = x.createLinearGradient(0, 0, this.W, this.H); g.addColorStop(0, T.bg1); g.addColorStop(1, T.bg2); x.fillStyle = g; x.fillRect(0, 0, this.W, this.H);
    x.fillStyle = T.dot; const s = 34 * this.u;
    for (let yy = s / 2; yy < this.H; yy += s) for (let xx = s / 2; xx < this.W; xx += s) { x.beginPath(); x.arc(xx, yy, 1.6 * this.u, 0, 7); x.fill(); }
    return c;
  }
  font(size, w = 700) { return w + ' ' + Math.round(size) + 'px Cairo, "Noto Sans Arabic", system-ui, sans-serif'; }
  wrap(text, maxW) {
    const ctx = this.ctx; const words = String(text || '').split(/\s+/).filter(Boolean); const lines = []; let line = '';
    words.forEach(w => {
      const t = line ? line + ' ' + w : w;
      if (line && ctx.measureText(t).width > maxW) { lines.push(line); line = w; } else line = t;
      while (ctx.measureText(line).width > maxW && line.length > 1) { let k = line.length - 1; while (k > 1 && ctx.measureText(line.slice(0, k)).width > maxW) k--; lines.push(line.slice(0, k)); line = line.slice(k); }
    });
    if (line) lines.push(line); return lines;
  }
  fit(text, maxW, maxH, big, small, w = 700, lh = 1.35) {
    const ctx = this.ctx;
    for (let s = big; s >= small; s -= 2) {
      ctx.font = this.font(s, w); const lines = this.wrap(text, maxW);
      if (lines.length * s * lh <= maxH && lines.every(l => ctx.measureText(l).width <= maxW * 1.02)) return { s, lines, lh: s * lh, w };
    }
    ctx.font = this.font(small, w); let lines = this.wrap(text, maxW); const max = Math.max(1, Math.floor(maxH / (small * lh)));
    if (lines.length > max) { lines = lines.slice(0, max); lines[max - 1] += '…'; }
    return { s: small, lines, lh: small * lh, w };
  }
  /** يكتب سطور: align = 'start' | 'center'. x = حافة البداية (يمين في العربي) أو المنتصف. */
  lines(F, x, y, color, align = 'start', vcenter = false) {
    const ctx = this.ctx; ctx.font = this.font(F.s, F.w); ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
    let yy = vcenter ? y - (F.lines.length - 1) * F.lh / 2 : y + F.lh / 2;
    F.lines.forEach(l => { ctx.fillText(l, x, yy); yy += F.lh; });
    return F.lines.length * F.lh;
  }
  rr(x, y, w, h, r, fill, stroke) {
    const ctx = this.ctx; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else { ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
    if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2 * this.u; ctx.stroke(); }
  }
  emoji(e, x, y, size, t, pop) {
    const ctx = this.ctx; const T = this.T; const p = ease(pop);
    ctx.save(); ctx.globalAlpha *= p;
    const gl = ctx.createRadialGradient(x, y, 0, x, y, size * 0.95); gl.addColorStop(0, T.light ? 'rgba(255,255,255,.95)' : 'rgba(255,255,255,.22)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(x, y, size * 0.95, 0, 7); ctx.fill();
    ctx.translate(x, y + Math.sin(t * 2.2) * 6 * this.u); const sc = 0.6 + 0.4 * p + (pop < 1 ? Math.sin(p * Math.PI) * 0.15 : 0); ctx.scale(sc, sc); ctx.rotate(Math.sin(t * 1.3) * 0.05);
    ctx.font = Math.round(size) + 'px ' + EMOJI_FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#000'; ctx.fillText(e, 0, size * 0.04);
    ctx.restore();
  }
  bgDraw(t) {
    const ctx = this.ctx; ctx.drawImage(this.bg, 0, 0); if (this.toon) return;
    this.blobs.forEach(b => {
      const x = (b.x + Math.sin(t * b.sp * 6 + b.ph) * 0.08) * this.W, y = (b.y + Math.cos(t * b.sp * 5 + b.ph) * 0.08) * this.H, r = b.r * Math.max(this.W, this.H);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, this.T.light ? 'rgba(255,255,255,.35)' : 'rgba(255,255,255,.07)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    });
  }
  current(t) { const s = this.TL.scenes; for (let i = 0; i < s.length; i++) if (t < s[i].end) return s[i]; return s[s.length - 1]; }

  draw(t) {
    const ctx = this.ctx, W = this.W, H = this.H, u = this.u, T = this.T;
    ctx.save(); ctx.direction = this.rtl ? 'rtl' : 'ltr';
    if (this.TL.brand && (t < this.TL.intro || t >= this.TL.outroAt)) {
      const intro = t < this.TL.intro;
      this.brandFrame(intro ? t : t - this.TL.outroAt, intro);
      if (intro && t > this.TL.intro - 0.45) { // انتقال ناعم للمشهد الأول
        const a = (t - (this.TL.intro - 0.45)) / 0.45; ctx.globalAlpha = ease(a); this.bgDraw(t); ctx.globalAlpha = 1;
      }
      ctx.restore(); return;
    }
    this.bgDraw(t);
    const S1 = this.current(t); if (!S1) { ctx.restore(); return; }
    const lt = t - S1.start;
    // دخول وخروج المشهد
    const fin = ease(lt / 0.45), fout = clamp((S1.dur - lt) / 0.35, 0, 1);
    const room = this.toon && placeOf(S1.sc) === 'room';
    if (this.toon && !room) { // السبورة ثابتة، إلا لو المشهد اللي قبله/بعده أوضة مريض (يبقى تظهر وتختفي بنعومة)
      const nb = [this.TL.scenes[S1.i - 1], this.TL.scenes[S1.i + 1]].some(x => x && placeOf(x.sc) === 'room');
      ctx.globalAlpha = nb ? Math.min(fin, fout) : 1; this.toonBoard(); ctx.globalAlpha = 1;
    }
    ctx.globalAlpha = Math.min(fin, fout);
    this.drawScene(S1, lt);
    ctx.globalAlpha = 1;
    if (this.toon && !room) this.toonActor(t, S1, lt);
    this.chrome(t, S1);
    ctx.restore();
  }

  /** لوجو نيرسورا (نفس nursy/brand/logo.svg): مربع متدرّج + حرف n أبيض بيترسم + نقطة نور دهبي. */
  logo(cx, cy, size, k) { // k من 0 لـ 1 = تقدّم الرسم
    const ctx = this.ctx, s = size / 512; ctx.save(); ctx.translate(cx - size / 2, cy - size / 2); ctx.scale(s, s);
    const g = ctx.createLinearGradient(0, 0, 512, 512); g.addColorStop(0, '#12B39C'); g.addColorStop(.55, '#0E7C8C'); g.addColorStop(1, '#3B3FB8');
    ctx.shadowColor = 'rgba(0,0,0,.25)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 14;
    ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(0, 0, 512, 512, 116); else ctx.rect(0, 0, 512, 512); ctx.fillStyle = g; ctx.fill();
    ctx.shadowColor = 'transparent';
    const a = clamp((k - 0.15) / 0.5, 0, 1); // الحرف
    if (a > 0) {
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 64; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const L = 138 + Math.PI * 100 + 138; ctx.setLineDash([L * ease(a), L]);
      ctx.beginPath(); ctx.moveTo(156, 388); ctx.lineTo(156, 250); ctx.arc(256, 250, 100, Math.PI, 0); ctx.lineTo(356, 388); ctx.stroke(); ctx.setLineDash([]);
    }
    const d = clamp((k - 0.6) / 0.3, 0, 1); // النقطة الدهبي
    if (d > 0) {
      const pop = ease(d) + Math.sin(d * Math.PI) * 0.25;
      const gl = ctx.createRadialGradient(372, 138, 0, 372, 138, 92 * pop + 1); gl.addColorStop(0, 'rgba(255,211,107,.95)'); gl.addColorStop(.45, 'rgba(255,176,32,.5)'); gl.addColorStop(1, 'rgba(255,176,32,0)');
      ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(372, 138, 92 * pop, 0, 7); ctx.fill();
      ctx.fillStyle = '#FFB020'; ctx.beginPath(); ctx.arc(372, 138, 38 * pop, 0, 7); ctx.fill();
      ctx.fillStyle = '#FFF3D1'; ctx.beginPath(); ctx.arc(360, 126, 12 * pop, 0, 7); ctx.fill();
    }
    ctx.restore();
  }
  brandFrame(lt, intro) {
    const ctx = this.ctx, W = this.W, H = this.H, u = this.u, D = intro ? BRAND.intro : (this.TL.oDur || BRAND.outro); const bo = this.TL.bo || BO();
    const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#0FA38F'); g.addColorStop(.55, '#0C6F80'); g.addColorStop(1, '#3236A6');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // دواير نور بتتحرك ببطء
    for (let i = 0; i < 5; i++) {
      const x = W * (0.15 + 0.2 * i) + Math.sin(lt * 0.6 + i) * 30 * u, y = H * (0.25 + 0.5 * ((i * 37) % 10) / 10) + Math.cos(lt * 0.5 + i * 2) * 30 * u, r = (120 + i * 30) * u;
      const rg = ctx.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, 'rgba(255,255,255,.10)'); rg.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = rg; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    const big = !intro && bo.text; // النهاية فيها جملة زيادة: نطلّع اللوجو لفوق ونصغّره شوية
    const k = clamp(lt / 1.4, 0, 1), size = (this.land ? (big ? 170 : 210) : 240) * u * (0.7 + 0.3 * ease(lt / 0.6));
    const cy = H / 2 - (this.land ? (big ? 165 : 70) : (big ? 200 : 120)) * u;
    ctx.globalAlpha = ease(lt / 0.35); this.logo(W / 2, cy, size, intro ? k : Math.max(k, 0.6 + 0.4 * k));
    const ta = ease((lt - (intro ? 1.1 : 0.5)) / 0.5); ctx.globalAlpha = ta;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff'; ctx.direction = 'rtl';
    let y = cy + size / 2 + 62 * u + (1 - ta) * 20 * u;
    ctx.font = this.font(64 * u, 900); ctx.fillText(BRAND.name, W / 2, y); y += 58 * u;
    ctx.direction = 'ltr'; ctx.font = this.font(30 * u, 700); ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fillText(BRAND.en, W / 2, y); ctx.direction = 'rtl';
    const sa = ease((lt - (intro ? 1.6 : 1.0)) / 0.5); ctx.globalAlpha = sa; y += 62 * u;
    if (!intro && bo.text) { // «الفيديو ده مقدّم من نيرسورا» بتظهر مع الصوت
      const pa = ease((lt - 1.3) / 0.5); ctx.save(); ctx.globalAlpha = pa;
      ctx.direction = /[\u0600-\u06FF]/.test(bo.text) ? 'rtl' : 'ltr';
      const F0 = this.fit(bo.text, Math.min(W - 100 * u, 1000 * u), 2 * 44 * u * 1.3, 42 * u, 24 * u, 900, 1.3);
      this.lines(F0, W / 2, y + (1 - pa) * 14 * u, '#FFD36B', 'center'); ctx.restore(); ctx.direction = 'rtl';
      y += F0.lines.length * F0.lh + 22 * u; ctx.globalAlpha = ease((lt - 1.9) / 0.5);
    }
    const line = intro ? (this.TL.lesson || this.TL.title || '') : (bo.sub || '');
    if (line) {
      ctx.direction = /[\u0600-\u06FF]/.test(line) || !/[A-Za-z\u00C0-\u024F\u0400-\u04FF]/.test(line) ? 'rtl' : 'ltr';
      const F = this.fit(line, Math.min(W - 120 * u, 900 * u), 90 * u, 30 * u, 20 * u, 800);
      const bw = Math.min(W - 80 * u, Math.max(...F.lines.map(l => { ctx.font = this.font(F.s, 800); return ctx.measureText(l).width; })) + 56 * u), bh = F.lines.length * F.lh + 22 * u;
      this.rr(W / 2 - bw / 2, y - 6 * u, bw, bh, bh / 2 > 30 * u ? 26 * u : bh / 2, 'rgba(255,255,255,.16)'); this.lines(F, W / 2, y - 6 * u + bh / 2, '#fff', 'center', true); y += bh + 24 * u;
    }
    if (!intro) { ctx.globalAlpha = ease((lt - 1.5) / 0.5); ctx.direction = 'ltr'; ctx.font = this.font(22 * u, 700); ctx.fillStyle = '#FFD36B'; ctx.fillText(BRAND.url, W / 2, y + 10 * u); }
    // دخول وخروج
    ctx.globalAlpha = 1;
    const fade = intro ? clamp((lt - (D - 0.45)) / 0.45, 0, 1) : 1 - clamp(lt / 0.4, 0, 1);
    if (fade > 0) { ctx.fillStyle = `rgba(255,255,255,${fade * (intro ? 0.9 : 0.6)})`; ctx.fillRect(0, 0, W, H); }
    if (!intro && lt > D - 0.6) { ctx.fillStyle = `rgba(0,0,0,${clamp((lt - (D - 0.6)) / 0.6, 0, 1) * 0.85})`; ctx.fillRect(0, 0, W, H); }
  }

  chrome(t, S1) {
    const ctx = this.ctx, W = this.W, H = this.H, u = this.u, T = this.T, m = 40 * u;
    let markW = 0;
    if (this.TL.mark) { // لوجو نيرسورا صغير فوق طول الشرح
      const ls = 40 * u, x0 = this.rtl ? m : W - m; ctx.save(); ctx.globalAlpha = 0.92 * ease((t - this.TL.intro) / 0.6);
      ctx.font = this.font(22 * u, 900); ctx.direction = 'ltr'; const tw = ctx.measureText(BRAND.en).width;
      const bw = ls + tw + 26 * u, bx = this.rtl ? x0 : x0 - bw;
      this.rr(bx - 4 * u, 20 * u, bw + 8 * u, ls + 4 * u, (ls + 4 * u) / 2, T.light ? 'rgba(255,255,255,.8)' : 'rgba(0,0,0,.22)');
      this.logo(bx + ls / 2, 22 * u + ls / 2, ls, 1);
      ctx.fillStyle = T.light ? '#0E6B78' : '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(BRAND.en, bx + ls + 10 * u, 22 * u + ls / 2 + 1 * u);
      ctx.restore(); markW = bw + 22 * u;
    }
    // العنوان الصغير فوق
    if (S1.sc.kind !== 'title') {
      ctx.font = this.font(20 * u, 700); const tt = this.TL.title.length > 48 ? this.TL.title.slice(0, 46) + '…' : this.TL.title;
      const tw = ctx.measureText(tt).width + 34 * u; const x = this.rtl ? W - m - tw : m;
      this.rr(x, 22 * u, tw, 40 * u, 20 * u, T.card); ctx.fillStyle = T.sub; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(tt, x + tw / 2, 43 * u);
      // نقط المشاهد
      // (Ahmed: «النقط البرتقالي بتعدّي على الشرايح الموجودة وبعدين بتثبت… خليها أرقام»): كانت ١٤ نقطة بس، فبعد المشهد ١٤ تفضل واقفة.
      // لحد ١٢ مشهد نقط (واحدة لكل مشهد)، أكتر من كده رقم «٨ / ٣٧»
      const n = this.TL.scenes.length;
      if (n <= 12) {
        const dw = 10 * u, gap = 8 * u; const total = n * (dw + gap);
        let dx = this.rtl ? m + markW + total : W - m - markW - total;
        for (let i = 0; i < n; i++) {
          const on = i === S1.i; ctx.fillStyle = on ? T.acc : T.cardLine;
          const xx = this.rtl ? dx - i * (dw + gap) - dw : dx + i * (dw + gap);
          this.rr(xx, 38 * u, on ? dw * 2 : dw, dw, dw / 2, ctx.fillStyle);
        }
      } else {
        const a = String(S1.i + 1), b = ' / ' + n; ctx.save(); ctx.direction = 'ltr'; ctx.textBaseline = 'middle';
        ctx.font = this.font(24 * u, 900); const wa = ctx.measureText(a).width; ctx.font = this.font(20 * u, 700); const wb = ctx.measureText(b).width;
        const pw = wa + wb + 30 * u, px = this.rtl ? m + markW : W - m - markW - pw;
        this.rr(px, 22 * u, pw, 40 * u, 20 * u, T.card);
        ctx.textAlign = 'left'; ctx.font = this.font(24 * u, 900); ctx.fillStyle = T.acc; ctx.fillText(a, px + 15 * u, 43 * u);
        ctx.font = this.font(20 * u, 700); ctx.fillStyle = T.sub; ctx.fillText(b, px + 15 * u + wa, 43 * u); ctx.restore();
      }
    }
    // الترجمة
    {
      // تحت خالص: الترجمة العربي الثابتة (لو اللغة مش عربي)، وفوقها الكلام اللي بيتقال
      let base = H - (this.land ? 30 : 90) * u; let maxW = Math.min(W - 2 * m, 1000 * u), bcx = W / 2;
      if (this.toon) { const B = this.boardRect(); maxW = B.x1 - B.x0; bcx = (B.x0 + B.x1) / 2; base = this.land ? H - 26 * u : B.y1 + 78 * u; }
      const box = (text, rtl, size, color, bg) => {
        ctx.save(); ctx.direction = rtl ? 'rtl' : 'ltr';
        const F = this.fit(text, maxW - 40 * u, 2 * size * 1.35, size, size * 0.72, 700);
        const bh = F.lines.length * F.lh + 16 * u; const by = base - bh; const bw = Math.min(maxW, Math.max(...F.lines.map(l => { ctx.font = this.font(F.s, 700); return ctx.measureText(l).width; })) + 44 * u);
        this.rr(bcx - bw / 2, by, bw, bh, 14 * u, bg);
        this.lines(F, bcx, by + bh / 2, color, 'center', true); ctx.restore();
        base = by - 8 * u;
      };
      if (S1.arSubs && S1.arSubs.length) {
        const ar = S1.arSubs.find(s => t >= s.a && t < s.b + 0.15) || (t >= S1.arSubs[0].a ? S1.arSubs.filter(s => s.a <= t).pop() : null);
        if (ar) box(ar.t, true, 26 * u, '#FFE08A', 'rgba(0,0,0,.72)'); else base -= 52 * u;
      }
      if (this.P.subs !== false && !this.toon) { // في الكرتون الكلام في فقاعة جنب الشخصية
        const sub = S1.subs.find(s => t >= s.a && t < s.b + 0.15);
        if (sub) box(sub.t, this.rtl, 28 * u, '#fff', 'rgba(0,0,0,.62)');
      }
    }
    // شريط التقدّم
    const p = clamp(t / this.TL.total, 0, 1); ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(0, H - 6 * u, W, 6 * u);
    ctx.fillStyle = T.acc; if (this.rtl) ctx.fillRect(W - W * p, H - 6 * u, W * p, 6 * u); else ctx.fillRect(0, H - 6 * u, W * p, 6 * u);
  }

  /** المساحات: نص (يمين في العربي) + صورة/إيموجي (الناحية التانية). في الطولي الإيموجي فوق. */
  /** الكرتون: السبورة (الصورة + النقط جوّاها، ومفيش كلام فوق الصورة) */
  hasTwo() { return this.P.subs !== false && !isAr(this.P.lang) && this.P.subAr !== false && this.P.scenes.some(s => s.ar && s.ar.length); }
  boardRect() {
    const W = this.W, H = this.H, u = this.u, two = this.hasTwo();
    return this.land ? { x0: W * 0.33, x1: W - 26 * u, y0: 76 * u, y1: H - (two ? 104 : 30) * u } : { x0: 22 * u, x1: W - 22 * u, y0: 76 * u, y1: (two ? 700 : 770) * u };
  }
  toonBoard() {
    const ctx = this.ctx, u = this.u, B = this.boardRect();
    ctx.save(); ctx.shadowColor = 'rgba(80,50,20,.25)'; ctx.shadowBlur = 22 * u; ctx.shadowOffsetY = 8 * u;
    this.rr(B.x0 - 10 * u, B.y0 - 10 * u, B.x1 - B.x0 + 20 * u, B.y1 - B.y0 + 20 * u, 22 * u, '#B9814D'); ctx.restore();
    this.rr(B.x0, B.y0, B.x1 - B.x0, B.y1 - B.y0, 14 * u, '#FFFFFF');
    const g = ctx.createLinearGradient(B.x0, B.y0, B.x1, B.y1); g.addColorStop(0, 'rgba(120,160,255,.06)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(120,160,255,.05)');
    ctx.fillStyle = g; ctx.fillRect(B.x0, B.y0, B.x1 - B.x0, B.y1 - B.y0);
  }
  /** قد إيه الشخصية بتتكلم دلوقتي (٠–١): من الصوت نفسه، ولو مفيش صوت من وقت الترجمة */
  talkAmp(S1, t) {
    let v = 0; const a = S1.audio;
    if (a) { const i0 = Math.round((t - S1.aStart) * RATE); if (i0 >= 0 && i0 < a.length) { let s2 = 0, n = 0; for (let i = Math.max(0, i0 - 700); i < Math.min(a.length, i0 + 700); i += 4) { s2 += a[i] * a[i]; n++; } v = clamp(Math.sqrt(s2 / Math.max(1, n)) * 7 - 0.06, 0, 1); } }
    else if (S1.subs.some(s => t >= s.a && t < s.b)) v = clamp(0.2 + 0.6 * Math.abs(Math.sin(t * 13)) * (0.6 + 0.4 * Math.sin(t * 5.3)), 0, 1);
    this._tk = this._tk * 0.35 + v * 0.65; return this._tk;
  }
  toonActor(t, S1, lt) {
    const W = this.W, H = this.H, u = this.u, land = this.land, sc = S1.sc;
    const s = (land ? H * 0.6 : H * 0.34) / 600, cx = land ? W * 0.165 : W * 0.24, fy = land ? H * 0.965 : H - 22 * u;
    const talk = this.talkAmp(S1, t);
    let point = 0; (S1.reveal || []).forEach(r => { const d = lt - r; if (d >= -0.1 && d < 1.8) point = Math.max(point, ease((d + 0.1) / 0.35) * clamp((1.8 - d) / 0.4, 0, 1)); });
    const pose = sc.kind === 'title' || (sc.kind === 'summary' && lt > S1.dur - 1.6) ? 'wave' : sc.kind === 'quiz' && lt < S1.answerAt ? 'think' : 'talk';
    if (sc.kind === 'quiz' && lt >= S1.answerAt) point = Math.max(point, clamp(1 - (lt - S1.answerAt - 1.5) / 0.5, 0, 1));
    this.drawToon(cx, fy, s, t, talk, pose, point, this.P.liveWho === 'm' ? 'm' : 'f');
    if (this.P.subs === false) return;
    const sub = S1.subs.find(x => t >= x.a && t < x.b + 0.15); if (!sub) return;
    const ctx = this.ctx, O = '#2A2238', mouthY = fy - 425 * s;
    let x0, x1, ax, ay, F, bh, by;
    if (land) { x0 = 22 * u; x1 = W * 0.315; const yb = fy - 600 * s - 22 * u; F = this.fit(sub.t, x1 - x0 - 36 * u, Math.max(60 * u, yb - 92 * u), 27 * u, 18 * u, 700); bh = F.lines.length * F.lh + 26 * u; by = yb - bh; ax = cx + 10 * s; ay = fy - 590 * s; }
    else { x0 = W * 0.47; x1 = W - 20 * u; F = this.fit(sub.t, x1 - x0 - 36 * u, 250 * u, 30 * u, 20 * u, 700); bh = F.lines.length * F.lh + 26 * u; by = clamp(mouthY - bh / 2, this.boardRect().y1 + (this.hasTwo() ? 90 : 24) * u, H - 30 * u - bh); ax = cx + 100 * s; ay = mouthY; }
    const bw = x1 - x0, p = ease((t - sub.a) / 0.18), k = 0.9 + 0.1 * p;
    ctx.save(); ctx.globalAlpha *= 0.4 + 0.6 * p; ctx.translate(ax, ay); ctx.scale(k, k); ctx.translate(-ax, -ay);
    const tx = land ? clamp(ax, x0 + 30 * u, x1 - 30 * u) : x0, ty = land ? by + bh : clamp(ay, by + 22 * u, by + bh - 22 * u);
    ctx.beginPath(); if (land) { ctx.moveTo(tx - 16 * u, ty - 2 * u); ctx.lineTo(ax, ay - 12 * u); ctx.lineTo(tx + 16 * u, ty - 2 * u); } else { ctx.moveTo(tx + 2 * u, ty - 16 * u); ctx.lineTo(ax + 12 * u, ay); ctx.lineTo(tx + 2 * u, ty + 16 * u); }
    ctx.closePath(); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 3 * u; ctx.strokeStyle = O; ctx.stroke();
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.18)'; ctx.shadowBlur = 12 * u; ctx.shadowOffsetY = 4 * u; this.rr(x0, by, bw, bh, 22 * u, '#fff'); ctx.restore();
    this.rr(x0, by, bw, bh, 22 * u, null, O); ctx.lineWidth = 3 * u; ctx.strokeStyle = O; ctx.stroke();
    ctx.beginPath(); if (land) { ctx.moveTo(tx - 14 * u, ty - 3 * u); ctx.lineTo(tx + 14 * u, ty - 3 * u); ctx.lineTo(tx, ty + 6 * u); } else { ctx.moveTo(tx + 3 * u, ty - 14 * u); ctx.lineTo(tx + 3 * u, ty + 14 * u); ctx.lineTo(tx - 6 * u, ty); }
    ctx.closePath(); ctx.fillStyle = '#fff'; ctx.fill();
    ctx.direction = this.rtl ? 'rtl' : 'ltr'; this.lines(F, x0 + bw / 2, by + bh / 2, '#23213A', 'center', true);
    ctx.restore();
  }
  /** الشخصية نفسها (رسم كرتون أصلي بالكود): رجلين على الأرض عند (cx, fy)، s = المقاس. o.walk = مرحلة المشي، o.aim = 'right' تشاور يمين */
  drawToon(cx, fy, s, t, talk, pose, point, who, o = {}) {
    const ctx = this.ctx, O = '#2A2238', skin = '#F2C29B', scrub = '#1FA89A', scrubD = '#168A7E', E = (x, y, rx, ry) => ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    const sh = (fn, fill, lw = 5) => { ctx.beginPath(); fn(); if (fill) { ctx.fillStyle = fill; ctx.fill(); } ctx.lineWidth = lw; ctx.strokeStyle = O; ctx.stroke(); };
    const R = (x, y, w, h, r) => { if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); };
    ctx.save(); ctx.translate(cx, fy); ctx.scale(s, s); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.fillStyle = 'rgba(60,30,10,.16)'; ctx.beginPath(); E(0, 0, 150, 20); ctx.fill();
    const wk = o.walk != null ? Math.sin(o.walk) * 0.38 : 0;
    [[-39, wk], [39, -wk]].forEach(([lx, a]) => { ctx.save(); ctx.translate(lx, -178); ctx.rotate(a); sh(() => R(-29, 0, 58, 172, 26), scrubD); sh(() => E(-5 * Math.sign(lx) * 0 + (lx < 0 ? -5 : 5), 170, 46, 19), '#fff'); ctx.restore(); });
    const bob = o.walk != null ? Math.abs(Math.sin(o.walk)) * 10 : Math.sin(t * 2.4) * 4 + talk * 4; ctx.translate(0, -bob);
    sh(() => R(-24, -425, 48, 50, 12), skin); // الرقبة
    sh(() => { ctx.moveTo(-90, -392); ctx.quadraticCurveTo(-126, -382, -122, -300); ctx.lineTo(-118, -165); ctx.quadraticCurveTo(0, -150, 118, -165); ctx.lineTo(122, -300); ctx.quadraticCurveTo(126, -382, 90, -392); ctx.closePath(); }, scrub);
    sh(() => { ctx.moveTo(-34, -392); ctx.lineTo(0, -338); ctx.lineTo(34, -392); ctx.closePath(); }, skin, 4);
    sh(() => R(-86, -300, 46, 40, 8), scrubD, 4); ctx.strokeStyle = '#3B82F6'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(-74, -306); ctx.lineTo(-74, -284); ctx.stroke();
    sh(() => R(42, -320, 44, 28, 6), '#fff', 4); ctx.fillStyle = '#FF7A45'; ctx.fillRect(50, -310, 28, 6);
    ctx.strokeStyle = '#4B5565'; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(-44, -392); ctx.quadraticCurveTo(-40, -300, 0, -278); ctx.moveTo(44, -392); ctx.quadraticCurveTo(40, -300, 0, -278); ctx.lineTo(0, -252); ctx.stroke();
    sh(() => E(0, -240, 15, 15), '#C9D1DC', 4);
    // الدراعات: كتف → كوع → إيد (زوايا بالراديان، ٠ = يمين، π/2 = تحت)
    const arm = (sx, sy, a1, a2) => {
      const ex = sx + 92 * Math.cos(a1), ey = sy + 92 * Math.sin(a1), hx = ex + 86 * Math.cos(a2), hy = ey + 86 * Math.sin(a2);
      ctx.lineCap = 'round'; ctx.strokeStyle = O; ctx.lineWidth = 46; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.lineTo(hx, hy); ctx.stroke();
      ctx.strokeStyle = skin; ctx.lineWidth = 36; ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(hx, hy); ctx.stroke();
      ctx.strokeStyle = scrub; ctx.lineWidth = 36; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 70 * Math.cos(a1), sy + 70 * Math.sin(a1)); ctx.stroke();
      sh(() => E(hx + 6 * Math.cos(a2), hy + 6 * Math.sin(a2), 22, 22), skin, 5);
    };
    const L = (a, b, k) => a + (b - a) * k, sw = Math.sin(o.walk != null ? o.walk : t * 1.8) * (o.walk != null ? 0.3 : 0.05), g = talk * 0.25;
    const up = o.aim === 'right' || this.land ? [-0.35, -0.45] : [-1.15, -1.35];
    if (pose === 'wave') arm(100, -372, -0.95, -1.75 + 0.45 * Math.sin(t * 7));
    else arm(100, -372, L(Math.PI / 2 - 0.3 - g + sw, up[0], point), L(Math.PI / 2 - 0.2 - g + sw, up[1] + 0.06 * Math.sin(t * 6), point));
    if (pose === 'think') arm(-100, -372, Math.PI / 2 + 0.05, -0.75 + 0.05 * Math.sin(t * 2));
    else arm(-100, -372, Math.PI / 2 + 0.28 + g * 0.6 - sw, Math.PI / 2 + 0.18 - sw + g);
    ctx.save(); ctx.translate(0, -470); ctx.rotate(Math.sin(t * 1.7) * 0.05 + (pose === 'think' ? -0.08 : 0));
    this.toonHead(who, t, talk, { look: pose === 'think' ? [-2, -7] : [5, -1], think: pose === 'think' });
    ctx.restore(); ctx.restore();
  }
  /** راس كرتون عند (0,0). who: f / m / old_f / old_m. m: {look, think, eyes (حجم العين), lids (٠–١ مقفولة), mouth: smile|frown|big|o|wavy, brows: up|frown, tint, hj (لون الطرحة)} */
  toonHead(who, t, talk, m = {}) {
    const ctx = this.ctx, O = '#2A2238', skin = '#F2C29B', E = (x, y, rx, ry) => ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    const sh = (fn, fill, lw = 5) => { ctx.beginPath(); fn(); if (fill) { ctx.fillStyle = fill; ctx.fill(); } ctx.lineWidth = lw; ctx.strokeStyle = O; ctx.stroke(); };
    const old = /^old_/.test(who), f = /f$/.test(who);
    if (f) {
      const HJ = m.hj || '#EEE8FB';
      sh(() => { ctx.moveTo(-96, 18); ctx.quadraticCurveTo(-142, 96, -112, 112); ctx.lineTo(112, 112); ctx.quadraticCurveTo(142, 96, 96, 18); ctx.closePath(); }, HJ);
      sh(() => E(0, 2, 106, 116), HJ); sh(() => E(0, 10, 74, 84), skin);
    } else {
      sh(() => E(-84, 10, 14, 20), skin); sh(() => E(84, 10, 14, 20), skin); sh(() => E(0, 0, 84, 92), skin);
      const hc = old ? '#B9B9C3' : '#2B2B2B';
      if (!old) { ctx.fillStyle = 'rgba(45,35,35,.45)'; ctx.beginPath(); ctx.moveTo(-82, 10); ctx.quadraticCurveTo(-75, 100, 0, 100); ctx.quadraticCurveTo(75, 100, 82, 10); ctx.quadraticCurveTo(60, 72, 0, 74); ctx.quadraticCurveTo(-60, 72, -82, 10); ctx.fill(); }
      sh(() => { ctx.moveTo(-86, -8); ctx.quadraticCurveTo(-92, -98, 0, -100); ctx.quadraticCurveTo(92, -98, 86, -8); ctx.quadraticCurveTo(64, -58, 0, -60); ctx.quadraticCurveTo(-64, -58, -86, -8); ctx.closePath(); }, hc, 4);
    }
    if (m.puffy) { ctx.fillStyle = skin; ctx.strokeStyle = O; ctx.lineWidth = 4; [-1, 1].forEach(d => { ctx.beginPath(); E(d * (f ? 52 : 62), 26, 26 * m.puffy, 22 * m.puffy); ctx.fill(); ctx.stroke(); }); ctx.fillStyle = skin; ctx.beginPath(); E(0, f ? 14 : 4, f ? 70 : 80, f ? 78 : 86); ctx.fill(); }
    if (m.tint) { ctx.fillStyle = m.tint; ctx.beginPath(); E(0, f ? 10 : 0, f ? 74 : 84, f ? 84 : 92); ctx.fill(); }
    const ph = (t + (m.ph || 0)) % 3.7, bl0 = ph < 0.14 ? Math.max(0.08, Math.abs(ph / 0.07 - 1)) : 1, bl = Math.min(bl0, 1 - (m.lids || 0) * 0.85), es = m.eyes || 1, look = m.look || [0, 0];
    [-30, 30].forEach(ex => {
      if (m.closed) { ctx.strokeStyle = O; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(ex - 15, -4); ctx.quadraticCurveTo(ex, 6, ex + 15, -4); ctx.stroke(); if (old) { ctx.lineWidth = 4; ctx.strokeStyle = '#5B6475'; ctx.beginPath(); ctx.arc(ex, -4, 22, 0, Math.PI * 2); ctx.stroke(); } return; }
      sh(() => E(ex, -4, 15 * es, 19 * es * bl), '#fff', 4);
      if (bl > 0.3) { ctx.fillStyle = O; ctx.beginPath(); E(ex + look[0], -2 + look[1] * bl, 8.5, 8.5 * Math.min(1, bl * 1.2)); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); E(ex + look[0] + 3, -5 + look[1] * bl, 2.8, 2.8); ctx.fill(); }
      if (m.lids > 0.2) { ctx.strokeStyle = O; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(ex - 15, -4 - 19 * bl); ctx.lineTo(ex + 15, -4 - 19 * bl); ctx.stroke(); }
      ctx.strokeStyle = O; ctx.lineWidth = 6; const by = -36 - talk * 6 - (m.think && ex < 0 ? 6 : 0) - (m.brows === 'up' ? 8 : 0) - (es - 1) * 20;
      ctx.beginPath(); if (m.brows === 'frown') { ctx.moveTo(ex - 16, by + (ex < 0 ? -2 : 8)); ctx.lineTo(ex + 16, by + (ex < 0 ? 8 : -2)); } else { ctx.moveTo(ex - 16, by + 4); ctx.quadraticCurveTo(ex, by - 6, ex + 16, by + 4); } ctx.stroke();
      if (f && !old) { ctx.lineWidth = 3.5; ctx.beginPath(); const sx2 = ex + (ex < 0 ? -14 : 14); ctx.moveTo(sx2, -12); ctx.lineTo(sx2 + (ex < 0 ? -7 : 7), -18); ctx.stroke(); }
      if (old) { ctx.lineWidth = 4; ctx.strokeStyle = '#5B6475'; ctx.beginPath(); ctx.arc(ex, -4, 22, 0, Math.PI * 2); ctx.stroke(); }
    });
    if (old) { ctx.strokeStyle = '#5B6475'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-8, -6); ctx.lineTo(8, -6); ctx.stroke(); ctx.strokeStyle = 'rgba(42,34,56,.35)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-26, 30); ctx.quadraticCurveTo(-34, 40, -26, 50); ctx.moveTo(26, 30); ctx.quadraticCurveTo(34, 40, 26, 50); ctx.stroke(); }
    ctx.fillStyle = 'rgba(255,110,110,.28)'; ctx.beginPath(); E(-50, 24, 13, 10); E(50, 24, 13, 10); ctx.fill();
    ctx.strokeStyle = '#D9946A'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-3, 6); ctx.quadraticCurveTo(7, 18, -6, 21); ctx.stroke();
    if (/^m$/.test(who)) { ctx.fillStyle = 'rgba(45,35,35,.75)'; ctx.beginPath(); E(0, 33, 22, 6); ctx.fill(); }
    const mo = m.mouth || 'smile'; ctx.strokeStyle = O; ctx.lineWidth = 5;
    if (talk >= 0.08) {
      const rx = 16 + 6 * talk, ry = 5 + 17 * talk;
      sh(() => E(0, 46, rx, ry), '#7A2338', 4);
      ctx.save(); ctx.beginPath(); E(0, 46, rx - 2, ry - 2); ctx.clip();
      ctx.fillStyle = '#F07A8A'; ctx.beginPath(); E(0, 46 + ry * 0.75, rx * 0.7, ry * 0.5); ctx.fill();
      if (talk > 0.35) { ctx.fillStyle = '#fff'; ctx.fillRect(-rx, 46 - ry, rx * 2, ry * 0.38); }
      ctx.restore();
    } else if (mo === 'frown') { ctx.beginPath(); ctx.moveTo(-18, 52); ctx.quadraticCurveTo(0, 38, 18, 52); ctx.stroke(); }
    else if (mo === 'big') { sh(() => { ctx.moveTo(-24, 40); ctx.quadraticCurveTo(0, 70, 24, 40); ctx.closePath(); }, '#7A2338', 4); }
    else if (mo === 'o') sh(() => E(0, 47, 8, 10), '#7A2338', 4);
    else if (mo === 'slack') sh(() => E(4, 48, 10, 6), '#7A2338', 4);
    else if (mo === 'wavy') { ctx.beginPath(); ctx.moveTo(-18, 46); ctx.quadraticCurveTo(-9, 40, 0, 46); ctx.quadraticCurveTo(9, 52, 18, 46); ctx.stroke(); }
    else { ctx.beginPath(); ctx.moveTo(-20, 42); ctx.quadraticCurveTo(0, 58, 20, 42); ctx.stroke(); }
  }
  /** فقاعة كلام: box = {x0, x1, by (فوق), bh}, ذيل لـ (ax, ay) */
  speech(F, x0, x1, by, bh, ax, ay, p) {
    const ctx = this.ctx, u = this.u, O = '#2A2238', bw = x1 - x0, k = 0.9 + 0.1 * p;
    ctx.save(); ctx.globalAlpha *= 0.4 + 0.6 * p; ctx.translate(ax, ay); ctx.scale(k, k); ctx.translate(-ax, -ay);
    const tx = clamp(ax, x0 + 30 * u, x1 - 30 * u), below = ay > by + bh, ty = below ? by + bh : by;
    ctx.beginPath(); ctx.moveTo(tx - 16 * u, ty); ctx.lineTo(ax, ay); ctx.lineTo(tx + 16 * u, ty); ctx.closePath(); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 3 * u; ctx.strokeStyle = O; ctx.stroke();
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.18)'; ctx.shadowBlur = 12 * u; ctx.shadowOffsetY = 4 * u; this.rr(x0, by, bw, bh, 22 * u, '#fff'); ctx.restore();
    this.rr(x0, by, bw, bh, 22 * u, null, O); ctx.lineWidth = 3 * u; ctx.strokeStyle = O; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.fillRect(tx - 14 * u, ty - 4 * u, 28 * u, 8 * u);
    ctx.direction = this.rtl ? 'rtl' : 'ltr'; this.lines(F, x0 + bw / 2, by + bh / 2, '#23213A', 'center', true);
    ctx.restore();
  }
  /** أوضة المريض: الممرض/ة بيدخل، المريض على السرير، وكل عرض بيحصل في الوقت اللي بيتقال فيه */
  roomScene(S1, lt) {
    const ctx = this.ctx, W = this.W, H = this.H, u = this.u, sc = S1.sc, t = S1.start + lt, land = this.land, T = this.T, O = '#2A2238';
    if (!S1._cues) { const a0 = S1.aStart - S1.start; S1._cues = cuesOf(sc).map(c => ({ fx: c.fx, at: a0 + (S1.smap ? S1.smap(c.f) : c.f * S1.ad) - 0.15, emoji: c.emoji, label: c.label })); }
    const C = S1._cues, on = fx => { const c = C.find(x => x.fx === fx); return c && lt >= c.at ? clamp((lt - c.at) / 0.5, 0, 1) : 0; }, has = fx => on(fx) > 0;
    const y0 = (land ? 196 : 392) * u, k = land ? Math.min(W / 1000, (H - y0) / 560) : W / 850, x0 = land ? (W - 1000 * k) / 2 : W / 2 - 555 * k, wallY = y0 + 430 * k;
    // الحيطة والأرض (الشاشة كلها)
    let g = ctx.createLinearGradient(0, 0, 0, wallY); g.addColorStop(0, '#EAF6F3'); g.addColorStop(1, '#D3ECE6'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, wallY);
    ctx.fillStyle = '#C9D3DD'; ctx.fillRect(0, wallY, W, H - wallY); ctx.fillStyle = '#9FB0C0'; ctx.fillRect(0, wallY, W, 8 * u);
    ctx.strokeStyle = 'rgba(80,100,120,.18)'; ctx.lineWidth = 2 * u; for (let xx = -W; xx < W * 2; xx += 70 * u) { ctx.beginPath(); ctx.moveTo(xx, wallY); ctx.lineTo(xx + (xx - W / 2) * 0.6, H); ctx.stroke(); }
    // العنوان + الكلمات المهمة فوق (مش فوق الصورة)
    const R0 = { tx0: 40 * u, tx1: W - 40 * u, ty0: 78 * u };
    const hh = this.heading(sc, R0, lt, land ? 38 : 40); const items = sceneItems(sc), rv = S1.reveal || [];
    { let cx = this.rtl ? W - 40 * u : 40 * u, cy = R0.ty0 + hh + (land ? 4 : 10) * u; const fs = (land ? 22 : 24) * u, ch = fs * 1.75;
      items.forEach((it, i) => { const p = ease((lt - (rv[i] || 0)) / 0.4); if (p <= 0) return; ctx.font = this.font(fs, 700); const txt = it.length > 46 ? it.slice(0, 44) + '…' : it; const w = ctx.measureText(txt).width + 30 * u;
        if (land ? (this.rtl ? cx - w < 40 * u : cx + w > W - 40 * u) : true) { if (land || i) { cx = this.rtl ? W - 40 * u : 40 * u; cy += ch + 8 * u; } }
        const bx = this.rtl ? cx - w : cx; ctx.save(); ctx.globalAlpha *= p; ctx.translate(0, (1 - p) * 10 * u); this.rr(bx, cy, w, ch, ch / 2, '#fff', 'rgba(42,34,56,.25)');
        ctx.fillStyle = T.text; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, bx + w / 2, cy + ch / 2 + 1 * u); ctx.restore();
        cx = this.rtl ? cx - w - 10 * u : cx + w + 10 * u; }); }
    ctx.save(); ctx.translate(x0, y0); ctx.scale(k, k); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const E = (x, y, rx, ry) => ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2), RR = (x, y, w, h, r) => { if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); };
    const sh = (fn, fill, lw = 4) => { ctx.beginPath(); fn(); if (fill) { ctx.fillStyle = fill; ctx.fill(); } ctx.lineWidth = lw; ctx.strokeStyle = O; ctx.stroke(); };
    // شباك + تكييف
    sh(() => RR(300, 40, 150, 150, 10), '#BFE6FF'); ctx.strokeStyle = O; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(375, 40); ctx.lineTo(375, 190); ctx.moveTo(300, 115); ctx.lineTo(450, 115); ctx.stroke();
    sh(() => { ctx.moveTo(290, 30); ctx.lineTo(330, 30); ctx.quadraticCurveTo(320, 120, 334, 200); ctx.lineTo(290, 200); ctx.closePath(); }, '#F7C873');
    sh(() => RR(520, 18, 170, 52, 10), '#fff'); ctx.strokeStyle = 'rgba(42,34,56,.4)'; ctx.lineWidth = 3; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(535, 54 + i * 5); ctx.lineTo(675, 54 + i * 5); ctx.stroke(); }
    // جهاز القلب
    const fast = has('fast_pulse'), slow = has('slow_pulse'), hr = fast ? 132 : slow ? 46 : 82, spd = fast ? 2.8 : slow ? 0.65 : 1.2;
    ctx.strokeStyle = O; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(950, 210); ctx.lineTo(950, 530); ctx.stroke(); sh(() => E(950, 532, 40, 8), '#8C9BB0');
    sh(() => RR(870, 110, 125, 100, 10), '#13202F');
    ctx.save(); ctx.beginPath(); ctx.rect(878, 118, 109, 60); ctx.clip(); ctx.strokeStyle = fast ? '#FF6B6B' : '#4ADE80'; ctx.lineWidth = 3; ctx.beginPath();
    for (let x = 0; x <= 109; x += 1.5) { const ph = ((x / 109) * 2.2 - t * spd) % 1, q = ph < 0 ? ph + 1 : ph; const y = 158 - (q > 0.42 && q < 0.46 ? (q - 0.42) / 0.04 * 34 : q >= 0.46 && q < 0.5 ? 34 - (q - 0.46) / 0.04 * 44 : q >= 0.5 && q < 0.53 ? -10 + (q - 0.5) / 0.03 * 10 : q > 0.62 && q < 0.72 ? Math.sin((q - 0.62) / 0.1 * Math.PI) * 6 : 0); x ? ctx.lineTo(878 + x, y) : ctx.moveTo(878, y); }
    ctx.stroke(); ctx.restore();
    ctx.direction = 'ltr'; ctx.font = this.font(22, 800); ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = fast || slow ? (Math.sin(t * 8) > -0.3 ? '#FF6B6B' : '#7f1d1d') : '#4ADE80'; ctx.fillText('♥ ' + hr, 882, 194);
    if (has('bp_high') || has('bp_low')) { ctx.font = this.font(17, 800); ctx.fillStyle = has('bp_high') ? '#FF6B6B' : '#7DD3FC'; ctx.fillText(has('bp_high') ? '170/105' : '85/50', 930, 194); }
    // محلول
    if (has('iv')) { sh(() => RR(918, 30, 40, 60, 10), 'rgba(190,230,255,.9)'); ctx.strokeStyle = '#7DB3D8'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(938, 90); ctx.quadraticCurveTo(880, 260, 752, 340); ctx.stroke(); ctx.fillStyle = '#7DB3D8'; ctx.beginPath(); E(938, 96 + ((t * 40) % 20), 3, 4); ctx.fill(); }
    // السرير
    const who = patientOf(sc), pf = /f$/.test(who);
    sh(() => RR(600, 150, 200, 190, 24), '#9FB7D6'); sh(() => E(700, 255, 88, 40), '#fff');
    const sk = '#F2C29B', gown = '#BFE3F5', jit = has('tremor') && !has('coma') ? 1 : 0, warmP = on('warm'), cold = has('cold') && warmP < 1, shiv = cold ? Math.sin(t * 50) * 2 * (1 - warmP) : 0;
    const breath = has('breathless') ? Math.sin(t * 9) * 5 : Math.sin(t * 2) * 1.5;
    ctx.save(); ctx.translate(shiv, 0);
    sh(() => RR(636, 262 - breath, 128, 110 + breath, 30), gown); ctx.fillStyle = 'rgba(42,34,56,.18)'; [[660, 300], [700, 320], [740, 296], [680, 345], [725, 350]].forEach(([x, y]) => { ctx.beginPath(); E(x, y, 4, 4); ctx.fill(); });
    if (has('itch')) { ctx.fillStyle = '#EF4444'; [[652, 330], [664, 322], [742, 334], [734, 326], [748, 320]].forEach(([x, y]) => { ctx.beginPath(); E(x, y, 3.5, 3.5); ctx.fill(); }); }
    sh(() => RR(688, 236, 24, 32, 8), sk);
    ctx.restore();
    sh(() => RR(470, 340, 420, 60, 22), '#F6B8C8'); ctx.strokeStyle = 'rgba(42,34,56,.25)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(490, 360); ctx.quadraticCurveTo(560, 372, 620, 358); ctx.stroke();
    ctx.save(); ctx.translate(shiv, 0);
    // الدراعات فوق البطانية (بترتعش لو فيه رعشة)
    const tr = j => jit ? Math.sin(t * 46 + j) * 5 : 0;
    [[650, 284, 664, 352, 0], [750, 284, 736, 352, 2]].forEach(([sx, sy, hx, hy, j]) => { const dx = tr(j), dy = tr(j + 1) * 0.6;
      ctx.strokeStyle = O; ctx.lineWidth = 30; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(hx + dx, hy + dy); ctx.stroke(); ctx.strokeStyle = sk; ctx.lineWidth = 22; ctx.stroke();
      ctx.strokeStyle = gown; ctx.lineWidth = 22; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + (hx - sx) * 0.4, sy + (hy - sy) * 0.4); ctx.stroke();
      if (jit) { ctx.strokeStyle = 'rgba(42,34,56,.55)'; ctx.lineWidth = 3; [-1, 1].forEach(sd => { ctx.beginPath(); ctx.arc(hx + dx, hy + dy, 20 + 4 * Math.abs(Math.sin(t * 12)), sd > 0 ? -0.6 : Math.PI - 0.6, sd > 0 ? 0.6 : Math.PI + 0.6); ctx.stroke(); }); } });
    if (warmP > 0) { // بطانية تقيلة دافية بتتفرد على المريض
      ctx.save(); ctx.beginPath(); ctx.rect(460, 290 + (1 - warmP) * 110, 440, 120); ctx.clip();
      sh(() => RR(478, 296, 404, 104, 26), '#F97316'); ctx.strokeStyle = 'rgba(255,237,213,.75)'; ctx.lineWidth = 5;
      for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(500 + i * 66, 304); ctx.lineTo(500 + i * 66, 392); ctx.stroke(); }
      ctx.strokeStyle = 'rgba(255,237,213,.55)'; ctx.beginPath(); ctx.moveTo(486, 348); ctx.lineTo(874, 348); ctx.stroke(); ctx.restore();
    }
    if (has('thirst')) { sh(() => { ctx.moveTo(724, 318); ctx.lineTo(752, 318); ctx.lineTo(748, 352); ctx.lineTo(728, 352); ctx.closePath(); }, 'rgba(190,230,255,.9)', 3); }
    // الراس
    const mood = { look: has('anxious') ? [Math.sin(t * 3) * 5, 0] : [-4, 0], ph: 1.3, hj: '#F2A7C3' };
    if (has('pain') || has('pain_head') || has('pain_chest') || has('pain_belly')) Object.assign(mood, { mouth: 'frown', brows: 'frown', lids: 0.35 });
    if (has('tired')) Object.assign(mood, { lids: 0.6, mouth: 'o' }); if (has('anxious') || has('confusion')) Object.assign(mood, { brows: 'up', mouth: 'wavy' });
    if (has('heat') || has('fever')) mood.tint = 'rgba(255,70,50,' + 0.22 * Math.max(on('heat'), on('fever')) + ')';
    if (cold) mood.tint = 'rgba(80,140,255,' + (0.22 * (1 - warmP)).toFixed(3) + ')'; if (has('nausea')) Object.assign(mood, { tint: 'rgba(90,190,90,.28)', mouth: 'wavy' });
    if (has('eyes_bulge')) mood.eyes = 1 + 0.35 * on('eyes_bulge'); if (has('better')) Object.assign(mood, { mouth: 'big', brows: '', lids: 0, tint: null });
    const coma = has('coma'); if (coma) Object.assign(mood, { closed: true, mouth: 'slack', brows: '', eyes: 1, look: [0, 0], tint: cold ? 'rgba(120,150,200,.3)' : 'rgba(150,150,170,.25)' });
    if (has('swollen')) { mood.puffy = on('swollen'); if (!coma) mood.lids = Math.max(mood.lids || 0, 0.35); }
    ctx.save(); ctx.translate(700 + (jit && !coma ? tr(5) * 0.3 : 0) + (coma ? 10 : 0), 200 - breath * 0.5 + (coma ? 10 : 0)); ctx.scale(0.6, 0.6); ctx.rotate(coma ? 0.32 : Math.sin(t * 1.3) * 0.03); this.toonHead(who, t, 0, mood);
    if (has('oxygen')) { ctx.fillStyle = 'rgba(167,243,208,.55)'; ctx.strokeStyle = '#2A2238'; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(0, 44, 40, 32, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.strokeStyle = 'rgba(42,34,56,.6)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-40, 40); ctx.lineTo(-90, 10); ctx.moveTo(40, 40); ctx.lineTo(90, 10); ctx.stroke(); }
    ctx.restore();
    if (has('oxygen')) { ctx.strokeStyle = '#7DD3C0'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(700, 232); ctx.quadraticCurveTo(820, 300, 860, 120); ctx.stroke(); sh(() => RR(845, 80, 24, 40, 6), '#34D399', 3); }
    if (has('neck_swell')) { // الغدة الدرقية نفسها على الرقبة (شكل فراشة) وبتنوّر
      const pr = on('neck_swell'), b = (1 + 0.08 * Math.sin(t * 5)) * pr; ctx.save(); ctx.translate(700, 268); ctx.scale(b, b);
      const gl = ctx.createRadialGradient(0, 0, 0, 0, 0, 46); gl.addColorStop(0, 'rgba(255,200,60,.55)'); gl.addColorStop(1, 'rgba(255,200,60,0)'); ctx.fillStyle = gl; ctx.beginPath(); E(0, 0, 46, 34); ctx.fill();
      [-1, 1].forEach(d => { ctx.save(); ctx.rotate(d * 0.35); sh(() => E(d * 14, 0, 13, 20), '#FB923C', 3); ctx.restore(); }); sh(() => RR(-8, 4, 16, 8, 4), '#FB923C', 3);
      ctx.restore();
    }
    ctx.restore();
    // السرير
    sh(() => RR(455, 392, 450, 30, 10), '#fff'); sh(() => RR(445, 418, 470, 26, 8), '#8C9BB0'); sh(() => RR(445, 330, 24, 100, 8), '#8C9BB0');
    [470, 890].forEach(x => { ctx.strokeStyle = O; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(x, 444); ctx.lineTo(x, 505); ctx.stroke(); sh(() => E(x, 512, 12, 12), '#475569'); });
    // تأثيرات فوق المريض
    const hx = 700, hy = 200;
    if (has('heat') || has('fever')) {
      for (let i = 0; i < 3; i++) { const q = (t * 0.9 + i / 3) % 1; ctx.fillStyle = 'rgba(96,165,250,' + (1 - q) + ')'; ctx.beginPath(); const x = hx + [-38, 36, -10][i], y = hy - 30 + q * 60; ctx.moveTo(x, y - 9); ctx.quadraticCurveTo(x + 7, y + 3, x, y + 7); ctx.quadraticCurveTo(x - 7, y + 3, x, y - 9); ctx.fill(); }
      ctx.strokeStyle = 'rgba(249,115,22,.75)'; ctx.lineWidth = 4; for (let i = 0; i < 3; i++) { ctx.beginPath(); const x = hx - 30 + i * 30; for (let y = 0; y <= 40; y += 4) { const xx = x + Math.sin(y / 6 + t * 6 + i) * 5; y ? ctx.lineTo(xx, hy - 75 - y) : ctx.moveTo(xx, hy - 75); } ctx.stroke(); }
      if (has('fever') || has('heat')) { sh(() => RR(792, 150, 16, 70, 8), '#fff', 3); const lv = 20 + 40 * Math.max(on('heat'), on('fever')); ctx.fillStyle = '#EF4444'; ctx.fillRect(796, 214 - lv, 8, lv); sh(() => E(800, 224, 13, 13), '#EF4444', 3); }
      if (has('heat')) { ctx.strokeStyle = 'rgba(96,165,250,.7)'; ctx.lineWidth = 3; for (let i = 0; i < 3; i++) { const q = (t * 1.2 + i / 3) % 1; ctx.beginPath(); ctx.moveTo(540 + i * 50, 74 + q * 50); ctx.quadraticCurveTo(555 + i * 50, 84 + q * 50, 545 + i * 50, 94 + q * 50); ctx.stroke(); } }
    }
    if (cold) { ctx.fillStyle = '#7DD3FC'; ctx.globalAlpha = 1 - warmP; ctx.font = this.font(26, 700); ctx.textAlign = 'center'; for (let i = 0; i < 4; i++) { const q = (t * 0.4 + i / 4) % 1; ctx.fillText('❄', 600 + i * 70, 60 + q * 260); } ctx.globalAlpha = 1; }
    if (fast || slow) { const b = fast ? 1 + 0.18 * Math.max(0, Math.sin(t * 13.8)) : 1 + 0.12 * Math.max(0, Math.sin(t * 4.8)); ctx.save(); ctx.translate(820, 290); ctx.scale(b, b); sh(() => { ctx.moveTo(0, 12); ctx.bezierCurveTo(-30, -8, -18, -32, 0, -16); ctx.bezierCurveTo(18, -32, 30, -8, 0, 12); }, '#EF4444', 3); ctx.restore();
      if (fast) { ctx.strokeStyle = 'rgba(239,68,68,.7)'; ctx.lineWidth = 3; [16, 26].forEach(r => { ctx.beginPath(); ctx.arc(820, 286, r + 8 * ((t * 2.3) % 1), -0.8, 0.8); ctx.stroke(); }); } }
    const burst = (x, y) => { const p2 = 1 + 0.15 * Math.sin(t * 9); ctx.save(); ctx.translate(x, y); ctx.scale(p2, p2); sh(() => { for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, r = i % 2 ? 9 : 20; i ? ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r) : ctx.moveTo(r, 0); } ctx.closePath(); }, '#FDE047', 3); ctx.restore(); };
    if (has('pain_head')) burst(hx + 52, hy - 50); if (has('pain_chest')) burst(hx + 30, 300); if (has('pain_belly')) burst(hx, 335); if (has('pain') && !has('pain_head') && !has('pain_chest') && !has('pain_belly')) burst(hx + 54, hy - 40);
    if (has('dizzy') || has('confusion')) { ctx.font = this.font(24, 900); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; for (let i = 0; i < 3; i++) { const a = t * 3 + i * 2.1; ctx.fillStyle = has('dizzy') ? '#F59E0B' : '#6366F1'; ctx.fillText(has('dizzy') ? '★' : '?', hx + Math.cos(a) * 50, hy - 70 + Math.sin(a) * 12); } }
    if (has('tired')) { ctx.font = this.font(26, 900); ctx.textAlign = 'center'; ctx.fillStyle = '#6366F1'; for (let i = 0; i < 3; i++) { const q = (t * 0.5 + i / 3) % 1; ctx.globalAlpha = 1 - q; ctx.fillText('z', hx + 50 + q * 40, hy - 40 - q * 70); } ctx.globalAlpha = 1; }
    if (has('cough')) { const q = (t * 1.4) % 1; ctx.fillStyle = 'rgba(148,163,184,' + (0.8 - q * 0.8) + ')'; [0, 1, 2].forEach(i => { ctx.beginPath(); E(hx - 40 - q * 60 - i * 14, hy + 30 - i * 8, 10 + q * 8, 8 + q * 6); ctx.fill(); }); }
    if (has('breathless')) { ctx.strokeStyle = 'rgba(100,116,139,.6)'; ctx.lineWidth = 3; for (let i = 0; i < 3; i++) { const q = (t * 2 + i / 3) % 1; ctx.beginPath(); ctx.moveTo(hx - 32 - q * 40, hy + 26 + i * 6); ctx.lineTo(hx - 52 - q * 40, hy + 26 + i * 6); ctx.stroke(); } }
    if (has('anxious')) { ctx.strokeStyle = 'rgba(99,102,241,.7)'; ctx.lineWidth = 3; [-1, 1].forEach(sd => { ctx.beginPath(); for (let y = 0; y <= 40; y += 4) { const x = hx + sd * 72 + Math.sin(y / 5 + t * 8) * 4; y ? ctx.lineTo(x, hy - 20 + y) : ctx.moveTo(x, hy - 20); } ctx.stroke(); }); }
    if (has('nausea')) { ctx.strokeStyle = 'rgba(34,197,94,.8)'; ctx.lineWidth = 4; ctx.beginPath(); for (let a = 0; a < 12; a += 0.3) { const r = a * 2.2, x = hx + Math.cos(a + t * 4) * r, y = 330 + Math.sin(a + t * 4) * r * 0.6; a ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke(); }
    if (has('better')) { ctx.fillStyle = '#F59E0B'; ctx.font = this.font(26, 900); ctx.textAlign = 'center'; for (let i = 0; i < 4; i++) { const a = i * 1.6 + t; ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 5 + i); ctx.fillText('✦', hx + Math.cos(a) * 80, hy - 20 + Math.sin(a) * 40); } ctx.globalAlpha = 1; }
    if (warmP > 0) { ctx.strokeStyle = 'rgba(249,115,22,' + (0.7 * warmP).toFixed(3) + ')'; ctx.lineWidth = 4; for (let i = 0; i < 4; i++) { const q = (t * 0.7 + i / 4) % 1; ctx.globalAlpha = 1 - q; ctx.beginPath(); const x = 540 + i * 90; for (let y = 0; y <= 36; y += 4) { const xx = x + Math.sin(y / 6 + t * 5 + i) * 6; y ? ctx.lineTo(xx, 290 - q * 70 - y) : ctx.moveTo(xx, 290 - q * 70); } ctx.stroke(); } ctx.globalAlpha = 1; }
    if (has('emergency')) { // لمبة طوارئ حمرا بتلف فوق الباب + الأوضة بتنوّر أحمر
      const fl = 0.5 + 0.5 * Math.sin(t * 10); ctx.save(); ctx.translate(780, 42);
      const gl = ctx.createRadialGradient(0, 0, 0, 0, 0, 90); gl.addColorStop(0, 'rgba(239,68,68,' + (0.45 * fl).toFixed(3) + ')'); gl.addColorStop(1, 'rgba(239,68,68,0)'); ctx.fillStyle = gl; ctx.beginPath(); E(0, 0, 90, 90); ctx.fill();
      sh(() => RR(-22, 8, 44, 12, 4), '#64748B', 3); sh(() => { ctx.moveTo(-18, 8); ctx.lineTo(-18, -8); ctx.arc(0, -8, 18, Math.PI, 0); ctx.lineTo(18, 8); ctx.closePath(); }, fl > 0.5 ? '#EF4444' : '#991B1B', 3);
      ctx.strokeStyle = 'rgba(239,68,68,' + fl.toFixed(3) + ')'; ctx.lineWidth = 4; [-1, 1].forEach(d => { ctx.beginPath(); ctx.moveTo(d * 28, -14); ctx.lineTo(d * 42, -22); ctx.moveTo(d * 30, 0); ctx.lineTo(d * 46, 0); ctx.stroke(); });
      ctx.restore(); ctx.fillStyle = 'rgba(239,68,68,' + (0.07 * fl).toFixed(3) + ')'; ctx.fillRect(-1000, -1000, 3000, 3000);
    }
    { // «other»: أي حاجة تانية في الكلام = كارت (أيقونة + كلمتين) بيطلع فوق السرير ساعة ما بتتقال، وبعدين بيصغر ويتحط على جنب
      const OT = C.filter(c => c.fx === 'other' && lt >= c.at); OT.forEach((c, i) => {
        const last = i === OT.length - 1, age = lt - c.at, p = ease(clamp(age / 0.35, 0, 1));
        if (last && age < 3.2) { ctx.save(); ctx.translate(575, 128); ctx.scale(0.6 + 0.4 * p, 0.6 + 0.4 * p); ctx.globalAlpha = p;
          ctx.font = this.font(24, 800); const lw = Math.max(110, ctx.measureText(c.label || '').width + 40); sh(() => RR(-lw / 2, -58, lw, 104, 20), '#fff', 4);
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '42px sans-serif'; ctx.fillText(c.emoji || '✨', 0, -22 + Math.sin(t * 4) * 2); ctx.font = this.font(24, 800); ctx.fillStyle = O; ctx.fillText(c.label || '', 0, 26); ctx.restore(); }
        else { const yy = 52 + i * 44, xx = 150; ctx.save(); ctx.globalAlpha = last ? clamp((age - 3.2) / 0.4, 0, 1) : 1; ctx.font = this.font(18, 800);
          const w2 = ctx.measureText(c.label || '').width + 52; sh(() => RR(xx, yy - 18, w2, 36, 18), 'rgba(255,255,255,.92)', 3); ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.font = '20px sans-serif'; ctx.fillText(c.emoji || '✨', xx + 10, yy + 1); ctx.font = this.font(18, 800); ctx.fillStyle = O; ctx.fillText(c.label || '', xx + 40, yy + 1); ctx.restore(); }
      });
    }
    // ميزان / سكر / دوا (على الأرض وعلى ترابيزة)
    if (has('weight_loss') || has('weight_gain')) { sh(() => RR(330, 488, 100, 34, 10), '#E2E8F0'); sh(() => RR(355, 494, 50, 16, 4), '#13202F', 2); const dn = has('weight_loss'); ctx.fillStyle = dn ? '#EF4444' : '#F59E0B'; ctx.save(); ctx.translate(450, 470 + Math.sin(t * 4) * 4); ctx.rotate(dn ? Math.PI : 0); sh(() => { ctx.moveTo(0, -24); ctx.lineTo(16, 0); ctx.lineTo(6, 0); ctx.lineTo(6, 20); ctx.lineTo(-6, 20); ctx.lineTo(-6, 0); ctx.lineTo(-16, 0); ctx.closePath(); }, dn ? '#EF4444' : '#F59E0B', 3); ctx.restore(); }
    if (has('sugar_high') || has('sugar_low')) { sh(() => RR(812, 300, 44, 60, 10), '#60A5FA', 3); sh(() => RR(818, 308, 32, 20, 4), '#E0F2FE', 2); ctx.font = this.font(16, 900); ctx.fillStyle = has('sugar_high') ? '#B91C1C' : '#1D4ED8'; ctx.textAlign = 'center'; ctx.fillText(has('sugar_high') ? '▲' : '▼', 834, 319); }
    if (has('pills')) { sh(() => { ctx.moveTo(470, 330); ctx.lineTo(500, 330); ctx.lineTo(496, 352); ctx.lineTo(474, 352); ctx.closePath(); }, '#fff', 3); ctx.fillStyle = '#F472B6'; ctx.beginPath(); E(480, 326, 6, 4); E(491, 324, 6, 4); ctx.fill(); }
    // الممرض/ة بيدخل، ويقرّب من المريض لو هيقيس/يسمع/يدّي حقنة
    const near = C.find(c => NEAR_FX.has(c.fx)), wIn = clamp(lt / 1.4, 0, 1), wNear = near ? clamp((lt - near.at) / 1.0, 0, 1) : 0;
    const nx = -110 + 340 * ease(wIn) + 230 * ease(wNear), walking = (wIn > 0 && wIn < 1) || (wNear > 0 && wNear < 1);
    let point = 0; C.forEach(c => { const d = lt - c.at; if (d >= -0.1 && d < 1.8) point = Math.max(point, ease((d + 0.1) / 0.35) * clamp((1.8 - d) / 0.4, 0, 1)); }); if (wNear >= 1 && near) point = 0.85;
    const talk = this.talkAmp(S1, t), nw = this.P.liveWho === 'm' ? 'm' : 'f';
    this.drawToon(nx, 540, 0.6, t, walking ? 0 : talk, 'talk', walking ? 0 : point, nw, { walk: walking ? lt * 9 : null, aim: 'right' });
    if (has('injection') && wNear >= 1) { ctx.save(); ctx.translate(nx + 165, 335); ctx.rotate(-0.25); sh(() => RR(-30, -7, 50, 14, 4), '#E0F2FE', 3); ctx.strokeStyle = O; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(20, 0); ctx.lineTo(42, 0); ctx.moveTo(-30, 0); ctx.lineTo(-42, 0); ctx.stroke(); ctx.restore(); }
    if (has('listen') && wNear >= 1) { ctx.strokeStyle = '#4B5565'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(nx + 30, 300); ctx.quadraticCurveTo(nx + 120, 360, 690, 312); ctx.stroke(); sh(() => E(690, 310, 11, 11), '#C9D1DC', 3); }
    if (has('check_pulse') && wNear >= 1) { ctx.fillStyle = '#EF4444'; ctx.font = this.font(22, 900); ctx.textAlign = 'center'; ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 9); ctx.fillText('♥', 664, 318); ctx.globalAlpha = 1; }
    ctx.restore();
    // فقاعة الكلام
    if (this.P.subs === false) return;
    const sub = S1.subs.find(x => t >= x.a && t < x.b + 0.15); if (!sub) return;
    const headY = y0 + (540 - 590 * 0.6) * k, sx = x0 + nx * k, p = ease((t - sub.a) / 0.18);
    if (land) { const bx0 = clamp(sx - 190 * u, 20 * u, W - 420 * u), bx1 = bx0 + 400 * u, yb = headY - 16 * u; const F = this.fit(sub.t, bx1 - bx0 - 36 * u, Math.max(50 * u, yb - y0 - 26 * u), 24 * u, 17 * u, 700); const bh = F.lines.length * F.lh + 24 * u; this.speech(F, bx0, bx1, yb - bh, bh, sx + 10 * u, headY + 4 * u, p); }
    else { const by = y0 + 560 * k + 18 * u, F = this.fit(sub.t, W - 84 * u, H - by - 150 * u, 30 * u, 20 * u, 700), bh = F.lines.length * F.lh + 28 * u; this.speech(F, 24 * u, W - 24 * u, by + 14 * u, bh, clamp(sx, 60 * u, W - 60 * u), by - 6 * u, p); }
  }
  regions() {
    const W = this.W, H = this.H, u = this.u, m = 56 * u;
    const two = this.hasTwo();
    if (this.toon) {
      const B = this.boardRect(), p = 30 * u, iw = B.x1 - B.x0 - 2 * p;
      if (this.land) {
        const tw = iw * 0.58, tx1 = this.rtl ? B.x1 - p : B.x0 + p + tw, tx0 = tx1 - tw, vw = iw - tw - 24 * u, vx = this.rtl ? B.x0 + p + vw / 2 : B.x1 - p - vw / 2;
        return { tx0, tx1, ty0: B.y0 + p, ty1: B.y1 - p * 0.7, vx, vy: (B.y0 + B.y1) / 2, vs: 130 * u, vw, vh: B.y1 - B.y0 - 2 * p, full0: B.x0 + p, full1: B.x1 - p, bottom: B.y1 - p };
      }
      return { tx0: B.x0 + p, tx1: B.x1 - p, ty0: B.y0 + 250 * u, ty1: B.y1 - 20 * u, vx: W / 2, vy: B.y0 + 125 * u, vs: 105 * u, vw: iw, vh: 220 * u, full0: B.x0 + p, full1: B.x1 - p, bottom: B.y1 - 20 * u };
    }
    const bottom = H - (two ? (this.land ? 205 : 320) : this.P.subs !== false || two ? (this.land ? 150 : 250) : (this.land ? 50 : 120)) * u;
    if (this.land) {
      const tw = W * (this._live ? 0.47 : 0.6); const tx1 = this.rtl ? W - m : m + tw; const tx0 = tx1 - tw;
      const vx = this.rtl ? m + (W - 2 * m - tw) / 2 - 10 * u : W - m - (W - 2 * m - tw) / 2 + 10 * u;
      return { tx0, tx1, ty0: 92 * u, ty1: bottom, vx, vy: (92 * u + bottom) / 2, vs: 150 * u, vw: W - 2 * m - tw - 24 * u, vh: bottom - 92 * u - 10 * u, full0: m, full1: W - m, bottom };
    }
    return { tx0: m * 0.8, tx1: W - m * 0.8, ty0: (this._live ? 560 : 330) * u, ty1: bottom, vx: W / 2, vy: 205 * u, vs: 120 * u, vw: W - m * 1.6, vh: 250 * u, full0: m * 0.8, full1: W - m * 0.8, bottom };
  }
  startX(R) { return this.rtl ? R.tx1 : R.tx0; }

  heading(sc, R, lt, size = 46) {
    const u = this.u; const p = ease((lt - 0.1) / 0.5); const ctx = this.ctx; ctx.save(); ctx.globalAlpha *= p;
    const F = this.fit(sc.heading, R.tx1 - R.tx0, 2 * size * u * 1.3, size * u, 26 * u, 800, 1.25);
    const h = this.lines(F, this.startX(R) + (this.rtl ? 1 : -1) * 0, R.ty0 + (1 - p) * 14 * u, this.T.text, 'start');
    // خط تحت العنوان بيكبر
    const lw = 90 * u * ease((lt - 0.3) / 0.6); ctx.fillStyle = this.T.acc;
    this.rr(this.rtl ? R.tx1 - lw : R.tx0, R.ty0 + h + 8 * u, lw, 6 * u, 3 * u, this.T.acc);
    ctx.restore();
    return h + 30 * u;
  }

  /** صورة المستخدم: بتظهر بنعومة وبتقرّب ببطء (Ken Burns)، جوه برواز بنفس مقاس الصورة. */
  photo(img, cx, cy, maxW, maxH, lt, dur) {
    const ctx = this.ctx, u = this.u; const p = ease((lt - 0.15) / 0.6); if (p <= 0) return;
    const k = Math.min(maxW / img.width, maxH / img.height); const w = img.width * k, h = img.height * k;
    const x = cx - w / 2, y = cy - h / 2 + (1 - p) * 16 * u; const r = 18 * u;
    ctx.save(); ctx.globalAlpha *= p;
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 24 * u; ctx.shadowOffsetY = 8 * u; this.rr(x - 6 * u, y - 6 * u, w + 12 * u, h + 12 * u, r + 4 * u, '#fff'); ctx.restore();
    ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); ctx.clip();
    const z = 1 + 0.07 * clamp(lt / Math.max(3, dur || 6), 0, 1); const zw = w * z, zh = h * z;
    ctx.drawImage(img, x - (zw - w) / 2, y - (zh - h) / 2, zw, zh);
    ctx.restore();
  }

  /** شرح حي: الصورة مالية الشاشة + حركة كاميرا بطيئة (كل مشهد اتجاه) + تغميق ناحية الكلام علشان يتقري */
  /** المقطع المتحرك بيمشي مع وقت اللقطة بتاعته (من غير تكرار): لو أقصر من اللقطة بيتبطّأ شوية، ولو خلص بيقف على آخر فريم */
  clipSync(v, segT, segDur) {
    if (this._clip !== v) { if (this._clip) try { this._clip.pause(); } catch (e) { } this._clip = v; }
    const D = v.duration || 5; const rate = clamp(D / Math.max(0.5, segDur || D), 0.5, 1); const want = Math.min(segT * rate, Math.max(0, D - 0.05));
    if (this.playing && want < D - 0.1) {
      try { if (Math.abs(v.playbackRate - rate) > 0.01) v.playbackRate = rate; } catch (e) { }
      if (v.paused) { try { v.currentTime = want; } catch (e) { } v.play().catch(() => { }); }
      else if (Math.abs(v.currentTime - want) > 0.6) try { v.currentTime = want; } catch (e) { }
    } else { if (!v.paused) v.pause(); if (Math.abs(v.currentTime - want) > 0.08) try { v.currentTime = want; } catch (e) { } }
  }
  pauseClips() { this.playing = false; this._clip = null; Object.values(this.imgs).forEach(v => { if (v && v.pause) try { v.pause(); } catch (e) { } }); }
  /** لقطات المشهد بالترتيب: مقطع متحرك لو موجود، وإلا صورتها (لو شرح حي). اللقطة اللي ملهاش حاجة بتتشال واللي قبلها بتطوّل */
  shotMedia(sc) {
    const own = sc.kind === 'image' && sc.img; if (own) return [];
    const C = clipsOf(sc), L = this.P.live ? livesOf(sc) : [], n = Math.max(C.length, L.length), out = [];
    for (let k = 0; k < n; k++) { const m = (C[k] && this.imgs[C[k]]) || (L[k] && this.imgs[L[k]]); if (m) out.push(m); }
    return out;
  }
  /** صورة/مقطع مالي الشاشة + حركة كاميرا بطيئة (كل لقطة اتجاه) */
  drawMedia(img, n, p) {
    const ctx = this.ctx, W = this.W, H = this.H; const vid = !!img.videoWidth; const z = vid ? 1.0 + 0.03 * p : 1.06 + 0.09 * p;
    const iw = img.videoWidth || img.width, ih = img.videoHeight || img.height;
    const k = Math.max(W / iw, H / ih) * z, w = iw * k, h = ih * k;
    const d = [[1, 0.3], [-1, -0.3], [0.3, 1], [-0.3, -1]][n % 4];
    const x = (W - w) / 2 + d[0] * (p - 0.5) * (w - W), y = (H - h) / 2 + d[1] * (p - 0.5) * (h - H);
    ctx.drawImage(img, x, y, w, h);
  }
  /** تغميق ناحية الكلام علشان يتقري */
  overlay(full) {
    const ctx = this.ctx, W = this.W, H = this.H; let g;
    if (full) { ctx.fillStyle = 'rgba(6,8,20,.58)'; ctx.fillRect(0, 0, W, H); }
    else if (this.land) {
      g = this.rtl ? ctx.createLinearGradient(W, 0, 0, 0) : ctx.createLinearGradient(0, 0, W, 0);
      g.addColorStop(0, 'rgba(6,8,20,.9)'); g.addColorStop(0.42, 'rgba(6,8,20,.78)'); g.addColorStop(0.62, 'rgba(6,8,20,.15)'); g.addColorStop(1, 'rgba(6,8,20,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    } else {
      g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(6,8,20,.25)'); g.addColorStop(0.36, 'rgba(6,8,20,0)'); g.addColorStop(0.5, 'rgba(6,8,20,.7)'); g.addColorStop(1, 'rgba(6,8,20,.92)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    g = ctx.createLinearGradient(0, H * 0.72, 0, H); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.55)'); ctx.fillStyle = g; ctx.fillRect(0, H * 0.72, W, H * 0.28); // الترجمة
  }
  /** خلفية المشهد: اللقطات ورا بعض، وقت المشهد مقسوم عليهم بالتساوي، ودخول ناعم من اللقطة اللي قبلها */
  liveBg(M, S1, lt, full) {
    const ctx = this.ctx, n = M.length, d = Math.max(0.5, S1.dur / n); const k = Math.min(n - 1, Math.floor(Math.max(0, lt) / d)); const segT = lt - k * d;
    const cur = M[k]; if (cur.videoWidth) this.clipSync(cur, segT, d); else if (this._clip) { try { this._clip.pause(); } catch (e) { } this._clip = null; }
    const FADE = 0.45;
    if (k > 0 && segT < FADE) {
      const pv = M[k - 1]; if (pv.videoWidth && pv !== cur) { if (!pv.paused) pv.pause(); const e = Math.max(0, (pv.duration || 5) - 0.05); if (Math.abs(pv.currentTime - e) > 0.1) try { pv.currentTime = e; } catch (er) { } }
      this.drawMedia(pv, S1.i + k - 1, 1); ctx.save(); ctx.globalAlpha *= ease(segT / FADE); this.drawMedia(cur, S1.i + k, clamp(segT / d, 0, 1)); ctx.restore();
    } else this.drawMedia(cur, S1.i + k, clamp(segT / d, 0, 1));
    this.overlay(full);
  }
  drawScene(S1, lt) {
    if (this.toon) return this.drawScene2(S1, lt);
    const sc = S1.sc; const M = this.shotMedia(sc);
    if (!M.length) { if (this._clip) { try { this._clip.pause(); } catch (e) { } this._clip = null; } return this.drawScene2(S1, lt); }
    const T0 = this.T; this.T = Object.assign({}, T0.light ? THEMES.grape : T0, { card: 'rgba(255,255,255,.13)', cardLine: 'rgba(255,255,255,.22)' }); this._live = true;
    try { this.liveBg(M, S1, lt, sc.kind === 'compare' || sc.kind === 'quiz' || sc.kind === 'title'); return this.drawScene2(S1, lt); }
    finally { this.T = T0; this._live = false; }
  }
  /** رسمة السبورة دلوقتي: بتتغيّر مع الكلام (sc.pics) */
  toonPic(S1, lt) {
    const sc = S1.sc; if (sc.noPic) return null;
    if (!S1._pics) { const a0 = S1.aStart - S1.start; S1._pics = picsAt(sc, this.imgs).map(x => ({ key: x.key, at: x.f ? a0 + (S1.smap ? S1.smap(x.f) : x.f * S1.ad) - 0.2 : 0 })); }
    let k = null; S1._pics.forEach(x => { if (lt >= x.at) k = x.key; }); if (!k && S1._pics[0]) k = S1._pics[0].key;
    return k ? this.imgs[k] : null;
  }
  drawScene2(S1, lt) {
    const sc = S1.sc; const R0 = this.regions(); const u = this.u, T = this.T, W = this.W, H = this.H;
    const t = S1.start + lt; const img = (sc.img && !this._live && this.imgs[sc.img]) || (this.toon && this.toonPic(S1, lt)) || null;
    if (this.toon && placeOf(sc) === 'room') return this.roomScene(S1, lt);
    if (sc.kind === 'title' && this.toon) { // العنوان جوه السبورة (نفس الشكل بمقاس أصغر)
      const B = this.boardRect(), ctx = this.ctx, cx = (B.x0 + B.x1) / 2, bw = B.x1 - B.x0, bh = B.y1 - B.y0;
      if (img) this.photo(img, cx, B.y0 + bh * 0.3, bw * 0.7, bh * 0.4, lt, S1.dur); else this.emoji(sc.emoji, cx, B.y0 + bh * 0.28, (this.land ? 100 : 110) * u, t, (lt - 0.1) / 0.7);
      const p = ease((lt - 0.35) / 0.6); ctx.save(); ctx.globalAlpha *= p;
      const F = this.fit(sc.heading, bw * 0.86, 2.4 * 58 * u, 58 * u, 30 * u, 900, 1.25); const cy = B.y0 + bh * 0.6;
      const h = this.lines(F, cx, cy + (1 - p) * 20 * u, T.text, 'center', true); ctx.restore();
      const lw = 140 * u * ease((lt - 0.7) / 0.6); this.rr(cx - lw / 2, cy + h / 2 + 16 * u, lw, 8 * u, 4 * u, T.acc);
      if (sc.items[0]) { const p2 = ease((lt - 1.0) / 0.6); ctx.save(); ctx.globalAlpha *= p2; this.lines(this.fit(sc.items[0], bw * 0.8, 2 * 32 * u * 1.35, 30 * u, 20 * u, 600), cx, cy + h / 2 + 44 * u, T.sub, 'center'); ctx.restore(); }
      return;
    }
    if (sc.kind === 'title') return this.sTitle(sc, R0, lt, t, img, S1.dur);
    if (sc.kind === 'image' && img) return this.sImage(sc, S1, R0, lt, img);
    const fullWidth = sc.kind === 'compare' || (/^(points|steps|summary)$/.test(sc.kind) && sc.items.length > 5 && !(sc.img && this.imgs[sc.img])); // قايمة كبيرة (عمودين): السبورة كلها
    let R = R0;
    if (!fullWidth && img) {
      if (this.land) this.photo(img, R.vx, R.vy, R.vw, R.vh, lt, S1.dur);
      else { const ph = 380 * u; this.photo(img, W / 2, 80 * u + ph / 2, R.vw, ph, lt, S1.dur); R = Object.assign({}, R, { ty0: 80 * u + ph + 28 * u }); }
    } else if (!fullWidth && !this._live) this.emoji(sc.emoji, R.vx, R.vy, R.vs, t, (lt - 0.15) / 0.6);
    const R2 = fullWidth ? Object.assign({}, R, { tx0: R.full0, tx1: R.full1, ty0: this.land ? R.ty0 : 140 * u }) : R;
    if (fullWidth && !this._live) this.emoji(sc.emoji, this.rtl ? R2.tx0 + 50 * u : R2.tx1 - 50 * u, R2.ty0 + 32 * u, 56 * u, t, (lt - 0.15) / 0.6);
    const R3 = fullWidth ? Object.assign({}, R2, this.rtl ? { tx0: R2.tx0 + 110 * u } : { tx1: R2.tx1 - 110 * u }) : R2;
    const hh = this.heading(sc, R3, lt, sc.kind === 'quiz' ? 40 : 46);
    const top = R2.ty0 + hh + 6 * u;
    const box = { x0: R2.tx0, x1: R2.tx1, y0: top, y1: R2.ty1 };
    switch (sc.kind) {
      case 'compare': return this.sCompare(sc, S1, box, lt);
      case 'definition': case 'example': case 'number': return this.sValue(sc, S1, box, lt);
      case 'quiz': return this.sQuiz(sc, S1, box, lt);
      default: return this.sList(sc, S1, box, lt);
    }
  }

  sImage(sc, S1, R, lt, img) {
    const W = this.W, u = this.u, T = this.T, ctx = this.ctx;
    const R2 = Object.assign({}, R, { tx0: R.full0, tx1: R.full1, ty0: this.land ? 84 * u : 110 * u });
    const hh = this.heading(sc, R2, lt, 42);
    const items = sc.items; const pillH = 50 * u; const rows = items.length ? (this.land ? 1 : items.length) : 0;
    const itemsH = rows ? rows * (pillH + 10 * u) + 6 * u : 0;
    const top = R2.ty0 + hh, maxH = R.bottom - itemsH - top - 10 * u, maxW = R2.tx1 - R2.tx0;
    const ph = img.height * Math.min(maxW / img.width, maxH / img.height); // الصورة والملاحظات متجمّعين في النص
    const gy = top + Math.max(0, (R.bottom - top - ph - itemsH - 10 * u) / 2);
    const bot = gy + ph + 10 * u;
    this.photo(img, W / 2, gy + ph / 2, maxW, maxH, lt, S1.dur);
    if (!rows) return;
    // الملاحظات تحت الصورة على شكل كبسولات
    ctx.font = this.font(26 * u, 700);
    const ws = items.map(it => Math.min(this.land ? (R2.tx1 - R2.tx0 - 20 * u * items.length) / items.length : R2.tx1 - R2.tx0, ctx.measureText(it).width + 56 * u));
    const total = ws.reduce((a, b) => a + b, 0) + 14 * u * (items.length - 1);
    let x = this.rtl ? W / 2 + total / 2 : W / 2 - total / 2;
    items.forEach((it, i) => {
      const p = ease((lt - (S1.reveal[i] || 0)) / 0.45); const w = this.land ? ws[i] : ws[i];
      const px = this.land ? (this.rtl ? x - w : x) : W / 2 - w / 2; const py = this.land ? bot + 8 * u : bot + 8 * u + i * (pillH + 10 * u);
      if (this.land) x += (this.rtl ? -1 : 1) * (w + 14 * u);
      if (p <= 0) return;
      ctx.save(); ctx.globalAlpha *= p; ctx.translate(0, (1 - p) * 12 * u);
      this.rr(px, py, w, pillH, pillH / 2, T.card, T.cardLine);
      ctx.fillStyle = T.acc; ctx.beginPath(); ctx.arc(this.rtl ? px + w - 24 * u : px + 24 * u, py + pillH / 2, 7 * u, 0, 7); ctx.fill();
      const F = this.fit(it, w - 64 * u, pillH - 6 * u, 26 * u, 16 * u, 700, 1.2);
      this.lines(F, px + w / 2 + (this.rtl ? -10 : 10) * u, py + pillH / 2, T.text, 'center', true);
      ctx.restore();
    });
  }

  sTitle(sc, R, lt, t, img, dur) {
    const W = this.W, H = this.H, u = this.u, T = this.T, ctx = this.ctx;
    if (img) {
      const ph = (this.land ? 0.36 : 0.32) * H; this.photo(img, W / 2, (this.land ? 0.27 : 0.25) * H, W * 0.8, ph, lt, dur);
    }
    const cy = this._live ? H * (this.land ? 0.6 : 0.62) : img ? H * (this.land ? 0.62 : 0.56) : this.land ? H * 0.43 : H * 0.42;
    if (!img && !this._live) this.emoji(sc.emoji, W / 2, cy - (this.land ? 150 : 230) * u, (this.land ? 110 : 140) * u, t, (lt - 0.1) / 0.7);
    const p = ease((lt - 0.35) / 0.6); ctx.save(); ctx.globalAlpha *= p;
    const F = this.fit(sc.heading, W * (this.land ? 0.8 : 0.86), (this.land ? 2.3 : 3.3) * 64 * u, (this.land ? 64 : 58) * u, 32 * u, 900, 1.25);
    const h = this.lines(F, W / 2, cy + (1 - p) * 20 * u, T.text, 'center', true);
    ctx.restore();
    const lw = 160 * u * ease((lt - 0.7) / 0.6); this.rr(W / 2 - lw / 2, cy + h / 2 + 18 * u, lw, 8 * u, 4 * u, T.acc);
    const subText = sc.items[0] || '';
    if (subText) {
      const p2 = ease((lt - 1.0) / 0.6); ctx.save(); ctx.globalAlpha *= p2;
      const F2 = this.fit(subText, W * 0.78, 2 * 34 * u * 1.35, 32 * u, 22 * u, 600);
      this.lines(F2, W / 2, cy + h / 2 + 50 * u, T.sub, 'center'); ctx.restore();
    }
  }

  /** (Ahmed: «عايز التمن حاجات موجودين وجنب بعض علشان الخط ميصغرش»): أكتر من ٥ نقاط → عمودين */
  sList(sc, S1, box, lt) {
    const u = this.u, T = this.T, ctx = this.ctx; const items = sc.items; const n = items.length; if (!n) return;
    const avgLen = items.reduce((a, x) => a + x.length, 0) / n;
    const cols = n > 5 && (this.land || avgLen <= 28 || n > 7) ? 2 : 1, per = Math.ceil(n / cols);
    const gap = 12 * u; const avail = box.y1 - box.y0; const ch = Math.min(this.land ? 104 : 132, (avail - gap * (per - 1)) / per / u) * u;
    box = Object.assign({}, box, { y0: box.y0 + Math.max(0, avail - (ch * per + gap * (per - 1))) * 0.35 });
    const steps = sc.kind === 'steps', sum = sc.kind === 'summary';
    const w = (box.x1 - box.x0 - gap * (cols - 1)) / cols;
    items.forEach((it, i) => {
      const at = S1.reveal[i] || 0; const p = ease((lt - at) / 0.45); if (p <= 0) return;
      const c = Math.floor(i / per), r = i % per;
      const x0 = this.rtl ? box.x1 - (c + 1) * w - c * gap : box.x0 + c * (w + gap), x1 = x0 + w;
      const y = box.y0 + r * (ch + gap);
      ctx.save(); ctx.globalAlpha *= p; const off = (1 - p) * 40 * u * (this.rtl ? 1 : -1);
      ctx.translate(off, 0);
      this.rr(x0, y, w, ch, 18 * u, T.card, T.cardLine);
      const cr = Math.min(ch * 0.32, (cols > 1 ? 22 : 26) * u); const cx = this.rtl ? x1 - (cols > 1 ? 16 : 22) * u - cr : x0 + (cols > 1 ? 16 : 22) * u + cr; const cyy = y + ch / 2;
      if (steps && r < per - 1 && i < n - 1) { ctx.fillStyle = T.acc; ctx.globalAlpha *= 0.5; ctx.fillRect(cx - 2 * u, cyy + cr, 4 * u, ch + gap - cr * 2); ctx.globalAlpha /= 0.5; }
      ctx.fillStyle = sum ? T.acc2 : T.acc; ctx.beginPath(); ctx.arc(cx, cyy, cr, 0, 7); ctx.fill();
      ctx.fillStyle = T.light ? '#fff' : '#1b1340'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      if (sum) { ctx.font = this.font(cr * 1.2, 900); ctx.fillText('✓', cx, cyy + 1 * u); }
      else { ctx.font = this.font(cr * 1.05, 900); ctx.fillText(this.num(i + 1), cx, cyy + 2 * u); }
      const pad = cols > 1 ? 12 : 18; const tx = this.rtl ? cx - cr - pad * u : cx + cr + pad * u; const tw = w - (cr * 2 + (cols > 1 ? 40 : 58) * u);
      const F = this.fit(it, tw, ch - 16 * u, (this.land ? 34 : 36) * u, 18 * u, 700, 1.28);
      this.lines(F, tx, cyy, T.text, 'start', true);
      ctx.restore();
    });
  }
  num(n) { return LANGS[this.P.lang].dir === 'rtl' ? String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]) : String(n); }

  sCompare(sc, S1, box, lt) {
    const u = this.u, T = this.T, ctx = this.ctx; const rows = sc.items.map(r => { const p = r.split('||'); return [(p[0] || '').trim(), (p[1] || '').trim()]; });
    const gap = 14 * u, colW = (box.x1 - box.x0 - gap) / 2; const headH = 62 * u;
    const colX = k => this.rtl ? box.x1 - (k + 1) * colW - k * gap : box.x0 + k * (colW + gap);
    [sc.left, sc.right].forEach((lab, k) => {
      const p = ease((lt - 0.3 - k * 0.15) / 0.5); ctx.save(); ctx.globalAlpha *= p;
      this.rr(colX(k), box.y0, colW, headH, 16 * u, k ? T.acc2 : T.acc);
      const F = this.fit(lab || (k ? 'B' : 'A'), colW - 24 * u, headH - 8 * u, 32 * u, 18 * u, 900);
      this.lines(F, colX(k) + colW / 2, box.y0 + headH / 2, '#1b1340', 'center', true); ctx.restore();
    });
    const n = rows.length; if (!n) return; const y0 = box.y0 + headH + gap; const rh = Math.min(110 * u, (box.y1 - y0 - gap * (n - 1)) / n);
    rows.forEach((r, i) => {
      const p = ease((lt - (S1.reveal[i] || 0)) / 0.45); if (p <= 0) return;
      ctx.save(); ctx.globalAlpha *= p; ctx.translate(0, (1 - p) * 20 * u);
      r.forEach((cell, k) => {
        const x = colX(k), y = y0 + i * (rh + gap); this.rr(x, y, colW, rh, 14 * u, T.card, T.cardLine);
        const F = this.fit(cell, colW - 28 * u, rh - 12 * u, (this.land ? 30 : 28) * u, 16 * u, 700, 1.25);
        this.lines(F, x + colW / 2, y + rh / 2, T.text, 'center', true);
      });
      ctx.restore();
    });
  }

  sValue(sc, S1, box, lt) {
    const u = this.u, T = this.T, ctx = this.ctx; const w = box.x1 - box.x0; let y = box.y0;
    if (sc.value) {
      const p = ease((lt - 0.55) / 0.55); ctx.save(); ctx.globalAlpha *= p;
      if (sc.kind === 'number') {
        let v = sc.value; const m = v.match(/^(\D*)(\d+(?:[.,]\d+)?)(.*)$/);
        if (m) { const target = parseFloat(m[2].replace(',', '.')); const dec = (m[2].split(/[.,]/)[1] || '').length; const k = ease((lt - 0.55) / 1.2); v = m[1] + (target * k).toFixed(dec) + m[3]; }
        const F = this.fit(v, w, 150 * u, 130 * u, 50 * u, 900, 1.1);
        const bh = F.lines.length * F.lh + 30 * u; this.rr(box.x0, y, w, bh, 24 * u, T.card, T.cardLine);
        this.lines(F, box.x0 + w / 2, y + bh / 2, T.acc, 'center', true); y += bh + 16 * u;
      } else {
        const F = this.fit(sc.value, w - 60 * u, Math.min(260 * u, (box.y1 - y) * (sc.items.length ? 0.6 : 1)), (this.land ? 38 : 40) * u, 20 * u, 700, 1.4);
        const bh = F.lines.length * F.lh + 40 * u;
        this.rr(box.x0, y, w, bh, 22 * u, T.card, T.cardLine);
        ctx.fillStyle = sc.kind === 'example' ? T.acc2 : T.acc; ctx.fillRect(this.rtl ? box.x1 - 10 * u : box.x0, y + 14 * u, 10 * u, bh - 28 * u);
        this.lines(F, this.rtl ? box.x1 - 32 * u : box.x0 + 32 * u, y + bh / 2, T.text, 'start', true); y += bh + 16 * u;
      }
      ctx.restore();
    }
    const n = sc.items.length; if (!n) return;
    const avail = box.y1 - y; const ih = Math.min(70 * u, (avail - 8 * u * (n - 1)) / n);
    sc.items.forEach((it, i) => {
      const p = ease((lt - Math.max(S1.reveal[i] || 0, 0.9 + i * 0.3)) / 0.45); if (p <= 0) return;
      ctx.save(); ctx.globalAlpha *= p; const yy = y + i * (ih + 8 * u);
      ctx.fillStyle = T.acc; ctx.beginPath(); const dx = this.rtl ? box.x1 - 12 * u : box.x0 + 12 * u; ctx.arc(dx, yy + ih / 2, 7 * u, 0, 7); ctx.fill();
      const F = this.fit(it, w - 40 * u, ih, 28 * u, 16 * u, 600, 1.25);
      this.lines(F, this.rtl ? box.x1 - 32 * u : box.x0 + 32 * u, yy + ih / 2, T.sub, 'start', true); ctx.restore();
    });
  }

  sQuiz(sc, S1, box, lt) {
    const u = this.u, T = this.T, ctx = this.ctx; const n = sc.items.length; if (!n) return;
    const letters = this.rtl ? ['أ', 'ب', 'ج', 'د', 'هـ', 'و'] : ['A', 'B', 'C', 'D', 'E', 'F'];
    const gap = 12 * u; const ch = Math.min(96 * u, (box.y1 - box.y0 - gap * (n - 1)) / n);
    box = Object.assign({}, box, { y0: box.y0 + Math.max(0, box.y1 - box.y0 - (ch * n + gap * (n - 1))) * 0.35 });
    const shown = lt >= S1.answerAt;
    sc.items.forEach((it, i) => {
      const p = ease((lt - (S1.reveal[i] || 0)) / 0.45); if (p <= 0) return;
      const ok = i === sc.answer; const y = box.y0 + i * (ch + gap); const w = box.x1 - box.x0;
      ctx.save(); ctx.globalAlpha *= p * (shown && !ok ? 0.4 : 1);
      const pulse = shown && ok ? 1 + Math.sin((lt - S1.answerAt) * 8) * 0.012 * Math.max(0, 1 - (lt - S1.answerAt)) : 1;
      ctx.translate(box.x0 + w / 2, y + ch / 2); ctx.scale(pulse, pulse); ctx.translate(-(box.x0 + w / 2), -(y + ch / 2));
      this.rr(box.x0, y, w, ch, 18 * u, shown && ok ? '#16a34a' : T.card, shown && ok ? '#86efac' : T.cardLine);
      const cr = Math.min(ch * 0.32, 24 * u); const cx = this.rtl ? box.x1 - 22 * u - cr : box.x0 + 22 * u + cr;
      ctx.fillStyle = shown && ok ? '#fff' : T.acc; ctx.beginPath(); ctx.arc(cx, y + ch / 2, cr, 0, 7); ctx.fill();
      ctx.fillStyle = shown && ok ? '#16a34a' : '#1b1340'; ctx.font = this.font(cr * 1.05, 900); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(shown && ok ? '✓' : letters[i], cx, y + ch / 2 + 2 * u);
      const F = this.fit(it, w - cr * 2 - 60 * u, ch - 14 * u, 32 * u, 18 * u, 700, 1.25);
      this.lines(F, this.rtl ? cx - cr - 18 * u : cx + cr + 18 * u, y + ch / 2, shown && ok ? '#fff' : T.text, 'start', true);
      ctx.restore();
    });
  }
}

/* ============================== التشغيل والتسجيل ============================== */
class Player {
  constructor(canvas, P, TL, onTick, imgs) {
    this.R = new Renderer(canvas, P, TL, imgs); this.TL = TL; this.onTick = onTick; this.pos = 0; this.playing = false; this.src = null;
    const c = actx(); this.abuf = c.createBuffer(1, TL.buf.length, RATE); this.abuf.copyToChannel(TL.buf, 0);
    this.gain = c.createGain(); this.gain.connect(c.destination);
    this.R.draw(Math.min(1.2, TL.total)); // صورة أولى حلوة
    this.loop = this.loop.bind(this);
  }
  time() { return this.playing ? actx().currentTime - this.t0 : this.pos; }
  play(from = this.pos, extraDest = null) {
    const c = actx(); this.stopSrc();
    if (from >= this.TL.total - 0.05) from = 0;
    this.src = c.createBufferSource(); this.src.buffer = this.abuf; this.src.connect(this.gain); if (extraDest) this.src.connect(extraDest);
    this.t0 = c.currentTime + 0.05 - from; this.src.start(c.currentTime + 0.05, from); this.playing = true; this.R.playing = true;
    this.src.onended = () => { if (this.playing && this.time() >= this.TL.total - 0.1) { this.playing = false; this.R.pauseClips(); this.pos = this.TL.total; this.R.draw(this.TL.total - 0.01); this.onTick && this.onTick(this.pos, true); } };
    cancelAnimationFrame(this.raf); this.raf = requestAnimationFrame(this.loop);
  }
  loop() {
    if (!this.playing) return;
    const t = clamp(this.time(), 0, this.TL.total); this.R.draw(t); this.onTick && this.onTick(t, false);
    this.raf = requestAnimationFrame(this.loop);
  }
  pause() { this.R.pauseClips(); if (!this.playing) return; this.pos = this.time(); this.playing = false; this.stopSrc(); cancelAnimationFrame(this.raf); }
  seek(t) { const was = this.playing; this.pause(); this.pos = clamp(t, 0, this.TL.total); this.R.draw(this.pos); if (was) this.play(this.pos); }
  stopSrc() { if (this.src) { try { this.src.onended = null; this.src.stop(); } catch (e) { } this.src = null; } }
  destroy() { this.pause(); try { this.gain.disconnect(); } catch (e) { } }

  /** يسجّل الفيديو كله (بياخد نفس مدته).
      موبايلات كتير (WebView) بتتجاهل الجودة اللي بنطلبها وتطلّع الفيديو ٣–٤ أضعاف الحجم (فيديو ٤ دقايق = ٥٦ ميجا بدل ١٨).
      علشان كده: بعد ٦ ثواني من التسجيل بنقيس الحجم الحقيقي، ولو كبير بنبدأ تاني بجودة مظبوطة على الجهاز ده (بتتحفظ S.recK)،
      ولو الجهاز مش بيسمع خالص بنسجّل WebM (VP8) اللي بيلتزم بالحجم (S.recVp8). */
  async record(onProg) {
    const target = (this.R.land ? 550000 : 500000) + 48000; // صورة + صوت (bit/s)
    const types = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
    const ok = m => window.MediaRecorder && MediaRecorder.isTypeSupported(m);
    const main = types.find(ok); const vp8 = ['video/webm;codecs=vp8,opus', 'video/webm;codecs=vp8'].find(ok);
    if (!main) throw new Error('المتصفح ده مبيعرفش يسجّل فيديو. جرّب كروم أو تطبيق الأندرويد.');
    for (let att = 0; att < 3; att++) {
      const useVp8 = !!(S.recVp8 && vp8 && vp8 !== main), mime = useVp8 ? vp8 : main;
      const k = useVp8 ? 1 : (S.recK && S.recK.mime === main ? S.recK.k : 1);
      const ask = Math.max(150000, Math.round(target / k) - 48000);
      const r = await this.recOnce(mime, ask, target, onProg, att < 2 && !useVp8 && this.TL.total > 15);
      if (!r) return null;
      if (r.restart) {
        const k2 = clamp(r.rate / (ask + 48000), 0.5, 12);
        if ((att === 1 || ask <= 150000) && vp8 && vp8 !== main) S.recVp8 = 1; // اتظبطت ولسه كبيرة → الجهاز مش بيسمع
        else S.recK = { mime: main, k: clamp(k * k2, 0.5, 12) };
        save(); onProg && onProg(0, 'بيظبط حجم الفيديو على موبايلك… بيبدأ تاني ⚙️'); await sleep(400); continue;
      }
      // نتعلّم من الفيديو كله للمرة الجاية
      if (!useVp8 && r.dur > 15) { const kk = clamp(r.blob.size * 8 / r.dur / (ask + 48000), 0.5, 12); S.recK = { mime: main, k: clamp(k * kk, 0.5, 12) }; save(); }
      return r.blob;
    }
    return null;
  }
  async recOnce(mime, ask, target, onProg, canRestart) {
    const c = actx(); const dest = c.createMediaStreamDestination();
    const stream = this.R.cv.captureStream(24); dest.stream.getAudioTracks().forEach(tr => stream.addTrack(tr));
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: ask, audioBitsPerSecond: 48000 });
    let bytes = 0, lastT = 0, lastReq = 0; const chunks = []; rec.ondataavailable = e => { if (e.data && e.data.size) { chunks.push(e.data); bytes += e.data.size; lastT = this.time(); } };
    const done = new Promise(res => { rec.onstop = res; });
    let lock = null; try { lock = await navigator.wakeLock.request('screen'); } catch (e) { }
    try { NATIVE && NATIVE.keepOn && NATIVE.keepOn(true); } catch (e) { }
    this.pause(); this.pos = 0; this.R.draw(0);
    rec.start(1000); await sleep(150);
    this.play(0, dest);
    let restart = false, rate = 0;
    await new Promise(res => {
      const chk = () => {
        if (busy.cancelled) return res();
        const t = this.time(); onProg && onProg(t / this.TL.total);
        if (canRestart && t >= 5 && t < 30) { // MP4 أحيانًا مبيطلّعش البيانات أول بأول → نطلبها كل ثانية لحد ما نقدر نقيس
          if (t - lastReq >= 1) { lastReq = t; try { rec.requestData(); } catch (e) { } }
          if (bytes > 0 && lastT > 4) { rate = bytes * 8 / lastT; if (rate > target * 1.6) { restart = true; return res(); } }
        }
        if (!this.playing || t >= this.TL.total) return res();
        setTimeout(chk, 250);
      }; chk();
    });
    const dur = this.time();
    await sleep(restart ? 0 : 300); this.pause(); rec.stop(); await done; stream.getTracks().forEach(tr => tr.stop());
    try { lock && lock.release(); } catch (e) { }
    try { NATIVE && NATIVE.keepOn && NATIVE.keepOn(false); } catch (e) { }
    if (busy.cancelled) return null;
    if (restart) return { restart, rate };
    return { blob: new Blob(chunks, { type: mime.split(';')[0] }), dur };
  }
}

/* ============================== ربط بنيرسورا (دروس التمريض) ==============================
   - قائمة الدروس بتتقري من بنك أسئلة نيرسورا نفسه (../nursy/app.js، الجزء الأول بس) → أي درس جديد يظهر هنا لوحده.
   - «ابعته للدرس»: الفيديو يترفع على GitHub Releases (tag nursora-videos) وبعدين يتكتب رابطه في nursy/videos.json
     على main → نيرسورا بتعرضه في شاشة شرح الدرس. محتاج GitHub token (بيتحفظ على الجهاز بس). */
const NUR = {
  owner: 'ahmedamgod', repo: 'ahmedamgod.github.io', tag: 'nursora-videos', file: 'nursy/videos.json',
  _bank: null,
  async bank() {
    if (this._bank) return this._bank;
    // ملف نيرسورا كبير (~٢٥٠ ك.ب): نحفظ الدروس على الجهاز ونجيبه تاني مرة في اليوم بس (توفير نت)
    try { const c = JSON.parse(localStorage.getItem('fahhemny_bank') || 'null'); if (c && Date.now() - c.t < 86400000 && c.b) return (this._bank = c.b); } catch (e) { }
    const r = await fetch('../nursy/app.js?d=' + Math.floor(Date.now() / 86400000)).catch(() => null);
    if (!r || !r.ok) { try { const c = JSON.parse(localStorage.getItem('fahhemny_bank') || 'null'); if (c && c.b) return (this._bank = c.b); } catch (e) { } throw new Error('مقدرتش أجيب دروس نيرسورا'); }
    let code = await r.text(); const m = code.indexOf('الجزء (٢): محرك اللعبة'); if (m < 0) throw new Error('شكل ملف نيرسورا اتغيّر');
    code = code.slice(0, code.lastIndexOf('/*', m));
    this._bank = new Function(code + '\n;return QUESTION_BANK;')();
    try { localStorage.setItem('fahhemny_bank', JSON.stringify({ t: Date.now(), b: this._bank })); } catch (e) { }
    return this._bank;
  },
  async lessons() {
    const B = await this.bank(); const out = [];
    B.forEach(sb => sb.levels.forEach((l, li) => out.push({ sid: sb.id, li, key: sb.id + '-' + (li + 1), subj: sb.title, title: l.title, label: sb.title + ' · المستوى ' + (li + 1) + ': ' + l.title })));
    return out;
  },
  /** نص الدرس (الأسئلة بإجاباتها وشرحها) علشان الذكاء الاصطناعي يكتب منه الفيديو */
  async material(sid, li) {
    const sb = (await this.bank()).find(x => x.id === sid); const l = sb && sb.levels[li]; if (!l) return '';
    const facts = l.questions.map(q => {
      const ans = q.t === 'mcq' ? q.o[q.a] : q.t === 'tf' ? (q.a ? 'True' : 'False') : q.t === 'fill' ? q.a : q.p.map(x => x[0] + ' = ' + x[1]).join('; ');
      return '- ' + q.q + ' → ' + ans + (q.e ? ' (' + q.e + ')' : '');
    }).join('\n');
    return `درس «${l.title}» من مادة ${sb.title} (${sb.en}) — كلية التمريض، الفرقة الأولى.\nاشرح الدرس ده للطالب بحيث يفهم كل المعلومات دي ويقدر يحل أسئلتها:\n${facts}`;
  },
  async api(path, opt = {}) {
    const r = await fetch((/^https:/.test(path) ? path : 'https://api.github.com/' + path), Object.assign({}, opt, { headers: Object.assign({ Authorization: 'Bearer ' + S.gh, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }, opt.headers || {}) }));
    if (r.status === 401) throw new Error('الـ GitHub token غلط أو انتهى. اعمل واحد جديد من الإعدادات');
    if (r.status === 403 || r.status === 404 && opt.method) throw new Error('الـ token مالوش صلاحية Contents: Read and write على ' + this.repo);
    return r;
  },
  async release() {
    let r = await this.api(`repos/${this.owner}/${this.repo}/releases/tags/${this.tag}`);
    if (r.ok) return r.json();
    r = await this.api(`repos/${this.owner}/${this.repo}/releases`, { method: 'POST', body: JSON.stringify({ tag_name: this.tag, target_commitish: 'main', name: 'فيديوهات شرح نيرسورا', body: 'فيديوهات الدروس اللي بتترفع من تطبيق فهّمني (متشالة هنا علشان نيرسورا تعرضها).' }) });
    if (!r.ok) throw new Error('مقدرتش أعمل مكان الفيديوهات على GitHub (' + r.status + ')');
    return r.json();
  },
  async upload(rel, blob, name, onP) {
    const url = `https://uploads.github.com/repos/${this.owner}/${this.repo}/releases/${rel.id}/assets?name=${encodeURIComponent(name)}`;
    if (NATIVE && NATIVE.upBegin) return nativeUpload(url, blob, onP); // تطبيق الأندرويد: الرفع من Java (أضمن للملفات الكبيرة)
    onP && onP(0.1);
    const r = await fetch(url, { method: 'POST', body: blob, headers: { Authorization: 'Bearer ' + S.gh, 'Content-Type': blob.type || 'video/mp4', Accept: 'application/vnd.github+json' } });
    if (!r.ok) throw new Error(upErr(r.status));
    return r.json();
  },
  async readJson() {
    const r = await this.api(`repos/${this.owner}/${this.repo}/contents/${this.file}?ref=main&t=${Date.now()}`, { cache: 'no-store' });
    if (r.status === 404) return { sha: null, data: {} };
    if (!r.ok) throw new Error('مقدرتش أقرا videos.json (' + r.status + ')');
    const j = await r.json(); const bin = atob(j.content.replace(/\s/g, '')); const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
    let data = {}; try { data = JSON.parse(new TextDecoder().decode(bytes) || '{}'); } catch (e) { }
    return { sha: j.sha, data };
  },
  async writeJson(data, sha, msg) {
    const txt = JSON.stringify(data, null, 1) + '\n'; const bytes = new TextEncoder().encode(txt); let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return this.api(`repos/${this.owner}/${this.repo}/contents/${this.file}`, { method: 'PUT', body: JSON.stringify(Object.assign({ message: msg, content: btoa(bin), branch: 'main' }, sha ? { sha } : {})) });
  },
  async assets(rel) {
    const out = [];
    for (let pg = 1; pg < 20; pg++) {
      const r = await this.api(`repos/${this.owner}/${this.repo}/releases/${rel.id}/assets?per_page=100&page=${pg}&t=${Date.now()}`, { cache: 'no-store' });
      if (!r.ok) break; const a = await r.json(); out.push(...a); if (a.length < 100) break;
    }
    return out;
  },
  /** الرفع على أجزاء (كل جزء ميجا): الجزء اللي اترفع بيفضل، ولو النت فصل وبدأت تاني بيكمّل من الجزء اللي وقف عنده.
      بعد آخر جزء بنكتب طلب صغير في nursy/videos-queue/ → GitHub Actions (nursora-join.yml) يلزق الأجزاء فيديو واحد ويربطه بالدرس. */
  async publish(P, blob, vid, onStep) {
    const L = Object.assign({}, P.lesson, { key: vidKey(P.lesson) }); const ext = /mp4/.test(blob.type) ? 'mp4' : 'webm'; const PART = this.PART || 1048576;
    const mb = (blob.size / 1048576).toFixed(1);
    onStep('بيجهّز مكان الفيديوهات…', 0.02); const rel = await this.release();
    let st = P.up;
    if (!st || st.vid !== vid || st.size !== blob.size || st.key !== L.key) { st = P.up = { vid, key: L.key, base: `${L.key.replace(/[^\w-]/g, '_')}-${Date.now().toString(36)}`, size: blob.size, n: Math.max(1, Math.ceil(blob.size / PART)), ext }; save(); }
    const pname = i => `${st.base}.p${String(i).padStart(3, '0')}`;
    const have = new Set((await this.assets(rel)).filter(a => a.name.startsWith(st.base + '.p') && a.state === 'uploaded').map(a => a.name));
    const doneBytes = () => { let b = 0; for (let i = 0; i < st.n; i++) if (have.has(pname(i))) b += Math.min(PART, blob.size - i * PART); return b; };
    if (have.size) onStep('بيكمّل من ' + Math.round(doneBytes() / blob.size * 100) + '% (اللي اترفع قبل كده محفوظ)', 0.05);
    for (let i = 0; i < st.n; i++) {
      if (have.has(pname(i))) continue;
      const part = blob.slice(i * PART, Math.min(blob.size, (i + 1) * PART), 'application/octet-stream');
      for (let k = 0; ; k++) {
        try {
          await this.upload(rel, part, pname(i), p => { const d = (doneBytes() + p * part.size) / blob.size; onStep('بيرفع الفيديو… ⬆️ ' + (d * blob.size / 1048576).toFixed(1) + ' من ' + mb + ' ميجا (' + Math.floor(d * 100) + '%)', 0.05 + d * 0.85); });
          have.add(pname(i)); break;
        } catch (e) {
          if (k >= 2 || /token|401|صلاحية/.test(e.message)) throw new Error(e.message + '\n\nاللي اترفع (' + Math.round(doneBytes() / blob.size * 100) + '%) محفوظ: لما تدوس «ابعته» تاني هيكمّل من مكان ما وقف.');
          onStep('النت فصل… بيحاول تاني الجزء ده بس', 0.05 + doneBytes() / blob.size * 0.85); await sleep(3000 * (k + 1));
        }
      }
    }
    onStep('بيربطه بالدرس…', 0.92);
    const q = { key: L.key, base: st.base, n: st.n, ext, type: blob.type, size: blob.size, title: P.title, date: new Date().toISOString().slice(0, 10) };
    const txt = JSON.stringify(q, null, 1); const by = new TextEncoder().encode(txt); let bin = ''; by.forEach(c => bin += String.fromCharCode(c));
    const qr = await this.api(`repos/${this.owner}/${this.repo}/contents/nursy/videos-queue/${st.base}.json`, { method: 'PUT', body: JSON.stringify({ message: `nursora: queue video for ${L.key}`, content: btoa(bin), branch: 'main' }) });
    if (!qr.ok && qr.status !== 422) throw new Error('الفيديو اترفع بس الربط بالدرس فشل (' + qr.status + '). دوس «ابعته» تاني (مش هيرفع تاني)');
    P.sent = { key: L.key, at: Date.now(), sig: sig(P) }; P.up = null; save();
    // GitHub بيلزق الأجزاء في دقيقة تقريبًا: نستنى نشوفه اتربط (طلبات صغيرة جدًا)
    for (let w = 0; w < 30; w++) {
      onStep('GitHub بيجمّع الفيديو ويحطه في الدرس… ⏳', 0.93 + w * 0.002); await sleep(8000);
      try { const { data } = await this.readJson(); if (data[L.key] && data[L.key].base === st.base) return data[L.key].url; } catch (e) { }
    }
    return null;
  }
};
/** رسالة مفهومة لفشل الرفع */
function upErr(code) {
  if (code === 401) return 'رفع الفيديو فشل: الـ token غلط أو اتمسح (401). اربطه تاني من الإعدادات';
  if (code === 408 || code <= 0 || code === 504 || code === 502) return 'النت كان بطيء والرفع خد وقت طويل، فـ GitHub قفل الاتصال قبل ما الفيديو يوصل كله (' + code + '). الفيديو نفسه محفوظ ومش هيتسجّل تاني: جرّب «ابعته» تاني وانت على Wi‑Fi أو نت أقوى.';
  return 'رفع الفيديو فشل (' + code + ')';
}
/** تطبيق الأندرويد: الفيديو يتبعت لـ Java على أجزاء، وهي اللي ترفعه (من غير مشاكل CORS أو ذاكرة). */
function nativeUpload(url, blob, onP) {
  return new Promise(async (res, rej) => {
    try {
      if (!NATIVE.upBegin()) throw new Error('الرفع فشل');
      const step = 768 * 1024;
      for (let o = 0; o < blob.size; o += step) {
        const b = new Uint8Array(await blob.slice(o, o + step).arrayBuffer()); let s = '';
        for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
        if (!NATIVE.upChunk(btoa(s))) throw new Error('الرفع فشل');
        onP && onP(o / blob.size * 0.3);
      }
      const id = 'u' + Date.now().toString(36);
      window.__fhUp = (rid, code, body64) => {
        if (rid === 'p') return onP && onP(0.3 + 0.7 * code); // تقدّم الرفع
        if (rid !== id) return; window.__fhUp = null;
        let body = ''; try { body = new TextDecoder().decode(Uint8Array.from(atob(body64 || ''), c => c.charCodeAt(0))); } catch (e) { }
        if (code >= 200 && code < 300) { try { res(JSON.parse(body)); } catch (e) { rej(new Error('رد GitHub مش مفهوم')); } }
        else rej(new Error(upErr(code)));
      };
      NATIVE.upSend(id, url, S.gh, blob.type || 'video/mp4');
    } catch (e) { rej(e); }
  });
}
const GH_NEW = 'https://github.com/settings/personal-access-tokens/new?name=Fahhemny&description=Send%20Fahhemny%20videos%20to%20Nursora&target_name=ahmedamgod&expires_in=none&contents=write';
/** ربط GitHub مرة واحدة بس (من غير ما تروح للإعدادات): يفتح الصفحة متظبطة، تلصق الـ token، نجرّبه ونكمّل */
function ghSetup() {
  return new Promise(res => {
    const d = document.createElement('div'); d.className = 'ovl';
    d.innerHTML = `<div class="ovl-box" style="text-align:start"><b>🔗 مرة واحدة بس: اربط نيرسورا</b>
      <p class="note">علشان الفيديوهات تترفع على نيرسورا محتاجين «مفتاح» من GitHub بتاعك. بعد كده الزرار بيبعت لوحده على طول.</p>
      <a class="btn" href="${GH_NEW}" target="_blank" rel="noopener" style="display:block;text-align:center">1️⃣ افتح صفحة GitHub (متظبطة جاهزة)</a>
      <p class="note">هناك: في <b dir="ltr">Repository access</b> اختار <b dir="ltr">Only select repositories</b> ← <span dir="ltr">ahmedamgod.github.io</span>، واتأكد إن <b dir="ltr">Contents</b> = <b dir="ltr">Read and write</b>، ودوس <b dir="ltr">Generate token</b> وانسخه.</p>
      <label class="f">2️⃣ الصقه هنا</label><input type="text" id="ghq" dir="ltr" placeholder="github_pat_…" autocomplete="off">
      <p class="note" id="ghqr"></p>
      <div class="row"><button class="btn grow" data-y>✅ احفظ وكمّل</button><button class="btn ghost grow" data-n>بعدين</button></div></div>`;
    document.body.appendChild(d);
    const unback = backClose(() => { d.remove(); res(false); });
    $('[data-n]', d).onclick = () => { unback(); d.remove(); res(false); };
    $('[data-y]', d).onclick = async () => {
      const v = $('#ghq', d).value.trim(); const r = $('#ghqr', d); if (!v) return (r.textContent = 'الصق الـ token الأول');
      r.className = 'note'; r.textContent = 'بيجرّب…'; const old = S.gh; S.gh = v;
      try {
        const x = await NUR.api(`repos/${NUR.owner}/${NUR.repo}`); if (!x.ok) throw new Error('الـ token مش شايف ' + NUR.repo + ' (' + x.status + ')');
        const j = await x.json(); if (j.permissions && !j.permissions.push) throw new Error('الـ token مالوش صلاحية كتابة (Contents: Read and write)');
        save(); unback(); d.remove(); toast('✅ اتربط. مش هيتطلب تاني'); res(true);
      } catch (e) { S.gh = old; r.className = 'bad'; r.textContent = '❌ ' + e.message; }
    };
  });
}
/** مربع تأكيد فيه معاينة للفيديو قبل ما يتبعت */
function confirmBox(html, yes, no) {
  return new Promise(res => {
    const d = document.createElement('div'); d.className = 'ovl';
    d.innerHTML = `<div class="ovl-box">${html}<div class="row" style="margin-top:12px"><button class="btn grow" data-y>${yes}</button><button class="btn ghost grow" data-n>${no}</button></div></div>`;
    document.body.appendChild(d);
    let unback = null; const end = v => { $$('video', d).forEach(x => { try { x.pause(); } catch (e) { } }); if (unback) unback(); d.remove(); res(v); };
    unback = backClose(() => { unback = null; end(false); });
    $('[data-y]', d).onclick = () => end(true); $('[data-n]', d).onclick = () => end(false);
  });
}
async function lessonSelect(cur) {
  const ls = await NUR.lessons(); let g = '', h = '<option value="">— مش لدرس معيّن —</option>';
  ls.forEach(l => { if (l.subj !== g) { h += (g ? '</optgroup>' : '') + `<optgroup label="${esc(l.subj)}">`; g = l.subj; } h += `<option value="${l.key}"${cur === l.key ? ' selected' : ''}>${l.li + 1}. ${esc(l.title)}</option>`; });
  return { html: h + '</optgroup>', ls };
}

/* ============================== الشاشات ============================== */
const app = $('#app');
let player = null;
function go(h) { if (location.hash === h) render(); else location.hash = h; }
window.addEventListener('hashchange', render);

/* ============================== 🤖 المساعد (Ahmed: «AI شامل أتواصل معاه في التطبيق، لو حاجة حصلها خلل، يشتغل ويرد يقولي عمل إيه») ============================== */
const LOG = []; // آخر الأخطاء والرسايل اللي ظهرت، علشان المساعد يفهم إيه اللي حصل
function logIt(kind, msg) { LOG.push({ t: new Date().toTimeString().slice(0, 8), kind, msg: String(msg || '').slice(0, 300), at: location.hash }); if (LOG.length > 30) LOG.shift(); }
window.addEventListener('error', e => logIt('crash', (e.message || '') + (e.filename ? ' @' + String(e.filename).split('/').pop() + ':' + e.lineno : '')));
window.addEventListener('unhandledrejection', e => logIt('crash', e.reason && e.reason.message || e.reason));
const ASK_GUIDE = `App: "فهّمني Fahhemny" turns study material into a narrated explainer video (for nursing students; linked to the Nursora app). Free: a Gemini key (Settings ⚙️) writes the scenes and the voice.
Screens: Home (list of videos; card «📚 نيرسورا» → #nur = Nursora subjects; a subject #nur/<id> keeps that subject's PDF uploaded once, «🔎 اعرف الفصول» finds the chapters with page ranges and links each to a Nursora lesson, «＋ اعمل فصل فيديو» / «🎬 اعمل الفيديو» explains EVERY page of the chapter fully (not a summary, 4 pages per Gemini request, all in one video), «⏩ كمّل الشرح» resumes if it stopped; ⚙️ edits a chapter's pages/lesson) → New (paste text/PDF/photo) → Edit (tabs: 🎬 المشاهد = title, «▶️ شغّل الكل» preview, «✨ صلّح الفيديو كله», scene cards (closed: tap ✏️ عدّل to open; inside: heading, narration, items, image, cartoon place + acted effects chips, «✨ صلّح المشهد ده»), «🎬 اعمل الفيديو» at the bottom; 🎨 الشكل = shape (land/port), colors, «🎭 شكل الشرح» (🧸 cartoon = original cartoon nurse beside a whiteboard or walking into a patient room acting the narration; 🎬 live = realistic AI photos/clips per shot; none = normal slides), subtitles; 🎙️ الصوت = Gemini voices (free daily limit), phone voice (APK), own voice (record/clone), speaking style; ⚙️ نيرسورا = video language, end sentence, Nursora brand, lesson, auto-send, delete) → Play (watch, download, share, send to the Nursora lesson).
Common problems: "الحصة المجانية خلصت"/429 = Gemini free daily quota, wait until tomorrow or pick the phone voice; bad key = re-paste the key in Settings; cartoon board drawings come from a free image service and can be slow or fail (the video continues with the emoji; «🔄» redraws, or turn drawings off); a coma patient blinking / wrong acting = fix the scene's effects (cues); edits need «🎬 اعمل الفيديو» again to show in the video; old design showing = close and reopen the app twice (update cache); no internet = writing and voices need internet.`;
/* 🟠 Claude (Ahmed: «دخّلك إنت في البرنامج وتساعدني، وأدفع مع جيميناي») — بمفتاح Anthropic بتاعه (مدفوع)، متخزّن على الجهاز بس */
const jsSchema = s => { const o = { type: String(s.type || 'string').toLowerCase() }; if (s.enum) o.enum = s.enum;
  if (s.properties) { o.properties = {}; for (const k in s.properties) o.properties[k] = jsSchema(s.properties[k]); o.additionalProperties = false; o.required = (s.required || []).filter(k => k in s.properties); }
  if (s.items) o.items = jsSchema(s.items); return o; };
const CL = {
  MODEL: 'claude-opus-5-5',
  async req(body) {
    let r; try { r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': S.ckey, 'anthropic-version': '2026-10-21', 'anthropic-beta': 'server-side-fallback-2026-07-01', 'anthropic-dangerous-direct-browser-access': 'true' }, body: JSON.stringify(body) }); }
    catch (e) { throw new GErr('مفيش نت، أو Claude مش متاح دلوقتي', 'net'); }
    const j = await r.json().catch(() => ({})); if (r.ok) return j;
    const m = (j.error && j.error.message) || ('HTTP ' + r.status), e = new GErr(
      r.status === 401 || r.status === 403 ? 'مفتاح Claude غلط أو اتلغى. حط مفتاح جديد من الإعدادات ⚙️' :
      /credit|balance|billing/i.test(m) ? 'رصيد Claude خلص. اشحن من console.anthropic.com ← Billing' :
      r.status === 429 ? 'Claude طالب نستنى شوية (طلبات كتير). جرّب كمان دقيقة' :
      r.status === 529 || r.status >= 500 ? 'Claude مشغول دلوقتي، جرّب كمان شوية' : 'Claude: ' + m, r.status === 401 ? 'badkey' : r.status);
    e.raw = m; throw e;
  },
  /** طلب واحد بيرجّع JSON حسب الـ schema (نفس شكل schema بتاعة Gemini) */
  async json(text, schema) {
    const base = { model: this.MODEL, max_tokens: 16000, messages: [{ role: 'user', content: text }] };
    let j; try { j = await this.req(Object.assign({}, base, { fallbacks: 'default', output_config: { effort: 'medium', format: { type: 'json_schema', schema: jsSchema(schema) } } })); }
    catch (e) { if (e.status !== 400 || /credit|balance|billing/i.test(e.raw || '')) throw e; // لو الـ schema أو حاجة في الطلب مش مقبولة: نطلب JSON بالكلام بس
      j = await this.req(Object.assign({}, base, { output_config: { effort: 'medium' }, messages: [{ role: 'user', content: text + '\n\nAnswer with ONE JSON object only, no other text.' }] })); }
    if (j.stop_reason === 'refusal') throw new GErr('Claude رفض يرد على الطلب ده', 'x');
    const t = (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
    return JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
  }
};
const ASK = {
  P: null,
  pid() { const [v, id] = location.hash.replace(/^#/, '').split('/'); return (v === 'edit' || v === 'play') && getProject(id) ? getProject(id) : null; },
  fab() {
    let b = $('#askfab'); if (!b) { b = document.createElement('button'); b.id = 'askfab'; b.className = 'askfab'; b.type = 'button'; b.setAttribute('aria-label', 'المساعد'); b.textContent = '🤖'; b.onclick = () => ASK.open(); document.body.appendChild(b); }
    b.classList.toggle('up', /^#edit\//.test(location.hash));
  },
  hist(P) { return P ? (P.chat = P.chat || []) : (S.chat = S.chat || []); },
  open() {
    const P = this.P = this.pid(), H = this.hist(P);
    const d = document.createElement('div'); d.className = 'ovl ask'; document.body.appendChild(d);
    d.innerHTML = `<div class="ovl-box askbox"><div class="askh"><b>🤖 المساعد${P ? ' · ' + esc(P.title) : ''}</b><select id="askai" aria-label="مين يرد"><option value="gemini">✨ Gemini (مجاني)</option><option value="claude"${S.askAI === 'claude' ? ' selected' : ''}>🟠 Claude (مدفوع)</option></select><button class="icon-btn" id="askx" aria-label="اقفل">✕</button></div>
      <div class="askm" id="askm"></div>
      <div class="askin"><textarea id="askt" rows="2" dir="auto" placeholder="${P ? 'مثلاً: المشهد ٣ الكلام فيه غلط… / خلّي الألوان أزرق / ليه الرسومات مش ظاهرة؟' : 'اسألني عن أي حاجة في التطبيق أو أي مشكلة حصلت'}"></textarea><button class="btn" id="asks" type="button">➤</button></div></div>`;
    const m = $('#askm', d);
    const show = () => { m.innerHTML = (H.length ? '' : `<div class="amsg a">أهلاً 👋 أنا مساعد فهّمني. قولّي أي مشكلة أو أي تعديل عايزه${P ? ' في الفيديو ده' : ''}، وأنا هعمله وأقولك عملت إيه بالظبط.${LOG.some(x => x.kind !== 'toast') ? '<br><small>شايف إن فيه أخطاء حصلت قريب، اسألني «إيه اللي حصل؟»</small>' : ''}</div>`)
      + H.map((x, k) => `<div class="amsg ${x.r}">${x.by ? `<small class="aby">${x.by === 'claude' ? '🟠 Claude' : '✨ Gemini'}</small>` : ''}${esc(x.t)}${x.did && x.did.length ? '<div class="adid"><b>🛠️ عملت:</b><ul>' + x.did.map(z => '<li>' + esc(z) + '</li>').join('') + '</ul></div>' : ''}${(x.btn || []).map((z, j) => `<button class="btn ghost sm" data-ab="${k}:${j}">${esc(z.l)}</button>`).join('')}${x.undo && UNDO[x.undo] ? `<button class="btn ghost sm" data-undo="${x.undo}">↩️ رجّع زي ما كان</button>` : ''}</div>`).join('');
      $$('[data-ab]', m).forEach(b => b.onclick = () => { const [k, j] = b.dataset.ab.split(':').map(Number); this.btn(H[k].btn[j], close); });
      $$('[data-undo]', m).forEach(b => b.onclick = () => { const u = UNDO[b.dataset.undo]; if (!u || !P) return; const o = JSON.parse(u); Object.keys(o).forEach(k => { if (k !== 'chat') P[k] = o[k]; }); delete UNDO[b.dataset.undo]; P.t = Date.now(); save(); H.push({ r: 'a', t: '↩️ رجّعت كل حاجة زي ما كانت قبل التعديل ده.' }); save(); show(); this.refresh(); });
      m.scrollTop = m.scrollHeight; };
    let closed = false; const close = () => { if (!closed) { closed = true; d.remove(); } }; const unback = backClose(close);
    $('#askx', d).onclick = () => { unback(); close(); };
    $('#askai', d).onchange = e => { S.askAI = e.target.value; save(); if (S.askAI === 'claude' && !S.ckey) toast('حط مفتاح Claude الأول من الإعدادات ⚙️ (تحت مفتاح Gemini)', 4500); };
    const send = async () => {
      const t = $('#askt', d).value.trim(); if (!t || this.busy) return;
      if (!S.key && !(S.askAI === 'claude' && S.ckey)) return toast(S.askAI === 'claude' ? 'حط مفتاح Claude من الإعدادات ⚙️' : 'محتاج مفتاح Gemini من الإعدادات ⚙️');
      H.push({ r: 'u', t }); $('#askt', d).value = ''; show(); m.insertAdjacentHTML('beforeend', '<div class="amsg a wait">⏳ بفكّر…</div>'); m.scrollTop = m.scrollHeight;
      this.busy = true; $('#asks', d).disabled = true;
      try { const r = await this.ask(P, H, t, s => { const w = $('.wait', m); if (w) w.textContent = typeof s === 'number' ? '⏳ جوجل طالب نستنى ' + s + ' ث…' : '⏳ ' + s + '…'; }); H.push(r); }
      catch (e) { H.push({ r: 'a', t: '⚠️ مقدرتش أرد دلوقتي: ' + (e && e.message || e) + (e && e.status === 429 ? '' : '\nجرّب تاني كمان شوية.') }); logIt('error', e && e.message || e); }
      this.busy = false; if (H.length > 40) H.splice(0, H.length - 40); if (P) P.t = Date.now(); save(); if (!closed) { $('#asks', d).disabled = false; show(); }
    };
    $('#asks', d).onclick = send; $('#askt', d).onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } };
    show(); setTimeout(() => $('#askt', d).focus(), 50);
  },
  refresh() { if (/^#edit\//.test(location.hash)) render(); },
  btn(z, close) {
    const P = this.P;
    if (z.a === 'edit') { close(); go('#edit/' + P.id); }
    else if (z.a === 'make') { close(); const b = $('#make'); if (b) b.click(); else go('#edit/' + P.id); }
    else if (z.a === 'pview') { previewScene(P, z.i).catch(errorMsg); }
    else if (z.a === 'all') { previewAll(P, 0).catch(errorMsg); }
    else if (z.a === 'settings') { close(); go('#settings'); }
  },
  schema() {
    const sc = JSON.parse(JSON.stringify(sceneSchema(true, true, true).properties.scenes.items)); delete sc.required;
    return { type: 'OBJECT', propertyOrdering: ['understanding', 'ok', 'ops', 'reply'], properties: {
      understanding: { type: 'STRING' }, ok: { type: 'BOOLEAN' },
      reply: { type: 'STRING' },
      ops: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
        op: { type: 'STRING', enum: ['set', 'scene', 'add', 'del', 'move', 'button', 'revoice', 'pic'] },
        n: { type: 'INTEGER' }, key: { type: 'STRING' }, value: { type: 'STRING' }, to: { type: 'INTEGER' }, scene: sc } } }
    }, required: ['reply'] };
  },
  /** رسمة السبورة بجد (مش كلام بس): شيل / ارسم دلوقتي وبيتأكد إنها واضحة، وبيقول الحقيقة لو مطلعتش */
  async pic(P, o, out, did) {
    const all = !(o.n | 0), idx = all ? P.scenes.map((x, i) => i).filter(i => TOON.want(P.scenes[i]) || P.scenes[i].noPic) : [clamp((o.n | 0) - 1, 0, P.scenes.length - 1)];
    (out.touched = out.touched || new Set());
    if (o.key === 'remove') { idx.forEach(i => { const sc = P.scenes[i]; sc.noPic = 1; sc.toonImg = ''; sc.pics = []; sc.picsUser = 1; delete sc.toonBad; out.touched.add(sc); });
      return did(all ? 'شلت الرسومات من كل المشاهد (الإيموجي والكلام بس)' : 'شلت رسمة المشهد ' + (idx[0] + 1) + ' (الإيموجي والكلام بس)'); }
    if (o.key !== 'redraw') return;
    if (all) { idx.forEach(i => { const sc = P.scenes[i]; delete sc.noPic; delete sc.toonNone; sc.toonImg = ''; sc.picImg = {}; delete sc.toonBad; out.touched.add(sc); }); P.toonPics = true;
      if (!out.btn.some(b => b.a === 'make')) out.btn.push({ a: 'make', l: '🎬 اعمل الفيديو (هيرسمهم)' }); return did('كل الرسومات هتترسم من جديد لما تدوس «اعمل الفيديو»'); }
    const i = idx[0], sc = P.scenes[i]; out.touched.add(sc);
    if (!TOON.want(sc) && !sc.noPic) return did('⚠️ المشهد ' + (i + 1) + ' مفيهوش سبورة رسمة (أوضة مريض أو عنوان)');
    if (o.value) { sc.toon = String(o.value).trim().slice(0, 300); sc.toonUser = 1; }
    delete sc.noPic; delete sc.toonNone; delete sc.toonBad; P.toonPics = true;
    if (!sc.toon) return did('⚠️ مقدرتش أرسم المشهد ' + (i + 1) + ': مفيش وصف للرسمة');
    out.onWait && out.onWait('🎨 بيرسم المشهد ' + (i + 1));
    let ok = false; try { ok = await TOON.one(P, sc, i, true, true); } catch (e) { if (e && e.status === 'cancel') throw e; }
    if (ok) return did('رسمت رسمة جديدة للمشهد ' + (i + 1) + ' («' + sc.toon + '») واتأكدت إنها واضحة');
    sc.toonImg = ''; return did('⚠️ حاولت أرسم المشهد ' + (i + 1) + ' مرتين والرسمة طلعت مش واضحة، فسبته بالإيموجي (جرّب «🔄 رسمة تانية» بعدين أو قولّي أشيلها)');
  },
  async ask(P, H, t, onWait) {
    const state = P ? { title: P.title, lang: P.lang, shape: P.shape, theme: P.theme, voice: P.voice, vstyle: P.vstyle || '', subs: P.subs, subAr: P.subAr !== false, toon: !!P.toon, live: !!P.live && !P.toon, liveWho: P.liveWho || 'f', toonPics: P.toonPics !== false, videoMade: !!P.made, scenes: P.scenes.map((sc, i) => Object.assign({ n: i + 1 }, sceneForAI(P, sc), sc.img ? { hasImage: true } : {}, P.toon ? { drawing: drawState(sc) } : {})) } : null;
    const text = `You are the built-in assistant of the app below. Talk to the user (a nursing teacher in Egypt) in short, friendly Egyptian Arabic. You can CHANGE the current video yourself with ops, like a careful senior developer: understand the problem, fix it, then say exactly what you did.
HOW TO WORK (very important, the user got angry when requests were done half-way or wrongly):
1. "understanding" FIRST (English, 1–3 lines): restate EXACTLY what the user wants as checkable facts (e.g. "scene 3: items must be the 8 parts of speech, all 8, nothing else changed"). Resolve references: "سلايد/مشهد ٣" = scene n 3; "ده/المشهد ده" = the scene the user is looking at (see FOCUS). Arabic numbers ٣ = 3. If the message is truly ambiguous, ask ONE short question in reply and return no ops.
2. Do ALL of it, not part of it. Keep everything the user did not ask to change exactly as it is (copy unchanged fields from the current scene).
3. Never claim something you did not put in ops.
APP FACTS: a scene shows up to 10 items; more than 5 items are drawn in two columns side by side with big text (so 8 items is fine — never cut a list to fit). compare rows are "left || right". Changing narration re-records only that scene's voice; items/heading are only on-screen text and do not change the voice.
${ASK_GUIDE}
Ops you can return (only when a change is wanted or clearly needed; never invent changes):
- {op:"set", key, value}: key one of title | shape (land|port) | theme (${Object.keys(THEMES).join('|')}) | voice (${GVOICES.map(g => 'g:' + g[0]).join('|')}|none) | vstyle (${Object.keys(VSTYLES).map(k => k || '""').join('|')}) | subs (true|false) | subAr (true|false) | toon (true|false) | live (true|false) | liveWho (f|m) | toonPics (true|false).
- {op:"scene", n, scene}: replace scene n (1-based) with the WHOLE scene object, the fix applied (keep everything else as it is). ${fixRules()}${P && P.toon ? toonFixRules() : ''}
${P && P.toon ? `- {op:"pic", n, key, value}: the board DRAWING of scene n (n = 0 → every board scene). key = "remove" (no drawing; emoji + text get the board) | "redraw" (value = a NEW short English description of ONE concrete, instantly recognizable object/person/action that shows exactly what the narration says; the app draws it RIGHT NOW and checks it is clear). You cannot see the drawings: when the user says a picture is strange, wrong or unclear, either redraw it with a better concrete description, or remove it when the idea is abstract (grammar, definitions, rules). Scene fields "drawing" = ok | none | removed | bad (bad = failed the clarity check, not shown). Changing a scene's toon text through op "scene" also redraws it now.
` : ''}- {op:"revoice"}: re-record the voice of ALL scenes together next time the video is made (use when one scene's voice sounds different from the others).
- {op:"add", n, scene}: insert a new scene at position n. {op:"del", n}. {op:"move", n, to}.
- {op:"button", key}: show a button for the user: make (make the video again, needed after changes when the video was made) | pview with n (watch scene n) | all (watch all scenes) | edit (open the editor) | settings.
Explain errors from the log in simple words and what to do. If you cannot do something in the app (e.g. a paid service), say so honestly. reply must not repeat the list of ops; the app shows the user what was done.
${state ? 'Current video (JSON):\n' + JSON.stringify(state) : 'No video is open (the user is on the ' + (location.hash || '#home') + ' screen).'}
Recent app log (newest last): ${JSON.stringify(LOG.slice(-15))}
Device: ${NATIVE ? 'Android app' : 'browser'}; screen ${location.hash || '#home'}.${P && ASK.focus != null && P.scenes[ASK.focus] ? '\nFOCUS: the user last opened/previewed scene ' + (ASK.focus + 1) + ' («' + P.scenes[ASK.focus].heading + '»).' : ''}
Conversation so far:
${H.slice(-13, -1).map(x => (x.r === 'u' ? 'User: ' : 'Assistant: ') + x.t + (x.did && x.did.length ? ' [did: ' + x.did.join('; ') + ']' : '')).join('\n')}
User: ${t}`;
    const gem = async (tx) => { const body = { contents: [{ role: 'user', parts: [{ text: tx }] }], generationConfig: { responseMimeType: 'application/json', responseSchema: this.schema(), temperature: 0.3 } };
      const { json } = await G.generate(await G.smartModels(), body, onWait);
      const raw = ((((json.candidates || [])[0] || {}).content || {}).parts || []).filter(x => !x.thought).map(x => x.text || '').join('');
      try { return JSON.parse(raw); } catch (e) { const m = raw.match(/\{[\s\S]*\}/); if (m) return JSON.parse(m[0]); throw new GErr('الرد جه ناقص، جرّب تاني', 'x'); } };
    let by = 'gemini', warn = '';
    const call = async (tx) => {
      if (S.askAI === 'claude' && S.ckey && !warn) {
        try { const r = await CL.json(tx, this.schema()); by = 'claude'; return r; }
        catch (e) { logIt('error', e.message || e); if (!S.key || e.status === 'cancel') throw e; warn = '⚠️ ' + (e.message || e) + '\nفرديت عليك بـ Gemini المجاني بدل كده.\n\n'; }
      }
      by = 'gemini'; return gem(tx);
    };
    const d = await call(text);
    const out = { r: 'a', by, t: '', did: [], btn: [] };
    if (P && (d.ops || []).some(o => o.op !== 'button')) { const u = uid(); UNDO[u] = JSON.stringify(P); out.undo = u; }
    out.onWait = onWait;
    for (const o of d.ops || []) { try { await this.apply(P, o, out); } catch (e) { out.did.push('⚠️ مقدرتش أعمل خطوة: ' + (e.message || e)); } }
    let reply = String(d.reply || '').trim();
    // ✅ مراجعة: بيشوف النتيجة الحقيقية بعد قواعد التطبيق، ولو ناقصة يصلّحها (مرة واحدة)
    if (P && out.touched && out.touched.size) {
      onWait && onWait('🔎 بيراجع شغله');
      const res = P.scenes.map((sc, i) => out.touched.has(sc) ? Object.assign({ n: i + 1 }, sceneForAI(P, sc), P.toon ? { drawing: drawState(sc) } : {}) : null).filter(Boolean);
      const vt = `You are checking your own work in the app (same rules as before).
${ASK_GUIDE}
The user asked: «${t}»
Your understanding was: ${d.understanding || '(none)'}
What the app actually did: ${JSON.stringify(out.did)}
RESULT now stored in the app for the changed scenes (after the app's own rules): ${JSON.stringify(res)}
Full video for reference: ${JSON.stringify(P.scenes.map((sc, i) => ({ n: i + 1, kind: sc.kind, heading: sc.heading, items: sc.items })))}
Check every point of the request against the RESULT, one by one. If everything is done correctly: ok=true, ops=[]. If anything is missing or wrong: ok=false and ops that fix it (same op format: {op:"scene", n, scene} with the WHOLE corrected scene${P.toon ? ', or {op:"pic", n, key, value} for drawings' : ''}; ${fixRules()}).
reply = the final short message to the user in Egyptian Arabic saying exactly what is now in the video (based on the RESULT, honest; if something could not be done, say so).`;
      try {
        const v = await call(vt);
        if (v.ok === false && (v.ops || []).length) { for (const o of v.ops) { try { await this.apply(P, o, out); } catch (e) { } } logIt('note', 'المساعد صلّح شغله بعد المراجعة'); }
        if (String(v.reply || '').trim()) reply = String(v.reply).trim();
      } catch (e) { if (e && e.status === 'cancel') throw e; }
    }
    delete out.onWait; out.by = by; out.t = warn + (reply || 'تمام.');
    if (!out.did.length) delete out.undo;
    if (P && out.did.length) { if (P.made && !out.btn.some(b => b.a === 'make')) out.btn.push({ a: 'make', l: '🎬 اعمل الفيديو تاني بالتعديلات' }); P.t = Date.now(); save(); this.refresh(); }
    return out;
  },
  async apply(P, o, out) {
    const did = s => out.did.push(s), N = n => { const i = (o.n | 0) - 1; if (!P || i < 0 || i >= P.scenes.length) throw new Error('مشهد مش موجود'); return i; };
    if (o.op === 'pic' && P && P.toon) return this.pic(P, o, out, did);
    if (o.op === 'button') {
      const L = { make: '🎬 اعمل الفيديو', all: '▶️ شغّل الكل', edit: '✏️ افتح التعديل', settings: '⚙️ الإعدادات' };
      if (o.key === 'pview' && P) { const i = N(); out.btn.push({ a: 'pview', i, l: '▶️ شوف المشهد ' + (i + 1) }); }
      else if (L[o.key] && (P || o.key === 'settings') && !out.btn.some(b => b.a === o.key)) out.btn.push({ a: o.key, l: L[o.key] });
      return;
    }
    if (!P) return;
    if (o.op === 'revoice') { if (P.voice !== 'none' && P.voice !== 'rec') { P.revoice = 1; did('الصوت كله هيتسجّل من جديد مع بعض لما تعمل الفيديو (علشان يبقى بنفس النبرة)'); if (!out.btn.some(b => b.a === 'make')) out.btn.push({ a: 'make', l: '🎬 اعمل الفيديو' }); } return; }
    const v = String(o.value == null ? '' : o.value).trim(), on = /^(true|1|on|yes)$/i.test(v);
    if (o.op === 'set') {
      const k = o.key;
      if (k === 'title' && v) { P.title = v.slice(0, 120); did('العنوان بقى «' + P.title + '»'); }
      else if (k === 'shape') { P.shape = /port/.test(v) ? 'port' : 'land'; did('الشكل بقى ' + (P.shape === 'port' ? 'طولي' : 'عرضي')); }
      else if (k === 'theme' && THEMES[v]) { P.theme = v; did('الألوان بقت ' + THEMES[v].name); }
      else if (k === 'vstyle' && v in VSTYLES || k === 'vstyle' && v === '""') { P.vstyle = v === '""' ? '' : v; did('طريقة الكلام بقت ' + VSTYLES[P.vstyle][0]); }
      else if (k === 'voice' && (v === 'none' || GVOICES.some(g => 'g:' + g[0] === v))) { P.voice = v; did('الصوت بقى ' + (v === 'none' ? 'من غير صوت' : GVOICES.find(g => 'g:' + g[0] === v)[1])); }
      else if (k === 'subs') { P.subs = on; did('الترجمة المكتوبة ' + (on ? 'اشتغلت' : 'اتقفلت')); }
      else if (k === 'subAr') { P.subAr = on; did('الترجمة العربي ' + (on ? 'اشتغلت' : 'اتقفلت')); }
      else if (k === 'toon') { P.toon = on; if (on) P.live = false; did(on ? '🧸 شغّلت الكرتون' : 'قفلت الكرتون'); }
      else if (k === 'live') { P.live = on; if (on) P.toon = false; did(on ? '🎬 شغّلت الشرح الحي' : 'قفلت الشرح الحي'); }
      else if (k === 'liveWho' && /^[fm]$/.test(v)) { P.liveWho = v; did('الشخصية بقت ' + (v === 'm' ? 'ممرض' : 'ممرضة')); }
      else if (k === 'toonPics') { P.toonPics = on; did('رسومات السبورة ' + (on ? 'اشتغلت' : 'اتقفلت')); }
      return;
    }
    if (o.op === 'scene' && o.scene) { const i = N(), sc = P.scenes[i], t0 = sc.toon; (out.touched = out.touched || new Set()).add(sc); const ch = applyFix(P, i, Object.assign(sceneForAI(P, sc), o.scene)); if (ch.length) did('المشهد ' + (i + 1) + ': غيّرت ' + ch.join('، '));
      if (P.toon && sc.toon && sc.toon !== t0 && TOON.want(sc)) { sc.toonUser = 1; await this.pic(P, { n: i + 1, key: 'redraw' }, out, did); }
      return; }
    if (o.op === 'add' && o.scene) { const i = clamp((o.n | 0) - 1, 0, P.scenes.length), sc = cleanScene(o.scene); if (!sc.heading && !sc.narration) return; P.scenes.splice(i, 0, sc); (out.touched = out.touched || new Set()).add(sc); if (P.toon) sc.actAsked = 1; did('زوّدت مشهد جديد رقم ' + (i + 1) + ': ' + (sc.heading || '')); return; }
    if (o.op === 'del') { const i = N(); if (P.scenes.length < 2) return; const h = P.scenes[i].heading; P.scenes.splice(i, 1); did('مسحت المشهد ' + (i + 1) + (h ? ' (' + h + ')' : '')); return; }
    if (o.op === 'move') { const i = N(), j = clamp((o.to | 0) - 1, 0, P.scenes.length - 1); if (i === j) return; const [sc] = P.scenes.splice(i, 1); P.scenes.splice(j, 0, sc); did('نقلت المشهد ' + (i + 1) + ' لمكان ' + (j + 1)); }
  }
};
const UNDO = {};

/* ============================== 📚 قسم نيرسورا (Ahmed: «اعملي قسم خاص بنيرسورا… أرفع PDF المادة مرة واحدة،
   ولما أدوس على المادة ألاقي الـ PDF وفيديوهات الفصول بالترتيب، ومن فوق إضافة فصل كفيديو… ومش عايز تلخيص،
   عايز اللي في الـ PDF يتشرح كله»)
   - S.nur[sid] = { pdf: {name,size,pages}, chapters: [{id,title,from,to,li,pid}] }   (sid = id المادة في بنك نيرسورا)
   - الـ PDF نفسه في IndexedDB: 'nurpdf_<sid>' = { blob, name } (cleanupAudio مبيمسحوش).
   - «اعرف الفصول»: Gemini بيقرا الـ PDF (أجزاء لو كبير) ويطلّع بداية كل فصل + يربطه بدرس نيرسورا.
   - «اعمل الفيديو»: pdf-lib بيقطع صفحات الفصل بس، وبيتشرح ٤ صفحات في كل طلب بوضع «شرح كامل» (o.full في buildPrompt)
     وكلها بتتجمّع في فيديو واحد. لو وقف في النص: P.fullNext = الصفحة الجاية و«⏩ كمّل». */
const PDFLIB = { p: null, load() { return this.p || (this.p = new Promise((res, rej) => { if (window.PDFLib) return res(window.PDFLib); const sc = document.createElement('script'); sc.src = 'pdf-lib.min.js?v=1'; sc.onload = () => res(window.PDFLib); sc.onerror = () => { this.p = null; rej(new Error('مقدرتش أفتح أداة الـ PDF، اتأكد من النت وجرّب تاني')); }; document.head.appendChild(sc); })); } };
const NS = sid => { S.nur = S.nur || {}; return (S.nur[sid] = S.nur[sid] || { chapters: [] }); };
async function nurPdf(sid) { const r = await DB.get('nurpdf_' + sid); return r && r.blob ? r : null; }
async function pdfDoc(blob) { const L = await PDFLIB.load(); return L.PDFDocument.load(await blob.arrayBuffer(), { ignoreEncryption: true, updateMetadata: false }); }
/** صفحات from..to (من ١) في PDF صغير لوحده */
async function pdfPart(doc, from, to) {
  const L = await PDFLIB.load(); const out = await L.PDFDocument.create(); const idx = [];
  for (let i = from - 1; i < to; i++) idx.push(i);
  (await out.copyPages(doc, idx)).forEach(pg => out.addPage(pg));
  return new Blob([await out.save()], { type: 'application/pdf' });
}
async function gjson(parts, schema, temp = 0.2) {
  const body = { contents: [{ role: 'user', parts }], generationConfig: { responseMimeType: 'application/json', responseSchema: schema, temperature: temp } };
  const { json } = await G.generate(await G.textModels(), body, x => busy.sub('جوجل طالب نستنى شوية… ' + x + ' ث'));
  const raw = ((((json.candidates || [])[0] || {}).content || {}).parts || []).map(x => x.text || '').join('');
  try { return JSON.parse(raw); } catch (e) { const m = raw.match(/\{[\s\S]*\}/); if (m) try { return JSON.parse(m[0]); } catch (e2) { } throw new GErr('الرد جه ناقص، جرّب تاني', 'x'); }
}
const nurSubj = async sid => (await NUR.bank()).find(x => x.id === sid);
const chProj = ch => ch && ch.pid ? getProject(ch.pid) : null;
const nurKey = (sid, li) => sid + '-' + (li + 1);

/** يعرف فصول الكتاب (بداية كل فصل) ويربطها بدروس نيرسورا */
async function nurDetect(sid, onStep) {
  const f = await nurPdf(sid); if (!f) throw new Error('ارفع الـ PDF الأول');
  const sb = await nurSubj(sid); const doc = await pdfDoc(f.blob); const n = doc.getPageCount();
  const whole = f.blob.size <= 12e6 && n <= 150;
  const step = whole ? n : clamp(Math.floor(n * 9e6 / f.blob.size), 8, 60);
  const found = [];
  for (let a = 1; a <= n; a += step) {
    if (busy.cancelled) throw new GErr('اتلغى', 'cancel');
    const b = Math.min(n, a + step - 1); onStep('بيقرا الكتاب ويدوّر على الفصول… صفحة ' + a + '–' + b + ' من ' + n, (a - 1) / n);
    const blob = whole ? f.blob : await pdfPart(doc, a, b);
    const d = await gjson([{ inlineData: { mimeType: 'application/pdf', data: await readFileB64(blob) } }, { text:
      `This PDF file holds pages ${a}–${b} of a ${n}-page nursing course book (subject: ${sb ? sb.en : 'nursing'}). List, in order, every CHAPTER (or main unit / lecture) that STARTS inside these pages. For each one: title = its short title as written in the book (keep the book's language); page = the page of THIS file where it starts, counting PDF pages from 1 = the first page of this file (NOT the printed page number). Skip the cover, the table of contents, the index and references. Do not list sub-sections, only real chapters/units/lectures. If no chapter starts in these pages, return an empty list.` }],
      { type: 'OBJECT', properties: { chapters: { type: 'ARRAY', items: { type: 'OBJECT', properties: { title: { type: 'STRING' }, page: { type: 'INTEGER' } }, required: ['title', 'page'] } } }, required: ['chapters'] });
    (d.chapters || []).forEach(c => { const pg = a - 1 + clamp(parseInt(c.page, 10) || 1, 1, b - a + 1); const t = String(c.title || '').trim().slice(0, 90); if (t) found.push({ title: t, from: pg }); });
  }
  found.sort((x, y) => x.from - y.from);
  const list = found.filter((c, i) => !i || c.from !== found[i - 1].from);
  list.forEach((c, i) => { c.to = i + 1 < list.length ? Math.max(c.from, list[i + 1].from - 1) : n; c.li = -1; });
  if (list.length && sb && sb.levels.length) {
    onStep('بيربط الفصول بدروس نيرسورا…', 0.97);
    try {
      const m = await gjson([{ text: `Nursora app lessons of the subject "${sb.en}" (number: title):\n${sb.levels.map((l, i) => (i + 1) + ': ' + l.title).join('\n')}\n\nChapters of the course book, in order (number: title):\n${list.map((c, i) => (i + 1) + ': ' + c.title).join('\n')}\n\nFor each book chapter, in the same order, give the number of the Nursora lesson whose topic it is, or 0 if no lesson fits. Several chapters may share one lesson. Return {"lessons":[...]} with exactly ${list.length} numbers.` }],
        { type: 'OBJECT', properties: { lessons: { type: 'ARRAY', items: { type: 'INTEGER' } } }, required: ['lessons'] }, 0);
      (m.lessons || []).forEach((v, i) => { v = parseInt(v, 10); if (list[i] && v >= 1 && v <= sb.levels.length) list[i].li = v - 1; });
    } catch (e) { if (e && e.status === 'cancel') throw e; }
  }
  const N = NS(sid); const old = N.chapters || [];
  N.chapters = list.map(c => { const o = old.find(x => x.pid && getProject(x.pid) && (x.title === c.title || x.from === c.from)); return Object.assign({ id: o ? o.id : uid(), title: c.title, from: c.from, to: c.to, li: o && o.li >= 0 && c.li < 0 ? o.li : c.li, pid: o ? o.pid : null }, o && o.pids ? { pids: o.pids, parts: o.parts, split: o.split, from: o.from, to: o.to } : {}); })
    .concat(old.filter(x => x.pid && getProject(x.pid) && !list.some(c => c.title === x.title || c.from === x.from))) // فصول عليها فيديو بتفضل
    .sort((x, y) => x.from - y.from);
  save(); return N.chapters.length;
}

/** (Ahmed: «قسّمه لو الفصل كبير»): الفصل اللي أكتر من ٨ صفحات بيتقسم أجزاء متساوية (كل جزء فيديو لوحده ≈ ١٠ دقايق)،
    وكل جزء بيتربط بنفس الدرس بمفتاح «درس~صفحة البداية-رقم الجزء» → نيرسورا بتعرض الأجزاء ورا بعض. */
const NUR_MAXP = 8;
function chParts(ch) {
  const total = ch.to - ch.from + 1;
  const n = ch.parts || (ch.pid && !(ch.pids && ch.pids.length > 1) && getProject(ch.pid) && !ch.split ? 1 : Math.max(1, Math.ceil(total / NUR_MAXP)));
  const per = Math.ceil(total / n); const out = [];
  for (let k = 0; k < n; k++) { const a = ch.from + k * per; if (a > ch.to) break; out.push({ k, from: a, to: Math.min(ch.to, a + per - 1) }); }
  return out;
}
const chPids = ch => ch.pids || (ch.pid ? [ch.pid] : []);
/** فيديو الفصل: شرح كامل لكل صفحة (٤ صفحات في كل طلب)، وكل جزء فيديو لوحده */
async function nurMake(sid, ch, onStep) {
  const f = await nurPdf(sid); if (!f) throw new Error('ارفع الـ PDF الأول');
  const sb = await nurSubj(sid); const doc = await pdfDoc(f.blob); const n = doc.getPageCount();
  ch.from = clamp(ch.from, 1, n); ch.to = clamp(ch.to, ch.from, n);
  const parts = chParts(ch); ch.parts = parts.length; ch.pids = chPids(ch); const PER = 4; let lastP = null;
  for (const pt of parts) {
    let P = getProject(ch.pids[pt.k]); if (P && !P.fullNext) { lastP = P; continue; }
    const start = P ? P.fullNext : pt.from; const chunks = Math.ceil((pt.to - pt.from + 1) / PER);
    const name = ch.title + (parts.length > 1 ? ' (جزء ' + (pt.k + 1) + ' من ' + parts.length + ')' : '');
    for (let a = start; a <= pt.to; a += PER) {
      if (busy.cancelled) return P || lastP;
      const b = Math.min(pt.to, a + PER - 1), part = Math.floor((a - pt.from) / PER) + 1;
      onStep((parts.length > 1 ? '📼 الجزء ' + (pt.k + 1) + ' من ' + parts.length + ' · ' : '') + 'بيشرح صفحة ' + a + (b > a ? '–' + b : '') + ' (الفصل من ' + ch.from + ' لـ ' + ch.to + ')', (a - ch.from) / (ch.to - ch.from + 1));
      const blob = await pdfPart(doc, a, b);
      const last = P && P.scenes[P.scenes.length - 1];
      const r = await writeScript({ imgKeys: [], text: '', notes: S.nurNotes || '', files: [new File([blob], 'pages-' + a + '-' + b + '.pdf', { type: 'application/pdf' })], lang: S.lang, minutes: 'auto', level: S.level, tone: S.tone, lessons: [], live: !!S.live && !S.toon, toon: !!S.toon, liveWho: S.liveWho || 'f',
        full: { part, parts: chunks, chapter: name, from: a, to: b, prev: last ? last.heading : '' } });
      if (!P) {
        const keepDraft = S.draft; S.draft = {}; P = newProject(name, r.scenes); S.draft = keepDraft;
        if (ch.li >= 0 && sb && sb.levels[ch.li]) P.lesson = lessonRef({ sid, li: ch.li, key: nurKey(sid, ch.li), label: sb.title + ' · المستوى ' + (ch.li + 1) + ': ' + sb.levels[ch.li].title, part: ch.from + '-' + (pt.k + 1) });
        P.nur = { sid, ch: ch.id, part: pt.k }; ch.pids[pt.k] = P.id; ch.pid = ch.pids[0];
      } else P.scenes.push(...r.scenes.filter((x, i) => !(i === 0 && x.kind === 'title')));
      P.fullNext = b < pt.to ? b + 1 : null; P.fullTo = pt.to; P.t = Date.now(); save();
    }
    lastP = P;
  }
  return lastP;
}

/** (Ahmed: «قسّمه لو الفصل كبير») فيديو طويل → كذا فيديو (≈ ١٢ دقيقة كل واحد). الصوت اللي اتسجّل بيفضل (مربوط بالكلام نفسه). */
const estSec = P => P.scenes.reduce((a, sc) => a + Math.max(3, (sc.narration || sc.heading || '').length / 14) + 1, 0);
function splitProject(P, maxSec = 720) {
  const total = estSec(P), n = Math.ceil(total / maxSec); if (n < 2) return [P];
  const per = total / n, groups = [[]]; let acc = 0;
  P.scenes.forEach(sc => { const d = Math.max(3, (sc.narration || sc.heading || '').length / 14) + 1; if (acc >= per * groups.length && groups.length < n && groups[groups.length - 1].length) groups.push([]); groups[groups.length - 1].push(sc); acc += d; });
  const base = P.title.replace(/\s*\(جزء \d+ من \d+\)$/, ''), ch = P.nur && S.nur && S.nur[P.nur.sid] ? (S.nur[P.nur.sid].chapters || []).find(c => c.id === P.nur.ch) : null;
  const tag = P.lesson ? (P.lesson.part ? P.lesson.part.split('-')[0] : (ch ? ch.from : 0)) : 0;
  const out = groups.map((scs, k) => {
    const Q = k === 0 ? P : JSON.parse(JSON.stringify(P));
    if (k) { Q.id = uid(); ['sent', 'up', 'made', 'chat', 'fullNext', 'revoice', 'revDone'].forEach(x => delete Q[x]); S.projects.push(Q); }
    Q.title = base + ' (جزء ' + (k + 1) + ' من ' + groups.length + ')';
    Q.scenes = k ? JSON.parse(JSON.stringify(scs)) : scs;
    if (k) Q.scenes.unshift(cleanScene({ kind: 'title', heading: Q.title, emoji: '📼', items: [base], narration: '' })); // كارت «جزء ٢» من غير كلام
    if (Q.lesson) Q.lesson.part = tag + '-' + (k + 1);
    Q.t = Date.now() - k; if (P.nur) Q.nur = Object.assign({}, P.nur, { part: k });
    return Q;
  });
  if (ch) { ch.pids = out.map(x => x.id); ch.pid = ch.pids[0]; ch.parts = out.length; ch.split = 1; }
  delete P.sent; delete P.up; save(); return out;
}

function nurPdfInfo(N) { const d = N.pdf; return d ? `📄 <bdi>${esc(d.name)}</bdi> · ${d.pages} صفحة · ${(d.size / 1048576).toFixed(1)} ميجا` : ''; }
function viewNur() {
  S.curFolder = FOLD.nur().id;
  app.innerHTML = `${header('📚 نيرسورا', '#f/' + FOLD.nur().id)}
  <div class="card"><p class="note" style="margin:0">اختار المادة: ارفع الـ PDF بتاعها <b>مرة واحدة</b>، والتطبيق يعرف فصولها ويرتّب فيديو كل فصل مع درسه في نيرسورا.</p></div>
  <div id="nsl"><div class="card"><p class="note">بيجيب مواد نيرسورا…</p></div></div>`;
  bindGo();
  NUR.bank().then(B => {
    const el = $('#nsl'); if (!el) return;
    el.innerHTML = B.map(sb => {
      const N = (S.nur || {})[sb.id] || {}; const vids = S.projects.filter(x => x.lesson && x.lesson.sid === sb.id);
      const done = new Set(vids.map(x => x.lesson.li)).size;
      return `<div class="card proj" data-go="#nur/${encodeURIComponent(sb.id)}" role="button"><div class="em">${N.pdf ? '📘' : '📕'}</div>
        <div class="info"><b>${esc(sb.title)}</b><small>${N.pdf ? '📄 الـ PDF موجود · ' + (N.chapters || []).length + ' فصل' : '📄 لسه مفيش PDF'} · 🎬 ${done} من ${sb.levels.length} دروس ليها فيديو</small></div><span class="arr">←</span></div>`;
    }).join('');
    bindGo(el);
  }).catch(e => { const el = $('#nsl'); if (el) el.innerHTML = `<div class="card warn"><p class="note">${esc(e.message)}</p></div>`; });
}

async function viewNurSub(sid) {
  app.innerHTML = `${header('📚 …', '#nur')}<div class="card"><p class="note">بيفتح المادة…</p></div>`; bindGo();
  let sb; try { sb = await nurSubj(sid); } catch (e) { }
  if (!/^#nur\//.test(location.hash)) return;
  if (!sb) { app.innerHTML = `${header('📚 نيرسورا', '#nur')}<div class="card warn"><p class="note">مقدرتش ألاقي المادة دي في نيرسورا (لازم نت أول مرة).</p></div>`; return bindGo(); }
  const N = NS(sid); const chs = N.chapters || [];
  const lesTitle = li => li >= 0 && sb.levels[li] ? sb.levels[li].title : '';
  const chRow = (ch, i) => {
    const parts = chParts(ch), pids = chPids(ch), Ps = parts.map(pt => getProject(pids[pt.k]));
    const stOf = (P, pt) => !P ? '' : P.fullNext ? `⏸️ اتشرح لحد صفحة ${P.fullNext - 1} من ${pt.to}` : P.sent ? '✅ متبعت لنيرسورا' : '🎬 الشرح جاهز (لسه مبعتش)';
    const anyLeft = Ps.some((P, k) => !P || P.fullNext), started = Ps.some(Boolean);
    const dup = ch.li >= 0 && chs.some(x => x !== ch && x.li === ch.li && chPids(x).some(getProject));
    const partRows = parts.length > 1 ? parts.map(pt => { const P = Ps[pt.k]; return `<div class="prow"><span class="num sm">${pt.k + 1}</span><span class="grow"><small>📼 صفحة ${pt.from}–${pt.to}${P ? ' · ' + stOf(P, pt) : ''}</small></span>${P ? `<button class="btn sm ghost" data-go="#play/${P.id}">▶️</button><button class="btn sm ghost" data-go="#edit/${P.id}">✏️</button>` : ''}</div>`; }).join('') : '';
    const one = parts.length === 1 ? Ps[0] : null;
    return `<div class="card chrow" data-ch="${ch.id}"><div class="num">${i + 1}</div><div class="info"><b>${esc(ch.title)}</b>
      <small>📄 صفحة ${ch.from}–${ch.to} (${ch.to - ch.from + 1} صفحة)${parts.length > 1 ? ' · ✂️ ' + parts.length + ' أجزاء' : ''}${ch.li >= 0 ? ' · 📚 درس ' + (ch.li + 1) + ': ' + esc(lesTitle(ch.li)) : ' · مش مربوط بدرس'}</small>
      ${one ? `<small class="st">${stOf(one, parts[0])}</small>` : ''}${dup && started ? '<small class="st">📚 الدرس ده عليه فيديوهات من فصل تاني كمان: نيرسورا بتعرضهم كلهم ورا بعض</small>' : ''}
      ${partRows}
      <div class="row chb">${anyLeft ? `<button class="btn sm" data-a="make">${started ? '⏩ كمّل' : '🎬 اعمل ' + (parts.length > 1 ? 'الأجزاء' : 'الفيديو')}</button>` : ''}${one ? `<button class="btn sm ghost" data-go="#play/${one.id}">▶️</button><button class="btn sm ghost" data-go="#edit/${one.id}">✏️</button>` : ''}
      <button class="btn sm ghost" data-a="edit">⚙️</button></div></div></div>`;
  };
  const lesRows = sb.levels.map((l, li) => {
    const vids = S.projects.filter(x => x.lesson && x.lesson.sid === sid && x.lesson.li === li).sort((x, y) => y.t - x.t);
    return `<div class="lesrow"><span class="num sm">${li + 1}</span><span class="grow">${esc(l.title)}</span>${vids.length ? vids.map(x => `<button class="btn sm ghost" data-go="#play/${x.id}" title="${esc(x.title)}">${x.sent && x.sent.key === vidKey(x.lesson) ? '✅' : '🎬'} ▶️</button>`).join('') : '<small>لسه</small>'}</div>`;
  }).join('');
  app.innerHTML = `${header('📚 ' + sb.title, '#nur')}
  <button class="btn big" id="nadd">＋ اعمل فصل فيديو</button>
  <div class="card">${N.pdf ? `<b>${nurPdfInfo(N)}</b><div class="row" style="margin-top:8px"><button class="btn sm" id="ndet">🔎 ${chs.length ? 'اعرف الفصول تاني' : 'اعرف الفصول'}</button><button class="btn sm ghost" id="nchg">🔄 غيّر الـ PDF</button></div>`
    : `<div class="drop" id="nup">📄 ارفع PDF المادة دي (مرة واحدة بس)</div><p class="note">بعد كده كل فصل تختاره من هنا، من غير ما ترفع حاجة تاني.</p>`}
    <input type="file" id="npf" accept=".pdf,application/pdf" hidden></div>
  <div class="card note-card"><p class="note" style="margin:0">📖 <b>شرح كامل مش تلخيص:</b> كل صفحة في الفصل بتتشرح بكل اللي فيها وبنفس الترتيب (٤ صفحات في كل مرة، وكلهم بيتجمّعوا في فيديو واحد).</p></div>
  <h3>الفصول بالترتيب ${chs.length ? '(' + chs.length + ')' : ''}</h3>
  ${chs.length ? chs.map(chRow).join('') : `<div class="card"><p class="note">${N.pdf ? 'دوس «🔎 اعرف الفصول» والتطبيق يقرا الكتاب ويطلّعها، أو «＋ اعمل فصل فيديو» وحدّد الصفحات بنفسك.' : 'ارفع الـ PDF الأول.'}</p></div>`}
  <h3>دروس نيرسورا</h3><div class="card lesl">${lesRows}</div>`;
  bindGo();
  const pick = () => $('#npf').click();
  if ($('#nup')) $('#nup').onclick = pick;
  if ($('#nchg')) $('#nchg').onclick = () => { if (confirm('تغيّر الـ PDF بتاع ' + sb.title + '؟\nالفيديوهات اللي اتعملت بتفضل.')) pick(); };
  $('#npf').onchange = async e => {
    const file = e.target.files[0]; e.target.value = ''; if (!file) return;
    busy.cancelled = false; busy.show('بيحفظ الـ PDF على الموبايل… 📄', file.name, null);
    try {
      const doc = await pdfDoc(file); const pages = doc.getPageCount();
      await DB.put('nurpdf_' + sid, { blob: file, name: file.name }); try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (x) { }
      N.pdf = { name: file.name, size: file.size, pages }; save(); busy.hide();
      if (S.key) await detect(); else { toast('اتحفظ ✅ (محتاج مفتاح Gemini علشان يعرف الفصول)'); render(); }
    } catch (x) { busy.hide(); errorMsg(new Error('الملف ده مش راضي يفتح كـ PDF' + (x && x.message ? ' (' + x.message + ')' : ''))); }
  };
  const detect = async () => {
    if (!S.key) { toast('محتاج المفتاح المجاني الأول'); return go('#settings'); }
    busy.cancelled = false; busy.show('بيعرف فصول الكتاب… 🔎', '', 0, true);
    try { const k = await nurDetect(sid, (t, p) => { $('#busy-t').textContent = t; busy.sub('', p); }); busy.hide(); toast(k ? 'لقيت ' + k + ' فصل ✅ راجع الصفحات' : 'ملقتش فصول واضحة، ضيفها بنفسك من «＋ اعمل فصل فيديو»', 5000); }
    catch (x) { busy.hide(); errorMsg(x); }
    render();
  };
  if ($('#ndet')) $('#ndet').onclick = detect;
  $('#nadd').onclick = () => { if (!N.pdf) { toast('ارفع الـ PDF بتاع المادة الأول'); return pick(); } chEdit(null); };
  $$('.chrow').forEach(r => {
    const ch = chs.find(x => x.id === r.dataset.ch); if (!ch) return;
    $$('[data-a]', r).forEach(b => b.onclick = () => b.dataset.a === 'edit' ? chEdit(ch) : makeDlg(ch));
  });
  // فصل جديد / تعديل فصل: اسمه + صفحاته + درسه في نيرسورا
  function chEdit(ch) {
    const nP = N.pdf ? N.pdf.pages : 999; const last = chs[chs.length - 1];
    const c = ch || { title: '', from: last ? Math.min(nP, last.to + 1) : 1, to: nP, li: -1 };
    const d = document.createElement('div'); d.className = 'ovl';
    d.innerHTML = `<div class="ovl-box" style="text-align:start"><b>${ch ? '⚙️ الفصل' : '＋ فصل جديد'}</b>
      <label class="f">اسم الفصل</label><input type="text" id="cht" value="${esc(c.title)}" placeholder="مثلاً: Chapter 3 — Shock">
      <label class="f">الصفحات في الـ PDF (من ${nP})</label><div class="row"><input type="number" id="chf" min="1" max="${nP}" value="${c.from}" class="grow"><span style="align-self:center">لـ</span><input type="number" id="cht2" min="1" max="${nP}" value="${c.to}" class="grow"></div>
      <p class="note">رقم الصفحة في ملف الـ PDF نفسه (اللي بيظهر في قارئ الـ PDF)، مش الرقم المطبوع في الكتاب.</p>
      <label class="f">📚 درسه في نيرسورا</label><select id="chl"><option value="-1">— مش مربوط بدرس —</option>${sb.levels.map((l, i) => `<option value="${i}"${c.li === i ? ' selected' : ''}>درس ${i + 1}: ${esc(l.title)}</option>`).join('')}</select>
      <div class="row" style="margin-top:12px"><button class="btn grow" data-y>${ch ? '✅ احفظ' : '✅ احفظ واعمل الفيديو'}</button>${ch ? '<button class="btn ghost" data-del>🗑️</button>' : ''}<button class="btn ghost" data-n>إلغاء</button></div></div>`;
    document.body.appendChild(d);
    const close = backClose(() => d.remove());
    $('[data-n]', d).onclick = () => { close(); d.remove(); };
    if ($('[data-del]', d)) $('[data-del]', d).onclick = () => { if (!confirm('تمسح الفصل ده من القايمة؟ (الفيديو بتاعه مش هيتمسح)')) return; N.chapters = chs.filter(x => x !== ch); save(); close(); d.remove(); render(); };
    $('[data-y]', d).onclick = () => {
      const t = $('#cht', d).value.trim(), f = parseInt($('#chf', d).value, 10), to = parseInt($('#cht2', d).value, 10), li = parseInt($('#chl', d).value, 10);
      if (!t) return toast('اكتب اسم الفصل'); if (!(f >= 1 && to >= f && to <= nP)) return toast('الصفحات مش مظبوطة (من ١ لـ ' + nP + ')');
      const x = ch || { id: uid(), pid: null }; Object.assign(x, { title: t.slice(0, 90), from: f, to, li });
      if (!ch) N.chapters = chs.concat([x]); N.chapters.sort((p, q) => p.from - q.from); save(); close(); d.remove();
      if (!ch) setTimeout(() => makeDlg(x), 350); else render(); // بعد ما الرجوع (history.back) يخلص، وإلا الشاشة الجديدة تتقفل معاه
    };
  }
  // قبل ما يبدأ: لغة + شكل + كرتون/حي + ملاحظات
  function makeDlg(ch) {
    if (!S.key) { toast('محتاج المفتاح المجاني الأول'); return go('#settings'); }
    const parts = chParts(ch), pids = chPids(ch); let pages = 0, firstLeft = null;
    parts.forEach(pt => { const Q = getProject(pids[pt.k]); if (Q && !Q.fullNext) return; const st = Q ? Q.fullNext : pt.from; pages += pt.to - st + 1; if (firstLeft == null) firstLeft = st; });
    const resume = pids.some(getProject); const P0 = { fullNext: firstLeft }; const reqs = Math.ceil(pages / 4) + parts.length - 1;
    const style = S.toon ? 'toon' : S.live ? 'live' : 'plain';
    const d = document.createElement('div'); d.className = 'ovl';
    d.innerHTML = `<div class="ovl-box" style="text-align:start"><b>🎬 ${esc(ch.title)}</b>
      <p class="note">📄 ${resume ? 'هيكمّل من صفحة ' + P0.fullNext + ' لـ ' + ch.to : 'صفحة ' + ch.from + ' لـ ' + ch.to} · ${pages} صفحة → شرح كامل لكل صفحة، فيديو حوالي ${Math.max(1, Math.round(pages * 1.3))} دقيقة${parts.length > 1 ? ' مقسومة ' + parts.length + ' فيديوهات (كل واحد حوالي ' + Math.round((ch.to - ch.from + 1) / parts.length * 1.3) + ' دقيقة)' : ''}. الكتابة ${reqs} ${reqs === 1 ? 'طلب' : 'طلبات'} لجوجل (حوالي ${Math.max(1, Math.round(reqs * 0.6))} دقيقة).</p>
      ${resume ? '' : `<label class="f">🗣️ لغة الشرح</label>${chipGroup('lang', MAIN_LANGS.map(k => [k, LANGS[k].label]), S.lang)}
      <label class="f">📐 الشكل</label>${chipGroup('shape', [['land', '▭ عرضي'], ['port', '▯ طولي']], S.shape)}
      <label class="f">🎨 الأسلوب</label>${chipGroup('style', [['plain', '📝 عادي'], ['toon', '🧸 كرتون'], ['live', '🎬 صور حقيقية']], style)}
      <label class="f">✍️ ملاحظات (اختياري)</label><textarea id="mkn" placeholder="مثلاً: اشرح المصطلحات بالإنجليزي وقول معناها بالعربي">${esc(S.nurNotes || '')}</textarea>`}
      <div class="row" style="margin-top:12px"><button class="btn grow" data-y>${resume ? '⏩ كمّل' : '✨ اشرح الفصل كله'}</button><button class="btn ghost" data-n>إلغاء</button></div></div>`;
    document.body.appendChild(d);
    const close = backClose(() => d.remove());
    bindChips(d, (k, v) => { if (k === 'style') { S.toon = v === 'toon'; S.live = v === 'live'; } else S[k] = v; save(); });
    $('[data-n]', d).onclick = () => { close(); d.remove(); };
    $('[data-y]', d).onclick = async () => {
      if ($('#mkn', d)) { S.nurNotes = $('#mkn', d).value.trim(); save(); }
      close(); d.remove();
      busy.cancelled = false; busy.show('بيشرح الفصل… ✍️', '', 0, true);
      let P = null;
      try {
        P = await nurMake(sid, ch, (t, p) => { $('#busy-t').textContent = t; busy.sub('سيب الشاشة مفتوحة · كل صفحة بتتشرح كلها', p); });
        busy.hide();
        if (!P) return render();
        if (P.fullNext || chPids(ch).length < chParts(ch).length || busy.cancelled) { toast('وقف في النص — اللي اتشرح محفوظ، دوس «⏩ كمّل»', 6000); return render(); }
        if (chParts(ch).length > 1) { toast('الفصل اتشرح كله ✨ ' + chParts(ch).length + ' أجزاء، كل جزء فيديو لوحده', 5000); return render(); }
        toast('الفصل اتشرح كله ✨ (' + P.scenes.length + ' مشهد) راجعه واعمل الفيديو', 5000); go('#edit/' + P.id);
      } catch (x) {
        busy.hide();
        errorMsg(chPids(ch).some(getProject) ? new Error(x.message + '\n\nاللي اتشرح محفوظ: دوس «⏩ كمّل» بعدين.') : x); render();
      }
    };
  }
}

function render() {
  if (player) { player.destroy(); player = null; }
  try { localStorage.setItem('fahhemny_last', location.hash); } catch (e) { } // نرجع لنفس الشاشة لو التطبيق اتقفل
  const [v, id] = location.hash.replace(/^#/, '').split('/');
  window.scrollTo(0, 0); ASK.fab();
  if (v === 'new') return viewNew();
  if (v === 'edit' && getProject(id)) return viewEdit(getProject(id));
  if (v === 'play' && getProject(id)) return viewPlay(getProject(id));
  if (v === 'settings') return viewSettings();
  if (v === 'nur') return id ? viewNurSub(decodeURIComponent(id)) : viewNur();
  if (v === 'f' && FOLD.get(id)) return viewFolder(FOLD.get(id));
  return viewHome();
}

function header(title, back = '#home') {
  return `<header class="top"><button class="icon-btn" data-go="${back}" aria-label="رجوع">→</button><h1>${esc(title)}</h1></header>`;
}
function bindGo(root = app) { $$('[data-go]', root).forEach(b => b.onclick = () => go(b.dataset.go)); }
function aboutSlot(el) { if (el && window.AhmedAbout) try { el.appendChild(AhmedAbout.card('فهّمني', { dark: matchMedia('(prefers-color-scheme: dark)').matches, version: APP.version })); } catch (e) { } }

/* ============================== 📁 الأقسام (Ahmed: «عايز واجهة كويسة… مش مادة واحدة بس، اسم التمريض لوحده لأني ممكن أزوّد أي حاجة تانية»،
   و«بيظهرلي الفيديوهات القديمة… حاسس إني متلخبط»: كانت ٤ كروت «PARTS OF SPEECH (…» والعنوان مقصوص قبل «(جزء ١ من ٧)»، فالأجزاء شكلها نسخ قديمة)
   - S.folders = [{id, name, emoji, nursora}] — أول مرة: «🩺 التمريض» (فيه قسم نيرسورا) وكل الفيديوهات القديمة جواه. P.folder = id القسم.
   - جوه القسم الفيديوهات متجمّعة: الأجزاء تحت بعض بالترتيب («الجزء ٢ من ٧»)، ولو فيه نسختين من نفس الجزء الأحدث فوق والباقي «نسخة أقدم». */
const FOLD = {
  init() {
    if (!Array.isArray(S.folders) || !S.folders.length) S.folders = [{ id: 'nurse', name: 'التمريض', emoji: '🩺', nursora: 1 }];
    const ids = new Set(S.folders.map(f => f.id)); let ch = 0;
    S.projects.forEach(p => { if (!ids.has(p.folder)) { p.folder = S.folders[0].id; ch++; } });
    if (ch) save();
  },
  get(id) { return (S.folders || []).find(f => f.id === id); },
  cur() { return FOLD.get(S.curFolder) || S.folders[0]; },
  nur() { return S.folders.find(f => f.nursora) || S.folders[0]; },
  of(P) { return FOLD.get(P.folder) || S.folders[0]; },
  list(f) { return S.projects.filter(p => (FOLD.get(p.folder) || S.folders[0]).id === f.id); }
};
/** «Parts of Speech (جزء ٢ من ٧)» → {base:'Parts of Speech', k:2, n:7} */
function titleParts(t) {
  const m = String(t || '').match(/^(.*?)\s*[(（]\s*(?:ال)?جزء\s*([0-9٠-٩]+)\s*من\s*([0-9٠-٩]+)\s*[)）]\s*$/);
  const num = x => +String(x).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  return m ? { base: m[1].trim(), k: num(m[2]), n: num(m[3]) } : { base: String(t || '').trim(), k: 0, n: 0 };
}
/** فيديوهات القسم متجمّعة: [{base, items:[{P, k, n, old}] , t}] الأحدث فوق */
function groupProjects(list) {
  const G = new Map();
  list.forEach(P => { const tp = titleParts(P.title), key = tp.base.toLowerCase() + '|' + (P.nur ? P.nur.sid + ':' + P.nur.ch : ''); if (!G.has(key)) G.set(key, { base: tp.base, items: [], t: 0 }); const g = G.get(key); g.items.push({ P, k: tp.k, n: tp.n }); g.t = Math.max(g.t, P.t || 0); });
  const out = [...G.values()];
  out.forEach(g => { g.items.sort((a, b) => (a.k - b.k) || (b.P.t - a.P.t)); const seen = new Set(); g.items.forEach(x => { const id = x.k + '/' + x.n; x.old = seen.has(id); seen.add(id); }); g.n = Math.max(0, ...g.items.map(x => x.n)); });
  return out.sort((a, b) => b.t - a.t);
}
function projState(P) { return P.fullNext ? '⏸️ لسه بيتكتب' : P.sent ? '✅ اتبعت لنيرسورا' : P.made ? '🎬 الفيديو اتعمل' : '✏️ لسه بتعدّله'; }
const fmtWhen = t => { const d = new Date(t || 0); return d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit' }); };
function projRow(x, single) {
  const P = x.P, label = x.k ? 'الجزء ' + x.k + (x.n ? ' من ' + x.n : '') : single ? '' : 'الفيديو';
  return `<div class="prow2${x.old ? ' old' : ''}"><div class="pi"><b>${x.old ? '🕘 نسخة أقدم' + (label ? ' من ' + esc(label) : '') : esc(label || '')}</b><small>${P.scenes.length} مشهد · ${projState(P)} · اتعدّل ${fmtWhen(P.t)}</small></div>
    <button class="icon-btn" data-go="#play/${P.id}" aria-label="شغّل">▶️</button><button class="icon-btn" data-go="#edit/${P.id}" aria-label="عدّل">✏️</button><button class="icon-btn" data-more="${P.id}" aria-label="اختيارات">⋯</button></div>`;
}
function groupCard(g) {
  const one = g.items.length === 1 && !g.items[0].k, P0 = g.items[0].P;
  return `<div class="card grp"><div class="gh"><div class="em">${esc((P0.scenes[0] || {}).emoji || '🎬')}</div><div class="info"><b>${esc(g.base || 'من غير عنوان')}</b>
    <small>${g.n > 1 ? g.n + ' أجزاء' : g.items.length > 1 ? g.items.length + ' فيديو' : P0.scenes.length + ' مشهد'} · ${esc((LANGS[P0.lang] || {}).label || '')}${P0.lesson ? ' · 📚 ' + esc(P0.lesson.label) : ''}</small></div></div>
    ${one ? projRow(g.items[0], true) : g.items.map(x => projRow(x)).join('')}</div>`;
}
function bindMore(root, back) {
  $$('[data-more]', root).forEach(b => b.onclick = () => {
    const P = getProject(b.dataset.more); if (!P) return;
    const d = document.createElement('div'); d.className = 'ovl'; let close = null;
    const others = S.folders.filter(f => f.id !== FOLD.of(P).id);
    d.innerHTML = `<div class="sheet card"><b style="display:block;margin-bottom:10px">${esc(P.title)}</b>
      ${others.length ? '<small class="note">📁 انقله لقسم تاني:</small><div class="row wrap" style="margin:6px 0 12px">' + others.map(f => `<button class="btn ghost sm" data-mv="${f.id}">${esc(f.emoji + ' ' + f.name)}</button>`).join('') + '</div>' : ''}
      <button class="btn ghost" data-mvnew>📁＋ اعمل قسم جديد وانقله فيه</button>
      <button class="btn danger" data-del style="margin-top:8px">🗑️ امسح الفيديو ده</button>
      <button class="btn ghost" data-x style="margin-top:8px">رجوع</button></div>`;
    document.body.appendChild(d);
    const done = () => { if (close) close(); d.remove(); };
    close = backClose(() => d.remove());
    $$('[data-mv]', d).forEach(x => x.onclick = () => { P.folder = x.dataset.mv; save(); done(); toast('اتنقل لـ ' + FOLD.get(P.folder).name); setTimeout(render, 350); });
    d.querySelector('[data-mvnew]').onclick = () => { const f = folderDlg(); if (!f) return; P.folder = f.id; save(); done(); toast('اتنقل لـ ' + f.name); setTimeout(render, 350); };
    d.querySelector('[data-del]').onclick = () => { if (!confirm('تمسح «' + P.title + '» خالص؟')) return; S.projects = S.projects.filter(x => x !== P); save(); cleanupAudio(); done(); toast('اتمسح'); setTimeout(render, 350); };
    d.querySelector('[data-x]').onclick = done; d.onclick = e => { if (e.target === d) done(); };
  });
}
/** قسم جديد (أو تعديل اسم قسم): بيرجّع القسم */
function folderDlg(f) {
  const name = prompt(f ? 'اسم القسم:' : 'اسم القسم الجديد (مثلاً: الإنجليزي، الكيمياء، الشغل):', f ? f.name : ''); if (!name || !name.trim()) return null;
  const em = prompt('إيموجي للقسم (اختياري):', f ? f.emoji : '📁') || '📁';
  if (f) { f.name = name.trim().slice(0, 40); f.emoji = [...em.trim()].slice(0, 2).join('') || '📁'; save(); return f; }
  const n = { id: uid(), name: name.trim().slice(0, 40), emoji: [...em.trim()].slice(0, 2).join('') || '📁' }; S.folders.push(n); save(); return n;
}
function viewFolder(f) {
  S.curFolder = f.id; save();
  const groups = groupProjects(FOLD.list(f));
  app.innerHTML = `<header class="top"><button class="icon-btn" data-go="#home" aria-label="رجوع">→</button><h1>${esc(f.emoji + ' ' + f.name)}</h1><button class="icon-btn" id="fren" aria-label="غيّر الاسم">✏️</button></header>
  <button class="btn big" data-go="#new">＋ فيديو جديد في ${esc(f.name)}</button>
  ${f.nursora ? `<div class="card proj nurgo" data-go="#nur" role="button" style="margin-top:12px"><div class="em">📚</div><div class="info"><b>نيرسورا: موادّك وفصولها</b><small>PDF كل مادة مرة واحدة · فيديو لكل فصل بالترتيب</small></div><span class="arr">←</span></div>` : ''}
  <h3>الفيديوهات (${FOLD.list(f).length})</h3>
  ${groups.length ? groups.map(groupCard).join('') : '<div class="card"><p class="note">مفيش فيديوهات هنا لسه. دوس «＋ فيديو جديد».</p></div>'}
  ${!groups.length && S.folders.length > 1 ? '<button class="btn danger" id="fdel">🗑️ امسح القسم ده</button>' : ''}<div style="height:90px"></div>`;
  bindGo(); bindMore(app);
  $('#fren').onclick = () => { if (folderDlg(f)) render(); };
  const fd = $('#fdel'); if (fd) fd.onclick = () => { if (!confirm('تمسح القسم «' + f.name + '»؟')) return; S.folders = S.folders.filter(x => x !== f); S.curFolder = S.folders[0].id; save(); go('#home'); };
}
function viewHome() {
  const list = S.projects.slice().sort((a, b) => b.t - a.t), last = list[0];
  app.innerHTML = `
  <header class="top"><div class="brand"><img src="icon.svg" alt=""><div><b>فهّمني</b><small>حوّل أي مادة لفيديو شرح بصوت</small></div></div>
  <button class="icon-btn" data-go="#settings" aria-label="الإعدادات">⚙️</button></header>
  ${S.key ? '' : `<div class="card warn"><b>خطوة واحدة قبل ما تبدأ 🔑</b><p class="note" style="font-size:14px">التطبيق بيستخدم ذكاء جوجل الاصطناعي (Gemini) ببلاش. محتاج تعمل مفتاح مجاني مرة واحدة بس، وبياخد دقيقة.</p><button class="btn" data-go="#settings">جهّز المفتاح المجاني</button></div>`}
  <div class="card hero"><h2>عندك درس صعب؟ 🎬</h2><p>الصق الدرس أو ارفع PDF أو صور من الكتاب، وفهّمني يكتب شرح مبسّط ويعمله فيديو بصوت حلو وترجمة.</p>
  <button class="btn big light" data-go="#new">＋ فيديو جديد</button></div>

  ${last ? `<h3>🕘 آخر فيديو اشتغلت عليه</h3>${groupCard({ base: last.title, items: [{ P: last, k: 0, n: 0 }], n: 0 })}` : ''}
  <h3>📁 أقسامي</h3>
  <div class="fgrid">${S.folders.map(f => { const L = FOLD.list(f); return `<div class="card fcard" data-go="#f/${f.id}" role="button"><div class="fe">${esc(f.emoji)}</div><b>${esc(f.name)}</b><small>${L.length} فيديو${f.nursora ? ' · 📚 نيرسورا' : ''}</small></div>`; }).join('')}
    <div class="card fcard add" id="fnew" role="button"><div class="fe">＋</div><b>قسم جديد</b><small>إنجليزي، كيمياء، شغل…</small></div></div>
  ${list.length ? '' : `<div class="card"><div class="how"><div><span>📄</span>الصق الدرس أو ارفع PDF/صور</div><div><span>✨</span>الذكاء الاصطناعي يبسّطه لمشاهد</div><div><span>🎬</span>فيديو بصوت وترجمة تنزّله</div></div></div>`}
  <div id="about"></div>`;
  bindGo(); bindMore(app); aboutSlot($('#about'));
  $('#fnew').onclick = () => { const f = folderDlg(); if (f) go('#f/' + f.id); };
}

function chipGroup(name, opts, cur) {
  return `<div class="chips" data-name="${name}">${opts.map(([v, l]) => `<button type="button" class="chip${String(v) === String(cur) ? ' on' : ''}" data-v="${v}">${esc(l)}</button>`).join('')}</div>`;
}
function bindChips(root, onChange) {
  $$('.chips', root).forEach(g => $$('.chip', g).forEach(c => c.onclick = () => { $$('.chip', g).forEach(x => x.classList.remove('on')); c.classList.add('on'); onChange(g.dataset.name, c.dataset.v); }));
}

let draftFiles = [];
function viewNew() {
  const d = S.draft || {};
  app.innerHTML = `${header('فيديو جديد', '#f/' + FOLD.cur().id)}
  <div class="card"><label class="f">📁 القسم</label><select id="nfold">${S.folders.map(f => `<option value="${f.id}"${f.id === FOLD.cur().id ? ' selected' : ''}>${esc(f.emoji + ' ' + f.name)}</option>`).join('')}<option value="+">📁＋ قسم جديد…</option></select></div>
  <div class="card">
    <label class="f">📚 المادة</label>
    <select id="nles" style="margin-bottom:8px"><option value="">📚 هات المادة من درس في نيرسورا…</option></select>
    <textarea class="big" id="txt" placeholder="الصق هنا الدرس أو الملاحظات… أو اكتب اسم الموضوع بس (مثلاً: الدورة الدموية)">${esc(d.text || '')}</textarea>
    <div class="drop" id="drop">📎 ارفع PDF أو صور من الكتاب أو ملف نص</div>
    <input type="file" id="file" multiple accept=".pdf,.txt,.md,image/*,application/pdf" hidden>
    <div class="files" id="files"></div>
    <label class="switch" id="imgopt" hidden><span>🖼️ اعرض الصور اللي رفعتها جوه الفيديو<br><small>الذكاء الاصطناعي يحط كل صورة في المشهد المناسب لها</small></span><input type="checkbox" id="showimgs"${S.showImgs === false ? '' : ' checked'}></label>
  </div>
  <div class="card">
    <label class="f">🗣️ لغة الشرح</label>${chipGroup('lang', MAIN_LANGS.map(k => [k, LANGS[k].label]), S.lang)}
    <select id="lang2" class="lang2"><option value="">🌍 لغة تانية…</option>${Object.entries(LANGS).filter(([k]) => !MAIN_LANGS.includes(k)).map(([k, v]) => `<option value="${k}"${S.lang === k ? ' selected' : ''}>${esc(v.label)}</option>`).join('')}</select>
    <p class="note" id="arnote"${isAr(S.lang) ? ' hidden' : ''}>🇪🇬 الفيديو هيتقال باللغة دي، وتحت خالص ترجمة عربي ثابتة، وفوقها الكلام اللي بيتقال.</p>
    <label class="f">⏱️ مدة الفيديو تقريبًا</label>${chipGroup('minutes', [['auto', '✨ الذكاء الاصطناعي يختار']].concat(MINUTES.map(m => [m, m === 1 ? 'دقيقة' : m === 2 ? 'دقيقتين' : m + ' دقايق'])), S.minutes)}
    <p class="note" id="mnote"${S.minutes === 'auto' ? '' : ' hidden'}>هيحدّد المدة على حسب حجم الموضوع وصعوبته: فكرة بسيطة ≈ دقيقة، درس عادي ٢–٥ دقايق، فصل كبير لحد ١٠ دقايق.</p>
    <label class="f">🎓 مستوى الشرح</label>${chipGroup('level', Object.entries(LEVELS).map(([k, v]) => [k, v[0]]), S.level)}
    <label class="f">😊 الأسلوب</label>${chipGroup('tone', Object.entries(TONES).map(([k, v]) => [k, v[0]]), S.tone)}
    <label class="f">📐 شكل الفيديو</label>${chipGroup('shape', [['land', '▭ عرضي (يوتيوب)'], ['port', '▯ طولي (ريلز/تيك توك)']], S.shape)}
    <label class="switch"><span>🧸 كرتون: شخصية بتتكلم جنب سبورة<br><small>أخف بكتير: الشخصية مرسومة جوه التطبيق (من غير نت)، بقها بيتحرك مع الصوت، والكلام في فقاعة جنبها مش فوق الصورة</small></span><input type="checkbox" id="toon"${S.toon ? ' checked' : ''}></label>
    <label class="switch"><span>🎬 شرح حي بصور ناس حقيقية<br><small>${'ممرض/ممرضة بيشرح للطلبة، ماشي مع الممرضين، وبيدخل على المريض… صورة واقعية بالذكاء الاصطناعي لكل مشهد، ببلاش'}</small></span><input type="checkbox" id="live"${S.live ? ' checked' : ''}></label>
    <div id="livewho"${S.live || S.toon ? '' : ' hidden'}>${chipGroup('liveWho', [['f', '👩‍⚕️ ممرضة'], ['m', '👨‍⚕️ ممرض']], S.liveWho || 'f')}</div>
    <label class="f">✍️ عايزه إزاي؟ (اختياري)</label>
    <textarea id="notes" placeholder="مثلاً: ركّز على الأعراض والعلاج بس، وهات أمثلة من الحياة، واختم بسؤالين">${esc(d.notes || '')}</textarea>
  </div>
  <button class="btn big" id="go">✨ اكتب الشرح</button>
  <p class="note" style="text-align:center">أو <a href="#" id="manual">اكتب المشاهد بنفسك من غير ذكاء اصطناعي</a></p>`;
  bindGo();
  bindChips(app, (k, v) => { S[k] = k === 'minutes' && v !== 'auto' ? +v : v; save(); if (k === 'minutes') $('#mnote').hidden = v !== 'auto'; if (k === 'lang') { $('#lang2').value = ''; $('#arnote').hidden = isAr(v); } });
  $('#nfold').onchange = e => { if (e.target.value === '+') { const f = folderDlg(); if (f) { S.curFolder = f.id; save(); render(); } else e.target.value = FOLD.cur().id; return; } S.curFolder = e.target.value; save(); };
  $('#lang2').onchange = e => { const v = e.target.value; if (!v) return; S.lang = v; save(); $$('.chips[data-name="lang"] .chip').forEach(c => c.classList.remove('on')); $('#arnote').hidden = isAr(v); };
  const saveDraft = () => { S.draft = { text: $('#txt').value, notes: $('#notes').value, lesson: (S.draft && S.draft.lesson) || null }; save(); };
  $('#txt').oninput = saveDraft; $('#notes').oninput = saveDraft;
  lessonSelect(d.lesson && d.lesson.key).then(({ html, ls }) => {
    const sel = $('#nles'); if (!sel) return; sel.innerHTML = html.replace('— مش لدرس معيّن —', '📚 هات المادة من درس في نيرسورا…');
    sel.onchange = async () => {
      const l = ls.find(x => x.key === sel.value);
      if (!l) { S.draft = Object.assign(S.draft || {}, { lesson: null }); save(); return; }
      $('#txt').value = await NUR.material(l.sid, l.li); saveDraft(); S.draft.lesson = { sid: l.sid, li: l.li, key: l.key, label: l.label }; save();
      toast('اتحطت معلومات الدرس ✅ والفيديو هيتربط بيه');
    };
  }).catch(() => { const sel = $('#nles'); if (sel) sel.hidden = true; });
  const showFiles = () => { $('#files').innerHTML = draftFiles.map((f, i) => `<div class="file">${/pdf/.test(f.type) ? '📄' : /image/.test(f.type) ? '🖼️' : '📝'}<span>${esc(f.name)}</span><small>${(f.size / 1048576).toFixed(1)}MB</small><button data-i="${i}">✕</button></div>`).join(''); $$('#files button').forEach(b => b.onclick = () => { draftFiles.splice(+b.dataset.i, 1); showFiles(); }); $('#imgopt').hidden = !draftFiles.some(f => /^image\//.test(f.type)); };
  $('#showimgs').onchange = e => { S.showImgs = e.target.checked; save(); };
  $('#live').onchange = e => { S.live = e.target.checked; if (S.live) { S.toon = false; $('#toon').checked = false; } save(); $('#livewho').hidden = !(S.live || S.toon); };
  $('#toon').onchange = e => { S.toon = e.target.checked; if (S.toon) { S.live = false; $('#live').checked = false; } save(); $('#livewho').hidden = !(S.live || S.toon); };
  showFiles();
  $('#drop').onclick = () => $('#file').click();
  $('#file').onchange = e => { draftFiles = draftFiles.concat(Array.from(e.target.files)); e.target.value = ''; showFiles(); };
  $('#manual').onclick = e => {
    e.preventDefault();
    const P = newProject('فيديو جديد', [cleanScene({ kind: 'title', heading: 'عنوان الفيديو', emoji: '🎬', items: [''], narration: '' }), cleanScene({ kind: 'points', heading: 'أول نقطة', emoji: '💡', items: ['', ''], narration: '' })]);
    go('#edit/' + P.id);
  };
  $('#go').onclick = async () => {
    const text = $('#txt').value.trim(); const notes = $('#notes').value.trim();
    if (!text && !draftFiles.length) return toast('الصق الدرس أو ارفع ملف الأول');
    if (!S.key) { toast('محتاج المفتاح المجاني الأول'); return go('#settings'); }
    const size = draftFiles.reduce((a, f) => a + f.size, 0);
    if (size > 18 * 1048576) return toast('الملفات أكبر من 18 ميجا. ارفع صفحات أقل أو اضغط الـ PDF');
    busy.cancelled = false; busy.show('بيقرا المادة ويكتب الشرح… ✍️', 'ده بياخد من ١٠ ثواني لدقيقة', null);
    try {
      const imgKeys = [];
      if ($('#showimgs').checked) for (const f of draftFiles) if (/^image\//.test(f.type)) { busy.sub('بيجهّز الصور…'); imgKeys.push(await saveImage(f)); }
      busy.sub('ده بياخد من ١٠ ثواني لدقيقة');
      const lessons = S.draft && S.draft.lesson ? [] : await lessonList();
      const r = await writeScript({ imgKeys, text, notes, files: draftFiles, lang: S.lang, minutes: S.minutes, level: S.level, tone: S.tone, lessons, live: !!S.live && !S.toon, toon: !!S.toon, liveWho: S.liveWho || 'f' });
      const P = newProject(r.title, r.scenes);
      if (!P.lesson && r.lesson) { P.lesson = lessonRef(r.lesson); P.lessonAI = true; save(); }
      draftFiles = []; S.draft = {}; save(); busy.hide();
      toast('الشرح جاهز ✨ راجعه وعدّل اللي انت عايزه'); go('#edit/' + P.id);
    } catch (e) { busy.hide(); errorMsg(e); }
  };
}

function newProject(title, scenes) {
  const P = { id: uid(), t: Date.now(), title, scenes, lang: S.lang, shape: S.shape, theme: S.theme, voice: defaultVoice(), vstyle: S.vstyle || '', subs: S.subs, subAr: S.subAr !== false, brand: S.brand !== false, autoSend: S.autoSend !== false, lesson: (S.draft && S.draft.lesson) || null, live: !!S.live && !S.toon, toon: !!S.toon, toonPics: S.toonPics !== false, liveWho: S.liveWho || 'f', autoClip: S.autoClip || 'some', seed: 1 + Math.floor(Math.random() * 99999) };
  P.folder = (FOLD.cur() || {}).id; S.projects.push(P); save(); return P;
}
function defaultVoice() {
  const v = S.voice || 'g:Charon';
  return v.startsWith('p:') && !NATIVE ? 'g:Charon' : v;
}

function errorMsg(e) {
  console.warn(e);
  if (e && e.status === 'cancel') return toast('اتلغى');
  const m = e && e.message ? e.message : String(e); logIt('error', m);
  alertBox(m.length > 300 ? m.slice(0, 300) + '…' : m);
}
function alertBox(msg) {
  busy.show('⚠️', '', null, false); $('#busy-t').textContent = msg; $('#busy-s').textContent = '';
  $('.busy-box .spin').style.display = 'none'; const x = $('#busy-x'); x.hidden = false; x.textContent = 'تمام';
  const close = () => { busy.hide(); $('.busy-box .spin').style.display = ''; x.textContent = 'إلغاء'; x.onclick = () => { busy.cancelled = true; busy.sub('بيلغي…'); }; };
  const unback = backClose(close); x.onclick = () => { unback(); close(); };
}

function voiceOptions(P) {
  let h = `<optgroup label="أصوات Gemini (مجانية — حد يومي)">${GVOICES.map(([v, l]) => `<option value="g:${v}"${P.voice === 'g:' + v ? ' selected' : ''}>${esc(l)} (${v})</option>`).join('')}</optgroup>`;
  if (NATIVE) {
    const L = LANGS[P.lang]; const pre = L.locale.slice(0, 2);
    const vs = nativeVoices().filter(v => (v.lang || '').toLowerCase().startsWith(pre));
    h += `<optgroup label="صوت الموبايل (من غير حد)"><option value="p:"${P.voice === 'p:' ? ' selected' : ''}>صوت الموبايل الافتراضي</option>${vs.map(v => `<option value="p:${esc(v.name)}"${P.voice === 'p:' + v.name ? ' selected' : ''}>${esc(v.name)}${v.net ? ' (محتاج نت)' : ''}</option>`).join('')}</optgroup>`;
  }
  const o = (v, l) => `<option value="${v}"${P.voice === v ? ' selected' : ''}>${l}</option>`;
  h += `<optgroup label="صوتك انت">${o('hf', '🧬 الذكاء الاصطناعي يتكلم بصوتي — ببلاش (تجريبي)')}${o(S.elVid ? 'el:' + S.elVid : 'el:', '🧬 الذكاء الاصطناعي يتكلم بصوتي — ElevenLabs (مدفوع)')}${o('rec', '🎙️ أسجّل الكلام بنفسي')}</optgroup>`;
  h += `<option value="none"${P.voice === 'none' ? ' selected' : ''}>من غير صوت (ترجمة بس)</option>`;
  return h;
}

let ETAB = 'sc'; const OPEN = new WeakSet(); // التاب المفتوح + المشاهد المفتوحة في شاشة التعديل
function viewEdit(P) {
  if (P.voice.startsWith('p:') && !NATIVE) P.voice = 'g:Charon';
  const save2 = () => { P.t = Date.now(); save(); };
  const pb = PBO(P);
  app.innerHTML = `${header('تعديل الفيديو', '#f/' + FOLD.of(P).id)}
  <div class="etabs" id="etabs"><button type="button" data-tab="sc">🎬 المشاهد</button><button type="button" data-tab="look">🎨 الشكل</button><button type="button" data-tab="voice">🎙️ الصوت</button><button type="button" data-tab="more">⚙️ نيرسورا</button></div>
  <div class="tabp" data-p="sc">
  <div class="card steps"><b>خطوات بسيطة:</b><ol><li>راجع المشاهد تحت (دوس ✏️ على أي مشهد تعدّله).</li><li>اتفرّج عليه بـ «▶️ شغّل».</li><li>لو فيه غلط اكتبه في «✨ صلّح».</li><li>دوس «🎬 اعمل الفيديو» تحت.</li></ol><small class="note">الشكل والألوان في 🎨 · الصوت في 🎙️ · اللغة ونيرسورا في ⚙️</small></div>
  <div class="card"><label class="f">📌 العنوان</label><input type="text" id="ttl" dir="auto" value="${esc(P.title)}">
    <label class="f">▶️ اتفرّج قبل ما تعمل الفيديو</label>
    <div class="row"><select id="pvsel" class="grow"></select><button class="btn ghost" id="pvgo" type="button">▶️ شغّل</button></div></div>
  <div class="aibox" style="margin-bottom:12px"><label>✨ صلّح الفيديو كله بالذكاء الاصطناعي</label><textarea id="aiall" rows="2" placeholder="اكتب المشاكل اللي شايفها (أو سيبها فاضية وهو يراجع كل المشاهد لوحده)"></textarea><button class="btn sm" id="aiallgo" type="button">✨ راجع وصلّح كل المشاهد</button></div>
  ${estSec(P) > 900 ? `<div class="card warn splitbox"><b>✂️ الفيديو ده طويل (${P.scenes.length} مشهد ≈ ${Math.round(estSec(P) / 60)} دقيقة)</b><p class="note" style="margin:4px 0 8px">فيديو بالطول ده تقيل على الموبايل وعلى حصة جوجل. قسّمه ${Math.ceil(estSec(P) / 720)} فيديوهات (كل واحد ≈ ١٢ دقيقة). الصوت اللي اتسجّل مش هيضيع${P.lesson ? '، وكل الأجزاء هتتربط بنفس الدرس في نيرسورا وتظهر ورا بعض' : ''}.</p><button class="btn sm" id="dosplit">✂️ قسّمه ${Math.ceil(estSec(P) / 720)} أجزاء</button></div>` : ''}
  <h3 id="scn">المشاهد (${P.scenes.length})</h3>
  <p class="note">دوس ✏️ على المشهد علشان تفتحه وتعدّله. «الكلام» هو اللي هيتقال بالصوت، والباقي اللي هيظهر على الشاشة.</p>
  <div id="scenes"></div>
  <div class="row"><button class="btn ghost grow" id="add">＋ مشهد جديد</button><button class="btn ghost grow" id="addimg">🖼️ مشهد صورة</button></div>
  <div class="card allbox" id="allbox" style="margin-top:14px"><b>🎬 كل المشاهد مرة واحدة</b>
    <p class="note" id="allnote"></p>
    <div class="row"><button class="btn grow" id="allimg" type="button">🎬 اعمل صور كل المشاهد</button><button class="btn grow" id="allclip" type="button">🤖 حرّك كل المشاهد</button></div>
    <p class="note">بيكمّل من مكان ما وقف: اللي اتعمل قبل كده مش بيتعاد. التحريك بياخد دقيقة أو اتنين لكل مشهد، سيب الشاشة مفتوحة.</p></div>
  </div>
  <div class="tabp" data-p="look" hidden>
  <div class="card">
    <div class="grid2" style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
      <div style="grid-column:1/-1"><label class="f">📐 الشكل</label><select id="shape"><option value="land"${P.shape !== 'port' ? ' selected' : ''}>عرضي</option><option value="port"${P.shape === 'port' ? ' selected' : ''}>طولي</option></select></div>
    </div>
    <label class="f">🎨 الألوان</label>
    <div class="swatches">${Object.entries(THEMES).map(([k, t]) => `<button class="sw${P.theme === k ? ' on' : ''}" data-th="${k}" title="${t.name}" style="background:linear-gradient(135deg,${t.bg1},${t.bg2})"></button>`).join('')}</div>
  </div>
  <div class="card"><b>🎭 شكل الشرح</b><p class="note">اختار واحد بس. لو سبتهم الاتنين مقفولين = شرايح عادية بالإيموجي والنص.</p>
    <label class="switch"><span>🧸 كرتون: شخصية بتتكلم جنب سبورة<br><small>أخف بكتير: الشخصية مرسومة جوه التطبيق (من غير نت)، بقها بيتحرك مع الصوت، والكلام في فقاعة جنبها مش فوق الصورة</small></span><input type="checkbox" id="etoon"${P.toon ? ' checked' : ''}></label>
    <div id="etoonbox"${P.toon ? '' : ' hidden'}>
      <select id="etwho"><option value="f"${P.liveWho !== 'm' ? ' selected' : ''}>👩‍⚕️ ممرضة</option><option value="m"${P.liveWho === 'm' ? ' selected' : ''}>👨‍⚕️ ممرض</option></select>
      <label class="switch"><span>🎨 رسمة كرتون على السبورة لكل مشهد<br><small>صورة صغيرة (≈ ٥٠ كيلو) بتتعمل مرة واحدة وتتحفظ. لو قفلتها: إيموجي بس، ومن غير نت خالص</small></span><input type="checkbox" id="etpics"${P.toonPics !== false ? ' checked' : ''}></label>
      <button class="btn ghost sm" id="etall" type="button" style="width:100%">🔄 كل الرسومات من جديد</button></div>
    <label class="switch"><span>🎬 شرح حي بصور ناس حقيقية<br><small>صورة واقعية لكل مشهد: ممرض/ممرضة بيشرح للطلبة، مع المرضى، في العنبر… ببلاش، وبتتعمل مرة واحدة وتتحفظ</small></span><input type="checkbox" id="elive"${P.live ? ' checked' : ''}></label>
    <div id="elivebox" class="row"${P.live ? '' : ' hidden'}><select id="elwho" class="grow"><option value="f"${P.liveWho !== 'm' ? ' selected' : ''}>👩‍⚕️ ممرضة</option><option value="m"${P.liveWho === 'm' ? ' selected' : ''}>👨‍⚕️ ممرض</option></select><button class="btn ghost sm" id="elall" type="button">🔄 كل الصور من جديد</button></div>
    <div id="eautobox"${P.live ? '' : ' hidden'}><label class="f">🤖 فهّمني يحرّك المشاهد لوحده (ببلاش، تجريبي)</label>
      <select id="eauto"><option value="some"${(P.autoClip || 'some') === 'some' ? ' selected' : ''}>أهم ٣ مشاهد (مستحسن)</option><option value="all"${P.autoClip === 'all' ? ' selected' : ''}>كل المشاهد (بياخد وقت طويل)</option><option value="off"${P.autoClip === 'off' ? ' selected' : ''}>لأ، صور بس</option></select>
      <p class="note">بيحصل لما تدوس «اعمل الفيديو»: كل مشهد بياخد دقيقة أو اتنين. الموديلات المجانية ساعات بتبقى مشغولة؛ اللي ميتحرّكش بيفضل صورة. توكن Hugging Face المجاني (الإعدادات › صوتك) بيدّي حصة أكبر.</p></div>
    <button class="btn ghost sm" id="cliphelp" type="button" style="width:100%;margin-top:6px">🎥 أو اعملها انت من Kling / Hailuo (جودة أعلى)</button>
  </div>
  <div class="card"><b>💬 الترجمة</b>
    <label class="switch"><span>💬 ترجمة مكتوبة تحت</span><input type="checkbox" id="subs"${P.subs !== false ? ' checked' : ''}></label>
    <div id="arwrap"${isAr(P.lang) ? ' hidden' : ''}>
      <label class="switch"><span>🇪🇬 ترجمة عربي ثابتة تحت<br><small>تحت خالص بالعربي، وفوقها الكلام اللي بيتقال باللغة اللي اخترتها</small></span><input type="checkbox" id="subar"${P.subAr !== false ? ' checked' : ''}></label>
      <div class="row"><button class="btn ghost sm grow" id="mkar" type="button">🇪🇬 اعمل الترجمة العربي من جديد</button></div>
    </div>
  </div>
  </div>
  <div class="tabp" data-p="voice" hidden>
  <div class="card">
    <label class="f">🎙️ الصوت</label><div class="vrow"><select id="voice">${voiceOptions(P)}</select><button class="btn sm" id="vplay" type="button">▶️ اسمع</button></div>
    <button class="btn rec" id="recbtn" type="button" style="width:100%;margin-top:8px"${P.voice === 'rec' ? '' : ' hidden'}>🎙️ سجّل الكلام بصوتك</button>
    <div class="fpbox" id="fpbox" hidden></div>
    <label class="f">🎚️ طريقة الكلام</label><select id="vstyle">${Object.entries(VSTYLES).map(([k, v]) => `<option value="${k}"${(P.vstyle || '') === k ? ' selected' : ''}>${v[0]}</option>`).join('')}</select>
    <p class="note" id="vnote"></p>
    <button class="btn ghost sm" id="revoice" type="button" style="width:100%;margin-top:6px">🔄 مشهد صوته مختلف؟ سجّل صوت كل المشاهد من جديد دلوقتي</button>
  </div>
  </div>
  <div class="tabp" data-p="more" hidden>
  <div class="card topcard">
    <label class="f">🌍 لغة الفيديو كله</label>
    <select id="lang">${Object.entries(LANGS).map(([k, v]) => `<option value="${k}"${P.lang === k ? ' selected' : ''}>${esc(v.label)}</option>`).join('')}</select>
    <p class="note">لما تغيّرها، الذكاء الاصطناعي بيحوّل كل حاجة للغة دي: العنوان والنقط والكلام اللي بيتقال وجملة النهاية${isAr(P.lang) ? '' : '، وبيعمل الترجمة العربي اللي تحت'}.</p>
    <label class="f">🔚 الكلام اللي هيتقال في الآخر</label>
    <div class="vrow"><input type="text" id="otext" dir="auto" value="${esc(pb.text)}" placeholder="مثلاً: الفيديو ده مقدّم من نيرسورا"><button class="btn sm" id="oplay2" type="button">▶️ اسمع</button></div>
    <label class="f" style="font-size:.85em">سطر صغير مكتوب تحته (اختياري)</label><input type="text" id="osub" dir="auto" value="${esc(pb.sub)}">
    <p class="note">بيظهر ويتقال في نهاية الفيديو مع لوجو نيرسورا. سيبه فاضي لو مش عايز جملة.</p>
  </div>
  <div class="card">
    <label class="switch"><span>🩺 علامة نيرسورا<br><small>لوجو متحرك في الأول، ولوجو صغير فوق طول الشرح، ونهاية «مقدّم من نيرسورا»</small></span><input type="checkbox" id="brand"${P.brand === true ? ' checked' : ''}></label>
    <div id="bopts" class="bopts"${P.brand === true ? '' : ' hidden'}></div>
    <label class="f">📚 درس نيرسورا اللي الفيديو ده بتاعه</label><select id="lesson"><option value="">بيحمّل الدروس…</option></select>
    ${P.lessonAI && P.lesson ? '<p class="note">🤖 الذكاء الاصطناعي اختار الدرس ده من المادة. غيّره لو مش هو.</p>' : ''}
    <label class="switch"><span>🚀 أول ما الفيديو يخلص ابعته لدرسه في نيرسورا لوحده<br><small>لو مفيش درس متحدد، الذكاء الاصطناعي بيعرفه</small></span><input type="checkbox" id="autosend"${P.autoSend !== false && P.autoSend != null ? ' checked' : ''}></label>
    <p class="note">لما تخلّص الفيديو وتتأكد إنه تمام، دوس «ابعته لدرس نيرسورا» ويظهر للطلبة في شاشة شرح الدرس ده.</p>
  </div>
  <button class="btn danger sm" id="del" style="margin-top:18px">🗑 امسح الفيديو ده</button>
  </div>
  <div class="sticky"><div class="in"><button class="btn big" id="make">🎬 اعمل الفيديو</button></div></div>`;
  bindGo();
  const tabGo = t => { ETAB = t; $$('#etabs [data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === t)); $$('.tabp', app).forEach(p => p.hidden = p.dataset.p !== t); };
  $$('#etabs [data-tab]').forEach(b => b.onclick = () => { tabGo(b.dataset.tab); window.scrollTo(0, 0); });
  tabGo(ETAB);
  const vnote = () => {
    $('#vnote').textContent = P.voice.startsWith('g:') ? 'دوس «▶️ اسمع» علشان تسمع الصوت بطريقة الكلام اللي مختارها قبل ما تعمل الفيديو (أول مرة لكل صوت بتاخد طلب واحد من حصة جوجل، وبعد كده بتتحفظ). صوت Gemini مجاني بس ليه عدد طلبات قليل في اليوم (الفيديو بياخد طلب لـ ٣).'
      : P.voice.startsWith('p:') ? 'صوت الموبايل: مجاني ومن غير حد ويشتغل من غير نت (لو الصوت متنزّل).'
      : P.voice === 'rec' ? 'صوتك انت: هتقرا كلام كل مشهد وتسجّله (الكلام بيظهرلك كبير زي التلبرومبتر). ببلاش ومن غير نت.'
      : P.voice.startsWith('el:') ? 'نسخة صوتك على ElevenLabs: بتقول أي كلام بصوتك. بتاخد من رصيد الحروف الشهري بتاعك (كل مشهد مرة واحدة وبعدين بيتحفظ).'
      : P.voice === 'hf' ? 'نسخة صوتك ببلاش من موديل مفتوح (تجريبي): ممكن يبقى بطيء أو مشغول، والعربي المصري مش دايمًا مظبوط. محتاج عيّنة صوتك من الإعدادات.'
      : 'الفيديو هيبقى من غير صوت، والترجمة هي اللي بتشرح.';
    const rb = $('#recbtn'); rb.hidden = P.voice !== 'rec'; fpDraw();
    if (P.voice === 'rec') recCount(P).then(n => { const t = P.scenes.filter(s => s.narration).length; rb.textContent = '🎙️ سجّل الكلام بصوتك (' + n + ' من ' + t + ' متسجّل)'; });
  };
  vnote();
  $('#ttl').oninput = e => { P.title = e.target.value; save2(); };
  $('#lang').onchange = async e => {
    const to = e.target.value, from = P.lang; if (to === from) return;
    if (!S.key) { e.target.value = from; return toast('محتاج مفتاح Gemini الأول (من الإعدادات) علشان أحوّل الفيديو للغة تانية'); }
    if (!confirm('هحوّل كل حاجة في الفيديو لـ ' + LANGS[to].label + ': العنوان والنقط والكلام اللي بيتقال وجملة النهاية' + (isAr(to) ? '' : ' + ترجمة عربي تحت') + '. أكمّل؟')) { e.target.value = from; return; }
    P.lang = to; if (P.subAr == null) P.subAr = true;
    busy.show('بيحوّل الفيديو لـ ' + LANGS[to].label + '… 🌍', '', 0, false);
    try { await aiTranslate(P, 'all'); save2(); busy.hide(); viewEdit(P); toast('اتحوّل لـ ' + LANGS[to].label + ' ✅ راجعه لو حابب'); }
    catch (err) { P.lang = from; busy.hide(); e.target.value = from; errorMsg(err); }
  };
  $('#otext').oninput = e => { P.otext = e.target.value; if (P.otext.trim() && P.brand !== true) { P.brand = true; $('#brand').checked = true; $('#bopts').hidden = false; } if (P.otext.trim() && !BO().outro) { S.bo = Object.assign(BO(), { outro: true }); drawBo(); } save2(); };
  $('#osub').oninput = e => { P.osub = e.target.value; save2(); };
  const playOutro = btn => { const b = PBO(P); const o = outroVoice(P); if (!b.text.trim()) return toast('اكتب الجملة الأول'); if (!b.say) return toast('شغّل «الجملة تتقال بالصوت» من اختيارات علامة نيرسورا'); previewVoice(btn, o.v, o.style, outroLang(P, b.text), b.text, outroKey(P)); };
  $('#oplay2').onclick = () => playOutro($('#oplay2'));
  $('#autosend').onchange = e => { P.autoSend = e.target.checked; S.autoSend = P.autoSend; save2(); };
  $('#subar').onchange = e => { P.subAr = e.target.checked; S.subAr = P.subAr; save2(); };
  const toonOff = () => { if (!P.toon) return; P.toon = false; S.toon = false; $('#etoon').checked = false; $('#etoonbox').hidden = true; };
  $('#etoon').onchange = e => {
    P.toon = S.toon = e.target.checked; $('#etoonbox').hidden = !P.toon;
    if (P.toon && P.live) { P.live = S.live = false; $('#elive').checked = false; $('#elivebox').hidden = true; $('#eautobox').hidden = true; }
    save2(); drawScenes(); if (P.toon) toast('🧸 الشخصية هتظهر في الفيديو جنب السبورة، شوفها بـ «▶️ شوف المشهد ده»', 3500);
  };
  $('#etwho').onchange = e => { P.liveWho = S.liveWho = e.target.value; save2(); };
  $('#etpics').onchange = e => { P.toonPics = S.toonPics = e.target.checked; save2(); };
  $('#etall').onclick = () => { if (!confirm('ترسم كل رسومات السبورة من جديد؟ (بتاخد نت شوية)')) return; P.seed = 1 + Math.floor(Math.random() * 99999); P.scenes.forEach(sc => { sc.toonImg = ''; sc.toonX = 0; sc.picImg = {}; }); save2(); drawScenes(); toast('هتترسم لما تدوس «اعمل الفيديو»'); };
  $('#elive').onchange = e => { if (e.target.checked) toonOff(); P.live = e.target.checked; S.live = P.live; save2(); $('#elivebox').hidden = !P.live; $('#eautobox').hidden = !P.live; drawScenes(); if (P.live) toast('صور المشاهد هتتعمل لما تدوس «اعمل الفيديو» 🎬', 3500); };
  $('#cliphelp').onclick = clipHelp;
  $('#eauto').onchange = e => { P.autoClip = e.target.value; S.autoClip = P.autoClip; save2(); };
  $('#elwho').onchange = e => { P.liveWho = e.target.value; S.liveWho = P.liveWho; save2(); toast('الصور هتتعمل من جديد بالشخصية دي لما تعمل الفيديو'); };
  $('#elall').onclick = () => { if (!confirm('تعمل كل صور المشاهد من جديد؟ (بتاخد نت ووقت)')) return; P.seed = 1 + Math.floor(Math.random() * 99999); P.scenes.forEach(sc => { sc.live = ''; sc.lives = []; sc.seedX = 0; }); save2(); drawScenes(); toast('هتتعمل لما تدوس «اعمل الفيديو»'); };
  const tr = async mode => {
    if (!S.key) return toast('محتاج مفتاح Gemini الأول (من الإعدادات)');
    busy.show(mode === 'ar' ? 'بيعمل الترجمة العربي… 🇪🇬' : 'بيترجم الفيديو لـ ' + LANGS[P.lang].label + '… 🌍', '', 0, false);
    try { await aiTranslate(P, mode); save2(); busy.hide(); viewEdit(P); toast('خلصت ✅ راجعها لو حابب'); } catch (e) { busy.hide(); errorMsg(e); }
  };
  $('#mkar').onclick = () => tr('ar');
  $('#shape').onchange = e => { P.shape = e.target.value; S.shape = P.shape; save2(); };
  $('#voice').onchange = e => { P.voice = e.target.value; if (P.voice !== 'rec') S.voice = P.voice; save2(); vnote(); };
  $('#recbtn').onclick = async () => { await recorder(P); vnote(); };
  // بصمة صوتك: الذكاء الاصطناعي بيتعلّم صوتك من عيّنة، وبعدين يقول أي كلام بيه
  async function fpDraw() {
    const box = $('#fpbox'); const clone = P.voice === 'hf' || P.voice.startsWith('el:'); box.hidden = !clone; if (!clone) return;
    const smp = await MYV.get(); const el = P.voice.startsWith('el:');
    let h = '<b>🧬 بصمة صوتك</b>';
    h += smp ? `<p class="note">✅ الذكاء الاصطناعي عنده بصمة صوتك (${Math.round(smp.sec)} ثانية). البصمة متنقّية من الدوشة.</p><div class="row"><button class="btn sm grow" id="fpai">🧪 اسمع الذكاء الاصطناعي بصوتي</button><button class="btn ghost sm grow" id="fpdn">🎚️ اسمع/نقّي البصمة</button></div><button class="btn ghost sm" id="fprec" style="margin-top:6px">🔁 سجّل البصمة من جديد</button>`
      : '<p class="note">علشان الذكاء الاصطناعي يتكلم بصوتك لازم يسمعك الأول: اقرا فقرة قصيرة (٣٠–٦٠ ثانية) مرة واحدة بس، وبعدها بيقول أي كلام في أي فيديو بصوتك.</p><button class="btn rec" id="fprec" style="width:100%">🔴 سجّل بصمة صوتي</button>';
    if (el && !S.elVid) h += `<p class="note">⚠️ ElevenLabs محتاج اشتراك مدفوع (~٥$ في الشهر) ومفتاح.</p><div class="keybox"><input type="password" id="fpkey" placeholder="ElevenLabs API key (sk_…)" value="${esc(S.elKey || '')}"><button class="btn sm" id="fpclone"${smp ? '' : ' disabled'}>🧬 اعمل النسخة</button></div><p class="note"><a href="https://elevenlabs.io/app/settings/api-keys" target="_blank" rel="noopener">هات المفتاح من هنا</a> بعد ما تشترك.</p>`;
    box.innerHTML = h;
    const ai = $('#fpai', box); if (ai) ai.onclick = () => { if (el && !S.elVid) return toast('اعمل النسخة الأول (تحت)'); $('#vplay').scrollIntoView({ block: 'center' }); $('#vplay').click(); };
    const dn = $('#fpdn', box); if (dn) dn.onclick = async () => { const raw = await MYV.rawF(); if (!raw) return; const f = await voiceCheck(raw); if (f) { await MYV.set(f, raw); if (el) { S.elVid = ''; P.voice = 'el:'; save2(); $('#voice').innerHTML = voiceOptions(P); } toast('✅ البصمة اتحدّثت'); fpDraw(); } };
    $('#fprec', box).onclick = async () => { if (await sampleRecorder()) { if (el) { S.elVid = ''; P.voice = 'el:'; save2(); $('#voice').innerHTML = voiceOptions(P); } fpDraw(); } };
    const c = $('#fpclone', box); if (c) c.onclick = async () => {
      S.elKey = $('#fpkey', box).value.trim(); save(); if (!S.elKey) return toast('الصق مفتاح ElevenLabs');
      busy.show('بيعمل نسخة من صوتك… 🧬', '', null);
      try { S.elVid = await EL.clone((await MYV.get()).blob); P.voice = 'el:' + S.elVid; save2(); busy.hide(); $('#voice').innerHTML = voiceOptions(P); toast('✅ نسخة صوتك جاهزة'); fpDraw(); } catch (e) { busy.hide(); errorMsg(e); }
    };
  }
  $('#subs').onchange = e => { P.subs = e.target.checked; S.subs = P.subs; save2(); };
  $('#brand').onchange = e => { P.brand = e.target.checked; S.brand = P.brand; save2(); $('#bopts').hidden = !P.brand; };
  $('#revoice').onclick = async () => { if (await voiceNow(P, true)) toast('✅ صوت كل المشاهد اتسجّل من جديد مع بعض بنفس النبرة', 4000); };
  $('#vstyle').onchange = e => { P.vstyle = e.target.value; S.vstyle = P.vstyle; save2(); };
  $('#vplay').onclick = async () => {
    if (P.voice === 'rec') { const sc = P.scenes.find(x => x.narration); const f = sc && await DB.get(recKey(sc)); return f ? playBuf(f) : toast('لسه مسجّلتش. دوس «🎙️ سجّل الكلام بصوتك»'); }
    if (P.voice === 'hf' || P.voice.startsWith('el:')) { const sm = SAMPLE[P.lang] || sentences((P.scenes.find(x => x.narration) || {}).narration || '').slice(0, 2).join(' ') || SAMPLE.egy; return previewVoice($('#vplay'), P.voice, '', P.lang, sm, 'prev_' + hash(audioKey({ narration: sm }, P.voice, P.lang, ''))); }
    if (SAMPLE[P.lang]) return previewVoice($('#vplay'), P.voice, P.vstyle || '', P.lang);
    const sc = P.scenes.find(x => (x.narration || '').trim()); if (!sc) return toast('اكتب كلام في أول مشهد الأول علشان أسمّعهولك');
    const tx = sentences(sc.narration).slice(0, 2).join(' ').slice(0, 220);
    previewVoice($('#vplay'), P.voice, P.vstyle || '', P.lang, tx, 'prev_' + hash('v3|' + P.voice + '#' + (P.vstyle || '') + '|' + P.lang + '|' + tx));
  };
  const drawBo = () => {
    const b = BO(); const box2 = $('#bopts');
    const ov = `<option value="same"${b.voice === 'same' ? ' selected' : ''}>نفس صوت الشرح</option>` + GVOICES.map(([v, l]) => `<option value="g:${v}"${b.voice === 'g:' + v ? ' selected' : ''}>${esc(l)} (${v})</option>`).join('') +
      (NATIVE ? `<option value="p:"${b.voice === 'p:' ? ' selected' : ''}>صوت الموبايل</option>` : '');
    box2.innerHTML = `<small class="note">الاختيارات دي بتتحفظ لكل الفيديوهات الجاية.</small>
      <label class="switch"><span>🎬 مقدمة باللوجو المتحرك</span><input type="checkbox" data-b="intro"${b.intro ? ' checked' : ''}></label>
      <label class="switch"><span>🔝 لوجو صغير فوق طول الشرح</span><input type="checkbox" data-b="mark"${b.mark ? ' checked' : ''}></label>
      <label class="switch"><span>🏁 نهاية باللوجو</span><input type="checkbox" data-b="outro"${b.outro ? ' checked' : ''}></label>
      <div${b.outro ? '' : ' hidden'}>
        <small class="note">جملة النهاية نفسها بتتكتب فوق في «🔚 الكلام اللي هيتقال في الآخر».</small>
        <label class="switch"><span>🗣️ الجملة تتقال بالصوت</span><input type="checkbox" data-b="say"${b.say ? ' checked' : ''}></label>
        <div class="grid2"${b.say ? '' : ' hidden'}><div><label>صوت الجملة</label><select data-b="voice">${ov}</select></div>
        <div><label>طريقة الكلام</label><select data-b="style">${Object.entries(VSTYLES).map(([k, v]) => `<option value="${k}"${b.style === k ? ' selected' : ''}>${v[0]}</option>`).join('')}</select></div></div>
        <button class="btn sm ghost" id="oplay" type="button"${b.say ? '' : ' hidden'}>▶️ اسمع جملة النهاية</button>
      </div>`;
    $$('[data-b]', box2).forEach(inp => inp.onchange = () => {
      const k = inp.dataset.b; S.bo = Object.assign(BO(), { [k]: inp.type === 'checkbox' ? inp.checked : inp.value }); save2();
      if (inp.type === 'checkbox' || inp.tagName === 'SELECT') drawBo();
    });
  };
  drawBo();
  $('#bopts').addEventListener('click', e => {
    if (e.target.id !== 'oplay') return; playOutro(e.target);
  });
  lessonSelect(P.lesson && P.lesson.key).then(({ html, ls }) => {
    const sel = $('#lesson'); if (!sel) return; sel.innerHTML = html;
    sel.onchange = () => { const l = ls.find(x => x.key === sel.value); const part = P.lesson && P.lesson.part; P.lesson = lessonRef(l && part ? Object.assign({}, l, { part }) : l); P.lessonAI = false; save2(); };
  }).catch(() => { const sel = $('#lesson'); if (sel) sel.innerHTML = '<option value="">مقدرتش أجيب الدروس (محتاج نت)</option>'; });
  $$('.sw').forEach(b => b.onclick = () => { $$('.sw').forEach(x => x.classList.remove('on')); b.classList.add('on'); P.theme = b.dataset.th; S.theme = P.theme; save2(); });

  const box = $('#scenes');
  const drawScenes = () => {
    box.innerHTML = P.scenes.map((sc, i) => sceneCard(sc, i, P.scenes.length, !isAr(P.lang), P.live, P)).join('');
    $$('.scene', box).forEach(card => {
      const i = +card.dataset.i, sc = P.scenes[i];
      $$('input[data-k],textarea[data-k]', card).forEach(x => { if (x.dataset.k !== 'ar') x.dir = 'auto'; });
      $$('[data-k]', card).forEach(inp => inp.oninput = inp.onchange = () => {
        const k = inp.dataset.k; let v = inp.value;
        if (k === 'items') { sc.items = v.split('\n').map(x => x.trim()).filter(Boolean); }
        else if (k === 'ar') { sc.ar = v.split('\n').map(x => x.trim()).filter(Boolean); }
        else if (k === 'shots') { sc.shots = v.split('\n').map(x => x.trim()).filter(Boolean).slice(0, 6); sc.shot = sc.shots[0] || ''; }
        else if (k === 'answer') sc.answer = clamp((parseInt(v, 10) || 1) - 1, 0, 9);
        else sc[k] = v;
        if (k === 'place') sc.placeUser = !!v; if (k === 'toon') sc.toonUser = 1;
        if (k === 'kind' || k === 'place') { save2(); drawScenes(); return; }
        save2();
      });
      const fxNow = () => cuesOf(sc).map(c => Object.assign({ say: c.say || '', fx: c.fx }, c.fx === 'other' ? { emoji: c.emoji, label: c.label } : {}));
      $$('[data-fxdel]', card).forEach(b => b.onclick = () => { const a = fxNow(); a.splice(+b.dataset.fxdel, 1); sc.cues = a; sc.cuesSet = 1; sc.actFor = actKey(sc); if (!a.length) sc.cuesNone = 1; save2(); drawScenes(); });
      const fa = card.querySelector('[data-fxadd]'); if (fa) fa.onchange = () => { if (!fa.value) return; const a = fxNow().filter(c => c.fx !== fa.value); a.push({ say: '', fx: fa.value }); sc.cues = a; sc.cuesSet = 1; sc.actFor = actKey(sc); delete sc.cuesNone; save2(); drawScenes(); };
      $$('[data-picdel]', card).forEach(b => b.onclick = () => { sc.pics = (sc.pics || []).filter((x, j) => j !== +b.dataset.picdel); sc.picsUser = 1; sc.picsAsked = 1; save2(); drawScenes(); });
      $$('[data-act]', card).forEach(b => b.onclick = async () => {
        const a = b.dataset.act;
        if (a === 'open') { const o = !OPEN.has(sc); if (o) { OPEN.add(sc); ASK.focus = P.scenes.indexOf(sc); } else OPEN.delete(sc); card.classList.toggle('closed', !o); card.querySelector('.tg').textContent = o ? '▲' : '✏️'; return; }
        if (a === 'aifix') {
          const req = card.querySelector('.aifix').value.trim() || 'راجع المشهد ده كويس وصلّح أي حاجة غلط أو مش متناسقة مع الكلام';
          if (!S.key) return toast('محتاج مفتاح Gemini من الإعدادات');
          busy.cancelled = false; busy.show('الذكاء الاصطناعي بيراجع ويصلّح المشهد ' + (i + 1) + '… ✨', '', null, true);
          try { const r = await aiFixScene(P, i, req); busy.hide(); save2(); drawScenes();
            fixReport(r.changed.length ? '✅ المشهد ' + (i + 1) + ' اتصلّح' : 'ℹ️ مفيش حاجة اتغيّرت في المشهد ' + (i + 1), r.changed.length ? 'اتغيّر: ' + r.changed.join('، ') + ' — شوفه بـ «▶️ شوف المشهد ده»' : 'اكتب بالتفصيل إيه الغلط اللي شايفه (مثلاً: المريض المفروض راجل كبير، الرعشة مش موجودة في الكلام…)', r.note); }
          catch (e) { busy.hide(); if (!e || e.status !== 'cancel') errorMsg(e); }
          return;
        }
        if (a === 'img') { const f = await pickImage(); if (!f) return; busy.show('بيحفظ الصورة…'); try { sc.img = await saveImage(f); } catch (e) { busy.hide(); return toast('الصورة دي مش راضية تفتح'); } busy.hide(); save2(); drawScenes(); return; }
        if (a === 'fxauto') { // Ahmed: «أنا بتكلم مع AI مش حد حافظ»: الذكاء الاصطناعي بيقرا الكلام كله ويمثّل كل اللي فيه، والكلمات بس لو مفيش مفتاح
          const have = new Set(cuesOf(sc).map(fxName));
          if (!S.key) { const cur = fxNow(), add = cuesOf(Object.assign({}, sc, { cues: [], cuesNone: 0 })).filter(c => !have.has(fxName(c))).map(c => ({ say: c.say || '', fx: c.fx }));
            if (!add.length) return toast('مفيش حاجات تانية واضحة في الكلام (حط مفتاح Gemini علشان الذكاء الاصطناعي يقرا الكلام)', 4000);
            sc.cues = cur.concat(add); sc.cuesSet = 1; sc.actFor = actKey(sc); delete sc.cuesNone; save2(); drawScenes(); return toast('✨ اتزوّد: ' + add.map(fxName).join('، '), 3500); }
          busy.cancelled = false; busy.show('الذكاء الاصطناعي بيقرا كلام المشهد ويمثّل كل اللي فيه… 🎬', '', null, true);
          try { await aiFixScene(P, i, 'Read the narration like a film director and set cues to act out EVERYTHING it says happens to or is done for the patient (signs, tests, measurements, treatments), in the same order. Keep good cues that are already there. Do not change the narration, heading or items.');
            busy.hide(); save2(); drawScenes(); const now = cuesOf(sc), nw = now.filter(c => !have.has(fxName(c)));
            toast(nw.length ? '🎬 اتزوّد: ' + nw.map(fxName).join('، ') : '✅ كل اللي في الكلام بيتمثّل: ' + now.map(fxName).join('، '), 5000); }
          catch (e) { busy.hide(); if (!e || e.status !== 'cancel') errorMsg(e); }
          return;
        }
        if (a === 'voice') { actx(); const has = !!(await DB.get(audioKey(sc, P.voice, P.lang, P.vstyle || '')));
          if (has || await voiceNow(P, false)) { try { await previewScene(P, i); } catch (e) { errorMsg(e); } } return; }
        if (a === 'pview') { try { await previewScene(P, i); } catch (e) { errorMsg(e); } return; }
        if (a === 'autoclip') {
          busy.cancelled = false; busy.show('بيحرّك المشهد ' + (i + 1) + '… 🎥', 'ممكن ياخد كام دقيقة، سيب الشاشة مفتوحة', null, true);
          try { NATIVE && NATIVE.keepOn && NATIVE.keepOn(true); } catch (e) { }
          try { VID.bad.clear(); const ok = await VID.one(P, sc, i, t => busy.sub(t)); busy.hide(); if (ok) toast('المشهد بقى متحرك ✅'); else toast('الموديلات المجانية مشغولة دلوقتي. جرّب كمان شوية، أو حط توكن Hugging Face في الإعدادات', 5000); save2(); drawScenes(); }
          catch (e) { busy.hide(); if (!e || e.status !== 'cancel') errorMsg(e); }
          finally { try { NATIVE && NATIVE.keepOn && NATIVE.keepOn(false); } catch (e) { } }
          return;
        }
        if (a === 'cprompt') {
          if (shotsOf(sc).filter(Boolean).length < needShots(P, sc)) { busy.cancelled = false; busy.show('بيكتب وصف اللقطات…', '', null, true); try { await LIVE.shots(P); save2(); } catch (e) { } busy.hide(); }
          const n = shotsOf(sc).length; const tx = n > 1 ? shotsOf(sc).map((x, k) => '— لقطة ' + (k + 1) + ' من ' + n + (k ? ' (ابدأها من آخر فريم في اللقطة ' + k + ')' : ' (ابدأها من صورة المشهد)') + ':\n' + LIVE.clipPrompt(P, sc, i, k)).join('\n\n') : LIVE.clipPrompt(P, sc, i);
          try { await navigator.clipboard.writeText(tx); toast('اتنسخ ✅ الصقه في Kling أو Hailuo'); } catch (e) { window.prompt('انسخ الوصف ده:', tx); }
          return;
        }
        if (a === 'dlimg') { const bl = await DB.get(livesOf(sc)[0], 'img'); if (!bl) return toast('اعمل الصورة الأول'); const url = URL.createObjectURL(bl); const l = document.createElement('a'); l.href = url; l.download = 'fahhemny-scene-' + (i + 1) + '.jpg'; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); toast('الصورة نزلت ✅'); return; }
        if (a === 'clip') {
          const f = await pickFile('video/*'); if (!f) return; if (f.size > 80 * 1048576) return toast('المقطع كبير أوي (أكتر من 80 ميجا). نزّله بجودة أقل');
          const C = clipsOf(sc), n = Math.max(1, shotsOf(sc).length); let k = 0; while (k < n && C[k]) k++;
          if (k >= n) { if (!confirm('كل اللقطات ليها مقاطع. تشيلهم وتحط ده الأول؟')) return; sc.clips = []; sc.clip = ''; k = 0; }
          const k2 = 'clip_' + uid(); await DB.put(k2, f, 'img'); setShotArr(sc, 'clips', k, k2); save2(); drawScenes();
          toast(n > 1 ? 'المقطع اتحط للقطة ' + (k + 1) + ' من ' + n + ' ✅' + (k + 1 < n ? ' ارفع اللي بعده' : '') : 'المقطع اتحط ✅'); return;
        }
        if (a === 'noclip') { sc.clips = []; sc.clip = ''; sc.clipAI = 0; save2(); drawScenes(); return; }
        if (a === 'notoon') { sc.toonImg = ''; sc.noPic = 1; save2(); drawScenes(); toast('اتشالت الرسمة، والكلام هياخد السبورة كلها'); return; }
        if (a === 'retoon') {
          delete sc.noPic; delete sc.toonNone;
          busy.cancelled = false; busy.show('بيرسم رسمة المشهد ' + (i + 1) + '… 🎨', 'ممكن تاخد دقيقة', null, true);
          try { if (!sc.toon) await TOON.describe(P); if (!sc.toon) { busy.hide(); return toast('اكتب الرسمة اللي عايزها في الخانة الأول'); }
            const ok = await TOON.one(P, sc, i, !!sc.toonImg); busy.hide(); if (!ok) toast('الرسمة مطلعتش دلوقتي، جرّب كمان شوية', 4000); else { P.toonPics = true; } save2(); drawScenes(); }
          catch (e) { busy.hide(); if (!e || e.status !== 'cancel') errorMsg(e); }
          return;
        }
        if (a === 'relive') {
          busy.cancelled = false; busy.show('بيعمل صورة المشهد ' + (i + 1) + '… 🎬', 'ممكن تاخد دقيقة', null, true);
          try { await LIVE.shots(P); const again = !!livesOf(sc)[0], n = shotsOf(sc).length; let ok = 0;
            for (let k = 0; k < n; k++) { if (n > 1) busy.sub('صورة ' + (k + 1) + ' من ' + n, k / n); if (await LIVE.one(P, sc, i, again && !k, k)) ok++; else if (!again) break; }
            busy.hide(); if (ok < n) toast('اتعمل ' + ok + ' من ' + n + ' صور، جرّب كمان شوية', 4000); save2(); drawScenes(); }
          catch (e) { busy.hide(); if (!e || e.status !== 'cancel') errorMsg(e); }
          return;
        }
        if (a === 'noimg') { sc.img = ''; if (sc.kind === 'image') sc.kind = 'points'; save2(); drawScenes(); return; }
        if (a === 'up' && i > 0) [P.scenes[i - 1], P.scenes[i]] = [P.scenes[i], P.scenes[i - 1]];
        if (a === 'down' && i < P.scenes.length - 1) [P.scenes[i + 1], P.scenes[i]] = [P.scenes[i], P.scenes[i + 1]];
        if (a === 'del') { if (P.scenes.length < 2) return toast('لازم يفضل مشهد واحد على الأقل'); if (!confirm('تمسح المشهد ده؟')) return; P.scenes.splice(i, 1); }
        save2(); drawScenes();
      });
    });
    $('#scn').textContent = 'المشاهد (' + P.scenes.length + ')';
    const sh = P.scenes.filter(x => !(x.kind === 'image' && x.img)), nShot = sh.reduce((a, x) => a + Math.max(1, shotsOf(x).length), 0);
    const nImg = sh.reduce((a, x) => a + livesOf(x).filter(Boolean).length, 0), nClip = sh.reduce((a, x) => a + clipsOf(x).filter(Boolean).length, 0);
    const ps = $('#pvsel'), old = ps.value; ps.innerHTML = '<option value="all">▶️ شغّل الكل (كل المشاهد ورا بعض)</option>' + P.scenes.map((x, k) => `<option value="${k}">▶️ المشهد ${k + 1}: ${esc((x.heading || '').slice(0, 30))}${clipsDone(x) ? ' 🎥' : clipsOf(x).some(Boolean) ? ' 🎥…' : livesOf(x)[0] && P.live ? ' 🖼️' : ''}</option>`).join(''); if (old === 'all' || (old && +old < P.scenes.length)) ps.value = old;
    $('#allbox').hidden = !(P.live && !P.toon);
    $('#allnote').textContent = '🎞️ ' + nShot + ' لقطة · 🖼️ ' + nImg + ' ليهم صورة · 🎥 ' + nClip + ' متحرّكين';
    $$('img[data-thumb]', box).forEach(async im => { const b = await DB.get(im.dataset.thumb, 'img'); if (b) im.src = URL.createObjectURL(b); });
  };
  drawScenes();
  const liveOn = () => { if (P.live) return; toonOff(); P.live = true; S.live = true; save2(); $('#elive').checked = true; $('#elivebox').hidden = false; $('#eautobox').hidden = false; };
  $('#aiallgo').onclick = async () => {
    if (!S.key) return toast('محتاج مفتاح Gemini من الإعدادات');
    busy.cancelled = false; busy.show('الذكاء الاصطناعي بيراجع كل المشاهد… ✨', 'كل كام مشهد في طلب، وكل دفعة بتتحفظ', 0, true);
    try { NATIVE && NATIVE.keepOn && NATIVE.keepOn(true); } catch (e) { }
    if (P.fixRun) delete P.fixRun.stop;
    try { const r = await aiFixAll(P, $('#aiall').value.trim(), (a, n) => busy.sub('بيراجع من المشهد ' + (a + 1) + ' (من ' + n + ')', a / n)); busy.hide(); save2(); drawScenes();
      fixReport(r.bad ? '⚠️ الرد جه ناقص، محدش اتغيّر' : r.changed ? '✅ اتصلّح ' + r.changed + ' مشهد' : 'ℹ️ مفيش حاجة اتغيّرت', r.changed ? 'شوفهم بـ «▶️ شغّل الكل» فوق' : r.bad ? 'جرّب تاني' : 'اكتب المشاكل بالتفصيل (رقم المشهد وإيه الغلط)', r.note); }
    catch (e) { busy.hide(); if (!e || e.status !== 'cancel') errorMsg(e); else if (P.fixRun) { P.fixRun.stop = 1; save(); } }
    finally { try { NATIVE && NATIVE.keepOn && NATIVE.keepOn(false); } catch (e) { } }
  };
  // التطبيق اتقفل في نص «راجع وصلّح»؟ أول ما يفتح الفيديو ده يكمّل لوحده (إلا لو كان داس «إلغاء»)
  if (P.fixRun && P.fixRun.n === P.scenes.length && (P.fixRun.at || 0) < P.scenes.length && S.key && !P.fixRun.stop) {
    setTimeout(() => { if (!document.body.contains($('#aiallgo')) || !$('#busy').hidden) return; $('#aiall').value = P.fixRun.q || ''; toast('بيكمّل «راجع وصلّح» من المشهد ' + ((P.fixRun.at || 0) + 1) + ' ✨'); $('#aiallgo').click(); }, 1500);
  }
  $('#pvgo').onclick = async () => { const v = $('#pvsel').value; try { if (v === 'all') await previewAll(P); else await previewScene(P, +v || 0); } catch (e) { errorMsg(e); } };
  $('#allimg').onclick = async () => {
    liveOn(); busy.cancelled = false; busy.show('بيعمل صور كل المشاهد… 🎬', '', 0, true);
    try { const r = await LIVE.make(P, (n, m) => busy.sub('صورة ' + n + ' من ' + m, (n - 1) / m)); busy.hide(); save2(); drawScenes();
      toast(!r.need ? 'كل المشاهد ليها صور خلاص ✅' : r.ok === r.need ? '✅ اتعملت ' + r.ok + ' صورة' : 'اتعمل ' + r.ok + ' من ' + r.need + '. دوس تاني يكمّل الباقي', 4000); }
    catch (e) { busy.hide(); save2(); drawScenes(); if (!e || e.status !== 'cancel') errorMsg(e); }
  };
  $('#allclip').onclick = async () => {
    liveOn(); const idx = VID.pick(P, 'all'); if (!idx.length) return toast('كل المشاهد متحرّكة خلاص ✅');
    busy.cancelled = false; busy.show('بيحرّك كل المشاهد… 🎥', '', 0, true); try { NATIVE && NATIVE.keepOn && NATIVE.keepOn(true); } catch (e) { }
    let ok = 0;
    try {
      for (let n = 0; n < idx.length; n++) { // كل مشهد بيلف على كل الموديلات من جديد
        const i = idx[n]; VID.bad.clear();
        if (await VID.one(P, P.scenes[i], i, t => busy.sub('مشهد ' + (i + 1) + ' (' + (n + 1) + ' من ' + idx.length + '): ' + t, n / idx.length))) ok++;
        save2();
      }
      busy.hide(); toast(ok === idx.length ? '✅ كل المشاهد اتحرّكت' : 'اتحرّك ' + ok + ' من ' + idx.length + '. الموديلات المجانية كانت مشغولة، دوس تاني يكمّل الباقي', 5000);
    } catch (e) { busy.hide(); if (!e || e.status !== 'cancel') errorMsg(e); else toast('وقف. اتحرّك ' + ok + ' مشهد، ودوس تاني يكمّل'); }
    finally { try { NATIVE && NATIVE.keepOn && NATIVE.keepOn(false); } catch (e) { } save2(); drawScenes(); }
  };
  $('#add').onclick = () => { { const ns = cleanScene({ kind: 'points', heading: '', emoji: '💡', items: [], narration: '' }); OPEN.add(ns); P.scenes.push(ns); } save2(); drawScenes(); setTimeout(() => box.lastElementChild.scrollIntoView({ behavior: 'smooth' }), 50); };
  $('#addimg').onclick = async () => {
    const f = await pickImage(); if (!f) return; busy.show('بيحفظ الصورة…');
    try { const key = await saveImage(f); P.scenes.push(cleanScene({ kind: 'image', heading: '', emoji: '🖼️', items: [], narration: '', img: key })); } catch (e) { busy.hide(); return toast('الصورة دي مش راضية تفتح'); }
    busy.hide(); save2(); drawScenes(); setTimeout(() => box.lastElementChild.scrollIntoView({ behavior: 'smooth' }), 50); toast('اكتب الكلام اللي هيتقال على الصورة');
  };
  if ($('#dosplit')) $('#dosplit').onclick = () => {
    const n = Math.ceil(estSec(P) / 720); if (!confirm('تقسم «' + P.title + '» لـ ' + n + ' فيديوهات؟')) return;
    const out = splitProject(P); MEM && delete MEM[P.id]; toast('اتقسم ' + out.length + ' فيديوهات ✂️ ده الجزء الأول، والباقي في «فيديوهاتي»', 6000); render();
  };
  $('#del').onclick = () => { if (!confirm('تمسح الفيديو ده خالص؟')) return; const f = FOLD.of(P); S.projects = S.projects.filter(x => x !== P); save(); cleanupAudio(); go('#f/' + f.id); };
  $('#make').onclick = () => makeVideo(P);
}

function sceneCard(sc, i, n, showAr, live, P) {
  const k = sc.kind;
  const itemsLabel = { image: 'حاجات تلاحظها في الصورة (اختياري، كل واحدة في سطر)', compare: 'الصفوف (كل سطر: الناحية الأولى || الناحية التانية)', quiz: 'الاختيارات (كل اختيار في سطر)', title: 'جملة تحت العنوان', definition: 'ملاحظات (اختياري، كل واحدة في سطر)', number: 'ملاحظات (اختياري)', example: 'سطور إضافية (اختياري)' }[k] || 'النقط (كل نقطة في سطر)';
  const headLabel = { image: 'التعليق على الصورة', title: 'عنوان الفيديو', definition: 'المصطلح', number: 'الرقم ده معناه إيه', quiz: 'السؤال' }[k] || 'العنوان';
  const valLabel = { definition: 'التعريف', number: 'الرقم (مثلاً 37°C)', example: 'المثال' }[k];
  const op = OPEN.has(sc), snip = String(sc.narration || '').replace(/\s+/g, ' ').trim();
  return `<div class="card scene${op ? '' : ' closed'}" data-i="${i}">
    <div class="sh"><span class="num">${i + 1}</span><input class="emo" data-k="emoji" value="${esc(sc.emoji)}" aria-label="إيموجي">
      <select data-k="kind">${Object.entries(KINDS).map(([v, l]) => `<option value="${v}"${v === k ? ' selected' : ''}>${l}</option>`).join('')}</select>
      <div class="tools"><button data-act="up" aria-label="لفوق">↑</button><button data-act="down" aria-label="لتحت">↓</button><button data-act="del" aria-label="امسح">🗑</button><button class="tg" data-act="open" aria-label="عدّل">${op ? '▲' : '✏️'}</button></div></div>
    <div class="ssum"><div class="sst" data-act="open"><b>${esc(sc.heading || 'من غير عنوان')}</b><span>${esc(snip.length > 110 ? snip.slice(0, 110) + '…' : snip || 'مفيش كلام لسه')}</span>${P && P.toon && placeOf(sc) === 'room' ? `<span class="sfx">🛏️ ${cuesOf(sc).map(c => fxName(c)).join(' · ') || 'أوضة المريض'}</span>` : ''}</div>
      <div class="row"><button class="btn ghost sm grow" data-act="pview">▶️ شوف المشهد</button><button class="btn sm grow" data-act="open">✏️ عدّل</button></div></div>
    <div class="sbody">
    <label>${headLabel}</label><input type="text" data-k="heading" value="${esc(sc.heading)}">
    <label>🎙️ الكلام (اللي هيتقال بالصوت)</label><textarea class="nar" data-k="narration">${esc(sc.narration)}</textarea>
    ${P && P.voice !== 'none' && P.voice !== 'rec' ? '<div class="imgrow"><button class="btn ghost sm" data-act="voice">🔊 اسمع صوت المشهد ده / ظبّطه</button></div>' : ''}
    ${k === 'compare' ? `<div class="grid2"><div><label>الناحية الأولى</label><input type="text" data-k="left" value="${esc(sc.left)}"></div><div><label>الناحية التانية</label><input type="text" data-k="right" value="${esc(sc.right)}"></div></div>` : ''}
    ${valLabel ? `<label>${valLabel}</label><input type="text" data-k="value" value="${esc(sc.value)}">` : ''}
    <label>${itemsLabel}</label><textarea data-k="items" rows="${Math.max(2, sc.items.length + 1)}">${esc(sc.items.join('\n'))}</textarea>
    ${k === 'quiz' ? `<label>رقم الإجابة الصح</label><input type="number" min="1" max="6" data-k="answer" value="${sc.answer + 1}">` : ''}
    <label>🖼️ صورة المشهد ${k === 'image' ? '' : '(اختياري، بتظهر مكان الإيموجي)'}</label>
    <div class="imgrow">${sc.img ? `<img class="thumb" data-thumb="${esc(sc.img)}" alt="">` : ''}<button class="btn ghost sm" data-act="img">${sc.img ? '🔄 غيّر الصورة' : '＋ حط صورة'}</button>${sc.img ? '<button class="btn danger sm" data-act="noimg">✕ شيلها</button>' : ''}</div>
    ${P && P.toon && !/title|quiz|summary|compare/.test(k) && !(k === 'image' && sc.img) ? `<label>🎭 المشهد ده</label><select data-k="place"><option value=""${sc.place ? '' : ' selected'}>✨ تلقائي (${placeOf(Object.assign({}, sc, { place: '' })) === 'room' ? 'أوضة مريض' : 'سبورة'})</option><option value="room"${sc.place === 'room' ? ' selected' : ''}>🛏️ أوضة مريض: الأعراض بتحصل قدامك</option><option value="board"${sc.place === 'board' ? ' selected' : ''}>🧑‍🏫 سبورة</option></select>
    ${placeOf(sc) === 'room' ? `<small class="note">🛏️ هيحصل بالترتيب مع الكلام (دوس ✕ تشيل، أو زوّد من القايمة):</small>
    <div class="fxrow">${cuesOf(sc).map((c, j) => `<span class="fxc">${esc(fxName(c))}<button type="button" data-fxdel="${j}" aria-label="شيل">✕</button></span>`).join('') || '<small class="note">المريض على السرير بس</small>'}<select data-fxadd><option value="">➕ زوّد حاجة تحصل…</option>${Object.entries(FX).map(([k2, v]) => `<option value="${k2}">${v}</option>`).join('')}</select><button type="button" class="btn ghost sm" data-act="fxauto">🎬 خلّي الذكاء الاصطناعي يقرا الكلام ويمثّله</button></div>` : ''}` : ''}
    ${P && P.toon && k !== 'title' && placeOf(sc) !== 'room' && !(k === 'image' && sc.img) ? `<label>🎨 الرسمة اللي على السبورة (بالإنجليزي أحسن)</label><textarea data-k="toon" rows="2" placeholder="a cartoon arm with a blood pressure cuff just above the elbow">${esc(sc.toon || '')}</textarea>
    <div class="imgrow">${sc.toonImg && !sc.noPic ? `<img class="thumb" data-thumb="${esc(sc.toonImg)}" alt="">${sc.toonBad ? '<small class="note">⚠️ الرسمة دي مش واضحة ومش هتظهر، هتترسم تاني لما تدوس «اعمل الفيديو» (أو دوس «🔄 رسمة تانية»)</small>' : ''}` : `<small class="note">${sc.noPic || sc.toonNone ? '🚫 من غير رسمة: الإيموجي والكلام بس' : P.toonPics === false ? 'الرسومات مقفولة: هيظهر الإيموجي' : 'الرسمة هتتعمل لما تدوس «اعمل الفيديو»'}</small>`}<button class="btn ghost sm" data-act="retoon">${sc.toonImg && !sc.noPic ? '🔄 رسمة تانية' : '🎨 ارسمها دلوقتي'}</button>${sc.toonImg && !sc.noPic ? '<button class="btn danger sm" data-act="notoon">✕ شيلها</button>' : ''}</div>${(sc.pics || []).length && !sc.noPic ? `<small class="note">🔁 الرسمة بتتغيّر مع الكلام:</small><div class="picrow">${sc.pics.map((x, j) => { const key = (sc.picImg || {})[hash(TOON.prompt({ toon: x.toon }))]; return `<span class="picc">${key ? `<img class="thumb" data-thumb="${esc(key)}" alt="">` : '<i>🎨</i>'}<small>لما يقول «${esc(x.say || '…')}»<br><em>${esc(x.toon)}</em></small><button type="button" data-picdel="${j}" aria-label="شيل">✕</button></span>`; }).join('')}</div>` : ''}` : ''}
    ${live ? `<label>🎬 اللقطات ورا بعض (كل سطر لقطة ≈ ${SHOT_SEC} ثواني، بالإنجليزي أحسن)</label><textarea data-k="shots" rows="${clamp(shotsOf(sc).length, 2, 6)}" placeholder="the nurse explaining to nursing students in a skills lab&#10;she walks with them into the patient room">${esc(shotsOf(sc).join('\n'))}</textarea>
    <small class="note">الكلام ده ≈ ${needShots(P, sc)} لقطة · كل لقطة بتكمّل من آخر فريم في اللي قبلها</small>
    <div class="imgrow">${livesOf(sc).filter(Boolean).length ? livesOf(sc).filter(Boolean).map(k => `<img class="thumb live" data-thumb="${esc(k)}" alt="">`).join('') : '<small class="note">الصور هتتعمل لما تدوس «اعمل الفيديو»</small>'}<button class="btn ghost sm" data-act="relive">${livesOf(sc)[0] ? '🔄 صور تانية' : '🎬 اعملها دلوقتي'}</button></div>` : ''}
    ${P && P.toon ? '<div class="imgrow"><button class="btn ghost sm" data-act="pview">▶️ شوف المشهد ده</button></div>' : k === 'image' && sc.img ? '' : `<label>🎥 مقطع متحرك للمشهد (اختياري — من Kling أو Hailuo ببلاش)</label>
    <div class="imgrow cliprow">${clipsOf(sc).some(Boolean) ? '<span class="note">' + (clipsDone(sc) ? '✅' : '⏳') + ' ' + clipsOf(sc).filter(Boolean).length + ' من ' + Math.max(1, shotsOf(sc).length) + ' مقاطع</span>' : ''}<button class="btn ghost sm" data-act="pview">▶️ شوف المشهد ده</button><button class="btn sm" data-act="autoclip">🤖 حرّكها لوحدها</button><button class="btn ghost sm" data-act="cprompt">📋 انسخ الوصف</button>${livesOf(sc)[0] ? '<button class="btn ghost sm" data-act="dlimg">💾 نزّل الصورة</button>' : ''}<button class="btn ghost sm" data-act="clip">${clipsDone(sc) ? '🔄 غيّر المقاطع' : '＋ ارفع مقطع'}</button>${clipsOf(sc).some(Boolean) ? '<button class="btn danger sm" data-act="noclip">🗑</button>' : ''}</div>`}
    <div class="aibox"><label>✨ فيه حاجة غلط في المشهد ده؟ اكتبها والذكاء الاصطناعي يصلّحها</label><textarea class="aifix" rows="2" placeholder="${P && P.toon ? 'مثلاً: المريض في غيبوبة، لازم عينه تبقى مقفولة ومش بيتحرك، وجسمه ساقع' : 'مثلاً: الكلام طويل، اختصره… أو: زوّد مثال من الواقع'}"></textarea><button class="btn sm" data-act="aifix" type="button">✨ صلّح المشهد ده</button></div>${showAr ? `
    <label>🇪🇬 الترجمة العربي اللي تحت (سطر لكل جملة)</label><textarea class="arsub" data-k="ar" dir="rtl">${esc((sc.ar || []).join('\n'))}</textarea>` : ''}
    </div>
  </div>`;
}

const MEM = {}; // صوت وتوقيت آخر فيديو اتعمل لكل مشروع (في الذاكرة)
/** يصلّح مشهد واحد باللي المستخدم كتبه (Ahmed: «عايز أقدر أعدّل على كل سلايد لو فيه مشكلة، بالذكاء الاصطناعي»): طلب Gemini واحد بيرجّع المشهد كله */
async function aiFixScene(P, i, req) {
  const sc = P.scenes[i], toon = !!P.toon, live = !!P.live && !toon, withAr = !isAr(P.lang);
  const cur = { kind: sc.kind, heading: sc.heading, emoji: sc.emoji, items: sc.items, left: sc.left, right: sc.right, value: sc.value, answer: sc.answer, narration: sc.narration };
  if (withAr) cur.ar = sc.ar || [];
  if (live) cur.shots = shotsOf(sc).filter(Boolean);
  if (toon) Object.assign(cur, { toon: sc.toon || '', pics: sc.pics || [], place: placeOf(sc), patient: patientOf(sc), cues: cuesOf(sc).map(c => Object.assign({ say: c.say || '', fx: c.fx }, c.fx === 'other' ? { emoji: c.emoji, label: c.label } : {})) });
  const L = LANGS[P.lang] || {};
  const text = `You are editing ONE scene (scene ${i + 1} of ${P.scenes.length}) of a nursing explainer video titled "${P.title}". The narration and on-screen text are in ${L.name || P.lang}${isAr(P.lang) && P.lang === 'egy' ? ' (Egyptian colloquial Arabic)' : ''}.
The user (a nursing teacher) says what is wrong in this scene and how it should be:
«${req}»
Return the WHOLE scene as JSON with this fix applied, plus note.
` + fixRules() + (toon ? `The video is a cartoon: place "room" = a hospital room, the patient sits in bed and the cues are acted out in order while the nurse talks; place "board" = a whiteboard. cues = [{say: exact 1–4 words from the narration where it starts, fx, emoji, label}] with fx one of: ${Object.entries(FX).map(([k, v]) => k + ' (' + v + ')').join(', ')}, other. Act out EVERYTHING the narration says happens to the patient or is done for the patient (every sign, symptom, test, measurement and treatment), in the same order, like a director reading the script — not only famous keywords. Use the matching fx when one exists; for anything else use fx "other" with emoji (one emoji that shows it) and label (2–3 Arabic words, e.g. 🩸 تحليل دم, 🌡️ قياس الحرارة, 🧪 عينة بول, 📋 تاريخ مرضي). An unconscious patient MUST have fx "coma" (eyes closed, not moving) and no fx that needs an awake patient (tremor, anxious, eyes_bulge, …). patient = f | m | old_f | old_m.
` : '') + (live ? liveRule(P.liveWho) + '\n' : '') + 'Current scene:\n' + JSON.stringify(cur);
  const schema = JSON.parse(JSON.stringify(sceneSchema(withAr, live, toon).properties.scenes.items)); schema.properties.note = { type: 'STRING' }; schema.required = schema.required.concat('note');
  const body = { contents: [{ role: 'user', parts: [{ text }] }], generationConfig: { responseMimeType: 'application/json', responseSchema: schema, temperature: 0.4 } };
  const { json } = await G.generate(await G.textModels(), body, s2 => busy.sub('جوجل طالب نستنى شوية… ' + s2 + ' ث'));
  const d = JSON.parse((((json.candidates || [])[0] || {}).content || {}).parts.map(x => x.text || '').join(''));
  return { note: String(d.note || '').trim(), changed: applyFix(P, i, d) };
}
/** صلّح الفيديو كله (Ahmed: «فيه حاجات كتير مش متصلّحة»): طلب واحد بيراجع كل المشاهد */
/** (Ahmed: «هدوس راجع وصلّح كل المشاهد… ولو مطبّقهاش اتدخّل»): كان طلب واحد لكل المشاهد (٣٧ مشهد = رد طويل بيتقطع → «محدش اتغيّر»).
    دلوقتي دفعات ٦ مشاهد (كل دفعة بتتحفظ على طول، ولو وقف بيكمّل من P.fixAt)، ومع كل دفعة نتيجة الفحص التلقائي boardIssues،
    وفي الآخر بيقول بأمانة إيه اللي لسه فيه مشكلة. */
async function aiFixAll(P, req, onStep) {
  const toon = !!P.toon, live = !!P.live && !toon, withAr = !isAr(P.lang), L = LANGS[P.lang] || {}, N = P.scenes.length;
  const q = req || 'راجع الفيديو كله وصلّح أي حاجة غلط أو مش متناسقة';
  const sig0 = hash(q + '|' + N); if (!P.fixRun || P.fixRun.sig !== sig0) P.fixRun = { sig: sig0, at: 0, changed: 0, notes: [] };
  P.fixRun.q = req || ''; P.fixRun.n = N;
  const R = P.fixRun, outline = P.scenes.map((sc, i) => (i + 1) + '. ' + sc.heading).join('\n');
  const item = JSON.parse(JSON.stringify(sceneSchema(withAr, live, toon).properties.scenes.items));
  // (Ahmed: «كل شوية بيقولي جوجل بطيء جدًا»): Pro كان بطيء وحصته صغيرة، و٦ مشاهد في رد واحد كبير → بقى Flash الأول، ٤ مشاهد،
  // ولو جوجل اتأخر الدفعة بتصغر (٤ → ٢ → ١) وبيكمّل بدل ما يقف؛ واللي خلص بيتحفظ
  // (Ahmed: «من غير ما أدوس خلّيه يكمّل»): لما جوجل يبطّأ حتى بمشهد واحد أو النت يقطع → يستنى (٢٠ ث، ٤٠، … لحد دقيقتين) ويكمّل لوحده
  // من غير حد، لحد ما يخلص أو يدوس «إلغاء». مشهد ردّه بيبوظ ٣ مرات ورا بعض بيتساب (ويتقال في الآخر) علشان ميلفّش عليه على طول.
  let slowN = 0, waitN = 0, badN = 0; const skipped = [];
  const waitBack = async (why, a) => {
    const secs = Math.min(120, 20 * Math.pow(2, waitN++));
    for (let s2 = secs; s2 > 0; s2--) { if (busy.cancelled) throw new GErr('اتلغى', 'cancel'); busy.sub(why + ' هيكمّل لوحده بعد ' + s2 + ' ث (اتراجع ' + a + ' من ' + N + ' ✅)', a / N); await sleep(1000); }
    while (navigator.onLine === false) { if (busy.cancelled) throw new GErr('اتلغى', 'cancel'); busy.sub('📶 مفيش نت… أول ما يرجع هيكمّل لوحده (اتراجع ' + a + ' من ' + N + ' ✅)', a / N); await sleep(2000); }
  };
  for (let a = R.at; a < N;) {
    if (busy.cancelled) throw new GErr('اتلغى', 'cancel');
    const B = R.sz || 4; const ids = []; for (let i = a; i < Math.min(N, a + B); i++) ids.push(i);
    onStep && onStep(a, N);
    const checks = ids.map(i => [i, boardIssues(P.scenes[i])]).filter(x => x[1].length).map(([i, v]) => 'scene ' + (i + 1) + ': ' + v.join('; ')).join('\n');
    const text = `You are reviewing scenes ${a + 1}–${ids[ids.length - 1] + 1} of ${N} of a nursing explainer video titled "${P.title}" (narration and on-screen text in ${L.name || P.lang}${P.lang === 'egy' ? ', Egyptian colloquial Arabic' : ''}).
The user (a nursing teacher) says: «${q}»
Scene numbers in the request refer to the whole video. Apply every point of the request that concerns these scenes, and also review them yourself.
Return {scenes: [exactly ${ids.length} scenes, same order], note}. ORDER: never move, swap or merge scenes, and never move sentences from one scene to another; keep the order of the sentences inside each narration (change only what needs fixing). Unless the request clearly asks for it, keep each narration as it is except for real mistakes and missing Arabic meanings. note = Egyptian Arabic, what you changed in these scenes (with scene numbers), or "" if nothing.
` + fixRules() + (toon ? toonFixRules() : '') + (live ? liveRule(P.liveWho) + '\n' : '') +
      (checks ? 'AUTOMATIC CHECK of these scenes (fix each one: put the missing words on the board as short items with their Arabic meaning, or make the narration match; fix wrong apostrophes):\n' + checks + '\n' : '') +
      'Outline of the whole video:\n' + outline + '\nScenes to review (JSON):\n' + JSON.stringify(ids.map(i => Object.assign({ n: i + 1 }, sceneForAI(P, P.scenes[i]))));
    const body = { fast: 1, contents: [{ role: 'user', parts: [{ text }] }], generationConfig: { responseMimeType: 'application/json', responseSchema: { type: 'OBJECT', properties: { scenes: { type: 'ARRAY', items: item }, note: { type: 'STRING' } }, required: ['scenes', 'note'] }, temperature: 0.3 } };
    let arr = [], d = {};
    // الموديل اللي رد كويس آخر مرة الأول، ولو جوجل بطّأ: الموديلات بتلف (اللي اتأخر بيروح في الآخر)
    let mods = await G.textModels(); const sl = R.slow || []; mods = mods.filter(x => !sl.includes(x)).concat(sl.filter(x => mods.includes(x))); if (R.model && mods.includes(R.model)) mods = [R.model].concat(mods.filter(x => x !== R.model));
    // سطر حي: بيستنى أنهي موديل وبقاله كام ثانية (علشان لو بطّأ نعرف السبب)
    const tick = setInterval(() => { if (G.curAt && !busy.cancelled) busy.sub('بيراجع المشاهد ' + (a + 1) + (ids.length > 1 ? '–' + (ids[ids.length - 1] + 1) : '') + ' من ' + N + ' — مستني رد جوجل (' + String(G.cur || '').replace(/^gemini-/, '') + ') ' + Math.round((Date.now() - G.curAt) / 1000) + ' ث', a / N); }, 1000);
    let slowHere = false;
    for (let tr = 0; tr < 2 && arr.length !== ids.length; tr++) {
      let json;
      G.lim = 75000; let model;
      try { ({ json, model } = await G.generate(mods, body, s2 => busy.sub('جوجل طالب نستنى شوية… ' + s2 + ' ث'))); R.model = model; }
      catch (e) { if (e && (e.status === 'slow' || e.status === 'net' || e.status === 503 || e.status === 500)) { slowHere = true; if (G.cur) { mods = mods.filter(x => x !== G.cur).concat([G.cur]); R.slow = (R.slow || []).filter(x => x !== G.cur).concat([G.cur]); if (R.model === G.cur) delete R.model; } break; } clearInterval(tick); throw e; }
      finally { G.lim = 0; G.curAt = 0; }
      try { d = JSON.parse((((json.candidates || [])[0] || {}).content || {}).parts.filter(x => !x.thought).map(x => x.text || '').join('')); } catch (e) { d = {}; }
      arr = Array.isArray(d.scenes) ? d.scenes : [];
    }
    clearInterval(tick);
    if (slowHere || arr.length !== ids.length) {
      if (slowHere) slowN++;
      if (B > 1 && slowN < 6) { R.sz = Math.max(1, Math.floor(B / 2)); R.okRun = 0; save(); busy.sub('جوجل بطيء… بيكمّل بـ ' + R.sz + ' مشهد في المرة'); continue; }
      if (!slowHere && ++badN >= 3) { skipped.push(a + 1); R.at = a + 1; a = R.at; badN = 0; save(); continue; }
      R.sz = 1; R.okRun = 0; save();
      await waitBack(slowHere ? '🐢 جوجل بطيء دلوقتي…' : 'الرد جه ناقص…', a); continue;
    }
    arr = keepOrder(P, ids, arr);
    ids.forEach((i, k) => { if (applyFix(P, i, arr[k]).length) R.changed++; });
    if (String(d.note || '').trim()) R.notes.push(String(d.note).trim());
    R.at = a + ids.length; a = R.at; slowN = 0; waitN = 0; badN = 0;
    R.okRun = (R.okRun || 0) + 1; if (R.okRun >= 2 && (R.sz || 4) < 4) { R.sz = Math.min(4, (R.sz || 4) * 2); R.okRun = 0; } // جوجل رجع سريع → الدفعة تكبر تاني (طلبات أقل)
    save();
  }
  const left = P.scenes.map((sc, i) => [i, boardIssues(sc).filter(x => /NOT on the board/.test(x))]).filter(x => x[1].length);
  const res = { note: R.notes.join('\n') + (skipped.length ? '\n⚠️ المشاهد دي جوجل مقدرش يراجعها واتسابت زي ما هي: ' + skipped.join('، ') : '') + (left.length ? '\n\n⚠️ لسه فيه كلام إنجليزي بيتقال ومش مكتوب على السبورة في المشاهد: ' + left.map(x => x[0] + 1).join('، ') + ' (ممكن تكون كلمات عادية زي is/are، اتفرج عليهم)' : ''), changed: R.changed, bad: false };
  delete P.fixRun; save(); return res;
}
/** (Ahmed: «الكلام اللي بيتقال مش بيتكتب على السبورة… وأحياناً بيتقال أكتر من اللي على السبورة»، «الأبوستروف في كلمة جمع»، «Ottawa مش فاهم معناها»،
    «لو قلت جملة أو كلمة يفضل تقول معناها») */
function matchRules() {
  return `BOARD = NARRATION: everything the narration says (each idea, term, rule and EVERY example word or sentence) must appear on the board (heading/items/value/left/right) as short keywords in the same order, and the board must not show anything the narration does not say. If the narration says more than fits, put it as more short items (up to 10) instead of leaving it out; if still too much, shorten the narration so it says only what is on the board (never drop board text the narration explains).
MEANING: whenever the narration says an English word, term, name or example sentence, it immediately gives its Arabic meaning (e.g. "lake يعني بحيرة", "Ottawa، ودي عاصمة كندا", "She runs fast يعني هي بتجري بسرعة"); names of places/people say what they are. On the board an English example may carry a short Arabic meaning in brackets: "lake (بحيرة)".
ENGLISH SPELLING: correct English everywhere. Plurals NEVER take an apostrophe (nouns, cats, verbs, the 1990s); 's only for possession (the boy's book) and it's only = it is. Check capitals and spelling.
`;
}
/** فحص تلقائي (من غير ذكاء اصطناعي): كلمات إنجليزي بتتقال ومش على السبورة، وأبوستروف في جمع */
function boardIssues(sc) {
  if (/^(title|quiz)$/.test(sc.kind)) return [];
  const board = [sc.heading, ...(sc.items || []), sc.value, sc.left, sc.right].join(' ').toLowerCase(), out = [];
  const STOP = new Set('the and are for with that this from have has was were you your our its into than then they them their there what when which who how why can will not but all any one two also some such like very more most each other about over under very just'.split(' '));
  const words = [...new Set((String(sc.narration || '').match(/[A-Za-z][A-Za-z'’-]{2,}/g) || []).map(w => w.replace(/['’]s$/i, '')))];
  const miss = words.filter(w => !STOP.has(w.toLowerCase()) && !board.includes(w.toLowerCase()));
  if (miss.length) out.push('said but NOT on the board: ' + miss.slice(0, 12).join(', '));
  const apo = [...new Set((board + ' ' + String(sc.narration || '')).match(/\b[a-z]+['’]s\b/gi) || [])];
  if (apo.length) out.push('check the apostrophe (plural or possessive?): ' + apo.join(', '));
  return out;
}
function fixRules() {
  return matchRules() + `Rules: LISTS: if the narration names N things (e.g. the 8 parts of speech), items must contain ALL N, one per item, short (1–4 words each), up to 10 — never drop, merge or cut them to fewer (they are shown in two columns so the text stays big). ENGLISH WORDS must stay in English (Latin letters), never transliterated into Arabic letters (fix any like «أ ليتل ميت» → "a little meat"). A compare scene must have real left/right names (not A/B) and 2–4 rows each "first side || second side"; otherwise make it "points". change what the request asks. If the request is general or vague (e.g. "many things are wrong, focus", "fix it"), REVIEW it yourself carefully and fix every problem you find: the acted-out visuals (cues) must follow exactly what the narration says, in the same order, and must not contradict it (an unconscious/coma patient has eyes closed and does not move, so no tremor/anxious/bulging eyes; a calm patient is not in pain…); the patient (male/female, old) must match the narration; on-screen items must summarise the narration in the same order and be short; the heading and emoji must fit; medical facts must be correct; the scene kind must fit the content. Keep everything that is already right exactly as it is (same language and style). Never invent new medical claims.
note = a short message in Egyptian Arabic to the teacher listing exactly what you changed (scene numbers), or saying that nothing needed changing and why.
`;
}
function toonFixRules() {
  return `The video is a cartoon: place "room" = a hospital room, the patient sits in bed and the cues are acted out in order while the nurse talks; place "board" = a whiteboard with a drawing (toon) + the items. cues = [{say: exact 1–4 words from the narration where it starts, fx, emoji, label}] with fx one of: ${Object.entries(FX).map(([k, v]) => k + ' (' + v + ')').join(', ')}, other. Act out EVERYTHING the narration says happens to the patient or is done for the patient (every sign, symptom, test, measurement and treatment), in the same order, like a director reading the script — not only famous keywords. Use the matching fx when one exists; for anything else use fx "other" with emoji (one emoji that shows it) and label (2–3 Arabic words, e.g. 🩸 تحليل دم, 🌡️ قياس الحرارة, 🧪 عينة بول, 📋 تاريخ مرضي). An unconscious patient MUST have fx "coma". patient = f | m | old_f | old_m. Title/quiz/summary/compare are always "board".
`;
}
function sceneForAI(P, sc) {
  const cur = { kind: sc.kind, heading: sc.heading, emoji: sc.emoji, items: sc.items, left: sc.left, right: sc.right, value: sc.value, answer: sc.answer, narration: sc.narration };
  if (!isAr(P.lang)) cur.ar = sc.ar || [];
  if (P.live && !P.toon) cur.shots = shotsOf(sc).filter(Boolean);
  if (P.toon) Object.assign(cur, { toon: sc.toon || '', pics: sc.pics || [], place: placeOf(sc), patient: patientOf(sc), cues: cuesOf(sc).map(c => Object.assign({ say: c.say || '', fx: c.fx }, c.fx === 'other' ? { emoji: c.emoji, label: c.label } : {})) });
  return cur;
}
/** بيحط تصليح الذكاء الاصطناعي في المشهد، ويرجّع أسماء الحاجات اللي اتغيّرت */
function applyFix(P, i, d) {
  const sc = P.scenes[i], toon = !!P.toon, live = !!P.live && !toon, withAr = !isAr(P.lang); const before = JSON.stringify(sceneForAI(P, sc));
  const n = cleanScene(d); const ch = []; const B = JSON.parse(before);
  if (!n.heading && !n.narration) return ch;
  ['kind', 'heading', 'emoji', 'items', 'left', 'right', 'value', 'answer'].forEach(k => { sc[k] = n[k]; });
  if (n.narration) sc.narration = n.narration;
  if (withAr && n.ar.length) sc.ar = n.ar;
  if (live && n.shots.length) { sc.shots = n.shots; sc.shot = n.shots[0]; }
  if (toon) { if (n.toon) sc.toon = n.toon; if (Array.isArray(d.pics)) { sc.pics = n.pics; sc.picsAsked = 1; } if (n.place) sc.place = n.place; if (n.patient) sc.patient = n.patient; if (n.place === 'room' || placeOf(sc) === 'room') { sc.cues = n.cues; sc.cuesSet = 1; delete sc.cuesNone; } sc.actAsked = 1; sc.actFor = actKey(sc); }
  const A = sceneForAI(P, sc), NM = { kind: 'نوع المشهد', heading: 'العنوان', emoji: 'الإيموجي', items: 'النقط', left: 'المقارنة', right: 'المقارنة', value: 'المثال/الرقم', answer: 'الإجابة', narration: 'الكلام', ar: 'الترجمة', shots: 'اللقطات', toon: 'الرسمة', pics: 'الرسومات اللي بتتغيّر مع الكلام', place: 'المكان', patient: 'المريض', cues: 'اللي بيحصل في الأوضة' };
  Object.keys(A).forEach(k => { if (JSON.stringify(A[k]) !== JSON.stringify(B[k]) && NM[k] && !ch.includes(NM[k])) ch.push(NM[k]); });
  return ch;
}
/** (Ahmed: «غيّرت جملة واحدة غيّرلي الترتيب»): لو الذكاء الاصطناعي رجّع المشاهد مبدّلة (كلام مشهد في مكان مشهد تاني)
    بنرجّع كل واحد لمكانه حسب تشابه الكلام */
function keepOrder(P, ids, arr) {
  if (arr.length < 2 || arr.length > 6) return arr;
  const W = t => new Set(String(t || '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 2));
  const sim = (a, b) => { const A = W(a), B = W(b); if (!A.size || !B.size) return 0; let n = 0; A.forEach(w => B.has(w) && n++); return n / (A.size + B.size - n); };
  const old = ids.map(i => P.scenes[i].narration + ' ' + P.scenes[i].heading), nw = arr.map(d => (d.narration || '') + ' ' + (d.heading || ''));
  const M = old.map(o => nw.map(x => sim(o, x)));
  let best = null, bs = -1; const perm = (left, cur, sc) => { if (!left.length) { if (sc > bs) { bs = sc; best = cur; } return; } left.forEach((x, j) => perm(left.filter((_, q) => q !== j), cur.concat([x]), sc + M[cur.length][x])); };
  perm(arr.map((_, j) => j), [], 0);
  const same = ids.reduce((a, _, k) => a + M[k][k], 0);
  if (!best || bs < same + 0.3 || best.every((x, k) => x === k)) return arr;
  logIt('note', 'المراجعة رجّعت مشاهد مبدّلة (' + ids.map(i => i + 1).join(',') + ') → اترجّعت لأماكنها');
  return best.map(j => arr[j]);
}
/** رسالة بعد التصليح: اللي اتغيّر + كلام الذكاء الاصطناعي */
function fixReport(title, changed, note) {
  const d = document.createElement('div'); d.className = 'ovl'; document.body.appendChild(d);
  d.innerHTML = `<div class="ovl-box"><b>${esc(title)}</b>${changed ? `<p class="note" style="margin-top:8px">✏️ ${esc(changed)}</p>` : ''}${note ? `<p style="white-space:pre-line;margin:8px 0">${esc(note)}</p>` : ''}<button class="btn" id="frok" style="width:100%">تمام</button></div>`;
  let closed = false; const close = () => { if (!closed) { closed = true; d.remove(); } }; const unback = backClose(close); $('#frok', d).onclick = () => { unback(); close(); };
}
function sig(P) { return hash(JSON.stringify([P.title, ...(P.voiceGen ? ['vg' + P.voiceGen] : []), P.voice, P.vstyle || '', P.lang, P.subAr !== false, P.scenes, P.brand !== false, P.brand === true ? PBO(P) : 0, P.lesson ? P.lesson.label : '', P.live ? P.scenes.map(x => x.live) : 0, P.toon ? [P.liveWho, P.toonPics !== false ? P.scenes.map(x => [x.toonImg, x.pics, x.picImg]) : 0] : 0])); }

async function makeVideo(P) {
  actx(); // من الضغطة نفسها، علشان التسجيل التلقائي بعد كده يشتغل
  if (P.scenes.some(s => !s.narration.trim()) && P.voice !== 'none') {
    const empty = P.scenes.findIndex(s => !s.narration.trim()); return toast('المشهد ' + (empty + 1) + ' مفيهوش كلام. اكتب الكلام أو امسحه');
  }
  busy.cancelled = false;
  // ترجمة عربي ناقصة (مشروع قديم أو اتغيرت اللغة) → طلب واحد يعملها
  if (!isAr(P.lang) && P.subAr !== false && S.key && P.scenes.some(s => s.narration.trim() && !(s.ar && s.ar.length))) {
    busy.show('بيعمل الترجمة العربي… 🇪🇬', '', 0, false);
    try { await aiTranslate(P, 'ar'); P.t = Date.now(); save(); } catch (e) { console.warn(e); }
  }
  if (P.toon && P.toonPics !== false) {
    busy.show('بيرسم رسومات السبورة… 🎨', 'دوس «إلغاء» لو عايز تكمّل من غير رسومات (هيظهر إيموجي)', 0, true);
    try {
      const r = await TOON.make(P, (n, m) => busy.sub('رسمة ' + n + ' من ' + m + ' — أول مرة بس، بعد كده محفوظة\nدوس «إلغاء» لو عايز تكمّل من غير رسومات', n / m), t => busy.sub(t));
      if (r.need && r.ok < r.need) toast((r.need - r.ok) + ' رسمة متعملتش دلوقتي (موقع الرسم بطيء)، المشاهد دي بالإيموجي وهتتعمل المرة الجاية', 4500);
    } catch (e) { if (e && e.status === 'cancel') { busy.cancelled = false; toast('كمّلنا من غير الرسومات الناقصة'); } else console.warn(e); }
  }
  if (P.live && !P.toon) {
    busy.show('بيعمل صور المشاهد… 🎬', '', 0, true);
    try {
      const r = await LIVE.make(P, (n, m) => busy.sub('صورة ' + n + ' من ' + m + ' — أول مرة بس، بعد كده محفوظة على الموبايل', (n - 1) / m));
      if (r.need && !r.ok) toast('صور المشاهد مطلعتش دلوقتي (موقع الصور مشغول). الفيديو هيتعمل بالشكل العادي، وجرّب تاني بعدين', 5000);
      else if (r.ok < r.need) toast((r.need - r.ok) + ' صورة مطلعتش، المشاهد دي هتبقى بالشكل العادي', 4000);
    } catch (e) { if (e && e.status === 'cancel') { busy.hide(); return; } console.warn(e); }
    const idx = (P.autoClip || 'some') === 'off' ? [] : VID.pick(P, P.autoClip || 'some');
    if (idx.length) {
      busy.show('بيحرّك المشاهد… 🎥', '', 0, true); try { NATIVE && NATIVE.keepOn && NATIVE.keepOn(true); } catch (e) { }
      try {
        const r = await VID.make(P, idx, (n, m, i, t) => { busy.sub('مشهد ' + (i + 1) + ' (' + n + ' من ' + m + '): ' + t + '\nدوس «إلغاء» لو عايز تكمّل بالصور بس', (n - 1) / m); });
        if (!r.ok) toast('الموديلات المجانية للتحريك مشغولة دلوقتي، الفيديو هيتعمل بالصور. جرّب تاني بعدين', 5000);
      } catch (e) { if (!e || e.status !== 'cancel') console.warn(e); busy.cancelled = false; } // إلغاء هنا = نكمّل بالصور
      finally { try { NATIVE && NATIVE.keepOn && NATIVE.keepOn(false); } catch (e) { } }
    }
  }
  busy.show('بيجهّز الصوت… 🎙️', '', 0, true);
  try {
    await fontsReady();
    let segs;
    try { segs = await prepareAudio(P); }
    catch (e) {
      if (e && e.status !== 'rec') throw e;
      busy.hide(); toast(e.message, 4000); const first = P.scenes.findIndex(s => s.narration);
      const all = await recorder(P, Math.max(0, first)); if (!all && P.scenes.some(s => s.narration)) { const n = await recCount(P); if (n < P.scenes.filter(s => s.narration).length) return; }
      busy.show('بيجهّز الصوت… 🎙️', '', 0, true); segs = await prepareAudio(P);
    }
    const oa = await prepareOutro(P, true);
    MEM[P.id] = { sig: sig(P), TL: buildTimeline(P, segs, oa), imgs: await loadImgs(P), autoSend: P.autoSend === true && !(P.sent && P.sent.sig === sig(P)) };
    busy.hide(); go('#play/' + P.id);
  } catch (e) { busy.hide(); errorMsg(e); }
}

let fontsP = null;
function fontsReady() {
  if (!fontsP) fontsP = Promise.all([document.fonts.load('700 40px Cairo', 'ابت'), document.fonts.load('900 40px Cairo', 'abc ابت'), document.fonts.load('600 40px Cairo', 'abc')]).catch(() => { });
  return Promise.race([fontsP, sleep(4000)]);
}

async function viewPlay(P) {
  let mem = MEM[P.id];
  if (!mem || mem.sig !== sig(P)) {
    // لو الصوت كله متخزّن نبني من غير ما نطلب حاجة
    app.innerHTML = header(P.title) + '<div class="card"><div class="spin" style="margin:20px auto"></div></div>';
    await fontsReady();
    const segs = []; let missing = false;
    for (const sc of P.scenes) { const a = P.voice === 'none' ? null : await DB.get(audioKey(sc, P.voice, P.lang, P.vstyle)); if (!a && P.voice !== 'none' && sc.narration) missing = true; segs.push(a); }
    if (missing) { go('#edit/' + P.id); setTimeout(() => toast('اضغط «اعمل الفيديو» علشان يتسجّل الصوت'), 300); return; }
    mem = MEM[P.id] = { sig: sig(P), TL: buildTimeline(P, segs, await prepareOutro(P, false)) };
  }
  const TL = mem.TL; const imgs = mem.imgs || (mem.imgs = await loadImgs(P));
  app.innerHTML = `${header(P.title, '#f/' + FOLD.of(P).id)}
  <div class="stage${P.shape === 'port' ? ' port' : ''}"><canvas id="cv"></canvas></div>
  <div class="ctrl"><button class="icon-btn" id="pp" aria-label="تشغيل">▶️</button><input type="range" id="seek" min="0" max="${TL.total}" step="0.05" value="0"><span class="t" id="tm">0:00 / ${fmt(TL.total)}</span></div>
  <button class="btn big" id="dl">⬇️ نزّل الفيديو</button>
  <button class="btn big nur" id="send">📤 ابعته لدرس نيرسورا</button>
  <p class="note" id="sendnote" style="text-align:center">${P.lesson ? 'الدرس: ' + esc(P.lesson.label) : '🤖 الذكاء الاصطناعي هيعرف الدرس لوحده'}${P.sent && P.sent.sig === sig(P) ? ' · ✅ اتبعت قبل كده' : ''}</p>
  <p class="note" style="text-align:center">التنزيل بياخد نفس مدة الفيديو (${fmt(TL.total)}). سيب الشاشة مفتوحة وماتقفلش التطبيق لحد ما يخلص.</p>
  <div class="row" style="margin-top:10px"><button class="btn ghost grow" data-go="#edit/${P.id}">✏️ عدّل الشرح أو الشكل</button></div>`;
  bindGo();
  const cv = $('#cv'); let seeking = false;
  player = new Player(cv, P, TL, (t, ended) => {
    if (!seeking) $('#seek').value = t; $('#tm').textContent = fmt(t) + ' / ' + fmt(TL.total);
    if (ended) $('#pp').textContent = '▶️';
  }, imgs);
  $('#pp').onclick = () => { actx(); if (player.playing) { player.pause(); $('#pp').textContent = '▶️'; } else { player.play(); $('#pp').textContent = '⏸️'; } };
  $('#seek').oninput = e => { seeking = true; player.seek(+e.target.value); $('#tm').textContent = fmt(+e.target.value) + ' / ' + fmt(TL.total); };
  $('#seek').onchange = () => { seeking = false; };
  cv.onclick = () => $('#pp').click();
  // التسجيل مرة واحدة: نفس الملف ينفع للتنزيل وللبعت لنيرسورا
  const getBlob = async () => {
    if (mem.blob) return mem.blob;
    const kept = await DB.get('vid_' + P.id); // متسجّل قبل كده (حتى لو التطبيق اتقفل) → من غير تسجيل تاني
    const fat = kept && kept.blob && !kept.rv && kept.blob.size > 140000 * TL.total; // اتسجّل قبل ظبط الحجم وطلع ضخم
    if (kept && kept.sig === sig(P) && kept.blob && !fat) { mem.vid = kept.id; return (mem.blob = kept.blob); }
    busy.cancelled = false; busy.show('بيسجّل الفيديو… 🎬', 'سيب الشاشة مفتوحة', 0, true);
    let blob = await player.record((p, note) => busy.sub(note || ('سيب الشاشة مفتوحة · ' + Math.round(p * 100) + '%'), p));
    $('#pp').textContent = '▶️';
    if (!blob) { busy.hide(); toast('اتلغى'); return null; }
    busy.show('بيجهّز الملف… 🎞️', 'علشان المدة تبان صح في واتساب والمعرض', null);
    if (window.FixVideo) blob = await FixVideo.fix(blob, TL.total);
    mem.vid = uid(); P.made = 1; await DB.put('vid_' + P.id, { id: mem.vid, sig: sig(P), blob, rv: 2 });
    busy.hide(); return (mem.blob = blob);
  };
  // زرار واحد: يربط GitHub لو أول مرة، يعرف الدرس لو مش متحدد، يسجّل الفيديو ويبعته
  const sendNow = async auto => {
    if (!S.gh && !(await ghSetup())) return;
    try {
      if (!P.lesson) {
        if (!S.key) { toast('اختار الدرس من «عدّل»'); return go('#edit/' + P.id); }
        busy.show('بيعرف الفيديو ده بتاع أنهي درس… 🤖', '', null);
        const l = await guessLesson(P); busy.hide();
        if (!l) { toast('مقدرتش أعرف الدرس من الفيديو. اختاره من «عدّل»', 5000); return go('#edit/' + P.id); }
        if (!auto && !confirm('الفيديو ده بتاع درس:\n' + l.label + '\n\nابعته؟')) return;
        P.lesson = l; P.lessonAI = true; save();
      }
      const blob = await getBlob(); if (!blob) return;
      busy.show('بيبعت الفيديو لنيرسورا…', '', 0);
      const done = await NUR.publish(P, blob, mem.vid, (t, p) => { $('#busy-t').textContent = t; busy.sub('سيب الشاشة مفتوحة', p); });
      busy.hide(); $('#sendnote').textContent = 'الدرس: ' + P.lesson.label + ' · ✅ اتبعت';
      alertBox('✅ الفيديو اتبعت لدرس «' + P.lesson.label + '» (' + (blob.size / 1048576).toFixed(1) + ' ميجا). ' + (done ? 'ظاهر في نيرسورا دلوقتي (ممكن ياخد دقيقة كمان علشان الموقع يتحدّث).' : 'GitHub لسه بيجهّزه، هيظهر في نيرسورا خلال كام دقيقة.'));
    } catch (e) { busy.hide(); errorMsg(e); }
  };
  $('#send').onclick = () => sendNow(false);
  if (mem.autoSend) { mem.autoSend = false; setTimeout(() => sendNow(true), 400); }
  $('#dl').onclick = async () => {
    try {
      const blob = await getBlob(); if (!blob) return;
      const ext = /mp4/.test(blob.type) ? 'mp4' : 'webm';
      const name = (P.title || 'video').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 60) + '.' + ext;
      if (NATIVE && NATIVE.saveBegin) { await nativeSave(blob, name); return; }
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 120000);
      toast('الفيديو اتنزّل ✅ ' + name, 5000);
    } catch (e) { busy.hide(); errorMsg(e); }
  };
}

function viewSettings() {
  app.innerHTML = `${header('الإعدادات')}
  <div class="card">
    <b>🔑 مفتاح Gemini المجاني</b>
    <p class="note" style="font-size:14px">ده اللي بيخلّي الذكاء الاصطناعي يكتب الشرح ويعمل الصوت ببلاش. بتعمله مرة واحدة:</p>
    <ol class="steps">
      <li>افتح <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a></li>
      <li>ادخل بحساب جوجل بتاعك (Gmail)</li>
      <li>اضغط <b dir="ltr">Create API key</b> (لو سألك على مشروع اختار أي واحد أو اعمل جديد)</li>
      <li>هتظهرلك صفحة <b dir="ltr">API key details</b>: اضغط علامة النسخ 📋 اللي جنب السطر اللي تحت كلمة <b dir="ltr">API Key</b> (أول سطر، بيبدأ بـ <span dir="ltr">AQ.</span> أو <span dir="ltr">AIza</span>) مش اللي تحت <span dir="ltr">Name</span>، والصقه هنا</li>
    </ol>
    <div class="keybox"><input type="password" id="key" placeholder="AQ.… / AIza…" value="${esc(S.key)}" autocomplete="off"><button class="btn sm" id="show">👁️</button></div>
    <div class="row" style="margin-top:10px"><button class="btn grow" id="savekey">احفظ وجرّب</button></div>
    <p id="kres" class="note"></p>
    <details class="xkeys"${(S.keys || []).length ? ' open' : ''}><summary>🔑 مفاتيح احتياطية من حسابات جوجل تانية (${(S.keys || []).length})</summary>
      <p class="note">لما الحصة المجانية بتاعة مفتاح تخلص، التطبيق بينقل للي بعده لوحده (بنفس الصوت). حط كل مفتاح في سطر.</p>
      <textarea id="xkeys" dir="ltr" placeholder="AQ.…&#10;AIza…" style="min-height:90px">${esc((S.keys || []).join('\n'))}</textarea>
      <div class="row" style="margin-top:8px"><button class="btn sm grow" id="xkpaste">📋 الصق مفتاح جديد</button><button class="btn sm ghost" id="xksave">احفظ وجرّبهم</button></div><p id="xkres" class="note"></p></details>
    <p class="note">مجاني ومش محتاج فيزا. المفتاح بيتحفظ على جهازك بس. جوجل بتدي عدد طلبات محدود في اليوم مجانًا، ولو خلص بيرجع تاني اليوم اللي بعده.</p>
  </div>
  <div class="card">
    <b>🟠 Claude في المساعد 🤖 (اختياري — مدفوع)</b>
    <p class="note" style="font-size:14px">Claude بيفهم ويصلّح أدق من Gemini، بس بفلوس: حوالي ٥ سنت (٠٫٠٥ دولار) للرسالة. Gemini فاضل مجاني، وفي المساعد بتختار مين يرد. لو Claude وقع (رصيد خلص مثلاً) Gemini بيرد بداله.</p>
    <ol class="steps">
      <li>افتح <a href="https://console.anthropic.com" target="_blank" rel="noopener">console.anthropic.com</a> واعمل حساب (ده غير اشتراك claude.ai)</li>
      <li><b dir="ltr">Settings</b> ← <b dir="ltr">Billing</b> ← اشحن رصيد (أقل حاجة ٥ دولار بالفيزا)</li>
      <li><b dir="ltr">API Keys</b> ← <b dir="ltr">Create Key</b> ← سمّيه فهّمني وانسخه (بيبدأ بـ <span dir="ltr">sk-ant-</span>) والصقه هنا</li>
    </ol>
    <div class="keybox"><input type="password" id="ckey" placeholder="sk-ant-…" value="${esc(S.ckey || '')}" autocomplete="off"><button class="btn sm" id="cksave">احفظ</button></div>
    <p class="note">بيتحفظ على جهازك بس. فضّيه واحفظ علشان تشيله.</p>
  </div>
  <div class="card">
    <b>📤 البعت لنيرسورا (GitHub token)</b>
    <p class="note" style="font-size:14px">علشان زرار «ابعته لدرس نيرسورا» يرفع الفيديو ويربطه بالدرس لوحده. بتعمله مرة واحدة:</p>
    <ol class="steps">
      <li>افتح <a href="${GH_NEW}" target="_blank" rel="noopener">صفحة GitHub (متظبطة جاهزة)</a></li>
      <li><b dir="ltr">Token name</b>: فهّمني · <b dir="ltr">Expiration</b>: <span dir="ltr">No expiration</span> (أو سنة)</li>
      <li><b dir="ltr">Repository access</b> ← <b dir="ltr">Only select repositories</b> ← <span dir="ltr">ahmedamgod.github.io</span></li>
      <li><b dir="ltr">Permissions</b> ← <b dir="ltr">Contents</b> ← <b dir="ltr">Read and write</b></li>
      <li>اضغط <b dir="ltr">Generate token</b> وانسخه (بيبدأ بـ <span dir="ltr">github_pat_</span>) والصقه هنا</li>
    </ol>
    <div class="keybox"><input type="password" id="gh" placeholder="github_pat_…" value="${esc(S.gh || '')}" autocomplete="off"><button class="btn sm" id="ghsave">احفظ</button></div>
    <p id="ghres" class="note">بيتحفظ على جهازك بس، ومحدش يقدر يشوفه.</p>
  </div>
  <div class="card" id="myvcard">
    <b>🎤 صوتك في الفيديوهات</b>
    <p class="note" style="font-size:14px">٣ طرق، وبعدين تختار اللي عايزه من قائمة «الصوت» في أي فيديو:</p>
    <p class="note"><b>١. 🎙️ صوتي أنا (ببلاش، أحسن جودة):</b> مش محتاج حاجة هنا. اختاره من قائمة الصوت، والتطبيق يوريك كلام كل مشهد تقراه وتسجّله.</p>
    <hr>
    <b>🧬 بصمة صوتك</b> <small class="note">(الذكاء الاصطناعي بيتعلّم صوتك منها، للطريقتين ٢ و ٣)</small>
    <p class="note">اقرا الفقرة دي بصوت واضح وهادي في مكان مفيهوش دوشة (٣٠–٦٠ ثانية):</p>
    <div class="prompter small" dir="rtl">${MYSAMPLE}</div>
    <div class="row"><button class="btn rec grow" id="mvrec">🔴 سجّل العيّنة</button><button class="btn ghost grow" id="mvup">📁 ارفع ملف صوت</button><button class="btn ghost" id="mvplay" disabled>▶️</button></div>
    <input type="file" id="mvfile" accept="audio/*" hidden>
    <p class="note" id="mvst">…</p>
    <hr>
    <b>٢. 🧬 نسخة صوتك على ElevenLabs (مدفوع)</b>
    <p class="note">أحسن نسخ لصوتك وبيعرف عربي. محتاج اشتراك <b dir="ltr">Starter</b> (حوالي ٥$ في الشهر)، الخطة المجانية مفيهاش نسخ صوت.</p>
    <ol class="steps">
      <li>اعمل حساب في <a href="https://elevenlabs.io/app/subscription" target="_blank" rel="noopener">elevenlabs.io</a> واشترك في <b dir="ltr">Starter</b></li>
      <li>افتح <a href="https://elevenlabs.io/app/settings/api-keys" target="_blank" rel="noopener">API Keys</a> ← <b dir="ltr">Create API Key</b> وانسخه والصقه هنا</li>
      <li>سجّل العيّنة اللي فوق ودوس «اعمل نسخة من صوتي»</li>
    </ol>
    <div class="keybox"><input type="password" id="elkey" placeholder="sk_…" value="${esc(S.elKey || '')}" autocomplete="off"><button class="btn sm" id="elsave">احفظ</button></div>
    <button class="btn" id="elclone" style="width:100%;margin-top:8px">🧬 اعمل نسخة من صوتي</button>
    <p class="note" id="elst">${S.elVid ? '✅ نسخة صوتك جاهزة. اختار «🧬 نسخة صوتي» من قائمة الصوت.' : ''}</p>
    <hr>
    <b>٣. 🧪 نسخة صوتك ببلاش (تجريبي)</b>
    <p class="note">موديل مفتوح على Hugging Face. ببلاش، بس ممكن يبقى بطيء أو عليه طابور أو واقف، والعربي المصري مش دايمًا مظبوط. لو الافتراضي واقف حط اسم Space تاني فيه نسخ صوت (زي <span dir="ltr">owner/space-name</span>).</p>
    <p class="note">سيب الخانة فاضية علشان التطبيق يجرّب لوحده كذا موديل مجاني لحد ما واحد يرد${S.hfWork ? ' (آخر واحد اشتغل: <span dir="ltr">' + esc(S.hfWork) + '</span>)' : ''}.</p>
    <div class="keybox"><input type="text" id="hfsp" dir="ltr" placeholder="تلقائي" value="${esc(S.hfSpace || '')}"><button class="btn sm" id="hftry">🧪 جرّب</button></div>
    <p class="note">اختياري: توكن Hugging Face مجاني بيدّيك حصة GPU أكبر في اليوم (اعمل حساب في <a href="https://huggingface.co/settings/tokens" target="_blank" rel="noopener">huggingface.co</a> ← <b dir="ltr">Create new token</b> ← <b dir="ltr">Read</b>):</p>
    <div class="keybox"><input type="password" id="hftok" placeholder="hf_…" value="${esc(S.hfTok || '')}" autocomplete="off"></div>
    <p class="note" id="hfst"></p>
  </div>
  <div class="card">
    <b>💡 نصايح</b>
    <ul class="steps" style="font-size:14px">
      <li>كل ما المادة تبقى أوضح (نص أو PDF مش صور مهزوزة) الشرح يطلع أحسن.</li>
      <li>اكتب في «عايزه إزاي؟» أي طلب: تركيز على جزء، أمثلة، أسئلة في الآخر…</li>
      <li>بعد ما الشرح يتكتب تقدر تعدّل أي كلمة قبل ما يتعمل الفيديو.</li>
      ${NATIVE ? '<li>«صوت الموبايل» مالوش حد يومي. لو عايز صوت عربي أحلى نزّل صوت عربي من <span dir="ltr">Settings › Additional settings › Languages & input › Text-to-speech output</span>.</li>' : '<li>نزّل تطبيق الأندرويد علشان تقدر تستخدم صوت الموبايل من غير حد يومي.</li>'}
    </ul>
  </div>
  <div class="card"><b>🔄 نسخة التطبيق: ${WEBV || '—'}</b><p class="note">التحديثات بتنزل لوحدها. لو حاسس إن تعديل جديد مظهرش، دوس هنا.</p><button class="btn ghost" id="updchk" type="button" style="width:100%">🔄 دوّر على تحديث دلوقتي</button></div>
  <div id="about"></div>`;
  $('#updchk').onclick = async () => { if (await checkUpdate(true)) applyUpdate(); };
  bindGo(); aboutSlot($('#about'));
  // صوتك
  const mvShow = async () => { const v = await MYV.get(); $('#mvst').textContent = v ? '✅ العيّنة محفوظة (' + Math.round(v.sec) + ' ثانية)' : 'لسه مفيش عيّنة'; $('#mvplay').disabled = !v; };
  mvShow(); let mic = null, mt = null;
  $('#mvrec').onclick = async () => {
    const b = $('#mvrec');
    if (!mic) { try { mic = await micStart(); } catch (e) { return errorMsg(e); } b.textContent = '⏹️ وقّف'; mt = setInterval(() => { $('#mvst').textContent = '🔴 بيسجّل… ' + Math.round((Date.now() - mic.t0) / 1000) + ' ث (اقرا الفقرة كلها)'; }, 500); return; }
    clearInterval(mt); const m = mic; mic = null; b.textContent = '🔴 سجّل العيّنة'; $('#mvst').textContent = 'بيحفظ…';
    try { const raw = await m.stop(); const n = trim(raw.slice()).length; if (n < RATE * 8) { $('#mvst').textContent = '⚠️ قصيرة أوي (' + Math.round(n / RATE) + ' ث). اقرا الفقرة كلها (٣٠ ثانية على الأقل)'; return; } const f = await voiceCheck(raw); if (f) { await MYV.set(f, raw); S.elVid = ''; save(); $('#elst').textContent = ''; } } catch (e) { errorMsg(e); }
    mvShow();
  };
  $('#mvup').onclick = () => $('#mvfile').click();
  $('#mvfile').onchange = async e => { const f0 = e.target.files[0]; if (!f0) return; let raw; try { raw = await decodeToRate(new Uint8Array(await f0.arrayBuffer())); if (raw.length > RATE * 150) raw = raw.slice(0, RATE * 150); } catch (er) { toast('الملف ده مش صوت مفهوم'); return; } const f = await voiceCheck(raw); if (f) { await MYV.set(f, raw); S.elVid = ''; save(); } mvShow(); };
  $('#mvplay').onclick = async () => { const v = await MYV.get(); if (v) playBuf(await decodeToRate(new Uint8Array(await v.blob.arrayBuffer()))); };
  $('#elsave').onclick = () => { S.elKey = $('#elkey').value.trim(); save(); toast(S.elKey ? 'اتحفظ ✅' : 'اتمسح'); };
  $('#elclone').onclick = async () => {
    S.elKey = $('#elkey').value.trim(); save(); if (!S.elKey) return toast('الصق مفتاح ElevenLabs الأول');
    const v = await MYV.get(); if (!v) return toast('سجّل عيّنة من صوتك الأول');
    busy.show('بيعمل نسخة من صوتك… 🧬', '', null);
    try { S.elVid = await EL.clone(v.blob); save(); busy.hide(); $('#elst').textContent = '✅ نسخة صوتك جاهزة. اختار «🧬 نسخة صوتي» من قائمة الصوت في الفيديو.'; } catch (e) { busy.hide(); errorMsg(e); }
  };
  $('#hftry').onclick = async () => {
    S.hfSpace = $('#hfsp').value.trim(); S.hfTok = $('#hftok').value.trim(); save(); HF._api = null; const st = $('#hfst');
    if (!(await MYV.get())) return (st.textContent = 'سجّل عيّنة من صوتك الأول (فوق)');
    st.className = 'note'; st.textContent = '⏳ بيكلّم الموديل المجاني… (ممكن ياخد دقيقة لو كان نايم)';
    const sub0 = busy.sub; busy.sub = t => { st.textContent = '⏳ ' + t; }; busy.cancelled = false; HF.maxRounds = 1;
    try { const f = await cloneSay(SAMPLE.egy, 'hf', 'egy'); busy.sub = sub0; HF.maxRounds = Infinity; st.className = 'ok'; st.textContent = '✅ شغال (' + HF.space() + ')! ده صوتك بالنسخة المجانية'; playBuf(f); }
    catch (e) { busy.sub = sub0; HF.maxRounds = Infinity; st.className = 'bad'; st.textContent = '❌ ' + e.message; }
  };
  $('#cksave').onclick = () => { const v = $('#ckey').value.trim(); if (v && !/^sk-ant-/.test(v)) return toast('مفتاح Claude بيبدأ بـ sk-ant-'); S.ckey = v; if (v) S.askAI = 'claude'; save(); toast(v ? '🟠 اتحفظ، والمساعد هيرد بـ Claude' : 'اتشال مفتاح Claude'); };
  $('#ghsave').onclick = async () => {
    S.gh = $('#gh').value.trim(); save(); const r = $('#ghres');
    if (!S.gh) { r.className = 'note'; r.textContent = 'اتمسح'; return; }
    r.className = 'note'; r.textContent = 'بيجرّب…';
    try {
      const x = await NUR.api(`repos/${NUR.owner}/${NUR.repo}`); if (!x.ok) throw new Error('الـ token مش شايف ' + NUR.repo + ' (' + x.status + ')');
      const j = await x.json(); if (j.permissions && !j.permissions.push) throw new Error('الـ token مالوش صلاحية كتابة (Contents: Read and write)');
      r.className = 'ok'; r.textContent = '✅ تمام! تقدر تبعت الفيديوهات لنيرسورا';
    } catch (e) { r.className = 'bad'; r.textContent = '❌ ' + e.message; }
  };
  // زرار واحد: ينسخ المفتاح من الحافظة ويحطه في سطر جديد ويجرّبه (أسهل من الكتابة في الخانة على الموبايل)
  $('#xkpaste').onclick = async () => {
    let v = ''; try { v = await navigator.clipboard.readText(); } catch (e) { }
    v = (v || '').trim(); if (!/^(AQ\.|AIza)\S{25,}$/.test(v)) v = (prompt('الصق المفتاح هنا (بيبدأ بـ AQ. أو AIza):') || '').trim();
    if (!v) return; if (!/^(AQ\.|AIza)\S{25,}$/.test(v)) return toast('ده مش شكل مفتاح Gemini (بيبدأ بـ AQ. أو AIza)');
    if (v === S.key || (S.keys || []).includes(v)) return toast('المفتاح ده متحط قبل كده');
    const t = $('#xkeys'); t.value = (t.value.trim() ? t.value.trim() + '\n' : '') + v; $('#xksave').click();
  };
  $('#xksave').onclick = async () => {
    const ks = $('#xkeys').value.split(/[\s,]+/).map(x => x.trim()).filter(x => x.length >= 30 && x !== S.key).filter((x, i, a) => a.indexOf(x) === i);
    S.keys = ks; save(); const r = $('#xkres'); if (!ks.length) { r.textContent = 'مفيش مفاتيح احتياطية'; return; }
    r.className = 'note'; r.textContent = 'بيجرّب ' + ks.length + ' مفتاح…'; const res = [];
    for (let i = 0; i < ks.length; i++) { try { await G.req('models?pageSize=1', null, ks[i]); res.push((i + 2) + ' ✅'); } catch (e) { res.push((i + 2) + (e.status === 'badkey' ? ' ❌ مش شغال' : ' ⚠️ ' + e.message.slice(0, 40))); } }
    r.textContent = 'عندك ' + (ks.length + 1) + ' مفاتيح: ' + res.join(' · ') + ' (المفتاح ١ = اللي فوق)'; const sm = $('.xkeys summary'); if (sm) sm.textContent = '🔑 مفاتيح احتياطية من حسابات جوجل تانية (' + ks.length + ')';
  };
  $('#show').onclick = () => { const k = $('#key'); k.type = k.type === 'password' ? 'text' : 'password'; };
  $('#savekey').onclick = async () => {
    S.key = $('#key').value.replace(/\s+/g, ' ').trim(); save(); G._models = null; localStorage.removeItem('fahhemny_models');
    const r = $('#kres');
    if (!S.key) { r.textContent = 'اتمسح المفتاح'; return; }
    if (/\s/.test(S.key) || S.key.length < 30) { r.className = 'bad'; r.textContent = '❌ ده مش المفتاح. انسخ السطر اللي تحت كلمة API Key (بيبدأ بـ AQ. أو AIza)، مش الاسم.'; return; }
    r.className = 'note'; r.textContent = 'بيجرّب…';
    try { const m = await G.models(); if (!m.length) throw new GErr('مقدرتش أوصل لجوجل، اتأكد من النت', 'x'); r.className = 'ok'; r.textContent = '✅ المفتاح شغال! ارجع واعمل أول فيديو'; }
    catch (e) { r.className = 'bad'; r.textContent = '❌ ' + e.message; }
  };
}

/* ============================== التحديث (Ahmed: «التعديل بيتأخر… لسه زي ما هي») ============================== */
// الصفحة ممكن تفضل مفتوحة بالنسخة القديمة (الموبايل مش بيقفل التطبيق خالص). بنسأل الموقع كل شوية: لو فيه نسخة أحدث بيظهر شريط «حدّث».
async function checkUpdate(loud) {
  try {
    const r = await fetch('index.html?u=' + Date.now(), { cache: 'no-store' }); const m = /app\.js\?v=(\d+)/.exec(await r.text()); const nv = m ? +m[1] : 0;
    if (WEBV && nv > WEBV) { showUpdate(nv); return true; }
    if (loud) toast('✅ عندك آخر نسخة (' + WEBV + ')');
  } catch (e) { if (loud) toast('مفيش نت دلوقتي'); }
  return false;
}
function showUpdate(nv) {
  if ($('#updbar')) return; const b = document.createElement('button'); b.id = 'updbar'; b.className = 'updbar'; b.type = 'button';
  b.textContent = '🆕 فيه تحديث جديد للتطبيق — دوس هنا يتحدّث'; b.onclick = applyUpdate; document.body.appendChild(b);
}
async function applyUpdate() {
  if (!$('#busy').hidden) return toast('استنى لما اللي شغّال يخلص');
  try { if (window.caches) { const ks = await caches.keys(); await Promise.all(ks.filter(k => k.startsWith('fahhemny-')).map(k => caches.delete(k))); } } catch (e) { }
  try { const rs = await navigator.serviceWorker.getRegistrations(); await Promise.all(rs.map(r => r.update().catch(() => { }))); } catch (e) { }
  location.replace(location.pathname + '?r=' + Date.now() + location.hash);
}
if (location.protocol === 'https:') {
  setTimeout(checkUpdate, 4000); setInterval(checkUpdate, 10 * 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkUpdate(); });
}

/* ============================== البداية ============================== */
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
// فتح التطبيق من غير صفحة معيّنة → نرجع لآخر شاشة كنت فيها (الفيديو، التعديل…)
try {
  const last = localStorage.getItem('fahhemny_last') || ''; const m = /^#(play|edit)\/(.+)$/.exec(last);
  if (!location.hash && m && getProject(m[2])) history.replaceState(null, '', last);
} catch (e) { }
try { S.projects.forEach(p => p.scenes.forEach(normCompare)); } catch (e) { } // مقارنات قديمة ناقصة
try { FOLD.init(); } catch (e) { console.warn(e); }
render();
setTimeout(cleanupAudio, 5000);
try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) { } // الأصوات والفيديوهات المتحفظة متتمسحش لوحدها لو المساحة قلّت
