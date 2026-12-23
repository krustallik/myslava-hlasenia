import type { Period } from '@admin/config/periods';

export type StartPagePart =
  'new' | 'in_progress' | 'lamp_month' | 'disorder_month' | 'visits_month' | 'recent' | 'import';
type DataView = 'list' | 'map';

/** How an administrator arranged the pages for themself. */
export interface AdminPreferences {
  /** Parts of the start page that are not shown. */
  hidden: StartPagePart[];
  /** What the page of reports and the page of lamps open with. */
  reportsView: DataView;
  lampsView: DataView;
}

export interface AdminUser {
  id: number;
  username: string;
  fullName: string | null;
  /** The first administrator, who manages the accounts of the others. */
  isMain: boolean;
  preferences: AdminPreferences;
}

export interface AdminAccount extends Omit<AdminUser, 'preferences'> {
  createdAt: string;
}

/** A lamp is its city pole ID and coordinates; nothing else is stored. */
export interface AdminStreetLightRow {
  id: number;
  inventory_number: string;
  latitude: string;
  longitude: string;
  created_at: string;
  updated_at: string;
  /** Only present in the list response: reports for this lamp in the requested period. */
  report_count?: number;
  last_report?: string | null;
}

export interface AdminStreetLight {
  id: number;
  inventoryNumber: string;
  latitude: number;
  longitude: number;
  createdAt: string;
  updatedAt: string;
  reportCount: number;
  lastReport: string | null;
}

/** A lamp on the map. */
export interface LampPoint {
  id: number;
  number: string;
  latitude: number;
  longitude: number;
  /** Since when a report about it waits. */
  reportedAt: string | null;
}

export interface StreetLightsListParams {
  page?: number;
  limit?: number;
  search?: string;
  signal?: AbortSignal;
  sortBy?: 'id' | 'inventory_number' | 'created_at' | 'updated_at' | 'report_count' | 'last_report';
  sortOrder?: 'asc' | 'desc';
  /** Counts only the reports of this period. */
  period?: Period;
  reportedOnly?: boolean;
}

export interface PaginatedStreetLights {
  items: AdminStreetLightRow[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface InventoryAuditLog {
  id: number;
  admin_username: string | null;
  entity_id: number;
  inventory_number: string;
  action: string;
  created_at: string;
}

interface ImportRowResult {
  rowIndex: number;
  inventoryNumber: string;
  action: 'create' | 'update' | 'unchanged' | 'skip' | 'error';
  code?: string;
  message?: string;
  existingId?: number;
}

/** Zero-based column positions; -1 means not chosen. */
export interface ImportColumnMapping {
  number: number;
  latitude: number;
  longitude: number;
}

export interface ImportDetection {
  format: 'csv' | 'json' | 'geojson';
  encoding: string;
  delimiter?: string;
  columns: string[];
  mapping: ImportColumnMapping;
}

export interface ImportPreview {
  /** Only in the answer to an upload. */
  detected?: ImportDetection;
  previewId: string;
  filename: string;
  totalRows: number;
  results: ImportRowResult[];
  pagination: { page: number; limit: number; totalPages: number };
  summary: {
    toCreate: number;
    toUpdate: number;
    unchanged: number;
    skipped: number;
    errors: number;
  };
}

export interface ImportConfirmResult {
  batchId: number;
  status: string;
  totalRows: number;
}

export interface AdminActivityLog {
  id: number;
  action: string;
  entity_type: string | null;
  entity_id: number | null;
  /** The user name, when the entry is about an account. */
  entity_name: string | null;
  created_at: string;
  admin_username: string | null;
}

export interface PaginatedAdminActivityLogs {
  items: AdminActivityLog[];
  total: number;
  limit: number;
  offset: number;
}

export interface PaginatedInventoryAuditLogs {
  items: InventoryAuditLog[];
  total: number;
  limit: number;
  offset: number;
}

export interface ImportBatchLog {
  id: number;
  filename: string;
  uploaded_by_admin_id: number | null;
  uploaded_by_username: string | null;
  total_rows: number;
  created_rows: number;
  updated_rows: number;
  skipped_rows: number;
  failed_rows: number;
  successful_rows: number;
  applied_rows: number;
  unchanged_rows: number;
  status: string;
  created_at: string;
  queued_at: string;
  started_at: string | null;
  completed_at: string | null;
}

export interface ImportBatchHistoryPage {
  items: ImportBatchLog[];
  total: number;
  limit: number;
  offset: number;
  page?: number;
  totalPages?: number;
}

export interface ImportBatchRow {
  source_row_number: number;
  inventory_number: string | null;
  outcome: string;
  entity_id: number | null;
  reason_code: string | null;
  safe_reason: string | null;
}

export interface ImportBatchRowPage {
  items: ImportBatchRow[];
  nextCursor: number | null;
}

export function mapAdminStreetLight(row: AdminStreetLightRow): AdminStreetLight {
  return {
    id: row.id,
    inventoryNumber: row.inventory_number,
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    reportCount: row.report_count ?? 0,
    lastReport: row.last_report ?? null,
  };
}
