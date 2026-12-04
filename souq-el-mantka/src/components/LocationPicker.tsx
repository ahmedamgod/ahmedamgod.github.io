import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Crosshair, MapPin, Map as MapIcon, Pencil, AlertTriangle } from 'lucide-react';
import { useLang } from '../lib/i18n';
import { useCities, useNeighborhoods } from '../lib/data';
import { detectPlace, getPosition, reverseGeocode } from '../lib/geo';
import { LazyMapPicker as MapPicker } from './LazyMap';

export interface PlaceValue { city_id: number | null; neighborhood_id: number | null; lat: number | null; lng: number | null; address?: string | null }

/**
 * Location chooser: GPS or a pin on the map; the city, governorate and
 * neighbourhood are detected automatically from that point, and the street
 * address is suggested from OpenStreetMap. Manual override stays available.
 */
export function LocationPicker({ value, onChange, showMap = false, dark = false, addressLabel, below }: {
  value: PlaceValue; onChange: (v: PlaceValue) => void; showMap?: boolean; dark?: boolean; addressLabel?: string;
  /** shown right under the detected place (e.g. the distance from the shop) */ below?: ReactNode;
}) {
  const { tr, lang, pick } = useLang();
  const cities = useCities() ?? [];
  const hoods = useNeighborhoods() ?? [];
  const [mapOpen, setMapOpen] = useState(showMap);
  const [manual, setManual] = useState(false);
  const [busy, setBusy] = useState(false);
  const [outside, setOutside] = useState<number | null>(null);
  const v = useRef(value); v.current = value;
  const seq = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const [naming, setNaming] = useState(false);
  const [auto, setAuto] = useState(false);

  async function apply(lat: number, lng: number) {
    const d = detectPlace(lat, lng, cities, hoods);
    setOutside(d.served ? null : d.cityKm);
    // instant fallback from our own areas list, so the address is never empty
    const local = [d.hood && pick(d.hood), d.city && pick(d.city)].filter(Boolean).join('، ');
    const next: PlaceValue = { ...v.current, lat, lng, city_id: d.served ? d.city!.id : null, neighborhood_id: d.hood?.id ?? null,
      address: local || v.current.address || null };
    onChange(next); setAuto(true);
    // street name from the map, once the pin stops moving (OpenStreetMap allows 1 request/second)
    const my = ++seq.current;
    clearTimeout(timer.current);
    setNaming(true);
    timer.current = setTimeout(async () => {
      const rg = await reverseGeocode(lat, lng, lang);
      if (my !== seq.current) return;           // a newer pin position won
      setNaming(false);
      if (rg?.address) {
        // street, landmark, then our neighbourhood and city — each once
        const cityName = d.city ? pick(d.city) : null;
        const parts = [...rg.address.split('، ').filter((x) => x !== cityName), d.hood && pick(d.hood), cityName]
          .filter((x, i, a): x is string => !!x && a.indexOf(x) === i);
        onChange({ ...v.current, address: parts.join('، ') });
      }
    }, 700);
  }
  useEffect(() => () => clearTimeout(timer.current), []);
  async function gps() {
    setBusy(true);
    try { const p = await getPosition(); await apply(p.lat, p.lng); }
    catch { alert(tr('مقدرناش نحدد موقعك. فعّل الـ GPS واسمح للتطبيق بالوصول للموقع، أو اختار من الخريطة.', 'Could not get your location. Enable GPS or pick on the map.')); setMapOpen(true); }
    finally { setBusy(false); }
  }
  // first time: default to the first city if nothing chosen yet
  useEffect(() => { if (!value.city_id && cities[0] && !value.lat) onChange({ ...value, city_id: cities[0].id }); }, [cities.length]); // eslint-disable-line

  const city = cities.find((c) => c.id === value.city_id);
  const hood = hoods.find((h) => h.id === value.neighborhood_id);
  const muted = dark ? { color: '#cfe6dc' } : undefined;

  return (
    <div className="locpick">
      <div className="row" style={{ gap: '.5rem' }}>
        <button type="button" className="btn btn-orange btn-sm" onClick={gps} disabled={busy}><Crosshair size={16} /> {busy ? tr('بنحدد مكانك...', 'Locating...') : tr('حدد موقعي الحالي', 'Use my current location')}</button>
        <button type="button" className={`btn btn-sm ${dark ? 'btn-ghost' : 'btn-soft'}`} onClick={() => setMapOpen(!mapOpen)}><MapIcon size={16} /> {mapOpen ? tr('إخفاء الخريطة', 'Hide map') : tr('اختار من الخريطة', 'Pick on map')}</button>
      </div>

      {mapOpen && <div style={{ marginTop: '.6rem' }}><MapPicker lat={value.lat} lng={value.lng} onChange={(lat, lng) => apply(lat, lng)} height={230} /></div>}

      <div className={`locpick-result ${dark ? 'dark' : ''}`}>
        <MapPin size={18} />
        <div style={{ flex: 1, minWidth: 0 }}>
          {city ? <b>{[hood && pick(hood), pick(city), pick(city, 'governorate')].filter(Boolean).join('، ')}</b>
            : value.lat ? <b>{tr('موقعك خارج مناطق الخدمة حالياً', 'Your location is outside our service area')}</b>
            : <b>{tr('لسه محددتش موقعك', 'No location yet')}</b>}
          {value.address && <div style={{ fontSize: '.85rem', ...muted }}>{value.address}</div>}
          {value.lat && value.lng && <a href={`https://www.google.com/maps/search/?api=1&query=${value.lat},${value.lng}`} target="_blank" rel="noopener"
            style={{ fontSize: '.8rem', fontWeight: 700, color: dark ? '#f6c35b' : 'var(--green)' }}>{tr('📍 شوف المكان على جوجل مابس', '📍 View on Google Maps')}</a>}
          {!value.lat && city && <div style={{ fontSize: '.8rem', ...muted }}>{tr('حدد موقعك علشان نعرض أقرب المحلات ليك', 'Set your location to see the nearest shops')}</div>}
        </div>
        <button type="button" className="icon-btn" style={dark ? { color: '#fff' } : undefined} onClick={() => setManual(!manual)} aria-label={tr('تغيير يدوي', 'Change manually')} title={tr('تغيير يدوي', 'Change manually')}><Pencil size={16} /></button>
      </div>

      {below}

      {outside !== null && <div className="alert alert-warn" style={{ marginTop: '.5rem', marginBottom: 0 }}>
        <AlertTriangle size={15} /> {tr(`الموقع ده بعيد عن المناطق اللي بنخدمها (${Math.round(outside)} كم). حالياً بنغطي ${cities.map((c) => pick(c)).join('، ')} — وهنوصل لمنطقتك قريب.`,
          `This location is outside our service area (${Math.round(outside)} km). We currently serve ${cities.map((c) => pick(c)).join(', ')}.`)}</div>}

      {manual && (
        <div className="grid-2" style={{ marginTop: '.6rem' }}>
          <select className="input" value={value.city_id ?? ''} onChange={(e) => onChange({ ...value, city_id: Number(e.target.value), neighborhood_id: null })} aria-label={tr('المدينة', 'City')}>
            {cities.map((c) => <option key={c.id} value={c.id}>{pick(c)} – {pick(c, 'governorate')}</option>)}
          </select>
          <select className="input" value={value.neighborhood_id ?? ''} onChange={(e) => onChange({ ...value, neighborhood_id: e.target.value ? Number(e.target.value) : null })} aria-label={tr('الحي', 'Neighborhood')}>
            <option value="">{tr('— الحي —', '— Neighborhood —')}</option>
            {hoods.filter((h) => h.city_id === value.city_id).map((h) => <option key={h.id} value={h.id}>{pick(h)}</option>)}
          </select>
        </div>
      )}
      {addressLabel && <label className="field" style={{ marginTop: '.6rem', marginBottom: 0 }}><span style={muted}>{addressLabel}</span>
        <input className="input" value={value.address ?? ''} onChange={(e) => { setAuto(false); onChange({ ...value, address: e.target.value }); }} placeholder={tr('الشارع، علامة مميزة، الدور...', 'Street, landmark, floor...')} />
        {naming ? <small style={{ fontSize: '.78rem', ...muted }} className="muted">{tr('بنجيب اسم الشارع من الخريطة...', 'Getting the street name...')}</small>
          : auto && value.address ? <small style={{ fontSize: '.78rem', ...muted }} className="muted">{tr('✓ اتكتب من الخريطة — زوّد علامة مميزة أو الدور لو حابب', '✓ Filled from the map — add a landmark or floor if you like')}</small> : null}
        </label>}
    </div>
  );
}
