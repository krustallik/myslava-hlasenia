import { SaveOutcome } from '@admin/components/SaveOutcome/SaveOutcome';
import { useInstantSave } from '@admin/hooks/useInstantSave';
import { adminApi } from '@admin/services/adminApi';
import shared from '@admin/styles/adminShared.module.css';
import type { ContactChecks } from '@admin/types/settings';
import { SettingsCard } from './SettingsCard';

const CHECKS: ReadonlyArray<[check: keyof ContactChecks, name: string]> = [
  ['phone', 'Kontrolovať telefónne číslo'],
  ['email', 'Kontrolovať e-mail'],
];

/** Whether the public form takes only a real number and a real address. */
export function ContactChecksCard({ loaded }: { loaded: ContactChecks }) {
  const { value, change, outcome } = useInstantSave(loaded, adminApi.setContactChecks);
  return (
    <SettingsCard title="Formulár pre obyvateľov">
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
        Zapnuté: údaj je povinný a musí mať správny tvar. Či číslo alebo adresa naozaj existuje, stránka overiť nevie.
      </p>
      <p className={shared.muted}>
        Vypnuté: obyvateľ môže pole nechať prázdne alebo doň napísať čokoľvek. Bez správneho e-mailu nedostane odkaz na
        svoje hlásenie ani správu o jeho vybavení.
      </p>
    </SettingsCard>
  );
}
