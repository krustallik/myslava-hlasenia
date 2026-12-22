import type { PoolClient } from 'pg';
import { pool } from '../../db/pool.js';
import { inTransaction } from '../../db/transaction.js';
import { RETENTION_LIMIT_DAYS } from '../../domain/reportRules.js';
import { recordEvent, type Actor } from './events.js';

export type RemovedBy = 'retention' | 'resident' | 'admin';

/**
 * The one place where personal data is deleted. What stays is the bare fact on the map: what, where, when, solved or not.
 * After the retention time also the text and photographs the office made public stay; when a person asks, nothing does.
 */
export async function removePersonalData(
  client: PoolClient,
  reportId: number,
  removedBy: RemovedBy,
  actor: Actor | null = null,
): Promise<void> {
  const keepPublic = removedBy === 'retention';
  await client.query(
    `UPDATE reports
        SET contact_name = NULL, contact_email = NULL, contact_phone = NULL, internal_note = NULL,
            description = CASE WHEN $2 AND description_public THEN description END,
            description_public = $2 AND description_public,
            personal_data_removed_at = NOW(), personal_data_removed_by = $3, version = version + 1
      WHERE id = $1`,
    [reportId, keepPublic, removedBy],
  );
  await client.query('DELETE FROM report_photos WHERE report_id = $1 AND NOT ($2 AND is_public)', [
    reportId,
    keepPublic,
  ]);
  await recordEvent(client, reportId, 'personal_data_removed', actor);
}

/** Deletes personal data that is no longer needed. Runs by itself several times an hour. */
export async function applyRetention(retentionDays: number): Promise<number> {
  return inTransaction(pool, async (client) => {
    const { rows } = await client.query<{ id: number }>(
      `SELECT id FROM reports
        WHERE personal_data_removed_at IS NULL
          AND (closed_at < NOW() - $1 * INTERVAL '1 day' OR submitted_at < NOW() - $2 * INTERVAL '1 day')
        ORDER BY id LIMIT 500 FOR UPDATE SKIP LOCKED`,
      [retentionDays, RETENTION_LIMIT_DAYS],
    );
    for (const { id } of rows) await removePersonalData(client, id, 'retention');
    return rows.length;
  });
}
