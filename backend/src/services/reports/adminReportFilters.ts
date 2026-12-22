import {
  isCategoryOf,
  isOneOf,
  isPeriod,
  PERIOD_INTERVALS,
  REPORT_KINDS,
  REPORT_STATUSES,
} from '../../domain/reportRules.js';
import { cleanText, normalizePhone } from '../../domain/reportInput.js';
import { AppError } from '../../utils/AppError.js';
import { MAX_RECORD_ID } from '../../utils/requestNumbers.js';

export interface ReportFilter {
  where: string;
  params: unknown[];
}

function readChoice<Value>(value: unknown, isValid: (value: unknown) => value is Value): Value | null {
  if (value === undefined || value === null || value === '') return null;
  if (!isValid(value)) throw new AppError(400, 'Neplatný filter hlásení');
  return value;
}

/** The same choice for the list, the map and the exported file. `open` means new and in progress. */
export function buildReportFilter(body: Record<string, unknown>): ReportFilter {
  const conditions: string[] = [];
  const params: unknown[] = [];
  const add = (value: unknown) => `$${params.push(value)}`;

  const kind = readChoice(body.kind, (value) => isOneOf(REPORT_KINDS, value));
  if (kind) conditions.push(`r.kind = ${add(kind)}`);

  const status = readChoice(body.status, (value) => isOneOf(['open', ...REPORT_STATUSES] as const, value));
  if (status === 'open') conditions.push(`r.status IN ('new', 'in_progress')`);
  else if (status) conditions.push(`r.status = ${add(status)}`);

  const category = readChoice(body.category, (value): value is string => kind !== null && isCategoryOf(kind, value));
  if (category) conditions.push(`r.category = ${add(category)}`);

  const interval = PERIOD_INTERVALS[readChoice(body.period, isPeriod) ?? 'all'];
  if (interval) conditions.push(`r.submitted_at >= NOW() - ${add(interval)}::interval`);

  if (body.lightPointId !== undefined)
    conditions.push(`r.light_point_id = ${add(Number(body.lightPointId) || 0)}::integer`);

  const search = cleanText(body.search).slice(0, 100);
  if (search) {
    const text = add(`%${search.replace(/[\\%_]/g, '\\$&')}%`);
    const alternatives = [
      ...['r.inventory_number_snapshot', 'r.description', 'r.contact_name', 'r.contact_email', 'r.contact_phone'].map(
        (column) => `${column} ILIKE ${text}`,
      ),
    ];
    const number = /^#?(\d{1,10})$/.exec(search)?.[1];
    if (number && Number(number) <= MAX_RECORD_ID) alternatives.push(`r.id = ${add(Number(number))}::integer`);
    // The number is stored in one form only, but an administrator types it the way it is written on paper.
    const phone = normalizePhone(search);
    if (phone) alternatives.push(`r.contact_phone = ${add(phone)}`);
    conditions.push(`(${alternatives.join(' OR ')})`);
  }
  return { where: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '', params };
}
