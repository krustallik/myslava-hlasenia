import { setTimeout as delay } from 'node:timers/promises';
import type { Pool } from 'pg';
import type { SmsConfig } from '../../config/sms.js';
import type { VerificationChannel } from './verificationCrypto.js';

export interface CodeDeliveryRequest {
  channel: VerificationChannel;
  recipient: string;
  code: string;
  locale: 'sk' | 'en';
}

export interface VerificationDeliveryAdapter {
  sendCode(request: CodeDeliveryRequest): Promise<void>;
}

const DELIVERY_POLL_MS = 150;
const DELIVERY_TIMEOUT_MS = 15_000;

/**
 * Pure GSM-7 (no diacritics) so every OTP fits into a single 160-character SMS segment.
 */
export function smsVerificationText(code: string, locale: 'sk' | 'en'): string {
  return locale === 'en'
    ? `Myslava report verification code: ${code}. Valid for 10 minutes.`
    : `Kod na overenie hlasenia Myslava: ${code}. Plati 10 minut.`;
}

export function emailVerificationText(code: string, locale: 'sk' | 'en'): { subject: string; text: string } {
  if (locale === 'en') {
    return {
      subject: `Verification code: ${code}`,
      text: `Your verification code for Myslava reports is: ${code}\n\nThe code is valid for 10 minutes. If you did not request it, you can ignore this message.`,
    };
  }
  return {
    subject: `Overovací kód: ${code}`,
    text: `Váš overovací kód pre Hlásenia Myslava je: ${code}\n\nKód platí 10 minút. Ak ste o kód nežiadali, túto správu môžete ignorovať.`,
  };
}

/** Sends one transactional OTP SMS through the seven.io EU gateway. */
export async function sendSevenSms(config: SmsConfig, request: Omit<CodeDeliveryRequest, 'channel'>): Promise<void> {
  const response = await fetch(config.apiUrl, {
    method: 'POST',
    headers: {
      'X-Api-Key': config.apiKey,
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      to: request.recipient,
      text: smsVerificationText(request.code, request.locale),
      from: config.from,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`SMS_HTTP_${response.status}`);
  const payload = (await response.json()) as { success?: string | number };
  if (String(payload.success) !== '100') {
    throw new Error(`SMS_GATEWAY_${String(payload.success ?? 'UNKNOWN')}`);
  }
}

export interface SmsHealthResult {
  works: boolean;
  balance: number | null;
  currency: string;
  error: string | null;
}

/**
 * Free HTTP health check against seven.io `/balance`: proves the API key is accepted and reads remaining credit.
 */
export async function checkSevenSmsHealth(config: SmsConfig): Promise<SmsHealthResult> {
  const balanceUrl = config.apiUrl.replace(/\/sms\/?$/, '/balance');
  try {
    const response = await fetch(balanceUrl, {
      method: 'GET',
      headers: { 'X-Api-Key': config.apiKey, Accept: 'application/json' },
      signal: AbortSignal.timeout(10_000),
    });
    if (response.status === 401 || response.status === 403) {
      return { works: false, balance: null, currency: 'EUR', error: 'AUTH' };
    }
    if (!response.ok) {
      return { works: false, balance: null, currency: 'EUR', error: `HTTP_${response.status}` };
    }
    const payload = (await response.json()) as { amount?: unknown; currency?: unknown } | string | number;
    if (typeof payload === 'object' && payload !== null && typeof payload.amount === 'number') {
      const currency = typeof payload.currency === 'string' && payload.currency ? payload.currency : 'EUR';
      if (payload.amount <= 0) {
        return { works: false, balance: payload.amount, currency, error: 'CREDIT' };
      }
      return { works: true, balance: payload.amount, currency, error: null };
    }
    if (String(payload) === '900') {
      return { works: false, balance: null, currency: 'EUR', error: 'AUTH' };
    }
    return { works: false, balance: null, currency: 'EUR', error: 'OTHER' };
  } catch {
    return { works: false, balance: null, currency: 'EUR', error: 'CONNECTION' };
  }
}

/**
 * Hands OTP delivery to the separate mailer worker through Postgres so the HTTP backend keeps zero internet access.
 */
export function createDatabaseDeliveryAdapter(pool: Pool): VerificationDeliveryAdapter {
  return {
    async sendCode({ channel, recipient, code, locale }: CodeDeliveryRequest): Promise<void> {
      const { rows } = await pool.query<{ id: string }>(
        `INSERT INTO contact_verification_deliveries (channel, recipient, code, locale)
         VALUES ($1, $2, $3, $4)
         RETURNING id`,
        [channel, recipient, code, locale],
      );
      const { id } = rows[0];
      await pool.query("NOTIFY verification_delivery, 'pending'");

      const deadline = Date.now() + DELIVERY_TIMEOUT_MS;
      try {
        while (Date.now() < deadline) {
          const check = await pool.query<{ status: 'pending' | 'sent' | 'failed'; error: string | null }>(
            'SELECT status, error FROM contact_verification_deliveries WHERE id = $1',
            [id],
          );
          const row = check.rows[0];
          if (!row) throw new Error('DELIVERY_MISSING');
          if (row.status === 'sent') return;
          if (row.status === 'failed') throw new Error(row.error || 'DELIVERY_FAILED');
          await delay(DELIVERY_POLL_MS);
        }
        throw new Error('DELIVERY_TIMEOUT');
      } finally {
        await pool.query('DELETE FROM contact_verification_deliveries WHERE id = $1', [id]).catch(() => undefined);
      }
    },
  };
}
