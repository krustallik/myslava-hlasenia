import { adminPath } from '@admin/config/adminRoutes';

let search = '';

/** Remembers the list or the map a report is opened from, with its filters. */
export const rememberReports = (current: string): void => {
  search = current;
};

/** Where "back" leads from a report. */
export const lastReports = (): string => adminPath(`reports${search}`);
