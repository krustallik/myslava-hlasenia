import type { Position } from '@shared/map/area';
import type { ReportStatus } from '@shared/reportNames';
import type { ReportPoint } from '@admin/types/reports';

export interface ReportPlace extends Position {
  id: string;
  /** Of the report that needs somebody most. */
  status: ReportStatus;
  reports: ReportPoint[];
}

const URGENCY: readonly ReportStatus[] = ['new', 'in_progress', 'resolved', 'rejected'];

/** All reports of one lamp stand at the same place. One marker for a place, or the top one would hide the others. */
export function placesOf(points: readonly ReportPoint[]): ReportPlace[] {
  const places = new Map<string, ReportPlace>();
  for (const point of points) {
    const { latitude, longitude, status } = point;
    const id = `${latitude} ${longitude}`;
    const place = places.get(id);
    if (!place) {
      places.set(id, { id, latitude, longitude, status, reports: [point] });
      continue;
    }
    place.reports.push(point);
    if (URGENCY.indexOf(status) < URGENCY.indexOf(place.status)) place.status = status;
  }
  return [...places.values()];
}

/** "Lampa 12: 3 hlásenia" */
export function placeName({ reports }: ReportPlace): string {
  const [{ inventoryNumber }] = reports;
  const oneLamp = inventoryNumber && reports.every((report) => report.inventoryNumber === inventoryNumber);
  return `${oneLamp ? `Lampa ${inventoryNumber}` : 'Jedno miesto'}: ${reports.length} ${reports.length < 5 ? 'hlásenia' : 'hlásení'}`;
}
