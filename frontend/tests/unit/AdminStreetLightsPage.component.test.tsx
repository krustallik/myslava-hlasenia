// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { adminAccount } from './support/adminAccount';
import { AREA } from './support/area';
import './support/leafletInJsdom';
import type { AdminStreetLightRow, AdminUser } from '@admin/types/admin';

const { api, auth } = vi.hoisted(() => ({
  api: {
    listStreetLights: vi.fn(),
    exportStreetLights: vi.fn(),
    listLampPoints: vi.fn(),
    createStreetLight: vi.fn(),
    getArea: vi.fn(),
  },
  auth: { admin: null as AdminUser | null },
}));
vi.mock('@admin/services/adminApi', () => ({ adminApi: api }));
vi.mock('@admin/context/AdminAuthContext', () => ({ useAdminAuth: () => auth }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function row(overrides: Partial<AdminStreetLightRow> = {}): AdminStreetLightRow {
  return {
    id: 11,
    inventory_number: 'LP-11',
    latitude: '48.72',
    longitude: '21.25',
    created_at: '2026-10-01T00:00:00.000Z',
    updated_at: '2026-10-01T00:00:00.000Z',
    ...overrides,
  };
}

function CurrentUrl() {
  const location = useLocation();
  return <output aria-label="Aktuálna URL">{location.search}</output>;
}

function renderInventory(path = '/svietidla') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <CurrentUrl />
      <Routes>
        <Route element={<Outlet context="light" />}>
          <Route path="*" element={<AdminStreetLightsPage />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

function page(items: AdminStreetLightRow[] = [row()], total = items.length, totalPages = 1) {
  return { items, pagination: { page: 1, limit: 25, total, totalPages } };
}

let AdminStreetLightsPage: typeof import('@admin/pages/AdminStreetLightsPage/AdminStreetLightsPage').AdminStreetLightsPage;

beforeEach(async () => {
  // The page remembers which part of the map was seen; every test starts as a new visit.
  vi.resetModules();
  auth.admin = adminAccount();
  ({ AdminStreetLightsPage } = await import('@admin/pages/AdminStreetLightsPage/AdminStreetLightsPage'));
  api.listStreetLights.mockResolvedValue(page());
  api.exportStreetLights.mockResolvedValue(undefined);
  api.getArea.mockResolvedValue(AREA);
  api.listLampPoints.mockResolvedValue([
    { id: 11, number: 'LP-11', latitude: 48.701, longitude: 21.201, reportedAt: null },
    { id: 12, number: 'LP-12', latitude: 48.709, longitude: 21.209, reportedAt: '2026-10-20T08:00:00.000Z' },
  ]);
});

describe('AdminStreetLightsPage', () => {
  it('renders only the lamp ID and coordinates with detail links', async () => {
    api.listStreetLights.mockResolvedValueOnce(
      page([row(), row({ id: 12, inventory_number: 'SOL 001, Aténska', latitude: '48.7', longitude: '21.3' })], 2),
    );
    renderInventory();

    expect(await screen.findByRole('heading', { name: 'Svetelné body (2)' })).toBeTruthy();
    const headers = screen
      .getAllByRole('columnheader')
      .map((header) => header.textContent?.replace(/[▲▼↑↓↕]/g, '').trim());
    expect(headers).toEqual(['ID', 'Číslo stožiara', 'Šírka', 'Dĺžka', 'Akcie']);
    const firstRow = screen.getByText('LP-11').closest('tr');
    expect(firstRow?.textContent).toContain('48.72');
    expect(firstRow?.textContent).toContain('21.25');
    expect(firstRow?.querySelector('a[href$="/11"]')?.textContent).toBe('Detail');
    expect(firstRow?.querySelector('a[href$="/11/edit"]')?.textContent).toBe('Upraviť');
    expect(screen.getByText('SOL 001, Aténska')).toBeTruthy();
    // Only the (phone-only) sort selector remains; no period, status, type or district filters.
    expect(screen.getAllByRole('combobox')).toHaveLength(1);
    expect(screen.queryByRole('combobox', { name: 'Obdobie hlásení' })).toBeNull();
    expect(api.listStreetLights).toHaveBeenCalledWith(expect.not.objectContaining({ status: expect.anything() }));
  });

  it('debounces and normalizes search, resets the page, and sends server sort parameters', async () => {
    api.listStreetLights.mockResolvedValue(page([], 0));
    const user = userEvent.setup();
    renderInventory('/svietidla?page=3');
    await screen.findByText(/Pre zadaný výber/);
    await user.type(screen.getByRole('searchbox', { name: 'Hľadať svetelný bod' }), '  LP-22  ');
    await waitFor(() => expect(screen.getByLabelText('Aktuálna URL').textContent).toContain('search=LP-22'));
    expect(screen.getByLabelText('Aktuálna URL').textContent).not.toContain('page=');
    await waitFor(() =>
      expect(api.listStreetLights).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'LP-22' })),
    );
    await user.click(screen.getByRole('button', { name: 'Zoradiť podľa Číslo stožiara, vzostupne' }));
    await waitFor(() =>
      expect(api.listStreetLights).toHaveBeenLastCalledWith(
        expect.objectContaining({ sortBy: 'inventory_number', sortOrder: 'asc' }),
      ),
    );
  });

  it('normalizes invalid URL sorting and resets the search filter', async () => {
    const user = userEvent.setup();
    renderInventory('/svietidla?sortBy=address&sortOrder=sideways&search=LP-3');
    await screen.findByRole('heading', { name: /Svetelné body/ });
    expect(api.listStreetLights).toHaveBeenCalledWith(
      expect.objectContaining({ sortBy: 'id', sortOrder: 'asc', search: 'LP-3' }),
    );
    await user.click(screen.getByRole('button', { name: 'Vymazať filtre' }));
    await waitFor(() =>
      expect(screen.getByLabelText('Aktuálna URL').textContent).toBe('?sortBy=address&sortOrder=sideways'),
    );
    expect((screen.getByRole('button', { name: 'Vymazať filtre' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('toggles an existing descending sort back to ascending and clears the search', async () => {
    const user = userEvent.setup();
    renderInventory('/svietidla?search=LP-9&sortBy=inventory_number&sortOrder=desc&page=2');
    await screen.findByText('LP-11');
    expect(api.listStreetLights).toHaveBeenCalledWith(
      expect.objectContaining({
        search: 'LP-9',
        sortBy: 'inventory_number',
        sortOrder: 'desc',
        page: 2,
      }),
    );
    await user.click(screen.getByRole('button', { name: 'Zmeniť zoradenie Číslo stožiara na vzostupné' }));
    await waitFor(() =>
      expect(api.listStreetLights).toHaveBeenLastCalledWith(expect.objectContaining({ sortOrder: 'asc' })),
    );
    await user.clear(screen.getByRole('searchbox', { name: 'Hľadať svetelný bod' }));
    await waitFor(() => expect(screen.getByLabelText('Aktuálna URL').textContent).not.toContain('search='));
    await waitFor(() => expect(api.listStreetLights).toHaveBeenLastCalledWith(expect.objectContaining({ search: '' })));
  });

  it('shows loading, a bounded list error, and an empty state', async () => {
    let resolveRows!: (value: ReturnType<typeof page>) => void;
    api.listStreetLights.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveRows = resolve;
        }),
    );
    renderInventory();
    expect(screen.getByText('Načítavam svetelné body…')).toBeTruthy();
    resolveRows(page([], 0));
    expect(await screen.findByText(/Pre zadaný výber sa nenašli/)).toBeTruthy();

    cleanup();
    api.listStreetLights.mockRejectedValueOnce(new Error('inventory unavailable'));
    renderInventory();
    expect((await screen.findByRole('alert')).textContent).toContain('inventory unavailable');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Svetelné body');
    api.listStreetLights.mockResolvedValueOnce(page([row({})]));
    await userEvent.setup().click(screen.getByRole('button', { name: 'Skúsiť znova' }));
    expect(await screen.findByText('LP-11')).toBeTruthy();
  });

  it('leaves report counts to the statistics and does not send a report period', async () => {
    api.listStreetLights.mockResolvedValue(page([row({ report_count: 3, last_report: '2026-10-30T16:04:00.000Z' })]));
    renderInventory('/svietidla?period=week');
    await screen.findByText('LP-11');
    expect(screen.queryByRole('columnheader', { name: /Hlásenia|Posledné/ })).toBeNull();
    expect(screen.queryByText('3')).toBeNull();
    for (const [args] of api.listStreetLights.mock.calls) expect(args).not.toHaveProperty('period');
  });

  it('keeps the table and pagination mounted while the next page loads', async () => {
    api.listStreetLights.mockResolvedValueOnce(page([row()], 60, 3));
    const user = userEvent.setup();
    renderInventory();
    await screen.findByText('LP-11');
    const table = screen.getByRole('table');
    let resolveNext!: (value: ReturnType<typeof page>) => void;
    api.listStreetLights.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveNext = resolve;
        }),
    );
    await user.click(screen.getByRole('button', { name: 'Ďalšia strana' }));
    expect(await screen.findByText('Načítavam svetelné body…')).toBeTruthy();
    // Nothing is torn down: same table element, old rows still visible, pagination still there.
    expect(screen.getByRole('table')).toBe(table);
    expect(screen.getByText('LP-11')).toBeTruthy();
    expect(table.parentElement?.getAttribute('aria-busy')).toBe('true');
    expect(screen.getByRole('navigation', { name: 'Stránkovanie' })).toBeTruthy();
    resolveNext(page([row({ id: 40, inventory_number: 'LP-40' })], 60, 3));
    expect(await screen.findByText('LP-40')).toBeTruthy();
    expect(screen.getByRole('table')).toBe(table);
    expect(table.parentElement?.getAttribute('aria-busy')).toBe('false');
  });

  it('exports the current normalized search from one menu and reports export errors without losing the list', async () => {
    const user = userEvent.setup();
    renderInventory('/svietidla?search=%20LP-9%20');
    await screen.findByText('LP-11');
    expect(screen.queryByRole('button', { name: 'Export CSV' })).toBeNull();
    const exportButton = () => screen.getByRole('button', { name: /^Export/ });
    await user.click(exportButton());
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['CSV', 'JSON', 'GeoJSON']);
    await user.click(screen.getByRole('menuitem', { name: 'CSV' }));
    await waitFor(() => expect(api.exportStreetLights).toHaveBeenCalledWith('csv', { search: 'LP-9' }));
    expect(screen.queryByRole('menu')).toBeNull();
    api.exportStreetLights.mockRejectedValueOnce(new Error('export unavailable'));
    await user.click(exportButton());
    await user.click(screen.getByRole('menuitem', { name: 'JSON' }));
    expect(await screen.findByText('export unavailable')).toBeTruthy();
    expect(screen.getByText('LP-11')).toBeTruthy();
    api.exportStreetLights.mockRejectedValueOnce({ internal: 'private' });
    await user.click(exportButton());
    await user.click(screen.getByRole('menuitem', { name: 'CSV' }));
    expect(await screen.findByText('Export zlyhal')).toBeTruthy();
    await user.click(exportButton());
    await user.click(screen.getByRole('menuitem', { name: 'GeoJSON' }));
    expect(api.exportStreetLights).toHaveBeenLastCalledWith('geojson', expect.any(Object));
  });

  it('closes the export menu with Escape or a click outside', async () => {
    const user = userEvent.setup();
    renderInventory();
    await screen.findByText('LP-11');
    await user.click(screen.getByRole('button', { name: /^Export/ }));
    expect(screen.getByRole('menu')).toBeTruthy();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
    await user.click(screen.getByRole('button', { name: /^Export/ }));
    await user.click(document.body);
    expect(screen.queryByRole('menu')).toBeNull();
  });
});

