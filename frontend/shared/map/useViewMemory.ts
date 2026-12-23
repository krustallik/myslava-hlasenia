import { useEffect } from 'react';
import type L from 'leaflet';
import type { MapView } from './BaseMap';

/** Tells after every move which part of the map is seen, so that coming back can show the same one. */
export function useViewMemory(map: L.Map | null, remember: (view: MapView) => void): void {
  useEffect(() => {
    if (!map) return;
    const tell = () => {
      const { lat: latitude, lng: longitude } = map.getCenter();
      remember({ center: { latitude, longitude }, zoom: map.getZoom() });
    };
    map.on('moveend', tell);
    return () => {
      map.off('moveend', tell);
    };
  }, [map, remember]);
}
