import { readFileSync } from 'node:fs';

export interface Position {
  latitude: number;
  longitude: number;
}

type Ring = ReadonlyArray<readonly [longitude: number, latitude: number]>;

/** The only area this application serves. Another municipality needs only another file. */
const boundary = JSON.parse(readFileSync(new URL('../data/myslava.geojson', import.meta.url), 'utf8')) as {
  geometry: { type: 'Polygon'; coordinates: [Ring] };
};
const ring = boundary.geometry.coordinates[0];
const longitudes = ring.map(([longitude]) => longitude);
const latitudes = ring.map(([, latitude]) => latitude);

/** For the map: it draws the border and lets nobody pick a place behind it. */
export const area = {
  boundary: ring,
  bounds: {
    west: Math.min(...longitudes),
    south: Math.min(...latitudes),
    east: Math.max(...longitudes),
    north: Math.max(...latitudes),
  },
};

/** Counts how many sides of the border lie to the east: an odd number means inside. */
export function isInArea({ latitude, longitude }: Position): boolean {
  const { west, south, east, north } = area.bounds;
  if (!(longitude >= west && longitude <= east && latitude >= south && latitude <= north)) return false;
  let inside = false;
  for (let i = 1; i < ring.length; i += 1) {
    const y1 = latitudes[i - 1];
    const y2 = latitudes[i];
    if (y1 > latitude === y2 > latitude) continue;
    const x1 = longitudes[i - 1];
    if (longitude < ((longitudes[i] - x1) * (latitude - y1)) / (y2 - y1) + x1) inside = !inside;
  }
  return inside;
}

const METRES_PER_DEGREE = 111_200;

/** Is the place inside, or at most so many metres behind the border? */
export function isNearArea(position: Position, metres: number): boolean {
  if (isInArea(position)) return true;
  const metresPerLongitude = METRES_PER_DEGREE * Math.cos((position.latitude * Math.PI) / 180);
  const { west, south, east, north } = area.bounds;
  // Most lamps of a list of the whole city are far away: the long border does not have to be walked for them.
  const away = Math.max(
    (west - position.longitude) * metresPerLongitude,
    (position.longitude - east) * metresPerLongitude,
    (south - position.latitude) * METRES_PER_DEGREE,
    (position.latitude - north) * METRES_PER_DEGREE,
  );
  if (!(away <= metres)) return false;
  for (let i = 1; i < ring.length; i += 1) {
    // One side of the border in metres, seen from the place, and the point of it that is the nearest.
    const x = (longitudes[i - 1] - position.longitude) * metresPerLongitude;
    const y = (latitudes[i - 1] - position.latitude) * METRES_PER_DEGREE;
    const dx = (longitudes[i] - longitudes[i - 1]) * metresPerLongitude;
    const dy = (latitudes[i] - latitudes[i - 1]) * METRES_PER_DEGREE;
    const share = Math.min(1, Math.max(0, -(x * dx + y * dy) / (dx * dx + dy * dy || 1)));
    if ((x + share * dx) ** 2 + (y + share * dy) ** 2 <= metres ** 2) return true;
  }
  return false;
}
