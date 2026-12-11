import { getState, update } from '../store.js';
import { num, esc } from '../util.js';
import { pageHead, toast, empty } from '../ui.js';
import { icon } from '../art.js';
import { SURAHS } from '../data/quran.js';

// القرّاء — الصوت بيتشغّل من everyayah.com (مصدر مشهور وثابت)، آية آية
const RECITERS = [
  { id: 'abdulbasit', name: 'عبد الباسط عبد الصمد', folder: 'Abdul_Basit_Murattal_192kbps' },
  { id: 'minshawi', name: 'محمد صديق المنشاوي', folder: 'Minshawy_Murattal_128kbps' },
];
const pad3 = (n) => String(n).padStart(3, '0');
const audioUrl = (folder, s, a) => `https://everyayah.com/data/${folder}/${pad3(s)}${pad3(a)}.mp3`;

let TEXT = null; // مصفوفة السور، كل سورة مصفوفة آيات
let loading = null;
let search = '';

// حالة التشغيل
const audio = typeof Audio !== 'undefined' ? new Audio() : null;
let cur = { surah: 0, ayah: 0, playing: false };
let continuous = true;
let repeatOne = false;

async function loadText() {
  if (TEXT) return TEXT;
  if (!loading) loading = fetch('data/quran-uthmani.json').then((r) => { if (!r.ok) throw new Error('load'); return r.json(); }).then((d) => { TEXT = d; return d; });
  return loading;
}

const reciter = () => RECITERS.find((r) => r.id === (getState().settings.reciter || 'abdulbasit')) || RECITERS[0];
const fontScale = () => getState().settings.quranFont || 1;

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

// ================= قائمة السور =================
function surahList() {
  const s = getState();
  const bm = s.quran?.bookmark;
  const q = search.trim();
  const list = SURAHS.filter((su) => !q || su.name.includes(q) || String(su.n) === q || String(num(su.n)) === q);
  return pageHead('المصحف', { sub: 'القرآن الكريم 🤍' }) + `
    ${bm ? `<a class="card continue-read" href="#/mushaf/${bm.surah}?a=${bm.ayah}"><div><small class="muted">تابع قراءتك</small><b>${esc(SURAHS[bm.surah - 1]?.name)} · آية ${num(bm.ayah)}</b></div><span class="go">${icon('back', 18)}</span></a>` : ''}
    <label class="search">${icon('search', 18)}<input id="q" type="search" inputmode="search" placeholder="دوّر على سورة…" value="${esc(search)}" aria-label="بحث"></label>
    <section class="card surah-list" id="list">${listRows(list)}</section>`;
}
function listRows(list) {
  if (!list.length) return empty('مفيش سورة بالاسم ده');
  return list.map((su) => `<a class="surah-row" href="#/mushaf/${su.n}">
    <span class="s-num">${num(su.n)}</span>
    <span class="grow"><b>${esc(su.name)}</b><small class="muted">${num(su.ayat)} آية · صفحة ${num(su.page)}</small></span>
    <span class="s-type">${su.n === 9 ? '' : ''}</span><span class="go">${icon('back', 16)}</span></a>`).join('');
}
function mountList(el) {
  const q = el.querySelector('#q');
  q?.addEventListener('input', () => { search = q.value; el.querySelector('#list').innerHTML = listRows(SURAHS.filter((su) => { const t = search.trim(); return !t || su.name.includes(t) || String(su.n) === t; })); });
}

// ================= القارئ =================
function readerShell(sNum) {
  const su = SURAHS[sNum - 1];
  if (!su) return pageHead('المصحف') + empty('السورة مش موجودة', '<a class="btn primary" href="#/mushaf">رجوع للسور</a>');
  const r = reciter();
  const fs = fontScale();
  return pageHead(su.name, { sub: `${num(su.ayat)} آية`, actions: `<button class="icon-btn soft" data-act="font" aria-label="حجم الخط">${icon('search', 20)}</button>` }) + `
    <div class="reciter-bar">
      <span class="muted small">القارئ:</span>
      <div class="seg sm" id="recsel">${RECITERS.map((x) => `<button data-r="${x.id}" class="${x.id === r.id ? 'on' : ''}">${x.name}</button>`).join('')}</div>
    </div>
    <section class="card mushaf-page" id="page" style="--qf:${fs}">
      <div class="loading-quran">${icon('reset', 22)}<p>لحظة، بنفتح السورة…</p></div>
    </section>
    <div class="audio-bar" id="abar" hidden>
      <button class="icon-btn" data-act="prev" aria-label="الآية اللي قبلها">${icon('back', 22)}</button>
      <button class="play-big" data-act="toggle" aria-label="تشغيل">${icon('play', 26)}</button>
      <button class="icon-btn flip" data-act="next" aria-label="الآية اللي بعدها">${icon('back', 22)}</button>
      <button class="icon-btn ${repeatOne ? 'on-t' : ''}" data-act="repeat" aria-label="كرر الآية">${icon('reset', 20)}</button>
      <span class="ab-info" id="abinfo"></span>
    </div>`;
}

