// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { adminAccount } from './support/adminAccount';
import { AdminSettingsPage } from '@admin/pages/AdminSettingsPage/AdminSettingsPage';
import type { AdminPreferences, AdminUser } from '@admin/types/admin';

const { api, auth } = vi.hoisted(() => ({
  api: { getSettings: vi.fn(), setContactChecks: vi.fn(), setRetention: vi.fn() },
  auth: { admin: null as AdminUser | null, savePreferences: vi.fn() },
}));
vi.mock('@admin/services/adminApi', () => ({ adminApi: api }));
vi.mock('@admin/context/AdminAuthContext', () => ({ useAdminAuth: () => auth }));

const RETENTION = { days: 730, min: 30, max: 730, limitDays: 730 };
const SETTINGS = { retention: RETENTION, contactChecks: { phone: true, email: true }, mail: { state: 'off' } };

beforeEach(() => {
  auth.admin = adminAccount();
  auth.savePreferences.mockImplementation(async (preferences: AdminPreferences) => preferences);
  api.getSettings.mockResolvedValue(SETTINGS);
  api.setContactChecks.mockImplementation(async (checks: unknown) => checks);
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.restoreAllMocks();
});

const card = async (name: string) => within(await screen.findByRole('region', { name }));

describe('what an administrator sees', () => {
  it('is chosen by a tick and saved at once', async () => {
    const user = userEvent.setup();
    auth.admin = adminAccount({ hidden: ['import'] });
    render(<AdminSettingsPage />);
    const parts = await card('Čo ukazuje Prehľad');
    const tick = (name: string) => parts.getByRole('checkbox', { name }) as HTMLInputElement;
    expect(tick('Import svetelných bodov').checked).toBe(false);
    expect(tick('Lampy za mesiac').checked).toBe(true);

    await user.click(tick('Lampy za mesiac'));
    expect(auth.savePreferences).toHaveBeenLastCalledWith({
      hidden: ['import', 'lamp_month'],
      reportsView: 'list',
      lampsView: 'list',
    });
    expect((await parts.findByRole('status')).textContent).toBe('Uložené.');
    await user.click(tick('Import svetelných bodov'));
    expect(auth.savePreferences).toHaveBeenLastCalledWith(expect.objectContaining({ hidden: ['lamp_month'] }));
    expect(tick('Import svetelných bodov').checked).toBe(true);
  });

  it('keeps every one of several quick choices, saved one after another', async () => {
    const user = userEvent.setup();
    const answers: Array<() => void> = [];
    auth.savePreferences.mockImplementation(
      (preferences: AdminPreferences) => new Promise((resolve) => answers.push(() => resolve(preferences))),
    );
    render(<AdminSettingsPage />);
    const parts = await card('Čo ukazuje Prehľad');
    await user.click(parts.getByRole('checkbox', { name: 'Rieši sa' }));
    await user.click(parts.getByRole('checkbox', { name: 'Nové hlásenia' }));
    expect(auth.savePreferences).toHaveBeenCalledTimes(1);
    answers[0]();
    await waitFor(() => expect(auth.savePreferences).toHaveBeenCalledTimes(2));
    expect(parts.queryByRole('status')).toBeNull();
    answers[1]();
    await parts.findByRole('status');
    expect(auth.savePreferences.mock.lastCall?.[0].hidden).toEqual(['in_progress', 'new']);
    expect(parts.getAllByRole('checkbox', { checked: false })).toHaveLength(2);
  });

  it('goes back to what is saved when a choice cannot be', async () => {
    const user = userEvent.setup();
    auth.savePreferences.mockRejectedValue(new Error('Server je nedostupný'));
    render(<AdminSettingsPage />);
    const parts = await card('Čo ukazuje Prehľad');
    await user.click(parts.getByRole('checkbox', { name: 'Rieši sa' }));
    expect((await parts.findByRole('alert')).textContent).toBe('Server je nedostupný');
    expect((parts.getByRole('checkbox', { name: 'Rieši sa' }) as HTMLInputElement).checked).toBe(true);
  });

  it('includes what the pages open with', async () => {
    const user = userEvent.setup();
    render(<AdminSettingsPage />);
    const views = await card('Čím sa stránky otvoria');
    const reports = within(views.getByRole('group', { name: 'Hlásenia' }));
    expect(reports.getByRole('button', { name: 'Zoznam' }).getAttribute('aria-pressed')).toBe('true');
    await user.click(reports.getByRole('button', { name: 'Mapa' }));
    expect(auth.savePreferences).toHaveBeenLastCalledWith({ hidden: [], reportsView: 'map', lampsView: 'list' });
    await user.click(within(views.getByRole('group', { name: 'Svetelné body' })).getByRole('button', { name: 'Mapa' }));
    await waitFor(() =>
      expect(auth.savePreferences).toHaveBeenLastCalledWith({ hidden: [], reportsView: 'map', lampsView: 'map' }),
    );
  });
});

