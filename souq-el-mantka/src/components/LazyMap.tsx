import { lazy, Suspense, ComponentProps } from 'react';
import { Spinner } from './ui';

// The map library is large: load it only when a map is actually shown.
const MapPickerImpl = lazy(() => import('./MapPicker').then((m) => ({ default: m.MapPicker })));
const MapViewImpl = lazy(() => import('./MapPicker').then((m) => ({ default: m.MapView })));

export function LazyMapPicker(p: ComponentProps<typeof MapPickerImpl>) {
  return <Suspense fallback={<div className="mapbox" style={{ height: p.height ?? 260 }}><Spinner /></div>}><MapPickerImpl {...p} /></Suspense>;
}
export function LazyMapView(p: ComponentProps<typeof MapViewImpl>) {
  return <Suspense fallback={<div className="mapbox" style={{ height: p.height ?? 200 }}><Spinner /></div>}><MapViewImpl {...p} /></Suspense>;
}
