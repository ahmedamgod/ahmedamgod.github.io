import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, ImageOff, X } from 'lucide-react';
import { useLang } from '../lib/i18n';

/** Full-screen photo viewer: swipe / arrows to move, tap the background or ✕ to close. */
export function Lightbox({ images, index, onClose }: { images: string[]; index: number | null; onClose: () => void }) {
  const { tr } = useLang();
  const [i, setI] = useState(index ?? 0);
  const [failed, setFailed] = useState<Record<string, boolean>>({});
  const startX = useRef<number | null>(null);
  useEffect(() => { if (index !== null) setI(index); }, [index]);
  useEffect(() => {
    if (index === null) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); if (e.key === 'ArrowLeft') go(1); if (e.key === 'ArrowRight') go(-1); };
    const back = () => onClose();
    window.addEventListener('keydown', key);
    history.pushState({ lightbox: true }, ''); window.addEventListener('popstate', back);   // phone back button closes it
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('popstate', back); document.body.style.overflow = prev; if (history.state?.lightbox) history.back(); };
  }, [index === null]); // eslint-disable-line react-hooks/exhaustive-deps
  if (index === null || !images.length) return null;
  const go = (d: number) => setI((x) => (x + d + images.length) % images.length);
  const src = images[i];
  return createPortal(
    <div className="lightbox" onClick={onClose}
      onTouchStart={(e) => { startX.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => { if (startX.current === null) return; const dx = e.changedTouches[0].clientX - startX.current; startX.current = null; if (Math.abs(dx) > 50) go(dx > 0 ? 1 : -1); }}>
      <button className="lb-close" onClick={onClose} aria-label={tr('إغلاق', 'Close')}><X size={24} /></button>
      {failed[src]
        ? <div className="lb-fail"><ImageOff size={40} /><span>{tr('الصورة مش بتحمّل', 'Image failed to load')}</span></div>
        : <img src={src} alt="" onClick={(e) => e.stopPropagation()} onError={() => setFailed((f) => ({ ...f, [src]: true }))} />}
      {images.length > 1 && <>
        <button className="lb-nav lb-prev" onClick={(e) => { e.stopPropagation(); go(-1); }} aria-label={tr('السابقة', 'Previous')}><ChevronRight size={28} /></button>
        <button className="lb-nav lb-next" onClick={(e) => { e.stopPropagation(); go(1); }} aria-label={tr('التالية', 'Next')}><ChevronLeft size={28} /></button>
        <div className="lb-count" dir="ltr">{i + 1} / {images.length}</div>
      </>}
    </div>, document.body);
}

/** Image that shows a clear "failed" tile instead of a blank box. */
export function SafeImg({ src, className, style, onClick, alt = '' }: { src: string; className?: string; style?: React.CSSProperties; onClick?: () => void; alt?: string }) {
  const { tr } = useLang();
  const [bad, setBad] = useState(false);
  useEffect(() => setBad(false), [src]);
  return bad
    ? <span className={`${className ?? ''} img-bad`} style={style} onClick={onClick} title={tr('الصورة مش بتحمّل', 'Image failed to load')}><ImageOff size={20} /><small>{tr('مش بتحمّل', 'Failed')}</small></span>
    : <img src={src} alt={alt} className={className} style={style} onClick={onClick} onError={() => setBad(true)} loading="lazy" />;
}
