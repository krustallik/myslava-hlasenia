import { isEmail } from '../domain/reportInput.js';
import { port, required, secret, type Env } from './env.js';

export interface MailConfig {
  host: string;
  port: number;
  encrypted: boolean;
  login?: { user: string; pass: string };
  /** The address the letters come from. */
  from: string;
  /** What stands before /moje in the private link. */
  site: string;
}

/** The mailbox that letters to residents leave from, or null when nobody has set one up. */
export function readMailConfig(env: Env): MailConfig | null {
  const host = env.SMTP_HOST?.trim();
  if (!host) return null;
  const user = env.SMTP_USER?.trim();
  const pass = secret(env, 'SMTP_PASSWORD');
  if (Boolean(user) !== Boolean(pass)) throw new Error('SMTP_USER and SMTP_PASSWORD belong together.');
  const from = env.MAIL_FROM?.trim() || user;
  if (!isEmail(from)) throw new Error('MAIL_FROM must be an e-mail address.');
  // While the site is closed, a letter has to let its reader in as the secret link does.
  const key = env.ACCESS_KEY?.trim();
  return {
    host,
    port: port(env, 'SMTP_PORT', 465),
    encrypted: env.NODE_ENV === 'production',
    ...(user && pass && { login: { user, pass } }),
    from,
    site: required(env, 'PUBLIC_ORIGIN') + (key ? `/vstup/${key}` : ''),
  };
}
