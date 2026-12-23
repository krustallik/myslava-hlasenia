// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import type { ReportDetail } from '@admin/types/reports';
import { AREA } from './support/area';
import './support/leafletInJsdom';
import { AdminReportPage } from '@admin/pages/AdminReportPage/AdminReportPage';
import { AdminApiError } from '@admin/services/adminHttp';

const { api } = vi.hoisted(() => ({
  api: {
    getReport: vi.fn(),
    getArea: vi.fn(),
    changeReport: vi.fn(),
    deleteReport: vi.fn(),
    getReportPhoto: vi.fn(),
    publishReportPhoto: vi.fn(),
    exportPersonalData: vi.fn(),
    removePersonalData: vi.fn(),
  },
}));
vi.mock('@admin/services/adminApi', () => ({ adminApi: api }));

const REPORT: ReportDetail = {
  id: 7,
  version: 3,
  kind: 'disorder',
  category: 'dump',
  status: 'new',
  latitude: 48.705,
  longitude: 21.205,
  submittedAt: '2026-10-25T10:00:00.000Z',
  closedAt: null,
  lightPointId: null,
  inventoryNumber: null,
  description: 'Pohovka pri ceste',
  descriptionPublic: false,
  publicNote: null,
  internalNote: null,
  contactName: 'Jana Skúšobná',
  contactPhone: '+421905123456',
  contactEmail: 'jana@example.test',
  consentVersion: '2026-12-23',
  consentAt: '2026-10-25T10:00:00.000Z',
  personalDataRemovedAt: null,
  personalDataRemovedBy: null,
  photos: [{ id: 'photo-1', width: 800, height: 600, isPublic: false }],
  events: [{ id: 1, at: '2026-10-25T10:00:00.000Z', action: 'submitted', status: 'new', admin: null }],
  emails: [{ id: 1, kind: 'received', state: 'sent', at: '2026-10-25T10:00:07.000Z', error: null }],
  mail: 'ready',
  otherOpenForLamp: 0,
};
const LAMP: Partial<ReportDetail> = { kind: 'lamp', category: 'not_lit', lightPointId: 3, inventoryNumber: 'L-3' };
const CLOSED: Partial<ReportDetail> = { status: 'resolved', closedAt: '2026-10-27T08:00:00.000Z' };

