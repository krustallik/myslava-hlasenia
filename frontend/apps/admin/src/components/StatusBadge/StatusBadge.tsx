import { STATUS_NAMES, type ReportStatus } from '@shared/reportNames';
import styles from './StatusBadge.module.css';

export function StatusBadge({ status }: { status: ReportStatus }) {
  return (
    <span className={styles.status} data-status={status}>
      {STATUS_NAMES[status].sk}
    </span>
  );
}
