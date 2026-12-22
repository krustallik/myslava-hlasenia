import { useState, type FormEvent } from 'react';
import { REPORT_CATEGORIES, STATUS_NAMES, type ReportStatus } from '@shared/reportNames';
import { adminApi } from '@admin/services/adminApi';
import { AdminApiError } from '@admin/services/adminHttp';
import shared from '@admin/styles/adminShared.module.css';
import type { ReportDetail } from '@admin/types/reports';
import { errorMessage } from '@admin/utils/errorMessage';
import styles from './AdminReportPage.module.css';

const MAX_NOTE = 2000;

interface Props {
  report: ReportDetail;
  onSaved: (report: ReportDetail) => void;
  onReload: () => void;
}

export function ReportEditor({ report, onSaved, onReload }: Props) {
  const saved = {
    status: report.status,
    category: report.category,
    publicNote: report.publicNote ?? '',
    internalNote: report.internalNote ?? '',
    descriptionPublic: report.descriptionPublic,
  };
  const [values, setValues] = useState(saved);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<{ text: string; outdated: boolean } | null>(null);
  const changed = JSON.stringify(values) !== JSON.stringify(saved);
  const change = (next: Partial<typeof saved>) => setValues((current) => ({ ...current, ...next }));

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setFailure(null);
    try {
      onSaved(await adminApi.changeReport(report.id, { ...values, version: report.version }));
    } catch (error) {
      setFailure({
        text: errorMessage(error, 'Zmeny sa nepodarilo uložiť'),
        outdated: error instanceof AdminApiError && error.code === 'REPORT_CHANGED',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className={`${shared.card} ${styles.editor}`} onSubmit={(event) => void save(event)}>
      <h2 className={styles.title}>Vybavenie</h2>
      <fieldset className={styles.statuses}>
        <legend>Stav</legend>
        {(Object.keys(STATUS_NAMES) as ReportStatus[]).map((status) => (
          <label key={status} data-status={status}>
            <input
              type="radio"
              name="status"
              value={status}
              checked={values.status === status}
              onChange={() => change({ status })}
            />
            <span>{STATUS_NAMES[status].sk}</span>
          </label>
        ))}
      </fieldset>
      <label className={shared.selectField}>
        <span>Čo sa stalo</span>
        <select value={values.category} onChange={(event) => change({ category: event.target.value })}>
          {Object.entries(REPORT_CATEGORIES[report.kind]).map(([code, { sk }]) => (
            <option key={code} value={code}>
              {sk}
            </option>
          ))}
        </select>
      </label>
      <label className={shared.field}>
        <span>Vyjadrenie úradu – uvidí ho {report.kind === 'lamp' ? 'odosielateľ' : 'každý na mape'}</span>
        <textarea
          rows={3}
          maxLength={MAX_NOTE}
          value={values.publicNote}
          onChange={(event) => change({ publicNote: event.target.value })}
        />
      </label>
      {!report.personalDataRemovedAt && (
        <label className={shared.field}>
          <span>Interná poznámka – iba pre administrátorov</span>
          <textarea
            rows={3}
            maxLength={MAX_NOTE}
            value={values.internalNote}
            onChange={(event) => change({ internalNote: event.target.value })}
          />
        </label>
      )}
      {report.kind === 'disorder' && report.description && (
        <label className={shared.checkboxRow}>
          <input
            type="checkbox"
            checked={values.descriptionPublic}
            onChange={(event) => change({ descriptionPublic: event.target.checked })}
          />
          <span>Zverejniť opis na mape (najprv skontrolujte, či v ňom nie sú mená alebo iné osobné údaje)</span>
        </label>
      )}
      {failure && (
        <p className={shared.error} role="alert">
          {failure.text}{' '}
          {failure.outdated && (
            <button type="button" className={shared.linkButton} onClick={onReload}>
              Načítať aktuálny stav
            </button>
          )}
        </p>
      )}
      <button type="submit" className={shared.button} disabled={!changed || saving}>
        {saving ? 'Ukladám…' : 'Uložiť zmeny'}
      </button>
    </form>
  );
}
