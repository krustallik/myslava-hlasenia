import { describe, expect, it } from 'vitest';
import { pool } from '../../src/db/pool.js';
import { baseUrl, cleanUpAfterEachTest, jsonOf, signedIn, startApi } from '../support/apiServer.js';
import { reportForm } from '../support/reportForm.js';
import { databaseTestsEnabled } from '../support/testDatabase.js';

cleanUpAfterEachTest();

const submit = async (fields: Parameters<typeof reportForm>[0] = {}) =>
  (await fetch(`${baseUrl}/api/reports`, { method: 'POST', body: reportForm(fields) })).status;
const dataOf = async (answer: Promise<Response>) => (await jsonOf(answer)).data;

describe.skipIf(!databaseTestsEnabled)('the check of contacts', () => {
  it('always checks format and lets the office toggle OTP verification separately for phone and e-mail', async () => {
    const sent: Array<{ channel: string; recipient: string; code: string }> = [];
    await startApi({
      verificationDelivery: {
        async sendCode(request) {
          sent.push(request);
        },
      },
    });
    const { username, send } = await signedIn();
    const checks = async () => (await dataOf(fetch(`${baseUrl}/api/site`))).contactChecks;
    expect(await checks()).toEqual({ phone: false, email: false });
    // Format is always checked even when OTP verification is off.
    expect(await submit({ phone: undefined })).toBe(400);
    expect(await submit({ phone: 'cez susedu' })).toBe(400);
    expect(await submit({ email: 'nemám' })).toBe(400);
    expect(await submit()).toBe(201);

    for (const body of [undefined, {}, { phone: false }, { phone: 'no', email: true }, { phone: null, email: false }]) {
      expect((await send('PUT', '/settings/contact-checks', body)).status, JSON.stringify(body)).toBe(400);
    }
    expect(await checks()).toEqual({ phone: false, email: false });

    const emailOnly = { phone: false, email: true };
    expect(await dataOf(send('PUT', '/settings/contact-checks', emailOnly))).toEqual(emailOnly);
    expect(await checks()).toEqual(emailOnly);
    expect((await dataOf(send('GET', '/settings'))).contactChecks).toEqual(emailOnly);
    // Without OTP token, submission is refused.
    expect(await submit()).toBe(400);

    // Request and verify an e-mail OTP, then submit successfully.
    const req = await dataOf(
      fetch(`${baseUrl}/api/contact-verification/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel: 'email', target: 'obyvatel@example.test', locale: 'sk' }),
      }),
    );
    expect(sent).toHaveLength(1);
    const verified = await dataOf(
      fetch(`${baseUrl}/api/contact-verification/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel: 'email',
          target: 'obyvatel@example.test',
          intentId: req.intentId,
          code: sent[0].code,
        }),
      }),
    );
    expect(
      await submit({
        emailVerificationIntentId: req.intentId,
        emailVerificationToken: verified.verificationToken,
      }),
    ).toBe(201);

    // Turning on phone OTP requires an SMS code.
    await send('PUT', '/settings/contact-checks', { phone: true, email: false });
    expect(await submit()).toBe(400);

    const { rows: log } = await pool.query(
      `SELECT details FROM admin_activity_logs
        WHERE actor_username_snapshot = $1 AND action = 'contact_checks_changed' ORDER BY id`,
      [username],
    );
    expect(log.map(({ details }) => details)).toEqual([emailOnly, { phone: true, email: false }]);
  });

  it('returns 503 OTP_DELIVERY_FAILED when sending a verification code fails', async () => {
    await startApi({
      verificationDelivery: {
        async sendCode() {
          throw new Error('SMS_GATEWAY_DOWN');
        },
      },
    });
    const { send } = await signedIn();
    await send('PUT', '/settings/contact-checks', { phone: true, email: false });

    const response = await fetch(`${baseUrl}/api/contact-verification/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ channel: 'phone', target: '+421905123456', locale: 'sk' }),
    });
    expect(response.status).toBe(503);
    expect(await jsonOf(response)).toMatchObject({ success: false, code: 'OTP_DELIVERY_FAILED' });
  });
});

describe.skipIf(!databaseTestsEnabled)('the pages of an administrator', () => {
  it('are arranged for one account, and never hold anything the server does not know', async () => {
    await startApi();
    const [first, second] = [await signedIn(), await signedIn()];
    // The openings of the site stand on the start page only when somebody asks for them.
    const usual = { hidden: ['visits_month'], reportsView: 'list', lampsView: 'list' };
    const preferences = async ({ send }: typeof first) => (await dataOf(send('GET', '/auth/me'))).preferences;
    expect(await preferences(first)).toEqual(usual);

    const wanted = { hidden: ['import', 'weather', 'import', 5], reportsView: 'map', lampsView: 'globe', more: 'x' };
    const kept = { hidden: ['import'], reportsView: 'map', lampsView: 'list' };
    expect(await dataOf(first.send('PUT', '/settings/preferences', wanted))).toEqual(kept);
    expect(await preferences(first)).toEqual(kept);
    expect(await preferences(second)).toEqual(usual);
    expect((await pool.query('SELECT value FROM admin_preferences')).rows).toEqual([{ value: kept }]);
    const everything = { ...kept, hidden: [] };
    expect(await dataOf(first.send('PUT', '/settings/preferences', everything))).toEqual(everything);

    for (const body of [undefined, [], { hidden: 'import' }]) {
      expect(await dataOf(first.send('PUT', '/settings/preferences', body)), JSON.stringify(body)).toEqual(usual);
    }
    expect(await preferences(first)).toEqual(usual);
  });
});

describe.skipIf(!databaseTestsEnabled)('the mailbox', () => {
  const FROM = 'hlasenia@example.test';
  it.each([
    ['nobody has set it up', null, '0', { state: 'off' }],
    ['it works', { works: true, error: null }, '1 minute', { state: 'works', from: FROM }],
    ['it was given up long ago', { works: true, error: null }, '8 days', { state: 'off' }],
    ['its process stands still', { works: true, error: null }, '10 minutes', { reason: 'silent' }],
    ['it does not know the password', { works: false, error: 'EAUTH 535' }, '1 hour', { reason: 'login' }],
    ['its server cannot be reached', { works: false, error: 'ETIMEDOUT' }, '1 minute', { reason: 'connection' }],
    ['it may not send as this address', { works: false, error: 'EENVELOPE 553' }, '1 minute', { reason: 'sender' }],
    ['something else is wrong', { works: false, error: 'EPROTOCOL 421' }, '1 minute', { reason: 'other' }],
  ])('is described to the office: %s', async (_name, value, age, described) => {
    await startApi();
    const { send } = await signedIn();
    if (value) {
      await pool.query(
        "INSERT INTO app_settings (key, value, updated_at) VALUES ('mailer', $1::jsonb, NOW() - $2::interval)",
        [JSON.stringify({ ...value, from: FROM }), age],
      );
    }
    const expected = 'reason' in described ? { state: 'broken', from: FROM, ...described } : described;
    expect((await dataOf(send('GET', '/settings'))).mail).toEqual(expected);
    expect((await dataOf(send('GET', '/reports/overview'))).mail).toBe(expected.state);
  });
});
