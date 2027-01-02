import { useState, type FormEvent } from 'react';
import { Card } from '@admin/components/Card/Card';
import { SaveOutcome } from '@admin/components/SaveOutcome/SaveOutcome';
import type { Outcome } from '@admin/hooks/useInstantSave';
import { adminApi } from '@admin/services/adminApi';
import shared from '@admin/styles/adminShared.module.css';
import type { RetentionSetting } from '@admin/types/settings';
import { errorMessage } from '@admin/utils/errorMessage';
import styles from './AdminSettingsPage.module.css';

const TIMES: Readonly<Record<number, string>> = {
  30: '1 mesiac',
  90: '3 mesiace',
  180: '6 mesiacov',
  365: '1 rok',
  730: '2 roky',
};
const RECOMMENDED = 365;
const nameOf = (days: number) => TIMES[days] ?? `${days} dní`;

/** How long personal data is kept, with GDPR details tucked behind the help button. */
export function RetentionCard({ loaded }: { loaded: RetentionSetting }) {
  const [setting, setSetting] = useState(loaded);
  const [days, setDays] = useState(loaded.days);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [saving, setSaving] = useState(false);
  const choices = [...new Set([...Object.keys(TIMES).map(Number), loaded.days])]
    .filter((choice) => choice >= setting.min && choice <= setting.max)
    .sort((a, b) => a - b);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const sure =
      days >= setting.days ||
      window.confirm(
        `Osobné údaje hlásení uzavretých pred viac ako ${days} dňami sa do niekoľkých minút natrvalo vymažú. Pokračovať?`,
      );
    if (!sure) return;
    setSaving(true);
    setOutcome(null);
    try {
      setSetting(await adminApi.setRetention(days));
      setOutcome({ text: 'Uložené.', failed: false });
    } catch (error) {
      setOutcome({ text: errorMessage(error, 'Zmenu sa nepodarilo uložiť'), failed: true });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card
      title="Osobné údaje"
      wide
      help={
        <>
          <p>
            Zákon (GDPR) nedovoľuje nechávať si kontakt obyvateľa dlhšie, než treba, preto ho aplikácia po uzavretí
            hlásenia sama vymaže. Najneskôr sa vymaže {nameOf(setting.limitDays)} po odoslaní, aj keď hlásenie ostane
            otvorené. Zvolený čas vidia aj obyvatelia v texte o osobných údajoch.
          </p>
          <dl className={styles.effects}>
            <div>
              <dt>Vymaže sa</dt>
              <dd>telefón, e-mail, meno, interná poznámka a nezverejnený opis či fotografie</dd>
            </div>
            <div>
              <dt>Ostane</dt>
              <dd>čo sa stalo, kde a kedy, číslo lampy, stav, správa pre obyvateľa, zverejnený opis a fotografie</dd>
            </div>
          </dl>
        </>
      }
    >
      <form className={styles.retention} onSubmit={(event) => void save(event)}>
        <label className={shared.selectField}>
          Vymazať po uzavretí hlásenia
          <select value={days} onChange={(event) => setDays(Number(event.target.value))}>
            {choices.map((choice) => (
              <option key={choice} value={choice}>
                {nameOf(choice)}
                {choice === RECOMMENDED && ' (odporúčame)'}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className={shared.button} disabled={saving || days === setting.days}>
          {saving ? 'Ukladám…' : 'Uložiť'}
        </button>
      </form>
      <SaveOutcome outcome={outcome} />
    </Card>
  );
}
