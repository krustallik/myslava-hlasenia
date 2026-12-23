import { STATUS_NAMES } from '@shared/reportNames';
import shared from '@admin/styles/adminShared.module.css';
import type { ReportDetail, ReportEvent } from '@admin/types/reports';
import { formatOperatorDateTime } from '@admin/utils/formatOperatorDateTime';
import styles from './AdminReportPage.module.css';
import { letterLine } from './letters';

const ACTIONS: Record<string, string> = {
  submitted: 'Hlásenie prijaté',
  status_changed: 'Stav',
  // Until December 2026 the office could do this.
  category_changed: 'Zmenené, čo sa stalo',
  public_note_changed: 'Zmenená správa pre obyvateľa',
  description_published: 'Opis zverejnený',
  description_hidden: 'Opis skrytý',
  photo_published: 'Fotografia zverejnená',
  photo_hidden: 'Fotografia skrytá',
  personal_data_removed: 'Osobné údaje vymazané',
};

function eventLine({ action, status, admin }: ReportEvent): string {
  const what = ACTIONS[action] ?? action;
  const detail = action === 'status_changed' && status ? `: ${STATUS_NAMES[status].sk}` : '';
  return `${what}${detail}${admin ? ` · ${admin}` : ''}`;
}

/** What the office did and which letters left, in the order of time. */
export function ReportHistory({ report: { events, emails } }: { report: ReportDetail }) {
  const lines = [
    ...events.map((event) => ({ key: `event-${event.id}`, at: event.at, text: eventLine(event) })),
    ...emails.map((email) => ({ key: `email-${email.id}`, at: email.at, text: letterLine(email) })),
  ].sort((one, other) => Date.parse(one.at) - Date.parse(other.at));
  return (
    <section className={shared.card}>
      <h2 className={styles.title}>Priebeh</h2>
      <ol className={styles.history}>
        {lines.map(({ key, at, text }) => (
          <li key={key}>
            <span className={shared.muted}>{formatOperatorDateTime(at)}</span>
            <span>{text}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
