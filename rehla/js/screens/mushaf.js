import { getState, update } from '../store.js';
import { num, esc } from '../util.js';
import { pageHead, toast, empty } from '../ui.js';
import { icon } from '../art.js';
import { SURAHS, TOTAL_PAGES } from '../data/quran.js';

// القرّاء — الصوت من everyayah.com آية آية
const RECITERS = [
  { id: 'abdulbasit', name: 'عبد الباسط عبد الصمد', folder: 'Abdul_Basit_Murattal_192kbps' },
  { id: 'minshawi', name: 'محمد صديق المنشاوي', folder: 'Minshawy_Murattal_128kbps' },
];
const pad3 = (n) => String(n).padStart(3, '0');
const audioUrl = (folder, s, a) => `https://everyayah.com/data/${folder}/${pad3(s)}${pad3(a)}.mp3`;

let TEXT = null;   // [surah][ayah-1] = نص الآية
let PAGES = null;  // { pages: [[{s,f,t}]], starts: [...] }
let loading = null;
let search = '';
const AY_OFF = []; // AY_OFF[surah] = عدد الآيات قبل السورة
let acc = 0; SURAHS.forEach((su) => { AY_OFF[su.n] = acc; acc += su.ayat; });

const audio = typeof Audio !== 'undefined' ? new Audio() : null;
let cur = { s: 0, a: 0, playing: false };
let continuous = true;
let repeatOne = false;

async function loadData() {
  if (TEXT && PAGES) return;
  if (!loading) loading = Promise.all([
    fetch('data/quran-uthmani.json').then((r) => { if (!r.ok) throw new Error(); return r.json(); }),
    fetch('data/quran-pages.json').then((r) => { if (!r.ok) throw new Error(); return r.json(); }),
  ]).then(([t, p]) => { TEXT = t; PAGES = p; });
  return loading;
}

const reciter = () => RECITERS.find((r) => r.id === (getState().settings.reciter || 'abdulbasit')) || RECITERS[0];
const fontScale = () => getState().settings.quranFont || 1;
const pageOf = (s, a) => {
  const id = AY_OFF[s] + a, st = PAGES.starts;
  let lo = 1, hi = TOTAL_PAGES, ans = 1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (st[m] <= id) { ans = m; lo = m + 1; } else hi = m - 1; }
  return ans;
};

export default {
  render(params) {
    if (params[0]) return readerShell(+params[0]);
    return surahList();
  },
  mount(el, params) {
    if (params[0]) mountReader(el, +params[0]);
    else mountList(el);
  },
};

// ===== قائمة السور =====
function surahList() {
  const bm = getState().quran?.mushafPage;
  const q = search.trim();
  const list = SURAHS.filter((su) => !q || su.name.includes(q) || String(su.n) === q);
  return pageHead('المصحف', { sub: 'القرآن الكريم 🤍' }) + `
    ${bm ? `<a class="card continue-read" href="#/mushaf/${bm}"><div><small class="muted">تابع قراءتك</small><b>صفحة ${num(bm)}</b></div><span class="go">${icon('back', 18)}</span></a>` : ''}
    <label class="search">${icon('search', 18)}<input id="q" type="search" inputmode="search" placeholder="دوّر على سورة…" value="${esc(search)}" aria-label="بحث"></label>
    <section class="card surah-list" id="list">${listRows(list)}</section>`;
}
function listRows(list) {
  if (!list.length) return empty('مفيش سورة بالاسم ده');
  return list.map((su) => `<a class="surah-row" href="#/mushaf/${su.page}">
    <span class="s-num">${num(su.n)}</span>
    <span class="grow"><b>${esc(su.name)}</b><small class="muted">${num(su.ayat)} آية · صفحة ${num(su.page)}</small></span>
    <span class="go">${icon('back', 16)}</span></a>`).join('');
}
function mountList(el) {
  const q = el.querySelector('#q');
  q?.addEventListener('input', () => { search = q.value; el.querySelector('#list').innerHTML = listRows(SURAHS.filter((su) => { const t = search.trim(); return !t || su.name.includes(t) || String(su.n) === t; })); });
}

// ===== زخارف خفيفة =====
const flower = (c = '#F3A9B4') => `<svg viewBox="0 0 40 40" aria-hidden="true">${[0, 72, 144, 216, 288].map((r) => `<ellipse cx="20" cy="13" rx="4.5" ry="7" fill="${c}" transform="rotate(${r} 20 20)"/>`).join('')}<circle cx="20" cy="20" r="3.4" fill="#F2C94C"/></svg>`;
const leaf = `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M6 34 C 10 18 24 10 36 8 C 32 24 20 32 6 34Z" fill="#9CC27A"/><path d="M9 31 C 16 22 26 15 34 11" stroke="#6E9A4A" stroke-width="1.3" fill="none"/></svg>`;
const butterfly = `<svg viewBox="0 0 40 40" aria-hidden="true" class="pg-bfly"><g class="wing"><path d="M20 20 C 10 6 2 12 6 20 C 2 28 12 31 20 22Z" fill="#F7C46A" stroke="#F29A5C" stroke-width="1"/><path d="M20 20 C 30 6 38 12 34 20 C 38 28 28 31 20 22Z" fill="#F7C46A" stroke="#F29A5C" stroke-width="1"/></g><path d="M20 14 L20 26" stroke="#6b4a2f" stroke-width="1.6" stroke-linecap="round"/></svg>`;

