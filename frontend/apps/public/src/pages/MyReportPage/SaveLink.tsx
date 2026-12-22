import { useState } from 'react';
import ui from '@/components/ui.module.css';
import { usePreferences } from '@/i18n/Preferences';

export function SaveLink() {
  const { messages } = usePreferences();
  const text = messages.mine;
  const [result, setResult] = useState('');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setResult(text.copied);
    } catch {
      setResult(text.copyFailed);
    }
  };
  // Closing the menu of the phone without choosing anything is not a failure.
  const share = () => void navigator.share({ title: document.title, url: window.location.href }).catch(() => undefined);
  return (
    <section className={ui.card}>
      <h2>{text.linkTitle}</h2>
      <p>{text.linkHint}</p>
      <div className={ui.actions}>
        <button type="button" className={ui.primary} onClick={() => void copy()}>
          {text.copy}
        </button>
        {'share' in navigator && (
          <button type="button" className={ui.secondary} onClick={share}>
            {text.share}
          </button>
        )}
      </div>
      <p className={ui.muted} role="status">
        {result}
      </p>
    </section>
  );
}
