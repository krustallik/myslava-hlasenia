// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { AdminStatisticsPage } from '@admin/pages/AdminStatisticsPage/AdminStatisticsPage';
import { axisTicks } from '@admin/pages/AdminStatisticsPage/axisTicks';
import type { Statistics } from '@admin/types/statistics';

const { api } = vi.hoisted(() => ({ api: { getStatistics: vi.fn(), listStreetLights: vi.fn() } }));
vi.mock('@admin/services/adminApi', () => ({ adminApi: api }));

const QUIET = { visits: 0, lamps: 0, disorders: 0 };
/** January to December 2026. */
const months = (changes: Record<number, Partial<typeof QUIET>> = {}) =>
  Array.from({ length: 12 }, (_, index) => ({
    month: `2026-${String(index + 1).padStart(2, '0')}`,
    ...QUIET,
    ...changes[index + 1],
  }));

const STATISTICS: Statistics = {
  months: months({ 11: { visits: 1240, lamps: 3, disorders: 9 }, 12: { visits: 312, lamps: 5 } }),
  visitsSince: '2026-11-05',
  kinds: [
    { kind: 'disorder', category: 'dump', count: 8 },
    { kind: 'lamp', category: 'not_lit', count: 6 },
    { kind: 'disorder', category: 'parking', count: 2 },
  ],
  reports: { sent: 16, open: 4, resolved: 10, rejected: 2, daysToSolve: 3.4 },
};
const NOTHING: Statistics = {
  months: months(),
  visitsSince: null,
  kinds: [],
  reports: { sent: 0, open: 0, resolved: 0, rejected: 0, daysToSolve: null },
};
const LAMP = { id: 3, inventory_number: 'L-3', report_count: 4, last_report: '2026-12-01T10:00:00.000Z' };
const lamps = (items: object[], total = items.length) => ({
  items,
  pagination: { page: 1, limit: 10, total, totalPages: Math.ceil(total / 10) || 1 },
});

