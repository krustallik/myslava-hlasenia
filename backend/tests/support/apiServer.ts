import bcrypt from 'bcrypt';
import { randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach } from 'vitest';
import { AUTH_COOKIE, authConfig } from '../../src/config/auth.js';
import { createApp, type AppOptions } from '../../src/app.js';
import { pool } from '../../src/db/pool.js';

export const seededUsers: string[] = [];
export const seededInventory: string[] = [];
export const seededImportFiles: string[] = [];
let server: Server | undefined;
export let baseUrl = '';

export async function startApi(options: AppOptions = {}): Promise<void> {
  server = createServer(createApp({ NODE_ENV: 'test', JWT_SECRET: authConfig.jwtSecret }, options));
  await new Promise<void>((resolve, reject) => {
    server?.once('error', reject);
    server?.listen(0, '127.0.0.1', resolve);
  });
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

async function stopApi(): Promise<void> {
  if (!server?.listening) return;
  await new Promise<void>((resolve, reject) => server?.close((error) => (error ? reject(error) : resolve())));
  server = undefined;
}

export async function createAdmin(): Promise<{ id: number; username: string; password: string }> {
  const username = `coverage-api-${randomUUID()}`;
  const password = 'synthetic-api-password';
  seededUsers.push(username);
  const passwordHash = await bcrypt.hash(password, 4);
  const { rows } = await pool.query<{ id: number }>(
    'INSERT INTO admins (username, password_hash, full_name) VALUES ($1, $2, $3) RETURNING id',
    [username, passwordHash, 'Synthetic API Admin'],
  );
  return { id: rows[0].id, username, password };
}

export function cookieHeader(response: Response): string {
  const setCookie = response.headers.get('set-cookie') ?? '';
  const values = setCookie.split(/,\s*(?=[^;,]+=)/).map((cookie) => cookie.split(';', 1)[0]);
  const access = values.find((value) => value.startsWith(`${AUTH_COOKIE.access}=`));
  const refresh = values.find((value) => value.startsWith(`${AUTH_COOKIE.refresh}=`));
  return [access, refresh].filter(Boolean).join('; ');
}

/** Signs a new administrator in and returns a function that sends requests as them. */
export async function signedIn() {
  const { username, password } = await createAdmin();
  const login = await fetch(`${baseUrl}/api/admin/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const cookie = cookieHeader(login);
  const send = (method: string, path: string, body?: unknown) =>
    fetch(`${baseUrl}/api/admin${path}`, {
      method,
      headers: { cookie, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  return { username, send };
}

export async function seedLamp(number: string, latitude: number, longitude: number): Promise<number> {
  seededInventory.push(number);
  const { rows } = await pool.query<{ id: number }>(
    `INSERT INTO light_points (inventory_number, geom) VALUES ($1, ST_SetSRID(ST_MakePoint($2, $3), 4326)) RETURNING id`,
    [number, longitude, latitude],
  );
  return rows[0].id;
}

/** Stops the API after every test and removes everything the test created. */
export function cleanUpAfterEachTest(): void {
  afterEach(async () => {
    await stopApi();
    await pool.query('DELETE FROM reports');
    await pool.query('DELETE FROM app_settings');
    await pool.query('DELETE FROM site_visits');
    if (seededImportFiles.length) {
      await pool.query('DELETE FROM import_batches WHERE filename = ANY($1::text[])', [seededImportFiles.splice(0)]);
    }
    if (seededInventory.length) {
      await pool.query('DELETE FROM light_points WHERE inventory_number = ANY($1::text[])', [
        seededInventory.splice(0),
      ]);
    }
    if (seededUsers.length) {
      const users = seededUsers.splice(0);
      await pool.query('DELETE FROM admin_activity_logs WHERE actor_username_snapshot = ANY($1::text[])', [users]);
      await pool.query('DELETE FROM admins WHERE username = ANY($1::text[])', [users]);
    }
  });
}

/** The body of an answer. The tests check what is in it, so its type is left open. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const jsonOf = async (response: Response | Promise<Response>): Promise<any> => (await response).json();
