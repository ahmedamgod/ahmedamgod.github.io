import { useRef, useState } from 'react';
import { ImagePlus, X, Loader2 } from 'lucide-react';
import { uploadImage } from '../lib/supabase';
import { useLang } from '../lib/i18n';
import { errorMessage } from '../lib/format';
import { useToast } from './ui';
import { Lightbox, SafeImg } from './Lightbox';

/** Uploads to Supabase Storage (bucket "media", folder = user id) and returns public URLs. */
export function ImageUpload({ value, onChange, max = 1, folder, wide }: {
  value: string[]; onChange: (urls: string[]) => void; max?: number; folder: string; wide?: boolean;
}) {
  const [view, setView] = useState<number | null>(null);
  const size = wide ? { width: 220, height: 110 } : { width: 110, height: 110 };
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const { tr } = useLang();
  const toast = useToast();

  async function pick(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    try {
      const urls: string[] = [];
      for (const f of Array.from(files).slice(0, max - value.length)) urls.push(await uploadImage(f, folder));
      onChange(max === 1 ? urls.slice(0, 1) : [...value, ...urls]);
    } catch (e) { toast(errorMessage(e, tr), 'danger'); }
    finally { setBusy(false); if (input.current) input.current.value = ''; }
  }

  return (
    <div className="img-grid">
      {value.map((u, i) => (
        <div key={u} className="img-thumb-wrap">
          <SafeImg src={u} className="img-thumb" style={{ ...size, cursor: 'zoom-in' }} onClick={() => setView(i)} />
          <button type="button" aria-label={tr('حذف', 'Remove')} onClick={() => onChange(value.filter((x) => x !== u))}><X size={14} /></button>
        </div>
      ))}
      {value.length < max && (
        <button type="button" className="upload-tile" style={size} onClick={() => input.current?.click()} disabled={busy} aria-label={tr('رفع صورة', 'Upload image')}>
          {busy ? <Loader2 className="spin" /> : <ImagePlus />}
        </button>
      )}
      <Lightbox images={value} index={view} onClose={() => setView(null)} />
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple={max > 1} hidden onChange={(e) => pick(e.target.files)} />
    </div>
  );
}
