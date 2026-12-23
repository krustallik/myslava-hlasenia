import { pool } from '../../db/pool.js';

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

export async function saveMailerState(state: MailerState): Promise<void> {
  await pool.query(
    `INSERT INTO app_settings (key, value, updated_at) VALUES ('mailer', $1::jsonb, NOW())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
    [JSON.stringify(state)],
  );
}
