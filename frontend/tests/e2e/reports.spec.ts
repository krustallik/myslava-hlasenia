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

const mapOf = (page: Page) => page.getByRole('region', { name: 'Mapa Myslavy' });
const window = (page: Page, name: string | RegExp) => mapOf(page).getByRole('dialog', { name });

/** The map asks for the position at the entrance; most visitors of these tests do not want to share it. */
async function openMap(page: Page, path = '/map') {
  await page.goto(path);
  await page.getByRole('button', { name: 'Teraz nie' }).click();
}

async function openLamp(page: Page) {
  const lamp = page.getByRole('button', { name: /^Lampa E2E-SEED-1/ });
  const circle = mapOf(page).locator('[class*=cluster]').first();
  await expect(lamp.or(circle).first()).toBeVisible();
  // Lamps next to each other are one circle until somebody comes closer.
  if (!(await lamp.isVisible())) await circle.click();
  await lamp.click();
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
  const question = page.getByRole('dialog', { name: 'Ukázať na mape, kde ste?' });
  await expect(question).toBeVisible();
  await axe(page);
  await question.getByRole('button', { name: 'Teraz nie' }).click();
  await page.getByRole('radio', { name: 'Neporiadok' }).click();
  await expect(page.getByText('V tomto období nie sú žiadne hlásenia.')).toBeVisible();
  // One click on the map is enough, wherever it is.
  await mapOf(page).click();
  await expect(window(page, 'Je neporiadok tu?')).toBeVisible();
  await axe(page);
  await window(page, 'Je neporiadok tu?').getByRole('button', { name: 'Nahlásiť neporiadok' }).click();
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
  await expect(window(page, /Skládka alebo odpad/).getByText(/Nahlásené \d/)).toBeVisible();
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
  await admin.getByRole('checkbox', { name: /^Ukázať opis na mape/ }).click();
  await expect(admin.getByText(/^Opis zverejnený/)).toBeVisible();
  // One step after another: the page says what to do now and what it will cause.
  await admin.getByRole('button', { name: 'Začať riešiť' }).click();
  await expect(admin.getByText('Pracuje sa na tom')).toBeVisible();
  await admin.getByRole('button', { name: 'Označiť ako vyriešené' }).click();
  await admin.getByRole('textbox', { name: /^Správa pre obyvateľa/ }).fill('Odviezli sme ju.');
  await axe(admin);
  await admin.getByRole('button', { name: 'Uzavrieť hlásenie' }).click();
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

test('a lamp is chosen on the map and shown as reported to the next visitor', async ({ page }) => {
  await openMap(page);
  await openLamp(page);
  await axe(page);
  await window(page, 'Lampa E2E-SEED-1').getByRole('link', { name: 'Nahlásiť poruchu' }).click();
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
  expect(await page.evaluate(() => sessionStorage.getItem('myslava-draft'))).toBeNull();
  await page.goto('/map');
  await openLamp(page);
  await expect(page.getByRole('button', { name: /E2E-SEED-1, už nahlásená/ })).toBeVisible();
  await expect(window(page, 'Lampa E2E-SEED-1').getByText(/je nahlásená od/)).toBeVisible();
});

test('the map shows where the device is, once its owner agrees', async ({ page, context }) => {
  await context.setGeolocation({ latitude: 48.7075, longitude: 21.2045 });
  await page.goto('/map');
  const question = page.getByRole('dialog', { name: 'Ukázať na mape, kde ste?' });
  await expect(question).toBeVisible();
  const device = mapOf(page).locator('path[class*=device]');
  await expect(device).toHaveCount(0);
  await context.grantPermissions(['geolocation']);
  await question.getByRole('button', { name: 'Povoliť polohu' }).click();
  await expect(device).toBeVisible();
  const map = (await mapOf(page).boundingBox())!;
  const middle = { x: map.x + map.width / 2, y: map.y + map.height / 2 };
  await expect(async () => {
    const dot = (await device.boundingBox())!;
    expect(Math.abs(dot.x + dot.width / 2 - middle.x)).toBeLessThan(4);
    expect(Math.abs(dot.y + dot.height / 2 - middle.y)).toBeLessThan(4);
  }).toPass();
  // The browser remembers the answer, so the next visit does not ask.
  await page.reload();
  await expect(device).toBeVisible();
  await expect(question).toHaveCount(0);
});

test('the cross of a window on the map only closes it and marks no place under it', async ({ page }) => {
  // An empty map: a click in its middle would open the disorder that another test has left there.
  await page.route('**/api/disorders?*', (route) => route.fulfill({ json: { success: true, data: [] } }));
  await openMap(page, '/map?layer=disorder');
  const cross = mapOf(page).getByRole('button', { name: 'Zavrieť' });
  for (const close of [() => cross.click(), () => cross.tap(), () => cross.press('Enter')]) {
    await mapOf(page).click();
    await expect(window(page, 'Je neporiadok tu?')).toBeVisible();
    await close();
    // The map answers a click only when it can no longer become a double click.
    await page.waitForTimeout(600);
    await expect(mapOf(page).getByRole('dialog')).toHaveCount(0);
  }
});

test('a place can be chosen by moving the map, but not outside Myslava', async ({ page }) => {
  await openMap(page, '/map?layer=disorder');
  await page.getByRole('button', { name: 'Nahlásiť neporiadok' }).click();
  await expect(page.getByRole('button', { name: 'Pokračovať' })).toBeEnabled();
  const box = (await mapOf(page).boundingBox())!;
  // To the west until the border is crossed.
  for (let step = 0; step < 8; step += 1) {
    await page.mouse.click(box.x + 40, box.y + box.height / 2);
    await page.waitForTimeout(400);
  }
  await expect(page.getByText(/^Toto miesto je mimo Myslavy/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Pokračovať' })).toBeDisabled();
  // Back again, the last step with an arrow of the keyboard.
  await expect(async () => {
    await page.mouse.click(box.x + box.width - 40, box.y + box.height / 2);
    await expect(page.getByRole('button', { name: 'Pokračovať' })).toBeEnabled({ timeout: 500 });
  }).toPass();
  await mapOf(page).locator('.leaflet-container').focus();
  await page.keyboard.press('ArrowRight');
  await page.getByRole('button', { name: 'Pokračovať' }).click();
  await expect(page).toHaveURL(/\/report\?place=/);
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
    if (path === '/map') await page.getByRole('button', { name: 'Not now' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByText(/Loading/)).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBe(320);
    await axe(page);
  }
});

test('the reports of the admin fit a phone, and their map opens a report', async ({ page }) => {
  // The filter of the address is kept through signing in.
  await signIn(page, '/reports?status=all');
  await expect(page.locator('tbody tr')).toHaveCount(2);
  await page.setViewportSize({ width: 360, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  // The solved disorder is not among the open reports, so the lamp stands alone on the map.
  await page.getByRole('combobox', { name: 'Stav' }).selectOption({ label: 'Nevybavené' });
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await page.getByRole('button', { name: 'Mapa' }).click();
  await page.getByRole('button', { name: /^Č\. \d+: .*lampa E2E-SEED-1/ }).click();
  const above = page.getByRole('region', { name: 'Mapa hlásení' }).getByRole('dialog');
  await expect(above.getByRole('link', { name: '+421905123456' })).toBeVisible();
  await axe(page);
  await above.getByRole('link', { name: 'Otvoriť a vybaviť' }).click();
  await expect(page.getByRole('link', { name: 'E2E-SEED-1' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  await axe(page);
});

test('the statistics count every opening of the site and lead to the reports they count', async ({ page, context }) => {
  const site = await context.newPage();
  const open = async () => {
    const counted = site.waitForResponse((response) => response.url().endsWith('/api/visits'));
    await site.goto('/info');
    expect((await counted).status()).toBe(204);
  };
  const visits = page.getByRole('region', { name: 'Návštevy stránky' }).getByText(/tento mesiac/);
  const count = async () => Number((await visits.innerText()).split(' ')[0]);
  await open();
  await signIn(page, '/statistics');
  const before = await count();

  // The same page loaded again is still the same visit.
  await open();
  await site.reload();
  await expect(site.getByRole('heading', { level: 1 })).toBeVisible();
  await page.reload();
  expect(await count()).toBe(before + 1);

  await page.setViewportSize({ width: 360, height: 800 });
  await page.getByText('Čísla po mesiacoch').click();
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
    await axe(page);
  }
  const kinds = page.getByRole('region', { name: 'Poruchy lámp' });
  await expect(kinds.getByRole('link')).toHaveText([/Nesvieti\s*1$/]);
  await kinds.getByRole('link').click();
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.locator('tbody tr')).toContainText('E2E-SEED-1');
});

test('the settings hold for the pages of the office and for the form of the residents', async ({ page }) => {
  await signIn(page, '/settings');
  await page.setViewportSize({ width: 360, height: 800 });
  const card = (name: string) => page.getByRole('region', { name });
  const start = card('Čo ukazuje Prehľad');
  await start.getByLabel('Import svetelných bodov').uncheck();
  await expect(start.getByRole('status')).toHaveText('Uložené.');
  const views = card('Čím sa stránky otvoria');
  await views.getByRole('group', { name: 'Hlásenia' }).getByRole('button', { name: 'Mapa' }).click();
  await expect(views.getByRole('status')).toHaveText('Uložené.');
  const form = card('Formulár pre obyvateľov');
  await form.getByLabel('Overiť telefónne číslo SMS kódom').check();
  await form.getByLabel('Overiť e-mail kódom').check();
  await expect(form.getByRole('status')).toHaveText('Uložené.');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  await axe(page);

  // Opened anew, so it is the server that remembers.
  await page.goto(`${ADMIN_ORIGIN}/`);
  await expect(page.getByRole('heading', { name: 'Najnovšie hlásenia' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Import svetelných bodov' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Nevybavené hlásenia' }).click();
  await expect(page.getByRole('region', { name: 'Mapa hlásení' })).toBeVisible();

  await page.goto('/report?place=48.7125,21.1985');
  await expect(page.getByRole('button', { name: 'Poslať SMS kód' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Poslať kód na e-mail' })).toBeVisible();

  // Switch OTP off again and verify format is still enforced while submission works without codes.
  await page.goto(`${ADMIN_ORIGIN}/settings`);
  await card('Formulár pre obyvateľov').getByLabel('Overiť telefónne číslo SMS kódom').uncheck();
  await card('Formulár pre obyvateľov').getByLabel('Overiť e-mail kódom').uncheck();
  await expect(card('Formulár pre obyvateľov').getByRole('status')).toHaveText('Uložené.');

  await page.goto('/report?place=48.7125,21.1985');
  await page.getByRole('radio', { name: /Vandalizmus/ }).check();
  await fillContact(page);
  await page.getByRole('button', { name: 'Odoslať hlásenie' }).click();
  await expect(page.getByRole('heading', { name: /^Hlásenie č\. \d+$/ })).toBeVisible();
  await expect(page.getByText('Uložte si odkaz na túto stránku')).toBeVisible();
});
