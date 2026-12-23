import { isUuid, parseRecordId, readNumber } from '../utils/requestNumbers.js';
import { AppError } from '../utils/AppError.js';
import type { Position } from './area.js';
import { CONSENT_VERSIONS, isCategoryOf, isOneOf, REPORT_KINDS, type ReportKind } from './reportRules.js';

export const MAX_TEXT_LENGTH = 2000;
const MAX_NAME_LENGTH = 120;
const MAX_EMAIL_LENGTH = 254;
const MAX_PHONE_LENGTH = 60;

/** What the form insists on. The office may switch either check off. */
export interface ContactChecks {
  phone: boolean;
  email: boolean;
}

export interface ReportInput {
  kind: ReportKind;
  category: string;
  /** Of a lamp report: the lamp gives the position. */
  lightPointId: number | null;
  /** Of a disorder: the place chosen on the map. */
  position: Position | null;
  description: string | null;
  contact: { name: string | null; phone: string | null; email: string | null };
  consentVersion: string;
  locale: 'sk' | 'en';
  /** The same for every attempt to send one form. */
  attemptId: string;
}

/** `field` tells the form which question to show again. */
class ReportInputError extends AppError {
  constructor(field: string, code = 'REPORT_INVALID') {
    super(400, `The field ${field} is missing or wrong.`, { code, details: { field } });
  }
}

/** One form of accents and line ends, without control and invisible direction characters. */
export function cleanText(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200b\u202a-\u202e\u2066-\u2069\ufeff]/g, (character) =>
      character === '\t' ? ' ' : '',
    )
    .trim();
}

/** Accepts the ways people write a number and returns the international one, or null. */
export function normalizePhone(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  let digits = value.replace(/[\s\u00a0().\-–/]/g, '');
  if (digits.startsWith('00')) digits = `+${digits.slice(2)}`;
  else if (/^0[1-9]\d{8}$/.test(digits)) digits = `+421${digits.slice(1)}`;
  else if (/^421\d{9}$/.test(digits)) digits = `+${digits}`;
  // People write +421 (0)905 as well.
  digits = digits.replace(/^\+4210(?=\d{9}$)/, '+421');
  return /^\+[1-9]\d{7,14}$/.test(digits) ? digits : null;
}

export const isEmail = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.length <= MAX_EMAIL_LENGTH &&
  /^[^\s@<>(),;:"\\[\]]+@[^\s@<>(),;:"\\[\]]+\.[^\s@<>(),;:"\\[\].]{2,}$/.test(value);

function need<Value>(value: Value | null | undefined | false, field: string): Value {
  if (value === null || value === undefined || value === false) throw new ReportInputError(field);
  return value;
}

/** A line of any words, or none. */
function readLine(value: unknown, maxLength: number, field: string): string | null {
  const text = cleanText(value).replace(/\n/g, ' ');
  if (text.length > maxLength) throw new ReportInputError(field);
  return text || null;
}

function readContact(body: Record<string, unknown>, checks: ContactChecks): ReportInput['contact'] {
  const phone = normalizePhone(body.phone);
  const email = cleanText(body.email);
  return {
    name: readLine(body.name, MAX_NAME_LENGTH, 'name'),
    phone: checks.phone ? need(phone, 'phone') : (phone ?? readLine(body.phone, MAX_PHONE_LENGTH, 'phone')),
    email: checks.email ? need(isEmail(email) && email, 'email') : readLine(body.email, MAX_EMAIL_LENGTH, 'email'),
  };
}

function readPosition(body: Record<string, unknown>): Position {
  const position = { latitude: readNumber(body.latitude), longitude: readNumber(body.longitude) };
  if (!Number.isFinite(position.latitude) || !Number.isFinite(position.longitude)) throw new ReportInputError('place');
  return position;
}

/** Reads the fields of the public form; nothing in them is trusted. */
export function readReportInput(body: Record<string, unknown>, checks: ContactChecks): ReportInput {
  const kind = body.kind;
  if (!isOneOf(REPORT_KINDS, kind)) throw new ReportInputError('kind');
  const category = body.category;
  if (!isCategoryOf(kind, category)) throw new ReportInputError('category');

  const description = cleanText(body.description);
  // "Other" says nothing without words.
  if (description.length > MAX_TEXT_LENGTH || (category === 'other' && !description)) {
    throw new ReportInputError('description');
  }
  const contact = readContact(body, checks);

  const consentVersion = body.consentVersion;
  if (typeof consentVersion !== 'string' || !consentVersion) throw new ReportInputError('consent');
  if (!isOneOf<string>(CONSENT_VERSIONS, consentVersion)) {
    throw new ReportInputError('consent', 'REPORT_CONSENT_OUTDATED');
  }
  const { attemptId, locale } = body;
  return {
    kind,
    category,
    lightPointId: kind === 'lamp' ? need(parseRecordId(body.lightPointId), 'lamp') : null,
    position: kind === 'disorder' ? readPosition(body) : null,
    description: description || null,
    contact,
    consentVersion,
    locale: locale === 'en' ? 'en' : 'sk',
    attemptId: need(isUuid(attemptId) && attemptId.toLowerCase(), 'attemptId'),
  };
}

/** The secret of a private link, see services/reports/privateLink.ts. */
export const isTrackingToken = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);
