import { useState, type FormEvent } from 'react';
import { RequestError } from '@admin/components/RequestError/RequestError';
import { useAdminRequest } from '@admin/hooks/useAdminRequest';
import { adminApi } from '@admin/services/adminApi';
import shared from '@admin/styles/adminShared.module.css';
import type { RetentionSetting } from '@admin/types/reports';
import { errorMessage } from '@admin/utils/errorMessage';
import styles from './RetentionCard.module.css';

function RetentionForm({ loaded }: { loaded: RetentionSetting }) {
  const [setting, setSetting] = useState(loaded);
  const [text, setText] = useState(String(loaded.days));
  const [message, setMessage] = useState<{ text: string; failed: boolean } | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const days = Number(text);
    if (!Number.isInteger(days) || days < setting.min || days > setting.max) {
      setMessage({ text: `Zadajte celé číslo od ${setting.min} do ${setting.max}.`, failed: true });
      return;
    }
    const sure =
      days >= setting.days ||
      window.confirm(
        `Osobné údaje hlásení uzavretých pred viac ako ${days} dňami sa do niekoľkých minút natrvalo vymažú. Pokračovať?`,
      );
    if (!sure) return;
    setSaving(true);
    setMessage(null);
    try {
      setSetting(await adminApi.setRetention(days));
      setMessage({ text: 'Uložené.', failed: false });
    } catch (error) {
      setMessage({ text: errorMessage(error, 'Zmenu sa nepodarilo uložiť'), failed: true });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className={styles.form} noValidate onSubmit={(event) => void save(event)}>
      <label htmlFor="retention-days">Vymazať po uzavretí hlásenia (dni)</label>
      <div className={styles.row}>
        <input
          id="retention-days"
          type="number"
          min={setting.min}
          max={setting.max}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <button type="submit" className={shared.buttonSecondary} disabled={saving || text === String(setting.days)}>
          {saving ? 'Ukladám…' : 'Uložiť'}
        </button>
      </div>
      {message && (
        <p className={message.failed ? shared.error : shared.success} role={message.failed ? 'alert' : 'status'}>
          {message.text}
        </p>
      )}
      <p className={shared.muted}>
        Automaticky zmizne kontakt, interná poznámka a nezverejnený opis aj fotografie. Najneskôr sa to stane{' '}
        {setting.limitDays} dní po prijatí, aj keď hlásenie nikto neuzavrel. Dobu vidia aj obyvatelia v texte o osobných
        údajoch.
      </p>
    </form>
  );
}

/** How long personal data is kept. */
export function RetentionCard() {
  const { data, error, reload } = useAdminRequest(adminApi.getRetention, {
    failure: 'Nastavenie sa nepodarilo načítať',
  });
  return (
    <section className={shared.card} aria-labelledby="retention-heading">
      <h2 id="retention-heading" className={styles.title}>
        Osobné údaje
      </h2>
      {data ? (
        <RetentionForm loaded={data} />
      ) : error ? (
        <RequestError message={error} onRetry={reload} />
      ) : (
        <p role="status">Načítavam…</p>
      )}
    </section>
  );
}
