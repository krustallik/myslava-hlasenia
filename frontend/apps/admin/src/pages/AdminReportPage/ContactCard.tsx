import { EmailLink, PhoneLink } from '@admin/components/ContactLinks/ContactLinks';
import shared from '@admin/styles/adminShared.module.css';
import type { ReportDetail } from '@admin/types/reports';
import { formatOperatorDateTime } from '@admin/utils/formatOperatorDateTime';
import styles from './AdminReportPage.module.css';

const REMOVED_BY = {
  retention: 'automaticky po uplynutí doby uchovávania',
  resident: 'na žiadosť odosielateľa cez jeho odkaz',
  admin: 'administrátorom',
} as const;

/** Who sent the report. */
export function ContactCard({ report }: { report: ReportDetail }) {
  const { contactName, contactPhone, contactEmail, personalDataRemovedAt, personalDataRemovedBy } = report;
  return (
    <section className={shared.card}>
      <h2 className={styles.title}>Odosielateľ</h2>
      {personalDataRemovedAt ? (
        <p>
          Osobné údaje boli vymazané {formatOperatorDateTime(personalDataRemovedAt)}
          {personalDataRemovedBy && ` ${REMOVED_BY[personalDataRemovedBy]}`}.
        </p>
      ) : (
        <dl className={shared.detailGrid}>
          {contactName && (
            <>
              <dt>Meno</dt>
              <dd>{contactName}</dd>
            </>
          )}
          <dt>Telefón</dt>
          <dd>{contactPhone ? <PhoneLink phone={contactPhone} /> : '—'}</dd>
          <dt>E-mail</dt>
          <dd>
            {contactEmail ? <EmailLink email={contactEmail} subject={`Hlásenie č. ${report.id} – Myslava`} /> : '—'}
          </dd>
        </dl>
      )}
    </section>
  );
}
