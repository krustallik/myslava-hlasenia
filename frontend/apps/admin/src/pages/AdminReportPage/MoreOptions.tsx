import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { lastReports } from '@admin/pages/AdminReportsPage/lastReports';
import { adminApi } from '@admin/services/adminApi';
import shared from '@admin/styles/adminShared.module.css';
import type { ReportDetail } from '@admin/types/reports';
import { errorMessage } from '@admin/utils/errorMessage';
import { formatOperatorDateTime } from '@admin/utils/formatOperatorDateTime';
import styles from './AdminReportPage.module.css';
import { MAX_NOTE } from './CloseReport';
import { useReportChange, type ReportProps } from './useReportChange';

function InternalNote(props: ReportProps) {
  const saved = props.report.internalNote ?? '';
  const { save, saving, failure } = useReportChange(props);
  const [draft, setDraft] = useState<string | null>(null);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (await save({ internalNote: draft?.trim() })) setDraft(null);
  };
  return (
    <form className={shared.field} onSubmit={(event) => void submit(event)}>
      <label className={shared.field}>
        <span>Interná poznámka – vidia ju iba administrátori</span>
        <textarea
          rows={3}
          maxLength={MAX_NOTE}
          value={draft ?? saved}
          onChange={(event) => setDraft(event.target.value)}
        />
      </label>
      {failure}
      <div>
        <button
          type="submit"
          className={shared.buttonSecondary}
          disabled={saving || draft === null || draft.trim() === saved}
        >
          {saving ? 'Ukladám…' : 'Uložiť poznámku'}
        </button>
      </div>
    </form>
  );
}

/** What the law lets a person ask for: a copy of the data and its removal. */
function PersonalData({ report, onSaved }: Pick<ReportProps, 'report' | 'onSaved'>) {
  const { busy, error, run } = useAction();
  const remove = () => {
    const sure = window.confirm(
      'Vymazať kontakt, opis, internú poznámku a všetky fotografie tohto hlásenia? Nedá sa to vrátiť.',
    );
    if (sure) {
      void run(async () => onSaved(await adminApi.removePersonalData(report.id)), 'Údaje sa nepodarilo vymazať');
    }
  };
  return (
    <div>
      <h3 className={styles.subtitle}>Ak odosielateľ požiada o svoje údaje</h3>
      <p className={shared.muted}>
        Súhlasil s ich spracovaním {formatOperatorDateTime(report.consentAt)}, znenie z {report.consentVersion}.
      </p>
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
      {error}
    </div>
  );
}

function DeleteReport({ report: { id } }: { report: ReportDetail }) {
  const navigate = useNavigate();
  const { busy, error, run } = useAction();
  const remove = () => {
    if (!window.confirm(`Naozaj zmazať celé hlásenie č. ${id} aj s fotografiami? Nedá sa to vrátiť.`)) return;
    void run(async () => {
      await adminApi.deleteReport(id);
      void navigate(lastReports());
    }, 'Zmazanie zlyhalo');
  };
  return (
    <div>
      <h3 className={styles.subtitle}>Omyl alebo spam</h3>
      <p className={shared.muted}>Vybavené hlásenia nechajte, zmiznú z nich iba osobné údaje.</p>
      <button type="button" className={shared.buttonDanger} disabled={busy} onClick={remove}>
        {busy ? 'Mažem…' : 'Zmazať hlásenie'}
      </button>
      {error}
    </div>
  );
}

/** One request behind a button, with the reason when it fails. */
function useAction() {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const run = async (action: () => Promise<void>, text: string) => {
    setBusy(true);
    setFailure(null);
    try {
      await action();
    } catch (cause) {
      setFailure(errorMessage(cause, text));
    } finally {
      setBusy(false);
    }
  };
  const error = failure && (
    <p className={shared.error} role="alert">
      {failure}
    </p>
  );
  return { busy, error, run };
}

/** What is rarely needed, out of the way of the steps. A note a colleague has left is seen at once. */
export function MoreOptions(props: ReportProps) {
  const { report } = props;
  const [open] = useState(Boolean(report.internalNote));
  return (
    <details className={`${shared.card} ${styles.more}`} open={open}>
      <summary>Ďalšie možnosti</summary>
      <div className={styles.options}>
        {!report.personalDataRemovedAt && (
          <>
            <InternalNote {...props} />
            <PersonalData {...props} />
          </>
        )}
        <DeleteReport report={report} />
      </div>
    </details>
  );
}
