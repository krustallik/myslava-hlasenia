// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { AREA } from './support/area';
import './support/leafletInJsdom';
import { AdminStreetLightFormPage } from '@admin/pages/AdminStreetLightFormPage/AdminStreetLightFormPage';

const { api } = vi.hoisted(() => ({
  api: {
    getStreetLight: vi.fn(),
    createStreetLight: vi.fn(),
    updateStreetLight: vi.fn(),
    getArea: vi.fn(),
  },
}));
vi.mock('@admin/services/adminApi', () => ({ adminApi: api }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const light = {
  id: 19,
  inventory_number: 'SYN-LP-19',
  latitude: '48.7164',
  longitude: '21.2611',
  created_at: '2026-10-01T10:00:00.000Z',
  updated_at: '2026-10-01T10:00:00.000Z',
};

function LocationProbe() {
  const location = useLocation();
  return <output aria-label="Aktuálna URL">{location.pathname}</output>;
}

function renderForm(path = '/street-lights/new') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <LocationProbe />
      <Routes>
        <Route element={<Outlet context="light" />}>
          <Route path="/street-lights/new" element={<AdminStreetLightFormPage />} />
          <Route path="/street-lights/:id/edit" element={<AdminStreetLightFormPage />} />
        </Route>
        <Route path="/street-lights/:id" element={<p>Detail svetelného bodu</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

async function fillValidForm(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Číslo stožiara *'), 'SYN-NEW-1');
  await user.clear(screen.getByLabelText('Zemepisná šírka *'));
  await user.type(screen.getByLabelText('Zemepisná šírka *'), '48.7164');
  await user.clear(screen.getByLabelText('Zemepisná dĺžka *'));
  await user.type(screen.getByLabelText('Zemepisná dĺžka *'), '21.2611');
}

describe('AdminStreetLightFormPage', () => {
  beforeEach(() => {
    api.getArea.mockResolvedValue(AREA);
    api.getStreetLight.mockResolvedValue(light);
    api.createStreetLight.mockResolvedValue({ ...light, id: 20 });
    api.updateStreetLight.mockResolvedValue(light);
  });

  it('blocks an invalid create and shows validation for required inventory and coordinate fields', async () => {
    const user = userEvent.setup();
    renderForm();
    await user.click(screen.getByRole('button', { name: 'Uložiť' }));
    expect(await screen.findByText('Zadajte číslo stožiara')).toBeTruthy();
    expect(screen.getAllByText('Zadajte platnú zemepisnú šírku').length).toBe(1);
    expect(screen.getAllByText('Zadajte platnú zemepisnú dĺžku').length).toBe(1);
    expect(api.createStreetLight).not.toHaveBeenCalled();
  });

  it('creates a validated inventory record and routes to its detail', async () => {
    const user = userEvent.setup();
    renderForm();
    await fillValidForm(user);
    await user.click(screen.getByRole('button', { name: 'Uložiť' }));

    await waitFor(() =>
      expect(api.createStreetLight).toHaveBeenCalledWith({
        inventoryNumber: 'SYN-NEW-1',
        latitude: 48.7164,
        longitude: 21.2611,
      }),
    );
    expect(await screen.findByText('Detail svetelného bodu')).toBeTruthy();
    expect(screen.getByLabelText('Aktuálna URL').textContent).toBe('/street-lights/20');
  });

  it('offers only the lamp ID and the two coordinates', async () => {
    renderForm();
    expect(screen.getByLabelText('Číslo stožiara *')).toBeTruthy();
    expect(screen.getByLabelText('Zemepisná šírka *')).toBeTruthy();
    expect(screen.getByLabelText('Zemepisná dĺžka *')).toBeTruthy();
    for (const removed of [
      'Externé ID (nepovinné)',
      'Adresa / ulica',
      'Okres / lokalita',
      'Typ svietidla',
      'Technický stav',
    ]) {
      expect(screen.queryByLabelText(removed)).toBeNull();
    }
    expect(screen.getAllByRole('textbox').length + screen.getAllByRole('spinbutton').length).toBe(3);
  });

  it('loads an inventory record and saves edits', async () => {
    const user = userEvent.setup();
    renderForm('/street-lights/19/edit');
    expect(((await screen.findByLabelText('Číslo stožiara *')) as HTMLInputElement).value).toBe('SYN-LP-19');
    expect((screen.getByLabelText('Zemepisná šírka *') as HTMLInputElement).value).toBe('48.7164');
    await user.clear(screen.getByLabelText('Číslo stožiara *'));
    await user.type(screen.getByLabelText('Číslo stožiara *'), 'SYN-LP-19-EDIT');
    await user.click(screen.getByRole('button', { name: 'Uložiť' }));

    await waitFor(() =>
      expect(api.updateStreetLight).toHaveBeenCalledWith(
        19,
        { inventoryNumber: 'SYN-LP-19-EDIT', latitude: 48.7164, longitude: 21.2611 },
        light.updated_at,
      ),
    );
    expect(await screen.findByText('Detail svetelného bodu')).toBeTruthy();
  });

  it.each([
    [new Error('Inventory read failed'), 'Inventory read failed'],
    [{ status: 503 }, 'Načítanie zlyhalo'],
  ])('renders a load failure without exposing an editable partial record', async (failure, message) => {
    api.getStreetLight.mockRejectedValueOnce(failure);
    renderForm('/street-lights/19/edit');
    expect(await screen.findByText(message)).toBeTruthy();
    expect(screen.queryByRole('form')).toBeNull();
    expect(api.updateStreetLight).not.toHaveBeenCalled();
  });

  it.each([
    [new Error('Inventory write conflict'), 'Inventory write conflict'],
    [{ status: 503 }, 'Uloženie zlyhalo'],
  ])('keeps the form available and reports a safe write error', async (failure, message) => {
    api.createStreetLight.mockRejectedValueOnce(failure);
    const user = userEvent.setup();
    renderForm();
    await fillValidForm(user);
    await user.click(screen.getByRole('button', { name: 'Uložiť' }));
    expect(await screen.findByText(message)).toBeTruthy();
    expect(screen.getByLabelText('Číslo stožiara *')).toBeTruthy();
    expect(screen.getByLabelText('Aktuálna URL').textContent).toBe('/street-lights/new');
  });

  it('fills the coordinates from a click on the map and warns about a place outside Myslava', async () => {
    renderForm();
    const map = await screen.findByRole('region', { name: 'Mapa na výber polohy' });
    await waitFor(() => expect(map.querySelector('.leaflet-container')).toBeTruthy());
    fireEvent.click(map.querySelector('.leaflet-container')!, { clientX: 400, clientY: 300 });
    const latitude = screen.getByLabelText('Zemepisná šírka *') as HTMLInputElement;
    await waitFor(() => expect(Number(latitude.value)).toBeCloseTo(48.705, 2));
    // The border is at 48.72: a lamp may stand up to 100 metres behind it.
    for (const near of [latitude.value, '48.7205']) {
      fireEvent.change(latitude, { target: { value: near } });
      expect(screen.queryByText('Toto miesto je mimo Myslavy.')).toBeNull();
    }
    fireEvent.change(latitude, { target: { value: '48.722' } });
    expect(await screen.findByText('Toto miesto je mimo Myslavy.')).toBeTruthy();
  });
});
