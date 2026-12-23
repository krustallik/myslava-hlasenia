import { Card } from '@admin/components/Card/Card';
import shared from '@admin/styles/adminShared.module.css';
import type { MonthNumbers, Statistics } from '@admin/types/statistics';
import styles from './AdminStatisticsPage.module.css';
import { MonthChart, type Series } from './MonthChart';
import { monthName } from './monthName';

const written = (count: number) => count.toLocaleString('sk-SK');
const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);
const dayOf = (day: string, parts: Intl.DateTimeFormatOptions = {}) =>
  new Date(day).toLocaleDateString('sk-SK', { timeZone: 'UTC', ...parts });

interface HeadlineProps {
  /** The current one, written as 2026-12. */
  month: string;
  series: readonly Series[];
  children?: string | false;
}

/** The number people look for first, and the whole it belongs to. */
function Headline({ month, series, children }: HeadlineProps) {
  return (
    <>
      <p className={styles.headline}>
        <strong>{written(sum(series.map(({ values }) => values[values.length - 1])))}</strong> tento mesiac (od{' '}
        {dayOf(`${month}-01`, { day: 'numeric', month: 'numeric' })})
      </p>
      <p className={shared.muted}>
        Spolu {written(sum(series.map(({ values }) => sum(values))))} za posledných 12 mesiacov.{children}
      </p>
    </>
  );
}

/** How the site is used, month by month: once as two charts and once in numbers. */
export function Months({ months, visitsSince }: Pick<Statistics, 'months' | 'visitsSince'>) {
  const names = months.map(({ month }) => month);
  const current = names[names.length - 1];
  const line = (name: string, color: string, key: keyof Omit<MonthNumbers, 'month'>): Series => ({
    name,
    color,
    values: months.map((month) => month[key]),
  });
  const visits = [line('Návštevy', 'var(--chart-visits)', 'visits')];
  const reports = [
    line('Lampy', 'var(--chart-lamp)', 'lamps'),
    line('Neporiadok', 'var(--chart-disorder)', 'disorders'),
  ];
  const isEmpty = (series: readonly Series[]) => series.every(({ values }) => sum(values) === 0);
  const isNew = visitsSince !== null && visitsSince > `${names[0]}-01`;

  return (
    <>
      <div className={styles.cards}>
        <Card title="Návštevy stránky">
          {isEmpty(visits) ? (
            <p>Zatiaľ žiadne návštevy.</p>
          ) : (
            <>
              <Headline month={current} series={visits}>
                {isNew && ` Počítame od ${dayOf(visitsSince)}.`}
              </Headline>
              <MonthChart label="Návštevy po mesiacoch" months={names} series={visits} />
            </>
          )}
          <p className={shared.muted}>
            Koľkokrát niekto otvoril stránku pre obyvateľov. Kto príde trikrát, je tu trikrát; kto to bol, nevieme.
          </p>
        </Card>
        <Card title="Prijaté hlásenia">
          {isEmpty(reports) ? (
            <p>Zatiaľ žiadne hlásenia.</p>
          ) : (
            <>
              <Headline month={current} series={reports} />
              <MonthChart label="Hlásenia po mesiacoch" months={names} series={reports} />
              <ul className={styles.legend}>
                {reports.map(({ name, color }) => (
                  <li key={name}>
                    <i style={{ background: color }} />
                    {name}
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
      </div>
      <details className={styles.numbers}>
        <summary>Čísla po mesiacoch</summary>
        <table aria-label="Čísla po mesiacoch">
          <thead>
            <tr>
              <th scope="col">Mesiac</th>
              <th scope="col">Návštevy</th>
              <th scope="col">Lampy</th>
              <th scope="col">Neporiadok</th>
            </tr>
          </thead>
          <tbody>
            {[...months].reverse().map(({ month, visits: opened, lamps, disorders }) => (
              <tr key={month}>
                <th scope="row">{monthName(month)}</th>
                {/* Before the counting began nobody knows, which is not the same as nobody. */}
                <td>{visitsSince && `${month}-31` < visitsSince ? '—' : written(opened)}</td>
                <td>{written(lamps)}</td>
                <td>{written(disorders)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}