function mountReader(el, sNum) {
  const su = SURAHS[sNum - 1];
  if (!su) return;
  const page = el.querySelector('#page');
  const abar = el.querySelector('#abar');
  const params = new URLSearchParams(location.hash.split('?')[1] || '');
  const jumpAyah = +params.get('a') || 0;

  loadText().then((data) => {
    const verses = data[sNum - 1];
    if (!verses) { page.innerHTML = empty('مش لاقيين السورة'); return; }
    const basmala = sNum !== 1 && sNum !== 9;
    page.innerHTML = `${basmala ? '<p class="basmala">بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ</p>' : ''}
      <p class="quran-flow">${verses.map((t, i) => `<span class="v" data-a="${i + 1}">${esc(t)} <span class="ayah-num">${num(i + 1)}</span> </span>`).join('')}</p>`;
    bookmark(sNum, jumpAyah || 1);
    if (jumpAyah) setTimeout(() => scrollToAyah(el, jumpAyah), 200);
  }).catch(() => { page.innerHTML = empty('مقدرناش نحمّل المصحف. اتأكد من النت وجرّب تاني.', '<button class="btn primary" onclick="location.reload()">جرّب تاني</button>'); });

  // تشغيل عند الضغط على آية
  page.addEventListener('click', (e) => {
    const v = e.target.closest('.v');
    if (v) playAyah(el, sNum, +v.dataset.a);
  });

  // شريط الصوت
  abar.hidden = false;
  el.addEventListener('click', (e) => {
    const a = e.target.closest('[data-act]')?.dataset.act;
    if (a === 'toggle') { if (cur.playing && cur.surah === sNum) pause(el); else playAyah(el, sNum, cur.surah === sNum && cur.ayah ? cur.ayah : 1); }
    if (a === 'prev' && cur.ayah > 1) playAyah(el, sNum, cur.ayah - 1);
    if (a === 'next' && cur.ayah < su.ayat) playAyah(el, sNum, cur.ayah + 1);
    if (a === 'repeat') { repeatOne = !repeatOne; e.target.closest('[data-act]').classList.toggle('on-t', repeatOne); toast(repeatOne ? 'هيكرر الآية 🔁' : 'إلغاء التكرار'); }
    if (a === 'font') cycleFont(el);
  });
  el.querySelector('#recsel')?.addEventListener('click', (e) => {
    const r = e.target.closest('[data-r]')?.dataset.r;
    if (!r) return;
    update((st) => { st.settings.reciter = r; }, { silent: true });
    el.querySelectorAll('#recsel [data-r]').forEach((b) => b.classList.toggle('on', b.dataset.r === r));
    if (cur.playing && cur.surah === sNum) playAyah(el, sNum, cur.ayah); // كمّل بنفس الآية بصوت القارئ الجديد
  });
  updateBar(el);
}

function playAyah(el, surah, ayah) {
  if (!audio) return;
  cur = { surah, ayah, playing: true };
  audio.src = audioUrl(reciter().folder, surah, ayah);
  audio.play().catch(() => {});
  highlight(el, ayah, true);
  bookmark(surah, ayah);
  updateBar(el);
  audio.onended = () => {
    if (repeatOne) return playAyah(el, surah, ayah);
    const total = SURAHS[surah - 1].ayat;
    if (continuous && ayah < total) return playAyah(el, surah, ayah + 1);
    cur.playing = false; highlight(el, 0); updateBar(el);
  };
  audio.onerror = () => { cur.playing = false; updateBar(el); toast('مقدرناش نشغّل الصوت — اتأكد من النت', 'err'); };
}
function pause(el) { audio?.pause(); cur.playing = false; updateBar(el); }

function highlight(el, ayah, scroll) {
  el.querySelectorAll('.v.ayah-on').forEach((v) => v.classList.remove('ayah-on'));
  if (!ayah) return;
  const v = el.querySelector(`.v[data-a="${ayah}"]`);
  if (v) { v.classList.add('ayah-on'); if (scroll) v.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
}
function scrollToAyah(el, ayah) { highlight(el, ayah, true); }

function updateBar(el) {
  const btn = el.querySelector('[data-act="toggle"]');
  if (btn) btn.innerHTML = icon(cur.playing ? 'pause' : 'play', 26);
  const info = el.querySelector('#abinfo');
  if (info) info.textContent = cur.ayah ? `آية ${num(cur.ayah)}` : 'جاهز';
}

function bookmark(surah, ayah) {
  const s = getState();
  if (s.quran?.bookmark?.surah === surah && s.quran?.bookmark?.ayah === ayah) return;
  update((st) => { st.quran.bookmark = { surah, ayah }; }, { silent: true });
}

function cycleFont(el) {
  const steps = [0.9, 1, 1.15, 1.35, 1.6];
  const cur2 = fontScale();
  const next = steps[(steps.indexOf(cur2) + 1) % steps.length] || 1;
  update((st) => { st.settings.quranFont = next; }, { silent: true });
  el.querySelector('#page').style.setProperty('--qf', next);
  toast('حجم الخط: ' + num(Math.round(next * 100)) + '٪');
}

// نوقّف الصوت لما نسيب الشاشة
window.addEventListener('hashchange', () => {
  if (!location.hash.startsWith('#/mushaf') && audio && cur.playing) { audio.pause(); cur.playing = false; }
});
