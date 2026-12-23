import { useCallback, useEffect, useMemo, useState } from 'react';
import type L from 'leaflet';
import { useSearchParams } from 'react-router-dom';
import type { Position } from '@shared/map/area';
import type { MapView } from '@shared/map/BaseMap';
import { useMarkers, type MapPoint } from '@shared/map/useMarkers';
import { usePlaceClick } from '@shared/map/usePlaceClick';
import { useViewMemory } from '@shared/map/useViewMemory';
import { AdminMap } from '@admin/components/AdminMap/AdminMap';
import { RequestError } from '@admin/components/RequestError/RequestError';
import { useAdminRequest } from '@admin/hooks/useAdminRequest';
import { useArea } from '@admin/hooks/useArea';
import { adminApi } from '@admin/services/adminApi';
import type { LampPoint } from '@admin/types/admin';
import styles from './AdminStreetLightsPage.module.css';
import { LampWindow } from './LampWindow';
import { NewLampWindow } from './NewLampWindow';

/** What the window on the map is about: a lamp, or the place of a new one. */
type Subject = { lamp: number; reason?: 'added' | 'asked' } | { place: Position };

/** Coming back from a lamp shows the same part of the map. */
let lastView: MapView | null = null;
const remember = (view: MapView) => {
  lastView = view;
};

/** All lamps on one map. A click next to them adds a new one. */
export function LampsMap({ onCount }: { onCount: (count: number) => void }) {
  const asked = Number(useSearchParams()[0].get('lamp'));
  const area = useArea();
  const [map, setMap] = useState<L.Map | null>(null);
  const [subject, setSubject] = useState<Subject | null>(asked > 0 ? { lamp: asked, reason: 'asked' } : null);
  const [added, setAdded] = useState<LampPoint[]>([]);
  const { data, loading, error, reload } = useAdminRequest(adminApi.listLampPoints, {
    failure: 'Svetelné body sa nepodarilo načítať.',
  });
  const lamps = useMemo(() => {
    const loaded = data ?? [];
    return [...loaded, ...added.filter(({ id }) => !loaded.some((lamp) => lamp.id === id))];
  }, [data, added]);
  useEffect(() => {
    if (data) onCount(lamps.length);
  }, [data, lamps, onCount]);

  const markers = useMemo<MapPoint[]>(
    () =>
      lamps.map(({ id, number, latitude, longitude, reportedAt }) => ({
        id,
        latitude,
        longitude,
        look: reportedAt ? 'reported' : 'lamp',
        label: `Lampa ${number}${reportedAt ? ', nahlásená' : ''}`,
      })),
    [lamps],
  );
  useMarkers(
    map,
    markers,
    useCallback((id: MapPoint['id']) => setSubject({ lamp: Number(id) }), []),
  );
  usePlaceClick(
    map,
    useCallback((place: Position) => setSubject({ place }), []),
  );
  useViewMemory(map, remember);
  const close = useCallback(() => setSubject(null), []);
  const chosen = subject && 'lamp' in subject ? lamps.find(({ id }) => id === subject.lamp) : undefined;

  return (
    <>
      <RequestError message={error} onRetry={reload} />
      <div className={styles.map} role="region" aria-label="Mapa svetelných bodov" aria-busy={loading}>
        {area && <AdminMap area={area} view={lastView} onReady={setMap} />}
        {map && subject && 'lamp' in subject && chosen && (
          <LampWindow key={chosen.id} map={map} lamp={chosen} reason={subject.reason} onClose={close} />
        )}
        {/* The same window while the place is being corrected, so the typed number stays. */}
        {map && area && subject && 'place' in subject && (
          <NewLampWindow
            map={map}
            area={area}
            place={subject.place}
            onClose={close}
            onAdded={(lamp) => {
              setAdded((others) => [...others, lamp]);
              setSubject({ lamp: lamp.id, reason: 'added' });
            }}
          />
        )}
      </div>
    </>
  );
}
