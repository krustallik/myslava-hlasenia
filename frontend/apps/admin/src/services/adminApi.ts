import type {
  AdminAccount,
  AdminPreferences,
  AdminStreetLightRow,
  AdminUser,
  ImportBatchHistoryPage,
  ImportBatchLog,
  ImportBatchRowPage,
  ImportColumnMapping,
  ImportConfirmResult,
  ImportPreview,
  LampPoint,
  PaginatedAdminActivityLogs,
  PaginatedInventoryAuditLogs,
  PaginatedStreetLights,
  StreetLightsListParams,
} from '@admin/types/admin';
import type {
  DashboardOverview,
  ReportChange,
  ReportDetail,
  ReportFilters,
  ReportPage,
  ReportPoint,
  ReportQuery,
} from '@admin/types/reports';
import type { Period } from '@admin/config/periods';
import type { ContactChecks, OfficeSettings, RetentionSetting } from '@admin/types/settings';
import type { Statistics } from '@admin/types/statistics';
import type { Area } from '@shared/map/area';
import { buildQuery, http, jsonRequest, readBlob } from './adminHttp';
import { downloadFile } from './downloadFile';

export type ExportFormat = 'csv' | 'json' | 'geojson';

interface PageParams {
  page?: number;
  limit?: number;
  offset?: number;
}
interface LampFields {
  inventoryNumber: string;
  latitude: number;
  longitude: number;
}

const lampBody = ({ inventoryNumber, latitude, longitude }: LampFields) => ({
  inventory_number: inventoryNumber,
  latitude,
  longitude,
});

