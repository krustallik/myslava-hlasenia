import { randomBytes, randomUUID } from 'node:crypto';
import bcrypt from 'bcrypt';
import sharp from 'sharp';
import { config } from '../config/index.js';
import { pool } from '../db/pool.js';
import { area, isInArea, type Position } from '../domain/area.js';
import { CONSENT_VERSIONS, REPORT_CATEGORIES, type ReportKind } from '../domain/reportRules.js';
import { submitReport } from '../services/reports/submitReport.js';

const GRID = 16;

/** Places spread evenly over the area. */
function placesInside(): Position[] {
  const { west, south, east, north } = area.bounds;
  const places: Position[] = [];
  for (let row = 1; row < GRID; row += 1) {
    for (let column = 1; column < GRID; column += 1) {
      const place = {
        latitude: Number((south + ((north - south) * row) / GRID).toFixed(6)),
        longitude: Number((west + ((east - west) * (column + (row % 2) / 2)) / GRID).toFixed(6)),
      };
      if (isInArea(place)) places.push(place);
    }
  }
  return places;
}

const photo = (shade: number) =>
  sharp({ create: { width: 1200, height: 800, channels: 3, background: { r: shade, g: 130, b: 200 - shade } } })
    .jpeg()
    .toBuffer();

async function addReport(
  kind: ReportKind,
  index: number,
  place: Position,
  lightPointId: number | null,
  daysAgo: number,
) {
  const categories = REPORT_CATEGORIES[kind];
  const { number } = await submitReport(
    {
      kind,
      category: categories[index % categories.length],
      lightPointId,
      position: kind === 'disorder' ? place : null,
      description: `Ukážkové hlásenie ${index + 1}`,
      contact: { name: index % 2 ? 'Ukážkový Obyvateľ' : null, phone: '+421900000000', email: 'obyvatel@example.test' },
      consentVersion: CONSENT_VERSIONS[0],
      locale: 'sk',
      attemptId: randomUUID(),
      trackingToken: randomBytes(32).toString('base64url'),
    },
    index % 3 === 0 ? [await photo(40 + index * 10)] : [],
  );
  const status = ['new', 'new', 'in_progress', 'resolved'][index % 4];
  await pool.query(
    `UPDATE reports SET submitted_at = NOW() - $2 * INTERVAL '1 day', status = $3::varchar,
            closed_at = CASE WHEN $3::varchar = 'resolved' THEN NOW() END WHERE id = $1`,
    [number, daysAgo, status],
  );
}

/** Fills an empty development database with made-up lamps and reports and one administrator. */
async function seedDemo(): Promise<string> {
  if (config.nodeEnv === 'production') throw new Error('Demo data must not be loaded in production.');
  const { rows } = await pool.query<{ used: boolean }>(
    'SELECT EXISTS (SELECT 1 FROM light_points) OR EXISTS (SELECT 1 FROM admins) AS used',
  );
  if (rows[0]?.used) throw new Error('The database already contains data; nothing was changed.');

  const places = placesInside();
  await pool.query(
    `INSERT INTO light_points (inventory_number, geom)
     SELECT 'DEMO-' || lpad(n::text, 3, '0'), ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)
       FROM UNNEST($1::float8[], $2::float8[]) WITH ORDINALITY AS place (longitude, latitude, n)`,
    [places.map(({ longitude }) => longitude), places.map(({ latitude }) => latitude)],
  );
  const { rows: lamps } = await pool.query<{ id: number }>('SELECT id FROM light_points ORDER BY id LIMIT 6');
  for (const [index, lamp] of lamps.entries()) await addReport('lamp', index, places[index], lamp.id, 150 - index * 8);
  for (let index = 0; index < 16; index += 1) {
    // Beside a lamp, not on it.
    const lamp = places[(index * 7) % places.length];
    const beside = { ...lamp, latitude: lamp.latitude + 0.0004 };
    await addReport('disorder', index, isInArea(beside) ? beside : lamp, null, 105 - index * 7);
  }

  const password = randomBytes(12).toString('base64url');
  await pool.query('INSERT INTO admins (username, password_hash, full_name) VALUES ($1, $2, $3)', [
    'admin',
    await bcrypt.hash(password, 12),
    'Demo administrator',
  ]);
  return password;
}

try {
  const password = await seedDemo();
  console.info(`The demo data is ready. Administrator "admin", password: ${password}`);
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Loading the demo data failed.');
  process.exitCode = 1;
} finally {
  await pool.end();
}