// ===== قارئ الصفحات =====
function readerShell(pg) {
  if (!(pg >= 1 && pg <= TOTAL_PAGES)) return pageHead('المصحف') + empty('الصفحة مش موجودة', '<a class="btn primary" href="#/mushaf">رجوع للسور</a>');
  const r = reciter();
  return pageHead('المصحف', { sub: `صفحة ${num(pg)}`, actions: `<button class="icon-btn soft" data-act="font" aria-label="حجم الخط"><b style="font-size:.95rem">أ+</b></button>` }) + `
    <div class="reciter-bar"><span class="muted small">القارئ:</span>
      <div class="seg sm" id="recsel">${RECITERS.map((x) => `<button data-r="${x.id}" class="${x.id === r.id ? 'on' : ''}">${x.name}</button>`).join('')}</div></div>
    <section class="mushaf-frame" id="frame" style="--qf:${fontScale()}">
      <span class="pg-deco tl">${flower('#F3A9B4')}</span><span class="pg-deco tr">${butterfly}</span>
      <span class="pg-deco bl">${leaf}</span><span class="pg-deco br">${flower('#B9CD92')}</span>
      <div class="page-head-band" id="pgtop"></div>
      <div class="mushaf-page" id="page"><div class="loading-quran">${icon('reset', 22)}<p>لحظة، بنفتح الصفحة…</p></div></div>
      <div class="page-foot"><button class="icon-btn" data-act="prevpage" aria-label="الصفحة اللي قبلها">${icon('back', 20)}</button>
        <span class="pg-no">صفحة ${num(pg)} <small>من ${num(TOTAL_PAGES)}</small></span>
        <button class="icon-btn flip" data-act="nextpage" aria-label="الصفحة اللي بعدها">${icon('back', 20)}</button></div>
    </section>
    <div class="audio-bar" id="abar">
      <button class="icon-btn" data-act="prev" aria-label="الآية اللي قبلها">${icon('back', 22)}</button>
      <button class="play-big" data-act="toggle" aria-label="تشغيل">${icon('play', 26)}</button>
      <button class="icon-btn flip" data-act="next" aria-label="الآية اللي بعدها">${icon('back', 22)}</button>
      <button class="icon-btn ${repeatOne ? 'on-t' : ''}" data-act="repeat" aria-label="كرر الآية">${icon('reset', 20)}</button>
      <span class="ab-info" id="abinfo"></span>
    </div>`;
}

function mountReader(el, pg) {
  if (!(pg >= 1 && pg <= TOTAL_PAGES)) return;
  loadData().then(() => {
    renderPage(el, pg);
    update((st) => { st.quran.mushafPage = pg; }, { silent: true });
    if (cur.playing && pageOf(cur.s, cur.a) === pg) highlight(cur.s, cur.a, true);
  }).catch(() => { el.querySelector('#page').innerHTML = empty('مقدرناش نحمّل المصحف. اتأكد من النت وجرّب تاني.', '<button class="btn primary" onclick="location.reload()">جرّب تاني</button>'); });

  const go = (p) => { if (p >= 1 && p <= TOTAL_PAGES) location.hash = '#/mushaf/' + p; };
  el.addEventListener('click', (e) => {
    const v = e.target.closest('.v');
    if (v) { playAyah(+v.dataset.s, +v.dataset.a); return; }
    const a = e.target.closest('[data-act]')?.dataset.act;
    if (a === 'nextpage') go(pg + 1);
    if (a === 'prevpage') go(pg - 1);
    if (a === 'toggle') { if (cur.playing) pause(); else playAyah(cur.s || firstAyahOf(pg).s, cur.a || firstAyahOf(pg).a); }
    if (a === 'prev') stepAyah(-1);
    if (a === 'next') stepAyah(1);
    if (a === 'repeat') { repeatOne = !repeatOne; e.target.closest('[data-act]').classList.toggle('on-t', repeatOne); toast(repeatOne ? 'هيكرر الآية 🔁' : 'إلغاء التكرار'); }
    if (a === 'font') cycleFont(el);
  });
  el.querySelector('#recsel')?.addEventListener('click', (e) => {
    const r = e.target.closest('[data-r]')?.dataset.r; if (!r) return;
    update((st) => { st.settings.reciter = r; }, { silent: true });
    el.querySelectorAll('#recsel [data-r]').forEach((b) => b.classList.toggle('on', b.dataset.r === r));
    if (cur.playing) playAyah(cur.s, cur.a);
  });

  // سحب بين الصفحات
  const frame = el.querySelector('#frame');
  let sx = 0, sy = 0, tracking = false;
  frame.addEventListener('pointerdown', (e) => { if (e.target.closest('.v, button')) return; sx = e.clientX; sy = e.clientY; tracking = true; });
  frame.addEventListener('pointerup', (e) => {
    if (!tracking) return; tracking = false;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? pg + 1 : pg - 1); // يسار = الصفحة اللي بعدها
  });
  updateBar();
}

