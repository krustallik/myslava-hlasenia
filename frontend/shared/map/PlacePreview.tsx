import { useMemo, useState } from 'react';
import type L from 'leaflet';
import type { Area, Position } from './area';
import { BaseMap } from './BaseMap';
import styles from './BaseMap.module.css';
import { usePin } from './usePin';

interface Props {
  area: Area;
  theme: 'light' | 'dark';
  place: Position;
}

const STILL = { zoomIn: '', zoomOut: '' };

/** A small map that shows one place. The size comes from the element around it. */
export function PlacePreview({ area, theme, place: { latitude, longitude } }: Props) {
  const [map, setMap] = useState<L.Map | null>(null);
  const center = useMemo<Position>(() => ({ latitude, longitude }), [latitude, longitude]);
  usePin(map, center);
  return (
    // Only a picture: nothing in it can be pressed or read out, the page says the same in words.
    <div className={styles.still} ref={(element) => element?.setAttribute('inert', '')}>
      <BaseMap
        key={`${latitude} ${longitude}`}
        area={area}
        theme={theme}
        labels={STILL}
        view={{ center, zoom: 17 }}
        still
        onReady={setMap}
      />
    </div>
  );
}
