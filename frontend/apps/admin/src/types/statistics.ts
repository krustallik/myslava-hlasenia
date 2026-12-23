import type { ReportKind } from '@shared/reportNames';

export interface MonthNumbers {
  /** Written as 2026-12. */
  month: string;
  /** How many times the public site was opened. */
  visits: number;
  lamps: number;
  disorders: number;
}

export interface KindCount {
  kind: ReportKind;
  category: string;
  count: number;
}

export interface Statistics {
  /** The last twelve months, the current one last. */
  months: MonthNumbers[];
  /** The first day on which somebody opened the site and it was counted. */
  visitsSince: string | null;
  /** What was reported in the chosen period, the most frequent first. */
  kinds: KindCount[];
  reports: {
    sent: number;
    open: number;
    resolved: number;
    rejected: number;
    /** Half of the solved reports took less. */
    daysToSolve: number | null;
  };
}
