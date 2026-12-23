import { useState } from 'react';
import { STATUS_NAMES, type ReportStatus } from '@shared/reportNames';
import shared from '@admin/styles/adminShared.module.css';
import type { ReportDetail } from '@admin/types/reports';
import { formatOperatorDateTime } from '@admin/utils/formatOperatorDateTime';
import { CloseReport } from './CloseReport';
import type { Closing } from './closingEffects';
import { closingLetter } from './letters';
import { OfficeMessage } from './OfficeMessage';
import styles from './ReportSteps.module.css';
import { useReportChange, type ReportProps } from './useReportChange';

const WHAT_NOW: Record<ReportStatus, { title: string; text: string }> = {
  new: {
    title: 'Hlásenie čaká na vás',
    text: 'Pozrite si, čo sa stalo a kde. Keď sa do toho pustíte, stlačte „Začať riešiť“.',
  },
  in_progress: {
    title: 'Pracuje sa na tom',
    text: 'Keď bude všetko hotové, stlačte „Označiť ako vyriešené“. Dovtedy netreba robiť nič.',
  },
  resolved: { title: 'Hotovo', text: 'Hlásenie je vyriešené, nič ďalšie netreba robiť.' },
  rejected: { title: 'Hlásenie je zamietnuté', text: 'Nič ďalšie netreba robiť.' },
};

function Progress({ status }: { status: ReportStatus }) {
  const steps: ReportStatus[] = ['new', 'in_progress', status === 'rejected' ? 'rejected' : 'resolved'];
  const current = steps.indexOf(status);
  return (
    <ol className={styles.progress} aria-label="Stav hlásenia">
      {steps.map((step, index) => (
        <li
          key={step}
          data-status={step}
          data-done={index < current}
          aria-current={index === current ? 'step' : undefined}
        >
          {STATUS_NAMES[step].sk}
        </li>
      ))}
    </ol>
  );
}

/** When it was closed and whether the resident knows. */
function Closed({ report: { status, closedAt, emails } }: { report: ReportDetail }) {
  const letter = emails.filter(({ kind }) => kind === status).pop();
  return (
    <p className={letter?.state === 'failed' ? shared.error : shared.muted}>
      {closedAt && <>Uzavreté {formatOperatorDateTime(closedAt)}. </>}
      <span>{closingLetter(letter)}</span>
    </p>
  );
}

/** Leads the administrator from one step to the next: where the report is, what to do now and what it causes. */
export function ReportSteps(props: ReportProps) {
  const { report, onSaved } = props;
  const { save, saving, failure } = useReportChange(props);
  const [closing, setClosing] = useState<Closing | null>(null);
  const { status } = report;
  const { title, text } = WHAT_NOW[status];
  const open = status === 'new' || status === 'in_progress';
  const start = () => void save({ status: 'in_progress' });

  return (
    <section className={`${shared.card} ${styles.steps}`} aria-label="Vybavenie hlásenia">
      <Progress status={status} />
      {closing ? (
        <CloseReport
          {...props}
          closing={closing}
          onCancel={() => setClosing(null)}
          onSaved={(saved) => {
            setClosing(null);
            onSaved(saved);
          }}
        />
      ) : (
        <>
          <div>
            <h2 className={styles.title}>{title}</h2>
            <p>{text}</p>
            {!open && <Closed report={report} />}
          </div>
          {status === 'new' && (
            <div className={styles.main}>
              <button type="button" className={shared.button} disabled={saving} onClick={start}>
                {saving ? 'Ukladám…' : 'Začať riešiť'}
              </button>
              <p className={shared.muted}>
                Obyvateľ na stránke svojho hlásenia uvidí, že sa to rieši. E-mail mu kvôli tomu neodíde.
              </p>
            </div>
          )}
          {open ? (
            <div className={shared.actions}>
              <button
                type="button"
                className={status === 'new' ? shared.buttonSecondary : shared.button}
                disabled={saving}
                onClick={() => setClosing('resolved')}
              >
                Označiť ako vyriešené
              </button>
              <button
                type="button"
                className={shared.buttonSecondary}
                disabled={saving}
                onClick={() => setClosing('rejected')}
              >
                Zamietnuť hlásenie
              </button>
            </div>
          ) : (
            <div className={shared.actions}>
              <button type="button" className={shared.buttonSecondary} disabled={saving} onClick={start}>
                Otvoriť znova
              </button>
            </div>
          )}
          {failure}
          <OfficeMessage {...props} />
        </>
      )}
    </section>
  );
}
