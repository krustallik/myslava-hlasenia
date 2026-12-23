import type { StartPagePart } from '@admin/types/admin';

/** What the start page is made of, by the names an administrator sees on it and in the settings. */
export const START_PAGE_PARTS: Readonly<Record<StartPagePart, string>> = {
  new: 'Nové hlásenia',
  in_progress: 'Rieši sa',
  lamp_month: 'Lampy za mesiac',
  disorder_month: 'Neporiadok za mesiac',
  visits_month: 'Návštevy za mesiac',
  recent: 'Najnovšie hlásenia',
  import: 'Import svetelných bodov',
};
