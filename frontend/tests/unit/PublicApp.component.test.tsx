// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { answers, callsTo, json, MINE, open, SITE, TOKEN } from './support/publicApp';

async function fillForm(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('radio', { name: /Skládka alebo odpad/ }));
  await user.type(screen.getByRole('textbox', { name: /^Telefón/ }), '0905 123 456');
  await user.type(screen.getByRole('textbox', { name: /^E-mail/ }), 'jana@example.test');
  await user.click(screen.getByRole('checkbox', { name: /^Súhlasím/ }));
}
const send = () => screen.getByRole('button', { name: 'Odoslať hlásenie' });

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
    expect(screen.getByRole('textbox', { name: 'Opis (nepovinné)' })).toBeTruthy();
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
    // The page of the sender opens with the secret from the answer, sent in a header and not in the address.
    const [url, init] = callsTo('/my-report')[0];
    expect(init?.headers).toEqual({ 'X-Report-Token': TOKEN });
    expect(String(url)).not.toContain(TOKEN);
    expect(sessionStorage.length).toBe(0);
  });

  it.each([
    ['says that the link is in the mail', () => json({ success: true, data: { ...MINE, linkEmailed: true } }), true],
    ['offers the link itself when no letter can leave', () => json({ success: true, data: MINE }), false],
    ['offers the link itself when it cannot find out', () => json({ message: 'down' }, 502), false],
  ])('%s', async (_name, answer, emailed) => {
    const user = userEvent.setup();
    answers['GET /my-report'] = answer;
    open('/report?place=48.71,21.2');
    await fillForm(user);
    await user.click(send());
    const letter = /^Na adresu jana@example\.test sme vám poslali odkaz/;
    await screen.findByText(emailed ? letter : 'Uložte si odkaz na túto stránku');
    expect(screen.queryByText(letter) !== null).toBe(emailed);
    expect(screen.queryByRole('button', { name: 'Kopírovať odkaz' }) === null).toBe(emailed);
  });

  it('requires OTP verification when the office enables it and attaches verification tokens', async () => {
    const user = userEvent.setup();
    answers['GET /site'] = () =>
      json({ success: true, data: { ...SITE, contactChecks: { phone: false, email: true } } });
    answers['POST /contact-verification/request'] = () =>
      json({ success: true, data: { intentId: 'intent-1', expiresInSeconds: 600, retryAfterSeconds: 60 } });
    answers['POST /contact-verification/verify'] = () =>
      json({ success: true, data: { verificationToken: 'tok-email-verified', expiresInSeconds: 600 } });
    open('/report?place=48.71,21.2');
    await fillForm(user);
    await user.click(send());
    expect((await screen.findByRole('alert')).textContent).toBe('Overte e-mailovú adresu 6-miestnym kódom.');
    expect(callsTo('/reports')).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: 'Poslať kód na e-mail' }));
    await user.type(await screen.findByRole('textbox', { name: '6-miestny overovací kód' }), '123456');
    await user.click(screen.getByRole('button', { name: 'Overiť kód' }));
    expect(await screen.findByText('E-mailová adresa je overená.')).toBeTruthy();

    await user.click(send());
    expect(await screen.findByRole('heading', { name: 'Hlásenie č. 12' })).toBeTruthy();
    const body = callsTo('/reports')[0][1]?.body as FormData;
    expect(Object.fromEntries(body)).toMatchObject({
      emailVerificationIntentId: 'intent-1',
      emailVerificationToken: 'tok-email-verified',
    });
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
    answers['POST /reports'] = () => json({ success: true, data: { number: 12, token: TOKEN, duplicate: true } });
    await user.click(send());
    expect(await screen.findByText(/^Hlásenie prišlo už pri predošlom pokuse/)).toBeTruthy();
    const attempts = callsTo('/reports').map(([, init]) => (init?.body as FormData).get('attemptId'));
    expect(attempts).toHaveLength(2);
    expect(attempts[0]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(attempts[1]).toBe(attempts[0]);
  });

  it('asks about a lamp for words only when nothing in the list fits', async () => {
    const user = userEvent.setup();
    open('/report?lamp=3');
    await screen.findByRole('radio', { name: /Nesvieti$/ });
    expect(screen.queryByRole('radio', { name: /päta/ })).toBeNull();
    const words = () => screen.queryByRole('textbox', { name: 'Opis' }) as HTMLTextAreaElement | null;
    expect(words()).toBeNull();
    await user.click(screen.getByRole('radio', { name: /Iné/ }));
    await user.type(screen.getByRole('textbox', { name: /^Telefón/ }), '0905 123 456');
    await user.type(screen.getByRole('textbox', { name: /^E-mail/ }), 'jana@example.test');
    await user.click(screen.getByRole('checkbox', { name: /^Súhlasím/ }));
    await user.click(send());
    expect((await screen.findByRole('alert')).textContent).toBe('Napíšte, čo sa stalo.');
    expect(document.activeElement).toBe(words());
    await user.type(words()!, 'Hučí');
    // Another choice hides the words, so they are not sent behind the back of the person either.
    await user.click(screen.getByRole('radio', { name: /Nesvieti$/ }));
    expect(words()).toBeNull();
    await user.click(send());
    expect(await screen.findByRole('heading', { name: 'Hlásenie č. 12' })).toBeTruthy();
    const body = callsTo('/reports')[0][1]?.body as FormData;
    expect(Object.fromEntries(body)).toMatchObject({ kind: 'lamp', category: 'not_lit', description: '' });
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
