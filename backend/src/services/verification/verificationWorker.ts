import type { SmsConfig } from '../../config/sms.js';
import { pool } from '../../db/pool.js';
import { saveSetting } from '../appSettings.service.js';
import type { VerificationChannel } from './verificationCrypto.js';
import {
  checkSevenSmsHealth,
  emailVerificationText,
  sendSevenSms,
  type SmsHealthResult,
} from './verificationDelivery.js';
import { VerificationStore } from './verificationStore.js';

const SIGN_OF_LIFE_MS = 60_000;
const HEALTH_CHECK_MS = 5 * 60_000;
const PRUNE_EVERY_MS = 5 * 60_000;

interface PendingDelivery {
  id: string;
  channel: VerificationChannel;
  recipient: string | null;
  code: string | null;
  locale: 'sk' | 'en';
}

export interface VerificationWorkerOptions {
  sendEmail?: (address: string, content: { subject: string; text: string }) => Promise<void>;
  sms: SmsConfig | null;
}

/** Picks up pending OTP deliveries queued by the internet-isolated backend and sends them via SMTP or seven.io. */
export function createVerificationWorker({ sendEmail, sms }: VerificationWorkerOptions) {
  const store = new VerificationStore(pool);
  let lastHeartbeat = 0;
  let lastHealthCheck = 0;
  let lastPrune = 0;
  let smsHealth: SmsHealthResult = { works: false, balance: null, currency: 'EUR', error: null };

  async function persistSmsState(): Promise<void> {
    if (!sms) return;
    await saveSetting('sms', {
      works: smsHealth.works,
      from: sms.from,
      balance: smsHealth.balance,
      currency: smsHealth.currency,
      error: smsHealth.error,
    });
    lastHeartbeat = Date.now();
  }

  async function deliverOne(): Promise<boolean> {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query<PendingDelivery>(
        `SELECT id, channel, recipient, code, locale
           FROM contact_verification_deliveries
          WHERE status = 'pending'
          ORDER BY created_at
          LIMIT 1
          FOR UPDATE SKIP LOCKED`,
      );
      const item = rows[0];
      if (!item) {
        await client.query('ROLLBACK');
        return false;
      }

      try {
        if (!item.recipient || !item.code) throw new Error('DELIVERY_EMPTY');
        if (item.channel === 'email') {
          if (!sendEmail) throw new Error('EMAIL_NOT_CONFIGURED');
          await sendEmail(item.recipient, emailVerificationText(item.code, item.locale));
        } else {
          if (!sms) throw new Error('SMS_NOT_CONFIGURED');
          await sendSevenSms(sms, { recipient: item.recipient, code: item.code, locale: item.locale });
          // Refresh balance on next tick so the admin sees updated credit shortly after sending.
          lastHealthCheck = 0;
        }
        await client.query(
          `UPDATE contact_verification_deliveries
              SET status = 'sent', recipient = NULL, code = NULL, error = NULL, completed_at = clock_timestamp()
            WHERE id = $1`,
          [item.id],
        );
      } catch (error) {
        const message = error instanceof Error ? error.message.slice(0, 120) : 'DELIVERY_FAILED';
        if (item.channel === 'phone' && sms) {
          const code = message.includes('900') ? 'AUTH' : message.includes('500') ? 'CREDIT' : 'OTHER';
          smsHealth = { ...smsHealth, works: false, error: code };
          lastHealthCheck = 0;
        }
        await client.query(
          `UPDATE contact_verification_deliveries
              SET status = 'failed', recipient = NULL, code = NULL, error = $2, completed_at = clock_timestamp()
            WHERE id = $1`,
          [item.id, message],
        );
      }
      await client.query('COMMIT');
      return true;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  return {
    async deliverPending(): Promise<void> {
      while (await deliverOne());
    },
    async maintain(): Promise<void> {
      const now = Date.now();
      if (sms) {
        if (now - lastHealthCheck >= HEALTH_CHECK_MS) {
          smsHealth = await checkSevenSmsHealth(sms);
          lastHealthCheck = now;
          await persistSmsState();
        } else if (now - lastHeartbeat >= SIGN_OF_LIFE_MS) {
          await persistSmsState();
        }
      }
      if (now - lastPrune >= PRUNE_EVERY_MS) {
        await store.pruneExpired();
        lastPrune = now;
      }
    },
  };
}
