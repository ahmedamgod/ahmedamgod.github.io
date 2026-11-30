import { Minus, Package, Plus } from 'lucide-react';
import { useLang } from '../lib/i18n';
import { useCart } from '../lib/cart';
import { money } from '../lib/format';
import type { Product } from '../lib/types';
import { Badge, useToast } from './ui';
import { haptic } from '../lib/fx';

export function ProductRow({ p, shop, canOrder, onOtherShop, showShop }: {
  p: Product; shop: { id: string; name: string }; canOrder: boolean;
  onOtherShop?: (fn: () => void) => void; showShop?: boolean;
}) {
  const { tr, lang } = useLang();
  const cart = useCart();
  const toast = useToast();
  const stock = p.inventory?.quantity ?? null;
  const available = p.is_available && (stock === null || stock > 0);
  const inCart = cart.shopId === shop.id ? cart.items.find((i) => i.product_id === p.id) : undefined;
  const img = p.product_images?.sort((a, b) => a.sort_order - b.sort_order)[0]?.url ?? null;
  const item = { product_id: p.id, name: p.name, price: Number(p.price), image: img, max: stock };

  function add() {
    const r = cart.add(shop, item);
    if (r === 'other_shop') onOtherShop?.(() => cart.replaceShop(shop, item));
    else { haptic(12); toast(tr('اتضاف للسلة 🛒', 'Added to cart 🛒')); }
  }

  return (
    <div className={`product ${available ? '' : 'unavailable'}`}>
      <div style={{ minWidth: 0 }}>
        <h4>{lang === 'en' && p.name_en ? p.name_en : p.name} {p.is_sponsored && <Badge tone="warn">{tr('ممول', 'Sponsored')}</Badge>}</h4>
        {showShop && <small className="muted">{shop.name}</small>}
        {p.description && <p>{p.description}</p>}
        <div className="row-between">
          <span className="price">{money(p.price, lang)}{p.compare_at_price && Number(p.compare_at_price) > Number(p.price) && <del>{money(p.compare_at_price, lang)}</del>}
            {p.unit && p.unit !== 'piece' && <small className="muted"> / {p.unit}</small>}</span>
          {!available ? <Badge tone="muted">{tr('غير متوفر', 'Unavailable')}</Badge>
            : !canOrder ? null
            : inCart ? (
              <span className="qty">
                <button onClick={() => inCart.qty <= 1 ? cart.remove(p.id) : cart.setQty(p.id, inCart.qty - 1)} aria-label="-"><Minus size={16} /></button>
                <span>{inCart.qty}</span>
                <button onClick={() => cart.setQty(p.id, inCart.qty + 1)} aria-label="+" disabled={stock !== null && inCart.qty >= stock}><Plus size={16} /></button>
              </span>
            ) : <button className="btn btn-sm" onClick={add}><Plus size={16} /> {tr('أضف', 'Add')}</button>}
        </div>
        {stock !== null && stock > 0 && stock <= (p.inventory?.low_stock_threshold ?? 3) && <small style={{ color: '#b26a00' }}>{tr(`باقي ${stock} بس`, `Only ${stock} left`)}</small>}
      </div>
      <div className="product-img">{img ? <img src={img} alt="" className="product-img" loading="lazy" /> : <Package />}</div>
    </div>
  );
}
