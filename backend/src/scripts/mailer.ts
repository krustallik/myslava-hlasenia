import { setTimeout as delay } from 'node:timers/promises';
import { readMailConfig } from '../config/mail.js';
import { readSmsConfig } from '../config/sms.js';
import { pool } from '../db/pool.js';
import { createMailer } from '../services/emails/mailer.js';
import { createVerificationWorker } from '../services/verification/verificationWorker.js';

/**
 * Sends letters and OTP verification codes (e-mail / SMS) to residents. A process of its own, because only this one
 * reaches the internet and knows the external credentials; the HTTP server that talks to visitors has neither.
 *   mailer.js                  sends whatever waits, until it is stopped
 *   mailer.js test <address>   sends one trial letter and says how it went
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

async function listenForVerifications(
  signal: AbortSignal,
  onNotify: () => void,
): Promise<{ close: () => Promise<void> }> {
  const client = await pool.connect();
  client.on('notification', onNotify);
  client.on('error', () => undefined);
  await client.query('LISTEN verification_delivery');
  const close = async () => {
    client.off('notification', onNotify);
    await client.query('UNLISTEN verification_delivery').catch(() => undefined);
    client.release();
  };
  signal.addEventListener('abort', () => void close(), { once: true });
  return { close };
}

async function runUntilStopped(
  mailer: ReturnType<typeof createMailer> | null,
  worker: ReturnType<typeof createVerificationWorker>,
): Promise<void> {
  const stop = new AbortController();
  process.once('SIGINT', () => stop.abort());
  process.once('SIGTERM', () => stop.abort());

  let wake: AbortController | null = null;
  const triggerWake = () => wake?.abort();
  const listener = await listenForVerifications(stop.signal, triggerWake).catch(() => null);

  let pause = PAUSE_MS;
  let nextMailAt = 0;
  let before: string | null | undefined;
  try {
    while (!stop.signal.aborted) {
      await worker.deliverPending().catch(() => undefined);
      await worker.maintain().catch(() => undefined);

      if (mailer && Date.now() >= nextMailAt) {
        const trouble = await mailer.work().catch(() => 'the database does not answer');
        if (trouble !== before) {
          console.log(trouble === null ? 'Letters are being sent.' : `Letters wait: ${trouble}`);
        }
        before = trouble;
        pause = trouble === null ? PAUSE_MS : Math.min(pause * 2, LONGEST_PAUSE_MS);
        nextMailAt = Date.now() + pause;
      }

      wake = new AbortController();
      const waitMs = mailer ? Math.max(250, Math.min(PAUSE_MS, nextMailAt - Date.now())) : PAUSE_MS;
      const combined = AbortSignal.any([stop.signal, wake.signal]);
      await delay(waitMs, undefined, { signal: combined }).catch(() => undefined);
      wake = null;
    }
  } finally {
    await listener?.close();
  }
}

const mail = readMailConfig(process.env);
const sms = readSmsConfig(process.env);
const [, , command, address] = process.argv;

if (command === 'test') {
  if (!mail) throw new Error('No mailbox is set up: SMTP_HOST is empty.');
  await sendTrial(createMailer(mail), address);
} else {
  if (!mail && !sms) throw new Error('Neither SMTP_HOST nor SMS_API_KEY is set.');
  const mailer = mail ? createMailer(mail) : null;
  const worker = createVerificationWorker({
    sendEmail: mailer ? (to, content) => mailer.sendVerification(to, content) : undefined,
    sms,
  });
  await runUntilStopped(mailer, worker);
}
await pool.end();
