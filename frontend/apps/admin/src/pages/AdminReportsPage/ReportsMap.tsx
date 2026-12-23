import { useCallback, useEffect, useMemo, useState } from 'react';
import type L from 'leaflet';
import type { MapView } from '@shared/map/BaseMap';
import { useMarkers, type MapPoint } from '@shared/map/useMarkers';
import { useViewMemory } from '@shared/map/useViewMemory';
import { categoryOf, STATUS_NAMES } from '@shared/reportNames';
import { AdminMap } from '@admin/components/AdminMap/AdminMap';
import { RequestError } from '@admin/components/RequestError/RequestError';
import { useAdminRequest } from '@admin/hooks/useAdminRequest';
import { useArea } from '@admin/hooks/useArea';
import { adminApi } from '@admin/services/adminApi';
import shared from '@admin/styles/adminShared.module.css';
import type { ReportFilters, ReportPoint } from '@admin/types/reports';
import { formatOperatorDateTime } from '@admin/utils/formatOperatorDateTime';
import styles from './AdminReportsPage.module.css';
import { placeName, placesOf } from './reportPlaces';
import { ReportsWindow } from './ReportsWindow';

const NOTHING: ReportPoint[] = [];

/** Coming back from a report shows the same part of the map. */
let lastView: MapView | null = null;
const remember = (view: MapView) => {
  lastView = view;
};

export function ReportsMap({ filters }: { filters: ReportFilters }) {
  const area = useArea();
  const [map, setMap] = useState<L.Map | null>(null);
  const [chosen, setChosen] = useState<MapPoint['id'] | null>(null);
  const { data, loading, error, reload } = useAdminRequest(
    useCallback((signal: AbortSignal) => adminApi.getReportPoints(filters, signal), [filters]),
    { failure: 'Hlásenia sa nepodarilo načítať.' },
  );
  const places = useMemo(() => placesOf(data ?? NOTHING), [data]);
  const markers = useMemo<MapPoint[]>(
    () =>
      places.map((place) => {
        const { id, latitude, longitude, status, reports } = place;
        const [{ kind, category, inventoryNumber, submittedAt, id: number }] = reports;
        const { icon, sk } = categoryOf(kind, category);
        const lamp = inventoryNumber ? `, lampa ${inventoryNumber}` : '';
        return {
          id,
          latitude,
          longitude,
          look: status,
          icon: kind === 'lamp' ? '💡' : icon,
          label:
            reports.length === 1
              ? `Č. ${number}: ${sk}${lamp}, ${STATUS_NAMES[status].sk}, ${formatOperatorDateTime(submittedAt)}`
              : `${placeName(place)}, ${STATUS_NAMES[status].sk}`,
        };
      }),
    [places],
  );
  useMarkers(map, markers, setChosen);
  const close = useCallback(() => setChosen(null), []);
  const shown = places.find(({ id }) => id === chosen);
  useEffect(() => {
    if (!map) return;
    map.on('click', close);
    return () => {
      map.off('click', close);
    };
  }, [map, close]);
  useViewMemory(map, remember);

  return (
    <>
      <RequestError message={error} onRetry={reload} />
      <p className={shared.muted} role="status">
        {loading
          ? 'Načítavam hlásenia…'
          : `Na mape: ${data?.length ?? 0}. Kliknite na značku, hlásenie sa ukáže nad ňou.`}
      </p>
      <div className={styles.map} role="region" aria-label="Mapa hlásení">
        {area && <AdminMap area={area} view={lastView} onReady={setMap} />}
        {map && shown && <ReportsWindow key={shown.id} map={map} place={shown} onClose={close} />}
      </div>
    </>
  );
}
