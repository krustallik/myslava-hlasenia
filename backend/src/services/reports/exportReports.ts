import { pool } from '../../db/pool.js';
import { logAdminActivity } from '../adminActivity.service.js';
import { buildReportFilter } from './adminReportFilters.js';
import { getReport } from './adminReports.js';
import type { Actor } from './events.js';

/** Excel would run a cell that starts like this as a formula. */
const csvCell = (value: unknown): string => {
  const text = value === null || value === undefined ? '' : value instanceof Date ? value.toISOString() : String(value);
  const safe = typeof value === 'string' && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[;"\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

const COLUMNS = [
  'id',
  'kind',
  'category',
  'status',
  'submitted_at',
  'closed_at',
  'inventory_number',
  'latitude',
  'longitude',
  'photos',
  'public_note',
] as const;

/** For statistics and tables: no contacts and no text of the residents, so the file may be passed on. */
export async function exportReportsCsv(filters: Record<string, unknown>): Promise<string> {
  const { where, params } = buildReportFilter(filters);
  const { rows } = await pool.query<Record<(typeof COLUMNS)[number], unknown>>(
    `SELECT r.id, r.kind, r.category, r.status, r.submitted_at, r.closed_at,
            r.inventory_number_snapshot AS inventory_number, ST_Y(r.geom) AS latitude, ST_X(r.geom) AS longitude,
            (SELECT COUNT(*)::integer FROM report_photos p WHERE p.report_id = r.id) AS photos, r.public_note
       FROM reports r ${where} ORDER BY r.id`,
    params,
  );
  const lines = [COLUMNS.join(';'), ...rows.map((row) => COLUMNS.map((column) => csvCell(row[column])).join(';'))];
  // The mark at the start tells Excel the text is UTF-8.
  return `\ufeff${lines.join('\r\n')}\r\n`;
}

/** The copy of their data a person may ask for. */
export async function exportReportData(id: number, actor: Actor) {
  const {
    publicId: _publicId,
    version: _version,
    internalNote,
    otherOpenForLamp: _other,
    ...report
  } = await getReport(id);
  const { rows } = await pool.query<{ id: string; image: Buffer }>(
    'SELECT id, image FROM report_photos WHERE report_id = $1 ORDER BY position',
    [id],
  );
  await logAdminActivity(actor.id, 'report_data_exported', 'report', id, {});
  return {
    ...report,
    internalNote,
    photos: rows.map(({ id: photoId, image }) => ({ id: photoId, jpegBase64: image.toString('base64') })),
  };
}
