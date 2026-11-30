import { createContext, useContext, useEffect, useMemo, useState, ReactNode } from 'react';

export interface CartItem { product_id: string; name: string; price: number; qty: number; image?: string | null; max?: number | null }
interface CartState { shopId: string | null; shopName: string; items: CartItem[] }
interface CartCtx extends CartState {
  count: number; subtotal: number;
  add: (shop: { id: string; name: string }, item: Omit<CartItem, 'qty'>, qty?: number) => 'added' | 'other_shop';
  setQty: (productId: string, qty: number) => void;
  remove: (productId: string) => void;
  clear: () => void;
  replaceShop: (shop: { id: string; name: string }, item: Omit<CartItem, 'qty'>) => void;
}
const Ctx = createContext<CartCtx>(null as unknown as CartCtx);
const KEY = 'souq.cart.v1';
const empty: CartState = { shopId: null, shopName: '', items: [] };

export function CartProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<CartState>(() => {
    try { return JSON.parse(localStorage.getItem(KEY) || 'null') ?? empty; } catch { return empty; }
  });
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* ignore */ } }, [state]);

  const value = useMemo<CartCtx>(() => ({
    ...state,
    count: state.items.reduce((s, i) => s + i.qty, 0),
    subtotal: state.items.reduce((s, i) => s + i.qty * i.price, 0),
    add(shop, item, qty = 1) {
      if (state.shopId && state.shopId !== shop.id && state.items.length) return 'other_shop';
      setState((s) => {
        const items = [...(s.shopId === shop.id ? s.items : [])];
        const ex = items.find((i) => i.product_id === item.product_id);
        if (ex) ex.qty = Math.min(ex.qty + qty, item.max ?? 999);
        else items.push({ ...item, qty: Math.min(qty, item.max ?? 999) });
        return { shopId: shop.id, shopName: shop.name, items: items.map((i) => ({ ...i })) };
      });
      return 'added';
    },
    replaceShop(shop, item) { setState({ shopId: shop.id, shopName: shop.name, items: [{ ...item, qty: 1 }] }); },
    setQty(id, qty) {
      setState((s) => ({ ...s, items: s.items.map((i) => (i.product_id === id ? { ...i, qty: Math.max(1, Math.min(qty, i.max ?? 999)) } : i)) }));
    },
    remove(id) {
      setState((s) => { const items = s.items.filter((i) => i.product_id !== id); return items.length ? { ...s, items } : empty; });
    },
    clear() { setState(empty); },
  }), [state]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useCart = () => useContext(Ctx);
