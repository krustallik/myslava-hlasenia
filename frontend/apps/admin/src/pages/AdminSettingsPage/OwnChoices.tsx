import { useState } from 'react';
import { SaveOutcome } from '@admin/components/SaveOutcome/SaveOutcome';
import { ViewSwitch } from '@admin/components/ViewSwitch/ViewSwitch';
import { START_PAGE_PARTS } from '@admin/config/startPage';
import { useAdminAuth } from '@admin/context/AdminAuthContext';
import { useInstantSave } from '@admin/hooks/useInstantSave';
import shared from '@admin/styles/adminShared.module.css';
import type { AdminPreferences, StartPagePart } from '@admin/types/admin';
import styles from './AdminSettingsPage.module.css';
import { SettingsCard } from './SettingsCard';

const PARTS = Object.entries(START_PAGE_PARTS) as Array<[StartPagePart, string]>;
const VIEWS = [
  ['list', 'Zoznam'],
  ['map', 'Mapa'],
] as const;

/** How the signed-in administrator arranged the pages. Both cards are one setting, so they are saved together. */
export function OwnChoices() {
  const { admin, savePreferences } = useAdminAuth();
  const { value, change, outcome } = useInstantSave(admin!.preferences, savePreferences);
  const [changedCard, setChangedCard] = useState<'parts' | 'views'>('parts');
  const { hidden } = value;

  const show = (part: StartPagePart, shown: boolean) => {
    setChangedCard('parts');
    change({ ...value, hidden: shown ? hidden.filter((other) => other !== part) : [...hidden, part] });
  };
  const open = (views: Partial<AdminPreferences>) => {
    setChangedCard('views');
    change({ ...value, ...views });
  };

  return (
    <div className={styles.cards}>
      <SettingsCard title="Čo ukazuje Prehľad">
        {PARTS.map(([part, name]) => (
          <label key={part} className={shared.checkboxRow}>
            <input
              type="checkbox"
              checked={!hidden.includes(part)}
              onChange={(event) => show(part, event.target.checked)}
            />
            <span>{name}</span>
          </label>
        ))}
        {changedCard === 'parts' && <SaveOutcome outcome={outcome} />}
      </SettingsCard>
      <SettingsCard title="Čím sa stránky otvoria">
        <div className={styles.view}>
          <span>Hlásenia</span>
          <ViewSwitch
            label="Hlásenia"
            views={VIEWS}
            view={value.reportsView}
            onChange={(reportsView) => open({ reportsView })}
          />
        </div>
        <div className={styles.view}>
          <span>Svetelné body</span>
          <ViewSwitch
            label="Svetelné body"
            views={VIEWS}
            view={value.lampsView}
            onChange={(lampsView) => open({ lampsView })}
          />
        </div>
        <p className={shared.muted}>Druhé zobrazenie ostane na stránke hneď vedľa.</p>
        {changedCard === 'views' && <SaveOutcome outcome={outcome} />}
      </SettingsCard>
    </div>
  );
}
