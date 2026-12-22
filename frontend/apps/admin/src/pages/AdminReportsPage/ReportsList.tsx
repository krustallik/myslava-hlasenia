import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AdminPagination } from '@admin/components/AdminPagination/AdminPagination';
import { ReportsTable } from '@admin/components/ReportsTable/ReportsTable';
import { RequestError } from '@admin/components/RequestError/RequestError';
import type { SortOrder } from '@admin/components/SortableColumnHeader/SortableColumnHeader';
import { useAdminRequest } from '@admin/hooks/useAdminRequest';
import { adminApi } from '@admin/services/adminApi';
import shared from '@admin/styles/adminShared.module.css';
import type { ReportFilters } from '@admin/types/reports';
import { normalizePageParam, readPageParam, updateAdminQuery } from '@admin/utils/adminUrlState';

const PAGE_SIZE = 25;
const SORTS = ['id', 'status', 'category'];
const pageCount = (total: number) => Math.ceil(total / PAGE_SIZE) || 1;

export function ReportsList({ filters }: { filters: ReportFilters }) {
  const [params, setParams] = useSearchParams();
  const page = readPageParam(params);
  const sortBy = SORTS.find((name) => name === params.get('sortBy')) ?? 'id';
  const sortOrder: SortOrder = params.get('sortOrder') === 'asc' ? 'asc' : 'desc';
  const { data, loading, error, reload } = useAdminRequest(
    useCallback(
      (signal: AbortSignal) =>
        adminApi.searchReports({ ...filters, page, limit: PAGE_SIZE, sortBy, sortOrder }, signal),
      [filters, page, sortBy, sortOrder],
    ),
    {
      failure: 'Hlásenia sa nepodarilo načítať.',
      onLoaded: ({ total }) => normalizePageParam(params, setParams, pageCount(total)),
    },
  );
  return (
    <>
      <RequestError message={error} onRetry={reload} />
      {loading && !data && <p role="status">Načítavam hlásenia…</p>}
      {data?.items.length === 0 && <p className={shared.emptyState}>Pre zvolené filtre tu nie je žiadne hlásenie.</p>}
      {data && data.items.length > 0 && (
        <>
          <ReportsTable
            rows={data.items}
            busy={loading}
            sort={{
              by: sortBy,
              order: sortOrder,
              onSort: (column, order) => updateAdminQuery(setParams, { sortBy: column, sortOrder: order, page: null }),
            }}
          />
          <AdminPagination
            page={page}
            totalPages={pageCount(data.total)}
            totalRecords={data.total}
            disabled={loading}
            onPageChange={(next) => updateAdminQuery(setParams, { page: next === 1 ? null : next })}
          />
        </>
      )}
    </>
  );
}
