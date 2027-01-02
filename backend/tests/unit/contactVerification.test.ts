import { afterEach, describe, expect, it, vi } from 'vitest';
import { normalizeVerificationTarget, VerificationCrypto } from '../../src/services/verification/verificationCrypto.js';
import {
  checkSevenSmsHealth,
  emailVerificationText,
  sendSevenSms,
  smsVerificationText,
} from '../../src/services/verification/verificationDelivery.js';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('verification helpers', () => {
  it('normalizes phone numbers and e-mail addresses', () => {
    expect(normalizeVerificationTarget('phone', '0905 123 456')).toBe('+421905123456');
    expect(normalizeVerificationTarget('phone', 'bad')).toBeNull();
    expect(normalizeVerificationTarget('email', '  Jana@Example.TEST ')).toBe('jana@example.test');
    expect(normalizeVerificationTarget('email', 'not-an-email')).toBeNull();
  });

  it('produces 6-digit codes and deterministic keyed digests', () => {
    const crypto = new VerificationCrypto('test-secret-key-for-unit-tests');
    const code = crypto.createCode();
    expect(code).toMatch(/^\d{6}$/);
    const intent = crypto.createIntentId();
    const target = crypto.targetDigest('phone', '+421905123456');
    expect(target.byteLength).toBe(32);
    expect(crypto.otpDigest(intent, target, code).equals(crypto.otpDigest(intent, target, code))).toBe(true);
    expect(crypto.otpDigest(intent, target, code).equals(crypto.otpDigest(intent, target, '000000'))).toBe(
      code === '000000',
    );
  });

  it('keeps SMS verification text pure ASCII/GSM-7 within one segment', () => {
    for (const locale of ['sk', 'en'] as const) {
      const text = smsVerificationText('482913', locale);
      expect(text).toContain('482913');
      expect(text.length).toBeLessThanOrEqual(160);
      expect(/^[\x20-\x7E]+$/.test(text)).toBe(true);
    }
    expect(emailVerificationText('482913', 'sk').text).toContain('482913');
    expect(emailVerificationText('482913', 'en').text).toContain('482913');
  });

  it('sends SMS through seven.io and rejects non-100 responses', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: '100' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: '900' }), { status: 200 }));

    await expect(
      sendSevenSms(
        { apiKey: 'test-key', from: 'Myslava', apiUrl: 'https://gateway.seven.io/api/sms' },
        { recipient: '+421905123456', code: '123456', locale: 'sk' },
      ),
    ).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledWith(
      'https://gateway.seven.io/api/sms',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ 'X-Api-Key': 'test-key' }),
      }),
    );

    await expect(
      sendSevenSms(
        { apiKey: 'test-key', from: 'Myslava', apiUrl: 'https://gateway.seven.io/api/sms' },
        { recipient: '+421905123456', code: '123456', locale: 'sk' },
      ),
    ).rejects.toThrow('SMS_GATEWAY_900');
  });

  it('checks seven.io gateway health via free /balance HTTP endpoint', async () => {
    const cfg = { apiKey: 'test-key', from: 'Myslava', apiUrl: 'https://gateway.seven.io/api/sms' };
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify({ amount: 0.5, currency: 'EUR' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ amount: 0, currency: 'EUR' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify('900'), { status: 200 }))
      .mockRejectedValueOnce(new TypeError('network down'));

    expect(await checkSevenSmsHealth(cfg)).toEqual({ works: true, balance: 0.5, currency: 'EUR', error: null });
    expect(await checkSevenSmsHealth(cfg)).toEqual({ works: false, balance: 0, currency: 'EUR', error: 'CREDIT' });
    expect(await checkSevenSmsHealth(cfg)).toEqual({ works: false, balance: null, currency: 'EUR', error: 'AUTH' });
    expect(await checkSevenSmsHealth(cfg)).toEqual({
      works: false,
      balance: null,
      currency: 'EUR',
      error: 'CONNECTION',
    });
  });
});
