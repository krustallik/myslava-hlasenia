import type { ReportKind } from '@shared/reportNames';
import { EMPTY_VALUES, type ReportValues } from './reportRules';

/**
 * An unfinished form. It lives in the storage of one tab, because it holds personal data: a phone may load the
 * page again after the camera was used, and closing the tab forgets it.
 */
export interface Draft {
  kind: ReportKind;
  values: ReportValues;
  /** The same for every attempt to send this form, so that the server takes it only once. */
  attemptId: string;
  /** The secret of the page where the resident follows the report. */
  trackingToken: string;
  photoCount: number;
}

const KEY = 'myslava-draft';

function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

/** crypto.randomUUID is missing on pages without https, for example a phone on the local network. */
function newUuid(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');
}

function readStored(): Partial<Draft> {
  try {
    return (JSON.parse(sessionStorage.getItem(KEY) ?? '{}') ?? {}) as Partial<Draft>;
  } catch {
    return {};
  }
}

export function readDraft(kind: ReportKind): Draft {
  const stored = readStored();
  const values = { ...EMPTY_VALUES, ...stored.values };
  const sameKind = stored.kind === kind;
  // A lamp and a disorder have different categories; the contact stays.
  return {
    kind,
    values: sameKind ? values : { ...values, category: '', description: '' },
    attemptId: (sameKind && stored.attemptId) || newUuid(),
    trackingToken: (sameKind && stored.trackingToken) || newToken(),
    photoCount: (sameKind && stored.photoCount) || 0,
  };
}

export function saveDraft(draft: Draft): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(draft));
  } catch {
    // The form still works, only a reload would empty it.
  }
}

export function forgetDraft(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Nothing was saved either.
  }
}
