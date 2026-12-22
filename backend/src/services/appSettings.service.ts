import { pool } from '../db/pool.js';
import { RETENTION_DAYS } from '../domain/reportRules.js';
import { AppError } from '../utils/AppError.js';

const RETENTION_KEY = 'personal_data_retention_days';

const isAllowed = (days: unknown): days is number =>
  Number.isInteger(days) && Number(days) >= RETENTION_DAYS.min && Number(days) <= RETENTION_DAYS.max;

/** How long personal data stays after a report is closed. */
export async function getRetentionDays(): Promise<number> {
  const { rows } = await pool.query<{ value: unknown }>('SELECT value FROM app_settings WHERE key = $1', [
    RETENTION_KEY,
  ]);
  return isAllowed(rows[0]?.value) ? rows[0].value : RETENTION_DAYS.default;
}

export async function setRetentionDays(days: unknown): Promise<number> {
  if (!isAllowed(days)) {
    throw new AppError(400, `Zadajte celý počet dní od ${RETENTION_DAYS.min} do ${RETENTION_DAYS.max}`);
  }
  await pool.query(
    `INSERT INTO app_settings (key, value, updated_at) VALUES ($1, $2::jsonb, NOW())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
    [RETENTION_KEY, JSON.stringify(days)],
  );
  return days;
}
