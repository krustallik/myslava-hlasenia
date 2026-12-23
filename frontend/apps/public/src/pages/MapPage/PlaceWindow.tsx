import type { ReactNode } from 'react';
import type L from 'leaflet';
import type { Position } from '@shared/map/area';
import { MapPopup } from '@shared/map/MapPopup';
import { usePreferences } from '@/i18n/Preferences';

export interface WindowProps {
  map: L.Map;
  /** Pixels at the top of the map under the button with the position of the device. */
  covered: number;
  onClose: () => void;
}

interface Props extends WindowProps {
  place: Position;
  lift: number;
  zoom?: number;
  title: ReactNode;
  children: ReactNode;
}

/** A window of the public map: the same for a lamp, a disorder and a place that was just chosen. */
export function PlaceWindow(props: Props) {
  const { messages } = usePreferences();
  return <MapPopup {...props} closeLabel={messages.close} />;
}