/** Every request the administration sends, by the part of the API it belongs to. */
export const adminApi = {
  login: (username: string, password: string) => http.login<AdminUser>('/admin/auth/login', { username, password }),
  logout: () => http.post<{ message: string }>('/admin/auth/logout', undefined),
  me: () => http.get<AdminUser | null>('/admin/auth/me', { silent: true }),

  listAdminAccounts: () => http.get<AdminAccount[]>('/admin/accounts'),
  createAdminAccount: (account: { username: string; password: string; fullName?: string }) =>
    http.post<{ id: number; username: string }>('/admin/accounts', account),
  changeAdminPassword: (id: number, password: string) => http.put<null>(`/admin/accounts/${id}/password`, { password }),
  deleteAdminAccount: (id: number) => http.delete<null>(`/admin/accounts/${id}`),

  listStreetLights: ({ signal, reportedOnly, ...params }: StreetLightsListParams = {}) =>
    http.get<PaginatedStreetLights>(
      `/admin/street-lights${buildQuery({ ...params, reportedOnly: reportedOnly ? 'true' : undefined })}`,
      { signal },
    ),
  listLampPoints: () => http.get<LampPoint[]>('/admin/street-lights/map'),
  getStreetLight: (id: number) => http.get<AdminStreetLightRow>(`/admin/street-lights/${id}`),
  createStreetLight: (lamp: LampFields) => http.post<AdminStreetLightRow>('/admin/street-lights', lampBody(lamp)),
  /** `updatedAt` is the state the change was based on; the server refuses to overwrite a newer one. */
  updateStreetLight: (id: number, lamp: LampFields, updatedAt: string) =>
    http.put<AdminStreetLightRow>(`/admin/street-lights/${id}`, { ...lampBody(lamp), updated_at: updatedAt }),
  deleteStreetLight: (id: number) => http.delete<{ message: string }>(`/admin/street-lights/${id}`),
  exportStreetLights: (format: ExportFormat, { search }: Pick<StreetLightsListParams, 'search'> = {}) =>
    downloadFile(`/admin/street-lights/export${buildQuery({ format, search })}`, `street-lights.${format}`),

  importPreview: (file: File, columns?: ImportColumnMapping) => {
    const form = new FormData();
    form.append('file', file);
    const choice = columns && `${columns.number},${columns.latitude},${columns.longitude}`;
    return http.upload<ImportPreview>(`/admin/street-lights/import/preview${buildQuery({ columns: choice })}`, form);
  },
  getImportPreviewRows: (previewId: string, page: number, limit: number, sortBy: string, sortOrder: 'asc' | 'desc') =>
    http.get<ImportPreview>(
      `/admin/street-lights/import/preview/${encodeURIComponent(previewId)}${buildQuery({ page, limit, sortBy, sortOrder })}`,
    ),
  importConfirm: (previewId: string, allowUpdate: boolean) =>
    http.post<ImportConfirmResult>('/admin/street-lights/import/confirm', { previewId, allowUpdate }),
  getImportStatus: (id: number) => http.get<ImportBatchLog>(`/admin/street-lights/imports/${id}`),
  getImportRows: (id: number, params: PageParams & { outcome?: string; cursor?: number } = {}) =>
    http.get<ImportBatchRowPage>(`/admin/street-lights/imports/${id}/rows${buildQuery({ ...params })}`),

  getSettings: () => http.get<OfficeSettings>('/admin/settings'),
  setContactChecks: (checks: ContactChecks) => http.put<ContactChecks>('/admin/settings/contact-checks', checks),
  savePreferences: (preferences: AdminPreferences) =>
    http.put<AdminPreferences>('/admin/settings/preferences', preferences),
  setRetention: (days: number) => http.put<RetentionSetting>('/admin/settings/retention', { days }),

  getActivityLogs: (params: PageParams = {}) =>
    http.get<PaginatedAdminActivityLogs>(`/admin/logs/activity${buildQuery({ ...params })}`),
  getInventoryAuditLogs: (params: PageParams = {}) =>
    http.get<PaginatedInventoryAuditLogs>(`/admin/logs/inventory${buildQuery({ ...params })}`),
  getImportBatches: (params: PageParams = {}) =>
    http.get<ImportBatchHistoryPage>(`/admin/logs/imports${buildQuery({ ...params })}`),

  getArea: async (): Promise<Area> => (await http.get<{ area: Area }>('/site')).area,
  getDashboardOverview: () => http.get<DashboardOverview>('/admin/reports/overview'),
  getStatistics: (period: Period, signal: AbortSignal) =>
    http.get<Statistics>(`/admin/statistics${buildQuery({ period })}`, { signal }),
  // The filters may hold a name or an e-mail, so they travel in the body and never in an address.
  searchReports: (query: ReportQuery, signal?: AbortSignal) =>
    http.post<ReportPage>('/admin/reports/search', query, signal),
  getReportPoints: (filters: ReportFilters, signal?: AbortSignal) =>
    http.post<ReportPoint[]>('/admin/reports/map', filters, signal),
  exportReports: (filters: ReportFilters) =>
    downloadFile('/admin/reports/export', 'hlasenia.csv', jsonRequest('POST', filters)),
  getReport: (id: number) => http.get<ReportDetail>(`/admin/reports/${id}`),
  /** `version` is the state the change was based on; the server refuses to overwrite a newer one. */
  changeReport: (id: number, change: ReportChange & { version: number }) =>
    http.patch<ReportDetail>(`/admin/reports/${id}`, change),
  deleteReport: (id: number) => http.delete<null>(`/admin/reports/${id}`),
  getReportPhoto: (id: number, photoId: string, size: 'small' | 'full') =>
    readBlob(`/admin/reports/${id}/photos/${photoId}${size === 'small' ? '?size=small' : ''}`),
  publishReportPhoto: (id: number, photoId: string, isPublic: boolean) =>
    http.put<ReportDetail>(`/admin/reports/${id}/photos/${photoId}`, { isPublic }),
  exportPersonalData: (id: number) => downloadFile(`/admin/reports/${id}/personal-data`, `hlasenie-${id}.json`),
  removePersonalData: (id: number) => http.delete<ReportDetail>(`/admin/reports/${id}/personal-data`),
};
