import type { PoolClient } from 'pg';
import { pool } from '../../db/pool.js';
import { inTransaction } from '../../db/transaction.js';
import { cleanText, MAX_TEXT_LENGTH } from '../../domain/reportInput.js';
import {
  isCategoryOf,
  isOneOf,
  REPORT_STATUSES,
  type ReportKind,
  type ReportStatus,
} from '../../domain/reportRules.js';
import { AppError } from '../../utils/AppError.js';
import { queueStatus } from '../emails/queueEmail.js';
import { recordEvent, type Actor, type ReportAction } from './events.js';
import { removePersonalData } from './personalData.js';

interface CurrentReport {
  kind: ReportKind;
  category: string;
  status: ReportStatus;
  version: number;
  description: string | null;
  description_public: boolean;
  public_note: string | null;
  internal_note: string | null;
  removed: boolean;
}

async function lockReport(client: PoolClient, id: number): Promise<CurrentReport> {
  const { rows } = await client.query<CurrentReport>(
    `SELECT kind, category, status, version, description, description_public, public_note, internal_note,
            personal_data_removed_at IS NOT NULL AS removed
       FROM reports WHERE id = $1 FOR UPDATE`,
    [id],
  );
  if (!rows[0]) throw new AppError(404, 'Hlásenie sa nenašlo');
  return rows[0];
}

function readNote(value: unknown, current: string | null): string | null {
  if (value === undefined) return current;
  const note = cleanText(value);
  if (note.length > MAX_TEXT_LENGTH) throw new AppError(400, `Text môže mať najviac ${MAX_TEXT_LENGTH} znakov`);
  return note || null;
}

/** Changes what the request names and leaves the rest. `version` is the one the administrator was looking at. */
export async function changeReport(id: number, body: Record<string, unknown>, actor: Actor): Promise<void> {
  await inTransaction(pool, async (client) => {
    const current = await lockReport(client, id);
    if (body.version !== current.version) {
      throw new AppError(409, 'Hlásenie medzitým zmenil niekto iný. Načítajte ho znova a zmenu zopakujte.', {
        code: 'REPORT_CHANGED',
      });
    }
    const next = {
      status: body.status ?? current.status,
      category: body.category ?? current.category,
      publicNote: readNote(body.publicNote, current.public_note),
      internalNote: readNote(body.internalNote, current.internal_note),
      descriptionPublic: body.descriptionPublic ?? current.description_public,
    };
    if (!isOneOf(REPORT_STATUSES, next.status)) throw new AppError(400, 'Neplatný stav hlásenia');
    if (!isCategoryOf(current.kind, next.category)) throw new AppError(400, 'Neplatný druh hlásenia');
    if (typeof next.descriptionPublic !== 'boolean' || (next.descriptionPublic && !current.description)) {
      throw new AppError(400, 'Hlásenie nemá text, ktorý by sa dal zverejniť');
    }
    if (current.removed && next.internalNote) {
      throw new AppError(409, 'Osobné údaje tohto hlásenia sú vymazané, interná poznámka sa už nedá pridať');
    }

    const actions: Array<[ReportAction, ReportStatus?]> = [];
    if (next.status !== current.status) actions.push(['status_changed', next.status]);
    if (next.category !== current.category) actions.push(['category_changed']);
    if (next.publicNote !== current.public_note) actions.push(['public_note_changed']);
    if (next.descriptionPublic !== current.description_public) {
      actions.push([next.descriptionPublic ? 'description_published' : 'description_hidden']);
    }
    if (!actions.length && next.internalNote === current.internal_note) return;

    await client.query(
      `UPDATE reports
          SET status = $2::varchar, category = $3, public_note = $4, internal_note = $5, description_public = $6,
              closed_at = CASE WHEN $2::varchar IN ('resolved', 'rejected') THEN COALESCE(closed_at, NOW()) END,
              version = version + 1
        WHERE id = $1`,
      [id, next.status, next.category, next.publicNote, next.internalNote, next.descriptionPublic],
    );
    for (const [action, status] of actions) await recordEvent(client, id, action, actor, status ?? null);
    if (next.status !== current.status) await queueStatus(client, id, next.status);
  });
}

export async function publishPhoto(id: number, photoId: string, isPublic: boolean, actor: Actor): Promise<void> {
  await inTransaction(pool, async (client) => {
    await lockReport(client, id);
    const { rowCount } = await client.query(
      'UPDATE report_photos SET is_public = $3 WHERE id = $1 AND report_id = $2 AND is_public <> $3',
      [photoId, id, isPublic],
    );
    if (rowCount) await recordEvent(client, id, isPublic ? 'photo_published' : 'photo_hidden', actor);
  });
}

async function logActivity(client: PoolClient, actor: Actor, action: string, id: number): Promise<void> {
  await client.query(
    `INSERT INTO admin_activity_logs (admin_id, actor_username_snapshot, action, entity_type, entity_id, details)
     VALUES ($1, $2, $3, 'report', $4, '{}'::jsonb)`,
    [actor.id, actor.username, action, id],
  );
}

/** At the request of the person who sent the report. */
export async function eraseReportPersonalData(id: number, actor: Actor): Promise<void> {
  await inTransaction(pool, async (client) => {
    await lockReport(client, id);
    await removePersonalData(client, id, 'admin', actor);
    await logActivity(client, actor, 'report_personal_data_removed', id);
  });
}

/** Spam and mistakes: the report disappears completely, only the note about it in the log stays. */
export async function deleteReport(id: number, actor: Actor): Promise<void> {
  await inTransaction(pool, async (client) => {
    await lockReport(client, id);
    await client.query('DELETE FROM reports WHERE id = $1', [id]);
    await logActivity(client, actor, 'report_deleted', id);
  });
}
