import { pool } from '../db/pool.js';
import type { ContactChecks } from '../domain/reportInput.js';
import { RETENTION_DAYS } from '../domain/reportRules.js';
import { AppError } from '../utils/AppError.js';

type SettingKey = 'personal_data_retention_days' | 'contact_checks' | 'mailer' | 'sms';

async function readSetting(key: SettingKey): Promise<unknown> {
  const { rows } = await pool.query<{ value: unknown }>('SELECT value FROM app_settings WHERE key = $1', [key]);
  return rows[0]?.value;
}

export async function saveSetting(key: SettingKey, value: unknown): Promise<void> {
  await pool.query(
    `INSERT INTO app_settings (key, value, updated_at) VALUES ($1, $2::jsonb, NOW())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
    [key, JSON.stringify(value)],
  );
}

const isRetention = (days: unknown): days is number =>
  Number.isInteger(days) && Number(days) >= RETENTION_DAYS.min && Number(days) <= RETENTION_DAYS.max;

/** How long personal data stays after a report is closed. */
export async function getRetentionDays(): Promise<number> {
  const days = await readSetting('personal_data_retention_days');
  return isRetention(days) ? days : RETENTION_DAYS.default;
}

export async function setRetentionDays(days: unknown): Promise<number> {
  if (!isRetention(days)) {
    throw new AppError(400, `Zadajte celý počet dní od ${RETENTION_DAYS.min} do ${RETENTION_DAYS.max}`);
  }
  await saveSetting('personal_data_retention_days', days);
  return days;
}

function readChecks(value: unknown): ContactChecks | null {
  const { phone, email } = Object(value) as Partial<Record<keyof ContactChecks, unknown>>;
  return typeof phone === 'boolean' && typeof email === 'boolean' ? { phone, email } : null;
}

/** Which contacts require one-time code verification (format is always checked). */
export const getContactChecks = async (): Promise<ContactChecks> =>
  readChecks(await readSetting('contact_checks')) ?? { phone: false, email: false };

export async function setContactChecks(value: unknown): Promise<ContactChecks> {
  const checks = readChecks(value);
  if (!checks) throw new AppError(400, 'Neplatné nastavenie formulára');
  await saveSetting('contact_checks', checks);
  return checks;
}

export type SmsGatewayState =
  | { state: 'off' }
  | { state: 'works'; from: string; balance: number | null; currency: string }
  | { state: 'broken'; from: string; reason: string };

interface StoredSmsState {
  works?: boolean;
  from?: string;
  balance?: number | null;
  currency?: string;
  error?: string | null;
}

const SMS_REASONS: Partial<Record<string, string>> = {
  AUTH: 'auth',
  CREDIT: 'credit',
  CONNECTION: 'connection',
};

/** Whether the SMS verification gateway is configured, reachable via HTTP balance check, and alive on the worker. */
export async function getSmsState(): Promise<SmsGatewayState> {
  const { rows } = await pool.query<{ value: StoredSmsState; alive: boolean }>(
    `SELECT value, updated_at > NOW() - INTERVAL '3 minutes' AS alive
       FROM app_settings
      WHERE key = 'sms' AND updated_at > NOW() - INTERVAL '7 days'`,
  );
  if (!rows[0]) return { state: 'off' };
  const { value, alive } = rows[0];
  const from = value.from || 'Myslava';
  if (alive && value.works) {
    return {
      state: 'works',
      from,
      balance: typeof value.balance === 'number' ? value.balance : null,
      currency: value.currency || 'EUR',
    };
  }
  if (value.works) return { state: 'broken', from, reason: 'silent' };
  return { state: 'broken', from, reason: SMS_REASONS[value.error ?? ''] ?? 'other' };
}
