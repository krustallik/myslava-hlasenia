// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { adminAccount } from './support/adminAccount';
import { AREA } from './support/area';
import './support/leafletInJsdom';
import { AdminReportsPage } from '@admin/pages/AdminReportsPage/AdminReportsPage';
import { lastReports } from '@admin/pages/AdminReportsPage/lastReports';
import type { AdminUser } from '@admin/types/admin';

const { api, auth } = vi.hoisted(() => ({
  api: {
    searchReports: vi.fn(),
    getReportPoints: vi.fn(),
    getReport: vi.fn(),
    getReportPhoto: vi.fn(),
    exportReports: vi.fn(),
    getArea: vi.fn(),
    listStreetLights: vi.fn(),
  },
  auth: { admin: null as AdminUser | null },
}));
vi.mock('@admin/services/adminApi', () => ({ adminApi: api }));
vi.mock('@admin/context/AdminAuthContext', () => ({ useAdminAuth: () => auth }));

const ROW = {
  id: 7,
  kind: 'lamp',
  category: 'not_lit',
  status: 'new',
  latitude: 48.705,
  longitude: 21.205,
  submittedAt: '2026-10-25T10:00:00.000Z',
  closedAt: null,
  lightPointId: 3,
  inventoryNumber: 'L-3',
  description: 'Nesvieti od pondelka',
  photoCount: 2,
};

const DETAIL = {
  ...ROW,
  contactName: 'Jana Skúšobná',
  contactPhone: '+421905123456',
  contactEmail: 'jana@example.test',
  publicNote: null,
  photos: [{ id: 'photo-1', width: 800, height: 600, isPublic: false }],
};

function Address() {
  const { pathname, search } = useLocation();
  return <output aria-label="Adresa">{pathname + search}</output>;
}

