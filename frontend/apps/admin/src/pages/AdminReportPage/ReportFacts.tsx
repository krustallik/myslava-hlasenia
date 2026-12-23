import { Link, useOutletContext } from 'react-router-dom';
import { PlacePreview } from '@shared/map/PlacePreview';
import { adminPath } from '@admin/config/adminRoutes';
import type { AdminTheme } from '@admin/hooks/useAdminTheme';
import { useArea } from '@admin/hooks/useArea';
import shared from '@admin/styles/adminShared.module.css';
import type { ReportDetail } from '@admin/types/reports';
import { formatOperatorDateTime } from '@admin/utils/formatOperatorDateTime';
import styles from './AdminReportPage.module.css';
import { useReportChange, type ReportProps } from './useReportChange';

function LampLink({ report: { lightPointId, inventoryNumber, otherOpenForLamp } }: { report: ReportDetail }) {
  if (lightPointId === null) return <>{inventoryNumber} (lampa už v zozname nie je)</>;
  return (
    <>
      <Link to={adminPath('street-lights', lightPointId)}>{inventoryNumber}</Link>
      {otherOpenForLamp > 0 && (
        <>
          {' · '}
          <Link to={adminPath(`reports?lamp=${lightPointId}&view=list`)}>
            ďalšie nevybavené hlásenia: {otherOpenForLamp}
          </Link>
        </>
      )}
    </>
  );
}

/** Nobody sees the words of the resident on the map until the office has read them. */
function PublishDescription(props: ReportProps) {
  const { descriptionPublic } = props.report;
  const { save, saving, failure } = useReportChange(props);
  return (
    <>
      <label className={`${shared.checkboxRow} ${styles.publish}`}>
        <input
          type="checkbox"
          checked={saving ? !descriptionPublic : descriptionPublic}
          disabled={saving}
          onChange={(event) => void save({ descriptionPublic: event.target.checked })}
        />
        <span>Ukázať opis na mape (najprv skontrolujte, či v ňom nie sú mená alebo iné osobné údaje)</span>
      </label>
      {failure}
    </>
  );
}

export function ReportFacts(props: ReportProps) {
  const { report } = props;
  const theme = useOutletContext<AdminTheme>();
  const area = useArea();
  const { kind, latitude, longitude, description, submittedAt, closedAt } = report;
  const place = `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`;
  return (
    <section className={shared.card}>
      <h2 className={styles.title}>Opis od obyvateľa</h2>
      <p className={styles.text}>{description ?? '—'}</p>
      {kind === 'disorder' && description && <PublishDescription {...props} />}
      <div className={styles.map}>
        {area && <PlacePreview area={area} theme={theme} place={{ latitude, longitude }} />}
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
