import type { PoolClient } from 'pg';
import {
  isVerificationCode,
  isVerificationIntentId,
  isVerificationToken,
  normalizeVerificationTarget,
  OTP_RESEND_COOLDOWN_SECONDS,
  OTP_TTL_SECONDS,
  VerificationCrypto,
  type VerificationChannel,
} from './verificationCrypto.js';
import type { VerificationDeliveryAdapter } from './verificationDelivery.js';
import type { VerificationStore } from './verificationStore.js';

export class ContactVerificationService {
  constructor(
    private readonly store: VerificationStore,
    private readonly delivery: VerificationDeliveryAdapter,
    private readonly crypto: VerificationCrypto,
  ) {}

  async requestCode(input: {
    channel: VerificationChannel;
    target: string;
    intentId?: string;
    ipAddress: string;
    locale: 'sk' | 'en';
  }): Promise<
    | { status: 'sent'; intentId: string; expiresInSeconds: number; retryAfterSeconds: number }
    | { status: 'rate_limited' | 'cooldown'; retryAfterSeconds: number }
    | { status: 'send_limit' | 'expired' | 'not_found' | 'delivery_failed' | 'invalid_target' }
  > {
    const normalized = normalizeVerificationTarget(input.channel, input.target);
    if (!normalized) return { status: 'invalid_target' };
    if (input.intentId !== undefined && !isVerificationIntentId(input.intentId)) return { status: 'not_found' };

    const intentId = input.intentId ?? this.crypto.createIntentId();
    const targetDigest = this.crypto.targetDigest(input.channel, normalized);
    const code = this.crypto.createCode();
    const otpDigest = this.crypto.otpDigest(intentId, targetDigest, code);
    const challenge = {
      intentId,
      channel: input.channel,
      targetDigest,
      otpDigest,
      ipDigest: this.crypto.ipDigest(input.ipAddress),
    };

    if (input.intentId) {
      const resend = await this.store.resendChallenge(challenge);
      if (resend.status !== 'sent') return resend;
    } else {
      const created = await this.store.createChallenge(challenge);
      if (created !== 'created') return created;
    }

    try {
      await this.delivery.sendCode({ channel: input.channel, recipient: normalized, code, locale: input.locale });
    } catch {
      await this.store.deleteUndeliveredChallenge(intentId, otpDigest).catch(() => undefined);
      return { status: 'delivery_failed' };
    }

    return {
      status: 'sent',
      intentId,
      expiresInSeconds: OTP_TTL_SECONDS,
      retryAfterSeconds: OTP_RESEND_COOLDOWN_SECONDS,
    };
  }

  async verifyCode(input: {
    channel: VerificationChannel;
    intentId: string;
    target: string;
    code: string;
    ipAddress: string;
  }): Promise<
    | { status: 'verified'; verificationToken: string; expiresInSeconds: number }
    | { status: 'rate_limited'; retryAfterSeconds: number }
    | {
        status: 'invalid' | 'attempts_exhausted' | 'expired' | 'already_verified' | 'not_found' | 'invalid_target';
        attemptsRemaining?: number;
      }
  > {
    const normalized = normalizeVerificationTarget(input.channel, input.target);
    if (!normalized) return { status: 'invalid_target' };
    if (!isVerificationIntentId(input.intentId)) return { status: 'not_found' };
    if (!isVerificationCode(input.code)) return { status: 'invalid' };

    const targetDigest = this.crypto.targetDigest(input.channel, normalized);
    const verificationToken = this.crypto.createVerificationToken();
    const result = await this.store.verifyChallenge({
      intentId: input.intentId,
      channel: input.channel,
      targetDigest,
      ipDigest: this.crypto.ipDigest(input.ipAddress),
      otpDigest: this.crypto.otpDigest(input.intentId, targetDigest, input.code),
      verificationTokenDigest: this.crypto.verificationTokenDigest(input.intentId, targetDigest, verificationToken),
    });
    return result.status === 'verified'
      ? { status: 'verified', verificationToken, expiresInSeconds: result.expiresInSeconds }
      : result;
  }

  async consumeVerification(
    input: {
      channel: VerificationChannel;
      target: string;
      intentId: string;
      verificationToken: string;
    },
    client?: PoolClient,
  ): Promise<boolean> {
    const normalized = normalizeVerificationTarget(input.channel, input.target);
    if (!normalized || !isVerificationIntentId(input.intentId) || !isVerificationToken(input.verificationToken)) {
      return false;
    }
    const targetDigest = this.crypto.targetDigest(input.channel, normalized);
    return this.store.consumeVerification(
      input.channel,
      input.intentId,
      targetDigest,
      this.crypto.verificationTokenDigest(input.intentId, targetDigest, input.verificationToken),
      client,
    );
  }
}
