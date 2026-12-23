import { Link } from 'react-router-dom';
import { categoryOf } from '@shared/reportNames';
import { adminPath } from '@admin/config/adminRoutes';
import type { Period } from '@admin/config/periods';
import type { KindCount } from '@admin/types/statistics';
import styles from './KindBars.module.css';

interface Props {
  rows: readonly KindCount[];
  /** The longest bar of all cards beside each other, so that their bars can be compared. */
  highest: number;
  color: string;
  period: Period;
}

/** What was reported, the most frequent first. Each row leads to its reports. */
export function KindBars({ rows, highest, color, period }: Props) {
  return (
    <ul className={styles.kinds}>
      {rows.map(({ kind, category, count }) => {
        const { icon, sk } = categoryOf(kind, category);
        return (
          <li key={category}>
            <Link
              to={adminPath(`reports?kind=${kind}&category=${category}&status=all&period=${period}`)}
              className={styles.kind}
            >
              <span className={styles.name}>
                <span aria-hidden="true">{icon}</span>
                <span>{sk}</span>
              </span>
              <span className={styles.amount}>
                <span
                  className={styles.bar}
                  style={{ width: `calc((100% - 3rem) * ${count / highest})`, background: color }}
                />
                <strong>{count.toLocaleString('sk-SK')}</strong>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