describe('what holds for the whole office', () => {
  it('is whether the form verifies the phone and the e-mail of a resident with a code', async () => {
    const user = userEvent.setup();
    render(<AdminSettingsPage />);
    const form = await card('Formulár pre obyvateľov');
    expect(form.getByRole('checkbox', { name: 'Overiť e-mail kódom' })).toHaveProperty('checked', true);
    await user.click(form.getByRole('checkbox', { name: 'Overiť telefónne číslo SMS kódom' }));
    expect(api.setContactChecks).toHaveBeenCalledWith({ phone: false, email: true });
    expect((await form.findByRole('status')).textContent).toBe('Uložené.');
    expect(form.getByRole('checkbox', { name: 'Overiť telefónne číslo SMS kódom' })).toHaveProperty('checked', false);
  });

  it.each([
    [{ state: 'off' }, /^Zapína správca servera\.$/],
    [{ state: 'works', from: 'hlasenia@example.test' }, /^hlasenia@example\.test$/],
    [{ state: 'broken', from: 'a@example.test', reason: 'login' }, /neprijal meno alebo heslo/],
    [{ state: 'broken', from: 'a@example.test', reason: 'connection' }, /nedá pripojiť/],
    [
      { state: 'broken', from: 'a@example.test', reason: 'sender' },
      /nedovolí posielať správy z adresy a@example\.test/,
    ],
    [{ state: 'broken', from: 'a@example.test', reason: 'silent' }, /prestal ozývať/],
    [{ state: 'broken', from: 'a@example.test', reason: 'something new' }, /odpovedal chybou/],
  ])('is said about the e-mails without any codes: %o', async (mail, words) => {
    api.getSettings.mockResolvedValue({ ...SETTINGS, mail });
    render(<AdminSettingsPage />);
    const letters = await card('Odosielanie správ');
    expect(letters.getByText(words)).toBeTruthy();
  });

  it('shows live SMS gateway status and balance and hides help until clicked', async () => {
    const user = userEvent.setup();
    api.getSettings.mockResolvedValue({
      ...SETTINGS,
      mail: { state: 'works', from: 'hlasenia@example.test' },
      sms: { state: 'works', from: 'Myslava', balance: 0.5, currency: 'EUR' },
    });
    render(<AdminSettingsPage />);
    const messaging = await card('Odosielanie správ');
    expect(messaging.getByText(/Funguje · 0,50 €/)).toBeTruthy();
    expect(messaging.queryByText(/Server pravidelne testuje/)).toBeNull();
    await user.click(messaging.getByRole('button', { name: 'Nápoveda: Odosielanie správ' }));
    expect(messaging.getByText(/Server pravidelne testuje/)).toBeTruthy();
  });

  it('is how long personal data stays; a shorter time deletes some at once, so it has to be confirmed', async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true);
    api.setRetention.mockImplementation(async (days: number) => ({ ...RETENTION, days }));
    render(<AdminSettingsPage />);
    const data = await card('Osobné údaje');
    const time = data.getByRole('combobox', { name: 'Vymazať po uzavretí hlásenia' }) as HTMLSelectElement;
    expect([...time.options].map(({ text }) => text)).toEqual([
      '1 mesiac',
      '3 mesiace',
      '6 mesiacov',
      '1 rok (odporúčame)',
      '2 roky',
    ]);
    expect(time.selectedOptions[0].text).toBe('2 roky');
    const save = data.getByRole('button', { name: 'Uložiť' }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);

    await user.selectOptions(time, '1 rok (odporúčame)');
    await user.click(save);
    expect(confirm.mock.lastCall?.[0]).toContain('uzavretých pred viac ako 365 dňami');
    expect(api.setRetention).not.toHaveBeenCalled();
    await user.click(save);
    expect(api.setRetention).toHaveBeenCalledWith(365);
    expect((await data.findByRole('status')).textContent).toBe('Uložené.');

    // Longer again deletes nothing.
    await user.selectOptions(time, '2 roky');
    await user.click(save);
    await waitFor(() => expect(api.setRetention).toHaveBeenLastCalledWith(730));
    expect(confirm).toHaveBeenCalledTimes(2);
  });

  it('offers also a time that somebody has set in another way', async () => {
    api.getSettings.mockResolvedValue({ ...SETTINGS, retention: { ...RETENTION, days: 45 } });
    render(<AdminSettingsPage />);
    const time = (await card('Osobné údaje')).getByRole('combobox') as HTMLSelectElement;
    expect(time.selectedOptions[0].text).toBe('45 dní');
    expect(time.options).toHaveLength(6);
  });

  it('does not take the own choices away when it cannot be loaded', async () => {
    api.getSettings.mockRejectedValueOnce(new Error('Server je nedostupný'));
    const user = userEvent.setup();
    render(<AdminSettingsPage />);
    expect((await screen.findByRole('alert')).textContent).toBe('Server je nedostupný');
    expect(screen.getByRole('checkbox', { name: 'Nové hlásenia' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Skúsiť znova' }));
    await card('Osobné údaje');
  });
});
