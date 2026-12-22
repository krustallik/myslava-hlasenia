import { useEffect, useRef, type ReactNode } from 'react';
import { usePreferences } from '@/i18n/Preferences';
import styles from './MapPage.module.css';

/** What is known about the point somebody chose. It takes the focus, so a screen reader starts reading here. */
export function CardFrame({
  title,
  onClose,
  children,
}: {
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
}) {
  const { messages } = usePreferences();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <section className={styles.card} onKeyDown={(event) => event.key === 'Escape' && onClose()}>
      <div className={styles.cardHead}>
        <h2 ref={heading} tabIndex={-1}>
          {title}
        </h2>
        <button
          type="button"
          className={styles.close}
          aria-label={messages.close}
          title={messages.close}
          onClick={onClose}
        >
          <span aria-hidden="true">×</span>
        </button>
      </div>
      {children}
    </section>
  );
}
