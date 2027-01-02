import { useState } from 'react';
import { Card } from '@admin/components/Card/Card';
import { SaveOutcome } from '@admin/components/SaveOutcome/SaveOutcome';
import { ViewSwitch } from '@admin/components/ViewSwitch/ViewSwitch';
import { DATA_VIEWS } from '@admin/config/dataViews';
import { START_PAGE_PARTS } from '@admin/config/startPage';
import { useAdminAuth } from '@admin/context/AdminAuthContext';
import { useInstantSave } from '@admin/hooks/useInstantSave';
import shared from '@admin/styles/adminShared.module.css';
import type { AdminPreferences, StartPagePart } from '@admin/types/admin';
import styles from './AdminSettingsPage.module.css';

const KPI_PARTS: ReadonlyArray<[part: StartPagePart, sample: string]> = [
  ['new', '4'],
  ['in_progress', '2'],
  ['lamp_month', '9'],
  ['disorder_month', '5'],
  ['visits_month', '142'],
];

const SECTION_PARTS: ReadonlyArray<[part: StartPagePart, subtitle: string]> = [
  ['recent', 'Tabuľka posledných hlásení'],
  ['import', 'Nahranie zoznamu lámp (CSV/JSON)'],
];

const TOTAL_PARTS = KPI_PARTS.length + SECTION_PARTS.length;

/** Visual layout customizer for the signed-in administrator's Prehľad page and default data views. */
export function OwnChoices() {
  const { admin, savePreferences } = useAdminAuth();
  const { value, change, outcome } = useInstantSave(admin!.preferences, savePreferences);
  const [changedCard, setChangedCard] = useState<'parts' | 'views'>('parts');
  const { hidden } = value;
  const shownCount = TOTAL_PARTS - hidden.length;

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
      <Card
        title="Čo ukazuje Prehľad"
        badge={`${shownCount} z ${TOTAL_PARTS}`}
        wide
        help={
          <p>
            Upravujete rozloženie vašej úvodnej stránky <strong>Prehľad</strong>. Kliknutím na dlaždicu alebo sekciu ju
            zobrazíte alebo skryjete. Zmena platí iba pre váš účet.
          </p>
        }
      >
        <div className={styles.previewFrame}>
          <div className={styles.previewHeader}>
            <span>Náhľad stránky Prehľad</span>
            <span className={shared.muted}>Kliknutím zobrazíte alebo skryjete blok</span>
          </div>
          <div className={styles.previewTiles}>
            {KPI_PARTS.map(([part, sample]) => {
              const visible = !hidden.includes(part);
              return (
                <label key={part} className={styles.previewTile} data-visible={visible}>
                  <input type="checkbox" checked={visible} onChange={(event) => show(part, event.target.checked)} />
                  <span className={styles.previewSample} aria-hidden="true">
                    {sample}
                  </span>
                  <span className={styles.previewLabel}>{START_PAGE_PARTS[part]}</span>
                  <span className={styles.previewState} aria-hidden="true">
                    {visible ? 'Zobrazené' : 'Skryté'}
                  </span>
                </label>
              );
            })}
          </div>
          <div className={styles.previewSections}>
            {SECTION_PARTS.map(([part, subtitle]) => {
              const visible = !hidden.includes(part);
              return (
                <label key={part} className={styles.previewSection} data-visible={visible}>
                  <input type="checkbox" checked={visible} onChange={(event) => show(part, event.target.checked)} />
                  <span className={styles.previewSectionText}>
                    <span className={styles.previewLabel}>{START_PAGE_PARTS[part]}</span>
                    <span className={shared.muted} aria-hidden="true">
                      {subtitle}
                    </span>
                  </span>
                  <span className={styles.previewState} aria-hidden="true">
                    {visible ? 'Zobrazené' : 'Skryté'}
                  </span>
                </label>
              );
            })}
          </div>
        </div>
        {changedCard === 'parts' && <SaveOutcome outcome={outcome} />}
      </Card>

      <Card
        title="Čím sa stránky otvoria"
        wide
        help={<p>Predvolené zobrazenie po otvorení Hlásení a Svetelných bodov. Druhé zobrazenie ostane hneď vedľa.</p>}
      >
        <div className={styles.viewsGrid}>
          <div className={styles.view}>
            <span>Hlásenia</span>
            <ViewSwitch
              label="Hlásenia"
              views={DATA_VIEWS}
              view={value.reportsView}
              onChange={(reportsView) => open({ reportsView })}
            />
          </div>
          <div className={styles.view}>
            <span>Svetelné body</span>
            <ViewSwitch
              label="Svetelné body"
              views={DATA_VIEWS}
              view={value.lampsView}
              onChange={(lampsView) => open({ lampsView })}
            />
          </div>
        </div>
        {changedCard === 'views' && <SaveOutcome outcome={outcome} />}
      </Card>
    </div>
  );
}
