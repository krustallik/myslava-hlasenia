import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { isInArea, type Area } from '@shared/map/area';
import { useGeolocation } from '@/hooks/useGeolocation';
import { usePreferences } from '@/i18n/Preferences';
import styles from './LocationButton.module.css';

const DEVICE_ZOOM = 17;

/** Shows where the device is and moves the map there. It never chooses anything by itself. */
export function LocationButton({ map, area }: { map: L.Map | null; area: Area }) {
  const text = usePreferences().messages.map;
  const { status, position, requestPosition } = useGeolocation();
  const wanted = useRef(false);
  const [asked, setAsked] = useState(false);
  const outside = position !== null && !isInArea(area, position);

  useEffect(() => {
    if (!map || !position) return;
    const place: L.LatLngTuple = [position.latitude, position.longitude];
    const dot = L.circleMarker(place, { radius: 8, interactive: false, className: styles.device }).addTo(map);
    if (wanted.current && !outside) map.setView(place, Math.max(map.getZoom(), DEVICE_ZOOM));
    wanted.current = false;
    return () => {
      dot.remove();
    };
  }, [map, position, outside]);

  const problem =
    status === 'available' ? (outside ? text.location.outside : '') : status === 'idle' ? '' : text.location[status];
  return (
    <div className={styles.location}>
      <button
        type="button"
        disabled={status === 'requesting'}
        onClick={() => {
          wanted.current = true;
          setAsked(true);
          requestPosition();
        }}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" focusable="false">
          <circle cx="12" cy="12" r="7.25" />
          <circle cx="12" cy="12" r="2.25" />
          <path d="M12 1.75v3M12 19.25v3M1.75 12h3M19.25 12h3" />
        </svg>
        {text.myLocation}
      </button>
      <p role="status">{asked ? problem : ''}</p>
    </div>
  );
}
