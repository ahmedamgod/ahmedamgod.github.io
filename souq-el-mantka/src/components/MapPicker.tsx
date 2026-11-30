import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Crosshair } from 'lucide-react';
import { useLang } from '../lib/i18n';

// OpenStreetMap tiles: free, no API key required (respect the OSM tile usage policy;
// switch to a commercial tile provider for heavy production traffic).
const TILE = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTR = '&copy; OpenStreetMap contributors';
const DEFAULT: [number, number] = [24.4766, 32.9465]; // Kom Ombo

const pin = L.divIcon({
  className: '',
  html: '<div style="width:30px;height:30px;border-radius:50% 50% 50% 0;background:#2E8B57;transform:rotate(-45deg);border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.35)"></div>',
  iconSize: [30, 30], iconAnchor: [15, 30],
});

export function MapPicker({ lat, lng, onChange, height = 260 }: {
  lat: number | null; lng: number | null; onChange: (lat: number, lng: number) => void; height?: number;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const marker = useRef<L.Marker | null>(null);
  const cb = useRef(onChange); cb.current = onChange;
  const { tr } = useLang();

  useEffect(() => {
    if (!el.current || map.current) return;
    const start: [number, number] = lat && lng ? [lat, lng] : DEFAULT;
    const m = L.map(el.current, { zoomControl: true }).setView(start, lat ? 16 : 14);
    L.tileLayer(TILE, { attribution: ATTR, maxZoom: 19 }).addTo(m);
    marker.current = L.marker(start, { icon: pin, draggable: true }).addTo(m);
    marker.current.on('dragend', () => { const p = marker.current!.getLatLng(); cb.current(p.lat, p.lng); });
    m.on('click', (e: L.LeafletMouseEvent) => { marker.current!.setLatLng(e.latlng); cb.current(e.latlng.lat, e.latlng.lng); });
    map.current = m;
    setTimeout(() => m.invalidateSize(), 200);
    return () => { m.remove(); map.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (map.current && marker.current && lat && lng) {
      marker.current.setLatLng([lat, lng]);
    }
  }, [lat, lng]);

  function locate() {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((p) => {
      const { latitude, longitude } = p.coords;
      map.current?.setView([latitude, longitude], 17);
      marker.current?.setLatLng([latitude, longitude]);
      cb.current(latitude, longitude);
    }, () => alert(tr('مقدرناش نحدد موقعك. فعّل الـ GPS واسمح للمتصفح.', 'Could not get your location. Enable GPS and allow access.')),
    { enableHighAccuracy: true, timeout: 12000 });
  }

  return (
    <div>
      <div ref={el} className="map" style={{ height }} />
      <div className="row" style={{ marginTop: '.5rem' }}>
        <button type="button" className="btn btn-soft btn-sm" onClick={locate}><Crosshair size={16} /> {tr('استخدم موقعي الحالي', 'Use my location')}</button>
        <small className="muted">{tr('اضغط على الخريطة أو اسحب العلامة لتحديد المكان بالظبط', 'Tap the map or drag the pin')}</small>
      </div>
    </div>
  );
}

export function MapView({ lat, lng, height = 200 }: { lat: number; lng: number; height?: number }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!el.current) return;
    const m = L.map(el.current, { zoomControl: false, dragging: false, scrollWheelZoom: false }).setView([lat, lng], 16);
    L.tileLayer(TILE, { attribution: ATTR }).addTo(m);
    L.marker([lat, lng], { icon: pin }).addTo(m);
    return () => { m.remove(); };
  }, [lat, lng]);
  return <div ref={el} className="map" style={{ height }} />;
}

export const osmLink = (lat: number, lng: number) => `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=18/${lat}/${lng}`;
export const gmapsLink = (lat: number, lng: number) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
