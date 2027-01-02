import { createTransport } from 'nodemailer';
import type { MailConfig } from '../../config/mail.js';
import { pool } from '../../db/pool.js';
import { isEmail } from '../../domain/reportInput.js';
import { hashToken, linkToken } from '../reports/privateLink.js';
import { emailText, type EmailFacts } from './emailText.js';
import { saveMailerState, type MailerState } from './mailerState.js';

/** With the pauses between them they last a little over a day. */
const MAX_ATTEMPTS = 12;
const SIGN_OF_LIFE_MS = 60_000;

/** After a longer outage "we have received your report" would only confuse people. */
const forgetLate = () =>
  pool.query(
    `UPDATE report_emails SET failed_at = NOW(), error = 'LATE'
      WHERE sent_at IS NULL AND failed_at IS NULL AND created_at < NOW() - INTERVAL '7 days'`,
  );

interface WaitingEmail extends Omit<EmailFacts, 'link'> {
  id: string;
  attempts: number;
  address: string | null;
  attemptId: string;
  tokenHash: Buffer;
}

/** Takes the letter that has waited longest and, in case this attempt fails, sets the time of the next one. */
async function takeNext(): Promise<WaitingEmail | undefined> {
  const { rows } = await pool.query<WaitingEmail>(
    `UPDATE report_emails e
        SET attempts = attempts + 1, next_attempt_at = NOW() + LEAST(POWER(2, attempts), 360) * INTERVAL '1 minute'
       FROM reports r
      WHERE r.id = e.report_id AND e.id = (
              SELECT id FROM report_emails
               WHERE sent_at IS NULL AND failed_at IS NULL AND next_attempt_at <= NOW()
               ORDER BY next_attempt_at, id LIMIT 1 FOR UPDATE SKIP LOCKED)
      RETURNING e.id, e.kind, e.attempts, r.id AS number, r.locale, r.inventory_number_snapshot AS lamp,
                r.public_note AS "officeNote", r.contact_email AS address,
                r.submission_attempt_id AS "attemptId", r.tracking_token_hash AS "tokenHash"`,
  );
  return rows[0];
}

/** A report from before a change of the secret of the server has a link nobody can make again. */
function privateLink(site: string, { attemptId, tokenHash }: WaitingEmail): string | null {
  const token = linkToken(attemptId);
  return hashToken(token).equals(tokenHash) ? `${site}/moje#${token}` : null;
}

interface SmtpError {
  code?: string;
  command?: string;
  responseCode?: number;
}
const codeOf = ({ code = 'UNKNOWN', responseCode }: SmtpError) => [code, responseCode].filter(Boolean).join(' ');

/** The server refused this letter or its reader. Any other trouble concerns the mailbox and so every letter. */
const isAboutLetter = ({ code, command }: SmtpError) =>
  (code === 'EENVELOPE' || code === 'EMESSAGE') && command !== 'MAIL FROM';

/** Carries letters from the database to the mail server. Only this process knows the password of the mailbox. */
export function createMailer(mail: MailConfig) {
  const transport = createTransport({
    host: mail.host,
    port: mail.port,
    secure: mail.encrypted && mail.port === 465,
    requireTLS: mail.encrypted,
    auth: mail.login,
    connectionTimeout: 20_000,
    greetingTimeout: 20_000,
    socketTimeout: 30_000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  const send = (address: string, content: { subject: string; text: string; html?: string }) =>
    transport.sendMail({
      from: { name: 'Hlásenia Myslava', address: mail.from },
      to: { name: '', address },
      ...content,
      textEncoding: 'quoted-printable',
      // Answering machines do not reply to a machine.
      headers: { 'Auto-Submitted': 'auto-generated', 'X-Auto-Response-Suppress': 'All' },
    });

  async function sendNext(): Promise<boolean> {
    const email = await takeNext();
    if (!email) return false;
    const finish = (change: string, ...values: unknown[]) => pool.query(change, [email.id, ...values]);
    if (!isEmail(email.address)) {
      await finish('DELETE FROM report_emails WHERE id = $1');
      return true;
    }
    try {
      await send(email.address, emailText({ ...email, link: privateLink(mail.site, email) }));
      await finish('UPDATE report_emails SET sent_at = NOW(), error = NULL WHERE id = $1');
    } catch (error) {
      const problem = error as SmtpError;
      if (!isAboutLetter(problem)) {
        await finish('UPDATE report_emails SET attempts = attempts - 1, next_attempt_at = NOW() WHERE id = $1');
        throw error;
      }
      const givenUp = (problem.responseCode ?? 0) >= 500 || email.attempts >= MAX_ATTEMPTS;
      await finish(
        'UPDATE report_emails SET error = $2, failed_at = CASE WHEN $3 THEN NOW() END WHERE id = $1',
        codeOf(problem),
        givenUp,
      );
    }
    return true;
  }

  let state: MailerState = { works: false, from: mail.from, error: null };
  let savedAt = 0;
  async function save(next: MailerState): Promise<void> {
    const changed = next.works !== state.works || next.error !== state.error;
    state = next;
    if (!changed && Date.now() - savedAt < SIGN_OF_LIFE_MS) return;
    await saveMailerState(state);
    savedAt = Date.now();
  }

  return {
    /**
     * Sends everything whose time has come. The answer is null, or the code of the trouble with the mailbox:
     * then everything waits for the next call.
     */
    async work(): Promise<string | null> {
      try {
        if (!state.works) await transport.verify();
        await forgetLate();
        while (await sendNext());
        await save({ ...state, works: true, error: null });
      } catch (error) {
        await save({ ...state, works: false, error: codeOf(error as SmtpError) });
      }
      return state.error;
    },
    /** For the person who sets the mailbox up. */
    async sendTest(address: string): Promise<void> {
      await transport.verify();
      await send(address, {
        subject: 'Skúšobná správa',
        text: 'Schránka funguje. Hlásenia Myslava môžu posielať e-maily.',
      });
    },
    /** Sends a short-lived verification code using the already configured mailbox. */
    async sendVerification(address: string, content: { subject: string; text: string }): Promise<void> {
      await send(address, content);
    },
  };
}
