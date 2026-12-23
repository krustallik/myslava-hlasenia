import { useEffect, useId, useRef } from 'react';
import ui from '@/components/ui.module.css';
import { usePreferences } from '@/i18n/Preferences';
import styles from './LocationButton.module.css';

/** Explains what the position is good for. Only a yes makes the browser ask its own question. */
export function LocationDialog({ onAnswer }: { onAnswer: (allowed: boolean) => void }) {
  const text = usePreferences().messages.map.locationQuestion;
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => dialog.current?.showModal(), []);
  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onAnswer(false);
      }}
    >
      <h2 id={titleId}>{text.title}</h2>
      <p>{text.reason}</p>
      <p className={ui.muted}>{text.promise}</p>
      <div className={ui.actions}>
        <button type="button" className={ui.primary} onClick={() => onAnswer(true)}>
          {text.yes}
        </button>
        <button type="button" className={ui.secondary} onClick={() => onAnswer(false)}>
          {text.no}
        </button>
      </div>
    </dialog>
  );
}
