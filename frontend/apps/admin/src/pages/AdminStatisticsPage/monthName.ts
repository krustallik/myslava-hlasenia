const formatter = new Intl.DateTimeFormat('sk-SK', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** 2026-12 as people say it. */
export const monthName = (month: string) => formatter.format(new Date(`${month}-01T00:00:00Z`));
