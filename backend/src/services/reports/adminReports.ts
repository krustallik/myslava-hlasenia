import { pool } from '../../db/pool.js';
import { isEmail } from '../../domain/reportInput.js';
import { AppError } from '../../utils/AppError.js';
import { clampInteger, parseRecordId } from '../../utils/requestNumbers.js';
import { getMailState, MAILBOX_IS_SET_UP } from '../emails/mailerState.js';
import { countVisitsOfMonth } from '../statistics.service.js';
import { buildReportFilter } from './adminReportFilters.js';

const LIST_COLUMNS = `
  r.id, r.kind, r.category, r.status, r.submitted_at AS "submittedAt", r.closed_at AS "closedAt",
  r.light_point_id AS "lightPointId", r.inventory_number_snapshot AS "inventoryNumber",
  ST_Y(r.geom) AS latitude, ST_X(r.geom) AS longitude,
  LEFT(r.description, 200) AS description,
  (SELECT COUNT(*)::integer FROM report_photos p WHERE p.report_id = r.id) AS "photoCount"`;

const SORTS: Record<string, string> = {
  id: 'r.id',
  submittedAt: 'r.submitted_at',
  category: 'r.category',
  status: `array_position(ARRAY['new', 'in_progress', 'resolved', 'rejected']::varchar[], r.status)`,
};

export async function searchReports(body: Record<string, unknown>) {
  const { where, params } = buildReportFilter(body);
  const page = clampInteger(Number(body.page ?? 1), 1, 1_000_000, 1);
  const limit = clampInteger(Number(body.limit ?? 25), 1, 100, 25);
  const sort = typeof body.sortBy === 'string' && Object.hasOwn(SORTS, body.sortBy) ? SORTS[body.sortBy] : SORTS.id;
  const order = body.sortOrder === 'asc' ? 'ASC' : 'DESC';
  const [items, count] = await Promise.all([
    pool.query(
      `SELECT ${LIST_COLUMNS} FROM reports r ${where}
        ORDER BY ${sort} ${order}, r.id DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, (page - 1) * limit],
    ),
    pool.query<{ total: number }>(`SELECT COUNT(*)::integer AS total FROM reports r ${where}`, params),
  ]);
  return { items: items.rows, total: count.rows[0].total, page, limit };
}

/** Every matching report at once, only what a map needs. */
export async function mapReports(body: Record<string, unknown>) {
  const { where, params } = buildReportFilter(body);
  const { rows } = await pool.query(
    `SELECT r.id, r.kind, r.category, r.status, r.submitted_at AS "submittedAt",
            r.inventory_number_snapshot AS "inventoryNumber", ST_Y(r.geom) AS latitude, ST_X(r.geom) AS longitude
       FROM reports r ${where} ORDER BY r.id DESC LIMIT 5000`,
    params,
  );
  return rows;
}

export function readReportId(value: unknown): number {
  const id = parseRecordId(value);
  if (id === null) throw new AppError(404, 'Hlásenie sa nenašlo');
  return id;
}

export async function getReport(id: number) {
  const { rows } = await pool.query(
    `SELECT r.id, r.public_id AS "publicId", r.kind, r.category, r.status, r.version, r.locale,
            r.submitted_at AS "submittedAt", r.closed_at AS "closedAt",
            r.light_point_id AS "lightPointId", r.inventory_number_snapshot AS "inventoryNumber",
            ST_Y(r.geom) AS latitude, ST_X(r.geom) AS longitude,
            r.description, r.description_public AS "descriptionPublic",
            r.public_note AS "publicNote", r.internal_note AS "internalNote",
            r.contact_name AS "contactName", r.contact_phone AS "contactPhone", r.contact_email AS "contactEmail",
            r.consent_version AS "consentVersion", r.consent_at AS "consentAt",
            r.personal_data_removed_at AS "personalDataRemovedAt", r.personal_data_removed_by AS "personalDataRemovedBy",
            COALESCE(
              (SELECT jsonb_agg(jsonb_build_object('id', p.id, 'width', p.width, 'height', p.height,
                                                   'isPublic', p.is_public) ORDER BY p.position)
                 FROM report_photos p WHERE p.report_id = r.id), '[]'::jsonb) AS photos,
            (SELECT jsonb_agg(jsonb_build_object('id', e.id, 'at', e.created_at, 'action', e.action, 'status', e.status,
                                                 'admin', e.actor_username_snapshot) ORDER BY e.id)
               FROM report_events e WHERE e.report_id = r.id) AS events,
            COALESCE(
              (SELECT jsonb_agg(jsonb_build_object(
                        'id', m.id, 'kind', m.kind, 'at', COALESCE(m.sent_at, m.failed_at, m.created_at), 'error', m.error,
                        'state', CASE WHEN m.sent_at IS NOT NULL THEN 'sent'
                                      WHEN m.failed_at IS NOT NULL THEN 'failed' ELSE 'waiting' END) ORDER BY m.id)
                 FROM report_emails m WHERE m.report_id = r.id), '[]'::jsonb) AS emails,
            ${MAILBOX_IS_SET_UP} AS "mailboxIsSetUp",
            (SELECT COUNT(*)::integer FROM reports o
              WHERE o.id <> r.id AND o.light_point_id = r.light_point_id
                AND o.status IN ('new', 'in_progress')) AS "otherOpenForLamp"
       FROM reports r WHERE r.id = $1`,
    [id],
  );
  if (!rows[0]) throw new AppError(404, 'Hlásenie sa nenašlo');
  const { mailboxIsSetUp, ...report } = rows[0];
  // Whether the resident can get a letter about the next step.
  const mail = !mailboxIsSetUp ? 'no_mailbox' : isEmail(report.contactEmail) ? 'ready' : 'no_address';
  return { ...report, mail };
}

export async function getReportPhoto(id: number, photoId: string, thumbnail: boolean): Promise<Buffer | null> {
  const { rows } = await pool.query<{ image: Buffer }>(
    `SELECT ${thumbnail ? 'thumbnail' : 'image'} AS image FROM report_photos WHERE id = $1 AND report_id = $2`,
    [photoId, id],
  );
  return rows[0]?.image ?? null;
}

export async function getOverview() {
  const [mail, visitsMonth, counts, recent] = await Promise.all([
    getMailState(),
    countVisitsOfMonth(),
    pool.query(
      `SELECT (SELECT COUNT(*)::integer FROM light_points) AS lamps,
              COUNT(*) FILTER (WHERE status = 'new')::integer AS "newReports",
              COUNT(*) FILTER (WHERE status = 'in_progress')::integer AS "inProgress",
              COUNT(*) FILTER (WHERE kind = 'lamp' AND submitted_at >= NOW() - INTERVAL '1 month')::integer AS "lampMonth",
              COUNT(*) FILTER (WHERE kind = 'disorder' AND submitted_at >= NOW() - INTERVAL '1 month')::integer
                AS "disorderMonth"
         FROM reports`,
    ),
    pool.query(`SELECT ${LIST_COLUMNS} FROM reports r ORDER BY r.id DESC LIMIT 8`),
  ]);
  return { ...counts.rows[0], visitsMonth, recent: recent.rows, mail: mail.state };
}
