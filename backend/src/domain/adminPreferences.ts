import { isOneOf } from './reportRules.js';

/** Parts of the start page an administrator may hide. */
export const START_PAGE_PARTS = [
  'new',
  'in_progress',
  'lamp_month',
  'disorder_month',
  'visits_month',
  'recent',
  'import',
] as const;
type StartPagePart = (typeof START_PAGE_PARTS)[number];
/** Shown only to those who ask for it. */
const HIDDEN_AT_FIRST: readonly StartPagePart[] = ['visits_month'];
const VIEWS = ['list', 'map'] as const;

/** How an administrator arranged the pages for themself. */
export interface AdminPreferences {
  /** Parts of the start page that are not shown. */
  hidden: StartPagePart[];
  /** What the page of reports and the page of lamps open with. */
  reportsView: (typeof VIEWS)[number];
  lampsView: (typeof VIEWS)[number];
}

/** What is missing or unknown falls back to the usual look: neither an old value nor a strange request breaks a page. */
export function readPreferences(value: unknown): AdminPreferences {
  const { hidden, reportsView, lampsView } = Object(value) as Partial<Record<keyof AdminPreferences, unknown>>;
  const readView = (view: unknown) => (isOneOf(VIEWS, view) ? view : VIEWS[0]);
  return {
    hidden: START_PAGE_PARTS.filter((part) => (Array.isArray(hidden) ? hidden : HIDDEN_AT_FIRST).includes(part)),
    reportsView: readView(reportsView),
    lampsView: readView(lampsView),
  };
}
