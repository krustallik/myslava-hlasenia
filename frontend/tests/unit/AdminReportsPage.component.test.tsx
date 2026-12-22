// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { AREA } from './support/area';
import './support/leafletInJsdom';
import { AdminReportsPage } from '@admin/pages/AdminReportsPage/AdminReportsPage';

const { api } = vi.hoisted(() => ({
  api: {
    searchReports: vi.fn(),
    getReportPoints: vi.fn(),
    exportReports: vi.fn(),
    getArea: vi.fn(),
    listStreetLights: vi.fn(),
  },
}));
vi.mock('@admin/services/adminApi', () => ({ adminApi: api }));

const ROW = {
  id: 7,
  kind: 'lamp',
  category: 'dark',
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
  api.searchReports.mockResolvedValue({ items: [ROW], total: 60, page: 1, limit: 25 });
  api.getReportPoints.mockResolvedValue([ROW]);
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

  it('shows the same reports on a map and opens the one that was chosen', async () => {
    const user = userEvent.setup();
    renderPage('/reports?status=new');
    await user.click(screen.getByRole('button', { name: 'Mapa' }));
    const marker = await screen.findByRole('button', { name: /^Č\. 7: .*lampa L-3, Nové/ });
    expect(api.getReportPoints.mock.calls.at(-1)?.[0]).toMatchObject({ status: 'new' });
    await user.click(marker);
    expect(address()).toBe('/reports/7');
  });

  it('can be limited to one lamp and back', async () => {
    const user = userEvent.setup();
    renderPage('/reports?lamp=3&status=all');
    await waitFor(() => expect(lastSearch()).toMatchObject({ lightPointId: 3 }));
    await user.click(screen.getByRole('button', { name: 'Zobraziť všetky' }));
    await waitFor(() => expect(lastSearch().lightPointId).toBeUndefined());
  });

  it('ignores unknown values in the address', async () => {
    renderPage('/reports?kind=ufo&category=dark&status=lost&period=never&lamp=-1&sortBy=password');
    await screen.findByRole('link', { name: '7' });
    expect(lastSearch()).toMatchObject({ status: 'open', period: 'all', sortBy: 'id' });
    expect(lastSearch().kind ?? lastSearch().category ?? lastSearch().lightPointId).toBeUndefined();
  });
});
