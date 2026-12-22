import { STATUS_NAMES } from '@shared/reportNames';
import shared from '@admin/styles/adminShared.module.css';
import type { ReportEvent } from '@admin/types/reports';
import { formatOperatorDateTime } from '@admin/utils/formatOperatorDateTime';
import styles from './AdminReportPage.module.css';

const ACTIONS: Record<string, string> = {
  submitted: 'Hlásenie prijaté',
  status_changed: 'Stav',
  category_changed: 'Zmenené, čo sa stalo',
  public_note_changed: 'Zmenené vyjadrenie úradu',
  description_published: 'Opis zverejnený',
  description_hidden: 'Opis skrytý',
  photo_published: 'Fotografia zverejnená',
  photo_hidden: 'Fotografia skrytá',
  personal_data_removed: 'Osobné údaje vymazané',
};

export function ReportHistory({ events }: { events: readonly ReportEvent[] }) {
  return (
    <section className={shared.card}>
      <h2 className={styles.title}>Priebeh</h2>
      <ol className={styles.history}>
        {events.map(({ id, at, action, status, admin }) => (
          <li key={id}>
            <span className={shared.muted}>{formatOperatorDateTime(at)}</span>
            <span>
              {ACTIONS[action] ?? action}
              {action === 'status_changed' && status && `: ${STATUS_NAMES[status].sk}`}
              {admin && ` · ${admin}`}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
