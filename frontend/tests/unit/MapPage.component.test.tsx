// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { answers, callsTo, json, LAMP, open } from './support/publicApp';
import './support/dialogInJsdom';

const region = () => screen.getByRole('region', { name: 'Mapa Myslavy' });
const map = () => region().querySelector<HTMLElement>('.leaflet-container')!;
/** The map of the tests is 800 × 600 points and starts with its middle, 48.705 and 21.205, in the middle. */
const clickMap = (x = 400, y = 300) => fireEvent.click(map(), { clientX: x, clientY: y });

describe('the lamps on the map', () => {
  it('opens a window above the chosen lamp that leads to its form', async () => {
    const user = userEvent.setup();
    open('/map');
    await user.click(await screen.findByRole('button', { name: 'Lampa L-3' }));
    const window = within(region()).getByRole('dialog', { name: 'Lampa L-3' });
    expect(within(window).getByRole('link', { name: 'Nahlásiť poruchu' }).getAttribute('href')).toBe('/report?lamp=3');
    expect(within(window).queryByText(/je nahlásená od/)).toBeNull();
    await user.click(await screen.findByRole('button', { name: /^Lampa L-4, už nahlásená/ }));
    expect(within(screen.getByRole('dialog')).getByText(/^Porucha tejto lampy je nahlásená od/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Zavrieť' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(map());
  });

  it('is chosen only on the map, never by a typed number', async () => {
    open('/map');
    await screen.findByRole('button', { name: 'Lampa L-3' });
    expect(screen.queryByRole('searchbox') ?? screen.queryByRole('textbox')).toBeNull();
  });

  it('closes the window by Escape and by a click next to the lamp, which reports nothing', async () => {
    const user = userEvent.setup();
    open('/map');
    const lamp = await screen.findByRole('button', { name: 'Lampa L-3' });
    await user.click(lamp);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(lamp);
    expect(screen.getByRole('dialog')).toBeTruthy();
    clickMap();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});

describe('the disorders on the map', () => {
  it('opens a window above the chosen one', async () => {
    const user = userEvent.setup();
    open('/map?layer=disorder');
    await user.click(await screen.findByRole('button', { name: /^Skládka alebo odpad, Nové/ }));
    const window = within(region()).getByRole('dialog', { name: /Skládka alebo odpad/ });
    expect(within(window).getByText(/^Nahlásené 20\. 10\. 2026/)).toBeTruthy();
  });

  it('offers to report the place somebody clicked, without pressing anything before', async () => {
    const user = userEvent.setup();
    open('/map?layer=disorder');
    await screen.findByText('1 hlásenie');
    clickMap();
    const window = await screen.findByRole('dialog', { name: 'Je neporiadok tu?' });
    await user.click(within(window).getByRole('button', { name: 'Nahlásiť neporiadok' }));
    await user.click(await screen.findByRole('radio', { name: /Skládka alebo odpad/ }));
    await user.type(screen.getByRole('textbox', { name: /^Telefón/ }), '0905 123 456');
    await user.type(screen.getByRole('textbox', { name: /^E-mail/ }), 'jana@example.test');
    await user.click(screen.getByRole('checkbox', { name: /^Súhlasím/ }));
    await user.click(screen.getByRole('button', { name: 'Odoslať hlásenie' }));
    await waitFor(() => expect(callsTo('/reports')).toHaveLength(1));
    const { latitude, longitude } = Object.fromEntries(callsTo('/reports')[0][1]?.body as FormData);
    expect(Number(latitude)).toBeCloseTo(48.705, 2);
    expect(Number(longitude)).toBeCloseTo(21.205, 2);
  });

  it('moves the window to the last clicked place, or to a disorder that is already there', async () => {
    const user = userEvent.setup();
    open('/map?layer=disorder');
    const reported = await screen.findByRole('button', { name: /^Skládka alebo odpad, Nové/ });
    clickMap();
    await screen.findByRole('dialog', { name: 'Je neporiadok tu?' });
    await user.click(reported);
    expect(screen.getByRole('dialog', { name: /Skládka alebo odpad/ })).toBeTruthy();
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    clickMap(380, 320);
    await screen.findByRole('dialog', { name: 'Je neporiadok tu?' });
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
  });

  it('keeps a click inside the window from the map, which would take it for the next place', async () => {
    const user = userEvent.setup();
    open('/map?layer=disorder');
    await screen.findByText('1 hlásenie');
    clickMap();
    const window = await screen.findByRole('dialog', { name: 'Je neporiadok tu?' });
    const reached = vi.fn();
    map().addEventListener('click', reached);
    await user.click(within(window).getByRole('button', { name: 'Zavrieť' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(reached).not.toHaveBeenCalled();
  });

  it('takes no report from a place outside Myslava', async () => {
    open('/map?layer=disorder');
    await screen.findByText('1 hlásenie');
    clickMap(2, 300);
    const window = await screen.findByRole('dialog', { name: 'Toto miesto je mimo Myslavy' });
    expect(within(window).queryByRole('button', { name: 'Nahlásiť neporiadok' })).toBeNull();
  });

  it('leaves a double click to the zoom of the map', async () => {
    open('/map?layer=disorder');
    await screen.findByText('1 hlásenie');
    clickMap();
    clickMap();
    fireEvent.doubleClick(map(), { clientX: 400, clientY: 300 });
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows disorders of the chosen period only', async () => {
    const user = userEvent.setup();
    open('/map?layer=disorder');
    expect(await screen.findByText('1 hlásenie')).toBeTruthy();
    expect(callsTo('/disorders')[0][0]).toMatch(/period=month$/);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Obdobie' }), 'half-year');
    await waitFor(() => expect(callsTo('/disorders').at(-1)?.[0]).toMatch(/period=half-year$/));
  });
});

it('says that the data did not arrive and tries again', async () => {
  const user = userEvent.setup();
  answers['GET /lamps'] = () => json({ message: 'down' }, 503);
  open('/map');
  expect((await screen.findByRole('alert')).textContent).toContain('Údaje sa nepodarilo načítať.');
  answers['GET /lamps'] = () => json({ success: true, data: [LAMP] });
  await user.click(screen.getByRole('button', { name: 'Skúsiť znova' }));
  expect(await screen.findByRole('button', { name: 'Lampa L-3' })).toBeTruthy();
});

describe('the question about the position', () => {
  const getCurrentPosition = vi.fn();
  /** A browser that knows its position, and what its owner has already said about sharing it. */
  function browserWith(state: PermissionState) {
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition } });
    Object.defineProperty(navigator, 'permissions', {
      configurable: true,
      value: { query: () => Promise.resolve({ state }) },
    });
  }
  afterEach(() => {
    getCurrentPosition.mockReset();
    Reflect.deleteProperty(navigator, 'geolocation');
    Reflect.deleteProperty(navigator, 'permissions');
  });
  const question = () => screen.findByRole('dialog', { name: 'Ukázať na mape, kde ste?' });

  it('comes at the entrance and says what the position is for; the browser asks only after a yes', async () => {
    const user = userEvent.setup();
    browserWith('prompt');
    open('/map');
    const window = await question();
    expect(window.textContent).toContain('ktorý chcete nahlásiť');
    expect(window.textContent).toContain('neukladáme');
    expect(getCurrentPosition).not.toHaveBeenCalled();
    await user.click(within(window).getByRole('button', { name: 'Povoliť polohu' }));
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('takes a no for an answer until the tab is closed', async () => {
    const user = userEvent.setup();
    browserWith('prompt');
    const view = open('/map');
    await user.click(within(await question()).getByRole('button', { name: 'Teraz nie' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    view.unmount();
    open('/map?layer=disorder');
    await screen.findByText('1 hlásenie');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(getCurrentPosition).not.toHaveBeenCalled();
  });

  it.each([
    ['granted', 1],
    ['denied', 0],
  ] as const)('is not asked when the browser already has the answer: %s', async (state, positions) => {
    browserWith(state);
    open('/map');
    await screen.findByRole('button', { name: 'Lampa L-3' });
    await waitFor(() => expect(getCurrentPosition).toHaveBeenCalledTimes(positions));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
