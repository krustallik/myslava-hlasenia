import type { Area, Position } from '@shared/map/area';
import type { Period, ReportStatus } from '@shared/reportNames';
import { API_BASE } from '@shared/apiBase';
import { requestData } from './client';

export interface ContactChecks {
  phone: boolean;
  email: boolean;
}

export interface Site {
  area: Area;
  /** Personal data is deleted `days` after a report is closed, and at the latest `limitDays` after it was sent. */
  retention: { days: number; limitDays: number };
  /** What the office insists on; a contact it does not check may be anything, or missing. */
  contactChecks: ContactChecks;
}

export interface Lamp extends Position {
  id: number;
  number: string;
  /** Since when somebody has been waiting for its repair. */
  reportedAt: string | null;
}

export interface Disorder extends Position {
  id: string;
  category: string;
  status: Exclude<ReportStatus, 'rejected'>;
  submittedAt: string;
  closedAt: string | null;
  publicNote: string | null;
  description: string | null;
  photos: Array<{ id: string; width: number; height: number }>;
}

export const getSite = () => requestData<Site>('/site');
export const getLamps = () => requestData<Lamp[]>('/lamps');
export const getDisorders = (period: Period) => requestData<Disorder[]>(`/disorders?period=${period}`);
export const publicPhotoUrl = (id: string, size: 'small' | 'full') =>
  `${API_BASE}/photos/${id}${size === 'small' ? '?size=small' : ''}`;
