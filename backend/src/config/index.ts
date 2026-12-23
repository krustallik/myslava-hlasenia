import dotenv from 'dotenv';
import { parseTrustedProxyCidrs } from '../security/clientAddress.js';
import { port, required, secret, type Env } from './env.js';

dotenv.config({ quiet: true });

const DEFAULT_JWT_SECRET = 'dev-only-change-in-production';

export interface RuntimeConfig {
  port: number;
  nodeEnv: string;
  publicOrigin?: string;
  adminOrigin?: string;
  trustProxyCidrs: string[];
  jwtSecret: string;
  db: { host: string; port: number; database: string; user: string; password: string };
}

/** The address one of the two sites is served on, e.g. https://mapa.example.sk. */
function httpsOrigin(env: Env, name: string): string {
  const value = required(env, name);
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`${name} is invalid.`);
  }
  if (parsed.protocol !== 'https:' || parsed.href !== `${parsed.origin}/`) {
    throw new Error(`${name} must be a bare https:// address without a path.`);
  }
  return parsed.origin;
}

function assertJwtSecret(value: string): void {
  if (value === DEFAULT_JWT_SECRET || !/^[A-Za-z0-9_-]+$/.test(value)) {
    throw new Error('JWT_SECRET must be unpadded base64url.');
  }
  const decoded = Buffer.from(value, 'base64url');
  if (decoded.length < 32 || decoded.toString('base64url') !== value) {
    throw new Error('JWT_SECRET must encode at least 32 bytes as canonical base64url.');
  }
  if (decoded.every((byte) => byte === decoded[0])) {
    throw new Error('JWT_SECRET is an obviously weak repeated-byte value.');
  }
}

function assertProductionEnvironment(env: Env, jwtSecret: string, dbPassword: string): void {
  if (httpsOrigin(env, 'PUBLIC_ORIGIN') === httpsOrigin(env, 'ADMIN_ORIGIN')) {
    throw new Error('PUBLIC_ORIGIN and ADMIN_ORIGIN must be two different addresses.');
  }

  const proxyCidrs = parseTrustedProxyCidrs(env.TRUST_PROXY_CIDRS ?? '');
  if (proxyCidrs.length !== 1 || proxyCidrs[0].family !== 4 || proxyCidrs[0].prefix !== 32) {
    throw new Error('TRUST_PROXY_CIDRS must contain exactly one IPv4 /32 proxy address.');
  }

  required(env, 'DB_HOST');
  required(env, 'DB_NAME');
  if (required(env, 'DB_USER') !== 'myslava_runtime') {
    throw new Error('DB_USER must be the myslava_runtime role.');
  }
  if (!dbPassword.trim() || ['postgres', 'password'].includes(dbPassword)) {
    throw new Error('DB_PASSWORD must be a non-default runtime credential.');
  }
  assertJwtSecret(jwtSecret);

  // The web process must never hold the credentials that can change the schema or create the first administrator.
  if (
    Object.entries(env).some(
      ([key, value]) => value !== undefined && /^(MIGRATION_DB_|BOOTSTRAP_DB_|DB_ADMIN_)/.test(key),
    )
  ) {
    throw new Error(
      'Migration, bootstrap and database-administrator credentials must not be present in the HTTP runtime.',
    );
  }
}

export function createRuntimeConfig(env: Env): RuntimeConfig {
  const nodeEnv = env.NODE_ENV || 'development';
  const production = nodeEnv === 'production';
  const jwtSecret = secret(env, 'JWT_SECRET') || DEFAULT_JWT_SECRET;
  const dbPassword = secret(env, 'DB_PASSWORD') || 'postgres';
  if (production) assertProductionEnvironment(env, jwtSecret, dbPassword);

  return {
    port: port(env, 'PORT', 5000),
    nodeEnv,
    publicOrigin: production ? httpsOrigin(env, 'PUBLIC_ORIGIN') : env.PUBLIC_ORIGIN,
    adminOrigin: production ? httpsOrigin(env, 'ADMIN_ORIGIN') : env.ADMIN_ORIGIN,
    trustProxyCidrs: (env.TRUST_PROXY_CIDRS ?? '')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean),
    jwtSecret,
    db: {
      host: env.DB_HOST || 'localhost',
      port: port(env, 'DB_PORT', 5432),
      database: env.DB_NAME || 'myslava',
      user: env.DB_USER || 'postgres',
      password: dbPassword,
    },
  };
}

export const config = createRuntimeConfig(process.env);
