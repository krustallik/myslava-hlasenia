import { useState } from 'react';
import { adminApi } from '@admin/services/adminApi';
import { AdminApiError } from '@admin/services/adminHttp';
import shared from '@admin/styles/adminShared.module.css';
import type { ReportChange, ReportDetail } from '@admin/types/reports';
import { errorMessage } from '@admin/utils/errorMessage';

/** What every part of the page that changes the report gets. */
export interface ReportProps {
  report: ReportDetail;
  onSaved: (report: ReportDetail) => void;
  onReload: () => void;
}

/** Stores a change of the report. When that fails, `failure` is the text to show and `save` answers false. */
export function useReportChange({ report, onSaved, onReload }: ReportProps) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<{ text: string; outdated: boolean } | null>(null);

  const save = async (change: ReportChange): Promise<boolean> => {
    setSaving(true);
    setError(null);
    try {
      onSaved(await adminApi.changeReport(report.id, { version: report.version, ...change }));
      return true;
    } catch (cause) {
      setError({
        text: errorMessage(cause, 'Zmenu sa nepodarilo uložiť'),
        outdated: cause instanceof AdminApiError && cause.code === 'REPORT_CHANGED',
      });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const failure = error && (
    <p className={shared.error} role="alert">
      {error.text}{' '}
      {error.outdated && (
        <button type="button" className={shared.linkButton} onClick={onReload}>
          Načítať aktuálny stav
        </button>
      )}
    </p>
  );
  return { save, saving, failure };
}
