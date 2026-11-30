import { useEffect, useRef, useState } from 'react';
import maplibregl, { type StyleSpecification } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Crosshair, Loader2 } from 'lucide-react';
import { useLang } from '../lib/i18n';

// Clean vector maps from OpenFreeMap: free, no API key, no usage limits,
// commercial use allowed (data © OpenStreetMap contributors).
const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
// Fallback if the vector style can't load: classic OSM raster tiles.
const FALLBACK: StyleSpecification = {
  version: 8,
  sources: { osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, attribution: '© OpenStreetMap contributors' } },
  layers: [{ id: 'osm', type: 'raster', source: 'osm' }],
};
const DEFAULT: [number, number] = [32.9465, 24.4766]; // Kom Ombo [lng, lat]

function createMap(el: HTMLDivElement, center: [number, number], zoom: number, interactive: boolean) {
  const map = new maplibregl.Map({
    container: el, style: STYLE_URL, center, zoom, interactive,
    attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false, touchPitch: false,
  });
  let fellBack = false;
  map.on('error', (e) => {
    // style / source failed (offline, blocked): switch to the raster fallback once
    if (!fellBack && !map.isStyleLoaded()) { fellBack = true; map.setStyle(FALLBACK); }
    void e;
  });
  return map;
}

/** Fixed pin in the middle; the user moves the map under it (like ride-hailing apps). */
export function MapPicker({ lat, lng, onChange, height = 260 }: {
  lat: number | null; lng: number | null; onChange: (lat: number, lng: number) => void; height?: number;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const cb = useRef(onChange); cb.current = onChange;
  const programmatic = useRef(false);
  const [moving, setMoving] = useState(false);
  const [locating, setLocating] = useState(false);
  const { tr } = useLang();

  useEffect(() => {
    if (!el.current) return;
    const m = createMap(el.current, lat && lng ? [lng, lat] : DEFAULT, lat ? 16.5 : 14, true);
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-left');
    m.on('movestart', () => setMoving(true));
    m.on('moveend', () => {
      setMoving(false);
      if (programmatic.current) { programmatic.current = false; }
      const c = m.getCenter();
      cb.current(c.lat, c.lng);
    });
    map.current = m;
    return () => { m.remove(); map.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m || !lat || !lng) return;
    const c = m.getCenter();
    if (Math.abs(c.lat - lat) > 1e-5 || Math.abs(c.lng - lng) > 1e-5) { programmatic.current = true; m.jumpTo({ center: [lng, lat] }); }
  }, [lat, lng]);

  function locate() {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition((p) => {
      setLocating(false);
      map.current?.flyTo({ center: [p.coords.longitude, p.coords.latitude], zoom: 17, speed: 1.6 });
    }, () => { setLocating(false); alert(tr('مقدرناش نحدد موقعك. فعّل الـ GPS واسمح للتطبيق.', 'Could not get your location. Enable GPS.')); },
    { enableHighAccuracy: true, timeout: 15000 });
  }

  return (
    <div className="mapbox" style={{ height }}>
      <div ref={el} className="mapbox-canvas" />
      <div className={`map-pin ${moving ? 'lifted' : ''}`} aria-hidden><span /></div>
      <button type="button" className="map-locate" onClick={locate} aria-label={tr('موقعي الحالي', 'My location')}>
        {locating ? <Loader2 size={20} className="spin" /> : <Crosshair size={20} />}
      </button>
      <div className="map-hint">{tr('حرّك الخريطة لحد ما الدبوس يبقى على المكان بالظبط', 'Move the map until the pin is exactly on the place')}</div>
    </div>
  );
}

/** Read-only map with a marker (shop page). */
export function MapView({ lat, lng, height = 200 }: { lat: number; lng: number; height?: number }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!el.current) return;
    const m = createMap(el.current, [lng, lat], 16, false);
    const dot = document.createElement('div'); dot.className = 'map-marker';
    new maplibregl.Marker({ element: dot, anchor: 'bottom' }).setLngLat([lng, lat]).addTo(m);
    return () => { m.remove(); };
  }, [lat, lng]);
  return <div className="mapbox" style={{ height }}><div ref={el} className="mapbox-canvas" /></div>;
}

