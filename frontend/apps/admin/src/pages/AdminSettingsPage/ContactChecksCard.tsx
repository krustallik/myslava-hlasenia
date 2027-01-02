import { Card } from '@admin/components/Card/Card';
import { SaveOutcome } from '@admin/components/SaveOutcome/SaveOutcome';
import { useInstantSave } from '@admin/hooks/useInstantSave';
import { adminApi } from '@admin/services/adminApi';
import shared from '@admin/styles/adminShared.module.css';
import type { ContactChecks, MailState, SmsState } from '@admin/types/settings';

const CHECKS: ReadonlyArray<[check: keyof ContactChecks, name: string]> = [
  ['phone', 'Overiť telefónne číslo SMS kódom'],
  ['email', 'Overiť e-mail kódom'],
];

interface Props {
  loaded: ContactChecks;
  mail: MailState;
  sms?: SmsState;
}

/** Whether the public form requires a one-time verification code for phone and/or e-mail. Format is always checked. */
export function ContactChecksCard({ loaded, mail, sms }: Props) {
  const { value, change, outcome } = useInstantSave(loaded, adminApi.setContactChecks);
  return (
    <Card title="Formulár pre obyvateľov">
      {CHECKS.map(([check, name]) => (
        <label key={check} className={shared.checkboxRow}>
          <input
            type="checkbox"
            checked={value[check]}
            onChange={(event) => change({ ...value, [check]: event.target.checked })}
          />
          <span>{name}</span>
        </label>
      ))}
      <SaveOutcome outcome={outcome} />
      <p className={shared.muted}>
        Telefónne číslo a e-mail sú vždy povinné a ich tvar sa kontroluje vždy. Tieto nastavenia zapínajú overenie
        6-miestnym kódom pred odoslaním hlásenia.
      </p>
      {value.phone && sms?.state !== 'works' && (
        <p className={shared.error}>SMS brána momentálne nie je nastavená na serveri – SMS kódy nebudú odchádzať.</p>
      )}
      {value.email && mail.state !== 'works' && (
        <p className={shared.error}>E-mailová schránka momentálne nefunguje – overovacie kódy na e-mail neodídu.</p>
      )}
    </Card>
  );
}
