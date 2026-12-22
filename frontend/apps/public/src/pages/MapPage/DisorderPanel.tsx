import { useId } from 'react';
import { STATUS_NAMES, type Period } from '@shared/reportNames';
import ui from '@/components/ui.module.css';
import { usePreferences } from '@/i18n/Preferences';
import { Legend } from './Legend';
import styles from './MapPage.module.css';

interface Props {
  /** null while it is loading. */
  count: number | null;
  period: Period;
  periods: readonly Period[];
  onPeriod: (period: Period) => void;
  onReport: () => void;
}

export function DisorderPanel({ count, period, periods, onPeriod, onReport }: Props) {
  const { locale, messages } = usePreferences();
  const text = messages.map;
  const id = useId();
  return (
    <>
      <p className={styles.intro}>{text.disorderIntro}</p>
      <button type="button" className={ui.primary} onClick={onReport}>
        <span aria-hidden="true">＋</span> {text.reportDisorder}
      </button>
      <div className={styles.field}>
        <label htmlFor={id}>{text.period}</label>
        <select id={id} value={period} onChange={(event) => onPeriod(event.target.value as Period)}>
          {periods.map((value) => (
            <option key={value} value={value}>
              {text.periods[value]}
            </option>
          ))}
        </select>
      </div>
      <p className={styles.small} role="status">
        {count === null ? '' : text.count(count)}
      </p>
      <Legend
        items={(['new', 'in_progress', 'resolved'] as const).map((status) => [status, STATUS_NAMES[status][locale]])}
      />
    </>
  );
}
