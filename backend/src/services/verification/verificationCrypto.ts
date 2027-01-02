import { createHmac, randomBytes, randomInt, randomUUID } from 'node:crypto';
import { isEmail, normalizePhone } from '../../domain/reportInput.js';

export type VerificationChannel = 'email' | 'phone';

export const OTP_TTL_SECONDS = 10 * 60;
export const OTP_RESEND_COOLDOWN_SECONDS = 60;
export const OTP_MAX_SENDS = 3;
export const OTP_MAX_ATTEMPTS = 5;

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const CODE_PATTERN = /^\d{6}$/;

export const isVerificationIntentId = (value: unknown): value is string =>
  typeof value === 'string' && UUID_V4.test(value);

export const isVerificationToken = (value: unknown): value is string =>
  typeof value === 'string' && TOKEN_PATTERN.test(value);

export const isVerificationCode = (value: unknown): value is string =>
  typeof value === 'string' && CODE_PATTERN.test(value);

/** Normalizes an e-mail address or phone number for verification, or returns null when invalid. */
export function normalizeVerificationTarget(channel: VerificationChannel, value: unknown): string | null {
  if (typeof value !== 'string') return null;
  if (channel === 'phone') return normalizePhone(value);
  const trimmed = value.trim();
  return isEmail(trimmed) ? trimmed.toLowerCase() : null;
}

export class VerificationCrypto {
  constructor(private readonly secret: string) {}

  private digest(domain: string, value: string | Buffer): Buffer {
    return createHmac('sha256', this.secret).update(domain).update(':').update(value).digest();
  }

  createIntentId(): string {
    return randomUUID();
  }

  createCode(): string {
    return String(randomInt(0, 1_000_000)).padStart(6, '0');
  }

  createVerificationToken(): string {
    return randomBytes(32).toString('base64url');
  }

  targetDigest(channel: VerificationChannel, normalizedTarget: string): Buffer {
    return this.digest(`contact-verification:target:${channel}`, normalizedTarget);
  }

  ipDigest(ipAddress: string): Buffer {
    return this.digest('contact-verification:ip', ipAddress || 'unknown');
  }

  otpDigest(intentId: string, targetDigest: Buffer, code: string): Buffer {
    return this.digest(`contact-verification:otp:${intentId}`, Buffer.concat([targetDigest, Buffer.from(`:${code}`)]));
  }

  verificationTokenDigest(intentId: string, targetDigest: Buffer, token: string): Buffer {
    return this.digest(
      `contact-verification:token:${intentId}`,
      Buffer.concat([targetDigest, Buffer.from(`:${token}`)]),
    );
  }
}
