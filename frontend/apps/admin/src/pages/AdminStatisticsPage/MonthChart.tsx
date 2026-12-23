import type { CSSProperties, KeyboardEvent } from 'react';
import { axisTicks } from './axisTicks';
import styles from './MonthChart.module.css';
import { monthName } from './monthName';

export interface Series {
  name: string;
  /** Of the colours of the page: the same thing has the same one in every chart. */
  color: string;
  values: readonly number[];
}

interface Props {
  label: string;
  /** Written as 2026-12, the current one last. */
  months: readonly string[];
  /** They stand on one another in every column, the first one at the bottom. */
  series: readonly Series[];
}

const SHORT_NAMES = ['jan', 'feb', 'mar', 'apr', 'máj', 'jún', 'júl', 'aug', 'sep', 'okt', 'nov', 'dec'];
const written = (count: number) => count.toLocaleString('sk-SK');

/** The whole chart is one stop of the Tab key; the arrows go from month to month. */
function moveByArrows(event: KeyboardEvent<HTMLElement>): void {
  const step = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
  const columns = [...event.currentTarget.querySelectorAll('button')];
  const next = step !== 0 && columns[columns.indexOf(event.target as HTMLButtonElement) + step];
  if (!next) return;
  event.preventDefault();
  next.focus();
}

/** Columns by months. The numbers of one appear when it is pointed at, touched or reached by the keyboard. */
export function MonthChart({ label, months, series }: Props) {
  const totals = months.map((_, index) => series.reduce((sum, { values }) => sum + values[index], 0));
  const highest = Math.max(...totals);
  const ticks = axisTicks(highest);
  const top = ticks[ticks.length - 1];
  const share = (count: number) => `${(count / top) * 100}%`;

  return (
    <div className={styles.chart} style={{ '--axis-width': `${written(top).length + 1}ch` } as CSSProperties}>
      <div className={styles.axis} aria-hidden="true">
        {ticks.map((tick) => (
          <span key={tick} style={{ bottom: share(tick) }}>
            <span>{written(tick)}</span>
          </span>
        ))}
      </div>
      <div className={styles.months} role="group" aria-label={label} onKeyDown={moveByArrows}>
        {months.map((month, index) => {
          const [year, number] = month.split('-');
          const numbers = series.map(({ name, values }) => `${name} ${written(values[index])}`);
          return (
            <button key={month} type="button" className={styles.month} tabIndex={index === months.length - 1 ? 0 : -1}>
              <span className={styles.spoken}>{`${monthName(month)}: ${numbers.join(', ')}`}</span>
              <span className={styles.column} style={{ height: share(totals[index]) }} aria-hidden="true">
                <span className={styles.stack}>
                  {series
                    .filter(({ values }) => values[index] > 0)
                    .map(({ name, color, values }) => (
                      <span key={name} style={{ background: color, flexGrow: values[index] }} />
                    ))}
                </span>
                {index === totals.indexOf(highest) && <span className={styles.highest}>{written(highest)}</span>}
                <span className={styles.exact}>
                  <span>{monthName(month)}</span>
                  {series.map(({ name, color, values }) => (
                    <span key={name}>
                      <i style={{ background: color }} />
                      <strong>{written(values[index])}</strong> {name}
                    </span>
                  ))}
                </span>
              </span>
              <span className={styles.name} aria-hidden="true">
                {SHORT_NAMES[Number(number) - 1]}
              </span>
              {(index === 0 || number === '01') && (
                <span className={styles.year} aria-hidden="true">
                  {year}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
