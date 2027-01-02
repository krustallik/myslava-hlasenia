import { useId, useState, type ReactNode } from 'react';
import shared from '@admin/styles/adminShared.module.css';
import styles from './Card.module.css';

interface Props {
  title: string;
  /** Short pill beside the title, e.g. how many items are active. */
  badge?: string;
  /** Optional explanation hidden behind a "?" toggle button until the admin asks for it. */
  help?: ReactNode;
  /** Takes the whole row where cards stand beside each other. */
  wide?: boolean;
  children: ReactNode;
}

/** One thing of a page with its name: a setting, a chart, a table. */
export function Card({ title, badge, help, wide, children }: Props) {
  const id = useId();
  const helpId = useId();
  const [helpOpen, setHelpOpen] = useState(false);

  return (
    <section className={`${shared.card} ${styles.card} ${wide ? styles.wide : ''}`} aria-labelledby={id}>
      <div className={styles.header}>
        <div className={styles.titleRow}>
          <h3 id={id}>{title}</h3>
          {badge && <span className={styles.badge}>{badge}</span>}
        </div>
        {help && (
          <button
            type="button"
            className={styles.helpButton}
            aria-expanded={helpOpen}
            aria-controls={helpId}
            aria-label={`Nápoveda: ${title}`}
            title={helpOpen ? 'Skryť vysvetlenie' : 'Zobraziť vysvetlenie'}
            onClick={() => setHelpOpen((open) => !open)}
          >
            ?
          </button>
        )}
      </div>
      {help && helpOpen && (
        <div id={helpId} className={styles.helpPanel}>
          {help}
        </div>
      )}
      {children}
    </section>
  );
}
