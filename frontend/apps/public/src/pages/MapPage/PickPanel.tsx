import { useEffect, useRef, useState } from 'react';
import type L from 'leaflet';
import { isInArea, type Area, type Position } from '@shared/map/area';
import ui from '@/components/ui.module.css';
import { usePreferences } from '@/i18n/Preferences';
import styles from './MapPage.module.css';

interface Props {
  map: L.Map;
  area: Area;
  onCancel: () => void;
  onConfirm: (place: Position) => void;
}

/** Close enough to tell one house from another. */
const PICK_ZOOM = 17;

/** About a metre; more digits would only pretend to be exact. */
const round = (degrees: number) => Number(degrees.toFixed(5));

function centerOf(map: L.Map): Position {
  const { lat, lng } = map.getCenter();
  return { latitude: round(lat), longitude: round(lng) };
}

/** The pin stands still in the middle and the map moves under it: this works with a finger, a mouse and arrow keys. */
export function PickPanel({ map, area, onCancel, onConfirm }: Props) {
  const { messages } = usePreferences();
  const text = messages.map;
  const [place, setPlace] = useState(() => centerOf(map));
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const follow = () => setPlace(centerOf(map));
    // From far away the edge of the area could not get under the pin, because the map does not move that far.
    const closer = () => Math.max(map.getZoom(), PICK_ZOOM);
    const moveHere = ({ latlng }: L.LeafletMouseEvent) => map.setView(latlng, closer());
    map.on('move', follow).on('click', moveHere);
    map.setZoom(closer());
    heading.current?.focus();
    return () => {
      map.off('move', follow).off('click', moveHere);
    };
  }, [map]);

  const inside = isInArea(area, place);
  return (
    <section className={styles.card}>
      <h2 ref={heading} tabIndex={-1}>
        {text.pickTitle}
      </h2>
      <p className={styles.intro}>{text.pickHint}</p>
      <p className={ui.error} role="status">
        {inside ? '' : text.pickOutside}
      </p>
      <div className={ui.actions}>
        <button type="button" className={ui.secondary} onClick={onCancel}>
          {text.cancel}
        </button>
        <button
          type="button"
          className={`${ui.primary} ${styles.grow}`}
          disabled={!inside}
          onClick={() => onConfirm(place)}
        >
          {text.pickConfirm}
        </button>
      </div>
    </section>
  );
}
