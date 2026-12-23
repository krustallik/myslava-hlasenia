import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { OFFICE } from '../../src/config/office.js';
import { CONSENT_VERSIONS } from '../../src/domain/reportRules.js';

const publicSite = readFileSync(new URL('../../../frontend/apps/public/src/config/office.ts', import.meta.url), 'utf8');

it('letters and the public site name the same office', () => {
  for (const [name, value] of Object.entries(OFFICE)) expect(publicSite).toContain(`${name}: '${value}'`);
});

it('the server takes the consent with the text that is on the public site', () => {
  expect(publicSite).toContain(`CONSENT_VERSION = '${CONSENT_VERSIONS[0]}'`);
});
