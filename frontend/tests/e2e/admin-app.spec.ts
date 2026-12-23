import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

const ADMIN_ORIGIN = 'http://127.0.0.1:5174';
/** For the tests that stand in for the whole server. */
const SYNTHETIC_ADMIN = {
  id: 1,
  username: 'synthetic-admin',
  fullName: 'Synthetic Admin',
  isMain: true,
  preferences: { hidden: [], reportsView: 'list', lampsView: 'list' },
};

async function signIn(page: Page, path: string, username = 'e2e-synthetic-admin', password = 'e2e-synthetic-password') {
  await page.goto(`${ADMIN_ORIGIN}${path}`);
  await page.getByLabel('Používateľské meno').fill(username);
  await page.getByLabel('Heslo').fill(password);
  await page.getByRole('button', { name: 'Prihlásiť sa' }).click();
}

test('real admin auth protects inventory and executes import history and export against disposable PostGIS', async ({
  page,
}) => {
  await page.goto(`${ADMIN_ORIGIN}/street-lights/1`);
  await expect(page.getByRole('heading', { name: 'Admin prihlásenie' })).toBeVisible();

  const unauthenticatedStatus = await page.evaluate(async () => {
    const response = await fetch('/api/admin/street-lights');
    return response.status;
  });
  expect(unauthenticatedStatus).toBe(401);

  await page.getByLabel('Používateľské meno').fill('e2e-synthetic-admin');
  await page.getByLabel('Heslo').fill('e2e-synthetic-password');
  const loginResponse = page.waitForResponse(
    (response) => response.url() === `${ADMIN_ORIGIN}/api/admin/auth/login` && response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Prihlásiť sa' }).click();
  expect((await loginResponse).status()).toBe(200);

  await expect(page.getByRole('heading', { name: 'Svetelný bod E2E-SEED-1' })).toBeVisible();
  const sessionCookies = await page.context().cookies(ADMIN_ORIGIN);
  expect(sessionCookies.filter(({ name }) => ['access_token', 'refresh_token'].includes(name))).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ name: 'access_token', httpOnly: true }),
      expect.objectContaining({ name: 'refresh_token', httpOnly: true }),
    ]),
  );
  const meStatus = await page.evaluate(async () => (await fetch('/api/admin/auth/me')).status);
  expect(meStatus).toBe(200);

  await page.getByRole('navigation').getByRole('link', { name: 'Svetelné body' }).click();
  await expect(page.locator('tbody tr').filter({ hasText: 'E2E-SEED-1' })).toBeVisible();
  await page.getByRole('link', { name: 'Prehľad', exact: true }).click();
  await page.getByLabel('Súbor').setInputFiles({
    name: 'synthetic.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('inventory_number,latitude,longitude\nE2E-IMPORTED-1,48.71,21.2\n'),
  });
  await page.getByRole('button', { name: 'Náhľad importu' }).click();
  await expect(page.getByRole('heading', { name: 'Náhľad: synthetic.csv' })).toBeVisible();
  await expect(page.getByText('E2E-IMPORTED-1')).toBeVisible();
  await page.getByRole('button', { name: 'Potvrdiť import' }).click();
  await expect(page.getByText(/Dávka #\d+: dokončená/)).toBeVisible({ timeout: 20_000 });

  // The result survives a reload, shows the rows of a number on a click, and goes away when closed.
  await page.reload();
  await page.getByRole('button', { name: '1 Vytvorené' }).click();
  await expect(page.getByRole('cell', { name: 'E2E-IMPORTED-1' })).toBeVisible();
  const resultAddress = page.url();
  await page.getByRole('button', { name: 'Zavrieť výsledok' }).click();
  await expect(page.getByText(/Dávka #\d+/)).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Import svetelných bodov' })).toBeVisible();
  await expect(page.getByText(/Dávka #\d+/)).toHaveCount(0);
  await page.goto(resultAddress);

  await page.getByRole('link', { name: 'Otvoriť históriu importov' }).click();
  await expect(page.getByRole('heading', { name: 'Záznamy' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'synthetic.csv' }).first()).toBeVisible();

  await page.getByRole('navigation').getByRole('link', { name: 'Svetelné body' }).click();
  const exportResponse = page.waitForResponse((response) =>
    response.url().includes('/api/admin/street-lights/export?format=csv'),
  );
  const exportDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: /^Export/ }).click();
  await page.getByRole('menuitem', { name: 'CSV' }).click();
  expect((await exportResponse).status()).toBe(200);
  const download = await exportDownload;
  expect(download.suggestedFilename()).toMatch(/^street-lights-\d{4}-\d{2}-\d{2}\.csv$/);
  const downloadPath = await download.path();
  expect(downloadPath).not.toBeNull();
  const exportCsv = await readFile(downloadPath!, 'utf8');
  expect(exportCsv.startsWith('inventory_number,latitude,longitude\r\n')).toBe(true);
  expect(exportCsv).toContain('E2E-SEED-1');
  expect(exportCsv).toContain('E2E-IMPORTED-1');

  const logoutResponse = page.waitForResponse(
    (response) => response.url() === ADMIN_ORIGIN + '/api/admin/auth/logout' && response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Odhlásiť sa' }).click();
  await logoutResponse;
  await expect(page.getByRole('heading', { name: 'Admin prihlásenie' })).toBeVisible();
  const verificationPage = await page.context().newPage();
  await verificationPage.goto(ADMIN_ORIGIN + '/login');
  const protectedAfterLogout = await verificationPage.evaluate(
    async () => (await fetch('/api/admin/street-lights')).status,
  );
  expect(protectedAfterLogout).toBe(401);

  await verificationPage.goto(ADMIN_ORIGIN + '/street-lights');
  await expect(verificationPage.getByRole('heading', { name: 'Admin prihlásenie' })).toBeVisible();
  await expect(verificationPage.getByRole('heading', { name: 'Svetelné body' })).toHaveCount(0);
  await verificationPage.close();
});

test('an administrator stays signed in when the pages are opened after the short token has expired', async ({
  page,
  context,
}) => {
  await signIn(page, '/street-lights/1');
  const lamp = (tab: Page) => tab.getByRole('heading', { name: 'Svetelný bod E2E-SEED-1' });
  await expect(lamp(page)).toBeVisible();

  await context.clearCookies({ name: 'access_token' });
  await page.reload();
  await expect(lamp(page)).toBeVisible();

  // A browser that restores its tabs opens them at once; each renewal replaces the token the others hold.
  const tabs = [page, await context.newPage(), await context.newPage()];
  await context.clearCookies({ name: 'access_token' });
  await Promise.all(tabs.map((tab) => tab.goto(`${ADMIN_ORIGIN}/street-lights/1`)));
  for (const tab of tabs) await expect(lamp(tab)).toBeVisible();
});

test('one click on the map of the office adds a lamp for the residents, and its page deletes it', async ({ page }) => {
  const publicNumbers = () =>
    page.evaluate(async () => {
      const { data } = await (await fetch('/api/lamps')).json();
      return data.map(({ number }: { number: string }) => number);
    });
  await signIn(page, '/street-lights');
  await page.getByRole('link', { name: 'Nová lampa' }).click();
  const map = page.getByRole('region', { name: 'Mapa svetelných bodov' });
  await expect(map.getByRole('button', { name: /^Lampa E2E-|^2$/ }).first()).toBeVisible();
  await map.click({ position: { x: 640, y: 300 } });
  const question = map.getByRole('dialog', { name: 'Nová lampa' });
  const number = question.getByRole('textbox', { name: 'Číslo stožiara' });
  await expect(number).toBeFocused();
  await number.fill('E2E-SEED-1');
  await question.getByRole('button', { name: 'Pridať lampu' }).click();
  await expect(question.getByRole('alert')).toHaveText('Číslo stožiara E2E-SEED-1 už v evidencii existuje');
  await page.setViewportSize({ width: 360, height: 800 });
  await expect(number).toHaveValue('E2E-SEED-1');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await number.fill('E2E-MAP-1');
  await page.keyboard.press('Enter');
  const added = map.getByRole('dialog', { name: 'Lampa E2E-MAP-1' });
  await expect(added.getByRole('status')).toContainText('Lampa je pridaná');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await added.getByRole('link', { name: 'Detail' }).click();
  const detail = page.url();
  await page.goto('/map');
  expect(await publicNumbers()).toContain('E2E-MAP-1');

  await page.goto(detail);
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Zmazať' }).click();
  await expect(page.getByRole('heading', { name: /^Svetelné body/ })).toBeVisible();
  await page.goto('/map');
  expect(await publicNumbers()).not.toContain('E2E-MAP-1');
});

test('the first administrator adds an account, gives it a new password and deletes it', async ({ page, browser }) => {
  await signIn(page, '/login');
  await page.getByRole('link', { name: 'Administrátori' }).click();
  await expect(page.getByRole('row')).toHaveCount(2);

  await page.getByText('Pridať administrátorský účet').click();
  await page.getByLabel('Používateľské meno').fill('e2e-second-admin');
  await page.getByLabel('Nové heslo').fill('e2e-second-password');
  await page.getByLabel('Zopakujte heslo').fill('e2e-second-password');
  await page.getByRole('button', { name: 'Vytvoriť účet' }).click();
  await expect(page.getByRole('status')).toHaveText('Účet e2e-second-admin bol vytvorený.');

  const other = await (await browser.newContext()).newPage();
  await signIn(other, '/login', 'e2e-second-admin', 'e2e-second-password');
  await other.getByRole('link', { name: 'Administrátori' }).click();
  await expect(other.getByText('Heslá mení a účty maže prvý administrátor.')).toBeVisible();
  await expect(other.getByRole('table')).toHaveCount(0);

  await page.getByRole('button', { name: 'Zmeniť heslo účtu e2e-second-admin' }).click();
  const form = page.getByRole('region', { name: 'Nové heslo pre účet e2e-second-admin' });
  await form.getByLabel('Nové heslo').fill('e2e-changed-password');
  await form.getByLabel('Zopakujte heslo').fill('e2e-changed-password');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.setViewportSize({ width: 360, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  await form.getByRole('button', { name: 'Zmeniť heslo' }).click();
  await expect(page.getByRole('status')).toHaveText('Heslo účtu e2e-second-admin bolo zmenené.');

  await other.getByRole('link', { name: 'Administrátori' }).click();
  await other.reload();
  await expect(other.getByRole('heading', { name: 'Admin prihlásenie' })).toBeVisible();

  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Zmazať účet e2e-second-admin' }).click();
  await expect(page.getByRole('status')).toHaveText('Účet e2e-second-admin bol zmazaný.');
  await expect(page.getByRole('button', { name: /^Zmazať účet/ })).toHaveCount(0);
  await other.context().close();
});

test('admin inventory pages and searches on the server with 50,000 lamps', async ({ page }) => {
  const observedListQueries: URL[] = [];
  const makeRows = (pageNumber: number, search: string) => {
    const total = search ? 1 : 50_000;
    const firstId = search ? 25_001 : (pageNumber - 1) * 20 + 1;
    return Array.from({ length: Math.min(20, total) }, (_, index) => {
      const id = firstId + index;
      return {
        id,
        inventory_number: `SYNTHETIC-50K-${String(id).padStart(5, '0')}`,
        latitude: '48.7164',
        longitude: '21.2611',
        created_at: '2026-10-30T10:00:00.000Z',
        updated_at: '2026-10-30T10:00:00.000Z',
      };
    });
  };

  await page.route('**/api/admin/**', async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/admin/auth/me') {
      await route.fulfill({
        json: {
          success: true,
          data: SYNTHETIC_ADMIN,
        },
      });
      return;
    }
    if (url.pathname === '/api/admin/street-lights') {
      observedListQueries.push(url);
      const pageNumber = Number(url.searchParams.get('page') ?? 1);
      const search = url.searchParams.get('search') ?? '';
      const total = search ? 1 : 50_000;
      await route.fulfill({
        json: {
          success: true,
          data: {
            items: makeRows(pageNumber, search),
            pagination: { page: pageNumber, limit: 20, total, totalPages: Math.ceil(total / 20) },
          },
        },
      });
      return;
    }
    await route.fulfill({ status: 404, json: { success: false, error: 'Unexpected synthetic browser request' } });
  });

  await page.goto(`${ADMIN_ORIGIN}/street-lights`);
  await expect(page.getByRole('heading', { name: /Svetelné body/ })).toContainText('50');
  await expect(page.locator('tbody tr')).toHaveCount(20);
  await expect(page.getByLabel('Stránkovanie')).toContainText('Strana 1 z 2500');

  await page.getByRole('button', { name: 'Ďalšia strana' }).click();
  await expect(page.getByLabel('Stránkovanie')).toContainText('Strana 2 z 2500');
  await expect(page.locator('tbody tr').first()).toContainText('SYNTHETIC-50K-00021');

  await page.getByRole('searchbox', { name: 'Hľadať svetelný bod' }).fill('SYNTHETIC-50K-25001');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.locator('tbody tr').first()).toContainText('SYNTHETIC-50K-25001');
  expect(observedListQueries.some((url) => url.searchParams.get('search') === 'SYNTHETIC-50K-25001')).toBe(true);
  expect(observedListQueries.some((url) => url.searchParams.get('page') === '2')).toBe(true);
});

test('the longest allowed lamp number does not widen the lamp page on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.route('**/api/admin/**', (route) => {
    const isAccount = new URL(route.request().url()).pathname === '/api/admin/auth/me';
    return route.fulfill({
      json: {
        success: true,
        data: isAccount
          ? SYNTHETIC_ADMIN
          : {
              id: 7,
              inventory_number: 'x'.repeat(200),
              latitude: '48.7164',
              longitude: '21.2611',
              created_at: '2026-10-30T10:00:00.000Z',
              updated_at: '2026-10-30T10:00:00.000Z',
            },
      },
    });
  });
  await page.goto(`${ADMIN_ORIGIN}/street-lights/7`);
  await expect(page.getByRole('heading', { name: /^Svetelný bod x{200}$/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});
