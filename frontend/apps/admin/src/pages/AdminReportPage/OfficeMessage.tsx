import { useId, useState, type FormEvent } from 'react';
import shared from '@admin/styles/adminShared.module.css';
import { MAX_NOTE } from './CloseReport';
import styles from './ReportSteps.module.css';
import { useReportChange, type ReportProps } from './useReportChange';

/** The words of the office for the resident. They can be written also between the steps. */
export function OfficeMessage(props: ReportProps) {
  const { kind, publicNote, closedAt, mail } = props.report;
  const { save, saving, failure } = useReportChange(props);
  const [draft, setDraft] = useState<string | null>(null);
  const heading = useId();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (await save({ publicNote: draft?.trim() })) setDraft(null);
  };

  return (
    <div className={styles.message}>
      <h3 id={heading}>Správa pre obyvateľa</h3>
      {draft === null ? (
        <>
          {publicNote && <p className={styles.words}>{publicNote}</p>}
          <button type="button" className={shared.linkButton} onClick={() => setDraft(publicNote ?? '')}>
            {publicNote ? 'Zmeniť správu' : 'Napísať správu'}
          </button>
        </>
      ) : (
        <form className={shared.field} onSubmit={(event) => void submit(event)}>
          <textarea
            rows={3}
            maxLength={MAX_NOTE}
            aria-labelledby={heading}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <p className={shared.muted}>
            {kind === 'lamp'
              ? 'Uvidí ju na stránke svojho hlásenia.'
              : 'Uvidí ju na stránke svojho hlásenia a na mape si ju prečíta každý. Nepíšte do nej mená ani kontakty.'}
            {mail === 'ready' && (closedAt ? ' Ďalší e-mail neodíde.' : ' E-mail odíde až po uzavretí hlásenia.')}
          </p>
          {failure}
          <div className={shared.actions}>
            <button type="submit" className={shared.button} disabled={saving || draft.trim() === (publicNote ?? '')}>
              {saving ? 'Ukladám…' : 'Uložiť správu'}
            </button>
            <button type="button" className={shared.buttonSecondary} disabled={saving} onClick={() => setDraft(null)}>
              Späť
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
