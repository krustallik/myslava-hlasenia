import { useId, type ReactNode } from 'react';
import shared from '@admin/styles/adminShared.module.css';
import styles from './Card.module.css';

interface Props {
  title: string;
  /** Takes the whole row where cards stand beside each other. */
  wide?: boolean;
  children: ReactNode;
}

/** One thing of a page with its name: a setting, a chart, a table. */
export function Card({ title, wide, children }: Props) {
  const id = useId();
  return (
    <section className={`${shared.card} ${styles.card} ${wide ? styles.wide : ''}`} aria-labelledby={id}>
      <h3 id={id}>{title}</h3>
      {children}
    </section>
  );
}
