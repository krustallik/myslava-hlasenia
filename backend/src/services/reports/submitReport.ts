import { createHash } from 'node:crypto';
import type { PoolClient } from 'pg';
import { pool } from '../../db/pool.js';
import { inTransaction } from '../../db/transaction.js';
import { isInArea, type Position } from '../../domain/area.js';
import type { ReportInput } from '../../domain/reportInput.js';
import { AppError } from '../../utils/AppError.js';
import { recordEvent } from './events.js';
import { preparePhoto } from './photos.js';

export const hashToken = (token: string): Buffer => createHash('sha256').update(token).digest();

interface Place extends Position {
  lightPointId: number | null;
  inventoryNumber: string | null;
}

async function findPlace(client: PoolClient, { lightPointId, position }: ReportInput): Promise<Place> {
  if (position) {
    if (!isInArea(position)) {
      throw new AppError(422, 'The place is outside Myslava.', {
        code: 'REPORT_OUTSIDE_AREA',
        details: { field: 'place' },
      });
    }
    return { ...position, lightPointId: null, inventoryNumber: null };
  }
  // The lock keeps the lamp from being deleted before the report that points to it is written.
  const { rows } = await client.query<Position & { inventoryNumber: string }>(
    `SELECT inventory_number AS "inventoryNumber", ST_Y(geom) AS latitude, ST_X(geom) AS longitude
       FROM light_points WHERE id = $1 FOR KEY SHARE`,
    [lightPointId],
  );
  if (!rows[0]) {
    throw new AppError(404, 'The lamp no longer exists.', { code: 'REPORT_LAMP_UNKNOWN', details: { field: 'lamp' } });
  }
  return { ...rows[0], lightPointId };
}

export interface Receipt {
  number: number;
  /** The same form arrived before, usually because the first answer got lost on the way. */
  duplicate: boolean;
}

async function findEarlier(input: ReportInput): Promise<Receipt | null> {
  const { rows } = await pool.query<{ id: number; sameSender: boolean }>(
    `SELECT id, tracking_token_hash = $2 AS "sameSender" FROM reports WHERE submission_attempt_id = $1`,
    [input.attemptId, hashToken(input.trackingToken)],
  );
  if (!rows[0]) return null;
  if (!rows[0].sameSender) throw new AppError(409, 'This form was already used.', { code: 'REPORT_INVALID' });
  return { number: rows[0].id, duplicate: true };
}

const isTaken = (error: unknown) =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === '23505';

/** Stores the report, its photographs and the consent together, or nothing at all. */
export async function submitReport(input: ReportInput, uploads: readonly Buffer[]): Promise<Receipt> {
  const earlier = await findEarlier(input);
  if (earlier) return earlier;

  // Before the transaction: work with pictures takes seconds and must not hold a database connection.
  const photos = await Promise.all(uploads.map(preparePhoto));
  try {
    return await inTransaction(pool, async (client) => {
      const place = await findPlace(client, input);
      const { rows } = await client.query<{ id: number }>(
        `INSERT INTO reports
           (kind, category, light_point_id, inventory_number_snapshot, geom, description,
            contact_name, contact_phone, contact_email, consent_version, locale,
            submission_attempt_id, tracking_token_hash)
         VALUES ($1, $2, $3, $4, ST_SetSRID(ST_MakePoint($5, $6), 4326), $7, $8, $9, $10, $11, $12, $13, $14)
         RETURNING id`,
        [
          input.kind,
          input.category,
          place.lightPointId,
          place.inventoryNumber,
          place.longitude,
          place.latitude,
          input.description,
          input.contact.name,
          input.contact.phone,
          input.contact.email,
          input.consentVersion,
          input.locale,
          input.attemptId,
          hashToken(input.trackingToken),
        ],
      );
      const { id } = rows[0];
      for (const [index, photo] of photos.entries()) {
        await client.query(
          `INSERT INTO report_photos (report_id, position, width, height, image, thumbnail)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [id, index + 1, photo.width, photo.height, photo.image, photo.thumbnail],
        );
      }
      await recordEvent(client, id, 'submitted', null, 'new');
      return { number: id, duplicate: false };
    });
  } catch (error) {
    // The same form arrived twice at the same moment; the other request won.
    const winner = isTaken(error) ? await findEarlier(input) : null;
    if (winner) return winner;
    throw error;
  }
}
