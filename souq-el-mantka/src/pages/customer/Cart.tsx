import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bike, Minus, Plus, ShoppingCart, Store, Trash2, Ticket } from 'lucide-react';
import { supabase, rpc } from '../../lib/supabase';
import { useLang } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';
import { useCart } from '../../lib/cart';
import { useQuery, getSetting } from '../../lib/data';
import { errorMessage, money, uuid } from '../../lib/format';
import type { Shop } from '../../lib/types';
import { Empty, ErrorBox, Spinner, useToast } from '../../components/ui';
import { confetti, haptic } from '../../lib/fx';
import { LocationPicker } from '../../components/LocationPicker';

interface DeliveryQuote { fee: number; km: number | null; source: 'road' | 'straight' | null; shop_located?: boolean; base_fee: number; base_km: number; per_km: number; distance_based: boolean }

export default function Cart() {
  const { tr, lang } = useLang();
  const { session, profile } = useAuth();
  const cart = useCart();
  const nav = useNavigate();
  const toast = useToast();
  const [fulfillment, setFulfillment] = useState<'delivery' | 'pickup'>('delivery');
  const [address, setAddress] = useState('');
  const [coords, setCoords] = useState<{ lat: number | null; lng: number | null }>({ lat: null, lng: null });
  const [notes, setNotes] = useState('');
  const [coupon, setCoupon] = useState('');
  const [discount, setDiscount] = useState<{ code: string; amount: number } | null>(null);
  const [hoodId, setHoodId] = useState<number | null>(null);
  const [cityId, setCityId] = useState<number | null | undefined>(undefined); // undefined = not picked yet, use the profile's city
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // one idempotency key per checkout attempt: retries / double taps can't create duplicates
  const requestId = useRef(uuid());

  const shop = useQuery(async () => {
    if (!cart.shopId) return null;
    const { data } = await supabase.from('shops').select('id,name,offers_delivery,offers_pickup,delivery_fee,min_order,status,prep_minutes,delivery_mode, is_open_now').eq('id', cart.shopId).maybeSingle();
    const sh = data as (Pick<Shop, 'id' | 'name' | 'offers_delivery' | 'offers_pickup' | 'delivery_fee' | 'min_order' | 'status' | 'is_open_now' | 'prep_minutes' | 'delivery_mode'>) | null;
    if (sh?.delivery_mode === 'platform') { const d = await getSetting<{ platform_fee?: number }>('delivery'); if (d?.platform_fee != null) sh.delivery_fee = d.platform_fee; }
    return sh;
  }, [cart.shopId]);

  useEffect(() => {
    if (profile) {
      setAddress((a) => a || profile.address_text || '');
      setCoords((c) => (c.lat ? c : { lat: profile.lat, lng: profile.lng }));
    }
  }, [profile]);
  useEffect(() => { if (shop.data && !shop.data.offers_delivery) setFulfillment('pickup'); }, [shop.data]);
  useEffect(() => { setDiscount(null); }, [cart.subtotal]);
  // delivery fee by distance, priced by the server for this exact pin
  const [quote, setQuote] = useState<DeliveryQuote | null>(null);
  const [measuring, setMeasuring] = useState(false);
  useEffect(() => {
    if (!cart.shopId) return;
    let alive = true;
    if (coords.lat != null) setMeasuring(true);
    // wait until the pin stops moving, then ask the server for the road distance
    const t = setTimeout(() => {
      rpc<DeliveryQuote>('delivery_quote', { p_shop: cart.shopId, p_lat: coords.lat, p_lng: coords.lng })
        .then((q) => { if (alive) setQuote(q); }).catch(() => { /* fall back to the shop's base fee */ })
        .finally(() => { if (alive) setMeasuring(false); });
    }, 600);
    return () => { alive = false; clearTimeout(t); };
  }, [cart.shopId, coords.lat, coords.lng]);

  if (!cart.count) return (
    <div className="page page-narrow"><Empty icon={<ShoppingCart size={34} />} title={tr('السلة فاضية', 'Your cart is empty')}
      hint={tr('اختار محل وضيف منتجاتك', 'Pick a shop and add products')} action={<Link className="btn" to="/">{tr('تصفح المحلات', 'Browse shops')}</Link>} /></div>
  );

  const s = shop.data;
  const needPin = fulfillment === 'delivery' && !!quote?.distance_based && (coords.lat == null || coords.lng == null);
  const fee = fulfillment === 'delivery' ? Number(quote?.fee ?? s?.delivery_fee ?? 0) : 0;
  const below = s && cart.subtotal < Number(s.min_order);
  const total = cart.subtotal - (discount?.amount ?? 0) + fee;

  async function applyCoupon() {
    if (!session) { nav('/login?next=/cart'); return; }
    try {
      const r = await rpc<{ valid: boolean; discount?: number; error?: string; code?: string }>('check_coupon', { p_shop: cart.shopId, p_code: coupon, p_subtotal: cart.subtotal });
      if (!r.valid) { toast(errorMessage(r.error, tr), 'danger'); setDiscount(null); }
      else { setDiscount({ code: r.code!, amount: Number(r.discount) }); toast(tr('تم تطبيق الخصم', 'Discount applied')); }
    } catch (e) { toast(errorMessage(e, tr), 'danger'); }
  }

  async function submit() {
    if (!session) { nav('/login?next=/cart'); return; }
    setError(null); setBusy(true);
    try {
      if (!profile?.full_name) throw new Error('PROFILE_NAME_REQUIRED');
      const r = await rpc<{ id: string; order_number: number }>('place_order', {
        p_shop_id: cart.shopId,
        p_items: cart.items.map((i) => ({ product_id: i.product_id, quantity: i.qty, options: (i.options ?? []).map((o) => o.id) })),
        p_fulfillment: fulfillment,
        p_client_request_id: requestId.current,
        p_delivery_address: fulfillment === 'delivery' ? address : null,
        p_delivery_lat: fulfillment === 'delivery' ? coords.lat : null,
        p_delivery_lng: fulfillment === 'delivery' ? coords.lng : null,
        p_neighborhood_id: hoodId ?? profile?.neighborhood_id ?? null,
        p_notes: notes || null,
        p_coupon_code: discount?.code ?? null,
      });
      cart.clear();
      requestId.current = uuid();
      confetti(); haptic([20, 40, 20]);
      toast(tr(`تم إرسال طلبك #${r.order_number}`, `Order #${r.order_number} sent`));
      nav(`/orders/${r.id}`, { replace: true });
    } catch (e) {
      setError(errorMessage(e, tr));
    } finally { setBusy(false); }
  }

  return (
    <div className="page page-narrow">
      <h1>{tr('السلة والدفع', 'Cart & checkout')}</h1>
      <div className="card">
        <div className="card-title"><Link to={`/shop/${cart.shopId}`} className="row" style={{ color: 'inherit' }}><Store size={18} /><h3>{cart.shopName}</h3></Link>
          <button className="btn btn-ghost btn-sm" onClick={() => cart.clear()}><Trash2 size={15} /> {tr('تفريغ', 'Clear')}</button></div>
        {cart.items.map((i) => (
          <div key={i.key} className="row-between" style={{ padding: '.45rem 0', borderBottom: '1px solid var(--line)' }}>
            <div style={{ minWidth: 0, flex: 1 }}><b>{i.name}</b>{i.options_text && <small className="opt-text">{i.options_text}</small>}<small className="muted">{money(i.price, lang)}</small></div>
            <span className="qty">
              <button onClick={() => (i.qty <= 1 ? cart.remove(i.key) : cart.setQty(i.key, i.qty - 1))} aria-label="-"><Minus size={16} /></button>
              <span>{i.qty}</span>
              <button onClick={() => cart.setQty(i.key, i.qty + 1)} aria-label="+"><Plus size={16} /></button>
            </span>
            <b style={{ minWidth: 80, textAlign: 'end' }}>{money(i.qty * i.price, lang)}</b>
          </div>
        ))}
      </div>

      {shop.loading ? <Spinner /> : !s || s.status !== 'approved' ? <div className="alert alert-danger">{tr('المحل غير متاح حالياً', 'Shop unavailable')}</div> : (
        <>
          {s.delivery_mode === 'platform' && fulfillment === 'delivery' && <div className="deliv-platform">🛵 {tr('التوصيل بطيارين سوق المنطقة — هتدفع للطيار كاش عند الاستلام', 'Delivered by Souq El Mantka couriers — pay the courier cash on arrival')}</div>}
          {profile?.requires_prepayment && <div className="alert alert-warn">{tr('علشان اترفض استلام أوردرات قبل كده، الطلب ده محتاج دفع مقدم (InstaPay / محفظة). هتلاقي التفاصيل بعد ما تبعت الطلب، والمحل مش هيستلمه غير بعد ما نأكد الدفع.', 'Because earlier orders were refused, this order needs prepayment. Details appear after you place it; the shop gets it once payment is confirmed.')}</div>}
          {!s.is_open_now && <div className="alert alert-warn">{tr('المحل مقفول دلوقتي — مش هتقدر تبعت الطلب غير لما يفتح.', 'The shop is closed now — you can order when it opens.')}</div>}
          <div className="card">
            <h3>{tr('طريقة الاستلام', 'Fulfillment')}</h3>
            <div className="seg" style={{ marginBottom: '.9rem' }}>
              <button className={fulfillment === 'delivery' ? 'active' : ''} disabled={!s.offers_delivery} onClick={() => setFulfillment('delivery')}><Bike size={17} />{tr('توصيل من المحل', 'Delivery by shop')}</button>
              <button className={fulfillment === 'pickup' ? 'active' : ''} disabled={!s.offers_pickup} onClick={() => setFulfillment('pickup')}><Store size={17} />{tr('استلام من المحل', 'Pickup')}</button>
            </div>
            {fulfillment === 'delivery' && (<>
              <LocationPicker addressLabel={tr('عنوان التوصيل *', 'Delivery address *')}
                value={{ city_id: cityId === undefined ? profile?.city_id ?? null : cityId, neighborhood_id: hoodId, lat: coords.lat, lng: coords.lng, address }}
                onChange={(v) => { setAddress(v.address ?? ''); setCoords({ lat: v.lat, lng: v.lng }); setHoodId(v.neighborhood_id); setCityId(v.city_id); }}
                below={coords.lat != null && (
                <div className="dist-strip" aria-live="polite">
                  <span className="dist-ic">📏</span>
                  {measuring ? <span className="muted">{tr(`بنحسب المسافة من ${s.name} لمكانك…`, `Measuring the distance from ${s.name}…`)}</span>
                    : quote?.shop_located === false ? <span className="muted">{tr('المحل لسه محددش مكانه على الخريطة، فمش هنقدر نحسب المسافة.', "The shop hasn't set its map location, so the distance is unknown.")}</span>
                    : quote?.km != null ? <span>
                        {tr(`المسافة من ${s.name} لمكانك:`, `Distance from ${s.name} to you:`)} <b className="dist-km">{tr(`${quote.km} كم`, `${quote.km} km`)}</b>{' '}
                        <small className="muted">{quote.source === 'road' ? tr('بالطريق', 'by road') : tr('خط مستقيم', 'straight line')}</small>
                        <small style={{ display: 'block' }}>🛵 {tr('التوصيل', 'Delivery')}: <b>{Number(quote.fee) > 0 ? money(quote.fee, lang) : tr('مجاني', 'free')}</b></small>
                      </span> : null}
                </div>
                )} />
            </>)}
            <label className="field" style={{ marginTop: '.9rem' }}><span>{tr('ملاحظات للمحل', 'Notes for the shop')}</span>
              <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} placeholder={tr('مثلاً: من غير بصل، الباب الخلفي...', 'e.g. no onions, back door...')} /></label>
          </div>

          <div className="card">
            <div className="row" style={{ flexWrap: 'nowrap' }}>
              <Ticket size={18} />
              <input className="input" value={coupon} onChange={(e) => setCoupon(e.target.value.toUpperCase())} placeholder={tr('كود خصم', 'Coupon code')} dir="ltr" />
              <button className="btn btn-soft" onClick={applyCoupon} disabled={!coupon}>{tr('تطبيق', 'Apply')}</button>
            </div>
          </div>

          <div className="card">
            <div className="kv"><span>{tr('المنتجات', 'Subtotal')}</span><b>{money(cart.subtotal, lang)}</b></div>
            {discount && <div className="kv" style={{ color: 'var(--green)' }}><span>{tr('خصم', 'Discount')} ({discount.code})</span><b>− {money(discount.amount, lang)}</b></div>}
            {fulfillment === 'delivery' && <div className="kv"><span>{tr('التوصيل', 'Delivery')}{quote?.km != null && <small className="muted"> ({quote.source === 'road' ? tr(`${quote.km} كم بالطريق`, `${quote.km} km by road`) : tr(`${quote.km} كم خط مستقيم`, `${quote.km} km straight line`)})</small>}</span>
              <b>{needPin ? tr(`من ${money(quote!.base_fee, lang)}`, `from ${money(quote!.base_fee, lang)}`) : fee ? money(fee, lang) : tr('مجاني', 'Free')}</b></div>}
            {fulfillment === 'delivery' && quote?.distance_based && <small className="muted" style={{ display: 'block', marginBottom: '.3rem' }}>
              {needPin ? tr('📍 حدد موقعك فوق علشان نحسب سعر التوصيل بالظبط — السعر على حسب المسافة.', '📍 Set your location above: the delivery fee depends on distance.')
                : Number(quote.per_km) > 0 && tr(`🛵 ${money(quote.base_fee, lang)} لأول ${Number(quote.base_km)} كم + ${money(quote.per_km, lang)} لكل كيلو زيادة`, `🛵 ${money(quote.base_fee, lang)} for the first ${Number(quote.base_km)} km + ${money(quote.per_km, lang)} per extra km`)}</small>}
            <div className="divider" />
            <div className="kv total-line"><span>{tr('الإجمالي', 'Total')}</span><span>{money(total, lang)}</span></div>
            {s.prep_minutes && <div className="kv"><span>⏱️ {tr('وقت التجهيز المتوقع', 'Estimated preparation')}</span><b>{tr(`حوالي ${s.prep_minutes} دقيقة`, `~${s.prep_minutes} min`)}</b></div>}
            <small className="muted">{tr('الدفع كاش عند الاستلام. الإجمالي النهائي بيتحسب على السيرفر بأسعار المحل الحالية.', 'Cash on delivery. Final total is calculated on the server from current shop prices.')}</small>
          </div>

          {below && <div className="alert alert-warn">{tr(`الحد الأدنى للطلب ${money(s.min_order, lang)}`, `Minimum order is ${money(s.min_order, lang)}`)}</div>}
          <ErrorBox error={error} />
          {!session ? (
            <Link to="/login?next=/cart" className="btn btn-lg btn-block btn-orange">{tr('سجل دخول لإرسال الطلب', 'Sign in to place order')}</Link>
          ) : (
            <button className="btn btn-lg btn-block btn-orange" onClick={submit} disabled={busy || !!below || !s.is_open_now || needPin || (fulfillment === 'delivery' && !address.trim())}>
              {busy ? tr('جاري الإرسال...', 'Sending...') : tr(`ابعت الطلب للمحل • ${money(total, lang)}`, `Send order • ${money(total, lang)}`)}
            </button>
          )}
        </>
      )}
    </div>
  );
}
