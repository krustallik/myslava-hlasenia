import type { Pool, PoolClient } from 'pg';
import { inTransaction } from '../../db/transaction.js';
import {
  OTP_MAX_ATTEMPTS,
  OTP_MAX_SENDS,
  OTP_RESEND_COOLDOWN_SECONDS,
  OTP_TTL_SECONDS,
  type VerificationChannel,
} from './verificationCrypto.js';

const RATE_WINDOW_SECONDS = 60 * 60;

type RateScope =
  'send_email' | 'send_phone' | 'send_email_ip' | 'send_phone_ip' | 'verify_email' | 'verify_phone' | 'verify_ip';

const RATE_LIMITS: Record<RateScope, number> = {
  send_email: 3,
  send_phone: 3,
  send_email_ip: 15,
  send_phone_ip: 5,
  verify_email: 15,
  verify_phone: 15,
  verify_ip: 30,
};

export interface ChallengeInput {
  intentId: string;
  channel: VerificationChannel;
  targetDigest: Buffer;
  otpDigest: Buffer;
  ipDigest: Buffer;
}

export interface VerifyInput {
  intentId: string;
  channel: VerificationChannel;
  targetDigest: Buffer;
  ipDigest: Buffer;
  otpDigest: Buffer;
  verificationTokenDigest: Buffer;
}

export type CreateResult = 'created' | { status: 'rate_limited'; retryAfterSeconds: number };
export type ResendResult =
  | { status: 'sent' }
  | { status: 'rate_limited' | 'cooldown'; retryAfterSeconds: number }
  | { status: 'send_limit' | 'expired' | 'not_found' };

export type VerifyResult =
  | { status: 'verified'; expiresInSeconds: number }
  | { status: 'rate_limited'; retryAfterSeconds: number }
  | {
      status: 'invalid' | 'attempts_exhausted' | 'expired' | 'already_verified' | 'not_found';
      attemptsRemaining?: number;
    };

async function consumeRateLimit(client: PoolClient, scope: RateScope, keyDigest: Buffer): Promise<number | null> {
  const limit = RATE_LIMITS[scope];
  const { rows } = await client.query<{ attemptCount: number; retryAfter: number }>(
    `INSERT INTO contact_verification_rate_limits (scope, key_digest, window_started_at, attempt_count, updated_at)
     VALUES ($1, $2, clock_timestamp(), 1, clock_timestamp())
     ON CONFLICT (scope, key_digest) DO UPDATE
       SET window_started_at = CASE
             WHEN contact_verification_rate_limits.window_started_at + make_interval(secs => $3) <= clock_timestamp()
             THEN clock_timestamp()
             ELSE contact_verification_rate_limits.window_started_at
           END,
           attempt_count = CASE
             WHEN contact_verification_rate_limits.window_started_at + make_interval(secs => $3) <= clock_timestamp()
             THEN 1
             ELSE contact_verification_rate_limits.attempt_count + 1
           END,
           updated_at = clock_timestamp()
     RETURNING attempt_count AS "attemptCount",
               GREATEST(1, CEIL(EXTRACT(EPOCH FROM (window_started_at + make_interval(secs => $3) - clock_timestamp()))))::int AS "retryAfter"`,
    [scope, keyDigest, RATE_WINDOW_SECONDS],
  );
  return rows[0].attemptCount > limit ? rows[0].retryAfter : null;
}

async function checkSendLimits(
  client: PoolClient,
  channel: VerificationChannel,
  targetDigest: Buffer,
  ipDigest: Buffer,
): Promise<number | null> {
  const targetScope: RateScope = channel === 'email' ? 'send_email' : 'send_phone';
  const ipScope: RateScope = channel === 'email' ? 'send_email_ip' : 'send_phone_ip';
  const targetWait = await consumeRateLimit(client, targetScope, targetDigest);
  const ipWait = await consumeRateLimit(client, ipScope, ipDigest);
  if (targetWait === null && ipWait === null) return null;
  return Math.max(targetWait ?? 0, ipWait ?? 0);
}

export class VerificationStore {
  constructor(private readonly pool: Pool) {}

  async createChallenge(input: ChallengeInput): Promise<CreateResult> {
    return inTransaction(this.pool, async (client) => {
      const wait = await checkSendLimits(client, input.channel, input.targetDigest, input.ipDigest);
      if (wait !== null) return { status: 'rate_limited', retryAfterSeconds: wait };

      await client.query(
        `INSERT INTO contact_verification_challenges
           (intent_id, channel, target_digest, otp_digest, expires_at)
         VALUES ($1, $2, $3, $4, clock_timestamp() + make_interval(secs => $5))`,
        [input.intentId, input.channel, input.targetDigest, input.otpDigest, OTP_TTL_SECONDS],
      );
      return 'created';
    });
  }

