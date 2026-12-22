export interface Position {
  latitude: number;
  longitude: number;
}

/** What GET /api/site says about the only area this application serves. */
export interface Area {
  boundary: Array<[longitude: number, latitude: number]>;
  bounds: { west: number; south: number; east: number; north: number };
}

/** The server decides in the end (backend/src/domain/area.ts); this only saves people a refused form. */
export function isInArea({ boundary }: Area, { latitude, longitude }: Position): boolean {
  let inside = false;
  for (let i = 1; i < boundary.length; i += 1) {
    const [x1, y1] = boundary[i - 1];
    const [x2, y2] = boundary[i];
    if (y1 > latitude !== y2 > latitude && longitude < ((x2 - x1) * (latitude - y1)) / (y2 - y1) + x1) inside = !inside;
  }
  return inside;
}
