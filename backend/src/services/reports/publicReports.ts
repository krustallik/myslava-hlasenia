import { pool } from '../../db/pool.js';
import { PERIOD_INTERVALS, type Period } from '../../domain/reportRules.js';

/** What everybody may see. Texts and photographs only after the office has made them public. */
export async function listPublicDisorders(period: Period) {
  const { rows } = await pool.query(
    `SELECT r.public_id AS id, r.category, r.status, r.submitted_at AS "submittedAt", r.closed_at AS "closedAt",
            ST_Y(r.geom) AS latitude, ST_X(r.geom) AS longitude, r.public_note AS "publicNote",
            CASE WHEN r.description_public THEN r.description END AS description,
            COALESCE(
              (SELECT jsonb_agg(jsonb_build_object('id', p.id, 'width', p.width, 'height', p.height) ORDER BY p.position)
                 FROM report_photos p WHERE p.report_id = r.id AND p.is_public), '[]'::jsonb) AS photos
       FROM reports r
      WHERE r.kind = 'disorder' AND r.status <> 'rejected'
        AND ($1::interval IS NULL OR r.submitted_at >= NOW() - $1::interval)
      ORDER BY r.submitted_at DESC, r.id DESC
      LIMIT 5000`,
    [PERIOD_INTERVALS[period]],
  );
  return rows;
}

/** All lamps, with the date of the oldest report nobody has solved yet. */
export async function listPublicLamps() {
  const { rows } = await pool.query(
    `SELECT l.id, l.inventory_number AS number, ST_Y(l.geom) AS latitude, ST_X(l.geom) AS longitude,
            open.since AS "reportedAt"
       FROM light_points l
       LEFT JOIN (
         SELECT light_point_id, MIN(submitted_at) AS since FROM reports
          WHERE light_point_id IS NOT NULL AND status IN ('new', 'in_progress') GROUP BY light_point_id
       ) open ON open.light_point_id = l.id
      ORDER BY l.id`,
  );
  return rows;
}

interface PhotoFile {
  image: Buffer;
}

export async function getPublicPhoto(photoId: string, thumbnail: boolean): Promise<Buffer | null> {
  const { rows } = await pool.query<PhotoFile>(
    `SELECT p.${thumbnail ? 'thumbnail' : 'image'} AS image FROM report_photos p JOIN reports r ON r.id = p.report_id
      WHERE p.id = $1 AND p.is_public AND r.status <> 'rejected'`,
    [photoId],
  );
  return rows[0]?.image ?? null;
}
