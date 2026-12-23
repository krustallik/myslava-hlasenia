import { useId, type ReactNode } from 'react';
import shared from '@admin/styles/adminShared.module.css';
import styles from './AdminSettingsPage.module.css';

/** One setting with its name. */
export function SettingsCard({ title, wide, children }: { title: string; wide?: boolean; children: ReactNode }) {
  const id = useId();
  return (
    <section className={`${shared.card} ${styles.card} ${wide ? styles.wide : ''}`} aria-labelledby={id}>
      <h3 id={id}>{title}</h3>
      {children}
    </section>
  );
}
