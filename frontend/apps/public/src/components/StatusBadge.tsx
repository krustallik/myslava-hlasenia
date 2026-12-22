import { STATUS_NAMES, type ReportStatus } from '@shared/reportNames';
import { usePreferences } from '@/i18n/Preferences';
import ui from './ui.module.css';

export function StatusBadge({ status }: { status: ReportStatus }) {
  return (
    <span className={ui.status} data-status={status}>
      {STATUS_NAMES[status][usePreferences().locale]}
    </span>
  );
}
