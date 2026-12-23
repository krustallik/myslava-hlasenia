import { useEffect, useMemo, useState } from 'react';
import type L from 'leaflet';
import { useOutletContext } from 'react-router-dom';
import { isNearArea, type Position } from '@shared/map/area';
import { BaseMap } from '@shared/map/BaseMap';
import { useHighlight, useMarkers } from '@shared/map/useMarkers';
import type { AdminTheme } from '@admin/hooks/useAdminTheme';
import { useArea } from '@admin/hooks/useArea';
import shared from '@admin/styles/adminShared.module.css';
import styles from './LampPlacePicker.module.css';

const LABELS = { zoomIn: 'Priblížiť', zoomOut: 'Oddialiť' };
const nothing = () => undefined;
/** The server decides in the end (backend/src/domain/lampRules.ts). */
const MAX_METRES_OUTSIDE = 100;

/** Shows the typed coordinates on a map, and a click there fills them in. */
export function LampPlacePicker({ place, onPick }: { place: Position | null; onPick: (place: Position) => void }) {
  const theme = useOutletContext<AdminTheme>();
  const area = useArea();
  const [map, setMap] = useState<L.Map | null>(null);
  const { latitude, longitude } = place ?? {};
  const shown = useMemo(
    () => (latitude === undefined || longitude === undefined ? null : { latitude, longitude }),
    [latitude, longitude],
  );
  const points = useMemo(
    () => (shown ? [{ id: 0, ...shown, look: 'lamp' as const, label: 'Poloha svetelného bodu' }] : []),
    [shown],
  );
  useMarkers(map, points, nothing);
  useHighlight(map, shown);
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
          <BaseMap
            area={area}
            theme={theme}
            labels={LABELS}
            view={shown && !outside ? { center: shown, zoom: 17 } : null}
            onReady={setMap}
          />
        )}
      </div>
      <p className={shared.error} role="status">
        {outside ? 'Toto miesto je mimo Myslavy.' : ''}
      </p>
    </div>
  );
}
