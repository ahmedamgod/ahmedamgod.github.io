import { useRef, useState } from 'react';
import { Download, FileSpreadsheet, Upload, Loader2, Check, AlertTriangle } from 'lucide-react';
import { supabase, must } from '../../lib/supabase';
import { useLang } from '../../lib/i18n';
import { errorMessage, money } from '../../lib/format';
import type { MenuSection, Product } from '../../lib/types';
import { Modal, useToast } from '../../components/ui';
import { isApp, saveBlob } from '../../lib/native';

/**
 * Bulk products through an Excel sheet: download a ready sheet (current products, or
 * examples when the menu is empty), fill it in Excel / Google Sheets, upload it back.
 * Rows whose name matches an existing product update it; the rest become new products.
 */

type Field = 'section' | 'name' | 'price' | 'old' | 'desc' | 'available' | 'name_en' | 'image';
const COLS: { f: Field; ar: string; en: string; width: number; aliases: string[] }[] = [
  { f: 'section', ar: 'القسم', en: 'Section', width: 18, aliases: ['قسم', 'التصنيف', 'section', 'category'] },
  { f: 'name', ar: 'اسم المنتج', en: 'Product name', width: 30, aliases: ['الاسم', 'المنتج', 'اسم', 'name', 'product'] },
  { f: 'price', ar: 'السعر', en: 'Price', width: 10, aliases: ['سعر', 'price'] },
  { f: 'old', ar: 'السعر قبل الخصم', en: 'Old price', width: 16, aliases: ['قبل الخصم', 'السعر القديم', 'old price', 'compare'] },
  { f: 'desc', ar: 'الوصف', en: 'Description', width: 40, aliases: ['وصف', 'المكونات', 'description'] },
  { f: 'available', ar: 'متوفر', en: 'Available', width: 10, aliases: ['متاح', 'available'] },
  { f: 'name_en', ar: 'الاسم بالإنجليزي', en: 'English name', width: 24, aliases: ['english', 'name en', 'name_en'] },
  { f: 'image', ar: 'رابط الصورة', en: 'Image link', width: 40, aliases: ['صورة', 'الصورة', 'image', 'photo'] },
];
const EXAMPLES = [
  ['سندوتشات', 'مثال: شاورما فراخ', 45, 55, 'عيش سوري، ثومية، مخلل', 'نعم', 'Chicken shawarma', ''],
  ['سندوتشات', 'مثال: كفتة', 40, '', '', 'نعم', '', ''],
  ['مشروبات', 'مثال: بيبسي كانز', 15, '', '', 'لا', 'Pepsi can', ''],
];

interface Row {
  line: number; section: string; name: string; price: number; old: number | null; desc: string; available: boolean;
  name_en: string; image: string; errors: string[]; warn: string[]; match?: Product; skip?: boolean;
}

const norm = (s: unknown) => String(s ?? '').replace(/[ًٌٍَُِّْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
  .replace(/\s+/g, ' ').trim().toLowerCase();
const digits = (s: string) => s.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
function num(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
  const s = digits(String(v)).replace(/٫/g, '.').replace(/[,،\s]/g, '').replace(/(ج\.?م|جنيه|ج|egp|le)$/i, '');
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}
function yes(v: unknown): boolean {
  if (v === null || v === undefined || v === '') return true;
  if (typeof v === 'boolean') return v;
  return !['لا', 'لأ', 'no', 'n', '0', 'false', 'مش متوفر', 'غير متوفر', 'خلص', '✗', 'x'].includes(norm(v));
}

/** Tiny CSV reader (Google Sheets "download as CSV"), handles quotes and commas inside quotes. */
function parseCsv(text: string): string[][] {
  const out: string[][] = []; let row: string[] = []; let cell = ''; let q = false;
  const t = text.replace(/^﻿/, '');
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"' && t[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; continue; }
    if (c === '"') q = true;
    else if (c === ',' || c === ';' || c === '\t') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(cell); out.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); out.push(row); }
  return out;
}

