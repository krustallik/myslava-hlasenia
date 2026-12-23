// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { adminAccount } from './support/adminAccount';
import { AdminDashboardPage } from '@admin/pages/AdminDashboardPage/AdminDashboardPage';
import type { AdminUser } from '@admin/types/admin';

const { getDashboardOverview, auth } = vi.hoisted(() => ({
  getDashboardOverview: vi.fn(),
  auth: { admin: null as AdminUser | null },
}));
vi.mock('@admin/services/adminApi', () => ({ adminApi: { getDashboardOverview } }));
vi.mock('@admin/context/AdminAuthContext', () => ({ useAdminAuth: () => auth }));

const OVERVIEW = {
  lamps: 255,
  newReports: 2,
  inProgress: 6,
  lampMonth: 12,
  disorderMonth: 31,
  visitsMonth: 340,
  recent: [],
  mail: 'off',
};
const open = () =>
  render(
    <MemoryRouter>
      <AdminDashboardPage />
    </MemoryRouter>,
  );

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

beforeEach(() => {
  auth.admin = adminAccount();
  getDashboardOverview.mockResolvedValue(OVERVIEW);
});

describe('AdminDashboardPage', () => {
  it('shows what waits for the office, each number leading to the same reports', async () => {
    open();
    await screen.findByRole('group', { name: 'Súhrnné údaje' });
    for (const [name, target] of [
      ['Nové hlásenia2', '/reports?status=new'],
      ['Rieši sa6', '/reports?status=in_progress'],
      ['Lampy za mesiac12', '/reports?kind=lamp&period=month&status=all'],
      ['Neporiadok za mesiac31', '/reports?kind=disorder&period=month&status=all'],
      ['Návštevy za mesiac340', '/statistics'],
    ]) {
      expect(screen.getByRole('link', { name }).getAttribute('href')).toBe(target);
    }
    expect(screen.getByText('Zatiaľ neprišlo žiadne hlásenie.')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Import svetelných bodov' })).toBeTruthy();
  });

  it('leaves out what its administrator has hidden, and says where to bring it back', async () => {
    auth.admin = adminAccount({ hidden: ['lamp_month', 'recent'] });
    const view = open();
    const numbers = within(await screen.findByRole('group', { name: 'Súhrnné údaje' }));
    expect(numbers.getAllByRole('link')).toHaveLength(4);
    expect(screen.queryByRole('link', { name: /^Lampy za mesiac/ })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Najnovšie hlásenia' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Import svetelných bodov' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Nastaveniach' }).getAttribute('href')).toBe('/settings');
    view.unmount();

    auth.admin = adminAccount({
      hidden: ['new', 'in_progress', 'lamp_month', 'disorder_month', 'visits_month', 'recent', 'import'],
    });
    open();
    expect(await screen.findByText(/^Všetko z tejto stránky ste skryli\./)).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Súhrnné údaje' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Nastaveniach' })).toBeTruthy();
  });

  it('warns that residents get no letters only when something is broken', async () => {
    const warning = () => screen.queryByText(/^E-maily obyvateľom neodchádzajú\./);
    const view = open();
    await screen.findByRole('group', { name: 'Súhrnné údaje' });
    expect(warning()).toBeNull();
    view.unmount();
    getDashboardOverview.mockResolvedValue({ ...OVERVIEW, mail: 'broken' });
    open();
    await waitFor(() => expect(warning()).toBeTruthy());
  });

  it.each([
    [new Error('Dashboard temporarily unavailable'), 'Dashboard temporarily unavailable'],
    [{ status: 503 }, 'Prehľad sa nepodarilo načítať'],
  ])('shows a safe dashboard error for failed API responses', async (failure, message) => {
    getDashboardOverview.mockRejectedValueOnce(failure);
    open();
    expect((await screen.findByRole('alert')).textContent).toContain(message);
    expect(screen.queryByRole('group', { name: 'Súhrnné údaje' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Skúsiť znova' })).toBeTruthy();
  });

  it('keeps the loading status until the overview request settles', async () => {
    let resolve!: (value: typeof OVERVIEW) => void;
    getDashboardOverview.mockReturnValueOnce(
      new Promise((done) => {
        resolve = done;
      }),
    );
    open();
    expect(screen.getByRole('status').textContent).toContain('Načítavam prehľad');
    resolve(OVERVIEW);
    await waitFor(() => expect(screen.queryByText(/Načítavam prehľad/)).toBeNull());
  });
});
