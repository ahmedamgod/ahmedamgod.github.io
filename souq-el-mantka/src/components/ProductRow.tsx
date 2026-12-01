import { useState } from 'react';
import { Minus, Package, Plus } from 'lucide-react';
import { useLang } from '../lib/i18n';
import { useCart, lineKey } from '../lib/cart';
import { money } from '../lib/format';
import { haptic } from '../lib/fx';
import type { Product } from '../lib/types';
import { Badge, useToast } from './ui';
import { OptionsModal } from './OptionsModal';

export function ProductRow({ p, shop, canOrder, onOtherShop, showShop }: {
  p: Product; shop: { id: string; name: string }; canOrder: boolean;
  onOtherShop?: (fn: () => void) => void; showShop?: boolean;
}) {
  const { tr, lang } = useLang();
  const cart = useCart();
  const toast = useToast();
  const [picking, setPicking] = useState(false);
  const stock = p.inventory?.quantity ?? null;
  const available = p.is_available && (stock === null || stock > 0);
  const hasOptions = (p.product_option_groups ?? []).some((g) => (g.product_options ?? []).length > 0);
  const inShop = cart.shopId === shop.id;
  const plainLine = inShop && !hasOptions ? cart.items.find((i) => i.key === lineKey(p.id)) : undefined;
  const totalInCart = inShop ? cart.qtyOf(p.id) : 0;
  const img = [...(p.product_images ?? [])].sort((a, b) => a.sort_order - b.sort_order)[0]?.url ?? null;
  const base = { product_id: p.id, name: p.name, price: Number(p.price), image: img, max: stock };

  function addItem(item: typeof base & { options?: { id: string; name: string; price: number }[]; options_text?: string | null }, qty = 1) {
    const r = cart.add(shop, item, qty);
    if (r === 'other_shop') onOtherShop?.(() => cart.replaceShop(shop, item, qty));
    else { haptic(12); toast(tr('اتضاف للسلة 🛒', 'Added to cart 🛒')); }
  }

  return (
    <div className={`product ${available ? '' : 'unavailable'}`}>
      <div style={{ minWidth: 0 }}>
        <h4>{lang === 'en' && p.name_en ? p.name_en : p.name} {p.is_sponsored && <Badge tone="warn">{tr('ممول', 'Sponsored')}</Badge>}</h4>
        {showShop && <small className="muted">{shop.name}</small>}
        {p.description && <p>{p.description}</p>}
        <div className="row-between">
          <span className="price">{hasOptions && <small className="muted">{tr('من ', 'from ')}</small>}{money(p.price, lang)}
            {p.compare_at_price && Number(p.compare_at_price) > Number(p.price) && <del>{money(p.compare_at_price, lang)}</del>}
            {p.unit && p.unit !== 'piece' && <small className="muted"> / {p.unit}</small>}</span>
          {!available ? <Badge tone="muted">{tr('غير متوفر', 'Unavailable')}</Badge>
            : !canOrder ? null
            : hasOptions ? (
              <button className="btn btn-sm" onClick={() => setPicking(true)}><Plus size={16} /> {totalInCart ? tr(`أضف (${totalInCart})`, `Add (${totalInCart})`) : tr('اختار', 'Choose')}</button>
            ) : plainLine ? (
              <span className="qty">
                <button onClick={() => plainLine.qty <= 1 ? cart.remove(plainLine.key) : cart.setQty(plainLine.key, plainLine.qty - 1)} aria-label="-"><Minus size={16} /></button>
                <span>{plainLine.qty}</span>
                <button onClick={() => cart.setQty(plainLine.key, plainLine.qty + 1)} aria-label="+" disabled={stock !== null && plainLine.qty >= stock}><Plus size={16} /></button>
              </span>
            ) : <button className="btn btn-sm" onClick={() => addItem(base)}><Plus size={16} /> {tr('أضف', 'Add')}</button>}
        </div>
        {stock !== null && stock > 0 && stock <= (p.inventory?.low_stock_threshold ?? 3) && <small style={{ color: '#b26a00' }}>{tr(`باقي ${stock} بس`, `Only ${stock} left`)}</small>}
      </div>
      <div className="product-img">{img ? <img src={img} alt="" className="product-img" loading="lazy" /> : <Package />}</div>
      {picking && <OptionsModal product={p} image={img} onClose={() => setPicking(false)}
        onAdd={(options, qty, unit) => { setPicking(false); addItem({ ...base, price: unit, options, options_text: options.map((o) => o.name).join('، ') || null }, qty); }} />}
    </div>
  );
}