export function ProductSheet({ shopId, products, sections, onDone }: {
  shopId: string; products: Product[]; sections: MenuSection[]; onDone: () => void;
}) {
  const { tr, lang } = useLang();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<'' | 'down' | 'read' | 'save'>('');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [progress, setProgress] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const head = (c: (typeof COLS)[number]) => (lang === 'en' ? c.en : c.ar);

  async function download() {
    setBusy('down');
    try {
      const { default: writeXlsxFile } = await import('write-excel-file/browser');
      const secName = (id?: string | null) => sections.find((s) => s.id === id)?.name ?? '';
      const body = products.length
        ? [...products].sort((a, b) => (sections.findIndex((s) => s.id === a.section_id) - sections.findIndex((s) => s.id === b.section_id)) || a.sort_order - b.sort_order)
          .map((p) => [secName(p.section_id), p.name, Number(p.price), p.compare_at_price ? Number(p.compare_at_price) : '', p.description ?? '',
            p.is_available ? 'نعم' : 'لا', p.name_en ?? '', [...(p.product_images ?? [])].sort((a, b) => a.sort_order - b.sort_order)[0]?.url ?? ''])
        : EXAMPLES;
      const cell = (v: unknown) => (v === '' || v === null || v === undefined ? null : typeof v === 'number' ? { value: v, type: Number } : { value: String(v), type: String });
      const header = COLS.map((c) => ({ value: head(c), fontWeight: 'bold' as const, backgroundColor: '#123C32', color: '#FFFFFF', align: 'center' as const }));
      const help = [
        [{ value: tr('إزاي تملا الشيت', 'How to fill the sheet'), fontWeight: 'bold' as const }],
        [tr('• كل سطر = منتج واحد. "اسم المنتج" و"السعر" لازم يتكتبوا، الباقي اختياري.', '• One row per product. Name and price are required; the rest is optional.')],
        [tr('• القسم: اكتب اسم القسم (مثلاً: سندوتشات). لو القسم مش موجود هيتعمل لوحده.', '• Section: type its name; missing sections are created automatically.')],
        [tr('• السعر قبل الخصم: لو فيه عرض اكتب السعر القديم (لازم يكون أكبر من السعر).', '• Old price: only for offers, must be higher than the price.')],
        [tr('• متوفر: نعم أو لا. لو سبته فاضي يبقى متوفر.', '• Available: yes or no. Empty means available.')],
        [tr('• رابط الصورة: اختياري، لينك صورة مباشر يبدأ بـ https. أسهل تضيف الصور من التطبيق بعدين.', '• Image link: optional direct https link. Adding photos in the app later is easier.')],
        [tr('• لو اسم المنتج موجود عندك قبل كده، السطر بيعدّل المنتج (السعر مثلاً) بدل ما يكرره.', '• A row whose name already exists updates that product instead of duplicating it.')],
        [tr('• السطور اللي بتبدأ بـ "مثال:" بتتجاهل. امسحها واكتب منتجاتك.', '• Rows starting with "مثال:" are ignored; replace them with yours.')],
        [tr('• بعد ما تخلص: احفظ الملف وارفعه من زرار "ارفع الشيت" في التطبيق.', '• When done: save the file and upload it with "Upload sheet".')],
      ].map((r) => r.map((c) => (typeof c === 'string' ? { value: c, type: String } : c)));
      const blob = await writeXlsxFile([
        { sheet: tr('المنتجات', 'Products'), data: [header, ...body.map((r) => r.map(cell))], columns: COLS.map((c) => ({ width: c.width })), rightToLeft: lang !== 'en', stickyRowsCount: 1 },
        { sheet: tr('طريقة الملء', 'How to'), data: help, columns: [{ width: 90 }], rightToLeft: lang !== 'en' },
      ]).toBlob();
      await saveBlob(new Blob([blob], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
        `souq-products-${new Date().toISOString().slice(0, 10)}.xlsx`);
      if (isApp()) toast(tr('الشيت اتحفظ في مجلد التنزيلات (Download)', 'Saved to the Download folder'), 'info');
    } catch (e) { toast(errorMessage(e, tr), 'danger'); }
    finally { setBusy(''); }
  }

  async function read(f: File) {
    setBusy('read');
    try {
      let grid: unknown[][];
      if (/\.csv$/i.test(f.name) || f.type === 'text/csv') grid = parseCsv(await f.text());
      else {
        const { default: readXlsxFile } = await import('read-excel-file/browser');
        const sheets = await readXlsxFile(f);
        // the products sheet is the one that has a "name" column header
        grid = (sheets.find((s) => s.data.slice(0, 5).some((r) => r.some((c) => COLS[1].aliases.concat(COLS[1].ar, COLS[1].en).some((a) => norm(c).includes(norm(a)))))) ?? sheets[0])?.data ?? [];
      }
      setRows(toRows(grid));
    } catch (e) {
      toast(tr('الملف ده مش شيت إكسيل سليم. احفظه بصيغة xlsx وجرب تاني.', 'This is not a valid Excel file. Save as .xlsx and try again.') + ` (${errorMessage(e, tr)})`, 'danger');
    } finally { setBusy(''); if (file.current) file.current.value = ''; }
  }

  function toRows(grid: unknown[][]): Row[] {
    // find the header row within the first 5 rows
    let hi = grid.slice(0, 5).findIndex((r) => r.some((c) => { const n = norm(c); return n && [COLS[1].ar, COLS[1].en, ...COLS[1].aliases].some((a) => n === norm(a) || n.includes(norm(a))); }));
    if (hi < 0) hi = 0;
    const idx: Partial<Record<Field, number>> = {};
    grid[hi]?.forEach((c, i) => {
      const n = norm(c); if (!n) return;
      // exact/longer names first so "السعر قبل الخصم" doesn't land on "السعر"
      const hit = [...COLS].sort((a, b) => b.ar.length - a.ar.length).find((col) => [col.ar, col.en, ...col.aliases].some((a) => n === norm(a)))
        ?? [...COLS].sort((a, b) => b.ar.length - a.ar.length).find((col) => [col.ar, col.en, ...col.aliases].some((a) => n.includes(norm(a))));
      if (hit && idx[hit.f] === undefined) idx[hit.f] = i;
    });
    if (idx.name === undefined) { idx.section ??= 0; idx.name = 1; idx.price ??= 2; } // no headers: assume template order
    const get = (r: unknown[], f: Field) => (idx[f] === undefined ? '' : r[idx[f]!]);
    const byName = new Map(products.map((p) => [norm(p.name), p]));
    const seen = new Map<string, number>();
    const out: Row[] = [];
    grid.slice(hi + 1).forEach((r, k) => {
      if (!r || r.every((c) => c === null || c === undefined || String(c).trim() === '')) return;
      const name = String(get(r, 'name') ?? '').trim();
      if (/^مثال\s*[:：]/.test(name)) return;
      const price = num(get(r, 'price')); let old = num(get(r, 'old'));
      const image = String(get(r, 'image') ?? '').trim();
      const row: Row = { line: hi + k + 2, section: String(get(r, 'section') ?? '').trim().slice(0, 60), name: name.slice(0, 120), price: price ?? NaN, old: null,
        desc: String(get(r, 'desc') ?? '').trim().slice(0, 2000), available: yes(get(r, 'available')), name_en: String(get(r, 'name_en') ?? '').trim().slice(0, 120),
        image: '', errors: [], warn: [] };
      if (!name) row.errors.push(tr('من غير اسم', 'no name'));
      if (price === null) row.errors.push(tr('من غير سعر', 'no price'));
      else if (Number.isNaN(price) || price < 0 || price > 99999999) row.errors.push(tr('السعر مش رقم', 'price is not a number'));
      if (old !== null && (Number.isNaN(old) || !(old > (price ?? 0)))) { row.warn.push(tr('السعر قبل الخصم اتشال (لازم يكون أكبر من السعر)', 'old price dropped (must be higher)')); old = null; }
      row.old = old;
      if (image) { if (/^https:\/\/\S+$/i.test(image) && image.length <= 1000) row.image = image; else row.warn.push(tr('رابط الصورة مش مباشر https فاتشال', 'image link ignored')); }
      const key = norm(name);
      if (key && seen.has(key)) { out[seen.get(key)!].skip = true; out[seen.get(key)!].warn.push(tr(`متكرر في سطر ${row.line}، هناخد الأخير`, `repeated on line ${row.line}, last one wins`)); }
      if (key) seen.set(key, out.length);
      row.match = byName.get(key);
      out.push(row);
    });
    return out;
  }

  async function save() {
    const ok = (rows ?? []).filter((r) => !r.errors.length && !r.skip);
    if (!ok.length) return;
    setBusy('save');
    try {
      // 1) sections: reuse by name, create the missing ones
      const secByName = new Map(sections.map((s) => [norm(s.name), s.id]));
      let order = sections.length;
      for (const r of ok) {
        const k = norm(r.section);
        if (!k || secByName.has(k)) continue;
        setProgress(tr(`بنعمل قسم "${r.section}"…`, `Creating section "${r.section}"…`));
        const s = must(await supabase.from('menu_sections').insert({ shop_id: shopId, name: r.section, sort_order: ++order }).select('id').single()) as { id: string };
        secByName.set(k, s.id);
      }
      const secId = (r: Row) => (norm(r.section) ? secByName.get(norm(r.section)) ?? null : undefined);
      const base = (r: Row) => ({ name: r.name, price: r.price, compare_at_price: r.old, is_available: r.available,
        ...(r.desc ? { description: r.desc } : {}), ...(r.name_en ? { name_en: r.name_en } : {}) });

      // 2) new products in chunks (keeps the sheet order)
      const fresh = ok.filter((r) => !r.match);
      const maxSort = products.reduce((m, p) => Math.max(m, p.sort_order ?? 0), 0);
      for (let i = 0; i < fresh.length; i += 50) {
        setProgress(tr(`بنضيف المنتجات ${Math.min(i + 50, fresh.length)}/${fresh.length}…`, `Adding ${Math.min(i + 50, fresh.length)}/${fresh.length}…`));
        const chunk = fresh.slice(i, i + 50);
        const ins = must(await supabase.from('products').insert(chunk.map((r, j) => ({ shop_id: shopId, ...base(r), section_id: secId(r) ?? null, sort_order: maxSort + i + j + 1 })))
          .select('id, name')) as { id: string; name: string }[];
        const idOf = new Map(ins.map((p) => [norm(p.name), p.id]));
        const imgs = chunk.filter((r) => r.image && idOf.get(norm(r.name))).map((r) => ({ product_id: idOf.get(norm(r.name))!, url: r.image, sort_order: 0 }));
        if (imgs.length) must(await supabase.from('product_images').insert(imgs));
      }
      // 3) updates of existing products
      const upd = ok.filter((r) => r.match);
      for (const [i, r] of upd.entries()) {
        if (i % 10 === 0) setProgress(tr(`بنعدّل ${i + 1}/${upd.length}…`, `Updating ${i + 1}/${upd.length}…`));
        const s = secId(r);
        must(await supabase.from('products').update({ ...base(r), ...(s !== undefined ? { section_id: s } : {}) }).eq('id', r.match!.id));
        if (r.image && !(r.match!.product_images ?? []).some((x) => x.url === r.image))
          must(await supabase.from('product_images').insert({ product_id: r.match!.id, url: r.image, sort_order: (r.match!.product_images ?? []).length }));
      }
      toast(tr(`تمام: ${fresh.length} منتج جديد و${upd.length} اتعدّل`, `Done: ${fresh.length} added, ${upd.length} updated`));
      setRows(null); setOpen(false); onDone();
    } catch (e) {
      toast(errorMessage(e, tr) + tr(' — اللي اتحفظ قبل الغلطة موجود، ارفع الشيت تاني وهيكمّل من غير تكرار.', ' — rows saved before the error are kept; upload again to continue without duplicates.'), 'danger');
      onDone();
    } finally { setBusy(''); setProgress(''); }
  }

  const good = (rows ?? []).filter((r) => !r.errors.length && !r.skip);
  const bad = (rows ?? []).filter((r) => r.errors.length);
  const nNew = good.filter((r) => !r.match).length;

  return (
    <>
      <button className="btn btn-soft" onClick={() => setOpen(true)}><FileSpreadsheet size={18} /> {tr('إكسيل', 'Excel')}</button>
      <input ref={file} type="file" hidden accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" onChange={(e) => e.target.files?.[0] && read(e.target.files[0])} />
      {open && (
        <Modal open onClose={() => busy !== 'save' && (setOpen(false), setRows(null))} title={tr('المنتجات من شيت إكسيل', 'Products from an Excel sheet')}>
          {!rows ? (
            <div className="xl-steps">
              <p className="muted" style={{ marginTop: 0 }}>{tr('لو عندك منتجات كتير، اكتبها في شيت إكسيل مرة واحدة وارفعها. هتظهر للعملاء على شكل أيقونات في الأقسام.', 'Many products? Type them in one Excel sheet and upload it. They show as cards in their sections.')}</p>
              <div className="xl-step"><span className="xl-n">1</span><div style={{ flex: 1 }}>
                <b>{tr('نزّل الشيت', 'Download the sheet')}</b>
                <small className="muted" style={{ display: 'block' }}>{products.length ? tr('فيه منتجاتك الحالية، تقدر تعدّل الأسعار وتزوّد عليها.', 'It has your current products: edit prices or add more.') : tr('فيه أمثلة توضح تكتب إزاي.', 'It has examples showing the format.')}</small>
                <button className="btn btn-sm" style={{ marginTop: '.4rem' }} onClick={download} disabled={!!busy}>{busy === 'down' ? <Loader2 size={16} className="spin" /> : <Download size={16} />} {tr('تحميل الشيت', 'Download sheet')}</button>
              </div></div>
              <div className="xl-step"><span className="xl-n">2</span><div style={{ flex: 1 }}>
                <b>{tr('املاه', 'Fill it')}</b>
                <small className="muted" style={{ display: 'block' }}>{tr('على الموبايل بـ Excel أو Google Sheets، أو على الكمبيوتر. سطر لكل منتج: القسم، الاسم، السعر.', 'In Excel or Google Sheets. One row per product: section, name, price.')}</small>
              </div></div>
              <div className="xl-step"><span className="xl-n">3</span><div style={{ flex: 1 }}>
                <b>{tr('ارفعه هنا', 'Upload it here')}</b>
                <small className="muted" style={{ display: 'block' }}>{tr('هتشوف المنتجات قبل ما تتحفظ.', 'You will review them before saving.')}</small>
                <button className="btn btn-sm" style={{ marginTop: '.4rem' }} onClick={() => file.current?.click()} disabled={!!busy}>{busy === 'read' ? <Loader2 size={16} className="spin" /> : <Upload size={16} />} {tr('ارفع الشيت', 'Upload sheet')}</button>
              </div></div>
            </div>
          ) : (
            <div>
              <div className="row" style={{ gap: '.4rem', marginBottom: '.6rem' }}>
                <span className="menu-chip">🆕 {tr(`${nNew} جديد`, `${nNew} new`)}</span>
                <span className="menu-chip">✏️ {tr(`${good.length - nNew} تعديل`, `${good.length - nNew} updates`)}</span>
                {bad.length > 0 && <span className="menu-chip" style={{ color: 'var(--red)' }}>⚠️ {tr(`${bad.length} فيهم غلط ومش هيتحفظوا`, `${bad.length} with errors, skipped`)}</span>}
              </div>
              {!rows.length && <p className="muted">{tr('مفيش منتجات في الشيت. اتأكد إنك كتبت تحت العناوين ومسحت كلمة "مثال:".', 'No products found under the headers.')}</p>}
              <div className="xl-preview">
                {rows.map((r) => (
                  <div key={r.line} className={`xl-row ${r.errors.length ? 'bad' : ''} ${r.skip ? 'skip' : ''}`}>
                    <div className="xl-ic">{r.errors.length ? <AlertTriangle size={18} /> : r.image ? <img src={r.image} alt="" loading="lazy" /> : <span>{r.name.slice(0, 1) || '?'}</span>}</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <b className="xl-name">{r.name || tr('(من غير اسم)', '(no name)')}</b>
                      <small className="muted" style={{ display: 'block' }}>
                        {r.section || tr('من غير قسم', 'no section')} · {Number.isFinite(r.price) ? money(r.price, lang) : '—'}
                        {r.old ? <> · <del>{money(r.old, lang)}</del></> : null}{!r.available && <> · {tr('مخفي', 'hidden')}</>}
                        {r.match && !r.errors.length && <> · <span style={{ color: 'var(--green)' }}>{tr('تعديل', 'update')}</span></>}
                      </small>
                      {[...r.errors, ...r.warn].map((m, i) => <small key={i} style={{ display: 'block', color: r.errors.length ? 'var(--red)' : 'var(--amber, #b45309)' }}>{tr(`سطر ${r.line}: `, `Line ${r.line}: `)}{m}</small>)}
                    </div>
                  </div>
                ))}
              </div>
              {progress && <p className="muted"><Loader2 size={14} className="spin" /> {progress}</p>}
              <div className="row" style={{ gap: '.5rem', marginTop: '.8rem' }}>
                <button className="btn" style={{ flex: 1 }} disabled={!good.length || busy === 'save'} onClick={save}>
                  {busy === 'save' ? <Loader2 size={18} className="spin" /> : <Check size={18} />} {tr(`احفظ ${good.length} منتج`, `Save ${good.length} products`)}</button>
                <button className="btn btn-ghost" disabled={busy === 'save'} onClick={() => { setRows(null); }}>{tr('رجوع', 'Back')}</button>
              </div>
            </div>
          )}
        </Modal>
      )}
    </>
  );
}