const renderPage = (address = '/reports') =>
  render(
    <MemoryRouter initialEntries={[address]}>
      <Address />
      <Routes>
        <Route element={<Outlet context="light" />}>
          <Route path="reports" element={<AdminReportsPage />} />
          <Route path="reports/:id" element={<p>Detail</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
const address = () => screen.getByLabelText('Adresa').textContent;
const lastSearch = () => api.searchReports.mock.calls.at(-1)?.[0];

beforeEach(() => {
  auth.admin = adminAccount();
  api.searchReports.mockResolvedValue({ items: [ROW], total: 60, page: 1, limit: 25 });
  api.getReportPoints.mockResolvedValue([ROW]);
  api.getReport.mockResolvedValue(DETAIL);
  api.getReportPhoto.mockResolvedValue(new Blob(['x'], { type: 'image/jpeg' }));
  URL.createObjectURL = vi.fn(() => 'blob:photo');
  URL.revokeObjectURL = vi.fn();
  api.getArea.mockResolvedValue(AREA);
  api.exportReports.mockResolvedValue(undefined);
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('AdminReportsPage', () => {
  it('starts with what is still to be done, the newest first', async () => {
    renderPage();
    expect((await screen.findByRole('link', { name: '7' })).getAttribute('href')).toBe('/reports/7');
    expect(lastSearch()).toMatchObject({ status: 'open', page: 1, sortBy: 'id', sortOrder: 'desc' });
    const row = screen.getByRole('link', { name: '7' }).closest('tr');
    expect(row?.textContent).toContain('lampa L-3');
    expect(row?.textContent).toContain('2 fotografie');
  });

  it('narrows the list, forgetting the category together with its kind', async () => {
    const user = userEvent.setup();
    renderPage('/reports?page=2');
    await screen.findByRole('link', { name: '7' });
    expect(screen.queryByRole('combobox', { name: 'Čo sa stalo' })).toBeNull();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Druh' }), 'disorder');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Čo sa stalo' }), 'parking');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Stav' }), 'all');
    await waitFor(() => expect(lastSearch()).toMatchObject({ kind: 'disorder', category: 'parking', page: 1 }));
    expect(lastSearch().status).toBeUndefined();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Druh' }), 'lamp');
    await waitFor(() => expect(lastSearch()).toMatchObject({ kind: 'lamp', category: undefined }));
  });

  it('keeps a searched name out of the address', async () => {
    const user = userEvent.setup();
    renderPage();
    const field = await screen.findByRole('searchbox', { name: 'Hľadať' });
    await user.type(field, 'Nováková');
    await waitFor(() => expect(lastSearch().search).toBe('Nováková'));
    expect(address()).toBe('/reports');
    await user.click(screen.getByRole('button', { name: 'Export CSV' }));
    expect(api.exportReports.mock.calls[0][0]).toMatchObject({ search: 'Nováková', status: 'open' });
    await user.clear(field);
    await waitFor(() => expect(lastSearch().search).toBe(''));
  });

  it('opens a report by a click anywhere in its row, but not by selecting a text in it', async () => {
    const user = userEvent.setup();
    renderPage();
    const words = await screen.findByText(/Nesvieti od pondelka/);
    const selection = vi.spyOn(window, 'getSelection').mockReturnValue({ toString: () => 'pondelka' } as Selection);
    await user.click(words);
    expect(address()).toBe('/reports');
    selection.mockRestore();
    await user.click(words);
    expect(address()).toBe('/reports/7');
  });

  it('shows everything about the chosen report in a window above its marker', async () => {
    const user = userEvent.setup();
    renderPage('/reports?status=new');
    await user.click(screen.getByRole('button', { name: 'Mapa' }));
    const marker = await screen.findByRole('button', { name: /^Č\. 7: .*lampa L-3, Nové/ });
    expect(api.getReportPoints.mock.calls.at(-1)?.[0]).toMatchObject({ status: 'new' });
    await user.click(marker);
    const window = within(within(screen.getByRole('region', { name: 'Mapa hlásení' })).getByRole('dialog'));
    expect(window.getByRole('heading', { name: /Nesvieti/ })).toBeTruthy();
    expect(window.getByText('Nové')).toBeTruthy();
    expect(await window.findByText('Nesvieti od pondelka')).toBeTruthy();
    expect(window.getByRole('link', { name: '+421905123456' }).getAttribute('href')).toBe('tel:+421905123456');
    expect(await window.findByRole('img', { name: 'Fotografia 1' })).toBeTruthy();
    expect(api.getReport).toHaveBeenCalledWith(7);
    expect(address()).toBe('/reports?status=new&view=map');
    expect(lastReports()).toBe('/reports?status=new&view=map');
    await user.click(window.getByRole('link', { name: 'Otvoriť a vybaviť' }));
    expect(address()).toBe('/reports/7');
  });

  it('closes the window by a click on the map next to it', async () => {
    const user = userEvent.setup();
    renderPage('/reports?view=map');
    await user.click(await screen.findByRole('button', { name: /^Č\. 7/ }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.click(document.querySelector('.leaflet-container')!, { clientX: 10, clientY: 10 });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('puts the reports of one lamp behind one marker, with the most urgent status', async () => {
    const user = userEvent.setup();
    api.getReportPoints.mockResolvedValue([
      { ...ROW, id: 9, status: 'resolved' },
      { ...ROW, id: 8, status: 'in_progress', category: 'tilted' },
      ROW,
    ]);
    renderPage('/reports?view=map');
    await user.click(await screen.findByRole('button', { name: 'Lampa L-3: 3 hlásenia, Nové' }));
    expect(screen.queryByRole('button', { name: /^Č\. / })).toBeNull();
    const window = within(screen.getByRole('dialog', { name: /Lampa L-3/ }));
    expect(window.getAllByRole('link').map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Č. 9: Nesvieti', '/reports/9'],
      ['Č. 8: Naklonený stĺp', '/reports/8'],
      ['Č. 7: Nesvieti', '/reports/7'],
    ]);
    expect(api.getReport).not.toHaveBeenCalled();
  });

  it('can be limited to one lamp and back', async () => {
    const user = userEvent.setup();
    renderPage('/reports?lamp=3&status=all');
    await waitFor(() => expect(lastSearch()).toMatchObject({ lightPointId: 3 }));
    await user.click(screen.getByRole('button', { name: 'Zobraziť všetky' }));
    await waitFor(() => expect(lastSearch().lightPointId).toBeUndefined());
  });

  it('opens with the view its administrator likes more, and offers the other one second', async () => {
    const user = userEvent.setup();
    auth.admin = adminAccount({ reportsView: 'map' });
    renderPage('/reports?status=new');
    await screen.findByRole('button', { name: /^Č\. 7/ });
    expect(api.searchReports).not.toHaveBeenCalled();
    const views = within(screen.getByRole('group', { name: 'Zobrazenie' })).getAllByRole('button');
    expect(views.slice(0, 2).map(({ textContent }) => textContent)).toEqual(['Mapa', 'Zoznam']);
    await user.click(views[1]);
    expect(address()).toBe('/reports?status=new&view=list');
    expect(await screen.findByRole('link', { name: '7' })).toBeTruthy();
    await user.click(views[0]);
    expect(address()).toBe('/reports?status=new');
  });

  it('ignores unknown values in the address', async () => {
    renderPage('/reports?kind=ufo&category=not_lit&status=lost&period=never&lamp=-1&sortBy=password');
    await screen.findByRole('link', { name: '7' });
    expect(lastSearch()).toMatchObject({ status: 'open', period: 'all', sortBy: 'id' });
    expect(lastSearch().kind ?? lastSearch().category ?? lastSearch().lightPointId).toBeUndefined();
  });
});
