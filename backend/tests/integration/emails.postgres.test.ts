import { describe, expect, it } from 'vitest';
import type { MailConfig } from '../../src/config/mail.js';
import { pool } from '../../src/db/pool.js';
import { createMailer } from '../../src/services/emails/mailer.js';
import { baseUrl, cleanUpAfterEachTest, jsonOf, signedIn, startApi } from '../support/apiServer.js';
import { reportForm } from '../support/reportForm.js';
import { startSmtpServer } from '../support/smtpServer.js';
import { databaseTestsEnabled } from '../support/testDatabase.js';

cleanUpAfterEachTest();

/** The API, a mail server and the process that carries letters from one to the other. */
async function startAll(change: Partial<MailConfig> = {}) {
  await startApi();
  const server = await startSmtpServer();
  const mailer = createMailer({
    host: '127.0.0.1',
    port: server.port,
    encrypted: false,
    login: { user: 'hlasenia@example.test', pass: 'synthetic-mailbox-password' },
    from: 'hlasenia@example.test',
    site: 'https://hlasenia.example.test',
    ...change,
  });
  await mailer.work();
  return { ...server, work: () => mailer.work() };
}

const report = async (fields: Parameters<typeof reportForm>[0] = {}): Promise<{ number: number; token: string }> =>
  (await jsonOf(fetch(`${baseUrl}/api/reports`, { method: 'POST', body: reportForm(fields) }))).data;
const myReport = async (token: string) =>
  (await jsonOf(fetch(`${baseUrl}/api/my-report`, { headers: { 'x-report-token': token } }))).data;
const queue = async () =>
  (
    await pool.query<Record<string, unknown>>(
      `SELECT kind, attempts, error, sent_at IS NOT NULL AS sent, failed_at IS NOT NULL AS failed,
              next_attempt_at > NOW() AS later FROM report_emails ORDER BY id`,
    )
  ).rows;
const timePasses = () => pool.query('UPDATE report_emails SET next_attempt_at = NOW()');