describe('the map of lamps', () => {
  /** The map of the tests is 800 × 600 points and starts with 48.705 and 21.205 in the middle. */
  const clickMap = (x = 400, y = 300) =>
    fireEvent.click(document.querySelector('.leaflet-container')!, { clientX: x, clientY: y });
  const openMap = async () => {
    renderInventory('/street-lights?view=map');
    await screen.findByRole('button', { name: 'Lampa LP-11' });
  };
  const windowOf = async (name: string | RegExp) => within(await screen.findByRole('dialog', { name }));

  it('takes the place of a new lamp from a click and asks only for its number', async () => {
    const user = userEvent.setup();
    api.createStreetLight.mockResolvedValue(
      row({ id: 13, inventory_number: 'LP-13', latitude: '48.705', longitude: '21.205' }),
    );
    await openMap();
    clickMap();
    const question = await windowOf('Nová lampa');
    const number = question.getByRole('textbox', { name: 'Číslo stožiara' });
    expect(document.activeElement).toBe(number);
    expect(question.getAllByRole('textbox')).toHaveLength(1);
    await user.type(number, ' LP-13 {Enter}');
    expect(api.createStreetLight).toHaveBeenCalledWith({
      inventoryNumber: 'LP-13',
      latitude: expect.closeTo(48.705, 4),
      longitude: expect.closeTo(21.205, 4),
    });
    const added = await windowOf('Lampa LP-13');
    expect(added.getByRole('status').textContent).toMatch(/^Lampa je pridaná/);
    expect(screen.getByRole('button', { name: 'Lampa LP-13' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Svetelné body (3)' })).toBeTruthy();

    // The next one starts with an empty number.
    clickMap(300, 200);
    const next = await windowOf('Nová lampa');
    expect((next.getByRole('textbox') as HTMLInputElement).value).toBe('');
  });

  it('keeps the typed number while the place is being corrected', async () => {
    const user = userEvent.setup();
    api.createStreetLight.mockResolvedValue(row({ id: 13, inventory_number: 'LP-13' }));
    await openMap();
    clickMap();
    await user.type((await windowOf('Nová lampa')).getByRole('textbox'), 'LP-13');
    const shownPlace = () => screen.getByText(/^Poloha: 48\.705/).textContent;
    const first = shownPlace();
    clickMap(460, 300);
    await waitFor(() => expect(shownPlace()).not.toBe(first));
    const question = await windowOf('Nová lampa');
    expect((question.getByRole('textbox') as HTMLInputElement).value).toBe('LP-13');
    await user.click(question.getByRole('button', { name: 'Pridať lampu' }));
    expect(api.createStreetLight.mock.calls[0][0].longitude).toBeGreaterThan(21.205);
  });

  it('says next to the number why the lamp cannot be added', async () => {
    const user = userEvent.setup();
    api.createStreetLight.mockRejectedValue(new Error('Číslo stožiara LP-11 už v evidencii existuje'));
    await openMap();
    clickMap();
    const question = await windowOf('Nová lampa');
    await user.click(question.getByRole('button', { name: 'Pridať lampu' }));
    expect(question.getByRole('alert').textContent).toBe('Zadajte číslo stožiara');
    expect(api.createStreetLight).not.toHaveBeenCalled();
    await user.type(question.getByRole('textbox'), 'LP-11');
    await user.click(question.getByRole('button', { name: 'Pridať lampu' }));
    expect(await question.findByText('Číslo stožiara LP-11 už v evidencii existuje')).toBeTruthy();
    expect((question.getByRole('textbox') as HTMLInputElement).value).toBe('LP-11');
  });

  it('takes no lamp far behind the border', async () => {
    await openMap();
    clickMap(2, 300);
    const outside = await windowOf('Toto miesto je mimo Myslavy');
    expect(outside.queryByRole('textbox')).toBeNull();
  });

  it('shows above a lamp whether it is reported, and leads to its reports and to a change', async () => {
    const user = userEvent.setup();
    await openMap();
    await user.click(await screen.findByRole('button', { name: 'Lampa LP-11' }));
    const quiet = await windowOf('Lampa LP-11');
    expect(quiet.getByText('Nemá žiadne nevybavené hlásenie.')).toBeTruthy();
    expect(quiet.getAllByRole('link').map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Hlásenia lampy', '/reports?lamp=11&status=all&view=list'],
      ['Upraviť alebo presunúť', '/street-lights/11/edit'],
      ['Detail', '/street-lights/11'],
    ]);
    await user.click(screen.getByRole('button', { name: 'Lampa LP-12, nahlásená' }));
    expect((await windowOf('Lampa LP-12')).getByText(/^Nahlásená od 20\. 10\. 2026/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Zavrieť' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens at once for an administrator who likes it more', async () => {
    const user = userEvent.setup();
    auth.admin = adminAccount({ lampsView: 'map' });
    renderInventory('/street-lights');
    expect(await screen.findByRole('button', { name: 'Lampa LP-11' })).toBeTruthy();
    const views = within(screen.getByRole('group', { name: 'Zobrazenie' })).getAllByRole('button');
    expect(views.map(({ textContent }) => textContent)).toEqual(['Mapa', 'Zoznam']);
    await user.click(views[1]);
    expect(screen.getByLabelText('Aktuálna URL').textContent).toBe('?view=list');
    expect(await screen.findByText('LP-11')).toBeTruthy();
  });

  it('opens at the lamp of the address, and is where a new lamp is added', async () => {
    const user = userEvent.setup();
    renderInventory('/street-lights?view=map&lamp=12');
    expect(await windowOf('Lampa LP-12')).toBeTruthy();
    expect(api.listStreetLights).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Zoznam' }));
    expect(screen.getByLabelText('Aktuálna URL').textContent).toBe('');
    await user.click(await screen.findByRole('link', { name: 'Nová lampa' }));
    expect(screen.getByLabelText('Aktuálna URL').textContent).toBe('?view=map');
    expect((await screen.findByRole('link', { name: 'zadajte ich ručne' })).getAttribute('href')).toBe(
      '/street-lights/new',
    );
  });
});
