import { useEffect } from 'react';
import type L from 'leaflet';
import type { Position } from '@shared/map/area';

/** Long enough to tell a double click, which zooms, from a click that chooses a place. */
const DOUBLE_CLICK_MS = 250;

/** About a metre; more digits would only pretend to be exact. */
const round = (degrees: number) => Number(degrees.toFixed(5));
export const toPlace = ({ lat, lng }: L.LatLng): Position => ({ latitude: round(lat), longitude: round(lng) });

/** Calls back with the place somebody clicked next to the markers. */
export function usePlaceClick(map: L.Map | null, onPlace: (place: Position) => void): void {
  useEffect(() => {
    if (!map) return;
    let timer: number | undefined;
    const forget = () => window.clearTimeout(timer);
    const click = ({ latlng }: L.LeafletMouseEvent) => {
      forget();
      timer = window.setTimeout(() => onPlace(toPlace(latlng)), DOUBLE_CLICK_MS);
    };
    map.on('click', click).on('dblclick', forget);
    return () => {
      forget();
      map.off('click', click).off('dblclick', forget);
    };
  }, [map, onPlace]);
}
