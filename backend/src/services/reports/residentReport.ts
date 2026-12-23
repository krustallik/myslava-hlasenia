import { pool } from '../../db/pool.js';
import { inTransaction } from '../../db/transaction.js';
import { AppError } from '../../utils/AppError.js';
import { MAILER_WORKS } from '../emails/mailerState.js';
import { removePersonalData } from './personalData.js';
import { hashToken } from './privateLink.js';

const unknownLink = () => new AppError(404, 'There is no report for this link.', { code: 'REPORT_UNKNOWN' });

/** Everything we hold about the report, for the person who sent it and has the private link. */
export async function getResidentReport(token: string) {
  const { rows } = await pool.query(
    `SELECT r.id AS number, r.kind, r.category, r.status, r.submitted_at AS "submittedAt", r.closed_at AS "closedAt",
            r.inventory_number_snapshot AS "inventoryNumber", ST_Y(r.geom) AS latitude, ST_X(r.geom) AS longitude,
            r.description, r.public_note AS "publicNote",
            r.contact_name AS name, r.contact_phone AS phone, r.contact_email AS email,
            r.consent_version AS "consentVersion", r.consent_at AS "consentAt",
            r.personal_data_removed_at AS "personalDataRemovedAt",
            -- Sent, or leaving in a moment. Otherwise the page itself has to offer the link.
            EXISTS (SELECT 1 FROM report_emails e
                     WHERE e.report_id = r.id AND e.kind = 'received'
                       AND (e.sent_at IS NOT NULL OR (e.error IS NULL AND ${MAILER_WORKS}))) AS "linkEmailed",
            COALESCE((SELECT jsonb_agg(p.id ORDER BY p.position) FROM report_photos p WHERE p.report_id = r.id),
                     '[]'::jsonb) AS photos,
            (SELECT jsonb_agg(jsonb_build_object('at', e.created_at, 'status', e.status) ORDER BY e.id)
               FROM report_events e WHERE e.report_id = r.id AND e.status IS NOT NULL) AS history
       FROM reports r WHERE r.tracking_token_hash = $1`,
    [hashToken(token)],
  );
  if (!rows[0]) throw unknownLink();
  return rows[0];
}

export async function getResidentPhoto(token: string, photoId: string, thumbnail: boolean): Promise<Buffer | null> {
  const { rows } = await pool.query<{ image: Buffer }>(
    `SELECT p.${thumbnail ? 'thumbnail' : 'image'} AS image FROM report_photos p JOIN reports r ON r.id = p.report_id
      WHERE p.id = $1 AND r.tracking_token_hash = $2`,
    [photoId, hashToken(token)],
  );
  return rows[0]?.image ?? null;
}

/** The resident takes the consent back. */
export async function withdrawConsent(token: string): Promise<void> {
  await inTransaction(pool, async (client) => {
    const { rows } = await client.query<{ id: number; removed: boolean }>(
      `SELECT id, personal_data_removed_by IS NOT DISTINCT FROM 'resident' AS removed
         FROM reports WHERE tracking_token_hash = $1 FOR UPDATE`,
      [hashToken(token)],
    );
    if (!rows[0]) throw unknownLink();
    if (!rows[0].removed) await removePersonalData(client, rows[0].id, 'resident');
  });
}
