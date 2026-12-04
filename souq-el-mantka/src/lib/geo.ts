import type { City, Neighborhood } from './types';

export function distanceKm(aLat: number, aLng: number, bLat: number, bLng: number) {
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(bLat - aLat) / 2) ** 2 + Math.cos(r(aLat)) * Math.cos(r(bLat)) * Math.sin(r(bLng - aLng) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

export const SERVICE_RADIUS_KM = 25;   // a city "covers" points within this distance
const HOOD_RADIUS_KM = 3;

export interface Detected { city: City | null; hood: Neighborhood | null; cityKm: number | null; served: boolean }

/** Nearest served city / neighbourhood for a point (no external service needed). */
export function detectPlace(lat: number, lng: number, cities: City[], hoods: Neighborhood[]): Detected {
  let city: City | null = null, cityKm: number | null = null;
  for (const c of cities) {
    if (c.lat == null || c.lng == null) continue;
    const d = distanceKm(lat, lng, c.lat, c.lng);
    if (cityKm === null || d < cityKm) { city = c; cityKm = d; }
  }
  const served = cityKm !== null && cityKm <= SERVICE_RADIUS_KM;
  let hood: Neighborhood | null = null, best = Infinity;
  if (served && city) for (const h of hoods) {
    if (h.city_id !== city.id || h.lat == null || h.lng == null) continue;
    const d = distanceKm(lat, lng, h.lat, h.lng);
    if (d < best && d <= HOOD_RADIUS_KM) { hood = h; best = d; }
  }
  return { city: served ? city : null, hood, cityKm, served };
}

/** Street-level address from OpenStreetMap Nominatim (free, no key). Returns null on failure. */
export async function reverseGeocode(lat: number, lng: number, lang: 'ar' | 'en'): Promise<{ address: string; area: string | null } | null> {
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&lat=${lat}&lon=${lng}&accept-language=${lang}`);
    if (!r.ok) return null;
    const j = await r.json();
    const a = j.address ?? {};
    const area = a.suburb || a.neighbourhood || a.quarter || a.village || a.hamlet || null;
    // nearest named place (shop, mosque, school...) makes a good landmark
    const poi = j.name && j.name !== a.road ? j.name : null;
    const road = a.road ? (a.house_number ? `${a.road} ${a.house_number}` : a.road) : null;
    const near = poi ? (lang === 'ar' ? `بجوار ${poi}` : `near ${poi}`) : null;
    const parts = [road, near, area, a.town || a.city || a.village || a.county].filter((x, i, arr) => x && arr.indexOf(x) === i);
    return { address: parts.length ? parts.join('، ') : (j.display_name ?? '').split(',').slice(0, 3).join('،'), area };
  } catch { return null; }
}

export function getPosition(): Promise<{ lat: number; lng: number }> {
  return new Promise((res, rej) => {
    if (!navigator.geolocation) return rej(new Error('NO_GPS'));
    navigator.geolocation.getCurrentPosition((p) => res({ lat: p.coords.latitude, lng: p.coords.longitude }), rej,
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
  });
}

export const osmLink = (lat: number, lng: number) => `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=18/${lat}/${lng}`;
export const gmapsLink = (lat: number, lng: number) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
