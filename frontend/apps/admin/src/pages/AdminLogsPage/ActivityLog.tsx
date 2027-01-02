import type { Column } from '@admin/components/DataTable/DataTable';
import { adminApi } from '@admin/services/adminApi';
import type { AdminActivityLog } from '@admin/types/admin';
import { formatOperatorDateTime } from '@admin/utils/formatOperatorDateTime';
import { PagedLog, type LogPaging } from './PagedLog';

const ACTION_LABELS: Record<string, string> = {
  login: 'Prihlásenie',
  logout: 'Odhlásenie',
  admin_created: 'Vytvorenie administrátorského účtu',
  admin_password_changed: 'Zmena hesla účtu',
  admin_deleted: 'Zmazanie účtu',
  first_admin_password_reset: 'Obnovenie hesla na serveri',
  bootstrap_admin_created: 'Vytvorenie prvého administrátora',
  light_point_created: 'Pridanie svetelného bodu',
  light_point_updated: 'Úprava svetelného bodu',
  light_point_deleted: 'Zmazanie svetelného bodu',
  import_confirmed: 'Spustenie hromadného importu',
  report_status_changed: 'Zmena stavu hlásenia',
  report_note_changed: 'Úprava poznámky k hláseniu',
  report_description_published: 'Zverejnenie opisu hlásenia',
  report_description_hidden: 'Skrytie opisu hlásenia',
  report_photo_published: 'Zverejnenie fotografie hlásenia',
  report_photo_hidden: 'Skrytie fotografie hlásenia',
  report_data_exported: 'Export osobných údajov hlásenia',
  report_personal_data_removed: 'Vymazanie osobných údajov hlásenia',
  report_deleted: 'Zmazanie hlásenia',
  retention_changed: 'Zmena doby uchovávania osobných údajov',
  contact_checks_changed: 'Zmena overenia telefónu a e-mailu',
};

/** Done by a command on the server, so no signed-in admin stands behind them. */
const SERVER_ACTIONS = ['bootstrap_admin_created', 'first_admin_password_reset'];

function adminName({ admin_username, action }: AdminActivityLog): string {
  return admin_username ?? (SERVER_ACTIONS.includes(action) ? 'Správca servera' : 'Neznámy účet');
}

function targetLabel({ entity_type, entity_id, entity_name }: AdminActivityLog): string {
  if (entity_type === 'light_point' && entity_id !== null) {
    return entity_name ? `Svetelný bod #${entity_id} · ${entity_name}` : `Svetelný bod #${entity_id}`;
  }
  if (entity_type === 'report' && entity_id !== null) return `Hlásenie č. ${entity_id}`;
  if (entity_type === 'import_batch' && entity_id !== null) {
    return entity_name ? `Import #${entity_id} · ${entity_name}` : `Import #${entity_id}`;
  }
  if (entity_type === 'app_setting') return 'Nastavenia úradu';
  if (entity_name) return `Účet ${entity_name}`;
  if (entity_type === 'admin' && entity_id !== null) return `Účet #${entity_id}`;
  return '—';
}

const COLUMNS: ReadonlyArray<Column<AdminActivityLog>> = [
  { label: 'Čas', cell: (log) => formatOperatorDateTime(log.created_at) },
  { label: 'Administrátor', cell: adminName },
  { label: 'Akcia', cell: (log) => ACTION_LABELS[log.action] ?? log.action },
  { label: 'Objekt zmeny', cell: targetLabel },
];

const load = (range: { page: number; limit: number }) => adminApi.getActivityLogs(range);

export function ActivityLog({ paging }: { paging: LogPaging }) {
  return (
    <PagedLog load={load} columns={COLUMNS} empty="Zatiaľ nie sú zaznamenané žiadne admin aktivity." paging={paging} />
  );
}
