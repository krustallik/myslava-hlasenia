/** The office that receives the reports. Check these four lines before the site is opened to people. */
export const OFFICE = {
  name: 'Miestny úrad Mestskej časti Košice-Myslava',
  controller: 'Mestská časť Košice-Myslava',
  address: 'Pod horou 22, 040 16 Košice',
  phone: '055/685 31 12',
  email: 'sekretariat@myslava.eu',
  website: 'https://www.myslava.eu',
} as const;

/** The version of the text about personal data. A new text needs a new version, here and in the server (reportRules.ts). */
export const CONSENT_VERSION = '2026-12-23';