describe.skipIf(!databaseTestsEnabled)('letters to residents', () => {
  it('bring the private link, and only the link opens the report', async () => {
    const { letters, work } = await startAll();
    const { number, token } = await report({ email: 'jana@example.test', description: 'Tajný opis' });
    expect((await myReport(token)).linkEmailed).toBe(true);
    await work();
    await work();
    expect(letters).toHaveLength(1);
    const [{ to, source }] = letters;
    expect(to).toBe('jana@example.test');
    expect(source).toContain('To: jana@example.test');
    expect(source).toContain('hlasenia@example.test');
    expect(source).toContain('Auto-Submitted: auto-generated');
    const [, inLetter] = /https:\/\/hlasenia\.example\.test\/moje#([\w-]{43})/.exec(source)!;
    expect(inLetter).toBe(token);
    expect(await myReport(inLetter)).toMatchObject({ number, linkEmailed: true });
    // A stranger may have typed the address, so the letter never repeats what somebody wrote in the form.
    expect(source).not.toMatch(/Tajný opis|Obyvate|905123/);
    // Only the hash of the secret is stored.
    expect(JSON.stringify((await pool.query('SELECT * FROM reports')).rows)).not.toContain(token);
  });

  it('announce the end of the work with the words of the office', async () => {
    const { letters, work } = await startAll();
    const { send } = await signedIn();
    const { number } = await report({ locale: 'en' });
    await send('PATCH', `/reports/${number}`, { version: 1, status: 'in_progress' });
    await work();
    expect(letters).toHaveLength(1);
    await send('PATCH', `/reports/${number}`, { version: 2, status: 'resolved', publicNote: 'Odviezli sme to.' });
    await work();
    await send('PATCH', `/reports/${number}`, { version: 3, internalNote: 'Hotovo' });
    await work();
    expect(letters).toHaveLength(2);
    expect(letters[1].source).toContain('Odviezli sme to.');
    expect(letters[1].source).toMatch(/Your report no\. \d+ has been solved/);
    expect((await queue()).map(({ kind, sent }) => [kind, sent])).toEqual([
      ['received', true],
      ['resolved', true],
    ]);
  });

  it('are shown to the office: whether one can leave, and what became of those before', async () => {
    const { answers, work } = await startAll();
    const { send } = await signedIn();
    const detail = async (id: number) => (await jsonOf(send('GET', `/reports/${id}`))).data;
    const { number, token } = await report();
    expect(await detail(number)).toMatchObject({ mail: 'ready', emails: [{ kind: 'received', state: 'waiting' }] });
    await work();
    answers.RCPT = '550 No such user <obyvatel@example.test>';
    await send('PATCH', `/reports/${number}`, { version: 1, status: 'resolved' });
    await work();
    const { emails } = await detail(number);
    expect(emails).toMatchObject([
      { kind: 'received', state: 'sent', error: null },
      { kind: 'resolved', state: 'failed', error: 'EENVELOPE 550' },
    ]);
    expect(emails[0].at).toEqual(expect.any(String));

    await fetch(`${baseUrl}/api/my-report/personal-data`, { method: 'DELETE', headers: { 'x-report-token': token } });
    expect((await detail(number)).mail).toBe('no_address');
    await pool.query("DELETE FROM app_settings WHERE key = 'mailer'");
    expect(await detail((await report()).number)).toMatchObject({ mail: 'no_mailbox', emails: [] });
  });

  it('do not announce what the office took back before they left', async () => {
    const { letters, work } = await startAll();
    const { send } = await signedIn();
    const { number } = await report();
    await work();
    await send('PATCH', `/reports/${number}`, { version: 1, status: 'resolved' });
    await send('PATCH', `/reports/${number}`, { version: 2, status: 'in_progress' });
    await work();
    expect(letters).toHaveLength(1);
    expect(await queue()).toHaveLength(1);
  });

  it('never reach somebody who has withdrawn the consent', async () => {
    const { letters, work } = await startAll();
    const { token } = await report();
    await fetch(`${baseUrl}/api/my-report/personal-data`, { method: 'DELETE', headers: { 'x-report-token': token } });
    await work();
    expect(letters).toEqual([]);
    expect(await queue()).toEqual([]);
  });

  it('are given up when the address does not exist, and tried again when the server is only busy', async () => {
    const { letters, answers, work } = await startAll();
    const { token } = await report();
    answers.RCPT = '550 No such user <obyvatel@example.test>';
    await work();
    expect(await queue()).toMatchObject([{ failed: true, error: 'EENVELOPE 550' }]);
    // The page of the sender then offers the link itself.
    expect((await myReport(token)).linkEmailed).toBe(false);

    await pool.query('DELETE FROM report_emails');
    await report();
    answers.RCPT = '451 Come later';
    await work();
    expect(await queue()).toMatchObject([{ sent: false, failed: false, attempts: 1, later: true }]);
    await work();
    expect(await queue()).toMatchObject([{ attempts: 1 }]);
    answers.RCPT = '250 OK';
    await timePasses();
    await work();
    expect(letters).toHaveLength(1);
    expect(await queue()).toMatchObject([{ sent: true, error: null }]);
  });

  it('stop after a day of refusals', async () => {
    const { answers, work } = await startAll();
    await report();
    answers.TEXT = '452 Mailbox full';
    for (let attempt = 0; attempt < 12; attempt += 1) {
      await timePasses();
      await work();
    }
    expect(await queue()).toMatchObject([{ failed: true, attempts: 12, error: 'EMESSAGE 452' }]);
  });

  it('wait, without losing an attempt, while the mailbox itself does not work', async () => {
    const { letters, answers, work } = await startAll();
    const first = await report();
    answers.AUTH = '535 Wrong password';
    expect(await work()).toBe('EAUTH 535');
    expect(await queue()).toMatchObject([{ attempts: 0, sent: false, failed: false, later: false }]);
    // Until it is repaired nobody is promised a letter, but the letters are kept.
    expect((await myReport(first.token)).linkEmailed).toBe(false);
    expect((await myReport((await report()).token)).linkEmailed).toBe(false);
    answers.AUTH = '235 Welcome';
    expect(await work()).toBeNull();
    expect(letters).toHaveLength(2);
    expect((await myReport(first.token)).linkEmailed).toBe(true);
  });

  it('never send the password over a connection that is not encrypted', async () => {
    const { heard, letters, work } = await startAll({ encrypted: true });
    await report();
    expect(await work()).toBe('ETLS 502');
    expect(letters).toEqual([]);
    expect(heard).toContain('EHLO');
    expect(heard).not.toContain('AUTH');
  });

  it('cannot be used to flood a stranger', async () => {
    const { letters, work } = await startAll();
    const receipts: Array<{ token: string }> = [];
    for (let index = 0; index < 11; index += 1) {
      receipts.push(await report({ email: index % 2 ? 'Jana@Example.test' : 'jana@example.test' }));
    }
    await work();
    expect(letters).toHaveLength(10);
    expect((await myReport(receipts[10].token)).linkEmailed).toBe(false);
  });

  it('cannot turn the mailbox into a sender of spam: a day has a limit for all addresses together', async () => {
    const { letters, work } = await startAll();
    const { send } = await signedIn();
    const { number } = await report();
    await pool.query(
      "INSERT INTO report_emails (report_id, kind, sent_at) SELECT $1, 'received', NOW() FROM generate_series(1, 198)",
      [number],
    );
    expect((await myReport((await report({ email: 'jana@example.test' })).token)).linkEmailed).toBe(true);
    // The page of the next one offers the link itself, and the end of the work is still announced.
    const { number: later, token } = await report({ email: 'peter@example.test' });
    expect((await myReport(token)).linkEmailed).toBe(false);
    await send('PATCH', `/reports/${later}`, { version: 1, status: 'resolved' });
    await work();
    expect(letters.map(({ to }) => to)).toEqual(['obyvatel@example.test', 'jana@example.test', 'peter@example.test']);
    await pool.query("UPDATE report_emails SET created_at = NOW() - INTERVAL '25 hours'");
    expect((await myReport((await report({ email: 'eva@example.test' })).token)).linkEmailed).toBe(true);
  });

  it('do not arrive after a week, when nobody expects them any more', async () => {
    const { letters, work } = await startAll();
    const { token } = await report();
    await pool.query("UPDATE report_emails SET created_at = NOW() - INTERVAL '8 days'");
    await work();
    expect(letters).toEqual([]);
    expect(await queue()).toMatchObject([{ failed: true, error: 'LATE' }]);
    expect((await myReport(token)).linkEmailed).toBe(false);
  });

  it('are not promised to somebody who has given no address, when the office does not ask for one', async () => {
    const { work } = await startAll();
    const { send } = await signedIn();
    await send('PUT', '/settings/contact-checks', { phone: true, email: false });
    for (const email of ['nemám', undefined]) {
      const { number, token } = await report({ email });
      expect((await myReport(token)).linkEmailed).toBe(false);
      await send('PATCH', `/reports/${number}`, { version: 1, status: 'resolved' });
      expect((await jsonOf(send('GET', `/reports/${number}`))).data).toMatchObject({ mail: 'no_address', emails: [] });
    }
    expect(await queue()).toEqual([]);
    expect(await work()).toBeNull();
  });

  it('are not promised or stored where nobody has set up a mailbox', async () => {
    await startApi();
    const { token } = await report();
    expect((await myReport(token)).linkEmailed).toBe(false);
    expect(await queue()).toEqual([]);
  });
});
