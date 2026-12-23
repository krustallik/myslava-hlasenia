import { pool } from '../../db/pool.js';
import { saveSetting } from '../appSettings.service.js';

export interface MailerState {
  works: boolean;
  from: string;
  /** Why the mailbox does not work, as a code. */
  error: string | null;
}

/** A sign of life of the process that sends letters: the site must not promise a letter nobody is going to send. */
export const MAILER_WORKS = `EXISTS (
  SELECT 1 FROM app_settings
   WHERE key = 'mailer' AND value->>'works' = 'true' AND updated_at > NOW() - INTERVAL '3 minutes')`;

/** Somebody has set up a mailbox and it has worked lately: letters may wait for it. */
export const MAILBOX_IS_SET_UP = `EXISTS (
  SELECT 1 FROM app_settings WHERE key = 'mailer' AND updated_at > NOW() - INTERVAL '7 days')`;

export const saveMailerState = (state: MailerState): Promise<void> => saveSetting('mailer', state);

/** What an administrator is told about the mailbox. */
type MailState =
  { state: 'off' } | { state: 'works'; from: string } | { state: 'broken'; from: string; reason: string };

/** The codes of a mail server say nothing to the office. */
const REASONS: Partial<Record<string, string>> = {
  EAUTH: 'login',
  ECONNECTION: 'connection',
  EDNS: 'connection',
  ESOCKET: 'connection',
  ETIMEDOUT: 'connection',
  ETLS: 'connection',
  EENVELOPE: 'sender',
};

export async function getMailState(): Promise<MailState> {
  const { rows } = await pool.query<{ value: MailerState; alive: boolean }>(
    `SELECT value, ${MAILER_WORKS} AS alive FROM app_settings WHERE key = 'mailer' AND ${MAILBOX_IS_SET_UP}`,
  );
  if (!rows[0]) return { state: 'off' };
  const { value, alive } = rows[0];
  const { works, from, error } = value;
  if (alive) return { state: 'works', from };
  // It worked the last time anybody heard of it, but its process says nothing any more.
  if (works) return { state: 'broken', from, reason: 'silent' };
  return { state: 'broken', from, reason: REASONS[error?.split(' ')[0] ?? ''] ?? 'other' };
}
