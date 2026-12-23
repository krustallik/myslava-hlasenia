import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { OFFICE } from '../../src/config/office.js';
import { START_PAGE_PARTS } from '../../src/domain/adminPreferences.js';
import { CONSENT_VERSIONS } from '../../src/domain/reportRules.js';

const read = (path: string) => readFileSync(new URL(`../../../frontend/apps/${path}`, import.meta.url), 'utf8');
const publicSite = read('public/src/config/office.ts');

it('letters and the public site name the same office', () => {
  for (const [name, value] of Object.entries(OFFICE)) expect(publicSite).toContain(`${name}: '${value}'`);
});

it('the server takes the consent with the text that is on the public site', () => {
  expect(publicSite).toContain(`CONSENT_VERSION = '${CONSENT_VERSIONS[0]}'`);
});

it('the server remembers every part of the start page an administrator can hide', () => {
  const parts = [...read('admin/src/config/startPage.ts').matchAll(/^ {2}(\w+): '/gm)].map(([, part]) => part);
  expect(parts).toEqual([...START_PAGE_PARTS]);
});
