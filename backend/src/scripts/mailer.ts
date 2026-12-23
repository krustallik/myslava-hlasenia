import { setTimeout as delay } from 'node:timers/promises';
import { readMailConfig } from '../config/mail.js';
import { pool } from '../db/pool.js';
import { createMailer } from '../services/emails/mailer.js';

/**
 * Sends letters to residents. A process of its own, because only this one reaches the internet and knows the password
 * of the mailbox; the server that talks to visitors has neither.
 *   mailer.js                  sends whatever waits, until it is stopped
 *   mailer.js test <address>   sends one letter and says how it went
 */
const PAUSE_MS = 5_000;
/** Knocking every five seconds with a wrong password would get the mailbox locked. */
const LONGEST_PAUSE_MS = 15 * 60_000;

const EXPLAINED: Record<string, string> = {
  EAUTH: 'The mail server refused the name or the password. Gmail wants an app password, not the usual one.',
  EDNS: 'There is no mail server of this name.',
  ESOCKET: 'The mail server does not answer on this port, or its certificate is not valid.',
  ECONNECTION: 'The mail server closed the connection.',
  ETIMEDOUT: 'The mail server does not answer.',
  ETLS: 'The mail server does not offer an encrypted connection on this port.',
  EENVELOPE: 'The mail server refused the address of the sender or of the reader.',
};

async function sendTrial(mailer: ReturnType<typeof createMailer>, address: string): Promise<void> {
  try {
    await mailer.sendTest(address);
    console.log(`The mail server has taken a trial letter for ${address}.`);
  } catch (error) {
    const { code = 'UNKNOWN', message } = error as { code?: string; message?: string };
    console.error(EXPLAINED[code] ?? 'The letter could not be sent.', `(${message ?? code})`);
    process.exitCode = 1;
  }
}

async function sendUntilStopped(mailer: ReturnType<typeof createMailer>): Promise<void> {
  const stop = new AbortController();
  process.once('SIGINT', () => stop.abort());
  process.once('SIGTERM', () => stop.abort());
  let pause = PAUSE_MS;
  let before: string | null | undefined;
  while (!stop.signal.aborted) {
    const trouble = await mailer.work().catch(() => 'the database does not answer');
    if (trouble !== before) console.log(trouble === null ? 'Letters are being sent.' : `Letters wait: ${trouble}`);
    before = trouble;
    pause = trouble === null ? PAUSE_MS : Math.min(pause * 2, LONGEST_PAUSE_MS);
    await delay(pause, undefined, { signal: stop.signal }).catch(() => undefined);
  }
}

const mail = readMailConfig(process.env);
if (!mail) throw new Error('No mailbox is set up: SMTP_HOST is empty.');
const mailer = createMailer(mail);
const [, , command, address] = process.argv;
await (command === 'test' ? sendTrial(mailer, address) : sendUntilStopped(mailer));
await pool.end();
