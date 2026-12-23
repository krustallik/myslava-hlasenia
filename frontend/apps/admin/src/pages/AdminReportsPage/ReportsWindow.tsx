import { useCallback } from 'react';
import type L from 'leaflet';
import { Link } from 'react-router-dom';
import { MAIN_BUTTON, MapPopup } from '@shared/map/MapPopup';
import { categoryOf } from '@shared/reportNames';
import { EmailLink, PhoneLink } from '@admin/components/ContactLinks/ContactLinks';
import { ReportPhotoImage } from '@admin/components/ReportPhoto/ReportPhoto';
import { StatusBadge } from '@admin/components/StatusBadge/StatusBadge';
import { adminPath } from '@admin/config/adminRoutes';
import { useAdminRequest } from '@admin/hooks/useAdminRequest';
import { adminApi } from '@admin/services/adminApi';
import shared from '@admin/styles/adminShared.module.css';
import type { ReportPoint } from '@admin/types/reports';
import { formatOperatorDateTime } from '@admin/utils/formatOperatorDateTime';
import styles from './AdminReportsPage.module.css';
import { placeName, type ReportPlace } from './reportPlaces';

const SIGN_RADIUS = 18;

/** Everything about one report; the map brings only a part, the rest is loaded. */
function OneReport({ point }: { point: ReportPoint }) {
  const { id, status, submittedAt, inventoryNumber } = point;
  const { data, error } = useAdminRequest(
    useCallback(() => adminApi.getReport(id), [id]),
    { failure: 'Podrobnosti sa nepodarilo načítať.' },
  );
  const open = status === 'new' || status === 'in_progress';
  return (
    <>
      <p>
        <StatusBadge status={status} /> Hlásenie č. {id}
        {inventoryNumber && `, lampa ${inventoryNumber}`}
      </p>
      <p className={shared.muted}>Prijaté {formatOperatorDateTime(submittedAt)}</p>
      {error && <p role="alert">{error}</p>}
      {!data && !error && <p role="status">Načítavam…</p>}
      {data && (
        <>
          {data.description && <p className={styles.words}>{data.description}</p>}
          {data.photos.length > 0 && (
            <ul className={styles.photos}>
              {data.photos.map((photo, index) => (
                <li key={photo.id}>
                  <ReportPhotoImage reportId={id} photo={photo} size="small" label={`Fotografia ${index + 1}`} />
                </li>
              ))}
            </ul>
          )}
          {(data.contactPhone || data.contactEmail) && (
            <p className={styles.words}>
              {data.contactName && <>{data.contactName}, </>}
              {data.contactPhone && <PhoneLink phone={data.contactPhone} />}
              {data.contactPhone && data.contactEmail && ', '}
              {data.contactEmail && <EmailLink email={data.contactEmail} />}
            </p>
          )}
          {data.publicNote && (
            <p className={styles.words}>
              <strong>Správa pre obyvateľa:</strong> {data.publicNote}
            </p>
          )}
        </>
      )}
      <Link to={adminPath('reports', id)} className={`${shared.button} ${MAIN_BUTTON}`}>
        {open ? 'Otvoriť a vybaviť' : 'Otvoriť hlásenie'}
      </Link>
    </>
  );
}

function SeveralReports({ reports }: { reports: readonly ReportPoint[] }) {
  return (
    <ul className={styles.reports}>
      {reports.map(({ id, kind, category, status, submittedAt }) => (
        <li key={id}>
          <Link to={adminPath('reports', id)}>
            Č. {id}: {categoryOf(kind, category).sk}
          </Link>
          <span>
            <StatusBadge status={status} /> {formatOperatorDateTime(submittedAt)}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** The window above a marker of the map: a single report, or the list of those that share the place. */
export function ReportsWindow({ map, place, onClose }: { map: L.Map; place: ReportPlace; onClose: () => void }) {
  const { reports } = place;
  const [first] = reports;
  const { icon, sk } = categoryOf(first.kind, first.category);
  const single = reports.length === 1;
  return (
    <MapPopup
      map={map}
      place={place}
      lift={SIGN_RADIUS}
      title={
        single ? (
          <>
            <span aria-hidden="true">{icon}</span> {sk}
          </>
        ) : (
          placeName(place)
        )
      }
      closeLabel="Zavrieť"
      onClose={onClose}
    >
      <div className={styles.window}>{single ? <OneReport point={first} /> : <SeveralReports reports={reports} />}</div>
    </MapPopup>
  );
}
