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
