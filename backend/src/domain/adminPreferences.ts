import { isOneOf } from './reportRules.js';

/** Parts of the start page an administrator may hide. */
export const START_PAGE_PARTS = ['new', 'in_progress', 'lamp_month', 'disorder_month', 'recent', 'import'] as const;
const VIEWS = ['list', 'map'] as const;

/** How an administrator arranged the pages for themself. */
export interface AdminPreferences {
  /** Parts of the start page that are not shown. */
  hidden: Array<(typeof START_PAGE_PARTS)[number]>;
  /** What the page of reports and the page of lamps open with. */
  reportsView: (typeof VIEWS)[number];
  lampsView: (typeof VIEWS)[number];
}

/** What is missing or unknown falls back to the usual look: neither an old value nor a strange request breaks a page. */
export function readPreferences(value: unknown): AdminPreferences {
  const { hidden, reportsView, lampsView } = Object(value) as Partial<Record<keyof AdminPreferences, unknown>>;
  const readView = (view: unknown) => (isOneOf(VIEWS, view) ? view : VIEWS[0]);
  return {
    hidden: START_PAGE_PARTS.filter((part) => Array.isArray(hidden) && hidden.includes(part)),
    reportsView: readView(reportsView),
    lampsView: readView(lampsView),
  };
}
