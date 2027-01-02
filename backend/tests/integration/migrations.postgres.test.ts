import fs from 'node:fs';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import pg, { type Pool } from 'pg';
import { runMigrations } from '../../src/db/migrate.js';
import { canonicalizeInventoryNumber } from '../../src/domain/inventoryIdentity.js';
import { migrationChecksum } from '../../src/db/migrationChecksum.js';
import { databaseTestsEnabled } from '../support/testDatabase.js';

const baseConfig = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 5432),
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres',
  database: process.env.DB_NAME || 'myslava',
};
const createdDatabases = new Set<string>();
const maintenancePool = new pg.Pool(baseConfig);

function testDatabaseName(): string {
  return `migration_case_${process.pid}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

async function createDatabase(): Promise<{ name: string; pool: Pool }> {
  const name = testDatabaseName();
  await maintenancePool.query(`CREATE DATABASE "${name}"`);
  createdDatabases.add(name);
  return { name, pool: new pg.Pool({ ...baseConfig, database: name }) };
}

async function installTrigramExtension(pool: Pool): Promise<void> {
  await pool.query('CREATE EXTENSION IF NOT EXISTS pg_trgm');
}

async function createNonUtf8Database(): Promise<{ name: string; pool: Pool }> {
  const name = testDatabaseName();
  await maintenancePool.query(
    `CREATE DATABASE "${name}" WITH TEMPLATE template0 ENCODING 'LATIN1' LC_COLLATE 'C' LC_CTYPE 'C'`,
  );
  createdDatabases.add(name);
  return { name, pool: new pg.Pool({ ...baseConfig, database: name }) };
}

afterAll(async () => {
  for (const name of createdDatabases) {
    await maintenancePool.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
  }
  await maintenancePool.end();
});

describe.skipIf(!databaseTestsEnabled)('database migrations', () => {
  it('rejects non-UTF8 encoding before creating any application schema', async () => {
    const { pool } = await createNonUtf8Database();
    try {
      const { rows: encoding } = await pool.query<{ server_encoding: string }>(
        "SELECT current_setting('server_encoding') AS server_encoding",
      );
      expect(encoding[0].server_encoding).toBe('LATIN1');
      await expect(runMigrations(pool)).rejects.toThrow(/must use UTF8 encoding; found LATIN1/i);
      const { rows } = await pool.query<{ ledger: string | null; light_points: string | null; app_tables: string }>(
        `SELECT to_regclass('public.schema_migrations')::text AS ledger,
                to_regclass('public.light_points')::text AS light_points,
                (SELECT COUNT(*)::text FROM pg_tables WHERE schemaname='public') AS app_tables`,
      );
      expect(rows[0]).toEqual({ ledger: null, light_points: null, app_tables: '0' });
    } finally {
      await pool.end();
    }
  });

  it('migrates a fresh database, replays as a no-op, and enforces direct-SQL invariants', async () => {
    const { pool } = await createDatabase();
    try {
      await installTrigramExtension(pool);
      await runMigrations(pool);
      const firstLedger = await pool.query('SELECT version, name, checksum FROM schema_migrations ORDER BY version');
      expect(firstLedger.rows.map((row) => row.version)).toEqual(['0001', '0002', '0003']);
      const sourceMigration = fs.readFileSync(
        path.resolve(process.cwd(), 'src/db/migrations/0001_initial.sql'),
        'utf8',
      );
      expect(firstLedger.rows[0].checksum).toBe(migrationChecksum(sourceMigration));
      await runMigrations(pool);
      const replayLedger = await pool.query('SELECT version, name, checksum FROM schema_migrations ORDER BY version');
      expect(replayLedger.rows).toEqual(firstLedger.rows);

      const { rows: indexRows } = await pool.query<{ indexname: string }>(
        `SELECT indexname FROM pg_indexes WHERE schemaname='public'
          AND indexname LIKE 'light_points_%_idx'`,
      );
      expect(indexRows.map((row) => row.indexname).sort()).toEqual([
        'light_points_geom_gist_idx',
        'light_points_inventory_number_c_idx',
        'light_points_inventory_number_trgm_idx',
      ]);
      const { rows: lampColumns } = await pool.query<{ column_name: string }>(
        `SELECT column_name FROM information_schema.columns WHERE table_name='light_points' ORDER BY column_name`,
      );
      expect(lampColumns.map((row) => row.column_name)).toEqual([
        'created_at',
        'geom',
        'id',
        'inventory_number',
        'updated_at',
      ]);

      await pool.query(
        `INSERT INTO light_points(inventory_number, geom)
         VALUES ('Café', ST_SetSRID(ST_MakePoint(21, 48),4326)),
                ('00123', ST_SetSRID(ST_MakePoint(22, 49),4326)),
                ('123', ST_SetSRID(ST_MakePoint(23, 50),4326)),
                ('ABC', ST_SetSRID(ST_MakePoint(24, 51),4326)),
                ('abc', ST_SetSRID(ST_MakePoint(25, 52),4326))`,
      );
      await expect(
        pool.query(
          `INSERT INTO light_points(inventory_number, geom) VALUES (' Café ', ST_SetSRID(ST_MakePoint(21,48),4326))`,
        ),
      ).rejects.toMatchObject({ code: '23514' });
      await expect(
        pool.query(
          `INSERT INTO light_points(inventory_number, geom) VALUES ('ABC', ST_SetSRID(ST_MakePoint(21,48),4326))`,
        ),
      ).rejects.toMatchObject({ code: '23505' });
      const vector = edgeTrimVector();
      const { rows: parityRows } = await pool.query<{ canonical: string }>(
        `SELECT canonical_inventory_number($1) AS canonical`,
        [vector.input],
      );
      expect(parityRows[0].canonical).toBe(vector.expected);
      expect(vector.expected).toBe(canonicalizeInventoryNumber(vector.input));
      const nonMember = '\u0085P3-NEL\u0085';
      const { rows: nonMemberRows } = await pool.query<{ canonical: string }>(
        'SELECT canonical_inventory_number($1) AS canonical',
        [nonMember],
      );
      expect(nonMemberRows[0].canonical).toBe(nonMember);
      expect(canonicalizeInventoryNumber(nonMember)).toBe(nonMember);
      await pool.query(
        'INSERT INTO light_points(inventory_number, geom) VALUES ($1, ST_SetSRID(ST_MakePoint(20,48),4326))',
        [nonMember],
      );
      await expect(
        pool.query(
          `INSERT INTO light_points(inventory_number, geom) VALUES ('P3-BAD-LON', ST_SetSRID(ST_MakePoint(181,48),4326))`,
        ),
      ).rejects.toMatchObject({ code: '23514' });
      await expect(
        pool.query(
          `INSERT INTO light_points(inventory_number, geom) VALUES ('P3-EMPTY', ST_GeomFromText('POINT EMPTY',4326))`,
        ),
      ).rejects.toMatchObject({ code: '23514' });
      await expect(
        pool.query(
          `INSERT INTO light_points(inventory_number, geom) VALUES ('P3-BAD-SRID', ST_SetSRID(ST_MakePoint(20,48),3857))`,
        ),
      ).rejects.toMatchObject({ code: '22023' });
    } finally {
      await pool.end();
    }
  });

  it('refuses a database that has tables of another application', async () => {
    const { pool } = await createDatabase();
    try {
      await pool.query('CREATE TABLE somebody_elses (id integer)');
      await expect(runMigrations(pool)).rejects.toThrow(/tables of another application/i);
      const { rows } = await pool.query<{ ledger: string | null }>(
        "SELECT to_regclass('public.schema_migrations')::text AS ledger",
      );
      expect(rows[0].ledger).toBeNull();
    } finally {
      await pool.end();
    }
  });

  it('serializes concurrent migration runners and rejects applied checksum drift', async () => {
    const { name, pool } = await createDatabase();
    const second = new pg.Pool({ ...baseConfig, database: name });
    try {
      await installTrigramExtension(pool);
      await Promise.all([runMigrations(pool), runMigrations(second)]);
      const before = await pool.query('SELECT version FROM schema_migrations ORDER BY version');
      expect(before.rows.map((row) => row.version)).toEqual(['0001', '0002', '0003']);
      await pool.query("UPDATE schema_migrations SET checksum=repeat('0',64) WHERE version='0001'");
      await expect(runMigrations(pool)).rejects.toThrow(/checksum\/name mismatch/i);
      const after = await pool.query('SELECT version FROM schema_migrations ORDER BY version');
      expect(after.rows).toEqual(before.rows);
    } finally {
      await second.end();
      await pool.end();
    }
  });

  it('changes a database that already has reports without losing any', async () => {
    const { pool } = await createDatabase();
    try {
      await installTrigramExtension(pool);
      const first = fs.readFileSync(path.resolve(process.cwd(), 'src/db/migrations/0001_initial.sql'), 'utf8');
      await pool.query(first);
      await pool.query(
        'CREATE TABLE schema_migrations (version TEXT PRIMARY KEY, name TEXT, checksum CHAR(64), applied_at TIMESTAMPTZ DEFAULT NOW())',
      );
      await pool.query("INSERT INTO schema_migrations (version, name, checksum) VALUES ('0001', 'initial', $1)", [
        migrationChecksum(first),
      ]);
      await pool.query(
        `INSERT INTO reports (kind, category, inventory_number_snapshot, geom, contact_email, contact_phone, consent_version,
                              locale, submission_attempt_id, tracking_token_hash)
         SELECT 'lamp', category, 'L-1', ST_SetSRID(ST_MakePoint(21.2, 48.71), 4326), 'a@example.test', '+421900000000',
                'v', 'sk', gen_random_uuid(), sha256(gen_random_uuid()::text::bytea)
           FROM unnest(ARRAY['not_lit', 'damaged_base']) AS category`,
      );
      await runMigrations(pool);
      const { rows } = await pool.query('SELECT category, contact_email, version FROM reports ORDER BY id');
      expect(rows).toEqual([
        { category: 'not_lit', contact_email: 'a@example.test', version: 1 },
        // The foot of a pole is no longer a kind of its own.
        { category: 'damaged_pole', contact_email: 'a@example.test', version: 2 },
      ]);
    } finally {
      await pool.end();
    }
  });

  it('keeps the rules of reports even when the application is mistaken', async () => {
    const { pool } = await createDatabase();
    try {
      await installTrigramExtension(pool);
      await runMigrations(pool);
      const insert = (columns: Record<string, string> = {}) => {
        const values: Record<string, string> = {
          kind: "'disorder'",
          category: "'dump'",
          geom: 'ST_SetSRID(ST_MakePoint(21.2, 48.71), 4326)',
          contact_email: "'a@example.test'",
          contact_phone: "'+421900000000'",
          consent_version: "'v'",
          consent_at: 'NOW()',
          locale: "'sk'",
          submission_attempt_id: 'gen_random_uuid()',
          tracking_token_hash: 'sha256(gen_random_uuid()::text::bytea)',
          ...columns,
        };
        return pool.query(
          `INSERT INTO reports (${Object.keys(values).join(', ')}) VALUES (${Object.values(values).join(', ')}) RETURNING id`,
        );
      };
      const { rows } = await insert();
      for (const wrong of [
        { kind: "'weather'" },
        { status: "'lost'" },
        { status: "'resolved'" },
        { closed_at: 'NOW()' },
        { contact_phone: "repeat('1', 61)" },
        { personal_data_removed_at: 'NOW()' },
        { tracking_token_hash: "'\\x00'" },
      ] as Array<Record<string, string>>) {
        await expect(insert(wrong), JSON.stringify(wrong)).rejects.toMatchObject({ code: '23514' });
      }
      await pool.query(
        `INSERT INTO report_photos (report_id, position, width, height, image, thumbnail) VALUES ($1, 1, 1, 1, '\x01', '\x01')`,
        [rows[0].id],
      );
      await pool.query('DELETE FROM reports');
      expect((await pool.query('SELECT 1 FROM report_photos')).rows).toEqual([]);
    } finally {
      await pool.end();
    }
  });
});

function edgeTrimVector(): { input: string; expected: string } {
  const points = [
    0x0009,
    0x000a,
    0x000b,
    0x000c,
    0x000d,
    0x0020,
    0x00a0,
    0x1680,
    ...Array.from({ length: 11 }, (_, index) => 0x2000 + index),
    0x2028,
    0x2029,
    0x202f,
    0x205f,
    0x3000,
    0xfeff,
  ];
  const edges = points.map((point) => String.fromCodePoint(point)).join('');
  return { input: `${edges}Cafe\u0301${edges}`, expected: 'Café' };
}
