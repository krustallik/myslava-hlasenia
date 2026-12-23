import { useEffect, useMemo, useState } from 'react';
import type L from 'leaflet';
import { isNearArea, type Position } from '@shared/map/area';
import { usePin } from '@shared/map/usePin';
import { AdminMap } from '@admin/components/AdminMap/AdminMap';
import { useArea } from '@admin/hooks/useArea';
import shared from '@admin/styles/adminShared.module.css';
import styles from './LampPlacePicker.module.css';

/** The server decides in the end (backend/src/domain/lampRules.ts). */
export const MAX_METRES_OUTSIDE = 100;

/** Shows the typed coordinates on a map, and a click there fills them in. */
export function LampPlacePicker({ place, onPick }: { place: Position | null; onPick: (place: Position) => void }) {
  const area = useArea();
  const [map, setMap] = useState<L.Map | null>(null);
  const { latitude, longitude } = place ?? {};
  const shown = useMemo(
    () => (latitude === undefined || longitude === undefined ? null : { latitude, longitude }),
    [latitude, longitude],
  );
  usePin(map, shown);
  useEffect(() => {
    if (!map) return;
    const pick = ({ latlng }: L.LeafletMouseEvent) =>
      onPick({ latitude: Number(latlng.lat.toFixed(6)), longitude: Number(latlng.lng.toFixed(6)) });
    map.on('click', pick);
    return () => {
      map.off('click', pick);
    };
  }, [map, onPick]);

  const outside = area && shown && !isNearArea(area, shown, MAX_METRES_OUTSIDE);
  return (
    <div>
      <p className={shared.muted}>Polohu môžete vybrať aj kliknutím na mapu.</p>
      <div className={styles.map} role="region" aria-label="Mapa na výber polohy">
        {area && (
          <AdminMap area={area} view={shown && !outside ? { center: shown, zoom: 17 } : null} onReady={setMap} />
        )}
      </div>
      <p className={shared.error} role="status">
        {outside ? 'Toto miesto je mimo Myslavy.' : ''}
      </p>
    </div>
  );
}
