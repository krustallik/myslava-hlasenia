import { useEffect } from 'react';
import L from 'leaflet';
import type { Position } from './area';
import styles from './markers.module.css';

/** From the tip of the pin to its top, in pixels. */
export const PIN_HEIGHT = 44;

/** A pin that shows the place somebody has just chosen. */
export function usePin(map: L.Map | null, place: Position | null): void {
  const { latitude, longitude } = place ?? {};
  useEffect(() => {
    if (!map || latitude === undefined || longitude === undefined) return;
    const shape = document.createElement('span');
    shape.className = styles.pin;
    const pin = L.marker([latitude, longitude], {
      icon: L.divIcon({ className: '', html: shape, iconSize: [36, 36], iconAnchor: [18, PIN_HEIGHT] }),
      interactive: false,
      keyboard: false,
      zIndexOffset: 10_000,
    }).addTo(map);
    return () => {
      pin.remove();
    };
  }, [map, latitude, longitude]);
}
