import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { isInArea, type Area } from '@shared/map/area';
import { useGeolocation } from '@/hooks/useGeolocation';
import { usePreferences } from '@/i18n/Preferences';
import { LocationDialog } from './LocationDialog';
import styles from './LocationButton.module.css';

const DEVICE_ZOOM = 17;
const ANSWERED_KEY = 'myslava-location';

/** The answer holds until the tab is closed, so nobody is asked again on every return to the map. */
function wasAnswered(): boolean {
  try {
    return sessionStorage.getItem(ANSWERED_KEY) !== null;
  } catch {
    return false;
  }
}

interface Props {
  map: L.Map | null;
  area: Area;
  /** Should the map move to the device as soon as its position is known? */
  follow: boolean;
}

/** Shows where the device is and moves the map there. It never chooses anything by itself. */
export function LocationButton({ map, area, follow }: Props) {
  const text = usePreferences().messages.map;
  const { status, position, undecided, requestPosition } = useGeolocation();
  const wanted = useRef(follow);
  const [asked, setAsked] = useState(false);
  const [answered, setAnswered] = useState(wasAnswered);
  const outside = position !== null && !isInArea(area, position);

  useEffect(() => {
    if (!map) return;
    // Whoever has started to work with the map must not lose the place when the position arrives.
    const stay = () => {
      wanted.current = false;
    };
    map.on('dragstart zoomstart click popupopen', stay);
    return () => {
      map.off('dragstart zoomstart click popupopen', stay);
    };
  }, [map]);
  useEffect(() => {
    if (!map || !position) return;
    const place: L.LatLngTuple = [position.latitude, position.longitude];
    // The light circle around it tells the device from a lamp.
    const dot = L.layerGroup([
      L.circleMarker(place, { radius: 22, interactive: false, className: styles.halo }),
      L.circleMarker(place, { radius: 8, interactive: false, className: styles.device }),
    ]).addTo(map);
    if (wanted.current && !outside) map.setView(place, Math.max(map.getZoom(), DEVICE_ZOOM));
    wanted.current = false;
    return () => {
      dot.remove();
    };
  }, [map, position, outside]);

  const ask = () => {
    wanted.current = true;
    setAsked(true);
    requestPosition();
  };
  const answer = (allowed: boolean) => {
    setAnswered(true);
    try {
      sessionStorage.setItem(ANSWERED_KEY, 'answered');
    } catch {
      // Without storage the question comes back with the next visit of the map.
    }
    if (allowed) ask();
  };

  const problem =
    status === 'available' ? (outside ? text.location.outside : '') : status === 'idle' ? '' : text.location[status];
  return (
    <div className={styles.location}>
      <button type="button" disabled={status === 'requesting'} onClick={ask}>
        <svg aria-hidden="true" viewBox="0 0 24 24" focusable="false">
          <circle cx="12" cy="12" r="7.25" />
          <circle cx="12" cy="12" r="2.25" />
          <path d="M12 1.75v3M12 19.25v3M1.75 12h3M19.25 12h3" />
        </svg>
        {text.myLocation}
      </button>
      <p role="status">{asked ? problem : ''}</p>
      {undecided && !answered && <LocationDialog onAnswer={answer} />}
    </div>
  );
}
