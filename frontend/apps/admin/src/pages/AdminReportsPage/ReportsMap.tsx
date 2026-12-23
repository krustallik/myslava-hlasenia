import { useCallback, useEffect, useMemo, useState } from 'react';
import type L from 'leaflet';
import { useOutletContext } from 'react-router-dom';
import { BaseMap, type MapView } from '@shared/map/BaseMap';
import { useMarkers, type MapPoint } from '@shared/map/useMarkers';
import { categoryOf, STATUS_NAMES } from '@shared/reportNames';
import { RequestError } from '@admin/components/RequestError/RequestError';
import { useAdminRequest } from '@admin/hooks/useAdminRequest';
import type { AdminTheme } from '@admin/hooks/useAdminTheme';
import { useArea } from '@admin/hooks/useArea';
import { adminApi } from '@admin/services/adminApi';
import shared from '@admin/styles/adminShared.module.css';
import type { ReportFilters, ReportPoint } from '@admin/types/reports';
import { formatOperatorDateTime } from '@admin/utils/formatOperatorDateTime';
import styles from './AdminReportsPage.module.css';
import { placeName, placesOf } from './reportPlaces';
import { ReportsWindow } from './ReportsWindow';

const LABELS = { zoomIn: 'Priblížiť', zoomOut: 'Oddialiť' };
const NOTHING: ReportPoint[] = [];

/** Coming back from a report shows the same part of the map. */
let lastView: MapView | null = null;

export function ReportsMap({ filters }: { filters: ReportFilters }) {
  const theme = useOutletContext<AdminTheme>();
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
  useEffect(() => {
    if (!map) return;
    const remember = () => {
      const { lat: latitude, lng: longitude } = map.getCenter();
      lastView = { center: { latitude, longitude }, zoom: map.getZoom() };
    };
    map.on('moveend', remember);
    return () => {
      map.off('moveend', remember);
    };
  }, [map]);

  return (
    <>
      <RequestError message={error} onRetry={reload} />
      <p className={shared.muted} role="status">
        {loading
          ? 'Načítavam hlásenia…'
          : `Na mape: ${data?.length ?? 0}. Kliknite na značku, hlásenie sa ukáže nad ňou.`}
      </p>
      <div className={styles.map} role="region" aria-label="Mapa hlásení">
        {area && <BaseMap area={area} theme={theme} labels={LABELS} view={lastView} onReady={setMap} />}
        {map && shown && <ReportsWindow key={shown.id} map={map} place={shown} onClose={close} />}
      </div>
    </>
  );
}
