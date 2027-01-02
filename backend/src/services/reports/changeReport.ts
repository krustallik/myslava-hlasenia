import type { PoolClient } from 'pg';
import { pool } from '../../db/pool.js';
import { inTransaction } from '../../db/transaction.js';
import { cleanText, MAX_TEXT_LENGTH } from '../../domain/reportInput.js';
import { isOneOf, NEXT_STATUSES, OPEN_STATUSES, REPORT_STATUSES, type ReportStatus } from '../../domain/reportRules.js';
import { AppError } from '../../utils/AppError.js';
import { queueStatus } from '../emails/queueEmail.js';
import { recordEvent, type Actor, type ReportAction } from './events.js';
import { removePersonalData } from './personalData.js';

/** What the office works on. What happened, where and how to reach the resident stays as it arrived. */
interface Work {
  status: ReportStatus;
  publicNote: string | null;
  internalNote: string | null;
  descriptionPublic: boolean;
}

interface CurrentReport extends Work {
  id: number;
  version: number;
  description: string | null;
  removed: boolean;
}

/** Holds the reports until the end of the transaction, always in the order of their numbers. */
async function lockReports(client: PoolClient, where: string, id: number): Promise<CurrentReport[]> {
  const { rows } = await client.query<CurrentReport>(
    `SELECT id, status, version, description, description_public AS "descriptionPublic",
            public_note AS "publicNote", internal_note AS "internalNote",
            personal_data_removed_at IS NOT NULL AS removed
       FROM reports WHERE ${where} ORDER BY id FOR UPDATE`,
    [id],
  );
  return rows;
}

async function lockReport(client: PoolClient, id: number): Promise<CurrentReport> {
  const [report] = await lockReports(client, 'id = $1', id);
  if (!report) throw new AppError(404, 'Hlásenie sa nenašlo');
  return report;
}

const SAME_LAMP = 'light_point_id = (SELECT light_point_id FROM reports WHERE id = $1)';

function readNote(value: unknown, current: string | null): string | null {
  if (value === undefined) return current;
  const note = cleanText(value);
  if (note.length > MAX_TEXT_LENGTH) throw new AppError(400, `Text môže mať najviac ${MAX_TEXT_LENGTH} znakov`);
  return note || null;
}

function readWork(body: Record<string, unknown>, current: CurrentReport): Work {
  const { status = current.status, descriptionPublic = current.descriptionPublic } = body;
  const publicNote = readNote(body.publicNote, current.publicNote);
  const internalNote = readNote(body.internalNote, current.internalNote);
  if (!isOneOf(REPORT_STATUSES, status)) throw new AppError(400, 'Neplatný stav hlásenia');
  if (status !== current.status && !NEXT_STATUSES[current.status].includes(status)) {
    throw new AppError(400, 'Do tohto stavu sa hlásenie odtiaľto nedá presunúť');
  }
  // Those declined before a reason was needed can still be worked on.
  if (status === 'rejected' && !publicNote && (current.status !== 'rejected' || current.publicNote)) {
    throw new AppError(400, 'Napíšte obyvateľovi, prečo hlásenie zamietate.');
  }
  if (typeof descriptionPublic !== 'boolean' || (descriptionPublic && !current.description)) {
    throw new AppError(400, 'Hlásenie nemá text, ktorý by sa dal zverejniť');
  }
  if (current.removed && internalNote) {
    throw new AppError(409, 'Osobné údaje tohto hlásenia sú vymazané, interná poznámka sa už nedá pridať');
  }
  return { status, publicNote, internalNote, descriptionPublic };
}

async function saveWork(client: PoolClient, current: CurrentReport, next: Work, actor: Actor): Promise<void> {
  const actions: Array<[ReportAction, ReportStatus?]> = [];
  if (next.status !== current.status) actions.push(['status_changed', next.status]);
  if (next.publicNote !== current.publicNote) actions.push(['public_note_changed']);
  if (next.descriptionPublic !== current.descriptionPublic) {
    actions.push([next.descriptionPublic ? 'description_published' : 'description_hidden']);
  }
  if (!actions.length && next.internalNote === current.internalNote) return;

  const { id } = current;
  await client.query(
    `UPDATE reports
        SET status = $2::varchar, public_note = $3, internal_note = $4, description_public = $5,
            closed_at = CASE WHEN $2::varchar IN ('resolved', 'rejected') THEN COALESCE(closed_at, NOW()) END,
            version = version + 1
      WHERE id = $1`,
    [id, next.status, next.publicNote, next.internalNote, next.descriptionPublic],
  );
  for (const [action, status] of actions) await recordEvent(client, id, action, actor, status ?? null);
  if (next.status !== current.status) {
    await queueStatus(client, id, next.status);
    await logActivity(client, actor, 'report_status_changed', id, { from: current.status, to: next.status });
  }
  if (next.publicNote !== current.publicNote || next.internalNote !== current.internalNote) {
    await logActivity(client, actor, 'report_note_changed', id);
  }
  if (next.descriptionPublic !== current.descriptionPublic) {
    await logActivity(
      client,
      actor,
      next.descriptionPublic ? 'report_description_published' : 'report_description_hidden',
      id,
    );
  }
}

/**
 * Changes what the request names and leaves the rest. `version` is the one the administrator was looking at.
 * With `sameLamp` a solved report takes along the other open reports of its lamp, with the same words for the residents.
 */
export async function changeReport(id: number, body: Record<string, unknown>, actor: Actor): Promise<void> {
  await inTransaction(pool, async (client) => {
    const ofLamp = body.sameLamp === true ? await lockReports(client, SAME_LAMP, id) : [];
    const current = await lockReport(client, id);
    if (body.version !== current.version) {
      throw new AppError(409, 'Hlásenie medzitým zmenil niekto iný. Načítajte ho znova a zmenu zopakujte.', {
        code: 'REPORT_CHANGED',
      });
    }
    const next = readWork(body, current);
    await saveWork(client, current, next, actor);
    if (next.status !== 'resolved') return;
    for (const other of ofLamp.filter((report) => report.id !== id && isOneOf(OPEN_STATUSES, report.status))) {
      const publicNote = next.publicNote ?? other.publicNote;
      await saveWork(client, other, { ...other, status: 'resolved', publicNote }, actor);
    }
  });
}

export async function publishPhoto(id: number, photoId: string, isPublic: boolean, actor: Actor): Promise<void> {
  await inTransaction(pool, async (client) => {
    await lockReport(client, id);
    const { rows } = await client.query<{ is_public: boolean }>(
      'SELECT is_public FROM report_photos WHERE id = $1 AND report_id = $2 FOR UPDATE',
      [photoId, id],
    );
    if (!rows[0]) throw new AppError(404, 'Fotografia sa nenašla');
    if (rows[0].is_public === isPublic) return;
    await client.query('UPDATE report_photos SET is_public = $3 WHERE id = $1 AND report_id = $2', [
      photoId,
      id,
      isPublic,
    ]);
    await recordEvent(client, id, isPublic ? 'photo_published' : 'photo_hidden', actor);
    await logActivity(client, actor, isPublic ? 'report_photo_published' : 'report_photo_hidden', id, { photoId });
  });
}

async function logActivity(
  client: PoolClient,
  actor: Actor,
  action: string,
  id: number,
  details: Record<string, unknown> = {},
): Promise<void> {
  await client.query(
    `INSERT INTO admin_activity_logs (admin_id, actor_username_snapshot, action, entity_type, entity_id, details)
     VALUES ($1, $2, $3, 'report', $4, $5::jsonb)`,
    [actor.id, actor.username, action, id, JSON.stringify(details)],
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
