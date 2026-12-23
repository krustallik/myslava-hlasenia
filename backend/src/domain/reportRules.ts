/** Codes stored in the database. Their names for people are in frontend/shared/reportNames.ts. */
export const REPORT_CATEGORIES = {
  lamp: ['not_lit', 'goes_out', 'group_not_lit', 'damaged_pole', 'exposed_wires', 'tilted', 'overgrown', 'other'],
  disorder: ['parking', 'dump', 'full_bin', 'fallen_tree', 'road', 'vandalism', 'animals', 'other'],
} as const;

export type ReportKind = keyof typeof REPORT_CATEGORIES;
export const REPORT_KINDS = Object.keys(REPORT_CATEGORIES) as ReportKind[];

export const REPORT_STATUSES = ['new', 'in_progress', 'resolved', 'rejected'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];
/** Somebody still has to do something about these. */
export const OPEN_STATUSES = ['new', 'in_progress'] as const satisfies readonly ReportStatus[];

/** Where a report may go from each status. A closed one is opened again before anything else happens to it. */
export const NEXT_STATUSES: Record<ReportStatus, readonly ReportStatus[]> = {
  new: ['in_progress', 'resolved', 'rejected'],
  in_progress: ['resolved', 'rejected'],
  resolved: ['in_progress'],
  rejected: ['in_progress'],
};

/** How far back a map or a list looks. */
export const PERIOD_INTERVALS = {
  day: '1 day',
  week: '7 days',
  month: '1 month',
  'half-year': '6 months',
  year: '1 year',
  all: null,
} as const;
export type Period = keyof typeof PERIOD_INTERVALS;

export function isOneOf<Value extends string>(values: readonly Value[], value: unknown): value is Value {
  return (values as readonly unknown[]).includes(value);
}

export const isPeriod = (value: unknown): value is Period =>
  typeof value === 'string' && Object.hasOwn(PERIOD_INTERVALS, value);

export const isCategoryOf = (kind: ReportKind, value: unknown): value is string =>
  isOneOf<string>(REPORT_CATEGORIES[kind], value);

/** Versions of the privacy text residents may agree to: the newest first. The text is on the public site. */
export const CONSENT_VERSIONS = ['2026-12-24'] as const;

/** Personal data goes away at the latest this long after a report was sent, closed or not. */
export const RETENTION_LIMIT_DAYS = 730;
/** The administrator may choose a shorter time, counted from the day the report is closed. */
export const RETENTION_DAYS = { default: RETENTION_LIMIT_DAYS, min: 30, max: RETENTION_LIMIT_DAYS } as const;
