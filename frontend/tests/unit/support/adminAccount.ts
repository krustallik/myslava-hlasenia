import type { AdminPreferences, AdminUser } from '@admin/types/admin';

/** A signed-in administrator who has arranged nothing, or only what a test needs. */
export const adminAccount = (preferences: Partial<AdminPreferences> = {}): AdminUser => ({
  id: 7,
  username: 'synthetic-admin',
  fullName: 'Synthetic Admin',
  isMain: true,
  preferences: { hidden: [], reportsView: 'list', lampsView: 'list', ...preferences },
});
