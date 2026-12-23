import type { Position } from '@shared/map/area';
import type { ReportKind, ReportStatus } from '@shared/reportNames';

/** What the list, the map and the exported file have in common. Empty means everything. */
export interface ReportFilters {
  kind?: ReportKind;
  category?: string;
  /** `open` means new and in progress. */
  status?: ReportStatus | 'open';
  period?: string;
  lightPointId?: number;
  search?: string;
}

export interface ReportQuery extends ReportFilters {
  page: number;
  limit: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface ReportPoint extends Position {
  id: number;
  kind: ReportKind;
  category: string;
  status: ReportStatus;
  submittedAt: string;
  /** The number of the lamp when it was reported; null for a disorder. */
  inventoryNumber: string | null;
}

export interface ReportRow extends ReportPoint {
  closedAt: string | null;
  /** Null for a disorder and for a lamp deleted since. */
  lightPointId: number | null;
  /** At most the first 200 characters. */
  description: string | null;
  photoCount: number;
}

export interface ReportPage {
  items: ReportRow[];
  total: number;
  page: number;
  limit: number;
}

export interface ReportPhoto {
  id: string;
  width: number;
  height: number;
  isPublic: boolean;
}

export interface ReportEvent {
  id: number;
  at: string;
  action: string;
  status: ReportStatus | null;
  admin: string | null;
}

export interface ReportEmail {
  id: number;
  kind: 'received' | 'resolved' | 'rejected';
  state: 'waiting' | 'sent' | 'failed';
  at: string;
  /** Why it could not be delivered, as a code. */
  error: string | null;
}

export interface ReportDetail extends ReportPoint {
  /** Goes back with every change, so that two administrators do not overwrite each other. */
  version: number;
  closedAt: string | null;
  lightPointId: number | null;
  description: string | null;
  descriptionPublic: boolean;
  publicNote: string | null;
  internalNote: string | null;
  contactName: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  consentVersion: string;
  consentAt: string;
  personalDataRemovedAt: string | null;
  personalDataRemovedBy: 'retention' | 'resident' | 'admin' | null;
  photos: ReportPhoto[];
  events: ReportEvent[];
  emails: ReportEmail[];
  /** Whether the resident can get a letter about the next step. */
  mail: 'ready' | 'no_address' | 'no_mailbox';
  otherOpenForLamp: number;
}

/** Only what changes. What the resident has reported is not here: the office cannot change it. */
export interface ReportChange {
  status?: ReportStatus;
  publicNote?: string;
  internalNote?: string;
  descriptionPublic?: boolean;
  /** A solved report closes also the other open reports of its lamp. */
  sameLamp?: boolean;
}

export interface DashboardOverview {
  lamps: number;
  newReports: number;
  inProgress: number;
  lampMonth: number;
  disorderMonth: number;
  recent: ReportRow[];
}

export interface RetentionSetting {
  days: number;
  min: number;
  max: number;
  limitDays: number;
}