  async resendChallenge(input: ChallengeInput): Promise<ResendResult> {
    return inTransaction(this.pool, async (client) => {
      const { rows } = await client.query<{
        sendCount: number;
        expired: boolean;
        verified: boolean;
        cooldownRemaining: number;
      }>(
        `SELECT send_count AS "sendCount",
                expires_at <= clock_timestamp() AS expired,
                verified_at IS NOT NULL AS verified,
                GREATEST(0, CEIL(EXTRACT(EPOCH FROM (last_sent_at + make_interval(secs => $4) - clock_timestamp()))))::int AS "cooldownRemaining"
           FROM contact_verification_challenges
          WHERE intent_id = $1 AND channel = $2 AND target_digest = $3
          FOR UPDATE`,
        [input.intentId, input.channel, input.targetDigest, OTP_RESEND_COOLDOWN_SECONDS],
      );
      const row = rows[0];
      if (!row || row.verified) return { status: 'not_found' };
      if (row.expired) return { status: 'expired' };
      if (row.sendCount >= OTP_MAX_SENDS) return { status: 'send_limit' };
      if (row.cooldownRemaining > 0) return { status: 'cooldown', retryAfterSeconds: row.cooldownRemaining };

      const wait = await checkSendLimits(client, input.channel, input.targetDigest, input.ipDigest);
      if (wait !== null) return { status: 'rate_limited', retryAfterSeconds: wait };

      await client.query(
        `UPDATE contact_verification_challenges
            SET otp_digest = $2,
                attempt_count = 0,
                send_count = send_count + 1,
                last_sent_at = clock_timestamp(),
                expires_at = clock_timestamp() + make_interval(secs => $3)
          WHERE intent_id = $1`,
        [input.intentId, input.otpDigest, OTP_TTL_SECONDS],
      );
      return { status: 'sent' };
    });
  }

  async deleteUndeliveredChallenge(intentId: string, otpDigest: Buffer): Promise<void> {
    await this.pool.query(
      `DELETE FROM contact_verification_challenges
        WHERE intent_id = $1 AND otp_digest = $2 AND verified_at IS NULL`,
      [intentId, otpDigest],
    );
  }

  async verifyChallenge(input: VerifyInput): Promise<VerifyResult> {
    return inTransaction(this.pool, async (client) => {
      const targetScope: RateScope = input.channel === 'email' ? 'verify_email' : 'verify_phone';
      const targetWait = await consumeRateLimit(client, targetScope, input.targetDigest);
      const ipWait = await consumeRateLimit(client, 'verify_ip', input.ipDigest);
      if (targetWait !== null || ipWait !== null) {
        return { status: 'rate_limited', retryAfterSeconds: Math.max(targetWait ?? 0, ipWait ?? 0) };
      }

      const { rows } = await client.query<{
        otpDigest: Buffer;
        attemptCount: number;
        expired: boolean;
        verified: boolean;
        expiresInSeconds: number;
      }>(
        `SELECT otp_digest AS "otpDigest",
                attempt_count AS "attemptCount",
                expires_at <= clock_timestamp() AS expired,
                verified_at IS NOT NULL AS verified,
                GREATEST(1, FLOOR(EXTRACT(EPOCH FROM (expires_at - clock_timestamp()))))::int AS "expiresInSeconds"
           FROM contact_verification_challenges
          WHERE intent_id = $1 AND channel = $2 AND target_digest = $3
          FOR UPDATE`,
        [input.intentId, input.channel, input.targetDigest],
      );
      const row = rows[0];
      if (!row) return { status: 'not_found' };
      if (row.verified) return { status: 'already_verified' };
      if (row.expired) return { status: 'expired' };
      if (row.attemptCount >= OTP_MAX_ATTEMPTS) return { status: 'attempts_exhausted' };

      if (!row.otpDigest.equals(input.otpDigest)) {
        const nextCount = row.attemptCount + 1;
        await client.query('UPDATE contact_verification_challenges SET attempt_count = $2 WHERE intent_id = $1', [
          input.intentId,
          nextCount,
        ]);
        if (nextCount >= OTP_MAX_ATTEMPTS) return { status: 'attempts_exhausted' };
        return { status: 'invalid', attemptsRemaining: OTP_MAX_ATTEMPTS - nextCount };
      }

      await client.query(
        `UPDATE contact_verification_challenges
            SET verified_at = clock_timestamp(),
                verification_token_digest = $2
          WHERE intent_id = $1`,
        [input.intentId, input.verificationTokenDigest],
      );
      return { status: 'verified', expiresInSeconds: row.expiresInSeconds };
    });
  }

  async consumeVerification(
    channel: VerificationChannel,
    intentId: string,
    targetDigest: Buffer,
    verificationTokenDigest: Buffer,
    client?: PoolClient,
  ): Promise<boolean> {
    const queryable = client ?? this.pool;
    const { rowCount } = await queryable.query(
      `UPDATE contact_verification_challenges
          SET consumed_at = clock_timestamp()
        WHERE intent_id = $1
          AND channel = $2
          AND target_digest = $3
          AND verification_token_digest = $4
          AND verified_at IS NOT NULL
          AND consumed_at IS NULL
          AND expires_at > clock_timestamp()`,
      [intentId, channel, targetDigest, verificationTokenDigest],
    );
    return (rowCount ?? 0) === 1;
  }

  async pruneExpired(): Promise<void> {
    await this.pool.query(
      `DELETE FROM contact_verification_challenges
        WHERE expires_at < clock_timestamp() - INTERVAL '1 hour'`,
    );
    await this.pool.query(
      `DELETE FROM contact_verification_rate_limits
        WHERE updated_at < clock_timestamp() - INTERVAL '2 days'`,
    );
    await this.pool.query(
      `DELETE FROM contact_verification_deliveries
        WHERE created_at < clock_timestamp() - INTERVAL '10 minutes'`,
    );
  }
}
