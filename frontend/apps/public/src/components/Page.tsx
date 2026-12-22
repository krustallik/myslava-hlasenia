import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { usePreferences } from '@/i18n/Preferences';
import { SiteHeader } from './SiteHeader';
import styles from './Page.module.css';

/** Every page except the map: the header, a way back and one column of content. */
export function Page({ title, back = '/map', children }: { title: string; back?: string; children?: ReactNode }) {
  const { messages } = usePreferences();
  return (
    <div className={styles.page}>
      <SiteHeader />
      <main className={styles.main}>
        <Link className={styles.back} to={back}>
          <span aria-hidden="true">←</span> {messages.backToMap}
        </Link>
        <h1 className={styles.title}>{title}</h1>
        {children}
      </main>
    </div>
  );
}
