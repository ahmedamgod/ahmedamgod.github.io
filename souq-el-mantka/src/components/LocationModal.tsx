import { useState } from 'react';
import { useLang } from '../lib/i18n';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { Loc, saveLocalLoc, useCities, useNeighborhoods } from '../lib/data';
import { MapPicker } from './MapPicker';
import { Modal, useToast } from './ui';

export function LocationModal({ open, onClose, value, onSaved }: { open: boolean; onClose: () => void; value: Loc; onSaved: (l: Loc) => void }) {
  const { tr, pick } = useLang();
  const { session, refresh } = useAuth();
  const cities = useCities() ?? [];
  const hoods = useNeighborhoods() ?? [];
  const toast = useToast();
  const [l, setL] = useState<Loc>(value);
  const cityId = l.city_id ?? cities[0]?.id ?? null;

  async function save() {
    const v = { ...l, city_id: cityId };
    saveLocalLoc(v);
    if (session) {
      await supabase.from('profiles').update({
        city_id: v.city_id, neighborhood_id: v.neighborhood_id, lat: v.lat, lng: v.lng,
        ...(v.address ? { address_text: v.address } : {}),
      }).eq('id', session.user.id);
      refresh();
    }
    onSaved(v); onClose(); toast(tr('تم حفظ موقعك', 'Location saved'));
  }

  return (
    <Modal open={open} onClose={onClose} title={tr('حدد منطقتك', 'Choose your area')}
      footer={<button className="btn btn-block" onClick={save}>{tr('حفظ الموقع', 'Save location')}</button>}>
      <div className="grid-2 stack-sm">
        <label className="field"><span>{tr('المدينة', 'City')}</span>
          <select className="input" value={cityId ?? ''} onChange={(e) => setL({ ...l, city_id: Number(e.target.value), neighborhood_id: null })}>
            {cities.map((c) => <option key={c.id} value={c.id}>{pick(c)} – {pick(c, 'governorate')}</option>)}
          </select>
        </label>
        <label className="field"><span>{tr('الحي / المنطقة', 'Neighborhood')}</span>
          <select className="input" value={l.neighborhood_id ?? ''} onChange={(e) => {
            const id = e.target.value ? Number(e.target.value) : null;
            const h = hoods.find((x) => x.id === id);
            setL({ ...l, neighborhood_id: id, lat: l.lat ?? h?.lat ?? null, lng: l.lng ?? h?.lng ?? null });
          }}>
            <option value="">{tr('كل المناطق', 'All areas')}</option>
            {hoods.filter((h) => h.city_id === cityId).map((h) => <option key={h.id} value={h.id}>{pick(h)}</option>)}
          </select>
        </label>
      </div>
      <label className="field"><span>{tr('عنوان التوصيل (اختياري)', 'Delivery address (optional)')}</span>
        <input className="input" value={l.address ?? ''} onChange={(e) => setL({ ...l, address: e.target.value })}
          placeholder={tr('الشارع، علامة مميزة، الدور...', 'Street, landmark, floor...')} />
      </label>
      <span className="label">{tr('مكانك على الخريطة (لعرض أقرب المحلات)', 'Your location on the map (to find nearest shops)')}</span>
      <MapPicker lat={l.lat} lng={l.lng} onChange={(lat, lng) => setL({ ...l, lat, lng })} height={220} />
    </Modal>
  );
}
