import { useCallback, useEffect, useMemo, useState } from 'react';
import type L from 'leaflet';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { BaseMap, type MapView } from '@shared/map/BaseMap';
import { useMarkers, type MapPoint } from '@shared/map/useMarkers';
import { categoryOf, STATUS_NAMES } from '@shared/reportNames';
import { RequestError } from '@admin/components/RequestError/RequestError';
import { adminPath } from '@admin/config/adminRoutes';
import { useAdminRequest } from '@admin/hooks/useAdminRequest';
import type { AdminTheme } from '@admin/hooks/useAdminTheme';
import { useArea } from '@admin/hooks/useArea';
import { adminApi } from '@admin/services/adminApi';
import shared from '@admin/styles/adminShared.module.css';
import type { ReportFilters, ReportPoint } from '@admin/types/reports';
import { formatOperatorDateTime } from '@admin/utils/formatOperatorDateTime';
import styles from './AdminReportsPage.module.css';

const LABELS = { zoomIn: 'Priblížiť', zoomOut: 'Oddialiť' };
const NOTHING: ReportPoint[] = [];

/** Coming back from a report shows the same part of the map. */
let lastView: MapView | null = null;

export function ReportsMap({ filters }: { filters: ReportFilters }) {
  const theme = useOutletContext<AdminTheme>();
  const navigate = useNavigate();
  const area = useArea();
  const [map, setMap] = useState<L.Map | null>(null);
  const { data, loading, error, reload } = useAdminRequest(
    useCallback((signal: AbortSignal) => adminApi.getReportPoints(filters, signal), [filters]),
    { failure: 'Hlásenia sa nepodarilo načítať.' },
  );
  const points = useMemo<MapPoint[]>(
    () =>
      (data ?? NOTHING).map(({ id, kind, category, status, submittedAt, inventoryNumber, latitude, longitude }) => {
        const { icon, sk } = categoryOf(kind, category);
        const place = inventoryNumber ? `, lampa ${inventoryNumber}` : '';
        return {
          id,
          latitude,
          longitude,
          look: status,
          icon: kind === 'lamp' ? '💡' : icon,
          label: `Č. ${id}: ${sk}${place}, ${STATUS_NAMES[status].sk}, ${formatOperatorDateTime(submittedAt)}`,
        };
      }),
    [data],
  );
  useMarkers(
    map,
    points,
    useCallback((id: MapPoint['id']) => void navigate(adminPath('reports', id)), [navigate]),
  );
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
        {loading ? 'Načítavam hlásenia…' : `Na mape: ${points.length}. Kliknutím na značku otvoríte hlásenie.`}
      </p>
      <div className={styles.map} role="region" aria-label="Mapa hlásení">
        {area && <BaseMap area={area} theme={theme} labels={LABELS} view={lastView} onReady={setMap} />}
      </div>
    </>
  );
}
