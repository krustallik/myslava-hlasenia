import { describe, expect, it } from 'vitest';
import { readMailConfig } from '../../src/config/mail.js';

const MAILBOX = {
  NODE_ENV: 'production',
  PUBLIC_ORIGIN: 'https://hlasenia.example.sk',
  SMTP_HOST: 'smtp.example.sk',
  SMTP_USER: 'hlasenia@example.sk',
  SMTP_PASSWORD: 'synthetic-mailbox-password',
};

describe('the mailbox for letters to residents', () => {
  it('is optional: without a server nothing is sent', () => {
    expect(readMailConfig({})).toBeNull();
    expect(readMailConfig({ ...MAILBOX, SMTP_HOST: ' ' })).toBeNull();
  });

  it('needs only a server, a name and a password; the connection is always encrypted', () => {
    expect(readMailConfig(MAILBOX)).toEqual({
      host: 'smtp.example.sk',
      port: 465,
      encrypted: true,
      login: { user: 'hlasenia@example.sk', pass: 'synthetic-mailbox-password' },
      from: 'hlasenia@example.sk',
      site: 'https://hlasenia.example.sk',
    });
  });

  it('may write from another address than the one it signs in with', () => {
    const config = readMailConfig({ ...MAILBOX, SMTP_USER: 'relay', MAIL_FROM: 'urad@example.sk', SMTP_PORT: '587' });
    expect(config).toMatchObject({ from: 'urad@example.sk', port: 587, encrypted: true, login: { user: 'relay' } });
  });

  it('leads into the site through the secret link while the site is closed', () => {
    expect(readMailConfig({ ...MAILBOX, ACCESS_KEY: 'abc123' })?.site).toBe('https://hlasenia.example.sk/vstup/abc123');
  });

  it.each([
    ['a name without a password', { SMTP_PASSWORD: undefined }, /SMTP_USER and SMTP_PASSWORD/],
    ['a password without a name', { SMTP_USER: '' }, /SMTP_USER and SMTP_PASSWORD/],
    ['no address to write from', { SMTP_USER: 'relay' }, /MAIL_FROM/],
    ['a wrong port', { SMTP_PORT: 'x' }, /SMTP_PORT/],
    ['a site without an address', { PUBLIC_ORIGIN: undefined }, /PUBLIC_ORIGIN/],
  ])('refuses %s', (_name, change, message) => {
    expect(() => readMailConfig({ ...MAILBOX, ...change })).toThrow(message);
  });
});
