// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AREA } from './support/area';
import './support/leafletInJsdom';
import App from '@/App';

const LAMP = { id: 3, number: 'L-3', latitude: 48.705, longitude: 21.205, reportedAt: null };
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
const MINE = {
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
};
const SITE = { area: AREA, retention: { days: 730, limitDays: 730 } };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
/** The answers of the server, by the start of the path. */
let answers: Record<string, () => Response>;
const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
  const path = String(input).replace(/^.*\/api/, '');
  const key = Object.keys(answers).find((start) => `${init?.method ?? 'GET'} ${path}`.startsWith(start));
  if (!key) throw new TypeError(`No answer for ${path}`);
  return answers[key]();
});
const callsTo = (path: string) => fetchMock.mock.calls.filter(([url]) => String(url).includes(path));

const open = (address: string) =>
  render(
    <MemoryRouter initialEntries={[address]}>
      <App />
    </MemoryRouter>,
  );

beforeEach(() => {
  answers = {
    'GET /site': () => json({ success: true, data: SITE }),
    'GET /lamps': () => json({ success: true, data: [LAMP, REPORTED] }),
    'GET /disorders': () => json({ success: true, data: [DISORDER] }),
    'POST /reports': () => json({ success: true, data: { number: 12, duplicate: false } }, 201),
    'GET /my-report': () => json({ success: true, data: MINE }),
    'DELETE /my-report/personal-data': () => json({ success: true, data: null }),
  };
  vi.stubGlobal('fetch', fetchMock);
  sessionStorage.clear();
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  fetchMock.mockClear();
});

async function fillForm(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('radio', { name: /Skládka alebo odpad/ }));
  await user.type(screen.getByRole('textbox', { name: /^Telefón/ }), '0905 123 456');
  await user.type(screen.getByRole('textbox', { name: /^E-mail/ }), 'jana@example.test');
  await user.click(screen.getByRole('checkbox', { name: /^Súhlasím/ }));
}
const send = () => screen.getByRole('button', { name: 'Odoslať hlásenie' });

