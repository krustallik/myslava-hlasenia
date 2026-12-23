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

const METRES_PER_DEGREE = 111_200;

/** Is the place inside, or at most so many metres behind the border? */
export function isNearArea(area: Area, place: Position, metres: number): boolean {
  if (isInArea(area, place)) return true;
  const metresPerLongitude = METRES_PER_DEGREE * Math.cos((place.latitude * Math.PI) / 180);
  // The border in metres, seen from the place.
  const corners = area.boundary.map(([longitude, latitude]) => [
    (longitude - place.longitude) * metresPerLongitude,
    (latitude - place.latitude) * METRES_PER_DEGREE,
  ]);
  return corners.slice(1).some(([x2, y2], i) => {
    const [x, y] = corners[i];
    const [dx, dy] = [x2 - x, y2 - y];
    const share = Math.min(1, Math.max(0, -(x * dx + y * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(x + share * dx, y + share * dy) <= metres;
  });
}
