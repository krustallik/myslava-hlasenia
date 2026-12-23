import { describe, expect, it } from 'vitest';
import { cleanText, normalizePhone, readReportInput } from '../../src/domain/reportInput.js';
import { reportFields } from '../support/reportForm.js';

const CHECKED = { phone: true, email: true };

const fieldOf = (fields: Record<string, string | undefined>, checks = CHECKED): unknown => {
  try {
    readReportInput(reportFields(fields), checks);
    return null;
  } catch (error) {
    return (error as { details?: { field?: string } }).details?.field;
  }
};

describe('phone numbers', () => {
  it.each([
    ['0905 123 456', '+421905123456'],
    ['0905/123 456', '+421905123456'],
    ['0905-123-456', '+421905123456'],
    ['+421 905 123 456', '+421905123456'],
    ['+421 (0)905 123 456', '+421905123456'],
    ['00421905123456', '+421905123456'],
    ['421905123456', '+421905123456'],
    ['055/685 31 12', '+421556853112'],
    ['+380 67 123 45 67', '+380671234567'],
    ['12345', null],
    ['call me', null],
    ['+0905123456', null],
    ['', null],
    [undefined, null],
  ])('%s', (written, stored) => {
    expect(normalizePhone(written)).toBe(stored);
  });
});

describe('texts', () => {
  it('keeps lines and accents and removes what nobody sees', () => {
    expect(cleanText('  Prvý\r\nDruhý\u0000\u202e\ttretí ')).toBe('Prvý\nDruhý tretí');
    expect(cleanText('c\u030c')).toBe('č');
    expect(cleanText(['a'])).toBe('');
  });
});

describe('the public form', () => {
  it('reads a disorder', () => {
    expect(readReportInput(reportFields(), CHECKED)).toMatchObject({
      kind: 'disorder',
      category: 'dump',
      lightPointId: null,
      position: { latitude: 48.7125, longitude: 21.1985 },
      contact: { name: 'Skúšobný Obyvateľ', phone: '+421905123456', email: 'obyvatel@example.test' },
    });
  });

  it('reads a lamp and ignores a position sent with it', () => {
    const fields = reportFields({ kind: 'lamp', category: 'not_lit', lightPointId: '7' });
    expect(readReportInput(fields, CHECKED)).toMatchObject({ lightPointId: 7, position: null });
  });

  it.each([
    ['kind', { kind: 'weather' }],
    ['category', { category: 'not_lit' }],
    ['category', { category: 'constructor' }],
    ['category', { kind: 'lamp', category: 'damaged_base', lightPointId: '7' }],
    ['lamp', { kind: 'lamp', category: 'not_lit' }],
    ['lamp', { kind: 'lamp', category: 'not_lit', lightPointId: '-1' }],
    ['place', { latitude: undefined }],
    ['place', { longitude: 'x' }],
    ['description', { category: 'other', description: '  ' }],
    ['description', { description: 'x'.repeat(2001) }],
    ['name', { name: 'x'.repeat(121) }],
    ['phone', { phone: undefined }],
    ['email', { email: 'nobody' }],
    ['email', { email: 'a@b.sk, c@d.sk' }],
    ['consent', { consentVersion: undefined }],
    ['attemptId', { attemptId: '1' }],
  ])('refuses a wrong %s', (field, fields) => {
    expect(fieldOf(fields)).toBe(field);
  });

  it('asks for the consent again when its text has changed', () => {
    expect(() => readReportInput(reportFields({ consentVersion: '2020-01-01' }), CHECKED)).toThrow(
      expect.objectContaining({ code: 'REPORT_CONSENT_OUTDATED' }),
    );
  });

  it('accepts the longest allowed text', () => {
    expect(fieldOf({ description: 'x'.repeat(2000) })).toBeNull();
  });
});

describe('a contact the office does not check', () => {
  const contactOf = (fields: Record<string, string | undefined>, checks: typeof CHECKED) =>
    readReportInput(reportFields(fields), checks).contact;

  it.each([
    ['0905 123 456', '+421905123456'],
    ['  cez susedu z č. 12 ', 'cez susedu z č. 12'],
    ['x'.repeat(60), 'x'.repeat(60)],
    [' ', null],
    [undefined, null],
  ])('takes any phone number, also none: %s', (written, stored) => {
    expect(contactOf({ phone: written }, { phone: false, email: true }).phone).toBe(stored);
    expect(fieldOf({ phone: written, email: 'nobody' }, { phone: false, email: true })).toBe('email');
  });

  it.each([
    ['jana@example.test', 'jana@example.test'],
    ['nemám', 'nemám'],
    ['', null],
    [undefined, null],
  ])('takes any e-mail, also none: %s', (written, stored) => {
    expect(contactOf({ email: written }, { phone: true, email: false }).email).toBe(stored);
    expect(fieldOf({ email: written, phone: '12' }, { phone: true, email: false })).toBe('phone');
  });

  it('still has a longest length', () => {
    const none = { phone: false, email: false };
    expect(fieldOf({ phone: 'x'.repeat(61) }, none)).toBe('phone');
    expect(fieldOf({ email: 'x'.repeat(255) }, none)).toBe('email');
  });
});
