import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

const ADMIN_ORIGIN = 'http://127.0.0.1:5174';
const axe = async (page: Page) => expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

/** A real picture, drawn by the browser itself. */
async function picture(page: Page, color: string) {
  const data = await page.evaluate((fill) => {
    const canvas = document.createElement('canvas');
    canvas.width = 2600;
    canvas.height = 1300;
    const context = canvas.getContext('2d')!;
    context.fillStyle = fill;
    context.fillRect(0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png').split(',')[1];
  }, color);
  return { name: `${color}.png`, mimeType: 'image/png', buffer: Buffer.from(data, 'base64') };
}

async function signIn(page: Page, path: string) {
  await page.goto(`${ADMIN_ORIGIN}${path}`);
  await page.getByLabel('Používateľské meno').fill('e2e-synthetic-admin');
  await page.getByLabel('Heslo').fill('e2e-synthetic-password');
  await page.getByRole('button', { name: 'Prihlásiť sa' }).click();
}

async function findLamp(page: Page) {
  await page.getByLabel('Číslo lampy').fill('seed-1');
  await page
    .getByRole('button', { name: /E2E-SEED-1/ })
    .first()
    .click();
}

async function fillContact(page: Page) {
  await page.getByLabel(/^Telefón/).fill('0905 123 456');
  await page.getByLabel(/^E-mail/).fill('jana@example.test');
  await page.getByRole('checkbox', { name: /^Súhlasím/ }).check();
}

test('a disorder goes from the map to the office, back to the map, and its sender can erase the data', async ({
  page,
  context,
  requestLedger,
}) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/map$/);
  await page.getByRole('radio', { name: 'Neporiadok' }).click();
  await expect(page.getByText('V tomto období nie sú žiadne hlásenia.')).toBeVisible();
  await axe(page);
  await page.getByRole('button', { name: 'Nahlásiť neporiadok' }).click();
  await page.getByRole('button', { name: 'Pokračovať' }).click();
  await expect(page).toHaveURL(/\/report\?place=/);

  await page.getByRole('button', { name: 'Odoslať hlásenie' }).click();
  await expect(page.getByText('Vyberte, čo sa stalo.')).toBeVisible();
  await axe(page);
  await page.getByRole('radio', { name: /Skládka alebo odpad/ }).check();
  await page.locator('#report-description').fill('Pohovka pri potoku');
  await page.getByLabel(/Pridať fotografiu/).setInputFiles([await picture(page, 'teal'), await picture(page, 'gold')]);
  await expect(page.getByRole('button', { name: 'Odstrániť fotografiu 2' })).toBeVisible();
  await fillContact(page);
  await page.getByRole('button', { name: 'Odoslať hlásenie' }).click();
  await expect(page.getByText('Ďakujeme, hlásenie sme prijali.')).toBeVisible();
  await expect(page.getByText('jana@example.test')).toBeVisible();
  await expect(page.getByRole('img', { name: 'Fotografia 2' })).toBeVisible();
  await axe(page);
  const secretLink = page.url();
  expect(secretLink).toMatch(/\/moje#[\w-]{43}$/);

  // Everybody sees where and what, but not the words, the photographs or the contact.
  await page.goto('/map?layer=disorder');
  await page.getByRole('button', { name: /^Skládka alebo odpad, Nové/ }).click();
  await expect(page.getByText(/Nahlásené \d/)).toBeVisible();
  await expect(page.getByText('Pohovka pri potoku')).toHaveCount(0);

  const admin = await context.newPage();
  await signIn(admin, '/reports');
  await admin.getByRole('searchbox', { name: 'Hľadať' }).fill('potoku');
  await expect(admin.locator('tbody tr')).toHaveCount(1);
  await axe(admin);
  await admin.locator('tbody a').first().click();
  await expect(admin.getByRole('link', { name: '+421905123456' })).toBeVisible();
  await expect(admin.getByRole('img', { name: 'Zväčšiť fotografiu 2' })).toBeVisible();
  await axe(admin);
  await admin.getByRole('checkbox', { name: 'Na mape', exact: true }).first().click();
  await expect(admin.getByText(/^Fotografia zverejnená/)).toBeVisible();
  await admin.getByRole('checkbox', { name: /^Zverejniť opis/ }).check();
  await admin.getByRole('radio', { name: 'Vyriešené' }).click();
  await admin.getByRole('textbox', { name: /^Vyjadrenie úradu/ }).fill('Odviezli sme ju.');
  await admin.getByRole('button', { name: 'Uložiť zmeny' }).click();
  await expect(admin.getByText(/^Stav: Vyriešené/)).toBeVisible();

  await page.reload();
  await page.getByRole('button', { name: /^Skládka alebo odpad, Vyriešené/ }).click();
  await expect(page.getByText('Pohovka pri potoku')).toBeVisible();
  await expect(page.getByText('Odviezli sme ju.')).toBeVisible();
  await expect(page.getByRole('img', { name: 'Fotografia 1' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Fotografia 2' })).toHaveCount(0);
  await axe(page);

  await page.goto(secretLink);
  await expect(page.getByText('Odviezli sme ju.')).toBeVisible();
  await page.getByRole('button', { name: 'Vymazať moje údaje' }).click();
  await page.getByRole('button', { name: 'Áno, vymazať' }).click();
  await expect(page.getByText(/^Osobné údaje z tohto hlásenia sú vymazané/)).toBeVisible();
  await expect(page.getByText('Pohovka pri potoku')).toHaveCount(0);
  await admin.reload();
  await expect(admin.getByText(/na žiadosť odosielateľa cez jeho odkaz/)).toBeVisible();
  await expect(admin.getByText('jana@example.test')).toHaveCount(0);

  // The secret of the sender never became part of an address the server could write down.
  const secret = secretLink.split('#')[1];
  expect(requestLedger.some(({ pathname }) => pathname.includes(secret))).toBe(false);
  expect(
    requestLedger.filter(({ origin }) => origin !== ADMIN_ORIGIN).some(({ pathname }) => /admin/.test(pathname)),
  ).toBe(false);
});

test('a lamp is found by its number and shown as reported to the next visitor', async ({ page }) => {
  await page.goto('/map');
  await findLamp(page);
  await page.getByRole('link', { name: 'Nahlásiť poruchu' }).click();
  await page
    .getByRole('radio', { name: /Nesvieti/ })
    .first()
    .check();
  await fillContact(page);
  // A reload, for example after the camera of a phone took all its memory, does not lose the form.
  await page.reload();
  await expect(page.getByLabel(/^E-mail/)).toHaveValue('jana@example.test');
  await page.getByRole('button', { name: 'Odoslať hlásenie' }).click();
  await expect(page.getByText('Ďakujeme, hlásenie sme prijali.')).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.length)).toBe(0);
  await page.goto('/map');
  await findLamp(page);
  await expect(page.getByRole('button', { name: /E2E-SEED-1, už nahlásená/ })).toBeVisible();
});

test('a place outside Myslava cannot be chosen', async ({ page }) => {
  await page.goto('/map?layer=disorder&pick=1');
  const map = page.getByRole('region', { name: 'Mapa Myslavy' });
  await expect(page.getByRole('button', { name: 'Pokračovať' })).toBeEnabled();
  const box = (await map.boundingBox())!;
  // To the west until the border is crossed.
  for (let step = 0; step < 8; step += 1) {
    await page.mouse.click(box.x + 40, box.y + box.height / 2);
    await page.waitForTimeout(400);
  }
  await expect(page.getByText(/^Toto miesto je mimo Myslavy/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Pokračovať' })).toBeDisabled();
});

test('the public pages fit a small phone in both languages and themes', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/info');
  await page.getByRole('button', { name: 'EN – English' }).click();
  await page.getByRole('button', { name: 'Dark look' }).click();
  for (const path of [
    '/info',
    '/map',
    '/map?layer=disorder',
    '/map?layer=disorder&pick=1',
    '/report?place=48.7125,21.1985',
  ]) {
    await page.goto(path);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByText(/Loading/)).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBe(320);
    await axe(page);
  }
});

test('the reports of the admin fit a phone, and their map opens a report', async ({ page }) => {
  await signIn(page, '/reports?status=all');
  await expect(page.locator('tbody tr').first()).toBeVisible();
  await page.setViewportSize({ width: 360, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  await page.getByRole('button', { name: 'Mapa' }).click();
  // The solved disorder is not among the open reports, so the lamp stands alone.
  await page.getByRole('button', { name: /^Č\. \d+: .*lampa E2E-SEED-1/ }).click();
  await expect(page.getByRole('link', { name: 'E2E-SEED-1' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  await axe(page);
});