beforeEach(() => {
  api.getStatistics.mockResolvedValue(STATISTICS);
  api.listStreetLights.mockResolvedValue(lamps([LAMP]));
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

const Address = () => <output aria-label="Adresa">{useLocation().search}</output>;
const open = (address = '/statistics') =>
  render(
    <MemoryRouter initialEntries={[address]}>
      <Address />
      <AdminStatisticsPage />
    </MemoryRouter>,
  );
const card = async (name: string) => within(await screen.findByRole('region', { name }));
/** Numbers are written with a space that does not break. */
const plain = (text: string | null) => (text ?? '').replace(/\u00a0/g, ' ');

describe('the last twelve months', () => {
  it('show how often the site was opened and since when it is counted', async () => {
    open();
    const visits = await card('Návštevy stránky');
    // By the calendar, unlike the last thirty days on the start page.
    expect(plain(visits.getByText(/tento mesiac/).textContent)).toBe('312 tento mesiac (od 1. 12.)');
    expect(visits.getByText(/^Spolu 1\s552 za posledných 12 mesiacov/)).toBeTruthy();
    expect(visits.getByText(/Počítame od 5\. 11\. 2026\./)).toBeTruthy();
    expect(visits.getAllByRole('button')).toHaveLength(12);
    for (const name of [
      /^október 2026: Návštevy 0$/,
      /^november 2026: Návštevy 1\s240$/,
      /^december 2026: Návštevy 312$/,
    ]) {
      expect(visits.getByRole('button', { name })).toBeTruthy();
    }
  });

  it('do not mention the beginning of the counting once it is long ago', async () => {
    api.getStatistics.mockResolvedValue({ ...STATISTICS, visitsSince: '2025-12-24' });
    open();
    await card('Návštevy stránky');
    expect(screen.queryByText(/Počítame od/)).toBeNull();
  });

  it('tell the lamps from the disorder', async () => {
    open();
    const reports = await card('Prijaté hlásenia');
    expect(reports.getAllByRole('listitem').map((name) => name.textContent)).toEqual(['Lampy', 'Neporiadok']);
    expect(reports.getByRole('button', { name: 'november 2026: Lampy 3, Neporiadok 9' })).toBeTruthy();
    expect(reports.getByText(/^Spolu 17 za posledných 12 mesiacov/)).toBeTruthy();
  });

  it('can be walked through with the arrows, as one stop of the Tab key', async () => {
    const user = userEvent.setup();
    open();
    const visits = await card('Návštevy stránky');
    const column = (name: string) => visits.getByRole('button', { name: new RegExp(`^${name}`) });
    column('december').focus();
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(column('december'));
    await user.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(document.activeElement).toBe(column('október'));
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(column('november'));
    expect(visits.getAllByRole('button').filter((button) => button.tabIndex === 0)).toEqual([column('december')]);
  });

  it('are written in numbers too', async () => {
    open();
    const table = within(await screen.findByRole('table', { name: 'Čísla po mesiacoch' }));
    const rows = table.getAllByRole('row').map((row) => [...row.children].map((cell) => plain(cell.textContent)));
    expect(rows).toHaveLength(13);
    // The newest month is what people look for.
    expect(rows.slice(0, 4)).toEqual([
      ['Mesiac', 'Návštevy', 'Lampy', 'Neporiadok'],
      ['december 2026', '312', '5', '0'],
      ['november 2026', '1 240', '3', '9'],
      // Nobody was counting yet; that is not the same as nobody coming.
      ['október 2026', '—', '0', '0'],
    ]);
  });

  it('say so when there is nothing yet', async () => {
    api.getStatistics.mockResolvedValue(NOTHING);
    api.listStreetLights.mockResolvedValue(lamps([]));
    open();
    expect((await card('Návštevy stránky')).getByText('Zatiaľ žiadne návštevy.')).toBeTruthy();
    expect((await card('Prijaté hlásenia')).getByText('Zatiaľ žiadne hlásenia.')).toBeTruthy();
    expect(screen.getByText('V tomto období nikto nič nenahlásil.')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Neporiadok' })).toBeNull();
  });
});

describe('what people report', () => {
  it('leads from every number to the reports it counts', async () => {
    open();
    const numbers = within(await screen.findByRole('group', { name: 'Hlásenia za obdobie' }));
    for (const [name, target] of [
      ['Prijaté16', '/reports?status=all&period=year'],
      ['Nevybavené4', '/reports?status=open&period=year'],
      ['Vyriešené10', '/reports?status=resolved&period=year'],
      ['Zamietnuté2', '/reports?status=rejected&period=year'],
    ]) {
      expect(numbers.getByRole('link', { name }).getAttribute('href')).toBe(target);
    }
    expect(numbers.getByText('3 dni')).toBeTruthy();
  });

  it.each([
    [null, '—'],
    [0.2, 'do 1 dňa'],
    [1.4, '1 deň'],
    [4.4, '4 dni'],
    [4.6, '5 dní'],
    [60, '60 dní'],
  ])('says how long solving takes: %s', async (daysToSolve, words) => {
    api.getStatistics.mockResolvedValue({ ...STATISTICS, reports: { ...STATISTICS.reports, daysToSolve } });
    open();
    const numbers = within(await screen.findByRole('group', { name: 'Hlásenia za obdobie' }));
    expect(numbers.getByText(words)).toBeTruthy();
  });

  it('ranks the kinds, lamps apart from the disorder, each leading to its reports', async () => {
    open();
    const linksOf = async (name: string) =>
      (await card(name)).getAllByRole('link').map((link) => [link.textContent, link.getAttribute('href')]);
    expect(await linksOf('Neporiadok')).toEqual([
      ['🛋️Skládka alebo odpad8', '/reports?kind=disorder&category=dump&status=all&period=year'],
      ['🚗Zle zaparkované auto2', '/reports?kind=disorder&category=parking&status=all&period=year'],
    ]);
    expect(await linksOf('Poruchy lámp')).toEqual([
      ['🌑Nesvieti6', '/reports?kind=lamp&category=not_lit&status=all&period=year'],
    ]);
  });

  it('is counted for the chosen period, which stays in the address', async () => {
    const user = userEvent.setup();
    open('/statistics?period=nonsense&page=2');
    await screen.findByRole('group', { name: 'Hlásenia za obdobie' });
    expect(api.getStatistics.mock.calls.at(-1)?.[0]).toBe('year');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Obdobie' }), 'Posledný mesiac');
    expect(screen.getByLabelText('Adresa').textContent).toBe('?period=month');
    expect(api.getStatistics.mock.calls.at(-1)?.[0]).toBe('month');
    expect(api.listStreetLights.mock.calls.at(-1)?.[0]).toMatchObject({ period: 'month', page: 1 });
    expect(screen.getByRole('link', { name: 'Prijaté16' }).getAttribute('href')).toBe(
      '/reports?status=all&period=month',
    );
  });

  it('ranks the lamps, page by page', async () => {
    const user = userEvent.setup();
    api.listStreetLights.mockResolvedValue(lamps([LAMP], 25));
    open();
    const ranking = await card('Najčastejšie hlásené lampy');
    expect((await ranking.findByRole('link', { name: 'L-3' })).getAttribute('href')).toBe('/street-lights/3');
    expect(api.listStreetLights.mock.calls[0][0]).toMatchObject({
      page: 1,
      limit: 10,
      sortBy: 'report_count',
      sortOrder: 'desc',
      period: 'year',
      reportedOnly: true,
    });
    await user.click(ranking.getByRole('button', { name: /Ďalš/ }));
    expect(api.listStreetLights.mock.calls.at(-1)?.[0]).toMatchObject({ page: 2 });
    expect(screen.getByLabelText('Adresa').textContent).toBe('?page=2');
  });

  it('says when no lamp was reported', async () => {
    api.listStreetLights.mockResolvedValue(lamps([]));
    open();
    const ranking = await card('Najčastejšie hlásené lampy');
    expect(await ranking.findByText('V tomto období nikto nenahlásil žiadnu lampu.')).toBeTruthy();
  });
});

it('offers another try when the numbers cannot be loaded', async () => {
  const user = userEvent.setup();
  api.getStatistics.mockRejectedValueOnce(new Error('Server neodpovedá'));
  open();
  expect(await screen.findByText('Server neodpovedá')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: /znova/i }));
  expect(await screen.findByRole('region', { name: 'Návštevy stránky' })).toBeTruthy();
});

it.each([
  [1, [0, 1]],
  [3, [0, 1, 2, 3]],
  [4, [0, 1, 2, 3, 4]],
  [5, [0, 2, 4, 6]],
  [12, [0, 5, 10, 15]],
  [100, [0, 50, 100]],
  [1240, [0, 500, 1000, 1500]],
])('the axis for %d has round numbers and room for the highest column', (highest, ticks) => {
  expect(axisTicks(highest)).toEqual(ticks);
});
