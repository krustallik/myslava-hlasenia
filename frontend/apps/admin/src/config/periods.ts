/** How far back a list or the statistics look, by the codes of the server. */
export const PERIODS = [
  ['all', 'Celé obdobie'],
  ['day', 'Posledných 24 hodín'],
  ['week', 'Posledných 7 dní'],
  ['month', 'Posledný mesiac'],
  ['half-year', 'Posledný polrok'],
  ['year', 'Posledný rok'],
] as const;
export type Period = (typeof PERIODS)[number][0];

/** The period written in the address of a page; without one, or with an unknown one, the usual one. */
export const readPeriod = (params: URLSearchParams, usual: Period): Period =>
  PERIODS.find(([value]) => value === params.get('period'))?.[0] ?? usual;
