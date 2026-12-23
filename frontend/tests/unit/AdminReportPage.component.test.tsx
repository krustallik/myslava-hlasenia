// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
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
  otherOpenForLamp: 0,
};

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
    expect((screen.getByRole('button', { name: 'Uložiť zmeny' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('saves all changes at once, with the version they were based on', async () => {
    const user = userEvent.setup();
    api.changeReport.mockResolvedValue({ ...REPORT, version: 4, status: 'resolved', publicNote: 'Odviezli sme ju.' });
    renderPage();
    await user.click(await screen.findByRole('radio', { name: 'Vyriešené' }));
    await user.type(screen.getByRole('textbox', { name: /^Vyjadrenie úradu/ }), 'Odviezli sme ju.');
    await user.click(screen.getByRole('checkbox', { name: /^Zverejniť opis/ }));
    await user.click(screen.getByRole('button', { name: 'Uložiť zmeny' }));
    expect(api.changeReport).toHaveBeenCalledWith(7, {
      version: 3,
      status: 'resolved',
      category: 'dump',
      publicNote: 'Odviezli sme ju.',
      internalNote: '',
      descriptionPublic: true,
    });
    await waitFor(() =>
      expect((screen.getByRole('button', { name: 'Uložiť zmeny' }) as HTMLButtonElement).disabled).toBe(true),
    );
  });

  it('keeps the written text when somebody else was faster, and offers the current state', async () => {
    const user = userEvent.setup();
    api.changeReport.mockRejectedValue(
      new AdminApiError('Hlásenie medzitým zmenil niekto iný.', 409, 'REPORT_CHANGED'),
    );
    renderPage();
    const note = await screen.findByRole('textbox', { name: /^Interná poznámka/ });
    await user.type(note, 'Volal som pani');
    await user.click(screen.getByRole('button', { name: 'Uložiť zmeny' }));
    expect((await screen.findByRole('alert')).textContent).toContain('medzitým zmenil');
    expect((note as HTMLTextAreaElement).value).toBe('Volal som pani');

    api.getReport.mockResolvedValue({ ...REPORT, version: 4, status: 'in_progress' });
    await user.click(screen.getByRole('button', { name: 'Načítať aktuálny stav' }));
    await waitFor(() =>
      expect((screen.getByRole('radio', { name: 'Rieši sa' }) as HTMLInputElement).checked).toBe(true),
    );
  });

  it('publishes a photograph without losing an unfinished note', async () => {
    const user = userEvent.setup();
    api.publishReportPhoto.mockResolvedValue({ ...REPORT, photos: [{ ...REPORT.photos[0], isPublic: true }] });
    renderPage();
    const note = await screen.findByRole('textbox', { name: /^Vyjadrenie úradu/ });
    await user.type(note, 'Rozpísané');
    await user.click(screen.getByRole('checkbox', { name: 'Na mape' }));
    expect(api.publishReportPhoto).toHaveBeenCalledWith(7, 'photo-1', true);
    await waitFor(() =>
      expect((screen.getByRole('checkbox', { name: 'Na mape' }) as HTMLInputElement).checked).toBe(true),
    );
    expect((note as HTMLTextAreaElement).value).toBe('Rozpísané');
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
    expect(screen.queryByRole('checkbox', { name: /^Zverejniť opis/ })).toBeNull();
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
    api.getReport.mockResolvedValue({
      ...REPORT,
      kind: 'lamp',
      category: 'dark',
      lightPointId: 3,
      inventoryNumber: 'L-3',
      otherOpenForLamp: 2,
    });
    renderPage();
    expect((await screen.findByRole('link', { name: 'L-3' })).getAttribute('href')).toBe('/street-lights/3');
    expect(screen.getByRole('link', { name: /ďalšie nevybavené hlásenia: 2/ }).getAttribute('href')).toBe(
      '/reports?lamp=3',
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