describe('the map', () => {
  it('leads from a lamp to its form and warns that it is already reported', async () => {
    const user = userEvent.setup();
    open('/map');
    await user.click(await screen.findByRole('button', { name: /^Lampa L-4, už nahlásená/ }));
    expect(screen.getByText(/^Porucha tejto lampy je nahlásená od/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Nahlásiť poruchu' }).getAttribute('href')).toBe('/report?lamp=4');
  });

  it('shows disorders of the chosen period only', async () => {
    const user = userEvent.setup();
    open('/map?layer=disorder');
    expect(await screen.findByText('1 hlásenie')).toBeTruthy();
    expect(callsTo('/disorders')[0][0]).toMatch(/period=month$/);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Obdobie' }), 'half-year');
    await waitFor(() => expect(callsTo('/disorders').at(-1)?.[0]).toMatch(/period=half-year$/));
  });

  it('says that the data did not arrive and tries again', async () => {
    const user = userEvent.setup();
    answers['GET /lamps'] = () => json({ message: 'down' }, 503);
    open('/map');
    expect((await screen.findByRole('alert')).textContent).toContain('Údaje sa nepodarilo načítať.');
    answers['GET /lamps'] = () => json({ success: true, data: [LAMP] });
    await user.click(screen.getByRole('button', { name: 'Skúsiť znova' }));
    expect(await screen.findByRole('button', { name: 'Lampa L-3' })).toBeTruthy();
  });
});

describe('the form', () => {
  it('refuses a place outside Myslava and a lamp that does not exist', async () => {
    const view = open('/report?place=48.9,21.2');
    expect((await screen.findByRole('alert')).textContent).toBe('Miesto je mimo Myslavy. Vyberte iné na mape.');
    view.unmount();
    open('/report?lamp=99');
    expect((await screen.findByRole('alert')).textContent).toContain('Táto lampa už v zozname nie je.');
  });

  it('names every mistake and moves to the first one', async () => {
    const user = userEvent.setup();
    open('/report?place=48.71,21.2');
    await screen.findByRole('radio', { name: /Skládka alebo odpad/ });
    await user.click(send());
    expect(screen.getAllByRole('alert')).toHaveLength(4);
    expect((document.activeElement as HTMLInputElement).name).toBe('category');
    expect(callsTo('/reports')).toHaveLength(0);
  });

  it('sends the report with the consent and forgets the draft', async () => {
    const user = userEvent.setup();
    open('/report?place=48.71,21.2');
    await fillForm(user);
    expect(sessionStorage.getItem('myslava-draft')).toContain('jana@example.test');
    await user.click(send());
    expect(await screen.findByRole('heading', { name: 'Hlásenie č. 12' })).toBeTruthy();
    const body = callsTo('/reports')[0][1]?.body as FormData;
    expect(Object.fromEntries(body)).toMatchObject({
      kind: 'disorder',
      category: 'dump',
      latitude: '48.71',
      longitude: '21.2',
      consentVersion: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      locale: 'sk',
    });
    // The page of the sender opens with the same secret, sent in a header and not in the address.
    const [url, init] = callsTo('/my-report')[0];
    expect(init?.headers).toEqual({ 'X-Report-Token': body.get('trackingToken') });
    expect(String(url)).not.toContain(String(body.get('trackingToken')));
    expect(sessionStorage.length).toBe(0);
  });

  it('repeats a failed attempt under the same number, so the office gets it once', async () => {
    const user = userEvent.setup();
    answers['POST /reports'] = () => {
      throw new TypeError('Failed to fetch');
    };
    open('/report?place=48.71,21.2');
    await fillForm(user);
    await user.click(send());
    expect((await screen.findByRole('alert')).textContent).toContain('Nepodarilo sa spojiť so serverom.');
    answers['POST /reports'] = () => json({ success: true, data: { number: 12, duplicate: true } });
    await user.click(send());
    expect(await screen.findByText(/^Hlásenie prišlo už pri predošlom pokuse/)).toBeTruthy();
    const attempts = callsTo('/reports').map(([, init]) => (init?.body as FormData).get('attemptId'));
    expect(attempts).toHaveLength(2);
    expect(attempts[0]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(attempts[1]).toBe(attempts[0]);
  });

  it('shows the refusal of the server at the field it concerns', async () => {
    const user = userEvent.setup();
    answers['POST /reports'] = () =>
      json({ success: false, message: 'x', code: 'REPORT_INVALID', details: { field: 'email' } }, 400);
    open('/report?place=48.71,21.2');
    await fillForm(user);
    await user.click(send());
    expect((await screen.findByRole('alert')).textContent).toBe('Zadajte platnú e-mailovú adresu.');
    expect((document.activeElement as HTMLInputElement).name).toBe('email');
  });

  it('brings the unfinished text back after a reload, but only the contact for another kind', async () => {
    const user = userEvent.setup();
    const view = open('/report?place=48.71,21.2');
    await fillForm(user);
    view.unmount();
    const again = open('/report?place=48.71,21.2');
    const waste = (await screen.findByRole('radio', { name: /Skládka alebo odpad/ })) as HTMLInputElement;
    expect(waste.checked).toBe(true);
    again.unmount();
    open('/report?lamp=3');
    const phone = (await screen.findByRole('textbox', { name: /^Telefón/ })) as HTMLInputElement;
    expect(phone.value).toBe('0905 123 456');
    expect(screen.getAllByRole('radio').some((radio) => (radio as HTMLInputElement).checked)).toBe(false);
  });

  it('says it when a photograph cannot be opened, and takes at most five', async () => {
    let good = true;
    vi.stubGlobal('createImageBitmap', async () => {
      if (!good) throw new Error('not a picture');
      return { width: 4000, height: 3000, close: () => undefined };
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    URL.createObjectURL = vi.fn(() => `blob:${Math.random()}`);
    URL.revokeObjectURL = vi.fn();
    open('/report?place=48.71,21.2');
    const picture = () => new File(['x'], 'a.jpg', { type: 'image/jpeg' });
    const input = (await screen.findByLabelText(/Pridať fotografiu/)) as HTMLInputElement;
    good = false;
    fireEvent.change(input, { target: { files: [picture()] } });
    expect((await screen.findByRole('alert')).textContent).toContain('Fotografiu sa nepodarilo otvoriť.');
    good = true;
    fireEvent.change(input, { target: { files: Array.from({ length: 6 }, picture) } });
    expect(await screen.findByRole('button', { name: 'Odstrániť fotografiu 5' })).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toBe('Pridať môžete najviac 5 fotografií.');
    expect(screen.queryByLabelText(/Pridať fotografiu/)).toBeNull();
  });
});

describe('the page of the sender', () => {
  it('erases the personal data after a second click', async () => {
    const user = userEvent.setup();
    open('/moje#secret-token');
    expect(await screen.findByText('jana@example.test')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Vymazať moje údaje' }));
    expect(callsTo('/personal-data')).toHaveLength(0);
    answers['GET /my-report'] = () =>
      json({ success: true, data: { ...MINE, phone: null, email: null, personalDataRemovedAt: MINE.submittedAt } });
    await user.click(screen.getByRole('button', { name: 'Áno, vymazať' }));
    expect(await screen.findByText(/^Osobné údaje z tohto hlásenia sú vymazané/)).toBeTruthy();
    expect(callsTo('/personal-data')[0][1]).toMatchObject({
      method: 'DELETE',
      headers: { 'X-Report-Token': 'secret-token' },
    });
    expect(screen.queryByText('jana@example.test')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Vymazať moje údaje' })).toBeNull();
  });

  it('tells a wrong link from a server that does not answer', async () => {
    answers['GET /my-report'] = () => json({ success: false, message: 'x', code: 'REPORT_UNKNOWN' }, 404);
    const view = open('/moje#wrong');
    expect(await screen.findByRole('heading', { name: 'Hlásenie sa nenašlo' })).toBeTruthy();
    view.unmount();
    answers['GET /my-report'] = () => json({ message: 'down' }, 502);
    open('/moje#right');
    expect((await screen.findByRole('alert')).textContent).toBe('Hlásenie sa nepodarilo načítať.');
  });
});

it('says in one plain sentence that personal data is kept for two years', async () => {
  const user = userEvent.setup();
  open('/info');
  expect(await screen.findByText(/automaticky vymaže 2 roky po odoslaní hlásenia\./)).toBeTruthy();
  expect(screen.queryByText(/uzavretí/)).toBeNull();
  await user.click(screen.getByRole('button', { name: 'EN – English' }));
  expect(await screen.findByText(/deleted automatically 2 years after the report was sent\./)).toBeTruthy();
});

it('explains the personal data with the time set by the office, in both languages', async () => {
  const user = userEvent.setup();
  answers['GET /site'] = () => json({ success: true, data: { ...SITE, retention: { days: 91, limitDays: 730 } } });
  open('/info');
  expect(await screen.findByText(/automaticky vymaže 91 dní po uzavretí hlásenia, najneskôr 2 roky po/)).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'EN – English' }));
  expect(await screen.findByText(/91 days/)).toBeTruthy();
  expect(document.documentElement.lang).toBe('en');
  expect(localStorage.getItem('myslava-locale')).toBe('en');
});
