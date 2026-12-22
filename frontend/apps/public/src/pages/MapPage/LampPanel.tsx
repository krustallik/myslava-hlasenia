import { useId, useMemo, useState } from 'react';
import type { Lamp } from '@/api/mapData';
import { usePreferences } from '@/i18n/Preferences';
import { Legend } from './Legend';
import styles from './MapPage.module.css';

const SHOWN = 6;

/** What to do, and a search by the number on the pole, which works even without the map. */
export function LampPanel({ lamps, onSelect }: { lamps: readonly Lamp[]; onSelect: (lamp: Lamp) => void }) {
  const text = usePreferences().messages.map;
  const id = useId();
  const [search, setSearch] = useState('');
  const wanted = search.trim().toLowerCase();
  const found = useMemo(
    () => (wanted ? lamps.filter(({ number }) => number.toLowerCase().includes(wanted)) : []),
    [lamps, wanted],
  );
  return (
    <>
      <p className={styles.intro}>{text.lampIntro}</p>
      <div className={styles.field}>
        <label htmlFor={id}>{text.lampSearch}</label>
        <input
          id={id}
          type="search"
          autoComplete="off"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>
      {wanted && (
        <>
          <p className={styles.small} role="status">
            {text.lampSearchCount(found.length)}
          </p>
          <ul className={styles.found}>
            {found.slice(0, SHOWN).map((lamp) => (
              <li key={lamp.id}>
                <button type="button" onClick={() => onSelect(lamp)}>
                  {text.lampNumber(lamp.number)}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <Legend
        items={[
          ['lamp', text.lamp],
          ['reported', text.reportedLamp],
        ]}
      />
    </>
  );
}
