import type { Position } from '@shared/map/area';
import type { ReportKind, ReportStatus } from '@shared/reportNames';
import { request, requestData } from './client';

/** Photographs over a slow mobile connection. */
const SEND_TIMEOUT_MS = 120_000;

export interface Receipt {
  number: number;
  /** The secret of the page where the sender follows the report. */
  token: string;
  /** The server already had this form from an earlier attempt. */
  duplicate: boolean;
}

export interface ReportToSend {
  fields: Record<string, string>;
  photos: readonly File[];
}

export function sendReport({ fields, photos }: ReportToSend): Promise<Receipt> {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.append(name, value);
  for (const photo of photos) form.append('photos', photo);
  return requestData<Receipt>('/reports', { method: 'POST', body: form }, SEND_TIMEOUT_MS);
}

export type VerificationChannel = 'email' | 'phone';

export interface CodeRequestResult {
  intentId: string;
  expiresInSeconds: number;
  retryAfterSeconds: number;
}

export interface CodeVerifyResult {
  verificationToken: string;
  expiresInSeconds: number;
}

export function requestContactCode(input: {
  channel: VerificationChannel;
  target: string;
  intentId?: string;
  locale: 'sk' | 'en';
}): Promise<CodeRequestResult> {
  return requestData<CodeRequestResult>('/contact-verification/request', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
}

export function verifyContactCode(input: {
  channel: VerificationChannel;
  target: string;
  intentId: string;
  code: string;
}): Promise<CodeVerifyResult> {
  return requestData<CodeVerifyResult>('/contact-verification/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
}

export interface MyReport extends Position {
  number: number;
  kind: ReportKind;
  category: string;
  status: ReportStatus;
  submittedAt: string;
  closedAt: string | null;
  inventoryNumber: string | null;
  description: string | null;
  publicNote: string | null;
  name: string | null;
  phone: string | null;
  email: string | null;
  personalDataRemovedAt: string | null;
  photos: string[];
  history: Array<{ at: string; status: ReportStatus }>;
  /** A letter with the link to this page has left, or is just leaving. */
  linkEmailed: boolean;
}

/** In a header, not in the address: addresses are written to the logs of servers. */
const asOwner = (token: string) => ({ headers: { 'X-Report-Token': token } });

export const getMyReport = (token: string) => requestData<MyReport>('/my-report', asOwner(token));
export const getMyPhoto = async (token: string, id: string) =>
  (await request(`/my-report/photos/${id}?size=small`, asOwner(token))).blob();
export const deleteMyData = async (token: string): Promise<void> => {
  await request('/my-report/personal-data', { method: 'DELETE', ...asOwner(token) });
};
