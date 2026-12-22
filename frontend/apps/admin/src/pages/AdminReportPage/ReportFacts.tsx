import { Link, useOutletContext } from 'react-router-dom';
import { PlacePreview } from '@shared/map/PlacePreview';
import { categoryOf } from '@shared/reportNames';
import { adminPath } from '@admin/config/adminRoutes';
import type { AdminTheme } from '@admin/hooks/useAdminTheme';
import { useArea } from '@admin/hooks/useArea';
import shared from '@admin/styles/adminShared.module.css';
import type { ReportDetail } from '@admin/types/reports';
import { formatOperatorDateTime } from '@admin/utils/formatOperatorDateTime';
import styles from './AdminReportPage.module.css';

function LampLink({ report: { lightPointId, inventoryNumber, otherOpenForLamp } }: { report: ReportDetail }) {
  if (lightPointId === null) return <>{inventoryNumber} (lampa už v zozname nie je)</>;
  return (
    <>
      <Link to={adminPath('street-lights', lightPointId)}>{inventoryNumber}</Link>
      {otherOpenForLamp > 0 && (
        <>
          {' · '}
          <Link to={adminPath(`reports?lamp=${lightPointId}`)}>ďalšie nevybavené hlásenia: {otherOpenForLamp}</Link>
        </>
      )}
    </>
  );
}

export function ReportFacts({ report }: { report: ReportDetail }) {
  const theme = useOutletContext<AdminTheme>();
  const area = useArea();
  const { kind, category, status, latitude, longitude, description, submittedAt, closedAt } = report;
  const place = `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`;
  return (
    <section className={shared.card}>
      <h2 className={styles.title}>Opis od obyvateľa</h2>
      <p className={styles.text}>{description ?? '—'}</p>
      <div className={styles.map} aria-hidden="true">
        {area && (
          <PlacePreview
            area={area}
            theme={theme}
            point={{ id: 0, latitude, longitude, look: status, icon: categoryOf(kind, category).icon, label: place }}
          />
        )}
      </div>
      <dl className={shared.detailGrid}>
        {kind === 'lamp' && (
          <>
            <dt>Lampa</dt>
            <dd>
              <LampLink report={report} />
            </dd>
          </>
        )}
        <dt>Miesto</dt>
        <dd>
          {place} ·{' '}
          <a
            href={`https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=18/${latitude}/${longitude}`}
            target="_blank"
            rel="noreferrer"
          >
            Otvoriť vo veľkej mape
          </a>
        </dd>
        <dt>Prijaté</dt>
        <dd>{formatOperatorDateTime(submittedAt)}</dd>
        {closedAt && (
          <>
            <dt>Uzavreté</dt>
            <dd>{formatOperatorDateTime(closedAt)}</dd>
          </>
        )}
      </dl>
    </section>
  );
}
