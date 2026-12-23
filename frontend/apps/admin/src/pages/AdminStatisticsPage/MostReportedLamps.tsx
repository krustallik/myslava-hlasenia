import { useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AdminPagination } from '@admin/components/AdminPagination/AdminPagination';
import { DataTable, type Column } from '@admin/components/DataTable/DataTable';
import { RequestError } from '@admin/components/RequestError/RequestError';
import { adminPath } from '@admin/config/adminRoutes';
import type { Period } from '@admin/config/periods';
import { useAdminRequest } from '@admin/hooks/useAdminRequest';
import { adminApi } from '@admin/services/adminApi';
import shared from '@admin/styles/adminShared.module.css';
import { mapAdminStreetLight, type AdminStreetLight } from '@admin/types/admin';
import { normalizePageParam, readPageParam, updateAdminQuery } from '@admin/utils/adminUrlState';
import { formatOperatorDateTime } from '@admin/utils/formatOperatorDateTime';

const PAGE_SIZE = 10;

const COLUMNS: ReadonlyArray<Column<AdminStreetLight>> = [
  {
    label: 'Svetelný bod',
    cell: (lamp) => <Link to={adminPath('street-lights', lamp.id)}>{lamp.inventoryNumber}</Link>,
  },
  { label: 'Hlásenia', cell: (lamp) => lamp.reportCount },
  { label: 'Posledné hlásenie', cell: (lamp) => (lamp.lastReport ? formatOperatorDateTime(lamp.lastReport) : '—') },
];

/** Every lamp reported in the period, the most reported first. The page of the table lives in the address. */
export function MostReportedLamps({ period }: { period: Period }) {
  const [params, setParams] = useSearchParams();
  const page = readPageParam(params);
  const { data, loading, error, reload } = useAdminRequest(
    useCallback(
      (signal: AbortSignal) =>
        adminApi.listStreetLights({
          page,
          limit: PAGE_SIZE,
          sortBy: 'report_count',
          sortOrder: 'desc',
          period,
          reportedOnly: true,
          signal,
        }),
      [page, period],
    ),
    {
      failure: 'Svetelné body s hláseniami sa nepodarilo načítať.',
      onLoaded: ({ pagination }) => normalizePageParam(params, setParams, pagination.totalPages),
    },
  );
  const lamps = data?.items.map(mapAdminStreetLight) ?? [];

  return (
    <>
      <RequestError message={error} onRetry={reload} />
      {loading && !data && <p role="status">Načítavam svetelné body…</p>}
      {data && lamps.length === 0 && <p className={shared.muted}>V tomto období nikto nenahlásil žiadnu lampu.</p>}
      {data && lamps.length > 0 && (
        <>
          <DataTable columns={COLUMNS} rows={lamps} rowKey={(lamp) => lamp.id} busy={loading} rowsOpen />
          <AdminPagination
            label="Stránkovanie svetelných bodov"
            page={page}
            totalPages={data.pagination.totalPages}
            totalRecords={data.pagination.total}
            disabled={loading}
            onPageChange={(next) => updateAdminQuery(setParams, { page: next === 1 ? null : next })}
          />
        </>
      )}
    </>
  );
}