/** What the server answers from now on. */
const loads = (change: Partial<ReportDetail>) => api.getReport.mockResolvedValue({ ...REPORT, ...change });
/** The server stores a change and answers with the new state. */
const saves = (change: Partial<ReportDetail>) => {
  const { version } = REPORT;
  api.changeReport.mockResolvedValueOnce({ ...REPORT, version: version + 1, ...change });
};
const press = async (name: string) => userEvent.click(await screen.findByRole('button', { name }));
const steps = () => screen.getByRole('list', { name: 'Stav hlásenia' });
const currentStep = () => steps().querySelector('[aria-current="step"]')?.textContent;

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/reports/7']}>
      <Routes>
        <Route element={<Outlet context="light" />}>
          <Route path="reports/:id" element={<AdminReportPage />} />
          <Route path="reports" element={<p>Zoznam hlásení</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  api.getReport.mockResolvedValue(REPORT);
  api.getArea.mockResolvedValue(AREA);
  api.getReportPhoto.mockResolvedValue(new Blob(['x'], { type: 'image/jpeg' }));
  URL.createObjectURL = vi.fn(() => 'blob:photo');
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe('AdminReportPage', () => {
  it('shows the report with a contact that can be called or written to', async () => {
    renderPage();
    expect(await screen.findByText('Pohovka pri ceste')).toBeTruthy();
    expect(screen.getByRole('link', { name: '+421905123456' }).getAttribute('href')).toBe('tel:+421905123456');
    expect(screen.getByRole('link', { name: 'jana@example.test' }).getAttribute('href')).toMatch(
      /^mailto:jana@example\.test\?subject=/,
    );
    expect(await screen.findByRole('img', { name: 'Zväčšiť fotografiu 1' })).toBeTruthy();
  });

  it('makes no link of the words that stand in place of a contact when nobody checks it', async () => {
    loads({ contactPhone: 'cez susedu', contactEmail: 'nemám' });
    renderPage();
    expect(await screen.findByText('cez susedu')).toBeTruthy();
    expect(screen.getByText('nemám')).toBeTruthy();
    expect(document.querySelector('a[href^="tel:"], a[href^="mailto:"]')).toBeNull();
  });

  it('never lets the office change what the resident reported', async () => {
    renderPage();
    await screen.findByText('Pohovka pri ceste');
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.queryByRole('radio')).toBeNull();
  });

  it('leads a new report to work with one button and says what it means', async () => {
    saves({ status: 'in_progress' });
    renderPage();
    expect(await screen.findByText('Hlásenie čaká na vás')).toBeTruthy();
    expect(currentStep()).toBe('Nové');
    expect(screen.getByText(/^Obyvateľ na stránke svojho hlásenia uvidí, že sa to rieši/)).toBeTruthy();
    await press('Začať riešiť');
    expect(api.changeReport).toHaveBeenCalledWith(7, { version: 3, status: 'in_progress' });
    await waitFor(() => expect(currentStep()).toBe('Rieši sa'));
    expect(screen.queryByRole('button', { name: 'Začať riešiť' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Označiť ako vyriešené' })).toBeTruthy();
  });

  it('says what will happen before it closes a report, and lets the administrator go back', async () => {
    loads({ status: 'in_progress' });
    renderPage();
    await press('Označiť ako vyriešené');
    expect(screen.getByText(/^Na adresu jana@example\.test odíde e-mail/)).toBeTruthy();
    expect(screen.getByText(/^Na verejnej mape bude označené ako vyriešené/)).toBeTruthy();
    expect(screen.getByPlaceholderText('Napríklad: Odpad sme odviezli.')).toBeTruthy();
    await press('Späť');
    expect(screen.queryByText(/odíde e-mail/)).toBeNull();
    expect(api.changeReport).not.toHaveBeenCalled();

    await press('Označiť ako vyriešené');
    await userEvent.type(screen.getByRole('textbox', { name: 'Správa pre obyvateľa (nepovinná)' }), 'Odviezli sme ju.');
    saves({
      ...CLOSED,
      publicNote: 'Odviezli sme ju.',
      emails: [
        ...REPORT.emails,
        { id: 2, kind: 'resolved', state: 'sent', at: '2026-10-27T08:00:04.000Z', error: null },
      ],
    });
    await press('Uzavrieť hlásenie');
    expect(api.changeReport).toHaveBeenCalledWith(7, {
      version: 3,
      status: 'resolved',
      publicNote: 'Odviezli sme ju.',
    });
    await waitFor(() => expect(currentStep()).toBe('Vyriešené'));
    expect(screen.getByText(/^E-mail obyvateľovi odišiel/)).toBeTruthy();
    expect(screen.getByText('Odviezli sme ju.')).toBeTruthy();
    // The next move is nobody's; only a mistake can be put right.
    expect(screen.getByRole('button', { name: 'Otvoriť znova' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Zamietnuť hlásenie' })).toBeNull();
  });

  it('declines a report only with a reason', async () => {
    renderPage();
    await press('Zamietnuť hlásenie');
    expect(screen.getByText(/^Z verejnej mapy zmizne/)).toBeTruthy();
    const reason = screen.getByRole('textbox', { name: /^Prečo ho zamietate/ });
    await userEvent.type(reason, '  ');
    await press('Zamietnuť hlásenie');
    expect(screen.getByRole('alert').textContent).toBe('Napíšte obyvateľovi, prečo hlásenie zamietate.');
    expect(document.activeElement).toBe(reason);
    expect(api.changeReport).not.toHaveBeenCalled();
    await userEvent.type(reason, 'Nie je to náš pozemok.');
    saves({ status: 'rejected', closedAt: '2026-10-27T08:00:00.000Z' });
    await press('Zamietnuť hlásenie');
    expect(api.changeReport.mock.calls[0][1]).toMatchObject({
      status: 'rejected',
      publicNote: 'Nie je to náš pozemok.',
    });
    await waitFor(() => expect(currentStep()).toBe('Zamietnuté'));
  });

  it.each<[Partial<ReportDetail>, RegExp]>([
    [{ mail: 'no_mailbox' }, /^E-mail neodíde, lebo posielanie e-mailov ešte nie je nastavené/],
    [{ mail: 'no_address' }, /^E-mail neodíde, obyvateľ nezadal použiteľnú adresu/],
    [
      { mail: 'no_address', contactEmail: null, personalDataRemovedAt: '2026-10-26T10:00:00.000Z' },
      /^E-mail neodíde, kontakt na obyvateľa je už vymazaný/,
    ],
  ])('does not promise a letter nobody will get: %o', async (change, text) => {
    loads(change);
    renderPage();
    await press('Označiť ako vyriešené');
    expect(screen.getByText(text)).toBeTruthy();
    expect(screen.queryByText(/odíde e-mail/)).toBeNull();
  });

  it('can close the other reports of a lamp together with this one', async () => {
    loads({ ...LAMP, otherOpenForLamp: 2 });
    renderPage();
    await press('Označiť ako vyriešené');
    expect(screen.getByText(/^Lampa ostane na mape nahlásená/)).toBeTruthy();
    await userEvent.click(screen.getByRole('checkbox', { name: /^Uzavrieť aj ďalšie nevybavené hlásenia .*\(2\)/ }));
    expect(screen.getByText(/^Lampa bude na mape opäť vyzerať ako ostatné/)).toBeTruthy();
    saves({ ...LAMP, ...CLOSED });
    await press('Uzavrieť hlásenie');
    expect(api.changeReport.mock.calls[0][1]).toMatchObject({ status: 'resolved', sameLamp: true });
  });

  it('opens a closed report again', async () => {
    loads(CLOSED);
    saves({ status: 'in_progress' });
    renderPage();
    await press('Otvoriť znova');
    expect(api.changeReport).toHaveBeenCalledWith(7, { version: 3, status: 'in_progress' });
    await waitFor(() => expect(currentStep()).toBe('Rieši sa'));
  });

  it('says that a letter could not be delivered, and why', async () => {
    loads({
      ...CLOSED,
      emails: [{ id: 2, kind: 'resolved', state: 'failed', at: '2026-10-27T08:00:04.000Z', error: 'EENVELOPE 550' }],
    });
    renderPage();
    const [notice] = await screen.findAllByText(/^E-mail obyvateľovi sa nepodarilo doručiť/);
    expect(notice.textContent).toContain('poštový server túto adresu odmietol');
    expect(notice.textContent).not.toContain('550');
  });

  it('watches a letter that is just leaving, without touching a text that is being written', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const emails = (state: 'waiting' | 'sent') => [
      { id: 2, kind: 'resolved' as const, state, at: '2026-10-27T08:00:04.000Z', error: null },
    ];
    loads({ ...CLOSED, emails: emails('waiting') });
    renderPage();
    expect(await screen.findAllByText(/^E-mail obyvateľovi čaká na odoslanie/)).not.toHaveLength(0);
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await user.type(screen.getByRole('textbox', { name: /^Interná poznámka/ }), 'Volal som');
    loads({ ...CLOSED, emails: emails('sent') });
    await act(() => vi.advanceTimersByTimeAsync(5_000));
    expect(screen.getAllByText(/^E-mail obyvateľovi odišiel/)).not.toHaveLength(0);
    expect(screen.getByDisplayValue('Volal som')).toBeTruthy();
    vi.useRealTimers();
  });

  it('writes a message for the resident between the steps', async () => {
    loads({ status: 'in_progress' });
    renderPage();
    await press('Napísať správu');
    await userEvent.type(screen.getByRole('textbox', { name: 'Správa pre obyvateľa' }), 'Objednali sme diel.');
    saves({ status: 'in_progress', publicNote: 'Objednali sme diel.' });
    await press('Uložiť správu');
    expect(api.changeReport).toHaveBeenCalledWith(7, { version: 3, publicNote: 'Objednali sme diel.' });
    expect(await screen.findByRole('button', { name: 'Zmeniť správu' })).toBeTruthy();
    expect(screen.getByText('Objednali sme diel.')).toBeTruthy();
  });

  it('keeps the written text when somebody else was faster, and offers the current state', async () => {
    api.changeReport.mockRejectedValue(
      new AdminApiError('Hlásenie medzitým zmenil niekto iný.', 409, 'REPORT_CHANGED'),
    );
    renderPage();
    const note = await screen.findByRole('textbox', { name: /^Interná poznámka/ });
    await userEvent.type(note, 'Volal som pani');
    await press('Uložiť poznámku');
    expect((await screen.findByRole('alert')).textContent).toContain('medzitým zmenil');
    expect((note as HTMLTextAreaElement).value).toBe('Volal som pani');

    loads({ version: 4, status: 'in_progress', internalNote: 'Píše kolega' });
    await press('Načítať aktuálny stav');
    await waitFor(() => expect(currentStep()).toBe('Rieši sa'));
    expect(screen.getByDisplayValue('Píše kolega')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('keeps an unfinished note while the report moves on and its photographs and words are published', async () => {
    api.publishReportPhoto.mockResolvedValue({ ...REPORT, photos: [{ ...REPORT.photos[0], isPublic: true }] });
    renderPage();
    await userEvent.type(await screen.findByRole('textbox', { name: /^Interná poznámka/ }), 'Rozpísané');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Na mape' }));
    expect(api.publishReportPhoto).toHaveBeenCalledWith(7, 'photo-1', true);
    await waitFor(() =>
      expect((screen.getByRole('checkbox', { name: 'Na mape' }) as HTMLInputElement).checked).toBe(true),
    );
    saves({ descriptionPublic: true });
    await userEvent.click(screen.getByRole('checkbox', { name: /^Ukázať opis na mape/ }));
    expect(api.changeReport).toHaveBeenLastCalledWith(7, { version: 3, descriptionPublic: true });
    saves({ version: 5, status: 'in_progress' });
    await press('Začať riešiť');
    expect(api.changeReport).toHaveBeenLastCalledWith(7, { version: 4, status: 'in_progress' });
    await waitFor(() => expect(currentStep()).toBe('Rieši sa'));
    expect(screen.getByDisplayValue('Rozpísané')).toBeTruthy();
  });

  it('removes personal data only after a confirmation and then offers no contact', async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true);
    api.removePersonalData.mockResolvedValue({
      ...REPORT,
      version: 4,
      description: null,
      contactName: null,
      contactPhone: null,
      contactEmail: null,
      photos: [],
      personalDataRemovedAt: '2026-10-26T10:00:00.000Z',
      personalDataRemovedBy: 'admin',
    });
    renderPage();
    const button = await screen.findByRole('button', { name: 'Vymazať osobné údaje' });
    await user.click(button);
    expect(api.removePersonalData).not.toHaveBeenCalled();
    await user.click(button);
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(await screen.findByText(/^Osobné údaje boli vymazané .* administrátorom\.$/)).toBeTruthy();
    expect(screen.queryByText('Jana Skúšobná')).toBeNull();
    expect(screen.queryByRole('textbox', { name: /^Interná poznámka/ })).toBeNull();
    expect(screen.queryByRole('checkbox', { name: /^Ukázať opis/ })).toBeNull();
  });

  it('deletes a whole report after a confirmation and returns to the list', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    api.deleteReport.mockResolvedValue(undefined);
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Zmazať hlásenie' }));
    expect(await screen.findByText('Zoznam hlásení')).toBeTruthy();
    expect(api.deleteReport).toHaveBeenCalledWith(7);
  });

  it('leads from a lamp report to the lamp and to its other open reports, and publishes nothing', async () => {
    loads({ ...LAMP, otherOpenForLamp: 2 });
    renderPage();
    expect((await screen.findByRole('link', { name: 'L-3' })).getAttribute('href')).toBe('/street-lights/3');
    expect(screen.getByRole('link', { name: /ďalšie nevybavené hlásenia: 2/ }).getAttribute('href')).toBe(
      '/reports?lamp=3&view=list',
    );
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  it('says that a report does not exist and leads back', async () => {
    api.getReport.mockRejectedValue(new Error('Hlásenie sa nenašlo'));
    renderPage();
    expect(within(await screen.findByRole('alert')).getByText(/Hlásenie sa nenašlo/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Späť na hlásenia' }).getAttribute('href')).toBe('/reports');
  });
});