const firstAyahOf = (pg) => { const seg = PAGES.pages[pg - 1][0]; return { s: seg.s, a: seg.f }; };

function renderPage(el, pg) {
  const segs = PAGES.pages[pg - 1];
  const top = el.querySelector('#pgtop');
  const names = [...new Set(segs.map((g) => SURAHS[g.s - 1].name))];
  if (top) top.innerHTML = `<span class="pt-name">${names.map(esc).join(' · ')}</span><span class="pt-juz">الجزء ${num(juzOf(segs[0].s, segs[0].f))}</span>`;
  el.querySelector('#page').innerHTML = segs.map((seg) => {
    const verses = TEXT[seg.s - 1];
    let head = '';
    if (seg.f === 1) head = `<div class="surah-band"><span class="sb-orn">﴾</span><b>سورة ${esc(SURAHS[seg.s - 1].name)}</b><span class="sb-orn">﴿</span></div>` + (seg.s !== 1 && seg.s !== 9 ? '<p class="basmala">بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ</p>' : '');
    let body = '';
    for (let a = seg.f; a <= seg.t; a++) body += `<span class="v" data-s="${seg.s}" data-a="${a}">${esc(verses[a - 1])}<span class="ayah-num">${num(a)}</span></span> `;
    return head + `<p class="quran-flow">${body}</p>`;
  }).join('');
}

// جزء تقريبي من رقم الصفحة (كل جزء ~٢٠ صفحة بعد الفاتحة)
function juzOf(s, a) { const pg = pageOf(s, a); return Math.min(30, Math.max(1, Math.floor((pg - 2) / 20) + 1)); }

function nextAyah(s, a) {
  const total = SURAHS[s - 1].ayat;
  if (a < total) return { s, a: a + 1 };
  if (s < 114) return { s: s + 1, a: 1 };
  return null;
}
function prevAyah(s, a) {
  if (a > 1) return { s, a: a - 1 };
  if (s > 1) return { s: s - 1, a: SURAHS[s - 2].ayat };
  return null;
}
function stepAyah(dir) {
  const n = dir > 0 ? nextAyah(cur.s || 1, cur.a || 0) : prevAyah(cur.s || 1, cur.a || 1);
  if (n) playAyah(n.s, n.a);
}

function playAyah(s, a) {
  if (!audio || !s) return;
  cur = { s, a, playing: true };
  audio.src = audioUrl(reciter().folder, s, a);
  audio.play().catch(() => {});
  update((st) => { st.quran.mushafPage = pageOf(s, a); }, { silent: true });
  audio.onended = () => {
    if (repeatOne) return playAyah(s, a);
    const n = continuous && nextAyah(s, a);
    if (n) return playAyah(n.s, n.a);
    cur.playing = false; highlight(0); updateBar();
  };
  audio.onerror = () => { cur.playing = false; updateBar(); toast('مقدرناش نشغّل الصوت — اتأكد من النت', 'err'); };
  const pg = pageOf(s, a);
  const shown = +(location.hash.split('/')[2] || 0);
  if (pg !== shown) location.hash = '#/mushaf/' + pg; // هيعيد الرسم ويعمل highlight في mount
  else { highlight(s, a, true); updateBar(); }
}
function pause() { audio?.pause(); cur.playing = false; updateBar(); }

function highlight(s, a, scroll) {
  document.querySelectorAll('.v.ayah-on').forEach((v) => v.classList.remove('ayah-on'));
  if (!s) return;
  const v = document.querySelector(`.v[data-s="${s}"][data-a="${a}"]`);
  if (v) { v.classList.add('ayah-on'); if (scroll) v.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
}
function updateBar() {
  const btn = document.querySelector('[data-act="toggle"]');
  if (btn) btn.innerHTML = icon(cur.playing ? 'pause' : 'play', 26);
  const info = document.querySelector('#abinfo');
  if (info) info.textContent = cur.a ? `${esc(SURAHS[cur.s - 1]?.name)} · آية ${num(cur.a)}` : 'جاهز';
}

function cycleFont(el) {
  const steps = [0.9, 1, 1.15, 1.35, 1.6];
  const next = steps[(steps.indexOf(fontScale()) + 1) % steps.length] || 1;
  update((st) => { st.settings.quranFont = next; }, { silent: true });
  el.querySelector('#frame').style.setProperty('--qf', next);
  toast('حجم الخط: ' + num(Math.round(next * 100)) + '٪');
}

window.addEventListener('hashchange', () => {
  if (!location.hash.startsWith('#/mushaf') && audio && cur.playing) { audio.pause(); cur.playing = false; }
});
