import { Link } from 'react-router-dom';
import { categoryOf } from '@shared/reportNames';
import { DataTable, type Column } from '@admin/components/DataTable/DataTable';
import type { SortOrder } from '@admin/components/SortableColumnHeader/SortableColumnHeader';
import { StatusBadge } from '@admin/components/StatusBadge/StatusBadge';
import { adminPath } from '@admin/config/adminRoutes';
import type { ReportRow } from '@admin/types/reports';
import { formatOperatorDateTime } from '@admin/utils/formatOperatorDateTime';
import styles from './ReportsTable.module.css';

function photoWord(count: number): string {
  return count === 1 ? 'fotografia' : count <= 4 ? 'fotografie' : 'fotografií';
}

const COLUMNS: ReadonlyArray<Column<ReportRow>> = [
  { label: 'Č.', sortKey: 'id', cell: (row) => <Link to={adminPath('reports', row.id)}>{row.id}</Link> },
  { label: 'Stav', sortKey: 'status', noWrap: 'cells', cell: (row) => <StatusBadge status={row.status} /> },
  {
    label: 'Čo',
    sortKey: 'category',
    cell: (row) => {
      const { icon, sk } = categoryOf(row.kind, row.category);
      return (
        <span>
          <span aria-hidden="true">{icon}</span> {sk}
          {row.inventoryNumber && ` – lampa ${row.inventoryNumber}`}
        </span>
      );
    },
  },
  {
    label: 'Opis',
    cell: (row) => (
      <span className={styles.description}>
        {row.description ?? '—'}
        {row.photoCount > 0 && (
          <span className={styles.photos}>
            {' '}
            📷 {row.photoCount} {photoWord(row.photoCount)}
          </span>
        )}
      </span>
    ),
  },
  { label: 'Prijaté', noWrap: 'cells', cell: (row) => formatOperatorDateTime(row.submittedAt) },
];

interface Props {
  rows: readonly ReportRow[];
  sort?: { by: string; order: SortOrder; onSort: (column: string, order: SortOrder) => void };
  busy?: boolean;
}

export function ReportsTable({ rows, sort, busy }: Props) {
  return <DataTable columns={COLUMNS} rows={rows} rowKey={({ id }) => id} sort={sort} busy={busy} rowsOpen />;
}
