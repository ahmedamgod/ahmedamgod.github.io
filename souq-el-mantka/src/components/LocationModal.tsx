import { useState } from 'react';
import { useLang } from '../lib/i18n';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { Loc, saveLocalLoc } from '../lib/data';
import { LocationPicker } from './LocationPicker';
import { Modal, useToast } from './ui';

export function LocationModal({ open, onClose, value, onSaved }: { open: boolean; onClose: () => void; value: Loc; onSaved: (l: Loc) => void }) {
  const { tr } = useLang();
  const { session, refresh } = useAuth();
  const toast = useToast();
  const [l, setL] = useState<Loc>(value);

  async function save() {
    saveLocalLoc(l);
    if (session) {
      await supabase.from('profiles').update({
        city_id: l.city_id, neighborhood_id: l.neighborhood_id, lat: l.lat, lng: l.lng,
        ...(l.address ? { address_text: l.address } : {}),
      }).eq('id', session.user.id);
      refresh();
    }
    onSaved(l); onClose(); toast(tr('تم حفظ موقعك', 'Location saved'));
  }

  return (
    <Modal open={open} onClose={onClose} title={tr('موقعك', 'Your location')}
      footer={<button className="btn btn-block" onClick={save}>{tr('حفظ الموقع', 'Save location')}</button>}>
      <p className="muted" style={{ marginTop: 0 }}>{tr('المدينة والمحافظة والحي بيتحددوا تلقائياً من مكانك.', 'City, governorate and area are detected from your location.')}</p>
      <LocationPicker value={l} onChange={setL} showMap addressLabel={tr('عنوان التوصيل (تقدر تعدله)', 'Delivery address (editable)')} />
    </Modal>
  );
}
