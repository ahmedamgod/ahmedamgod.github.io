import { useEffect, useRef, useState } from 'react';
import { refreshAll } from '../lib/data';
import { haptic } from '../lib/fx';
import { AnimatedLogo } from './AnimatedLogo';

const THRESHOLD = 72;   // px of finger travel needed to refresh
const MAX = 120;

/**
 * Pull down at the top of any screen: the Souq logo follows the finger and
 * spins; release past the threshold and it bounces + pulses while all data
 * on the screen is reloaded in place.
 */
export function PullToRefresh() {
  const [pull, setPull] = useState(0);
  const [busy, setBusy] = useState(false);
  const start = useRef<number | null>(null);
  const armed = useRef(false);
  const pullRef = useRef(0);
  const busyRef = useRef(false);

  useEffect(() => {
    const blocked = (t: EventTarget | null) =>
      !!(t as HTMLElement)?.closest?.('.mapbox, .modal-backdrop, .dash-side, input, textarea, select, .post-slides, .hscroll');
    const onStart = (e: TouchEvent) => {
      if (busyRef.current || e.touches.length !== 1 || window.scrollY > 0 || blocked(e.target)) { start.current = null; return; }
      start.current = e.touches[0].clientY; armed.current = false;
    };
    const onMove = (e: TouchEvent) => {
      if (start.current === null) return;
      const dy = e.touches[0].clientY - start.current;
      if (dy <= 0 || window.scrollY > 0) { if (pullRef.current) { pullRef.current = 0; setPull(0); } return; }
      const d = Math.min(MAX, dy * 0.55);           // resistance
      pullRef.current = d; setPull(d);
      if (d >= THRESHOLD && !armed.current) { armed.current = true; haptic(10); }
      if (d < THRESHOLD) armed.current = false;
      if (e.cancelable) e.preventDefault();
    };
    const onEnd = async () => {
      if (start.current === null) return;
      start.current = null;
      if (pullRef.current >= THRESHOLD) {
        busyRef.current = true; setBusy(true); setPull(THRESHOLD);
        const t0 = Date.now();
        await refreshAll();
        const wait = Math.max(0, 900 - (Date.now() - t0));   // let the animation be seen
        setTimeout(() => { busyRef.current = false; setBusy(false); pullRef.current = 0; setPull(0); haptic(8); }, wait);
      } else { pullRef.current = 0; setPull(0); }
    };
    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onEnd);
    window.addEventListener('touchcancel', onEnd);
    return () => {
      window.removeEventListener('touchstart', onStart); window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd); window.removeEventListener('touchcancel', onEnd);
    };
  }, []);

  if (!pull && !busy) return null;
  const p = Math.min(1, pull / THRESHOLD);
  return (
    <div className={`ptr ${busy ? 'ptr-busy' : ''} ${p >= 1 ? 'ptr-ready' : ''}`} style={{ transform: `translate(-50%, ${pull - 56}px)` }} aria-live="polite">
      <div className="ptr-bubble" style={{ transform: busy ? undefined : `rotate(${pull * 3}deg) scale(${0.55 + p * 0.45})`, opacity: 0.3 + p * 0.7 }}>
        <AnimatedLogo size={40} variant={busy ? 'pulse' : 'mini'} />
      </div>
    </div>
  );
}
