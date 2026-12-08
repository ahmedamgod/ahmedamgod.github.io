// التحديثات: لما ينزل إصدار جديد بيظهر شريط "فيه تحديث جديد"، وتقدر كمان تدوّر يدوي من الإعدادات
// وفيه بوابة تحديث إجبارية: لو الإصدار أقدم من أقل إصدار مسموح (version.json)، بيتقفل بشاشة لطيفة
export const APP_VERSION = '1.6.6';

let reg = null;
let waiting = null;
let userRequested = false;

const emit = () => window.dispatchEvent(new Event('rehla:update'));
export const hasUpdate = () => !!waiting;

function setWaiting(w) {
  waiting = w;
  showBar();
  emit();
}

function track(sw) {
  if (!sw) return;
  sw.addEventListener('statechange', () => {
    if (sw.state === 'installed' && navigator.serviceWorker.controller) setWaiting(sw);
  });
}

export async function initUpdates() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  try {
    reg = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
  } catch { return; }
  if (!reg) return;
  if (reg.waiting && navigator.serviceWorker.controller) setWaiting(reg.waiting);
  track(reg.installing);
  reg.addEventListener('updatefound', () => track(reg.installing));
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (userRequested) location.reload();
    else if (hadController && !waiting) setWaiting(navigator.serviceWorker.controller); // الإصدار الجديد اشتغل — نعرض "حدّث"
  });
  // دوّر على تحديث كل شوية ولما ترجع للتطبيق
  setInterval(() => reg.update().catch(() => {}), 30 * 60e3);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
}

export function applyUpdate() {
  userRequested = true;
  const bar = document.getElementById('update-bar');
  if (bar) bar.querySelector('button').textContent = 'بيحدّث…';
  if (waiting && waiting.state === 'installed') waiting.postMessage({ type: 'SKIP_WAITING' });
  else { location.reload(); return; }
  setTimeout(() => location.reload(), 4000); // احتياطي
}

// زرار "دوّر على تحديث" — بيرجع: found | latest | offline | unsupported
export async function checkNow() {
  if (!reg) return 'unsupported';
  if (waiting) return 'found';
  if (!navigator.onLine) return 'offline';
  try { await reg.update(); } catch { return 'offline'; }
  const sw = reg.installing;
  if (sw) {
    await new Promise((res) => {
      const t = setTimeout(res, 20000);
      sw.addEventListener('statechange', () => { if (sw.state === 'installed' || sw.state === 'redundant') { clearTimeout(t); res(); } });
    });
  }
  if (reg.waiting && navigator.serviceWorker.controller) { setWaiting(reg.waiting); return 'found'; }
  return waiting ? 'found' : 'latest';
}

// ===== بوابة التحديث الإجباري =====
function cmpVer(a, b) {
  const pa = String(a).split('.').map(Number), pb = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) { const d = (pa[i] || 0) - (pb[i] || 0); if (d) return d; }
  return 0;
}

export async function checkRequired() {
  if (document.getElementById('forced-update')) return;
  let data;
  try {
    const r = await fetch('./version.json?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) return;
    data = await r.json();
  } catch { return; } // أوفلاين أو مفيش رد — منحظرش
  if (data && data.min && cmpVer(APP_VERSION, data.min) < 0) showForced();
}

function showForced() {
  if (document.getElementById('forced-update')) return;
  const d = document.createElement('div');
  d.id = 'forced-update';
  d.innerHTML = `<div class="fu-in">
    <img src="icons/logo-full.png" width="190" height="190" alt="رحلة" class="splash-logo">
    <h2>فيه إصدار جديد من رحلة 🌿</h2>
    <p>نزّلنا تحديث جديد وفيه تحسينات. عشان تكمّل رحلتك، حدّث للإصدار الأخير — دقيقة واحدة وكل حاجة بياناتك زي ما هي.</p>
    <button class="btn primary lg" id="fu-go">حدّث دلوقتي</button>
    <p class="fu-note">بياناتك محفوظة ومش هتروح 🤍</p></div>`;
  document.body.appendChild(d);
  d.querySelector('#fu-go').onclick = hardReload;
}

async function hardReload() {
  const btn = document.getElementById('fu-go');
  if (btn) { btn.textContent = 'بيحدّث…'; btn.disabled = true; }
  try {
    const regs = (navigator.serviceWorker && (await navigator.serviceWorker.getRegistrations())) || [];
    await Promise.all(regs.map((r) => r.unregister()));
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('rehla')).map((k) => caches.delete(k)));
  } catch {}
  location.reload();
}

function showBar() {
  if (document.getElementById('update-bar')) return;
  const bar = document.createElement('div');
  bar.id = 'update-bar';
  bar.setAttribute('role', 'status');
  bar.innerHTML = `<span class="ub-ic">✨</span><span class="grow">فيه تحديث جديد لرحلة</span><button class="btn primary sm" type="button">حدّث دلوقتي</button>`;
  bar.querySelector('button').onclick = applyUpdate;
  document.body.appendChild(bar);
}
