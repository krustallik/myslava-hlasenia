import type { ReportKind } from '@shared/reportNames';
import type { ContactChecks } from '@/api/mapData';
import type { Messages } from '@/i18n/sk';

export interface ReportValues {
  category: string;
  description: string;
  phone: string;
  email: string;
  name: string;
  consent: boolean;
}

export type Field = keyof ReportValues | 'photos';
export type ErrorName = keyof Messages['form']['errors'];

export const EMPTY_VALUES: ReportValues = {
  category: '',
  description: '',
  phone: '',
  email: '',
  name: '',
  consent: false,
};
/** From the top of the page, so the first mistake is also the first one a person sees. */
export const FIELD_ORDER: Field[] = ['category', 'description', 'photos', 'phone', 'email', 'name', 'consent'];
export const MAX_PHOTOS = 5;
const MAX_DESCRIPTION = 2000;
const MAX_NAME = 120;

/** The same ways to write a number the server accepts, see backend/src/domain/reportInput.ts. */
export function isPhone(value: string): boolean {
  let digits = value.replace(/[\s().\-–/]/g, '').replace(/^00/, '+');
  if (/^0[1-9]\d{8}$/.test(digits)) digits = `+421${digits.slice(1)}`;
  else if (/^421\d{9}$/.test(digits)) digits = `+${digits}`;
  digits = digits.replace(/^\+4210(?=\d{9}$)/, '+421');
  return /^\+[1-9]\d{7,14}$/.test(digits);
}

export const isEmail = (value: string) =>
  value.trim().length <= 254 &&
  /^[^\s@<>(),;:"\\[\]]+@[^\s@<>(),;:"\\[\]]+\.[^\s@<>(),;:"\\[\].]{2,}$/.test(value.trim());

/** The list says everything about a lamp, only "something else" needs words. */
export const asksForWords = (kind: ReportKind, category: string) => kind === 'disorder' || category === 'other';

export interface VerifiedContacts {
  phone: boolean;
  email: boolean;
}

/** What is still wrong. Format is always checked; `checks` enables one-time code verification. */
export function findErrors(
  kind: ReportKind,
  values: ReportValues,
  checks: ContactChecks,
  verified: VerifiedContacts = { phone: false, email: false },
): Partial<Record<Field, ErrorName>> {
  const description = asksForWords(kind, values.category) ? values.description.trim() : '';
  const errors: Partial<Record<Field, ErrorName>> = {};
  if (!values.category) errors.category = 'category';
  if (description.length > MAX_DESCRIPTION) errors.description = 'descriptionLong';
  else if (values.category === 'other' && !description) errors.description = 'description';
  if (!isPhone(values.phone)) errors.phone = 'phone';
  else if (checks.phone && !verified.phone) errors.phone = 'phoneVerify';
  if (!isEmail(values.email)) errors.email = 'email';
  else if (checks.email && !verified.email) errors.email = 'emailVerify';
  if (values.name.trim().length > MAX_NAME) errors.name = 'name';
  if (!values.consent) errors.consent = 'consent';
  return errors;
}

/** What to tell the person when the server refused the form. */
export function explainRefusal(code: string, field?: string): { error: ErrorName; field?: Field } {
  switch (code) {
    case 'REPORT_INVALID': {
      const known = FIELD_ORDER.find((name) => name === field);
      if (known) return { error: known, field: known };
      return { error: field === 'place' || field === 'lamp' ? field : 'unknown' };
    }
    case 'PHONE_VERIFICATION_REQUIRED':
      return { error: 'phoneVerify', field: 'phone' };
    case 'EMAIL_VERIFICATION_REQUIRED':
      return { error: 'emailVerify', field: 'email' };
    case 'REPORT_CONSENT_OUTDATED':
      return { error: 'consentOutdated' };
    case 'REPORT_OUTSIDE_AREA':
      return { error: 'place' };
    case 'REPORT_LAMP_UNKNOWN':
      return { error: 'lamp' };
    case 'REPORT_PHOTO_UNREADABLE':
      return { error: 'photos', field: 'photos' };
    case 'REPORT_TOO_LARGE':
      return { error: 'photosLarge', field: 'photos' };
    case 'TOO_MANY_REQUESTS':
      return { error: 'busy' };
    case 'NETWORK':
      return { error: 'network' };
    default:
      return { error: 'unknown' };
  }
}
