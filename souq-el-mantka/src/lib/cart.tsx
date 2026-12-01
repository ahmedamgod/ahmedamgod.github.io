import { createContext, useContext, useEffect, useMemo, useState, ReactNode } from 'react';

export interface CartOption { id: string; name: string; price: number }
/** One cart line = a product with one specific combination of options. */
export interface CartItem {
  key: string; product_id: string; name: string; price: number; qty: number; image?: string | null; max?: number | null;
  options?: CartOption[]; options_text?: string | null;
}
type NewItem = Omit<CartItem, 'qty' | 'key'>;
interface CartState { shopId: string | null; shopName: string; items: CartItem[] }
interface CartCtx extends CartState {
  count: number; subtotal: number;
  add: (shop: { id: string; name: string }, item: NewItem, qty?: number) => 'added' | 'other_shop';
  setQty: (key: string, qty: number) => void;
  remove: (key: string) => void;
  clear: () => void;
  replaceShop: (shop: { id: string; name: string }, item: NewItem, qty?: number) => void;
  qtyOf: (productId: string) => number;
}
const Ctx = createContext<CartCtx>(null as unknown as CartCtx);
const KEY = 'souq.cart.v1';
const empty: CartState = { shopId: null, shopName: '', items: [] };
export const lineKey = (productId: string, options?: CartOption[]) =>
  `${productId}:${(options ?? []).map((o) => o.id).sort().join(',')}`;

function load(): CartState {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null') as CartState | null;
    if (!s) return empty;
    return { ...s, items: s.items.map((i) => ({ ...i, key: i.key ?? lineKey(i.product_id, i.options) })) };   // migrate old carts
  } catch { return empty; }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<CartState>(load);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* ignore */ } }, [state]);

  const value = useMemo<CartCtx>(() => {
    const productTotal = (items: CartItem[], pid: string) => items.filter((i) => i.product_id === pid).reduce((s, i) => s + i.qty, 0);
    return {
      ...state,
      count: state.items.reduce((s, i) => s + i.qty, 0),
      subtotal: state.items.reduce((s, i) => s + i.qty * i.price, 0),
      qtyOf: (pid) => productTotal(state.items, pid),
      add(shop, item, qty = 1) {
        if (state.shopId && state.shopId !== shop.id && state.items.length) return 'other_shop';
        setState((s) => {
          const items = [...(s.shopId === shop.id ? s.items : [])].map((i) => ({ ...i }));
          const key = lineKey(item.product_id, item.options);
          const room = item.max == null ? 999 : Math.max(0, item.max - productTotal(items, item.product_id));
          const ex = items.find((i) => i.key === key);
          if (ex) ex.qty += Math.min(qty, room);
          else if (room > 0) items.push({ ...item, key, qty: Math.min(qty, room) });
          return { shopId: shop.id, shopName: shop.name, items };
        });
        return 'added';
      },
      replaceShop(shop, item, qty = 1) { setState({ shopId: shop.id, shopName: shop.name, items: [{ ...item, key: lineKey(item.product_id, item.options), qty }] }); },
      setQty(key, qty) {
        setState((s) => ({ ...s, items: s.items.map((i) => {
          if (i.key !== key) return i;
          const others = productTotal(s.items, i.product_id) - i.qty;
          const cap = i.max == null ? 999 : Math.max(1, i.max - others);
          return { ...i, qty: Math.max(1, Math.min(qty, cap)) };
        }) }));
      },
      remove(key) { setState((s) => { const items = s.items.filter((i) => i.key !== key); return items.length ? { ...s, items } : empty; }); },
      clear() { setState(empty); },
    };
  }, [state]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useCart = () => useContext(Ctx);
