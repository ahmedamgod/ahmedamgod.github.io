import { useMemo, useState } from 'react';
import { Minus, Plus, Package } from 'lucide-react';
import { useLang } from '../lib/i18n';
import { money } from '../lib/format';
import type { CartOption } from '../lib/cart';
import type { OptionGroup, Product } from '../lib/types';
import { Modal } from './ui';

/** Choose size / add-ons before adding a product to the cart. Prices are re-checked on the server. */
export function OptionsModal({ product, image, onClose, onAdd }: {
  product: Product; image: string | null; onClose: () => void; onAdd: (options: CartOption[], qty: number, unitPrice: number) => void;
}) {
  const { tr, lang, pick } = useLang();
  const groups = useMemo(() => [...(product.product_option_groups ?? [])].sort((a, b) => a.sort_order - b.sort_order)
    .map((g) => ({ ...g, product_options: [...(g.product_options ?? [])].sort((a, b) => a.sort_order - b.sort_order) })), [product]);
  const [sel, setSel] = useState<Record<string, string[]>>(() => {
    const init: Record<string, string[]> = {};
    groups.forEach((g) => { if (g.type === 'single' && g.required) { const first = g.product_options.find((o) => o.is_available); if (first) init[g.id] = [first.id]; } });
    return init;
  });
  const [qty, setQty] = useState(1);
  const chosen = groups.flatMap((g) => g.product_options.filter((o) => (sel[g.id] ?? []).includes(o.id)));
  const unit = Number(product.price) + chosen.reduce((s, o) => s + Number(o.price_delta), 0);
  const missing = groups.filter((g) => g.required && !(sel[g.id]?.length));

  function toggle(g: OptionGroup, id: string) {
    setSel((s) => {
      const cur = s[g.id] ?? [];
      if (g.type === 'single') return { ...s, [g.id]: cur[0] === id && !g.required ? [] : [id] };
      if (cur.includes(id)) return { ...s, [g.id]: cur.filter((x) => x !== id) };
      if (g.max_select && cur.length >= g.max_select) return s;
      return { ...s, [g.id]: [...cur, id] };
    });
  }

  return (
    <Modal open onClose={onClose} title={lang === 'en' && product.name_en ? product.name_en : product.name}
      footer={<div className="row" style={{ width: '100%', flexWrap: 'nowrap' }}>
        <span className="qty">
          <button onClick={() => setQty(Math.max(1, qty - 1))} aria-label="-"><Minus size={16} /></button><span>{qty}</span>
          <button onClick={() => setQty(Math.min(99, qty + 1))} aria-label="+"><Plus size={16} /></button>
        </span>
        <button className="btn btn-orange" style={{ flex: 1 }} disabled={missing.length > 0}
          onClick={() => onAdd(chosen.map((o) => ({ id: o.id, name: lang === 'en' && o.name_en ? o.name_en : o.name, price: Number(o.price_delta) })), qty, unit)}>
          {missing.length ? tr(`اختار ${missing[0].name}`, `Choose ${pick(missing[0])}`) : tr(`أضف للسلة • ${money(unit * qty, lang)}`, `Add • ${money(unit * qty, lang)}`)}
        </button>
      </div>}>
      <div className="row" style={{ flexWrap: 'nowrap', marginBottom: '.6rem' }}>
        <div className="product-img" style={{ width: 72, height: 72 }}>{image ? <img src={image} alt="" className="product-img" style={{ width: 72, height: 72 }} /> : <Package />}</div>
        <div>{product.description && <p className="muted" style={{ margin: 0 }}>{product.description}</p>}<b className="price">{money(product.price, lang)}</b></div>
      </div>
      {groups.map((g) => (
        <fieldset key={g.id} className="opt-group">
          <legend>{lang === 'en' && g.name_en ? g.name_en : g.name}
            <small className="muted"> {g.required ? tr('• مطلوب', '• required') : tr('• اختياري', '• optional')}{g.type === 'multi' && g.max_select ? tr(` • لحد ${g.max_select}`, ` • up to ${g.max_select}`) : ''}</small></legend>
          {g.product_options.map((o) => {
            const on = (sel[g.id] ?? []).includes(o.id);
            return (
              <label key={o.id} className={`opt ${on ? 'on' : ''} ${o.is_available ? '' : 'off'}`}>
                <input type={g.type === 'single' ? 'radio' : 'checkbox'} name={g.id} checked={on} disabled={!o.is_available} onChange={() => toggle(g, o.id)} />
                <span style={{ flex: 1 }}>{lang === 'en' && o.name_en ? o.name_en : o.name}{!o.is_available && <small className="muted"> — {tr('خلصان', 'unavailable')}</small>}</span>
                {Number(o.price_delta) > 0 && <b>+{money(o.price_delta, lang)}</b>}
              </label>);
          })}
        </fieldset>
      ))}
    </Modal>
  );
}
