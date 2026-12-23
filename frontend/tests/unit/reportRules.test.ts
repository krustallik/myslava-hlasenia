import { describe, expect, it } from 'vitest';
import { REPORT_CATEGORIES, type ReportKind } from '@shared/reportNames';
import { EMPTY_VALUES, explainRefusal, findErrors, type ReportValues } from '@/pages/ReportPage/reportRules';

const GOOD: ReportValues = {
  ...EMPTY_VALUES,
  category: 'dump',
  phone: '0905 123 456',
  email: 'jana@example.test',
  consent: true,
};

const CHECKED = { phone: true, email: true };
const errorsOf = (kind: ReportKind, values: ReportValues, checks = CHECKED) => findErrors(kind, values, checks);

describe('findErrors', () => {
  it('accepts a form with a category, a contact and a consent', () => {
    expect(errorsOf('disorder', GOOD)).toEqual({});
  });

  it('names everything that is missing', () => {
    expect(errorsOf('disorder', EMPTY_VALUES)).toEqual({
      category: 'category',
      phone: 'phone',
      email: 'email',
      consent: 'consent',
    });
  });

  it('wants a description only where the category says nothing', () => {
    expect(errorsOf('disorder', { ...GOOD, category: 'other', description: '  ' })).toEqual({
      description: 'description',
    });
    expect(errorsOf('disorder', { ...GOOD, category: 'other', description: 'Rozbitá lavička' })).toEqual({});
  });

  it('does not judge words that a lamp report does not ask for', () => {
    const lamp = { ...GOOD, category: 'not_lit', description: 'a'.repeat(2001) };
    expect(errorsOf('lamp', lamp)).toEqual({});
    expect(errorsOf('lamp', { ...lamp, category: 'other' })).toEqual({ description: 'descriptionLong' });
    expect(errorsOf('lamp', { ...lamp, category: 'other', description: '' })).toEqual({ description: 'description' });
  });

  it.each([
    '0905123456',
    '+421 905 123 456',
    '00421905123456',
    '+421 (0)905 123 456',
    '421905123456',
    '+48 601 234 567',
  ])('accepts the phone number %s', (phone) => expect(errorsOf('disorder', { ...GOOD, phone })).toEqual({}));
  it.each(['905', '0905 12', 'volajte ráno', '+421', '0905123456789012'])('refuses the phone number %s', (phone) =>
    expect(errorsOf('disorder', { ...GOOD, phone })).toEqual({ phone: 'phone' }),
  );
  it.each(['jana', 'jana@', 'jana@example', 'jana @example.test'])('refuses the e-mail %s', (email) =>
    expect(errorsOf('disorder', { ...GOOD, email })).toEqual({ email: 'email' }),
  );
  it('leaves a contact alone when the office does not check it, one independent of the other', () => {
    const strange = { ...GOOD, phone: 'cez susedu', email: '' };
    expect(errorsOf('disorder', strange, { phone: false, email: false })).toEqual({});
    expect(errorsOf('disorder', strange, { phone: false, email: true })).toEqual({ email: 'email' });
    expect(errorsOf('disorder', strange, { phone: true, email: false })).toEqual({ phone: 'phone' });
  });
  it('limits long texts', () => {
    expect(errorsOf('disorder', { ...GOOD, description: 'a'.repeat(2001), name: 'b'.repeat(121) })).toEqual({
      description: 'descriptionLong',
      name: 'name',
    });
  });
});

describe('explainRefusal', () => {
  it('leads to the field the server named, and never shows a code', () => {
    expect(explainRefusal('REPORT_INVALID', 'phone')).toEqual({ error: 'phone', field: 'phone' });
    expect(explainRefusal('REPORT_INVALID', 'attemptId')).toEqual({ error: 'unknown' });
    expect(explainRefusal('REPORT_TOO_LARGE')).toEqual({ error: 'photosLarge', field: 'photos' });
    expect(explainRefusal('SOMETHING_NEW')).toEqual({ error: 'unknown' });
  });
});

it('has a name in both languages and an icon for every category', () => {
  for (const { icon, sk, en } of Object.values(REPORT_CATEGORIES).flatMap((group) => Object.values(group))) {
    expect(icon && sk && en).toBeTruthy();
  }
});
