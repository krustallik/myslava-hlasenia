// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AdminDashboardPage } from '@admin/pages/AdminDashboardPage/AdminDashboardPage';

const { getDashboardOverview, getRetention, setRetention } = vi.hoisted(() => ({
  getDashboardOverview: vi.fn(),
  getRetention: vi.fn(),
  setRetention: vi.fn(),
}));
vi.mock('@admin/services/adminApi', () => ({ adminApi: { getDashboardOverview, getRetention, setRetention } }));

const OVERVIEW = { lamps: 255, newReports: 2, inProgress: 6, lampMonth: 12, disorderMonth: 31, recent: [] };

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

beforeEach(() => {
  setRetention.mockReset();
  getDashboardOverview.mockResolvedValue(OVERVIEW);
  getRetention.mockResolvedValue({ days: 180, min: 30, max: 365, limitDays: 730 });
});

describe('AdminDashboardPage', () => {
  it('shows what waits for the office, each number leading to the same reports', async () => {
    render(
      <MemoryRouter>
        <AdminDashboardPage />
      </MemoryRouter>,
    );
    await screen.findByRole('group', { name: 'Súhrnné údaje' });
    for (const [name, target] of [
      ['Nové hlásenia2', '/reports?status=new'],
      ['Rieši sa6', '/reports?status=in_progress'],
      ['Lampy za mesiac12', '/reports?kind=lamp&period=month&status=all'],
      ['Neporiadok za mesiac31', '/reports?kind=disorder&period=month&status=all'],
    ]) {
      expect(screen.getByRole('link', { name }).getAttribute('href')).toBe(target);
    }
    expect(screen.getByText('Zatiaľ neprišlo žiadne hlásenie.')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Import svetelných bodov' })).toBeTruthy();
  });

  it('asks before a shorter time deletes personal data, and refuses a number outside the limits', async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true);
    setRetention.mockResolvedValue({ days: 60, min: 30, max: 365, limitDays: 730 });
    render(
      <MemoryRouter>
        <AdminDashboardPage />
      </MemoryRouter>,
    );
    const days = await screen.findByLabelText('Vymazať po uzavretí hlásenia (dni)');
    const save = screen.getByRole('button', { name: 'Uložiť' }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);

    await user.clear(days);
    await user.type(days, '29');
    await user.click(save);
    expect(screen.getByRole('alert').textContent).toBe('Zadajte celé číslo od 30 do 365.');

    await user.clear(days);
    await user.type(days, '60');
    await user.click(save);
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(setRetention).not.toHaveBeenCalled();
    await user.click(save);
    await waitFor(() => expect(setRetention).toHaveBeenCalledWith(60));
    expect(await screen.findByText('Uložené.')).toBeTruthy();
  });

  it.each([
    [new Error('Dashboard temporarily unavailable'), 'Dashboard temporarily unavailable'],
    [{ status: 503 }, 'Prehľad sa nepodarilo načítať'],
  ])('shows a safe dashboard error for failed API responses', async (failure, message) => {
    getDashboardOverview.mockRejectedValueOnce(failure);
    render(
      <MemoryRouter>
        <AdminDashboardPage />
      </MemoryRouter>,
    );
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
    render(
      <MemoryRouter>
        <AdminDashboardPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole('status').textContent).toContain('Načítavam prehľad');
    resolve(OVERVIEW);
    await waitFor(() => expect(screen.queryByText(/Načítavam prehľad/)).toBeNull());
  });
});
