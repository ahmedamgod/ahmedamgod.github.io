// Small "life" effects: haptics and a lightweight confetti burst (no library).
export function haptic(ms: number | number[] = 12) { try { navigator.vibrate?.(ms); } catch { /* ignore */ } }

export function confetti(opts: { count?: number; x?: number; y?: number } = {}) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const colors = ['#2E8B57', '#F59E0B', '#123C32', '#34d399', '#fbbf24', '#ffffff'];
  const n = opts.count ?? 90;
  const x0 = opts.x ?? window.innerWidth / 2, y0 = opts.y ?? window.innerHeight / 3;
  const layer = document.createElement('div');
  layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:300;overflow:hidden';
  document.body.appendChild(layer);
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i');
    const size = 6 + Math.random() * 7;
    const ang = Math.random() * Math.PI * 2, speed = 120 + Math.random() * 320;
    const dx = Math.cos(ang) * speed, dy = Math.sin(ang) * speed - 220;
    p.style.cssText = `position:absolute;left:${x0}px;top:${y0}px;width:${size}px;height:${size * (Math.random() > .5 ? 1 : .45)}px;background:${colors[i % colors.length]};border-radius:${Math.random() > .6 ? '50%' : '2px'}`;
    layer.appendChild(p);
    p.animate([
      { transform: 'translate(0,0) rotate(0)', opacity: 1 },
      { transform: `translate(${dx}px, ${dy + 600}px) rotate(${Math.random() * 720}deg)`, opacity: 0 },
    ], { duration: 1400 + Math.random() * 900, easing: 'cubic-bezier(.2,.6,.4,1)', fill: 'forwards' });
  }
  setTimeout(() => layer.remove(), 2600);
}

export function greeting(tr: (a: string, b: string) => string) {
  const h = new Date().getHours();
  if (h >= 5 && h < 12) return tr('صباح الخير ☀️', 'Good morning ☀️');
  if (h >= 12 && h < 17) return tr('نهارك سعيد 🌤️', 'Good afternoon 🌤️');
  if (h >= 17 && h < 22) return tr('مساء الخير 🌇', 'Good evening 🌇');
  return tr('سهرانين؟ 🌙', 'Up late? 🌙');
}
