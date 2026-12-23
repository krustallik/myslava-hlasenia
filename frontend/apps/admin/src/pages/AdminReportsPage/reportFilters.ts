import { REPORT_CATEGORIES, STATUS_NAMES, type ReportKind, type ReportStatus } from '@shared/reportNames';
import { readPeriod } from '@admin/config/periods';
import type { ReportFilters } from '@admin/types/reports';

export const STATUSES: ReadonlyArray<readonly [value: string, name: string]> = [
  ['open', 'Nevybavené'],
  ...(Object.keys(STATUS_NAMES) as ReportStatus[]).map((status) => [status, STATUS_NAMES[status].sk] as const),
  ['all', 'Všetky'],
];

export const KINDS: ReadonlyArray<readonly [value: ReportKind | '', name: string]> = [
  ['', 'Lampy aj neporiadok'],
  ['lamp', 'Lampy'],
  ['disorder', 'Neporiadok'],
];

/** The filters written in the address of the page; anything unknown there is ignored. */
export function readFilters(params: URLSearchParams): ReportFilters {
  const kind = KINDS.find(([value]) => value && value === params.get('kind'))?.[0] || undefined;
  const category = params.get('category') ?? '';
  // Without a choice the page shows what is still to be done.
  const status = STATUSES.find(([value]) => value === params.get('status'))?.[0] ?? 'open';
  const lamp = Number(params.get('lamp'));
  return {
    kind,
    category: kind && category in REPORT_CATEGORIES[kind] ? category : undefined,
    status: status === 'all' ? undefined : (status as ReportFilters['status']),
    period: readPeriod(params, 'all'),
    lightPointId: Number.isSafeInteger(lamp) && lamp > 0 ? lamp : undefined,
  };
}
