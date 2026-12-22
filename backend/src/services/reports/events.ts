import type { PoolClient } from 'pg';
import type { ReportStatus } from '../../domain/reportRules.js';

export type ReportAction =
  | 'submitted'
  | 'status_changed'
  | 'category_changed'
  | 'public_note_changed'
  | 'description_published'
  | 'description_hidden'
  | 'photo_published'
  | 'photo_hidden'
  | 'personal_data_removed';

export interface Actor {
  id: number;
  username: string;
}

/** `actor` is null for the resident and for the automatic clean-up. */
export async function recordEvent(
  client: Pick<PoolClient, 'query'>,
  reportId: number,
  action: ReportAction,
  actor: Actor | null,
  status: ReportStatus | null = null,
): Promise<void> {
  await client.query(
    `INSERT INTO report_events (report_id, action, status, actor_admin_id, actor_username_snapshot)
     VALUES ($1, $2, $3, $4, $5)`,
    [reportId, action, status, actor?.id ?? null, actor?.username ?? null],
  );
}
