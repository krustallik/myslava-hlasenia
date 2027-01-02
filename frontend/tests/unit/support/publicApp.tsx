import type { ComponentType } from 'react';
import { afterEach, beforeEach, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AREA } from './area';
import './leafletInJsdom';

export const LAMP = { id: 3, number: 'L-3', latitude: 48.705, longitude: 21.205, reportedAt: null };
const REPORTED = { ...LAMP, id: 4, number: 'L-4', latitude: 48.7, reportedAt: '2026-10-20T10:00:00.000Z' };
const DISORDER = {
  id: '5b1f8a52-0000-4000-8000-000000000001',
  category: 'dump',
  status: 'new',
  latitude: 48.71,
  longitude: 21.2,
  submittedAt: '2026-10-20T10:00:00.000Z',
  closedAt: null,
  publicNote: null,
  description: null,
  photos: [],
};
export const MINE = {
  ...DISORDER,
  number: 12,
  kind: 'disorder',
  inventoryNumber: null,
  description: 'Pohovka',
  name: null,
  phone: '+421905123456',
  email: 'jana@example.test',
  personalDataRemovedAt: null,
  photos: [],
  history: [{ at: '2026-10-20T10:00:00.000Z', status: 'new' }],
  linkEmailed: false,
};
/** The secret of the page of the sender, as the server makes it. */
export const TOKEN = 'made-by-the-server';
export const SITE = {
  area: AREA,
  retention: { days: 730, limitDays: 730 },
  contactChecks: { phone: false, email: false },
};

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** The answers of the server, by the method and the start of the path. A test may replace any of them. */
export const answers: Record<string, () => Response> = {};
const usualAnswers: typeof answers = {
  'GET /site': () => json({ success: true, data: SITE }),
  'GET /lamps': () => json({ success: true, data: [LAMP, REPORTED] }),
  'GET /disorders': () => json({ success: true, data: [DISORDER] }),
  'POST /reports': () => json({ success: true, data: { number: 12, token: TOKEN, duplicate: false } }, 201),
  'GET /my-report': () => json({ success: true, data: MINE }),
  'DELETE /my-report/personal-data': () => json({ success: true, data: null }),
};
const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
  const path = String(input).replace(/^.*\/api/, '');
  const key = Object.keys(answers).find((start) => `${init?.method ?? 'GET'} ${path}`.startsWith(start));
  if (!key) throw new TypeError(`No answer for ${path}`);
  return answers[key]();
});
export const callsTo = (path: string) => fetchMock.mock.calls.filter(([url]) => String(url).includes(path));

let App: ComponentType;

/** The whole public site at one address, with a server that answers from `answers`. */
export const open = (address: string) =>
  render(
    <MemoryRouter initialEntries={[address]}>
      <App />
    </MemoryRouter>,
  );

beforeEach(async () => {
  // As after a reload: the site remembers for example the part of the map that was open.
  vi.resetModules();
  App = (await import('@/App')).default;
  for (const key of Object.keys(answers)) delete answers[key];
  Object.assign(answers, usualAnswers);
  vi.stubGlobal('fetch', fetchMock);
  sessionStorage.clear();
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  fetchMock.mockClear();
});
