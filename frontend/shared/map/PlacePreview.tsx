import { useMemo, useState } from 'react';
import type L from 'leaflet';
import type { Area, Position } from './area';
import { BaseMap } from './BaseMap';
import styles from './BaseMap.module.css';
import { useHighlight, useMarkers, type MapPoint } from './useMarkers';

interface Props {
  area: Area;
  theme: 'light' | 'dark';
  point: MapPoint;
}

const STILL = { zoomIn: '', zoomOut: '' };
const nothing = () => undefined;

/** A small map that shows one place. The size comes from the element around it. */
export function PlacePreview({ area, theme, point }: Props) {
  const [map, setMap] = useState<L.Map | null>(null);
  const { latitude, longitude, look, icon, label } = point;
  const center = useMemo<Position>(() => ({ latitude, longitude }), [latitude, longitude]);
  const points = useMemo(
    () => [{ id: 0, latitude, longitude, look, icon, label }],
    [latitude, longitude, look, icon, label],
  );
  useMarkers(map, points, nothing);
  useHighlight(map, center);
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
