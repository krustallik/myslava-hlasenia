import { useState } from 'react';
import { adminApi } from '@admin/services/adminApi';
import shared from '@admin/styles/adminShared.module.css';
import type { ReportDetail } from '@admin/types/reports';
import { errorMessage } from '@admin/utils/errorMessage';
import { formatOperatorDateTime } from '@admin/utils/formatOperatorDateTime';
import styles from './AdminReportPage.module.css';

const REMOVED_BY = {
  retention: 'automaticky po uplynutí doby uchovávania',
  resident: 'na žiadosť odosielateľa cez jeho odkaz',
  admin: 'administrátorom',
} as const;

/** Who sent the report, and what the law lets the person ask for: a copy of the data and its removal. */
export function ContactCard({
  report,
  onRemoved,
}: {
  report: ReportDetail;
  onRemoved: (report: ReportDetail) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (action: () => Promise<void>, failure: string) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (cause) {
      setError(errorMessage(cause, failure));
    } finally {
      setBusy(false);
    }
  };
  const remove = () => {
    const sure = window.confirm(
      'Vymazať kontakt, opis, internú poznámku a všetky fotografie tohto hlásenia? Nedá sa to vrátiť.',
    );
    if (sure) {
      void run(async () => onRemoved(await adminApi.removePersonalData(report.id)), 'Údaje sa nepodarilo vymazať');
    }
  };
  const { contactName, contactPhone, contactEmail, personalDataRemovedAt, personalDataRemovedBy } = report;
  if (personalDataRemovedAt) {
    return (
      <section className={shared.card}>
        <h2 className={styles.title}>Odosielateľ</h2>
        <p>
          Osobné údaje boli vymazané {formatOperatorDateTime(personalDataRemovedAt)}
          {personalDataRemovedBy && ` ${REMOVED_BY[personalDataRemovedBy]}`}.
        </p>
      </section>
    );
  }
  return (
    <section className={shared.card}>
      <h2 className={styles.title}>Odosielateľ</h2>
      <dl className={shared.detailGrid}>
        {contactName && (
          <>
            <dt>Meno</dt>
            <dd>{contactName}</dd>
          </>
        )}
        <dt>Telefón</dt>
        <dd>{contactPhone ? <a href={`tel:${contactPhone}`}>{contactPhone}</a> : '—'}</dd>
        <dt>E-mail</dt>
        <dd>
          {contactEmail ? (
            <a href={`mailto:${contactEmail}?subject=${encodeURIComponent(`Hlásenie č. ${report.id} – Myslava`)}`}>
              {contactEmail}
            </a>
          ) : (
            '—'
          )}
        </dd>
        <dt>Súhlas so spracovaním</dt>
        <dd>
          {formatOperatorDateTime(report.consentAt)}, znenie z {report.consentVersion}
        </dd>
      </dl>
      <h3 className={styles.subtitle}>Ak o to odosielateľ požiada</h3>
      <div className={shared.actions}>
        <button
          type="button"
          className={shared.buttonSecondary}
          disabled={busy}
          onClick={() => void run(() => adminApi.exportPersonalData(report.id), 'Export zlyhal')}
        >
          Stiahnuť jeho údaje
        </button>
        <button type="button" className={shared.buttonDanger} disabled={busy} onClick={remove}>
          Vymazať osobné údaje
        </button>
      </div>
      {error && (
        <p className={shared.error} role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
